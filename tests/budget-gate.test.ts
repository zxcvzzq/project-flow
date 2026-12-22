import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { replayLedger } from '../src/core/budget-gate.ts';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = join(ROOT, 'src/tools/budget-gate.ts');
const CORE = join(ROOT, 'src/core/budget-gate.ts');

type Json = Record<string, any>;

function runCli(args: string[], env?: NodeJS.ProcessEnv): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd: ROOT, encoding: 'utf8', env: env ?? process.env });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function parseJson(result: { status: number | null; stdout: string; stderr: string }): Json {
  assert.equal(result.stderr.includes('Error:'), false, `no stack trace expected: ${result.stderr}`);
  try {
    return JSON.parse(result.stdout) as Json;
  } catch {
    assert.fail(`stdout is not JSON (exit ${String(result.status)}): ${result.stdout} / ${result.stderr}`);
  }
}

interface Fixture { dir: string; ledger: string; cleanup: () => void }

function fixture(t: test.TestContext): Fixture {
  const dir = mkdtempSync(join(tmpdir(), 'pf-budget-gate-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return { dir, ledger: join(dir, 'ledger.jsonl'), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function initArgs(ledger: string, overrides: Json = {}): string[] {
  const values: Record<string, string> = {
    'approval-ref': 'APR-2026-001',
    'total-cap': '1000',
    'per-request-cap': '400',
    unit: 'local-credits',
  };
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete values[key];
    else if (typeof value === 'string') values[key] = value;
  }
  const args = ['init', `--ledger=${ledger}`];
  for (const [key, value] of Object.entries(values)) args.push(`--${key}=${value}`);
  args.push('--json');
  return args;
}

function initLedger(ledger: string, overrides: Json = {}): Json {
  const result = runCli(initArgs(ledger, overrides));
  const body = parseJson(result);
  assert.equal(result.status, 0, JSON.stringify(body));
  assert.equal(body.ok, true);
  return body;
}

function call(args: string[]): { status: number | null; body: Json; raw: { stdout: string; stderr: string } } {
  const result = runCli(args);
  return { status: result.status, body: parseJson(result), raw: { stdout: result.stdout, stderr: result.stderr } };
}

function reserve(ledger: string, requestId: string) {
  return call(['reserve', `--ledger=${ledger}`, `--request=${requestId}`, '--json']);
}

function settle(ledger: string, requestId: string, extra: string[] = []) {
  return call(['settle', `--ledger=${ledger}`, `--request=${requestId}`, ...extra, '--json']);
}

function status(ledger: string) {
  return call(['status', `--ledger=${ledger}`, '--json']);
}

function ledgerText(ledger: string): string {
  return readFileSync(ledger, 'utf8');
}

function ledgerLines(ledger: string): Json[] {
  return ledgerText(ledger).trimEnd().split('\n').map((line) => JSON.parse(line) as Json);
}

function expectRejected(result: { status: number | null; body: Json }, code: string, expectedExit = 1): void {
  assert.equal(result.status, expectedExit, JSON.stringify(result.body));
  assert.equal(result.body.ok, false);
  assert.equal(result.body.error.code, code, JSON.stringify(result.body));
}

test('init rejects a missing approval reference without creating a ledger', (t) => {
  const f = fixture(t);
  const result = call(initArgs(f.ledger, { 'approval-ref': undefined }));
  expectRejected(result, 'APPROVAL_REF_MISSING', 2);
  assert.equal(existsSync(f.ledger), false);
});

test('init rejects missing unit, missing caps and missing ledger path', (t) => {
  const f = fixture(t);
  expectRejected(call(initArgs(f.ledger, { unit: undefined })), 'UNIT_MISSING', 2);
  expectRejected(call(initArgs(f.ledger, { 'total-cap': undefined })), 'TOTAL_CAP_MISSING', 2);
  expectRejected(call(initArgs(f.ledger, { 'per-request-cap': undefined })), 'PER_REQUEST_CAP_MISSING', 2);
  const noLedger = runCli(['init', '--approval-ref=A', '--total-cap=10', '--per-request-cap=5', '--unit=u', '--json']);
  expectRejected({ status: noLedger.status, body: parseJson(noLedger) }, 'INVALID_ARGUMENT', 2);
  assert.equal(existsSync(f.ledger), false);
});

test('init rejects zero, negative, fractional, exponent, padded and unsafe caps', (t) => {
  const f = fixture(t);
  const badValues = ['0', '-1', '1.5', '1e3', '01', '+5', ' 5', 'abc', '9007199254740993'];
  for (const bad of badValues) {
    const total = call(initArgs(f.ledger, { 'total-cap': bad }));
    expectRejected(total, 'TOTAL_CAP_INVALID', 2);
    const per = call(initArgs(f.ledger, { 'per-request-cap': bad }));
    expectRejected(per, 'PER_REQUEST_CAP_INVALID', 2);
  }
  expectRejected(call(initArgs(f.ledger, { 'total-cap': '100', 'per-request-cap': '101' })), 'PER_REQUEST_CAP_EXCEEDS_TOTAL', 2);
  assert.equal(existsSync(f.ledger), false);
});

test('init rejects empty or whitespace approval-ref and unit', (t) => {
  const f = fixture(t);
  for (const value of ['', '   ']) {
    expectRejected(call(initArgs(f.ledger, { 'approval-ref': value })), 'APPROVAL_REF_INVALID', 2);
    expectRejected(call(initArgs(f.ledger, { unit: value })), 'UNIT_INVALID', 2);
  }
  assert.equal(existsSync(f.ledger), false);
});

test('init writes one explicit local-only header event and reports the approved state', (t) => {
  const f = fixture(t);
  const result = runCli(initArgs(f.ledger));
  const body = parseJson(result);
  assert.equal(result.status, 0);
  assert.equal(body.ok, true);
  assert.equal(body.command, 'init');
  assert.equal(body.authority, 'local-only');
  assert.equal(body.approvalRef, 'APR-2026-001');
  assert.equal(body.unit, 'local-credits');
  assert.equal(body.totalCap, 1000);
  assert.equal(body.perRequestCap, 400);
  assert.equal(body.state.authority, 'local-only');
  assert.equal(body.state.approvalRef, 'APR-2026-001');
  assert.equal(body.state.unit, 'local-credits');
  assert.equal(body.state.totalCap, 1000);
  assert.equal(body.state.perRequestCap, 400);
  assert.equal(body.state.spent, 0);
  assert.equal(body.state.active, null);
  assert.equal(body.state.activeReserved, 0);
  assert.equal(body.state.remaining, 1000);
  assert.equal(body.state.canReserve, true);
  assert.equal(body.state.exceeded, false);
  assert.equal(body.state.events, 1);
  const events = ledgerLines(f.ledger);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], {
    v: 1,
    seq: 1,
    type: 'init',
    authority: 'local-only',
    approvalRef: 'APR-2026-001',
    unit: 'local-credits',
    totalCap: 1000,
    perRequestCap: 400,
  });
});

test('init refuses to re-initialize an existing ledger without changing its bytes', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  const before = readFileSync(f.ledger);
  const again = runCli(initArgs(f.ledger, { 'approval-ref': 'OTHER', 'total-cap': '5', 'per-request-cap': '5' }));
  expectRejected({ status: again.status, body: parseJson(again) }, 'LEDGER_EXISTS', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
});

test('status is read-only and matches pure replay of the ledger', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  const before = readFileSync(f.ledger);
  const mtimeBefore = statSync(f.ledger).mtimeMs;
  const first = status(f.ledger);
  assert.equal(first.status, 0);
  assert.equal(first.body.ok, true);
  assert.equal(first.body.command, 'status');
  assert.equal(first.body.authority, 'local-only');
  assert.deepEqual(readFileSync(f.ledger), before);
  assert.equal(statSync(f.ledger).mtimeMs, mtimeBefore);
  assert.equal(existsSync(`${f.ledger}.lock`), false);
  const replay = replayLedger(ledgerText(f.ledger));
  assert.equal(replay.ok, true);
  if (replay.ok) assert.deepEqual(first.body.state, replay.state);
  assert.deepEqual(status(f.ledger).body.state, first.body.state);
});

test('reserve reserves exactly the per-request cap and blocks a second active request', (t) => {
  const f = fixture(t);
  initLedger(f.ledger, { 'total-cap': '1000', 'per-request-cap': '400' });
  const first = reserve(f.ledger, 'req-1');
  assert.equal(first.status, 0);
  assert.equal(first.body.requestId, 'req-1');
  assert.equal(first.body.reserved, 400);
  assert.equal(first.body.remaining, 600);
  assert.equal(first.body.canReserve, false);
  assert.equal(first.body.state.active.requestId, 'req-1');
  assert.equal(first.body.state.activeReserved, 400);
  assert.equal(first.body.state.spent, 0);
  assert.equal(first.body.state.remaining, 600);
  assert.equal(first.body.state.canReserve, false);
  const bytesAfterReserve = readFileSync(f.ledger);
  const second = reserve(f.ledger, 'req-2');
  expectRejected(second, 'ACTIVE_REQUEST_EXISTS', 1);
  assert.equal(second.body.state.active.requestId, 'req-1');
  assert.equal(second.body.error.details.activeRequestId, 'req-1');
  assert.deepEqual(readFileSync(f.ledger), bytesAfterReserve);
  assert.equal(ledgerLines(f.ledger).length, 2);
  const st = status(f.ledger).body.state;
  assert.equal(st.active.requestId, 'req-1');
  assert.equal(st.activeReserved, 400);
});

test('reserve accepts the exact total boundary and reports zero remaining', (t) => {
  const f = fixture(t);
  initLedger(f.ledger, { 'total-cap': '500', 'per-request-cap': '500' });
  const first = reserve(f.ledger, 'req-1');
  assert.equal(first.status, 0);
  assert.equal(first.body.reserved, 500);
  assert.equal(first.body.remaining, 0);
  assert.equal(first.body.canReserve, false);
  assert.equal(first.body.state.canReserve, false);
  const settled = settle(f.ledger, 'req-1', ['--usage=500', '--complete']);
  assert.equal(settled.status, 0);
  assert.equal(settled.body.state.spent, 500);
  assert.equal(settled.body.state.remaining, 0);
  assert.equal(settled.body.state.canReserve, false);
  expectRejected(reserve(f.ledger, 'req-2'), 'INSUFFICIENT_REMAINING', 1);
});

test('reserve rejects when remaining is one below the per-request cap', (t) => {
  const f = fixture(t);
  initLedger(f.ledger, { 'total-cap': '799', 'per-request-cap': '400' });
  assert.equal(reserve(f.ledger, 'req-1').status, 0);
  assert.equal(settle(f.ledger, 'req-1', ['--usage=400', '--complete']).status, 0);
  const before = readFileSync(f.ledger);
  const stBefore = status(f.ledger).body.state;
  assert.equal(stBefore.remaining, 399);
  assert.equal(stBefore.canReserve, false);
  const denied = reserve(f.ledger, 'req-2');
  expectRejected(denied, 'INSUFFICIENT_REMAINING', 1);
  assert.equal(denied.body.error.details.remaining, 399);
  assert.equal(denied.body.state.active, null);
  assert.deepEqual(readFileSync(f.ledger), before);
});

test('reserve rejects duplicate request ids while active and after settlement', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  assert.equal(reserve(f.ledger, 'req-1').status, 0);
  const activeBytes = readFileSync(f.ledger);
  expectRejected(reserve(f.ledger, 'req-1'), 'DUPLICATE_REQUEST', 1);
  assert.deepEqual(readFileSync(f.ledger), activeBytes);
  assert.equal(settle(f.ledger, 'req-1', ['--usage=10', '--complete']).status, 0);
  const settledBytes = readFileSync(f.ledger);
  expectRejected(reserve(f.ledger, 'req-1'), 'DUPLICATE_REQUEST', 1);
  assert.deepEqual(readFileSync(f.ledger), settledBytes);
});

test('settle with complete and zero usage releases the whole reservation', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const done = settle(f.ledger, 'req-1', ['--usage=0', '--complete']);
  assert.equal(done.status, 0);
  assert.equal(done.body.ok, true);
  assert.equal(done.body.requestId, 'req-1');
  assert.equal(done.body.charged, 0);
  assert.equal(done.body.usage, 0);
  assert.equal(done.body.complete, true);
  assert.equal(done.body.incomplete, false);
  assert.equal(done.body.reason, 'complete-usage');
  assert.equal(done.body.exceeded, false);
  assert.equal(done.body.authority, 'local-only');
  assert.equal(done.body.state.spent, 0);
  assert.equal(done.body.state.active, null);
  assert.equal(done.body.state.activeReserved, 0);
  assert.equal(done.body.state.remaining, 1000);
  assert.equal(done.body.state.canReserve, true);
  const last = ledgerLines(f.ledger).at(-1)!;
  assert.equal(last.type, 'settle');
  assert.equal(last.charged, 0);
  assert.equal(last.reason, 'complete-usage');
});

test('settle with complete partial usage accumulates spend and releases the difference', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const done = settle(f.ledger, 'req-1', ['--usage=150', '--complete']);
  assert.equal(done.status, 0);
  assert.equal(done.body.charged, 150);
  assert.equal(done.body.state.spent, 150);
  assert.equal(done.body.state.active, null);
  assert.equal(done.body.state.remaining, 850);
  assert.equal(done.body.state.canReserve, true);
  assert.equal(reserve(f.ledger, 'req-2').status, 0);
  assert.equal(settle(f.ledger, 'req-2', ['--usage=250', '--complete']).body.state.spent, 400);
  const st = status(f.ledger).body.state;
  assert.equal(st.spent, 400);
  assert.equal(st.remaining, 600);
  assert.equal(st.events, 5);
});

test('settle with complete usage equal to the cap is not exceeded', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const done = settle(f.ledger, 'req-1', ['--usage=400', '--complete']);
  assert.equal(done.status, 0);
  assert.equal(done.body.charged, 400);
  assert.equal(done.body.exceeded, false);
  assert.equal(done.body.state.exceeded, false);
  assert.equal(done.body.state.spent, 400);
  assert.equal(done.body.state.canReserve, true);
});

test('settle without usage charges the full worst-case reservation and records the reason', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const done = settle(f.ledger, 'req-1', ['--complete']);
  assert.equal(done.status, 0);
  assert.equal(done.body.charged, 400);
  assert.equal(done.body.usage, null);
  assert.equal(done.body.complete, true);
  assert.equal(done.body.reason, 'usage-missing');
  assert.equal(done.body.exceeded, false);
  assert.equal(done.body.state.spent, 400);
  assert.equal(done.body.state.remaining, 600);
  assert.equal(done.body.state.active, null);
  assert.equal(done.body.authority, 'local-only');
});

test('settle without completion charges the full reservation even when valid usage is supplied', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const done = settle(f.ledger, 'req-1', ['--usage=25']);
  assert.equal(done.status, 0);
  assert.equal(done.body.charged, 400);
  assert.equal(done.body.usage, 25);
  assert.equal(done.body.complete, false);
  assert.equal(done.body.incomplete, false);
  assert.equal(done.body.reason, 'completion-missing');
  assert.equal(done.body.state.spent, 400);
  assert.equal(done.body.exceeded, false);
});

test('settle with explicit incomplete charges the full reservation', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const done = settle(f.ledger, 'req-1', ['--usage=25', '--incomplete']);
  assert.equal(done.status, 0);
  assert.equal(done.body.charged, 400);
  assert.equal(done.body.usage, 25);
  assert.equal(done.body.complete, false);
  assert.equal(done.body.incomplete, true);
  assert.equal(done.body.reason, 'incomplete');
  assert.equal(done.body.state.spent, 400);
});

test('settle with neither completion nor usage charges the full reservation', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const done = settle(f.ledger, 'req-1');
  assert.equal(done.status, 0);
  assert.equal(done.body.charged, 400);
  assert.equal(done.body.usage, null);
  assert.equal(done.body.complete, false);
  assert.equal(done.body.reason, 'completion-and-usage-missing');
  assert.equal(done.body.state.spent, 400);
  assert.equal(done.body.exceeded, false);
});

test('settle with usage above the cap records actual spend, marks exceeded and blocks later reserves', (t) => {
  const f = fixture(t);
  initLedger(f.ledger, { 'total-cap': '100', 'per-request-cap': '50' });
  assert.equal(reserve(f.ledger, 'req-1').status, 0);
  const done = settle(f.ledger, 'req-1', ['--usage=80', '--complete']);
  assert.equal(done.status, 0, JSON.stringify(done.body));
  assert.equal(done.body.ok, true);
  assert.equal(done.body.charged, 80);
  assert.equal(done.body.usage, 80);
  assert.equal(done.body.exceeded, true);
  assert.equal(done.body.reason, 'complete-usage');
  assert.equal(done.body.state.spent, 80);
  assert.equal(done.body.state.remaining, 20);
  assert.equal(done.body.state.exceeded, true);
  assert.equal(done.body.state.canReserve, false);
  const last = ledgerLines(f.ledger).at(-1)!;
  assert.equal(last.charged, 80);
  assert.equal(last.exceeded, true);
  const before = readFileSync(f.ledger);
  const denied = reserve(f.ledger, 'req-2');
  expectRejected(denied, 'EXCEEDED', 1);
  assert.equal(denied.body.state.exceeded, true);
  assert.deepEqual(readFileSync(f.ledger), before);
});

test('settle rejects invalid usage values without changing the ledger', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const before = readFileSync(f.ledger);
  for (const bad of ['-1', '1.5', 'abc', '', '+5', '01', '1e2', '9007199254740993']) {
    const result = settle(f.ledger, 'req-1', [`--usage=${bad}`, '--complete']);
    expectRejected(result, 'INVALID_USAGE', 2);
    assert.deepEqual(readFileSync(f.ledger), before);
  }
  const st = status(f.ledger).body.state;
  assert.equal(st.active.requestId, 'req-1');
  assert.equal(st.spent, 0);
});

test('settle rejects when there is no active request or the request is not active', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  const before = readFileSync(f.ledger);
  expectRejected(settle(f.ledger, 'req-1', ['--usage=10', '--complete']), 'NO_ACTIVE_REQUEST', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
  assert.equal(reserve(f.ledger, 'req-1').status, 0);
  const activeBytes = readFileSync(f.ledger);
  expectRejected(settle(f.ledger, 'req-2', ['--usage=10', '--complete']), 'REQUEST_NOT_ACTIVE', 1);
  assert.deepEqual(readFileSync(f.ledger), activeBytes);
  assert.equal(status(f.ledger).body.state.active.requestId, 'req-1');
});

test('repeating the same settle is idempotent and never charges twice', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  assert.equal(reserve(f.ledger, 'req-1').status, 0);
  const first = settle(f.ledger, 'req-1', ['--usage=100', '--complete']);
  assert.equal(first.status, 0);
  assert.equal(first.body.idempotent, false);
  const afterFirst = readFileSync(f.ledger);
  const repeat = settle(f.ledger, 'req-1', ['--usage=100', '--complete']);
  assert.equal(repeat.status, 0);
  assert.equal(repeat.body.ok, true);
  assert.equal(repeat.body.idempotent, true);
  assert.equal(repeat.body.charged, 100);
  assert.equal(repeat.body.state.spent, 100);
  assert.deepEqual(readFileSync(f.ledger), afterFirst);
  assert.equal(reserve(f.ledger, 'req-2').status, 0);
  const withNewActive = readFileSync(f.ledger);
  const repeatAgain = settle(f.ledger, 'req-1', ['--usage=100', '--complete']);
  assert.equal(repeatAgain.status, 0);
  assert.equal(repeatAgain.body.idempotent, true);
  assert.equal(repeatAgain.body.state.active.requestId, 'req-2');
  assert.equal(repeatAgain.body.state.spent, 100);
  assert.deepEqual(readFileSync(f.ledger), withNewActive);
});

test('a conflicting repeat of settle is rejected without changing state', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  assert.equal(settle(f.ledger, 'req-1', ['--usage=100', '--complete']).status, 0);
  const before = readFileSync(f.ledger);
  expectRejected(settle(f.ledger, 'req-1', ['--usage=150', '--complete']), 'SETTLE_CONFLICT', 1);
  expectRejected(settle(f.ledger, 'req-1', ['--usage=100']), 'SETTLE_CONFLICT', 1);
  expectRejected(settle(f.ledger, 'req-1', ['--incomplete']), 'SETTLE_CONFLICT', 1);
  expectRejected(settle(f.ledger, 'req-1'), 'SETTLE_CONFLICT', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
  assert.equal(status(f.ledger).body.state.spent, 100);
});

test('settle rejects conflicting flags and missing ledgers without creating state', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  reserve(f.ledger, 'req-1');
  const before = readFileSync(f.ledger);
  const both = settle(f.ledger, 'req-1', ['--complete', '--incomplete']);
  expectRejected(both, 'INVALID_ARGUMENT', 2);
  expectRejected(settle(f.ledger, 'req-1', ['--complete=false']), 'INVALID_ARGUMENT', 2);
  assert.deepEqual(readFileSync(f.ledger), before);
  const missing = join(f.dir, 'missing.jsonl');
  expectRejected(status(missing), 'LEDGER_NOT_FOUND', 2);
  expectRejected(reserve(missing, 'req-x'), 'LEDGER_NOT_FOUND', 2);
  expectRejected(settle(missing, 'req-x'), 'LEDGER_NOT_FOUND', 2);
  assert.equal(existsSync(missing), false);
});

test('restart replay reconstructs the same state without re-reserving or double charging', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  assert.equal(reserve(f.ledger, 'req-1').status, 0);
  assert.equal(settle(f.ledger, 'req-1', ['--usage=250', '--complete']).status, 0);
  assert.equal(reserve(f.ledger, 'req-2').status, 0);
  const worst = settle(f.ledger, 'req-2', ['--complete']);
  assert.equal(worst.status, 0);
  const expected = worst.body.state;
  const fresh = status(f.ledger);
  assert.equal(fresh.status, 0);
  assert.deepEqual(fresh.body.state, expected);
  const replay = replayLedger(ledgerText(f.ledger));
  assert.equal(replay.ok, true);
  if (replay.ok) {
    assert.deepEqual(replay.state, expected);
    assert.equal(replay.state.spent, 650);
    assert.equal(replay.state.events, 5);
    assert.equal(replay.state.active, null);
    assert.deepEqual(replay.state.requestIds, ['req-1', 'req-2']);
  }
  assert.equal(ledgerLines(f.ledger).length, 5);
  const again = status(f.ledger);
  assert.deepEqual(again.body.state, expected);
  assert.equal(ledgerLines(f.ledger).length, 5);
});

test('zero-byte ledger fails closed without repair or new events', (t) => {
  const f = fixture(t);
  writeFileSync(f.ledger, '');
  expectRejected(status(f.ledger), 'LEDGER_EMPTY', 1);
  expectRejected(reserve(f.ledger, 'req-1'), 'LEDGER_EMPTY', 1);
  expectRejected(settle(f.ledger, 'req-1'), 'LEDGER_EMPTY', 1);
  assert.equal(readFileSync(f.ledger, 'utf8'), '');
});

test('truncated ledger fails closed without truncation, repair or append', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  assert.equal(reserve(f.ledger, 'req-1').status, 0);
  appendFileSync(f.ledger, '{"v":1,"seq":3,"type":"set');
  const before = readFileSync(f.ledger);
  expectRejected(status(f.ledger), 'LEDGER_TRUNCATED', 1);
  expectRejected(reserve(f.ledger, 'req-2'), 'LEDGER_TRUNCATED', 1);
  expectRejected(settle(f.ledger, 'req-1', ['--usage=1', '--complete']), 'LEDGER_TRUNCATED', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
});

test('malformed JSON line fails closed with its line number', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  appendFileSync(f.ledger, 'not-json\n');
  const before = readFileSync(f.ledger);
  const st = status(f.ledger);
  expectRejected(st, 'LEDGER_BAD_JSON', 1);
  assert.equal(st.body.error.line, 2);
  expectRejected(reserve(f.ledger, 'req-1'), 'LEDGER_BAD_JSON', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
});

test('missing header fails closed', (t) => {
  const f = fixture(t);
  const reserveLine = { v: 1, seq: 1, type: 'reserve', requestId: 'req-1', reserved: 50 };
  writeFileSync(f.ledger, `${JSON.stringify(reserveLine)}\n`);
  const before = readFileSync(f.ledger);
  expectRejected(status(f.ledger), 'MISSING_HEADER', 1);
  expectRejected(reserve(f.ledger, 'req-2'), 'MISSING_HEADER', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
});

test('unknown event type, unknown version and unexpected fields fail closed', (t) => {
  const f = fixture(t);
  const header = {
    v: 1, seq: 1, type: 'init', authority: 'local-only', approvalRef: 'A', unit: 'u', totalCap: 100, perRequestCap: 50,
  };
  writeFileSync(f.ledger, `${JSON.stringify(header)}\n${JSON.stringify({ v: 1, seq: 2, type: 'recharge' })}\n`);
  let before = readFileSync(f.ledger);
  expectRejected(status(f.ledger), 'UNKNOWN_EVENT', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
  writeFileSync(f.ledger, `${JSON.stringify({ ...header, v: 2 })}\n`);
  before = readFileSync(f.ledger);
  expectRejected(status(f.ledger), 'UNKNOWN_VERSION', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
  writeFileSync(f.ledger, `${JSON.stringify(header)}\n${JSON.stringify({ v: 1, seq: 2, type: 'reserve', requestId: 'r', reserved: 50, extra: true })}\n`);
  before = readFileSync(f.ledger);
  expectRejected(status(f.ledger), 'LEDGER_INVALID_EVENT', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
  writeFileSync(f.ledger, `${JSON.stringify(header)}\n${JSON.stringify({ v: 1, seq: 2, type: 'reserve', requestId: 'r', reserved: 49 })}\n`);
  before = readFileSync(f.ledger);
  expectRejected(status(f.ledger), 'LEDGER_CONFLICT', 1);
  assert.deepEqual(readFileSync(f.ledger), before);
});

test('conflicting duplicate events fail closed and are never skipped', (t) => {
  const f = fixture(t);
  const header = {
    v: 1, seq: 1, type: 'init', authority: 'local-only', approvalRef: 'A', unit: 'u', totalCap: 200, perRequestCap: 100,
  };
  const reserveA = { v: 1, seq: 2, type: 'reserve', requestId: 'a', reserved: 100 };
  const reserveB = { v: 1, seq: 2, type: 'reserve', requestId: 'b', reserved: 100 };
  const settleA = { v: 1, seq: 3, type: 'settle', requestId: 'a', usage: 10, complete: true, incomplete: false, charged: 10, reason: 'complete-usage', exceeded: false };
  const settleA2 = { v: 1, seq: 4, type: 'settle', requestId: 'a', usage: 10, complete: true, incomplete: false, charged: 10, reason: 'complete-usage', exceeded: false };
  const reserveAfterFull = { v: 1, seq: 4, type: 'reserve', requestId: 'c', reserved: 100 };
  const linesCases: Json[][] = [
    [header, header],
    [header, reserveA, reserveB],
    [header, reserveA, reserveA],
    [header, reserveA, settleA, settleA2],
    [header, reserveA, { ...settleA, charged: 50 }],
    [header, reserveA, settleA, reserveAfterFull, { ...reserveAfterFull, seq: 5, requestId: 'd' }],
    [header, { ...reserveA, seq: 3 }, { ...reserveB, seq: 4 }],
    [header, settleA],
  ];
  for (const events of linesCases) {
    writeFileSync(f.ledger, events.map((event) => `${JSON.stringify(event)}\n`).join(''));
    const before = readFileSync(f.ledger);
    const result = status(f.ledger);
    assert.equal(result.status, 1, JSON.stringify({ events, body: result.body }));
    assert.equal(result.body.ok, false);
    assert.match(String(result.body.error.code), /^LEDGER_(CONFLICT|INVALID_EVENT)$/);
    expectRejected(reserve(f.ledger, 'zzz'), String(result.body.error.code), 1);
    assert.deepEqual(readFileSync(f.ledger), before);
  }
});

function writeFsyncPreload(dir: string): string {
  const file = join(dir, 'fail-fsync.mjs');
  writeFileSync(file, [
    "import { syncBuiltinESMExports } from 'node:module';",
    "import fs from 'node:fs';",
    "const original = fs.fsyncSync;",
    "fs.fsyncSync = function (fd, ...rest) {",
    "  if (process.env.PF_FAIL_FSYNC === '1') {",
    "    const error = new Error('injected fsync failure for test');",
    "    error.code = 'EIO';",
    "    throw error;",
    "  }",
    "  return original.call(fs, fd, ...rest);",
    "};",
    "syncBuiltinESMExports();",
  ].join('\n'));
  return file;
}

test('fsync failure is reported and leaves the ledger unchanged (init, reserve, settle)', (t) => {
  const f = fixture(t);
  const preload = writeFsyncPreload(f.dir);
  const failEnv: NodeJS.ProcessEnv = { ...process.env, PF_FAIL_FSYNC: '1' };
  const failInit = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, CLI, ...initArgs(f.ledger)], { cwd: ROOT, encoding: 'utf8', env: failEnv });
  const failInitBody = parseJson({ status: failInit.status, stdout: failInit.stdout, stderr: failInit.stderr });
  assert.notEqual(failInit.status, 0);
  assert.equal(failInitBody.ok, false);
  assert.equal(failInitBody.error.code, 'LEDGER_FSYNC_FAILED');
  assert.equal(existsSync(f.ledger), false);
  initLedger(f.ledger);
  const base = readFileSync(f.ledger);
  const failReserve = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, CLI, 'reserve', `--ledger=${f.ledger}`, '--request=req-1', '--json'], { cwd: ROOT, encoding: 'utf8', env: failEnv });
  const frBody = parseJson({ status: failReserve.status, stdout: failReserve.stdout, stderr: failReserve.stderr });
  assert.equal(failReserve.status, 1, JSON.stringify(frBody));
  assert.equal(frBody.ok, false);
  assert.equal(frBody.error.code, 'LEDGER_FSYNC_FAILED');
  assert.equal(frBody.error.details.rolledBack, true);
  assert.deepEqual(readFileSync(f.ledger), base);
  assert.equal(status(f.ledger).body.state.active, null);
  assert.equal(reserve(f.ledger, 'req-1').status, 0);
  const activeBytes = readFileSync(f.ledger);
  const failSettle = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, CLI, 'settle', `--ledger=${f.ledger}`, '--request=req-1', '--usage=10', '--complete', '--json'], { cwd: ROOT, encoding: 'utf8', env: failEnv });
  const fsBody = parseJson({ status: failSettle.status, stdout: failSettle.stdout, stderr: failSettle.stderr });
  assert.equal(failSettle.status, 1, JSON.stringify(fsBody));
  assert.equal(fsBody.error.code, 'LEDGER_FSYNC_FAILED');
  assert.equal(fsBody.error.details.rolledBack, true);
  assert.deepEqual(readFileSync(f.ledger), activeBytes);
  assert.equal(status(f.ledger).body.state.active.requestId, 'req-1');
  assert.equal(settle(f.ledger, 'req-1', ['--usage=10', '--complete']).status, 0);
  assert.equal(status(f.ledger).body.state.spent, 10);
});

test('two concurrent reserve processes allow exactly one active request', async (t) => {
  const f = fixture(t);
  initLedger(f.ledger, { 'total-cap': '1000', 'per-request-cap': '400' });
  function spawnReserve(requestId: string) {
    return new Promise<{ requestId: string; status: number | null; body: Json; stderr: string }>((resolvePromise, rejectPromise) => {
      const child = spawn(process.execPath, [CLI, 'reserve', `--ledger=${f.ledger}`, `--request=${requestId}`, '--json'], { cwd: ROOT });
      let stdout = '';
      let stderr = '';
      child.stdout.setEncoding('utf8');
      child.stderr.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => { stdout += chunk; });
      child.stderr.on('data', (chunk: string) => { stderr += chunk; });
      child.on('error', rejectPromise);
      child.on('close', (status) => {
        try {
          resolvePromise({ requestId, status, body: JSON.parse(stdout) as Json, stderr });
        } catch (error) {
          rejectPromise(new Error(`child ${requestId} produced non-JSON (${status}): ${stdout} / ${stderr}: ${String(error)}`));
        }
      });
    });
  }
  const results = await Promise.all([spawnReserve('req-a'), spawnReserve('req-b')]);
  const winners = results.filter((result) => result.status === 0);
  const losers = results.filter((result) => result.status !== 0);
  assert.equal(winners.length, 1, JSON.stringify(results));
  assert.equal(losers.length, 1, JSON.stringify(results));
  assert.equal(winners[0].body.ok, true);
  assert.equal(losers[0].status, 1);
  assert.equal(losers[0].body.ok, false);
  assert.equal(losers[0].body.error.code, 'ACTIVE_REQUEST_EXISTS');
  const lines = ledgerLines(f.ledger);
  assert.equal(lines.length, 2);
  assert.equal(lines.filter((line) => line.type === 'reserve').length, 1);
  assert.equal(lines[1].requestId, winners[0].requestId);
  const st = status(f.ledger);
  assert.equal(st.status, 0);
  assert.equal(st.body.state.active.requestId, winners[0].requestId);
  assert.equal(st.body.state.activeReserved, 400);
  assert.equal(st.body.state.events, 2);
  assert.equal(existsSync(`${f.ledger}.lock`), false);
});

test('budget gate sources expose no forwarding entrypoint, env fallback or default cap', () => {
  const coreSource = readFileSync(CORE, 'utf8');
  const toolSource = readFileSync(CLI, 'utf8');
  for (const source of [coreSource, toolSource]) {
    assert.doesNotMatch(source, /['"]node:(child_process|http|https|net|tls|dgram|worker_threads)['"]/);
    assert.doesNotMatch(source, /['"](child_process|http|https|net|tls|dgram)['"]/);
    assert.doesNotMatch(source, /\b(spawn|spawnSync|execFile|execFileSync|execSync|fork)\s*\(/);
    assert.doesNotMatch(source, /\bfetch\s*\(/);
    assert.doesNotMatch(source, /process\.env/);
    assert.doesNotMatch(source, /DEFAULT_(TOTAL|PER_REQUEST)_CAP/);
  }
  assert.match(coreSource, /authority: 'local-only'|BUDGET_AUTHORITY = 'local-only'/);
});

test('fake executor hook is never invoked for rejected reservations', (t) => {
  const f = fixture(t);
  initLedger(f.ledger, { 'total-cap': '800', 'per-request-cap': '400' });
  let forwarded = 0;
  const executorHook = () => { forwarded += 1; return forwarded; };
  function guardedAttempt(requestId: string): Json {
    const result = reserve(f.ledger, requestId);
    if (result.status === 0 && result.body.ok === true) executorHook();
    return result.body;
  }
  assert.equal(guardedAttempt('req-1').ok, true);
  assert.equal(forwarded, 1);
  for (const requestId of ['req-2', 'req-1', 'req-3']) {
    const rejected = guardedAttempt(requestId);
    assert.equal(rejected.ok, false);
  }
  assert.equal(forwarded, 1);
  assert.equal(status(f.ledger).body.state.active.requestId, 'req-1');
  assert.equal(settle(f.ledger, 'req-1', ['--usage=400', '--complete']).status, 0);
  assert.equal(guardedAttempt('req-1').ok, false);
  assert.equal(forwarded, 1);
  assert.equal(guardedAttempt('req-4').ok, true);
  assert.equal(forwarded, 2);
  assert.equal(settle(f.ledger, 'req-4', ['--usage=900', '--complete']).body.state.exceeded, true);
  const bytesBefore = readFileSync(f.ledger);
  assert.equal(guardedAttempt('req-5').ok, false);
  assert.equal(forwarded, 2);
  assert.deepEqual(readFileSync(f.ledger), bytesBefore);
});

test('unknown commands, reset/recharge, missing flags and stray arguments exit 2 without stack traces', (t) => {
  const f = fixture(t);
  initLedger(f.ledger);
  const before = readFileSync(f.ledger);
  const noArgs = runCli([]);
  assert.equal(noArgs.status, 2);
  assert.match(noArgs.stderr, /INVALID_ARGUMENT/);
  for (const args of [
    ['reset', `--ledger=${f.ledger}`, '--json'],
    ['recharge', `--ledger=${f.ledger}`, '--json'],
    ['execute', `--ledger=${f.ledger}`, '--json'],
    ['reserve', `--ledger=${f.ledger}`, '--json'],
    ['reserve', `--ledger=${f.ledger}`, '--request=r1', '--bogus=1', '--json'],
    ['status', `--ledger=${f.ledger}`, 'extra', '--json'],
    ['settle', `--ledger=${f.ledger}`, '--request=r1', '--usage=-1', '--json'],
  ]) {
    const result = runCli(args);
    const body = parseJson(result);
    assert.equal(result.status, 2, JSON.stringify({ args, body }));
    assert.equal(body.ok, false);
    assert.equal(result.stderr.includes('at '), false);
  }
  assert.deepEqual(readFileSync(f.ledger), before);
  const human = runCli(['status', '--ledger', f.ledger]);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.match(human.stderr, /error\[/);
  assert.equal(human.stderr.includes('    at '), false);
});

test('human-readable success and error modes stay stackless and non-zero on rejection', (t) => {
  const f = fixture(t);
  const initHuman = runCli(['init', `--ledger=${f.ledger}`, '--approval-ref=A', '--total-cap=100', '--per-request-cap=50', '--unit=u']);
  assert.equal(initHuman.status, 0, initHuman.stderr);
  const reserveHuman = runCli(['reserve', `--ledger=${f.ledger}`, '--request=r1']);
  assert.equal(reserveHuman.status, 0, reserveHuman.stderr);
  const deniedHuman = runCli(['reserve', `--ledger=${f.ledger}`, '--request=r2']);
  assert.equal(deniedHuman.status, 1);
  assert.match(deniedHuman.stderr, /ACTIVE_REQUEST_EXISTS/);
  assert.equal(deniedHuman.stderr.includes('    at '), false);
});
