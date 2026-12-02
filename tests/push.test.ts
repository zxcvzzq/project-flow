/**
 * PUSH-01 / P1-P4, P6: `flow push` check order, review package as_of, token lifecycle and run log.
 *
 * Everything runs on local bare repositories inside the system temp directory; no network, no real remote.
 * Tests were written first (they should be red before the implementation is wired up), then implemented.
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
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const GATE_REPORT_RELATIVE = join('docs', 'engineering', 'evidence', 'gate-latest.json');
const RUN_LOG_RELATIVE = join('docs', 'engineering', 'evidence', 'runs.jsonl');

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

function tempDir(prefix = 'flow-push-'): string {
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

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

interface Repo {
  base: string;
  work: string;
  remote: string;
}

/** Local bare remote + a worktree whose initial commit is already pushed; returns the current HEAD. */
function makeRepoWithRemote(): Repo & { head: string } {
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

function installGuard(dir: string): void {
  const result = run(['guard', 'install', '--dir', dir], dir);
  assert.equal(result.status, 0, result.stderr);
}

function gitDir(dir: string): string {
  return git(dir, ['rev-parse', '--absolute-git-dir']);
}

function tokenPath(dir: string): string {
  return join(gitDir(dir), 'flow-push-token');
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

/** Clean worktree + a passing report for the current HEAD: baseline for every non-validation case. */
function readyRepo(): Repo & { head: string } {
  const repo = makeRepoWithRemote();
  installGuard(repo.work);
  writeFileSync(join(repo.work, 'b.txt'), 'pending push\n', 'utf8');
  commitAll(repo.work, 'pending push commit');
  const head = git(repo.work, ['rev-parse', 'HEAD']);
  writeGateReport(repo.work, head);
  return { ...repo, head };
}

function reviewFile(base: string, asOf: string): string {
  const path = join(base, 'review-package.md');
  writeFileSync(
    path,
    ['# Change batch review pack', '', '- as_of：' + asOf, '', '## Suggested next steps (awaiting human judgment)', ''].join('\n'),
    'utf8',
  );
  return path;
}

function readRuns(dir: string): Array<Record<string, unknown>> {
  const path = join(dir, RUN_LOG_RELATIVE);
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function assertSingleJsonObject(result: RunResult): Record<string, unknown> {
  assert.equal(result.stderr, '');
  const lines = result.stdout.trim().split('\n');
  assert.equal(lines.length, 1, '--json stdout must be one single object');
  return JSON.parse(lines[0] ?? '') as Record<string, unknown>;
}

// ---- P1: check order and exit codes ----

test('P1a non-git directory -> exit 2', () => {
  const dir = tempDir();
  const result = run(['push', '--now', '--reason=test', '--dir', dir]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /git/i);

  const json = run(['push', '--now', '--reason=test', '--dir', dir, '--json']);
  const envelope = assertSingleJsonObject(json);
  assert.equal(json.status, 2);
  assert.equal(envelope.schemaVersion, 1);
  assert.equal((envelope.error as { code: string }).code, 'input');
});

test('P1b dirty worktree -> exit 1, checked before the combined --review/--now rejection (order)', () => {
  const repo = readyRepo();
  writeFileSync(join(repo.work, 'dirty.txt'), 'untracked change\n', 'utf8');

  const dirty = run(['push', '--now', '--reason=test', '--dir', repo.work]);
  assert.equal(dirty.status, 1);
  assert.match(dirty.stderr, /dirty/i);

  // Combining --review/--now normally exits 2; a dirty worktree must report 1 first, proving the order.
  const both = run([
    'push',
    '--review=/nope/missing.md',
    '--now',
    '--reason=test',
    '--dir',
    repo.work,
  ]);
  assert.equal(both.status, 1);
});

test('P1c gate report missing/bad JSON/not current/failed -> exit 1 and asks to re-run gate', () => {
  const repo = readyRepo();
  const reportPath = join(repo.work, GATE_REPORT_RELATIVE);

  const cases: Array<{ name: string; text: string | null; patch?: (value: Record<string, unknown>) => void }> = [
    { name: 'missing', text: null },
    { name: 'bad JSON', text: '{ not JSON' },
    {
      name: 'stale HEAD',
      text: '',
      patch: (value) => {
        value.head = '0'.repeat(40);
      },
    },
    {
      name: 'stale worktree hash',
      text: '',
      patch: (value) => {
        value.worktreeHash = sha256('another state');
      },
    },
    {
      name: 'failed',
      text: '',
      patch: (value) => {
        value.ok = false;
      },
    },
  ];

  for (const item of cases) {
    if (item.text === null) {
      rmSync(reportPath, { force: true });
    } else if (item.text !== '') {
      writeFileSync(reportPath, item.text, 'utf8');
    } else {
      const value: Record<string, unknown> = {
        head: repo.head,
        worktreeHash: sha256(''),
        worktreeDirty: false,
        ok: true,
        steps: [],
        ranAt: new Date().toISOString(),
      };
      item.patch?.(value);
      writeFileSync(reportPath, `${JSON.stringify(value)}\n`, 'utf8');
    }

    const result = run(
      ['push', '--now', '--reason=test', '--dir', repo.work, '--', 'origin', 'main'],
      repo.work,
    );
    assert.equal(result.status, 1, `${item.name} must be rejected`);
    assert.match(result.stderr, /gate/i, `${item.name} must mention gate`);
  }
});

test('P1d --review with --now -> 2; neither -> 1; --now without a reason -> 2', () => {
  const repo = readyRepo();

  const both = run(
    ['push', '--review=/nope/missing.md', '--now', '--reason=test', '--dir', repo.work],
    repo.work,
  );
  assert.equal(both.status, 2);

  const none = run(['push', '--dir', repo.work], repo.work);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /--review|--now/);

  const emptyReason = run(['push', '--now', '--reason=', '--dir', repo.work], repo.work);
  assert.equal(emptyReason.status, 2);

  const missingReason = run(['push', '--now', '--dir', repo.work], repo.work);
  assert.equal(missingReason.status, 2);
});

test('P1e gate validation runs before the --review/--now conflict check (order)', () => {
  const repo = makeRepoWithRemote();
  installGuard(repo.work);
  writeFileSync(join(repo.work, 'b.txt'), 'pending push\n', 'utf8');
  commitAll(repo.work, 'pending push commit');
  // No gate report: the missing gate must win over the combined --review/--now exit 2.
  const result = run(
    ['push', '--review=/nope/missing.md', '--now', '--reason=test', '--dir', repo.work],
    repo.work,
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /gate/i);
});

// ---- P2: review package as_of ----

test('P2a --review file missing/unreadable -> exit 2', () => {
  const repo = readyRepo();
  const result = run(
    ['push', `--review=${join(repo.base, 'missing.md')}`, '--dir', repo.work],
    repo.work,
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /review package|does not exist|cannot be read/i);
});

test('P2b no as_of line / as_of does not match HEAD -> exit 1; full or prefix match passes (dry-run)', () => {
  const repo = readyRepo();

  const noAsOf = join(repo.base, 'no-as-of.md');
  writeFileSync(noAsOf, '# Review pack\n\nNo as_of.\n', 'utf8');
  const missing = run(['push', `--review=${noAsOf}`, '--dir', repo.work], repo.work);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /as_of/);

  const mismatch = reviewFile(repo.base, 'deadbeef');
  const stale = run(['push', `--review=${mismatch}`, '--dir', repo.work], repo.work);
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /as_of|HEAD/);

  const unknown = reviewFile(repo.base, 'unknown');
  assert.equal(
    run(['push', `--review=${unknown}`, '--dir', repo.work], repo.work).status,
    1,
  );

  const full = reviewFile(repo.base, repo.head);
  const fullRun = run(
    ['push', `--review=${full}`, '--dir', repo.work, '--dry-run'],
    repo.work,
  );
  assert.equal(fullRun.status, 0, fullRun.stderr);
  assert.match(fullRun.stdout, /git push/);

  const prefix = reviewFile(repo.base, repo.head.slice(0, 7));
  const prefixRun = run(
    ['push', `--review=${prefix}`, '--dir', repo.work, '--dry-run'],
    repo.work,
  );
  assert.equal(prefixRun.status, 0, prefixRun.stderr);
});

// ---- P3: token and execution ----

test('P3a --dry-run only validates: no token, no push, no run log', () => {
  const repo = readyRepo();
  const before = git(repo.remote, ['rev-parse', 'main']);

  const result = run(
    ['push', '--now', '--reason=dry run', '--dir', repo.work, '--dry-run', '--', 'origin', 'main'],
    repo.work,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /dry-run/);
  assert.match(result.stdout, /git push origin main/);
  assert.equal(existsSync(tokenPath(repo.work)), false, 'dry-run writes no token');
  assert.equal(git(repo.remote, ['rev-parse', 'main']), before, 'dry-run pushes nothing');
  assert.deepEqual(readRuns(repo.work), [], 'dry-run writes no run log');

  const json = run(
    ['push', '--now', '--reason=dry run', '--dir', repo.work, '--dry-run', '--json', '--', 'origin', 'main'],
    repo.work,
  );
  const data = assertSingleJsonObject(json);
  assert.equal(json.status, 0);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.dryRun, true);
  assert.equal(data.token, 'skipped');
  assert.deepEqual(data.command, ['git', 'push', 'origin', 'main']);
});

test('P3b real push: remote ref updates, token is cleaned up, arguments pass through, run log ok=true', () => {
  const repo = readyRepo();
  const remoteHeadBefore = git(repo.remote, ['rev-parse', 'main']);

  const result = run(
    ['push', '--now', '--reason=integration test push', '--dir', repo.work, '--', 'origin', 'main'],
    repo.work,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(repo.remote, ['rev-parse', 'main']), repo.head);
  assert.notEqual(repo.head, remoteHeadBefore);
  assert.equal(existsSync(tokenPath(repo.work)), false, 'token must be cleaned up after a successful push');

  const runs = readRuns(repo.work);
  assert.equal(runs.length, 1);
  const record = runs[0] ?? {};
  assert.equal(record.command, 'push');
  assert.equal(record.schemaVersion, 1);
  assert.equal(record.ok, true);
  assert.equal(record.head, repo.head);
  assert.equal(record.worktreeHash, sha256(''));
  assert.equal(typeof record.durationMs, 'number');
  assert.match(String(record.runId), /^[0-9a-f]{8}$/);
  assert.ok(Array.isArray(record.argv));
  assert.ok(
    (record.argv as string[]).includes('--reason=integration test push'),
    'the reason must be recorded in argv',
  );
});

test('P3c git push fails: exit code passes through, token is still cleaned up, run log ok=false', () => {
  const bareNoRemote = tempDir('flow-push-noremote-');
  const plain = join(bareNoRemote, 'plain');
  mkdirSync(plain);
  git(plain, ['init', '-b', 'main']);
  configureRepo(plain);
  writeFileSync(join(plain, 'a.txt'), 'content\n', 'utf8');
  commitAll(plain, 'initial commit');
  installGuard(plain);
  writeFileSync(join(plain, 'b.txt'), 'pending push\n', 'utf8');
  commitAll(plain, 'pending push commit');
  const head = git(plain, ['rev-parse', 'HEAD']);
  writeGateReport(plain, head);

  const result = run(
    ['push', '--now', '--reason=failure path', '--dir', plain, '--', 'origin', 'main'],
    plain,
  );
  assert.notEqual(result.status, 0, 'git push must fail when there is no remote');
  assert.equal(existsSync(tokenPath(plain)), false, 'the token must be cleaned up after a failure too');
  const runs = readRuns(plain);
  assert.equal(runs.length, 1);
  assert.equal((runs[0] ?? {}).ok, false);
  assert.equal((runs[0] ?? {}).command, 'push');
});

test('P3d argument passthrough: flags after -- reach git push unchanged (--tags pushes tags)', () => {
  const repo = readyRepo();
  git(repo.work, ['tag', 'v-test']);
  const result = run(
    ['push', '--now', '--reason=with tags', '--dir', repo.work, '--', '--tags', 'origin', 'main'],
    repo.work,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(repo.remote, ['rev-parse', 'v-test']), repo.head, 'the remote must have the same tag');
  const runs = readRuns(repo.work);
  assert.ok((runs[0]?.argv as string[]).includes('--tags'));
});

test('P3e --json real push: stdout is one schemaVersion=1 object, stderr is empty', () => {
  const repo = readyRepo();
  const result = run(
    ['push', '--now', '--reason=JSON push', '--dir', repo.work, '--json', '--', 'origin', 'main'],
    repo.work,
  );
  assert.equal(result.status, 0, result.stderr);
  const data = assertSingleJsonObject(result);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.equal(data.dryRun, false);
  assert.equal(data.token, 'removed');
  assert.equal(data.head, repo.head);
  assert.equal(data.gitExitCode, 0);
  assert.equal((data.runLog as { written: boolean }).written, true);
});

test('P3f --json push failure: still a report object (ok=false), exit code is git\'s exit code', () => {
  const base = tempDir('flow-push-jsonfail-');
  const plain = join(base, 'plain');
  mkdirSync(plain);
  git(plain, ['init', '-b', 'main']);
  configureRepo(plain);
  writeFileSync(join(plain, 'a.txt'), 'content\n', 'utf8');
  commitAll(plain, 'initial commit');
  installGuard(plain);
  writeFileSync(join(plain, 'b.txt'), 'pending push\n', 'utf8');
  commitAll(plain, 'pending push commit');
  writeGateReport(plain, git(plain, ['rev-parse', 'HEAD']));

  const result = run(
    ['push', '--now', '--reason=JSON failure', '--dir', plain, '--json', '--', 'origin', 'main'],
    plain,
  );
  assert.notEqual(result.status, 0);
  const data = assertSingleJsonObject(result);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.dryRun, false);
  assert.notEqual(data.gitExitCode, 0);
  assert.equal(result.status, data.gitExitCode);
  assert.equal(data.token, 'removed');
});

// ---- P4: run log ----

test('P4 flow log --command=push reads this push and its reason', () => {
  const repo = readyRepo();
  const push = run(
    ['push', '--now', '--reason=recorded reason', '--dir', repo.work, '--', 'origin', 'main'],
    repo.work,
  );
  assert.equal(push.status, 0, push.stderr);

  const log = run(['log', '--command=push', '--dir', repo.work, '--json'], repo.work);
  assert.equal(log.status, 0, log.stderr);
  const data = JSON.parse(log.stdout) as {
    schemaVersion: number;
    entries: Array<{ command: string; argv: string[]; ok: boolean; head: string }>;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.entries.length, 1);
  const entry = data.entries[0];
  assert.equal(entry?.command, 'push');
  assert.equal(entry?.ok, true);
  assert.equal(entry?.head, repo.head);
  assert.ok(entry?.argv.includes('--reason=recorded reason'));
});
