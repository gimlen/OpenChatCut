import { createHash } from 'node:crypto';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';
import { readFile, stat } from 'node:fs/promises';

import type { Qwen3LocalOptions, ValidVoiceRequest } from './voice-types.ts';
import { runtimeProfile } from '../runtime-profile.ts';

const MAX_REFERENCE_BYTES = 50 * 1024 * 1024;
const MAX_REFERENCE_TEXT_BYTES = 50_000;
const MAX_AUDIO_BYTES = 150 * 1024 * 1024;

function requestHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey.trim()) headers.Authorization = 'Bearer ' + apiKey.trim();
  return headers;
}

function timeoutSignal(timeoutSeconds: number): AbortSignal {
  const seconds = Number.isFinite(timeoutSeconds) && timeoutSeconds >= 1 && timeoutSeconds <= 3_600
    ? timeoutSeconds : 300;
  return AbortSignal.timeout(seconds * 1_000);
}

export function qwen3WavSampleRate(bytes: Buffer, label: string): number {
  if (bytes.length < 44 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(label + ' is not a valid RIFF/WAVE file');
  }
  const declaredLength = bytes.readUInt32LE(4) + 8;
  if (declaredLength > bytes.length) throw new Error(label + ' is truncated');

  let offset = 12;
  let format: number | undefined;
  let channels: number | undefined;
  let sampleRate: number | undefined;
  let bitsPerSample: number | undefined;
  let hasAudioData = false;
  while (offset + 8 <= declaredLength) {
    const chunk = bytes.toString('ascii', offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + size;
    if (end > declaredLength) throw new Error(label + ' contains a truncated ' + chunk + ' chunk');
    if (chunk === 'fmt ') {
      if (size < 16) throw new Error(label + ' has an incomplete WAV format chunk');
      format = bytes.readUInt16LE(start);
      channels = bytes.readUInt16LE(start + 2);
      sampleRate = bytes.readUInt32LE(start + 4);
      bitsPerSample = bytes.readUInt16LE(start + 14);
      // Match qwentts.cpp's WAV decoder: accept classic PCM/IEEE-float
      // and WAVE_FORMAT_EXTENSIBLE with PCM or IEEE-float subformats.
      if (format === 0xfffe && size >= 40) {
        const subformat = bytes.readUInt16LE(start + 24);
        if (subformat === 1 || subformat === 3) format = subformat;
      }
    } else if (chunk === 'data') {
      hasAudioData = size > 0;
    }
    offset = end + (size % 2);
  }

  const supportedEncoding = (format === 1 && (bitsPerSample === 16 || bitsPerSample === 24))
    || (format === 3 && bitsPerSample === 32);
  if (!hasAudioData || !supportedEncoding || channels == null || sampleRate == null) {
    throw new Error(label + ' must contain non-empty PCM16/PCM24 or IEEE-float32 WAV audio data');
  }
  if ((channels !== 1 && channels !== 2) || sampleRate < 8_000 || sampleRate > 192_000) {
    throw new Error(label + ' must be mono or stereo WAV audio at 8–192 kHz');
  }
  return sampleRate;
}

async function loadReference(options: Qwen3LocalOptions): Promise<{ wav: Buffer; text?: string }> {
  const configuredReference = options.referenceAudioPath.trim();
  if (!configuredReference) throw new Error('Import a reference WAV in OpenChatCut Settings before using local Qwen3-TTS');
  const referencePath = configuredReference === 'managed:qwen3/reference.wav'
    ? join(runtimeProfile().rootDir, 'voice-references', 'reference.wav')
    : configuredReference;
  if (!isAbsolute(referencePath)) {
    throw new Error('QWEN3_TTS_REFERENCE_AUDIO must be an OpenChatCut-managed reference or an absolute legacy path');
  }
  if (extname(referencePath).toLowerCase() !== '.wav') throw new Error('QWEN3_TTS_REFERENCE_AUDIO must point to a .wav file');

  const info = await stat(referencePath);
  if (!info.isFile() || info.size === 0 || info.size > MAX_REFERENCE_BYTES) {
    throw new Error('Qwen3-TTS reference WAV must be a non-empty file no larger than 50 MiB');
  }
  const wav = await readFile(referencePath);
  if (wav.length > MAX_REFERENCE_BYTES) throw new Error('Qwen3-TTS reference WAV exceeds 50 MiB');
  qwen3WavSampleRate(wav, 'Qwen3-TTS reference audio');

  const transcriptPath = join(dirname(referencePath), basename(referencePath, extname(referencePath)) + '.txt');
  let transcript: string | undefined;
  try {
    transcript = (await readFile(transcriptPath, 'utf8')).trim();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  if (transcript !== undefined && !transcript) {
    throw new Error('Qwen3-TTS reference transcript exists but is empty');
  }
  if (transcript && Buffer.byteLength(transcript, 'utf8') > MAX_REFERENCE_TEXT_BYTES) {
    throw new Error('Qwen3-TTS reference transcript must not exceed 50000 bytes');
  }
  return { wav, text: transcript };
}

async function assertResponse(response: Response, endpoint: string): Promise<void> {
  if (response.ok) return;
  const detail = (await response.text().catch(() => '')).slice(0, 1_000);
  throw new Error('Qwen3-TTS ' + endpoint + ' failed (' + response.status + '): ' + (detail || response.statusText));
}

async function readBoundedBody(response: Response, maxBytes: number): Promise<Buffer> {
  const contentLength = Number(response.headers.get('content-length') ?? 0);
  if (contentLength > maxBytes) throw new Error('Qwen3-TTS output exceeds the ' + Math.round(maxBytes / (1024 * 1024)) + ' MiB safety limit');
  if (!response.body) {
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > maxBytes) throw new Error('Qwen3-TTS output exceeds the configured size limit');
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  while (true) {
    const item = await reader.read();
    if (item.done) break;
    total += item.value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new Error('Qwen3-TTS output exceeds the configured size limit');
    }
    chunks.push(Buffer.from(item.value));
  }
  return Buffer.concat(chunks, total);
}

function serviceUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('QWEN3_TTS_BASE_URL is not configured');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('QWEN3_TTS_BASE_URL must be an absolute HTTP(S) URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('QWEN3_TTS_BASE_URL must use HTTP or HTTPS');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('QWEN3_TTS_BASE_URL must not contain credentials, query parameters, or a fragment');
  }
  return trimmed;
}

const registeredVoiceNames = new Set<string>();
const registrationInFlight = new Map<string, Promise<void>>();

function registeredVoiceName(configuredName: string, fingerprint: string): string {
  const safeName = configuredName.toLowerCase().replace(/[^a-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'voice';
  return safeName + '_' + fingerprint.slice(0, 12);
}

async function ensureVoiceRegistered(
  baseUrl: string,
  headers: Record<string, string>,
  voiceName: string,
  reference: { wav: Buffer; text?: string },
  timeoutSeconds: number,
): Promise<void> {
  const cacheKey = baseUrl + '\u0000' + voiceName;
  const existing = registrationInFlight.get(cacheKey);
  if (existing) {
    await existing;
    return;
  }

  const pending = (async () => {
    const listResponse = await fetch(baseUrl + '/v1/audio/voices', {
      method: 'GET',
      headers,
      signal: timeoutSignal(timeoutSeconds),
    });
    await assertResponse(listResponse, 'voice list');
    let payload: unknown;
    try {
      payload = await listResponse.json();
    } catch {
      throw new Error('Qwen3-TTS voice-list response is not valid JSON');
    }
    const entries = payload && typeof payload === 'object' && 'voices' in payload
      ? (payload as { voices?: unknown }).voices : undefined;
    if (!Array.isArray(entries)) throw new Error('Qwen3-TTS voice-list response has no voices array');
    const isRegistered = entries.some((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      const voice = entry as { name?: unknown; kind?: unknown };
      return typeof voice.name === 'string' && voice.name.toLowerCase() === voiceName.toLowerCase()
        && voice.kind === 'registered';
    });

    // On the first use in this app process, re-register even if the server
    // already has this name: that ensures the voice matches the current WAV.
    // Later requests avoid an expensive re-extraction unless the server lost it.
    if (!isRegistered || !registeredVoiceNames.has(cacheKey)) {
      const registration = await fetch(baseUrl + '/v1/audio/voices', {
        method: 'POST',
        headers,
        signal: timeoutSignal(timeoutSeconds),
        body: JSON.stringify({
          name: voiceName,
          wav_b64: reference.wav.toString('base64'),
          ...(reference.text ? { ref_text: reference.text } : {}),
        }),
      });
      await assertResponse(registration, 'voice registration');
    }
    registeredVoiceNames.add(cacheKey);
  })();
  registrationInFlight.set(cacheKey, pending);
  try {
    await pending;
  } catch (error) {
    registeredVoiceNames.delete(cacheKey);
    throw error;
  } finally {
    if (registrationInFlight.get(cacheKey) === pending) registrationInFlight.delete(cacheKey);
  }
}

export async function qwen3LocalVoice(
  options: Qwen3LocalOptions,
  input: ValidVoiceRequest,
): Promise<{ bytes: Buffer; sampleRate: number }> {
  const baseUrl = serviceUrl(options.baseUrl);
  const configuredVoiceId = input.voiceId.trim() || options.voiceId.trim();
  if (!configuredVoiceId) throw new Error('QWEN3_TTS_VOICE_ID is not configured');
  if (configuredVoiceId.length > 128) throw new Error('QWEN3_TTS_VOICE_ID must not exceed 128 characters');
  const reference = await loadReference(options);
  const fingerprint = createHash('sha256')
    .update(reference.wav)
    .update('\u0000')
    .update(reference.text ?? '')
    .digest('hex');
  const voiceName = registeredVoiceName(configuredVoiceId, fingerprint);
  const headers = requestHeaders(options.apiKey);
  await ensureVoiceRegistered(baseUrl, headers, voiceName, reference, options.timeoutSeconds);

  const speech = await fetch(baseUrl + '/v1/audio/speech', {
    method: 'POST',
    headers,
    signal: timeoutSignal(options.timeoutSeconds),
    body: JSON.stringify({
      input: input.text,
      voice: voiceName,
      language: input.language?.trim() || options.language || 'Russian',
      response_format: 'wav',
      ...(input.seed == null ? {} : { seed: input.seed }),
      temperature: input.temperature ?? 0.9,
    }),
  });
  await assertResponse(speech, 'speech generation');
  const bytes = await readBoundedBody(speech, MAX_AUDIO_BYTES);
  if (!bytes.length) throw new Error('Qwen3-TTS returned empty audio');
  const sampleRate = qwen3WavSampleRate(bytes, 'Qwen3-TTS output');
  return { bytes, sampleRate };
}
