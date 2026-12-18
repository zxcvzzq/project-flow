import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JobJournal, type EventInput } from '../src/core/job-journal.ts';
import { projectAttemptObservations } from '../src/core/attempt-observation.ts';
import { ManagedLedger, jobRecover, jobStatus } from '../src/commands/managed-job.ts';

const baseline = Date.parse('2025-04-02T00:00:00.000Z');
const minutes = (n: number) => baseline + n * 60_000;
const runId = 'cafebabe-0001';
const evidence = 'a'.repeat(64);

function fixture(t: { after(fn: () => void): void }) {
  const root = mkdtempSync(join(tmpdir(), 'c1-observation-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const project = 'c1-fixture';
  const journal = JobJournal.open(root, project);
  journal.init();
  const event = (type: string, minute: number, overrides: Partial<EventInput> = {}): EventInput => ({
    eventId: type + '-' + minute, type, runId, ts: new Date(minutes(minute)).toISOString(), attempt: 1, ...overrides,
  });
  const push = (type: string, minute: number, overrides: Partial<EventInput> = {}) => journal.appendEvent(event(type, minute, overrides));
  const submit = () => journal.commitTransition({ runId, expectedStateVersion: 0, txId: 'queued',
    events: [event('job_submitted', 0, { attempt: null }), event('plan_frozen', 0, { attempt: null, payload: { chain: [], taskId: 'synthetic' } })] });
  const start = () => journal.commitTransition({ runId, expectedStateVersion: 1, txId: 'started', events: [event('attempt_started', 1)] });
  const replay = (minute: number) => projectAttemptObservations(JobJournal.open(root, project).readEvents(), minutes(minute))[0]!;
  return { root, project, journal, submit, start, push, replay };
}

function disableRecoveryDriver(t: TestContext) {
  t.mock.method(ManagedLedger.prototype, 'recoverJournal', () => {});
  t.mock.method(ManagedLedger.prototype, 'sender', () => { throw new Error('must not reach notification driver'); });
  t.mock.method(ManagedLedger.prototype, 'appendEvents', () => { throw new Error('must not append in driver'); });
  t.mock.method(ManagedLedger.prototype, 'commitState', () => { throw new Error('must not transition in driver'); });
}

test('observations replay across reopen: queue/start/useful progress/checkpoint and idle boundaries', (t) => {
  const f = fixture(t); f.submit();
  assert.ok(f.replay(100).queued);
  assert.equal(f.replay(100).started, null);
  assert.equal(f.replay(100).notice, null);
  f.start();
  f.push('progress_reported', 5, { payload: { useful: true } });
  f.push('attempt_checkpoint', 10, { digestRef: evidence, payload: { findingId: 'F01' } });
  f.push('attempt_checkpoint', 12, { digestRef: 'b'.repeat(64), payload: { findingId: 'F01' } });
  f.push('progress_reported', 20, { payload: { useful: false } });
  f.push('progress_reported', 25, { payload: { intermediateReceipt: true } });
  f.push('attempt_process_observed', 28, { payload: { pid: 1 } }); // data only; never signaled
  assert.equal(f.replay(39).suspectedIdle, false);
  assert.equal(f.replay(40).suspectedIdle, true);
  assert.equal(f.replay(40).finished, null);
  assert.equal(f.replay(69).notice, null);
  assert.equal(f.replay(70).notice?.state, 'due');
  assert.deepEqual(f.replay(70).checkpoints.map(({ findingId, digestRef }) => ({ findingId, digestRef })), [{ findingId: 'F01', digestRef: evidence }]);
  const beforeStatus = readFileSync(f.journal.eventsFile);
  const status = jobStatus({ runId, ledgerRoot: f.root, observedAtMs: minutes(70) });
  assert.equal(status.state, 'running');
  assert.equal(status.stateVersion, 2);
  assert.notEqual(status.delivery.delivered, true);
  assert.equal(status.attemptObservations[0]?.notice?.state, 'due');
  const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
  const statusCLI = spawnSync(process.execPath, [cli, 'job', 'status', '--run', runId, '--ledger-root', f.root, '--json'], { encoding: 'utf8' });
  assert.equal(statusCLI.status, 0, statusCLI.stderr + statusCLI.stdout);
  const parsed = JSON.parse(statusCLI.stdout);
  assert.equal(parsed.attemptObservations[0].source, 'managed_journal');
  assert.deepEqual(parsed.attemptObservations[0].checkpoints, status.attemptObservations[0]?.checkpoints);
  assert.deepEqual(readFileSync(f.journal.eventsFile), beforeStatus);
  const written = f.journal.recordAttemptIdleNotices(runId, minutes(70));
  assert.equal(written.length, 1);
  assert.deepEqual(JobJournal.open(f.root, f.project).recordAttemptIdleNotices(runId, minutes(90)), []);
  assert.deepEqual(f.replay(90).notice, { eventId: written[0], state: 'recorded' });
  assert.equal(jobStatus({ runId, ledgerRoot: f.root, observedAtMs: minutes(90) }).stateVersion, 2);
  assert.equal(f.journal.readOutboxRecords().length, 0);
  f.push('process_exit', 100, { payload: { exitCode: 0 } });
  assert.equal(f.replay(200).suspectedIdle, false);
  assert.equal(f.replay(200).finished?.outcome, 'exited');
});

test('only observed outcomes finish attempts; auth, quota, timeout and crash remain distinct', (t) => {
  for (const reason of ['quota', 'auth', 'timeout', 'crash', 'cancelled'] as const) {
    const f = fixture(t); f.submit(); f.start();
    f.push('attempt_observed_stop', 3, { payload: { reason } });
    assert.equal(f.replay(80).finished?.outcome, reason);
    assert.equal(f.replay(80).notice, null);
  }
  const f = fixture(t); f.submit(); f.start();
  f.push('process_exit', 3, { payload: { authSignal: 'observed' } });
  assert.equal(f.replay(80).finished?.outcome, 'auth');
});

test('policy evidence pauses recovery before process, assignment or notification operations', async (t) => {
  const f = fixture(t); f.submit(); f.start();
  f.push('attempt_observed_stop', 2, { payload: { reason: 'policy' } });
  assert.equal(f.replay(2).finished, null);
  f.push('process_exit', 3, { payload: { exitCode: 1 } });
  f.push('attempt_observed_stop', 4, { digestRef: evidence, payload: { reason: 'policy' } });
  const before = readFileSync(f.journal.eventsFile);
  disableRecoveryDriver(t);
  const result = await jobRecover({ runId, ledgerRoot: f.root, now: new Date(minutes(100)).toISOString() });
  assert.equal(result.state, 'needs_assignment');
  assert.deepEqual(result.decided, ['policy_observation:human_review']);
  assert.deepEqual(result.launches, []);
  assert.deepEqual(result.notifications, []);
  assert.deepEqual(readFileSync(f.journal.eventsFile), before);
  assert.equal(f.replay(100).finished?.evidenceRef, evidence);
});

test('C1 repair: durable policy observation is visible in public status without mutation', (t) => {
  const f = fixture(t); f.submit(); f.start();
  f.push('attempt_observed_stop', 2, { payload: { reason: 'policy' } });
  const input = { runId, ledgerRoot: f.root, observedAtMs: minutes(90) };
  assert.equal(jobStatus(input).state, 'running');
  f.push('attempt_observed_stop', 3, { digestRef: evidence, payload: { reason: 'policy' } });
  const before = readFileSync(f.journal.eventsFile);
  const reopened = JobJournal.open(f.root, f.project);
  const status = jobStatus(input);
  const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
  const observed = spawnSync(process.execPath, [cli, 'job', 'status', '--run', runId, '--ledger-root', f.root, '--json'], { encoding: 'utf8' });
  assert.equal(observed.status, 0, observed.stderr + observed.stdout);
  const output = JSON.parse(observed.stdout);
  for (const row of [status, output]) {
    assert.equal(row.state, 'needs_assignment');
    assert.equal(row.needsAssignmentReason, 'policy_observation:human_review');
    assert.equal(row.attemptObservations[0].finished.outcome, 'policy');
    assert.equal(row.attemptObservations[0].finished.evidenceRef, evidence);
    assert.equal(row.stateVersion, 2);
  }
  assert.deepEqual(readFileSync(reopened.eventsFile), before);
  assert.deepEqual(reopened.readOutboxRecords(), []);
});

test('C1 repair: uncommitted WAL start cannot leave a phantom idle marker after rollback', (t) => {
  for (const crashAfter of ['prepared', 'rows'] as const) {
    const f = fixture(t); f.submit();
    const baselineBytes = readFileSync(f.journal.eventsFile);
    assert.throws(() => f.journal.commitTransition({ runId, expectedStateVersion: 1, txId: 'open-start', crashAfter,
      events: [{ type: 'attempt_started', eventId: 'pending-start', runId, attempt: 1, ts: new Date(minutes(1)).toISOString() }] }));
    const reopened = JobJournal.open(f.root, f.project);
    const prior = readFileSync(reopened.eventsFile);
    const markers = reopened.recordAttemptIdleNotices(runId, minutes(90));
    const afterAttempt = readFileSync(reopened.eventsFile);
    const rollback = reopened.recover();
    assert.deepEqual(markers, [], crashAfter);
    assert.deepEqual(afterAttempt, prior, crashAfter);
    assert.equal(rollback.markersDiscarded, 1);
    assert.deepEqual(readFileSync(reopened.eventsFile), baselineBytes, crashAfter);
    assert.equal(reopened.readEvents().some((row) => row.type === 'attempt_idle_notice'), false);
    assert.deepEqual(reopened.readOutboxRecords(), []);
    f.start();
    assert.equal(reopened.recordAttemptIdleNotices(runId, minutes(90)).length, 1);
    assert.deepEqual(reopened.recordAttemptIdleNotices(runId, minutes(90)), []);
    assert.deepEqual(reopened.readOutboxRecords(), []);
  }
});


test('C1 follow-up: recovery report preserves an already committed cancellation after a policy stop', async (t) => {
  const f = fixture(t); f.submit(); f.start();
  f.push('attempt_observed_stop', 2, { digestRef: evidence, payload: { reason: 'policy' } });
  f.journal.commitTransition({ runId, expectedStateVersion: 2, txId: 'cancelled',
    events: [{ eventId: 'cancelled-3', runId, type: 'terminal_recorded', ts: new Date(minutes(3)).toISOString(),
      attempt: 1, payload: { finalState: 'cancelled' } }] });
  const prior = readFileSync(f.journal.eventsFile);
  const status = jobStatus({ runId, ledgerRoot: f.root, observedAtMs: minutes(90) });
  assert.equal(status.state, 'cancelled');
  assert.equal(status.stateVersion, 3);
  assert.equal(status.attemptObservations[0]?.finished?.evidenceRef, evidence);

  // No actual recovery, launch, transport, or writable driver operation.
  disableRecoveryDriver(t);  const result = await jobRecover({ runId, ledgerRoot: f.root, now: new Date(minutes(90)).toISOString() });
  assert.equal(result.state, status.state);
  assert.deepEqual(result.decided, []);
  assert.deepEqual(result.launches, []);
  assert.deepEqual(result.notifications, []);
  assert.deepEqual(result.quarantined, []);
  assert.deepEqual(readFileSync(f.journal.eventsFile), prior);
  assert.deepEqual(f.journal.readOutboxRecords(), []);
});
