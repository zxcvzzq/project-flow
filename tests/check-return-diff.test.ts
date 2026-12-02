/**
 * P1C-01 A: `check-return --base` actual-diff comparison (CR-12).
 *
 * Every case uses a temporary git repository plus a temporary task package/receipt; the kit is never read and the workspace repo is never modified.
 * Exit codes are asserted on a real CLI subprocess (not the core function), matching the Q1-Q5 verification method.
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
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function tempDir(t: TestContext, prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function configureRepo(repo: string): void {
  git(repo, ['config', 'user.name', 'Fixture Author']);
  git(repo, ['config', 'user.email', 'fixture@example.com']);
  git(repo, ['config', 'commit.gpgsign', 'false']);
}

/** Temp git repo whose baseline commit has src/app.ts and src/other.ts; returns the baseline commit. */
function makeRepo(t: TestContext): { repo: string; base: string } {
  const repo = tempDir(t, 'flow-cr12-repo-');
  git(repo, ['init', '-q', '-b', 'main']);
  configureRepo(repo);
  mkdirSync(join(repo, 'src'), { recursive: true });
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 1;\n', 'utf8');
  writeFileSync(join(repo, 'src', 'other.ts'), 'export const other = 1;\n', 'utf8');
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', 'baseline']);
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
 * The task package and receipt live in a temp directory outside the repo by default: `--base` counts untracked files inside the repo as actual changes,
 * so only the source paths under test participate in CR-12. The "exclude the receipt itself" case moves the receipt into the repo separately.
 */
function makeFixture(t: TestContext, declared: string[]): Fixture {
  const dir = tempDir(t, 'flow-cr12-fixture-');
  const task = join(dir, 'task.json');
  writeFileSync(
    task,
    JSON.stringify({
      id: 'T-DIFF',
      title: 'Actual-diff comparison',
      role: 'builder',
      objective: 'Verify CR-12',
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

/** Assert there is no [error] line from any rule other than the given one ("CR-12 only"). */
function assertOnlyRuleInErrors(stdout: string, rule: string): void {
  const errorLines = stdout.split('\n').filter((line) => line.startsWith('[error]'));
  assert.ok(errorLines.length > 0, `no [error] line: ${stdout}`);
  for (const line of errorLines) {
    assert.match(line, new RegExp(`\\[error\\] ${rule} `), `must not fire another rule: ${line}`);
  }
}

test('Q1 actual changes match the declaration: exit 0, no CR-12; the committed diff passes too', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);

  // Working-tree change (git status path)
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  const working = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);
  assert.equal(working.status, 0, working.stdout + working.stderr);
  assert.doesNotMatch(working.stdout, /CR-12/);
  assert.doesNotMatch(working.stdout, /\[error\]/);
  assert.doesNotMatch(working.stderr, /limited scope/);

  // Committed change (git diff --name-only path)
  git(repo, ['add', '-A']);
  git(repo, ['commit', '-m', 'implement']);
  const committed = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);
  assert.equal(committed.status, 0, committed.stdout + committed.stderr);
  assert.doesNotMatch(committed.stdout, /CR-12/);
  assert.match(committed.stdout, /errors=0/);
});

test('Q2 one extra undeclared file actually changed: exit 1, CR-12 only, names the path', (t) => {
  const { repo, base } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');
  writeFileSync(join(repo, 'src', 'extra.ts'), 'export const extra = true;\n', 'utf8');

  const result = run(checkReturnArgs(fixture, repo, [`--base=${base}`]), repo);

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /CR-12/);
  assert.match(result.stdout, /src\/extra\.ts/);
  assert.match(result.stdout, /not declared/);
  assert.match(result.stdout, /errors=1/);
  assertOnlyRuleInErrors(result.stdout, 'CR-12');
  for (const other of IMPLEMENTED_RULES) {
    if (other === 'CR-12') continue;
    assert.doesNotMatch(result.stdout, new RegExp(other), `must not fire ${other}`);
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

test('Q3 declared but not actually changed: exit 0 plus a warning only, not blocking', (t) => {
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

test('Q5 invalid --base / non-git repo / empty --base: exit 2, no stack trace', (t) => {
  const { repo } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);

  const invalid = run(checkReturnArgs(fixture, repo, ['--base=does-not-exist']), repo);
  assert.equal(invalid.status, 2, invalid.stdout + invalid.stderr);
  assert.match(invalid.stderr, /--base/);
  assert.match(invalid.stderr, /Use a commit, branch or tag/);
  assert.equal(invalid.stdout.trim(), '');
  assert.deepEqual(invalid.stderr.split('\n').filter((line) => /^\s+at\s+/.test(line)), []);

  const plain = tempDir(t, 'flow-cr12-nongit-');
  const nonGit = run(checkReturnArgs(fixture, plain, ['--base=HEAD']), plain);
  assert.equal(nonGit.status, 2, nonGit.stdout + nonGit.stderr);
  assert.match(nonGit.stderr, /--base/);
  assert.match(nonGit.stderr, /Run inside a git repository/);
  assert.deepEqual(nonGit.stderr.split('\n').filter((line) => /^\s+at\s+/.test(line)), []);

  const empty = run(
    ['check-return', `--task=${fixture.task}`, `--receipt=${fixture.receipt}`, '--base='],
    repo,
  );
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /--base/);
});

test('Q4 without --base: original exit 0 behaviour, stderr carries the limited-scope warning; same outside git', (t) => {
  const { repo } = makeRepo(t);
  const fixture = makeFixture(t, ['src/app.ts']);
  writeFileSync(join(repo, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');

  const gitRepo = run(checkReturnArgs(fixture, repo), repo);
  assert.equal(gitRepo.status, 0, gitRepo.stdout + gitRepo.stderr);
  assert.match(gitRepo.stderr, /limited scope/);
  assert.match(gitRepo.stderr, /--base/);
  assert.doesNotMatch(gitRepo.stdout, /CR-12/);
  assert.match(gitRepo.stdout, /errors=0/);

  const plain = tempDir(t, 'flow-cr12-nongit-ok-');
  const nonGit = run(checkReturnArgs(fixture, plain), plain);
  assert.equal(nonGit.status, 0, nonGit.stdout + nonGit.stderr);
  assert.match(nonGit.stderr, /limited scope/);
  assert.doesNotMatch(nonGit.stdout, /CR-12/);
});

test('a receipt inside the repo is excluded, never counted as an undeclared change', (t) => {
  const { repo, base } = makeRepo(t);
  // The task package stays outside the repo; the receipt goes inside untracked with a Chinese filename (plain porcelain would escape it).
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
