import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { replayLedger, runBudgetInit, runBudgetReserve, runBudgetSettle, runBudgetStatus } from '../src/core/budget-gate.ts';
import type { BudgetState } from '../src/core/budget-gate.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FLOW_HOME = mkdtempSync(join(tmpdir(), 'flow-run-budget-evidence-home-'));
process.env.FLOW_HOME = FLOW_HOME;

interface CliRun { status: number | null; stdout: string; stderr: string }
interface Fixture { base: string; origin: string; clone: string; baseline: string }

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-run-budget-evidence-'));
}

function git(cwd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=Test User', ...args], {
    cwd,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function revParse(cwd: string, ref: string): string {
  return git(cwd, ['rev-parse', ref]).stdout.trim();
}

function makeFixture(): Fixture {
  const base = tempDir();
  const origin = join(base, 'repo');
  const clone = join(base, 'clone');
  mkdirSync(origin, { recursive: true });
  writeFileSync(join(origin, 'README.md'), '# fixture\n');
  writeFileSync(join(origin, 'notes.txt'), 'baseline\n');
  git(origin, ['init', '-q', '-b', 'main']);
  git(origin, ['add', '-A']);
  git(origin, ['commit', '-q', '-m', 'baseline']);
  const baseline = revParse(origin, 'HEAD');
  git(base, ['clone', '-q', origin, clone]);
  return { base, origin, clone, baseline };
}

function addOriginCommit(fx: Fixture, file: string, content: string): string {
  writeFileSync(join(fx.origin, file), content);
  git(fx.origin, ['add', '-A']);
  git(fx.origin, ['commit', '-q', '-m', 'update ' + file]);
  return revParse(fx.origin, 'HEAD');
}

type DeliverySpec = 'default' | 'none' | Record<string, unknown>;

function writeTask(base: string, repoPath: string, options: { id?: string; delivery?: DeliverySpec; repoHead?: string } = {}): string {
  const id = options.id ?? 'T-RUN-EVIDENCE';
  const repo: Record<string, unknown> = { path: repoPath, branch: 'main' };
  if (options.repoHead !== undefined) repo.head = options.repoHead;
  const delivery = options.delivery === undefined ? { requireCommit: false, checkReturn: false, base: 'HEAD' } : options.delivery;
  const task: Record<string, unknown> = {
    id,
    title: 'Task ' + id,
    role: 'builder',
    objective: 'Offline combined budget and run-evidence runner fixture.',
    criteria: [{ id: 'A1', statement: 'A1 produces an attempt receipt when requested.' }],
    reviewer: 'lead',
    repo,
    allowed_paths: ['docs/**', 'README.md', 'tests/**'],
    forbidden_paths: [],
    experience: { note: 'offline fixture experience search completed.' },
    doc_impact: { note: 'offline fixture only.' },
  };
  if (delivery !== 'none') task.delivery = delivery;
  const taskPath = join(base, 'task.json');
  writeFileSync(taskPath, `${JSON.stringify(task, null, 2)}\n`, 'utf8');
  return taskPath;
}

function validReceipt(taskId: string): string {
  return [
    '---',
    `title: ${taskId}`,
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: builder',
    'last_verified: 2026-12-23',
    'verified_against: test-base',
    '---',
    '',
    `# Delivery ${taskId}`,
    '',
    'A1 receipt evidence.',
    '',
    '## 验证证据',
    '',
    '- 先红: exit 1; 后绿: exit 0.',
    '',
    '## 变更文件',
    '',
    '- `tests/run-budget-evidence-runner.test.ts`',
    '',
    '## 未验证',
    '',
    '无',
    '',
    '## 本次发现',
    '',
    '无新增',
    '',
    '## 经验系统交付检查',
    '',
    '无新增经验/知识/规则',
    '',
    '## 需要决定',
    '',
    '- needs: lead',
    '- blocking: false',
    '- question: Is this fixture acceptable?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Fixture validation proceeds',
    '',
  ].join('\n');
}

interface FakeSpec {
  taskId?: string;
  writeReceipt?: boolean;
  stdout?: string;
  stderr?: string;
  exitCode?: number;
  sleepMs?: number;
  pre?: string;
}

function fakeScript(spec: FakeSpec): string {
  const stdout = JSON.stringify(spec.stdout ?? '');
  const stderr = JSON.stringify(spec.stderr ?? '');
  const lines = [
    "const fs = require('node:fs');",
    "const path = require('node:path');",
    'const args = process.argv.slice(2);',
    spec.pre ?? '',
    "const receiptAt = args.indexOf('--receipt');",
    `if (${JSON.stringify(spec.writeReceipt === true)} && receiptAt >= 0) {`,
    '  const target = args[receiptAt + 1];',
    '  fs.mkdirSync(path.dirname(target), { recursive: true });',
    `  fs.writeFileSync(target, ${JSON.stringify(validReceipt(spec.taskId ?? 'T-RUN-EVIDENCE'))});`,
    '}',
    `if (${stdout}.length > 0) fs.writeSync(1, Buffer.from(${stdout}));`,
    `if (${stderr}.length > 0) fs.writeSync(2, Buffer.from(${stderr}));`,
    spec.sleepMs !== undefined
      ? `setTimeout(function () { process.exit(${spec.exitCode ?? 0}); }, ${spec.sleepMs});`
      : `process.exit(${spec.exitCode ?? 0});`,
  ];
  return lines.join('\n') + '\n';
}

interface BeadSpec { script?: string; command?: string[]; timeoutMs?: number; withReceipt?: boolean; spec?: FakeSpec }

function writeModels(base: string, beads: BeadSpec[]): string {
  const executors: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  beads.forEach((bead, index) => {
    let command = bead.command;
    if (command === undefined) {
      const scriptPath = join(base, `fake-${index}.cjs`);
      writeFileSync(scriptPath, bead.script ?? fakeScript(bead.spec ?? {}), 'utf8');
      command = [process.execPath, scriptPath, ...(bead.withReceipt === true ? ['--receipt', '{receipt}'] : [])];
    }
    executors[`fake${index}`] = {
      command,
      ...(bead.timeoutMs !== undefined ? { timeoutMs: bead.timeoutMs } : {}),
    };
    models[`bead${index}`] = { executor: `fake${index}`, model: `fake-${index}` };
    prefer.push(`bead${index}`);
  });
  const path = join(base, 'models.json');
  writeFileSync(path, `${JSON.stringify({
    schemaVersion: 1,
    executors,
    models,
    profiles: { probe: { prefer } },
    retry: { maxAttempts: beads.length },
  }, null, 2)}\n`, 'utf8');
  return path;
}

interface CodexOptions { total?: number | null; partial?: boolean; exitCode?: number; stderr?: string; models?: number; marker?: string }

function writeCodexModels(base: string, taskId: string, options: CodexOptions = {}): string {
  const bin = join(base, 'bin');
  mkdirSync(bin, { recursive: true });
  const scriptPath = join(bin, 'fake-codex.cjs');
  const wrapperPath = join(bin, 'codex');
  const usage = options.partial === true
    ? `${JSON.stringify({ input_tokens: 3, output_tokens: 4 })}`
    : `{ input_tokens: 3, output_tokens: 4, ...(${options.total === undefined || options.total === null ? '{}' : `{ total_tokens: ${options.total} }`}) }`;
  const script = [
    "const fs = require('node:fs');",
    "const path = require('node:path');",
    'const args = process.argv.slice(2);',
    "const receiptAt = args.indexOf('--receipt');",
    'if (receiptAt >= 0) {',
    '  const target = args[receiptAt + 1];',
    '  fs.mkdirSync(path.dirname(target), { recursive: true });',
    `  fs.writeFileSync(target, ${JSON.stringify(validReceipt(taskId))});`,
    '}',
    options.marker === undefined ? '' : `fs.appendFileSync(${JSON.stringify(options.marker)}, 'run\\n');`,
    "console.log(JSON.stringify({ type: 'thread.started', thread_id: 'fake-session' }));",
    "console.log(JSON.stringify({ type: 'turn.started' }));",
    `console.log(JSON.stringify({ type: 'turn.completed', usage: ${usage} }));`,
    `process.stderr.write(${JSON.stringify(options.stderr ?? '')});`,
    `process.exitCode = ${options.exitCode ?? 0};`,
  ].join('\n');
  writeFileSync(scriptPath, `${script}\n`, 'utf8');
  writeFileSync(wrapperPath, `#!/bin/sh\nexec ${JSON.stringify(process.execPath)} ${JSON.stringify(scriptPath)} "$@"\n`, 'utf8');
  chmodSync(wrapperPath, 0o755);
  const count = options.models ?? 1;
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  for (let index = 0; index < count; index += 1) {
    models[`bead${index}`] = { executor: 'fakeCodex', model: 'fake-codex' };
    prefer.push(`bead${index}`);
  }
  const configPath = join(base, 'codex-models.json');
  writeFileSync(configPath, `${JSON.stringify({
    schemaVersion: 1,
    executors: { fakeCodex: { agent: 'codex', command: [wrapperPath, 'exec', '--json', '--receipt', '{receipt}'] } },
    models,
    profiles: { probe: { prefer } },
    retry: { maxAttempts: count },
  }, null, 2)}\n`, 'utf8');
  return configPath;
}

function runCli(cwd: string, args: string[]): CliRun {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env: { ...process.env } });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function evidenceArgs(taskPath: string, modelsPath: string, dir: string, root: string, label: string, extra: string[] = []): string[] {
  return [
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${modelsPath}`, `--dir=${dir}`,
    `--run-evidence-root=${root}`, `--run-evidence-label=${label}`, '--json', ...extra,
  ];
}

function budgetArgs(taskPath: string, modelsPath: string, dir: string, ledger: string, extra: string[] = [], approvalRef = 'APR-1'): string[] {
  return [
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${modelsPath}`, `--dir=${dir}`,
    `--budget-ledger=${ledger}`, `--budget-approval-ref=${approvalRef}`, '--json', ...extra,
  ];
}

function combinedArgs(taskPath: string, modelsPath: string, dir: string, root: string, label: string, ledger: string, extra: string[] = [], approvalRef = 'APR-1'): string[] {
  return [
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${modelsPath}`, `--dir=${dir}`,
    `--run-evidence-root=${root}`, `--run-evidence-label=${label}`,
    `--budget-ledger=${ledger}`, `--budget-approval-ref=${approvalRef}`, '--json', ...extra,
  ];
}

function errorEnvelope(run: CliRun): { ok: boolean; error: { code: string; message: string; hint?: string; path?: string } } {
  return JSON.parse(run.stdout) as { ok: boolean; error: { code: string; message: string; hint?: string; path?: string } };
}

function assertStackless(run: CliRun): void {
  assert.doesNotMatch(run.stderr, /^\s+at /m, 'no stack trace on stderr');
}

function readJson<T = Record<string, any>>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

function initLedger(ledger: string, options: Partial<{ approvalRef: string; unit: string; totalCap: number; perRequestCap: number }> = {}): void {
  const outcome = runBudgetInit({
    ledger,
    approvalRef: options.approvalRef ?? 'APR-1',
    unit: options.unit ?? 'tokens',
    totalCap: String(options.totalCap ?? 100),
    perRequestCap: String(options.perRequestCap ?? 50),
  });
  assert.equal(outcome.exitCode, 0, JSON.stringify(outcome.body));
}

function ledgerState(ledger: string): BudgetState {
  const outcome = runBudgetStatus(ledger);
  assert.equal(outcome.exitCode, 0, JSON.stringify(outcome.body));
  const state = outcome.body.state;
  assert.ok(state);
  return state;
}

function ledgerEvents(ledger: string) {
  const replay = replayLedger(readFileSync(ledger, 'utf8'));
  assert.equal(replay.ok, true);
  return replay.events;
}

// ---------------------------------------------------------------------------
// C1: option combinations, input validation and precheck order
// ---------------------------------------------------------------------------

test('C1: missing one side of the evidence pair with a valid budget exits 2 before reserve, claim or spawn', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const common = ['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`, `--budget-ledger=${ledger}`, '--budget-approval-ref=APR-1', '--json'];
  const rootOnly = runCli(fx.base, [...common, `--run-evidence-root=${root}`]);
  assert.equal(rootOnly.status, 2, `${rootOnly.stdout}\n${rootOnly.stderr}`);
  assert.equal(errorEnvelope(rootOnly).error.code, 'input');
  assertStackless(rootOnly);
  const labelOnly = runCli(fx.base, [...common, '--run-evidence-label=lab1']);
  assert.equal(labelOnly.status, 2, `${labelOnly.stdout}\n${labelOnly.stderr}`);
  assert.equal(errorEnvelope(labelOnly).error.code, 'input');
  assertStackless(labelOnly);
  assert.equal(readFileSync(ledger, 'utf8'), before, 'ledger bytes unchanged on input rejection');
  assert.equal(ledgerEvents(ledger).length, 1);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(fx.clone).agentRuns), false);
});

test('C1: empty or invalid evidence selector values with a valid budget exit 2 without ledger change or spawn', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const cases = [
    ['--run-evidence-root=', '--run-evidence-label=lab1'],
    [`--run-evidence-root=${root}`, '--run-evidence-label='],
    [`--run-evidence-root=${root}`, '--run-evidence-label=bad/label'],
    [`--run-evidence-root=${root}`, '--run-evidence-label=..'],
    ['--run-evidence-root=   ', '--run-evidence-label=lab1'],
  ];
  for (const extra of cases) {
    const run = runCli(fx.base, budgetArgs(taskPath, models, fx.clone, ledger, extra));
    assert.equal(run.status, 2, `${extra.join(' ')}\n${run.stdout}\n${run.stderr}`);
    assert.equal(errorEnvelope(run).error.code, 'input');
    assertStackless(run);
  }
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(ledgerEvents(ledger).length, 1);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(fx.clone).agentRuns), false);
});

test('C1: budget option defects with a complete evidence pair exit 2 and leave ledger/evidence/spawn untouched', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const baseArgs = (extra: string[]) => [
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`,
    `--run-evidence-root=${root}`, '--run-evidence-label=lab1', '--json', ...extra,
  ];
  const onlyLedger = runCli(fx.base, baseArgs([`--budget-ledger=${ledger}`]));
  assert.equal(onlyLedger.status, 2, `${onlyLedger.stdout}\n${onlyLedger.stderr}`);
  assert.equal(errorEnvelope(onlyLedger).error.code, 'input');
  assertStackless(onlyLedger);
  const onlyApproval = runCli(fx.base, baseArgs(['--budget-approval-ref=APR-1']));
  assert.equal(onlyApproval.status, 2, `${onlyApproval.stdout}\n${onlyApproval.stderr}`);
  assert.equal(errorEnvelope(onlyApproval).error.code, 'input');
  assertStackless(onlyApproval);
  const emptyLedger = runCli(fx.base, baseArgs(['--budget-ledger=', '--budget-approval-ref=APR-1']));
  assert.equal(emptyLedger.status, 2, `${emptyLedger.stdout}\n${emptyLedger.stderr}`);
  assert.equal(errorEnvelope(emptyLedger).error.code, 'input');
  assertStackless(emptyLedger);
  const emptyApproval = runCli(fx.base, baseArgs([`--budget-ledger=${ledger}`, '--budget-approval-ref=']));
  assert.equal(emptyApproval.status, 2, `${emptyApproval.stdout}\n${emptyApproval.stderr}`);
  assert.equal(errorEnvelope(emptyApproval).error.code, 'input');
  assertStackless(emptyApproval);
  const missing = runCli(fx.base, baseArgs([`--budget-ledger=${join(fx.base, 'no-such.jsonl')}`, '--budget-approval-ref=APR-1']));
  assert.equal(missing.status, 2, `${missing.stdout}\n${missing.stderr}`);
  assert.equal(errorEnvelope(missing).error.code, 'input');
  assert.match(errorEnvelope(missing).error.message, /LEDGER_NOT_FOUND/);
  assertStackless(missing);
  const mismatch = runCli(fx.base, baseArgs([`--budget-ledger=${ledger}`, '--budget-approval-ref=APR-2']));
  assert.equal(mismatch.status, 2, `${mismatch.stdout}\n${mismatch.stderr}`);
  assert.equal(errorEnvelope(mismatch).error.code, 'input');
  assert.match(errorEnvelope(mismatch).error.message, /APPROVAL_REF_MISMATCH/);
  assertStackless(mismatch);
  const corruptLedger = join(fx.base, 'corrupt.jsonl');
  writeFileSync(corruptLedger, 'not-json\n', 'utf8');
  const corrupt = runCli(fx.base, baseArgs([`--budget-ledger=${corruptLedger}`, '--budget-approval-ref=APR-1']));
  assert.equal(corrupt.status, 2, `${corrupt.stdout}\n${corrupt.stderr}`);
  assert.equal(errorEnvelope(corrupt).error.code, 'input');
  assert.match(errorEnvelope(corrupt).error.message, /replay/i);
  assertStackless(corrupt);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(ledgerEvents(ledger).length, 1);
  assert.equal(readFileSync(corruptLedger, 'utf8'), 'not-json\n');
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(fx.clone).agentRuns), false);
});

test('C1: a dirty evidence workspace with a valid budget is rejected before reserve, claim or spawn', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  writeFileSync(join(fx.clone, 'untracked.txt'), 'dirt\n');
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'lab1', ledger));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /not clean/);
  assertStackless(run);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(ledgerEvents(ledger).length, 1);
  assert.equal(ledgerState(ledger).active, null);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(fx.clone).agentRuns), false);
});

test('C1: a linked worktree sharing the task common-dir with a valid budget is rejected before reserve', () => {
  const fx = makeFixture();
  const worktree = join(fx.base, 'linked-worktree');
  git(fx.origin, ['worktree', 'add', '-q', '--detach', worktree, fx.baseline]);
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const run = runCli(fx.base, combinedArgs(taskPath, models, worktree, root, 'lab1', ledger));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /common dir|independent/i);
  assertStackless(run);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(ledgerEvents(ledger).length, 1);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(worktree).agentRuns), false);
});

test('C1: a clone HEAD different from delivery.base with a valid budget is rejected before reserve', () => {
  const fx = makeFixture();
  const first = fx.baseline;
  const second = addOriginCommit(fx, 'CHANGE.md', 'second\n');
  git(fx.clone, ['fetch', '-q', 'origin']);
  git(fx.clone, ['reset', '-q', '--hard', second]);
  assert.equal(revParse(fx.clone, 'HEAD'), second);
  const taskPath = writeTask(fx.base, fx.origin, { delivery: { requireCommit: false, checkReturn: false, base: first } });
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'lab1', ledger));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /does not equal/);
  assertStackless(run);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(ledgerEvents(ledger).length, 1);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(fx.clone).agentRuns), false);
});

test('C1: an occupied evidence label with a valid budget is rejected before reserve and leaves old claim bytes', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const pack = join(root, 'taken');
  mkdirSync(pack, { recursive: true });
  const oldClaim = '{"old":true}\n';
  writeFileSync(join(pack, 'claim.json'), oldClaim, 'utf8');
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'taken', ledger));
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /already occupied/);
  assertStackless(run);
  assert.equal(readFileSync(join(pack, 'claim.json'), 'utf8'), oldClaim);
  assert.equal(existsSync(join(pack, 'manifest.json')), false);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(ledgerEvents(ledger).length, 1);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(fx.clone).agentRuns), false);
});

test('C1: --dry-run and --managed still reject the combined evidence+budget options before side effects', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ spec: { pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const dryRun = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'lab1', ledger, ['--dry-run']));
  assert.equal(dryRun.status, 2, `${dryRun.stdout}\n${dryRun.stderr}`);
  assert.equal(errorEnvelope(dryRun).error.code, 'input');
  assertStackless(dryRun);
  assert.match(errorEnvelope(dryRun).error.message, /dry-run/);
  const jobLedger = join(fx.base, 'job-ledger');
  const managed = runCli(fx.base, [
    'run', `--task=${taskPath}`, `--dir=${fx.clone}`,
    `--run-evidence-root=${root}`, '--run-evidence-label=lab1',
    `--budget-ledger=${ledger}`, '--budget-approval-ref=APR-1',
    '--managed', `--ledger-root=${jobLedger}`, '--json',
  ]);
  assert.equal(managed.status, 2, `${managed.stdout}\n${managed.stderr}`);
  assert.equal(errorEnvelope(managed).ok, false);
  assertStackless(managed);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(ledgerEvents(ledger).length, 1);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(jobLedger), false);
  assert.equal(existsSync(marker), false);
});

test('C1/C5: help documents the allowed combination, attempt 1 only and reserve->begin->settle->seal boundary', () => {
  const run = spawnSync(process.execPath, [CLI, 'help'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /--budget-ledger=<file>/);
  assert.match(run.stdout, /--run-evidence-root=<dir>/);
  assert.match(run.stdout, /mutually exclusive with --dry-run and --managed; allowed together with the explicit budget pair on foreground runs/);
  assert.match(run.stdout, /attempt 1 only; reserve -> begin -> executor -> settle -> seal/);
  const src = readFileSync(join(ROOT, 'src/cli.ts'), 'utf8');
  assert.match(src, /mutually exclusive with --dry-run and --managed; on the foreground run it may be combined/);
  assert.match(src, /budget never turns an evidence unknown into success/);
});
// ---------------------------------------------------------------------------
// C2/C3: combined attempt order and dual summaries
// ---------------------------------------------------------------------------

test('C2/C3: combined attempt runs reserve -> begin -> queue/start -> spawn -> settle -> seal with both summaries', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const label = 'ordered';
  const pack = join(root, label);
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const paths = runnerLedgerPaths(fx.clone);
  const observer = join(fx.base, 'observer.json');
  const second = join(fx.base, 'second-ran.marker');
  const observerScript = [
    `const ledgerPath = ${JSON.stringify(ledger)};`,
    `const agentPath = ${JSON.stringify(paths.agentRuns)};`,
    `const claimPath = ${JSON.stringify(join(pack, 'claim.json'))};`,
    `const observerPath = ${JSON.stringify(observer)};`,
    `const NL = String.fromCharCode(10);`,
    `const events = fs.readFileSync(ledgerPath, 'utf8').trim().split(NL).map((line) => JSON.parse(line));`,
    `const reserves = events.filter((event) => event.type === 'reserve').length;`,
    `const settles = events.filter((event) => event.type === 'settle').length;`,
    `const agentText = fs.existsSync(agentPath) ? fs.readFileSync(agentPath, 'utf8').trim() : '';`,
    `const agentLines = agentText === '' ? 0 : agentText.split(NL).filter(Boolean).length;`,
    `const phase = agentLines > 0 ? JSON.parse(agentText.split(NL)[agentLines - 1]).phase : null;`,
    `const claimExists = fs.existsSync(claimPath);`,
    `const ledgerMtime = fs.statSync(ledgerPath).mtimeMs;`,
    `const claimMtime = claimExists ? fs.statSync(claimPath).mtimeMs : null;`,
    `const last = events[events.length - 1];`,
    `fs.writeFileSync(observerPath, JSON.stringify({ active: reserves - settles, agentLines, phase, lastType: last && last.type, claimExists, reserveBeforeClaim: claimExists && ledgerMtime <= claimMtime }));`,
  ].join(' ');
  const models = writeModels(fx.base, [
    { withReceipt: true, spec: { writeReceipt: true, exitCode: 0, pre: observerScript } },
    { spec: { exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(second)}, '2');` } },
  ]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, label, ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false, 'ordinary evidence stays unknown even with budget');
  assert.equal(payload.delivered, true);
  assert.equal(payload.attempts.length, 1);
  assert.equal(payload.attempts[0].failure, 'none');
  assert.deepEqual(readJson(observer), { active: 1, agentLines: 1, phase: 'started', lastType: 'reserve', claimExists: true, reserveBeforeClaim: true });
  assert.equal(existsSync(second), false, 'evidence mode never spawns a fallback candidate');
  // Both original summaries are present with their unchanged shapes.
  assert.equal(payload.budget.authority, 'local-only');
  assert.equal(payload.budget.approvalRef, 'APR-1');
  assert.equal(payload.budget.unit, 'tokens');
  assert.equal(payload.budget.ledger, ledger);
  assert.equal(payload.budget.attempts.length, 1);
  assert.equal(payload.budget.attempts[0].attempt, 1);
  assert.equal(payload.budget.attempts[0].requestId, `pf-budget:${payload.runId}:attempt:1`);
  assert.equal(payload.budget.attempts[0].reserved, 50);
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'usage-missing');
  assert.equal(payload.budget.attempts[0].exceeded, false);
  assert.equal(payload.budget.attempts[0].error, undefined);
  assert.equal(payload.runEvidence.ok, false);
  assert.equal(payload.runEvidence.label, label);
  assert.equal(payload.runEvidence.pack, realpathSync(pack));
  assert.equal(payload.runEvidence.baseline, fx.baseline);
  assert.equal(payload.runEvidence.sessionId, payload.runId);
  assert.equal(payload.runEvidence.classification, 'unknown');
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.match(payload.runEvidence.manifestSha256, /^[0-9a-f]{64}$/);
  assert.ok(payload.runEvidence.reasons.some((reason: string) => reason.startsWith('missing-role:final:')));
  assert.ok(payload.runEvidence.reasons.some((reason: string) => reason.startsWith('missing-role:session-trace:')));
  // Ledger ended with exactly one reserve and one settle for the same requestId, active cleared.
  const events = ledgerEvents(ledger);
  assert.equal(events.length, 3, 'init + reserve + settle');
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  assert.equal(state.remaining, 50);
  assert.equal(state.settlements.length, 1);
  assert.equal(state.settlements[0]?.requestId, payload.budget.attempts[0].requestId);
  assert.equal(state.settlements[0]?.charged, 50);
  assert.equal(state.settlements[0]?.usage, null);
  assert.equal(state.settlements[0]?.reason, 'usage-missing');
  // Claim before queue, settle before seal, manifest exists and roles stay honest.
  const claim = readJson(join(pack, 'claim.json'));
  assert.equal(claim.workspace, realpathSync(fx.clone));
  assert.equal(claim.baseline, fx.baseline);
  assert.equal(claim.sessionId, payload.runId);
  const manifestPath = join(pack, 'manifest.json');
  assert.equal(existsSync(manifestPath), true);
  assert.ok(statSync(manifestPath).mtimeMs >= statSync(ledger).mtimeMs, 'seal happens after settle');
  const manifest = readJson(manifestPath);
  assert.equal(manifest.exitCode, 0);
  assert.equal(manifest.workspace, realpathSync(fx.clone));
  assert.equal(manifest.manifestSha256, payload.runEvidence.manifestSha256);
  const roles = new Map((manifest.roles as Array<Record<string, any>>).map((entry) => [entry.role as string, entry]));
  for (const role of ['budget-before', 'budget-after']) {
    assert.equal(roles.get(role)?.status, 'missing', 'no fabricated ' + role + ' role');
    const reason = String(roles.get(role)?.reason ?? '');
    assert.ok(reason.length > 0);
    assert.doesNotMatch(reason, /exclusive with run evidence/i, 'missing reason no longer claims mutual exclusion');
  }
  const capture = readJson(join(pack, 'raw', 'capture.json'));
  assert.equal(capture.completion, null);
  assert.equal(capture.outputComplete, null);
  assert.equal(capture.usage, null);
  for (const role of ['budget-before', 'budget-after']) {
    assert.ok(typeof capture.missingRoles[role] === 'string' && capture.missingRoles[role].length > 0);
    assert.doesNotMatch(capture.missingRoles[role], /exclusive with run evidence/i);
  }
});

test('C2: insufficient reserve rejects without begin, evidence root, claim, spawn or runEvidence', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 60 });
  assert.equal(runBudgetReserve(ledger, 'prior-request').exitCode, 0);
  assert.equal(runBudgetSettle({ ledger, requestId: 'prior-request', usage: '60', complete: true }).exitCode, 0);
  const before = readFileSync(ledger, 'utf8');
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ withReceipt: true, spec: { writeReceipt: true, exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'insufficient', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 0);
  assert.equal(payload.budget.error.code, 'INSUFFICIENT_REMAINING');
  assert.equal(payload.budget.attempts.length, 1);
  assert.equal(payload.budget.attempts[0].error.code, 'INSUFFICIENT_REMAINING');
  assert.equal(payload.budget.attempts[0].requestId, `pf-budget:${payload.runId}:attempt:1`);
  assert.equal(payload.budget.attempts[0].charged, null);
  assert.equal(Object.hasOwn(payload, 'runEvidence'), false, 'no evidence summary when reserve rejects');
  assert.equal(readFileSync(ledger, 'utf8'), before, 'rejected reserve appends no event');
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(fx.clone).agentRuns), false);
});

test('C2: a pre-existing active reservation rejects without begin, evidence directory or spawn', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger);
  assert.equal(runBudgetReserve(ledger, 'another-process-active').exitCode, 0);
  const before = readFileSync(ledger, 'utf8');
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ withReceipt: true, spec: { writeReceipt: true, exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'active', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 0);
  assert.equal(payload.budget.error.code, 'ACTIVE_REQUEST_EXISTS');
  assert.equal(payload.budget.attempts[0].error.code, 'ACTIVE_REQUEST_EXISTS');
  assert.equal(Object.hasOwn(payload, 'runEvidence'), false);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(existsSync(root), false);
  assert.equal(existsSync(marker), false);
  assert.equal(existsSync(runnerLedgerPaths(fx.clone).agentRuns), false);
  assert.equal(ledgerState(ledger).active?.requestId, 'another-process-active');
});

// ---------------------------------------------------------------------------
// C3/C4: failure invariants, settle-before-seal and no active residue
// ---------------------------------------------------------------------------

test('C4: begin failing after reserve settles the same request worst-case, exits 2 and never spawns', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  mkdirSync(root, { recursive: true });
  chmodSync(root, 0o555);
  const marker = join(fx.base, 'spawned.marker');
  const models = writeModels(fx.base, [{ withReceipt: true, spec: { writeReceipt: true, exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(marker)}, 'x');` } }]);
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const paths = runnerLedgerPaths(fx.clone);
  try {
    const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'begin-fails', ledger));
    assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
    const envelope = errorEnvelope(run);
    assert.equal(envelope.ok, false);
    assert.equal(envelope.error.code, 'input');
    assert.match(envelope.error.message, /cannot create label directory|EACCES/i);
    assertStackless(run);
    assert.equal(existsSync(marker), false, 'begin failure happens before spawn');
    assert.equal(existsSync(join(root, 'begin-fails')), false);
    assert.equal(existsSync(paths.agentRuns), false, 'no attempt ledger row after begin failure');
    assert.equal(existsSync(paths.quota), false);
    const state = ledgerState(ledger);
    assert.equal(state.active, null);
    assert.equal(state.spent, 50);
    assert.equal(state.settlements.length, 1);
    const events = ledgerEvents(ledger);
    assert.equal(events.length, 3, 'init + reserve + worst-case settle');
    const reserve = events.find((event) => event.type === 'reserve');
    const settle = events.find((event) => event.type === 'settle');
    assert.ok(reserve && reserve.type === 'reserve');
    assert.ok(settle && settle.type === 'settle');
    assert.equal(settle.requestId, reserve.requestId);
    assert.match(reserve.requestId, /^pf-budget:[0-9a-f-]+:attempt:1$/);
    assert.equal(settle.charged, 50);
    assert.equal(settle.incomplete, true);
    assert.equal(settle.usage, null);
  } finally {
    chmodSync(root, 0o755);
  }
});

test('C3/C4: timeout settles incomplete at the per-request cap and still seals exactly once', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(fx.base, [{ timeoutMs: 150, spec: { sleepMs: 3000, exitCode: 0 } }]);
  const started = Date.now();
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'timeout', ledger));
  assert.ok(Date.now() - started < 2800, 'the timeout ended the fake early');
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 1);
  assert.match(payload.attempts[0].signal, /timed out/);
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'incomplete');
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  assert.equal(state.settlements[0]?.incomplete, true);
  assert.equal(state.settlements[0]?.complete, false);
  assert.equal(state.settlements[0]?.usage, null);
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  assert.equal(readJson(join(pack, 'raw', 'capture.json')).timedOut, true);
});

test('C3/C4: spawn error settles incomplete at the cap and still seals with exitCode null', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const missing = join(fx.base, 'no-such-executor');
  const models = writeModels(fx.base, [{ command: [missing, 'arg'] }]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'spawn-error', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.attempts.length, 1);
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'incomplete');
  assert.equal(ledgerState(ledger).active, null);
  assert.equal(ledgerState(ledger).settlements[0]?.incomplete, true);
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  const capture = readJson(join(pack, 'raw', 'capture.json'));
  assert.equal(capture.exitCode, null);
  assert.ok(typeof capture.spawnError === 'string' && capture.spawnError.length > 0);
});

test('C3/C4: quota failure settles at the cap, seals once and never tries the second candidate', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const second = join(fx.base, 'second-ran.marker');
  const models = writeModels(fx.base, [
    { spec: { stderr: 'rate limit 429 exceeded', exitCode: 1 } },
    { withReceipt: true, spec: { writeReceipt: true, exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(second)}, '2');` } },
  ]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'quota', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.attempts.length, 1);
  assert.equal(payload.attempts[0].failure, 'quota');
  assert.equal(existsSync(second), false);
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'usage-missing');
  assert.equal(ledgerState(ledger).active, null);
  assert.equal(ledgerState(ledger).settlements.length, 1);
  assert.equal(existsSync(join(payload.runEvidence.pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
});

test('C3/C4: auth failure settles at the cap, seals once and never tries the second candidate', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const second = join(fx.base, 'second-ran.marker');
  const models = writeModels(fx.base, [
    { spec: { stderr: 'authentication failed: invalid api key', exitCode: 1 } },
    { withReceipt: true, spec: { writeReceipt: true, exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(second)}, '2');` } },
  ]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'auth-fail', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.attempts.length, 1);
  assert.equal(payload.attempts[0].failure, 'auth');
  assert.equal(existsSync(second), false);
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(ledgerState(ledger).active, null);
  assert.equal(ledgerState(ledger).settlements.length, 1);
  assert.equal(existsSync(join(payload.runEvidence.pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
});

test('C3/C4: receipt validation failure still settles once at the cap and seals the observed attempt', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(fx.base, [{ spec: { exitCode: 0 } }]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'receipt-invalid', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.delivered, false);
  assert.equal(payload.deliveryFailure, 'missing_receipt');
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'usage-missing');
  assert.equal(ledgerState(ledger).active, null);
  assert.equal(ledgerState(ledger).settlements[0]?.complete, true);
  assert.equal(ledgerState(ledger).settlements.length, 1);
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  assert.equal(readJson(join(pack, 'raw', 'capture.json')).exitCode, 0);
});

test('C3/C4: a local synchronous spawn exception settles incomplete and still seals once with honest nulls', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(fx.base, [{ command: [`${process.execPath}\u0000`, '-e', '0'] }]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'local-throw', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'incomplete');
  assert.equal(ledgerState(ledger).active, null);
  assert.equal(ledgerState(ledger).settlements[0]?.incomplete, true);
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  const capture = readJson(join(pack, 'raw', 'capture.json'));
  assert.equal(capture.exitCode, null);
  assert.ok(typeof capture.localError === 'string' && capture.localError.length > 0);
});

test('C3/C4: a settle error after reserve still seals once, keeps budget.error and preserves corrupt ledger bytes', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const corrupt = `const fs = require('node:fs'); fs.appendFileSync(${JSON.stringify(ledger)}, 'garbage'+String.fromCharCode(10)); process.stderr.write('429 Too Many Requests'+String.fromCharCode(10)); process.exit(1);`;
  const models = writeModels(fx.base, [{ script: corrupt }]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'settle-error', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 1);
  assert.ok(payload.budget.error);
  assert.match(payload.budget.error.code, /^LEDGER_/);
  assert.equal(payload.budget.attempts[0].error.code, payload.budget.error.code);
  assert.equal(payload.budget.attempts[0].charged, null);
  const text = readFileSync(ledger, 'utf8');
  assert.equal(text.endsWith('garbage\n'), true, 'the runner never truncates or repairs the corrupt tail');
  assert.equal(text.split('\n').filter(Boolean).length, 3, 'no settle event could be appended after corruption');
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true, 'the single seal still happens after a settle error');
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
});

test('C3/C4: an exceeded settlement still seals once and charges the reported tokens', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const marker = join(fx.base, 'invocations.log');
  const models = writeCodexModels(fx.base, 'T-RUN-EVIDENCE', { total: 80, exitCode: 1, stderr: '429 Too Many Requests\n', models: 2, marker });
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'exceeded', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 1);
  assert.equal(readFileSync(marker, 'utf8').trim().split('\n').length, 1);
  assert.equal(payload.budget.attempts[0].charged, 80);
  assert.equal(payload.budget.attempts[0].reason, 'complete-usage');
  assert.equal(payload.budget.attempts[0].exceeded, true);
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 80);
  assert.equal(state.exceeded, true);
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'manifest.json')), true, 'seal is not skipped when settle exceeded');
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
});

test('C3/C4: a seal failure leaves the budget settled with no active residue and is never retried', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const label = 'seal-fails';
  const pack = join(root, label);
  const extra = join(pack, 'extra.txt');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const pre = `fs.writeFileSync(${JSON.stringify(extra)}, 'extra');`;
  const models = writeModels(fx.base, [{ script: fakeScript({ stdout: 'done\n', exitCode: 0, pre }) }]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, label, ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.runEvidence.ok, false);
  assert.equal(payload.runEvidence.verification.status, 'failed');
  assert.equal(payload.runEvidence.error.code, 'PACK_NOT_CLEAN');
  assert.ok(payload.runEvidence.reasons.some((reason: string) => reason.startsWith('seal-failed:PACK_NOT_CLEAN:')));
  assert.equal(readFileSync(extra, 'utf8'), 'extra');
  assert.equal(existsSync(join(pack, 'manifest.json')), false);
  assert.equal(readFileSync(join(pack, 'claim.json')).length > 0, true);
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'usage-missing');
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  assert.equal(state.settlements.length, 1);
  assert.equal(ledgerEvents(ledger).length, 3);
});

// ---------------------------------------------------------------------------
// C3/C5: usage mapping, sibling coexistence, JSON/human output and compat
// ---------------------------------------------------------------------------

test('C3: a known integer tokens total settles complete-usage at the actual total and still seals', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeCodexModels(fx.base, 'T-RUN-EVIDENCE', { total: 7 });
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'tokens', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false, 'evidence remains unknown; budget never upgrades ok');
  assert.equal(payload.budget.attempts[0].charged, 7);
  assert.equal(payload.budget.attempts[0].reason, 'complete-usage');
  assert.equal(payload.budget.attempts[0].exceeded, false);
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 7);
  assert.equal(state.settlements[0]?.usage, 7);
  assert.equal(state.settlements[0]?.complete, true);
  assert.equal(state.settlements[0]?.incomplete, false);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  assert.equal(existsSync(join(payload.runEvidence.pack, 'manifest.json')), true);
});

test('C3: a non-tokens ledger ignores captured token totals, charges the cap and still seals', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { unit: 'requests', totalCap: 100, perRequestCap: 50 });
  const models = writeCodexModels(fx.base, 'T-RUN-EVIDENCE', { total: 7 });
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'non-tokens', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.budget.unit, 'requests');
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'usage-missing');
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.settlements[0]?.usage, null);
  assert.equal(state.settlements[0]?.charged, 50);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
});

test('C3: partially known usage without tokens.total falls back to the per-request cap and still seals', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeCodexModels(fx.base, 'T-RUN-EVIDENCE', { total: null });
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, 'partial-usage', ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.budget.attempts[0].reason, 'usage-missing');
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.settlements[0]?.usage, null);
  assert.equal(state.settlements[0]?.charged, 50);
  assert.equal(payload.runEvidence.verification.status, 'verified');
});

test('C4: the budget ledger and evidence root can coexist as siblings under the same ordinary parent', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const parent = join(fx.base, 'artifacts');
  mkdirSync(parent, { recursive: true });
  const root = join(parent, 'evidence-root');
  const label = 'sibling';
  const ledger = join(parent, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(fx.base, [{ withReceipt: true, spec: { writeReceipt: true, exitCode: 0 } }]);
  const run = runCli(fx.base, combinedArgs(taskPath, models, fx.clone, root, label, ledger));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  const pack = payload.runEvidence.pack;
  assert.equal(pack, join(realpathSync(parent), 'evidence-root', label));
  assert.equal(dirname(pack), join(realpathSync(parent), 'evidence-root'));
  assert.equal(dirname(ledger), parent);
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
  assert.equal(existsSync(join(pack, 'budget.jsonl')), false, 'the budget ledger is never placed inside the sealed pack');
  assert.equal(existsSync(ledger), true);
  assert.equal(payload.budget.attempts[0].charged, 50);
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  const manifest = readJson(join(pack, 'manifest.json'));
  const roles = new Map((manifest.roles as Array<Record<string, any>>).map((entry) => [entry.role as string, entry]));
  assert.equal(roles.get('budget-before')?.status, 'missing');
  assert.equal(roles.get('budget-after')?.status, 'missing');
});

test('C3/C5: JSON and human output both carry the original budget and runEvidence summaries', () => {
  const fxJson = makeFixture();
  const taskJson = writeTask(fxJson.base, fxJson.origin);
  const rootJson = join(fxJson.base, 'evidence-root');
  const ledgerJson = join(fxJson.base, 'budget.jsonl');
  initLedger(ledgerJson);
  const modelsJson = writeModels(fxJson.base, [{ withReceipt: true, spec: { writeReceipt: true, exitCode: 0 } }]);
  const jsonRun = runCli(fxJson.base, combinedArgs(taskJson, modelsJson, fxJson.clone, rootJson, 'json-mode', ledgerJson));
  assert.equal(jsonRun.status, 1, `${jsonRun.stdout}\n${jsonRun.stderr}`);
  const payload = JSON.parse(jsonRun.stdout) as Record<string, any>;
  assert.equal(payload.schemaVersion, 1);
  assert.equal(typeof payload.budget, 'object');
  assert.equal(typeof payload.runEvidence, 'object');
  assert.equal(payload.budget.attempts[0].charged, 50);
  assert.equal(payload.runEvidence.classification, 'unknown');
  const fxHuman = makeFixture();
  const taskHuman = writeTask(fxHuman.base, fxHuman.origin);
  const rootHuman = join(fxHuman.base, 'evidence-root');
  const ledgerHuman = join(fxHuman.base, 'budget.jsonl');
  initLedger(ledgerHuman);
  const modelsHuman = writeModels(fxHuman.base, [{ withReceipt: true, spec: { writeReceipt: true, exitCode: 0 } }]);
  const humanArgs = combinedArgs(taskHuman, modelsHuman, fxHuman.clone, rootHuman, 'human-mode', ledgerHuman).filter((arg) => arg !== '--json');
  const humanRun = runCli(fxHuman.base, humanArgs);
  assert.equal(humanRun.status, 1, `${humanRun.stdout}\n${humanRun.stderr}`);
  assert.match(humanRun.stdout, /Budget \(local-only, not provider billing\): authority=local-only approvalRef=APR-1 unit=tokens/);
  assert.match(humanRun.stdout, /budget attempt 1: requestId=pf-budget:[0-9a-f-]+:attempt:1 charged=50 reason=usage-missing exceeded=false/);
  assert.match(humanRun.stdout, /Run evidence: ok=false classification=unknown verification=verified label=human-mode/);
  assert.match(humanRun.stdout, /pack=.*manifestSha256=[0-9a-f]{64}/);
});

test('C5: legacy run without budget/evidence flags still falls back and exposes neither summary', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const ran = join(fx.base, 'second-ran.marker');
  const models = writeModels(fx.base, [
    { spec: { stderr: 'rate limit 429 exceeded', exitCode: 1 } },
    { withReceipt: true, spec: { writeReceipt: true, exitCode: 0, pre: `fs.writeFileSync(${JSON.stringify(ran)}, '2');` } },
  ]);
  const run = runCli(fx.base, ['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${fx.clone}`, '--json']);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, true);
  assert.equal(payload.attempts.length, 2, 'legacy fallback still tries the next candidate');
  assert.equal(Object.hasOwn(payload, 'budget'), false);
  assert.equal(Object.hasOwn(payload, 'runEvidence'), false);
  assert.equal(existsSync(ran), true);
});

test('C5: B1-only budget run keeps its legacy success shape and exposes no runEvidence', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const ledger = join(fx.base, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeCodexModels(fx.base, 'T-RUN-EVIDENCE', { total: 7 });
  const run = runCli(fx.base, budgetArgs(taskPath, models, fx.clone, ledger));
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, true);
  assert.equal(payload.delivered, true);
  assert.equal(payload.budget.attempts[0].charged, 7);
  assert.equal(payload.budget.attempts[0].reason, 'complete-usage');
  assert.equal(Object.hasOwn(payload, 'runEvidence'), false);
  assert.equal(existsSync(join(fx.base, 'evidence-root')), false);
  assert.equal(ledgerState(ledger).active, null);
});

test('C5: B2-only evidence run keeps begin -> one attempt -> seal unknown and exposes no budget', () => {
  const fx = makeFixture();
  const taskPath = writeTask(fx.base, fx.origin);
  const root = join(fx.base, 'evidence-root');
  const models = writeModels(fx.base, [{ withReceipt: true, spec: { writeReceipt: true, exitCode: 0 } }]);
  const run = runCli(fx.base, evidenceArgs(taskPath, models, fx.clone, root, 'only-evidence'));
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, any>;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 1);
  assert.equal(Object.hasOwn(payload, 'budget'), false);
  assert.equal(payload.runEvidence.verification.status, 'verified');
  assert.equal(payload.runEvidence.classification, 'unknown');
  const pack = payload.runEvidence.pack;
  assert.equal(existsSync(join(pack, 'claim.json')), true);
  assert.equal(existsSync(join(pack, 'manifest.json')), true);
});
