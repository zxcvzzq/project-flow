/**
 * P1C-01 B / RV-17：全流程真实案例。
 *
 * 在临时目录构造最小启动包与临时项目，串起
 * scaffold → 扁平 task.json + 回执 → brief → check-return → gate → evidence add → handoff。
 * 全部七步 exit 0；gate 报告可读，handoff 读到的报告适用性为 current。
 *
 * 隔离：只写系统临时目录，不读活启动包、不碰本仓库工作区。
 * 证据目录在临时项目里被 .gitignore 忽略：gate 之后再 evidence add 不应把报告判成过期
 * （gate 报告与证据都是生成物，不属于代码状态）。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

const KIT_VERSION = 'v4.4';
const STANDARD_VERSION = 'v1.1';
const HEADINGS = [
  '版本说明.md',
  '07-基准/基准-软件工程质量标准-v1.0.md',
  '07-基准/基准-软件工程审计清单-v1.0.md',
  '08-角色卡/builder.md',
];

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd: string): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} 失败：${result.stderr}`);
  return result.stdout.trim();
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function write(projectDir: string, relative: string, content: string): string {
  const path = join(projectDir, relative);
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content, 'utf8');
  return path;
}

/** 最小启动包：版本说明 + 标准 + 清单 + 角色卡（brief/score/gate 共用的路径约定）。 */
function makeKit(kitDir: string): void {
  const files: Record<string, string> = {
    '版本说明.md': `# 启动包版本说明\n\n## V4.4 临时测试启动包\n\n只用于 E2E 测试。\n`,
    '07-基准/基准-软件工程质量标准-v1.0.md': `# 测试质量标准 ${STANDARD_VERSION}\n\n## 16 维\n\nE2E 用最小标准。\n`,
    '07-基准/基准-软件工程审计清单-v1.0.md': `# 测试审计清单 ${STANDARD_VERSION}\n\n- [ ] E2E 用最小清单\n`,
    '08-角色卡/builder.md': `# 角色卡：builder\n\n- 只写任务允许的路径。\n- 先红后绿，证据可复现。\n`,
  };
  for (const [relative, content] of Object.entries(files)) {
    const path = join(kitDir, relative);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, content, 'utf8');
  }
}

const TASK_JSON = {
  id: 'T-E2E',
  title: 'E2E 全流程',
  role: 'builder',
  objective: '证明初始化到交接的七步都能跑通。',
  criteria: [
    { id: 'E1', statement: '七步全部 exit 0。' },
    { id: 'E2', statement: 'gate 报告可读，handoff 适用性 current。' },
  ],
  allowed_paths: ['src/**', 'docs/engineering/tasks/**'],
  forbidden_paths: [],
  reviewer: '审查人',
  review_level: 'L2',
};

const RECEIPT = `---
title: 交付记录 · T-E2E
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-10-25
verified_against: HEAD
---

# 交付记录：T-E2E

## 变更文件

- \`src/app.ts\`

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 E1、E2 通过。

## 未验证

无。

## 自决记录

无。

## 需要人工复核

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。
`;

test('Q6 全流程：scaffold → brief → check-return → gate → evidence → handoff，七步全 0', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'flow-e2e-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));

  const kit = join(base, 'kit');
  const project = join(base, 'demo-project');
  mkdirSync(kit, { recursive: true });
  mkdirSync(project, { recursive: true });
  makeKit(kit);
  for (const heading of HEADINGS) {
    assert.equal(existsSync(join(kit, heading)), true, `启动包缺少 ${heading}`);
  }

  git(project, ['init', '-q', '-b', 'main']);
  git(project, ['config', 'user.name', 'E2E 作者']);
  git(project, ['config', 'user.email', 'e2e@example.com']);
  git(project, ['config', 'commit.gpgsign', 'false']);

  // 1. scaffold：显式 --kit 指向临时最小启动包
  const scaffolded = run(['scaffold', project, `--kit=${kit}`, '--name=演示项目'], base);
  assert.equal(scaffolded.status, 0, scaffolded.stdout + scaffolded.stderr);
  assert.equal(existsSync(join(project, '.flow.json')), true);

  // 2. 扁平 task.json + 回执；gate 配置；证据目录作为生成物忽略
  write(project, '.gitignore', 'docs/engineering/evidence/\n');
  write(project, 'docs/engineering/tasks/T-E2E.json', `${JSON.stringify(TASK_JSON, null, 2)}\n`);
  write(project, 'docs/engineering/tasks/交付-E2E.md', RECEIPT);
  write(
    project,
    'gate.json',
    `${JSON.stringify(
      {
        steps: [{ id: 'ok', name: '一步通过', command: 'node -e "process.exit(0)"' }],
      },
      null,
      2,
    )}\n`,
  );

  // 3. brief：按 .flow.json 的 kit 路径自动找到 08-角色卡/builder.md
  const brief = run(
    [
      'brief',
      '--task=docs/engineering/tasks/T-E2E.json',
      '--out=docs/engineering/tasks/任务书-E2E.md',
    ],
    project,
  );
  assert.equal(brief.status, 0, brief.stdout + brief.stderr);
  assert.doesNotMatch(brief.stderr, /无角色卡/);
  const briefPath = join(project, 'docs/engineering/tasks/任务书-E2E.md');
  assert.equal(existsSync(briefPath), true);
  const briefText = readFileSync(briefPath, 'utf8');
  assert.match(briefText, /T-E2E/);
  assert.match(briefText, /E1/);
  assert.match(briefText, /角色卡/);

  // 基线提交：任务包、回执、任务书、gate 配置都进基线，之后只有真实源码改动。
  git(project, ['add', '-A']);
  git(project, ['commit', '-m', '基线：启动包脚手架与任务书']);
  const baseCommit = git(project, ['rev-parse', 'HEAD']);
  write(project, 'src/app.ts', 'export const value = 1;\n');

  // 4. check-return：--base 对照实际改动（src/app.ts），回执声明一致
  const checked = run(
    [
      'check-return',
      '--task=docs/engineering/tasks/T-E2E.json',
      '--receipt=docs/engineering/tasks/交付-E2E.md',
      '--base=HEAD',
    ],
    project,
  );
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.match(checked.stdout, /errors=0/);
  assert.doesNotMatch(checked.stdout, /CR-12/);
  assert.doesNotMatch(checked.stderr, /范围受限/);

  // 5. gate：跑一步 node -e "process.exit(0)"，报告落盘
  const gated = run(['gate'], project);
  assert.equal(gated.status, 0, gated.stdout + gated.stderr);
  assert.match(gated.stdout, /门禁通过/);
  const reportPath = join(project, 'docs/engineering/evidence/gate-latest.json');
  assert.equal(existsSync(reportPath), true);
  const report = JSON.parse(readFileSync(reportPath, 'utf8')) as {
    head: string | null;
    worktreeDirty: boolean;
    standardVersion: string | null;
    kitVersion: string | null;
    ok: boolean;
    steps: Array<{ id: string; status: string; exitCode: number | null }>;
  };
  assert.equal(report.ok, true);
  assert.equal(report.head, baseCommit);
  assert.equal(report.worktreeDirty, true);
  assert.equal(report.standardVersion, STANDARD_VERSION);
  assert.equal(report.kitVersion, KIT_VERSION);
  assert.equal(report.steps.length, 1);
  assert.equal(report.steps[0]?.id, 'ok');
  assert.equal(report.steps[0]?.status, 'passed');
  assert.equal(report.steps[0]?.exitCode, 0);

  // 6. evidence add：登记临时文件，索引条目正确
  const evidenceSource = join(base, 'evidence-source.txt');
  writeFileSync(evidenceSource, 'E2E gate output\n', 'utf8');
  const added = run(
    [
      'evidence',
      'add',
      `--from=${evidenceSource}`,
      '--topic=e2e',
      '--date=2026-10-25',
      '--json',
    ],
    project,
  );
  assert.equal(added.status, 0, added.stdout + added.stderr);
  const addedJson = JSON.parse(added.stdout) as {
    schemaVersion: number;
    entry: {
      name: string;
      sha256: string;
      size: number;
      source: string;
      date: string;
    };
  };
  assert.equal(addedJson.schemaVersion, 1);
  const entry = addedJson.entry;
  assert.equal(entry.name, 'e2e-2026-10-25.txt');
  assert.match(entry.sha256, /^[0-9a-f]{64}$/);
  assert.equal(entry.date, '2026-10-25');
  assert.equal(existsSync(join(project, 'docs/engineering/evidence', entry.name)), true);
  const evidenceIndex = JSON.parse(
    readFileSync(join(project, 'docs/engineering/evidence/index.json'), 'utf8'),
  ) as Array<{ name: string }>;
  assert.equal(evidenceIndex.length, 1);
  assert.equal(evidenceIndex[0]?.name, entry.name);

  // 7. handoff：读 gate 报告，报告与当前代码状态一致
  const handoffJson = run(['handoff', '--json'], project);
  assert.equal(handoffJson.status, 0, handoffJson.stdout + handoffJson.stderr);
  const facts = JSON.parse(handoffJson.stdout) as {
    schemaVersion: number;
    head: string;
    config: { project: string; kitVersion: string };
    gate: {
      status: string;
      ok: boolean;
      stepCount: number;
      applicability: string;
      reportHead: string | null;
    };
  };
  assert.equal(facts.schemaVersion, 1);
  assert.equal(facts.head, baseCommit.slice(0, 7));
  assert.equal(facts.config.project, '演示项目');
  assert.equal(facts.config.kitVersion, KIT_VERSION);
  assert.equal(facts.gate.status, 'present');
  assert.equal(facts.gate.ok, true);
  assert.equal(facts.gate.stepCount, 1);
  assert.equal(facts.gate.applicability, 'current');
  assert.equal(facts.gate.reportHead, baseCommit);

  const handoffHuman = run(['handoff'], project);
  assert.equal(handoffHuman.status, 0, handoffHuman.stdout + handoffHuman.stderr);
  assert.match(handoffHuman.stdout, /- 结果：passed/);
  assert.match(handoffHuman.stdout, /- 步骤数：1/);
  assert.match(handoffHuman.stdout, /- 适用性：当前/);
  assert.deepEqual(stackLines(handoffHuman.stderr), []);
});
