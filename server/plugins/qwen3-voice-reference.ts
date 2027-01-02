import { randomUUID } from 'node:crypto';
import { mkdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

import { setKeys } from '../keystore.ts';
import { runtimeProfile } from '../runtime-profile.ts';
import { editorCredentialAuthorized } from '../editor-auth.ts';
import { qwen3WavSampleRate } from './voice-qwen3-local.ts';

const MAX_REFERENCE_WAV_BYTES = 50 * 1024 * 1024;
const MAX_REFERENCE_TEXT_BYTES = 50_000;
const MANAGED_REFERENCE_VALUE = 'managed:qwen3/reference.wav';

export interface Qwen3VoiceReferencePaths {
  directory: string;
  audio: string;
  transcript: string;
}

export function qwen3VoiceReferencePaths(rootDir: string): Qwen3VoiceReferencePaths {
  const directory = join(rootDir, 'voice-references');
  return {
    directory,
    audio: join(directory, 'reference.wav'),
    transcript: join(directory, 'reference.txt'),
  };
}

export function validateQwen3ReferenceAudio(bytes: Buffer): number {
  if (!bytes.length || bytes.length > MAX_REFERENCE_WAV_BYTES) {
    throw new Error('Reference WAV must be non-empty and no larger than 50 MiB');
  }
  return qwen3WavSampleRate(bytes, 'Qwen3-TTS reference audio');
}

export function validateQwen3ReferenceTranscript(bytes: Buffer): string {
  if (!bytes.length) throw new Error('Transcript file is empty');
  if (bytes.length > MAX_REFERENCE_TEXT_BYTES) {
    throw new Error('Reference transcript must not exceed 50000 bytes');
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '').trim();
  } catch {
    throw new Error('Reference transcript must be valid UTF-8 text');
  }
  if (!text) throw new Error('Reference transcript is empty');
  if (Buffer.byteLength(text, 'utf8') > MAX_REFERENCE_TEXT_BYTES) {
    throw new Error('Reference transcript must not exceed 50000 bytes');
  }
  return text;
}

async function readBoundedRequest(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += bytes.length;
    if (total > maxBytes) throw new Error('Uploaded reference exceeds the configured size limit');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks, total);
}

async function writeAtomic(path: string, bytes: Buffer): Promise<void> {
  const temporary = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(() => undefined);
  }
}

async function referenceState(paths: Qwen3VoiceReferencePaths) {
  const fileInfo = async (path: string) => {
    try {
      const info = await stat(path);
      return info.isFile() ? { configured: true, bytes: info.size } : { configured: false, bytes: 0 };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { configured: false, bytes: 0 };
      throw error;
    }
  };
  return {
    audio: await fileInfo(paths.audio),
    transcript: await fileInfo(paths.transcript),
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function qwen3VoiceReferencePlugin(): Plugin {
  return {
    name: 'openchatcut-qwen3-voice-reference',
    configureServer(server) {
      server.middlewares.use('/api/qwen3-voice-reference', async (req, res) => {
        const profile = runtimeProfile();
        const paths = qwen3VoiceReferencePaths(profile.rootDir);
        const route = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/\/+$/, '') || '/';

        if (req.method === 'GET' && route === '/') {
          if (!editorCredentialAuthorized(req, false)) {
            req.resume();
            sendJson(res, 403, { error: 'local editor request required' });
            return;
          }
          try {
            sendJson(res, 200, await referenceState(paths));
          } catch (error) {
            sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) });
          }
          return;
        }

        if (req.method !== 'POST' && req.method !== 'DELETE') {
          req.resume();
          sendJson(res, 405, { error: 'method not allowed — use GET, POST or DELETE' });
          return;
        }
        if (!editorCredentialAuthorized(req, true)) {
          req.resume();
          sendJson(res, 401, { error: 'local editor request required' });
          return;
        }

        const kind = route === '/audio' ? 'audio' : route === '/transcript' ? 'transcript' : null;
        if (!kind) {
          req.resume();
          sendJson(res, 404, { error: 'unknown Qwen3-TTS reference resource' });
          return;
        }

        try {
          await mkdir(paths.directory, { recursive: true });
          const target = kind === 'audio' ? paths.audio : paths.transcript;
          if (req.method === 'DELETE') {
            const pathsToDelete = kind === 'audio' ? [paths.audio, paths.transcript] : [paths.transcript];
            await Promise.all(pathsToDelete.map((path) => unlink(path).catch((error: NodeJS.ErrnoException) => {
              if (error.code !== 'ENOENT') throw error;
            })));
            if (kind === 'audio') await setKeys({ QWEN3_TTS_REFERENCE_AUDIO: '' });
            sendJson(res, 200, await referenceState(paths));
            return;
          }

          const limit = kind === 'audio' ? MAX_REFERENCE_WAV_BYTES : MAX_REFERENCE_TEXT_BYTES;
          const bytes = await readBoundedRequest(req, limit);
          if (!bytes.length) throw new Error('Uploaded reference file is empty');
          if (kind === 'audio') {
            validateQwen3ReferenceAudio(bytes);
            await unlink(paths.transcript).catch((error: NodeJS.ErrnoException) => {
              if (error.code !== 'ENOENT') throw error;
            });
            await writeAtomic(target, bytes);
            await setKeys({ QWEN3_TTS_REFERENCE_AUDIO: MANAGED_REFERENCE_VALUE });
          } else {
            const transcript = validateQwen3ReferenceTranscript(bytes);
            await writeAtomic(target, Buffer.from(transcript, 'utf8'));
          }
          sendJson(res, 200, await referenceState(paths));
        } catch (error) {
          req.resume();
          server.config.logger.error('[qwen3-reference] ' + (error instanceof Error ? error.message : String(error)));
          sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) });
        }
      });
    },
  };
}
