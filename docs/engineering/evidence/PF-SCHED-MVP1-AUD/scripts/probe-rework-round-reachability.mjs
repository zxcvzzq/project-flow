// Finding probe: is the maxReworkRounds hard cap reachable through real events?
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const WT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-aud';
const core = await import(pathToFileURL(WT + '/src/core/scheduler.ts').href);
const router = await import(pathToFileURL(WT + '/src/core/scheduler-router.ts').href);
const AT = '2026-12-24T00:00:00.000Z';
let serial = 0;
function step(state, type, payload) { serial++; const seq = state.stateVersion + 1; return core.applySchedulerEvent(state, { schemaVersion: 1, eventId: 'probe-' + seq + '-' + serial, seq, stateVersion: seq, at: AT, type, payload }); }
const builder = { id: 'b1', role: 'builder', readOnly: false, dependsOn: [], allowedPaths: ['src/a.ts'], forbiddenPaths: ['.git/**'], taskPath: 't/b1', bookPath: 'b/b1', receiptPath: 'r/b1' };
const auditor = { id: 'a1', role: 'auditor', readOnly: true, dependsOn: ['b1'], allowedPaths: [], forbiddenPaths: ['**'], taskPath: 't/a1', bookPath: 'b/a1', receiptPath: 'r/a1', auditTargets: ['b1'] };
const manifest = { schemaVersion: 1, kind: 'project-flow-sched-enqueue', batchId: 'batch-probe', origin: 'lead-after-owner-discussion', approvalRef: 'APR', approvedPlanSha256: 'a'.repeat(64), setupCommit: 'b'.repeat(40), planPath: 'p.md', taskIds: ['b1', 'a1'], auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1'] }] };
const claim = (id) => ({ claimId: id, dispatchId: 'd-' + id, ownerId: 'o', ownerPid: 42, workdir: '/repo', acquiredAt: AT, leaseExpiresAt: '2026-12-24T00:30:00.000Z', backend: 'synthetic-fixture', profile: 'auditor', modelHint: null, sessionId: null });
let s = core.createInitialSchedulerState({ repoDir: '/repo', projectKey: 'k', config: {} });
s = step(s, 'batch_enqueued', { manifest, tasks: [builder, auditor] });
s = step(s, 'task_claimed', { taskId: 'b1', claim: claim('cb1') });
s = step(s, 'dispatch_started', { taskId: 'b1' });
s = step(s, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40), deliveryTree: 'd'.repeat(40), receiptPath: 'r/b1' });
s = step(s, 'mechanical_check_passed', { taskId: 'b1' });
s = step(s, 'task_claimed', { taskId: 'a1', claim: claim('ca1') });
s = step(s, 'dispatch_started', { taskId: 'a1' });
s = step(s, 'audit_delivered', { taskId: 'a1', auditConclusion: 'CHANGES_REQUESTED' });
function route(round) {
  const d = router.routeSchedulerFeedback(s, { taskId: 'a1', dispatchId: 'd-ca1', at: AT, role: 'auditor', exitCode: 0, auditConclusion: 'CHANGES_REQUESTED' });
  console.log(JSON.stringify({ round, stateReworkRound: s.tasks.a1.reworkRound, reworkRoundArg: round, routeTarget: d.routeTarget, nextTaskStatus: d.nextTaskStatus, trigger: d.escalation?.trigger }));
  return d;
}
for (let cycle = 0; cycle < 3; cycle++) {
  const d = route(cycle);
  s = step(s, 'escalation_opened', { escalation: d.escalation });
  s = step(s, 'escalation_resolved', { escalationId: d.escalation.escalationId, resolution: { code: 'supply_rework_package', note: 'planner rework ' + cycle, resolvedBy: 'planner', resolvedAt: AT, reworkBatchId: 'rework-' + cycle } });
  console.log(JSON.stringify({ afterResolve: { status: s.tasks.a1.status, reworkRound: s.tasks.a1.reworkRound, resolutionReworkBatchId: s.escalations[d.escalation.escalationId].resolution?.reworkBatchId } }));
  if (cycle < 2) {
    s = step(s, 'task_claimed', { taskId: 'a1', claim: claim('ca-' + (cycle + 2)) });
    s = step(s, 'dispatch_started', { taskId: 'a1' });
    s = step(s, 'audit_delivered', { taskId: 'a1', auditConclusion: 'CHANGES_REQUESTED' });
  }
}
const src = readFileSync(WT + '/src/core/scheduler.ts', 'utf8');
const reworkLines = src.split('\n').map((l, i) => ({ n: i + 1, l })).filter((x) => /reworkRound/.test(x.l));
console.log('scheduler.ts reworkRound occurrences:');
for (const x of reworkLines) console.log('  ' + x.n + ': ' + x.l.trim());
console.log('has any increment/assignment after initialization? ' + reworkLines.some((x) => x.n > 948 && /(\+\+|\+=|=[^=])/u.test(x.l)));
