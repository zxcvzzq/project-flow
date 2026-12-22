import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BriefInputError, generateBrief } from '../src/commands/brief.ts';
import { canonicalAuthoringTaskBookDigest } from '../src/core/authoring-source-evidence.ts';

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

/** Minimal valid kit: the version file has a ## V4.5 heading and may carry a role card. */
function makeKit(roleCards: Record<string, string> = {}): string {
  const dir = tempDir('flow-brief-kit-');
  writeFileSync(join(dir, '版本说明.md'), '# Kit release notes\n\n## V4.5 test kit\n', 'utf8');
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
  'Basic info',
  'Goals and non-goals',
  'Work items',
  'Acceptance criteria',
  'Pre-work self-check',
  'Experience',
  'Document impact',
  'Red lines',
  'Output schema',
  'Verification plan',
  'Delivery',
] as const;

function assertFixedSections(stdout: string): void {
  let previous = -1;
  for (const section of FIXED_SECTIONS) {
    const index = stdout.indexOf(`## ${section}`);
    assert.ok(index > previous, `section "${section}" must exist in the right order`);
    previous = index;
  }
}

test('B1 valid task package: exit 0, stdout is the full task book, warnings go to stderr only', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${VALID}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^---\ntitle: Task book · P0C-02\n/);
  assert.match(result.stdout, /^# Task book · P0C-02 brief 任务书生成$/m);
  assert.match(result.stdout, /^owner: unassigned$/m);
  assert.match(result.stdout, /^reviewer: 主会话$/m);
  assert.match(result.stdout, /^verified_against: f807d5d$/m);
  assert.match(result.stdout, /^risk: L2$/m);
  assertFixedSections(result.stdout);
  assert.match(result.stdout, /静默回落等于事故/);
  assert.doesNotMatch(result.stdout, /## Role card/);
  // Without .flow.json the contract is a "no role card" warning, not a failure.
  assert.match(result.stderr, /no role card/);
  assert.doesNotMatch(result.stderr, /^\s+at\s/m);
});

test('B2 same input, same output: two runs produce identical stdout/stderr', () => {
  const project = makeProject();
  const first = run(['brief', `--task=${VALID}`], project);
  const second = run(['brief', `--task=${VALID}`], project);

  assert.equal(first.status, 0);
  assert.equal(second.status, 0);
  assert.equal(first.stdout, second.stdout);
  assert.equal(first.stderr, second.stderr);
  assert.doesNotMatch(first.stdout, /\b20\d{2}-\d{2}-\d{2}T\d{2}:\d{2}/);
});

test('B3 experience: a fourth candidate exits 2 naming the field, with no truncation and no stack trace (PF-EXP-01 C1)', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${FOUR_CANDIDATES}`], project);

  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /experience\.candidates/);
  assert.match(result.stderr, /at most 3/);
  assert.doesNotMatch(result.stderr, /truncated/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B4 no experience: an explicit empty object records "未记录经验检索" and the role-based command', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${NO_EXPERIENCE}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^未记录经验检索$/m);
  // no-experience.json declares role=auditor; the command must use the package's actual role.
  assert.match(result.stdout, /flow lesson suggest --include-kit --role=auditor --limit=3 --json/);
  assert.doesNotMatch(result.stdout, /^No hits$/m);
});

test('B4a omitted experience: the task book keeps the legacy "## Experience\\n\\nNo hits" bytes (PF-EXP-01 C1)', () => {
  const project = makeProject();
  const task = JSON.parse(readFileSync(NO_EXPERIENCE, 'utf8')) as Record<string, unknown>;
  delete task.experience;
  const taskPath = join(project, 'omitted-experience.json');
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');

  const result = run(['brief', `--task=${taskPath}`], project);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /^## Experience\n\nNo hits$/m);
  assert.doesNotMatch(result.stdout, /未记录经验检索/);
  // Determinism on the compatibility boundary too.
  assert.equal(run(['brief', `--task=${taskPath}`], project).stdout, result.stdout);
});

test('B4b experience.note: the literal zero-hit marker renders "检索无命中" after the note, not "No hits"', () => {
  const project = makeProject();
  const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  task.experience = {
    note: '已执行三源检索：operator/project/kit 均无命中（三源均无命中）。',
    candidates: [],
  };
  const taskPath = join(project, 'note-task.json');
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');

  const result = run(['brief', `--task=${taskPath}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^### Search record$/m);
  assert.match(result.stdout, /已执行三源检索：operator\/project\/kit 均无命中（三源均无命中）。/);
  assert.match(result.stdout, /^检索无命中$/m);
  assert.doesNotMatch(result.stdout, /^未注入候选$/m);
  assert.doesNotMatch(result.stdout, /^No hits$/m);
  // Same input, same output: two runs agree on stdout.
  const again = run(['brief', `--task=${taskPath}`], project);
  assert.equal(again.stdout, result.stdout);
});

test('B4b2 experience.note: an ambiguous empty-candidate note renders "未注入候选", never "检索无命中" (F-01)', () => {
  const project = makeProject();
  const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  task.experience = { note: '已查。', candidates: [], rejected: [], added: [] };
  const taskPath = join(project, 'ambiguous-task.json');
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');

  const result = run(['brief', `--task=${taskPath}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /^已查。$/m);
  assert.match(result.stdout, /^未注入候选$/m);
  assert.doesNotMatch(result.stdout, /^检索无命中$/m);
  assert.doesNotMatch(result.stdout, /^No hits$/m);
});

test('B4c experience.note with candidates: the search record comes first, then the candidates', () => {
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
    'the search record must come before candidates',
  );
});

test('B4d omitted / empty arrays / blank note: exit 0, two warnings, task book still rendered', () => {
  const project = makeProject();
  const base = JSON.parse(readFileSync(NO_EXPERIENCE, 'utf8')) as Record<string, unknown>;
  const cases: Array<{ name: string; experience?: unknown; legacyNoHits: boolean }> = [
    { name: 'missing', legacyNoHits: true },
    { name: 'empty-arrays', experience: { candidates: [], rejected: [], added: [] }, legacyNoHits: false },
    { name: 'blank-note', experience: { note: '   ' }, legacyNoHits: false },
  ];

  for (const item of cases) {
    const task = { ...base };
    if (item.experience === undefined) delete task.experience;
    else task.experience = item.experience;
    const taskPath = join(project, `no-experience-${item.name}.json`);
    writeFileSync(taskPath, JSON.stringify(task), 'utf8');

    const result = run(['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`], project);

    assert.equal(result.status, 0, item.name);
    assert.match(result.stdout, /^# Task book · P0C-02-NOEXP 无经验候选$/m, item.name);
    if (item.legacyNoHits) {
      // Only a wholly omitted experience keeps the legacy bytes; an explicit object enters the new branch.
      assert.match(result.stdout, /^No hits$/m, item.name);
      assert.doesNotMatch(result.stdout, /未记录经验检索/, item.name);
    } else {
      assert.match(result.stdout, /^未记录经验检索$/m, item.name);
      assert.match(result.stdout, /flow lesson suggest --include-kit --role=auditor --limit=3 --json/, item.name);
      assert.doesNotMatch(result.stdout, /^No hits$/m, item.name);
    }
    // The role card itself carries its output schema; only spot-check that the fixed task-book sections still render.
    assert.match(result.stdout, /^## Acceptance criteria$/m, item.name);
    assert.match(result.stdout, /^## Delivery$/m, item.name);
    // Two warnings: missing experience record plus missing doc_impact; the role card is explicit and the task package is valid, so no migration/role-card noise.
    assert.equal(result.stderr.trim().split('\n').length, 2, `${item.name}: stderr should carry two warnings`);
    assert.match(result.stderr, /no experience record/, item.name);
    assert.match(result.stderr, /candidates\/rejected\/added\/note/, item.name);
    assert.match(result.stderr, /06-通用经验/, item.name);
    assert.match(result.stderr, /search/, item.name);
    assert.match(result.stderr, /task package has no doc_impact/, item.name);
    // Warnings go to stderr only, never into the Markdown task book.
    assert.doesNotMatch(result.stdout, /no experience record/, item.name);
    assert.equal(countStackLines(result.stderr), 0, item.name);
  }
});

test('B4e any non-empty candidates/note/rejected/added suppresses the warning', () => {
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
      expected: /### Search record/,
    },
    {
      name: 'rejected',
      experience: { rejected: [{ id: 'L-007', reason: 'false hit: unrelated to paths' }] },
      expected: /### Rejected/,
    },
    {
      name: 'added',
      experience: { added: [{ id: 'L-020', reason: 'not covered by automation' }] },
      expected: /### Added/,
    },
  ];

  for (const item of cases) {
    const task = { ...base, experience: item.experience, doc_impact: { note: 'this case does not touch docs' } };
    const taskPath = join(project, `has-experience-${item.name}.json`);
    writeFileSync(taskPath, JSON.stringify(task), 'utf8');

    const result = run(['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`], project);

    assert.equal(result.status, 0, item.name);
    assert.match(result.stdout, item.expected, item.name);
    assert.equal(result.stderr, '', `${item.name}: no warning when a search record exists`);
  }
});

test('B4f same task package: brief and check-return warn identically about a missing experience record', () => {
  const project = makeProject();
  const taskPath = join(project, 'consistent-task.json');
  const receiptPath = join(project, 'consistent-receipt.md');
  writeFileSync(
    taskPath,
    `${JSON.stringify(
      {
        id: 'PB1-CONSIST',
        title: 'cross-entry experience record criterion',
        role: 'builder',
        objective: 'the same task package warns about a missing search record in both brief and check-return',
        criteria: [{ id: 'X1', statement: 'both entries warn', evidence: 'stderr' }],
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
  assert.match(briefResult.stderr, /no experience record/);

  const checkResult = run(
    ['check-return', `--task=${taskPath}`, `--receipt=${receiptPath}`, '--json'],
    project,
  );
  assert.equal(checkResult.status, 0);
  const report = JSON.parse(checkResult.stdout) as { ok: boolean };
  assert.equal(report.ok, true);
  assert.match(checkResult.stderr, /no experience record/);

  // Both warnings name the fields and the kit library, so duplicated criteria cannot drift silently.
  for (const stderr of [briefResult.stderr, checkResult.stderr]) {
    assert.match(stderr, /candidates\/rejected\/added\/note/);
    assert.match(stderr, /06-通用经验/);
  }
});

/** Extract the real level-2 `## Experience` section (a backticked mention in a playbook is not a heading). */
function experienceSection(text: string): string {
  const match = /^## Experience[ \t]*$/m.exec(text);
  assert.ok(match, 'output must contain the level-2 Experience heading');
  const start = match.index;
  const rest = text.slice(start + match[0].length);
  const next = /^## /m.exec(rest);
  return text.slice(start, next === null ? text.length : start + match[0].length + next.index);
}

test('PF-EXP-01 C2: brief and dispatch embed a byte-identical Experience section; repeat runs agree', () => {
  const project = makeProject();
  const taskPath = join(project, 'explicit-experience.json');
  const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  task.experience = {
    note: '三源检索完成，命中 L-001。',
    candidates: [{ id: 'L-001', rule: '共享纯函数', why: '跨入口一致', evidence: 'DESIGN' }],
  };
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');

  const briefArgs = ['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`];
  const dispatchArgs = ['dispatch', `--task=${taskPath}`, `--executor=codex`, `--role-card=${ROLE_CARD}`];
  const brief = run(briefArgs, project);
  const dispatch = run(dispatchArgs, project);
  assert.equal(brief.status, 0, brief.stderr);
  assert.equal(dispatch.status, 0, dispatch.stderr);

  const a = experienceSection(brief.stdout);
  const b = experienceSection(dispatch.stdout);
  assert.equal(a, b);
  assert.match(a, /^### Search record$/m);
  assert.match(a, /^### L-001$/m);
  assert.equal(experienceSection(run(briefArgs, project).stdout), a);
  assert.equal(experienceSection(run(dispatchArgs, project).stdout), b);
});

test('PF-EXP-01-FIX C1: empty-candidate cases 03/07/08 render the same Experience bytes in brief and dispatch, repeatably', () => {
  const project = makeProject();
  const cases: Array<{ name: string; note: string; status: RegExp; absent: RegExp }> = [
    {
      name: '03 explicit zero hit',
      note: '已执行三源检索：operator/project/kit 均无命中（三源均无命中）。',
      status: /^检索无命中$/m,
      absent: /^未注入候选$/m,
    },
    {
      name: '07 ambiguous empty candidates',
      note: '已查。',
      status: /^未注入候选$/m,
      absent: /^检索无命中$/m,
    },
    {
      name: '08 unreadable source recorded only in the note',
      note: '已查三源，其中 kit 来源不可读，其余未确认。',
      status: /^未注入候选$/m,
      absent: /^检索无命中$/m,
    },
  ];

  for (const item of cases) {
    const taskPath = join(project, `${item.name}.json`);
    const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
    task.experience = { note: item.note, candidates: [], rejected: [], added: [] };
    writeFileSync(taskPath, JSON.stringify(task), 'utf8');

    const briefArgs = ['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`];
    const dispatchArgs = ['dispatch', `--task=${taskPath}`, '--executor=codex', `--role-card=${ROLE_CARD}`];
    const brief1 = run(briefArgs, project);
    const brief2 = run(briefArgs, project);
    const dispatch1 = run(dispatchArgs, project);
    const dispatch2 = run(dispatchArgs, project);
    for (const result of [brief1, brief2, dispatch1, dispatch2]) {
      assert.equal(result.status, 0, `${item.name}: ${result.stderr}`);
    }

    const section = experienceSection(brief1.stdout);
    assert.equal(experienceSection(brief2.stdout), section, `${item.name}: brief repeat`);
    assert.equal(experienceSection(dispatch1.stdout), section, `${item.name}: brief/dispatch`);
    assert.equal(experienceSection(dispatch2.stdout), section, `${item.name}: dispatch repeat`);
    assert.ok(section.includes(item.note), `${item.name}: note must be preserved verbatim`);
    assert.match(section, item.status);
    assert.doesNotMatch(section, item.absent);
    assert.doesNotMatch(section, /^有命中但未注入/m);
  }
});

test('PF-EXP-01 C1: malformed experience exits 2 in brief and dispatch; a failed dispatch writes no --out', () => {
  const project = makeProject();
  const base = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  const cases: Array<{ name: string; experience: unknown; field: RegExp }> = [
    { name: 'null', experience: null, field: /experience must be an object/ },
    { name: 'array', experience: [], field: /experience must be an object/ },
    { name: 'candidates-not-array', experience: { candidates: 'x' }, field: /experience\.candidates must be an array/ },
    { name: 'candidate-not-object', experience: { candidates: [1] }, field: /experience\.candidates\[0\] must be an object/ },
    { name: 'candidate-field-not-string', experience: { candidates: [{ id: 7 }] }, field: /experience\.candidates\[0\]\.id must be a string/ },
    { name: 'four-candidates', experience: { candidates: [1, 2, 3, 4].map((n) => ({ id: `L-00${n}` })) }, field: /experience\.candidates.*at most 3/ },
    { name: 'rejected-not-array', experience: { rejected: 5 }, field: /experience\.rejected must be an array/ },
    { name: 'added-element-not-object', experience: { added: ['x'] }, field: /experience\.added\[0\] must be an object/ },
  ];

  for (const item of cases) {
    const taskPath = join(project, `bad-${item.name}.json`);
    writeFileSync(taskPath, JSON.stringify({ ...base, experience: item.experience }), 'utf8');

    const briefResult = run(['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`], project);
    assert.equal(briefResult.status, 2, `${item.name}: brief ${briefResult.stderr}`);
    assert.equal(briefResult.stdout, '', item.name);
    assert.match(briefResult.stderr, item.field, item.name);
    assert.equal(countStackLines(briefResult.stderr), 0, item.name);

    const outPath = join(project, `should-not-exist-${item.name}.md`);
    const dispatchResult = run(
      ['dispatch', `--task=${taskPath}`, `--executor=codex`, `--role-card=${ROLE_CARD}`, `--out=${outPath}`, '--force'],
      project,
    );
    assert.equal(dispatchResult.status, 2, `${item.name}: dispatch ${dispatchResult.stderr}`);
    assert.match(dispatchResult.stderr, item.field, item.name);
    assert.equal(countStackLines(dispatchResult.stderr), 0, item.name);
    assert.equal(existsSync(outPath), false, `${item.name}: a failed dispatch must not write --out`);
  }
});

test('B5 explicit role card: the whole body appears and the heading carries the path', () => {
  const project = makeProject();
  const card = readFileSync(ROLE_CARD, 'utf8');
  const result = run(['brief', `--task=${VALID}`, `--role-card=${ROLE_CARD}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, new RegExp(`^## Role card \\(${ROLE_CARD.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\)$`, 'm'));
  assert.ok(result.stdout.includes(card.trimEnd()));
  // valid.json is still a legacy nested fixture: a migration warning must appear, but no "no role card" warning.
  assert.match(result.stderr, /migrat/i);
  assert.doesNotMatch(result.stderr, /no role card/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B6 explicit role card missing: exit 2, names the path and the fix, no stack trace', () => {
  const project = makeProject();
  const missing = join(project, 'no-such-role-card.md');
  const result = run(['brief', `--task=${VALID}`, `--role-card=${missing}`], project);

  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /role card not found/);
  assert.ok(result.stderr.includes(missing));
  assert.match(result.stderr, /--role-card/);
  assert.match(result.stderr, /Point --role-card at an existing role card file/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B7 default role card: auto-reference the kit role-card directory when present', () => {
  const kit = makeKit({ builder: '# 角色卡构建员\n\n- 先读任务书。\n' });
  const project = makeProject(flowConfig(kit));
  const result = run(['brief', `--task=${VALID}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /## Role card \(.*08-角色卡\/builder\.md\)/);
  assert.match(result.stdout, /先读任务书。/);
  // valid.json is still a legacy nested fixture: only the migration warning remains, no "no role card".
  assert.match(result.stderr, /migrat/i);
  assert.doesNotMatch(result.stderr, /no role card/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B7b default role card missing: exit 0, only a "no role card" warning, no role card section', () => {
  const kit = makeKit();
  const project = makeProject(flowConfig(kit));
  const result = run(['brief', `--task=${VALID}`], project);

  assert.equal(result.status, 0);
  assert.match(result.stderr, /no role card/);
  assert.doesNotMatch(result.stdout, /## Role card/);
});

test('B7c no .flow.json / broken config: still exit 0, only a "no role card" warning', () => {
  const noConfig = run(['brief', `--task=${VALID}`], makeProject());
  assert.equal(noConfig.status, 0);
  assert.match(noConfig.stderr, /no role card/);

  const brokenProject = makeProject();
  writeFileSync(join(brokenProject, '.flow.json'), '{ not json', 'utf8');
  const broken = run(['brief', `--task=${VALID}`], brokenProject);
  assert.equal(broken.status, 0);
  assert.match(broken.stderr, /no role card/);
  assert.doesNotMatch(broken.stdout, /## Role card/);
});

test('B8 --out writes a new file: exit 0, file content equals stdout, stdout prints a summary', () => {
  const project = makeProject();
  const expected = run(['brief', `--task=${VALID}`], project);
  assert.equal(expected.status, 0);

  const out = join(project, 'brief.md');
  const result = run(['brief', `--task=${VALID}`, `--out=${out}`], project);

  assert.equal(result.status, 0);
  assert.equal(readFileSync(out, 'utf8'), expected.stdout);
  assert.notEqual(result.stdout, expected.stdout);
  assert.match(result.stdout, /P0C-02/);
  assert.ok(result.stdout.includes(out));
  assert.match(result.stderr, /no role card/);
});

test('B9 --out exists without --force: exit 2, file unchanged; --force overwrites', () => {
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

test('B10 invalid task packages: bad JSON, missing criteria, missing id all exit 2 with no stack trace', () => {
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

test('B10b --task missing or not a file: exit 2 with the path and the fix', () => {
  const project = makeProject();

  const missing = run(['brief', `--task=${join(project, 'no-such-task.json')}`], project);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /task package not found/);
  assert.match(missing.stderr, /Point --task at an existing task package JSON/);

  const dirAsTask = run(['brief', `--task=${project}`], project);
  assert.equal(dirAsTask.status, 2);
  assert.match(dirAsTask.stderr, /is not a regular file/);
});

test('B11 usage errors: unknown flag, positional argument, missing --task, empty value, missing parent', () => {
  const project = makeProject();
  const cases: Array<{ args: string[]; pattern: RegExp }> = [
    { args: ['brief', `--task=${VALID}`, '--nope'], pattern: /--nope/ },
    { args: ['brief', `--task=${VALID}`, 'extra'], pattern: /flow brief/ },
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
    assert.match(result.stderr, /flow brief/);
    assert.equal(countStackLines(result.stderr), 0, item.args.join(' '));
  }

  // A missing output directory is a runtime input error: name the path and the fix, no usage line.
  const noParent = run(
    ['brief', `--task=${VALID}`, `--out=${join(project, 'no-such-dir', 'x.md')}`],
    project,
  );
  assert.equal(noParent.status, 2);
  assert.match(noParent.stderr, /Output directory does not exist/);
  assert.match(noParent.stderr, /Create the output directory first/);
  assert.equal(countStackLines(noParent.stderr), 0);
});

test('B11b --role-card points at a directory: exit 2, no stack trace', () => {
  const project = makeProject();
  const dir = join(project, 'role-dir');
  mkdirSync(dir);
  const result = run(['brief', `--task=${VALID}`, `--role-card=${dir}`], project);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /is not a regular file/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B12 help text lists brief, --role-card and --out', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow brief/);
  assert.match(result.stdout, /--role-card/);
  assert.match(result.stdout, /--out/);
});

test('B13 output has no current time: two --out --force runs agree', () => {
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

test('B5 doc_impact: Document impact lists each update and the note, with no doc warning on stderr', () => {
  const project = makeProject();
  const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  task.doc_impact = {
    update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'],
    note: 'sync DESIGN §5.3/§6.2 and the runbook',
  };
  const taskPath = join(project, 'doc-impact.json');
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');

  const result = run(['brief', `--task=${taskPath}`, `--role-card=${ROLE_CARD}`], project);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^## Document impact\n\n- Needs update: `docs\/DESIGN\.md`\n- Needs update: `docs\/RUNBOOK\.md`\n- Note: sync DESIGN §5\.3\/§6\.2 and the runbook$/m);
  assert.doesNotMatch(result.stderr, /task package has no doc_impact/);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B5 undeclared doc_impact: task book says "not declared", one non-blocking warning on stderr, exit 0', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${VALID}`, `--role-card=${ROLE_CARD}`], project);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^## Document impact\n\nnot declared$/m);
  assert.match(result.stderr, /Warning: task package has no doc_impact/);
  assert.match(result.stderr, /update\/note/);
  assert.match(result.stderr, /not declared/);
  assert.doesNotMatch(result.stdout, /task package has no doc_impact|Warning: /);
  // Stderr only; stdout stays reproducible.
  const again = run(['brief', `--task=${VALID}`, `--role-card=${ROLE_CARD}`], project);
  assert.equal(again.stdout, result.stdout);
  assert.equal(countStackLines(result.stderr), 0);
});

test('B5 bad doc_impact: empty object, absolute path or .. segment exits 2, names the field, no stack trace', () => {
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
    assert.match(result.stderr, /Invalid task package:/, item.name);
    assert.equal(countStackLines(result.stderr), 0, item.name);
  }
});

// ---------------------------------------------------------------------------
// PF-AUTHOR-01A: optional authoring, validated before rendering or --out.
// ---------------------------------------------------------------------------

function authoringTask(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const task = JSON.parse(readFileSync(VALID, 'utf8')) as Record<string, unknown>;
  task.authoring = {
    seat: 'Astra',
    output_ref: `session-01/${String(task.id)}/v1`,
    content_sha256: 'a'.repeat(64),
    ...overrides,
  };
  return task;
}

test('PF-AUTHOR-01A C2: brief accepts a valid authoring declaration and never renders it', () => {
  const project = makeProject();
  const taskPath = join(project, 'auth-valid.json');
  const task = authoringTask();
  const placeholder = '0'.repeat(64);
  const draft = JSON.stringify(task);
  const book = `---\ntitle: Auth\nplan_version: 1\nauthoring:\n  seat: Astra\n  output_ref: session-01/${String(task.id)}/v1\n  content_sha256: ${placeholder}\n---\n\n# Auth\n`;
  const digest = canonicalAuthoringTaskBookDigest(draft, book);
  (task.authoring as Record<string, unknown>).content_sha256 = digest;
  writeFileSync(taskPath, JSON.stringify(task), 'utf8');
  writeFileSync(join(project, `任务书-${String(task.id)}.md`), book.replace(placeholder, digest), 'utf8');

  const result = run(['brief', `--task=${taskPath}`], project);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /authoring/i, '01A must not render the declaration');
  assert.doesNotMatch(result.stderr, /authoring/i, '01A must not warn about a valid declaration');
});

test('PF-AUTHOR-01A C2/C3: a bad authoring declaration exits 2 before rendering and leaves --out untouched', () => {
  const project = makeProject();
  const outPath = join(project, 'task-book.md');
  writeFileSync(outPath, 'sentinel bytes\n', 'utf8');
  const cases: Array<[Record<string, unknown>, RegExp]> = [
    [{ seat: 'nobody', waiver: undefined }, /authoring\.seat/],
    [{ output_ref: 'session-01/OTHER/v1' }, /authoring\.output_ref/],
    [{ content_sha256: 'A'.repeat(64) }, /authoring\.content_sha256/],
    [{ waiver: { approval_ref: 'a', reason: 'r' } }, /authoring\.waiver\.substitute/],
  ];
  for (const [overrides, pattern] of cases) {
    const taskPath = join(project, 'auth-bad.json');
    writeFileSync(taskPath, JSON.stringify(authoringTask(overrides)), 'utf8');

    assert.throws(
      () => generateBrief({ taskPath, force: false, cwd: project }),
      (error: unknown) => error instanceof BriefInputError && pattern.test(error.message),
      'the direct function call rejects like the CLI',
    );
    const result = run(['brief', `--task=${taskPath}`, `--out=${outPath}`, '--force'], project);
    assert.equal(result.status, 2, JSON.stringify(overrides));
    assert.equal(result.stdout, '', 'no task book is rendered');
    assert.match(result.stderr, /Invalid task package:/);
    assert.match(result.stderr, /P0C-02/, 'the task id is named');
    assert.match(result.stderr, pattern);
    assert.equal(countStackLines(result.stderr), 0);
    assert.equal(readFileSync(outPath, 'utf8'), 'sentinel bytes\n', 'the existing --out file keeps its bytes');
  }
});

test('PF-AUTHOR-01A C2: a legacy package without authoring keeps exit 0 and adds no warning', () => {
  const project = makeProject();
  const result = run(['brief', `--task=${VALID}`], project);
  assert.equal(result.status, 0, result.stderr);
  assert.doesNotMatch(result.stdout, /authoring/i);
  assert.doesNotMatch(result.stderr, /authoring/i);
});
