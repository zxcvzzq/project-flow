/**
 * Offline end-to-end tests for the flow sched CLI (PF-SCHED-CLI-01).
 *
 * Every case drives the real CLI in a subprocess: node src/cli.ts sched ...
 * inside a temporary git repository with local Node mock executors only.
 * No network, no real model, no third-party dependencies, no timers.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { replaySchedulerEvents } from '../src/core/scheduler.ts';
import type { SchedulerEvent, SchedulerState } from '../src/core/scheduler.ts';
import { acquireFullCheckSlot, releaseFullCheckSlot } from '../src/core/scheduler-store.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');
const NOW = '2026-12-24T12:00:00.000Z';

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function tempDir(prefix = 'pf-sched-e2e-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function git(cwd: string, args: string[]): string {
  return execFileSync('git', ['-c', 'core.quotePath=false', ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
}

function readJson(path: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
}

function runCli(args: string[], options: { cwd?: string } = {}): CliResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: options.cwd ?? ROOT,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    timeout: 180000,
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function jsonOf(result: CliResult, label = 'cli'): Record<string, unknown> {
  assert.equal(result.stderr, '', label + ': --json must keep stderr strictly empty, got: ' + result.stderr);
  assert.ok(result.stdout.endsWith('\n'), label + ': stdout must end with a newline');
  const lines = result.stdout.slice(0, -1).split('\n');
  assert.equal(lines.length, 1, label + ': stdout must be exactly one JSON line, got ' + lines.length + ': ' + result.stdout);
  const parsed = JSON.parse(result.stdout) as unknown;
  assert.ok(typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed), label + ': JSON object expected');
  return parsed as Record<string, unknown>;
}

function snapshotTree(root: string, ignoreRoot: string[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string, rel: string): void => {
    for (const name of readdirSync(dir).sort()) {
      if (rel === '' && ignoreRoot.includes(name)) continue;
      const abs = join(dir, name);
      const child = rel === '' ? name : rel + '/' + name;
      const st = statSync(abs);
      if (st.isDirectory()) {
        out[child + '/'] = 'dir';
        walk(abs, child);
      } else {
        out[child] = sha256(readFileSync(abs));
      }
    }
  };
  walk(root, '');
  return out;
}

function repoSnapshot(repo: string): Record<string, string> {
  return snapshotTree(repo, ['.git']);
}

function readJournal(env: Env): SchedulerEvent[] {
  const text = readFileSync(join(env.stateDir, 'sched-events.jsonl'), 'utf8');
  return text.split('\n').filter((line) => line.trim() !== '').map((line) => JSON.parse(line) as SchedulerEvent);
}

function replayOf(env: Env): SchedulerState {
  return replaySchedulerEvents(readJournal(env));
}

interface AuditPair {
  auditorTaskId: string;
  targetTaskIds: string[];
}

interface TaskDef {
  id: string;
  role: 'builder' | 'ops' | 'auditor' | 'reviewer';
  allowed?: string[];
  depends?: string[];
}

interface Env {
  root: string;
  repo: string;
  stateDir: string;
  manifestPath: string;
  modelsPath: string;
  baseCommit: string;
  setupCommit: string;
  batchId: string;
  taskIds: string[];
  auditPairs: AuditPair[];
  defs: TaskDef[];
  bridgeScriptPath: string;
  bridgeConfigPath: string;
  recordDir: string;
  bridgeCmd: string;
}

interface EnvOptions {
  auditPairs?: AuditPair[];
  maxParallel?: number;
  auditorReadOnly?: boolean;
  builderCandidates?: string[];
  batchId?: string;
}

function createEnv(defs: TaskDef[], options: EnvOptions = {}): Env {
  const root = tempDir();
  const repo = join(root, 'repo');
  mkdirSync(repo, { recursive: true });
  git(repo, ['init', '--quiet']);
  git(repo, ['config', 'user.name', 'Scheduler Fixture']);
  git(repo, ['config', 'user.email', 'fixture@example.invalid']);
  const seed: Record<string, string> = {
    'README.md': 'seed\n',
    'src/b1.ts': 'export const b1 = 1;\n',
    'src/b2.ts': 'export const b2 = 2;\n',
    'src/shared.ts': 'export const shared = 0;\n',
  };
  for (const rel of Object.keys(seed)) {
    mkdirSync(dirname(join(repo, rel)), { recursive: true });
    writeFileSync(join(repo, rel), seed[rel]);
  }
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'base']);
  const baseCommit = git(repo, ['rev-parse', 'HEAD']);

  for (const def of defs) {
    const readOnly = def.role === 'auditor' || def.role === 'reviewer';
    const allowed = readOnly ? [] : [...(def.allowed ?? ['src/' + def.id.toLowerCase() + '.ts'])];
    const task = {
      id: def.id,
      title: 'Task ' + def.id,
      plan_version: 1,
      role: def.role,
      objective: 'Offline scheduler e2e fixture task ' + def.id,
      criteria: [{ id: 'C1', statement: 'The fixture task is satisfied.' }],
      reviewer: 'lead',
      read_only: readOnly,
      depends_on_steps: [...(def.depends ?? [])],
      allowed_paths: [
        ...allowed,
        'docs/engineering/tasks/交付-' + def.id + '.md',
        'docs/engineering/evidence/' + def.id + '/**',
      ],
      forbidden_paths: [],
      repo: { path: repo, head: baseCommit },
      experience: { note: 'project and generic experience search completed.' },
      doc_impact: { note: 'No documentation changes are required.' },
      delivery: { requireCommit: false, checkReturn: false },
    };
    writeJson(join(repo, 'docs/engineering/tasks/' + def.id + '.task.json'), task);
  }

  const planRel = 'docs/engineering/plans/sched-e2e/plan.md';
  mkdirSync(dirname(join(repo, planRel)), { recursive: true });
  writeFileSync(
    join(repo, planRel),
    ['# Scheduler e2e plan', '', ...defs.map((def) => '- docs/engineering/tasks/' + def.id + '.task.json'), ''].join('\n'),
  );

  const builderCandidates = options.builderCandidates ?? ['m-builder-a', 'm-builder-b'];
  const executors: Record<string, unknown> = {
    'exec-builder': { command: [process.execPath, '-e', 'process.exit(0)'] },
    'exec-auditor': {
      command: [process.execPath, '-e', 'process.exit(0)'],
      readOnly: options.auditorReadOnly !== false,
    },
  };
  const models: Record<string, unknown> = {};
  for (const candidate of builderCandidates) models[candidate] = { executor: 'exec-builder', model: candidate };
  models['m-auditor'] = { executor: 'exec-auditor', model: 'mock-auditor' };
  const modelsPath = join(repo, 'models.json');
  writeJson(modelsPath, {
    schemaVersion: 1,
    executors,
    models,
    profiles: {
      builder: { prefer: builderCandidates },
      auditor: { prefer: ['m-auditor'] },
    },
    roles: { builder: 'builder', ops: 'builder', auditor: 'auditor', reviewer: 'auditor' },
    retry: { maxAttempts: 1 },
  });

  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'tasks plan models']);
  const setupCommit = git(repo, ['rev-parse', 'HEAD']);
  const planAbs = join(repo, planRel);
  const auditPairs = options.auditPairs ?? [];
  const batchId = options.batchId ?? 'batch-e2e';
  const manifest = {
    schemaVersion: 1,
    kind: 'project-flow-sched-enqueue',
    batchId,
    origin: 'lead-after-owner-discussion',
    approvalRef: 'APR-E2E-1',
    approvedPlanSha256: sha256(readFileSync(planAbs)),
    setupCommit,
    planPath: planRel,
    taskIds: defs.map((def) => def.id),
    auditPairs,
  };
  const manifestPath = join(root, 'manifest.json');
  writeJson(manifestPath, manifest);

  const bridgeScriptPath = join(root, 'mock-bridge.cjs');
  writeFileSync(bridgeScriptPath, mockBridgeSource());
  const bridgeConfigPath = join(root, 'bridge-config.json');
  const recordDir = join(root, 'records');
  writeJson(bridgeConfigPath, { recordDir });
  const bridgeCmd = JSON.stringify(process.execPath) + ' ' + JSON.stringify(bridgeScriptPath) + ' ' + JSON.stringify(bridgeConfigPath);
  const stateDir = join(root, 'state');
  return {
    root,
    repo,
    stateDir,
    manifestPath,
    modelsPath,
    baseCommit,
    setupCommit,
    batchId,
    taskIds: defs.map((def) => def.id),
    auditPairs,
    defs,
    bridgeScriptPath,
    bridgeConfigPath,
    recordDir,
    bridgeCmd,
  };
}

function setBridgeConfig(env: Env, patch: Record<string, unknown>): void {
  const previous = readJson(env.bridgeConfigPath);
  writeJson(env.bridgeConfigPath, { ...previous, ...patch, recordDir: env.recordDir });
}

function initEnv(env: Env, extra: string[] = []): CliResult {
  const result = runCli([
    'sched', 'init',
    '--state-dir=' + env.stateDir,
    '--repo=' + env.repo,
    '--models=' + env.modelsPath,
    '--now=' + NOW,
    ...extra,
    '--json',
  ]);
  return result;
}

function initOk(env: Env, extra: string[] = []): Record<string, unknown> {
  const result = initEnv(env, extra);
  const json = jsonOf(result, 'init');
  assert.equal(result.status, 0, JSON.stringify(json));
  assert.equal(json.ok, true);
  return json;
}

function enqueueEnv(env: Env, extra: string[] = []): CliResult {
  return runCli(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + env.manifestPath, '--now=' + NOW, ...extra, '--json']);
}

function enqueueOk(env: Env): Record<string, unknown> {
  const result = enqueueEnv(env);
  const json = jsonOf(result, 'enqueue');
  assert.equal(result.status, 0, JSON.stringify(json));
  assert.equal(json.ok, true);
  return json;
}

function statusEnv(env: Env, extra: string[] = []): { result: CliResult; json: Record<string, unknown> } {
  const result = runCli(['sched', 'status', '--state-dir=' + env.stateDir, ...extra, '--json']);
  return { result, json: jsonOf(result, 'status') };
}

function tickEnv(env: Env, extra: string[] = []): CliResult {
  return runCli([
    'sched', 'tick',
    '--state-dir=' + env.stateDir,
    '--backend=bridge-command',
    '--bridge-cmd=' + env.bridgeCmd,
    '--now=' + NOW,
    ...extra,
    '--json',
  ]);
}

function tickManual(env: Env, extra: string[] = []): CliResult {
  return runCli([
    'sched', 'tick',
    '--state-dir=' + env.stateDir,
    '--backend=manual-bridge',
    '--now=' + NOW,
    ...extra,
    '--json',
  ]);
}

function feedbackEnv(env: Env, name: string, event: Record<string, unknown>): CliResult {
  const path = join(env.root, name);
  writeJson(path, event);
  return runCli(['sched', 'feedback', '--state-dir=' + env.stateDir, '--event=' + path, '--now=' + NOW, '--json']);
}

function escalateEnv(env: Env, escalationId: string, resolution: Record<string, unknown>, name: string): CliResult {
  const resolutionPath = join(env.root, name);
  writeJson(resolutionPath, { schemaVersion: 1, resolvedAt: NOW, ...resolution });
  return runCli([
    'sched', 'escalate',
    '--state-dir=' + env.stateDir,
    '--id=' + escalationId,
    '--resolution=' + resolutionPath,
    '--now=' + NOW,
    '--json',
  ]);
}

function statusTaskOf(status: Record<string, unknown>, taskId: string): Record<string, unknown> {
  const task = (status.tasks as Array<Record<string, unknown>>).find((entry) => entry.id === taskId);
  assert.ok(task !== undefined, 'expected task ' + taskId + ' in status');
  return task;
}

function openPlannerEscalationOf(status: Record<string, unknown>): Record<string, unknown> {
  const open = status.openEscalations as Array<Record<string, unknown>>;
  const packet = open.find((entry) => entry.taskId === 'A1' && entry.target === 'planner' && entry.trigger === 'audit_changes_requested_needs_rework_package');
  assert.ok(packet !== undefined, 'expected an open planner rework escalation');
  return packet;
}

function recordsOf(env: Env): Array<Record<string, unknown>> {
  if (!existsSync(env.recordDir)) return [];
  return readdirSync(env.recordDir).sort().map((name) => readJson(join(env.recordDir, name)));
}

function taskStatuses(state: SchedulerState): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of state.taskOrder) out[id] = state.tasks[id]?.status ?? 'missing';
  return out;
}

function mockBridgeSource(): string {
  return String.raw`const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const env = JSON.parse(fs.readFileSync(0, 'utf8'));
const cfg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
if (cfg.recordDir) {
  fs.mkdirSync(cfg.recordDir, { recursive: true });
  fs.writeFileSync(path.join(cfg.recordDir, env.dispatchId + '.json'), JSON.stringify(env, null, 2));
}

function gitIn(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}

function writeIn(rel, text) {
  const abs = path.join(env.workdir, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, text);
}

const TICK = String.fromCharCode(96);

function builderReceipt(taskId, outputRels) {
  const changed = outputRels.concat([env.receiptPath]);
  const lines = [
    '---',
    'title: Delivery ' + taskId,
    'doc_type: delivery_receipt',
    'status: READY_FOR_REVIEW',
    'owner: mock-builder',
    'last_verified: 2026-12-24',
    'verified_against: ' + env.setupCommit,
    '---',
    '',
    '# Delivery ' + taskId,
    '',
    '## 一句话结果',
    '',
    'Offline mock delivery.',
    '',
    '## 变更文件',
    '',
  ];
  for (const rel of changed) lines.push('- ' + TICK + rel + TICK);
  lines.push(
    '',
    '## 逐条判据结论',
    '',
    '| C1 | met | mock delivery |',
    '',
    '## 验证证据',
    '',
    '先红：exit 1；后绿：exit 0。',
    '',
    '## 未验证',
    '',
    '无',
    '',
    '## 自决记录',
    '',
    '无',
    '',
    '## 需要人工复核',
    '',
    '无',
    '',
    '## 需要决定',
    '',
    '- needs: lead',
    '- blocking: false',
    '- question: Accept the mock delivery?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Review can proceed',
    '',
    '## 经验系统交付检查',
    '',
    '无新增',
    '',
    '## 本次发现',
    '',
    '无新增',
    '',
  );
  return lines.join('\n');
}

function auditReceipt(conclusion) {
  return [
    '---',
    'title: Audit receipt',
    'doc_type: delivery_receipt',
    'status: READY_FOR_REVIEW',
    'owner: mock-auditor',
    'last_verified: 2026-12-24',
    'verified_against: test-base',
    '---',
    '',
    '# Audit',
    '',
    '## Review conclusion',
    '',
    conclusion,
    '',
    '## 验证证据',
    '',
    'Offline mock audit receipt.',
    '',
  ].join('\n');
}

const taskId = env.taskId;
const role = env.role;
const auditRole = role === 'auditor' || role === 'reviewer';
if (auditRole) {
  const conclusion = (cfg.conclusions && cfg.conclusions[taskId]) || 'ACCEPTED_WITH_LIMITATION';
  writeIn(env.receiptPath, auditReceipt(conclusion));
  const outcome = {
    schemaVersion: 1,
    dispatchId: env.dispatchId,
    transport: 'bridge-command',
    executorLabel: 'mock-bridge',
    modelServed: env.modelHint || 'mock-auditor',
    sessionId: env.resumeSessionId || ('sess-' + taskId),
    exitCode: 0,
    signal: '',
    timedOut: false,
    failureKind: 'none',
    stdoutSnippet: 'mock audit ok ' + conclusion,
    stderrSnippet: '',
    receiptPresent: true,
    deliveryCommit: null,
    usage: { elapsedMs: 5, tokens: 10, turns: 1 },
  };
  process.stdout.write(JSON.stringify({ schemaVersion: 1, protocol: 'pf-sched-bridge.v1', dispatchId: env.dispatchId, accepted: true, mode: 'sync', outcome }) + '\n');
} else {
  const counterDir = path.join(path.dirname(process.argv[2]), 'bridge-counters');
  fs.mkdirSync(counterDir, { recursive: true });
  const counterFile = path.join(counterDir, taskId + '.json');
  let count = 0;
  try { count = Number(JSON.parse(fs.readFileSync(counterFile, 'utf8')).count) || 0; } catch (error) { count = 0; }
  count += 1;
  fs.writeFileSync(counterFile, JSON.stringify({ count: count }));
  const outputRels = (cfg.outputs && cfg.outputs[taskId]) || ['src/' + taskId.toLowerCase() + '.ts'];
  for (const rel of outputRels) {
    const abs = path.join(env.workdir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.appendFileSync(abs, '// delivered by ' + taskId + ' attempt ' + count + '\n');
  }
  const failMechanical = cfg.failMechanical && Number(cfg.failMechanical[taskId] || 0) >= count;
  if (!failMechanical) writeIn(env.receiptPath, builderReceipt(taskId, outputRels));
  gitIn(env.workdir, ['add', '-A']);
  gitIn(env.workdir, ['commit', '-q', '-m', 'deliver ' + taskId + ' attempt ' + count]);
  const head = gitIn(env.workdir, ['rev-parse', 'HEAD']);
  const outcome = {
    schemaVersion: 1,
    dispatchId: env.dispatchId,
    transport: 'bridge-command',
    executorLabel: 'mock-bridge',
    modelServed: env.modelHint || 'mock-builder',
    sessionId: env.resumeSessionId || ('sess-' + taskId),
    exitCode: 0,
    signal: '',
    timedOut: false,
    failureKind: 'none',
    stdoutSnippet: 'mock builder ok ' + taskId,
    stderrSnippet: '',
    receiptPresent: !failMechanical,
    deliveryCommit: head,
    usage: { elapsedMs: 5, tokens: 10, turns: 1 },
  };
  if (cfg.async === true) {
    process.stdout.write(JSON.stringify({ schemaVersion: 1, protocol: 'pf-sched-bridge.v1', dispatchId: env.dispatchId, accepted: true, mode: 'async', sessionRef: 'sess-async-' + taskId }) + '\n');
  } else {
    process.stdout.write(JSON.stringify({ schemaVersion: 1, protocol: 'pf-sched-bridge.v1', dispatchId: env.dispatchId, accepted: true, mode: 'sync', outcome }) + '\n');
  }
}
`;
}

function standardDefs(): { defs: TaskDef[]; auditPairs: AuditPair[] } {
  return {
    defs: [
      { id: 'B1', role: 'builder', allowed: ['src/b1.ts'] },
      { id: 'A1', role: 'auditor', depends: ['B1'] },
    ],
    auditPairs: [{ auditorTaskId: 'A1', targetTaskIds: ['B1'] }],
  };
}

// ---------------------------------------------------------------------------
// C1: help, init, status, enqueue and strict JSON error contract
// ---------------------------------------------------------------------------

test('C1 help: flow help sched lists all eight subcommands (exit 0) and flow help keeps the line', () => {
  const help = runCli(['help', 'sched']);
  assert.equal(help.status, 0, help.stderr);
  assert.equal(help.stderr, '');
  assert.ok(help.stdout.startsWith('Usage: flow sched'));
  for (const word of ['init', 'enqueue', 'tick', 'feedback', 'status', 'escalate', 'recover', 'cancel', 'activePolls']) {
    assert.ok(help.stdout.includes(word), 'help sched missing ' + word);
  }
  const direct = runCli(['sched', '--help']);
  assert.equal(direct.status, 0);
  assert.equal(direct.stdout, help.stdout);
  const top = runCli(['help']);
  assert.equal(top.status, 0);
  assert.ok(top.stdout.includes('flow sched <init|enqueue|tick|feedback|status|escalate|recover|cancel> --state-dir=<dir>'));
  assert.ok(top.stdout.includes('Offline deterministic scheduler (MVP-1)'));
});

test('C1 init + status: state is written, status is strictly read-only and reports activePolls 0', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  const init = initEnv(env);
  const initJson = jsonOf(init, 'init');
  assert.equal(init.status, 0, JSON.stringify(initJson));
  assert.equal(initJson.ok, true);
  assert.equal(initJson.command, 'sched-init');
  assert.equal(initJson.activePolls, 0);
  assert.equal(initJson.stateVersion, 1);
  assert.equal((initJson.config as Record<string, unknown>).maxParallelBuilders, 2);
  assert.equal((initJson.config as Record<string, unknown>).activePolls, 0);
  assert.ok(existsSync(join(env.stateDir, 'sched-events.jsonl')));
  assert.ok(existsSync(join(env.stateDir, 'meta.json')));

  const before = snapshotTree(env.stateDir);
  const { result, json } = statusEnv(env);
  assert.equal(result.status, 0, JSON.stringify(json));
  assert.equal(json.ok, true);
  assert.equal(json.command, 'sched-status');
  assert.equal(json.activePolls, 0);
  assert.equal(json.batchStatus, 'initialized');
  assert.equal(json.stateVersion, 1);
  assert.deepEqual(json.tasks, []);
  assert.deepEqual(json.activeClaims, []);
  assert.deepEqual(json.openEscalations, []);
  assert.equal((json.fullCheckLock as Record<string, unknown>).locked, false);
  assert.deepEqual(snapshotTree(env.stateDir), before, 'status must not write anything');

  const again = initEnv(env);
  assert.equal(again.status, 2);
  const againJson = jsonOf(again, 'init-again');
  assert.equal(againJson.ok, false);
  assert.equal((againJson.error as Record<string, unknown>).code, 'STATE_DIR_ALREADY_EXISTS');

  const missing = runCli(['sched', 'status', '--state-dir=' + join(env.root, 'nope'), '--json']);
  assert.equal(missing.status, 2);
  const missingJson = jsonOf(missing, 'status-missing');
  assert.equal((missingJson.error as Record<string, unknown>).code, 'STATE_DIR_NOT_INITIALIZED');
  assert.equal(missingJson.activePolls, 0);
});

test('C1 init validation: bad numbers, incomplete budget pair, missing flags and bad models all exit 2 JSON', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  const mk = (extra: string[]) =>
    runCli(['sched', 'init', '--state-dir=' + env.stateDir, '--repo=' + env.repo, ...extra, '--json']);
  const expectCode = (result: CliResult, code: string): void => {
    assert.equal(result.status, 2, result.stdout);
    const parsed = jsonOf(result, 'init-error');
    assert.equal(parsed.ok, false);
    assert.equal(parsed.activePolls, 0);
    assert.equal((parsed.error as Record<string, unknown>).code, code);
  };
  expectCode(mk(['--max-parallel=5']), 'INVALID_ARGUMENTS');
  expectCode(mk(['--max-mechanical-retries=-1']), 'INVALID_ARGUMENTS');
  expectCode(mk(['--max-rework=abc']), 'INVALID_ARGUMENTS');
  expectCode(mk(['--budget-ledger=/tmp/ledger.json']), 'BUDGET_OPTIONS_INCOMPLETE');
  expectCode(mk(['--max-parallel=2', '--max-parallel=3']), 'INVALID_ARGUMENTS');
  expectCode(mk(['--bogus=1']), 'INVALID_ARGUMENTS');
  expectCode(runCli(['sched', 'init', '--state-dir=' + env.stateDir, '--json']), 'MISSING_REQUIRED_FLAG');

  const badJson = join(env.root, 'bad-models.json');
  writeFileSync(badJson, '{not json');
  expectCode(mk(['--models=' + badJson]), 'INVALID_JSON');
  const badModels = join(env.root, 'bad-models-shape.json');
  writeJson(badModels, { schemaVersion: 1 });
  expectCode(mk(['--models=' + badModels]), 'MODELS_CONFIG_ERROR');
  const noFile = join(env.root, 'absent-models.json');
  expectCode(mk(['--models=' + noFile]), 'FILE_NOT_FOUND');

  assert.equal(existsSync(env.stateDir), false, 'failed init attempts must not create the state dir');
});

test('C1 enqueue: dry-run shows gate checks with zero drift; real enqueue writes batch_enqueued once', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  const stateBefore = snapshotTree(env.stateDir);
  const repoBefore = repoSnapshot(env.repo);

  const dry = enqueueEnv(env, ['--dry-run']);
  const dryJson = jsonOf(dry, 'enqueue-dry');
  assert.equal(dry.status, 0, JSON.stringify(dryJson));
  assert.equal(dryJson.ok, true);
  assert.equal(dryJson.command, 'sched-enqueue');
  assert.equal(dryJson.activePolls, 0);
  assert.equal(dryJson.dryRun, true);
  assert.deepEqual(dryJson.admittedTaskIds, ['B1', 'A1']);
  assert.ok((dryJson.gateChecks as unknown[]).length >= 5);
  assert.ok((dryJson.gateChecks as Array<Record<string, unknown>>).every((check) => check.ok === true));
  assert.equal(dryJson.stateVersion, 1);
  assert.deepEqual(snapshotTree(env.stateDir), stateBefore, 'enqueue --dry-run must not write state');
  assert.deepEqual(repoSnapshot(env.repo), repoBefore, 'enqueue --dry-run must not write the repo');

  const manifest = readJson(env.manifestPath);
  const badPath = join(env.root, 'bad-manifest.json');
  writeJson(badPath, { ...manifest, approvedPlanSha256: '0'.repeat(64) });
  const bad = runCli(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + badPath, '--now=' + NOW, '--json']);
  const badJson = jsonOf(bad, 'enqueue-bad');
  assert.equal(bad.status, 1, JSON.stringify(badJson));
  assert.equal(badJson.ok, false);
  assert.equal((badJson.error as Record<string, unknown>).code, 'ENQUEUE_GATE_REJECTED');
  const failedChecks = (badJson.gateChecks as Array<Record<string, unknown>>).filter((check) => check.ok === false);
  assert.ok(failedChecks.some((check) => check.check === 'approval_and_plan_hash' && check.code === 'PLAN_HASH_MISMATCH'));
  assert.deepEqual(snapshotTree(env.stateDir), stateBefore, 'rejected enqueue must not write state');

  const enq = enqueueEnv(env);
  const enqJson = jsonOf(enq, 'enqueue');
  assert.equal(enq.status, 0, JSON.stringify(enqJson));
  assert.equal(enqJson.dryRun, false);
  assert.equal(enqJson.stateVersion, 2);
  assert.deepEqual(enqJson.admittedTaskIds, ['B1', 'A1']);

  const { json } = statusEnv(env);
  assert.equal(json.batchId, env.batchId);
  assert.equal(json.batchStatus, 'active');
  const tasks = json.tasks as Array<Record<string, unknown>>;
  assert.deepEqual(tasks.map((task) => task.id), ['B1', 'A1']);
  assert.deepEqual(tasks.map((task) => task.status), ['admitted', 'admitted']);

  const after = snapshotTree(env.stateDir);
  const second = enqueueEnv(env);
  assert.equal(second.status, 1);
  assert.equal((jsonOf(second).error as Record<string, unknown>).code, 'ENQUEUE_GATE_REJECTED');
  assert.deepEqual(snapshotTree(env.stateDir), after, 'second enqueue must be refused without writes');
});

test('C1 enqueue rejects invalid manifests and uncovered plan references', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  const manifest = readJson(env.manifestPath);

  const noApproval = { ...manifest } as Record<string, unknown>;
  delete noApproval.approvalRef;
  const noApprovalPath = join(env.root, 'manifest-no-approval.json');
  writeJson(noApprovalPath, noApproval);
  const missing = runCli(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + noApprovalPath, '--now=' + NOW, '--json']);
  assert.equal(missing.status, 2);
  const missingJson = jsonOf(missing, 'enqueue-no-approval');
  assert.equal((missingJson.error as Record<string, unknown>).code, 'INVALID_ARGUMENTS');
  assert.match(String((missingJson.error as Record<string, unknown>).message), /approvalRef/u);

  const planAbs = join(env.repo, String(manifest.planPath));
  writeFileSync(planAbs, readFileSync(planAbs, 'utf8') + '- docs/engineering/tasks/T-EXTRA.task.json\n');
  const uncovered = { ...manifest, approvedPlanSha256: sha256(readFileSync(planAbs)) };
  const uncoveredPath = join(env.root, 'manifest-uncovered.json');
  writeJson(uncoveredPath, uncovered);
  const rejected = runCli(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + uncoveredPath, '--now=' + NOW, '--json']);
  assert.equal(rejected.status, 1);
  const rejectedJson = jsonOf(rejected, 'enqueue-uncovered');
  assert.equal((rejectedJson.error as Record<string, unknown>).code, 'ENQUEUE_GATE_REJECTED');
  assert.ok((rejectedJson.gateChecks as Array<Record<string, unknown>>).some((check) => check.code === 'PLAN_TASK_REFS_UNCOVERED'));

  const badJsonPath = join(env.root, 'manifest-broken.json');
  writeFileSync(badJsonPath, '{oops');
  const broken = runCli(['sched', 'enqueue', '--state-dir=' + env.stateDir, '--manifest=' + badJsonPath, '--now=' + NOW, '--json']);
  assert.equal(broken.status, 2);
  assert.equal((jsonOf(broken).error as Record<string, unknown>).code, 'INVALID_JSON');
});

test('C1 argument errors: unknown flag/subcommand and missing required flags exit 2 without stack traces', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  const cases: Array<{ args: string[]; code: string }> = [
    { args: ['sched', 'status', '--state-dir=' + env.stateDir, '--bogus=1', '--json'], code: 'INVALID_ARGUMENTS' },
    { args: ['sched', 'status', '--state-dir=' + env.stateDir, 'positional', '--json'], code: 'INVALID_ARGUMENTS' },
    { args: ['sched', 'status', '--json'], code: 'MISSING_REQUIRED_FLAG' },
    { args: ['sched', 'status', '--state-dir', '--json'], code: 'INVALID_ARGUMENTS' },
    { args: ['sched', 'bogus', '--json'], code: 'UNKNOWN_SUBCOMMAND' },
    { args: ['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=nope', '--json'], code: 'INVALID_ARGUMENTS' },
    { args: ['sched', 'tick', '--state-dir=' + env.stateDir, '--bridge-cmd=node x.js', '--json'], code: 'INVALID_ARGUMENTS' },
    { args: ['sched', 'status', '--state-dir=' + env.stateDir, '--now=not-a-time', '--json'], code: 'INVALID_ARGUMENTS' },
  ];
  for (const entry of cases) {
    const result = runCli(entry.args);
    const parsed = jsonOf(result, entry.args.join(' '));
    assert.equal(result.status, 2, entry.args.join(' ') + ' -> ' + result.stdout);
    assert.equal(parsed.ok, false);
    assert.equal(parsed.activePolls, 0);
    assert.equal((parsed.error as Record<string, unknown>).code, entry.code, entry.args.join(' '));
    assert.ok(!result.stdout.includes('    at '), 'no stack trace expected');
    assert.ok(!result.stderr.includes('    at '), 'no stack trace expected');
  }
  const human = runCli(['sched', 'status']);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.ok(human.stderr.includes('missing required flag: --state-dir'));
  assert.ok(!/^\s+at\s/mu.test(human.stderr));
});

// ---------------------------------------------------------------------------
// C2: offline parallel closure and routing gates
// ---------------------------------------------------------------------------

test('C2 parallel closure: 2 builders + shared-file builder + read-only auditor stop at awaiting_lead_adoption, then adopt', () => {
  const defs: TaskDef[] = [
    { id: 'B1', role: 'builder', allowed: ['src/b1.ts'] },
    { id: 'B2', role: 'builder', allowed: ['src/b2.ts'] },
    { id: 'B3', role: 'builder', allowed: ['src/shared.ts', 'src/b1.ts', 'src/b2.ts'] },
    { id: 'A', role: 'auditor', depends: ['B1', 'B2', 'B3'] },
  ];
  const env = createEnv(defs, { auditPairs: [{ auditorTaskId: 'A', targetTaskIds: ['B1', 'B2', 'B3'] }] });
  setBridgeConfig(env, { outputs: { B3: ['src/shared.ts'] } });
  initOk(env);
  const enq = enqueueOk(env);
  assert.deepEqual(enq.admittedTaskIds, ['B1', 'B2', 'B3', 'A']);
  assert.equal((enq.conflictEdges as unknown[]).length, 2, 'B3 shares src/b1.ts and src/b2.ts with B1/B2');

  const mainHeadBefore = git(env.repo, ['rev-parse', 'HEAD']);
  const mainStatusBefore = git(env.repo, ['status', '--porcelain']);
  const repoBefore = repoSnapshot(env.repo);

  const tick = tickEnv(env);
  const tickJson = jsonOf(tick, 'tick');
  assert.equal(tick.status, 1, JSON.stringify(tickJson));
  assert.equal(tickJson.ok, false);
  assert.equal((tickJson.error as Record<string, unknown>).code, 'ESCALATION_OPENED');
  assert.equal(tickJson.batchStatus, 'awaiting_lead_adoption');
  assert.equal(tickJson.activePolls, 0);
  const dispatched = tickJson.dispatched as Array<Record<string, unknown>>;
  assert.deepEqual(dispatched.map((record) => record.taskId), ['B1', 'B2', 'B3', 'A']);
  assert.equal(dispatched.every((record) => record.status === 'completed'), true);
  const escalated = tickJson.escalated as string[];
  assert.equal(escalated.length, 4, 'auditor adoption gate plus one adoption gate per audited builder');
  assert.equal((tickJson.summary as Record<string, unknown>).escalationsOpened, 4);

  const { result: statusResult, json: statusJson } = statusEnv(env);
  assert.equal(statusResult.status, 0, JSON.stringify(statusJson));
  assert.equal(statusJson.batchStatus, 'awaiting_lead_adoption');
  const tasks = statusJson.tasks as Array<Record<string, unknown>>;
  const byId: Record<string, Record<string, unknown>> = {};
  for (const task of tasks) byId[String(task.id)] = task;
  assert.equal(byId.B1.status, 'awaiting_lead_adoption');
  assert.equal(byId.B1.mechanicalCheckPassed, true);
  assert.equal(byId.B2.status, 'awaiting_lead_adoption');
  assert.equal(byId.B3.status, 'awaiting_lead_adoption');
  assert.equal(byId.A.status, 'awaiting_lead_adoption');
  assert.equal(byId.A.auditConclusion, 'ACCEPTED_WITH_LIMITATION');
  const open = statusJson.openEscalations as Array<Record<string, unknown>>;
  assert.equal(open.length, 4);
  assert.equal(open.every((packet) => packet.trigger === 'lead_adoption_required'), true);
  assert.equal(open.every((packet) => packet.target === 'lead'), true);

  // main branch untouched: no merge, commit, gate or push happened in the target repo
  assert.equal(git(env.repo, ['rev-parse', 'HEAD']), mainHeadBefore);
  assert.equal(git(env.repo, ['status', '--porcelain']), mainStatusBefore);
  assert.deepEqual(repoSnapshot(env.repo), repoBefore);
  assert.equal(existsSync(join(env.repo, 'docs/engineering/evidence/gate-latest.json')), false);

  // the auditor ran in an independent clone under <state-dir>/clones with readOnly=true
  const records = recordsOf(env);
  assert.equal(records.length, 4);
  const auditRecord = records.find((record) => record.role === 'auditor');
  assert.ok(auditRecord !== undefined);
  assert.equal(auditRecord.readOnly, true);
  assert.ok(String(auditRecord.workdir).startsWith(join(env.stateDir, 'clones')));
  const builderWorkdirs = records.filter((record) => record.role === 'builder').map((record) => String(record.workdir));
  assert.ok(builderWorkdirs.every((workdir) => workdir.startsWith(join(env.stateDir, 'worktrees'))));
  assert.equal(new Set([...builderWorkdirs, String(auditRecord.workdir)]).size, 4);

  // explicit human adoption: one adopt_and_close resolves the lead adoption gates of the batch
  const adoption = open.find((packet) => packet.taskId === 'A') ?? open[0];
  const resolutionPath = join(env.root, 'adopt.json');
  writeJson(resolutionPath, {
    schemaVersion: 1,
    code: 'adopt_and_close',
    note: 'lead reviewed the accepted evidence and adopts the batch',
    resolvedBy: 'lead',
    resolvedAt: NOW,
  });
  const escalate = runCli([
    'sched', 'escalate',
    '--state-dir=' + env.stateDir,
    '--id=' + String(adoption.escalationId),
    '--resolution=' + resolutionPath,
    '--now=' + NOW,
    '--json',
  ]);
  const escalateJson = jsonOf(escalate, 'escalate');
  assert.equal(escalate.status, 0, JSON.stringify(escalateJson));
  assert.equal(escalateJson.nextTaskState, 'completed');
  assert.equal(escalateJson.nextBatchState, 'completed');
  const finalStatus = statusEnv(env);
  assert.equal(finalStatus.json.batchStatus, 'completed');
  assert.equal((finalStatus.json.tasks as Array<Record<string, unknown>>).every((task) => task.status === 'completed'), true);
  assert.equal((finalStatus.json.openEscalations as unknown[]).length, 0);

  // repeated escalation is idempotent, different resolution is rejected
  const repeat = runCli([
    'sched', 'escalate',
    '--state-dir=' + env.stateDir,
    '--id=' + String(adoption.escalationId),
    '--resolution=' + resolutionPath,
    '--now=' + NOW,
    '--json',
  ]);
  assert.equal(repeat.status, 0, repeat.stdout);
  const conflictResolution = join(env.root, 'cancel.json');
  writeJson(conflictResolution, {
    schemaVersion: 1,
    code: 'cancel_task',
    note: 'a different resolution after adoption',
    resolvedBy: 'lead',
    resolvedAt: NOW,
  });
  const conflictEscalate = runCli([
    'sched', 'escalate',
    '--state-dir=' + env.stateDir,
    '--id=' + String(adoption.escalationId),
    '--resolution=' + conflictResolution,
    '--now=' + NOW,
    '--json',
  ]);
  assert.equal(conflictEscalate.status, 1);
  assert.equal((jsonOf(conflictEscalate).error as Record<string, unknown>).code, 'INVALID_ESCALATION_RESOLUTION');
});

test('C2 write-set conflict: an overlapping builder stays waiting while another builder holds an active claim', () => {
  const defs: TaskDef[] = [
    { id: 'B1', role: 'builder', allowed: ['src/b1.ts'] },
    { id: 'B2', role: 'builder', allowed: ['src/b1.ts', 'src/b2.ts'] },
    { id: 'A', role: 'auditor', depends: ['B1', 'B2'] },
  ];
  const env = createEnv(defs, { auditPairs: [{ auditorTaskId: 'A', targetTaskIds: ['B1', 'B2'] }] });
  setBridgeConfig(env, { async: true });
  initOk(env);
  const enq = enqueueOk(env);
  assert.equal((enq.conflictEdges as unknown[]).length, 1);

  const first = tickEnv(env, ['--once']);
  const firstJson = jsonOf(first, 'tick-conflict-1');
  assert.equal(first.status, 0, JSON.stringify(firstJson));
  assert.deepEqual((firstJson.dispatched as Array<Record<string, unknown>>).map((record) => record.taskId), ['B1']);
  assert.equal((firstJson.dispatched as Array<Record<string, unknown>>)[0].status, 'async_pending');
  const mid = statusEnv(env);
  assert.equal((mid.json.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1')?.status, 'running_builder');
  assert.equal((mid.json.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B2')?.status, 'admitted');
  assert.equal((mid.json.activeClaims as unknown[]).length, 1);

  const second = tickEnv(env, ['--once']);
  const secondJson = jsonOf(second, 'tick-conflict-2');
  assert.equal(second.status, 0, JSON.stringify(secondJson));
  assert.deepEqual(secondJson.dispatched, []);
  const after = statusEnv(env);
  assert.equal((after.json.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B2')?.status, 'admitted');
});

test('C2 mechanical_check_failed: the original builder is retried within the cap and then passes', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  setBridgeConfig(env, { failMechanical: { B1: 1 } });
  initOk(env);
  enqueueOk(env);

  const tick = tickEnv(env);
  const json = jsonOf(tick, 'tick-mechanical-pass');
  assert.equal(tick.status, 1, JSON.stringify(json));
  assert.equal((json.error as Record<string, unknown>).code, 'ESCALATION_OPENED');
  assert.deepEqual((json.dispatched as Array<Record<string, unknown>>).map((record) => record.taskId), ['B1', 'B1', 'A1']);
  const { json: statusJson } = statusEnv(env);
  const b1 = (statusJson.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1');
  assert.ok(b1 !== undefined);
  assert.equal(b1.status, 'awaiting_lead_adoption');
  assert.equal(b1.mechanicalRetryCount, 1);
  assert.equal(b1.attempt, 2);
  assert.equal(b1.mechanicalCheckPassed, true);
  assert.equal(statusJson.batchStatus, 'awaiting_lead_adoption');
});

test('C2 mechanical_check_failed: exceeding maxMechanicalRetries escalates to lead (mechanical_retry_cap_reached)', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  setBridgeConfig(env, { failMechanical: { B1: 99 } });
  initOk(env, ['--max-mechanical-retries=1']);
  enqueueOk(env);

  const tick = tickEnv(env);
  const json = jsonOf(tick, 'tick-mechanical-cap');
  assert.equal(tick.status, 1, JSON.stringify(json));
  assert.equal((json.error as Record<string, unknown>).code, 'ESCALATION_OPENED');
  assert.deepEqual((json.dispatched as Array<Record<string, unknown>>).map((record) => record.taskId), ['B1', 'B1']);
  const { json: statusJson } = statusEnv(env);
  const b1 = (statusJson.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1');
  assert.ok(b1 !== undefined);
  assert.equal(b1.status, 'escalated_lead');
  assert.equal(b1.mechanicalRetryCount, 2);
  const open = statusJson.openEscalations as Array<Record<string, unknown>>;
  assert.ok(open.some((packet) => packet.trigger === 'mechanical_retry_cap_reached' && packet.target === 'lead' && packet.taskId === 'B1'));
});

test('C2 quota_exhausted: switches to the next candidate model and the next dispatch carries it', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const manual = tickManual(env);
  const manualJson = jsonOf(manual, 'tick-manual');
  assert.equal(manual.status, 0, JSON.stringify(manualJson));
  const dispatchId = String((manualJson.dispatched as Array<Record<string, unknown>>)[0].dispatchId);

  const feedback = feedbackEnv(env, 'fb-quota-1.json', {
    eventId: 'fb-quota-1',
    taskId: 'B1',
    dispatchId,
    role: 'builder',
    exitCode: 1,
    stderrSnippet: 'quota exceeded: usage limit reached',
  });
  const fj = jsonOf(feedback, 'fb-quota-1');
  assert.equal(feedback.status, 0, JSON.stringify(fj));
  assert.equal(fj.action, 'recorded');
  const routing = fj.routingDecision as Record<string, unknown>;
  assert.equal(routing.feedbackKind, 'quota_exhausted');
  assert.equal(routing.switchModelTo, 'm-builder-b');
  const taskState = fj.taskState as Record<string, unknown>;
  assert.equal(taskState.status, 'admitted');
  assert.deepEqual(taskState.exhaustedModels, ['m-builder-a']);

  const tick = tickEnv(env);
  const tickJson = jsonOf(tick, 'tick-after-quota');
  assert.equal(tick.status, 1, JSON.stringify(tickJson));
  const builderRecords = recordsOf(env).filter((record) => record.role === 'builder');
  assert.equal(builderRecords.length, 1);
  assert.equal(builderRecords[0].modelHint, 'm-builder-b');
  const { json: statusJson } = statusEnv(env);
  assert.equal((statusJson.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1')?.status, 'awaiting_lead_adoption');
});

test('C2 quota_exhausted: an exhausted model pool escalates to user without dispatching again', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const manual = tickManual(env);
  const manualJson = jsonOf(manual, 'tick-manual');
  const dispatchId = String((manualJson.dispatched as Array<Record<string, unknown>>)[0].dispatchId);
  const first = feedbackEnv(env, 'fb-quota-1.json', {
    eventId: 'fb-quota-1', taskId: 'B1', dispatchId, role: 'builder', exitCode: 1, stderrSnippet: 'rate limit exceeded',
  });
  assert.equal(first.status, 0, first.stdout);

  const secondManual = tickManual(env);
  const secondJson = jsonOf(secondManual, 'tick-manual-2');
  assert.equal(secondManual.status, 0, JSON.stringify(secondJson));
  const secondDispatchId = String((secondJson.dispatched as Array<Record<string, unknown>>)[0].dispatchId);
  const stateBefore = replayOf(env);
  assert.equal(stateBefore.tasks.B1?.activeClaim?.modelHint, 'm-builder-b');

  const second = feedbackEnv(env, 'fb-quota-2.json', {
    eventId: 'fb-quota-2',
    taskId: 'B1',
    dispatchId: secondDispatchId,
    role: 'builder',
    exitCode: 1,
    stderrSnippet: 'quota exceeded again',
    model: 'm-builder-b',
  });
  const fj = jsonOf(second, 'fb-quota-2');
  assert.equal(second.status, 0, JSON.stringify(fj));
  const routing = fj.routingDecision as Record<string, unknown>;
  assert.equal(routing.switchModelTo, null);
  assert.equal((fj.taskState as Record<string, unknown>).status, 'escalated_user');
  const { json: statusJson } = statusEnv(env);
  const open = statusJson.openEscalations as Array<Record<string, unknown>>;
  assert.ok(open.some((packet) => packet.trigger === 'quota_pool_exhausted' && packet.target === 'user'));

  const after = tickEnv(env);
  const afterJson = jsonOf(after, 'tick-after-pool');
  assert.equal(after.status, 0, JSON.stringify(afterJson));
  assert.deepEqual(afterJson.dispatched, []);
});

test('C2 auth_failed: stops immediately as escalated_user and never switches the model', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const manual = tickManual(env);
  const manualJson = jsonOf(manual, 'tick-manual');
  const dispatchId = String((manualJson.dispatched as Array<Record<string, unknown>>)[0].dispatchId);

  const feedback = feedbackEnv(env, 'fb-auth.json', {
    eventId: 'fb-auth-1',
    taskId: 'B1',
    dispatchId,
    role: 'builder',
    exitCode: 1,
    stderrSnippet: 'invalid api key: authentication failed',
  });
  const fj = jsonOf(feedback, 'fb-auth');
  assert.equal(feedback.status, 0, JSON.stringify(fj));
  const routing = fj.routingDecision as Record<string, unknown>;
  assert.equal(routing.feedbackKind, 'auth_failed');
  assert.equal(routing.switchModelTo, null);
  assert.equal(routing.nextTaskStatus, 'escalated_user');
  const taskState = fj.taskState as Record<string, unknown>;
  assert.equal(taskState.status, 'escalated_user');
  assert.deepEqual(taskState.exhaustedModels, []);
  const { json: statusJson } = statusEnv(env);
  const open = statusJson.openEscalations as Array<Record<string, unknown>>;
  assert.ok(open.some((packet) => packet.trigger === 'auth_required' && packet.target === 'user'));

  const after = tickEnv(env);
  const afterJson = jsonOf(after, 'tick-after-auth');
  assert.equal(after.status, 0, JSON.stringify(afterJson));
  assert.deepEqual(afterJson.dispatched, []);
  assert.equal((afterJson.dispatched as unknown[]).length, 0);
});

test('C2 output_truncated: run-continue decides same-session resume and the next envelope carries resumeSessionId', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const manual = tickManual(env);
  const manualJson = jsonOf(manual, 'tick-manual');
  const dispatchId = String((manualJson.dispatched as Array<Record<string, unknown>>)[0].dispatchId);
  const feedback = feedbackEnv(env, 'fb-truncated.json', {
    eventId: 'fb-truncated-1',
    taskId: 'B1',
    dispatchId,
    role: 'builder',
    exitCode: 0,
    runContinueState: {
      schemaVersion: 1,
      sampleId: 'sample-1',
      attemptId: 'attempt-1',
      sessionId: 'session-1',
      continuationCount: 0,
      used: { elapsedMs: 100, tokens: 100, turns: 1 },
      caps: { elapsedMs: 10000, tokens: 10000, turns: 10, maxContinuations: 2 },
      continuationLog: [],
      halted: false,
      haltReason: null,
    },
    runContinueObservation: {
      schemaVersion: 1,
      exitCode: 0,
      completion: 'incomplete',
      output: 'truncated',
      signals: { quota: false, auth: false, timeout: false, budgetCutoff: false, hardCap: false, budgetGate: 'allowed' },
      sessionId: 'session-1',
      usage: { elapsedMs: 100, tokens: 100, turns: 1 },
    },
  });
  const fj = jsonOf(feedback, 'fb-truncated');
  assert.equal(feedback.status, 0, JSON.stringify(fj));
  assert.equal((fj.routingDecision as Record<string, unknown>).feedbackKind, 'output_truncated');
  assert.equal((fj.routingDecision as Record<string, unknown>).resumeSessionId, 'session-1');
  assert.equal((fj.taskState as Record<string, unknown>).status, 'resume_pending');
  assert.equal((fj.taskState as Record<string, unknown>).resumeSessionId, 'session-1');

  const tick = tickEnv(env);
  const tickJson = jsonOf(tick, 'tick-after-truncated');
  assert.equal(tick.status, 1, JSON.stringify(tickJson));
  const builderRecord = recordsOf(env).find((record) => record.role === 'builder');
  assert.ok(builderRecord !== undefined);
  assert.equal(builderRecord.resumeSessionId, 'session-1');
  const { json: statusJson } = statusEnv(env);
  assert.equal((statusJson.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1')?.status, 'awaiting_lead_adoption');
});

test('C2 audit CHANGES_REQUESTED escalates to the planner and a rework package resumes to acceptance', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  setBridgeConfig(env, { conclusions: { A1: 'CHANGES_REQUESTED' } });
  const first = tickEnv(env);
  const firstJson = jsonOf(first, 'tick-changes-requested');
  assert.equal(first.status, 1, JSON.stringify(firstJson));
  let status = statusEnv(env).json;
  let a1 = (status.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'A1');
  assert.equal(a1?.status, 'escalated_planner');
  assert.equal(a1?.auditConclusion, 'CHANGES_REQUESTED');
  const open = status.openEscalations as Array<Record<string, unknown>>;
  const plannerEscalation = open.find((packet) => packet.trigger === 'audit_changes_requested_needs_rework_package');
  assert.ok(plannerEscalation !== undefined);
  assert.equal(plannerEscalation.target, 'planner');
  assert.equal(plannerEscalation.taskId, 'A1');

  const resolutionPath = join(env.root, 'rework.json');
  writeJson(resolutionPath, {
    schemaVersion: 1,
    code: 'supply_rework_package',
    note: 'planner drafted rework package REWORK-2',
    resolvedBy: 'planner',
    resolvedAt: NOW,
    reworkBatchId: 'rework-batch-2',
  });
  const escalate = runCli([
    'sched', 'escalate',
    '--state-dir=' + env.stateDir,
    '--id=' + String(plannerEscalation.escalationId),
    '--resolution=' + resolutionPath,
    '--now=' + NOW,
    '--json',
  ]);
  const escalateJson = jsonOf(escalate, 'escalate-rework');
  assert.equal(escalate.status, 0, JSON.stringify(escalateJson));
  assert.equal(escalateJson.nextTaskState, 'rework_pending');
  assert.equal(escalateJson.nextBatchState, 'active');
  status = statusEnv(env).json;
  a1 = (status.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'A1');
  assert.equal(a1?.status, 'rework_pending');

  setBridgeConfig(env, { conclusions: { A1: 'ACCEPTED_WITH_LIMITATION' } });
  const second = tickEnv(env);
  const secondJson = jsonOf(second, 'tick-after-rework');
  assert.equal(second.status, 1, JSON.stringify(secondJson));
  assert.deepEqual((secondJson.dispatched as Array<Record<string, unknown>>).map((record) => record.taskId), ['A1']);
  const finalStatus = statusEnv(env).json;
  assert.equal(finalStatus.batchStatus, 'awaiting_lead_adoption');
  assert.equal((finalStatus.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'A1')?.status, 'awaiting_lead_adoption');
  assert.equal((finalStatus.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'A1')?.auditConclusion, 'ACCEPTED_WITH_LIMITATION');
});

test('C2/F-01 real CLI rework flow increments reworkRound 0->1->2 then caps the third CHANGES_REQUESTED at lead', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  setBridgeConfig(env, { conclusions: { A1: 'CHANGES_REQUESTED' } });

  const firstTick = tickEnv(env);
  assert.equal(firstTick.status, 1, firstTick.stdout + firstTick.stderr);
  let status = statusEnv(env).json;
  assert.equal(statusTaskOf(status, 'A1').status, 'escalated_planner');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 0);
  const firstEscalation = openPlannerEscalationOf(status);

  const firstResolution = {
    code: 'supply_rework_package',
    note: 'planner supplied rework batch 1',
    resolvedBy: 'planner',
    reworkBatchId: 'rework-batch-1',
  };
  const firstEscalate = escalateEnv(env, String(firstEscalation.escalationId), firstResolution, 'rework-1.json');
  const firstEscalateJson = jsonOf(firstEscalate, 'escalate-rework-1');
  assert.equal(firstEscalate.status, 0, JSON.stringify(firstEscalateJson));
  assert.equal(firstEscalateJson.nextTaskState, 'rework_pending');
  status = statusEnv(env).json;
  assert.equal(statusTaskOf(status, 'A1').status, 'rework_pending');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 1);
  const versionAfterFirst = status.stateVersion;

  const replayEscalate = escalateEnv(env, String(firstEscalation.escalationId), firstResolution, 'rework-1.json');
  const replayEscalateJson = jsonOf(replayEscalate, 'escalate-rework-1-replay');
  assert.equal(replayEscalate.status, 0, JSON.stringify(replayEscalateJson));
  assert.equal(replayEscalateJson.alreadyResolved, true);
  status = statusEnv(env).json;
  assert.equal(status.stateVersion, versionAfterFirst);
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 1);

  const secondTick = tickEnv(env);
  assert.equal(secondTick.status, 1, secondTick.stdout + secondTick.stderr);
  const secondTickJson = jsonOf(secondTick, 'tick-rework-2');
  assert.deepEqual((secondTickJson.dispatched as Array<Record<string, unknown>>).map((entry) => entry.taskId), ['A1']);
  status = statusEnv(env).json;
  assert.equal(statusTaskOf(status, 'A1').status, 'escalated_planner');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 1);
  const secondEscalation = openPlannerEscalationOf(status);
  assert.notEqual(secondEscalation.escalationId, firstEscalation.escalationId);

  const secondEscalate = escalateEnv(env, String(secondEscalation.escalationId), {
    code: 'supply_rework_package',
    note: 'planner supplied rework batch 2',
    resolvedBy: 'planner',
    reworkBatchId: 'rework-batch-2',
  }, 'rework-2.json');
  const secondEscalateJson = jsonOf(secondEscalate, 'escalate-rework-2');
  assert.equal(secondEscalate.status, 0, JSON.stringify(secondEscalateJson));
  status = statusEnv(env).json;
  assert.equal(statusTaskOf(status, 'A1').status, 'rework_pending');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 2);

  const thirdTick = tickEnv(env);
  assert.equal(thirdTick.status, 1, thirdTick.stdout + thirdTick.stderr);
  status = statusEnv(env).json;
  assert.equal(statusTaskOf(status, 'A1').status, 'escalated_lead');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 2);
  assert.equal(statusTaskOf(status, 'A1').auditConclusion, 'CHANGES_REQUESTED');
  const open = status.openEscalations as Array<Record<string, unknown>>;
  assert.equal(open.filter((entry) => entry.taskId === 'A1' && entry.target === 'planner').length, 0);
  const capped = open.find((entry) => entry.taskId === 'A1' && entry.target === 'lead');
  assert.ok(capped !== undefined, 'expected a lead rework-cap escalation');
  assert.equal(capped.trigger, 'rework_cap_reached');

  const journal = readJournal(env);
  assert.equal(journal.filter((event) => event.type === 'escalation_resolved').length, 2);
  assert.equal(replayOf(env).tasks.A1?.reworkRound, 2);
});

test('C2/F-01 CLI --max-rework=0 rejects the first CHANGES_REQUESTED at the cap', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  const init = initEnv(env, ['--max-rework=0']);
  const initJson = jsonOf(init, 'init-max-rework-zero');
  assert.equal(init.status, 0, JSON.stringify(initJson));
  assert.equal((initJson.config as Record<string, unknown>).maxReworkRounds, 0);
  enqueueOk(env);
  setBridgeConfig(env, { conclusions: { A1: 'CHANGES_REQUESTED' } });
  const tick = tickEnv(env);
  assert.equal(tick.status, 1, tick.stdout + tick.stderr);
  const status = statusEnv(env).json;
  assert.equal(statusTaskOf(status, 'A1').status, 'escalated_lead');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 0);
  const open = status.openEscalations as Array<Record<string, unknown>>;
  assert.ok(open.some((entry) => entry.taskId === 'A1' && entry.target === 'lead' && entry.trigger === 'rework_cap_reached'));
  assert.equal(open.filter((entry) => entry.taskId === 'A1' && entry.target === 'planner').length, 0);
});

test('C2/F-01 CLI non-supply resolutions never increment reworkRound', () => {
  const cases: Array<[string, string]> = [
    ['manual_override', 'admitted'],
    ['fix_auth_and_resume', 'admitted'],
    ['update_approval_and_plan', 'admitted'],
    ['topup_budget_and_resume', 'admitted'],
    ['adopt_and_close', 'completed'],
    ['cancel_task', 'cancelled'],
  ];
  for (const [code, expectedStatus] of cases) {
    const standard = standardDefs();
    const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
    initOk(env);
    enqueueOk(env);
    setBridgeConfig(env, { conclusions: { A1: 'CHANGES_REQUESTED' } });
    const tick = tickEnv(env);
    assert.equal(tick.status, 1, code + ': ' + tick.stdout + tick.stderr);
    const escalation = openPlannerEscalationOf(statusEnv(env).json);
    const escalate = escalateEnv(env, String(escalation.escalationId), {
      code,
      note: 'non-supply resolution ' + code,
      resolvedBy: 'lead',
      reworkBatchId: 'rework-batch-does-not-count',
    }, 'resolve-' + code + '.json');
    const escalateJson = jsonOf(escalate, 'escalate-' + code);
    assert.equal(escalate.status, 0, code + ': ' + JSON.stringify(escalateJson));
    const after = statusEnv(env).json;
    assert.equal(statusTaskOf(after, 'A1').reworkRound, 0, code + ' must not increment reworkRound');
    assert.equal(statusTaskOf(after, 'A1').status, expectedStatus, code + ' task status');
  }
});

test('C2/F-01 CLI supply_rework_package with missing or blank reworkBatchId does not increment reworkRound', () => {
  const standard = standardDefs();
  const missingEnv = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(missingEnv);
  enqueueOk(missingEnv);
  setBridgeConfig(missingEnv, { conclusions: { A1: 'CHANGES_REQUESTED' } });
  assert.equal(tickEnv(missingEnv).status, 1);
  let status = statusEnv(missingEnv).json;
  const missingEscalation = openPlannerEscalationOf(status);
  const missingResolve = escalateEnv(missingEnv, String(missingEscalation.escalationId), {
    code: 'supply_rework_package',
    note: 'supply without reworkBatchId',
    resolvedBy: 'planner',
  }, 'rework-missing-id.json');
  const missingResolveJson = jsonOf(missingResolve, 'escalate-missing-id');
  assert.equal(missingResolve.status, 0, JSON.stringify(missingResolveJson));
  status = statusEnv(missingEnv).json;
  assert.equal(statusTaskOf(status, 'A1').status, 'rework_pending');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 0);
  const retryTick = tickEnv(missingEnv);
  assert.equal(retryTick.status, 1, retryTick.stdout + retryTick.stderr);
  status = statusEnv(missingEnv).json;
  assert.equal(statusTaskOf(status, 'A1').status, 'escalated_planner');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 0);

  const blankEnv = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(blankEnv);
  enqueueOk(blankEnv);
  setBridgeConfig(blankEnv, { conclusions: { A1: 'CHANGES_REQUESTED' } });
  assert.equal(tickEnv(blankEnv).status, 1);
  status = statusEnv(blankEnv).json;
  const before = status.stateVersion;
  const blankEscalation = openPlannerEscalationOf(status);
  const blankResolve = escalateEnv(blankEnv, String(blankEscalation.escalationId), {
    code: 'supply_rework_package',
    note: 'supply with blank reworkBatchId',
    resolvedBy: 'planner',
    reworkBatchId: '   ',
  }, 'rework-blank-id.json');
  assert.equal(blankResolve.status, 2, blankResolve.stdout);
  const blankJson = jsonOf(blankResolve, 'escalate-blank-id');
  assert.equal(blankJson.ok, false);
  assert.equal((blankJson.error as Record<string, unknown>).code, 'INVALID_ARGUMENTS');
  status = statusEnv(blankEnv).json;
  assert.equal(status.stateVersion, before);
  assert.equal(statusTaskOf(status, 'A1').status, 'escalated_planner');
  assert.equal(statusTaskOf(status, 'A1').reworkRound, 0);
});

test('C2 scope_ambiguous: escalates to the planner without widening the task write set', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const manual = tickManual(env);
  const manualJson = jsonOf(manual, 'tick-manual');
  const dispatchId = String((manualJson.dispatched as Array<Record<string, unknown>>)[0].dispatchId);
  const before = replayOf(env);
  const beforeAllowed = [...(before.tasks.B1?.descriptor.allowedPaths ?? [])];
  const beforeForbidden = [...(before.tasks.B1?.descriptor.forbiddenPaths ?? [])];

  const feedback = feedbackEnv(env, 'fb-scope.json', {
    eventId: 'fb-scope-1',
    taskId: 'B1',
    dispatchId,
    role: 'builder',
    exitCode: 1,
    scopeAmbiguousReason: 'the contract boundary is ambiguous; a planner decision is required',
  });
  const fj = jsonOf(feedback, 'fb-scope');
  assert.equal(feedback.status, 0, JSON.stringify(fj));
  const routing = fj.routingDecision as Record<string, unknown>;
  assert.equal(routing.feedbackKind, 'scope_ambiguous_or_change_required');
  assert.equal(routing.nextTaskStatus, 'escalated_planner');
  assert.equal((fj.taskState as Record<string, unknown>).status, 'escalated_planner');

  const after = replayOf(env);
  assert.deepEqual(after.tasks.B1?.descriptor.allowedPaths, beforeAllowed);
  assert.deepEqual(after.tasks.B1?.descriptor.forbiddenPaths, beforeForbidden);
  const { json: statusJson } = statusEnv(env);
  const open = statusJson.openEscalations as Array<Record<string, unknown>>;
  assert.ok(open.some((packet) => packet.target === 'planner' && packet.trigger === 'scope_ambiguous_or_change_required'));

  const tick = tickEnv(env);
  const tickJson = jsonOf(tick, 'tick-after-scope');
  assert.equal(tick.status, 0, JSON.stringify(tickJson));
  assert.deepEqual(tickJson.dispatched, []);
});

test('C2 audit_blocked: freezes the auditor and escalates to lead with trigger audit_blocked', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  setBridgeConfig(env, { conclusions: { A1: 'BLOCKED' } });
  const tick = tickEnv(env);
  const json = jsonOf(tick, 'tick-audit-blocked');
  assert.equal(tick.status, 1, JSON.stringify(json));
  const { json: statusJson } = statusEnv(env);
  const a1 = (statusJson.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'A1');
  assert.equal(a1?.status, 'escalated_lead');
  assert.equal(a1?.auditConclusion, 'BLOCKED');
  const open = statusJson.openEscalations as Array<Record<string, unknown>>;
  assert.ok(open.some((packet) => packet.taskId === 'A1' && packet.target === 'lead' && packet.trigger === 'audit_blocked'));
});

test('C2 budget_denied: pauses the whole batch as paused_budget and later ticks dispatch nothing', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const manual = tickManual(env);
  const manualJson = jsonOf(manual, 'tick-manual');
  const dispatchId = String((manualJson.dispatched as Array<Record<string, unknown>>)[0].dispatchId);

  const feedback = feedbackEnv(env, 'fb-budget.json', {
    eventId: 'fb-budget-1',
    taskId: 'B1',
    dispatchId,
    role: 'builder',
    exitCode: 1,
    budgetDenied: { code: 'BUDGET_CAP', message: 'monthly token budget exhausted' },
  });
  const fj = jsonOf(feedback, 'fb-budget');
  assert.equal(feedback.status, 0, JSON.stringify(fj));
  const routing = fj.routingDecision as Record<string, unknown>;
  assert.equal(routing.feedbackKind, 'budget_denied_or_exhausted');
  assert.equal(routing.pauseBatch, true);
  assert.equal((fj.taskState as Record<string, unknown>).status, 'escalated_user');
  assert.equal(fj.batchStatus, 'paused_budget');

  const { json: statusJson } = statusEnv(env);
  assert.equal(statusJson.batchStatus, 'paused_budget');
  const open = statusJson.openEscalations as Array<Record<string, unknown>>;
  assert.ok(open.some((packet) => packet.target === 'user' && packet.trigger === 'budget_denied_or_exhausted'));

  const tick = tickEnv(env);
  const tickJson = jsonOf(tick, 'tick-paused');
  assert.equal(tick.status, 0, JSON.stringify(tickJson));
  assert.deepEqual(tickJson.dispatched, []);
  assert.equal(tickJson.batchStatus, 'paused_budget');
});

test('C2 writable auditor candidate without estimate is hard-rejected AUDITOR_NOT_READONLY (exit 1)', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs, auditorReadOnly: false });
  const auditorTask = readJson(join(env.repo, 'docs/engineering/tasks/A1.task.json'));
  assert.equal(Object.hasOwn(auditorTask, 'estimate'), false, 'fixture intentionally has no estimate');
  initOk(env);
  enqueueOk(env);
  const tick = tickEnv(env);
  const json = jsonOf(tick, 'tick-writable-auditor');
  assert.equal(tick.status, 1, JSON.stringify(json));
  assert.equal(json.ok, false);
  assert.equal(json.command, 'sched-tick');
  assert.equal((json.error as Record<string, unknown>).code, 'AUDITOR_NOT_READONLY');
  const records = recordsOf(env);
  assert.equal(records.filter((record) => record.role === 'auditor').length, 0, 'no auditor process may start');
  assert.equal(records.length, 1);
  const { json: statusJson } = statusEnv(env);
  const a1 = (statusJson.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'A1');
  assert.equal(a1?.status, 'admitted');
  assert.deepEqual(statusJson.activeClaims, []);
  assert.equal((statusJson.openEscalations as unknown[]).length, 0);
  assert.equal(existsSync(join(env.stateDir, 'clones')), false, 'no clone may be created before the read-only gate');
});

// ---------------------------------------------------------------------------
// C3: recovery, OP-008 lock, bridge modes, manual outbox idempotency, read-only
// ---------------------------------------------------------------------------

function findFilesNamed(root: string, name: string): string[] {
  const found: string[] = [];
  if (!existsSync(root)) return found;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) walk(abs);
      else if (entry.name === name) found.push(abs);
    }
  };
  walk(root);
  return found;
}

test('C3 recover: dead-pid stale claim runs revoke -> reap -> freeze, quarantines late output and rejects late feedback', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const manual = tickManual(env);
  const manualJson = jsonOf(manual, 'tick-manual');
  assert.equal(manual.status, 0, JSON.stringify(manualJson));
  const dispatchId = String((manualJson.dispatched as Array<Record<string, unknown>>)[0].dispatchId);

  const stateBeforeRecover = snapshotTree(env.stateDir);
  const repoBefore = repoSnapshot(env.repo);
  const dry = runCli(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const dryJson = jsonOf(dry, 'recover-dry');
  assert.equal(dry.status, 0, JSON.stringify(dryJson));
  assert.equal(dryJson.dryRun, true);
  assert.equal(dryJson.activePolls, 0);
  assert.equal((dryJson.reclaimed as unknown[]).length, 1);
  assert.equal((dryJson.quarantined as unknown[]).length, 1);
  assert.equal((dryJson.escalated as unknown[]).length, 0);
  assert.deepEqual(snapshotTree(env.stateDir), stateBeforeRecover, 'recover --dry-run must not write state');
  assert.deepEqual(repoSnapshot(env.repo), repoBefore, 'recover --dry-run must not write the repo');

  const recover = runCli(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--json']);
  const recoverJson = jsonOf(recover, 'recover');
  assert.equal(recover.status, 0, JSON.stringify(recoverJson));
  assert.equal(recoverJson.dryRun, false);
  assert.equal(recoverJson.stateVersion, Number(dryJson.stateVersion) + 4);
  const events = readJournal(env);
  assert.deepEqual(events.slice(-4).map((event) => event.type), [
    'claim_revoked',
    'process_reaped',
    'worktree_frozen',
    'late_artifact_quarantined',
  ]);
  assert.equal((recoverJson.quarantined as Array<Record<string, unknown>>)[0].dispatchId, dispatchId);
  const status = statusEnv(env).json;
  const b1 = (status.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1');
  assert.equal(b1?.status, 'admitted');
  assert.deepEqual(b1?.quarantinedDispatches, [dispatchId]);
  assert.deepEqual(status.activeClaims, []);
  assert.equal(
    existsSync(join(env.stateDir, 'claims'))
      ? readdirSync(join(env.stateDir, 'claims')).filter((name) => name.endsWith('.claim.json')).length
      : 0,
    0,
  );

  const versionBeforeLate = status.stateVersion as number;
  const late = feedbackEnv(env, 'fb-late.json', {
    eventId: 'fb-late-1',
    taskId: 'B1',
    dispatchId,
    role: 'builder',
    exitCode: 0,
    deliveryCommit: 'f'.repeat(40),
    mechanicalCheck: { ok: true, findings: [] },
  });
  const lateJson = jsonOf(late, 'fb-late');
  assert.equal(late.status, 1, JSON.stringify(lateJson));
  assert.equal((lateJson.error as Record<string, unknown>).code, 'FEEDBACK_REJECTED');
  assert.equal(statusEnv(env).json.stateVersion, versionBeforeLate, 'late feedback must not change the state');

  setBridgeConfig(env, {});
  const tick = tickEnv(env, ['--once']);
  const tickJson = jsonOf(tick, 'tick-after-recover');
  assert.equal(tick.status, 0, JSON.stringify(tickJson));
  const dispatched = tickJson.dispatched as Array<Record<string, unknown>>;
  assert.equal(dispatched.length, 1);
  assert.equal(dispatched[0].taskId, 'B1');
  assert.notEqual(dispatched[0].dispatchId, dispatchId);
});

test('C3 manual-bridge: outbox is written, feedback is idempotent, a different payload conflicts, no agent-runs.jsonl', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const tick = tickManual(env);
  const tickJson = jsonOf(tick, 'tick-manual-bridge');
  assert.equal(tick.status, 0, JSON.stringify(tickJson));
  const dispatched = tickJson.dispatched as Array<Record<string, unknown>>;
  assert.equal(dispatched[0].status, 'manual_outbox');
  const outboxPaths = tickJson.outboxPaths as string[];
  assert.equal(outboxPaths.length, 1);
  assert.ok(existsSync(outboxPaths[0]));
  const envelope = readJson(outboxPaths[0]);
  assert.equal(envelope.protocol, 'pf-sched-bridge.v1');
  assert.equal(envelope.taskId, 'B1');
  assert.equal(envelope.role, 'builder');
  const dispatchId = String(envelope.dispatchId);
  assert.equal(dispatched[0].dispatchId, dispatchId);
  const before = statusEnv(env).json;
  assert.equal((before.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1')?.status, 'running_builder');
  assert.equal((before.activeClaims as unknown[]).length, 1);

  const event = {
    eventId: 'fb-manual-1',
    taskId: 'B1',
    dispatchId,
    role: 'builder',
    exitCode: 1,
    stderrSnippet: 'quota exceeded',
  };
  const first = feedbackEnv(env, 'fb-manual-1.json', event);
  const firstJson = jsonOf(first, 'fb-manual-1');
  assert.equal(first.status, 0, JSON.stringify(firstJson));
  assert.equal(firstJson.action, 'recorded');
  assert.equal((firstJson.routingDecision as Record<string, unknown>).feedbackKind, 'quota_exhausted');
  const versionAfterFirst = firstJson.stateVersion as number;
  assert.equal((firstJson.taskState as Record<string, unknown>).status, 'admitted');

  const second = feedbackEnv(env, 'fb-manual-1.json', event);
  const secondJson = jsonOf(second, 'fb-manual-idempotent');
  assert.equal(second.status, 0, JSON.stringify(secondJson));
  assert.equal(secondJson.action, 'idempotent');
  assert.equal(secondJson.stateVersion, versionAfterFirst);

  const changed = feedbackEnv(env, 'fb-manual-conflict.json', { ...event, stderrSnippet: 'rate limit exceeded' });
  const changedJson = jsonOf(changed, 'fb-manual-conflict');
  assert.equal(changed.status, 2, JSON.stringify(changedJson));
  assert.equal((changedJson.error as Record<string, unknown>).code, 'EVENT_CONFLICT');
  assert.equal(statusEnv(env).json.stateVersion, versionAfterFirst);

  assert.deepEqual(findFilesNamed(env.stateDir, 'agent-runs.jsonl'), []);
  assert.deepEqual(findFilesNamed(env.repo, 'agent-runs.jsonl'), []);
  const journalText = readFileSync(join(env.stateDir, 'sched-events.jsonl'), 'utf8');
  assert.equal(journalText.includes('agent-runs'), false);
});

test('C3 bridge-command async ack: dispatch stays running with a claim until feedback completes it', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  setBridgeConfig(env, { async: true });
  const tick = tickEnv(env);
  const tickJson = jsonOf(tick, 'tick-async');
  assert.equal(tick.status, 0, JSON.stringify(tickJson));
  const dispatched = tickJson.dispatched as Array<Record<string, unknown>>;
  assert.equal(dispatched[0].status, 'async_pending');
  assert.equal(dispatched[0].sessionRef, 'sess-async-B1');
  const status = statusEnv(env).json;
  assert.equal((status.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1')?.status, 'running_builder');
  assert.equal((status.activeClaims as unknown[]).length, 1);
  const record = recordsOf(env).find((entry) => entry.role === 'builder');
  assert.ok(record !== undefined);
  const workdir = String(record.workdir);

  const feedback = feedbackEnv(env, 'fb-async.json', {
    eventId: 'fb-async-1',
    taskId: 'B1',
    dispatchId: dispatched[0].dispatchId,
    role: 'builder',
    exitCode: 0,
    deliveryCommit: git(workdir, ['rev-parse', 'HEAD']),
    deliveryTree: git(workdir, ['rev-parse', 'HEAD^{tree}']),
    receiptPath: 'docs/engineering/tasks/交付-B1.md',
    mechanicalCheck: { ok: true, findings: [] },
  });
  const feedbackJson = jsonOf(feedback, 'fb-async');
  assert.equal(feedback.status, 0, JSON.stringify(feedbackJson));
  assert.equal((feedbackJson.taskState as Record<string, unknown>).status, 'builder_delivered');
  assert.equal((feedbackJson.taskState as Record<string, unknown>).mechanicalCheckPassed, true);

  setBridgeConfig(env, { async: false, conclusions: { A1: 'ACCEPTED_WITH_LIMITATION' } });
  const next = tickEnv(env);
  const nextJson = jsonOf(next, 'tick-after-async');
  assert.equal(next.status, 1, JSON.stringify(nextJson));
  assert.deepEqual((nextJson.dispatched as Array<Record<string, unknown>>).map((entry) => entry.taskId), ['A1']);
});

test('C3 bridge-command fail-closed: unnamed bridge is BRIDGE_BLOCKED (exit 1); forbidden port 8787 is rejected (exit 2)', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const unnamed = runCli(['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=bridge-command', '--now=' + NOW, '--json']);
  const unnamedJson = jsonOf(unnamed, 'tick-unnamed');
  assert.equal(unnamed.status, 1, JSON.stringify(unnamedJson));
  assert.equal((unnamedJson.error as Record<string, unknown>).code, 'BRIDGE_BLOCKED');
  let status = statusEnv(env).json;
  assert.equal((status.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1')?.status, 'admitted');
  assert.deepEqual(status.activeClaims, []);
  const journalAfterUnnamed = readJournal(env).map((event) => event.type);
  assert.deepEqual(journalAfterUnnamed.slice(-3), ['task_claimed', 'dispatch_started', 'claim_revoked']);
  assert.equal(recordsOf(env).length, 0);

  const forbidden = runCli([
    'sched', 'tick',
    '--state-dir=' + env.stateDir,
    '--backend=bridge-command',
    '--bridge-cmd=node mock.js 8787',
    '--now=' + NOW,
    '--json',
  ]);
  const forbiddenJson = jsonOf(forbidden, 'tick-forbidden');
  assert.equal(forbidden.status, 2, JSON.stringify(forbiddenJson));
  assert.equal((forbiddenJson.error as Record<string, unknown>).code, 'FORBIDDEN_BRIDGE_PORT');
  assert.equal(recordsOf(env).length, 0);
  status = statusEnv(env).json;
  assert.equal((status.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1')?.status, 'admitted');
  assert.deepEqual(status.activeClaims, []);
});

test('C3 OP-008: a held full-check.lock refuses tick with FULL_CHECK_CONTENDED; releasing lets it run', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const handle = acquireFullCheckSlot({
    stateDir: env.stateDir,
    ownerId: 'e2e-test',
    taskId: 'B1',
    pid: process.pid,
    probeActiveTestProcs: () => [],
  });
  try {
    assert.equal(statSync(handle.lockPath).mode & 0o777, 0o600);
    const tick = tickEnv(env);
    const tickJson = jsonOf(tick, 'tick-contended');
    assert.equal(tick.status, 1, JSON.stringify(tickJson));
    assert.equal((tickJson.error as Record<string, unknown>).code, 'FULL_CHECK_CONTENDED');
    const status = statusEnv(env).json;
    assert.equal((status.tasks as Array<Record<string, unknown>>).find((task) => task.id === 'B1')?.status, 'admitted');
    assert.equal(status.stateVersion, 2);
    assert.deepEqual(recordsOf(env), []);
    assert.equal((status.fullCheckLock as Record<string, unknown>).locked, true);
  } finally {
    const released = releaseFullCheckSlot(handle);
    assert.equal(released.released, true);
  }
  const tick = tickEnv(env, ['--once']);
  const tickJson = jsonOf(tick, 'tick-released');
  assert.equal(tick.status, 0, JSON.stringify(tickJson));
  assert.deepEqual((tickJson.dispatched as Array<Record<string, unknown>>).map((entry) => entry.taskId), ['B1']);
});

test('C3 status and every dry-run leave state-dir and repo byte-identical; status equals journal replay', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  assert.equal(tickManual(env).status, 0);
  const stateBefore = snapshotTree(env.stateDir);
  const repoBefore = repoSnapshot(env.repo);

  const status = statusEnv(env);
  assert.equal(status.result.status, 0);
  const dryEnqueue = enqueueEnv(env, ['--dry-run']);
  jsonOf(dryEnqueue, 'dry-enqueue');
  const dryTick = tickEnv(env, ['--dry-run']);
  const dryTickJson = jsonOf(dryTick, 'dry-tick');
  assert.equal(dryTick.status, 0, JSON.stringify(dryTickJson));
  assert.equal(dryTickJson.dryRun, true);
  assert.equal(dryTickJson.activePolls, 0);
  const dryRecover = runCli(['sched', 'recover', '--state-dir=' + env.stateDir, '--now=' + NOW, '--dry-run', '--json']);
  const dryRecoverJson = jsonOf(dryRecover, 'dry-recover');
  assert.equal(dryRecover.status, 0, JSON.stringify(dryRecoverJson));
  assert.equal((dryRecoverJson.reclaimed as unknown[]).length, 1);

  assert.deepEqual(snapshotTree(env.stateDir), stateBefore, 'status/dry-runs must not touch the state dir');
  assert.deepEqual(repoSnapshot(env.repo), repoBefore, 'status/dry-runs must not touch the target repo');

  const state = replayOf(env);
  assert.equal(status.json.stateVersion, state.stateVersion);
  assert.equal(status.json.batchStatus, state.batchStatus);
  assert.equal((status.json.counts as Record<string, unknown>).total, state.taskOrder.length);
  const statusTasks = status.json.tasks as Array<Record<string, unknown>>;
  assert.deepEqual(taskStatuses(state), Object.fromEntries(statusTasks.map((task) => [String(task.id), String(task.status)])));

  const stateJsonPath = join(env.stateDir, 'state.json');
  const cached = existsSync(stateJsonPath) ? readFileSync(stateJsonPath) : null;
  if (cached !== null) writeFileSync(stateJsonPath, '{}\n');
  const withoutCache = statusEnv(env).json;
  assert.equal(withoutCache.stateVersion, status.json.stateVersion);
  assert.equal(withoutCache.batchStatus, status.json.batchStatus);
  if (cached !== null) writeFileSync(stateJsonPath, cached);
});

test('C1/C3 cancel records task and batch cancellation, and a corrupt journal is rejected as CORRUPT_JOURNAL', () => {
  const standard = standardDefs();
  const env = createEnv(standard.defs, { auditPairs: standard.auditPairs });
  initOk(env);
  enqueueOk(env);
  const cancel1 = runCli(['sched', 'cancel', '--state-dir=' + env.stateDir, '--task=B1', '--reason=drop B1', '--now=' + NOW, '--json']);
  const cancel1Json = jsonOf(cancel1, 'cancel-1');
  assert.equal(cancel1.status, 0, JSON.stringify(cancel1Json));
  assert.deepEqual(cancel1Json.cancelledTaskIds, ['B1']);
  assert.equal(cancel1Json.batchStatus, 'active');
  assert.equal(statusEnv(env).json.stateVersion, cancel1Json.stateVersion);
  const again = runCli(['sched', 'cancel', '--state-dir=' + env.stateDir, '--task=B1', '--reason=drop B1', '--now=' + NOW, '--json']);
  assert.equal(again.status, 2);
  assert.equal((jsonOf(again).error as Record<string, unknown>).code, 'INVALID_ARGUMENTS');
  const cancel2 = runCli(['sched', 'cancel', '--state-dir=' + env.stateDir, '--reason=stop the batch', '--now=' + NOW, '--json']);
  const cancel2Json = jsonOf(cancel2, 'cancel-2');
  assert.equal(cancel2.status, 0, JSON.stringify(cancel2Json));
  assert.equal(cancel2Json.batchStatus, 'cancelled');
  assert.deepEqual(cancel2Json.cancelledTaskIds, ['A1']);
  const status = statusEnv(env).json;
  assert.equal(status.batchStatus, 'cancelled');
  const types = readJournal(env).map((event) => event.type);
  assert.ok(types.includes('task_cancelled'));
  assert.ok(types.includes('batch_cancelled'));

  writeFileSync(
    join(env.stateDir, 'sched-events.jsonl'),
    readFileSync(join(env.stateDir, 'sched-events.jsonl'), 'utf8') + '{broken line\n',
  );
  const corrupt = runCli(['sched', 'status', '--state-dir=' + env.stateDir, '--json']);
  const corruptJson = jsonOf(corrupt, 'status-corrupt');
  assert.equal(corrupt.status, 2, JSON.stringify(corruptJson));
  assert.equal((corruptJson.error as Record<string, unknown>).code, 'CORRUPT_JOURNAL');
});
