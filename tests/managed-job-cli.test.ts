/**
 * PF-ROUTING-02B3 — managed CLI + job console wiring tests.
 *
 * Scope: the 02B3 whitelist only (src/cli.ts, src/commands/managed-job.ts,
 * src/core/job-dsh-transport.ts). Every CLI scenario runs REAL processes:
 * the published entry `node src/cli.ts …`, real temporary git repositories,
 * temporary FLOW_HOME and temporary ledger roots, real detached fake-executor
 * children (never a provider call, never ports 8787/8812 — red lines).
 *
 * M1 acceptance/compat/status-consistency · M2 three real ticket outcomes +
 * golden 12-scenario merged replay + revoked-attempt write loss ·
 * M3 fail-closed transport (real DSH stays BLOCKED; a nominated command
 * receiver proves only the protocol mechanics) · M4 races, restart recovery,
 * stop/drain, exactly-once · M6 residual closes (P2-1 real check-return,
 * P2-2 single version, P3-1 real tieSwap, P3-2 fsync sweep, P3-3 rowEventId).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ManagedLedger, jobStatus, replayScenarioMerged } from '../src/commands/managed-job.ts';
import { JobJournal } from '../src/core/job-journal.ts';
import { replayScenario } from '../src/core/managed-job.ts';
import { NOTICE_IDLE_MS, SUSPECTED_IDLE_MS, idleNoticeId } from '../src/core/attempt-observation.ts';
import { DshNotifyTransport, probeReceiver, resolveNomination } from '../src/core/job-dsh-transport.ts';

const here = dirnameOf(import.meta.url);
const repoRoot = join(here, '..');
const CLI = join(repoRoot, 'src/cli.ts');

function dirnameOf(url: string): string {
  return join(fileURLToPath(url), '..');
}

interface FixtureEventRow {
  seq: number;
  eventId: string;
  ts: string;
  type: string;
  attempt?: number;
  txId?: string;
  data?: Record<string, unknown>;
}

const FIXTURES = {
  events: JSON.parse(readFileSync(join(repoRoot, 'docs/engineering/plans/PF-ROUTING-02B0/events.json'), 'utf8')) as {
    sharedContext: Record<string, unknown>;
    scenarios: Array<{ id: string; runId: string; events: FixtureEventRow[] }>;
  },
  expected: JSON.parse(readFileSync(join(repoRoot, 'docs/engineering/plans/PF-ROUTING-02B0/expected.json'), 'utf8')) as {
    scenarios: Record<string, { finalRunState: string; counts: Record<string, number>; delivery: Record<string, unknown> }>;
  },
};

interface TestContext {
  after: (fn: () => void) => void;
}

function tempRoot(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), 'pf-02b3-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

interface Harness {
  root: string;
  repo: string;
  ledger: string;
  home: string;
  baseSha: string;
  scripts: Record<string, string>;
}

const RECEIPT_SNIPPET = `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const wt = process.env.PF_WORKTREE ?? process.cwd();
const taskId = process.env.PF_TASK_ID;
mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });
writeFileSync(join(wt, 'out.txt'), 'done\\n');
writeFileSync(process.env.PF_RECEIPT, [
  '---',
  'title: 交付-' + taskId,
  'doc_type: delivery_receipt',
  'status: DONE',
  'owner: fake-executor',
  'last_verified: 2026-12-04',
  'verified_against: ' + (process.env.PF_BASE_SHA ?? 'setup').slice(0, 12),
  '---',
  '',
  '# 交付-' + taskId,
  '',
  '## 一句话结果',
  '',
  '受管短工单 ' + taskId + ' 完成。',
  '',
  '## 变更文件',
  '',
  '- @B@out.txt@B@',
  '',
  '## 逐条判据',
  '',
  '| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |',
  '|---|---|---|---|---|---|',
  '| C1 | fake | 回执有效 | 有效 | node -e / 0 | 本回执 |',
  '',
  '## 验证证据',
  '',
  '红：缺回执 delivered=false exit 1；绿：本回执 delivered=true ok=true exit 0。',
  '',
  '## 未验证',
  '',
  '无',
  '',
  '## 自决记录',
  '',
  '无',
  '',
  '## 需要人工复核',
  '',
  '无',
  '',
  '## 需要决定',
  '',
  '无',
  '',
  '## 经验系统交付检查',
  '',
  '无新增',
  '',
  '## 本次发现',
  '',
  '无新增',
  '',
].join('\\n'));
`;

function makeHarness(t: TestContext): Harness {
  const root = tempRoot(t);
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  const ledger = join(root, 'ledger');
  const scripts = join(root, 'scripts');
  mkdirSync(home, { recursive: true });
  mkdirSync(repo, { recursive: true });
  mkdirSync(scripts, { recursive: true });
  git(repo, 'init', '--quiet', '-b', 'main');
  git(repo, 'config', 'user.name', '02b3-test');
  git(repo, 'config', 'user.email', '02b3@example.invalid');
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  writeFileSync(join(repo, '.flow.json'), `${JSON.stringify({ project: 'pf-02b3-test', kit: { path: join(root, 'kit'), version: '0' } })}\n`);
  writeFileSync(join(repo, 'base.txt'), 'base\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '--quiet', '-m', 'setup');
  const baseSha = git(repo, 'rev-parse', 'HEAD');

  const write = (name: string, body: string): string => {
    const path = join(scripts, name);
    writeFileSync(path, body.replaceAll('@B@', '`'));
    return path;
  };
  return {
    root,
    repo,
    ledger,
    home,
    baseSha,
    scripts: {
      ok: write('executor-ok.mjs', RECEIPT_SNIPPET),
      noop: write('executor-noop.mjs', 'process.exit(0);\n'),
      bad: write('executor-bad.mjs', `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const wt = process.env.PF_WORKTREE ?? process.cwd();
mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });
writeFileSync(join(wt, 'out.txt'), 'x\\n');
writeFileSync(process.env.PF_RECEIPT, ['---', 'title: wrong', 'doc_type: task', '---', '', '# wrong doc_type'].join('\\n'));
`),
      committed: write('executor-commit.mjs', `import { execFileSync } from 'node:child_process';
${RECEIPT_SNIPPET}
execFileSync('git', ['add', '-A'], { cwd: wt });
execFileSync('git', ['commit', '--quiet', '-m', 'attempt delivery'], { cwd: wt });
`),
      checkRed: write('executor-checkreturn-red.mjs', `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const wt = process.env.PF_WORKTREE ?? process.cwd();
const taskId = process.env.PF_TASK_ID;
mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });
writeFileSync(join(wt, 'out.txt'), 'done\\n');
// front matter valid; 逐条判据 missing → real check-return must report a content error
writeFileSync(process.env.PF_RECEIPT, [
  '---', 'title: 交付-' + taskId, 'doc_type: delivery_receipt', 'status: DONE',
  'owner: fake-executor', 'last_verified: 2026-12-04', 'verified_against: setup', '---',
  '', '# 交付-' + taskId, '', '## 一句话结果', '', '完成。', '',
  '## 变更文件', '', '- @B@out.txt@B@', '', '## 未验证', '', '无', '',
  '## 经验系统交付检查', '', '无新增',
].join('\\n'));
`),
      hang: write('executor-hang.mjs', 'setTimeout(() => process.exit(0), 3000);\n'),
      byAttempt: write('executor-attempt.mjs', `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const attempt = process.env.PF_ATTEMPT ?? '1';
if (attempt === '1') {
  setTimeout(() => process.exit(0), 2500);
} else {
  const wt = process.env.PF_WORKTREE ?? process.cwd();
  const taskId = process.env.PF_TASK_ID;
  mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });
  writeFileSync(join(wt, 'out.txt'), 'a2\\n');
  writeFileSync(process.env.PF_RECEIPT, [
    '---', 'title: 交付-' + taskId, 'doc_type: delivery_receipt', 'status: DONE',
    'owner: fake-executor', 'last_verified: 2026-12-04', 'verified_against: ' + (process.env.PF_BASE_SHA ?? 's').slice(0, 12), '---',
    '', '# 交付-' + taskId, '', '## 一句话结果', '', '替补完成。', '',
    '## 变更文件', '', '- @B@out.txt@B@', '',
    '## 逐条判据', '', '| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |', '|---|---|---|---|---|---|',
    '| C1 | a2 | 有效 | 有效 | node / 0 | 本回执 |', '',
    '## 验证证据', '', '红：a1 迟到产物隔离 exit 1；绿：a2 回执有效 exit 0。', '',
    '## 未验证', '', '无', '', '## 经验系统交付检查', '', '无新增',
  ].join('\\n'));
  setTimeout(() => process.exit(0), 250);
}
`),
      writeThenHang: write('executor-write-hang.mjs', RECEIPT_SNIPPET + 'setTimeout(() => process.exit(0), 3000);\n'),
      receiver: write('receiver.mjs', `import { mkdirSync, readFileSync, appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  const arg = process.argv.find((a) => String(a).startsWith('--dir=')) ?? '--dir=.';
  const dir = String(arg).slice(6);
  mkdirSync(dir, { recursive: true });
  const msg = JSON.parse(raw);
  const seenPath = join(dir, 'seen.json');
  let seen = [];
  try { seen = JSON.parse(readFileSync(seenPath, 'utf8')); } catch { seen = []; }
  const first = !seen.includes(msg.notificationEventId);
  if (first) seen.push(msg.notificationEventId);
  writeFileSync(seenPath, JSON.stringify(seen));
  appendFileSync(join(dir, 'processed.jsonl'), JSON.stringify({ eventId: msg.notificationEventId, processed: first, receivedAt: msg.deliveredAt ?? null }) + '\\n');
  if (process.env.RV_DROP_ACK === '1' && first) process.exit(0);
  process.stdout.write(JSON.stringify({ notificationEventId: msg.notificationEventId, receivedAt: new Date().toISOString().replace(/\\.\\d{3}Z$/, 'Z') }) + '\\n');
});
`),
      deadReceiver: write('receiver-down.mjs', 'process.stderr.write("receiver down (simulated disconnect)\\n");\nprocess.exit(1);\n'),
    },
  };
}

function git(dir: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).trim();
}

function writePackage(h: Harness, id: string, overrides: Record<string, unknown> = {}): string {
  const pkg = {
    id,
    title: `02b3 test ${id}`,
    role: 'builder',
    reviewer: 'lead',
    criteria: [{ id: 'C1', statement: 'a valid attempt-owned receipt exists' }],
    allowed_paths: ['docs/engineering/tasks/**', 'out.txt', 'late.txt', 'base.txt'],
    forbidden_paths: ['.flow.json'],
    estimate: {
      minutes: 1, extensionMinutes: 1, confidence: 'low', basis: 'test', source: 'package',
      primary: 'fake-1', fallback: ['fake-2'], calls: 1, tokens: null,
    },
    delivery: { requireCommit: false, checkReturn: false, base: 'HEAD' },
    doc_impact: { note: 'test' },
    ...overrides,
  };
  const rel = `docs/engineering/tasks/${id}.task.json`;
  writeFileSync(join(h.repo, rel), `${JSON.stringify(pkg, null, 2)}\n`);
  git(h.repo, 'add', rel);
  git(h.repo, 'commit', '--quiet', '-m', `pkg ${id}`);
  return rel;
}

function flow(
  h: Harness,
  args: string[],
  cwd = h.repo,
  opts?: { nodeArgs?: string[]; env?: NodeJS.ProcessEnv },
): {
  status: number | null;
  stdout: string;
  stderr: string;
  json: <T>() => T;
} {
  const result = spawnSync(process.execPath, [...(opts?.nodeArgs ?? []), CLI, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, FLOW_HOME: h.home, GIT_TERMINAL_PROMPT: '0', ...(opts?.env ?? {}) },
    timeout: 30_000,
  });
  return {
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
    json: <T,>() => JSON.parse(result.stdout) as T,
  };
}

function ledgerArgs(h: Harness): string[] {
  return ['--ledger-root', h.ledger];
}

function groupGone(pid: number, budgetMs: number): boolean {
  const start = Date.now();
  while (Date.now() - start < budgetMs) {
    try {
      process.kill(-pid, 0);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ESRCH') return true;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40);
  }
  return false;
}

function killGroup(pid: number): void {
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    // already gone
  }
}

function isoPlus(seconds: number): string {
  return new Date(Date.now() + seconds * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function readLedgerText(h: Harness): string {
  const projects = join(h.ledger, 'projects');
  if (!existsSync(projects)) return '';
  let out = '';
  for (const name of readdirSync(projects)) {
    const f = join(projects, name, 'events.jsonl');
    if (existsSync(f)) out += readFileSync(f, 'utf8');
  }
  return out;
}

function findWorktree(h: Harness, runId: string, attempt: number): string {
  let found = '';
  for (const line of readLedgerText(h).split('\n')) {
    if (line.trim() === '' || !line.includes('"type":"attempt_started"')) continue;
    const parsed = JSON.parse(line) as { runId: string; attempt?: number; payload?: { worktree?: string } };
    if (parsed.runId === runId && parsed.attempt === attempt && typeof parsed.payload?.worktree === 'string') found = parsed.payload.worktree;
  }
  assert.notEqual(found, '', 'attempt worktree must be persisted');
  return found;
}

// ---------------------------------------------------------------------------
// M1 — acceptance, compatibility, journal-consistency
// ---------------------------------------------------------------------------

test('M1 flow run --managed persists-first and returns immediately; status is a deterministic read of the journal', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M1');
  const m1Hold = join(h.root, 'scripts', 'executor-m1-hold.mjs');
  writeFileSync(m1Hold, 'setTimeout(() => process.exit(0), 15000);\n');
  let acceptedPid: number | null = null;
  t.after(() => {
    if (acceptedPid !== null) {
      killGroup(acceptedPid);
      groupGone(acceptedPid, 5000);
    }
  });
  const accept = flow(h, ['run', '--managed', '--task', pkg, '--cmd', `node ${m1Hold}`, ...ledgerArgs(h), '--json']);
  assert.equal(accept.status, 0, accept.stderr);
  const a = accept.json<{ ok: boolean; accepted: boolean; runId: string; jobId: string; state: string; launched: boolean; pid: number }>();
  acceptedPid = a.pid;
  assert.equal(a.ok, true);
  assert.equal(a.accepted, true);
  assert.equal(a.state, 'running');
  assert.match(a.jobId, /^JOB-/);
  // persist-first: the CLI has already returned, yet the journal holds the
  // acceptance AND the attempt rows before any exit could exist
  const text = readLedgerText(h);
  assert.ok(text.includes('"type":"job_submitted"'));
  assert.ok(text.includes('"type":"plan_frozen"'));
  assert.ok(text.includes('"type":"attempt_started"'));
  assert.ok(!text.includes('"type":"process_exit"'));
  // recovery cannot depend on the original CLI: that process is gone while the child still runs
  assert.equal(groupGone(a.pid, 80), false, 'child should outlive the accepting CLI process');

  const runEvents = text.split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as { runId: string; type: string; attempt?: number | null; ts: string })
    .filter((event) => event.runId === a.runId);
  const started = runEvents.find((event) => event.type === 'attempt_started' && event.attempt === 1);
  assert.ok(started, 'attempt_started event must exist');
  const latestEventMs = Math.max(...runEvents.map((event) => Date.parse(event.ts)));
  const activityEvents = runEvents.filter((event) => event.type === 'progress_reported' || event.type === 'attempt_checkpoint');
  assert.equal(activityEvents.length, 0, 'fresh hold run has no prior activity events');
  const baseActivityMs = Date.parse(started.ts);
  const fixedNowMs = latestEventMs + 1234;
  const fixedClockPreload = join(h.root, 'scripts', 'fixed-now-preload.mjs');
  writeFileSync(fixedClockPreload, [
    'const fixed = Number(process.env.PF_TEST_FIXED_NOW_MS);',
    "if (!Number.isFinite(fixed)) throw new Error('PF_TEST_FIXED_NOW_MS required');",
    'Date.now = () => fixed;',
    '',
  ].join('\n'));
  const clockOpts = { nodeArgs: ['--import', fixedClockPreload], env: { PF_TEST_FIXED_NOW_MS: String(fixedNowMs) } };
  const s1 = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json'], h.repo, clockOpts);
  const s2 = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json'], h.repo, clockOpts);
  assert.equal(s1.status, 0, s1.stderr);
  assert.equal(s2.status, 0, s2.stderr);
  assert.equal(s1.stdout, s2.stdout, 'status must be a pure function of persisted events at the same observed instant');
  const st = s1.json<{
    projectKey: string;
    state: string;
    stateVersion: number;
    versionSource: string;
    activePolls: number;
    attemptObservations: Array<{ attempt: number; idleSinceMs: number | null; suspectedIdle: boolean; notice: { eventId: string; state: string } | null }>;
    journal: { events: number; outboxPending: string[]; acksEffective: number };
  }>();
  assert.equal(st.state, 'running');
  assert.equal(st.versionSource, 'events');
  assert.equal(st.activePolls, 0);
  assert.equal(st.attemptObservations.length, 1);
  assert.equal(st.attemptObservations[0]!.idleSinceMs, fixedNowMs - baseActivityMs);
  assert.equal(st.attemptObservations[0]!.suspectedIdle, false);
  assert.equal(st.attemptObservations[0]!.notice, null);

  // Verify exact idle thresholds (30m and 60m, -1ms and exact) without modifying storage.
  const storageBefore = ledgerDigest(h.ledger);
  const expectedNoticeId = idleNoticeId(st.projectKey, a.runId, 1);
  const thresholds: Array<{ atMs: number; idleMs: number; suspected: boolean; notice: { eventId: string; state: 'due' } | null }> = [
    { atMs: baseActivityMs + SUSPECTED_IDLE_MS - 1, idleMs: SUSPECTED_IDLE_MS - 1, suspected: false, notice: null },
    { atMs: baseActivityMs + SUSPECTED_IDLE_MS, idleMs: SUSPECTED_IDLE_MS, suspected: true, notice: null },
    { atMs: baseActivityMs + NOTICE_IDLE_MS - 1, idleMs: NOTICE_IDLE_MS - 1, suspected: true, notice: null },
    { atMs: baseActivityMs + NOTICE_IDLE_MS, idleMs: NOTICE_IDLE_MS, suspected: true, notice: { eventId: expectedNoticeId, state: 'due' } },
  ];
  for (const tc of thresholds) {
    const obs = jobStatus({ runId: a.runId, ledgerRoot: h.ledger, observedAtMs: tc.atMs });
    assert.equal(obs.state, 'running');
    assert.equal(obs.stateVersion, st.stateVersion);
    assert.equal(obs.versionSource, 'events');
    assert.equal(obs.activePolls, 0);
    assert.equal(obs.journal.events, st.journal.events);
    assert.deepEqual(obs.journal.outboxPending, st.journal.outboxPending);
    assert.equal(obs.journal.acksEffective, st.journal.acksEffective);
    const row = obs.attemptObservations[0]!;
    assert.equal(row.idleSinceMs, tc.idleMs);
    assert.equal(row.suspectedIdle, tc.suspected);
    assert.deepEqual(row.notice, tc.notice);
  }
  assert.equal(ledgerDigest(h.ledger), storageBefore, 'status observations must not mutate events, outbox, or acks');

  killGroup(a.pid);
  assert.equal(groupGone(a.pid, 5000), true);
  acceptedPid = null;
  // a fresh process finalizes the killed attempt; nothing depends on the first CLI
  const rec = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(rec.status, 0, rec.stdout);
  const r = rec.json<{ state: string }>();
  assert.equal(r.state, 'needs_assignment');
});

test('M1 foreground behavior untouched: --dry-run never writes the job journal; --managed+--dry-run exits 2', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M1B');
  flow(h, ['run', '--managed', '--task', pkg, ...ledgerArgs(h), '--json']);
  const before = readLedgerText(h);
  const dry = flow(h, ['run', '--task', pkg, '--dry-run', '--json']);
  // no models.json in the temp repo → an input error is legitimate; either way: no journal write
  assert.ok(dry.status === 0 || dry.status === 2, `unexpected dry-run exit ${String(dry.status)}`);
  assert.equal(readLedgerText(h), before, 'foreground run must not touch the managed journal');
  const bad = flow(h, ['run', '--managed', '--dry-run', '--task', pkg, ...ledgerArgs(h), '--json']);
  assert.equal(bad.status, 2);
  assert.match(bad.stdout, /"ok":false/);
  assert.ok(!bad.stderr.includes('    at ') && !bad.stdout.includes('    at '), 'no stack traces');
});

test('M1 job list rebuilds runs from persisted events (fresh process, no memory)', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M1C');
  const a = flow(h, ['run', '--managed', '--task', pkg, ...ledgerArgs(h), '--json']).json<{ runId: string }>();
  const listed = flow(h, ['job', 'list', ...ledgerArgs(h), '--json']);
  assert.equal(listed.status, 0);
  const runs = listed.json<{ runs: Array<{ runId: string; taskId: string; state: string }> }>().runs;
  assert.equal(runs.length, 1);
  assert.equal(runs[0]!.runId, a.runId);
  assert.equal(runs[0]!.taskId, 'B3-M1C');
  assert.equal(runs[0]!.state, 'queued');
});

// ---------------------------------------------------------------------------
// PF-CONTRACT-01-FIX — the managed acceptance entry passes the dispatch seal
// ---------------------------------------------------------------------------

const sha256 = (bytes: Buffer | string): string => createHash('sha256').update(bytes).digest('hex');

/** Canonical JSON exactly as `src/core/contract-seal.ts` defines it (independent fixture writer). */
function canonical(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string'
    || (typeof value === 'number' && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const record = value as Record<string, unknown>;
  return '{' + Object.keys(record).sort().map((key) =>
    JSON.stringify(key) + ':' + canonical(record[key]),
  ).join(',') + '}';
}

/**
 * Commit a real sealed package into the harness repository. The seal lives
 * outside the repo, binds the task-package projection plus the gate/manifest
 * blobs, and the committed package carries the final pointer.
 */
function writeSealedPackage(h: Harness, id: string): { rel: string; sealPath: string; task: Record<string, unknown> } {
  writeFileSync(join(h.repo, 'gate.json'), `${JSON.stringify({ schemaVersion: 1 }, null, 2)}\n`);
  writeFileSync(join(h.repo, 'package.json'), `${JSON.stringify({ name: 'pf-managed-seal-fixture', private: true }, null, 2)}\n`);
  git(h.repo, 'add', 'gate.json', 'package.json');
  git(h.repo, 'commit', '--quiet', '-m', 'sealed fixture assets');

  const rel = `docs/engineering/tasks/${id}.task.json`;
  const sealPath = join(h.root, `${id}.seal.json`);
  const contract = {
    schema_version: 1,
    plan_version: 1,
    approval_ref: 'OWNER-SEAL-FIXTURE',
    seal_path: sealPath,
    seal_sha256: '0'.repeat(64),
    protected_paths: [] as string[],
    probe_ids: [] as string[],
  };
  const task: Record<string, unknown> = {
    id,
    title: `02b3 sealed test ${id}`,
    objective: 'exercise the managed dispatch-seal gate',
    role: 'builder',
    reviewer: 'lead',
    criteria: [{ id: 'C1', statement: 'a valid attempt-owned receipt exists' }],
    allowed_paths: ['docs/engineering/tasks/**', 'out.txt', 'late.txt', 'base.txt'],
    forbidden_paths: ['.flow.json'],
    estimate: {
      minutes: 1, extensionMinutes: 1, confidence: 'low', basis: 'test', source: 'package',
      primary: 'fake-1', fallback: ['fake-2'], calls: 1, tokens: null,
    },
    delivery: { requireCommit: false, checkReturn: false, base: 'HEAD' },
    doc_impact: { note: 'test' },
    dispatch_contract: contract,
  };
  const projection = (): string => {
    const { seal_sha256: _pointer, ...rest } = contract;
    return sha256(canonical({ ...task, dispatch_contract: rest }));
  };
  const seal = {
    schema_version: 1,
    task_id: id,
    plan_version: contract.plan_version,
    approval: { ref: contract.approval_ref, approver: 'owner', approved_at: '2026-12-05T00:00:00Z', scope: `${id} only` },
    criteria_sha256: sha256(canonical(task.criteria)),
    assets: [
      { role: 'task_package', path: rel, sha256: projection() },
      { role: 'gate', path: 'gate.json', sha256: sha256(readFileSync(join(h.repo, 'gate.json'))) },
      { role: 'package_manifest', path: 'package.json', sha256: sha256(readFileSync(join(h.repo, 'package.json'))) },
    ],
    probes: [] as unknown[],
  };
  const sealBytes = Buffer.from(`${JSON.stringify(seal, null, 2)}\n`);
  writeFileSync(sealPath, sealBytes);
  contract.seal_sha256 = sha256(sealBytes);
  writeFileSync(join(h.repo, rel), `${JSON.stringify(task, null, 2)}\n`);
  git(h.repo, 'add', rel);
  git(h.repo, 'commit', '--quiet', '-m', `sealed pkg ${id}`);
  return { rel, sealPath, task };
}

/** A short local executor whose only evidence is a sentinel file outside the repo. */
function sentinelExecutor(h: Harness, name: string): { cmd: string; sentinel: string } {
  const sentinel = join(h.root, `${name}.sentinel`);
  const script = join(h.root, `${name}.mjs`);
  writeFileSync(script, `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(sentinel)}, 'started');\n`);
  return { cmd: `${JSON.stringify(process.execPath)} ${JSON.stringify(script)}`, sentinel };
}

/** Poll for a file written by a detached child (no fixed sleep on the happy path). */
function waitForFile(path: string, budgetMs: number): boolean {
  const start = Date.now();
  while (Date.now() - start < budgetMs) {
    if (existsSync(path)) return true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
  }
  return existsSync(path);
}

/** Every regular file under the ledger root with its own digest; `<absent>` when nothing exists. */
function ledgerDigest(root: string): string {
  if (!existsSync(root)) return '<absent>';
  const rows: string[] = [];
  const entries = readdirSync(root, { recursive: true, encoding: 'utf8' }).map(String).sort();
  for (const rel of entries) {
    const absolute = join(root, rel);
    if (statSync(absolute).isFile()) rows.push(`${rel.split('\\').join('/')}:${sha256(readFileSync(absolute))}`);
  }
  return rows.join('\n');
}

test('PF-CONTRACT-01-FIX C1: a committed sealed package whose plan_version diverges is rejected by dispatch and run --managed with no ledger side effect', (t) => {
  const h = makeHarness(t);
  const sealed = writeSealedPackage(h, 'B3-SEAL-DIVERGED');
  const tampered = structuredClone(sealed.task);
  (tampered.dispatch_contract as Record<string, unknown>).plan_version = 2;
  writeFileSync(join(h.repo, sealed.rel), `${JSON.stringify(tampered, null, 2)}\n`);
  git(h.repo, 'add', sealed.rel);
  git(h.repo, 'commit', '--quiet', '-m', 'diverged sealed pkg');

  // A pre-existing ledger proves the failed intake leaves it byte-unchanged.
  const legacy = writePackage(h, 'B3-SEAL-LEGACY');
  const accepted = flow(h, ['run', '--managed', '--task', legacy, ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stderr);
  const before = ledgerDigest(h.ledger);
  assert.notEqual(before, '<absent>');

  const out = join(h.root, 'prompt.md');
  const dispatch = flow(h, ['dispatch', '--task', sealed.rel, `--out=${out}`]);
  assert.equal(dispatch.status, 2, dispatch.stderr);
  assert.equal(dispatch.stdout, '');
  assert.match(dispatch.stderr, /plan_version/);
  assert.equal(existsSync(out), false);

  const { cmd, sentinel } = sentinelExecutor(h, 'seal-diverged');
  const managed = flow(h, ['run', '--managed', '--task', sealed.rel, '--cmd', cmd, ...ledgerArgs(h), '--json']);
  assert.equal(managed.status, 2, managed.stderr);
  const body = managed.json<{ ok: boolean; error: { code: string; message: string } }>();
  assert.equal(body.ok, false);
  assert.equal(body.error.code, 'input');
  assert.match(body.error.message, /plan_version/);
  assert.equal(existsSync(sentinel), false, 'a rejected managed request must not start an executor');
  assert.equal(ledgerDigest(h.ledger), before, 'a rejected managed request must leave the ledger byte-unchanged (no new run state, no journal event)');
  assert.ok(!readLedgerText(h).includes('"taskId":"B3-SEAL-DIVERGED"'));
  assert.ok(!managed.stderr.includes('internal error') && !managed.stdout.includes('internal error'));
});

test('PF-CONTRACT-01-FIX C2: a valid sealed package is accepted (with launch); an unsealed legacy package keeps acceptance', (t) => {
  const h = makeHarness(t);
  const sealed = writeSealedPackage(h, 'B3-SEAL-VALID');
  const { cmd, sentinel } = sentinelExecutor(h, 'seal-valid');
  const accept = flow(h, ['run', '--managed', '--task', sealed.rel, '--cmd', cmd, ...ledgerArgs(h), '--json']);
  assert.equal(accept.status, 0, accept.stderr);
  const a = accept.json<{ ok: boolean; accepted: boolean; launched: boolean; state: string }>();
  assert.equal(a.ok, true);
  assert.equal(a.accepted, true);
  assert.equal(a.launched, true);
  assert.equal(a.state, 'running');
  assert.equal(waitForFile(sentinel, 5000), true, 'the accepted sealed package must still launch the executor');
  const journal = readLedgerText(h);
  for (const type of ['job_submitted', 'plan_frozen', 'attempt_started']) {
    assert.ok(journal.includes(`"type":"${type}"`), `journal must record ${type}`);
  }

  const legacy = writePackage(h, 'B3-SEAL-LEGACY-OK');
  const legacyAccept = flow(h, ['run', '--managed', '--task', legacy, ...ledgerArgs(h), '--json']);
  assert.equal(legacyAccept.status, 0, legacyAccept.stderr);
  const l = legacyAccept.json<{ ok: boolean; accepted: boolean; launched: boolean; state: string }>();
  assert.equal(l.ok, true);
  assert.equal(l.accepted, true);
  assert.equal(l.launched, false);
  assert.equal(l.state, 'queued');
});

test('PF-CONTRACT-01-FIX C3: verification consumes the committed bytes before any state directory and fails as ManagedJobInputError/exit 2', (t) => {
  const h = makeHarness(t);
  const sealed = writeSealedPackage(h, 'B3-SEAL-BYTES');
  const taskPath = join(h.repo, sealed.rel);
  const committed = readFileSync(taskPath);
  // Semantically identical JSON with one extra trailing newline: only the original
  // worktree bytes can differ from the committed HEAD blob.
  writeFileSync(taskPath, Buffer.concat([committed, Buffer.from('\n')]));
  assert.equal(ledgerDigest(h.ledger), '<absent>');

  const { cmd, sentinel } = sentinelExecutor(h, 'seal-bytes');
  const managed = flow(h, ['run', '--managed', '--task', sealed.rel, '--cmd', cmd, ...ledgerArgs(h), '--json']);
  assert.equal(managed.status, 2, managed.stderr);
  const body = managed.json<{ ok: boolean; error: { code: string; message: string } }>();
  assert.equal(body.ok, false);
  assert.equal(body.error.code, 'input', 'seal rejection must be a ManagedJobInputError, not an internal error');
  assert.match(body.error.message, /worktree bytes differ/);
  assert.equal(existsSync(sentinel), false);
  assert.equal(ledgerDigest(h.ledger), '<absent>', 'no ledger root may be created before verification');
  assert.equal(existsSync(join(h.ledger, 'runs')), false);

  const out = join(h.root, 'prompt.md');
  const dispatch = flow(h, ['dispatch', '--task', sealed.rel, `--out=${out}`]);
  assert.equal(dispatch.status, 2, dispatch.stderr);
  assert.match(dispatch.stderr, /worktree bytes differ/);
  assert.equal(existsSync(out), false);

  // Restored committed bytes prove the same package is otherwise acceptable.
  writeFileSync(taskPath, committed);
  const restored = flow(h, ['run', '--managed', '--task', sealed.rel, ...ledgerArgs(h), '--json']);
  assert.equal(restored.status, 0, restored.stderr);
  assert.equal(restored.json<{ accepted: boolean }>().accepted, true);
});

// ---------------------------------------------------------------------------
// M2 — the three real ticket outcomes + golden replay + write-token loss
// ---------------------------------------------------------------------------

test('M2 real executor success ticket: succeeded, one terminal notification, repeats decide nothing', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M2OK');
  const a = flow(h, ['run', '--managed', '--task', pkg, '--cmd', `node ${h.scripts.ok}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);
  const rec = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(rec.status, 0);
  const r = rec.json<{ state: string; decided: string[]; notifications: Array<{ status: string }> }>();
  assert.equal(r.state, 'succeeded');
  assert.ok(r.decided.includes('succeeded:a1'));
  assert.equal(r.notifications[0]!.status, 'blocked', 'no named receiver → blocked, never faked');
  for (let i = 0; i < 2; i += 1) {
    const again = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ decided: string[]; state: string }>();
    assert.equal(again.state, 'succeeded');
    assert.deepEqual(again.decided.filter((d) => d.startsWith('succeeded')), [], 'exactly-once: repeat pass decides nothing');
  }
  const st = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{
    counts: Record<string, number>;
    delivery: Record<string, unknown>;
    notifications: Array<{ kind: string }>;
  }>();
  assert.equal(st.counts.launches, 1);
  assert.equal(st.counts.terminalNotifications, 1);
  assert.equal(st.delivery.delivered, true);
  assert.equal(st.delivery.ok, true);
  assert.equal(st.notifications[0]!.kind, 'terminal');
});

test('M2 exit 0 without a receipt never delivers: missing_receipt parks with an intervention record', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M2MISS');
  const a = flow(h, ['run', '--managed', '--task', pkg, '--cmd', `node ${h.scripts.noop}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);
  const r = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ state: string; decided: string[] }>();
  assert.equal(r.state, 'needs_assignment');
  assert.ok(r.decided.includes('park:delivery_failed:missing_receipt'), JSON.stringify(r.decided));
  const st = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{
    delivery: { delivered: boolean; ok: boolean; failure: string };
    needsAssignmentReason: string;
    notifications: Array<{ kind: string; outboxPending: boolean }>;
    counts: Record<string, number>;
  }>();
  assert.equal(st.delivery.delivered, false);
  assert.equal(st.delivery.failure, 'missing_receipt');
  assert.equal(st.needsAssignmentReason, 'delivery_failed:missing_receipt');
  assert.equal(st.notifications[0]!.kind, 'intervention');
  assert.equal(st.notifications[0]!.outboxPending, true, 'the intervention notice stays pending until a real receiver is named');
  assert.equal(st.counts.terminalNotifications, 1);
});

test('M2 needs-intervention via invalid receipt parks delivery_failed:invalid_receipt', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M2BAD');
  const a = flow(h, ['run', '--managed', '--task', pkg, '--cmd', `node ${h.scripts.bad}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);
  const r = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ decided: string[]; state: string }>();
  assert.ok(r.decided.includes('park:delivery_failed:invalid_receipt'), JSON.stringify(r.decided));
  assert.equal(r.state, 'needs_assignment');
});

test('M2 requireCommit: committed attempt delivers; silent attempt misses with missing_commit', (t) => {
  const h = makeHarness(t);
  const pkgCommit = writePackage(h, 'B3-M2C1', { delivery: { requireCommit: true, checkReturn: false, base: 'HEAD' } });
  const a1 = flow(h, ['run', '--managed', '--task', pkgCommit, '--cmd', `node ${h.scripts.committed}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a1.pid, 5000), true);
  const r1 = flow(h, ['job', 'recover', '--run', a1.runId, ...ledgerArgs(h), '--json']).json<{ state: string }>();
  assert.equal(r1.state, 'succeeded');

  const pkgSilent = writePackage(h, 'B3-M2C2', { delivery: { requireCommit: true, checkReturn: false, base: 'HEAD' } });
  const a2 = flow(h, ['run', '--managed', '--task', pkgSilent, '--cmd', `node ${h.scripts.ok}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a2.pid, 5000), true);
  const r2 = flow(h, ['job', 'recover', '--run', a2.runId, ...ledgerArgs(h), '--json']).json<{ decided: string[] }>();
  assert.ok(r2.decided.includes('park:delivery_failed:missing_commit'), JSON.stringify(r2.decided));
});

test('M2 golden replay — all 12 frozen scenarios match expected.json field by field through the merged stack', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pf-02b3-golden-'));
  try {
    for (const scenario of FIXTURES.events.scenarios) {
      const ledger = new ManagedLedger(dir, String(FIXTURES.events.sharedContext.projectKey));
      const rows = scenario.events.map((e) => ({
        seq: e.seq,
        eventId: e.eventId,
        ts: e.ts,
        type: e.type,
        ...(e.attempt !== undefined ? { attempt: e.attempt } : {}),
        ...(e.txId !== undefined ? { txId: e.txId } : {}),
        runId: scenario.runId,
        data: e.data ?? {},
      }));
      const { reducer, observed } = replayScenarioMerged(ledger, rows);
      const p = reducer.project();
      const exp = FIXTURES.expected.scenarios[scenario.id]!;
      assert.equal(String(p.state), exp.finalRunState, `${scenario.id} finalRunState`);
      for (const [key, want] of Object.entries(exp.counts)) {
        const got = key === 'outboxDeliveries' || key === 'acks' || key === 'duplicateEventsIgnored'
          ? observed[key]
          : (p.counts as unknown as Record<string, number>)[key];
        assert.equal(got, want, `${scenario.id} counts.${key}`);
      }
      for (const [key, want] of Object.entries(exp.delivery)) {
        assert.equal((p.delivery as unknown as Record<string, unknown>)[key], want, `${scenario.id} delivery.${key}`);
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('M2 takeover: revoked attempt 1 loses write power; late artifacts quarantine without touching attribution', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M2TAKE');
  const a = flow(h, ['run', '--managed', '--task', pkg, '--cmd', `node ${h.scripts.byAttempt}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  // virtual now past a1's soft deadline while it is still alive (no progress → takeover, not extension)
  const r1 = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--now', isoPlus(70), '--json']);
  assert.equal(r1.status, 0, r1.stdout);
  const p1 = r1.json<{ decided: string[]; launches: Array<{ attempt: number; pid: number }> }>();
  assert.ok(p1.decided.some((d) => d.startsWith('soft@')), JSON.stringify(p1.decided));
  assert.ok(p1.decided.some((d) => d.startsWith('handoff:a2')), JSON.stringify(p1.decided));
  assert.equal(p1.launches.length, 1);
  const st1 = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ tokens: Array<{ attempt: number; state: string; frozen: boolean }> }>();
  const a1tok = st1.tokens.find((tok) => tok.attempt === 1);
  assert.equal(a1tok!.state, 'revoked');
  assert.equal(a1tok!.frozen, true);
  // the revoked attempt's world writes late into its frozen tree
  writeFileSync(join(findWorktree(h, a.runId, 1), 'late.txt'), 'written after revocation\n');
  assert.equal(groupGone(p1.launches[0]!.pid, 8000), true, 'replacement executor should finish');
  const r2 = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(r2.status, 0, r2.stdout);
  const st = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{
    state: string;
    counts: Record<string, number>;
    delivery: Record<string, unknown>;
    admission: { extensionQuotaLeft: number };
  }>();
  assert.equal(st.state, 'succeeded', 'attempt 2 delivers');
  assert.equal(st.counts.launches, 2);
  assert.equal(st.counts.outerDispatches, 2);
  assert.equal(st.delivery.deliveredByAttempt, 2, 'attribution stays with the live writeToken holder');
  assert.equal(st.delivery.delivered, true);
  assert.equal(st.admission.extensionQuotaLeft, 1, 'handoff consumed a dispatch, never the extension');
  assert.equal(st.counts.quarantined, 1, 'the late old-attempt output is isolated once');
  const again = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ quarantined: string[] }>();
  assert.deepEqual(again.quarantined, [], 'no double quarantine on repeat passes');
});

// ---------------------------------------------------------------------------
// M3 — DSH transport: fail-closed without a named receiver; protocol mechanics
// ---------------------------------------------------------------------------

function completedRun(h: Harness, id: string): string {
  const pkg = writePackage(h, id);
  const a = flow(h, ['run', '--managed', '--task', pkg, '--cmd', `node ${h.scripts.ok}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);
  const r = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ state: string }>();
  assert.equal(r.state, 'succeeded');
  return a.runId;
}

test('M3 with no named receiver the closure is BLOCKED: nothing delivered, nothing faked, record stays pending', (t) => {
  const h = makeHarness(t);
  const runId = completedRun(h, 'B3-M3BLOCK');
  const notify = flow(h, ['job', 'notify', '--run', runId, ...ledgerArgs(h), '--json']);
  assert.equal(notify.status, 1, 'blocked is a failure, never a success');
  const n = notify.json<{ status: string; results: Array<{ status: string; detail: string }>; activePolls: number }>();
  assert.equal(n.status, 'blocked');
  assert.match(n.results[0]!.detail, /receiver was named/, n.results[0]!.detail);
  assert.equal(n.activePolls, 0);
  const st = flow(h, ['job', 'status', '--run', runId, ...ledgerArgs(h), '--json']).json<{
    journal: { outboxPending: string[] };
    notifications: Array<{ state: string }>;
  }>();
  assert.equal(st.journal.outboxPending.length, 1, 'the record stays pending in the outbox');
  assert.equal(st.notifications[0]!.state, 'pending');
  assert.equal(probeReceiver(resolveNomination(undefined, {})).available, false);
  const transport = new DshNotifyTransport(h.ledger, 'pk', null);
  assert.equal(transport.activePolls, 0);
});

test('M3 protocol receiver: receive → same-eventId ACK; disconnect keeps in_flight; reconnect redelivers once', (t) => {
  const h = makeHarness(t);
  const rv = join(h.root, 'receiver');
  const run1 = completedRun(h, 'B3-M3R1');
  const ok1 = flow(h, ['job', 'notify', '--run', run1, ...ledgerArgs(h), '--receiver-cmd', `node ${h.scripts.receiver} --dir=${rv}`, '--json']);
  assert.equal(ok1.status, 0, ok1.stdout);
  assert.equal(ok1.json<{ status: string }>().status, 'acked');
  const st1 = flow(h, ['job', 'status', '--run', run1, ...ledgerArgs(h), '--json']).json<{
    journal: { outboxPending: string[]; acksEffective: number };
    notifications: Array<{ state: string }>;
    counts: Record<string, number>;
  }>();
  assert.equal(st1.journal.outboxPending.length, 0);
  assert.equal(st1.journal.acksEffective, 1);
  assert.equal(st1.notifications[0]!.state, 'acked');
  assert.equal(st1.counts.outboxDeliveries, 1);

  // run 2: receiver down on the first attempt → in_flight; reconnect reuses the SAME eventId
  const run2 = completedRun(h, 'B3-M3R2');
  const down = flow(h, ['job', 'notify', '--run', run2, ...ledgerArgs(h), '--receiver-cmd', `node ${h.scripts.deadReceiver}`, '--json']);
  assert.equal(down.json<{ status: string }>().status, 'failed');
  const st2 = flow(h, ['job', 'status', '--run', run2, ...ledgerArgs(h), '--json']).json<{
    notifications: Array<{ state: string; eventId: string }>;
  }>();
  assert.equal(st2.notifications[0]!.state, 'in_flight');
  const eventIdAfterDown = st2.notifications[0]!.eventId;
  const up = flow(h, ['job', 'notify', '--run', run2, ...ledgerArgs(h), '--receiver-cmd', `node ${h.scripts.receiver} --dir=${rv}`, '--json']);
  assert.equal(up.json<{ status: string }>().status, 'acked');
  const st3 = flow(h, ['job', 'status', '--run', run2, ...ledgerArgs(h), '--json']).json<{
    notifications: Array<{ state: string; eventId: string }>;
    counts: Record<string, number>;
  }>();
  assert.equal(st3.notifications[0]!.state, 'acked');
  assert.equal(st3.notifications[0]!.eventId, eventIdAfterDown, 'redelivery reused the same eventId');
  assert.equal(st3.counts.outboxDeliveries, 2, 'two delivery attempts, still one notification record');
  assert.equal(st3.counts.terminalNotifications, 1);
  // receiver-side dedup: each eventId processed exactly once across both runs
  const processed = readFileSync(join(rv, 'processed.jsonl'), 'utf8').trim().split('\n');
  const firsts = processed.filter((line) => line.includes('"processed":true'));
  assert.equal(new Set(firsts.map((line) => (JSON.parse(line) as { eventId: string }).eventId)).size, firsts.length);
});

test('M3 the wiring schedules nothing: no timer/poll in transport or command layer', () => {
  const src = readFileSync(join(repoRoot, 'src/core/job-dsh-transport.ts'), 'utf8');
  const wiring = readFileSync(join(repoRoot, 'src/commands/managed-job.ts'), 'utf8');
  assert.ok(!/setInterval/.test(src), 'transport must not schedule anything');
  assert.ok(!/setInterval/.test(wiring), 'managed-job wiring must not poll on a timer');
});

// ---------------------------------------------------------------------------
// M4 — races, restart recovery, stop/drain
// ---------------------------------------------------------------------------

test('M4 exit at the soft-deadline instant: verification wins with superseded_by_exit, one terminal', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M4TIE');
  const accept = flow(h, ['run', '--managed', '--task', pkg, '--cmd', `node ${h.scripts.ok}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number; softDeadline: string }>();
  assert.equal(groupGone(accept.pid, 5000), true);
  const r = flow(h, ['job', 'recover', '--run', accept.runId, ...ledgerArgs(h), '--now', accept.softDeadline, '--json']);
  assert.equal(r.status, 0, r.stdout);
  const res = r.json<{ state: string; decided: string[] }>();
  assert.equal(res.state, 'succeeded');
  assert.ok(res.decided.some((d) => d.includes('superseded_by_exit')), JSON.stringify(res.decided));
  assert.ok(res.decided.some((d) => d.startsWith('succeeded')), JSON.stringify(res.decided));
  const st = flow(h, ['job', 'status', '--run', accept.runId, ...ledgerArgs(h), '--json']).json<{ counts: Record<string, number> }>();
  assert.equal(st.counts.deadlineDecisions, 1, 'the reached deadline got exactly one decision');
  assert.equal(st.counts.terminalNotifications, 1);
});

test('M4 restart recovery: CLI died mid-flight; a fresh pass never relaunches and drains the killed child', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-M4RESTART');
  const a = flow(h, ['run', '--managed', '--task', pkg, '--cmd', `node ${h.scripts.writeThenHang}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  const st1 = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ state: string; counts: Record<string, number> }>();
  assert.equal(st1.state, 'running');
  assert.equal(st1.counts.launches, 1);
  // recover with the child alive and no deadline due must be a no-op decision-wise
  const mid = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ decided: string[]; state: string }>();
  assert.deepEqual(mid.decided, []);
  killGroup(a.pid);
  assert.equal(groupGone(a.pid, 5000), true);
  const r = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ state: string; decided: string[] }>();
  assert.equal(r.state, 'succeeded', 'products written before the kill verify normally');
  assert.ok(r.decided.includes('succeeded:a1'));
  const st2 = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ counts: Record<string, number> }>();
  assert.equal(st2.counts.launches, 1, 'recovery must never relaunch the old process');
  assert.match(readLedgerText(h), /"recovered":true/);
});

test('M4 stop closes intake (rollback point); --drain finishes or freezes in-flight; resume reopens', (t) => {
  const h = makeHarness(t);
  const pkgHang = writePackage(h, 'B3-M4DRAIN');
  const a = flow(h, ['run', '--managed', '--task', pkgHang, '--cmd', `node ${h.scripts.hang}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  const stop = flow(h, ['job', 'stop', '--drain', '--max-wait', '4500', ...ledgerArgs(h), '--json']);
  assert.equal(stop.status, 0, stop.stdout);
  const s = stop.json<{ accepting: boolean; drained: Array<{ state: string }> }>();
  assert.equal(s.accepting, false);
  assert.equal(s.drained.length, 1);
  assert.ok(['succeeded', 'needs_assignment', 'cancelled'].includes(s.drained[0]!.state), JSON.stringify(s.drained));
  assert.equal(groupGone(a.pid, 5000), true, 'drain must not leave the in-flight group running');
  const pkg2 = writePackage(h, 'B3-M4STOP');
  const refused = flow(h, ['run', '--managed', '--task', pkg2, ...ledgerArgs(h), '--json']);
  assert.equal(refused.status, 1);
  assert.match(refused.stdout, /intake_closed|intake is closed/);
  assert.equal(flow(h, ['job', 'resume', ...ledgerArgs(h), '--json']).status, 0);
  assert.equal(flow(h, ['run', '--managed', '--task', pkg2, ...ledgerArgs(h), '--json']).status, 0);
});

// ---------------------------------------------------------------------------
// M6 — residual closes
// ---------------------------------------------------------------------------

test('M6 P2-1 real check-return: content errors park verification_failed; compliant receipts succeed', (t) => {
  const h = makeHarness(t);
  const redPkg = writePackage(h, 'B3-P21R', { delivery: { requireCommit: false, checkReturn: true, base: 'HEAD' } });
  const red = flow(h, ['run', '--managed', '--task', redPkg, '--cmd', `node ${h.scripts.checkRed}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  assert.equal(groupGone(red.pid, 5000), true);
  const rRed = flow(h, ['job', 'recover', '--run', red.runId, ...ledgerArgs(h), '--json']).json<{ decided: string[] }>();
  assert.ok(rRed.decided.includes('park:delivery_failed:verification_failed'), JSON.stringify(rRed.decided));
  const stRed = flow(h, ['job', 'status', '--run', red.runId, ...ledgerArgs(h), '--json']).json<{ delivery: Record<string, unknown> }>();
  assert.equal(stRed.delivery.delivered, true, 'products were filed, verification failed');
  assert.equal(stRed.delivery.ok, false);
  assert.equal(stRed.delivery.failure, 'verification_failed');

  const greenPkg = writePackage(h, 'B3-P21G', { delivery: { requireCommit: false, checkReturn: true, base: 'HEAD' } });
  const green = flow(h, ['run', '--managed', '--task', greenPkg, '--cmd', `node ${h.scripts.ok}`, ...ledgerArgs(h), '--json']).json<{ runId: string; pid: number }>();
  assert.equal(groupGone(green.pid, 5000), true);
  const rGreen = flow(h, ['job', 'recover', '--run', green.runId, ...ledgerArgs(h), '--json']).json<{ state: string }>();
  assert.equal(rGreen.state, 'succeeded', 'the REAL check-return success path, not the stub');
  assert.match(readLedgerText(h), /"checkReturn":"0\/\d+"/, 'delivery_verified carries the real errors/warnings summary');
});

test('M6 P2-2 one externally readable version: observations never advance the CAS run version', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'B3-P22');
  const a = flow(h, ['run', '--managed', '--task', pkg, ...ledgerArgs(h), '--json']).json<{ runId: string }>();
  flow(h, ['job', 'start', '--run', a.runId, '--cmd', `node ${h.scripts.hang}`, ...ledgerArgs(h), '--json']);
  const st = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ stateVersion: number }>();
  assert.equal(st.stateVersion, 2, 'accept +1, attempt_started +1, observations +0');
  flow(h, ['job', 'progress', '--run', a.runId, '--seq', '1', '--kind', 'test_phase', ...ledgerArgs(h), '--json']);
  const st2 = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ stateVersion: number }>();
  assert.equal(st2.stateVersion, st.stateVersion, 'pure observations keep the version');
  let maxVersion = 0;
  for (const line of readLedgerText(h).split('\n')) {
    if (line.trim() === '') continue;
    const parsed = JSON.parse(line) as { runId: string; stateVersionAfter?: number | null };
    if (parsed.runId === a.runId && typeof parsed.stateVersionAfter === 'number') maxVersion = Math.max(maxVersion, parsed.stateVersionAfter);
  }
  assert.equal(maxVersion, st2.stateVersion, 'the event-derived runVersion IS the only version (no second counter)');
  const st3 = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']).json<{ state: string }>();
  if (st3.state === 'running') killGroup(findPidInLedger(h, a.runId));
});

function findPidInLedger(h: Harness, runId: string): number {
  let pid = -1;
  for (const line of readLedgerText(h).split('\n')) {
    if (!line.includes('"type":"attempt_process_observed"') || !line.includes(`"runId":"${runId}"`)) continue;
    const parsed = JSON.parse(line) as { payload?: { pid?: number } };
    if (typeof parsed.payload?.pid === 'number') pid = parsed.payload.pid;
  }
  return pid;
}

test('M6 P3-1 tieSwap is a REAL swap: exchanging the same-instant input order projects identically', () => {
  const scenario = FIXTURES.events.scenarios.find((s) => s.id === 'S4')!;
  const ctx = {
    runId: scenario.runId,
    taskId: String(FIXTURES.events.sharedContext.taskId),
    projectKey: String(FIXTURES.events.sharedContext.projectKey),
    minutes: 30,
    extensionMinutes: 15,
    setupSha: 'syn-setup',
  };
  const toRows = () => scenario.events.map((e) => ({
    seq: e.seq,
    eventId: e.eventId,
    ts: e.ts,
    type: e.type,
    ...(e.attempt !== undefined ? { attempt: e.attempt } : {}),
    ...(e.txId !== undefined ? { txId: e.txId } : {}),
    data: e.data ?? {},
  }));
  const base = toRows();
  const exit = base.find((e) => e.type === 'process_exit');
  const sameInstant = base.filter((e) => e.ts === exit?.ts);
  assert.ok(sameInstant.length >= 2, 'S4 must contain a same-instant pair');
  // real swap: rotate the seq values among the same-timestamp rows
  const seqs = sameInstant.map((e) => e.seq);
  const rotated = [...seqs.slice(1), seqs[0]!];
  const swapped = base.map((e) => {
    const idx = sameInstant.indexOf(e);
    return idx === -1 ? e : { ...e, seq: rotated[idx]! };
  });
  assert.notDeepEqual(sameInstant, swapped.filter((e) => e.ts === exit!.ts), 'the swap must actually reorder the instant');
  const plain = (p: ReturnType<typeof replayScenario>) => JSON.stringify({
    state: p.state,
    counts: p.counts,
    delivery: p.delivery,
    decisions: p.decisions.map((d) => ({ key: d.key, result: d.result })),
    notifications: p.notifications.map((n) => ({ eventId: n.eventId, kind: n.kind, state: n.state })),
  });
  const a = plain(replayScenario(base, ctx));
  const b = plain(replayScenario(swapped, ctx));
  assert.equal(a, b, 'tieSwap: the projection must not depend on the input order of one instant');
  const parsed = JSON.parse(a) as { decisions: Array<{ result: string }> };
  assert.ok(parsed.decisions.some((d) => d.result === 'superseded_by_exit'), 'the recorded decision is 先验交 (superseded_by_exit)');
});

test('M6 P3-2 fsync sweep covers WAL/outbox/projection on every mutating call; crash markers repair', (t) => {
  const dir = tempRoot(t);
  const ledger = new ManagedLedger(dir, 'pk-fsync');
  assert.equal(ledger.fsyncCount, 0);
  ledger.commitState('RUN-F', 'TX-A', [{ eventId: 'EV-F1', ts: '2026-01-05T00:00:00Z', type: 'job_submitted', data: {} }]);
  const afterAccept = ledger.fsyncCount;
  assert.ok(afterAccept > 0, 'accept sweep must fsync events + projections');
  ledger.appendEvents('RUN-F', [{ eventId: 'EV-F2', ts: '2026-01-05T00:00:10Z', type: 'plan_frozen', data: { chain: ['x'], minutes: 30, extensionMinutes: 15 } }]);
  assert.ok(ledger.fsyncCount > afterAccept, 'append sweep must fsync again');
  // crash exactly after the commit point: rows durable, outbox missing → sweep + recover rebuild it
  const journal = JobJournal.open(dir, 'pk-fsync-crash');
  journal.init();
  assert.throws(() => journal.commitTransition({
    runId: 'RUN-C',
    expectedStateVersion: 0,
    txId: 'TX-C',
    crashAfter: 'committed',
    events: [
      { eventId: 'EV-C1', ts: '2026-01-05T00:00:00Z', runId: 'RUN-C', type: 'terminal_recorded', payload: { finalState: 'succeeded' } },
      { eventId: 'EV-C2', ts: '2026-01-05T00:00:00Z', runId: 'RUN-C', type: 'notification_enqueued', payload: { notificationEventId: 'EV-C-N' } },
    ],
    notification: { rowEventId: 'EV-C2', notificationEventId: 'EV-C-N', ts: '2026-01-05T00:00:00Z', kind: 'terminal', payload: { notificationEventId: 'EV-C-N' } },
  }), /Simulated crash/);
  const crashLedger = new ManagedLedger(dir, 'pk-fsync-crash');
  crashLedger.recoverJournal();
  assert.ok(crashLedger.fsyncCount > 0, 'the repair sweep fsyncs after recover');
  assert.equal(crashLedger.outboxRecords().length, 1, 'committed marker → outbox rebuilt exactly once');
});

test('M6 P3-3 rowEventId has wiring semantics: it must name the notification_enqueued row of the same tx', (t) => {
  const dir = tempRoot(t);
  const ledger = new ManagedLedger(dir, 'pk-rowev');
  ledger.commitState('RUN-R', 'TX-ACCEPT', [{ eventId: 'EV-R1', ts: '2026-01-05T00:00:00Z', type: 'job_submitted', data: {} }]);
  ledger.commitState('RUN-R', 'TX-R', [
    { eventId: 'EV-R2', ts: '2026-01-05T00:01:00Z', type: 'terminal_recorded', txId: 'TX-R', data: { finalState: 'cancelled' } },
    { eventId: 'EV-R3', ts: '2026-01-05T00:01:00Z', type: 'notification_enqueued', txId: 'TX-R', data: { notificationEventId: 'EV-R-N', kind: 'terminal' } },
  ]);
  const record = ledger.outboxRecords().find((r) => r.notificationEventId === 'EV-R-N');
  assert.ok(record !== undefined);
  assert.equal(record!.txId, 'TX-R', 'the outbox record binds to the terminal tx through the named row');
  const rows = ledger.runEvents('RUN-R').filter((e) => e.type === 'notification_enqueued');
  assert.equal(rows[0]!.eventId, 'EV-R3');
  assert.throws(
    () => ledger.commitState('RUN-R2', 'TX-BAD', [
      { eventId: 'EV-BAD1', ts: '2026-01-05T00:00:00Z', type: 'terminal_recorded', txId: 'TX-BAD', data: { finalState: 'cancelled' } },
      { eventId: 'EV-BAD2', ts: '2026-01-05T00:00:00Z', type: 'notification_enqueued', txId: 'TX-BAD', data: {} },
    ]),
    /notificationEventId/,
  );
});

// ---------------------------------------------------------------------------
// negative / contract surfaces
// ---------------------------------------------------------------------------

test('CLI negatives: unknown run, missing --run, unknown subcommand, bad package → exit 2 without stack', (t) => {
  const h = makeHarness(t);
  const unknown = flow(h, ['job', 'status', '--run', '11111111-2222-3333-4444-555555555555', ...ledgerArgs(h), '--json']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stdout, /"ok":false/);
  assert.ok(!unknown.stderr.includes('    at '), unknown.stderr);
  assert.equal(flow(h, ['job', 'status', ...ledgerArgs(h), '--json']).status, 2);
  assert.equal(flow(h, ['job', 'wat', '--json']).status, 2);
  assert.equal(flow(h, ['run', '--managed', '--task', 'missing.task.json', '--json']).status, 2);
  const badpkg = join(h.repo, 'bad.task.json');
  writeFileSync(badpkg, '{ not json');
  assert.equal(flow(h, ['run', '--managed', '--task', badpkg, ...ledgerArgs(h), '--json']).status, 2);
});

test('default ledger root resolves under FLOW_HOME (never inside the repository)', (t) => {
  const h = makeHarness(t);
  const moduleUrl = new URL('../src/commands/managed-job.ts', import.meta.url).href;
  const probe = spawnSync(process.execPath, ['-e', `import(${JSON.stringify(moduleUrl)}).then((m) => process.stdout.write(m.defaultLedgerRoot()))`], {
    encoding: 'utf8',
    env: { ...process.env, FLOW_HOME: h.home },
  });
  assert.equal(probe.status, 0, probe.stderr);
  assert.equal(probe.stdout.trim(), join(h.home, 'job-ledger'));
});
