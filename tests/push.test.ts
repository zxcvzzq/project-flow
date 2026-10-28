/**
 * PUSH-01 / P1—P4、P6：`flow push` 的校验顺序、复核包 as_of、令牌生命周期与运行台账。
 *
 * 全部在系统临时目录里的本地 bare 仓库上跑；不连网络、不碰真实远端。
 * 先写用例（实现未接线时应红），再实现。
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
  assert.equal(result.status, 0, `git ${args.join(' ')} 失败：${result.stderr}`);
  return result.stdout;
}

function tempDir(prefix = 'flow-push-'): string {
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

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

interface Repo {
  base: string;
  work: string;
  remote: string;
}

/** 本地 bare 远端 + 已推送初始提交的工作区；返回当前 HEAD。 */
function makeRepoWithRemote(): Repo & { head: string } {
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

/** 干净工作区 + 当前 HEAD 的通过报告：所有“非校验”用例的基线。 */
function readyRepo(): Repo & { head: string } {
  const repo = makeRepoWithRemote();
  installGuard(repo.work);
  writeFileSync(join(repo.work, 'b.txt'), '待推送\n', 'utf8');
  commitAll(repo.work, '待推送提交');
  const head = git(repo.work, ['rev-parse', 'HEAD']);
  writeGateReport(repo.work, head);
  return { ...repo, head };
}

function reviewFile(base: string, asOf: string): string {
  const path = join(base, '复核包.md');
  writeFileSync(
    path,
    ['# 变更批次复核包', '', '- as_of：' + asOf, '', '## 建议下一步（待人工判断）', ''].join('\n'),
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
  assert.equal(lines.length, 1, '--json 的 stdout 只能有一个对象');
  return JSON.parse(lines[0] ?? '') as Record<string, unknown>;
}

// ---- P1：校验顺序与退出码 ----

test('P1a 非 git 目录 → exit 2', () => {
  const dir = tempDir();
  const result = run(['push', '--now', '--reason=测试', '--dir', dir]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /git/i);

  const json = run(['push', '--now', '--reason=测试', '--dir', dir, '--json']);
  const envelope = assertSingleJsonObject(json);
  assert.equal(json.status, 2);
  assert.equal(envelope.schemaVersion, 1);
  assert.equal((envelope.error as { code: string }).code, 'input');
});

test('P1b 工作区脏 → exit 1，且先于“--review/--now 同给”判断（顺序）', () => {
  const repo = readyRepo();
  writeFileSync(join(repo.work, 'dirty.txt'), '未跟踪改动\n', 'utf8');

  const dirty = run(['push', '--now', '--reason=测试', '--dir', repo.work]);
  assert.equal(dirty.status, 1);
  assert.match(dirty.stderr, /工作区/);

  // 同给 --review/--now 正常是 2；脏工作区必须先报 1，证明校验顺序。
  const both = run([
    'push',
    '--review=/nope/复核包.md',
    '--now',
    '--reason=测试',
    '--dir',
    repo.work,
  ]);
  assert.equal(both.status, 1);
});

test('P1c gate 报告缺失/坏 JSON/非 current/未通过 → exit 1 并提示重跑 gate', () => {
  const repo = readyRepo();
  const reportPath = join(repo.work, GATE_REPORT_RELATIVE);

  const cases: Array<{ name: string; text: string | null; patch?: (value: Record<string, unknown>) => void }> = [
    { name: '缺失', text: null },
    { name: '坏 JSON', text: '{ 不是 JSON' },
    {
      name: 'HEAD 过期',
      text: '',
      patch: (value) => {
        value.head = '0'.repeat(40);
      },
    },
    {
      name: '工作区哈希过期',
      text: '',
      patch: (value) => {
        value.worktreeHash = sha256('别的状态');
      },
    },
    {
      name: '未通过',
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
      ['push', '--now', '--reason=测试', '--dir', repo.work, '--', 'origin', 'main'],
      repo.work,
    );
    assert.equal(result.status, 1, `${item.name} 应被拒绝`);
    assert.match(result.stderr, /gate|闸门/, `${item.name} 应提示 gate`);
  }
});

test('P1d --review 与 --now 同给 → 2；两者都无 → 1；--now 无理由 → 2', () => {
  const repo = readyRepo();

  const both = run(
    ['push', '--review=/nope/复核包.md', '--now', '--reason=测试', '--dir', repo.work],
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

test('P1e gate 校验先于 --review/--now 冲突判断（顺序）', () => {
  const repo = makeRepoWithRemote();
  installGuard(repo.work);
  writeFileSync(join(repo.work, 'b.txt'), '待推送\n', 'utf8');
  commitAll(repo.work, '待推送提交');
  // 不写 gate 报告：gate 缺失必须优先于“--review 与 --now 同给”的 2。
  const result = run(
    ['push', '--review=/nope/复核包.md', '--now', '--reason=测试', '--dir', repo.work],
    repo.work,
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /gate|闸门/);
});

// ---- P2：复核包 as_of ----

test('P2a --review 文件不存在/不可读 → exit 2', () => {
  const repo = readyRepo();
  const result = run(
    ['push', `--review=${join(repo.base, '不存在.md')}`, '--dir', repo.work],
    repo.work,
  );
  assert.equal(result.status, 2);
  assert.match(result.stderr, /复核包|不存在|读取/);
});

test('P2b 没有 as_of 行 / as_of 不匹配 HEAD → exit 1；完整或前缀匹配通过（dry-run）', () => {
  const repo = readyRepo();

  const noAsOf = join(repo.base, '无-as-of.md');
  writeFileSync(noAsOf, '# 复核包\n\n没有 as_of。\n', 'utf8');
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

// ---- P3：令牌与执行 ----

test('P3a --dry-run 只校验：不写令牌、不推送、不记台账', () => {
  const repo = readyRepo();
  const before = git(repo.remote, ['rev-parse', 'main']);

  const result = run(
    ['push', '--now', '--reason=预演', '--dir', repo.work, '--dry-run', '--', 'origin', 'main'],
    repo.work,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /dry-run/);
  assert.match(result.stdout, /git push origin main/);
  assert.equal(existsSync(tokenPath(repo.work)), false, 'dry-run 不写令牌');
  assert.equal(git(repo.remote, ['rev-parse', 'main']), before, 'dry-run 不推送');
  assert.deepEqual(readRuns(repo.work), [], 'dry-run 不记运行台账');

  const json = run(
    ['push', '--now', '--reason=预演', '--dir', repo.work, '--dry-run', '--json', '--', 'origin', 'main'],
    repo.work,
  );
  const data = assertSingleJsonObject(json);
  assert.equal(json.status, 0);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.dryRun, true);
  assert.equal(data.token, 'skipped');
  assert.deepEqual(data.command, ['git', 'push', 'origin', 'main']);
});

test('P3b 真实推送：远端 ref 更新、令牌清理、参数原样透传、台账 ok=true', () => {
  const repo = readyRepo();
  const remoteHeadBefore = git(repo.remote, ['rev-parse', 'main']);

  const result = run(
    ['push', '--now', '--reason=集成测试推送', '--dir', repo.work, '--', 'origin', 'main'],
    repo.work,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(repo.remote, ['rev-parse', 'main']), repo.head);
  assert.notEqual(repo.head, remoteHeadBefore);
  assert.equal(existsSync(tokenPath(repo.work)), false, '成功推送后令牌必须清理');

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
    (record.argv as string[]).includes('--reason=集成测试推送'),
    '理由必须进入 argv 留痕',
  );
});

test('P3c git push 失败：退出码原样返回、令牌仍被清理、台账 ok=false', () => {
  const bareNoRemote = tempDir('flow-push-noremote-');
  const plain = join(bareNoRemote, 'plain');
  mkdirSync(plain);
  git(plain, ['init', '-b', 'main']);
  configureRepo(plain);
  writeFileSync(join(plain, 'a.txt'), '内容\n', 'utf8');
  commitAll(plain, '初始提交');
  installGuard(plain);
  writeFileSync(join(plain, 'b.txt'), '待推送\n', 'utf8');
  commitAll(plain, '待推送提交');
  const head = git(plain, ['rev-parse', 'HEAD']);
  writeGateReport(plain, head);

  const result = run(
    ['push', '--now', '--reason=失败路径', '--dir', plain, '--', 'origin', 'main'],
    plain,
  );
  assert.notEqual(result.status, 0, '没有 remote 时 git push 必须失败');
  assert.equal(existsSync(tokenPath(plain)), false, '失败后令牌也必须清理');
  const runs = readRuns(plain);
  assert.equal(runs.length, 1);
  assert.equal((runs[0] ?? {}).ok, false);
  assert.equal((runs[0] ?? {}).command, 'push');
});

test('P3d 参数透传：-- 之后的旗标原样到 git push（--tags 推标签）', () => {
  const repo = readyRepo();
  git(repo.work, ['tag', 'v-test']);
  const result = run(
    ['push', '--now', '--reason=带标签', '--dir', repo.work, '--', '--tags', 'origin', 'main'],
    repo.work,
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(git(repo.remote, ['rev-parse', 'v-test']), repo.head, '远端必须有同名标签');
  const runs = readRuns(repo.work);
  assert.ok((runs[0]?.argv as string[]).includes('--tags'));
});

test('P3e --json 真实推送：stdout 只有一个 schemaVersion=1 的对象，stderr 为空', () => {
  const repo = readyRepo();
  const result = run(
    ['push', '--now', '--reason=JSON 推送', '--dir', repo.work, '--json', '--', 'origin', 'main'],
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

test('P3f --json 推送失败：仍是报告对象（ok=false），退出码为 git 的退出码', () => {
  const base = tempDir('flow-push-jsonfail-');
  const plain = join(base, 'plain');
  mkdirSync(plain);
  git(plain, ['init', '-b', 'main']);
  configureRepo(plain);
  writeFileSync(join(plain, 'a.txt'), '内容\n', 'utf8');
  commitAll(plain, '初始提交');
  installGuard(plain);
  writeFileSync(join(plain, 'b.txt'), '待推送\n', 'utf8');
  commitAll(plain, '待推送提交');
  writeGateReport(plain, git(plain, ['rev-parse', 'HEAD']));

  const result = run(
    ['push', '--now', '--reason=JSON 失败', '--dir', plain, '--json', '--', 'origin', 'main'],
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

// ---- P4：运行台账 ----

test('P4 flow log --command=push 能读到本次推送与理由', () => {
  const repo = readyRepo();
  const push = run(
    ['push', '--now', '--reason=留痕理由', '--dir', repo.work, '--', 'origin', 'main'],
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
  assert.ok(entry?.argv.includes('--reason=留痕理由'));
});
