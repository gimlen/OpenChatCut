import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { editorCredentialAuthorized } from '../editor-auth.ts';
import { runtimeProfile } from '../runtime-profile.ts';
import {
  forgetQwen3ModelHash, inspectQwen3ModelFiles, qwen3ModelHeaderProblem,
  qwen3ModelPaths, qwen3ModelSpec, rememberQwen3ModelHash, type Qwen3ModelKind,
} from '../qwen3-model-paths.ts';

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.destroyed || res.writableEnded) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
function requireRead(req: IncomingMessage, res: ServerResponse): boolean {
  if (editorCredentialAuthorized(req, false)) return true;
  req.resume(); sendJson(res, 403, { error: 'local editor request required' }); return false;
}
function requireMutation(req: IncomingMessage, res: ServerResponse): boolean {
  if (!editorCredentialAuthorized(req, true)) {
    req.resume(); sendJson(res, 401, { error: 'local editor request required' }); return false;
  }
  const contentType = String(req.headers['content-type'] ?? '').split(';', 1)[0]?.trim().toLowerCase();
  if (contentType !== 'application/octet-stream') {
    req.resume(); sendJson(res, 415, { error: 'content-type must be application/octet-stream' }); return false;
  }
  return true;
}
async function saveManifest(path: string, value: unknown): Promise<void> {
  const temp = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(temp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
    await rm(path, { force: true });
    await rename(temp, path);
  } finally { await rm(temp, { force: true }).catch(() => undefined); }
}
async function importModel(
  req: IncomingMessage, kind: Qwen3ModelKind, directory: string, target: string, manifestPath: string,
): Promise<void> {
  const spec = qwen3ModelSpec(kind);
  const declaredLength = Number(req.headers['content-length'] ?? 0);
  if (declaredLength > spec.maxBytes) throw new Error(`${spec.filename} exceeds the ${spec.maxBytes} byte limit`);
  if (declaredLength > 0 && declaredLength < spec.minBytes) throw new Error(`${spec.filename} is smaller than the ${spec.minBytes} byte minimum`);
  await mkdir(directory, { recursive: true });
  const temp = target + '.' + randomUUID() + '.part';
  const backup = target + '.' + randomUUID() + '.backup';
  const manifestBackup = manifestPath + '.' + randomUUID() + '.backup';
  const hash = createHash('sha256');
  const header = Buffer.alloc(4);
  let headerBytes = 0, total = 0;
  let oldModelMoved = false, oldManifestMoved = false, newModelInstalled = false;
  const inspectStream = new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      total += chunk.length;
      if (total > spec.maxBytes) { callback(new Error(`${spec.filename} exceeds the ${spec.maxBytes} byte limit`)); return; }
      if (headerBytes < 4) {
        const take = Math.min(4 - headerBytes, chunk.length);
        chunk.copy(header, headerBytes, 0, take); headerBytes += take;
      }
      hash.update(chunk); callback(null, chunk);
    },
  });
  try {
    await pipeline(req, inspectStream, createWriteStream(temp, { flags: 'wx' }));
    const problem = qwen3ModelHeaderProblem(kind, header, total);
    if (problem) throw new Error(problem);
    const digest = hash.digest('hex');
    await rm(backup, { force: true }); await rm(manifestBackup, { force: true });
    try { await rename(target, backup); oldModelMoved = true; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    try { await rename(manifestPath, manifestBackup); oldManifestMoved = true; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    try {
      await rename(temp, target); newModelInstalled = true;
      const info = await stat(target);
      await saveManifest(manifestPath, {
        kind, filename: spec.filename, sizeBytes: info.size, mtimeMs: info.mtimeMs,
        sha256: digest, importedAt: new Date().toISOString(),
      });
      rememberQwen3ModelHash(target, info, digest);
      await rm(backup, { force: true }).catch(() => undefined);
      await rm(manifestBackup, { force: true }).catch(() => undefined);
    } catch (error) {
      if (newModelInstalled) await rm(target, { force: true }).catch(() => undefined);
      await rm(manifestPath, { force: true }).catch(() => undefined);
      if (oldModelMoved) await rename(backup, target).catch(() => undefined);
      if (oldManifestMoved) await rename(manifestBackup, manifestPath).catch(() => undefined);
      forgetQwen3ModelHash(target);
      throw error;
    }
  } catch (error) {
    await rm(temp, { force: true }).catch(() => undefined);
    req.resume();
    throw error;
  }
}
export function qwen3ModelsPlugin(): Plugin {
  return {
    name: 'openchatcut-qwen3-models',
    configureServer(server) {
      server.middlewares.use('/api/qwen3-models', async (req, res) => {
        const route = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/\/+$/, '') || '/';
        const paths = qwen3ModelPaths(runtimeProfile().rootDir);
        if (req.method === 'GET' && route === '/') {
          if (!requireRead(req, res)) return;
          try { sendJson(res, 200, await inspectQwen3ModelFiles(runtimeProfile().rootDir)); }
          catch (error) { sendJson(res, 500, { error: error instanceof Error ? error.message : String(error) }); }
          return;
        }
        if (req.method !== 'POST' && req.method !== 'DELETE') {
          req.resume(); sendJson(res, 405, { error: 'method not allowed — use GET, POST or DELETE' }); return;
        }
        if (!requireMutation(req, res)) return;
        const kind = route === '/talker' ? 'talker' : route === '/codec' ? 'codec' : null;
        if (!kind) { req.resume(); sendJson(res, 404, { error: 'unknown Qwen3 model file' }); return; }
        const target = kind === 'talker' ? paths.talker : paths.codec;
        const manifest = kind === 'talker' ? paths.talkerManifest : paths.codecManifest;
        try {
          if (req.method === 'DELETE') {
            await Promise.all([target, manifest].map((path) => rm(path, { force: true })));
            forgetQwen3ModelHash(target);
            sendJson(res, 200, await inspectQwen3ModelFiles(runtimeProfile().rootDir));
            return;
          }
          await importModel(req, kind, paths.directory, target, manifest);
          sendJson(res, 200, await inspectQwen3ModelFiles(runtimeProfile().rootDir));
        } catch (error) {
          req.resume();
          server.config.logger.error('[qwen3-models] ' + (error instanceof Error ? error.message : String(error)));
          sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) });
        }
      });
    },
  };
}
