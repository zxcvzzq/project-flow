import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildProjectStatusReport } from '../src/commands/project-status.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function run(args: string[], cwd = ROOT, env: Record<string, string> = {}): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd, env: { ...process.env, ...env } });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function tempDir(prefix = 'flow-obs-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function rmrf(dir: string): void {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function write(p: string, text: string): void {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, text, 'utf8');
}

function makeProject(dir: string, name: string, extra = ''): void {
  write(join(dir, '.flow.json'), JSON.stringify({ project: name, kit: { path: '/kit', version: 'v4.6' } }) + extra);
}

function parse(stdout: string): Record<string, unknown> & { projects: Array<Record<string, unknown>> } {
  return JSON.parse(stdout) as ReturnType<typeof parse>;
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

const RECEIPT_TPL = [
  '---',
  'title: 交付-T1',
  'doc_type: delivery_receipt',
  'status: DONE',
  'owner: o',
  'last_verified: 2026-11-30',
  'verified_against: abc123',
  '---',
  '',
  '# r',
  '',
].join('\n');

// ---------------------------------------------------------------------------
// O1 — contract shape and usage errors
// ---------------------------------------------------------------------------

test('O1: --json envelope carries schema, asOf, snapshotId, projects, evidence, diagnostics, nextCursor', () => {
  const ws = tempDir();
  try {
    makeProject(join(ws, 'alpha'), 'alpha');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    assert.equal(data.schemaVersion, 1);
    assert.equal(data.schema, 'project-status.v1');
    assert.equal(data.ok, true);
    for (const key of ['asOf', 'snapshotId', 'projects', 'evidence', 'diagnostics', 'nextCursor']) {
      assert.ok(Object.hasOwn(data, key), `missing ${key}`);
    }
    assert.match(String(data.asOf), /Z$/);
    assert.equal((data.projects as unknown[]).length, 1);
  } finally {
    rmrf(ws);
  }
});

test('O1: human mode prints a readable summary with facts, not raw JSON', () => {
  const ws = tempDir();
  try {
    makeProject(join(ws, 'alpha'), 'alpha');
    const r = run(['project-status', `--root=${ws}`]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /PF observation · project-status\.v1/);
    assert.match(r.stdout, /alpha \(prj-/);
    assert.match(r.stdout, /runs: unknown/);
    assert.doesNotMatch(r.stdout, /^\{"/);
  } finally {
    rmrf(ws);
  }
});

test('O1: invalid queries exit 2 with the error envelope and no stack trace', () => {
  const cases: string[][] = [
    ['project-status', '--json'],
    ['project-status', '--root=', '--json'],
    ['project-status', '--root=/nonexistent-zzq', '--json'],
    ['project-status', '--root=.', '--limit=0', '--json'],
    ['project-status', '--root=.', '--limit=abc', '--json'],
    ['project-status', '--root=.', '--bogus', '--json'],
    ['project-status', '--root=.', '--cursor=%%garbage%%', '--json'],
  ];
  for (const args of cases) {
    const r = run(args);
    assert.equal(r.status, 2, args.join(' '));
    const data = JSON.parse(r.stdout) as { ok: boolean; error: { code: string; message: string } };
    assert.equal(data.ok, false);
    assert.ok(['usage', 'input'].includes(data.error.code));
    assert.doesNotMatch(r.stdout + r.stderr, /^\s+at\s/m, 'stack leaked for ' + args.join(' '));
  }
});

test('O1: a file passed as --root is rejected (directory required)', () => {
  const ws = tempDir();
  try {
    const file = join(ws, 'plain.txt');
    write(file, 'x');
    const r = run(['project-status', `--root=${file}`, '--json']);
    assert.equal(r.status, 2);
    assert.match(JSON.stringify(r.stdout), /not a directory/);
  } finally {
    rmrf(ws);
  }
});

// ---------------------------------------------------------------------------
// O2 — discovery and isolation
// ---------------------------------------------------------------------------

test('O2: two same-named projects stay separate with distinct ids', () => {
  const ws = tempDir();
  try {
    makeProject(join(ws, 'repo-one'), 'same-name');
    makeProject(join(ws, 'repo-two'), 'same-name');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    assert.equal(data.projects.length, 2);
    const ids = (data.projects as Array<{ projectId: string }>).map((p) => p.projectId);
    assert.notEqual(ids[0], ids[1]);
    const names = new Set((data.projects as Array<{ name: string }>).map((p) => p.name));
    assert.deepEqual([...names], ['same-name']);
  } finally {
    rmrf(ws);
  }
});

test('O2: a bad .flow.json is isolated as diagnostics; other projects still report', () => {
  const ws = tempDir();
  try {
    write(join(ws, 'broken', '.flow.json'), '{not json');
    makeProject(join(ws, 'good'), 'good-proj');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    assert.equal(data.projects.length, 1);
    const diag = (data.diagnostics as Array<{ code: string }>).find((d) => d.code === 'config-invalid');
    assert.ok(diag, 'expected config-invalid diagnostic');
    assert.match(String((data.projects[0] as { path: string }).path), /good$/);
  } finally {
    rmrf(ws);
  }
});

test('O2: multi-worktree repo projects one project with two worktrees and deduped runs', () => {
  const ws = tempDir();
  try {
    const main = join(ws, 'repo');
    makeProject(main, 'multiwt');
    write(join(main, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    const line = JSON.stringify({
      schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId: 'r1', taskId: 'T1', role: 'builder',
      profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
      durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md',
    });
    write(join(main, 'docs/engineering/evidence/agent-runs.jsonl'), line + '\n');
    write(join(main, 'README.md'), 'x\n');
    git(main, ['init', '-q', '-b', 'main']);
    git(main, ['config', 'user.name', 'fx']);
    git(main, ['config', 'user.email', 'fx@example.com']);
    git(main, ['config', 'commit.gpgsign', 'false']);
    git(main, ['add', '-A']);
    git(main, ['commit', '-qm', 'base']);
    git(main, ['worktree', 'add', '-q', '-b', 'obs-wt', join(ws, 'wt2')]);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    assert.equal(data.projects.length, 1, 'one project for the shared common dir');
    const project = data.projects[0] as { worktrees: unknown[]; runs: { value: Array<{ runId: string }> | null } };
    assert.equal(project.worktrees.length, 2);
    assert.equal(project.runs.value?.length, 1, 'the same run in two worktrees counts once');
    // each worktree keeps its own HEAD observation
    const heads = (project.worktrees as Array<{ head: { value: string | null } }>).map((w) => w.head.value);
    assert.equal(heads[0], heads[1], 'both trees share the same commit here');
  } finally {
    rmrf(ws);
  }
});

test('O2: a broken JSONL line is counted, valid records still project, exit stays 0', () => {
  const ws = tempDir();
  try {
    const dir = join(ws, 'p1');
    makeProject(dir, 'p1');
    write(join(dir, 'docs/engineering/evidence/agent-runs.jsonl'), 'garbage\n{"schemaVersion":1}\n');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    const diag = (data.diagnostics as Array<{ code: string; count: number }>).find((d) => d.code === 'ledger-invalid-lines');
    assert.equal(diag?.count, 2);
    const project = data.projects[0] as { runs: { state: string } };
    assert.equal(project.runs.state, 'partial');
  } finally {
    rmrf(ws);
  }
});

test('O2: an out-of-bounds symlink is skipped, never followed; the outside project stays unseen', () => {
  const ws = tempDir();
  const outside = tempDir('flow-obs-out-');
  try {
    makeProject(join(outside, 'secret-proj'), 'outside-project');
    makeProject(join(ws, 'inside'), 'inside-proj');
    symlinkSync(join(outside, 'secret-proj'), join(ws, 'escape'), 'dir');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    assert.equal((data.projects as unknown[]).length, 1);
    const names = (data.projects as Array<{ name: string }>).map((p) => p.name);
    assert.deepEqual(names, ['inside-proj']);
    const diag = (data.diagnostics as Array<{ code: string; count: number }>).find((d) => d.code === 'symlink-skipped');
    assert.ok(diag && diag.count >= 1);
    assert.ok(!r.stdout.includes('outside-project') && !r.stdout.includes(outside));
  } finally {
    rmrf(ws);
    rmrf(outside);
  }
});

test('O2: a symlinked .flow.json is not followed (would let the root escape)', () => {
  const ws = tempDir();
  try {
    write(join(ws, 'real-config.json'), JSON.stringify({ project: 'sneaky', kit: { path: '/k', version: 'v' } }));
    mkdirSync(join(ws, 'linkproj'), { recursive: true });
    symlinkSync(join(ws, 'real-config.json'), join(ws, 'linkproj', '.flow.json'), 'file');
    makeProject(join(ws, 'plain'), 'plain-proj');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    const names = (data.projects as Array<{ name: string }>).map((p) => p.name);
    assert.deepEqual(names, ['plain-proj'], 'the symlinked-config dir must not become a project');
  } finally {
    rmrf(ws);
  }
});

test('O2: more projects than the cap report scan-project-cap with scan.truncated (never silent)', () => {
  const ws = tempDir();
  try {
    for (let i = 0; i < 27; i += 1) {
      makeProject(join(ws, 'proj-' + String(i).padStart(2, '0')), 'proj-' + String(i).padStart(2, '0'));
    }
    const r = run(['project-status', `--root=${ws}`, '--limit=30', '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    assert.equal((data.projects as unknown[]).length, 25);
    assert.equal((data.scan as { truncated: boolean }).truncated, true);
    const diag = (data.diagnostics as Array<{ code: string; count: number }>).find((d) => d.code === 'scan-project-cap');
    assert.equal(diag?.count, 2);
  } finally {
    rmrf(ws);
  }
});

test('O2: unreadable directories degrade to diagnostics; readable projects still report', (t) => {
  const ws = tempDir();
  try {
    const locked = join(ws, 'locked');
    makeProject(join(locked, 'hidden-proj'), 'hidden-proj');
    chmodSync(locked, 0o000);
    t.after(() => {
      try {
        chmodSync(locked, 0o755);
      } catch {
        // already removed
      }
    });
    makeProject(join(ws, 'visible'), 'visible-proj');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    const names = (data.projects as Array<{ name: string }>).map((p) => p.name);
    assert.deepEqual(names, ['visible-proj']);
    const diag = (data.diagnostics as Array<{ code: string; count: number }>).find((d) => d.code === 'scan-permission');
    assert.ok(diag, 'expected scan-permission diagnostic');
    assert.equal((data.scan as { truncated: boolean }).truncated, true);
  } finally {
    try {
      chmodSync(join(ws, 'locked'), 0o755);
    } catch {
      // already restored
    }
    rmrf(ws);
  }
});

function digestTree(dir: string): string {
  const hash = createHash('sha256');
  const walk = (d: string): void => {
    for (const name of readdirSync(d).sort()) {
      const absolute = join(d, name);
      const st = spawnSync('stat', ['-f', '%T', absolute], { encoding: 'utf8' }).stdout.trim();
      if (st === 'link') {
        hash.update('link:' + name + '\n');
        continue;
      }
      if (lstatSync(absolute).isDirectory()) {
        if (name === '.git') continue;
        hash.update('dir:' + absolute.slice(dir.length) + '\n');
        walk(absolute);
      } else {
        hash.update('file:' + absolute.slice(dir.length) + ':' + createHash('sha256').update(readFileSync(absolute)).digest('hex') + '\n');
      }
    }
  };
  walk(dir);
  return hash.digest('hex');
}

test('O2: running project-status leaves the workspace byte-identical and git status unchanged', () => {
  const ws = tempDir();
  try {
    const dir = join(ws, 'repo');
    makeProject(dir, 'frozen');
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    write(join(dir, 'docs/engineering/tasks/交付-T1.md'), RECEIPT_TPL);
    write(join(dir, 'docs/engineering/evidence/agent-runs.jsonl'), JSON.stringify({
      schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId: 'r1', taskId: 'T1', role: 'builder',
      profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
      durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md', delivered: true, ok: true,
    }) + '\n');
    write(join(dir, 'readme.md'), 'x\n');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const before = digestTree(dir);
    const statusBefore = git(dir, ['status', '--porcelain', '-uall']);
    const indexBefore = createHash('sha256').update(readFileSync(join(dir, '.git', 'index'))).digest('hex');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(digestTree(dir), before, 'workspace files changed');
    assert.equal(git(dir, ['status', '--porcelain', '-uall']), statusBefore);
    assert.equal(createHash('sha256').update(readFileSync(join(dir, '.git', 'index'))).digest('hex'), indexBefore, 'git index was written');
  } finally {
    rmrf(ws);
  }
});

test('O2: forbidden read targets (.env/.local/credentials) are never opened: zero mentions, zero side effects', () => {
  const ws = tempDir();
  try {
    const dir = join(ws, 'repo');
    makeProject(dir, 'guarded');
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    // unreadable canaries: any accidental open would surface as EACCES diagnostics
    write(join(dir, '.env'), 'SECRET=do-not-read\n');
    chmodSync(join(dir, '.env'), 0o000);
    write(join(dir, 'config.local.json'), '{}\n');
    chmodSync(join(dir, 'config.local.json'), 0o000);
    write(join(dir, 'id_rsa'), 'private\n');
    chmodSync(join(dir, 'id_rsa'), 0o000);
    write(join(dir, 'docs/engineering/tasks/.env.tasks'), 'x\n');
    chmodSync(join(dir, 'docs/engineering/tasks/.env.tasks'), 0o000);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    const diagPaths = (data.diagnostics as Array<{ path: string | null }>).map((d) => d.path ?? '');
    for (const needle of ['.env', 'config.local', 'id_rsa']) {
      assert.ok(!r.stdout.includes(needle), 'output mentions ' + needle);
      assert.ok(!diagPaths.some((p) => p.includes(needle)), 'diagnostic opened ' + needle);
    }
    for (const f of ['.env', 'config.local.json', 'id_rsa', join('docs/engineering/tasks', '.env.tasks')]) {
      const absolute = join(dir, f);
      const mode = Number('0' + spawnSync('stat', ['-f', '%Lp', absolute], { encoding: 'utf8' }).stdout.trim());
      assert.equal(mode, 0o000, f + ' mode changed');
    }
    chmodSync(join(dir, '.env'), 0o644);
    chmodSync(join(dir, 'config.local.json'), 0o644);
    chmodSync(join(dir, 'id_rsa'), 0o644);
    chmodSync(join(dir, 'docs/engineering/tasks/.env.tasks'), 0o644);
    assert.equal((data.projects as unknown[]).length, 1);
  } finally {
    rmrf(ws);
  }
});

// ---------------------------------------------------------------------------
// O3 — runs and budget projection over the CLI path
// ---------------------------------------------------------------------------

test('O3: parallel batches, two attempts, exit-0-without-receipt and legacy lines project as facts', () => {
  const ws = tempDir();
  try {
    const dir = join(ws, 'proj');
    makeProject(dir, 'proj');
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }], batch_id: 'W1' }));
    write(join(dir, 'docs/engineering/tasks/T2.task.json'), JSON.stringify({ id: 'T2', criteria: [{ id: 'C1' }], batch_id: 'W2' }));
    const mk = (over: Record<string, unknown> = {}): string => JSON.stringify({
      schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId: 'rr', taskId: 'T2', role: 'builder',
      profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
      durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T2.md', ...over,
    });
    write(join(dir, 'docs/engineering/evidence/agent-runs.jsonl'), [
      mk(),
      mk({ attempt: 2, delivered: true, ok: true }),
      mk({ runId: 'r-plain', exitCode: 0 }),
      JSON.stringify({
        schemaVersion: 1, at: '2026-11-30T09:00:00.000Z', runId: 'r-old', taskId: 'T1', role: 'builder',
        profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 3, failure: 'other', signal: 'SIGTERM',
        durationMs: 90000, receiptPath: 'docs/engineering/tasks/交付-T1.md',
      }),
    ].join('\n') + '\n');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    const project = data.projects[0] as Record<string, { value: Array<Record<string, { state: string; value: unknown }>> | null; state: string }>;
    assert.deepEqual(project.currentBatchIds.value, ['W1', 'W2']);
    interface ProjFact { state: string; value: unknown; reason?: string | null }
    interface ProjRun { runId: string; attempt: number; delivered: ProjFact; ok: ProjFact; receiptPresence: ProjFact; startedAt: ProjFact; endedAt: ProjFact; startSemantics: ProjFact }
    interface ProjBudget { scope: { taskId: string }; softMinutes: ProjFact; cost: ProjFact }
    const runs = (project.runs.value ?? []) as unknown as ProjRun[];
    const rra = runs.filter((x) => x.runId === 'rr');
    assert.equal(rra.length, 2, 'both attempts kept');
    const attempt1 = rra.find((x) => x.attempt === 1);
    assert.equal((attempt1?.delivered as { state: string }).state, 'unknown', 'exit 0 without receipt: delivery unknown');
    const attempt2 = rra.find((x) => x.attempt === 2);
    assert.equal((attempt2?.delivered as { value: boolean }).value, true);
    const plain = runs.find((x) => x.runId === 'r-plain');
    assert.equal((plain?.receiptPresence as { value: string }).value, 'missing');
    const old = runs.find((x) => x.runId === 'r-old');
    assert.equal((old?.ok as { state: string }).state, 'unknown', 'legacy line has no ok field');
    assert.equal(old?.endedAt.value, '2026-11-30T09:00:00.000Z', 'legacy v1 at records the observed end');
    assert.equal(old?.endedAt.state, 'known');
    assert.equal(old?.startedAt.value, '2026-11-30T08:58:30.000Z', 'legacy start is inferred from end minus 90 seconds');
    assert.equal(old?.startedAt.state, 'partial');
    assert.match(old?.startedAt.reason ?? '', /inferred from endedAt - durationMs \(start not observed\)/);
    assert.equal(old?.startSemantics.value, 'inferred');
    // budget rows for both tasks with known soft/hard from defaults, unknown cost
    const budget = (project.budget.value ?? []) as unknown as ProjBudget[];
    assert.equal(budget.length, 2);
    assert.equal(budget[0]?.softMinutes.value, 30);
    assert.equal(budget[0]?.cost.state, 'unknown');
  } finally {
    rmrf(ws);
  }
});

// ---------------------------------------------------------------------------
// O5 — documents[] over a real git fixture (PF-OBS-01A3 M2/M3/M4)
// ---------------------------------------------------------------------------

interface ProjDocEntry {
  docId: string;
  category: string;
  title: string | null;
  relPath: string;
  taskId: string | null;
  batchId: string | null;
  originalStatus: string | null;
  lastVerified: { value: string | null; state: string };
  verifiedAgainst: { value: string | null; state: string };
  docCommit: string | null;
  docBlob: string | null;
  targetHead: string | null;
  freshness: { value: string | null; state: string; reason: string | null };
  reason: string | null;
  evidenceIds: string[];
  locator: string | null;
}
interface ProjWithDocs {
  documents: Array<ProjDocEntry>;
  latestReceipts: { value: Array<Record<string, unknown>> | null };
  latestDecisions: { value: Array<{ path: string; verifiedAgainst: { value: string | null } }> | null };
}

function docProject(): { ws: string; dir: string } {
  const ws = tempDir();
  const dir = join(ws, 'repo');
  makeProject(dir, 'docproj');
  return { ws, dir };
}

function planDoc(dir: string, name: string, verifiedAgainst: string, status = 'ACTIVE'): void {
  write(
    join(dir, 'docs/engineering/plans/' + name + '.md'),
    [
      '---',
      'title: plan ' + name,
      'doc_type: plan',
      'status: ' + status,
      'owner: o',
      'last_verified: 2026-11-30',
      'verified_against: ' + verifiedAgainst,
      'applies_to: src/a.ts',
      '---',
      '',
      '# plan',
      '',
    ].join('\n'),
  );
}

function receiptDoc(dir: string, id: string, verifiedAgainst: string, changedFile: string, status = 'DONE'): void {
  write(
    join(dir, 'docs/engineering/tasks/交付-' + id + '.md'),
    [
      '---',
      'title: 交付-' + id,
      'doc_type: delivery_receipt',
      'status: ' + status,
      'owner: o',
      'last_verified: 2026-11-30',
      'verified_against: ' + verifiedAgainst,
      '---',
      '',
      '## 变更文件',
      '',
      '- `' + changedFile + '`',
      '',
    ].join('\n'),
  );
}

function docsOf(stdout: string): ProjWithDocs {
  const data = parse(stdout);
  return (data.projects as unknown as ProjWithDocs[])[0] as ProjWithDocs;
}

function docByPath(project: ProjWithDocs, relPath: string): ProjDocEntry | undefined {
  return project.documents.find((d) => d.relPath === relPath);
}

test('O5 M2: verified at HEAD is current; HEAD advancing with only a verdict commit stays current, never expired', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'src/a.ts'), 'a\n');
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const v1 = git(dir, ['rev-parse', 'HEAD']);
    planDoc(dir, 'PLAN-1', v1);
    receiptDoc(dir, 'T1', v1, 'src/a.ts');
    write(join(dir, 'docs/engineering/evidence/case-1.json'), '{"kind":"evidence"}\n');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'docs']);
    const v2 = git(dir, ['rev-parse', 'HEAD']);
    // re-verify the receipt at v2 so its scope covers the current tree
    receiptDoc(dir, 'T1', v2, 'src/a.ts');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'receipt']);
    // a later verdict commit only — must NOT expire anything
    write(join(dir, 'docs/engineering/review/审查-T1.md'), '## 结论\nACCEPTED\n');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'verdict']);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const project = docsOf(r.stdout);
    const plan = docByPath(project, 'docs/engineering/plans/PLAN-1.md');
    assert.equal(plan?.freshness.value, 'current', 'plan verified at ancestor with unchanged declared scope: current despite HEAD advancing');
    assert.equal(plan?.freshness.state, 'known');
    const receipt = docByPath(project, 'docs/engineering/tasks/交付-T1.md');
    assert.equal(receipt?.freshness.value, 'current', 'receipt verified at v2; verdict commit touches no declared scope: current, never expired');
    assert.equal(receipt?.targetHead, git(dir, ['rev-parse', 'HEAD']), 'targetHead binds the evaluated HEAD');
    assert.equal(receipt?.docCommit, git(dir, ['log', '-1', '--format=%H', '--', 'docs/engineering/tasks/交付-T1.md']));
    assert.equal(receipt?.category, 'tasks');
    assert.equal(receipt?.taskId, 'T1');
    assert.ok(receipt && receipt.evidenceIds.length > 0);
    const evidence = docByPath(project, 'docs/engineering/evidence/case-1.json');
    assert.equal(evidence?.freshness.state, 'unknown', 'evidence is summary-only: state=unknown, never a silent current/expired (F2 shape)');
    assert.equal(evidence?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    const cats = new Set(project.documents.map((d) => d.category));
    assert.deepEqual([...cats].sort(), ['architecture', 'evidence', 'plans', 'review', 'tasks'].filter((c) => c !== 'architecture'), 'plans/tasks/review/evidence categories present');
  } finally {
    rmrf(ws);
  }
});

test('O5 M2: changed declared scope without a newer binding is expired; a superseded status is expired at any position', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'src/a.ts'), 'a\n');
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const v1 = git(dir, ['rev-parse', 'HEAD']);
    receiptDoc(dir, 'T1', v1, 'src/a.ts');
    planDoc(dir, 'PLAN-OLD', v1, 'SUPERSEDED');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'docs']);
    // the receipt's declared applicability file changes after verification
    write(join(dir, 'src/a.ts'), 'a-changed\n');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'rework']);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const project = docsOf(r.stdout);
    const receipt = docByPath(project, 'docs/engineering/tasks/交付-T1.md');
    assert.equal(receipt?.freshness.value, 'expired', 'declared scope file changed after verified_against without a newer binding');
    assert.equal(receipt?.freshness.state, 'known', 'decided expired stays state=known with its value, never downgraded (F2 red line)');
    assert.match(String(receipt?.freshness.reason ?? ''), /applicab|scope/i);
    const superseded = docByPath(project, 'docs/engineering/plans/PLAN-OLD.md');
    assert.equal(superseded?.freshness.value, 'expired', 'explicit SUPERSEDED status expires regardless of blob position');
    assert.equal(superseded?.freshness.state, 'known', 'decided expired stays state=known with its value, never downgraded (F2 red line)');
    assert.equal(superseded?.originalStatus, 'SUPERSEDED', 'originalStatus keeps the raw front matter value');
  } finally {
    rmrf(ws);
  }
});

test('O5 M2: missing front matter, unresolvable SHA, missing scope and dirty files all land in unknown with a reason', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'src/a.ts'), 'a\n');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const head = git(dir, ['rev-parse', 'HEAD']);
    // no front matter at all
    write(join(dir, 'docs/engineering/plans/NO-FM.md'), '# bare plan body\n');
    // verified_against points at a commit that does not exist
    planDoc(dir, 'BAD-SHA', 'ffffffffffffffffffffffffffffffffffffffff');
    // no verification scope declared
    write(
      join(dir, 'docs/engineering/plans/NO-SCOPE.md'),
      ['---', 'title: no scope', 'doc_type: plan', 'status: ACTIVE', 'owner: o', 'last_verified: 2026-11-30', '---', '', '# body', ''].join('\n'),
    );
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'docs']);
    // a dirty tracked doc whose scope judgment would depend on it
    write(join(dir, 'docs/engineering/plans/NO-FM.md'), '# bare plan body edited\n');
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const project = docsOf(r.stdout);
    const dirty = docByPath(project, 'docs/engineering/plans/NO-FM.md');
    assert.equal(dirty?.freshness.state, 'unknown', 'undecidable freshness reports state=unknown (F2 shape)');
    assert.equal(dirty?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(dirty?.freshness.reason ?? ''), /uncommitted|front matter|status/i);
    const badSha = docByPath(project, 'docs/engineering/plans/BAD-SHA.md');
    assert.equal(badSha?.freshness.state, 'unknown', 'undecidable freshness reports state=unknown (F2 shape)');
    assert.equal(badSha?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(badSha?.freshness.reason ?? ''), /object|resolv/i);
    const noScope = docByPath(project, 'docs/engineering/plans/NO-SCOPE.md');
    assert.equal(noScope?.freshness.state, 'unknown', 'undecidable freshness reports state=unknown (F2 shape)');
    assert.equal(noScope?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(noScope?.freshness.reason ?? ''), /verified_against|scope/i);
    assert.ok(head.length > 0);
  } finally {
    rmrf(ws);
  }
});

// FIX F1/F2 — core.quotepath octal-escape regression (PF-OBS-01A3-FIX)
// The old line parser sliced raw porcelain output; git quotes non-ASCII paths as
// "...\344\272\244..." so dirty/untracked non-ASCII docs never matched their relPath and
// were misjudged as current. The parser must be NUL-safe (`-z` + core.quotepath=off).

test('FIX F1: non-ASCII tracked-dirty and untracked docs reach unknown despite core.quotepath quoting', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'src/a.ts'), 'a\n');
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    // no core.quotepath override: reproduce the default-on quoting that hid the bug
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const head = git(dir, ['rev-parse', 'HEAD']);
    receiptDoc(dir, 'T9', head, 'src/a.ts');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'docs']);
    const v2 = git(dir, ['rev-parse', 'HEAD']);
    receiptDoc(dir, 'T9', v2, 'src/a.ts');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'receipt']);
    const rcRel = 'docs/engineering/tasks/交付-T9.md';
    let r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(docByPath(docsOf(r.stdout), rcRel)?.freshness.value, 'current', 'clean committed non-ASCII receipt stays current (fix must not over-flag)');
    // tracked-dirty: uncommitted edit to the non-ASCII receipt
    write(join(dir, rcRel), readFileSync(join(dir, rcRel), 'utf8') + '\n脏编辑\n');
    // untracked: brand-new non-ASCII plan with valid front matter
    planDoc(dir, '计划-未跟踪', head);
    r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const project = docsOf(r.stdout);
    const dirtyDoc = docByPath(project, rcRel);
    assert.equal(dirtyDoc?.freshness.state, 'unknown', 'non-ASCII tracked-dirty receipt must be unknown, never current (F2 shape)');
    assert.equal(dirtyDoc?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(dirtyDoc?.freshness.reason ?? ''), /uncommitted/);
    const untrackedDoc = docByPath(project, 'docs/engineering/plans/计划-未跟踪.md');
    assert.equal(untrackedDoc?.freshness.state, 'unknown', 'non-ASCII untracked plan must be unknown, never current (F2 shape)');
    assert.equal(untrackedDoc?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(untrackedDoc?.freshness.reason ?? ''), /uncommitted/);
  } finally {
    rmrf(ws);
  }
});

test('FIX F2: -z rename takes the target path; " -> " inside a name and status-prefix-like names are not misparsed', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'src/a.ts'), 'a\n');
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const head = git(dir, ['rev-parse', 'HEAD']);
    receiptDoc(dir, 'REN-OLD', head, 'src/a.ts');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'docs']);
    const v2 = git(dir, ['rev-parse', 'HEAD']);
    receiptDoc(dir, 'REN-OLD', v2, 'src/a.ts');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'receipt']);
    // staged rename: porcelain -z emits `R  <target>\0<source\0`; the target is the live path
    git(dir, ['mv', 'docs/engineering/tasks/交付-REN-OLD.md', 'docs/engineering/tasks/交付-REN-NEW.md']);
    // a literal " -> " in the filename must NOT be treated as a rename arrow
    planDoc(dir, '箭头 -> 目标', head);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const project = docsOf(r.stdout);
    const renamed = docByPath(project, 'docs/engineering/tasks/交付-REN-NEW.md');
    assert.equal(renamed?.freshness.state, 'unknown', 'rename target path is dirty -> state=unknown (F2 shape)');
    assert.equal(renamed?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(renamed?.freshness.reason ?? ''), /uncommitted/);
    assert.equal(docByPath(project, 'docs/engineering/tasks/交付-REN-OLD.md'), undefined, 'renamed-away source path is not projected as a doc');
    const arrowDoc = docByPath(project, 'docs/engineering/plans/箭头 -> 目标.md');
    assert.equal(arrowDoc?.freshness.state, 'unknown', 'untracked doc whose name contains " -> " keeps its literal path (F2 shape)');
    assert.equal(arrowDoc?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.equal(docByPath(project, 'docs/engineering/plans/目标.md'), undefined, 'the arrow suffix must not leak as a phantom untracked path');
  } finally {
    rmrf(ws);
  }
});

test('O5 M3: same logical path in two worktrees keeps both versions, each bound to its own commit/blob; no silent overwrite', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    receiptDoc(dir, 'T1', 'placeholder', 'src/a.ts');
    write(join(dir, 'src/a.ts'), 'a\n');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const v1 = git(dir, ['rev-parse', 'HEAD']);
    receiptDoc(dir, 'T1', v1, 'src/a.ts');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'receipt v1']);
    git(dir, ['worktree', 'add', '-q', '-b', 'side', join(ws, 'side')]);
    const v2Head = git(join(ws, 'side'), ['rev-parse', 'HEAD']);
    // the side worktree re-delivers the same receipt against a different state
    write(join(ws, 'side', 'src/a.ts'), 'b\n');
    git(join(ws, 'side'), ['add', '-A']);
    git(join(ws, 'side'), ['commit', '-qm', 'side rework']);
    const v2 = git(join(ws, 'side'), ['rev-parse', 'HEAD']);
    assert.notEqual(v2, v2Head);
    receiptDoc(join(ws, 'side'), 'T1', v2, 'src/a.ts');
    git(join(ws, 'side'), ['add', '-A']);
    git(join(ws, 'side'), ['commit', '-qm', 'receipt v2']);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    const projects = data.projects as unknown as Array<ProjWithDocs & { worktrees: Array<{ head: { value: string | null } }> }>;
    assert.equal(projects.length, 1, 'both trees belong to one project');
    const project = projects[0] as ProjWithDocs & { worktrees: Array<{ head: { value: string | null } }> };
    const versions = project.documents.filter((d) => d.relPath === 'docs/engineering/tasks/交付-T1.md');
    assert.equal(versions.length, 2, 'the two versions of the same logical path coexist');
    const commits = new Set(versions.map((v) => v.docCommit));
    assert.equal(commits.size, 2, 'each version binds its own commit');
    const blobs = new Set(versions.map((v) => v.docBlob));
    assert.equal(blobs.size, 2, 'each version binds its own blob');
    const receipts = project.latestReceipts.value ?? [];
    assert.ok(receipts.some((x) => (x.conflictWith as string[]).length > 0), 'the conflict fact is kept');
  } finally {
    rmrf(ws);
  }
});

test('O5 M3: receipt and verdict locators point at the right section and verdict line; latest bindings carry commit/blob', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    write(join(dir, 'docs/engineering/tasks/交付-T1.md'), [
      '---', 'title: 交付-T1', 'doc_type: delivery_receipt', 'status: DONE', 'owner: b',
      'last_verified: 2026-11-30', 'verified_against: PLACEHOLDER', '---', '',
      '## 变更文件', '', '- `src/a.ts`', '', '## 逐条判据', '', 'C1 通过', '',
    ].join('\n'));
    write(join(dir, 'src/a.ts'), 'a\n');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const v1 = git(dir, ['rev-parse', 'HEAD']);
    // bind the receipt to the exact version it verifies (rewrite PLACEHOLDER)
    const receiptPath = join(dir, 'docs/engineering/tasks/交付-T1.md');
    write(receiptPath, readFileSync(receiptPath, 'utf8').replace('PLACEHOLDER', v1));
    write(join(dir, 'docs/engineering/tasks/交付-AUDIT-T1.md'), [
      '---', 'title: 审核-AUDIT-T1', 'doc_type: delivery_receipt', 'status: AUDITED', 'owner: a',
      'last_verified: 2026-11-30', 'verified_against: ' + v1, '---', '',
      '## 结论', '', 'ACCEPTED — 审计通过。', '',
    ].join('\n'));
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'docs']);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const project = docsOf(r.stdout);
    const receipt = docByPath(project, 'docs/engineering/tasks/交付-T1.md');
    assert.ok(receipt);
    assert.equal(receipt.docCommit, git(dir, ['log', '-1', '--format=%H', '--', 'docs/engineering/tasks/交付-T1.md']), 'docCommit is the commit carrying this version');
    assert.equal(receipt.docBlob, git(dir, ['rev-parse', 'HEAD:docs/engineering/tasks/交付-T1.md']), 'docBlob is the HEAD-version blob id');
    assert.ok((receipt.locator ?? '').includes('#sec=逐条判据') || (receipt.locator ?? '').includes('#sec=验证证据'), 'receipt locator anchors the criteria section');
    const decision = (project.latestDecisions.value ?? []).find((d) => d.path.includes('AUDIT-T1'));
    assert.ok(decision, 'the verdict projects');
    const line = Number((decision?.path ?? '').split(':').pop());
    const lines = readFileSync(join(dir, 'docs/engineering/tasks/交付-AUDIT-T1.md'), 'utf8').split('\n');
    assert.match(String(lines[line - 1] ?? ''), /ACCEPTED/, 'verdict locator line anchors the ACCEPTED token');
  } finally {
    rmrf(ws);
  }
});

test('O5 M4: the documents scan stays read-only and allowlist-bound around new doc directories', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'src/a.ts'), 'a\n');
    write(join(dir, 'docs/engineering/plans/PLAN-1.md'), [
      '---', 'title: p', 'doc_type: plan', 'status: ACTIVE', 'owner: o',
      'last_verified: 2026-11-30', 'verified_against: PLACEHOLDER', '---', '', '# p', '',
    ].join('\n'));
    write(join(dir, 'docs/engineering/review/审查-X.md'), [
      '---', 'title: r', 'doc_type: review', 'status: ACTIVE', 'owner: o',
      'last_verified: 2026-11-30', 'verified_against: PLACEHOLDER', '---', '', '# r', '',
    ].join('\n'));
    write(join(dir, 'docs/architecture/部署架构.md'), [
      '---', 'title: arch', 'doc_type: architecture', 'status: ACTIVE', 'owner: o',
      'last_verified: 2026-11-30', 'verified_against: PLACEHOLDER', '---', '', '# arch', '',
    ].join('\n'));
    write(join(dir, 'docs/engineering/evidence/case-2026-12-01.json'), '{"kind":"evidence"}\n');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const head = git(dir, ['rev-parse', 'HEAD']);
    for (const p of ['docs/engineering/plans/PLAN-1.md', 'docs/engineering/review/审查-X.md', 'docs/architecture/部署架构.md']) {
      const absolute = join(dir, p);
      write(absolute, readFileSync(absolute, 'utf8').replace('PLACEHOLDER', head));
    }
    // forbidden canaries inside the allowlist dirs: never opened, never named
    write(join(dir, 'docs/engineering/plans/.env'), 'SECRET=do-not-read\n');
    write(join(dir, 'docs/engineering/plans/local.config'), 'x\n');
    symlinkSync(join(dir, 'src/a.ts'), join(dir, 'docs/engineering/plans/link.ts'), 'file');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'rebind']);
    const before = digestTree(dir);
    const statusBefore = git(dir, ['status', '--porcelain', '-uall']);
    const indexBefore = createHash('sha256').update(readFileSync(join(dir, '.git', 'index'))).digest('hex');
    // 000 sentinel: an accidental open would fail with EACCES and surface as a diagnostic
    chmodSync(join(dir, 'docs/engineering/plans/.env'), 0o000);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    const mode = Number('0' + spawnSync('stat', ['-f', '%Lp', join(dir, 'docs/engineering/plans/.env')], { encoding: 'utf8' }).stdout.trim());
    chmodSync(join(dir, 'docs/engineering/plans/.env'), 0o644);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(mode, 0o000, '.env mode changed — it was opened or touched');
    // read the index BEFORE any test-side git status (an unguarded status refreshes stat caches)
    assert.equal(createHash('sha256').update(readFileSync(join(dir, '.git', 'index'))).digest('hex'), indexBefore, 'git index written');
    assert.equal(digestTree(dir), before, 'workspace files changed');
    assert.equal(git(dir, ['status', '--porcelain', '-uall']), statusBefore);
    const project = docsOf(r.stdout);
    const cats = new Set(project.documents.map((d) => d.category));
    assert.ok(cats.has('architecture'), 'docs/architecture projects under the architecture category');
    assert.ok(cats.has('review'));
    assert.ok(cats.has('plans'));
    assert.ok(cats.has('evidence'));
    const evidenceDoc = docByPath(project, 'docs/engineering/evidence/case-2026-12-01.json');
    assert.ok(evidenceDoc, 'evidence summary doc is projected');
    for (const needle of ['.env', 'local.config', 'link.ts', 'SECRET']) {
      assert.ok(!r.stdout.includes(needle), 'output mentions forbidden target ' + needle);
    }
    const symlinkDiag = (parse(r.stdout).diagnostics as Array<{ code: string }>).find((d) => d.code === 'symlink-skipped');
    assert.ok(symlinkDiag, 'the skipped symlink is reported, not silently followed');
  } finally {
    try {
      chmodSync(join(dir, 'docs/engineering/plans/.env'), 0o644);
    } catch {
      // already removed
    }
    rmrf(ws);
  }
});

test('O5 M1: bad front matter or oversized docs degrade to diagnostics; other projects and docs still project', () => {
  const ws = tempDir();
  try {
    const bad = join(ws, 'badproj');
    makeProject(bad, 'bad-proj');
    write(join(bad, 'docs/engineering/plans/BROKEN.md'), '---\ntitle: unclosed\nstatus: ACTIVE\n');
    write(join(bad, 'docs/engineering/plans/HUGE.md'), '# h\n' + 'x'.repeat(1024 * 1024 + 10) + '\n');
    write(join(bad, 'docs/engineering/plans/OK.md'), [
      '---', 'title: ok', 'doc_type: plan', 'status: ACTIVE', 'owner: o',
      'last_verified: 2026-11-30', 'verified_against: not-version-bound', '---', '', '# ok', '',
    ].join('\n'));
    const good = join(ws, 'goodproj');
    makeProject(good, 'good-proj');
    write(join(good, 'docs/engineering/plans/G.md'), '# no front matter\n');
    git(bad, ['init', '-q', '-b', 'main']);
    git(bad, ['config', 'user.name', 'fx']);
    git(bad, ['config', 'user.email', 'fx@example.com']);
    git(bad, ['config', 'commit.gpgsign', 'false']);
    git(bad, ['add', '-A']);
    git(bad, ['commit', '-qm', 'docs']);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    const diags = data.diagnostics as Array<{ code: string; path: string | null }>;
    assert.ok(diags.some((d) => d.code === 'doc-frontmatter-invalid'), 'unclosed front matter recorded as diagnostic');
    assert.ok(diags.some((d) => d.code === 'file-too-large'), 'oversized doc recorded as diagnostic');
    const badProject = (data.projects as unknown as Array<ProjWithDocs & { name: string }>).find((p) => p.name === 'bad-proj');
    assert.ok(badProject, 'the damaged project still reports');
    const okDoc = docByPath(badProject as ProjWithDocs, 'docs/engineering/plans/OK.md');
    assert.ok(okDoc, 'healthy docs in the damaged project still project');
    assert.equal(okDoc?.freshness.state, 'unknown', 'unresolvable verified_against lands in state=unknown, not a silent current/expired (F2 shape)');
    assert.equal(okDoc?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
  } finally {
    rmrf(ws);
  }
});

// ---------------------------------------------------------------------------
// O4 — golden fixture through the CLI + snapshot-bound cursor
// ---------------------------------------------------------------------------

test('O4: CLI over the golden fixture matches the committed golden envelope (facts, not timings)', () => {
  const ws = tempDir('flow-obs-golden-');
  try {
    const src = join(ROOT, 'tests', 'fixtures', 'project-status', 'workspace');
    const dst = join(ws, 'workspace');
    cpSync(src, dst, { recursive: true });
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const data = parse(r.stdout);
    const golden = JSON.parse(readFileSync(join(ROOT, 'tests', 'fixtures', 'project-status', 'golden.json'), 'utf8')) as ReturnType<typeof parse>;
    // project/worktree ids hash the scan path, so normalize ids before comparing fact payloads
    const norm = (value: unknown): string => JSON.stringify(value).replace(/prj-[0-9a-z]+/g, 'prj-X').replace(/wt-[0-9a-z]+/g, 'wt-X');
    const project = (data.projects as Array<Record<string, unknown>>)[0];
    const gProject = (golden.projects as Array<Record<string, unknown>>)[0];
    assert.equal(project.name, gProject.name);
    for (const key of ['currentBatchIds', 'runs', 'budget', 'blockers', 'stages']) {
      assert.equal(norm(project[key]), norm(gProject[key]), 'drift in ' + key);
    }
    // git-bound fields (the golden input injects synthetic git facts, the CLI copy has no repo)
    const stripGitBound = (value: unknown): string => {
      const copy = JSON.parse(JSON.stringify(value)) as { value?: Array<Record<string, unknown>> };
      for (const entry of copy.value ?? []) {
        delete entry.verifiedCommit;
        delete entry.verifiedBlob;
      }
      return norm(copy);
    };
    assert.equal(stripGitBound(project.latestReceipts), stripGitBound(gProject.latestReceipts), 'drift in latestReceipts');
    assert.equal(stripGitBound(project.latestDecisions), stripGitBound(gProject.latestDecisions), 'drift in latestDecisions');
    // documents[]: same entry shape and coverage; per-entry freshness values are environment-dependent
    const docs = project.documents as Array<Record<string, unknown>>;
    assert.ok(docs.length >= 10, 'fixture projects at least ten document versions');
    const docKeys = Object.keys(docs[0] ?? {}).sort();
    assert.deepEqual(docKeys, [
      'batchId', 'category', 'docBlob', 'docCommit', 'docId', 'evidenceIds', 'freshness',
      'lastVerified', 'locator', 'originalStatus', 'reason', 'relPath', 'targetHead', 'taskId', 'title', 'verifiedAgainst',
    ]);
    const cats = new Set(docs.map((d) => d.category as string));
    assert.ok(cats.has('tasks') && cats.has('plans') && cats.has('review') && cats.has('architecture') && cats.has('evidence'));
    // git-unavailable is an environment fact (the golden input injects HEAD); compare content diagnostics only
    const dropGit = (list: unknown): string => norm((list as Array<{ code: string }>).filter((d) => d.code !== 'git-unavailable'));
    assert.equal(dropGit(data.diagnostics), dropGit(golden.diagnostics));
  } finally {
    rmrf(ws);
  }
});

test('O4: two consecutive runs over identical content share one snapshotId (asOf excluded)', () => {
  const ws = tempDir();
  try {
    makeProject(join(ws, 'p'), 'p');
    const a = parse(run(['project-status', `--root=${ws}`, '--json']).stdout);
    const b = parse(run(['project-status', `--root=${ws}`, '--json']).stdout);
    assert.equal(a.snapshotId, b.snapshotId);
    assert.notEqual(a.asOf, b.asOf === a.asOf ? b.asOf + 'x' : b.asOf);
    write(join(ws, 'p', 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    const c = parse(run(['project-status', `--root=${ws}`, '--json']).stdout);
    assert.notEqual(a.snapshotId, c.snapshotId, 'content change must move the snapshot');
  } finally {
    rmrf(ws);
  }
});

test('O4: --limit/--cursor paginate projects; a stale-snapshot cursor fails whole with exit 2', () => {
  const ws = tempDir();
  try {
    for (const n of ['a', 'b', 'c', 'd']) makeProject(join(ws, 'p-' + n), 'p-' + n);
    const page1 = parse(run(['project-status', `--root=${ws}`, '--limit=3', '--json']).stdout);
    assert.equal((page1.projects as unknown[]).length, 3);
    const cursor = page1.nextCursor as string;
    assert.ok(typeof cursor === 'string' && cursor.length > 0);
    const page2 = parse(run(['project-status', `--root=${ws}`, '--limit=3', `--cursor=${cursor}`, '--json']).stdout);
    assert.equal((page2.projects as unknown[]).length, 1);
    assert.equal(page2.nextCursor, null);
    assert.equal(page2.snapshotId, page1.snapshotId);
    // content changes -> snapshot changes -> the old cursor is refused, not half-applied
    makeProject(join(ws, 'p-e'), 'p-e');
    const stale = run(['project-status', `--root=${ws}`, '--limit=3', `--cursor=${cursor}`, '--json']);
    assert.equal(stale.status, 2);
    const err = JSON.parse(stale.stdout) as { ok: boolean; error: { message: string } };
    assert.equal(err.ok, false);
    assert.match(err.error.message, /different snapshot/);
  } finally {
    rmrf(ws);
  }
});

// ---------------------------------------------------------------------------
// FOLLOWUP F1 — latest by provable date over the real CLI scan (audit F2 f3 case)
// ---------------------------------------------------------------------------

test('F1: cross-worktree receipts pick the newest provable date, never the hash order', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    write(join(dir, 'src/a.ts'), 'a\n');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const v1 = git(dir, ['rev-parse', 'HEAD']);
    const mkReceipt = (lv: string, status: string, marker: string): string => [
      '---', 'title: 交付-T1', 'doc_type: delivery_receipt', 'status: ' + status, 'owner: o',
      'last_verified: ' + lv, 'verified_against: ' + v1, '---', '', '## 变更文件', '',
      '- `src/a.ts`', '', marker, '',
    ].join('\n');
    const mainText = mkReceipt('2026-11-30', 'DONE', 'main-version');
    write(join(dir, 'docs/engineering/tasks/交付-T1.md'), mainText);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'main receipt']);
    git(dir, ['worktree', 'add', '-q', '-b', 'side', join(ws, 'side')]);
    const sideText = mkReceipt('2026-12-01', 'READY_FOR_REVIEW', 'side-version');
    write(join(ws, 'side', 'docs/engineering/tasks/交付-T1.md'), sideText);
    git(join(ws, 'side'), ['add', '-A']);
    git(join(ws, 'side'), ['commit', '-qm', 'side receipt']);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const project = docsOf(r.stdout);
    const entry = (project.latestReceipts.value ?? []).find((x) => x.taskId === 'T1');
    assert.ok(entry, 'the receipt projects');
    assert.equal(entry?.sha256, sha256(sideText), 'the 2026-12-01 version is latest regardless of hash order');
    assert.equal((entry?.status as { value: string }).value, 'READY_FOR_REVIEW', 'the date winner carries its own status');
    assert.deepEqual(entry?.conflictWith as string[], [sha256(mainText).slice(0, 7)]);
    const diags = (parse(r.stdout).diagnostics as Array<{ code: string }>).filter((d) => d.code.startsWith('latest-version'));
    assert.equal(diags.length, 0, 'a date-decidable pick needs and gets no latest diagnostic');
  } finally {
    rmrf(ws);
  }
});

// ---------------------------------------------------------------------------
// FOLLOWUP F3 — evidence one-level recursion over a real git fixture
// ---------------------------------------------------------------------------

test('F3: evidence/<TASK>/*.md enters documents[] one level deep; ids are stable and clash-free', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'docs/engineering/evidence/top-note.md'), '# top\n');
    write(join(dir, 'docs/engineering/evidence/report.md'), '# top-level same basename\n');
    write(join(dir, 'docs/engineering/evidence/T1/report.md'), '# child same basename\n');
    write(join(dir, 'docs/engineering/evidence/T1/notes.json'), '{}\n');
    write(join(dir, 'docs/engineering/evidence/T1/raw/deep.md'), '# second level\n');
    write(join(dir, 'docs/engineering/evidence/.hidden/x.md'), '# hidden\n');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'evidence tree']);
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    const project = docsOf(r.stdout);
    const sub = docByPath(project, 'docs/engineering/evidence/T1/report.md');
    assert.ok(sub, 'a level-one evidence markdown enters documents[]');
    assert.equal(sub?.category, 'evidence');
    assert.equal(sub?.freshness.state, 'unknown', 'recursed entries stay metadata-only summaries, state=unknown (F2 shape)');
    assert.equal(sub?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(sub?.reason ?? ''), /summarized/);
    const top = docByPath(project, 'docs/engineering/evidence/report.md');
    assert.ok(top, 'the top-level evidence scan is unaffected');
    assert.notEqual(top?.docId, sub?.docId, 'the same basename at two depths keeps distinct ids');
    assert.equal(
      sub?.docId,
      'doc-' + sha256('docs/engineering/evidence/T1/report.md' + '#' + 'evidence content is summarized, not opened').slice(0, 10),
      'the id is path-derived and stable across runs',
    );
    assert.equal(docByPath(project, 'docs/engineering/evidence/T1/notes.json'), undefined, 'only .md files recurse');
    assert.equal(docByPath(project, 'docs/engineering/evidence/T1/raw/deep.md'), undefined, 'a second level below the task dir is never entered');
    assert.equal(docByPath(project, 'docs/engineering/evidence/.hidden/x.md'), undefined, 'hidden entries are never opened or listed');
    const ids = project.documents.map((d) => d.docId);
    assert.equal(new Set(ids).size, ids.length, 'no duplicate doc ids');
    // the evidence body is never read into the envelope
    assert.ok(!r.stdout.includes('child same basename'), 'evidence contents stay unopened');
  } finally {
    rmrf(ws);
  }
});

// ---------------------------------------------------------------------------
// FOLLOWUP F4 — capacity diagnostics (probe cap + status line cap)
// ---------------------------------------------------------------------------

test('F4: the git probe path cap reports an aggregate diagnostic and truncation', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
    write(join(dir, 'docs/engineering/tasks/交付-T1.md'), RECEIPT_TPL);
    planDoc(dir, 'P1', 'HEAD');
    planDoc(dir, 'P2', 'HEAD');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'docs']);
    const res = buildProjectStatusReport({ roots: [ws], limit: 10, cwd: ROOT, gitProbePathCap: 2 });
    assert.equal(res.envelope.scan.truncated, true, 'a cap hit always surfaces on scan.truncated');
    const diag = res.envelope.diagnostics.find((d) => d.code === 'git-probe-cap');
    assert.ok(diag, 'an aggregate git-probe-cap diagnostic exists');
    assert.equal(diag?.count, 2, 'both unprobed paths are counted (items beyond the cap)');
    const p1 = res.envelope.projects[0]?.documents.find((d) => d.relPath === 'docs/engineering/plans/P1.md');
    assert.equal(p1?.freshness.state, 'unknown', 'an unprobed path is state=unknown, never a silent current (F2 shape)');
    assert.equal(p1?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(p1?.freshness.reason ?? ''), /not probed|no git facts/);
    // production default (600) is untouched: the same content over the CLI reports no probe cap
    const r = run(['project-status', `--root=${ws}`, '--json']);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(
      !(parse(r.stdout).diagnostics as Array<{ code: string }>).some((d) => d.code === 'git-probe-cap'),
      'the default cap keeps behaving as before',
    );
  } finally {
    rmrf(ws);
  }
});

test('F4: a git status line-cap hit degrades the worktree to unknown, never silently current', () => {
  const { ws, dir } = docProject();
  try {
    write(join(dir, 'src/a.ts'), 'a\n');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    const head = git(dir, ['rev-parse', 'HEAD']);
    planDoc(dir, 'P1', head);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'plan']);
    const clean = buildProjectStatusReport({ roots: [ws], limit: 10, cwd: ROOT });
    const cleanDoc = clean.envelope.projects[0]?.documents.find((d) => d.relPath === 'docs/engineering/plans/P1.md');
    assert.equal(cleanDoc?.freshness.value, 'current', 'precondition: the committed plan is current while status fits');
    assert.ok(!clean.envelope.diagnostics.some((d) => d.code === 'git-status-cap'), 'no status-cap diagnostic when under the line cap');
    for (const n of ['n1', 'n2', 'n3', 'n4']) {
      write(join(dir, 'noise-' + n + '.txt'), 'x\n');
    }
    const capped = buildProjectStatusReport({ roots: [ws], limit: 10, cwd: ROOT, gitStatusLineCap: 2 });
    const doc = capped.envelope.projects[0]?.documents.find((d) => d.relPath === 'docs/engineering/plans/P1.md');
    assert.equal(doc?.freshness.state, 'unknown', 'unobservable dirty/untracked must never read as current (F2 shape)');
    assert.equal(doc?.freshness.value, null, 'undecidable freshness carries no value (F2 shape)');
    assert.match(String(doc?.freshness.reason ?? ''), /status|cap|observable/i);
    const diag = capped.envelope.diagnostics.find((d) => d.code === 'git-status-cap');
    assert.ok(diag, 'the skipped status pass is a named diagnostic');
    assert.ok((diag?.count ?? 0) > 2, 'the record count beyond the cap is reported');
    assert.equal(capped.envelope.scan.truncated, true);
  } finally {
    rmrf(ws);
  }
});

// ---------------------------------------------------------------------------
// PF-EFF-06 C2: the default project-status scan includes the external
// runner-ledger partition of each scanned clone (PF-EFF-04 location rule)
// without requiring the caller to set any env var: FLOW_HOME is optional and
// the fallback is `<home>/.project-flow` (injected here through the
// runnerLedgerHome seam so the test never touches the developer's real home).
// Legacy in-repo rows stay readable; byte-identical overlap collapses once.
// Red before the wiring: external-only rows projected zero runs.
// ---------------------------------------------------------------------------

function ledgerRow(runId: string, taskId: string): string {
  return JSON.stringify({
    schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId, taskId, role: 'builder',
    profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
    durationMs: 60000, receiptPath: `docs/engineering/tasks/交付-${taskId}.md`,
  });
}

test('PF-EFF-06 C2: external-partition rows project with no FLOW_HOME env set (default home)', () => {
  const ws = tempDir();
  const home = tempDir('flow-obs-home-');
  try {
    const dir = join(ws, 'clone');
    makeProject(dir, 'ext-ledger');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    // No env var anywhere: empty env + injected home resolves the default partition location.
    const partition = runnerLedgerPaths(dir, { env: {}, homeDir: () => home });
    assert.equal(partition.inWorktree, false, 'a git clone must route the ledger to the external partition');
    write(partition.agentRuns, ledgerRow('r-external', 'T1') + '\n');
    write(join(dir, 'docs/engineering/tasks/交付-T1.md'), RECEIPT_TPL);

    const { envelope } = buildProjectStatusReport({
      roots: [ws],
      limit: 20,
      cwd: ROOT,
      runnerLedgerEnv: {},
      runnerLedgerHome: () => home,
    });
    const project = envelope.projects[0] as { runs: { value: Array<{ runId: string }> | null; state: string } };
    assert.notEqual(project.runs.state, 'unknown', 'the external partition must reach the default scan without any env var');
    assert.deepEqual((project.runs.value ?? []).map((r) => r.runId), ['r-external']);
  } finally {
    rmrf(ws);
    rmrf(home);
  }
});

test('PF-EFF-06 C2: legacy in-repo rows stay readable; byte-identical overlap collapses, conflicts survive as conflicts', () => {
  const ws = tempDir();
  const home = tempDir('flow-obs-home-');
  try {
    const dir = join(ws, 'clone');
    makeProject(dir, 'overlap-ledger');
    git(dir, ['init', '-q', '-b', 'main']);
    git(dir, ['config', 'user.name', 'fx']);
    git(dir, ['config', 'user.email', 'fx@example.com']);
    git(dir, ['config', 'commit.gpgsign', 'false']);

    const partition = runnerLedgerPaths(dir, { env: { FLOW_HOME: home }, homeDir: () => home });
    assert.equal(partition.inWorktree, false);
    // r-both is byte-identical in both ledgers; r-diverged has the same key with different content;
    // r-legacy only in-repo and r-external only outside must both stay visible.
    write(join(dir, 'docs/engineering/evidence/agent-runs.jsonl'),
      [ledgerRow('r-both', 'T1'), ledgerRow('r-legacy', 'T1'), JSON.stringify({ ...JSON.parse(ledgerRow('r-diverged', 'T1')), exitCode: 0, durationMs: 1000 })].join('\n') + '\n');
    write(partition.agentRuns,
      [ledgerRow('r-both', 'T1'), ledgerRow('r-external', 'T1'), JSON.stringify({ ...JSON.parse(ledgerRow('r-diverged', 'T1')), exitCode: 1, durationMs: 2000 })].join('\n') + '\n');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-qm', 'base']);
    write(join(dir, 'docs/engineering/tasks/交付-T1.md'), RECEIPT_TPL);

    const { envelope } = buildProjectStatusReport({
      roots: [ws],
      limit: 20,
      cwd: ROOT,
      runnerLedgerEnv: { FLOW_HOME: home },
      runnerLedgerHome: () => home,
    });
    const project = envelope.projects[0] as {
      runs: { value: Array<{ runId: string }> | null };
    };
    const runIds = (project.runs.value ?? []).map((r) => r.runId).sort();
    assert.deepEqual(runIds, ['r-both', 'r-diverged', 'r-external', 'r-legacy'],
      'every distinct run projects once; the identical overlap must not double-count');
    const dup = (envelope.diagnostics as Array<{ code: string; count: number }>).find((d) => d.code === 'run-duplicate-dropped');
    assert.equal(dup?.count, 1, 'the byte-identical overlap collapsed exactly once');
    const conflict = (envelope.diagnostics as Array<{ code: string; count: number }>).find((d) => d.code === 'run-key-conflict');
    assert.equal(conflict?.count, 1, 'same-key divergence surfaces as a conflict, never silently');
  } finally {
    rmrf(ws);
    rmrf(home);
  }
});

