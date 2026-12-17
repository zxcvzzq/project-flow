#!/usr/bin/env node
/**
 * PF-RUN-FACTS-01 C2 negative fixtures:
 *  A. process interrupted after start: only the started row remains -> partial diagnostic,
 *     no completed verdict, no invented duration.
 *  B. duplicate identical rows + same-key conflicting rows (including role ambiguity)
 *     -> duplicate/conflict diagnostics, roleCandidates visible.
 *  C. unwritable agent-run ledger -> explicit write diagnostics, no fabricated row.
 *  D. legacy end row whose `at` is the closing time, merged with a started row
 *     -> duration is the endpoint difference, never at+durationMs again.
 * All fixtures are temporary under os.tmpdir() and removed at exit.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const CLI = join(ROOT, 'src', 'cli.ts');
const core = await import(pathToFileURL(join(ROOT, 'src', 'core', 'agent-runs.ts')).href);

const checks = [];
function check(name, condition, detail) {
  checks.push({ name, ok: Boolean(condition), detail });
  if (!condition) throw new Error(`check failed: ${name}${detail === undefined ? '' : ': ' + JSON.stringify(detail)}`);
}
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
function makeRepo(base, home, taskId, beads) {
  const repo = join(base, 'repo');
  mkdirSync(join(repo, 'docs', 'engineering', 'tasks'), { recursive: true });
  writeFileSync(join(repo, '.flow.json'), JSON.stringify({ project: 'facts-demo', kit: { path: '/kit', version: 'v4.6' } }, null, 2) + '\n');
  const executors = {};
  const models = {};
  const prefer = [];
  beads.forEach((bead, index) => {
    executors[`fake${index}`] = {
      command: [process.execPath, '-e', bead.script],
      ...(bead.receiptVia === true ? { receiptVia: 'stdout' } : {}),
    };
    models[`bead${index}`] = { executor: `fake${index}`, model: `model-${index}` };
    prefer.push(`bead${index}`);
  });
  writeFileSync(join(repo, 'models.json'), JSON.stringify({
    schemaVersion: 1, executors, models, profiles: { probe: { prefer } }, retry: { maxAttempts: beads.length },
  }, null, 2) + '\n');
  const taskPath = join(repo, 'docs', 'engineering', 'tasks', `${taskId}.task.json`);
  writeFileSync(taskPath, JSON.stringify({
    id: taskId, role: 'builder', objective: 'PF-RUN-FACTS-01 C2 fixture', criteria: [{ id: 'C2' }], allowed_paths: ['tests/**'],
  }, null, 2) + '\n');
  git(['init', '--quiet'], repo);
  git(['config', 'user.name', 'Test'], repo);
  git(['config', 'user.email', 'test@example.invalid'], repo);
  git(['add', '-A'], repo);
  git(['commit', '--quiet', '-m', 'baseline'], repo);
  return { repo, taskPath, modelsPath: join(repo, 'models.json'), home };
}

const baseRoot = mkdtempSync(join(tmpdir(), 'pf-run-facts-negative-'));
const homes = [];
const cleanups = [];
const cases = {};
try {
  // -------------------------------------------------------------------------
  // A. interrupted process: only the started row remains
  // -------------------------------------------------------------------------
  {
    const base = join(baseRoot, 'case-a');
    mkdirSync(base, { recursive: true });
    const home = mkdtempSync(join(tmpdir(), 'pf-run-facts-neg-home-a-'));
    homes.push(home);
    const pidFile = join(base, 'executor.pid');
    const script = `require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setTimeout(() => {}, 5000);`;
    const fx = makeRepo(base, home, 'T-FACTS-NEG-A', [{ script }]);
    const env = { ...process.env, FLOW_HOME: home };
    const partition = core.runnerLedgerPaths(fx.repo, { env });
    const child = spawn(process.execPath, [
      CLI, 'run', `--task=${fx.taskPath}`, `--models=${fx.modelsPath}`, `--dir=${fx.repo}`, '--profile=probe', '--json',
    ], { cwd: fx.repo, env, stdio: 'ignore' });
    const exited = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })));
    let exitInfo;
    try {
      let seen = false;
      for (let i = 0; i < 200; i += 1) {
        if (existsSync(pidFile)) { seen = true; break; }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      check('A: fake executor started', seen, seen);
      const before = readFileSync(partition.agentRuns, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
      check('A: ledger has one started row before kill', before.length === 1 && before[0].phase === 'started', before);
      child.kill('SIGKILL');
      exitInfo = await exited;
    } finally {
      if (existsSync(pidFile)) {
        const pid = Number(readFileSync(pidFile, 'utf8').trim());
        if (Number.isInteger(pid) && pid > 0) {
          try { process.kill(pid, 'SIGKILL'); } catch {}
        }
      }
    }
    const after = readFileSync(partition.agentRuns, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    check('A: interrupted row stays open (no endedAt/exitCode)', after.length === 1 && after[0].phase === 'started' && !('endedAt' in after[0]) && !('exitCode' in after[0]), after);
    const runsJson = runCli(['runs', `--dir=${fx.repo}`, '--json'], fx.repo, env);
    const runs = JSON.parse(runsJson.stdout);
    check('A: flow runs reports phase=started and no completion fields', runsJson.status === 0 && runs.total === 1 && runs.invalid === 0 && runs.records[0].phase === 'started' && !('exitCode' in runs.records[0]) && !('endedAt' in runs.records[0]), runs);
    const runsHuman = runCli(['runs', `--dir=${fx.repo}`], fx.repo, env);
    check('A: human runs line marks partial=start-only', runsHuman.status === 0 && /phase=started/.test(runsHuman.stdout) && /partial=start-only/.test(runsHuman.stdout), runsHuman.stdout);
    const statusJson = runCli(['project-status', `--root=${base}`, '--json'], fx.repo, env);
    const envelope = JSON.parse(statusJson.stdout);
    const diag = envelope.diagnostics.find((d) => d.code === 'run-partial');
    const run = envelope.projects[0]?.runs?.value?.[0];
    check('A: project-status partial diagnostic + unknown end/duration/delivered', statusJson.status === 0 && envelope.projects[0].runs.state === 'partial' && diag?.count === 1 && run.lifecyclePhase?.value === 'started' && run.startSemantics?.value === 'observed' && run.endedAt?.state === 'unknown' && run.durationMs?.state === 'unknown' && run.delivered?.state === 'unknown' && run.delivered?.value === null, { state: envelope.projects[0]?.runs?.state, diag, run });
    cases.interrupted = {
      kill: exitInfo,
      ledgerLine: after[0],
      runsHuman: runsHuman.stdout.trim(),
      runsRecord: runs.records[0],
      projectStatusDiagnostic: diag,
      runView: { state: envelope.projects[0].runs.state, lifecyclePhase: run.lifecyclePhase, startSemantics: run.startSemantics, endedAt: run.endedAt, durationMs: run.durationMs, delivered: run.delivered },
    };
  }

  // -------------------------------------------------------------------------
  // B. duplicate identical rows + same-key conflicting rows (role ambiguity)
  // -------------------------------------------------------------------------
  {
    const base = join(baseRoot, 'case-b');
    const proj = join(base, 'proj');
    mkdirSync(join(proj, 'docs', 'engineering', 'evidence'), { recursive: true });
    writeFileSync(join(proj, '.flow.json'), JSON.stringify({ project: 'facts-demo', kit: { path: '/kit', version: 'v4.6' } }));
    const row = (over = {}) => JSON.stringify({
      schemaVersion: 1, at: '2026-12-02T10:00:00.000Z', runId: 'r-dup', taskId: 'T1', role: 'builder',
      profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
      durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md', ...over,
    });
    const lines = [
      row(),
      row(),
      row({ runId: 'r-conflict', role: 'builder', exitCode: 0 }),
      row({ runId: 'r-conflict', role: 'auditor', exitCode: 1 }),
      'not-json-line',
    ];
    writeFileSync(join(proj, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'), lines.join('\n') + '\n');
    const statusJson = runCli(['project-status', `--root=${base}`, '--json'], proj, { ...process.env });
    const envelope = JSON.parse(statusJson.stdout);
    const dup = envelope.diagnostics.find((d) => d.code === 'run-duplicate-dropped');
    const conflict = envelope.diagnostics.find((d) => d.code === 'run-key-conflict');
    const invalid = envelope.diagnostics.find((d) => d.code === 'ledger-invalid-lines');
    const conflictRun = envelope.projects[0].runs.value.find((r) => r.runId === 'r-conflict');
    check('B: duplicate collapsed and conflict reported, invalid line counted', statusJson.status === 0 && dup?.count === 1 && conflict?.count === 1 && invalid?.count === 1, { dup, conflict, invalid });
    check('B: role ambiguity preserved in roleCandidates', JSON.stringify(conflictRun?.roleCandidates?.value) === JSON.stringify(['auditor', 'builder']), conflictRun?.roleCandidates);
    check('B: runs state partial on conflict/invalid', envelope.projects[0].runs.state === 'partial', envelope.projects[0].runs.state);
    cases.conflict = {
      diagnostics: envelope.diagnostics,
      runsState: envelope.projects[0].runs.state,
      conflictRun: { runId: conflictRun.runId, role: conflictRun.role, roleCandidates: conflictRun.roleCandidates },
    };
  }

  // -------------------------------------------------------------------------
  // C. unwritable agent-run ledger -> write diagnostics, no fabricated row
  // -------------------------------------------------------------------------
  {
    const base = join(baseRoot, 'case-c');
    mkdirSync(base, { recursive: true });
    const home = mkdtempSync(join(tmpdir(), 'pf-run-facts-neg-home-c-'));
    homes.push(home);
    const fx = makeRepo(base, home, 'T-FACTS-NEG-C', [{ script: `process.stdout.write(${JSON.stringify(receipt())});`, receiptVia: true }]);
    const env = { ...process.env, FLOW_HOME: home };
    const partition = core.runnerLedgerPaths(fx.repo, { env });
    mkdirSync(partition.agentRuns, { recursive: true });
    const result = runCli(['run', `--task=${fx.taskPath}`, `--models=${fx.modelsPath}`, `--dir=${fx.repo}`, '--profile=probe', '--json'], fx.repo, env);
    const payload = JSON.parse(result.stdout);
    const stages = (payload.ledgerDiagnostics ?? []).filter((d) => d.code === 'ledger-write-failed').map((d) => d.stage);
    check('C: delivery still succeeds while ledger writes are diagnosed', result.status === 0 && payload.delivered === true && payload.ok === true, { status: result.status, delivered: payload.delivered, ok: payload.ok });
    check('C: write diagnostics name queue/start/end stages', JSON.stringify(stages) === JSON.stringify(['queue', 'start', 'end']), stages);
    check('C: warnings surface write failures and ledger path stays unwritten', payload.ledgerWarnings.some((w) => /could not record the start/.test(w)) && payload.ledgerWarnings.some((w) => /could not record the end/.test(w)) && existsSync(partition.agentRuns), payload.ledgerWarnings);
    const quotaLines = readFileSync(partition.quota, 'utf8').trim().split('\n').length;
    check('C: quota ledger still records the ordinary attempt row', quotaLines === 1, quotaLines);
    cases.unwritable = {
      exitCode: result.status,
      delivered: payload.delivered,
      ok: payload.ok,
      ledgerDiagnostics: payload.ledgerDiagnostics,
      ledgerWarnings: payload.ledgerWarnings,
      agentRunsPathIsDirectory: existsSync(partition.agentRuns),
      quotaRows: quotaLines,
    };
  }

  // -------------------------------------------------------------------------
  // D. legacy end row `at` = closing time, merged with an observed start
  // -------------------------------------------------------------------------
  {
    const base = join(baseRoot, 'case-d');
    const proj = join(base, 'proj');
    mkdirSync(join(proj, 'docs', 'engineering', 'evidence'), { recursive: true });
    writeFileSync(join(proj, '.flow.json'), JSON.stringify({ project: 'facts-demo', kit: { path: '/kit', version: 'v4.6' } }));
    const started = {
      schemaVersion: 1, phase: 'started', at: '2026-12-02T10:00:00.000Z',
      project: 'facts-demo', projectKey: 'facts-clone-1234567890abcdef', cwd: '/tmp/facts-worktree',
      cwdId: 'facts-worktree-aaaa', sessionSource: 'ordinary-runner', sessionRef: null,
      queuedAt: '2026-12-02T09:59:59.000Z', startedAt: '2026-12-02T10:00:00.000Z',
      runId: 'r-mix', taskId: 'T1', role: 'builder', profile: 'p', model: 'm', executor: 'e',
      attempt: 1, receiptPath: 'docs/engineering/tasks/交付-T1.md',
    };
    const legacyEnd = {
      schemaVersion: 1, at: '2026-12-02T10:01:00.000Z', runId: 'r-mix', taskId: 'T1', role: 'builder',
      profile: 'p', model: 'm', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '',
      durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md',
    };
    writeFileSync(join(proj, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'), [started, legacyEnd].map((r) => JSON.stringify(r)).join('\n') + '\n');
    const statusJson = runCli(['project-status', `--root=${base}`, '--json'], proj, { ...process.env });
    const envelope = JSON.parse(statusJson.stdout);
    const runs = envelope.projects[0].runs.value;
    const run = runs[0];
    const conflict = envelope.diagnostics.find((d) => d.code === 'run-key-conflict');
    const partial = envelope.diagnostics.find((d) => d.code === 'run-partial');
    check('D: start+legacy end merge into one attempt with no conflict/partial', statusJson.status === 0 && runs.length === 1 && conflict === undefined && partial === undefined, { runs: runs.length, conflict, partial });
    check('D: closing at is endedAt; duration is endpoint diff not at+duration', run?.lifecyclePhase?.value === 'ended' && run?.startSemantics?.value === 'observed' && run?.startedAt?.value === '2026-12-02T10:00:00.000Z' && run?.endedAt?.value === '2026-12-02T10:01:00.000Z' && run?.durationMs?.value === 60000 && run?.queuedAt?.value === '2026-12-02T09:59:59.000Z', run && { lifecyclePhase: run.lifecyclePhase, startSemantics: run.startSemantics, startedAt: run.startedAt, endedAt: run.endedAt, durationMs: run.durationMs, queuedAt: run.queuedAt });
    cases.legacyAtMerge = {
      diagnostics: envelope.diagnostics,
      runView: {
        lifecyclePhase: run.lifecyclePhase,
        startSemantics: run.startSemantics,
        startedAt: run.startedAt,
        endedAt: run.endedAt,
        durationMs: run.durationMs,
        queuedAt: run.queuedAt,
        project: run.project,
        cwdId: run.cwdId,
        sessionSource: run.sessionSource,
      },
    };
  }

  process.stdout.write(JSON.stringify({
    schemaVersion: 1,
    ok: true,
    case: 'C2 negative fixtures: interrupted start-only, duplicate/conflict, unwritable ledger, legacy closing-at merge',
    checks,
    cases,
  }, null, 2) + '\n');
} finally {
  for (const fn of cleanups.reverse()) { try { fn(); } catch {} }
  rmSync(baseRoot, { recursive: true, force: true });
  for (const home of homes) rmSync(home, { recursive: true, force: true });
}
