import { randomBytes, timingSafeEqual } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, realpathSync, statfsSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  advanceExactResume,
  createExactResumeProjection,
  type ExactResumeEvidence,
  type ExactResumeProjection,
  type ExactResumeRecord,
} from './role-session.ts';

const DB_NAME = 'pf-c2-role-session-v1.sqlite';
const APP_ID = 0x50464332;
const SCHEMA = 1;
const MAX_JSON = 64 * 1024;
const APFS_DARWIN = 26;
const DENY = 'C2 ledger refused';
const hex = /^[a-f0-9]{64}$/;
type PendingPhase = Exclude<ExactResumeProjection['phase']['phase'], 'delivered'>;
type RecordOutcome = ReturnType<typeof advanceExactResume> | { accepted: false; reason: 'owner' | 'missing' };
type Claim = { claimed: true; owner: string; state: ExactResumeProjection } | { claimed: false; key: string };
type Snapshot = { key: string; state: ExactResumeProjection };
type Reconcile =
  | { disposition: 'no-record'; autoRestart: false }
  | { disposition: 'recorded-delivery'; state: ExactResumeProjection; autoRestart: false }
  | { disposition: 'manual-review'; key: string; phase: PendingPhase; evidence: 'absent' | 'shape-conflict' | 'reviewable'; autoRestart: false };

function privateRegular(path: string, optional = false): void {
  let info;
  try { info = lstatSync(path); }
  catch (error) {
    if (optional && (error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  if (!info.isFile() || info.nlink !== 1 || info.uid !== process.getuid?.() || (info.mode & 0o077) !== 0) {
    throw new Error(DENY + ': expected one private regular file');
  }
}

function databasePath(directory: string): string {
  // Prototype support is deliberate and narrower than SQLite itself. macOS APFS
  // is the only native test environment; do not infer equivalent lock/fsync on
  // Windows, network shares, or an arbitrary mounted filesystem.
  if (process.platform !== 'darwin' || !isAbsolute(directory) ||
      realpathSync(directory) !== directory || statfsSync(directory).type !== APFS_DARWIN) {
    throw new Error(DENY + ': unsupported or noncanonical ledger directory');
  }
  const info = lstatSync(directory);
  if (!info.isDirectory() || info.uid !== process.getuid?.() || (info.mode & 0o777) !== 0o700) {
    throw new Error(DENY + ': expected a private owner-only directory');
  }
  return join(directory, DB_NAME);
}

function json(value: unknown): string {
  const raw = JSON.stringify(value);
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > MAX_JSON) throw new Error(DENY + ': invalid serialized record');
  return raw;
}

function column(db: DatabaseSync, pragma: string, key: string): unknown {
  return db.prepare(pragma).get()?.[key];
}

function encodeKey(key: string): string {
  if (!hex.test(key)) throw new Error(DENY + ': invalid logical key');
  return key;
}

function rowState(db: DatabaseSync, key: string): { owner: string; record: ExactResumeRecord; events: ExactResumeEvidence[]; state: ExactResumeProjection } | undefined {
  const row = db.prepare('SELECT owner, record, events FROM c2_delivery WHERE logical_key = ?').get(encodeKey(key));
  if (!row) return;
  try {
    if (typeof row.owner !== 'string' || !hex.test(row.owner) ||
        typeof row.record !== 'string' || typeof row.events !== 'string' ||
        Buffer.byteLength(row.record) > MAX_JSON || Buffer.byteLength(row.events) > MAX_JSON) throw new Error();
    const record = JSON.parse(row.record) as ExactResumeRecord;
    const events = JSON.parse(row.events) as ExactResumeEvidence[];
    if (!Array.isArray(events) || events.length > 4) throw new Error();
    let state = createExactResumeProjection(record);
    if (!state || state.key !== key) throw new Error();
    for (const event of events) {
      const next = advanceExactResume(state, event);
      if (!next.accepted || !next.changed) throw new Error();
      state = next.state;
    }
    return { owner: row.owner, record, events, state };
  } catch {
    throw new Error(DENY + ': corrupt or incompatible event history; manual review required');
  }
}

function transaction<T>(db: DatabaseSync, action: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = action();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch { /* Preserve original ambiguity; do not retry. */ }
    throw error;
  }
}

function open(directory: string, mode: 'initialize' | 'write' | 'read'): DatabaseSync {
  const path = databasePath(directory);
  if (mode === 'initialize') {
    // Explicit exclusive boot only. Reopen/recovery refuses missing state;
    // nothing silently recreates an erased or rolled-back live ledger.
    const fd = openSync(path, constants.O_RDWR | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    try {
      const info = fstatSync(fd);
      if (!info.isFile() || info.nlink !== 1) throw new Error(DENY + ': initialization identity');
    } finally { closeSync(fd); }
  }
  privateRegular(path);
  privateRegular(path + '-journal', true);
  // This prototype only supports the rollback-journal mode it initializes.
  for (const suffix of ['-wal', '-shm']) {
    try { lstatSync(path + suffix); throw new Error(DENY + ': unexpected WAL sidecar'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
  const db = new DatabaseSync(path, { readOnly: mode === 'read', allowExtension: false });
  try {
    db.exec('PRAGMA busy_timeout = 3000; PRAGMA trusted_schema = OFF');
    if (mode !== 'read') db.exec('PRAGMA synchronous = EXTRA; PRAGMA fullfsync = ON');
    if (mode === 'initialize') {
      if (column(db, 'PRAGMA journal_mode = DELETE', 'journal_mode') !== 'delete') throw new Error(DENY + ': unsupported journal mode');
      transaction(db, () => {
        db.exec(`CREATE TABLE c2_delivery (
          logical_key TEXT PRIMARY KEY NOT NULL,
          owner TEXT NOT NULL,
          record TEXT NOT NULL,
          events TEXT NOT NULL
        ) STRICT;
        PRAGMA user_version = ${SCHEMA};
        PRAGMA application_id = ${APP_ID};`);
      });
    }
    if (column(db, 'PRAGMA application_id', 'application_id') !== APP_ID ||
        column(db, 'PRAGMA user_version', 'user_version') !== SCHEMA ||
        column(db, 'PRAGMA journal_mode', 'journal_mode') !== 'delete' ||
        (mode !== 'read' && (column(db, 'PRAGMA synchronous', 'synchronous') !== 3 ||
          column(db, 'PRAGMA fullfsync', 'fullfsync') !== 1))) {
      throw new Error(DENY + ': incompatible schema or journal settings');
    }
    return db;
  } catch (error) { db.close(); throw error; }
}

/** Only explicit provisioning may create a ledger, in a dedicated private folder. */
export function initializeLocalRoleSessionLedger(directory: string): void {
  open(directory, 'initialize').close();
}

/**
 * Separate C2-only prototype. Does not acquire any native DSH lease, inspect
 * model identity, adopt a session, decide evidence provenance, or launch work.
 * Owner token serializes ordinary local writers and is not product authorization.
 */
export function openLocalRoleSessionLedger(directory: string) {
  const db = open(directory, 'write');
  return {
    claim(record: ExactResumeRecord): Claim {
      const saved = json(record);
      const state = createExactResumeProjection(JSON.parse(saved) as ExactResumeRecord);
      if (!state) throw new Error(DENY + ': invalid initial binding');
      return transaction(db, () => {
        // Another ordinary process cannot win the same key, even with another
        // session ID; do not return the existing owner's token to a loser.
        const owner = randomBytes(32).toString('hex');
        const inserted = db.prepare('INSERT INTO c2_delivery VALUES (?, ?, ?, ?) ON CONFLICT(logical_key) DO NOTHING').run(state.key, owner, saved, '[]');
        return inserted.changes === 1 ? { claimed: true, owner, state } : { claimed: false, key: state.key };
      });
    },
    append(key: string, owner: string, evidence: ExactResumeEvidence): RecordOutcome {
      const event = JSON.parse(json(evidence)) as ExactResumeEvidence;
      return transaction(db, () => {
        const previous = rowState(db, key);
        if (!previous) return { accepted: false, reason: 'missing' };
        if (!hex.test(owner) || previous.owner !== owner) return { accepted: false, reason: 'owner' };
        const transition = advanceExactResume(previous.state, event);
        if (!transition.accepted || !transition.changed) return transition;
        const history = [...previous.events, event];
        if (history.length > 4) throw new Error(DENY + ': invalid event count');
        const updated = db.prepare('UPDATE c2_delivery SET events = ? WHERE logical_key = ? AND owner = ?')
          .run(json(history), key, owner);
        if (updated.changes !== 1) throw new Error(DENY + ': owner changed before commit');
        return transition;
      });
    },
    close(): void { db.close(); },
  };
}

/**
 * Preflight for caller evidence access only; never substitutes for the atomic
 * owner check inside append. Returns no owner or state information.
 */
export function matchesLocalRoleSessionOwner(directory: string, key: string, candidate: string): boolean {
  if (!hex.test(key) || !hex.test(candidate)) return false;
  const db = open(directory, 'read');
  try {
    const owner = db.prepare('SELECT owner FROM c2_delivery WHERE logical_key = ?').get(key)?.owner;
    return typeof owner === 'string' && hex.test(owner) &&
      timingSafeEqual(Buffer.from(owner, 'hex'), Buffer.from(candidate, 'hex'));
  } finally { db.close(); }
}

/** Read-only operation: no implicit startup, state promotion, or owner token disclosure. */
export function inspectLocalRoleSessionLedger(directory: string, key: string): Snapshot | undefined {
  const db = open(directory, 'read');
  try {
    const row = rowState(db, key);
    return row && { key, state: row.state };
  } finally { db.close(); }
}

/**
 * Assess supplied offline evidence shape against the exact transition while
 * leaving persistent state unchanged. 'reviewable' is never authorization or
 * proof; missing/unknown/crash cases cannot enter a new native operation.
 */
export function reviewLocalRoleSessionLedger(directory: string, key: string, evidence?: ExactResumeEvidence): Reconcile {
  const snapshot = inspectLocalRoleSessionLedger(directory, key);
  if (!snapshot) return { disposition: 'no-record', autoRestart: false };
  const { state } = snapshot;
  if (state.phase.phase === 'delivered') return { disposition: 'recorded-delivery', state, autoRestart: false };
  const eligible = evidence?.kind === 'confirm-attach' || evidence?.kind === 'verify-delivery';
  const result = eligible ? advanceExactResume(state, evidence) : undefined;
  return {
    disposition: 'manual-review', key, phase: state.phase.phase, autoRestart: false,
    evidence: !evidence ? 'absent' : result?.accepted === true ? 'reviewable' : 'shape-conflict',
  };
}
