import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function handoff(args: string[], cwd = ROOT): RunResult {
  return run(['handoff', ...args], cwd);
}

function tempDir(prefix = 'flow-handoff-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function readText(path: string): string {
  return readFileSync(path, 'utf8');
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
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

interface RemoteFixture {
  base: string;
  work: string;
  remote: string;
}

/** Worktree: main diverges from origin/main (1 local commit unpushed, 1 remote commit unpulled) plus 2 uncommitted changes. */
function makeDivergedRepo(): RemoteFixture {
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

  // 1 local commit ahead (unpushed).
  writeFileSync(join(work, 'local.txt'), '本地改动\n', 'utf8');
  commitAll(work, '本地提交');

  // 1 remote commit behind (another clone pushed and we only fetched).
  const other = join(base, 'other');
  git(base, ['clone', remote, other]);
  configureRepo(other);
  writeFileSync(join(other, 'remote.txt'), '远端改动\n', 'utf8');
  commitAll(other, '远端提交');
  git(other, ['push', 'origin', 'main']);
  git(work, ['fetch', 'origin']);

  // 2 uncommitted changes: 1 tracked modification plus 1 untracked file.
  writeFileSync(join(work, 'a.txt'), '已修改\n', 'utf8');
  writeFileSync(join(work, 'dirty.txt'), '未跟踪\n', 'utf8');

  return { base, work, remote };
}

function makeRepo(): string {
  const dir = tempDir();
  git(dir, ['init', '-b', 'main']);
  configureRepo(dir);
  writeFileSync(join(dir, 'a.txt'), '内容\n', 'utf8');
  commitAll(dir, '初始提交');
  return dir;
}

const GATE_REPORT_RELATIVE = join('docs', 'engineering', 'evidence', 'gate-latest.json');

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

interface GateReportFixture {
  head: string | null;
  worktreeHash: string | null;
  worktreeDirty: boolean;
  configHash: string;
  standardVersion: string | null;
  ranAt: string;
}

/** Commit gate config and one source file into a clean git repository, then run gate once. */
function makeRepoWithGate(): { dir: string; report: GateReportFixture } {
  const dir = makeRepo();
  mkdirSync(join(dir, 'src'), { recursive: true });
  writeFileSync(join(dir, 'src', 'app.ts'), 'export const value = 1;\n', 'utf8');
  writeFileSync(
    join(dir, 'gate.json'),
    JSON.stringify({
      steps: [{ id: 'ok', name: '通过', command: 'node -e "process.exit(0)"' }],
    }),
    'utf8',
  );
  commitAll(dir, '门禁配置');
  const result = run(['gate', '--dir', dir]);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(readFileSync(join(dir, GATE_REPORT_RELATIVE), 'utf8')) as GateReportFixture;
  return { dir, report };
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function assertNoStack(result: RunResult): void {
  assert.deepEqual(stackLines(result.stderr), [], 'stderr must not contain a stack trace');
}

function writeTask(dir: string, name: string, text: string): void {
  const tasks = join(dir, 'docs/engineering/tasks');
  mkdirSync(tasks, { recursive: true });
  writeFileSync(join(tasks, name), text, 'utf8');
}

test('J1 facts: branch/HEAD/ahead/behind/dirty/last commit', () => {
  const { work } = makeDivergedRepo();
  const head = git(work, ['rev-parse', '--short', 'HEAD']);

  const json = handoff(['--dir', work, '--json']);
  assert.equal(json.status, 0);
  assert.equal(json.stderr, '');
  const facts = JSON.parse(json.stdout) as {
    schemaVersion: number;
    dir: string;
    branch: string;
    head: string;
    lastCommit: string;
    dirtyCount: number;
    origin: { present: boolean; upstream: string | null; ahead: number | null; behind: number | null };
    config: { project: string; kitVersion: string };
    gate: { status: string };
    unverified: unknown[];
  };
  assert.equal(facts.schemaVersion, 1);
  assert.equal(facts.dir, work);
  assert.equal(facts.branch, 'main');
  assert.equal(facts.head, head);
  assert.equal(facts.lastCommit, `${head} 本地提交`);
  assert.equal(facts.dirtyCount, 2);
  assert.equal(facts.origin.present, true);
  assert.equal(facts.origin.upstream, 'origin/main');
  assert.equal(facts.origin.ahead, 1);
  assert.equal(facts.origin.behind, 1);
  assert.equal(facts.config.project, 'not configured');
  assert.equal(facts.config.kitVersion, 'not configured');
  assert.equal(facts.gate.status, 'missing');
  assert.deepEqual(facts.unverified, []);
  assert.equal(json.stdout.trim().split('\n').length, 1, '--json stdout must be a single line');

  const human = handoff(['--dir', work]);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.match(human.stdout, /^---\ntitle: Handoff\ndoc_type: handoff\nstatus: DRAFT\n---/);
  assert.match(human.stdout, /## Repository facts/);
  assert.match(human.stdout, /- branch: main/);
  assert.match(human.stdout, new RegExp(`- HEAD: ${head}`));
  assert.match(human.stdout, new RegExp(`- last commit: ${head} 本地提交`));
  assert.match(human.stdout, /- ahead\/behind: ahead 1, behind 1 \(origin\/main\)/);
  assert.match(human.stdout, /- worktree changes: 2 file\(s\)/);
  assert.match(human.stdout, /## Judgement \(leave blank\)/);
  assert.match(human.stdout, /## Next steps \(leave blank\)/);
});

test('J2 unverified items: list only delivery records with substance; skip explicit none', () => {
  const dir = makeRepo();
  writeTask(
    dir,
    '交付-A.md',
    [
      '---',
      'title: 交付 A',
      'doc_type: record',
      'status: READY',
      'last_verified: 2026-10-25',
      'verified_against: 3edc9e8',
      '---',
      '',
      '# 交付 A',
      '',
      '## 未验证',
      '',
      '- 其他环境未验证：仅 macOS。',
      '- 第二条：也是事实。',
      '',
      '## 下一步',
      '',
      '- 主会话复核。',
      '',
    ].join('\n'),
  );
  writeTask(
    dir,
    '交付-B.md',
    ['---', 'title: 交付 B', '---', '', '## 未验证项与风险', '', '无', ''].join('\n'),
  );
  writeTask(
    dir,
    '交付-C.md',
    ['---', 'title: 交付 C', '---', '', '## 结论', '', '没有未验证节。', ''].join('\n'),
  );
  writeTask(
    dir,
    '交付-D.md',
    ['# 交付 D（无 front matter）', '', '## 未验证', '', '- 无 front matter 也扫描。', ''].join(
      '\n',
    ),
  );
  writeTask(dir, '交付-空.md', ['---', 'title: 空', '---', '', '## 未验证', '', '—', ''].join('\n'));
  writeTask(dir, '笔记.md', ['# 笔记', '', '## 未验证', '', '- 不该出现在交接里。', ''].join('\n'));

  const json = handoff(['--dir', dir, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as {
    unverified: Array<{ file: string; firstLine: string }>;
  };
  assert.deepEqual(facts.unverified, [
    { file: '交付-A.md', firstLine: '其他环境未验证：仅 macOS。' },
    { file: '交付-D.md', firstLine: '无 front matter 也扫描。' },
  ]);

  const human = handoff(['--dir', dir]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /## Unverified items/);
  assert.ok(human.stdout.includes('- 交付-A.md: 其他环境未验证：仅 macOS。'));
  assert.ok(human.stdout.includes('- 交付-D.md: 无 front matter 也扫描。'));
  // Only assert the unverified-items section; the appended delivery self-decisions section lists file names, not unverified items.
  const unverifiedSection = human.stdout.slice(
    human.stdout.indexOf('## Unverified items'),
    human.stdout.indexOf('## Delivery self-decisions and review items'),
  );
  for (const absent of ['交付-B', '交付-C', '交付-空', '笔记']) {
    assert.equal(unverifiedSection.includes(absent), false, `should not list ${absent} under unverified items`);
  }
});

test('J3 non-git directory: exit 2, mentions git, no stack trace', () => {
  const dir = tempDir();

  const result = handoff(['--dir', dir]);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /git|repository/);
  assertNoStack(result);

  const missing = handoff(['--dir', join(dir, '不存在')]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /directory|path/);
  assertNoStack(missing);
});

test('J4 --out/--json: file content equals stdout; an existing file needs --force', () => {
  const dir = makeRepo();
  // Write outside the repository: an --out inside would add an untracked file and change the next handoff dirty fact.
  const out = join(tempDir('flow-handoff-out-'), '交接.md');

  const before = handoff(['--dir', dir]);
  assert.equal(before.status, 0);

  const written = handoff(['--dir', dir, '--out', out]);
  assert.equal(written.status, 0);
  assert.equal(readText(out), before.stdout, '--out content should equal stdout without --out');

  const blocked = handoff(['--dir', dir, '--out', out]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /already exists/);
  assert.equal(readText(out), before.stdout);

  const forced = handoff(['--dir', dir, '--out', out, '--force']);
  assert.equal(forced.status, 0);
  assert.equal(readText(out), before.stdout);

  const withJson = handoff(['--dir', dir, '--out', out, '--force', '--json']);
  assert.equal(withJson.status, 0);
  assert.doesNotThrow(() => JSON.parse(withJson.stdout));
  assert.equal(withJson.stdout.trim().split('\n').length, 1);
  assert.equal(readText(out), before.stdout, '--json must not change written content');

  const again = handoff(['--dir', dir]);
  assert.equal(again.stdout, before.stdout, 'same input must produce byte-identical output twice');
});

test('J4 negative: missing --out parent, target is a directory, unknown flags, extra positional args → exit 2', () => {
  const dir = makeRepo();
  const badParent = handoff(['--dir', dir, '--out', join(dir, 'missing', '交接.md')]);
  assert.equal(badParent.status, 2);
  assert.match(badParent.stderr, /directory/);
  assertNoStack(badParent);

  const asDir = join(dir, 'out-as-dir');
  mkdirSync(asDir);
  const dirTarget = handoff(['--dir', dir, '--out', asDir]);
  assert.equal(dirTarget.status, 2);
  assert.match(dirTarget.stderr, /directory/);
  assertNoStack(dirTarget);

  for (const args of [
    ['--dir', dir, '--nope'],
    ['--dir', dir, '多余'],
    ['--dir=', '--json'],
    ['--dir', dir, '--out='],
    ['--dir', dir, '--gate-report='],
    ['--dir', dir, '--force'],
  ]) {
    const result = handoff(args);
    assert.equal(result.status, 2, `args ${JSON.stringify(args)} should exit 2`);
    if (args.includes('--json')) {
      // JSON mode: errors go only in the stdout envelope; stderr must be empty.
      assert.equal(result.stderr, '');
      const envelope = JSON.parse(result.stdout) as {
        schemaVersion: number;
        ok: boolean;
        error: { code: string };
      };
      assert.equal(envelope.schemaVersion, 1);
      assert.equal(envelope.ok, false);
      assert.equal(envelope.error.code, 'usage');
    } else {
      assert.notEqual(result.stderr, '');
    }
    assertNoStack(result);
  }
});

test('config: read project and kit version from .flow.json; a broken config only records "not configured" and does not fail', () => {
  const dir = makeRepo();
  writeFileSync(
    join(dir, '.flow.json'),
    JSON.stringify({ project: '演示项目', kit: { path: '/tmp/kit', version: 'v4.9' } }),
    'utf8',
  );
  const json = handoff(['--dir', dir, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as { config: { project: string; kitVersion: string } };
  assert.equal(facts.config.project, '演示项目');
  assert.equal(facts.config.kitVersion, 'v4.9');

  writeFileSync(join(dir, '.flow.json'), '{ 坏 JSON', 'utf8');
  const broken = handoff(['--dir', dir, '--json']);
  assert.equal(broken.status, 0, 'a broken config must not fail handoff');
  const brokenFacts = JSON.parse(broken.stdout) as {
    config: { project: string; kitVersion: string };
  };
  assert.equal(brokenFacts.config.project, 'not configured');
  assert.equal(brokenFacts.config.kitVersion, 'not configured');
});

test('no origin / no upstream: origin fact is written as-is; ahead/behind is written as unavailable', () => {
  const noOrigin = makeRepo();
  const first = handoff(['--dir', noOrigin, '--json']);
  assert.equal(first.status, 0);
  const firstFacts = JSON.parse(first.stdout) as {
    origin: { present: boolean; upstream: string | null; ahead: number | null; behind: number | null };
  };
  assert.deepEqual(firstFacts.origin, {
    present: false,
    upstream: null,
    ahead: null,
    behind: null,
  });
  assert.match(handoff(['--dir', noOrigin]).stdout, /- ahead\/behind: unavailable \(no origin\)/);

  const noUpstream = makeRepo();
  const remote = join(noUpstream, 'remote.git');
  git(noUpstream, ['init', '--bare', remote]);
  git(noUpstream, ['remote', 'add', 'origin', remote]);
  const second = handoff(['--dir', noUpstream, '--json']);
  const secondFacts = JSON.parse(second.stdout) as {
    origin: { present: boolean; upstream: string | null; ahead: number | null; behind: number | null };
  };
  assert.equal(secondFacts.origin.present, true);
  assert.equal(secondFacts.origin.upstream, null);
  assert.equal(secondFacts.origin.ahead, null);
  assert.equal(secondFacts.origin.behind, null);
  assert.match(
    handoff(['--dir', noUpstream]).stdout,
    /- ahead\/behind: unavailable \(branch has no upstream\)/,
  );
});

test('latest gate: read ok/step count/failed steps when present; both the default path and --gate-report work', () => {
  const dir = makeRepo();
  const evidence = join(dir, 'docs/engineering/evidence');
  mkdirSync(evidence, { recursive: true });
  const report = {
    ok: false,
    steps: [
      { id: 'typecheck', name: '类型检查', status: 'passed', exitCode: 0 },
      { id: 'test', name: '测试', status: 'failed', exitCode: 1 },
      { id: 'lint', name: '静态检查', status: 'skipped', exitCode: null },
    ],
  };
  writeFileSync(join(evidence, 'gate-latest.json'), JSON.stringify(report), 'utf8');

  const json = handoff(['--dir', dir, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as {
    gate: {
      status: string;
      path: string;
      ok: boolean;
      stepCount: number;
      failedSteps: Array<{ id: string; name: string }>;
    };
  };
  assert.equal(facts.gate.status, 'present');
  assert.equal(facts.gate.path, join(evidence, 'gate-latest.json'));
  assert.equal(facts.gate.ok, false);
  assert.equal(facts.gate.stepCount, 3);
  assert.deepEqual(facts.gate.failedSteps, [{ id: 'test', name: '测试' }]);

  const human = handoff(['--dir', dir]);
  assert.match(human.stdout, /- result: failed/);
  assert.match(human.stdout, /- steps: 3/);
  assert.match(human.stdout, /- failed steps: test \(测试\)/);

  const custom = join(dir, 'custom-gate.json');
  writeFileSync(custom, JSON.stringify({ ok: true, steps: [{ id: 'a', name: '甲', status: 'passed' }] }), 'utf8');
  const customJson = handoff(['--dir', dir, '--gate-report', custom, '--json']);
  const customFacts = JSON.parse(customJson.stdout) as {
    gate: { status: string; path: string; ok: boolean; stepCount: number; failedSteps: unknown[] };
  };
  assert.equal(customFacts.gate.status, 'present');
  assert.equal(customFacts.gate.path, custom);
  assert.equal(customFacts.gate.ok, true);
  assert.equal(customFacts.gate.stepCount, 1);
  assert.deepEqual(customFacts.gate.failedSteps, []);

  writeFileSync(join(evidence, 'gate-latest.json'), '{ 坏 JSON', 'utf8');
  const broken = handoff(['--dir', dir, '--json']);
  const brokenFacts = JSON.parse(broken.stdout) as { gate: { status: string } };
  assert.equal(brokenFacts.gate.status, 'invalid');
  assert.match(handoff(['--dir', dir]).stdout, /- no record \(cannot parse .*\)/);

  writeFileSync(join(evidence, 'gate-latest.json'), JSON.stringify({ ok: false, steps: '坏' }), 'utf8');
  const badShape = handoff(['--dir', dir, '--json']);
  assert.equal((JSON.parse(badShape.stdout) as { gate: { status: string } }).gate.status, 'invalid');
});

test('P0H-4 gate then handoff: applicability=current; the report itself does not cause stale (N1)', () => {
  const { dir, report } = makeRepoWithGate();
  const headFull = git(dir, ['rev-parse', 'HEAD']);
  assert.equal(report.head, headFull);
  assert.equal(report.worktreeHash, sha256(''));

  const json = handoff(['--dir', dir, '--json']);
  assert.equal(json.status, 0);
  assert.equal(json.stderr, '');
  const facts = JSON.parse(json.stdout) as {
    gate: {
      status: string;
      ok: boolean;
      stepCount: number;
      applicability: string;
      reportHead: string | null;
      reportWorktreeHash: string | null;
      ranAt: string | null;
    };
  };
  assert.equal(facts.gate.status, 'present');
  assert.equal(facts.gate.ok, true);
  assert.equal(facts.gate.stepCount, 1);
  assert.equal(facts.gate.applicability, 'current');
  assert.equal(facts.gate.reportHead, headFull);
  assert.equal(facts.gate.reportWorktreeHash, report.worktreeHash);
  assert.equal(facts.gate.ranAt, report.ranAt);

  const human = handoff(['--dir', dir]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, new RegExp(`- report HEAD: ${headFull.slice(0, 7)}`));
  assert.match(human.stdout, /- applicability: current/);
  assert.match(human.stdout, /- result: passed/);
  assert.match(human.stdout, /- steps: 1/);
});

test('P0H-5 worktree change then handoff: applicability=stale (N2)', () => {
  const { dir, report } = makeRepoWithGate();
  writeFileSync(join(dir, 'src', 'app.ts'), 'export const value = 2;\n', 'utf8');

  const json = handoff(['--dir', dir, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as {
    gate: { applicability: string; reportHead: string | null; reportWorktreeHash: string | null };
  };
  assert.equal(facts.gate.applicability, 'stale');
  assert.equal(facts.gate.reportHead, report.head);
  assert.equal(facts.gate.reportWorktreeHash, report.worktreeHash);

  const human = handoff(['--dir', dir]);
  assert.match(human.stdout, new RegExp(`- report HEAD: ${(report.head ?? '').slice(0, 7)}`));
  assert.match(human.stdout, /- applicability: stale \(worktree changed\)/);
});

test('P0H-6 new commit then handoff: stale; shows report and current short SHA (N3)', () => {
  const { dir, report } = makeRepoWithGate();
  const oldShort = (report.head ?? '').slice(0, 7);
  writeFileSync(join(dir, 'b.txt'), '新文件\n', 'utf8');
  git(dir, ['add', 'b.txt']);
  git(dir, ['commit', '-m', '新提交']);
  const newShort = git(dir, ['rev-parse', '--short', 'HEAD']);

  const json = handoff(['--dir', dir, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as {
    gate: { applicability: string; reportHead: string | null };
  };
  assert.equal(facts.gate.applicability, 'stale');
  assert.equal(facts.gate.reportHead, report.head);

  const human = handoff(['--dir', dir]);
  assert.ok(
    human.stdout.includes(
      `- applicability: stale (report HEAD ${oldShort}, current ${newShort}; worktree unchanged)`,
    ),
    human.stdout,
  );
});

test('P0H-7 legacy report without binding fields: applicability=unknown, no crash (N4)', () => {
  const dir = makeRepo();
  const evidence = join(dir, 'docs/engineering/evidence');
  mkdirSync(evidence, { recursive: true });
  writeFileSync(
    join(evidence, 'gate-latest.json'),
    JSON.stringify({
      ok: true,
      steps: [{ id: 'a', name: '甲', status: 'passed', exitCode: 0 }],
    }),
    'utf8',
  );

  const json = handoff(['--dir', dir, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as {
    gate: {
      status: string;
      ok: boolean;
      applicability: string;
      reportHead: string | null;
      reportWorktreeHash: string | null;
      ranAt: string | null;
    };
  };
  assert.equal(facts.gate.status, 'present');
  assert.equal(facts.gate.ok, true);
  assert.equal(facts.gate.applicability, 'unknown');
  assert.equal(facts.gate.reportHead, null);
  assert.equal(facts.gate.reportWorktreeHash, null);
  assert.equal(facts.gate.ranAt, null);

  const human = handoff(['--dir', dir]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /- report HEAD: not recorded/);
  assert.match(human.stdout, /- applicability: unknown \(legacy report is not bound to HEAD\)/);
  assert.match(human.stdout, /- result: passed/);
});

test('P0H-8 custom --report/--gate-report: same path still current (the report itself is not dirty)', () => {
  const dir = makeRepo();
  writeFileSync(
    join(dir, 'gate.json'),
    JSON.stringify({
      steps: [{ id: 'ok', name: '通过', command: 'node -e "process.exit(0)"' }],
    }),
    'utf8',
  );
  commitAll(dir, '门禁配置');
  const customReport = join(dir, 'reports', 'custom-gate.json');

  const gateResult = run(['gate', '--dir', dir, '--report', customReport]);
  assert.equal(gateResult.status, 0, gateResult.stderr);
  const report = JSON.parse(readText(customReport)) as GateReportFixture;
  assert.equal(report.worktreeDirty, false);
  assert.equal(report.worktreeHash, sha256(''), 'a custom report path must also be excluded');

  const json = handoff(['--dir', dir, '--gate-report', customReport, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as { gate: { applicability: string; path: string } };
  assert.equal(facts.gate.path, customReport);
  assert.equal(facts.gate.applicability, 'current');
});

test('help text includes handoff usage', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow handoff \[--dir=<project-dir>\]/);
  assert.match(result.stdout, /handoff/);
});

test('P0H-9 append delivery self-decisions and review items: list sections item by item, write missing/empty sections honestly, --json unchanged', () => {
  const dir = makeRepo();
  writeTask(
    dir,
    '交付-A.md',
    [
      '---',
      'title: 交付 A',
      'doc_type: record',
      'status: READY_FOR_REVIEW',
      '---',
      '',
      '# 交付 A',
      '',
      '## 一句话结果',
      '',
      '一句话 A。',
      '',
      '## 自决记录',
      '',
      '- 自决：先按契约做完，中途不提问。',
      '- 自决：测试缺夹具时自建临时目录。',
      '',
      '## 未验证',
      '',
      '无。',
      '',
    ].join('\n'),
  );
  // Missing the needs-human-review section; the self-decisions section has only a subheading -> empty section. At least one section is present, so it is still listed.
  writeTask(
    dir,
    '交付-B.md',
    [
      '---',
      'title: 交付 B',
      '---',
      '',
      '# 交付 B',
      '',
      '## 自决记录',
      '',
      '### 说明',
      '',
      '## 需要人工复核',
      '',
      '无。',
      '',
    ].join('\n'),
  );

  // Legacy delivery record with both sections missing: do not expand it; count it in one closing line.
  writeTask(
    dir,
    '交付-C.md',
    ['---', 'title: 交付 C（旧格式）', '---', '', '# 交付 C', '', '## 未验证', '', '无。', ''].join('\n'),
  );

  const human = handoff(['--dir', dir]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /## Delivery self-decisions and review items/);
  assert.doesNotMatch(human.stdout, /## Task self-decisions and review items/);
  assert.ok(human.stdout.includes('- 交付-A.md'));
  assert.ok(human.stdout.includes('  - Self-decisions:'));
  assert.ok(human.stdout.includes('    - 自决：先按契约做完，中途不提问。'));
  assert.ok(human.stdout.includes('  - Needs human review: not provided'));
  assert.ok(human.stdout.includes('- 交付-B.md'));
  assert.ok(human.stdout.includes('  - Self-decisions: (empty)'));
  assert.ok(human.stdout.includes('  - Needs human review: none'));
  // Do not expand a legacy record with both sections missing; keep one summary line.
  assert.equal(human.stdout.includes('交付-C'), false, 'a legacy delivery record with both sections missing must not be expanded');
  assert.ok(human.stdout.includes('- 1 older delivery record(s) omitted: neither section provided'));
  // Still no judgement or next steps: both headings stay blank at the end.
  assert.match(human.stdout, /## Judgement \(leave blank\)\n\n## Next steps \(leave blank\)\n$/);

  // --json contract unchanged: no new fields; both section facts go to Markdown only.
  const json = handoff(['--dir', dir, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as Record<string, unknown>;
  assert.deepEqual(
    Object.keys(facts).sort(),
    [
      'branch',
      'config',
      'dir',
      'dirtyCount',
      'gate',
      'head',
      'lastCommit',
      'origin',
      'schemaVersion',
      'unverified',
    ],
  );
  assert.equal(facts.schemaVersion, 1);
});

test('P0H-10 no delivery records: write "no delivery records", never invent', () => {
  const dir = makeRepo();
  const human = handoff(['--dir', dir]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /## Delivery self-decisions and review items\n\n- no delivery records\n/);
  assert.match(human.stdout, /## Judgement \(leave blank\)/);
});