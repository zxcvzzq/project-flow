/**
 * PF-RUN-CONTINUE-01: offline pure run-outcome classification and same-session
 * continuation decision core.
 *
 * This module is intentionally pure and offline. It never launches an executor,
 * touches the filesystem, reads time, or calls the network. It does not wire the
 * existing runner (src/commands/run.ts stays fresh-invocation only); it encodes
 * only the decision about whether an explicitly observed output truncation may
 * continue once more in the same native session/sample/attempt.
 *
 * Fail-closed rules:
 * - missing/wrong-typed fields or unknown enums are `unknown` + `stop`;
 * - quota/auth/timeout/hard-cap/budget signals outrank output truncation;
 * - a hard usage cap reached/exceeded, a continuation-count cap reached or a
 *   denied pre-request budget gate is `budget_cutoff` + `stop`;
 * - truncation can continue only with explicit output=truncated, exitCode 0,
 *   completion incomplete, the same non-empty native sessionId, every usage and
 *   cap value known, used+delta strictly below caps and continuationCount
 *   strictly below maxContinuations;
 * - there is no reset, recharge, retry, model switch or new-sample transition.
 */

export const RUN_CONTINUE_SCHEMA_VERSION = 1;

export const COMPLETION_VALUES = ['complete', 'incomplete', 'missing'] as const;
export type Completion = (typeof COMPLETION_VALUES)[number];

export const OUTPUT_VALUES = ['complete', 'truncated', 'invalid-format', 'progress-only', 'unknown'] as const;
export type OutputStatus = (typeof OUTPUT_VALUES)[number];

export const BUDGET_GATE_VALUES = ['allowed', 'denied', 'unknown'] as const;
export type BudgetGate = (typeof BUDGET_GATE_VALUES)[number];

export const CONTINUE_REASON = 'OUTPUT_TRUNCATED_SAME_SESSION';

export interface Usage {
  elapsedMs: number | null;
  tokens: number | null;
  turns: number | null;
}

export interface Caps {
  elapsedMs: number | null;
  tokens: number | null;
  turns: number | null;
  maxContinuations: number | null;
}

export interface ObservationSignals {
  quota: boolean;
  auth: boolean;
  timeout: boolean;
  budgetCutoff: boolean;
  hardCap: boolean;
  budgetGate: BudgetGate;
}

export interface ContinuationRecord {
  continuationNumber: number;
  classification: 'output_truncated';
  reason: string;
  caps: Caps;
  used: Usage;
}

export interface RunContinueState {
  schemaVersion: 1;
  sampleId: string;
  attemptId: string;
  sessionId: string | null;
  continuationCount: number;
  used: Usage;
  caps: Caps;
  continuationLog: ContinuationRecord[];
  halted: boolean;
  haltReason: string | null;
}

export interface RunObservation {
  schemaVersion: 1;
  exitCode: number | null;
  completion: Completion;
  output: OutputStatus;
  signals: ObservationSignals;
  sessionId: string | null;
  usage: Usage;
}

export type RunContinueClassification =
  | 'success'
  | 'output_truncated'
  | 'format_invalid'
  | 'progress_only'
  | 'budget_cutoff'
  | 'quota_error'
  | 'auth_error'
  | 'timeout'
  | 'failed'
  | 'unknown';

export type RunContinueAction = 'stop' | 'continue_same_session';

export interface ContinueDecision {
  classification: RunContinueClassification;
  action: RunContinueAction;
  reason: string;
  sameSession: boolean;
  sampleId: string | null;
  attemptId: string | null;
  sessionId: string | null;
  continuationCount: number | null;
  used: Usage | null;
  caps: Caps | null;
  nextState?: RunContinueState;
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return isFiniteNonNegative(value) && Number.isInteger(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function hasKey(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function parseUsage(raw: unknown, label: string, errors: string[]): Usage | null {
  if (!isRecord(raw)) {
    errors.push(label + ' must be an object');
    return null;
  }
  const result: Usage = { elapsedMs: null, tokens: null, turns: null };
  let ok = true;
  for (const field of ['elapsedMs', 'tokens', 'turns'] as const) {
    if (!hasKey(raw, field)) {
      errors.push(label + '.' + field + ' is required');
      ok = false;
      continue;
    }
    const value = raw[field];
    if (value === null) {
      result[field] = null;
    } else if (isFiniteNonNegative(value)) {
      result[field] = value;
    } else {
      errors.push(label + '.' + field + ' must be null or a finite non-negative number');
      ok = false;
    }
  }
  return ok ? result : null;
}

function parseCaps(raw: unknown, label: string, errors: string[]): Caps | null {
  if (!isRecord(raw)) {
    errors.push(label + ' must be an object');
    return null;
  }
  const result: Caps = { elapsedMs: null, tokens: null, turns: null, maxContinuations: null };
  let ok = true;
  for (const field of ['elapsedMs', 'tokens', 'turns'] as const) {
    if (!hasKey(raw, field)) {
      errors.push(label + '.' + field + ' is required');
      ok = false;
      continue;
    }
    const value = raw[field];
    if (value === null) {
      result[field] = null;
    } else if (isFiniteNonNegative(value)) {
      result[field] = value;
    } else {
      errors.push(label + '.' + field + ' must be null or a finite non-negative number');
      ok = false;
    }
  }
  if (!hasKey(raw, 'maxContinuations')) {
    errors.push(label + '.maxContinuations is required');
    ok = false;
  } else {
    const value = raw.maxContinuations;
    if (value === null) {
      result.maxContinuations = null;
    } else if (isNonNegativeInteger(value)) {
      result.maxContinuations = value;
    } else {
      errors.push(label + '.maxContinuations must be null or a non-negative integer');
      ok = false;
    }
  }
  return ok ? result : null;
}

function parseSignals(raw: unknown, errors: string[]): ObservationSignals | null {
  if (!isRecord(raw)) {
    errors.push('signals must be an object');
    return null;
  }
  const booleanFields = ['quota', 'auth', 'timeout', 'budgetCutoff', 'hardCap'] as const;
  const result: Partial<ObservationSignals> = {};
  let ok = true;
  for (const field of booleanFields) {
    if (!hasKey(raw, field)) {
      errors.push('signals.' + field + ' is required');
      ok = false;
      continue;
    }
    const value = raw[field];
    if (typeof value !== 'boolean') {
      errors.push('signals.' + field + ' must be a boolean');
      ok = false;
      continue;
    }
    result[field] = value;
  }
  if (!hasKey(raw, 'budgetGate')) {
    errors.push('signals.budgetGate is required');
    ok = false;
  } else {
    const value = raw.budgetGate;
    if (typeof value !== 'string' || !(BUDGET_GATE_VALUES as readonly string[]).includes(value)) {
      errors.push('signals.budgetGate must be one of ' + BUDGET_GATE_VALUES.join('|'));
      ok = false;
    } else {
      result.budgetGate = value as BudgetGate;
    }
  }
  return ok ? (result as ObservationSignals) : null;
}

function validateContinuationRecord(raw: unknown, label: string, errors: string[]): boolean {
  if (!isRecord(raw)) {
    errors.push(label + ' must be an object');
    return false;
  }
  let ok = true;
  if (!isNonNegativeInteger(raw.continuationNumber)) {
    errors.push(label + '.continuationNumber must be a non-negative integer');
    ok = false;
  }
  if (raw.classification !== 'output_truncated') {
    errors.push(label + '.classification must be output_truncated');
    ok = false;
  }
  if (!isNonEmptyString(raw.reason)) {
    errors.push(label + '.reason must be a non-empty string');
    ok = false;
  }
  if (parseCaps(raw.caps, label + '.caps', errors) === null) ok = false;
  if (parseUsage(raw.used, label + '.used', errors) === null) ok = false;
  return ok;
}

export function validateState(raw: unknown): ValidationResult<RunContinueState> {
  const errors: string[] = [];
  if (!isRecord(raw)) return { ok: false, errors: ['state must be an object'] };
  if (raw.schemaVersion !== RUN_CONTINUE_SCHEMA_VERSION) {
    errors.push('state.schemaVersion must be ' + RUN_CONTINUE_SCHEMA_VERSION);
  }
  if (!isNonEmptyString(raw.sampleId)) errors.push('state.sampleId must be a non-empty string');
  if (!isNonEmptyString(raw.attemptId)) errors.push('state.attemptId must be a non-empty string');
  let sessionId: string | null = null;
  if (!hasKey(raw, 'sessionId')) {
    errors.push('state.sessionId is required (string or null)');
  } else if (raw.sessionId === null) {
    sessionId = null;
  } else if (typeof raw.sessionId === 'string') {
    sessionId = raw.sessionId;
  } else {
    errors.push('state.sessionId must be a string or null');
  }
  let continuationCount = 0;
  if (!isNonNegativeInteger(raw.continuationCount)) {
    errors.push('state.continuationCount must be a non-negative integer');
  } else {
    continuationCount = raw.continuationCount;
  }
  const used = parseUsage(raw.used, 'state.used', errors);
  const caps = parseCaps(raw.caps, 'state.caps', errors);
  const continuationLog: ContinuationRecord[] = [];
  if (!Array.isArray(raw.continuationLog)) {
    errors.push('state.continuationLog must be an array');
  } else {
    raw.continuationLog.forEach((entry, index) => {
      if (validateContinuationRecord(entry, 'state.continuationLog[' + index + ']', errors) && isRecord(entry)) {
        const parsedCaps = parseCaps(entry.caps, 'state.continuationLog[' + index + '].caps', []);
        const parsedUsed = parseUsage(entry.used, 'state.continuationLog[' + index + '].used', []);
        if (parsedCaps !== null && parsedUsed !== null) {
          continuationLog.push({
            continuationNumber: entry.continuationNumber as number,
            classification: 'output_truncated',
            reason: entry.reason as string,
            caps: parsedCaps,
            used: parsedUsed,
          });
        }
      }
    });
  }
  if (typeof raw.halted !== 'boolean') errors.push('state.halted must be a boolean');
  let haltReason: string | null = null;
  if (!hasKey(raw, 'haltReason')) {
    errors.push('state.haltReason is required (string or null)');
  } else if (raw.haltReason === null) {
    haltReason = null;
  } else if (typeof raw.haltReason === 'string') {
    haltReason = raw.haltReason;
  } else {
    errors.push('state.haltReason must be a string or null');
  }
  if (errors.length > 0 || used === null || caps === null) return { ok: false, errors };
  return {
    ok: true,
    value: {
      schemaVersion: 1,
      sampleId: raw.sampleId as string,
      attemptId: raw.attemptId as string,
      sessionId,
      continuationCount,
      used,
      caps,
      continuationLog,
      halted: raw.halted as boolean,
      haltReason,
    },
  };
}

export function validateObservation(raw: unknown): ValidationResult<RunObservation> {
  const errors: string[] = [];
  if (!isRecord(raw)) return { ok: false, errors: ['observation must be an object'] };
  if (raw.schemaVersion !== RUN_CONTINUE_SCHEMA_VERSION) {
    errors.push('observation.schemaVersion must be ' + RUN_CONTINUE_SCHEMA_VERSION);
  }
  let exitCode: number | null = null;
  if (!hasKey(raw, 'exitCode')) {
    errors.push('observation.exitCode is required (integer or null)');
  } else if (raw.exitCode === null) {
    exitCode = null;
  } else if (typeof raw.exitCode === 'number' && Number.isInteger(raw.exitCode)) {
    exitCode = raw.exitCode;
  } else {
    errors.push('observation.exitCode must be an integer or null');
  }
  let completion: Completion | null = null;
  if (typeof raw.completion !== 'string' || !(COMPLETION_VALUES as readonly string[]).includes(raw.completion)) {
    errors.push('observation.completion must be one of ' + COMPLETION_VALUES.join('|'));
  } else {
    completion = raw.completion as Completion;
  }
  let output: OutputStatus | null = null;
  if (typeof raw.output !== 'string' || !(OUTPUT_VALUES as readonly string[]).includes(raw.output)) {
    errors.push('observation.output must be one of ' + OUTPUT_VALUES.join('|'));
  } else {
    output = raw.output as OutputStatus;
  }
  const signals = parseSignals(raw.signals, errors);
  let sessionId: string | null = null;
  if (!hasKey(raw, 'sessionId')) {
    errors.push('observation.sessionId is required (string or null)');
  } else if (raw.sessionId === null) {
    sessionId = null;
  } else if (typeof raw.sessionId === 'string') {
    sessionId = raw.sessionId;
  } else {
    errors.push('observation.sessionId must be a string or null');
  }
  const usage = parseUsage(raw.usage, 'observation.usage', errors);
  if (errors.length > 0 || signals === null || usage === null || completion === null || output === null) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: {
      schemaVersion: 1,
      exitCode,
      completion,
      output,
      signals,
      sessionId,
      usage,
    },
  };
}

function cloneUsage(usage: Usage): Usage {
  return { elapsedMs: usage.elapsedMs, tokens: usage.tokens, turns: usage.turns };
}

function cloneCaps(caps: Caps): Caps {
  return { elapsedMs: caps.elapsedMs, tokens: caps.tokens, turns: caps.turns, maxContinuations: caps.maxContinuations };
}

function cloneRecord(record: ContinuationRecord): ContinuationRecord {
  return {
    continuationNumber: record.continuationNumber,
    classification: 'output_truncated',
    reason: record.reason,
    caps: cloneCaps(record.caps),
    used: cloneUsage(record.used),
  };
}

function dimensionAtOrOverCap(cap: number | null, used: number | null, delta: number | null): boolean {
  if (cap === null) return false;
  if (used !== null && used >= cap) return true;
  if (delta !== null && delta >= cap) return true;
  if (used !== null && delta !== null && used + delta >= cap) return true;
  return false;
}

function usageLimitReached(state: RunContinueState, observation: RunObservation): boolean {
  return (
    dimensionAtOrOverCap(state.caps.elapsedMs, state.used.elapsedMs, observation.usage.elapsedMs) ||
    dimensionAtOrOverCap(state.caps.tokens, state.used.tokens, observation.usage.tokens) ||
    dimensionAtOrOverCap(state.caps.turns, state.used.turns, observation.usage.turns)
  );
}

function invalidDecision(stateRaw: unknown): ContinueDecision {
  const raw: Record<string, unknown> = isRecord(stateRaw) ? stateRaw : {};
  return {
    classification: 'unknown',
    action: 'stop',
    reason: 'UNKNOWN',
    sameSession: false,
    sampleId: typeof raw.sampleId === 'string' ? raw.sampleId : null,
    attemptId: typeof raw.attemptId === 'string' ? raw.attemptId : null,
    sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : null,
    continuationCount: isNonNegativeInteger(raw.continuationCount) ? raw.continuationCount : null,
    used: null,
    caps: null,
  };
}

function decideValid(state: RunContinueState, observation: RunObservation): ContinueDecision {
  const stop = (classification: RunContinueClassification, reason: string): ContinueDecision => ({
    classification,
    action: 'stop',
    reason,
    sameSession: false,
    sampleId: state.sampleId,
    attemptId: state.attemptId,
    sessionId: state.sessionId,
    continuationCount: state.continuationCount,
    used: cloneUsage(state.used),
    caps: cloneCaps(state.caps),
  });
  const signals = observation.signals;
  // Hard stop signals always outrank explicit output truncation.
  if (signals.quota) return stop('quota_error', 'QUOTA_ERROR');
  if (signals.auth) return stop('auth_error', 'AUTH_ERROR');
  if (signals.timeout) return stop('timeout', 'TIMEOUT');
  if (signals.budgetGate === 'denied') return stop('budget_cutoff', 'BUDGET_GATE_DENIED');
  if (signals.budgetCutoff) return stop('budget_cutoff', 'BUDGET_CUTOFF');
  if (signals.hardCap) return stop('budget_cutoff', 'HARD_CAP');
  // Completion complete + output truncated is self-contradictory: fail closed.
  if (observation.completion === 'complete' && observation.output === 'truncated') {
    return stop('unknown', 'UNKNOWN');
  }
  if (observation.output === 'invalid-format') return stop('format_invalid', 'FORMAT_INVALID');
  if (observation.output === 'progress-only') return stop('progress_only', 'PROGRESS_ONLY');
  if (observation.exitCode === 0 && observation.completion === 'complete' && observation.output === 'complete') {
    return stop('success', 'SUCCESS_COMPLETE');
  }
  if (usageLimitReached(state, observation)) return stop('budget_cutoff', 'LIMIT_REACHED');
  if (state.caps.maxContinuations !== null && state.continuationCount >= state.caps.maxContinuations) {
    return stop('budget_cutoff', 'LIMIT_REACHED');
  }
  if (observation.exitCode === null) return stop('unknown', 'UNKNOWN');
  if (observation.output === 'truncated') {
    if (observation.exitCode !== 0) return stop('failed', 'FAILED');
    if (observation.completion === 'missing') return stop('output_truncated', 'COMPLETION_UNKNOWN');
    if (state.halted) {
      const reason = isNonEmptyString(state.haltReason) ? state.haltReason : 'STATE_HALTED';
      return stop('output_truncated', reason);
    }
    if (
      !isNonEmptyString(state.sessionId) ||
      !isNonEmptyString(observation.sessionId) ||
      state.sessionId !== observation.sessionId
    ) {
      return stop('output_truncated', 'SESSION_UNVERIFIED');
    }
    if (signals.budgetGate === 'unknown') return stop('output_truncated', 'BUDGET_GATE_UNKNOWN');
    if (
      state.used.elapsedMs === null || state.used.tokens === null || state.used.turns === null ||
      observation.usage.elapsedMs === null || observation.usage.tokens === null || observation.usage.turns === null ||
      state.caps.elapsedMs === null || state.caps.tokens === null || state.caps.turns === null ||
      state.caps.maxContinuations === null
    ) {
      return stop('output_truncated', 'CAP_UNKNOWN');
    }
    const elapsedMs = state.used.elapsedMs + observation.usage.elapsedMs;
    const tokens = state.used.tokens + observation.usage.tokens;
    const turns = state.used.turns + observation.usage.turns;
    const capElapsedMs = state.caps.elapsedMs;
    const capTokens = state.caps.tokens;
    const capTurns = state.caps.turns;
    const maxContinuations = state.caps.maxContinuations;
    const used: Usage = { elapsedMs, tokens, turns };
    // Defensive re-check of the strict-less-than caps; this branch is already
    // guarded above, so reaching here with a reached cap would be a bug.
    if (
      elapsedMs >= capElapsedMs ||
      tokens >= capTokens ||
      turns >= capTurns ||
      state.continuationCount >= maxContinuations
    ) {
      return stop('budget_cutoff', 'LIMIT_REACHED');
    }
    const continuationCount = state.continuationCount + 1;
    const record: ContinuationRecord = {
      continuationNumber: continuationCount,
      classification: 'output_truncated',
      reason: CONTINUE_REASON,
      caps: cloneCaps(state.caps),
      used: cloneUsage(used),
    };
    const nextState: RunContinueState = {
      schemaVersion: 1,
      sampleId: state.sampleId,
      attemptId: state.attemptId,
      sessionId: state.sessionId,
      continuationCount,
      used: cloneUsage(used),
      caps: cloneCaps(state.caps),
      continuationLog: [...state.continuationLog.map(cloneRecord), record],
      halted: false,
      haltReason: state.haltReason,
    };
    return {
      classification: 'output_truncated',
      action: 'continue_same_session',
      reason: CONTINUE_REASON,
      sameSession: true,
      sampleId: state.sampleId,
      attemptId: state.attemptId,
      sessionId: state.sessionId,
      continuationCount,
      used: cloneUsage(used),
      caps: cloneCaps(state.caps),
      nextState,
    };
  }
  if (observation.exitCode !== 0) return stop('failed', 'FAILED');
  return stop('unknown', 'UNKNOWN');
}

/**
 * Classify one observation against one state and decide the next step.
 * Unknown, malformed or contradictory inputs always yield classification
 * `unknown`, action `stop` and reason `UNKNOWN` (fail closed, never throws).
 */
export function decide(stateRaw: unknown, observationRaw: unknown): ContinueDecision {
  const state = validateState(stateRaw);
  const observation = validateObservation(observationRaw);
  if (!state.ok || !observation.ok) return invalidDecision(stateRaw);
  return decideValid(state.value, observation.value);
}

/**
 * Latch a stopped state. This is the only state-level stop transition and it
 * can never clear a previous latch; there is no reset or recharge entry point.
 */
export function haltState(state: RunContinueState, reason: string): RunContinueState {
  if (state.halted) {
    return {
      ...state,
      used: cloneUsage(state.used),
      caps: cloneCaps(state.caps),
      continuationLog: state.continuationLog.map(cloneRecord),
    };
  }
  return {
    ...state,
    halted: true,
    haltReason: isNonEmptyString(reason) ? reason : 'STATE_HALTED',
    used: cloneUsage(state.used),
    caps: cloneCaps(state.caps),
    continuationLog: state.continuationLog.map(cloneRecord),
  };
}
