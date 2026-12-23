/**
 * PF-ROUTING-02C-JOIN · feedback attribution, explain, and shadow/opt-in routing.
 *
 * Red-before-green: on the pre-implementation baseline this file fails because
 * `src/core/routing-attribution.ts` and the shadow wiring do not exist yet.
 *
 * Coverage map (task criteria):
 *  - M1 native job/attempt/version + feedback mapping; subject cannot self-sign;
 *    attribution binds independent adjudication, versions, root cause, evidence;
 *    append-only supersedes corrections replay.
 *  - M2 legacy rows without delivery fields stay unknown; missing receipt,
 *    timeout, quota, auth handling compared with 02B/02C0 vocabulary;
 *    unauthorized feedback writes are rejected; previews write nothing.
 *  - M3 same input compared across the old selector and the shadow explain
 *    (dual-entry parity, experience L-001); real CLI dry-run and local fake
 *    executors agree on seed, profiles, probabilities, order, actual fallback;
 *    an explicit estimate.primary frozen chain is never rewritten.
 *  - M4 isolated-config opt-in works for the builder pool, the audit pool keeps
 *    the old strategy, toggling back restores the old order, events are kept;
 *    the full 02C0 golden is replayed and the default path shows zero drift.
 *  - M5 quality gates and CLI error shapes (exit 2, no stack traces).
 *  - M6 02C-IMPL audit decisions: multiple verified verdicts without supersedes
 *    keep the latest provable time (never summed); ties or unprovable times are
 *    recorded as conflict/unknown with named diagnostics; ACCEPTED +4 only with a
 *    valid delivery; unknown outcomes and invalid dates surface named diagnostics.
 */

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  buildAttributionFacts,
  mapFeedbackFact,
  mapRunFact,
} from '../src/core/routing-attribution.ts';
import type { FeedbackFact, RunFact } from '../src/core/routing-attribution.ts';
import { POLICY_VERSION, computeRoutingPolicyV1, evaluateAllQueries } from '../src/core/routing-policy-v1.ts';
import type { RoutingFacts } from '../src/core/routing-policy-v1.ts';
import { readModelReviewScore, recordModelFeedback } from '../src/commands/model-feedback.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const TASK_EXAMPLE = JSON.parse(
  readFileSync(new URL('./fixtures/brief/valid.json', import.meta.url), 'utf8'),
) as Record<string, unknown>;
const GOLDEN_CASES = JSON.parse(
  readFileSync(new URL('../docs/engineering/plans/PF-ROUTING-02C0/cases.json', import.meta.url), 'utf8'),
) as RoutingFacts;
const GOLDEN_EXPECTED = JSON.parse(
  readFileSync(new URL('../docs/engineering/plans/PF-ROUTING-02C0/expected.json', import.meta.url), 'utf8'),
) as { scenarios: Array<{ id: string; queries: Array<Record<string, unknown>> }> };

const DAY = 86_400_000;
const NOW = Date.parse('2026-12-04T00:00:00.000Z');
const iso = (ageDays: number) => new Date(NOW - ageDays * DAY).toISOString();

const FAKE_EXECUTOR = [
  "const fs = require('node:fs');",
  "const path = require('node:path');",
  'const model = process.argv[1];',
  "fs.appendFileSync('calls', model + '\\n');",
  'const entry = JSON.parse(fs.readFileSync(\'responses.json\', \'utf8\'))[model];',
  'if (entry) { process.stderr.write(entry.message); process.exitCode = entry.exitCode; }',
  'const receipt = process.argv[2];',
  "if (receipt && !process.exitCode) { fs.mkdirSync(path.dirname(receipt), { recursive: true }); fs.writeFileSync(receipt, '---\\ntitle: fake delivery receipt by ' + model + '\\ndoc_type: delivery_receipt\\nstatus: DONE\\n---\\n\\nFake executor success.\\n'); }",
].join(' ');

function isoNow(ageDays: number): string {
  return new Date(Date.now() - ageDays * DAY).toISOString();
}

/** Project harness: temp repo with models.json, ledger, feedback dir and a fake executor. */
function project(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'flow-shadow-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const evidence = join(dir, 'docs', 'engineering', 'evidence');
  const ledger = join(evidence, 'agent-runs.jsonl');
  const feedback = join(evidence, 'model-feedback');
  const modelsFile = join(dir, 'explicit-models.json');
  const config = {
    schemaVersion: 1,
    // REWORK-01 C4: audit-pool assertions use a read-only fake executor; writable review gate is covered in run/dual-seat tests.
    executors: { fake: { readOnly: true, command: [process.execPath, '-e', FAKE_EXECUTOR, '{model}', '{receipt}'] } },
    models: {
      first: { executor: 'fake', model: 'fake-a', effort: 'low' },
      second: { executor: 'fake', model: 'fake-b' },
    },
    profiles: {
      builder: { prefer: ['first', 'second'], adaptive: true },
      ops: { prefer: ['first', 'second'], adaptive: true },
      auditor: { prefer: ['first', 'second'] },
    },
    retry: { maxAttempts: 2 },
  };
  const saveConfig = () => writeFileSync(modelsFile, JSON.stringify(config));
  writeFileSync(join(dir, 'responses.json'), '{}');
  saveConfig();
  const calls = () => {
    const path = join(dir, 'calls');
    return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n').filter(Boolean) : [];
  };
  const cli = (args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8' });
  const runArgs = (id: string, args: string[], role = 'builder', extra: Record<string, unknown> = {}) => {
    const task = join(dir, id + '.task.json');
    writeFileSync(task, JSON.stringify({
      ...TASK_EXAMPLE,
      id,
      role,
      access: { ...(TASK_EXAMPLE.access as Record<string, unknown>), read_only: role !== 'builder' && role !== 'ops' },
      ...extra,
    }));
    return ['run', '--task=' + task, '--models=' + modelsFile, '--dir=' + dir, ...args];
  };
  const explainArgs = (id: string, role = 'builder') => {
    const task = join(dir, id + '.task.json');
    if (!existsSync(task)) {
      writeFileSync(task, JSON.stringify({
        ...TASK_EXAMPLE,
        id,
        role,
        access: { ...(TASK_EXAMPLE.access as Record<string, unknown>), read_only: role !== 'builder' && role !== 'ops' },
      }));
    }
    return ['model', 'explain', '--task=' + task, '--models=' + modelsFile, '--dir=' + dir, '--json'];
  };
  const seed = (rows: unknown[]) => {
    mkdirSync(dirname(ledger), { recursive: true });
    writeFileSync(ledger, rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
  };
  const feedbackPathFor = (runId: string) => join(feedback, runId + '.json');
  const writeLegacyFeedback = (entry: Record<string, unknown>, outcome: string) => {
    mkdirSync(feedback, { recursive: true });
    const { runId, attempt, at, taskId, role, profile, model, modelName, agent, effort, executor, receiptPath } = entry as Record<string, unknown>;
    writeFileSync(feedbackPathFor(runId as string), JSON.stringify({
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      run: { runId, attempt, at, taskId, role, profile, model, executor, receiptPath, modelName, agent, effort },
      outcome,
      reason: 'reviewed by lead',
    }) + '\n');
  };
  return { dir, ledger, feedback, config, saveConfig, calls, cli, runArgs, explainArgs, seed, writeLegacyFeedback, modelsFile };
}

function ok(result: ReturnType<ReturnType<typeof project>['cli']>, status = 0) {
  assert.equal(result.status, status, result.stderr + result.stdout);
  return JSON.parse(result.stdout);
}

function attempt(runId: string, taskId: string, alias: string, ageDays: number, extra: Record<string, unknown> = {}) {
  const model = alias === 'first' ? 'fake-a' : 'fake-b';
  return {
    schemaVersion: 1,
    at: isoNow(ageDays),
    runId,
    taskId,
    role: 'builder',
    profile: 'builder',
    model: alias,
    modelName: model,
    agent: 'fake',
    ...(alias === 'first' ? { effort: 'low' } : {}),
    executor: 'fake',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 3,
    receiptPath: 'docs/engineering/tasks/交付-' + taskId + '.md',
    ...extra,
  };
}

function runFact(runId: string, taskId: string, alias: string, at: string, extra: Partial<RunFact> = {}): RunFact {
  return {
    runId,
    attempt: 1,
    taskId,
    role: 'builder',
    profile: 'builder',
    model: alias,
    agent: 'fake',
    modelName: alias === 'first' ? 'fake-a' : 'fake-b',
    at,
    exitCode: 0,
    failure: 'none',
    signal: '',
    ...extra,
  };
}

const identities = {
  first: { agent: 'fake', modelName: 'fake-a', effort: 'low' },
  second: { agent: 'fake', modelName: 'fake-b', effort: null },
};

function factsFor(runs: RunFact[], feedback: FeedbackFact[], currentTaskId: string, extra: Record<string, unknown> = {}) {
  return buildAttributionFacts({
    identities: identities as never,
    runs,
    feedback,
    scope: {
      project: 'project-fixture',
      role: 'builder',
      profile: 'builder',
      currentTaskId,
      candidates: ['first', 'second'],
      mode: 'adaptive',
      nowIso: new Date(NOW).toISOString(),
      ...extra,
    },
  });
}

// ---------------------------------------------------------------------------
// M1 — native fact and feedback mapping
// ---------------------------------------------------------------------------

test('M1: native job/attempt facts map onto the frozen attempt vocabulary', () => {
  const clean = mapRunFact(runFact('R1', 'T1', 'first', iso(2), { delivered: true, ok: true }));
  assert.deepEqual(clean.events.map((event) => event.outcome), ['onTimeOk']);
  assert.deepEqual(clean.diagnostics, []);

  const receiptless = mapRunFact(runFact('R2', 'T2', 'first', iso(2), { delivered: false, ok: false, deliveryFailure: 'missing_receipt' }));
  assert.deepEqual(receiptless.events.map((event) => event.outcome), ['missingReceipt']);

  const commitless = mapRunFact(runFact('R3', 'T3', 'first', iso(2), { delivered: false, ok: false, deliveryFailure: 'invalid_commit' }));
  assert.deepEqual(commitless.events.map((event) => event.outcome), ['missingCommit']);

  const timeout = mapRunFact(runFact('R4', 'T4', 'first', iso(2), { delivered: false, ok: false, timedOut: true }));
  assert.deepEqual(timeout.events.map((event) => event.outcome), ['timeoutReplaced']);

  const verify = mapRunFact(runFact('R5', 'T5', 'first', iso(2), { delivered: true, ok: false, deliveryFailure: 'verification_failed' }));
  assert.deepEqual(verify.events.map((event) => event.outcome), ['verificationFailed']);

  const quota = mapRunFact(runFact('R6', 'T6', 'first', iso(2), { exitCode: 1, failure: 'quota', delivered: false, ok: false }));
  assert.deepEqual(quota.events.map((event) => event.outcome), ['quota']);

  const auth = mapRunFact(runFact('R7', 'T7', 'first', iso(2), { exitCode: 1, failure: 'auth', delivered: false, ok: false }));
  assert.deepEqual(auth.events.map((event) => event.outcome), ['auth']);

  const extended = mapRunFact(runFact('R8', 'T8', 'first', iso(2), { delivered: true, ok: true, extensionApproved: true }));
  assert.deepEqual(extended.events.map((event) => event.outcome), ['extensionApproved', 'extendedOk']);
  assert.equal(extended.events[1]!.extensionCause, undefined);

  const external = mapRunFact(runFact('R9', 'T9', 'first', iso(2), {
    delivered: true, ok: true, extensionApproved: true, extensionCause: 'external',
  }));
  assert.equal(external.events[1]!.extensionCause, 'external');

  // Event ids are deterministic (same run + attempt maps to the same eventId).
  const again = mapRunFact(runFact('R1', 'T1', 'first', iso(9), { delivered: true, ok: true }));
  assert.equal(again.events[0]!.eventId, clean.events[0]!.eventId);
});

test('M1: attribution binds independent verdicts with versions, root cause and evidence', () => {
  const run = runFact('R1', 'T1', 'first', iso(2), { delivered: true, ok: true });
  const feedback: FeedbackFact = {
    runId: 'R1',
    eventId: 'EV-v1',
    kind: 'verdict',
    attempt: 1,
    outcome: 'accepted',
    by: 'lead',
    state: 'confirmed',
    adjudicatedAt: iso(1),
    deliveryVersion: 'aaa111',
    auditVersion: 'bbb222',
    rootCauseId: 'RC-OK',
    evidence: 'docs/engineering/evidence/X/M1.md',
  };
  const mapped = mapFeedbackFact(feedback, run);
  assert.equal(mapped.events.length, 1);
  assert.equal(mapped.events[0]!.kind, 'verdict');
  assert.equal(mapped.events[0]!.outcome, 'accepted');
  assert.equal(mapped.events[0]!.by, 'lead');
  assert.equal(mapped.events[0]!.state, 'confirmed');
  assert.equal(mapped.events[0]!.attempt, 1);
  assert.deepEqual(mapped.diagnostics, []);

  // A verdict bound to an unknown run is reported, never silently attached.
  const orphan = mapFeedbackFact(feedback, undefined);
  assert.deepEqual(orphan.events, []);
  assert.match(orphan.diagnostics.join('\n'), /orphan_feedback:EV-v1/);

  // A subject self-review read back from an existing store contributes nothing and is named.
  const selfSigned = mapFeedbackFact({ ...feedback, eventId: 'EV-self', by: 'first' }, run);
  assert.equal(selfSigned.events[0]!.state, 'pending');
  assert.match(selfSigned.diagnostics.join('\n'), /self_signed_excluded:EV-self/);

  // The bound feedback lands in the right sample row and moves the score.
  const built = factsFor([run], [feedback], 'current');
  assert.deepEqual(built.diagnostics, []);
  const result = computeRoutingPolicyV1(built.facts, 'live', 'current');
  const candidate = result.candidates.find((item) => item.alias === 'first')!;
  assert.deepEqual(candidate.samples['T1'], [1, 4, 0, 5, 5]);
});

test('M1: append-only supersedes corrections replay deterministically', () => {
  const run = runFact('R1', 'T1', 'first', iso(2), { delivered: true, ok: true });
  const verdict: FeedbackFact = {
    runId: 'R1', eventId: 'EV-v1', kind: 'verdict', attempt: 1, outcome: 'accepted',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(1),
  };
  const revoke: FeedbackFact = {
    runId: 'R1', eventId: 'EV-v2', kind: 'revoke', attempt: 1, outcome: 'falsePositive',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(0.5), supersedes: 'EV-v1',
  };
  const before = factsFor([run], [verdict], 'current');
  const after = factsFor([run], [verdict, revoke], 'current');
  const scoreOf = (facts: RoutingFacts, alias: string) =>
    computeRoutingPolicyV1(facts, 'live', 'current').candidates.find((item) => item.alias === alias)!.score;
  assert.equal(scoreOf(before.facts, 'first'), 5);
  assert.equal(scoreOf(after.facts, 'first'), 1);
  // Replay is stable: identical input yields identical output.
  assert.equal(JSON.stringify(after.facts), JSON.stringify(factsFor([run], [verdict, revoke], 'current').facts));
});

// ---------------------------------------------------------------------------
// M2 — legacy rows, negatives, comparison with 02B/02C0 vocabulary
// ---------------------------------------------------------------------------

test('M2: legacy rows without delivery fields stay unknown and never count as success', () => {
  const legacyRun = runFact('R1', 'T1', 'first', iso(2));
  const legacy = mapRunFact(legacyRun);
  assert.deepEqual(legacy.events.map((event) => event.outcome), ['legacyExitOnly']);
  assert.deepEqual(legacy.diagnostics, []);

  const built = factsFor([legacyRun], [], 'current');
  const result = computeRoutingPolicyV1(built.facts, 'live', 'current');
  assert.deepEqual(result.candidates.find((item) => item.alias === 'first')!.samples['T1'], [0, 0, 0, 0, 0]);

  // But a verified missing receipt is an explicit -5, not "unknown".
  const verifiedRun = runFact('R2', 'T2', 'first', iso(2), { delivered: false, ok: false, deliveryFailure: 'missing_receipt' });
  assert.deepEqual(mapRunFact(verifiedRun).events.map((event) => event.outcome), ['missingReceipt']);
  const built2 = factsFor([verifiedRun], [], 'current');
  const result2 = computeRoutingPolicyV1(built2.facts, 'live', 'current');
  assert.deepEqual(result2.candidates.find((item) => item.alias === 'first')!.samples['T2'], [-5, 0, 0, -5, -5]);
});

test('M2: every mapped attempt outcome is inside the frozen 02C0 vocabulary', () => {
  const frozen = new Set([
    'onTimeOk', 'extendedOk', 'extensionApproved', 'timeoutReplaced', 'missingReceipt', 'missingCommit',
    'executionFailed', 'verificationFailed', 'legacyExitOnly', 'quota', 'auth', 'platformFailure',
    'requirementChange', 'externalBlock',
  ]);
  const samples: Array<Partial<RunFact>> = [
    { delivered: true, ok: true },
    { delivered: false, ok: false, deliveryFailure: 'missing_receipt' },
    { delivered: false, ok: false, deliveryFailure: 'invalid_receipt' },
    { delivered: false, ok: false, deliveryFailure: 'missing_commit' },
    { delivered: false, ok: false, deliveryFailure: 'verification_failed' },
    { delivered: true, ok: false, deliveryFailure: 'verification_failed' },
    { delivered: false, ok: false, deliveryFailure: 'infrastructure_failed' },
    { delivered: false, ok: false, exitCode: 1, failure: 'other' },
    { delivered: false, ok: false, exitCode: 1, failure: 'quota' },
    { delivered: false, ok: false, exitCode: 1, failure: 'auth' },
    { delivered: false, ok: false, timedOut: true },
    {},
    { delivered: false, ok: false, deliveryFailure: 'weird_new_code' },
  ];
  const outcomes: string[] = [];
  let sawUnknownDiagnostic = false;
  samples.forEach((extra, index) => {
    const mapped = mapRunFact(runFact('R' + index, 'T' + index, 'first', iso(2), extra));
    outcomes.push(...mapped.events.filter((event) => event.kind === 'attempt').map((event) => event.outcome));
    if (extra.deliveryFailure === 'weird_new_code') {
      assert.match(mapped.diagnostics.join('\n'), /unknown_delivery_failure:weird_new_code/);
      sawUnknownDiagnostic = true;
    }
  });
  assert.ok(sawUnknownDiagnostic);
  for (const outcome of outcomes) {
    assert.ok(outcome === 'unknown' || frozen.has(outcome), `outcome outside the frozen vocabulary: ${outcome}`);
  }
});

test('M2: model-feedback --file records attribution events; subject self-signing is rejected; preview writes nothing', (t) => {
  const p = project(t);
  const entry = attempt('a', 'TASK-A', 'first', 2, { delivered: true, ok: true });
  p.seed([entry]);

  const recordFile = join(p.dir, 'attribution.json');
  const record = {
    schemaVersion: 1,
    eventId: 'EV-A-v1',
    kind: 'verdict',
    attempt: 1,
    outcome: 'accepted',
    by: 'lead',
    state: 'confirmed',
    adjudicatedAt: iso(1),
    deliveryVersion: 'd1',
    auditVersion: 'a1',
    rootCauseId: 'RC-1',
    evidence: 'docs/engineering/evidence/TASK-A/M1.md',
  };

  // Preview validates but writes nothing.
  writeFileSync(recordFile, JSON.stringify({ ...record, outcome: 'approved' }));
  const badPreview = p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--preview', '--dir=' + p.dir, '--json']);
  assert.equal(badPreview.status, 2);
  assert.match(badPreview.stdout + badPreview.stderr, /unknown_outcome:verdict\/approved/);
  assert.equal(existsSync(p.feedback), false);

  // Unknown outcome on a real write is rejected with a named diagnostic and no stack.
  const badWrite = p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--dir=' + p.dir, '--json']);
  assert.equal(badWrite.status, 2);
  assert.doesNotMatch(badWrite.stderr, /at .*:\d+:\d+/);

  // The evaluated subject cannot co-sign its own run.
  writeFileSync(recordFile, JSON.stringify({ ...record, outcome: 'accepted', by: 'first' }));
  const selfSigned = p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--dir=' + p.dir, '--json']);
  assert.equal(selfSigned.status, 2);
  assert.match(selfSigned.stdout + selfSigned.stderr, /self-signing/);
  assert.equal(existsSync(p.feedback), false);

  // A valid record appends; the store keeps one event line.
  writeFileSync(recordFile, JSON.stringify(record));
  const good = ok(p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--dir=' + p.dir, '--json']));
  assert.equal(good.created, true);
  const eventsFile = join(p.feedback, 'a.events.jsonl');
  assert.equal(existsSync(eventsFile), true);
  assert.equal(readFileSync(eventsFile, 'utf8').trim().split('\n').length, 1);

  // Re-appending the identical eventId is a no-op; conflicting content is rejected.
  const repeat = ok(p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--dir=' + p.dir, '--json']));
  assert.equal(repeat.created, false);
  assert.equal(readFileSync(eventsFile, 'utf8').trim().split('\n').length, 1);
  writeFileSync(recordFile, JSON.stringify({ ...record, outcome: 'changesRequested' }));
  const conflict = p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--dir=' + p.dir, '--json']);
  assert.equal(conflict.status, 2);
  assert.match(conflict.stdout + conflict.stderr, /duplicate_event_conflict:EV-A-v1/);
  assert.equal(readFileSync(eventsFile, 'utf8').trim().split('\n').length, 1);

  // Supersedes against an unknown target is rejected at write time (not silently ineffective).
  writeFileSync(recordFile, JSON.stringify({
    ...record, eventId: 'EV-A-v2', outcome: 'changesRequested', supersedes: 'EV-NOPE',
  }));
  const dangling = p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--dir=' + p.dir, '--json']);
  assert.equal(dangling.status, 2);
  assert.match(dangling.stdout + dangling.stderr, /supersedes_unknown_target:EV-NOPE/);

  // An invalid date is rejected by the write-side vocabulary/date check.
  writeFileSync(recordFile, JSON.stringify({
    ...record, eventId: 'EV-A-v2', outcome: 'accepted', supersedes: 'EV-A-v1', adjudicatedAt: 'not-a-date',
  }));
  const badDate = p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--dir=' + p.dir, '--json']);
  assert.equal(badDate.status, 2);
  assert.match(badDate.stdout + badDate.stderr, /invalid_adjudicated_at/);

  // The valid correction lands and flips the sample on the next explain.
  writeFileSync(recordFile, JSON.stringify({
    ...record, eventId: 'EV-A-v2', outcome: 'changesRequested', supersedes: 'EV-A-v1', adjudicatedAt: iso(0.5),
  }));
  ok(p.cli(['model-feedback', '--run=a', '--file=' + recordFile, '--dir=' + p.dir, '--json']));
  const explained = ok(p.cli(p.explainArgs('CURRENT-X')));
  const candidate = explained.shadow.candidates.find((item: { alias: string }) => item.alias === 'first')!;
  // onTimeOk +1 and the superseding changesRequested -4.
  assert.equal(candidate.score, -3);
});

test('M2: legacy single-outcome feedback keeps its old meaning (verdict by lead)', (t) => {
  const p = project(t);
  const entry = attempt('b', 'TASK-B', 'first', 2, { delivered: true, ok: true });
  p.seed([entry]);
  const ledgerRow = JSON.parse(readFileSync(p.ledger, 'utf8').trim());
  const result = recordModelFeedback(p.dir, 'b', 'accepted', 'legacy review path');
  assert.equal(result.created, true);
  assert.equal(readModelReviewScore(p.dir, ledgerRow), 4);
  const explained = ok(p.cli(p.explainArgs('CURRENT-Y')));
  const candidate = explained.shadow.candidates.find((item: { alias: string }) => item.alias === 'first')!;
  assert.equal(candidate.score, 5);
});

// ---------------------------------------------------------------------------
// M3 — dual entry parity, seeds, frozen chain
// ---------------------------------------------------------------------------

test('M3: run --policy=shadow and flow model explain agree on the same input', (t) => {
  const p = project(t);
  p.seed([
    attempt('m3-1', 'T-M3-A', 'first', 2),
    attempt('m3-2', 'T-M3-B', 'second', 3, { delivered: true, ok: true }),
    attempt('m3-3', 'T-M3-C', 'second', 4, { delivered: true, ok: true, extensionApproved: true }),
  ]);
  const runView = ok(p.cli(p.runArgs('CURRENT-M3', ['--dry-run', '--policy=shadow', '--json'])));
  const explainView = ok(p.cli(p.explainArgs('CURRENT-M3')));
  assert.equal(runView.shadow.policyVersion, POLICY_VERSION);
  assert.equal(explainView.shadow.policyVersion, POLICY_VERSION);
  for (const key of ['policyVersion', 'mode', 'candidates', 'order', 'primary', 'drift', 'diagnostics', 'seed']) {
    assert.deepEqual(explainView.shadow[key], runView.shadow[key], `shadow field ${key} differs between entries`);
  }
  // Same input across entries must agree on the candidate order the OLD path would dispatch.
  assert.deepEqual(runView.attempts.map((item: { model: string }) => item.model), explainView.old.order);
  // The default path must be untouched by the mere presence of the flag machinery.
  const plain = ok(p.cli(p.runArgs('CURRENT-M3', ['--dry-run', '--json'])));
  assert.equal(Object.hasOwn(plain, 'shadow'), false);
  assert.deepEqual(plain.attempts, runView.attempts);
  assert.deepEqual(plain.selection, runView.selection);
});

test('M3: shadow probabilities and draws use the frozen seed and the hand-checkable anchor', (t) => {
  const p = project(t);
  // 'first': one on-time delivery (T=+1, baseScore 0 -> 1); 'second': one attributable
  // failure (T=-1, baseScore -2 -> -3). The 4-point gap gives a 2:1 weight and 64.17%/35.83%.
  p.seed([
    attempt('p-1', 'T-P-OK', 'first', 2, { delivered: true, ok: true }),
    attempt('p-2', 'T-P-FAIL', 'second', 3, { delivered: false, ok: false, exitCode: 1, failure: 'other' }),
  ]);
  const explained = ok(p.cli(p.explainArgs('TASK-SEED-1')));
  const byAlias = Object.fromEntries(explained.shadow.candidates.map((item: { alias: string }) => [item.alias, item]));
  assert.equal(byAlias.first.score, 1);
  assert.equal(byAlias.second.score, -3);
  assert.equal(byAlias.first.displayPercent, '64.17%');
  assert.equal(byAlias.second.displayPercent, '35.83%');
  // The draw is reproducible for the same seed and stable across runs.
  const again = ok(p.cli(p.explainArgs('TASK-SEED-1')));
  assert.deepEqual(again.shadow.order, explained.shadow.order);
  assert.deepEqual(again.shadow.primary, explained.shadow.primary);
  assert.equal(explained.shadow.seed.taskId, 'TASK-SEED-1');
  assert.deepEqual(
    [explained.shadow.seed.role, explained.shadow.seed.profile],
    ['builder', 'builder'],
  );
});

test('M3: an explicit estimate.primary frozen chain is never rewritten by --policy=v1', (t) => {
  const p = project(t);
  p.seed([
    attempt('f-1', 'T-F-A', 'first', 2),
    attempt('f-2', 'T-F-B', 'first', 3, { deliveryFailure: 'missing_receipt', delivered: false, ok: false }),
  ]);
  const frozen = ok(p.cli(p.runArgs('TASK-FROZEN', ['--dry-run', '--policy=v1', '--json'], 'builder', {
    estimate: { minutes: 10, confidence: 'low', basis: 'fixture', primary: 'second', fallback: ['first'] },
  })));
  assert.equal(frozen.frozenPrimary, 'second');
  assert.deepEqual(frozen.attempts.map((item: { model: string }) => item.model), ['second', 'first']);
  assert.ok(frozen.shadow !== undefined);
  // The shadow reports the frozen chain as its old order but never rewrites the dispatch chain.
  assert.deepEqual(frozen.shadow.oldOrder, ['second', 'first']);
});

test('M3: a real local dispatch through --policy=v1 follows the shadow draw order', (t) => {
  const p = project(t);
  p.config.retry.maxAttempts = 2;
  p.saveConfig();
  // 'first' only has legacy rows (old +1 execution, no valid delivery);
  // 'second' has a verified accepted delivery (old +1+4-2, new +5-2).
  const secondEntry = attempt('v-2', 'T-V-B', 'second', 2, { delivered: true, ok: true });
  p.seed([secondEntry]);
  p.writeLegacyFeedback(secondEntry, 'accepted');
  const shadow = ok(p.cli(p.runArgs('TASK-REAL', ['--dry-run', '--policy=shadow', '--json'])));
  const expectedPrimary = shadow.shadow.primary;
  const dispatched = ok(p.cli(p.runArgs('TASK-REAL', ['--policy=v1', '--json'])));
  assert.equal(dispatched.attempts[0].model, expectedPrimary);
  assert.deepEqual(p.calls(), [expectedPrimary === 'first' ? 'fake-a' : 'fake-b']);
});

// ---------------------------------------------------------------------------
// M4 — opt-in, rollback, golden replay, zero drift
// ---------------------------------------------------------------------------

test('M4: opt-in reorders the builder pool; the audit pool keeps the old strategy; toggling restores', (t) => {
  const p = project(t);
  // 'first': legacy exit-0 row -> old +1 execution, no valid delivery -> new D 0;
  // its accepted verdict is credited by the old path (+4) but gated out by v1.
  const e1 = attempt('4a', 'T-4-A', 'first', 2);
  // 'second': verified delivered+ok with the same accepted verdict.
  const e2 = attempt('4b', 'T-4-B', 'second', 2, { delivered: true, ok: true });
  p.seed([e1, e2]);
  p.writeLegacyFeedback(e1, 'accepted');
  p.writeLegacyFeedback(e2, 'accepted');

  const before = ok(p.cli(p.runArgs('TASK-OFF', ['--dry-run', '--json'])));
  const beforeOrder = before.selection.candidates.map((item: { model: string }) => item.model);
  assert.deepEqual(beforeOrder, ['first', 'second']);
  assert.deepEqual(before.attempts.map((item: { model: string }) => item.model), beforeOrder);

  const v1 = ok(p.cli(p.runArgs('TASK-V1', ['--dry-run', '--policy=v1', '--json'])));
  // first: old = 0 + 1 + 4 = 5; new = 0 + 0 (delivery-gated) = 0.
  // second: old = -2 + 1 + 4 = 3; new = -2 + 1 + 4 = 3.
  const first = v1.shadow.candidates.find((item: { alias: string }) => item.alias === 'first');
  const second = v1.shadow.candidates.find((item: { alias: string }) => item.alias === 'second');
  assert.equal(first.score, 0);
  assert.equal(second.score, 3);
  assert.equal(v1.shadow.oldPrimary, 'first');
  // Opt-in took effect: the dispatched chain follows the draw, and the shadow is reported.
  assert.equal(v1.attempts[0].model, v1.shadow.order[0]);
  assert.equal(v1.policy, 'v1');

  // Audit pool: the configured order of an auditor role is never switched.
  const audit = ok(p.cli(p.runArgs('TASK-AUDIT', ['--dry-run', '--policy=v1', '--json'], 'auditor')));
  assert.deepEqual(audit.attempts.map((item: { model: string }) => item.model), ['first', 'second']);
  assert.match((audit.shadow?.diagnostics ?? []).join('\n'), /audit pool keeps the configured order/);

  // Toggle back: the old order is restored, recorded events stay untouched.
  const after = ok(p.cli(p.runArgs('TASK-OFF-2', ['--dry-run', '--json'])));
  assert.deepEqual(after.selection.candidates.map((item: { model: string }) => item.model), beforeOrder);
  assert.equal(Object.hasOwn(after, 'shadow'), false);
  const ledgerText = readFileSync(p.ledger, 'utf8');
  assert.equal(ledgerText.split('\n').filter(Boolean).length, 2);
});

test('M4: the full 02C0 golden replays through the scorer with zero mismatches', () => {
  const results = evaluateAllQueries(GOLDEN_CASES);
  let queries = 0;
  let rows = 0;
  for (const scenario of GOLDEN_EXPECTED.scenarios) {
    for (const query of scenario.queries) {
      queries += 1;
      const actual = results.find((item) => item.scenarioId === scenario.id && item.id === query.id);
      assert.ok(actual !== undefined, `missing query ${scenario.id}/${String(query.id)}`);
      const expectedRows = query.candidates as Array<Record<string, unknown>>;
      rows += expectedRows.length;
      assert.equal(actual.candidates.length, expectedRows.length);
      expectedRows.forEach((expected, index) => {
        const candidate = actual.candidates[index]!;
        assert.equal(candidate.alias, expected.alias);
        assert.deepEqual(candidate.samples, expected.samples);
        assert.equal(candidate.historyAdjustment, expected.historyAdjustment);
        assert.equal(candidate.baseScore, expected.baseScore);
        assert.equal(candidate.score, expected.score);
        assert.equal(candidate.relativeWeight, expected.relativeWeight);
        assert.equal(candidate.probability, expected.probability);
        assert.equal(candidate.displayPercent, expected.displayPercent);
      });
    }
  }
  assert.equal(queries, 29);
  assert.equal(rows, 39);
});

// ---------------------------------------------------------------------------
// M6 — 02C-IMPL audit decisions
// ---------------------------------------------------------------------------

test('M6: multiple verified verdicts without supersedes keep the latest provable time, never the sum', () => {
  const run = runFact('R1', 'T1', 'first', iso(3), { delivered: true, ok: true });
  const older: FeedbackFact = {
    runId: 'R1', eventId: 'EV-old', kind: 'verdict', attempt: 1, outcome: 'changesRequested',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(2),
  };
  const newer: FeedbackFact = {
    runId: 'R1', eventId: 'EV-new', kind: 'verdict', attempt: 1, outcome: 'accepted',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(1),
  };
  const built = factsFor([run], [older, newer], 'current');
  assert.deepEqual(built.diagnostics, []);
  const result = computeRoutingPolicyV1(built.facts, 'live', 'current');
  // Only the latest counts: +4 (not -4+4=0, not a sum).
  assert.deepEqual(result.candidates[0]!.samples['T1'], [1, 4, 0, 5, 5]);

  // Equal provable times are a named conflict: neither verdict is applied.
  const tie: FeedbackFact = { ...older, eventId: 'EV-tie', outcome: 'accepted', adjudicatedAt: iso(2) };
  const tieBuilt = factsFor([run], [older, tie], 'current');
  assert.match(tieBuilt.diagnostics.join('\n'), /verdict_conflict:T1\/first\/1:EV-old,EV-tie/);
  const tieResult = computeRoutingPolicyV1(tieBuilt.facts, 'live', 'current');
  assert.deepEqual(tieResult.candidates[0]!.samples['T1'], [1, 0, 0, 1, 1]);

  // Unprovable time is recorded as unknown with a named diagnostic.
  const noTimeA: FeedbackFact = { runId: 'R1', eventId: 'EV-nt-a', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'lead', state: 'confirmed' };
  const noTimeB: FeedbackFact = { ...noTimeA, eventId: 'EV-nt-b', outcome: 'changesRequested' };
  const unprovable = factsFor([run], [noTimeA, noTimeB], 'current');
  assert.match(unprovable.diagnostics.join('\n'), /verdict_unknown_time:T1\/first\/1:EV-nt-a,EV-nt-b/);
  assert.deepEqual(computeRoutingPolicyV1(unprovable.facts, 'live', 'current').candidates[0]!.samples['T1'], [1, 0, 0, 1, 1]);

  // resolveSampleVerdicts is shared: supersedes-linked verdicts are left to the frozen replay.
  const linked = factsFor([run], [older, { ...newer, supersedes: 'EV-old' }], 'current');
  assert.deepEqual(linked.diagnostics, []);
});

test('M6: ACCEPTED only counts +4 when the attempt has a valid delivery', () => {
  const run = runFact('R1', 'T1', 'first', iso(2), { delivered: false, ok: false, deliveryFailure: 'missing_receipt' });
  const verdict: FeedbackFact = {
    runId: 'R1', eventId: 'EV-v', kind: 'verdict', attempt: 1, outcome: 'accepted',
    by: 'lead', state: 'confirmed', adjudicatedAt: iso(1),
  };
  const built = factsFor([run], [verdict], 'current');
  const vector = computeRoutingPolicyV1(built.facts, 'live', 'current').candidates[0]!.samples['T1'];
  assert.deepEqual(vector, [-5, 0, 0, -5, -5]);
  // A negative verdict still counts without delivery.
  const negative: FeedbackFact = { ...verdict, outcome: 'changesRequested' };
  const builtNegative = factsFor([run], [negative], 'current');
  assert.deepEqual(
    computeRoutingPolicyV1(builtNegative.facts, 'live', 'current').candidates[0]!.samples['T1'],
    [-5, -4, 0, -9, -8],
  );
});

test('M6: unknown outcomes and invalid dates surface named diagnostics instead of silent zeros', () => {
  const feedback = mapFeedbackFact({
    runId: 'R1', eventId: 'EV-bogus', kind: 'verdict', outcome: 'approved', by: 'lead', state: 'confirmed',
  }, runFact('R1', 'T1', 'first', iso(2), { delivered: true, ok: true }));
  assert.match(feedback.diagnostics.join('\n'), /unknown_outcome:verdict\/approved/);
  assert.equal(feedback.events[0]!.outcome, 'unknown');

  const badDate = mapFeedbackFact({
    runId: 'R1', eventId: 'EV-date', kind: 'verdict', outcome: 'accepted', by: 'lead', state: 'confirmed',
    recordedAt: '2026-13-45T99:00:00Z', createdAt: 'also-bogus',
  }, runFact('R1', 'T1', 'first', iso(2), { delivered: true, ok: true }));
  assert.match(badDate.diagnostics.join('\n'), /invalid_recorded_at:EV-date/);
  assert.equal(badDate.events[0]!.recordedAt, undefined);

  // A run row whose time cannot be placed is named and dropped, not scored at 0.
  const undated = mapRunFact({ ...runFact('R9', 'T9', 'first', iso(2), { delivered: true, ok: true }), at: 'not-a-time' });
  assert.match(undated.diagnostics.join('\n'), /invalid_run_time:R9/);
});

// ---------------------------------------------------------------------------
// M5 — CLI error shapes
// ---------------------------------------------------------------------------

test('M5: invalid policy values and missing inputs exit 2 with a hint and no stack', (t) => {
  const p = project(t);
  p.seed([attempt('e', 'T-E', 'first', 2)]);
  const badPolicy = p.cli(p.runArgs('TASK-E1', ['--dry-run', '--policy=bogus', '--json']));
  assert.equal(badPolicy.status, 2);
  assert.doesNotMatch(badPolicy.stderr, /^\s+at\s/m);
  assert.match(badPolicy.stdout + badPolicy.stderr, /--policy/);

  const noTask = p.cli(['model', 'explain', '--json']);
  assert.equal(noTask.status, 2);
  assert.doesNotMatch(noTask.stderr, /^\s+at\s/m);

  const unknownSub = p.cli(['model', 'bogus']);
  assert.equal(unknownSub.status, 2);

  const missingFile = p.cli(['model-feedback', '--run=e', '--preview', '--dir=' + p.dir]);
  assert.equal(missingFile.status, 2);
  assert.match(missingFile.stderr + missingFile.stdout, /--file/);

  const unknownRun = p.cli(['model-feedback', '--run=run-zzz', '--file=' + join(p.dir, 'nope.json'), '--dir=' + p.dir, '--json']);
  assert.equal(unknownRun.status, 2);
  assert.match(unknownRun.stdout + unknownRun.stderr, /not found in the dispatch ledger/);
});
