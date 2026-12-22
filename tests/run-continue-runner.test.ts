import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decide } from '../src/core/run-continue.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';
import type { RunResult } from '../src/commands/run.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FLOW_HOME = mkdtempSync(join(tmpdir(), 'flow-run-continue-home-'));
process.env.FLOW_HOME = FLOW_HOME;

interface CliRun { status: number | null; stdout: string; stderr: string }
interface CliErrorEnvelope { ok: boolean; error: { code: string; message: string; hint?: string; path?: string } }

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-run-continue-'));
}

function cli(args: string[], cwd: string): CliRun {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function writeTask(dir: string, id: string): string {
  const path = join(dir, 'task.json');
  writeJson(path, {
    id,
    title: `Task ${id}`,
    role: 'builder',
    objective: 'Verify the foreground run run-continue wiring.',
    criteria: [{ id: 'A1', statement: 'A1 produces a verified receipt.' }],
    reviewer: 'lead',
    allowed_paths: ['tests/**', 'docs/engineering/tasks/**'],
    forbidden_paths: [],
    experience: { note: 'project and generic experience search completed.' },
    doc_impact: { note: 'No documentation changes are required.' },
    delivery: { requireCommit: false, checkReturn: false },
  });
  return path;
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
    'run-continue runner fixture receipt.',
    '',
    '## 验证证据',
    '',
    '- fixture receipt for the runner tests.',
    '',
    '## 变更文件',
    '',
    '- `tests/run-continue-runner.test.ts`',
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
    '无新增',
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
    '- question: Is this ready?',
    '- options: Accept or defer',
    '- recommendation: Accept',
    '- consequence: Review can proceed',
    '',
  ].join('\n');
}

interface Bead { script: string; receipt?: boolean }

function writeModels(dir: string, options: { beads: Bead[]; maxAttempts?: number }): string {
  const executors: Record<string, unknown> = {};
  const models: Record<string, unknown> = {};
  const prefer: string[] = [];
  options.beads.forEach((bead, index) => {
    const command = [process.execPath, '-e', bead.script, ...(bead.receipt === true ? ['--', '-o', '{receipt}'] : [])];
    executors[`fake${index}`] = { command };
    models[`bead${index}`] = { executor: `fake${index}`, model: `model-${index}` };
    prefer.push(`bead${index}`);
  });
  const path = join(dir, 'models.json');
  writeJson(path, {
    schemaVersion: 1,
    executors,
    models,
    profiles: { probe: { prefer } },
    retry: { maxAttempts: options.maxAttempts ?? 3 },
  });
  return path;
}

function receiptScript(taskId: string): string {
  return [
    'const path = require(\'node:path\');',
    'const target = process.argv[process.argv.length - 1];',
    'fs.mkdirSync(path.dirname(target), { recursive: true });',
    `fs.writeFileSync(target, ${JSON.stringify(validReceipt(taskId))} + '\\n<!-- nonce ' + Math.random() + ' -->\\n');`,
  ].join('\n');
}

function baseState(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    sampleId: 'sample-1',
    attemptId: 'attempt-1',
    sessionId: 'session-A',
    continuationCount: 0,
    used: { elapsedMs: 1000, tokens: 100, turns: 1 },
    caps: { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 },
    continuationLog: [],
    halted: false,
    haltReason: null,
    ...overrides,
  };
}

function baseObservation(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schemaVersion: 1,
    exitCode: 0,
    completion: 'incomplete',
    output: 'truncated',
    signals: { quota: false, auth: false, timeout: false, budgetCutoff: false, hardCap: false, budgetGate: 'allowed' },
    sessionId: 'session-A',
    usage: { elapsedMs: 1000, tokens: 100, turns: 1 },
    ...overrides,
  };
}

function obsWith(patch: {
  signals?: Record<string, unknown>;
  usage?: Record<string, unknown>;
  [key: string]: unknown;
}): Record<string, unknown> {
  const base = baseObservation();
  return {
    ...base,
    ...patch,
    signals: { ...(base.signals as Record<string, unknown>), ...(patch.signals ?? {}) },
    usage: { ...(base.usage as Record<string, unknown>), ...(patch.usage ?? {}) },
  };
}

function withoutNextState<T extends { nextState?: unknown }>(decision: T): Omit<T, 'nextState'> {
  const { nextState: _nextState, ...rest } = decision;
  return rest;
}

interface RigOptions {
  state?: Record<string, unknown>;
  preObservation?: Record<string, unknown>;
  noPreObservation?: boolean;
  preObservationRaw?: string;
  fakeObservation?: Record<string, unknown>;
  receipt?: boolean;
  exitCode?: number;
  script?: string;
  argvLog?: string;
}

interface Rig {
  dir: string;
  id: string;
  taskPath: string;
  models: string;
  statePath: string;
  obsPath: string;
  marker: string;
  state: Record<string, unknown>;
}

function makeRig(id: string, opts: RigOptions = {}): Rig {
  const dir = tempDir();
  const taskPath = writeTask(dir, id);
  const statePath = join(dir, 'state.json');
  const obsPath = join(dir, 'observation.json');
  const marker = join(dir, 'spawn.log');
  const state = opts.state === undefined ? baseState() : opts.state;
  writeJson(statePath, state);
  if (opts.preObservationRaw !== undefined) writeFileSync(obsPath, opts.preObservationRaw, 'utf8');
  else if (opts.noPreObservation !== true) writeJson(obsPath, opts.preObservation === undefined ? baseObservation() : opts.preObservation);
  const lines: string[] = ["const fs = require('node:fs');"];
  if (opts.receipt !== false) lines.push(receiptScript(id));
  lines.push(`fs.appendFileSync(${JSON.stringify(marker)}, 'spawn\\n');`);
  if (opts.argvLog !== undefined) {
    lines.push(`fs.writeFileSync(${JSON.stringify(opts.argvLog)}, JSON.stringify(process.argv.slice(2)));`);
  }
  if (opts.fakeObservation !== undefined) {
    lines.push(`fs.writeFileSync(${JSON.stringify(obsPath)}, ${JSON.stringify(JSON.stringify(opts.fakeObservation))});`);
  }
  if (opts.script !== undefined) lines.push(opts.script);
  if (opts.exitCode !== undefined) lines.push(`process.exit(${opts.exitCode});`);
  const models = writeModels(dir, { beads: [{ receipt: opts.receipt !== false, script: lines.join('\n') }] });
  return { dir, id, taskPath, models, statePath, obsPath, marker, state };
}

function runArgs(r: Rig, extra: string[]): string[] {
  return ['run', `--task=${r.taskPath}`, '--profile=probe', `--models=${r.models}`, `--dir=${r.dir}`, ...extra];
}

function pairArgs(r: Rig, state = r.statePath, observation = r.obsPath): string[] {
  return [`--run-continue-state=${state}`, `--run-continue-observation=${observation}`];
}

function runRig(r: Rig, extra: string[]): CliRun {
  return cli(runArgs(r, extra), r.dir);
}

function errorEnvelope(run: CliRun): CliErrorEnvelope {
  return JSON.parse(run.stdout) as CliErrorEnvelope;
}

function assertStackless(run: CliRun): void {
  assert.doesNotMatch(run.stderr, /^\s+at /m, 'no stack trace on stderr');
}

function assertNothingRan(r: Rig): void {
  assert.equal(existsSync(r.marker), false, 'no executor was spawned');
  const paths = runnerLedgerPaths(r.dir);
  assert.equal(existsSync(paths.agentRuns), false, 'no agent-runs ledger was written');
  assert.equal(existsSync(paths.quota), false, 'no quota ledger was written');
  assert.equal(existsSync(join(r.dir, 'docs')), false, 'no docs/receipt/ledger directory was created');
}

function allFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const stats = statSync(path);
      if (stats.isDirectory()) walk(path);
      else if (stats.isFile()) out.push(path);
    }
  };
  walk(root);
  return out;
}

function parseOk(run: CliRun): RunResult {
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  return JSON.parse(run.stdout) as RunResult;
}

// ---------------------------------------------------------------------------
// C1: explicit options, mutual exclusion and legacy compatibility
// ---------------------------------------------------------------------------

test('C1: help lists both run-continue options and advisory/mutual-exclusion semantics', () => {
  const run = cli(['help'], ROOT);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /--run-continue-state=<file>/);
  assert.match(run.stdout, /--run-continue-observation=<file>/);
  assert.match(run.stdout, /advisory decision summary is reported only/);
  assert.match(run.stdout, /mutually exclusive with --dry-run/);
  assert.match(run.stdout, /never writes nextState/);
  assert.match(run.stdout, /missing or malformed observation reports unknown\/stop/);
});

test('C1: state without observation exits 2 as a usage error before reading anything or spawning', () => {
  const r = makeRig('T-RC-C1-STATE-ONLY');
  const run = runRig(r, [`--run-continue-state=${join(r.dir, 'missing.json')}`, '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'usage');
  assert.match(errorEnvelope(run).error.message, /must be given together/);
  assertStackless(run);
  assertNothingRan(r);
});

test('C1: observation without state exits 2 as a usage error before reading anything or spawning', () => {
  const r = makeRig('T-RC-C1-OBS-ONLY');
  const run = runRig(r, [`--run-continue-observation=${join(r.dir, 'missing.json')}`, '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'usage');
  assert.match(errorEnvelope(run).error.message, /must be given together/);
  assertStackless(run);
  assertNothingRan(r);
});

test('C1: empty and whitespace-only run-continue values exit 2 without side effects', () => {
  const r = makeRig('T-RC-C1-EMPTY');
  const cases: string[][] = [
    [`--run-continue-state=`, `--run-continue-observation=${r.obsPath}`],
    [`--run-continue-state=   `, `--run-continue-observation=${r.obsPath}`],
    [`--run-continue-state=${r.statePath}`, `--run-continue-observation=`],
    [`--run-continue-state=${r.statePath}`, `--run-continue-observation=  `],
  ];
  for (const pair of cases) {
    const run = runRig(r, [...pair, '--json']);
    assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
    assert.equal(errorEnvelope(run).error.code, 'usage');
    assert.match(errorEnvelope(run).error.message, /require non-empty values/);
    assertStackless(run);
  }
  assertNothingRan(r);
});

test('C1: --dry-run cannot combine with run-continue and no state is read', () => {
  const r = makeRig('T-RC-C1-DRYRUN');
  const run = runRig(r, [...pairArgs(r, join(r.dir, 'missing-state.json')), '--dry-run', '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'usage');
  assert.match(errorEnvelope(run).error.message, /cannot combine with --dry-run/);
  assertStackless(run);
  assertNothingRan(r);
});

test('C1: --budget-ledger/--budget-approval-ref cannot combine with run-continue and create no ledger', () => {
  const r = makeRig('T-RC-C1-BUDGET');
  const ledgerPath = join(r.dir, 'budget.jsonl');
  for (const flag of [`--budget-ledger=${ledgerPath}`, '--budget-approval-ref=APR-1']) {
    const run = runRig(r, [...pairArgs(r), flag, '--json']);
    assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
    assert.equal(errorEnvelope(run).error.code, 'usage');
    assert.match(errorEnvelope(run).error.message, /cannot combine with --budget-ledger/);
    assertStackless(run);
    assert.equal(existsSync(ledgerPath), false, 'budget ledger must not be created');
  }
  assertNothingRan(r);
});

test('C1: --run-evidence-root/--run-evidence-label cannot combine with run-continue and create no pack', () => {
  const r = makeRig('T-RC-C1-EVIDENCE');
  const evidenceDir = join(r.dir, 'evidence-pack');
  for (const flag of [`--run-evidence-root=${evidenceDir}`, '--run-evidence-label=label-1']) {
    const run = runRig(r, [...pairArgs(r), flag, '--json']);
    assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
    assert.equal(errorEnvelope(run).error.code, 'usage');
    assert.match(errorEnvelope(run).error.message, /cannot combine with --run-evidence-root/);
    assertStackless(run);
    assert.equal(existsSync(evidenceDir), false, 'evidence directory must not be created');
  }
  assertNothingRan(r);
});

test('C1: --managed cannot combine with run-continue and no job is accepted before failure', () => {
  const r = makeRig('T-RC-C1-MANAGED');
  const journal = join(r.dir, 'journal');
  const run = cli([
    'run', '--managed', `--task=${r.taskPath}`, `--dir=${r.dir}`, `--ledger-root=${journal}`,
    ...pairArgs(r), '--json',
  ], r.dir);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'usage');
  assert.match(errorEnvelope(run).error.message, /--managed cannot combine with --run-continue-state/);
  assertStackless(run);
  assert.equal(existsSync(journal), false, 'no managed journal may be created');
  assertNothingRan(r);
});

test('C1: a legacy run without run-continue options emits no runContinue and no nextState', () => {
  const r = makeRig('T-RC-C1-LEGACY', { preObservationRaw: '{not-json' });
  const run = runRig(r, ['--json']);
  const payload = parseOk(run);
  assert.equal(payload.ok, true);
  assert.equal(payload.delivered, true);
  assert.equal('runContinue' in payload, false);
  assert.equal(run.stdout.includes('nextState'), false);
  assert.equal(existsSync(r.marker), true);
  const human = runRig(r, []);
  assert.equal(human.status, 0, `${human.stdout}\n${human.stderr}`);
  assert.doesNotMatch(human.stdout, /Run continue/);
  assert.equal(human.stdout.includes('nextState'), false);
});

test('C1: a legacy quota fallback is unchanged without run-continue options', () => {
  const dir = tempDir();
  const id = 'T-RC-C1-LEGACY-FALLBACK';
  const taskPath = writeTask(dir, id);
  const models = writeModels(dir, {
    maxAttempts: 3,
    beads: [
      { script: "process.stderr.write('Error: 429 Too Many Requests\\n'); process.exit(1);" },
      { receipt: true, script: "const fs = require('node:fs');\n" + receiptScript(id) },
    ],
  });
  const run = cli(['run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`, '--json'], dir);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, true);
  assert.equal(payload.attempts.length, 2);
  assert.equal(payload.attempts[0]?.failure, 'quota');
  assert.equal('runContinue' in payload, false);
  assert.equal(run.stdout.includes('nextState'), false);
});

// ---------------------------------------------------------------------------
// C2: explicit state precheck and explicit observation sidecar
// ---------------------------------------------------------------------------

test('C2: a missing state file exits 2 as an input error before spawn/ledger', () => {
  const r = makeRig('T-RC-C2-STATE-MISSING');
  const run = runRig(r, [...pairArgs(r, join(r.dir, 'missing-state.json'), r.obsPath), '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /cannot read --run-continue-state/);
  assertStackless(run);
  assertNothingRan(r);
});

test('C2: an unreadable state path (directory) exits 2 before spawn/ledger', () => {
  const r = makeRig('T-RC-C2-STATE-UNREADABLE');
  rmSync(r.statePath, { force: true });
  mkdirSync(r.statePath, { recursive: true });
  const run = runRig(r, [...pairArgs(r), '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /cannot read --run-continue-state/);
  assertStackless(run);
  assertNothingRan(r);
});

test('C2: malformed state JSON exits 2 before spawn/ledger', () => {
  const r = makeRig('T-RC-C2-STATE-JSON');
  writeFileSync(r.statePath, '{not-json', 'utf8');
  const run = runRig(r, [...pairArgs(r), '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /not valid JSON/);
  assertStackless(run);
  assertNothingRan(r);
});

test('C2: state missing a required field exits 2 before spawn/ledger', () => {
  const r = makeRig('T-RC-C2-STATE-MISSING-FIELD');
  const broken = baseState();
  delete broken.caps;
  writeJson(r.statePath, broken);
  const run = runRig(r, [...pairArgs(r), '--json']);
  assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
  assert.equal(errorEnvelope(run).error.code, 'input');
  assert.match(errorEnvelope(run).error.message, /schema invalid/);
  assertStackless(run);
  assertNothingRan(r);
});

test('C2: state wrong types / unknown enums exit 2 before spawn/ledger', () => {
  const invalidStates: Array<Record<string, unknown>> = [
    baseState({ halted: 'no' }),
    baseState({ schemaVersion: 2 }),
    baseState({ used: { elapsedMs: -1, tokens: 100, turns: 1 } }),
  ];
  for (const invalid of invalidStates) {
    const r = makeRig('T-RC-C2-STATE-SCHEMA', { state: invalid });
    writeJson(r.statePath, invalid);
    const run = runRig(r, [...pairArgs(r), '--json']);
    assert.equal(run.status, 2, `${run.stdout}\n${run.stderr}`);
    assert.equal(errorEnvelope(run).error.code, 'input');
    assert.match(errorEnvelope(run).error.message, /schema invalid/);
    assertStackless(run);
    assertNothingRan(r);
  }
});

test('C2: relative state and observation paths resolve against the cwd', () => {
  const r = makeRig('T-RC-C2-RELATIVE');
  const run = runRig(r, [...pairArgs(r, 'state.json', 'observation.json'), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.runContinue?.action, 'continue_same_session');
  assert.equal(payload.runContinue?.sessionId, 'session-A');
});

test('C2: pre-run invalid observation JSON is not parsed; the sidecar written by the fake during invocation is used', () => {
  const r = makeRig('T-RC-C2-OBS-PREINVALID', { preObservationRaw: '{not-json', fakeObservation: baseObservation() });
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.runContinue?.action, 'continue_same_session');
  assert.equal(payload.runContinue?.classification, 'output_truncated');
  assert.equal(existsSync(r.obsPath), true);
  assert.deepEqual(JSON.parse(readFileSync(r.obsPath, 'utf8')), baseObservation());
});

test('C2: a stale pre-run continue observation is not used; the fake-written stop observation controls', () => {
  const r = makeRig('T-RC-C2-OBS-STALE', {
    preObservation: baseObservation(),
    fakeObservation: obsWith({ completion: 'complete', output: 'complete' }),
  });
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.classification, 'success');
  assert.equal(payload.runContinue?.reason, 'SUCCESS_COMPLETE');
  assert.equal(payload.runContinue?.sameSession, false);
});

test('C2: observation written by the fake during invocation yields continue_same_session', () => {
  const r = makeRig('T-RC-C2-OBS-WRITTEN', { noPreObservation: true, fakeObservation: baseObservation() });
  assert.equal(existsSync(r.obsPath), false);
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.runContinue?.action, 'continue_same_session');
  assert.equal(payload.runContinue?.reason, 'OUTPUT_TRUNCATED_SAME_SESSION');
  assert.equal(payload.runContinue?.sameSession, true);
});

test('C2: a missing observation after the run gives unknown/stop without changing ok or exit', () => {
  const r = makeRig('T-RC-C2-OBS-MISSING');
  rmSync(r.obsPath, { force: true });
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.ok, true);
  assert.equal(payload.delivered, true);
  assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, undefined)));
  assert.equal(payload.runContinue?.classification, 'unknown');
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.reason, 'UNKNOWN');
  assert.equal(payload.runContinue?.sameSession, false);
  assert.equal(payload.runContinue?.sampleId, 'sample-1');
  assert.equal(payload.runContinue?.sessionId, 'session-A');
});

test('C2: an unreadable observation (directory) gives unknown/stop', () => {
  const r = makeRig('T-RC-C2-OBS-UNREADABLE');
  rmSync(r.obsPath, { force: true });
  mkdirSync(r.obsPath, { recursive: true });
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.runContinue?.classification, 'unknown');
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.reason, 'UNKNOWN');
  assert.equal(payload.runContinue?.sameSession, false);
});

test('C2: malformed observation JSON gives unknown/stop without an uncaught exception', () => {
  const r = makeRig('T-RC-C2-OBS-JSON');
  writeFileSync(r.obsPath, '{not-json', 'utf8');
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.runContinue?.classification, 'unknown');
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.reason, 'UNKNOWN');
  assert.equal(payload.runContinue?.sameSession, false);
  assertStackless(run);
});

test('C2: observation missing a required field gives unknown/stop', () => {
  const r = makeRig('T-RC-C2-OBS-FIELD');
  const broken = baseObservation();
  delete broken.usage;
  writeJson(r.obsPath, broken);
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, broken)));
  assert.equal(payload.runContinue?.classification, 'unknown');
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.reason, 'UNKNOWN');
});

test('C2: observation with an unknown enum gives unknown/stop', () => {
  const r = makeRig('T-RC-C2-OBS-ENUM');
  const broken = obsWith({ output: 'not-an-output' });
  writeJson(r.obsPath, broken);
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, broken)));
  assert.equal(payload.runContinue?.classification, 'unknown');
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.reason, 'UNKNOWN');
});

test('C2: contradictory complete+truncated observation gives unknown/stop', () => {
  const r = makeRig('T-RC-C2-OBS-CONTRADICTION');
  const contradictory = obsWith({ completion: 'complete', output: 'truncated' });
  writeJson(r.obsPath, contradictory);
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, contradictory)));
  assert.equal(payload.runContinue?.classification, 'unknown');
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.reason, 'UNKNOWN');
  assert.equal(payload.runContinue?.sameSession, false);
});

// ---------------------------------------------------------------------------
// C3: decision summary equals the accepted pure decide result
// ---------------------------------------------------------------------------

test('C3: valid state and observation yield continue_same_session equal to core decide fields without nextState', () => {
  const r = makeRig('T-RC-C3-CONTINUE', { noPreObservation: true, fakeObservation: baseObservation() });
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  const expected = withoutNextState(decide(r.state, baseObservation()) as unknown as Record<string, unknown>);
  assert.deepEqual(payload.runContinue, expected);
  assert.equal(payload.runContinue?.classification, 'output_truncated');
  assert.equal(payload.runContinue?.action, 'continue_same_session');
  assert.equal(payload.runContinue?.reason, 'OUTPUT_TRUNCATED_SAME_SESSION');
  assert.equal(payload.runContinue?.sameSession, true);
  assert.equal(payload.runContinue?.continuationCount, 1);
  assert.deepEqual(payload.runContinue?.used, { elapsedMs: 2000, tokens: 200, turns: 2 });
  assert.deepEqual(payload.runContinue?.caps, { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 });
  assert.equal('nextState' in (payload.runContinue as Record<string, unknown>), false);
  assert.equal(run.stdout.includes('nextState'), false);
});

test('C3: runContinue is present even when runTask returns ok=false (exit 1 unchanged)', () => {
  const r = makeRig('T-RC-C3-OK-FALSE', { receipt: false });
  const run = runRig(r, [...pairArgs(r), '--json']);
  assert.equal(run.status, 1, `${run.stdout}\n${run.stderr}`);
  const payload = JSON.parse(run.stdout) as RunResult;
  assert.equal(payload.ok, false);
  assert.equal(payload.delivered, false);
  assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, baseObservation()) as unknown as Record<string, unknown>));
  assert.equal(payload.runContinue?.action, 'continue_same_session');
  assertStackless(run);
});

test('C3: human output shows the advisory/not-executed summary fields', () => {
  const r = makeRig('T-RC-C3-HUMAN', { noPreObservation: true, fakeObservation: baseObservation() });
  const run = runRig(r, [...pairArgs(r)]);
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
  assert.match(run.stdout, /Run continue \(advisory, not executed\): classification=output_truncated action=continue_same_session reason=OUTPUT_TRUNCATED_SAME_SESSION sameSession=true sessionId=session-A/);
  assert.match(run.stdout, /sampleId=sample-1 attemptId=attempt-1 continuationCount=1/);
  assert.equal(run.stdout.includes('nextState'), false);
});

test('C3: the decision action does not change ok/delivered/attempts/exit; only the summary differs', () => {
  const r = makeRig('T-RC-C3-INDEPENDENT');
  writeJson(r.obsPath, obsWith({ completion: 'complete', output: 'complete' }));
  const first = runRig(r, [...pairArgs(r), '--json']);
  const firstPayload = parseOk(first);
  assert.equal(firstPayload.runContinue?.action, 'stop');
  writeJson(r.obsPath, baseObservation());
  const second = runRig(r, [...pairArgs(r), '--json']);
  const secondPayload = parseOk(second);
  assert.equal(secondPayload.runContinue?.action, 'continue_same_session');
  assert.equal(firstPayload.ok, secondPayload.ok);
  assert.equal(firstPayload.delivered, secondPayload.delivered);
  assert.equal(firstPayload.attempts.length, secondPayload.attempts.length);
  assert.equal(firstPayload.deliveryFailure, secondPayload.deliveryFailure);
  assert.equal(first.status, 0);
  assert.equal(second.status, 0);
});

// ---------------------------------------------------------------------------
// C4: advisory only, fail closed, no re-spawn / no writes
// ---------------------------------------------------------------------------

test('C4: action=continue_same_session does not spawn again or add attempts', () => {
  const r = makeRig('T-RC-C4-NO-RESPAWN');
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.runContinue?.action, 'continue_same_session');
  assert.equal(payload.attempts.length, 1);
  assert.equal(readFileSync(r.marker, 'utf8').trim().split('\n').length, 1);
});

test('C4: run-continue options do not change the executor argv relative to a legacy run', () => {
  const argvLog = join(tempDir(), 'argv.json');
  const r = makeRig('T-RC-C4-ARGV', { argvLog });
  const legacyRun = runRig(r, ['--json']);
  parseOk(legacyRun);
  const legacyArgv = JSON.parse(readFileSync(argvLog, 'utf8')) as string[];
  assert.ok(legacyArgv.length > 0, 'the legacy invocation must record its argv');
  const pairedRun = runRig(r, [...pairArgs(r), '--json']);
  parseOk(pairedRun);
  const pairedArgv = JSON.parse(readFileSync(argvLog, 'utf8')) as string[];
  assert.deepEqual(pairedArgv, legacyArgv);
  assert.equal(readFileSync(r.marker, 'utf8').trim().split('\n').length, 2);
});

test('C4: state and observation bytes stay unchanged and no nextState is persisted anywhere', () => {
  const r = makeRig('T-RC-C4-READONLY');
  const stateBefore = readFileSync(r.statePath);
  const observationBefore = readFileSync(r.obsPath);
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.equal(payload.runContinue?.action, 'continue_same_session');
  assert.deepEqual(readFileSync(r.statePath), stateBefore);
  assert.deepEqual(readFileSync(r.obsPath), observationBefore);
  for (const path of allFiles(r.dir)) {
    const text = readFileSync(path, 'utf8');
    assert.equal(text.includes('nextState'), false, `nextState must not be persisted in ${path}`);
  }
});

test('C4: state.sessionId=null with a non-null observation session stops without bootstrap', () => {
  const r = makeRig('T-RC-C4-NULL-SESSION', { state: baseState({ sessionId: null }) });
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, baseObservation()) as unknown as Record<string, unknown>));
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.classification, 'output_truncated');
  assert.equal(payload.runContinue?.reason, 'SESSION_UNVERIFIED');
  assert.equal(payload.runContinue?.sameSession, false);
  assert.equal(payload.runContinue?.sessionId, null);
});

test('C4: mismatched state/observation sessionId stops with SESSION_UNVERIFIED', () => {
  const r = makeRig('T-RC-C4-MISMATCH', { state: baseState({ sessionId: 'session-A' }) });
  const mismatch = obsWith({ sessionId: 'session-B' });
  writeJson(r.obsPath, mismatch);
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, mismatch) as unknown as Record<string, unknown>));
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.reason, 'SESSION_UNVERIFIED');
  assert.equal(payload.runContinue?.sameSession, false);
});

test('C4: a halted state stops and preserves the halt reason', () => {
  const r = makeRig('T-RC-C4-HALTED', { state: baseState({ halted: true, haltReason: 'MANUAL_STOP' }) });
  const run = runRig(r, [...pairArgs(r), '--json']);
  const payload = parseOk(run);
  assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, baseObservation()) as unknown as Record<string, unknown>));
  assert.equal(payload.runContinue?.action, 'stop');
  assert.equal(payload.runContinue?.classification, 'output_truncated');
  assert.equal(payload.runContinue?.reason, 'MANUAL_STOP');
  assert.equal(payload.runContinue?.sameSession, false);
});

test('C4: unknown usage or caps stop with CAP_UNKNOWN', () => {
  const variants: Array<{ state?: Record<string, unknown>; observation?: Record<string, unknown> }> = [
    { state: baseState({ caps: { elapsedMs: 60000, tokens: null, turns: 10, maxContinuations: 3 } }) },
    { state: baseState({ used: { elapsedMs: 1000, tokens: null, turns: 1 } }) },
    { observation: obsWith({ usage: { elapsedMs: 1000, tokens: null, turns: 1 } }) },
  ];
  for (const variant of variants) {
    const r = makeRig('T-RC-C4-UNKNOWN-CAPS', variant);
    if (variant.observation !== undefined) writeJson(r.obsPath, variant.observation);
    const run = runRig(r, [...pairArgs(r), '--json']);
    const payload = parseOk(run);
    const observationRaw = variant.observation ?? baseObservation();
    assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, observationRaw) as unknown as Record<string, unknown>));
    assert.equal(payload.runContinue?.action, 'stop');
    assert.equal(payload.runContinue?.reason, 'CAP_UNKNOWN');
    assert.equal(payload.runContinue?.sameSession, false);
  }
});

test('C4: hard stop signals for quota/auth/timeout outrank truncation', () => {
  const cases: Array<{ signal: Record<string, unknown>; classification: string; reason: string }> = [
    { signal: { quota: true }, classification: 'quota_error', reason: 'QUOTA_ERROR' },
    { signal: { auth: true }, classification: 'auth_error', reason: 'AUTH_ERROR' },
    { signal: { timeout: true }, classification: 'timeout', reason: 'TIMEOUT' },
  ];
  for (const item of cases) {
    const r = makeRig('T-RC-C4-SIGNAL');
    const observation = obsWith({ signals: item.signal });
    writeJson(r.obsPath, observation);
    const run = runRig(r, [...pairArgs(r), '--json']);
    const payload = parseOk(run);
    assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, observation) as unknown as Record<string, unknown>));
    assert.equal(payload.runContinue?.action, 'stop');
    assert.equal(payload.runContinue?.classification, item.classification);
    assert.equal(payload.runContinue?.reason, item.reason);
    assert.equal(payload.runContinue?.sameSession, false);
  }
});

test('C4: budget stop signals and reached hard caps yield budget_cutoff stop', () => {
  const cases: Array<{ state?: Record<string, unknown>; observation?: Record<string, unknown>; reason: string }> = [
    { observation: obsWith({ signals: { budgetCutoff: true } }), reason: 'BUDGET_CUTOFF' },
    { observation: obsWith({ signals: { hardCap: true } }), reason: 'HARD_CAP' },
    { observation: obsWith({ signals: { budgetGate: 'denied' } }), reason: 'BUDGET_GATE_DENIED' },
    { state: baseState({ used: { elapsedMs: 1000, tokens: 10000, turns: 1 } }), reason: 'LIMIT_REACHED' },
    { state: baseState({ continuationCount: 3 }), reason: 'LIMIT_REACHED' },
  ];
  for (const item of cases) {
    const r = makeRig('T-RC-C4-BUDGET-STOP', { state: item.state });
    const observationRaw = item.observation ?? baseObservation();
    writeJson(r.obsPath, observationRaw);
    const run = runRig(r, [...pairArgs(r), '--json']);
    const payload = parseOk(run);
    assert.deepEqual(payload.runContinue, withoutNextState(decide(r.state, observationRaw) as unknown as Record<string, unknown>));
    assert.equal(payload.runContinue?.action, 'stop');
    assert.equal(payload.runContinue?.classification, 'budget_cutoff');
    assert.equal(payload.runContinue?.reason, item.reason);
    assert.equal(payload.runContinue?.sameSession, false);
  }
});

test('C4: quota fallback still runs its normal candidates and the decision stays advisory', () => {
  const dir = tempDir();
  const id = 'T-RC-C4-FALLBACK';
  const taskPath = writeTask(dir, id);
  const marker = join(dir, 'spawn.log');
  const models = writeModels(dir, {
    maxAttempts: 3,
    beads: [
      { script: `const fs = require('node:fs'); fs.appendFileSync(${JSON.stringify(marker)}, 'spawn-1\\n'); process.stderr.write('Error: 429 Too Many Requests\\n'); process.exit(1);` },
      { receipt: true, script: `const fs = require('node:fs'); fs.appendFileSync(${JSON.stringify(marker)}, 'spawn-2\\n');\n${receiptScript(id)}` },
    ],
  });
  const statePath = join(dir, 'state.json');
  const obsPath = join(dir, 'observation.json');
  writeJson(statePath, baseState());
  writeJson(obsPath, baseObservation());
  const run = cli([
    'run', `--task=${taskPath}`, '--profile=probe', `--models=${models}`, `--dir=${dir}`,
    `--run-continue-state=${statePath}`, `--run-continue-observation=${obsPath}`, '--json',
  ], dir);
  const payload = parseOk(run);
  assert.equal(payload.attempts.length, 2);
  assert.equal(payload.attempts[0]?.failure, 'quota');
  assert.equal(payload.ok, true);
  assert.equal(payload.runContinue?.action, 'continue_same_session');
  assert.equal(payload.runContinue?.sameSession, true);
  assert.equal(readFileSync(marker, 'utf8').trim().split('\n').length, 2);
});

test('C5: --profile/--policy legacy path still works without runContinue', () => {
  const r = makeRig('T-RC-C5-POLICY');
  const run = runRig(r, ['--policy=off', '--json']);
  const payload = parseOk(run);
  assert.equal(payload.ok, true);
  assert.equal('runContinue' in payload, false);
  const paired = runRig(r, [...pairArgs(r), '--policy=off', '--json']);
  const pairedPayload = parseOk(paired);
  assert.equal(pairedPayload.ok, true);
  assert.equal(pairedPayload.runContinue?.action, 'continue_same_session');
});
