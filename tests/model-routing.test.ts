import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { rankModelCandidates } from '../src/core/model-routing.ts';
import type { ModelRoutingScore } from '../src/core/model-routing.ts';
import type { AgentRunEntry } from '../src/core/agent-runs.ts';
import type { ExecutorEntry, ModelEntry, ModelProfile } from '../src/core/models.ts';

const CLI = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const TASK_EXAMPLE = JSON.parse(readFileSync(new URL('./fixtures/brief/valid.json', import.meta.url), 'utf8'));
// PF-ROUTING-02A-FIX3: since FIX2 every legacy package obeys the A3 delivery verdict, so a
// successful fake attempt must behave like a real executor and write the agreed {receipt}
// file (non-empty legacy front-matter block). A failing attempt never writes it.
const FAKE_EXECUTOR = [
  "const fs = require('node:fs');",
  "const path = require('node:path');",
  'const model = process.argv[1];',
  "fs.appendFileSync('calls', model + '\\n');",
  "const entry = JSON.parse(fs.readFileSync('responses.json', 'utf8'))[model];",
  "if (entry) { process.stderr.write(entry.message); process.exitCode = entry.exitCode; }",
  "const receipt = process.argv[2];",
  "if (receipt && !process.exitCode) { fs.mkdirSync(path.dirname(receipt), { recursive: true }); fs.writeFileSync(receipt, '---\\ntitle: fake delivery receipt by ' + model + '\\ndoc_type: delivery_receipt\\nstatus: DONE\\n---\\n\\nFake executor success.\\n'); }",
].join(' ');

function project(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), 'flow-adaptive-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const evidence = join(dir, 'docs', 'engineering', 'evidence');
  const ledger = join(evidence, 'agent-runs.jsonl');
  const feedback = join(evidence, 'model-feedback');
  const config = {
    schemaVersion: 1,
    // REWORK-01 C4: review-role assertions use a read-only fake executor; writable review gate is covered in run/dual-seat tests.
    executors: { fake: { readOnly: true, command: [process.execPath, '-e', FAKE_EXECUTOR, '{model}', '{receipt}'] } } as Record<string, ExecutorEntry>,
    models: {
      first: { executor: 'fake', model: 'fake-a', effort: 'low' },
      second: { executor: 'fake', model: 'fake-b' },
    } as Record<string, ModelEntry>,
    profiles: {
      builder: { prefer: ['first', 'second'], adaptive: true } as ModelProfile,
      ops: { prefer: ['first', 'second'], adaptive: true },
      purpose: { prefer: ['first', 'second'], adaptive: true },
      reviewer: { prefer: ['second'] },
    },
    retry: { maxAttempts: 2 },
  };
  const models = join(dir, 'explicit-models.json');
  const saveConfig = () => writeFileSync(models, JSON.stringify(config));
  const responses = (value: unknown) => writeFileSync(join(dir, 'responses.json'), JSON.stringify(value));
  const calls = () => {
    const path = join(dir, 'calls');
    return existsSync(path) ? readFileSync(path, 'utf8').trim().split('\n') : [];
  };
  const runArgs = (id: string, args: string[], role = 'builder') => {
    const task = join(dir, id + '.task.json');
    writeFileSync(task, JSON.stringify({
      ...TASK_EXAMPLE,
      id,
      role,
      access: { ...TASK_EXAMPLE.access, read_only: role === 'reviewer' },
    }));
    return ['run', '--task=' + task, '--models=' + models, '--dir=' + dir, ...args];
  };
  const feedbackArgs = (runId: string, outcome: string, reason = 'Reviewed the receipt') =>
    ['model-feedback', '--run=' + runId, '--outcome=' + outcome, '--reason=' + reason, '--dir=' + dir, '--json'];
  const cli = (args: string[]) => spawnSync(process.execPath, [CLI, ...args], { cwd: dir, encoding: 'utf8' });
  const seed = (rows: unknown[]) => {
    mkdirSync(dirname(ledger), { recursive: true });
    writeFileSync(ledger, rows.map((row) => JSON.stringify(row)).join('\n') + '\n');
  };
  saveConfig();
  responses({});
  return { dir, ledger, feedback, config, saveConfig, responses, calls, runArgs, feedbackArgs, cli, seed };
}

function output(result: ReturnType<ReturnType<typeof project>['cli']>, status = 0) {
  assert.equal(result.status, status, result.stderr + result.stdout);
  return JSON.parse(result.stdout);
}

const DAY = 86_400_000;

function attempt(runId: string, taskId: string, age: number, extra: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    at: new Date(Date.now() - age * DAY).toISOString(),
    runId,
    taskId,
    role: 'builder',
    profile: 'builder',
    model: 'first',
    modelName: 'fake-a',
    effort: 'low',
    executor: 'fake',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 3,
    receiptPath: 'docs/engineering/tasks/receipt.md',
    ...extra,
  };
}

test('adaptive CLI reorders real local attempts after review, and dry-runs stay read-only', (t) => {
  const p = project(t);
  p.config.retry.maxAttempts = 1;
  p.saveConfig();
  const cold = output(p.cli(p.runArgs('COLD', ['--dry-run', '--json'])));
  assert.deepEqual(cold.selection.candidates.map((candidate: { model: string }) => candidate.model), ['first', 'second']);
  assert.equal(cold.attempts.length, 1);
  assert.deepEqual(p.calls(), []);
  assert.equal(existsSync(p.ledger), false);
  assert.equal(existsSync(p.feedback), false);

  const first = output(p.cli(p.runArgs('FIRST-TASK', ['--json'])));
  assert.equal(first.model, 'first');
  const afterSuccess = output(p.cli(p.runArgs('FOLLOWING', ['--dry-run', '--json'])));
  assert.equal(afterSuccess.selection.candidates[0].executionScore, 1);
  assert.equal(afterSuccess.selection.candidates[0].reviewScore, 0);
  const feedback = output(p.cli(p.feedbackArgs(first.runId, 'changes-requested', 'Test evidence was incomplete')));
  assert.equal(feedback.record.run.runId, first.runId);
  assert.equal(feedback.record.run.modelName, 'fake-a');
  const priorLedger = readFileSync(p.ledger, 'utf8');
  const rerouted = output(p.cli(p.runArgs('FOLLOWING', ['--dry-run', '--json'])));
  const lowered = rerouted.selection.candidates[1];
  assert.equal(rerouted.attempts[0].model, 'second');
  assert.deepEqual(
    [lowered.model, lowered.baseline, lowered.executionScore, lowered.reviewScore, lowered.score, lowered.samples.length],
    ['first', 0, 1, -4, -3, 1],
  );
  const retry = output(p.cli(p.runArgs('FIRST-TASK', ['--dry-run', '--json'])));
  assert.equal(retry.attempts[0].model, 'first');
  assert.equal(retry.selection.candidates[0].samples.length, 0);
  const human = p.cli(p.runArgs('FOLLOWING', ['--dry-run']));
  assert.equal(human.status, 0, human.stderr);
  assert.match(human.stdout, /first.*baseline=0.*execution=1.*review=-4.*samples=1/);
  assert.deepEqual(p.calls(), ['fake-a']);
  assert.equal(readFileSync(p.ledger, 'utf8'), priorLedger);

  const second = output(p.cli(p.runArgs('SECOND-TASK', ['--json'])));
  assert.equal(second.model, 'second');
  output(p.cli(p.feedbackArgs(second.runId, 'accepted')));
  const up = output(p.cli(p.runArgs('AFTER-SECOND', ['--dry-run', '--json'])));
  assert.equal(up.selection.candidates[0].score, 3);
  assert.equal(up.selection.candidates[0].reviewScore, 4);
  const publicRun = output(p.cli(['runs', '--dir=' + p.dir, '--json'])).records[0];
  assert.equal(publicRun.runId, second.runId);
  assert.equal(Object.hasOwn(publicRun, 'agent'), false);
  assert.equal(Object.hasOwn(publicRun, 'modelName'), false);
  assert.equal(Object.hasOwn(publicRun, 'effort'), false);
});

test('adaptive CLI keeps purpose, role, project, executor, name and effort histories separate', (t) => {
  const p = project(t);
  const now = attempt('c55a9988', 'OTHER-TASK', 1, { exitCode: 1, failure: 'other' });
  p.seed([
    { ...now, runId: 'wrong-role', role: 'ops' },
    { ...now, runId: 'wrong-profile', profile: 'purpose' },
    { ...now, runId: 'wrong-executor', executor: 'former' },
    { ...now, runId: 'wrong-name', modelName: 'former' },
    { ...now, runId: 'wrong-effort', effort: 'high' },
    { ...now, runId: 'legacy', modelName: undefined, effort: undefined },
    { ...now, runId: 'invalid-identity', modelName: 123 },
    'not a ledger row',
    now,
  ]);
  const run = p.cli(p.runArgs('SCOPE', ['--dry-run', '--json']));
  const suitable = output(run).selection.candidates[0];
  assert.match(run.stderr, /skipped 2 .*agent run log/i);
  assert.equal(suitable.executionScore, -1);
  assert.equal(suitable.samples.length, 1);
  assert.equal(suitable.samples[0].runId, now.runId);
  assert.equal(output(p.cli(p.runArgs('PURPOSE', ['--profile=purpose', '--dry-run', '--json']))).selection.candidates[0].samples[0].runId, 'wrong-profile');
  assert.equal(output(p.cli(p.runArgs('OPS', ['--profile=builder', '--dry-run', '--json'], 'ops'))).selection.candidates[0].samples[0].runId, 'wrong-role');
  const other = mkdtempSync(join(tmpdir(), 'flow-adaptive-other-'));
  t.after(() => rmSync(other, { recursive: true, force: true }));
  const differentDir = p.runArgs('SCOPE', ['--dry-run', '--json']).map((arg) => arg === '--dir=' + p.dir ? '--dir=' + other : arg);
  assert.equal(output(p.cli(differentDir)).selection.candidates[0].samples.length, 0);
});

test('adaptive CLI counts five newest distinct prior tasks within 30 days and ignores auth or quota', (t) => {
  const p = project(t);
  p.seed([
    attempt('recent-failure', 'DEDUP', 1, { exitCode: 1, failure: 'other' }),
    attempt('old-retry', 'DEDUP', 3),
    attempt('p2', 'SECOND', 2),
    attempt('p3', 'THIRD', 3),
    attempt('p4', 'FOURTH', 4),
    attempt('p5', 'FIFTH', 5),
    attempt('p6', 'SIXTH', 6),
    attempt('too-old', 'OLD', 31),
    attempt('future', 'FUTURE', -1),
    attempt('same-task', 'CURRENT', 0.5),
    attempt('quota', 'SECOND', 0.1, { exitCode: 1, failure: 'quota' }),
    attempt('auth', 'THIRD', 0.2, { exitCode: 1, failure: 'auth' }),
  ]);
  const payload = output(p.cli(p.runArgs('CURRENT', ['--dry-run', '--json'])));
  const score = payload.selection.candidates[0];
  assert.equal(score.executionScore, 3);
  assert.deepEqual(score.samples.map((sample: { runId: string }) => sample.runId), ['recent-failure', 'p2', 'p3', 'p4', 'p5']);
  p.seed([attempt('too-old', 'OLD', 31), attempt('future', 'FUTURE', -1)]);
  const stale = output(p.cli(p.runArgs('CURRENT', ['--dry-run', '--json'])));
  assert.equal(stale.selection.candidates[0].samples.length, 0);
});

test('adaptive role boundary refuses review overrides and static profiles keep result shape', (t) => {
  const p = project(t);
  const blocked = output(p.cli(p.runArgs('REVIEW', ['--profile=builder', '--json'], 'reviewer')), 2);
  assert.match(blocked.error.message, /adaptive.*reviewer/i);
  assert.deepEqual(p.calls(), []);
  const staticReview = output(p.cli(p.runArgs('REVIEW', ['--dry-run', '--json'], 'reviewer')));
  assert.equal(Object.hasOwn(staticReview, 'selection'), false);
  assert.equal(staticReview.attempts[0].model, 'second');

  p.config.profiles.builder.adaptive = false;
  p.saveConfig();
  const staticBuilder = output(p.cli(p.runArgs('STATIC', ['--dry-run', '--json'])));
  assert.equal(Object.hasOwn(staticBuilder, 'selection'), false);
  assert.equal(staticBuilder.attempts[0].model, 'first');
});

test('model feedback refuses unknown, invalid, ambiguous and unsuccessful attempts and preserves the winning review', (t) => {
  const p = project(t);
  for (const args of [
    p.feedbackArgs('../bad', 'accepted'),
    p.feedbackArgs('unknown', 'accepted'),
    p.feedbackArgs('unknown', 'okay'),
    p.feedbackArgs('unknown', 'accepted', '   '),
  ]) {
    const error = output(p.cli(args), 2);
    assert.equal(error.ok, false);
  }
  assert.equal(existsSync(p.feedback), false);
  p.seed([
    attempt('no-result', 'FAIL', 1, { exitCode: 1, failure: 'auth' }),
    attempt('duplicate-success', 'AMBIGUOUS', 1),
    attempt('duplicate-success', 'AMBIGUOUS', 1),
  ]);
  assert.match(output(p.cli(p.feedbackArgs('no-result', 'accepted')), 2).error.message, /successful/);
  assert.match(output(p.cli(p.feedbackArgs('duplicate-success', 'accepted')), 2).error.message, /ambiguous/i);
  assert.equal(existsSync(p.feedback), false);

  const realRun = output(p.cli(p.runArgs('REVIEW-ME', ['--json'])));
  const firstReview = output(p.cli(p.feedbackArgs(realRun.runId, 'accepted')));
  const path = join(p.feedback, realRun.runId + '.json');
  const stored = readFileSync(path, 'utf8');
  const repeated = output(p.cli(p.feedbackArgs(realRun.runId, 'accepted')));
  assert.equal(repeated.created, false);
  assert.deepEqual(repeated.record, firstReview.record);
  assert.match(output(p.cli(p.feedbackArgs(realRun.runId, 'changes-requested')), 2).error.message, /already|existing/i);
  assert.equal(readFileSync(path, 'utf8'), stored);
  writeFileSync(path, '{}\n');
  const dryRun = p.cli(p.runArgs('CORRUPT-FEEDBACK', ['--dry-run', '--json']));
  assert.equal(output(dryRun).selection.candidates[0].reviewScore, 0);
  assert.match(dryRun.stderr, /invalid model feedback/i);
});

test('concurrent contradictory model feedback publishes exactly one complete record', async (t) => {
  const p = project(t);
  const run = output(p.cli(p.runArgs('RACE', ['--json'])));
  const results = await Promise.all(['accepted', 'changes-requested'].map((outcome) =>
    new Promise<{ outcome: string; status: number | null; stdout: string }>((resolve, reject) => {
      const child = spawn(process.execPath, [CLI, ...p.feedbackArgs(run.runId, outcome)], { cwd: p.dir });
      let stdout = '';
      child.stdout.on('data', (chunk) => { stdout += String(chunk); });
      child.on('error', reject);
      child.on('close', (status) => resolve({ outcome, status, stdout }));
    }),
  ));
  assert.deepEqual(results.map(({ status }) => status).sort(), [0, 2]);
  const winner = results.find(({ status }) => status === 0);
  assert.ok(winner);
  const files = readdirSync(p.feedback);
  assert.deepEqual(files, [run.runId + '.json']);
  const stored = JSON.parse(readFileSync(join(p.feedback, files[0]!), 'utf8'));
  assert.equal(stored.outcome, winner.outcome);
  assert.deepEqual(stored, JSON.parse(winner.stdout).record);
});

test('adaptive execution preserves quota fallback and auth stop; a broken ledger fails before spawn', (t) => {
  const p = project(t);
  p.responses({ 'fake-a': { message: '429 too many requests', exitCode: 1 } });
  const fallback = output(p.cli(p.runArgs('QUOTA-TASK', ['--json'])));
  assert.deepEqual(fallback.attempts.map((item: { failure: string }) => item.failure), ['quota', 'none']);
  const previewAfterQuota = output(p.cli(p.runArgs('NEXT', ['--dry-run', '--json'])));
  assert.equal(previewAfterQuota.selection.candidates[0].samples.length, 0);
  p.responses({ 'fake-a': { message: '401 unauthorized', exitCode: 1 } });
  const auth = output(p.cli(p.runArgs('AUTH-TASK', ['--json'])), 1);
  assert.equal(auth.authBlocked, true);
  assert.equal(auth.attempts.length, 1);
  const before = p.calls();
  rmSync(p.ledger);
  mkdirSync(p.ledger);
  const failed = output(p.cli(p.runArgs('BAD-LEDGER', ['--json'])), 2);
  assert.match(failed.error.message, /cannot read.*ledger/i);
  assert.deepEqual(p.calls(), before);
});

test('weighted CLI keeps preview pure, deduplicates aliases and dispatches the drawn identity', (t) => {
  const p = project(t);
  const { config } = p;
  config.profiles.builder.strategy = 'weighted';
  config.profiles.builder.prefer = ['first', 'duplicate', 'second'];
  config.models.duplicate = { ...config.models.first!, executor: 'alternate' };
  config.executors.fake!.agent = 'fake-cli';
  config.executors.alternate = { ...config.executors.fake! };
  p.saveConfig();

  const previewArgs = p.runArgs('DRAW-SAME', ['--dry-run', '--json']);
  const preview = output(p.cli(previewArgs));
  assert.deepEqual(output(p.cli(previewArgs)).selection, preview.selection);
  assert.equal(preview.selection.strategy, 'weighted');
  assert.equal(preview.selection.primary, preview.attempts[0].model);
  assert.equal(preview.selection.candidates.length, 2);
  const candidates = preview.selection.candidates as ModelRoutingScore[];
  assert.ok(candidates.every((candidate) => candidate.chance! > 0));
  const first = candidates.find((candidate) => candidate.model === 'first')!;
  const second = candidates.find((candidate) => candidate.model === 'second')!;
  assert.deepEqual([first.agent, first.modelName, first.reasoning], ['fake-cli', 'fake-a', 'low']);
  assert.equal(second.reasoning, null);
  assert.equal(second.baseline, -2);
  const human = p.cli(p.runArgs('DRAW-SAME', ['--dry-run']));
  assert.equal(human.status, 0);
  assert.match(human.stdout, /agent=fake-cli, model=fake-a, reasoning=low.*chance=[\d.]+%/);
  assert.match(human.stdout, /reasoning=executor\/provider default/);
  assert.deepEqual(p.calls(), []);
  assert.equal(existsSync(p.ledger), false);

  const actual = output(p.cli(p.runArgs('DRAW-SAME', ['--json'])));
  assert.equal(actual.model, preview.selection.primary);
  assert.deepEqual(p.calls(), [candidates[0]!.modelName]);
  const stored = JSON.parse(readFileSync(p.ledger, 'utf8'));
  assert.equal(stored.agent, 'fake-cli');
  const reviewed = output(p.cli(p.feedbackArgs(actual.runId, 'accepted')));
  assert.equal(reviewed.record.run.agent, 'fake-cli');
  assert.equal(reviewed.record.run.modelName, candidates[0]!.modelName);
});

test('weighted history shares exact identities across aliases and adapters and preserves old feedback', (t) => {
  const p = project(t);
  const { config } = p;
  config.profiles.builder.strategy = 'weighted';
  config.profiles.builder.prefer = ['renamed', 'same-model-other-agent', 'same-model-high'];
  config.executors.renamed = { ...config.executors.fake!, agent: 'fake' };
  config.models.renamed = { ...config.models.first!, executor: 'renamed' };
  config.executors.other = { ...config.executors.fake!, agent: 'other-cli' };
  config.models['same-model-other-agent'] = { ...config.models.renamed, executor: 'other' };
  config.models['same-model-high'] = { ...config.models.renamed, effort: 'high' };
  p.saveConfig();

  const old = attempt('old-review', 'REVIEWED', 2);
  const modern = attempt('other-adapter', 'RENAMED', 1, { agent: 'fake', executor: 'former', model: 'old-alias' });
  p.seed([
    old,
    modern,
    attempt('different-cli', 'WRONG-AGENT', 1, { agent: 'other-cli' }),
    attempt('different-effort', 'HIGH-EFFORT', 1, { effort: 'high' }),
    attempt('unknown-model', 'MISSING', 1, { agent: undefined, modelName: undefined, effort: undefined }),
    attempt('invalid-agent', 'INVALID', 1, { agent: '' }),
  ]);
  const { runId, attempt: attemptNumber, at, taskId, role, profile, model, modelName, effort, executor, receiptPath } = old;
  mkdirSync(p.feedback);
  writeFileSync(join(p.feedback, runId + '.json'), JSON.stringify({
    schemaVersion: 1,
    createdAt: at,
    run: { runId, attempt: attemptNumber, at, taskId, role, profile, model, modelName, effort, executor, receiptPath },
    outcome: 'accepted',
    reason: 'Older reviewer decision',
  }));
  const legacyReplay = output(p.cli(p.feedbackArgs(runId, 'accepted', 'Older reviewer decision')));
  assert.equal(legacyReplay.created, false);

  const preview = p.cli(p.runArgs('NEW-TASK', ['--dry-run', '--json']));
  assert.match(preview.stderr, /skipped 1 invalid rows/);
  const items = output(preview).selection.candidates as ModelRoutingScore[];
  const byAlias = new Map(items.map((item) => [item.model, item]));
  const renamed = byAlias.get('renamed')!;
  assert.equal(renamed.executionScore, 2);
  assert.equal(renamed.reviewScore, 4);
  assert.deepEqual(renamed.samples.map((s) => s.runId), ['other-adapter', 'old-review']);
  assert.deepEqual(byAlias.get('same-model-other-agent')!.samples.map((s) => s.runId), ['different-cli']);
  assert.deepEqual(byAlias.get('same-model-high')!.samples.map((s) => s.runId), ['different-effort']);
});

test('stable weighted draws converge to the published shares and move after feedback', () => {
  const config = {
    executors: { fake: { command: ['unused'] } },
    models: {
      first: { executor: 'fake', model: 'fake-a', effort: 'low' },
      second: { executor: 'fake', model: 'fake-b' },
      third: { executor: 'fake', model: 'fake-c' },
    },
  };
  const aliases = ['first', 'second', 'third'];
  const prior = [{ ...attempt('prior', 'DONE', 1), schemaVersion: 1, failure: 'none' } as AgentRunEntry];
  const now = Date.now();
  const draws = 5_000;
  function sample(review: -4 | 4) {
    const hits = new Map<string, number>();
    const select = (taskId: string) => rankModelCandidates(
      aliases, config, { role: 'builder', profile: 'builder', taskId }, prior, () => review, now, 'weighted',
    );
    for (let id = 0; id < draws; id += 1) {
      const primary = select('FREQUENCY-' + id)[0]!.model;
      hits.set(primary, (hits.get(primary) ?? 0) + 1);
    }
    const expected = select('EXAMPLE-PREVIEW');
    assert.deepEqual(expected, select('EXAMPLE-PREVIEW'));
    assert.ok(Math.abs(expected.reduce((sum, candidate) => sum + candidate.chance!, 0) - 1) < 1e-12);
    for (const candidate of expected) {
      assert.ok(candidate.chance! >= 0.15 / aliases.length);
      assert.ok(Math.abs(hits.get(candidate.model)! / draws - candidate.chance!) < 0.03);
    }
    return { actual: hits.get('first')!, expected: expected.find((candidate) => candidate.model === 'first')!.chance! };
  }
  const lower = sample(-4);
  const higher = sample(4);
  assert.ok(higher.expected > lower.expected);
  assert.ok(higher.actual > lower.actual);
});

test('weighted dispatch keeps quota-only fallback and keeps review on fixed profiles', (t) => {
  const p = project(t);
  p.config.profiles.builder.strategy = 'weighted';
  p.saveConfig();
  const preview = output(p.cli(p.runArgs('QUOTA-WEIGHTED', ['--dry-run', '--json'])));
  const primary = preview.selection.candidates[0];
  p.responses({ [primary.modelName]: { message: '429 too many requests', exitCode: 1 } });
  const quota = output(p.cli(p.runArgs('QUOTA-WEIGHTED', ['--json'])));
  assert.deepEqual(quota.attempts.map((item: { failure: string }) => item.failure), ['quota', 'none']);
  assert.equal(quota.attempts[1].model, preview.selection.candidates[1].model);

  for (const [task, message, failure] of [
    ['AUTH-WEIGHTED', '401 unauthorized', 'auth'],
    ['FAIL-WEIGHTED', 'other failure', 'other'],
  ] as const) {
    const next = output(p.cli(p.runArgs(task, ['--dry-run', '--json'])));
    p.responses({ [next.selection.candidates[0].modelName]: { message, exitCode: 1 } });
    const result = output(p.cli(p.runArgs(task, ['--json'])), 1);
    assert.deepEqual(result.attempts.map((item: { failure: string }) => item.failure), [failure]);
  }
  const blocked = p.cli(p.runArgs('REVIEW-WEIGHTED', ['--profile=builder', '--dry-run', '--json'], 'reviewer'));
  assert.equal(blocked.status, 2);
  const fixed = output(p.cli(p.runArgs('REVIEW-WEIGHTED', ['--dry-run', '--json'], 'reviewer')));
  assert.equal(fixed.selection, undefined);
  assert.equal(fixed.attempts[0].model, 'second');
  assert.deepEqual(fixed.attempts[0].identity, { agent: 'fake', modelName: 'fake-b', reasoning: null });
  const humanReview = p.cli(p.runArgs('REVIEW-WEIGHTED', ['--dry-run'], 'reviewer'));
  assert.match(humanReview.stdout, /agent=fake, model=fake-b, reasoning=executor\/provider default/);
});
