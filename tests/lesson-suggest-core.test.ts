import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  findLedgerDefect,
  lessonSuggestJson,
  parseLedger,
  rankLessonSuggestions,
  renderLessonSuggestionLines,
  suggestQueryWords,
} from '../src/core/lesson.ts';

function ledgerText(blocks: readonly string[]): string {
  return ['# 项目经验台账', '', ...blocks].join('\n');
}

function entryBlock(
  id: string,
  title: string,
  fields: {
    trigger?: string;
    conclusion?: string;
    evidence?: string;
    scope?: string;
  },
): string {
  return [
    `## ${id} · ${title}`,
    '- 状态：CANDIDATE',
    `- 触发信号：${fields.trigger ?? '无'}`,
    `- 一句话结论：${fields.conclusion ?? '无'}`,
    `- 证据：${fields.evidence ?? '无'}`,
    `- 适用范围：${fields.scope ?? '无'}`,
    '- 失效条件：无',
    '- 复核日期：2026-10-24',
    '- 内容哈希：000000000000',
  ].join('\n');
}

test('S-C1 查询词：role 原词；path 按 / \\ . 切分去重；tag 原文+空白/逗号切分；全部小写', () => {
  assert.deepEqual(suggestQueryWords({ role: 'BUILDER' }), {
    role: ['builder'],
    path: [],
    tag: [],
  });
  assert.deepEqual(suggestQueryWords({ path: 'src/core/./score.ts' }), {
    role: [],
    path: ['src', 'core', 'score', 'ts'],
    tag: [],
  });
  assert.deepEqual(suggestQueryWords({ path: 'src\\core\\builder' }), {
    role: [],
    path: ['src', 'core', 'builder'],
    tag: [],
  });
  assert.deepEqual(suggestQueryWords({ tag: '静默 失败,并发，幂等' }), {
    role: [],
    path: [],
    tag: ['静默 失败,并发，幂等', '静默', '失败', '并发', '幂等'],
  });
  assert.deepEqual(suggestQueryWords({ tag: '   ' }), { role: [], path: [], tag: [] });
  assert.deepEqual(suggestQueryWords({}), { role: [], path: [], tag: [] });
});

test('S-C2 文本只取 trigger/scope/conclusion；出现多次仍记 1 分；大小写不敏感', () => {
  const text = ledgerText([
    [
      '## L-001 · alpha alpha',
      '- 状态：CANDIDATE',
      '- 触发信号：alpha 触发 alpha',
      '- 一句话结论：alpha 结论 alpha',
      '- 证据：alpha 只出现在证据里不算',
      '- 适用范围：ALPHA 范围 ALPHA',
      '- 失效条件：无',
      '- 复核日期：2026-10-24',
      '- 内容哈希：111111111111',
    ].join('\n'),
    entryBlock('L-002', '证据词不进检索', {
      trigger: '无',
      conclusion: '无',
      evidence: 'beta',
      scope: '无',
    }),
  ]);
  const entries = parseLedger(text);

  const alpha = rankLessonSuggestions(entries, { tag: 'alpha' }, 3);
  assert.equal(alpha.length, 1);
  assert.equal(alpha[0]?.id, 'L-001');
  assert.equal(alpha[0]?.score, 1, '同一词出现多次也只记 1 分');
  assert.equal(alpha[0]?.hit, '标签 alpha');

  assert.deepEqual(
    rankLessonSuggestions(entries, { tag: 'beta' }, 3),
    [],
    '证据字段不参与检索',
  );
});

test('S-C3 命中原因：按 路径 → 角色 → 标签 分组，组内保持查询词顺序，score 去重', () => {
  const entries = parseLedger(
    ledgerText([
      entryBlock('L-002', '静默失败', {
        trigger: 'builder 修改 src/core/score.ts 时静默失败',
        conclusion: '静默失败必须显式报错',
        scope: 'src/core 目录与 builder 角色',
      }),
    ]),
  );

  const all = rankLessonSuggestions(
    entries,
    { role: 'builder', path: 'src/core/score.ts', tag: '静默' },
    3,
  );
  assert.equal(all[0]?.score, 6);
  assert.equal(all[0]?.hit, '路径 src、core、score、ts；角色 builder；标签 静默');

  // 同一词同时出现在 path 与 tag：分组各展示一次，但 score 只记一次。
  const overlap = rankLessonSuggestions(entries, { path: 'src/core', tag: 'src' }, 3);
  assert.equal(overlap[0]?.score, 2);
  assert.equal(overlap[0]?.hit, '路径 src、core；标签 src');
});

test('S-C4 排序：score 降序，同分按数字 ID 升序；limit 截断', () => {
  const text = ledgerText([
    entryBlock('L-010', '两个词', { trigger: 'src core' }),
    entryBlock('L-002', '一个词', { trigger: 'src' }),
    entryBlock('L-003', '另一个词', { trigger: 'core' }),
  ]);
  const entries = parseLedger(text);

  const ranked = rankLessonSuggestions(entries, { path: 'src/core' }, 3);
  assert.deepEqual(
    ranked.map((item) => [item.id, item.score]),
    [
      ['L-010', 2],
      ['L-002', 1],
      ['L-003', 1],
    ],
  );
  assert.deepEqual(
    rankLessonSuggestions(entries, { path: 'src/core' }, 2).map((item) => item.id),
    ['L-010', 'L-002'],
  );

  // 同分时按数字 ID：L-002 应排在 L-010 前（按字符串排序会反过来）。
  const tieText = ledgerText([
    entryBlock('L-010', 'delta', { trigger: 'delta' }),
    entryBlock('L-002', 'delta', { trigger: 'delta' }),
  ]);
  assert.deepEqual(
    rankLessonSuggestions(parseLedger(tieText), { role: 'delta' }, 3).map((item) => item.id),
    ['L-002', 'L-010'],
  );
});

test('S-C5 JSON 与人类可读行形状固定', () => {
  const suggestion = {
    id: 'L-002',
    conclusion: '静默失败必须显式报错',
    scope: 'src/core',
    hit: '路径 src、core；角色 builder',
    score: 3,
  };
  assert.deepEqual(renderLessonSuggestionLines(suggestion), [
    'L-002  分数 3  静默失败必须显式报错',
    '  命中：路径 src、core；角色 builder',
  ]);
  assert.deepEqual(lessonSuggestJson([suggestion], 3), {
    schemaVersion: 1,
    entries: [suggestion],
    limit: 3,
  });
  assert.deepEqual(lessonSuggestJson([], 1), { schemaVersion: 1, entries: [], limit: 1 });
});

test('S-C6 台账可用性：正常/仅标题/空白可用；垃圾文本/重复 ID/NUL 判损坏', () => {
  const normal = ledgerText([entryBlock('L-001', '结论一', { trigger: '触发一' })]);
  assert.equal(findLedgerDefect(normal), undefined);
  assert.equal(findLedgerDefect(''), undefined);
  assert.equal(findLedgerDefect('  \n\n'), undefined);
  assert.equal(findLedgerDefect('# 项目经验台账\n\n暂无条目。\n'), undefined);
  assert.equal(
    findLedgerDefect('\uFEFF# 项目经验台账\n\n## L-001 · 结论一\n- 触发信号：触发一\n'),
    undefined,
    'BOM 不算损坏',
  );

  assert.match(findLedgerDefect('这不是台账，只是一段损坏文本。') ?? '', /台账标题/);

  const duplicate = ledgerText([
    entryBlock('L-001', '结论一', { trigger: '触发一' }),
    entryBlock('L-001', '结论二', { trigger: '触发二' }),
  ]);
  assert.match(findLedgerDefect(duplicate) ?? '', /重复/);

  assert.match(findLedgerDefect('# 项目经验台账\n\n\0\n') ?? '', /NUL/);
});
