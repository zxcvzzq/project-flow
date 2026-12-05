#!/usr/bin/env node
/**
 * PF-CONTRACT-01-AUD C2 snapshot-race probe (deterministic).
 *
 * A `git` wrapper on PATH blocks the first git invocation made by the CLI. In the
 * sealed path that invocation is `verifyContractSeal`; the task package snapshot has
 * already been read by then. While the wrapper sleeps, this probe rewrites the task
 * package on disk without committing it, then lets verification continue.
 *
 * Correct behavior: the prompt is rendered from the already-verified snapshot, the
 * command exits 0, and the worktree stays dirty. A re-read after verification would
 * either reject (worktree != HEAD) or leak the injected objective into the prompt.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const inline = (name, fallback) => {
  const hit = argv.find((value) => value.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.slice(name.length + 3);
};
const CLI = resolve(inline('cli', join(process.cwd(), 'src/cli.ts')));
const TMP = mkdtempSync(join(tmpdir(), 'pf-seal-race-'));
const REPO = join(TMP, 'repo');
const SEAL = join(TMP, 'seal.json');
const MODELS = join(TMP, 'models.json');
const SENTINEL = join(TMP, 'executor-prompt.txt');
const OPERATOR = join(TMP, 'operator-home');
const WRAP = join(TMP, 'bin');
const REAL_GIT = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
const ZERO = '0'.repeat(64);
const LARGE = Buffer.alloc(32 * 1024 * 1024, 7);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const canonical = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
};
const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Audit', GIT_AUTHOR_EMAIL: 'audit@example.invalid',
  GIT_COMMITTER_NAME: 'Audit', GIT_COMMITTER_EMAIL: 'audit@example.invalid',
};
const git = (...args) => execFileSync('git', args, { cwd: REPO, env: GIT_ENV, encoding: 'utf8', timeout: 120000 });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

mkdirSync(REPO, { recursive: true });
mkdirSync(WRAP, { recursive: true });
writeFileSync(join(WRAP, 'git'), [
  '#!/bin/sh',
  'if [ ! -f "$RACE_MARKER" ]; then',
  '  : > "$RACE_MARKER"',
  '  sleep 2',
  'fi',
  `exec "$RACE_REAL_GIT" "$@"`,
  '',
].join('\n'), { mode: 0o755 });

git('init', '-q');
const write = (path, bytes) => {
  const absolute = join(REPO, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, bytes);
};
write('gate.json', Buffer.from('{"steps":[]}\n'));
write('package.json', Buffer.from('{"name":"race-fixture","version":"1.0.0"}\n'));
write('probes/independent.txt', Buffer.from('probe\n'));
write('fixtures/large.bin', LARGE);

const task = {
  id: 'T-RACE', title: 'Race probe', role: 'builder', objective: 'RACE-ORIGINAL-OBJECTIVE',
  allowed_paths: ['src/**'],
  criteria: [{ id: 'C1', statement: 'race' }],
  dispatch_contract: {
    schema_version: 1, plan_version: 1, approval_ref: 'OWNER-RACE-1',
    seal_path: SEAL, seal_sha256: ZERO, protected_paths: ['probes/**'], probe_ids: ['P-RACE'],
  },
};
const taskText = (value) => JSON.stringify(value, null, 2);
const projection = (value) => {
  const { seal_sha256: _pointer, ...contract } = value.dispatch_contract;
  return sha256(canonical({ ...value, dispatch_contract: contract }));
};
const fileHash = (path) => sha256(readFileSync(join(REPO, path)));
const sealFor = (value) => ({
  schema_version: 1,
  task_id: value.id,
  plan_version: 1,
  approval: { ref: 'OWNER-RACE-1', approver: 'owner', approved_at: '2026-12-05', scope: value.id },
  criteria_sha256: sha256(canonical(value.criteria)),
  assets: [
    { role: 'task_package', path: 'task.json', sha256: projection(value) },
    { role: 'gate', path: 'gate.json', sha256: fileHash('gate.json') },
    { role: 'package_manifest', path: 'package.json', sha256: fileHash('package.json') },
    { role: 'fixture', path: 'fixtures/large.bin', sha256: fileHash('fixtures/large.bin') },
  ],
  probes: [{ probe_id: 'P-RACE', author: 'auditor', custodian: 'ops', handoff_ref: 'h1', path: 'probes/independent.txt', sha256: fileHash('probes/independent.txt') }],
});
write('task.json', taskText(task));
const sealBytes = Buffer.from(`${JSON.stringify(sealFor(task), null, 2)}\n`);
writeFileSync(SEAL, sealBytes);
task.dispatch_contract.seal_sha256 = sha256(sealBytes);
write('task.json', taskText(task));
git('add', '-A');
git('commit', '-qm', 'fixture');
const BASE = git('rev-parse', 'HEAD').trim();
const committedTask = readFileSync(join(REPO, 'task.json'));

const RECEIPT = [
  '---', 'title: T-RACE attempt receipt', 'doc_type: delivery_receipt', 'status: DONE',
  'owner: fake-executor', 'last_verified: 2026-12-05', 'verified_against: HEAD', '---',
  '', '# T-RACE', '', 'Race probe attempt.', '',
].join('\n');
const runnerScript = [
  "const fs=require('node:fs');let s='';",
  "process.stdin.on('data',(d)=>s+=d);",
  "process.stdin.on('end',()=>{",
  "fs.mkdirSync('docs/engineering/tasks',{recursive:true});",
  `fs.writeFileSync('docs/engineering/tasks/交付-T-RACE.md',${JSON.stringify(RECEIPT)});`,
  `fs.writeFileSync(${JSON.stringify(SENTINEL)},s);`,
  '});',
].join('');
writeFileSync(MODELS, JSON.stringify({
  schemaVersion: 1,
  executors: { fake: { command: [process.execPath, '-e', runnerScript] } },
  models: { fake: { executor: 'fake', model: 'race' } },
  profiles: { builder: { prefer: ['fake'] } },
}));

const ENV = { ...process.env, FLOW_HOME: OPERATOR, PATH: `${WRAP}:${process.env.PATH ?? ''}`, RACE_REAL_GIT: REAL_GIT };
function restore() {
  git('reset', '-q', '--hard', BASE);
  git('clean', '-fdq');
  rmSync(SENTINEL, { force: true });
  rmSync(OPERATOR, { recursive: true, force: true });
  for (const marker of ['marker-dispatch', 'marker-run']) rmSync(join(TMP, marker), { force: true });
}
function mutateTask(objective) {
  const changed = JSON.parse(committedTask.toString('utf8'));
  changed.objective = objective;
  writeFileSync(join(REPO, 'task.json'), taskText(changed));
}
function collect(child) {
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  return new Promise((done) => {
    child.on('close', (code, signal) => done({ code, signal, stdout, stderr }));
  });
}

async function race(label, args, objective, promptFile, markerName) {
  restore();
  const marker = join(TMP, markerName);
  const child = spawn(process.execPath, [CLI, ...args], {
    cwd: REPO, env: { ...ENV, RACE_MARKER: marker }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const done = collect(child);
  const deadline = Date.now() + 30000;
  while (!existsSync(marker) && Date.now() < deadline && child.exitCode === null) await sleep(5);
  const sawMarker = existsSync(marker);
  const mutated = sawMarker;
  if (sawMarker) mutateTask(objective);
  const result = await done;
  const prompt = promptFile === undefined ? '' : (existsSync(promptFile) ? readFileSync(promptFile, 'utf8') : '');
  const captured = promptFile === undefined ? (existsSync(SENTINEL) ? readFileSync(SENTINEL, 'utf8') : '') : prompt;
  const dirty = git('status', '--porcelain', '-uall').includes('task.json');
  const details = {
    label,
    firstGitBlocked: sawMarker,
    taskMutatedWhileBlocked: mutated,
    exitCode: result.code,
    signal: result.signal,
    promptSource: promptFile === undefined ? 'executor stdin' : 'dispatch --out',
    promptCaptured: captured.length,
    promptHasOriginal: captured.includes('RACE-ORIGINAL-OBJECTIVE'),
    promptHasInjected: captured.includes(objective),
    worktreeTaskDirtyAfter: dirty,
    stderrLine: result.stderr.split('\n').find((line) => line.trim() !== '') ?? '',
  };
  details.ok = sawMarker && mutated && result.code === 0 && details.promptHasOriginal
    && !details.promptHasInjected && dirty;
  console.log(`${details.ok ? 'PASS' : 'FAIL'} ${label} :: ${JSON.stringify(details)}`);
  return details;
}

try {
  // Sanity before the race: same package dispatches, and the fake executor can deliver.
  restore();
  const warm = spawn(process.execPath, [CLI, 'dispatch', '--task=task.json', `--out=${join(TMP, 'warm.md')}`], {
    cwd: REPO, env: { ...ENV, RACE_MARKER: join(TMP, 'marker-warm') },
  });
  const warmDone = await collect(warm);

  const dispatchRace = await race(
    'dispatch renders verified snapshot',
    ['dispatch', '--task=task.json', `--out=${join(TMP, 'race-dispatch.md')}`],
    'RACE-DISPATCH-INJECTED',
    join(TMP, 'race-dispatch.md'),
    'marker-dispatch',
  );
  const runRace = await race(
    'run consumes verified snapshot',
    ['run', '--task=task.json', `--models=${MODELS}`, '--profile=builder'],
    'RACE-RUN-INJECTED',
    undefined,
    'marker-run',
  );
  const ok = warmDone.code === 0 && dispatchRace.ok && runRace.ok;
  console.log(`\n=== SUMMARY ===\n${JSON.stringify({ schemaVersion: 1, ok, cli: CLI, warmDispatchExit: warmDone.code, warmDispatchStderrLine: warmDone.stderr.split('\n').find((line) => line.trim() !== '') ?? '', dispatchRace, runRace }, null, 2)}`);
  if (!argv.includes('--keep')) rmSync(TMP, { recursive: true, force: true });
  else console.log(`kept: ${TMP}`);
  process.exit(ok ? 0 : 1);
} catch (error) {
  console.error(error);
  if (!argv.includes('--keep')) rmSync(TMP, { recursive: true, force: true });
  process.exit(2);
}
