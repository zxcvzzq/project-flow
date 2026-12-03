/**
 * PF-OBS-01B1-M: model-card projection tests.
 * The frozen fixture (tests/fixtures/scorecard/, PF-OBS-02S-FIX) is the gold
 * standard: buildModelCards / buildModelCardsFromEvents must reproduce
 * expected.projects[0].modelCards exactly (values, key sets and key order).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ScorecardModelError,
  UNKNOWN_CLASS_REASONS,
  buildModelCards,
  buildModelCardsFromEvents,
  computeSnapshotId,
  declaredIdentityFromEstimate,
  dedupeAdjudications,
  normalizeRunRecord,
  parseScorecardEvents,
  runIdentityKey,
  runsFromLedgerText,
} from '../src/core/scorecard-model.ts';
import type { ModelCard, ModelCardsProjection } from '../src/core/scorecard-model.ts';
import type { TaskPackageEstimate } from '../src/core/task-package.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE_DIR = join(ROOT, 'tests', 'fixtures', 'scorecard');
const EVENTS_TEXT = readFileSync(join(FIXTURE_DIR, 'events.json'), 'utf8');
const EVENTS = JSON.parse(EVENTS_TEXT) as Record<string, unknown>;
const EXPECTED = JSON.parse(readFileSync(join(FIXTURE_DIR, 'expected.json'), 'utf8')) as {
  snapshotId: string;
  diagnostics: Array<Record<string, unknown>>;
  evidence: Array<Record<string, unknown>>;
  projects: Array<{ modelCards: Array<Record<string, unknown>> }>;
};

const GOLD_CARDS = EXPECTED.projects[0].modelCards as unknown as ModelCard[];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function fromEvents(events: unknown, rawText?: string): ModelCardsProjection {
  return buildModelCardsFromEvents(events, rawText === undefined ? undefined : { rawText });
}

function card(proj: ModelCardsProjection, cardId: string): ModelCard {
  const found = proj.modelCards.find((c) => c.cardId === cardId);
  assert.ok(found, `card ${cardId} missing`);
  return found;
}

function metric(cardId: string, metricId: string, proj?: ModelCardsProjection) {
  const target = proj ?? fromEvents(EVENTS);
  const m = card(target, cardId).metrics.find((x) => x.metricId === metricId);
  assert.ok(m, `metric ${metricId} missing on ${cardId}`);
  return m;
}

// ---------- M1: full field parity with the frozen expected contract ----------

test('M1: modelCards deep-equal expected.projects[0].modelCards (values and key order)', () => {
  const proj = fromEvents(EVENTS, EVENTS_TEXT);
  assert.deepEqual(proj.modelCards, GOLD_CARDS);
  assert.equal(
    JSON.stringify(proj.modelCards),
    JSON.stringify(GOLD_CARDS),
    'modelCards must be byte-identical (fixed key order) to the frozen contract',
  );
  assert.deepEqual(proj.diagnostics, EXPECTED.diagnostics);
  assert.equal(proj.snapshotId, EXPECTED.snapshotId);
  assert.equal(proj.snapshotId, computeSnapshotId(EVENTS_TEXT));
});

test('M1: four roles are projected as separate cards with the full card field set', () => {
  const proj = fromEvents(EVENTS);
  assert.equal(proj.modelCards.length, 7);
  const roles = new Set(proj.modelCards.map((c) => c.identity.role));
  assert.deepEqual([...roles].sort(), ['auditor', 'builder', 'planner', 'reviewer']);
  for (const c of proj.modelCards) {
    assert.deepEqual(Object.keys(c), [
      'cardId',
      'identity',
      'observedServedModels',
      'nObservedTasks',
      'nObservedAttempts',
      'window',
      'sampleInsufficient',
      'rankingEligible',
      'metrics',
      'cost',
      'coverage',
    ]);
  }
});

test('M1: MC-B1 delivery_rate 9/10 is traceable per sample to its denominator', () => {
  const m = metric('MC-B1', 'delivery_rate');
  assert.equal(m.value, 0.9);
  assert.equal(m.numerator, 9);
  assert.equal(m.denominator, 10);
  // Denominator = numerator samples + T-B04 (terminal with an explicit
  // deliveryFailure label: exit 0 but no valid receipt -> denominator, not numerator).
  assert.deepEqual(m.sampleRefs, [
    'T-B01', 'T-B02', 'T-B03', 'T-B05', 'T-B06', 'T-B07', 'T-B08', 'T-B12', 'T-B14',
  ]);
  // Not in the denominator: T-B10 (reassigned to MC-B2 by quota), T-B09 (running)
  // and T-B11 (terminal attempts without delivered/deliveryFailure/verdict).
  assert.deepEqual(m.excludedByReason, [
    { reason: 'reassigned_quota', count: 1, sampleRefs: ['T-B10'] },
  ]);
  assert.deepEqual(m.unknownSampleRefs, ['T-B09', 'T-B11']);
  assert.equal(m.nUnknown, 2);
  assert.equal(m.nEligible, 10);
  assert.equal(m.nKnown, 10);
});

// ---------- M2: card keys, cross-tree dedup, aliases, dual entry ----------

test('M2: cards key on role|agent|requestedModel|effort; identity set matches expected', () => {
  const proj = fromEvents(EVENTS);
  assert.deepEqual(
    proj.modelCards.map((c) => [c.cardId, `${c.identity.role}|${c.identity.agent}|${c.identity.requestedModel}|${c.identity.effort}`]),
    [
      ['MC-A1', 'auditor|claude|synth-a|high'],
      ['MC-B3', 'builder|claude|auto|high'],
      ['MC-B1', 'builder|claude|synth-a|high'],
      ['MC-B2', 'builder|claude|synth-a|medium'],
      ['MC-B4', 'builder|codex|synth-c|high'],
      ['MC-P1', 'planner|claude|synth-d|high'],
      ['MC-R1', 'reviewer|codex|synth-e|high'],
    ],
  );
});

test('M2: cross-tree same attempt dedupes (ADJ-B07-1 first-seen wt-w1; DUP excluded)', () => {
  const dup = (EVENTS.adjudications as Array<Record<string, unknown>>).filter(
    (a) => a.sourceBlob === 'blob-77aa',
  );
  assert.equal(dup.length, 2);
  const { kept, excluded } = dedupeAdjudications(dup as never);
  assert.equal(kept.length, 1);
  assert.equal((kept[0] as { adjudicationId: string }).adjudicationId, 'ADJ-B07-1');
  assert.equal((kept[0] as unknown as { worktreeId: string }).worktreeId, 'wt-w1');
  assert.equal(excluded.length, 1);
  assert.equal((excluded[0] as { adjudicationId: string }).adjudicationId, 'ADJ-B07-1DUP');
  assert.equal((excluded[0] as unknown as { worktreeId: string }).worktreeId, 'wt-w2');
  // Input order must not matter: the earliest `at` survives.
  const swapped = dedupeAdjudications([...dup].reverse() as never);
  assert.equal((swapped.kept[0] as { adjudicationId: string }).adjudicationId, 'ADJ-B07-1');
  // The card discloses the exclusion and does not gain a sample from the DUP row.
  const m = metric('MC-B1', 'first_pass_rate');
  assert.deepEqual(
    m.excludedByReason.find((e) => e.reason === 'cross_tree_duplicate'),
    { reason: 'cross_tree_duplicate', count: 1, sampleRefs: ['ADJ-B07-1DUP'] },
  );
  assert.equal(m.denominator, 7);
});

test('M2: identity-equal alias changes never add samples or split cards', () => {
  const shuffled = clone(EVENTS);
  for (const r of shuffled.agentRuns as Array<Record<string, unknown>>) {
    r.model = 'alias-renamed';
    r.profile = 'profile-renamed';
  }
  assert.deepEqual(fromEvents(shuffled).modelCards, GOLD_CARDS);
  // The 15 MC-B1 attempts carry one alias each but stay a single card.
  const b1 = card(fromEvents(EVENTS), 'MC-B1');
  assert.equal(b1.nObservedAttempts, 15);
  assert.equal(b1.nObservedTasks, 13);
});

test('M2: dual entry — buildModelCards(facts, config) equals buildModelCardsFromEvents', () => {
  const { facts, config } = parseScorecardEvents(EVENTS);
  const direct = buildModelCards(facts, config, { rawText: EVENTS_TEXT });
  const viaEvents = buildModelCardsFromEvents(EVENTS, { rawText: EVENTS_TEXT });
  assert.deepEqual(direct, viaEvents);
  assert.equal(JSON.stringify(direct), JSON.stringify(viaEvents));
  assert.deepEqual(direct.modelCards, GOLD_CARDS);
});

test('M2: ledger rows without a frozen identity are unattributed, never aliased', () => {
  const legacyLine = JSON.stringify({
    schemaVersion: 1,
    at: '2026-11-21T09:00:00Z',
    runId: 'r-legacy',
    taskId: 'T-LEGACY',
    role: 'builder',
    profile: 'cc-synth-a-h',
    model: 'alias-a',
    executor: 'claude',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 1000,
    receiptPath: 'docs/engineering/tasks/交付-X.md',
    delivered: true,
    ok: true,
  });
  const modernLine = JSON.stringify({
    schemaVersion: 1,
    at: '2026-11-21T10:00:00Z',
    runId: 'r-modern',
    taskId: 'T-MODERN',
    role: 'builder',
    profile: 'cc-synth-a-h',
    model: 'alias-a',
    modelName: 'synth-a',
    agent: 'claude',
    effort: 'high',
    executor: 'claude',
    attempt: 1,
    exitCode: 0,
    failure: 'none',
    signal: '',
    durationMs: 1000,
    receiptPath: 'docs/engineering/tasks/交付-X.md',
    delivered: true,
    ok: true,
  });
  const rows = runsFromLedgerText(`${legacyLine}\nnot-json\n${modernLine}\n`);
  assert.equal(rows.length, 2, 'the bad ledger line is skipped by the shared parser');
  assert.equal(runIdentityKey(rows[0]), null, 'legacy rows must not fall back to the alias');
  assert.equal(runIdentityKey(rows[1]), 'builder|claude|synth-a|high');

  // Only the legacy row is injected (the modern row would legitimately match
  // MC-B1): an unresolvable identity must not fall back to the alias.
  const events = clone(EVENTS);
  events.agentRuns = [...(events.agentRuns as unknown[]), rows[0]];
  const proj = fromEvents(events);
  assert.deepEqual(proj.modelCards, GOLD_CARDS, 'no card gains a sample from the legacy row');
  const diag = proj.diagnostics.find((d) => d.reason === 'unattributed_identity');
  assert.ok(diag, 'unresolvable identities must be disclosed');
  assert.deepEqual(diag.refs, ['r-legacy']);
});

// ---------- M3: metric coverage and unknown/exclusion disclosure ----------

test('M3: every card carries the full metric set; missed_findings only for auditor/reviewer', () => {
  const proj = fromEvents(EVENTS);
  const base = [
    'confirmed_findings_p0',
    'confirmed_findings_p1',
    'confirmed_findings_p2',
    'delivery_rate',
    'first_pass_rate',
    'quota_rate',
    'rework_rounds',
    'timeout_rate',
  ];
  for (const c of proj.modelCards) {
    const ids = c.metrics.map((m) => m.metricId);
    const want = c.identity.role === 'auditor' || c.identity.role === 'reviewer'
      ? [...base, 'missed_findings']
      : base;
    assert.deepEqual(ids, want, `metric set for ${c.cardId}`);
    for (const m of c.metrics) {
      assert.deepEqual(Object.keys(m), [
        'metricId', 'unit', 'value', 'state', 'reason', 'numerator', 'denominator',
        'nKnown', 'nEligible', 'nUnknown', 'excludedByReason', 'unknownSampleRefs',
        'evidenceIds', 'sampleRefs', 'rankingEligible',
      ]);
    }
  }
});

test('M3: invariant — unknownSampleRefs length == nUnknown and no unknown-class reason in excludedByReason', () => {
  const proj = fromEvents(EVENTS);
  for (const c of proj.modelCards) {
    const entries: Array<{ label: string; nUnknown: number; unknownSampleRefs: string[]; excludedByReason: Array<{ reason: string; count: number; sampleRefs: string[] }> }> = [
      ...c.metrics.map((m) => ({ label: m.metricId, nUnknown: m.nUnknown, unknownSampleRefs: m.unknownSampleRefs, excludedByReason: m.excludedByReason })),
      ...c.cost.map((e) => ({ label: `cost:${e.currency}`, nUnknown: e.nUnknown, unknownSampleRefs: e.unknownSampleRefs, excludedByReason: e.excludedByReason })),
    ];
    for (const m of entries) {
      assert.equal(m.unknownSampleRefs.length, m.nUnknown, `${c.cardId}/${m.label}`);
      for (const e of m.excludedByReason) {
        assert.equal(e.count, e.sampleRefs.length);
        assert.ok(!UNKNOWN_CLASS_REASONS.has(e.reason), `unknown-class reason ${e.reason} leaked into excludedByReason`);
      }
    }
  }
});

test('M3: timeout / quota / rework / findings exclusions per sample', () => {
  const timeout = metric('MC-B1', 'timeout_rate');
  assert.deepEqual(
    { value: timeout.value, numerator: timeout.numerator, denominator: timeout.denominator, sampleRefs: timeout.sampleRefs },
    { value: 0.0667, numerator: 1, denominator: 15, sampleRefs: ['r-b11a1'] },
  );
  const quota = metric('MC-B1', 'quota_rate');
  assert.deepEqual(
    { value: quota.value, numerator: quota.numerator, denominator: quota.denominator, sampleRefs: quota.sampleRefs },
    { value: 0.0667, numerator: 1, denominator: 15, sampleRefs: ['r-b10a1'] },
  );
  const rework = metric('MC-B1', 'rework_rounds');
  assert.equal(rework.value, 3);
  assert.deepEqual(rework.excludedByReason, [
    { reason: 'manual_resume', count: 1, sampleRefs: ['RW-B08-RES'] },
    { reason: 'quota_substitute', count: 1, sampleRefs: ['RW-B10-Q'] },
  ]);
  const p2 = metric('MC-B1', 'confirmed_findings_p2');
  assert.equal(p2.value, 1);
  assert.ok(p2.excludedByReason.some((e) => e.reason === 'duplicate_root_cause' && e.sampleRefs.includes('F-P2B')));
  assert.ok(p2.excludedByReason.some((e) => e.reason === 'retracted' && e.sampleRefs.includes('F-P2C')));
  assert.ok(p2.excludedByReason.some((e) => e.reason === 'dismissed_false_positive' && e.sampleRefs.includes('F-P2D')));
  // planner/reviewer role separation: F-PL1 counts only against MC-P1.
  assert.equal(metric('MC-P1', 'confirmed_findings_p1').value, 1);
  assert.equal(card(fromEvents(EVENTS), 'MC-B1').observedServedModels.length, 0);
});

// ---------- M4: window, ordering, partial pricing, small samples, evidence loss ----------

test('M4: fixed window [from, to) — at==from counts, at==to lands in out_of_window', () => {
  const proj = fromEvents(EVENTS);
  assert.deepEqual(proj.window, { from: '2026-11-04T00:00:00Z', to: '2026-12-04T00:00:00Z' });
  assert.equal(proj.asOf, '2026-12-04T00:00:00Z');
  const out = proj.diagnostics.find((d) => d.reason === 'out_of_window');
  assert.ok(out);
  assert.deepEqual(out.refs, ['r-b00', 'r-b16']);
  // T-B14 at == from is inside; T-B16 / T-B00 never enter any card sample list.
  assert.ok(metric('MC-B1', 'delivery_rate').sampleRefs.includes('T-B14'));
  for (const c of proj.modelCards) {
    for (const m of c.metrics) {
      assert.ok(!m.sampleRefs.some((s) => s === 'T-B16' || s === 'T-B00' || s === 'r-b16' || s === 'r-b00'));
    }
  }
});

test('M4: cards sort by the card key, not by cardId (auto before synth-a)', () => {
  const proj = fromEvents(EVENTS);
  const keys = proj.modelCards.map((c) => `${c.identity.role}|${c.identity.agent}|${c.identity.requestedModel}|${c.identity.effort}`);
  const sorted = [...keys].sort();
  assert.deepEqual(keys, sorted);
  const idx = (id: string) => proj.modelCards.findIndex((c) => c.cardId === id);
  assert.ok(idx('MC-B3') < idx('MC-B1'), 'auto must sort before synth-a');
});

test('M4: partial pricing keeps the priced value and lists the unpriced sample', () => {
  const b1 = card(fromEvents(EVENTS), 'MC-B1');
  const usd = b1.cost.find((c) => c.currency === 'USD');
  const cny = b1.cost.find((c) => c.currency === 'CNY');
  assert.ok(usd && cny);
  assert.equal(usd.state, 'partial');
  assert.equal(usd.value, 1.2);
  assert.equal(usd.nUnknown, 1);
  assert.deepEqual(usd.unknownSampleRefs, ['r-b14']);
  assert.deepEqual(usd.excludedByReason, []);
  assert.equal(cny.state, 'known');
  assert.equal(cny.value, 8.5);
  const multi = fromEvents(EVENTS).diagnostics.find((d) => d.reason === 'multi_currency_not_aggregated');
  assert.ok(multi);
  assert.deepEqual(multi.refs, ['CNY', 'USD']);
});

test('M4: small samples are never rankable; only MC-B1 reaches N=10', () => {
  const proj = fromEvents(EVENTS);
  for (const c of proj.modelCards) {
    const delivery = c.metrics.find((m) => m.metricId === 'delivery_rate');
    assert.ok(delivery);
    const enough = typeof delivery.denominator === 'number' && delivery.denominator >= 10;
    assert.equal(c.rankingEligible, enough, c.cardId);
    assert.equal(c.sampleInsufficient, !enough, c.cardId);
    assert.equal(c.rankingEligible, delivery.rankingEligible, c.cardId);
    assert.equal(c.metrics.filter((m) => m.metricId !== 'delivery_rate').every((m) => !m.rankingEligible), true);
  }
  assert.equal(card(proj, 'MC-B1').rankingEligible, true);
  // No aggregate ranking surface exists in v1 card output.
  const serialized = JSON.stringify(proj.modelCards);
  for (const banned of ['"rank"', '"position"', '"score"', '"leaderboard"']) {
    assert.ok(!serialized.includes(banned), `forbidden field ${banned}`);
  }
});

test('M4: deleting evidence surfaces unknowns and reasons instead of silently changing numbers', () => {
  // Drop both T-B11 attempts (and the observation attached to one of them):
  // T-B11 leaves the unknown list — evidence, not 0.
  const gone = clone(EVENTS);
  gone.agentRuns = (gone.agentRuns as Array<Record<string, unknown>>).filter(
    (r) => r.taskId !== 'T-B11',
  );
  gone.runObservations = (gone.runObservations as Array<Record<string, unknown>>).filter(
    (o) => o.obsId !== 'OBS-TO1',
  );
  const projGone = fromEvents(gone);
  const dGone = metric('MC-B1', 'delivery_rate', projGone);
  assert.deepEqual(dGone.unknownSampleRefs, ['T-B09']);
  assert.equal(dGone.nUnknown, 1);
  assert.deepEqual(dGone.sampleRefs, metric('MC-B1', 'delivery_rate').sampleRefs);

  // Drop both ADJ-B07-1 blob rows: T-B07 moves to the unknown side of first_pass.
  const adjGone = clone(EVENTS);
  adjGone.adjudications = (adjGone.adjudications as Array<Record<string, unknown>>).filter(
    (a) => a.sourceBlob !== 'blob-77aa',
  );
  const projAdj = fromEvents(adjGone);
  const fp = metric('MC-B1', 'first_pass_rate', projAdj);
  assert.equal(fp.denominator, 6);
  assert.equal(fp.numerator, 4);
  assert.equal(fp.value, 0.6667);
  assert.ok(fp.unknownSampleRefs.includes('T-B07'));
  assert.equal(fp.excludedByReason.some((e) => e.reason === 'cross_tree_duplicate'), false);
  assert.equal(projAdj.diagnostics.some((d) => d.reason === 'cross_tree_duplicate'), false);

  // Only the DUP row deleted: the cross-tree exclusion disappears but the verdict stays.
  const dupGone = clone(EVENTS);
  dupGone.adjudications = (dupGone.adjudications as Array<Record<string, unknown>>).filter(
    (a) => a.adjudicationId !== 'ADJ-B07-1DUP',
  );
  const projDup = fromEvents(dupGone);
  const fp2 = metric('MC-B1', 'first_pass_rate', projDup);
  assert.equal(fp2.denominator, 7);
  assert.equal(fp2.numerator, 5);
  assert.equal(fp2.excludedByReason.some((e) => e.reason === 'cross_tree_duplicate'), false);
  assert.equal(projDup.diagnostics.some((d) => d.reason === 'cross_tree_duplicate'), false);

  // Drop the timeout observation: the timeout rate goes to 0 (fully enumerated),
  // while quota_rate keeps disclosing the running attempt in its denominator.
  const obsGone = clone(EVENTS);
  obsGone.runObservations = (obsGone.runObservations as Array<Record<string, unknown>>).filter(
    (o) => o.obsId !== 'OBS-TO1',
  );
  const tOut = metric('MC-B1', 'timeout_rate', fromEvents(obsGone));
  assert.equal(tOut.value, 0);
  assert.equal(tOut.numerator, 0);
  assert.equal(tOut.denominator, 15);
});

test('M4: same input + same asOf -> byte-identical output (no wall clock)', () => {
  const a = JSON.stringify(fromEvents(EVENTS, EVENTS_TEXT));
  const b = JSON.stringify(fromEvents(clone(EVENTS), EVENTS_TEXT));
  assert.equal(a, b);
});

// ---------- validation / negative paths ----------

test('negative: invalid inputs throw typed, human-readable errors (no stack text)', () => {
  function mutate(section: string, value: unknown): Record<string, unknown> {
    return { ...clone(EVENTS), [section]: value };
  }
  const rows = (name: string) => EVENTS[name] as Array<Record<string, unknown>>;
  const config = EVENTS.config as Record<string, unknown>;
  const cases: Array<[unknown, RegExp, string]> = [
    [null, /must be an object/, 'null input'],
    [{}, /config/, 'empty object'],
    [mutate('config', { ...config, rankingMinN: 0 }), /rankingMinN/, 'rankingMinN=0'],
    [mutate('declaredIdentities', []), /declaredIdentities/, 'no declared identities'],
    [mutate('agentRuns', [{ ...rows('agentRuns')[0], runId: undefined }]), /runId/, 'run without runId'],
    [mutate('findings', [{ ...rows('findings')[0], attributedCardId: 'MC-NOPE' }]), /attributedCardId/, 'finding on an undeclared card'],
    [mutate('reworkEvents', [{ ...rows('reworkEvents')[0], kind: 'made_up' }]), /kind/, 'unknown rework kind'],
    [mutate('runObservations', [{ ...rows('runObservations')[0], runId: 'r-none' }]), /runId/, 'observation without a matching run'],
  ];
  for (const [input, pattern, label] of cases) {
    assert.throws(
      () => fromEvents(input),
      (error: unknown) => {
        assert.ok(error instanceof ScorecardModelError, `${label}: expected ScorecardModelError`);
        assert.match(error.message, pattern, label);
        assert.ok(!error.stack || !error.message.includes('at '), `${label}: message must not embed a stack`);
        assert.ok(typeof error.hint === 'string' && error.hint.length > 0, `${label}: hint missing`);
        return true;
      },
      label,
    );
  }
});

test('negative: normalizeRunRecord rejects malformed rows with a field-named error', () => {
  assert.throws(() => normalizeRunRecord({ runId: 'x' }, 0), ScorecardModelError);
  assert.throws(() => normalizeRunRecord('nope', 0), /object/);
  const ok = normalizeRunRecord(
    (EVENTS.agentRuns as Array<Record<string, unknown>>)[0],
    0,
  );
  assert.equal(runIdentityKey(ok), 'builder|claude|synth-a|high');
});

test('reuse: declaredIdentityFromEstimate maps the task-package model block to a card identity', () => {
  const estimate: TaskPackageEstimate = {
    minutes: 30,
    extensionMinutes: 15,
    confidence: 'medium',
    basis: 'test',
    source: 'package',
    agent: 'claude',
    model: 'synth-a',
    effort: 'high',
    fallback: [],
    calls: null,
    tokens: null,
  };
  assert.deepEqual(declaredIdentityFromEstimate('builder', estimate, 'MC-T1'), {
    role: 'builder',
    agent: 'claude',
    requestedModel: 'synth-a',
    effort: 'high',
    cardId: 'MC-T1',
  });
  assert.throws(
    () => declaredIdentityFromEstimate('builder', { ...estimate, model: undefined }, 'MC-T1'),
    /estimate\.model/,
  );
  assert.throws(
    () => declaredIdentityFromEstimate('tester', estimate, 'MC-T1'),
    /role/,
  );
});
