/**
 * Offline scheduler persistence store (Wave 1B, SCHED-CONTRACT.md §4).
 *
 * Everything this module writes lives under an explicit stateDir:
 *   <stateDir>/meta.json                    initialization metadata (atomic)
 *   <stateDir>/sched-events.jsonl           append-only event journal (locked + fsync)
 *   <stateDir>/state.json                   optional rebuildable cache snapshot (atomic)
 *   <stateDir>/claims/<taskId>.claim.json   active claim lease (0o600, atomic)
 *   <stateDir>/locks/journal.lock          journal mutex via lock.ts withLock
 *   <stateDir>/locks/full-check.lock       OP-008 full-check exclusive slot (0o600 O_EXCL)
 *   <stateDir>/escalations/<id>.json        escalation packet (atomic)
 *
 * Zero cross-imports: only Node builtins plus lock.ts / atomic.ts / job-journal.ts.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  chmodSync,
  closeSync,
  constants,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { writeFileAtomic } from './atomic.ts';
import { deriveProjectKey, resolveProjectKey } from './job-journal.ts';
import { LockError, withLock } from './lock.ts';

export const SCHED_STORE_SCHEMA_VERSION = 1 as const;
/** OP-008: dead same-UID full-check locks become reclaimable after 300 seconds. */
export const FULL_CHECK_LOCK_STALE_MS = 300_000;

export type SchedulerStoreErrorCode =
  | 'STATE_DIR_ALREADY_EXISTS'
  | 'STATE_DIR_NOT_INITIALIZED'
  | 'CAS_CONFLICT'
  | 'EVENT_CONFLICT'
  | 'CORRUPT_JOURNAL'
  | 'LOCK_BUSY'
  | 'LEASE_NOT_FOUND'
  | 'LEASE_CONFLICT'
  | 'FULL_CHECK_CONTENDED'
  | 'FULL_CHECK_LOCK_CORRUPT'
  | 'INVALID_STORE_INPUT';

export interface SchedulerStoreErrorOptions {
  path?: string;
  lineNumber?: number;
  details?: Record<string, unknown>;
}

export class SchedulerStoreError extends Error {
  readonly code: SchedulerStoreErrorCode;
  readonly path?: string;
  readonly lineNumber?: number;
  readonly details?: Record<string, unknown>;

  constructor(code: SchedulerStoreErrorCode, message: string, options: SchedulerStoreErrorOptions = {}) {
    super(message);
    this.name = 'SchedulerStoreError';
    this.code = code;
    if (options.path !== undefined) this.path = options.path;
    if (options.lineNumber !== undefined) this.lineNumber = options.lineNumber;
    if (options.details !== undefined) this.details = options.details;
  }
}

/** Structurally compatible with the Wave 1A SchedulerEvent (zero casts needed). */
export interface PersistedSchedulerEvent {
  schemaVersion: 1;
  eventId: string;
  seq: number;
  stateVersion: number;
  at: string;
  type: string;
  payload: Record<string, unknown>;
}

export interface AppendEventInput {
  eventId: string;
  type: string;
  at: string;
  payload: Record<string, unknown>;
  expectedStateVersion: number;
}

export interface AppendEventResult {
  action: 'appended' | 'idempotent';
  event: PersistedSchedulerEvent;
  stateVersion: number;
}

export interface ClaimLeaseRecord {
  schemaVersion: 1;
  claimId: string;
  dispatchId: string;
  taskId: string;
  ownerId: string;
  ownerPid: number;
  workdir: string;
  acquiredAt: string;
  renewedAt: string;
  leaseExpiresAt: string;
  token: string;
}

export interface StaleClaimRecoveryItem {
  claim: ClaimLeaseRecord;
  reason: 'pid_dead' | 'lease_expired' | 'pid_dead_and_expired';
  steps: ['claim_revoked', 'process_reaped', 'worktree_frozen'];
  quarantineLateOutput: boolean;
}

export interface FullCheckLockRecord {
  schemaVersion: 1;
  pid: number;
  uid: number;
  ownerId: string;
  taskId: string;
  token: string;
  acquiredAt: string;
}

export interface FullCheckSlotHandle {
  lockPath: string;
  record: FullCheckLockRecord;
  reclaimedStale: FullCheckLockRecord | null;
}

export interface FullCheckSlotInspection {
  locked: boolean;
  lockPath: string;
  record: FullCheckLockRecord | null;
  corrupt: boolean;
  pidAlive: boolean | null;
  ageMs: number | null;
}

export interface SchedulerStoreMeta {
  schemaVersion: 1;
  repoDir: string;
  projectKey: string;
  config: Record<string, unknown>;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Generic validation and serialization helpers
// ---------------------------------------------------------------------------

type PlainRecord = Record<string, unknown>;

function isPlainRecord(value: unknown): value is PlainRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(message: string, details?: PlainRecord): never {
  throw new SchedulerStoreError('INVALID_STORE_INPUT', message, details === undefined ? {} : { details });
}

function fsErrorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null | undefined)?.code;
}

function requireStateDir(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    invalid('stateDir must be a non-empty path string.', { field: 'stateDir' });
  }
  return resolve(value);
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    invalid(`${field} must be a non-empty string.`, { field });
  }
  return value;
}

function requireTimestamp(value: unknown, field: string): { text: string; ms: number } {
  if (typeof value !== 'string' || value.trim() === '') {
    invalid(`${field} must be an ISO-8601 timestamp string.`, { field });
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) {
    invalid(`${field} must be an ISO-8601 timestamp string.`, { field });
  }
  return { text: value, ms };
}

function requireNonNegativeFinite(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    invalid(`${field} must be a non-negative finite number.`, { field });
  }
  return value;
}

function requirePositiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    invalid(`${field} must be a positive integer.`, { field });
  }
  return value;
}

function requireNonNegativeInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    invalid(`${field} must be a non-negative integer.`, { field });
  }
  return value;
}

function requireSafeId(value: unknown, field: string): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > 200 ||
    value === '.' ||
    value === '..' ||
    value.includes('/') ||
    value.includes('\\') ||
    value.includes('..') ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    invalid(`${field} must be a single path-safe identifier.`, { field });
  }
  return value;
}

function canonicalJson(value: unknown): string {
  let text: string | undefined;
  try {
    text = JSON.stringify(value, (_key, candidate: unknown) => {
      if (candidate !== null && typeof candidate === 'object' && !Array.isArray(candidate)) {
        const source = candidate as PlainRecord;
        const sorted: PlainRecord = {};
        for (const key of Object.keys(source).sort()) sorted[key] = source[key];
        return sorted;
      }
      return candidate;
    });
  } catch (error) {
    invalid('payload must be JSON-serializable.', {
      cause: error instanceof Error ? error.message : String(error),
    });
  }
  if (typeof text !== 'string') invalid('payload must be JSON-serializable.');
  return text;
}

function payloadDigest(payload: PlainRecord): string {
  return createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex');
}

function requirePayload(value: unknown, field = 'payload'): PlainRecord {
  if (!isPlainRecord(value)) invalid(`${field} must be a JSON object.`, { field });
  canonicalJson(value);
  return value;
}

function cloneJson(value: PlainRecord, field: string): PlainRecord {
  try {
    return JSON.parse(canonicalJson(value)) as PlainRecord;
  } catch (error) {
    if (error instanceof SchedulerStoreError) throw error;
    invalid(`${field} must be JSON-serializable.`, { field });
  }
}

function serializeJson(value: unknown, field: string, pretty = false): string {
  let text: string | undefined;
  try {
    text = pretty ? JSON.stringify(value, null, 2) : JSON.stringify(value);
  } catch (error) {
    invalid(`${field} must be JSON-serializable.`, {
      field,
      cause: error instanceof Error ? error.message : String(error),
    });
  }
  if (typeof text !== 'string') invalid(`${field} must be JSON-serializable.`, { field });
  return text;
}

function isLockError(error: unknown): boolean {
  if (error instanceof LockError) return true;
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'LockError';
}

const LOCK_WAIT_MS = 2_000;
const LOCK_STALE_MS = 10 * 60 * 1000;

function withStoreLock<T>(lockPath: string, fn: () => T, label: string): T {
  try {
    return withLock(lockPath, fn, {
      waitMs: LOCK_WAIT_MS,
      staleMs: LOCK_STALE_MS,
      breakStale: true,
      command: label,
    });
  } catch (error) {
    if (isLockError(error)) {
      throw new SchedulerStoreError('LOCK_BUSY', `Could not acquire ${label} lock at ${lockPath}: ${error instanceof Error ? error.message : String(error)}`, {
        path: lockPath,
        details: { lockPath },
      });
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Event journal parsing
// ---------------------------------------------------------------------------

function corruptJournal(eventsPath: string, lineNumber: number, reason: string, details: PlainRecord = {}): never {
  throw new SchedulerStoreError('CORRUPT_JOURNAL', `Corrupt scheduler journal at ${eventsPath}:${lineNumber} (${reason}).`, {
    path: eventsPath,
    lineNumber,
    details: { reason, ...details },
  });
}

function parseEventLine(line: string, lineNumber: number, eventsPath: string): PersistedSchedulerEvent {
  let raw: unknown;
  try {
    raw = JSON.parse(line);
  } catch {
    corruptJournal(eventsPath, lineNumber, 'invalid JSON');
  }
  if (!isPlainRecord(raw)) corruptJournal(eventsPath, lineNumber, 'event must be a JSON object');
  if (raw.schemaVersion !== SCHED_STORE_SCHEMA_VERSION) {
    corruptJournal(eventsPath, lineNumber, 'unsupported schemaVersion', { schemaVersion: raw.schemaVersion });
  }
  if (typeof raw.eventId !== 'string' || raw.eventId === '') {
    corruptJournal(eventsPath, lineNumber, 'eventId must be a non-empty string');
  }
  if (typeof raw.seq !== 'number' || !Number.isInteger(raw.seq) || raw.seq !== lineNumber) {
    corruptJournal(eventsPath, lineNumber, 'seq is not contiguous', { expectedSeq: lineNumber, actualSeq: raw.seq });
  }
  if (raw.stateVersion !== raw.seq) {
    corruptJournal(eventsPath, lineNumber, 'stateVersion must equal seq', { seq: raw.seq, stateVersion: raw.stateVersion });
  }
  if (typeof raw.at !== 'string' || raw.at === '') {
    corruptJournal(eventsPath, lineNumber, 'at must be a non-empty string');
  }
  if (typeof raw.type !== 'string' || raw.type === '') {
    corruptJournal(eventsPath, lineNumber, 'type must be a non-empty string');
  }
  if (!isPlainRecord(raw.payload)) {
    corruptJournal(eventsPath, lineNumber, 'payload must be a JSON object');
  }
  return {
    schemaVersion: 1,
    eventId: raw.eventId,
    seq: raw.seq,
    stateVersion: raw.stateVersion,
    at: raw.at,
    type: raw.type,
    payload: raw.payload,
  };
}

// ---------------------------------------------------------------------------
// Claim lease helpers
// ---------------------------------------------------------------------------

function corruptClaim(claimPath: string, reason: string): never {
  throw new SchedulerStoreError('INVALID_STORE_INPUT', `Corrupt claim lease file at ${claimPath} (${reason}).`, {
    path: claimPath,
    details: { reason },
  });
}

function parseClaimRecord(text: string, claimPath: string): ClaimLeaseRecord {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    corruptClaim(claimPath, 'invalid JSON');
  }
  if (!isPlainRecord(raw)) corruptClaim(claimPath, 'claim must be a JSON object');
  if (raw.schemaVersion !== 1) corruptClaim(claimPath, 'unsupported schemaVersion');
  for (const field of ['claimId', 'dispatchId', 'taskId', 'ownerId', 'workdir', 'acquiredAt', 'renewedAt', 'leaseExpiresAt', 'token'] as const) {
    if (typeof raw[field] !== 'string' || raw[field] === '') corruptClaim(claimPath, `${field} must be a non-empty string`);
  }
  if (typeof raw.ownerPid !== 'number' || !Number.isInteger(raw.ownerPid) || raw.ownerPid <= 0) {
    corruptClaim(claimPath, 'ownerPid must be a positive integer');
  }
  for (const field of ['acquiredAt', 'renewedAt', 'leaseExpiresAt'] as const) {
    if (!Number.isFinite(Date.parse(raw[field] as string))) corruptClaim(claimPath, `${field} is not a timestamp`);
  }
  return {
    schemaVersion: 1,
    claimId: raw.claimId as string,
    dispatchId: raw.dispatchId as string,
    taskId: raw.taskId as string,
    ownerId: raw.ownerId as string,
    ownerPid: raw.ownerPid,
    workdir: raw.workdir as string,
    acquiredAt: raw.acquiredAt as string,
    renewedAt: raw.renewedAt as string,
    leaseExpiresAt: raw.leaseExpiresAt as string,
    token: raw.token as string,
  };
}

function defaultIsPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    const code = fsErrorCode(error);
    if (code === 'ESRCH') return false;
    // EPERM means the process exists but belongs to another user; never reclaim on uncertainty.
    return true;
  }
}

// ---------------------------------------------------------------------------
// OP-008 full-check lock helpers
// ---------------------------------------------------------------------------

function fullCheckLockPath(stateDir: string): string {
  return join(stateDir, 'locks', 'full-check.lock');
}

function parseFullCheckRecord(text: string): FullCheckLockRecord | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isPlainRecord(raw)) return null;
  if (raw.schemaVersion !== 1) return null;
  if (typeof raw.pid !== 'number' || !Number.isInteger(raw.pid) || raw.pid <= 0) return null;
  if (typeof raw.uid !== 'number' || !Number.isInteger(raw.uid) || raw.uid < 0) return null;
  if (typeof raw.ownerId !== 'string' || raw.ownerId === '') return null;
  if (typeof raw.taskId !== 'string' || raw.taskId === '') return null;
  if (typeof raw.token !== 'string' || raw.token === '') return null;
  let acquiredAt: string;
  if (typeof raw.acquiredAt === 'string') {
    acquiredAt = raw.acquiredAt;
  } else if (typeof raw.acquiredAt === 'number' && Number.isFinite(raw.acquiredAt)) {
    acquiredAt = new Date(raw.acquiredAt).toISOString();
  } else {
    return null;
  }
  if (!Number.isFinite(Date.parse(acquiredAt))) return null;
  return {
    schemaVersion: 1,
    pid: raw.pid,
    uid: raw.uid,
    ownerId: raw.ownerId,
    taskId: raw.taskId,
    token: raw.token,
    acquiredAt,
  };
}

const TEST_PROCESS_PATTERNS: RegExp[] = [
  /(?:^|[\s/])node(?:\.exe)?\b[^\n]*\s--test(?:\s|$)/,
  /(?:^|[\s/])node(?:\.exe)?\b[^\n]*\.test\.[cm]?[jt]sx?(?:\s|$)/,
  /\bnpm(?:-cli\.js)?\s+(?:run\s+)?(?:test|check)(?:\s|$)/,
  /\bpnpm\s+(?:run\s+)?(?:test|check)(?:\s|$)/,
  /\byarn\s+(?:run\s+)?(?:test|check)(?:\s|$)/,
  /\bvitest\b/,
  /\bjest\b/,
];

function isTestProcessCommand(command: string): boolean {
  return TEST_PROCESS_PATTERNS.some((pattern) => pattern.test(command));
}

/**
 * Best-effort offline probe for other test/check processes (OP-008).
 * Excludes the current process, its ancestors, and siblings that belong to the
 * same test runner so a test invoking the store does not flag itself.
 * If ps is unavailable the probe returns [] rather than guessing.
 */
function defaultProbeActiveTestProcs(): string[] {
  let output: string;
  try {
    output = execFileSync('ps', ['-eo', 'pid=,ppid=,command='], {
      encoding: 'utf8',
      timeout: 3000,
      maxBuffer: 4 * 1024 * 1024,
    });
  } catch {
    return [];
  }
  const table = new Map<number, { ppid: number; command: string }>();
  for (const line of output.split('\n')) {
    const match = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line);
    if (!match) continue;
    table.set(Number(match[1]), { ppid: Number(match[2]), command: match[3] ?? '' });
  }
  const excluded = new Set<number>();
  let current = process.pid;
  while (current > 0 && !excluded.has(current)) {
    excluded.add(current);
    current = table.get(current)?.ppid ?? 0;
  }
  const parent = table.get(process.pid)?.ppid ?? 0;
  const parentCommand = parent > 0 ? (table.get(parent)?.command ?? '') : '';
  const parentIsTestRunner = parentCommand !== '' && isTestProcessCommand(parentCommand);
  const active: string[] = [];
  for (const [pid, row] of table) {
    if (excluded.has(pid)) continue;
    if (parentIsTestRunner && row.ppid === parent) continue;
    if (!isTestProcessCommand(row.command)) continue;
    active.push(`${pid} ${row.command.trim()}`);
  }
  return active.sort();
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export class SchedulerStore {
  readonly stateDir: string;
  readonly metaPath: string;
  readonly eventsPath: string;
  readonly claimsDir: string;
  readonly journalLockPath: string;

  constructor(stateDir: string) {
    this.stateDir = requireStateDir(stateDir);
    this.metaPath = join(this.stateDir, 'meta.json');
    this.eventsPath = join(this.stateDir, 'sched-events.jsonl');
    this.claimsDir = join(this.stateDir, 'claims');
    this.journalLockPath = join(this.stateDir, 'locks', 'journal.lock');
  }

  readMeta(): SchedulerStoreMeta {
    let text: string;
    try {
      text = readFileSync(this.metaPath, 'utf8');
    } catch (error) {
      if (fsErrorCode(error) === 'ENOENT') {
        throw new SchedulerStoreError('STATE_DIR_NOT_INITIALIZED', `Scheduler store is not initialized at ${this.stateDir}.`, {
          path: this.metaPath,
        });
      }
      throw error;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      invalid(`Corrupt scheduler store metadata at ${this.metaPath}: invalid JSON.`, { path: this.metaPath });
    }
    if (!isPlainRecord(raw)) invalid(`Corrupt scheduler store metadata at ${this.metaPath}.`, { path: this.metaPath });
    if (raw.schemaVersion !== SCHED_STORE_SCHEMA_VERSION) {
      invalid(`Unsupported scheduler store metadata schemaVersion at ${this.metaPath}.`, { path: this.metaPath, schemaVersion: raw.schemaVersion });
    }
    if (typeof raw.repoDir !== 'string' || raw.repoDir === '') invalid(`Corrupt scheduler store metadata at ${this.metaPath}: repoDir.`, { path: this.metaPath });
    if (typeof raw.projectKey !== 'string' || raw.projectKey === '') invalid(`Corrupt scheduler store metadata at ${this.metaPath}: projectKey.`, { path: this.metaPath });
    if (typeof raw.createdAt !== 'string' || !Number.isFinite(Date.parse(raw.createdAt))) {
      invalid(`Corrupt scheduler store metadata at ${this.metaPath}: createdAt.`, { path: this.metaPath });
    }
    if (!isPlainRecord(raw.config)) invalid(`Corrupt scheduler store metadata at ${this.metaPath}: config.`, { path: this.metaPath });
    return {
      schemaVersion: 1,
      repoDir: raw.repoDir,
      projectKey: raw.projectKey,
      config: raw.config,
      createdAt: raw.createdAt,
    };
  }

  readEvents(): PersistedSchedulerEvent[] {
    let text: string;
    try {
      text = readFileSync(this.eventsPath, 'utf8');
    } catch (error) {
      if (fsErrorCode(error) === 'ENOENT') {
        throw new SchedulerStoreError('STATE_DIR_NOT_INITIALIZED', `Scheduler journal is missing at ${this.eventsPath}.`, {
          path: this.eventsPath,
        });
      }
      throw error;
    }
    if (text === '') return [];
    const lines = text.split('\n');
    if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    const events: PersistedSchedulerEvent[] = [];
    for (let index = 0; index < lines.length; index += 1) {
      const lineNumber = index + 1;
      const line = lines[index]!;
      if (line.trim() === '') corruptJournal(this.eventsPath, lineNumber, 'empty line');
      events.push(parseEventLine(line, lineNumber, this.eventsPath));
    }
    return events;
  }

  appendEvent(input: AppendEventInput): AppendEventResult {
    if (!isPlainRecord(input as unknown)) invalid('appendEvent input must be an object.');
    const eventId = requireNonEmptyString(input.eventId, 'eventId');
    const type = requireNonEmptyString(input.type, 'type');
    const at = requireTimestamp(input.at, 'at').text;
    const payload = cloneJson(requirePayload(input.payload), 'payload');
    if (typeof input.expectedStateVersion !== 'number' || !Number.isInteger(input.expectedStateVersion) || input.expectedStateVersion < 0) {
      invalid('expectedStateVersion must be a non-negative integer.', { field: 'expectedStateVersion' });
    }
    return withStoreLock(this.journalLockPath, () => {
      const events = this.readEvents();
      const currentStateVersion = events.length === 0 ? 0 : events[events.length - 1]!.stateVersion;
      const digest = payloadDigest(payload);
      const existing = events.find((event) => event.eventId === eventId);
      if (existing !== undefined) {
        if (payloadDigest(existing.payload) === digest) {
          return { action: 'idempotent', event: existing, stateVersion: currentStateVersion };
        }
        throw new SchedulerStoreError('EVENT_CONFLICT', `Event id ${eventId} already exists with a different payload.`, {
          path: this.eventsPath,
          details: { eventId, expectedDigest: digest, existingDigest: payloadDigest(existing.payload) },
        });
      }
      if (input.expectedStateVersion !== currentStateVersion) {
        throw new SchedulerStoreError('CAS_CONFLICT', `Expected stateVersion ${input.expectedStateVersion} but journal is at ${currentStateVersion}.`, {
          path: this.eventsPath,
          details: { eventId, expectedStateVersion: input.expectedStateVersion, actualStateVersion: currentStateVersion },
        });
      }
      const nextStateVersion = currentStateVersion + 1;
      const event: PersistedSchedulerEvent = {
        schemaVersion: 1,
        eventId,
        seq: nextStateVersion,
        stateVersion: nextStateVersion,
        at,
        type,
        payload,
      };
      const line = `${serializeJson(event, 'event')}\n`;
      const fd = openSync(this.eventsPath, constants.O_WRONLY | constants.O_APPEND);
      try {
        const buffer = Buffer.from(line, 'utf8');
        let offset = 0;
        while (offset < buffer.length) offset += writeSync(fd, buffer, offset, buffer.length - offset);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      return { action: 'appended', event, stateVersion: nextStateVersion };
    }, 'scheduler-store journal');
  }

  writeStateSnapshot(snapshot: Record<string, unknown>): string {
    if (!isPlainRecord(snapshot as unknown)) invalid('state snapshot must be a JSON object.', { field: 'snapshot' });
    const path = join(this.stateDir, 'state.json');
    writeFileAtomic(path, `${serializeJson(snapshot, 'snapshot', true)}\n`, { force: true });
    return path;
  }

  writeEscalationFile(escalationId: string, packet: Record<string, unknown>): string {
    const id = requireSafeId(escalationId, 'escalationId');
    if (!isPlainRecord(packet as unknown)) invalid('escalation packet must be a JSON object.', { field: 'packet' });
    const dir = join(this.stateDir, 'escalations');
    mkdirSync(dir, { recursive: true });
    const path = join(dir, `${id}.json`);
    writeFileAtomic(path, `${serializeJson(packet, 'packet', true)}\n`, { force: true });
    return path;
  }

  privateClaimPath(taskId: string): string {
    return join(this.claimsDir, `${taskId}.claim.json`);
  }

  claimTaskLease(input: {
    claimId: string;
    dispatchId: string;
    taskId: string;
    ownerId: string;
    ownerPid: number;
    workdir: string;
    now: string;
    leaseTtlMs: number;
  }): ClaimLeaseRecord {
    if (!isPlainRecord(input as unknown)) invalid('claimTaskLease input must be an object.');
    const claimId = requireNonEmptyString(input.claimId, 'claimId');
    const dispatchId = requireNonEmptyString(input.dispatchId, 'dispatchId');
    const taskId = requireSafeId(input.taskId, 'taskId');
    const ownerId = requireNonEmptyString(input.ownerId, 'ownerId');
    const ownerPid = requirePositiveInteger(input.ownerPid, 'ownerPid');
    const workdir = requireNonEmptyString(input.workdir, 'workdir');
    const now = requireTimestamp(input.now, 'now');
    const leaseTtlMs = requireNonNegativeFinite(input.leaseTtlMs, 'leaseTtlMs');
    const claimPath = this.privateClaimPath(taskId);
    const claimsLockPath = join(this.stateDir, 'locks', 'claims.lock');
    return withStoreLock(claimsLockPath, () => {
      if (existsSync(claimPath)) {
        let existingClaimId: string | null = null;
        try {
          existingClaimId = parseClaimRecord(readFileSync(claimPath, 'utf8'), claimPath).claimId;
        } catch (error) {
          if (!(error instanceof SchedulerStoreError)) throw error;
        }
        throw new SchedulerStoreError('LEASE_CONFLICT', `Task ${taskId} already has an unreleased claim lease.`, {
          path: claimPath,
          details: existingClaimId === null ? { taskId, existingClaimId: null, corrupt: true } : { taskId, existingClaimId },
        });
      }
      mkdirSync(this.claimsDir, { recursive: true });
      const record: ClaimLeaseRecord = {
        schemaVersion: 1,
        claimId,
        dispatchId,
        taskId,
        ownerId,
        ownerPid,
        workdir,
        acquiredAt: now.text,
        renewedAt: now.text,
        leaseExpiresAt: new Date(now.ms + leaseTtlMs).toISOString(),
        token: randomBytes(24).toString('hex'),
      };
      writeFileAtomic(claimPath, `${serializeJson(record, 'claim lease')}\n`, { force: false });
      chmodSync(claimPath, 0o600);
      return record;
    }, 'scheduler-store claims');
  }

  renewTaskLease(input: { taskId: string; token: string; now: string; leaseTtlMs: number }): ClaimLeaseRecord {
    if (!isPlainRecord(input as unknown)) invalid('renewTaskLease input must be an object.');
    const taskId = requireSafeId(input.taskId, 'taskId');
    const token = requireNonEmptyString(input.token, 'token');
    const now = requireTimestamp(input.now, 'now');
    const leaseTtlMs = requireNonNegativeFinite(input.leaseTtlMs, 'leaseTtlMs');
    const claimPath = this.privateClaimPath(taskId);
    const claimsLockPath = join(this.stateDir, 'locks', 'claims.lock');
    return withStoreLock(claimsLockPath, () => {
      let record: ClaimLeaseRecord;
      try {
        record = parseClaimRecord(readFileSync(claimPath, 'utf8'), claimPath);
      } catch (error) {
        if (fsErrorCode(error) === 'ENOENT') {
          throw new SchedulerStoreError('LEASE_NOT_FOUND', `No active claim lease for task ${taskId}.`, {
            path: claimPath,
            details: { taskId },
          });
        }
        throw error;
      }
      if (record.token !== token) {
        throw new SchedulerStoreError('LEASE_NOT_FOUND', `Claim lease token mismatch for task ${taskId}.`, {
          path: claimPath,
          details: { taskId, reason: 'token_mismatch' },
        });
      }
      const renewed: ClaimLeaseRecord = {
        ...record,
        renewedAt: now.text,
        leaseExpiresAt: new Date(now.ms + leaseTtlMs).toISOString(),
      };
      writeFileAtomic(claimPath, `${serializeJson(renewed, 'claim lease')}\n`, { force: true });
      chmodSync(claimPath, 0o600);
      return renewed;
    }, 'scheduler-store claims');
  }

  releaseTaskLease(input: { taskId: string; token: string }): boolean {
    if (!isPlainRecord(input as unknown)) invalid('releaseTaskLease input must be an object.');
    const taskId = requireSafeId(input.taskId, 'taskId');
    const token = requireNonEmptyString(input.token, 'token');
    const claimPath = this.privateClaimPath(taskId);
    const claimsLockPath = join(this.stateDir, 'locks', 'claims.lock');
    return withStoreLock(claimsLockPath, () => {
      let text: string;
      try {
        text = readFileSync(claimPath, 'utf8');
      } catch (error) {
        if (fsErrorCode(error) === 'ENOENT') return false;
        throw error;
      }
      const record = parseClaimRecord(text, claimPath);
      if (record.token !== token) return false;
      try {
        unlinkSync(claimPath);
      } catch (error) {
        if (fsErrorCode(error) === 'ENOENT') return false;
        throw error;
      }
      return true;
    }, 'scheduler-store claims');
  }

  listClaimLeases(): ClaimLeaseRecord[] {
    let names: string[];
    try {
      names = readdirSync(this.claimsDir);
    } catch (error) {
      if (fsErrorCode(error) === 'ENOENT') return [];
      throw error;
    }
    const leaseFiles = names.filter((name) => name.endsWith('.claim.json')).sort();
    const records: ClaimLeaseRecord[] = [];
    for (const name of leaseFiles) {
      const path = join(this.claimsDir, name);
      let text: string;
      try {
        text = readFileSync(path, 'utf8');
      } catch (error) {
        if (fsErrorCode(error) === 'ENOENT') continue;
        throw error;
      }
      records.push(parseClaimRecord(text, path));
    }
    records.sort((left, right) => (left.taskId < right.taskId ? -1 : left.taskId > right.taskId ? 1 : 0));
    return records;
  }

  inspectStaleClaims(options: {
    now: string;
    isPidAlive?: (pid: number) => boolean;
  }): StaleClaimRecoveryItem[] {
    if (!isPlainRecord(options as unknown)) invalid('inspectStaleClaims options must be an object.');
    const now = requireTimestamp(options.now, 'now');
    const alive = options.isPidAlive ?? defaultIsPidAlive;
    if (typeof alive !== 'function') invalid('isPidAlive must be a function.', { field: 'isPidAlive' });
    const items: StaleClaimRecoveryItem[] = [];
    for (const claim of this.listClaimLeases()) {
      const pidAlive = Boolean(alive(claim.ownerPid));
      const expired = now.ms >= Date.parse(claim.leaseExpiresAt);
      if (pidAlive && !expired) continue;
      const reason: StaleClaimRecoveryItem['reason'] =
        !pidAlive && expired ? 'pid_dead_and_expired' : !pidAlive ? 'pid_dead' : 'lease_expired';
      items.push({
        claim,
        reason,
        steps: ['claim_revoked', 'process_reaped', 'worktree_frozen'],
        quarantineLateOutput: true,
      });
    }
    return items;
  }
}

// ---------------------------------------------------------------------------
// Initialization / opening
// ---------------------------------------------------------------------------

function computeProjectKey(input: { repoDir: string; projectKey?: string; config: Record<string, unknown> }): string {
  if (typeof input.projectKey === 'string' && input.projectKey.trim() !== '') return input.projectKey;
  const configuredProject = typeof input.config.project === 'string' ? input.config.project.trim() : '';
  const project = configuredProject !== '' ? configuredProject : basename(resolve(input.repoDir));
  try {
    return resolveProjectKey(input.repoDir, project);
  } catch {
    return deriveProjectKey({ origin: null, commonDirToplevel: resolve(input.repoDir), project });
  }
}

export function initSchedulerStore(input: {
  stateDir: string;
  repoDir: string;
  projectKey?: string;
  config: Record<string, unknown>;
  now: string;
  initialEvent?: { eventId: string; payload: Record<string, unknown> };
}): SchedulerStore {
  if (!isPlainRecord(input as unknown)) invalid('initSchedulerStore input must be an object.');
  const stateDir = requireStateDir(input.stateDir);
  const repoDir = requireNonEmptyString(input.repoDir, 'repoDir');
  const now = requireTimestamp(input.now, 'now').text;
  if (!isPlainRecord(input.config as unknown)) invalid('config must be a JSON object.', { field: 'config' });
  const config = cloneJson(input.config, 'config');
  let initialEvent: { eventId: string; payload: Record<string, unknown> } | null = null;
  if (input.initialEvent !== undefined) {
    if (!isPlainRecord(input.initialEvent as unknown)) invalid('initialEvent must be an object.', { field: 'initialEvent' });
    initialEvent = {
      eventId: requireNonEmptyString(input.initialEvent.eventId, 'initialEvent.eventId'),
      payload: cloneJson(requirePayload(input.initialEvent.payload, 'initialEvent.payload'), 'initialEvent.payload'),
    };
  }
  const metaPath = join(stateDir, 'meta.json');
  const eventsPath = join(stateDir, 'sched-events.jsonl');
  if (existsSync(metaPath) || existsSync(eventsPath)) {
    throw new SchedulerStoreError('STATE_DIR_ALREADY_EXISTS', `Scheduler store already exists at ${stateDir}; refusing to overwrite.`, {
      path: existsSync(metaPath) ? metaPath : eventsPath,
    });
  }
  try {
    mkdirSync(stateDir, { recursive: true });
  } catch (error) {
    throw new SchedulerStoreError('INVALID_STORE_INPUT', `Cannot create scheduler stateDir ${stateDir}: ${error instanceof Error ? error.message : String(error)}`, {
      path: stateDir,
      details: { code: fsErrorCode(error) },
    });
  }
  const initLockPath = join(stateDir, 'locks', 'init.lock');
  return withStoreLock(initLockPath, () => {
    if (existsSync(metaPath) || existsSync(eventsPath)) {
      throw new SchedulerStoreError('STATE_DIR_ALREADY_EXISTS', `Scheduler store already exists at ${stateDir}; refusing to overwrite.`, {
        path: existsSync(metaPath) ? metaPath : eventsPath,
      });
    }
    const meta: SchedulerStoreMeta = {
      schemaVersion: 1,
      repoDir,
      projectKey: computeProjectKey({ repoDir, projectKey: input.projectKey, config }),
      config,
      createdAt: now,
    };
    let metaWritten = false;
    let eventsWritten = false;
    try {
      writeFileAtomic(metaPath, `${serializeJson(meta, 'meta', true)}\n`, { force: false });
      metaWritten = true;
      let eventsContent = '';
      if (initialEvent !== null) {
        const event: PersistedSchedulerEvent = {
          schemaVersion: 1,
          eventId: initialEvent.eventId,
          seq: 1,
          stateVersion: 1,
          at: now,
          type: 'scheduler_initialized',
          payload: initialEvent.payload,
        };
        eventsContent = `${serializeJson(event, 'initialEvent')}\n`;
      }
      writeFileAtomic(eventsPath, eventsContent, { force: false });
      eventsWritten = true;
    } catch (error) {
      if (metaWritten) {
        try { unlinkSync(metaPath); } catch { /* best-effort rollback */ }
      }
      if (eventsWritten) {
        try { unlinkSync(eventsPath); } catch { /* best-effort rollback */ }
      }
      if (fsErrorCode(error) === 'EEXIST') {
        throw new SchedulerStoreError('STATE_DIR_ALREADY_EXISTS', `Scheduler store already exists at ${stateDir}; refusing to overwrite.`, {
          path: metaPath,
        });
      }
      throw error;
    }
    return new SchedulerStore(stateDir);
  }, 'scheduler-store init');
}

export function openSchedulerStore(stateDir: string): SchedulerStore {
  const store = new SchedulerStore(stateDir);
  if (!existsSync(store.metaPath) || !existsSync(store.eventsPath)) {
    throw new SchedulerStoreError('STATE_DIR_NOT_INITIALIZED', `Scheduler store is not initialized at ${store.stateDir}.`, {
      path: store.stateDir,
    });
  }
  store.readMeta();
  return store;
}

// ---------------------------------------------------------------------------
// OP-008 full-check exclusive slot
// ---------------------------------------------------------------------------

export function acquireFullCheckSlot(input: {
  stateDir: string;
  ownerId: string;
  taskId: string;
  nowMs?: number;
  pid?: number;
  uid?: number;
  isPidAlive?: (pid: number) => boolean;
  probeActiveTestProcs?: () => string[];
}): FullCheckSlotHandle {
  if (!isPlainRecord(input as unknown)) invalid('acquireFullCheckSlot input must be an object.');
  const stateDir = requireStateDir(input.stateDir);
  const ownerId = requireNonEmptyString(input.ownerId, 'ownerId');
  const taskId = requireNonEmptyString(input.taskId, 'taskId');
  const nowMs = input.nowMs === undefined ? Date.now() : requireNonNegativeFinite(input.nowMs, 'nowMs');
  const pid = input.pid === undefined ? process.pid : requirePositiveInteger(input.pid, 'pid');
  let uid: number;
  if (input.uid === undefined) {
    const getuid = process.getuid;
    if (typeof getuid !== 'function') invalid('uid is unavailable on this platform; pass uid explicitly.', { field: 'uid' });
    uid = requireNonNegativeInteger(getuid.call(process), 'uid');
  } else {
    uid = requireNonNegativeInteger(input.uid, 'uid');
  }
  const isPidAlive = input.isPidAlive ?? defaultIsPidAlive;
  if (typeof isPidAlive !== 'function') invalid('isPidAlive must be a function.', { field: 'isPidAlive' });
  const probe = input.probeActiveTestProcs ?? defaultProbeActiveTestProcs;
  if (typeof probe !== 'function') invalid('probeActiveTestProcs must be a function.', { field: 'probeActiveTestProcs' });
  const lockPath = fullCheckLockPath(stateDir);
  const active = probe();
  if (!Array.isArray(active)) invalid('probeActiveTestProcs must return an array of strings.', { field: 'probeActiveTestProcs' });
  if (active.length > 0) {
    throw new SchedulerStoreError('FULL_CHECK_CONTENDED', `Active external test processes detected: ${active.join('; ')}`, {
      path: lockPath,
      details: { activeTestProcs: active },
    });
  }
  mkdirSync(dirname(lockPath), { recursive: true });
  const record: FullCheckLockRecord = {
    schemaVersion: 1,
    pid,
    uid,
    ownerId,
    taskId,
    token: randomBytes(24).toString('hex'),
    acquiredAt: new Date(nowMs).toISOString(),
  };
  let reclaimedStale: FullCheckLockRecord | null = null;
  let reclaimUsed = false;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    let fd: number;
    try {
      fd = openSync(lockPath, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600);
    } catch (error) {
      const code = fsErrorCode(error);
      if (code !== 'EEXIST') {
        throw new SchedulerStoreError('INVALID_STORE_INPUT', `Failed to create full-check lock at ${lockPath} (${code ?? 'unknown'}).`, {
          path: lockPath,
          details: { code },
        });
      }
      let text: string;
      try {
        text = readFileSync(lockPath, 'utf8');
      } catch (readError) {
        if (fsErrorCode(readError) === 'ENOENT') continue;
        throw readError;
      }
      const existing = parseFullCheckRecord(text);
      if (existing === null) {
        throw new SchedulerStoreError('FULL_CHECK_LOCK_CORRUPT', `Full-check lock at ${lockPath} is corrupt; refusing to auto-delete it.`, {
          path: lockPath,
        });
      }
      const ageMs = nowMs - Date.parse(existing.acquiredAt);
      const pidAlive = Boolean(isPidAlive(existing.pid));
      const staleEligible = existing.uid === uid && !pidAlive && ageMs >= FULL_CHECK_LOCK_STALE_MS;
      if (!staleEligible) {
        throw new SchedulerStoreError('FULL_CHECK_CONTENDED', `Full-check slot is held (pid=${existing.pid}, uid=${existing.uid}, pidAlive=${pidAlive}, ageMs=${ageMs}).`, {
          path: lockPath,
          details: { pid: existing.pid, uid: existing.uid, pidAlive, ageMs, staleEligible: false },
        });
      }
      if (reclaimUsed) {
        throw new SchedulerStoreError('FULL_CHECK_CONTENDED', `Full-check slot at ${lockPath} was re-acquired during this attempt.`, {
          path: lockPath,
          details: { staleEligible: true, reclaimed: true },
        });
      }
      reclaimUsed = true;
      let confirmation: string;
      try {
        confirmation = readFileSync(lockPath, 'utf8');
      } catch (confirmError) {
        if (fsErrorCode(confirmError) === 'ENOENT') continue;
        throw confirmError;
      }
      const confirmed = parseFullCheckRecord(confirmation);
      if (confirmed === null) {
        throw new SchedulerStoreError('FULL_CHECK_LOCK_CORRUPT', `Full-check lock at ${lockPath} became corrupt during stale reclamation.`, {
          path: lockPath,
        });
      }
      if (confirmed.token !== existing.token) {
        throw new SchedulerStoreError('FULL_CHECK_CONTENDED', `Full-check lock at ${lockPath} changed during stale reclamation.`, {
          path: lockPath,
        });
      }
      try {
        unlinkSync(lockPath);
      } catch (unlinkError) {
        if (fsErrorCode(unlinkError) !== 'ENOENT') throw unlinkError;
      }
      reclaimedStale = existing;
      continue;
    }
    try {
      const buffer = Buffer.from(`${JSON.stringify(record)}\n`, 'utf8');
      let offset = 0;
      while (offset < buffer.length) offset += writeSync(fd, buffer, offset, buffer.length - offset);
      fsyncSync(fd);
    } catch (error) {
      try { closeSync(fd); } catch { /* best-effort close */ }
      try { unlinkSync(lockPath); } catch { /* best-effort cleanup of our own lock */ }
      throw error;
    }
    try { closeSync(fd); } catch { /* best-effort close */ }
    return { lockPath, record, reclaimedStale };
  }
  throw new SchedulerStoreError('FULL_CHECK_CONTENDED', `Unable to acquire full-check slot at ${lockPath}.`, { path: lockPath });
}

export function releaseFullCheckSlot(handle: FullCheckSlotHandle): { released: boolean; reason?: string } {
  if (!isPlainRecord(handle as unknown)) invalid('releaseFullCheckSlot handle must be an object.');
  if (typeof handle.lockPath !== 'string' || handle.lockPath === '') invalid('handle.lockPath must be a non-empty string.', { field: 'lockPath' });
  if (!isPlainRecord(handle.record as unknown) || typeof handle.record.token !== 'string' || handle.record.token === '') {
    invalid('handle.record.token must be a non-empty string.', { field: 'record.token' });
  }
  try {
    let text: string;
    try {
      text = readFileSync(handle.lockPath, 'utf8');
    } catch (readError) {
      const code = fsErrorCode(readError);
      return { released: false, reason: code === 'ENOENT' ? 'not_found' : `read_failed:${code ?? 'unknown'}` };
    }
    const current = parseFullCheckRecord(text);
    if (current === null) return { released: false, reason: 'corrupt' };
    if (current.token !== handle.record.token) return { released: false, reason: 'token_mismatch' };
    try {
      unlinkSync(handle.lockPath);
    } catch (unlinkError) {
      const code = fsErrorCode(unlinkError);
      return { released: false, reason: code === 'ENOENT' ? 'not_found' : `unlink_failed:${code ?? 'unknown'}` };
    }
    return { released: true };
  } catch (error) {
    // A release in a finally block must never mask the original error (OP-009).
    return { released: false, reason: error instanceof Error ? error.message : 'release_failed' };
  }
}

export function inspectFullCheckSlot(
  stateDir: string,
  options: { nowMs?: number; isPidAlive?: (pid: number) => boolean } = {},
): FullCheckSlotInspection {
  const dir = requireStateDir(stateDir);
  if (!isPlainRecord(options as unknown)) invalid('inspectFullCheckSlot options must be an object.');
  const nowMs = options.nowMs === undefined ? Date.now() : requireNonNegativeFinite(options.nowMs, 'nowMs');
  const isPidAlive = options.isPidAlive ?? defaultIsPidAlive;
  if (typeof isPidAlive !== 'function') invalid('isPidAlive must be a function.', { field: 'isPidAlive' });
  const lockPath = fullCheckLockPath(dir);
  let text: string;
  try {
    text = readFileSync(lockPath, 'utf8');
  } catch (error) {
    if (fsErrorCode(error) === 'ENOENT') {
      return { locked: false, lockPath, record: null, corrupt: false, pidAlive: null, ageMs: null };
    }
    throw error;
  }
  const record = parseFullCheckRecord(text);
  if (record === null) {
    return { locked: true, lockPath, record: null, corrupt: true, pidAlive: null, ageMs: null };
  }
  return {
    locked: true,
    lockPath,
    record,
    corrupt: false,
    pidAlive: Boolean(isPidAlive(record.pid)),
    ageMs: nowMs - Date.parse(record.acquiredAt),
  };
}
