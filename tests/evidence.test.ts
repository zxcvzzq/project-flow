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
  assert.deepEqual(stackLines(result.stderr), [], 'stderr must not contain a stack trace');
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

test('J8 add: copies the source, computes sha256/size and appends to the index (--json returns the entry)', () => {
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
  assert.equal(result.stdout.trim().split('\n').length, 1, '--json stdout must be a single line');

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
  assert.equal(existsSync(source), true, 'add copies, never moves, the source file');

  const secondSource = makeSource(dir, 'second.md', '# 第二份\n');
  const human = evidence([
    'add',
    `--from=${secondSource}`,
    '--topic=第二份',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /Registered 第二份-2026-10-25\.md/);
  assert.equal(readIndex(dir).length, 2);
});

test('Topic normalization: whitespace and slashes become -; date defaults to the local today', () => {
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
  assert.ok([before, after].includes(date), `date ${date} should be the local today`);
});

test('J9 same name: default exits 1 with the index unchanged; --force overwrites and updates the index without duplicates', () => {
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
  assert.match(blocked.stderr, /already exists/);
  assert.equal(readFileSync(target, 'utf8'), '第一版\n', 'a same-name failure must not overwrite the file');
  assert.equal(readFileSync(indexPath(dir), 'utf8'), indexBefore, 'a same-name failure must not change the index');

  const forced = evidence([...args, '--force']);
  assert.equal(forced.status, 0);
  assert.equal(readFileSync(target, 'utf8'), '第二版更长的内容\n');
  const index = readIndex(dir);
  assert.equal(index.length, 1, 'a --force overwrite must not duplicate the index entry');
  assert.equal(index[0]?.sha256, sha256Of('第二版更长的内容\n'));
  assert.equal(index[0]?.size, Buffer.byteLength('第二版更长的内容\n', 'utf8'));
});

test('J10 invalid date/empty topic/missing source/no extension → exit 2 without writing', () => {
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
    assert.equal(result.status, 2, `date ${date} should exit 2`);
    assert.match(result.stderr, /Date/);
    assertNoStack(result);
  }
  assert.equal(existsSync(evidenceDir(dir)), false, 'a failure must not create the evidence directory');

  const blankTopic = evidence([
    'add',
    `--from=${source}`,
    '--topic=   ',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(blankTopic.status, 2);
  assert.match(blankTopic.stderr, /Topic/);
  assertNoStack(blankTopic);

  const missingSource = evidence([
    'add',
    `--from=${join(dir, '不存在.txt')}`,
    '--topic=缺源',
    '--date=2026-10-25',
    `--dir=${dir}`,
  ]);
  assert.equal(missingSource.status, 2);
  assert.match(missingSource.stderr, /Source file|not found/);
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
  assert.match(noExtension.stderr, /extension/);
  assertNoStack(noExtension);
  assert.equal(existsSync(evidenceDir(noExtDir)), false);
});

test('J10 corrupt index: add exits 2 without copying; list exits 2', () => {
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
  assert.match(add.stderr, /index/i);
  assertNoStack(add);
  assert.equal(existsSync(join(evidenceDir(dir), '坏索引-2026-10-25.txt')), false);

  const list = evidence(['list', `--dir=${dir}`]);
  assert.equal(list.status, 2);
  assert.match(list.stderr, /index/i);
  assertNoStack(list);

  writeFileSync(indexPath(dir), JSON.stringify({ not: 'array' }), 'utf8');
  assert.equal(evidence(['list', `--dir=${dir}`, '--json']).status, 2);
  writeFileSync(indexPath(dir), JSON.stringify([{ name: 1 }]), 'utf8');
  assert.equal(evidence(['list', `--dir=${dir}`]).status, 2);
});

test('list: no index prints the empty message / []; with an index, entries sort by name ascending and the format is correct', () => {
  const emptyDir = tempDir();
  const emptyHuman = evidence(['list', `--dir=${emptyDir}`]);
  assert.equal(emptyHuman.status, 0);
  assert.equal(emptyHuman.stderr, '');
  assert.equal(emptyHuman.stdout.trim(), 'No evidence entries.');
  const emptyJson = evidence(['list', `--dir=${emptyDir}`, '--json']);
  assert.equal(emptyJson.status, 0);
  assert.deepEqual(JSON.parse(emptyJson.stdout), { schemaVersion: 1, entries: [], total: 0, truncated: false });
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

test('--command optional: recorded when provided, omitted otherwise', () => {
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

test('Usage errors: missing args / empty values / unknown flags / unknown subcommands → exit 2 without a stack', () => {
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
    assert.equal(result.status, 2, `args ${JSON.stringify(args)} should exit 2`);
    assert.notEqual(result.stderr, '');
    assertNoStack(result);
  }
});

test('P1 atomic write: no .tmp-* remains in the evidence directory after a successful add', () => {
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

test('P3 index write failure (new target): removes the file copied by this run, index unchanged, no temp leftovers', (t) => {
  if (process.platform !== 'darwin') {
    t.skip('simulating an index rename failure with chflags is macOS-only');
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
    t.skip('this environment does not allow setting the user-immutable flag');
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
    assert.match(result.stderr, /Failed to write the evidence index/);
    assert.match(result.stderr, /removed/);
    assertNoStack(result);
    assert.equal(
      existsSync(join(evidenceDir(dir), '第二份-2026-10-25.txt')),
      false,
      'the new target file must be removed when the index write fails',
    );
    assert.equal(readFileSync(indexPath(dir), 'utf8'), indexBefore, 'the index must not change');
    assert.deepEqual(tempFilesIn(evidenceDir(dir)), [], 'no .tmp-* may remain after a failure');
  } finally {
    spawnSync('chflags', ['nouchg', indexPath(dir)], { encoding: 'utf8' });
  }
});

test('P3 index write failure (--force overwrite): restores the old file and leaves the index unchanged', (t) => {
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
    assert.match(result.stderr, /Failed to write the evidence index/);
    assert.match(result.stderr, /restore/);
    assert.equal(readFileSync(target, 'utf8'), '第一版\n', 'a failed --force overwrite must restore the old file');
    assert.equal(readFileSync(indexPath(dir), 'utf8'), indexBefore, '索引不得被改动');
    assert.deepEqual(tempFilesIn(evidenceDir(dir)), []);
  } finally {
    spawnSync('chflags', ['nouchg', indexPath(dir)], { encoding: 'utf8' });
  }
});

test('Help text includes the evidence add/list usage', () => {
  const result = run(['help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /flow evidence add --from=<file> --topic=<topic>/);
  assert.match(result.stdout, /flow evidence list \[--dir=<project-dir>\] \[--json\]/);
  assert.match(result.stdout, /evidence/);
});
