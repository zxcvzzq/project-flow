import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_SCHED_CONFIG,
  SCHED_ENQUEUE_KIND,
  SCHED_ESCALATION_KIND,
  SCHED_SCHEMA_VERSION,
  SchedulerCoreError,
  applySchedulerEvent,
  createInitialSchedulerState,
  detectWriteSetConflicts,
  normalizeSchedulerConfig,
  parseEnqueueManifest,
  pathsMayOverlap,
  replaySchedulerEvents,
  selectNextClaimableTasks,
  validateBatchGraphAndCoverage,
} from '../src/core/scheduler.ts';
import type {
  EnqueueManifest,
  SchedulerClaimState,
  SchedulerEvent,
  SchedulerState,
  SchedulerTaskDescriptor,
} from '../src/core/scheduler.ts';
import {
  buildEscalationPacket,
  classifyDispatchFeedback,
  routeSchedulerFeedback,
  validateEscalationResolution,
} from '../src/core/scheduler-router.ts';
import type { DispatchFeedbackInput } from '../src/core/scheduler-router.ts';
import { decide } from '../src/core/run-continue.ts';
import type { RunContinueState, RunObservation } from '../src/core/run-continue.ts';
import { DEFAULT_AUTH_PATTERNS, DEFAULT_QUOTA_PATTERNS, classifyFailure } from '../src/core/models.ts';

const AT = '2026-12-24T00:00:00.000Z';
const SHA64 = 'a'.repeat(64);
const SHA40 = 'b'.repeat(40);

function requireCode(fn: () => unknown, code: string): void {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof SchedulerCoreError);
    assert.equal(error.code, code);
    return true;
  });
}

function manifest(overrides: Partial<EnqueueManifest> = {}): EnqueueManifest {
  return {
    schemaVersion: 1,
    kind: SCHED_ENQUEUE_KIND,
    batchId: 'batch-1',
    origin: 'lead-after-owner-discussion',
    approvalRef: 'approval-1',
    approvedPlanSha256: SHA64,
    setupCommit: SHA40,
    planPath: 'docs/engineering/plans/x/plan.md',
    taskIds: ['b1', 'a1'],
    auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1'] }],
    ...overrides,
  };
}

function builder(id: string, allowedPaths: string[] = [`src/${id}.ts`], dependsOn: string[] = []): SchedulerTaskDescriptor {
  return {
    id,
    role: 'builder',
    readOnly: false,
    dependsOn,
    allowedPaths,
    forbiddenPaths: ['.git/**'],
    taskPath: `docs/engineering/tasks/${id}.task.json`,
    bookPath: `docs/engineering/tasks/book-${id}.md`,
    receiptPath: `docs/engineering/tasks/receipt-${id}.md`,
  };
}

function auditor(id: string, targets: string[], dependsOn: string[] = targets): SchedulerTaskDescriptor {
  return {
    id,
    role: 'auditor',
    readOnly: true,
    dependsOn: [...dependsOn],
    allowedPaths: [],
    forbiddenPaths: ['**'],
    taskPath: `docs/engineering/tasks/${id}.task.json`,
    bookPath: `docs/engineering/tasks/book-${id}.md`,
    receiptPath: `docs/engineering/tasks/receipt-${id}.md`,
    auditTargets: [...targets],
  };
}

let eventSerial = 0;
function ev(seq: number, type: SchedulerEvent['type'], payload: Record<string, unknown>, overrides: Partial<SchedulerEvent> = {}): SchedulerEvent {
  eventSerial += 1;
  return {
    schemaVersion: 1,
    eventId: `ev-${seq}-${type}-${eventSerial}`,
    seq,
    stateVersion: seq,
    at: AT,
    type,
    payload,
    ...overrides,
  };
}

function step(state: SchedulerState, type: SchedulerEvent['type'], payload: Record<string, unknown>, at = AT): SchedulerState {
  return applySchedulerEvent(state, ev(state.stateVersion + 1, type, payload, { at }));
}

function claimState(claimId = 'claim-1'): SchedulerClaimState {
  return {
    claimId,
    dispatchId: `dispatch-${claimId}`,
    ownerId: 'owner-1',
    ownerPid: 4242,
    workdir: '/repo',
    acquiredAt: AT,
    leaseExpiresAt: '2026-12-24T00:30:00.000Z',
    backend: 'synthetic-fixture',
    profile: 'builder',
    modelHint: null,
    sessionId: null,
  };
}

function enqueueState(tasks: SchedulerTaskDescriptor[], overrides: Partial<EnqueueManifest> = {}, config: Parameters<typeof normalizeSchedulerConfig>[0] = {}): SchedulerState {
  const m = manifest({ taskIds: tasks.map((task) => task.id), ...overrides });
  const initial = createInitialSchedulerState({ repoDir: '/repo', projectKey: 'project-key', config });
  return step(initial, 'batch_enqueued', { manifest: m, tasks });
}

function basicState(config: Parameters<typeof normalizeSchedulerConfig>[0] = {}): SchedulerState {
  return enqueueState([builder('b1', ['src/a.ts']), auditor('a1', ['b1'])], {}, config);
}

function runningState(config: Parameters<typeof normalizeSchedulerConfig>[0] = {}): SchedulerState {
  let s = basicState(config);
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState() });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  return s;
}

function driveBuilderDelivered(config: Parameters<typeof normalizeSchedulerConfig>[0] = {}): SchedulerState {
  let s = basicState(config);
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState() });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  s = step(s, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40), deliveryTree: 'd'.repeat(40), receiptPath: 'docs/engineering/tasks/receipt-b1.md' });
  return s;
}

function driveBuilderPassed(config: Parameters<typeof normalizeSchedulerConfig>[0] = {}): SchedulerState {
  return step(driveBuilderDelivered(config), 'mechanical_check_passed', { taskId: 'b1' });
}

function driveAuditDelivered(config: Parameters<typeof normalizeSchedulerConfig>[0] = {}): SchedulerState {
  let s = driveBuilderPassed(config);
  s = step(s, 'task_claimed', { taskId: 'a1', claim: claimState('claim-a1') });
  s = step(s, 'dispatch_started', { taskId: 'a1' });
  s = step(s, 'audit_delivered', { taskId: 'a1', auditConclusion: 'ACCEPTED_WITH_LIMITATION' });
  return s;
}

function feedback(_state: SchedulerState, overrides: Partial<DispatchFeedbackInput>): DispatchFeedbackInput {
  return {
    taskId: 'b1',
    dispatchId: 'dispatch-1',
    at: AT,
    role: 'builder',
    exitCode: 0,
    ...overrides,
  };
}

function continueState(overrides: Partial<RunContinueState> = {}): RunContinueState {
  return {
    schemaVersion: 1,
    sampleId: 'sample-1',
    attemptId: 'attempt-1',
    sessionId: 'session-1',
    continuationCount: 0,
    used: { elapsedMs: 100, tokens: 100, turns: 1 },
    caps: { elapsedMs: 10000, tokens: 10000, turns: 10, maxContinuations: 2 },
    continuationLog: [],
    halted: false,
    haltReason: null,
    ...overrides,
  };
}

function continueObservation(overrides: Partial<RunObservation> = {}): RunObservation {
  return {
    schemaVersion: 1,
    exitCode: 0,
    completion: 'incomplete',
    output: 'truncated',
    signals: { quota: false, auth: false, timeout: false, budgetCutoff: false, hardCap: false, budgetGate: 'allowed' },
    sessionId: 'session-1',
    usage: { elapsedMs: 100, tokens: 100, turns: 1 },
    ...overrides,
  };
}

// ---------------------------------------------------------------------------
// C1: schema, config, manifest, graph, reducer and replay
// ---------------------------------------------------------------------------

test('C1 constants and default scheduler config are the frozen defaults', () => {
  assert.equal(SCHED_SCHEMA_VERSION, 1);
  assert.equal(SCHED_ENQUEUE_KIND, 'project-flow-sched-enqueue');
  assert.equal(SCHED_ESCALATION_KIND, 'project-flow-sched-escalation');
  assert.deepEqual({ ...DEFAULT_SCHED_CONFIG }, {
    maxParallelBuilders: 2,
    maxParallelBuildersCap: 4,
    maxMechanicalRetries: 2,
    maxReworkRounds: 2,
    maxTransientRetries: 1,
    defaultLeaseTtlMs: 1_800_000,
    activePolls: 0,
  });
  assert.deepEqual(normalizeSchedulerConfig(), {
    maxParallelBuilders: 2,
    maxMechanicalRetries: 2,
    maxReworkRounds: 2,
    maxTransientRetries: 1,
    defaultLeaseTtlMs: 1_800_000,
    activePolls: 0,
  });
});

test('C1 normalizeSchedulerConfig accepts legal bounds and rejects out-of-range values', () => {
  assert.deepEqual(normalizeSchedulerConfig({ maxParallelBuilders: 4, maxMechanicalRetries: 0, maxReworkRounds: 5, maxTransientRetries: 3, defaultLeaseTtlMs: 5, activePolls: 0 }), {
    maxParallelBuilders: 4,
    maxMechanicalRetries: 0,
    maxReworkRounds: 5,
    maxTransientRetries: 3,
    defaultLeaseTtlMs: 5,
    activePolls: 0,
  });
  for (const bad of [
    { maxParallelBuilders: 0 },
    { maxParallelBuilders: 5 },
    { maxParallelBuilders: 1.5 },
    { maxMechanicalRetries: -1 },
    { maxMechanicalRetries: 6 },
    { maxReworkRounds: -1 },
    { maxReworkRounds: 6 },
    { maxTransientRetries: -1 },
    { maxTransientRetries: 4 },
    { defaultLeaseTtlMs: 0 },
    { defaultLeaseTtlMs: 1.2 },
    { activePolls: 1 },
  ]) {
    requireCode(() => normalizeSchedulerConfig(bad as never), 'INVALID_CONFIG');
  }
});

test('C1 parseEnqueueManifest accepts a valid manifest and normalizes paths', () => {
  const parsed = parseEnqueueManifest({ ...manifest(), planPath: './docs/plans/p.md', intakeSnapshotPath: 'docs/snap.json' });
  assert.equal(parsed.planPath, 'docs/plans/p.md');
  assert.equal(parsed.intakeSnapshotPath, 'docs/snap.json');
  assert.deepEqual(parsed.taskIds, ['b1', 'a1']);
  assert.deepEqual(parsed.auditPairs, [{ auditorTaskId: 'a1', targetTaskIds: ['b1'] }]);
});

test('C1 parseEnqueueManifest rejects malformed hashes, paths, ids and pairs', () => {
  const bads: Array<Record<string, unknown>> = [
    { schemaVersion: 2 },
    { kind: 'wrong-kind' },
    { batchId: '' },
    { origin: 'someone-else' },
    { approvedPlanSha256: 'A'.repeat(64) },
    { approvedPlanSha256: 'a'.repeat(63) },
    { setupCommit: 'B'.repeat(40) },
    { setupCommit: 'b'.repeat(39) },
    { planPath: '/abs/plan.md' },
    { planPath: '../escape/plan.md' },
    { planPath: 'docs/*.md' },
    { taskIds: [] },
    { taskIds: ['b1', 'b1'] },
    { taskIds: ['b1', ''] },
    { auditPairs: [] },
    { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: [] }] },
    { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b1'] }] },
  ];
  for (const patch of bads) {
    requireCode(() => parseEnqueueManifest({ ...manifest(), ...patch }), 'INVALID_MANIFEST');
  }
});

test('C1 validateBatchGraphAndCoverage accepts a valid DAG and returns deterministic order', () => {
  const tasks = [builder('b2', ['src/b.ts'], ['b1']), builder('b1', ['src/a.ts']), auditor('a1', ['b2'], ['b1', 'b2'])];
  const pairs = [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2'] }];
  const first = validateBatchGraphAndCoverage(tasks, pairs);
  const second = validateBatchGraphAndCoverage(tasks, pairs);
  assert.equal(first.ok, true);
  assert.deepEqual(first.topologicalOrder, ['b1', 'b2', 'a1']);
  assert.deepEqual(second, first);
});

test('C1 validateBatchGraphAndCoverage rejects cycles, dangling edges, uncovered targets and writable auditors', () => {
  const cycle = [builder('b1', ['src/a.ts'], ['b2']), builder('b2', ['src/b.ts'], ['b1']), auditor('a1', ['b1', 'b2'])];
  requireCode(() => validateBatchGraphAndCoverage(cycle, [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2'] }]), 'DAG_CYCLE');
  requireCode(() => validateBatchGraphAndCoverage([builder('b1', ['src/a.ts'], ['missing']), auditor('a1', ['b1'])], [{ auditorTaskId: 'a1', targetTaskIds: ['b1'] }]), 'DANGLING_DEPENDENCY');
  requireCode(() => validateBatchGraphAndCoverage([builder('b1'), auditor('a1', [])], []), 'UNCOVERED_AUDIT_TARGET');
  const writableAuditor = { ...auditor('a1', ['b1']), readOnly: false };
  requireCode(() => validateBatchGraphAndCoverage([builder('b1'), writableAuditor], [{ auditorTaskId: 'a1', targetTaskIds: ['b1'] }]), 'NON_READONLY_AUDITOR');
  requireCode(() => validateBatchGraphAndCoverage([builder('b1'), auditor('a1', ['b1'], [])], [{ auditorTaskId: 'a1', targetTaskIds: ['b1'] }]), 'DANGLING_DEPENDENCY');
});

test('C1 createInitialSchedulerState returns an empty initialized state with activePolls fixed to zero', () => {
  const s = createInitialSchedulerState({ repoDir: '/repo', projectKey: 'pk', config: { maxParallelBuilders: 3 } });
  assert.equal(s.stateVersion, 0);
  assert.equal(s.activePolls, 0);
  assert.equal(s.batchStatus, 'initialized');
  assert.equal(s.batchId, null);
  assert.deepEqual(s.taskOrder, []);
  assert.deepEqual(s.tasks, {});
  assert.deepEqual(s.escalations, {});
  assert.deepEqual(s.appliedEventIds, {});
  assert.equal(s.config.maxParallelBuilders, 3);
});

test('C1 batch_enqueued validates the manifest, graph and coverage and records conflicts', () => {
  const conflicting = enqueueState([builder('b1', ['src/core/**']), builder('b2', ['src/core/a.ts']), auditor('a1', ['b1', 'b2'])], { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2'] }] });
  assert.equal(conflicting.batchStatus, 'active');
  assert.equal(conflicting.batchId, 'batch-1');
  assert.deepEqual(conflicting.taskOrder, ['b1', 'b2', 'a1']);
  assert.equal(conflicting.conflictEdges.length, 1);
  assert.equal(conflicting.conflictEdges[0]?.taskA, 'b1');
  assert.equal(conflicting.conflictEdges[0]?.taskB, 'b2');
  assert.equal(conflicting.tasks.b1?.status, 'admitted');
  assert.equal(conflicting.tasks.a1?.descriptor.readOnly, true);
  const bad = createInitialSchedulerState({ repoDir: '/repo', projectKey: 'pk' });
  requireCode(() => step(bad, 'batch_enqueued', { manifest: manifest({ approvedPlanSha256: 'bad' }), tasks: [builder('b1'), auditor('a1', ['b1'])] }), 'INVALID_MANIFEST');
  requireCode(() => step(bad, 'batch_enqueued', { manifest: manifest(), tasks: [builder('b1')] }), 'INVALID_MANIFEST');
});

test('C1 reducer runs the full happy path through mechanical pass, audit and lead adoption', () => {
  let s = driveBuilderPassed();
  assert.equal(s.tasks.b1?.status, 'builder_delivered');
  assert.equal(s.tasks.b1?.mechanicalCheckPassed, true);
  assert.equal(s.tasks.b1?.deliveryCommit, 'c'.repeat(40));
  assert.equal(selectNextClaimableTasks(s).map((d) => d.id).join(','), 'a1');
  s = step(s, 'task_claimed', { taskId: 'a1', claim: claimState('claim-a1') });
  s = step(s, 'dispatch_started', { taskId: 'a1' });
  assert.equal(s.tasks.a1?.status, 'running_auditor');
  s = step(s, 'audit_delivered', { taskId: 'a1', auditConclusion: 'ACCEPTED_WITH_LIMITATION' });
  assert.equal(s.tasks.a1?.status, 'audit_delivered');
  const packet = buildEscalationPacket({
    batchId: 'batch-1',
    taskId: 'a1',
    target: 'lead',
    trigger: 'lead_adoption_required',
    summary: 'accepted with limitation',
    evidenceRefs: ['receipt-a1'],
    suggestedActions: [{ code: 'adopt_and_close', description: 'lead adopts' }],
    createdAt: AT,
    seqHint: s.stateVersion + 1,
  });
  s = step(s, 'escalation_opened', { escalation: packet });
  assert.equal(s.tasks.a1?.status, 'awaiting_lead_adoption');
  assert.equal(s.tasks.a1?.openEscalationId, packet.escalationId);
  assert.equal(s.batchStatus, 'active');
  const packetB = buildEscalationPacket({
    batchId: 'batch-1',
    taskId: 'b1',
    target: 'lead',
    trigger: 'lead_adoption_required',
    summary: 'accepted builder target requires adoption',
    evidenceRefs: ['receipt-b1'],
    suggestedActions: [{ code: 'adopt_and_close', description: 'lead adopts' }],
    createdAt: AT,
    seqHint: s.stateVersion + 2,
  });
  s = step(s, 'escalation_opened', { escalation: packetB });
  assert.equal(s.tasks.b1?.status, 'awaiting_lead_adoption');
  s = step(s, 'task_completed', { taskId: 'b1' });
  s = step(s, 'task_completed', { taskId: 'a1' });
  assert.equal(s.tasks.b1?.status, 'completed');
  assert.equal(s.tasks.a1?.status, 'completed');
  assert.equal(s.batchStatus, 'completed');
});

test('C1 reducer rejects seq/stateVersion gaps and conflicting duplicate event ids, and is idempotent for identical duplicates', () => {
  const s = basicState();
  const gap = ev(s.stateVersion + 2, 'batch_paused_budget', {});
  requireCode(() => applySchedulerEvent(s, gap), 'EVENT_SEQ_MISMATCH');
  const badVersion = ev(s.stateVersion + 1, 'batch_paused_budget', {}, { stateVersion: s.stateVersion });
  requireCode(() => applySchedulerEvent(s, badVersion), 'EVENT_SEQ_MISMATCH');
  const first = ev(s.stateVersion + 1, 'batch_paused_budget', {});
  const next = applySchedulerEvent(s, first);
  assert.equal(next.stateVersion, s.stateVersion + 1);
  assert.equal(applySchedulerEvent(next, first), next);
  requireCode(() => applySchedulerEvent(next, { ...first, payload: { reason: 'different' } }), 'EVENT_CONFLICT');
  assert.equal(s.stateVersion, 1);
});

test('C1 reducer rejects illegal transitions such as audit_delivered directly to completed', () => {
  const s = driveAuditDelivered();
  assert.equal(s.tasks.a1?.status, 'audit_delivered');
  requireCode(() => step(s, 'task_completed', { taskId: 'a1' }), 'INVALID_TRANSITION');
  requireCode(() => step(s, 'mechanical_check_passed', { taskId: 'b1' }), 'INVALID_TRANSITION');
  requireCode(() => step(s, 'audit_delivered', { taskId: 'a1', auditConclusion: 'ACCEPTED_WITH_LIMITATION' }), 'INVALID_TRANSITION');
  requireCode(() => step(s, 'task_completed', { taskId: 'nope' }), 'UNKNOWN_TASK');
  requireCode(() => step(s, 'audit_delivered', { taskId: 'a1', auditConclusion: 'YES' }), 'INVALID_EVENT');
});

test('C1 reducer is immutable, deep-freeze safe and leaves its input byte-identical', () => {
  const s = driveBuilderDelivered();
  const before = JSON.stringify(s);
  const event = ev(s.stateVersion + 1, 'mechanical_check_passed', { taskId: 'b1' });
  Object.freeze(s);
  Object.freeze(s.tasks);
  Object.freeze(s.tasks.b1);
  Object.freeze(event);
  Object.freeze(event.payload);
  const next = applySchedulerEvent(s, event);
  assert.equal(JSON.stringify(s), before);
  assert.notEqual(next, s);
  assert.notEqual(next.tasks, s.tasks);
  assert.equal(next.tasks.b1?.mechanicalCheckPassed, true);
  assert.equal(s.tasks.b1?.mechanicalCheckPassed, false);
});

test('C1 replaySchedulerEvents reproduces identical bytes and matches sequential apply', () => {
  const events: SchedulerEvent[] = [
    ev(1, 'scheduler_initialized', { repoDir: '/repo', projectKey: 'project-key', config: { maxParallelBuilders: 1 } }),
    ev(2, 'batch_enqueued', { manifest: manifest(), tasks: [builder('b1', ['src/a.ts']), auditor('a1', ['b1'])] }),
    ev(3, 'task_claimed', { taskId: 'b1', claim: claimState() }),
    ev(4, 'dispatch_started', { taskId: 'b1' }),
    ev(5, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40), deliveryTree: 'd'.repeat(40) }),
    ev(6, 'mechanical_check_passed', { taskId: 'b1' }),
  ];
  const a = replaySchedulerEvents(events);
  const b = replaySchedulerEvents(events);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  let direct = createInitialSchedulerState({ repoDir: '/repo', projectKey: 'project-key', config: { maxParallelBuilders: 1 } });
  for (const event of events) direct = applySchedulerEvent(direct, event);
  assert.equal(JSON.stringify(a), JSON.stringify(direct));
  assert.equal(a.stateVersion, 6);
  requireCode(() => replaySchedulerEvents([events[0]!, events[2]!]), 'EVENT_SEQ_MISMATCH');
});

test('C1 mechanical_check_failed returns to the original builder and escalates after the retry cap', () => {
  let s = driveBuilderDelivered();
  assert.equal(s.tasks.b1?.mechanicalRetryCount, 0);
  s = step(s, 'mechanical_check_failed', { taskId: 'b1', findings: [{ code: 'T1', message: 'test failed' }] });
  assert.equal(s.tasks.b1?.status, 'rework_pending');
  assert.equal(s.tasks.b1?.mechanicalRetryCount, 1);
  assert.equal(s.tasks.b1?.lastErrorCode, 'T1');
  assert.equal(s.tasks.b1?.mechanicalCheckPassed, false);
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['b1']);
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('rework-1') });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  s = step(s, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40), deliveryTree: 'd'.repeat(40) });
  s = step(s, 'mechanical_check_failed', { taskId: 'b1' });
  assert.equal(s.tasks.b1?.status, 'rework_pending');
  assert.equal(s.tasks.b1?.mechanicalRetryCount, 2);
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('rework-2') });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  s = step(s, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'e'.repeat(40), deliveryTree: 'f'.repeat(40) });
  s = step(s, 'mechanical_check_failed', { taskId: 'b1' });
  assert.equal(s.tasks.b1?.mechanicalRetryCount, 3);
  assert.equal(s.tasks.b1?.status, 'escalated_lead');
});

test('C1 auth, redline, resume, transient, claim revoke and quarantine events keep pure state invariants', () => {
  let s = basicState();
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState() });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  let r = step(s, 'resume_scheduled', { taskId: 'b1', sessionId: 'session-9' });
  assert.equal(r.tasks.b1?.status, 'resume_pending');
  assert.equal(r.tasks.b1?.resumeSessionId, 'session-9');
  assert.equal(r.tasks.b1?.continuationCount, 1);
  r = step(r, 'claim_revoked', { taskId: 'b1' });
  assert.equal(r.tasks.b1?.status, 'resume_pending');
  assert.equal(r.tasks.b1?.activeClaim, null);
  r = step(r, 'task_claimed', { taskId: 'b1', claim: claimState('resume-claim') });
  r = step(r, 'dispatch_started', { taskId: 'b1' });
  r = step(r, 'transient_failure_requeued', { taskId: 'b1' });
  assert.equal(r.tasks.b1?.status, 'admitted');
  assert.equal(r.tasks.b1?.transientRetryCount, 1);
  r = step(r, 'task_claimed', { taskId: 'b1', claim: claimState('auth-claim') });
  r = step(r, 'dispatch_started', { taskId: 'b1' });
  r = step(r, 'auth_failed', { taskId: 'b1', message: 'bad key' });
  assert.equal(r.tasks.b1?.status, 'escalated_user');
  assert.equal(r.tasks.b1?.lastErrorCode, 'AUTH_FAILED');
  assert.deepEqual(r.tasks.b1?.exhaustedModels, []);
  const quarantined = step(r, 'late_artifact_quarantined', { taskId: 'b1', dispatchId: 'd-late' });
  assert.deepEqual(quarantined.tasks.b1?.quarantinedDispatches, ['d-late']);
  const again = step(quarantined, 'late_artifact_quarantined', { taskId: 'b1', dispatchId: 'd-late' });
  assert.deepEqual(again.tasks.b1?.quarantinedDispatches, ['d-late']);
  const red = step(s, 'redline_violation', { taskId: 'b1', code: 'W1', message: 'wrote forbidden path' });
  assert.equal(red.tasks.b1?.status, 'escalated_lead');
  assert.equal(red.tasks.b1?.lastErrorCode, 'W1');
});

test('C1 quota_exhausted records exhausted models and switches only when a next model is provided', () => {
  let s = basicState();
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState() });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  const switched = step(s, 'quota_exhausted', { taskId: 'b1', model: 'model-a', switchModelTo: 'model-b' });
  assert.equal(switched.tasks.b1?.status, 'admitted');
  assert.deepEqual(switched.tasks.b1?.exhaustedModels, ['model-a']);
  const exhausted = step(s, 'quota_exhausted', { taskId: 'b1', exhaustedModel: 'model-a' });
  assert.equal(exhausted.tasks.b1?.status, 'escalated_user');
  assert.deepEqual(exhausted.tasks.b1?.exhaustedModels, ['model-a']);
});

test('C1 escalation resolution validates open escalations, clears exhausted models, and rejects unknown ids', () => {
  let s = basicState();
  const budgetPacket = buildEscalationPacket({
    batchId: 'batch-1',
    taskId: 'b1',
    target: 'user',
    trigger: 'budget_denied_or_exhausted',
    summary: 'budget exhausted',
    evidenceRefs: [],
    suggestedActions: [{ code: 'topup_budget_and_resume', description: 'top up' }],
    createdAt: AT,
    seqHint: s.stateVersion + 1,
  });
  s = step(s, 'escalation_opened', { escalation: budgetPacket });
  assert.equal(s.batchStatus, 'paused_budget');
  assert.equal(s.tasks.b1?.status, 'escalated_user');
  const before = validateEscalationResolution(s, budgetPacket.escalationId, {
    code: 'topup_budget_and_resume',
    note: 'topped up',
    resolvedBy: 'user',
    resolvedAt: AT,
  });
  assert.equal(before.nextTaskStatus, 'admitted');
  assert.equal(before.nextBatchStatus, 'active');
  assert.equal(before.clearExhaustedModels, true);
  s = step(s, 'escalation_resolved', {
    escalationId: budgetPacket.escalationId,
    resolution: { code: 'topup_budget_and_resume', note: 'topped up', resolvedBy: 'user', resolvedAt: AT },
  });
  assert.equal(s.tasks.b1?.status, 'admitted');
  assert.equal(s.batchStatus, 'active');
  assert.equal(s.escalations[budgetPacket.escalationId]?.status, 'resolved');
  assert.equal(s.tasks.b1?.openEscalationId, null);
  requireCode(() => validateEscalationResolution(s, 'missing-esc', { code: 'manual_override', note: 'n', resolvedBy: 'lead', resolvedAt: AT }), 'UNKNOWN_ESCALATION');
  requireCode(() => validateEscalationResolution(s, budgetPacket.escalationId, { code: 'manual_override', note: 'n', resolvedBy: 'lead', resolvedAt: AT }), 'INVALID_TRANSITION');
  requireCode(() => step(s, 'escalation_resolved', { escalationId: 'missing-esc', resolution: { code: 'manual_override', note: 'n', resolvedBy: 'lead', resolvedAt: AT } }), 'UNKNOWN_ESCALATION');
});

test('C1 escalation resolutions map every action to a deterministic task and batch outcome', () => {
  const make = (): { state: SchedulerState; id: string } => {
    let s = basicState();
    const packet = buildEscalationPacket({
      batchId: 'batch-1',
      taskId: 'b1',
      target: 'planner',
      trigger: 'audit_changes_requested_needs_rework_package',
      summary: 'rework',
      evidenceRefs: [],
      suggestedActions: [{ code: 'supply_rework_package', description: 'supply' }],
      createdAt: AT,
      seqHint: s.stateVersion + 1,
    });
    s = step(s, 'escalation_opened', { escalation: packet });
    return { state: s, id: packet.escalationId };
  };
  const cases: Array<[string, string, boolean]> = [
    ['update_approval_and_plan', 'admitted', false],
    ['fix_auth_and_resume', 'admitted', false],
    ['topup_budget_and_resume', 'admitted', true],
    ['supply_rework_package', 'rework_pending', false],
    ['manual_override', 'admitted', true],
  ];
  for (const [code, status, clear] of cases) {
    const { state, id } = make();
    const result = validateEscalationResolution(state, id, { code: code as never, note: 'n', resolvedBy: 'lead', resolvedAt: AT });
    assert.equal(result.nextTaskStatus, status);
    assert.equal(result.nextBatchStatus, 'active');
    assert.equal(result.clearExhaustedModels, clear);
  }
  const { state, id } = make();
  const cancelled = validateEscalationResolution(state, id, { code: 'cancel_task', note: 'n', resolvedBy: 'lead', resolvedAt: AT });
  assert.equal(cancelled.nextTaskStatus, 'cancelled');
  const adopted = validateEscalationResolution(state, id, { code: 'adopt_and_close', note: 'n', resolvedBy: 'lead', resolvedAt: AT });
  assert.equal(adopted.nextTaskStatus, 'completed');
});

test('C1 task_cancelled and batch_cancelled close tasks without touching completed work', () => {
  let s = basicState();
  s = step(s, 'task_cancelled', { taskId: 'b1', reason: 'no longer needed' });
  assert.equal(s.tasks.b1?.status, 'cancelled');
  assert.equal(s.batchStatus, 'active');
  const cancelled = step(s, 'batch_cancelled', { reason: 'batch cancelled' });
  assert.equal(cancelled.batchStatus, 'cancelled');
  assert.equal(cancelled.tasks.a1?.status, 'cancelled');
  requireCode(() => step(cancelled, 'batch_cancelled', {}), 'INVALID_TRANSITION');
});

// ---------------------------------------------------------------------------
// C2: write-set overlap and claimable selection
// ---------------------------------------------------------------------------

test('C2 exact and exact overlap only when paths are equal', () => {
  assert.equal(pathsMayOverlap('src/a.ts', 'src/a.ts').overlaps, true);
  assert.equal(pathsMayOverlap('src/a.ts', 'src/b.ts').overlaps, false);
  assert.equal(pathsMayOverlap('./src/a.ts', 'src/a.ts').overlaps, true);
});

test('C2 exact paths intersect recursive, children and suffix declarations via the shared matcher', () => {
  const cases: Array<[string, string, boolean]> = [
    ['src/a.ts', 'src/**', true],
    ['src/a.ts', 'src/*', true],
    ['src/a.ts', 'src/a*', true],
    ['src/a.ts', 'src/b*', false],
    ['src/core/a.ts', 'src/*', false],
    ['src/core/a.ts', 'src/core/**', true],
    ['src/core/a.ts', 'src/core/*', true],
    ['src/core/a.ts', 'src/cor*', false],
  ];
  for (const [a, b, expected] of cases) {
    assert.equal(pathsMayOverlap(a, b).overlaps, expected, `${a} x ${b}`);
    assert.equal(pathsMayOverlap(b, a).overlaps, expected, `${b} x ${a}`);
  }
});

test('C2 recursive declarations overlap exactly when one base is an ancestor of the other', () => {
  assert.equal(pathsMayOverlap('src/**', 'src/**').overlaps, true);
  assert.equal(pathsMayOverlap('src/**', 'src/core/**').overlaps, true);
  assert.equal(pathsMayOverlap('src/core/**', 'src/**').overlaps, true);
  assert.equal(pathsMayOverlap('src/core/**', 'src/cli/**').overlaps, false);
  assert.equal(pathsMayOverlap('srcx/**', 'src/**').overlaps, false);
  assert.equal(pathsMayOverlap('src/**', 'src/core/*').overlaps, true);
  assert.equal(pathsMayOverlap('src/core/*', 'src/core/deep/**').overlaps, true);
  assert.equal(pathsMayOverlap('src/core/*', 'src/core/deep/x/**').overlaps, false);
});

test('C2 children, suffix and cross-form overlap combinations are exact', () => {
  const cases: Array<[string, string, boolean]> = [
    ['src/*', 'src/*', true],
    ['src/*', 'src/core/*', false],
    ['src/*', 'src/config*', true],
    ['src/*', 'src/a/b*', false],
    ['src/core/*', 'src/core/config*', true],
    ['src/core/*', 'src/config*', false],
    ['src/a*', 'src/ab*', true],
    ['src/ab*', 'src/a*', true],
    ['src/a*', 'src/b*', false],
    ['src/a*', 'lib/a*', false],
    ['src/**', 'src/config*', true],
    ['src/**', 'lib/config*', false],
    ['src/config*', 'src/config/deep/**', false],
    ['src/config*', 'src/config/**', true],
    ['src/core/**', 'src/co*', true],
    ['src/**', 'src/core/*', true],
  ];
  for (const [a, b, expected] of cases) {
    assert.equal(pathsMayOverlap(a, b).overlaps, expected, `${a} x ${b}`);
    assert.equal(pathsMayOverlap(b, a).overlaps, expected, `${b} x ${a}`);
  }
});

test('C2 pathsMayOverlap is symmetric for every supported pair and reasons are non-empty', () => {
  const rules = ['src/a.ts', 'lib/x.md', 'src/**', 'src/core/**', 'src/*', 'src/core/*', 'src/a*', 'src/ab*', 'src/config*'];
  for (const a of rules) {
    for (const b of rules) {
      const first = pathsMayOverlap(a, b);
      const second = pathsMayOverlap(b, a);
      assert.equal(first.overlaps, second.overlaps, `${a} x ${b}`);
      assert.ok(first.reason.length > 0);
      if (first.overlaps) assert.ok(first.reason.includes('witness'));
    }
  }
});

test('C2 unsupported declarations throw UNSUPPORTED_PATH_DECLARATION naming the rule', () => {
  for (const bad of ['tool*.ts', 'src/*.ts', 'sql/*_validation.sql', '**', 'src/a?b.ts']) {
    assert.throws(() => pathsMayOverlap(bad, 'src/a.ts'), (error: unknown) => {
      assert.ok(error instanceof SchedulerCoreError);
      assert.equal(error.code, 'UNSUPPORTED_PATH_DECLARATION');
      assert.ok(error.message.includes(bad));
      return true;
    });
  }
  requireCode(() => detectWriteSetConflicts([builder('b1', ['src/*.ts'])]), 'UNSUPPORTED_PATH_DECLARATION');
});

test('C2 detectWriteSetConflicts returns deterministic lexicographic edges and ignores auditors', () => {
  const tasks = [
    builder('zeta', ['src/core/**']),
    builder('alpha', ['src/core/a.ts']),
    builder('beta', ['lib/b.ts']),
    auditor('audit', ['zeta', 'alpha', 'beta']),
    builder('shared1', ['src/cli.ts']),
    builder('shared2', ['src/cli.ts']),
  ];
  const edges = detectWriteSetConflicts(tasks);
  assert.deepEqual(edges.map((edge) => `${edge.taskA}~${edge.taskB}`), ['alpha~zeta', 'shared1~shared2']);
  assert.equal(edges[0]?.overlappingRules[0]?.pathA, 'src/core/a.ts');
  assert.equal(edges[0]?.overlappingRules[0]?.pathB, 'src/core/**');
  assert.deepEqual(detectWriteSetConflicts(tasks), edges);
  assert.deepEqual(detectWriteSetConflicts([builder('b1', ['src/a.ts']), builder('b2', ['src/b.ts'])]), []);
});

test('C2 selectNextClaimableTasks honours maxParallelBuilders and taskOrder', () => {
  const tasks = [builder('b1', ['src/a.ts']), builder('b2', ['src/b.ts']), builder('b3', ['src/c.ts']), auditor('a1', ['b1', 'b2', 'b3'])];
  let s = enqueueState(tasks, { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2', 'b3'] }] });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['b1', 'b2']);
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('c1') });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['b2']);
  const four = enqueueState(tasks, { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2', 'b3'] }] }, { maxParallelBuilders: 4 });
  assert.deepEqual(selectNextClaimableTasks(four).map((d) => d.id), ['b1', 'b2', 'b3']);
  const paused = step(four, 'batch_paused_budget', {});
  assert.deepEqual(selectNextClaimableTasks(paused), []);
});

test('C2 selectNextClaimableTasks excludes write-set conflicts with running and same-round tasks', () => {
  const tasks = [builder('b1', ['src/core/**']), builder('b2', ['src/core/a.ts']), builder('b3', ['src/other.ts']), builder('b4', ['src/other.ts']), auditor('a1', ['b1', 'b2', 'b3', 'b4'])];
  let s = enqueueState(tasks, { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2', 'b3', 'b4'] }] });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['b1', 'b3']);
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('c1') });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['b3']);
  requireCode(() => step(s, 'task_claimed', { taskId: 'b2', claim: claimState('c2') }), 'WRITE_SET_CONFLICT');
  const claimedB3 = step(s, 'task_claimed', { taskId: 'b3', claim: claimState('c3') });
  assert.deepEqual(selectNextClaimableTasks(claimedB3).map((d) => d.id), []);
});

test('C2 selectNextClaimableTasks enforces auditor readiness on all targets and mechanical preflight', () => {
  const tasks = [builder('b1', ['src/a.ts']), builder('b2', ['src/b.ts']), auditor('a1', ['b1', 'b2'])];
  let s = enqueueState(tasks, { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2'] }] });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['b1', 'b2']);
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('c1') });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  s = step(s, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40), deliveryTree: 'd'.repeat(40) });
  s = step(s, 'mechanical_check_passed', { taskId: 'b1' });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['b2']);
  s = step(s, 'task_claimed', { taskId: 'b2', claim: claimState('c2') });
  s = step(s, 'dispatch_started', { taskId: 'b2' });
  s = step(s, 'builder_delivered', { taskId: 'b2', deliveryCommit: 'e'.repeat(40), deliveryTree: 'f'.repeat(40) });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), []);
  requireCode(() => step(s, 'task_claimed', { taskId: 'a1', claim: claimState('ca1') }), 'INVALID_TRANSITION');
  s = step(s, 'mechanical_check_passed', { taskId: 'b2' });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['a1']);
  s = step(s, 'task_claimed', { taskId: 'a1', claim: claimState('ca1') });
  assert.deepEqual(selectNextClaimableTasks(s), []);
});

test('C2 builder waits for a completed dependency while the auditor waits for all targets', () => {
  const tasks = [builder('b1', ['src/a.ts']), builder('b2', ['src/b.ts'], ['b1']), auditor('a1', ['b1', 'b2'])];
  let s = enqueueState(tasks, { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2'] }] });
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('c1') });
  s = step(s, 'dispatch_started', { taskId: 'b1' });
  s = step(s, 'builder_delivered', { taskId: 'b1', deliveryCommit: 'c'.repeat(40), deliveryTree: 'd'.repeat(40) });
  s = step(s, 'mechanical_check_passed', { taskId: 'b1' });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), []);
  const adoption = buildEscalationPacket({ batchId: 'batch-1', taskId: 'b1', target: 'lead', trigger: 'lead_adoption_required', summary: 'adoption required', evidenceRefs: [], suggestedActions: [{ code: 'adopt_and_close', description: 'adopt' }], createdAt: AT, seqHint: s.stateVersion + 1 });
  s = step(s, 'escalation_opened', { escalation: adoption });
  s = step(s, 'task_completed', { taskId: 'b1' });
  assert.equal(s.tasks.b1?.status, 'completed');
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), ['b2']);
  s = step(s, 'task_claimed', { taskId: 'b2', claim: claimState('c2') });
  s = step(s, 'dispatch_started', { taskId: 'b2' });
  s = step(s, 'builder_delivered', { taskId: 'b2', deliveryCommit: 'e'.repeat(40), deliveryTree: 'f'.repeat(40) });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), []);
  s = step(s, 'mechanical_check_passed', { taskId: 'b2' });
  assert.deepEqual(selectNextClaimableTasks(s).map((d) => d.id), []);
});

test('C2 task_claimed rejects over-cap claims and inactive batches', () => {
  const tasks = [builder('b1', ['src/a.ts']), builder('b2', ['src/b.ts']), builder('b3', ['src/c.ts']), auditor('a1', ['b1', 'b2', 'b3'])];
  let s = enqueueState(tasks, { auditPairs: [{ auditorTaskId: 'a1', targetTaskIds: ['b1', 'b2', 'b3'] }] }, { maxParallelBuilders: 1 });
  s = step(s, 'task_claimed', { taskId: 'b1', claim: claimState('c1') });
  requireCode(() => step(s, 'task_claimed', { taskId: 'b2', claim: claimState('c2') }), 'INVALID_TRANSITION');
  const paused = step(s, 'batch_paused_budget', {});
  requireCode(() => step(paused, 'task_claimed', { taskId: 'b2', claim: claimState('c3') }), 'INVALID_TRANSITION');
});

// ---------------------------------------------------------------------------
// C3: feedback classification, routing and escalation validation
// ---------------------------------------------------------------------------

test('C3 classifyDispatchFeedback covers redline, budget and scope priority ahead of failure text', () => {
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { redlineViolation: { code: 'R', message: 'boundary' }, budgetDenied: { code: 'B', message: 'no budget' }, scopeAmbiguousReason: 'unclear' })).kind, 'write_boundary_or_redline_violation');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { budgetDenied: { code: 'B', message: 'no budget' }, scopeAmbiguousReason: 'unclear', stderrSnippet: 'http 429 rate limit' })).kind, 'budget_denied_or_exhausted');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { scopeAmbiguousReason: 'unclear', stderrSnippet: 'authentication failed' })).kind, 'scope_ambiguous_or_change_required');
});

test('C3 classifyDispatchFeedback reuses models.classifyFailure for auth over quota and quota', () => {
  const authText = 'Error: authentication failed, please login';
  const retry = { maxAttempts: 1, quotaPatterns: DEFAULT_QUOTA_PATTERNS, authPatterns: DEFAULT_AUTH_PATTERNS };
  assert.equal(classifyFailure(authText, retry), 'auth');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 1, stderrSnippet: authText })).kind, 'auth_failed');
  const quotaText = 'HTTP 429 rate limit exceeded';
  assert.equal(classifyFailure(quotaText, retry), 'quota');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 1, stdoutSnippet: quotaText })).kind, 'quota_exhausted');
  const both = `${authText} ${quotaText}`;
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 1, stderrSnippet: both })).kind, 'auth_failed');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 1, stderrSnippet: 'custom-auth-marker', authPatterns: ['custom-auth-marker'] })).kind, 'auth_failed');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 1, stderrSnippet: 'authentication failed', authPatterns: ['custom-only'] })).kind, 'timeout_or_transient_network');
});

test('C3 classifyDispatchFeedback uses run-continue decide for truncation and reproduces its decision', () => {
  const state = continueState();
  const obs = continueObservation();
  const expected = decide(state, obs);
  assert.equal(expected.action, 'continue_same_session');
  const result = classifyDispatchFeedback(feedback(basicState(), { exitCode: 0, runContinueState: state, runContinueObservation: obs }));
  assert.equal(result.kind, 'output_truncated');
  assert.deepEqual(result.continueDecision, expected);
  const stopObs = continueObservation({ completion: 'missing' });
  const stopDecision = decide(state, stopObs);
  assert.equal(stopDecision.action, 'stop');
  const stopped = classifyDispatchFeedback(feedback(basicState(), { exitCode: 0, runContinueState: state, runContinueObservation: stopObs }));
  assert.equal(stopped.kind, 'output_truncated');
  assert.equal(stopped.continueDecision?.action, 'stop');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 0, deliveryCommit: 'c'.repeat(40), mechanicalCheck: { ok: true, findings: [] }, runContinueState: state, runContinueObservation: continueObservation({ output: 'complete', completion: 'complete' }) })).kind, 'builder_delivered_ok');
});

test('C3 classifyDispatchFeedback maps timeout, auditor conclusions, mechanical failures and delivered ok', () => {
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: null, timedOut: true })).kind, 'timeout_or_transient_network');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 1, networkError: true })).kind, 'timeout_or_transient_network');
  const auditInput = (auditConclusion: DispatchFeedbackInput['auditConclusion']): DispatchFeedbackInput => feedback(basicState(), { taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion });
  assert.equal(classifyDispatchFeedback(auditInput('ACCEPTED_WITH_LIMITATION')).kind, 'audit_accepted');
  assert.equal(classifyDispatchFeedback(auditInput('CHANGES_REQUESTED')).kind, 'audit_changes_requested_in_scope');
  assert.equal(classifyDispatchFeedback(auditInput('BLOCKED')).kind, 'audit_blocked');
  assert.equal(classifyDispatchFeedback(auditInput(null)).kind, 'audit_blocked');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { mechanicalCheck: { ok: false, findings: [{ code: 'M', message: 'lint' }] }, exitCode: 1 })).kind, 'mechanical_check_failed');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 0, deliveryCommit: 'c'.repeat(40), mechanicalCheck: { ok: true, findings: [] } })).kind, 'builder_delivered_ok');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 0, deliveryCommit: 'c'.repeat(40), mechanicalCheck: { ok: true, findings: [] }, taskId: 'a1', role: 'auditor', auditConclusion: 'BLOCKED' })).kind, 'audit_blocked');
  assert.equal(classifyDispatchFeedback(feedback(basicState(), { exitCode: 7 })).kind, 'timeout_or_transient_network');
});

test('C3 route redline and budget violation enforce lead isolation and user budget pause', () => {
  const state = basicState();
  const red = routeSchedulerFeedback(state, feedback(state, { exitCode: 1, redlineViolation: { code: 'RED', message: 'forbidden path edited' } }));
  assert.equal(red.routeTarget, 'lead');
  assert.equal(red.nextTaskStatus, 'escalated_lead');
  assert.equal(red.isolateWorktree, true);
  assert.equal(red.pauseBatch, false);
  assert.equal(red.escalation?.target, 'lead');
  assert.equal(red.escalation?.trigger, 'write_boundary_or_redline_violation');
  assert.equal(red.switchModelTo, null);
  const budget = routeSchedulerFeedback(state, feedback(state, { exitCode: 1, budgetDenied: { code: 'BUDGET', message: 'no budget' } }));
  assert.equal(budget.routeTarget, 'user');
  assert.equal(budget.nextTaskStatus, 'escalated_user');
  assert.equal(budget.nextBatchStatus, 'paused_budget');
  assert.equal(budget.pauseBatch, true);
  assert.equal(budget.escalation?.target, 'user');
  assert.equal(budget.escalation?.trigger, 'budget_denied_or_exhausted');
  assert.equal(state.batchStatus, 'active');
});

test('C3 route scope, auth and quota switch or escalate without ever switching models on auth', () => {
  const state = basicState();
  const scope = routeSchedulerFeedback(state, feedback(state, { exitCode: 1, scopeAmbiguousReason: 'needs new approval' }));
  assert.equal(scope.routeTarget, 'planner');
  assert.equal(scope.nextTaskStatus, 'escalated_planner');
  assert.equal(scope.escalation?.target, 'planner');
  assert.equal(scope.escalation?.trigger, 'scope_ambiguous_or_change_required');
  assert.equal(scope.isolateWorktree, false);
  const auth = routeSchedulerFeedback(state, feedback(state, { exitCode: 1, stderrSnippet: 'authentication failed', availableFallbackModels: ['m2', 'm3'] }));
  assert.equal(auth.feedbackKind, 'auth_failed');
  assert.equal(auth.routeTarget, 'user');
  assert.equal(auth.nextTaskStatus, 'escalated_user');
  assert.equal(auth.switchModelTo, null);
  assert.equal(auth.escalation?.target, 'user');
  assert.equal(auth.escalation?.trigger, 'auth_required');
  const next = routeSchedulerFeedback(state, feedback(state, { exitCode: 1, stderrSnippet: 'HTTP 429 rate limit', availableFallbackModels: ['m2', 'm3'] }));
  assert.equal(next.feedbackKind, 'quota_exhausted');
  assert.equal(next.routeTarget, 'model_router');
  assert.equal(next.switchModelTo, 'm2');
  assert.equal(next.nextTaskStatus, 'admitted');
  assert.equal(next.escalation, null);
  assert.equal(next.pauseBatch, false);
});

test('C3 route quota skips exhausted models and escalates only when the pool is empty', () => {
  let s = runningState();
  s = step(s, 'quota_exhausted', { taskId: 'b1', model: 'm1', switchModelTo: 'm2' });
  assert.deepEqual(s.tasks.b1?.exhaustedModels, ['m1']);
  const next = routeSchedulerFeedback(s, feedback(s, { exitCode: 1, stderrSnippet: 'HTTP 429 rate limit', availableFallbackModels: ['m1', 'm3', 'm4'] }));
  assert.equal(next.switchModelTo, 'm3');
  assert.equal(next.escalation, null);
  const exhausted = routeSchedulerFeedback(s, feedback(s, { exitCode: 1, stderrSnippet: 'HTTP 429 rate limit', availableFallbackModels: ['m1'] }));
  assert.equal(exhausted.feedbackKind, 'quota_exhausted');
  assert.equal(exhausted.routeTarget, 'user');
  assert.equal(exhausted.nextTaskStatus, 'escalated_user');
  assert.equal(exhausted.switchModelTo, null);
  assert.equal(exhausted.escalation?.target, 'user');
  assert.equal(exhausted.escalation?.trigger, 'quota_pool_exhausted');
});

test('C3 route output_truncated resumes only on continue_same_session and otherwise escalates lead', () => {
  const state = basicState();
  const continuation = classifyDispatchFeedback(feedback(state, { exitCode: 0, runContinueState: continueState(), runContinueObservation: continueObservation() }));
  assert.equal(continuation.kind, 'output_truncated');
  const resumed = routeSchedulerFeedback(state, feedback(state, { exitCode: 0, runContinueState: continueState(), runContinueObservation: continueObservation() }));
  assert.equal(resumed.routeTarget, 'same_executor_resume');
  assert.equal(resumed.nextTaskStatus, 'resume_pending');
  assert.equal(resumed.resumeSessionId, 'session-1');
  assert.equal(resumed.escalation, null);
  assert.equal(resumed.switchModelTo, null);
  const stoppedDecision = decide(continueState(), continueObservation({ completion: 'missing' }));
  assert.equal(stoppedDecision.action, 'stop');
  const stopped = routeSchedulerFeedback(state, feedback(state, { exitCode: 0, runContinueState: continueState(), runContinueObservation: continueObservation({ completion: 'missing' }) }));
  assert.equal(stopped.nextTaskStatus, 'escalated_lead');
  assert.equal(stopped.routeTarget, 'lead');
  assert.equal(stopped.resumeSessionId, null);
  assert.equal(stopped.escalation?.target, 'lead');
  assert.equal(stopped.escalation?.trigger, 'unrecoverable_crash_or_dirty_state');
});

test('C3 route transient retries respect maxTransientRetries and escalate when exhausted', () => {
  const state = basicState();
  const retry = routeSchedulerFeedback(state, feedback(state, { exitCode: null, timedOut: true }));
  assert.equal(retry.feedbackKind, 'timeout_or_transient_network');
  assert.equal(retry.routeTarget, 'builder');
  assert.equal(retry.nextTaskStatus, 'admitted');
  assert.equal(retry.resumeSessionId, null);
  assert.equal(retry.escalation, null);
  const afterOne = step(runningState(), 'transient_failure_requeued', { taskId: 'b1' });
  assert.equal(afterOne.tasks.b1?.transientRetryCount, 1);
  const exhausted = routeSchedulerFeedback(afterOne, feedback(afterOne, { exitCode: null, timedOut: true }));
  assert.equal(exhausted.routeTarget, 'lead');
  assert.equal(exhausted.nextTaskStatus, 'escalated_lead');
  assert.equal(exhausted.escalation?.target, 'lead');
  const zero = routeSchedulerFeedback(basicState({ maxTransientRetries: 0 }), feedback(state, { exitCode: null, timedOut: true }));
  assert.equal(zero.nextTaskStatus, 'escalated_lead');
});

test('C3 route audit_accepted only reaches awaiting_lead_adoption with a lead adoption escalation', () => {
  let s = driveAuditDelivered();
  const decision = routeSchedulerFeedback(s, feedback(s, { taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: 'ACCEPTED_WITH_LIMITATION', evidenceRefs: ['receipt-a1'] }));
  assert.equal(decision.feedbackKind, 'audit_accepted');
  assert.equal(decision.routeTarget, 'lead');
  assert.equal(decision.nextTaskStatus, 'awaiting_lead_adoption');
  assert.equal(decision.nextBatchStatus, 'awaiting_lead_adoption');
  assert.notEqual(decision.nextTaskStatus, 'completed');
  assert.equal(decision.escalation?.target, 'lead');
  assert.equal(decision.escalation?.trigger, 'lead_adoption_required');
  assert.ok(decision.escalation?.suggestedActions.some((action) => action.code === 'adopt_and_close'));
  assert.equal(decision.pauseBatch, false);
  assert.equal(s.tasks.a1?.status, 'audit_delivered');
});

function auditChangesRequestedFeedback(state: SchedulerState): DispatchFeedbackInput {
  return feedback(state, {
    taskId: 'a1',
    role: 'auditor',
    exitCode: 0,
    auditConclusion: 'CHANGES_REQUESTED',
    auditFindings: [{ severity: 'major', message: 'fix tests' }],
  });
}

function openPlannerReworkEscalation(state: SchedulerState): { state: SchedulerState; escalationId: string } {
  const decision = routeSchedulerFeedback(state, auditChangesRequestedFeedback(state));
  assert.equal(decision.routeTarget, 'planner');
  assert.equal(decision.escalation?.trigger, 'audit_changes_requested_needs_rework_package');
  assert.ok(decision.escalation !== null);
  return {
    state: step(state, 'escalation_opened', { escalation: decision.escalation }),
    escalationId: decision.escalation.escalationId,
  };
}

test('C2/F-01 real audit CHANGES_REQUESTED event flow increments reworkRound and reaches the cap without state forgery', () => {
  let s = driveAuditDelivered();
  assert.equal(s.tasks.a1?.reworkRound, 0);
  const planner = routeSchedulerFeedback(s, auditChangesRequestedFeedback(s));
  assert.equal(planner.feedbackKind, 'audit_changes_requested_in_scope');
  assert.equal(planner.routeTarget, 'planner');
  assert.equal(planner.nextTaskStatus, 'escalated_planner');
  assert.equal(planner.escalation?.target, 'planner');
  assert.equal(planner.escalation?.trigger, 'audit_changes_requested_needs_rework_package');
  assert.ok(planner.escalation?.suggestedActions.some((action) => action.code === 'supply_rework_package'));
  assert.ok(planner.escalation !== null);

  const resolveSupply = (state: SchedulerState, escalationId: string, reworkBatchId: string): SchedulerState =>
    step(state, 'escalation_resolved', {
      escalationId,
      resolution: {
        code: 'supply_rework_package',
        note: 'planner supplied a rework package ' + reworkBatchId,
        resolvedBy: 'planner',
        resolvedAt: AT,
        reworkBatchId,
      },
    });
  const startNextAudit = (state: SchedulerState): SchedulerState => {
    let next = step(state, 'task_claimed', { taskId: 'a1', claim: claimState('claim-a1-round-' + String(state.stateVersion)) });
    next = step(next, 'dispatch_started', { taskId: 'a1' });
    return step(next, 'audit_delivered', { taskId: 'a1', auditConclusion: 'CHANGES_REQUESTED' });
  };

  s = step(s, 'escalation_opened', { escalation: planner.escalation });
  assert.equal(s.tasks.a1?.status, 'escalated_planner');
  assert.equal(s.tasks.a1?.reworkRound, 0);
  s = resolveSupply(s, planner.escalation.escalationId, 'rework-batch-1');
  assert.equal(s.tasks.a1?.status, 'rework_pending');
  assert.equal(s.tasks.a1?.reworkRound, 1);

  s = startNextAudit(s);
  assert.equal(s.tasks.a1?.status, 'audit_delivered');
  assert.equal(s.tasks.a1?.reworkRound, 1);
  const second = routeSchedulerFeedback(s, auditChangesRequestedFeedback(s));
  assert.equal(second.feedbackKind, 'audit_changes_requested_in_scope');
  assert.equal(second.routeTarget, 'planner');
  assert.equal(second.nextTaskStatus, 'escalated_planner');
  assert.equal(second.escalation?.trigger, 'audit_changes_requested_needs_rework_package');
  assert.ok(second.escalation !== null);
  assert.notEqual(second.escalation.escalationId, planner.escalation.escalationId);
  s = step(s, 'escalation_opened', { escalation: second.escalation });
  s = resolveSupply(s, second.escalation.escalationId, 'rework-batch-2');
  assert.equal(s.tasks.a1?.status, 'rework_pending');
  assert.equal(s.tasks.a1?.reworkRound, 2);

  s = startNextAudit(s);
  const snapshot = JSON.stringify(s);
  const capped = routeSchedulerFeedback(s, auditChangesRequestedFeedback(s));
  assert.equal(JSON.stringify(s), snapshot, 'routing must not mutate state');
  assert.equal(capped.feedbackKind, 'audit_changes_requested_in_scope');
  assert.equal(capped.routeTarget, 'lead');
  assert.equal(capped.nextTaskStatus, 'escalated_lead');
  assert.equal(capped.escalation?.target, 'lead');
  assert.equal(capped.escalation?.trigger, 'rework_cap_reached');
  assert.ok(capped.escalation !== null);
  assert.equal(s.tasks.a1?.reworkRound, 2);
  const atCap = step(s, 'escalation_opened', { escalation: capped.escalation });
  assert.equal(atCap.tasks.a1?.status, 'escalated_lead');
  assert.equal(atCap.tasks.a1?.reworkRound, 2);
});

test('C2/F-01 maxReworkRounds=0 rejects the first CHANGES_REQUESTED at the cap in a real audit flow', () => {
  const s = driveAuditDelivered({ maxReworkRounds: 0 });
  assert.equal(s.tasks.a1?.reworkRound, 0);
  const capped = routeSchedulerFeedback(s, auditChangesRequestedFeedback(s));
  assert.equal(capped.routeTarget, 'lead');
  assert.equal(capped.nextTaskStatus, 'escalated_lead');
  assert.equal(capped.escalation?.target, 'lead');
  assert.equal(capped.escalation?.trigger, 'rework_cap_reached');
});

test('C2/F-01 non-supply resolutions and missing or blank reworkBatchId never increment reworkRound', () => {
  const nonSupply = ['manual_override', 'fix_auth_and_resume', 'update_approval_and_plan', 'topup_budget_and_resume', 'adopt_and_close', 'cancel_task'];
  for (const code of nonSupply) {
    const opened = openPlannerReworkEscalation(driveAuditDelivered());
    const resolved = step(opened.state, 'escalation_resolved', {
      escalationId: opened.escalationId,
      resolution: { code, note: 'non-supply resolution', resolvedBy: 'lead', resolvedAt: AT, reworkBatchId: 'rework-batch-must-not-count' },
    });
    assert.equal(resolved.tasks.a1?.reworkRound, 0, code + ' must not increment reworkRound');
  }
  const missing = openPlannerReworkEscalation(driveAuditDelivered());
  const missingResolved = step(missing.state, 'escalation_resolved', {
    escalationId: missing.escalationId,
    resolution: { code: 'supply_rework_package', note: 'supply without id', resolvedBy: 'planner', resolvedAt: AT },
  });
  assert.equal(missingResolved.tasks.a1?.status, 'rework_pending');
  assert.equal(missingResolved.tasks.a1?.reworkRound, 0);
  const blank = openPlannerReworkEscalation(driveAuditDelivered());
  const blankResolved = step(blank.state, 'escalation_resolved', {
    escalationId: blank.escalationId,
    resolution: { code: 'supply_rework_package', note: 'supply with blank id', resolvedBy: 'planner', resolvedAt: AT, reworkBatchId: '   ' },
  });
  assert.equal(blankResolved.tasks.a1?.status, 'rework_pending');
  assert.equal(blankResolved.tasks.a1?.reworkRound, 0);
  const empty = openPlannerReworkEscalation(driveAuditDelivered());
  requireCode(() => step(empty.state, 'escalation_resolved', {
    escalationId: empty.escalationId,
    resolution: { code: 'supply_rework_package', note: 'supply with empty id', resolvedBy: 'planner', resolvedAt: AT, reworkBatchId: '' },
  }), 'INVALID_EVENT');
  assert.equal(empty.state.tasks.a1?.reworkRound, 0);
});

test('C2/F-01 replaying the same escalation_resolved eventId and payload keeps reworkRound unchanged', () => {
  const opened = openPlannerReworkEscalation(driveAuditDelivered());
  const event = ev(opened.state.stateVersion + 1, 'escalation_resolved', {
    escalationId: opened.escalationId,
    resolution: { code: 'supply_rework_package', note: 'replayed resolution', resolvedBy: 'planner', resolvedAt: AT, reworkBatchId: 'rework-batch-replay' },
  });
  const once = applySchedulerEvent(opened.state, event);
  assert.equal(once.tasks.a1?.reworkRound, 1);
  assert.equal(once.tasks.a1?.status, 'rework_pending');
  const twice = applySchedulerEvent(once, event);
  assert.equal(twice, once);
  assert.equal(twice.tasks.a1?.reworkRound, 1);
  const conflicting = { ...event, payload: { ...event.payload, resolution: { ...(event.payload.resolution as Record<string, unknown>), reworkBatchId: 'different-batch' } } };
  requireCode(() => applySchedulerEvent(once, conflicting), 'EVENT_CONFLICT');
  assert.equal(once.tasks.a1?.reworkRound, 1);
});

test('C3 route audit_blocked escalates lead with an audit_blocked escalation', () => {
  const s = driveAuditDelivered();
  const blocked = routeSchedulerFeedback(s, feedback(s, { taskId: 'a1', role: 'auditor', exitCode: 0, auditConclusion: 'BLOCKED' }));
  assert.equal(blocked.feedbackKind, 'audit_blocked');
  assert.equal(blocked.routeTarget, 'lead');
  assert.equal(blocked.nextTaskStatus, 'escalated_lead');
  assert.equal(blocked.escalation?.target, 'lead');
  assert.equal(blocked.escalation?.trigger, 'audit_blocked');
  const unknown = routeSchedulerFeedback(s, feedback(s, { taskId: 'a1', role: 'auditor', exitCode: 0 }));
  assert.equal(unknown.feedbackKind, 'audit_blocked');
  assert.equal(unknown.nextTaskStatus, 'escalated_lead');
});

test('C3 route mechanical_check_failed returns to the original builder and escalates at the retry cap', () => {
  const s = driveBuilderDelivered();
  const rework = routeSchedulerFeedback(s, feedback(s, { exitCode: 1, mechanicalCheck: { ok: false, findings: [{ code: 'LINT', message: 'lint failed' }] } }));
  assert.equal(rework.feedbackKind, 'mechanical_check_failed');
  assert.equal(rework.routeTarget, 'builder');
  assert.equal(rework.nextTaskStatus, 'rework_pending');
  assert.deepEqual(rework.reworkFindings, [{ code: 'LINT', message: 'lint failed' }]);
  assert.equal(rework.escalation, null);
  assert.equal(rework.switchModelTo, null);
  let atCap = driveBuilderDelivered();
  atCap = { ...atCap, tasks: { ...atCap.tasks, b1: { ...atCap.tasks.b1!, mechanicalRetryCount: 2 } } };
  const capped = routeSchedulerFeedback(atCap, feedback(atCap, { exitCode: 1, mechanicalCheck: { ok: false, findings: [{ code: 'LINT', message: 'still failing' }] } }));
  assert.equal(capped.routeTarget, 'lead');
  assert.equal(capped.nextTaskStatus, 'escalated_lead');
  assert.equal(capped.escalation?.target, 'lead');
  assert.equal(capped.escalation?.trigger, 'mechanical_retry_cap_reached');
  assert.deepEqual(capped.reworkFindings, [{ code: 'LINT', message: 'still failing' }]);
  const zero = routeSchedulerFeedback(driveBuilderDelivered({ maxMechanicalRetries: 0 }), feedback(s, { exitCode: 1, mechanicalCheck: { ok: false, findings: [] } }));
  assert.equal(zero.nextTaskStatus, 'escalated_lead');
});

test('C3 route builder_delivered_ok routes to the auditor that covers the delivered target', () => {
  const s = driveBuilderPassed();
  const delivered = routeSchedulerFeedback(s, feedback(s, { exitCode: 0, deliveryCommit: 'c'.repeat(40), deliveryTree: 'd'.repeat(40), receiptPath: 'docs/engineering/tasks/receipt-b1.md', mechanicalCheck: { ok: true, findings: [] } }));
  assert.equal(delivered.feedbackKind, 'builder_delivered_ok');
  assert.equal(delivered.routeTarget, 'auditor');
  assert.equal(delivered.nextTaskStatus, 'builder_delivered');
  assert.equal(delivered.escalation, null);
  assert.equal(delivered.pauseBatch, false);
  assert.equal(s.tasks.b1?.status, 'builder_delivered');
});

test('C3 buildEscalationPacket is deterministic, clones evidence, and validateEscalationResolution rejects invalid input', () => {
  const evidenceRefs = ['e1', 'e2'];
  const actions = [{ code: 'manual_override' as const, description: 'lead checks' }];
  const input = { batchId: 'batch-1', taskId: 'b1', target: 'lead' as const, trigger: 'audit_blocked' as const, summary: 'blocked', evidenceRefs, suggestedActions: actions, stateDirHint: '/state/dir', createdAt: AT, seqHint: 7 };
  const packet = buildEscalationPacket(input);
  assert.equal(packet.schemaVersion, 1);
  assert.equal(packet.kind, SCHED_ESCALATION_KIND);
  assert.equal(packet.status, 'open');
  assert.equal(packet.target, 'lead');
  assert.equal(packet.trigger, 'audit_blocked');
  assert.equal(packet.createdAt, AT);
  assert.ok(packet.escalationId.includes('batch-1'));
  assert.ok(packet.resumeCommandHint.includes('/state/dir'));
  assert.deepEqual(packet.evidenceRefs, ['e1', 'e2']);
  assert.notEqual(packet.evidenceRefs, evidenceRefs);
  assert.notEqual(packet.suggestedActions, actions);
  assert.deepEqual(buildEscalationPacket(input), packet);
  assert.notEqual(buildEscalationPacket({ ...input, seqHint: 8 }).escalationId, packet.escalationId);
  requireCode(() => routeSchedulerFeedback(basicState(), feedback(basicState(), { taskId: 'missing' })), 'UNKNOWN_TASK');
  requireCode(() => validateEscalationResolution(basicState(), 'nope', { code: 'manual_override', note: 'n', resolvedBy: 'lead', resolvedAt: AT }), 'UNKNOWN_ESCALATION');
});

test('C1 auditor_started, process_reaped, worktree_frozen and resume_pending selection are deterministic', () => {
  let s = driveBuilderPassed();
  s = step(s, 'task_claimed', { taskId: 'a1', claim: claimState('claim-a1') });
  s = step(s, 'auditor_started', { taskId: 'a1' });
  assert.equal(s.tasks.a1?.status, 'running_auditor');
  assert.equal(s.tasks.a1?.attempt, 1);
  const reaped = step(s, 'process_reaped', { taskId: 'a1', pid: 4242 });
  assert.equal(reaped.tasks.a1?.status, 'running_auditor');
  const frozen = step(reaped, 'worktree_frozen', { taskId: 'b1', path: '/repo' });
  assert.equal(frozen.tasks.b1?.status, 'builder_delivered');
  let r = basicState();
  r = step(r, 'task_claimed', { taskId: 'b1', claim: claimState() });
  r = step(r, 'dispatch_started', { taskId: 'b1' });
  r = step(r, 'resume_scheduled', { taskId: 'b1', sessionId: 'session-resume' });
  assert.deepEqual(selectNextClaimableTasks(r).map((d) => d.id), ['b1']);
});

test('C1 adopt_and_close resolution completes the adopted task and builder completion cannot bypass mechanical preflight', () => {
  const unpassed = driveBuilderDelivered();
  requireCode(() => step(unpassed, 'task_completed', { taskId: 'b1' }), 'INVALID_TRANSITION');
  let s = driveAuditDelivered();
  const packet = buildEscalationPacket({
    batchId: 'batch-1',
    taskId: 'a1',
    target: 'lead',
    trigger: 'lead_adoption_required',
    summary: 'accepted with limitation',
    evidenceRefs: ['receipt-a1'],
    suggestedActions: [{ code: 'adopt_and_close', description: 'lead adopts' }],
    createdAt: AT,
    seqHint: s.stateVersion + 1,
  });
  s = step(s, 'escalation_opened', { escalation: packet });
  assert.equal(s.tasks.a1?.status, 'awaiting_lead_adoption');
  s = step(s, 'escalation_resolved', {
    escalationId: packet.escalationId,
    resolution: { code: 'adopt_and_close', note: 'adopted', resolvedBy: 'lead', resolvedAt: AT },
  });
  assert.equal(s.tasks.a1?.status, 'completed');
  assert.equal(s.escalations[packet.escalationId]?.status, 'resolved');
  assert.equal(s.tasks.a1?.openEscalationId, null);
  const builderPacket = buildEscalationPacket({
    batchId: 'batch-1',
    taskId: 'b1',
    target: 'lead',
    trigger: 'lead_adoption_required',
    summary: 'adopt delivered builder',
    evidenceRefs: ['receipt-b1'],
    suggestedActions: [{ code: 'adopt_and_close', description: 'lead adopts' }],
    createdAt: AT,
    seqHint: s.stateVersion + 1,
  });
  s = step(s, 'escalation_opened', { escalation: builderPacket });
  assert.equal(s.tasks.b1?.status, 'awaiting_lead_adoption');
  s = step(s, 'task_completed', { taskId: 'b1' });
  assert.equal(s.batchStatus, 'completed');
});

// ---------------------------------------------------------------------------
// C4: static purity helper tests
// ---------------------------------------------------------------------------

test('C4 scheduler modules import the shared pure decision modules and no forbidden IO or sibling modules', () => {
  const schedulerSource = readFileSync(fileURLToPath(new URL('../src/core/scheduler.ts', import.meta.url)), 'utf8');
  const routerSource = readFileSync(fileURLToPath(new URL('../src/core/scheduler-router.ts', import.meta.url)), 'utf8');
  assert.ok(schedulerSource.includes("from './glob.ts'"));
  assert.ok(schedulerSource.includes('normalizePath'));
  assert.ok(schedulerSource.includes('classifyPathDeclaration'));
  assert.ok(schedulerSource.includes('matchPathDeclaration'));
  assert.ok(routerSource.includes("from './models.ts'"));
  assert.ok(routerSource.includes('classifyFailure'));
  assert.ok(routerSource.includes('DEFAULT_QUOTA_PATTERNS'));
  assert.ok(routerSource.includes('DEFAULT_AUTH_PATTERNS'));
  assert.ok(routerSource.includes("from './run-continue.ts'"));
  assert.ok(routerSource.includes('decide'));
  for (const source of [schedulerSource, routerSource]) {
    assert.equal(/node:fs|node:child_process|from ['"]fs['"]|from ['"]child_process['"]/.test(source), false);
    assert.equal(/Date\.now\s*\(|new\s+Date\s*\(/.test(source), false);
    assert.equal(/setInterval\s*\(|setTimeout\s*\(/.test(source), false);
    assert.equal(/scheduler-store|scheduler-bridge|scheduler-exec|dual-seat/.test(source), false);
    assert.equal(/console\.|process\.stderr|process\.stdout/.test(source), false);
  }
});

test('C4 scheduler modules are pure functions over frozen inputs with no wall-clock or environment reads', () => {
  const schedulerSource = readFileSync(fileURLToPath(new URL('../src/core/scheduler.ts', import.meta.url)), 'utf8');
  const routerSource = readFileSync(fileURLToPath(new URL('../src/core/scheduler-router.ts', import.meta.url)), 'utf8');
  for (const source of [schedulerSource, routerSource]) {
    assert.equal(/process\.env/.test(source), false);
    assert.equal(/\bexecSync\b|\bspawnSync\b|\bfetch\s*\(/.test(source), false);
    assert.equal(/from ['"]node:net['"]|from ['"]node:http|from ['"]node:https/.test(source), false);
    assert.ok(/import\s+(type\s+)?\{[^}]*\}\s+from ['"][^'"]+['"]/s.test(source));
  }
  const state = driveBuilderPassed();
  const snapshot = JSON.stringify(state);
  routeSchedulerFeedback(state, feedback(state, { exitCode: 1, mechanicalCheck: { ok: false, findings: [{ code: 'X', message: 'x' }] } }));
  assert.equal(JSON.stringify(state), snapshot);
});
