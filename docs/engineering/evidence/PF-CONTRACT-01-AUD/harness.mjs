#!/usr/bin/env node
/**
 * PF-CONTRACT-01-AUD independent harness.
 *
 * Builds a throw-away git repository from scratch, reconstructs the seal from a
 * placeholder (64 zeros) using an independent canonical-JSON implementation, then
 * replays the tamper matrix through the real CLI entry points. It never imports the
 * implementation under test: every check spawns `node <cli> dispatch|run`.
 *
 * Usage:
 *   node harness.mjs --cli=/path/to/src/cli.ts [--label=current]
 *
 * Exit 0 = every expected rejection/acceptance held and no side effect leaked.
 * Exit 1 = at least one probe failed (the summary names each one).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync,
  symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const inline = argv.find((value) => value.startsWith(`--${name}=`));
  if (inline !== undefined) return inline.slice(name.length + 3);
  const index = argv.indexOf(`--${name}`);
  return index === -1 ? fallback : argv[index + 1];
}
const CLI = resolve(arg('cli', join(process.cwd(), 'src/cli.ts')));
const LABEL = arg('label', 'current');
const KEEP = argv.includes('--keep');

const TMP = mkdtempSync(join(tmpdir(), 'pf-seal-aud-'));
const REPO = join(TMP, 'repo');
const OPERATOR = join(TMP, 'operator-home');
const SEAL = join(TMP, 'seal-v1.json');
const SEAL2 = join(TMP, 'seal-v2.json');
const SEAL_SWAP = join(TMP, 'seal-swap.json');
const SENTINEL = join(TMP, 'executor-started');
const MODELS = join(TMP, 'models.json');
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
const gitBuffer = (...args) => execFileSync('git', args, { cwd: REPO, env: GIT_ENV, timeout: 120000 });
const gitHead = () => git('rev-parse', 'HEAD').trim();

const FILES = {
  'gate.json': Buffer.from('{"steps":[{"id":"check","command":"true"}]}\n'),
  'package.json': Buffer.from('{"name":"audit-fixture","version":"1.0.0"}\n'),
  'docs/plan.md': Buffer.from('# freeze plan\n\nApproved scope.\n'),
  'scripts/check.sh': Buffer.from('#!/bin/sh\nexit 0\n'),
  'settings/check.json': Buffer.from('{"strict":true}\n'),
  'tests/check.ts': Buffer.from('export const ok = true;\n'),
  'fixtures/sample.bin': Buffer.from([0, 255, 10, 1, 2, 3, 0]),
  'probes/independent.txt': Buffer.from('independent probe v1\n'),
  'src/main.ts': Buffer.from('export {};\n'),
};

mkdirSync(REPO, { recursive: true });
git('init', '-q');
for (const path of Object.keys(FILES)) {
  const absolute = join(REPO, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, FILES[path]);
}

const task = {
  id: 'T-AUD-SEAL',
  title: 'Audit seal probe package',
  role: 'builder',
  objective: 'AUDIT-ORIGINAL-OBJECTIVE',
  risk: 'L1',
  allowed_paths: ['src/**'],
  forbidden_paths: ['.env'],
  criteria: [
    { id: 'C1', statement: 'first criterion', evidence: 'probe' },
    { id: 'C2', statement: 'second criterion' },
  ],
  doc_impact: { note: 'fixture only' },
  dispatch_contract: {
    schema_version: 1,
    plan_version: 1,
    approval_ref: 'OWNER-AUD-1',
    seal_path: SEAL,
    seal_sha256: ZERO,
    protected_paths: ['probes/**'],
    probe_ids: ['PROBE-AUD-1'],
  },
};

const writeTask = (name = 'task.json') => writeFileSync(join(REPO, name), JSON.stringify(task, null, 2));
const writeFile = (path, bytes) => {
  const absolute = join(REPO, path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, bytes);
};
const fileHash = (path) => sha256(readFileSync(join(REPO, path)));
const projection = (taskObject = task) => {
  const { seal_sha256: _pointer, ...contract } = taskObject.dispatch_contract;
  return sha256(canonical({ ...taskObject, dispatch_contract: contract }));
};

const ASSET_PATHS = [
  ['gate', 'gate.json'],
  ['package_manifest', 'package.json'],
  ['plan', 'docs/plan.md'],
  ['script', 'scripts/check.sh'],
  ['config', 'settings/check.json'],
  ['test', 'tests/check.ts'],
  ['fixture', 'fixtures/sample.bin'],
];

function buildSeal(options = {}) {
  const taskObject = options.taskObject ?? task;
  const planVersion = options.planVersion ?? 1;
  const approvalRef = options.approvalRef ?? 'OWNER-AUD-1';
  const dropRoles = options.dropRoles ?? [];
  const probeAuthor = options.probeAuthor ?? 'auditor';
  const probeCustodian = options.probeCustodian ?? 'ops';
  const probes = options.probes ?? [{
    probe_id: 'PROBE-AUD-1',
    author: probeAuthor,
    custodian: probeCustodian,
    handoff_ref: 'handoff-aud-1',
    path: 'probes/independent.txt',
    sha256: fileHash('probes/independent.txt'),
  }];
  return {
    schema_version: 1,
    task_id: taskObject.id,
    plan_version: planVersion,
    approval: {
      ref: approvalRef,
      approver: 'owner',
      approved_at: '2026-12-05T10:00:00+08:00',
      scope: `${taskObject.id} only`,
    },
    criteria_sha256: sha256(canonical(taskObject.criteria)),
    assets: [
      { role: 'task_package', path: 'task.json', sha256: projection(taskObject) },
      ...ASSET_PATHS
        .filter(([role]) => !dropRoles.includes(role))
        .map(([role, path]) => ({ role, path, sha256: fileHash(path) })),
    ],
    probes,
  };
}

function sealBytes(seal) {
  return Buffer.from(`${JSON.stringify(seal, null, 2)}\n`);
}
function writeSeal(path, bytes) {
  writeFileSync(path, bytes);
  return sha256(bytes);
}
function sealAndPoint(seal, path = SEAL) {
  const bytes = sealBytes(seal);
  writeSeal(path, bytes);
  task.dispatch_contract.seal_path = path;
  task.dispatch_contract.seal_sha256 = sha256(bytes);
  writeTask();
}
function commit(message) {
  git('add', '-A');
  git('commit', '-qm', message);
}

// Reconstruct from the placeholder pointer: the projection is fixed before the
// seal hash is known and must not change once the pointer is written.
writeTask();
const placeholderProjection = projection();
const baseSeal = buildSeal();
const baseSealBytes = sealBytes(baseSeal);
writeSeal(SEAL, baseSealBytes);
task.dispatch_contract.seal_sha256 = sha256(baseSealBytes);
writeTask();
commit('fixture: base sealed package');
const BASE = gitHead();
const originalTaskBytes = readFileSync(join(REPO, 'task.json'));

// A fake executor records that it was started and captures the prompt it receives.
writeFileSync(MODELS, JSON.stringify({
  schemaVersion: 1,
  executors: {
    fake: {
      command: [process.execPath, '-e',
        `const fs=require('node:fs');let s='';process.stdin.on('data',(d)=>s+=d);process.stdin.on('end',()=>{fs.writeFileSync(${JSON.stringify(SENTINEL)},s);});process.exit(0);`],
    },
  },
  models: { fake: { executor: 'fake', model: 'audit' } },
  profiles: { builder: { prefer: ['fake'] } },
}));

const ENV = { ...process.env, FLOW_HOME: OPERATOR };
function cleanSideEffects() {
  rmSync(SENTINEL, { force: true });
  rmSync(OPERATOR, { recursive: true, force: true });
  for (const name of ['agent-runs.jsonl', 'quota.jsonl']) {
    rmSync(join(REPO, 'docs/engineering/evidence', name), { force: true });
  }
}
function resetBase() {
  cleanSideEffects();
  git('reset', '-q', '--hard', BASE);
  git('clean', '-fdq');
  writeSeal(SEAL, baseSealBytes);
  writeSeal(SEAL2, baseSealBytes);
  // The on-disk task is authoritative; reload it so mutations never leak between cases.
  const fresh = JSON.parse(readFileSync(join(REPO, 'task.json'), 'utf8'));
  for (const key of Object.keys(task)) delete task[key];
  Object.assign(task, fresh);
}
function sideEffectState() {
  return {
    sentinel: existsSync(SENTINEL),
    operatorHome: existsSync(OPERATOR),
    repoAgentRuns: existsSync(join(REPO, 'docs/engineering/evidence/agent-runs.jsonl')),
    repoQuota: existsSync(join(REPO, 'docs/engineering/evidence/quota.jsonl')),
  };
}
function anySideEffect(state = sideEffectState()) {
  return state.sentinel || state.operatorHome || state.repoAgentRuns || state.repoQuota;
}

function invoke(command, { taskPath = 'task.json', out, extra = [] } = {}) {
  const args = [process.execPath, CLI, command, `--task=${taskPath}`, ...extra];
  if (out !== undefined) args.push(`--out=${out}`);
  return spawnSync(args[0], args.slice(1), {
    cwd: REPO, env: ENV, encoding: 'utf8', timeout: 120000,
  });
}
const runInvoke = (taskPath = 'task.json') => invoke('run', {
  taskPath, extra: [`--models=${MODELS}`, '--profile=builder'],
});

const results = [];
function record(name, expected, details) {
  const ok = details.ok === true;
  results.push({ name, expected, ok, ...details });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` :: ${JSON.stringify(details)}`}`);
}
function noStack(stderr) {
  return !/^\s+at /m.test(stderr);
}

function expectReject(name, pattern, mutate, options = {}) {
  resetBase();
  mutate();
  if (options.commit !== false) commit(name);
  const out = join(TMP, `out-${name.replace(/[^a-z0-9-]+/gi, '_')}.md`);
  const dispatch = invoke('dispatch', { taskPath: options.taskPath, out });
  const run = runInvoke(options.taskPath);
  const state = sideEffectState();
  const stderr = `${dispatch.stderr}\n${run.stderr}`;
  const details = {
    dispatchStatus: dispatch.status,
    runStatus: run.status,
    stdoutEmpty: dispatch.stdout === '' && run.stdout === '',
    outAbsent: !existsSync(out),
    sideEffects: state,
    stderrMatch: pattern.test(dispatch.stderr),
    noStack: noStack(stderr),
    stderrLine: dispatch.stderr.split('\n')[0],
  };
  details.ok = details.dispatchStatus === 2 && details.runStatus === 2 && details.stdoutEmpty
    && details.outAbsent && !anySideEffect(state) && details.stderrMatch && details.noStack;
  record(name, 'reject exit 2, no prompt/out/executor/ledger', details);
  return details;
}
function expectAccept(name, mutate, options = {}) {
  resetBase();
  mutate();
  commit(name);
  const out = join(TMP, `out-${name.replace(/[^a-z0-9-]+/gi, '_')}.md`);
  const dispatch = invoke('dispatch', { out });
  const prompt = existsSync(out) ? readFileSync(out, 'utf8') : '';
  const details = {
    dispatchStatus: dispatch.status,
    outWritten: existsSync(out),
    promptHasId: prompt.includes('T-AUD-SEAL'),
    promptHasObjective: prompt.includes(options.objective ?? 'AUDIT-ORIGINAL-OBJECTIVE'),
    stderrLine: dispatch.stderr.split('\n')[0],
  };
  details.ok = details.dispatchStatus === 0 && details.outWritten && details.promptHasId
    && (options.objective === null || details.promptHasObjective);
  record(name, 'accept exit 0, prompt written', details);
  return { details, prompt };
}

const appendByte = (path) => writeFileSync(join(REPO, path), Buffer.concat([readFileSync(join(REPO, path)), Buffer.from([0xfe])]));

try {
  // --- C1 / C3: valid sealed dispatch from an independently generated seal.
  resetBase();
  const out = join(TMP, 'valid.md');
  const valid = invoke('dispatch', { out });
  const validPrompt = existsSync(out) ? readFileSync(out, 'utf8') : '';
  record('valid sealed dispatch', 'exit 0 and prompt rendered', {
    dispatchStatus: valid.status,
    outWritten: existsSync(out),
    promptHasId: validPrompt.includes('T-AUD-SEAL'),
    promptHasObjective: validPrompt.includes('AUDIT-ORIGINAL-OBJECTIVE'),
    validSealSha256: sha256(baseSealBytes),
    placeholderProjection: placeholderProjection,
    finalProjection: projection(),
    stderrLine: valid.stderr.split('\n')[0],
    ok: valid.status === 0 && existsSync(out) && validPrompt.includes('T-AUD-SEAL')
      && validPrompt.includes('AUDIT-ORIGINAL-OBJECTIVE') && placeholderProjection === projection(),
  });

  // --- C1: every bound element tampered in a committed HEAD blob is rejected.
  expectReject('C1 task_package projection', /task_package.*projection/, () => {
    task.objective = 'AUDIT-TAMPERED-OBJECTIVE';
    writeTask();
  });
  expectReject('C1 criteria', /criteria_sha256 does not match/, () => {
    task.criteria.reverse();
    writeTask();
  });
  for (const [role, path] of ASSET_PATHS) {
    expectReject(`C1 asset ${role} ${path}`, new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*HEAD blob`), () => appendByte(path));
  }
  expectReject('C1 probe bytes', /independent\.txt.*HEAD blob/, () => appendByte('probes/independent.txt'));
  expectReject('C1 probe author==custodian', /different author and custodian/, () => {
    sealAndPoint(buildSeal({ probeAuthor: 'auditor', probeCustodian: 'auditor' }));
  });
  expectReject('C1 probe IDs missing', /missing: PROBE-AUD-1/, () => {
    sealAndPoint(buildSeal({ probes: [] }));
  });
  expectReject('C1 probe IDs extra', /extra: P2/, () => {
    writeFile('probes/p2.txt', Buffer.from('second probe\n'));
    sealAndPoint(buildSeal({
      probes: [
        { probe_id: 'PROBE-AUD-1', author: 'auditor', custodian: 'ops', handoff_ref: 'h1', path: 'probes/independent.txt', sha256: fileHash('probes/independent.txt') },
        { probe_id: 'P2', author: 'auditor', custodian: 'ops', handoff_ref: 'h2', path: 'probes/p2.txt', sha256: fileHash('probes/p2.txt') },
      ],
    }));
  });
  expectReject('C1 probe not in protected_paths', /not covered by dispatch_contract\.protected_paths/, () => {
    sealAndPoint(buildSeal({
      probes: [{ probe_id: 'PROBE-AUD-1', author: 'auditor', custodian: 'ops', handoff_ref: 'h1', path: 'scripts/check.sh', sha256: fileHash('scripts/check.sh') }],
    }));
  });
  expectReject('C1 probe overlaps allowed_paths', /overlaps allowed_paths/, () => {
    task.allowed_paths = ['src/**', 'probes/independent*'];
    sealAndPoint(buildSeal({}));
  });
  expectAccept('C3 empty probes and protected paths allowed', () => {
    task.dispatch_contract.protected_paths = [];
    task.dispatch_contract.probe_ids = [];
    sealAndPoint(buildSeal({ probes: [] }));
  });
  expectReject('C3 asset symlink at HEAD', /scripts\/link\.sh.*committed regular file/, () => {
    symlinkSync('check.sh', join(REPO, 'scripts/link.sh'));
    const seal = buildSeal();
    const script = seal.assets.find((asset) => asset.role === 'script');
    script.path = 'scripts/link.sh';
    script.sha256 = sha256(Buffer.from('check.sh\n'));
    sealAndPoint(seal);
  });
  expectReject('C3 required gate role missing', /role gate/, () => {
    sealAndPoint(buildSeal({ dropRoles: ['gate'] }));
  });
  expectReject('C3 required task_package role missing', /role task_package/, () => {
    const seal = buildSeal();
    seal.assets = seal.assets.filter((asset) => asset.role !== 'task_package');
    sealAndPoint(seal);
  });
  expectReject('C3 required package_manifest role missing', /role package_manifest/, () => {
    sealAndPoint(buildSeal({ dropRoles: ['package_manifest'] }));
  });
  expectReject('C3 seal task_id mismatch', /task_id must match/, () => {
    const seal = buildSeal();
    seal.task_id = 'OTHER-TASK';
    sealAndPoint(seal);
  });
  expectReject('C3 seal approval_ref mismatch', /approval\.ref must match/, () => {
    sealAndPoint(buildSeal({ approvalRef: 'OWNER-OTHER' }));
  });
  expectReject('C3 seal schema_version', /schema_version must be 1/, () => {
    const seal = buildSeal();
    seal.schema_version = 2;
    sealAndPoint(seal);
  });
  expectReject('C3 plan_version stale seal', /plan_version must match dispatch_contract\.plan_version 2/, () => {
    task.dispatch_contract.plan_version = 2;
    task.dispatch_contract.approval_ref = 'OWNER-AUD-2';
    writeTask();
  });

  // --- C3: seal location, shape and raw-byte binding.
  expectReject('C3 seal inside repository', /outside the repository/, () => {
    const inside = join(REPO, 'seal-inside.json');
    writeFileSync(inside, baseSealBytes);
    task.dispatch_contract.seal_path = inside;
    task.dispatch_contract.seal_sha256 = sha256(baseSealBytes);
    writeTask();
  });
  expectReject('C3 seal symlink', /without a file symlink/, () => {
    const link = join(TMP, 'seal-link.json');
    try { rmSync(link); } catch {}
    symlinkSync(SEAL, link);
    task.dispatch_contract.seal_path = link;
    task.dispatch_contract.seal_sha256 = sha256(baseSealBytes);
    writeTask();
  });
  expectReject('C3 seal missing', /readable regular file/, () => {
    task.dispatch_contract.seal_path = join(TMP, 'no-such-seal.json');
    task.dispatch_contract.seal_sha256 = ZERO;
    writeTask();
  });
  expectReject('C3 seal BOM', /UTF-8 JSON without a BOM/, () => {
    const withBom = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), baseSealBytes]);
    writeSeal(SEAL, withBom);
    task.dispatch_contract.seal_sha256 = sha256(withBom);
    writeTask();
  });
  expectReject('C3 seal raw-byte hash', /seal_sha256 does not match the original bytes/, () => {
    task.dispatch_contract.seal_sha256 = ZERO;
    writeTask();
  });
  expectReject('C3 task worktree differs from HEAD', /worktree bytes differ/, () => {
    task.objective = 'AUDIT-DIRTY-WORKTREE';
    writeTask();
  }, { commit: false });
  expectReject('C3 task not committed at HEAD', /committed regular file at HEAD/, () => {
    git('rm', '-q', 'task.json');
    git('commit', '-qm', 'remove task');
    writeTask('task2.json');
  }, { taskPath: 'task2.json', commit: false });

  // --- C3 counterexamples that the tool accepts (documented limitations).
  const swap = expectAccept('C3 same-version seal swap accepted', () => {
    task.objective = 'AUDIT-SWAPPED-AT-SAME-VERSION';
    task.dispatch_contract.seal_path = SEAL_SWAP;
    sealAndPoint(buildSeal({}), SEAL_SWAP);
  }, { objective: 'AUDIT-SWAPPED-AT-SAME-VERSION' });

  resetBase();
  appendByte('gate.json');
  const dirtyOut = join(TMP, 'dirty-asset.md');
  const dirty = invoke('dispatch', { out: dirtyOut });
  record('C3 uncommitted asset bytes accepted (HEAD-blob semantics)', 'accept exit 0; worktree tamper not bound', {
    dispatchStatus: dirty.status,
    outWritten: existsSync(dirtyOut),
    worktreeGateSha256: sha256(readFileSync(join(REPO, 'gate.json'))),
    headGateSha256: sha256(gitBuffer('show', `${BASE}:gate.json`)),
    ok: dirty.status === 0 && existsSync(dirtyOut),
  });

  // --- C1: plan_version bump preserves old evidence and permits re-approval.
  resetBase();
  const oldSealBytes = readFileSync(SEAL);
  const oldPromptOut = join(TMP, 'rotation-old.md');
  const oldDispatch = invoke('dispatch', { out: oldPromptOut });
  const oldPromptBytes = readFileSync(oldPromptOut);
  const oldCommit = gitHead();
  const oldTaskBlob = gitBuffer('show', `${oldCommit}:task.json`);
  task.dispatch_contract.plan_version = 2;
  task.dispatch_contract.approval_ref = 'OWNER-AUD-2';
  writeTask();
  commit('rotation: bump plan version');
  const stale = invoke('dispatch');
  task.dispatch_contract.seal_path = SEAL2;
  sealAndPoint(buildSeal({ planVersion: 2, approvalRef: 'OWNER-AUD-2' }), SEAL2);
  commit('rotation: reapproved seal v2');
  const newOut = join(TMP, 'rotation-new.md');
  const fresh = invoke('dispatch', { out: newOut });
  const oldSealAfter = readFileSync(SEAL);
  const preservation = {
    oldDispatchStatus: oldDispatch.status,
    oldSealPreserved: oldSealBytes.equals(oldSealAfter),
    oldPromptPreserved: oldPromptBytes.equals(readFileSync(oldPromptOut)),
    oldTaskBlobReadable: oldTaskBlob.equals(originalTaskBytes),
    staleStatus: stale.status,
    staleStderrLine: stale.stderr.split('\n')[0],
    staleMentionsPlanVersion: /plan_version.*2/.test(stale.stderr),
    freshStatus: fresh.status,
    freshPromptWritten: existsSync(newOut) && readFileSync(newOut, 'utf8').includes('T-AUD-SEAL'),
    oldSealStillRejectedAtNewVersion: stale.status === 2,
  };
  preservation.ok = preservation.oldDispatchStatus === 0 && preservation.oldSealPreserved
    && preservation.oldPromptPreserved && preservation.oldTaskBlobReadable
    && preservation.staleStatus === 2 && preservation.staleMentionsPlanVersion
    && preservation.freshStatus === 0 && preservation.freshPromptWritten;
  record('C1 plan_version rotation preserves evidence', 'old seal/prompt/commit retained; stale rejects; reapproved accepts', preservation);

  // --- C3: prove the projection excludes exactly seal_sha256 and nothing else.
  resetBase();
  const projectionBase = projection();
  const pointerChanged = JSON.parse(JSON.stringify(task));
  pointerChanged.dispatch_contract.seal_sha256 = 'f'.repeat(64);
  const extraField = JSON.parse(JSON.stringify(task));
  extraField.dispatch_contract.unexpected = 1;
  const protectedChanged = JSON.parse(JSON.stringify(task));
  protectedChanged.dispatch_contract.protected_paths = ['other/**'];
  const probeIdsChanged = JSON.parse(JSON.stringify(task));
  probeIdsChanged.dispatch_contract.probe_ids = ['OTHER'];
  const approvalChanged = JSON.parse(JSON.stringify(task));
  approvalChanged.dispatch_contract.approval_ref = 'OWNER-OTHER';
  const planVersionChanged = JSON.parse(JSON.stringify(task));
  planVersionChanged.dispatch_contract.plan_version = 2;
  const projectionAudit = {
    base: projectionBase,
    sealSha256OnlyUnchanged: projection(pointerChanged) === projectionBase,
    siblingFieldChangesProjection: projection(extraField) !== projectionBase,
    protectedPathsChangeProjection: projection(protectedChanged) !== projectionBase,
    probeIdsChangeProjection: projection(probeIdsChanged) !== projectionBase,
    approvalRefChangeProjection: projection(approvalChanged) !== projectionBase,
    planVersionChangeProjection: projection(planVersionChanged) !== projectionBase,
  };
  projectionAudit.ok = projectionAudit.sealSha256OnlyUnchanged
    && projectionAudit.siblingFieldChangesProjection
    && projectionAudit.protectedPathsChangeProjection
    && projectionAudit.probeIdsChangeProjection
    && projectionAudit.approvalRefChangeProjection
    && projectionAudit.planVersionChangeProjection;
  record('C3 only seal_sha256 excluded from projection', 'pointer-only change keeps projection; every sibling field changes it', projectionAudit);

  const failures = results.filter((entry) => !entry.ok);
  const summary = {
    schemaVersion: 1,
    label: LABEL,
    cli: CLI,
    repo: REPO,
    baseCommit: BASE,
    checks: results.length,
    failed: failures.length,
    failures: failures.map((entry) => entry.name),
    swapAccepted: swap.details.dispatchStatus === 0,
    results,
  };
  console.log('\n=== SUMMARY ===');
  console.log(JSON.stringify(summary, null, 2));
  if (!KEEP) rmSync(TMP, { recursive: true, force: true });
  else console.log(`kept: ${TMP}`);
  process.exit(failures.length === 0 ? 0 : 1);
} catch (error) {
  console.error(error);
  if (!KEEP) rmSync(TMP, { recursive: true, force: true });
  process.exit(2);
}
