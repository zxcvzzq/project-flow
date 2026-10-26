/**
 * PE1/PE2 共享经验判据的单元测试。
 *
 * 只测纯函数：`hasExperienceRecord` 收敛 brief/check-return 的“是否查过库”判据；
 * `isNoDiscoveryContent` / `missingDiscoveryFields` 收敛 check-return warning
 * 与 `lesson add` 六字段收录格式的判据。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasExperienceRecord,
  isNoDiscoveryContent,
  missingDiscoveryFields,
} from '../src/core/experience.ts';

const SIX_FIELDS = [
  '触发信号',
  '一句话结论',
  '证据',
  '适用范围',
  '失效条件',
  '复核日期',
] as const;

/** 生成一份六字段 `- 字段：值` 文本；可覆盖单个字段的值。 */
function sixFieldLines(
  overrides: Partial<Record<(typeof SIX_FIELDS)[number], string>> = {},
): string {
  const values: Record<string, string> = {
    触发信号: '两个入口各写一份判据',
    一句话结论: '判据抽成共享纯函数，两个入口调用同一份',
    证据: 'tests/experience.test.ts',
    适用范围: '跨入口复用的判定',
    失效条件: '两个入口不再共享同一输入口径',
    复核日期: '2026-11-26',
    ...overrides,
  };
  return SIX_FIELDS.map((field) => `- ${field}：${values[field]}`).join('\n');
}

test('hasExperienceRecord：缺失、非对象、空数组、空白 note 都算没有记录', () => {
  const cases: Array<{ name: string; value: unknown }> = [
    { name: 'undefined', value: undefined },
    { name: 'null', value: null },
    { name: '字符串', value: 'candidates: L-001' },
    { name: '数字', value: 0 },
    { name: '布尔', value: false },
    { name: '数组', value: [{ id: 'L-001' }] },
    { name: '空对象', value: {} },
    { name: '三个空数组', value: { candidates: [], rejected: [], added: [] } },
    { name: '空 note', value: { note: '' } },
    { name: '空白 note', value: { note: ' \n\t ' } },
    { name: 'note 非字符串', value: { note: 123 } },
    { name: 'candidates 非数组', value: { candidates: { id: 'L-001' } } },
    { name: '空数组 + 空 note', value: { candidates: [], note: '' } },
  ];

  for (const item of cases) {
    assert.equal(hasExperienceRecord(item.value), false, item.name);
  }
});

test('hasExperienceRecord：candidates/rejected/added 任一非空或 note 非空白即算有记录', () => {
  const cases: Array<{ name: string; value: unknown }> = [
    { name: 'candidates', value: { candidates: [{ id: 'L-001' }] } },
    { name: 'rejected', value: { rejected: [{ id: 'L-007', reason: '误命中' }] } },
    { name: 'added', value: { added: [{ id: 'L-020', reason: '新增' }] } },
    { name: 'note', value: { note: '项目库无命中；通用库无命中。' } },
    { name: 'note 前后有空白', value: { note: '  检索结论  ' } },
    {
      name: 'candidates 空但 rejected 非空',
      value: { candidates: [], rejected: [{}], added: [] },
    },
    {
      name: 'note 空但 added 非空',
      value: { note: '', added: [{ id: 'L-020' }] },
    },
  ];

  for (const item of cases) {
    assert.equal(hasExperienceRecord(item.value), true, item.name);
  }
});

test('hasExperienceRecord：brief 解析结果与 check-return 原始 JSON 用同一判据', () => {
  const raw = JSON.parse(
    JSON.stringify({
      note: '项目库命中 L-001；通用库无命中。',
      candidates: [{ id: 'L-001' }],
      rejected: [],
      added: [],
    }),
  ) as unknown;
  // brief 解析后的对象结构相同（字段已 trim），这里显式给一份等价输入，证明两条入口可共用。
  const parsedByBrief = {
    note: '项目库命中 L-001；通用库无命中。',
    candidates: [{ id: 'L-001' }],
    rejected: [],
    added: [],
  };

  assert.equal(hasExperienceRecord(raw), true);
  assert.equal(hasExperienceRecord(parsedByBrief), true);

  const emptyRaw = JSON.parse('{"candidates":[],"note":"   "}') as unknown;
  assert.equal(hasExperienceRecord(emptyRaw), false);
  assert.equal(hasExperienceRecord({ candidates: [], note: '   ' }), false);
});

test('isNoDiscoveryContent：无/无新增/无新增经验（含标点与列表符号）算“无新增”', () => {
  const cases = [
    '无',
    '无。',
    '无\n',
    '  无  ',
    '- 无',
    '无新增',
    '无新增。',
    '无新增经验',
    '- 无新增经验。',
    '无新增经验/知识/规则。',
  ];

  for (const content of cases) {
    assert.equal(isNoDiscoveryContent(content), true, JSON.stringify(content));
  }
});

test('isNoDiscoveryContent：六字段、编号列表、多行与空内容都不算“无新增”', () => {
  const cases = [
    sixFieldLines(),
    ['1. 触发信号：x', '2. 一句话结论：y'].join('\n'),
    '无\n无新增',
    '',
    '本次没有新增。',
  ];

  for (const content of cases) {
    assert.equal(isNoDiscoveryContent(content), false, JSON.stringify(content));
  }
});

test('missingDiscoveryFields：六字段齐全（英文冒号/乱序/重复字段取首个非空）返回空数组', () => {
  assert.deepEqual(missingDiscoveryFields(sixFieldLines()), []);

  const englishColons = sixFieldLines().replace(/：/g, ':');
  assert.deepEqual(missingDiscoveryFields(englishColons), []);

  const reordered = sixFieldLines().split('\n').reverse().join('\n');
  assert.deepEqual(missingDiscoveryFields(reordered), []);

  const duplicateFirstBlank = `${sixFieldLines().replace('- 触发信号：两个入口各写一份判据', '- 触发信号：')}
- 触发信号：两个入口各写一份判据`;
  assert.deepEqual(missingDiscoveryFields(duplicateFirstBlank), []);
});

test('missingDiscoveryFields：缺字段或空值按固定顺序返回缺失字段', () => {
  const withoutReviewDate = sixFieldLines()
    .split('\n')
    .filter((line) => !line.startsWith('- 复核日期'))
    .join('\n');
  assert.deepEqual(missingDiscoveryFields(withoutReviewDate), ['复核日期']);

  assert.deepEqual(missingDiscoveryFields(sixFieldLines({ 证据: ' ' })), ['证据']);

  const withoutLastTwo = sixFieldLines()
    .split('\n')
    .filter((line) => !line.startsWith('- 失效条件') && !line.startsWith('- 复核日期'))
    .join('\n');
  assert.deepEqual(missingDiscoveryFields(withoutLastTwo), ['失效条件', '复核日期']);
});

test('missingDiscoveryFields：编号列表、无列表符号、非六字段行都不算 - 字段格式', () => {
  const numbered = SIX_FIELDS.map((field, index) => `${index + 1}. ${field}：值`).join('\n');
  assert.deepEqual(missingDiscoveryFields(numbered), [...SIX_FIELDS]);

  const plain = SIX_FIELDS.map((field) => `${field}：值`).join('\n');
  assert.deepEqual(missingDiscoveryFields(plain), [...SIX_FIELDS]);

  const prose = '本次发现：修复了一个判据漂移问题，但没有按六字段写。';
  assert.deepEqual(missingDiscoveryFields(prose), [...SIX_FIELDS]);
});
