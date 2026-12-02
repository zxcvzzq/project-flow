import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DIMENSION_IDS,
  StandardParseError,
  gradeFor,
  parseStandard,
} from '../src/core/standard.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'tests/fixtures/score');

function standardText(name = 'standard.md'): string {
  return readFileSync(join(FIXTURES, name), 'utf8');
}

function expectParseError(text: string, pattern: RegExp): void {
  assert.throws(
    () => parseStandard(text),
    (error: unknown) => {
      if (!(error instanceof StandardParseError)) return false;
      assert.match(error.message, pattern);
      return true;
    },
  );
}

/** Normalized grade ranges: min is inclusive; max depends on maxInclusive. */
function normalizedGrades(name: string): Array<[string, number, number, boolean]> {
  return parseStandard(standardText(name)).grades.map((grade) => [
    grade.grade,
    grade.min,
    grade.max,
    grade.maxInclusive,
  ]);
}

const V11_GRADES: Array<[string, number, number, boolean]> = [
  ['A+', 95, 100, true],
  ['A', 88, 95, false],
  ['B', 78, 88, false],
  ['C', 68, 78, false],
  ['D', 0, 68, false],
];

test('S1 parses the v1.1 standard: version, 16-dimension weights, grade table, cap 67.9', () => {
  const standard = parseStandard(standardText());

  assert.equal(standard.version, 'v1.1');
  assert.equal(standard.capValue, 67.9);
  assert.equal(standard.dimensions.length, 16);
  assert.deepEqual(
    standard.dimensions.map((dimension) => dimension.id),
    [...DIMENSION_IDS],
  );

  const byId = new Map(standard.dimensions.map((dimension) => [dimension.id, dimension]));
  assert.deepEqual(byId.get('A'), { id: 'A', name: '需求与契约', weight: 4 });
  assert.deepEqual(byId.get('G'), { id: 'G', name: '安全', weight: 20 });
  assert.deepEqual(byId.get('P'), { id: 'P', name: '工程流程', weight: 1 });
  assert.equal(
    standard.dimensions.reduce((sum, dimension) => sum + dimension.weight, 0),
    100,
  );
});

test('S1b v1.1 grade table: the total-score header row is skipped and four notations normalize to contiguous ranges', () => {
  const standard = parseStandard(standardText('standard-v1.1.md'));

  assert.equal(standard.grades.length, 5, 'the header row must not become a grade row');
  assert.ok(
    !standard.grades.some((grade) => grade.grade.includes('总分')),
    'the total-score header must not parse as a grade',
  );
  assert.deepEqual(
    standard.grades.map((grade) => [grade.grade, grade.min, grade.max, grade.maxInclusive]),
    V11_GRADES,
  );
});

test('S1c starter-kit docs/kit snapshot (v1.1) still parses: the real document structure is compatible', () => {
  const path = join(ROOT, 'docs/kit/07-基准/基准-软件工程质量标准-v1.0.md');
  const standard = parseStandard(readFileSync(path, 'utf8'));

  assert.equal(standard.version, 'v1.1');
  assert.equal(standard.capValue, 67.9);
  assert.equal(standard.dimensions.length, 16);
  assert.equal(
    standard.dimensions.reduce((sum, dimension) => sum + dimension.weight, 0),
    100,
  );
  assert.equal(gradeFor(standard, 95), 'A+');
  assert.equal(gradeFor(standard, 67.9), 'D');
});

test('S2 v1.0 legacy format regression: 95—100 / < 68 / bold full-score band / integer cap 69 still parse', () => {
  const standard = parseStandard(standardText('standard-v1.0.md'));

  assert.equal(standard.version, 'v1.0');
  assert.equal(standard.capValue, 69);
  assert.equal(standard.dimensions.length, 16);
  assert.deepEqual(
    standard.grades.map((grade) => [grade.grade, grade.min, grade.max, grade.maxInclusive]),
    V11_GRADES,
  );
  // In the v1.0 table the old 69-point cap still grades C; only v1.1 changed it to 67.9 (D).
  assert.equal(gradeFor(standard, 69), 'C');
  assert.equal(gradeFor(standard, 67.9), 'D');
});

test('S2b four grade notations (≤…≤ / ≤…< / score < / — & <) normalize to identical ranges', () => {
  assert.deepEqual(normalizedGrades('standard-v1.1.md'), V11_GRADES);
  assert.deepEqual(normalizedGrades('standard-v1.0.md'), V11_GRADES);
});

test('S3 v1.1 grade boundaries: 95 / 88 / 78 / 68 and below, including unrounded decimals', () => {
  const standard = parseStandard(standardText());

  assert.equal(gradeFor(standard, 100), 'A+');
  assert.equal(gradeFor(standard, 95), 'A+');
  assert.equal(gradeFor(standard, 94.999), 'A');
  assert.equal(gradeFor(standard, 94.96), 'A');
  assert.equal(gradeFor(standard, 94.9), 'A');
  assert.equal(gradeFor(standard, 88), 'A');
  assert.equal(gradeFor(standard, 87.999), 'B');
  assert.equal(gradeFor(standard, 87.9), 'B');
  assert.equal(gradeFor(standard, 78), 'B');
  assert.equal(gradeFor(standard, 77.9), 'C');
  assert.equal(gradeFor(standard, 68), 'C');
  assert.equal(gradeFor(standard, 67.94), 'D');
  assert.equal(gradeFor(standard, 67.9), 'D');
  assert.equal(gradeFor(standard, 0), 'D');
});

test('F13 normal grade table: min/max/maxInclusive are preserved and continuously cover 0—100', () => {
  const standard = parseStandard(standardText());

  assert.deepEqual(
    standard.grades.map((grade) => [grade.grade, grade.min, grade.max, grade.maxInclusive]),
    V11_GRADES,
  );
});

test('F13 grade-range gap (88 ≤ score < 90): parsing fails instead of silently producing a score', () => {
  const text = standardText().replace('| 88 ≤ 分数 < 95 | A |', '| 90 ≤ 分数 < 95 | A |');
  expectParseError(text, /gap/);
});

test('F13 overlapping grade ranges (A extends to 96): parsing fails', () => {
  const text = standardText().replace('| 88 ≤ 分数 < 95 | A |', '| 88 ≤ 分数 < 96 | A |');
  expectParseError(text, /overlap/);
});

test('F13 missing top range (no 95 ≤ score ≤ 100): the highest range stops below 100, parsing fails', () => {
  const text = standardText()
    .split('\n')
    .filter((line) => !line.startsWith('| 95 ≤ 分数 ≤ 100 |'))
    .join('\n');
  expectParseError(text, /highest|100/);
});

test('F13 missing bottom range (no score < 68): the lowest range does not start at 0, parsing fails', () => {
  const text = standardText()
    .split('\n')
    .filter((line) => !line.startsWith('| 分数 < 68 |'))
    .join('\n');
  expectParseError(text, /lowest|0/);
});

test('F13 non-top range written as closed (88 ≤ score ≤ 94): parsing fails, avoiding a 94—95 gap', () => {
  const text = standardText().replace('| 88 ≤ 分数 < 95 | A |', '| 88 ≤ 分数 ≤ 94 | A |');
  expectParseError(text, /upper bound|highest|continuous/);
});

test('S9 weights do not sum to 100: parsing fails and reports the actual sum', () => {
  expectParseError(standardText('bad/standard-weight-sum.md'), /99/);
});

test('S9 missing dimension (only 15 rows): parsing fails naming the missing dimension', () => {
  expectParseError(standardText('bad/standard-missing-dimension.md'), /P/);
});

test('S9 duplicate dimension: parsing fails naming the duplicate', () => {
  const text = standardText().replace('| D 代码质量 | 3 |', '| A 代码质量 | 3 |');
  expectParseError(text, /duplicated/);
});

test('S9 missing the 1.3 weight table: parsing fails', () => {
  const text = standardText().replace('### 1.3 权重（合计 100）', '### 1.3 占比');
  expectParseError(text, /1\.3|weight table/);
});

test('S9 missing the 1.4 grade table: parsing fails', () => {
  const text = standardText().replace('### 1.4 等级', '### 1.4 分级');
  expectParseError(text, /1\.4|grade/);
});

test('S9 missing the cap: parsing fails', () => {
  expectParseError(standardText('bad/standard-no-cap.md'), /cap/i);
});

test('S9 heading has no vX.Y: parsing fails', () => {
  const text = standardText().replace('# 测试质量标准 v1.1', '# 测试质量标准');
  expectParseError(text, /version/);
});

test('S9 weight is not an integer: parsing fails', () => {
  const text = standardText().replace('| G 安全 | 20 |', '| G 安全 | 二十 |');
  expectParseError(text, /weight/);
});

test('S9 cap value out of range: parsing fails', () => {
  const text = standardText().replace('总分封顶 67.9', '总分封顶 167.9');
  expectParseError(text, /Cap value/);
});
