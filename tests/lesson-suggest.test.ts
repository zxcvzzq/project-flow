import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const DEFAULT_LEDGER = 'docs/engineering/ledger/经验台账.md';
/** Each test file gets its own FLOW_HOME so it never touches the developer's real ~/.project-flow. */
const TEST_HOME = join(mkdtempSync(join(tmpdir(), 'flow-suggest-home-')), 'home');
const OPERATOR_LEDGER = join(TEST_HOME, 'experience', 'ledger.md');

const LEDGER = [
  '# 项目经验台账',
  '',
  '> 测试夹具：只用于 lesson suggest。',
  '',
  '## L-001 · 非法参数必须显式失败',
  '- 状态：CANDIDATE',
  '- 来源：docs/engineering/tasks/交付-A.md @ f807d5d',
  '- 收录日期：2026-10-20',
  '- 触发信号：改 CLI 参数解析',
  '- 一句话结论：非法参数必须显式失败，不能回落默认值',
  '- 证据：tests/cli.test.ts',
  '- 适用范围：所有 CLI 命令',
  '- 失效条件：参数解析换成库',
  '- 复核日期：2026-10-20',
  '- 内容哈希：111111111111',
  '',
  '## L-002 · 静默失败必须显式报错',
  '- 状态：CANDIDATE',
  '- 来源：docs/engineering/tasks/交付-B.md @ abc1234',
  '- 收录日期：2026-10-21',
  '- 触发信号：builder 修改 src/core/score.ts 时静默失败',
  '- 一句话结论：静默失败必须显式报错，不能吞异常',
  '- 证据：tests/score.test.ts',
  '- 适用范围：src/core 目录与 builder 角色',
  '- 失效条件：错误被上层统一捕获',
  '- 复核日期：2026-10-21',
  '- 内容哈希：222222222222',
  '',
  '## L-003 · 评审记录要写日期',
  '- 状态：CANDIDATE',
  '- 来源：docs/engineering/tasks/交付-C.md @ def5678',
  '- 收录日期：2026-10-22',
  '- 触发信号：reviewer 更新评审记录',
  '- 一句话结论：评审记录必须写清日期',
  '- 证据：docs/engineering/review/',
  '- 适用范围：reviewer 角色',
  '- 失效条件：评审记录模板变更',
  '- 复核日期：2026-10-22',
  '- 内容哈希：333333333333',
  '',
  '## L-004 · 交接记录要带日期',
  '- 状态：CANDIDATE',
  '- 来源：docs/engineering/tasks/交付-D.md @ 9876abc',
  '- 收录日期：2026-10-23',
  '- 触发信号：ops 值班交接',
  '- 一句话结论：交接记录必须带日期',
  '- 证据：docs/engineering/evidence/',
  '- 适用范围：ops 角色',
  '- 失效条件：交接记录模板变更',
  '- 复核日期：2026-10-23',
  '- 内容哈希：444444444444',
  '',
].join('\n');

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

function suggest(
  args: string[],
  cwd = ROOT,
  env?: NodeJS.ProcessEnv,
): RunResult {
  return run(['lesson', 'suggest', ...args], cwd, env);
}

function tempDir(prefix = 'flow-lesson-suggest-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function projectWithLedger(text = LEDGER): { dir: string; ledgerPath: string } {
  const dir = tempDir();
  const ledgerPath = join(dir, DEFAULT_LEDGER);
  mkdirSync(dirname(ledgerPath), { recursive: true });
  writeFileSync(ledgerPath, text, 'utf8');
  return { dir, ledgerPath };
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function assertNoStack(result: RunResult): void {
  assert.deepEqual(stackLines(result.stderr), [], 'stderr must not contain a stack trace');
}

function jsonLines(result: RunResult): unknown {
  assert.equal(result.stdout.trim().split('\n').length, 1, '--json stdout must be a single line');
  return JSON.parse(result.stdout);
}

test('R1 path hit: src/core/score.ts hits L-002, hit names src/core, score=4', () => {
  const { dir } = projectWithLedger();
  const result = suggest(['--path=src/core/score.ts', `--dir=${dir}`]);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.deepEqual(result.stdout.trimEnd().split('\n'), [
    'L-002  score 4  静默失败必须显式报错，不能吞异常',
    '  hits: project; path src, core, score, ts',
  ]);

  const json = suggest(['--path=src/core/score.ts', `--dir=${dir}`, '--json']);
  assert.equal(json.status, 0);
  assert.deepEqual(jsonLines(json), {
    schemaVersion: 1,
    entries: [
      {
        id: 'L-002',
        conclusion: '静默失败必须显式报错，不能吞异常',
        scope: 'src/core 目录与 builder 角色',
        hit: 'project; path src, core, score, ts',
        score: 4,
        source: 'project',
      },
    ],
    limit: 3,
    operator: { state: 'missing', path: OPERATOR_LEDGER, entries: 0 },
  });
});

test('R2 role+tag hits: reasons merge', () => {
  const { dir } = projectWithLedger();
  const result = suggest(['--role=builder', '--tag=静默', `--dir=${dir}`]);

  assert.equal(result.status, 0);
  assert.deepEqual(result.stdout.trimEnd().split('\n'), [
    'L-002  score 2  静默失败必须显式报错，不能吞异常',
    '  hits: project; role builder; tag 静默',
  ]);
});

test('R3 no hits: human output is "No matches."; --json returns empty entries and limit', () => {
  const { dir } = projectWithLedger();

  const human = suggest(['--tag=量子引力波', `--dir=${dir}`]);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.equal(human.stdout, 'No matches.\n');

  const json = suggest(['--tag=量子引力波', `--dir=${dir}`, '--json']);
  assert.equal(json.status, 0);
  assert.equal(json.stderr, '');
  assert.deepEqual(jsonLines(json), {
    schemaVersion: 1,
    entries: [],
    limit: 3,
    operator: { state: 'missing', path: OPERATOR_LEDGER, entries: 0 },
  });

  const emptyLedger = projectWithLedger('');
  const emptyHuman = suggest(['--role=builder', `--dir=${emptyLedger.dir}`]);
  assert.equal(emptyHuman.status, 0);
  assert.equal(emptyHuman.stdout, 'No matches.\n');
});

test('R4 limit: default 3 and 1/3 take effect; bad limit/no criteria/unknown flag exit 2', () => {
  const { dir } = projectWithLedger();

  const one = suggest(['--tag=失败', '--limit=1', `--dir=${dir}`]);
  assert.equal(one.status, 0);
  assert.deepEqual(one.stdout.trimEnd().split('\n'), [
    'L-001  score 1  非法参数必须显式失败，不能回落默认值',
    '  hits: project; tag 失败',
  ]);

  const three = suggest(['--tag=失败', '--limit=3', `--dir=${dir}`]);
  assert.equal(three.status, 0);
  assert.deepEqual(
    three.stdout
      .trimEnd()
      .split('\n')
      .filter((line) => /^L-/.test(line))
      .map((line) => line.split('  ')[0]),
    ['L-001', 'L-002'],
  );

  const defaultLimit = suggest(['--tag=失败', `--dir=${dir}`]);
  assert.equal(defaultLimit.status, 0);
  assert.equal(defaultLimit.stdout, three.stdout);

  // The default limit=3 must truncate the fourth entry; only an explicit --limit=4 returns all.
  const capped = suggest(['--tag=必须', `--dir=${dir}`]);
  assert.deepEqual(
    capped.stdout
      .trimEnd()
      .split('\n')
      .filter((line) => /^L-/.test(line))
      .map((line) => line.split('  ')[0]),
    ['L-001', 'L-002', 'L-003'],
  );
  const allFour = suggest(['--tag=必须', '--limit=4', `--dir=${dir}`]);
  assert.deepEqual(
    allFour.stdout
      .trimEnd()
      .split('\n')
      .filter((line) => /^L-/.test(line))
      .map((line) => line.split('  ')[0]),
    ['L-001', 'L-002', 'L-003', 'L-004'],
  );

  const jsonLimit = suggest(['--tag=失败', '--limit=1', `--dir=${dir}`, '--json']);
  assert.deepEqual(jsonLines(jsonLimit), {
    schemaVersion: 1,
    entries: [
      {
        id: 'L-001',
        conclusion: '非法参数必须显式失败，不能回落默认值',
        scope: '所有 CLI 命令',
        hit: 'project; tag 失败',
        score: 1,
        source: 'project',
      },
    ],
    limit: 1,
    operator: { state: 'missing', path: OPERATOR_LEDGER, entries: 0 },
  });

  for (const args of [
    ['--tag=失败', '--limit=0'],
    ['--tag=失败', '--limit=-1'],
    ['--tag=失败', '--limit=1.5'],
    ['--tag=失败', '--limit=abc'],
    ['--tag=失败', '--limit='],
    ['--tag=失败', '--limit'],
    [],
    ['--limit=1'],
    ['--role=builder', '--nope'],
    ['--role='],
    ['--path='],
    ['--tag='],
    ['--tag=   '],
  ]) {
    const result = suggest([...args, `--dir=${dir}`]);
    assert.equal(result.status, 2, `args ${JSON.stringify(args)} must exit 2`);
    assert.notEqual(result.stderr, '', `args ${JSON.stringify(args)} must explain the error`);
    assertNoStack(result);
  }
});

test('R5 missing ledger: exit 0 with a hint; human output has no hits; missing JSON has empty entries', () => {
  const dir = tempDir();
  const ledgerPath = join(dir, DEFAULT_LEDGER);

  const human = suggest(['--role=builder', `--dir=${dir}`]);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.equal(
    human.stdout,
    `Ledger is empty (operator ledger ${OPERATOR_LEDGER} does not exist; project ledger ${ledgerPath} does not exist)\n`,
  );
  assert.equal(existsSync(join(dir, 'docs')), false, 'suggest must not create directories');

  const json = suggest(['--role=builder', `--dir=${dir}`, '--json']);
  assert.equal(json.status, 0);
  assert.deepEqual(jsonLines(json), {
    schemaVersion: 1,
    entries: [],
    limit: 3,
    operator: { state: 'missing', path: OPERATOR_LEDGER, entries: 0 },
  });
});

test('R5 corrupted ledger: garbage text/bad encoding/duplicate ID/path is a directory all exit 2, no stack trace', () => {
  const cases: Array<{ name: string; prepare: (dir: string) => void }> = [
    {
      name: 'garbage text',
      prepare: (dir) => {
        const path = join(dir, DEFAULT_LEDGER);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, '这不是台账，只是一段损坏文本。\n', 'utf8');
      },
    },
    {
      name: 'bad encoding',
      prepare: (dir) => {
        const path = join(dir, DEFAULT_LEDGER);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, Buffer.from([0xff, 0xfe, 0x23, 0x20, 0x00]));
      },
    },
    {
      name: 'duplicate ID',
      prepare: (dir) => {
        projectWithLedgerText(dir, LEDGER.replace('## L-003', '## L-002'));
      },
    },
    {
      name: 'path is a directory',
      prepare: (dir) => {
        mkdirSync(join(dir, DEFAULT_LEDGER), { recursive: true });
      },
    },
  ];

  for (const item of cases) {
    const dir = tempDir();
    item.prepare(dir);
    const result = suggest(['--role=builder', `--dir=${dir}`]);
    assert.equal(result.status, 2, `${item.name} must exit 2`);
    assert.equal(result.stdout, '', `${item.name} stdout must be empty`);
    assert.match(result.stderr, /Ledger is (?:corrupted|not a regular file)/, `${item.name} error must name the ledger`);
    assertNoStack(result);
  }
});

function projectWithLedgerText(dir: string, text: string): void {
  const path = join(dir, DEFAULT_LEDGER);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, 'utf8');
}

test('R6 read-only: ledger sha256 unchanged and no lock/temp files after success/no-hit/corrupted ledger', () => {
  const { dir, ledgerPath } = projectWithLedger();
  const before = sha256(ledgerPath);
  const listingBefore = readdirSync(dirname(ledgerPath)).sort();

  for (const args of [
    ['--path=src/core/score.ts'],
    ['--role=builder', '--tag=静默', '--json'],
    ['--tag=量子引力波'],
  ]) {
    const result = suggest([...args, `--dir=${dir}`]);
    assert.equal(result.status, 0);
  }

  assert.equal(sha256(ledgerPath), before, 'suggest must not modify the ledger');
  assert.deepEqual(readdirSync(dirname(ledgerPath)).sort(), listingBefore);
  assert.equal(existsSync(`${ledgerPath}.lock`), false);

  const corrupt = projectWithLedger('这不是台账，只是一段损坏文本。\n');
  const corruptBefore = sha256(corrupt.ledgerPath);
  const failed = suggest(['--role=builder', `--dir=${corrupt.dir}`]);
  assert.equal(failed.status, 2);
  assert.equal(sha256(corrupt.ledgerPath), corruptBefore, 'a corrupted ledger must not be rewritten either');
  assert.equal(existsSync(`${corrupt.ledgerPath}.lock`), false);
});


const OPERATOR_LEDGER_TEXT = [
  '# 操作者经验台账',
  '',
  '## OP-001 · 操作者跨项目：静默失败',
  '- 状态：CANDIDATE',
  '- 来源：docs/engineering/tasks/交付-OP.md @ 0123456',
  '- 收录日期：2026-10-28',
  '- 触发信号：builder 修改 src/core/score.ts 时静默失败',
  '- 一句话结论：静默失败必须显式报错，不能吞异常',
  '- 证据：跨项目复现记录',
  '- 适用范围：src/core 目录与 builder 角色',
  '- 失效条件：错误被上层统一捕获',
  '- 复核日期：2026-10-28',
  '- 内容哈希：aaaaaaaaaaaa',
  '',
  '## OP-002 · 操作者跨项目：文档单一来源',
  '- 状态：CANDIDATE',
  '- 来源：docs/engineering/tasks/交付-OP2.md @ 0123456',
  '- 收录日期：2026-10-28',
  '- 触发信号：文档生成与刷新',
  '- 一句话结论：派生文档只维护一个权威输入',
  '- 证据：跨项目复现记录',
  '- 适用范围：文档生成',
  '- 失效条件：文档不再由脚本生成',
  '- 复核日期：2026-10-28',
  '- 内容哈希：bbbbbbbbbbbb',
  '',
].join('\n');

function operatorHomeWithLedger(
  text: string = OPERATOR_LEDGER_TEXT,
): { home: string; ledger: string; env: NodeJS.ProcessEnv } {
  const home = join(tempDir('flow-suggest-operator-'), 'home');
  const ledger = join(home, 'experience', 'ledger.md');
  mkdirSync(dirname(ledger), { recursive: true });
  writeFileSync(ledger, text, 'utf8');
  return { home, ledger, env: { FLOW_HOME: home } };
}

test('S-OP1 default merge of operator + project: source=operator|project, operator wins ties', () => {
  const { ledger, env } = operatorHomeWithLedger();
  const { dir } = projectWithLedger();

  const result = suggest(['--path=src/core/score.ts', `--dir=${dir}`, '--json'], ROOT, env);
  assert.equal(result.status, 0, result.stderr);

  const data = jsonLines(result) as SuggestJson & {
    operator?: { state: string; path: string; entries: number };
  };
  assert.deepEqual(data.operator, { state: 'ok', path: ledger, entries: 2 });
  assert.deepEqual(
    data.entries.map((entry) => [entry.id, entry.source, entry.score]),
    [
      ['OP-001', 'operator', 4],
      ['L-002', 'project', 4],
    ],
  );
  assert.match(data.entries[0]?.hit ?? '', /^operator; path src, core, score, ts$/);
  assert.match(data.entries[1]?.hit ?? '', /^project; path src, core, score, ts$/);
});

test('S-OP2 --limit applies after merge: operator fills the first N, project entries are not double counted', () => {
  const { env } = operatorHomeWithLedger();
  const { dir } = projectWithLedger();

  const limited = suggest(
    ['--tag=文档 单一来源', '--limit=1', `--dir=${dir}`, '--json'],
    ROOT,
    env,
  );
  assert.equal(limited.status, 0, limited.stderr);
  const data = jsonLines(limited) as SuggestJson;
  assert.equal(data.entries.length, 1);
  assert.deepEqual([data.entries[0]?.id, data.entries[0]?.source], ['OP-002', 'operator']);

  const two = suggest(['--path=src/core/score.ts', '--limit=2', `--dir=${dir}`, '--json'], ROOT, env);
  const twoData = jsonLines(two) as SuggestJson;
  assert.deepEqual(
    twoData.entries.map((entry) => entry.id),
    ['OP-001', 'L-002'],
  );
});

test('S-OP3 corrupted/unreadable operator library exits 2 like the project ledger; missing is not an error; invalid FLOW_HOME exits 2', () => {
  const corrupt = operatorHomeWithLedger('这不是台账，只是一段损坏文本。\n');
  const broken = suggest(['--role=builder', `--dir=${projectWithLedger().dir}`], ROOT, corrupt.env);
  assert.equal(broken.status, 2, broken.stderr);
  assert.match(broken.stderr, /Operator lesson library is corrupted/);
  assert.equal(broken.stdout, '');
  assertNoStack(broken);

  const brokenJson = suggest(
    ['--role=builder', `--dir=${projectWithLedger().dir}`, '--json'],
    ROOT,
    corrupt.env,
  );
  assert.equal(brokenJson.status, 2);
  assert.equal(brokenJson.stderr, '');
  const envelope = JSON.parse(brokenJson.stdout) as {
    schemaVersion: number;
    ok: boolean;
    error: { code: string; message: string };
  };
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error.code, 'input');
  assert.match(envelope.error.message, /Operator lesson library is corrupted/);

  // A read error (ledger path is a directory) also exits 2 as a read error.
  const unreadableHome = join(tempDir(), 'home');
  mkdirSync(join(unreadableHome, 'experience', 'ledger.md'), { recursive: true });
  const unreadable = suggest(
    ['--role=builder', `--dir=${projectWithLedger().dir}`],
    ROOT,
    { FLOW_HOME: unreadableHome },
  );
  assert.equal(unreadable.status, 2, unreadable.stderr);
  assert.match(unreadable.stderr, /Operator lesson library cannot be read/);
  assertNoStack(unreadable);

  const missing = suggest(['--role=builder'], ROOT, { FLOW_HOME: join(tempDir(), 'empty-home') });
  assert.equal(missing.status, 0);
  const missingJson = jsonLines(suggest(['--role=builder', '--json'], ROOT, { FLOW_HOME: join(tempDir(), 'empty-home') })) as SuggestJson;
  assert.equal(missingJson.operator?.state, 'missing');
  assert.equal(missingJson.operator?.entries, 0);

  for (const value of ['', 'relative/path']) {
    const invalid = suggest(['--role=builder'], ROOT, { FLOW_HOME: value });
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /FLOW_HOME/);
    assertNoStack(invalid);
  }
});

test('Help text: includes lesson suggest usage', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow lesson suggest \[--role=/);
  assert.match(result.stdout, /At least one of --role\/--path\/--tag/);
  assert.match(result.stdout, /--include-kit/);
});

/** Starter-kit fixture: README entry table (ID/topic/timing/maturity/scope). */
const KIT_README = [
  '# 启动包通用经验',
  '',
  '## 条目',
  '',
  '| ID | 主题 | 使用时机 | 成熟度 / 作用域 |',
  '|---|---|---|---|',
  '| LESSON-GEN-001 | 测试先证明命中目标，再验证正反路径 | 路由、配置、协议、权限和边界测试 | E1 / GLOBAL |',
  '| LESSON-GEN-006 | 派生文档与生成物要从单一来源确定性刷新 | Schema、覆盖率、权限/API 清单等变化 | E1 / GLOBAL |',
  '| LESSON-GEN-013 | 守卫/门禁自身要能证明会红，并防缓存假绿 | 新增 CI 步骤、静态守卫、类型检查 | E1 / GLOBAL |',
  '',
].join('\n');

const KIT_PROJECT_LEDGER = [
  '# 项目经验台账',
  '',
  '## L-001 · 派生文档只维护一个权威输入',
  '- 状态：CANDIDATE',
  '- 来源：docs/engineering/tasks/交付-A.md @ f807d5d',
  '- 收录日期：2026-10-20',
  '- 触发信号：文档生成与刷新',
  '- 一句话结论：派生文档只维护一个权威输入，不双写两套结论',
  '- 证据：docs/DESIGN.md',
  '- 适用范围：文档生成',
  '- 失效条件：文档不再由脚本生成',
  '- 复核日期：2026-10-20',
  '- 内容哈希：aaaaaaaaaaaa',
  '',
].join('\n');

function writeLedger(dir: string, text: string): void {
  const path = join(dir, DEFAULT_LEDGER);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, 'utf8');
}

function writeFlowConfig(dir: string, kitPath: string): void {
  writeFileSync(
    join(dir, '.flow.json'),
    JSON.stringify({ project: 'suggest-test', kit: { path: kitPath, version: 'v4.5' } }),
    'utf8',
  );
}

/** Temporary project + temporary starter kit: one project ledger entry, three general lessons. */
function kitProject(): { dir: string; kitRoot: string; readme: string } {
  const dir = tempDir('flow-suggest-two-');
  writeLedger(dir, KIT_PROJECT_LEDGER);

  const kitRoot = tempDir('flow-suggest-kit-');
  const kitDir = join(kitRoot, '06-通用经验');
  mkdirSync(kitDir, { recursive: true });
  const readme = join(kitDir, 'README.md');
  writeFileSync(readme, KIT_README, 'utf8');
  writeFlowConfig(dir, kitRoot);
  return { dir, kitRoot, readme };
}

interface SuggestEntryJson {
  id: string;
  conclusion: string;
  scope: string;
  hit: string;
  score: number;
  source?: string;
}

interface SuggestJson {
  schemaVersion: number;
  entries: SuggestEntryJson[];
  limit: number;
  operator?: { state: string; path: string; entries: number };
  includeKit?: boolean;
  kit?: { state: string; entries: number; path?: string; readme?: string; reason?: string };
  warnings?: string[];
}

test('E1 --include-kit: merges the libraries, distinguishes source, limit applies after merge', () => {
  const { dir, kitRoot, readme } = kitProject();

  const tagged = suggest(['--tag=文档', '--include-kit', `--dir=${dir}`, '--json']);
  assert.equal(tagged.status, 0);
  assert.equal(tagged.stderr, '', 'a usable kit must produce no warning');
  const data = jsonLines(tagged) as SuggestJson;
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.limit, 3);
  assert.equal(data.includeKit, true);
  assert.deepEqual(data.entries.map((entry) => [entry.id, entry.source]), [
    ['L-001', 'project'],
    ['LESSON-GEN-006', 'kit'],
  ]);
  assert.equal(data.kit?.state, 'ok');
  assert.equal(data.kit?.entries, 3);
  assert.equal(data.kit?.path, join(kitRoot, '06-通用经验'));
  assert.equal(data.kit?.readme, readme);
  assert.match(
    data.entries[1]?.hit ?? '',
    /^kit\/06-通用经验; tag 文档$/,
    'a kit hit reason must name the source and the query words',
  );

  // Score wins: the kit entry hits two words and the project entry only one, so limit=1 keeps the kit entry.
  const limited = suggest([
    '--tag=文档 单一来源',
    '--include-kit',
    '--limit=1',
    `--dir=${dir}`,
    '--json',
  ]);
  assert.equal(limited.status, 0);
  const limitedData = jsonLines(limited) as SuggestJson;
  assert.equal(limitedData.entries.length, 1);
  assert.deepEqual(
    [limitedData.entries[0]?.id, limitedData.entries[0]?.source, limitedData.entries[0]?.score],
    ['LESSON-GEN-006', 'kit', 2],
  );

  // Project entries come first on a tie, keeping the result deterministic.
  const tie = jsonLines(suggest(['--tag=文档', '--include-kit', `--dir=${dir}`, '--json'])) as SuggestJson;
  assert.deepEqual(tie.entries.map((entry) => entry.id), ['L-001', 'LESSON-GEN-006']);
});

test('E1 --include-kit human output: hit reasons name the source; default merges operator + project', () => {
  const { dir } = kitProject();

  const kitOnly = suggest(['--tag=文档 单一来源', '--include-kit', '--limit=1', `--dir=${dir}`]);
  assert.equal(kitOnly.status, 0);
  assert.equal(kitOnly.stderr, '');
  assert.deepEqual(kitOnly.stdout.trimEnd().split('\n'), [
    'LESSON-GEN-006  score 2  派生文档与生成物要从单一来源确定性刷新',
    '  hits: kit/06-通用经验; tag 文档, 单一来源',
  ]);

  // Without --include-kit: merge the operator + project sources; project entries carry source=project.
  const legacy = suggest(['--tag=文档', `--dir=${dir}`, '--json']);
  assert.equal(legacy.status, 0);
  const legacyData = jsonLines(legacy) as SuggestJson;
  assert.deepEqual(Object.keys(legacyData).sort(), [
    'entries',
    'limit',
    'operator',
    'schemaVersion',
  ]);
  assert.equal(legacyData.operator?.state, 'missing');
  assert.deepEqual(Object.keys(legacyData.entries[0] ?? {}).sort(), [
    'conclusion',
    'hit',
    'id',
    'scope',
    'score',
    'source',
  ]);
  assert.equal(legacyData.entries[0]?.source, 'project');
});

test('E1 kit unconfigured/missing directory/README: warning visible, project results still returned with exit 0', () => {
  const noConfig = projectWithLedger();
  const noConfigResult = suggest(['--tag=静默', '--include-kit', `--dir=${noConfig.dir}`]);
  assert.equal(noConfigResult.status, 0);
  assert.match(noConfigResult.stdout, /L-002/);
  assert.match(noConfigResult.stderr, /Warning:.*\.flow\.json/);
  const noConfigJson = suggest(['--tag=静默', '--include-kit', `--dir=${noConfig.dir}`, '--json']);
  const noConfigData = jsonLines(noConfigJson) as SuggestJson;
  assert.equal(noConfigData.kit?.state, 'unavailable');
  assert.match(noConfigData.kit?.reason ?? '', /\.flow\.json/);
  assert.match((noConfigData.warnings ?? []).join('\n'), /starter-kit general lessons/);

  const noDir = projectWithLedger();
  writeFlowConfig(noDir.dir, join(noDir.dir, 'no-such-kit'));
  const noDirResult = suggest(['--tag=静默', '--include-kit', `--dir=${noDir.dir}`]);
  assert.equal(noDirResult.status, 0);
  assert.match(noDirResult.stdout, /L-002/);
  assert.match(noDirResult.stderr, /Starter-kit general-lesson directory does not exist/);

  const noReadme = projectWithLedger();
  const kitRoot = tempDir('flow-suggest-kit-');
  mkdirSync(join(kitRoot, '06-通用经验'), { recursive: true });
  writeFlowConfig(noReadme.dir, kitRoot);
  const noReadmeResult = suggest(['--tag=静默', '--include-kit', `--dir=${noReadme.dir}`]);
  assert.equal(noReadmeResult.status, 0);
  assert.match(noReadmeResult.stdout, /L-002/);
  assert.match(noReadmeResult.stderr, /README does not exist/);

  const emptyTable = projectWithLedger();
  const emptyKit = tempDir('flow-suggest-kit-');
  const emptyDir = join(emptyKit, '06-通用经验');
  mkdirSync(emptyDir, { recursive: true });
  writeFileSync(join(emptyDir, 'README.md'), '# 启动包通用经验\n\n## 条目\n', 'utf8');
  writeFlowConfig(emptyTable.dir, emptyKit);
  const emptyResult = suggest(['--tag=静默', '--include-kit', `--dir=${emptyTable.dir}`]);
  assert.equal(emptyResult.status, 0);
  assert.match(emptyResult.stdout, /L-002/);
  assert.match(emptyResult.stderr, /no entries parsed/);
  const emptyJson = jsonLines(
    suggest(['--tag=静默', '--include-kit', `--dir=${emptyTable.dir}`, '--json']),
  ) as SuggestJson;
  assert.equal(emptyJson.kit?.state, 'ok');
  assert.equal(emptyJson.kit?.entries, 0);
});

test('E1 kit hits with a missing project ledger: general-lesson results are still returned, not a silent no-hit', () => {
  const kitRoot = tempDir('flow-suggest-kit-');
  const kitDir = join(kitRoot, '06-通用经验');
  mkdirSync(kitDir, { recursive: true });
  writeFileSync(join(kitDir, 'README.md'), KIT_README, 'utf8');
  const dir = tempDir('flow-suggest-empty-ledger-');
  writeFlowConfig(dir, kitRoot);

  const result = suggest(['--tag=单一来源', '--include-kit', `--dir=${dir}`]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /LESSON-GEN-006/);
  assert.doesNotMatch(result.stdout, /Ledger is empty/);
  assert.match(result.stderr, /project ledger does not exist/);
  assert.doesNotMatch(result.stderr, /^No matches\.$/m);
});
