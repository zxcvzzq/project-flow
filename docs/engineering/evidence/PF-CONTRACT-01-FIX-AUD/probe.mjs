#!/usr/bin/env node
/**
 * PF-CONTRACT-01-FIX-AUD independent reproduction probe.
 *
 * Builds a throw-away git repository from scratch, reconstructs the v1.1 seal with an
 * independent canonical-JSON implementation, and replays the managed acceptance
 * scenarios through the real CLI entry points. It never imports the implementation
 * under test: every probe spawns `node <cli> dispatch|run --managed`.
 *
 * Scenarios
 *   A  committed plan_version divergence, with a pre-existing ledger (original P1 bypass)
 *   A2 committed task-package content divergence (bytes differ from the approved seal)
 *   B  worktree-only byte drift (one appended newline, JSON semantics unchanged) + restore
 *   C  valid sealed package is accepted and launches the executor
 *   D  legacy unsealed package keeps its prior acceptance behavior
 *
 * Usage:
 *   node probe.mjs --cli=/abs/path/to/src/cli.ts [--label=...] [--keep]
 *
 * Exit 0 = every expected rejection/acceptance held and no side effect leaked.
 * Exit 1 = at least one probe failed (the JSON summary names each one).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';

const argv = process.argv.slice(2);
const inline = (name, fallback) => {
  const hit = argv.find((value) => value.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.slice(name.length + 3);
};
const CLI = resolve(inline('cli', join(process.cwd(), 'src/cli.ts')));
const LABEL = inline('label', 'unlabeled');
const KEEP = argv.includes('--keep');
const TMP = mkdtempSync(join(tmpdir(), 'pf-fix-aud-'));
const REPO = join(TMP, 'repo');
const SEAL = join(TMP, 'approved.seal.json');
const OPERATOR = join(TMP, 'operator-home');
const ZERO = '0'.repeat(64);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const canonical = (value) => {
  if (value === null || typeof value === 'boolean' || typeof value === 'string'
    || (typeof value === 'number' && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const record = value;
  return '{' + Object.keys(record).sort().map((key) =>
    JSON.stringify(key) + ':' + canonical(record[key]),
  ).join(',') + '}';
};

const GIT_ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Audit', GIT_AUTHOR_EMAIL: 'audit@example.invalid',
  GIT_COMMITTER_NAME: 'Audit', GIT_COMMITTER_EMAIL: 'audit@example.invalid',
};
const git = (...args) => execFileSync('git', args, { cwd: REPO, env: GIT_ENV, encoding: 'utf8', timeout: 120000 });
const head = () => git('rev-parse', 'HEAD').trim();
const write = (path, bytes) => {
  const absolute = join(REPO, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, bytes);
};
const commit = (message) => {
  git('add', '-A');
  git('commit', '-qm', message);
  return head();
};
const fileHash = (path) => sha256(readFileSync(join(REPO, path)));

function ledgerDigest(root) {
  if (!existsSync(root)) return '<absent>';
  const rows = [];
  for (const rel of readdirSync(root, { recursive: true, encoding: 'utf8' }).map(String).sort()) {
    const absolute = join(root, rel);
    let st;
    try { st = statSync(absolute); } catch { continue; }
    const normalized = rel.split(sep).join('/');
    if (st.isDirectory()) rows.push(`dir:${normalized}`);
    else if (st.isFile()) rows.push(`${normalized}:${sha256(readFileSync(absolute))}`);
  }
  return rows.join('\n');
}

const ENV = { ...process.env, FLOW_HOME: OPERATOR };
function invoke(command, args, extraEnv = {}) {
  return spawnSync(process.execPath, [CLI, command, ...args], {
    cwd: REPO,
    env: { ...ENV, ...extraEnv },
    encoding: 'utf8',
    timeout: 120000,
  });
}
function managed(args) {
  return invoke('run', ['--managed', ...args]);
}
function parseJson(text) {
  try { return JSON.parse(text); } catch { return undefined; }
}
function waitForFile(path, budgetMs) {
  const start = Date.now();
  while (Date.now() - start < budgetMs) {
    if (existsSync(path)) return true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
  }
  return existsSync(path);
}
function journalTypes(ledgerRoot) {
  if (!existsSync(ledgerRoot)) return [];
  const events = [];
  for (const rel of readdirSync(ledgerRoot, { recursive: true, encoding: 'utf8' }).map(String)) {
    if (!rel.endsWith('events.jsonl')) continue;
    const text = readFileSync(join(ledgerRoot, rel), 'utf8');
    for (const match of text.matchAll(/"type":"([a-z_]+)"/gu)) events.push(match[1]);
  }
  return events;
}

// --- fixture -----------------------------------------------------------------
mkdirSync(REPO, { recursive: true });
git('init', '-q');
write('gate.json', Buffer.from('{"steps":[]}\n'));
write('package.json', Buffer.from('{"name":"pf-fix-aud-fixture","version":"1.0.0"}\n'));

const contract = {
  schema_version: 1,
  plan_version: 1,
  approval_ref: 'OWNER-FIX-AUD-1',
  seal_path: SEAL,
  seal_sha256: ZERO,
  protected_paths: [],
  probe_ids: [],
};
const task = {
  id: 'T-FIX-AUD',
  title: 'PF-CONTRACT-01-FIX audit probe',
  role: 'builder',
  objective: 'FIX-AUD committed objective',
  allowed_paths: ['src/**'],
  forbidden_paths: ['.env'],
  criteria: [{ id: 'C1', statement: 'seal is verified before any side effect' }],
  estimate: {
    minutes: 1, extensionMinutes: 1, confidence: 'low', basis: 'probe', source: 'package',
    primary: 'cmd-primary', fallback: ['cmd-backup'],
  },
  delivery: { requireCommit: false, checkReturn: false, base: 'HEAD' },
  doc_impact: { note: 'probe fixture only' },
  dispatch_contract: contract,
};
const writeTask = (value) => write('task.json', Buffer.from(`${JSON.stringify(value, null, 2)}\n`));
const projection = (value) => {
  const { seal_sha256: _pointer, ...rest } = value.dispatch_contract;
  return sha256(canonical({ ...value, dispatch_contract: rest }));
};
const seal = {
  schema_version: 1,
  task_id: task.id,
  plan_version: 1,
  approval: { ref: contract.approval_ref, approver: 'owner', approved_at: '2026-12-05T00:00:00Z', scope: `${task.id} only` },
  criteria_sha256: sha256(canonical(task.criteria)),
  assets: [
    { role: 'task_package', path: 'task.json', sha256: projection(task) },
    { role: 'gate', path: 'gate.json', sha256: fileHash('gate.json') },
    { role: 'package_manifest', path: 'package.json', sha256: fileHash('package.json') },
  ],
  probes: [],
};
writeTask(task);
const sealBytes = Buffer.from(`${JSON.stringify(seal, null, 2)}\n`);
writeFileSync(SEAL, sealBytes);
task.dispatch_contract.seal_sha256 = sha256(sealBytes);
writeTask(task);
const BASE = commit('fixture: valid sealed package');

const legacy = {
  id: 'T-FIX-AUD-LEGACY',
  title: 'PF-CONTRACT-01-FIX audit legacy probe',
  role: 'builder',
  criteria: [{ id: 'C1', statement: 'legacy acceptance is unchanged' }],
  allowed_paths: ['src/**'],
  estimate: { minutes: 1, extensionMinutes: 1, confidence: 'low', basis: 'probe', primary: 'cmd-primary', fallback: ['cmd-backup'] },
  delivery: { requireCommit: false, checkReturn: false, base: 'HEAD' },
  doc_impact: { note: 'legacy probe fixture only' },
};
write('legacy.json', Buffer.from(`${JSON.stringify(legacy, null, 2)}\n`));
commit('fixture: legacy unsealed package');

// --- probe bookkeeping --------------------------------------------------------
const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok: ok === true, detail });
  console.log(`${ok === true ? 'PASS' : 'FAIL'} ${name}${ok === true ? '' : ` :: ${JSON.stringify(detail)}`}`);
}
const firstLine = (text) => (text ?? '').split('\n')[0];

// --- C: valid sealed package is accepted and launches -------------------------
const ledgerValid = join(TMP, 'ledger-valid');
const sentinelValid = join(TMP, 'sentinel-valid');
const valid = managed(['--task=task.json', `--ledger-root=${ledgerValid}`, `--cmd=touch ${sentinelValid}`, '--json']);
const validBody = parseJson(valid.stdout);
const validSeen = waitForFile(sentinelValid, 5000);
check('C valid sealed managed exit 0', valid.status === 0, { status: valid.status, stderrLine: firstLine(valid.stderr) });
check('C valid sealed accepted+launched', validBody?.accepted === true && validBody?.launched === true && validBody?.state === 'running',
  { body: validBody ?? firstLine(valid.stdout) });
check('C valid sealed executor sentinel appears', validSeen, { sentinel: sentinelValid });
const validEvents = journalTypes(ledgerValid);
check('C valid sealed journal records submit/freeze/attempt',
  ['job_submitted', 'plan_frozen', 'attempt_started'].every((type) => validEvents.includes(type)),
  { journalEvents: validEvents });

// --- D: legacy unsealed package keeps prior behavior --------------------------
const ledgerLegacy = join(TMP, 'ledger-legacy');
const legacyRun = managed(['--task=legacy.json', `--ledger-root=${ledgerLegacy}`, '--json']);
const legacyBody = parseJson(legacyRun.stdout);
check('D legacy unsealed managed exit 0', legacyRun.status === 0, { status: legacyRun.status, stderrLine: firstLine(legacyRun.stderr) });
check('D legacy unsealed accepted, not launched, queued',
  legacyBody?.accepted === true && legacyBody?.launched === false && legacyBody?.state === 'queued',
  { body: legacyBody ?? firstLine(legacyRun.stdout) });

// --- A: committed plan_version divergence, pre-existing ledger ----------------
const ledgerDiverged = join(TMP, 'ledger-diverged');
const preAccept = managed(['--task=legacy.json', `--ledger-root=${ledgerDiverged}`, '--json']);
check('A pre-existing ledger seeded by legacy accept', preAccept.status === 0 && ledgerDigest(ledgerDiverged) !== '<absent>',
  { status: preAccept.status });
const beforeDiverged = ledgerDigest(ledgerDiverged);

git('reset', '-q', '--hard', BASE);
const diverged = structuredClone(task);
diverged.dispatch_contract.plan_version = 2;
diverged.dispatch_contract.approval_ref = 'OWNER-FIX-AUD-2';
writeTask(diverged);
commit('fixture: committed plan_version divergence');
const outDiverged = join(TMP, 'dispatch-diverged.md');
const dispatchDiverged = invoke('dispatch', ['--task=task.json', `--out=${outDiverged}`]);
check('A dispatch rejects plan_version divergence (exit 2, no --out)',
  dispatchDiverged.status === 2 && !existsSync(outDiverged) && /plan_version/u.test(dispatchDiverged.stderr),
  { status: dispatchDiverged.status, outExists: existsSync(outDiverged), stderrLine: firstLine(dispatchDiverged.stderr) });

const sentinelDiverged = join(TMP, 'sentinel-diverged');
const runDiverged = managed(['--task=task.json', `--cmd=touch ${sentinelDiverged}`, `--ledger-root=${ledgerDiverged}`, '--json']);
const runDivergedBody = parseJson(runDiverged.stdout);
const divergedSentinel = waitForFile(sentinelDiverged, 3000);
const afterDiverged = ledgerDigest(ledgerDiverged);
check('A managed rejects plan_version divergence (exit 2, input error)',
  runDiverged.status === 2 && runDivergedBody?.ok === false && runDivergedBody?.error?.code === 'input'
    && /plan_version/u.test(runDivergedBody?.error?.message ?? '') && !/internal error/u.test(`${runDiverged.stdout}${runDiverged.stderr}`),
  { status: runDiverged.status, body: runDivergedBody ?? firstLine(runDiverged.stdout), stderrLine: firstLine(runDiverged.stderr) });
check('A managed rejection starts no executor', divergedSentinel === false, { sentinel: sentinelDiverged });
check('A managed rejection leaves ledger byte-identical', afterDiverged === beforeDiverged,
  { beforeSha: sha256(beforeDiverged), afterSha: sha256(afterDiverged), filesBefore: beforeDiverged.split('\n').length, filesAfter: afterDiverged.split('\n').length });

// --- A2: committed task-package bytes no longer match the approved seal -------
git('reset', '-q', '--hard', BASE);
const tampered = structuredClone(task);
tampered.objective = 'FIX-AUD tampered objective';
writeTask(tampered);
commit('fixture: committed content divergence');
const ledgerBytes = join(TMP, 'ledger-bytes-diverged');
const outTampered = join(TMP, 'dispatch-tampered.md');
const dispatchTampered = invoke('dispatch', ['--task=task.json', `--out=${outTampered}`]);
check('A2 dispatch rejects committed content divergence (exit 2, no --out)',
  dispatchTampered.status === 2 && !existsSync(outTampered) && /projection|task_package/u.test(dispatchTampered.stderr),
  { status: dispatchTampered.status, outExists: existsSync(outTampered), stderrLine: firstLine(dispatchTampered.stderr) });
const sentinelTampered = join(TMP, 'sentinel-tampered');
const runTampered = managed(['--task=task.json', `--cmd=touch ${sentinelTampered}`, `--ledger-root=${ledgerBytes}`, '--json']);
const runTamperedBody = parseJson(runTampered.stdout);
const tamperedSentinel = waitForFile(sentinelTampered, 3000);
check('A2 managed rejects committed content divergence (exit 2, input error)',
  runTampered.status === 2 && runTamperedBody?.error?.code === 'input' && !/internal error/u.test(`${runTampered.stdout}${runTampered.stderr}`),
  { status: runTampered.status, body: runTamperedBody ?? firstLine(runTampered.stdout) });
check('A2 managed rejection starts no executor', tamperedSentinel === false, { sentinel: sentinelTampered });
check('A2 managed rejection leaves ledger absent', ledgerDigest(ledgerBytes) === '<absent>',
  { ledger: ledgerDigest(ledgerBytes) });

// --- B: worktree-only byte drift, then restore -------------------------------
git('reset', '-q', '--hard', BASE);
const committedBytes = readFileSync(join(REPO, 'task.json'));
writeFileSync(join(REPO, 'task.json'), Buffer.concat([committedBytes, Buffer.from('\n')]));
const ledgerDrift = join(TMP, 'ledger-drift');
const outDrift = join(TMP, 'dispatch-drift.md');
const dispatchDrift = invoke('dispatch', ['--task=task.json', `--out=${outDrift}`]);
check('B dispatch rejects worktree byte drift (exit 2, no --out)',
  dispatchDrift.status === 2 && !existsSync(outDrift) && /worktree bytes differ/u.test(dispatchDrift.stderr),
  { status: dispatchDrift.status, outExists: existsSync(outDrift), stderrLine: firstLine(dispatchDrift.stderr) });
const sentinelDrift = join(TMP, 'sentinel-drift');
const runDrift = managed(['--task=task.json', `--cmd=touch ${sentinelDrift}`, `--ledger-root=${ledgerDrift}`, '--json']);
const runDriftBody = parseJson(runDrift.stdout);
const driftSentinel = waitForFile(sentinelDrift, 3000);
check('B managed rejects worktree byte drift (exit 2, input error)',
  runDrift.status === 2 && runDriftBody?.error?.code === 'input'
    && /worktree bytes differ/u.test(runDriftBody?.error?.message ?? '') && !/internal error/u.test(`${runDrift.stdout}${runDrift.stderr}`),
  { status: runDrift.status, body: runDriftBody ?? firstLine(runDrift.stdout) });
check('B managed drift rejection starts no executor', driftSentinel === false, { sentinel: sentinelDrift });
check('B managed drift rejection leaves ledger absent', ledgerDigest(ledgerDrift) === '<absent>',
  { ledger: ledgerDigest(ledgerDrift) });

writeFileSync(join(REPO, 'task.json'), committedBytes);
const restored = managed(['--task=task.json', `--ledger-root=${ledgerDrift}`, '--json']);
const restoredBody = parseJson(restored.stdout);
check('B restoring committed bytes accepts the same package',
  restored.status === 0 && restoredBody?.accepted === true,
  { status: restored.status, body: restoredBody ?? firstLine(restored.stdout), stderrLine: firstLine(restored.stderr) });

// --- summary -----------------------------------------------------------------
const failed = checks.filter((row) => !row.ok).map((row) => row.name);
const summary = {
  schemaVersion: 1,
  label: LABEL,
  cli: CLI,
  repoHead: head(),
  baseCommit: BASE,
  checks,
  failed,
  ok: failed.length === 0,
};
console.log('\n--- SUMMARY ---');
console.log(JSON.stringify(summary, null, 2));
if (!KEEP) rmSync(TMP, { recursive: true, force: true });
else console.log(`kept: ${TMP}`);
process.exit(failed.length === 0 ? 0 : 1);
