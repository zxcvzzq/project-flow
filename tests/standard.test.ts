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

/** 统一后的等级区间：min 含、max 按 maxInclusive 决定是否含。 */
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

test('S1 解析 v1.1 标准：版本、16 维权重、等级表、封顶 67.9', () => {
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

test('S1b v1.1 等级表：表头“总分（未取整）”被跳过，四种写法归一为连续区间', () => {
  const standard = parseStandard(standardText('standard-v1.1.md'));

  assert.equal(standard.grades.length, 5, '表头不能当作等级行');
  assert.ok(
    !standard.grades.some((grade) => grade.grade.includes('总分')),
    '不能把“总分（未取整）”解析成等级',
  );
  assert.deepEqual(
    standard.grades.map((grade) => [grade.grade, grade.min, grade.max, grade.maxInclusive]),
    V11_GRADES,
  );
});

test('S1c 启动包 docs/kit 快照（v1.1）仍可解析：真实文档结构兼容', () => {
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

test('S2 v1.0 旧格式回归：95—100 / < 68 / **A+ 满分档** / 整数封顶 69 仍可解析', () => {
  const standard = parseStandard(standardText('standard-v1.0.md'));

  assert.equal(standard.version, 'v1.0');
  assert.equal(standard.capValue, 69);
  assert.equal(standard.dimensions.length, 16);
  assert.deepEqual(
    standard.grades.map((grade) => [grade.grade, grade.min, grade.max, grade.maxInclusive]),
    V11_GRADES,
  );
  // 旧报告的 69 分封顶按 v1.0 表仍判 C；v1.1 才改为 67.9（D）。
  assert.equal(gradeFor(standard, 69), 'C');
  assert.equal(gradeFor(standard, 67.9), 'D');
});

test('S2b 四种等级写法（≤…≤ / ≤…< / 分数 < / — & <）归一后完全一致', () => {
  assert.deepEqual(normalizedGrades('standard-v1.1.md'), V11_GRADES);
  assert.deepEqual(normalizedGrades('standard-v1.0.md'), V11_GRADES);
});

test('S3 v1.1 等级边界：95 / 88 / 78 / 68 及以下，含未取整小数', () => {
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

test('F13 正常等级表：min/max/maxInclusive 保存且连续覆盖 0—100', () => {
  const standard = parseStandard(standardText());

  assert.deepEqual(
    standard.grades.map((grade) => [grade.grade, grade.min, grade.max, grade.maxInclusive]),
    V11_GRADES,
  );
});

test('F13 等级区间空洞（88 ≤ 分数 < 90）：解析失败，不静默出分', () => {
  const text = standardText().replace('| 88 ≤ 分数 < 95 | A |', '| 90 ≤ 分数 < 95 | A |');
  expectParseError(text, /空洞/);
});

test('F13 等级区间重叠（A 覆盖到 96）：解析失败', () => {
  const text = standardText().replace('| 88 ≤ 分数 < 95 | A |', '| 88 ≤ 分数 < 96 | A |');
  expectParseError(text, /重叠/);
});

test('F13 缺头（没有 95 ≤ 分数 ≤ 100）：最高段不到 100，解析失败', () => {
  const text = standardText()
    .split('\n')
    .filter((line) => !line.startsWith('| 95 ≤ 分数 ≤ 100 |'))
    .join('\n');
  expectParseError(text, /最高段|100/);
});

test('F13 缺尾（没有 分数 < 68）：最低段不从 0 开始，解析失败', () => {
  const text = standardText()
    .split('\n')
    .filter((line) => !line.startsWith('| 分数 < 68 |'))
    .join('\n');
  expectParseError(text, /最低段|0 分/);
});

test('F13 非最高段写成闭区间（88 ≤ 分数 ≤ 94）：解析失败，避免 94—95 空洞', () => {
  const text = standardText().replace('| 88 ≤ 分数 < 95 | A |', '| 88 ≤ 分数 ≤ 94 | A |');
  expectParseError(text, /上界|最高段|连续/);
});

test('S9 权重和不是 100：解析失败并报实际和', () => {
  expectParseError(standardText('bad/standard-weight-sum.md'), /99/);
});

test('S9 缺少维度（只有 15 行）：解析失败并点名缺失维度', () => {
  expectParseError(standardText('bad/standard-missing-dimension.md'), /P/);
});

test('S9 维度重复：解析失败并点名重复维度', () => {
  const text = standardText().replace('| D 代码质量 | 3 |', '| A 代码质量 | 3 |');
  expectParseError(text, /重复/);
});

test('S9 缺少 1.3 权重表：解析失败', () => {
  const text = standardText().replace('### 1.3 权重（合计 100）', '### 1.3 占比');
  expectParseError(text, /1\.3|权重表/);
});

test('S9 缺少 1.4 等级表：解析失败', () => {
  const text = standardText().replace('### 1.4 等级', '### 1.4 分级');
  expectParseError(text, /1\.4|等级/);
});

test('S9 缺少封顶：解析失败', () => {
  expectParseError(standardText('bad/standard-no-cap.md'), /封顶/);
});

test('S9 标题里没有 vX.Y：解析失败', () => {
  const text = standardText().replace('# 测试质量标准 v1.1', '# 测试质量标准');
  expectParseError(text, /版本/);
});

test('S9 权重不是整数：解析失败', () => {
  const text = standardText().replace('| G 安全 | 20 |', '| G 安全 | 二十 |');
  expectParseError(text, /权重/);
});

test('S9 封顶值越界：解析失败', () => {
  const text = standardText().replace('总分封顶 67.9', '总分封顶 167.9');
  expectParseError(text, /封顶值/);
});
