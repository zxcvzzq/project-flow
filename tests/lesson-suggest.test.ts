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

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function suggest(args: string[], cwd = ROOT): RunResult {
  return run(['lesson', 'suggest', ...args], cwd);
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
    '  命中：路径 src、core、score、ts',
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
        hit: '路径 src、core、score、ts',
        score: 4,
      },
    ],
    limit: 3,
  });
});

test('R2 角色+标签命中：原因合并为「角色 builder；标签 静默」', () => {
  const { dir } = projectWithLedger();
  const result = suggest(['--role=builder', '--tag=静默', `--dir=${dir}`]);

  assert.equal(result.status, 0);
  assert.deepEqual(result.stdout.trimEnd().split('\n'), [
    'L-002  分数 2  静默失败必须显式报错，不能吞异常',
    '  命中：角色 builder；标签 静默',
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
  assert.deepEqual(jsonLines(json), { schemaVersion: 1, entries: [], limit: 3 });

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
    '  命中：标签 失败',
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
        hit: '标签 失败',
        score: 1,
      },
    ],
    limit: 1,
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
  assert.equal(human.stdout, `台账为空（${ledgerPath} 不存在）\n`);
  assert.equal(existsSync(join(dir, 'docs')), false, 'suggest 不得创建目录');

  const json = suggest(['--role=builder', `--dir=${dir}`, '--json']);
  assert.equal(json.status, 0);
  assert.deepEqual(jsonLines(json), { schemaVersion: 1, entries: [], limit: 3 });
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

test('帮助文本：包含 lesson suggest 用法', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow lesson suggest \[--role=/);
  assert.match(result.stdout, /--role\/--path\/--tag 至少一个/);
});
