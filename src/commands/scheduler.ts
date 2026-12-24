/**
 * flow sched - offline deterministic scheduler CLI (MVP-1).
 *
 * This module is the only CLI command layer for the scheduler. It composes the
 * frozen Wave 1 modules (core scheduler/router, store, bridge/exec) and never
 * starts a timer, daemon or polling loop. Every JSON output carries activePolls: 0.
 *
 * Boundaries:
 *  - state lives under <state-dir>; the main repository is never committed to,
 *    merged, reset or pushed by this CLI;
 *  - status, enqueue --dry-run, tick --dry-run and recover --dry-run never write;
 *  - bridge-command and manual-bridge never write agent-runs.jsonl.
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ModelsConfigError, parseModelsConfig, resolveProfile, resolveRoleProfile } from '../core/models.ts';
import type { ModelsConfig } from '../core/models.ts';
import {
  SchedulerCoreError,
  applySchedulerEvent,
  detectWriteSetConflicts,
  normalizeSchedulerConfig,
  parseEnqueueManifest,
  replaySchedulerEvents,
  selectNextClaimableTasks,
  validateEscalationResolution,
} from '../core/scheduler.ts';
import type {
  EnqueueManifest,
  EscalationActionHint,
  SchedulerEvent,
  SchedulerEventType,
  SchedulerRole,
  SchedulerState,
  SchedulerTaskDescriptor,
  SchedulerTaskState,
} from '../core/scheduler.ts';
import {
  FULL_CHECK_LOCK_STALE_MS,
  SchedulerStoreError,
  inspectFullCheckSlot,
  initSchedulerStore,
  openSchedulerStore,
} from '../core/scheduler-store.ts';
import type { SchedulerStore } from '../core/scheduler-store.ts';
import { buildEscalationPacket, routeSchedulerFeedback } from '../core/scheduler-router.ts';
import type { DispatchFeedbackInput, RoutingDecision } from '../core/scheduler-router.ts';
import {
  assertAllAuditorsReadOnly,
  executeScheduledDispatch,
  prepareAuditorReadOnlyClone,
  prepareBuilderWorktree,
  runEnqueuePreflightChecks,
  runPostBuilderMechanicalCheck,
  verifyAuditorReadOnlyClone,
} from './scheduler-exec.ts';
import type { PreparedAuditorClone } from './scheduler-exec.ts';
import { buildDispatchPrompt } from './dispatch.ts';
import { SchedulerBridgeError } from '../core/scheduler-bridge.ts';
import type { BackendKind, DispatchEnvelope, DispatchOutcome } from '../core/scheduler-bridge.ts';

export const SCHED_USAGE = [
  'Usage: flow sched <command> --state-dir=<dir> [options] [--json]',
  '',
  'Offline deterministic scheduler (MVP-1). activePolls is fixed at 0: no timers, no daemon,',
  'no implicit polling. <state-dir>/sched-events.jsonl is the authoritative journal; state.json',
  'is an optional cache snapshot rebuilt from the journal.',
  '',
  'Commands:',
  '  init      --state-dir=<dir> --repo=<dir> [--models=<file>]',
  '            [--budget-ledger=<file> --budget-approval-ref=<ref>] [--max-parallel=<1..4>]',
  '            [--max-mechanical-retries=<0..5>] [--max-rework=<0..5>] [--now=<iso>] [--json]',
  '  enqueue   --state-dir=<dir> --manifest=<enqueue.json> [--dry-run] [--now=<iso>] [--json]',
  '  tick      --state-dir=<dir> [--once] [--dry-run]',
  '            [--backend=cli-run-task|bridge-command|manual-bridge] [--bridge-cmd=<cmd>]',
  '            [--models=<file>] [--now=<iso>] [--json]',
  '  feedback  --state-dir=<dir> --event=<event.json> [--now=<iso>] [--json]',
  '  status    --state-dir=<dir> [--task=<id>] [--json]        (strictly read-only)',
  '  escalate  --state-dir=<dir> --id=<escalationId> --resolution=<resolution.json>',
  '            [--now=<iso>] [--json]',
  '  recover   --state-dir=<dir> [--now=<iso>] [--dry-run] [--json]',
  '  cancel    --state-dir=<dir> [--task=<id>] --reason=<text> [--now=<iso>] [--json]',
  '  help      print this text (also flow help sched / flow sched --help)',
  '',
  'feedback event.json (schemaVersion 1 object):',
  '  required : eventId (string, idempotency key), taskId (string)',
  '  optional : dispatchId, role, at, exitCode, timedOut, networkError, stdoutSnippet,',
  '             stderrSnippet, deliveryCommit, deliveryTree, receiptPath,',
  '             mechanicalCheck {ok, findings[]}, auditConclusion, auditFindings,',
  '             scopeAmbiguousReason, budgetDenied {code, message},',
  '             redlineViolation {code, message, changedPaths?}, runContinueState,',
  '             runContinueObservation, availableFallbackModels[], evidenceRefs[],',
  '             model (the model that just failed; recorded as exhausted on quota)',
  '  routing  : reuses src/core/scheduler-router.ts (12 FeedbackKind, fail-closed).',
  '             Same eventId + same canonical payload -> idempotent, exit 0.',
  '             Same eventId + different payload   -> EVENT_CONFLICT, exit 2.',
  '             Late feedback for a quarantined dispatch -> rejected, exit 1.',
  '',
  'escalate resolution.json (schemaVersion 1 object):',
  '  { "code": "adopt_and_close|supply_rework_package|update_approval_and_plan|',
  '            fix_auth_and_resume|topup_budget_and_resume|cancel_task|manual_override",',
  '    "note": "...", "resolvedBy": "...", "resolvedAt": "<iso>", "reworkBatchId"?: "..." }',
  '',
  'Backends:',
  '  cli-run-task    existing flow run path (spawns the configured executor)',
  '  bridge-command  pf-sched-bridge.v1 single-line JSON over stdin/stdout',
  '                  (sync outcome or async ack; an unnamed bridge is bridge_blocked)',
  '  manual-bridge   writes <state-dir>/outbox/dispatch-<dispatchId>.json; no executor runs',
  '  A held full-check.lock (OP-008) makes tick refuse with FULL_CHECK_CONTENDED.',
  '',
  'Read-only commands: status, enqueue --dry-run, tick --dry-run, recover --dry-run.',
  'They never write to <state-dir> or the target repository (SHA-256 snapshots are identical).',
  '',
  'Exit codes:',
  '  0  success / dry-run / idempotent replay / no pending work',
  '  1  runtime gate: enqueue gate rejected, escalation opened, budget pause, bridge blocked,',
  '     auditor not read-only, full-check contended, invalid escalation resolution',
  '  2  invalid arguments, missing files, bad JSON, corrupt journal, CAS/EVENT_CONFLICT,',
  '     forbidden bridge port, incomplete budget options, models config error',
  '  --json always writes exactly one JSON line to stdout and nothing to stderr;',
  '  errors are {schemaVersion:1, ok:false, command, activePolls:0, error:{code,message,hint?,path?}}.',
  '  No stack trace is ever printed.',
].join('\n');

const DEFAULT_DISPATCH_TIMEOUT_MS = 30 * 60 * 1000;
const RESOLUTION_CODES: ReadonlyArray<EscalationActionHint['code']> = [
  'supply_rework_package',
  'update_approval_and_plan',
  'fix_auth_and_resume',
  'topup_budget_and_resume',
  'adopt_and_close',
  'cancel_task',
  'manual_override',
];
const ACTIVE_CLAIM_STATUSES: ReadonlyArray<SchedulerTaskState['status']> = [
  'claimed',
  'running_builder',
  'running_auditor',
  'resume_pending',
];

class SchedCliError extends Error {
  readonly code: string;
  readonly exitCode: 1 | 2;
  readonly hint?: string;
  readonly path?: string;

  constructor(code: string, message: string, exitCode: 1 | 2 = 2, extra: { hint?: string; path?: string } = {}) {
    super(message);
    this.name = 'SchedCliError';
    this.code = code;
    this.exitCode = exitCode;
    if (extra.hint !== undefined) this.hint = extra.hint;
    if (extra.path !== undefined) this.path = extra.path;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  return '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalJson(record[key])).join(',') + '}';
}

function writeJsonLine(value: unknown): void {
  process.stdout.write(JSON.stringify(value) + '\n');
}

interface CliErrorPayload {
  exitCode: number;
  error: { code: string; message: string; hint?: string; path?: string };
}

function normalizeThrown(error: unknown): CliErrorPayload {
  if (error instanceof SchedCliError) {
    return {
      exitCode: error.exitCode,
      error: {
        code: error.code,
        message: error.message,
        ...(error.hint !== undefined ? { hint: error.hint } : {}),
        ...(error.path !== undefined ? { path: error.path } : {}),
      },
    };
  }
  if (error instanceof ModelsConfigError) {
    return { exitCode: 2, error: { code: 'MODELS_CONFIG_ERROR', message: error.message } };
  }
  if (error instanceof SchedulerCoreError) {
    return { exitCode: 2, error: { code: error.code, message: error.message } };
  }
  if (error instanceof SchedulerStoreError) {
    const runtime = error.code === 'FULL_CHECK_CONTENDED' || error.code === 'LEASE_CONFLICT' || error.code === 'LOCK_BUSY';
    return {
      exitCode: runtime ? 1 : 2,
      error: {
        code: error.code,
        message: error.message,
        ...(error.path !== undefined ? { path: error.path } : {}),
      },
    };
  }
  if (error instanceof SchedulerBridgeError) {
    const inputError = error.code === 'FORBIDDEN_BRIDGE_PORT' || error.code === 'INVALID_ENVELOPE' || error.code === 'INVALID_BRIDGE_ACK' || error.code === 'INVALID_DISPATCH_OUTCOME';
    return { exitCode: inputError ? 2 : 1, error: { code: error.code, message: error.message } };
  }
  const message = error instanceof Error ? error.message : String(error);
  return { exitCode: 2, error: { code: 'INTERNAL_ERROR', message } };
}

function emitCliError(command: string, jsonMode: boolean, error: unknown): number {
  const normalized = normalizeThrown(error);
  if (jsonMode) {
    writeJsonLine({
      schemaVersion: 1,
      ok: false,
      command,
      activePolls: 0,
      error: normalized.error,
    });
  } else {
    process.stderr.write(
      command + ': ' + normalized.error.message + '\nCode: ' + normalized.error.code +
      (normalized.error.hint !== undefined ? '\nHint: ' + normalized.error.hint : '') + '\n',
    );
  }
  return normalized.exitCode;
}

interface ParsedFlags {
  values: Record<string, string>;
  booleans: Record<string, boolean>;
}

interface FlagSpec {
  values?: readonly string[];
  booleans?: readonly string[];
}

function parseFlags(argv: string[], spec: FlagSpec): ParsedFlags {
  const valueNames = new Set(spec.values ?? []);
  const booleanNames = new Set(spec.booleans ?? []);
  const values: Record<string, string> = {};
  const booleans: Record<string, boolean> = {};
  for (const arg of argv) {
    if (!arg.startsWith('--')) {
      throw new SchedCliError('INVALID_ARGUMENTS', 'unexpected positional argument: ' + arg);
    }
    const eq = arg.indexOf('=');
    const name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
    if (valueNames.has(name)) {
      if (eq === -1) throw new SchedCliError('INVALID_ARGUMENTS', 'flag --' + name + ' requires =<value>');
      const value = arg.slice(eq + 1);
      if (value.trim() === '') throw new SchedCliError('INVALID_ARGUMENTS', 'flag --' + name + ' requires a non-empty value');
      if (values[name] !== undefined) throw new SchedCliError('INVALID_ARGUMENTS', 'duplicate flag: --' + name);
      values[name] = value;
    } else if (booleanNames.has(name)) {
      if (eq !== -1) throw new SchedCliError('INVALID_ARGUMENTS', 'flag --' + name + ' does not take a value');
      if (booleans[name] === true) throw new SchedCliError('INVALID_ARGUMENTS', 'duplicate flag: --' + name);
      booleans[name] = true;
    } else {
      throw new SchedCliError('INVALID_ARGUMENTS', 'unknown flag: --' + name);
    }
  }
  return { values, booleans };
}

function requireFlag(values: Record<string, string>, name: string): string {
  const value = values[name];
  if (value === undefined) throw new SchedCliError('MISSING_REQUIRED_FLAG', 'missing required flag: --' + name);
  return value;
}

function parseNow(raw: string | undefined): string {
  if (raw === undefined) return new Date().toISOString();
  if (raw.trim() === '' || !Number.isFinite(Date.parse(raw))) {
    throw new SchedCliError('INVALID_ARGUMENTS', 'invalid --now timestamp: ' + raw);
  }
  return raw;
}

function parseBoundedInt(raw: string, flag: string, min: number, max: number): number {
  if (!/^[0-9]+$/u.test(raw)) throw new SchedCliError('INVALID_ARGUMENTS', 'flag --' + flag + ' must be an integer in ' + String(min) + '..' + String(max));
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new SchedCliError('INVALID_ARGUMENTS', 'flag --' + flag + ' must be an integer in ' + String(min) + '..' + String(max));
  }
  return value;
}

function readJsonFile(path: string, label: string): unknown {
  if (!existsSync(path)) throw new SchedCliError('FILE_NOT_FOUND', label + ' not found: ' + path, 2, { path });
  let stats;
  try {
    stats = statSync(path);
  } catch {
    throw new SchedCliError('FILE_NOT_FOUND', label + ' is not readable: ' + path, 2, { path });
  }
  if (!stats.isFile()) throw new SchedCliError('FILE_NOT_FOUND', label + ' is not a regular file: ' + path, 2, { path });
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new SchedCliError('FILE_NOT_FOUND', label + ' is not readable: ' + path, 2, { path });
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new SchedCliError(
      'INVALID_JSON',
      label + ' is not valid JSON: ' + (error instanceof Error ? error.message : String(error)),
      2,
      { path },
    );
  }
}

function emitHuman(text: string): void {
  process.stdout.write(text.endsWith('\n') ? text : text + '\n');
}

// ---------------------------------------------------------------------------
// Session: journal replay + atomic append with pre-application validation.
// ---------------------------------------------------------------------------

interface Session {
  store: SchedulerStore;
  events: SchedulerEvent[];
  state: SchedulerState;
}

function openSession(stateDir: string): Session {
  const store = openSchedulerStore(stateDir);
  const raw = store.readEvents() as unknown as SchedulerEvent[];
  let state: SchedulerState;
  try {
    state = replaySchedulerEvents(raw);
  } catch (error) {
    if (error instanceof SchedulerCoreError) {
      throw new SchedCliError(
        'CORRUPT_JOURNAL',
        'scheduler journal replay failed: ' + error.message,
        2,
        { path: store.eventsPath },
      );
    }
    throw error;
  }
  return { store, events: [...raw], state };
}

let eventSerial = 0;
function freshEventId(prefix: string): string {
  eventSerial += 1;
  return 'ev-' + prefix + '-' + Date.now().toString(36) + '-' + process.pid.toString(36) + '-' +
    String(eventSerial) + '-' + randomBytes(4).toString('hex');
}

function appendEvent(
  sess: Session,
  type: SchedulerEventType,
  payload: Record<string, unknown>,
  at: string,
  eventId: string = freshEventId(type),
): { eventId: string; action: 'appended' | 'idempotent' } {
  const seq = sess.state.stateVersion + 1;
  const candidate: SchedulerEvent = {
    schemaVersion: 1,
    eventId,
    seq,
    stateVersion: seq,
    at,
    type,
    payload,
  };
  const nextState = applySchedulerEvent(sess.state, candidate);
  const result = sess.store.appendEvent({
    eventId,
    type,
    at,
    payload,
    expectedStateVersion: sess.state.stateVersion,
  });
  if (result.action === 'appended') {
    sess.state = nextState;
    sess.events.push(result.event as unknown as SchedulerEvent);
  }
  return { eventId, action: result.action };
}

function taskCounts(state: SchedulerState): { total: number; byStatus: Record<string, number> } {
  const byStatus: Record<string, number> = {};
  for (const id of state.taskOrder) {
    const task = state.tasks[id];
    if (!task) continue;
    byStatus[task.status] = (byStatus[task.status] ?? 0) + 1;
  }
  return { total: state.taskOrder.filter((id) => state.tasks[id] !== undefined).length, byStatus };
}

function writeSnapshot(sess: Session, at: string): void {
  const state = sess.state;
  sess.store.writeStateSnapshot({
    schemaVersion: 1,
    stateVersion: state.stateVersion,
    batchId: state.batchId,
    batchStatus: state.batchStatus,
    activePolls: 0,
    counts: taskCounts(state),
    updatedAt: at,
    note: 'optional read-only cache snapshot; sched-events.jsonl is authoritative',
  });
}

function releaseLeaseQuietly(store: SchedulerStore, taskId: string): void {
  try {
    for (const lease of store.listClaimLeases()) {
      if (lease.taskId !== taskId) continue;
      store.releaseTaskLease({ taskId, token: lease.token });
    }
  } catch {
    // best-effort lease cleanup; a leftover lease is handled by flow sched recover
  }
}

// ---------------------------------------------------------------------------
// Feedback routing -> concrete scheduler events (pure planning; no writes).
// ---------------------------------------------------------------------------

interface SchedFeedbackEvent extends DispatchFeedbackInput {
  model?: string | null;
  exhaustedModel?: string | null;
}

interface PlannedEvent {
  type: SchedulerEventType;
  payload: Record<string, unknown>;
}

function feedbackSummaryText(input: DispatchFeedbackInput): string {
  const parts: string[] = [];
  if (typeof input.stdoutSnippet === 'string' && input.stdoutSnippet.trim() !== '') parts.push(input.stdoutSnippet.trim());
  if (typeof input.stderrSnippet === 'string' && input.stderrSnippet.trim() !== '') parts.push(input.stderrSnippet.trim());
  return parts.join('\n');
}

function planFeedbackRouting(
  state: SchedulerState,
  input: SchedFeedbackEvent,
): { decision: RoutingDecision; planned: PlannedEvent[] } {
  const decision = routeSchedulerFeedback(state, input);
  const task = state.tasks[input.taskId];
  if (!task) throw new SchedCliError('INVALID_ARGUMENTS', 'unknown feedback task: ' + input.taskId);
  const planned: PlannedEvent[] = [];
  const push = (type: SchedulerEventType, payload: Record<string, unknown>): void => {
    planned.push({ type, payload });
  };
  const reject = (message: string): never => {
    throw new SchedCliError('FEEDBACK_REJECTED', message, 1);
  };
  const isAuditRole = task.descriptor.role === 'auditor' || task.descriptor.role === 'reviewer';
  const kind = decision.feedbackKind;

  const pushDeliveredIfRunningBuilder = (): void => {
    if (task.status === 'running_builder' || task.status === 'resume_pending') {
      const payload: Record<string, unknown> = { taskId: input.taskId };
      if (input.deliveryCommit !== undefined) payload.deliveryCommit = input.deliveryCommit;
      if (input.deliveryTree !== undefined) payload.deliveryTree = input.deliveryTree;
      if (input.receiptPath !== undefined) payload.receiptPath = input.receiptPath;
      push('builder_delivered', payload);
    }
  };
  const pushAuditDeliveredIfRunning = (conclusion: 'ACCEPTED_WITH_LIMITATION' | 'CHANGES_REQUESTED' | 'BLOCKED' | null): void => {
    if (task.status === 'running_auditor') {
      push('audit_delivered', { taskId: input.taskId, auditConclusion: conclusion });
    } else if (task.status !== 'audit_delivered') {
      reject('task ' + input.taskId + ' cannot record an audit conclusion from status ' + task.status);
    }
  };
  const pushEscalation = (): void => {
    if (decision.escalation !== null) {
      push('escalation_opened', { escalation: decision.escalation });
    }
  };

  switch (kind) {
    case 'builder_delivered_ok': {
      if (task.status === 'running_builder' || task.status === 'resume_pending') {
        pushDeliveredIfRunningBuilder();
        push('mechanical_check_passed', { taskId: input.taskId });
      } else if (task.status === 'builder_delivered') {
        if (task.mechanicalCheckPassed !== true) push('mechanical_check_passed', { taskId: input.taskId });
      } else {
        reject('task ' + input.taskId + ' cannot accept builder_delivered_ok from status ' + task.status);
      }
      pushEscalation();
      break;
    }
    case 'mechanical_check_failed': {
      if (task.status === 'running_builder' || task.status === 'resume_pending') {
        pushDeliveredIfRunningBuilder();
      } else if (task.status !== 'builder_delivered' && task.status !== 'preflight_checking') {
        reject('task ' + input.taskId + ' cannot accept mechanical_check_failed from status ' + task.status);
      }
      push('mechanical_check_failed', {
        taskId: input.taskId,
        findings: input.mechanicalCheck?.findings ?? [],
      });
      pushEscalation();
      break;
    }
    case 'quota_exhausted': {
      if (!ACTIVE_CLAIM_STATUSES.includes(task.status)) {
        reject('task ' + input.taskId + ' cannot record quota_exhausted from status ' + task.status);
      }
      const model = input.exhaustedModel ?? input.model ?? task.activeClaim?.modelHint ?? task.activeClaim?.profile ?? null;
      const payload: Record<string, unknown> = {
        taskId: input.taskId,
        switchModelTo: decision.switchModelTo,
        availableFallbackModels: [...(input.availableFallbackModels ?? [])],
        message: feedbackSummaryText(input),
      };
      if (model !== null && model !== undefined && model !== '') {
        payload.model = model;
        payload.exhaustedModel = model;
      }
      push('quota_exhausted', payload);
      pushEscalation();
      break;
    }
    case 'auth_failed': {
      if (!ACTIVE_CLAIM_STATUSES.includes(task.status)) {
        reject('task ' + input.taskId + ' cannot record auth_failed from status ' + task.status);
      }
      push('auth_failed', { taskId: input.taskId, message: feedbackSummaryText(input) });
      pushEscalation();
      break;
    }
    case 'output_truncated': {
      if (decision.resumeSessionId !== null) {
        push('resume_scheduled', { taskId: input.taskId, sessionId: decision.resumeSessionId });
      } else {
        pushEscalation();
      }
      break;
    }
    case 'timeout_or_transient_network': {
      if (decision.escalation !== null) {
        pushEscalation();
      } else {
        const payload: Record<string, unknown> = { taskId: input.taskId, message: feedbackSummaryText(input) };
        if (decision.resumeSessionId !== null) payload.sessionId = decision.resumeSessionId;
        push('transient_failure_requeued', payload);
      }
      break;
    }
    case 'audit_accepted': {
      pushAuditDeliveredIfRunning(input.auditConclusion ?? 'ACCEPTED_WITH_LIMITATION');
      pushEscalation();
      // Every delivered builder becomes adoptable only after an accepted audit: gate
      // it behind its own lead_adoption_required escalation so the batch really stops
      // in awaiting_lead_adoption until a human adopts (never auto-completed).
      const targets = task.descriptor.auditTargets ?? [];
      for (const targetId of targets) {
        const targetTask = state.tasks[targetId];
        if (targetTask === undefined) continue;
        if (targetTask.status !== 'builder_delivered') continue;
        if (targetTask.openEscalationId !== null) continue;
        const seqHint = state.stateVersion + planned.length + 1;
        const packet = buildEscalationPacket({
          batchId: state.batchId ?? 'unknown-batch',
          taskId: targetId,
          target: 'lead',
          trigger: 'lead_adoption_required',
          summary:
            'Audit task ' + input.taskId + ' accepted with limitation; builder delivery ' + targetId +
            ' awaits lead adoption before completion.',
          evidenceRefs: [...(input.evidenceRefs ?? [])],
          suggestedActions: [
            {
              code: 'adopt_and_close',
              description: 'Lead reviews the acceptance evidence and explicitly adopts or closes the task.',
            },
          ],
          createdAt: input.at,
          seqHint,
        });
        push('escalation_opened', { escalation: packet });
      }
      break;
    }
    case 'audit_changes_requested_in_scope': {
      pushAuditDeliveredIfRunning(input.auditConclusion ?? 'CHANGES_REQUESTED');
      pushEscalation();
      break;
    }
    case 'audit_blocked': {
      pushAuditDeliveredIfRunning(input.auditConclusion ?? null);
      pushEscalation();
      break;
    }
    case 'scope_ambiguous_or_change_required': {
      if (!isAuditRole) {
        // scope ambiguity is a planner gate, not a status patch
      }
      pushEscalation();
      break;
    }
    case 'budget_denied_or_exhausted': {
      pushEscalation();
      break;
    }
    case 'write_boundary_or_redline_violation': {
      const violation = input.redlineViolation ?? { code: 'REDLINE_VIOLATION', message: 'write-boundary or redline violation' };
      push('redline_violation', {
        taskId: input.taskId,
        code: violation.code,
        message: violation.message,
        ...(violation.changedPaths !== undefined ? { changedPaths: [...violation.changedPaths] } : {}),
      });
      pushEscalation();
      break;
    }
    default: {
      reject('unsupported feedback kind: ' + String(kind));
    }
  }

  if (planned.length === 0) {
    reject('feedback produced no scheduler event for task ' + input.taskId + ' in status ' + task.status);
  }
  return { decision, planned };
}

interface AppliedRouting {
  decision: RoutingDecision;
  appendedEventIds: string[];
}

function applyRoutingToSession(
  sess: Session,
  input: SchedFeedbackEvent,
  at: string,
  eventIdPrefix?: string,
): AppliedRouting {
  const { decision, planned } = planFeedbackRouting(sess.state, input);
  const appendedEventIds: string[] = [];
  for (let index = 0; index < planned.length; index += 1) {
    const plannedEvent = planned[index];
    const eventId = eventIdPrefix === undefined
      ? freshEventId(plannedEvent.type)
      : eventIdPrefix + ':' + String(index + 1) + ':' + plannedEvent.type;
    try {
      appendEvent(sess, plannedEvent.type, plannedEvent.payload, at, eventId);
    } catch (error) {
      if (error instanceof SchedulerCoreError) {
        if (error.code === 'EVENT_CONFLICT' || error.code === 'EVENT_SEQ_MISMATCH') {
          throw new SchedCliError('EVENT_CONFLICT', error.message, 2);
        }
        throw new SchedCliError('FEEDBACK_REJECTED', error.message, 1);
      }
      throw error;
    }
    appendedEventIds.push(eventId);
  }
  return { decision, appendedEventIds };
}

function taskStateSummary(task: SchedulerTaskState): Record<string, unknown> {
  return {
    id: task.descriptor.id,
    role: task.descriptor.role,
    status: task.status,
    attempt: task.attempt,
    mechanicalRetryCount: task.mechanicalRetryCount,
    reworkRound: task.reworkRound,
    transientRetryCount: task.transientRetryCount,
    continuationCount: task.continuationCount,
    exhaustedModels: [...task.exhaustedModels],
    mechanicalCheckPassed: task.mechanicalCheckPassed === true,
    deliveryCommit: task.deliveryCommit,
    deliveryTree: task.deliveryTree,
    receiptPath: task.receiptPath,
    auditConclusion: task.auditConclusion,
    openEscalationId: task.openEscalationId,
    lastErrorCode: task.lastErrorCode,
    quarantinedDispatches: [...task.quarantinedDispatches],
    resumeSessionId: task.resumeSessionId,
  };
}

// ---------------------------------------------------------------------------
// Models config helpers (profile / candidates / read-only gate path).
// ---------------------------------------------------------------------------

interface ModelsContext {
  modelsPath: string | null;
  config: ModelsConfig | null;
  loadError?: string;
}

function readModelsContext(explicitPath: string | undefined, stateConfig: Record<string, unknown>, repoDir: string): ModelsContext {
  const stored = typeof stateConfig.modelsPath === 'string' && stateConfig.modelsPath !== '' ? stateConfig.modelsPath : undefined;
  const candidate = explicitPath !== undefined ? resolve(explicitPath) : stored !== undefined ? resolve(stored) : join(repoDir, 'models.json');
  const mustExist = explicitPath !== undefined || stored !== undefined;
  if (!mustExist && !existsSync(candidate)) return { modelsPath: null, config: null };
  try {
    if (!existsSync(candidate)) {
      return { modelsPath: candidate, config: null, loadError: 'models config not found: ' + candidate };
    }
    const text = readFileSync(candidate, 'utf8');
    const config = parseModelsConfig(text, candidate);
    return { modelsPath: candidate, config };
  } catch (error) {
    return { modelsPath: candidate, config: null, loadError: error instanceof Error ? error.message : String(error) };
  }
}

function resolveTaskProfile(ctx: ModelsContext, role: SchedulerRole): { profile: string; candidates: string[] } {
  if (ctx.config !== null) {
    try {
      const profile = resolveRoleProfile(ctx.config, role);
      return { profile, candidates: resolveProfile(ctx.config, profile) };
    } catch {
      // fall through to the role label when the models config cannot resolve a profile
    }
  }
  return { profile: role, candidates: [] };
}

function lastQuotaSwitchModel(events: readonly SchedulerEvent[], taskId: string): string | null {
  for (let index = events.length - 1; index >= 0; index -= 1) {
    const event = events[index];
    if (event.type !== 'quota_exhausted') continue;
    if (event.payload.taskId !== taskId) continue;
    const switchModelTo = event.payload.switchModelTo;
    if (typeof switchModelTo === 'string' && switchModelTo !== '') return switchModelTo;
  }
  return null;
}

function chooseModelHint(task: SchedulerTaskState, candidates: readonly string[], events: readonly SchedulerEvent[]): string | null {
  const exhausted = new Set(task.exhaustedModels);
  const switched = lastQuotaSwitchModel(events, task.descriptor.id);
  if (switched !== null && !exhausted.has(switched)) return switched;
  for (const candidate of candidates) {
    if (!exhausted.has(candidate)) return candidate;
  }
  return null;
}

// ---------------------------------------------------------------------------
// sched init
// ---------------------------------------------------------------------------

async function runInit(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const parsed = parseFlags(argv, {
    values: [
      'state-dir',
      'repo',
      'models',
      'budget-ledger',
      'budget-approval-ref',
      'max-parallel',
      'max-mechanical-retries',
      'max-rework',
      'now',
    ],
    booleans: ['json'],
  });
  const stateDir = resolve(requireFlag(parsed.values, 'state-dir'));
  const repoDir = resolve(requireFlag(parsed.values, 'repo'));
  if (!existsSync(repoDir) || !statSync(repoDir).isDirectory()) {
    throw new SchedCliError('FILE_NOT_FOUND', 'repository directory not found: ' + repoDir, 2, { path: repoDir });
  }
  const now = parseNow(parsed.values.now);
  const ledgerRaw = parsed.values['budget-ledger'];
  const approvalRef = parsed.values['budget-approval-ref'];
  if ((ledgerRaw === undefined) !== (approvalRef === undefined)) {
    throw new SchedCliError(
      'BUDGET_OPTIONS_INCOMPLETE',
      '--budget-ledger and --budget-approval-ref must be provided together',
      2,
    );
  }
  const ledger = ledgerRaw === undefined ? undefined : resolve(ledgerRaw);
  const modelsRaw = parsed.values.models;
  const modelsPath = modelsRaw === undefined ? undefined : resolve(modelsRaw);
  if (modelsPath !== undefined) {
    const modelsValue = readJsonFile(modelsPath, 'models config');
    void modelsValue;
    try {
      parseModelsConfig(readFileSync(modelsPath, 'utf8'), modelsPath);
    } catch (error) {
      if (error instanceof ModelsConfigError) {
        throw new SchedCliError('MODELS_CONFIG_ERROR', error.message, 2, { path: modelsPath });
      }
      throw error;
    }
  }
  const configInput: Record<string, number> = {};
  if (parsed.values['max-parallel'] !== undefined) {
    configInput.maxParallelBuilders = parseBoundedInt(parsed.values['max-parallel'], 'max-parallel', 1, 4);
  }
  if (parsed.values['max-mechanical-retries'] !== undefined) {
    configInput.maxMechanicalRetries = parseBoundedInt(parsed.values['max-mechanical-retries'], 'max-mechanical-retries', 0, 5);
  }
  if (parsed.values['max-rework'] !== undefined) {
    configInput.maxReworkRounds = parseBoundedInt(parsed.values['max-rework'], 'max-rework', 0, 5);
  }
  const normalizedConfig = normalizeSchedulerConfig(configInput);
  const storedConfig: Record<string, unknown> = { ...normalizedConfig };
  if (modelsPath !== undefined) storedConfig.modelsPath = modelsPath;
  if (ledger !== undefined && approvalRef !== undefined) {
    storedConfig.budgetLedger = ledger;
    storedConfig.budgetApprovalRef = approvalRef;
  }
  const store = initSchedulerStore({
    stateDir,
    repoDir,
    config: storedConfig,
    now,
  });
  const meta = store.readMeta();
  const sess: Session = { store, events: [], state: replaySchedulerEvents([]) };
  appendEvent(
    sess,
    'scheduler_initialized',
    { repoDir, projectKey: meta.projectKey, config: normalizedConfig },
    now,
  );
  writeSnapshot(sess, now);
  const report = {
    schemaVersion: 1,
    ok: true,
    command: 'sched-init',
    activePolls: 0,
    stateDir,
    repoDir,
    projectKey: meta.projectKey,
    config: normalizedConfig,
    stateVersion: sess.state.stateVersion,
  };
  if (jsonMode) writeJsonLine(report);
  else emitHuman('sched init: stateDir=' + stateDir + ' repoDir=' + repoDir + ' projectKey=' + meta.projectKey +
    ' stateVersion=' + String(sess.state.stateVersion) + ' activePolls=0');
  return 0;
}

// ---------------------------------------------------------------------------
// sched enqueue
// ---------------------------------------------------------------------------

async function runEnqueue(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const parsed = parseFlags(argv, { values: ['state-dir', 'manifest', 'now'], booleans: ['dry-run', 'json'] });
  const stateDir = resolve(requireFlag(parsed.values, 'state-dir'));
  const manifestPath = resolve(requireFlag(parsed.values, 'manifest'));
  const now = parseNow(parsed.values.now);
  const dryRun = parsed.booleans['dry-run'] === true;
  const sess = openSession(stateDir);
  const meta = sess.store.readMeta();
  const rawManifest = readJsonFile(manifestPath, 'enqueue manifest');
  let manifest: EnqueueManifest;
  try {
    manifest = parseEnqueueManifest(rawManifest);
  } catch (error) {
    if (error instanceof SchedulerCoreError) {
      throw new SchedCliError('INVALID_ARGUMENTS', 'invalid enqueue manifest: ' + error.message, 2, { path: manifestPath });
    }
    throw error;
  }
  let preflight;
  try {
    preflight = runEnqueuePreflightChecks({ repoDir: meta.repoDir, manifest });
  } catch (error) {
    if (error instanceof SchedulerCoreError) {
      throw new SchedCliError('INVALID_ARGUMENTS', 'enqueue preflight input error: ' + error.message, 2, { path: manifestPath });
    }
    throw error;
  }
  let conflictEdges: ReturnType<typeof detectWriteSetConflicts> = [];
  try {
    conflictEdges = detectWriteSetConflicts(preflight.taskDescriptors as SchedulerTaskDescriptor[]);
  } catch {
    conflictEdges = [];
  }
  const gateChecks = preflight.checks;
  const buildReport = (ok: boolean, errorCode?: string, errorMessage?: string): Record<string, unknown> => ({
    schemaVersion: 1,
    ok,
    command: 'sched-enqueue',
    activePolls: 0,
    dryRun,
    batchId: manifest.batchId,
    admittedTaskIds: ok && preflight.ok ? [...manifest.taskIds] : [],
    conflictEdges,
    gateChecks,
    stateVersion: sess.state.stateVersion,
    ...(errorCode !== undefined
      ? { error: { code: errorCode, message: errorMessage ?? 'enqueue gate rejected', ...(dryRun ? {} : {}) } }
      : {}),
  });
  if (!preflight.ok) {
    const failed = preflight.checks.filter((check) => !check.ok);
    const detail = failed.map((check) => check.check + ':' + check.code + ' ' + check.message).join('; ');
    const report = buildReport(false, 'ENQUEUE_GATE_REJECTED', 'enqueue preflight checks failed: ' + detail);
    if (jsonMode) writeJsonLine(report);
    else emitHuman('sched enqueue rejected (ENQUEUE_GATE_REJECTED):\n' + failed.map((check) => '  - ' + check.check + ' [' + check.code + '] ' + check.message).join('\n'));
    return 1;
  }
  if (sess.state.batchId !== null || sess.state.taskOrder.length > 0) {
    const report = buildReport(false, 'ENQUEUE_GATE_REJECTED', 'a batch is already enqueued in this state dir (batchId=' + String(sess.state.batchId) + ')');
    if (jsonMode) writeJsonLine(report);
    else emitHuman('sched enqueue rejected: a batch is already enqueued (batchId=' + String(sess.state.batchId) + ')');
    return 1;
  }
  if (dryRun) {
    const report = buildReport(true);
    if (jsonMode) writeJsonLine(report);
    else emitHuman('sched enqueue --dry-run: batchId=' + manifest.batchId + ' tasks=' + manifest.taskIds.join(',') +
      ' conflictEdges=' + String(conflictEdges.length) + ' stateVersion=' + String(sess.state.stateVersion) + ' activePolls=0');
    return 0;
  }
  appendEvent(sess, 'batch_enqueued', { manifest, tasks: preflight.taskDescriptors }, now);
  writeSnapshot(sess, now);
  const report = {
    ...buildReport(true),
    stateVersion: sess.state.stateVersion,
  };
  if (jsonMode) writeJsonLine(report);
  else emitHuman('sched enqueue: batchId=' + manifest.batchId + ' admitted=' + manifest.taskIds.join(',') +
    ' stateVersion=' + String(sess.state.stateVersion) + ' activePolls=0');
  return 0;
}

// ---------------------------------------------------------------------------
// sched status (strictly read-only)
// ---------------------------------------------------------------------------

async function runStatus(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const parsed = parseFlags(argv, { values: ['state-dir', 'task'], booleans: ['json'] });
  const stateDir = resolve(requireFlag(parsed.values, 'state-dir'));
  const sess = openSession(stateDir);
  const state = sess.state;
  const taskFilter = parsed.values.task;
  if (taskFilter !== undefined && sess.state.tasks[taskFilter] === undefined) {
    throw new SchedCliError('INVALID_ARGUMENTS', 'unknown task: ' + taskFilter);
  }
  const taskIds = state.taskOrder.filter((id) => state.tasks[id] !== undefined);
  const selectedIds = taskFilter === undefined ? taskIds : [taskFilter];
  const tasks = selectedIds.map((id) => taskStateSummary(state.tasks[id] as SchedulerTaskState));
  const leases = sess.store.listClaimLeases();
  const activeClaims = leases.map((lease) => ({
    taskId: lease.taskId,
    claimId: lease.claimId,
    dispatchId: lease.dispatchId,
    ownerId: lease.ownerId,
    ownerPid: lease.ownerPid,
    workdir: lease.workdir,
    acquiredAt: lease.acquiredAt,
    renewedAt: lease.renewedAt,
    leaseExpiresAt: lease.leaseExpiresAt,
  }));
  const openEscalations = Object.values(state.escalations).filter((packet) => packet.status === 'open');
  let fullCheckLock: Record<string, unknown>;
  try {
    const inspection = inspectFullCheckSlot(stateDir);
    fullCheckLock = {
      locked: inspection.locked,
      lockPath: inspection.lockPath,
      corrupt: inspection.corrupt,
      pidAlive: inspection.pidAlive,
      ageMs: inspection.ageMs,
      record: inspection.record === null
        ? null
        : {
            schemaVersion: inspection.record.schemaVersion,
            pid: inspection.record.pid,
            uid: inspection.record.uid,
            ownerId: inspection.record.ownerId,
            taskId: inspection.record.taskId,
            acquiredAt: inspection.record.acquiredAt,
          },
    };
  } catch (error) {
    fullCheckLock = { locked: null, error: error instanceof Error ? error.message : String(error) };
  }
  const report = {
    schemaVersion: 1,
    ok: true,
    command: 'sched-status',
    activePolls: 0,
    batchId: state.batchId,
    batchStatus: state.batchStatus,
    stateVersion: state.stateVersion,
    counts: taskCounts(state),
    tasks,
    activeClaims,
    openEscalations,
    fullCheckLock,
  };
  if (jsonMode) writeJsonLine(report);
  else {
    const lines = [
      'sched status: batchId=' + String(state.batchId) + ' batchStatus=' + state.batchStatus +
        ' stateVersion=' + String(state.stateVersion) + ' activePolls=0',
      'counts: total=' + String(report.counts.total) + ' ' +
        Object.keys(report.counts.byStatus).sort().map((key) => key + '=' + String(report.counts.byStatus[key])).join(' '),
      'tasks:',
      ...tasks.map((task) => '  - ' + String(task.id) + ' role=' + String(task.role) + ' status=' + String(task.status) +
        ' attempt=' + String(task.attempt) + ' escalations=' + String(task.openEscalationId ?? 'none')),
      'activeClaims: ' + String(activeClaims.length) + ' openEscalations: ' + String(openEscalations.length) +
        ' fullCheckLock.locked=' + String(fullCheckLock.locked),
    ];
    emitHuman(lines.join('\n'));
  }
  return 0;
}

// ---------------------------------------------------------------------------
// sched feedback
// ---------------------------------------------------------------------------

interface FeedbackPlanEntry {
  eventId: string;
  type: string;
  payload: Record<string, unknown>;
  at: string;
}

interface FeedbackRecordHit {
  digest: string;
  plan: FeedbackPlanEntry[];
  routing: RoutingDecision | null;
}

function findFeedbackRecord(sess: Session, eventId: string): FeedbackRecordHit | null {
  for (const event of sess.events) {
    const record = event.payload.feedbackRecord;
    if (!isPlainRecord(record)) continue;
    if (record.eventId !== eventId) continue;
    const digest = typeof record.digest === 'string' ? record.digest : '';
    const plan: FeedbackPlanEntry[] = [];
    if (Array.isArray(event.payload.feedbackPlan)) {
      for (const entry of event.payload.feedbackPlan) {
        if (!isPlainRecord(entry)) continue;
        if (typeof entry.eventId !== 'string' || typeof entry.type !== 'string' || !isPlainRecord(entry.payload)) continue;
        plan.push({
          eventId: entry.eventId,
          type: entry.type,
          payload: entry.payload,
          at: typeof entry.at === 'string' ? entry.at : event.at,
        });
      }
    }
    const routing = isPlainRecord(event.payload.feedbackRouting)
      ? (event.payload.feedbackRouting as unknown as RoutingDecision)
      : null;
    return { digest, plan, routing };
  }
  return null;
}

function stringListField(value: unknown, field: string, required: boolean): string[] | undefined {
  if (value === undefined) {
    if (required) return undefined;
    return undefined;
  }
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field ' + field + ' must be an array of strings');
  }
  return [...value] as string[];
}

function isSchedulerRole(value: unknown): value is SchedulerRole {
  return value === 'builder' || value === 'ops' || value === 'auditor' || value === 'reviewer';
}

function buildFeedbackInputForCommand(
  raw: Record<string, unknown>,
  task: SchedulerTaskState,
  meta: { repoDir: string; config: Record<string, unknown> },
  nowDefault: string,
): SchedFeedbackEvent {
  const taskId = raw.taskId as string;
  const role = isSchedulerRole(raw.role) ? raw.role : task.descriptor.role;
  const dispatchId = typeof raw.dispatchId === 'string' && raw.dispatchId !== ''
    ? raw.dispatchId
    : task.activeClaim?.dispatchId ?? 'dispatch-unknown';
  let at = nowDefault;
  if (raw.at !== undefined) {
    if (typeof raw.at !== 'string' || raw.at.trim() === '' || !Number.isFinite(Date.parse(raw.at))) {
      throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field at must be an ISO timestamp string');
    }
    at = raw.at;
  }
  let exitCode: number | null = null;
  if (raw.exitCode !== undefined) {
    if (raw.exitCode !== null && typeof raw.exitCode !== 'number') {
      throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field exitCode must be a number or null');
    }
    exitCode = raw.exitCode as number | null;
  }
  const input: SchedFeedbackEvent = { taskId, dispatchId, at, role, exitCode };

  if (typeof raw.timedOut === 'boolean') input.timedOut = raw.timedOut;
  if (typeof raw.networkError === 'boolean') input.networkError = raw.networkError;
  if (typeof raw.stdoutSnippet === 'string') input.stdoutSnippet = raw.stdoutSnippet;
  if (typeof raw.stderrSnippet === 'string') input.stderrSnippet = raw.stderrSnippet;
  const quotaPatterns = stringListField(raw.quotaPatterns, 'quotaPatterns', false);
  if (quotaPatterns !== undefined) input.quotaPatterns = quotaPatterns;
  const authPatterns = stringListField(raw.authPatterns, 'authPatterns', false);
  if (authPatterns !== undefined) input.authPatterns = authPatterns;
  if (raw.deliveryCommit === null || typeof raw.deliveryCommit === 'string') input.deliveryCommit = raw.deliveryCommit;
  else if (raw.deliveryCommit !== undefined) throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field deliveryCommit must be a string or null');
  if (raw.deliveryTree === null || typeof raw.deliveryTree === 'string') input.deliveryTree = raw.deliveryTree;
  else if (raw.deliveryTree !== undefined) throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field deliveryTree must be a string or null');
  if (raw.receiptPath === null || typeof raw.receiptPath === 'string') input.receiptPath = raw.receiptPath;
  else if (raw.receiptPath !== undefined) throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field receiptPath must be a string or null');

  if (raw.mechanicalCheck !== undefined) {
    if (raw.mechanicalCheck === null) {
      input.mechanicalCheck = null;
    } else if (isPlainRecord(raw.mechanicalCheck) && typeof raw.mechanicalCheck.ok === 'boolean') {
      const findingsRaw = raw.mechanicalCheck.findings;
      const findings: Array<{ code: string; message: string }> = [];
      if (Array.isArray(findingsRaw)) {
        for (const finding of findingsRaw) {
          if (!isPlainRecord(finding) || typeof finding.code !== 'string' || typeof finding.message !== 'string') {
            throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field mechanicalCheck.findings is invalid');
          }
          findings.push({ code: finding.code, message: finding.message });
        }
      } else if (findingsRaw !== undefined) {
        throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field mechanicalCheck.findings must be an array');
      }
      input.mechanicalCheck = { ok: raw.mechanicalCheck.ok, findings };
    } else {
      throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field mechanicalCheck must be null or {ok, findings[]}');
    }
  }

  if (raw.auditConclusion !== undefined) {
    const value = raw.auditConclusion;
    if (value === null || value === 'ACCEPTED_WITH_LIMITATION' || value === 'CHANGES_REQUESTED' || value === 'BLOCKED') {
      input.auditConclusion = value as DispatchFeedbackInput['auditConclusion'];
    } else {
      throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field auditConclusion must be ACCEPTED_WITH_LIMITATION, CHANGES_REQUESTED, BLOCKED or null');
    }
  }
  if (raw.auditFindings !== undefined) {
    if (!Array.isArray(raw.auditFindings)) throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field auditFindings must be an array');
    const findings: Array<{ severity: string; message: string }> = [];
    for (const finding of raw.auditFindings) {
      if (!isPlainRecord(finding) || typeof finding.severity !== 'string' || typeof finding.message !== 'string') {
        throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field auditFindings entries must be {severity, message}');
      }
      findings.push({ severity: finding.severity, message: finding.message });
    }
    input.auditFindings = findings;
  }
  if (raw.scopeAmbiguousReason === null || typeof raw.scopeAmbiguousReason === 'string') {
    input.scopeAmbiguousReason = raw.scopeAmbiguousReason;
  } else if (raw.scopeAmbiguousReason !== undefined) {
    throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field scopeAmbiguousReason must be a string or null');
  }
  if (raw.budgetDenied !== undefined) {
    if (raw.budgetDenied === null) input.budgetDenied = null;
    else if (isPlainRecord(raw.budgetDenied) && typeof raw.budgetDenied.code === 'string' && typeof raw.budgetDenied.message === 'string') {
      input.budgetDenied = { code: raw.budgetDenied.code, message: raw.budgetDenied.message };
    } else {
      throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field budgetDenied must be null or {code, message}');
    }
  }
  if (raw.redlineViolation !== undefined) {
    if (raw.redlineViolation === null) input.redlineViolation = null;
    else if (isPlainRecord(raw.redlineViolation) && typeof raw.redlineViolation.code === 'string' && typeof raw.redlineViolation.message === 'string') {
      const changedPaths = raw.redlineViolation.changedPaths;
      if (changedPaths !== undefined && (!Array.isArray(changedPaths) || changedPaths.some((item) => typeof item !== 'string'))) {
        throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field redlineViolation.changedPaths must be an array of strings');
      }
      input.redlineViolation = {
        code: raw.redlineViolation.code,
        message: raw.redlineViolation.message,
        ...(changedPaths !== undefined ? { changedPaths: [...(changedPaths as string[])] } : {}),
      };
    } else {
      throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field redlineViolation must be null or {code, message, changedPaths?}');
    }
  }
  if (raw.runContinueState !== undefined) {
    if (raw.runContinueState !== null && !isPlainRecord(raw.runContinueState)) {
      throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field runContinueState must be an object or null');
    }
    input.runContinueState = raw.runContinueState as DispatchFeedbackInput['runContinueState'];
  }
  if (raw.runContinueObservation !== undefined) {
    if (raw.runContinueObservation !== null && !isPlainRecord(raw.runContinueObservation)) {
      throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event field runContinueObservation must be an object or null');
    }
    input.runContinueObservation = raw.runContinueObservation as DispatchFeedbackInput['runContinueObservation'];
  }
  let available = stringListField(raw.availableFallbackModels, 'availableFallbackModels', false);
  const modelValue = typeof raw.exhaustedModel === 'string' && raw.exhaustedModel !== ''
    ? raw.exhaustedModel
    : typeof raw.model === 'string' && raw.model !== ''
      ? raw.model
      : task.activeClaim?.modelHint ?? null;
  if (available === undefined) {
    const ctx = readModelsContext(undefined, meta.config, meta.repoDir);
    const resolved = resolveTaskProfile(ctx, role);
    if (resolved.candidates.length > 0) available = resolved.candidates.filter((candidate) => candidate !== modelValue);
  }
  if (available !== undefined && modelValue !== null) {
    available = available.filter((candidate) => candidate !== modelValue);
  }
  if (available !== undefined) input.availableFallbackModels = available;
  if (modelValue !== null) input.model = modelValue;
  const evidenceRefs = stringListField(raw.evidenceRefs, 'evidenceRefs', false);
  if (evidenceRefs !== undefined) input.evidenceRefs = evidenceRefs;
  if (typeof raw.stateDirHint === 'string') input.stateDirHint = raw.stateDirHint;
  return input;
}

async function runFeedback(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const parsed = parseFlags(argv, { values: ['state-dir', 'event', 'now'], booleans: ['json'] });
  const stateDir = resolve(requireFlag(parsed.values, 'state-dir'));
  const eventPath = resolve(requireFlag(parsed.values, 'event'));
  const nowDefault = parseNow(parsed.values.now);
  const rawEvent = readJsonFile(eventPath, 'feedback event');
  if (!isPlainRecord(rawEvent)) {
    throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event must be a JSON object', 2, { path: eventPath });
  }
  if (typeof rawEvent.eventId !== 'string' || rawEvent.eventId.trim() === '') {
    throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event requires a non-empty string eventId', 2, { path: eventPath });
  }
  if (typeof rawEvent.taskId !== 'string' || rawEvent.taskId.trim() === '') {
    throw new SchedCliError('INVALID_ARGUMENTS', 'feedback event requires a non-empty string taskId', 2, { path: eventPath });
  }
  const eventId = rawEvent.eventId;
  const taskId = rawEvent.taskId;
  const digest = sha256Hex(canonicalJson(rawEvent));
  const sess = openSession(stateDir);
  const meta = sess.store.readMeta();
  const existing = findFeedbackRecord(sess, eventId);
  if (existing !== null) {
    if (existing.digest !== digest) {
      throw new SchedCliError(
        'EVENT_CONFLICT',
        'feedback eventId ' + eventId + ' was already recorded with a different payload',
        2,
        { path: eventPath },
      );
    }
    let appended = 0;
    try {
      for (const entry of existing.plan) {
        if (sess.state.appliedEventIds[entry.eventId] !== undefined) continue;
        appendEvent(sess, entry.type as SchedulerEventType, entry.payload, entry.at, entry.eventId);
        appended += 1;
      }
    } catch (error) {
      if (error instanceof SchedulerCoreError) {
        throw new SchedCliError(error.code === 'EVENT_CONFLICT' ? 'EVENT_CONFLICT' : 'FEEDBACK_REJECTED', error.message, error.code === 'EVENT_CONFLICT' ? 2 : 1);
      }
      throw error;
    }
    if (appended > 0) writeSnapshot(sess, nowDefault);
    const task = sess.state.tasks[taskId];
    if (task !== undefined && task.activeClaim === null) releaseLeaseQuietly(sess.store, taskId);
    const report = {
      schemaVersion: 1,
      ok: true,
      command: 'sched-feedback',
      activePolls: 0,
      action: appended > 0 ? 'recorded' : 'idempotent',
      taskId,
      routingDecision: existing.routing,
      taskState: task === undefined ? null : taskStateSummary(task),
      batchStatus: sess.state.batchStatus,
      stateVersion: sess.state.stateVersion,
    };
    if (jsonMode) writeJsonLine(report);
    else emitHuman('sched feedback: action=' + report.action + ' taskId=' + taskId + ' stateVersion=' + String(report.stateVersion) + ' activePolls=0');
    return 0;
  }
  const task = sess.state.tasks[taskId];
  if (task === undefined) {
    throw new SchedCliError('INVALID_ARGUMENTS', 'unknown task: ' + taskId, 2, { path: eventPath });
  }
  const rawDispatchId = typeof rawEvent.dispatchId === 'string' ? rawEvent.dispatchId : '';
  if (rawDispatchId !== '' && task.quarantinedDispatches.includes(rawDispatchId)) {
    throw new SchedCliError(
      'FEEDBACK_REJECTED',
      'late feedback for quarantined dispatch ' + rawDispatchId + ' is rejected for task ' + taskId,
      1,
    );
  }
  const input = buildFeedbackInputForCommand(rawEvent, task, meta, nowDefault);
  let planned: { decision: RoutingDecision; planned: PlannedEvent[] };
  try {
    planned = planFeedbackRouting(sess.state, input);
  } catch (error) {
    if (error instanceof SchedulerCoreError) {
      throw new SchedCliError('FEEDBACK_REJECTED', error.message, 1);
    }
    throw error;
  }
  const childIds = planned.planned.map(
    (event, index) => eventId + ':' + String(index + 1) + ':' + event.type,
  );
  const planEntries: FeedbackPlanEntry[] = planned.planned.map((event, index) => ({
    eventId: childIds[index] as string,
    type: event.type,
    payload: event.payload,
    at: input.at,
  }));
  const firstPayload: Record<string, unknown> = {
    ...planned.planned[0].payload,
    feedbackRecord: { eventId, digest },
    feedbackPlan: planEntries,
    feedbackRouting: planned.decision,
  };
  try {
    appendEvent(sess, planned.planned[0].type, firstPayload, input.at, childIds[0]);
    for (let index = 1; index < planned.planned.length; index += 1) {
      appendEvent(sess, planned.planned[index].type, planned.planned[index].payload, input.at, childIds[index]);
    }
  } catch (error) {
    if (error instanceof SchedulerCoreError) {
      if (error.code === 'EVENT_CONFLICT' || error.code === 'EVENT_SEQ_MISMATCH') {
        throw new SchedCliError('EVENT_CONFLICT', error.message, 2);
      }
      throw new SchedCliError('FEEDBACK_REJECTED', error.message, 1);
    }
    if (error instanceof SchedCliError) throw error;
    throw error;
  }
  const afterTask = sess.state.tasks[taskId] as SchedulerTaskState;
  if (afterTask.activeClaim === null) releaseLeaseQuietly(sess.store, taskId);
  writeSnapshot(sess, input.at);
  const report = {
    schemaVersion: 1,
    ok: true,
    command: 'sched-feedback',
    activePolls: 0,
    action: 'recorded',
    taskId,
    routingDecision: planned.decision,
    taskState: taskStateSummary(afterTask),
    batchStatus: sess.state.batchStatus,
    stateVersion: sess.state.stateVersion,
  };
  if (jsonMode) writeJsonLine(report);
  else emitHuman('sched feedback: recorded taskId=' + taskId + ' kind=' + planned.decision.feedbackKind +
    ' nextStatus=' + afterTask.status + ' stateVersion=' + String(sess.state.stateVersion) + ' activePolls=0');
  return 0;
}

// ---------------------------------------------------------------------------
// sched escalate
// ---------------------------------------------------------------------------

async function runEscalate(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const parsed = parseFlags(argv, { values: ['state-dir', 'id', 'resolution', 'now'], booleans: ['json'] });
  const stateDir = resolve(requireFlag(parsed.values, 'state-dir'));
  const escalationId = requireFlag(parsed.values, 'id');
  const resolutionPath = resolve(requireFlag(parsed.values, 'resolution'));
  const fallbackNow = parseNow(parsed.values.now);
  const sess = openSession(stateDir);
  const raw = readJsonFile(resolutionPath, 'escalation resolution');
  if (!isPlainRecord(raw)) {
    throw new SchedCliError('INVALID_ARGUMENTS', 'escalation resolution must be a JSON object', 2, { path: resolutionPath });
  }
  const code = raw.code;
  if (typeof code !== 'string' || !(RESOLUTION_CODES as readonly string[]).includes(code)) {
    throw new SchedCliError(
      'INVALID_ARGUMENTS',
      'resolution.code must be one of: ' + RESOLUTION_CODES.join(', '),
      2,
      { path: resolutionPath },
    );
  }
  const note = raw.note;
  if (typeof note !== 'string' || note.trim() === '') {
    throw new SchedCliError('INVALID_ARGUMENTS', 'resolution.note must be a non-empty string', 2, { path: resolutionPath });
  }
  const resolvedBy = raw.resolvedBy;
  if (typeof resolvedBy !== 'string' || resolvedBy.trim() === '') {
    throw new SchedCliError('INVALID_ARGUMENTS', 'resolution.resolvedBy must be a non-empty string', 2, { path: resolutionPath });
  }
  let resolvedAt = fallbackNow;
  if (raw.resolvedAt !== undefined) {
    if (typeof raw.resolvedAt !== 'string' || raw.resolvedAt.trim() === '' || !Number.isFinite(Date.parse(raw.resolvedAt))) {
      throw new SchedCliError('INVALID_ARGUMENTS', 'resolution.resolvedAt must be an ISO timestamp string', 2, { path: resolutionPath });
    }
    resolvedAt = raw.resolvedAt;
  }
  let reworkBatchId: string | undefined;
  if (raw.reworkBatchId !== undefined) {
    if (typeof raw.reworkBatchId !== 'string' || raw.reworkBatchId.trim() === '') {
      throw new SchedCliError('INVALID_ARGUMENTS', 'resolution.reworkBatchId must be a non-empty string when present', 2, { path: resolutionPath });
    }
    reworkBatchId = raw.reworkBatchId;
  }
  const resolution = {
    code: code as EscalationActionHint['code'],
    note,
    resolvedBy,
    resolvedAt,
    ...(reworkBatchId !== undefined ? { reworkBatchId } : {}),
  };
  const escalation = sess.state.escalations[escalationId];
  if (escalation === undefined) {
    throw new SchedCliError(
      'INVALID_ARGUMENTS',
      'unknown escalation: ' + escalationId,
      2,
      { hint: 'flow sched status --json lists openEscalations' },
    );
  }
  if (escalation.status === 'resolved') {
    const previous = escalation.resolution;
    const same = previous !== undefined && previous.code === resolution.code && previous.note === resolution.note &&
      previous.resolvedBy === resolution.resolvedBy;
    if (!same) {
      throw new SchedCliError(
        'INVALID_ESCALATION_RESOLUTION',
        'escalation ' + escalationId + ' is already resolved with a different resolution',
        1,
      );
    }
    const task = sess.state.tasks[escalation.taskId];
    const report = {
      schemaVersion: 1,
      ok: true,
      command: 'sched-escalate',
      activePolls: 0,
      escalationId,
      taskId: escalation.taskId,
      nextTaskState: task?.status ?? null,
      nextBatchState: sess.state.batchStatus,
      stateVersion: sess.state.stateVersion,
      alreadyResolved: true,
    };
    if (jsonMode) writeJsonLine(report);
    else emitHuman('sched escalate: escalation ' + escalationId + ' was already resolved (activePolls=0)');
    return 0;
  }
  if (escalation.status !== 'open') {
    throw new SchedCliError('INVALID_ESCALATION_RESOLUTION', 'escalation ' + escalationId + ' is not open (status=' + escalation.status + ')', 1);
  }
  try {
    validateEscalationResolution(sess.state, escalationId, resolution);
  } catch (error) {
    if (error instanceof SchedulerCoreError) {
      throw new SchedCliError('INVALID_ESCALATION_RESOLUTION', error.message, 1);
    }
    throw error;
  }
  appendEvent(sess, 'escalation_resolved', { escalationId, resolution }, fallbackNow);
  const resolvedEscalationIds = [escalationId];
  if (resolution.code === 'adopt_and_close') {
    // One explicit lead adoption closes the other lead_adoption_required gates of the
    // same batch (accepted audit + its audited builders); nothing is auto-adopted.
    const others = Object.values(sess.state.escalations).filter(
      (packet) =>
        packet.status === 'open' &&
        packet.escalationId !== escalationId &&
        packet.batchId === escalation.batchId &&
        packet.trigger === 'lead_adoption_required' &&
        packet.target === 'lead',
    );
    for (const other of others) {
      try {
        validateEscalationResolution(sess.state, other.escalationId, resolution);
      } catch {
        continue;
      }
      appendEvent(sess, 'escalation_resolved', { escalationId: other.escalationId, resolution }, fallbackNow);
      resolvedEscalationIds.push(other.escalationId);
      const otherTask = sess.state.tasks[other.taskId];
      if (otherTask !== undefined && otherTask.activeClaim === null) releaseLeaseQuietly(sess.store, other.taskId);
    }
  }
  const task = sess.state.tasks[escalation.taskId];
  if (task !== undefined && task.activeClaim === null) releaseLeaseQuietly(sess.store, escalation.taskId);
  writeSnapshot(sess, fallbackNow);
  const report = {
    schemaVersion: 1,
    ok: true,
    command: 'sched-escalate',
    activePolls: 0,
    escalationId,
    taskId: escalation.taskId,
    nextTaskState: task?.status ?? null,
    nextBatchState: sess.state.batchStatus,
    stateVersion: sess.state.stateVersion,
    resolvedEscalationIds,
  };
  if (jsonMode) writeJsonLine(report);
  else emitHuman('sched escalate: ' + escalationId + ' resolved code=' + resolution.code + ' taskState=' +
    String(report.nextTaskState) + ' batchState=' + report.nextBatchState + ' activePolls=0');
  return 0;
}

// ---------------------------------------------------------------------------
// sched recover
// ---------------------------------------------------------------------------

async function runRecover(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const parsed = parseFlags(argv, { values: ['state-dir', 'now'], booleans: ['dry-run', 'json'] });
  const stateDir = resolve(requireFlag(parsed.values, 'state-dir'));
  const now = parseNow(parsed.values.now);
  const dryRun = parsed.booleans['dry-run'] === true;
  const sess = openSession(stateDir);
  const stale = sess.store.inspectStaleClaims({ now });
  const reclaimed: Array<Record<string, unknown>> = [];
  const quarantined: Array<Record<string, unknown>> = [];
  for (const item of stale) {
    const claim = item.claim;
    const task = sess.state.tasks[claim.taskId];
    const canApply = task !== undefined && ACTIVE_CLAIM_STATUSES.includes(task.status);
    if (!dryRun) {
      if (canApply) {
        appendEvent(sess, 'claim_revoked', { taskId: claim.taskId, reason: 'stale claim (' + item.reason + ')' }, now);
        appendEvent(sess, 'process_reaped', { taskId: claim.taskId, pid: claim.ownerPid, reason: item.reason }, now);
        appendEvent(sess, 'worktree_frozen', {
          taskId: claim.taskId,
          workdir: claim.workdir,
          dispatchId: claim.dispatchId,
        }, now);
        if (item.quarantineLateOutput) {
          appendEvent(sess, 'late_artifact_quarantined', {
            taskId: claim.taskId,
            dispatchId: claim.dispatchId,
            reason: 'stale claim recovered (' + item.reason + ')',
          }, now);
        }
      }
      releaseLeaseQuietly(sess.store, claim.taskId);
    }
    reclaimed.push({
      taskId: claim.taskId,
      claimId: claim.claimId,
      dispatchId: claim.dispatchId,
      ownerPid: claim.ownerPid,
      reason: item.reason,
      events: canApply
        ? ['claim_revoked', 'process_reaped', 'worktree_frozen', ...(item.quarantineLateOutput ? ['late_artifact_quarantined'] : [])]
        : [],
      applied: canApply,
    });
    if (item.quarantineLateOutput) {
      quarantined.push({ taskId: claim.taskId, dispatchId: claim.dispatchId, reason: item.reason });
    }
  }
  if (!dryRun && stale.length > 0) writeSnapshot(sess, now);
  const report = {
    schemaVersion: 1,
    ok: true,
    command: 'sched-recover',
    activePolls: 0,
    dryRun,
    reclaimed,
    quarantined,
    escalated: [],
    stateVersion: sess.state.stateVersion,
  };
  if (jsonMode) writeJsonLine(report);
  else emitHuman('sched recover' + (dryRun ? ' --dry-run' : '') + ': staleClaims=' + String(stale.length) +
    ' quarantined=' + String(quarantined.length) + ' stateVersion=' + String(sess.state.stateVersion) + ' activePolls=0');
  return 0;
}

// ---------------------------------------------------------------------------
// sched cancel
// ---------------------------------------------------------------------------

async function runCancel(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const parsed = parseFlags(argv, { values: ['state-dir', 'task', 'reason', 'now'], booleans: ['json'] });
  const stateDir = resolve(requireFlag(parsed.values, 'state-dir'));
  const reason = requireFlag(parsed.values, 'reason');
  if (reason.trim() === '') throw new SchedCliError('INVALID_ARGUMENTS', '--reason must be non-empty');
  const now = parseNow(parsed.values.now);
  const taskFilter = parsed.values.task;
  const sess = openSession(stateDir);
  if (taskFilter !== undefined) {
    const task = sess.state.tasks[taskFilter];
    if (task === undefined) throw new SchedCliError('INVALID_ARGUMENTS', 'unknown task: ' + taskFilter);
    if (task.status === 'completed' || task.status === 'cancelled') {
      throw new SchedCliError('INVALID_ARGUMENTS', 'task ' + taskFilter + ' is already terminal (' + task.status + ')');
    }
    appendEvent(sess, 'task_cancelled', { taskId: taskFilter, reason }, now);
    releaseLeaseQuietly(sess.store, taskFilter);
    writeSnapshot(sess, now);
    const report = {
      schemaVersion: 1,
      ok: true,
      command: 'sched-cancel',
      activePolls: 0,
      cancelledTaskIds: [taskFilter],
      batchStatus: sess.state.batchStatus,
      stateVersion: sess.state.stateVersion,
    };
    if (jsonMode) writeJsonLine(report);
    else emitHuman('sched cancel: task ' + taskFilter + ' cancelled; batchStatus=' + report.batchStatus + ' activePolls=0');
    return 0;
  }
  if (sess.state.batchStatus === 'cancelled' || sess.state.batchStatus === 'completed') {
    throw new SchedCliError('INVALID_ARGUMENTS', 'batch is already terminal (' + sess.state.batchStatus + ')');
  }
  const cancelled = sess.state.taskOrder.filter((id) => {
    const task = sess.state.tasks[id];
    return task !== undefined && task.status !== 'completed' && task.status !== 'cancelled';
  });
  appendEvent(sess, 'batch_cancelled', { reason }, now);
  for (const id of cancelled) releaseLeaseQuietly(sess.store, id);
  writeSnapshot(sess, now);
  const report = {
    schemaVersion: 1,
    ok: true,
    command: 'sched-cancel',
    activePolls: 0,
    cancelledTaskIds: cancelled,
    batchStatus: sess.state.batchStatus,
    stateVersion: sess.state.stateVersion,
  };
  if (jsonMode) writeJsonLine(report);
  else emitHuman('sched cancel: batch cancelled; tasks=' + cancelled.join(',') + ' batchStatus=' + report.batchStatus + ' activePolls=0');
  return 0;
}

// ---------------------------------------------------------------------------
// sched tick
// ---------------------------------------------------------------------------

interface TickDispatchedRecord {
  taskId: string;
  dispatchId: string;
  role: SchedulerRole;
  backend: BackendKind;
  status: string;
  workdir?: string;
  exitCode?: number | null;
  failureKind?: string;
  feedbackKind?: string;
  sessionRef?: string;
  outboxPath?: string;
}

interface TickSummary {
  rounds: number;
  claimed: number;
  completed: number;
  asyncPending: number;
  manualOutbox: number;
  blocked: number;
  escalationsOpened: number;
  waiting: number;
}

interface DispatchContext {
  backend: BackendKind;
  bridgeCmd?: string;
  modelsCtx: ModelsContext;
  repoDir: string;
  stateDir: string;
  at: string;
  budgetLedger?: string;
  budgetApprovalRef?: string;
  escalated: string[];
  actions: string[];
  outboxPaths: string[];
  summary: TickSummary;
  runtimeError?: { code: string; message: string; exitCode: number };
}

function checkFullCheckContention(stateDir: string, nowMs: number): SchedCliError | null {
  const inspection = inspectFullCheckSlot(stateDir, { nowMs });
  if (!inspection.locked) return null;
  if (inspection.corrupt) {
    return new SchedCliError(
      'FULL_CHECK_CONTENDED',
      'full-check.lock is corrupt; refusing to dispatch concurrently (OP-008)',
      1,
      { path: inspection.lockPath },
    );
  }
  const record = inspection.record;
  const stale = record !== null && inspection.pidAlive === false && inspection.ageMs !== null &&
    inspection.ageMs >= FULL_CHECK_LOCK_STALE_MS;
  if (stale) return null;
  return new SchedCliError(
    'FULL_CHECK_CONTENDED',
    'full-check.lock is held' +
      (record !== null ? ' by pid ' + String(record.pid) + ' (task ' + record.taskId + ', owner ' + record.ownerId + ')' : '') +
      '; refusing to dispatch concurrently (OP-008)',
    1,
    { path: inspection.lockPath },
  );
}

function pickAuditorTargetCommit(state: SchedulerState, descriptor: SchedulerTaskDescriptor): string | undefined {
  const targets = descriptor.auditTargets ?? descriptor.dependsOn;
  let chosen: string | undefined;
  for (const target of targets) {
    const task = state.tasks[target];
    if (task === undefined) continue;
    if (task.status !== 'builder_delivered' || task.mechanicalCheckPassed !== true) continue;
    if (typeof task.deliveryCommit === 'string' && task.deliveryCommit !== '') chosen = task.deliveryCommit;
  }
  return chosen;
}

function renderPromptDigest(
  repoDir: string,
  stateDir: string,
  descriptor: SchedulerTaskDescriptor,
  workdir: string,
  dispatchId: string,
): { promptPath: string; promptSha256: string } {
  const taskAbs = resolve(repoDir, descriptor.taskPath);
  const bookAbs = resolve(repoDir, descriptor.bookPath);
  let promptText: string;
  try {
    const result = buildDispatchPrompt({
      taskPath: taskAbs,
      ...(existsSync(bookAbs) ? { bookPath: bookAbs } : {}),
      force: false,
      cwd: repoDir,
      executionDir: workdir,
    });
    promptText = result.prompt;
  } catch (error) {
    throw new SchedCliError(
      'DISPATCH_FAILED',
      'cannot render dispatch prompt for ' + descriptor.id + ': ' + (error instanceof Error ? error.message : String(error)),
      1,
    );
  }
  return {
    promptPath: join(stateDir, 'prompts', dispatchId + '.md'),
    promptSha256: sha256Hex(promptText),
  };
}

function revertClaimAfterFailure(sess: Session, taskId: string, at: string): void {
  const task = sess.state.tasks[taskId];
  if (task !== undefined && ACTIVE_CLAIM_STATUSES.includes(task.status)) {
    try {
      appendEvent(sess, 'claim_revoked', { taskId, reason: 'dispatch failed before a routable outcome' }, at);
    } catch {
      // keep the original failure; recover can revoke a stuck claim
    }
  }
  releaseLeaseQuietly(sess.store, taskId);
}

function outcomeFailureFeedback(
  descriptor: SchedulerTaskDescriptor,
  task: SchedulerTaskState,
  dispatchId: string,
  outcome: DispatchOutcome,
  at: string,
  modelsCtx: ModelsContext,
): SchedFeedbackEvent {
  const failed = outcome.failureKind !== 'none' || outcome.exitCode !== 0;
  let stderrSnippet = outcome.stderrSnippet ?? '';
  const stdoutSnippet = outcome.stdoutSnippet ?? '';
  const combined = (stdoutSnippet + '\n' + stderrSnippet).toLowerCase();
  if (outcome.failureKind === 'quota' && !/quota|rate.?limit|too many requests|429/u.test(combined)) {
    stderrSnippet = (stderrSnippet.trim() === '' ? '' : stderrSnippet.trim() + '\n') +
      'quota exceeded (adapter failureKind=quota)';
  }
  if (outcome.failureKind === 'auth' && !/authentication|unauthorized|401|invalid api key|not logged in|login required|please log in|未登录|登录已过期/u.test(combined)) {
    stderrSnippet = (stderrSnippet.trim() === '' ? '' : stderrSnippet.trim() + '\n') +
      'authentication failed (adapter failureKind=auth)';
  }
  const input: SchedFeedbackEvent = {
    taskId: descriptor.id,
    dispatchId,
    at,
    role: descriptor.role,
    exitCode: outcome.exitCode ?? (failed ? 1 : 0),
    stdoutSnippet,
    stderrSnippet,
    ...(outcome.timedOut || outcome.failureKind === 'timeout' ? { timedOut: true } : {}),
    ...(outcome.failureKind === 'network' ? { networkError: true } : {}),
  };
  if (outcome.failureKind === 'quota') {
    const currentModel = outcome.modelServed ?? task.activeClaim?.modelHint ?? null;
    const resolved = resolveTaskProfile(modelsCtx, descriptor.role);
    if (resolved.candidates.length > 0) {
      input.availableFallbackModels = resolved.candidates.filter(
        (candidate) => candidate !== currentModel && !task.exhaustedModels.includes(candidate),
      );
    }
    if (currentModel !== null) input.model = currentModel;
  }
  return input;
}

async function dispatchOneTask(
  sess: Session,
  descriptor: SchedulerTaskDescriptor,
  ctx: DispatchContext,
): Promise<TickDispatchedRecord> {
  const task0 = sess.state.tasks[descriptor.id];
  if (task0 === undefined) throw new SchedCliError('INVALID_ARGUMENTS', 'unknown task descriptor: ' + descriptor.id);
  const at = ctx.at;
  const seq = sess.state.stateVersion + 1;
  const suffix = String(seq) + '-' + randomBytes(3).toString('hex');
  const claimId = 'c' + suffix;
  const dispatchId = 'dispatch-' + descriptor.id.replace(/[^A-Za-z0-9._-]/gu, '_') + '-' + suffix;
  const auditRole = descriptor.role === 'auditor' || descriptor.role === 'reviewer';
  const resolvedProfile = resolveTaskProfile(ctx.modelsCtx, descriptor.role);

  // Audit read-only hard gate BEFORE any side effect (no clone, no claim).
  if (auditRole) {
    const modelsPath = ctx.modelsCtx.modelsPath ?? join(ctx.repoDir, 'models.json');
    const gate = assertAllAuditorsReadOnly(modelsPath, descriptor.role, resolvedProfile.profile);
    if (!gate.ok) {
      if (gate.code === 'MODELS_CONFIG_ERROR') {
        throw new SchedCliError('MODELS_CONFIG_ERROR', gate.message, 2);
      }
      throw new SchedCliError(
        'AUDITOR_NOT_READONLY',
        gate.message,
        1,
        { hint: 'every auditor/reviewer candidate executor must set readOnly:true; no estimate shortcut exists' },
      );
    }
  }

  let workdir: string;
  let targetCommit: string | undefined;
  let clone: PreparedAuditorClone | undefined;
  try {
    if (auditRole) {
      targetCommit = pickAuditorTargetCommit(sess.state, descriptor);
      if (targetCommit === undefined) {
        throw new SchedCliError('INVALID_ARGUMENTS', 'auditor task ' + descriptor.id + ' has no delivered builder commit to audit', 1);
      }
      clone = prepareAuditorReadOnlyClone({
        repoDir: ctx.repoDir,
        stateDir: ctx.stateDir,
        taskId: descriptor.id,
        claimId,
        targetCommit,
      });
      workdir = clone.workdir;
    } else {
      const setupCommit = sess.state.setupCommit;
      if (setupCommit === null || !/^[0-9a-f]{40}$/u.test(setupCommit)) {
        throw new SchedCliError('INVALID_ARGUMENTS', 'batch has no valid setupCommit', 1);
      }
      const prepared = prepareBuilderWorktree({
        repoDir: ctx.repoDir,
        stateDir: ctx.stateDir,
        taskId: descriptor.id,
        claimId,
        setupCommit,
      });
      workdir = prepared.workdir;
    }
  } catch (error) {
    if (error instanceof SchedCliError) throw error;
    throw new SchedCliError(
      'DISPATCH_FAILED',
      'cannot prepare worktree/clone for ' + descriptor.id + ': ' + (error instanceof Error ? error.message : String(error)),
      1,
    );
  }

  const modelHint = chooseModelHint(task0, resolvedProfile.candidates, sess.events);
  const leaseExpiresAt = new Date(Date.parse(at) + sess.state.config.defaultLeaseTtlMs).toISOString();
  const claim: Record<string, unknown> = {
    claimId,
    dispatchId,
    ownerId: 'sched-cli:' + String(process.pid),
    ownerPid: process.pid,
    workdir,
    acquiredAt: at,
    leaseExpiresAt,
    backend: ctx.backend,
    profile: resolvedProfile.profile,
    modelHint,
    sessionId: task0.resumeSessionId,
  };
  let leaseToken: string | undefined;
  let claimedAppended = false;
  try {
    const lease = sess.store.claimTaskLease({
      claimId,
      dispatchId,
      taskId: descriptor.id,
      ownerId: 'sched-cli:' + String(process.pid),
      ownerPid: process.pid,
      workdir,
      now: at,
      leaseTtlMs: sess.state.config.defaultLeaseTtlMs,
    });
    leaseToken = lease.token;
    appendEvent(sess, 'task_claimed', { taskId: descriptor.id, claim }, at);
    claimedAppended = true;
    appendEvent(sess, 'dispatch_started', { taskId: descriptor.id, dispatchId }, at);
  } catch (error) {
    if (leaseToken !== undefined) {
      try {
        sess.store.releaseTaskLease({ taskId: descriptor.id, token: leaseToken });
      } catch {
        // recover will see a dead pid later
      }
    }
    if (claimedAppended) {
      try {
        appendEvent(sess, 'claim_revoked', { taskId: descriptor.id, reason: 'dispatch setup failed' }, at);
      } catch {
        // keep the original error
      }
    }
    if (error instanceof SchedulerStoreError && error.code === 'LEASE_CONFLICT') {
      throw new SchedCliError('LEASE_CONFLICT', 'task ' + descriptor.id + ' already has a claim lease; run flow sched recover', 1);
    }
    throw error;
  }
  ctx.summary.claimed += 1;
  ctx.actions.push('claim:' + descriptor.id);

  const prompt = renderPromptDigest(ctx.repoDir, ctx.stateDir, descriptor, workdir, dispatchId);
  const envelope: DispatchEnvelope = {
    schemaVersion: 1,
    protocol: 'pf-sched-bridge.v1',
    dispatchId,
    batchId: sess.state.batchId ?? 'unknown-batch',
    taskId: descriptor.id,
    role: descriptor.role,
    readOnly: auditRole ? true : descriptor.readOnly === true,
    workdir,
    setupCommit: sess.state.setupCommit as string,
    ...(targetCommit !== undefined ? { targetCommit } : {}),
    taskPath: descriptor.taskPath,
    bookPath: descriptor.bookPath,
    promptPath: prompt.promptPath,
    promptSha256: prompt.promptSha256,
    receiptPath: descriptor.receiptPath,
    profile: resolvedProfile.profile,
    modelHint,
    resumeSessionId: task0.resumeSessionId ?? null,
    timeoutMs: DEFAULT_DISPATCH_TIMEOUT_MS,
    maxFullCheckExclusive: false,
  };

  let result;
  try {
    result = executeScheduledDispatch({
      backend: ctx.backend,
      repoDir: ctx.repoDir,
      stateDir: ctx.stateDir,
      envelope,
      ...(ctx.modelsCtx.modelsPath !== null ? { modelsPath: ctx.modelsCtx.modelsPath } : {}),
      ...(ctx.bridgeCmd !== undefined ? { bridgeCmd: ctx.bridgeCmd } : {}),
      ...(ctx.budgetLedger !== undefined && ctx.budgetApprovalRef !== undefined
        ? { budgetLedger: ctx.budgetLedger, budgetApprovalRef: ctx.budgetApprovalRef }
        : {}),
      dryRun: false,
    });
  } catch (error) {
    revertClaimAfterFailure(sess, descriptor.id, at);
    if (error instanceof SchedulerBridgeError) {
      if (error.code === 'FORBIDDEN_BRIDGE_PORT') {
        throw new SchedCliError('FORBIDDEN_BRIDGE_PORT', error.message, 2);
      }
      throw new SchedCliError('BRIDGE_BLOCKED', error.message, 1);
    }
    if (error instanceof SchedCliError) throw error;
    throw new SchedCliError('DISPATCH_FAILED', error instanceof Error ? error.message : String(error), 1);
  }

  const outcome = result.outcome;
  const record: TickDispatchedRecord = {
    taskId: descriptor.id,
    dispatchId,
    role: descriptor.role,
    backend: ctx.backend,
    status: result.status,
    workdir,
    ...(outcome !== undefined ? { exitCode: outcome.exitCode, failureKind: outcome.failureKind } : {}),
    ...(result.sessionRef !== undefined ? { sessionRef: result.sessionRef } : {}),
    ...(result.outboxPath !== undefined ? { outboxPath: result.outboxPath } : {}),
  };

  const routeTickFeedback = (input: SchedFeedbackEvent): void => {
    const previousEscalations = new Set(Object.keys(sess.state.escalations));
    try {
      const applied = applyRoutingToSession(sess, input, at);
      record.feedbackKind = applied.decision.feedbackKind;
      for (const [escalationId, escalation] of Object.entries(sess.state.escalations)) {
        if (previousEscalations.has(escalationId)) continue;
        if (escalation.status !== 'open') continue;
        ctx.escalated.push(escalationId);
        ctx.actions.push('escalation:' + escalationId);
        try {
          sess.store.writeEscalationFile(escalationId, escalation as unknown as Record<string, unknown>);
        } catch {
          // the journal remains authoritative; escalation files are a convenience copy
        }
      }
      ctx.actions.push('feedback:' + descriptor.id + ':' + applied.decision.feedbackKind);
      const after = sess.state.tasks[descriptor.id];
      if (after !== undefined && after.activeClaim === null) releaseLeaseQuietly(sess.store, descriptor.id);
    } catch (error) {
      revertClaimAfterFailure(sess, descriptor.id, at);
      throw error;
    }
  };

  if (result.status === 'completed' && outcome !== undefined) {
    if (outcome.failureKind === 'bridge_blocked') {
      revertClaimAfterFailure(sess, descriptor.id, at);
      throw new SchedCliError('BRIDGE_BLOCKED', outcome.stderrSnippet || 'bridge blocked the dispatch', 1);
    }
    const failed = outcome.failureKind !== 'none' || outcome.exitCode !== 0;
    if (auditRole) {
      if (failed) {
        routeTickFeedback(outcomeFailureFeedback(descriptor, task0, dispatchId, outcome, at, ctx.modelsCtx));
      } else {
        const verification = verifyAuditorReadOnlyClone({
          clone: clone as PreparedAuditorClone,
          allowedPaths: descriptor.allowedPaths,
          receiptAbsPath: resolve(workdir, descriptor.receiptPath),
        });
        let feedbackInput: SchedFeedbackEvent;
        if (verification.unexpectedChanges.length > 0 || !verification.headUnchanged) {
          feedbackInput = {
            taskId: descriptor.id,
            dispatchId,
            at,
            role: descriptor.role,
            exitCode: outcome.exitCode ?? 0,
            redlineViolation: {
              code: 'AUDITOR_CLONE_TAMPERED',
              message: verification.headUnchanged
                ? 'auditor modified the read-only clone outside allowed paths'
                : 'auditor clone HEAD moved during the audit',
              changedPaths: verification.unexpectedChanges.map((change) => change.path),
            },
            ...(verification.auditConclusion !== null ? { auditConclusion: verification.auditConclusion } : {}),
          };
        } else {
          feedbackInput = {
            taskId: descriptor.id,
            dispatchId,
            at,
            role: descriptor.role,
            exitCode: outcome.exitCode ?? 0,
            stdoutSnippet: outcome.stdoutSnippet,
            stderrSnippet: outcome.stderrSnippet,
            auditConclusion: verification.auditConclusion,
            ...(verification.conclusionError !== undefined
              ? { auditFindings: [{ severity: 'error', message: verification.conclusionError }] }
              : {}),
          };
        }
        routeTickFeedback(feedbackInput);
      }
    } else if (failed) {
      routeTickFeedback(outcomeFailureFeedback(descriptor, task0, dispatchId, outcome, at, ctx.modelsCtx));
    } else {
      const setupCommit = sess.state.setupCommit as string;
      const mech = runPostBuilderMechanicalCheck({
        workdir,
        taskPath: descriptor.taskPath,
        receiptPath: descriptor.receiptPath,
        setupCommit,
      });
      const feedbackInput: SchedFeedbackEvent = {
        taskId: descriptor.id,
        dispatchId,
        at,
        role: descriptor.role,
        exitCode: outcome.exitCode ?? 0,
        stdoutSnippet: outcome.stdoutSnippet,
        stderrSnippet: outcome.stderrSnippet,
        deliveryCommit: mech.deliveryCommit,
        deliveryTree: mech.deliveryTree,
        receiptPath: descriptor.receiptPath,
        mechanicalCheck: { ok: mech.ok, findings: mech.findings },
      };
      routeTickFeedback(feedbackInput);
    }
  } else if (result.status === 'async_pending' || result.status === 'manual_outbox') {
    if (result.outboxPath !== undefined) {
      ctx.outboxPaths.push(result.outboxPath);
      ctx.actions.push('outbox:' + descriptor.id + ':' + result.outboxPath);
    }
  } else if (result.status === 'budget_denied' || (result.budgetError !== undefined && result.status === 'blocked')) {
    const budgetError = result.budgetError ?? { code: 'BUDGET_DENIED', message: 'budget denied' };
    routeTickFeedback({
      taskId: descriptor.id,
      dispatchId,
      at,
      role: descriptor.role,
      exitCode: null,
      budgetDenied: { code: budgetError.code, message: budgetError.message },
    });
    ctx.runtimeError = { code: 'BUDGET_DENIED', message: budgetError.code + ': ' + budgetError.message, exitCode: 1 };
  } else if (result.status === 'blocked' && outcome !== undefined) {
    const stderrText = outcome.stderrSnippet ?? '';
    if (outcome.failureKind === 'bridge_blocked') {
      revertClaimAfterFailure(sess, descriptor.id, at);
      throw new SchedCliError('BRIDGE_BLOCKED', stderrText || 'bridge blocked the dispatch', 1);
    }
    if (stderrText.includes('AUDITOR_NOT_READONLY')) {
      revertClaimAfterFailure(sess, descriptor.id, at);
      throw new SchedCliError('AUDITOR_NOT_READONLY', stderrText, 1);
    }
    if (stderrText.includes('MODELS_CONFIG_ERROR')) {
      revertClaimAfterFailure(sess, descriptor.id, at);
      throw new SchedCliError('MODELS_CONFIG_ERROR', stderrText, 2);
    }
    routeTickFeedback(outcomeFailureFeedback(descriptor, task0, dispatchId, outcome, at, ctx.modelsCtx));
  } else {
    revertClaimAfterFailure(sess, descriptor.id, at);
    throw new SchedCliError('DISPATCH_FAILED', 'dispatch backend returned unusable status: ' + result.status, 1);
  }

  if (record.status === 'completed') ctx.summary.completed += 1;
  else if (record.status === 'async_pending') ctx.summary.asyncPending += 1;
  else if (record.status === 'manual_outbox') ctx.summary.manualOutbox += 1;
  else ctx.summary.blocked += 1;
  ctx.actions.push('dispatch:' + descriptor.id + ':' + record.status);
  return record;
}

async function runTick(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const parsed = parseFlags(argv, {
    values: ['state-dir', 'backend', 'bridge-cmd', 'models', 'now'],
    booleans: ['once', 'dry-run', 'json'],
  });
  const stateDir = resolve(requireFlag(parsed.values, 'state-dir'));
  const backendRaw = parsed.values.backend;
  if (backendRaw !== undefined && backendRaw !== 'cli-run-task' && backendRaw !== 'bridge-command' && backendRaw !== 'manual-bridge') {
    throw new SchedCliError('INVALID_ARGUMENTS', 'invalid --backend=' + backendRaw + '; expected cli-run-task, bridge-command or manual-bridge');
  }
  const backend: BackendKind = backendRaw === undefined ? 'cli-run-task' : backendRaw;
  const bridgeCmd = parsed.values['bridge-cmd'];
  if (bridgeCmd !== undefined && backend !== 'bridge-command') {
    throw new SchedCliError('INVALID_ARGUMENTS', '--bridge-cmd is only valid with --backend=bridge-command');
  }
  const dryRun = parsed.booleans['dry-run'] === true;
  const once = parsed.booleans.once === true;
  const now = parseNow(parsed.values.now);
  const nowMs = Date.parse(now);
  const sess = openSession(stateDir);
  const meta = sess.store.readMeta();
  const stateConfig = meta.config as Record<string, unknown>;
  const modelsCtx = readModelsContext(parsed.values.models, stateConfig, meta.repoDir);
  if (parsed.values.models !== undefined && modelsCtx.loadError !== undefined) {
    throw new SchedCliError('MODELS_CONFIG_ERROR', modelsCtx.loadError, 2, {
      ...(modelsCtx.modelsPath !== null ? { path: modelsCtx.modelsPath } : {}),
    });
  }
  const budgetLedger = typeof stateConfig.budgetLedger === 'string' ? stateConfig.budgetLedger : undefined;
  const budgetApprovalRef = typeof stateConfig.budgetApprovalRef === 'string' ? stateConfig.budgetApprovalRef : undefined;
  const repoDir = meta.repoDir;
  const dispatchedRecords: TickDispatchedRecord[] = [];
  const summary: TickSummary = {
    rounds: 0,
    claimed: 0,
    completed: 0,
    asyncPending: 0,
    manualOutbox: 0,
    blocked: 0,
    escalationsOpened: 0,
    waiting: 0,
  };
  const ctx: DispatchContext = {
    backend,
    ...(bridgeCmd !== undefined ? { bridgeCmd } : {}),
    modelsCtx,
    repoDir,
    stateDir,
    at: now,
    ...(budgetLedger !== undefined && budgetApprovalRef !== undefined ? { budgetLedger, budgetApprovalRef } : {}),
    escalated: [],
    actions: [],
    outboxPaths: [],
    summary,
  };

  if (dryRun) {
    const claimable = selectNextClaimableTasks(sess.state);
    let contention: SchedCliError | null = null;
    if (claimable.length > 0) {
      try {
        contention = checkFullCheckContention(stateDir, nowMs);
      } catch {
        contention = null;
      }
    }
    const actions = claimable.map((descriptor) => 'would_claim:' + descriptor.id);
    const report: Record<string, unknown> = {
      schemaVersion: 1,
      ok: contention === null,
      command: 'sched-tick',
      activePolls: 0,
      dryRun: true,
      batchStatus: sess.state.batchStatus,
      actions,
      dispatched: [],
      escalated: [],
      outboxPaths: [],
      stateVersion: sess.state.stateVersion,
      summary: { ...summary, waiting: claimable.length },
      ...(contention !== null ? { error: { code: contention.code, message: contention.message } } : {}),
    };
    if (jsonMode) writeJsonLine(report);
    else emitHuman('sched tick --dry-run: batchStatus=' + sess.state.batchStatus + ' wouldClaim=' + claimable.map((d) => d.id).join(',') +
      ' stateVersion=' + String(sess.state.stateVersion) + ' activePolls=0');
    return contention === null ? 0 : contention.exitCode;
  }

  const initialClaimable = selectNextClaimableTasks(sess.state);
  if (initialClaimable.length > 0) {
    const contention = checkFullCheckContention(stateDir, nowMs);
    if (contention !== null) throw contention;
  }

  const maxRounds = once ? 1 : 64;
  for (let round = 0; round < maxRounds; round += 1) {
    const selected = selectNextClaimableTasks(sess.state);
    if (selected.length === 0) break;
    summary.rounds = round + 1;
    let progressed = false;
    for (const descriptor of selected) {
      const task = sess.state.tasks[descriptor.id];
      if (task === undefined) continue;
      if (!['admitted', 'rework_pending', 'resume_pending'].includes(task.status)) continue;
      if (task.activeClaim !== null) continue;
      const record = await dispatchOneTask(sess, descriptor, ctx);
      dispatchedRecords.push(record);
      progressed = true;
    }
    if (!progressed) break;
  }

  summary.waiting = sess.state.taskOrder.filter((id) => {
    const task = sess.state.tasks[id];
    return task !== undefined && ['admitted', 'queued', 'rework_pending', 'resume_pending'].includes(task.status);
  }).length;
  summary.escalationsOpened = ctx.escalated.length;

  const report: Record<string, unknown> = {
    schemaVersion: 1,
    ok: true,
    command: 'sched-tick',
    activePolls: 0,
    dryRun: false,
    batchStatus: sess.state.batchStatus,
    actions: ctx.actions,
    dispatched: dispatchedRecords,
    escalated: ctx.escalated,
    outboxPaths: ctx.outboxPaths,
    stateVersion: sess.state.stateVersion,
    summary,
  };
  if (ctx.escalated.length > 0) {
    report.ok = false;
    report.error = { code: 'ESCALATION_OPENED', message: 'escalation opened: ' + ctx.escalated.join(', ') };
  } else if (ctx.runtimeError !== undefined) {
    report.ok = false;
    report.error = { code: ctx.runtimeError.code, message: ctx.runtimeError.message };
  }
  if (jsonMode) writeJsonLine(report);
  else {
    emitHuman('sched tick: batchStatus=' + String(report.batchStatus) + ' dispatched=' + String(summary.claimed) +
      ' actions=' + String(ctx.actions.length) + ' escalated=' + String(ctx.escalated.length) +
      ' stateVersion=' + String(sess.state.stateVersion) + ' activePolls=0');
  }
  if (ctx.escalated.length > 0) return 1;
  if (ctx.runtimeError !== undefined) return ctx.runtimeError.exitCode;
  return 0;
}

// ---------------------------------------------------------------------------
// Dispatch entry
// ---------------------------------------------------------------------------

export async function runSched(argv: string[]): Promise<number> {
  const jsonMode = argv.includes('--json');
  const [sub, ...rest] = argv;
  if (sub === undefined) {
    return emitCliError(
      'sched',
      jsonMode,
      new SchedCliError(
        'MISSING_REQUIRED_FLAG',
        'missing sched subcommand; expected init|enqueue|tick|feedback|status|escalate|recover|cancel',
        2,
        { hint: 'flow help sched' },
      ),
    );
  }
  if (sub === 'help' || sub === '--help' || sub === '-h') {
    emitHuman(SCHED_USAGE);
    return 0;
  }
  if (rest.includes('--help') || rest.includes('-h')) {
    emitHuman(SCHED_USAGE);
    return 0;
  }
  const handlers: Record<string, (args: string[]) => Promise<number>> = {
    init: runInit,
    enqueue: runEnqueue,
    tick: runTick,
    feedback: runFeedback,
    status: runStatus,
    escalate: runEscalate,
    recover: runRecover,
    cancel: runCancel,
  };
  const handler = handlers[sub];
  if (handler === undefined) {
    return emitCliError(
      'sched',
      jsonMode,
      new SchedCliError(
        'UNKNOWN_SUBCOMMAND',
        'unknown sched subcommand: ' + sub + '; expected init|enqueue|tick|feedback|status|escalate|recover|cancel',
        2,
        { hint: 'flow help sched' },
      ),
    );
  }
  try {
    return await handler(rest);
  } catch (error) {
    return emitCliError('sched-' + sub, jsonMode, error);
  }
}
