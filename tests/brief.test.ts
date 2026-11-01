import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FIXTURES = join(ROOT, 'tests/fixtures/brief');
const VALID = join(FIXTURES, 'valid.json');
const NO_EXPERIENCE = join(FIXTURES, 'no-experience.json');
const FOUR_CANDIDATES = join(FIXTURES, 'four-candidates.json');
const BAD_JSON = join(FIXTURES, 'bad.json');
const MISSING_CRITERIA = join(FIXTURES, 'missing-criteria.json');
const MISSING_ID = join(FIXTURES, 'missing-id.json');
const ROLE_CARD = join(FIXTURES, 'role-card.md');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempDir(prefix = 'flow-brief-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function countStackLines(text: string): number {
  return text.split('\n').filter((line) => /^\s+at\s/.test(line)).length;
}

/** 最小有效启动包：版本说明.md 里有 ## V4.5，可带 08-角色卡/<role>.md。 */
function makeKit(roleCards: Record<string, string> = {}): string {
  const dir = tempDir('flow-brief-kit-');
  writeFileSync(join(dir, '版本说明.md'), '# 启动包版本说明\n\n## V4.5 测试启动包\n', 'utf8');
  const roles = Object.keys(roleCards);
  if (roles.length > 0) {
    mkdirSync(join(dir, '08-角色卡'), { recursive: true });
    for (const role of roles) {
      writeFileSync(join(dir, '08-角色卡', `${role}.md`), roleCards[role] as string, 'utf8');
    }
  }
  return dir;
}

function makeProject(config?: Record<string, unknown>): string {
  const dir = tempDir();
  if (config !== undefined) writeFileSync(join(dir, '.flow.json'), JSON.stringify(config), 'utf8');
  return dir;
}

function flowConfig(kitDir: string): Record<string, unknown> {
  return { project: 'brief-test', kit: { path: kitDir, version: 'v4.5' } };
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

function assertFixedSections(stdout: string): void {
  let previous = -1;
  for (const section of FIXED_SECTIONS) {
    const index = stdout.indexOf(`## ${section}`);
    assert.ok(index > previous, `节「${section}」应存在且顺序正确`);
    previous = index;
  }
}

test('B1 合法任务包：exit 0，stdout 是完整任务书，警告只走 stderr', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${VALID}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^---\ntitle: 任务单 · P0C-02\n/);
  assert.match(result.stdout, /^# 任务单 · P0C-02 brief 任务书生成$/m);
  assert.match(result.stdout, /^owner: 待分配$/m);
  assert.match(result.stdout, /^reviewer: 主会话$/m);
  assert.match(result.stdout, /^verified_against: f807d5d$/m);
  assert.match(result.stdout, /^risk: L2$/m);
  assertFixedSections(result.stdout);
  assert.match(result.stdout, /静默回落等于事故/);
  assert.doesNotMatch(result.stdout, /## 角色卡/);
  // 没有 .flow.json 时按契约只警告“无角色卡”，不失败。
  assert.match(result.stderr, /无角色卡/);
  assert.doesNotMatch(result.stderr, /^\s+at\s/m);
});

test('B2 同输入同输出：连跑两次 stdout/stderr 逐字一致', () => {
  const project = makeProject();
  const first = run(['brief', `--task=${VALID}`], project);
  const second = run(['brief', `--task=${VALID}`], project);

  assert.equal(first.status, 0);
  assert.equal(second.status, 0);
  assert.equal(first.stdout, second.stdout);
  assert.equal(first.stderr, second.stderr);
  assert.doesNotMatch(first.stdout, /\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/);
});

test('B3 经验 top-3：4 条候选只出前 3 条，并警告截断', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${FOUR_CANDIDATES}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /规则一/);
  assert.match(result.stdout, /规则二/);
  assert.match(result.stdout, /规则三/);
  assert.doesNotMatch(result.stdout, /规则四/);
  assert.doesNotMatch(result.stdout, /L-004/);
  assert.match(result.stderr, /截断到 top-3/);
});

test('B4 无经验：exit 0，stdout 写“无命中”', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${NO_EXPERIENCE}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^无命中$/m);
});

test('B4b experience.note：检索结论进入任务书；无候选时不写“无命中”', () => {
  const project = makeProject();
  const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  task.experience = { note: '项目库 lesson suggest 无命中；通用库 06-通用经验 命中 LESSON-GEN-013。' };
  const taskPath = join(project, 'note-task.json');
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');

  const result = run(['brief', `--task=${taskPath}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^### 检索记录$/m);
  assert.match(result.stdout, /项目库 lesson suggest 无命中；通用库 06-通用经验 命中 LESSON-GEN-013。/);
  assert.match(result.stdout, /未注入候选/);
  assert.doesNotMatch(result.stdout, /^无命中$/m);
  // 同输入同输出：连跑两次 stdout 一致。
  const again = run(['brief', `--task=${taskPath}`], project);
  assert.equal(again.stdout, result.stdout);
});

test('B4c experience.note 与 candidates 并存：检索记录在前，候选在后', () => {
  const project = makeProject();
  const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  task.experience = {
    note: '项目库 lesson suggest 命中 L-002；通用库无命中。',
    candidates: [
      {
        id: 'L-002',
        hit: 'role=builder',
        rule: '静默失败必须显式报错',
        why: '两次参数 bug 都源于静默',
        evidence: 'docs/DESIGN.md',
      },
    ],
  };
  const taskPath = join(project, 'note-and-candidates.json');
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');

  const result = run(['brief', `--task=${taskPath}`], project);

  assert.equal(result.status, 0);
  assert.ok(
    result.stdout.indexOf('项目库 lesson suggest 命中 L-002') <
      result.stdout.indexOf('### L-002'),
    '检索记录应先于候选',
  );
});

test('B4d 无 experience / 全空数组 / 空白 note：exit 0，stderr 一条 warning，任务书照常输出', () => {
  const project = makeProject();
  const base = JSON.parse(readFileSync(NO_EXPERIENCE, 'utf8')) as Record<string, unknown>;
  const cases: Array<{ name: string; experience?: unknown }> = [
    { name: 'missing' },
    { name: 'empty-arrays', experience: { candidates: [], rejected: [], added: [] } },
    { name: 'blank-note', experience: { note: '   ' } },
  ];

  for (const item of cases) {
    const task = { ...base };
    if (item.experience === undefined) delete task.experience;
    else task.experience = item.experience;
    const taskPath = join(project, `no-experience-${item.name}.json`);
    writeFileSync(taskPath, JSON.stringify(task), 'utf8');

    const result = run(['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`], project);

    assert.equal(result.status, 0, item.name);
    assert.match(result.stdout, /^# 任务单 · P0C-02-NOEXP 无经验候选$/m, item.name);
    assert.match(result.stdout, /^无命中$/m, item.name);
    // 角色卡自身也带 `## 输出 schema`，这里只抽查任务书固定节仍完整输出。
    assert.match(result.stdout, /^## 验收判据$/m, item.name);
    assert.match(result.stdout, /^## 交付方式$/m, item.name);
    // 两条 warning：缺 experience 记录 + 缺 doc_impact；显式角色卡且任务包合法，没有迁移/角色卡噪声。
    assert.equal(result.stderr.trim().split('\n').length, 2, `${item.name}：stderr 应有两条 warning`);
    assert.match(result.stderr, /没有 experience 记录/, item.name);
    assert.match(result.stderr, /candidates\/rejected\/added\/note/, item.name);
    assert.match(result.stderr, /06-通用经验/, item.name);
    assert.match(result.stderr, /检索/, item.name);
    assert.match(result.stderr, /任务包没有 doc_impact/, item.name);
    // warning 只走 stderr，不写进 Markdown 任务书正文。
    assert.doesNotMatch(result.stdout, /没有 experience 记录/, item.name);
    assert.equal(countStackLines(result.stderr), 0, item.name);
  }
});

test('B4e experience 的 candidates/note/rejected/added 任一非空：不 warning', () => {
  const project = makeProject();
  const base = JSON.parse(readFileSync(NO_EXPERIENCE, 'utf8')) as Record<string, unknown>;
  const cases: Array<{ name: string; experience: unknown; expected: RegExp }> = [
    {
      name: 'candidates',
      experience: { candidates: [{ id: 'L-002', rule: '静默失败必须显式报错' }] },
      expected: /### L-002/,
    },
    {
      name: 'note',
      experience: { note: '项目库无命中；通用库无命中。' },
      expected: /### 检索记录/,
    },
    {
      name: 'rejected',
      experience: { rejected: [{ id: 'L-007', reason: '误命中：与路径无关' }] },
      expected: /### 未采用/,
    },
    {
      name: 'added',
      experience: { added: [{ id: 'L-020', reason: '机器未覆盖' }] },
      expected: /### 本次新增/,
    },
  ];

  for (const item of cases) {
    const task = { ...base, experience: item.experience, doc_impact: { note: '本用例不涉及文档更新' } };
    const taskPath = join(project, `has-experience-${item.name}.json`);
    writeFileSync(taskPath, JSON.stringify(task), 'utf8');

    const result = run(['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`], project);

    assert.equal(result.status, 0, item.name);
    assert.match(result.stdout, item.expected, item.name);
    assert.equal(result.stderr, '', `${item.name}：有检索记录时不得出现 warning`);
  }
});

test('B4f 同一任务包：brief 与 check-return 对缺 experience 记录给出一致 warning', () => {
  const project = makeProject();
  const taskPath = join(project, 'consistent-task.json');
  const receiptPath = join(project, 'consistent-receipt.md');
  writeFileSync(
    taskPath,
    `${JSON.stringify(
      {
        id: 'PB1-CONSIST',
        title: '跨入口经验记录判据',
        role: 'builder',
        objective: '同一任务包在 brief 与 check-return 都提示缺检索记录',
        criteria: [{ id: 'X1', statement: '两个入口都 warning', evidence: 'stderr' }],
        allowed_paths: ['src/**'],
        reviewer: '主会话',
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  writeFileSync(
    receiptPath,
    `---
title: 交付记录 · PB1-CONSIST
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子会话
last_verified: 2026-10-26
verified_against: HEAD
---

# 交付记录：PB1-CONSIST

## 一句话结果

夹具：跨入口 warning 一致性。

## 变更文件

- \`src/app.ts\`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| X1 | 通过 | stderr |

## 验证证据

先红：夹具缺失；后绿：夹具通过。

## 未验证

无。

## 本次发现

无。

## 经验系统交付检查

- 采用：无。
- 未采用：无。
- 新增：无新增经验/知识/规则。
`,
    'utf8',
  );

  const briefResult = run(['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`], project);
  assert.equal(briefResult.status, 0);
  assert.match(briefResult.stderr, /没有 experience 记录/);

  const checkResult = run(
    ['check-return', `--task=${taskPath}`, `--receipt=${receiptPath}`, '--json'],
    project,
  );
  assert.equal(checkResult.status, 0);
  const report = JSON.parse(checkResult.stdout) as { ok: boolean };
  assert.equal(report.ok, true);
  assert.match(checkResult.stderr, /没有 experience 记录/);

  // 两个入口的 warning 都点名字段与通用库，避免判定条件各写一份后悄悄漂移。
  for (const stderr of [briefResult.stderr, checkResult.stderr]) {
    assert.match(stderr, /candidates\/rejected\/added\/note/);
    assert.match(stderr, /06-通用经验/);
  }
});

test('B5 显式角色卡：整段出现在输出，标题带路径', () => {
  const project = makeProject();
  const card = readFileSync(ROLE_CARD, 'utf8');
  const result = run(['brief', `--task=${VALID}`, `--role-card=${ROLE_CARD}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, new RegExp(`^## 角色卡（${ROLE_CARD.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}）$`, 'm'));
  assert.ok(result.stdout.includes(card.trimEnd()));
  // valid.json 仍是旧嵌套夹具：现在必须出现迁移警告，但不应有“无角色卡”。
  assert.match(result.stderr, /迁移/);
  assert.doesNotMatch(result.stderr, /无角色卡/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B6 显式角色卡不存在：exit 2，给出路径与修法，不打印堆栈', () => {
  const project = makeProject();
  const missing = join(project, 'no-such-role-card.md');
  const result = run(['brief', `--task=${VALID}`, `--role-card=${missing}`], project);

  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /角色卡不存在/);
  assert.ok(result.stderr.includes(missing));
  assert.match(result.stderr, /--role-card/);
  assert.match(result.stderr, /修法/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B7 缺省角色卡：kit 的 08-角色卡/<role>.md 存在则自动引用', () => {
  const kit = makeKit({ builder: '# 角色卡构建员\n\n- 先读任务书。\n' });
  const project = makeProject(flowConfig(kit));
  const result = run(['brief', `--task=${VALID}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /## 角色卡（.*08-角色卡\/builder\.md）/);
  assert.match(result.stdout, /先读任务书。/);
  // valid.json 仍是旧嵌套夹具：只剩迁移警告，不再有“无角色卡”。
  assert.match(result.stderr, /迁移/);
  assert.doesNotMatch(result.stderr, /无角色卡/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B7b 缺省角色卡缺失：exit 0，只警告“无角色卡”，输出无角色卡节', () => {
  const kit = makeKit();
  const project = makeProject(flowConfig(kit));
  const result = run(['brief', `--task=${VALID}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stderr, /无角色卡/);
  assert.doesNotMatch(result.stdout, /## 角色卡/);
});

test('B7c 无 .flow.json / 配置损坏：仍 exit 0，只警告“无角色卡”', () => {
  const noConfig = run(['brief', `--task=${VALID}`], makeProject());
  assert.equal(noConfig.status, 0);
  assert.match(noConfig.stderr, /无角色卡/);

  const brokenProject = makeProject();
  writeFileSync(join(brokenProject, '.flow.json'), '{ not json', 'utf8');
  const broken = run(['brief', `--task=${VALID}`], brokenProject);
  assert.equal(broken.status, 0);
  assert.match(broken.stderr, /无角色卡/);
  assert.doesNotMatch(broken.stdout, /## 角色卡/);
});

test('B8 --out 写新文件：exit 0，文件内容 = stdout，stdout 打印摘要', () => {
  const project = makeProject();
  const expected = run(['brief', `--task=${VALID}`], project);
  assert.equal(expected.status, 0);

  const out = join(project, 'brief.md');
  const result = run(['brief', `--task=${VALID}`, `--out=${out}`], project);

  assert.equal(result.status, 0);
  assert.equal(readFileSync(out, 'utf8'), expected.stdout);
  assert.notEqual(result.stdout, expected.stdout);
  assert.match(result.stdout, /已写入/);
  assert.ok(result.stdout.includes(out));
  assert.match(result.stderr, /无角色卡/);
});

test('B9 --out 已存在无 --force：exit 2，原文件不变；有 --force 才覆盖', () => {
  const project = makeProject();
  const out = join(project, 'brief.md');
  const expected = run(['brief', `--task=${VALID}`], project).stdout;
  writeFileSync(out, 'SENTINEL\n', 'utf8');

  const blocked = run(['brief', `--task=${VALID}`, `--out=${out}`], project);
  assert.equal(blocked.status, 2);
  assert.equal(blocked.stdout, '');
  assert.equal(readFileSync(out, 'utf8'), 'SENTINEL\n');
  assert.match(blocked.stderr, /--force/);
  assert.equal(countStackLines(blocked.stderr), 0);

  const forced = run(['brief', `--task=${VALID}`, `--out=${out}`, '--force'], project);
  assert.equal(forced.status, 0);
  assert.equal(readFileSync(out, 'utf8'), expected);
});

test('B10 非法任务包：坏 JSON / 缺 criteria / 缺 id 均 exit 2 且无堆栈', () => {
  const project = makeProject();
  const cases: Array<{ path: string; pattern: RegExp }> = [
    { path: BAD_JSON, pattern: /JSON/ },
    { path: MISSING_CRITERIA, pattern: /criteria/ },
    { path: MISSING_ID, pattern: /\bid\b/ },
  ];

  for (const item of cases) {
    const result = run(['brief', `--task=${item.path}`], project);
    assert.equal(result.status, 2, item.path);
    assert.equal(result.stdout, '', item.path);
    assert.match(result.stderr, item.pattern);
    assert.equal(countStackLines(result.stderr), 0, item.path);
  }
});

test('B10b --task 不存在 / 不是文件：exit 2，带路径与修法', () => {
  const project = makeProject();

  const missing = run(['brief', `--task=${join(project, 'no-such-task.json')}`], project);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /任务包不存在/);
  assert.match(missing.stderr, /修法/);

  const dirAsTask = run(['brief', `--task=${project}`], project);
  assert.equal(dirAsTask.status, 2);
  assert.match(dirAsTask.stderr, /不是普通文件/);
});

test('B11 用法错误：未知标志 / 位置参数 / 缺 --task / 空值 / 缺父目录', () => {
  const project = makeProject();
  const cases: Array<{ args: string[]; pattern: RegExp }> = [
    { args: ['brief', `--task=${VALID}`, '--nope'], pattern: /--nope/ },
    { args: ['brief', `--task=${VALID}`, 'extra'], pattern: /用法：flow brief/ },
    { args: ['brief'], pattern: /--task/ },
    { args: ['brief', '--task='], pattern: /--task/ },
    { args: ['brief', `--task=${VALID}`, '--out='], pattern: /--out/ },
    { args: ['brief', `--task=${VALID}`, '--role-card='], pattern: /--role-card/ },
    { args: ['brief', `--task=${VALID}`, '--force'], pattern: /--force/ },
  ];

  for (const item of cases) {
    const result = run(item.args, project);
    assert.equal(result.status, 2, item.args.join(' '));
    assert.equal(result.stdout, '', item.args.join(' '));
    assert.match(result.stderr, item.pattern);
    assert.match(result.stderr, /用法：flow brief/);
    assert.equal(countStackLines(result.stderr), 0, item.args.join(' '));
  }

  // 输出目录不存在是运行期输入问题：带路径与修法，但不打印用法。
  const noParent = run(
    ['brief', `--task=${VALID}`, `--out=${join(project, 'no-such-dir', 'x.md')}`],
    project,
  );
  assert.equal(noParent.status, 2);
  assert.match(noParent.stderr, /输出目录/);
  assert.match(noParent.stderr, /修法/);
  assert.equal(countStackLines(noParent.stderr), 0);
});

test('B11b --role-card 指向目录：exit 2，无堆栈', () => {
  const project = makeProject();
  const dir = join(project, 'role-dir');
  mkdirSync(dir);
  const result = run(['brief', `--task=${VALID}`, `--role-card=${dir}`], project);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /不是普通文件/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B12 帮助文本列出 brief、--role-card 与 --out', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow brief --task=<任务包\.json>/);
  assert.match(result.stdout, /--role-card/);
  assert.match(result.stdout, /--out/);
});

test('B13 输出不含当前时间：同一任务两次 --out --force 内容一致', () => {
  const project = makeProject();
  const out = join(project, 'brief.md');

  const first = run(['brief', `--task=${VALID}`, `--out=${out}`, '--force'], project);
  assert.equal(first.status, 0);
  const firstContent = readFileSync(out, 'utf8');
  const second = run(['brief', `--task=${VALID}`, `--out=${out}`, '--force'], project);
  assert.equal(second.status, 0);

  assert.equal(readFileSync(out, 'utf8'), firstContent);
  assert.doesNotMatch(firstContent, /\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/);
});

test('B5 doc_impact：任务书 ## 文档影响 逐条列 update 与 note，stderr 无 doc warning', () => {
  const project = makeProject();
  const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  task.doc_impact = {
    update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'],
    note: '同步设计 §5.3/§6.2 与运行手册。',
  };
  const taskPath = join(project, 'doc-impact.json');
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');

  const result = run(['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`], project);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^## 文档影响\n\n- 需更新：`docs\/DESIGN\.md`\n- 需更新：`docs\/RUNBOOK\.md`\n- 说明：同步设计 §5\.3\/§6\.2 与运行手册。$/m);
  assert.doesNotMatch(result.stderr, /任务包没有 doc_impact/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B5 未声明 doc_impact：任务书写“未声明”，stderr 一条非阻断 warning，exit 0', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${VALID}`, `--role-card=${ROLE_CARD}`], project);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^## 文档影响\n\n未声明$/m);
  assert.match(result.stderr, /警告：任务包没有 doc_impact/);
  assert.match(result.stderr, /update\/note/);
  assert.match(result.stderr, /未声明/);
  assert.doesNotMatch(result.stdout, /任务包没有 doc_impact|警告：/);
  // 只在 stderr；输出仍可复现。
  const again = run(['brief', `--task=${VALID}`, `--role-card=${ROLE_CARD}`], project);
  assert.equal(again.stdout, result.stdout);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B5 坏 doc_impact：空对象/绝对路径/.. 段 → exit 2，stderr 点名字段，无堆栈', () => {
  const project = makeProject();
  const cases: Array<{ name: string; docImpact: unknown }> = [
    { name: 'empty', docImpact: {} },
    { name: 'empty-update', docImpact: { update: [] } },
    { name: 'absolute', docImpact: { update: ['/abs/DESIGN.md'] } },
    { name: 'dotdot', docImpact: { update: ['../DESIGN.md'] } },
    { name: 'bad-note', docImpact: { note: 7 } },
  ];
  for (const item of cases) {
    const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
    task.doc_impact = item.docImpact;
    const taskPath = join(project, `bad-doc-impact-${item.name}.json`);
    writeFileSync(taskPath, JSON.stringify(task), 'utf8');

    const result = run(['brief', `--task=${taskPath}`], project);
    assert.equal(result.status, 2, item.name);
    assert.equal(result.stdout, '', item.name);
    assert.match(result.stderr, /doc_impact/, item.name);
    assert.match(result.stderr, /修法/, item.name);
    assert.equal(countStackLines(result.stderr), 0, item.name);
  }
});
