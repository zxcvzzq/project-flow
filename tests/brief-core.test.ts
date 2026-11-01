import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BriefPackageError, parseBriefTask, renderBrief } from '../src/core/brief.ts';
import type { BriefTaskPackage } from '../src/core/brief.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURES = join(ROOT, 'tests/fixtures/brief');

function fixture(name: string): string {
  return readFileSync(join(FIXTURES, name), 'utf8');
}

function validTask(): Record<string, unknown> {
  return JSON.parse(fixture('valid.json')) as Record<string, unknown>;
}

function parseValid(): BriefTaskPackage {
  return parseBriefTask(fixture('valid.json'));
}

function expectParseError(taskOrText: Record<string, unknown> | string, pattern: RegExp): void {
  const text = typeof taskOrText === 'string' ? taskOrText : JSON.stringify(taskOrText);
  assert.throws(
    () => parseBriefTask(text),
    (error: unknown) => {
      if (!(error instanceof BriefPackageError)) return false;
      assert.match(error.message, pattern);
      return true;
    },
  );
}

const FIXED_SECTIONS = [
  '基本信息',
  '目标与非目标',
  '工作项',
  '验收判据',
  '施工自检',
  '经验',
  '文档影响',
  '红线自检',
  '输出 schema',
  '验证计划',
  '交付方式',
] as const;

test('B0 parse：合法任务包解析出必填与可选字段', () => {
  const task = parseValid();

  assert.equal(task.id, 'P0C-02');
  assert.equal(task.title, 'brief 任务书生成');
  assert.equal(task.role, 'builder');
  assert.equal(task.objective, '从任务包生成可复现的 Markdown 任务书');
  assert.deepEqual(task.nonGoals, ['不拆任务', '不决定派给谁']);
  assert.deepEqual(task.repo, { path: '/repo/project-flow', head: 'f807d5d' });
  assert.equal(task.access?.readOnly, false);
  assert.deepEqual(task.access?.allowedPaths, ['src/core/brief.ts', 'tests/**']);
  assert.deepEqual(task.access?.forbiddenPaths, ['package.json', 'src/commands/scaffold.ts']);
  assert.deepEqual(task.requiredReading?.[0], {
    path: '07-基准/基准-软件工程质量标准-v1.0.md',
    section: '§1.1 打分锚点',
  });
  assert.equal(task.risk, 'L2');
  assert.equal(task.criteria.length, 2);
  assert.equal(task.criteria[1]?.statement, '同输入同输出 | 逐字一致');
  assert.deepEqual(task.redLines, ['R1', 'R6']);
  assert.deepEqual(task.outputSchema?.columns, ['判据', '结论', '证据']);
  assert.equal(task.outputSchema?.maxWords, 1500);
  assert.deepEqual(task.review, { reviewer: '主会话', level: 'L2' });
  assert.equal(task.experience?.candidates?.length, 1);
  assert.equal(task.planVersion, 1);
});

test('B0 render：front matter 与 11 个固定节按顺序出现', () => {
  const output = renderBrief(parseValid());

  assert.match(output, /^---\ntitle: 任务单 · P0C-02\ndoc_type: task\nstatus: READY\n/);
  assert.match(output, /^owner: 待分配$/m);
  assert.match(output, /^reviewer: 主会话$/m);
  assert.match(output, /^verified_against: f807d5d$/m);
  assert.match(output, /^risk: L2$/m);
  assert.match(output, /^# 任务单 · P0C-02 brief 任务书生成$/m);
  assert.match(output, /角色：builder/);
  assert.match(output, /仓库：\/repo\/project-flow/);
  assert.match(output, /禁止路径：package\.json、src\/commands\/scaffold\.ts/);

  let previous = -1;
  for (const section of FIXED_SECTIONS) {
    const index = output.indexOf(`## ${section}`);
    assert.ok(index > previous, `节「${section}」应存在且顺序正确`);
    previous = index;
  }
  assert.equal(output.match(/^## /gm)?.length, FIXED_SECTIONS.length);
});

test('B0 render：同输入两次逐字一致，且不写时间戳', () => {
  const first = renderBrief(parseValid());
  const second = renderBrief(parseValid());

  assert.equal(first, second);
  assert.doesNotMatch(first, /\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/);
  assert.doesNotMatch(first, /^last_verified:/m);
  assert.doesNotMatch(first, /^created_at:|^date:/m);
  assert.ok(first.endsWith('\n'));
});

test('B0 经验：候选超过 3 条时只注入前 3 条', () => {
  const output = renderBrief(parseBriefTask(fixture('four-candidates.json')));

  assert.match(output, /规则一/);
  assert.match(output, /规则二/);
  assert.match(output, /规则三/);
  assert.doesNotMatch(output, /规则四/);
  assert.doesNotMatch(output, /L-004/);
  assert.equal(output.match(/^### L-00\d（命中：/gm)?.length, 3);
});

test('B0 经验：候选为空输出“无命中”，缺省 experience 同样输出“无命中”', () => {
  const empty = renderBrief(parseBriefTask(fixture('no-experience.json')));
  assert.match(empty, /^## 经验\n\n无命中$/m);

  const minimal: BriefTaskPackage = {
    id: 'T-1',
    role: 'auditor',
    objective: '无需经验的抽查',
    criteria: [{ id: 'A1' }],
  };
  const omitted = renderBrief(minimal);
  assert.match(omitted, /^## 经验\n\n无命中$/m);
});

test('B0 经验：rejected / added 有内容时列出', () => {
  const output = renderBrief(parseValid());

  assert.match(output, /静默回落等于事故/);
  assert.match(output, /- 规则：静默回落等于事故/);
  assert.match(output, /- 为什么：两次参数 bug 都源于静默/);
  assert.match(output, /- 证据：DESIGN §10\.1/);
  assert.match(output, /### 未采用[\s\S]*L-007：误命中/);
  assert.match(output, /### 本次新增[\s\S]*L-020：机器未覆盖/);
});

function taskWithExperience(experience: unknown): string {
  const task = validTask();
  task.experience = experience;
  return JSON.stringify(task);
}

test('B0 经验：note 解析为检索记录，渲染在候选之前', () => {
  const parsed = parseBriefTask(
    taskWithExperience({ note: '项目库 lesson suggest 无命中；通用库命中 LESSON-GEN-013。' }),
  );
  assert.equal(parsed.experience?.note, '项目库 lesson suggest 无命中；通用库命中 LESSON-GEN-013。');
  assert.equal(parsed.experience?.candidates, undefined);

  const output = renderBrief(
    parseBriefTask(
      taskWithExperience({
        note: '项目库 lesson suggest 无命中；通用库命中 LESSON-GEN-013。',
        candidates: [
          {
            id: 'LESSON-GEN-013',
            hit: 'kit/06-通用经验：门禁/CI',
            rule: '守卫/门禁自身要能证明会红',
            why: '缺失警告必须先证明能触发',
            evidence: 'SRC-013',
          },
        ],
      }),
    ),
  );

  assert.match(output, /^### 检索记录$/m);
  assert.ok(
    output.indexOf('项目库 lesson suggest 无命中') < output.indexOf('### LESSON-GEN-013'),
    '检索记录应先于候选出现',
  );
  assert.match(output, /- 规则：守卫\/门禁自身要能证明会红/);
});

test('B0 经验：只有 note 没有 candidates 时显示检索记录与“未注入候选”，不写“无命中”', () => {
  const output = renderBrief(
    parseBriefTask(taskWithExperience({ note: '项目库无命中；通用库无命中。', candidates: [] })),
  );

  assert.match(output, /^### 检索记录$/m);
  assert.match(output, /项目库无命中；通用库无命中。/);
  assert.match(output, /未注入候选/);
  assert.doesNotMatch(output, /^无命中$/m);
});

test('B0 经验：note 为空/空白等同未提供，仍写“无命中”', () => {
  for (const note of ['', '   ', '\n']) {
    const output = renderBrief(
      parseBriefTask(taskWithExperience({ note, candidates: [] })),
    );
    assert.match(output, /^## 经验\n\n无命中$/m, `note=${JSON.stringify(note)}`);
    assert.doesNotMatch(output, /检索记录/);
  }

  const minimal: BriefTaskPackage = {
    id: 'T-1',
    role: 'auditor',
    objective: '无经验',
    criteria: [{ id: 'A1' }],
  };
  assert.match(renderBrief(minimal), /^## 经验\n\n无命中$/m);
});

test('B0 经验：note 类型不对时点名字段', () => {
  expectParseError({ ...validTask(), experience: { note: 1 } }, /experience\.note/);
  expectParseError({ ...validTask(), experience: { note: ['x'] } }, /experience\.note/);
});

test('B0 角色卡：整段原样引用，标题带路径', () => {
  const task = parseValid();
  const card = fixture('role-card.md');
  const output = renderBrief(task, { path: '/tmp/role-card.md', content: card });

  assert.match(output, /^## 角色卡（\/tmp\/role-card\.md）$/m);
  assert.ok(output.includes(card.trimEnd()), '角色卡正文应逐字出现');
  // 角色卡插在「文档影响」与「红线自检」之间。
  const roleIndex = output.indexOf('## 角色卡');
  assert.ok(output.indexOf('## 文档影响') < roleIndex);
  assert.ok(roleIndex < output.indexOf('## 红线自检'));
});

test('B0 角色卡：未提供时没有角色卡节', () => {
  const output = renderBrief(parseValid());

  assert.doesNotMatch(output, /## 角色卡/);
  assert.equal(output.match(/^## /gm)?.length, FIXED_SECTIONS.length);
});

test('B0 判据表：竖线转义，工作项逐条展开', () => {
  const output = renderBrief(parseValid());

  assert.match(output, /^\| ID \| 可观察结果 \| 证据 \|$/m);
  assert.match(output, /\| E2 \| 同输入同输出 \\\| 逐字一致 \|/);
  assert.match(output, /### E1\. 合法任务包生成完整任务书/);
  assert.match(output, /### E2\. 同输入同输出 \| 逐字一致/);
  assert.match(output, /- 证据：`node src\/cli\.ts brief --task=tests\/fixtures\/brief\/valid\.json`/);
});

test('B0 兜底：缺省字段写待填/待指定，verified_against 只认 repo.head', () => {
  const minimal = parseBriefTask(
    JSON.stringify({
      id: 'T-2',
      role: 'auditor',
      objective: '最小任务',
      criteria: [{ id: 'A1' }],
    }),
  );
  const output = renderBrief(minimal);

  assert.match(output, /^reviewer: 待指定$/m);
  assert.match(output, /^verified_against: 待填$/m);
  assert.match(output, /^risk: 待填$/m);
  assert.doesNotMatch(output, /## 角色卡/);
  assert.match(output, /### A1\. 待填/);
  assert.match(output, /- 证据：待填/);
  assert.match(output, /- 允许路径：待填/);
  assert.match(output, /- 禁止路径：待填/);
  assert.match(output, /### 非目标\n\n- 待填/);
  assert.match(output, /### 必读片段\n\n- 待填/);
  assert.match(output, /- \[ \] 待填/);
});

test('B0 parse：坏 JSON / 缺必填 / criteria 空 / criterion 缺 id 均指出字段', () => {
  expectParseError(fixture('bad.json'), /JSON/);

  const noId = validTask();
  delete noId.id;
  expectParseError(noId, /\bid\b/);

  const noRole = validTask();
  delete noRole.role;
  expectParseError(noRole, /\brole\b/);

  const noObjective = validTask();
  delete noObjective.objective;
  expectParseError(noObjective, /objective/);

  const noCriteria = validTask();
  delete noCriteria.criteria;
  expectParseError(noCriteria, /criteria/);

  const emptyCriteria = validTask();
  emptyCriteria.criteria = [];
  expectParseError(emptyCriteria, /criteria/);

  const noCriterionId = validTask();
  noCriterionId.criteria = [{ statement: '缺 id' }];
  expectParseError(noCriterionId, /criteria\[0\]\.id/);
});

test('B0 parse：role 非法与可选字段类型错都指出字段', () => {
  const badRole = validTask();
  badRole.role = 'manager';
  expectParseError(badRole, /role.*auditor.*builder.*reviewer.*ops/);

  const badNonGoals = validTask();
  badNonGoals.non_goals = '不是数组';
  expectParseError(badNonGoals, /non_goals/);

  const badRepo = validTask();
  badRepo.repo = { head: 42 };
  expectParseError(badRepo, /repo\.head/);

  const badCriteria = validTask();
  badCriteria.criteria = [{ id: 'A1', evidence: 7 }];
  expectParseError(badCriteria, /criteria\[0\]\.evidence/);

  const badCandidates = validTask();
  badCandidates.experience = { candidates: 'nope' };
  expectParseError(badCandidates, /experience\.candidates/);
});

function taskWithDocImpact(docImpact: unknown): string {
  const task = validTask();
  task.doc_impact = docImpact;
  return JSON.stringify(task);
}

test('B0 文档影响：update 逐条列出、note 显示，渲染确定', () => {
  const parsed = parseBriefTask(
    taskWithDocImpact({
      update: ['./docs/DESIGN.md', 'docs\\RUNBOOK.md'],
      note: '同步 §5.3/§6.2 与运行手册。',
    }),
  );
  assert.deepEqual(parsed.docImpact, {
    update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'],
    note: '同步 §5.3/§6.2 与运行手册。',
  });

  const output = renderBrief(parsed);
  assert.match(
    output,
    /^## 文档影响\n\n- 需更新：`docs\/DESIGN\.md`\n- 需更新：`docs\/RUNBOOK\.md`\n- 说明：同步 §5\.3\/§6\.2 与运行手册。$/m,
  );
  assert.equal(output, renderBrief(parseBriefTask(taskWithDocImpact({
    update: ['./docs/DESIGN.md', 'docs\\RUNBOOK.md'],
    note: '同步 §5.3/§6.2 与运行手册。',
  }))));
});

test('B0 文档影响：note-only 只显示说明；未声明时写“未声明”', () => {
  const noteOnly = renderBrief(parseBriefTask(taskWithDocImpact({ note: '本次不改文档。' })));
  assert.match(noteOnly, /^## 文档影响\n\n- 说明：本次不改文档。$/m);
  assert.doesNotMatch(noteOnly, /需更新/);

  const omitted = renderBrief(parseValid());
  assert.match(omitted, /^## 文档影响\n\n未声明$/m);
});

test('B0 文档影响：坏 doc_impact 由共享解析器点名字段（brief exit 2 的来源）', () => {
  expectParseError(taskWithDocImpact({}), /doc_impact/);
  expectParseError(taskWithDocImpact({ update: ['/abs/DESIGN.md'] }), /doc_impact\.update\[0\]/);
  expectParseError(taskWithDocImpact({ update: ['../DESIGN.md'] }), /doc_impact\.update\[0\]/);
  expectParseError(taskWithDocImpact({ note: '  ' }), /doc_impact\.note/);
});
