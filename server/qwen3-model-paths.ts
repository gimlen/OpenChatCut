import { createReadStream } from 'node:fs';
import { open, readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export type Qwen3ModelKind = 'talker' | 'codec';
export interface Qwen3ModelPaths {
  readonly directory: string;
  readonly talker: string;
  readonly talkerManifest: string;
  readonly codec: string;
  readonly codecManifest: string;
}
export interface Qwen3ModelSpec {
  readonly kind: Qwen3ModelKind;
  readonly filename: string;
  readonly minBytes: number;
  readonly maxBytes: number;
}
export interface Qwen3ModelInspection {
  readonly configured: boolean;
  readonly valid: boolean;
  readonly bytes: number;
  readonly sha256?: string;
  readonly filename: string;
  readonly error?: string;
}
const SPECS: Record<Qwen3ModelKind, Qwen3ModelSpec> = {
  talker: { kind: 'talker', filename: 'qwen-talker-1.7b-base-Q4_K_M.gguf', minBytes: 1_000_000_000, maxBytes: 3_000_000_000 },
  codec: { kind: 'codec', filename: 'qwen-tokenizer-12hz-Q4_K_M.gguf', minBytes: 100_000_000, maxBytes: 1_000_000_000 },
};
const inspections = new Map<string, { fingerprint: string; sha256: string }>();
export function qwen3ModelSpec(kind: Qwen3ModelKind): Qwen3ModelSpec { return SPECS[kind]; }
export function qwen3ModelPaths(rootDir: string): Qwen3ModelPaths {
  const directory = join(rootDir, 'models', 'qwen3-tts');
  return {
    directory,
    talker: join(directory, SPECS.talker.filename),
    talkerManifest: join(directory, 'talker.manifest.json'),
    codec: join(directory, SPECS.codec.filename),
    codecManifest: join(directory, 'codec.manifest.json'),
  };
}
export function qwen3ModelHeaderProblem(kind: Qwen3ModelKind, header: Uint8Array, size: number): string | null {
  const spec = SPECS[kind];
  if (!Number.isSafeInteger(size) || size < spec.minBytes) return `${kind} GGUF is too small (${size} bytes; minimum ${spec.minBytes})`;
  if (size > spec.maxBytes) return `${kind} GGUF is too large (${size} bytes; maximum ${spec.maxBytes})`;
  if (header.length < 4 || Buffer.from(header).toString('ascii', 0, 4) !== 'GGUF') return `${kind} file does not have a GGUF header`;
  return null;
}
function fingerprint(info: { size: number; mtimeMs: number; ctimeMs: number }): string {
  return `${info.size}:${info.mtimeMs}:${info.ctimeMs}`;
}
async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}
async function inspectOne(path: string, manifestPath: string, kind: Qwen3ModelKind): Promise<Qwen3ModelInspection> {
  const spec = SPECS[kind];
  try {
    const info = await stat(path);
    if (!info.isFile()) return { configured: false, valid: false, bytes: 0, filename: spec.filename };
    const handle = await open(path, 'r');
    const header = Buffer.alloc(4);
    try { await handle.read(header, 0, 4, 0); } finally { await handle.close(); }
    const headerProblem = qwen3ModelHeaderProblem(kind, header, info.size);
    let parsed: unknown;
    try { parsed = JSON.parse(await readFile(manifestPath, 'utf8')); } catch { parsed = null; }
    const record = parsed && typeof parsed === 'object'
      ? parsed as { sizeBytes?: unknown; mtimeMs?: unknown; sha256?: unknown }
      : null;
    const validManifest = record?.sizeBytes === info.size
      && typeof record.mtimeMs === 'number'
      && Math.abs(record.mtimeMs - info.mtimeMs) < 1
      && typeof record.sha256 === 'string'
      && /^[a-f0-9]{64}$/i.test(record.sha256);
    if (headerProblem) return { configured: true, valid: false, bytes: info.size, filename: spec.filename, error: headerProblem };
    if (!validManifest) return {
      configured: true, valid: false, bytes: info.size, filename: spec.filename,
      error: 'Model manifest is missing or stale; import the file again to verify it.',
    };
    const key = fingerprint(info);
    let actualHash = inspections.get(path)?.fingerprint === key ? inspections.get(path)!.sha256 : '';
    if (!actualHash) {
      actualHash = await hashFile(path);
      inspections.set(path, { fingerprint: key, sha256: actualHash });
    }
    if (actualHash.toLowerCase() !== (record.sha256 as string).toLowerCase()) {
      inspections.delete(path);
      return { configured: true, valid: false, bytes: info.size, filename: spec.filename, error: 'Model SHA-256 does not match its import manifest.' };
    }
    return { configured: true, valid: true, bytes: info.size, sha256: actualHash, filename: spec.filename };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { configured: false, valid: false, bytes: 0, filename: spec.filename };
    throw error;
  }
}
export function rememberQwen3ModelHash(path: string, info: { size: number; mtimeMs: number; ctimeMs: number }, sha256: string): void {
  inspections.set(path, { fingerprint: fingerprint(info), sha256 });
}
export function forgetQwen3ModelHash(path: string): void { inspections.delete(path); }
export async function inspectQwen3ModelFiles(rootDir: string): Promise<{ talker: Qwen3ModelInspection; codec: Qwen3ModelInspection }> {
  const paths = qwen3ModelPaths(rootDir);
  const [talker, codec] = await Promise.all([
    inspectOne(paths.talker, paths.talkerManifest, 'talker'),
    inspectOne(paths.codec, paths.codecManifest, 'codec'),
  ]);
  return { talker, codec };
}
