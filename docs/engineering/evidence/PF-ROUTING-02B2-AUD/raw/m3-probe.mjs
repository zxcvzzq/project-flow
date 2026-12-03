// Independent auditor probe M3 (PF-ROUTING-02B2-AUD). Own code, contract §2/§5-derived.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JobJournal, JournalError } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-journal.ts';
import { NotificationSender, NotificationReceiver } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-notifications.ts';

const root = mkdtempSync(join(tmpdir(), 'aud-m3-'));
let n = 0; const ok = (name) => { n++; console.log('PASS', name); };
const commitTerminal = (j, runId = 'RUN-A') => j.commitTransition({
  runId, expectedStateVersion: 0, txId: 'TX-A',
  events: [
    { eventId: 'EV-T1', ts: '2026-01-05T00:10:00Z', runId, type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
    { eventId: 'EV-E1', ts: '2026-01-05T00:10:00Z', runId, type: 'notification_enqueued', payload: { notificationEventId: 'EV-N1' } }],
  notification: { rowEventId: 'EV-E1', notificationEventId: 'EV-N1', ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: { finalState: 'succeeded' } },
});

// 1. ack loss -> reconnect (new sender instance) -> same-id redelivery -> duplicate ack; version frozen; times/ids kept
{
  const j = JobJournal.open(join(root, 'ackloss'), 'aud-pk'); j.init();
  commitTerminal(j);
  const versionAtTerminal = j.projectRuns().get('RUN-A').stateVersion;
  const s1 = new NotificationSender(j);
  const rec1 = s1.deliver('EV-N1', { now: '2026-01-05T00:11:00Z', receivedAt: '2026-01-05T00:11:00Z', ackReturned: false });
  assert.equal(rec1.status, 'in_flight'); // ACK lost: stays in_flight
  // "reconnect": a brand-new sender instance over the same durable partition
  const s2 = new NotificationSender(j);
  assert.deepEqual(s2.listPending().map((r) => r.notificationEventId), ['EV-N1']);
  const rec2 = s2.deliver('EV-N1', { now: '2026-01-05T00:20:00Z', receivedAt: '2026-01-05T00:20:00Z', ackReturned: true });
  assert.equal(rec2.notificationEventId, 'EV-N1'); // same eventId on redelivery
  assert.equal(rec2.deliveries.length, 2);
  assert.equal(s2.submitAck({ notificationEventId: 'EV-N1', receivedAt: '2026-01-05T00:20:00Z', now: '2026-01-05T00:21:00Z' }).status, 'acked');
  assert.equal(s2.submitAck({ notificationEventId: 'EV-N1', now: '2026-01-05T00:22:00Z' }).status, 'duplicate');
  const acks = j.readAckLines();
  assert.equal(acks.length, 2);
  assert.equal(acks.filter((a) => a.duplicate).length, 1);
  assert.equal(j.readOutboxRecords().length, 0); // acked leaves the outbox
  const rec = s2.notificationRecord('EV-N1');
  assert.equal(rec.status, 'acked');
  assert.equal(rec.sentAt, '2026-01-05T00:11:00Z');   // first send kept
  assert.equal(rec.receivedAt, '2026-01-05T00:20:00Z');
  assert.equal(rec.ackedAt, '2026-01-05T00:21:00Z');
  assert.equal(rec.txId, 'TX-A');
  // version frozen, no rerun, exactly one terminal
  assert.equal(j.projectRuns().get('RUN-A').stateVersion, versionAtTerminal);
  const ev = j.readEvents();
  assert.equal(ev.filter((e) => e.type === 'terminal_recorded').length, 1);
  assert.equal(ev.filter((e) => e.type === 'notification_enqueued').length, 1);
  assert.equal(ev.filter((e) => e.type === 'attempt_started').length, 0);
  ok('ack loss/reconnect/same-id redelivery/duplicate ack: one terminal, version frozen, sentAt/receivedAt/ackedAt+ids kept');
}
// 2. supervisor restart in an independent OS process: outbox scan redelivers same eventId
{
  const ledger = join(root, 'restart');
  const child = join(root, 'phase1.mjs');
  writeFileSync(child, `
import { JobJournal } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-journal.ts';
import { NotificationSender } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-notifications.ts';
const j = JobJournal.open(process.env.L, 'aud-pk'); j.init();
j.commitTransition({ runId: 'RUN-R', expectedStateVersion: 0, txId: 'TX-R',
  events: [
    { eventId: 'EV-RT', ts: '2026-01-05T00:10:00Z', runId: 'RUN-R', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
    { eventId: 'EV-RE', ts: '2026-01-05T00:10:00Z', runId: 'RUN-R', type: 'notification_enqueued', payload: { notificationEventId: 'EV-RN' } }],
  notification: { rowEventId: 'EV-RE', notificationEventId: 'EV-RN', ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: {} } });
new NotificationSender(j).deliver('EV-RN', { now: '2026-01-05T00:11:00Z', receivedAt: '2026-01-05T00:11:00Z', ackReturned: false });
// process dies here: ACK never returned
`);
  const run = spawnSync(process.execPath, [child], { env: { ...process.env, L: ledger }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  // parent = restarted supervisor
  const j = JobJournal.open(ledger, 'aud-pk');
  const rep = j.recover();
  assert.equal(rep.truncatedLinesRemoved, 0);
  const s = new NotificationSender(j);
  assert.deepEqual(s.listPending().map((r) => r.notificationEventId), ['EV-RN']);
  s.deliver('EV-RN', { now: '2026-01-05T00:30:00Z', receivedAt: '2026-01-05T00:30:00Z', ackReturned: true });
  assert.equal(s.submitAck({ notificationEventId: 'EV-RN', receivedAt: '2026-01-05T00:30:00Z', now: '2026-01-05T00:31:00Z' }).status, 'acked');
  const rec = s.notificationRecord('EV-RN');
  assert.equal(rec.deliveries.length, 2);
  assert.equal(rec.deliveries[0].deliveredAt, '2026-01-05T00:11:00Z'); // pre-restart send preserved
  assert.equal(j.readEvents().filter((e) => e.type === 'terminal_recorded').length, 1);
  assert.equal(j.projectRuns().get('RUN-R').stateVersion, 1);
  ok('independent-process restart: recover + outbox scan redelivers same eventId; deliveries=2; 1 terminal; version=1');
}
// 3. unknown notification: deliver and ack refused, events bytes unchanged
{
  const j = JobJournal.open(join(root, 'unknown'), 'aud-pk'); j.init();
  commitTerminal(j);
  const before = readFileSync(j.eventsFile, 'utf8');
  const s = new NotificationSender(j);
  assert.throws(() => s.deliver('EV-GHOST', { now: '2026-01-05T00:12:00Z' }), (e) => e instanceof JournalError && e.code === 'unknown_notification');
  assert.throws(() => s.submitAck({ notificationEventId: 'EV-GHOST', now: '2026-01-05T00:12:00Z' }), (e) => e.code === 'unknown_notification');
  assert.equal(readFileSync(j.eventsFile, 'utf8'), before);
  assert.equal(j.readAckLines().length, 0);
  ok('unknown notification deliver/ack: unknown_notification refusal, zero writes (negative case)');
}
// 4. receiver dedup in an independent process (protocol peer, NOT DSH)
{
  const recvDir = join(root, 'receiver');
  const script = join(root, 'recv.mjs');
  writeFileSync(script, `
import { writeFileSync } from 'node:fs';
import { NotificationReceiver } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-notifications.ts';
const r = new NotificationReceiver(process.env.R);
const a = r.process({ notificationEventId: 'EV-N1', projectKey: 'aud-pk', payload: { finalState: 'succeeded' } }, { now: '2026-01-05T00:11:00Z' });
const b = r.process({ notificationEventId: 'EV-N1', projectKey: 'aud-pk', payload: { finalState: 'succeeded' } }, { now: '2026-01-05T00:30:00Z' });
writeFileSync(process.env.O, JSON.stringify({ statuses: [a.status, b.status], ack: a.ack, processed: r.processedLog().filter((l) => l.processed).length }));
`);
  const run = spawnSync(process.execPath, [script], { env: { ...process.env, R: recvDir, O: join(root, 'recv.json') }, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const out = JSON.parse(readFileSync(join(root, 'recv.json'), 'utf8'));
  assert.deepEqual(out.statuses, ['processed', 'deduped']);
  assert.equal(out.processed, 1);
  assert.equal(out.ack.notificationEventId, 'EV-N1');
  ok('independent receiver process: same eventId -> processed once + deduped; ACK carries id');
}
console.log('M3-PROBE-OK checks=' + n);
