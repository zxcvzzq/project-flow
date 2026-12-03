// Independent auditor recomputation of the frozen 02B0 fixtures against the
// PF-ROUTING-02B1 implementation. Does NOT reuse the builder's test assertions.
import { readFileSync, writeFileSync } from 'node:fs';
import { replayScenario, projectToV1LedgerRow, RunReducer } from '/Applications/My_everything/dsh/project-flow-routing-02b1-aud/src/core/managed-job.ts';

const ROOT = '/Applications/My_everything/dsh/project-flow-routing-02b1-aud';
const events = JSON.parse(readFileSync(`${ROOT}/docs/engineering/plans/PF-ROUTING-02B0/events.json`, 'utf8'));
const expectedPath = process.argv[2] ?? `${ROOT}/docs/engineering/plans/PF-ROUTING-02B0/expected.json`;
const expected = JSON.parse(readFileSync(expectedPath, 'utf8'));
const shared = events.sharedContext;
const failures = [];
const ok = (cond, label) => { if (!cond) failures.push(label); };

function ctxFor(sc) {
  return { runId: sc.runId, taskId: shared.taskId, projectKey: shared.projectKey,
    minutes: shared.estimate.minutes, extensionMinutes: shared.estimate.extensionMinutes, setupSha: shared.setupSha };
}
function plain(p) { const { statusLine, ...rest } = p; return JSON.parse(JSON.stringify(rest)); }

// ---- 12 scenarios: state, owned counts, delivery triple, notification, v1 ----
for (const sc of events.scenarios) {
  const exp = expected.scenarios[sc.id];
  const p = replayScenario(sc.events, ctxFor(sc));
  ok(p.state === exp.finalRunState, `${sc.id}.state expected ${exp.finalRunState} got ${p.state}`);
  for (const [k, v] of Object.entries(exp.counts)) ok(p.counts[k] === v, `${sc.id}.counts.${k} expected ${v} got ${p.counts[k]}`);
  for (const [k, v] of Object.entries(exp.delivery)) ok(p.delivery[k] === v, `${sc.id}.delivery.${k} expected ${v} got ${p.delivery[k]}`);
  if (exp.notification) {
    const n = p.notifications.find((x) => x.eventId === exp.notification.eventId);
    ok(n !== undefined, `${sc.id}.notification ${exp.notification.eventId} missing`);
    if (n) {
      ok(n.txId === exp.notification.txId, `${sc.id}.notification.txId`);
      if (exp.notification.atomicWithTerminal) ok(n.txId === n.terminalTxId && n.terminalTxId === p.terminalTxId, `${sc.id}.I8 atomic pair`);
      if (exp.notification.kind) ok(n.kind === exp.notification.kind, `${sc.id}.notification.kind expected ${exp.notification.kind} got ${n.kind}`);
    }
  }
  if (exp.v1Projection) {
    const v1 = projectToV1LedgerRow(p);
    for (const [k, v] of Object.entries(exp.v1Projection)) ok(v1[k] === v, `${sc.id}.v1.${k} expected ${v} got ${v1[k]}`);
  }
  // invariants I1 I2 I3 I4 I7 I8 + reruns
  ok(p.counts.launches === p.counts.attempts, `${sc.id}.I1 launches!=attempts`);
  ok(p.counts.extensionsUsed <= 1, `${sc.id}.I2 extensions>1`);
  ok(new Set(p.decisions.map((d) => d.key)).size === p.decisions.length, `${sc.id}.I3 duplicate decision key`);
  ok(p.terminalCount <= 1 && p.notifications.length <= 1, `${sc.id}.I4`);
  ok(p.quarantinedArtifacts.every((q) => q.movedAttribution === false), `${sc.id}.I7`);
  ok(p.notifications.every((n) => n.txId === p.terminalTxId), `${sc.id}.I8`);
  ok(p.counts.reruns === 0, `${sc.id}.reruns!=0`);
  // I10: every event ts <= T0+60min
  const cap = Date.parse(shared.T0) + 60 * 60000;
  ok(sc.events.every((e) => Date.parse(e.ts) <= cap), `${sc.id}.I10 timeline beyond T0+60`);
}

// ---- perturbations (auditor-built, per expected.json.replayPerturbations) ----
const byId = Object.fromEntries(events.scenarios.map((s) => [s.id, s]));
// duplicates: append a same-eventId copy of a mid event; only duplicateEventsIgnored may grow
for (const sc of events.scenarios) {
  const mid = sc.events.find((e) => e.type === 'process_exit' || e.type === 'progress_reported' || e.type === 'job_submitted');
  const dup = { ...mid, ts: '2026-01-05T00:59:00Z', seq: 999 };
  const base = plain(replayScenario(sc.events, ctxFor(sc)));
  const pert = plain(replayScenario([...sc.events, dup], ctxFor(sc)));
  const b2 = { ...base.counts }; const p2 = { ...pert.counts };
  ok(p2.duplicateEventsIgnored >= b2.duplicateEventsIgnored, `${sc.id}.dup count`);
  delete b2.duplicateEventsIgnored; delete p2.duplicateEventsIgnored;
  // contract §5: duplicate_ignored is a recorded OBSERVATION, not state; exclude observations
  const { observations: _o1, ...baseRest } = base; const { observations: _o2, ...pertRest } = pert;
  ok(JSON.stringify({ ...baseRest, counts: b2 }) === JSON.stringify({ ...pertRest, counts: p2 }), `${sc.id}.duplicates changed verdict`);
}
// independentReorder: full array reversal must not change the verdict (merge by ts,seq)
for (const sc of events.scenarios) {
  const a = plain(replayScenario(sc.events, ctxFor(sc)));
  const b = plain(replayScenario([...sc.events].reverse(), ctxFor(sc)));
  ok(JSON.stringify(a) === JSON.stringify(b), `${sc.id}.reorder changed verdict`);
}
// tieSwap: S4 deadline_soft seq moved before process_exit, ts unchanged
{
  const sc = byId.S4;
  const swapped = sc.events.map((e) => e.type === 'deadline_soft' ? { ...e, seq: 3.5 } : e);
  ok(JSON.stringify(plain(replayScenario(sc.events, ctxFor(sc)))) === JSON.stringify(plain(replayScenario(swapped, ctxFor(sc)))), 'S4.tieSwap changed verdict');
}
// ackLoss: S1 without the ack -> in_flight; redelivery same eventId + ack converges, no new notification/launch
{
  const sc = byId.S1;
  const noAck = sc.events.filter((e) => e.type !== 'notification_acked');
  const p1 = replayScenario(noAck, ctxFor(sc));
  ok(p1.notifications[0].state === 'in_flight' && p1.counts.acks === 0, 'S1.ackLoss not in_flight');
  const redeliver = [...noAck,
    { seq: 20, eventId: 'EV-S1-N1', ts: '2026-01-05T00:24:00Z', type: 'notification_redelivered', data: { sameEventId: true } },
    { seq: 21, eventId: 'EV-S1-21', ts: '2026-01-05T00:25:00Z', type: 'notification_acked', data: { notificationEventId: 'EV-S1-N1' } }];
  const p2 = replayScenario(redeliver, ctxFor(sc));
  ok(p2.notifications[0].state === 'acked' && p2.counts.terminalNotifications === 1 && p2.counts.launches === 1 && p2.counts.outboxDeliveries === 2, 'S1.ackLoss redelivery did not converge');
}
// lateReceipt: S3 + late artifact from revoked a1 after terminal -> quarantine only
{
  const sc = byId.S3;
  const base = replayScenario(sc.events, ctxFor(sc));
  const late = [...sc.events, { seq: 30, eventId: 'EV-S3-LATE', ts: '2026-01-05T00:55:00Z', type: 'late_artifact_quarantined', attempt: 1, data: { path: 'syn/late.md', sha256: 'aud-late-1' } }];
  const p = replayScenario(late, ctxFor(sc));
  ok(p.counts.quarantined === 1 && p.delivery.delivered === base.delivery.delivered && p.delivery.deliveredByAttempt === 2 && p.counts.launches === base.counts.launches && p.state === base.state, 'S3.lateReceipt moved verdict');
}
// causal-order violations MUST throw (not silently reorder)
function mustThrow(label, evs, ctx) {
  try { replayScenario(evs, ctx); failures.push(`${label}: expected rejection, got success`); }
  catch (e) { if (e.name !== 'ManagedJobError') failures.push(`${label}: wrong error ${e.name}`); }
}
{
  const sc = byId.S3;
  const swapReap = sc.events.map((e) => e.type === 'write_token_revoked' ? { ...e, ts: '2026-01-05T00:31:30Z' } : e);
  mustThrow('S3.reap-before-revoke', swapReap, ctxFor(sc));
  const s5 = byId.S5;
  const earlyFreeze = s5.events.map((e) => e.type === 'worktree_frozen' ? { ...e, ts: '2026-01-05T00:45:30Z', seq: 11.5 } : e);
  mustThrow('S5.freeze-before-reap', earlyFreeze, ctxFor(s5));
  const s1 = byId.S1;
  mustThrow('S1.second-terminal', [...s1.events, { seq: 40, eventId: 'EV-S1-X', ts: '2026-01-05T00:26:00Z', type: 'terminal_recorded', txId: 'TX-S1', data: { finalState: 'succeeded' } }], ctxFor(s1));
  const badFailure = s1.events.map((e) => e.type === 'delivery_verified' ? { ...e, data: { ...e.data, failure: 'timeout' } } : e);
  mustThrow('S1.failure-outside-six', badFailure, ctxFor(s1));
  const relaunch = byId.S6.events.map((e) => e.type === 'supervisor_restarted' ? { ...e, data: { ...e.data, oldProcessRelaunched: true } } : e);
  mustThrow('S6.restart-relaunch', relaunch, ctxFor(byId.S6));
  const missingKey = byId.S5.events.map((e) => { if (e.type !== 'worktree_frozen') return e; const d = { ...e.data }; delete d.untracked; return { ...e, data: d }; });
  mustThrow('S5.freeze-missing-key', missingKey, ctxFor(byId.S5));
  const s2 = byId.S2;
  mustThrow('S2.second-extension', [...s2.events.slice(0, 8), { seq: 8.5, eventId: 'EV-S2-EXT2', ts: '2026-01-05T00:30:30Z', type: 'extension_granted', attempt: 1, data: { hardDeadline: '2026-01-05T00:45:00Z' } }, ...s2.events.slice(8)], ctxFor(s2));
  mustThrow('unknown-type', [...byId.S0.events, { seq: 9, eventId: 'EV-S0-X', ts: '2026-01-05T00:02:00Z', type: 'not_a_real_event' }], ctxFor(byId.S0));
}

if (failures.length > 0) {
  console.error(`MISMATCH count=${failures.length}`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`OK: 12/12 scenarios field-by-field; perturbations duplicates/reorder/tieSwap/ackLoss/lateReceipt pass; 8 causal/guard negative cases rejected; invariants I1-I4,I7,I8,I10 hold.`);
process.exit(0);
