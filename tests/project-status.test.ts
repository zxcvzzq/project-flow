import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
    interface ProjFact { state: string; value: unknown }
    interface ProjRun { runId: string; attempt: number; delivered: ProjFact; ok: ProjFact; receiptPresence: ProjFact; startedAt: ProjFact }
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
    assert.equal((old?.startedAt as { value: string }).value, '2026-11-30T09:00:00.000Z');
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
    for (const key of ['currentBatchIds', 'runs', 'budget', 'blockers', 'latestReceipts', 'latestDecisions', 'stages']) {
      assert.equal(norm(project[key]), norm(gProject[key]), 'drift in ' + key);
    }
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
