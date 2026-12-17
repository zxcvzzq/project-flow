#!/usr/bin/env node
/**
 * PF-RUN-FACTS-01 C1 positive fixture.
 * Builds a throwaway clone with two worktrees, runs `flow run` twice (one run with
 * two candidates: quota failure then success), reads the ordinary ledger back key by
 * key through the user CLI test entry point (`flow runs --json`), and checks that a
 * legacy v1 row stays readable and that durationMs equals the real endpoint difference.
 * Every temporary directory and FLOW_HOME lives under os.tmpdir() and is removed at exit.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');

function receipt() {
  return '---\ntitle: facts receipt\ndoc_type: delivery_receipt\n---\n\nbody\n';
}
function runCli(args, cwd, env) {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd, env });
  return { args, status: result.status, stdout: result.stdout, stderr: result.stderr };
}
function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
const checks = [];
function check(name, condition, detail) {
  checks.push({ name, ok: Boolean(condition), detail });
  if (!condition) throw new Error(`check failed: ${name}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`);
}

const base = mkdtempSync(join(tmpdir(), 'pf-run-facts-positive-'));
const home = mkdtempSync(join(tmpdir(), 'pf-run-facts-positive-home-'));
const cleanup = [];
try {
  const repo = join(base, 'repo');
  mkdirSync(join(repo, 'docs', 'engineering', 'tasks'), { recursive: true });
  writeFileSync(join(repo, '.flow.json'), JSON.stringify({ project: 'facts-demo', kit: { path: '/kit', version: 'v4.6' } }, null, 2) + '\n');
  writeFileSync(join(repo, 'models.json'), JSON.stringify({
    schemaVersion: 1,
    executors: {
      fake0: { command: [process.execPath, '-e', "process.stderr.write('usage limit reached\\n'); process.exit(1);"] },
      fake1: { command: [process.execPath, '-e', `process.stdout.write(${JSON.stringify(receipt())});`], receiptVia: 'stdout' },
    },
    models: { bead0: { executor: 'fake0', model: 'model-0' }, bead1: { executor: 'fake1', model: 'model-1' } },
    profiles: { probe: { prefer: ['bead0', 'bead1'] } },
    retry: { maxAttempts: 2 },
  }, null, 2) + '\n');
  const taskId = 'T-FACTS-POS';
  const taskPath = join(repo, 'docs', 'engineering', 'tasks', `${taskId}.task.json`);
  writeFileSync(taskPath, JSON.stringify({
    id: taskId, role: 'builder', objective: 'PF-RUN-FACTS-01 C1 fixture', criteria: [{ id: 'C1' }],
    allowed_paths: ['tests/**'], reviewer: 'lead',
  }, null, 2) + '\n');
  git(['init', '--quiet'], repo);
  git(['config', 'user.name', 'Test'], repo);
  git(['config', 'user.email', 'test@example.invalid'], repo);
  git(['add', '-A'], repo);
  git(['commit', '--quiet', '-m', 'baseline'], repo);
  const worktree = join(base, 'wt');
  git(['worktree', 'add', '--detach', '--quiet', worktree, 'HEAD'], repo);
  cleanup.push(() => { try { git(['worktree', 'remove', '--force', worktree], repo); } catch {} });

  const env = { ...process.env, FLOW_HOME: home, FLOW_SESSION_ID: 'facts-session-1' };
  const core = await import(pathToFileURL(join(ROOT, 'src', 'core', 'agent-runs.ts')).href);
  const partition = core.runnerLedgerPaths(repo, { env });
  const legacyRow = {
    schemaVersion: 1, at: '2026-12-01T09:00:00.000Z', runId: 'r-legacy', taskId: 'T-OLD', role: 'builder',
    profile: 'probe', model: 'bead0', executor: 'fake0', attempt: 1, exitCode: 0, failure: 'none', signal: '',
    durationMs: 1000, receiptPath: 'docs/engineering/tasks/交付-T-OLD.md',
  };
  core.appendLedgerLine(partition.agentRuns, JSON.stringify(legacyRow), 'evidence:positive-legacy');

  const run1 = runCli(['run', `--task=${taskPath}`, `--models=${join(repo, 'models.json')}`, `--dir=${repo}`, '--profile=probe', '--json'], repo, env);
  if (run1.status !== 0) throw new Error(`run1 failed: ${run1.stdout}\n${run1.stderr}`);
  const p1 = JSON.parse(run1.stdout);
  const singleModels = join(base, 'single-models.json');
  writeFileSync(singleModels, JSON.stringify({
    schemaVersion: 1,
    executors: { fake0: { command: [process.execPath, '-e', `process.stdout.write(${JSON.stringify(receipt())});`], receiptVia: 'stdout' } },
    models: { bead0: { executor: 'fake0', model: 'model-0' } },
    profiles: { probe: { prefer: ['bead0'] } },
    retry: { maxAttempts: 1 },
  }, null, 2) + '\n');
  const run2 = runCli(['run', `--task=${taskPath}`, `--models=${singleModels}`, `--dir=${worktree}`, '--profile=probe', '--json'], worktree, env);
  if (run2.status !== 0) throw new Error(`run2 failed: ${run2.stdout}\n${run2.stderr}`);
  const p2 = JSON.parse(run2.stdout);

  const read = runCli(['runs', `--dir=${repo}`, '--json'], repo, env);
  if (read.status !== 0) throw new Error(`runs failed: ${read.stderr}`);
  const parsed = JSON.parse(read.stdout);
  check('readback invalid=0', parsed.invalid === 0, parsed.invalid);
  check('readback total=4 (legacy v1 + 2 attempts + 1 attempt)', parsed.total === 4, parsed.total);
  const legacy = parsed.records.find((r) => r.runId === 'r-legacy');
  check('legacy v1 row stays readable with old projection', legacy !== undefined && !('phase' in legacy) && !('project' in legacy) && !('cwdId' in legacy) && !('startedAt' in legacy), legacy);
  const run1Rows = parsed.records.filter((r) => r.runId === p1.runId).sort((a, b) => a.attempt - b.attempt);
  const run2Row = parsed.records.find((r) => r.runId === p2.runId);
  check('run1 has two candidate attempts', run1Rows.length === 2 && run1Rows[0]?.attempt === 1 && run1Rows[1]?.attempt === 2 && run1Rows[0]?.model !== run1Rows[1]?.model, run1Rows.map((r) => [r.attempt, r.model]));
  check('run1 first candidate quota, second success', run1Rows[0]?.failure === 'quota' && run1Rows[1]?.failure === 'none', [run1Rows[0]?.failure, run1Rows[1]?.failure]);
  check('run2 has one attempt', run2Row !== undefined && p2.attempts.length === 1, p2.attempts.length);
  const rows = [...run1Rows, run2Row];
  for (const row of rows) {
    check(`row ${row.runId}#${row.attempt} phase=ended`, row.phase === 'ended', row.phase);
    check(`row ${row.runId}#${row.attempt} project/projectKey`, row.project === 'facts-demo' && row.projectKey === partition.projectKey, [row.project, row.projectKey, partition.projectKey]);
    check(`row ${row.runId}#${row.attempt} session source/ref`, row.sessionSource === 'env:FLOW_SESSION_ID' && row.sessionRef === 'facts-session-1', [row.sessionSource, row.sessionRef]);
    const q = Date.parse(row.queuedAt), s = Date.parse(row.startedAt), e = Date.parse(row.endedAt);
    check(`row ${row.runId}#${row.attempt} ordered endpoints`, Number.isFinite(q) && Number.isFinite(s) && Number.isFinite(e) && q <= s && s <= e, [row.queuedAt, row.startedAt, row.endedAt]);
    check(`row ${row.runId}#${row.attempt} at=endedAt`, row.at === row.endedAt, [row.at, row.endedAt]);
    check(`row ${row.runId}#${row.attempt} durationMs=endpoint diff`, row.durationMs === e - s, [row.durationMs, e - s]);
  }
  check('run1 attempts share cwdId', run1Rows[0]?.cwdId === run1Rows[1]?.cwdId, [run1Rows[0]?.cwdId, run1Rows[1]?.cwdId]);
  check('two worktrees have distinct cwdId/cwd', run2Row?.cwdId !== run1Rows[0]?.cwdId && run2Row?.cwd !== run1Rows[0]?.cwd, [run1Rows[0]?.cwdId, run2Row?.cwdId, run1Rows[0]?.cwd, run2Row?.cwd]);
  check('same clone shares projectKey across worktrees', run2Row?.projectKey === run1Rows[0]?.projectKey, [run1Rows[0]?.projectKey, run2Row?.projectKey]);
  check('ordinary ledger shared by both worktrees', existsSync(partition.agentRuns) && partition.agentRuns.startsWith(home), partition.agentRuns);

  const status = runCli(['project-status', `--root=${base}`, '--json'], repo, env);
  if (status.status !== 0) throw new Error(`project-status failed: ${status.stderr}`);
  const envelope = JSON.parse(status.stdout);
  const project = envelope.projects[0];
  check('project-status sees all 4 ledger rows', project?.runs?.value?.length === 4, project?.runs?.value?.length);
  const run1Status = project.runs.value.find((r) => r.runId === p1.runId && r.attempt === 2);
  check('project-status explicit duration equals endpoint diff', run1Status?.durationMs?.value === Date.parse(run1Status?.endedAt?.value) - Date.parse(run1Status?.startedAt?.value), run1Status?.durationMs);

  const output = {
    schemaVersion: 1,
    ok: true,
    case: 'C1 positive: temp clone two worktrees, two runs (one with two candidates)',
    inputs: {
      baseCommit: git(['rev-parse', 'HEAD'], repo),
      worktrees: [repo, worktree],
      sessionSource: 'env:FLOW_SESSION_ID',
      fakeExecutors: ['bead0: exit 1 usage limit reached', 'bead1: receipt via stdout'],
    },
    commands: [run1.args, run2.args, read.args, status.args],
    exitCodes: { run1: run1.status, run2: run2.status, runs: read.status, projectStatus: status.status },
    checks,
    readback: {
      total: parsed.total,
      invalid: parsed.invalid,
      records: parsed.records,
    },
  };
  process.stdout.write(JSON.stringify(output, null, 2) + '\n');
} finally {
  for (const fn of cleanup.reverse()) {
    try { fn(); } catch {}
  }
  rmSync(base, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
}
