import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIMENSION_IDS, parseStandard } from '../src/core/standard.ts';
import type { QualityStandard } from '../src/core/standard.ts';
import { EvidenceError, computeScore, parseEvidence } from '../src/core/score.ts';
import type { ParsedEvidence, ScoreContentHashes, ScoreReport } from '../src/core/score.ts';
import { parseChecklist } from '../src/core/checklist.ts';
import type { Checklist } from '../src/core/checklist.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'tests/fixtures/score');

function standard(): QualityStandard {
  return parseStandard(readFileSync(join(FIXTURES, 'standard.md'), 'utf8'));
}

function rawEvidence(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(FIXTURES, name), 'utf8')) as Record<string, unknown>;
}

function evidence(name: string): ParsedEvidence {
  return parseEvidence(rawEvidence(name));
}

function checklist(name = 'checklist.md'): Checklist {
  return parseChecklist(readFileSync(join(FIXTURES, name), 'utf8'));
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function contentHashes(
  standardName = 'standard.md',
  checklistName = 'checklist.md',
): ScoreContentHashes {
  return {
    standardHash: sha256(readFileSync(join(FIXTURES, standardName), 'utf8')),
    checklistHash: sha256(readFileSync(join(FIXTURES, checklistName), 'utf8')),
  };
}

function compute(name: string): ScoreReport {
  return computeScore(standard(), evidence(name), checklist(), contentHashes());
}

/** Checklist with exactly one item per dimension: verifies the "whole dimension all N/A without a declaration" error still holds. */
function oneItemChecklist(): Checklist {
  const lines = ['# 单条清单'];
  for (const dimension of DIMENSION_IDS) {
    lines.push(`## ${dimension}. 维度`, `- **${dimension}1 条目** 判据。`);
  }
  return parseChecklist(lines.join('\n'));
}

/** Checklist for the C8 custom standard: 25 A items, 1 each for B/C/D, and 1 for every other dimension. */
function customChecklist(): Checklist {
  const lines: string[] = ['# 自定义清单'];
  for (const dimension of DIMENSION_IDS) {
    lines.push(`## ${dimension}. 维度`);
    const count = dimension === 'A' ? 25 : 1;
    for (let index = 1; index <= count; index += 1) {
      lines.push(`- **${dimension}${index} 条目** 判据。`);
    }
  }
  return parseChecklist(lines.join('\n'));
}

function row(report: ScoreReport, id: string) {
  const found = report.dimensions.find((dimension) => dimension.id === id);
  assert.ok(found, `missing dimension ${id}`);
  return found;
}

function expectEvidenceError(value: unknown, pattern: RegExp): void {
  assert.throws(
    () => parseEvidence(value),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, pattern);
      return true;
    },
  );
}

test('C1 normal 16 dimensions: total 89.5 / A; per-dimension weight, items, score and weighted score', () => {
  const report = compute('evidence-full.json');

  assert.equal(report.standardVersion, 'v1.1');
  assert.equal(report.total, 89.5);
  assert.equal(report.grade, 'A');
  assert.equal(report.capped, false);
  assert.equal(report.capValue, 67.9);
  assert.deepEqual(report.hitGates, []);
  assert.deepEqual(report.warnings, []);
  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
  assert.equal(report.standardHash, contentHashes().standardHash);
  assert.equal(report.checklistHash, contentHashes().checklistHash);
  assert.match(report.standardHash, /^[0-9a-f]{64}$/);
  assert.match(report.checklistHash, /^[0-9a-f]{64}$/);
  assert.deepEqual(report.unverified, []);

  assert.equal(report.dimensions.length, 16);
  assert.deepEqual(
    report.dimensions.map((dimension) => dimension.id),
    [...DIMENSION_IDS],
  );
  assert.deepEqual(row(report, 'A'), {
    id: 'A',
    weight: 4,
    items: 2,
    na: 0,
    provided: 2,
    missing: 0,
    gained: 4,
    score: 50,
    weighted: 2,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 4,
    na: 0,
    provided: 4,
    missing: 0,
    gained: 16,
    score: 100,
    weighted: 20,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'I'), {
    id: 'I',
    weight: 7,
    items: 3,
    na: 0,
    provided: 3,
    missing: 0,
    gained: 12,
    score: 100,
    weighted: 7,
    status: 'scored',
  });
  assert.equal(
    report.dimensions.reduce((sum, dimension) => sum + (dimension.weighted ?? 0), 0),
    89.5,
  );
});

test('C2 item N/A: more than 1/3 still scores (no longer unrated); weight is not removed', () => {
  const report = compute('evidence-na.json');

  // I: 1 of 3 items is N/A and still participates: 8 / (2 × 4) = 100.
  assert.deepEqual(row(report, 'I'), {
    id: 'I',
    weight: 7,
    items: 3,
    na: 1,
    provided: 3,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 7,
    status: 'scored',
  });

  // G: 2 of 4 items are N/A (> 1/3); v1.1 still keeps and scores it: 8 / (2 × 4) = 100.
  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 4,
    na: 2,
    provided: 4,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 20,
    status: 'scored',
  });

  // Weighted sum 89.5 over participating weight 100 → 89.5.
  assert.equal(report.total, 89.5);
  assert.equal(report.grade, 'A');
  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
});

test('C3 whole-dimension N/A: K does not participate and remaining weights normalize', () => {
  const report = compute('evidence-dim-na.json');

  assert.deepEqual(row(report, 'K'), {
    id: 'K',
    weight: 2,
    items: 2,
    na: 2,
    provided: 0,
    missing: 0,
    gained: 0,
    score: null,
    weighted: null,
    status: 'na',
  });
  // Remaining weighted score 87.5 over participating weight 98 → 87.5 / 98 × 100 = 89.2857… → 89.3.
  assert.equal(report.total, 89.3);
  assert.equal(report.grade, 'A');
});

test('C4 cap: any hit gate → min(raw, 67.9); the grade uses the capped value (D)', () => {
  const report = compute('evidence-cap.json');

  assert.equal(report.capped, true);
  assert.equal(report.capValue, 67.9);
  assert.equal(report.total, 67.9);
  assert.equal(report.grade, 'D');
  assert.deepEqual(report.hitGates, ['R1']);
});

test('C4 gate hit but raw score below the cap: raw score kept, capped=false, gate still listed', () => {
  const raw = rawEvidence('evidence-full.json');
  const items = raw.items as Record<string, { score: number }>;
  for (const item of Object.values(items)) item.score = 0;
  raw.gates = [{ id: 'R1', hit: true }];

  const report = computeScore(standard(), parseEvidence(raw), checklist(), contentHashes());

  assert.equal(report.total, 0);
  assert.equal(report.capped, false);
  assert.deepEqual(report.hitGates, ['R1']);
});

test('C5 standard version mismatch: hard block (EvidenceError), not just a warning', () => {
  const parsed = evidence('evidence-version.json');

  assert.throws(
    () => computeScore(standard(), parsed, checklist(), contentHashes()),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, /v1\.0/);
      assert.match(error.message, /v1\.1/);
      assert.match(error.message, /mismatch/);
      assert.equal(error.path, 'standard.version');
      return true;
    },
  );

  // v1.0 evidence plus a v1.0 standard still computes, with no version warning.
  const v10 = parseStandard(readFileSync(join(FIXTURES, 'standard-v1.0.md'), 'utf8'));
  const matched = computeScore(v10, parsed, checklist(), contentHashes('standard-v1.0.md'));
  assert.equal(matched.total, 89.5);
  assert.equal(matched.coverage, 1);
  assert.deepEqual(matched.warnings, []);
});

test('C6 unverified items: count as 0 in the denominator; coverage/provisional/list are correct', () => {
  const report = compute('evidence-unverified.json');

  // A2 and G3 are unverified: A 2 / 8 → 25, G 12 / 16 → 75.
  assert.deepEqual(row(report, 'A'), {
    id: 'A',
    weight: 4,
    items: 2,
    na: 0,
    provided: 2,
    missing: 0,
    gained: 2,
    score: 25,
    weighted: 1,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 4,
    na: 0,
    provided: 4,
    missing: 0,
    gained: 12,
    score: 75,
    weighted: 15,
    status: 'scored',
  });
  // 89.5 − (20−15) − (2−1) = 83.5.
  assert.equal(report.total, 83.5);
  assert.equal(report.grade, 'B');
  // 35 applicable items, 33 evidenced → 0.942857… → 0.943.
  assert.equal(report.coverage, 0.943);
  assert.equal(report.provisional, true);
  assert.equal(report.evidenceMissing, 0);
  assert.deepEqual(report.unverified, [
    { id: 'A2', dimension: 'A', reason: '证据未归档', next: '补归档后复核' },
    {
      id: 'G3',
      dimension: 'G',
      reason: '缺少最近一次渗透测试记录',
      next: '补录 2026-10 渗透测试报告',
    },
  ]);
});

test('C7 full coverage: coverage=1, provisional=false, unverified empty', () => {
  const report = compute('evidence-full.json');

  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
  assert.deepEqual(report.unverified, []);
});

test('C8 grading uses the unrounded total: 94.96 → A, displayed value 95', () => {
  const base = standard();
  const custom: QualityStandard = {
    version: base.version,
    dimensions: [
      { id: 'A', name: 'A', weight: 4 },
      { id: 'B', name: 'B', weight: 4 },
      { id: 'C', name: 'C', weight: 4 },
      { id: 'D', name: 'D', weight: 88 },
    ],
    grades: base.grades,
    capValue: base.capValue,
  };
  // A: 25 items, 24 points gained; B: 100; C: 50; D: 100.
  // Weighted sum = 0.96 + 4 + 2 + 88 = 94.96, displayed as 95.0, but the grade must use 94.96 → A.
  const items: ParsedEvidence['items'] = [];
  for (let index = 1; index <= 25; index += 1) {
    items.push({
      id: `A${index}`,
      dimension: 'A',
      score: index <= 6 ? 4 : 0,
      evidence: `fixture:A${index}`,
      na: false,
      unverified: false,
    });
  }
  items.push({ id: 'B1', dimension: 'B', score: 4, evidence: 'fixture:B1', na: false, unverified: false });
  items.push({ id: 'C1', dimension: 'C', score: 2, evidence: 'fixture:C1', na: false, unverified: false });
  items.push({ id: 'D1', dimension: 'D', score: 4, evidence: 'fixture:D1', na: false, unverified: false });
  const manual: ParsedEvidence = { items, dimensionNa: {}, gates: [] };

  const report = computeScore(
    custom,
    manual,
    customChecklist(),
    { standardHash: sha256('custom-standard'), checklistHash: sha256('custom-checklist') },
  );

  assert.equal(report.grade, 'A');
  assert.equal(report.total, 95, 'the displayed value rounds to 95.0 at one decimal');
  assert.equal(report.capped, false);
  assert.equal(report.coverage, 1);
});

test('C9 every item in a dimension is N/A with no whole-dimension N/A declaration: refuse to compute and point to whole-dimension N/A', () => {
  assert.throws(
    () => compute('bad/all-na-dimension.json'),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, /All .*N\/A/);
      assert.match(error.message, /whole-dimension N\/A/);
      assert.match(error.message, /E/);
      return true;
    },
  );
});

test('C1 same input same output: two computations are deeply equal', () => {
  assert.deepEqual(compute('evidence-full.json'), compute('evidence-full.json'));
});

test('C10 evidence validation: empty items / unknown dimension / missing dimension / N/A without a reason / out of range / non-integer / multiple modes at once', () => {
  expectEvidenceError({ items: {} }, /items/);
  expectEvidenceError({ items: { Z1: { score: 3 } } }, /Z1/);
  expectEvidenceError({ items: { A1: { score: 3 } } }, /Missing items for dimension B/);
  expectEvidenceError({ items: { K1: { na: true } } }, /K1[\s\S]*reason|reason[\s\S]*K1/);
  expectEvidenceError({ items: { A1: { score: 5 } } }, /A1[\s\S]*0 to 4|0 to 4[\s\S]*A1/);
  expectEvidenceError({ items: { A1: { score: 2.5 } } }, /integer/);
  expectEvidenceError({ items: { A1: { score: 3, na: true, reason: 'x' } } }, /at the same time/);
  expectEvidenceError({ items: { A1: { score: 3, unverified: true, reason: 'x' } } }, /at the same time/);
  expectEvidenceError({ items: { A1: { na: false, reason: 'x' } } }, /na/);
});

test('C10 evidence validation: unverified requires a reason; next must be a non-empty string', () => {
  expectEvidenceError({ items: { A1: { unverified: true } } }, /reason/);
  expectEvidenceError({ items: { A1: { unverified: true, reason: '   ' } } }, /reason/);
  expectEvidenceError({ items: { A1: { unverified: 'yes' } } }, /unverified/);
  expectEvidenceError({ items: { A1: { unverified: true, reason: '缺证', next: 3 } } }, /next/);
  expectEvidenceError({ items: { A1: { unverified: true, reason: '缺证', next: '' } } }, /next/);
  expectEvidenceError({ items: { A1: { unverified: true, reason: '缺证', na: true } } }, /at the same time/);
});

test('C10 evidence validation: whole-dimension N/A and items are mutually exclusive; whole-dimension N/A requires a reason; gate.hit must be a boolean', () => {
  const full = rawEvidence('evidence-full.json');

  full.dimensions = { K: { na: true, reason: '无多端' } };
  expectEvidenceError(full, /K[\s\S]*both|both[\s\S]*K/);

  const noReason = rawEvidence('evidence-dim-na.json');
  noReason.dimensions = { K: { na: true } };
  expectEvidenceError(noReason, /K[\s\S]*reason|reason[\s\S]*K/);

  const gate = rawEvidence('bad/gate-hit-not-boolean.json');
  expectEvidenceError(gate, /hit/);

  const version = rawEvidence('evidence-full.json');
  version.standard = { version: 10 };
  expectEvidenceError(version, /standard\.version/);

  expectEvidenceError(null, /object/);
});

test('C10 all dimension items are N/A with no whole-dimension declaration: refuse a total instead of silently returning 0', () => {
  const items: Record<string, { na: boolean; reason: string }> = {};
  for (const id of DIMENSION_IDS) items[`${id}1`] = { na: true, reason: '无此维度' };

  assert.throws(
    () => computeScore(standard(), parseEvidence({ items }), oneItemChecklist(), contentHashes()),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, /whole-dimension N\/A|all are/);
      return true;
    },
  );
});

test('C11 evidence ID outside the checklist: EvidenceError names the ID and the available range for that dimension', () => {
  const raw = rawEvidence('evidence-full.json');
  (raw.items as Record<string, unknown>).G5 = { score: 4 };

  assert.throws(
    () => computeScore(standard(), parseEvidence(raw), checklist(), contentHashes()),
    (error: unknown) => {
      if (!(error instanceof EvidenceError)) return false;
      assert.match(error.message, /G5/);
      assert.match(error.message, /checklist/);
      assert.match(error.message, /G1/);
      assert.match(error.message, /G4/);
      return true;
    },
  );
});

test('C12 sparse checklist: missing items count as 0 in the denominator; score drops and missing/provisional are correct', () => {
  const report = computeScore(
    standard(),
    evidence('evidence-full.json'),
    checklist('checklist-sparse.md'),
    contentHashes('standard.md', 'checklist-sparse.md'),
  );

  // Same 35 evidence items, denominator 51: weighted sum 62.916… → 62.9, D.
  assert.equal(report.total, 62.9);
  assert.equal(report.grade, 'D');
  assert.equal(report.coverage, 0.686);
  assert.equal(report.provisional, true);
  assert.equal(report.evidenceMissing, 0);
  assert.deepEqual(report.unverified, []);
  assert.equal(
    report.dimensions.reduce((sum, dimension) => sum + dimension.missing, 0),
    16,
  );

  assert.deepEqual(row(report, 'A'), {
    id: 'A',
    weight: 4,
    items: 3,
    na: 0,
    provided: 2,
    missing: 1,
    gained: 4,
    score: 33.3,
    weighted: 1.3,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 5,
    na: 0,
    provided: 4,
    missing: 1,
    gained: 16,
    score: 80,
    weighted: 16,
    status: 'scored',
  });
});

test('C13 whole-dimension N/A: the checklist denominator excludes the dimension, no missing is produced, weights normalize', () => {
  const report = computeScore(standard(), evidence('evidence-dim-na.json'), checklist(), contentHashes());

  assert.deepEqual(row(report, 'K'), {
    id: 'K',
    weight: 2,
    items: 2,
    na: 2,
    provided: 0,
    missing: 0,
    gained: 0,
    score: null,
    weighted: null,
    status: 'na',
  });
  assert.equal(report.total, 89.3);
  assert.equal(report.grade, 'A');
  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
  assert.equal(
    report.dimensions.reduce((sum, dimension) => sum + dimension.missing, 0),
    0,
  );
});

test('C14 item N/A: denominator = checklist items − N/A; missing items still follow the checklist', () => {
  const report = computeScore(standard(), evidence('evidence-na.json'), checklist(), contentHashes());

  assert.deepEqual(row(report, 'G'), {
    id: 'G',
    weight: 20,
    items: 4,
    na: 2,
    provided: 4,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 20,
    status: 'scored',
  });
  assert.deepEqual(row(report, 'I'), {
    id: 'I',
    weight: 7,
    items: 3,
    na: 1,
    provided: 3,
    missing: 0,
    gained: 8,
    score: 100,
    weighted: 7,
    status: 'scored',
  });
  assert.equal(report.total, 89.5);
  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
});

test('O1 evidence pointers count toward coverage: full evidence → coverage=1, provisional=false, evidenceMissing=0', () => {
  const report = compute('evidence-full.json');

  assert.equal(report.coverage, 1);
  assert.equal(report.provisional, false);
  assert.equal(report.evidenceMissing, 0);
  assert.deepEqual(report.unverified, []);
  assert.equal(report.total, 89.5);
});

test('O2 scored without evidence: coverage drops, provisional, evidenceMissing, total unchanged', () => {
  const report = compute('evidence-no-pointer.json');

  // A2, G4 and P2 have scores but no evidence pointers: 32 / 35 → 0.914.
  assert.equal(report.coverage, 0.914);
  assert.equal(report.provisional, true);
  assert.equal(report.evidenceMissing, 3);
  assert.deepEqual(report.unverified, []);
  // Total and dimension scores stay: a score without evidence still counts at its reported value.
  assert.equal(report.total, 89.5);
  assert.equal(report.grade, 'A');
  assert.equal(row(report, 'A').gained, 4);
  assert.equal(row(report, 'G').gained, 16);
  assert.equal(row(report, 'P').gained, 4);
});

test('O3 bad evidence type / na or unverified with evidence: EvidenceError names the item', () => {
  const cases: Array<[unknown, RegExp]> = [
    [{ items: { A1: { score: 2, evidence: 42 } } }, /A1[\s\S]*evidence|evidence[\s\S]*A1/],
    [{ items: { A1: { score: 2, evidence: '' } } }, /A1[\s\S]*evidence|evidence[\s\S]*A1/],
    [{ items: { A1: { score: 2, evidence: '   ' } } }, /A1[\s\S]*evidence|evidence[\s\S]*A1/],
    [
      { items: { A1: { na: true, reason: '无此能力', evidence: 'x' } } },
      /A1[\s\S]*evidence|evidence[\s\S]*A1/,
    ],
    [
      { items: { A1: { unverified: true, reason: '缺证', evidence: 'x' } } },
      /A1[\s\S]*evidence|evidence[\s\S]*A1/,
    ],
  ];
  for (const [value, pattern] of cases) expectEvidenceError(value, pattern);
});
