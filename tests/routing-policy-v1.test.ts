/**
 * PF-ROUTING-02C-IMPL · frozen policy v1 scorer regression test.
 *
 * The test LOADS THE INPUT (cases.json) at runtime and COMPUTES every query
 * with the pure scorer. Expected values are hardcoded below (transcribed from
 * the frozen expected.json). The test NEVER reads expected.json at runtime and
 * NEVER reads/calls the 02C0 audit recompute script — the scorer must derive
 * the numbers, not copy them (criterion M1).
 *
 * Red-before-green: on the pre-implementation baseline this file fails because
 * `src/core/routing-policy-v1.ts` does not exist / lacks the target behaviour;
 * after the scorer is implemented it passes. See evidence M1/M5.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  computeRoutingPolicyV1,
  evaluateAllQueries,
  explainRoutingPolicyV1,
} from '../src/core/routing-policy-v1.ts';
import type { RoutingFacts, SampleVector } from '../src/core/routing-policy-v1.ts';

const FACTS = JSON.parse(
  readFileSync(new URL('../docs/engineering/plans/PF-ROUTING-02C0/cases.json', import.meta.url), 'utf8'),
) as RoutingFacts;

interface ExpectedRow {
  alias: string;
  samples: Record<string, SampleVector>;
  historyAdjustment: number;
  baseScore: number;
  score: number;
  relativeWeight: number | null;
  probability: number;
  displayPercent: string;
}

interface ExpectedQuery {
  mode: 'adaptive' | 'fixed';
  rows: ExpectedRow[];
  primary?: string;
  fallbackOrder?: string[];
}

function row(
  alias: string,
  samples: Record<string, SampleVector>,
  historyAdjustment: number,
  baseScore: number,
  score: number,
  relativeWeight: number | null,
  probability: number,
  displayPercent: string,
): ExpectedRow {
  return { alias, samples, historyAdjustment, baseScore, score, relativeWeight, probability, displayPercent };
}

const EPS = 1e-12;

/** 29 queries, 39 candidate rows, all fields, keyed by scenarioId/queryId. */
const EXPECTED: Record<string, ExpectedQuery> = {
  // ---- M1 (16 queries / 17 rows) ----
  'M1/on-time-bonus': { mode: 'adaptive', rows: [row('a', { 'on-time-bonus': [1, 6, 0, 7, 7] }, 7, 0, 7, 1, 1, '100.00%')] },
  'M1/extended-accepted': { mode: 'adaptive', rows: [row('a', { 'extended-accepted': [-2, 4, 0, 2, 2] }, 2, 0, 2, 1, 1, '100.00%')] },
  'M1/missing-receipt': { mode: 'adaptive', rows: [row('a', { 'missing-receipt': [-5, 0, 0, -5, -5] }, -5, 0, -5, 1, 1, '100.00%')] },
  'M1/missing-commit': { mode: 'adaptive', rows: [row('a', { 'missing-commit': [-5, 0, 0, -5, -5] }, -5, 0, -5, 1, 1, '100.00%')] },
  'M1/unknown-legacy': { mode: 'adaptive', rows: [row('a', { 'unknown-legacy': [0, 0, 0, 0, 0] }, 0, 0, 0, 1, 1, '100.00%')] },
  'M1/bonus-no-measurement': { mode: 'adaptive', rows: [row('a', { 'bonus-no-measurement': [1, 4, 0, 5, 5] }, 5, 0, 5, 1, 1, '100.00%')] },
  'M1/bonus-no-registration': { mode: 'adaptive', rows: [row('a', { 'bonus-no-registration': [1, 4, 0, 5, 5] }, 5, 0, 5, 1, 1, '100.00%')] },
  'M1/defects-independent': { mode: 'adaptive', rows: [row('a', { 'defects-independent': [1, -8, 0, -7, -7] }, -7, 0, -7, 1, 1, '100.00%')] },
  'M1/d-q-same-root': { mode: 'adaptive', rows: [row('a', { 'd-q-same-root': [0, -4, 0, -4, -4] }, -4, 0, -4, 1, 1, '100.00%')] },
  'M1/d-lower': { mode: 'adaptive', rows: [row('a', { 'd-lower': [-6, 0, 0, -6, -6] }, -6, 0, -6, 1, 1, '100.00%')] },
  'M1/d-upper': { mode: 'adaptive', rows: [row('a', { 'd-upper': [1, 0, 0, 1, 1] }, 1, 0, 1, 1, 1, '100.00%')] },
  'M1/extension-other-fail': { mode: 'adaptive', rows: [row('a', { 'extension-other-fail': [-2, 0, 0, -2, -2] }, -2, 0, -2, 1, 1, '100.00%')] },
  'M1/changed-verdict-same-root': { mode: 'adaptive', rows: [row('a', { 'changed-verdict-same-root': [1, -6, 0, -5, -5] }, -5, 0, -5, 1, 1, '100.00%')] },
  'M1/blocked-attributable': { mode: 'adaptive', rows: [row('a', { 'blocked-attributable': [1, -6, 0, -5, -5] }, -5, 0, -5, 1, 1, '100.00%')] },
  'M1/blocked-external': { mode: 'adaptive', rows: [row('a', { 'blocked-external': [1, 0, 0, 1, 1] }, 1, 0, 1, 1, 1, '100.00%')] },
  'M1/caps': {
    mode: 'adaptive',
    rows: [
      row('c', {
        'positive-24': [1, 4, 4, 9, 8], 'positive-23': [1, 4, 4, 9, 8], 'positive-22': [1, 4, 4, 9, 8],
        'positive-21': [1, 4, 4, 9, 8], 'positive-20': [1, 4, 4, 9, 8],
      }, 40, 0, 40, 1, 0.9249994268032468, '92.50%'),
      row('d', {
        'negative-24': [1, -4, -6, -9, -8], 'negative-23': [1, -4, -6, -9, -8], 'negative-22': [1, -4, -6, -9, -8],
        'negative-21': [1, -4, -6, -9, -8], 'negative-20': [1, -4, -6, -9, -8],
      }, -40, -2, -42, 6.743495761743046e-7, 0.07500057319675321, '7.50%'),
    ],
  },

  // ---- M2 (2 queries / 4 rows) ----
  'M2/adaptive': {
    mode: 'adaptive',
    rows: [
      row('a', { 'm2-first': [1, 0, 0, 1, 1] }, 1, 0, 1, 0.5, 0.35833333333333334, '35.83%'),
      row('b', { 'm2-second': [1, 6, 0, 7, 7] }, 7, -2, 5, 1, 0.6416666666666666, '64.17%'),
    ],
  },
  'M2/fixed': {
    mode: 'fixed',
    rows: [
      row('a', { 'm2-first': [1, 0, 0, 1, 1] }, 1, 0, 1, null, 1, '100.00%'),
      row('b', { 'm2-second': [1, 6, 0, 7, 7] }, 7, -2, 5, null, 0, '0.00%'),
    ],
    primary: 'a',
    fallbackOrder: ['b'],
  },

  // ---- M3 (5 queries / 6 rows) ----
  'M3/main': {
    mode: 'adaptive',
    rows: [
      row('a', {
        'w-upper': [1, 0, 0, 1, 1], 'w-recent': [0, 0, 0, 0, 0], 'w-mid': [1, 0, 0, 1, 1],
        'w-lower-plus': [1, 0, 0, 1, 1], 'w-lower-a': [1, 0, 0, 1, 1],
      }, 4, 0, 4, 1, 0.7029767062808198, '70.30%'),
      row('b', {}, 0, -2, -2, 0.3535533905932738, 0.29702329371918024, '29.70%'),
    ],
  },
  'M3/effort': { mode: 'adaptive', rows: [row('a-default', { 'isolated-effort': [1, 0, 0, 1, 1] }, 1, 0, 1, 1, 1, '100.00%')] },
  'M3/role': { mode: 'adaptive', rows: [row('a', { 'isolated-role': [1, 0, 0, 1, 1] }, 1, 0, 1, 1, 1, '100.00%')] },
  'M3/profile': { mode: 'adaptive', rows: [row('a', { 'isolated-profile': [1, 0, 0, 1, 1] }, 1, 0, 1, 1, 1, '100.00%')] },
  'M3/project': { mode: 'adaptive', rows: [row('a', { 'isolated-project': [1, 0, 0, 1, 1] }, 1, 0, 1, 1, 1, '100.00%')] },

  // ---- M4 (6 queries / 12 rows) ----
  'M4/builder-pending-extension': {
    mode: 'adaptive',
    rows: [
      row('a', { 'attrib-main': [1, 4, 0, 5, 5], 'external-extension': [-2, 0, 0, -2, -2], 'neutral': [0, 0, 0, 0, 0] },
        3, 0, 3, 1, 0.6734026699713993, '67.34%'),
      row('b', {}, 0, -2, -2, 0.42044820762685725, 0.32659733002860064, '32.66%'),
    ],
  },
  'M4/builder-before': {
    mode: 'adaptive',
    rows: [
      row('a', { 'attrib-main': [1, -2, 0, -1, -1], 'external-extension': [0, 0, 0, 0, 0], 'neutral': [0, 0, 0, 0, 0] },
        -1, 0, -1, 1, 0.5367315743335032, '53.67%'),
      row('b', {}, 0, -2, -2, 0.8408964152537145, 0.46326842566649684, '46.33%'),
    ],
  },
  'M4/builder-corrected': {
    mode: 'adaptive',
    rows: [
      row('a', { 'attrib-main': [1, -2, 0, -1, -1], 'external-extension': [0, 0, 0, 0, 0], 'neutral': [0, 0, 0, 0, 0] },
        -1, 0, -1, 1, 0.5367315743335032, '53.67%'),
      row('b', {}, 0, -2, -2, 0.8408964152537145, 0.46326842566649684, '46.33%'),
    ],
  },
  'M4/auditor-before': {
    mode: 'adaptive',
    rows: [
      row('c', { 'attrib-main': [1, 4, -3, 2, 2] }, 2, 0, 2, 1, 0.6416666666666666, '64.17%'),
      row('d', {}, 0, -2, -2, 0.5, 0.35833333333333334, '35.83%'),
    ],
  },
  'M4/auditor-revoked': {
    mode: 'adaptive',
    rows: [
      row('c', { 'attrib-main': [1, 4, -2, 3, 3] }, 3, 0, 3, 1, 0.6734026699713993, '67.34%'),
      row('d', {}, 0, -2, -2, 0.42044820762685725, 0.32659733002860064, '32.66%'),
    ],
  },
  'M4/auditor-corrected': {
    mode: 'adaptive',
    rows: [
      row('c', { 'attrib-main': [1, 4, 4, 9, 8] }, 8, 0, 8, 1, 0.7973120609010153, '79.73%'),
      row('d', {}, 0, -2, -2, 0.1767766952966369, 0.20268793909898464, '20.27%'),
    ],
  },
};

function approx(actual: number, expected: number, label: string): void {
  assert.ok(Math.abs(actual - expected) < EPS, `${label}: expected ${expected}, got ${actual}`);
}

test('PF-ROUTING-02C-IMPL: 29 queries / 39 candidate rows / all fields match frozen policy v1', () => {
  assert.equal(Object.keys(EXPECTED).length, 29, 'query count');
  const totalRows = Object.values(EXPECTED).reduce((sum, query) => sum + query.rows.length, 0);
  assert.equal(totalRows, 39, 'candidate row count');

  for (const scenario of FACTS.scenarios) {
    for (const query of scenario.queries) {
      const key = `${scenario.id}/${query.id}`;
      const expected = EXPECTED[key];
      assert.ok(expected !== undefined, `missing expectation for ${key}`);
      const result = computeRoutingPolicyV1(FACTS, scenario.id, query.id);
      assert.equal(result.id, query.id, `${key}.id`);
      assert.equal(result.mode, expected.mode, `${key}.mode`);
      assert.equal(result.candidates.length, expected.rows.length, `${key}.candidates.length`);

      for (let index = 0; index < expected.rows.length; index += 1) {
        const candidate = result.candidates[index]!;
        const want = expected.rows[index]!;
        const label = `${key}[${index}]`;
        assert.equal(candidate.alias, want.alias, `${label}.alias`);
        assert.deepEqual(candidate.samples, want.samples, `${label}.samples`);
        assert.equal(candidate.historyAdjustment, want.historyAdjustment, `${label}.historyAdjustment`);
        assert.equal(candidate.baseScore, want.baseScore, `${label}.baseScore`);
        assert.equal(candidate.score, want.score, `${label}.score`);
        if (candidate.relativeWeight === null || want.relativeWeight === null) {
          assert.equal(candidate.relativeWeight, want.relativeWeight, `${label}.relativeWeight`);
        } else {
          approx(candidate.relativeWeight, want.relativeWeight, `${label}.relativeWeight`);
        }
        approx(candidate.probability, want.probability, `${label}.probability`);
        assert.equal(candidate.displayPercent, want.displayPercent, `${label}.displayPercent`);
      }

      const sum = result.candidates.reduce((acc, candidate) => acc + candidate.probability, 0);
      assert.ok(Math.abs(sum - 1) < 1e-9, `${key}: probabilities sum to ${sum}, not 1`);

      if (expected.primary !== undefined) assert.equal(result.primary, expected.primary, `${key}.primary`);
      if (expected.fallbackOrder !== undefined) {
        assert.deepEqual(result.fallbackOrder, expected.fallbackOrder, `${key}.fallbackOrder`);
      }
    }
  }
});

test('independent anchors: +7, +2 and score gap 4 -> 64.17% (exact 43/120 + 77/120)', () => {
  const bonus = computeRoutingPolicyV1(FACTS, 'M1', 'on-time-bonus');
  assert.deepEqual(bonus.candidates[0]!.samples['on-time-bonus'], [1, 6, 0, 7, 7], '+7 = D1 + Q4 + bonus2');
  const extended = computeRoutingPolicyV1(FACTS, 'M1', 'extended-accepted');
  assert.deepEqual(extended.candidates[0]!.samples['extended-accepted'], [-2, 4, 0, 2, 2], '+2 = D-2 + Q4');

  const adaptive = computeRoutingPolicyV1(FACTS, 'M2', 'adaptive');
  const [a, b] = adaptive.candidates;
  assert.equal(a!.score, 1);
  assert.equal(b!.score, 5);
  assert.equal(b!.score - a!.score, 4, 'score gap 4');
  approx(a!.probability, 43 / 120, 'P(a) = 43/120');
  approx(b!.probability, 77 / 120, 'P(b) = 77/120');
  approx(a!.probability + b!.probability, 1, 'exact fractions sum to 1');
  assert.equal(b!.displayPercent, '64.17%');
});

test('negative inputs raise named errors instead of silently mis-scoring', () => {
  assert.throws(
    () => computeRoutingPolicyV1(FACTS, 'M1', 'no-such-query'),
    /unknown query: no-such-query/,
    'unknown query id must throw, not return empty rows',
  );
  assert.throws(
    () => computeRoutingPolicyV1(FACTS, 'no-such-scenario', 'on-time-bonus'),
    /unknown scenario: no-such-scenario/,
    'unknown scenario id must throw',
  );
  const broken = JSON.parse(JSON.stringify(FACTS)) as RoutingFacts;
  broken.scenarios[0]!.tasks[0]!.alias = 'ghost-alias';
  assert.throws(
    () => computeRoutingPolicyV1(broken, 'M1', 'on-time-bonus'),
    /unknown subject alias: ghost-alias/,
    'unmapped alias must throw, not score as zero',
  );
});

test('byte-stable for identical input and the two entry points agree (L-001)', () => {
  const first = evaluateAllQueries(FACTS);
  const second = evaluateAllQueries(FACTS);
  assert.deepEqual(first, second, 'identical input -> byte-identical output');

  for (const scenario of FACTS.scenarios) {
    for (const query of scenario.queries) {
      const scored = computeRoutingPolicyV1(FACTS, scenario.id, query.id);
      const explained = explainRoutingPolicyV1(FACTS, scenario.id, query.id);
      assert.deepEqual(
        scored.candidates.map((c) => [c.alias, c.score, c.probability, c.displayPercent]),
        explained.candidates.map((c) => [c.alias, c.score, c.probability, c.displayPercent]),
        `${scenario.id}/${query.id}: scoring and explain entries agree`,
      );
      // Explanations are traceable to each effective event that contributed.
      for (const candidate of explained.candidates) {
        for (const contribution of candidate.contributions) {
          assert.ok(contribution.eventId.length > 0, 'every contribution names its source eventId');
          assert.ok(['D', 'Q', 'R'].includes(contribution.category));
        }
      }
    }
  }
});
