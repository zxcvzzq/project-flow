import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256Text } from '../src/core/gate.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');
const TEST_HOME = join(mkdtempSync(join(tmpdir(), 'flow-d7-home-')), 'home');

function tempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function makeKit(version: string): string {
  const dir = tempDir('flow-d7-kit-');
  const bare = version.replace(/^v/, '');
  writeFileSync(
    join(dir, '版本说明.md'),
    `# Kit version notes\n\n## V${bare} test kit\n\nBody.\n`,
    'utf8',
  );
  return dir;
}

function makeGitProject(): string {
  const root = tempDir('flow-d7-');
  const kit = makeKit('v4.5');
  for (const rel of [
    'docs/engineering/tasks',
    'docs/engineering/evidence',
    'docs/engineering/ledger',
    'docs/engineering/review',
  ]) {
    mkdirSync(join(root, rel), { recursive: true });
  }
  writeFileSync(
    join(root, '.flow.json'),
    `${JSON.stringify(
      {
        project: 'demo',
        kit: { path: kit, version: 'v4.5' },
        generator: 'project-flow 0.0.1',
        createdAt: '2026-10-24T00:00:00.000Z',
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  const git = (args: string[]) =>
    execFileSync('git', ['-c', 'user.email=test@example.com', '-c', 'user.name=test', ...args], {
      cwd: root,
      encoding: 'utf8',
    });
  git(['init', '-q']);
  git(['add', '.']);
  git(['commit', '-q', '-m', 'init']);
  return root;
}

function runDoctor(root: string): {
  status: number | null;
  data: { checks: Array<{ id: string; status: string; message: string }> };
} {
  const result = execFileSync(
    process.execPath,
    [CLI, 'doctor', '--json', `--dir=${root}`],
    { cwd: root, encoding: 'utf8', env: { ...process.env, FLOW_HOME: TEST_HOME } },
  );
  return { status: 0, data: JSON.parse(result) as { checks: Array<{ id: string; status: string; message: string }> } };
}

test('P1 doctor D7: gate report matches the current HEAD/worktree -> ok', () => {
  const root = makeGitProject();
  try {
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    writeFileSync(
      join(root, 'docs/engineering/evidence/gate-latest.json'),
      JSON.stringify({
        head,
        worktreeHash: sha256Text(''),
        worktreeDirty: false,
        configHash: sha256Text('{}'),
        ranAt: '2026-10-26T00:00:00.000Z',
        ok: true,
        steps: [],
      }),
      'utf8',
    );
    const { data } = runDoctor(root);
    const d7 = data.checks.find((check) => check.id === 'D7');
    assert.equal(d7?.status, 'ok');
    assert.match(d7?.message ?? '', /matches/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('P1 doctor D7: changed worktree warns stale without failing', () => {
  const root = makeGitProject();
  try {
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
    writeFileSync(
      join(root, 'docs/engineering/evidence/gate-latest.json'),
      JSON.stringify({
        head,
        worktreeHash: sha256Text(''),
        worktreeDirty: false,
        configHash: sha256Text('{}'),
        ranAt: '2026-10-26T00:00:00.000Z',
        ok: true,
        steps: [],
      }),
      'utf8',
    );
    writeFileSync(join(root, 'dirty.txt'), 'changed\n', 'utf8');
    const { data } = runDoctor(root);
    const d7 = data.checks.find((check) => check.id === 'D7');
    assert.equal(d7?.status, 'warn');
    assert.match(d7?.message ?? '', /stale/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
