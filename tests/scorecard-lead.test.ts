/**
 * PF-OBS-01B1-L: lead projection (leadBatches) tests.
 *
 * Gold standard: tests/fixtures/scorecard/{events,expected}.json (post-FIX,
 * read-only). The module must reproduce the frozen leadBatches exactly at the
 * fixed asOf, and the synthetic cases replay the FIX calibers (cross-tree
 * dedup, lead misattribution, independent-audit fit reviews, pending
 * disclosure) plus the contract-silent multi-scope deviation.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parseLeadFacts,
  projectLeadBatches,
  buildLeadEvidence,
  ScorecardLeadInputError,
} from '../src/core/scorecard-lead.ts';

const events = JSON.parse(
  readFileSync(fileURLToPath(new URL('./fixtures/scorecard/events.json', import.meta.url)), 'utf8'),
);
const expected = JSON.parse(
  readFileSync(fileURLToPath(new URL('./fixtures/scorecard/expected.json', import.meta.url)), 'utf8'),
);
const GOLD: any[] = expected.projects[0].leadBatches;

const clone = (x: unknown): any => structuredClone(x);

/** Project from a (optionally mutated) copy of the frozen events; never touches the fixture. */
function project(mutate?: (ev: any) => void): any[] {
  const ev = clone(events);
  if (mutate) mutate(ev);
  const facts = parseLeadFacts(ev);
  return projectLeadBatches(facts);
}

function metric(row: any, id: string): any {
  const m = row.metrics.find((x: any) => x.metricId === id);
  assert.ok(m, `metric ${id} missing on ${row.batchId}`);
  return m;
}

// ---------- M1: frozen gold, all fields, batch x lead keys ----------

test('M1 leadBatches deep-equal and byte-equal the frozen expected at fixed asOf', () => {
  const rows = project();
  assert.deepStrictEqual(rows, GOLD);
  // Byte identity also pins key insertion order and metric array order.
  assert.equal(JSON.stringify(rows), JSON.stringify(GOLD));
});

test('M1 rows keyed by batchId x leadId; unattributed batch keeps null leadId', () => {
  const rows = project();
  assert.deepEqual(
    rows.map((r) => [r.batchId, r.leadId, r.nBatchTasks]),
    [
      ['OB-2S-ALPHA', 'L-1', 20],
      ['OB-2S-BETA', 'L-2', 10],
      ['OB-2S-GAMMA', null, 3],
    ],
  );
});

test('M1 every lead metric carries the fixed fact field set; row/coverage/fit shapes complete', () => {
  const factKeys = [
    'metricId', 'unit', 'value', 'state', 'reason', 'numerator', 'denominator',
    'nKnown', 'nEligible', 'nUnknown', 'excludedByReason', 'unknownSampleRefs',
    'evidenceIds', 'sampleRefs', 'rankingEligible',
  ];
  const coverageKeys = [
    'tasksObserved', 'attemptsObserved', 'adjudicated', 'priced',
    'pricedCurrencyCounts', 'ledgerInvalid', 'windowsChecked',
  ];
  const fitKeys = [
    'fitId', 'taskId', 'fit', 'requiresPreDispatchConstraints',
    'independentlyReviewed', 'excludedByReason', 'evidenceIds',
  ];
  for (const row of project()) {
    assert.deepEqual(Object.keys(row), [
      'batchId', 'leadId', 'nBatchTasks', 'metrics', 'pendingDecisions',
      'modelFitReviews', 'coverage',
    ]);
    for (const m of row.metrics) assert.deepEqual(Object.keys(m), factKeys);
    assert.deepEqual(Object.keys(row.coverage), coverageKeys);
    for (const f of row.modelFitReviews) assert.deepEqual(Object.keys(f), fitKeys);
    for (const p of row.pendingDecisions) {
      assert.deepEqual(Object.keys(p), ['decisionId', 'waiting_at_asOf_minutes', 'needs']);
    }
  }
});

// ---------- M2: recompute of each lead metric ----------

test('M2 batch_rework_rate numerators/denominators recomputed (3/14, 2/9)', () => {
  const rows = project();
  const a = metric(rows[0], 'batch_rework_rate');
  assert.deepEqual([a.numerator, a.denominator, a.value], [3, 14, 0.2143]);
  assert.deepEqual(a.sampleRefs, ['T-B02', 'T-B12', 'T-P03']);
  const b = metric(rows[1], 'batch_rework_rate');
  assert.deepEqual([b.numerator, b.denominator, b.value], [2, 9, 0.2222]);
  assert.deepEqual(b.sampleRefs, ['T-C07', 'TA-4']);
});

test('M2 unadjudicated sendback claims never enter the rework numerator (no free-text credit)', () => {
  // T-B05 has no adjudication; a claimed audit_sendback must not count.
  const rows = project((ev) => {
    ev.reworkEvents.push({
      eventId: 'RW-SYNTH-1', taskId: 'T-B05', cardId: 'MC-B1',
      kind: 'audit_sendback', at: '2026-11-25T10:00:00Z',
    });
  });
  const a = metric(rows[0], 'batch_rework_rate');
  assert.deepEqual([a.numerator, a.denominator, a.value], [3, 14, 0.2143]);
  assert.deepEqual(a.sampleRefs, ['T-B02', 'T-B12', 'T-P03']);
});

test('M2 external causes (quota substitute, manual resume) excluded from rework', () => {
  const a = metric(project()[0], 'batch_rework_rate');
  assert.equal(a.sampleRefs.includes('T-B10'), false);
  assert.equal(a.sampleRefs.includes('T-B08'), false);
});

test('M2 estimate deviations: medians over same-scope pairs; planned<=0 excluded, missing actual unknown', () => {
  const rows = project();
  for (const [i, signed, abs] of [[0, 0, 0.1], [1, 0.1, 0.3]] as const) {
    const s = metric(rows[i], 'estimate_signed_deviation_median');
    const q = metric(rows[i], 'estimate_abs_deviation_median');
    assert.deepEqual([s.value, q.value], [signed, abs]);
    assert.deepEqual([s.nKnown, s.nEligible], [i === 0 ? 6 : 2, i === 0 ? 6 : 2]);
  }
  const s = metric(rows[0], 'estimate_signed_deviation_median');
  assert.deepEqual(s.excludedByReason, [{ reason: 'planned_not_positive', count: 1, sampleRefs: ['T-B12'] }]);
  assert.deepEqual(s.unknownSampleRefs, ['T-B06']);
});

test('M2 decision/escalation latency medians recomputed (60, 45; 30 / null)', () => {
  const rows = project();
  assert.equal(metric(rows[0], 'decision_latency_median').value, 60);
  assert.equal(metric(rows[1], 'decision_latency_median').value, 45);
  assert.equal(metric(rows[0], 'escalation_latency_median').value, 30);
  const escB = metric(rows[1], 'escalation_latency_median');
  assert.deepEqual([escB.value, escB.state], [null, 'unknown']);
  assert.equal(escB.reason, 'no verified escalation receipt');
});

test('M2 escalation latency derives only from structured escalatedAt+decidedAt fields', () => {
  // DEC-1 has no escalatedAt: adding one (15m transfer->decision) shifts the
  // median of {DEC-1:15, DEC-2:30} to 22.5; nothing was guessed before.
  const before = metric(project()[0], 'escalation_latency_median');
  assert.deepEqual(before.sampleRefs, ['DEC-2']);
  const after = metric(project((ev) => {
    ev.decisions.find((d: any) => d.decisionId === 'DEC-1').escalatedAt = '2026-11-20T10:15:00Z';
  })[0], 'escalation_latency_median');
  assert.deepEqual(after.sampleRefs, ['DEC-1', 'DEC-2']);
  assert.equal(after.value, 22.5);
});

test('M2 lead projection is independent of the model-card side: no card evidence kind leaks into lead refs', () => {
  const facts = parseLeadFacts(clone(events));
  const rows = projectLeadBatches(facts);
  const ev = buildLeadEvidence(facts, rows);
  const kinds = new Set(ev.map((e: any) => e.kind));
  assert.deepEqual([...kinds].sort(), ['adjudication', 'budget', 'decision', 'model_fit_review', 'rework_event']);
});

// ---------- M3: denominators, unknowns, sources ----------

test('M3 unknownSampleRefs length equals nUnknown on every lead metric (FIX F1 invariant)', () => {
  for (const row of project()) {
    for (const m of row.metrics) {
      assert.equal(m.unknownSampleRefs.length, m.nUnknown, `${row.batchId}/${m.metricId}`);
    }
  }
});

test('M3 unknown-class reasons never appear in excludedByReason', () => {
  const banned = new Set(['running', 'no_price_credential']);
  for (const row of project()) {
    for (const m of row.metrics) {
      for (const e of m.excludedByReason) assert.equal(banned.has(e.reason), false, e.reason);
    }
  }
});

test('M3 pending, undelivered and missing-material items keep their disclosure (FIX F2)', () => {
  const rows = project();
  assert.deepEqual(rows[0].pendingDecisions, [{ decisionId: 'DEC-3', waiting_at_asOf_minutes: 12420, needs: 'user' }]);
  assert.deepEqual(rows[1].pendingDecisions, [{ decisionId: 'DEC-6', waiting_at_asOf_minutes: 9480, needs: 'lead' }]);
  // Unattributed lead row still lists pending decisions (DEC-7).
  assert.deepEqual(rows[2].pendingDecisions, [{ decisionId: 'DEC-7', waiting_at_asOf_minutes: 8040, needs: 'user' }]);
  // receiptRecord:"missing" restricts the escalation fact only: DEC-6 stays pending AND is the escalation nUnknown sample.
  const escB = metric(rows[1], 'escalation_latency_median');
  assert.deepEqual(escB.unknownSampleRefs, ['DEC-6']);
  assert.equal(rows[1].pendingDecisions.some((p: any) => p.decisionId === 'DEC-6'), true);
  // DEC-4 (decided, no material-ready time) is unknown, not pending, not in the median.
  const dlA = metric(rows[0], 'decision_latency_median');
  assert.deepEqual(dlA.unknownSampleRefs, ['DEC-4']);
  assert.equal(dlA.sampleRefs.includes('DEC-4'), false);
  assert.deepEqual(dlA.excludedByReason, [{ reason: 'still_pending_at_asOf', count: 1, sampleRefs: ['DEC-3'] }]);
});

test('M3 running and no-verdict tasks stay unknown samples of the rework denominator, not exclusions', () => {
  const a = metric(project()[0], 'batch_rework_rate');
  assert.deepEqual(a.unknownSampleRefs, ['T-B04', 'T-B05', 'T-B06', 'T-B09', 'T-B11', 'T-P05']);
  assert.equal(a.excludedByReason.some((e: any) => e.reason === 'running'), false);
});

// ---------- M4: FIX calibers, dedup/misattribution replay, stability ----------

test('M4 cross-tree duplicate replays to the frozen exclusion; removing it drops only the exclusion', () => {
  const dup = metric(project()[0], 'batch_rework_rate').excludedByReason
    .find((e: any) => e.reason === 'cross_tree_duplicate');
  assert.deepEqual(dup, { reason: 'cross_tree_duplicate', count: 1, sampleRefs: ['ADJ-B07-1DUP'] });
  const without = metric(project((ev) => {
    ev.adjudications = ev.adjudications.filter((a: any) => a.adjudicationId !== 'ADJ-B07-1DUP');
  })[0], 'batch_rework_rate');
  assert.equal(without.excludedByReason.some((e: any) => e.reason === 'cross_tree_duplicate'), false);
  assert.deepEqual([without.numerator, without.denominator], [3, 14]); // T-B07 counted once either way
});

test('M4 unattributed batch is never attributed to the current lead; verifiable attribution switches it on', () => {
  const rows = project();
  const g = rows[2];
  for (const m of g.metrics) {
    assert.deepEqual([m.value, m.state], [null, 'unknown']);
    assert.deepEqual(m.excludedByReason, [{ reason: 'lead_unattributed', count: 3, sampleRefs: ['T-D01', 'T-R01', 'T-R02'] }]);
  }
  assert.deepEqual(g.modelFitReviews, []);
  // Flipping the verifiable fact makes the same batch compute real numbers.
  const flipped = project((ev) => {
    const b = ev.batches.find((x: any) => x.batchId === 'OB-2S-GAMMA');
    b.leadAttributionVerifiable = true;
    b.leadId = 'L-9';
  })[2];
  assert.equal(flipped.leadId, 'L-9');
  assert.deepEqual([metric(flipped, 'batch_rework_rate').numerator, metric(flipped, 'batch_rework_rate').denominator], [0, 3]);
  assert.equal(metric(flipped, 'estimate_signed_deviation_median').value, 0.1333); // (51-45)/45
});

test('M4 misattributed cross-batch sendback does not move another batch numerator', () => {
  // A GAMMA task claimed with an ALPHA-linked adjudication: not in ALPHA's
  // adjudicated set, so ALPHA rework stays 3/14.
  const rows = project((ev) => {
    ev.reworkEvents.push({
      eventId: 'RW-SYNTH-X', taskId: 'T-D01', cardId: 'MC-B1',
      kind: 'audit_sendback', at: '2026-11-23T09:00:00Z', linkedAdjudicationId: 'ADJ-D01-1',
    });
  });
  assert.deepEqual(metric(rows[0], 'batch_rework_rate').sampleRefs, ['T-B02', 'T-B12', 'T-P03']);
});

test('M4 independent-audit caliber: unreviewed fit forced unknown + self_report_only, still disclosed', () => {
  const rows = project();
  assert.deepEqual(rows[0].modelFitReviews, [
    {
      fitId: 'FIT-A1', taskId: 'T-B05', fit: 'fit', requiresPreDispatchConstraints: true,
      independentlyReviewed: true, excludedByReason: null, evidenceIds: ['E-fit-FIT-A1'],
    },
    {
      fitId: 'FIT-A2', taskId: 'T-B10', fit: 'unknown', requiresPreDispatchConstraints: false,
      independentlyReviewed: false, excludedByReason: 'self_report_only', evidenceIds: ['E-fit-FIT-A2'],
    },
  ]);
  // Flipping FIT-A1 to self-report must downgrade it, not delete the row.
  const downgraded = project((ev) => {
    ev.modelFitReviews.find((f: any) => f.fitId === 'FIT-A1').independentlyReviewed = false;
  })[0].modelFitReviews[0];
  assert.deepEqual([downgraded.fit, downgraded.excludedByReason], ['unknown', 'self_report_only']);
  assert.equal(downgraded.requiresPreDispatchConstraints, true);
});

test('M4 multi-scope budgets are never mixed into one median (contract-silent deviation, disclosed)', () => {
  const row = project((ev) => {
    ev.budgets.find((b: any) => b.taskId === 'T-B03').measurementScope = 'other_scope';
  })[0];
  for (const id of ['estimate_signed_deviation_median', 'estimate_abs_deviation_median']) {
    const m = metric(row, id);
    assert.deepEqual([m.value, m.state], [null, 'unknown'], id);
    assert.equal(m.nKnown, 0, id);
    assert.deepEqual(
      m.excludedByReason.find((e: any) => e.reason === 'multi_scope_not_comparable').sampleRefs,
      ['T-B01', 'T-B02', 'T-B03', 'T-B04', 'T-B05', 'T-B14'],
    );
    assert.deepEqual(m.unknownSampleRefs, ['T-B06']); // missing-actual stays unknown, not excluded
  }
});

test('M4 replay stability: two runs byte-identical, input never mutated, asOf honored over wall clock', () => {
  const snapshot = JSON.stringify(events);
  const facts = parseLeadFacts(clone(events));
  const r1 = JSON.stringify(projectLeadBatches(facts));
  const r2 = JSON.stringify(projectLeadBatches(parseLeadFacts(clone(events))));
  assert.equal(r1, r2);
  assert.equal(JSON.stringify(events), snapshot); // module never mutates its input
  // One hour later asOf shifts every waiting_at_asOf_minutes by exactly 60.
  const shifted = project((ev) => { ev.config.asOf = '2026-12-04T01:00:00Z'; });
  assert.equal(shifted[0].pendingDecisions[0].waiting_at_asOf_minutes, 12480);
  assert.equal(shifted[1].pendingDecisions[0].waiting_at_asOf_minutes, 9540);
  assert.equal(shifted[2].pendingDecisions[0].waiting_at_asOf_minutes, 8100);
});

test('M4 module is pure: source reads no clock, env or filesystem', () => {
  const src = readFileSync(fileURLToPath(new URL('../src/core/scorecard-lead.ts', import.meta.url)), 'utf8');
  for (const banned of ['Date.now', 'new Date', 'process.env', 'readFileSync', 'require(', 'fetch(']) {
    assert.equal(src.includes(banned), false, `forbidden token ${banned}`);
  }
});

// ---------- evidence references ----------

test('evidence refs: every lead evidenceId resolves to an entry matching the frozen expected.evidence', () => {
  const facts = parseLeadFacts(clone(events));
  const rows = projectLeadBatches(facts);
  const refs = new Set<string>();
  for (const row of rows) {
    for (const m of row.metrics) for (const id of m.evidenceIds) refs.add(id);
    for (const f of row.modelFitReviews) for (const id of f.evidenceIds) refs.add(id);
    for (const p of row.pendingDecisions) refs.add(`E-decision-${p.decisionId}`);
  }
  const produced = buildLeadEvidence(facts, rows);
  const byId = new Map(produced.map((e: any) => [e.id, e]));
  for (const id of refs) assert.ok(byId.has(id), `unresolved ${id}`);
  // §八 drill chain: excluded/unknown samples keyed by lead kinds expand too.
  for (const id of ['E-adj-ADJ-B07-1DUP', 'E-budget-T-B12', 'E-budget-T-B06']) {
    assert.ok(byId.has(id), `derived drill entry ${id} missing`);
  }
  const allowed = new Set([...refs, 'E-adj-ADJ-B07-1DUP', 'E-budget-T-B12', 'E-budget-T-B06']);
  const goldById = new Map<string, any>(expected.evidence.map((e: any) => [e.id, e]));
  for (const e of produced) {
    assert.ok(allowed.has(e.id), `extra entry ${e.id}`);
    assert.deepStrictEqual(e, goldById.get(e.id)); // same shape/fields as the frozen gold
  }
  // F4: adjudication entries keep projectId + per-side worktreeId (both DUP sides resolvable).
  const adj = goldById.get('E-adj-ADJ-B07-1DUP');
  assert.ok(produced.some((e: any) => e.id === 'E-adj-ADJ-B07-1' && e.worktreeId === 'wt-w1'));
  assert.ok(produced.some((e: any) => e.id === 'E-adj-ADJ-B07-1DUP' && e.worktreeId === 'wt-w2' && e.projectId === adj.projectId));
});

// ---------- input validation ----------

test('invalid input throws a typed error naming the field, no silent zero-fill', () => {
  assert.throws(
    () => parseLeadFacts({ ...clone(events), config: { ...events.config, asOf: null } }),
    (e: unknown) => e instanceof ScorecardLeadInputError && /asOf/.test((e as Error).message),
  );
  assert.throws(
    () => parseLeadFacts({ ...clone(events), batches: 'x' }),
    (e: unknown) => e instanceof ScorecardLeadInputError && /batches/.test((e as Error).message),
  );
  assert.throws(
    () => parseLeadFacts({ ...clone(events), decisions: [{ decisionId: 'D' }] }),
    (e: unknown) => e instanceof ScorecardLeadInputError && /decisions/.test((e as Error).message),
  );
  const dup = clone(events);
  dup.batches.push({ batchId: 'OB-2S-ALPHA', leadId: 'L-1', leadAttributionVerifiable: true });
  assert.throws(
    () => parseLeadFacts(dup),
    (e: unknown) => e instanceof ScorecardLeadInputError && /batchId/.test((e as Error).message),
  );
});
