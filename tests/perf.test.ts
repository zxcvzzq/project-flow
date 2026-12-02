import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');

function run(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd: ROOT });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function makeLargeIndex(dir: string, count: number): void {
  const evidenceDir = join(dir, 'docs', 'engineering', 'evidence');
  mkdirSync(evidenceDir, { recursive: true });
  const entries = Array.from({ length: count }, (_, index) => ({
    name: `evidence-${String(index).padStart(4, '0')}-2026-10-25.txt`,
    sha256: 'a'.repeat(64),
    size: 1,
    source: 'fixture',
    date: '2026-10-25',
  }));
  writeFileSync(join(evidenceDir, 'index.json'), `${JSON.stringify(entries, null, 2)}\n`, 'utf8');
}

test('P1 perf: 2000 evidence entries truncate to 100 by default, --all shows all, --limit is honored', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-perf-'));
  try {
    makeLargeIndex(dir, 2000);

    const def = run(['evidence', 'list', `--dir=${dir}`, '--json']);
    assert.equal(def.status, 0, def.stderr);
    const defData = JSON.parse(def.stdout) as {
      entries: unknown[];
      total: number;
      truncated: boolean;
    };
    assert.equal(defData.entries.length, 100);
    assert.equal(defData.total, 2000);
    assert.equal(defData.truncated, true);

    const limited = run(['evidence', 'list', `--dir=${dir}`, '--limit=5', '--json']);
    const limitedData = JSON.parse(limited.stdout) as { entries: unknown[]; total: number; truncated: boolean };
    assert.equal(limitedData.entries.length, 5);
    assert.equal(limitedData.total, 2000);
    assert.equal(limitedData.truncated, true);

    const all = run(['evidence', 'list', `--dir=${dir}`, '--all', '--json']);
    const allData = JSON.parse(all.stdout) as { entries: unknown[]; total: number; truncated: boolean };
    assert.equal(allData.entries.length, 2000);
    assert.equal(allData.total, 2000);
    assert.equal(allData.truncated, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('P1 perf: listing a large index finishes within 2s (rough local check, not a benchmark)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-perf-time-'));
  try {
    makeLargeIndex(dir, 5000);
    const started = Date.now();
    const result = run(['evidence', 'list', `--dir=${dir}`, '--json']);
    const elapsed = Date.now() - started;
    assert.equal(result.status, 0, result.stderr);
    assert.ok(elapsed < 2_000, `list took ${elapsed}ms, over the rough 2s ceiling`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
