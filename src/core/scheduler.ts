/**
 * PF-SCHED-CORE-01: offline scheduler pure state machine, static write-set
 * intersection and deterministic claim selection.
 *
 * This module is intentionally pure and offline: no filesystem, no child
 * process, no network, no wall-clock reads and no timers. Every timestamp is
 * supplied by the caller through events; DEFAULT_SCHED_CONFIG.activePolls is 0.
 * The write-set matcher and path normalization reuse the single source of truth
 * in src/core/glob.ts; no matching rule is duplicated here.
 */
import { createHash } from 'node:crypto';
import { classifyPathDeclaration, matchPathDeclaration, normalizePath } from './glob.ts';
import type { PathDeclarationKind } from './glob.ts';

export const SCHED_SCHEMA_VERSION = 1 as const;
export const SCHED_ENQUEUE_KIND = 'project-flow-sched-enqueue' as const;
export const SCHED_ESCALATION_KIND = 'project-flow-sched-escalation' as const;

export const DEFAULT_SCHED_CONFIG = {
  maxParallelBuilders: 2,
  maxParallelBuildersCap: 4,
  maxMechanicalRetries: 2,
  maxReworkRounds: 2,
  maxTransientRetries: 1,
  defaultLeaseTtlMs: 30 * 60 * 1000,
  activePolls: 0,
} as const;

export type SchedulerTaskStatus =
  | 'queued'
  | 'admitted'
  | 'claimed'
  | 'running_builder'
  | 'resume_pending'
  | 'builder_delivered'
  | 'preflight_checking'
  | 'rework_pending'
  | 'running_auditor'
  | 'audit_delivered'
  | 'awaiting_lead_adoption'
  | 'completed'
  | 'escalated_planner'
  | 'escalated_lead'
  | 'escalated_user'
  | 'failed_terminal'
  | 'cancelled';

export type SchedulerBatchStatus =
  | 'initialized'
  | 'active'
  | 'paused_budget'
  | 'paused_escalation'
  | 'awaiting_lead_adoption'
  | 'completed'
  | 'cancelled';

export type SchedulerRole = 'builder' | 'ops' | 'auditor' | 'reviewer';
export type EnqueueOrigin = 'lead-after-owner-discussion' | 'owner-with-planner';

export interface SchedulerConfig {
  maxParallelBuilders: number;
  maxMechanicalRetries: number;
  maxReworkRounds: number;
  maxTransientRetries: number;
  defaultLeaseTtlMs: number;
  activePolls: 0;
}

export interface EnqueueAuditPair {
  auditorTaskId: string;
  targetTaskIds: string[];
}

export interface EnqueueManifest {
  schemaVersion: 1;
  kind: 'project-flow-sched-enqueue';
  batchId: string;
  origin: EnqueueOrigin;
  approvalRef: string;
  approvedPlanSha256: string;
  setupCommit: string;
  planPath: string;
  intakeSnapshotPath?: string;
  taskIds: string[];
  auditPairs: EnqueueAuditPair[];
}

export interface SchedulerTaskDescriptor {
  id: string;
  role: SchedulerRole;
  readOnly: boolean;
  dependsOn: string[];
  allowedPaths: string[];
  forbiddenPaths: string[];
  taskPath: string;
  bookPath: string;
  receiptPath: string;
  auditTargets?: string[];
}

export interface WriteSetConflictEdge {
  taskA: string;
  taskB: string;
  overlappingRules: Array<{ pathA: string; pathB: string; reason: string }>;
}

export interface SchedulerClaimState {
  claimId: string;
  dispatchId: string;
  ownerId: string;
  ownerPid: number;
  workdir: string;
  acquiredAt: string;
  leaseExpiresAt: string;
  backend: 'cli-run-task' | 'bridge-command' | 'manual-bridge' | 'synthetic-fixture';
  profile: string;
  modelHint: string | null;
  sessionId: string | null;
}

export interface SchedulerTaskState {
  descriptor: SchedulerTaskDescriptor;
  status: SchedulerTaskStatus;
  attempt: number;
  mechanicalRetryCount: number;
  reworkRound: number;
  transientRetryCount: number;
  continuationCount: number;
  exhaustedModels: string[];
  activeClaim: SchedulerClaimState | null;
  resumeSessionId: string | null;
  deliveryCommit: string | null;
  deliveryTree: string | null;
  receiptPath: string | null;
  auditConclusion: 'ACCEPTED_WITH_LIMITATION' | 'CHANGES_REQUESTED' | 'BLOCKED' | null;
  openEscalationId: string | null;
  quarantinedDispatches: string[];
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  updatedAt: string | null;
  /**
   * Additive optional field (absent from the contract's field list): the
   * mechanical preflight verdict is recorded explicitly so that the
   * builder_delivered status keeps its event-name meaning while auditor
   * readiness can still require "builder_delivered AND mechanical passed".
   */
  mechanicalCheckPassed?: boolean;
}

export interface EscalationActionHint {
  code:
    | 'supply_rework_package'
    | 'update_approval_and_plan'
    | 'fix_auth_and_resume'
    | 'topup_budget_and_resume'
    | 'adopt_and_close'
    | 'cancel_task'
    | 'manual_override';
  description: string;
}

export type EscalationTarget = 'planner' | 'lead' | 'user';

export type EscalationTrigger =
  | 'scope_ambiguous_or_change_required'
  | 'contract_conflict'
  | 'rework_cap_reached'
  | 'mechanical_retry_cap_reached'
  | 'quota_pool_exhausted'
  | 'auth_required'
  | 'budget_denied_or_exhausted'
  | 'audit_blocked'
  | 'audit_changes_requested_needs_rework_package'
  | 'write_boundary_or_redline_violation'
  | 'lead_adoption_required'
  | 'unrecoverable_crash_or_dirty_state';

export interface EscalationPacket {
  schemaVersion: 1;
  kind: 'project-flow-sched-escalation';
  escalationId: string;
  batchId: string;
  taskId: string;
  target: EscalationTarget;
  trigger: EscalationTrigger;
  summary: string;
  evidenceRefs: string[];
  suggestedActions: EscalationActionHint[];
  resumeCommandHint: string;
  createdAt: string;
  status: 'open' | 'resolved' | 'cancelled';
  resolution?: {
    code: EscalationActionHint['code'];
    note: string;
    resolvedBy: string;
    resolvedAt: string;
    reworkBatchId?: string;
  };
}

export type SchedulerEventType =
  | 'scheduler_initialized'
  | 'batch_enqueued'
  | 'task_claimed'
  | 'dispatch_started'
  | 'builder_delivered'
  | 'mechanical_check_passed'
  | 'mechanical_check_failed'
  | 'quota_exhausted'
  | 'auth_failed'
  | 'resume_scheduled'
  | 'transient_failure_requeued'
  | 'auditor_started'
  | 'audit_delivered'
  | 'escalation_opened'
  | 'escalation_resolved'
  | 'claim_revoked'
  | 'process_reaped'
  | 'worktree_frozen'
  | 'late_artifact_quarantined'
  | 'batch_paused_budget'
  | 'redline_violation'
  | 'task_completed'
  | 'task_cancelled'
  | 'batch_cancelled';

export interface SchedulerEvent {
  schemaVersion: 1;
  eventId: string;
  seq: number;
  stateVersion: number;
  at: string;
  type: SchedulerEventType;
  payload: Record<string, unknown>;
}

export interface SchedulerState {
  schemaVersion: 1;
  stateVersion: number;
  activePolls: 0;
  repoDir: string;
  projectKey: string;
  config: SchedulerConfig;
  batchId: string | null;
  batchStatus: SchedulerBatchStatus;
  setupCommit: string | null;
  approvalRef: string | null;
  planPath: string | null;
  approvedPlanSha256: string | null;
  taskOrder: string[];
  tasks: Record<string, SchedulerTaskState>;
  conflictEdges: WriteSetConflictEdge[];
  escalations: Record<string, EscalationPacket>;
  appliedEventIds: Record<string, string>;
}

export type SchedulerCoreErrorCode =
  | 'INVALID_MANIFEST'
  | 'INVALID_CONFIG'
  | 'INVALID_EVENT'
  | 'INVALID_TRANSITION'
  | 'EVENT_SEQ_MISMATCH'
  | 'EVENT_CONFLICT'
  | 'DAG_CYCLE'
  | 'DANGLING_DEPENDENCY'
  | 'UNCOVERED_AUDIT_TARGET'
  | 'NON_READONLY_AUDITOR'
  | 'UNSUPPORTED_PATH_DECLARATION'
  | 'UNKNOWN_TASK'
  | 'UNKNOWN_ESCALATION'
  | 'WRITE_SET_CONFLICT';

export class SchedulerCoreError extends Error {
  readonly code: SchedulerCoreErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: SchedulerCoreErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'SchedulerCoreError';
    this.code = code;
    this.details = details;
  }
}

const SCHEDULER_ROLES: readonly SchedulerRole[] = ['builder', 'ops', 'auditor', 'reviewer'];
const CLAIM_BACKENDS: readonly SchedulerClaimState['backend'][] = [
  'cli-run-task',
  'bridge-command',
  'manual-bridge',
  'synthetic-fixture',
];
const AUDIT_CONCLUSIONS: readonly NonNullable<SchedulerTaskState['auditConclusion']>[] = [
  'ACCEPTED_WITH_LIMITATION',
  'CHANGES_REQUESTED',
  'BLOCKED',
];
const ESCALATION_TARGETS: readonly EscalationTarget[] = ['planner', 'lead', 'user'];
const ESCALATION_TRIGGERS: readonly EscalationTrigger[] = [
  'scope_ambiguous_or_change_required',
  'contract_conflict',
  'rework_cap_reached',
  'mechanical_retry_cap_reached',
  'quota_pool_exhausted',
  'auth_required',
  'budget_denied_or_exhausted',
  'audit_blocked',
  'audit_changes_requested_needs_rework_package',
  'write_boundary_or_redline_violation',
  'lead_adoption_required',
  'unrecoverable_crash_or_dirty_state',
];
const ESCALATION_ACTION_CODES: readonly EscalationActionHint['code'][] = [
  'supply_rework_package',
  'update_approval_and_plan',
  'fix_auth_and_resume',
  'topup_budget_and_resume',
  'adopt_and_close',
  'cancel_task',
  'manual_override',
];
const SCHEDULER_EVENT_TYPES: readonly SchedulerEventType[] = [
  'scheduler_initialized',
  'batch_enqueued',
  'task_claimed',
  'dispatch_started',
  'builder_delivered',
  'mechanical_check_passed',
  'mechanical_check_failed',
  'quota_exhausted',
  'auth_failed',
  'resume_scheduled',
  'transient_failure_requeued',
  'auditor_started',
  'audit_delivered',
  'escalation_opened',
  'escalation_resolved',
  'claim_revoked',
  'process_reaped',
  'worktree_frozen',
  'late_artifact_quarantined',
  'batch_paused_budget',
  'redline_violation',
  'task_completed',
  'task_cancelled',
  'batch_cancelled',
];
const CLAIMABLE_STATUSES: readonly SchedulerTaskStatus[] = ['admitted', 'rework_pending', 'resume_pending'];
const ACTIVE_BUILDER_STATUSES: readonly SchedulerTaskStatus[] = ['claimed', 'running_builder'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isWritableRole(role: SchedulerRole): boolean {
  return role === 'builder' || role === 'ops';
}

function isAuditRole(role: SchedulerRole): boolean {
  return role === 'auditor' || role === 'reviewer';
}

function isSchedulerRole(value: unknown): value is SchedulerRole {
  return typeof value === 'string' && (SCHEDULER_ROLES as readonly string[]).includes(value);
}

function isClaimBackend(value: unknown): value is SchedulerClaimState['backend'] {
  return typeof value === 'string' && (CLAIM_BACKENDS as readonly string[]).includes(value);
}

function isEscalationTarget(value: unknown): value is EscalationTarget {
  return typeof value === 'string' && (ESCALATION_TARGETS as readonly string[]).includes(value);
}

function isEscalationTrigger(value: unknown): value is EscalationTrigger {
  return typeof value === 'string' && (ESCALATION_TRIGGERS as readonly string[]).includes(value);
}

function isEscalationActionCode(value: unknown): value is EscalationActionHint['code'] {
  return typeof value === 'string' && (ESCALATION_ACTION_CODES as readonly string[]).includes(value);
}

function isAuditConclusion(value: unknown): value is NonNullable<SchedulerTaskState['auditConclusion']> {
  return typeof value === 'string' && (AUDIT_CONCLUSIONS as readonly string[]).includes(value);
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function canonicalize(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => (item === undefined ? 'null' : canonicalize(item))).join(',') + ']';
  }
  if (isRecord(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort(compareStrings);
    return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalize(value[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}

function payloadDigest(payload: Record<string, unknown>): string {
  return createHash('sha256').update(canonicalize(payload)).digest('hex');
}

function pickInt(
  raw: Record<string, unknown>,
  key: keyof SchedulerConfig,
  fallback: number,
  min: number,
  max: number,
): number {
  const value = raw[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new SchedulerCoreError(
      'INVALID_CONFIG',
      'config.' + String(key) + ' must be an integer in [' + min + ', ' + max + ']',
      { key: String(key), value },
    );
  }
  return value;
}

/**
 * Normalize and validate a partial scheduler config. Unspecified keys take the
 * frozen defaults; out-of-bounds values throw INVALID_CONFIG; activePolls is
 * fixed to 0 and any other value is rejected.
 */
export function normalizeSchedulerConfig(input: Partial<SchedulerConfig> = {}): SchedulerConfig {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    throw new SchedulerCoreError('INVALID_CONFIG', 'scheduler config must be an object');
  }
  const raw = input as Record<string, unknown>;
  const maxParallelBuilders = pickInt(raw, 'maxParallelBuilders', DEFAULT_SCHED_CONFIG.maxParallelBuilders, 1, 4);
  const maxMechanicalRetries = pickInt(raw, 'maxMechanicalRetries', DEFAULT_SCHED_CONFIG.maxMechanicalRetries, 0, 5);
  const maxReworkRounds = pickInt(raw, 'maxReworkRounds', DEFAULT_SCHED_CONFIG.maxReworkRounds, 0, 5);
  const maxTransientRetries = pickInt(raw, 'maxTransientRetries', DEFAULT_SCHED_CONFIG.maxTransientRetries, 0, 3);
  const lease = raw.defaultLeaseTtlMs;
  let defaultLeaseTtlMs = DEFAULT_SCHED_CONFIG.defaultLeaseTtlMs;
  if (lease !== undefined) {
    if (typeof lease !== 'number' || !Number.isInteger(lease) || lease <= 0) {
      throw new SchedulerCoreError('INVALID_CONFIG', 'config.defaultLeaseTtlMs must be a positive integer');
    }
    defaultLeaseTtlMs = lease;
  }
  const polls = raw.activePolls;
  if (polls !== undefined && polls !== 0) {
    throw new SchedulerCoreError('INVALID_CONFIG', 'config.activePolls is fixed at 0', { activePolls: polls });
  }
  return {
    maxParallelBuilders,
    maxMechanicalRetries,
    maxReworkRounds,
    maxTransientRetries,
    defaultLeaseTtlMs,
    activePolls: 0,
  };
}

function safeRelativePath(value: unknown, field: string): string {
  if (!isNonEmptyString(value)) {
    throw new SchedulerCoreError('INVALID_MANIFEST', field + ' must be a non-empty relative path');
  }
  if (value.startsWith('/') || value.startsWith('\\')) {
    throw new SchedulerCoreError('INVALID_MANIFEST', field + ' must not be absolute');
  }
  if (/^[A-Za-z]:[\\/]/.test(value)) {
    throw new SchedulerCoreError('INVALID_MANIFEST', field + ' must not be a drive path');
  }
  if (/[*?]/.test(value)) {
    throw new SchedulerCoreError('INVALID_MANIFEST', field + ' must not contain wildcards');
  }
  const segments = value.replace(/\\/g, '/').split('/');
  if (segments.some((segment) => segment === '..')) {
    throw new SchedulerCoreError('INVALID_MANIFEST', field + ' must not contain .. segments');
  }
  const normalized = normalizePath(value);
  if (normalized === '' || normalized.startsWith('/') || normalized.split('/').includes('..')) {
    throw new SchedulerCoreError('INVALID_MANIFEST', field + ' is not a safe repository-relative path');
  }
  return normalized;
}

function normalizeAuditPairs(raw: unknown, requireNonEmpty: boolean): EnqueueAuditPair[] {
  if (!Array.isArray(raw)) {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'auditPairs must be an array');
  }
  if (requireNonEmpty && raw.length === 0) {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'auditPairs must not be empty');
  }
  return raw.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new SchedulerCoreError('INVALID_MANIFEST', 'auditPairs[' + index + '] must be an object');
    }
    const auditorTaskId = entry.auditorTaskId;
    if (!isNonEmptyString(auditorTaskId)) {
      throw new SchedulerCoreError('INVALID_MANIFEST', 'auditPairs[' + index + '].auditorTaskId must be a non-empty string');
    }
    const rawTargets = entry.targetTaskIds;
    if (!Array.isArray(rawTargets) || rawTargets.length === 0) {
      throw new SchedulerCoreError('INVALID_MANIFEST', 'auditPairs[' + index + '].targetTaskIds must be a non-empty array');
    }
    const seen = new Set<string>();
    const targetTaskIds: string[] = [];
    for (const target of rawTargets) {
      if (!isNonEmptyString(target)) {
        throw new SchedulerCoreError('INVALID_MANIFEST', 'auditPairs[' + index + '].targetTaskIds must contain non-empty strings');
      }
      if (seen.has(target)) {
        throw new SchedulerCoreError('INVALID_MANIFEST', 'auditPairs[' + index + '].targetTaskIds contains duplicates', { duplicate: target });
      }
      seen.add(target);
      targetTaskIds.push(target);
    }
    return { auditorTaskId, targetTaskIds };
  });
}

/**
 * Parse and validate an enqueue manifest (unknown input). Enforces exact
 * lowercase hex digests, safe relative plan paths, unique non-empty taskIds and
 * non-empty auditPairs. Throws INVALID_MANIFEST on any violation.
 */
export function parseEnqueueManifest(raw: unknown): EnqueueManifest {
  if (!isRecord(raw)) throw new SchedulerCoreError('INVALID_MANIFEST', 'enqueue manifest must be an object');
  if (raw.schemaVersion !== SCHED_SCHEMA_VERSION) {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'enqueue manifest schemaVersion must be 1');
  }
  if (raw.kind !== SCHED_ENQUEUE_KIND) {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'enqueue manifest kind must be ' + SCHED_ENQUEUE_KIND);
  }
  if (!isNonEmptyString(raw.batchId)) throw new SchedulerCoreError('INVALID_MANIFEST', 'batchId must be a non-empty string');
  if (raw.origin !== 'lead-after-owner-discussion' && raw.origin !== 'owner-with-planner') {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'origin must be lead-after-owner-discussion or owner-with-planner');
  }
  if (!isNonEmptyString(raw.approvalRef)) {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'approvalRef must be a non-empty string');
  }
  if (typeof raw.approvedPlanSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(raw.approvedPlanSha256)) {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'approvedPlanSha256 must be 64 lowercase hex characters');
  }
  if (typeof raw.setupCommit !== 'string' || !/^[0-9a-f]{40}$/.test(raw.setupCommit)) {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'setupCommit must be 40 lowercase hex characters');
  }
  const planPath = safeRelativePath(raw.planPath, 'planPath');
  let intakeSnapshotPath: string | undefined;
  if (raw.intakeSnapshotPath !== undefined) {
    intakeSnapshotPath = safeRelativePath(raw.intakeSnapshotPath, 'intakeSnapshotPath');
  }
  if (!Array.isArray(raw.taskIds) || raw.taskIds.length === 0) {
    throw new SchedulerCoreError('INVALID_MANIFEST', 'taskIds must be a non-empty array');
  }
  const seenTaskIds = new Set<string>();
  const taskIds: string[] = [];
  for (const id of raw.taskIds) {
    if (!isNonEmptyString(id)) throw new SchedulerCoreError('INVALID_MANIFEST', 'taskIds must contain non-empty strings');
    if (seenTaskIds.has(id)) throw new SchedulerCoreError('INVALID_MANIFEST', 'taskIds must be unique', { duplicate: id });
    seenTaskIds.add(id);
    taskIds.push(id);
  }
  const auditPairs = normalizeAuditPairs(raw.auditPairs, true);
  return {
    schemaVersion: 1,
    kind: SCHED_ENQUEUE_KIND,
    batchId: raw.batchId,
    origin: raw.origin,
    approvalRef: raw.approvalRef,
    approvedPlanSha256: raw.approvedPlanSha256,
    setupCommit: raw.setupCommit,
    planPath,
    ...(intakeSnapshotPath !== undefined ? { intakeSnapshotPath } : {}),
    taskIds,
    auditPairs,
  };
}

function stringArray(raw: unknown, field: string, optional: boolean): string[] | undefined {
  if (raw === undefined && optional) return undefined;
  if (!Array.isArray(raw)) throw new SchedulerCoreError('INVALID_MANIFEST', field + ' must be an array');
  return raw.map((entry) => {
    if (typeof entry !== 'string') throw new SchedulerCoreError('INVALID_MANIFEST', field + ' must contain strings');
    return entry;
  });
}

function normalizeTaskDescriptor(raw: unknown): SchedulerTaskDescriptor {
  if (!isRecord(raw)) throw new SchedulerCoreError('INVALID_MANIFEST', 'task descriptor must be an object');
  const id = raw.id;
  if (!isNonEmptyString(id)) throw new SchedulerCoreError('INVALID_MANIFEST', 'task descriptor id must be a non-empty string');
  if (!isSchedulerRole(raw.role)) throw new SchedulerCoreError('INVALID_MANIFEST', 'task descriptor role is invalid', { id });
  const dependsOn = raw.dependsOn === undefined ? [] : stringArray(raw.dependsOn, 'dependsOn', false)!;
  const allowedPaths = raw.allowedPaths === undefined ? [] : stringArray(raw.allowedPaths, 'allowedPaths', false)!;
  const forbiddenPaths = raw.forbiddenPaths === undefined ? [] : stringArray(raw.forbiddenPaths, 'forbiddenPaths', false)!;
  const auditTargets = stringArray(raw.auditTargets, 'auditTargets', true);
  return {
    id,
    role: raw.role,
    readOnly: raw.readOnly === true,
    dependsOn,
    allowedPaths,
    forbiddenPaths,
    taskPath: typeof raw.taskPath === 'string' ? raw.taskPath : '',
    bookPath: typeof raw.bookPath === 'string' ? raw.bookPath : '',
    receiptPath: typeof raw.receiptPath === 'string' ? raw.receiptPath : '',
    ...(auditTargets !== undefined ? { auditTargets } : {}),
  };
}

/**
 * Validate the task DAG, dependency references, audit coverage and read-only
 * auditors. Returns a deterministic topological order (ties keep input order).
 */
export function validateBatchGraphAndCoverage(
  tasks: readonly SchedulerTaskDescriptor[],
  auditPairs: readonly EnqueueAuditPair[],
): { ok: true; topologicalOrder: string[] } {
  if (!Array.isArray(tasks)) throw new SchedulerCoreError('INVALID_MANIFEST', 'tasks must be an array');
  const descriptors = tasks.map((task) => normalizeTaskDescriptor(task));
  const byId = new Map<string, SchedulerTaskDescriptor>();
  for (const descriptor of descriptors) {
    if (byId.has(descriptor.id)) {
      throw new SchedulerCoreError('INVALID_MANIFEST', 'duplicate task id in task descriptors', { taskId: descriptor.id });
    }
    if (isAuditRole(descriptor.role) && descriptor.readOnly !== true) {
      throw new SchedulerCoreError('NON_READONLY_AUDITOR', 'auditor/reviewer task must be readOnly: true', {
        taskId: descriptor.id,
        role: descriptor.role,
      });
    }
    byId.set(descriptor.id, descriptor);
  }
  const pairs = normalizeAuditPairs(auditPairs, false);

  // Dangling direct dependencies first.
  for (const descriptor of descriptors) {
    for (const dep of descriptor.dependsOn) {
      if (!byId.has(dep)) {
        throw new SchedulerCoreError('DANGLING_DEPENDENCY', 'task ' + descriptor.id + ' depends on unknown task ' + dep, {
          taskId: descriptor.id,
          dependency: dep,
        });
      }
    }
  }

  const covered = new Set<string>();
  const pairTargetsByAuditor = new Map<string, Set<string>>();
  for (const pair of pairs) {
    const auditorTask = byId.get(pair.auditorTaskId);
    if (!auditorTask) {
      throw new SchedulerCoreError('DANGLING_DEPENDENCY', 'audit pair references unknown auditor ' + pair.auditorTaskId, {
        taskId: pair.auditorTaskId,
      });
    }
    if (!isAuditRole(auditorTask.role) || auditorTask.readOnly !== true) {
      throw new SchedulerCoreError('NON_READONLY_AUDITOR', 'audit pair auditor must be a readOnly auditor/reviewer task', {
        taskId: auditorTask.id,
        role: auditorTask.role,
      });
    }
    let targets = pairTargetsByAuditor.get(auditorTask.id);
    if (!targets) {
      targets = new Set<string>();
      pairTargetsByAuditor.set(auditorTask.id, targets);
    }
    for (const target of pair.targetTaskIds) {
      if (!byId.has(target)) {
        throw new SchedulerCoreError('DANGLING_DEPENDENCY', 'audit pair target does not exist: ' + target, {
          taskId: auditorTask.id,
          dependency: target,
        });
      }
      targets.add(target);
      covered.add(target);
    }
  }

  // Audit tasks must declare every target they audit in dependsOn, and must
  // depend on all of their required targets.
  for (const [auditorId, targets] of pairTargetsByAuditor) {
    const auditorTask = byId.get(auditorId)!;
    const declaredTargets = new Set<string>([
      ...(auditorTask.auditTargets ?? []),
      ...targets,
    ]);
    for (const target of declaredTargets) {
      if (!byId.has(target)) {
        throw new SchedulerCoreError('DANGLING_DEPENDENCY', 'auditor ' + auditorId + ' lists unknown auditTarget ' + target, {
          taskId: auditorId,
          dependency: target,
        });
      }
      if (!auditorTask.dependsOn.includes(target)) {
        throw new SchedulerCoreError(
          'DANGLING_DEPENDENCY',
          'auditor ' + auditorId + ' must depend on its audit target ' + target,
          { taskId: auditorId, dependency: target },
        );
      }
    }
  }
  for (const descriptor of descriptors) {
    if (!isAuditRole(descriptor.role)) continue;
    for (const target of descriptor.auditTargets ?? []) {
      if (!byId.has(target)) {
        throw new SchedulerCoreError('DANGLING_DEPENDENCY', 'auditor ' + descriptor.id + ' lists unknown auditTarget ' + target, {
          taskId: descriptor.id,
          dependency: target,
        });
      }
      if (!descriptor.dependsOn.includes(target)) {
        throw new SchedulerCoreError('DANGLING_DEPENDENCY', 'auditor ' + descriptor.id + ' must depend on its audit target ' + target, {
          taskId: descriptor.id,
          dependency: target,
        });
      }
    }
  }

  for (const descriptor of descriptors) {
    if ((descriptor.role === 'builder' || descriptor.role === 'ops') && !covered.has(descriptor.id)) {
      throw new SchedulerCoreError('UNCOVERED_AUDIT_TARGET', 'builder/ops task is not covered by any audit pair', {
        taskId: descriptor.id,
      });
    }
  }

  // Deterministic Kahn topological order: scan in input order whenever several
  // nodes are ready.
  const indegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  for (const descriptor of descriptors) {
    if (!dependents.has(descriptor.id)) dependents.set(descriptor.id, []);
  }
  for (const descriptor of descriptors) {
    const uniqueDeps = [...new Set(descriptor.dependsOn)];
    indegree.set(descriptor.id, uniqueDeps.length);
    for (const dep of uniqueDeps) {
      dependents.get(dep)!.push(descriptor.id);
    }
  }
  const emitted = new Set<string>();
  const order: string[] = [];
  const ids = descriptors.map((descriptor) => descriptor.id);
  while (order.length < ids.length) {
    let chosen: string | null = null;
    for (const id of ids) {
      if (emitted.has(id)) continue;
      if ((indegree.get(id) ?? 0) !== 0) continue;
      chosen = id;
      break;
    }
    if (chosen === null) break;
    emitted.add(chosen);
    order.push(chosen);
    for (const dependent of dependents.get(chosen) ?? []) {
      indegree.set(dependent, (indegree.get(dependent) ?? 0) - 1);
    }
  }
  if (order.length !== ids.length) {
    const remaining = ids.filter((id) => !emitted.has(id));
    throw new SchedulerCoreError('DAG_CYCLE', 'task dependency graph contains a cycle', { remaining });
  }
  return { ok: true, topologicalOrder: order };
}

interface RuleInfo {
  normalized: string;
  kind: PathDeclarationKind;
}

function describeRule(rule: string): RuleInfo {
  if (typeof rule !== 'string') {
    throw new SchedulerCoreError('UNSUPPORTED_PATH_DECLARATION', 'path declaration must be a string', { declaration: rule });
  }
  const kind = classifyPathDeclaration(rule);
  if (kind === 'unsupported') {
    throw new SchedulerCoreError('UNSUPPORTED_PATH_DECLARATION', 'Unsupported path declaration "' + rule + '" for write-set analysis.', {
      declaration: rule,
    });
  }
  return { normalized: normalizePath(rule), kind };
}

function joinPathProbe(base: string, tail: string): string {
  if (base === '') return tail;
  if (base === '/') return '/' + tail;
  return base + '/' + tail;
}

function ruleWitnesses(info: RuleInfo): string[] {
  const rule = info.normalized;
  if (info.kind === 'exact') return [rule];
  if (info.kind === 'recursive') {
    const base = rule.slice(0, -3);
    if (base === '/') return ['/'];
    return [base, joinPathProbe(base, '__pf_probe__'), joinPathProbe(base, '__pf_probe__/__pf_probe2__')];
  }
  if (info.kind === 'children') {
    const base = rule.slice(0, -2);
    return [joinPathProbe(base, '__pf_probe__')];
  }
  // suffix: the single star stands inside the last segment only.
  const base = rule.slice(0, -1);
  const boundary = base.lastIndexOf('/');
  const dir = boundary === -1 ? '' : base.slice(0, boundary);
  const segment = base.slice(boundary + 1);
  const probeSegment = segment === '' ? '__pf_probe__' : segment;
  return [joinPathProbe(dir, probeSegment)];
}

/**
 * Exact static intersection of two supported path declarations. Uses
 * glob.ts's normalizePath/classifyPathDeclaration/matchPathDeclaration for
 * every decision: a finite witness set generated from both declarations is
 * tested against both matchers; because all four supported forms are simple
 * segment languages this witness set is complete for non-empty intersection.
 */
export function pathsMayOverlap(ruleA: string, ruleB: string): { overlaps: boolean; reason: string } {
  const infoA = describeRule(ruleA);
  const infoB = describeRule(ruleB);
  const witnesses = [...ruleWitnesses(infoA), ...ruleWitnesses(infoB)];
  for (const witness of witnesses) {
    if (matchPathDeclaration(ruleA, witness) && matchPathDeclaration(ruleB, witness)) {
      return {
        overlaps: true,
        reason: 'overlaps at witness path "' + witness + '" (' + infoA.kind + ' x ' + infoB.kind + ')',
      };
    }
  }
  return {
    overlaps: false,
    reason: 'disjoint: ' + infoA.kind + ' "' + infoA.normalized + '" and ' + infoB.kind + ' "' + infoB.normalized + '"',
  };
}

function overlappingRules(
  allowedA: readonly string[],
  allowedB: readonly string[],
): Array<{ pathA: string; pathB: string; reason: string }> {
  const seen = new Set<string>();
  const overlaps: Array<{ pathA: string; pathB: string; reason: string }> = [];
  for (const pathA of allowedA) {
    for (const pathB of allowedB) {
      const result = pathsMayOverlap(pathA, pathB);
      if (!result.overlaps) continue;
      const key = pathA + '\u0000' + pathB + '\u0000' + result.reason;
      if (seen.has(key)) continue;
      seen.add(key);
      overlaps.push({ pathA, pathB, reason: result.reason });
    }
  }
  overlaps.sort((left, right) => {
    return (
      compareStrings(left.pathA, right.pathA) ||
      compareStrings(left.pathB, right.pathB) ||
      compareStrings(left.reason, right.reason)
    );
  });
  return overlaps;
}

/**
 * Detect all static write-set intersections between writable (builder/ops)
 * task descriptors. Output edges and rule rows are deterministically sorted.
 */
export function detectWriteSetConflicts(tasks: readonly SchedulerTaskDescriptor[]): WriteSetConflictEdge[] {
  if (!Array.isArray(tasks)) throw new SchedulerCoreError('INVALID_MANIFEST', 'tasks must be an array');
  const writable = new Map<string, SchedulerTaskDescriptor>();
  for (const task of tasks) {
    if (!task || !isWritableRole(task.role)) continue;
    if (writable.has(task.id)) {
      throw new SchedulerCoreError('INVALID_MANIFEST', 'duplicate task id in write-set analysis', { taskId: task.id });
    }
    for (const rule of task.allowedPaths ?? []) {
      pathsMayOverlap(rule, rule); // validate even when the task is the only writer
    }
    writable.set(task.id, task);
  }
  const ids = [...writable.keys()].sort(compareStrings);
  const edges: WriteSetConflictEdge[] = [];
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = i + 1; j < ids.length; j += 1) {
      const a = writable.get(ids[i]!)!;
      const b = writable.get(ids[j]!)!;
      const rules = overlappingRules(a.allowedPaths ?? [], b.allowedPaths ?? []);
      if (rules.length > 0) {
        edges.push({ taskA: a.id, taskB: b.id, overlappingRules: rules });
      }
    }
  }
  return edges;
}

/**
 * Create an empty initialized scheduler state (stateVersion 0). All config is
 * normalized through normalizeSchedulerConfig.
 */
export function createInitialSchedulerState(input: {
  repoDir: string;
  projectKey: string;
  config?: Partial<SchedulerConfig>;
}): SchedulerState {
  if (!isRecord(input)) throw new SchedulerCoreError('INVALID_CONFIG', 'initial state input must be an object');
  const repoDir = typeof input.repoDir === 'string' ? input.repoDir : '';
  const projectKey = typeof input.projectKey === 'string' ? input.projectKey : '';
  return {
    schemaVersion: 1,
    stateVersion: 0,
    activePolls: 0,
    repoDir,
    projectKey,
    config: normalizeSchedulerConfig(input.config),
    batchId: null,
    batchStatus: 'initialized',
    setupCommit: null,
    approvalRef: null,
    planPath: null,
    approvedPlanSha256: null,
    taskOrder: [],
    tasks: {},
    conflictEdges: [],
    escalations: {},
    appliedEventIds: {},
  };
}

function createTaskState(descriptor: SchedulerTaskDescriptor, at: string): SchedulerTaskState {
  return {
    descriptor,
    status: 'admitted',
    attempt: 0,
    mechanicalRetryCount: 0,
    reworkRound: 0,
    transientRetryCount: 0,
    continuationCount: 0,
    exhaustedModels: [],
    activeClaim: null,
    resumeSessionId: null,
    deliveryCommit: null,
    deliveryTree: null,
    receiptPath: null,
    auditConclusion: null,
    openEscalationId: null,
    quarantinedDispatches: [],
    lastErrorCode: null,
    lastErrorMessage: null,
    updatedAt: at,
    mechanicalCheckPassed: false,
  };
}

function requireTask(state: SchedulerState, taskId: string): SchedulerTaskState {
  const task = state.tasks[taskId];
  if (!task) throw new SchedulerCoreError('UNKNOWN_TASK', 'unknown task: ' + taskId, { taskId });
  return task;
}

function readTaskId(payload: Record<string, unknown>): string {
  const taskId = payload.taskId;
  if (!isNonEmptyString(taskId)) throw new SchedulerCoreError('INVALID_EVENT', 'event payload requires a non-empty string taskId');
  return taskId;
}

function readFindings(payload: Record<string, unknown>): Array<{ code: string; message: string }> {
  const raw = payload.findings;
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new SchedulerCoreError('INVALID_EVENT', 'findings must be an array');
  return raw.map((entry, index) => {
    if (!isRecord(entry) || typeof entry.code !== 'string' || typeof entry.message !== 'string') {
      throw new SchedulerCoreError('INVALID_EVENT', 'findings[' + index + '] must have string code and message');
    }
    return { code: entry.code, message: entry.message };
  });
}

function normalizeClaim(raw: unknown, state: SchedulerState, event: SchedulerEvent, fallbackId: string): SchedulerClaimState {
  const record = isRecord(raw) ? raw : {};
  const claimId = isNonEmptyString(record.claimId) ? record.claimId : fallbackId;
  const backend = isClaimBackend(record.backend) ? record.backend : 'synthetic-fixture';
  return {
    claimId,
    dispatchId: isNonEmptyString(record.dispatchId) ? record.dispatchId : claimId,
    ownerId: isNonEmptyString(record.ownerId) ? record.ownerId : 'unknown-owner',
    ownerPid:
      typeof record.ownerPid === 'number' && Number.isInteger(record.ownerPid) && record.ownerPid >= 0
        ? record.ownerPid
        : 0,
    workdir: typeof record.workdir === 'string' ? record.workdir : state.repoDir,
    acquiredAt: isNonEmptyString(record.acquiredAt) ? record.acquiredAt : event.at,
    leaseExpiresAt: isNonEmptyString(record.leaseExpiresAt) ? record.leaseExpiresAt : event.at,
    backend,
    profile: typeof record.profile === 'string' ? record.profile : 'default',
    modelHint: typeof record.modelHint === 'string' ? record.modelHint : null,
    sessionId: typeof record.sessionId === 'string' ? record.sessionId : null,
  };
}

function activeBuilders(state: SchedulerState): SchedulerTaskState[] {
  return Object.values(state.tasks).filter(
    (task) => isWritableRole(task.descriptor.role) && ACTIVE_BUILDER_STATUSES.includes(task.status),
  );
}

function dependenciesSatisfied(state: SchedulerState, descriptor: SchedulerTaskDescriptor): boolean {
  if (isAuditRole(descriptor.role)) {
    const targets = descriptor.auditTargets ?? [];
    if (targets.length === 0) return false;
    for (const target of targets) {
      const targetState = state.tasks[target];
      if (!targetState) return false;
      if (targetState.status !== 'builder_delivered') return false;
      if (targetState.mechanicalCheckPassed !== true) return false;
    }
    for (const dep of descriptor.dependsOn) {
      if (targets.includes(dep)) continue;
      if (state.tasks[dep]?.status !== 'completed') return false;
    }
    return true;
  }
  for (const dep of descriptor.dependsOn) {
    if (state.tasks[dep]?.status !== 'completed') return false;
  }
  return true;
}

function descriptorsConflict(
  left: SchedulerTaskDescriptor,
  right: SchedulerTaskDescriptor,
): { pathA: string; pathB: string; reason: string } | null {
  const rules = overlappingRules(left.allowedPaths ?? [], right.allowedPaths ?? []);
  return rules.length > 0 ? rules[0]! : null;
}

function conflictWithActive(state: SchedulerState, descriptor: SchedulerTaskDescriptor): string | null {
  if (!isWritableRole(descriptor.role)) return null;
  for (const task of activeBuilders(state)) {
    if (task.descriptor.id === descriptor.id) continue;
    const conflict = descriptorsConflict(task.descriptor, descriptor);
    if (conflict) {
      return task.descriptor.id + ':' + conflict.pathA + ' x ' + conflict.pathB + ' (' + conflict.reason + ')';
    }
  }
  return null;
}

function normalizeEscalationPacket(raw: unknown): EscalationPacket {
  if (!isRecord(raw)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation packet must be an object');
  if (raw.schemaVersion !== 1) throw new SchedulerCoreError('INVALID_EVENT', 'escalation schemaVersion must be 1');
  if (raw.kind !== SCHED_ESCALATION_KIND) throw new SchedulerCoreError('INVALID_EVENT', 'escalation kind must be ' + SCHED_ESCALATION_KIND);
  if (!isNonEmptyString(raw.escalationId)) throw new SchedulerCoreError('INVALID_EVENT', 'escalationId must be non-empty');
  if (!isNonEmptyString(raw.batchId)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation batchId must be non-empty');
  if (!isNonEmptyString(raw.taskId)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation taskId must be non-empty');
  if (!isEscalationTarget(raw.target)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation target is invalid');
  if (!isEscalationTrigger(raw.trigger)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation trigger is invalid');
  if (typeof raw.summary !== 'string') throw new SchedulerCoreError('INVALID_EVENT', 'escalation summary must be a string');
  const evidenceRefs = raw.evidenceRefs;
  if (!Array.isArray(evidenceRefs) || evidenceRefs.some((ref) => typeof ref !== 'string')) {
    throw new SchedulerCoreError('INVALID_EVENT', 'escalation evidenceRefs must be a string array');
  }
  const suggestedActions = raw.suggestedActions;
  if (!Array.isArray(suggestedActions)) {
    throw new SchedulerCoreError('INVALID_EVENT', 'escalation suggestedActions must be an array');
  }
  const actions: EscalationActionHint[] = suggestedActions.map((action, index) => {
    if (!isRecord(action) || !isEscalationActionCode(action.code) || typeof action.description !== 'string') {
      throw new SchedulerCoreError('INVALID_EVENT', 'escalation suggestedActions[' + index + '] is invalid');
    }
    return { code: action.code, description: action.description };
  });
  if (typeof raw.resumeCommandHint !== 'string') {
    throw new SchedulerCoreError('INVALID_EVENT', 'escalation resumeCommandHint must be a string');
  }
  if (!isNonEmptyString(raw.createdAt)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation createdAt must be non-empty');
  if (raw.status !== 'open' && raw.status !== 'resolved' && raw.status !== 'cancelled') {
    throw new SchedulerCoreError('INVALID_EVENT', 'escalation status is invalid');
  }
  if (raw.status !== 'open') {
    throw new SchedulerCoreError('INVALID_EVENT', 'an opened escalation packet must have status open');
  }
  return {
    schemaVersion: 1,
    kind: SCHED_ESCALATION_KIND,
    escalationId: raw.escalationId,
    batchId: raw.batchId,
    taskId: raw.taskId,
    target: raw.target,
    trigger: raw.trigger,
    summary: raw.summary,
    evidenceRefs: [...evidenceRefs] as string[],
    suggestedActions: actions,
    resumeCommandHint: raw.resumeCommandHint,
    createdAt: raw.createdAt,
    status: 'open',
  };
}

function readEscalationPacket(payload: Record<string, unknown>, state: SchedulerState, event: SchedulerEvent): EscalationPacket {
  if (isRecord(payload.escalation)) return normalizeEscalationPacket(payload.escalation);
  const escalationId = payload.escalationId ?? payload.id;
  if (!isNonEmptyString(escalationId)) {
    throw new SchedulerCoreError('INVALID_EVENT', 'escalation_opened payload requires escalation or flat fields');
  }
  const target = payload.target;
  const trigger = payload.trigger;
  const summary = payload.summary;
  if (!isEscalationTarget(target) || !isEscalationTrigger(trigger) || typeof summary !== 'string') {
    throw new SchedulerCoreError('INVALID_EVENT', 'escalation_opened flat payload requires target, trigger and summary');
  }
  const rawActions = payload.suggestedActions;
  const actions = Array.isArray(rawActions)
    ? rawActions.map((action, index) => {
        if (!isRecord(action) || !isEscalationActionCode(action.code) || typeof action.description !== 'string') {
          throw new SchedulerCoreError('INVALID_EVENT', 'suggestedActions[' + index + '] is invalid');
        }
        return { code: action.code, description: action.description };
      })
    : [];
  const rawRefs = payload.evidenceRefs;
  if (rawRefs !== undefined && (!Array.isArray(rawRefs) || rawRefs.some((ref) => typeof ref !== 'string'))) {
    throw new SchedulerCoreError('INVALID_EVENT', 'evidenceRefs must be a string array');
  }
  const batchId = isNonEmptyString(payload.batchId) ? payload.batchId : state.batchId ?? 'unknown-batch';
  const taskId = payload.taskId;
  if (!isNonEmptyString(taskId)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation_opened requires taskId');
  const createdAt = isNonEmptyString(payload.createdAt) ? payload.createdAt : event.at;
  return normalizeEscalationPacket(
    {
      schemaVersion: 1,
      kind: SCHED_ESCALATION_KIND,
      escalationId,
      batchId,
      taskId,
      target,
      trigger,
      summary,
      evidenceRefs: rawRefs ?? [],
      suggestedActions: actions,
      resumeCommandHint:
        typeof payload.resumeCommandHint === 'string'
          ? payload.resumeCommandHint
          : 'flow sched escalate --state-dir=<state-dir> --id=' + escalationId + ' --resolution=<resolution.json>',
      createdAt,
      status: 'open',
    },
  );
}

interface EscalationResolution {
  code: EscalationActionHint['code'];
  note: string;
  resolvedBy: string;
  resolvedAt: string;
  reworkBatchId?: string;
}

function normalizeResolution(raw: unknown): EscalationResolution {
  if (!isRecord(raw)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation resolution must be an object');
  if (!isEscalationActionCode(raw.code)) throw new SchedulerCoreError('INVALID_EVENT', 'resolution.code is invalid');
  if (!isNonEmptyString(raw.note)) throw new SchedulerCoreError('INVALID_EVENT', 'resolution.note must be a non-empty string');
  if (!isNonEmptyString(raw.resolvedBy)) throw new SchedulerCoreError('INVALID_EVENT', 'resolution.resolvedBy must be a non-empty string');
  if (!isNonEmptyString(raw.resolvedAt)) throw new SchedulerCoreError('INVALID_EVENT', 'resolution.resolvedAt must be a non-empty string');
  if (raw.reworkBatchId !== undefined && !isNonEmptyString(raw.reworkBatchId)) {
    throw new SchedulerCoreError('INVALID_EVENT', 'resolution.reworkBatchId must be a non-empty string when present');
  }
  return {
    code: raw.code,
    note: raw.note,
    resolvedBy: raw.resolvedBy,
    resolvedAt: raw.resolvedAt,
    ...(raw.reworkBatchId !== undefined ? { reworkBatchId: raw.reworkBatchId as string } : {}),
  };
}

function computeEscalationResolution(
  state: SchedulerState,
  escalation: EscalationPacket,
  resolution: EscalationResolution,
): { nextTaskStatus: SchedulerTaskStatus; nextBatchStatus: SchedulerBatchStatus; clearExhaustedModels: boolean } {
  requireTask(state, escalation.taskId);
  const others = Object.entries(state.tasks)
    .filter(([id]) => id !== escalation.taskId)
    .map(([, task]) => task.status);
  const othersSettled = others.every((status) => status === 'completed' || status === 'cancelled');
  const hasCompletedOther = others.some((status) => status === 'completed');
  switch (resolution.code) {
    case 'update_approval_and_plan':
      return { nextTaskStatus: 'admitted', nextBatchStatus: 'active', clearExhaustedModels: false };
    case 'fix_auth_and_resume':
      return { nextTaskStatus: 'admitted', nextBatchStatus: 'active', clearExhaustedModels: false };
    case 'topup_budget_and_resume':
      return { nextTaskStatus: 'admitted', nextBatchStatus: 'active', clearExhaustedModels: true };
    case 'supply_rework_package':
      return { nextTaskStatus: 'rework_pending', nextBatchStatus: 'active', clearExhaustedModels: false };
    case 'adopt_and_close':
      return {
        nextTaskStatus: 'completed',
        nextBatchStatus: othersSettled ? 'completed' : state.batchStatus,
        clearExhaustedModels: false,
      };
    case 'cancel_task':
      return {
        nextTaskStatus: 'cancelled',
        nextBatchStatus: othersSettled ? (hasCompletedOther ? 'completed' : 'cancelled') : state.batchStatus,
        clearExhaustedModels: false,
      };
    case 'manual_override':
      return { nextTaskStatus: 'admitted', nextBatchStatus: 'active', clearExhaustedModels: true };
    default:
      throw new SchedulerCoreError('INVALID_EVENT', 'unsupported escalation resolution code');
  }
}

/**
 * Validate that resolving the given open escalation is legal and report the
 * deterministic next task/batch statuses plus whether the exhausted-model pool
 * is cleared (true only for budget top-up / manual override).
 */
export function validateEscalationResolution(
  state: SchedulerState,
  escalationId: string,
  resolution: {
    code: EscalationActionHint['code'];
    note: string;
    resolvedBy: string;
    resolvedAt: string;
    reworkBatchId?: string;
  },
): { nextTaskStatus: SchedulerTaskStatus; nextBatchStatus: SchedulerBatchStatus; clearExhaustedModels: boolean } {
  const escalation = state.escalations[escalationId];
  if (!escalation) {
    throw new SchedulerCoreError('UNKNOWN_ESCALATION', 'unknown escalation: ' + escalationId, { escalationId });
  }
  if (escalation.status !== 'open') {
    throw new SchedulerCoreError('INVALID_TRANSITION', 'escalation is not open: ' + escalationId, { escalationId });
  }
  const normalized = normalizeResolution(resolution);
  return computeEscalationResolution(state, escalation, normalized);
}

function settleBatchIfTerminal(state: SchedulerState): void {
  const statuses = Object.values(state.tasks).map((task) => task.status);
  if (statuses.length === 0) return;
  if (statuses.every((status) => status === 'completed' || status === 'cancelled')) {
    state.batchStatus = statuses.some((status) => status === 'completed') ? 'completed' : 'cancelled';
  }
}

/**
 * Apply one scheduler event immutably. Validates schema, eventId idempotency
 * (same payload digest -> unchanged state; different digest -> EVENT_CONFLICT),
 * seq === stateVersion + 1, stateVersion === seq, legal state transitions and
 * write-set exclusivity at claim time.
 *
 * Payload conventions (all plain JSON):
 * - scheduler_initialized: { repoDir?, projectKey?, config? }
 * - batch_enqueued: { manifest, tasks }
 * - task_claimed: { taskId, claim? } (flat claim fields also accepted)
 * - dispatch_started: { taskId, dispatchId? }
 * - builder_delivered: { taskId, deliveryCommit?, deliveryTree?, receiptPath? }
 * - mechanical_check_passed / mechanical_check_failed: { taskId, findings? }
 * - quota_exhausted: { taskId, model?, switchModelTo?, exhaustedModel? }
 * - auth_failed: { taskId, message? }
 * - resume_scheduled / transient_failure_requeued: { taskId, sessionId? }
 * - auditor_started: { taskId }
 * - audit_delivered: { taskId, auditConclusion }
 * - escalation_opened: { escalation } (flat fields also accepted)
 * - escalation_resolved: { escalationId, resolution }
 * - claim_revoked / redline_violation / task_completed / task_cancelled: { taskId }
 * - late_artifact_quarantined: { taskId, dispatchId | artifactId | id }
 * - batch_paused_budget / batch_cancelled: { reason? }
 */
export function applySchedulerEvent(state: SchedulerState, event: SchedulerEvent): SchedulerState {
  if (!isRecord(event)) throw new SchedulerCoreError('INVALID_EVENT', 'event must be an object');
  if (event.schemaVersion !== SCHED_SCHEMA_VERSION) {
    throw new SchedulerCoreError('INVALID_EVENT', 'event schemaVersion must be 1');
  }
  if (!isNonEmptyString(event.eventId)) throw new SchedulerCoreError('INVALID_EVENT', 'eventId must be a non-empty string');
  if (typeof event.seq !== 'number' || !Number.isInteger(event.seq) || event.seq < 1) {
    throw new SchedulerCoreError('INVALID_EVENT', 'event seq must be a positive integer');
  }
  if (event.stateVersion !== event.seq) {
    throw new SchedulerCoreError('EVENT_SEQ_MISMATCH', 'event stateVersion must equal seq', { seq: event.seq, stateVersion: event.stateVersion });
  }
  if (!isNonEmptyString(event.at)) throw new SchedulerCoreError('INVALID_EVENT', 'event at must be a non-empty timestamp string');
  if (!isNonEmptyString(event.type) || !(SCHEDULER_EVENT_TYPES as readonly string[]).includes(event.type)) {
    throw new SchedulerCoreError('INVALID_EVENT', 'unknown scheduler event type: ' + String(event.type));
  }
  if (!isRecord(event.payload)) throw new SchedulerCoreError('INVALID_EVENT', 'event payload must be an object');

  const digest = payloadDigest(event.payload);
  const previousDigest = state.appliedEventIds[event.eventId];
  if (previousDigest !== undefined) {
    if (previousDigest === digest) return state;
    throw new SchedulerCoreError('EVENT_CONFLICT', 'eventId was already applied with a different payload: ' + event.eventId, {
      eventId: event.eventId,
    });
  }
  if (event.seq !== state.stateVersion + 1) {
    throw new SchedulerCoreError(
      'EVENT_SEQ_MISMATCH',
      'event seq ' + event.seq + ' does not follow stateVersion ' + state.stateVersion,
      { expected: state.stateVersion + 1, actual: event.seq },
    );
  }

  const next = deepClone(state);
  const payload = event.payload;

  const transitionError = (message: string, taskId?: string): never => {
    throw new SchedulerCoreError('INVALID_TRANSITION', message, taskId === undefined ? undefined : { taskId });
  };

  switch (event.type) {
    case 'scheduler_initialized': {
      if (state.stateVersion !== 0) transitionError('scheduler_initialized must be the first event');
      if (payload.config !== undefined) {
        if (!isRecord(payload.config)) throw new SchedulerCoreError('INVALID_EVENT', 'scheduler_initialized config must be an object');
        next.config = normalizeSchedulerConfig(payload.config as Partial<SchedulerConfig>);
      }
      if (isNonEmptyString(payload.repoDir)) next.repoDir = payload.repoDir;
      if (isNonEmptyString(payload.projectKey)) next.projectKey = payload.projectKey;
      break;
    }
    case 'batch_enqueued': {
      if (state.batchId !== null || state.taskOrder.length > 0) {
        transitionError('batch_enqueued requires a fresh state with no existing batch');
      }
      const manifest = parseEnqueueManifest(payload.manifest);
      if (!Array.isArray(payload.tasks)) throw new SchedulerCoreError('INVALID_EVENT', 'batch_enqueued payload.tasks must be an array');
      const descriptors = payload.tasks.map((task) => normalizeTaskDescriptor(task));
      const descriptorIds = new Set<string>();
      for (const descriptor of descriptors) {
        if (descriptorIds.has(descriptor.id)) {
          throw new SchedulerCoreError('INVALID_MANIFEST', 'duplicate task descriptor id: ' + descriptor.id);
        }
        descriptorIds.add(descriptor.id);
      }
      if (descriptors.length !== manifest.taskIds.length) {
        throw new SchedulerCoreError('INVALID_MANIFEST', 'batch_enqueued descriptors must match manifest.taskIds exactly');
      }
      for (const id of manifest.taskIds) {
        if (!descriptorIds.has(id)) {
          throw new SchedulerCoreError('INVALID_MANIFEST', 'batch_enqueued is missing descriptor for ' + id, { taskId: id });
        }
      }
      for (const id of descriptorIds) {
        if (!manifest.taskIds.includes(id)) {
          throw new SchedulerCoreError('INVALID_MANIFEST', 'batch_enqueued has an extra descriptor for ' + id, { taskId: id });
        }
      }
      validateBatchGraphAndCoverage(descriptors, manifest.auditPairs);
      const conflictEdges = detectWriteSetConflicts(descriptors);
      const pairTargets = new Map<string, string[]>();
      for (const pair of manifest.auditPairs) {
        const targets = pairTargets.get(pair.auditorTaskId) ?? [];
        for (const target of pair.targetTaskIds) if (!targets.includes(target)) targets.push(target);
        pairTargets.set(pair.auditorTaskId, targets);
      }
      const normalized = descriptors.map((descriptor) => {
        if (!isAuditRole(descriptor.role)) return descriptor;
        const extra = pairTargets.get(descriptor.id) ?? [];
        if (extra.length === 0) return descriptor;
        const merged = [...(descriptor.auditTargets ?? [])];
        for (const target of extra) if (!merged.includes(target)) merged.push(target);
        return { ...descriptor, auditTargets: merged };
      });
      next.batchId = manifest.batchId;
      next.batchStatus = 'active';
      next.setupCommit = manifest.setupCommit;
      next.approvalRef = manifest.approvalRef;
      next.planPath = manifest.planPath;
      next.approvedPlanSha256 = manifest.approvedPlanSha256;
      next.taskOrder = [...manifest.taskIds];
      next.tasks = {};
      for (const id of manifest.taskIds) {
        const descriptor = normalized.find((entry) => entry.id === id)!;
        next.tasks[id] = createTaskState(deepClone(descriptor), event.at);
      }
      next.conflictEdges = conflictEdges;
      if (state.stateVersion === 0 && isRecord(payload.config)) {
        next.config = normalizeSchedulerConfig(payload.config as Partial<SchedulerConfig>);
      }
      if (next.repoDir === '' && isNonEmptyString(payload.repoDir)) next.repoDir = payload.repoDir;
      if (next.projectKey === '' && isNonEmptyString(payload.projectKey)) next.projectKey = payload.projectKey;
      break;
    }
    case 'task_claimed': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (state.batchStatus !== 'active') transitionError('task_claimed requires batchStatus active', taskId);
      if (!CLAIMABLE_STATUSES.includes(task.status)) {
        transitionError('task ' + taskId + ' cannot be claimed from status ' + task.status, taskId);
      }
      if (task.activeClaim !== null) transitionError('task ' + taskId + ' already has an active claim', taskId);
      if (!dependenciesSatisfied(state, task.descriptor)) {
        transitionError('dependencies of task ' + taskId + ' are not satisfied', taskId);
      }
      if (isWritableRole(task.descriptor.role)) {
        if (activeBuilders(state).length >= state.config.maxParallelBuilders) {
          transitionError('maxParallelBuilders limit reached', taskId);
        }
        const conflict = conflictWithActive(state, task.descriptor);
        if (conflict !== null) {
          throw new SchedulerCoreError('WRITE_SET_CONFLICT', 'task ' + taskId + ' conflicts with an active builder: ' + conflict, {
            taskId,
            conflict,
          });
        }
      }
      const rawClaim = isRecord(payload.claim)
        ? payload.claim
        : isRecord(payload.claimData)
          ? payload.claimData
          : isNonEmptyString(payload.claimId)
            ? payload
            : undefined;
      task.activeClaim = normalizeClaim(rawClaim, state, event, 'claim-' + event.eventId);
      task.status = 'claimed';
      task.updatedAt = event.at;
      break;
    }
    case 'dispatch_started': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (task.status !== 'claimed') transitionError('dispatch_started requires claimed status', taskId);
      task.status = isAuditRole(task.descriptor.role) ? 'running_auditor' : 'running_builder';
      task.attempt += 1;
      task.updatedAt = event.at;
      if (isNonEmptyString(payload.dispatchId) && task.activeClaim) {
        task.activeClaim = { ...task.activeClaim, dispatchId: payload.dispatchId };
      }
      break;
    }
    case 'builder_delivered': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (task.status !== 'running_builder' && task.status !== 'resume_pending') {
        transitionError('builder_delivered requires running_builder or resume_pending', taskId);
      }
      const commit = payload.deliveryCommit ?? payload.commit;
      const tree = payload.deliveryTree ?? payload.tree;
      const receipt = payload.receiptPath;
      if (commit !== undefined) {
        if (commit !== null && typeof commit !== 'string') throw new SchedulerCoreError('INVALID_EVENT', 'deliveryCommit must be string or null');
        task.deliveryCommit = commit;
      }
      if (tree !== undefined) {
        if (tree !== null && typeof tree !== 'string') throw new SchedulerCoreError('INVALID_EVENT', 'deliveryTree must be string or null');
        task.deliveryTree = tree;
      }
      if (receipt !== undefined) {
        if (receipt !== null && typeof receipt !== 'string') throw new SchedulerCoreError('INVALID_EVENT', 'receiptPath must be string or null');
        task.receiptPath = receipt;
      }
      task.status = 'builder_delivered';
      task.mechanicalCheckPassed = false;
      task.activeClaim = null;
      task.resumeSessionId = null;
      task.lastErrorCode = null;
      task.lastErrorMessage = null;
      task.updatedAt = event.at;
      break;
    }
    case 'mechanical_check_passed': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (task.status !== 'builder_delivered' && task.status !== 'preflight_checking') {
        transitionError('mechanical_check_passed requires builder_delivered', taskId);
      }
      if (task.mechanicalCheckPassed === true) transitionError('mechanical check already passed for ' + taskId, taskId);
      task.status = 'builder_delivered';
      task.mechanicalCheckPassed = true;
      task.lastErrorCode = null;
      task.lastErrorMessage = null;
      task.updatedAt = event.at;
      break;
    }
    case 'mechanical_check_failed': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (task.status !== 'builder_delivered' && task.status !== 'preflight_checking') {
        transitionError('mechanical_check_failed requires builder_delivered', taskId);
      }
      const findings = readFindings(payload);
      task.mechanicalRetryCount += 1;
      task.mechanicalCheckPassed = false;
      task.lastErrorCode = findings[0]?.code ?? 'MECHANICAL_CHECK_FAILED';
      task.lastErrorMessage = findings[0]?.message ?? null;
      task.activeClaim = null;
      task.status = task.mechanicalRetryCount > state.config.maxMechanicalRetries ? 'escalated_lead' : 'rework_pending';
      task.updatedAt = event.at;
      break;
    }
    case 'quota_exhausted': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (!['claimed', 'running_builder', 'running_auditor', 'resume_pending'].includes(task.status)) {
        transitionError('quota_exhausted is not legal from status ' + task.status, taskId);
      }
      const models = [...task.exhaustedModels];
      const candidates = [payload.exhaustedModel, payload.model, payload.fromModel];
      if (Array.isArray(payload.exhaustedModels)) candidates.push(...payload.exhaustedModels);
      for (const candidate of candidates) {
        if (isNonEmptyString(candidate) && !models.includes(candidate)) models.push(candidate);
      }
      task.exhaustedModels = models;
      const switchModelTo = payload.switchModelTo ?? payload.nextModel;
      task.status = isNonEmptyString(switchModelTo) ? 'admitted' : 'escalated_user';
      task.activeClaim = null;
      task.lastErrorCode = 'QUOTA_EXHAUSTED';
      task.lastErrorMessage = typeof payload.message === 'string' ? payload.message : null;
      task.updatedAt = event.at;
      break;
    }
    case 'auth_failed': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (!['claimed', 'running_builder', 'running_auditor', 'resume_pending'].includes(task.status)) {
        transitionError('auth_failed is not legal from status ' + task.status, taskId);
      }
      task.status = 'escalated_user';
      task.activeClaim = null;
      task.lastErrorCode = 'AUTH_FAILED';
      task.lastErrorMessage = typeof payload.message === 'string' ? payload.message : null;
      task.updatedAt = event.at;
      break;
    }
    case 'resume_scheduled': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (!['claimed', 'running_builder', 'running_auditor', 'resume_pending'].includes(task.status)) {
        transitionError('resume_scheduled is not legal from status ' + task.status, taskId);
      }
      if (isNonEmptyString(payload.sessionId)) task.resumeSessionId = payload.sessionId;
      task.continuationCount += 1;
      task.status = 'resume_pending';
      task.activeClaim = null;
      task.updatedAt = event.at;
      break;
    }
    case 'transient_failure_requeued': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (!['claimed', 'running_builder', 'running_auditor', 'resume_pending'].includes(task.status)) {
        transitionError('transient_failure_requeued is not legal from status ' + task.status, taskId);
      }
      task.transientRetryCount += 1;
      task.activeClaim = null;
      task.lastErrorCode = 'TRANSIENT_FAILURE';
      task.lastErrorMessage = typeof payload.message === 'string' ? payload.message : null;
      if (isNonEmptyString(payload.sessionId)) {
        task.resumeSessionId = payload.sessionId;
        task.status = 'resume_pending';
      } else {
        task.status = 'admitted';
      }
      task.updatedAt = event.at;
      break;
    }
    case 'auditor_started': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (!isAuditRole(task.descriptor.role)) transitionError('auditor_started requires an auditor/reviewer task', taskId);
      if (task.status !== 'claimed') transitionError('auditor_started requires claimed status', taskId);
      task.status = 'running_auditor';
      task.attempt += 1;
      task.updatedAt = event.at;
      break;
    }
    case 'audit_delivered': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      const conclusion = payload.auditConclusion ?? payload.conclusion ?? payload.reviewConclusion;
      if (conclusion !== undefined && conclusion !== null && !isAuditConclusion(conclusion)) {
        throw new SchedulerCoreError('INVALID_EVENT', 'audit_delivered conclusion is invalid');
      }
      if (task.status !== 'running_auditor') transitionError('audit_delivered requires running_auditor', taskId);
      task.auditConclusion = conclusion === undefined || conclusion === null ? null : (conclusion as SchedulerTaskState['auditConclusion']);
      task.status = 'audit_delivered';
      task.activeClaim = null;
      task.updatedAt = event.at;
      break;
    }
    case 'escalation_opened': {
      const packet = readEscalationPacket(payload, state, event);
      if (next.escalations[packet.escalationId]) {
        throw new SchedulerCoreError('EVENT_CONFLICT', 'escalation already exists: ' + packet.escalationId, {
          escalationId: packet.escalationId,
        });
      }
      const task = requireTask(next, packet.taskId);
      if (task.status === 'completed' || task.status === 'cancelled') {
        transitionError('cannot open an escalation for a terminal task', task.descriptor.id);
      }
      next.escalations[packet.escalationId] = deepClone(packet);
      task.openEscalationId = packet.escalationId;
      task.activeClaim = null;
      if (packet.trigger === 'lead_adoption_required') {
        task.status = 'awaiting_lead_adoption';
      } else if (packet.target === 'planner') {
        task.status = 'escalated_planner';
      } else if (packet.target === 'lead') {
        task.status = 'escalated_lead';
      } else {
        task.status = 'escalated_user';
      }
      task.updatedAt = event.at;
      if (packet.trigger === 'budget_denied_or_exhausted' && next.batchId !== null) {
        next.batchStatus = 'paused_budget';
      }
      if (packet.trigger === 'lead_adoption_required' && next.batchId !== null) {
        const statuses = Object.values(next.tasks).map((entry) => entry.status);
        if (statuses.every((status) => status === 'completed' || status === 'cancelled' || status === 'awaiting_lead_adoption')) {
          next.batchStatus = 'awaiting_lead_adoption';
        }
      }
      break;
    }
    case 'escalation_resolved': {
      const escalationId = payload.escalationId ?? payload.id;
      if (!isNonEmptyString(escalationId)) throw new SchedulerCoreError('INVALID_EVENT', 'escalation_resolved requires escalationId');
      const escalation = next.escalations[escalationId];
      if (!escalation) {
        throw new SchedulerCoreError('UNKNOWN_ESCALATION', 'unknown escalation: ' + escalationId, { escalationId });
      }
      if (escalation.status !== 'open') transitionError('escalation is not open: ' + escalationId);
      const resolution = normalizeResolution(isRecord(payload.resolution) ? payload.resolution : payload);
      const outcome = computeEscalationResolution(next, escalation, resolution);
      const task = requireTask(next, escalation.taskId);
      escalation.status = 'resolved';
      escalation.resolution = { ...resolution };
      if (
        resolution.code === 'supply_rework_package' &&
        typeof resolution.reworkBatchId === 'string' &&
        resolution.reworkBatchId.trim().length > 0
      ) {
        task.reworkRound += 1;
      }
      task.status = outcome.nextTaskStatus;
      task.openEscalationId = null;
      if (outcome.clearExhaustedModels) task.exhaustedModels = [];
      if (task.status === 'completed' || task.status === 'cancelled') task.activeClaim = null;
      task.updatedAt = event.at;
      next.batchStatus = outcome.nextBatchStatus;
      if (task.status === 'completed' || task.status === 'cancelled') settleBatchIfTerminal(next);
      break;
    }
    case 'claim_revoked': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (!['claimed', 'running_builder', 'running_auditor', 'resume_pending'].includes(task.status)) {
        transitionError('claim_revoked is not legal from status ' + task.status, taskId);
      }
      task.activeClaim = null;
      task.status = task.resumeSessionId !== null ? 'resume_pending' : 'admitted';
      task.updatedAt = event.at;
      break;
    }
    case 'process_reaped': {
      if (payload.taskId !== undefined) {
        const task = requireTask(next, readTaskId(payload));
        task.updatedAt = event.at;
      }
      break;
    }
    case 'worktree_frozen': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      task.updatedAt = event.at;
      break;
    }
    case 'late_artifact_quarantined': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      const identifier = payload.dispatchId ?? payload.artifactId ?? payload.id ?? payload.source;
      if (!isNonEmptyString(identifier)) {
        throw new SchedulerCoreError('INVALID_EVENT', 'late_artifact_quarantined requires a dispatchId, artifactId or id');
      }
      if (!task.quarantinedDispatches.includes(identifier)) task.quarantinedDispatches.push(identifier);
      task.updatedAt = event.at;
      break;
    }
    case 'batch_paused_budget': {
      if (next.batchId === null) transitionError('batch_paused_budget requires an enqueued batch');
      if (next.batchStatus === 'completed' || next.batchStatus === 'cancelled') {
        transitionError('cannot pause a terminal batch');
      }
      next.batchStatus = 'paused_budget';
      break;
    }
    case 'redline_violation': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (task.status === 'completed' || task.status === 'cancelled') {
        transitionError('redline_violation cannot hit a terminal task', taskId);
      }
      task.status = 'escalated_lead';
      task.activeClaim = null;
      task.lastErrorCode = isNonEmptyString(payload.code) ? payload.code : 'REDLINE_VIOLATION';
      task.lastErrorMessage = isNonEmptyString(payload.message) ? payload.message : null;
      task.updatedAt = event.at;
      break;
    }
    case 'task_completed': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (task.status !== 'awaiting_lead_adoption') {
        transitionError('task_completed requires awaiting_lead_adoption (audit_delivered cannot jump to completed)', taskId);
      }
      task.status = 'completed';
      task.activeClaim = null;
      task.updatedAt = event.at;
      settleBatchIfTerminal(next);
      break;
    }
    case 'task_cancelled': {
      const taskId = readTaskId(payload);
      const task = requireTask(next, taskId);
      if (task.status === 'completed' || task.status === 'cancelled') {
        transitionError('task ' + taskId + ' is already terminal', taskId);
      }
      task.status = 'cancelled';
      task.activeClaim = null;
      task.updatedAt = event.at;
      settleBatchIfTerminal(next);
      break;
    }
    case 'batch_cancelled': {
      if (next.batchId === null) transitionError('batch_cancelled requires an enqueued batch');
      if (next.batchStatus === 'cancelled' || next.batchStatus === 'completed') {
        transitionError('batch is already terminal');
      }
      next.batchStatus = 'cancelled';
      for (const task of Object.values(next.tasks)) {
        if (task.status !== 'completed' && task.status !== 'cancelled') {
          task.status = 'cancelled';
          task.activeClaim = null;
          task.updatedAt = event.at;
        }
      }
      break;
    }
    default: {
      throw new SchedulerCoreError('INVALID_EVENT', 'unknown scheduler event type');
    }
  }

  next.stateVersion = event.seq;
  next.appliedEventIds[event.eventId] = digest;
  return next;
}

/**
 * Replay a contiguous event list from a fresh initial state. The first event
 * may be scheduler_initialized carrying repoDir/projectKey/config; otherwise
 * defaults are used. The result for identical input is byte-for-byte identical.
 */
export function replaySchedulerEvents(events: readonly SchedulerEvent[]): SchedulerState {
  if (!Array.isArray(events)) throw new SchedulerCoreError('INVALID_EVENT', 'events must be an array');
  let state: SchedulerState;
  const first = events[0];
  if (first && isRecord(first) && first.type === 'scheduler_initialized' && isRecord(first.payload)) {
    const repoDir = typeof first.payload.repoDir === 'string' ? first.payload.repoDir : '';
    const projectKey = typeof first.payload.projectKey === 'string' ? first.payload.projectKey : '';
    const config = isRecord(first.payload.config) ? (first.payload.config as Partial<SchedulerConfig>) : undefined;
    state = createInitialSchedulerState({ repoDir, projectKey, ...(config !== undefined ? { config } : {}) });
  } else {
    state = createInitialSchedulerState({ repoDir: '', projectKey: '' });
  }
  for (const event of events) {
    state = applySchedulerEvent(state, event);
  }
  return state;
}

/**
 * Deterministically select the next claimable task descriptors in taskOrder.
 * Rules: batchStatus active; builders obey maxParallelBuilders; builder
 * dependencies must be completed; auditor targets must be builder_delivered
 * with mechanical preflight passed; writable candidates must not overlap the
 * write set of active builders or of tasks already selected in this round.
 * Auditors/reviewers are read-only and do not consume builder slots.
 */
export function selectNextClaimableTasks(state: SchedulerState): SchedulerTaskDescriptor[] {
  if (state.batchStatus !== 'active' || state.batchId === null) return [];
  const selected: SchedulerTaskDescriptor[] = [];
  const selectedBuilders: SchedulerTaskDescriptor[] = [];
  let builderCount = activeBuilders(state).length;
  const activeWritable = activeBuilders(state).map((task) => task.descriptor);
  for (const id of state.taskOrder) {
    const task = state.tasks[id];
    if (!task) continue;
    if (!CLAIMABLE_STATUSES.includes(task.status)) continue;
    if (task.activeClaim !== null) continue;
    const descriptor = task.descriptor;
    if (!dependenciesSatisfied(state, descriptor)) continue;
    if (isWritableRole(descriptor.role)) {
      if (builderCount >= state.config.maxParallelBuilders) continue;
      let blocked = false;
      for (const active of activeWritable) {
        if (descriptorsConflict(active, descriptor) !== null) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      for (const earlier of selectedBuilders) {
        if (descriptorsConflict(earlier, descriptor) !== null) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      builderCount += 1;
      selectedBuilders.push(descriptor);
    }
    selected.push(descriptor);
  }
  return selected;
}
