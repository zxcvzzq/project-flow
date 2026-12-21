/**
 * PF-CALIBRATION-GATE-01: Pre-send budget gate, fixed request contract,
 * pricing & boundary proof validation, strict response/usage verification,
 * settlement/OVER_RESERVED state machine, and single-shot orchestration.
 *
 * Uses Node 24 built-in modules and ./deepseek-calibration-ledger.ts only.
 * Zero network implementation here (real HTTPS transport lives exclusively in
 * scripts/deepseek-calibration.ts). Zero coupling to agent/routing/SDK/MCP/old fixtures.
 */

import { randomUUID } from 'node:crypto';
import {
  ALLOWED_MODEL,
  BUDGET_LIMIT_U,
  BUDGET_LIMIT_STR,
  CAMPAIGN_ID,
  CAMPAIGN_PHASE,
  CHANNEL,
  DEFAULT_LEDGER_IO,
  ENDPOINT_URL,
  FIXED_REQUEST_BODY_BYTES,
  FIXED_REQUEST_SHA256,
  FROZEN_FLASH_PRICES_U,
  LedgerIntegrityError,
  MAX_REQUESTS,
  MAX_TOKENS,
  PRICE_VERSION,
  PROVIDER,
  RETRY_COUNT,
  SNAPSHOT_SHA256,
  UNIT_DETAIL,
  UNIT_NAME,
  WORST_CASE_P,
  WORST_CASE_Q,
  WORST_CASE_RESERVE_U,
  acquireExclusiveLedgerLock,
  commitReservationHeld,
  commitTerminalSettled,
  commitTerminalUnknownHeld,
  isNonNegSafeInt,
  loadAndVerifyLedger,
  parseLexicalUnsignedInt,
  scanStrictJsonBytes,
  sha256Hex,
  validateWhitelistedUsageObject,
} from './deepseek-calibration-ledger.ts';
import type {
  LedgerIoAdapter,
  PriceTier,
  TerminalLedgerState,
  VerifiedLedgerSnapshot,
  WhitelistedUsage,
} from './deepseek-calibration-ledger.ts';

export const API_KEY_ENV_NAME = 'PF_CALIBRATION_DEEPSEEK_API_KEY' as const;
export const MAX_RESPONSE_HEADER_BYTES = 16 * 1024;
export const MAX_RESPONSE_BODY_BYTES = 64 * 1024;
export const MAX_REQUEST_DURATION_MS = 15_000;
export const DEFAULT_CLOCK_MARGIN_MS = 60_000;
export const MAX_RESPONSE_TEXT_CHARS = 65_536;
export const MAX_RESPONSE_ID_CHARS = 128;
export const MAX_RESPONSE_CREATED_UNIX_SEC = 253402300799;
// Documented conservative tolerance for self-reported response creation time
// versus the locally observed attempt window. Beyond this the completion cannot
// be attributed to this attempt and the full reserve stays UNKNOWN_HELD.
export const RESPONSE_CREATED_TOLERANCE_SEC = 300;

export const TIER_EVIDENCE_TRUST_NOTE =
  'Operator-preset declaration only: the shipped CLI reads tier-evidence.json for --live from the same private root; it is an operator-declared file, not a cryptographic proof, signature, or independent verification of real prices, calendar, clock, account, or tail fees. reportedModel is self-reported, not proof of the served model.';

export type CalibrationCliMode = 'default' | 'dry-run' | 'status' | 'live';

export interface ParsedCliArgsResult {
  readonly ok: boolean;
  readonly mode?: CalibrationCliMode;
  readonly errorCode?: string;
}

export interface BudgetEvaluationInput {
  readonly limitU: unknown;
  readonly settledU: unknown;
  readonly heldItemsU: readonly unknown[];
  readonly newReserveU: unknown;
}

export type BudgetEvaluationResult =
  | {
      readonly authorized: true;
      readonly status: 'ALLOWED' | 'ALLOWED_EQUAL_ZERO_REMAINING';
      readonly limitU: bigint;
      readonly settledU: bigint;
      readonly heldSumU: bigint;
      readonly newReserveU: bigint;
      readonly totalProjectedU: bigint;
      readonly remainingU: bigint;
    }
  | {
      readonly authorized: false;
      readonly status: 'REJECTED';
      readonly reasonCode: string;
      readonly excessU?: bigint;
    };

export interface SettlementTierEvidence {
  readonly priceVersion: string;
  readonly snapshotSha256: string;
  readonly sourceKind: string;
  readonly tailChargesConfirmedZero: boolean;
  readonly startUtc: string;
  readonly endUtc: string;
  readonly clockUncertaintySec: number;
  readonly calendarDayTypes: Readonly<Record<string, 'workday' | 'weekend' | 'holiday'>>;
  readonly declaredTier?: PriceTier;
}

export type TransportOutcome =
  | {
      readonly ok: true;
      readonly statusCode: number;
      readonly headerBytesLength: number;
      readonly contentEncoding?: string;
      readonly transferEncoding?: string;
      readonly bodyBytes: Uint8Array;
      readonly redirected?: boolean;
      readonly upgraded?: boolean;
      readonly truncated?: boolean;
    }
  | {
      readonly ok: false;
      readonly reasonCode: string;
      readonly statusCode?: number;
      readonly headerBytesLength?: number;
      readonly bodyBytes?: Uint8Array;
    };

export interface CalibrationTransportRequest {
  readonly url: string;
  readonly method: 'POST';
  readonly headers: Readonly<Record<string, string>>;
  readonly bodyBytes: Uint8Array;
  readonly timeoutMs: number;
  readonly maxHeaderBytes: number;
  readonly maxBodyBytes: number;
  readonly signal: AbortSignal;
}

export type CalibrationTransport = (
  request: CalibrationTransportRequest,
) => Promise<TransportOutcome>;

export interface CalibrationCommandOptions {
  readonly argv: readonly string[];
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly privateRoot: string;
  readonly transport?: CalibrationTransport;
  readonly io?: LedgerIoAdapter;
  readonly nowMs?: () => number;
  readonly requestId?: string;
  readonly attemptId?: string;
  readonly tierEvidence?: SettlementTierEvidence;
  readonly requestTimeoutMs?: number;
}

export interface CalibrationCommandOutput {
  readonly exitCode: 0 | 1 | 2;
  readonly ok: boolean;
  readonly mode: CalibrationCliMode | 'invalid';
  readonly payload: Readonly<Record<string, unknown>>;
}

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function checkClosedKeys(obj: Record<string, unknown>, allowed: ReadonlySet<string>): boolean {
  const keys = Object.getOwnPropertyNames(obj);
  for (const k of keys) {
    if (DANGEROUS_KEYS.has(k) || !allowed.has(k)) return false;
  }
  return keys.length === allowed.size;
}

// ---------------------------------------------------------------------------
// C1: CLI Argument & API Key Discipline
// ---------------------------------------------------------------------------
export function parseCalibrationCliArgs(argv: readonly string[]): ParsedCliArgsResult {
  if (!Array.isArray(argv)) {
    return { ok: false, errorCode: 'CLI_INVALID_ARGV' };
  }
  if (argv.length === 0) {
    return { ok: true, mode: 'default' };
  }
  if (argv.length > 1) {
    // Reject duplicates, mixed modes, extra flags, or positional overrides.
    const allowedModes = new Set(['--dry-run', '--status', '--live']);
    const seen = new Set<string>();
    for (const arg of argv) {
      if (typeof arg !== 'string' || !allowedModes.has(arg)) {
        return { ok: false, errorCode: 'CLI_UNKNOWN_OR_OVERRIDE_ARG' };
      }
      if (seen.has(arg)) {
        return { ok: false, errorCode: 'CLI_DUPLICATE_FLAG' };
      }
      seen.add(arg);
    }
    return { ok: false, errorCode: 'CLI_MIXED_MODE_FLAGS' };
  }
  const single = argv[0];
  if (single === '--dry-run') return { ok: true, mode: 'dry-run' };
  if (single === '--status') return { ok: true, mode: 'status' };
  if (single === '--live') return { ok: true, mode: 'live' };
  return { ok: false, errorCode: 'CLI_UNKNOWN_OR_OVERRIDE_ARG' };
}

export function validateCalibrationApiKey(
  env: Readonly<Record<string, string | undefined>>,
): { readonly ok: true; readonly apiKey: string } | { readonly ok: false; readonly errorCode: string } {
  const raw = env[API_KEY_ENV_NAME];
  if (raw === undefined || raw === null) {
    return { ok: false, errorCode: 'AUTH_KEY_MISSING' };
  }
  if (typeof raw !== 'string') {
    return { ok: false, errorCode: 'AUTH_KEY_INVALID_TYPE' };
  }
  if (raw.length === 0) {
    return { ok: false, errorCode: 'AUTH_KEY_EMPTY' };
  }
  if (/[\x00-\x1f\x7f]/.test(raw)) {
    return { ok: false, errorCode: 'AUTH_KEY_CONTROL_CHARS' };
  }
  if (/\s/.test(raw)) {
    return { ok: false, errorCode: 'AUTH_KEY_WHITESPACE' };
  }
  if (!/^[\x21-\x7e]+$/.test(raw) || raw.length < 8 || raw.length > 512) {
    return { ok: false, errorCode: 'AUTH_KEY_INVALID_FORMAT' };
  }
  return { ok: true, apiKey: raw };
}

// ---------------------------------------------------------------------------
// C3: Pure BigInt Reserve & Budget Arithmetic (Equal Allowed, Remaining = 0)
// ---------------------------------------------------------------------------
export function computeWorstCaseReserveU(
  P: unknown = WORST_CASE_P,
  Q: unknown = WORST_CASE_Q,
): { readonly ok: true; readonly reserveU: bigint } | { readonly ok: false; readonly reasonCode: string } {
  const pBig = parseLexicalUnsignedInt(P);
  const qBig = parseLexicalUnsignedInt(Q);
  if (pBig === null || qBig === null) {
    return { ok: false, reasonCode: 'ARITH_INVALID_BOUND_INTEGER' };
  }
  if (pBig <= 0n || qBig <= 0n) {
    return { ok: false, reasonCode: 'ARITH_NON_POSITIVE_BOUND' };
  }
  const peak = FROZEN_FLASH_PRICES_U.peak;
  const reserveU = pBig * peak.M + qBig * peak.O;
  return { ok: true, reserveU };
}

export function evaluateBudgetAvailability(input: BudgetEvaluationInput): BudgetEvaluationResult {
  const limitU = parseLexicalUnsignedInt(input.limitU);
  const settledU = parseLexicalUnsignedInt(input.settledU);
  const newReserveU = parseLexicalUnsignedInt(input.newReserveU);
  if (limitU === null || settledU === null || newReserveU === null) {
    return { authorized: false, status: 'REJECTED', reasonCode: 'BUDGET_INVALID_AMOUNT_LEXEME' };
  }
  if (!Array.isArray(input.heldItemsU)) {
    return { authorized: false, status: 'REJECTED', reasonCode: 'BUDGET_INVALID_HELD_LIST' };
  }
  let heldSumU = 0n;
  for (const item of input.heldItemsU) {
    const itemU = parseLexicalUnsignedInt(item);
    if (itemU === null) {
      return { authorized: false, status: 'REJECTED', reasonCode: 'BUDGET_INVALID_HELD_LEXEME' };
    }
    heldSumU += itemU;
  }

  const totalProjectedU = settledU + heldSumU + newReserveU;
  if (totalProjectedU > limitU) {
    return {
      authorized: false,
      status: 'REJECTED',
      reasonCode: 'BUDGET_EXCEEDED',
      excessU: totalProjectedU - limitU,
    };
  }
  const remainingU = limitU - totalProjectedU;
  return {
    authorized: true,
    status: remainingU === 0n ? 'ALLOWED_EQUAL_ZERO_REMAINING' : 'ALLOWED',
    limitU,
    settledU,
    heldSumU,
    newReserveU,
    totalProjectedU,
    remainingU,
  };
}

// ---------------------------------------------------------------------------
// C4: Boundary & Pricing Contract Validation
// ---------------------------------------------------------------------------
const BOUNDARY_PROOF_KEYS = new Set([
  'schemaVersion',
  'priceVersion',
  'snapshotSha256',
  'provider',
  'channel',
  'model',
  'singleTextContractOnly',
  'noOtherFeesProven',
  'extras',
  'tailFeesCovered',
  'tailFeeMaxU',
  'wrapperProven',
  'hiddenContextProvenAbsent',
  'modelMappingProven',
  'outputConstraintProven',
  'inputBoundTokens',
  'outputBoundTokens',
  'hiddenRetriesAbsent',
  'maxRetries',
  'maxRequests',
  'priceCeilingVerified',
  'peakPricesU',
  'offpeakPricesU',
  'validFromUtc',
  'validUntilUtc',
  'authorizerKind',
]);

const TIER_PRICE_KEYS = new Set(['H', 'M', 'O']);

function parseStrictUtcIsoToMs(ts: unknown): number | null {
  if (typeof ts !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/.exec(ts);
  if (m === null) return null;
  const y = Number(m[1]);
  const mon = Number(m[2]);
  const d = Number(m[3]);
  const hh = Number(m[4]);
  const mm = Number(m[5]);
  const ss = Number(m[6]);
  if (mon < 1 || mon > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return null;
  const dt = new Date(Date.UTC(y, mon - 1, d, hh, mm, ss));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mon - 1 ||
    dt.getUTCDate() !== d ||
    dt.getUTCHours() !== hh ||
    dt.getUTCMinutes() !== mm ||
    dt.getUTCSeconds() !== ss
  ) {
    return null;
  }
  return dt.getTime();
}

export function validateBoundaryProof(
  proof: unknown,
  nowMs: number,
  clockMarginMs: number = DEFAULT_CLOCK_MARGIN_MS,
): { readonly ok: true; readonly reserveU: bigint } | { readonly ok: false; readonly reasonCode: string } {
  if (!isPlainObject(proof) || !checkClosedKeys(proof, BOUNDARY_PROOF_KEYS)) {
    return { ok: false, reasonCode: 'CONTRACT_INVALID_SCHEMA' };
  }
  if (proof['schemaVersion'] !== 1) {
    return { ok: false, reasonCode: 'CONTRACT_INVALID_VERSION' };
  }
  if (proof['priceVersion'] !== PRICE_VERSION || proof['snapshotSha256'] !== SNAPSHOT_SHA256) {
    return { ok: false, reasonCode: 'CONTRACT_PRICE_SNAPSHOT_MISMATCH' };
  }
  if (
    proof['provider'] !== PROVIDER ||
    proof['channel'] !== CHANNEL ||
    proof['model'] !== ALLOWED_MODEL
  ) {
    return { ok: false, reasonCode: 'CONTRACT_ROUTE_MISMATCH' };
  }
  if (proof['authorizerKind'] !== 'independent-contract-proof') {
    return { ok: false, reasonCode: 'CONTRACT_UNSUPPORTED_AUTHORIZER' };
  }
  if (proof['singleTextContractOnly'] !== true) {
    return { ok: false, reasonCode: 'CONTRACT_NOT_SINGLE_TEXT' };
  }
  if (proof['noOtherFeesProven'] !== true || proof['extras'] !== 'none') {
    return { ok: false, reasonCode: 'CONTRACT_UNKNOWN_OR_EXTRA_FEES' };
  }
  if (proof['tailFeesCovered'] !== true || proof['tailFeeMaxU'] !== '0') {
    return { ok: false, reasonCode: 'CONTRACT_TAIL_FEES_UNCOVERED' };
  }
  if (proof['wrapperProven'] !== true) {
    return { ok: false, reasonCode: 'CONTRACT_WRAPPER_UNPROVEN' };
  }
  if (proof['hiddenContextProvenAbsent'] !== true) {
    return { ok: false, reasonCode: 'CONTRACT_HIDDEN_CONTEXT_UNPROVEN' };
  }
  if (proof['modelMappingProven'] !== true) {
    return { ok: false, reasonCode: 'CONTRACT_MODEL_MAPPING_UNPROVEN' };
  }
  if (proof['outputConstraintProven'] !== true) {
    return { ok: false, reasonCode: 'CONTRACT_OUTPUT_CONSTRAINT_UNPROVEN' };
  }
  if (
    proof['hiddenRetriesAbsent'] !== true ||
    proof['maxRetries'] !== RETRY_COUNT ||
    proof['maxRequests'] !== MAX_REQUESTS
  ) {
    return { ok: false, reasonCode: 'CONTRACT_HIDDEN_RETRIES_POSSIBLE' };
  }
  if (proof['inputBoundTokens'] !== Number(WORST_CASE_P) || proof['outputBoundTokens'] !== Number(WORST_CASE_Q)) {
    return { ok: false, reasonCode: 'CONTRACT_TOKEN_BOUNDS_MISMATCH' };
  }
  if (proof['priceCeilingVerified'] !== true) {
    return { ok: false, reasonCode: 'CONTRACT_PRICE_CEILING_UNVERIFIED' };
  }

  const peak = proof['peakPricesU'];
  const offpeak = proof['offpeakPricesU'];
  if (!isPlainObject(peak) || !checkClosedKeys(peak, TIER_PRICE_KEYS)) {
    return { ok: false, reasonCode: 'CONTRACT_INVALID_PEAK_PRICES' };
  }
  if (!isPlainObject(offpeak) || !checkClosedKeys(offpeak, TIER_PRICE_KEYS)) {
    return { ok: false, reasonCode: 'CONTRACT_INVALID_OFFPEAK_PRICES' };
  }
  if (
    peak['H'] !== FROZEN_FLASH_PRICES_U.peak.H.toString() ||
    peak['M'] !== FROZEN_FLASH_PRICES_U.peak.M.toString() ||
    peak['O'] !== FROZEN_FLASH_PRICES_U.peak.O.toString()
  ) {
    return { ok: false, reasonCode: 'CONTRACT_PEAK_PRICE_MISMATCH' };
  }
  if (
    offpeak['H'] !== FROZEN_FLASH_PRICES_U.offpeak.H.toString() ||
    offpeak['M'] !== FROZEN_FLASH_PRICES_U.offpeak.M.toString() ||
    offpeak['O'] !== FROZEN_FLASH_PRICES_U.offpeak.O.toString()
  ) {
    return { ok: false, reasonCode: 'CONTRACT_OFFPEAK_PRICE_MISMATCH' };
  }

  const fromMs = parseStrictUtcIsoToMs(proof['validFromUtc']);
  const untilMs = parseStrictUtcIsoToMs(proof['validUntilUtc']);
  if (fromMs === null || untilMs === null || untilMs <= fromMs) {
    return { ok: false, reasonCode: 'CONTRACT_INVALID_VALIDITY_WINDOW' };
  }
  if (!Number.isFinite(nowMs) || !Number.isFinite(clockMarginMs) || clockMarginMs < 0) {
    return { ok: false, reasonCode: 'CONTRACT_INVALID_CLOCK' };
  }
  if (nowMs < fromMs || nowMs + clockMarginMs >= untilMs) {
    return { ok: false, reasonCode: 'CONTRACT_EXPIRED_OR_NOT_YET_VALID' };
  }

  const reserve = computeWorstCaseReserveU(proof['inputBoundTokens'], proof['outputBoundTokens']);
  if (!reserve.ok || reserve.reserveU !== WORST_CASE_RESERVE_U) {
    return { ok: false, reasonCode: 'CONTRACT_RESERVE_MISMATCH' };
  }
  return { ok: true, reserveU: reserve.reserveU };
}

// ---------------------------------------------------------------------------
// Settlement Tier Proof (Beijing UTC+08:00 Pure Integer Time & Range Proof)
// ---------------------------------------------------------------------------
const BEIJING_OFFSET_SEC = 28800n;
const SECONDS_PER_DAY = 86400n;
const PEAK_WINDOWS: readonly [number, number][] = [
  [32400, 43199], // [09:00:00, 12:00:00)
  [50400, 64799], // [14:00:00, 18:00:00)
];
const OFFPEAK_WINDOWS: readonly [number, number][] = [
  [0, 32399],
  [43200, 50399],
  [64800, 86399],
];

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth(y: number, m: number): number {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  if (m === 4 || m === 6 || m === 9 || m === 11) return 30;
  return 31;
}

function daysFromCivil(y: number, m: number, d: number): number {
  const yr = m <= 2 ? y - 1 : y;
  const era = Math.floor(yr / 400);
  const yoe = yr - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z: number): [number, number, number] {
  const zz = z + 719468;
  const era = Math.floor((zz >= 0 ? zz : zz - 146096) / 146097);
  const doe = zz - era * 146097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  return [y + (m <= 2 ? 1 : 0), m, d];
}

function floorDivBig(a: bigint, b: bigint): bigint {
  const q = a / b;
  const r = a % b;
  return r < 0n ? q - 1n : q;
}

function parseStrictTimestampToUtcSec(ts: unknown): bigint | null {
  if (typeof ts !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(Z|\+08:00)$/.exec(ts);
  if (m === null) return null;
  const y = Number(m[1]);
  const mon = Number(m[2]);
  const d = Number(m[3]);
  const hh = Number(m[4]);
  const mm = Number(m[5]);
  const ss = Number(m[6]);
  const tz = m[7];
  if (mon < 1 || mon > 12 || d < 1 || d > daysInMonth(y, mon) || hh > 23 || mm > 59 || ss > 59) {
    return null;
  }
  const dayCount = BigInt(daysFromCivil(y, mon, d));
  const localSec = dayCount * SECONDS_PER_DAY + BigInt(hh * 3600 + mm * 60 + ss);
  return tz === 'Z' ? localSec : localSec - BEIJING_OFFSET_SEC;
}

const TIER_EVIDENCE_ALLOWED_KEYS = new Set([
  'priceVersion',
  'snapshotSha256',
  'sourceKind',
  'tailChargesConfirmedZero',
  'startUtc',
  'endUtc',
  'clockUncertaintySec',
  'calendarDayTypes',
  'declaredTier',
]);

export function evaluateSettlementTierProof(
  evidence: unknown,
): { readonly ok: true; readonly tier: PriceTier } | { readonly ok: false; readonly reasonCode: string } {
  if (evidence === undefined || evidence === null) {
    return { ok: false, reasonCode: 'TIER_EVIDENCE_MISSING' };
  }
  if (!isPlainObject(evidence)) {
    return { ok: false, reasonCode: 'TIER_EVIDENCE_INVALID' };
  }
  for (const key of Object.getOwnPropertyNames(evidence)) {
    if (DANGEROUS_KEYS.has(key) || !TIER_EVIDENCE_ALLOWED_KEYS.has(key)) {
      return { ok: false, reasonCode: 'TIER_EVIDENCE_UNKNOWN_FIELD' };
    }
  }
  if (evidence['priceVersion'] !== PRICE_VERSION || evidence['snapshotSha256'] !== SNAPSHOT_SHA256) {
    return { ok: false, reasonCode: 'TIER_PRICE_SNAPSHOT_MISMATCH' };
  }
  if (evidence['sourceKind'] !== 'trusted-time-range') {
    return { ok: false, reasonCode: 'TIER_UNTRUSTED_EVIDENCE_SOURCE' };
  }
  if (evidence['tailChargesConfirmedZero'] !== true) {
    return { ok: false, reasonCode: 'TIER_TAIL_CHARGES_UNCONFIRMED' };
  }
  if (!isNonNegSafeInt(evidence['clockUncertaintySec'])) {
    return { ok: false, reasonCode: 'TIER_INVALID_CLOCK_UNCERTAINTY' };
  }
  const startUtcSec = parseStrictTimestampToUtcSec(evidence['startUtc']);
  const endUtcSec = parseStrictUtcIsoOrBjSec(evidence['endUtc']);
  if (startUtcSec === null || endUtcSec === null || endUtcSec < startUtcSec) {
    return { ok: false, reasonCode: 'TIER_INVALID_TIME_INTERVAL' };
  }

  const cal = evidence['calendarDayTypes'];
  if (!isPlainObject(cal)) {
    return { ok: false, reasonCode: 'TIER_CALENDAR_MISSING' };
  }

  const errSec = BigInt(evidence['clockUncertaintySec']);
  const loBjSec = startUtcSec + BEIJING_OFFSET_SEC - errSec;
  const hiBjSec = endUtcSec + BEIJING_OFFSET_SEC + errSec;
  const loDay = floorDivBig(loBjSec, SECONDS_PER_DAY);
  const hiDay = floorDivBig(hiBjSec, SECONDS_PER_DAY);
  if (hiDay - loDay > 3n) {
    return { ok: false, reasonCode: 'TIER_INTERVAL_TOO_WIDE' };
  }

  let hasPeak = false;
  let hasOffpeak = false;
  const windowDays: Array<{ day: bigint; dateStr: string }> = [];
  for (let day = loDay; day <= hiDay; day += 1n) {
    const [y, m, d] = civilFromDays(Number(day));
    windowDays.push({
      day,
      dateStr: `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    });
  }
  const allowedCalendarDates = new Set(windowDays.map((item) => item.dateStr));
  // The declaration is closed: extra calendar dates are not ignored.
  for (const key of Object.getOwnPropertyNames(cal)) {
    if (!allowedCalendarDates.has(key)) {
      return { ok: false, reasonCode: 'TIER_EVIDENCE_UNKNOWN_FIELD' };
    }
  }
  for (const { day, dateStr } of windowDays) {
    if (!Object.prototype.hasOwnProperty.call(cal, dateStr)) {
      return { ok: false, reasonCode: 'TIER_CALENDAR_DATE_MISSING' };
    }
    const dayType = cal[dateStr];
    if (dayType !== 'workday' && dayType !== 'weekend' && dayType !== 'holiday') {
      return { ok: false, reasonCode: 'TIER_CALENDAR_INVALID_TYPE' };
    }
    const dayStartSec = day * SECONDS_PER_DAY;
    const dayEndSec = dayStartSec + SECONDS_PER_DAY - 1n;
    const secLo = loBjSec > dayStartSec ? Number(loBjSec - dayStartSec) : 0;
    const secHi = hiBjSec < dayEndSec ? Number(hiBjSec - dayStartSec) : 86399;

    if (dayType === 'holiday' || dayType === 'weekend') {
      hasOffpeak = true;
    } else {
      for (const [wLo, wHi] of PEAK_WINDOWS) {
        if (Math.max(secLo, wLo) <= Math.min(secHi, wHi)) hasPeak = true;
      }
      for (const [wLo, wHi] of OFFPEAK_WINDOWS) {
        if (Math.max(secLo, wLo) <= Math.min(secHi, wHi)) hasOffpeak = true;
      }
    }
  }

  if (hasPeak && hasOffpeak) {
    return { ok: false, reasonCode: 'TIER_CROSS_BAND_AMBIGUOUS' };
  }
  if (!hasPeak && !hasOffpeak) {
    return { ok: false, reasonCode: 'TIER_INDETERMINATE' };
  }
  const tier: PriceTier = hasPeak ? 'peak' : 'offpeak';
  if (evidence['declaredTier'] !== undefined && evidence['declaredTier'] !== tier) {
    return { ok: false, reasonCode: 'TIER_DECLARED_MISMATCH' };
  }
  return { ok: true, tier };
}

function parseStrictUtcIsoOrBjSec(ts: unknown): bigint | null {
  return parseStrictTimestampToUtcSec(ts);
}

/**
 * P1-01/P1-05: bind the operator declaration to the OBSERVED attempt. A
 * declaration that is merely internally classified is NOT enough: its
 * uncertainty-inclusive interval must cover the whole bounded request window
 * as measured by the local clock, both before reservation and again at
 * completion. This is a trust boundary, not proof of provider behavior.
 */
export function evaluateTierEvidenceForAttempt(
  evidence: unknown,
  observedStartMs: number,
  observedEndMs: number,
  maxRequestDurationMs: number = MAX_REQUEST_DURATION_MS,
): { readonly ok: true; readonly tier: PriceTier } | { readonly ok: false; readonly reasonCode: string } {
  const proof = evaluateSettlementTierProof(evidence);
  if (!proof.ok) return proof;
  const ev = evidence as SettlementTierEvidence;
  const startSec = parseStrictTimestampToUtcSec(ev.startUtc);
  const endSec = parseStrictUtcIsoOrBjSec(ev.endUtc);
  if (startSec === null || endSec === null || !isNonNegSafeInt(ev.clockUncertaintySec)) {
    return { ok: false, reasonCode: 'TIER_OBSERVATION_INVALID_DECLARATION' };
  }
  if (
    !Number.isFinite(observedStartMs) ||
    !Number.isFinite(observedEndMs) ||
    !Number.isSafeInteger(observedStartMs) ||
    !Number.isSafeInteger(observedEndMs) ||
    observedEndMs < observedStartMs ||
    !Number.isSafeInteger(maxRequestDurationMs) ||
    maxRequestDurationMs <= 0 ||
    maxRequestDurationMs > MAX_REQUEST_DURATION_MS
  ) {
    return { ok: false, reasonCode: 'TIER_OBSERVATION_INVALID_CLOCK' };
  }
  const errSec = BigInt(ev.clockUncertaintySec);
  const loSec = startSec - errSec;
  const hiSec = endSec + errSec;
  const obsStartSec = BigInt(Math.floor(observedStartMs / 1000));
  const obsEndSec = BigInt(Math.floor(observedEndMs / 1000));
  const fullWindowSec = BigInt(Math.ceil(maxRequestDurationMs / 1000));
  if (obsStartSec < loSec || obsStartSec + fullWindowSec > hiSec || obsEndSec > hiSec || obsEndSec < obsStartSec) {
    return { ok: false, reasonCode: 'TIER_OBSERVATION_UNCOVERED' };
  }
  return { ok: true, tier: proof.tier };
}

/**
 * P1-08: a self-reported response creation time must be attributable to the
 * observed attempt window under a documented conservative tolerance.
 */
export function evaluateResponseCreatedAttribution(
  createdSec: number,
  observedStartSec: number,
  observedEndSec: number,
  toleranceSec: number = RESPONSE_CREATED_TOLERANCE_SEC,
): { readonly ok: true } | { readonly ok: false; readonly reasonCode: string } {
  if (
    !Number.isSafeInteger(createdSec) ||
    !Number.isSafeInteger(observedStartSec) ||
    !Number.isSafeInteger(observedEndSec) ||
    !Number.isSafeInteger(toleranceSec) ||
    toleranceSec < 0 ||
    observedEndSec < observedStartSec
  ) {
    return { ok: false, reasonCode: 'RESPONSE_CREATED_UNATTRIBUTABLE' };
  }
  const lo = BigInt(observedStartSec - toleranceSec);
  const hi = BigInt(observedEndSec + toleranceSec);
  const created = BigInt(createdSec);
  if (created < lo || created > hi) {
    return { ok: false, reasonCode: 'RESPONSE_CREATED_UNATTRIBUTABLE' };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// C8 & C10: Strict Response & Closed Usage Validation (Zero Sentinel Leakage)
// ---------------------------------------------------------------------------
const RESPONSE_ALLOWED_KEYS = new Set([
  'id',
  'object',
  'created',
  'model',
  'choices',
  'usage',
  'system_fingerprint',
]);
const CHOICE_ALLOWED_KEYS = new Set(['index', 'message', 'logprobs', 'finish_reason']);
const MESSAGE_ALLOWED_KEYS = new Set(['role', 'content', 'reasoning_content']);
const MESSAGE_REQUIRED_KEYS = new Set(['role', 'content']);
const VALID_TERMINAL_FINISH_REASONS = new Set(['stop', 'length']);

function hasOwnKey(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isBoundedResponseId(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= 1 &&
    value.length <= MAX_RESPONSE_ID_CHARS &&
    /^[\x21-\x7e]+$/.test(value)
  );
}

function containsNestedKeyNamed(
  node: unknown,
  targetKey: string,
  path: string,
  ignorePath: string,
): boolean {
  if (node === null || typeof node !== 'object') return false;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      if (containsNestedKeyNamed(node[i], targetKey, `${path}/${i}`, ignorePath)) return true;
    }
    return false;
  }
  for (const key of Object.getOwnPropertyNames(node)) {
    const childPath = `${path}/${key}`;
    if (key === targetKey && childPath !== ignorePath) return true;
    const val = (node as Record<string, unknown>)[key];
    if (containsNestedKeyNamed(val, targetKey, childPath, ignorePath)) return true;
  }
  return false;
}

export type ResponseValidationResult =
  | {
      readonly ok: true;
      readonly created: number;
      readonly reportedModel: typeof ALLOWED_MODEL;
      readonly usage: WhitelistedUsage;
    }
  | {
      readonly ok: false;
      readonly reasonCode: string;
      readonly reportedModel: typeof ALLOWED_MODEL | '<unrecognized>' | null;
      readonly usage: WhitelistedUsage | null;
    };

export function parseAndValidateApiResponse(bodyBytes: Uint8Array): ResponseValidationResult {
  const scan = scanStrictJsonBytes(bodyBytes, {
    maxBytes: MAX_RESPONSE_BODY_BYTES,
    requireAllNumbersCanonicalInt: true,
  });
  if (!scan.ok) {
    let reasonCode = 'RESPONSE_INVALID_JSON';
    if (scan.errorCode === 'JSON_DUPLICATE_KEY') {
      reasonCode = 'RESPONSE_DUPLICATE_JSON_KEY';
    } else if (scan.errorCode === 'JSON_NON_CANONICAL_NUMBER') {
      reasonCode = scan.nonCanonicalNumberPaths.some((path) => path.startsWith('/usage/'))
        ? 'RESPONSE_USAGE_NON_CANONICAL_NUMBER'
        : 'RESPONSE_NON_CANONICAL_NUMBER';
    }
    return {
      ok: false,
      reasonCode,
      reportedModel: null,
      usage: null,
    };
  }
  const root = scan.value;
  if (!isPlainObject(root)) {
    return { ok: false, reasonCode: 'RESPONSE_NOT_OBJECT', reportedModel: null, usage: null };
  }

  // Safely sanitize reported model immediately so untrusted sentinels never escape.
  const rawModel = root['model'];
  const safeReportedModel: typeof ALLOWED_MODEL | '<unrecognized>' | null =
    typeof rawModel === 'string'
      ? rawModel === ALLOWED_MODEL
        ? ALLOWED_MODEL
        : '<unrecognized>'
      : null;

  // Reject any nested/forged usage object outside root /usage
  if (containsNestedKeyNamed(root, 'usage', '', '/usage')) {
    return {
      ok: false,
      reasonCode: 'RESPONSE_FORBIDDEN_NESTED_USAGE',
      reportedModel: safeReportedModel,
      usage: null,
    };
  }

  for (const key of RESPONSE_ALLOWED_KEYS) {
    if (!hasOwnKey(root, key)) {
      return { ok: false, reasonCode: 'RESPONSE_MISSING_FIELD', reportedModel: safeReportedModel, usage: null };
    }
  }

  for (const key of Object.getOwnPropertyNames(root)) {
    if (DANGEROUS_KEYS.has(key) || !RESPONSE_ALLOWED_KEYS.has(key)) {
      return {
        ok: false,
        reasonCode: 'RESPONSE_UNKNOWN_OR_FEE_FIELD',
        reportedModel: safeReportedModel,
        usage: null,
      };
    }
  }

  if (root['object'] !== 'chat.completion') {
    return {
      ok: false,
      reasonCode: 'RESPONSE_NOT_NON_STREAMING_COMPLETION',
      reportedModel: safeReportedModel,
      usage: null,
    };
  }

  if (rawModel !== ALLOWED_MODEL) {
    return {
      ok: false,
      reasonCode: 'RESPONSE_MODEL_MISMATCH',
      reportedModel: safeReportedModel,
      usage: null,
    };
  }

  if (!isBoundedResponseId(root['id'])) {
    return { ok: false, reasonCode: 'RESPONSE_INVALID_ID', reportedModel: safeReportedModel, usage: null };
  }
  if (!isBoundedResponseId(root['system_fingerprint'])) {
    return { ok: false, reasonCode: 'RESPONSE_INVALID_SYSTEM_FINGERPRINT', reportedModel: safeReportedModel, usage: null };
  }
  const createdAt = root['created'];
  if (!isNonNegSafeInt(createdAt) || createdAt < 1 || createdAt > MAX_RESPONSE_CREATED_UNIX_SEC) {
    return { ok: false, reasonCode: 'RESPONSE_INVALID_CREATED', reportedModel: safeReportedModel, usage: null };
  }

  const choices = root['choices'];
  if (!Array.isArray(choices) || choices.length !== 1 || !isPlainObject(choices[0])) {
    return {
      ok: false,
      reasonCode: 'RESPONSE_INVALID_CHOICES',
      reportedModel: safeReportedModel,
      usage: null,
    };
  }
  const choice = choices[0];
  for (const key of CHOICE_ALLOWED_KEYS) {
    if (!hasOwnKey(choice, key)) {
      return { ok: false, reasonCode: 'RESPONSE_MISSING_CHOICE_FIELD', reportedModel: safeReportedModel, usage: null };
    }
  }
  for (const key of Object.getOwnPropertyNames(choice)) {
    if (DANGEROUS_KEYS.has(key) || !CHOICE_ALLOWED_KEYS.has(key)) {
      return {
        ok: false,
        reasonCode: 'RESPONSE_UNKNOWN_CHOICE_FIELD',
        reportedModel: safeReportedModel,
        usage: null,
      };
    }
  }
  const choiceIndex = choice['index'];
  if (typeof choiceIndex !== 'number' || !Number.isSafeInteger(choiceIndex) || choiceIndex !== 0 || Object.is(choiceIndex, -0)) {
    return { ok: false, reasonCode: 'RESPONSE_INVALID_CHOICE_INDEX', reportedModel: safeReportedModel, usage: null };
  }
  const finishReason = choice['finish_reason'];
  if (typeof finishReason !== 'string' || !VALID_TERMINAL_FINISH_REASONS.has(finishReason)) {
    return {
      ok: false,
      reasonCode: 'RESPONSE_NO_VALID_TERMINAL_FINISH',
      reportedModel: safeReportedModel,
      usage: null,
    };
  }

  const message = choice['message'];
  if (!isPlainObject(message)) {
    return { ok: false, reasonCode: 'RESPONSE_INVALID_MESSAGE', reportedModel: safeReportedModel, usage: null };
  }
  for (const key of MESSAGE_REQUIRED_KEYS) {
    if (!hasOwnKey(message, key)) {
      return { ok: false, reasonCode: 'RESPONSE_INVALID_MESSAGE', reportedModel: safeReportedModel, usage: null };
    }
  }
  for (const key of Object.getOwnPropertyNames(message)) {
    if (DANGEROUS_KEYS.has(key) || !MESSAGE_ALLOWED_KEYS.has(key)) {
      return { ok: false, reasonCode: 'RESPONSE_UNKNOWN_MESSAGE_FIELD', reportedModel: safeReportedModel, usage: null };
    }
  }
  if (message['role'] !== 'assistant') {
    return { ok: false, reasonCode: 'RESPONSE_INVALID_MESSAGE', reportedModel: safeReportedModel, usage: null };
  }
  const messageContent = message['content'];
  if (typeof messageContent !== 'string' || messageContent.length > MAX_RESPONSE_TEXT_CHARS) {
    return { ok: false, reasonCode: 'RESPONSE_INVALID_MESSAGE', reportedModel: safeReportedModel, usage: null };
  }
  if (hasOwnKey(message, 'reasoning_content')) {
    const reasoning = message['reasoning_content'];
    if (reasoning !== null && (typeof reasoning !== 'string' || reasoning.length > MAX_RESPONSE_TEXT_CHARS)) {
      return { ok: false, reasonCode: 'RESPONSE_INVALID_MESSAGE', reportedModel: safeReportedModel, usage: null };
    }
  }
  const logprobs = choice['logprobs'];
  if (logprobs !== null) {
    if (!isPlainObject(logprobs)) {
      return { ok: false, reasonCode: 'RESPONSE_INVALID_LOGPROBS', reportedModel: safeReportedModel, usage: null };
    }
    const logprobKeys = Object.getOwnPropertyNames(logprobs);
    if (logprobKeys.length !== 1 || logprobKeys[0] !== 'content' || logprobs['content'] !== null) {
      return { ok: false, reasonCode: 'RESPONSE_INVALID_LOGPROBS', reportedModel: safeReportedModel, usage: null };
    }
  }

  let validatedUsage: WhitelistedUsage;
  try {
    validatedUsage = validateWhitelistedUsageObject(root['usage']);
  } catch (err) {
    const code = err instanceof LedgerIntegrityError ? err.code : 'RESPONSE_INVALID_USAGE';
    return {
      ok: false,
      reasonCode: code,
      reportedModel: safeReportedModel,
      usage: null,
    };
  }

  return {
    ok: true,
    created: createdAt,
    reportedModel: ALLOWED_MODEL,
    usage: validatedUsage,
  };
}

// ---------------------------------------------------------------------------
// C7: Transport Envelope & Single-Shot Wall-Clock Guard
// ---------------------------------------------------------------------------
const KNOWN_TRANSPORT_FAILURE_CODES = new Set<string>([
  'TRANSPORT_INVALID_TIMEOUT',
  'TRANSPORT_TIMEOUT',
  'TRANSPORT_ERROR',
  'TRANSPORT_FAILED',
  'TRANSPORT_MALFORMED_RESPONSE',
  'TRANSPORT_REDIRECT_FORBIDDEN',
  'TRANSPORT_UPGRADE_FORBIDDEN',
  'TRANSPORT_TRUNCATED_STREAM',
  'TRANSPORT_HEADERS_TOO_LARGE',
  'TRANSPORT_EMPTY_BODY',
  'TRANSPORT_BODY_TOO_LARGE',
  'TRANSPORT_HTTP_429',
  'TRANSPORT_HTTP_4XX',
  'TRANSPORT_HTTP_5XX',
  'TRANSPORT_HTTP_OTHER',
  'TRANSPORT_ABORTED',
  'TRANSPORT_NETWORK_ERROR',
  'TRANSPORT_RESPONSE_ERROR',
  'TRANSPORT_INVALID_ENDPOINT',
  'TRANSPORT_UNCONFIGURED',
  'TRANSPORT_UNSUPPORTED_CONTENT_ENCODING',
  'TRANSPORT_UNSUPPORTED_TRANSFER_ENCODING',
]);

// Injected transports are untrusted: only the fixed, closed vocabulary is persisted or printed.
export function normalizeTransportFailureCode(value: unknown): string {
  return typeof value === 'string' && KNOWN_TRANSPORT_FAILURE_CODES.has(value)
    ? value
    : 'TRANSPORT_FAILED';
}

type SingleHeaderToken =
  | { readonly kind: 'absent' }
  | { readonly kind: 'token'; readonly token: string }
  | { readonly kind: 'invalid' };

function readSingleHeaderToken(raw: unknown): SingleHeaderToken {
  if (raw === undefined) return { kind: 'absent' };
  if (typeof raw === 'string') {
    const token = raw.trim();
    if (token === '' || token.includes(',') || /\s/.test(token)) return { kind: 'invalid' };
    return { kind: 'token', token };
  }
  if (Array.isArray(raw)) {
    // Node surfaces repeated headers as arrays; a duplicate is not a single
    // transparent token and must be refused, not silently reduced to [0].
    return raw.length === 1 ? readSingleHeaderToken(raw[0]) : { kind: 'invalid' };
  }
  return { kind: 'invalid' };
}

export type TransparentEncodingVerdict =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly reasonCode:
        | 'TRANSPORT_UNSUPPORTED_CONTENT_ENCODING'
        | 'TRANSPORT_UNSUPPORTED_TRANSFER_ENCODING';
    };

/**
 * Closed-list policy shared by the guard layer and the shipped HTTPS callback
 * so the two boundaries cannot drift. Only transparent representations pass:
 * absent headers, Content-Encoding `identity`, or Transfer-Encoding
 * `identity`/`chunked`. Each value is one HTTP token, case-insensitive;
 * duplicates, comma lists, malformed types and every other value are refused
 * with an accurate CONTENT vs TRANSFER classification before body bytes are
 * trusted or parsed. This does not assert anything about real provider framing.
 */
export function checkTransparentResponseEncoding(
  rawContentEncoding: unknown,
  rawTransferEncoding: unknown,
): TransparentEncodingVerdict {
  const content = readSingleHeaderToken(rawContentEncoding);
  if (content.kind === 'invalid') {
    return { ok: false, reasonCode: 'TRANSPORT_UNSUPPORTED_CONTENT_ENCODING' };
  }
  const transfer = readSingleHeaderToken(rawTransferEncoding);
  if (transfer.kind === 'invalid') {
    return { ok: false, reasonCode: 'TRANSPORT_UNSUPPORTED_TRANSFER_ENCODING' };
  }
  const contentToken = content.kind === 'absent' ? 'identity' : content.token.toLowerCase();
  if (contentToken !== 'identity') {
    return { ok: false, reasonCode: 'TRANSPORT_UNSUPPORTED_CONTENT_ENCODING' };
  }
  const transferToken = transfer.kind === 'absent' ? 'identity' : transfer.token.toLowerCase();
  if (transferToken !== 'identity' && transferToken !== 'chunked') {
    return { ok: false, reasonCode: 'TRANSPORT_UNSUPPORTED_TRANSFER_ENCODING' };
  }
  return { ok: true };
}

function isBoundedStatusCode(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 999;
}

export async function executeTransportWithGuards(
  transport: CalibrationTransport,
  apiKey: string,
  timeoutMs: number = MAX_REQUEST_DURATION_MS,
): Promise<TransportOutcome> {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > MAX_REQUEST_DURATION_MS) {
    return { ok: false, reasonCode: 'TRANSPORT_INVALID_TIMEOUT' };
  }

  const controller = new AbortController();
  let settled = false;

  return await new Promise<TransportOutcome>((resolvePromise) => {
    const finish = (outcome: TransportOutcome): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolvePromise(outcome);
    };

    const timer = setTimeout(() => {
      controller.abort();
      finish({ ok: false, reasonCode: 'TRANSPORT_TIMEOUT' });
    }, timeoutMs);

    const request: CalibrationTransportRequest = {
      url: ENDPOINT_URL,
      method: 'POST',
      headers: {
        'content-type': 'application/json; charset=utf-8',
        authorization: `Bearer ${apiKey}`,
        accept: 'application/json',
        'accept-encoding': 'identity',
      },
      bodyBytes: FIXED_REQUEST_BODY_BYTES,
      timeoutMs,
      maxHeaderBytes: MAX_RESPONSE_HEADER_BYTES,
      maxBodyBytes: MAX_RESPONSE_BODY_BYTES,
      signal: controller.signal,
    };

    Promise.resolve()
      .then(() => transport(request))
      .then(
        (res) => {
          if (settled) return;
          try {
            if (typeof res !== 'object' || res === null || Array.isArray(res)) {
              finish({ ok: false, reasonCode: 'TRANSPORT_MALFORMED_RESPONSE' });
              return;
            }
            // Read each getter once inside the try block: a throwing getter or a malformed
            // envelope is a stable local failure, never an unhandled rejection.
            const envelope = res as unknown as Record<string, unknown>;
            const rawOk = envelope['ok'];
            const rawStatusCode = envelope['statusCode'];
            const rawHeaderBytesLength = envelope['headerBytesLength'];
            const rawContentEncoding = envelope['contentEncoding'];
            const rawTransferEncoding = envelope['transferEncoding'];
            const rawBodyBytes = envelope['bodyBytes'];
            const rawReasonCode = envelope['reasonCode'];
            const rawRedirected = envelope['redirected'];
            const rawUpgraded = envelope['upgraded'];
            const rawTruncated = envelope['truncated'];
            if (typeof rawOk !== 'boolean') {
              finish({ ok: false, reasonCode: 'TRANSPORT_MALFORMED_RESPONSE' });
              return;
            }
            const malformed = (): void => {
              finish({ ok: false, reasonCode: 'TRANSPORT_MALFORMED_RESPONSE' });
            };
            if (!rawOk) {
              if (rawStatusCode !== undefined && !isBoundedStatusCode(rawStatusCode)) {
                malformed();
                return;
              }
              if (rawHeaderBytesLength !== undefined && !isNonNegSafeInt(rawHeaderBytesLength)) {
                malformed();
                return;
              }
              if (rawBodyBytes !== undefined && !(rawBodyBytes instanceof Uint8Array)) {
                malformed();
                return;
              }
              finish({
                ok: false,
                reasonCode: normalizeTransportFailureCode(rawReasonCode),
                ...(rawStatusCode !== undefined ? { statusCode: rawStatusCode } : {}),
                ...(rawHeaderBytesLength !== undefined ? { headerBytesLength: rawHeaderBytesLength } : {}),
                ...(rawBodyBytes !== undefined ? { bodyBytes: rawBodyBytes } : {}),
              });
              return;
            }
            if (
              !isBoundedStatusCode(rawStatusCode) ||
              !isNonNegSafeInt(rawHeaderBytesLength) ||
              !(rawBodyBytes instanceof Uint8Array)
            ) {
              malformed();
              return;
            }
            if (
              (rawContentEncoding !== undefined && typeof rawContentEncoding !== 'string') ||
              (rawTransferEncoding !== undefined && typeof rawTransferEncoding !== 'string')
            ) {
              malformed();
              return;
            }
            // P1-07: the response representation must be consistent with the
            // declared identity negotiation. A contradictory/encoded envelope
            // is frozen before any usage is parsed. The closed vocabulary is
            // shared with the shipped HTTPS callback (no boundary drift).
            const encodingVerdict = checkTransparentResponseEncoding(
              rawContentEncoding,
              rawTransferEncoding,
            );
            if (!encodingVerdict.ok) {
              finish({
                ok: false,
                reasonCode: encodingVerdict.reasonCode,
                statusCode: rawStatusCode,
              });
              return;
            }
            if (
              (rawRedirected !== undefined && typeof rawRedirected !== 'boolean') ||
              (rawUpgraded !== undefined && typeof rawUpgraded !== 'boolean') ||
              (rawTruncated !== undefined && typeof rawTruncated !== 'boolean')
            ) {
              malformed();
              return;
            }
            if (rawRedirected === true || (rawStatusCode >= 300 && rawStatusCode < 400)) {
              finish({ ok: false, reasonCode: 'TRANSPORT_REDIRECT_FORBIDDEN', statusCode: rawStatusCode });
              return;
            }
            if (rawUpgraded === true || (rawStatusCode >= 100 && rawStatusCode < 200)) {
              finish({ ok: false, reasonCode: 'TRANSPORT_UPGRADE_FORBIDDEN', statusCode: rawStatusCode });
              return;
            }
            if (rawTruncated === true) {
              finish({ ok: false, reasonCode: 'TRANSPORT_TRUNCATED_STREAM', bodyBytes: rawBodyBytes });
              return;
            }
            if (rawHeaderBytesLength > MAX_RESPONSE_HEADER_BYTES) {
              finish({ ok: false, reasonCode: 'TRANSPORT_HEADERS_TOO_LARGE' });
              return;
            }
            if (rawStatusCode !== 200) {
              const codeClass =
                rawStatusCode === 429
                  ? 'HTTP_429'
                  : rawStatusCode >= 400 && rawStatusCode < 500
                    ? 'HTTP_4XX'
                    : rawStatusCode >= 500
                      ? 'HTTP_5XX'
                      : 'HTTP_OTHER';
              finish({
                ok: false,
                reasonCode: `TRANSPORT_${codeClass}`,
                statusCode: rawStatusCode,
                bodyBytes: rawBodyBytes,
              });
              return;
            }
            if (rawBodyBytes.length === 0) {
              finish({ ok: false, reasonCode: 'TRANSPORT_EMPTY_BODY' });
              return;
            }
            if (rawBodyBytes.length > MAX_RESPONSE_BODY_BYTES) {
              finish({ ok: false, reasonCode: 'TRANSPORT_BODY_TOO_LARGE' });
              return;
            }
            // Return a fresh, closed envelope rather than the transport-controlled object.
            finish({
              ok: true,
              statusCode: rawStatusCode,
              headerBytesLength: rawHeaderBytesLength,
              bodyBytes: rawBodyBytes,
            });
          } catch {
            finish({ ok: false, reasonCode: 'TRANSPORT_MALFORMED_RESPONSE' });
          }
        },
        () => {
          finish({ ok: false, reasonCode: 'TRANSPORT_ERROR' });
        },
      )
      .catch(() => {
        finish({ ok: false, reasonCode: 'TRANSPORT_MALFORMED_RESPONSE' });
      });
  });
}

// ---------------------------------------------------------------------------
// Status & Dry-Run Payload Builders (Zero Secrets / Zero Raw Bodies)
// ---------------------------------------------------------------------------
function formatUtcFromMs(ms: number): string {
  return `${new Date(ms).toISOString().slice(0, 19)}Z`;
}

export function buildStatusPayload(snapshot: VerifiedLedgerSnapshot): Readonly<Record<string, unknown>> {
  return {
    ok: true,
    campaignId: snapshot.policy.campaignId,
    phase: snapshot.policy.phase,
    provider: snapshot.policy.provider,
    channel: snapshot.policy.channel,
    model: snapshot.policy.model,
    endpoint: snapshot.policy.endpoint,
    unit: `${UNIT_NAME} (${UNIT_DETAIL})`,
    budgetLimitU: BUDGET_LIMIT_STR,
    worstCaseReserveU: WORST_CASE_RESERVE_U.toString(),
    settledU: snapshot.settledU.toString(),
    heldU: snapshot.heldU.toString(),
    overReservedU: snapshot.overReservedU === null ? null : snapshot.overReservedU.toString(),
    exceedsCampaignLimit: snapshot.exceedsCampaignLimit,
    spendableBalanceAvailable: snapshot.spendableBalanceAvailable,
    remainingBudgetU: snapshot.remainingBudgetU === null ? null : snapshot.remainingBudgetU.toString(),
    consumedRequests: snapshot.consumedRequests,
    maxRequests: MAX_REQUESTS,
    canSend: snapshot.canSend,
    lockPresent: snapshot.lockPresent,
    terminalState: snapshot.terminalState as TerminalLedgerState,
    reasonCode: snapshot.reasonCode,
    priceVersion: PRICE_VERSION,
    snapshotSha256: SNAPSHOT_SHA256,
    requestSha256: snapshot.requestSha256,
    responseSha256: snapshot.responseSha256,
    responsePrefixSha256: snapshot.responsePrefixSha256,
    responseByteCount: snapshot.responseByteCount,
    responseComplete: snapshot.responseComplete,
    requestId: snapshot.requestId,
    attemptId: snapshot.attemptId,
    observedStartUtc: snapshot.observedStartUtc,
    observedEndUtc: snapshot.observedEndUtc,
    pqBoundViolation: snapshot.pqBoundViolation,
    reportedModel: snapshot.reportedModel,
    reportedModelProvenAsServed: false,
    reportedModelNote:
      'Self-reported response model does not prove actual served model; reservation is not settled spend.',
    tierEvidenceTrustNote: TIER_EVIDENCE_TRUST_NOTE,
    tier: snapshot.tier,
    usage: snapshot.usage,
  };
}

function buildDryRunPayload(mode: 'default' | 'dry-run'): Readonly<Record<string, unknown>> {
  return {
    ok: true,
    mode,
    sent: false,
    campaignId: CAMPAIGN_ID,
    phase: CAMPAIGN_PHASE,
    provider: PROVIDER,
    channel: CHANNEL,
    model: ALLOWED_MODEL,
    endpoint: ENDPOINT_URL,
    maxTokens: MAX_TOKENS,
    maxRequests: MAX_REQUESTS,
    retry: RETRY_COUNT,
    unit: `${UNIT_NAME} (${UNIT_DETAIL})`,
    budgetLimitU: BUDGET_LIMIT_STR,
    worstCaseReserveU: WORST_CASE_RESERVE_U.toString(),
    priceVersion: PRICE_VERSION,
    snapshotSha256: SNAPSHOT_SHA256,
    requestSha256: FIXED_REQUEST_SHA256,
    keyChecked: false,
    ledgerMutated: false,
  };
}

// ---------------------------------------------------------------------------
// Single-Shot Command Orchestrator
// ---------------------------------------------------------------------------
export async function runCalibrationCommand(
  options: CalibrationCommandOptions,
): Promise<CalibrationCommandOutput> {
  const parsed = parseCalibrationCliArgs(options.argv);
  if (!parsed.ok || parsed.mode === undefined) {
    return {
      exitCode: 2,
      ok: false,
      mode: 'invalid',
      payload: {
        ok: false,
        campaignId: CAMPAIGN_ID,
        errorCode: parsed.errorCode ?? 'CLI_INVALID_ARGS',
        sent: false,
      },
    };
  }

  const mode = parsed.mode;
  if (mode === 'default' || mode === 'dry-run') {
    return {
      exitCode: 0,
      ok: true,
      mode,
      payload: buildDryRunPayload(mode),
    };
  }

  const io = options.io ?? DEFAULT_LEDGER_IO;

  if (mode === 'status') {
    try {
      // P2-01: take a stable snapshot. A lock that appears between two reads,
      // or any changed terminal/balance fact, is explicit contention (nonzero)
      // and never an unstable canSend:true.
      const first = loadAndVerifyLedger(options.privateRoot, io);
      const second = loadAndVerifyLedger(options.privateRoot, io);
      const unstable =
        first.lockPresent ||
        second.lockPresent ||
        first.terminalState !== second.terminalState ||
        first.canSend !== second.canSend ||
        first.consumedRequests !== second.consumedRequests ||
        first.settledU !== second.settledU ||
        first.heldU !== second.heldU ||
        first.lastRecordSha256 !== second.lastRecordSha256;
      if (unstable) {
        return {
          exitCode: 1,
          ok: false,
          mode: 'status',
          payload: {
            ok: false,
            contention: true,
            campaignId: CAMPAIGN_ID,
            canSend: false,
            lockPresent: true,
            terminalState: second.terminalState,
            heldU: second.heldU.toString(),
            settledU: second.settledU.toString(),
            consumedRequests: second.consumedRequests,
            requestSha256: second.requestSha256,
            spendableBalanceAvailable: false,
            remainingBudgetU: null,
            errorCode: 'LEDGER_CONTENTION_UNSTABLE',
          },
        };
      }
      return {
        exitCode: 0,
        ok: true,
        mode: 'status',
        payload: buildStatusPayload(second),
      };
    } catch (err) {
      const code = err instanceof LedgerIntegrityError ? err.code : 'LEDGER_CORRUPT_OR_UNTRUSTED';
      return {
        exitCode: 1,
        ok: false,
        mode: 'status',
        payload: {
          ok: false,
          corrupt: true,
          campaignId: CAMPAIGN_ID,
          unit: `${UNIT_NAME} (${UNIT_DETAIL})`,
          budgetLimitU: BUDGET_LIMIT_STR,
          spendableBalanceAvailable: false,
          remainingBudgetU: null,
          canSend: false,
          terminalState: 'CORRUPT',
          errorCode: code,
        },
      };
    }
  }

  // mode === 'live'
  const keyCheck = validateCalibrationApiKey(options.env);
  if (!keyCheck.ok) {
    return {
      exitCode: 2,
      ok: false,
      mode: 'live',
      payload: {
        ok: false,
        campaignId: CAMPAIGN_ID,
        errorCode: keyCheck.errorCode,
        sent: false,
      },
    };
  }

  if (typeof options.transport !== 'function') {
    return {
      exitCode: 2,
      ok: false,
      mode: 'live',
      payload: {
        ok: false,
        campaignId: CAMPAIGN_ID,
        errorCode: 'TRANSPORT_UNCONFIGURED',
        sent: false,
      },
    };
  }

  const nowFn = options.nowMs ?? (() => Date.now());
  const requestId = options.requestId ?? `req-${randomUUID()}`;
  const attemptId = options.attemptId ?? `att-${randomUUID()}`;

  let lockHandle: ReturnType<typeof acquireExclusiveLedgerLock>;
  try {
    lockHandle = acquireExclusiveLedgerLock(options.privateRoot, io);
  } catch (err) {
    const code = err instanceof LedgerIntegrityError ? err.code : 'LOCK_FAILED';
    return {
      exitCode: 1,
      ok: false,
      mode: 'live',
      payload: {
        ok: false,
        campaignId: CAMPAIGN_ID,
        errorCode: code,
        sent: false,
      },
    };
  }

  try {
    let snapshot: VerifiedLedgerSnapshot;
    try {
      snapshot = loadAndVerifyLedger(options.privateRoot, io);
    } catch (err) {
      const code = err instanceof LedgerIntegrityError ? err.code : 'LEDGER_CORRUPT_OR_UNTRUSTED';
      return {
        exitCode: 1,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          errorCode: code,
          sent: false,
        },
      };
    }

    if (snapshot.terminalState !== 'NONE' || snapshot.consumedRequests !== 0 || snapshot.slotConsumed !== null) {
      return {
        exitCode: 1,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          errorCode: snapshot.reasonCode || 'QUOTA_EXHAUSTED_OR_HELD',
          terminalState: snapshot.terminalState,
          sent: false,
        },
      };
    }

    const currentMs = nowFn();
    const boundaryCheck = validateBoundaryProof(snapshot.boundaryProof, currentMs);
    if (!boundaryCheck.ok) {
      return {
        exitCode: 1,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          errorCode: boundaryCheck.reasonCode,
          sent: false,
        },
      };
    }

    // P1-01: before consuming the slot, prove the declaration's uncertainty
    // interval covers the observed attempt and the full bounded request window.
    // An internally-classified but stale/uncovering declaration is rejected
    // with ZERO send and ZERO reservation.
    if (options.tierEvidence !== undefined) {
      const tierPre = evaluateTierEvidenceForAttempt(options.tierEvidence, currentMs, currentMs);
      if (!tierPre.ok) {
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: {
            ok: false,
            campaignId: CAMPAIGN_ID,
            errorCode: tierPre.reasonCode,
            sent: false,
          },
        };
      }
    }

    const budgetCheck = evaluateBudgetAvailability({
      limitU: BUDGET_LIMIT_U,
      settledU: snapshot.settledU,
      heldItemsU: snapshot.heldU > 0n ? [snapshot.heldU] : [],
      newReserveU: boundaryCheck.reserveU,
    });
    if (!budgetCheck.authorized) {
      return {
        exitCode: 1,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          errorCode: budgetCheck.reasonCode,
          sent: false,
        },
      };
    }

    // Commit durable consumption marker + HELD record BEFORE touching transport
    try {
      const heldRes = commitReservationHeld(
        snapshot,
        requestId,
        attemptId,
        formatUtcFromMs(currentMs),
        io,
      );
      snapshot = heldRes.snapshot;
    } catch (err) {
      const code = err instanceof LedgerIntegrityError ? err.code : 'HELD_COMMIT_FAILED';
      return {
        exitCode: 1,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          errorCode: code,
          sent: false,
        },
      };
    }

    // Single-shot transport guard
    let transportCalled = false;
    const singleShotTransport: CalibrationTransport = async (req) => {
      if (transportCalled) {
        throw new LedgerIntegrityError('SINGLE_SHOT_VIOLATION');
      }
      transportCalled = true;
      return await options.transport!(req);
    };

    // P1-05: revalidate the boundary and tier coverage immediately before the
    // transport handoff. HELD is already durable; on any late failure we keep
    // the hold frozen and never send or refund.
    const sendStartMs = nowFn();
    if (options.tierEvidence !== undefined) {
      const preSend = evaluateTierEvidenceForAttempt(options.tierEvidence, sendStartMs, sendStartMs);
      if (!preSend.ok) {
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: {
            ok: false,
            campaignId: CAMPAIGN_ID,
            errorCode: `PRE_TRANSPORT_${preSend.reasonCode}`,
            terminalState: 'HELD',
            heldU: WORST_CASE_RESERVE_U.toString(),
            sent: false,
          },
        };
      }
    }
    const finalBoundaryCheck = validateBoundaryProof(snapshot.boundaryProof, sendStartMs);
    if (!finalBoundaryCheck.ok) {
      return {
        exitCode: 1,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          errorCode: `PRE_TRANSPORT_${finalBoundaryCheck.reasonCode}`,
          terminalState: 'HELD',
          heldU: WORST_CASE_RESERVE_U.toString(),
          sent: false,
        },
      };
    }

    const transportResult = await executeTransportWithGuards(
      singleShotTransport,
      keyCheck.apiKey,
      options.requestTimeoutMs ?? MAX_REQUEST_DURATION_MS,
    );

    const completionMs = nowFn();
    const terminalTimeUtc = formatUtcFromMs(completionMs);

    if (!transportResult.ok) {
      const partialSha =
        transportResult.bodyBytes !== undefined && transportResult.bodyBytes.length > 0
          ? sha256Hex(transportResult.bodyBytes)
          : null;
      try {
        const afterUnknown = commitTerminalUnknownHeld(
          options.privateRoot,
          {
            requestId,
            attemptId,
            responseSha256: null,
            responsePrefixSha256: partialSha,
            responseByteCount: transportResult.bodyBytes?.length ?? 0,
            responseComplete: false,
            reasonCode: transportResult.reasonCode,
            reportedModel: null,
            createdAtUtc: terminalTimeUtc,
          },
          io,
        );
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: buildStatusPayload(afterUnknown),
        };
      } catch (err) {
        const code = err instanceof LedgerIntegrityError ? err.code : 'TERMINAL_UNKNOWN_COMMIT_FAILED';
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: {
            ok: false,
            campaignId: CAMPAIGN_ID,
            terminalState: 'HELD',
            heldU: WORST_CASE_RESERVE_U.toString(),
            errorCode: `${normalizeTransportFailureCode(transportResult.reasonCode)}__${code}`,
            sent: true,
          },
        };
      }
    }

    const responseSha256 = sha256Hex(transportResult.bodyBytes);
    const parsedResp = parseAndValidateApiResponse(transportResult.bodyBytes);
    if (!parsedResp.ok) {
      try {
        const afterUnknown = commitTerminalUnknownHeld(
          options.privateRoot,
          {
            requestId,
            attemptId,
            responseSha256,
            responsePrefixSha256: null,
            responseByteCount: transportResult.bodyBytes.length,
            responseComplete: true,
            reasonCode: parsedResp.reasonCode,
            reportedModel: parsedResp.reportedModel,
            usage: parsedResp.usage,
            createdAtUtc: terminalTimeUtc,
          },
          io,
        );
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: buildStatusPayload(afterUnknown),
        };
      } catch (err) {
        const code = err instanceof LedgerIntegrityError ? err.code : 'TERMINAL_UNKNOWN_COMMIT_FAILED';
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: {
            ok: false,
            campaignId: CAMPAIGN_ID,
            terminalState: 'HELD',
            heldU: WORST_CASE_RESERVE_U.toString(),
            errorCode: `${parsedResp.reasonCode}__${code}`,
            sent: true,
          },
        };
      }
    }

    const tierEval = evaluateSettlementTierProof(options.tierEvidence);
    if (!tierEval.ok) {
      try {
        const afterUnknown = commitTerminalUnknownHeld(
          options.privateRoot,
          {
            requestId,
            attemptId,
            responseSha256,
            responsePrefixSha256: null,
            responseByteCount: transportResult.bodyBytes.length,
            responseComplete: true,
            reasonCode: tierEval.reasonCode,
            reportedModel: parsedResp.reportedModel,
            usage: parsedResp.usage,
            createdAtUtc: terminalTimeUtc,
          },
          io,
        );
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: buildStatusPayload(afterUnknown),
        };
      } catch (err) {
        const code = err instanceof LedgerIntegrityError ? err.code : 'TERMINAL_UNKNOWN_COMMIT_FAILED';
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: {
            ok: false,
            campaignId: CAMPAIGN_ID,
            terminalState: 'HELD',
            heldU: WORST_CASE_RESERVE_U.toString(),
            errorCode: `${tierEval.reasonCode}__${code}`,
            sent: true,
          },
        };
      }
    }

    // P1-01/P1-05/P1-08: re-evaluate the OBSERVED send/completion interval and
    // the response's self-reported creation time before settling. Any lost
    // coverage or irreconcilable timestamp keeps the entire reserve UNKNOWN.
    const post = options.tierEvidence !== undefined
      ? evaluateTierEvidenceForAttempt(options.tierEvidence, sendStartMs, completionMs)
      : { ok: true as const, tier: tierEval.tier };
    const attribution = evaluateResponseCreatedAttribution(
      parsedResp.created,
      Math.floor(sendStartMs / 1000),
      Math.floor(completionMs / 1000),
    );
    if (!post.ok || !attribution.ok) {
      let reasonCode: string;
      if (!post.ok) reasonCode = post.reasonCode;
      else if (!attribution.ok) reasonCode = attribution.reasonCode;
      else reasonCode = 'UNEXPECTED_ATTRIBUTION_FAILURE';
      try {
        const afterUnknown = commitTerminalUnknownHeld(
          options.privateRoot,
          {
            requestId,
            attemptId,
            responseSha256,
            responsePrefixSha256: null,
            responseByteCount: transportResult.bodyBytes.length,
            responseComplete: true,
            reasonCode,
            reportedModel: parsedResp.reportedModel,
            usage: parsedResp.usage,
            createdAtUtc: terminalTimeUtc,
          },
          io,
        );
        return { exitCode: 1, ok: false, mode: 'live', payload: buildStatusPayload(afterUnknown) };
      } catch (err) {
        const code = err instanceof LedgerIntegrityError ? err.code : 'TERMINAL_UNKNOWN_COMMIT_FAILED';
        return {
          exitCode: 1,
          ok: false,
          mode: 'live',
          payload: {
            ok: false,
            campaignId: CAMPAIGN_ID,
            terminalState: 'HELD',
            heldU: WORST_CASE_RESERVE_U.toString(),
            errorCode: `${reasonCode}__${code}`,
            sent: true,
          },
        };
      }
    }

    try {
      const settledSnapshot = commitTerminalSettled(
        options.privateRoot,
        {
          requestId,
          attemptId,
          responseSha256,
          responseByteCount: transportResult.bodyBytes.length,
          tier: tierEval.tier,
          usage: parsedResp.usage,
          reportedModel: parsedResp.reportedModel,
          createdAtUtc: terminalTimeUtc,
        },
        io,
      );
      const isOverReserved = settledSnapshot.terminalState === 'OVER_RESERVED';
      return {
        exitCode: isOverReserved ? 1 : 0,
        ok: !isOverReserved,
        mode: 'live',
        payload: buildStatusPayload(settledSnapshot),
      };
    } catch (err) {
      const code = err instanceof LedgerIntegrityError ? err.code : 'TERMINAL_SETTLE_COMMIT_FAILED';
      return {
        exitCode: 1,
        ok: false,
        mode: 'live',
        payload: {
          ok: false,
          campaignId: CAMPAIGN_ID,
          terminalState: 'HELD',
          heldU: WORST_CASE_RESERVE_U.toString(),
          errorCode: code,
          sent: true,
        },
      };
    }
  } finally {
    lockHandle.release();
  }
}
