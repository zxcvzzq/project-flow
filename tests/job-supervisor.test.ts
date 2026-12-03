/**
 * PF-ROUTING-02B1 · 受管进程、截止与安全交接
 *
 * Covers the frozen 02B0 contract (docs/engineering/plans/PF-ROUTING-02B0/):
 * - M1/M2/M4: replay S0–S11 through the JOB reducer, field-by-field against
 *   expected.json, plus the §7 replay perturbations (duplicates / independent
 *   reorder / ack loss / late receipt / tie swap) and invariants I1–I9.
 * - M2/M3/M4: the command-layer supervisor driving REAL short child processes
 *   (detached process groups) in TEMP git trees with an injected clock, store
 *   and notification sink (the sink is a test double, stated in the receipt).
 *
 * Only READS the frozen fixtures; writes go to OS temp dirs. The real ledgers
 * (docs/engineering/evidence/agent-runs.jsonl, quota.jsonl) stay untouched.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  ManagedJobError,
  computeProjectKey,
  createFakeClock,
  createMemoryStore,
  isoToMs,
  projectToV1LedgerRow,
  replayScenario,
} from '../src/core/managed-job.ts';
import type { NormalizedEvent, RunProjection } from '../src/core/managed-job.ts';
import { JobSupervisor, inspectWorktree } from '../src/commands/job-supervisor.ts';
import type { ManagedPlan, NotifySink } from '../src/commands/job-supervisor.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'docs/engineering/plans/PF-ROUTING-02B0');

interface RawScenario {
  id: string;
  runId: string;
  events: NormalizedEvent[];
}
const eventsDoc = JSON.parse(readFileSync(join(FIXTURES, 'events.json'), 'utf8')) as {
  sharedContext: {
    taskId: string;
    projectKey: string;
    setupSha: string;
    estimate: { minutes: number; extensionMinutes: number };
  };
  scenarios: RawScenario[];
};
const expectedDoc = JSON.parse(readFileSync(join(FIXTURES, 'expected.json'), 'utf8')) as {
  scenarios: Record<
    string,
    {
      finalRunState: string;
      counts: Record<string, number>;
      delivery: Record<string, unknown>;
      notification?: { eventId: string; txId: string; kind?: string };
    }
  >;
};
const SHARED = eventsDoc.sharedContext;

function scenario(id: string): RawScenario {
  const found = eventsDoc.scenarios.find((item) => item.id === id);
  if (found === undefined) throw new Error(`scenario ${id} missing from fixture`);
  return found;
}

function contextFor(sc: RawScenario) {
  return {
    runId: sc.runId,
    taskId: SHARED.taskId,
    projectKey: SHARED.projectKey,
    minutes: SHARED.estimate.minutes,
    extensionMinutes: SHARED.estimate.extensionMinutes,
    setupSha: SHARED.setupSha,
  };
}

function replayId(id: string, events?: NormalizedEvent[]): RunProjection {
  const sc = scenario(id);
  return replayScenario(events ?? sc.events, contextFor(sc));
}

/** Everything except transient observation notes, for perturbations comparisons. */
function snapshotProjection(p: RunProjection, options: { ignoreDupCounter?: boolean } = {}): string {
  const counts =
    options.ignoreDupCounter === true ? { ...p.counts, duplicateEventsIgnored: 0 } : p.counts;
  return JSON.stringify({
    state: p.state,
    counts,
    delivery: p.delivery,
    notifications: p.notifications,
    decisions: p.decisions,
    tokens: p.tokens,
    frozenCount: p.frozen.length,
    quarantined: p.quarantinedArtifacts.map((x) => x.path),
    status: p.statusLine(),
  });
}

function assertMatchesExpected(id: string, p: RunProjection): void {
  const exp = expectedDoc.scenarios[id];
  assert.equal(p.state, exp.finalRunState, `${id}: final state`);
  for (const [key, value] of Object.entries(exp.counts)) {
    assert.equal((p.counts as unknown as Record<string, number>)[key], value, `${id}: counts.${key}`);
  }
  // expected.json omits keys that are zero for that scenario; nothing else may be non-zero.
  for (const key of Object.keys(p.counts)) {
    if (!(key in exp.counts)) assert.equal(p.counts[key as keyof typeof p.counts], 0, `${id}: counts.${key} must be 0`);
  }
  const delivery = exp.delivery as {
    delivered: boolean | null;
    ok: boolean | null;
    failure: string | null;
    deliveredByAttempt?: number;
    sealedAttempt?: number;
    reason?: string;
  };
  assert.equal(p.delivery.delivered, delivery.delivered, `${id}: delivered`);
  assert.equal(p.delivery.ok, delivery.ok, `${id}: ok`);
  assert.equal(p.delivery.failure, delivery.failure, `${id}: failure`);
  for (const key of ['deliveredByAttempt', 'sealedAttempt', 'reason'] as const) {
    if (key in delivery) {
      assert.equal(
        (p.delivery as unknown as Record<string, unknown>)[key],
        delivery[key as keyof typeof delivery],
        `${id}: delivery.${key}`,
      );
    }
  }
  if (exp.notification !== undefined) {
    const note = p.notifications.find((item) => item.eventId === exp.notification!.eventId);
    assert.ok(note, `${id}: notification ${exp.notification.eventId} present`);
    assert.equal(note!.txId, exp.notification.txId, `${id}: atomic txId`);
    assert.equal(note!.terminalTxId, exp.notification.txId, `${id}: shares terminal txId`);
    if (exp.notification.kind !== undefined) assert.equal(note!.kind, exp.notification.kind, `${id}: kind`);
  }
}

function isManagedJobError(error: unknown): boolean {
  return error instanceof ManagedJobError;
}

// ---------------------------------------------------------------------------
// M1 — frozen 12 scenarios: JOB-owned state and counters
// ---------------------------------------------------------------------------

for (const sc of eventsDoc.scenarios) {
  test(`M1 replay ${sc.id}: final state, owned counts and delivery triple match expected.json field-by-field`, () => {
    assertMatchesExpected(sc.id, replayId(sc.id));
  });
}

test('M1 admission, delivery and verification are separately visible; acceptance alone delivers nothing', () => {
  const accepted = replayId('S0');
  assert.equal(accepted.state, 'queued');
  assert.equal(accepted.admission.accepted, true);
  assert.equal(accepted.admission.jobId, 'JOB-S0');
  assert.equal(accepted.admission.chain.length, 2);
  assert.equal(accepted.counts.launches, 0);
  assert.equal(accepted.counts.outerDispatches, 1);
  assert.equal(accepted.delivery.delivered, null);
  assert.equal(accepted.verification, null);
  assert.equal(accepted.notifications.length, 0);

  const early = replayId('S1');
  assert.deepEqual(early.verification, {
    checkReturn: '0/0',
    receiptOwnedByAttempt: true,
    commitDescendantOfBase: true,
  });
  assert.equal(early.counts.launches, 1);
  assert.equal(early.delivery.delivered, true);
});

test('M1 exit 0 with a missing receipt cannot deliver (S11: missing_receipt, no auto redispatch even with fallbacks)', () => {
  const p = replayId('S11');
  assert.equal(p.delivery.delivered, false);
  assert.equal(p.delivery.ok, false);
  assert.equal(p.delivery.failure, 'missing_receipt');
  assert.equal(p.state, 'needs_assignment');
  assert.equal(p.needsAssignmentReason, 'delivery_failed:missing_receipt');
  // the chain still held syn-fallback, yet no second attempt was launched.
  assert.equal(p.counts.launches, 1);
  assert.equal(p.counts.attempts, 1);
  assert.equal(p.counts.reruns, 0);
  const sc = scenario('S11');
  assert.throws(
    () =>
      replayId(
        'S11',
        [
          ...sc.events,
          {
            seq: 99,
            eventId: 'EV-S11-X1',
            ts: '2026-01-05T00:30:00Z',
            type: 'attempt_started',
            attempt: 2,
            data: { writeToken: 'RUN-S11:2' },
          },
        ],
      ),
    isManagedJobError,
  );
});

test('M1 projectKey is stable across worktrees, ignores the worktree path, and falls back without origin', () => {
  const a = computeProjectKey({
    origin: 'https://User:tok@GitHub.Example.com/acme/project-flow.git',
    configProject: 'project-flow',
  });
  const b = computeProjectKey({
    origin: 'https://github.example.com/acme/project-flow',
    configProject: 'project-flow',
  });
  assert.equal(a, b, 'credentials, casing, .git suffix are normalized away');
  assert.equal(
    a,
    computeProjectKey({ origin: 'git@github.example.com:acme/project-flow.git', configProject: 'project-flow' }),
    'ssh form normalizes too',
  );
  assert.notEqual(a, computeProjectKey({ origin: 'https://github.example.com/acme/project-flow', configProject: 'other-project' }));
  assert.notEqual(a, computeProjectKey({ origin: 'https://gitlab.example.com/acme/project-flow', configProject: 'project-flow' }));
  const local = computeProjectKey({ toplevel: '/srv/repos/pf-common', configProject: 'project-flow' });
  assert.match(local, /^[0-9a-f]{16,}$/);
  assert.notEqual(local, computeProjectKey({ toplevel: '/srv/repos/other', configProject: 'project-flow' }));
});

test('M1 v1-compatible projection keeps exit 0 + missing receipt as failure=other and never success', () => {
  assert.deepEqual(projectToV1LedgerRow(replayId('S11')), {
    exitCode: 0,
    failure: 'other',
    delivered: false,
    ok: false,
  });
  assert.deepEqual(projectToV1LedgerRow(replayId('S1')), {
    exitCode: 0,
    failure: 'none',
    delivered: true,
    ok: true,
  });
});

// ---------------------------------------------------------------------------
// M2 — controlled clock semantics on the reducer: tie, quota, restart, budget
// ---------------------------------------------------------------------------

test('M2 L-001 same input through both entries yields identical verdicts', () => {
  for (const sc of eventsDoc.scenarios) {
    const batch = replayId(sc.id);
    // second entry: merge by (ts, seq) then apply one by one through the reducer.
    const merged = [...sc.events].sort(
      (x, y) => isoToMs(x.ts) - isoToMs(y.ts) || (x.seq ?? 0) - (y.seq ?? 0),
    );
    const sequential = replayScenario(merged, contextFor(sc));
    assert.deepEqual(
      JSON.parse(JSON.stringify(sequential)),
      JSON.parse(JSON.stringify(batch)),
      sc.id,
    );
    assertMatchesExpected(sc.id, sequential);
  }
});

test('M2 same-timestamp exit beats the deadline and the verdict ignores array order (S4 + tieSwap)', () => {
  const base = replayId('S4');
  assertMatchesExpected('S4', base);
  const sc = scenario('S4');
  // contract perturbation "tieSwap": move ONLY the deadline seq ahead of the
  // exit (ts unchanged); exit→delivery stays a causal pair in order.
  const swapped = sc.events.map((event) => {
    if (event.eventId === 'EV-S4-05') return { ...event, seq: 3 };
    return event;
  });
  const tieSwapped = replayId('S4', swapped);
  assert.equal(snapshotProjection(tieSwapped), snapshotProjection(base));
  assert.equal(tieSwapped.counts.progressSnapshots, 0);
  assert.equal(tieSwapped.counts.extensionsUsed, 0);
  assert.equal(tieSwapped.decisions.length, 1);
  assert.equal(tieSwapped.decisions[0].result, 'superseded_by_exit');
});

test('M2 extension quota is run-level: one per ticket, not reset by handoff, resume or a new runId', () => {
  const used = replayId('S5');
  assert.equal(used.counts.extensionsUsed, 1);
  assert.equal(used.admission.extensionQuotaLeft, 0);
  const sc = scenario('S5');
  // human resume of the same ticket: attempt 2 inherits the SPENT quota.
  const events: NormalizedEvent[] = [
    ...sc.events,
    {
      seq: 30,
      eventId: 'EV-S5-R1',
      ts: '2026-01-05T01:00:00Z',
      type: 'attempt_started',
      attempt: 2,
      data: { via: 'human_resume', writeToken: 'RUN-S5:2', softDeadline: '2026-01-05T01:30:00Z' },
    },
    { seq: 31, eventId: 'EV-S5-R2', ts: '2026-01-05T01:30:00Z', type: 'deadline_soft', attempt: 2 },
    {
      seq: 32,
      eventId: 'EV-S5-R3',
      ts: '2026-01-05T01:30:00Z',
      type: 'supervisor_snapshot',
      attempt: 2,
      data: { alive: true, validEvidenceCount: 0, extensionQuotaLeft: 0 },
    },
  ];
  const resumed = replayId('S5', events);
  assert.equal(resumed.counts.extensionsUsed, 1, 'resume keeps the spent quota');
  assert.equal(resumed.counts.launches, 2);
  assert.equal(resumed.counts.outerDispatches, 2, 'new attempt after parking counts one outer dispatch');
  // a2 trying to grant a second extension must be rejected.
  assert.throws(
    () =>
      replayId(
        'S5',
        [
          ...events,
          {
            seq: 33,
            eventId: 'EV-S5-R4',
            ts: '2026-01-05T01:30:00Z',
            type: 'extension_granted',
            attempt: 2,
            txId: 'TX-S5-EXT2',
            data: { hardDeadline: '2026-01-05T01:45:00Z', quotaLeftAfter: 0 },
          },
        ],
      ),
    (error: unknown) => error instanceof ManagedJobError && error.code === 'guard_failed',
  );
  // a fresh runId continuing the same ticket carries quota 0 in its frozen plan.
  const newRun = replayScenario(
    [
      { seq: 1, eventId: 'EV-N-01', ts: '2026-01-05T00:00:00Z', type: 'job_submitted', data: { jobId: 'JOB-N' } },
      { seq: 2, eventId: 'EV-N-02', ts: '2026-01-05T00:00:00Z', type: 'plan_frozen', data: { chain: ['syn-primary'], extensionQuota: 0 } },
      { seq: 3, eventId: 'EV-N-03', ts: '2026-01-05T00:01:00Z', type: 'attempt_started', attempt: 1, data: { softDeadline: '2026-01-05T00:31:00Z' } },
      { seq: 4, eventId: 'EV-N-04', ts: '2026-01-05T00:29:00Z', type: 'progress_reported', attempt: 1, data: { progressSeq: 1 } },
      { seq: 5, eventId: 'EV-N-05', ts: '2026-01-05T00:31:00Z', type: 'deadline_soft', attempt: 1 },
      { seq: 6, eventId: 'EV-N-06', ts: '2026-01-05T00:31:00Z', type: 'supervisor_snapshot', attempt: 1, data: { alive: true, validEvidenceCount: 1, extensionQuotaLeft: 0 } },
    ],
    {
      runId: 'RUN-N',
      taskId: 'SYN-TASK-02B',
      projectKey: SHARED.projectKey,
      minutes: 30,
      extensionMinutes: 15,
      setupSha: SHARED.setupSha,
    },
  );
  assert.equal(newRun.counts.extensionsUsed, 0);
  assert.equal(newRun.admission.extensionQuota, 0, 'frozen continuation plan carries quota 0');
});

test('M2 a crashed supervisor deciding a reached deadline does so exactly once after restart', () => {
  const p = replayId('S6');
  assert.equal(p.counts.deadlineDecisions, 1);
  assert.equal(p.counts.progressSnapshots, 1);
  const sc = scenario('S6');
  const again = replayId(
    'S6',
    [
      ...sc.events,
      {
        seq: 20,
        eventId: 'EV-S6-X1',
        ts: '2026-01-05T00:34:00Z',
        type: 'deadline_soft_due_replayed',
        attempt: 1,
        data: { dueSince: '2026-01-05T00:30:00Z', decidedBefore: true },
      },
    ],
  );
  assert.equal(again.counts.deadlineDecisions, 1);
  assert.equal(snapshotProjection(again), snapshotProjection(p));
  // restarting must never relaunch the old process.
  assert.throws(
    () =>
      replayId(
        'S6',
        [
          ...sc.events,
          {
            seq: 21,
            eventId: 'EV-S6-X2',
            ts: '2026-01-05T00:34:00Z',
            type: 'supervisor_restarted',
            data: { leaseTaken: true, oldProcessRelaunched: true },
          },
        ],
      ),
    (error: unknown) => error instanceof ManagedJobError && error.code === 'sequence_violation',
  );
});

test('M2 early completion checks deadlines zero times; a hard deadline after terminal records one discard decision', () => {
  const early = replayId('S1');
  assert.equal(early.counts.deadlineDecisions, 0);
  assert.equal(early.counts.progressSnapshots, 0);
  const s2 = replayId('S2');
  assert.equal(s2.counts.deadlineDecisions, 2, 'soft once + hard discarded once');
  assert.deepEqual(
    s2.decisions.map((d) => d.result).sort(),
    ['discarded_run_terminal', 'extended'],
  );
});

test('M2 budget cap: every scenario timeline stays within sum of authorized soft limits + one extension (I10)', () => {
  const t0 = Date.parse('2026-01-05T00:00:00Z');
  for (const sc of eventsDoc.scenarios) {
    const last = Math.max(...sc.events.map((event) => Date.parse(event.ts)));
    assert.ok(last - t0 <= 60 * 60_000, `${sc.id}: timeline within T0+60min`);
  }
});

// ---------------------------------------------------------------------------
// M3/M4 — §4 takeover ordering, §5 idempotency, quarantine, invariants
// ---------------------------------------------------------------------------

test('M3 takeover requires revoke → confirmed reap → freeze before any replacement (I9)', () => {
  const sc = scenario('S3');
  // The fixture orders these by ts already; force same-ts inversions to test the guards.
  const byId = new Map(sc.events.map((e) => [e.eventId, e]));
  const forcedSwap = (beforeId: string, afterId: string, ts: string) => {
    // put afterId first (seq 1) and beforeId second (seq 2) at the same ts
    const before = { ...byId.get(beforeId)!, ts, seq: 2 };
    const after = { ...byId.get(afterId)!, ts, seq: 1 };
    const rebuilt = sc.events
      .filter((e) => e.eventId !== beforeId && e.eventId !== afterId)
      .concat([before, after]);
    return replayId('S3', rebuilt);
  };
  // reap confirmed BEFORE revoke → violation
  assert.throws(() => forcedSwap('EV-S3-08', 'EV-S3-09', '2026-01-05T00:30:00Z'), isManagedJobError);
  // freeze BEFORE the reap confirmation → violation
  assert.throws(() => forcedSwap('EV-S3-09', 'EV-S3-10', '2026-01-05T00:31:00Z'), isManagedJobError);
  // attempt_started(a2) BEFORE the freeze → violation (I9)
  assert.throws(() => forcedSwap('EV-S3-10', 'EV-S3-12', '2026-01-05T00:31:00Z'), isManagedJobError);
  // correct order passes untouched
  assert.equal(replayId('S3').state, 'succeeded');
});

test('M3 quarantine of a late old result never moves delivery, attribution or launch counters (I7)', () => {
  const base = replayId('S3');
  const sc = scenario('S3');
  const withLate = replayId('S3', [
    ...sc.events,
    {
      seq: 30,
      eventId: 'EV-S3-L1',
      ts: '2026-01-05T00:45:00Z',
      type: 'late_artifact_quarantined',
      attempt: 1,
      data: { path: 'syn/late.md', sha256: 'sha-late' },
    },
  ]);
  assert.equal(withLate.counts.quarantined, base.counts.quarantined + 1);
  assert.equal(withLate.counts.quarantined, 1);
  assert.equal(withLate.counts.launches, base.counts.launches);
  assert.equal(withLate.delivery.delivered, true);
  assert.equal(withLate.delivery.deliveredByAttempt, 2, 'attribution still a2');
  assert.deepEqual(withLate.quarantinedArtifacts, [{ path: 'syn/late.md', sha256: 'sha-late', attempt: 1, movedAttribution: false }]);
});

test('M3 unproven isolation stops at needs_assignment(takeover_unsafe) and forbids the fallback (S7)', () => {
  const p = replayId('S7');
  assert.equal(p.state, 'needs_assignment');
  assert.equal(p.needsAssignmentReason, 'takeover_unsafe');
  assert.equal(p.counts.launches, 1, 'fallback not started');
  assert.equal(p.counts.extensionsUsed, 0, 'parked with the quota intact');
  assert.equal(p.admission.extensionQuotaLeft, 1);
  assert.equal(p.delivery.sealedAttempt, 1);
  assert.equal(p.delivery.failure, null, 'park reasons are not delivery failures (§4)');
  assert.equal(p.notifications[0].kind, 'intervention');
  const sc = scenario('S7');
  assert.throws(
    () =>
      replayId('S7', [
        ...sc.events,
        { seq: 20, eventId: 'EV-S7-X1', ts: '2026-01-05T00:40:00Z', type: 'attempt_started', attempt: 2, data: { via: 'auto' } },
      ]),
    (error: unknown) => error instanceof ManagedJobError && error.code === 'sequence_violation',
  );
});

test('M4 replay perturbations: duplicate events are no-ops (I6) and independent swaps keep results', () => {
  for (const sc of eventsDoc.scenarios) {
    const base = replayId(sc.id);
    const duplicable = sc.events.filter(
      (event) => !['notification_delivered', 'notification_redelivered', 'notification_acked'].includes(event.type),
    );
    const clones = duplicable.map((event, index) => ({ ...event, seq: 100 + index }));
    const withDupes = replayId(sc.id, [...sc.events, ...clones]);
    assert.equal(
      snapshotProjection(withDupes, { ignoreDupCounter: true }),
      snapshotProjection(base, { ignoreDupCounter: true }),
      `${sc.id}: duplicates are state no-ops`,
    );
    assert.equal(withDupes.counts.duplicateEventsIgnored, base.counts.duplicateEventsIgnored + duplicable.length);
  }
  // independent reorder: progress_reported vs notification_delivered in S1.
  const sc = scenario('S1');
  const reordered = sc.events.map((event) => {
    if (event.eventId === 'EV-S1-04') return { ...event, seq: 11 };
    if (event.eventId === 'EV-S1-N1') return { ...event, seq: 3 };
    return event;
  });
  assertMatchesExpected('S1', replayId('S1', reordered));
});

test('M4 S10: lost ACK redelivers the same eventId without rerun; duplicate ACK is a no-op (I4/I5)', () => {
  const p = replayId('S10');
  assert.equal(p.counts.terminalNotifications, 1);
  assert.equal(p.counts.outboxDeliveries, 2);
  assert.equal(p.counts.acks, 2, 'first valid ack + idempotent duplicate');
  assert.equal(p.counts.duplicateEventsIgnored, 1);
  assert.equal(p.counts.reruns, 0);
  assert.equal(p.counts.launches, 1);
  assert.equal(p.notifications[0].state, 'acked');
  assert.deepEqual(p.notifications[0].eventIds, ['EV-S10-N1', 'EV-S10-N1'], 'redelivery reused the notification eventId');
});

test('M4 S10 ack-loss variant: dropping the ack leaves outbox pending; redelivery + ack converge', () => {
  const sc = scenario('S10');
  const withoutAck = sc.events.filter((event) => event.type !== 'notification_acked');
  const lost = replayId('S10', withoutAck);
  assert.equal(lost.notifications[0].state, 'in_flight');
  assert.equal(lost.counts.acks, 0);
  const converged = replayId('S10', [
    ...withoutAck,
    { seq: 40, eventId: 'EV-S10-N1', ts: '2026-01-05T01:00:00Z', type: 'notification_redelivered', data: { sameEventId: true, taskRerun: false } },
    { seq: 41, eventId: 'EV-S10-90', ts: '2026-01-05T01:01:00Z', type: 'notification_acked', data: { notificationEventId: 'EV-S10-N1' } },
  ]);
  assert.equal(converged.state, 'succeeded');
  assert.equal(converged.counts.terminalNotifications, 1, 'no second terminal notification was minted');
  assert.equal(converged.counts.reruns, 0);
});

test('M4/M2 invariants I1–I8 hold across all 12 scenarios', () => {
  for (const sc of eventsDoc.scenarios) {
    const p = replayId(sc.id);
    assert.deepEqual(checkFixtureInvariants(p), [], `${sc.id}: invariants`);
  }
});

function checkFixtureInvariants(p: RunProjection): string[] {
  const bad: string[] = [];
  if (p.counts.launches !== p.counts.attempts) bad.push('I1 launches!=attempts');
  if (p.counts.extensionsUsed > 1) bad.push('I2 extension>1');
  const keys = new Set(p.decisions.map((d) => d.key));
  if (keys.size !== p.counts.deadlineDecisions) bad.push('I3 duplicated decision keys');
  if (p.terminalCount > 1) bad.push('I4 >1 terminal');
  if (p.notifications.length > 1) bad.push('I4 >1 notification');
  if (p.quarantinedArtifacts.some((item) => item.movedAttribution)) bad.push('I7 attribution moved');
  if (p.notifications.some((n) => n.txId !== p.terminalTxId)) bad.push('I8 txId pairing');
  if (p.counts.reruns !== 0) bad.push('I5 rerun');
  return bad;
}

// ---------------------------------------------------------------------------
// Supervisor plumbing (real git trees + real detached children, temp dirs only)
// ---------------------------------------------------------------------------

function tempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function initRepo(dir: string): string {
  const git = (args: string[]) =>
    execFileSync('git', args, { cwd: dir, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  git(['init', '--quiet']);
  git(['config', 'user.name', 'PF Test']);
  git(['config', 'user.email', 'pf-test@example.invalid']);
  writeFileSync(join(dir, 'base.txt'), 'base\n');
  git(['add', 'base.txt']);
  git(['commit', '--quiet', '-m', 'base']);
  return git(['rev-parse', 'HEAD']).toString().trim();
}

const T0 = Date.parse('2026-01-06T00:00:00Z');

function validReceipt(): string {
  return [
    '---',
    'title: 交付测试回执',
    'doc_type: delivery_receipt',
    'status: DONE_WITH_UNVERIFIED',
    'owner: builder-subsession',
    'last_verified: 2026-01-06',
    `verified_against: ${'0'.repeat(40)}`,
    '---',
    '',
    '# receipt',
    '',
    'SYN-SUP-TASK done',
    '',
  ].join('\n');
}

/** shell-free script fragment: writes the valid receipt into the attempt cwd, then exits. */
function writeReceiptScript(exitCode = 0): string {
  return [
    'const fs=require("fs"),p=require("path");',
    'const dir=p.join(process.cwd(),"docs/engineering/tasks");',
    'fs.mkdirSync(dir,{recursive:true});',
    `fs.writeFileSync(p.join(dir,"交付-SYN-SUP-TASK.md"),${JSON.stringify(validReceipt())});`,
    `setTimeout(()=>process.exit(${exitCode}),50);`,
  ].join('');
}

const SPINNER_SCRIPT = "require('child_process').spawn('sleep',['600']);setTimeout(()=>{},600000);";

class RecordingSink implements NotifySink {
  readonly sent: Array<{ eventId: string; kind: string; payload: Record<string, unknown> }> = [];
  deliver(notification: { eventId: string; kind: string; payload: Record<string, unknown> }): boolean {
    this.sent.push(notification);
    return true;
  }
}

interface HarnessOptions {
  script?: (attempt: number, alias: string, cwd: string) => string;
  chain?: string[];
  minutes?: number;
  extensionMinutes?: number;
  totalBudgetMinutes?: number;
  requireCommit?: boolean;
  failCommitAt?: (events: NormalizedEvent[]) => boolean;
  reapOverride?: () => 'confirmed' | 'failed';
}

interface Harness {
  dir: string;
  base: string;
  clock: ReturnType<typeof createFakeClock>;
  store: ReturnType<typeof createMemoryStore>;
  sink: RecordingSink;
  sup: JobSupervisor;
  launches: number[];
  plan: ManagedPlan;
  cleanup: () => void;
}

function harness(overrides: HarnessOptions = {}): Harness {
  const dir = tempDir('flow-sup-');
  const base = initRepo(dir);
  const stateDir = tempDir('flow-sup-state-');
  const clock = createFakeClock(T0);
  const store = createMemoryStore(overrides.failCommitAt);
  const sink = new RecordingSink();
  const plan: ManagedPlan = {
    runId: `RUN-${Math.random().toString(36).slice(2, 10)}`,
    taskId: 'SYN-SUP-TASK',
    projectKey: 'syn-pk-supervisor',
    setupSha: base,
    baseSha: base,
    chain: overrides.chain ?? ['syn-primary', 'syn-fallback'],
    minutes: overrides.minutes ?? 30,
    extensionMinutes: overrides.extensionMinutes ?? 15,
    totalBudgetMinutes: overrides.totalBudgetMinutes ?? 60,
    receiptPath: join('docs', 'engineering', 'tasks', '交付-SYN-SUP-TASK.md'),
    allowedPaths: [join('docs', 'engineering', 'tasks', '交付-SYN-SUP-TASK.md')],
    forbiddenPaths: [],
    requireCommit: overrides.requireCommit ?? false,
    checkReturn: false,
    criteriaIds: ['M1'],
    stateDir,
    scriptFor: overrides.script ?? (() => 'process.exit(0);'),
  };
  const launches: number[] = [];
  const sup = new JobSupervisor({ dir, clock, store, sink, plan, onLaunch: (pid) => launches.push(pid), reapOverride: overrides.reapOverride });
  const cleanup = () => {
    for (const pid of launches) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        // already gone
      }
    }
    rmSync(dir, { recursive: true, force: true });
    rmSync(stateDir, { recursive: true, force: true });
  };
  return { dir, base, clock, store, sink, sup, launches, plan, cleanup };
}

// ---------------------------------------------------------------------------
// Supervisor tests (M1–M4, real processes)
// ---------------------------------------------------------------------------

test('M1 supervisor accept() records admission only: no launch, no notification, delivered stays null', async (t) => {
  const h = harness();
  t.after(h.cleanup);
  const accepted = h.sup.accept();
  assert.equal(accepted.ok, true);
  assert.equal(h.sup.state(), 'queued');
  assert.equal(h.launches.length, 0);
  assert.equal(h.sink.sent.length, 0);
  const projection = h.sup.projection();
  assert.equal(projection.counts.outerDispatches, 1);
  assert.equal(projection.counts.launches, 0);
  assert.equal(projection.delivery.delivered, null);
});

test('M2 real short child finishing early verifies delivery and emits exactly one terminal notification', async (t) => {
  const h = harness({ script: () => writeReceiptScript() });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  assert.equal(h.launches.length, 1);
  await h.sup.settle();
  const p = h.sup.projection();
  assert.equal(p.state, 'succeeded');
  assert.equal(p.delivery.delivered, true);
  assert.equal(p.delivery.ok, true);
  assert.equal(p.counts.deadlineDecisions, 0, 'early exit: zero deadline checks');
  assert.equal(p.counts.progressSnapshots, 0);
  assert.equal(h.sink.sent.length, 1);
  assert.equal(h.sink.sent[0].kind, 'terminal');
  assert.equal(p.counts.outboxDeliveries, 1);
  const beforeAck = p.stateVersion;
  h.sup.ackNotification(p.notifications[0].eventId);
  const done = h.sup.projection();
  assert.equal(done.counts.acks, 1);
  assert.equal(done.notifications[0].state, 'acked');
  assert.equal(done.stateVersion, beforeAck, 'ACK does not advance the run state version');
});

test('M1 real child exits 0 with no receipt: missing_receipt, stops at needs_assignment, fallback stays unstarted', async (t) => {
  const h = harness({ script: () => 'process.exit(0);' });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  await h.sup.settle();
  const p = h.sup.projection();
  assert.equal(p.state, 'needs_assignment');
  assert.equal(p.needsAssignmentReason, 'delivery_failed:missing_receipt');
  assert.equal(p.delivery.delivered, false);
  assert.equal(p.delivery.failure, 'missing_receipt');
  assert.equal(p.counts.launches, 1);
  assert.equal(p.counts.attempts, 1, 'no auto redispatch despite a second candidate');
  assert.equal(h.launches.length, 1);
  assert.equal(h.sink.sent.length, 1);
  assert.equal(h.sink.sent[0].kind, 'intervention');
});

test('M3 no progress at soft deadline: revoke, reap the REAL process group, freeze the real git tree, hand off to a new worktree', async (t) => {
  const h = harness({ script: (attempt) => (attempt === 1 ? SPINNER_SCRIPT : writeReceiptScript()) });
  t.after(h.cleanup);
  writeFileSync(join(h.dir, 'tracked.txt'), 'one\n');
  execFileSync('git', ['add', 'tracked.txt'], { cwd: h.dir });
  writeFileSync(join(h.dir, 'tracked.txt'), 'two\n');
  writeFileSync(join(h.dir, 'partial.md'), 'partial work\n');
  h.sup.accept();
  await h.sup.launchAttempt();
  h.clock.advanceMinutes(h.plan.minutes + 1);
  await h.sup.tick();
  const p = h.sup.projection();
  assert.equal(p.counts.deadlineDecisions, 1);
  assert.equal(p.counts.progressSnapshots, 1);
  assert.equal(p.counts.extensionsUsed, 0);
  assert.equal(p.state, 'handoff');
  const a1pid = h.launches[0];
  assert.throws(() => process.kill(-a1pid, 0), { code: 'ESRCH' }, 'process group reaped');
  assert.equal(p.frozen.length, 1);
  const frozen = p.frozen[0];
  for (const key of [
    'base',
    'head',
    'committedChanges',
    'stagedDiffHash',
    'unstagedDiffHash',
    'untracked',
    'testsRun',
    'verifiedCriteria',
    'unverifiedCriteria',
    'remaining',
    'oldReceipt',
    'ts',
  ]) {
    assert.ok(key in frozen, `frozen key ${key}`);
  }
  assert.equal(frozen.base, h.base);
  assert.deepEqual((frozen.untracked as Array<{ path: string }>).map((u) => u.path), ['partial.md']);
  assert.match((frozen.untracked as Array<{ sha256: string }>)[0].sha256, /^[0-9a-f]{64}$/);
  assert.equal(typeof frozen.stagedDiffHash, 'string');
  assert.equal(typeof frozen.unstagedDiffHash, 'string');
  assert.equal(frozen.oldReceipt, null);
  await h.sup.launchAttempt();
  assert.equal(h.launches.length, 2);
  assert.notEqual(h.launches[0], h.launches[1]);
  const p2 = h.sup.projection();
  assert.equal(p2.counts.launches, 2);
  assert.equal(p2.counts.attempts, 2);
  assert.equal(p2.counts.outerDispatches, 2, 'handoff dispatch counted');
  assert.equal(p2.counts.extensionsUsed, 0, 'quota preserved, not consumed by the revoke');
  const wtPath = p2.attemptWorktrees['2'];
  assert.ok(wtPath && existsSync(wtPath), 'a2 runs in a fresh git worktree');
  execFileSync('git', ['-C', wtPath, 'rev-parse', 'HEAD'], { stdio: 'ignore' });
  await h.sup.settle();
  const final = h.sup.projection();
  assert.equal(final.state, 'succeeded');
  assert.equal(final.delivery.deliveredByAttempt, 2);
});

test('M2 progress at the soft deadline grants exactly ONE extension; the hard deadline then revokes; handoff does not reset the quota', async (t) => {
  const h = harness({ script: () => SPINNER_SCRIPT });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  // progress must land inside the 5-minute progress window at the soft deadline
  h.clock.advanceMinutes(h.plan.minutes - 1);
  h.sup.reportProgress(1, 'test_phase');
  h.sup.reportProgress(2, 'milestone');
  h.clock.advanceMinutes(1);
  await h.sup.tick();
  let p = h.sup.projection();
  assert.equal(p.counts.extensionsUsed, 1);
  assert.equal(p.state, 'extended');
  assert.equal(p.decisions[0].result, 'extended');
  await h.sup.tick();
  assert.equal(h.sup.projection().counts.deadlineDecisions, 1, 'the same deadline is decided once');
  h.clock.advanceMinutes(h.plan.extensionMinutes);
  await h.sup.tick();
  p = h.sup.projection();
  assert.equal(p.counts.deadlineDecisions, 2);
  assert.equal(p.counts.extensionsUsed, 1, 'extension quota is one per ticket');
  assert.equal(p.state, 'handoff');
  assert.throws(() => process.kill(-h.launches[0], 0), { code: 'ESRCH' });
  // the replacement gets no fresh quota even with in-window progress
  await h.sup.launchAttempt();
  h.sup.reportProgress(1, 'test_phase');
  h.clock.advanceMinutes(h.plan.minutes + 1);
  await h.sup.tick();
  p = h.sup.projection();
  assert.equal(p.counts.extensionsUsed, 1, 'handoff does not reset the run-level quota');
  assert.equal(p.decisions.some((d) => d.result === 'revoke_no_extension'), true);
});

test('M3 quarantining a late artifact from the revoked attempt leaves delivered/attribution/counters untouched', async (t) => {
  const h = harness({ script: (attempt) => (attempt === 1 ? SPINNER_SCRIPT : writeReceiptScript()) });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  h.clock.advanceMinutes(h.plan.minutes + 1);
  await h.sup.tick();
  writeFileSync(join(h.dir, 'late-receipt.md'), 'old process finished late\n');
  const q = h.sup.quarantineLateArtifact('late-receipt.md');
  assert.match(q.sha256, /^[0-9a-f]{64}$/);
  const p = h.sup.projection();
  assert.equal(p.counts.quarantined, 1);
  assert.deepEqual(p.quarantinedArtifacts.map((x) => x.path), ['late-receipt.md']);
  await h.sup.launchAttempt();
  await h.sup.settle();
  const final = h.sup.projection();
  assert.equal(final.counts.launches, 2);
  assert.equal(final.delivery.deliveredByAttempt, 2);
  assert.equal(final.counts.quarantined, 1, 'quarantine preserved, never merged');
  assert.equal(final.state, 'succeeded');
});

test('M3 unprovable isolation (reap cannot be confirmed) parks at needs_assignment(takeover_unsafe) without a fallback', async (t) => {
  const h = harness({ script: () => SPINNER_SCRIPT, reapOverride: () => 'failed' });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  h.clock.advanceMinutes(h.plan.minutes + 1);
  await h.sup.tick();
  const p = h.sup.projection();
  assert.equal(p.state, 'needs_assignment');
  assert.equal(p.needsAssignmentReason, 'takeover_unsafe');
  assert.equal(h.launches.length, 1, 'no fallback launched');
  assert.equal(h.sink.sent.length, 1);
  assert.equal(h.sink.sent[0].kind, 'intervention');
  assert.equal(existsSync(join(h.dir, 'base.txt')), true, 'original tree kept');
});

test('M2 a restart across the soft deadline recovers from the store and decides the reached deadline once', async (t) => {
  const h = harness({ script: () => writeReceiptScript() });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  h.clock.advanceMinutes(h.plan.minutes + 2);
  const sup2 = new JobSupervisor({ dir: h.dir, clock: h.clock, store: h.store, sink: h.sink, plan: h.plan, onLaunch: (pid) => h.launches.push(pid) });
  const recovered = sup2.recover();
  assert.equal(recovered.state, 'running', 'projection rebuilt from persisted events');
  assert.equal(h.sup.projection().counts.launches, 1);
  await sup2.tick();
  await sup2.settle();
  const p = sup2.projection();
  assert.equal(p.counts.deadlineDecisions, 1, 'the reached deadline was decided exactly once');
  assert.equal(p.counts.launches, 1, 'still one launch total; the old process was not relaunched');
});

test('M4 two supervisors racing on one run: the CAS loser never launches (exactly one real process)', async (t) => {
  const h = harness({ script: () => SPINNER_SCRIPT });
  t.after(h.cleanup);
  h.sup.accept();
  const sup2 = new JobSupervisor({
    dir: h.dir,
    clock: h.clock,
    store: h.store,
    sink: h.sink,
    plan: h.plan,
    onLaunch: (pid) => h.launches.push(pid),
  });
  sup2.recover();
  await h.sup.launchAttempt();
  const loser = await sup2.launchAttempt();
  assert.equal(loser.ok, false);
  assert.equal(loser.failure, 'cas_conflict');
  assert.equal(h.launches.length, 1, 'the loser spawned nothing');
  h.clock.advanceMinutes(h.plan.minutes + 1);
  await h.sup.tick();
  assert.throws(() => process.kill(-h.launches[0], 0), { code: 'ESRCH' });
});

test('M4 persistence failure stops the pipeline: no launch after a failed attempt_started write; no notification after a failed terminal write', async (t) => {
  const h = harness({
    failCommitAt: (events) => events.some((e) => e.type === 'attempt_started'),
    script: () => 'process.exit(0);',
  });
  t.after(h.cleanup);
  h.sup.accept();
  const launched = await h.sup.launchAttempt();
  assert.equal(launched.ok, false);
  assert.equal(launched.failure, 'io_failed');
  assert.equal(h.launches.length, 0, 'write-first: nothing spawns when persistence fails');
  assert.equal(h.sup.projection().statusLine(), 'pending_recovery');
  assert.equal(h.sup.projection().counts.launches, 0);

  const h2 = harness({
    failCommitAt: (events) => events.some((e) => e.type === 'terminal_recorded'),
    script: () => writeReceiptScript(),
  });
  t.after(h2.cleanup);
  h2.sup.accept();
  await h2.sup.launchAttempt();
  await h2.sup.settle();
  assert.equal(h2.sup.projection().statusLine(), 'pending_recovery', 'terminal write failed → recovery, not success');
  assert.equal(h2.sink.sent.length, 0, 'no notification may be sent when the authoritative write failed');
  assert.equal(h2.sup.projection().counts.terminalNotifications, 0);
});

test('M4 quota signal auto-switches to the next frozen candidate and keeps the extension quota; auth signal stops without a fallback', async (t) => {
  const h = harness({
    script: (attempt) =>
      attempt === 1
        ? "process.stderr.write('HTTP 429 Too Many Requests\\n');process.exit(1);"
        : writeReceiptScript(),
  });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  await h.sup.settle();
  let p = h.sup.projection();
  assert.equal(p.state, 'handoff', 'quota exit routes to automatic handoff');
  assert.equal(p.admission.extensionQuotaLeft, 1, 'quota switch does not consume the extension');
  assert.equal(p.counts.quarantined + p.frozen.length >= 1, true, 'old tree frozen for handoff');
  await h.sup.launchAttempt();
  assert.equal(h.launches.length, 2);
  await h.sup.settle();
  p = h.sup.projection();
  assert.equal(p.state, 'succeeded');
  assert.equal(p.counts.outerDispatches, 2, 'each handoff dispatch counted once');

  const h2 = harness({ script: () => "process.stderr.write('Error: not logged in\\n');process.exit(1);" });
  t.after(h2.cleanup);
  h2.sup.accept();
  await h2.sup.launchAttempt();
  await h2.sup.settle();
  const q = h2.sup.projection();
  assert.equal(q.state, 'stopped_auth');
  assert.equal(q.delivery.failure, 'infrastructure_failed');
  assert.equal(q.delivery.reason, 'auth');
  assert.equal(h2.launches.length, 1, 'auth never switches executors');
  assert.equal(q.counts.outerDispatches, 1);
  assert.equal(h2.sink.sent.length, 1);
  assert.equal(q.infraEvent, true, 'auth is an infrastructure event, not a model fault');
});

test('M4 hard budget exhaustion parks at needs_assignment instead of starting another attempt', async (t) => {
  const h = harness({
    minutes: 30,
    totalBudgetMinutes: 40,
    chain: ['syn-primary', 'syn-fallback'],
    script: () => "process.stderr.write('HTTP 429 rate limit\\n');process.exit(1);",
  });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  await h.sup.settle();
  const p = h.sup.projection();
  assert.equal(p.state, 'needs_assignment');
  assert.equal(p.needsAssignmentReason, 'budget_exhausted');
  assert.equal(h.launches.length, 1);
  assert.equal(h.sink.sent.length, 1);
  assert.equal(h.sink.sent[0].payload.reason, 'budget_exhausted');
});

test('M4 cancel terminates the real process group and reaches cancelled with one terminal notification; a second cancel is inert', async (t) => {
  const h = harness({ script: () => SPINNER_SCRIPT });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  const cancel = await h.sup.cancel();
  assert.equal(cancel.ok, true);
  const p = h.sup.projection();
  assert.equal(p.state, 'cancelled');
  assert.equal(h.sink.sent.length, 1);
  assert.equal(h.sink.sent[0].kind, 'terminal');
  assert.throws(() => process.kill(-h.launches[0], 0), { code: 'ESRCH' });
  const again = await h.sup.cancel();
  assert.equal(again.ok, true);
  assert.equal(h.sup.projection().state, 'cancelled');
  assert.equal(h.sup.projection().counts.terminalNotifications, 1);
});

test('M4 notification sink double: redelivery reuses the eventId and never mints a second terminal notification', async (t) => {
  const h = harness({ script: () => writeReceiptScript() });
  t.after(h.cleanup);
  h.sup.accept();
  await h.sup.launchAttempt();
  await h.sup.settle();
  const eventId = h.sup.projection().notifications[0].eventId;
  assert.equal(h.sup.projection().counts.outboxDeliveries, 1, 'sink double took the first delivery');
  assert.equal(h.sup.deliverOutbox(), 1, 'one pending re-delivery');
  const p = h.sup.projection();
  assert.equal(p.counts.outboxDeliveries, 2);
  assert.equal(p.counts.terminalNotifications, 1);
  assert.deepEqual(p.notifications[0].eventIds, [eventId, eventId]);
  h.sup.ackNotification(eventId);
  h.sup.ackNotification(eventId);
  const done = h.sup.projection();
  assert.equal(done.counts.acks, 2);
  assert.equal(done.notifications[0].state, 'acked');
});

test('M3 inspectWorktree hashes real staged/unstaged diffs and untracked files (11 keys + ts)', () => {
  const dir = tempDir('flow-freeze-');
  const base = initRepo(dir);
  writeFileSync(join(dir, 'a.txt'), 'a\n');
  execFileSync('git', ['add', 'a.txt'], { cwd: dir });
  writeFileSync(join(dir, 'a.txt'), 'a-modified\n');
  writeFileSync(join(dir, 'untracked.bin'), 'bytes\n');
  const record = inspectWorktree(dir, base, {
    testsRun: ['tests/a.test.ts'],
    verifiedCriteria: [],
    unverifiedCriteria: ['M1'],
    remaining: 'all criteria open',
    oldReceipt: null,
  });
  assert.equal(record.base, base);
  assert.equal(typeof record.head, 'string');
  assert.deepEqual(record.committedChanges, []);
  const sha = (text: string) => createHash('sha256').update(text).digest('hex');
  const staged = execFileSync('git', ['diff', '--cached'], { cwd: dir, encoding: 'utf8' });
  const unstaged = execFileSync('git', ['diff'], { cwd: dir, encoding: 'utf8' });
  assert.equal(record.stagedDiffHash, sha(staged));
  assert.equal(record.unstagedDiffHash, sha(unstaged));
  assert.equal(record.untracked.length, 1);
  assert.equal(record.untracked[0].path, 'untracked.bin');
  assert.equal(record.untracked[0].sha256, sha('bytes\n'));
  assert.equal(record.oldReceipt, null);
  assert.equal(typeof record.ts, 'string');
  rmSync(dir, { recursive: true, force: true });
});
