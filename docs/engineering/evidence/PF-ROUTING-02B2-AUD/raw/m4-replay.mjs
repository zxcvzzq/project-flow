// Independent auditor replay (PF-ROUTING-02B2-AUD M4). Written from contract.md §1/§2/§4/§5
// WITHOUT reusing the builder's replayFixtureScenario/applyToJournal/computedScenario code.
// Counting conventions are the auditor's own (see M4.md): decisions = snapshots + explicit
// decision records + hard-due events; dispatches = 1 at acceptance + one per new attempt.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JobJournal, projectV1AgentRunRow } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-journal.ts';
import { NotificationSender } from '/Applications/My_everything/dsh/project-flow-routing-02b2-aud/src/core/job-notifications.ts';

const REPO = '/Applications/My_everything/dsh/project-flow-routing-02b2-aud';
const fixture = JSON.parse(readFileSync(join(REPO, 'docs/engineering/plans/PF-ROUTING-02B0/events.json'), 'utf8'));
const expected = JSON.parse(readFileSync(join(REPO, 'docs/engineering/plans/PF-ROUTING-02B0/expected.json'), 'utf8'));
const root = mkdtempSync(join(tmpdir(), 'aud-m4-'));
const CAS = new Set(['job_submitted', 'attempt_started', 'extension_granted', 'needs_assignment_entered']); // contract §1: 受理/换attempt/延期/停车 (+终态 below)
const NOTIF_OPS = new Set(['notification_delivered', 'notification_redelivered', 'notification_acked']);
let seq = 0;
const hhmm = (ts) => ts.slice(11, 16);

function replay(scenario, opts = {}) {
  const j = JobJournal.open(join(root, 'sc-' + (seq++)), String(fixture.sharedContext.projectKey));
  j.init();
  const rows = [...scenario.events].sort((a, b) => a.seq - b.seq);
  let version = 0; let dupIgnored = 0;
  const base = (ev) => ({ eventId: ev.eventId, ts: ev.ts, runId: scenario.runId, taskId: String(fixture.sharedContext.taskId),
    attempt: ev.attempt ?? null, role: String(fixture.sharedContext.role), profile: String(fixture.sharedContext.profile),
    actor: 'aud-supervisor', type: ev.type, txId: ev.txId ?? null, payload: ev.data ?? null });
  for (const ev of rows) {
    if (ev.type === 'notification_enqueued' || NOTIF_OPS.has(ev.type)) continue;
    if (ev.type === 'terminal_recorded') {
      const enq = rows.find((x) => x.txId === ev.txId && x.type === 'notification_enqueued');
      assert.ok(enq, scenario.id + ': terminal must have a same-txId notification_enqueued (I8)');
      const nid = String(enq.data.notificationEventId);
      const kind = enq.data.kind ?? (ev.data?.intervention ? 'intervention' : 'terminal');
      const r = j.commitTransition({ runId: scenario.runId, expectedStateVersion: version, txId: ev.txId,
        events: [base(ev), { ...base(enq), payload: { ...enq.data, notificationEventId: nid, kind } }],
        notification: { rowEventId: enq.eventId, notificationEventId: nid, ts: enq.ts, kind, payload: { ...enq.data, notificationEventId: nid, kind } } });
      assert.equal(r.committed, true); version = r.stateVersionAfter;
      continue;
    }
    if (CAS.has(ev.type)) {
      const r = j.commitTransition({ runId: scenario.runId, expectedStateVersion: version, txId: ev.txId ?? 'TX-' + ev.eventId, events: [base(ev)] });
      assert.equal(r.committed, true); version = r.stateVersionAfter;
      continue;
    }
    const r = j.appendEvent(base(ev));
    if (r.status === 'duplicate_ignored') dupIgnored += 1;
  }
  const sender = new NotificationSender(j);
  for (const row of rows) {
    if (row.type === 'notification_delivered' || row.type === 'notification_redelivered') {
      sender.deliver(row.eventId, { now: row.ts, receivedAt: row.ts, ackReturned: row.data?.ackReturned !== false });
    } else if (row.type === 'notification_acked' && !opts.skipAck) {
      sender.submitAck({ notificationEventId: String(row.data.notificationEventId), receivedAt: row.ts, now: row.ts });
    }
  }
  return { j, sender, rows, dupIgnored };
}

function computed(scenario, applied) {
  const { j, sender } = applied;
  const events = j.readEvents().filter((e) => e.runId === scenario.runId);
  const count = (t) => events.filter((e) => e.type === t).length;
  const starts = events.filter((e) => e.type === 'attempt_started');
  const proj = j.projectRuns().get(scenario.runId);
  const terminals = events.filter((e) => e.type === 'terminal_recorded');
  const firstTerminalTs = terminals.length > 0 ? terminals[0].ts : null;
  // auditor convention: a reached deadline decides once — via snapshot evaluation,
  // an explicit decision record, or a hard-due event; due-signals alone are not decisions.
  const deadlineDecisions = count('supervisor_snapshot') + count('deadline_decision_recorded') + count('deadline_hard_due') + count('deadline_hard');
  const counts = {
    launches: starts.length,
    attempts: new Set(starts.map((e) => e.attempt)).size,
    outerDispatches: (count('job_submitted') > 0 ? 1 : 0) + starts.filter((e) => (e.attempt ?? 0) >= 2).length,
    progressSnapshots: count('supervisor_snapshot'),
    deadlineDecisions,
    extensionsUsed: count('extension_granted'),
    terminalNotifications: count('notification_enqueued'),
    outboxDeliveries: sender.records().reduce((a, r) => a + r.deliveries.length, 0), // from persisted records
    acks: j.readAckLines().length,                                                  // from persisted acks
    quarantined: count('late_artifact_quarantined'),
    reruns: firstTerminalTs === null ? 0 : starts.filter((e) => e.ts > firstTerminalTs).length,
  };
  if (applied.dupIgnored > 0) counts.duplicateEventsIgnored = applied.dupIgnored;
  // delivery triple (contract §2/§4 + expected handCalc)
  const dv = events.filter((e) => e.type === 'delivery_verified').slice(-1)[0];
  let delivery;
  if (dv) {
    delivery = { delivered: dv.payload.delivered, ok: dv.payload.ok, failure: dv.payload.failure ?? null };
    if (starts.length > 1) delivery.deliveredByAttempt = dv.attempt;
  } else if (proj.state === 'stopped_auth') {
    delivery = { delivered: false, ok: false, failure: 'infrastructure_failed', reason: 'auth' };
  } else if (proj.state === 'needs_assignment') {
    delivery = { delivered: false, ok: false, failure: null, sealedAttempt: Math.max(...starts.map((e) => e.attempt ?? 0)) };
  } else if (count('process_exit') > 0) {
    delivery = { delivered: false, ok: false, failure: null };
  } else {
    delivery = { delivered: null, ok: null, failure: null };
  }
  const out = { finalRunState: proj.state, counts, delivery };
  const enq = events.find((e) => e.type === 'notification_enqueued');
  if (enq) {
    const term = terminals[0];
    const nid = String(enq.payload.notificationEventId);
    const rec = sender.records().find((r) => r.notificationEventId === nid);
    const notification = { eventId: nid, txId: enq.txId, atomicWithTerminal: enq.txId === term.txId && enq.stateVersionAfter === term.stateVersionAfter };
    if (enq.payload.kind === 'intervention') notification.kind = 'intervention';
    if (rec && rec.deliveries.length > 1) {
      notification.deliveryAttempts = rec.deliveries.map((d, i) => {
        const o = { ts: hhmm(d.deliveredAt) };
        if (d.ackReturned === false) o.ackReturned = false;
        if (rec.ackedAt !== null && i === rec.deliveries.length - 1) o.acked = hhmm(rec.ackedAt);
        return o;
      });
    }
    out.notification = notification;
  }
  return out;
}
const expectedSlice = (e) => { const o = { finalRunState: e.finalRunState, counts: e.counts, delivery: e.delivery }; if (e.notification) o.notification = e.notification; return o; };

let pass = 0; const failures = [];
for (const scenario of fixture.scenarios) {
  const applied = replay(scenario);
  const got = computed(scenario, applied);
  const want = expectedSlice(expected.scenarios[scenario.id]);
  try { assert.deepEqual(got, want); pass++; console.log('PASS', scenario.id, 'finalRunState=' + got.finalRunState); }
  catch (e) { failures.push(scenario.id); console.log('FAIL', scenario.id, e.message); console.log('GOT ', JSON.stringify(got)); console.log('WANT', JSON.stringify(want)); }
  // invariants I4/I8 per scenario
  const ev = applied.j.readEvents().filter((e) => e.runId === scenario.runId);
  assert.ok(ev.filter((e) => e.type === 'terminal_recorded').length <= 1, scenario.id + ' I4');
  assert.ok(ev.filter((e) => e.type === 'notification_enqueued').length <= 1, scenario.id + ' I4');
}
console.log('SCENARIOS pass=' + pass + '/12 failures=' + JSON.stringify(failures));

// --- perturbations (auditor's own) ---
// P1 tieSwap (expected.json replayPerturbations.tieSwap): ACTUALLY swap deadline_soft before process_exit in S4, ts unchanged
{
  const s4 = fixture.scenarios.find((s) => s.id === 'S4');
  const swapped = { ...s4, events: s4.events.map((e) => e.type === 'deadline_soft' ? { ...e, seq: 3.5 } : e.type === 'process_exit' ? { ...e, seq: 4.5 } : e) };
  // deadline_soft now sorts BEFORE process_exit (seq 3.5 < 4.5); original was exit seq4 < deadline seq5
  const applied = replay(swapped);
  assert.deepEqual(computed(swapped, applied), expectedSlice(expected.scenarios.S4));
  console.log('PASS perturbation tieSwap: deadline_soft moved before process_exit (same ts) -> S4 conclusion unchanged');
}
// P2 duplicate injection with poisoned payload (I6) on S1/S5/S10
for (const id of ['S1', 'S5', 'S10']) {
  const sc = fixture.scenarios.find((s) => s.id === id);
  const applied = replay(sc);
  const beforeProj = JSON.stringify([...applied.j.projectRuns().entries()]);
  const beforeOutbox = JSON.stringify(applied.j.readOutboxRecords());
  const beforeEvents = applied.j.readEvents().length;
  let dups = 0;
  for (const e of applied.j.readEvents()) {
    if (e.type === 'terminal_recorded' || e.type === 'notification_enqueued') continue;
    const r = applied.j.appendEvent({ eventId: e.eventId, ts: e.ts, runId: e.runId, type: e.type, attempt: e.attempt, txId: e.txId,
      stateVersionBefore: e.stateVersionBefore, stateVersionAfter: e.stateVersionAfter, payload: { poisoned: true } });
    if (r.status === 'duplicate_ignored') dups++;
  }
  assert.ok(dups > 0, id + ': duplicates must be observed');
  assert.equal(JSON.stringify([...applied.j.projectRuns().entries()]), beforeProj, id + ' I6 projection');
  assert.equal(JSON.stringify(applied.j.readOutboxRecords()), beforeOutbox, id + ' I6 outbox');
  assert.equal(applied.j.readEvents().length, beforeEvents);
  console.log('PASS perturbation duplicate-injection ' + id + ': ' + dups + ' dups ignored, state/outbox byte-identical (I6)');
}
// P3 ackLoss on S1: skip ack -> in_flight -> reconnect redelivery + ack; no new notification
{
  const sc = fixture.scenarios.find((s) => s.id === 'S1');
  const applied = replay(sc, { skipAck: true });
  let rec = applied.sender.notificationRecord('EV-S1-N1');
  assert.equal(rec.status, 'in_flight');
  assert.deepEqual(applied.sender.listPending().map((r) => r.notificationEventId), ['EV-S1-N1']);
  applied.sender.deliver('EV-S1-N1', { now: '2026-01-05T00:30:00Z', receivedAt: '2026-01-05T00:30:00Z', ackReturned: true });
  applied.sender.submitAck({ notificationEventId: 'EV-S1-N1', receivedAt: '2026-01-05T00:30:00Z', now: '2026-01-05T00:31:00Z' });
  rec = applied.sender.notificationRecord('EV-S1-N1');
  assert.equal(rec.status, 'acked');
  assert.equal(rec.deliveries.length, 2);
  const ev = applied.j.readEvents();
  assert.equal(ev.filter((e) => e.type === 'notification_enqueued').length, 1);
  assert.equal(ev.filter((e) => e.type === 'terminal_recorded').length, 1);
  assert.equal(ev.filter((e) => e.type === 'attempt_started').length, 1); // no rerun (I5)
  console.log('PASS perturbation ackLoss S1: same-eventId redelivery + late ack; notifications stay 1, no rerun (I5)');
}
// P4 lateReceipt after terminal (I7) on S4
{
  const sc = fixture.scenarios.find((s) => s.id === 'S4');
  const applied = replay(sc);
  const before = computed(sc, applied);
  applied.j.appendEvent({ eventId: 'EV-S4-LATE-AUD', ts: '2026-01-05T00:40:00Z', runId: 'RUN-S4', type: 'late_artifact_quarantined', attempt: 1,
    payload: { path: 'syn/late-aud.md', sha256: 'syn-late-aud', deliveredChanged: false, attributionChanged: false } });
  const after = computed(sc, applied);
  assert.equal(after.delivery.delivered, before.delivery.delivered);
  assert.equal(after.delivery.ok, before.delivery.ok);
  assert.equal(after.counts.launches, before.counts.launches);
  assert.equal(after.counts.quarantined, before.counts.quarantined + 1);
  assert.equal(after.finalRunState, before.finalRunState);
  console.log('PASS perturbation lateReceipt S4: quarantine+1, delivered/ok/launches/state unchanged (I7)');
}
// P5 independentReorder: swap the two non-causal progress_reported rows in S2 -> unchanged
{
  const sc = fixture.scenarios.find((s) => s.id === 'S2');
  const swapped = { ...sc, events: sc.events.map((e) => e.eventId === 'EV-S2-04' ? { ...e, seq: 5 } : e.eventId === 'EV-S2-05' ? { ...e, seq: 4 } : e) };
  const applied = replay(swapped);
  assert.deepEqual(computed(swapped, applied), expectedSlice(expected.scenarios.S2));
  console.log('PASS perturbation independentReorder S2: progress rows swapped -> projection/counts unchanged');
}
// v1-compatible projection (S11)
{
  const row = projectV1AgentRunRow({ exitCode: 0, deliveryFailure: 'missing_receipt', delivered: false, ok: false });
  assert.deepEqual(row, { schemaVersion: 1, exitCode: 0, failure: 'other', delivered: false, ok: false });
  assert.deepEqual(row, { ...expected.scenarios.S11.v1Projection, schemaVersion: 1 });
  console.log('PASS v1Projection S11: exitCode=0/failure=other/delivered=false/ok=false (old reader cannot count success)');
}
assert.equal(failures.length, 0, 'scenario failures: ' + failures.join(','));
console.log('M4-REPLAY-OK scenarios=12/12 perturbations=5 v1=1');
