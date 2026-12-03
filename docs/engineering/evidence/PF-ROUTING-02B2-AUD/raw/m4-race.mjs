// Independent auditor two-process competition/restart probe (M4), S10 shape, own code.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JobJournal } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-journal.ts';
import { NotificationSender } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-notifications.ts';

const root = mkdtempSync(join(tmpdir(), 'aud-m4race-'));
const ledger = join(root, 'ledger'); const out = join(root, 'out');
const PK = 'aud-s10-pk';
const env = { ...process.env, L: ledger, PK, OUT: out };
const JJ = '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-journal.ts';
const JN = '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-notifications.ts';

// Process A: accept -> attempt -> terminal+outbox -> first delivery, ACK lost, then exits.
const a = join(root, 'a.mjs');
writeFileSync(a, `
import { writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { JobJournal } from ${JSON.stringify(JJ)};
import { NotificationSender } from ${JSON.stringify(JN)};
const j = JobJournal.open(process.env.L, process.env.PK); j.init();
j.commitTransition({ runId: 'RUN-S10', expectedStateVersion: 0, txId: 'TX-ACC', events: [{ eventId: 'EV-01', ts: '2026-01-05T00:00:00Z', runId: 'RUN-S10', type: 'job_submitted' }] });
j.commitTransition({ runId: 'RUN-S10', expectedStateVersion: 1, txId: 'TX-A1', events: [{ eventId: 'EV-03', ts: '2026-01-05T00:02:00Z', runId: 'RUN-S10', type: 'attempt_started', attempt: 1 }] });
j.commitTransition({ runId: 'RUN-S10', expectedStateVersion: 2, txId: 'TX-S10',
  events: [
    { eventId: 'EV-06', ts: '2026-01-05T00:20:00Z', runId: 'RUN-S10', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
    { eventId: 'EV-07', ts: '2026-01-05T00:20:00Z', runId: 'RUN-S10', type: 'notification_enqueued', payload: { notificationEventId: 'EV-S10-N1' } }],
  notification: { rowEventId: 'EV-07', notificationEventId: 'EV-S10-N1', ts: '2026-01-05T00:20:00Z', kind: 'terminal', payload: { finalState: 'succeeded' } } });
new NotificationSender(j).deliver('EV-S10-N1', { now: '2026-01-05T00:22:00Z', receivedAt: '2026-01-05T00:22:00Z', ackReturned: false });
writeFileSync(join(process.env.OUT, 'a.done'), '1');
`);
// Processes B1/B2: each tries a SECOND terminal at the CURRENT version (race).
const b = join(root, 'b.mjs');
writeFileSync(b, `
import { writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { JobJournal, JournalError } from ${JSON.stringify(JJ)};
const j = JobJournal.open(process.env.L, process.env.PK);
try {
  const cur = j.projectRuns().get('RUN-S10').stateVersion;
  j.commitTransition({ runId: 'RUN-S10', expectedStateVersion: cur, txId: 'TX-DUP-' + process.env.WHO,
    events: [{ eventId: 'EV-DUP-' + process.env.WHO, ts: '2026-01-05T00:25:00Z', runId: 'RUN-S10', type: 'terminal_recorded', payload: { finalState: 'cancelled' } },
             { eventId: 'EV-DUP-E-' + process.env.WHO, ts: '2026-01-05T00:25:00Z', runId: 'RUN-S10', type: 'notification_enqueued', payload: { notificationEventId: 'EV-DUP-N-' + process.env.WHO } }],
    notification: { rowEventId: 'EV-DUP-E-' + process.env.WHO, notificationEventId: 'EV-DUP-N-' + process.env.WHO, ts: '2026-01-05T00:25:00Z', kind: 'terminal', payload: {} } });
  writeFileSync(join(process.env.OUT, process.env.WHO), 'ok');
} catch (e) { writeFileSync(join(process.env.OUT, process.env.WHO), e instanceof JournalError ? e.code : 'other'); }
`);
// Process C: restarted supervisor — recover, outbox scan, redeliver same id, ack + duplicate ack.
const c = join(root, 'c.mjs');
writeFileSync(c, `
import { writeFileSync, existsSync } from 'node:fs'; import { join } from 'node:path';
import { JobJournal } from ${JSON.stringify(JJ)};
import { NotificationSender } from ${JSON.stringify(JN)};
const j = JobJournal.open(process.env.L, process.env.PK);
j.recover();
const s = new NotificationSender(j);
const pending = s.listPending().map((r) => r.notificationEventId);
s.deliver('EV-S10-N1', { now: '2026-01-05T00:51:00Z', receivedAt: '2026-01-05T00:51:00Z', ackReturned: true });
s.submitAck({ notificationEventId: 'EV-S10-N1', receivedAt: '2026-01-05T00:51:00Z', now: '2026-01-05T00:52:00Z' });
s.submitAck({ notificationEventId: 'EV-S10-N1', receivedAt: '2026-01-05T00:52:00Z', now: '2026-01-05T00:53:00Z' });
const rec = s.notificationRecord('EV-S10-N1');
writeFileSync(join(process.env.OUT, 'c.json'), JSON.stringify({
  pending, deliveries: rec.deliveries.length, version: j.projectRuns().get('RUN-S10').stateVersion,
  ackLines: j.readAckLines().length, dupAcks: j.readAckLines().filter((l) => l.duplicate).length,
  terminals: j.readEvents().filter((e) => e.type === 'terminal_recorded').length,
  attempts: j.readEvents().filter((e) => e.type === 'attempt_started').length,
  outboxCleared: !existsSync(join(j.partitionDir, 'outbox', 'EV-S10-N1.json')),
  sentAt: rec.sentAt, ackedAt: rec.ackedAt,
}));
`);
// Independent receiver process: dedup by eventId.
const r = join(root, 'r.mjs');
writeFileSync(r, `
import { writeFileSync } from 'node:fs'; import { join } from 'node:path';
import { NotificationReceiver } from ${JSON.stringify(JN)};
const recv = new NotificationReceiver(process.env.RECV);
const s1 = recv.process({ notificationEventId: 'EV-S10-N1', projectKey: process.env.PK, payload: { finalState: 'succeeded' } }, { now: '2026-01-05T00:22:00Z' });
const s2 = recv.process({ notificationEventId: 'EV-S10-N1', projectKey: process.env.PK, payload: { finalState: 'succeeded' } }, { now: '2026-01-05T00:51:00Z' });
writeFileSync(join(process.env.OUT, 'r.json'), JSON.stringify({ statuses: [s1.status, s2.status], processed: recv.processedLog().filter((l) => l.processed).length }));
`);
import { mkdirSync } from 'node:fs';
mkdirSync(out, { recursive: true });
const runA = spawnSync(process.execPath, [a], { env, encoding: 'utf8' }); assert.equal(runA.status, 0, runA.stderr);
const runB1 = spawnSync(process.execPath, [b], { env: { ...env, WHO: 'B1' }, encoding: 'utf8' }); assert.equal(runB1.status, 0, runB1.stderr);
const runB2 = spawnSync(process.execPath, [b], { env: { ...env, WHO: 'B2' }, encoding: 'utf8' }); assert.equal(runB2.status, 0, runB2.stderr);
assert.equal(readFileSync(join(out, 'B1'), 'utf8'), 'terminal_conflict');
assert.equal(readFileSync(join(out, 'B2'), 'utf8'), 'terminal_conflict');
console.log('PASS competition: B1/B2 second terminals both refused by I4 gate (terminal_conflict) at current version');
const runC = spawnSync(process.execPath, [c], { env, encoding: 'utf8' }); assert.equal(runC.status, 0, runC.stderr);
const cj = JSON.parse(readFileSync(join(out, 'c.json'), 'utf8'));
assert.deepEqual(cj.pending, ['EV-S10-N1']);
assert.equal(cj.deliveries, 2); assert.equal(cj.version, 3); assert.equal(cj.ackLines, 2); assert.equal(cj.dupAcks, 1);
assert.equal(cj.terminals, 1); assert.equal(cj.attempts, 1); assert.equal(cj.outboxCleared, true);
assert.equal(cj.sentAt, '2026-01-05T00:22:00Z'); assert.equal(cj.ackedAt, '2026-01-05T00:52:00Z');
console.log('PASS restart: process C recover+rescan redelivers same eventId; deliveries=2 version=3 acks=2(1 dup) terminals=1 attempts=1 outbox cleared');
const runR = spawnSync(process.execPath, [r], { env: { ...env, RECV: join(root, 'recv') }, encoding: 'utf8' }); assert.equal(runR.status, 0, runR.stderr);
const rj = JSON.parse(readFileSync(join(out, 'r.json'), 'utf8'));
assert.deepEqual(rj.statuses, ['processed', 'deduped']); assert.equal(rj.processed, 1);
console.log('PASS independent receiver process: processed once + deduped (protocol peer only, NOT DSH)');
console.log('M4-RACE-OK');
