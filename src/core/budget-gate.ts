/**
 * Local-only budget reservation and settlement gate.
 *
 * The ledger is an append-only JSONL event log. Every state is derived by
 * replaying the complete ledger from line 1; no in-memory cache, snapshot or
 * second state file is trusted. A successful mutation holds the exclusive
 * `<ledger>.lock` lock, replays the ledger, appends exactly one line, fsyncs
 * the ledger, and only then returns success. A failed write/fsync restores the
 * pre-transaction byte length (the lock is still held) and is reported as a
 * failure. Corrupt or conflicting ledgers are never truncated, skipped or
 * repaired.
 *
 * This module never reads environment variables, never opens sockets and
 * exposes no execute/forward/reset/recharge entrypoint. Amounts are local
 * conservative bookkeeping, not provider billing or an enforced provider cap.
 */
import {
  closeSync,
  existsSync,
  fstatSync,
  fsyncSync,
  ftruncateSync,
  openSync,
  readFileSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import { LockError, withLock } from './lock.ts';

export const BUDGET_AUTHORITY = 'local-only' as const;
export type BudgetAuthority = typeof BUDGET_AUTHORITY;
export const BUDGET_LEDGER_VERSION = 1 as const;
export type BudgetCommand = 'init' | 'status' | 'reserve' | 'settle';

export type SettleReason =
  | 'complete-usage'
  | 'usage-missing'
  | 'completion-missing'
  | 'completion-and-usage-missing'
  | 'incomplete';

const SETTLE_REASONS: readonly SettleReason[] = [
  'complete-usage',
  'usage-missing',
  'completion-missing',
  'completion-and-usage-missing',
  'incomplete',
];

const LOCK_WAIT_MS = 5_000;

export interface LedgerEventInit {
  v: 1;
  seq: 1;
  type: 'init';
  authority: BudgetAuthority;
  approvalRef: string;
  unit: string;
  totalCap: number;
  perRequestCap: number;
}

export interface LedgerEventReserve {
  v: 1;
  seq: number;
  type: 'reserve';
  requestId: string;
  reserved: number;
}

export interface LedgerEventSettle {
  v: 1;
  seq: number;
  type: 'settle';
  requestId: string;
  usage: number | null;
  complete: boolean;
  incomplete: boolean;
  charged: number;
  reason: SettleReason;
  exceeded: boolean;
}

export type LedgerEvent = LedgerEventInit | LedgerEventReserve | LedgerEventSettle;

export interface SettlementRecord {
  requestId: string;
  usage: number | null;
  complete: boolean;
  incomplete: boolean;
  charged: number;
  reason: SettleReason;
  exceeded: boolean;
  seq: number;
}

export interface ActiveReservation {
  requestId: string;
  reserved: number;
}

export interface BudgetState {
  authority: BudgetAuthority;
  approvalRef: string;
  unit: string;
  totalCap: number;
  perRequestCap: number;
  spent: number;
  active: ActiveReservation | null;
  activeRequestId: string | null;
  activeReserved: number;
  remaining: number;
  canReserve: boolean;
  exceeded: boolean;
  events: number;
  requestIds: string[];
  settlements: SettlementRecord[];
}

export interface BudgetGateError {
  code: string;
  message: string;
  line?: number;
  details?: Record<string, unknown>;
}

export interface ReplaySuccess {
  ok: true;
  state: BudgetState;
  events: LedgerEvent[];
}

export interface ReplayFailure {
  ok: false;
  error: BudgetGateError;
}

export type ReplayResult = ReplaySuccess | ReplayFailure;

export interface BudgetEnvelope {
  schemaVersion: 1;
  ok: boolean;
  command: BudgetCommand;
  authority: BudgetAuthority;
  ledger?: string;
  error?: BudgetGateError;
  state?: BudgetState;
  [key: string]: unknown;
}

export interface CommandOutcome {
  exitCode: number;
  body: BudgetEnvelope;
}

export interface ApprovalInput {
  approvalRef?: string;
  unit?: string;
  totalCap?: string;
  perRequestCap?: string;
}

export interface ApprovedBudget {
  approvalRef: string;
  unit: string;
  totalCap: number;
  perRequestCap: number;
}

export type ApprovalValidation =
  | { ok: true; value: ApprovedBudget }
  | { ok: false; code: string; message: string };

export interface InitOptions extends ApprovalInput {
  ledger: string;
}

export interface SettleOptions {
  ledger: string;
  requestId: string;
  usage?: string;
  complete?: boolean;
  incomplete?: boolean;
}

export interface SettleParams {
  requestId: string;
  usage: number | null;
  complete: boolean;
  incomplete: boolean;
}

export interface ReservePlanReject {
  kind: 'reject';
  code: string;
  message: string;
  details: Record<string, unknown>;
}

export type ReservePlan =
  | { kind: 'reserve'; event: LedgerEventReserve }
  | ReservePlanReject;

export interface SettlePlanReject {
  kind: 'reject';
  code: string;
  message: string;
}

export type SettlePlan =
  | { kind: 'settle'; event: LedgerEventSettle }
  | { kind: 'idempotent'; record: SettlementRecord }
  | SettlePlanReject;

function gateError(code: string, message: string, extra: { line?: number; details?: Record<string, unknown> } = {}): BudgetGateError {
  const error: BudgetGateError = { code, message };
  if (extra.line !== undefined) error.line = extra.line;
  if (extra.details !== undefined) error.details = extra.details;
  return error;
}

export function isNonEmptyRef(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0 || value.length > 512) return false;
  if (value.trim() !== value || value.trim().length === 0) return false;
  return !/[\u0000-\u001f\u007f]/.test(value);
}

export function parsePositiveIntegerArg(raw: string): number | null {
  if (!/^[1-9][0-9]*$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) return null;
  return value;
}

export function parseUsageArg(raw: string): number | null {
  if (!/^(0|[1-9][0-9]*)$/.test(raw)) return null;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 0) return null;
  return value;
}

function isPositiveSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isNonNegativeSafeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

export function validateApproval(input: ApprovalInput): ApprovalValidation {
  if (input.approvalRef === undefined) {
    return { ok: false, code: 'APPROVAL_REF_MISSING', message: '--approval-ref=<nonempty> is required; there is no default approval.' };
  }
  if (!isNonEmptyRef(input.approvalRef)) {
    return { ok: false, code: 'APPROVAL_REF_INVALID', message: '--approval-ref must be a non-empty single-line value without surrounding whitespace.' };
  }
  if (input.unit === undefined) {
    return { ok: false, code: 'UNIT_MISSING', message: '--unit=<nonempty> is required; there is no default unit.' };
  }
  if (!isNonEmptyRef(input.unit)) {
    return { ok: false, code: 'UNIT_INVALID', message: '--unit must be a non-empty single-line value without surrounding whitespace.' };
  }
  if (input.totalCap === undefined) {
    return { ok: false, code: 'TOTAL_CAP_MISSING', message: '--total-cap=<positive integer> is required; there is no default cap.' };
  }
  const totalCap = parsePositiveIntegerArg(input.totalCap);
  if (totalCap === null) {
    return { ok: false, code: 'TOTAL_CAP_INVALID', message: '--total-cap must be a positive base-10 integer without padding or exponent notation.' };
  }
  if (input.perRequestCap === undefined) {
    return { ok: false, code: 'PER_REQUEST_CAP_MISSING', message: '--per-request-cap=<positive integer> is required; there is no default cap.' };
  }
  const perRequestCap = parsePositiveIntegerArg(input.perRequestCap);
  if (perRequestCap === null) {
    return { ok: false, code: 'PER_REQUEST_CAP_INVALID', message: '--per-request-cap must be a positive base-10 integer without padding or exponent notation.' };
  }
  if (perRequestCap > totalCap) {
    return { ok: false, code: 'PER_REQUEST_CAP_EXCEEDS_TOTAL', message: '--per-request-cap must not exceed --total-cap.' };
  }
  return { ok: true, value: { approvalRef: input.approvalRef, unit: input.unit, totalCap, perRequestCap } };
}

function settleExpectation(
  perRequestCap: number,
  usage: number | null,
  complete: boolean,
  incomplete: boolean,
): { charged: number; reason: SettleReason; exceeded: boolean } {
  if (incomplete) return { charged: perRequestCap, reason: 'incomplete', exceeded: false };
  if (!complete) {
    return {
      charged: perRequestCap,
      reason: usage === null ? 'completion-and-usage-missing' : 'completion-missing',
      exceeded: false,
    };
  }
  if (usage === null) return { charged: perRequestCap, reason: 'usage-missing', exceeded: false };
  return { charged: usage, reason: 'complete-usage', exceeded: usage > perRequestCap };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasExactKeys(obj: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(obj);
  if (actual.length !== keys.length) return false;
  return keys.every((key) => Object.prototype.hasOwnProperty.call(obj, key));
}

const INIT_KEYS = ['v', 'seq', 'type', 'authority', 'approvalRef', 'unit', 'totalCap', 'perRequestCap'] as const;
const RESERVE_KEYS = ['v', 'seq', 'type', 'requestId', 'reserved'] as const;
const SETTLE_KEYS = ['v', 'seq', 'type', 'requestId', 'usage', 'complete', 'incomplete', 'charged', 'reason', 'exceeded'] as const;

export function serializeLedgerEvent(event: LedgerEvent): string {
  return `${JSON.stringify(event)}\n`;
}

export function replayLedger(content: string): ReplayResult {
  if (content.length === 0) {
    return { ok: false, error: gateError('LEDGER_EMPTY', 'Ledger is empty (zero bytes); the init header is missing.') };
  }
  if (!content.endsWith('\n')) {
    return {
      ok: false,
      error: gateError('LEDGER_TRUNCATED', 'Ledger does not end with a newline-terminated line; refusing to skip, truncate or repair the partial tail.'),
    };
  }
  const rawLines = content.slice(0, -1).split('\n');
  const events: LedgerEvent[] = [];
  let approvalRef = '';
  let unit = '';
  let totalCap = 0;
  let perRequestCap = 0;
  let spent = 0;
  let active: ActiveReservation | null = null;
  let exceeded = false;
  const requestIds: string[] = [];
  const settlements: SettlementRecord[] = [];

  const fail = (line: number, code: string, message: string): ReplayFailure => ({
    ok: false,
    error: gateError(code, `line ${line}: ${message}`, { line }),
  });

  const snapshot = (): BudgetState => {
    const activeReserved = active === null ? 0 : active.reserved;
    const remaining = totalCap - spent - activeReserved;
    return {
      authority: BUDGET_AUTHORITY,
      approvalRef,
      unit,
      totalCap,
      perRequestCap,
      spent,
      active: active === null ? null : { requestId: active.requestId, reserved: active.reserved },
      activeRequestId: active === null ? null : active.requestId,
      activeReserved,
      remaining,
      canReserve: active === null && !exceeded && remaining >= perRequestCap,
      exceeded,
      events: events.length,
      requestIds: [...requestIds],
      settlements: settlements.map((record) => ({ ...record })),
    };
  };

  for (let index = 0; index < rawLines.length; index += 1) {
    const lineNumber = index + 1;
    const text = rawLines[index];
    if (text.length === 0) return fail(lineNumber, 'LEDGER_CORRUPT', 'blank line is not a valid event');
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return fail(lineNumber, 'LEDGER_BAD_JSON', 'malformed JSON; no truncation, skip or repair is attempted');
    }
    if (!isPlainObject(parsed)) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'event must be a JSON object');
    if (!Object.prototype.hasOwnProperty.call(parsed, 'v')) {
      return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'event is missing version field v');
    }
    if (parsed.v !== BUDGET_LEDGER_VERSION) {
      return fail(lineNumber, 'UNKNOWN_VERSION', `unsupported ledger event version ${JSON.stringify(parsed.v)}; only v=${BUDGET_LEDGER_VERSION} is understood`);
    }
    if (parsed.seq !== lineNumber) {
      return fail(lineNumber, 'LEDGER_CONFLICT', `event seq ${JSON.stringify(parsed.seq)} is not the 1-based line position ${lineNumber}`);
    }
    if (index === 0) {
      if (parsed.type !== 'init') return fail(lineNumber, 'MISSING_HEADER', 'first line must be the init header event');
      if (!hasExactKeys(parsed, INIT_KEYS)) {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', `init event must contain exactly: ${INIT_KEYS.join(', ')}`);
      }
      if (parsed.authority !== BUDGET_AUTHORITY) {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', `init authority must be ${BUDGET_AUTHORITY}`);
      }
      if (!isNonEmptyRef(parsed.approvalRef)) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'approvalRef must be a non-empty single-line string');
      if (!isNonEmptyRef(parsed.unit)) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'unit must be a non-empty single-line string');
      if (!isPositiveSafeInteger(parsed.totalCap)) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'totalCap must be a positive safe integer');
      if (!isPositiveSafeInteger(parsed.perRequestCap)) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'perRequestCap must be a positive safe integer');
      if (parsed.perRequestCap > parsed.totalCap) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'perRequestCap must not exceed totalCap');
      approvalRef = parsed.approvalRef;
      unit = parsed.unit;
      totalCap = parsed.totalCap;
      perRequestCap = parsed.perRequestCap;
      events.push({
        v: 1,
        seq: 1,
        type: 'init',
        authority: BUDGET_AUTHORITY,
        approvalRef,
        unit,
        totalCap,
        perRequestCap,
      });
      continue;
    }
    if (parsed.type === 'init') return fail(lineNumber, 'LEDGER_CONFLICT', 'duplicate init header event');
    if (parsed.type === 'reserve') {
      if (!hasExactKeys(parsed, RESERVE_KEYS)) {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', `reserve event must contain exactly: ${RESERVE_KEYS.join(', ')}`);
      }
      if (!isNonEmptyRef(parsed.requestId)) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'requestId must be a non-empty single-line string');
      if (!isPositiveSafeInteger(parsed.reserved)) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'reserved must be a positive safe integer');
      if (parsed.reserved !== perRequestCap) {
        return fail(lineNumber, 'LEDGER_CONFLICT', `reserved=${parsed.reserved} must equal perRequestCap=${perRequestCap}`);
      }
      const plan = planReserve(snapshot(), parsed.requestId);
      if (plan.kind === 'reject') {
        return fail(lineNumber, 'LEDGER_CONFLICT', `reserve event is not a legal transition (${plan.code}): ${plan.message}`);
      }
      active = { requestId: parsed.requestId, reserved: parsed.reserved };
      requestIds.push(parsed.requestId);
      events.push({ v: 1, seq: lineNumber, type: 'reserve', requestId: parsed.requestId, reserved: parsed.reserved });
      continue;
    }
    if (parsed.type === 'settle') {
      if (!hasExactKeys(parsed, SETTLE_KEYS)) {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', `settle event must contain exactly: ${SETTLE_KEYS.join(', ')}`);
      }
      if (!isNonEmptyRef(parsed.requestId)) return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'requestId must be a non-empty single-line string');
      if (parsed.usage !== null && !isNonNegativeSafeInteger(parsed.usage)) {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'usage must be null or a non-negative safe integer');
      }
      if (typeof parsed.complete !== 'boolean' || typeof parsed.incomplete !== 'boolean') {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'complete and incomplete must be booleans');
      }
      if (parsed.complete && parsed.incomplete) {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'complete and incomplete cannot both be true');
      }
      if (!isNonNegativeSafeInteger(parsed.charged)) {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'charged must be a non-negative safe integer');
      }
      if (typeof parsed.reason !== 'string' || !SETTLE_REASONS.includes(parsed.reason as SettleReason)) {
        return fail(lineNumber, 'LEDGER_INVALID_EVENT', `reason must be one of: ${SETTLE_REASONS.join(', ')}`);
      }
      if (typeof parsed.exceeded !== 'boolean') return fail(lineNumber, 'LEDGER_INVALID_EVENT', 'exceeded must be a boolean');
      if (settlements.some((record) => record.requestId === parsed.requestId)) {
        return fail(lineNumber, 'LEDGER_CONFLICT', `duplicate settle event for request ${parsed.requestId}`);
      }
      if (active === null || active.requestId !== parsed.requestId) {
        return fail(lineNumber, 'LEDGER_CONFLICT', `settle event for ${parsed.requestId} does not match the active request`);
      }
      const expectation = settleExpectation(perRequestCap, parsed.usage, parsed.complete, parsed.incomplete);
      if (parsed.charged !== expectation.charged || parsed.reason !== expectation.reason || parsed.exceeded !== expectation.exceeded) {
        return fail(
          lineNumber,
          'LEDGER_CONFLICT',
          `settle event fields contradict the settlement rule (expected charged=${expectation.charged}, reason=${expectation.reason}, exceeded=${expectation.exceeded})`,
        );
      }
      if (!Number.isSafeInteger(spent + parsed.charged)) {
        return fail(lineNumber, 'LEDGER_CONFLICT', 'cumulative spent would exceed the safe integer range');
      }
      spent += parsed.charged;
      exceeded = exceeded || parsed.exceeded;
      const record: SettlementRecord = {
        requestId: parsed.requestId,
        usage: parsed.usage,
        complete: parsed.complete,
        incomplete: parsed.incomplete,
        charged: parsed.charged,
        reason: expectation.reason,
        exceeded: expectation.exceeded,
        seq: lineNumber,
      };
      settlements.push(record);
      active = null;
      events.push({
        v: 1,
        seq: lineNumber,
        type: 'settle',
        requestId: parsed.requestId,
        usage: parsed.usage,
        complete: parsed.complete,
        incomplete: parsed.incomplete,
        charged: parsed.charged,
        reason: expectation.reason,
        exceeded: expectation.exceeded,
      });
      continue;
    }
    return fail(lineNumber, 'UNKNOWN_EVENT', `unknown event type ${JSON.stringify(parsed.type)}; no auto-repair, reset or recharge is attempted`);
  }

  return { ok: true, state: snapshot(), events };
}

export function planReserve(state: BudgetState, requestId: string): ReservePlan {
  if (!isNonEmptyRef(requestId)) {
    return { kind: 'reject', code: 'INVALID_REQUEST_ID', message: '--request=<id> must be a non-empty single-line string without surrounding whitespace.', details: {} };
  }
  if (state.requestIds.includes(requestId)) {
    return {
      kind: 'reject',
      code: 'DUPLICATE_REQUEST',
      message: `request ${requestId} has already been reserved in this ledger; request ids cannot be reused.`,
      details: { requestId, remaining: state.remaining },
    };
  }
  if (state.active !== null) {
    return {
      kind: 'reject',
      code: 'ACTIVE_REQUEST_EXISTS',
      message: `ledger already has an active request (${state.active.requestId}); only one active request is allowed.`,
      details: { requestId, activeRequestId: state.active.requestId, activeReserved: state.active.reserved, remaining: state.remaining },
    };
  }
  if (state.exceeded) {
    return {
      kind: 'reject',
      code: 'EXCEEDED',
      message: 'ledger is exceeded by a settled request; further reservations are blocked and no reset or recharge exists.',
      details: { requestId, remaining: state.remaining, spent: state.spent, totalCap: state.totalCap },
    };
  }
  if (state.remaining < state.perRequestCap) {
    return {
      kind: 'reject',
      code: 'INSUFFICIENT_REMAINING',
      message: `remaining=${state.remaining} is below per-request-cap=${state.perRequestCap}; reservation refused locally.`,
      details: { requestId, remaining: state.remaining, perRequestCap: state.perRequestCap, totalCap: state.totalCap, spent: state.spent },
    };
  }
  return {
    kind: 'reserve',
    event: { v: 1, seq: state.events + 1, type: 'reserve', requestId, reserved: state.perRequestCap },
  };
}

export function planSettle(state: BudgetState, params: SettleParams): SettlePlan {
  if (!isNonEmptyRef(params.requestId)) {
    return { kind: 'reject', code: 'INVALID_REQUEST_ID', message: '--request=<id> must be a non-empty single-line string without surrounding whitespace.' };
  }
  if (params.complete && params.incomplete) {
    return { kind: 'reject', code: 'INVALID_ARGUMENT', message: '--complete and --incomplete cannot be used together.' };
  }
  if (params.usage !== null && !isNonNegativeSafeInteger(params.usage)) {
    return { kind: 'reject', code: 'INVALID_USAGE', message: '--usage must be a non-negative base-10 integer.' };
  }
  const existing = state.settlements.find((record) => record.requestId === params.requestId);
  if (existing !== undefined) {
    const same =
      existing.usage === params.usage &&
      existing.complete === params.complete &&
      existing.incomplete === params.incomplete;
    if (same) return { kind: 'idempotent', record: existing };
    return {
      kind: 'reject',
      code: 'SETTLE_CONFLICT',
      message: `request ${params.requestId} was already settled with different parameters; refusing to overwrite or double-charge.`,
    };
  }
  if (state.active === null) {
    return { kind: 'reject', code: 'NO_ACTIVE_REQUEST', message: 'there is no active request to settle in this ledger.' };
  }
  if (state.active.requestId !== params.requestId) {
    return { kind: 'reject', code: 'REQUEST_NOT_ACTIVE', message: `request ${params.requestId} is not the active request.` };
  }
  const expectation = settleExpectation(state.perRequestCap, params.usage, params.complete, params.incomplete);
  if (!Number.isSafeInteger(state.spent + expectation.charged)) {
    return { kind: 'reject', code: 'AMOUNT_OVERFLOW', message: 'settlement would push cumulative spend outside the safe integer range.' };
  }
  return {
    kind: 'settle',
    event: {
      v: 1,
      seq: state.events + 1,
      type: 'settle',
      requestId: params.requestId,
      usage: params.usage,
      complete: params.complete,
      incomplete: params.incomplete,
      charged: expectation.charged,
      reason: expectation.reason,
      exceeded: expectation.exceeded,
    },
  };
}

function blankEnvelope(command: BudgetCommand, ok: boolean): BudgetEnvelope {
  return { schemaVersion: 1, ok, command, authority: BUDGET_AUTHORITY };
}

function okOutcome(command: BudgetCommand, ledgerPath: string, state: BudgetState, extra: Record<string, unknown> = {}): CommandOutcome {
  const body: BudgetEnvelope = { ...blankEnvelope(command, true), ledger: ledgerPath, ...extra, state };
  return { exitCode: 0, body };
}

function failOutcome(
  command: BudgetCommand,
  ledgerPath: string | undefined,
  exitCode: number,
  error: BudgetGateError,
  extra: Record<string, unknown> = {},
): CommandOutcome {
  const body: BudgetEnvelope = { ...blankEnvelope(command, false), error };
  if (ledgerPath !== undefined) body.ledger = ledgerPath;
  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) body[key] = value;
  }
  return { exitCode, body };
}

type ReadOutcome =
  | { ok: true; content: string; state: BudgetState; events: LedgerEvent[] }
  | { ok: false; exitCode: number; error: BudgetGateError };

function readLedger(ledgerPath: string): ReadOutcome {
  let content: string;
  try {
    content = readFileSync(ledgerPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      return { ok: false, exitCode: 2, error: gateError('LEDGER_NOT_FOUND', `ledger not found: ${ledgerPath}`) };
    }
    return { ok: false, exitCode: 1, error: gateError('LEDGER_READ_FAILED', `failed to read ledger (${code ?? 'unknown'}): ${ledgerPath}`) };
  }
  const replay = replayLedger(content);
  if (!replay.ok) return { ok: false, exitCode: 1, error: replay.error };
  return { ok: true, content, state: replay.state, events: replay.events };
}

function writeAllSync(fd: number, buffer: Buffer): void {
  let offset = 0;
  while (offset < buffer.length) {
    const written = writeSync(fd, buffer, offset, buffer.length - offset);
    if (written <= 0) {
      const error: NodeJS.ErrnoException = new Error('write returned zero bytes');
      error.code = 'EIO';
      throw error;
    }
    offset += written;
  }
}

function causeCode(error: unknown): string {
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code;
    return code === undefined ? error.message : code;
  }
  return String(error);
}

function createLedgerDurable(ledgerPath: string, line: string): { ok: true } | { ok: false; code: string; message: string } {
  let fd: number | null = null;
  let created = false;
  let stage: 'open' | 'write' | 'fsync' = 'open';
  try {
    try {
      fd = openSync(ledgerPath, 'wx');
      created = true;
    } catch (error) {
      const code = causeCode(error);
      if (code === 'EEXIST') {
        return { ok: false, code: 'LEDGER_EXISTS', message: `ledger already exists; init refuses to overwrite or reset it: ${ledgerPath}` };
      }
      return { ok: false, code: 'LEDGER_CREATE_FAILED', message: `cannot create ledger (${code}): ${ledgerPath}` };
    }
    stage = 'write';
    writeAllSync(fd, Buffer.from(line, 'utf8'));
    stage = 'fsync';
    fsyncSync(fd);
    return { ok: true };
  } catch (error) {
    const code = stage === 'fsync' ? 'LEDGER_FSYNC_FAILED' : stage === 'write' ? 'LEDGER_WRITE_FAILED' : 'LEDGER_CREATE_FAILED';
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // Closing is best effort here; the original failure is reported.
      }
      fd = null;
    }
    let removed = false;
    if (created) {
      try {
        unlinkSync(ledgerPath);
        removed = true;
      } catch {
        removed = false;
      }
    }
    return {
      ok: false,
      code,
      message: `${stage} failed for new ledger (${causeCode(error)}); created file removed=${removed}`,
    };
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // Closing after a durable fsync is best effort.
      }
    }
  }
}

interface AppendResult {
  ok: boolean;
  code?: string;
  message?: string;
  rolledBack?: boolean;
}

function appendEventDurable(ledgerPath: string, priorContent: string, line: string): AppendResult {
  let fd: number | null = null;
  let priorSize: number | null = null;
  let writtenAny = false;
  let stage: 'open' | 'write' | 'fsync' = 'open';
  try {
    fd = openSync(ledgerPath, 'a');
    const stat = fstatSync(fd);
    priorSize = stat.size;
    if (stat.size !== Buffer.byteLength(priorContent, 'utf8')) {
      return { ok: false, code: 'LEDGER_MODIFIED', message: 'ledger bytes changed between replay and append; refusing to write.', rolledBack: true };
    }
    const buffer = Buffer.from(line, 'utf8');
    stage = 'write';
    let offset = 0;
    while (offset < buffer.length) {
      writtenAny = true;
      const written = writeSync(fd, buffer, offset, buffer.length - offset);
      if (written <= 0) {
        const error: NodeJS.ErrnoException = new Error('write returned zero bytes');
        error.code = 'EIO';
        throw error;
      }
      offset += written;
    }
    stage = 'fsync';
    fsyncSync(fd);
    return { ok: true };
  } catch (error) {
    const code = stage === 'fsync' ? 'LEDGER_FSYNC_FAILED' : 'LEDGER_WRITE_FAILED';
    let rolledBack = !writtenAny;
    if (fd !== null && priorSize !== null && writtenAny) {
      try {
        ftruncateSync(fd, priorSize);
        rolledBack = true;
        try {
          fsyncSync(fd);
        } catch {
          // The bytes are restored in the current file; durability of the rollback cannot be confirmed.
        }
      } catch {
        rolledBack = false;
      }
    }
    return {
      ok: false,
      code,
      message: `${stage} failed (${causeCode(error)})${writtenAny ? `; rollback to prior size ${priorSize ?? 'unknown'} ${rolledBack ? 'succeeded' : 'FAILED'}` : ''}`,
      rolledBack,
    };
  } finally {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // Closing after a successfully recorded outcome is best effort.
      }
    }
  }
}

function lockFailureOutcome(command: BudgetCommand, ledgerPath: string, error: unknown): CommandOutcome {
  if (error instanceof LockError) {
    return failOutcome(command, ledgerPath, 1, gateError('LOCK_FAILED', `${error.message} ${error.hint}`));
  }
  return failOutcome(command, ledgerPath, 1, gateError('UNEXPECTED_ERROR', error instanceof Error ? error.message : String(error)));
}

function isLedgerPathArg(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function runBudgetInit(options: InitOptions): CommandOutcome {
  if (!isLedgerPathArg(options.ledger)) {
    return failOutcome('init', undefined, 2, gateError('INVALID_ARGUMENT', '--ledger=<file> is required and must be non-empty.'));
  }
  const validation = validateApproval(options);
  if (!validation.ok) return failOutcome('init', options.ledger, 2, gateError(validation.code, validation.message));
  const approved = validation.value;
  try {
    return withLock<CommandOutcome>(
      `${options.ledger}.lock`,
      () => {
        if (existsSync(options.ledger)) {
          return failOutcome(
            'init',
            options.ledger,
            1,
            gateError('LEDGER_EXISTS', `ledger already exists; init refuses to overwrite, reset or recharge it: ${options.ledger}`),
          );
        }
        const event: LedgerEventInit = {
          v: 1,
          seq: 1,
          type: 'init',
          authority: BUDGET_AUTHORITY,
          approvalRef: approved.approvalRef,
          unit: approved.unit,
          totalCap: approved.totalCap,
          perRequestCap: approved.perRequestCap,
        };
        const line = serializeLedgerEvent(event);
        const creation = createLedgerDurable(options.ledger, line);
        if (!creation.ok) return failOutcome('init', options.ledger, 1, gateError(creation.code, creation.message));
        const replay = replayLedger(line);
        if (!replay.ok) {
          return failOutcome(
            'init',
            options.ledger,
            1,
            gateError('LEDGER_INTEGRITY_UNCERTAIN', `newly written ledger failed replay: ${replay.error.message}`),
          );
        }
        return okOutcome('init', options.ledger, replay.state, {
          approvalRef: approved.approvalRef,
          unit: approved.unit,
          totalCap: approved.totalCap,
          perRequestCap: approved.perRequestCap,
        });
      },
      { waitMs: LOCK_WAIT_MS, command: 'budget-gate init' },
    );
  } catch (error) {
    return lockFailureOutcome('init', options.ledger, error);
  }
}

export function runBudgetStatus(ledgerPath: string): CommandOutcome {
  if (!isLedgerPathArg(ledgerPath)) {
    return failOutcome('status', undefined, 2, gateError('INVALID_ARGUMENT', '--ledger=<file> is required and must be non-empty.'));
  }
  const read = readLedger(ledgerPath);
  if (!read.ok) return failOutcome('status', ledgerPath, read.exitCode, read.error);
  return okOutcome('status', ledgerPath, read.state);
}

export function runBudgetReserve(ledgerPath: string, requestId: string): CommandOutcome {
  if (!isLedgerPathArg(ledgerPath)) {
    return failOutcome('reserve', undefined, 2, gateError('INVALID_ARGUMENT', '--ledger=<file> is required and must be non-empty.'));
  }
  if (!isNonEmptyRef(requestId)) {
    return failOutcome(
      'reserve',
      ledgerPath,
      2,
      gateError('INVALID_REQUEST_ID', '--request=<id> must be a non-empty single-line string without surrounding whitespace.'),
    );
  }
  if (!existsSync(ledgerPath)) {
    return failOutcome('reserve', ledgerPath, 2, gateError('LEDGER_NOT_FOUND', `ledger not found: ${ledgerPath}`));
  }
  try {
    return withLock<CommandOutcome>(
      `${ledgerPath}.lock`,
      () => {
        const read = readLedger(ledgerPath);
        if (!read.ok) return failOutcome('reserve', ledgerPath, read.exitCode, read.error);
        const plan = planReserve(read.state, requestId);
        if (plan.kind === 'reject') {
          return failOutcome(
            'reserve',
            ledgerPath,
            plan.code === 'INVALID_REQUEST_ID' ? 2 : 1,
            gateError(plan.code, plan.message, { details: { ...plan.details, requestId } }),
            { state: read.state },
          );
        }
        const line = serializeLedgerEvent(plan.event);
        const append = appendEventDurable(ledgerPath, read.content, line);
        if (!append.ok) {
          const code = append.code ?? 'LEDGER_WRITE_FAILED';
          return failOutcome(
            'reserve',
            ledgerPath,
            1,
            gateError(code, append.message ?? 'append failed', { details: { rolledBack: append.rolledBack === true } }),
            { state: append.rolledBack === true ? read.state : undefined, rolledBack: append.rolledBack === true },
          );
        }
        const next = replayLedger(read.content + line);
        if (!next.ok) {
          return failOutcome(
            'reserve',
            ledgerPath,
            1,
            gateError('LEDGER_INTEGRITY_UNCERTAIN', `appended ledger failed replay: ${next.error.message}`),
          );
        }
        return okOutcome('reserve', ledgerPath, next.state, {
          requestId,
          reserved: plan.event.reserved,
          remaining: next.state.remaining,
          canReserve: next.state.canReserve,
        });
      },
      { waitMs: LOCK_WAIT_MS, command: 'budget-gate reserve' },
    );
  } catch (error) {
    return lockFailureOutcome('reserve', ledgerPath, error);
  }
}

export function runBudgetSettle(options: SettleOptions): CommandOutcome {
  if (!isLedgerPathArg(options.ledger)) {
    return failOutcome('settle', undefined, 2, gateError('INVALID_ARGUMENT', '--ledger=<file> is required and must be non-empty.'));
  }
  if (!isNonEmptyRef(options.requestId)) {
    return failOutcome(
      'settle',
      options.ledger,
      2,
      gateError('INVALID_REQUEST_ID', '--request=<id> must be a non-empty single-line string without surrounding whitespace.'),
    );
  }
  if (options.complete === true && options.incomplete === true) {
    return failOutcome('settle', options.ledger, 2, gateError('INVALID_ARGUMENT', '--complete and --incomplete cannot be used together.'));
  }
  let usage: number | null = null;
  if (options.usage !== undefined) {
    usage = parseUsageArg(options.usage);
    if (usage === null) {
      return failOutcome(
        'settle',
        options.ledger,
        2,
        gateError('INVALID_USAGE', '--usage must be a non-negative base-10 integer (digits only, no sign, fraction or exponent).'),
      );
    }
  }
  if (!existsSync(options.ledger)) {
    return failOutcome('settle', options.ledger, 2, gateError('LEDGER_NOT_FOUND', `ledger not found: ${options.ledger}`));
  }
  const params: SettleParams = {
    requestId: options.requestId,
    usage,
    complete: options.complete === true,
    incomplete: options.incomplete === true,
  };
  try {
    return withLock<CommandOutcome>(
      `${options.ledger}.lock`,
      () => {
        const read = readLedger(options.ledger);
        if (!read.ok) return failOutcome('settle', options.ledger, read.exitCode, read.error);
        const plan = planSettle(read.state, params);
        if (plan.kind === 'idempotent') {
          return okOutcome('settle', options.ledger, read.state, {
            requestId: params.requestId,
            idempotent: true,
            charged: plan.record.charged,
            usage: plan.record.usage,
            complete: plan.record.complete,
            incomplete: plan.record.incomplete,
            reason: plan.record.reason,
            exceeded: plan.record.exceeded,
            settlement: plan.record,
          });
        }
        if (plan.kind === 'reject') {
          const exitCode = plan.code === 'INVALID_USAGE' || plan.code === 'INVALID_ARGUMENT' || plan.code === 'INVALID_REQUEST_ID' ? 2 : 1;
          return failOutcome('settle', options.ledger, exitCode, gateError(plan.code, plan.message), { state: read.state });
        }
        const line = serializeLedgerEvent(plan.event);
        const append = appendEventDurable(options.ledger, read.content, line);
        if (!append.ok) {
          const code = append.code ?? 'LEDGER_WRITE_FAILED';
          return failOutcome(
            'settle',
            options.ledger,
            1,
            gateError(code, append.message ?? 'append failed', { details: { rolledBack: append.rolledBack === true } }),
            { state: append.rolledBack === true ? read.state : undefined, rolledBack: append.rolledBack === true },
          );
        }
        const next = replayLedger(read.content + line);
        if (!next.ok) {
          return failOutcome(
            'settle',
            options.ledger,
            1,
            gateError('LEDGER_INTEGRITY_UNCERTAIN', `appended ledger failed replay: ${next.error.message}`),
          );
        }
        const record = next.state.settlements[next.state.settlements.length - 1];
        return okOutcome('settle', options.ledger, next.state, {
          requestId: params.requestId,
          idempotent: false,
          charged: plan.event.charged,
          usage: plan.event.usage,
          complete: plan.event.complete,
          incomplete: plan.event.incomplete,
          reason: plan.event.reason,
          exceeded: plan.event.exceeded,
          settlement: record,
        });
      },
      { waitMs: LOCK_WAIT_MS, command: 'budget-gate settle' },
    );
  } catch (error) {
    return lockFailureOutcome('settle', options.ledger, error);
  }
}
