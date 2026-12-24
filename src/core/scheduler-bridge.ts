/**
 * Offline scheduler bridge protocol (pf-sched-bridge.v1).
 *
 * This module is intentionally self-contained: only Node built-ins, the atomic
 * writer and the shared forbidden-host-port constants are imported. It never
 * talks to a host service, never writes agent-runs.jsonl and never treats an
 * unnamed bridge as a successful dispatch.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { TextDecoder } from 'node:util';
import { writeFileAtomic } from '../core/atomic.ts';
import { FORBIDDEN_HOST_PORTS } from '../core/job-dsh-transport.ts';

export const SCHED_BRIDGE_PROTOCOL = 'pf-sched-bridge.v1' as const;
export const SCHED_BRIDGE_ENV = 'FLOW_SCHED_BRIDGE_CMD' as const;
export const SCHED_BRIDGE_MAX_SNIPPET_BYTES = 4096;

export type BackendKind = 'cli-run-task' | 'bridge-command' | 'manual-bridge' | 'synthetic-fixture';

export type DispatchFailureKind =
  | 'none'
  | 'quota'
  | 'auth'
  | 'timeout'
  | 'network'
  | 'runtime'
  | 'bridge_blocked';

export interface DispatchEnvelope {
  schemaVersion: 1;
  protocol: 'pf-sched-bridge.v1';
  dispatchId: string;
  batchId: string;
  taskId: string;
  role: 'builder' | 'ops' | 'auditor' | 'reviewer';
  readOnly: boolean;
  workdir: string;
  setupCommit: string;
  targetCommit?: string;
  taskPath: string;
  bookPath: string;
  promptPath: string;
  promptSha256: string;
  receiptPath: string;
  profile: string;
  modelHint: string | null;
  resumeSessionId: string | null;
  timeoutMs: number;
  maxFullCheckExclusive: boolean;
}

export interface DispatchOutcome {
  schemaVersion: 1;
  dispatchId: string;
  transport: BackendKind;
  executorLabel: string;
  modelServed: string | null;
  sessionId: string | null;
  exitCode: number | null;
  signal: string;
  timedOut: boolean;
  failureKind: DispatchFailureKind;
  stdoutSnippet: string;
  stderrSnippet: string;
  receiptPresent: boolean;
  deliveryCommit: string | null;
  usage: { elapsedMs: number | null; tokens: number | null; turns: number | null } | null;
}

export interface BridgeAck {
  schemaVersion: 1;
  protocol: 'pf-sched-bridge.v1';
  dispatchId: string;
  accepted: boolean;
  mode: 'sync' | 'async';
  outcome?: DispatchOutcome;
  sessionRef?: string;
  reason?: string;
}

export type SchedulerBridgeErrorCode =
  | 'INVALID_ENVELOPE'
  | 'INVALID_BRIDGE_ACK'
  | 'INVALID_DISPATCH_OUTCOME'
  | 'FORBIDDEN_BRIDGE_PORT'
  | 'BRIDGE_BLOCKED'
  | 'BRIDGE_EXEC_FAILED';

export class SchedulerBridgeError extends Error {
  readonly code: SchedulerBridgeErrorCode;

  constructor(code: SchedulerBridgeErrorCode, message: string) {
    super(message);
    this.name = 'SchedulerBridgeError';
    this.code = code;
  }
}

const ROLES = ['builder', 'ops', 'auditor', 'reviewer'] as const;
const BACKENDS: readonly BackendKind[] = ['cli-run-task', 'bridge-command', 'manual-bridge', 'synthetic-fixture'];
const FAILURE_KINDS: readonly DispatchFailureKind[] = ['none', 'quota', 'auth', 'timeout', 'network', 'runtime', 'bridge_blocked'];
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function invalidEnvelope(message: string): never {
  throw new SchedulerBridgeError('INVALID_ENVELOPE', message);
}

function isFilenameSafeId(value: string): boolean {
  if (value === '.' || value === '..' || value.includes('..')) return false;
  return !/[\\/\u0000-\u001f]/u.test(value);
}

function utf8Length(value: string): number {
  return Buffer.byteLength(value, 'utf8');
}

/** Truncate to at most maxBytes of UTF-8 without leaving a broken code point. */
export function truncateUtf8Snippet(value: string, maxBytes: number = SCHED_BRIDGE_MAX_SNIPPET_BYTES): string {
  if (utf8Length(value) <= maxBytes) return value;
  const bytes = Buffer.from(value, 'utf8').subarray(0, Math.max(0, maxBytes));
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (let end = bytes.length; end >= 0; end -= 1) {
    try {
      return decoder.decode(bytes.subarray(0, end));
    } catch {
      // Try one byte shorter: the cut landed inside a multi-byte code point.
    }
  }
  return '';
}

export function validateDispatchEnvelope(raw: unknown): DispatchEnvelope {
  if (!isRecord(raw)) invalidEnvelope('dispatch envelope must be an object');
  if (raw.schemaVersion !== 1) invalidEnvelope('dispatch envelope schemaVersion must be 1');
  if (raw.protocol !== SCHED_BRIDGE_PROTOCOL) invalidEnvelope('dispatch envelope protocol must be ' + SCHED_BRIDGE_PROTOCOL);
  if (!isNonEmptyString(raw.dispatchId) || !isFilenameSafeId(raw.dispatchId)) {
    invalidEnvelope('dispatch envelope dispatchId must be a non-empty filename-safe string');
  }
  if (!isNonEmptyString(raw.batchId)) invalidEnvelope('dispatch envelope batchId must be a non-empty string');
  if (!isNonEmptyString(raw.taskId)) invalidEnvelope('dispatch envelope taskId must be a non-empty string');
  if (typeof raw.role !== 'string' || !(ROLES as readonly string[]).includes(raw.role)) {
    invalidEnvelope('dispatch envelope role must be builder, ops, auditor or reviewer');
  }
  if (typeof raw.readOnly !== 'boolean') invalidEnvelope('dispatch envelope readOnly must be a boolean');
  if ((raw.role === 'auditor' || raw.role === 'reviewer') && raw.readOnly !== true) {
    invalidEnvelope('auditor/reviewer dispatch envelope must have readOnly: true');
  }
  if (!isNonEmptyString(raw.workdir)) invalidEnvelope('dispatch envelope workdir must be a non-empty string');
  if (typeof raw.setupCommit !== 'string' || !HEX40.test(raw.setupCommit)) {
    invalidEnvelope('dispatch envelope setupCommit must be 40 lowercase hex characters');
  }
  if (raw.targetCommit !== undefined) {
    if (typeof raw.targetCommit !== 'string' || !HEX40.test(raw.targetCommit)) {
      invalidEnvelope('dispatch envelope targetCommit must be 40 lowercase hex characters when present');
    }
  }
  const taskPath = raw.taskPath;
  if (!isNonEmptyString(taskPath)) invalidEnvelope('dispatch envelope taskPath must be a non-empty string');
  const bookPath = raw.bookPath;
  if (!isNonEmptyString(bookPath)) invalidEnvelope('dispatch envelope bookPath must be a non-empty string');
  const promptPath = raw.promptPath;
  if (!isNonEmptyString(promptPath)) invalidEnvelope('dispatch envelope promptPath must be a non-empty string');
  const receiptPath = raw.receiptPath;
  if (!isNonEmptyString(receiptPath)) invalidEnvelope('dispatch envelope receiptPath must be a non-empty string');
  const profile = raw.profile;
  if (!isNonEmptyString(profile)) invalidEnvelope('dispatch envelope profile must be a non-empty string');
  if (typeof raw.promptSha256 !== 'string' || !HEX64.test(raw.promptSha256)) {
    invalidEnvelope('dispatch envelope promptSha256 must be 64 lowercase hex characters');
  }
  if (raw.modelHint !== null && typeof raw.modelHint !== 'string') {
    invalidEnvelope('dispatch envelope modelHint must be a string or null');
  }
  if (raw.resumeSessionId !== null && typeof raw.resumeSessionId !== 'string') {
    invalidEnvelope('dispatch envelope resumeSessionId must be a string or null');
  }
  if (typeof raw.timeoutMs !== 'number' || !Number.isFinite(raw.timeoutMs) || raw.timeoutMs <= 0) {
    invalidEnvelope('dispatch envelope timeoutMs must be a positive number');
  }
  if (typeof raw.maxFullCheckExclusive !== 'boolean') {
    invalidEnvelope('dispatch envelope maxFullCheckExclusive must be a boolean');
  }
  return {
    schemaVersion: 1,
    protocol: SCHED_BRIDGE_PROTOCOL,
    dispatchId: raw.dispatchId,
    batchId: raw.batchId,
    taskId: raw.taskId,
    role: raw.role as DispatchEnvelope['role'],
    readOnly: raw.readOnly,
    workdir: raw.workdir,
    setupCommit: raw.setupCommit,
    ...(raw.targetCommit !== undefined ? { targetCommit: raw.targetCommit } : {}),
    taskPath,
    bookPath,
    promptPath,
    promptSha256: raw.promptSha256,
    receiptPath,
    profile,
    modelHint: raw.modelHint,
    resumeSessionId: raw.resumeSessionId,
    timeoutMs: raw.timeoutMs,
    maxFullCheckExclusive: raw.maxFullCheckExclusive,
  };
}

function invalidOutcome(message: string): never {
  throw new SchedulerBridgeError('INVALID_DISPATCH_OUTCOME', message);
}

function parseNullableMetric(value: unknown, field: string): number | null {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) invalidOutcome(`dispatch outcome ${field} must be a non-negative finite number or null`);
  return value;
}

export function parseDispatchOutcome(raw: unknown, expectedDispatchId?: string): DispatchOutcome {
  if (!isRecord(raw)) invalidOutcome('dispatch outcome must be an object');
  if (raw.schemaVersion !== 1) invalidOutcome('dispatch outcome schemaVersion must be 1');
  if (!isNonEmptyString(raw.dispatchId)) invalidOutcome('dispatch outcome dispatchId must be a non-empty string');
  if (expectedDispatchId !== undefined && raw.dispatchId !== expectedDispatchId) {
    invalidOutcome(`dispatch outcome dispatchId ${raw.dispatchId} does not match expected ${expectedDispatchId}`);
  }
  if (typeof raw.transport !== 'string' || !(BACKENDS as readonly string[]).includes(raw.transport)) {
    invalidOutcome('dispatch outcome transport is not a known backend kind');
  }
  if (typeof raw.executorLabel !== 'string') invalidOutcome('dispatch outcome executorLabel must be a string');
  if (raw.modelServed !== null && typeof raw.modelServed !== 'string') invalidOutcome('dispatch outcome modelServed must be a string or null');
  if (raw.sessionId !== null && typeof raw.sessionId !== 'string') invalidOutcome('dispatch outcome sessionId must be a string or null');
  if (raw.exitCode !== null && (typeof raw.exitCode !== 'number' || !Number.isInteger(raw.exitCode))) {
    invalidOutcome('dispatch outcome exitCode must be an integer or null');
  }
  if (typeof raw.signal !== 'string') invalidOutcome('dispatch outcome signal must be a string');
  if (typeof raw.timedOut !== 'boolean') invalidOutcome('dispatch outcome timedOut must be a boolean');
  if (typeof raw.failureKind !== 'string' || !(FAILURE_KINDS as readonly string[]).includes(raw.failureKind)) {
    invalidOutcome('dispatch outcome failureKind is not a known failure kind');
  }
  if (typeof raw.stdoutSnippet !== 'string') invalidOutcome('dispatch outcome stdoutSnippet must be a string');
  if (typeof raw.stderrSnippet !== 'string') invalidOutcome('dispatch outcome stderrSnippet must be a string');
  if (typeof raw.receiptPresent !== 'boolean') invalidOutcome('dispatch outcome receiptPresent must be a boolean');
  if (raw.deliveryCommit !== null && typeof raw.deliveryCommit !== 'string') invalidOutcome('dispatch outcome deliveryCommit must be a string or null');
  if (raw.usage !== null) {
    if (!isRecord(raw.usage)) invalidOutcome('dispatch outcome usage must be an object or null');
    parseNullableMetric(raw.usage.elapsedMs, 'usage.elapsedMs');
    parseNullableMetric(raw.usage.tokens, 'usage.tokens');
    parseNullableMetric(raw.usage.turns, 'usage.turns');
  }
  return {
    schemaVersion: 1,
    dispatchId: raw.dispatchId,
    transport: raw.transport as BackendKind,
    executorLabel: raw.executorLabel,
    modelServed: raw.modelServed,
    sessionId: raw.sessionId,
    exitCode: raw.exitCode as number | null,
    signal: raw.signal,
    timedOut: raw.timedOut,
    failureKind: raw.failureKind as DispatchFailureKind,
    stdoutSnippet: truncateUtf8Snippet(raw.stdoutSnippet),
    stderrSnippet: truncateUtf8Snippet(raw.stderrSnippet),
    receiptPresent: raw.receiptPresent,
    deliveryCommit: raw.deliveryCommit as string | null,
    usage: raw.usage === null ? null : {
      elapsedMs: raw.usage.elapsedMs as number | null,
      tokens: raw.usage.tokens as number | null,
      turns: raw.usage.turns as number | null,
    },
  };
}

function invalidAck(message: string): never {
  throw new SchedulerBridgeError('INVALID_BRIDGE_ACK', message);
}

export function parseBridgeAck(raw: unknown, expectedDispatchId?: string): BridgeAck {
  if (!isRecord(raw)) invalidAck('bridge ack must be an object');
  if (raw.schemaVersion !== 1) invalidAck('bridge ack schemaVersion must be 1');
  if (raw.protocol !== SCHED_BRIDGE_PROTOCOL) invalidAck('bridge ack protocol must be ' + SCHED_BRIDGE_PROTOCOL);
  if (!isNonEmptyString(raw.dispatchId)) invalidAck('bridge ack dispatchId must be a non-empty string');
  if (expectedDispatchId !== undefined && raw.dispatchId !== expectedDispatchId) {
    invalidAck(`bridge ack dispatchId ${raw.dispatchId} does not match expected ${expectedDispatchId}`);
  }
  if (typeof raw.accepted !== 'boolean') invalidAck('bridge ack accepted must be a boolean');
  if (raw.mode !== 'sync' && raw.mode !== 'async') invalidAck('bridge ack mode must be sync or async');
  if (raw.reason !== undefined && typeof raw.reason !== 'string') invalidAck('bridge ack reason must be a string when present');
  const ack: BridgeAck = {
    schemaVersion: 1,
    protocol: SCHED_BRIDGE_PROTOCOL,
    dispatchId: raw.dispatchId,
    accepted: raw.accepted,
    mode: raw.mode,
  };
  if (raw.accepted) {
    if (raw.mode === 'sync') {
      if (raw.outcome === undefined) invalidAck('accepted sync bridge ack must include outcome');
      ack.outcome = parseDispatchOutcome(raw.outcome, raw.dispatchId);
    } else {
      if (!isNonEmptyString(raw.sessionRef)) invalidAck('accepted async bridge ack must include a non-empty sessionRef');
      ack.sessionRef = raw.sessionRef;
    }
  }
  if (raw.reason !== undefined) ack.reason = raw.reason;
  return ack;
}

export function assertBridgeCommandSafe(command: string): void {
  if (typeof command !== 'string' || command.trim() === '') {
    throw new SchedulerBridgeError('BRIDGE_BLOCKED', 'bridge command is empty');
  }
  for (const port of FORBIDDEN_HOST_PORTS) {
    const pattern = new RegExp(`(?<![0-9A-Za-z])${port}(?![0-9A-Za-z])`);
    if (pattern.test(command)) {
      throw new SchedulerBridgeError('FORBIDDEN_BRIDGE_PORT', `bridge command references forbidden host port ${port}`);
    }
  }
}

export function writeManualBridgeOutbox(stateDir: string, envelope: DispatchEnvelope): { outboxPath: string; envelopeSha256: string } {
  const validated = validateDispatchEnvelope(envelope);
  const outboxDir = join(stateDir, 'outbox');
  mkdirSync(outboxDir, { recursive: true });
  const outboxPath = join(outboxDir, `dispatch-${validated.dispatchId}.json`);
  const content = `${JSON.stringify(validated, null, 2)}\n`;
  const envelopeSha256 = createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex');
  writeFileAtomic(outboxPath, content, { force: true });
  return { outboxPath, envelopeSha256 };
}

function blockedOutcome(envelope: DispatchEnvelope, label: string, message: string): DispatchOutcome {
  return {
    schemaVersion: 1,
    dispatchId: envelope.dispatchId,
    transport: 'bridge-command',
    executorLabel: label,
    modelServed: null,
    sessionId: null,
    exitCode: null,
    signal: '',
    timedOut: false,
    failureKind: 'bridge_blocked',
    stdoutSnippet: '',
    stderrSnippet: truncateUtf8Snippet(message),
    receiptPresent: false,
    deliveryCommit: null,
    usage: null,
  };
}

function sanitizedEnvironment(env: NodeJS.ProcessEnv | undefined): NodeJS.ProcessEnv {
  const merged: NodeJS.ProcessEnv = { ...process.env };
  if (env !== undefined) {
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete merged[key];
      else merged[key] = value;
    }
  }
  return merged;
}

export function runBridgeCommand(input: {
  bridgeCmd?: string;
  env?: NodeJS.ProcessEnv;
  envelope: DispatchEnvelope;
  timeoutMs?: number;
}):
  | { status: 'sync_outcome'; outcome: DispatchOutcome; ack: BridgeAck }
  | { status: 'async_accepted'; sessionRef: string; ack: BridgeAck }
  | { status: 'blocked'; outcome: DispatchOutcome } {
  const envelope = validateDispatchEnvelope(input.envelope);
  const effectiveEnv = input.env ?? process.env;
  const explicit = typeof input.bridgeCmd === 'string' ? input.bridgeCmd.trim() : '';
  const fromEnv = typeof effectiveEnv[SCHED_BRIDGE_ENV] === 'string' ? (effectiveEnv[SCHED_BRIDGE_ENV] as string).trim() : '';
  const command = explicit !== '' ? explicit : fromEnv;
  if (command === '') {
    return { status: 'blocked', outcome: blockedOutcome(envelope, 'bridge-command', 'no bridge command configured; refusing to treat an unnamed bridge as success') };
  }
  assertBridgeCommandSafe(command);
  const timeout = input.timeoutMs ?? envelope.timeoutMs;
  const result = spawnSync('/bin/sh', ['-c', command], {
    input: `${JSON.stringify(envelope)}\n`,
    encoding: 'utf8',
    timeout,
    maxBuffer: 4 * 1024 * 1024,
    env: sanitizedEnvironment(input.env),
  });
  if (result.error !== undefined) {
    throw new SchedulerBridgeError('BRIDGE_EXEC_FAILED', `bridge command failed to run: ${result.error.message}`);
  }
  if (result.status !== 0) {
    const detail = truncateUtf8Snippet(typeof result.stderr === 'string' ? result.stderr : '');
    throw new SchedulerBridgeError('BRIDGE_EXEC_FAILED', `bridge command exited with status ${String(result.status)}${detail === '' ? '' : `: ${detail}`}`);
  }
  const stdout = typeof result.stdout === 'string' ? result.stdout : '';
  const lines = stdout.trim().split(/\r?\n/u).filter((line) => line.trim() !== '');
  if (lines.length !== 1) {
    throw new SchedulerBridgeError('INVALID_BRIDGE_ACK', `bridge stdout must be exactly one non-empty JSON line; got ${lines.length} lines`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(lines[0] as string);
  } catch (error) {
    throw new SchedulerBridgeError('INVALID_BRIDGE_ACK', `bridge stdout is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
  const ack = parseBridgeAck(parsed, envelope.dispatchId);
  if (!ack.accepted) {
    const outcome = blockedOutcome(envelope, 'bridge-command', ack.reason ?? 'bridge rejected the dispatch');
    outcome.exitCode = result.status;
    outcome.signal = typeof result.signal === 'string' ? result.signal : '';
    return { status: 'blocked', outcome };
  }
  if (ack.mode === 'async') {
    return { status: 'async_accepted', sessionRef: ack.sessionRef as string, ack };
  }
  return { status: 'sync_outcome', outcome: ack.outcome as DispatchOutcome, ack };
}
