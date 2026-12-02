/**
 * PUSH-01 / G1, G2: the default pre-push guard.
 *
 * Covers:
 * - `flow guard install/status`: 0755, idempotent, conflicting hook (exit 1), --force backup to `.bak`,
 *   non-git exit 2, status installed/outdated/missing/not-git and JSON schemaVersion=1;
 * - the hook is POSIX sh (no Node dependency); run it directly to check pass-through and four rejection kinds;
 * - linked worktree: the hook goes where git actually reads hooks, the token lives in the worktree's own git-dir,
 *   a direct push is blocked and `flow push` passes;
 * - a direct `git push` in a temp repository is blocked (proof the guard really goes red).
 *
 * Writes only to the system temp directory; never touches this repo's `.git/hooks` and never contacts a real remote.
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
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout;
}

function tempDir(prefix = 'flow-guard-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function configureRepo(dir: string): void {
  git(dir, ['config', 'user.name', 'fixture author']);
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
  writeFileSync(join(dir, 'a.txt'), 'content\n', 'utf8');
  commitAll(dir, 'initial commit');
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
  writeFileSync(join(work, 'a.txt'), 'first version\n', 'utf8');
  commitAll(work, 'initial commit');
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

/** Run the hook directly (POSIX sh); cwd decides the git repository. */
function runHook(repo: string): RunResult {
  const result = spawnSync('sh', [hookPath(repo)], { cwd: repo, encoding: 'utf8' });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function writeToken(repo: string, content: string): void {
  writeFileSync(tokenPath(repo), content, { encoding: 'utf8', mode: 0o600 });
}

test('G1a install: writes the built-in hook as 0755; status --json reports installed and schemaVersion=1', () => {
  const dir = makeRepo();

  const install = run(['guard', 'install'], dir);
  assert.equal(install.status, 0, install.stderr);
  assert.match(install.stdout, /installed/i);

  const hook = hookPath(dir);
  assert.ok(existsSync(hook), 'the hook must be written to the git hooks directory');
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

test('G1b install is idempotent: re-installing makes no backup and does not fail', () => {
  const dir = makeRepo();
  assert.equal(run(['guard', 'install'], dir).status, 0);

  const again = run(['guard', 'install'], dir);
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /up to date|installed|unchanged/i);
  assert.equal(existsSync(`${hookPath(dir)}.bak`), false, 'identical content must not produce a backup');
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

test('G1c install: a different hook without --force -> exit 1; --force backs up then overwrites', () => {
  const dir = makeRepo();
  const hook = hookPath(dir);
  mkdirSync(join(dir, '.git', 'hooks'), { recursive: true });
  writeFileSync(hook, '#!/bin/sh\necho old hook\n', { encoding: 'utf8', mode: 0o755 });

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
  assert.equal(readFileSync(hook, 'utf8'), '#!/bin/sh\necho old hook\n', 'without --force the old hook must not change');

  const forced = run(['guard', 'install', '--force'], dir);
  assert.equal(forced.status, 0, forced.stderr);
  assert.match(forced.stdout, /备份|backup/i);
  assert.equal(readFileSync(`${hook}.bak`, 'utf8'), '#!/bin/sh\necho old hook\n');
  assert.equal(readFileSync(hook, 'utf8'), PRE_PUSH_HOOK_SH);
  assert.equal(statSync(hook).mode & 0o777, 0o755);
});

test('G1d status: missing / outdated; a non-git directory makes install exit 2 and status report not-git', () => {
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

test('G2a0 token format: <HEAD> <now+TTL>, TTL defaults to 300s', () => {
  const head = 'a'.repeat(40);
  assert.equal(buildPushToken(head, 1_000_000), `${head} 1300\n`);
  assert.equal(PUSH_TOKEN_TTL_SECONDS, 300);
  assert.equal(buildPushToken(head, 1_000_500, 10), `${head} 1010\n`);
});

test('G2a hook is POSIX sh: no Node dependency, no bash-only syntax', () => {
  assert.match(PRE_PUSH_HOOK_SH, /^#!\/bin\/sh\n/);
  assert.doesNotMatch(PRE_PUSH_HOOK_SH, /\bnode(?:js)?\b/);
  assert.doesNotMatch(PRE_PUSH_HOOK_SH, /\[\[|function\s+\w+\(\)\{|<<</);
  assert.match(PRE_PUSH_HOOK_SH, /flow-push-token/);
  assert.match(PRE_PUSH_HOOK_SH, /--no-verify/);
});

test('G2b hook passes: matching HEAD within the expiry exits 0', () => {
  const dir = makeRepo();
  run(['guard', 'install'], dir);
  const head = git(dir, ['rev-parse', 'HEAD']);
  const expires = Math.floor(Date.now() / 1000) + 300;
  writeToken(dir, `${head} ${expires}\n`);

  const result = runHook(dir);
  assert.equal(result.status, 0, result.stderr);
});

test('G2c hook rejects: missing/expired/HEAD mismatch/malformed -> exit 1 and explains the default guard and --no-verify', () => {
  const dir = makeRepo();
  run(['guard', 'install'], dir);
  const head = git(dir, ['rev-parse', 'HEAD']);
  const now = Math.floor(Date.now() / 1000);

  const cases: Array<{ name: string; content: string | null }> = [
    { name: 'missing', content: null },
    { name: 'expired', content: `${head} ${now - 10}\n` },
    { name: 'HEAD mismatch', content: `${'0'.repeat(40)} ${now + 300}\n` },
    { name: 'malformed (single field)', content: `${head}\n` },
    { name: 'malformed (extra field)', content: `${head} ${now + 300} extra\n` },
    { name: 'malformed (non-hex HEAD)', content: `zzzz ${now + 300}\n` },
    { name: 'malformed (non-integer expiry)', content: `${head} soon\n` },
  ];

  for (const item of cases) {
    if (item.content === null) {
      rmSync(tokenPath(dir), { force: true });
    } else {
      writeToken(dir, item.content);
    }
    const result = runHook(dir);
    assert.equal(result.status, 1, `${item.name} must be blocked`);
    assert.match(result.stderr, /default guard/i, `${item.name} must explain the default guard`);
    assert.match(result.stderr, /--no-verify/, `${item.name} must explain the bypass`);
  }
});

test('G2d a direct git push in a temp repository is blocked (the guard goes red); flow push passes and updates the ref', () => {
  const { work, remote, head: oldHead } = makeRepoWithRemote();
  run(['guard', 'install'], work);

  writeFileSync(join(work, 'b.txt'), 'new commit\n', 'utf8');
  commitAll(work, 'pending push commit');
  const head = git(work, ['rev-parse', 'HEAD']);
  const direct = gitResult(work, ['push', 'origin', 'main']);
  assert.notEqual(direct.status, 0, 'a direct push that skips flow push must be blocked');
  assert.match(direct.stderr, /default guard/i);
  assert.equal(git(remote, ['rev-parse', 'main']), oldHead, 'the remote must not update when the push is blocked');

  writeGateReport(work, head);
  const pushed = run(
    ['push', '--now', '--reason=push after local checks', '--dir', work, '--', 'origin', 'main'],
    work,
  );
  assert.equal(pushed.status, 0, pushed.stderr);
  assert.equal(git(remote, ['rev-parse', 'main']), head);
  assert.equal(existsSync(tokenPath(work)), false, 'the token must be cleaned up after the push');
});

test('G2e linked worktree: hook goes where git reads hooks, token lives in the worktree git-dir, direct push is blocked, flow push passes', () => {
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
    'a hook installed from the worktree must also be visible in the main worktree (git reads common hooks)',
  );

  writeFileSync(join(wt, 'c.txt'), 'worktree commit\n', 'utf8');
  commitAll(wt, 'worktree commit');
  const sideHead = git(wt, ['rev-parse', 'HEAD']);

  const direct = gitResult(wt, ['push', '-u', 'origin', 'side']);
  assert.notEqual(direct.status, 0, 'a direct push from the worktree must also be blocked');
  assert.match(direct.stderr, /default guard/i);

  writeGateReport(wt, sideHead);
  const pushed = run(
    ['push', '--now', '--reason=worktree push', '--dir', wt, '--', '-u', 'origin', 'side'],
    wt,
  );
  assert.equal(pushed.status, 0, pushed.stderr);
  assert.equal(git(remote, ['rev-parse', 'side']), sideHead);
  assert.equal(existsSync(tokenPath(wt)), false);
  assert.equal(git(remote, ['rev-parse', 'main']), mainHead, 'must not update main by mistake');
});
