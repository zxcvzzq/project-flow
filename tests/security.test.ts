import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

function tempDir(prefix = 'flow-sec-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function addEvidence(dir: string, topic: string, content = 'evidence\n'): RunResult {
  const source = join(dir, 'source.txt');
  writeFileSync(source, content, 'utf8');
  return run([
    'evidence',
    'add',
    `--from=${source}`,
    `--topic=${topic}`,
    '--date=2026-10-25',
    `--dir=${dir}`,
    '--json',
  ]);
}

test('P1 security: path separators and .. in a topic cannot escape the evidence directory', () => {
  const dir = tempDir();
  try {
    const result = addEvidence(dir, '../../etc/passwd');
    assert.equal(result.status, 0, result.stderr);
    const parsed = JSON.parse(result.stdout) as { entry: { name: string } };
    assert.equal(parsed.entry.name.includes('/'), false);
    const evidenceDir = join(dir, 'docs', 'engineering', 'evidence');
    const target = join(evidenceDir, parsed.entry.name);
    assert.equal(existsSync(target), true);
    assert.equal(target.startsWith(evidenceDir + '/'), true);
    assert.deepEqual(
      readdirSync(evidenceDir).filter((name) => name.includes('passwd')).length,
      1,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P1 security: quotes/newlines in a topic still emit one-line JSON, files stay in the evidence directory', () => {
  const dir = tempDir();
  try {
    const result = addEvidence(dir, 'a"b\nc');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim().split('\n').length, 1);
    const parsed = JSON.parse(result.stdout) as { entry: { name: string } };
    assert.equal(parsed.entry.name.includes('/'), false);
    assert.equal(existsSync(join(dir, 'docs', 'engineering', 'evidence', parsed.entry.name)), true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P1 security: gate config type errors/empty steps use the input error envelope and run no commands', () => {
  const dir = tempDir();
  try {
    writeFileSync(join(dir, 'gate.json'), JSON.stringify({ steps: [{ id: 'x', name: 'x', command: 123 }] }), 'utf8');
    const bad = run(['gate', `--dir=${dir}`, '--json']);
    assert.equal(bad.status, 2);
    assert.equal(bad.stderr, '');
    const badData = JSON.parse(bad.stdout) as { ok: boolean; error: { code: string } };
    assert.equal(badData.ok, false);
    assert.equal(badData.error.code, 'config');

    writeFileSync(join(dir, 'gate.json'), JSON.stringify({ steps: [] }), 'utf8');
    const empty = run(['gate', `--dir=${dir}`, '--json']);
    assert.equal(empty.status, 2);
    assert.match(empty.stdout, /steps/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P1 security: --dir pointing at a file exits 2 and writes no evidence', () => {
  const dir = tempDir();
  try {
    const file = join(dir, 'not-a-dir.txt');
    writeFileSync(file, 'x', 'utf8');
    const result = run(['evidence', 'list', `--dir=${file}`, '--json']);
    assert.equal(result.status, 2);
    assert.equal(result.stderr, '');
    const parsed = JSON.parse(result.stdout) as { ok: boolean; error: { code: string } };
    assert.equal(parsed.ok, false);
    assert.equal(parsed.error.code, 'input');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
