import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { editorCredentialAuthorized } from '../editor-auth.ts';
import { getKey } from '../keystore.ts';
import { runtimeProfile } from '../runtime-profile.ts';
import { inspectQwen3ModelFiles, qwen3ModelPaths } from '../qwen3-model-paths.ts';

type ServerState = 'stopped' | 'starting' | 'managed' | 'external' | 'error';
type TaskStatus = 'idle' | 'running' | 'done' | 'error';
interface InstallTask {
  status: TaskStatus;
  output: string[];
  error?: string;
  startedAt?: string;
  completedAt?: string;
}
function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.destroyed || res.writableEnded) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
function isLoopback(url: URL): boolean {
  return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname.toLowerCase());
}
async function isFile(path: string): Promise<boolean> {
  try { return (await stat(path)).isFile(); } catch { return false; }
}
function runtimeRoot(): string {
  const resourcesPath = Reflect.get(process, 'resourcesPath');
  if (process.versions.electron && typeof resourcesPath === 'string') return join(resourcesPath, 'qwen3-tts');
  return join(process.cwd(), 'desktop-resources', 'qwen3-tts');
}
async function findRuntime(): Promise<{ path: string; backend: string; directory: string; managed: boolean; source: string } | null> {
  // Prefer the runtime copied into OpenChatCut's own resource directory.
  // OPENCHATCUT_QWEN3_TTS_SERVER is a migration/override fallback only.
  const root = runtimeRoot();
  let entries: string[] = [];
  try { entries = await readdir(root); } catch { entries = []; }
  const prefix = `${process.platform}-${process.arch}-`;
  const configuredBackend = getKey('QWEN3_TTS_BACKEND').trim().toLowerCase();
  const preference = ['vulkan', 'metal', 'cuda', 'cpu'];
  const order = preference.includes(configuredBackend)
    ? [configuredBackend, ...preference.filter((backend) => backend !== configuredBackend)]
    : preference;
  for (const backend of order) {
    const dir = join(root, prefix + backend);
    if (!entries.includes(prefix + backend)) continue;
    const path = join(dir, process.platform === 'win32' ? 'tts-server.exe' : 'tts-server');
    if (await isFile(path)) return { path, backend, directory: dir, managed: true, source: 'openchatcut-resources' };
  }
  const override = process.env.OPENCHATCUT_QWEN3_TTS_SERVER?.trim();
  if (override) {
    const path = resolve(override);
    if (await isFile(path)) return { path, backend: 'override', directory: dirname(path), managed: false, source: 'external-path' };
  }
  return null;
}
export class Qwen3RuntimeManager {
  private child: ChildProcess | null = null;
  private readonly exitHandler = (): void => {
    if (this.child && this.child.exitCode === null) this.child.kill();
  };
  constructor() {
    process.once('exit', this.exitHandler);
  }
  private startPromise: Promise<void> | null = null;
  private serverState: ServerState = 'stopped';
  private serverError = '';
  private stderrTail = '';
  private installChild: ChildProcess | null = null;
  private installTask: InstallTask = { status: 'idle', output: [] };
  private disposed = false;

  get baseUrl(): string {
    return (getKey('QWEN3_TTS_BASE_URL') || 'http://127.0.0.1:8080').trim().replace(/\/+$/, '');
  }
  private parseBaseUrl(): URL {
    let url: URL;
    try { url = new URL(this.baseUrl); } catch { throw new Error('QWEN3_TTS_BASE_URL must be an absolute HTTP URL'); }
    if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
      throw new Error('QWEN3_TTS_BASE_URL must use HTTP(S) without credentials, path, query, or fragment');
    }
    return url;
  }
  private async healthy(url: URL): Promise<boolean> {
    try { return (await fetch(new URL('/health', url), { signal: AbortSignal.timeout(1_500) })).ok; }
    catch { return false; }
  }
  async status(): Promise<{
    endpoint: string;
    serverState: ServerState;
    serverError?: string;
    runtime: { installed: boolean; available: boolean; backend?: string; source?: string; platform: string };
    models: Awaited<ReturnType<typeof inspectQwen3ModelFiles>>;
    install: InstallTask;
  }> {
    const url = this.parseBaseUrl();
    const [runtime, models, healthy] = await Promise.all([
      findRuntime(), inspectQwen3ModelFiles(runtimeProfile().rootDir), this.healthy(url),
    ]);
    if (this.child && this.child.exitCode === null && healthy) this.serverState = 'managed';
    else if (healthy && !this.child) this.serverState = 'external';
    else if (!healthy && !this.child && this.serverState !== 'error') this.serverState = 'stopped';
    return {
      endpoint: this.baseUrl, serverState: this.serverState,
      ...(this.serverError ? { serverError: this.serverError } : {}),
      runtime: { installed: Boolean(runtime?.managed), available: Boolean(runtime), ...(runtime ? { backend: runtime.backend, source: runtime.source } : {}), platform: `${process.platform}-${process.arch}` },
      models, install: { ...this.installTask, output: [...this.installTask.output] },
    };
  }
  async ensureRunning(): Promise<void> {
    if (this.disposed) throw new Error('Qwen3-TTS runtime manager is disposed');
    const url = this.parseBaseUrl();
    if (!isLoopback(url)) return;
    if (this.child && this.child.exitCode === null && this.serverState === 'managed') return;
    if (this.startPromise) return await this.startPromise;
    this.startPromise = this.startManaged(url);
    try { await this.startPromise; } finally { this.startPromise = null; }
  }
  private async startManaged(url: URL): Promise<void> {
    if (await this.healthy(url)) { if (!this.child) this.serverState = 'external'; return; }
    const models = await inspectQwen3ModelFiles(runtimeProfile().rootDir);
    if (!models.talker.valid || !models.codec.valid) {
      throw new Error('Import and verify both Qwen3-TTS GGUF model files in OpenChatCut Settings before starting the local runtime');
    }
    const runtime = await findRuntime();
    if (!runtime) throw new Error('Qwen3-TTS runtime is not installed. Use “Build local runtime” in Settings or run npm run setup:qwen3-tts.');
    const paths = qwen3ModelPaths(runtimeProfile().rootDir);
    this.serverError = ''; this.stderrTail = ''; this.serverState = 'starting';
    const device = runtime.backend === 'vulkan' ? 'Vulkan0'
      : runtime.backend === 'cuda' ? 'CUDA0'
      : runtime.backend === 'metal' ? 'MTL0'
      : null;
    const args = [
      '--model', paths.talker, '--codec', paths.codec, '--alias', 'qwen3-tts-base',
      '--host', url.hostname.replace(/^\[|\]$/g, ''), '--port', String(Number(url.port || 8080)),
      '--lang', getKey('QWEN3_TTS_LANGUAGE') || 'Russian',
      ...(device ? ['--device', device] : []),
    ];
    const child = spawn(runtime.path, args, { cwd: runtime.directory, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    this.child = child;
    child.stderr?.on('data', (chunk: Buffer) => { this.stderrTail = (this.stderrTail + chunk.toString('utf8')).slice(-8_000); });
    child.once('error', (error) => {
      if (this.child !== child) return;
      this.serverError = error.message; this.serverState = 'error'; this.child = null;
    });
    child.once('exit', (code, signal) => {
      if (this.child !== child) return;
      this.child = null;
      if (!this.disposed && this.serverState !== 'stopped') {
        this.serverState = 'error';
        this.serverError = `tts-server exited ${code ?? signal ?? 'unexpectedly'}${this.stderrTail ? ': ' + this.stderrTail.slice(-1_500) : ''}`;
      }
    });
    const deadline = Date.now() + 180_000;
    while (Date.now() < deadline) {
      if (this.child !== child || child.exitCode !== null) throw new Error(this.serverError || 'Qwen3-TTS server exited before becoming ready');
      if (await this.healthy(url)) { this.serverState = 'managed'; return; }
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 350));
    }
    await this.stop();
    throw new Error('Qwen3-TTS server did not become ready within 180 seconds' + (this.stderrTail ? ': ' + this.stderrTail.slice(-1_500) : ''));
  }
  startInstall(): InstallTask {
    if (process.versions.electron) throw new Error('The packaged application must include the prebuilt qwentts.cpp runtime; runtime building is available from the source checkout only.');
    if (this.installTask.status === 'running') return this.installTask;
    const script = join(process.cwd(), 'scripts', 'sync-qwen3-tts.mjs');
    if (!existsSync(script)) throw new Error('scripts/sync-qwen3-tts.mjs is not available in this checkout');
    this.installTask = { status: 'running', output: [], startedAt: new Date().toISOString() };
    const installEnv = { ...process.env };
    const configuredBackend = getKey('QWEN3_TTS_BACKEND').trim().toLowerCase();
    if (configuredBackend === 'auto') delete installEnv.OPENCHATCUT_QWEN3_TTS_BACKEND;
    else if (configuredBackend) installEnv.OPENCHATCUT_QWEN3_TTS_BACKEND = configuredBackend;
    const child = spawn(process.execPath, [script], { cwd: process.cwd(), env: installEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    this.installChild = child;
    const push = (chunk: Buffer): void => {
      this.installTask.output = [...this.installTask.output, ...chunk.toString('utf8').split(/\r?\n/).filter(Boolean)].slice(-30);
    };
    child.stdout?.on('data', push); child.stderr?.on('data', push);
    child.once('error', (error) => {
      this.installChild = null;
      this.installTask = { ...this.installTask, status: 'error', error: error.message, completedAt: new Date().toISOString() };
    });
    child.once('close', (code) => {
      this.installChild = null;
      this.installTask = code === 0
        ? { ...this.installTask, status: 'done', completedAt: new Date().toISOString() }
        : { ...this.installTask, status: 'error', error: `Runtime build exited with code ${code}`, completedAt: new Date().toISOString() };
    });
    return this.installTask;
  }
  async stop(): Promise<boolean> {
    const child = this.child;
    if (!child) { if (this.serverState !== 'external') this.serverState = 'stopped'; return false; }
    this.serverState = 'stopped'; this.child = null;
    if (child.exitCode !== null) return true;
    child.kill('SIGTERM');
    await new Promise<void>((resolvePromise) => {
      let settled = false;
      const finish = (): void => { if (settled) return; settled = true; clearTimeout(timer); resolvePromise(); };
      const timer = setTimeout(() => { child.kill('SIGKILL'); finish(); }, 5_000);
      child.once('close', finish);
    });
    return true;
  }
  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true; process.removeListener('exit', this.exitHandler); this.installChild?.kill('SIGTERM'); await this.stop();
  }
}
export function qwen3RuntimePlugin(manager: Qwen3RuntimeManager): Plugin {
  return {
    name: 'openchatcut-qwen3-runtime',
    configureServer(server) {
      server.httpServer?.once('close', () => { void manager.dispose(); });
      server.middlewares.use('/api/qwen3-runtime', async (req, res) => {
        const route = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/\/+$/, '') || '/';
        if (req.method === 'GET' && route === '/') {
          if (!editorCredentialAuthorized(req, false)) { req.resume(); sendJson(res, 403, { error: 'local editor request required' }); return; }
          try { sendJson(res, 200, await manager.status()); }
          catch (error) { sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) }); }
          return;
        }
        if (req.method !== 'POST' || !editorCredentialAuthorized(req, true)) {
          req.resume(); sendJson(res, 401, { error: 'local editor request required' }); return;
        }
        try {
          if (route === '/install') sendJson(res, 200, manager.startInstall());
          else if (route === '/start') { await manager.ensureRunning(); sendJson(res, 200, await manager.status()); }
          else if (route === '/stop') { await manager.stop(); sendJson(res, 200, await manager.status()); }
          else sendJson(res, 404, { error: 'unknown Qwen3 runtime action' });
        } catch (error) { sendJson(res, 400, { error: error instanceof Error ? error.message : String(error) }); }
      });
    },
  };
}
