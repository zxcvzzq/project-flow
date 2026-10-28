/**
 * PUSH-01 / G1、G2：pre-push 默认护栏。
 *
 * 覆盖：
 * - `flow guard install/status`：0755、幂等、不同 hook 冲突（exit 1）、--force 备份 `.bak`、
 *   非 git exit 2、status 的 installed/outdated/missing/not-git 与 JSON schemaVersion=1；
 * - hook 是 POSIX sh（不依赖 Node），直接跑 hook 验证放行与四类拒绝；
 * - linked worktree：hook 装到 git 实际读取的 hooks 目录，令牌在 worktree 自己的 git-dir，
 *   直接 push 被拦、`flow push` 放行；
 * - 临时仓库里直接 `git push` 会被拦（证明护栏真的会红）。
 *
 * 只写系统临时目录；不触碰本仓库 `.git/hooks`，不连任何真实远端。
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRE_PUSH_HOOK_SH, PUSH_TOKEN_TTL_SECONDS, buildPushToken } from '../src/core/hook.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const GATE_REPORT_RELATIVE = join('docs', 'engineering', 'evidence', 'gate-latest.json');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function gitResult(cwd: string, args: string[]): RunResult {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  return { status: result.status, stdout: result.stdout.trim(), stderr: result.stderr };
}

function git(cwd: string, args: string[]): string {
  const result = gitResult(cwd, args);
  assert.equal(result.status, 0, `git ${args.join(' ')} 失败：${result.stderr}`);
  return result.stdout;
}

function tempDir(prefix = 'flow-guard-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function configureRepo(dir: string): void {
  git(dir, ['config', 'user.name', '夹具作者']);
  git(dir, ['config', 'user.email', 'fixture@example.com']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
}

function commitAll(dir: string, message: string): void {
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-m', message]);
}

function makeRepo(): string {
  const dir = tempDir();
  git(dir, ['init', '-b', 'main']);
  configureRepo(dir);
  writeFileSync(join(dir, 'a.txt'), '内容\n', 'utf8');
  commitAll(dir, '初始提交');
  return dir;
}

function gitDir(dir: string): string {
  return git(dir, ['rev-parse', '--absolute-git-dir']);
}

function hooksPath(dir: string): string {
  return git(dir, ['rev-parse', '--path-format=absolute', '--git-path', 'hooks']);
}

function hookPath(dir: string): string {
  return join(hooksPath(dir), 'pre-push');
}

function tokenPath(dir: string): string {
  return join(gitDir(dir), 'flow-push-token');
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function makeRepoWithRemote(): {
  base: string;
  work: string;
  remote: string;
  head: string;
} {
  const base = tempDir();
  const remote = join(base, 'remote.git');
  git(base, ['init', '--bare', remote]);
  git(remote, ['symbolic-ref', 'HEAD', 'refs/heads/main']);
  const work = join(base, 'work');
  mkdirSync(work);
  git(work, ['init', '-b', 'main']);
  configureRepo(work);
  writeFileSync(join(work, 'a.txt'), '第一版\n', 'utf8');
  commitAll(work, '初始提交');
  git(work, ['remote', 'add', 'origin', remote]);
  git(work, ['push', '-u', 'origin', 'main']);
  return { base, work, remote, head: git(work, ['rev-parse', 'HEAD']) };
}

function writeGateReport(dir: string, head: string, ok = true): void {
  mkdirSync(join(dir, 'docs', 'engineering', 'evidence'), { recursive: true });
  writeFileSync(
    join(dir, GATE_REPORT_RELATIVE),
    `${JSON.stringify({
      head,
      worktreeHash: sha256(''),
      worktreeDirty: false,
      ok,
      steps: [],
      ranAt: new Date().toISOString(),
    })}\n`,
    'utf8',
  );
}

/** 直接跑 hook（POSIX sh）；cwd 决定 git 仓库。 */
function runHook(repo: string): RunResult {
  const result = spawnSync('sh', [hookPath(repo)], { cwd: repo, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function writeToken(repo: string, content: string): void {
  writeFileSync(tokenPath(repo), content, { encoding: 'utf8', mode: 0o600 });
}

test('G1a install：写 0755 的内置 hook，status --json 报 installed 且 schemaVersion=1', () => {
  const dir = makeRepo();

  const install = run(['guard', 'install'], dir);
  assert.equal(install.status, 0, install.stderr);
  assert.match(install.stdout, /已安装/);

  const hook = hookPath(dir);
  assert.ok(existsSync(hook), 'hook 应写到 git hooks 目录');
  assert.equal(statSync(hook).mode & 0o777, 0o755);
  assert.equal(readFileSync(hook, 'utf8'), PRE_PUSH_HOOK_SH);

  const status = run(['guard', 'status', '--json'], dir);
  assert.equal(status.status, 0, status.stderr);
  assert.equal(status.stderr, '');
  const data = JSON.parse(status.stdout) as {
    schemaVersion: number;
    status: string;
    hookPath: string;
    gitDir: string;
    executable: boolean;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.status, 'installed');
  assert.equal(data.hookPath, hook);
  assert.equal(data.gitDir, gitDir(dir));
  assert.equal(data.executable, true);
});

test('G1b install 幂等：重复安装不备份、不失败', () => {
  const dir = makeRepo();
  assert.equal(run(['guard', 'install'], dir).status, 0);

  const again = run(['guard', 'install'], dir);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /已是最新|已安装/);
  assert.equal(existsSync(`${hookPath(dir)}.bak`), false, '内容相同不应产生备份');
  assert.equal(readFileSync(hookPath(dir), 'utf8'), PRE_PUSH_HOOK_SH);

  const jsonAgain = run(['guard', 'install', '--json'], dir);
  assert.equal(jsonAgain.status, 0, jsonAgain.stderr);
  const data = JSON.parse(jsonAgain.stdout) as {
    schemaVersion: number;
    action: string;
    hookPath: string;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.action, 'unchanged');
  assert.equal(data.hookPath, hookPath(dir));
});

test('G1c install：已有不同 hook 无 --force → exit 1；--force 先备份再覆盖', () => {
  const dir = makeRepo();
  const hook = hookPath(dir);
  mkdirSync(join(dir, '.git', 'hooks'), { recursive: true });
  writeFileSync(hook, '#!/bin/sh\necho 旧 hook\n', { encoding: 'utf8', mode: 0o755 });

  const refused = run(['guard', 'install', '--json'], dir);
  assert.equal(refused.status, 1);
  assert.equal(refused.stderr, '');
  const envelope = JSON.parse(refused.stdout) as {
    schemaVersion: number;
    ok: boolean;
    error: { code: string; message: string; hint?: string };
  };
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error.code, 'conflict');
  assert.match(envelope.error.message, /pre-push/);
  assert.equal(readFileSync(hook, 'utf8'), '#!/bin/sh\necho 旧 hook\n', '未 --force 时不得改旧 hook');

  const forced = run(['guard', 'install', '--force'], dir);
  assert.equal(forced.status, 0, forced.stderr);
  assert.match(forced.stdout, /备份/);
  assert.equal(readFileSync(`${hook}.bak`, 'utf8'), '#!/bin/sh\necho 旧 hook\n');
  assert.equal(readFileSync(hook, 'utf8'), PRE_PUSH_HOOK_SH);
  assert.equal(statSync(hook).mode & 0o777, 0o755);
});

test('G1d status：missing / outdated；非 git 目录 install exit 2、status 报 not-git', () => {
  const dir = makeRepo();

  const missing = run(['guard', 'status', '--json'], dir);
  assert.equal(missing.status, 0);
  assert.equal(
    (JSON.parse(missing.stdout) as { status: string }).status,
    'missing',
  );

  writeFileSync(hookPath(dir), '#!/bin/sh\nexit 0\n', { encoding: 'utf8', mode: 0o755 });
  const outdated = run(['guard', 'status', '--json'], dir);
  assert.equal(
    (JSON.parse(outdated.stdout) as { status: string }).status,
    'outdated',
  );

  const plain = tempDir();
  const notGitInstall = run(['guard', 'install'], plain);
  assert.equal(notGitInstall.status, 2);
  assert.match(notGitInstall.stderr, /git/i);

  const notGitStatus = run(['guard', 'status', '--json'], plain);
  assert.equal(notGitStatus.status, 0);
  const data = JSON.parse(notGitStatus.stdout) as {
    schemaVersion: number;
    status: string;
    hookPath: string | null;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.status, 'not-git');
  assert.equal(data.hookPath, null);
});

test('G2a0 令牌格式：<HEAD> <now+TTL>，TTL 默认 300s', () => {
  const head = 'a'.repeat(40);
  assert.equal(buildPushToken(head, 1_000_000), `${head} 1300\n`);
  assert.equal(PUSH_TOKEN_TTL_SECONDS, 300);
  assert.equal(buildPushToken(head, 1_000_500, 10), `${head} 1010\n`);
});

test('G2a hook 是 POSIX sh：不依赖 Node，不含 bash 专属语法', () => {
  assert.match(PRE_PUSH_HOOK_SH, /^#!\/bin\/sh\n/);
  assert.doesNotMatch(PRE_PUSH_HOOK_SH, /\bnode(?:js)?\b/);
  assert.doesNotMatch(PRE_PUSH_HOOK_SH, /\[\[|function\s+\w+\(\)\{|<<</);
  assert.match(PRE_PUSH_HOOK_SH, /flow-push-token/);
  assert.match(PRE_PUSH_HOOK_SH, /--no-verify/);
});

test('G2b hook 放行：HEAD 匹配且在有效期内 exit 0', () => {
  const dir = makeRepo();
  run(['guard', 'install'], dir);
  const head = git(dir, ['rev-parse', 'HEAD']);
  const expires = Math.floor(Date.now() / 1000) + 300;
  writeToken(dir, `${head} ${expires}\n`);

  const result = runHook(dir);
  assert.equal(result.status, 0, result.stderr);
});

test('G2c hook 拒绝：缺失/过期/HEAD 不匹配/格式非法 → exit 1 且说明默认护栏与 --no-verify', () => {
  const dir = makeRepo();
  run(['guard', 'install'], dir);
  const head = git(dir, ['rev-parse', 'HEAD']);
  const now = Math.floor(Date.now() / 1000);

  const cases: Array<{ name: string; content: string | null }> = [
    { name: '缺失', content: null },
    { name: '过期', content: `${head} ${now - 10}\n` },
    { name: 'HEAD 不匹配', content: `${'0'.repeat(40)} ${now + 300}\n` },
    { name: '格式非法（单字段）', content: `${head}\n` },
    { name: '格式非法（多余字段）', content: `${head} ${now + 300} extra\n` },
    { name: '格式非法（非十六进制 HEAD）', content: `zzzz ${now + 300}\n` },
    { name: '格式非法（过期时间非整数）', content: `${head} soon\n` },
  ];

  for (const item of cases) {
    if (item.content === null) {
      rmSync(tokenPath(dir), { force: true });
    } else {
      writeToken(dir, item.content);
    }
    const result = runHook(dir);
    assert.equal(result.status, 1, `${item.name} 应被拦截`);
    assert.match(result.stderr, /默认护栏/, `${item.name} 应说明默认护栏`);
    assert.match(result.stderr, /--no-verify/, `${item.name} 应说明绕过方式`);
  }
});

test('G2d 临时仓库里直接 git push 被拦（护栏会红）；flow push 放行后 ref 更新', () => {
  const { work, remote, head: oldHead } = makeRepoWithRemote();
  run(['guard', 'install'], work);

  writeFileSync(join(work, 'b.txt'), '新提交\n', 'utf8');
  commitAll(work, '待推送提交');
  const head = git(work, ['rev-parse', 'HEAD']);
  const direct = gitResult(work, ['push', 'origin', 'main']);
  assert.notEqual(direct.status, 0, '未走 flow push 的直接推送必须被拦');
  assert.match(direct.stderr, /默认护栏/);
  assert.equal(git(remote, ['rev-parse', 'main']), oldHead, '被拦时远端不得更新');

  writeGateReport(work, head);
  const pushed = run(
    ['push', '--now', '--reason=本地校验后推送', '--dir', work, '--', 'origin', 'main'],
    work,
  );
  assert.equal(pushed.status, 0, pushed.stderr);
  assert.equal(git(remote, ['rev-parse', 'main']), head);
  assert.equal(existsSync(tokenPath(work)), false, '推送后必须清理令牌');
});

test('G2e linked worktree：hook 装到 git 实际读取的 hooks，令牌在 worktree git-dir，直推被拦、flow push 放行', () => {
  const { base, work, remote, head: mainHead } = makeRepoWithRemote();
  const wt = join(base, 'wt');
  git(work, ['worktree', 'add', '-b', 'side', wt]);
  configureRepo(wt);

  const install = run(['guard', 'install'], wt);
  assert.equal(install.status, 0, install.stderr);
  assert.equal(hookPath(wt), join(git(work, ['rev-parse', '--absolute-git-dir']), 'hooks', 'pre-push'));

  const statusFromMain = run(['guard', 'status', '--json'], work);
  assert.equal(
    (JSON.parse(statusFromMain.stdout) as { status: string }).status,
    'installed',
    'worktree 安装的 hook 在主工作树也应可见（git 读 common hooks）',
  );

  writeFileSync(join(wt, 'c.txt'), 'worktree 提交\n', 'utf8');
  commitAll(wt, 'worktree 提交');
  const sideHead = git(wt, ['rev-parse', 'HEAD']);

  const direct = gitResult(wt, ['push', '-u', 'origin', 'side']);
  assert.notEqual(direct.status, 0, 'worktree 里的直接推送也必须被拦');
  assert.match(direct.stderr, /默认护栏/);

  writeGateReport(wt, sideHead);
  const pushed = run(
    ['push', '--now', '--reason=worktree 推送', '--dir', wt, '--', '-u', 'origin', 'side'],
    wt,
  );
  assert.equal(pushed.status, 0, pushed.stderr);
  assert.equal(git(remote, ['rev-parse', 'side']), sideHead);
  assert.equal(existsSync(tokenPath(wt)), false);
  assert.equal(git(remote, ['rev-parse', 'main']), mainHead, '不得误更新 main');
});
