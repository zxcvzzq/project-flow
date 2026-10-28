import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FIXTURES = join(ROOT, 'tests/fixtures/lesson');
/** 每个测试文件用独立 FLOW_HOME，避免读写开发机真实 ~/.project-flow。 */
const TEST_HOME = join(mkdtempSync(join(tmpdir(), 'flow-lesson-home-')), 'home');
const NORMAL = join(FIXTURES, 'receipt-normal.md');
const NORMAL_COPY = join(FIXTURES, 'receipt-normal-copy.md');
const NO_SECTION = join(FIXTURES, 'receipt-no-section.md');
const NONE = join(FIXTURES, 'receipt-none.md');
const NONE_VARIANT = join(FIXTURES, 'receipt-none-variant.md');
const NONE_SLASH = join(FIXTURES, 'receipt-none-slash.md');
const MISSING_FIELDS = join(FIXTURES, 'receipt-missing-fields.md');
const EMPTY_FIELD = join(FIXTURES, 'receipt-empty-field.md');
const STAR_BULLETS = join(FIXTURES, 'receipt-star-bullets.md');
const NO_LAST_VERIFIED = join(FIXTURES, 'receipt-no-last-verified.md');
const NO_FRONT_MATTER = join(FIXTURES, 'receipt-no-front-matter.md');
const LEDGER_TWO = join(FIXTURES, 'ledger-two.md');
const LEDGER_THREE = join(FIXTURES, 'ledger-three.md');
const DEFAULT_LEDGER = 'docs/engineering/ledger/经验台账.md';

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(
  args: string[],
  cwd = ROOT,
  env: NodeJS.ProcessEnv = { FLOW_HOME: TEST_HOME },
): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    cwd,
    env: { ...process.env, ...env },
  });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function lesson(
  args: string[],
  cwd = ROOT,
  env?: NodeJS.ProcessEnv,
): RunResult {
  return run(['lesson', ...args], cwd, env);
}

function tempDir(prefix = 'flow-lesson-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function ledgerIn(dir: string): string {
  return join(dir, DEFAULT_LEDGER);
}

function readText(path: string): string {
  return readFileSync(path, 'utf8');
}

function copyLedger(fixture: string, name = '台账.md'): { dir: string; path: string } {
  const dir = tempDir();
  const path = join(dir, name);
  copyFileSync(fixture, path);
  return { dir, path };
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function assertNoStack(result: RunResult): void {
  assert.deepEqual(stackLines(result.stderr), [], 'stderr 不应出现堆栈');
}

test('G1 正常收录：退出 0，写入默认台账 L-001 与六字段', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /已收录 L-001：非法参数必须显式失败，不能回落默认值/);

  const ledger = readText(ledgerIn(dir));
  for (const expected of [
    '# 项目经验台账',
    '> 本文件由 `flow lesson add` 追加；每条状态默认 CANDIDATE，晋级后由人改状态。',
    '## L-001 · 非法参数必须显式失败，不能回落默认值',
    '- 状态：CANDIDATE',
    `- 来源：${NORMAL} @ f807d5d`,
    '- 收录日期：2026-10-24',
    '- 触发信号：改 CLI 参数解析',
    '- 一句话结论：非法参数必须显式失败，不能回落默认值',
    '- 证据：DESIGN §10.1；tests/cli.test.ts',
    '- 适用范围：所有 CLI 命令',
    '- 失效条件：参数解析换成库且库自身抛错',
    '- 复核日期：2026-10-24',
  ]) {
    assert.ok(ledger.includes(`${expected}\n`), `台账缺少：${expected}`);
  }
  assert.match(ledger, /^- 内容哈希：[0-9a-f]{12}$/m);
});

test('G2 缺 ## 本次发现：退出 1 并点名缺节，台账不创建', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${NO_SECTION}`, `--dir=${dir}`]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /交付记录缺 ## 本次发现/);
  assert.equal(existsSync(ledgerIn(dir)), false);
  assert.equal(existsSync(join(dir, 'docs')), false);
});

test('G3 内容为无/无新增：退出 0、不写台账、不建目录', () => {
  for (const fixture of [NONE, NONE_VARIANT, NONE_SLASH]) {
    const dir = tempDir();
    const result = lesson(['add', '--to=project', `--from=${fixture}`, `--dir=${dir}`]);

    assert.equal(result.status, 0, `${fixture} 应退出 0`);
    assert.match(result.stdout, /无新增，不收录/);
    assert.equal(existsSync(ledgerIn(dir)), false);
    assert.equal(existsSync(join(dir, 'docs')), false);
  }
});

test('G4 缺字段/空值：退出 1，逐个列出缺哪个', () => {
  const dir = tempDir();
  const missing = lesson(['add', '--to=project', `--from=${MISSING_FIELDS}`, `--dir=${dir}`]);

  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /本次发现缺字段/);
  for (const field of ['证据', '适用范围', '失效条件', '复核日期']) {
    assert.match(missing.stderr, new RegExp(field));
  }
  assert.doesNotMatch(missing.stderr, /缺字段：.*(触发信号|一句话结论)/);
  assert.equal(existsSync(ledgerIn(dir)), false);

  const emptyDir = tempDir();
  const empty = lesson(['add', '--to=project', `--from=${EMPTY_FIELD}`, `--dir=${emptyDir}`]);
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /缺字段：证据/);
  assert.equal(existsSync(ledgerIn(emptyDir)), false);
});

test('G5 重复收录：第二次退出 1「已收录」，台账逐字不变', () => {
  const dir = tempDir();
  const first = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);
  assert.equal(first.status, 0);
  const before = readText(ledgerIn(dir));

  const second = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /已收录/);
  assert.equal(readText(ledgerIn(dir)), before);

  // 同一内容哈希、不同回执路径/日期，也必须判重。
  const copy = lesson(['add', '--to=project', `--from=${NORMAL_COPY}`, `--dir=${dir}`]);
  assert.equal(copy.status, 1);
  assert.match(copy.stderr, /已收录/);
  assert.equal(readText(ledgerIn(dir)), before);
});

test('连续收录：L-001/L-002 递增，头部只出现一次，两条哈希都在', () => {
  const dir = tempDir();
  assert.equal(lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]).status, 0);
  const second = lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${dir}`]);

  assert.equal(second.status, 0);
  assert.match(second.stdout, /已收录 L-002：/);
  const ledger = readText(ledgerIn(dir));
  assert.equal((ledger.match(/^# 项目经验台账$/gm) ?? []).length, 1);
  assert.ok(ledger.includes('## L-001 · 非法参数必须显式失败，不能回落默认值'));
  assert.ok(ledger.includes('## L-002 · 中文宽度必须按显示宽度算，不按字符数'));
  assert.equal((ledger.match(/^- 内容哈希：/gm) ?? []).length, 2);
});

test('G6 ID 递增：已有 L-003 时新条目为 L-004，旧条目保留', () => {
  const { path } = copyLedger(LEDGER_THREE);
  const result = lesson(['add', '--to=project', `--from=${NORMAL}`, `--ledger=${path}`]);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /已收录 L-004：/);
  const ledger = readText(path);
  assert.ok(ledger.includes('## L-001 · 结论一'));
  assert.ok(ledger.includes('## L-003 · 结论三'));
  assert.ok(ledger.includes('## L-004 · 非法参数必须显式失败，不能回落默认值'));
  assert.ok(ledger.indexOf('## L-003') < ledger.indexOf('## L-004'));
});

test('G7 list / --json：按 ID 升序，字段与格式正确', () => {
  const { path } = copyLedger(LEDGER_TWO);
  const human = lesson(['list', `--ledger=${path}`]);

  assert.equal(human.status, 0);
  assert.deepEqual(human.stdout.trimEnd().split('\n'), [
    '[project] L-001  CANDIDATE  结论一',
    '[project] L-002  CANDIDATE  结论二',
  ]);

  const json = lesson(['list', `--ledger=${path}`, '--json']);
  assert.equal(json.status, 0);
  assert.equal(json.stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一行');
  assert.deepEqual(JSON.parse(json.stdout), {
    schemaVersion: 1,
    entries: [
      {
        id: 'L-001',
        status: 'CANDIDATE',
        conclusion: '结论一',
        source: 'docs/engineering/tasks/交付-A.md @ f807d5d',
        date: '2026-10-20',
        hash: '111111111111',
        sourceDomain: 'project',
      },
      {
        id: 'L-002',
        status: 'CANDIDATE',
        conclusion: '结论二',
        source: 'docs/engineering/tasks/交付-B.md @ abc1234',
        date: '2026-10-21',
        hash: '222222222222',
        sourceDomain: 'project',
      },
    ],
    total: 2,
    truncated: false,
  });

  // 默认台账：--dir 下的 docs/engineering/ledger/经验台账.md
  const dir = tempDir();
  assert.equal(lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]).status, 0);
  const viaDir = lesson(['list', `--dir=${dir}`]);
  assert.equal(viaDir.status, 0);
  assert.deepEqual(viaDir.stdout.trimEnd().split('\n'), [
    '[project] L-001  CANDIDATE  非法参数必须显式失败，不能回落默认值',
  ]);
});

test('F14 list --json 缺台账：输出空 entries（一行）退出 0，不输出人类文案', () => {
  const dir = tempDir();
  const result = lesson(['list', `--dir=${dir}`, '--json']);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.deepEqual(JSON.parse(result.stdout), { schemaVersion: 1, entries: [], total: 0, truncated: false });
  assert.equal(result.stdout.trim().split('\n').length, 1);
  // 人类可读模式保持原提示。
  const human = lesson(['list', `--dir=${dir}`]);
  assert.equal(human.status, 0);
  assert.equal(
    human.stdout.trim(),
    `台账为空（操作者库 ${join(TEST_HOME, 'experience/ledger.md')} 不存在；项目台账 ${ledgerIn(dir)} 不存在）`,
  );
});

test('G8 promote：生成提案含六字段与 E1/GLOBAL/PROPOSED，不写台账', () => {
  const { path } = copyLedger(LEDGER_TWO);
  const before = readText(path);
  const result = lesson(['promote', '--id=L-001', `--ledger=${path}`]);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  for (const expected of [
    '# 启动包改进提案：结论一',
    '## 候选条目',
    '- ID：L-001',
    '- 成熟度：E1_EVIDENCED',
    '- 作用域：GLOBAL',
    '- 状态：PROPOSED',
    '- 来源：docs/engineering/tasks/交付-A.md @ f807d5d',
    '- 触发信号：触发一',
    '- 一句话结论：结论一',
    '- 证据：证据一；DESIGN §9',
    '- 适用范围：范围一',
    '- 失效条件：失效一',
    '- 复核日期：2026-10-20',
    '## 边界',
    '单项目证据',
    '未跨项目验证',
    '需评审',
  ]) {
    assert.ok(result.stdout.includes(expected), `提案缺少：${expected}`);
  }
  assert.equal(readText(path), before, 'promote 不得修改台账');

  const again = lesson(['promote', '--id=L-001', `--ledger=${path}`]);
  assert.equal(again.status, 0);
  assert.equal(again.stdout, result.stdout, '同输入两次输出必须逐字一致');
});

test('G9 promote --id 不存在：退出 1，stdout 为空', () => {
  const { path } = copyLedger(LEDGER_TWO);
  const before = readText(path);
  const result = lesson(['promote', '--id=L-009', `--ledger=${path}`]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /L-009/);
  assert.equal(result.stdout, '');
  assert.equal(readText(path), before);
});

test('G10 --out 已存在且无 --force：退出 2，原文件不变；--force 覆盖', () => {
  const { dir, path } = copyLedger(LEDGER_TWO);
  const out = join(dir, '提案.md');
  writeFileSync(out, '原文件\n', 'utf8');

  const blocked = lesson(['promote', '--id=L-001', `--ledger=${path}`, `--out=${out}`]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /已存在/);
  assert.equal(blocked.stdout, '');
  assert.equal(readText(out), '原文件\n');

  const forced = lesson([
    'promote',
    '--id=L-001',
    `--ledger=${path}`,
    `--out=${out}`,
    '--force',
  ]);
  assert.equal(forced.status, 0);
  assert.match(forced.stdout, /已写入/);
  assert.match(readText(out), /^# 启动包改进提案：结论一/);

  const noParent = lesson([
    'promote',
    '--id=L-001',
    `--ledger=${path}`,
    `--out=${join(dir, 'missing-dir', '提案.md')}`,
  ]);
  assert.equal(noParent.status, 2);
  assert.match(noParent.stderr, /输出目录不存在/);
});

test('G11 非法参数/坏台账：退出 2，无堆栈', () => {
  const dir = tempDir();
  const badLedger = join(dir, 'ledger-as-dir');
  mkdirSync(badLedger);

  const badCases: string[][] = [
    ['add', '--to=project', `--from=${NORMAL}`, `--ledger=${badLedger}`],
    ['list', `--ledger=${badLedger}`],
    ['promote', '--id=L-001', `--ledger=${badLedger}`],
    ['add', `--from=${NORMAL}`, '--nope'],
    ['add', `--from=${NORMAL}`, '--force'],
    ['list', '--json', '--nope'],
    ['promote'],
    ['promote', '--id='],
    ['frobnicate'],
    [],
  ];
  for (const args of badCases) {
    const result = lesson(args);
    assert.equal(result.status, 2, `参数 ${JSON.stringify(args)} 应退出 2`);
    if (args.includes('--json')) {
      // JSON 模式：错误只走 stdout 信封，stderr 必须为空。
      assert.equal(result.stderr, '', `参数 ${JSON.stringify(args)} 的 stderr 应为空`);
      const envelope = JSON.parse(result.stdout) as {
        schemaVersion: number;
        ok: boolean;
        error: { code: string; message: string };
      };
      assert.equal(envelope.schemaVersion, 1);
      assert.equal(envelope.ok, false);
      assert.equal(envelope.error.code, 'usage');
    } else {
      assert.notEqual(result.stderr, '', `参数 ${JSON.stringify(args)} 应给出错误说明`);
    }
    assertNoStack(result);
  }

  const promoteForceNoOut = lesson(['promote', '--id=L-001', '--force']);
  assert.equal(promoteForceNoOut.status, 2);
  assertNoStack(promoteForceNoOut);

  // 写台账失败（台账父路径是文件）：退出 2，且不留半条。
  const fileAsDir = join(dir, 'not-a-dir');
  writeFileSync(fileAsDir, 'x', 'utf8');
  const writeFail = lesson([
    'add',
    '--to=project',
    `--from=${NORMAL}`,
    `--ledger=${join(fileAsDir, '台账.md')}`,
  ]);
  assert.equal(writeFail.status, 2);
  assertNoStack(writeFail);
  assert.equal(existsSync(join(fileAsDir, '台账.md')), false);
});

test('读取错误：回执不存在/不是文件 → 退出 2；无 front matter → 退出 2', () => {
  const dir = tempDir();

  const missing = lesson(['add', '--to=project', `--from=${join(dir, '不存在.md')}`, `--dir=${dir}`]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /不存在/);
  assert.equal(missing.stdout, '');

  const dirAsReceipt = lesson(['add', '--to=project', `--from=${dir}`, `--dir=${dir}`]);
  assert.equal(dirAsReceipt.status, 2);
  assertNoStack(dirAsReceipt);

  const noFrontMatter = lesson(['add', '--to=project', `--from=${NO_FRONT_MATTER}`, `--dir=${dir}`]);
  assert.equal(noFrontMatter.status, 2);
  assert.match(noFrontMatter.stderr, /front matter/);
  assertNoStack(noFrontMatter);
  assert.equal(existsSync(ledgerIn(dir)), false);
});

test('缺 last_verified：退出 1，不落盘', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${NO_LAST_VERIFIED}`, `--dir=${dir}`]);

  assert.equal(result.status, 1);
  assert.match(result.stderr, /last_verified/);
  assert.equal(existsSync(ledgerIn(dir)), false);
});

test('行首 * 与缩进：字段仍能解析，收录日期取回执 last_verified', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${dir}`]);

  assert.equal(result.status, 0);
  const ledger = readText(ledgerIn(dir));
  assert.ok(ledger.includes('- 触发信号：表格列宽计算'));
  assert.ok(ledger.includes('- 一句话结论：中文宽度必须按显示宽度算，不按字符数'));
  assert.ok(ledger.includes('- 收录日期：2026-10-21'));
  assert.ok(ledger.includes(`- 来源：${STAR_BULLETS} @ abc1234`));
});

test('台账不存在：list 退出 0 并说明；promote 退出 1', () => {
  const dir = tempDir();
  const listed = lesson(['list', `--dir=${dir}`]);
  assert.equal(listed.status, 0);
  assert.equal(
    listed.stdout.trim(),
    `台账为空（操作者库 ${join(TEST_HOME, 'experience/ledger.md')} 不存在；项目台账 ${ledgerIn(dir)} 不存在）`,
  );

  const promoted = lesson(['promote', '--id=L-001', `--dir=${dir}`]);
  assert.equal(promoted.status, 1);
  assert.match(promoted.stderr, /L-001/);
});

test('P1 原子写：add 成功后台账目录无 .tmp-* 残留，锁已删除', () => {
  const dir = tempDir();
  const result = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);
  assert.equal(result.status, 0);

  const ledgerDir = dirname(ledgerIn(dir));
  assert.deepEqual(
    readdirSync(ledgerDir).filter((name) => name.includes('.tmp-')),
    [],
  );
  assert.equal(existsSync(`${ledgerIn(dir)}.lock`), false, '成功后锁应被删除');
});

test('P2 lesson 锁：已存在 <ledger>.lock 时 add 退出 2、台账不变；删锁后可 add', () => {
  const dir = tempDir();
  assert.equal(lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]).status, 0);
  const before = readText(ledgerIn(dir));
  const lockPath = `${ledgerIn(dir)}.lock`;
  writeFileSync(lockPath, '999999\n', 'utf8');

  const blocked = lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${dir}`]);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /锁|另一个 add/);
  assertNoStack(blocked);
  assert.equal(readText(ledgerIn(dir)), before, '被锁时台账不得改动');
  assert.equal(existsSync(lockPath), true, '他人持有的锁不应被本次调用删除');

  // 被锁时也不应留下半条临时文件。
  assert.deepEqual(
    readdirSync(dirname(lockPath)).filter((name) => name.includes('.tmp-')),
    [],
  );

  unlinkSync(lockPath);
  const after = lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${dir}`]);
  assert.equal(after.status, 0);
  assert.match(after.stdout, /已收录 L-002/);
  assert.equal(existsSync(lockPath), false, '成功 add 后锁应被删除');
});

test('P2 lesson 锁：内容不合规/重复收录时也释放锁', () => {
  const dir = tempDir();
  const lockPath = `${ledgerIn(dir)}.lock`;

  const invalid = lesson(['add', '--to=project', `--from=${NO_SECTION}`, `--dir=${dir}`]);
  assert.equal(invalid.status, 1);
  assert.equal(existsSync(lockPath), false);

  assert.equal(lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]).status, 0);
  const duplicate = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`]);
  assert.equal(duplicate.status, 1);
  assert.equal(existsSync(lockPath), false);
});


/** 操作者 home 夹具：每个用例独立目录，避免互相影响。 */
function operatorHome(): { home: string; ledger: string; env: NodeJS.ProcessEnv } {
  const home = join(tempDir('flow-lesson-operator-'), 'home');
  return {
    home,
    ledger: join(home, 'experience', 'ledger.md'),
    env: { FLOW_HOME: home },
  };
}

interface FindingFixture {
  trigger: string;
  conclusion: string;
  evidence: string;
  scope: string;
  invalidation: string;
  reviewDate: string;
}

function writeReceipt(dir: string, name: string, finding: FindingFixture): string {
  const path = join(dir, name);
  writeFileSync(
    path,
    [
      '---',
      `title: ${name}`,
      'doc_type: record',
      'status: READY_FOR_REVIEW',
      'last_verified: 2026-10-28',
      'verified_against: 0123456',
      '---',
      '',
      '# 交付记录',
      '',
      '## 本次发现',
      '',
      `- 触发信号：${finding.trigger}`,
      `- 一句话结论：${finding.conclusion}`,
      `- 证据：${finding.evidence}`,
      `- 适用范围：${finding.scope}`,
      `- 失效条件：${finding.invalidation}`,
      `- 复核日期：${finding.reviewDate}`,
      '',
    ].join('\n'),
    'utf8',
  );
  return path;
}

const UNSAFE_FINDING: FindingFixture = {
  trigger: '在 /Users/alice/work/project 复现',
  conclusion: '联系 alice@example.com 或访问 http://example.com/issue',
  evidence: '服务 10.1.2.3；UUID 550e8400-e29b-41d4-a716-446655440000',
  scope: '所有 CLI 命令',
  invalidation: '改用脱敏后的地址',
  reviewDate: '2026-10-28',
};

test('OP1 默认收录写操作者库：$FLOW_HOME/experience/ledger.md，OP-001 起，首次才建目录', () => {
  const { home, ledger, env } = operatorHome();
  const result = lesson(['add', `--from=${NORMAL}`], ROOT, env);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, /已收录 OP-001：/);
  assert.equal(existsSync(ledger), true);
  const text = readText(ledger);
  assert.ok(text.startsWith('# 操作者经验台账\n'));
  assert.ok(text.includes('## OP-001 · 非法参数必须显式失败，不能回落默认值'));
  assert.ok(text.includes('- 收录日期：2026-10-24'));
  assert.equal(existsSync(`${ledger}.lock`), false);
  assert.deepEqual(
    readdirSync(dirname(ledger)).filter((name) => name.includes('.tmp-')),
    [],
  );

  const second = lesson(['add', `--from=${STAR_BULLETS}`], ROOT, env);
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /已收录 OP-002：/);
  const after = readText(ledger);
  assert.equal((after.match(/^# 操作者经验台账$/gm) ?? []).length, 1);
  assert.ok(after.indexOf('## OP-001') < after.indexOf('## OP-002'));
  assert.equal(existsSync(join(home, 'experience')), true);
});

test('OP2 重复收录到操作者库：内容哈希冲突退出 1，台账逐字不变', () => {
  const { ledger, env } = operatorHome();
  const first = lesson(['add', `--from=${NORMAL}`], ROOT, env);
  assert.equal(first.status, 0, first.stderr);
  const before = readText(ledger);

  const second = lesson(['add', `--from=${NORMAL_COPY}`], ROOT, env);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /已收录/);
  assert.equal(readText(ledger), before);
  assert.equal(existsSync(`${ledger}.lock`), false);
});

test('OP3 --to 非法退出 2；--ledger 未给 --to 按 project；--to=operator + --ledger 冲突', () => {
  const dir = tempDir();
  const bad = lesson(['add', `--from=${NORMAL}`, '--to=frobnicate']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--to/);
  assertNoStack(bad);

  // 旧用法：显式 --ledger 且未给 --to，仍写项目台账（L-001），不静默改投操作者库。
  const inferredLedger = join(dir, '旧用法台账.md');
  const inferred = lesson(['add', `--from=${NORMAL}`, `--ledger=${inferredLedger}`]);
  assert.equal(inferred.status, 0, inferred.stderr);
  assert.match(inferred.stdout, /已收录 L-001/);
  const inferredText = readText(inferredLedger);
  assert.ok(inferredText.startsWith('# 项目经验台账'));
  assert.ok(inferredText.includes('## L-001'));

  const conflictLedger = join(dir, '冲突台账.md');
  const conflict = lesson([
    'add',
    '--to=operator',
    `--ledger=${conflictLedger}`,
    `--from=${NORMAL}`,
  ]);
  assert.equal(conflict.status, 2);
  assert.match(conflict.stderr, /--ledger/);
  assertNoStack(conflict);
  assert.equal(existsSync(conflictLedger), false);
});

test('OP4 操作者收录前脱敏扫描：命中逐条列出退出 1，不建目录不写文件', () => {
  const { home, ledger, env } = operatorHome();
  const receipt = writeReceipt(tempDir(), 'unsafe.md', UNSAFE_FINDING);

  const result = lesson(['add', `--from=${receipt}`], ROOT, env);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /疑似敏感信息/);
  for (const expected of ['绝对路径', '/Users/alice/work/project', '邮箱', 'alice@example.com', 'IPv4', '10.1.2.3', '非本地 URL', 'http://example.com/issue', 'UUID']) {
    assert.match(result.stderr, new RegExp(expected.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  }
  assert.equal(existsSync(join(home, 'experience')), false);
  assert.equal(existsSync(ledger), false);
  assertNoStack(result);
});

test('OP5 --allow-unsafe 显式覆盖：打印「未脱敏，待复核」并收录', () => {
  const { ledger, env } = operatorHome();
  const receipt = writeReceipt(tempDir(), 'unsafe.md', UNSAFE_FINDING);

  const result = lesson(['add', `--from=${receipt}`, '--allow-unsafe'], ROOT, env);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /未脱敏，待复核/);
  assert.match(result.stderr, /字段「触发信号」/);
  assert.match(result.stdout, /已收录 OP-001/);
  assert.ok(readText(ledger).includes('/Users/alice/work/project'));
});

test('OP6 项目收录不扫描：同一未脱敏回执 --to=project 直接成功', () => {
  const dir = tempDir();
  const receipt = writeReceipt(tempDir(), 'unsafe.md', UNSAFE_FINDING);

  const result = lesson(['add', '--to=project', `--from=${receipt}`, `--dir=${dir}`]);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
  const text = readText(ledgerIn(dir));
  assert.ok(text.includes('/Users/alice/work/project'));
  assert.ok(text.includes('## L-001'));
});

test('OP7 list --source：默认 all，逐条带 [operator]/[project]；可只列单源', () => {
  const { env } = operatorHome();
  const projectDir = tempDir();
  assert.equal(lesson(['add', `--from=${NORMAL}`], ROOT, env).status, 0);
  assert.equal(
    lesson(['add', '--to=project', `--from=${STAR_BULLETS}`, `--dir=${projectDir}`], ROOT, env).status,
    0,
  );

  const all = lesson(['list', `--dir=${projectDir}`], ROOT, env);
  assert.equal(all.status, 0, all.stderr);
  assert.deepEqual(all.stdout.trimEnd().split('\n'), [
    '[operator] OP-001  CANDIDATE  非法参数必须显式失败，不能回落默认值',
    '[project] L-001  CANDIDATE  中文宽度必须按显示宽度算，不按字符数',
  ]);

  const operatorOnly = lesson(['list', '--source=operator', `--dir=${projectDir}`], ROOT, env);
  assert.equal(operatorOnly.status, 0);
  assert.deepEqual(operatorOnly.stdout.trimEnd().split('\n'), [
    '[operator] OP-001  CANDIDATE  非法参数必须显式失败，不能回落默认值',
  ]);

  const projectOnly = lesson(['list', '--source=project', `--dir=${projectDir}`], ROOT, env);
  assert.equal(projectOnly.status, 0);
  assert.deepEqual(projectOnly.stdout.trimEnd().split('\n'), [
    '[project] L-001  CANDIDATE  中文宽度必须按显示宽度算，不按字符数',
  ]);

  const json = lesson(['list', `--dir=${projectDir}`, '--json'], ROOT, env);
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    entries: Array<{ id: string; sourceDomain: string }>;
  };
  assert.equal(data.schemaVersion, 1);
  assert.deepEqual(
    data.entries.map((entry) => [entry.id, entry.sourceDomain]),
    [
      ['OP-001', 'operator'],
      ['L-001', 'project'],
    ],
  );

  const bad = lesson(['list', '--source=frobnicate'], ROOT, env);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /--source/);
});

test('OP8 promote --id=OP-001 读操作者库并标明跨项目证据；缺失退出 1', () => {
  const { env } = operatorHome();
  assert.equal(lesson(['add', `--from=${NORMAL}`], ROOT, env).status, 0);

  const promoted = lesson(['promote', '--id=OP-001'], ROOT, env);
  assert.equal(promoted.status, 0, promoted.stderr);
  assert.match(promoted.stdout, /^- ID：OP-001$/m);
  assert.match(promoted.stdout, /操作者经验库\/跨项目证据/);
  assert.match(promoted.stdout, /跨项目证据：来自操作者经验库/);
  assert.doesNotMatch(promoted.stdout, /单项目证据/);

  const missing = lesson(['promote', '--id=OP-009'], ROOT, env);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /OP-009/);
  assert.equal(missing.stdout, '');
});

test('OP9 FLOW_HOME 为空/相对路径：add/list/suggest 退出 2 并点名变量，不建目录', () => {
  for (const value of ['', 'relative/path']) {
    const env = { FLOW_HOME: value };
    for (const args of [
      ['add', `--from=${NORMAL}`],
      ['list'],
      ['suggest', '--role=builder'],
    ]) {
      const result = lesson(args, ROOT, env);
      assert.equal(result.status, 2, `${args.join(' ')}（FLOW_HOME=${JSON.stringify(value)}）应退出 2`);
      assert.match(result.stderr, /FLOW_HOME/);
      assertNoStack(result);
    }
  }
});


test('OP10 项目路径与 FLOW_HOME 解耦：FLOW_HOME 非法时 --to=project/list --source=project 仍可用', () => {
  const dir = tempDir();
  const env = { FLOW_HOME: 'relative/path' };

  const added = lesson(['add', '--to=project', `--from=${NORMAL}`, `--dir=${dir}`], ROOT, env);
  assert.equal(added.status, 0, added.stderr);
  assert.equal(existsSync(ledgerIn(dir)), true);

  const listed = lesson(['list', '--source=project', `--dir=${dir}`, '--json'], ROOT, env);
  assert.equal(listed.status, 0, listed.stderr);
  const data = JSON.parse(listed.stdout) as {
    entries: Array<{ id: string; sourceDomain: string }>;
  };
  assert.deepEqual(
    data.entries.map((entry) => [entry.id, entry.sourceDomain]),
    [['L-001', 'project']],
  );
});

test('OP11 操作者台账写入失败：退出 2，不留半条/临时文件/锁', () => {
  const { home, env } = operatorHome();
  mkdirSync(join(home, 'experience', 'ledger.md'), { recursive: true });

  const result = lesson(['add', `--from=${NORMAL}`], ROOT, env);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /台账/);
  assertNoStack(result);
  assert.equal(existsSync(join(home, 'experience', 'ledger.md.lock')), false);
  assert.deepEqual(
    readdirSync(join(home, 'experience')).filter((name) => name.includes('.tmp-')),
    [],
  );
  assert.equal(readdirSync(join(home, 'experience')).includes('ledger.md'), true);
});

test('帮助文本包含 lesson 三个子命令', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow lesson add --from=<交付记录\.md>/);
  assert.match(result.stdout, /flow lesson list \[--source=/);
  assert.match(result.stdout, /flow lesson promote --id=<OP-001\|L-001>/);
});
