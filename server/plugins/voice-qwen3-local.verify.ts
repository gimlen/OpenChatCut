import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { validateVoiceRequest } from './voice-validation.ts';
import type { Qwen3LocalOptions, ValidVoiceRequest } from './voice-types.ts';

function pcmWav(sampleRate: number, extraChunk = false): Buffer {
  const samples = Buffer.from([0, 0, 1, 0, 2, 0, 3, 0]);
  const wav = Buffer.alloc(12 + (extraChunk ? 12 : 0) + 24 + 8 + samples.length);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVE', 8, 'ascii');
  let offset = 12;
  if (extraChunk) {
    wav.write('JUNK', offset, 'ascii');
    wav.writeUInt32LE(4, offset + 4);
    Buffer.from([1, 2, 3, 4]).copy(wav, offset + 8);
    offset += 12;
  }
  wav.write('fmt ', offset, 'ascii');
  wav.writeUInt32LE(16, offset + 4);
  wav.writeUInt16LE(1, offset + 8);
  wav.writeUInt16LE(1, offset + 10);
  wav.writeUInt32LE(sampleRate, offset + 12);
  wav.writeUInt32LE(sampleRate * 2, offset + 16);
  wav.writeUInt16LE(2, offset + 20);
  wav.writeUInt16LE(16, offset + 22);
  offset += 24;
  wav.write('data', offset, 'ascii');
  wav.writeUInt32LE(samples.length, offset + 4);
  samples.copy(wav, offset + 8);
  return wav;
}

function float32StereoWav(sampleRate: number): Buffer {
  const samples = [0.0, 0.25, -0.25, 0.5, 0.125, -0.125, 0.75, -0.75];
  const data = Buffer.alloc(samples.length * 4);
  samples.forEach((sample, index) => data.writeFloatLE(sample, index * 4));
  const wav = Buffer.alloc(44 + data.length);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(3, 20); // WAVE_FORMAT_IEEE_FLOAT
  wav.writeUInt16LE(2, 22); // stereo
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2 * 4, 28);
  wav.writeUInt16LE(2 * 4, 32);
  wav.writeUInt16LE(32, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(data.length, 40);
  data.copy(wav, 44);
  return wav;
}

const root = await mkdtemp(join(tmpdir(), 'openchatcut-qwen3-'));
const originalDataDir = process.env.OPENCHATCUT_DATA_DIR;
process.env.OPENCHATCUT_DATA_DIR = root;
// Load the runtime profile only after pointing it at this test's isolated data root.
const { qwen3LocalVoice } = await import('./voice-qwen3-local.ts');
const referenceDirectory = join(root, 'voice-references');
const referencePath = join(referenceDirectory, 'reference.wav');
const transcriptPath = join(referenceDirectory, 'reference.txt');
const options: Qwen3LocalOptions = {
  baseUrl: 'http://127.0.0.1:8080',
  apiKey: '',
  voiceId: 'local-test-voice',
  referenceAudioPath: 'managed:qwen3/reference.wav',
  language: 'Russian',
  timeoutSeconds: 30,
};
const input = validateVoiceRequest({
  provider: 'qwen3-local',
  text: 'Проверка локального синтеза.',
  temperature: 0.8,
  seed: 42,
}, { qwen3VoiceId: options.voiceId, qwen3Language: options.language }) as ValidVoiceRequest;
const originalFetch = globalThis.fetch;
const registeredNames = new Set<string>();
const requests: Array<{ url: string; method: string; body: Record<string, unknown>; headers: Headers }> = [];
const output = pcmWav(24_000);
globalThis.fetch = (async (url, init) => {
  const urlString = String(url);
  const method = String(init?.method ?? 'GET').toUpperCase();
  const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
  requests.push({ url: urlString, method, body, headers: new Headers(init?.headers) });
  if (urlString.endsWith('/v1/audio/voices') && method === 'GET') {
    return Response.json({ voices: [...registeredNames].map((name) => ({ name, kind: 'registered' })) });
  }
  if (urlString.endsWith('/v1/audio/voices') && method === 'POST') {
    registeredNames.add(String(body.name));
    return Response.json({ name: body.name, status: 'registered' });
  }
  return new Response(output, { status: 200, headers: { 'content-type': 'audio/wav', 'content-length': String(output.length) } });
}) as typeof fetch;

try {
  await mkdir(referenceDirectory, { recursive: true });
  const reference = pcmWav(48_000, true);
  await writeFile(referencePath, reference);
  await writeFile(transcriptPath, 'Исходная фраза для клонирования голоса.');

  const result = await qwen3LocalVoice(options, input);
  assert.equal(result.sampleRate, 24_000);
  assert.deepEqual(result.bytes, output);
  assert.equal(requests.length, 3);
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].url, 'http://127.0.0.1:8080/v1/audio/voices');
  assert.equal(requests[1].method, 'POST');
  assert.equal(requests[1].body.wav_b64, reference.toString('base64'));
  assert.equal(requests[1].body.ref_text, 'Исходная фраза для клонирования голоса.');
  const registeredName = String(requests[1].body.name);
  assert.match(registeredName, /^local-test-voice_[a-f0-9]{12}$/);
  assert.equal(requests[2].body.voice, registeredName);
  assert.equal(requests[2].body.input, input.text);
  assert.equal(requests[2].body.language, 'Russian');
  assert.equal(requests[2].body.seed, 42);
  assert.equal(requests[2].body.temperature, 0.8);
  assert.equal(requests[0].headers.get('authorization'), null);

  // The already registered reference is reused; it is not re-extracted each time.
  await qwen3LocalVoice(options, input);
  assert.deepEqual(requests.slice(3).map((request) => request.method), ['GET', 'POST']);

  // A changed transcript creates a new content-addressed voice registration.
  await rm(transcriptPath);
  await qwen3LocalVoice(options, input);
  assert.deepEqual(requests.slice(5).map((request) => request.method), ['GET', 'POST', 'POST']);

  // A server restart loses its in-memory registry; the next call restores it.
  registeredNames.clear();
  await qwen3LocalVoice(options, input);
  assert.deepEqual(requests.slice(8).map((request) => request.method), ['GET', 'POST', 'POST']);

  await writeFile(transcriptPath, '   ');
  const beforeEmptyTranscript = requests.length;
  await assert.rejects(() => qwen3LocalVoice(options, input), /reference transcript exists but is empty/);
  assert.equal(requests.length, beforeEmptyTranscript, 'invalid reference must be rejected before network calls');

  // qwentts.cpp accepts IEEE float32 stereo references and resamples/downmixes
  // them server-side. This mirrors the user's 48 kHz float32 reference WAV.
  await writeFile(transcriptPath, 'valid');
  const floatReference = float32StereoWav(48_000);
  await writeFile(referencePath, floatReference);
  const beforeFloatReference = requests.length;
  await qwen3LocalVoice(options, input);
  assert.deepEqual(
    requests.slice(beforeFloatReference).map((request) => request.method),
    ['GET', 'POST', 'POST'],
  );
  assert.equal(requests[beforeFloatReference + 1].body.wav_b64, floatReference.toString('base64'));

  globalThis.fetch = (async (url, init) => {
    const urlString = String(url);
    const method = String(init?.method ?? 'GET').toUpperCase();
    if (urlString.endsWith('/v1/audio/voices') && method === 'GET') {
      return Response.json({ voices: [] });
    }
    if (urlString.endsWith('/v1/audio/voices') && method === 'POST') return Response.json({ status: 'registered' });
    return new Response('not wav', { status: 200 });
  }) as typeof fetch;
  await assert.rejects(() => qwen3LocalVoice(options, input), /not a valid RIFF\/WAVE/);

  assert.equal(input.voiceId, 'local-test-voice');
  assert.equal(input.language, 'Russian');
  assert.throws(() => validateVoiceRequest({
    provider: 'qwen3-local', text: 'test', speed: 1.2,
  }, { qwen3VoiceId: options.voiceId }), /does not accept|only accepts|accepts only/);
  assert.throws(() => validateVoiceRequest({
    provider: 'qwen3-local', text: 'test', temperature: 3,
  }, { qwen3VoiceId: options.voiceId }), /temperature must be between/);
  assert.throws(() => validateVoiceRequest({
    provider: 'openai', text: 'test', voiceId: 'voice', temperature: 0.8,
  }), /does not support temperature/);
  assert.throws(() => validateVoiceRequest({
    provider: 'doubao', text: 'test', voiceId: 'voice', language: 'Russian',
  }), /(?:only accepts|accepts only)/);
  await assert.rejects(
    () => qwen3LocalVoice({ ...options, referenceAudioPath: referencePath }, input),
    /Import a reference WAV through OpenChatCut Settings/,
  );
  await assert.rejects(
    () => qwen3LocalVoice({ ...options, referenceAudioPath: '' }, input),
    /Import a reference WAV through OpenChatCut Settings/,
  );
} finally {
  globalThis.fetch = originalFetch;
  await rm(root, { recursive: true, force: true });
  if (originalDataDir === undefined) delete process.env.OPENCHATCUT_DATA_DIR;
  else process.env.OPENCHATCUT_DATA_DIR = originalDataDir;
}

console.log('voice-qwen3-local verification passed');
