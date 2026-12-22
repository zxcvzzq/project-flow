import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decide, haltState, validateObservation, validateState } from '../src/core/run-continue.ts';
import type { ContinueDecision, ObservationSignals, RunContinueState, Usage } from '../src/core/run-continue.ts';

type AnyRecord = Record<string, any>;
const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TEST_DIR, '..');
const TOOL_PATH = join(ROOT, 'src/tools/run-continue.ts');
const CORE_PATH = join(ROOT, 'src/core/run-continue.ts');

function signals(patch: Partial<ObservationSignals> = {}): ObservationSignals {
  return { quota: false, auth: false, timeout: false, budgetCutoff: false, hardCap: false, budgetGate: 'allowed', ...patch };
}

function usage(patch: Partial<Usage> = {}): Usage {
  return { elapsedMs: 500, tokens: 50, turns: 1, ...patch };
}

function baseState(patch: AnyRecord = {}): AnyRecord {
  return {
    schemaVersion: 1,
    sampleId: 'sample-1',
    attemptId: 'attempt-1',
    sessionId: 'native-session-1',
    continuationCount: 0,
    used: { elapsedMs: 1000, tokens: 100, turns: 1 },
    caps: { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 },
    continuationLog: [],
    halted: false,
    haltReason: null,
    ...patch,
  };
}

function baseObservation(patch: AnyRecord = {}): AnyRecord {
  return {
    schemaVersion: 1,
    exitCode: 0,
    completion: 'incomplete',
    output: 'truncated',
    signals: signals(),
    sessionId: 'native-session-1',
    usage: usage(),
    ...patch,
  };
}

function decideOk(state: AnyRecord, observation: AnyRecord): ContinueDecision {
  return decide(state, observation) as ContinueDecision;
}

// ---------------------------------------------------------------------------
// C2: complete classification
// ---------------------------------------------------------------------------

test('C2: success needs exitCode 0, completion complete and a complete valid output', () => {
  const d = decideOk(baseState(), baseObservation({ completion: 'complete', output: 'complete' }));
  assert.equal(d.classification, 'success');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'SUCCESS_COMPLETE');
  assert.equal(d.sameSession, false);
  assert.equal('nextState' in d, false);
});

test('C2: output_truncated requires explicit output=truncated and never follows from exit0 or missing fields', () => {
  const d = decideOk(baseState(), baseObservation());
  assert.equal(d.classification, 'output_truncated');
  assert.equal(d.action, 'continue_same_session');
  // exit 0 alone is not truncation
  const notTruncated = decideOk(baseState(), baseObservation({ completion: 'incomplete', output: 'unknown' }));
  assert.notEqual(notTruncated.classification, 'output_truncated');
  assert.equal(notTruncated.action, 'stop');
  // missing completion with explicit truncation cannot continue
  const missingCompletion = decideOk(baseState(), baseObservation({ completion: 'missing' }));
  assert.equal(missingCompletion.action, 'stop');
  assert.equal(missingCompletion.reason, 'COMPLETION_UNKNOWN');
});

test('C2: format_invalid is classified and stopped', () => {
  const d = decideOk(baseState(), baseObservation({ completion: 'incomplete', output: 'invalid-format' }));
  assert.equal(d.classification, 'format_invalid');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'FORMAT_INVALID');
});

test('C2: progress_only is classified and stopped', () => {
  const d = decideOk(baseState(), baseObservation({ completion: 'incomplete', output: 'progress-only' }));
  assert.equal(d.classification, 'progress_only');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'PROGRESS_ONLY');
});

test('C2: budget_cutoff from hardCap signal', () => {
  const d = decideOk(baseState(), baseObservation({ signals: signals({ hardCap: true }) }));
  assert.equal(d.classification, 'budget_cutoff');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'HARD_CAP');
});

test('C2: budget_cutoff from budgetCutoff signal', () => {
  const d = decideOk(baseState(), baseObservation({ signals: signals({ budgetCutoff: true }) }));
  assert.equal(d.classification, 'budget_cutoff');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'BUDGET_CUTOFF');
});

test('C2: budget_cutoff from a denied pre-request budget gate', () => {
  const d = decideOk(baseState(), baseObservation({ signals: signals({ budgetGate: 'denied' }) }));
  assert.equal(d.classification, 'budget_cutoff');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'BUDGET_GATE_DENIED');
});

test('C2: budget_cutoff when used+delta reaches or exceeds a time/token/turn cap', () => {
  for (const dimension of ['elapsedMs', 'tokens', 'turns'] as const) {
    const caps: AnyRecord = { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 };
    const used: AnyRecord = { elapsedMs: 1000, tokens: 100, turns: 1 };
    const delta: AnyRecord = { elapsedMs: 500, tokens: 50, turns: 1 };
    caps[dimension] = used[dimension] + delta[dimension];
    const d = decideOk(baseState({ used, caps }), baseObservation({ usage: delta }));
    assert.equal(d.classification, 'budget_cutoff', dimension);
    assert.equal(d.action, 'stop', dimension);
    assert.equal(d.reason, 'LIMIT_REACHED', dimension);
  }
});

test('C2: budget_cutoff when already-stored usage is at cap even if this delta is unknown', () => {
  const caps = { elapsedMs: 1000, tokens: 10000, turns: 10, maxContinuations: 3 };
  const used = { elapsedMs: 1000, tokens: 100, turns: 1 };
  const d = decideOk(baseState({ used, caps }), baseObservation({ usage: usage({ elapsedMs: null }) }));
  assert.equal(d.classification, 'budget_cutoff');
  assert.equal(d.reason, 'LIMIT_REACHED');
  assert.equal(d.action, 'stop');
});

test('C2: quota_error is classified and stopped', () => {
  const d = decideOk(baseState(), baseObservation({ signals: signals({ quota: true }) }));
  assert.equal(d.classification, 'quota_error');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'QUOTA_ERROR');
});

test('C2: auth_error is classified and stopped', () => {
  const d = decideOk(baseState(), baseObservation({ signals: signals({ auth: true }) }));
  assert.equal(d.classification, 'auth_error');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'AUTH_ERROR');
});

test('C2: timeout is classified and stopped', () => {
  const d = decideOk(baseState(), baseObservation({ signals: signals({ timeout: true }) }));
  assert.equal(d.classification, 'timeout');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'TIMEOUT');
});

test('C2: failed is a nonzero exit with no listed signal', () => {
  const d = decideOk(baseState(), baseObservation({ exitCode: 1, completion: 'incomplete', output: 'unknown' }));
  assert.equal(d.classification, 'failed');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'FAILED');
});

test('C2: unknown on wrong exitCode type, missing field, unknown enum and contradiction', () => {
  const wrongType = decideOk(baseState(), baseObservation({ exitCode: '0' }));
  assert.equal(wrongType.classification, 'unknown');
  assert.equal(wrongType.action, 'stop');
  assert.equal(wrongType.reason, 'UNKNOWN');

  const missing = baseObservation();
  delete missing.output;
  const missingField = decideOk(baseState(), missing);
  assert.equal(missingField.classification, 'unknown');
  assert.equal(missingField.action, 'stop');

  const unknownEnum = decideOk(baseState(), baseObservation({ output: 'partially-finished' }));
  assert.equal(unknownEnum.classification, 'unknown');
  assert.equal(unknownEnum.action, 'stop');

  const contradiction = decideOk(baseState(), baseObservation({ completion: 'complete', output: 'truncated' }));
  assert.equal(contradiction.classification, 'unknown');
  assert.equal(contradiction.action, 'stop');
});

test('C2: unknown when the state is malformed (missing ids or usage)', () => {
  const noSample = baseState();
  delete noSample.sampleId;
  const d1 = decideOk(noSample, baseObservation());
  assert.equal(d1.classification, 'unknown');
  assert.equal(d1.action, 'stop');
  const badUsage = decideOk(baseState({ used: { elapsedMs: -1, tokens: 1, turns: 1 } }), baseObservation());
  assert.equal(badUsage.classification, 'unknown');
  assert.equal(badUsage.action, 'stop');
});

test('C2: quota/auth/timeout/hard-cap/budget signals outrank explicit output truncation', () => {
  const cases: Array<[Partial<ObservationSignals>, string, string]> = [
    [{ quota: true }, 'quota_error', 'QUOTA_ERROR'],
    [{ auth: true }, 'auth_error', 'AUTH_ERROR'],
    [{ timeout: true }, 'timeout', 'TIMEOUT'],
    [{ hardCap: true }, 'budget_cutoff', 'HARD_CAP'],
    [{ budgetCutoff: true }, 'budget_cutoff', 'BUDGET_CUTOFF'],
    [{ budgetGate: 'denied' }, 'budget_cutoff', 'BUDGET_GATE_DENIED'],
  ];
  for (const [signalPatch, classification, reason] of cases) {
    const d = decideOk(baseState(), baseObservation({ signals: signals(signalPatch) }));
    assert.equal(d.classification, classification, JSON.stringify(signalPatch));
    assert.equal(d.action, 'stop', JSON.stringify(signalPatch));
    assert.equal(d.reason, reason, JSON.stringify(signalPatch));
  }
});

test('C2: nonzero exit with truncated output is not continued', () => {
  const d = decideOk(baseState(), baseObservation({ exitCode: 1 }));
  assert.equal(d.classification, 'failed');
  assert.equal(d.action, 'stop');
});

test('C2: unknown exitCode with truncated output is unknown and stopped', () => {
  const d = decideOk(baseState(), baseObservation({ exitCode: null }));
  assert.equal(d.classification, 'unknown');
  assert.equal(d.action, 'stop');
});

// ---------------------------------------------------------------------------
// C3: continuation only in the same native session/attempt/sample
// ---------------------------------------------------------------------------

test('C3: truncated output continues in the same session without resetting attempts', () => {
  const state = baseState();
  const before = structuredClone(state);
  const d = decideOk(state, baseObservation());
  assert.equal(d.action, 'continue_same_session');
  assert.equal(d.reason, 'OUTPUT_TRUNCATED_SAME_SESSION');
  assert.equal(d.sameSession, true);
  assert.equal(d.sampleId, 'sample-1');
  assert.equal(d.attemptId, 'attempt-1');
  assert.equal(d.sessionId, 'native-session-1');
  assert.equal(d.continuationCount, 1);
  assert.deepEqual(d.used, { elapsedMs: 1500, tokens: 150, turns: 2 });
  assert.deepEqual(d.caps, before.caps);
  const next = d.nextState as RunContinueState;
  assert.equal(next.sampleId, 'sample-1');
  assert.equal(next.attemptId, 'attempt-1');
  assert.equal(next.sessionId, 'native-session-1');
  assert.equal(next.continuationCount, 1);
  assert.deepEqual(next.used, { elapsedMs: 1500, tokens: 150, turns: 2 });
  assert.deepEqual(next.caps, before.caps);
  assert.equal(next.halted, false);
  assert.equal(next.continuationLog.length, 1);
  const entry = next.continuationLog[0] as AnyRecord;
  assert.equal(entry.reason, 'OUTPUT_TRUNCATED_SAME_SESSION');
  assert.equal(entry.classification, 'output_truncated');
  assert.deepEqual(entry.caps, before.caps);
  assert.deepEqual(entry.used, { elapsedMs: 1500, tokens: 150, turns: 2 });
  // input is not mutated
  assert.deepEqual(state, before);
  // nextState can be decided again
  const second = decide(next, baseObservation());
  assert.equal(second.action, 'continue_same_session');
  assert.equal(second.continuationCount, 2);
  assert.deepEqual(second.used, { elapsedMs: 2000, tokens: 200, turns: 3 });
});

test('C3: progress_only, format_invalid and unknown never continue', () => {
  for (const [output, classification] of [['progress-only', 'progress_only'], ['invalid-format', 'format_invalid'], ['unknown', 'unknown']] as const) {
    const d = decideOk(baseState(), baseObservation({ output }));
    assert.equal(d.classification, classification);
    assert.equal(d.action, 'stop');
    assert.equal('nextState' in d, false);
  }
});

test('C3: missing, empty or mismatched native session stops with SESSION_UNVERIFIED', () => {
  const cases: AnyRecord[] = [
    { state: baseState({ sessionId: null }), observation: baseObservation() },
    { state: baseState(), observation: baseObservation({ sessionId: null }) },
    { state: baseState({ sessionId: '   ' }), observation: baseObservation() },
    { state: baseState(), observation: baseObservation({ sessionId: 'other-session' }) },
    { state: baseState({ sessionId: '' }), observation: baseObservation({ sessionId: '' }) },
  ];
  for (const item of cases) {
    const d = decideOk(item.state, item.observation);
    assert.equal(d.classification, 'output_truncated');
    assert.equal(d.action, 'stop');
    assert.equal(d.reason, 'SESSION_UNVERIFIED');
    assert.equal(d.sameSession, false);
  }
});

test('C3: continuationCount at/over maxContinuations stops with LIMIT_REACHED and stays stopped', () => {
  for (const count of [3, 4]) {
    const state = baseState({ continuationCount: count, caps: { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 } });
    const d = decideOk(state, baseObservation());
    assert.equal(d.action, 'stop');
    assert.equal(d.reason, 'LIMIT_REACHED');
    assert.equal(d.classification, 'budget_cutoff');
    assert.equal(d.continuationCount, count);
    assert.equal('nextState' in d, false);
  }
});

test('C3: continuationCount one below max still continues', () => {
  const state = baseState({ continuationCount: 2, caps: { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 } });
  const d = decideOk(state, baseObservation());
  assert.equal(d.action, 'continue_same_session');
  assert.equal(d.continuationCount, 3);
});

test('C3: unknown cumulative used, unknown delta or unknown caps stop with CAP_UNKNOWN', () => {
  const cases: AnyRecord[] = [
    { state: baseState({ used: { elapsedMs: null, tokens: 100, turns: 1 } }), observation: baseObservation(), reason: 'CAP_UNKNOWN' },
    { state: baseState(), observation: baseObservation({ usage: usage({ tokens: null }) }), reason: 'CAP_UNKNOWN' },
    { state: baseState({ caps: { elapsedMs: 60000, tokens: null, turns: 10, maxContinuations: 3 } }), observation: baseObservation(), reason: 'CAP_UNKNOWN' },
    { state: baseState({ caps: { elapsedMs: null, tokens: null, turns: null, maxContinuations: null } }), observation: baseObservation(), reason: 'CAP_UNKNOWN' },
  ];
  for (const item of cases) {
    const d = decideOk(item.state, item.observation);
    assert.equal(d.classification, 'output_truncated');
    assert.equal(d.action, 'stop');
    assert.equal(d.reason, item.reason);
    assert.equal(d.sameSession, false);
    assert.equal('nextState' in d, false);
  }
});

test('C3: used+delta strictly below each cap is required (equality stops)', () => {
  for (const dimension of ['elapsedMs', 'tokens', 'turns'] as const) {
    const caps: AnyRecord = { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 };
    const used: AnyRecord = { elapsedMs: 1000, tokens: 100, turns: 1 };
    const delta: AnyRecord = { elapsedMs: 500, tokens: 50, turns: 1 };
    caps[dimension] = used[dimension] + delta[dimension] - 1;
    const d = decideOk(baseState({ used, caps }), baseObservation({ usage: delta }));
    assert.equal(d.action, 'stop', dimension);
    assert.equal(d.reason, 'LIMIT_REACHED', dimension);
  }
});

test('C3: unknown pre-request budget gate stops with BUDGET_GATE_UNKNOWN', () => {
  const d = decideOk(baseState(), baseObservation({ signals: signals({ budgetGate: 'unknown' }) }));
  assert.equal(d.classification, 'output_truncated');
  assert.equal(d.action, 'stop');
  assert.equal(d.reason, 'BUDGET_GATE_UNKNOWN');
});

test('C3: missing caps or missing usage fields in the state stop (CAP_UNKNOWN)', () => {
  const noCaps = baseState();
  delete noCaps.caps;
  const d1 = decideOk(noCaps, baseObservation());
  assert.equal(d1.action, 'stop');
  const noUsed = baseState();
  delete noUsed.used;
  const d2 = decideOk(noUsed, baseObservation());
  assert.equal(d2.action, 'stop');
  const nullCap = baseState({ caps: { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: null } });
  const d3 = decideOk(nullCap, baseObservation());
  assert.equal(d3.action, 'stop');
  assert.equal(d3.reason, 'CAP_UNKNOWN');
});

// ---------------------------------------------------------------------------
// C4: sticky stop and no reset/recharge
// ---------------------------------------------------------------------------

test('C4: continuous continuation accumulates until maxContinuations then sticks at LIMIT_REACHED', () => {
  let state: AnyRecord = baseState({ caps: { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 } });
  const originalCaps = structuredClone(state.caps);
  for (let index = 1; index <= 3; index += 1) {
    const d = decideOk(state, baseObservation());
    assert.equal(d.action, 'continue_same_session');
    assert.equal(d.continuationCount, index);
    assert.deepEqual(d.caps, originalCaps);
    assert.deepEqual(d.used, { elapsedMs: 1000 + index * 500, tokens: 100 + index * 50, turns: 1 + index });
    state = d.nextState as AnyRecord;
  }
  const stopped = decideOk(state, baseObservation());
  assert.equal(stopped.action, 'stop');
  assert.equal(stopped.reason, 'LIMIT_REACHED');
  assert.equal('nextState' in stopped, false);
  const repeated = decideOk(state, baseObservation());
  assert.deepEqual(repeated, stopped);
  assert.equal(state.continuationLog.length, 3);
  const lastEntry = state.continuationLog[2] as AnyRecord;
  assert.equal(lastEntry.continuationNumber, 3);
  assert.equal(lastEntry.reason, 'OUTPUT_TRUNCATED_SAME_SESSION');
  assert.deepEqual(lastEntry.caps, originalCaps);
});

test('C4: each hard error stops immediately and is recorded as its own category', () => {
  const cases: Array<[Partial<ObservationSignals>, string, string]> = [
    [{ quota: true }, 'quota_error', 'QUOTA_ERROR'],
    [{ auth: true }, 'auth_error', 'AUTH_ERROR'],
    [{ timeout: true }, 'timeout', 'TIMEOUT'],
    [{ hardCap: true }, 'budget_cutoff', 'HARD_CAP'],
  ];
  for (const [signalPatch, classification, reason] of cases) {
    const observation = baseObservation({ signals: signals(signalPatch) });
    const d = decideOk(baseState(), observation);
    assert.equal(d.classification, classification);
    assert.equal(d.action, 'stop');
    assert.equal(d.reason, reason);
    assert.equal('nextState' in d, false);
    assert.equal(d.sameSession, false);
    const again = decideOk(baseState(), observation);
    assert.deepEqual(again, d);
  }
});

test('C4: a halted state stays halted across later truncated observations and keeps its stop reason', () => {
  const base = baseState();
  const quota = decideOk(base, baseObservation({ signals: signals({ quota: true }) }));
  assert.equal(quota.action, 'stop');
  const halted = haltState(base as RunContinueState, quota.reason);
  assert.equal(halted.halted, true);
  assert.equal(halted.haltReason, 'QUOTA_ERROR');
  const after = decideOk(halted as AnyRecord, baseObservation());
  assert.equal(after.action, 'stop');
  assert.equal(after.reason, 'QUOTA_ERROR');
  assert.equal(after.sameSession, false);
  assert.equal('nextState' in after, false);
  // haltState never clears or overwrites the original latch
  const again = haltState(halted, 'DIFFERENT_REASON');
  assert.equal(again.halted, true);
  assert.equal(again.haltReason, 'QUOTA_ERROR');
  const repeat1 = decideOk(halted as AnyRecord, baseObservation());
  const repeat2 = decideOk(halted as AnyRecord, baseObservation());
  assert.deepEqual(repeat1, repeat2);
});

test('C4: a state at its usage cap cannot be reopened by a later truncated observation', () => {
  const state = baseState({
    used: { elapsedMs: 1000, tokens: 10000, turns: 1 },
    caps: { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 },
  });
  const first = decideOk(state, baseObservation({ usage: usage({ elapsedMs: 10, tokens: 0, turns: 0 }) }));
  assert.equal(first.classification, 'budget_cutoff');
  assert.equal(first.action, 'stop');
  assert.equal(first.reason, 'LIMIT_REACHED');
  const second = decideOk(state, baseObservation());
  assert.equal(second.classification, 'budget_cutoff');
  assert.equal(second.action, 'stop');
  assert.equal(second.reason, 'LIMIT_REACHED');
});

test('C4: success and non-truncated errors never produce nextState or a continue action', () => {
  const observations = [
    baseObservation({ completion: 'complete', output: 'complete' }),
    baseObservation({ output: 'invalid-format' }),
    baseObservation({ output: 'progress-only' }),
    baseObservation({ output: 'unknown' }),
    baseObservation({ signals: signals({ timeout: true }) }),
  ];
  for (const observation of observations) {
    const d = decideOk(baseState(), observation);
    assert.notEqual(d.action, 'continue_same_session');
    assert.equal(d.action, 'stop');
    assert.equal('nextState' in d, false);
  }
});

// ---------------------------------------------------------------------------
// Validation helpers and purity
// ---------------------------------------------------------------------------

test('validators accept the typed fixture and reject missing fields, wrong types and unknown enums', () => {
  assert.equal(validateState(baseState()).ok, true);
  assert.equal(validateObservation(baseObservation()).ok, true);
  const stateWithoutCaps = baseState();
  delete stateWithoutCaps.caps;
  assert.equal(validateState(stateWithoutCaps).ok, false);
  assert.equal(validateObservation(baseObservation({ exitCode: '0' })).ok, false);
  assert.equal(validateObservation(baseObservation({ output: 'nope' })).ok, false);
  assert.equal(validateObservation(baseObservation({ signals: signals({ budgetGate: 'maybe' as any }) })).ok, false);
  assert.equal(validateState(baseState({ halted: 'yes' })).ok, false);
});

test('decide is pure: it does not mutate frozen inputs', () => {
  const state = baseState();
  const observation = baseObservation();
  const stateCopy = structuredClone(state);
  const observationCopy = structuredClone(observation);
  Object.freeze(state);
  Object.freeze(state.used);
  Object.freeze(state.caps);
  Object.freeze(state.continuationLog);
  Object.freeze(observation);
  Object.freeze(observation.signals);
  Object.freeze(observation.usage);
  const d = decideOk(state, observation);
  assert.equal(d.action, 'continue_same_session');
  assert.deepEqual(state, stateCopy);
  assert.deepEqual(observation, observationCopy);
});

test('decision schema exposes used/caps ids and omits nextState on every stop', () => {
  const stop = decideOk(baseState(), baseObservation({ signals: signals({ auth: true }) }));
  assert.deepEqual(stop.used, { elapsedMs: 1000, tokens: 100, turns: 1 });
  assert.deepEqual(stop.caps, { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 });
  assert.equal(stop.sampleId, 'sample-1');
  assert.equal(stop.attemptId, 'attempt-1');
  assert.equal(stop.sessionId, 'native-session-1');
  assert.equal(stop.continuationCount, 0);
  assert.equal('nextState' in stop, false);
});

// ---------------------------------------------------------------------------
// C5: offline CLI
// ---------------------------------------------------------------------------

function runCli(args: string[], cwd: string = ROOT): { status: number | null; stdout: string; stderr: string; json: AnyRecord | null } {
  const result = spawnSync(process.execPath, [TOOL_PATH, ...args], { cwd, encoding: 'utf8' });
  let json: AnyRecord | null = null;
  try { json = JSON.parse(result.stdout) as AnyRecord; } catch { json = null; }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, json };
}

function makeCliDir(state: AnyRecord, observation: AnyRecord): { dir: string; statePath: string; observationPath: string; cleanup: () => void } {
  const dir = mkdtempSync(join(tmpdir(), 'pf-run-continue-'));
  const statePath = join(dir, 'state.json');
  const observationPath = join(dir, 'observation.json');
  writeFileSync(statePath, JSON.stringify(state, null, 2));
  writeFileSync(observationPath, JSON.stringify(observation, null, 2));
  return { dir, statePath, observationPath, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

function listing(dir: string): Array<{ name: string; size: number; content: string }> {
  return readdirSync(dir).sort().map((name) => {
    const raw = readFileSync(join(dir, name));
    return { name, size: raw.length, content: raw.toString('utf8') };
  });
}

test('C5: CLI decide continues and prints the full decision as JSON only, without writing files', () => {
  const fixture = makeCliDir(baseState(), baseObservation());
  try {
    const before = listing(fixture.dir);
    const result = runCli(['decide', '--state=' + fixture.statePath, '--observation=' + fixture.observationPath, '--json']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(result.stderr, '');
    assert.equal((result.stdout.match(/\n/g) ?? []).length, 1);
    const json = result.json as AnyRecord;
    assert.equal(json.ok, true);
    assert.equal(json.classification, 'output_truncated');
    assert.equal(json.action, 'continue_same_session');
    assert.equal(json.reason, 'OUTPUT_TRUNCATED_SAME_SESSION');
    assert.equal(json.sameSession, true);
    assert.equal(json.sampleId, 'sample-1');
    assert.equal(json.attemptId, 'attempt-1');
    assert.equal(json.sessionId, 'native-session-1');
    assert.equal(json.continuationCount, 1);
    assert.deepEqual(json.used, { elapsedMs: 1500, tokens: 150, turns: 2 });
    assert.deepEqual(json.caps, { elapsedMs: 60000, tokens: 10000, turns: 10, maxContinuations: 3 });
    assert.equal(json.nextState.continuationCount, 1);
    assert.equal(json.nextState.sampleId, 'sample-1');
    assert.deepEqual(listing(fixture.dir), before);
  } finally {
    fixture.cleanup();
  }
});

test('C5: CLI decide on a stop prints no nextState and leaves inputs untouched', () => {
  const fixture = makeCliDir(baseState({ used: { elapsedMs: 1000, tokens: 10000, turns: 1 } }), baseObservation());
  try {
    const before = listing(fixture.dir);
    const result = runCli(['decide', '--state=' + fixture.statePath, '--observation=' + fixture.observationPath, '--json']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const json = result.json as AnyRecord;
    assert.equal(json.classification, 'budget_cutoff');
    assert.equal(json.action, 'stop');
    assert.equal(json.reason, 'LIMIT_REACHED');
    assert.equal(json.sameSession, false);
    assert.equal(Object.prototype.hasOwnProperty.call(json, 'nextState'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(json, 'sampleId'), true);
    assert.equal(Object.prototype.hasOwnProperty.call(json, 'attemptId'), true);
    assert.equal(Object.prototype.hasOwnProperty.call(json, 'sessionId'), true);
    assert.equal(Object.prototype.hasOwnProperty.call(json, 'continuationCount'), true);
    assert.equal(Object.prototype.hasOwnProperty.call(json, 'used'), true);
    assert.equal(Object.prototype.hasOwnProperty.call(json, 'caps'), true);
    assert.deepEqual(listing(fixture.dir), before);
  } finally {
    fixture.cleanup();
  }
});

test('C5: CLI and core agree on the same valid inputs and the same continue sequence', () => {
  const state = baseState();
  const observation = baseObservation();
  const fixture = makeCliDir(state, observation);
  try {
    const result = runCli(['decide', '--state=' + fixture.statePath, '--observation=' + fixture.observationPath, '--json']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const json = result.json as AnyRecord;
    const core = decideOk(state, observation);
    assert.equal(json.classification, core.classification);
    assert.equal(json.action, core.action);
    assert.equal(json.reason, core.reason);
    assert.deepEqual(json.used, core.used);
    assert.deepEqual(json.caps, core.caps);
    assert.deepEqual(json.nextState, core.nextState);
    const nextState = core.nextState as AnyRecord;
    writeFileSync(fixture.statePath, JSON.stringify(nextState, null, 2));
    const secondCli = runCli(['decide', '--state=' + fixture.statePath, '--observation=' + fixture.observationPath, '--json']);
    assert.equal(secondCli.status, 0, secondCli.stdout + secondCli.stderr);
    const secondCore = decideOk(nextState, observation);
    assert.equal((secondCli.json as AnyRecord).action, secondCore.action);
    assert.equal((secondCli.json as AnyRecord).reason, secondCore.reason);
    assert.equal((secondCli.json as AnyRecord).continuationCount, 2);
  } finally {
    fixture.cleanup();
  }
});

test('C5: CLI schema errors exit 2 with a JSON error, no stack trace and no created files', () => {
  const invalidCases: Array<[string, AnyRecord, AnyRecord]> = [];
  const missingFieldState = baseState();
  delete missingFieldState.attemptId;
  invalidCases.push(['missing state field', missingFieldState, baseObservation()]);
  invalidCases.push(['wrong state type', baseState({ continuationCount: 'one' }), baseObservation()]);
  const missingFieldObservation = baseObservation();
  delete missingFieldObservation.exitCode;
  invalidCases.push(['missing observation field', baseState(), missingFieldObservation]);
  invalidCases.push(['wrong observation type', baseState(), baseObservation({ exitCode: '0' })]);
  invalidCases.push(['unknown output enum', baseState(), baseObservation({ output: 'cut-short' })]);
  invalidCases.push(['unknown budgetGate enum', baseState(), baseObservation({ signals: signals({ budgetGate: 'maybe' as any }) })]);
  for (const [label, state, observation] of invalidCases) {
    const fixture = makeCliDir(state, observation);
    try {
      const before = listing(fixture.dir);
      const result = runCli(['decide', '--state=' + fixture.statePath, '--observation=' + fixture.observationPath, '--json']);
      assert.equal(result.status, 2, label + ': ' + result.stdout + result.stderr);
      assert.equal(result.stderr, '', label);
      const json = result.json as AnyRecord;
      assert.notEqual(json, null, label);
      assert.equal(json.ok, false, label);
      assert.equal(typeof json.error.code, 'string', label);
      assert.equal(result.stdout.includes('at '), false, label);
      assert.deepEqual(listing(fixture.dir), before, label);
    } finally {
      fixture.cleanup();
    }
  }
});

test('C5: CLI usage errors, bad JSON, missing files and unknown options exit 2', () => {
  const missing = runCli(['decide', '--json']);
  assert.equal(missing.status, 2);
  assert.equal(missing.stderr, '');
  assert.equal((missing.json as AnyRecord).ok, false);
  const unknownOption = runCli(['decide', '--state=x', '--observation=y', '--bogus=1', '--json']);
  assert.equal(unknownOption.status, 2);
  assert.equal((unknownOption.json as AnyRecord).ok, false);
  const unknownCommand = runCli(['resume', '--state=x', '--observation=y', '--json']);
  assert.equal(unknownCommand.status, 2);
  const fixture = makeCliDir(baseState(), baseObservation());
  try {
    const before = listing(fixture.dir);
    writeFileSync(join(fixture.dir, 'broken.json'), '{ not json');
    const badJson = runCli(['decide', '--state=' + join(fixture.dir, 'broken.json'), '--observation=' + fixture.observationPath, '--json']);
    assert.equal(badJson.status, 2);
    assert.equal(badJson.stderr, '');
    assert.equal((badJson.json as AnyRecord).ok, false);
    const missingFile = runCli(['decide', '--state=' + join(fixture.dir, 'absent.json'), '--observation=' + fixture.observationPath, '--json']);
    assert.equal(missingFile.status, 2);
    assert.equal((missingFile.json as AnyRecord).ok, false);
    assert.deepEqual(listing(fixture.dir).filter((item) => item.name !== 'broken.json'), before);
  } finally {
    fixture.cleanup();
  }
});

test('C5: the CLI tool is a thin read-only wrapper (no child process, network or file writes)', () => {
  const source = readFileSync(TOOL_PATH, 'utf8');
  assert.equal(source.includes('child_process'), false);
  assert.equal(source.includes('spawn'), false);
  assert.equal(source.includes('writeFile'), false);
  assert.equal(source.includes('appendFile'), false);
  assert.equal(source.includes('mkdir'), false);
  assert.equal(source.includes('fetch('), false);
  assert.equal(source.includes("from 'node:http"), false);
  assert.equal(source.includes("from 'node:https"), false);
  assert.equal(source.includes("from 'node:net"), false);
  const coreSource = readFileSync(CORE_PATH, 'utf8');
  assert.equal(coreSource.includes('child_process'), false);
  assert.equal(coreSource.includes('writeFile'), false);
  assert.equal(coreSource.includes('fetch('), false);
  assert.equal(coreSource.includes('process.stdout'), false);
});

test('C5: CLI accepts only the decide command and prints a single JSON line', () => {
  const fixture = makeCliDir(baseState(), baseObservation({ output: 'progress-only' }));
  try {
    const result = runCli(['decide', '--state=' + fixture.statePath, '--observation=' + fixture.observationPath, '--json']);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal((result.stdout.match(/\n/g) ?? []).length, 1);
    assert.equal(result.stderr, '');
    const json = JSON.parse(result.stdout) as AnyRecord;
    assert.equal(json.schemaVersion, 1);
    assert.equal(json.command, 'decide');
    assert.equal(json.classification, 'progress_only');
    assert.equal(json.action, 'stop');
  } finally {
    fixture.cleanup();
  }
});
