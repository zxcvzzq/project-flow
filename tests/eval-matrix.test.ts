import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import http from 'node:http';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalAuthoringTaskBookDigest } from '../src/core/authoring-source-evidence.ts';
import {
  EvalHarnessError,
  loadEvalHarnessConfig,
} from '../src/core/eval-harness.ts';
import { prepareEvalMatrix, runEvalMatrix } from '../src/tools/eval-matrix.ts';
import type { EvalPreparedManifest, MatrixRunDeps, PrepareResult } from '../src/tools/eval-matrix.ts';

const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const MATRIX_CLI = join(REPO_ROOT, 'src/tools/eval-matrix.ts');
const EVAL_TASK_DIR = join(REPO_ROOT, 'docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks');
const EVAL_BASE = 'b2a25d567ec485b719eb5f4426d7b8f4795c12d2';
const RATES = { inputMiss: 300, cacheHit: 6, cacheWrite: 300, output: 1200 };
const OK_USAGE = { input: 10, output: 4, cacheRead: 5, cacheWrite: 2 };
const OK_CHARGE = 10 * 300 + 5 * 6 + 2 * 300 + 4 * 1200; // 8430
const TMP_ROOTS: string[] = [];
after(async () => {
  if (sharedPromise !== null) {
    try {
      const shared = await sharedPromise;
      shared.upstream.closeAllConnections();
      await new Promise<void>((done) => shared.upstream.close(() => done()));
    } catch { /* best effort */ }
  }
  for (const dir of TMP_ROOTS) {
    try { rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
  }
});

function tempRoot(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  TMP_ROOTS.push(dir);
  return dir;
}

function sha256(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

type UpstreamMode = 'ok' | 'missing-usage' | 'http401' | 'http429' | 'http500';

function sseBody(mode: UpstreamMode): string {
  if (mode === 'missing-usage') {
    return 'event: message_start\ndata: {"type":"message_start","message":{"usage":{"input_tokens":10,"cache_read_input_tokens":5,"output_tokens":0}}}\n\nevent: message_delta\ndata: {"type":"message_delta","usage":{"output_tokens":4}}\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n';
  }
  const usage = OK_USAGE;
  return 'event: message_start\ndata: ' + JSON.stringify({ type: 'message_start', message: { usage: { input_tokens: usage.input, cache_read_input_tokens: usage.cacheRead, cache_creation_input_tokens: usage.cacheWrite, output_tokens: 0 } } }) + '\n\nevent: message_delta\ndata: ' + JSON.stringify({ type: 'message_delta', usage: { output_tokens: usage.output } }) + '\n\nevent: message_stop\ndata: {"type":"message_stop"}\n\n';
}

const FAKE_EXECUTOR_SOURCE = [
  "import { renameSync, writeFileSync } from 'node:fs';",
  "import { createHash, randomUUID } from 'node:crypto';",
  "import { join } from 'node:path';",
  "const markerDir = process.env.FAKE_MARKER_DIR;",
  "const id = randomUUID();",
  "const markerPath = join(markerDir, 'marker-' + id + '.json');",
  "const writeMarkerAtomic = (value) => {",
  "  const tmpPath = markerPath + '.tmp';",
  "  writeFileSync(tmpPath, JSON.stringify(value, null, 2));",
  "  renameSync(tmpPath, markerPath);",
  "};",
  "const startedAt = Date.now();",
  "if (process.env.FAKE_EAGER_MARKER === '1') {",
  "  writeMarkerAtomic({",
  "    id, pid: process.pid, startedAt, endedAt: null,",
  "    stdinBytes: 0, stdinSha256: createHash('sha256').update(Buffer.alloc(0)).digest('hex'), stdinDump: null,",
  "    cwd: process.cwd(), HOME: process.env.HOME, DSH_HOME: process.env.DSH_HOME, TMPDIR: process.env.TMPDIR,",
  "    envHasLeak: Object.prototype.hasOwnProperty.call(process.env, 'SHOULD_NOT_LEAK'),",
  "    proxyUrl: process.env.FAKE_PROXY_URL ?? null, statuses: []",
  "  });",
  "}",
  "const chunks = [];",
  "process.stdin.on('data', (chunk) => chunks.push(chunk));",
  "process.stdin.on('end', async () => {",
  "  const stdin = Buffer.concat(chunks);",
  "  const dumpName = 'stdin-' + id + '.bin';",
  "  writeFileSync(join(markerDir, dumpName), stdin);",
  "  const marker = {",
  "    id, pid: process.pid, startedAt, endedAt: null,",
  "    stdinBytes: stdin.length, stdinSha256: createHash('sha256').update(stdin).digest('hex'), stdinDump: dumpName,",
  "    cwd: process.cwd(), HOME: process.env.HOME, DSH_HOME: process.env.DSH_HOME, TMPDIR: process.env.TMPDIR,",
  "    envHasLeak: Object.prototype.hasOwnProperty.call(process.env, 'SHOULD_NOT_LEAK'),",
  "    proxyUrl: process.env.FAKE_PROXY_URL ?? null, statuses: []",
  "  };",
  "  const writeMarker = () => writeMarkerAtomic(marker);",
  "  writeMarker();",
  "  const sleepMs = Number(process.env.FAKE_SLEEP_MS ?? '0');",
  "  if (sleepMs > 0) await new Promise((done) => setTimeout(done, sleepMs));",
  "  const requests = Number(process.env.FAKE_REQUESTS ?? '1');",
  "  for (let index = 0; index < requests; index += 1) {",
  "    try {",
  "      const response = await fetch(process.env.FAKE_PROXY_URL + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'fixture-model', max_tokens: 64, messages: [{ role: 'user', content: 'request-' + String(index) }] }) });",
  "      marker.statuses.push(response.status);",
  "      await response.text();",
  "    } catch (error) {",
  "      marker.statuses.push('fetch_error:' + String(error));",
  "    }",
  "  }",
  "  marker.endedAt = Date.now();",
  "  writeMarker();",
  "  const summary = { stdinBytes: stdin.length, stdinSha256: marker.stdinSha256, cwd: marker.cwd, home: marker.HOME, dshHome: marker.DSH_HOME, statuses: marker.statuses };",
  "  process.stdout.write(JSON.stringify(summary) + String.fromCharCode(10));",
  "  process.exitCode = Number(process.env.FAKE_EXIT ?? '0');",
  "});",
].join('\n');

interface SharedFixture {
  root: string;
  modelPath: string;
  toolPath: string;
  tasks: Array<{ label: string; taskId: string; taskPath: string; taskSha256: string; bookPath: string; bookSha256: string }>;
  arms: Array<Record<string, any>>;
  frozenFiles: Array<{ label: string; path: string; sha256: string }>;
  executorScript: string;
  upstream: http.Server;
  upstreamUrl: string;
  upstreamMode: UpstreamMode;
  hits: Buffer[];
  baseDir: string;
}

let sharedPromise: Promise<SharedFixture> | null = null;

async function getShared(): Promise<SharedFixture> {
  if (sharedPromise === null) sharedPromise = buildSharedFixture();
  return sharedPromise;
}

async function buildSharedFixture(): Promise<SharedFixture> {
  const root = tempRoot('pf-matrix-shared-');
  const baseDir = join(root, 'base');
  const frozenDir = join(root, 'frozen');
  mkdirSync(frozenDir, { recursive: true });
  const modelPath = join(frozenDir, 'models-eval.json');
  writeFileSync(modelPath, JSON.stringify({ profiles: [{ id: 'fixture-model', model: 'fixture-model' }] }) + '\n');
  const toolPath = join(frozenDir, 'tools.json');
  writeFileSync(toolPath, JSON.stringify({ permissions: ['read-repository', 'write-allowed-paths', 'execute-verification-commands'] }) + '\n');
  const taskDir = join(root, 'tasks');
  mkdirSync(taskDir, { recursive: true });
  const labels: Array<[string, string]> = [
    ['T1', 'PF-TOKEN-02-EVAL-01-T1'],
    ['T2', 'PF-TOKEN-02-EVAL-01-T2'],
    ['T3', 'PF-TOKEN-02-EVAL-01-T3'],
    ['T4', 'PF-TOKEN-02-EVAL-01-T4'],
  ];
  const tasks: SharedFixture['tasks'] = [];
  for (const [label, taskId] of labels) {
    const task = JSON.parse(readFileSync(join(EVAL_TASK_DIR, taskId + '.task.json'), 'utf8'));
    task.repo = { ...task.repo, path: REPO_ROOT };
    let book = readFileSync(join(EVAL_TASK_DIR, '任务书-' + taskId + '.md'), 'utf8');
    book = book.replace(/^title: .*$/m, 'title: "Task book · ' + taskId + '"');
    book = book.replace(/^# .*$/m, '# Task book · ' + taskId);
    task.authoring.content_sha256 = '0'.repeat(64);
    book = book.replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + '0'.repeat(64));
    const digest = canonicalAuthoringTaskBookDigest(JSON.stringify(task, null, 2), book);
    task.authoring.content_sha256 = digest;
    book = book.replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + digest);
    const taskPath = join(taskDir, taskId + '.task.json');
    const bookPath = join(taskDir, '任务书-' + taskId + '.md');
    writeFileSync(taskPath, JSON.stringify(task, null, 2));
    writeFileSync(bookPath, book);
    tasks.push({ label, taskId, taskPath, taskSha256: sha256(readFileSync(taskPath)), bookPath, bookSha256: sha256(readFileSync(bookPath)) });
  }
  const arms: Array<Record<string, any>> = [];
  for (const task of tasks) {
    for (const kind of ['FULL_DISPATCH', 'ROLE_VIEW'] as const) {
      const key = task.label + (kind === 'FULL_DISPATCH' ? '-F' : '-V');
      const arm: Record<string, any> = {
        key,
        taskLabel: task.label,
        kind,
        clonePath: join(baseDir, 'clones', key),
        runtimePath: join(baseDir, 'runtimes', key + '.json'),
        promptPath: join(baseDir, 'prompts', key + '.txt'),
        dispatchId: 'pf-eval-fixture-' + key,
      };
      if (kind === 'ROLE_VIEW') {
        arm.contractPath = join(baseDir, 'contracts', key + '.md');
        arm.viewPath = join(baseDir, 'views', key + '.txt');
      }
      arms.push(arm);
    }
  }
  const executorScript = join(root, 'fake-executor.mjs');
  writeFileSync(executorScript, FAKE_EXECUTOR_SOURCE);
  const shared = {
    root,
    modelPath,
    toolPath,
    tasks,
    arms,
    frozenFiles: [
      { label: 'model', path: modelPath, sha256: sha256(readFileSync(modelPath)) },
      { label: 'tools', path: toolPath, sha256: sha256(readFileSync(toolPath)) },
    ],
    executorScript,
    upstream: null as unknown as http.Server,
    upstreamUrl: '',
    upstreamMode: 'ok' as UpstreamMode,
    hits: [] as Buffer[],
    baseDir,
  };
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      shared.hits.push(Buffer.concat(chunks));
      const mode = shared.upstreamMode;
      if (mode === 'http401' || mode === 'http429' || mode === 'http500') {
        const status = mode === 'http401' ? 401 : mode === 'http429' ? 429 : 500;
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { type: 'provider_error', message: 'injected ' + String(status) } }));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end(sseBody(mode));
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address();
  if (address === null || typeof address === 'string') throw new Error('fixture upstream did not bind');
  shared.upstream = server;
  shared.upstreamUrl = 'http://127.0.0.1:' + String(address.port) + '/v1/messages';
  return shared;
}

interface RunConfigOptions {
  proxy?: Record<string, unknown>;
  executorEnv?: Record<string, string>;
  timeoutMs?: number;
}

function makeRunConfig(shared: SharedFixture, options: RunConfigOptions = {}) {
  const root = tempRoot('pf-matrix-run-');
  const markerDir = join(root, 'markers');
  mkdirSync(markerDir, { recursive: true });
  const runLabel = 'rt' + sha256(root).slice(0, 10);
  const executorEnv: Record<string, string> = {
    FAKE_PROXY_URL: '{proxyBaseUrl}',
    FAKE_MARKER_DIR: markerDir,
    FAKE_REQUESTS: '1',
    ...(options.executorEnv ?? {}),
  };
  const config: Record<string, any> = {
    schemaVersion: 1,
    kind: 'pf-eval-harness-config',
    rootDir: root,
    sourceRepo: REPO_ROOT,
    evalSourceBase: EVAL_BASE,
    approvalRef: 'APPROVAL-MATRIX-FIXTURE',
    runtime: { approvedMinutes: 30, approvedExtensionMinutes: 15 },
    tasks: shared.tasks.map((task) => ({ label: task.label, taskPath: task.taskPath, taskSha256: task.taskSha256, bookPath: task.bookPath, bookSha256: task.bookSha256 })),
    arms: JSON.parse(JSON.stringify(shared.arms)),
    runOrder: ['T1-F', 'T1-V', 'T2-F', 'T2-V', 'T3-V', 'T3-F', 'T4-V', 'T4-F'],
    executor: { command: process.execPath, args: [shared.executorScript], env: executorEnv, timeoutMs: options.timeoutMs ?? 20000 },
    proxy: {
      listenHost: '127.0.0.1',
      listenPort: 0,
      requestPath: '/v1/messages',
      upstreamUrl: shared.upstreamUrl,
      model: 'fixture-model',
      approvalRef: 'APPROVAL-MATRIX-FIXTURE',
      unit: 'u',
      totalCap: 5000000,
      perRequestCap: 500000,
      armSettledCapU: 1000000,
      armRequestCap: 8,
      upstreamTimeoutMs: 5000,
      maxResponseBytes: 1000000,
      ledgerPath: join(root, 'ledger.jsonl'),
      recordsDir: join(root, 'records'),
      rates: { ...RATES },
      ...(options.proxy ?? {}),
    },
    permissions: ['read-repository', 'write-allowed-paths', 'execute-verification-commands'],
    frozenFiles: shared.frozenFiles.map((file) => ({ ...file })),
    cloneMustNotContain: ['docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs', 'grader.mjs'],
    runLabel,
    runEvidenceRoot: join(root, 'evidence'),
    captureRoot: join(root, 'captures'),
    isolationRoot: join(root, 'isolations'),
    resultsPath: join(root, 'results.json'),
    preparedManifestPath: join(root, 'prepared.json'),
  };
  const configPath = join(root, 'config.json');
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
  return { root, configPath, markerDir, config, loaded: loadEvalHarnessConfig(configPath) };
}

function runNodeCli(args: string[]): Promise<{ status: number | null; stdout: string; stderr: string }> {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, args, { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.on('close', (code) => resolvePromise({ status: code, stdout, stderr }));
  });
}

function readMarkers(markerDir: string): any[] {
  if (!existsSync(markerDir)) return [];
  return readdirSync(markerDir)
    .filter((name) => name.startsWith('marker-') && name.endsWith('.json'))
    .map((name) => JSON.parse(readFileSync(join(markerDir, name), 'utf8')));
}

async function prepareAndRun(shared: SharedFixture, options: RunConfigOptions = {}, deps: MatrixRunDeps = {}) {
  const fixture = makeRunConfig(shared, options);
  const prepared = await prepareEvalMatrix(fixture.loaded);
  const result = await runEvalMatrix(fixture.loaded, deps);
  return { ...fixture, prepared, result };
}

test('prepare creates 8 fixed clean clones, runtimes and the 8 actual prompts with hash/byte records', async () => {
  const shared = await getShared();
  const fixture = makeRunConfig(shared);
  const prepared: PrepareResult = await prepareEvalMatrix(fixture.loaded);
  assert.equal(prepared.outcomes.length, 8);
  assert.equal(prepared.manifest.arms.length, 8);
  assert.deepEqual(prepared.manifest.order, fixture.config.runOrder);
  assert.equal(prepared.manifestSha256, sha256(readFileSync(fixture.loaded.config.preparedManifestPath)));
  for (const arm of prepared.manifest.arms) {
    const armSpec = fixture.config.arms.find((item: any) => item.key === arm.key);
    assert.ok(armSpec);
    const cloneReal = realpathSync(armSpec.clonePath);
    assert.equal(arm.cloneRealPath, cloneReal);
    assert.equal(arm.clonePath, armSpec.clonePath);
    assert.equal(arm.workdir, cloneReal);
    assert.equal(arm.baseline, EVAL_BASE);
    assert.equal(arm.approvalRef, 'APPROVAL-MATRIX-FIXTURE');
    const head = spawnSync('git', ['-C', cloneReal, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
    assert.equal(head.status, 0);
    assert.equal(head.stdout.trim(), EVAL_BASE);
    const status = spawnSync('git', ['-C', cloneReal, 'status', '--porcelain=v1', '--untracked-files=all'], { encoding: 'utf8' });
    assert.equal(status.stdout.trim(), '');
    assert.equal(existsSync(join(cloneReal, 'docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs')), false);
    assert.equal(existsSync(join(cloneReal, 'grader.mjs')), false);
    const runtime = JSON.parse(readFileSync(arm.runtimePath, 'utf8'));
    assert.equal(runtime.workdir, cloneReal);
    assert.equal(runtime.dispatchId, armSpec.dispatchId);
    assert.equal(runtime.baseline, EVAL_BASE);
    assert.equal(runtime.budget.approvalRef, 'APPROVAL-MATRIX-FIXTURE');
    assert.equal(runtime.taskId, shared.tasks.find((task) => task.label === arm.taskLabel)?.taskId);
    const promptBytes = readFileSync(arm.promptPath);
    assert.equal(promptBytes.length, arm.promptBytes);
    assert.equal(sha256(promptBytes), arm.promptSha256);
    assert.ok(promptBytes.length > 100);
    const promptText = promptBytes.toString('utf8');
    assert.ok(promptText.includes(arm.taskLabel === 'T1' ? 'PF-TOKEN-02-EVAL-01-T1' : 'PF-TOKEN-02-EVAL-01-' + arm.taskLabel));
    if (arm.kind === 'FULL_DISPATCH') {
      assert.match(promptText, /## 1\. Role playbook/);
      assert.equal(arm.roleGuidancePresent, null);
      const dispatch = spawnSync(process.execPath, [join(REPO_ROOT, 'src/cli.ts'), 'dispatch', '--task=' + shared.tasks.find((t) => t.label === arm.taskLabel)?.taskPath], { cwd: REPO_ROOT, maxBuffer: 64 * 1024 * 1024 });
      assert.equal(dispatch.status, 0);
      assert.ok(Buffer.from(dispatch.stdout).equals(promptBytes));
    } else {
      assert.equal(arm.viewPath !== null, true);
      assert.ok(readFileSync(arm.viewPath as string).equals(promptBytes));
      assert.equal(arm.viewSha256, arm.promptSha256);
      assert.equal(arm.viewBytes, arm.promptBytes);
      assert.equal(typeof arm.roleGuidancePresent, 'boolean');
      assert.ok(arm.contractPath !== null && existsSync(arm.contractPath));
      assert.equal(arm.contractSha256, sha256(readFileSync(arm.contractPath as string)));
    }
  }
  const again = await prepareEvalMatrix(fixture.loaded);
  assert.equal(again.manifestSha256, prepared.manifestSha256);
  assert.ok(again.outcomes.every((item) => item.clone === 'verified' && item.runtime === 'verified' && item.prompt === 'verified'));
});

test('prepare rejects frozen input hash drift before creating any clone', async () => {
  const shared = await getShared();
  const root = tempRoot('pf-matrix-drift-input-');
  const fixture = makeRunConfig(shared, {});
  const config = JSON.parse(readFileSync(fixture.configPath, 'utf8'));
  config.rootDir = root;
  config.tasks[0].taskSha256 = '0'.repeat(64);
  config.arms = config.arms.map((arm: any) => ({
    ...arm,
    clonePath: join(root, 'clones', arm.key),
    runtimePath: join(root, 'runtimes', arm.key + '.json'),
    promptPath: join(root, 'prompts', arm.key + '.txt'),
    ...(arm.kind === 'ROLE_VIEW' ? { contractPath: join(root, 'contracts', arm.key + '.md'), viewPath: join(root, 'views', arm.key + '.txt') } : {}),
  }));
  config.proxy = { ...config.proxy, ledgerPath: join(root, 'ledger.jsonl'), recordsDir: join(root, 'records') };
  config.runEvidenceRoot = join(root, 'evidence');
  config.captureRoot = join(root, 'captures');
  config.isolationRoot = join(root, 'isolations');
  config.resultsPath = join(root, 'results.json');
  config.preparedManifestPath = join(root, 'prepared.json');
  config.executor = { ...config.executor, env: { ...config.executor.env, FAKE_MARKER_DIR: join(root, 'markers') } };
  const configPath = join(root, 'config.json');
  writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
  const loaded = loadEvalHarnessConfig(configPath);
  await assert.rejects(
    () => prepareEvalMatrix(loaded),
    (error: unknown) => error instanceof EvalHarnessError && error.code === 'FROZEN_FILE_DRIFT',
  );
  assert.equal(existsSync(join(root, 'clones')), false);
  assert.equal(existsSync(join(root, 'prepared.json')), false);
});

test('prepare rejects an existing clone whose HEAD or cleanliness drifted', async () => {
  const shared = await getShared();
  const root = tempRoot('pf-matrix-wrong-clone-');
  const wrongRepo = join(root, 'wrong-clone');
  mkdirSync(wrongRepo, { recursive: true });
  spawnSync('git', ['init', '--quiet'], { cwd: wrongRepo });
  writeFileSync(join(wrongRepo, 'file.txt'), 'x\n');
  spawnSync('git', ['-C', wrongRepo, 'add', 'file.txt']);
  spawnSync('git', ['-C', wrongRepo, '-c', 'user.email=fixture@example.test', '-c', 'user.name=fixture', 'commit', '--quiet', '-m', 'wrong head']);
  const fixture = makeRunConfig(shared);
  const config = JSON.parse(readFileSync(fixture.configPath, 'utf8'));
  config.arms[0].clonePath = wrongRepo;
  writeFileSync(fixture.configPath, JSON.stringify(config, null, 2) + '\n');
  const loaded = loadEvalHarnessConfig(fixture.configPath);
  await assert.rejects(
    () => prepareEvalMatrix(loaded),
    (error: unknown) => error instanceof EvalHarnessError && error.code === 'CLONE_DRIFT',
  );
  assert.equal(existsSync(fixture.loaded.config.preparedManifestPath), false);
});

test('run preflight drift in any prompt/runtime/frozen file/clone rejects before any begin, ledger or spawn', async () => {
  const shared = await getShared();
  const cases: Array<{ expected: string; mutate: (manifest: EvalPreparedManifest, fixture: ReturnType<typeof makeRunConfig>) => Buffer; restore: (manifest: EvalPreparedManifest, original: Buffer) => void }> = [
    {
      expected: 'PROMPT_DRIFT',
      mutate: (manifest) => {
        const path = manifest.arms[0].promptPath;
        const original = readFileSync(path);
        writeFileSync(path, Buffer.concat([original, Buffer.from('\nTAMPERED\n')]));
        return original;
      },
      restore: (manifest, original) => writeFileSync(manifest.arms[0].promptPath, original),
    },
    {
      expected: 'RUNTIME_DRIFT',
      mutate: (manifest) => {
        const path = manifest.arms[0].runtimePath;
        const original = readFileSync(path);
        writeFileSync(path, Buffer.concat([original, Buffer.from(' ')]));
        return original;
      },
      restore: (manifest, original) => writeFileSync(manifest.arms[0].runtimePath, original),
    },
    {
      expected: 'FROZEN_FILE_DRIFT',
      mutate: (_manifest, fixture) => {
        const path = fixture.config.frozenFiles[0].path;
        const original = readFileSync(path);
        writeFileSync(path, Buffer.concat([original, Buffer.from(' ')]));
        return original;
      },
      restore: (_manifest, original) => writeFileSync(shared.modelPath, original),
    },
    {
      expected: 'CLONE_DIRTY',
      mutate: (manifest) => {
        const path = join(manifest.arms[0].cloneRealPath, 'preflight-drift-untracked.txt');
        writeFileSync(path, 'dirty\n');
        return Buffer.from(path);
      },
      restore: (_manifest, original) => rmSync(original.toString('utf8'), { force: true }),
    },
  ];
  for (const item of cases) {
    const fixture = makeRunConfig(shared);
    const prepared = await prepareEvalMatrix(fixture.loaded);
    assert.ok(prepared.manifest.arms.length === 8);
    const manifest = JSON.parse(readFileSync(fixture.loaded.config.preparedManifestPath, 'utf8')) as EvalPreparedManifest;
    const original = item.mutate(manifest, fixture);
    try {
      await assert.rejects(
        () => runEvalMatrix(fixture.loaded),
        (error: unknown) => error instanceof EvalHarnessError && error.code === item.expected,
      );
      assert.equal(existsSync(fixture.loaded.config.runEvidenceRoot), false, 'begin must not run on preflight drift');
      assert.equal(existsSync(fixture.loaded.config.proxy.ledgerPath), false, 'ledger must not be created on preflight drift');
      assert.equal(readMarkers(fixture.markerDir).length, 0, 'executor must not spawn on preflight drift');
      assert.equal(existsSync(fixture.loaded.config.resultsPath), false);
    } finally {
      item.restore(manifest, original);
    }
  }
});

test('happy path: 8 arms get raw prompt stdin, fresh isolated HOME/DSH_HOME, begin -> executor -> seal -> verify and honest metrics', async () => {
  const shared = await getShared();
  shared.upstreamMode = 'ok';
  shared.hits.length = 0;
  process.env.SHOULD_NOT_LEAK = 'top-secret-env';
  try {
    const run = await prepareAndRun(shared);
    const { result, markerDir, loaded } = run;
    assert.equal(result.globalStop, null);
    assert.equal(result.arms.length, 8);
    assert.equal(result.localEstimateAuthority, 'local-estimate-not-official-bill');
    const markers = readMarkers(markerDir);
    assert.equal(markers.length, 8);
    const manifest = JSON.parse(readFileSync(loaded.config.preparedManifestPath, 'utf8')) as EvalPreparedManifest;
    const homes = new Set<string>();
    const dshHomes = new Set<string>();
    let expectedSpent = 0;
    for (const arm of result.arms) {
      assert.equal(arm.status, 'completed', JSON.stringify(arm.errors));
      assert.equal(arm.errors.length, 0);
      const entry = manifest.arms.find((item) => item.key === arm.key) as EvalPreparedManifest['arms'][number];
      assert.equal(arm.prompt.sha256, entry.promptSha256);
      assert.equal(arm.prompt.bytes, entry.promptBytes);
      assert.equal(arm.runEvidence?.verificationStatus, 'verified');
      assert.equal(arm.runEvidence?.classification, 'success');
      assert.equal(arm.runEvidence?.verifyExitCode, 0);
      assert.equal(arm.runEvidence?.verifyOk, true);
      assert.equal(arm.runEvidence?.reasons.includes('all-checks-passed'), true);
      assert.ok(arm.executor !== null);
      assert.equal(arm.executor?.exitCode, 0);
      assert.equal(arm.executor?.timedOut, false);
      assert.equal(arm.executor?.spawnError, null);
      assert.equal(arm.metrics?.forwarded, 1);
      assert.equal(arm.metrics?.tokens.status, 'known');
      assert.equal(arm.metrics?.tokens.input, OK_USAGE.input);
      assert.equal(arm.metrics?.tokens.output, OK_USAGE.output);
      assert.equal(arm.metrics?.tokens.cacheRead, OK_USAGE.cacheRead);
      assert.equal(arm.metrics?.tokens.cacheWrite, OK_USAGE.cacheWrite);
      assert.equal(arm.metrics?.chargeEstimateU, OK_CHARGE);
      assert.equal(arm.metrics?.settleChargedU, OK_CHARGE);
      assert.equal(arm.metrics?.localEstimateAuthority, 'local-estimate-not-official-bill');
      assert.equal(arm.repeatReads.status, 'unknown');
      assert.equal(arm.repeatReads.value, null);
      assert.equal(arm.grader.diff, null);
      assert.equal(arm.grader.status, 'not-run-by-harness');
      expectedSpent += OK_CHARGE;
      assert.equal(arm.budget?.armSettledU, OK_CHARGE);
      assert.equal(arm.budget?.armSettledRequests, 1);
      assert.equal(arm.budget?.before?.spent, expectedSpent - OK_CHARGE);
      assert.equal(arm.budget?.after?.spent, expectedSpent);
      const marker = markers.find((item) => resolve(item.cwd) === entry.cloneRealPath) as any;
      assert.ok(marker, 'no marker for ' + arm.key);
      assert.equal(marker.stdinSha256, entry.promptSha256);
      assert.equal(marker.stdinBytes, entry.promptBytes);
      assert.ok(readFileSync(join(markerDir, marker.stdinDump)).equals(readFileSync(entry.promptPath)));
      assert.equal(marker.envHasLeak, false);
      assert.ok(typeof marker.HOME === 'string' && marker.HOME.startsWith(join(run.root, 'isolations', arm.runEvidence!.label)));
      assert.ok(typeof marker.DSH_HOME === 'string' && marker.DSH_HOME.startsWith(join(run.root, 'isolations', arm.runEvidence!.label)));
      assert.notEqual(marker.HOME, marker.DSH_HOME);
      assert.ok(!homes.has(marker.HOME));
      assert.ok(!dshHomes.has(marker.DSH_HOME));
      homes.add(marker.HOME);
      dshHomes.add(marker.DSH_HOME);
      // begin -> executor -> seal ordering from real filesystem observation
      const pack = arm.runEvidence!.pack;
      const claimMtime = statSync(join(pack, 'claim.json')).mtimeMs;
      const manifestMtime = statSync(join(pack, 'manifest.json')).mtimeMs;
      assert.ok(claimMtime <= marker.startedAt + 2, 'claim must precede executor start');
      assert.ok(marker.endedAt <= manifestMtime + 2, 'manifest must be sealed after executor end');
      for (const role of ['request', 'stdout', 'stderr', 'final', 'budget-before', 'budget-after', 'session-trace']) {
        assert.equal(existsSync(join(pack, 'raw', role)), true, 'missing pack raw role ' + role);
      }
      const requestRole = JSON.parse(readFileSync(join(pack, 'raw', 'request'), 'utf8'));
      assert.ok(Buffer.from(requestRole.stdinBase64, 'base64').equals(readFileSync(entry.promptPath)));
      assert.equal(requestRole.promptSha256, entry.promptSha256);
    }
    assert.equal(shared.hits.length, 8);
    assert.equal(result.ledger.summary?.spent, expectedSpent);
    assert.equal(result.ledger.summary?.active, null);
    assert.equal(result.ledger.summary?.exceeded, false);
    const saved = JSON.parse(readFileSync(loaded.config.resultsPath, 'utf8'));
    assert.equal(saved.arms.length, 8);
    assert.equal(saved.globalStop, null);
    assert.equal(saved.ledger.summary.spent, expectedSpent);
  } finally {
    delete process.env.SHOULD_NOT_LEAK;
    shared.upstreamMode = 'ok';
  }
});

test('metrics unknown: missing upstream usage settles worst-case, never zero and never success', async () => {
  const shared = await getShared();
  shared.upstreamMode = 'missing-usage';
  try {
    const run = await prepareAndRun(shared, { proxy: { perRequestCap: 200000, armSettledCapU: 1000000 } });
    const { result } = run;
    assert.equal(result.globalStop, null);
    assert.equal(result.arms.length, 8);
    for (const arm of result.arms) {
      assert.equal(arm.status, 'completed_metrics_unknown');
      assert.equal(arm.runEvidence?.verificationStatus, 'verified');
      assert.equal(arm.runEvidence?.classification, 'unknown');
      assert.equal(arm.runEvidence?.verifyExitCode, 1);
      assert.equal(arm.runEvidence?.verifyOk, false);
      assert.equal(arm.metrics?.tokens.status, 'unknown');
      assert.equal(arm.metrics?.tokens.input, null);
      assert.equal(arm.metrics?.tokens.output, null);
      assert.equal(arm.metrics?.chargeEstimateU, null);
      assert.equal(arm.metrics?.locallyComputedChargeEstimateU, null);
      assert.equal(arm.metrics?.usageUnknownRequests, 1);
      assert.equal(arm.metrics?.settleChargedU, 200000);
      assert.equal(arm.budget?.armSettledU, 200000);
    }
    assert.equal(result.ledger.summary?.spent, 8 * 200000);
    const saved = JSON.parse(readFileSync(run.loaded.config.resultsPath, 'utf8'));
    assert.equal(saved.arms[0].metrics.chargeEstimateU, null);
    assert.ok(!JSON.stringify(saved.arms[0].metrics).includes('"chargeEstimateU":0'));
  } finally {
    shared.upstreamMode = 'ok';
  }
});

test('PF-CI-REPAIR-03 C2: all four temporary task copies point repo.path at this checkout and keep a valid canonical digest', async () => {
  const shared = await getShared();
  assert.equal(shared.tasks.length, 4);
  for (const spec of shared.tasks) {
    const taskRaw = readFileSync(spec.taskPath, 'utf8');
    const bookRaw = readFileSync(spec.bookPath, 'utf8');
    const task = JSON.parse(taskRaw);
    assert.equal(task.repo.path, REPO_ROOT, spec.label + ' temporary task repo.path must target this checkout');
    assert.equal(task.repo.branch, 'main');
    assert.equal(task.repo.head, EVAL_BASE);
    assert.equal(task.repo.tree, 'a83656aba98232b438eb17b6d41430a1e27f6c7d');
    const digest = canonicalAuthoringTaskBookDigest(taskRaw, bookRaw);
    assert.equal(task.authoring.content_sha256, digest);
    assert.match(bookRaw, new RegExp('^  content_sha256: ' + digest + '$', 'm'));
    assert.equal(spec.taskSha256, sha256(taskRaw));
    assert.equal(spec.bookSha256, sha256(bookRaw));
  }
});

test('PF-CI-REPAIR-03 C2: a task whose repo.path points at a missing foreign host directory still fails closed before any executor starts', async () => {
  const shared = await getShared();
  const original = shared.tasks[0];
  const root = tempRoot('pf-matrix-foreign-repo-');
  const task = JSON.parse(readFileSync(original.taskPath, 'utf8'));
  task.repo = { ...task.repo, path: join(root, 'nonexistent-foreign-host', 'project-flow') };
  task.authoring.content_sha256 = '0'.repeat(64);
  let book = readFileSync(original.bookPath, 'utf8').replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + '0'.repeat(64));
  const digest = canonicalAuthoringTaskBookDigest(JSON.stringify(task, null, 2), book);
  task.authoring.content_sha256 = digest;
  book = book.replace(/(^  content_sha256: )[0-9a-f]{64}$/m, '$1' + digest);
  const taskRaw = JSON.stringify(task, null, 2);
  const taskPath = join(root, original.taskId + '.task.json');
  const bookPath = join(root, '任务书-' + original.taskId + '.md');
  writeFileSync(taskPath, taskRaw);
  writeFileSync(bookPath, book);
  const baseDir = join(root, 'base');
  const tampered: SharedFixture = {
    ...shared,
    root,
    arms: shared.arms.map((arm) => ({
      ...arm,
      clonePath: join(baseDir, 'clones', arm.key),
      runtimePath: join(baseDir, 'runtimes', arm.key + '.json'),
      promptPath: join(baseDir, 'prompts', arm.key + '.txt'),
      ...(arm.kind === 'ROLE_VIEW'
        ? { contractPath: join(baseDir, 'contracts', arm.key + '.md'), viewPath: join(baseDir, 'views', arm.key + '.txt') }
        : {}),
    })),
    tasks: shared.tasks.map((spec) => spec === original
      ? { ...spec, taskPath, taskSha256: sha256(taskRaw), bookPath, bookSha256: sha256(book) }
      : spec),
  };
  const fixture = makeRunConfig(tampered);
  const prepared = await prepareEvalMatrix(fixture.loaded);
  assert.equal(prepared.outcomes.length, 8);
  const result = await runEvalMatrix(fixture.loaded);
  assert.equal(result.globalStop?.reason, 'evidence_integrity_failure');
  assert.match(String(result.globalStop?.detail ?? ''), /task\.repo\.path does not resolve/);
  assert.equal(readMarkers(fixture.markerDir).length, 0);
});

test('single-arm budget_truncated stops only that arm: every arm is still attempted and the matrix continues', async () => {
  const shared = await getShared();
  shared.upstreamMode = 'ok';
  try {
    const hitsBefore = shared.hits.length;
    const run = await prepareAndRun(shared, {
      executorEnv: { FAKE_REQUESTS: '2' },
      proxy: { armSettledCapU: 5000, armRequestCap: 10 },
    });
    const { result, markerDir } = run;
    assert.equal(result.globalStop, null);
    assert.equal(readMarkers(markerDir).length, 8);
    for (const arm of result.arms) {
      assert.equal(arm.status, 'budget_truncated');
      assert.equal(arm.metrics?.forwarded, 1);
      assert.equal(arm.metrics?.localRejected, 1);
      assert.equal(arm.metrics?.localRejectReasons.arm_budget_truncated, 1);
      assert.equal(arm.budget?.armSettledU, OK_CHARGE);
      assert.equal(arm.budget?.armSettledRequests, 1);
      assert.equal(arm.runEvidence?.verificationStatus, 'verified');
      assert.equal(arm.runEvidence?.classification, 'success');
    }
    assert.equal(shared.hits.length - hitsBefore, 8);
    assert.equal(result.ledger.summary?.spent, 8 * OK_CHARGE);
    assert.equal(result.ledger.summary?.active, null);
  } finally {
    shared.upstreamMode = 'ok';
  }
});

test('global total cap refusal before the next arm stops the whole matrix and marks remaining arms not_run', async () => {
  const shared = await getShared();
  shared.upstreamMode = 'ok';
  try {
    const run = await prepareAndRun(shared, { proxy: { totalCap: 150000, perRequestCap: 150000 } });
    const { result, markerDir } = run;
    assert.equal(result.globalStop?.reason, 'global_cap_exhausted');
    assert.equal(readMarkers(markerDir).length, 1);
    assert.equal(result.arms.length, 8);
    assert.equal(result.arms[0]?.status, 'completed');
    assert.equal(result.arms[1]?.status, 'not_run_global_stop');
    assert.equal(result.arms[1]?.errors[0]?.code, 'GLOBAL_CAP_EXHAUSTED');
    for (const arm of result.arms.slice(2)) {
      assert.equal(arm.status, 'not_run_global_stop');
      assert.equal(arm.errors[0]?.code, 'GLOBAL_STOP');
    }
    for (const arm of result.arms.slice(1)) {
      assert.equal(arm.executor, null);
      assert.equal(arm.runEvidence, null);
      assert.equal(arm.metrics, null);
    }
    assert.equal(result.ledger.summary?.spent, OK_CHARGE);
    assert.equal(result.ledger.summary?.remaining, 150000 - OK_CHARGE);
    const saved = JSON.parse(readFileSync(run.loaded.config.resultsPath, 'utf8'));
    assert.equal(saved.globalStop.reason, 'global_cap_exhausted');
    assert.equal(saved.arms.length, 8);
  } finally {
    shared.upstreamMode = 'ok';
  }
});

test('provider auth failure stops the whole matrix; vendor quota failure stops it the same way', async () => {
  const shared = await getShared();
  for (const [mode, expectedReason] of [['http401', 'provider_auth_failure'], ['http429', 'provider_quota_failure']] as const) {
    shared.upstreamMode = mode;
    try {
      const run = await prepareAndRun(shared, { proxy: { perRequestCap: 200000 } });
      const { result, markerDir } = run;
      assert.equal(result.globalStop?.reason, expectedReason);
      assert.equal(readMarkers(markerDir).length, 1);
      assert.equal(result.arms[0]?.status, 'global_stopped');
      assert.ok(result.arms[0]?.errors.some((error) => error.code === expectedReason.toUpperCase()));
      assert.equal(result.arms[0]?.budget?.armSettledU, 200000);
      for (const arm of result.arms.slice(1)) assert.equal(arm.status, 'not_run_global_stop');
      assert.equal(result.ledger.summary?.spent, 200000);
      assert.equal(result.ledger.summary?.active, null);
    } finally {
      shared.upstreamMode = 'ok';
    }
  }
});

test('executor timeout and nonzero exit are arm-level failures: every arm is attempted and the matrix does not stop', async () => {
  const shared = await getShared();
  shared.upstreamMode = 'ok';
  try {
    // Deterministic timeout fixture: FAKE_EXECUTOR_SOURCE writes an atomic eager marker at process
    // start (before stdin end), sleeps far longer than the timeout, and 5000ms leaves ample room
    // for Node v24 cold start under a loaded full-suite run.
    const timeoutRun = await prepareAndRun(shared, { executorEnv: { FAKE_SLEEP_MS: '60000', FAKE_REQUESTS: '0', FAKE_EAGER_MARKER: '1' }, timeoutMs: 5000 });
    assert.equal(timeoutRun.result.globalStop, null);
    assert.equal(readMarkers(timeoutRun.markerDir).length, 8);
    for (const arm of timeoutRun.result.arms) {
      assert.equal(arm.status, 'executor_timeout');
      assert.equal(arm.executor?.timedOut, true);
      assert.ok(arm.errors.some((error) => error.code === 'EXECUTOR_TIMEOUT'));
      assert.equal(arm.budget?.armSettledU, 0);
    }
    const exitRun = await prepareAndRun(shared, { executorEnv: { FAKE_EXIT: '3', FAKE_REQUESTS: '1' } });
    assert.equal(exitRun.result.globalStop, null);
    assert.equal(readMarkers(exitRun.markerDir).length, 8);
    for (const arm of exitRun.result.arms) {
      assert.equal(arm.status, 'executor_failed');
      assert.equal(arm.executor?.exitCode, 3);
      assert.ok(arm.errors.some((error) => error.code === 'EXECUTOR_EXIT_NONZERO'));
      assert.equal(arm.runEvidence?.verificationStatus, 'verified');
      assert.equal(arm.runEvidence?.classification, 'failure');
      assert.equal(arm.runEvidence?.verifyExitCode, 0);
    }
    assert.equal(exitRun.result.ledger.summary?.spent, 8 * OK_CHARGE);
  } finally {
    shared.upstreamMode = 'ok';
  }
});

test('seal failure or verify integrity failure stops the entire matrix and records the failed arm', async () => {
  const shared = await getShared();
  shared.upstreamMode = 'ok';
  try {
    const sealRun = await prepareAndRun(shared, {}, {
      seal: (() => { throw new Error('injected seal failure'); }) as unknown as MatrixRunDeps['seal'],
    });
    assert.equal(sealRun.result.globalStop?.reason, 'evidence_integrity_failure');
    assert.equal(readMarkers(sealRun.markerDir).length, 1);
    assert.equal(sealRun.result.arms[0]?.status, 'evidence_failed');
    assert.ok(sealRun.result.arms[0]?.errors.some((error) => error.message.includes('injected seal failure')));
    assert.ok(sealRun.result.arms[0]?.executor !== null);
    for (const arm of sealRun.result.arms.slice(1)) assert.equal(arm.status, 'not_run_global_stop');
    assert.equal(sealRun.result.ledger.summary?.active, null);

    const verifyRun = await prepareAndRun(shared, {}, {
      verify: () => ({ exitCode: 1, json: { schemaVersion: 1, derived: true, command: 'verify', ok: false, classification: 'unknown', verification: { status: 'failed', manifestSha256: null, errors: ['injected-tamper'], checks: [] }, reasons: ['injected-tamper'] }, stdout: '', stderr: '' }),
    });
    assert.equal(verifyRun.result.globalStop?.reason, 'evidence_integrity_failure');
    assert.equal(readMarkers(verifyRun.markerDir).length, 1);
    assert.equal(verifyRun.result.arms[0]?.status, 'evidence_failed');
    assert.ok(verifyRun.result.arms[0]?.errors.some((error) => error.code === 'EVIDENCE_INTEGRITY_FAILED'));
    assert.equal(verifyRun.result.arms[0]?.runEvidence?.verificationStatus, 'failed');
    for (const arm of verifyRun.result.arms.slice(1)) assert.equal(arm.status, 'not_run_global_stop');
  } finally {
    shared.upstreamMode = 'ok';
  }
});

test('run refuses existing results or ledger before any begin/spawn, and the CLI prepare/run entry points work', async () => {
  const shared = await getShared();
  shared.upstreamMode = 'ok';
  try {
    // existing results
    {
      const fixture = makeRunConfig(shared);
      await prepareEvalMatrix(fixture.loaded);
      writeFileSync(fixture.loaded.config.resultsPath, 'occupied\n');
      await assert.rejects(() => runEvalMatrix(fixture.loaded), (error: unknown) => error instanceof EvalHarnessError && error.code === 'RESULTS_EXISTS');
      assert.equal(readMarkers(fixture.markerDir).length, 0);
      assert.equal(existsSync(fixture.loaded.config.runEvidenceRoot), false);
    }
    // existing ledger
    {
      const fixture = makeRunConfig(shared);
      await prepareEvalMatrix(fixture.loaded);
      writeFileSync(fixture.loaded.config.proxy.ledgerPath, 'occupied\n');
      await assert.rejects(() => runEvalMatrix(fixture.loaded), (error: unknown) => error instanceof EvalHarnessError && error.code === 'LEDGER_EXISTS');
      assert.equal(readMarkers(fixture.markerDir).length, 0);
      assert.equal(existsSync(fixture.loaded.config.runEvidenceRoot), false);
    }
    // CLI prepare + run (async spawn so the in-test loopback upstream can serve the CLI's executor children)
    {
      const fixture = makeRunConfig(shared);
      const prepared = await runNodeCli([MATRIX_CLI, 'prepare', '--config=' + fixture.configPath, '--json']);
      assert.equal(prepared.status, 0, prepared.stdout + prepared.stderr);
      const prepJson = JSON.parse(prepared.stdout);
      assert.equal(prepJson.ok, true);
      assert.equal(prepJson.command, 'prepare');
      assert.equal(prepJson.arms.length, 8);
      const run = await runNodeCli([MATRIX_CLI, 'run', '--config=' + fixture.configPath, '--json']);
      assert.equal(run.status, 0, run.stdout.slice(0, 1000) + run.stderr.slice(0, 1000));
      const runJson = JSON.parse(run.stdout);
      assert.equal(runJson.ok, true);
      assert.equal(runJson.command, 'run');
      assert.equal(runJson.result.arms.length, 8);
      assert.ok(runJson.result.arms.every((arm: any) => arm.status === 'completed'));
      assert.equal(readMarkers(fixture.markerDir).length, 8);
      assert.equal(existsSync(fixture.loaded.config.resultsPath), true);
    }
  } finally {
    shared.upstreamMode = 'ok';
  }
});
