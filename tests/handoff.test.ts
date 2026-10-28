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
  assert.equal(result.status, 0, `git ${args.join(' ')} 失败：${result.stderr}`);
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

/** 工作区：main 跟 origin/main 分叉（本地 1 笔未推、远端 1 笔未拉），外加 2 处未提交改动。 */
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

  // 本地领先 1 笔（未推送）。
  writeFileSync(join(work, 'local.txt'), '本地改动\n', 'utf8');
  commitAll(work, '本地提交');

  // 远端落后 1 笔（另一个克隆推送后只 fetch）。
  const other = join(base, 'other');
  git(base, ['clone', remote, other]);
  configureRepo(other);
  writeFileSync(join(other, 'remote.txt'), '远端改动\n', 'utf8');
  commitAll(other, '远端提交');
  git(other, ['push', 'origin', 'main']);
  git(work, ['fetch', 'origin']);

  // 2 处未提交改动：1 个已跟踪修改 + 1 个未跟踪文件。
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

/** 在一个干净 git 仓库里提交 gate 配置与一行源码，并跑一次 gate。 */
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
  assert.deepEqual(stackLines(result.stderr), [], 'stderr 不应出现堆栈');
}

function writeTask(dir: string, name: string, text: string): void {
  const tasks = join(dir, 'docs/engineering/tasks');
  mkdirSync(tasks, { recursive: true });
  writeFileSync(join(tasks, name), text, 'utf8');
}

test('J1 事实正确：分支/HEAD/ahead/behind/dirty/最近提交', () => {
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
  assert.equal(facts.config.project, '未配置');
  assert.equal(facts.config.kitVersion, '未配置');
  assert.equal(facts.gate.status, 'missing');
  assert.deepEqual(facts.unverified, []);
  assert.equal(json.stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一行');

  const human = handoff(['--dir', work]);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.match(human.stdout, /^---\ntitle: 任务交接\ndoc_type: handoff\nstatus: DRAFT\n---/);
  assert.match(human.stdout, /## 仓库事实/);
  assert.match(human.stdout, /分支：main/);
  assert.match(human.stdout, new RegExp(`HEAD：${head}`));
  assert.match(human.stdout, new RegExp(`最近提交：${head} 本地提交`));
  assert.match(human.stdout, /领先\/落后：ahead 1、behind 1（origin\/main）/);
  assert.match(human.stdout, /工作区改动：2 项/);
  assert.match(human.stdout, /## 判断（留空）/);
  assert.match(human.stdout, /## 下一步（留空）/);
});

test('J2 未验证项：只列有实质内容的交付记录，写“无”的不列', () => {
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
  assert.match(human.stdout, /## 未验证项/);
  assert.ok(human.stdout.includes('- 交付-A.md：其他环境未验证：仅 macOS。'));
  assert.ok(human.stdout.includes('- 交付-D.md：无 front matter 也扫描。'));
  // 只断言“未验证项”节的内容；新追加的「交付记录自决与待复核」会列文件名，不是未验证项。
  const unverifiedSection = human.stdout.slice(
    human.stdout.indexOf('## 未验证项'),
    human.stdout.indexOf('## 交付记录自决与待复核'),
  );
  for (const absent of ['交付-B', '交付-C', '交付-空', '笔记']) {
    assert.equal(unverifiedSection.includes(absent), false, `不应在未验证项里列出 ${absent}`);
  }
});

test('J3 非 git 目录：退出 2，提示 git，无堆栈', () => {
  const dir = tempDir();

  const result = handoff(['--dir', dir]);
  assert.equal(result.status, 2);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /git|仓库/);
  assertNoStack(result);

  const missing = handoff(['--dir', join(dir, '不存在')]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /目录|路径/);
  assertNoStack(missing);
});

test('J4 --out/--json：文件内容等于 stdout；已存在需 --force', () => {
  const dir = makeRepo();
  // 写到仓库外：--out 若落在仓库内会新增未跟踪文件，下一次交接的 dirty 事实会变。
  const out = join(tempDir('flow-handoff-out-'), '交接.md');

  const before = handoff(['--dir', dir]);
  assert.equal(before.status, 0);

  const written = handoff(['--dir', dir, '--out', out]);
  assert.equal(written.status, 0);
  assert.equal(readText(out), before.stdout, '--out 文件内容应等于不带 --out 的 stdout');

  const blocked = handoff(['--dir', dir, '--out', out]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /已存在/);
  assert.equal(readText(out), before.stdout);

  const forced = handoff(['--dir', dir, '--out', out, '--force']);
  assert.equal(forced.status, 0);
  assert.equal(readText(out), before.stdout);

  const withJson = handoff(['--dir', dir, '--out', out, '--force', '--json']);
  assert.equal(withJson.status, 0);
  assert.doesNotThrow(() => JSON.parse(withJson.stdout));
  assert.equal(withJson.stdout.trim().split('\n').length, 1);
  assert.equal(readText(out), before.stdout, '--json 不应改变写入内容');

  const again = handoff(['--dir', dir]);
  assert.equal(again.stdout, before.stdout, '同输入两次输出应逐字一致');
});

test('J4 负向：--out 父目录缺失/指向目录、未知标志、多余位置参数 → 退出 2', () => {
  const dir = makeRepo();
  const badParent = handoff(['--dir', dir, '--out', join(dir, 'missing', '交接.md')]);
  assert.equal(badParent.status, 2);
  assert.match(badParent.stderr, /目录/);
  assertNoStack(badParent);

  const asDir = join(dir, 'out-as-dir');
  mkdirSync(asDir);
  const dirTarget = handoff(['--dir', dir, '--out', asDir]);
  assert.equal(dirTarget.status, 2);
  assert.match(dirTarget.stderr, /目录/);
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
    assert.equal(result.status, 2, `参数 ${JSON.stringify(args)} 应退出 2`);
    if (args.includes('--json')) {
      // JSON 模式：错误只走 stdout 信封，stderr 必须为空。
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

test('配置：读 .flow.json 的 project 与 kit 版本；坏配置只写“未配置”不失败', () => {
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
  assert.equal(broken.status, 0, '配置坏不应让 handoff 失败');
  const brokenFacts = JSON.parse(broken.stdout) as {
    config: { project: string; kitVersion: string };
  };
  assert.equal(brokenFacts.config.project, '未配置');
  assert.equal(brokenFacts.config.kitVersion, '未配置');
});

test('无 origin / 无上游：origin 事实如实写，ahead/behind 写无法计算', () => {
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
  assert.match(handoff(['--dir', noOrigin]).stdout, /领先\/落后：无法计算（无 origin）/);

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
    /领先\/落后：无法计算（当前分支没有上游）/,
  );
});

test('最近闸门：存在时读 ok/步骤数/失败步骤；缺省路径与 --gate-report 都生效', () => {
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
  assert.match(human.stdout, /结果：failed/);
  assert.match(human.stdout, /步骤数：3/);
  assert.match(human.stdout, /失败步骤：test（测试）/);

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
  assert.match(handoff(['--dir', dir]).stdout, /无记录（.*无法解析）/);

  writeFileSync(join(evidence, 'gate-latest.json'), JSON.stringify({ ok: false, steps: '坏' }), 'utf8');
  const badShape = handoff(['--dir', dir, '--json']);
  assert.equal((JSON.parse(badShape.stdout) as { gate: { status: string } }).gate.status, 'invalid');
});

test('P0H-4 连续 gate → handoff：applicability=current，报告自身不导致 stale（N1）', () => {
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
  assert.match(human.stdout, new RegExp(`- 报告 HEAD：${headFull.slice(0, 7)}`));
  assert.match(human.stdout, /- 适用性：当前/);
  assert.match(human.stdout, /结果：passed/);
  assert.match(human.stdout, /步骤数：1/);
});

test('P0H-5 改工作区 → handoff：applicability=stale（N2）', () => {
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
  assert.match(human.stdout, new RegExp(`- 报告 HEAD：${(report.head ?? '').slice(0, 7)}`));
  assert.match(human.stdout, /- 适用性：过期（工作区已变化）/);
});

test('P0H-6 新 commit → handoff：stale，显示报告与当前短 SHA（N3）', () => {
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
      `- 适用性：过期（报告 HEAD ${oldShort}，当前 ${newShort}；工作区未变化）`,
    ),
    human.stdout,
  );
});

test('P0H-7 旧报告缺绑定字段 → applicability=unknown，不崩溃（N4）', () => {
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
  assert.match(human.stdout, /- 报告 HEAD：未记录/);
  assert.match(human.stdout, /- 适用性：无法判断（旧报告未绑定 HEAD）/);
  assert.match(human.stdout, /结果：passed/);
});

test('P0H-8 自定义 --report/--gate-report：同一路径仍判 current（报告自身不算脏）', () => {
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
  assert.equal(report.worktreeHash, sha256(''), '自定义报告路径也应被排除');

  const json = handoff(['--dir', dir, '--gate-report', customReport, '--json']);
  assert.equal(json.status, 0);
  const facts = JSON.parse(json.stdout) as { gate: { applicability: string; path: string } };
  assert.equal(facts.gate.path, customReport);
  assert.equal(facts.gate.applicability, 'current');
});

test('帮助文本包含 handoff 用法', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow handoff \[--dir=<项目目录>\]/);
  assert.match(result.stdout, /交接/);
});

test('P0H-9 追加交付记录自决与待复核：有节逐条列出，缺节/空节如实写，--json 不变', () => {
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
  // 缺「需要人工复核」节；「自决记录」只有子标题 → 空节。至少一节 present，所以仍列出。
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

  // 两节都缺失的旧交付记录：不在正文展开，只在节尾汇总条数。
  writeTask(
    dir,
    '交付-C.md',
    ['---', 'title: 交付 C（旧格式）', '---', '', '# 交付 C', '', '## 未验证', '', '无。', ''].join('\n'),
  );

  const human = handoff(['--dir', dir]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /## 交付记录自决与待复核/);
  assert.doesNotMatch(human.stdout, /## 本任务自决与待复核/);
  assert.ok(human.stdout.includes('- 交付-A.md'));
  assert.ok(human.stdout.includes('  - 自决记录：'));
  assert.ok(human.stdout.includes('    - 自决：先按契约做完，中途不提问。'));
  assert.ok(human.stdout.includes('  - 需要人工复核：未提供'));
  assert.ok(human.stdout.includes('- 交付-B.md'));
  assert.ok(human.stdout.includes('  - 自决记录：（空）'));
  assert.ok(human.stdout.includes('  - 需要人工复核：无'));
  // 两节都缺失的旧记录不展开，只留一行汇总。
  assert.equal(human.stdout.includes('交付-C'), false, '两节都缺失的旧交付记录不应展开');
  assert.ok(human.stdout.includes('- 另有 1 份旧交付记录未提供两节，已省略'));
  // 仍不写判断与下一步：两个标题在节尾留空。
  assert.match(human.stdout, /## 判断（留空）\n\n## 下一步（留空）\n$/);

  // --json 契约不变：没有新增字段，两节事实只进 Markdown。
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

test('P0H-10 无交付记录：交付记录自决与待复核写“无交付记录”，不编造', () => {
  const dir = makeRepo();
  const human = handoff(['--dir', dir]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /## 交付记录自决与待复核\n\n- 无交付记录\n/);
  assert.match(human.stdout, /## 判断（留空）/);
});
