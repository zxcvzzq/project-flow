/**
 * P1C-01 A：`check-return --base` 实际 diff 对照（CR-12）。
 *
 * 全部用临时 git 仓库 + 临时任务包/回执；不读启动包、不改工作区仓库。
 * 退出码断言的是真实 CLI 子进程（不是核心函数），与 Q1—Q5 的验证方法一致。
 */

import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

const IMPLEMENTED_RULES = [
  'CR-01',
  'CR-02',
  'CR-04',
  'CR-05',
  'CR-06',
  'CR-07',
  'CR-08',
  'CR-09',
  'CR-11',
  'CR-12',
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

function git(repo: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} 失败：${result.stderr}`);
  return result.stdout.trim();
}

function tempDir(t: TestContext, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function configureRepo(repo: string): void {
  git(repo, ['config', 'user.name', '夹具作者']);
  git(repo, ['config', 'user.email', 'fixture@example.com']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
}

/** 临时 git 仓库：基线提交里有 src/app.ts 与 src/other.ts，返回基线 commit。 */
function makeRepo(t: TestContext): { repo: string; base: string } {
  const repo = tempDir(t, 'flow-cr12-repo-');
  git(repo, ['init', '-q', '-b', 'main']);
  configureRepo(repo);
  mkdirSync(join(repo, 'src'), { recursive: true });
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 1;\n', 'utf8');
  writeFileSync(join(repo, 'src', 'other.ts'), 'export const other = 1;\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', '基线']);
  return { repo, base: git(repo, ['rev-parse', 'HEAD']) };
}

interface Fixture {
  task: string;
  receipt: string;
}

const RECEIPT_HEADER = (entries: string[]): string => `---
title: 交付记录 · T-DIFF
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-10-25
verified_against: HEAD
---

# 交付记录：T-DIFF

## 变更文件

${entries.map((entry) => `- \`${entry}\``).join('\n')}

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 E1、E2 通过。

## 未验证

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。
`;

/**
 * 任务包与回执默认放进仓库外的临时目录：`--base` 会把仓库内未跟踪文件算进实际改动，
 * 这里只让被测源码路径参与 CR-12。需要验证“回执自身排除”的用例再单独把回执搬进仓库。
 */
function makeFixture(t: TestContext, declared: string[]): Fixture {
  const dir = tempDir(t, 'flow-cr12-fixture-');
  const task = join(dir, 'task.json');
  writeFileSync(
    task,
    JSON.stringify({
      id: 'T-DIFF',
      title: '实际 diff 对照',
      role: 'builder',
      objective: '验证 CR-12',
      criteria: [{ id: 'E1' }, { id: 'E2' }],
      allowed_paths: ['src/app.ts', 'src/other.ts'],
      forbidden_paths: [],
      reviewer: '审查人',
    }),
    'utf8',
  );
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, RECEIPT_HEADER(declared), 'utf8');
  return { task, receipt };
}

function checkReturnArgs(fixture: Fixture, repo: string, extra: string[] = []): string[] {
  return [
    'check-return',
    `--task=${fixture.task}`,
    `--receipt=${fixture.receipt}`,
    `--repo=${repo}`,
    ...extra,
  ];
}

/** 断言某个 finding 规则之外没有别的 [error] 行（“仅 CR-12”）。 */
function assertOnlyRuleInErrors(stdout: string, rule: string): void {
  const errorLines = stdout.split('\n').filter((line) => line.startsWith('[error]'));
  assert.ok(errorLines.length > 0, `没有 [error] 行：${stdout}`);
  for (const line of errorLines) {
    assert.match(line, new RegExp(`\\[error\\] ${rule} `), `不应命中其他规则：${line}`);
  }
}

test('Q1 实际改动与声明一致：exit 0，无 CR-12；提交后的 diff 同样通过', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);

  // 工作区改动（git status 路径）
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  const working = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);
  assert.equal(working.status, 0, working.stdout + working.stderr);
  assert.doesNotMatch(working.stdout, /CR-12/);
  assert.doesNotMatch(working.stdout, /\[error\]/);
  assert.doesNotMatch(working.stderr, /范围受限/);

  // 提交后的改动（git diff --name-only 路径）
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', '实现']);
  const committed = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);
  assert.equal(committed.status, 0, committed.stdout + committed.stderr);
  assert.doesNotMatch(committed.stdout, /CR-12/);
  assert.match(committed.stdout, /errors=0/);
});

test('Q2 实际多改一个未声明文件：exit 1，仅 CR-12，点名路径', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  writeFileSync(join(repo, 'src', 'extra.ts'), 'export const extra = true;\n', 'utf8');

  const result = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /CR-12/);
  assert.match(result.stdout, /src\/extra\.ts/);
  assert.match(result.stdout, /未.*声明/);
  assert.match(result.stdout, /errors=1/);
  assertOnlyRuleInErrors(result.stdout, 'CR-12');
  for (const other of IMPLEMENTED_RULES) {
    if (other === 'CR-12') continue;
    assert.doesNotMatch(result.stdout, new RegExp(other), `不应命中 ${other}`);
  }

  const json = run(checkReturnArgs(fixture, repo, [`--base=${base}`, '--json']), repo);
  assert.equal(json.status, 1);
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: Array<{ rule: string; severity: string; message: string }>;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.summary.errors, 1);
  assert.equal(data.findings.length, 1);
  assert.equal(data.findings[0]?.rule, 'CR-12');
  assert.equal(data.findings[0]?.severity, 'error');
  assert.match(data.findings[0]?.message ?? '', /src\/extra\.ts/);
});

test('Q3 声明了但实际没改：exit 0 + 只 warning，不阻断', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts', 'src/other.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');

  const result = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /\[warning\] CR-12/);
  assert.match(result.stdout, /src\/other\.ts/);
  assert.match(result.stdout, /errors=0/);
  assert.match(result.stdout, /warnings=1/);
  assert.doesNotMatch(result.stdout, /\[error\]/);

  const json = run(checkReturnArgs(fixture, repo, [`--base=${base}`, '--json']), repo);
  assert.equal(json.status, 0);
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: Array<{ rule: string; severity: string; message: string }>;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.deepEqual(data.summary, { errors: 0, warnings: 1 });
  assert.equal(data.findings.length, 1);
  assert.equal(data.findings[0]?.rule, 'CR-12');
  assert.equal(data.findings[0]?.severity, 'warning');
  assert.match(data.findings[0]?.message ?? '', /src\/other\.ts/);
});

test('Q5 --base 非法 / 非 git 仓库 / --base 空值：exit 2，无堆栈', (t) => {
  const { repo } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);

  const invalid = run(checkReturnArgs(fixture, repo, ['--base=does-not-exist']), repo);
  assert.equal(invalid.status, 2, invalid.stdout + invalid.stderr);
  assert.match(invalid.stderr, /--base/);
  assert.match(invalid.stderr, /修法/);
  assert.equal(invalid.stdout.trim(), '');
  assert.deepEqual(invalid.stderr.split('\n').filter((line) => /^\s+at\s+/.test(line)), []);

  const plain = tempDir(t, 'flow-cr12-nongit-');
  const nonGit = run(checkReturnArgs(fixture, plain, ['--base=HEAD']), plain);
  assert.equal(nonGit.status, 2, nonGit.stdout + nonGit.stderr);
  assert.match(nonGit.stderr, /--base/);
  assert.match(nonGit.stderr, /修法/);
  assert.deepEqual(nonGit.stderr.split('\n').filter((line) => /^\s+at\s+/.test(line)), []);

  const empty = run(
    ['check-return', `--task=${fixture.task}`, `--receipt=${fixture.receipt}`, '--base='],
    repo,
  );
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /--base/);
});

test('Q4 不带 --base：原行为 exit 0，stderr 有范围受限 warning；非 git 同理', (t) => {
  const { repo } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');

  const gitRepo = run(checkReturnArgs(fixture, repo), repo);
  assert.equal(gitRepo.status, 0, gitRepo.stdout + gitRepo.stderr);
  assert.match(gitRepo.stderr, /范围受限/);
  assert.match(gitRepo.stderr, /--base/);
  assert.doesNotMatch(gitRepo.stdout, /CR-12/);
  assert.match(gitRepo.stdout, /errors=0/);

  const plain = tempDir(t, 'flow-cr12-nongit-ok-');
  const nonGit = run(checkReturnArgs(fixture, plain), plain);
  assert.equal(nonGit.status, 0, nonGit.stdout + nonGit.stderr);
  assert.match(nonGit.stderr, /范围受限/);
  assert.doesNotMatch(nonGit.stdout, /CR-12/);
});

test('回执文件在仓库内时被排除，不把回执自身算成未声明改动', (t) => {
  const { repo, base } = makeRepo(t);
  // 任务包留在仓库外；回执放进仓库内且未跟踪，文件名带中文（plain porcelain 会转义）。
  const outside = makeFixture(t, ['src/app.ts']);
  const tasksDir = join(repo, 'docs', 'engineering', 'tasks');
  mkdirSync(tasksDir, { recursive: true });
  const receipt = join(tasksDir, '交付-测试.md');
  writeFileSync(receipt, RECEIPT_HEADER(['src/app.ts']), 'utf8');
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');

  const result = run(
    ['check-return', `--task=${outside.task}`, `--receipt=${receipt}`, `--repo=${repo}`, `--base=${base}`],
    repo,
  );

  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.doesNotMatch(result.stdout, /CR-12/);
  assert.doesNotMatch(result.stdout, /交付-测试/);
  assert.match(result.stdout, /errors=0/);
});
