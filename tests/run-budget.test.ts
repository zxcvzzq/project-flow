import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { replayLedger, runBudgetInit, runBudgetReserve, runBudgetSettle, runBudgetStatus } from '../src/core/budget-gate.ts';
import type { BudgetState } from '../src/core/budget-gate.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';
import { runTask } from '../src/commands/run.ts';
import type { RunResult } from '../src/commands/run.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FLOW_HOME = mkdtempSync(join(tmpdir(), 'flow-run-budget-home-'));
process.env.FLOW_HOME = FLOW_HOME;

interface CliRun { status: number | null; stdout: string; stderr: string }
interface CliErrorEnvelope { ok: boolean; error: { code: string; message: string; hint?: string; path?: string } }

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-run-budget-'));
}

function cli(args: string[], cwd: string): CliRun {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function writeTask(dir: string, id: string, options: { estimate?: boolean } = {}): string {
  const path = join(dir, 'task.json');
  writeFileSync(path, `${JSON.stringify({
    id,
    title: `Task ${id}`,
    role: 'builder',
    objective: 'Verify the foreground run budget gate wiring.',
    criteria: [{ id: 'A1', statement: 'A1 produces a verified receipt.' }],
    reviewer: 'lead',
    allowed_paths: ['tests/**', 'docs/engineering/tasks/**'],
    forbidden_paths: [],
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No documentation changes are required.' },
    delivery: { requireCommit: false, checkReturn: false },
    ...(options.estimate === true ? { estimate: { minutes: 1, extensionMinutes: 1, confidence: 'low', basis: 'test', source: 'package', primary: 'cmd-primary', fallback: ['cmd-fallback'], calls: 1, tokens: null } } : {}),
  }, null, 2)}\n`, 'utf8');
  return path;
}

function validReceipt(taskId: string): string {
  return [
    '---',
    `title: ${taskId}`,
    'doc_type: delivery_receipt',
    'status: DONE',
    'owner: builder',
    'last_verified: 2026-12-03',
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
    '- `tests/run-budget.test.ts`',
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
    '- question: Is this ready?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Review can proceed',
    '',
  ].join('\n');
}

function receiptScript(taskId: string): string {
  return [
    "const fs=require('node:fs');",
    "const path=require('node:path');",
    'const target=process.argv[process.argv.length-1];',
    'fs.mkdirSync(path.dirname(target),{recursive:true});',
    `fs.writeFileSync(target,${JSON.stringify(validReceipt(taskId))});`,
  ].join('');
}

interface Bead {
  script?: string;
  stdout?: string;
  stderr?: string;
  code?: number;
  timeoutMs?: number;
  receipt?: boolean;
  command?: string[];
}

function writeModels(dir: string, options: { beads: Bead[]; maxAttempts?: number }): string {
  const executors: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  options.beads.forEach((bead, index) => {
    const id = `bead${index}`;
    const script = bead.script ?? `process.stdout.write(${JSON.stringify(bead.stdout ?? '')});process.stderr.write(${JSON.stringify(bead.stderr ?? '')});process.exit(${bead.code ?? 0});`;
    const command = bead.command ?? [process.execPath, '-e', script, ...(bead.receipt === true ? ['--', '-o', '{receipt}'] : [])];
    executors[`fake${index}`] = {
      command,
      ...(bead.timeoutMs !== undefined ? { timeoutMs: bead.timeoutMs } : {}),
    };
    models[id] = { executor: `fake${index}`, model: `model-${index}` };
    prefer.push(id);
  });
  const path = join(dir, 'models.json');
  writeFileSync(path, `${JSON.stringify({
    schemaVersion: 1,
    executors,
    models,
    profiles: { probe: { prefer } },
    retry: { maxAttempts: options.maxAttempts ?? 3 },
  }, null, 2)}\n`, 'utf8');
  return path;
}

function initLedger(ledger: string, options: Partial<{ approvalRef: string; unit: string; totalCap: number; perRequestCap: number }> = {}) {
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

function runCliBudget(dir: string, taskPath: string, modelsPath: string, ledger: string, extra: string[] = [], approvalRef = 'APR-1'): CliRun {
  return cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${modelsPath}`, `--dir=${dir}`,
    `--budget-ledger=${ledger}`, `--budget-approval-ref=${approvalRef}`, '--json', ...extra,
  ], dir);
}

function errorEnvelope(run: CliRun): CliErrorEnvelope {
  return JSON.parse(run.stdout) as CliErrorEnvelope;
}

function assertStackless(run: CliRun): void {
  assert.doesNotMatch(run.stderr, /^\s+at /m, 'no stack trace on stderr');
}

interface CodexOptions {
  total?: number | null;
  partial?: boolean;
  exitCode?: number;
  stderr?: string;
  models?: number;
  marker?: string;
}

function writeCodexModels(dir: string, taskId: string, options: CodexOptions = {}): string {
  const bin = join(dir, 'bin');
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
  const configPath = join(dir, 'models.json');
  writeFileSync(configPath, `${JSON.stringify({
    schemaVersion: 1,
    executors: { fakeCodex: { agent: 'codex', command: [wrapperPath, 'exec', '--json', '--receipt', '{receipt}'] } },
    models,
    profiles: { probe: { prefer } },
    retry: { maxAttempts: count },
  }, null, 2)}\n`, 'utf8');
  return configPath;
}

function ledgerEvents(ledger: string) {
  const replay = replayLedger(readFileSync(ledger, 'utf8'));
  assert.equal(replay.ok, true);
  return replay.events;
}

// ---------------------------------------------------------------------------
// C1: options and compatibility boundaries
// ---------------------------------------------------------------------------

test('C1: --budget-ledger without --budget-approval-ref exits 2 as input error without side effects', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-ONE-LEDGER';
  const taskPath = writeTask(dir, id);
  const sentinel = join(dir, 'spawned');
  const models = writeModels(dir, { beads: [{ receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` }] });
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const run = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, `--budget-ledger=${ledger}`, '--json'], dir);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /BUDGET_OPTIONS_INCOMPLETE/);
  assertStackless(run);
  assert.equal(existsSync(sentinel), false);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  const paths = runnerLedgerPaths(dir);
  assert.equal(existsSync(paths.agentRuns), false);
  assert.equal(existsSync(paths.quota), false);
});

test('C1: --budget-approval-ref without --budget-ledger exits 2 as input error without side effects', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-ONE-APPROVAL';
  const taskPath = writeTask(dir, id);
  const sentinel = join(dir, 'spawned');
  const models = writeModels(dir, { beads: [{ receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` }] });
  const run = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--budget-approval-ref=APR-1', '--json'], dir);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /BUDGET_OPTIONS_INCOMPLETE/);
  assertStackless(run);
  assert.equal(existsSync(sentinel), false);
});

test('C1: empty budget flag values exit 2 without changing the ledger or starting a process', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-EMPTY';
  const taskPath = writeTask(dir, id);
  const sentinel = join(dir, 'spawned');
  const models = writeModels(dir, { beads: [{ receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` }] });
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const emptyLedger = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--budget-ledger=', '--budget-approval-ref=APR-1', '--json'], dir);
  assert.equal(emptyLedger.status, 2, `${emptyLedger.stdout}\n${emptyLedger.stderr}`);
  assert.equal(errorEnvelope(emptyLedger).error.code, 'input');
  assert.match(errorEnvelope(emptyLedger).error.message, /BUDGET_LEDGER_EMPTY/);
  assertStackless(emptyLedger);
  const emptyApproval = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, `--budget-ledger=${ledger}`, '--budget-approval-ref=', '--json'], dir);
  assert.equal(emptyApproval.status, 2, `${emptyApproval.stdout}\n${emptyApproval.stderr}`);
  assert.equal(errorEnvelope(emptyApproval).error.code, 'input');
  assert.match(errorEnvelope(emptyApproval).error.message, /BUDGET_APPROVAL_REF_INVALID/);
  assertStackless(emptyApproval);
  assert.equal(existsSync(sentinel), false);
  assert.equal(readFileSync(ledger, 'utf8'), before);
});

test('C1: a missing or corrupt ledger fails closed with exit 2 and is never initialized or repaired', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-BAD-LEDGER';
  const taskPath = writeTask(dir, id);
  const sentinel = join(dir, 'spawned');
  const models = writeModels(dir, { beads: [{ receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` }] });
  const missing = join(dir, 'missing.jsonl');
  const missingRun = runCliBudget(dir, taskPath, models, missing);
  assert.equal(missingRun.status, 2, `${missingRun.stdout}\n${missingRun.stderr}`);
  assert.equal(errorEnvelope(missingRun).error.code, 'input');
  assert.match(errorEnvelope(missingRun).error.message, /LEDGER_NOT_FOUND/);
  assert.equal(existsSync(missing), false, 'runner must not initialize a ledger');
  assertStackless(missingRun);
  const corrupt = join(dir, 'corrupt.jsonl');
  writeFileSync(corrupt, 'not-json\n', 'utf8');
  const corruptRun = runCliBudget(dir, taskPath, models, corrupt);
  assert.equal(corruptRun.status, 2, `${corruptRun.stdout}\n${corruptRun.stderr}`);
  assert.equal(errorEnvelope(corruptRun).error.code, 'input');
  assert.match(errorEnvelope(corruptRun).error.message, /\[LEDGER_[A-Z_]+\]/);
  assert.equal(readFileSync(corrupt, 'utf8'), 'not-json\n');
  assert.equal(existsSync(sentinel), false);
  assertStackless(corruptRun);
});

test('C1: an approvalRef mismatch exits 2 without changing the ledger or spawning', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-APPROVAL-MISMATCH';
  const taskPath = writeTask(dir, id);
  const sentinel = join(dir, 'spawned');
  const models = writeModels(dir, { beads: [{ receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` }] });
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { approvalRef: 'APPROVED-A' });
  const before = readFileSync(ledger, 'utf8');
  const run = runCliBudget(dir, taskPath, models, ledger, [], 'APPROVED-B');
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /APPROVAL_REF_MISMATCH/);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(existsSync(sentinel), false);
  assertStackless(run);
});

test('C1: --managed now accepts the explicit budget pair, freezes it and reserves nothing while queued', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-MANAGED';
  const taskPath = writeTask(dir, id, { estimate: true });
  execFileSync('git', ['init', '--quiet', '-b', 'main'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'budget-test'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'budget-test@example.invalid'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '--quiet', '-m', 'setup'], { cwd: dir });
  const sentinel = join(dir, 'spawned');
  const models = writeModels(dir, { beads: [{ receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` }] });
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const run = cli(['run', '--managed', `--task=${taskPath}`, `--models=${models}`, `--dir=${dir}`, `--budget-ledger=${ledger}`, '--budget-approval-ref=APR-1', '--json'], dir);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as { ok: boolean; accepted: boolean; state: string; budget?: { authority: string; approvalRef: string; unit: string; ledger: string; attempts: unknown[] } };
  assert.equal(payload.ok, true);
  assert.equal(payload.accepted, true);
  assert.equal(payload.state, 'queued');
  assert.equal(payload.budget?.authority, 'local-only');
  assert.equal(payload.budget?.approvalRef, 'APR-1');
  assert.equal(payload.budget?.unit, 'tokens');
  assert.equal(payload.budget?.ledger, ledger);
  assert.deepEqual(payload.budget?.attempts, [], 'queued acceptance must not reserve before job start');
  assert.equal(existsSync(sentinel), false);
  assert.equal(readFileSync(ledger, 'utf8'), before, 'queued accept reads the ledger but never appends to it');
});

test('C1: legacy --managed without budget flags keeps the old shape and exposes no budget field', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-MANAGED-LEGACY';
  const taskPath = writeTask(dir, id, { estimate: true });
  execFileSync('git', ['init', '--quiet', '-b', 'main'], { cwd: dir });
  execFileSync('git', ['config', 'user.name', 'budget-test'], { cwd: dir });
  execFileSync('git', ['config', 'user.email', 'budget-test@example.invalid'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', ['commit', '--quiet', '-m', 'setup'], { cwd: dir });
  const run = cli(['run', '--managed', `--task=${taskPath}`, `--dir=${dir}`, '--json'], dir);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as Record<string, unknown>;
  assert.equal(payload.ok, true);
  assert.equal(payload.accepted, true);
  assert.equal('budget' in payload, false, 'legacy managed output shape must stay unchanged');
});

test('C1: legacy run without budget flags keeps its output shape and exposes no budget summary', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-LEGACY';
  const taskPath = writeTask(dir, id);
  const models = writeModels(dir, { beads: [{ receipt: true, script: receiptScript(id) }] });
  const run = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, true);
  assert.equal(payload.delivered, true);
  assert.equal('budget' in payload, false);
});

test('C1: dry-run with valid budget options reads only, never locks and never changes ledger bytes', () => {
  const dir = tempDir();
  const id = 'T-BUD-C1-DRYRUN';
  const taskPath = writeTask(dir, id);
  const models = writeModels(dir, { beads: [{ receipt: true, script: receiptScript(id) }] });
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger);
  const before = readFileSync(ledger, 'utf8');
  const lockPath = `${ledger}.lock`;
  mkdirSync(lockPath, { recursive: true });
  const run = runCliBudget(dir, taskPath, models, ledger, ['--dry-run']);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, true);
  assert.equal(payload.budget?.authority, 'local-only');
  assert.equal(payload.budget?.approvalRef, 'APR-1');
  assert.equal(payload.budget?.unit, 'tokens');
  assert.deepEqual(payload.budget?.attempts, []);
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(existsSync(lockPath), true, 'the pre-existing lock path must not be used or removed');
});

test('C1: help lists both budget options', () => {
  const run = cli(['help'], ROOT);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /--budget-ledger=<file>/);
  assert.match(run.stdout, /--budget-approval-ref=<ref>/);
});

// ---------------------------------------------------------------------------
// C2: reserve before side effects and fail closed on rejections
// ---------------------------------------------------------------------------

test('C2: insufficient remaining rejects before queue/start/spawn, writes nothing and tries no fallback', () => {
  const dir = tempDir();
  const id = 'T-BUD-C2-INSUFFICIENT';
  const taskPath = writeTask(dir, id);
  const sentinel = join(dir, 'spawned');
  const models = writeModels(dir, {
    beads: [
      { receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` },
      { receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` },
    ],
  });
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 60 });
  assert.equal(runBudgetReserve(ledger, 'prior-request').exitCode, 0);
  assert.equal(runBudgetSettle({ ledger, requestId: 'prior-request', usage: '60', complete: true }).exitCode, 0);
  const before = readFileSync(ledger, 'utf8');
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 0);
  assert.equal(payload.budget?.error?.code, 'INSUFFICIENT_REMAINING');
  assert.equal(payload.budget?.attempts.length, 1);
  assert.equal(payload.budget?.attempts[0]?.error?.code, 'INSUFFICIENT_REMAINING');
  assert.equal(payload.budget?.attempts[0]?.requestId, `pf-budget:${payload.runId}:attempt:1`);
  assert.equal(payload.budget?.attempts[0]?.charged, null);
  assert.equal(readFileSync(ledger, 'utf8'), before, 'a rejected reserve must not append any event');
  assert.equal(existsSync(sentinel), false);
  const paths = runnerLedgerPaths(dir);
  assert.equal(existsSync(paths.agentRuns), false);
  assert.equal(existsSync(paths.quota), false);
});

test('C2: a pre-existing active reservation rejects ACTIVE_REQUEST_EXISTS and leaves ledger bytes untouched', () => {
  const dir = tempDir();
  const id = 'T-BUD-C2-ACTIVE';
  const taskPath = writeTask(dir, id);
  const sentinel = join(dir, 'spawned');
  const models = writeModels(dir, { beads: [{ receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` }] });
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger);
  assert.equal(runBudgetReserve(ledger, 'another-process-active').exitCode, 0);
  const before = readFileSync(ledger, 'utf8');
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 0);
  assert.equal(payload.budget?.error?.code, 'ACTIVE_REQUEST_EXISTS');
  assert.equal(payload.budget?.attempts[0]?.error?.code, 'ACTIVE_REQUEST_EXISTS');
  assert.equal(readFileSync(ledger, 'utf8'), before);
  assert.equal(existsSync(sentinel), false);
  assert.equal(ledgerState(ledger).active?.requestId, 'another-process-active');
});

test('C2/C3: reserve exists before lifecycle rows and spawn; successful attempt settles once and clears active', () => {
  const dir = tempDir();
  const id = 'T-BUD-C2-ORDER';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const paths = runnerLedgerPaths(dir);
  const observer = join(dir, 'observer.json');
  const observerScript = [
    `const ledgerPath=${JSON.stringify(ledger)};`,
    `const agentPath=${JSON.stringify(paths.agentRuns)};`,
    `const observerPath=${JSON.stringify(observer)};`,
    "const events=fs.readFileSync(ledgerPath,'utf8').trim().split('\\n').map((line)=>JSON.parse(line));",
    "const reserves=events.filter((event)=>event.type==='reserve').length;",
    "const settles=events.filter((event)=>event.type==='settle').length;",
    "const agentText=fs.existsSync(agentPath)?fs.readFileSync(agentPath,'utf8').trim():'';",
    "const agentLines=agentText===''?0:agentText.split('\\n').filter(Boolean).length;",
    "const phase=agentLines>0?JSON.parse(agentText.split('\\n')[agentLines-1]).phase:null;",
    "fs.writeFileSync(observerPath,JSON.stringify({active:reserves-settles,agentLines,phase,lastType:events[events.length-1]?.type}));",
  ].join('');
  const models = writeModels(dir, { beads: [{ receipt: true, script: `${receiptScript(id)}${observerScript}` }] });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, true);
  assert.equal(payload.delivered, true);
  assert.deepEqual(JSON.parse(readFileSync(observer, 'utf8')), { active: 1, agentLines: 1, phase: 'started', lastType: 'reserve' });
  assert.equal(payload.budget?.authority, 'local-only');
  assert.equal(payload.budget?.approvalRef, 'APR-1');
  assert.equal(payload.budget?.unit, 'tokens');
  assert.equal(payload.budget?.attempts.length, 1);
  assert.equal(payload.budget?.attempts[0]?.attempt, 1);
  assert.equal(payload.budget?.attempts[0]?.requestId, `pf-budget:${payload.runId}:attempt:1`);
  assert.equal(payload.budget?.attempts[0]?.reserved, 50);
  assert.equal(payload.budget?.attempts[0]?.charged, 50);
  assert.equal(payload.budget?.attempts[0]?.reason, 'usage-missing');
  assert.equal(payload.budget?.attempts[0]?.exceeded, false);
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  assert.equal(state.remaining, 50);
  assert.equal(state.settlements.length, 1);
  assert.equal(state.settlements[0]?.requestId, payload.budget?.attempts[0]?.requestId);
  assert.equal(state.settlements[0]?.charged, 50);
  assert.equal(state.settlements[0]?.usage, null);
  assert.equal(state.settlements[0]?.reason, 'usage-missing');
});

// ---------------------------------------------------------------------------
// C3/C4: outcome mapping, errors and invariants
// ---------------------------------------------------------------------------

test('C3: a known integer tokens total settles complete-usage at the actual total', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-TOKENS';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeCodexModels(dir, id, { total: 7 });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, true);
  assert.equal(payload.budget?.attempts[0]?.charged, 7);
  assert.equal(payload.budget?.attempts[0]?.reason, 'complete-usage');
  assert.equal(payload.budget?.attempts[0]?.exceeded, false);
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 7);
  assert.equal(state.settlements[0]?.usage, 7);
  assert.equal(state.settlements[0]?.complete, true);
  assert.equal(state.settlements[0]?.incomplete, false);
  assert.equal(state.settlements[0]?.charged, 7);
  assert.equal(state.settlements[0]?.reason, 'complete-usage');
});

test('C3: zero reported token usage settles at zero, never the per-request cap', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-ZERO';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeCodexModels(dir, id, { total: 0 });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.budget?.attempts[0]?.charged, 0);
  assert.equal(payload.budget?.attempts[0]?.reason, 'complete-usage');
  const state = ledgerState(ledger);
  assert.equal(state.spent, 0);
  assert.equal(state.active, null);
  assert.equal(state.settlements[0]?.usage, 0);
  assert.equal(state.settlements[0]?.charged, 0);
});

test('C3: partially known usage without tokens.total falls back to the per-request cap', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-PARTIAL';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeCodexModels(dir, id, { total: null });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.budget?.attempts[0]?.charged, 50);
  assert.equal(payload.budget?.attempts[0]?.reason, 'usage-missing');
  const state = ledgerState(ledger);
  assert.equal(state.settlements[0]?.usage, null);
  assert.equal(state.settlements[0]?.charged, 50);
  assert.equal(state.spent, 50);
});

test('C3: a non-tokens ledger ignores captured token totals and charges the worst case', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-UNIT';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { unit: 'requests', totalCap: 100, perRequestCap: 50 });
  const models = writeCodexModels(dir, id, { total: 7 });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.budget?.unit, 'requests');
  assert.equal(payload.budget?.attempts[0]?.charged, 50);
  assert.equal(payload.budget?.attempts[0]?.reason, 'usage-missing');
  const state = ledgerState(ledger);
  assert.equal(state.settlements[0]?.usage, null);
  assert.equal(state.settlements[0]?.charged, 50);
});

test('C3: timeout settles incomplete at the per-request cap', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-TIMEOUT';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(dir, { beads: [{ script: 'setTimeout(()=>{},2000);', timeoutMs: 80 }] });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, false);
  assert.match(payload.attempts[0]?.signal ?? '', /timed out/);
  assert.equal(payload.budget?.attempts[0]?.charged, 50);
  assert.equal(payload.budget?.attempts[0]?.reason, 'incomplete');
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  assert.equal(state.settlements[0]?.incomplete, true);
  assert.equal(state.settlements[0]?.complete, false);
  assert.equal(state.settlements[0]?.usage, null);
  assert.equal(state.settlements[0]?.reason, 'incomplete');
});

test('C3: spawn error settles incomplete at the per-request cap', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-SPAWN';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(dir, { beads: [{ command: [join(dir, 'does-not-exist'), 'exec'] }] });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, false);
  assert.equal(payload.budget?.attempts[0]?.charged, 50);
  assert.equal(payload.budget?.attempts[0]?.reason, 'incomplete');
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  assert.equal(state.settlements[0]?.incomplete, true);
  assert.equal(state.settlements[0]?.charged, 50);
});

test('C3/C5: quota fallback reserves a new request id per attempt and stops when remaining is insufficient', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-FALLBACK';
  const taskPath = writeTask(dir, id);
  const sentinel = join(dir, 'third-spawned');
  const models = writeModels(dir, {
    maxAttempts: 3,
    beads: [
      { stderr: 'Error: 429 Too Many Requests\n', code: 1 },
      { stderr: 'Error: 429 Too Many Requests\n', code: 1 },
      { receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(sentinel)}, 'x');` },
    ],
  });
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.attempts.length, 2);
  assert.equal(payload.attempts[0]?.failure, 'quota');
  assert.equal(payload.attempts[1]?.failure, 'quota');
  assert.equal(payload.budget?.attempts.length, 3);
  assert.equal(payload.budget?.attempts[0]?.requestId, `pf-budget:${payload.runId}:attempt:1`);
  assert.equal(payload.budget?.attempts[1]?.requestId, `pf-budget:${payload.runId}:attempt:2`);
  assert.equal(payload.budget?.attempts[2]?.requestId, `pf-budget:${payload.runId}:attempt:3`);
  assert.notEqual(payload.budget?.attempts[0]?.requestId, payload.budget?.attempts[1]?.requestId);
  assert.equal(payload.budget?.attempts[0]?.charged, 50);
  assert.equal(payload.budget?.attempts[1]?.charged, 50);
  assert.equal(payload.budget?.attempts[2]?.error?.code, 'INSUFFICIENT_REMAINING');
  assert.equal(payload.budget?.error?.code, 'INSUFFICIENT_REMAINING');
  assert.equal(existsSync(sentinel), false);
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 100);
  assert.equal(state.remaining, 0);
  assert.equal(state.settlements.length, 2);
});

test('C3/C4: settle failure stops fallback, marks the run failed and preserves the corrupt ledger bytes', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-SETTLE-FAIL';
  const taskPath = writeTask(dir, id);
  const second = join(dir, 'second-spawned');
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const corrupt = `const fs=require('node:fs');fs.appendFileSync(${JSON.stringify(ledger)},'garbage\\n');process.stderr.write('429 Too Many Requests\\n');process.exit(1);`;
  const models = writeModels(dir, {
    maxAttempts: 2,
    beads: [
      { script: corrupt },
      { receipt: true, script: `${receiptScript(id)}require('node:fs').writeFileSync(${JSON.stringify(second)}, 'x');` },
    ],
  });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 1);
  assert.equal(existsSync(second), false);
  assert.ok(payload.budget?.error);
  assert.match(payload.budget?.error?.code ?? '', /^LEDGER_/);
  assert.equal(payload.budget?.attempts[0]?.error?.code, payload.budget?.error?.code);
  assert.equal(payload.budget?.attempts[0]?.charged, null);
  const text = readFileSync(ledger, 'utf8');
  assert.equal(text.endsWith('garbage\n'), true, 'the runner must not truncate or repair the corrupt tail');
  assert.equal(text.split('\n').filter(Boolean).length, 3, 'no settle or extra reserve event was appended after corruption');
});

test('C3/C4: an exceeded settlement charges the reported usage and blocks later candidates', () => {
  const dir = tempDir();
  const id = 'T-BUD-C3-EXCEEDED';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const marker = join(dir, 'invocations.log');
  const models = writeCodexModels(dir, id, { total: 80, exitCode: 1, stderr: '429 Too Many Requests\n', models: 2, marker });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, false);
  assert.equal(payload.attempts.length, 1, 'a second candidate must not run after exceeded settlement');
  assert.equal(readFileSync(marker, 'utf8').trim().split('\n').length, 1);
  assert.equal(payload.budget?.attempts[0]?.charged, 80);
  assert.equal(payload.budget?.attempts[0]?.reason, 'complete-usage');
  assert.equal(payload.budget?.attempts[0]?.exceeded, true);
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 80);
  assert.equal(state.exceeded, true);
  assert.equal(state.settlements[0]?.exceeded, true);
});

test('C4: a local throw after reserve settles incomplete at the worst case before escaping', () => {
  const dir = tempDir();
  const id = 'T-BUD-C4-THROW';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(dir, { beads: [{ command: [`${process.execPath}\u0000`, '-e', '0'] }] });
  assert.throws(() => runTask({
    taskPath, profile: 'probe', cwd: dir, dir, modelsPath: models, dryRun: false,
    budgetLedger: ledger, budgetApprovalRef: 'APR-1',
  }), /null bytes|ERR_INVALID_ARG_VALUE|ERR_INVALID_ARG_TYPE/);
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  assert.equal(state.settlements.length, 1);
  assert.equal(state.settlements[0]?.reason, 'incomplete');
  assert.equal(state.settlements[0]?.usage, null);
  assert.equal(state.settlements[0]?.charged, 50);
  const events = ledgerEvents(ledger);
  const reserve = events.find((event) => event.type === 'reserve');
  assert.ok(reserve && reserve.type === 'reserve');
  assert.equal(state.settlements[0]?.requestId, reserve.requestId);
  assert.match(reserve.requestId, /^pf-budget:[0-9a-f-]+:attempt:1$/);
});

test('C4: a downstream receipt validation failure still settles the reservation once', () => {
  const dir = tempDir();
  const id = 'T-BUD-C4-RECEIPT';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(dir, { beads: [{ script: 'process.exit(0);' }] });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, false);
  assert.equal(payload.delivered, false);
  assert.equal(payload.deliveryFailure, 'missing_receipt');
  assert.equal(payload.budget?.attempts.length, 1);
  assert.equal(payload.budget?.attempts[0]?.charged, 50);
  assert.equal(payload.budget?.attempts[0]?.reason, 'usage-missing');
  const state = ledgerState(ledger);
  assert.equal(state.active, null);
  assert.equal(state.spent, 50);
  assert.equal(state.settlements.length, 1);
  assert.equal(ledgerEvents(ledger).length, 3);
});

test('C4: repeating the same settle relies on gate idempotency and does not double charge', () => {
  const dir = tempDir();
  const id = 'T-BUD-C4-IDEMPOTENT';
  const taskPath = writeTask(dir, id);
  const ledger = join(dir, 'budget.jsonl');
  initLedger(ledger, { totalCap: 100, perRequestCap: 50 });
  const models = writeModels(dir, { beads: [{ receipt: true, script: receiptScript(id) }] });
  const run = runCliBudget(dir, taskPath, models, ledger);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  const requestId = payload.budget?.attempts[0]?.requestId as string;
  assert.equal(ledgerEvents(ledger).length, 3);
  const before = readFileSync(ledger, 'utf8');
  const repeated = runBudgetSettle({ ledger, requestId, complete: true });
  assert.equal(repeated.exitCode, 0, JSON.stringify(repeated.body));
  assert.equal(repeated.body.ok, true);
  assert.equal(repeated.body.idempotent, true);
  assert.equal(readFileSync(ledger, 'utf8'), before, 'idempotent settle must append nothing');
  const state = ledgerState(ledger);
  assert.equal(state.spent, 50);
  assert.equal(state.settlements.length, 1);
  assert.equal(state.active, null);
});
