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
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const EVIDENCE_RELATIVE = join('docs', 'engineering', 'evidence');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface IndexEntry {
  name: string;
  sha256: string;
  size: number;
  source: string;
  command?: string;
  date: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function evidence(args: string[], cwd = ROOT): RunResult {
  return run(['evidence', ...args], cwd);
}

function tempDir(prefix = 'flow-evidence-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function evidenceDir(dir: string): string {
  return join(dir, EVIDENCE_RELATIVE);
}

function indexPath(dir: string): string {
  return join(evidenceDir(dir), 'index.json');
}

function readIndex(dir: string): IndexEntry[] {
  return JSON.parse(readFileSync(indexPath(dir), 'utf8')) as IndexEntry[];
}

function writeIndex(dir: string, value: unknown): void {
  mkdirSync(evidenceDir(dir), { recursive: true });
  writeFileSync(indexPath(dir), JSON.stringify(value), 'utf8');
}

function sha256Of(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function localDate(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

function assertNoStack(result: RunResult): void {
  assert.deepEqual(stackLines(result.stderr), [], 'stderr 不应出现堆栈');
}

function tempFilesIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => name.includes('.tmp-'));
}

function makeSource(dir: string, name = 'source.txt', content = '证据内容\n'): string {
  const path = join(dir, name);
  writeFileSync(path, content, 'utf8');
  return path;
}

test('J8 add：复制源文件、算 sha256/size、追加索引（--json 输出条目）', () => {
  const dir = tempDir();
  const content = '构建日志内容\n第二行\n';
  const source = makeSource(dir, 'build.log', content);

  const result = evidence([
    'add',
    `--from=${source}`,
    '--topic=构建日志',
    '--date=2026-10-25',
    `--dir=${dir}`,
    '--json',
  ]);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, '');
  assert.equal(result.stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一行');

  const expected: IndexEntry = {
    name: '构建日志-2026-10-25.log',
    sha256: sha256Of(content),
    size: Buffer.byteLength(content, 'utf8'),
    source,
    date: '2026-10-25',
  };
  assert.deepEqual(JSON.parse(result.stdout), { schemaVersion: 1, entry: expected });
  assert.deepEqual(readIndex(dir), [expected]);
  assert.equal(
    readFileSync(join(evidenceDir(dir), '构建日志-2026-10-25.log'), 'utf8'),
    content,
  );
  assert.equal(existsSync(source), true, 'add 只复制，不移动源文件');

  const secondSource = makeSource(dir, 'second.md', '# 第二份\n');
  const human = evidence([
    'add',
    `--from=${secondSource}`,
    '--topic=第二份',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /已登记 第二份-2026-10-25\.md/);
  assert.equal(readIndex(dir).length, 2);
});

test('主题规范化：空白与斜杠替换为 -；日期缺省取本机当天', () => {
  const dir = tempDir();
  const source = makeSource(dir, 'raw.log', '原始\n');

  const normalized = evidence([
    'add',
    `--from=${source}`,
    '--topic=  构建 日志/截图\\证据  ',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(normalized.status, 0);
  assert.ok(existsSync(join(evidenceDir(dir), '构建-日志-截图-证据-2026-10-25.log')));
  assert.equal(readIndex(dir)[0]?.name, '构建-日志-截图-证据-2026-10-25.log');

  const todaySource = makeSource(dir, 'today.txt', '今天\n');
  const before = localDate();
  const today = evidence(['add', `--from=${todaySource}`, '--topic=默认日期', `--dir=${dir}`]);
  const after = localDate();
  assert.equal(today.status, 0);
  const todayEntry = readIndex(dir).find((entry) => entry.name.startsWith('默认日期-'));
  assert.ok(todayEntry !== undefined);
  const date = /^默认日期-(\d{4}-\d{2}-\d{2})\.txt$/.exec(todayEntry.name)?.[1];
  assert.ok(date !== undefined);
  assert.ok([before, after].includes(date), `日期 ${date} 应为本机当天`);
});

test('J9 同名：默认退出 1 且索引不变；--force 覆盖并更新索引不重复', () => {
  const dir = tempDir();
  const source = makeSource(dir, 'note.txt', '第一版\n');
  const args = [
    'add',
    `--from=${source}`,
    '--topic=同名',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ];

  const first = evidence(args);
  assert.equal(first.status, 0);
  const indexBefore = readFileSync(indexPath(dir), 'utf8');
  const target = join(evidenceDir(dir), '同名-2026-10-25.txt');
  assert.equal(readFileSync(target, 'utf8'), '第一版\n');

  writeFileSync(source, '第二版更长的内容\n', 'utf8');
  const blocked = evidence(args);
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /已存在/);
  assert.equal(readFileSync(target, 'utf8'), '第一版\n', '同名失败不得覆盖文件');
  assert.equal(readFileSync(indexPath(dir), 'utf8'), indexBefore, '同名失败不得改索引');

  const forced = evidence([...args, '--force']);
  assert.equal(forced.status, 0);
  assert.equal(readFileSync(target, 'utf8'), '第二版更长的内容\n');
  const index = readIndex(dir);
  assert.equal(index.length, 1, '--force 覆盖后索引不得重复');
  assert.equal(index[0]?.sha256, sha256Of('第二版更长的内容\n'));
  assert.equal(index[0]?.size, Buffer.byteLength('第二版更长的内容\n', 'utf8'));
});

test('J10 日期非法/主题为空/源缺失/无扩展名 → 退出 2，不落盘', () => {
  const dir = tempDir();
  const source = makeSource(dir);

  for (const date of ['2026-02-30', '2026-13-01', '20261025', '2026-1-1', '今天']) {
    const result = evidence([
      'add',
      `--from=${source}`,
      '--topic=非法日期',
      `--date=${date}`,
      `--dir=${dir}`,
    ]);
    assert.equal(result.status, 2, `日期 ${date} 应退出 2`);
    assert.match(result.stderr, /日期/);
    assertNoStack(result);
  }
  assert.equal(existsSync(evidenceDir(dir)), false, '失败时不应创建证据目录');

  const blankTopic = evidence([
    'add',
    `--from=${source}`,
    '--topic=   ',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(blankTopic.status, 2);
  assert.match(blankTopic.stderr, /主题/);
  assertNoStack(blankTopic);

  const missingSource = evidence([
    'add',
    `--from=${join(dir, '不存在.txt')}`,
    '--topic=缺源',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(missingSource.status, 2);
  assert.match(missingSource.stderr, /源文件|不存在/);
  assertNoStack(missingSource);

  const dirSource = evidence([
    'add',
    `--from=${dir}`,
    '--topic=目录源',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(dirSource.status, 2);
  assertNoStack(dirSource);

  const noExtDir = tempDir();
  const noExt = makeSource(noExtDir, 'Makefile', 'all:\n');
  const noExtension = evidence([
    'add',
    `--from=${noExt}`,
    '--topic=无扩展名',
    '--date=2026-10-25',
    `--dir=${noExtDir}`,
  ]);
  assert.equal(noExtension.status, 2);
  assert.match(noExtension.stderr, /扩展名/);
  assertNoStack(noExtension);
  assert.equal(existsSync(evidenceDir(noExtDir)), false);
});

test('J10 损坏 index：add 退出 2 且不复制；list 退出 2', () => {
  const dir = tempDir();
  const source = makeSource(dir);
  mkdirSync(evidenceDir(dir), { recursive: true });
  writeFileSync(indexPath(dir), '{ 坏 JSON', 'utf8');

  const add = evidence([
    'add',
    `--from=${source}`,
    '--topic=坏索引',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(add.status, 2);
  assert.match(add.stderr, /index|索引/i);
  assertNoStack(add);
  assert.equal(existsSync(join(evidenceDir(dir), '坏索引-2026-10-25.txt')), false);

  const list = evidence(['list', `--dir=${dir}`]);
  assert.equal(list.status, 2);
  assert.match(list.stderr, /index|索引/i);
  assertNoStack(list);

  writeFileSync(indexPath(dir), JSON.stringify({ not: 'array' }), 'utf8');
  assert.equal(evidence(['list', `--dir=${dir}`, '--json']).status, 2);
  writeFileSync(indexPath(dir), JSON.stringify([{ name: 1 }]), 'utf8');
  assert.equal(evidence(['list', `--dir=${dir}`]).status, 2);
});

test('list：无 index 输出“证据为空”/[]；有 index 按 name 升序且格式正确', () => {
  const emptyDir = tempDir();
  const emptyHuman = evidence(['list', `--dir=${emptyDir}`]);
  assert.equal(emptyHuman.status, 0);
  assert.equal(emptyHuman.stderr, '');
  assert.equal(emptyHuman.stdout.trim(), '证据为空');
  const emptyJson = evidence(['list', `--dir=${emptyDir}`, '--json']);
  assert.equal(emptyJson.status, 0);
  assert.deepEqual(JSON.parse(emptyJson.stdout), { schemaVersion: 1, entries: [] });
  assert.equal(emptyJson.stdout.trim().split('\n').length, 1);

  const dir = tempDir();
  const sourceA = makeSource(dir, 'a.txt', '甲\n');
  const sourceZ = makeSource(dir, 'z.txt', '乙\n');
  assert.equal(
    evidence(['add', `--from=${sourceZ}`, '--topic=zeta', '--date=2026-01-03', `--dir=${dir}`])
      .status,
    0,
  );
  assert.equal(
    evidence(['add', `--from=${sourceA}`, '--topic=alpha', '--date=2026-01-02', `--dir=${dir}`])
      .status,
    0,
  );

  const human = evidence(['list', `--dir=${dir}`]);
  assert.equal(human.status, 0);
  const lines = human.stdout.trimEnd().split('\n');
  assert.deepEqual(
    lines.map((line) => line.split('  ')[0]),
    ['alpha-2026-01-02.txt', 'zeta-2026-01-03.txt'],
  );
  const entries = readIndex(dir);
  for (let index = 0; index < lines.length; index += 1) {
    const entry = entries[index];
    assert.ok(entry !== undefined);
    assert.equal(lines[index], `${entry.name}  ${entry.sha256.slice(0, 8)}  ${entry.size}`);
  }

  const json = evidence(['list', `--dir=${dir}`, '--json']);
  assert.equal(json.status, 0);
  assert.equal(json.stdout.trim().split('\n').length, 1);
  const parsed = JSON.parse(json.stdout) as { schemaVersion: number; entries: IndexEntry[] };
  assert.equal(parsed.schemaVersion, 1);
  assert.deepEqual(
    parsed.entries.map((entry) => entry.name),
    ['alpha-2026-01-02.txt', 'zeta-2026-01-03.txt'],
  );
});

test('--command 可选：提供了就登记，未提供不写该字段', () => {
  const dir = tempDir();
  const source = makeSource(dir);
  const withCommand = evidence([
    'add',
    `--from=${source}`,
    '--topic=带命令',
    '--date=2026-10-25',
    '--command=npm test',
    `--dir=${dir}`,
    '--json',
  ]);
  assert.equal(withCommand.status, 0);
  const added = JSON.parse(withCommand.stdout) as { schemaVersion: number; entry: IndexEntry };
  assert.equal(added.schemaVersion, 1);
  const entry = added.entry;
  assert.equal(entry.command, 'npm test');
  assert.equal(readIndex(dir)[0]?.command, 'npm test');

  const source2 = makeSource(dir, 'plain.txt');
  const without = evidence([
    'add',
    `--from=${source2}`,
    '--topic=无命令',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(without.status, 0);
  const plain = readIndex(dir).find((item) => item.name === '无命令-2026-10-25.txt');
  assert.ok(plain !== undefined);
  assert.equal(Object.hasOwn(plain, 'command'), false);
});

test('用法错误：缺参/空值/未知标志/未知子命令 → 退出 2，无堆栈', () => {
  const dir = tempDir();
  const source = makeSource(dir);
  const cases: string[][] = [
    [],
    ['frobnicate'],
    ['add'],
    ['add', `--from=${source}`],
    ['add', '--topic=缺源'],
    ['add', `--from=${source}`, '--topic=缺日期', '--date='],
    ['add', `--from=`, '--topic=空源'],
    ['add', `--from=${source}`, '--topic='],
    ['add', `--from=${source}`, '--topic=空命令', '--command='],
    ['add', `--from=${source}`, '--topic=x', '--dir='],
    ['add', `--from=${source}`, '--topic=x', '--nope'],
    ['add', `--from=${source}`, '--topic=x', '多余'],
    ['list', '--force'],
    ['list', '--dir='],
    ['list', '多余'],
  ];
  for (const args of cases) {
    const result = evidence(args);
    assert.equal(result.status, 2, `参数 ${JSON.stringify(args)} 应退出 2`);
    assert.notEqual(result.stderr, '');
    assertNoStack(result);
  }
});

test('P1 原子写：add 成功后证据目录无 .tmp-* 残留', () => {
  const dir = tempDir();
  const source = makeSource(dir);
  const result = evidence([
    'add',
    `--from=${source}`,
    '--topic=原子写',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);

  assert.equal(result.status, 0);
  assert.deepEqual(tempFilesIn(evidenceDir(dir)), []);
  assert.equal(existsSync(indexPath(dir)), true);
});

test('P3 索引写失败（新建目标）：删除本次新复制的文件，索引不变、无临时残留', (t) => {
  if (process.platform !== 'darwin') {
    t.skip('用 chflags 模拟索引 rename 失败仅支持 macOS');
    return;
  }
  const dir = tempDir();
  const firstSource = makeSource(dir, 'first.txt', '第一份\n');
  const baseline = evidence([
    'add',
    `--from=${firstSource}`,
    '--topic=基线',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(baseline.status, 0);
  const indexBefore = readFileSync(indexPath(dir), 'utf8');

  const secondSource = makeSource(dir, 'second.txt', '第二份\n');
  const lock = spawnSync('chflags', ['uchg', indexPath(dir)], { encoding: 'utf8' });
  if (lock.status !== 0) {
    t.skip('当前环境不允许设置用户不可变标志');
    return;
  }
  try {
    const result = evidence([
      'add',
      `--from=${secondSource}`,
      '--topic=第二份',
      '--date=2026-10-25',
      `--dir=${dir}`,
    ]);

    assert.equal(result.status, 2);
    assert.match(result.stderr, /写证据索引失败/);
    assert.match(result.stderr, /删除/);
    assertNoStack(result);
    assert.equal(
      existsSync(join(evidenceDir(dir), '第二份-2026-10-25.txt')),
      false,
      '新建目标文件应在索引写失败时被删除',
    );
    assert.equal(readFileSync(indexPath(dir), 'utf8'), indexBefore, '索引不得被改动');
    assert.deepEqual(tempFilesIn(evidenceDir(dir)), [], '失败后不应残留 .tmp-*');
  } finally {
    spawnSync('chflags', ['nouchg', indexPath(dir)], { encoding: 'utf8' });
  }
});

test('P3 索引写失败（--force 覆盖）：保留已覆盖文件并提示重建索引', (t) => {
  if (process.platform !== 'darwin') {
    t.skip('用 chflags 模拟索引 rename 失败仅支持 macOS');
    return;
  }
  const dir = tempDir();
  const source = makeSource(dir, 'note.txt', '第一版\n');
  const args = [
    'add',
    `--from=${source}`,
    '--topic=覆盖',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ];
  assert.equal(evidence(args).status, 0);
  const indexBefore = readFileSync(indexPath(dir), 'utf8');
  const target = join(evidenceDir(dir), '覆盖-2026-10-25.txt');

  writeFileSync(source, '第二版\n', 'utf8');
  const lock = spawnSync('chflags', ['uchg', indexPath(dir)], { encoding: 'utf8' });
  if (lock.status !== 0) {
    t.skip('当前环境不允许设置用户不可变标志');
    return;
  }
  try {
    const result = evidence([...args, '--force']);

    assert.equal(result.status, 2);
    assert.match(result.stderr, /写证据索引失败/);
    assert.match(result.stderr, /无法恢复|重建索引/);
    assert.equal(readFileSync(target, 'utf8'), '第二版\n', '--force 已覆盖的文件无法回滚，应保留');
    assert.equal(readFileSync(indexPath(dir), 'utf8'), indexBefore, '索引不得被改动');
    assert.deepEqual(tempFilesIn(evidenceDir(dir)), []);
  } finally {
    spawnSync('chflags', ['nouchg', indexPath(dir)], { encoding: 'utf8' });
  }
});

test('帮助文本包含 evidence add/list 用法', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow evidence add --from=<文件> --topic=<主题>/);
  assert.match(result.stdout, /flow evidence list \[--dir=<项目目录>\] \[--json\]/);
  assert.match(result.stdout, /证据/);
});
