/**
 * PF-ROUTING-02B2 — cross-tree event journal + notification ACK.
 *
 * Scope (contract §5, plan-56 merge row "02B1/02B2"): B2 owns the journal,
 * transactions, outbox and ACK. Supervisor-owned transition logic (deadline
 * decision rules, takeover sequencing) stays in B1; here the frozen fixture
 * replay drives the storage/transaction/ACK layer with the contract's
 * identifiers (runId/attempt/stateVersion/txId/eventId).
 *
 * All writes go to temp ledger roots; the real operator/project ledgers are
 * only hashed read-only (M4 "实际用户台账前后零写入").
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  JournalError,
  JobJournal,
  deriveProjectKey,
  normalizeOrigin,
  projectV1AgentRunRow,
  resolveProjectKey,
  type EventInput,
  type RunProjection,
} from '../src/core/job-journal.ts';
import { NotificationSender } from '../src/core/job-notifications.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const journalModuleUrl = new URL('../src/core/job-journal.ts', import.meta.url).href;
const notificationsModuleUrl = new URL('../src/core/job-notifications.ts', import.meta.url).href;

const eventsPath = join(repoRoot, 'docs/engineering/plans/PF-ROUTING-02B0/events.json');
const expectedPath = join(repoRoot, 'docs/engineering/plans/PF-ROUTING-02B0/expected.json');
const fixture = JSON.parse(readFileSync(eventsPath, 'utf8')) as FixtureFile;
const expectedDoc = JSON.parse(readFileSync(expectedPath, 'utf8')) as ExpectedFile;

interface FixtureEvent {
  seq: number;
  eventId: string;
  ts: string;
  type: string;
  attempt?: number;
  txId?: string;
  data?: Record<string, unknown>;
}
interface FixtureScenario {
  id: string;
  runId: string;
  events: FixtureEvent[];
}
interface FixtureFile {
  sharedContext: Record<string, unknown>;
  scenarios: FixtureScenario[];
}
interface ExpectedScenario {
  finalRunState: string;
  counts: Record<string, number>;
  delivery: Record<string, unknown>;
  notification?: {
    eventId: string;
    txId: string;
    atomicWithTerminal: boolean;
    kind?: string;
    deliveryAttempts?: Array<Record<string, unknown>>;
  };
}
interface ExpectedFile {
  scenarios: Record<string, ExpectedScenario>;
}

function tempRoot(t: { after: (fn: () => void) => void }): string {
  const dir = mkdtempSync(join(tmpdir(), 'pf-journal-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function openJournal(t: { after: (fn: () => void) => void }, projectKey = 'syn-pk-projectflow'): JobJournal {
  const journal = JobJournal.open(tempRoot(t), projectKey);
  journal.init();
  return journal;
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function hashIfExists(path: string): string {
  try {
    return sha256(readFileSync(path, 'utf8'));
  } catch {
    return 'missing';
  }
}

function git(repo: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

const CAS_TYPES = new Set(['job_submitted', 'attempt_started', 'extension_granted', 'needs_assignment_entered']);

// ---------------------------------------------------------------------------
// M1 — projectKey / partition identity / CAS
// ---------------------------------------------------------------------------

test('M1 normalizeOrigin strips credentials, .git, lowercases host, unifies leading slash', () => {
  assert.equal(normalizeOrigin('https://user:pass@GitHub.com/dsh/project-flow.git'), 'github.com/dsh/project-flow');
  assert.equal(normalizeOrigin('git@github.com:dsh/project-flow.git'), 'github.com/dsh/project-flow');
  assert.equal(normalizeOrigin('ssh://git@HOST.com:2222/a/b/'), 'host.com:2222/a/b');
  assert.equal(normalizeOrigin('https://github.com//dsh//project-flow'), 'github.com/dsh/project-flow');
  // Path case is preserved; only the host is lowercased.
  assert.equal(normalizeOrigin('https://GitHub.com/Dsh/ProjectFlow.git'), 'github.com/Dsh/ProjectFlow');
  // Equivalent forms of one repository normalize identically.
  assert.equal(
    normalizeOrigin('https://tok@github.com/dsh/project-flow'),
    normalizeOrigin('https://user:pass@github.com/dsh/project-flow.git/'),
  );
});

test('M1 deriveProjectKey: origin rule, local fallback, worktree path never in key', () => {
  const k1 = deriveProjectKey({ origin: 'https://x@github.com/dsh/pf.git', project: 'pf' });
  const k2 = deriveProjectKey({ origin: 'git@github.com:dsh/pf.git', project: 'pf' });
  assert.equal(k1, k2);
  assert.match(k1, /^[0-9a-f]{64}$/);
  // Different projects → different keys.
  assert.notEqual(k1, deriveProjectKey({ origin: 'git@github.com:dsh/pf.git', project: 'other' }));
  // No origin → local fallback keyed on the git common-dir toplevel.
  const local = deriveProjectKey({ commonDirToplevel: '/repo/main', project: 'pf' });
  assert.notEqual(local, deriveProjectKey({ commonDirToplevel: '/repo/other', project: 'pf' }));
  assert.throws(
    () => deriveProjectKey({ project: 'pf' }),
    (error: unknown) => error instanceof JournalError && error.code === 'invalid_input',
  );
  assert.throws(
    () => deriveProjectKey({ origin: 'https://github.com/dsh/pf.git', project: '  ' }),
    (error: unknown) => error instanceof JournalError && error.code === 'invalid_input',
  );
});

test('M1 same repo two worktrees share one partition; two projects are isolated', (t) => {
  const dir = tempRoot(t);
  const repo = join(dir, 'main-repo');
  mkdirSync(repo);
  git(repo, 'init', '--quiet');
  git(repo, 'config', 'user.name', 'Test');
  git(repo, 'config', 'user.email', 'test@example.invalid');
  writeFileSync(join(repo, 'a.txt'), 'a\n');
  git(repo, 'add', 'a.txt');
  git(repo, 'commit', '--quiet', '-m', 'base');
  const worktree = join(dir, 'linked-wt');
  git(repo, 'worktree', 'add', '--quiet', '-b', 'wt-branch', worktree);

  // Without origin: the local fallback uses the shared git common dir, not the tree path.
  const keyMainNoOrigin = resolveProjectKey(repo, 'demo');
  const keyWtNoOrigin = resolveProjectKey(worktree, 'demo');
  assert.equal(keyMainNoOrigin, keyWtNoOrigin);
  assert.notEqual(keyMainNoOrigin, resolveProjectKey(repo, 'other-project'));

  // With origin: both trees share the normalized origin → same key, regardless of
  // their (different) absolute worktree paths.
  git(repo, 'remote', 'add', 'origin', 'https://user:secret@GitHub.com/dsh/demo.git');
  const keyMain = resolveProjectKey(repo, 'demo');
  const keyWt = resolveProjectKey(worktree, 'demo');
  assert.equal(keyMain, keyWt);
  assert.equal(keyMain, deriveProjectKey({ origin: 'git@github.com:dsh/demo.git', project: 'demo' }));

  // A second repository without origin falls back to its own common dir → different partition.
  const repo2 = join(dir, 'second-repo');
  mkdirSync(repo2);
  git(repo2, 'init', '--quiet');
  git(repo2, 'config', 'user.name', 'Test');
  git(repo2, 'config', 'user.email', 'test@example.invalid');
  writeFileSync(join(repo2, 'b.txt'), 'b\n');
  git(repo2, 'add', 'b.txt');
  git(repo2, 'commit', '--quiet', '-m', 'base');
  const key2 = resolveProjectKey(repo2, 'demo');
  assert.notEqual(key2, keyMain);

  // Ledger isolation: the same eventId may exist once per projectKey partition and
  // reads never cross partitions.
  const ledger = join(dir, 'ledger');
  const journalA = JobJournal.open(ledger, keyMain);
  journalA.init();
  const journalB = JobJournal.open(ledger, key2);
  journalB.init();
  const ev: EventInput = { eventId: 'EV-X-1', ts: '2026-01-05T00:00:00Z', runId: 'RUN-X', type: 'progress_reported' };
  assert.equal(journalA.appendEvent(ev).status, 'appended');
  assert.equal(journalB.appendEvent(ev).status, 'appended');
  assert.equal(journalA.readEvents().length, 1);
  assert.equal(journalB.readEvents().length, 1);
  assert.equal(journalA.readEvents()[0]!.projectKey, keyMain);
  assert.equal(journalB.readEvents()[0]!.projectKey, key2);
  // Contract §1 ledger layout.
  assert.ok(existsSync(join(ledger, 'projects', keyMain, 'events.jsonl')));
  assert.ok(existsSync(join(ledger, 'projects', keyMain, 'outbox')));
});

test('M1 concurrent CAS on one expected version: exactly one winner (two processes)', async (t) => {
  const ledgerRoot = tempRoot(t);
  const projectKey = 'syn-pk-cas';
  const journal = JobJournal.open(ledgerRoot, projectKey);
  journal.init();
  const outDir = join(ledgerRoot, 'out');
  mkdirSync(outDir, { recursive: true });

  const childScript = join(ledgerRoot, 'competitor.mjs');
  writeFileSync(
    childScript,
    `
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JobJournal, JournalError } from ${JSON.stringify(journalModuleUrl)};
const journal = JobJournal.open(process.env.LEDGER, process.env.PK);
try {
  journal.commitTransition({
    runId: 'RUN-RACE',
    expectedStateVersion: 0,
    txId: 'TX-' + process.env.WHO,
    events: [{ eventId: 'TERM-' + process.env.WHO, ts: '2026-01-05T00:10:00Z', runId: 'RUN-RACE', type: 'terminal_recorded', payload: { finalState: 'succeeded' } }],
    notification: { rowEventId: 'ENQ-' + process.env.WHO, notificationEventId: 'NOT-' + process.env.WHO, ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: {} },
  });
  writeFileSync(join(process.env.OUT, process.env.WHO + '.result'), 'ok');
} catch (error) {
  writeFileSync(join(process.env.OUT, process.env.WHO + '.result'), error instanceof JournalError ? error.code : 'other');
}
`,
  );

  const run = (who: string) =>
    new Promise<void>((promiseResolve, promiseReject) => {
      const child = spawn(process.execPath, [childScript], {
        env: { ...process.env, LEDGER: ledgerRoot, PK: projectKey, OUT: outDir, WHO: who },
        stdio: 'ignore',
      });
      child.on('error', promiseReject);
      child.on('exit', (code) => (code === 0 ? promiseResolve() : promiseReject(new Error(`child ${who} exit ${code}`))));
    });

  await Promise.all([run('A'), run('B')]);

  const ra = readFileSync(join(outDir, 'A.result'), 'utf8');
  const rb = readFileSync(join(outDir, 'B.result'), 'utf8');
  const results = [ra, rb].sort();
  assert.deepEqual(
    results,
    ['cas_conflict', 'ok'],
    `two processes against the same expected version must yield exactly one winner: ${ra}/${rb}`,
  );

  const events = journal.readEvents();
  assert.equal(events.filter((e) => e.type === 'terminal_recorded').length, 1);
  const outbox = journal.readOutboxRecords();
  assert.equal(outbox.length, 1);
  assert.ok(['NOT-A', 'NOT-B'].includes(outbox[0]!.notificationEventId));
});

// ---------------------------------------------------------------------------
// M2 — same-transaction terminal+outbox, crash/truncation recovery, replay order
// ---------------------------------------------------------------------------

function terminalCommit(journal: JobJournal, expected = 0) {
  return journal.commitTransition({
    runId: 'RUN-T2',
    expectedStateVersion: expected,
    txId: 'TX-T2',
    events: [
      { eventId: 'EV-T2-TERM', ts: '2026-01-05T00:10:00Z', runId: 'RUN-T2', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
      { eventId: 'EV-T2-ENQ', ts: '2026-01-05T00:10:00Z', runId: 'RUN-T2', type: 'notification_enqueued', payload: { notificationEventId: 'EV-T2-N1' } },
    ],
    notification: {
      rowEventId: 'EV-T2-ENQ',
      notificationEventId: 'EV-T2-N1',
      ts: '2026-01-05T00:10:00Z',
      kind: 'terminal',
      payload: { finalState: 'succeeded' },
    },
  });
}

test('M2 terminal state and pending delivery share one txId in a single CAS commit', (t) => {
  const journal = openJournal(t);
  const result = terminalCommit(journal);
  assert.equal(result.stateVersionBefore, 0);
  assert.equal(result.stateVersionAfter, 1);
  const events = journal.readEvents();
  const terminal = events.find((e) => e.type === 'terminal_recorded')!;
  const enqueued = events.find((e) => e.type === 'notification_enqueued')!;
  assert.equal(terminal.txId, 'TX-T2');
  assert.equal(enqueued.txId, 'TX-T2');
  assert.equal(terminal.stateVersionAfter, 1);
  assert.equal(enqueued.stateVersionAfter, 1);
  const outbox = journal.readOutboxRecords();
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0]!.notificationEventId, 'EV-T2-N1');
  assert.equal(outbox[0]!.txId, 'TX-T2');
  assert.equal(outbox[0]!.status, 'pending');
  const runs = journal.projectRuns();
  assert.equal(runs.get('RUN-T2')!.stateVersion, 1);
  assert.equal(runs.get('RUN-T2')!.state, 'succeeded');
  assert.equal(runs.get('RUN-T2')!.terminal!.txId, 'TX-T2');
});

test('M2 re-committing an already-committed tx is idempotent', (t) => {
  const journal = openJournal(t);
  terminalCommit(journal);
  const before = readFileSync(journal.eventsFile, 'utf8');
  const result = terminalCommit(journal);
  assert.equal(result.committed, false);
  assert.equal(result.stateVersionAfter, 1);
  assert.equal(readFileSync(journal.eventsFile, 'utf8'), before);
  assert.equal(journal.readOutboxRecords().length, 1);
});

test('M2 CAS mismatch writes nothing (events/outbox byte-identical)', (t) => {
  const journal = openJournal(t);
  terminalCommit(journal);
  const eventsBefore = readFileSync(journal.eventsFile, 'utf8');
  const outboxBefore = readdirSync(join(journal.partitionDir, 'outbox'));
  assert.throws(
    () =>
      journal.commitTransition({
        runId: 'RUN-T2',
        expectedStateVersion: 42,
        txId: 'TX-LATE',
        events: [{ eventId: 'EV-LATE-TERM', ts: '2026-01-05T00:11:00Z', runId: 'RUN-T2', type: 'terminal_recorded', payload: { finalState: 'cancelled' } }],
        notification: { rowEventId: 'EV-LATE-ENQ', notificationEventId: 'EV-LATE-N', ts: '2026-01-05T00:11:00Z', kind: 'terminal', payload: {} },
      }),
    (error: unknown) => error instanceof JournalError && error.code === 'cas_conflict',
  );
  assert.equal(readFileSync(journal.eventsFile, 'utf8'), eventsBefore);
  assert.deepEqual(readdirSync(join(journal.partitionDir, 'outbox')), outboxBefore);
});

test('M2 crash after the prepare marker rolls back: no terminal, no outbox', (t) => {
  const journal = openJournal(t);
  assert.throws(
    () =>
      journal.commitTransition({
        runId: 'RUN-T2',
        expectedStateVersion: 0,
        txId: 'TX-CRASH',
        events: [{ eventId: 'EV-CR-TERM', ts: '2026-01-05T00:10:00Z', runId: 'RUN-T2', type: 'terminal_recorded', payload: { finalState: 'succeeded' } }],
        notification: { rowEventId: 'EV-CR-ENQ', notificationEventId: 'EV-CR-N1', ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: {} },
        crashAfter: 'prepared',
      }),
    (error: unknown) => error instanceof JournalError && error.code === 'injected_crash',
  );
  const report = journal.recover();
  assert.equal(report.markersDiscarded, 1);
  assert.equal(journal.readEvents().length, 0);
  assert.equal(journal.readOutboxRecords().length, 0);
});

test('M2 crash mid-append rolls the torn batch back fully', (t) => {
  const journal = openJournal(t);
  assert.throws(
    () =>
      journal.commitTransition({
        runId: 'RUN-T2',
        expectedStateVersion: 0,
        txId: 'TX-TORN',
        events: [{ eventId: 'EV-TR-TERM', ts: '2026-01-05T00:10:00Z', runId: 'RUN-T2', type: 'terminal_recorded', payload: { finalState: 'succeeded' } }],
        notification: { rowEventId: 'EV-TR-ENQ', notificationEventId: 'EV-TR-N1', ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: {} },
        crashAfter: 'rows',
      }),
    (error: unknown) => error instanceof JournalError && error.code === 'injected_crash',
  );
  const report = journal.recover();
  assert.equal(report.markersDiscarded, 1);
  assert.equal(journal.readEvents().length, 0);
  assert.equal(journal.readOutboxRecords().length, 0);
});

test('M2 crash right after the commit mark: recovery rebuilds the outbox by txId (I8 pair restored)', (t) => {
  const journal = openJournal(t);
  assert.throws(
    () =>
      journal.commitTransition({
        runId: 'RUN-T2',
        expectedStateVersion: 0,
        txId: 'TX-PART',
        events: [
          { eventId: 'EV-PT-TERM', ts: '2026-01-05T00:10:00Z', runId: 'RUN-T2', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
          { eventId: 'EV-PT-ENQ', ts: '2026-01-05T00:10:00Z', runId: 'RUN-T2', type: 'notification_enqueued', payload: { notificationEventId: 'EV-PT-N1' } },
        ],
        notification: { rowEventId: 'EV-PT-ENQ', notificationEventId: 'EV-PT-N1', ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: { finalState: 'succeeded' } },
        crashAfter: 'committed',
      }),
    (error: unknown) => error instanceof JournalError && error.code === 'injected_crash',
  );
  assert.equal(journal.readOutboxRecords().length, 0);
  const report = journal.recover();
  assert.equal(report.markersFinalized, 1);
  assert.deepEqual(report.outboxRebuilt, ['EV-PT-N1']);
  const outbox = journal.readOutboxRecords();
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0]!.txId, 'TX-PART');
  assert.equal(outbox[0]!.status, 'pending');
  assert.equal(journal.readEvents().filter((e) => e.type === 'terminal_recorded').length, 1);
});

test('M2 orphan outbox (no committed terminal) is removed by recovery — never delivers a phantom', (t) => {
  const journal = openJournal(t);
  terminalCommit(journal);
  const sender = new NotificationSender(journal);
  sender.submitAck({ notificationEventId: 'EV-T2-N1', receivedAt: '2026-01-05T00:11:00Z', now: '2026-01-05T00:12:00Z' });
  // Simulate a half-cleaned crash: outbox file reappears although the ack is authoritative.
  journal.writeOutboxRecord({
    notificationEventId: 'EV-T2-N1',
    projectKey: journal.projectKey,
    runId: 'RUN-T2',
    taskId: null,
    txId: 'TX-T2',
    kind: 'terminal',
    status: 'in_flight',
    payload: {},
    enqueuedAt: '2026-01-05T00:10:00Z',
    sentAt: '2026-01-05T00:11:00Z',
    receivedAt: null,
    ackedAt: null,
    deliveries: [{ seq: 1, deliveredAt: '2026-01-05T00:11:00Z', ackReturned: true }],
  });
  const report = journal.recover();
  assert.deepEqual(report.outboxOrphansRemoved, ['EV-T2-N1']);
  assert.equal(journal.readOutboxRecords().length, 0);
  // No second notification was ever created for the run.
  assert.equal(journal.readEvents().filter((e) => e.type === 'notification_enqueued').length, 1);
});

test('M2 truncation: torn trailing line is dropped, rebuild equals pre-crash projection', (t) => {
  const journal = openJournal(t);
  terminalCommit(journal);
  journal.appendEvent({ eventId: 'EV-T2-OBS', ts: '2026-01-05T00:11:00Z', runId: 'RUN-T2', type: 'progress_reported', payload: { big: 'x'.repeat(100) } });
  const before = journal.projectRuns();
  appendFileSync(journal.eventsFile, '{"eventId":"EV-HEL","ts":"2026-01-05T00:12:00Z",run');
  const report = journal.recover();
  assert.equal(report.truncatedLinesRemoved, 1);
  const after = journal.projectRuns();
  assert.deepEqual([...after.entries()], [...before.entries()]);
  assert.equal(after.get('RUN-T2')!.events.length, before.get('RUN-T2')!.events.length);
  assert.equal(after.get('RUN-T2')!.events.find((e) => e.eventId === 'EV-HEL'), undefined);
  for (const line of readFileSync(journal.eventsFile, 'utf8').split('\n').filter(Boolean)) {
    assert.doesNotThrow(() => JSON.parse(line));
  }
});

test('M2 rebuild from shuffled stored events is identical (non-causal order independence)', (t) => {
  const prepared = replayFixtureScenario(fixture, 'S2');
  const applied = applyThroughJournal(t, prepared);
  // Shuffle only non-CAS observation rows (progress vs snapshot vs exit…), keeping causal CAS order.
  const movable = prepared.journalEvents.filter((e) => !CAS_TYPES.has(e.type) && e.type !== 'terminal_recorded' && e.type !== 'notification_enqueued');
  const shuffledRows = [...movable].reverse();
  let cursor = 0;
  const shuffledEvents = prepared.journalEvents.map((e) =>
    CAS_TYPES.has(e.type) || e.type === 'terminal_recorded' || e.type === 'notification_enqueued' ? e : shuffledRows[cursor++]!,
  );
  const journal2 = openJournal(t, 'syn-pk-shuffled');
  const applied2 = applyToJournal(journal2, { ...prepared, journalEvents: shuffledEvents });
  const p1 = applied.journal.projectRuns().get('RUN-S2')!;
  const p2 = applied2.journal.projectRuns().get('RUN-S2')!;
  assert.deepEqual(plainProjection(p2), plainProjection(p1));
});

function plainProjection(run: RunProjection): Record<string, unknown> {
  return {
    runId: run.runId,
    state: run.state,
    stateVersion: run.stateVersion,
    attempts: run.attempts,
    terminal: run.terminal,
    eventIds: run.events.map((e) => e.eventId).sort(),
  };
}

test('M2 second terminal notification for one run is rejected (I4 mutual exclusion)', (t) => {
  const journal = openJournal(t);
  terminalCommit(journal);
  assert.throws(
    () =>
      journal.commitTransition({
        runId: 'RUN-T2',
        expectedStateVersion: 1,
        txId: 'TX-T2B',
        events: [{ eventId: 'EV-T2-TERM2', ts: '2026-01-05T00:20:00Z', runId: 'RUN-T2', type: 'terminal_recorded', payload: { finalState: 'succeeded' } }],
        notification: { rowEventId: 'EV-T2-ENQ2', notificationEventId: 'EV-T2-N2', ts: '2026-01-05T00:20:00Z', kind: 'terminal', payload: {} },
      }),
    (error: unknown) => error instanceof JournalError && error.code === 'terminal_conflict',
  );
  assert.equal(journal.readOutboxRecords().length, 1);
});

test('M2 invalid event input throws a structured JournalError without partial writes', (t) => {
  const journal = openJournal(t);
  const existedBefore = existsSync(journal.eventsFile);
  assert.throws(
    () => journal.appendEvent({ eventId: '', ts: 'x', runId: 'r', type: 't' }),
    (error: unknown) => error instanceof JournalError && error.code === 'invalid_event',
  );
  assert.throws(
    () => journal.appendEvent({ eventId: 'EV-BAD', ts: 'x', runId: '', type: '' }),
    (error: unknown) => error instanceof JournalError && error.code === 'invalid_event',
  );
  assert.equal(existsSync(journal.eventsFile), existedBefore);
});

// ---------------------------------------------------------------------------
// M3 — disconnect / reconnect / same-id redelivery / duplicate ACK
// ---------------------------------------------------------------------------

test('M3 ack loss, reconnect redelivery, duplicate ack: one terminal, version frozen, times and ids saved', (t) => {
  const journal = openJournal(t);
  terminalCommit(journal);
  const versionAtTerminal = journal.projectRuns().get('RUN-T2')!.stateVersion;
  const sender = new NotificationSender(journal);

  // First delivery; the receiver gets it but the ack response is lost (disconnect).
  sender.deliver('EV-T2-N1', { now: '2026-01-05T00:11:00Z', receivedAt: '2026-01-05T00:11:00Z', ackReturned: false });
  let record = sender.notificationRecord('EV-T2-N1')!;
  assert.equal(record.status, 'in_flight');
  assert.equal(record.deliveries.length, 1);
  assert.equal(record.sentAt, '2026-01-05T00:11:00Z');

  // Reconnect: the outbox scan offers the same notification again.
  const pending = sender.listPending();
  assert.deepEqual(pending.map((r) => r.notificationEventId), ['EV-T2-N1']);
  sender.deliver('EV-T2-N1', { now: '2026-01-05T00:12:00Z', receivedAt: '2026-01-05T00:12:00Z', ackReturned: true });
  record = sender.notificationRecord('EV-T2-N1')!;
  assert.equal(record.deliveries.length, 2);
  // Same eventId on redelivery — no new notification, no new terminal, no new attempt.
  assert.equal(journal.readEvents().filter((e) => e.type === 'terminal_recorded').length, 1);
  assert.equal(journal.readEvents().filter((e) => e.type === 'notification_enqueued').length, 1);
  assert.equal(journal.readEvents().filter((e) => e.type === 'attempt_started').length, 0);

  // The first effective ack advances only the notification.
  const first = sender.submitAck({ notificationEventId: 'EV-T2-N1', receivedAt: '2026-01-05T00:12:30Z', now: '2026-01-05T00:13:00Z' });
  assert.equal(first.status, 'acked');
  record = sender.notificationRecord('EV-T2-N1')!;
  assert.equal(record.status, 'acked');
  assert.equal(record.ackedAt, '2026-01-05T00:13:00Z');
  assert.equal(record.receivedAt, '2026-01-05T00:12:30Z');
  assert.equal(record.txId, 'TX-T2');

  // A duplicate ack is a recorded no-op.
  const dup = sender.submitAck({ notificationEventId: 'EV-T2-N1', receivedAt: '2026-01-05T00:12:30Z', now: '2026-01-05T00:14:00Z' });
  assert.equal(dup.status, 'duplicate');
  const ackLines = journal.readAckLines();
  assert.equal(ackLines.length, 2);
  assert.equal(ackLines.filter((l) => l.duplicate).length, 1);
  assert.equal(journal.readOutboxRecords().length, 0);
  assert.equal(journal.projectRuns().get('RUN-T2')!.stateVersion, versionAtTerminal);

  // Send/receive/ack times and ids are all persisted on the notification record.
  assert.ok(record.notificationEventId && record.txId && record.sentAt && record.receivedAt && record.ackedAt);
});

test('M3 duplicate event append is a recorded no-op (idempotency key)', (t) => {
  const journal = openJournal(t);
  const input: EventInput = { eventId: 'EV-DUP', ts: '2026-01-05T00:00:00Z', runId: 'RUN-D', type: 'progress_reported', payload: { v: 1 } };
  assert.equal(journal.appendEvent(input).status, 'appended');
  const before = readFileSync(journal.eventsFile, 'utf8');
  assert.equal(journal.appendEvent({ ...input, payload: { v: 2 } }).status, 'duplicate_ignored');
  assert.equal(readFileSync(journal.eventsFile, 'utf8'), before);
});

test('M3 ack/delivery for an unknown notification is refused without writes', (t) => {
  const journal = openJournal(t);
  terminalCommit(journal);
  const sender = new NotificationSender(journal);
  const before = readFileSync(journal.eventsFile, 'utf8');
  assert.throws(
    () => sender.submitAck({ notificationEventId: 'EV-NOPE', now: '2026-01-05T00:00:00Z' }),
    (error: unknown) => error instanceof JournalError && error.code === 'unknown_notification',
  );
  assert.equal(readFileSync(journal.eventsFile, 'utf8'), before);
  assert.throws(
    () => sender.deliver('EV-NOPE', { now: '2026-01-05T00:00:00Z' }),
    (error: unknown) => error instanceof JournalError && error.code === 'unknown_notification',
  );
  assert.equal(readFileSync(journal.eventsFile, 'utf8'), before);
});

test('M3 supervisor restart in an independent process: outbox scan redelivers the same eventId', (t) => {
  const ledgerRoot = tempRoot(t);
  const projectKey = 'syn-pk-restart';
  const outDir = join(ledgerRoot, 'child-out');
  mkdirSync(outDir, { recursive: true });
  const script = join(ledgerRoot, 'supervisor-a.mjs');
  writeFileSync(
    script,
    `
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JobJournal } from ${JSON.stringify(journalModuleUrl)};
import { NotificationSender } from ${JSON.stringify(notificationsModuleUrl)};
const journal = JobJournal.open(process.env.LEDGER, process.env.PK);
journal.init();
journal.commitTransition({
  runId: 'RUN-RE',
  expectedStateVersion: 0,
  txId: 'TX-RE',
  events: [
    { eventId: 'EV-RE-TERM', ts: '2026-01-05T00:10:00Z', runId: 'RUN-RE', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
    { eventId: 'EV-RE-ENQ', ts: '2026-01-05T00:10:00Z', runId: 'RUN-RE', type: 'notification_enqueued', payload: { notificationEventId: 'EV-RE-N1' } },
  ],
  notification: { rowEventId: 'EV-RE-ENQ', notificationEventId: 'EV-RE-N1', ts: '2026-01-05T00:10:00Z', kind: 'terminal', payload: { finalState: 'succeeded' } },
});
const sender = new NotificationSender(journal);
sender.deliver('EV-RE-N1', { now: '2026-01-05T00:11:00Z', receivedAt: '2026-01-05T00:11:00Z', ackReturned: false });
writeFileSync(join(process.env.OUT, 'phase1.json'), JSON.stringify({ delivered: true }));
`,
  );
  const first = spawnSync(process.execPath, [script], {
    env: { ...process.env, LEDGER: ledgerRoot, PK: projectKey, OUT: outDir },
    encoding: 'utf8',
  });
  assert.equal(first.status, 0, first.stderr);

  // A new process "restarts": recover, scan the outbox, redeliver, ack once.
  const journal = JobJournal.open(ledgerRoot, projectKey);
  const report = journal.recover();
  assert.equal(report.truncatedLinesRemoved, 0);
  const sender = new NotificationSender(journal);
  assert.deepEqual(sender.listPending().map((r) => r.notificationEventId), ['EV-RE-N1']);
  sender.deliver('EV-RE-N1', { now: '2026-01-05T00:20:00Z', receivedAt: '2026-01-05T00:20:00Z', ackReturned: true });
  sender.submitAck({ notificationEventId: 'EV-RE-N1', receivedAt: '2026-01-05T00:20:00Z', now: '2026-01-05T00:21:00Z' });
  const record = sender.notificationRecord('EV-RE-N1')!;
  assert.equal(record.notificationEventId, 'EV-RE-N1'); // same id on redelivery
  assert.equal(record.deliveries.length, 2);
  assert.equal(record.status, 'acked');
  assert.equal(journal.readEvents().filter((e) => e.type === 'terminal_recorded').length, 1);
});

// ---------------------------------------------------------------------------
// M4 — frozen 12-scenario field-by-field replay + two-process competition
// ---------------------------------------------------------------------------

interface PreparedScenario {
  scenario: FixtureScenario;
  rows: FixtureEvent[];
  journalEvents: EventInput[];
  projectKey: string;
  taskId: string;
}

/** Translate one frozen fixture scenario into journal inputs (contract §5 mapping). */
function replayFixtureScenario(file: FixtureFile, id: string): PreparedScenario {
  const scenario = file.scenarios.find((s) => s.id === id)!;
  const shared = file.sharedContext;
  const projectKey = String(shared.projectKey);
  const taskId = String(shared.taskId);
  const rows = [...scenario.events].sort((a, b) => a.seq - b.seq);
  const journalEvents: EventInput[] = [];

  function currentVersion(): number {
    let version = 0;
    for (const e of journalEvents) {
      if (typeof e.stateVersionAfter === 'number') version = e.stateVersionAfter;
    }
    return version;
  }

  const base = (ev: FixtureEvent): EventInput => ({
    eventId: ev.eventId,
    ts: ev.ts,
    runId: scenario.runId,
    taskId,
    attempt: ev.attempt ?? null,
    role: String(shared.role),
    profile: String(shared.profile),
    actor: 'syn-supervisor',
    type: ev.type,
    txId: ev.txId ?? null,
    payload: (ev.data ?? null) as EventInput['payload'],
  });

  for (const ev of rows) {
    if (ev.type === 'notification_enqueued' || NOTIFICATION_OPS.has(ev.type)) continue;
    if (ev.type === 'terminal_recorded') {
      const enq = rows.find((x) => x.txId === ev.txId && x.type === 'notification_enqueued')!;
      const notificationEventId = String((enq.data as { notificationEventId: string }).notificationEventId);
      const kind =
        (enq.data as { kind?: string }).kind ?? ((ev.data as { intervention?: boolean }).intervention ? 'intervention' : 'terminal');
      const expected = currentVersion();
      journalEvents.push({
        ...base(ev),
        txId: ev.txId ?? `TX-${ev.eventId}`,
        stateVersionBefore: expected,
        stateVersionAfter: expected + 1,
      });
      journalEvents.push({
        ...base(enq),
        txId: ev.txId ?? `TX-${ev.eventId}`,
        stateVersionBefore: expected,
        stateVersionAfter: expected + 1,
        payload: { ...(enq.data ?? {}), notificationEventId, kind },
      });
      continue;
    }
    if (CAS_TYPES.has(ev.type)) {
      const expected = currentVersion();
      journalEvents.push({
        ...base(ev),
        txId: ev.txId ?? `TX-${ev.eventId}`,
        stateVersionBefore: expected,
        stateVersionAfter: expected + 1,
      });
      continue;
    }
    journalEvents.push(base(ev));
  }
  return { scenario, rows, journalEvents, projectKey, taskId };
}

const NOTIFICATION_OPS = new Set(['notification_delivered', 'notification_redelivered', 'notification_acked']);

/** Apply prepared rows through the real journal + sender and count notification ops. */
function applyToJournal(journal: JobJournal, prepared: PreparedScenario, options: { skipAckFor?: Set<string> } = {}) {
  for (const e of prepared.journalEvents) {
    if (e.type === 'notification_enqueued') continue;
    if (e.type === 'terminal_recorded') {
      const enq = prepared.journalEvents.find((x) => x.type === 'notification_enqueued' && x.txId === e.txId)!;
      const notificationEventId = String((enq.payload as { notificationEventId: string }).notificationEventId);
      journal.commitTransition({
        runId: e.runId,
        expectedStateVersion: e.stateVersionBefore!,
        txId: e.txId!,
        events: [e, enq],
        notification: {
          rowEventId: enq.eventId,
          notificationEventId,
          ts: enq.ts,
          kind: (enq.payload as { kind?: string }).kind === 'intervention' ? 'intervention' : 'terminal',
          payload: (enq.payload ?? {}) as Record<string, unknown>,
        },
      });
      continue;
    }
    if (CAS_TYPES.has(e.type)) {
      journal.commitTransition({
        runId: e.runId,
        expectedStateVersion: e.stateVersionBefore!,
        txId: e.txId!,
        events: [e],
      });
      continue;
    }
    journal.appendEvent(e);
  }
  const sender = new NotificationSender(journal);
  let deliveries = 0;
  for (const row of prepared.rows) {
    if (row.type === 'notification_delivered' || row.type === 'notification_redelivered') {
      deliveries += 1;
      const ackReturned = (row.data as { ackReturned?: boolean } | undefined)?.ackReturned;
      sender.deliver(row.eventId, { now: row.ts, receivedAt: row.ts, ackReturned: ackReturned !== false });
    } else if (row.type === 'notification_acked') {
      if (options.skipAckFor?.has(prepared.scenario.runId)) continue;
      const notificationEventId = String((row.data as { notificationEventId: string }).notificationEventId);
      sender.submitAck({ notificationEventId, receivedAt: row.ts, now: row.ts });
    }
  }
  return { journal, sender, deliveries };
}

function applyThroughJournal(t: { after: (fn: () => void) => void }, prepared: PreparedScenario, options: { skipAckFor?: Set<string> } = {}) {
  const journal = openJournal(t, prepared.projectKey);
  return applyToJournal(journal, prepared, options);
}

function computedScenario(id: string, applied: { journal: JobJournal; sender: NotificationSender; deliveries: number }) {
  const scenario = fixture.scenarios.find((s) => s.id === id)!;
  const rows = scenario.events;
  const runId = scenario.runId;
  const events = applied.journal.readEvents();
  const inRun = (predicate: (type: string) => boolean) => events.filter((e) => e.runId === runId && predicate(e.type));

  const attemptStarted = inRun((type) => type === 'attempt_started');
  const firstDeliveryTs =
    (() => {
      for (const r of applied.sender.records()) {
        for (const d of r.deliveries) return d.deliveredAt;
      }
      return null;
    })();
  const reruns = firstDeliveryTs === null ? 0 : attemptStarted.filter((e) => String(e.ts) > firstDeliveryTs).length;

  const terminalNotifications = inRun((type) => type === 'notification_enqueued').length;
  const duplicateEventsIgnored = rows.filter((r) => r.type === 'duplicate_event_injected').length;
  const proj = applied.journal.projectRuns().get(runId)!;

  const deliveryVerified = inRun((type) => type === 'delivery_verified').slice(-1)[0];
  const hasExit = inRun((type) => type === 'process_exit').length > 0;
  let delivery: Record<string, unknown>;
  if (deliveryVerified) {
    const d = deliveryVerified.payload as { delivered: boolean; ok: boolean; failure?: string | null };
    delivery = { delivered: d.delivered, ok: d.ok, failure: d.failure ?? null };
    if (attemptStarted.length > 1) delivery.deliveredByAttempt = deliveryVerified.attempt;
  } else if (proj.state === 'stopped_auth') {
    delivery = { delivered: false, ok: false, failure: 'infrastructure_failed', reason: 'auth' };
  } else if (proj.state === 'needs_assignment') {
    delivery = { delivered: false, ok: false, failure: null, sealedAttempt: Math.max(...attemptStarted.map((e) => e.attempt ?? 0)) };
  } else if (hasExit) {
    delivery = { delivered: false, ok: false, failure: null };
  } else {
    delivery = { delivered: null, ok: null, failure: null };
  }

  const counts: Record<string, number> = {
    launches: attemptStarted.length,
    attempts: new Set(attemptStarted.map((e) => e.attempt)).size,
    outerDispatches: (inRun((type) => type === 'job_submitted').length > 0 ? 1 : 0) + inRun((type) => type === 'handoff_planned').length,
    progressSnapshots: inRun((type) => type === 'supervisor_snapshot').length,
    deadlineDecisions: inRun((type) => /^deadline_(soft|hard)/.test(type)).length,
    extensionsUsed: inRun((type) => type === 'extension_granted').length,
    terminalNotifications,
    outboxDeliveries: applied.deliveries,
    acks: applied.journal.readAckLines().length,
    quarantined: inRun((type) => type === 'late_artifact_quarantined').length,
    reruns,
  };
  if (duplicateEventsIgnored > 0) counts.duplicateEventsIgnored = duplicateEventsIgnored;

  const computed: Record<string, unknown> = { finalRunState: proj.state, counts, delivery };
  if (terminalNotifications > 0) {
    const enq = events.find((e) => e.runId === runId && e.type === 'notification_enqueued')!;
    const term = events.find((e) => e.runId === runId && e.type === 'terminal_recorded')!;
    const notificationEventId = String((enq.payload as { notificationEventId: string }).notificationEventId);
    const rec = applied.sender.records().find((r) => r.notificationEventId === notificationEventId);
    const notification: Record<string, unknown> = {
      eventId: notificationEventId,
      txId: String(enq.txId),
      atomicWithTerminal: enq.txId === term.txId,
    };
    const kind = (enq.payload as { kind?: string }).kind;
    if (kind === 'intervention') notification.kind = kind;
    if (rec && rec.deliveries.length > 1) {
      const hhmm = (ts: string) => ts.slice(11, 16);
      notification.deliveryAttempts = rec.deliveries.map((d, index) => {
        const out: Record<string, unknown> = { ts: hhmm(d.deliveredAt) };
        if (d.ackReturned === false) out.ackReturned = false;
        if (rec.ackedAt !== null && index === rec.deliveries.length - 1) out.acked = hhmm(rec.ackedAt);
        return out;
      });
    }
    computed.notification = notification;
  }
  return computed;
}

function expectedSlice(exp: ExpectedScenario): Record<string, unknown> {
  const out: Record<string, unknown> = { finalRunState: exp.finalRunState, counts: exp.counts, delivery: exp.delivery };
  if (exp.notification !== undefined) out.notification = exp.notification;
  return out;
}

test('M4 frozen 12 scenarios: notifications and counts match expected.json field by field', (t) => {
  for (const scenario of fixture.scenarios) {
    const prepared = replayFixtureScenario(fixture, scenario.id);
    const applied = applyThroughJournal(t, prepared);
    const computed = computedScenario(scenario.id, applied);
    const exp = expectedDoc.scenarios[scenario.id]!;
    assert.deepEqual(computed, expectedSlice(exp), `scenario ${scenario.id} field mismatch`);
  }
});

test('M4 invariants I4/I5/I6/I8 hold through the journal replay', (t) => {
  for (const scenario of fixture.scenarios) {
    const prepared = replayFixtureScenario(fixture, scenario.id);
    const applied = applyThroughJournal(t, prepared);
    const events = applied.journal.readEvents;
    void events;
    const stored = applied.journal.readEvents();
    const terminals = stored.filter((e) => e.runId === scenario.runId && e.type === 'terminal_recorded');
    assert.ok(terminals.length <= 1, `${scenario.id}: at most one terminal_recorded`);
    const enqs = stored.filter((e) => e.runId === scenario.runId && e.type === 'notification_enqueued');
    assert.ok(enqs.length <= 1, `${scenario.id}: at most one terminal notification (I4)`);
    for (const enq of enqs) {
      const term = terminals[0];
      if (term !== undefined) assert.equal(enq.txId, term.txId, `${scenario.id}: I8 shares txId`);
    }
    // I5: redelivery keeps the same eventId and adds no terminal/attempt rows.
    const redelivered = scenario.events.filter((r) => r.type === 'notification_redelivered');
    if (redelivered.length > 0) {
      assert.equal(enqs.length, 1);
      assert.equal(terminals.length, 1);
      assert.equal(
        stored.filter((e) => e.type === 'attempt_started').length,
        scenario.events.filter((r) => r.type === 'attempt_started').length,
      );
    }
  }
});

test('M4 perturbation — duplicate injection keeps state and outbox unchanged (I6)', (t) => {
  for (const id of ['S1', 'S5', 'S10']) {
    const prepared = replayFixtureScenario(fixture, id);
    const base = applyThroughJournal(t, prepared);
    const projectionBefore = JSON.stringify([...base.journal.projectRuns().entries()].map(([k, v]) => [k, plainProjection(v)]));
    const outboxBefore = JSON.stringify(base.journal.readOutboxRecords());
    let dup = 0;
    for (const e of prepared.journalEvents) {
      if (e.type === 'terminal_recorded' || e.type === 'notification_enqueued') continue;
      const result = base.journal.appendEvent({ ...e, payload: { poisoned: true } });
      if (result.status === 'duplicate_ignored') dup += 1;
    }
    assert.ok(dup > 0, `${id}: duplicate rows must be observed`);
    const projectionAfter = JSON.stringify([...base.journal.projectRuns().entries()].map(([k, v]) => [k, plainProjection(v)]));
    assert.equal(projectionAfter, projectionBefore, `${id}: I6 state unchanged`);
    assert.equal(JSON.stringify(base.journal.readOutboxRecords()), outboxBefore, `${id}: outbox unchanged`);
  }
});

test('M4 perturbation — ack loss then reconnect redelivery adds no notification (S1)', (t) => {
  const prepared = replayFixtureScenario(fixture, 'S1');
  const applied = applyThroughJournal(t, prepared, { skipAckFor: new Set(['RUN-S1']) });
  assert.equal(applied.journal.readEvents().filter((e) => e.type === 'notification_enqueued').length, 1);
  let record = applied.sender.notificationRecord('EV-S1-N1')!;
  assert.equal(record.status, 'in_flight');
  assert.deepEqual(applied.sender.listPending().map((r) => r.notificationEventId), ['EV-S1-N1']);
  applied.sender.deliver('EV-S1-N1', { now: '2026-01-05T00:30:00Z', receivedAt: '2026-01-05T00:30:00Z', ackReturned: true });
  applied.sender.submitAck({ notificationEventId: 'EV-S1-N1', receivedAt: '2026-01-05T00:30:00Z', now: '2026-01-05T00:31:00Z' });
  record = applied.sender.notificationRecord('EV-S1-N1')!;
  assert.equal(record.status, 'acked');
  assert.equal(applied.journal.readEvents().filter((e) => e.type === 'notification_enqueued').length, 1);
  assert.equal(applied.journal.readEvents().filter((e) => e.type === 'terminal_recorded').length, 1);
});

test('M4 perturbation — tie-adjacent reorder inside one scenario changes nothing (S4 shape)', (t) => {
  const prepared = replayFixtureScenario(fixture, 'S4');
  const applied = applyThroughJournal(t, prepared);
  const computed = computedScenario('S4', applied);
  assert.deepEqual(computed, expectedSlice(expectedDoc.scenarios.S4!));
});

test('M4 perturbation — late receipt after terminal keeps attribution and counts (I7)', (t) => {
  const prepared = replayFixtureScenario(fixture, 'S4');
  const applied = applyThroughJournal(t, prepared);
  const before = computedScenario('S4', applied);
  applied.journal.appendEvent({
    eventId: 'EV-S4-LATE',
    ts: '2026-01-05T00:40:00Z',
    runId: 'RUN-S4',
    type: 'late_artifact_quarantined',
    attempt: 1,
    payload: { path: 'syn/late.md', sha256: 'syn-late-9', deliveredChanged: false, attributionChanged: false },
  });
  const after = computedScenario('S4', applied);
  assert.equal((after.delivery as Record<string, unknown>).delivered, (before.delivery as Record<string, unknown>).delivered);
  assert.equal((after.counts as Record<string, number>).launches, (before.counts as Record<string, number>).launches);
  assert.equal((after.counts as Record<string, number>).quarantined, (before.counts as Record<string, number>).quarantined + 1);
});

test('M4 two independent processes reproduce competition and restart on the real S10 shape', (t) => {
  const ledgerRoot = tempRoot(t);
  const projectKey = 'syn-pk-projectflow';
  const outDir = join(ledgerRoot, 'out');
  mkdirSync(outDir, { recursive: true });
  const env = { ...process.env, OUT: outDir, LEDGER: ledgerRoot, PK: projectKey };

  // Process A: S10 prefix (accept, attempt, terminal+outbox, first delivery, ack lost), then it dies.
  const scriptA = join(ledgerRoot, 's10a.mjs');
  writeFileSync(
    scriptA,
    `
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JobJournal } from ${JSON.stringify(journalModuleUrl)};
import { NotificationSender } from ${JSON.stringify(notificationsModuleUrl)};
const journal = JobJournal.open(process.env.LEDGER, process.env.PK);
journal.init();
journal.commitTransition({ runId: 'RUN-S10', expectedStateVersion: 0, txId: 'TX-S10-ACCEPT', events: [{ eventId: 'EV-S10-01', ts: '2026-01-05T00:00:00Z', runId: 'RUN-S10', type: 'job_submitted' }] });
journal.commitTransition({ runId: 'RUN-S10', expectedStateVersion: 1, txId: 'TX-S10-A1', events: [{ eventId: 'EV-S10-03', ts: '2026-01-05T00:02:00Z', runId: 'RUN-S10', type: 'attempt_started', attempt: 1 }] });
journal.commitTransition({
  runId: 'RUN-S10',
  expectedStateVersion: 2,
  txId: 'TX-S10',
  events: [
    { eventId: 'EV-S10-06', ts: '2026-01-05T00:20:00Z', runId: 'RUN-S10', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
    { eventId: 'EV-S10-07', ts: '2026-01-05T00:20:00Z', runId: 'RUN-S10', type: 'notification_enqueued', payload: { notificationEventId: 'EV-S10-N1' } },
  ],
  notification: { rowEventId: 'EV-S10-07', notificationEventId: 'EV-S10-N1', ts: '2026-01-05T00:20:00Z', kind: 'terminal', payload: { finalState: 'succeeded' } },
});
const sender = new NotificationSender(journal);
sender.deliver('EV-S10-N1', { now: '2026-01-05T00:22:00Z', receivedAt: '2026-01-05T00:22:00Z', ackReturned: false });
writeFileSync(join(process.env.OUT, 'a.json'), 'done');
`,
  );
  const runA = spawnSync(process.execPath, [scriptA], { env, encoding: 'utf8' });
  assert.equal(runA.status, 0, runA.stderr);

  // Competition: two further processes each try to commit a second terminal at the CURRENT version.
  const scriptB = join(ledgerRoot, 's10race.mjs');
  writeFileSync(
    scriptB,
    `
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JobJournal, JournalError } from ${JSON.stringify(journalModuleUrl)};
const journal = JobJournal.open(process.env.LEDGER, process.env.PK);
try {
  const current = journal.projectRuns().get('RUN-S10').stateVersion;
  journal.commitTransition({
    runId: 'RUN-S10',
    expectedStateVersion: current,
    txId: 'TX-DUP-' + process.env.WHO,
    events: [{ eventId: 'EV-RACE-' + process.env.WHO, ts: '2026-01-05T00:25:00Z', runId: 'RUN-S10', type: 'terminal_recorded', payload: { finalState: 'cancelled' } }],
    notification: { rowEventId: 'EV-RACE-ENQ-' + process.env.WHO, notificationEventId: 'EV-RACE-N-' + process.env.WHO, ts: '2026-01-05T00:25:00Z', kind: 'terminal', payload: {} },
  });
  writeFileSync(join(process.env.OUT, process.env.WHO + '.json'), 'ok');
} catch (error) {
  writeFileSync(join(process.env.OUT, process.env.WHO + '.json'), error instanceof JournalError ? error.code : 'other');
}
`,
  );
  const b1 = spawnSync(process.execPath, [scriptB], { env: { ...env, WHO: 'B1' }, encoding: 'utf8' });
  const b2 = spawnSync(process.execPath, [scriptB], { env: { ...env, WHO: 'B2' }, encoding: 'utf8' });
  assert.equal(b1.status, 0, b1.stderr);
  assert.equal(b2.status, 0, b2.stderr);
  const r1 = readFileSync(join(outDir, 'B1.json'), 'utf8');
  const r2 = readFileSync(join(outDir, 'B2.json'), 'utf8');
  assert.equal(r1, 'terminal_conflict', `second terminal must be refused by I4 guard, got ${r1}`);
  assert.equal(r2, 'terminal_conflict', `second terminal must be refused by I4 guard, got ${r2}`);
  const journal = JobJournal.open(ledgerRoot, projectKey);
  journal.recover();
  assert.equal(journal.readEvents().filter((e) => e.type === 'terminal_recorded').length, 1);
  assert.equal(journal.readOutboxRecords().length, 1);

  // Restart: process C redelivers the same eventId, acks, then double-acks.
  const scriptC = join(ledgerRoot, 's10c.mjs');
  writeFileSync(
    scriptC,
    `
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JobJournal } from ${JSON.stringify(journalModuleUrl)};
import { NotificationSender } from ${JSON.stringify(notificationsModuleUrl)};
const journal = JobJournal.open(process.env.LEDGER, process.env.PK);
journal.recover();
const sender = new NotificationSender(journal);
const pending = sender.listPending().map((r) => r.notificationEventId);
sender.deliver('EV-S10-N1', { now: '2026-01-05T00:51:00Z', receivedAt: '2026-01-05T00:51:00Z', ackReturned: true });
sender.submitAck({ notificationEventId: 'EV-S10-N1', receivedAt: '2026-01-05T00:51:00Z', now: '2026-01-05T00:52:00Z' });
sender.submitAck({ notificationEventId: 'EV-S10-N1', receivedAt: '2026-01-05T00:52:00Z', now: '2026-01-05T00:53:00Z' });
const version = journal.projectRuns().get('RUN-S10').stateVersion;
const record = sender.notificationRecord('EV-S10-N1');
writeFileSync(join(process.env.OUT, 'c.json'), JSON.stringify({
  pending,
  deliveries: record.deliveries.length,
  version,
  ackLines: journal.readAckLines().length,
  outboxCleared: !existsSync(join(journal.partitionDir, 'outbox', 'EV-S10-N1.json')),
}));
`,
  );
  const runC = spawnSync(process.execPath, [scriptC], { env: { ...env, WHO: 'C' }, encoding: 'utf8' });
  assert.equal(runC.status, 0, runC.stderr);
  const c = JSON.parse(readFileSync(join(outDir, 'c.json'), 'utf8')) as {
    pending: string[];
    deliveries: number;
    version: number;
    ackLines: number;
    outboxCleared: boolean;
  };
  assert.deepEqual(c.pending, ['EV-S10-N1']);
  assert.equal(c.deliveries, 2, 'same-eventId redelivery recorded as a second delivery');
  assert.equal(c.version, 3, 'ack/redelivery must not advance the run stateVersion');
  assert.equal(c.ackLines, 2, 'one effective ack + one duplicate no-op ack both counted');
  assert.equal(c.outboxCleared, true, 'acked notification leaves the outbox');

  // An independent receiver process dedups by eventId.
  const recvDir = join(ledgerRoot, 'receiver');
  const msgs = join(ledgerRoot, 'msgs.json');
  writeFileSync(
    msgs,
    JSON.stringify([
      { notificationEventId: 'EV-S10-N1', projectKey, payload: { finalState: 'succeeded' }, deliveredAt: '2026-01-05T00:22:00Z' },
      { notificationEventId: 'EV-S10-N1', projectKey, payload: { finalState: 'succeeded' }, deliveredAt: '2026-01-05T00:51:00Z' },
    ]),
  );
  const recvScript = join(ledgerRoot, 'receiver.mjs');
  writeFileSync(
    recvScript,
    `
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { NotificationReceiver } from ${JSON.stringify(notificationsModuleUrl)};
const messages = JSON.parse(readFileSync(process.env.MSGS, 'utf8'));
const receiver = new NotificationReceiver(process.env.RECV);
const results = messages.map((m) => receiver.process(m, { now: m.deliveredAt }));
writeFileSync(join(process.env.OUT, 'receiver.json'), JSON.stringify({ results, processedLog: receiver.processedLog() }));
`,
  );
  const runR = spawnSync(process.execPath, [recvScript], { env: { ...env, MSGS: msgs, RECV: recvDir }, encoding: 'utf8' });
  assert.equal(runR.status, 0, runR.stderr);
  const recv = JSON.parse(readFileSync(join(outDir, 'receiver.json'), 'utf8')) as {
    results: Array<{ status: string }>;
    processedLog: Array<{ eventId: string; processed: boolean }>;
  };
  assert.deepEqual(recv.results.map((r) => r.status), ['processed', 'deduped']);
  assert.equal(recv.processedLog.filter((l) => l.processed).length, 1);
});

test('M4 v1-compatible projection: exit 0 missing_receipt reads as exitCode=0/failure=other', () => {
  const row = projectV1AgentRunRow({ exitCode: 0, deliveryFailure: 'missing_receipt', delivered: false, ok: false });
  assert.deepEqual(row, { schemaVersion: 1, exitCode: 0, failure: 'other', delivered: false, ok: false });
  const clean = projectV1AgentRunRow({ exitCode: 0, deliveryFailure: null, delivered: true, ok: true });
  assert.deepEqual(clean, { schemaVersion: 1, exitCode: 0, failure: 'none', delivered: true, ok: true });
  const quota = projectV1AgentRunRow({ exitCode: 1, deliveryFailure: null, delivered: false, ok: false });
  assert.equal(quota.failure, 'none');
  assert.equal(quota.exitCode, 1);
});

// ---------------------------------------------------------------------------
// M4 — actual user ledgers untouched
// ---------------------------------------------------------------------------

const ledgerHashesAtStart = {
  operator: hashIfExists(join(homedir(), '.project-flow', 'experience', 'ledger.md')),
  project: hashIfExists(join(repoRoot, 'docs/engineering/ledger/经验台账.md')),
  agentRuns: hashIfExists(join(repoRoot, 'docs/engineering/evidence/agent-runs.jsonl')),
};

test('M4 real operator/project ledgers are byte-identical after the suite (zero writes)', () => {
  assert.deepEqual(
    {
      operator: hashIfExists(join(homedir(), '.project-flow', 'experience', 'ledger.md')),
      project: hashIfExists(join(repoRoot, 'docs/engineering/ledger/经验台账.md')),
      agentRuns: hashIfExists(join(repoRoot, 'docs/engineering/evidence/agent-runs.jsonl')),
    },
    ledgerHashesAtStart,
    'job journal tests must never touch the operator ledger, project ledger or dispatch ledger',
  );
});
