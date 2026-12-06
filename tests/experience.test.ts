/**
 * Unit tests for the PE1/PE2 shared experience criteria.
 *
 * Pure functions only: `hasExperienceRecord` converges the brief/check-return
 * "was the library searched" criterion; `isNoDiscoveryContent` /
 * `missingDiscoveryFields` converge the check-return warning and the six-field
 * `lesson add` intake format.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasExperienceClosure,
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

/** Build a six-field "- field: value" text; a single field value can be overridden. */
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

test('hasExperienceRecord: missing, non-object, empty arrays and blank note all count as no record', () => {
  const cases: Array<{ name: string; value: unknown }> = [
    { name: 'undefined', value: undefined },
    { name: 'null', value: null },
    { name: 'string', value: 'candidates: L-001' },
    { name: 'number', value: 0 },
    { name: 'boolean', value: false },
    { name: 'array', value: [{ id: 'L-001' }] },
    { name: 'empty object', value: {} },
    { name: 'three empty arrays', value: { candidates: [], rejected: [], added: [] } },
    { name: 'empty note', value: { note: '' } },
    { name: 'blank note', value: { note: ' \n\t ' } },
    { name: 'note is not a string', value: { note: 123 } },
    { name: 'candidates is not an array', value: { candidates: { id: 'L-001' } } },
    { name: 'empty arrays + empty note', value: { candidates: [], note: '' } },
  ];

  for (const item of cases) {
    assert.equal(hasExperienceRecord(item.value), false, item.name);
  }
});

test('hasExperienceRecord: any non-empty candidates/rejected/added or non-blank note counts as a record', () => {
  const cases: Array<{ name: string; value: unknown }> = [
    { name: 'candidates', value: { candidates: [{ id: 'L-001' }] } },
    { name: 'rejected', value: { rejected: [{ id: 'L-007', reason: '误命中' }] } },
    { name: 'added', value: { added: [{ id: 'L-020', reason: '新增' }] } },
    { name: 'note', value: { note: '项目库无命中；通用库无命中。' } },
    { name: 'note with surrounding whitespace', value: { note: '  检索结论  ' } },
    {
      name: 'candidates empty but rejected non-empty',
      value: { candidates: [], rejected: [{}], added: [] },
    },
    {
      name: 'note empty but added non-empty',
      value: { note: '', added: [{ id: 'L-020' }] },
    },
  ];

  for (const item of cases) {
    assert.equal(hasExperienceRecord(item.value), true, item.name);
  }
});

test('hasExperienceRecord: brief parse output and check-return raw JSON share one criterion', () => {
  const raw = JSON.parse(
    JSON.stringify({
      note: '项目库命中 L-001；通用库无命中。',
      candidates: [{ id: 'L-001' }],
      rejected: [],
      added: [],
    }),
  ) as unknown;
  // The brief-parsed object has the same shape (fields trimmed); pass an equivalent input explicitly to prove both entry points can share one criterion.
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

test('isNoDiscoveryContent: Chinese no-op placeholders (bare/suffixed forms, with punctuation and list markers) count as "no new discovery"', () => {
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

test('isNoDiscoveryContent: English none/no new/no additions are not the documented no-op tokens', () => {
  for (const content of ['none', 'no new', 'no additions']) {
    assert.equal(isNoDiscoveryContent(content), false, JSON.stringify(content));
  }
});

test('isNoDiscoveryContent: six fields, numbered lists, multiple lines and empty content do not count as "no new discovery"', () => {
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

test('missingDiscoveryFields: all six fields present (English colon/reordered/duplicate field takes the first non-empty) returns an empty array', () => {
  assert.deepEqual(missingDiscoveryFields(sixFieldLines()), []);

  const englishColons = sixFieldLines().replace(/：/g, ':');
  assert.deepEqual(missingDiscoveryFields(englishColons), []);

  const reordered = sixFieldLines().split('\n').reverse().join('\n');
  assert.deepEqual(missingDiscoveryFields(reordered), []);

  const duplicateFirstBlank = `${sixFieldLines().replace('- 触发信号：两个入口各写一份判据', '- 触发信号：')}
- 触发信号：两个入口各写一份判据`;
  assert.deepEqual(missingDiscoveryFields(duplicateFirstBlank), []);
});

test('missingDiscoveryFields: missing fields or empty values are returned in fixed order', () => {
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

test('missingDiscoveryFields: numbered lists, no list marker and non-six-field lines are not "- field" format', () => {
  const numbered = SIX_FIELDS.map((field, index) => `${index + 1}. ${field}：值`).join('\n');
  assert.deepEqual(missingDiscoveryFields(numbered), [...SIX_FIELDS]);

  const plain = SIX_FIELDS.map((field) => `${field}：值`).join('\n');
  assert.deepEqual(missingDiscoveryFields(plain), [...SIX_FIELDS]);

  const prose = '本次发现：修复了一个判据漂移问题，但没有按六字段写。';
  assert.deepEqual(missingDiscoveryFields(prose), [...SIX_FIELDS]);
});

test('hasExperienceClosure: a same-line disposition accepts an ID followed by Han text (F-02)', () => {
  for (const content of [
    '- 采纳 L-001的做法。',
    '- 采纳 L-001的做法',
    '- 未采纳 L-002的提议：理由。',
    '- 采纳 L-001：用同一夹具核对两个入口。',
  ]) {
    assert.equal(hasExperienceClosure(content), true, content);
  }
});

test('hasExperienceClosure: leading dirty words, bare prefixes and action/ID split across lines stay open', () => {
  for (const content of [
    '- 采纳 NULL-001：脏词子串。',
    '- 采纳 XL-001：前置字母。',
    '- 采纳 L-：裸前缀。',
    '- 采纳：先记动作。\nL-001',
    '- 采纳：先记动作。\n\n- L-001',
    '- 采纳：无来源记录。',
    '- L-001：只有来源。',
    '本次顺手整理了两处注释。',
    '无',
  ]) {
    assert.equal(hasExperienceClosure(content), false, JSON.stringify(content));
  }
});
