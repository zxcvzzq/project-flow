// Independent read-only audit verification for C3 (PF-SCHED-MVP1-AUD).
// Direct calls against pure scheduler exports from clean D_SCHED, plus a CLI AUDITOR_NOT_READONLY scenario.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const WT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-aud';
const CLI = join(WT, 'src/cli.ts');
const NOW = '2026-12-24T00:00:00.000Z';
const core = await import(pathToFileURL(join(WT, 'src/core/scheduler.ts')).href);
const router = await import(pathToFileURL(join(WT, 'src/core/scheduler-router.ts')).href);
const rc = await import(pathToFileURL(join(WT, 'src/core/run-continue.ts')).href);
const out = { pass: 0, fail: 0, checks: [] };
function check(id, ok, detail) { out.checks.push({ id, ok: !!ok, detail }); if (ok) out.pass++; else out.fail++; }
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
function run(args) {
  const p = spawnSync(process.execPath, [CLI, ...args], { cwd: WT, encoding: 'utf8', timeout: 120000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  return { status: p.status, stdout: p.stdout ?? '', stderr: p.stderr ?? '' };
}
const pj = (res) => { try { return JSON.parse(res.stdout); } catch { return null; } };
function snapshot(root) {
  const o = {};
  if (!existsSync(root)) return o;
  const walk = (d, rel) => { for (const n of readdirSync(d).sort()) { const abs = join(d, n); const ch = rel === '' ? n : rel + '/' + n; const st = statSync(abs); if (st.isDirectory()) { o[ch + '/'] = 'dir'; walk(abs, ch); } else o[ch] = sha256(readFileSync(abs)); } };
  walk(root, '');
  return o;
}

const AT = NOW;
function builder(id, allowed = ['src/' + id + '.ts'], dependsOn = []) {
  return { id, role: 'builder', readOnly: false, dependsOn, allowedPaths: allowed, forbiddenPaths: ['.git/**'], taskPath: 't/' + id, bookPath: 'b/' + id, receiptPath: 'r/' + id };
}
function auditor(id, targets) {
  return { id, role: 'auditor', readOnly: true, dependsOn: [...targets], allowedPaths: [], forbiddenPaths: ['**'], taskPath: 't/' + id, bookPath: 'b/' + id, receiptPath: 'r/' + id, auditTargets: [...targets] };
}
function manifestFor(tasks, overrides = {}) {
  const bs = tasks.filter((t) => t.role === 'builder' || t.role === 'ops').map((t) => t.id);
  return { schemaVersion: 1, kind: 'project-flow-sched-enqueue', batchId: 'batch-aud', origin: 'lead-after-owner-discussion', approvalRef: 'APR-AUD', approvedPlanSha256: 'a'.repeat(64), setupCommit: 'b'.repeat(40), planPath: 'docs/engineering/plans/aud/plan.md', taskIds: tasks.map((t) => t.id), auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: bs }], ...overrides };
}
let evSerial = 0;
function ev(seq, type, payload) { evSerial++; return { schemaVersion: 1, eventId: 'aud-' + seq + '-' + evSerial, seq, stateVersion: seq, at: AT, type, payload }; }
function step(state, type, payload) { return core.applySchedulerEvent(state, ev(state.stateVersion + 1, type, payload)); }
function enqueueState(tasks, config = {}, overrides = {}) {
  const initial = core.createInitialSchedulerState({ repoDir: '/repo', projectKey: 'aud-key', config });
  return step(initial, 'batch_enqueued', { manifest: manifestFor(tasks, overrides), tasks });
}
const basicTasks = [builder('b1', ['src/a.ts']), auditor('a1', ['b1'])];
function basicState(config = {}, overrides = {}) { return enqueueState(basicTasks, config, overrides); }
function claimState(claimId = 'claim-1') {
  return { claimId, dispatchId: 'dispatch-' + claimId, ownerId: 'owner-1', ownerPid: 4242, workdir: '/repo', acquiredAt: AT, leaseExpiresAt: '2026-12-24T00:30:00.000Z', backend: 'synthetic-fixture', profile: 'builder', modelHint: null, sessionId: null };
}
function runningState(config = {}) {
  let s = basicState(config);
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState() });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  return s;
}
function builderDeliveredState(config = {}, overrides = {}) {
  let s = runningState(config);
  s = step(s, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40), deliveryTree: 'd'.repeat(40), receiptPath: 'docs/engineering/tasks/交付-b1.md' });
  return s;
}
function builderPassedState() { return step(builderDeliveredState(), 'mechanical_check_passed', { taskId: 'b1' }); }
function auditDeliveredState(conclusion = 'ACCEPTED_WITH_LIMITATION') {
  let s = builderPassedState();
  s = step(s, 'task_claimed', { taskId: 'a1', claim: claimState('claim-a1') });
  s = step(s, 'dispatch_started', { taskId: 'a1' });
  s = step(s, 'audit_delivered', { taskId: 'a1', auditConclusion: conclusion });
  return s;
}
function fb(overrides = {}) { return { taskId: 'b1', dispatchId: 'dispatch-1', at: AT, role: 'builder', exitCode: 0, ...overrides }; }
function continueState(overrides = {}) {
  return { schemaVersion: 1, sampleId: 'sample-1', attemptId: 'attempt-1', sessionId: 'session-1', continuationCount: 0, used: { elapsedMs: 100, tokens: 100, turns: 1 }, caps: { elapsedMs: 10000, tokens: 10000, turns: 10, maxContinuations: 2 }, continuationLog: [], halted: false, haltReason: null, ...overrides };
}
function continueObservation(overrides = {}) {
  return { schemaVersion: 1, exitCode: 0, completion: 'incomplete', output: 'truncated', signals: { quota: false, auth: false, timeout: false, budgetCutoff: false, hardCap: false, budgetGate: 'allowed' }, sessionId: 'session-1', usage: { elapsedMs: 100, tokens: 100, turns: 1 }, ...overrides };
}

// ---- 12 feedback kinds with positive + negative/priority cases ----
// 1 builder_delivered_ok
{
  const s = runningState();
  const positive = fb({ exitCode: 0, deliveryCommit: 'c'.repeat(40), mechanicalCheck: { ok: true, findings: [] } });
  const cls = router.classifyDispatchFeedback(positive);
  const d = router.routeSchedulerFeedback(s, positive);
  check('C3-01-builder-delivered-ok-classify', cls.kind === 'builder_delivered_ok' && cls.kind !== 'timeout_or_transient_network', 'kind=' + cls.kind + ' reason=' + cls.reason);
  check('C3-01-builder-delivered-ok-route', d.routeTarget === 'auditor' && d.nextTaskStatus === 'builder_delivered' && d.escalation === null, 'target=' + d.routeTarget + ' next=' + d.nextTaskStatus);
  const neg = router.classifyDispatchFeedback(fb({ exitCode: 0, deliveryCommit: 'c'.repeat(40), mechanicalCheck: { ok: false, findings: [{ code: 'X', message: 'x' }] } }));
  check('C3-01-builder-delivered-ok-negative-mechanical-false', neg.kind === 'mechanical_check_failed', 'kind=' + neg.kind);
}
// 2 mechanical_check_failed: retry twice in place (original builder), then lead at cap
{
  let s = builderDeliveredState();
  const mechInput = fb({ exitCode: 1, mechanicalCheck: { ok: false, findings: [{ code: 'M1', message: 'lint failed' }] } });
  const c0 = router.classifyDispatchFeedback(mechInput);
  const d0 = router.routeSchedulerFeedback(s, mechInput);
  check('C3-02-mechanical-classify', c0.kind === 'mechanical_check_failed', 'kind=' + c0.kind);
  check('C3-02-mechanical-retry1', d0.routeTarget === 'builder' && d0.nextTaskStatus === 'rework_pending' && d0.escalation === null && d0.reworkFindings?.[0]?.code === 'M1' && d0.nextTaskStatus !== 'admitted' && d0.switchModelTo === null, 'target=' + d0.routeTarget + ' next=' + d0.nextTaskStatus);
  s = step(s, 'mechanical_check_failed', { taskId: 'b1', findings: [{ code: 'M1', message: 'lint failed' }] });
  check('C3-02-mechanical-state-retry1', s.tasks.b1.mechanicalRetryCount === 1 && s.tasks.b1.status === 'rework_pending', 'count=' + s.tasks.b1.mechanicalRetryCount + ' status=' + s.tasks.b1.status);
  // re-claim, dispatch, deliver again -> second failure
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('claim-2') });
  check('C3-02-mechanical-rework-is-same-builder-task', s.tasks.b1.descriptor.role === 'builder' && s.tasks.b1.descriptor.id === 'b1' && s.tasks.b1.status === 'claimed', 'same task=' + s.tasks.b1.descriptor.id + ' role=' + s.tasks.b1.descriptor.role);
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  s = step(s, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40) });
  const d1 = router.routeSchedulerFeedback(s, mechInput);
  check('C3-02-mechanical-retry2', d1.routeTarget === 'builder' && d1.nextTaskStatus === 'rework_pending' && d1.escalation === null, 'target=' + d1.routeTarget + ' next=' + d1.nextTaskStatus + ' count=' + s.tasks.b1.mechanicalRetryCount);
  s = step(s, 'mechanical_check_failed', { taskId: 'b1', findings: [{ code: 'M2', message: 'lint failed' }] });
  check('C3-02-mechanical-state-retry2', s.tasks.b1.mechanicalRetryCount === 2 && s.tasks.b1.status === 'rework_pending', 'count=' + s.tasks.b1.mechanicalRetryCount + ' status=' + s.tasks.b1.status);
  const d2 = router.routeSchedulerFeedback(s, mechInput);
  check('C3-02-mechanical-cap-lead', d2.routeTarget === 'lead' && d2.nextTaskStatus === 'escalated_lead' && d2.escalation?.target === 'lead' && d2.escalation?.trigger === 'mechanical_retry_cap_reached', 'target=' + d2.routeTarget + ' next=' + d2.nextTaskStatus + ' trigger=' + d2.escalation?.trigger);
  let s3 = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('claim-3') });
  s3 = step(s3, 'dispatch_started', { taskId: 'b1' });
  s3 = step(s3, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40) });
  s3 = step(s3, 'mechanical_check_failed', { taskId: 'b1', findings: [] });
  check('C3-02-mechanical-reducer-never-exceeds-cap', s3.tasks.b1.mechanicalRetryCount === 3 && s3.tasks.b1.status === 'escalated_lead' && s3.tasks.b1.mechanicalCheckPassed === false, 'count=' + s3.tasks.b1.mechanicalRetryCount + ' status=' + s3.tasks.b1.status);
}
// 3 quota_exhausted: next candidate; pool empty -> user
{
  const s = runningState();
  s.tasks.b1.exhaustedModels = ['m-1'];
  const input = fb({ exitCode: 1, stdoutSnippet: 'HTTP 429 rate limit exceeded', availableFallbackModels: ['m-1', 'm-2'] });
  const c = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-03-quota-classify', c.kind === 'quota_exhausted', 'kind=' + c.kind);
  check('C3-03-quota-next-candidate', d.routeTarget === 'model_router' && d.switchModelTo === 'm-2' && d.nextTaskStatus === 'admitted' && d.escalation === null && d.feedbackKind === 'quota_exhausted', 'target=' + d.routeTarget + ' switch=' + d.switchModelTo + ' next=' + d.nextTaskStatus);
  const d2 = router.routeSchedulerFeedback(s, fb({ exitCode: 1, stdoutSnippet: '429 rate limit exceeded', availableFallbackModels: ['m-1'] }));
  check('C3-03-quota-pool-exhausted', d2.routeTarget === 'user' && d2.nextTaskStatus === 'escalated_user' && d2.switchModelTo === null && d2.escalation?.trigger === 'quota_pool_exhausted' && d2.escalation?.target === 'user', 'target=' + d2.routeTarget + ' switch=' + d2.switchModelTo + ' trigger=' + d2.escalation?.trigger);
  const reduced = step(s, 'quota_exhausted', { taskId: 'b1', model: 'm-1', exhaustedModel: 'm-1', switchModelTo: 'm-2' });
  check('C3-03-quota-reducer-restores-admitted', reduced.tasks.b1.status === 'admitted' && reduced.tasks.b1.exhaustedModels.includes('m-1'), 'status=' + reduced.tasks.b1.status + ' exhausted=' + JSON.stringify(reduced.tasks.b1.exhaustedModels));
  const neg = router.classifyDispatchFeedback(fb({ exitCode: 0, stdoutSnippet: '429 rate limit exceeded', deliveryCommit: 'c'.repeat(40), mechanicalCheck: { ok: true, findings: [] } }));
  check('C3-03-quota-negative-delivered-ok-precedence', neg.kind === 'quota_exhausted', 'kind=' + neg.kind + ' (quota signal is checked before delivered_ok by contract priority)');
}
// 4 auth_failed: hard stop, escalate user, never switch model
{
  const s = runningState();
  const input = fb({ exitCode: 1, stderrSnippet: 'invalid api key: authentication failed', availableFallbackModels: ['m-2', 'm-3'] });
  const c = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-04-auth-classify', c.kind === 'auth_failed', 'kind=' + c.kind);
  check('C3-04-auth-escalates-user-no-model-switch', d.routeTarget === 'user' && d.nextTaskStatus === 'escalated_user' && d.switchModelTo === null && d.escalation?.target === 'user' && d.escalation?.trigger === 'auth_required', 'target=' + d.routeTarget + ' next=' + d.nextTaskStatus + ' switch=' + d.switchModelTo + ' trigger=' + d.escalation?.trigger);
  const both = router.classifyDispatchFeedback(fb({ exitCode: 1, stderrSnippet: 'authentication failed; HTTP 429 rate limit exceeded', availableFallbackModels: ['m-2'] }));
  const dBoth = router.routeSchedulerFeedback(s, fb({ exitCode: 1, stderrSnippet: 'authentication failed; HTTP 429 rate limit exceeded', availableFallbackModels: ['m-2'] }));
  check('C3-04-auth-beats-quota', both.kind === 'auth_failed' && dBoth.switchModelTo === null && dBoth.nextTaskStatus === 'escalated_user', 'kind=' + both.kind + ' switch=' + dBoth.switchModelTo);
  const reduced = step(s, 'auth_failed', { taskId: 'b1', message: 'auth' });
  check('C3-04-auth-reducer-stops', reduced.tasks.b1.status === 'escalated_user' && reduced.tasks.b1.activeClaim === null && reduced.tasks.b1.exhaustedModels.length === 0, 'status=' + reduced.tasks.b1.status + ' exhausted=' + JSON.stringify(reduced.tasks.b1.exhaustedModels));
  const neg = router.classifyDispatchFeedback(fb({ exitCode: 1, stderrSnippet: 'HTTP 429 rate limit exceeded' }));
  check('C3-04-auth-negative-not-auth', neg.kind === 'quota_exhausted', 'kind=' + neg.kind);
}
// 5 output_truncated: reuse run-continue decide() both actions
{
  const s = runningState();
  const st = continueState(), ob = continueObservation();
  const expected = rc.decide(st, ob);
  const input = fb({ exitCode: 0, runContinueState: st, runContinueObservation: ob });
  const cls = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-05-truncated-classify', cls.kind === 'output_truncated' && JSON.stringify(cls.continueDecision) === JSON.stringify(expected), 'kind=' + cls.kind + ' decision=' + JSON.stringify(expected.action));
  check('C3-05-truncated-continue-resume', expected.action === 'continue_same_session' && d.routeTarget === 'same_executor_resume' && d.nextTaskStatus === 'resume_pending' && d.resumeSessionId === 'session-1' && d.escalation === null, 'expectedAction=' + expected.action + ' route=' + d.routeTarget + ' next=' + d.nextTaskStatus + ' session=' + d.resumeSessionId);
  const stopState = continueState(), stopObs = continueObservation({ completion: 'missing' });
  const stopDecision = rc.decide(stopState, stopObs);
  const dStop = router.routeSchedulerFeedback(s, fb({ exitCode: 0, runContinueState: stopState, runContinueObservation: stopObs }));
  check('C3-05-truncated-stop-escalates', stopDecision.action === 'stop' && dStop.routeTarget === 'lead' && dStop.nextTaskStatus === 'escalated_lead' && dStop.resumeSessionId === null && dStop.escalation?.target === 'lead', 'expectedAction=' + stopDecision.action + ' route=' + dStop.routeTarget + ' next=' + dStop.nextTaskStatus);
  const neg = router.classifyDispatchFeedback(fb({ exitCode: 0, runContinueState: st, runContinueObservation: continueObservation({ completion: 'complete', output: 'complete' }) }));
  check('C3-05-truncated-negative-complete-not-truncated', neg.kind !== 'output_truncated', 'kind=' + neg.kind);
}
// 6 timeout_or_transient_network: bounded retry then lead
{
  const s = runningState();
  const d0 = router.routeSchedulerFeedback(s, fb({ exitCode: null, timedOut: true }));
  check('C3-06-transient-within-cap', d0.feedbackKind === 'timeout_or_transient_network' && d0.routeTarget === 'builder' && d0.nextTaskStatus === 'admitted' && d0.escalation === null, 'kind=' + d0.feedbackKind + ' target=' + d0.routeTarget + ' next=' + d0.nextTaskStatus);
  const s1 = step(s, 'transient_failure_requeued', { taskId: 'b1' });
  check('C3-06-transient-reducer-count', s1.tasks.b1.transientRetryCount === 1, 'count=' + s1.tasks.b1.transientRetryCount);
  const d1 = router.routeSchedulerFeedback(s1, fb({ exitCode: null, timedOut: true }));
  check('C3-06-transient-exhausted', d1.routeTarget === 'lead' && d1.nextTaskStatus === 'escalated_lead' && d1.escalation?.target === 'lead', 'target=' + d1.routeTarget + ' next=' + d1.nextTaskStatus);
  const zero = router.routeSchedulerFeedback(basicState({ maxTransientRetries: 0 }), fb({ exitCode: null, timedOut: true }));
  check('C3-06-transient-zero-cap', zero.nextTaskStatus === 'escalated_lead', 'next=' + zero.nextTaskStatus);
  const neg = router.classifyDispatchFeedback(fb({ exitCode: 1, stderrSnippet: 'authentication failed' }));
  check('C3-06-transient-negative-auth', neg.kind === 'auth_failed', 'kind=' + neg.kind);
}
// 7 audit_accepted: only awaiting_lead_adoption with lead adoption escalation; never auto complete
{
  const s = auditDeliveredState('ACCEPTED_WITH_LIMITATION');
  const input = fb({ taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: 'ACCEPTED_WITH_LIMITATION' });
  const cls = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-07-audit-accepted-classify', cls.kind === 'audit_accepted', 'kind=' + cls.kind);
  check('C3-07-audit-accepted-awaiting-adoption', d.feedbackKind === 'audit_accepted' && d.nextTaskStatus === 'awaiting_lead_adoption' && d.nextBatchStatus === 'awaiting_lead_adoption' && d.routeTarget === 'lead' && d.escalation?.trigger === 'lead_adoption_required' && d.escalation?.target === 'lead', 'next=' + d.nextTaskStatus + ' batch=' + d.nextBatchStatus + ' trigger=' + d.escalation?.trigger);
  check('C3-07-audit-accepted-never-completed', d.nextTaskStatus !== 'completed' && d.nextBatchStatus !== 'completed' && (d.escalation?.suggestedActions ?? []).some((a) => a.code === 'adopt_and_close'), 'next=' + d.nextTaskStatus + ' actions=' + JSON.stringify((d.escalation?.suggestedActions ?? []).map((a) => a.code)));
  let direct; try { step(s, 'task_completed', { taskId: 'a1' }); direct = null; } catch (e) { direct = e.code; }
  check('C3-07-audit-delivered-cannot-jump-completed', direct !== null, 'error=' + direct);
  const opened = step(s, 'escalation_opened', { escalation: d.escalation });
  check('C3-07-audit-accepted-state-awaiting', opened.tasks.a1.status === 'awaiting_lead_adoption' && opened.escalations[d.escalation.escalationId] !== undefined, 'status=' + opened.tasks.a1.status);
  const neg = router.classifyDispatchFeedback(fb({ taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: 'BLOCKED' }));
  check('C3-07-audit-accepted-negative-blocked', neg.kind === 'audit_blocked', 'kind=' + neg.kind);
}
// 8 audit_changes_requested_in_scope: always planner EscalationPacket; reworkRound >= 2 -> lead
{
  const s = auditDeliveredState('CHANGES_REQUESTED');
  const input = fb({ taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: 'CHANGES_REQUESTED', auditFindings: [{ severity: 'P1', message: 'missing evidence' }] });
  const cls = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-08-changes-requested-classify', cls.kind === 'audit_changes_requested_in_scope', 'kind=' + cls.kind);
  check('C3-08-changes-requested-planner-escalation', d.routeTarget === 'planner' && d.nextTaskStatus === 'escalated_planner' && d.escalation?.target === 'planner' && d.escalation?.trigger === 'audit_changes_requested_needs_rework_package' && (d.escalation?.suggestedActions ?? []).some((a) => a.code === 'supply_rework_package'), 'target=' + d.routeTarget + ' next=' + d.nextTaskStatus + ' escTarget=' + d.escalation?.target + ' trigger=' + d.escalation?.trigger);
  check('C3-08-changes-requested-never-widens', d.nextTaskStatus !== 'completed' && d.nextTaskStatus !== 'admitted' && d.switchModelTo === null, 'next=' + d.nextTaskStatus);
  const atCap = structuredClone(s); atCap.tasks.a1.reworkRound = 2;
  const d2 = router.routeSchedulerFeedback(atCap, input);
  check('C3-08-rework-cap-lead', d2.routeTarget === 'lead' && d2.nextTaskStatus === 'escalated_lead' && d2.escalation?.trigger === 'rework_cap_reached' && d2.escalation?.target === 'lead', 'target=' + d2.routeTarget + ' next=' + d2.nextTaskStatus + ' trigger=' + d2.escalation?.trigger);
  const below = structuredClone(s); below.tasks.a1.reworkRound = 1;
  const d3 = router.routeSchedulerFeedback(below, input);
  check('C3-08-rework-below-cap-still-planner', d3.escalation?.target === 'planner', 'target=' + d3.escalation?.target);
  const neg = router.classifyDispatchFeedback(fb({ taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: 'ACCEPTED_WITH_LIMITATION' }));
  check('C3-08-changes-requested-negative-accepted', neg.kind === 'audit_accepted', 'kind=' + neg.kind);
}
// 9 scope_ambiguous_or_change_required
{
  const s = runningState();
  const input = fb({ scopeAmbiguousReason: 'contract boundary unclear', stderrSnippet: 'authentication failed' });
  const cls = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-09-scope-classify-priority', cls.kind === 'scope_ambiguous_or_change_required', 'kind=' + cls.kind);
  check('C3-09-scope-planner-escalation', d.routeTarget === 'planner' && d.nextTaskStatus === 'escalated_planner' && d.escalation?.target === 'planner' && d.escalation?.trigger === 'scope_ambiguous_or_change_required', 'target=' + d.routeTarget + ' next=' + d.nextTaskStatus + ' trigger=' + d.escalation?.trigger);
  const neg = router.classifyDispatchFeedback(fb({ scopeAmbiguousReason: null, exitCode: 1, stderrSnippet: 'authentication failed' }));
  check('C3-09-scope-negative-null', neg.kind === 'auth_failed', 'kind=' + neg.kind);
}
// 10 audit_blocked (incl missing conclusion fail-closed)
{
  const s = auditDeliveredState('BLOCKED');
  const input = fb({ taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: 'BLOCKED' });
  const cls = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-10-audit-blocked-classify', cls.kind === 'audit_blocked', 'kind=' + cls.kind);
  check('C3-10-audit-blocked-lead-escalation', d.routeTarget === 'lead' && d.nextTaskStatus === 'escalated_lead' && d.escalation?.target === 'lead' && d.escalation?.trigger === 'audit_blocked', 'target=' + d.routeTarget + ' next=' + d.nextTaskStatus + ' trigger=' + d.escalation?.trigger);
  const missing = router.routeSchedulerFeedback(s, fb({ taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: null }));
  check('C3-10-audit-blocked-missing-conclusion-failclosed', missing.feedbackKind === 'audit_blocked' && missing.nextTaskStatus === 'escalated_lead', 'kind=' + missing.feedbackKind + ' next=' + missing.nextTaskStatus);
  const neg = router.classifyDispatchFeedback(fb({ taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: 'CHANGES_REQUESTED' }));
  check('C3-10-audit-blocked-negative-changes', neg.kind === 'audit_changes_requested_in_scope', 'kind=' + neg.kind);
}
// 11 budget_denied_or_exhausted
{
  const s = runningState();
  const input = fb({ budgetDenied: { code: 'BUDGET_DENIED', message: 'cap exhausted' }, stderrSnippet: 'authentication failed', scopeAmbiguousReason: 'x' });
  const cls = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-11-budget-classify-priority', cls.kind === 'budget_denied_or_exhausted', 'kind=' + cls.kind);
  check('C3-11-budget-pauses-batch', d.routeTarget === 'user' && d.nextTaskStatus === 'escalated_user' && d.nextBatchStatus === 'paused_budget' && d.pauseBatch === true && d.escalation?.target === 'user' && d.escalation?.trigger === 'budget_denied_or_exhausted' && (d.escalation?.suggestedActions ?? []).some((a) => a.code === 'topup_budget_and_resume'), 'target=' + d.routeTarget + ' nextBatch=' + d.nextBatchStatus + ' pause=' + d.pauseBatch + ' trigger=' + d.escalation?.trigger);
  const opened = step(s, 'escalation_opened', { escalation: d.escalation });
  check('C3-11-budget-batch-paused', opened.batchStatus === 'paused_budget' && opened.tasks.b1.status === 'escalated_user', 'batch=' + opened.batchStatus + ' task=' + opened.tasks.b1.status);
  const neg = router.classifyDispatchFeedback(fb({ budgetDenied: null, exitCode: 1, stderrSnippet: 'authentication failed' }));
  check('C3-11-budget-negative-nobody', neg.kind === 'auth_failed', 'kind=' + neg.kind);
}
// 12 write_boundary_or_redline_violation
{
  const s = runningState();
  const input = fb({ redlineViolation: { code: 'R3', message: 'touched forbidden file', changedPaths: ['src/core/x.ts'] }, budgetDenied: { code: 'B', message: 'b' }, scopeAmbiguousReason: 'x' });
  const cls = router.classifyDispatchFeedback(input);
  const d = router.routeSchedulerFeedback(s, input);
  check('C3-12-redline-classify-priority', cls.kind === 'write_boundary_or_redline_violation', 'kind=' + cls.kind);
  check('C3-12-redline-lead-isolate', d.routeTarget === 'lead' && d.nextTaskStatus === 'escalated_lead' && d.isolateWorktree === true && d.escalation?.target === 'lead' && d.escalation?.trigger === 'write_boundary_or_redline_violation', 'target=' + d.routeTarget + ' next=' + d.nextTaskStatus + ' isolate=' + d.isolateWorktree + ' trigger=' + d.escalation?.trigger);
  const reduced = step(s, 'redline_violation', { taskId: 'b1', code: 'R3', message: 'touched forbidden file' });
  check('C3-12-redline-reducer-escalates', reduced.tasks.b1.status === 'escalated_lead' && reduced.tasks.b1.activeClaim === null, 'status=' + reduced.tasks.b1.status);
  const neg = router.classifyDispatchFeedback(fb({ redlineViolation: null, scopeAmbiguousReason: 'x' }));
  check('C3-12-redline-negative-null', neg.kind === 'scope_ambiguous_or_change_required', 'kind=' + neg.kind);
}

// ---- coverage: all 12 FeedbackKind names observed ----
const OBSERVED = new Set(out.checks.map((c) => c.id.split('-').slice(0, 2).join('-')).filter((x) => /^C3-\d\d$/u.test(x)));
check('C3-all-12-kinds-exercised', OBSERVED.size === 12, 'observed=' + JSON.stringify([...OBSERVED].sort()));

// ---- static safety: no auto merge/push/gate, only non-mutating git operations ----
{
  const files = ['src/core/scheduler.ts', 'src/core/scheduler-router.ts', 'src/core/scheduler-store.ts', 'src/core/scheduler-bridge.ts', 'src/commands/scheduler.ts', 'src/commands/scheduler-exec.ts'];
  const all = files.map((f) => readFileSync(join(WT, f), 'utf8')).join('\n');
  const mutating = all.match(/(?:gitRun|execFileSync|spawnSync)\([^\n]*(?:merge|push|commit)['"]/gu) ?? [];
  check('C3-static-no-git-merge-push-commit-calls', mutating.length === 0, 'matches=' + JSON.stringify(mutating));
  const gitOps = [...all.matchAll(/gitRun\([^,]+,\s*\[([^\]]+)\]/gu)].map((m) => m[1]);
  check('C3-static-git-ops-only-worktree-clone-checkout-status', gitOps.every((g) => /worktree|clone|checkout|status/u.test(g)), JSON.stringify(gitOps));
  // budget settlement: settleRunBudgetAttempt is in a finally block; completed defaults false and is set only on success
  const execText = readFileSync(join(WT, 'src/commands/scheduler-exec.ts'), 'utf8');
  const finallyIdx = execText.lastIndexOf('} finally {');
  const settleIdx = execText.indexOf('settleRunBudgetAttempt(', finallyIdx);
  const completedDecl = /let completed = false;/u.test(execText);
  const completionAssigns = [...execText.matchAll(/(?<!let )completed = ([^;]+);/gu)].map((m) => m[1].trim());
  check('C3-static-op012-worst-case-settlement', finallyIdx > 0 && settleIdx > finallyIdx && completedDecl && completionAssigns.length > 0 && completionAssigns.every((a) => /failureKind === 'none'|exitCode === 0/u.test(a)),
    'settleInFinally=' + (settleIdx > finallyIdx) + ' completedDefaultFalse=' + completedDecl + ' assigns=' + JSON.stringify(completionAssigns));
  check('C3-static-op012-no-usage-when-not-completed', /completed && settleUsage !== undefined \? \{ usage: settleUsage as any \} : \{\}/u.test(execText.replace(/\s+/gu, ' ')) || /completed && settleUsage !== undefined/u.test(execText), 'usage passed only when completed && settleUsage defined; completed: settled with completed boolean');
}

// ---- CLI AUDITOR_NOT_READONLY scenario against clean D_SCHED ----
function git(repo, args) {
  const p = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'aud', GIT_AUTHOR_EMAIL: 'aud@example.invalid', GIT_COMMITTER_NAME: 'aud', GIT_COMMITTER_EMAIL: 'aud@example.invalid' } });
  if (p.status !== 0) throw new Error('git failed ' + args.join(' ') + ': ' + p.stderr);
  return p.stdout.trim();
}
function makeCliFixture(readOnly) {
  const root = mkdtempSync(join(tmpdir(), 'pf-aud-c3-'));
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'src'), { recursive: true });
  writeFileSync(join(repo, 'README.md'), 'audit fixture\n');
  writeFileSync(join(repo, 'src', 'b1.ts'), 'export const x = 1;\n');
  git(repo, ['init', '--quiet']);
  git(repo, ['config', 'user.name', 'Audit Fixture']);
  git(repo, ['config', 'user.email', 'audit@example.invalid']);
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'base']);
  const base = git(repo, ['rev-parse', 'HEAD']);
  const defs = [{ id: 'B1', role: 'builder', depends: [], allowed: ['src/b1.ts'] }, { id: 'A1', role: 'auditor', depends: ['B1'], allowed: [] }];
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  for (const d of defs) {
    const ro = d.role === 'auditor';
    writeFileSync(join(repo, 'docs/engineering/tasks/' + d.id + '.task.json'), JSON.stringify({ id: d.id, title: 'Task ' + d.id, plan_version: 1, role: d.role, objective: 'fixture', criteria: [{ id: 'C1', statement: 'fixture' }], reviewer: 'lead', read_only: ro, depends_on_steps: d.depends, allowed_paths: [...d.allowed, 'docs/engineering/tasks/交付-' + d.id + '.md', 'docs/engineering/evidence/' + d.id + '/**'], forbidden_paths: [], repo: { path: repo, head: base }, experience: { note: 'searched' }, doc_impact: { note: 'none' }, delivery: { requireCommit: false, checkReturn: false } }, null, 2) + '\n');
  }
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  for (const d of defs) {
    writeFileSync(join(repo, 'docs/engineering/tasks/' + d.id + '.task.json'), JSON.stringify({ id: d.id, title: 'Task ' + d.id, plan_version: 1, role: d.role, objective: 'fixture', criteria: [{ id: 'C1', statement: 'fixture' }], reviewer: 'lead', read_only: d.role === 'auditor', depends_on_steps: d.depends, allowed_paths: [...d.allowed, 'docs/engineering/tasks/交付-' + d.id + '.md', 'docs/engineering/evidence/' + d.id + '/**'], forbidden_paths: [], repo: { path: repo, head: base }, experience: { note: 'searched' }, doc_impact: { note: 'none' }, delivery: { requireCommit: false, checkReturn: false } }, null, 2) + '\n');
  }
  const planRel = 'docs/engineering/plans/aud/plan.md';
  mkdirSync(join(repo, dirname(planRel)), { recursive: true });
  writeFileSync(join(repo, planRel), ['# plan', '', '- docs/engineering/tasks/B1.task.json', '- docs/engineering/tasks/A1.task.json', ''].join('\n'));
  const modelsPath = join(repo, 'models.json');
  writeFileSync(modelsPath, JSON.stringify({ schemaVersion: 1, executors: { 'exec-builder': { command: [process.execPath, '-e', 'process.exit(0)'] }, 'exec-auditor': { command: [process.execPath, '-e', 'process.exit(0)'], readOnly: readOnly } }, models: { 'm-builder-a': { executor: 'exec-builder', model: 'm-builder-a' }, 'm-auditor': { executor: 'exec-auditor', model: 'mock-auditor' } }, profiles: { builder: { prefer: ['m-builder-a'] }, auditor: { prefer: ['m-auditor'] } }, roles: { builder: 'builder', ops: 'builder', auditor: 'auditor', reviewer: 'auditor' }, retry: { maxAttempts: 1 } }, null, 2) + '\n');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '--quiet', '-m', 'tasks']);
  const setupCommit = git(repo, ['rev-parse', 'HEAD']);
  const manifest = { schemaVersion: 1, kind: 'project-flow-sched-enqueue', batchId: 'batch-auditor-gate', origin: 'lead-after-owner-discussion', approvalRef: 'APR-AUD', approvedPlanSha256: sha256(readFileSync(join(repo, planRel))), setupCommit, planPath: planRel, taskIds: ['B1', 'A1'], auditPairs: [{ auditorTaskId: 'A1', targetTaskIds: ['B1'] }] };
  const manifestPath = join(root, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const stateDir = join(root, 'state');
  const init = run(['sched', 'init', '--state-dir=' + stateDir, '--repo=' + repo, '--models=' + modelsPath, '--now=' + NOW, '--json']);
  const enq = run(['sched', 'enqueue', '--state-dir=' + stateDir, '--manifest=' + manifestPath, '--now=' + NOW, '--json']);
  return { root, repo, stateDir, init, enq, setupCommit };
}
{
  const env = makeCliFixture(false);
  check('C3-09-init-enqueue-fixture', env.init.status === 0 && env.enq.status === 0, 'init=' + env.init.status + ' enqueue=' + env.enq.status + ' err=' + (env.enq.stderr || env.enq.stdout).slice(0, 200));
  const t1 = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const t1j = pj(t1);
  const dispatchId = t1j?.dispatched?.[0]?.dispatchId;
  check('C3-09-tick-claims-builder', t1.status === 0 && !!dispatchId, 'exit=' + t1.status + ' dispatch=' + dispatchId);
  const fbPath = join(env.root, 'fb-delivered.json');
  writeFileSync(fbPath, JSON.stringify({ eventId: 'aud-fb-delivered-1', taskId: 'B1', dispatchId, role: 'builder', exitCode: 0, deliveryCommit: env.setupCommit, deliveryTree: 'd'.repeat(40), receiptPath: 'docs/engineering/tasks/交付-B1.md', mechanicalCheck: { ok: true, findings: [] } }) + '\n');
  const fbr = run(['sched', 'feedback', '--state-dir=' + env.stateDir, '--event=' + fbPath, '--now=' + NOW, '--json']);
  const fs1 = pj(fbr);
  check('C3-09-builder-delivered-ok-mechanical-passed', fbr.status === 0 && fs1?.routingDecision?.feedbackKind === 'builder_delivered_ok' && fs1?.taskState?.status === 'builder_delivered' && fs1?.taskState?.mechanicalCheckPassed === true, 'exit=' + fbr.status + ' kind=' + fs1?.routingDecision?.feedbackKind + ' status=' + fs1?.taskState?.status + ' mech=' + fs1?.taskState?.mechanicalCheckPassed);
  const before = snapshot(env.stateDir);
  const t2 = run(['sched', 'tick', '--state-dir=' + env.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const t2j = pj(t2);
  check('C3-09-writable-auditor-hard-rejected', t2.status === 1 && t2j?.ok === false && t2j?.error?.code === 'AUDITOR_NOT_READONLY', 'exit=' + t2.status + ' error=' + JSON.stringify(t2j?.error));
  const st = run(['sched', 'status', '--state-dir=' + env.stateDir, '--json']);
  const stj = pj(st);
  const a1 = (stj?.tasks ?? []).find((t) => t.id === 'A1');
  check('C3-09-writable-auditor-no-side-effect', a1?.status === 'admitted' && (stj?.activeClaims ?? []).length === 0 && (stj?.openEscalations ?? []).length === 0 && !existsSync(join(env.stateDir, 'clones')), 'A1=' + a1?.status + ' claims=' + JSON.stringify(stj?.activeClaims) + ' clones=' + existsSync(join(env.stateDir, 'clones')));
  check('C3-09-writable-auditor-state-untouched', JSON.stringify(snapshot(env.stateDir)) === JSON.stringify(before), 'state-dir snapshot identical before/after rejected tick');
  // converse: readOnly true allows the auditor to be dispatched (manual bridge)
  const envOk = makeCliFixture(true);
  check('C3-09b-init-enqueue-readonly-fixture', envOk.init.status === 0 && envOk.enq.status === 0, 'init=' + envOk.init.status + ' enqueue=' + envOk.enq.status);
  const t1b = run(['sched', 'tick', '--state-dir=' + envOk.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const d1b = pj(t1b)?.dispatched?.[0]?.dispatchId;
  writeFileSync(join(envOk.root, 'fb.json'), JSON.stringify({ eventId: 'aud-fb-1', taskId: 'B1', dispatchId: d1b, role: 'builder', exitCode: 0, deliveryCommit: envOk.setupCommit, deliveryTree: 'd'.repeat(40), receiptPath: 'docs/engineering/tasks/交付-B1.md', mechanicalCheck: { ok: true, findings: [] } }) + '\n');
  run(['sched', 'feedback', '--state-dir=' + envOk.stateDir, '--event=' + join(envOk.root, 'fb.json'), '--now=' + NOW, '--json']);
  const t2b = run(['sched', 'tick', '--state-dir=' + envOk.stateDir, '--backend=manual-bridge', '--now=' + NOW, '--json']);
  const t2bj = pj(t2b);
  check('C3-09b-readonly-auditor-dispatches', t2b.status === 0 && (t2bj?.dispatched ?? []).some((d) => d.taskId === 'A1') && existsSync(join(envOk.stateDir, 'clones')), 'exit=' + t2b.status + ' dispatched=' + JSON.stringify((t2bj?.dispatched ?? []).map((d) => d.taskId)) + ' out=' + t2b.stdout.slice(0, 500) + ' err=' + t2b.stderr.slice(0, 200));
}

console.log(JSON.stringify({ pass: out.pass, fail: out.fail, checks: out.checks }, null, 2));
process.exitCode = out.fail === 0 ? 0 : 1;
