/**
 * Cross-tree managed-job event journal (PF-ROUTING-02B2, contract §1/§5).
 *
 * Implements the storage half of the 02B contract: the logical `projectKey`
 * partition (stable across worktrees), the append-only idempotent event log,
 * CAS transitions on `stateVersion`, the atomic terminal+outbox pair (one
 * txId, one commit point via a write-ahead marker), and crash/truncation
 * recovery that rebuilds `projections/runs.json` and the pending-delivery
 * outbox from the durable events.
 *
 * Deliberately excluded here (owned by PF-ROUTING-02B1 / the supervisor):
 * deadline decisions, takeover sequencing and any process control. This
 * module only stores what the supervisor decided, under the frozen
 * identifiers, and keeps the persisted pair consistent across crashes.
 *
 * All paths are derived from an explicit `ledgerRoot`; nothing is written
 * outside it. Concurrency on one projectKey is serialized with the shared
 * file lock, so several OS processes may append to the same partition.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { withLock } from './lock.ts';

import { projectAttemptObservations } from './attempt-observation.ts';

export const JOURNAL_POLICY_VERSION = '02B-contract-v1';
export const JOURNAL_SCHEMA_VERSION = 2;

/** Structured, human-readable failure. Never leaks a stack to the caller UX. */
export class JournalError extends Error {
  readonly code: string;
  readonly hint: string;
  readonly path: string | undefined;

  constructor(code: string, message: string, hint: string, path?: string) {
    super(message);
    this.name = 'JournalError';
    this.code = code;
    this.hint = hint;
    this.path = path;
  }
}

// ---------------------------------------------------------------------------
// projectKey (contract §1)
// ---------------------------------------------------------------------------

/**
 * Normalize a git remote URL into the key form: strip credentials, lowercase
 * the host (and scp-style user), drop the `.git` suffix, and unify the path
 * to a single leading slash. Port and path case are preserved.
 */
export function normalizeOrigin(origin: string): string {
  const raw = origin.trim();
  if (raw === '') {
    throw new JournalError('invalid_input', 'Origin is empty.', 'Pass a non-empty remote URL or use the local fallback.');
  }
  let rest = raw;
  const scheme = /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.exec(rest);
  if (scheme !== null) {
    rest = rest.slice(scheme[0].length);
  } else {
    // scp-style "[user@]host:path"
    const scp = /^(?:[^/@]+@)?([^/:]+):(?!\/)(.*)$/.exec(rest);
    if (scp !== null) rest = `${scp[1]}/${scp[2]}`;
  }
  const slash = rest.indexOf('/');
  let authority = slash === -1 ? rest : rest.slice(0, slash);
  const path = slash === -1 ? '' : rest.slice(slash);
  const at = authority.lastIndexOf('@');
  if (at !== -1) authority = authority.slice(at + 1);
  authority = authority.toLowerCase();
  let normalizedPath = path.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  normalizedPath = '/' + normalizedPath.replace(/^\/+/, '');
  normalizedPath = normalizedPath.replace(/\.git$/i, '');
  if (normalizedPath === '/') normalizedPath = '';
  return authority + normalizedPath;
}

/**
 * Derive the cross-worktree stable partition key (contract §1).
 * origin wins; without an origin the fallback uses the git common-dir
 * toplevel (shared by all worktrees), never a worktree absolute path.
 */
export function deriveProjectKey(input: {
  origin?: string | null;
  commonDirToplevel?: string | null;
  project: string;
}): string {
  const project = input.project?.trim();
  if (project === undefined || project === '') {
    throw new JournalError(
      'invalid_input',
      'Cannot derive a projectKey without a config project name.',
      'Provide the non-empty `project` value from .flow.json.',
    );
  }
  const origin = input.origin !== null && input.origin !== undefined ? input.origin.trim() : '';
  if (origin !== '') {
    return createHash('sha256').update(`${normalizeOrigin(origin)}\0${project}`, 'utf8').digest('hex');
  }
  const toplevel = input.commonDirToplevel?.trim();
  if (toplevel === undefined || toplevel === '') {
    throw new JournalError(
      'invalid_input',
      'Cannot derive a projectKey: no origin and no git common-dir toplevel.',
      'Configure a remote origin, or pass the common-dir toplevel for the local fallback.',
    );
  }
  return createHash('sha256').update(`local:${toplevel}\0${project}`, 'utf8').digest('hex');
}

function gitText(repoDir: string, args: string[]): string {
  try {
    return execFileSync('git', args, {
      cwd: repoDir,
      encoding: 'utf8',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    }).trim();
  } catch {
    return '';
  }
}

/** Resolve the projectKey from an actual repository directory (any worktree). */
export function resolveProjectKey(repoDir: string, project: string): string {
  const origin = gitText(repoDir, ['config', '--get', 'remote.origin.url']);
  let commonDir = gitText(repoDir, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  if (commonDir === '') commonDir = gitText(repoDir, ['rev-parse', '--git-common-dir']);
  const toplevel = commonDir === '' ? '' : dirname(resolve(repoDir, commonDir));
  return deriveProjectKey({
    origin: origin === '' ? null : origin,
    commonDirToplevel: toplevel === '' ? null : toplevel,
    project,
  });
}

// ---------------------------------------------------------------------------
// Event records
// ---------------------------------------------------------------------------

export interface EventInput {
  eventId: string;
  ts: string;
  runId: string;
  type: string;
  taskId?: string | null;
  attempt?: number | null;
  role?: string | null;
  profile?: string | null;
  actor?: string | null;
  txId?: string | null;
  stateVersionBefore?: number | null;
  stateVersionAfter?: number | null;
  planSnapshotDigest?: string | null;
  payload?: Record<string, unknown> | null;
  digestRef?: string | null;
}

/** Normalized persisted event (contract §5 minimal field set, schemaVersion=2). */
export interface JournalEvent {
  schemaVersion: number;
  policyVersion: string;
  eventId: string;
  ts: string;
  projectKey: string;
  runId: string;
  taskId: string | null;
  attempt: number | null;
  role: string | null;
  profile: string | null;
  actor: string | null;
  type: string;
  txId: string | null;
  stateVersionBefore: number | null;
  stateVersionAfter: number | null;
  planSnapshotDigest: string | null;
  payload: Record<string, unknown> | null;
  digestRef: string | null;
}

export type NotificationKind = 'terminal' | 'intervention';

/** Pending-delivery record materialized into `outbox/<notificationEventId>.json`. */
export interface OutboxRecord {
  notificationEventId: string;
  projectKey: string;
  runId: string;
  taskId: string | null;
  txId: string;
  kind: NotificationKind;
  status: 'pending' | 'in_flight' | 'acked';
  payload: Record<string, unknown>;
  enqueuedAt: string;
  sentAt: string | null;
  receivedAt: string | null;
  ackedAt: string | null;
  deliveries: Array<{ seq: number; deliveredAt: string; ackReturned?: boolean }>;
}

/** One line in acks.jsonl: an effective ack or a recorded duplicate no-op. */
export interface AckLine {
  notificationEventId: string;
  projectKey: string;
  runId: string | null;
  txId: string | null;
  receivedAt: string | null;
  ackedAt: string;
  duplicate: boolean;
  record?: OutboxRecord;
}

export interface RunProjection {
  runId: string;
  state: string | null;
  stateVersion: number;
  attempts: number[];
  terminal: {
    eventId: string;
    txId: string;
    finalState: string;
    stateVersionBefore: number;
    stateVersionAfter: number;
  } | null;
  notifications: Array<{ notificationEventId: string; txId: string; kind: string }>;
  events: JournalEvent[];
}

export type CrashPoint = 'prepared' | 'rows' | 'committed';

export interface CommitTransitionInput {
  runId: string;
  expectedStateVersion: number;
  txId: string;
  events: EventInput[];
  notification?: {
    rowEventId: string;
    notificationEventId: string;
    ts: string;
    kind: NotificationKind;
    payload?: Record<string, unknown>;
  };
  /** Test-only crash injection to prove recovery semantics. */
  crashAfter?: CrashPoint;
}

export interface RecoveryReport {
  truncatedLinesRemoved: number;
  markersFinalized: number;
  markersDiscarded: number;
  outboxRebuilt: string[];
  outboxOrphansRemoved: string[];
}

const LOCK_WAIT_MS = 5_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new JournalError('invalid_event', `Event field ${field} must be a non-empty string.`, `Provide ${field} on every journal event.`);
  }
  return value;
}

function nullableText(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.trim() === '') {
    throw new JournalError('invalid_event', `Event field ${field} must be a string or null.`, `Remove ${field} or pass a non-empty string.`);
  }
  return value;
}

function nullableInt(value: unknown, field: string): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new JournalError('invalid_event', `Event field ${field} must be a non-negative integer or null.`, `Remove ${field} or pass an integer.`);
  }
  return value;
}

function buildEvent(projectKey: string, input: EventInput, override?: { before: number; after: number }): JournalEvent {
  return {
    schemaVersion: JOURNAL_SCHEMA_VERSION,
    policyVersion: JOURNAL_POLICY_VERSION,
    eventId: requiredText(input.eventId, 'eventId'),
    ts: requiredText(input.ts, 'ts'),
    projectKey,
    runId: requiredText(input.runId, 'runId'),
    taskId: nullableText(input.taskId, 'taskId'),
    attempt: nullableInt(input.attempt, 'attempt'),
    role: nullableText(input.role, 'role'),
    profile: nullableText(input.profile, 'profile'),
    actor: nullableText(input.actor, 'actor'),
    type: requiredText(input.type, 'type'),
    txId: nullableText(input.txId, 'txId'),
    stateVersionBefore: override !== undefined ? override.before : nullableInt(input.stateVersionBefore, 'stateVersionBefore'),
    stateVersionAfter: override !== undefined ? override.after : nullableInt(input.stateVersionAfter, 'stateVersionAfter'),
    planSnapshotDigest: nullableText(input.planSnapshotDigest, 'planSnapshotDigest'),
    payload: input.payload === undefined || input.payload === null ? null : (input.payload as Record<string, unknown>),
    digestRef: nullableText(input.digestRef, 'digestRef'),
  };
}

function parseEventLine(line: string, projectKey: string): JournalEvent {
  const parsed: unknown = JSON.parse(line);
  if (!isRecord(parsed)) throw new SyntaxError('not an object');
  const event = buildEvent(projectKey, parsed as unknown as EventInput);
  if (typeof parsed.schemaVersion === 'number' && parsed.schemaVersion !== JOURNAL_SCHEMA_VERSION) {
    throw new JournalError('corrupt_journal', `Unsupported event schemaVersion ${parsed.schemaVersion}.`, 'Only schemaVersion=2 journals are readable by this reader.');
  }
  return event;
}

// ---------------------------------------------------------------------------
// Journal
// ---------------------------------------------------------------------------

export class JobJournal {
  readonly ledgerRoot: string;
  readonly projectKey: string;
  readonly partitionDir: string;
  readonly eventsFile: string;
  readonly acksFile: string;
  readonly outboxDir: string;
  readonly txDir: string;
  readonly projectionFile: string;
  private readonly lockPath: string;

  private constructor(ledgerRoot: string, projectKey: string) {
    this.ledgerRoot = ledgerRoot;
    this.projectKey = requiredText(projectKey, 'projectKey');
    this.partitionDir = join(ledgerRoot, 'projects', this.projectKey);
    this.eventsFile = join(this.partitionDir, 'events.jsonl');
    this.acksFile = join(this.partitionDir, 'acks.jsonl');
    this.outboxDir = join(this.partitionDir, 'outbox');
    this.txDir = join(this.partitionDir, 'tx');
    this.projectionFile = join(this.partitionDir, 'projections', 'runs.json');
    this.lockPath = join(this.partitionDir, 'journal.lock');
  }

  static open(ledgerRoot: string, projectKey: string): JobJournal {
    return new JobJournal(ledgerRoot, projectKey);
  }

  init(): void {
    mkdirSync(this.outboxDir, { recursive: true });
    mkdirSync(this.txDir, { recursive: true });
    mkdirSync(dirname(this.projectionFile), { recursive: true });
  }

  /** Run `fn` while holding this partition's cross-process lock. */
  exclusive<T>(fn: () => T): T {
    return withLock(this.lockPath, fn, { waitMs: LOCK_WAIT_MS, command: 'job-journal' });
  }

  // -- reads ---------------------------------------------------------------

  /** All durable events; a torn trailing line is ignored (recover() repairs it). */
  readEvents(): JournalEvent[] {
    return this.readEventsAndTail().events;
  }

  readAckLines(): AckLine[] {
    let text = '';
    try {
      text = readFileSync(this.acksFile, 'utf8');
    } catch {
      return [];
    }
    const lines: AckLine[] = [];
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue;
      try {
        const parsed: unknown = JSON.parse(line);
        if (!isRecord(parsed) || typeof parsed.notificationEventId !== 'string') continue;
        lines.push(parsed as unknown as AckLine);
      } catch {
        // Tolerate a torn ack tail; acks are observations, the events log is authoritative.
      }
    }
    return lines;
  }

  readOutboxRecords(): OutboxRecord[] {
    if (!existsSync(this.outboxDir)) return [];
    const records: OutboxRecord[] = [];
    for (const name of readdirSync(this.outboxDir).sort()) {
      if (!name.endsWith('.json')) continue;
      try {
        const parsed: unknown = JSON.parse(readFileSync(join(this.outboxDir, name), 'utf8'));
        if (isRecord(parsed) && typeof parsed.notificationEventId === 'string') records.push(parsed as unknown as OutboxRecord);
      } catch {
        // A corrupt outbox file is rebuilt from events by recover().
      }
    }
    return records;
  }

  /** Rebuild the run projections from durable events (order-independent aggregation). */
  projectRuns(): Map<string, RunProjection> {
    const runs = new Map<string, RunProjection>();
    for (const event of this.readEvents()) {
      let run = runs.get(event.runId);
      if (run === undefined) {
        run = { runId: event.runId, state: null, stateVersion: 0, attempts: [], terminal: null, notifications: [], events: [] };
        runs.set(event.runId, run);
      }
      run.events.push(event);
      if (event.stateVersionAfter !== null && event.stateVersionAfter > run.stateVersion) {
        run.stateVersion = event.stateVersionAfter;
      }
      if (event.type === 'attempt_started' && event.attempt !== null && !run.attempts.includes(event.attempt)) {
        run.attempts.push(event.attempt);
      }
      if (event.type === 'notification_enqueued' && event.payload !== null) {
        run.notifications.push({
          notificationEventId: String(event.payload.notificationEventId ?? ''),
          txId: event.txId ?? '',
          kind: String(event.payload.kind ?? 'terminal'),
        });
      }
    }
    for (const run of runs.values()) {
      // State-changing rows carry stateVersion; the notification row shares the
      // txId but is a derived side effect, so it never names the state.
      const stateEvents = run.events
        .filter((e) => e.stateVersionAfter !== null && e.type !== 'notification_enqueued')
        .sort((a, b) => (a.stateVersionAfter as number) - (b.stateVersionAfter as number));
      const last = stateEvents[stateEvents.length - 1];
      if (last !== undefined) run.state = stateName(last);
      const terminal = run.events.find((e) => e.type === 'terminal_recorded');
      if (terminal !== undefined && terminal.payload !== null) {
        run.terminal = {
          eventId: terminal.eventId,
          txId: terminal.txId ?? '',
          finalState: String(terminal.payload.finalState ?? ''),
          stateVersionBefore: terminal.stateVersionBefore ?? 0,
          stateVersionAfter: terminal.stateVersionAfter ?? 0,
        };
      }
    }
    return runs;
  }

  /** Persist `projections/runs.json` (derived cache; events stay authoritative). */
  syncProjection(): Map<string, RunProjection> {
    this.init();
    const runs = this.projectRuns();
    const ordered: Record<string, Omit<RunProjection, 'events'> & { eventIds: string[] }> = {};
    for (const [runId, run] of [...runs.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const { events, ...rest } = run;
      ordered[runId] = { ...rest, eventIds: events.map((e) => e.eventId) };
    }
    this.writeJson(this.projectionFile, { schemaVersion: JOURNAL_SCHEMA_VERSION, projectKey: this.projectKey, runs: ordered });
    return runs;
  }

  // -- writes ---------------------------------------------------------------

  /** A local marker, not a transport/outbox event. Re-evaluate while holding the same append lock. */
  recordAttemptIdleNotices(runId: string, nowMs: number): string[] {
    if (!Number.isFinite(new Date(nowMs).getTime())) return [];
    return this.exclusive(() => {
      const { events, tornLinePresent } = this.readEventsAndTail();
      if (tornLinePresent) throw new JournalError('pending_recovery', 'Journal has a torn tail.', 'Recover the journal before writing.', this.eventsFile);
      // Physical JSONL rows can precede the WAL commit point. A pending marker
      // makes this partition's snapshot provisional until journal recovery
      // settles it; do not append an unrelated marker behind tentative rows.
      if (existsSync(this.txDir) && readdirSync(this.txDir).some((name) => name.endsWith('.json'))) return [];
      const attempts = projectAttemptObservations(events.filter((event) => event.runId === runId), nowMs);
      const markers = attempts.flatMap(({ attempt, notice }) => notice?.state === 'due' && !events.some((row) => row.eventId === notice.eventId)
        ? [buildEvent(this.projectKey, { type: 'attempt_idle_notice', attempt, runId, eventId: notice.eventId, ts: new Date(nowMs).toISOString() })] : []);
      if (markers.length) this.appendEventLines(markers);
      return markers.map((marker) => marker.eventId);
    });
  }

  /** Idempotent append by (projectKey, eventId); duplicates are recorded no-ops. */
  appendEvent(input: EventInput): { status: 'appended' | 'duplicate_ignored'; eventId: string } {
    const eventId = requiredText(input.eventId, 'eventId');
    return this.exclusive(() => {
      this.init();
      const { events, tornLinePresent } = this.readEventsAndTail();
      if (tornLinePresent) {
        throw new JournalError(
          'pending_recovery',
          'The journal has a torn trailing line; refusing to append behind it.',
          'Run journal.recover() first; nothing was written.',
          this.eventsFile,
        );
      }
      if (events.some((e) => e.eventId === eventId)) {
        return { status: 'duplicate_ignored' as const, eventId };
      }
      const event = buildEvent(this.projectKey, input);
      this.appendEventLines([event]);
      return { status: 'appended' as const, eventId };
    });
  }

  /**
   * One CAS transition: compare (runId, expectedStateVersion), then commit the
   * whole tx (state events plus optional outbox notification) through a WAL
   * marker. The events append is the data write; flipping the marker to
   * `committed` is the commit point, so a crash anywhere is resolved by
   * recover() into either "nothing happened" or "full pair present".
   */
  commitTransition(input: CommitTransitionInput): { stateVersionBefore: number; stateVersionAfter: number; committed: boolean } {
    const { events: txInputs, notification } = input;
    if (!Array.isArray(txInputs) || txInputs.length === 0) {
      throw new JournalError('invalid_input', 'A transition needs at least one event.', 'Pass the CAS event list of this tx.');
    }
    const txId = requiredText(input.txId, 'txId');
    return this.exclusive(() => {
      this.init();
      const { events, tornLinePresent } = this.readEventsAndTail();
      if (tornLinePresent) {
        throw new JournalError(
          'pending_recovery',
          'The journal has a torn trailing line; refusing to commit behind it.',
          'Run journal.recover() first; nothing was written.',
          this.eventsFile,
        );
      }
      const txEventIds = txInputs.map((e) => requiredText(e.eventId, 'eventId'));
      const present = txEventIds.filter((id) => events.some((e) => e.eventId === id));
      if (present.length === txEventIds.length) {
        // Same tx already committed: idempotent success, no re-write.
        const storedAfter = Math.max(
          ...txEventIds.map((id) => events.find((e) => e.eventId === id)!.stateVersionAfter ?? 0),
        );
        const storedBefore = Math.min(
          ...txEventIds.map((id) => events.find((e) => e.eventId === id)!.stateVersionBefore ?? storedAfter),
        );
        return { stateVersionBefore: storedBefore, stateVersionAfter: storedAfter, committed: false };
      }
      if (present.length > 0) {
        throw new JournalError(
          'tx_conflict',
          `Tx ${txId} is partially present in the journal (e.g. ${present[0]}).`,
          'A half-written batch is corruption; run recover(), which rolls uncommitted txs back.',
          this.eventsFile,
        );
      }
      const current = this.runVersion(events, input.runId);
      if (current !== input.expectedStateVersion) {
        throw new JournalError(
          'cas_conflict',
          `Run ${input.runId} is at stateVersion ${current}, not the expected ${input.expectedStateVersion}; nothing was written.`,
          'Re-read the projection and retry with the current version.',
        );
      }
      const hasTerminal = txInputs.some((e) => e.type === 'terminal_recorded');
      if (hasTerminal && notification !== undefined) {
        const committedTerminal = events.find((e) => e.runId === input.runId && e.type === 'terminal_recorded');
        const txTerminal = txInputs.find((e) => e.type === 'terminal_recorded')!;
        if (committedTerminal !== undefined && committedTerminal.eventId !== txTerminal.eventId) {
          throw new JournalError(
            'terminal_conflict',
            `Run ${input.runId} already has a committed terminal (${committedTerminal.eventId}); a second terminal notification is refused (contract §5 I4).`,
            'Redeliver the existing notification eventId instead of creating a second terminal record.',
          );
        }
      }
      const versioned = txInputs.map((e) =>
        buildEvent(this.projectKey, { ...e, txId: e.txId ?? txId }, { before: current, after: current + 1 }),
      );
      let outbox: OutboxRecord | undefined;
      if (notification !== undefined) {
        const notificationEventId = requiredText(notification.notificationEventId, 'notificationEventId');
        outbox = {
          notificationEventId,
          projectKey: this.projectKey,
          runId: input.runId,
          taskId: versioned[0]?.taskId ?? null,
          txId,
          kind: notification.kind === 'intervention' ? 'intervention' : 'terminal',
          status: 'pending',
          payload: notification.payload ?? {},
          enqueuedAt: requiredText(notification.ts, 'notification.ts'),
          sentAt: null,
          receivedAt: null,
          ackedAt: null,
          deliveries: [],
        };
      }
      const marker = { txId, status: 'prepared' as const, lines: versioned.map((e) => JSON.stringify(e)), outbox: outbox ?? null };
      this.writeJson(join(this.txDir, `${txId}.json`), marker);
      if (input.crashAfter === 'prepared') throw this.injectedCrash(txId, 'prepared');

      this.appendEventLines(versioned);
      if (input.crashAfter === 'rows') throw this.injectedCrash(txId, 'rows');

      this.writeJson(join(this.txDir, `${txId}.json`), { ...marker, status: 'committed' as const });
      if (input.crashAfter === 'committed') throw this.injectedCrash(txId, 'committed');

      if (outbox !== undefined) this.writeOutboxRecord(outbox);
      rmSync(join(this.txDir, `${txId}.json`), { force: true });
      this.syncProjection();
      return { stateVersionBefore: current, stateVersionAfter: current + 1, committed: true };
    });
  }

  writeOutboxRecord(record: OutboxRecord): void {
    this.init();
    this.writeJson(join(this.outboxDir, `${record.notificationEventId}.json`), record);
  }

  removeOutboxRecord(notificationEventId: string): void {
    unlinkSync(join(this.outboxDir, `${notificationEventId}.json`));
  }

  appendAckLine(line: AckLine): void {
    this.init();
    const fd = openSync(this.acksFile, 'a');
    try {
      writeFileSync(fd, `${JSON.stringify(line)}\n`, 'utf8');
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  }

  // -- recovery --------------------------------------------------------------

  /**
   * Crash/truncation recovery (contract §5):
   * - drop a torn trailing line;
   * - roll back `prepared` markers completely (their rows must not survive),
   *   so "terminal recorded / no outbox" cannot leak from an uncommitted tx;
   * - roll forward `committed` markers: complete the batch rows and rebuild
   *   the missing outbox record by txId ("recovery re-delivers by txId");
   * - delete outbox orphans (no committed pair, or already authoritatively
   *   acked);
   * - rebuild any committed-but-missing outbox record from its event row.
   */
  recover(): RecoveryReport {
    return this.exclusive(() => {
      this.init();
      const report: RecoveryReport = {
        truncatedLinesRemoved: 0,
        markersFinalized: 0,
        markersDiscarded: 0,
        outboxRebuilt: [],
        outboxOrphansRemoved: [],
      };
      const { lines, events, tornTail } = this.readRawLines();
      let working = [...events];
      let workingLines = [...lines];

      if (tornTail !== null) {
        // events never contained the torn line; only drop it from the raw lines.
        report.truncatedLinesRemoved += 1;
        workingLines = workingLines.slice(0, workingLines.length - 1);
      }

      const markers = existsSync(this.txDir)
        ? readdirSync(this.txDir)
            .filter((name) => name.endsWith('.json'))
            .map((name) => {
              try {
                const parsed: unknown = JSON.parse(readFileSync(join(this.txDir, name), 'utf8'));
                return isRecord(parsed) ? (parsed as { txId?: string; status?: string; lines?: string[]; outbox?: OutboxRecord | null }) : null;
              } catch {
                return null;
              }
            })
            .filter((m): m is { txId: string; status: string; lines: string[]; outbox: OutboxRecord | null } => m !== null && typeof m.txId === 'string' && typeof m.status === 'string' && Array.isArray(m.lines))
        : [];

      for (const marker of markers) {
        const markerPath = join(this.txDir, `${marker.txId}.json`);
        const markerEventIds = marker.lines
          .map((line) => {
            try {
              const parsed: unknown = JSON.parse(line);
              return isRecord(parsed) && typeof parsed.eventId === 'string' ? parsed.eventId : null;
            } catch {
              return null;
            }
          })
          .filter((id): id is string => id !== null);
        if (marker.status !== 'committed') {
          // Uncommitted tx: its rows (all or partially appended) must not survive.
          working = working.filter((e) => !markerEventIds.includes(e.eventId));
          workingLines = working.map((e) => JSON.stringify(e));
          report.markersDiscarded += 1;
        } else {
          // Committed tx: finish the batch, then the outbox.
          for (const line of marker.lines) {
            let id = '';
            try {
              const parsed: unknown = JSON.parse(line);
              id = isRecord(parsed) && typeof parsed.eventId === 'string' ? parsed.eventId : '';
            } catch {
              id = '';
            }
            if (id !== '' && !working.some((e) => e.eventId === id)) working.push(parseEventLine(line, this.projectKey));
          }
          workingLines = working.map((e) => JSON.stringify(e));
          if (marker.outbox !== null && marker.outbox !== undefined) {
            const acked = this.readAckLines().some((l) => !l.duplicate && l.notificationEventId === marker.outbox!.notificationEventId);
            const filePath = join(this.outboxDir, `${marker.outbox.notificationEventId}.json`);
            if (!acked && !existsSync(filePath)) {
              this.writeOutboxRecord({ ...marker.outbox, status: 'pending', sentAt: null, deliveries: [] });
              report.outboxRebuilt.push(marker.outbox.notificationEventId);
            }
          }
          report.markersFinalized += 1;
        }
        rmSync(markerPath, { force: true });
      }

      if (tornTail !== null || markers.length > 0) {
        this.rewriteEvents(workingLines);
      } else {
        // Re-validate the file still parses cleanly even with no repair needed.
        working = this.readEventsAndTail().events;
      }

      // Committed notification_enqueued rows must have an outbox record unless acked.
      const ackedIds = new Set(this.readAckLines().filter((l) => !l.duplicate).map((l) => l.notificationEventId));
      const committedNotificationIds = new Map<string, JournalEvent>();
      for (const event of working) {
        if (event.type === 'notification_enqueued' && event.payload !== null) {
          const nid = event.payload.notificationEventId;
          if (typeof nid === 'string' && nid !== '') committedNotificationIds.set(nid, event);
        }
      }
      for (const [nid, event] of committedNotificationIds) {
        if (ackedIds.has(nid)) continue;
        if (!existsSync(join(this.outboxDir, `${nid}.json`))) {
          this.writeOutboxRecord({
            notificationEventId: nid,
            projectKey: this.projectKey,
            runId: event.runId,
            taskId: event.taskId,
            txId: event.txId ?? '',
            kind: event.payload?.kind === 'intervention' ? 'intervention' : 'terminal',
            status: 'pending',
            payload: (event.payload as Record<string, unknown>) ?? {},
            enqueuedAt: event.ts,
            sentAt: null,
            receivedAt: null,
            ackedAt: null,
            deliveries: [],
          });
          report.outboxRebuilt.push(nid);
        }
      }

      // Orphan outbox files: no committed pair, or the ack is authoritative.
      for (const record of this.readOutboxRecords()) {
        const backed = committedNotificationIds.has(record.notificationEventId);
        if (!backed || ackedIds.has(record.notificationEventId)) {
          rmSync(join(this.outboxDir, `${record.notificationEventId}.json`), { force: true });
          report.outboxOrphansRemoved.push(record.notificationEventId);
        }
      }

      this.syncProjection();
      return report;
    });
  }

  // -- internals --------------------------------------------------------------

  private injectedCrash(txId: string, point: CrashPoint): JournalError {
    return new JournalError('injected_crash', `Simulated crash after the "${point}" phase of tx ${txId}.`, 'Run recover(); the WAL marker decides rollback vs roll-forward.');
  }

  private runVersion(events: JournalEvent[], runId: string): number {
    let version = 0;
    for (const event of events) {
      if (event.runId === runId && event.stateVersionAfter !== null && event.stateVersionAfter > version) version = event.stateVersionAfter;
    }
    return version;
  }

  private readRawLines(): { lines: string[]; events: JournalEvent[]; tornTail: string | null } {
    let text = '';
    try {
      text = readFileSync(this.eventsFile, 'utf8');
    } catch {
      return { lines: [], events: [], tornTail: null };
    }
    const raw = text.split('\n').filter((line) => line.trim() !== '');
    const events: JournalEvent[] = [];
    let tornTail: string | null = null;
    for (let i = 0; i < raw.length; i += 1) {
      try {
        events.push(parseEventLine(raw[i], this.projectKey));
      } catch (error) {
        const recoverable = error instanceof SyntaxError || (error instanceof JournalError && error.code === 'invalid_event');
        if (i === raw.length - 1 && recoverable) {
          tornTail = raw[i];
        } else {
          throw new JournalError('corrupt_journal', 'The journal has a corrupt line that is not at the tail.', 'Restore events.jsonl from backup or quarantine the partition; nothing further was written.', this.eventsFile);
        }
      }
    }
    return { lines: raw, events, tornTail };
  }

  private readEventsAndTail(): { events: JournalEvent[]; tornLinePresent: boolean } {
    const { events, tornTail } = this.readRawLines();
    return { events, tornLinePresent: tornTail !== null };
  }

  private rewriteEvents(lines: string[]): void {
    const tempPath = `${this.eventsFile}.tmp-${process.pid}`;
    const fd = openSync(tempPath, 'w');
    try {
      if (lines.length > 0) writeFileSync(fd, `${lines.join('\n')}\n`, 'utf8');
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(tempPath, this.eventsFile);
  }

  private appendEventLines(events: JournalEvent[]): void {
    const payload = `${events.map((e) => JSON.stringify(e)).join('\n')}\n`;
    const fd = openSync(this.eventsFile, 'a');
    try {
      writeSyncAll(fd, payload);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
  }

  private writeJson(path: string, value: unknown): void {
    mkdirSync(dirname(path), { recursive: true });
    const tempPath = `${path}.tmp-${process.pid}`;
    writeFileSync(tempPath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
    renameSync(tempPath, path);
  }
}

function writeSyncAll(fd: number, text: string): void {
  const buffer = Buffer.from(text, 'utf8');
  let written = 0;
  while (written < buffer.length) {
    written += writeSync(fd, buffer, written, buffer.length - written);
  }
}

function stateName(event: JournalEvent): string | null {
  switch (event.type) {
    case 'job_submitted':
      return 'queued';
    case 'attempt_started':
      return 'running';
    case 'extension_granted':
      return 'extended';
    case 'needs_assignment_entered':
      return 'needs_assignment';
    case 'terminal_recorded':
      return event.payload !== null ? String(event.payload.finalState ?? '') : null;
    default:
      return null;
  }
}

/**
 * v1-compatible projection row (contract §5): old readers (agent-runs.jsonl
 * shape) must not count exit-0-missing-receipt as success; v1 has no
 * missing_receipt class, so it projects as exitCode=0 / failure="other".
 */
export function projectV1AgentRunRow(input: {
  exitCode: number;
  deliveryFailure: string | null;
  delivered: boolean | null;
  ok: boolean | null;
}): { schemaVersion: 1; exitCode: number; failure: 'none' | 'other'; delivered: boolean | null; ok: boolean | null } {
  const failure = input.exitCode === 0 && input.deliveryFailure !== null ? 'other' : 'none';
  return { schemaVersion: 1, exitCode: input.exitCode, failure, delivered: input.delivered, ok: input.ok };
}
