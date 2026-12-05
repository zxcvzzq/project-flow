#!/usr/bin/env node
/**
 * PF-CONTRACT-01-AUD C3 boundary probe: `flow run --managed` starts an executor and
 * writes the job journal without calling the seal verifier.
 *
 * Setup: a committed, otherwise valid sealed package. Then a second commit raises
 * dispatch_contract.plan_version without a new seal (so dispatch must reject) and adds
 * the estimate block managed acceptance needs. The same committed task package is then
 * accepted by `flow run --managed --cmd=...`, which launches a detached executor.
 *
 * Exit 0 = the bypass reproduced (dispatch exit 2, managed exit 0, sentinel written,
 * journal events written). Exit 1 = the bypass did not reproduce.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const inline = (name, fallback) => {
  const hit = argv.find((value) => value.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.slice(name.length + 3);
};
const CLI = resolve(inline('cli', join(process.cwd(), 'src/cli.ts')));
const TMP = mkdtempSync(join(tmpdir(), 'pf-managed-bypass-'));
const REPO = join(TMP, 'repo');
const SEAL = join(TMP, 'seal.json');
const LEDGER = join(TMP, 'ledger');
const SENTINEL = join(TMP, 'managed-executor-started');
const OUT = join(TMP, 'dispatch.md');
const ZERO = '0'.repeat(64);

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

mkdirSync(REPO, { recursive: true });
git('init', '-q');
const write = (path, bytes) => {
  const absolute = join(REPO, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, bytes);
};
write('gate.json', Buffer.from('{"steps":[]}\n'));
write('package.json', Buffer.from('{"name":"managed-bypass","version":"1.0.0"}\n'));

const task = {
  id: 'T-MANAGED-BYPASS',
  title: 'Managed bypass probe',
  role: 'builder',
  objective: 'prove managed acceptance skips the seal',
  allowed_paths: ['src/**'],
  criteria: [{ id: 'C1', statement: 'seal must be checked before an executor starts' }],
  dispatch_contract: {
    schema_version: 1, plan_version: 1, approval_ref: 'OWNER-MANAGED-1',
    seal_path: SEAL, seal_sha256: ZERO, protected_paths: [], probe_ids: [],
  },
};
const projection = () => {
  const { seal_sha256: _pointer, ...contract } = task.dispatch_contract;
  return sha256(canonical({ ...task, dispatch_contract: contract }));
};
const fileHash = (path) => sha256(readFileSync(join(REPO, path)));
const seal = {
  schema_version: 1,
  task_id: task.id,
  plan_version: 1,
  approval: { ref: 'OWNER-MANAGED-1', approver: 'owner', approved_at: '2026-12-05', scope: task.id },
  criteria_sha256: sha256(canonical(task.criteria)),
  assets: [
    { role: 'task_package', path: 'task.json', sha256: projection() },
    { role: 'gate', path: 'gate.json', sha256: fileHash('gate.json') },
    { role: 'package_manifest', path: 'package.json', sha256: fileHash('package.json') },
  ],
  probes: [],
};
write('task.json', JSON.stringify(task, null, 2));
const sealBytes = Buffer.from(`${JSON.stringify(seal, null, 2)}\n`);
writeFileSync(SEAL, sealBytes);
task.dispatch_contract.seal_sha256 = sha256(sealBytes);
write('task.json', JSON.stringify(task, null, 2));
git('add', '-A');
git('commit', '-qm', 'fixture: valid sealed package');

// Second commit: a contract divergence that dispatch must reject, plus the estimate
// block managed acceptance requires (managed never checks the seal).
task.dispatch_contract.plan_version = 2;
task.dispatch_contract.approval_ref = 'OWNER-TAMPER-2';
task.estimate = { minutes: 1, basis: 'managed bypass probe', primary: 'cmd-primary' };
write('task.json', JSON.stringify(task, null, 2));
git('add', '-A');
git('commit', '-qm', 'fixture: committed seal divergence');
const head = git('rev-parse', 'HEAD').trim();

const dispatch = spawnSync(process.execPath, [CLI, 'dispatch', '--task=task.json', `--out=${OUT}`], {
  cwd: REPO, env: process.env, encoding: 'utf8', timeout: 120000,
});
const dispatchedOut = existsSync(OUT);

const command = `touch ${SENTINEL}`;
const managed = spawnSync(process.execPath, [
  CLI, 'run', '--managed', '--task=task.json', `--dir=${REPO}`, `--ledger-root=${LEDGER}`, `--cmd=${command}`,
], { cwd: REPO, env: process.env, encoding: 'utf8', timeout: 120000 });

let sentinel = false;
for (let attempt = 0; attempt < 40 && !sentinel; attempt += 1) {
  sentinel = existsSync(SENTINEL);
  if (!sentinel) execFileSync('sleep', ['0.25']);
}
const eventsFile = existsSync(LEDGER)
  ? (() => {
    const stack = [LEDGER];
    while (stack.length > 0) {
      const current = stack.pop();
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        const absolute = join(current, entry.name);
        if (entry.isDirectory()) stack.push(absolute);
        else if (entry.name === 'events.jsonl') return absolute;
      }
    }
    return undefined;
  })()
  : undefined;
const events = eventsFile === undefined ? '' : readFileSync(eventsFile, 'utf8');
const eventTypes = [...events.matchAll(/"type":"([a-z_]+)"/gu)].map((match) => match[1]);

const result = {
  schemaVersion: 1,
  repoHead: head,
  dispatch: {
    exitCode: dispatch.status,
    outExists: dispatchedOut,
    stderrLine: dispatch.stderr.split('\n')[0],
    rejectsPlanVersion: /plan_version must match dispatch_contract\.plan_version 2/.test(dispatch.stderr),
  },
  managed: {
    exitCode: managed.status,
    stdoutLine: managed.stdout.split('\n')[0],
    stderrLine: managed.stderr.split('\n')[0],
    executorSentinel: sentinel,
    journalEvents: eventTypes,
    ledgerEventsFile: eventsFile,
  },
};
result.bypassReproduced = result.dispatch.exitCode === 2 && !result.dispatch.outExists
  && result.dispatch.rejectsPlanVersion && result.managed.exitCode === 0
  && result.managed.executorSentinel
  && ['job_submitted', 'plan_frozen', 'attempt_started'].every((type) => eventTypes.includes(type));
console.log(JSON.stringify(result, null, 2));
if (!argv.includes('--keep')) rmSync(TMP, { recursive: true, force: true });
else console.log(`kept: ${TMP}`);
process.exit(result.bypassReproduced ? 0 : 1);
