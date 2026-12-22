/**
 * PF-RUN-BUDGET-02 — offline managed-run explicit budget gate lifecycle tests.
 *
 * Every scenario uses temporary directories, temporary initialized budget
 * ledgers and local fake executors only: no provider/network call, no real
 * budget approval. Ledger state is only read through the accepted gate.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import {
  existsSync,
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
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { runBudgetInit, runBudgetReserve, runBudgetSettle, runBudgetStatus } from '../src/core/budget-gate.ts';
import type { BudgetState } from '../src/core/budget-gate.ts';
import { ManagedLedger, launchAttempt } from '../src/commands/managed-job.ts';
import type { ManagedRunPlan } from '../src/commands/managed-job.ts';
import { runBudgetRequestId } from '../src/core/run-budget.ts';

const here = join(fileURLToPath(import.meta.url), '..');
const CLI = join(here, '..', 'src', 'cli.ts');

interface Harness {
  root: string;
  home: string;
  repo: string;
  jobLedger: string;
  budgetLedger: string;
  scripts: Record<string, string>;
  baseSha: string;
}

interface CliRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

const RECEIPT_BODY = [
  "const wt = process.env.PF_WORKTREE ?? process.cwd();",
  "const taskId = process.env.PF_TASK_ID;",
  "mkdirSync(dirname(process.env.PF_RECEIPT), { recursive: true });",
  "writeFileSync(join(wt, 'out.txt'), 'done');",
  "writeFileSync(process.env.PF_RECEIPT, [",
  "  '---',",
  "  'title: 交付-' + taskId,",
  "  'doc_type: delivery_receipt',",
  "  'status: DONE',",
  "  'owner: fake-executor',",
  "  'last_verified: 2026-12-04',",
  "  'verified_against: ' + (process.env.PF_BASE_SHA ?? 'setup').slice(0, 12),",
  "  '---',",
  "  '',",
  "  '# 交付-' + taskId,",
  "  '',",
  "  '## 一句话结果',",
  "  '',",
  "  '受管短工单完成。',",
  "  '',",
  "  '## 变更文件',",
  "  '',",
  "  '- out.txt',",
  "  '',",
  "  '## 逐条判据',",
  "  '',",
  "  '| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |',",
  "  '|---|---|---|---|---|---|',",
  "  '| C1 | fake | 回执有效 | 有效 | node -e / 0 | 本回执 |',",
  "  '',",
  "  '## 验证证据',",
  "  '',",
  "  '红：缺回执 exit 1；绿：本回执 exit 0。',",
  "  '',",
  "  '## 未验证',",
  "  '', '无',",
  "  '', '## 自决记录', '', '无',",
  "  '', '## 需要人工复核', '', '无',",
  "  '', '## 需要决定', '', '无',",
  "  '', '## 经验系统交付检查', '', '无新增',",
  "  '', '## 本次发现', '', '无新增',",
  "  '',",
  "].join('\\n'));",
].join('\n');

const RECEIPT_SCRIPT = [
  "import { mkdirSync, writeFileSync } from 'node:fs';",
  "import { dirname, join } from 'node:path';",
  RECEIPT_BODY,
].join('\n');

function git(dir: string, ...args: string[]): string {
  return execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  }).trim();
}

function makeHarness(t: { after: (fn: () => void) => void }): Harness {
  const root = mkdtempSync(join(tmpdir(), 'pf-run-budget-02-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  const scripts = join(root, 'scripts');
  const jobLedger = join(root, 'job-ledger');
  const budgetLedger = join(root, 'budget.jsonl');
  mkdirSync(home, { recursive: true });
  mkdirSync(repo, { recursive: true });
  mkdirSync(scripts, { recursive: true });
  git(repo, 'init', '--quiet', '-b', 'main');
  git(repo, 'config', 'user.name', 'budget-test');
  git(repo, 'config', 'user.email', 'budget-test@example.invalid');
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  writeFileSync(join(repo, '.flow.json'), JSON.stringify({ project: 'pf-run-budget-02-test', kit: { path: join(root, 'kit'), version: '0' } }) + '\n');
  writeFileSync(join(repo, 'base.txt'), 'base\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '--quiet', '-m', 'setup');
  const baseSha = git(repo, 'rev-parse', 'HEAD');
  const write = (name: string, body: string): string => {
    const path = join(scripts, name);
    writeFileSync(path, body);
    return path;
  };
  const byAttemptQuota = [
    "import { mkdirSync, writeFileSync } from 'node:fs';",
    "import { dirname, join } from 'node:path';",
    "const attempt = process.env.PF_ATTEMPT ?? '1';",
    "if (attempt === '1') {",
    "  process.stdout.write('429 too many requests');",
    "  process.exit(0);",
    "}",
    RECEIPT_BODY,
    "process.exit(0);",
  ].join('\n');
  const byAttemptTimeout = [
    "import { mkdirSync, writeFileSync } from 'node:fs';",
    "import { dirname, join } from 'node:path';",
    "const attempt = process.env.PF_ATTEMPT ?? '1';",
    "if (attempt === '1') {",
    "  setTimeout(() => process.exit(0), 30000);",
    "} else {",
    RECEIPT_BODY,
    "  process.exit(0);",
    "}",
  ].join('\n');
  return {
    root,
    home,
    repo,
    jobLedger,
    budgetLedger,
    baseSha,
    scripts: {
      ok: write('executor-ok.mjs', RECEIPT_SCRIPT),
      noop: write('executor-noop.mjs', 'process.exit(0);\n'),
      auth: write('executor-auth.mjs', "process.stderr.write('not logged in'); process.exit(0);\n"),
      quotaHandoff: write('executor-quota-handoff.mjs', byAttemptQuota),
      timeoutHandoff: write('executor-timeout-handoff.mjs', byAttemptTimeout),
      hang: write('executor-hang.mjs', 'setTimeout(() => process.exit(0), 30000);\n'),
    },
  };
}

function writePackage(h: Harness, id: string, overrides: Record<string, unknown> = {}): string {
  const pkg = {
    id,
    title: 'budget test ' + id,
    role: 'builder',
    reviewer: 'lead',
    criteria: [{ id: 'C1', statement: 'a valid attempt-owned receipt exists' }],
    allowed_paths: ['docs/engineering/tasks/**', 'out.txt', 'base.txt'],
    forbidden_paths: ['.flow.json'],
    estimate: {
      minutes: 1,
      extensionMinutes: 1,
      confidence: 'low',
      basis: 'test',
      source: 'package',
      primary: 'fake-1',
      fallback: ['fake-2'],
      calls: 1,
      tokens: null,
    },
    delivery: { requireCommit: false, checkReturn: false, base: 'HEAD' },
    doc_impact: { note: 'test' },
    ...overrides,
  };
  const rel = 'docs/engineering/tasks/' + id + '.task.json';
  writeFileSync(join(h.repo, rel), JSON.stringify(pkg, null, 2) + '\n');
  git(h.repo, 'add', rel);
  git(h.repo, 'commit', '--quiet', '-m', 'pkg ' + id);
  return rel;
}

function flow(h: Harness, args: string[], opts?: { env?: NodeJS.ProcessEnv }): CliRun & { json: <T>() => T } {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    cwd: h.repo,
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
  return ['--ledger-root', h.jobLedger];
}

function budgetArgs(h: Harness): string[] {
  return ['--budget-ledger', h.budgetLedger, '--budget-approval-ref', 'APR-1'];
}

function initBudgetLedger(
  ledger: string,
  options: Partial<{ approvalRef: string; unit: string; totalCap: number; perRequestCap: number }> = {},
): void {
  const outcome = runBudgetInit({
    ledger,
    approvalRef: options.approvalRef ?? 'APR-1',
    unit: options.unit ?? 'tokens',
    totalCap: String(options.totalCap ?? 100),
    perRequestCap: String(options.perRequestCap ?? 50),
  });
  assert.equal(outcome.exitCode, 0, JSON.stringify(outcome.body));
}

function budgetState(ledger: string): BudgetState {
  const outcome = runBudgetStatus(ledger);
  assert.equal(outcome.exitCode, 0, JSON.stringify(outcome.body));
  const state = outcome.body.state;
  assert.ok(state);
  return state;
}

function readLedgerLines(ledger: string): Array<Record<string, unknown>> {
  return readFileSync(ledger, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function journalEvents(
  h: Harness,
  runId?: string,
): Array<{ type: string; runId: string; attempt?: number | null; ts: string; payload?: Record<string, unknown> }> {
  const projects = join(h.jobLedger, 'projects');
  if (!existsSync(projects)) return [];
  const out: Array<{ type: string; runId: string; attempt?: number | null; ts: string; payload?: Record<string, unknown> }> = [];
  for (const name of readdirSync(projects)) {
    const file = join(projects, name, 'events.jsonl');
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (line.trim() === '') continue;
      const parsed = JSON.parse(line) as { type: string; runId: string; attempt?: number | null; ts: string; payload?: Record<string, unknown> };
      if (runId !== undefined && parsed.runId !== runId) continue;
      out.push(parsed);
    }
  }
  return out;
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

function makeSentinelScript(h: Harness, name: string): { cmd: string; sentinel: string } {
  const sentinel = join(h.root, name + '.spawned');
  const script = join(h.root, name + '.mjs');
  writeFileSync(script, "import { writeFileSync } from 'node:fs';\nwriteFileSync(" + JSON.stringify(sentinel) + ", 'x');\n");
  return { cmd: 'node ' + script, sentinel };
}

function assertNoStack(run: CliRun): void {
  assert.doesNotMatch(run.stderr, /^\s+at /m, 'no stack trace may be printed');
}

function assertInputRejected(h: Harness, run: CliRun, sentinel: string, ledger: string, before: string | null): void {
  assert.equal(run.status, 2, run.stdout + '\n' + run.stderr);
  const error = (JSON.parse(run.stdout) as { error: { code: string; message: string } }).error;
  assert.equal(error.code, 'input');
  assertNoStack(run);
  assert.equal(existsSync(sentinel), false);
  assert.equal(existsSync(h.jobLedger), false, 'no journal/stateDir/worktree may be created');
  if (before === null) assert.equal(existsSync(ledger), false, 'a missing ledger must not be initialized');
  else assert.equal(readFileSync(ledger, 'utf8'), before, 'the budget ledger bytes must not change');
}

// ---------------------------------------------------------------------------
// C1 input validation (exit 2, stable code, no side effects at all)
// ---------------------------------------------------------------------------

test('C1 input: missing --budget-ledger exits 2 with BUDGET_OPTIONS_INCOMPLETE and no side effects', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const before = readFileSync(h.budgetLedger, 'utf8');
  const pkg = writePackage(h, 'RB-IN-MISSING-LEDGER');
  const sentinel = makeSentinelScript(h, 'missing-ledger');
  const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, '--budget-approval-ref=APR-1', ...ledgerArgs(h), '--json']);
  assertInputRejected(h, run, sentinel.sentinel, h.budgetLedger, before);
  assert.match(run.stdout, /BUDGET_OPTIONS_INCOMPLETE/);
});

test('C1 input: missing --budget-approval-ref exits 2 with BUDGET_OPTIONS_INCOMPLETE and no side effects', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const before = readFileSync(h.budgetLedger, 'utf8');
  const pkg = writePackage(h, 'RB-IN-MISSING-APPROVAL');
  const sentinel = makeSentinelScript(h, 'missing-approval');
  const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, '--budget-ledger=' + h.budgetLedger, ...ledgerArgs(h), '--json']);
  assertInputRejected(h, run, sentinel.sentinel, h.budgetLedger, before);
  assert.match(run.stdout, /BUDGET_OPTIONS_INCOMPLETE/);
});

test('C1 input: empty ledger path exits 2 with BUDGET_LEDGER_EMPTY and no side effects', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const before = readFileSync(h.budgetLedger, 'utf8');
  const pkg = writePackage(h, 'RB-IN-EMPTY-LEDGER');
  const sentinel = makeSentinelScript(h, 'empty-ledger');
  const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, '--budget-ledger=', '--budget-approval-ref=APR-1', ...ledgerArgs(h), '--json']);
  assertInputRejected(h, run, sentinel.sentinel, h.budgetLedger, before);
  assert.match(run.stdout, /BUDGET_LEDGER_EMPTY/);
});

test('C1 input: empty approval ref exits 2 with BUDGET_APPROVAL_REF_INVALID and no side effects', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const before = readFileSync(h.budgetLedger, 'utf8');
  const pkg = writePackage(h, 'RB-IN-EMPTY-APPROVAL');
  const sentinel = makeSentinelScript(h, 'empty-approval');
  const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, '--budget-ledger=' + h.budgetLedger, '--budget-approval-ref=', ...ledgerArgs(h), '--json']);
  assertInputRejected(h, run, sentinel.sentinel, h.budgetLedger, before);
  assert.match(run.stdout, /BUDGET_APPROVAL_REF_INVALID/);
});

test('C1 input: a missing ledger file exits 2 with LEDGER_NOT_FOUND and never initializes it', (t) => {
  const h = makeHarness(t);
  const pkg = writePackage(h, 'RB-IN-NO-LEDGER');
  const sentinel = makeSentinelScript(h, 'no-ledger');
  assert.equal(existsSync(h.budgetLedger), false);
  const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assertInputRejected(h, run, sentinel.sentinel, h.budgetLedger, null);
  assert.match(run.stdout, /LEDGER_NOT_FOUND/);
});

test('C1 input: a corrupt ledger exits 2 with the replay error code and unchanged bytes', (t) => {
  const h = makeHarness(t);
  writeFileSync(h.budgetLedger, 'not-a-ledger\n');
  const before = readFileSync(h.budgetLedger, 'utf8');
  const pkg = writePackage(h, 'RB-IN-CORRUPT');
  const sentinel = makeSentinelScript(h, 'corrupt');
  const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assertInputRejected(h, run, sentinel.sentinel, h.budgetLedger, before);
  assert.match(run.stdout, /replay|LEDGER_/i);
});

test('C1 input: an approvalRef mismatch exits 2 with APPROVAL_REF_MISMATCH and no side effects', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger, { approvalRef: 'APPROVED-A' });
  const before = readFileSync(h.budgetLedger, 'utf8');
  const pkg = writePackage(h, 'RB-IN-MISMATCH');
  const sentinel = makeSentinelScript(h, 'mismatch');
  const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, '--budget-ledger=' + h.budgetLedger, '--budget-approval-ref=APPROVED-B', ...ledgerArgs(h), '--json']);
  assertInputRejected(h, run, sentinel.sentinel, h.budgetLedger, before);
  assert.match(run.stdout, /APPROVAL_REF_MISMATCH/);
});

test('C1 legacy: managed without budget flags keeps its output shape and never reads a ledger', (t) => {
  const h = makeHarness(t);
  writeFileSync(h.budgetLedger, 'not-a-ledger-and-never-read');
  const pkg = writePackage(h, 'RB-LEGACY');
  const accept = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.ok, ...ledgerArgs(h), '--json']);
  assert.equal(accept.status, 0, accept.stdout + '\n' + accept.stderr);
  const a = accept.json<{ ok: boolean; accepted: boolean; runId: string; pid: number; state: string; budget?: unknown }>();
  assert.equal(a.ok, true);
  assert.equal('budget' in a, false);
  assert.equal(groupGone(a.pid, 5000), true);
  const recover = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recover.status, 0, recover.stdout + '\n' + recover.stderr);
  const r = recover.json<{ state: string; budget?: unknown }>();
  assert.equal(r.state, 'succeeded');
  assert.equal('budget' in r, false);
  const status = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(status.status, 0);
  const s = status.json<{ state: string; budget?: unknown }>();
  assert.equal(s.state, 'succeeded');
  assert.equal('budget' in s, false);
  assert.equal(readFileSync(h.budgetLedger, 'utf8'), 'not-a-ledger-and-never-read');
});

test('C1: managed keeps its old exclusions against dry-run/profile/policy/run-evidence/run-continue', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-EXCLUSIONS');
  const sentinel = makeSentinelScript(h, 'exclusions');
  const variants = [
    ['--dry-run'],
    ['--profile=probe'],
    ['--policy=shadow'],
    ['--run-evidence-root=' + join(h.root, 'ev'), '--run-evidence-label=lab'],
    ['--run-continue-state=' + join(h.root, 'state.json'), '--run-continue-observation=' + join(h.root, 'obs.json')],
  ];
  for (const extra of variants) {
    const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, ...budgetArgs(h), ...extra, ...ledgerArgs(h), '--json']);
    assert.equal(run.status, 2, extra.join(' ') + ': ' + run.stdout + '\n' + run.stderr);
    assert.equal(existsSync(sentinel.sentinel), false);
    assert.equal(existsSync(h.jobLedger), false);
  }
});

// ---------------------------------------------------------------------------
// C2/C3 accept --cmd reserve -> settle on recover; queued job start
// ---------------------------------------------------------------------------

test('C3: accept --cmd reserves before spawn and recover settles worst-case incomplete', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-ACCEPT-FIRST');
  const marker = join(h.root, 'probe.txt');
  const probe = join(h.root, 'probe.mjs');
  writeFileSync(probe, [
    "import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';",
    "import { dirname, join } from 'node:path';",
    "const ledgerText = readFileSync(" + JSON.stringify(h.budgetLedger) + ", 'utf8');",
    "const hasReserve = ledgerText.includes('\"type\":\"reserve\"') && ledgerText.includes(process.env.PF_RUN_ID ?? '__none__');",
    "writeFileSync(" + JSON.stringify(marker) + ", hasReserve ? 'reserved-before-spawn' : 'missing');",
    RECEIPT_BODY,
  ].join('\n'));
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + probe, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ ok: boolean; accepted: boolean; runId: string; state: string; pid: number; budget: { authority: string; attempts: Array<Record<string, unknown>>; error?: unknown } }>();
  assert.equal(a.ok, true);
  assert.equal(a.accepted, true);
  assert.equal(a.state, 'running');
  assert.equal(a.budget.authority, 'local-only');
  assert.equal(a.budget.attempts.length, 1);
  const requestId = runBudgetRequestId(a.runId, 1);
  const row = a.budget.attempts[0]!;
  assert.equal(row.attempt, 1);
  assert.equal(row.requestId, requestId);
  assert.equal(row.reserved, 50);
  assert.equal(row.charged, null);
  assert.equal(row.reason, null);
  assert.equal(row.exceeded, false);
  assert.equal('error' in row, false);
  const active = budgetState(h.budgetLedger);
  assert.equal(active.activeRequestId, requestId);
  assert.equal(active.activeReserved, 50);
  const started = journalEvents(h, a.runId).filter((event) => event.type === 'attempt_started');
  assert.equal(started.length, 1, 'reserve must precede the attempt_started row');
  assert.equal(groupGone(a.pid, 5000), true);
  assert.equal(readFileSync(marker, 'utf8'), 'reserved-before-spawn', 'the child must observe the reserve already in the ledger');

  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{ state: string; budget: { attempts: Array<Record<string, unknown>>; error?: unknown } }>();
  assert.equal(rec.state, 'succeeded');
  const settled = rec.budget.attempts[0]!;
  assert.equal(settled.requestId, requestId);
  assert.equal(settled.reserved, 50);
  assert.equal(settled.charged, 50, 'charged must equal the per-request cap');
  assert.equal(settled.reason, 'incomplete');
  assert.notEqual(settled.reason, 'complete-usage');
  assert.equal(settled.exceeded, false);
  const after = budgetState(h.budgetLedger);
  assert.equal(after.active, null);
  assert.equal(after.settlements.length, 1);
  assert.equal(after.settlements[0]!.requestId, requestId);
  assert.equal(after.settlements[0]!.charged, 50);
  assert.equal(after.settlements[0]!.reason, 'incomplete');
  assert.equal(after.spent, 50);

  const bytesAfterFirst = readFileSync(h.budgetLedger, 'utf8');
  const evCount = journalEvents(h, a.runId).length;
  const again = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(again.status, 0, again.stdout + '\n' + again.stderr);
  assert.equal(again.json<{ state: string }>().state, 'succeeded');
  assert.equal(readFileSync(h.budgetLedger, 'utf8'), bytesAfterFirst, 'repeated recover must not double-settle');
  assert.equal(journalEvents(h, a.runId).length, evCount, 'repeated recover decides nothing on a terminal run');

  const status = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(status.status, 0, status.stdout);
  const st = status.json<{ state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(st.state, 'succeeded');
  const shown = st.budget.attempts[0]!;
  for (const key of ['attempt', 'requestId', 'reserved', 'charged', 'reason', 'exceeded']) {
    assert.ok(key in shown, 'status budget attempt must expose ' + key);
  }
  assert.equal(shown.charged, 50);
  assert.equal(readFileSync(h.budgetLedger, 'utf8'), bytesAfterFirst, 'job status is read-only against the budget ledger');
});

test('C2: queued accept reserves nothing; job start reserves before launch and recover settles', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-QUEUED-START');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ ok: boolean; runId: string; state: string; budget: { attempts: unknown[] } }>();
  assert.equal(a.state, 'queued');
  assert.deepEqual(a.budget.attempts, []);
  assert.equal(budgetState(h.budgetLedger).active, null);
  assert.equal(readFileSync(h.budgetLedger, 'utf8').split('\n').filter((line) => line.trim() !== '').length, 1, 'queued accept appends nothing to the budget ledger');
  assert.equal(journalEvents(h, a.runId).filter((event) => event.type === 'attempt_started').length, 0);

  const started = flow(h, ['job', 'start', '--run', a.runId, '--cmd', 'node ' + h.scripts.ok, ...ledgerArgs(h), '--json']);
  assert.equal(started.status, 0, started.stdout + '\n' + started.stderr);
  const st = started.json<{ ok: boolean; attempt: number; pid: number; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(st.ok, true);
  assert.equal(st.attempt, 1);
  const requestId = runBudgetRequestId(a.runId, 1);
  assert.equal(budgetState(h.budgetLedger).activeRequestId, requestId);
  const row = st.budget.attempts[0]!;
  assert.equal(row.requestId, requestId);
  assert.equal(row.reserved, 50);
  assert.equal(row.charged, null);
  assert.equal(row.reason, null);
  assert.equal(row.exceeded, false);
  assert.equal(journalEvents(h, a.runId).filter((event) => event.type === 'attempt_started').length, 1);
  assert.equal(groupGone(st.pid, 5000), true);
  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{ state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(rec.state, 'succeeded');
  assert.equal(rec.budget.attempts[0]!.charged, 50);
  assert.equal(rec.budget.attempts[0]!.reason, 'incomplete');
  assert.equal(budgetState(h.budgetLedger).active, null);
});

// ---------------------------------------------------------------------------
// C2/C3 quota handoff and timeout takeover
// ---------------------------------------------------------------------------

test('C2/C3: quota handoff settles attempt 1 before reserving attempt 2', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-QUOTA-HANDOFF');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.quotaHandoff, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);

  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{ state: string; decided: string[]; launches: Array<{ attempt: number; pid: number }>; budget: { attempts: Array<Record<string, unknown>>; error?: unknown } }>();
  assert.ok(rec.decided.some((d) => d.startsWith('quota_handoff:a2')), JSON.stringify(rec.decided));
  assert.equal(rec.launches.length, 1);
  assert.equal(rec.launches[0]!.attempt, 2);
  assert.equal(rec.budget.error, undefined);
  assert.equal(rec.budget.attempts.length, 2);
  const a1 = rec.budget.attempts[0]!;
  const a2 = rec.budget.attempts[1]!;
  assert.equal(a1.requestId, runBudgetRequestId(a.runId, 1));
  assert.equal(a1.reserved, 50);
  assert.equal(a1.charged, 50);
  assert.equal(a1.reason, 'incomplete');
  assert.equal(a2.requestId, runBudgetRequestId(a.runId, 2));
  assert.equal(a2.reserved, 50);
  assert.equal(a2.charged, null);
  assert.equal(a2.reason, null);
  assert.equal(a2.exceeded, false);
  assert.equal(a2.error, undefined);
  const lines = readLedgerLines(h.budgetLedger).filter((line) => line.type === 'reserve' || line.type === 'settle');
  assert.deepEqual(
    lines.map((line) => line.type + ':' + String(line.requestId).split(':').pop()),
    ['reserve:1', 'settle:1', 'reserve:2'],
    'attempt 1 must settle before attempt 2 is reserved',
  );
  assert.equal(journalEvents(h, a.runId).filter((event) => event.type === 'attempt_started').length, 2);
  assert.equal(groupGone(rec.launches[0]!.pid, 8000), true);

  const final = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(final.status, 0, final.stdout + '\n' + final.stderr);
  const done = final.json<{ state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(done.state, 'succeeded');
  assert.equal(done.budget.attempts[1]!.charged, 50);
  assert.equal(done.budget.attempts[1]!.reason, 'incomplete');
  const state = budgetState(h.budgetLedger);
  assert.equal(state.active, null);
  assert.equal(state.settlements.length, 2);
  assert.equal(state.spent, 100);
});

test('C2: insufficient budget at quota handoff parks with the stable gate code and starts no attempt 2', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger, { totalCap: 60, perRequestCap: 50 });
  const pkg = writePackage(h, 'RB-QUOTA-INSUFFICIENT');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.quotaHandoff, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);

  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{
    state: string;
    decided: string[];
    launches: Array<{ attempt: number; pid: number }>;
    budget: { error?: { code: string }; attempts: Array<Record<string, unknown>> };
  }>();
  assert.equal(rec.state, 'needs_assignment');
  assert.equal(rec.launches.length, 0);
  assert.ok(rec.decided.includes('park:budget_reserve_rejected:INSUFFICIENT_REMAINING'), JSON.stringify(rec.decided));
  assert.equal(rec.budget.error?.code, 'INSUFFICIENT_REMAINING');
  const a1 = rec.budget.attempts[0]!;
  const a2 = rec.budget.attempts[1]!;
  assert.equal(a1.charged, 50);
  assert.equal(a1.reason, 'incomplete');
  assert.equal(a2.attempt, 2);
  assert.equal(a2.reserved, null);
  assert.equal(a2.charged, null);
  assert.equal(a2.reason, null);
  assert.equal(a2.exceeded, false);
  assert.equal((a2.error as { code: string }).code, 'INSUFFICIENT_REMAINING');

  const events = journalEvents(h, a.runId);
  assert.equal(events.filter((event) => event.type === 'attempt_started').length, 1, 'a rejected reserve must not record attempt_started');
  assert.equal(events.filter((event) => event.type === 'attempt_process_observed').length, 1, 'no second child was spawned');
  assert.equal(existsSync(join(h.jobLedger, 'runs', a.runId, 'worktrees', a.runId.slice(0, 8) + '-a2')), false, 'no second worktree was created');
  const status = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(status.status, 0);
  const st = status.json<{ state: string; needsAssignmentReason: string | null }>();
  assert.equal(st.state, 'needs_assignment');
  assert.equal(st.needsAssignmentReason, 'budget_reserve_rejected:INSUFFICIENT_REMAINING');

  const bytes = readFileSync(h.budgetLedger, 'utf8');
  const again = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(again.status, 0);
  assert.equal(again.json<{ state: string }>().state, 'needs_assignment');
  assert.equal(readFileSync(h.budgetLedger, 'utf8'), bytes, 'a parked handoff never retries or re-reserves');
  assert.equal(budgetState(h.budgetLedger).settlements.length, 1);
});

test('C2/C3: soft deadline takeover settles attempt 1 then reserves attempt 2', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-SOFT-TAKEOVER');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.timeoutHandoff, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  let nextPid: number | null = null;
  t.after(() => {
    killGroup(a.pid);
    if (nextPid !== null) killGroup(nextPid);
  });

  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--now', isoPlus(90), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{ state: string; decided: string[]; launches: Array<{ attempt: number; pid: number }>; budget: { attempts: Array<Record<string, unknown>>; error?: unknown } }>();
  assert.ok(rec.decided.some((d) => d.startsWith('soft@')), JSON.stringify(rec.decided));
  assert.ok(rec.decided.includes('handoff:a2'), JSON.stringify(rec.decided));
  assert.equal(rec.launches.length, 1);
  assert.equal(rec.launches[0]!.attempt, 2);
  nextPid = rec.launches[0]!.pid;
  assert.equal(rec.budget.error, undefined);
  const a1 = rec.budget.attempts[0]!;
  const a2 = rec.budget.attempts[1]!;
  assert.equal(a1.charged, 50);
  assert.equal(a1.reason, 'incomplete');
  assert.equal(a1.exceeded, false);
  assert.equal(a2.reserved, 50);
  assert.equal(a2.charged, null);
  assert.equal(a2.reason, null);
  assert.equal(groupGone(a.pid, 5000), true, 'the taken-over process group must be reaped');
  const lines = readLedgerLines(h.budgetLedger).filter((line) => line.type === 'reserve' || line.type === 'settle');
  assert.deepEqual(lines.map((line) => line.type + ':' + String(line.requestId).split(':').pop()), ['reserve:1', 'settle:1', 'reserve:2']);
  assert.equal(groupGone(nextPid, 8000), true);
  const final = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(final.status, 0, final.stdout + '\n' + final.stderr);
  const done = final.json<{ state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(done.state, 'succeeded');
  assert.equal(done.budget.attempts[1]!.charged, 50);
  assert.equal(done.budget.attempts[1]!.reason, 'incomplete');
  assert.equal(budgetState(h.budgetLedger).active, null);
});

test('C2/C3: hard deadline takeover settles attempt 1 then reserves attempt 2', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-HARD-TAKEOVER', {
    estimate: {
      minutes: 1,
      extensionMinutes: 10,
      confidence: 'low',
      basis: 'test',
      source: 'package',
      primary: 'fake-1',
      fallback: ['fake-2'],
      calls: 1,
      tokens: null,
    },
  });
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.timeoutHandoff, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number; softDeadline: string }>();
  let nextPid: number | null = null;
  t.after(() => {
    killGroup(a.pid);
    if (nextPid !== null) killGroup(nextPid);
  });

  const progress = flow(h, ['job', 'progress', '--run', a.runId, '--seq', '1', '--kind', 'test_phase', ...ledgerArgs(h), '--json']);
  assert.equal(progress.status, 0, progress.stdout + '\n' + progress.stderr);
  const ext = flow(h, ['job', 'recover', '--run', a.runId, '--now', isoPlus(65), ...ledgerArgs(h), '--json']);
  assert.equal(ext.status, 0, ext.stdout + '\n' + ext.stderr);
  const extended = ext.json<{ state: string; decided: string[]; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(extended.state, 'extended');
  assert.ok(extended.decided.includes('extension:once'), JSON.stringify(extended.decided));
  assert.equal(extended.budget.attempts[0]!.charged, null, 'extension keeps the same attempt active');
  assert.equal(extended.budget.attempts[0]!.reason, null);

  const recovered = flow(h, ['job', 'recover', '--run', a.runId, '--now', isoPlus(700), ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{ state: string; decided: string[]; launches: Array<{ attempt: number; pid: number }>; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.ok(rec.decided.some((d) => d.startsWith('hard@')), JSON.stringify(rec.decided));
  assert.ok(rec.decided.includes('handoff:a2'), JSON.stringify(rec.decided));
  assert.equal(rec.launches.length, 1);
  assert.equal(rec.launches[0]!.attempt, 2);
  nextPid = rec.launches[0]!.pid;
  assert.equal(rec.budget.attempts[0]!.charged, 50);
  assert.equal(rec.budget.attempts[0]!.reason, 'incomplete');
  assert.equal(rec.budget.attempts[1]!.reserved, 50);
  assert.equal(rec.budget.attempts[1]!.charged, null);
  assert.equal(groupGone(a.pid, 5000), true);
  const lines = readLedgerLines(h.budgetLedger).filter((line) => line.type === 'reserve' || line.type === 'settle');
  assert.deepEqual(lines.map((line) => line.type + ':' + String(line.requestId).split(':').pop()), ['reserve:1', 'settle:1', 'reserve:2']);
  assert.equal(groupGone(nextPid, 8000), true);
  const final = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(final.status, 0, final.stdout);
  const done = final.json<{ state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(done.state, 'succeeded');
  assert.equal(done.budget.attempts[1]!.charged, 50);
  assert.equal(done.budget.attempts[1]!.reason, 'incomplete');
  assert.equal(budgetState(h.budgetLedger).active, null);
});

// ---------------------------------------------------------------------------
// C3/C4 cancel and stop --drain settlement; exactly-once
// ---------------------------------------------------------------------------

test('C3/C4: job cancel settles the active attempt once; repeat cancel does not double-charge', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-CANCEL');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.hang, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  t.after(() => killGroup(a.pid));
  assert.equal(budgetState(h.budgetLedger).activeRequestId, runBudgetRequestId(a.runId, 1));

  const cancelled = flow(h, ['job', 'cancel', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(cancelled.status, 0, cancelled.stdout + '\n' + cancelled.stderr);
  const c = cancelled.json<{ ok: boolean; state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(c.state, 'cancelled');
  assert.equal(c.budget.attempts[0]!.requestId, runBudgetRequestId(a.runId, 1));
  assert.equal(c.budget.attempts[0]!.reserved, 50);
  assert.equal(c.budget.attempts[0]!.charged, 50);
  assert.equal(c.budget.attempts[0]!.reason, 'incomplete');
  assert.equal(c.budget.attempts[0]!.exceeded, false);
  assert.equal(groupGone(a.pid, 5000), true, 'cancel must reap the active process group');
  const state = budgetState(h.budgetLedger);
  assert.equal(state.active, null);
  assert.equal(state.settlements.length, 1);
  assert.equal(state.spent, 50);
  const bytes = readFileSync(h.budgetLedger, 'utf8');
  const evCount = journalEvents(h, a.runId).length;

  const again = flow(h, ['job', 'cancel', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(again.status, 0, again.stdout + '\n' + again.stderr);
  const c2 = again.json<{ state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(c2.state, 'cancelled');
  assert.equal(c2.budget.attempts[0]!.charged, 50);
  assert.equal(readFileSync(h.budgetLedger, 'utf8'), bytes, 'repeat cancel must not settle again');
  assert.equal(budgetState(h.budgetLedger).settlements.length, 1);
  assert.equal(journalEvents(h, a.runId).length, evCount, 'repeat cancel on terminal run decides nothing');
});

test('C3: job stop --drain freezes a running attempt, settles it worst-case and clears active', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-STOP-DRAIN');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.hang, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  t.after(() => killGroup(a.pid));

  const stopped = flow(h, ['job', 'stop', '--drain', '--max-wait', '150', ...ledgerArgs(h), '--json']);
  assert.equal(stopped.status, 0, stopped.stdout + '\n' + stopped.stderr);
  const s = stopped.json<{ ok: boolean; accepting: boolean; drained: Array<{ runId: string; state: string; budget: { attempts: Array<Record<string, unknown>> } }> }>();
  assert.equal(s.accepting, false);
  assert.equal(s.drained.length, 1);
  assert.equal(s.drained[0]!.runId, a.runId);
  assert.equal(s.drained[0]!.state, 'cancelled');
  const row = s.drained[0]!.budget.attempts[0]!;
  assert.equal(row.requestId, runBudgetRequestId(a.runId, 1));
  assert.equal(row.reserved, 50);
  assert.equal(row.charged, 50);
  assert.equal(row.reason, 'incomplete');
  assert.equal(row.exceeded, false);
  assert.equal(groupGone(a.pid, 5000), true);
  const state = budgetState(h.budgetLedger);
  assert.equal(state.active, null);
  assert.equal(state.settlements.length, 1);
  assert.equal(state.spent, 50);
  const status = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(status.status, 0);
  assert.equal(status.json<{ state: string }>().state, 'cancelled');
});

// ---------------------------------------------------------------------------
// C2/C4 failure after reserve, settle error, exceeded and active conflicts
// ---------------------------------------------------------------------------

test('C2/C4: a local launch failure after a successful reserve settles worst-case and clears active', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const runId = '11111111-2222-4333-8444-555555555555';
  const ledger = new ManagedLedger(h.jobLedger, 'budget-probe');
  const repoDir = join(h.root, 'not-a-git-repo');
  mkdirSync(repoDir, { recursive: true });
  const plan: ManagedRunPlan = {
    runId,
    taskId: 'RB-LOCAL-FAIL',
    projectKey: 'budget-probe',
    repoDir,
    setupSha: '0'.repeat(40),
    baseSha: '0'.repeat(40),
    chain: ['fake-1', 'fake-2'],
    minutes: 1,
    extensionMinutes: 1,
    totalBudgetMinutes: 10,
    receiptPath: 'docs/engineering/tasks/交付-RB-LOCAL-FAIL.md',
    allowedPaths: [],
    forbiddenPaths: [],
    requireCommit: false,
    checkReturn: false,
    criteriaIds: [],
    cmd: 'node does-not-matter.mjs',
    taskPackageRel: '',
    stateDir: join(h.jobLedger, 'runs', runId),
    budget: { ledger: h.budgetLedger, approvalRef: 'APR-1', unit: 'tokens' },
  };
  assert.throws(() => launchAttempt(ledger, plan, 1, new Date().toISOString()), /worktree/i);
  const state = budgetState(h.budgetLedger);
  assert.equal(state.active, null, 'the reservation must be settled to clear active');
  assert.equal(state.settlements.length, 1);
  const settlement = state.settlements[0]!;
  assert.equal(settlement.requestId, runBudgetRequestId(runId, 1));
  assert.equal(settlement.charged, 50);
  assert.equal(settlement.reason, 'incomplete');
  assert.equal(settlement.exceeded, false);
  assert.equal(journalEvents(h, runId).filter((event) => event.type === 'attempt_started').length, 0, 'no attempt_started may be recorded when the worktree failed');
  const reserveLines = readLedgerLines(h.budgetLedger).filter((line) => line.type === 'reserve');
  assert.equal(reserveLines.length, 1);
  assert.equal(reserveLines[0]!.requestId, runBudgetRequestId(runId, 1));
});

test('C3/C4: a settle failure blocks the succeeded terminal and the next candidate, parking with a stable code', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-SETTLE-FAIL');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.quotaHandoff, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);
  // Corrupt the budget ledger after reserve: settle must fail closed.
  writeFileSync(h.budgetLedger, readFileSync(h.budgetLedger, 'utf8') + 'not-json\n');
  const corruptBytes = readFileSync(h.budgetLedger, 'utf8');

  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{
    state: string;
    decided: string[];
    launches: Array<{ attempt: number; pid: number }>;
    budget: { error?: { code: string }; attempts: Array<Record<string, unknown>> };
  }>();
  assert.notEqual(rec.state, 'succeeded');
  assert.equal(rec.state, 'needs_assignment');
  assert.equal(rec.launches.length, 0, 'a settle failure must not continue to the next candidate');
  assert.ok(rec.decided.some((d) => d.startsWith('park:budget_settle_failed:')), JSON.stringify(rec.decided));
  assert.ok(rec.budget.error !== undefined);
  const issue = rec.budget.attempts[0]!.error as { code: string };
  assert.equal(issue.code, rec.budget.error!.code);
  const events = journalEvents(h, a.runId);
  assert.equal(events.filter((event) => event.type === 'attempt_started').length, 1, 'no attempt 2 may start');
  assert.equal(events.some((event) => event.type === 'terminal_recorded' && event.payload?.finalState === 'succeeded'), false, 'no succeeded terminal may be recorded');
  const status = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(status.status, 0);
  const st = status.json<{ state: string; needsAssignmentReason: string | null }>();
  assert.equal(st.state, 'needs_assignment');
  assert.ok((st.needsAssignmentReason ?? '').startsWith('budget_settle_failed:'), String(st.needsAssignmentReason));

  const evCount = events.length;
  const again = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(again.status, 0);
  assert.equal(again.json<{ state: string }>().state, 'needs_assignment');
  assert.equal(readFileSync(h.budgetLedger, 'utf8'), corruptBytes, 'the corrupted ledger is never repaired or rewritten');
  assert.equal(journalEvents(h, a.runId).length, evCount, 'a parked run is not decided again');
});

test('C4: an already exceeded ledger rejects the reservation before any job exists', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger, { totalCap: 100, perRequestCap: 50 });
  const prior = runBudgetReserve(h.budgetLedger, 'prior-exceeded-request');
  assert.equal(prior.exitCode, 0);
  const settle = runBudgetSettle({ ledger: h.budgetLedger, requestId: 'prior-exceeded-request', usage: '60', complete: true });
  assert.equal(settle.exitCode, 0, JSON.stringify(settle.body));
  assert.equal(budgetState(h.budgetLedger).exceeded, true);
  const before = readFileSync(h.budgetLedger, 'utf8');
  const pkg = writePackage(h, 'RB-EXCEEDED');
  const sentinel = makeSentinelScript(h, 'exceeded');
  const run = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', sentinel.cmd, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(run.status, 1, run.stdout + '\n' + run.stderr);
  const payload = JSON.parse(run.stdout) as {
    ok: boolean;
    error: { code: string; message: string };
    budget: { error?: { code: string }; attempts: Array<Record<string, unknown>> };
  };
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, 'conflict');
  assert.match(payload.error.message, /EXCEEDED/);
  assert.equal(payload.budget.error?.code, 'EXCEEDED');
  const row = payload.budget.attempts[0]!;
  assert.match(String(row.requestId), /^pf-budget:[0-9a-f-]+:attempt:1$/);
  assert.equal((row.error as { code: string }).code, 'EXCEEDED');
  assert.equal(row.charged, null);
  assert.equal(row.reserved, null);
  assert.equal(existsSync(h.jobLedger), false, 'rejected accept leaves no listable accepted job');
  assert.equal(existsSync(sentinel.sentinel), false);
  assert.equal(readFileSync(h.budgetLedger, 'utf8'), before, 'a rejected reserve writes nothing');
});

test('C4: an active reservation conflict on job start rejects before worktree/attempt_started/spawn', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-ACTIVE-START');
  const queued = flow(h, ['run', '--managed', '--task=' + pkg, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(queued.status, 0, queued.stdout + '\n' + queued.stderr);
  const a = queued.json<{ runId: string }>();
  assert.equal(runBudgetReserve(h.budgetLedger, 'someone-else-active').exitCode, 0);
  const before = readFileSync(h.budgetLedger, 'utf8');
  const sentinel = makeSentinelScript(h, 'active-start');
  const started = flow(h, ['job', 'start', '--run', a.runId, '--cmd', sentinel.cmd, ...ledgerArgs(h), '--json']);
  assert.equal(started.status, 1, started.stdout + '\n' + started.stderr);
  const payload = JSON.parse(started.stdout) as { ok: boolean; error: { code: string; message: string }; budget: { error?: { code: string } } };
  assert.equal(payload.ok, false);
  assert.match(payload.error.message, /ACTIVE_REQUEST_EXISTS/);
  assert.equal(payload.budget.error?.code, 'ACTIVE_REQUEST_EXISTS');
  const events = journalEvents(h, a.runId);
  assert.equal(events.filter((event) => event.type === 'attempt_started').length, 0);
  assert.equal(existsSync(sentinel.sentinel), false);
  assert.equal(readFileSync(h.budgetLedger, 'utf8'), before);
  const status = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(status.status, 0);
  assert.equal(status.json<{ state: string }>().state, 'queued');
});

// ---------------------------------------------------------------------------
// C3 honest usage: auth / delivery_failed / usage-like output
// ---------------------------------------------------------------------------

test('C3: an auth exit settles its reserved attempt once and never hands off', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-AUTH');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.auth, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);
  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{ state: string; launches: unknown[]; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(rec.state, 'stopped_auth');
  assert.equal(rec.launches.length, 0);
  assert.equal(rec.budget.attempts.length, 1);
  assert.equal(rec.budget.attempts[0]!.charged, 50);
  assert.equal(rec.budget.attempts[0]!.reason, 'incomplete');
  assert.equal(journalEvents(h, a.runId).filter((event) => event.type === 'attempt_started').length, 1);
  const state = budgetState(h.budgetLedger);
  assert.equal(state.active, null);
  assert.equal(state.settlements.length, 1);
});

test('C3: a delivery_failed outcome still settles the reserved attempt worst-case', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-DELIVERY-FAILED');
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + h.scripts.noop, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);
  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{ state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(rec.state, 'needs_assignment');
  assert.equal(rec.budget.attempts[0]!.charged, 50);
  assert.equal(rec.budget.attempts[0]!.reason, 'incomplete');
  const status = flow(h, ['job', 'status', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(status.status, 0);
  const st = status.json<{ needsAssignmentReason: string | null }>();
  assert.equal(st.needsAssignmentReason, 'delivery_failed:missing_receipt');
  const state = budgetState(h.budgetLedger);
  assert.equal(state.active, null);
  assert.equal(state.settlements.length, 1);
});

test('C3: usage-like stdout is never read as tokens; reason stays incomplete and charged equals perRequestCap', (t) => {
  const h = makeHarness(t);
  initBudgetLedger(h.budgetLedger);
  const pkg = writePackage(h, 'RB-NO-USAGE-GUESS');
  const script = join(h.root, 'usage-noise.mjs');
  writeFileSync(script, [
    "import { mkdirSync, writeFileSync } from 'node:fs';",
    "import { dirname, join } from 'node:path';",
    "process.stdout.write(JSON.stringify({ total_tokens: 1, input_tokens: 1, output_tokens: 0 }));",
    "process.stderr.write('elapsed 1s tokens=1');",
    RECEIPT_BODY,
    "process.exit(0);",
  ].join('\n'));
  const accepted = flow(h, ['run', '--managed', '--task=' + pkg, '--cmd', 'node ' + script, ...budgetArgs(h), ...ledgerArgs(h), '--json']);
  assert.equal(accepted.status, 0, accepted.stdout + '\n' + accepted.stderr);
  const a = accepted.json<{ runId: string; pid: number }>();
  assert.equal(groupGone(a.pid, 5000), true);
  const recovered = flow(h, ['job', 'recover', '--run', a.runId, ...ledgerArgs(h), '--json']);
  assert.equal(recovered.status, 0, recovered.stdout + '\n' + recovered.stderr);
  const rec = recovered.json<{ state: string; budget: { attempts: Array<Record<string, unknown>> } }>();
  assert.equal(rec.state, 'succeeded');
  const row = rec.budget.attempts[0]!;
  assert.equal(row.reserved, 50);
  assert.equal(row.charged, 50, 'a full worst-case per-request cap is charged, not the log-reported 1');
  assert.equal(row.reason, 'incomplete');
  assert.notEqual(row.reason, 'complete-usage');
  assert.equal(row.exceeded, false);
  const settlement = budgetState(h.budgetLedger).settlements[0]!;
  assert.equal(settlement.charged, 50);
  assert.equal(settlement.reason, 'incomplete');
  assert.equal(settlement.usage, null);
  assert.equal(settlement.complete, false);
});
