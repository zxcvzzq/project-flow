/**
 * PF-ROUTING-02C-JOIN-FIX · targeted regressions for the attribution boundary
 * fixes from the independent audit of PF-ROUTING-02C-JOIN (F-JOIN-AUD-01/02).
 *
 * Red before the fix (behavior at 9954445):
 *  - F1: an explicit attempt that does not exist in the dispatch ledger was
 *    accepted at write time (exit 0) and silently scored +4 instead of being
 *    rejected with a named `unknown_attempt` error and zero writes;
 *  - F2: at mapping time an explicit missing attempt fell back to the latest
 *    ledger attempt instead of the named `orphan_feedback_attempt` diagnostic;
 *  - F3: cross-alias verdicts sharing one identity triple were resolved per
 *    alias row and then summed by the frozen scorer (Q=0) instead of one
 *    triple-granularity latest-provable-wins (Q=-4).
 *
 * F4 locks the CURRENT adjudicated behavior of the P3 observations (no change):
 *  - revoking the latest verdict does not resurrect the older one;
 *  - a verdict group carrying supersedes is left to the frozen replay (sum);
 *  - non-lead confirmed feedback stays unscored — now with a named diagnostic.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildAttributionFacts, mapFeedbackFact } from '../src/core/routing-attribution.ts';
import type { FeedbackFact, RunFact } from '../src/core/routing-attribution.ts';
import { computeRoutingPolicyV1 } from '../src/core/routing-policy-v1.ts';
import type { RoutingFacts } from '../src/core/routing-policy-v1.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const TASK_EXAMPLE = JSON.parse(
  readFileSync(new URL('./fixtures/brief/valid.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-04T00:00:00.000Z');
const iso = (ageDays: number) => new Date(NOW - ageDays * DAY).toISOString();

function isoNow(ageDays: number): string {
  return new Date(Date.now() - ageDays * DAY).toISOString();
}

// ---------------------------------------------------------------------------
// Module-level fixtures: two aliases share one identity triple, one is unique.
// ---------------------------------------------------------------------------

const identities: Record<string, { agent: string; modelName: string; effort: string | null }> = {
  'dup-a': { agent: 'same-agent', modelName: 'same-model', effort: 'high' },
  'dup-b': { agent: 'same-agent', modelName: 'same-model', effort: 'high' },
  solo: { agent: 'same-agent', modelName: 'other-model', effort: null },
};

function runFact(runId: string, taskId: string, alias: string, at: string, extra: Partial<RunFact> = {}): RunFact {
  const identity = identities[alias] ?? identities.solo;
  return {
    runId,
    attempt: 1,
    taskId,
    role: 'builder',
    profile: 'builder',
    model: alias,
    agent: identity.agent,
    modelName: identity.modelName,
    ...(identity.effort !== null ? { effort: identity.effort } : {}),
    at,
    exitCode: 0,
    failure: 'none',
    signal: '',
    delivered: true,
    ok: true,
    ...extra,
  };
}

function factsFor(
  runs: RunFact[],
  feedback: FeedbackFact[],
  currentTaskId: string,
  extra: Record<string, unknown> = {},
) {
  return buildAttributionFacts({
    identities: identities as never,
    runs,
    feedback,
    scope: {
      project: 'project-fixture',
      role: 'builder',
      profile: 'builder',
      currentTaskId,
      candidates: ['dup-a', 'dup-b', 'solo'],
      mode: 'adaptive',
      nowIso: new Date(NOW).toISOString(),
      ...extra,
    },
  });
}

function samplesOf(facts: RoutingFacts, alias: string): Record<string, number[]> {
  return computeRoutingPolicyV1(facts, 'live', 'current').candidates
    .find((item) => item.alias === alias)!.samples;
}

// ---------------------------------------------------------------------------
// CLI harness: temp project root, seeded dispatch ledger, fake executors.
// ---------------------------------------------------------------------------

const FAKE_EXECUTOR = "process.exit(0)";

function project(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'flow-attr-fix-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const evidence = join(dir, 'docs', 'engineering', 'evidence');
  const ledger = join(evidence, 'agent-runs.jsonl');
  const feedback = join(evidence, 'model-feedback');
  const modelsFile = join(dir, 'explicit-models.json');
  const config = {
    schemaVersion: 1,
    executors: { fake: { command: [process.execPath, '-e', FAKE_EXECUTOR, '{model}'] } },
    models: {
      dup1: { executor: 'fake', model: 'same-model', effort: 'high' },
      dup2: { executor: 'fake', model: 'same-model', effort: 'high' },
      solo3: { executor: 'fake', model: 'other-model' },
    },
    profiles: {
      builder: { prefer: ['dup1', 'dup2', 'solo3'], adaptive: true },
    },
    retry: { maxAttempts: 2 },
  };
  writeFileSync(modelsFile, JSON.stringify(config));
  const cli = (args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8' });
  const seed = (rows: unknown[]) => {
    mkdirSync(dirname(ledger), { recursive: true });
    writeFileSync(ledger, rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
  };
  const writeTask = (id: string) => {
    const task = join(dir, id + '.task.json');
    writeFileSync(task, JSON.stringify({ ...TASK_EXAMPLE, id }));
    return task;
  };
  const explainArgs = (id: string) =>
    ['model', 'explain', '--task=' + writeTask(id), '--models=' + modelsFile, '--dir=' + dir, '--json'];
  const eventsPath = (runId: string) => join(feedback, runId + '.events.jsonl');
  const writeRecord = (name: string, record: unknown) => {
    const file = join(dir, name + '.json');
    writeFileSync(file, JSON.stringify(record));
    return file;
  };
  return { dir, ledger, feedback, cli, seed, explainArgs, eventsPath, writeRecord };
}

function ledgerRow(runId: string, taskId: string, alias: string, extra: Record<string, unknown> = {}) {
  const identity = alias === 'solo3' ? identities.solo : identities['dup-a'];
  return {
    schemaVersion: 1,
    at: isoNow(2),
    runId,
    taskId,
    role: 'builder',
    profile: 'builder',
    model: alias,
    modelName: identity.modelName,
    agent: identity.agent,
    ...(identity.effort !== null ? { effort: identity.effort } : {}),
    executor: 'fake',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 3,
    receiptPath: 'docs/engineering/tasks/交付-' + taskId + '.md',
    delivered: true,
    ok: true,
    ...extra,
  };
}

function attributionRecord(runId: string, fields: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    eventId: 'EV-X1',
    kind: 'verdict',
    outcome: 'accepted',
    by: 'lead',
    state: 'confirmed',
    adjudicatedAt: iso(1),
    evidence: 'docs/engineering/evidence/FIXTURE/M1.md',
    ...fields,
    ...(fields.attempt === undefined ? { attempt: 1 } : {}),
    runId,
  };
}

// ---------------------------------------------------------------------------
// F1 — write side: explicit attempt must exist in the dispatch ledger
// ---------------------------------------------------------------------------

test('F1: an explicit attempt missing from the ledger is rejected with unknown_attempt, exit 2, zero writes (CE-3)', (t) => {
  const p = project(t);
  p.seed([ledgerRow('a', 'T-FIX-A', 'dup1')]);
  const file = p.writeRecord('att-99', attributionRecord('a', { eventId: 'EV-99', attempt: 99 }));
  const write = p.cli(['model-feedback', '--run=a', '--file=' + file, '--dir=' + p.dir, '--json']);
  assert.equal(write.status, 2);
  assert.match(write.stdout + write.stderr, /unknown_attempt:99/);
  assert.doesNotMatch(write.stderr, /^\s+at\s/m);
  assert.equal(existsSync(p.eventsPath('a')), false, 'a rejected attempt must not create the event store');

  // --preview applies the same existence rule and writes nothing.
  const preview = p.cli(['model-feedback', '--run=a', '--file=' + file, '--preview', '--dir=' + p.dir, '--json']);
  assert.equal(preview.status, 2);
  assert.match(preview.stdout + preview.stderr, /unknown_attempt/);
  assert.equal(existsSync(p.eventsPath('a')), false);

  // attempt 2 does not exist either (the ledger only has attempt 1); the record
  // must never be re-bound to the latest attempt silently.
  const file2 = p.writeRecord('att-2', attributionRecord('a', { eventId: 'EV-A2', attempt: 2 }));
  const write2 = p.cli(['model-feedback', '--run=a', '--file=' + file2, '--dir=' + p.dir, '--json']);
  assert.equal(write2.status, 2);
  assert.match(write2.stdout + write2.stderr, /unknown_attempt:2/);

  // The real CE-3 follow-up: explain no longer sees the phantom +4.
  const explained = JSON.parse(p.cli(p.explainArgs('CURRENT-F1')).stdout);
  const candidate = explained.shadow.candidates.find((item: { alias: string }) => item.alias === 'dup1');
  assert.deepEqual(candidate.samples['T-FIX-A'], [1, 0, 0, 1, 1]);
});

test('F1: an explicit attempt that exists in the ledger is accepted; an omitted attempt keeps the anchor', (t) => {
  const p = project(t);
  p.seed([
    ledgerRow('b', 'T-FIX-B', 'dup1', { attempt: 1, delivered: false, ok: false, exitCode: 1, failure: 'other' }),
    ledgerRow('b', 'T-FIX-B', 'dup1', { attempt: 2 }),
  ]);
  const file = p.writeRecord('att-ok', attributionRecord('b', { eventId: 'EV-B2', attempt: 2 }));
  const write = p.cli(['model-feedback', '--run=b', '--file=' + file, '--dir=' + p.dir, '--json']);
  assert.equal(write.status, 0, write.stdout + write.stderr);
  const stored = readFileSync(p.eventsPath('b'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(stored.length, 1);
  assert.equal(stored[0].attempt, 2);

  // No explicit attempt: the anchor (highest ledger attempt) is kept.
  const anchorRecord = attributionRecord('b', { eventId: 'EV-B3' }) as Record<string, unknown>;
  delete anchorRecord.attempt;
  const file3 = p.writeRecord('att-anchor', anchorRecord);
  const write2 = p.cli(['model-feedback', '--run=b', '--file=' + file3, '--dir=' + p.dir, '--json']);
  assert.equal(write2.status, 0, write2.stdout + write2.stderr);
  const anchorLine = JSON.parse(readFileSync(p.eventsPath('b'), 'utf8').trim().split('\n').pop()!);
  assert.equal(anchorLine.attempt, 2);
});

// ---------------------------------------------------------------------------
// F2 — mapping layer: explicit missing attempt -> orphan, never a fallback
// ---------------------------------------------------------------------------

test('F2: a feedback fact with an explicit missing attempt is orphaned, not re-bound to the latest attempt', () => {
  const run = runFact('r1', 'T1', 'dup-a', iso(2));
  const phantom: FeedbackFact = {
    runId: 'r1', eventId: 'EV-99', kind: 'verdict', attempt: 99, outcome: 'accepted',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(1), evidence: 'ev',
  };
  const built = factsFor([run], [phantom], 'current');
  assert.match(built.diagnostics.join('\n'), /orphan_feedback_attempt:EV-99:99/);
  assert.deepEqual(samplesOf(built.facts, 'dup-a')['T1'], [1, 0, 0, 1, 1], 'the phantom verdict must not score');
});

test('F2: a legacy feedback record without an attempt still falls back to the latest attempt', () => {
  const run = runFact('r1', 'T1', 'dup-a', iso(2));
  const legacy: FeedbackFact = {
    runId: 'r1', eventId: 'EV-L', kind: 'verdict', outcome: 'accepted',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(1),
  };
  const built = factsFor([run], [legacy], 'current');
  assert.deepEqual(built.diagnostics, []);
  assert.deepEqual(samplesOf(built.facts, 'dup-a')['T1'], [1, 4, 0, 5, 5]);

  // An unknown runId keeps the existing orphan_feedback name (CE-2 shape).
  const unknownRun = factsFor([run], [{ ...legacy, eventId: 'EV-G', runId: 'r-nope' }], 'current');
  assert.match(unknownRun.diagnostics.join('\n'), /orphan_feedback:EV-G/);
  assert.doesNotMatch(unknownRun.diagnostics.join('\n'), /orphan_feedback_attempt/);
});

test('F2: a store row written before the fix (explicit dead attempt) is surfaced and skipped by explain', (t) => {
  const p = project(t);
  p.seed([ledgerRow('c', 'T-FIX-C', 'dup1')]);
  // Valid record at attempt 1 (accepted): +4.
  const file = p.writeRecord('att-c', attributionRecord('c', { eventId: 'EV-C1' }));
  assert.equal(p.cli(['model-feedback', '--run=c', '--file=' + file, '--dir=' + p.dir, '--json']).status, 0);
  // Simulate a pre-fix store line bound to a nonexistent attempt.
  const dead = JSON.stringify({
    schemaVersion: 1, runId: 'c', eventId: 'EV-LATE', kind: 'verdict', attempt: 99,
    outcome: 'changesRequested', by: 'lead', state: 'confirmed',
    adjudicatedAt: iso(0.5), evidence: 'ev',
  });
  writeFileSync(p.eventsPath('c'), readFileSync(p.eventsPath('c'), 'utf8') + dead + '\n');
  const explained = JSON.parse(p.cli(p.explainArgs('CURRENT-F2')).stdout);
  assert.match(explained.shadow.diagnostics.join('\n'), /orphan_feedback_attempt:EV-LATE:99/);
  const candidate = explained.shadow.candidates.find((item: { alias: string }) => item.alias === 'dup1');
  // Only EV-C1 (+4) counts; the dead-attempt line neither adds -4 nor wins latest-time.
  assert.deepEqual(candidate.samples['T-FIX-C'], [1, 4, 0, 5, 5]);
});

// ---------------------------------------------------------------------------
// F3 — cross-alias conflict resolution at the identity-triple granularity
// ---------------------------------------------------------------------------

test('F3: cross-alias same-triple verdicts resolve latest-wins once, never per alias row summed', () => {
  const runs = [runFact('r1', 'T1', 'dup-a', iso(3)), runFact('r2', 'T1', 'dup-b', iso(3))];
  const older: FeedbackFact = {
    runId: 'r1', eventId: 'EV-SH1', kind: 'verdict', attempt: 1, outcome: 'accepted',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(2),
  };
  const newer: FeedbackFact = {
    runId: 'r2', eventId: 'EV-SH2', kind: 'verdict', attempt: 1, outcome: 'changesRequested',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(1),
  };
  const built = factsFor(runs, [older, newer], 'current');
  assert.doesNotMatch(built.diagnostics.join('\n'), /conflict/, 'a provable order across aliases is not a conflict');
  // The scorer dedupes dup-b into dup-a; the merged sample carries the winner only.
  assert.deepEqual(samplesOf(built.facts, 'dup-a')['T1'], [1, -4, 0, -3, -3]);
});

test('F3: a cross-alias tie is one named conflict covering both aliases; neither applies', () => {
  const runs = [runFact('r1', 'T1', 'dup-a', iso(3)), runFact('r2', 'T1', 'dup-b', iso(3))];
  const first: FeedbackFact = {
    runId: 'r1', eventId: 'EV-X1', kind: 'verdict', attempt: 1, outcome: 'accepted',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(2),
  };
  const second: FeedbackFact = {
    runId: 'r2', eventId: 'EV-X2', kind: 'verdict', attempt: 1, outcome: 'changesRequested',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(2),
  };
  const built = factsFor(runs, [first, second], 'current');
  assert.match(built.diagnostics.join('\n'), /verdict_conflict:T1\/dup-a,dup-b\/1:EV-X1,EV-X2/);
  assert.deepEqual(samplesOf(built.facts, 'dup-a')['T1'], [1, 0, 0, 1, 1]);

  // Unprovable times across aliases keep the named unknown diagnostic.
  const noTimeA: FeedbackFact = { runId: 'r1', eventId: 'EV-U1', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'lead', state: 'confirmed' };
  const noTimeB: FeedbackFact = { runId: 'r2', eventId: 'EV-U2', kind: 'verdict', attempt: 1, outcome: 'changesRequested', by: 'lead', state: 'confirmed' };
  const unprovable = factsFor(runs, [noTimeA, noTimeB], 'current');
  assert.match(unprovable.diagnostics.join('\n'), /verdict_unknown_time:T1\/dup-a,dup-b\/1:EV-U1,EV-U2/);
  assert.deepEqual(samplesOf(unprovable.facts, 'dup-a')['T1'], [1, 0, 0, 1, 1]);
});

test('F3: same-alias conflicts keep the existing single-alias key format; different triples stay separate', () => {
  const run = runFact('r1', 'T1', 'dup-a', iso(3));
  const first: FeedbackFact = { runId: 'r1', eventId: 'EV-A', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'lead', state: 'confirmed', adjudicatedAt: iso(2) };
  const tie: FeedbackFact = { ...first, eventId: 'EV-B', outcome: 'changesRequested' };
  const built = factsFor([run], [first, tie], 'current');
  assert.match(built.diagnostics.join('\n'), /verdict_conflict:T1\/dup-a\/1:EV-A,EV-B/);
  assert.deepEqual(samplesOf(built.facts, 'dup-a')['T1'], [1, 0, 0, 1, 1]);

  // A different triple on the same task must not join the dup group.
  const soloRun = runFact('r9', 'T1', 'solo', iso(3));
  const soloBuilt = factsFor([run, soloRun], [first, tie], 'current');
  const conflicts = soloBuilt.diagnostics.filter((line) => line.startsWith('verdict_conflict'));
  assert.equal(conflicts.length, 1);
  assert.deepEqual(samplesOf(soloBuilt.facts, 'solo')['T1'], [1, 0, 0, 1, 1]);
});

test('F3: the audited CE-8 scenario end-to-end through the real CLI (dup aliases, latest wins -4)', (t) => {
  const p = project(t);
  p.seed([ledgerRow('rd1', 'OLD-SH', 'dup1'), ledgerRow('rd2', 'OLD-SH', 'dup2')]);
  const f1 = p.writeRecord('ev1', attributionRecord('rd1', { eventId: 'EV-SH1', outcome: 'accepted', adjudicatedAt: iso(2) }));
  assert.equal(p.cli(['model-feedback', '--run=rd1', '--file=' + f1, '--dir=' + p.dir, '--json']).status, 0);
  const f2 = p.writeRecord('ev2', attributionRecord('rd2', { eventId: 'EV-SH2', outcome: 'changesRequested', adjudicatedAt: iso(1) }));
  assert.equal(p.cli(['model-feedback', '--run=rd2', '--file=' + f2, '--dir=' + p.dir, '--json']).status, 0);
  const explained = JSON.parse(p.cli(p.explainArgs('CURRENT-CE8')).stdout);
  assert.doesNotMatch(explained.shadow.diagnostics.join('\n'), /conflict/);
  const dup1 = explained.shadow.candidates.find((item: { alias: string }) => item.alias === 'dup1');
  assert.deepEqual(dup1.samples['OLD-SH'], [1, -4, 0, -3, -3]);
  // The second alias is deduped by triple: no independent summed candidate exists.
  assert.equal(
    explained.shadow.candidates.some((item: { alias: string }) => item.alias === 'dup2'),
    false,
  );
});

// ---------------------------------------------------------------------------
// F4 — P3 items: current behavior locked, third-party confirmed named
// ---------------------------------------------------------------------------

test('F4: revoking the latest verdict does NOT resurrect the older one (F-JOIN-AUD-03, status quo locked)', () => {
  const run = runFact('r1', 'T1', 'dup-a', iso(3));
  const accepted: FeedbackFact = { runId: 'r1', eventId: 'EV-R1', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'lead', state: 'confirmed', adjudicatedAt: iso(2) };
  const changes: FeedbackFact = { runId: 'r1', eventId: 'EV-R2', kind: 'verdict', attempt: 1, outcome: 'changesRequested', by: 'lead', state: 'confirmed', adjudicatedAt: iso(1.5) };
  const revoke: FeedbackFact = { runId: 'r1', eventId: 'EV-R3', kind: 'revoke', attempt: 1, outcome: 'falsePositive', by: 'lead', state: 'confirmed', adjudicatedAt: iso(1), supersedes: 'EV-R2' };
  const built = factsFor([run], [accepted, changes, revoke], 'current');
  // latest-wins drops EV-R1 before the frozen replay supersedes EV-R2: nothing effective.
  assert.deepEqual(samplesOf(built.facts, 'dup-a')['T1'], [1, 0, 0, 1, 1]);
});

test('F4: a verdict group carrying supersedes stays with the frozen replay; remaining verdicts sum (F-JOIN-AUD-04, status quo locked)', () => {
  const run = runFact('r1', 'T1', 'dup-a', iso(3));
  const m1: FeedbackFact = { runId: 'r1', eventId: 'EV-M1', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'lead', state: 'confirmed', adjudicatedAt: iso(3) };
  const m2: FeedbackFact = { runId: 'r1', eventId: 'EV-M2', kind: 'verdict', attempt: 1, outcome: 'changesRequested', by: 'lead', state: 'confirmed', adjudicatedAt: iso(2), supersedes: 'EV-M1' };
  const m3: FeedbackFact = { runId: 'r1', eventId: 'EV-M3', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'lead', state: 'confirmed', adjudicatedAt: iso(1) };
  const built = factsFor([run], [m1, m2, m3], 'current');
  assert.doesNotMatch(built.diagnostics.join('\n'), /conflict|unknown_time/);
  // EV-M1 is superseded; EV-M2 (-4) + EV-M3 (+4) keep summing — current semantics.
  assert.deepEqual(samplesOf(built.facts, 'dup-a')['T1'], [1, 0, 0, 1, 1]);
});

test('F4: a non-lead confirmed record is named at the mapping layer and never scored (F-JOIN-AUD-05)', () => {
  const run = runFact('r1', 'T1', 'dup-a', iso(3));
  const third: FeedbackFact = {
    runId: 'r1', eventId: 'EV-3P', kind: 'verdict', attempt: 1, outcome: 'accepted',
    by: 'peer-x', state: 'confirmed', adjudicatedAt: iso(1), evidence: 'ev',
  };
  const built = factsFor([run], [third], 'current');
  assert.match(built.diagnostics.join('\n'), /non_lead_confirmed_excluded:EV-3P/);
  assert.deepEqual(samplesOf(built.facts, 'dup-a')['T1'], [1, 0, 0, 1, 1]);

  // mapFeedbackFact is the named source; lead-confirmed stays silent as before.
  const mapped = mapFeedbackFact(third, run);
  assert.deepEqual(mapped.diagnostics, ['non_lead_confirmed_excluded:EV-3P']);
  const lead = mapFeedbackFact({ ...third, eventId: 'EV-LD', by: 'lead' }, run);
  assert.deepEqual(lead.diagnostics, []);
});

// ---------------------------------------------------------------------------
// F5 guard — the fixed boundaries must not leak into the default path
// ---------------------------------------------------------------------------

test('F5: explain stays read-only and reproducible after the fix; the frozen policy version is unchanged', (t) => {
  const p = project(t);
  p.seed([ledgerRow('d', 'T-FIX-D', 'dup1')]);
  const file = p.writeRecord('att-d', attributionRecord('d', { eventId: 'EV-D1' }));
  assert.equal(p.cli(['model-feedback', '--run=d', '--file=' + file, '--dir=' + p.dir, '--json']).status, 0);
  const before = readFileSync(p.ledger, 'utf8');
  const first = p.cli(p.explainArgs('CURRENT-F5'));
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.equal(readFileSync(p.ledger, 'utf8'), before, 'explain must not touch the dispatch ledger');
  const again = p.cli(p.explainArgs('CURRENT-F5'));
  const a = JSON.parse(first.stdout);
  const b = JSON.parse(again.stdout);
  assert.equal(a.shadow.policyVersion, 'PF-ROUTING-02C0/v1');
  assert.deepEqual(a.shadow.candidates, b.shadow.candidates, 'identical input yields identical shadow output');
});
