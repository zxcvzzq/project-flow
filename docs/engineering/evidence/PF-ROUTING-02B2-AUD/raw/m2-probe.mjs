// Independent auditor probe M2 (PF-ROUTING-02B2-AUD). Own code, contract §5-derived.
import assert from 'node:assert/strict';
import { mkdtempSync, appendFileSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JobJournal, JournalError } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-journal.ts';

const root = mkdtempSync(join(tmpdir(), 'aud-m2-'));
let n = 0; const ok = (name) => { n++; console.log('PASS', name); };
const fresh = (name) => { const j = JobJournal.open(join(root, name), 'aud-pk'); j.init(); return j; };
const termTx = (j, expected = 0, txId = 'TX-A', nid = 'EV-N1', crashAfter = undefined) => j.commitTransition({
  runId: 'RUN-A', expectedStateVersion: expected, txId, crashAfter,
  events: [
    { eventId: 'EV-T1', ts: '2026-01-05T00:10:00Z', runId: 'RUN-A', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
    { eventId: 'EV-E1', ts: '2026-01-05T00:10:00Z', runId: 'RUN-A', type: 'notification_enqueued', payload: { notificationEventId: nid } },
  ],
  notification: { rowEventId: 'EV-E1', notificationEventId: nid, ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: { finalState: 'succeeded' } },
});
const snap = (j) => JSON.stringify({ events: j.readEvents(), outbox: j.readOutboxRecords(), proj: [...j.projectRuns().entries()] });

// 1. atomic pair: one CAS, shared txId, version 0->1, outbox pending
{
  const j = fresh('atomic');
  const r = termTx(j);
  assert.deepEqual([r.stateVersionBefore, r.stateVersionAfter, r.committed], [0, 1, true]);
  const ev = j.readEvents();
  assert.equal(ev.length, 2);
  assert.equal(ev[0].txId, 'TX-A'); assert.equal(ev[1].txId, 'TX-A');
  assert.equal(ev[0].stateVersionAfter, 1); assert.equal(ev[1].stateVersionAfter, 1);
  const ob = j.readOutboxRecords();
  assert.equal(ob.length, 1); assert.equal(ob[0].status, 'pending'); assert.equal(ob[0].txId, 'TX-A');
  ok('terminal + pending delivery: one txId, one CAS 0->1, outbox pending (I8)');
}
// 2. re-commit same tx idempotent, bytes unchanged
{
  const j = fresh('idem'); termTx(j);
  const before = snap(j);
  const r = termTx(j);
  assert.equal(r.committed, false);
  assert.equal(snap(j), before);
  ok('re-commit of a committed tx is an idempotent no-op (bytes identical)');
}
// 3. CAS mismatch writes nothing
{
  const j = fresh('casmiss'); termTx(j);
  const before = snap(j);
  assert.throws(() => j.commitTransition({ runId: 'RUN-A', expectedStateVersion: 0, txId: 'TX-B',
    events: [{ eventId: 'EV-T2', ts: '2026-01-05T00:11:00Z', runId: 'RUN-A', type: 'terminal_recorded', payload: { finalState: 'cancelled' } }] }),
    (e) => e instanceof JournalError && e.code === 'cas_conflict');
  assert.equal(snap(j), before);
  ok('CAS mismatch: cas_conflict, events/outbox/projection byte-identical');
}
// 4. crash after prepared -> full rollback
{
  const j = fresh('crash-prepared');
  assert.throws(() => j.commitTransition({ runId: 'RUN-A', expectedStateVersion: 0, txId: 'TX-P', crashAfter: 'prepared',
    events: [{ eventId: 'EV-T1', ts: '2026-01-05T00:10:00Z', runId: 'RUN-A', type: 'terminal_recorded', payload: { finalState: 'succeeded' } }] }),
    (e) => e.code === 'injected_crash');
  const rep = j.recover();
  assert.equal(rep.markersDiscarded, 1);
  assert.equal(j.readEvents().length, 0); assert.equal(j.readOutboxRecords().length, 0);
  ok('crash@prepared: recover rolls back, no terminal / no outbox survives');
}
// 5. crash after rows appended (marker still prepared) -> full rollback of appended rows
{
  const j = fresh('crash-rows');
  assert.throws(() => j.commitTransition({ runId: 'RUN-A', expectedStateVersion: 0, txId: 'TX-R', crashAfter: 'rows',
    events: [
      { eventId: 'EV-T1', ts: '2026-01-05T00:10:00Z', runId: 'RUN-A', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
      { eventId: 'EV-E1', ts: '2026-01-05T00:10:00Z', runId: 'RUN-A', type: 'notification_enqueued', payload: { notificationEventId: 'EV-N1' } }],
    notification: { rowEventId: 'EV-E1', notificationEventId: 'EV-N1', ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: {} } }),
    (e) => e.code === 'injected_crash');
  assert.ok(j.readEvents().length >= 1, 'rows were appended before the crash');
  const rep = j.recover();
  assert.equal(rep.markersDiscarded, 1);
  assert.equal(j.readEvents().length, 0); assert.equal(j.readOutboxRecords().length, 0);
  ok('crash@rows: appended batch fully rolled back (no half tx survives)');
}
// 6. crash after committed mark -> roll forward, outbox rebuilt by txId
{
  const j = fresh('crash-committed');
  assert.throws(() => termTx(j, 0, 'TX-C', 'EV-N1', 'committed'), (e) => e.code === 'injected_crash');
  // simulate: crashAfter committed is injected BEFORE outbox write; rows+marker durable
  const rep = j.recover();
  assert.equal(rep.markersFinalized, 1);
  assert.deepEqual(rep.outboxRebuilt, ['EV-N1']);
  const ev = j.readEvents();
  assert.equal(ev.filter((e) => e.type === 'terminal_recorded').length, 1);
  const ob = j.readOutboxRecords();
  assert.equal(ob.length, 1); assert.equal(ob[0].status, 'pending'); assert.equal(ob[0].txId, 'TX-C');
  ok('crash@committed: recover completes rows + rebuilds outbox by txId (I8 pair restored)');
}
// 7. truncation: torn tail refused for append, recover drops it, projection equals pre-crash
{
  const j = fresh('trunc'); termTx(j);
  const before = [...j.projectRuns().entries()];
  appendFileSync(j.eventsFile, '{"eventId":"EV-TORN","ts":"2026-01-05T00:1');
  assert.throws(() => j.appendEvent({ eventId: 'EV-NEW', ts: '2026-01-05T00:12:00Z', runId: 'RUN-A', type: 'progress_reported' }),
    (e) => e.code === 'pending_recovery');
  const rep = j.recover();
  assert.equal(rep.truncatedLinesRemoved, 1);
  assert.deepEqual([...j.projectRuns().entries()], before);
  for (const line of readFileSync(j.eventsFile, 'utf8').split('\n').filter(Boolean)) JSON.parse(line);
  ok('truncation: append refused (pending_recovery), torn line dropped, rebuild deepEqual pre-crash');
}
// 8. rebuild from shuffled stored events is identical (non-causal order independence)
{
  const src = fresh('shuffle-src');
  src.commitTransition({ runId: 'RUN-S', expectedStateVersion: 0, txId: 'TX-S0', events: [{ eventId: 'EV-S-0', ts: '2026-01-05T00:00:00Z', runId: 'RUN-S', type: 'job_submitted' }] });
  src.commitTransition({ runId: 'RUN-S', expectedStateVersion: 1, txId: 'TX-S1', events: [{ eventId: 'EV-S-1', ts: '2026-01-05T00:02:00Z', runId: 'RUN-S', type: 'attempt_started', attempt: 1 }] });
  src.appendEvent({ eventId: 'EV-S-P1', ts: '2026-01-05T00:05:00Z', runId: 'RUN-S', type: 'progress_reported', attempt: 1, payload: { progressSeq: 1 } });
  src.appendEvent({ eventId: 'EV-S-P2', ts: '2026-01-05T00:07:00Z', runId: 'RUN-S', type: 'progress_reported', attempt: 1, payload: { progressSeq: 2 } });
  termTx2(src);
  function termTx2(j) { j.commitTransition({ runId: 'RUN-S', expectedStateVersion: 2, txId: 'TX-S2',
    events: [
      { eventId: 'EV-S-T', ts: '2026-01-05T00:10:00Z', runId: 'RUN-S', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
      { eventId: 'EV-S-E', ts: '2026-01-05T00:10:00Z', runId: 'RUN-S', type: 'notification_enqueued', payload: { notificationEventId: 'EV-S-N' } }],
    notification: { rowEventId: 'EV-S-E', notificationEventId: 'EV-S-N', ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: {} } }); }
  const stored = src.readEvents();
  const plain = (m) => JSON.stringify([...m.entries()].map(([k, v]) => [k, { state: v.state, stateVersion: v.stateVersion, attempts: v.attempts, terminal: v.terminal, notifications: v.notifications }]));
  const expectedProj = plain(src.projectRuns());
  // deterministic shuffle (reverse + rotate) into a NEW partition, re-append stored rows verbatim
  const shuffled = [...stored.slice(3), ...stored.slice(0, 3)].reverse();
  const dst = fresh('shuffle-dst');
  for (const e of shuffled) {
    const r = dst.appendEvent({ eventId: e.eventId, ts: e.ts, runId: e.runId, type: e.type, attempt: e.attempt, txId: e.txId,
      stateVersionBefore: e.stateVersionBefore, stateVersionAfter: e.stateVersionAfter, payload: e.payload });
    assert.equal(r.status, 'appended');
  }
  assert.equal(plain(dst.projectRuns()), expectedProj, 'shuffled rebuild must equal ordered projection');
  ok('rebuild from shuffled stored events: state/version/attempts/terminal/notifications identical');
}
// 9. orphan outbox (no committed pair) removed; acked outbox residue removed
{
  const j = fresh('orphan'); termTx(j);
  j.writeOutboxRecord({ notificationEventId: 'EV-PHANTOM', projectKey: j.projectKey, runId: 'RUN-A', taskId: null, txId: 'TX-NONE', kind: 'terminal', status: 'pending', payload: {}, enqueuedAt: '2026-01-05T00:10:00Z', sentAt: null, receivedAt: null, ackedAt: null, deliveries: [] });
  const rep = j.recover();
  assert.deepEqual(rep.outboxOrphansRemoved, ['EV-PHANTOM']);
  assert.equal(j.readOutboxRecords().length, 1);
  ok('orphan outbox without committed pair is removed (never delivers a phantom)');
}
// 10. corrupt NON-tail line -> corrupt_journal, nothing written
{
  const j = fresh('corrupt'); termTx(j);
  const lines = readFileSync(j.eventsFile, 'utf8').split('\n').filter(Boolean);
  const before = readFileSync(j.eventsFile, 'utf8');
  writeFileSync(j.eventsFile, lines[0] + '\n{BROKEN\n' + lines[1] + '\n');
  assert.throws(() => j.appendEvent({ eventId: 'EV-X', ts: '2026-01-05T00:12:00Z', runId: 'RUN-A', type: 'progress_reported' }),
    (e) => e instanceof JournalError && e.code === 'corrupt_journal');
  assert.equal(readFileSync(j.eventsFile, 'utf8'), lines[0] + '\n{BROKEN\n' + lines[1] + '\n', 'no silent rewrite on corrupt middle');
  void before;
  ok('corrupt middle line: corrupt_journal refusal, file untouched (negative case)');
}
// 11. second terminal with a different eventId -> terminal_conflict (I4 semantic gate)
{
  const j = fresh('i4'); termTx(j);
  assert.throws(() => j.commitTransition({ runId: 'RUN-A', expectedStateVersion: 1, txId: 'TX-2ND',
    events: [{ eventId: 'EV-T2', ts: '2026-01-05T00:12:00Z', runId: 'RUN-A', type: 'terminal_recorded', payload: { finalState: 'cancelled' } },
             { eventId: 'EV-E2', ts: '2026-01-05T00:12:00Z', runId: 'RUN-A', type: 'notification_enqueued', payload: { notificationEventId: 'EV-N2' } }],
    notification: { rowEventId: 'EV-E2', notificationEventId: 'EV-N2', ts: '2026-01-05T00:12:00Z', kind: 'terminal', payload: {} } }),
    (e) => e instanceof JournalError && e.code === 'terminal_conflict');
  assert.equal(j.readEvents().filter((e) => e.type === 'terminal_recorded').length, 1);
  assert.equal(j.readOutboxRecords().length, 1);
  ok('second terminal notification refused by I4 gate even at the CURRENT version');
}
// 12. invalid event input -> structured error, no partial write
{
  const j = fresh('invalid');
  const before = existsSync(j.eventsFile) ? readFileSync(j.eventsFile, 'utf8') : '';
  assert.throws(() => j.appendEvent({ eventId: '', ts: '2026-01-05T00:00:00Z', runId: 'RUN-A', type: 'job_submitted' }),
    (e) => e instanceof JournalError && e.code === 'invalid_event');
  assert.equal(existsSync(j.eventsFile) ? readFileSync(j.eventsFile, 'utf8') : '', before);
  ok('invalid event input: structured JournalError, zero partial writes');
}
console.log('M2-PROBE-OK checks=' + n);
