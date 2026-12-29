import { createHash } from 'node:crypto';
import { chmod, cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';

export const QWENTTS_COMMIT = 'f7e9ad57e01b2fb6a3f55785d683e09a19cc0153';
export const QWENTTS_REPOSITORY = 'https://github.com/ServeurpersoCom/qwentts.cpp.git';
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SOURCE = join(ROOT, 'vendor', 'qwentts.cpp');
const BUILD_ROOT = join(ROOT, '.cache', 'qwen3-tts');
const OUTPUT_ROOT = join(ROOT, 'desktop-resources', 'qwen3-tts');

export function chooseQwenBackend(platform, env = process.env) {
  const requested = env.OPENCHATCUT_QWEN3_TTS_BACKEND?.trim().toLowerCase();
  if (requested) {
    if (!['cpu', 'vulkan', 'cuda', 'metal'].includes(requested)) throw new Error('OPENCHATCUT_QWEN3_TTS_BACKEND must be cpu, vulkan, cuda, or metal');
    if (requested === 'metal' && platform !== 'darwin') throw new Error('Metal backend requires macOS');
    if (requested === 'cuda' && platform === 'darwin') throw new Error('CUDA backend is not supported on macOS');
    if (requested === 'vulkan' && !env.VULKAN_SDK && !env.OPENCHATCUT_QWEN3_TTS_SERVER) throw new Error('Building the Vulkan backend from source requires the Vulkan SDK (set VULKAN_SDK after installing it)');
    return requested;
  }
  if (platform === 'darwin') return 'metal';
  if (env.VULKAN_SDK) return 'vulkan';
  if (env.CUDA_PATH || env.CUDAToolkit_ROOT) return 'cuda';
  return 'cpu';
}
export function qwenCmakeOptions(backend) {
  return [
    '-DGGML_VULKAN=' + (backend === 'vulkan' ? 'ON' : 'OFF'),
    '-DGGML_CUDA=' + (backend === 'cuda' ? 'ON' : 'OFF'),
    '-DGGML_METAL=' + (backend === 'metal' ? 'ON' : 'OFF'),
    '-DGGML_SYCL=OFF',
  ];
}
export function usageProbeProblem(code, output) {
  if (!/usage:/i.test(output) || !/--model/i.test(output) || !/--codec/i.test(output)) return 'tts-server did not print its expected command usage';
  if (code !== 1 && code !== 0) return `tts-server usage probe exited ${code}`;
  return null;
}
function run(command, args, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      cwd: options.cwd ?? ROOT, env: options.env ?? process.env, windowsHide: true,
      stdio: options.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit',
    });
    let stdout = '', stderr = '';
    const limit = 12_000;
    child.stdout?.on('data', (chunk) => { stdout = (stdout + chunk.toString('utf8')).slice(-limit); });
    child.stderr?.on('data', (chunk) => { stderr = (stderr + chunk.toString('utf8')).slice(-limit); });
    child.once('error', rejectPromise);
    child.once('close', (code) => {
      const result = { code: code ?? -1, stdout, stderr, output: stdout + '\n' + stderr };
      if (code === 0 || (options.acceptUsageExit && usageProbeProblem(code ?? -1, result.output) === null)) resolvePromise(result);
      else rejectPromise(new Error(`${command} ${args.join(' ')} failed (${code}):\n${result.output.slice(-4000)}`));
    });
  });
}
async function walkFiles(root, current = root, output = []) {
  let entries = [];
  try { entries = await readdir(current, { withFileTypes: true }); } catch { return output; }
  for (const entry of entries) {
    const path = join(current, entry.name);
    if (entry.isDirectory()) await walkFiles(root, path, output);
    else if (entry.isFile()) output.push(path);
  }
  return output;
}
async function findServerBinary(directory) {
  const expected = process.platform === 'win32' ? 'tts-server.exe' : 'tts-server';
  return (await walkFiles(directory)).find((path) => basename(path) === expected) ?? null;
}
async function copyRuntimeDirectory(binary, buildRoot, outputDir) {
  await rm(outputDir, { recursive: true, force: true });
  await mkdir(outputDir, { recursive: true });
  const stagedBinary = join(outputDir, basename(binary));
  await cp(binary, stagedBinary);
  if (process.platform !== 'win32') await chmod(stagedBinary, 0o755);
  const extension = process.platform === 'win32' ? '.dll' : process.platform === 'darwin' ? '.dylib' : '.so';
  const files = await walkFiles(buildRoot);
  const copied = new Set([basename(binary)]);
  for (const source of files) {
    if (!source.toLowerCase().endsWith(extension)) continue;
    const name = basename(source);
    if (copied.has(name)) continue;
    copied.add(name);
    await cp(source, join(outputDir, name));
  }
}
async function ensureSource() {
  await run('git', ['submodule', 'update', '--init', '--recursive', '--', 'vendor/qwentts.cpp']);
  if (!existsSync(join(SOURCE, 'CMakeLists.txt'))) throw new Error('qwentts.cpp source submodule is unavailable; initialize vendor/qwentts.cpp first');
  const result = await run('git', ['rev-parse', 'HEAD'], { cwd: SOURCE, capture: true });
  const actual = result.stdout.trim();
  if (actual !== QWENTTS_COMMIT) throw new Error(`qwentts.cpp submodule is at ${actual}; expected pinned commit ${QWENTTS_COMMIT}`);
}
async function writeProvenance(binary, outputDir, backend, source) {
  const bytes = await readFile(binary);
  const licenseSource = join(ROOT, 'licenses', 'qwentts.cpp-MIT.txt');
  if (existsSync(licenseSource)) await cp(licenseSource, join(outputDir, 'qwentts-LICENSE.txt'));
  const record = {
    runtime: 'qwentts.cpp', upstreamRepository: QWENTTS_REPOSITORY, upstreamCommit: QWENTTS_COMMIT,
    upstreamLicense: 'MIT', source, backend, platform: `${process.platform}-${process.arch}`,
    binaryBytes: bytes.length, binarySha256: createHash('sha256').update(bytes).digest('hex'),
    createdAt: new Date().toISOString(),
  };
  await writeFile(join(outputDir, 'openchatcut-provenance.json'), JSON.stringify(record, null, 2) + '\n');
  return record;
}
async function provisionOverride(override, outputDir) {
  const binary = resolve(override);
  const expected = process.platform === 'win32' ? 'tts-server.exe' : 'tts-server';
  if (!existsSync(binary) || basename(binary).toLowerCase() !== expected.toLowerCase()) {
    throw new Error('OPENCHATCUT_QWEN3_TTS_SERVER must point to an existing tts-server executable');
  }
  await copyRuntimeDirectory(binary, dirname(binary), outputDir);
  return { binary: join(outputDir, basename(binary)), source: 'override' };
}
async function provisionFromSource(outputDir, backend) {
  await ensureSource();
  const buildDir = join(BUILD_ROOT, `${process.platform}-${process.arch}-${backend}`);
  await run('cmake', ['--version'], { capture: true });
  await run('cmake', ['-S', SOURCE, '-B', buildDir, '-DCMAKE_BUILD_TYPE=Release', ...qwenCmakeOptions(backend)]);
  await run('cmake', ['--build', buildDir, '--config', 'Release', '--target', 'tts-server', '--parallel']);
  const binary = await findServerBinary(buildDir);
  if (!binary) throw new Error('CMake completed but tts-server executable was not found in the build output');
  await copyRuntimeDirectory(binary, buildDir, outputDir);
  return { binary: join(outputDir, basename(binary)), source: 'source-build' };
}
export async function provisionQwenRuntime(env = process.env) {
  const backend = chooseQwenBackend(process.platform, env);
  const outputDir = join(OUTPUT_ROOT, `${process.platform}-${process.arch}-${backend}`);
  const provisioned = env.OPENCHATCUT_QWEN3_TTS_SERVER
    ? await provisionOverride(env.OPENCHATCUT_QWEN3_TTS_SERVER, outputDir)
    : await provisionFromSource(outputDir, backend);
  const probe = await run(provisioned.binary, [], { cwd: outputDir, capture: true, acceptUsageExit: true });
  const problem = usageProbeProblem(probe.code, probe.output);
  if (problem) throw new Error(problem);
  const record = await writeProvenance(provisioned.binary, outputDir, backend, provisioned.source);
  console.log(`[qwen3-tts] ${process.platform}-${process.arch}-${backend} ready: ${provisioned.binary} (${record.binaryBytes} bytes)`);
  return { binary: provisioned.binary, outputDir, backend, record };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  provisionQwenRuntime().catch((error) => {
    console.error('[qwen3-tts] ' + (error instanceof Error ? error.message : String(error)));
    process.exitCode = 1;
  });
}
