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
/** 每个测试文件用独立 FLOW_HOME，避免读写开发机真实 ~/.project-flow。 */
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
  assert.deepEqual(stackLines(result.stderr), [], 'stderr 不应出现堆栈');
}

function jsonLines(result: RunResult): unknown {
  assert.equal(result.stdout.trim().split('\n').length, 1, '--json stdout 只能有一行');
  return JSON.parse(result.stdout);
}

test('R1 路径命中：src/core/score.ts 命中 L-002，hit 含 src/core，score=4', () => {
  const { dir } = projectWithLedger();
  const result = suggest(['--path=src/core/score.ts', `--dir=${dir}`]);

  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.deepEqual(result.stdout.trimEnd().split('\n'), [
    'L-002  分数 4  静默失败必须显式报错，不能吞异常',
    '  命中：project；路径 src、core、score、ts',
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
        hit: 'project；路径 src、core、score、ts',
        score: 4,
        source: 'project',
      },
    ],
    limit: 3,
    operator: { state: 'missing', path: OPERATOR_LEDGER, entries: 0 },
  });
});

test('R2 角色+标签命中：原因合并为「角色 builder；标签 静默」', () => {
  const { dir } = projectWithLedger();
  const result = suggest(['--role=builder', '--tag=静默', `--dir=${dir}`]);

  assert.equal(result.status, 0);
  assert.deepEqual(result.stdout.trimEnd().split('\n'), [
    'L-002  分数 2  静默失败必须显式报错，不能吞异常',
    '  命中：project；角色 builder；标签 静默',
  ]);
});

test('R3 无命中：人类输出「无命中」；--json 输出空 entries 与 limit', () => {
  const { dir } = projectWithLedger();

  const human = suggest(['--tag=量子引力波', `--dir=${dir}`]);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.equal(human.stdout, '无命中\n');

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
  assert.equal(emptyHuman.stdout, '无命中\n');
});

test('R4 limit：默认 3、1/3 生效；坏 limit/无检索条件/未知参数退出 2', () => {
  const { dir } = projectWithLedger();

  const one = suggest(['--tag=失败', '--limit=1', `--dir=${dir}`]);
  assert.equal(one.status, 0);
  assert.deepEqual(one.stdout.trimEnd().split('\n'), [
    'L-001  分数 1  非法参数必须显式失败，不能回落默认值',
    '  命中：project；标签 失败',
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

  // 默认 limit=3 必须截断第 4 条；显式 --limit=4 才返回全部。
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
        hit: 'project；标签 失败',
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
    assert.equal(result.status, 2, `参数 ${JSON.stringify(args)} 应退出 2`);
    assert.notEqual(result.stderr, '', `参数 ${JSON.stringify(args)} 应给出错误说明`);
    assertNoStack(result);
  }
});

test('R5 台账缺失：退出 0 提示；缺失 JSON 为空 entries', () => {
  const dir = tempDir();
  const ledgerPath = join(dir, DEFAULT_LEDGER);

  const human = suggest(['--role=builder', `--dir=${dir}`]);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.equal(
    human.stdout,
    `台账为空（操作者库 ${OPERATOR_LEDGER} 不存在；项目台账 ${ledgerPath} 不存在）\n`,
  );
  assert.equal(existsSync(join(dir, 'docs')), false, 'suggest 不得创建目录');

  const json = suggest(['--role=builder', `--dir=${dir}`, '--json']);
  assert.equal(json.status, 0);
  assert.deepEqual(jsonLines(json), {
    schemaVersion: 1,
    entries: [],
    limit: 3,
    operator: { state: 'missing', path: OPERATOR_LEDGER, entries: 0 },
  });
});

test('R5 台账损坏：垃圾文本/坏编码/重复 ID/路径是目录均退出 2，无堆栈', () => {
  const cases: Array<{ name: string; prepare: (dir: string) => void }> = [
    {
      name: '垃圾文本',
      prepare: (dir) => {
        const path = join(dir, DEFAULT_LEDGER);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, '这不是台账，只是一段损坏文本。\n', 'utf8');
      },
    },
    {
      name: '坏编码',
      prepare: (dir) => {
        const path = join(dir, DEFAULT_LEDGER);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, Buffer.from([0xff, 0xfe, 0x23, 0x20, 0x00]));
      },
    },
    {
      name: '重复 ID',
      prepare: (dir) => {
        projectWithLedgerText(dir, LEDGER.replace('## L-003', '## L-002'));
      },
    },
    {
      name: '路径是目录',
      prepare: (dir) => {
        mkdirSync(join(dir, DEFAULT_LEDGER), { recursive: true });
      },
    },
  ];

  for (const item of cases) {
    const dir = tempDir();
    item.prepare(dir);
    const result = suggest(['--role=builder', `--dir=${dir}`]);
    assert.equal(result.status, 2, `${item.name} 应退出 2`);
    assert.equal(result.stdout, '', `${item.name} 的 stdout 应为空`);
    assert.match(result.stderr, /台账/, `${item.name} 的错误应点名台账`);
    assertNoStack(result);
  }
});

function projectWithLedgerText(dir: string, text: string): void {
  const path = join(dir, DEFAULT_LEDGER);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, 'utf8');
}

test('R6 只读：成功/无命中/坏台账前后，台账 sha256 不变且无锁/临时文件', () => {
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

  assert.equal(sha256(ledgerPath), before, 'suggest 不得修改台账');
  assert.deepEqual(readdirSync(dirname(ledgerPath)).sort(), listingBefore);
  assert.equal(existsSync(`${ledgerPath}.lock`), false);

  const corrupt = projectWithLedger('这不是台账，只是一段损坏文本。\n');
  const corruptBefore = sha256(corrupt.ledgerPath);
  const failed = suggest(['--role=builder', `--dir=${corrupt.dir}`]);
  assert.equal(failed.status, 2);
  assert.equal(sha256(corrupt.ledgerPath), corruptBefore, '损坏台账也不得被改写');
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

test('S-OP1 默认合并操作者 + 项目：source=operator|project，同分操作者优先', () => {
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
  assert.match(data.entries[0]?.hit ?? '', /^operator；路径 src、core、score、ts$/);
  assert.match(data.entries[1]?.hit ?? '', /^project；路径 src、core、score、ts$/);
});

test('S-OP2 --limit 在合并后生效：操作者占满前 N 条，项目条不重复计入', () => {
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

test('S-OP3 操作者库损坏/不可读与项目一致退出 2；缺失不是错误；FLOW_HOME 非法退出 2', () => {
  const corrupt = operatorHomeWithLedger('这不是台账，只是一段损坏文本。\n');
  const broken = suggest(['--role=builder', `--dir=${projectWithLedger().dir}`], ROOT, corrupt.env);
  assert.equal(broken.status, 2, broken.stderr);
  assert.match(broken.stderr, /操作者经验库损坏/);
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
  assert.match(envelope.error.message, /操作者经验库损坏/);

  // 读取错误（台账路径是目录）同样按读取错误退出 2。
  const unreadableHome = join(tempDir(), 'home');
  mkdirSync(join(unreadableHome, 'experience', 'ledger.md'), { recursive: true });
  const unreadable = suggest(
    ['--role=builder', `--dir=${projectWithLedger().dir}`],
    ROOT,
    { FLOW_HOME: unreadableHome },
  );
  assert.equal(unreadable.status, 2, unreadable.stderr);
  assert.match(unreadable.stderr, /操作者经验库不可读/);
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

test('帮助文本：包含 lesson suggest 用法', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow lesson suggest \[--role=/);
  assert.match(result.stdout, /--role\/--path\/--tag 至少一个/);
  assert.match(result.stdout, /--include-kit/);
});

/** 通用库夹具：README 条目表（ID/主题/使用时机/成熟度/作用域）。 */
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

/** 临时项目 + 临时启动包：项目台账一条，通用库三条。 */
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

test('E1 --include-kit：两库合并、source 区分、limit 合并后生效', () => {
  const { dir, kitRoot, readme } = kitProject();

  const tagged = suggest(['--tag=文档', '--include-kit', `--dir=${dir}`, '--json']);
  assert.equal(tagged.status, 0);
  assert.equal(tagged.stderr, '', 'kit 可用时不应有警告');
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
    /^kit\/06-通用经验；标签 文档$/,
    '通用经验命中原因必须标出来源与查询词',
  );

  // 分数优先：通用条命中两个词，项目条只命中一个；limit=1 时只留通用条。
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

  // 同分时项目条在前，保证确定性。
  const tie = jsonLines(suggest(['--tag=文档', '--include-kit', `--dir=${dir}`, '--json'])) as SuggestJson;
  assert.deepEqual(tie.entries.map((entry) => entry.id), ['L-001', 'LESSON-GEN-006']);
});

test('E1 --include-kit 人类输出：命中原因标出来源；默认合并操作者 + 项目', () => {
  const { dir } = kitProject();

  const kitOnly = suggest(['--tag=文档 单一来源', '--include-kit', '--limit=1', `--dir=${dir}`]);
  assert.equal(kitOnly.status, 0);
  assert.equal(kitOnly.stderr, '');
  assert.deepEqual(kitOnly.stdout.trimEnd().split('\n'), [
    'LESSON-GEN-006  分数 2  派生文档与生成物要从单一来源确定性刷新',
    '  命中：kit/06-通用经验；标签 文档、单一来源',
  ]);

  // 不带 --include-kit：合并操作者 + 项目两源；项目条目带 source=project。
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

test('E1 kit 未配置/目录/README 缺失：警告可见，项目结果仍返回且 exit 0', () => {
  const noConfig = projectWithLedger();
  const noConfigResult = suggest(['--tag=静默', '--include-kit', `--dir=${noConfig.dir}`]);
  assert.equal(noConfigResult.status, 0);
  assert.match(noConfigResult.stdout, /L-002/);
  assert.match(noConfigResult.stderr, /警告：.*\.flow\.json/);
  const noConfigJson = suggest(['--tag=静默', '--include-kit', `--dir=${noConfig.dir}`, '--json']);
  const noConfigData = jsonLines(noConfigJson) as SuggestJson;
  assert.equal(noConfigData.kit?.state, 'unavailable');
  assert.match(noConfigData.kit?.reason ?? '', /\.flow\.json/);
  assert.match((noConfigData.warnings ?? []).join('\n'), /通用经验/);

  const noDir = projectWithLedger();
  writeFlowConfig(noDir.dir, join(noDir.dir, 'no-such-kit'));
  const noDirResult = suggest(['--tag=静默', '--include-kit', `--dir=${noDir.dir}`]);
  assert.equal(noDirResult.status, 0);
  assert.match(noDirResult.stdout, /L-002/);
  assert.match(noDirResult.stderr, /通用经验目录不存在/);

  const noReadme = projectWithLedger();
  const kitRoot = tempDir('flow-suggest-kit-');
  mkdirSync(join(kitRoot, '06-通用经验'), { recursive: true });
  writeFlowConfig(noReadme.dir, kitRoot);
  const noReadmeResult = suggest(['--tag=静默', '--include-kit', `--dir=${noReadme.dir}`]);
  assert.equal(noReadmeResult.status, 0);
  assert.match(noReadmeResult.stdout, /L-002/);
  assert.match(noReadmeResult.stderr, /README 不存在/);

  const emptyTable = projectWithLedger();
  const emptyKit = tempDir('flow-suggest-kit-');
  const emptyDir = join(emptyKit, '06-通用经验');
  mkdirSync(emptyDir, { recursive: true });
  writeFileSync(join(emptyDir, 'README.md'), '# 启动包通用经验\n\n## 条目\n', 'utf8');
  writeFlowConfig(emptyTable.dir, emptyKit);
  const emptyResult = suggest(['--tag=静默', '--include-kit', `--dir=${emptyTable.dir}`]);
  assert.equal(emptyResult.status, 0);
  assert.match(emptyResult.stdout, /L-002/);
  assert.match(emptyResult.stderr, /未解析到条目/);
  const emptyJson = jsonLines(
    suggest(['--tag=静默', '--include-kit', `--dir=${emptyTable.dir}`, '--json']),
  ) as SuggestJson;
  assert.equal(emptyJson.kit?.state, 'ok');
  assert.equal(emptyJson.kit?.entries, 0);
});

test('E1 kit 有命中但项目台账缺失：仍返回通用经验结果，不静默当无命中', () => {
  const kitRoot = tempDir('flow-suggest-kit-');
  const kitDir = join(kitRoot, '06-通用经验');
  mkdirSync(kitDir, { recursive: true });
  writeFileSync(join(kitDir, 'README.md'), KIT_README, 'utf8');
  const dir = tempDir('flow-suggest-empty-ledger-');
  writeFlowConfig(dir, kitRoot);

  const result = suggest(['--tag=单一来源', '--include-kit', `--dir=${dir}`]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /LESSON-GEN-006/);
  assert.doesNotMatch(result.stdout, /台账为空/);
  assert.match(result.stderr, /项目台账不存在/);
  assert.doesNotMatch(result.stderr, /^无命中$/m);
});
