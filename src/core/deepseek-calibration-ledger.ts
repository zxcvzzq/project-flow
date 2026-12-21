/**
 * PF-CALIBRATION-GATE-01: Persistent ledger, filesystem trust validation,
 * cross-process exclusive locking, and atomic durable event sequencing.
 *
 * Uses Node 24 built-in modules only. No network access, no env secret reads,
 * no init/reset/backfill entrypoints, and zero leakage of sensitive payloads.
 */

import { createHash, randomBytes } from 'node:crypto';
import {
  closeSync,
  constants,
  fstatSync,
  fsyncSync,
  linkSync,
  lstatSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

export const SCHEMA_VERSION = 1 as const;
export const CAMPAIGN_ID = 'PF-CALIBRATION-GATE-01' as const;
export const CAMPAIGN_PHASE = 'phase3' as const;
export const PROVIDER = 'deepseek' as const;
export const CHANNEL = 'official-text' as const;
export const ALLOWED_MODEL = 'deepseek-flash' as const;
export const BUDGET_LIMIT_U = 500_000_000n;
export const BUDGET_LIMIT_STR = '500000000' as const;
export const UNIT_NAME = 'u' as const;
export const UNIT_DETAIL = '10^-8 CNY' as const;
export const MAX_TOKENS = 16 as const;
export const MAX_REQUESTS = 1 as const;
export const RETRY_COUNT = 0 as const;
export const ENDPOINT_URL = 'https://api.deepseek.com/chat/completions' as const;
export const PRICE_VERSION = 'DS-TEXT-20261221' as const;
export const SNAPSHOT_SHA256 =
  'c6d16c2e547d00dd07afa29ec566e606829c0b89e0667f587529324d36bb9b7b' as const;
export const WORST_CASE_P = 3000n;
export const WORST_CASE_Q = 16n;
export const WORST_CASE_RESERVE_U = 612_800n;
export const WORST_CASE_RESERVE_STR = '612800' as const;
export const GENESIS_PREV_HASH = '0'.repeat(64);
export const MAX_DECIMAL_DIGITS = 32;
export const MAX_JSON_BYTES = 256 * 1024;
export const MAX_JSON_DEPTH = 64;

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CANONICAL_UNSIGNED_INT_RE = /^(?:0|[1-9][0-9]*)$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const SAFE_ID_RE = /^[A-Za-z0-9._:-]{1,96}$/;
const SAFE_REASON_RE = /^[A-Z0-9_]{1,64}$/;
const SAFE_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

export class LedgerIntegrityError extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.name = 'LedgerIntegrityError';
    this.code = code;
  }
}

export const FROZEN_FLASH_PRICES_U = Object.freeze({
  peak: Object.freeze({ H: 4n, M: 200n, O: 800n }),
  offpeak: Object.freeze({ H: 2n, M: 100n, O: 400n }),
});

export const FIXED_REQUEST_BODY_OBJECT = Object.freeze({
  model: ALLOWED_MODEL,
  messages: Object.freeze([
    Object.freeze({
      role: 'user',
      content: 'PF-CALIBRATION-GATE-01 probe: reply OK.',
    }),
  ]),
  max_tokens: MAX_TOKENS,
  temperature: 0,
  stream: false,
});

export const FIXED_REQUEST_BODY_JSON = JSON.stringify(FIXED_REQUEST_BODY_OBJECT);
export const FIXED_REQUEST_BODY_BYTES = Buffer.from(FIXED_REQUEST_BODY_JSON, 'utf8');
export const FIXED_REQUEST_SHA256 = createHash('sha256')
  .update(FIXED_REQUEST_BODY_BYTES)
  .digest('hex');

export const FIXED_BOUNDARY_PROOF_VALID_FROM_UTC = '2026-12-21T00:00:00Z' as const;
export const FIXED_BOUNDARY_PROOF_VALID_UNTIL_UTC = '2026-12-28T00:00:00Z' as const;

// Operator-preset declarative boundary contract snapshot (NOT cryptographic or server-attested proof).
export const FIXED_BOUNDARY_PROOF = Object.freeze({
  schemaVersion: SCHEMA_VERSION,
  priceVersion: PRICE_VERSION,
  snapshotSha256: SNAPSHOT_SHA256,
  provider: PROVIDER,
  channel: CHANNEL,
  model: ALLOWED_MODEL,
  singleTextContractOnly: true,
  noOtherFeesProven: true,
  extras: 'none',
  tailFeesCovered: true,
  tailFeeMaxU: '0',
  wrapperProven: true,
  hiddenContextProvenAbsent: true,
  modelMappingProven: true,
  outputConstraintProven: true,
  inputBoundTokens: 3000,
  outputBoundTokens: 16,
  hiddenRetriesAbsent: true,
  maxRetries: RETRY_COUNT,
  maxRequests: MAX_REQUESTS,
  priceCeilingVerified: true,
  peakPricesU: Object.freeze({ H: '4', M: '200', O: '800' }),
  offpeakPricesU: Object.freeze({ H: '2', M: '100', O: '400' }),
  validFromUtc: FIXED_BOUNDARY_PROOF_VALID_FROM_UTC,
  validUntilUtc: FIXED_BOUNDARY_PROOF_VALID_UNTIL_UTC,
  authorizerKind: 'independent-contract-proof',
});

export const FIXED_BOUNDARY_EVIDENCE_SHA256 = sha256Hex(
  Buffer.from(encodeCanonicalJson(FIXED_BOUNDARY_PROOF), 'utf8'),
);

export type PriceTier = 'peak' | 'offpeak';
export type TerminalLedgerState = 'NONE' | 'HELD' | 'SETTLED' | 'OVER_RESERVED' | 'UNKNOWN_HELD';

export interface WhitelistedUsage {
  readonly prompt_tokens: number;
  readonly completion_tokens: number;
  readonly total_tokens: number;
  readonly prompt_cache_hit_tokens: number;
  readonly prompt_cache_miss_tokens: number;
  readonly completion_tokens_details: {
    readonly reasoning_tokens: number;
  };
}

export interface PolicyRecord {
  readonly schemaVersion: 1;
  readonly campaignId: typeof CAMPAIGN_ID;
  readonly phase: typeof CAMPAIGN_PHASE;
  readonly provider: typeof PROVIDER;
  readonly channel: typeof CHANNEL;
  readonly model: typeof ALLOWED_MODEL;
  readonly budgetLimitU: typeof BUDGET_LIMIT_STR;
  readonly unit: typeof UNIT_NAME;
  readonly maxTokens: typeof MAX_TOKENS;
  readonly maxRequests: typeof MAX_REQUESTS;
  readonly retry: typeof RETRY_COUNT;
  readonly endpoint: typeof ENDPOINT_URL;
  readonly requestSha256: string;
  readonly priceVersion: typeof PRICE_VERSION;
  readonly snapshotSha256: typeof SNAPSHOT_SHA256;
  readonly boundaryEvidenceSha256: string;
  readonly ownerUid: number;
}

export interface BoundaryProofRecord {
  readonly schemaVersion: number;
  readonly priceVersion: string;
  readonly snapshotSha256: string;
  readonly provider: string;
  readonly channel: string;
  readonly model: string;
  readonly singleTextContractOnly: boolean;
  readonly noOtherFeesProven: boolean;
  readonly extras: string;
  readonly tailFeesCovered: boolean;
  readonly tailFeeMaxU: string;
  readonly wrapperProven: boolean;
  readonly hiddenContextProvenAbsent: boolean;
  readonly modelMappingProven: boolean;
  readonly outputConstraintProven: boolean;
  readonly inputBoundTokens: number;
  readonly outputBoundTokens: number;
  readonly hiddenRetriesAbsent: boolean;
  readonly maxRetries: number;
  readonly maxRequests: number;
  readonly priceCeilingVerified: boolean;
  readonly peakPricesU: { readonly H: string; readonly M: string; readonly O: string };
  readonly offpeakPricesU: { readonly H: string; readonly M: string; readonly O: string };
  readonly validFromUtc: string;
  readonly validUntilUtc: string;
  readonly authorizerKind: string;
}

export interface SlotConsumedRecord {
  readonly schemaVersion: 1;
  readonly campaignId: typeof CAMPAIGN_ID;
  readonly requestId: string;
  readonly attemptId: string;
  readonly requestSha256: string;
  readonly reservedU: typeof WORST_CASE_RESERVE_STR;
  readonly unit: typeof UNIT_NAME;
  readonly createdAtUtc: string;
}

export interface GenesisEventRecord {
  readonly schemaVersion: 1;
  readonly seq: 1;
  readonly recordType: 'GENESIS';
  readonly campaignId: typeof CAMPAIGN_ID;
  readonly prevRecordSha256: string;
  readonly policySha256: string;
  readonly budgetLimitU: typeof BUDGET_LIMIT_STR;
  readonly maxRequests: typeof MAX_REQUESTS;
  readonly unit: typeof UNIT_NAME;
  readonly createdAtUtc: string;
}

export interface HeldEventRecord {
  readonly schemaVersion: 1;
  readonly seq: 2;
  readonly recordType: 'HELD';
  readonly campaignId: typeof CAMPAIGN_ID;
  readonly prevRecordSha256: string;
  readonly requestId: string;
  readonly attemptId: string;
  readonly requestSha256: string;
  readonly priceVersion: typeof PRICE_VERSION;
  readonly snapshotSha256: typeof SNAPSHOT_SHA256;
  readonly boundaryEvidenceSha256: string;
  readonly reservedU: typeof WORST_CASE_RESERVE_STR;
  readonly unit: typeof UNIT_NAME;
  readonly createdAtUtc: string;
}

export interface SettledEventRecord {
  readonly schemaVersion: 1;
  readonly seq: 3;
  readonly recordType: 'SETTLED';
  readonly campaignId: typeof CAMPAIGN_ID;
  readonly prevRecordSha256: string;
  readonly requestId: string;
  readonly attemptId: string;
  readonly requestSha256: string;
  readonly responseSha256: string;
  readonly priceVersion: typeof PRICE_VERSION;
  readonly snapshotSha256: typeof SNAPSHOT_SHA256;
  readonly tier: PriceTier;
  readonly unit: typeof UNIT_NAME;
  readonly reservedU: typeof WORST_CASE_RESERVE_STR;
  readonly settledU: string;
  readonly releasedDiffU: string;
  readonly reportedModel: typeof ALLOWED_MODEL;
  readonly reportedModelProvenAsServed: false;
  readonly usage: WhitelistedUsage;
  readonly createdAtUtc: string;
}

export interface OverReservedEventRecord {
  readonly schemaVersion: 1;
  readonly seq: 3;
  readonly recordType: 'OVER_RESERVED';
  readonly campaignId: typeof CAMPAIGN_ID;
  readonly prevRecordSha256: string;
  readonly requestId: string;
  readonly attemptId: string;
  readonly requestSha256: string;
  readonly responseSha256: string;
  readonly priceVersion: typeof PRICE_VERSION;
  readonly snapshotSha256: typeof SNAPSHOT_SHA256;
  readonly tier: PriceTier;
  readonly unit: typeof UNIT_NAME;
  readonly reservedU: typeof WORST_CASE_RESERVE_STR;
  readonly confirmedU: string;
  readonly overageU: string;
  readonly exceedsCampaignLimit: boolean;
  readonly permanentStop: true;
  readonly reportedModel: typeof ALLOWED_MODEL;
  readonly reportedModelProvenAsServed: false;
  readonly usage: WhitelistedUsage;
  readonly createdAtUtc: string;
}

export interface UnknownHeldEventRecord {
  readonly schemaVersion: 1;
  readonly seq: 3;
  readonly recordType: 'UNKNOWN_HELD';
  readonly campaignId: typeof CAMPAIGN_ID;
  readonly prevRecordSha256: string;
  readonly requestId: string;
  readonly attemptId: string;
  readonly requestSha256: string;
  readonly responseSha256: string | null;
  readonly priceVersion: typeof PRICE_VERSION;
  readonly snapshotSha256: typeof SNAPSHOT_SHA256;
  readonly unit: typeof UNIT_NAME;
  readonly heldU: typeof WORST_CASE_RESERVE_STR;
  readonly reasonCode: string;
  readonly permanentStop: true;
  readonly reportedModel: typeof ALLOWED_MODEL | '<unrecognized>' | null;
  readonly reportedModelProvenAsServed: false;
  readonly usage: WhitelistedUsage | null;
  readonly createdAtUtc: string;
}

export type CalibrationEventRecord =
  | GenesisEventRecord
  | HeldEventRecord
  | SettledEventRecord
  | OverReservedEventRecord
  | UnknownHeldEventRecord;

export interface LedgerIoAdapter {
  openSync: typeof openSync;
  writeSync: typeof writeSync;
  fsyncSync: typeof fsyncSync;
  closeSync: typeof closeSync;
  renameSync: typeof renameSync;
  linkSync: typeof linkSync;
  unlinkSync: typeof unlinkSync;
  lstatSync: typeof lstatSync;
  fstatSync: typeof fstatSync;
  readFileSync: typeof readFileSync;
  readdirSync: typeof readdirSync;
  getUid: () => number;
  getEuid: () => number;
}

export const DEFAULT_LEDGER_IO: LedgerIoAdapter = {
  openSync,
  writeSync,
  fsyncSync,
  closeSync,
  renameSync,
  linkSync,
  unlinkSync,
  lstatSync,
  fstatSync,
  readFileSync,
  readdirSync,
  getUid: () => (typeof process.getuid === 'function' ? process.getuid() : 0),
  getEuid: () => (typeof process.geteuid === 'function' ? process.geteuid() : 0),
};

export interface VerifiedLedgerSnapshot {
  readonly ok: true;
  readonly privateRoot: string;
  readonly policy: PolicyRecord;
  readonly policySha256: string;
  readonly boundaryProof: BoundaryProofRecord;
  readonly boundaryProofSha256: string;
  readonly events: readonly CalibrationEventRecord[];
  readonly lastRecordSha256: string;
  readonly slotConsumed: SlotConsumedRecord | null;
  readonly lockPresent: boolean;
  readonly settledU: bigint;
  readonly heldU: bigint;
  readonly overReservedU: bigint | null;
  readonly consumedRequests: number;
  readonly terminalState: TerminalLedgerState;
  readonly canSend: boolean;
  readonly spendableBalanceAvailable: boolean;
  readonly remainingBudgetU: bigint | null;
  readonly reasonCode: string;
  readonly requestSha256: string;
  readonly responseSha256: string | null;
  readonly reportedModel: typeof ALLOWED_MODEL | '<unrecognized>' | null;
  readonly usage: WhitelistedUsage | null;
  readonly tier: PriceTier | null;
  readonly exceedsCampaignLimit: boolean;
}

export interface ExclusiveLockHandle {
  readonly lockPath: string;
  readonly token: string;
  release: () => void;
}

export function sha256Hex(data: Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex');
}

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

function checkCanonicalString(s: string): void {
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) throw new LedgerIntegrityError('JSON_LONE_SURROGATE');
      i += 1;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      throw new LedgerIntegrityError('JSON_LONE_SURROGATE');
    }
  }
}

export function encodeCanonicalJson(value: unknown, depth = 0, seen = new Set<object>()): string {
  if (depth > MAX_JSON_DEPTH) throw new LedgerIntegrityError('JSON_DEPTH_LIMIT');
  if (value === null) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0 || Object.is(value, -0)) {
      throw new LedgerIntegrityError('JSON_UNSAFE_NUMBER');
    }
    return String(value);
  }
  if (typeof value === 'string') {
    checkCanonicalString(value);
    return JSON.stringify(value);
  }
  if (typeof value === 'object') {
    const obj = value as object;
    if (seen.has(obj)) throw new LedgerIntegrityError('JSON_CIRCULAR');
    seen.add(obj);
    try {
      if (Array.isArray(obj)) {
        return `[${obj.map((item) => encodeCanonicalJson(item, depth + 1, seen)).join(',')}]`;
      }
      if (!isPlainObject(obj)) throw new LedgerIntegrityError('JSON_NON_PLAIN_OBJECT');
      const keys = Object.getOwnPropertyNames(obj).sort();
      const parts: string[] = [];
      for (const k of keys) {
        if (DANGEROUS_KEYS.has(k)) throw new LedgerIntegrityError('JSON_POLLUTION_KEY');
        checkCanonicalString(k);
        parts.push(`${JSON.stringify(k)}:${encodeCanonicalJson(obj[k], depth + 1, seen)}`);
      }
      return `{${parts.join(',')}}`;
    } finally {
      seen.delete(obj);
    }
  }
  throw new LedgerIntegrityError('JSON_UNSUPPORTED_TYPE');
}

export interface StrictJsonScanResult {
  readonly ok: boolean;
  readonly value: unknown;
  readonly errorCode: string | null;
  readonly duplicatePaths: readonly string[];
  readonly nonCanonicalNumberPaths: readonly string[];
}

class StrictJsonScanner {
  private readonly text: string;
  private idx = 0;
  readonly duplicatePaths: string[] = [];
  readonly nonCanonicalNumberPaths: string[] = [];

  constructor(text: string) {
    this.text = text;
  }

  private skipWs(): void {
    while (this.idx < this.text.length) {
      const ch = this.text.charCodeAt(this.idx);
      if (ch === 0x20 || ch === 0x09 || ch === 0x0a || ch === 0x0d) this.idx += 1;
      else break;
    }
  }

  private fail(code: string): never {
    throw new LedgerIntegrityError(code);
  }

  parseRoot(): unknown {
    const val = this.parseValue('', 0);
    this.skipWs();
    if (this.idx !== this.text.length) this.fail('JSON_TRAILING_TOKENS');
    return val;
  }

  private parseValue(path: string, depth: number): unknown {
    if (depth > MAX_JSON_DEPTH) this.fail('JSON_DEPTH_LIMIT');
    this.skipWs();
    if (this.idx >= this.text.length) this.fail('JSON_UNEXPECTED_EOF');
    const ch = this.text[this.idx];
    if (ch === '{') return this.parseObject(path, depth);
    if (ch === '[') return this.parseArray(path, depth);
    if (ch === '"') return this.parseString();
    if (ch === 't') return this.parseLiteral('true', true);
    if (ch === 'f') return this.parseLiteral('false', false);
    if (ch === 'n') return this.parseLiteral('null', null);
    return this.parseNumber(path);
  }

  private parseLiteral(word: string, value: unknown): unknown {
    if (this.text.slice(this.idx, this.idx + word.length) !== word) {
      this.fail('JSON_INVALID_LITERAL');
    }
    this.idx += word.length;
    return value;
  }

  private parseString(): string {
    const start = this.idx;
    this.idx += 1;
    while (this.idx < this.text.length) {
      const c = this.text[this.idx]!;
      if (c === '"') {
        this.idx += 1;
        try {
          const parsed = JSON.parse(this.text.slice(start, this.idx)) as string;
          checkCanonicalString(parsed);
          return parsed;
        } catch (err) {
          if (err instanceof LedgerIntegrityError) throw err;
          this.fail('JSON_INVALID_STRING');
        }
      }
      if (c === '\\') {
        this.idx += 2;
        continue;
      }
      if (c.charCodeAt(0) < 0x20) this.fail('JSON_CONTROL_IN_STRING');
      this.idx += 1;
    }
    this.fail('JSON_UNTERMINATED_STRING');
  }

  private parseNumber(path: string): number {
    const m = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/.exec(
      this.text.slice(this.idx),
    );
    if (m === null) this.fail('JSON_INVALID_NUMBER');
    const lexeme = m[0];
    this.idx += lexeme.length;
    if (!CANONICAL_UNSIGNED_INT_RE.test(lexeme)) {
      this.nonCanonicalNumberPaths.push(path);
    }
    const num = Number(lexeme);
    if (!Number.isFinite(num)) {
      this.fail('JSON_NON_FINITE_NUMBER');
    }
    if (lexeme === '-0' || Object.is(num, -0)) {
      this.nonCanonicalNumberPaths.push(path);
    }
    return num;
  }

  private parseObject(path: string, depth: number): Record<string, unknown> {
    this.idx += 1;
    this.skipWs();
    const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
    const seen = new Set<string>();
    if (this.text[this.idx] === '}') {
      this.idx += 1;
      return out;
    }
    for (;;) {
      this.skipWs();
      if (this.text[this.idx] !== '"') this.fail('JSON_EXPECTED_KEY');
      const key = this.parseString();
      if (DANGEROUS_KEYS.has(key)) this.fail('JSON_POLLUTION_KEY');
      const childPath = `${path}/${key}`;
      if (seen.has(key)) this.duplicatePaths.push(childPath);
      seen.add(key);
      this.skipWs();
      if (this.text[this.idx] !== ':') this.fail('JSON_EXPECTED_COLON');
      this.idx += 1;
      const val = this.parseValue(childPath, depth + 1);
      Object.defineProperty(out, key, {
        value: val,
        enumerable: true,
        writable: true,
        configurable: true,
      });
      this.skipWs();
      const next = this.text[this.idx];
      if (next === ',') {
        this.idx += 1;
        continue;
      }
      if (next === '}') {
        this.idx += 1;
        return out;
      }
      this.fail('JSON_EXPECTED_OBJECT_END');
    }
  }

  private parseArray(path: string, depth: number): unknown[] {
    this.idx += 1;
    this.skipWs();
    const out: unknown[] = [];
    if (this.text[this.idx] === ']') {
      this.idx += 1;
      return out;
    }
    for (;;) {
      out.push(this.parseValue(`${path}/${out.length}`, depth + 1));
      this.skipWs();
      const next = this.text[this.idx];
      if (next === ',') {
        this.idx += 1;
        continue;
      }
      if (next === ']') {
        this.idx += 1;
        return out;
      }
      this.fail('JSON_EXPECTED_ARRAY_END');
    }
  }
}

export function scanStrictJsonBytes(
  rawBytes: Uint8Array,
  options: { requireAllNumbersCanonicalInt?: boolean; maxBytes?: number } = {},
): StrictJsonScanResult {
  const maxBytes = options.maxBytes ?? MAX_JSON_BYTES;
  if (rawBytes.length === 0) {
    return { ok: false, value: undefined, errorCode: 'JSON_EMPTY', duplicatePaths: [], nonCanonicalNumberPaths: [] };
  }
  if (rawBytes.length > maxBytes) {
    return { ok: false, value: undefined, errorCode: 'JSON_TOO_LARGE', duplicatePaths: [], nonCanonicalNumberPaths: [] };
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(rawBytes);
  } catch {
    return { ok: false, value: undefined, errorCode: 'JSON_INVALID_UTF8', duplicatePaths: [], nonCanonicalNumberPaths: [] };
  }
  const scanner = new StrictJsonScanner(text);
  try {
    const value = scanner.parseRoot();
    if (scanner.duplicatePaths.length > 0) {
      return {
        ok: false,
        value: undefined,
        errorCode: 'JSON_DUPLICATE_KEY',
        duplicatePaths: scanner.duplicatePaths,
        nonCanonicalNumberPaths: scanner.nonCanonicalNumberPaths,
      };
    }
    if (options.requireAllNumbersCanonicalInt && scanner.nonCanonicalNumberPaths.length > 0) {
      return {
        ok: false,
        value: undefined,
        errorCode: 'JSON_NON_CANONICAL_NUMBER',
        duplicatePaths: [],
        nonCanonicalNumberPaths: scanner.nonCanonicalNumberPaths,
      };
    }
    return {
      ok: true,
      value,
      errorCode: null,
      duplicatePaths: [],
      nonCanonicalNumberPaths: scanner.nonCanonicalNumberPaths,
    };
  } catch (err) {
    const code = err instanceof LedgerIntegrityError ? err.code : 'JSON_PARSE_ERROR';
    return {
      ok: false,
      value: undefined,
      errorCode: code,
      duplicatePaths: scanner.duplicatePaths,
      nonCanonicalNumberPaths: scanner.nonCanonicalNumberPaths,
    };
  }
}

/** Strict lexical unsigned decimal string parser -> BigInt. */
export function parseCanonicalUnsignedDecimalString(
  raw: unknown,
  maxDigits = MAX_DECIMAL_DIGITS,
): bigint | null {
  if (typeof raw !== 'string') return null;
  if (raw.length === 0 || raw.length > maxDigits) return null;
  if (!CANONICAL_UNSIGNED_INT_RE.test(raw)) return null;
  return BigInt(raw);
}

/** Strict lexical parser for pure BigInt arithmetic inputs (accepts canonical decimal strings or safe non-negative integers). */
export function parseLexicalUnsignedInt(raw: unknown, maxDigits = MAX_DECIMAL_DIGITS): bigint | null {
  if (typeof raw === 'bigint') {
    if (raw < 0n || raw.toString().length > maxDigits) return null;
    return raw;
  }
  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw) || raw < 0 || Object.is(raw, -0)) return null;
    const s = String(raw);
    if (s.length > maxDigits) return null;
    return BigInt(s);
  }
  if (typeof raw === 'string') {
    return parseCanonicalUnsignedDecimalString(raw, maxDigits);
  }
  return null;
}

export function isNonNegSafeInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && !Object.is(v, -0);
}

// ---------------------------------------------------------------------------
// Filesystem Trust & Atomic Persistence Primitives
// ---------------------------------------------------------------------------
function assertValidRootPathString(privateRoot: string): void {
  if (typeof privateRoot !== 'string' || privateRoot.length === 0 || privateRoot.includes('\0')) {
    throw new LedgerIntegrityError('FS_INVALID_ROOT_PATH');
  }
  if (!isAbsolute(privateRoot) || resolve(privateRoot) !== privateRoot) {
    throw new LedgerIntegrityError('FS_NON_CANONICAL_ROOT_PATH');
  }
  if (privateRoot === '/') {
    throw new LedgerIntegrityError('FS_INVALID_ROOT_PATH');
  }
}

function getAncestorChain(targetDir: string): string[] {
  const chain: string[] = [];
  let cur = dirname(targetDir);
  for (;;) {
    chain.push(cur);
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  chain.reverse(); // '/' first down to immediate parent
  return chain;
}

function verifyTrustedAncestorDir(dirPath: string, currentEuid: number, io: LedgerIoAdapter): void {
  let st: Stats;
  try {
    st = io.lstatSync(dirPath);
  } catch {
    throw new LedgerIntegrityError('FS_ANCESTOR_MISSING');
  }
  if (st.isSymbolicLink()) throw new LedgerIntegrityError('FS_SYMLINK_FORBIDDEN');
  if (!st.isDirectory()) throw new LedgerIntegrityError('FS_ANCESTOR_NOT_DIR');
  if (st.uid !== currentEuid && st.uid !== 0) {
    throw new LedgerIntegrityError('FS_UNTRUSTED_ANCESTOR_OWNER');
  }
  const hasGroupOrWorldWrite = (st.mode & 0o022) !== 0;
  if (hasGroupOrWorldWrite) {
    // Allow only standard root-owned sticky system temp directories (e.g. /private/tmp 01777 uid 0).
    const isRootSticky = st.uid === 0 && (st.mode & 0o1000) !== 0;
    if (!isRootSticky) {
      throw new LedgerIntegrityError('FS_WRITABLE_ANCESTOR_FORBIDDEN');
    }
  }
}

function verifyPrivateDir(dirPath: string, currentEuid: number, io: LedgerIoAdapter): Stats {
  let st: Stats;
  try {
    st = io.lstatSync(dirPath);
  } catch {
    throw new LedgerIntegrityError('FS_PRIVATE_DIR_MISSING');
  }
  if (st.isSymbolicLink()) throw new LedgerIntegrityError('FS_SYMLINK_FORBIDDEN');
  if (!st.isDirectory()) throw new LedgerIntegrityError('FS_PRIVATE_NOT_DIR');
  if (st.uid !== currentEuid) throw new LedgerIntegrityError('FS_OWNER_MISMATCH');
  if ((st.mode & 0o7777) !== 0o700) throw new LedgerIntegrityError('FS_BAD_DIR_MODE');

  // Verify open directory handle matches lstat (no TOCTOU swap)
  let fd: number | null = null;
  try {
    fd = io.openSync(dirPath, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    const fst = io.fstatSync(fd);
    if (
      !fst.isDirectory() ||
      fst.uid !== currentEuid ||
      (fst.mode & 0o7777) !== 0o700 ||
      fst.dev !== st.dev ||
      fst.ino !== st.ino
    ) {
      throw new LedgerIntegrityError('FS_TOCTOU_DIR_MISMATCH');
    }
  } catch (err) {
    if (err instanceof LedgerIntegrityError) throw err;
    throw new LedgerIntegrityError('FS_DIR_OPEN_FAILED');
  } finally {
    if (fd !== null) {
      try {
        io.closeSync(fd);
      } catch {
        // ignore close error on read handle
      }
    }
  }
  return st;
}

export function readTrustedPrivateFileBytes(
  filePath: string,
  currentEuid: number,
  io: LedgerIoAdapter,
  maxBytes: number = MAX_JSON_BYTES,
): Buffer {
  let lst: Stats;
  try {
    lst = io.lstatSync(filePath);
  } catch {
    throw new LedgerIntegrityError('FS_FILE_MISSING');
  }
  if (lst.isSymbolicLink()) throw new LedgerIntegrityError('FS_SYMLINK_FORBIDDEN');
  if (!lst.isFile()) throw new LedgerIntegrityError('FS_NOT_REGULAR_FILE');
  if (lst.uid !== currentEuid) throw new LedgerIntegrityError('FS_OWNER_MISMATCH');
  if ((lst.mode & 0o7777) !== 0o600) throw new LedgerIntegrityError('FS_BAD_FILE_MODE');
  if (lst.nlink !== 1) throw new LedgerIntegrityError('FS_UNEXPECTED_HARDLINK');

  let fd: number | null = null;
  try {
    fd = io.openSync(filePath, constants.O_RDONLY | constants.O_NOFOLLOW);
    const fst = io.fstatSync(fd);
    if (
      !fst.isFile() ||
      fst.uid !== currentEuid ||
      (fst.mode & 0o7777) !== 0o600 ||
      fst.nlink !== 1 ||
      fst.dev !== lst.dev ||
      fst.ino !== lst.ino
    ) {
      throw new LedgerIntegrityError('FS_TOCTOU_FILE_MISMATCH');
    }
    if (fst.size > maxBytes) throw new LedgerIntegrityError('FS_FILE_TOO_LARGE');
    const bytes = io.readFileSync(fd);
    // Bound the bytes actually returned, not only the stat size (the file can
    // grow after fstat; a trusted reader must never hand back oversized data).
    if (bytes.length > maxBytes) throw new LedgerIntegrityError('FS_FILE_TOO_LARGE');
    return bytes;
  } catch (err) {
    if (err instanceof LedgerIntegrityError) throw err;
    throw new LedgerIntegrityError('FS_FILE_READ_FAILED');
  } finally {
    if (fd !== null) {
      try {
        io.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

function fsyncDirectory(dirPath: string, currentEuid: number, io: LedgerIoAdapter): void {
  let fd: number | null = null;
  try {
    fd = io.openSync(dirPath, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
    const fst = io.fstatSync(fd);
    if (!fst.isDirectory() || fst.uid !== currentEuid || (fst.mode & 0o7777) !== 0o700) {
      throw new LedgerIntegrityError('FS_DIR_TRUST_LOST');
    }
    io.fsyncSync(fd);
  } catch (err) {
    if (err instanceof LedgerIntegrityError) throw err;
    throw new LedgerIntegrityError('FS_DIR_FSYNC_FAILED');
  } finally {
    if (fd !== null) {
      try {
        io.closeSync(fd);
      } catch {
        // ignore
      }
    }
  }
}

function writeAllBytesToFd(fd: number, buf: Buffer, io: LedgerIoAdapter): void {
  let offset = 0;
  while (offset < buf.length) {
    const written = io.writeSync(fd, buf, offset, buf.length - offset);
    if (!Number.isInteger(written) || written <= 0) {
      throw new LedgerIntegrityError('FS_SHORT_WRITE');
    }
    offset += written;
  }
}

function atomicWriteImmutableSeqFile(
  eventsDir: string,
  fileName: string,
  payloadBytes: Buffer,
  currentEuid: number,
  io: LedgerIoAdapter,
): void {
  const targetPath = join(eventsDir, fileName);
  try {
    io.lstatSync(targetPath);
    throw new LedgerIntegrityError('EVENT_FILE_ALREADY_EXISTS');
  } catch (err) {
    if (err instanceof LedgerIntegrityError) throw err;
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new LedgerIntegrityError('FS_TARGET_STAT_FAILED');
    }
  }

  const tmpName = `.tmp-${fileName}-${process.pid}-${randomBytes(6).toString('hex')}`;
  const tmpPath = join(eventsDir, tmpName);
  const expectedSha = sha256Hex(payloadBytes);

  let fd: number | null = null;
  let renamed = false;
  try {
    fd = io.openSync(tmpPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
    writeAllBytesToFd(fd, payloadBytes, io);
    io.fsyncSync(fd);
    io.closeSync(fd);
    fd = null;

    io.renameSync(tmpPath, targetPath);
    renamed = true;

    fsyncDirectory(eventsDir, currentEuid, io);

    // Reopen and read back to verify exact bytes, digest, and FS metadata
    const readBack = readTrustedPrivateFileBytes(targetPath, currentEuid, io);
    if (readBack.length !== payloadBytes.length || sha256Hex(readBack) !== expectedSha) {
      throw new LedgerIntegrityError('FS_READBACK_DIGEST_MISMATCH');
    }
  } catch (err) {
    if (fd !== null) {
      try {
        io.closeSync(fd);
      } catch {
        // ignore
      }
    }
    if (!renamed) {
      try {
        io.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
    }
    if (err instanceof LedgerIntegrityError) throw err;
    throw new LedgerIntegrityError('FS_ATOMIC_WRITE_FAILED');
  }
}

function createExclusiveConsumptionMarker(
  privateRoot: string,
  payloadBytes: Buffer,
  currentEuid: number,
  io: LedgerIoAdapter,
): void {
  const markerPath = join(privateRoot, 'slot.consumed');
  try {
    io.lstatSync(markerPath);
    throw new LedgerIntegrityError('CONSUMPTION_MARKER_ALREADY_EXISTS');
  } catch (err) {
    if (err instanceof LedgerIntegrityError) throw err;
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new LedgerIntegrityError('FS_MARKER_STAT_FAILED');
    }
  }

  const tmpPath = join(
    privateRoot,
    `.tmp-slot-${process.pid}-${randomBytes(6).toString('hex')}`,
  );
  const expectedSha = sha256Hex(payloadBytes);
  let fd: number | null = null;
  let linked = false;

  try {
    fd = io.openSync(tmpPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
    writeAllBytesToFd(fd, payloadBytes, io);
    io.fsyncSync(fd);
    io.closeSync(fd);
    fd = null;

    // Atomic non-overwriting publish
    io.linkSync(tmpPath, markerPath);
    linked = true;
    io.unlinkSync(tmpPath);
    fsyncDirectory(privateRoot, currentEuid, io);

    const readBack = readTrustedPrivateFileBytes(markerPath, currentEuid, io);
    if (readBack.length !== payloadBytes.length || sha256Hex(readBack) !== expectedSha) {
      throw new LedgerIntegrityError('FS_MARKER_READBACK_MISMATCH');
    }
  } catch (err) {
    if (fd !== null) {
      try {
        io.closeSync(fd);
      } catch {
        // ignore
      }
    }
    if (!linked) {
      try {
        io.unlinkSync(tmpPath);
      } catch {
        // ignore
      }
    }
    if (err instanceof LedgerIntegrityError) throw err;
    throw new LedgerIntegrityError('FS_MARKER_COMMIT_FAILED');
  }
}

export function verifyIdentityAndRootTrust(
  privateRoot: string,
  io: LedgerIoAdapter = DEFAULT_LEDGER_IO,
): number {
  const uid = io.getUid();
  const euid = io.getEuid();
  if (uid !== euid) {
    throw new LedgerIntegrityError('IDENTITY_UID_EUID_DRIFT');
  }
  assertValidRootPathString(privateRoot);
  for (const ancestor of getAncestorChain(privateRoot)) {
    verifyTrustedAncestorDir(ancestor, euid, io);
  }
  verifyPrivateDir(privateRoot, euid, io);
  verifyPrivateDir(join(privateRoot, 'events'), euid, io);
  return euid;
}

// ---------------------------------------------------------------------------
// Cross-Process Exclusive Locking (Never deletes/takes over existing lock!)
// ---------------------------------------------------------------------------
export function acquireExclusiveLedgerLock(
  privateRoot: string,
  io: LedgerIoAdapter = DEFAULT_LEDGER_IO,
): ExclusiveLockHandle {
  const euid = verifyIdentityAndRootTrust(privateRoot, io);
  const lockPath = join(privateRoot, 'exclusive.lock');
  const token = randomBytes(16).toString('hex');
  const payload = Buffer.from(
    `${encodeCanonicalJson({ schemaVersion: SCHEMA_VERSION, pid: process.pid, uid: euid, token })}\n`,
    'utf8',
  );

  let fd: number | null = null;
  try {
    fd = io.openSync(
      lockPath,
      constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW,
      0o600,
    );
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new LedgerIntegrityError('LOCK_OCCUPIED');
    }
    throw new LedgerIntegrityError('LOCK_CREATE_FAILED');
  }

  let lockStat: Stats;
  try {
    writeAllBytesToFd(fd, payload, io);
    io.fsyncSync(fd);
    lockStat = io.fstatSync(fd);
    io.closeSync(fd);
    fd = null;
    fsyncDirectory(privateRoot, euid, io);
  } catch (err) {
    if (fd !== null) {
      try {
        io.closeSync(fd);
      } catch {
        // ignore
      }
    }
    throw err instanceof LedgerIntegrityError ? err : new LedgerIntegrityError('LOCK_WRITE_FAILED');
  }

  let released = false;
  return {
    lockPath,
    token,
    release: () => {
      if (released) return;
      released = true;
      try {
        const currentStat = io.lstatSync(lockPath);
        if (
          currentStat.isFile() &&
          !currentStat.isSymbolicLink() &&
          currentStat.uid === euid &&
          currentStat.dev === lockStat.dev &&
          currentStat.ino === lockStat.ino &&
          currentStat.nlink === 1
        ) {
          const bytes = io.readFileSync(lockPath);
          const scan = scanStrictJsonBytes(bytes, { requireAllNumbersCanonicalInt: true });
          if (scan.ok && isPlainObject(scan.value) && scan.value['token'] === token) {
            io.unlinkSync(lockPath);
          }
        }
      } catch {
        // Never mask primary error or blindly remove foreign lock
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Schema & Semantic Validators for Persisted Records
// ---------------------------------------------------------------------------
const POLICY_KEYS = new Set([
  'schemaVersion',
  'campaignId',
  'phase',
  'provider',
  'channel',
  'model',
  'budgetLimitU',
  'unit',
  'maxTokens',
  'maxRequests',
  'retry',
  'endpoint',
  'requestSha256',
  'priceVersion',
  'snapshotSha256',
  'boundaryEvidenceSha256',
  'ownerUid',
]);

const SLOT_CONSUMED_KEYS = new Set([
  'schemaVersion',
  'campaignId',
  'requestId',
  'attemptId',
  'requestSha256',
  'reservedU',
  'unit',
  'createdAtUtc',
]);

const GENESIS_KEYS = new Set([
  'schemaVersion',
  'seq',
  'recordType',
  'campaignId',
  'prevRecordSha256',
  'policySha256',
  'budgetLimitU',
  'maxRequests',
  'unit',
  'createdAtUtc',
]);

const HELD_KEYS = new Set([
  'schemaVersion',
  'seq',
  'recordType',
  'campaignId',
  'prevRecordSha256',
  'requestId',
  'attemptId',
  'requestSha256',
  'priceVersion',
  'snapshotSha256',
  'boundaryEvidenceSha256',
  'reservedU',
  'unit',
  'createdAtUtc',
]);

const SETTLED_KEYS = new Set([
  'schemaVersion',
  'seq',
  'recordType',
  'campaignId',
  'prevRecordSha256',
  'requestId',
  'attemptId',
  'requestSha256',
  'responseSha256',
  'priceVersion',
  'snapshotSha256',
  'tier',
  'unit',
  'reservedU',
  'settledU',
  'releasedDiffU',
  'reportedModel',
  'reportedModelProvenAsServed',
  'usage',
  'createdAtUtc',
]);

const OVER_RESERVED_KEYS = new Set([
  'schemaVersion',
  'seq',
  'recordType',
  'campaignId',
  'prevRecordSha256',
  'requestId',
  'attemptId',
  'requestSha256',
  'responseSha256',
  'priceVersion',
  'snapshotSha256',
  'tier',
  'unit',
  'reservedU',
  'confirmedU',
  'overageU',
  'exceedsCampaignLimit',
  'permanentStop',
  'reportedModel',
  'reportedModelProvenAsServed',
  'usage',
  'createdAtUtc',
]);

const UNKNOWN_HELD_KEYS = new Set([
  'schemaVersion',
  'seq',
  'recordType',
  'campaignId',
  'prevRecordSha256',
  'requestId',
  'attemptId',
  'requestSha256',
  'responseSha256',
  'priceVersion',
  'snapshotSha256',
  'unit',
  'heldU',
  'reasonCode',
  'permanentStop',
  'reportedModel',
  'reportedModelProvenAsServed',
  'usage',
  'createdAtUtc',
]);

const USAGE_KEYS = new Set([
  'prompt_tokens',
  'completion_tokens',
  'total_tokens',
  'prompt_cache_hit_tokens',
  'prompt_cache_miss_tokens',
  'completion_tokens_details',
]);

const COMPLETION_DETAILS_KEYS = new Set(['reasoning_tokens']);

export function validateWhitelistedUsageObject(raw: unknown): WhitelistedUsage {
  if (!isPlainObject(raw) || !checkClosedKeys(raw, USAGE_KEYS)) {
    throw new LedgerIntegrityError('LEDGER_INVALID_USAGE_SCHEMA');
  }
  const prompt = raw['prompt_tokens'];
  const completion = raw['completion_tokens'];
  const total = raw['total_tokens'];
  const H = raw['prompt_cache_hit_tokens'];
  const M = raw['prompt_cache_miss_tokens'];
  const details = raw['completion_tokens_details'];

  if (
    !isNonNegSafeInt(prompt) ||
    !isNonNegSafeInt(completion) ||
    !isNonNegSafeInt(total) ||
    !isNonNegSafeInt(H) ||
    !isNonNegSafeInt(M)
  ) {
    throw new LedgerIntegrityError('LEDGER_INVALID_USAGE_VALUE');
  }
  if (!isPlainObject(details) || !checkClosedKeys(details, COMPLETION_DETAILS_KEYS)) {
    throw new LedgerIntegrityError('LEDGER_INVALID_USAGE_DETAILS');
  }
  const reasoning = details['reasoning_tokens'];
  if (!isNonNegSafeInt(reasoning)) {
    throw new LedgerIntegrityError('LEDGER_INVALID_USAGE_VALUE');
  }
  if (BigInt(H) + BigInt(M) !== BigInt(prompt)) {
    throw new LedgerIntegrityError('LEDGER_USAGE_PROMPT_MISMATCH');
  }
  if (BigInt(prompt) + BigInt(completion) !== BigInt(total)) {
    throw new LedgerIntegrityError('LEDGER_USAGE_TOTAL_MISMATCH');
  }
  if (BigInt(reasoning) > BigInt(completion)) {
    throw new LedgerIntegrityError('LEDGER_USAGE_REASONING_EXCEEDS_COMPLETION');
  }

  return {
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_tokens: total,
    prompt_cache_hit_tokens: H,
    prompt_cache_miss_tokens: M,
    completion_tokens_details: { reasoning_tokens: reasoning },
  };
}

function validatePolicyRecord(raw: unknown, currentEuid: number): PolicyRecord {
  if (!isPlainObject(raw) || !checkClosedKeys(raw, POLICY_KEYS)) {
    throw new LedgerIntegrityError('POLICY_INVALID_SCHEMA');
  }
  if (raw['schemaVersion'] !== SCHEMA_VERSION) throw new LedgerIntegrityError('POLICY_VERSION_MISMATCH');
  if (raw['campaignId'] !== CAMPAIGN_ID) throw new LedgerIntegrityError('POLICY_CAMPAIGN_MISMATCH');
  if (raw['phase'] !== CAMPAIGN_PHASE) throw new LedgerIntegrityError('POLICY_PHASE_MISMATCH');
  if (raw['provider'] !== PROVIDER) throw new LedgerIntegrityError('POLICY_PROVIDER_MISMATCH');
  if (raw['channel'] !== CHANNEL) throw new LedgerIntegrityError('POLICY_CHANNEL_MISMATCH');
  if (raw['model'] !== ALLOWED_MODEL) throw new LedgerIntegrityError('POLICY_MODEL_MISMATCH');
  if (raw['budgetLimitU'] !== BUDGET_LIMIT_STR) throw new LedgerIntegrityError('POLICY_BUDGET_MISMATCH');
  if (raw['unit'] !== UNIT_NAME) throw new LedgerIntegrityError('POLICY_UNIT_MISMATCH');
  if (raw['maxTokens'] !== MAX_TOKENS) throw new LedgerIntegrityError('POLICY_MAX_TOKENS_MISMATCH');
  if (raw['maxRequests'] !== MAX_REQUESTS) throw new LedgerIntegrityError('POLICY_MAX_REQUESTS_MISMATCH');
  if (raw['retry'] !== RETRY_COUNT) throw new LedgerIntegrityError('POLICY_RETRY_MISMATCH');
  if (raw['endpoint'] !== ENDPOINT_URL) throw new LedgerIntegrityError('POLICY_ENDPOINT_MISMATCH');
  if (raw['requestSha256'] !== FIXED_REQUEST_SHA256) throw new LedgerIntegrityError('POLICY_REQUEST_DIGEST_MISMATCH');
  if (raw['priceVersion'] !== PRICE_VERSION) throw new LedgerIntegrityError('POLICY_PRICE_VERSION_MISMATCH');
  if (raw['snapshotSha256'] !== SNAPSHOT_SHA256) throw new LedgerIntegrityError('POLICY_SNAPSHOT_DIGEST_MISMATCH');
  if (raw['boundaryEvidenceSha256'] !== FIXED_BOUNDARY_EVIDENCE_SHA256) {
    throw new LedgerIntegrityError('POLICY_BOUNDARY_DIGEST_MISMATCH');
  }
  if (!isNonNegSafeInt(raw['ownerUid']) || raw['ownerUid'] !== currentEuid) {
    throw new LedgerIntegrityError('POLICY_OWNER_UID_DRIFT');
  }
  return raw as unknown as PolicyRecord;
}

function validateSlotConsumed(raw: unknown): SlotConsumedRecord {
  if (!isPlainObject(raw) || !checkClosedKeys(raw, SLOT_CONSUMED_KEYS)) {
    throw new LedgerIntegrityError('SLOT_MARKER_INVALID_SCHEMA');
  }
  if (raw['schemaVersion'] !== SCHEMA_VERSION) throw new LedgerIntegrityError('SLOT_MARKER_VERSION_MISMATCH');
  if (raw['campaignId'] !== CAMPAIGN_ID) throw new LedgerIntegrityError('SLOT_MARKER_CAMPAIGN_MISMATCH');
  if (typeof raw['requestId'] !== 'string' || !SAFE_ID_RE.test(raw['requestId'])) {
    throw new LedgerIntegrityError('SLOT_MARKER_INVALID_REQUEST_ID');
  }
  if (typeof raw['attemptId'] !== 'string' || !SAFE_ID_RE.test(raw['attemptId'])) {
    throw new LedgerIntegrityError('SLOT_MARKER_INVALID_ATTEMPT_ID');
  }
  if (raw['requestSha256'] !== FIXED_REQUEST_SHA256) {
    throw new LedgerIntegrityError('SLOT_MARKER_REQUEST_DIGEST_MISMATCH');
  }
  if (raw['reservedU'] !== WORST_CASE_RESERVE_STR) {
    throw new LedgerIntegrityError('SLOT_MARKER_RESERVE_MISMATCH');
  }
  if (raw['unit'] !== UNIT_NAME) {
    throw new LedgerIntegrityError('SLOT_MARKER_UNIT_MISMATCH');
  }
  if (typeof raw['createdAtUtc'] !== 'string' || !SAFE_UTC_RE.test(raw['createdAtUtc'])) {
    throw new LedgerIntegrityError('SLOT_MARKER_INVALID_TIMESTAMP');
  }
  return raw as unknown as SlotConsumedRecord;
}

function computeConfirmedAmountU(usage: WhitelistedUsage, tier: PriceTier): bigint {
  const prices = FROZEN_FLASH_PRICES_U[tier];
  return (
    BigInt(usage.prompt_cache_hit_tokens) * prices.H +
    BigInt(usage.prompt_cache_miss_tokens) * prices.M +
    BigInt(usage.completion_tokens) * prices.O
  );
}

// ---------------------------------------------------------------------------
// Load & Full Chain Verification
// ---------------------------------------------------------------------------
export function loadAndVerifyLedger(
  privateRoot: string,
  io: LedgerIoAdapter = DEFAULT_LEDGER_IO,
): VerifiedLedgerSnapshot {
  const euid = verifyIdentityAndRootTrust(privateRoot, io);

  // Verify strict directory inventory inside privateRoot
  const rootEntries = io.readdirSync(privateRoot);
  const allowedRootFiles = new Set([
    'policy.json',
    'boundary-proof.json',
    'tier-evidence.json',
    'events',
    'slot.consumed',
    'exclusive.lock',
  ]);
  let lockPresent = false;
  let slotConsumedPresent = false;
  for (const name of rootEntries) {
    if (!allowedRootFiles.has(name)) {
      throw new LedgerIntegrityError('FS_UNEXPECTED_ROOT_ENTRY');
    }
    if (name === 'exclusive.lock') {
      // Verify lock file is a regular 0600 file owned by euid (if present)
      readTrustedPrivateFileBytes(join(privateRoot, 'exclusive.lock'), euid, io);
      lockPresent = true;
    }
    if (name === 'slot.consumed') slotConsumedPresent = true;
  }

  // Policy
  const policyBytes = readTrustedPrivateFileBytes(join(privateRoot, 'policy.json'), euid, io);
  const policyScan = scanStrictJsonBytes(policyBytes, { requireAllNumbersCanonicalInt: true });
  if (!policyScan.ok) throw new LedgerIntegrityError(`POLICY_${policyScan.errorCode}`);
  const policy = validatePolicyRecord(policyScan.value, euid);
  const policySha256 = sha256Hex(Buffer.from(encodeCanonicalJson(policy), 'utf8'));

  // Boundary proof
  const boundaryBytes = readTrustedPrivateFileBytes(join(privateRoot, 'boundary-proof.json'), euid, io);
  const boundaryScan = scanStrictJsonBytes(boundaryBytes, { requireAllNumbersCanonicalInt: true });
  if (!boundaryScan.ok) throw new LedgerIntegrityError(`BOUNDARY_${boundaryScan.errorCode}`);
  if (!isPlainObject(boundaryScan.value)) throw new LedgerIntegrityError('BOUNDARY_INVALID_ROOT');
  const boundaryProofSha256 = sha256Hex(Buffer.from(encodeCanonicalJson(boundaryScan.value), 'utf8'));
  if (boundaryProofSha256 !== policy.boundaryEvidenceSha256) {
    throw new LedgerIntegrityError('BOUNDARY_DIGEST_MISMATCH');
  }
  const boundaryProof = boundaryScan.value as unknown as BoundaryProofRecord;

  // Slot consumption marker
  let slotConsumed: SlotConsumedRecord | null = null;
  if (slotConsumedPresent) {
    const slotBytes = readTrustedPrivateFileBytes(join(privateRoot, 'slot.consumed'), euid, io);
    const slotScan = scanStrictJsonBytes(slotBytes, { requireAllNumbersCanonicalInt: true });
    if (!slotScan.ok) throw new LedgerIntegrityError(`SLOT_MARKER_${slotScan.errorCode}`);
    slotConsumed = validateSlotConsumed(slotScan.value);
  }

  // Events directory inventory & sequence continuity
  const eventsDir = join(privateRoot, 'events');
  const eventNames = io.readdirSync(eventsDir).sort();
  if (eventNames.length === 0) {
    throw new LedgerIntegrityError('LEDGER_NO_GENESIS');
  }

  const events: CalibrationEventRecord[] = [];
  let prevRawSha = GENESIS_PREV_HASH;
  let heldEvent: HeldEventRecord | null = null;
  let terminalEvent: SettledEventRecord | OverReservedEventRecord | UnknownHeldEventRecord | null = null;
  const seenRequestIds = new Set<string>();
  const seenAttemptIds = new Set<string>();

  for (let i = 0; i < eventNames.length; i += 1) {
    const fileName = eventNames[i]!;
    const expectedName = `${String(i + 1).padStart(6, '0')}.json`;
    if (fileName !== expectedName) {
      throw new LedgerIntegrityError('LEDGER_SEQUENCE_GAP_OR_UNEXPECTED_FILE');
    }

    const rawBytes = readTrustedPrivateFileBytes(join(eventsDir, fileName), euid, io);
    const fileSha = sha256Hex(rawBytes);
    const scan = scanStrictJsonBytes(rawBytes, { requireAllNumbersCanonicalInt: true });
    if (!scan.ok) throw new LedgerIntegrityError(`EVENT_${scan.errorCode}`);
    const rec = scan.value;
    if (!isPlainObject(rec)) throw new LedgerIntegrityError('EVENT_NOT_OBJECT');
    if (rec['schemaVersion'] !== SCHEMA_VERSION) throw new LedgerIntegrityError('EVENT_VERSION_MISMATCH');
    if (rec['campaignId'] !== CAMPAIGN_ID) throw new LedgerIntegrityError('EVENT_CAMPAIGN_MISMATCH');
    if (rec['seq'] !== i + 1) throw new LedgerIntegrityError('EVENT_SEQ_MISMATCH');
    if (rec['prevRecordSha256'] !== prevRawSha) throw new LedgerIntegrityError('EVENT_CHAIN_MISMATCH');

    const rtype = rec['recordType'];
    if (i === 0) {
      if (rtype !== 'GENESIS' || !checkClosedKeys(rec, GENESIS_KEYS)) {
        throw new LedgerIntegrityError('LEDGER_INVALID_GENESIS');
      }
      if (rec['policySha256'] !== policySha256) {
        throw new LedgerIntegrityError('GENESIS_POLICY_HASH_MISMATCH');
      }
      if (rec['budgetLimitU'] !== BUDGET_LIMIT_STR || rec['maxRequests'] !== MAX_REQUESTS || rec['unit'] !== UNIT_NAME) {
        throw new LedgerIntegrityError('GENESIS_POLICY_CONFLICT');
      }
      if (typeof rec['createdAtUtc'] !== 'string' || !SAFE_UTC_RE.test(rec['createdAtUtc'])) {
        throw new LedgerIntegrityError('GENESIS_INVALID_TIMESTAMP');
      }
      events.push(rec as unknown as GenesisEventRecord);
    } else if (i === 1) {
      if (rtype !== 'HELD' || !checkClosedKeys(rec, HELD_KEYS)) {
        throw new LedgerIntegrityError('LEDGER_INVALID_HELD_TRANSITION');
      }
      if (
        typeof rec['requestId'] !== 'string' ||
        !SAFE_ID_RE.test(rec['requestId']) ||
        typeof rec['attemptId'] !== 'string' ||
        !SAFE_ID_RE.test(rec['attemptId'])
      ) {
        throw new LedgerIntegrityError('HELD_INVALID_IDS');
      }
      if (
        rec['requestSha256'] !== FIXED_REQUEST_SHA256 ||
        rec['priceVersion'] !== PRICE_VERSION ||
        rec['snapshotSha256'] !== SNAPSHOT_SHA256 ||
        rec['boundaryEvidenceSha256'] !== FIXED_BOUNDARY_EVIDENCE_SHA256 ||
        rec['reservedU'] !== WORST_CASE_RESERVE_STR ||
        rec['unit'] !== UNIT_NAME
      ) {
        throw new LedgerIntegrityError('HELD_POLICY_MISMATCH');
      }
      if (typeof rec['createdAtUtc'] !== 'string' || !SAFE_UTC_RE.test(rec['createdAtUtc'])) {
        throw new LedgerIntegrityError('HELD_INVALID_TIMESTAMP');
      }
      seenRequestIds.add(rec['requestId']);
      seenAttemptIds.add(rec['attemptId']);
      heldEvent = rec as unknown as HeldEventRecord;
      events.push(heldEvent);
    } else if (i === 2) {
      if (heldEvent === null) throw new LedgerIntegrityError('LEDGER_MISSING_HELD_BEFORE_TERMINAL');
      if (rec['requestId'] !== heldEvent.requestId || rec['attemptId'] !== heldEvent.attemptId) {
        throw new LedgerIntegrityError('TERMINAL_IDENTITY_MISMATCH');
      }
      if (
        rec['requestSha256'] !== heldEvent.requestSha256 ||
        rec['priceVersion'] !== PRICE_VERSION ||
        rec['snapshotSha256'] !== SNAPSHOT_SHA256 ||
        rec['unit'] !== UNIT_NAME
      ) {
        throw new LedgerIntegrityError('TERMINAL_POLICY_MISMATCH');
      }
      if (typeof rec['createdAtUtc'] !== 'string' || !SAFE_UTC_RE.test(rec['createdAtUtc'])) {
        throw new LedgerIntegrityError('TERMINAL_INVALID_TIMESTAMP');
      }

      if (rtype === 'SETTLED') {
        if (!checkClosedKeys(rec, SETTLED_KEYS)) throw new LedgerIntegrityError('SETTLED_INVALID_SCHEMA');
        if (typeof rec['responseSha256'] !== 'string' || !SHA256_HEX_RE.test(rec['responseSha256'])) {
          throw new LedgerIntegrityError('SETTLED_INVALID_RESPONSE_HASH');
        }
        if (rec['tier'] !== 'peak' && rec['tier'] !== 'offpeak') {
          throw new LedgerIntegrityError('SETTLED_INVALID_TIER');
        }
        if (rec['reservedU'] !== WORST_CASE_RESERVE_STR) {
          throw new LedgerIntegrityError('SETTLED_RESERVE_MISMATCH');
        }
        if (rec['reportedModel'] !== ALLOWED_MODEL || rec['reportedModelProvenAsServed'] !== false) {
          throw new LedgerIntegrityError('SETTLED_MODEL_MISMATCH');
        }
        const usage = validateWhitelistedUsageObject(rec['usage']);
        const settledU = parseCanonicalUnsignedDecimalString(rec['settledU']);
        const releasedDiffU = parseCanonicalUnsignedDecimalString(rec['releasedDiffU']);
        if (settledU === null || releasedDiffU === null) {
          throw new LedgerIntegrityError('SETTLED_INVALID_AMOUNTS');
        }
        const recomputed = computeConfirmedAmountU(usage, rec['tier']);
        if (settledU !== recomputed || settledU > WORST_CASE_RESERVE_U || settledU + releasedDiffU !== WORST_CASE_RESERVE_U) {
          throw new LedgerIntegrityError('SETTLED_RECOMPUTE_MISMATCH');
        }
        if (settledU > BUDGET_LIMIT_U) {
          throw new LedgerIntegrityError('SETTLED_EXCEEDS_BUDGET');
        }
        terminalEvent = rec as unknown as SettledEventRecord;
        events.push(terminalEvent);
      } else if (rtype === 'OVER_RESERVED') {
        if (!checkClosedKeys(rec, OVER_RESERVED_KEYS)) throw new LedgerIntegrityError('OVER_RESERVED_INVALID_SCHEMA');
        if (typeof rec['responseSha256'] !== 'string' || !SHA256_HEX_RE.test(rec['responseSha256'])) {
          throw new LedgerIntegrityError('OVER_RESERVED_INVALID_RESPONSE_HASH');
        }
        if (rec['tier'] !== 'peak' && rec['tier'] !== 'offpeak') {
          throw new LedgerIntegrityError('OVER_RESERVED_INVALID_TIER');
        }
        if (rec['reservedU'] !== WORST_CASE_RESERVE_STR || rec['permanentStop'] !== true) {
          throw new LedgerIntegrityError('OVER_RESERVED_INVALID_FLAGS');
        }
        if (rec['reportedModel'] !== ALLOWED_MODEL || rec['reportedModelProvenAsServed'] !== false) {
          throw new LedgerIntegrityError('OVER_RESERVED_MODEL_MISMATCH');
        }
        const usage = validateWhitelistedUsageObject(rec['usage']);
        const confirmedU = parseCanonicalUnsignedDecimalString(rec['confirmedU']);
        const overageU = parseCanonicalUnsignedDecimalString(rec['overageU']);
        if (confirmedU === null || overageU === null) {
          throw new LedgerIntegrityError('OVER_RESERVED_INVALID_AMOUNTS');
        }
        const recomputed = computeConfirmedAmountU(usage, rec['tier']);
        if (
          confirmedU !== recomputed ||
          confirmedU <= WORST_CASE_RESERVE_U ||
          confirmedU - WORST_CASE_RESERVE_U !== overageU ||
          rec['exceedsCampaignLimit'] !== (confirmedU > BUDGET_LIMIT_U)
        ) {
          throw new LedgerIntegrityError('OVER_RESERVED_RECOMPUTE_MISMATCH');
        }
        terminalEvent = rec as unknown as OverReservedEventRecord;
        events.push(terminalEvent);
      } else if (rtype === 'UNKNOWN_HELD') {
        if (!checkClosedKeys(rec, UNKNOWN_HELD_KEYS)) throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_SCHEMA');
        if (
          rec['responseSha256'] !== null &&
          (typeof rec['responseSha256'] !== 'string' || !SHA256_HEX_RE.test(rec['responseSha256']))
        ) {
          throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_RESPONSE_HASH');
        }
        if (rec['heldU'] !== WORST_CASE_RESERVE_STR || rec['permanentStop'] !== true) {
          throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_FLAGS');
        }
        if (typeof rec['reasonCode'] !== 'string' || !SAFE_REASON_RE.test(rec['reasonCode'])) {
          throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_REASON');
        }
        if (
          rec['reportedModel'] !== null &&
          rec['reportedModel'] !== ALLOWED_MODEL &&
          rec['reportedModel'] !== '<unrecognized>'
        ) {
          throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_MODEL');
        }
        if (rec['reportedModelProvenAsServed'] !== false) {
          throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_MODEL_FLAG');
        }
        const unknownUsage =
          rec['usage'] === null ? null : validateWhitelistedUsageObject(rec['usage']);
        terminalEvent = {
          ...(rec as unknown as UnknownHeldEventRecord),
          usage: unknownUsage,
        };
        events.push(terminalEvent);
      } else {
        throw new LedgerIntegrityError('LEDGER_INVALID_TERMINAL_TYPE');
      }
    } else {
      throw new LedgerIntegrityError('LEDGER_SEQUENCE_EXCEEDS_ONE_SHOT');
    }

    prevRawSha = fileSha;
  }

  // Cross-check slot.consumed against event history
  if (heldEvent === null && slotConsumed !== null) {
    throw new LedgerIntegrityError('CONSUMED_WITHOUT_HELD');
  }
  if (heldEvent !== null && slotConsumed === null) {
    throw new LedgerIntegrityError('CONSUMPTION_MARKER_MISSING');
  }
  if (heldEvent !== null && slotConsumed !== null) {
    if (
      slotConsumed.requestId !== heldEvent.requestId ||
      slotConsumed.attemptId !== heldEvent.attemptId ||
      slotConsumed.requestSha256 !== heldEvent.requestSha256
    ) {
      throw new LedgerIntegrityError('CONSUMPTION_MARKER_MISMATCH');
    }
  }

  if (heldEvent === null) {
    return {
      ok: true,
      privateRoot,
      policy,
      policySha256,
      boundaryProof,
      boundaryProofSha256,
      events,
      lastRecordSha256: prevRawSha,
      slotConsumed: null,
      lockPresent,
      settledU: 0n,
      heldU: 0n,
      overReservedU: null,
      consumedRequests: 0,
      terminalState: 'NONE',
      canSend: !lockPresent,
      spendableBalanceAvailable: !lockPresent,
      remainingBudgetU: lockPresent ? null : BUDGET_LIMIT_U,
      reasonCode: lockPresent ? 'LOCK_OCCUPIED' : 'READY_FOR_SINGLE_CALIBRATION',
      requestSha256: FIXED_REQUEST_SHA256,
      responseSha256: null,
      reportedModel: null,
      usage: null,
      tier: null,
      exceedsCampaignLimit: false,
    };
  }

  if (terminalEvent === null) {
    return {
      ok: true,
      privateRoot,
      policy,
      policySha256,
      boundaryProof,
      boundaryProofSha256,
      events,
      lastRecordSha256: prevRawSha,
      slotConsumed,
      lockPresent,
      settledU: 0n,
      heldU: WORST_CASE_RESERVE_U,
      overReservedU: null,
      consumedRequests: 1,
      terminalState: 'HELD',
      canSend: false,
      spendableBalanceAvailable: false,
      remainingBudgetU: null,
      reasonCode: 'HELD_UNSETTLED_MANUAL_RECONCILIATION_REQUIRED',
      requestSha256: heldEvent.requestSha256,
      responseSha256: null,
      reportedModel: null,
      usage: null,
      tier: null,
      exceedsCampaignLimit: false,
    };
  }

  if (terminalEvent.recordType === 'SETTLED') {
    const settledBig = BigInt(terminalEvent.settledU);
    return {
      ok: true,
      privateRoot,
      policy,
      policySha256,
      boundaryProof,
      boundaryProofSha256,
      events,
      lastRecordSha256: prevRawSha,
      slotConsumed,
      lockPresent,
      settledU: settledBig,
      heldU: 0n,
      overReservedU: null,
      consumedRequests: 1,
      terminalState: 'SETTLED',
      canSend: false,
      spendableBalanceAvailable: false,
      remainingBudgetU: BUDGET_LIMIT_U - settledBig,
      reasonCode: 'SETTLED_QUOTA_EXHAUSTED',
      requestSha256: terminalEvent.requestSha256,
      responseSha256: terminalEvent.responseSha256,
      reportedModel: terminalEvent.reportedModel,
      usage: terminalEvent.usage,
      tier: terminalEvent.tier,
      exceedsCampaignLimit: false,
    };
  }

  if (terminalEvent.recordType === 'OVER_RESERVED') {
    const confirmedBig = BigInt(terminalEvent.confirmedU);
    return {
      ok: true,
      privateRoot,
      policy,
      policySha256,
      boundaryProof,
      boundaryProofSha256,
      events,
      lastRecordSha256: prevRawSha,
      slotConsumed,
      lockPresent,
      settledU: 0n,
      heldU: WORST_CASE_RESERVE_U,
      overReservedU: confirmedBig,
      consumedRequests: 1,
      terminalState: 'OVER_RESERVED',
      canSend: false,
      spendableBalanceAvailable: false,
      remainingBudgetU: null,
      reasonCode: terminalEvent.exceedsCampaignLimit
        ? 'OVER_RESERVED_EXCEEDS_CAMPAIGN_LIMIT_STOP'
        : 'OVER_RESERVED_PERMANENT_STOP',
      requestSha256: terminalEvent.requestSha256,
      responseSha256: terminalEvent.responseSha256,
      reportedModel: terminalEvent.reportedModel,
      usage: terminalEvent.usage,
      tier: terminalEvent.tier,
      exceedsCampaignLimit: terminalEvent.exceedsCampaignLimit,
    };
  }

  return {
    ok: true,
    privateRoot,
    policy,
    policySha256,
    boundaryProof,
    boundaryProofSha256,
    events,
    lastRecordSha256: prevRawSha,
    slotConsumed,
    lockPresent,
    settledU: 0n,
    heldU: WORST_CASE_RESERVE_U,
    overReservedU: null,
    consumedRequests: 1,
    terminalState: 'UNKNOWN_HELD',
    canSend: false,
    spendableBalanceAvailable: false,
    remainingBudgetU: null,
    reasonCode: `UNKNOWN_HELD_${terminalEvent.reasonCode}`,
    requestSha256: terminalEvent.requestSha256,
    responseSha256: terminalEvent.responseSha256,
    reportedModel: terminalEvent.reportedModel,
    usage: terminalEvent.usage,
    tier: null,
    exceedsCampaignLimit: false,
  };
}

// ---------------------------------------------------------------------------
// State Transitions (Must only be called while holding ExclusiveLockHandle)
// ---------------------------------------------------------------------------
export function commitReservationHeld(
  snapshot: VerifiedLedgerSnapshot,
  requestId: string,
  attemptId: string,
  createdAtUtc: string,
  io: LedgerIoAdapter = DEFAULT_LEDGER_IO,
): { snapshot: VerifiedLedgerSnapshot; heldEvent: HeldEventRecord } {
  if (!SAFE_ID_RE.test(requestId) || !SAFE_ID_RE.test(attemptId)) {
    throw new LedgerIntegrityError('RESERVE_INVALID_IDS');
  }
  if (!SAFE_UTC_RE.test(createdAtUtc)) {
    throw new LedgerIntegrityError('RESERVE_INVALID_TIMESTAMP');
  }
  if (snapshot.terminalState !== 'NONE' || snapshot.consumedRequests !== 0 || snapshot.slotConsumed !== null) {
    throw new LedgerIntegrityError('RESERVE_ALREADY_CONSUMED_OR_HELD');
  }

  const slotRecord: SlotConsumedRecord = {
    schemaVersion: SCHEMA_VERSION,
    campaignId: CAMPAIGN_ID,
    requestId,
    attemptId,
    requestSha256: FIXED_REQUEST_SHA256,
    reservedU: WORST_CASE_RESERVE_STR,
    unit: UNIT_NAME,
    createdAtUtc,
  };
  const slotBytes = Buffer.from(`${encodeCanonicalJson(slotRecord)}\n`, 'utf8');
  createExclusiveConsumptionMarker(snapshot.privateRoot, slotBytes, snapshot.policy.ownerUid, io);

  const heldEvent: HeldEventRecord = {
    schemaVersion: SCHEMA_VERSION,
    seq: 2,
    recordType: 'HELD',
    campaignId: CAMPAIGN_ID,
    prevRecordSha256: snapshot.lastRecordSha256,
    requestId,
    attemptId,
    requestSha256: FIXED_REQUEST_SHA256,
    priceVersion: PRICE_VERSION,
    snapshotSha256: SNAPSHOT_SHA256,
    boundaryEvidenceSha256: snapshot.boundaryProofSha256,
    reservedU: WORST_CASE_RESERVE_STR,
    unit: UNIT_NAME,
    createdAtUtc,
  };
  const heldBytes = Buffer.from(`${encodeCanonicalJson(heldEvent)}\n`, 'utf8');
  atomicWriteImmutableSeqFile(
    join(snapshot.privateRoot, 'events'),
    '000002.json',
    heldBytes,
    snapshot.policy.ownerUid,
    io,
  );

  const reloaded = loadAndVerifyLedger(snapshot.privateRoot, io);
  return { snapshot: reloaded, heldEvent };
}

export function commitTerminalSettled(
  privateRoot: string,
  params: {
    readonly requestId: string;
    readonly attemptId: string;
    readonly responseSha256: string;
    readonly tier: PriceTier;
    readonly usage: WhitelistedUsage;
    readonly reportedModel: typeof ALLOWED_MODEL;
    readonly createdAtUtc: string;
  },
  io: LedgerIoAdapter = DEFAULT_LEDGER_IO,
): VerifiedLedgerSnapshot {
  const snapshot = loadAndVerifyLedger(privateRoot, io);
  if (snapshot.terminalState !== 'HELD') {
    throw new LedgerIntegrityError('TERMINAL_ALREADY_COMMITTED_OR_INVALID_STATE');
  }
  const held = snapshot.events[1] as HeldEventRecord;
  if (held.requestId !== params.requestId || held.attemptId !== params.attemptId) {
    throw new LedgerIntegrityError('TERMINAL_IDENTITY_MISMATCH');
  }
  if (!SHA256_HEX_RE.test(params.responseSha256)) {
    throw new LedgerIntegrityError('TERMINAL_INVALID_RESPONSE_HASH');
  }
  if (!SAFE_UTC_RE.test(params.createdAtUtc)) {
    throw new LedgerIntegrityError('TERMINAL_INVALID_TIMESTAMP');
  }
  const usage = validateWhitelistedUsageObject(params.usage);
  const confirmedU = computeConfirmedAmountU(usage, params.tier);

  let eventObj: SettledEventRecord | OverReservedEventRecord;
  if (confirmedU <= WORST_CASE_RESERVE_U) {
    eventObj = {
      schemaVersion: SCHEMA_VERSION,
      seq: 3,
      recordType: 'SETTLED',
      campaignId: CAMPAIGN_ID,
      prevRecordSha256: snapshot.lastRecordSha256,
      requestId: params.requestId,
      attemptId: params.attemptId,
      requestSha256: FIXED_REQUEST_SHA256,
      responseSha256: params.responseSha256,
      priceVersion: PRICE_VERSION,
      snapshotSha256: SNAPSHOT_SHA256,
      tier: params.tier,
      unit: UNIT_NAME,
      reservedU: WORST_CASE_RESERVE_STR,
      settledU: confirmedU.toString(),
      releasedDiffU: (WORST_CASE_RESERVE_U - confirmedU).toString(),
      reportedModel: params.reportedModel,
      reportedModelProvenAsServed: false,
      usage,
      createdAtUtc: params.createdAtUtc,
    };
  } else {
    eventObj = {
      schemaVersion: SCHEMA_VERSION,
      seq: 3,
      recordType: 'OVER_RESERVED',
      campaignId: CAMPAIGN_ID,
      prevRecordSha256: snapshot.lastRecordSha256,
      requestId: params.requestId,
      attemptId: params.attemptId,
      requestSha256: FIXED_REQUEST_SHA256,
      responseSha256: params.responseSha256,
      priceVersion: PRICE_VERSION,
      snapshotSha256: SNAPSHOT_SHA256,
      tier: params.tier,
      unit: UNIT_NAME,
      reservedU: WORST_CASE_RESERVE_STR,
      confirmedU: confirmedU.toString(),
      overageU: (confirmedU - WORST_CASE_RESERVE_U).toString(),
      exceedsCampaignLimit: confirmedU > BUDGET_LIMIT_U,
      permanentStop: true,
      reportedModel: params.reportedModel,
      reportedModelProvenAsServed: false,
      usage,
      createdAtUtc: params.createdAtUtc,
    };
  }

  const eventBytes = Buffer.from(`${encodeCanonicalJson(eventObj)}\n`, 'utf8');
  atomicWriteImmutableSeqFile(
    join(privateRoot, 'events'),
    '000003.json',
    eventBytes,
    snapshot.policy.ownerUid,
    io,
  );
  return loadAndVerifyLedger(privateRoot, io);
}

export function commitTerminalUnknownHeld(
  privateRoot: string,
  params: {
    readonly requestId: string;
    readonly attemptId: string;
    readonly responseSha256: string | null;
    readonly reasonCode: string;
    readonly reportedModel: typeof ALLOWED_MODEL | '<unrecognized>' | null;
    readonly usage?: WhitelistedUsage | null;
    readonly createdAtUtc: string;
  },
  io: LedgerIoAdapter = DEFAULT_LEDGER_IO,
): VerifiedLedgerSnapshot {
  const snapshot = loadAndVerifyLedger(privateRoot, io);
  if (snapshot.terminalState !== 'HELD') {
    throw new LedgerIntegrityError('TERMINAL_ALREADY_COMMITTED_OR_INVALID_STATE');
  }
  const held = snapshot.events[1] as HeldEventRecord;
  if (held.requestId !== params.requestId || held.attemptId !== params.attemptId) {
    throw new LedgerIntegrityError('TERMINAL_IDENTITY_MISMATCH');
  }
  if (!SAFE_REASON_RE.test(params.reasonCode)) {
    throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_REASON');
  }
  if (params.responseSha256 !== null && !SHA256_HEX_RE.test(params.responseSha256)) {
    throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_RESPONSE_HASH');
  }
  if (!SAFE_UTC_RE.test(params.createdAtUtc)) {
    throw new LedgerIntegrityError('UNKNOWN_HELD_INVALID_TIMESTAMP');
  }

  const eventObj: UnknownHeldEventRecord = {
    schemaVersion: SCHEMA_VERSION,
    seq: 3,
    recordType: 'UNKNOWN_HELD',
    campaignId: CAMPAIGN_ID,
    prevRecordSha256: snapshot.lastRecordSha256,
    requestId: params.requestId,
    attemptId: params.attemptId,
    requestSha256: FIXED_REQUEST_SHA256,
    responseSha256: params.responseSha256,
    priceVersion: PRICE_VERSION,
    snapshotSha256: SNAPSHOT_SHA256,
    unit: UNIT_NAME,
    heldU: WORST_CASE_RESERVE_STR,
    reasonCode: params.reasonCode,
    permanentStop: true,
    reportedModel: params.reportedModel,
    reportedModelProvenAsServed: false,
    usage: params.usage ? validateWhitelistedUsageObject(params.usage) : null,
    createdAtUtc: params.createdAtUtc,
  };

  const eventBytes = Buffer.from(`${encodeCanonicalJson(eventObj)}\n`, 'utf8');
  atomicWriteImmutableSeqFile(
    join(privateRoot, 'events'),
    '000003.json',
    eventBytes,
    snapshot.policy.ownerUid,
    io,
  );
  return loadAndVerifyLedger(privateRoot, io);
}
