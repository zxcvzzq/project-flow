/**
 * PF-SCHED-CORE-01: 12-class deterministic dispatch feedback classifier and
 * routing table. Pure and offline: no filesystem, no child process, no network,
 * no clock reads, no timers and no console output.
 *
 * Reuses src/core/models.ts classifyFailure for auth/quota classification and
 * src/core/run-continue.ts decide() for output_truncated; no rule is duplicated.
 */
import { DEFAULT_AUTH_PATTERNS, DEFAULT_QUOTA_PATTERNS, classifyFailure } from './models.ts';
import { decide } from './run-continue.ts';
import type { ContinueDecision, RunContinueState, RunObservation } from './run-continue.ts';
import { SCHED_ESCALATION_KIND, SchedulerCoreError } from './scheduler.ts';
import type {
  EscalationActionHint,
  EscalationPacket,
  EscalationTarget,
  EscalationTrigger,
  SchedulerBatchStatus,
  SchedulerRole,
  SchedulerState,
  SchedulerTaskStatus,
} from './scheduler.ts';

export { validateEscalationResolution } from './scheduler.ts';

export type FeedbackKind =
  | 'builder_delivered_ok'
  | 'mechanical_check_failed'
  | 'quota_exhausted'
  | 'auth_failed'
  | 'output_truncated'
  | 'timeout_or_transient_network'
  | 'audit_accepted'
  | 'audit_changes_requested_in_scope'
  | 'scope_ambiguous_or_change_required'
  | 'audit_blocked'
  | 'budget_denied_or_exhausted'
  | 'write_boundary_or_redline_violation';

export type RouteTarget =
  | 'auditor'
  | 'builder'
  | 'model_router'
  | 'same_executor_resume'
  | 'planner'
  | 'lead'
  | 'user';

export interface DispatchFeedbackInput {
  taskId: string;
  dispatchId: string;
  at: string;
  role: SchedulerRole;
  exitCode: number | null;
  timedOut?: boolean;
  networkError?: boolean;
  stdoutSnippet?: string;
  stderrSnippet?: string;
  quotaPatterns?: readonly string[];
  authPatterns?: readonly string[];
  deliveryCommit?: string | null;
  deliveryTree?: string | null;
  receiptPath?: string | null;
  mechanicalCheck?: { ok: boolean; findings: Array<{ code: string; message: string }> } | null;
  auditConclusion?: 'ACCEPTED_WITH_LIMITATION' | 'CHANGES_REQUESTED' | 'BLOCKED' | null;
  auditFindings?: Array<{ severity: string; message: string }>;
  scopeAmbiguousReason?: string | null;
  budgetDenied?: { code: string; message: string } | null;
  redlineViolation?: { code: string; message: string; changedPaths?: string[] } | null;
  runContinueState?: RunContinueState | null;
  runContinueObservation?: RunObservation | null;
  availableFallbackModels?: readonly string[];
  evidenceRefs?: readonly string[];
  stateDirHint?: string;
}

export interface RoutingDecision {
  feedbackKind: FeedbackKind;
  routeTarget: RouteTarget;
  nextTaskStatus: SchedulerTaskStatus;
  nextBatchStatus: SchedulerBatchStatus;
  switchModelTo: string | null;
  resumeSessionId: string | null;
  reworkFindings?: Array<{ code: string; message: string }>;
  escalation: EscalationPacket | null;
  pauseBatch: boolean;
  isolateWorktree: boolean;
  reason: string;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function failureText(input: DispatchFeedbackInput): string {
  return [input.stdoutSnippet ?? '', input.stderrSnippet ?? ''].join('\n');
}

/**
 * Classify one dispatch feedback with strict high-risk-first priority:
 * redline > budget > scope ambiguity > auth > quota > run-continue truncation
 * > timeout/network > auditor conclusion > mechanical check failure >
 * delivered ok > remaining abnormal exit (transient).
 *
 * Auth is checked with classifyFailure using an empty quota pattern list first
 * so auth outranks quota per the frozen priority table, then quota is checked
 * with the full shared classifier. No independent regex is introduced here.
 */
export function classifyDispatchFeedback(input: DispatchFeedbackInput): {
  kind: FeedbackKind;
  reason: string;
  continueDecision?: ContinueDecision;
} {
  if (input.redlineViolation) {
    return {
      kind: 'write_boundary_or_redline_violation',
      reason: 'redlineViolation: ' + input.redlineViolation.code + ': ' + input.redlineViolation.message,
    };
  }
  if (input.budgetDenied) {
    return {
      kind: 'budget_denied_or_exhausted',
      reason: 'budgetDenied: ' + input.budgetDenied.code + ': ' + input.budgetDenied.message,
    };
  }
  if (isNonEmptyString(input.scopeAmbiguousReason)) {
    return { kind: 'scope_ambiguous_or_change_required', reason: 'scopeAmbiguousReason: ' + input.scopeAmbiguousReason };
  }
  const text = failureText(input);
  const quotaPatterns = input.quotaPatterns ?? DEFAULT_QUOTA_PATTERNS;
  const authPatterns = input.authPatterns ?? DEFAULT_AUTH_PATTERNS;
  const authOnly = classifyFailure(text, { maxAttempts: 1, quotaPatterns: [], authPatterns: [...authPatterns] });
  if (authOnly === 'auth') {
    return { kind: 'auth_failed', reason: 'models.classifyFailure returned auth (no model switch allowed)' };
  }
  const failure = classifyFailure(text, {
    maxAttempts: 1,
    quotaPatterns: [...quotaPatterns],
    authPatterns: [...authPatterns],
  });
  if (failure === 'quota') {
    return { kind: 'quota_exhausted', reason: 'models.classifyFailure returned quota' };
  }
  if (input.runContinueState !== undefined && input.runContinueState !== null &&
      input.runContinueObservation !== undefined && input.runContinueObservation !== null) {
    const decision = decide(input.runContinueState, input.runContinueObservation);
    if (decision.classification === 'output_truncated') {
      return {
        kind: 'output_truncated',
        reason: 'run-continue decide: ' + decision.reason + ' (' + decision.action + ')',
        continueDecision: decision,
      };
    }
  }
  if (input.timedOut === true || input.networkError === true) {
    return { kind: 'timeout_or_transient_network', reason: 'timedOut or networkError observed' };
  }
  if (input.role === 'auditor' || input.role === 'reviewer') {
    if (input.auditConclusion === 'ACCEPTED_WITH_LIMITATION') {
      return { kind: 'audit_accepted', reason: 'audit conclusion ACCEPTED_WITH_LIMITATION' };
    }
    if (input.auditConclusion === 'CHANGES_REQUESTED') {
      return { kind: 'audit_changes_requested_in_scope', reason: 'audit conclusion CHANGES_REQUESTED' };
    }
    if (input.auditConclusion === 'BLOCKED') {
      return { kind: 'audit_blocked', reason: 'audit conclusion BLOCKED' };
    }
    return { kind: 'audit_blocked', reason: 'audit conclusion missing or unknown; fail closed as audit_blocked' };
  }
  if (input.mechanicalCheck !== undefined && input.mechanicalCheck !== null && input.mechanicalCheck.ok === false) {
    return { kind: 'mechanical_check_failed', reason: 'mechanicalCheck.ok is false' };
  }
  if (input.exitCode === 0 && input.deliveryCommit !== undefined && input.deliveryCommit !== null &&
      input.mechanicalCheck?.ok === true) {
    return { kind: 'builder_delivered_ok', reason: 'exit 0 with delivery commit and passing mechanical check' };
  }
  return { kind: 'timeout_or_transient_network', reason: 'unclassified abnormal exit; bounded transient retry applies' };
}

const ACTION_DESCRIPTIONS: Record<EscalationActionHint['code'], string> = {
  supply_rework_package: 'Planner drafts the rework task package and audit pair; lead freezes and re-enqueues it.',
  update_approval_and_plan: 'Update the approval/plan boundary, then re-enqueue the corrected task.',
  fix_auth_and_resume: 'Fix the executor login or key, then resume the batch.',
  topup_budget_and_resume: 'Top up or extend the budget, then resume the batch.',
  adopt_and_close: 'Lead reviews the acceptance evidence and explicitly adopts or closes the task.',
  cancel_task: 'Cancel the task after recording the reason.',
  manual_override: 'Lead manually inspects the evidence and decides the next step.',
};

function hints(...codes: EscalationActionHint['code'][]): EscalationActionHint[] {
  return codes.map((code) => ({ code, description: ACTION_DESCRIPTIONS[code] }));
}

/**
 * Deterministic escalation packet factory. The escalation id is derived from
 * batchId, taskId, trigger and seqHint; createdAt is supplied by the caller.
 * No wall-clock read occurs here.
 */
export function buildEscalationPacket(input: {
  batchId: string;
  taskId: string;
  target: EscalationTarget;
  trigger: EscalationTrigger;
  summary: string;
  evidenceRefs: readonly string[];
  suggestedActions: readonly EscalationActionHint[];
  stateDirHint?: string;
  createdAt: string;
  seqHint?: number;
}): EscalationPacket {
  if (!isNonEmptyString(input.batchId) || !isNonEmptyString(input.taskId) || !isNonEmptyString(input.summary) ||
      !isNonEmptyString(input.createdAt)) {
    throw new SchedulerCoreError('INVALID_EVENT', 'buildEscalationPacket requires non-empty batchId, taskId, summary and createdAt');
  }
  const seqHint = typeof input.seqHint === 'number' && Number.isInteger(input.seqHint) && input.seqHint >= 0 ? input.seqHint : 1;
  const escalationId = 'esc-' + input.batchId + '-' + input.taskId + '-' + input.trigger + '-' + String(seqHint);
  const stateDir = input.stateDirHint ?? '<state-dir>';
  return {
    schemaVersion: 1,
    kind: SCHED_ESCALATION_KIND,
    escalationId,
    batchId: input.batchId,
    taskId: input.taskId,
    target: input.target,
    trigger: input.trigger,
    summary: input.summary,
    evidenceRefs: [...input.evidenceRefs],
    suggestedActions: input.suggestedActions.map((action) => ({ code: action.code, description: action.description })),
    resumeCommandHint:
      'flow sched escalate --state-dir=' + stateDir + ' --id=' + escalationId + ' --resolution=<resolution.json>',
    createdAt: input.createdAt,
    status: 'open',
  };
}

function escalationFor(
  state: SchedulerState,
  input: DispatchFeedbackInput,
  target: EscalationTarget,
  trigger: EscalationTrigger,
  summary: string,
  actions: EscalationActionHint[],
): EscalationPacket {
  return buildEscalationPacket({
    batchId: state.batchId ?? 'unknown-batch',
    taskId: input.taskId,
    target,
    trigger,
    summary,
    evidenceRefs: input.evidenceRefs ?? [],
    suggestedActions: actions,
    ...(input.stateDirHint !== undefined ? { stateDirHint: input.stateDirHint } : {}),
    createdAt: input.at,
    seqHint: state.stateVersion + 1,
  });
}

function nextAvailableModel(task: SchedulerState['tasks'][string], input: DispatchFeedbackInput): string | null {
  const exhausted = new Set(task.exhaustedModels);
  for (const candidate of input.availableFallbackModels ?? []) {
    if (!isNonEmptyString(candidate)) continue;
    if (exhausted.has(candidate)) continue;
    return candidate;
  }
  return null;
}

function auditFindingsSummary(input: DispatchFeedbackInput): string {
  const findings = input.auditFindings ?? [];
  if (findings.length === 0) return '';
  return findings
    .map((finding) => finding.severity + ': ' + finding.message)
    .join('; ');
}

/**
 * Deterministic routing for all 12 feedback kinds. Enforces every hard gate:
 * redline -> lead + isolateWorktree; budget -> pause batch to paused_budget and
 * escalate user; scope -> planner without widening; auth -> user and never
 * switch models; quota -> next non-exhausted candidate else user; truncation ->
 * run-continue decision (resume_pending or lead); transient bounded by
 * maxTransientRetries; audit accepted -> awaiting_lead_adoption + lead adoption
 * escalation (never completed); changes requested -> planner escalation until
 * rework cap -> lead; audit blocked -> lead; mechanical failure -> original
 * builder rework until cap -> lead; delivered ok -> auditor readiness.
 */
export function routeSchedulerFeedback(state: SchedulerState, input: DispatchFeedbackInput): RoutingDecision {
  const task = state.tasks[input.taskId];
  if (!task) {
    throw new SchedulerCoreError('UNKNOWN_TASK', 'unknown feedback task: ' + input.taskId, { taskId: input.taskId });
  }
  const classification = classifyDispatchFeedback(input);
  const base = {
    feedbackKind: classification.kind,
    nextBatchStatus: state.batchStatus,
    switchModelTo: null as string | null,
    resumeSessionId: null as string | null,
    escalation: null as EscalationPacket | null,
    pauseBatch: false,
    isolateWorktree: false,
    reason: classification.reason,
  };

  switch (classification.kind) {
    case 'write_boundary_or_redline_violation': {
      const violation = input.redlineViolation ?? { code: 'REDLINE', message: 'redline violation' };
      return {
        ...base,
        routeTarget: 'lead',
        nextTaskStatus: 'escalated_lead',
        isolateWorktree: true,
        escalation: escalationFor(
          state,
          input,
          'lead',
          'write_boundary_or_redline_violation',
          'Write-boundary/redline violation (' + violation.code + '): ' + violation.message,
          hints('manual_override', 'cancel_task'),
        ),
      };
    }
    case 'budget_denied_or_exhausted': {
      const denied = input.budgetDenied ?? { code: 'BUDGET', message: 'budget denied' };
      return {
        ...base,
        routeTarget: 'user',
        nextTaskStatus: 'escalated_user',
        nextBatchStatus: 'paused_budget',
        pauseBatch: true,
        escalation: escalationFor(
          state,
          input,
          'user',
          'budget_denied_or_exhausted',
          'Budget denied or exhausted (' + denied.code + '): ' + denied.message,
          hints('topup_budget_and_resume', 'manual_override'),
        ),
      };
    }
    case 'scope_ambiguous_or_change_required': {
      return {
        ...base,
        routeTarget: 'planner',
        nextTaskStatus: 'escalated_planner',
        escalation: escalationFor(
          state,
          input,
          'planner',
          'scope_ambiguous_or_change_required',
          'Scope ambiguity or change required: ' + (input.scopeAmbiguousReason ?? ''),
          hints('update_approval_and_plan'),
        ),
      };
    }
    case 'auth_failed': {
      return {
        ...base,
        routeTarget: 'user',
        nextTaskStatus: 'escalated_user',
        switchModelTo: null,
        escalation: escalationFor(
          state,
          input,
          'user',
          'auth_required',
          'Authentication failure detected; model switching is forbidden, fix auth first.',
          hints('fix_auth_and_resume'),
        ),
      };
    }
    case 'quota_exhausted': {
      const nextModel = nextAvailableModel(task, input);
      if (nextModel !== null) {
        return {
          ...base,
          routeTarget: 'model_router',
          nextTaskStatus: 'admitted',
          switchModelTo: nextModel,
          escalation: null,
          reason: 'Quota exhausted; switch to the next non-exhausted candidate: ' + nextModel,
        };
      }
      return {
        ...base,
        routeTarget: 'user',
        nextTaskStatus: 'escalated_user',
        switchModelTo: null,
        escalation: escalationFor(
          state,
          input,
          'user',
          'quota_pool_exhausted',
          'Quota exhausted and the candidate model pool has no remaining fallback.',
          hints('topup_budget_and_resume', 'manual_override'),
        ),
      };
    }
    case 'output_truncated': {
      const decision = classification.continueDecision;
      const sessionId = decision?.sessionId ??
        input.runContinueObservation?.sessionId ??
        input.runContinueState?.sessionId ??
        null;
      if (decision?.action === 'continue_same_session' && isNonEmptyString(sessionId)) {
        return {
          ...base,
          routeTarget: 'same_executor_resume',
          nextTaskStatus: 'resume_pending',
          resumeSessionId: sessionId,
          escalation: null,
          reason: 'Output truncated; same-session continuation allowed: ' + decision.reason,
        };
      }
      return {
        ...base,
        routeTarget: 'lead',
        nextTaskStatus: 'escalated_lead',
        resumeSessionId: null,
        escalation: escalationFor(
          state,
          input,
          'lead',
          'unrecoverable_crash_or_dirty_state',
          'Output truncated and continuation stopped: ' + (decision?.reason ?? 'UNKNOWN'),
          hints('manual_override', 'cancel_task'),
        ),
      };
    }
    case 'timeout_or_transient_network': {
      if (task.transientRetryCount < state.config.maxTransientRetries) {
        const sessionId = isNonEmptyString(task.resumeSessionId)
          ? task.resumeSessionId
          : isNonEmptyString(input.runContinueState?.sessionId)
            ? (input.runContinueState?.sessionId ?? null)
            : null;
        if (isNonEmptyString(sessionId)) {
          return {
            ...base,
            routeTarget: 'same_executor_resume',
            nextTaskStatus: 'resume_pending',
            resumeSessionId: sessionId,
            escalation: null,
            reason: 'Transient failure within cap; resume the existing session (' +
              task.transientRetryCount + '/' + state.config.maxTransientRetries + ').',
          };
        }
        return {
          ...base,
          routeTarget: 'builder',
          nextTaskStatus: 'admitted',
          escalation: null,
          reason: 'Transient failure within cap; requeue for the builder (' +
            task.transientRetryCount + '/' + state.config.maxTransientRetries + ').',
        };
      }
      return {
        ...base,
        routeTarget: 'lead',
        nextTaskStatus: 'escalated_lead',
        escalation: escalationFor(
          state,
          input,
          'lead',
          'unrecoverable_crash_or_dirty_state',
          'Transient failure retry cap reached (' + task.transientRetryCount + '/' +
            state.config.maxTransientRetries + '); manual lead decision required.',
          hints('manual_override', 'cancel_task'),
        ),
      };
    }
    case 'audit_accepted': {
      return {
        ...base,
        routeTarget: 'lead',
        nextTaskStatus: 'awaiting_lead_adoption',
        nextBatchStatus: 'awaiting_lead_adoption',
        escalation: escalationFor(
          state,
          input,
          'lead',
          'lead_adoption_required',
          'Audit accepted with limitation; lead adoption is required before any completion.',
          hints('adopt_and_close', 'manual_override'),
        ),
      };
    }
    case 'audit_changes_requested_in_scope': {
      const findings = auditFindingsSummary(input);
      if (task.reworkRound >= state.config.maxReworkRounds) {
        return {
          ...base,
          routeTarget: 'lead',
          nextTaskStatus: 'escalated_lead',
          escalation: escalationFor(
            state,
            input,
            'lead',
            'rework_cap_reached',
            'Audit changes requested but rework cap reached (' + task.reworkRound + '/' +
              state.config.maxReworkRounds + ').' + (findings ? ' Findings: ' + findings : ''),
            hints('manual_override', 'cancel_task'),
          ),
        };
      }
      return {
        ...base,
        routeTarget: 'planner',
        nextTaskStatus: 'escalated_planner',
        escalation: escalationFor(
          state,
          input,
          'planner',
          'audit_changes_requested_needs_rework_package',
          'Audit changes requested; planner must draft a formal rework package for lead approval.' +
            (findings ? ' Findings: ' + findings : ''),
          hints('supply_rework_package'),
        ),
      };
    }
    case 'audit_blocked': {
      return {
        ...base,
        routeTarget: 'lead',
        nextTaskStatus: 'escalated_lead',
        escalation: escalationFor(
          state,
          input,
          'lead',
          'audit_blocked',
          'Audit concluded BLOCKED or returned no usable conclusion; lead decision required.',
          hints('manual_override', 'cancel_task'),
        ),
      };
    }
    case 'mechanical_check_failed': {
      const findings = (input.mechanicalCheck?.findings ?? []).map((finding) => ({
        code: finding.code,
        message: finding.message,
      }));
      if (task.mechanicalRetryCount < state.config.maxMechanicalRetries) {
        return {
          ...base,
          routeTarget: 'builder',
          nextTaskStatus: 'rework_pending',
          reworkFindings: findings,
          escalation: null,
          reason: 'Mechanical check failed; return to the original builder for in-place rework (' +
            task.mechanicalRetryCount + '/' + state.config.maxMechanicalRetries + ' retries used).',
        };
      }
      return {
        ...base,
        routeTarget: 'lead',
        nextTaskStatus: 'escalated_lead',
        reworkFindings: findings,
        escalation: escalationFor(
          state,
          input,
          'lead',
          'mechanical_retry_cap_reached',
          'Mechanical retry cap reached (' + task.mechanicalRetryCount + '/' +
            state.config.maxMechanicalRetries + '); manual lead decision required.',
          hints('manual_override', 'cancel_task'),
        ),
      };
    }
    case 'builder_delivered_ok': {
      const auditors = Object.values(state.tasks).filter((candidate) => {
        if (candidate.descriptor.role !== 'auditor' && candidate.descriptor.role !== 'reviewer') return false;
        const targets = candidate.descriptor.auditTargets ?? candidate.descriptor.dependsOn;
        return targets.includes(input.taskId);
      });
      if (auditors.length > 0) {
        return {
          ...base,
          routeTarget: 'auditor',
          nextTaskStatus: 'builder_delivered',
          escalation: null,
          reason: 'Builder delivered with passing mechanical check; ready for ' + auditors.length + ' auditor task(s).',
        };
      }
      return {
        ...base,
        routeTarget: 'lead',
        nextTaskStatus: 'awaiting_lead_adoption',
        escalation: escalationFor(
          state,
          input,
          'lead',
          'lead_adoption_required',
          'Builder delivered with passing mechanical check but no covering auditor task is present.',
          hints('adopt_and_close', 'manual_override'),
        ),
      };
    }
    default: {
      throw new SchedulerCoreError('INVALID_EVENT', 'unhandled feedback kind: ' + String(classification.kind));
    }
  }
}
