// Independent read-only F-01 reducer/event-flow probe (auditor-authored).
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const ROOT = process.argv[2];
if (!ROOT) { console.error('usage: node probe-reducer.mjs <D_REWORK-root>'); process.exit(2); }
const sched = await import(pathToFileURL(path.join(ROOT, 'src/core/scheduler.ts')).href);
const router = await import(pathToFileURL(path.join(ROOT, 'src/core/scheduler-router.ts')).href);
const { applySchedulerEvent, createInitialSchedulerState, SCHED_ENQUEUE_KIND, SchedulerCoreError } = sched;
const { routeSchedulerFeedback } = router;

let tick = 0;
let evCounter = 0;
const baseMs = Date.parse('2026-12-25T00:00:00.000Z');
const stamp = () => new Date(baseMs + (++tick) * 1000).toISOString();
const checks = [];
const records = [];
function check(id, cond, detail) {
  checks.push({ id, pass: Boolean(cond), detail });
  if (!cond) { console.log('FAIL ' + id + ' :: ' + detail); throw new Error('probe check failed: ' + id); }
  console.log('PASS ' + id + ' :: ' + detail);
}
function eq(id, actual, expected, note='') {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  check(id, pass, note + ' actual=' + JSON.stringify(actual) + ' expected=' + JSON.stringify(expected));
}
function nextEvent(s, type, payload, over={}) {
  evCounter += 1;
  return { schemaVersion: 1, eventId: over.eventId ?? ('aud-rew-probe-' + String(evCounter).padStart(4, '0') + '-' + type), seq: s.stateVersion + 1, stateVersion: s.stateVersion + 1, at: over.at ?? stamp(), type, payload };
}
function apply(s, type, payload, over={}) { const e = nextEvent(s, type, payload, over); return { s: applySchedulerEvent(s, e), e }; }

function descriptors(pairs) {
  const out = [];
  for (const [b, a] of pairs) {
    out.push({ id: b, role: 'builder', readOnly: false, dependsOn: [], allowedPaths: ['src/' + b + '.ts'], forbiddenPaths: [], taskPath: 'docs/tasks/' + b + '.json', bookPath: 'docs/tasks/' + b + '.md', receiptPath: 'docs/tasks/deliver-' + b + '.md' });
    out.push({ id: a, role: 'auditor', readOnly: true, dependsOn: [b], allowedPaths: [], forbiddenPaths: [], auditTargets: [b], taskPath: 'docs/tasks/' + a + '.json', bookPath: 'docs/tasks/' + a + '.md', receiptPath: 'docs/tasks/deliver-' + a + '.md' });
  }
  return out;
}
function manifest(batchId, pairs) {
  return { schemaVersion: 1, kind: SCHED_ENQUEUE_KIND, batchId, origin: 'lead-after-owner-discussion', approvalRef: 'auditor-independent-probe', approvedPlanSha256: 'a'.repeat(64), setupCommit: 'b'.repeat(40), planPath: 'docs/plan.md', taskIds: pairs.map(p => p[0]).concat(pairs.map(p => p[1])), auditPairs: pairs.map(([b, a]) => ({ auditorTaskId: a, targetTaskIds: [b] })) };
}
function fresh(batchId, config, pairs=[['B1','A1']]) {
  let s = createInitialSchedulerState({ repoDir: '/private/tmp/auditor-probe-virtual-repo', projectKey: 'auditor-probe', config });
  s = apply(s, 'batch_enqueued', { manifest: manifest(batchId, pairs), tasks: descriptors(pairs) }).s;
  return s;
}
function claimStart(s, id, tag) {
  const dispatchId = 'probe-dispatch-' + id + '-' + tag;
  s = apply(s, 'task_claimed', { taskId: id, claim: { claimId: 'probe-claim-' + id + '-' + tag, dispatchId, ownerId: 'auditor-probe', ownerPid: process.pid, backend: 'synthetic-fixture', profile: 'probe' } }).s;
  s = apply(s, 'dispatch_started', { taskId: id, dispatchId }).s;
  return s;
}
function deliverBuilder(s, id, tag='b1') {
  s = claimStart(s, id, tag);
  s = apply(s, 'builder_delivered', { taskId: id, deliveryCommit: '1'.repeat(40), deliveryTree: '2'.repeat(40), receiptPath: 'docs/tasks/deliver-' + id + '.md' }).s;
  s = apply(s, 'mechanical_check_passed', { taskId: id }).s;
  return s;
}
function feedbackFor(taskId, at) {
  return { taskId, dispatchId: 'probe-dispatch-' + taskId + '-feedback', at, role: 'auditor', exitCode: 0, auditConclusion: 'CHANGES_REQUESTED', evidenceRefs: ['auditor-probe:evidence'], stateDirHint: '/private/tmp/auditor-probe-state' };
}
function auditChangesAndRoute(s, taskId, tag) {
  s = claimStart(s, taskId, tag);
  s = apply(s, 'audit_delivered', { taskId, auditConclusion: 'CHANGES_REQUESTED' }).s;
  const decision = routeSchedulerFeedback(s, feedbackFor(taskId, stamp()));
  return { s, decision };
}
function openEscalation(s, decision) {
  assert.ok(decision.escalation, 'decision must include escalation packet');
  const r = apply(s, 'escalation_opened', { escalation: decision.escalation });
  return r.s;
}
function resolution(code, extra={}) { return { code, note: 'auditor independent probe resolution ' + code, resolvedBy: 'probe-planner', resolvedAt: stamp(), ...extra }; }
function escIdOf(s, taskId) { const id = s.tasks[taskId].openEscalationId; assert.ok(id, 'task has open escalation: ' + taskId); return id; }
function resolveEsc(s, taskId, res, over={}) {
  const escalationId = escIdOf(s, taskId);
  const e = nextEvent(s, 'escalation_resolved', { escalationId, resolution: res }, over);
  return { s: applySchedulerEvent(s, e), e, escalationId };
}

// ===== Scenario M: maxReworkRounds=2, rounds 0 -> 1 -> 2 -> cap on third CHANGES_REQUESTED =====
{
  let s = fresh('aud-probe-main', { maxReworkRounds: 2 });
  s = deliverBuilder(s, 'B1');
  let r = auditChangesAndRoute(s, 'A1', 'r0'); s = r.s;
  eq('M1.router.target', r.decision.routeTarget, 'planner');
  eq('M1.router.nextTaskStatus', r.decision.nextTaskStatus, 'escalated_planner');
  eq('M1.router.trigger', r.decision.escalation.trigger, 'audit_changes_requested_needs_rework_package');
  eq('M1.round-before-resolve', s.tasks.A1.reworkRound, 0);
  s = openEscalation(s, r.decision);
  eq('M1.status-escalated-planner', s.tasks.A1.status, 'escalated_planner');
  const e1 = escIdOf(s, 'A1');
  let rr = resolveEsc(s, 'A1', resolution('supply_rework_package', { reworkBatchId: 'rw-batch-1' }));
  s = rr.s;
  eq('M2.round-after-first-supply', s.tasks.A1.reworkRound, 1);
  eq('M2.status-rework-pending', s.tasks.A1.status, 'rework_pending');
  eq('M2.other-task-untouched', s.tasks.B1.reworkRound, 0);
  eq('M2.escalation-resolved', s.escalations[e1].status, 'resolved');
  const vAfterResolve1 = s.stateVersion;
  const replay1 = applySchedulerEvent(s, rr.e);
  check('M3.replay-same-eventId-returns-identical-state', replay1 === s, 'stateVersion=' + s.stateVersion + ' round=' + s.tasks.A1.reworkRound);
  eq('M3.replay-no-version-bump', s.stateVersion, vAfterResolve1);
  eq('M3.replay-no-second-increment', replay1.tasks.A1.reworkRound, 1);
  // Same eventId with different payload must be an EVENT_CONFLICT and must not mutate state.
  const conflictEv = { ...rr.e, seq: s.stateVersion + 1, stateVersion: s.stateVersion + 1, payload: { ...rr.e.payload, resolution: { ...rr.e.payload.resolution, reworkBatchId: 'rw-batch-DIFFERENT' } } };
  let conflictCode = null; try { applySchedulerEvent(s, conflictEv); } catch (e) { conflictCode = e.code; }
  eq('M4.same-eventId-different-payload-conflict', conflictCode, 'EVENT_CONFLICT');
  // A fresh eventId resolving the already-resolved escalation must be rejected.
  const againEv = nextEvent(s, 'escalation_resolved', rr.e.payload);
  let againCode = null; try { applySchedulerEvent(s, againEv); } catch (e) { againCode = e.code; }
  eq('M4.second-resolve-new-eventId-rejected', againCode, 'INVALID_TRANSITION');
  eq('M4.round-still-1', s.tasks.A1.reworkRound, 1);

  // Round 2
  r = auditChangesAndRoute(s, 'A1', 'r1'); s = r.s;
  eq('M5.round-before-second-resolve', s.tasks.A1.reworkRound, 1);
  eq('M5.router.target', r.decision.routeTarget, 'planner');
  eq('M5.router.trigger', r.decision.escalation.trigger, 'audit_changes_requested_needs_rework_package');
  s = openEscalation(s, r.decision);
  rr = resolveEsc(s, 'A1', resolution('supply_rework_package', { reworkBatchId: 'rw-batch-2' })); s = rr.s;
  eq('M6.round-after-second-supply', s.tasks.A1.reworkRound, 2);
  eq('M6.status-rework-pending', s.tasks.A1.status, 'rework_pending');

  // Third CHANGES_REQUESTED must hit the cap and go to lead, not planner.
  r = auditChangesAndRoute(s, 'A1', 'r2'); s = r.s;
  eq('M7.round-before-third-audit', s.tasks.A1.reworkRound, 2);
  eq('M7.router.target', r.decision.routeTarget, 'lead');
  eq('M7.router.nextTaskStatus', r.decision.nextTaskStatus, 'escalated_lead');
  eq('M7.router.trigger', r.decision.escalation.trigger, 'rework_cap_reached');
  eq('M7.router.escalation.target', r.decision.escalation.target, 'lead');
  eq('M7.router.hints', r.decision.escalation.suggestedActions.map(a => a.code), ['manual_override', 'cancel_task']);
  s = openEscalation(s, r.decision);
  eq('M8.status-escalated-lead', s.tasks.A1.status, 'escalated_lead');
  eq('M8.round-not-incremented-at-cap', s.tasks.A1.reworkRound, 2);
  eq('M8.escalation-trigger-recorded', s.escalations[s.tasks.A1.openEscalationId].trigger, 'rework_cap_reached');
  records.push({ scenario: 'M', batch: 'aud-probe-main', roundPath: [0, 1, 2], finalStatus: s.tasks.A1.status, finalTrigger: s.escalations[s.tasks.A1.openEscalationId].trigger, stateVersion: s.stateVersion });
}

// ===== Scenario N: non-supply resolutions never increment reworkRound =====
for (const code of ['manual_override', 'fix_auth_and_resume', 'update_approval_and_plan', 'topup_budget_and_resume', 'adopt_and_close', 'cancel_task']) {
  let s = fresh('aud-probe-non-' + code, { maxReworkRounds: 2 });
  s = deliverBuilder(s, 'B1');
  let r = auditChangesAndRoute(s, 'A1', 'n0'); s = r.s;
  s = openEscalation(s, r.decision);
  const rr = resolveEsc(s, 'A1', resolution(code)); s = rr.s;
  eq('N.' + code + '.round-stays-0', s.tasks.A1.reworkRound, 0);
  const expectedStatus = code === 'adopt_and_close' ? 'completed' : code === 'cancel_task' ? 'cancelled' : 'admitted';
  eq('N.' + code + '.status', s.tasks.A1.status, expectedStatus);
}
// Non-supply after one supply must preserve an existing round of 1, not increment and not reset.
{
  let s = fresh('aud-probe-non-after-one', { maxReworkRounds: 2 });
  s = deliverBuilder(s, 'B1');
  let r = auditChangesAndRoute(s, 'A1', 'na0'); s = openEscalation(r.s, r.decision);
  let rr = resolveEsc(s, 'A1', resolution('supply_rework_package', { reworkBatchId: 'rw-keep-1' })); s = rr.s;
  eq('N2.round-1-after-supply', s.tasks.A1.reworkRound, 1);
  r = auditChangesAndRoute(s, 'A1', 'na1'); s = r.s; s = openEscalation(s, r.decision);
  rr = resolveEsc(s, 'A1', resolution('manual_override')); s = rr.s;
  eq('N2.round-stays-1-after-non-supply', s.tasks.A1.reworkRound, 1);
  eq('N2.status-admitted', s.tasks.A1.status, 'admitted');
}

// ===== Scenario P: supply_rework_package missing/blank/empty reworkBatchId =====
for (const [label, extra] of [['missing', {}], ['blank-spaces', { reworkBatchId: '   ' }]]) {
  let s = fresh('aud-probe-supply-' + label, { maxReworkRounds: 2 });
  s = deliverBuilder(s, 'B1');
  let r = auditChangesAndRoute(s, 'A1', 'p0'); s = openEscalation(r.s, r.decision);
  const beforeVersion = s.stateVersion;
  const rr = resolveEsc(s, 'A1', resolution('supply_rework_package', extra)); s = rr.s;
  eq('P.' + label + '.round-stays-0', s.tasks.A1.reworkRound, 0);
  eq('P.' + label + '.status-rework-pending', s.tasks.A1.status, 'rework_pending');
  eq('P.' + label + '.stateVersion-advanced-once', s.stateVersion, beforeVersion + 1);
}
{
  let s = fresh('aud-probe-supply-empty', { maxReworkRounds: 2 });
  s = deliverBuilder(s, 'B1');
  let r = auditChangesAndRoute(s, 'A1', 'p0'); s = openEscalation(r.s, r.decision);
  const beforeVersion = s.stateVersion;
  let code = null;
  try { resolveEsc(s, 'A1', resolution('supply_rework_package', { reworkBatchId: '' })); } catch (e) { code = e instanceof SchedulerCoreError ? e.code : (e.code ?? String(e)); }
  eq('P.empty.invalid-event', code, 'INVALID_EVENT');
  eq('P.empty.round-stays-0', s.tasks.A1.reworkRound, 0);
  eq('P.empty.no-state-advance', s.stateVersion, beforeVersion);
}

// ===== Scenario W: escalation_resolved increments only the escalation's own task =====
{
  const pairs = [['B1','A1'], ['B2','A2']];
  let s = fresh('aud-probe-two-tasks', { maxReworkRounds: 2 }, pairs);
  s = deliverBuilder(s, 'B1'); s = deliverBuilder(s, 'B2', 'b2');
  let r1 = auditChangesAndRoute(s, 'A1', 'w0'); s = r1.s; s = openEscalation(s, r1.decision);
  let r2 = auditChangesAndRoute(s, 'A2', 'w0'); s = r2.s; s = openEscalation(s, r2.decision);
  eq('W.both-escalated', [s.tasks.A1.status, s.tasks.A2.status], ['escalated_planner','escalated_planner']);
  const rr = resolveEsc(s, 'A1', resolution('supply_rework_package', { reworkBatchId: 'rw-only-a1' })); s = rr.s;
  eq('W.a1-only-incremented', [s.tasks.A1.reworkRound, s.tasks.A2.reworkRound], [1, 0]);
  eq('W.a2-remains-escalated', s.tasks.A2.status, 'escalated_planner');
  eq('W.builders-untouched', [s.tasks.B1.reworkRound, s.tasks.B2.reworkRound], [0, 0]);
  eq('W.a2-escalation-still-open', s.escalations[s.tasks.A2.openEscalationId].status, 'open');
}

// ===== Scenario Z: reducer maxReworkRounds=0 rejects the very first CHANGES_REQUESTED =====
{
  let s = fresh('aud-probe-zero', { maxReworkRounds: 0 });
  s = deliverBuilder(s, 'B1');
  let r = auditChangesAndRoute(s, 'A1', 'z0'); s = r.s;
  eq('Z.router.target', r.decision.routeTarget, 'lead');
  eq('Z.router.nextTaskStatus', r.decision.nextTaskStatus, 'escalated_lead');
  eq('Z.router.trigger', r.decision.escalation.trigger, 'rework_cap_reached');
  eq('Z.round-before-open', s.tasks.A1.reworkRound, 0);
  s = openEscalation(s, r.decision);
  eq('Z.status-escalated-lead', s.tasks.A1.status, 'escalated_lead');
  eq('Z.round-stays-0', s.tasks.A1.reworkRound, 0);
  const rr = resolveEsc(s, 'A1', resolution('manual_override')); s = rr.s;
  eq('Z.manual-override-round-stays-0', s.tasks.A1.reworkRound, 0);
  eq('Z.manual-override-status', s.tasks.A1.status, 'admitted');
}

// ===== Scenario Q: pure function boundary: input state is never mutated =====
{
  let s = fresh('aud-probe-purity', { maxReworkRounds: 2 });
  s = deliverBuilder(s, 'B1');
  const before = JSON.stringify(s);
  let r = auditChangesAndRoute(s, 'A1', 'q0');
  check('Q.audit-flow-input-not-mutated', JSON.stringify(s) === before, 'input state unchanged by claim/dispatch/audit/route flow');
  s = r.s; s = openEscalation(s, r.decision);
  const beforeResolve = JSON.stringify(s);
  const rr = resolveEsc(s, 'A1', resolution('supply_rework_package', { reworkBatchId: 'rw-purity' }));
  check('Q.resolve-input-not-mutated', JSON.stringify(s) === beforeResolve, 'input state unchanged by escalation_resolved');
  eq('Q.resolve-next-round-1', rr.s.tasks.A1.reworkRound, 1);
}

const passed = checks.filter(c => c.pass).length;
const failed = checks.filter(c => !c.pass).length;
console.log('PROBE_SUMMARY ' + JSON.stringify({ probe: 'F-01 reducer/event-flow', root: ROOT, checks: checks.length, passed, failed, records }));
process.exit(failed === 0 ? 0 : 1);