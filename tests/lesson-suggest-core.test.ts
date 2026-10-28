import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  findLedgerDefect,
  lessonSuggestJson,
  mergeLessonSuggestions,
  mergeSuggestionGroups,
  nextLessonId,
  parseKitExperienceTable,
  parseLedger,
  rankKitSuggestions,
  rankLessonSuggestions,
  renderLessonSuggestionLines,
  suggestQueryWords,
} from '../src/core/lesson.ts';
import type { LessonSuggestion } from '../src/core/lesson.ts';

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

const KIT_TABLE = [
  '# 启动包通用经验',
  '',
  '说明文字不参与解析。',
  '',
  '| ID | 主题 | 使用时机 | 成熟度 / 作用域 |',
  '|---|---|---|---|',
  '| LESSON-GEN-001 | 测试先证明命中目标，再验证正反路径 | 路由、配置、协议、权限和边界测试 | E1 / GLOBAL |',
  '| LESSON-GEN-006 | 派生文档与生成物要从单一来源确定性刷新 | Schema、覆盖率、权限/API 清单等变化 | E1 / GLOBAL |',
  '| bad-id | 坏行应忽略 | 无关 | E1 / GLOBAL |',
  '| LESSON-GEN-013 | 无使用时机 | | E1 / GLOBAL |',
  '| LESSON-GEN-006 | 重复 ID 只留第一行 | 重复 | E1 / GLOBAL |',
  '| not-a-row |',
  '',
].join('\n');

test('S-C7 kit 条目表：只认 LESSON-GEN 行；表头/坏行/重复 ID 忽略；去空白', () => {
  const entries = parseKitExperienceTable(KIT_TABLE);

  assert.deepEqual(
    entries.map((entry) => [entry.id, entry.order]),
    [
      ['LESSON-GEN-001', 1],
      ['LESSON-GEN-006', 2],
      ['LESSON-GEN-013', 3],
    ],
  );
  assert.equal(entries[1]?.topic, '派生文档与生成物要从单一来源确定性刷新');
  assert.equal(entries[1]?.timing, 'Schema、覆盖率、权限/API 清单等变化');
  assert.equal(entries[1]?.maturity, 'E1 / GLOBAL');
  assert.equal(entries[2]?.timing, '');
  assert.deepEqual(parseKitExperienceTable(''), []);
  assert.deepEqual(parseKitExperienceTable('# 空 README\n\n无条目。\n'), []);
});

test('S-C8 kit 检索：主题/使用时机/作用域/ID 都可命中；hit 标来源；同分按行序', () => {
  const entries = parseKitExperienceTable(KIT_TABLE);

  const byId = rankKitSuggestions(entries, { tag: 'LESSON-GEN-006' }, 3);
  assert.deepEqual(
    [byId[0]?.id, byId[0]?.score, byId[0]?.source],
    ['LESSON-GEN-006', 1, 'kit'],
  );
  assert.equal(byId[0]?.hit, 'kit/06-通用经验；标签 lesson-gen-006');
  assert.equal(byId[0]?.conclusion, '派生文档与生成物要从单一来源确定性刷新');
  assert.match(byId[0]?.scope ?? '', /E1 \/ GLOBAL；使用时机：Schema/);

  const tag = rankKitSuggestions(entries, { tag: '文档 单一来源' }, 3);
  assert.deepEqual(
    tag.map((item) => [item.id, item.score]),
    [['LESSON-GEN-006', 2]],
    '同词只计 1 分，两个不同词计 2 分',
  );
  assert.equal(tag[0]?.hit, 'kit/06-通用经验；标签 文档、单一来源');

  const role = rankKitSuggestions(entries, { role: 'GLOBAL' }, 3);
  assert.equal(role.length, 3, '作用域字段参与检索');
  assert.equal(rankKitSuggestions(entries, { tag: '量子引力波' }, 3).length, 0);
});

test('S-C9 合并：分数降序、同分项目优先、按 source:id 去重、统一 limit', () => {
  const project = rankLessonSuggestions(
    parseLedger(
      ledgerText([
        entryBlock('L-001', '文档单源', {
          trigger: '文档生成',
          conclusion: '文档只维护一个权威输入',
          scope: '文档',
        }),
        entryBlock('L-002', '另一条', { trigger: '无关', conclusion: '无关', scope: '无关' }),
      ]),
    ),
    { tag: '文档' },
    3,
  );
  const kit = rankKitSuggestions(
    parseKitExperienceTable(KIT_TABLE),
    { tag: '文档 单一来源' },
    3,
  );

  const merged = mergeLessonSuggestions(project, kit, 3);
  assert.deepEqual(
    merged.map((item) => [item.id, item.source, item.score]),
    [
      ['LESSON-GEN-006', 'kit', 2],
      ['L-001', 'project', 1],
    ],
  );

  // 同分（都只命中“文档”）时项目优先。
  const tieKit = rankKitSuggestions(parseKitExperienceTable(KIT_TABLE), { tag: '文档' }, 3);
  const tie = mergeLessonSuggestions(project, tieKit, 3);
  assert.deepEqual(tie.map((item) => item.source), ['project', 'kit']);

  // limit 在合并后统一生效。
  assert.equal(mergeLessonSuggestions(project, kit, 1).length, 1);

  // source:id 去重：同一来源重复出现只留一条；项目/通用同号不算重复。
  const duplicate: LessonSuggestion = { id: 'L-001', conclusion: 'x', scope: 'x', hit: 'x', score: 1 };
  const deduped = mergeLessonSuggestions([duplicate, duplicate], [], 5);
  assert.equal(deduped.length, 1);
  const crossSource = mergeLessonSuggestions(
    [duplicate],
    [{ ...duplicate, source: 'kit' }],
    5,
  );
  assert.deepEqual(crossSource.map((item) => item.source), ['project', 'kit']);
});

test('S-C10 JSON 契约：默认模式字段不变；include-kit 只增字段', () => {
  const projectSuggestion: LessonSuggestion = {
    id: 'L-001',
    conclusion: '文档单源',
    scope: '文档',
    hit: '标签 文档',
    score: 1,
  };
  const kitSuggestion: LessonSuggestion = {
    id: 'LESSON-GEN-006',
    conclusion: '派生文档单一来源',
    scope: 'E1 / GLOBAL',
    hit: 'kit/06-通用经验；标签 文档',
    score: 1,
    source: 'kit',
  };

  assert.deepEqual(lessonSuggestJson([projectSuggestion], 3), {
    schemaVersion: 1,
    entries: [projectSuggestion],
    limit: 3,
  });

  const merged = mergeLessonSuggestions([projectSuggestion], [kitSuggestion], 3);
  const withMeta = lessonSuggestJson(merged, 3, {
    kit: { state: 'ok', path: '/kit/06-通用经验', readme: '/kit/06-通用经验/README.md', entries: 1 },
    warnings: ['警告：示例'],
  });
  assert.equal(withMeta.includeKit, true);
  assert.equal(withMeta.kit?.state, 'ok');
  assert.deepEqual(withMeta.warnings, ['警告：示例']);
  assert.deepEqual(merged.map((item) => item.source), ['project', 'kit']);
  assert.equal(withMeta.entries[1]?.source, 'kit');

  const withoutWarnings = lessonSuggestJson([], 1, {
    kit: { state: 'unavailable', entries: 0, reason: '未配置' },
  });
  assert.equal(withoutWarnings.warnings, undefined);
  assert.equal(withoutWarnings.kit?.state, 'unavailable');
});

test('S-C11 操作者前缀：parseLedger 区分 L-/OP-，nextLessonId 按前缀递增', () => {
  const text = ledgerText([
    entryBlock('OP-002', '操作者二', { trigger: '跨项目' }),
    entryBlock('L-003', '项目三', { trigger: '项目' }),
    entryBlock('OP-001', '操作者一', { trigger: '跨项目' }),
  ]);
  const entries = parseLedger(text);
  assert.deepEqual(
    entries.map((entry) => [entry.id, entry.prefix]),
    [
      ['OP-002', 'OP'],
      ['L-003', 'L'],
      ['OP-001', 'OP'],
    ],
  );
  assert.equal(nextLessonId(entries, 'OP'), 'OP-003');
  assert.equal(nextLessonId(entries, 'L'), 'L-004');
  assert.equal(nextLessonId(entries), 'L-004');
});

test('S-C12 带 source 的检索：条目带经验域，hit 以 operator/project 开头', () => {
  const entries = parseLedger(
    ledgerText([
      entryBlock('OP-001', '跨项目静默失败', {
        trigger: 'builder 修改 src/core/score.ts 时静默失败',
        conclusion: '静默失败必须显式报错',
        scope: 'src/core 目录',
      }),
    ]),
  );

  const operator = rankLessonSuggestions(entries, { path: 'src/core/score.ts' }, 3, 'operator');
  assert.equal(operator[0]?.source, 'operator');
  assert.equal(operator[0]?.hit, 'operator；路径 src、core、score、ts');

  const project = rankLessonSuggestions(entries, { path: 'src/core/score.ts' }, 3, 'project');
  assert.equal(project[0]?.source, 'project');
  assert.equal(project[0]?.hit, 'project；路径 src、core、score、ts');
});

test('S-C13 三源合并：operator → project → kit 同分顺序，limit 最后生效', () => {
  const operator: LessonSuggestion = {
    id: 'OP-001',
    conclusion: '操作者',
    scope: '全局',
    hit: 'operator；标签 文档',
    score: 1,
  };
  const project: LessonSuggestion = {
    id: 'L-001',
    conclusion: '项目',
    scope: '项目',
    hit: 'project；标签 文档',
    score: 1,
  };
  const kit: LessonSuggestion = {
    id: 'LESSON-GEN-006',
    conclusion: '通用',
    scope: 'GLOBAL',
    hit: 'kit/06-通用经验；标签 文档',
    score: 1,
  };
  const merged = mergeSuggestionGroups(
    [
      { source: 'operator', suggestions: [operator] },
      { source: 'project', suggestions: [project] },
      { source: 'kit', suggestions: [kit] },
    ],
    3,
  );
  assert.deepEqual(
    merged.map((item) => [item.source, item.id]),
    [
      ['operator', 'OP-001'],
      ['project', 'L-001'],
      ['kit', 'LESSON-GEN-006'],
    ],
  );
  assert.equal(mergeSuggestionGroups([{ source: 'operator', suggestions: [operator] }], 0).length, 0);
});

test('S-C14 JSON 契约：operator 状态单独出现，不冒充 include-kit', () => {
  const json = lessonSuggestJson([], 3, {
    operator: { state: 'missing', path: '/home/u/.project-flow/experience/ledger.md', entries: 0 },
  });
  assert.deepEqual(json, {
    schemaVersion: 1,
    entries: [],
    limit: 3,
    operator: { state: 'missing', path: '/home/u/.project-flow/experience/ledger.md', entries: 0 },
  });
  assert.equal(json.includeKit, undefined);
  assert.equal(json.kit, undefined);

  const withKit = lessonSuggestJson([], 3, {
    operator: { state: 'ok', path: '/op/ledger.md', entries: 2 },
    kit: { state: 'unavailable', entries: 0, reason: '未配置' },
  });
  assert.equal(withKit.includeKit, true);
  assert.equal(withKit.operator?.entries, 2);
  assert.equal(withKit.kit?.state, 'unavailable');
});
