import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'flow-verify-'));
}

function evidenceDir(dir: string): string {
  return join(dir, 'docs', 'engineering', 'evidence');
}

function indexEntries(dir: string): Array<Record<string, unknown>> {
  return JSON.parse(readFileSync(join(evidenceDir(dir), 'index.json'), 'utf8')) as Array<
    Record<string, unknown>
  >;
}

function add(
  dir: string,
  source: string,
  topic: string,
  extra: string[] = [],
): RunResult {
  return run([
    'evidence',
    'add',
    `--from=${source}`,
    `--topic=${topic}`,
    '--date=2026-10-25',
    `--dir=${dir}`,
    '--json',
    ...extra,
  ]);
}

function writeSource(dir: string, name: string, content: string): string {
  const path = join(dir, name);
  writeFileSync(path, content, 'utf8');
  return path;
}

test('P0 evidence verify：一致的证据 exit 0，issues 为空', () => {
  const dir = tempDir();
  try {
    const source = writeSource(dir, 'a.txt', '第一份\n');
    const added = add(dir, source, '一致');
    assert.equal(added.status, 0, added.stderr);
    const verify = run(['evidence', 'verify', `--dir=${dir}`, '--json']);
    assert.equal(verify.status, 0, verify.stderr);
    const parsed = JSON.parse(verify.stdout) as {
      schemaVersion: number;
      entries: number;
      issues: unknown[];
      fixed: boolean;
    };
    assert.equal(parsed.schemaVersion, 1);
    assert.equal(parsed.entries, 1);
    assert.deepEqual(parsed.issues, []);
    assert.equal(parsed.fixed, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 evidence verify：文件缺失报错，--fix 丢弃缺失条目且不删文件', () => {
  const dir = tempDir();
  try {
    const source = writeSource(dir, 'a.txt', '第一份\n');
    assert.equal(add(dir, source, '缺失').status, 0);
    const target = join(evidenceDir(dir), '缺失-2026-10-25.txt');
    rmSync(target);
    const verify = run(['evidence', 'verify', `--dir=${dir}`, '--json']);
    assert.equal(verify.status, 1);
    const parsed = JSON.parse(verify.stdout) as { issues: Array<{ kind: string; name: string }> };
    assert.equal(parsed.issues[0]?.kind, 'missing');

    const fixed = run(['evidence', 'verify', `--dir=${dir}`, '--fix', '--json']);
    assert.equal(fixed.status, 0, fixed.stderr);
    const fixedJson = JSON.parse(fixed.stdout) as { entries: number; fixed: boolean; fixedCount: number };
    assert.equal(fixedJson.fixed, true);
    assert.equal(fixedJson.entries, 0);
    assert.equal(fixedJson.fixedCount, 1);
    assert.deepEqual(indexEntries(dir), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 evidence verify：孤儿文件报错，--fix 补登为 (recovered)，再验通过', () => {
  const dir = tempDir();
  try {
    const source = writeSource(dir, 'a.txt', '第一份\n');
    assert.equal(add(dir, source, '主证据').status, 0);
    writeFileSync(join(evidenceDir(dir), '孤儿-2026-10-25.txt'), '孤儿内容\n', 'utf8');

    const verify = run(['evidence', 'verify', `--dir=${dir}`, '--json']);
    assert.equal(verify.status, 1);
    const parsed = JSON.parse(verify.stdout) as { issues: Array<{ kind: string; name: string }> };
    assert.equal(parsed.issues[0]?.kind, 'orphan');

    const fixed = run(['evidence', 'verify', `--dir=${dir}`, '--fix', '--json']);
    assert.equal(fixed.status, 0, fixed.stderr);
    const entries = indexEntries(dir);
    assert.equal(entries.length, 2);
    const recovered = entries.find((entry) => entry.name === '孤儿-2026-10-25.txt');
    assert.equal(recovered?.source, '(recovered)');
    assert.equal(run(['evidence', 'verify', `--dir=${dir}`, '--json']).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 evidence verify：同长度改内容报 sha256 不一致，--fix 不洗白', () => {
  const dir = tempDir();
  try {
    const source = writeSource(dir, 'a.txt', '第一份\n');
    assert.equal(add(dir, source, '篡改').status, 0);
    const target = join(evidenceDir(dir), '篡改-2026-10-25.txt');
    writeFileSync(target, '第二份\n', 'utf8');

    const verify = run(['evidence', 'verify', `--dir=${dir}`, '--json']);
    assert.equal(verify.status, 1);
    const parsed = JSON.parse(verify.stdout) as { issues: Array<{ kind: string }> };
    assert.equal(parsed.issues[0]?.kind, 'sha256');

    const fixed = run(['evidence', 'verify', `--dir=${dir}`, '--fix', '--json']);
    assert.equal(fixed.status, 1, '哈希不一致不应被 --fix 洗白');
    const fixedJson = JSON.parse(fixed.stdout) as { issues: Array<{ kind: string }> };
    assert.equal(fixedJson.issues[0]?.kind, 'sha256');
    assert.equal(indexEntries(dir).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 evidence add --force：成功后不留 .bak，内容为新版', () => {
  const dir = tempDir();
  try {
    const source = writeSource(dir, 'a.txt', '第一版\n');
    assert.equal(add(dir, source, '覆盖').status, 0);
    writeFileSync(source, '第二版\n', 'utf8');
    const forced = add(dir, source, '覆盖', ['--force']);
    assert.equal(forced.status, 0, forced.stderr);
    const target = join(evidenceDir(dir), '覆盖-2026-10-25.txt');
    assert.equal(readFileSync(target, 'utf8'), '第二版\n');
    assert.deepEqual(
      readdirSync(evidenceDir(dir)).filter((name) => name.includes('.bak-')),
      [],
    );
    assert.equal(run(['evidence', 'verify', `--dir=${dir}`, '--json']).status, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 evidence 锁：被陈旧锁挡住时 --no-wait exit 2，--break-lock 可继续', () => {
  const dir = tempDir();
  try {
    const source = writeSource(dir, 'a.txt', '第一份\n');
    mkdirSync(evidenceDir(dir), { recursive: true });
    const lockPath = join(evidenceDir(dir), 'index.json.lock');
    writeFileSync(
      lockPath,
      JSON.stringify({
        pid: 999_999,
        host: 'other-host',
        startedAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        command: 'old',
        token: 'old-token',
      }),
      'utf8',
    );

    const blocked = run([
      'evidence',
      'add',
      `--from=${source}`,
      '--topic=锁测',
      '--date=2026-10-25',
      `--dir=${dir}`,
      '--no-wait',
    ]);
    assert.equal(blocked.status, 2);
    assert.match(blocked.stderr, /锁|另一个 flow/);
    assert.equal(run(['evidence', 'verify', `--dir=${dir}`]).status, 0);

    const broken = run([
      'evidence',
      'add',
      `--from=${source}`,
      '--topic=锁测',
      '--date=2026-10-25',
      `--dir=${dir}`,
      '--break-lock',
    ]);
    assert.equal(broken.status, 0, broken.stderr);
    assert.equal(indexEntries(dir).length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P0 evidence 并发：两个 add 同时写不丢条目', async () => {
  const dir = tempDir();
  try {
    const sourceA = writeSource(dir, 'a.txt', 'A\n');
    const sourceB = writeSource(dir, 'b.txt', 'B\n');

    const runAsync = (args: string[]) =>
      new Promise<number | null>((resolve) => {
        const child = spawn(process.execPath, [CLI, ...args], { cwd: ROOT });
        child.on('close', (code) => resolve(code));
      });

    const base = (source: string, topic: string) => [
      'evidence',
      'add',
      `--from=${source}`,
      `--topic=${topic}`,
      '--date=2026-10-25',
      `--dir=${dir}`,
    ];
    const [left, right] = await Promise.all([
      runAsync(base(sourceA, '并发甲')),
      runAsync(base(sourceB, '并发乙')),
    ]);
    assert.equal(left, 0);
    assert.equal(right, 0);
    assert.deepEqual(
      indexEntries(dir)
        .map((entry) => String(entry.name))
        .sort(),
      ['并发乙-2026-10-25.txt', '并发甲-2026-10-25.txt'],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
