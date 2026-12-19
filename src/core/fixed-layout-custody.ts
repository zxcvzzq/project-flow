/**
 * PF-LAYOUT-03: synthetic fixed-layout custody core (fixture-only).
 *
 * Zero I/O: no filesystem, git, network, clock, environment, config, subprocess or
 * ambient authority is read here. All inputs are explicit frozen facts supplied by
 * the caller. Outputs are data only, never authority, never a capability and never
 * a real signing / notarisation / backup / anti-rollback claim.
 *
 * The only imports are node:crypto and the pure path functions of slice 01.
 */

import { createHash } from 'node:crypto';
import { classifyLayoutPath, generateLayoutPath } from './fixed-layout.ts';

export const CUSTODY_SCHEMA_VERSION = 1 as const;
export const CUSTODY_LAYOUT_VERSION = 1 as const;
export const CUSTODY_MAX_BYTES = 256 * 1024;
export const CUSTODY_MAX_SNAPSHOT_ITEMS = 32;
export const CUSTODY_MAX_SNAPSHOT_BYTES = 2 * 1024 * 1024;
export const CUSTODY_MAX_DEPTH = 16;
export const CUSTODY_DIGEST_DOMAIN = 'pf-layout-03' as const;

export type CustodyStage =
  | 'format'
  | 'binding'
  | 'role'
  | 'integrity'
  | 'stale'
  | 'time'
  | 'revocation'
  | 'custody'
  | 'recovery'
  | 'policy';

export interface CustodyRejection {
  ok: false;
  fixtureOnly: true;
  stage: CustodyStage;
  code: string;
  detail?: string;
  expected?: string;
  actual?: string;
}

export type CustodyOk<T extends object> = { ok: true; fixtureOnly: true } & T;
export type CustodyResult<T extends object> = CustodyOk<T> | CustodyRejection;

export class CustodyFormatError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'CustodyFormatError';
    this.code = code;
  }
}

function reject(stage: CustodyStage, code: string, detail?: string, expected?: string, actual?: string): CustodyRejection {
  const out: CustodyRejection = { ok: false, fixtureOnly: true, stage, code };
  if (detail !== undefined) out.detail = detail;
  if (expected !== undefined) out.expected = expected;
  if (actual !== undefined) out.actual = actual;
  return out;
}

function formatFailure(error: unknown): CustodyRejection {
  if (error instanceof CustodyFormatError) {
    return reject('format', error.code, error.message === error.code ? undefined : error.message);
  }
  if (error instanceof Error) return reject('format', 'INVALID_INPUT', error.message);
  return reject('format', 'INVALID_INPUT');
}

// ---------------------------------------------------------------------------
// Canonical restricted JSON and strict decoding
// ---------------------------------------------------------------------------

function checkCleanString(s: string): void {
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = i + 1 < s.length ? s.charCodeAt(i + 1) : 0;
      if (next < 0xdc00 || next > 0xdfff) throw new CustodyFormatError('LONE_SURROGATE');
      i += 1;
    } else if (c >= 0xdc00 && c <= 0xdfff) {
      throw new CustodyFormatError('LONE_SURROGATE');
    }
  }
}

function canonicalInner(value: unknown, depth: number, stack: Set<object>): string {
  if (depth > CUSTODY_MAX_DEPTH) throw new CustodyFormatError('DEPTH_LIMIT');
  if (value === null) return 'null';
  const kind = typeof value;
  if (kind === 'boolean') return value === true ? 'true' : 'false';
  if (kind === 'number') {
    if (!Number.isSafeInteger(value) || Object.is(value, -0)) {
      throw new CustodyFormatError('UNSAFE_NUMBER');
    }
    return String(value);
  }
  if (kind === 'string') {
    checkCleanString(value as string);
    return JSON.stringify(value);
  }
  if (kind === 'object') {
    const objectValue = value as object;
    if (stack.has(objectValue)) throw new CustodyFormatError('CYCLIC_VALUE');
    stack.add(objectValue);
    try {
      if (Array.isArray(objectValue)) {
        const parts = objectValue.map((item) => canonicalInner(item, depth + 1, stack));
        return '[' + parts.join(',') + ']';
      }
      const proto = Object.getPrototypeOf(objectValue) as unknown;
      if (proto !== Object.prototype && proto !== null) {
        throw new CustodyFormatError('UNSUPPORTED_OBJECT');
      }
      const record = objectValue as Record<string, unknown>;
      const keys = Object.keys(record).sort();
      const parts: string[] = [];
      for (const key of keys) {
        checkCleanString(key);
        parts.push(JSON.stringify(key) + ':' + canonicalInner(record[key], depth + 1, stack));
      }
      return '{' + parts.join(',') + '}';
    } finally {
      stack.delete(objectValue);
    }
  }
  throw new CustodyFormatError('UNSUPPORTED_VALUE');
}

export function encodeCanonical(value: unknown): string {
  return canonicalInner(value, 1, new Set<object>());
}

interface JsonScanner {
  text: string;
  pos: number;
  maxDepth: number;
}

function skipJsonWs(s: JsonScanner): void {
  while (s.pos < s.text.length) {
    const c = s.text.charCodeAt(s.pos);
    if (c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d) s.pos += 1;
    else break;
  }
}

function parseJsonString(s: JsonScanner): string {
  const start = s.pos;
  if (s.text[start] !== '"') throw new CustodyFormatError('INVALID_JSON', 'expected string');
  let i = start + 1;
  while (i < s.text.length) {
    const c = s.text.charCodeAt(i);
    if (c === 0x22) break;
    if (c === 0x5c) {
      i += 2;
      continue;
    }
    if (c < 0x20) throw new CustodyFormatError('INVALID_JSON', 'raw control character in string');
    i += 1;
  }
  if (i >= s.text.length) throw new CustodyFormatError('INVALID_JSON', 'unterminated string');
  const raw = s.text.slice(start, i + 1);
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new CustodyFormatError('INVALID_JSON', 'invalid string escape');
  }
  if (typeof value !== 'string') throw new CustodyFormatError('INVALID_JSON');
  checkCleanString(value);
  s.pos = i + 1;
  return value;
}

const JSON_NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;

function parseJsonNumber(s: JsonScanner): number {
  JSON_NUMBER.lastIndex = s.pos;
  const match = JSON_NUMBER.exec(s.text);
  if (match === null || match.index !== s.pos) throw new CustodyFormatError('INVALID_JSON', 'bad number');
  s.pos += match[0].length;
  const value = Number(match[0]);
  if (!Number.isFinite(value) || !Number.isSafeInteger(value) || Object.is(value, -0)) {
    throw new CustodyFormatError('UNSAFE_NUMBER');
  }
  return value;
}

function parseJsonValue(s: JsonScanner, depth: number): unknown {
  if (depth > s.maxDepth) throw new CustodyFormatError('DEPTH_LIMIT');
  skipJsonWs(s);
  if (s.pos >= s.text.length) throw new CustodyFormatError('INVALID_JSON', 'unexpected end');
  const ch = s.text[s.pos];
  if (ch === '"') return parseJsonString(s);
  if (ch === '{') {
    s.pos += 1;
    skipJsonWs(s);
    if (s.text[s.pos] === '}') { s.pos += 1; return {}; }
    const out: Record<string, unknown> = {};
    for (;;) {
      skipJsonWs(s);
      const key = parseJsonString(s);
      if (Object.prototype.hasOwnProperty.call(out, key)) throw new CustodyFormatError('DUPLICATE_KEY', key);
      skipJsonWs(s);
      if (s.text[s.pos] !== ':') throw new CustodyFormatError('INVALID_JSON', 'expected colon');
      s.pos += 1;
      out[key] = parseJsonValue(s, depth + 1);
      skipJsonWs(s);
      const next = s.text[s.pos];
      if (next === ',') { s.pos += 1; continue; }
      if (next === '}') { s.pos += 1; return out; }
      throw new CustodyFormatError('INVALID_JSON', 'expected object separator');
    }
  }
  if (ch === '[') {
    s.pos += 1;
    skipJsonWs(s);
    if (s.text[s.pos] === ']') { s.pos += 1; return []; }
    const out: unknown[] = [];
    for (;;) {
      out.push(parseJsonValue(s, depth + 1));
      skipJsonWs(s);
      const next = s.text[s.pos];
      if (next === ',') { s.pos += 1; continue; }
      if (next === ']') { s.pos += 1; return out; }
      throw new CustodyFormatError('INVALID_JSON', 'expected array separator');
    }
  }
  if (s.text.startsWith('true', s.pos)) { s.pos += 4; return true; }
  if (s.text.startsWith('false', s.pos)) { s.pos += 5; return false; }
  if (s.text.startsWith('null', s.pos)) { s.pos += 4; return null; }
  return parseJsonNumber(s);
}

export interface StrictDecodeOptions { maxBytes?: number; maxDepth?: number; }

export function decodeStrictJson(bytes: Uint8Array, options: StrictDecodeOptions = {}): unknown {
  if (!(bytes instanceof Uint8Array)) throw new CustodyFormatError('INVALID_INPUT', 'bytes must be Uint8Array');
  const maxBytes = options.maxBytes ?? CUSTODY_MAX_BYTES;
  const maxDepth = options.maxDepth ?? CUSTODY_MAX_DEPTH;
  if (bytes.length > maxBytes) throw new CustodyFormatError('BYTE_LIMIT');
  const copy = Buffer.from(bytes);
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(copy);
  } catch {
    throw new CustodyFormatError('INVALID_UTF8');
  }
  const scanner: JsonScanner = { text, pos: 0, maxDepth };
  const value = parseJsonValue(scanner, 1);
  skipJsonWs(scanner);
  if (scanner.pos !== text.length) throw new CustodyFormatError('TRAILING_DATA');
  return value;
}

export function decodeCanonicalJson(bytes: Uint8Array, options: StrictDecodeOptions = {}): unknown {
  const value = decodeStrictJson(bytes, options);
  const reencoded = Buffer.from(encodeCanonical(value), 'utf8');
  const original = Buffer.from(bytes);
  if (!reencoded.equals(original)) throw new CustodyFormatError('NON_CANONICAL');
  return value;
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function gitBlobOid(bytes: Uint8Array): string {
  const hash = createHash('sha1');
  hash.update('blob ' + String(bytes.length) + '\u0000', 'utf8');
  hash.update(bytes);
  return hash.digest('hex');
}

export function digestOf(kind: string, payload: unknown): string {
  return sha256Hex(Buffer.from(encodeCanonical([CUSTODY_DIGEST_DOMAIN, CUSTODY_SCHEMA_VERSION, kind, payload]), 'utf8'));
}

// ---------------------------------------------------------------------------
// Fixed data shapes
// ---------------------------------------------------------------------------

export type CustodyRole = 'A' | 'P' | 'L' | 'K' | 'V';
export type CustodyBackupStage = 'B0' | 'B1' | 'B2';
export type CustodyProofStage = 'R0' | 'R1' | 'R2';

export interface CustodyObjectAuthoring {
  seat: string;
  sessionId: string;
  outputRef: string;
  sourceEventRef: string;
  packageSha256: string;
  bookSha256: string;
  packageLen: number;
  bookLen: number;
  canonicalPackageSha256: string;
  authorSourceSha256: string;
  authorSourceLen: number;
}

export interface CustodyObjectTarget {
  commit: string;
  tree: string;
  parent: string;
  taskPath: string;
  bookPath: string;
  taskBlobOid: string;
  bookBlobOid: string;
  taskMode: '100644';
  bookMode: '100644';
}

export interface CustodyObject {
  schemaVersion: 1;
  layoutVersion: 1;
  workspaceId: string;
  project: string;
  taskId: string;
  planVersion: number;
  generation: number;
  workspaceRoot: string;
  commonDir: string;
  cloneKey: string;
  projectKey: string;
  sourceDomain: string;
  custodyBindingId: string;
  purpose: string;
  action: string;
  scope: string[];
  authoring: CustodyObjectAuthoring;
  base: { commit: string; tree: string };
  target: CustodyObjectTarget;
}

export interface TargetObservation {
  source: 'synthetic-git-observation-v1';
  base: { commit: string; tree: string };
  target: { commit: string; tree: string; parent: string };
  task: { path: string; mode: '100644'; blobOid: string; length: number; sha256: string };
  book: { path: string; mode: '100644'; blobOid: string; length: number; sha256: string };
}

export interface CustodyDecisionExpectation {
  approvalId: string;
  sourceRef: string;
  textSha256: string;
  textLen: number;
  conclusion: 'approve' | 'reject';
  validFrom: number;
  validUntil: number;
}

export interface CustodyExpectations {
  schemaVersion: 1;
  layoutVersion: 1;
  fixtureOnly: true;
  object: CustodyObject;
  objectDigest: string;
  principals: Record<CustodyRole, string>;
  allowedActions: Record<CustodyRole, string[]>;
  target: TargetObservation;
  decision: CustodyDecisionExpectation;
  issuance: { issuanceId: string; from: number; until: number };
  custody: {
    bindingId: string;
    location: string;
    domain: string;
    backupIds: Record<CustodyBackupStage, string>;
    proofIds: Record<CustodyProofStage, string>;
  };
  windows: {
    backup: { from: number; until: number };
    rehearsal: { from: number; until: number };
    retentionUntil: number;
    rehearsalDeadline: number;
  };
}

export interface CustodyRef { backupId: string; manifestDigest: string; }
export interface RehearsalRef { proofId: string; proofDigest: string; backupId: string; manifestDigest: string; }

export interface AuthorityState {
  fixtureOnly: true;
  objectKey: string;
  planVersion: number;
  generation: number;
  recordCount: number;
  headDigest: string | null;
  state: 'new' | 'author-declared' | 'approved' | 'issued' | 'revoked';
  revokedApprovalIds: string[];
  revokedIssuanceIds: string[];
  custody: { B0: CustodyRef | null; B1: CustodyRef | null; B2: CustodyRef | null };
  rehearsals: { R0: RehearsalRef | null; R1: RehearsalRef | null; R2: RehearsalRef | null };
  pendingRevocation: { kind: 'approval' | 'issuance'; targetId: string } | null;
  seenAt: number;
  sealed: boolean;
}

export interface ActorClaim { principal: string; role: CustodyRole; action: string; }
export interface CustodyEvent { eventId: string; at: number; }

export interface CustodyChainNode {
  schemaVersion: 1;
  layoutVersion: 1;
  kind: 'custody-chain-node';
  objectDigest: string;
  eventId: string;
  seq: number;
  prevDigest: string | null;
  principal: string;
  role: 'A' | 'P' | 'L';
  action: string;
  at: number;
  payload: Record<string, unknown>;
  digest: string;
}

export interface ApprovalPayload {
  approvalId: string;
  conclusion: 'approve' | 'reject';
  decisionSha256: string;
  decisionLen: number;
  decisionSourceRef: string;
  authorDigest: string;
  objectDigest: string;
  purpose: string;
  scope: string[];
  validFrom: number;
  validUntil: number;
}

export interface IssuancePayload {
  issuanceId: string;
  approvalId: string;
  approvalDigest: string;
  decisionDigest: string;
  objectDigest: string;
  targetCommit: string;
  targetTree: string;
  b0ManifestDigest: string;
  r0ProofDigest: string;
  b0BackupId: string;
  issueFrom: number;
  issueUntil: number;
}

export interface RevocationPayload {
  targetKind: 'approval' | 'issuance';
  targetId: string;
  targetDigest: string;
  reason: string;
  revocationSourceRef: string;
  revocationOriginalSha256: string;
  revocationOriginalLen: number;
  effectiveAt: number;
  objectDigest: string;
}

export interface CustodyManifestItem { name: string; kind: string; length: number; sha256: string; }

export interface BackupManifestClaim {
  schemaVersion: 1;
  layoutVersion: 1;
  kind: 'custody-backup-manifest';
  backupId: string;
  custodian: string;
  location: string;
  domain: string;
  objectDigest: string;
  objectKey: { workspaceId: string; project: string; taskId: string };
  planVersion: number;
  generation: number;
  stage: CustodyBackupStage;
  backupAt: number;
  retentionUntil: number;
  rehearsalUntil: number;
  chainHead: { seq: number; digest: string };
  items: CustodyManifestItem[];
  gitRefs: string[];
  originals: string[];
  unarchivedFailures: string[];
  ledgerConsistency: { seq: number; head: string };
  exclusions: string[];
}

export interface BackupManifest extends BackupManifestClaim { digest: string; }

export interface RestoreProofBody {
  schemaVersion: 1;
  layoutVersion: 1;
  kind: 'custody-restore-proof';
  proofId: string;
  verifier: string;
  backupId: string;
  manifestDigest: string;
  objectDigest: string;
  snapshotHead: { seq: number; digest: string };
  source: 'isolated-backup';
  restoreInstanceId: string;
  startedAt: number;
  endedAt: number;
  rereadManifestDigest: string;
  checkedItems: CustodyManifestItem[];
  result: 'success';
}

export interface RestoreProof extends RestoreProofBody { digest: string; }

export const CUSTODY_MANIFEST_EXCLUSIONS: readonly string[] = Object.freeze([
  'backup-directory-itself',
  'cache',
  'credentials',
  'locks',
  'live-tree',
  'unregistered-material',
]);

export const CUSTODY_MANIFEST_BASE_ITEMS: readonly { name: string; kind: string }[] = Object.freeze([
  { name: 'observation/target', kind: 'observation' },
  { name: 'original/author-source', kind: 'original' },
  { name: 'original/book', kind: 'original' },
  { name: 'original/decision', kind: 'original' },
  { name: 'original/package', kind: 'original' },
  { name: 'record/approval', kind: 'record' },
  { name: 'record/author', kind: 'record' },
]);

export const CUSTODY_MANIFEST_B1_ADDITIONS: readonly { name: string; kind: string }[] = Object.freeze([
  { name: 'manifest/b0', kind: 'manifest' },
  { name: 'proof/r0', kind: 'proof' },
  { name: 'record/issuance', kind: 'record' },
]);

export const CUSTODY_MANIFEST_B2_ADDITIONS: readonly { name: string; kind: string }[] = Object.freeze([
  { name: 'manifest/b1', kind: 'manifest' },
  { name: 'original/revocation', kind: 'original' },
  { name: 'proof/r1', kind: 'proof' },
  { name: 'record/revocation', kind: 'record' },
]);

export function manifestItemSpec(stage: CustodyBackupStage): { name: string; kind: string }[] {
  const base = CUSTODY_MANIFEST_BASE_ITEMS.map((item) => ({ ...item }));
  const merged = stage === 'B0' ? base : stage === 'B1'
    ? [...base, ...CUSTODY_MANIFEST_B1_ADDITIONS.map((item) => ({ ...item }))]
    : [...base, ...CUSTODY_MANIFEST_B1_ADDITIONS.map((item) => ({ ...item })), ...CUSTODY_MANIFEST_B2_ADDITIONS.map((item) => ({ ...item }))];
  merged.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return merged;
}

// ---------------------------------------------------------------------------
// Shape predicates and binding validation
// ---------------------------------------------------------------------------

const HEX32 = /^[0-9a-f]{32}$/;
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const ID_SLOT = /^[A-Za-z0-9_-]{1,128}$/;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function hasExactKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  if (!isPlainRecord(value)) return false;
  const actual = Object.keys(value);
  if (actual.length !== keys.length) return false;
  for (const key of keys) if (!Object.prototype.hasOwnProperty.call(value, key)) return false;
  return true;
}

function isSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

function canonicalEqual(a: unknown, b: unknown): boolean {
  try { return encodeCanonical(a) === encodeCanonical(b); } catch { return false; }
}

function withoutKey(record: Record<string, unknown>, key: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(record)) if (k !== key) out[k] = record[k];
  return out;
}

export function objectKeyOf(value: { workspaceId: string; project: string; taskId: string }): string {
  return value.workspaceId + '/' + value.project + '/' + value.taskId;
}

export function objectDigestOf(object: CustodyObject): string {
  return digestOf('object', object);
}

export function manifestDigestOf(manifest: BackupManifestClaim | BackupManifest): string {
  return digestOf('backup-manifest', withoutKey(manifest as unknown as Record<string, unknown>, 'digest'));
}

export function restoreProofDigestOf(proof: RestoreProofBody | RestoreProof): string {
  return digestOf('restore-proof', withoutKey(proof as unknown as Record<string, unknown>, 'digest'));
}

function validateLayoutBinding(expected: CustodyExpectations): CustodyRejection | null {
  const object = expected.object;
  const sessionId = object.authoring.sessionId;
  const taskId = object.taskId;
  const n = object.planVersion;
  const approvalId = expected.decision.approvalId;
  try {
    const wProbes: [string, Record<string, string | number>][] = [
      ['draft-task', { sessionId, taskId, n }],
      ['draft-book', { sessionId, taskId, n }],
      ['draft-manifest', { sessionId, taskId, n }],
      ['issued-task', { taskId, n }],
      ['issued-book', { taskId, n }],
      ['issued-manifest', { taskId, n }],
      ['issuance', { taskId, n }],
      ['approval', { approvalId }],
      ['approval-source', { approvalId }],
      ['revocations-index', {}],
    ];
    for (const [id, params] of wProbes) {
      const generated = generateLayoutPath(id, params);
      if (generated.root !== 'W') return reject('binding', 'LAYOUT_ROOT_MISMATCH', id);
      const classified = classifyLayoutPath('W', generated.path);
      if (!classified.ok || classified.id !== id) return reject('binding', 'LAYOUT_CLASSIFY_MISMATCH', id);
    }
    const taskPath = generateLayoutPath('task', { taskId }).path;
    if (object.target.taskPath !== taskPath) return reject('binding', 'TASK_PATH_MISMATCH', undefined, taskPath, object.target.taskPath);
    const bookPath = generateLayoutPath('book', { taskId }).path;
    if (object.target.bookPath !== bookPath) return reject('binding', 'BOOK_PATH_MISMATCH', undefined, bookPath, object.target.bookPath);
    const taskClassified = classifyLayoutPath('C', taskPath);
    if (!taskClassified.ok || taskClassified.id !== 'task') return reject('binding', 'TASK_PATH_CLASSIFY_MISMATCH');
    const bookClassified = classifyLayoutPath('C', bookPath);
    if (!bookClassified.ok || bookClassified.id !== 'book') return reject('binding', 'BOOK_PATH_CLASSIFY_MISMATCH');
  } catch (error) {
    return reject('binding', 'LAYOUT_PATH_INVALID', error instanceof Error ? error.message : undefined);
  }
  return null;
}

function validateExpectations(expected: CustodyExpectations): CustodyRejection | null {
  if (!isPlainRecord(expected)) return reject('format', 'EXPECTATIONS_FORMAT');
  if (expected.schemaVersion !== 1 || expected.layoutVersion !== 1 || expected.fixtureOnly !== true) {
    return reject('format', 'EXPECTATIONS_VERSION');
  }
  if (!isPlainRecord(expected.object)) return reject('format', 'OBJECT_FORMAT');
  let computed: string;
  try { computed = digestOf('object', expected.object); } catch (error) { return formatFailure(error); }
  if (computed !== expected.objectDigest) {
    return reject('integrity', 'EXPECTATION_DIGEST_MISMATCH', undefined, computed, String(expected.objectDigest));
  }
  const o = expected.object;
  if (o.schemaVersion !== 1 || o.layoutVersion !== 1) return reject('format', 'OBJECT_VERSION');
  if (!HEX32.test(o.workspaceId)) return reject('format', 'WORKSPACE_ID');
  if (!ID_SLOT.test(o.project) || !ID_SLOT.test(o.taskId)) return reject('format', 'OBJECT_ID');
  if (!isSafeInt(o.planVersion) || o.planVersion < 1) return reject('format', 'PLAN_VERSION');
  if (!isSafeInt(o.generation) || o.generation < 1) return reject('format', 'GENERATION');
  if (typeof o.workspaceRoot !== 'string' || o.workspaceRoot.length === 0) return reject('format', 'WORKSPACE_ROOT');
  if (typeof o.commonDir !== 'string' || o.commonDir.length === 0) return reject('format', 'COMMON_DIR');
  if (typeof o.cloneKey !== 'string' || o.cloneKey.length === 0) return reject('format', 'CLONE_KEY');
  if (!HEX64.test(o.projectKey)) return reject('format', 'PROJECT_KEY');
  if (typeof o.sourceDomain !== 'string' || o.sourceDomain.length === 0) return reject('format', 'SOURCE_DOMAIN');
  if (typeof o.custodyBindingId !== 'string' || o.custodyBindingId.length === 0) return reject('format', 'CUSTODY_BINDING');
  if (typeof o.purpose !== 'string' || o.purpose.length === 0) return reject('format', 'PURPOSE');
  if (o.action !== 'issue-and-use') return reject('format', 'OBJECT_ACTION');
  if (!Array.isArray(o.scope) || o.scope.length === 0 || o.scope.some((s) => typeof s !== 'string' || s.length === 0)) {
    return reject('format', 'OBJECT_SCOPE');
  }
  const a = o.authoring;
  if (!isSafeInt(a.packageLen) || !isSafeInt(a.bookLen) || !isSafeInt(a.authorSourceLen)) return reject('format', 'AUTHORING_LEN');
  if (!HEX64.test(a.packageSha256) || !HEX64.test(a.bookSha256) || !HEX64.test(a.canonicalPackageSha256) || !HEX64.test(a.authorSourceSha256)) {
    return reject('format', 'AUTHORING_DIGEST');
  }
  if (a.seat !== 'Astra') return reject('binding', 'SEAT_MISMATCH', undefined, 'Astra', String(a.seat));
  if (typeof a.sessionId !== 'string' || !ID_SLOT.test(a.sessionId)) return reject('format', 'SESSION_ID');
  if (a.outputRef !== a.sessionId + '/' + o.taskId + '/v' + String(o.planVersion)) {
    return reject('binding', 'OUTPUT_REF_MISMATCH');
  }
  if (typeof a.sourceEventRef !== 'string' || a.sourceEventRef.length === 0) return reject('format', 'SOURCE_EVENT_REF');
  if (!HEX40.test(o.base.commit) || !HEX40.test(o.base.tree)) return reject('format', 'BASE_OID');
  if (!HEX40.test(o.target.commit) || !HEX40.test(o.target.tree) || !HEX40.test(o.target.parent)) return reject('format', 'TARGET_OID');
  if (o.target.parent !== o.base.commit) return reject('binding', 'TARGET_PARENT_MISMATCH');
  if (o.target.taskMode !== '100644' || o.target.bookMode !== '100644') return reject('format', 'TARGET_MODE');
  if (!HEX40.test(o.target.taskBlobOid) || !HEX40.test(o.target.bookBlobOid)) return reject('format', 'TARGET_BLOB_OID');
  const layoutProblem = validateLayoutBinding(expected);
  if (layoutProblem) return layoutProblem;
  const t = expected.target;
  if (t.source !== 'synthetic-git-observation-v1') return reject('binding', 'TARGET_OBSERVATION_SOURCE');
  if (t.base.commit !== o.base.commit || t.base.tree !== o.base.tree) return reject('binding', 'TARGET_BASE_MISMATCH');
  if (t.target.commit !== o.target.commit || t.target.tree !== o.target.tree || t.target.parent !== o.target.parent) {
    return reject('binding', 'TARGET_IDENTITY_MISMATCH');
  }
  if (t.task.path !== o.target.taskPath || t.task.mode !== o.target.taskMode || t.task.blobOid !== o.target.taskBlobOid
    || t.task.length !== a.packageLen || t.task.sha256 !== a.packageSha256) {
    return reject('binding', 'TARGET_TASK_MISMATCH');
  }
  if (t.book.path !== o.target.bookPath || t.book.mode !== o.target.bookMode || t.book.blobOid !== o.target.bookBlobOid
    || t.book.length !== a.bookLen || t.book.sha256 !== a.bookSha256) {
    return reject('binding', 'TARGET_BOOK_MISMATCH');
  }
  const roles: CustodyRole[] = ['A', 'P', 'L', 'K', 'V'];
  const principalValues: string[] = [];
  for (const role of roles) {
    const value = expected.principals?.[role];
    if (typeof value !== 'string' || value.length === 0) return reject('format', 'PRINCIPALS_FORMAT', role);
    principalValues.push(value);
  }
  if (new Set(principalValues).size !== roles.length) return reject('role', 'PRINCIPALS_NOT_DISTINCT');
  for (const role of roles) {
    const actions = expected.allowedActions?.[role];
    if (!Array.isArray(actions) || actions.some((x) => typeof x !== 'string')) return reject('format', 'ALLOWED_ACTIONS_FORMAT', role);
  }
  const d = expected.decision;
  if (!ID_SLOT.test(d.approvalId)) return reject('format', 'APPROVAL_ID');
  if (typeof d.sourceRef !== 'string' || d.sourceRef.length === 0) return reject('format', 'DECISION_SOURCE_REF');
  if (!HEX64.test(d.textSha256) || !isSafeInt(d.textLen)) return reject('format', 'DECISION_DIGEST');
  if (d.conclusion !== 'approve' && d.conclusion !== 'reject') return reject('format', 'DECISION_CONCLUSION');
  if (!isSafeInt(d.validFrom) || !isSafeInt(d.validUntil) || d.validFrom >= d.validUntil) return reject('time', 'DECISION_WINDOW');
  const iss = expected.issuance;
  if (!ID_SLOT.test(iss.issuanceId)) return reject('format', 'ISSUANCE_ID');
  if (!isSafeInt(iss.from) || !isSafeInt(iss.until) || iss.from >= iss.until) return reject('time', 'ISSUANCE_WINDOW');
  if (iss.from < d.validFrom || iss.until > d.validUntil) return reject('time', 'ISSUANCE_WINDOW_OUTSIDE_APPROVAL');
  const c = expected.custody;
  if (c.bindingId !== o.custodyBindingId) return reject('binding', 'CUSTODY_BINDING_MISMATCH');
  if (typeof c.location !== 'string' || c.location.length === 0 || typeof c.domain !== 'string' || c.domain.length === 0) {
    return reject('format', 'CUSTODY_LOCATION');
  }
  for (const stage of ['B0', 'B1', 'B2'] as CustodyBackupStage[]) {
    if (!ID_SLOT.test(c.backupIds?.[stage] ?? '')) return reject('format', 'BACKUP_ID', stage);
  }
  for (const stage of ['R0', 'R1', 'R2'] as CustodyProofStage[]) {
    if (!ID_SLOT.test(c.proofIds?.[stage] ?? '')) return reject('format', 'PROOF_ID', stage);
  }
  if (new Set([c.backupIds.B0, c.backupIds.B1, c.backupIds.B2]).size !== 3) return reject('binding', 'BACKUP_ID_NOT_DISTINCT');
  if (new Set([c.proofIds.R0, c.proofIds.R1, c.proofIds.R2]).size !== 3) return reject('binding', 'PROOF_ID_NOT_DISTINCT');
  const w = expected.windows;
  if (!isPlainRecord(w)) return reject('format', 'WINDOWS_FORMAT');
  if (!isSafeInt(w.backup?.from) || !isSafeInt(w.backup?.until) || w.backup.from >= w.backup.until) return reject('time', 'BACKUP_WINDOW');
  if (!isSafeInt(w.rehearsal?.from) || !isSafeInt(w.rehearsal?.until) || w.rehearsal.from >= w.rehearsal.until) return reject('time', 'REHEARSAL_WINDOW');
  if (!isSafeInt(w.retentionUntil) || !isSafeInt(w.rehearsalDeadline)) return reject('time', 'RETENTION_WINDOW');
  return null;
}

function checkActor(expected: CustodyExpectations, actor: ActorClaim, role: CustodyRole, action: string): CustodyRejection | null {
  if (!isPlainRecord(actor)) return reject('role', 'ACTOR_FORMAT');
  const allowed = expected.allowedActions?.[role];
  if (actor.role !== role) return reject('role', 'ROLE_NOT_ALLOWED', undefined, role, String(actor.role));
  if (actor.action !== action) return reject('role', 'ACTION_NOT_ALLOWED', undefined, action, String(actor.action));
  if (!Array.isArray(allowed) || !allowed.includes(action)) return reject('role', 'ACTION_NOT_ALLOWED', action);
  if (actor.principal !== expected.principals[role]) {
    return reject('role', 'PRINCIPAL_MISMATCH', undefined, expected.principals[role], String(actor.principal));
  }
  return null;
}

function checkCurrent(expected: CustodyExpectations, authority: AuthorityState, chain: CustodyChainNode[], now: number): CustodyRejection | null {
  if (!isPlainRecord(authority) || authority.fixtureOnly !== true) return reject('format', 'AUTHORITY_FORMAT');
  if (!isSafeInt(now)) return reject('time', 'CLOCK_INPUT');
  const object = expected.object;
  const key = objectKeyOf(object);
  if (authority.objectKey !== key) return reject('stale', 'OBJECT_KEY_MISMATCH', undefined, key, String(authority.objectKey));
  if (authority.planVersion !== object.planVersion) return reject('stale', 'PLAN_VERSION_MISMATCH', undefined, String(object.planVersion), String(authority.planVersion));
  if (authority.generation !== object.generation) return reject('stale', 'STALE_GENERATION', undefined, String(object.generation), String(authority.generation));
  if (authority.recordCount !== chain.length) return reject('stale', 'CHECKPOINT_COUNT_MISMATCH', undefined, String(chain.length), String(authority.recordCount));
  const head = chain.length === 0 ? null : chain[chain.length - 1].digest;
  if (authority.headDigest !== head) return reject('stale', 'CHECKPOINT_HEAD_MISMATCH', undefined, String(head), String(authority.headDigest));
  if (!isSafeInt(authority.seenAt) || now < authority.seenAt) return reject('time', 'CLOCK_ROLLBACK');
  if (chain.length > 0 && chain[chain.length - 1].at > now) return reject('time', 'TIME_IN_FUTURE');
  return null;
}

function checkEventTime(now: number, at: number, authority: AuthorityState): CustodyRejection | null {
  if (!isSafeInt(now) || !isSafeInt(at)) return reject('time', 'CLOCK_INPUT');
  if (now < authority.seenAt) return reject('time', 'CLOCK_ROLLBACK');
  if (at > now) return reject('time', 'TIME_IN_FUTURE');
  if (at < authority.seenAt) return reject('time', 'CLOCK_ROLLBACK', 'event time precedes current fact lower bound');
  return null;
}

const CHAIN_NODE_KEYS: readonly string[] = [
  'schemaVersion', 'layoutVersion', 'kind', 'objectDigest', 'eventId', 'seq', 'prevDigest',
  'principal', 'role', 'action', 'at', 'payload', 'digest',
];

function validateChain(chain: CustodyChainNode[], expected: CustodyExpectations): CustodyRejection | null {
  if (!Array.isArray(chain)) return reject('format', 'CHAIN_FORMAT');
  if (chain.length > 16) return reject('integrity', 'CHAIN_TOO_LONG');
  let prevDigest: string | null = null;
  let issuedSeen = false;
  let revokedSeen = false;
  const eventIds = new Set<string>();
  for (let i = 0; i < chain.length; i += 1) {
    const node = chain[i] as unknown;
    if (!hasExactKeys(node, CHAIN_NODE_KEYS)) return reject('integrity', 'CHAIN_NODE_FIELDS', 'seq ' + String(i + 1));
    const n = node as unknown as CustodyChainNode;
    if (n.schemaVersion !== 1 || n.layoutVersion !== 1 || n.kind !== 'custody-chain-node') return reject('integrity', 'CHAIN_NODE_VERSION');
    if (n.seq !== i + 1) return reject('integrity', 'CHAIN_SEQ', undefined, String(i + 1), String(n.seq));
    if (n.prevDigest !== prevDigest) return reject('integrity', 'CHAIN_PREVIOUS_DIGEST');
    if (n.objectDigest !== expected.objectDigest) return reject('integrity', 'CHAIN_OBJECT_MISMATCH');
    if (n.role !== 'A' && n.role !== 'P' && n.role !== 'L') return reject('integrity', 'CHAIN_ROLE');
    if (n.principal !== expected.principals[n.role]) return reject('integrity', 'CHAIN_PRINCIPAL');
    if (!Array.isArray(expected.allowedActions[n.role]) || !expected.allowedActions[n.role].includes(n.action)) {
      return reject('integrity', 'CHAIN_ACTION');
    }
    if (i === 0) {
      if (n.role !== 'A' || n.action !== 'author-declare') return reject('integrity', 'CHAIN_SEQUENCE');
    } else if (i === 1) {
      if (n.role !== 'P' || n.action !== 'decide-approval') return reject('integrity', 'CHAIN_SEQUENCE');
    } else if (n.action === 'issue-version') {
      if (n.role !== 'L' || issuedSeen || revokedSeen) return reject('integrity', 'CHAIN_SEQUENCE');
      issuedSeen = true;
    } else if (n.action === 'revoke-approval' || n.action === 'revoke-issuance') {
      if (revokedSeen) return reject('integrity', 'CHAIN_SEQUENCE');
      if (n.action === 'revoke-approval' && n.role !== 'P') return reject('integrity', 'CHAIN_SEQUENCE');
      if (n.action === 'revoke-issuance' && (n.role !== 'L' || !issuedSeen)) return reject('integrity', 'CHAIN_SEQUENCE');
      revokedSeen = true;
    } else {
      return reject('integrity', 'CHAIN_SEQUENCE');
    }
    if (!isSafeInt(n.at)) return reject('integrity', 'CHAIN_TIME');
    if (i > 0 && n.at < chain[i - 1].at) return reject('integrity', 'CHAIN_TIME_ORDER');
    if (typeof n.eventId !== 'string' || n.eventId.length === 0) return reject('integrity', 'CHAIN_EVENT_ID');
    if (eventIds.has(n.eventId)) return reject('integrity', 'CHAIN_EVENT_ID_DUPLICATE');
    eventIds.add(n.eventId);
    if (!isPlainRecord(n.payload)) return reject('integrity', 'CHAIN_PAYLOAD');
    let recomputed: string;
    try {
      recomputed = digestOf('chain-node', withoutKey(node as Record<string, unknown>, 'digest'));
    } catch (error) {
      return formatFailure(error);
    }
    if (recomputed !== n.digest) return reject('integrity', 'CHAIN_DIGEST_MISMATCH', 'seq ' + String(n.seq), recomputed, String(n.digest));
    prevDigest = n.digest;
  }
  return null;
}

function copyViaCanonical<T>(value: T): T {
  return JSON.parse(encodeCanonical(value)) as T;
}

function buildNode(base: Omit<CustodyChainNode, 'digest'>): CustodyChainNode {
  const digest = digestOf('chain-node', base);
  return { ...base, digest };
}

function nodePayload<T>(node: CustodyChainNode): T {
  return node.payload as unknown as T;
}

function lastDigest(chain: CustodyChainNode[]): string | null {
  return chain.length === 0 ? null : chain[chain.length - 1].digest;
}

function eventIdUsed(chain: CustodyChainNode[], eventId: string): boolean {
  return chain.some((node) => node.eventId === eventId);
}

export function verifyChainSnapshot(chain: readonly CustodyChainNode[], expected: CustodyExpectations): CustodyResult<{ count: number; headDigest: string | null }> {
  const pre = validateExpectations(expected);
  if (pre) return pre;
  const bad = validateChain([...chain], expected);
  if (bad) return bad;
  return { ok: true, fixtureOnly: true, count: chain.length, headDigest: lastDigest([...chain]) };
}


// ---------------------------------------------------------------------------
// Fixture role capabilities (process-local guard only; NOT a credential)
// ---------------------------------------------------------------------------

export interface CustodyCapability { readonly fixtureOnly: true; readonly id: string; }
export interface CapabilityWindow { from: number; until: number; }

interface CapabilityRecord {
  expected: CustodyExpectations;
  role: CustodyRole;
  action: string;
  from: number;
  until: number;
  used: boolean;
}

const capabilityRecords = new WeakMap<object, CapabilityRecord>();

// The harness keeps an append-only list of restore instance identities it has
// already used; this optional field is supplied by the trusted fact holder.
export interface AuthorityState { restoreInstanceIds?: string[]; }

export function grantCustodyCapability(
  expected: CustodyExpectations,
  role: CustodyRole,
  action: string,
  window: CapabilityWindow,
): CustodyResult<{ capability: CustodyCapability }> {
  const pre = validateExpectations(expected);
  if (pre) return pre;
  if (role !== 'A' && role !== 'P' && role !== 'L' && role !== 'K' && role !== 'V') return reject('role', 'ROLE_NOT_ALLOWED', String(role));
  if (!Array.isArray(expected.allowedActions[role]) || !expected.allowedActions[role].includes(action)) {
    return reject('role', 'ACTION_NOT_ALLOWED', String(action));
  }
  if (!isPlainRecord(window) || !isSafeInt(window.from) || !isSafeInt(window.until) || window.from >= window.until) {
    return reject('time', 'CAPABILITY_WINDOW');
  }
  const capability: CustodyCapability = Object.freeze({
    fixtureOnly: true,
    id: digestOf('capability', { role, action, objectDigest: expected.objectDigest, from: window.from, until: window.until }),
  });
  capabilityRecords.set(capability, { expected, role, action, from: window.from, until: window.until, used: false });
  return { ok: true, fixtureOnly: true, capability };
}

interface CapabilityInspection { rejection: CustodyRejection | null; record: CapabilityRecord | null; }

function inspectCapability(capability: unknown, expected: CustodyExpectations, role: CustodyRole, action: string, now: number): CapabilityInspection {
  if (typeof capability !== 'object' || capability === null) return { rejection: reject('role', 'CAPABILITY_INVALID'), record: null };
  const record = capabilityRecords.get(capability as object) ?? null;
  if (record === null) return { rejection: reject('role', 'CAPABILITY_INVALID'), record: null };
  if (record.role !== role || record.action !== action) return { rejection: reject('role', 'CAPABILITY_SCOPE_MISMATCH', role + '/' + action), record: null };
  if (record.expected !== expected) return { rejection: reject('role', 'CAPABILITY_OBJECT_MISMATCH'), record: null };
  if (record.used) return { rejection: reject('role', 'CAPABILITY_REPLAYED'), record: null };
  if (!isSafeInt(now)) return { rejection: reject('time', 'CLOCK_INPUT'), record: null };
  if (now < record.from) return { rejection: reject('time', 'CAPABILITY_NOT_YET_VALID'), record: null };
  if (now >= record.until) return { rejection: reject('time', 'CAPABILITY_EXPIRED'), record: null };
  return { rejection: null, record };
}

export interface CustodyCheckpoint {
  fixtureOnly: true;
  objectKey: string;
  planVersion: number;
  generation: number;
  recordCount: number;
  headDigest: string | null;
  seenAt: number;
  revoked: boolean;
  pendingRevocation: boolean;
}

export interface CustodyCallBase {
  expected: CustodyExpectations;
  actor: ActorClaim;
  event: CustodyEvent;
  writerRole: CustodyRole;
  capability: CustodyCapability;
  now: number;
  authority: AuthorityState;
  chain: CustodyChainNode[];
  checkpoint?: CustodyCheckpoint | null;
}

interface PreparedCall { rejection: CustodyRejection | null; record: CapabilityRecord | null; }

function checkCheckpoint(
  checkpoint: CustodyCheckpoint | null | undefined,
  expected: CustodyExpectations,
  authority: AuthorityState,
  chain: CustodyChainNode[],
  now: number,
): CustodyRejection | null {
  if (checkpoint === null || checkpoint === undefined) return reject('stale', 'CHECKPOINT_UNAVAILABLE');
  if (!isPlainRecord(checkpoint) || checkpoint.fixtureOnly !== true) return reject('stale', 'CHECKPOINT_FORMAT');
  const cp = checkpoint as unknown as CustodyCheckpoint;
  const object = expected.object;
  if (cp.objectKey !== objectKeyOf(object) || cp.planVersion !== object.planVersion || cp.generation !== object.generation) {
    return reject('stale', 'CHECKPOINT_OBJECT_MISMATCH');
  }
  if (!isSafeInt(cp.recordCount) || !isSafeInt(cp.seenAt)) return reject('stale', 'CHECKPOINT_FORMAT');
  const head = lastDigest(chain);
  if (cp.recordCount !== chain.length || cp.headDigest !== head) return reject('stale', 'CHECKPOINT_HEAD_MISMATCH');
  if (cp.recordCount !== authority.recordCount || cp.headDigest !== authority.headDigest || cp.seenAt !== authority.seenAt) {
    return reject('stale', 'CHECKPOINT_AUTHORITY_MISMATCH');
  }
  if (cp.revoked !== (authority.state === 'revoked' || authority.sealed)) return reject('stale', 'CHECKPOINT_REVOCATION_MISMATCH');
  if (cp.pendingRevocation !== (authority.pendingRevocation !== null)) return reject('stale', 'CHECKPOINT_PENDING_MISMATCH');
  if (now < cp.seenAt) return reject('time', 'CLOCK_ROLLBACK');
  return null;
}

function prepareCall(input: CustodyCallBase, role: CustodyRole, action: string): PreparedCall {
  const pre = validateExpectations(input.expected);
  if (pre) return { rejection: pre, record: null };
  const actorCheck = checkActor(input.expected, input.actor, role, action);
  if (actorCheck) return { rejection: actorCheck, record: null };
  if (input.writerRole !== role) {
    return { rejection: reject('role', 'WRITER_SEAT_MISMATCH', undefined, role, String(input.writerRole)), record: null };
  }
  const ev = input.event as unknown;
  if (!isPlainRecord(ev) || typeof ev.eventId !== 'string' || ev.eventId.length === 0 || ev.eventId.length > 128
    || !isSafeInt(ev.at)) {
    return { rejection: reject('format', 'EVENT_FORMAT'), record: null };
  }
  const cap = inspectCapability(input.capability, input.expected, role, action, input.now);
  if (cap.rejection) return { rejection: cap.rejection, record: null };
  const chainBad = validateChain(input.chain, input.expected);
  if (chainBad) return { rejection: chainBad, record: null };
  const current = checkCurrent(input.expected, input.authority, input.chain, input.now);
  if (current) return { rejection: current, record: null };
  if (input.checkpoint !== undefined) {
    const checkpointBad = checkCheckpoint(input.checkpoint, input.expected, input.authority, input.chain, input.now);
    if (checkpointBad) return { rejection: checkpointBad, record: null };
  }
  const evTime = checkEventTime(input.now, ev.at as number, input.authority);
  if (evTime) return { rejection: evTime, record: null };
  return { rejection: null, record: cap.record };
}

interface RawFacts { rejection: CustodyRejection | null; length: number; sha256: string; }

function rawFacts(bytes: unknown, label: string): RawFacts {
  if (!(bytes instanceof Uint8Array)) return { rejection: reject('format', 'BYTES_FORMAT', label), length: 0, sha256: '' };
  if (bytes.length > CUSTODY_MAX_BYTES) {
    return { rejection: reject('format', 'BYTE_LIMIT', label + ' ' + String(bytes.length)), length: bytes.length, sha256: '' };
  }
  return { rejection: null, length: bytes.length, sha256: sha256Hex(bytes) };
}

function checkWindow(now: number, from: number, until: number, label: string): CustodyRejection | null {
  if (now < from) return reject('time', label + '_NOT_YET_VALID');
  if (now >= until) return reject('time', label + '_EXPIRED');
  return null;
}

const BOOK_FRONTMATTER_KEYS = ['title', 'doc_type', 'task', 'plan_version', 'baseline', 'seat', 'output_ref', 'content_sha256'];

interface BookFrontMatter { fields: Record<string, string>; body: string; }

function parseTaskBookFrontMatter(text: string): BookFrontMatter | null {
  if (!text.startsWith('---\n')) return null;
  const end = text.indexOf('\n---\n', 4);
  if (end < 0) return null;
  const headerText = text.slice(4, end);
  const body = text.slice(end + 5);
  if (body.trim().length === 0) return null;
  const fields: Record<string, string> = {};
  for (const line of headerText.split('\n')) {
    const idx = line.indexOf(': ');
    if (idx <= 0) return null;
    const key = line.slice(0, idx);
    const value = line.slice(idx + 2);
    if (!BOOK_FRONTMATTER_KEYS.includes(key) || Object.prototype.hasOwnProperty.call(fields, key) || value.length === 0) return null;
    fields[key] = value;
  }
  for (const key of BOOK_FRONTMATTER_KEYS) if (!Object.prototype.hasOwnProperty.call(fields, key)) return null;
  return { fields, body };
}

const OBJECT_KEYS = ['schemaVersion', 'layoutVersion', 'workspaceId', 'project', 'taskId', 'planVersion', 'generation',
  'workspaceRoot', 'commonDir', 'cloneKey', 'projectKey', 'sourceDomain', 'custodyBindingId', 'purpose', 'action', 'scope',
  'authoring', 'base', 'target'];

const PACKAGE_KEYS = ['id', 'title', 'plan_version', 'repo', 'doc_impact', 'authoring'];
const APPROVAL_KEYS = ['approvalId', 'conclusion', 'decisionSha256', 'decisionLen', 'decisionSourceRef', 'authorDigest',
  'objectDigest', 'purpose', 'scope', 'validFrom', 'validUntil'];
const DECISION_KEYS = ['kind', 'approvalId', 'conclusion', 'objectDigest', 'authorDigest', 'validFrom', 'validUntil'];
const ISSUANCE_KEYS = ['issuanceId', 'approvalId', 'approvalDigest', 'decisionDigest', 'objectDigest', 'targetCommit',
  'targetTree', 'b0ManifestDigest', 'r0ProofDigest', 'b0BackupId', 'issueFrom', 'issueUntil'];
// ---------------------------------------------------------------------------
// Operation 1: author declares the exact object bound to originals (A)
// ---------------------------------------------------------------------------

export interface AuthorDeclareInput extends CustodyCallBase {
  claim: CustodyObject;
  packageBytes: Uint8Array;
  bookBytes: Uint8Array;
  authorSourceBytes: Uint8Array;
}

export function authorDeclare(input: AuthorDeclareInput): CustodyResult<{ objectDigest: string; node: CustodyChainNode }> {
  const call = prepareCall(input, 'A', 'author-declare');
  if (call.rejection) return call.rejection;
  const record = call.record as CapabilityRecord;
  const expected = input.expected;
  const o = expected.object;
  if (!hasExactKeys(input.claim, OBJECT_KEYS)) return reject('format', 'OBJECT_FIELDS');
  if (!canonicalEqual(input.claim, o)) return reject('binding', 'OBJECT_BINDING_MISMATCH');
  if (input.chain.length !== 0 || input.authority.state !== 'new') return reject('policy', 'DUPLICATE_AUTHOR_DECLARATION');
  const a = o.authoring;
  const packageRaw = rawFacts(input.packageBytes, 'package');
  if (packageRaw.rejection) return packageRaw.rejection;
  const bookRaw = rawFacts(input.bookBytes, 'book');
  if (bookRaw.rejection) return bookRaw.rejection;
  const sourceRaw = rawFacts(input.authorSourceBytes, 'authorSource');
  if (sourceRaw.rejection) return sourceRaw.rejection;
  if (packageRaw.sha256 !== a.packageSha256 || packageRaw.length !== a.packageLen) return reject('integrity', 'PACKAGE_BYTES_MISMATCH');
  if (bookRaw.sha256 !== a.bookSha256 || bookRaw.length !== a.bookLen) return reject('integrity', 'BOOK_BYTES_MISMATCH');
  if (sourceRaw.sha256 !== a.authorSourceSha256 || sourceRaw.length !== a.authorSourceLen) return reject('integrity', 'AUTHOR_SOURCE_MISMATCH');
  let pkgValue: unknown;
  try { pkgValue = decodeStrictJson(input.packageBytes); } catch (error) { return formatFailure(error); }
  if (!hasExactKeys(pkgValue, PACKAGE_KEYS)) return reject('format', 'PACKAGE_FIELDS');
  const pkg = pkgValue;
  if (pkg.id !== o.taskId || pkg.plan_version !== o.planVersion) return reject('binding', 'PACKAGE_IDENTITY_MISMATCH');
  if (typeof pkg.title !== 'string' || pkg.title.length === 0) return reject('format', 'PACKAGE_TITLE');
  if (!isPlainRecord(pkg.repo) || !canonicalEqual(Object.keys(pkg.repo), ['head']) || pkg.repo.head !== o.base.commit) {
    return reject('binding', 'PACKAGE_BASE_MISMATCH');
  }
  if (!isPlainRecord(pkg.doc_impact) || typeof pkg.doc_impact.note !== 'string' || pkg.doc_impact.note.length === 0) {
    return reject('binding', 'PACKAGE_DOC_IMPACT');
  }
  if (!hasExactKeys(pkg.authoring, ['seat', 'output_ref', 'content_sha256'])) return reject('format', 'PACKAGE_AUTHORING');
  const pa = pkg.authoring;
  if (pa.seat !== 'Astra') return reject('binding', 'SEAT_MISMATCH', undefined, 'Astra', String(pa.seat));
  if (pa.output_ref !== a.outputRef) return reject('binding', 'OUTPUT_REF_MISMATCH');
  if (typeof pa.content_sha256 !== 'string' || !HEX64.test(pa.content_sha256)) return reject('format', 'PACKAGE_CONTENT_SHA');
  let computedProjection: string;
  try {
    const projection = { ...pkg, authoring: withoutKey(pa, 'content_sha256') };
    computedProjection = sha256Hex(Buffer.from(encodeCanonical(projection), 'utf8'));
  } catch (error) { return formatFailure(error); }
  if (computedProjection !== a.canonicalPackageSha256 || pa.content_sha256 !== a.canonicalPackageSha256) {
    return reject('binding', 'CANONICAL_PACKAGE_MISMATCH', undefined, computedProjection, a.canonicalPackageSha256);
  }
  let bookText: string;
  try { bookText = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input.bookBytes); } catch { return reject('format', 'INVALID_UTF8'); }
  const fm = parseTaskBookFrontMatter(bookText);
  if (fm === null) return reject('binding', 'BOOK_FRONTMATTER_INVALID');
  const wanted: Record<string, string> = {
    doc_type: 'task',
    task: o.taskId,
    plan_version: String(o.planVersion),
    baseline: o.base.commit,
    seat: 'Astra',
    output_ref: a.outputRef,
    content_sha256: a.canonicalPackageSha256,
  };
  for (const key of Object.keys(wanted)) {
    if (fm.fields[key] !== wanted[key]) return reject('binding', 'BOOK_FRONTMATTER_MISMATCH', key, wanted[key], fm.fields[key]);
  }
  if (gitBlobOid(input.packageBytes) !== o.target.taskBlobOid || gitBlobOid(input.packageBytes) !== expected.target.task.blobOid) {
    return reject('integrity', 'TASK_BLOB_MISMATCH');
  }
  if (gitBlobOid(input.bookBytes) !== o.target.bookBlobOid || gitBlobOid(input.bookBytes) !== expected.target.book.blobOid) {
    return reject('integrity', 'BOOK_BLOB_MISMATCH');
  }
  const payload = copyViaCanonical(o.authoring) as unknown as Record<string, unknown>;
  const base: Omit<CustodyChainNode, 'digest'> = {
    schemaVersion: 1,
    layoutVersion: 1,
    kind: 'custody-chain-node',
    objectDigest: expected.objectDigest,
    eventId: input.event.eventId,
    seq: 1,
    prevDigest: null,
    principal: expected.principals.A,
    role: 'A',
    action: 'author-declare',
    at: input.event.at,
    payload,
  };
  const node = buildNode(base);
  record.used = true;
  return { ok: true, fixtureOnly: true, objectDigest: expected.objectDigest, node };
}

// ---------------------------------------------------------------------------
// Operation 2: the accountable decider records explicit consent (P)
// ---------------------------------------------------------------------------

export interface ApproveDecisionInput extends CustodyCallBase {
  claim: ApprovalPayload;
  decisionBytes: Uint8Array;
}

export function approveDecision(input: ApproveDecisionInput): CustodyResult<{ node: CustodyChainNode; approvalDigest: string }> {
  const call = prepareCall(input, 'P', 'decide-approval');
  if (call.rejection) return call.rejection;
  const record = call.record as CapabilityRecord;
  const expected = input.expected;
  const chain = input.chain;
  if (input.authority.pendingRevocation !== null) return reject('revocation', 'REVOCATION_PENDING');
  if (input.authority.sealed || chain.some((n) => n.action === 'revoke-approval' || n.action === 'revoke-issuance')) {
    return reject('revocation', 'VERSION_SEALED');
  }
  if (input.authority.state !== 'author-declared' || chain.length !== 1) return reject('policy', 'APPROVAL_STATE');
  if (!hasExactKeys(input.claim, APPROVAL_KEYS)) return reject('format', 'APPROVAL_FIELDS');
  const c = input.claim;
  const d = expected.decision;
  const o = expected.object;
  if (c.approvalId !== d.approvalId || c.decisionSha256 !== d.textSha256 || c.decisionLen !== d.textLen
    || c.decisionSourceRef !== d.sourceRef || c.validFrom !== d.validFrom || c.validUntil !== d.validUntil
    || c.purpose !== o.purpose || !canonicalEqual(c.scope, o.scope)
    || c.objectDigest !== expected.objectDigest || c.authorDigest !== chain[0].digest) {
    return reject('binding', 'APPROVAL_BINDING_MISMATCH');
  }
  if (c.conclusion !== 'approve') return reject('policy', 'DECISION_REJECTED', 'explicit consent required');
  const raw = rawFacts(input.decisionBytes, 'decision');
  if (raw.rejection) return raw.rejection;
  if (raw.sha256 !== c.decisionSha256 || raw.length !== c.decisionLen) return reject('integrity', 'DECISION_BYTES_MISMATCH');
  let doc: unknown;
  try { doc = decodeCanonicalJson(input.decisionBytes); } catch (error) { return formatFailure(error); }
  if (!hasExactKeys(doc, DECISION_KEYS)) return reject('binding', 'DECISION_DOCUMENT_MISMATCH');
  const dd = doc;
  if (dd.kind !== 'pf-layout-03-decision' || dd.approvalId !== c.approvalId || dd.conclusion !== c.conclusion
    || dd.objectDigest !== c.objectDigest || dd.authorDigest !== c.authorDigest
    || dd.validFrom !== c.validFrom || dd.validUntil !== c.validUntil) {
    return reject('binding', 'DECISION_DOCUMENT_MISMATCH');
  }
  const timeBad = checkWindow(input.now, d.validFrom, d.validUntil, 'APPROVAL');
  if (timeBad) return timeBad;
  if (input.event.at < d.validFrom || input.event.at >= d.validUntil) return reject('time', 'APPROVAL_EXPIRED');
  const base: Omit<CustodyChainNode, 'digest'> = {
    schemaVersion: 1,
    layoutVersion: 1,
    kind: 'custody-chain-node',
    objectDigest: expected.objectDigest,
    eventId: input.event.eventId,
    seq: 2,
    prevDigest: chain[0].digest,
    principal: expected.principals.P,
    role: 'P',
    action: 'decide-approval',
    at: input.event.at,
    payload: copyViaCanonical(c) as unknown as Record<string, unknown>,
  };
  const node = buildNode(base);
  record.used = true;
  return { ok: true, fixtureOnly: true, node, approvalDigest: node.digest };
}

// ---------------------------------------------------------------------------
// Operation 3: the issuer records the unique simulated issuance (L)
// ---------------------------------------------------------------------------

export interface IssueVersionInput extends CustodyCallBase {
  claim: IssuancePayload;
  evidence: {
    B0?: { manifest: BackupManifest } | null;
    R0?: { proof: RestoreProof } | null;
  };
}

export function issueVersion(input: IssueVersionInput): CustodyResult<{ node: CustodyChainNode; issuanceDigest: string }> {
  const call = prepareCall(input, 'L', 'issue-version');
  if (call.rejection) return call.rejection;
  const record = call.record as CapabilityRecord;
  const expected = input.expected;
  const chain = input.chain;
  const authority = input.authority;
  if (authority.pendingRevocation !== null) return reject('revocation', 'REVOCATION_PENDING');
  if (authority.sealed || authority.revokedApprovalIds.length > 0 || authority.revokedIssuanceIds.length > 0
    || chain.some((n) => n.action === 'revoke-approval' || n.action === 'revoke-issuance')) {
    return reject('revocation', 'VERSION_SEALED');
  }
  if (authority.state === 'issued' || chain.some((n) => n.action === 'issue-version')) return reject('policy', 'ISSUANCE_ALREADY_EXISTS');
  if (authority.state !== 'approved' || chain.length !== 2) return reject('policy', 'ISSUANCE_PRECONDITION');
  if (!hasExactKeys(input.claim, ISSUANCE_KEYS)) return reject('format', 'ISSUANCE_FIELDS');
  const c = input.claim;
  const o = expected.object;
  const approval = nodePayload<Record<string, unknown>>(chain[1]);
  if (c.issuanceId !== expected.issuance.issuanceId || c.approvalId !== expected.decision.approvalId
    || c.approvalDigest !== chain[1].digest || c.decisionDigest !== expected.decision.textSha256
    || c.objectDigest !== expected.objectDigest || c.targetCommit !== o.target.commit || c.targetTree !== o.target.tree
    || c.issueFrom !== expected.issuance.from || c.issueUntil !== expected.issuance.until
    || c.b0BackupId !== expected.custody.backupIds.B0) {
    return reject('binding', 'ISSUANCE_BINDING_MISMATCH');
  }
  if (approval.conclusion !== 'approve') return reject('policy', 'APPROVAL_NOT_CONSENTED');
  const w1 = checkWindow(input.now, expected.decision.validFrom, expected.decision.validUntil, 'APPROVAL');
  if (w1) return w1;
  const w2 = checkWindow(input.now, expected.issuance.from, expected.issuance.until, 'ISSUANCE');
  if (w2) return w2;
  if (input.event.at < expected.issuance.from || input.event.at >= expected.issuance.until) return reject('time', 'ISSUANCE_TIME_WINDOW');
  const b0 = input.evidence?.B0?.manifest;
  const r0 = input.evidence?.R0?.proof;
  if (!b0) return reject('custody', 'ISSUE_CUSTODY_MISSING');
  const mb = validateManifestShape(b0, expected);
  if (mb) return mb;
  if (b0.stage !== 'B0' || b0.chainHead.seq !== 2 || b0.chainHead.digest !== chain[1].digest) return reject('custody', 'ISSUE_CUSTODY_MISMATCH');
  if (authority.custody.B0 === null || authority.custody.B0.manifestDigest !== b0.digest || authority.custody.B0.backupId !== b0.backupId) {
    return reject('stale', 'CUSTODY_NOT_REGISTERED');
  }
  if (c.b0ManifestDigest !== b0.digest) return reject('binding', 'ISSUANCE_BINDING_MISMATCH', 'b0ManifestDigest');
  if (!r0) return reject('recovery', 'ISSUE_REHEARSAL_MISSING');
  const pb = validateProofShape(r0, expected);
  if (pb) return pb;
  if (r0.backupId !== b0.backupId || r0.manifestDigest !== b0.digest || r0.snapshotHead.seq !== 2
    || r0.snapshotHead.digest !== chain[1].digest || !canonicalEqual(r0.checkedItems, b0.items)) {
    return reject('recovery', 'ISSUE_REHEARSAL_MISMATCH');
  }
  if (authority.rehearsals.R0 === null || authority.rehearsals.R0.proofDigest !== r0.digest || authority.rehearsals.R0.proofId !== r0.proofId) {
    return reject('stale', 'REHEARSAL_NOT_REGISTERED');
  }
  if (c.r0ProofDigest !== r0.digest) return reject('binding', 'ISSUANCE_BINDING_MISMATCH', 'r0ProofDigest');
  const base: Omit<CustodyChainNode, 'digest'> = {
    schemaVersion: 1,
    layoutVersion: 1,
    kind: 'custody-chain-node',
    objectDigest: expected.objectDigest,
    eventId: input.event.eventId,
    seq: 3,
    prevDigest: chain[1].digest,
    principal: expected.principals.L,
    role: 'L',
    action: 'issue-version',
    at: input.event.at,
    payload: copyViaCanonical(c) as unknown as Record<string, unknown>,
  };
  const node = buildNode(base);
  record.used = true;
  return { ok: true, fixtureOnly: true, node, issuanceDigest: node.digest };
}


// ---------------------------------------------------------------------------
// Custody manifest and restore proof shape validation
// ---------------------------------------------------------------------------

const MANIFEST_KEYS = ['schemaVersion', 'layoutVersion', 'kind', 'backupId', 'custodian', 'location', 'domain',
  'objectDigest', 'objectKey', 'planVersion', 'generation', 'stage', 'backupAt', 'retentionUntil', 'rehearsalUntil',
  'chainHead', 'items', 'gitRefs', 'originals', 'unarchivedFailures', 'ledgerConsistency', 'exclusions', 'digest'];
const MANIFEST_HEADER_KEYS = MANIFEST_KEYS.filter((key) => key !== 'items' && key !== 'digest');
const PROOF_KEYS = ['schemaVersion', 'layoutVersion', 'kind', 'proofId', 'verifier', 'backupId', 'manifestDigest',
  'objectDigest', 'snapshotHead', 'source', 'restoreInstanceId', 'startedAt', 'endedAt', 'rereadManifestDigest',
  'checkedItems', 'result', 'digest'];
const ITEM_KEYS = ['name', 'kind', 'length', 'sha256'];

function validateManifestShape(manifest: unknown, expected: CustodyExpectations): CustodyRejection | null {
  if (!isPlainRecord(manifest) || !hasExactKeys(manifest, MANIFEST_KEYS)) return reject('custody', 'MANIFEST_FORMAT');
  const m = manifest as unknown as BackupManifest;
  if (m.schemaVersion !== 1 || m.layoutVersion !== 1 || m.kind !== 'custody-backup-manifest') return reject('custody', 'MANIFEST_VERSION');
  if (m.stage !== 'B0' && m.stage !== 'B1' && m.stage !== 'B2') return reject('custody', 'MANIFEST_STAGE');
  if (m.objectDigest !== expected.objectDigest) return reject('binding', 'MANIFEST_OBJECT_MISMATCH');
  if (!isPlainRecord(m.objectKey) || m.objectKey.workspaceId !== expected.object.workspaceId
    || m.objectKey.project !== expected.object.project || m.objectKey.taskId !== expected.object.taskId) {
    return reject('binding', 'MANIFEST_OBJECT_KEY_MISMATCH');
  }
  if (m.planVersion !== expected.object.planVersion || m.generation !== expected.object.generation) {
    return reject('binding', 'MANIFEST_VERSION_MISMATCH');
  }
  if (m.custodian !== expected.principals.K) return reject('role', 'MANIFEST_CUSTODIAN');
  if (m.location !== expected.custody.location || m.domain !== expected.custody.domain) return reject('binding', 'MANIFEST_LOCATION_MISMATCH');
  if (m.backupId !== expected.custody.backupIds[m.stage]) return reject('binding', 'MANIFEST_BACKUP_ID');
  if (!Array.isArray(m.items)) return reject('custody', 'MANIFEST_ITEMS');
  if (m.items.length > CUSTODY_MAX_SNAPSHOT_ITEMS) return reject('custody', 'MANIFEST_ITEM_LIMIT');
  let total = 0;
  let prevName: string | null = null;
  const seen = new Set<string>();
  for (const item of m.items) {
    if (!hasExactKeys(item, ITEM_KEYS)) return reject('custody', 'MANIFEST_ITEM_FORMAT');
    const it = item as unknown as CustodyManifestItem;
    if (typeof it.name !== 'string' || it.name.length === 0 || typeof it.kind !== 'string' || it.kind.length === 0
      || !isSafeInt(it.length) || it.length < 0 || typeof it.sha256 !== 'string' || !HEX64.test(it.sha256)) {
      return reject('custody', 'MANIFEST_ITEM_FORMAT');
    }
    if (seen.has(it.name)) return reject('custody', 'MANIFEST_ITEM_DUPLICATE', it.name);
    seen.add(it.name);
    if (prevName !== null && it.name < prevName) return reject('custody', 'MANIFEST_ITEM_ORDER');
    prevName = it.name;
    total += it.length;
  }
  if (total > CUSTODY_MAX_SNAPSHOT_BYTES) return reject('custody', 'MANIFEST_TOTAL_LIMIT');
  const specNames = manifestItemSpec(m.stage).map((entry) => entry.name);
  if (!canonicalEqual(m.items.map((entry) => entry.name), specNames)) return reject('custody', 'MANIFEST_ITEM_SET');
  if (!Array.isArray(m.gitRefs) || !canonicalEqual(m.gitRefs, [expected.object.base.commit, expected.object.target.commit])) {
    return reject('custody', 'MANIFEST_GIT_REFS');
  }
  if (!Array.isArray(m.originals) || !Array.isArray(m.unarchivedFailures) || m.unarchivedFailures.length !== 0) {
    return reject('custody', 'MANIFEST_ORIGINALS');
  }
  if (!isPlainRecord(m.chainHead) || !isPlainRecord(m.ledgerConsistency) || !isSafeInt(m.chainHead.seq)
    || typeof m.chainHead.digest !== 'string' || m.chainHead.seq < 1) {
    return reject('custody', 'MANIFEST_HEAD_FORMAT');
  }
  if (m.chainHead.seq !== m.ledgerConsistency.seq || m.chainHead.digest !== m.ledgerConsistency.head) {
    return reject('custody', 'MANIFEST_LEDGER_MISMATCH');
  }
  if (!canonicalEqual(m.exclusions, CUSTODY_MANIFEST_EXCLUSIONS)) return reject('custody', 'MANIFEST_EXCLUSIONS');
  if (!isSafeInt(m.backupAt) || !isSafeInt(m.retentionUntil) || !isSafeInt(m.rehearsalUntil)) return reject('custody', 'MANIFEST_TIME');
  if (m.backupAt < expected.windows.backup.from || m.backupAt >= expected.windows.backup.until) return reject('time', 'MANIFEST_BACKUP_WINDOW');
  if (m.retentionUntil !== expected.windows.retentionUntil || m.rehearsalUntil !== expected.windows.rehearsalDeadline) {
    return reject('binding', 'MANIFEST_WINDOW_BINDING');
  }
  let recomputed: string;
  try { recomputed = manifestDigestOf(m); } catch (error) { return formatFailure(error); }
  if (recomputed !== m.digest) return reject('integrity', 'MANIFEST_DIGEST_MISMATCH', undefined, recomputed, String(m.digest));
  return null;
}

function validateProofShape(proof: unknown, expected: CustodyExpectations): CustodyRejection | null {
  if (!isPlainRecord(proof) || !hasExactKeys(proof, PROOF_KEYS)) return reject('recovery', 'PROOF_FORMAT');
  const p = proof as unknown as RestoreProof;
  if (p.schemaVersion !== 1 || p.layoutVersion !== 1 || p.kind !== 'custody-restore-proof') return reject('recovery', 'PROOF_VERSION');
  if (p.verifier !== expected.principals.V) return reject('recovery', 'PROOF_VERIFIER');
  if (p.objectDigest !== expected.objectDigest) return reject('recovery', 'PROOF_OBJECT_MISMATCH');
  if (p.source !== 'isolated-backup') return reject('recovery', 'PROOF_SOURCE');
  if (p.result !== 'success') return reject('recovery', 'PROOF_RESULT');
  if (!isPlainRecord(p.snapshotHead) || !isSafeInt(p.snapshotHead.seq) || typeof p.snapshotHead.digest !== 'string') {
    return reject('recovery', 'PROOF_HEAD');
  }
  if (!Array.isArray(p.checkedItems)) return reject('recovery', 'PROOF_ITEMS');
  if (!isSafeInt(p.startedAt) || !isSafeInt(p.endedAt) || p.startedAt > p.endedAt) return reject('recovery', 'PROOF_TIME');
  if (typeof p.rereadManifestDigest !== 'string' || p.rereadManifestDigest !== p.manifestDigest) return reject('recovery', 'PROOF_REREAD');
  let recomputed: string;
  try { recomputed = restoreProofDigestOf(p); } catch (error) { return formatFailure(error); }
  if (recomputed !== p.digest) return reject('integrity', 'PROOF_DIGEST_MISMATCH', undefined, recomputed, String(p.digest));
  return null;
}

// ---------------------------------------------------------------------------
// Operation 4: custodian writes an out-of-chain backup manifest (K)
// ---------------------------------------------------------------------------

export interface BackupItemInput { name: string; kind: string; bytes: Uint8Array; }

export interface CreateBackupManifestInput extends CustodyCallBase {
  header: Omit<BackupManifestClaim, 'items'>;
  items: BackupItemInput[];
}

function checkManifestItemContent(
  name: string,
  bytes: Uint8Array,
  digestHex: string,
  expected: CustodyExpectations,
  chain: CustodyChainNode[],
  authority: AuthorityState,
): CustodyRejection | null {
  const a = expected.object.authoring;
  const needDigest = (wantSha: string, wantLen: number): CustodyRejection | null => {
    if (digestHex !== wantSha || bytes.length !== wantLen) return reject('integrity', 'MANIFEST_ITEM_CONTENT', name);
    return null;
  };
  const needCanonicalEqual = (want: unknown): CustodyRejection | null => {
    try {
      const value = decodeCanonicalJson(bytes);
      if (!canonicalEqual(value, want)) return reject('integrity', 'MANIFEST_ITEM_CONTENT', name);
      return null;
    } catch (error) { return formatFailure(error); }
  };
  switch (name) {
    case 'original/package': return needDigest(a.packageSha256, a.packageLen);
    case 'original/book': return needDigest(a.bookSha256, a.bookLen);
    case 'original/author-source': return needDigest(a.authorSourceSha256, a.authorSourceLen);
    case 'original/decision': return needDigest(expected.decision.textSha256, expected.decision.textLen);
    case 'record/author': return needCanonicalEqual(chain[0]);
    case 'record/approval': return needCanonicalEqual(chain[1]);
    case 'record/issuance': return needCanonicalEqual(chain[2]);
    case 'record/revocation': return needCanonicalEqual(chain[chain.length - 1]);
    case 'observation/target': return needCanonicalEqual(expected.target);
    case 'original/revocation': {
      const last = chain[chain.length - 1];
      const rev = nodePayload<Record<string, unknown>>(last);
      if (typeof rev.revocationOriginalSha256 !== 'string' || !isSafeInt(rev.revocationOriginalLen)) {
        return reject('integrity', 'MANIFEST_ITEM_CONTENT', name);
      }
      return needDigest(rev.revocationOriginalSha256, rev.revocationOriginalLen);
    }
    case 'manifest/b0': {
      const ref = authority.custody.B0;
      if (ref === null) return reject('custody', 'MANIFEST_PREVIOUS_MISSING', name);
      try {
        const decoded = decodeCanonicalJson(bytes);
        const shape = validateManifestShape(decoded, expected);
        if (shape) return shape;
        if (!isPlainRecord(decoded) || decoded.digest !== ref.manifestDigest || decoded.backupId !== ref.backupId) {
          return reject('integrity', 'MANIFEST_ITEM_CONTENT', name);
        }
        return null;
      } catch (error) { return formatFailure(error); }
    }
    case 'manifest/b1': {
      const ref = authority.custody.B1;
      if (ref === null) return reject('custody', 'MANIFEST_PREVIOUS_MISSING', name);
      try {
        const decoded = decodeCanonicalJson(bytes);
        const shape = validateManifestShape(decoded, expected);
        if (shape) return shape;
        if (!isPlainRecord(decoded) || decoded.digest !== ref.manifestDigest || decoded.backupId !== ref.backupId) {
          return reject('integrity', 'MANIFEST_ITEM_CONTENT', name);
        }
        return null;
      } catch (error) { return formatFailure(error); }
    }
    case 'proof/r0': {
      const ref = authority.rehearsals.R0;
      if (ref === null) return reject('recovery', 'MANIFEST_PREVIOUS_MISSING', name);
      try {
        const decoded = decodeCanonicalJson(bytes);
        const shape = validateProofShape(decoded, expected);
        if (shape) return shape;
        if (!isPlainRecord(decoded) || decoded.digest !== ref.proofDigest || decoded.backupId !== ref.backupId
          || decoded.manifestDigest !== ref.manifestDigest) {
          return reject('integrity', 'MANIFEST_ITEM_CONTENT', name);
        }
        return null;
      } catch (error) { return formatFailure(error); }
    }
    case 'proof/r1': {
      const ref = authority.rehearsals.R1;
      if (ref === null) return reject('recovery', 'MANIFEST_PREVIOUS_MISSING', name);
      try {
        const decoded = decodeCanonicalJson(bytes);
        const shape = validateProofShape(decoded, expected);
        if (shape) return shape;
        if (!isPlainRecord(decoded) || decoded.digest !== ref.proofDigest || decoded.backupId !== ref.backupId
          || decoded.manifestDigest !== ref.manifestDigest) {
          return reject('integrity', 'MANIFEST_ITEM_CONTENT', name);
        }
        return null;
      } catch (error) { return formatFailure(error); }
    }
    default:
      return reject('custody', 'MANIFEST_ITEM_UNEXPECTED', name);
  }
}

export function createBackupManifest(input: CreateBackupManifestInput): CustodyResult<{ manifest: BackupManifest; manifestDigest: string }> {
  const call = prepareCall(input, 'K', 'backup-snapshot');
  if (call.rejection) return call.rejection;
  const record = call.record as CapabilityRecord;
  const expected = input.expected;
  const chain = input.chain;
  const authority = input.authority;
  const o = expected.object;
  if (!isPlainRecord(input.header) || !hasExactKeys(input.header, MANIFEST_HEADER_KEYS)) {
    return reject('format', 'MANIFEST_HEADER_FIELDS');
  }
  const h = input.header;
  const stage = h.stage;
  if (stage !== 'B0' && stage !== 'B1' && stage !== 'B2') return reject('format', 'MANIFEST_STAGE');
  const revoked = authority.sealed || chain.some((n) => n.action === 'revoke-approval' || n.action === 'revoke-issuance');
  if (revoked && stage !== 'B2') return reject('revocation', 'VERSION_SEALED');
  if (authority.pendingRevocation !== null) return reject('revocation', 'REVOCATION_PENDING');
  if (stage === 'B0' && (chain.length !== 2 || authority.state !== 'approved')) return reject('policy', 'BACKUP_STAGE_PRECONDITION');
  if (stage === 'B1' && (chain.length !== 3 || authority.state !== 'issued'
    || authority.rehearsals.R0 === null || authority.custody.B0 === null)) {
    return reject('policy', 'BACKUP_STAGE_PRECONDITION');
  }
  if (stage === 'B2' && (chain.length !== 4 || authority.state !== 'revoked'
    || authority.rehearsals.R0 === null || authority.rehearsals.R1 === null
    || authority.custody.B0 === null || authority.custody.B1 === null)) {
    return reject('policy', 'BACKUP_STAGE_PRECONDITION');
  }
  if (h.schemaVersion !== 1 || h.layoutVersion !== 1 || h.kind !== 'custody-backup-manifest') return reject('binding', 'MANIFEST_VERSION');
  if (h.backupId !== expected.custody.backupIds[stage]) return reject('binding', 'MANIFEST_BACKUP_ID');
  if (h.custodian !== expected.principals.K) return reject('role', 'MANIFEST_CUSTODIAN');
  if (h.location !== expected.custody.location || h.domain !== expected.custody.domain) return reject('binding', 'MANIFEST_LOCATION_MISMATCH');
  if (h.objectDigest !== expected.objectDigest) return reject('binding', 'MANIFEST_OBJECT_MISMATCH');
  if (!isPlainRecord(h.objectKey) || h.objectKey.workspaceId !== o.workspaceId || h.objectKey.project !== o.project
    || h.objectKey.taskId !== o.taskId) {
    return reject('binding', 'MANIFEST_OBJECT_KEY_MISMATCH');
  }
  if (h.planVersion !== o.planVersion || h.generation !== o.generation) return reject('binding', 'MANIFEST_VERSION_MISMATCH');
  if (!isSafeInt(h.backupAt) || h.backupAt < expected.windows.backup.from || h.backupAt >= expected.windows.backup.until) {
    return reject('time', 'MANIFEST_BACKUP_WINDOW');
  }
  if (h.backupAt > input.now) return reject('time', 'TIME_IN_FUTURE');
  if (h.retentionUntil !== expected.windows.retentionUntil || h.rehearsalUntil !== expected.windows.rehearsalDeadline) {
    return reject('binding', 'MANIFEST_WINDOW_BINDING');
  }
  const head = { seq: chain.length, digest: lastDigest(chain) };
  if (!isPlainRecord(h.chainHead) || h.chainHead.seq !== head.seq || h.chainHead.digest !== head.digest) {
    return reject('stale', 'MANIFEST_HEAD_MISMATCH');
  }
  if (!isPlainRecord(h.ledgerConsistency) || h.ledgerConsistency.seq !== head.seq || h.ledgerConsistency.head !== head.digest) {
    return reject('binding', 'MANIFEST_LEDGER_MISMATCH');
  }
  if (!Array.isArray(h.gitRefs) || !canonicalEqual(h.gitRefs, [o.base.commit, o.target.commit])) return reject('binding', 'MANIFEST_GIT_REFS');
  if (!Array.isArray(h.unarchivedFailures) || h.unarchivedFailures.length !== 0) return reject('binding', 'MANIFEST_FAILURES');
  if (!canonicalEqual(h.exclusions, CUSTODY_MANIFEST_EXCLUSIONS)) return reject('binding', 'MANIFEST_EXCLUSIONS');
  const spec = manifestItemSpec(stage);
  const specMap = new Map(spec.map((entry) => [entry.name, entry.kind]));
  if (!Array.isArray(input.items)) return reject('format', 'MANIFEST_ITEMS_FORMAT');
  if (input.items.length > CUSTODY_MAX_SNAPSHOT_ITEMS) return reject('custody', 'MANIFEST_ITEM_LIMIT');
  const provided = new Map<string, BackupItemInput>();
  let total = 0;
  for (const raw of input.items) {
    if (!isPlainRecord(raw) || typeof raw.name !== 'string' || typeof raw.kind !== 'string' || !(raw.bytes instanceof Uint8Array)) {
      return reject('format', 'MANIFEST_ITEM_FORMAT');
    }
    if (provided.has(raw.name)) return reject('custody', 'MANIFEST_ITEM_DUPLICATE', raw.name);
    if (!specMap.has(raw.name)) return reject('custody', 'MANIFEST_ITEM_UNEXPECTED', raw.name);
    if (specMap.get(raw.name) !== raw.kind) return reject('custody', 'MANIFEST_ITEM_KIND', raw.name);
    if (raw.bytes.length > CUSTODY_MAX_BYTES) return reject('custody', 'MANIFEST_ITEM_LIMIT', raw.name);
    provided.set(raw.name, raw);
    total += raw.bytes.length;
  }
  if (total > CUSTODY_MAX_SNAPSHOT_BYTES) return reject('custody', 'MANIFEST_TOTAL_LIMIT');
  for (const entry of spec) if (!provided.has(entry.name)) return reject('custody', 'MANIFEST_ITEM_MISSING', entry.name);
  const items: CustodyManifestItem[] = [];
  for (const entry of spec) {
    const raw = provided.get(entry.name) as BackupItemInput;
    const digestHex = sha256Hex(raw.bytes);
    items.push({ name: entry.name, kind: entry.kind, length: raw.bytes.length, sha256: digestHex });
    const bad = checkManifestItemContent(entry.name, raw.bytes, digestHex, expected, chain, authority);
    if (bad) return bad;
  }
  const originals = items.filter((item) => item.name.startsWith('original/')).map((item) => item.name);
  if (!Array.isArray(h.originals) || !canonicalEqual(h.originals, originals)) return reject('binding', 'MANIFEST_ORIGINALS');
  let claim: BackupManifestClaim;
  let digest: string;
  try {
    claim = { ...(h as unknown as Omit<BackupManifestClaim, 'items'>), items };
    digest = manifestDigestOf(claim);
  } catch (error) { return formatFailure(error); }
  const manifest: BackupManifest = { ...claim, digest };
  record.used = true;
  return { ok: true, fixtureOnly: true, manifest, manifestDigest: digest };
}

// ---------------------------------------------------------------------------
// Operation 5: fresh-instance restore verification (V)
// ---------------------------------------------------------------------------

export interface VerifyRestoreInput extends CustodyCallBase {
  stage: CustodyProofStage;
  proofId: string;
  restoreInstanceId: string;
  source: 'isolated-backup';
  startedAt: number;
  endedAt: number;
  mainIsolated: boolean;
  freshRestoreRoot: boolean;
  manifest: BackupManifest;
  manifestBytes: Uint8Array;
  actualItems: CustodyManifestItem[];
  rereadManifestDigest: string;
}

export interface CustodyRestoreFailureRecord {
  fixtureOnly: true;
  result: 'failure';
  recordedInLedger: false;
  stage: CustodyStage;
  code: string;
  detail?: string;
}

export function describeRestoreFailure(rejection: CustodyRejection): CustodyRestoreFailureRecord {
  const out: CustodyRestoreFailureRecord = {
    fixtureOnly: true,
    result: 'failure',
    recordedInLedger: false,
    stage: rejection.stage,
    code: rejection.code,
  };
  if (rejection.detail !== undefined) out.detail = rejection.detail;
  return out;
}

export function verifyRestore(input: VerifyRestoreInput): CustodyResult<{ proof: RestoreProof; proofDigest: string }> {
  const call = prepareCall(input, 'V', 'verify-restore');
  if (call.rejection) return call.rejection;
  const record = call.record as CapabilityRecord;
  const expected = input.expected;
  const chain = input.chain;
  const authority = input.authority;
  const stage = input.stage;
  if (stage !== 'R0' && stage !== 'R1' && stage !== 'R2') return reject('format', 'PROOF_STAGE');
  const backupStage: CustodyBackupStage = stage === 'R0' ? 'B0' : stage === 'R1' ? 'B1' : 'B2';
  if (input.proofId !== expected.custody.proofIds[stage]) return reject('binding', 'PROOF_ID_MISMATCH');
  if (typeof input.restoreInstanceId !== 'string' || !ID_SLOT.test(input.restoreInstanceId)) return reject('format', 'RESTORE_INSTANCE_ID');
  if (input.source !== 'isolated-backup') return reject('recovery', 'RESTORE_SOURCE_UNTRUSTED');
  if (input.mainIsolated !== true) return reject('recovery', 'RESTORE_SOURCE_NOT_ISOLATED');
  if (input.freshRestoreRoot !== true) return reject('recovery', 'RESTORE_ROOT_NOT_FRESH');
  if ((authority.restoreInstanceIds ?? []).includes(input.restoreInstanceId)) return reject('recovery', 'RESTORE_INSTANCE_REUSED');
  if (authority.rehearsals[stage] !== null) return reject('policy', 'REHEARSAL_ALREADY_REGISTERED');
  if (backupStage === 'B0' && (chain.length !== 2 || authority.state !== 'approved')) return reject('policy', 'RESTORE_STAGE_PRECONDITION');
  if (backupStage === 'B1' && (chain.length !== 3 || authority.state !== 'issued')) return reject('policy', 'RESTORE_STAGE_PRECONDITION');
  if (backupStage === 'B2' && (chain.length !== 4 || authority.state !== 'revoked')) return reject('policy', 'RESTORE_STAGE_PRECONDITION');
  if (!isSafeInt(input.startedAt) || !isSafeInt(input.endedAt) || input.startedAt > input.endedAt || input.endedAt > input.now) {
    return reject('time', 'RESTORE_WINDOW');
  }
  const rw = expected.windows.rehearsal;
  if (input.startedAt < rw.from || input.endedAt >= rw.until) return reject('time', 'RESTORE_WINDOW');
  const raw = rawFacts(input.manifestBytes, 'manifest');
  if (raw.rejection) return raw.rejection;
  let decodedManifest: unknown;
  try { decodedManifest = decodeCanonicalJson(input.manifestBytes); } catch (error) { return formatFailure(error); }
  if (!canonicalEqual(decodedManifest, input.manifest)) return reject('recovery', 'MANIFEST_BYTES_MISMATCH');
  const shape = validateManifestShape(input.manifest, expected);
  if (shape) return shape;
  const m = input.manifest;
  if (m.stage !== backupStage) return reject('recovery', 'RESTORE_STAGE_MISMATCH');
  const ref = authority.custody[backupStage];
  if (ref === null || ref.manifestDigest !== m.digest || ref.backupId !== m.backupId) return reject('stale', 'CUSTODY_NOT_REGISTERED');
  // The manifest digest is the domain-separated digest of the canonical claim
  // (validateManifestShape already recomputes it); it is not the raw byte hash.
  if (input.rereadManifestDigest !== m.digest) return reject('recovery', 'REREAD_MANIFEST_MISMATCH');
  if (m.chainHead.seq !== chain.length || m.chainHead.digest !== lastDigest(chain)) return reject('stale', 'RESTORE_HEAD_MISMATCH');
  if (!Array.isArray(input.actualItems)) return reject('recovery', 'RESTORE_ITEMS_FORMAT');
  const byName = new Map<string, CustodyManifestItem>();
  for (const item of input.actualItems) {
    if (!hasExactKeys(item, ITEM_KEYS)) return reject('format', 'RESTORE_ITEMS_FORMAT');
    const it = item as unknown as CustodyManifestItem;
    if (byName.has(it.name)) return reject('recovery', 'RESTORE_ITEM_MISMATCH', it.name);
    byName.set(it.name, it);
  }
  for (const want of m.items) {
    const got = byName.get(want.name);
    if (got === undefined) return reject('recovery', 'RESTORE_ITEM_MISSING', want.name);
    if (got.kind !== want.kind || got.length !== want.length || got.sha256 !== want.sha256) {
      return reject('recovery', 'RESTORE_ITEM_MISMATCH', want.name);
    }
    byName.delete(want.name);
  }
  const extras = [...byName.keys()].sort();
  if (extras.length > 0) return reject('recovery', 'RESTORE_ITEM_EXTRA', extras[0]);
  const body: RestoreProofBody = {
    schemaVersion: 1,
    layoutVersion: 1,
    kind: 'custody-restore-proof',
    proofId: input.proofId,
    verifier: expected.principals.V,
    backupId: m.backupId,
    manifestDigest: m.digest,
    objectDigest: expected.objectDigest,
    snapshotHead: { seq: m.chainHead.seq, digest: m.chainHead.digest },
    source: 'isolated-backup',
    restoreInstanceId: input.restoreInstanceId,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    rereadManifestDigest: input.rereadManifestDigest,
    checkedItems: copyViaCanonical(m.items),
    result: 'success',
  };
  let digest: string;
  try { digest = digestOf('restore-proof', body); } catch (error) { return formatFailure(error); }
  const proof: RestoreProof = { ...body, digest };
  record.used = true;
  return { ok: true, fixtureOnly: true, proof, proofDigest: digest };
}


// ---------------------------------------------------------------------------
// Operation 6: immediate revocation by the accountable decider (P) or issuer (L)
// ---------------------------------------------------------------------------

export interface RevokeCustodyInput extends CustodyCallBase {
  targetKind: 'approval' | 'issuance';
  targetId: string;
  reason: string;
  revocationSourceRef: string;
  revocationOriginal: Uint8Array;
  effectiveAt: number;
}

export interface RevokeCustodyOutcome {
  node: CustodyChainNode | null;
  revocationDigest: string | null;
  alreadyRevoked: boolean;
  appended: boolean;
}

function revocationPayloadOf(node: CustodyChainNode): RevocationPayload {
  return nodePayload<RevocationPayload>(node);
}

export function revokeCustody(input: RevokeCustodyInput): CustodyResult<RevokeCustodyOutcome> {
  if (!isPlainRecord(input)) return reject('format', 'INPUT_FORMAT');
  const kind = input.targetKind;
  if (kind !== 'approval' && kind !== 'issuance') return reject('format', 'REVOCATION_TARGET_KIND');
  const role: CustodyRole = kind === 'approval' ? 'P' : 'L';
  const action = kind === 'approval' ? 'revoke-approval' : 'revoke-issuance';
  const call = prepareCall(input, role, action);
  if (call.rejection) return call.rejection;
  const record = call.record as CapabilityRecord;
  const expected = input.expected;
  const chain = input.chain;
  const authority = input.authority;
  if (typeof input.targetId !== 'string' || input.targetId.length === 0) return reject('format', 'REVOCATION_TARGET_ID');
  if (typeof input.reason !== 'string' || input.reason.length === 0 || input.reason.length > 512) {
    return reject('format', 'REVOCATION_REASON');
  }
  if (typeof input.revocationSourceRef !== 'string' || input.revocationSourceRef.length === 0) {
    return reject('format', 'REVOCATION_SOURCE_REF');
  }
  const raw = rawFacts(input.revocationOriginal, 'revocationOriginal');
  if (raw.rejection) return raw.rejection;
  if (!isSafeInt(input.effectiveAt)) return reject('time', 'REVOCATION_EFFECTIVE_AT');
  const pending = authority.pendingRevocation;
  if (pending !== null && (pending.kind !== kind || pending.targetId !== input.targetId)) {
    return reject('revocation', 'REVOCATION_PENDING_OTHER');
  }
  let targetNode: CustodyChainNode | null = null;
  for (const node of chain) {
    if (kind === 'approval' && node.action === 'decide-approval') {
      const p = nodePayload<Record<string, unknown>>(node);
      if (p.approvalId === input.targetId) targetNode = node;
    } else if (kind === 'issuance' && node.action === 'issue-version') {
      const p = nodePayload<Record<string, unknown>>(node);
      if (p.issuanceId === input.targetId) targetNode = node;
    }
  }
  if (targetNode === null) return reject('revocation', 'REVOCATION_TARGET_NOT_FOUND');
  const targetDigest = targetNode.digest;
  const payload: RevocationPayload = {
    targetKind: kind,
    targetId: input.targetId,
    targetDigest,
    reason: input.reason,
    revocationSourceRef: input.revocationSourceRef,
    revocationOriginalSha256: raw.sha256,
    revocationOriginalLen: raw.length,
    effectiveAt: input.effectiveAt,
    objectDigest: expected.objectDigest,
  };
  const existing = chain.find((node) => node.action === 'revoke-approval' || node.action === 'revoke-issuance') ?? null;
  if (existing !== null) {
    const ep = revocationPayloadOf(existing);
    const exact = existing.eventId === input.event.eventId && canonicalEqual(ep, payload);
    if (exact) {
      return { ok: true, fixtureOnly: true, node: null, revocationDigest: existing.digest, alreadyRevoked: true, appended: false };
    }
    const covered = (ep.targetKind === 'approval') || kind === 'issuance';
    if (covered && existing.eventId !== input.event.eventId) {
      return { ok: true, fixtureOnly: true, node: null, revocationDigest: existing.digest, alreadyRevoked: true, appended: false };
    }
    return reject('revocation', 'REVOCATION_CONFLICT');
  }
  if (authority.sealed) return reject('revocation', 'VERSION_SEALED');
  if (input.effectiveAt !== input.now) return reject('revocation', 'REVOCATION_NOT_IMMEDIATE');
  if (eventIdUsed(chain, input.event.eventId)) return reject('revocation', 'EVENT_ID_CONFLICT');
  const base: Omit<CustodyChainNode, 'digest'> = {
    schemaVersion: 1,
    layoutVersion: 1,
    kind: 'custody-chain-node',
    objectDigest: expected.objectDigest,
    eventId: input.event.eventId,
    seq: chain.length + 1,
    prevDigest: lastDigest(chain),
    principal: expected.principals[role],
    role,
    action,
    at: input.event.at,
    payload: copyViaCanonical(payload) as unknown as Record<string, unknown>,
  };
  const node = buildNode(base);
  record.used = true;
  return { ok: true, fixtureOnly: true, node, revocationDigest: node.digest, alreadyRevoked: false, appended: true };
}

// ---------------------------------------------------------------------------
// Operation 7: point-in-time wouldAllow judgement for the still-online library
// ---------------------------------------------------------------------------

export interface CustodyEvidence {
  present: boolean;
  rereadManifestDigest: string;
  manifest: BackupManifest;
}

export interface RehearsalEvidence {
  present: boolean;
  rereadProofDigest: string;
  proof: RestoreProof;
}

export interface WouldAllowInput {
  expected: CustodyExpectations;
  authority: AuthorityState;
  checkpoint: CustodyCheckpoint | null;
  chain: CustodyChainNode[];
  now: number;
  custody: { B0: CustodyEvidence | null; B1: CustodyEvidence | null; B2?: CustodyEvidence | null };
  rehearsals: { R0: RehearsalEvidence | null; R1: RehearsalEvidence | null; R2?: RehearsalEvidence | null };
  mainIsolated: boolean;
}

export interface WouldAllowSuccess {
  wouldAllow: true;
  checkedAt: number;
  chainHead: string;
  checked: string[];
}

export function wouldAllow(input: WouldAllowInput): CustodyResult<WouldAllowSuccess> {
  if (!isPlainRecord(input)) return reject('format', 'INPUT_FORMAT');
  const pre = validateExpectations(input.expected);
  if (pre) return pre;
  const expected = input.expected;
  if (input.mainIsolated !== false) return reject('recovery', 'MAIN_ISOLATED_HISTORY_ONLY');
  const chain = input.chain;
  const chainBad = validateChain(chain, expected);
  if (chainBad) return chainBad;
  const currentBad = checkCurrent(expected, input.authority, chain, input.now);
  if (currentBad) return currentBad;
  if (input.checkpoint === null) return reject('stale', 'CHECKPOINT_UNAVAILABLE');
  const cpBad = checkCheckpoint(input.checkpoint, expected, input.authority, chain, input.now);
  if (cpBad) return cpBad;
  const authority = input.authority;
  if (authority.pendingRevocation !== null) return reject('revocation', 'REVOCATION_PENDING');
  if (authority.sealed || authority.state === 'revoked'
    || chain.some((n) => n.action === 'revoke-approval' || n.action === 'revoke-issuance')) {
    return reject('revocation', 'VERSION_SEALED');
  }
  if (authority.state !== 'issued' || chain.length !== 3) return reject('policy', 'USE_NOT_ISSUED');
  if (!canonicalEqual(chain[0].payload, expected.object.authoring)) return reject('binding', 'CHAIN_AUTHOR_PAYLOAD_MISMATCH');
  const ap = nodePayload<Record<string, unknown>>(chain[1]);
  if (ap.approvalId !== expected.decision.approvalId || ap.conclusion !== 'approve' || ap.decisionSha256 !== expected.decision.textSha256
    || ap.decisionLen !== expected.decision.textLen || ap.decisionSourceRef !== expected.decision.sourceRef
    || ap.validFrom !== expected.decision.validFrom || ap.validUntil !== expected.decision.validUntil
    || ap.purpose !== expected.object.purpose || !canonicalEqual(ap.scope, expected.object.scope)
    || ap.authorDigest !== chain[0].digest || ap.objectDigest !== expected.objectDigest) {
    return reject('binding', 'CHAIN_APPROVAL_PAYLOAD_MISMATCH');
  }
  const ip = nodePayload<Record<string, unknown>>(chain[2]);
  if (ip.issuanceId !== expected.issuance.issuanceId || ip.approvalId !== expected.decision.approvalId
    || ip.approvalDigest !== chain[1].digest || ip.decisionDigest !== expected.decision.textSha256
    || ip.objectDigest !== expected.objectDigest || ip.targetCommit !== expected.object.target.commit
    || ip.targetTree !== expected.object.target.tree || ip.b0BackupId !== expected.custody.backupIds.B0
    || ip.issueFrom !== expected.issuance.from || ip.issueUntil !== expected.issuance.until) {
    return reject('binding', 'CHAIN_ISSUANCE_PAYLOAD_MISMATCH');
  }
  const w1 = checkWindow(input.now, expected.decision.validFrom, expected.decision.validUntil, 'APPROVAL');
  if (w1) return w1;
  const w2 = checkWindow(input.now, expected.issuance.from, expected.issuance.until, 'ISSUANCE');
  if (w2) return w2;
  if (input.now >= expected.windows.rehearsalDeadline) return reject('time', 'REHEARSAL_DEADLINE_EXCEEDED');
  if (input.now >= expected.windows.retentionUntil) return reject('time', 'RETENTION_EXPIRED');
  if (!isPlainRecord(input.custody) || !isPlainRecord(input.rehearsals)) return reject('custody', 'USE_EVIDENCE_MISSING');
  const b0e = input.custody.B0;
  const b1e = input.custody.B1;
  const r0e = input.rehearsals.R0;
  const r1e = input.rehearsals.R1;
  if (!b0e) return reject('custody', 'USE_B0_MISSING');
  if (!r0e) return reject('recovery', 'USE_R0_MISSING');
  if (!b1e) return reject('custody', 'USE_B1_MISSING');
  if (!r1e) return reject('recovery', 'USE_R1_MISSING');
  if (b0e.present !== true) return reject('custody', 'BACKUP_NOT_PRESENT', 'B0');
  if (b1e.present !== true) return reject('custody', 'BACKUP_NOT_PRESENT', 'B1');
  if (r0e.present !== true) return reject('recovery', 'PROOF_NOT_PRESENT', 'R0');
  if (r1e.present !== true) return reject('recovery', 'PROOF_NOT_PRESENT', 'R1');
  const b0 = b0e.manifest;
  const b1 = b1e.manifest;
  const r0 = r0e.proof;
  const r1 = r1e.proof;
  if (b0e.rereadManifestDigest !== b0?.digest) return reject('integrity', 'BACKUP_REREAD_MISMATCH', 'B0');
  if (b1e.rereadManifestDigest !== b1?.digest) return reject('integrity', 'BACKUP_REREAD_MISMATCH', 'B1');
  if (r0e.rereadProofDigest !== r0?.digest) return reject('integrity', 'PROOF_REREAD_MISMATCH', 'R0');
  if (r1e.rereadProofDigest !== r1?.digest) return reject('integrity', 'PROOF_REREAD_MISMATCH', 'R1');
  const mb0 = validateManifestShape(b0, expected);
  if (mb0) return mb0;
  if (b0.stage !== 'B0' || b0.chainHead.seq !== 2 || b0.chainHead.digest !== chain[1].digest) return reject('custody', 'USE_B0_HEAD_MISMATCH');
  const pb0 = validateProofShape(r0, expected);
  if (pb0) return pb0;
  if (r0.backupId !== b0.backupId || r0.manifestDigest !== b0.digest || r0.snapshotHead.seq !== 2
    || r0.snapshotHead.digest !== chain[1].digest || !canonicalEqual(r0.checkedItems, b0.items)) {
    return reject('recovery', 'USE_R0_MISMATCH');
  }
  const mb1 = validateManifestShape(b1, expected);
  if (mb1) return mb1;
  if (b1.stage !== 'B1' || b1.chainHead.seq !== 3 || b1.chainHead.digest !== chain[2].digest) return reject('custody', 'USE_B1_HEAD_MISMATCH');
  const pb1 = validateProofShape(r1, expected);
  if (pb1) return pb1;
  if (r1.backupId !== b1.backupId || r1.manifestDigest !== b1.digest || r1.snapshotHead.seq !== 3
    || r1.snapshotHead.digest !== chain[2].digest || !canonicalEqual(r1.checkedItems, b1.items)) {
    return reject('recovery', 'USE_R1_MISMATCH');
  }
  if (authority.custody.B0 === null || authority.custody.B0.manifestDigest !== b0.digest || authority.custody.B0.backupId !== b0.backupId) {
    return reject('stale', 'CUSTODY_NOT_REGISTERED', 'B0');
  }
  if (authority.custody.B1 === null || authority.custody.B1.manifestDigest !== b1.digest || authority.custody.B1.backupId !== b1.backupId) {
    return reject('stale', 'CUSTODY_NOT_REGISTERED', 'B1');
  }
  if (authority.rehearsals.R0 === null || authority.rehearsals.R0.proofDigest !== r0.digest || authority.rehearsals.R0.proofId !== r0.proofId) {
    return reject('stale', 'REHEARSAL_NOT_REGISTERED', 'R0');
  }
  if (authority.rehearsals.R1 === null || authority.rehearsals.R1.proofDigest !== r1.digest || authority.rehearsals.R1.proofId !== r1.proofId) {
    return reject('stale', 'REHEARSAL_NOT_REGISTERED', 'R1');
  }
  if (ip.b0ManifestDigest !== b0.digest) return reject('binding', 'CHAIN_ISSUANCE_PAYLOAD_MISMATCH', 'b0ManifestDigest');
  if (ip.r0ProofDigest !== r0.digest) return reject('binding', 'CHAIN_ISSUANCE_PAYLOAD_MISMATCH', 'r0ProofDigest');
  if (b0.backupAt > chain[2].at) return reject('time', 'BACKUP_AFTER_ISSUANCE');
  if (r0.endedAt > chain[2].at) return reject('time', 'REHEARSAL_AFTER_ISSUANCE');
  if (b1.backupAt < chain[2].at) return reject('time', 'BACKUP_BEFORE_ISSUANCE');
  if (r1.startedAt < chain[2].at) return reject('time', 'RESTORE_BEFORE_ISSUANCE');
  return { ok: true, fixtureOnly: true, wouldAllow: true, checkedAt: input.now, chainHead: chain[2].digest,
    checked: ['authority', 'chain', 'approval-window', 'issuance-window', 'B0', 'R0', 'B1', 'R1'] };
}

// ---------------------------------------------------------------------------
// Operation 8: read-only historical inspection (never grants new authority)
// ---------------------------------------------------------------------------

export interface InspectHistoricalCustodyInput {
  expected: CustodyExpectations;
  chain: CustodyChainNode[];
  checkpoint: CustodyCheckpoint | null;
  now: number;
}

export interface HistoricalCustodyReport {
  classification: 'historically-intact' | 'currently-invalid' | 'currently-unknown';
  historicalIntact: true;
  currentStatus: 'intact' | 'invalid' | 'unknown';
  grantsAuthority: false;
  usable: false;
  recordCount: number;
  chainHead: string | null;
  revoked: boolean;
  pendingRevocation: boolean;
  reasons: string[];
}

export function inspectHistoricalCustody(input: InspectHistoricalCustodyInput): CustodyResult<HistoricalCustodyReport> {
  if (!isPlainRecord(input)) return reject('format', 'INPUT_FORMAT');
  const pre = validateExpectations(input.expected);
  if (pre) return pre;
  if (!isSafeInt(input.now)) return reject('time', 'CLOCK_INPUT');
  const chain = input.chain;
  const chainBad = validateChain(chain, input.expected);
  if (chainBad) return chainBad;
  const revoked = chain.some((n) => n.action === 'revoke-approval' || n.action === 'revoke-issuance');
  const base = {
    historicalIntact: true as const,
    grantsAuthority: false as const,
    usable: false as const,
    recordCount: chain.length,
    chainHead: lastDigest(chain),
    revoked,
  };
  const cp = input.checkpoint;
  if (cp === null) {
    return { ok: true, fixtureOnly: true, ...base, classification: 'currently-unknown', currentStatus: 'unknown',
      pendingRevocation: false, reasons: ['CHECKPOINT_UNAVAILABLE'] };
  }
  if (!isPlainRecord(cp) || cp.fixtureOnly !== true) return reject('stale', 'CHECKPOINT_FORMAT');
  if (cp.objectKey !== objectKeyOf(input.expected.object) || cp.planVersion !== input.expected.object.planVersion
    || cp.generation !== input.expected.object.generation) return reject('stale', 'CHECKPOINT_OBJECT_MISMATCH');
  if (!isSafeInt(cp.recordCount) || !isSafeInt(cp.seenAt) || typeof cp.revoked !== 'boolean' || typeof cp.pendingRevocation !== 'boolean') {
    return reject('stale', 'CHECKPOINT_FORMAT');
  }
  if (cp.recordCount !== chain.length || cp.headDigest !== lastDigest(chain)) {
    return { ok: true, fixtureOnly: true, ...base, classification: 'currently-unknown', currentStatus: 'unknown',
      pendingRevocation: cp.pendingRevocation, reasons: ['CHECKPOINT_DISAGREES'] };
  }
  if (input.now < cp.seenAt) {
    return { ok: true, fixtureOnly: true, ...base, classification: 'currently-unknown', currentStatus: 'unknown',
      pendingRevocation: cp.pendingRevocation, reasons: ['CLOCK_ROLLBACK'] };
  }
  if (cp.revoked || revoked) {
    return { ok: true, fixtureOnly: true, ...base, classification: 'currently-invalid', currentStatus: 'invalid',
      pendingRevocation: cp.pendingRevocation, reasons: ['VERSION_REVOKED'] };
  }
  if (cp.pendingRevocation) {
    return { ok: true, fixtureOnly: true, ...base, classification: 'currently-invalid', currentStatus: 'invalid',
      pendingRevocation: true, reasons: ['REVOCATION_PENDING'] };
  }
  return { ok: true, fixtureOnly: true, ...base, classification: 'historically-intact', currentStatus: 'intact',
    pendingRevocation: false, reasons: [] };
}
