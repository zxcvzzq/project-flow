import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIMENSION_IDS } from '../src/core/standard.ts';
import {
  CHECKLIST_RELATIVE_PATH,
  ChecklistParseError,
  parseChecklist,
} from '../src/core/checklist.ts';
import type { Checklist } from '../src/core/checklist.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'tests/fixtures/score');

function fixture(name: string): string {
  return readFileSync(join(FIXTURES, name), 'utf8');
}

function parseFixture(name: string): Checklist {
  return parseChecklist(fixture(name));
}

function singleItemChecklist(extra = ''): string {
  const lines: string[] = ['# 清单夹具', '', '## 0. 怎么用', '- **A1 假条目**', '', extra];
  for (const dimension of DIMENSION_IDS) {
    lines.push(`## ${dimension}. 维度 ${dimension}`, '');
    lines.push(`- **${dimension}1 条目 ${dimension}1** 判据。`, '');
  }
  lines.push('## 附录 1', '- **A99 附录里的假条目**', '- **P99 附录里的假条目**');
  return lines.join('\r\n');
}

function expectParseError(text: string, pattern: RegExp): void {
  assert.throws(
    () => parseChecklist(text),
    (error: unknown) => {
      if (!(error instanceof ChecklistParseError)) return false;
      assert.match(error.message, pattern);
      return true;
    },
  );
}

test('CL1 解析标准清单：16 维顺序、每维 ID 列表/条数与总条数', () => {
  const checklist = parseFixture('checklist.md');

  assert.equal(CHECKLIST_RELATIVE_PATH, '07-基准/基准-软件工程审计清单-v1.0.md');
  assert.deepEqual(
    checklist.dimensions.map((dimension) => dimension.id),
    [...DIMENSION_IDS],
  );
  assert.equal(checklist.totalItems, 35);
  assert.deepEqual(checklist.itemIds.slice(0, 4), ['A1', 'A2', 'B1', 'B2']);

  const expected: Record<string, string[]> = {
    A: ['A1', 'A2'],
    B: ['B1', 'B2'],
    C: ['C1', 'C2'],
    D: ['D1', 'D2'],
    E: ['E1', 'E2'],
    F: ['F1', 'F2'],
    G: ['G1', 'G2', 'G3', 'G4'],
    H: ['H1', 'H2'],
    I: ['I1', 'I2', 'I3'],
    J: ['J1', 'J2'],
    K: ['K1', 'K2'],
    L: ['L1', 'L2'],
    M: ['M1', 'M2'],
    N: ['N1', 'N2'],
    O: ['O1', 'O2'],
    P: ['P1', 'P2'],
  };
  for (const dimension of checklist.dimensions) {
    assert.deepEqual(dimension.itemIds, expected[dimension.id], dimension.id);
  }
});

test('CL2 只认 A—P 十六节：其它章节/附录里的加粗行不计入，兼容 CRLF', () => {
  const checklist = parseChecklist(singleItemChecklist());

  assert.equal(checklist.dimensions.length, 16);
  assert.equal(checklist.totalItems, 16);
  assert.deepEqual(checklist.itemIds, DIMENSION_IDS.map((dimension) => `${dimension}1`));
  assert.deepEqual(checklist.dimensions[0]?.itemIds, ['A1']);
});

test('CL3 坏清单：缺维 → ChecklistParseError 且点名维度/16 维', () => {
  expectParseError(fixture('checklist-bad/missing-dimension.md'), /P|16/);
});

test('CL3 坏清单：重复 ID / 前缀与所在节不一致 / 空维 / 无法解析的条目行', () => {
  expectParseError(fixture('checklist-bad/duplicate.md'), /重复/);
  expectParseError(fixture('checklist-bad/prefix-wrong.md'), /前缀|维度|B3/);
  expectParseError(fixture('checklist-bad/empty-dimension.md'), /P|至少|条/);
  expectParseError(fixture('checklist-bad/malformed-item.md'), /行|解析|条目/);
});

test('CL3 坏清单：完全没有 A—P 节 → ChecklistParseError', () => {
  expectParseError('# 空清单\n\n没有条目。\n', /16|缺少/);
});

test('CL4 纯函数：同一输入两次解析结果深相等', () => {
  assert.deepEqual(parseFixture('checklist.md'), parseFixture('checklist.md'));
});

test('CL4 每维条数独立：稀疏夹具每维恰好多一条', () => {
  const base = parseFixture('checklist.md');
  const sparse = parseFixture('checklist-sparse.md');

  for (const dimension of sparse.dimensions) {
    const baseDimension = base.dimensions.find((item) => item.id === dimension.id);
    assert.ok(baseDimension);
    assert.equal(dimension.itemIds.length, baseDimension.itemIds.length + 1);
    for (const id of baseDimension.itemIds) {
      assert.ok(dimension.itemIds.includes(id), `${dimension.id} 缺少 ${id}`);
    }
  }
  assert.equal(sparse.totalItems, 51);
});
