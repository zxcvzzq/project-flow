/**
 * PF-GATE-01B-AUD · independent reconstruction driver for C1/C2/C3.
 *
 * This driver is written by the auditor from the shipped D source (read-only).
 * It builds synthetic Git repositories under an isolated temporary root, places
 * synthetic approvals/archives outside those repositories, invokes the real CLI
 * (`node src/cli.ts gate ...`) as a child process and records process-level exit
 * codes plus before/after byte snapshots.
 *
 * Output: docs/engineering/evidence/PF-GATE-01B-AUD/raw/formal-probe.json
 *         docs/engineering/evidence/PF-GATE-01B-AUD/raw/formal-probe.log
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
  chmodSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = '/Applications/My_everything/dsh/project-flow-gate01b-aud';
const OUT = join(REPO, 'docs/engineering/evidence/PF-GATE-01B-AUD');
const CLI = join(REPO, 'src', 'cli.ts');
const WORK = process.env.AUDIT_WORK ?? join(tmpdir(), 'pf-gate01b-aud-work');
const RUN_LOG_REL = join('docs', 'engineering', 'evidence', 'runs.jsonl');
const DEFAULT_REPORT_REL = join('docs', 'engineering', 'evidence', 'gate-latest.json');

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });
mkdirSync(join(OUT, 'raw'), { recursive: true });

const core = await import(pathToFileURL(join(REPO, 'src', 'core', 'gate.ts')).href);

const records = [];
const failures = [];
const t0 = Date.now();

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function git(dir, args) {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${result.stderr}`);
  return (result.stdout ?? '').trim();
}

function configureRepo(dir) {
  git(dir, ['config', 'user.name', 'audit fixture']);
  git(dir, ['config', 'user.email', 'audit@example.invalid']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
}

function commitAll(dir, message) {
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-m', message]);
  return git(dir, ['rev-parse', 'HEAD']);
}

function fileInfo(path) {
  if (!existsSync(path) && !isSymlink(path)) return null;
  const stats = lstatSync(path);
  if (stats.isSymbolicLink()) {
    const target = readlinkSync(path);
    return { kind: 'symlink', target, sha256: sha256(Buffer.from(target)) };
  }
  if (stats.isDirectory()) {
    return { kind: 'dir', mode: (stats.mode & 0o777).toString(8), entries: readdirSync(path).sort() };
  }
  const bytes = readFileSync(path);
  return { kind: 'file', mode: (stats.mode & 0o777).toString(8), size: bytes.length, sha256: sha256(bytes) };
}

function isSymlink(path) {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function readlinkSafe(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
}

function tree(root) {
  const out = [];
  if (!existsSync(root)) return out;
  const walk = (dir, prefix) => {
    for (const name of readdirSync(dir).sort()) {
      const abs = join(dir, name);
      const rel = prefix === '' ? name : `${prefix}/${name}`;
      const stats = lstatSync(abs);
      if (stats.isDirectory()) {
        out.push({ path: rel, kind: 'dir', mode: (stats.mode & 0o777).toString(8) });
        walk(abs, rel);
      } else if (stats.isFile()) {
        const bytes = readFileSync(abs);
        out.push({ path: rel, kind: 'file', size: bytes.length, sha256: sha256(bytes) });
      } else {
        out.push({ path: rel, kind: 'other' });
      }
    }
  };
  walk(root, '');
  return out;
}

function snap(fx) {
  return {
    gitStatus: git(fx.repo, ['status', '--porcelain', '-uall']),
    head: git(fx.repo, ['rev-parse', 'HEAD']),
    report: fileInfo(fx.reportPath),
    runLog: fileInfo(join(fx.repo, RUN_LOG_REL)),
    archive: tree(fx.archive),
    checkSentinel: fileInfo(fx.checkSentinel),
    stepTrace: fileInfo(fx.trace),
    driftMarker: fileInfo(fx.driftMarker),
  };
}

function stepCommand(trace, tag, exitCode = 0, options = {}) {
  const parts = [
    'const fs=require("node:fs");',
    `fs.appendFileSync(${JSON.stringify(trace)},${JSON.stringify(tag + '\n')});`,
  ];
  if (options.mutate !== undefined) {
    parts.push(`fs.writeFileSync(${JSON.stringify(options.mutate.path)},${JSON.stringify(options.mutate.content)});`);
  }
  if (options.sleepMs !== undefined) {
    parts.push(`Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,${options.sleepMs});`);
  }
  if (options.stdout !== undefined) parts.push(`process.stdout.write(${JSON.stringify(options.stdout)});`);
  parts.push(`process.exit(${exitCode});`);
  return `node -e '${parts.join('')}'`;
}

function envCheckCommand(checkSentinel, options = {}) {
  const parts = ['const fs=require("node:fs");'];
  if (options.failAlways === true) {
    parts.push('process.exit(1);');
  } else if (options.failWhenExists !== undefined) {
    parts.push(`if(fs.existsSync(${JSON.stringify(options.failWhenExists)}))process.exit(1);`);
  }
  parts.push(`fs.appendFileSync(${JSON.stringify(checkSentinel)},"c");`);
  parts.push('process.stdout.write("env-ok");');
  return `node -e '${parts.join('')}'`;
}

function environmentConfig(id, checkSentinel, options = {}) {
  return {
    id,
    inheritEnv: ['PATH', 'HOME', 'TMPDIR'],
    vars: {},
    recheckBeforeEachStep: options.recheckBeforeEachStep === true,
    checks: [
      {
        id: 'env-probe',
        command: envCheckCommand(checkSentinel, options.check),
        expectContains: ['env-ok'],
        timeoutMs: 10000,
      },
    ],
  };
}

function makeFixture(options = {}) {
  const base = mkdtempSync(join(WORK, 'case.'));
  const repo = join(base, 'repo');
  const custody = join(base, 'custody');
  const archive = options.archiveDir ?? join(base, 'archive');
  const checkSentinel = join(base, 'check.sentinel');
  const trace = join(base, 'trace.txt');
  const driftMarker = join(base, 'drift.marker');
  mkdirSync(repo);
  mkdirSync(custody);
  mkdirSync(archive, { recursive: true });
  git(repo, ['init', '-b', 'main']);
  configureRepo(repo);
  writeFileSync(join(repo, 'guard.txt'), 'guard-v1\n', 'utf8');
  writeFileSync(join(repo, 'fixture.txt'), 'fixture\n', 'utf8');
  writeFileSync(join(repo, '.gitignore'), 'target.txt\n', 'utf8');
  mkdirSync(join(repo, 'docs'), { recursive: true });
  writeFileSync(join(repo, 'docs', 'keep.txt'), 'keep\n', 'utf8');

  const stepSpecs = options.stepSpecs ?? [
    { id: 'first', tag: 'first', exitCode: 0 },
    { id: 'second', tag: 'second', exitCode: 0 },
  ];
  const steps = stepSpecs.map((spec) => ({
    id: spec.id,
    name: spec.id,
    command: stepCommand(trace, spec.tag ?? spec.id, spec.exitCode ?? 0, spec),
    ...(spec.timeoutMs !== undefined ? { timeoutMs: spec.timeoutMs } : {}),
  }));
  const formalCases = steps.map((step, index) => ({
    stepId: step.id,
    checkId: options.checkIds?.[index] ?? `CHECK-${step.id.toUpperCase()}`,
    caseId: options.caseIds?.[index] ?? `CASE-${step.id.toUpperCase()}`,
    expectedExit: options.expectedExits?.[index] ?? 0,
  }));
  const environment =
    options.environment === null
      ? undefined
      : options.environment ?? environmentConfig(options.environmentId ?? 'aud-env-1', checkSentinel, options.envOptions);
  const configCases = options.configCases === undefined ? formalCases : options.configCases;
  const config = options.configWithoutFormal === true
    ? { steps, ...(environment !== undefined ? { environment } : {}) }
    : {
        steps,
        ...(environment !== undefined ? { environment } : {}),
        formal: {
          schemaVersion: 1,
          approvalPath: options.approvalPath ?? join(custody, 'approval.json'),
          archiveDir: archive,
          approver: options.approver ?? 'aud-approver',
          custodian: options.custodian ?? 'aud-custodian',
          cases: configCases,
          ...(options.formalOverrides ?? {}),
        },
      };
  const configText = options.configText ?? `${JSON.stringify(config, null, 2)}\n`;
  writeFileSync(join(repo, 'gate.json'), configText, 'utf8');

  mkdirSync(join(repo, 'docs', 'engineering', 'evidence'), { recursive: true });
  const head = commitAll(repo, 'audit fixture baseline');
  const runId = options.runId ?? randomBytes(4).toString('hex');
  const approvalCases = options.approvalCases === undefined ? configCases : options.approvalCases;
  const approval = {
    schemaVersion: 1,
    runId,
    approver: options.approver ?? 'aud-approver',
    custodian: options.custodian ?? 'aud-custodian',
    executor: 'aud-executor',
    environmentId: options.approvalEnvironmentId ?? options.environmentId ?? 'aud-env-1',
    head,
    configHash: sha256(Buffer.from(configText)),
    cases: approvalCases,
    objects: options.objects ?? [],
    ...(options.approvalOverrides ?? {}),
  };
  const approvalPath = options.approvalPath ?? join(custody, 'approval.json');
  if (options.writeApproval !== false) {
    writeFileSync(approvalPath, `${JSON.stringify(approval, null, 2)}\n`, 'utf8');
  }
  return {
    base,
    repo,
    custody,
    archive,
    checkSentinel,
    trace,
    driftMarker,
    configPath: join(repo, 'gate.json'),
    configText,
    approvalPath,
    reportPath: join(repo, DEFAULT_REPORT_REL),
    head,
    runId,
    approval,
    steps,
    formalCases,
  };
}

function cliEnv(extra = {}) {
  const env = { ...process.env };
  delete env.FLOW_RUN_ID;
  for (const [key, value] of Object.entries(extra)) env[key] = value;
  return env;
}

function runCli(fx, args, extraEnv = {}) {
  const started = Date.now();
  const argv = [
    CLI,
    'gate',
    '--dir',
    fx.repo,
    '--config',
    fx.configPath,
    '--json',
    ...args,
  ];
  const result = spawnSync(process.execPath, argv, {
    cwd: fx.repo,
    encoding: 'utf8',
    env: cliEnv(extraEnv),
    timeout: 120000,
  });
  return {
    argv,
    cwd: fx.repo,
    env: extraEnv,
    status: result.status,
    signal: result.signal,
    durationMs: Date.now() - started,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    error: result.error === undefined ? null : String(result.error.message),
  };
}

function classify(before, after) {
  const changed = [];
  for (const key of ['report', 'runLog', 'archive', 'checkSentinel', 'stepTrace', 'driftMarker']) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changed.push(key);
  }
  if (before.gitStatus !== after.gitStatus) changed.push('gitStatus');
  return changed;
}

function record(meta) {
  const before = meta.before ?? snap(meta.fx);
  const res = meta.res;
  const after = meta.after ?? snap(meta.fx);
  const combined = `${res.stdout}\n${res.stderr}`;
  const diagnosticHit = meta.diagnostic === undefined ? true : combined.includes(meta.diagnostic);
  const exitHit = res.status === meta.expectedExit;
  const zeroHit = meta.expectZero === true ? classify(before, after).length === 0 : true;
  const verdict = exitHit && diagnosticHit && zeroHit ? 'pass' : 'fail';
  const entry = {
    id: meta.id,
    criterion: meta.criterion,
    checkId: meta.checkId,
    caseId: meta.caseId,
    control: meta.control,
    selector: meta.selector,
    fixture: { base: meta.fx.base, repo: meta.fx.repo, archive: meta.fx.archive, approval: meta.fx.approvalPath },
    runId: meta.fx.runId,
    command: `node ${res.argv.slice(1).join(' ')}`,
    argv: res.argv,
    cwd: res.cwd,
    extraEnv: res.env,
    expected: { exit: meta.expectedExit, diagnostic: meta.diagnostic ?? null, zeroSideEffects: meta.expectZero === true },
    actual: {
      exit: res.status,
      signal: res.signal,
      durationMs: res.durationMs,
      stdout: res.stdout,
      stderr: res.stderr,
      error: res.error,
    },
    before,
    after,
    sideEffects: classify(before, after),
    verdict,
    note: meta.note ?? null,
  };
  records.push(entry);
  if (verdict === 'fail') {
    failures.push({
      id: meta.id,
      expectedExit: meta.expectedExit,
      actualExit: res.status,
      diagnosticHit,
      expectedDiagnostic: meta.diagnostic ?? null,
      sideEffects: entry.sideEffects,
      stdout: res.stdout.slice(0, 800),
      stderr: res.stderr.slice(0, 800),
    });
  }
  return entry;
}

function jsonOf(res) {
  try {
    return JSON.parse(res.stdout.trim());
  } catch {
    return null;
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

// ---------------------------------------------------------------------------
// C1 · preflight / approval binding
// ---------------------------------------------------------------------------

const control = makeFixture();
const c1Control = record({
  id: 'C1-CONTROL-VALID',
  criterion: 'C1',
  checkId: 'APPROVAL-BINDING',
  caseId: 'CONTROL',
  control: 'self',
  selector: 'valid approval + environment + two approved steps',
  fx: control,
  res: runCli(control, ['--formal', '--approval', control.approvalPath]),
  expectedExit: 0,
  diagnostic: '"credentialPath":"',
  expectZero: false,
});
const c1ControlBody = jsonOf({ stdout: c1Control.actual.stdout });
if (c1ControlBody?.formal?.credentialPath) {
  c1Control.credential = c1ControlBody.formal.credentialPath;
}

function negative(id, fx, args, diagnostic, extra = {}) {
  const before = snap(fx);
  return record({
    id,
    criterion: extra.criterion ?? 'C1',
    checkId: extra.checkId ?? 'APPROVAL-BINDING',
    caseId: extra.caseId ?? id,
    control: extra.control ?? 'C1-CONTROL-VALID',
    selector: extra.selector ?? id,
    fx,
    before,
    res: runCli(fx, args ?? ['--formal', '--approval', fx.approvalPath]),
    expectedExit: extra.expectedExit ?? 2,
    diagnostic,
    expectZero: extra.expectZero ?? true,
    note: extra.note ?? null,
  });
}

// 01 SHORT-CASES: config and approval both omit the second step.
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first' },
      { id: 'second', tag: 'second' },
    ],
    configCases: [
      { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
    ],
    approvalCases: [
      { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
    ],
  });
  negative('C1-SHORT-CASES', fx, undefined, 'missing step(s): second');
}

// 01a approval shorter than config
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first' },
      { id: 'second', tag: 'second' },
    ],
    approvalCases: [
      { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
    ],
  });
  negative('C1-APPROVAL-SHORT', fx, undefined, 'formal.cases has 2 row(s) but the approval has 1');
}

// 01b approval extra row
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first' },
      { id: 'second', tag: 'second' },
    ],
    approvalCases: [
      { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
      { stepId: 'second', checkId: 'CHECK-SECOND', caseId: 'CASE-SECOND', expectedExit: 0 },
      { stepId: 'ghost', checkId: 'CHECK-GHOST', caseId: 'CASE-GHOST', expectedExit: 0 },
    ],
  });
  negative('C1-APPROVAL-EXTRA', fx, undefined, 'formal.cases has 2 row(s) but the approval has 3');
}

// 01c duplicate approval row
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first' },
      { id: 'second', tag: 'second' },
    ],
    approvalCases: [
      { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
      { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST-2', expectedExit: 0 },
    ],
  });
  negative('C1-APPROVAL-DUPLICATE', fx, undefined, 'duplicate stepId');
}

// 01d dangling step id, same row count
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first' },
      { id: 'second', tag: 'second' },
    ],
    approvalCases: [
      { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
      { stepId: 'ghost', checkId: 'CHECK-SECOND', caseId: 'CASE-SECOND', expectedExit: 0 },
    ],
  });
  negative('C1-APPROVAL-DANGLING', fx, undefined, 'case row 2 differs');
}

// 01e reordered rows
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first' },
      { id: 'second', tag: 'second' },
    ],
    approvalCases: [
      { stepId: 'second', checkId: 'CHECK-SECOND', caseId: 'CASE-SECOND', expectedExit: 0 },
      { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
    ],
  });
  negative('C1-APPROVAL-REORDER', fx, undefined, 'case row 1 differs');
}

// 01f same rows, check/case attached to the wrong step
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first' },
      { id: 'second', tag: 'second' },
    ],
    approvalCases: [
      { stepId: 'first', checkId: 'CHECK-SECOND', caseId: 'CASE-SECOND', expectedExit: 0 },
      { stepId: 'second', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
    ],
  });
  negative('C1-APPROVAL-MISATTACH', fx, undefined, 'case row 1 differs');
}

// 01g seat mismatch
{
  const fx = makeFixture();
  fx.approval.approver = 'other-approver';
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  negative('C1-SEAT-MISMATCH', fx, undefined, 'approval seats do not match formal config');
}

// 01h environment id mismatch
{
  const fx = makeFixture({ approvalEnvironmentId: 'other-env' });
  negative('C1-ENV-ID-MISMATCH', fx, undefined, 'does not match environment.id');
}

// 02 HEAD-MISMATCH: approve baseline, check out a later clean commit
{
  const fx = makeFixture();
  writeFileSync(join(fx.repo, 'later.txt'), 'later\n', 'utf8');
  const later = commitAll(fx.repo, 'later commit');
  // The fixture helper already wrote the approval at the baseline head; restore it
  // because makeFixture's approval record is rebuilt only from its own options.
  writeFileSync(fx.approvalPath, `${JSON.stringify({ ...fx.approval, head: fx.head }, null, 2)}\n`, 'utf8');
  if (later === fx.head) throw new Error('later commit did not move HEAD');
  negative('C1-HEAD-MISMATCH', fx, undefined, 'approval.head does not match the current HEAD');
}

// 03 CONFIG-MISMATCH: same repository bytes/HEAD, config bytes changed outside repo.
{
  const fx = makeFixture();
  const external = join(fx.custody, 'gate.external.json');
  writeFileSync(external, fx.configText, 'utf8');
  fx.configPath = external;
  writeFileSync(external, `${fx.configText} `, 'utf8');
  negative('C1-CONFIG-MISMATCH', fx, undefined, 'approval.configHash does not match the current config bytes');
}

// 04 OBJECT-MISMATCH: approval carries a stale digest
{
  const fx = makeFixture({
    objects: [{ path: 'guard.txt', sha256: 'a'.repeat(64) }],
  });
  negative('C1-OBJECT-MISMATCH', fx, undefined, 'not the approved');
}

// 04a object is a symlink escaping the repository
{
  const fx = makeFixture();
  const outside = join(fx.base, 'outside.txt');
  writeFileSync(outside, 'outside\n', 'utf8');
  rmSync(join(fx.repo, 'guard.txt'));
  symlinkSync(outside, join(fx.repo, 'guard.txt'));
  commitAll(fx.repo, 'symlink object');
  const sha = sha256(readFileSync(outside));
  fx.approval.head = git(fx.repo, ['rev-parse', 'HEAD']);
  fx.approval.configHash = sha256(Buffer.from(fx.configText));
  fx.approval.objects = [{ path: 'guard.txt', sha256: sha }];
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  negative('C1-OBJECT-ESCAPE', fx, undefined, 'resolves outside the repository');
}

// 04b duplicate approved object
{
  const fx = makeFixture();
  const sha = sha256(readFileSync(join(fx.repo, 'guard.txt')));
  fx.approval.objects = [
    { path: 'guard.txt', sha256: sha },
    { path: 'guard.txt', sha256: sha },
  ];
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  negative('C1-OBJECT-DUPLICATE', fx, undefined, 'listed more than once');
}

// 05 IN-REPO-APPROVAL
{
  const fx = makeFixture();
  const inside = join(fx.repo, 'approval.json');
  writeFileSync(inside, readFileSync(fx.approvalPath));
  const config = readJson(join(fx.repo, 'gate.json'));
  config.formal.approvalPath = inside;
  writeFileSync(join(fx.repo, 'gate.json'), `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  negative('C1-IN-REPO-APPROVAL', fx, ['--formal', '--approval', inside], 'must be outside the repository');
}

// 05a out-of-repo symlink to an in-repo approval
{
  const fx = makeFixture();
  const inside = join(fx.repo, 'approval.json');
  writeFileSync(inside, readFileSync(fx.approvalPath));
  const link = join(fx.custody, 'link-approval.json');
  symlinkSync(inside, link);
  const config = readJson(join(fx.repo, 'gate.json'));
  config.formal.approvalPath = link;
  writeFileSync(join(fx.repo, 'gate.json'), `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  negative('C1-SYMLINK-APPROVAL', fx, ['--formal', '--approval', link], 'must be outside the repository');
}

// 05b archive inside the repository
{
  const fx = makeFixture();
  const insideArchive = join(fx.repo, 'archive-inside');
  mkdirSync(insideArchive);
  const config = readJson(join(fx.repo, 'gate.json'));
  config.formal.archiveDir = insideArchive;
  writeFileSync(join(fx.repo, 'gate.json'), `${JSON.stringify(config, null, 2)}\n`, 'utf8');
  fx.archive = insideArchive;
  negative('C1-IN-REPO-ARCHIVE', fx, undefined, 'must be outside the repository');
}

// 06 STALE-RUN: archive target exists
{
  const fx = makeFixture({ runId: 'aaaa1111' });
  const target = join(fx.archive, fx.runId);
  mkdirSync(target);
  writeFileSync(join(target, 'keep.txt'), 'keep\n', 'utf8');
  const beforeBytes = readFileSync(join(target, 'keep.txt'));
  const entry = negative('C1-STALE-RUN-DIR', fx, undefined, 'already has an archive target');
  entry.note = `pre-existing bytes unchanged=${sha256(beforeBytes) === sha256(readFileSync(join(target, 'keep.txt')))}`;
}

// 06a STALE-RUN: index already names the runId (no directory)
{
  const fx = makeFixture({ runId: 'bbbb2222' });
  const baseEntry = {
    schemaVersion: 1,
    runId: fx.runId,
    issuedAt: new Date().toISOString(),
    credentialSha256: 'b'.repeat(64),
    prevHash: null,
  };
  const entry = { ...baseEntry, entryHash: core.gateIndexEntryHash(baseEntry) };
  writeFileSync(join(fx.archive, 'index.jsonl'), `${JSON.stringify(entry)}\n`, 'utf8');
  negative('C1-STALE-RUN-INDEX', fx, undefined, 'already exists in the archive index');
}

// 06b STALE-RUN: run log already names the runId
{
  const fx = makeFixture({ runId: 'cccc3333' });
  const logPath = join(fx.repo, RUN_LOG_REL);
  mkdirSync(dirname(logPath), { recursive: true });
  const runRecord = {
    schemaVersion: 1,
    runId: fx.runId,
    ts: new Date().toISOString(),
    command: 'gate',
    argv: [],
    cwd: fx.repo,
    actor: 'audit',
    ci: false,
    head: fx.head,
    worktreeHash: sha256(Buffer.from('')),
    worktreeDirty: false,
    configHash: sha256(Buffer.from(fx.configText)),
    ok: true,
    durationMs: 1,
    steps: [],
    toolVersion: 'audit-fixture',
  };
  writeFileSync(logPath, `${JSON.stringify(runRecord)}\n`, 'utf8');
  negative('C1-STALE-RUN-LOG', fx, undefined, 'already present in the run log');
}

// PORCELAIN-DRIFT: two dirty states with identical porcelain text, different bytes
{
  const fx = makeFixture();
  writeFileSync(join(fx.repo, 'guard.txt'), 'drift-a\n', 'utf8');
  const statusA = git(fx.repo, ['status', '--porcelain', '-uall']);
  const shaA = sha256(readFileSync(join(fx.repo, 'guard.txt')));
  const a = negative('C1-PORCELAIN-DRIFT-A', fx, undefined, 'the worktree is dirty');
  writeFileSync(join(fx.repo, 'guard.txt'), 'drift-b\n', 'utf8');
  const statusB = git(fx.repo, ['status', '--porcelain', '-uall']);
  const shaB = sha256(readFileSync(join(fx.repo, 'guard.txt')));
  const beforeB = snap(fx);
  const b = record({
    id: 'C1-PORCELAIN-DRIFT-B',
    criterion: 'C1',
    checkId: 'APPROVAL-BINDING',
    caseId: 'PORCELAIN-DRIFT',
    control: 'C1-CONTROL-VALID',
    selector: 'second dirty state with the same porcelain text, different bytes',
    fx,
    before: beforeB,
    res: runCli(fx, ['--formal', '--approval', fx.approvalPath]),
    expectedExit: 2,
    diagnostic: 'the worktree is dirty',
    expectZero: true,
  });
  b.note = `porcelainA=${JSON.stringify(statusA)} shaA=${shaA} porcelainB=${JSON.stringify(statusB)} shaB=${shaB} sameText=${statusA === statusB} differentBytes=${shaA !== shaB}`;
  a.note = b.note;
  if (statusA !== statusB || shaA === shaB) {
    failures.push({ id: 'C1-PORCELAIN-DRIFT', note: 'porcelain text or bytes did not differ as intended' });
  }
}

// protected --report targets
{
  const fx = makeFixture();
  negative('C1-PROTECTED-REPORT-CONFIG', fx, ['--formal', '--approval', fx.approvalPath, '--report', join(fx.repo, 'gate.json')], 'may not point at a protected formal input');
}
{
  const fx = makeFixture();
  negative('C1-PROTECTED-REPORT-ARCHIVE', fx, ['--formal', '--approval', fx.approvalPath, '--report', join(fx.archive, 'evidence.json')], 'may not point inside the formal archive');
}
{
  const fx = makeFixture();
  negative('C1-PROTECTED-REPORT-APPROVAL', fx, ['--formal', '--approval', fx.approvalPath, '--report', fx.approvalPath], 'may not point at a protected formal input');
}

// The env is injected only for the last call; rebuild that record with the env.
{
  const fx = makeFixture();
  const before = snap(fx);
  const res = runCli(fx, ['--formal', '--approval', fx.approvalPath], { FLOW_RUN_ID: 'deadbeef' });
  record({
    id: 'C1-FLOW-RUN-ID-MISMATCH-REAL',
    criterion: 'C1',
    checkId: 'APPROVAL-BINDING',
    caseId: 'FLOW_RUN_ID',
    control: 'C1-CONTROL-VALID',
    selector: 'explicit FLOW_RUN_ID=deadbeef',
    fx,
    before,
    res,
    expectedExit: 2,
    diagnostic: 'does not match approval.runId',
    expectZero: true,
  });
}

// no environment block
{
  const fx = makeFixture({ environment: null });
  negative('C1-NO-ENVIRONMENT', fx, undefined, 'requires an environment block');
}

// no formal block
{
  const fx = makeFixture({ configWithoutFormal: true });
  negative('C1-NO-FORMAL', fx, undefined, 'gate config has no formal block');
}

// approval missing / directory / unreadable
{
  const fx = makeFixture({ writeApproval: false });
  negative('C1-APPROVAL-MISSING', fx, undefined, 'cannot be read');
}
{
  const fx = makeFixture();
  rmSync(fx.approvalPath);
  mkdirSync(fx.approvalPath);
  negative('C1-APPROVAL-IS-DIR', fx, undefined, 'is not a regular file');
}
{
  const fx = makeFixture();
  rmSync(fx.archive, { recursive: true, force: true });
  negative('C1-ARCHIVE-MISSING', fx, undefined, 'cannot be read');
}

// --dir is a subdirectory of the Git root
{
  const fx = makeFixture();
  const sub = join(fx.repo, 'docs');
  const before = snap(fx);
  const res = spawnSync(process.execPath, [CLI, 'gate', '--dir', sub, '--config', fx.configPath, '--json', '--formal', '--approval', fx.approvalPath], {
    cwd: fx.repo,
    encoding: 'utf8',
    env: cliEnv(),
  });
  record({
    id: 'C1-DIR-SUBDIR',
    criterion: 'C1',
    checkId: 'APPROVAL-BINDING',
    caseId: 'DIR-SUBDIR',
    control: 'C1-CONTROL-VALID',
    selector: '--dir points at a subdirectory',
    fx,
    before,
    res: { argv: [CLI, 'gate', '--dir', sub], cwd: fx.repo, env: {}, status: res.status, signal: res.signal, durationMs: 0, stdout: res.stdout ?? '', stderr: res.stderr ?? '', error: null },
    expectedExit: 2,
    diagnostic: 'Git repository root',
    expectZero: true,
  });
}

// --report is an existing directory: does preflight reject before running?
{
  const fx = makeFixture();
  const rec = negative('C1-REPORT-IS-DIR', fx, ['--formal', '--approval', fx.approvalPath, '--report', join(fx.repo, 'docs')], 'Report path is a directory', {
    expectZero: false,
    note: 'probe for whether a bad --report path is rejected before environment/step execution',
  });
  rec.expected.zeroSideEffects = true;
  rec.expectedDiagnosticBeforeExecution = 'Report path is a directory, not a file.';
  rec.executionObserved = {
    checkSentinelExists: existsSync(fx.checkSentinel),
    stepTraceExists: existsSync(fx.trace),
    stepTrace: existsSync(fx.trace) ? readFileSync(fx.trace, 'utf8') : '',
  };
  if (existsSync(fx.checkSentinel) || existsSync(fx.trace)) {
    rec.verdict = 'fail';
    rec.note = `${rec.note}; environment/step side effects occurred before the report-path error`;
  }
}

// --report parent is an ordinary file
{
  const fx = makeFixture();
  const rec = negative('C1-REPORT-PARENT-FILE', fx, ['--formal', '--approval', fx.approvalPath, '--report', join(fx.repo, 'fixture.txt', 'child.json')], 'Failed to create the report directory', {
    expectZero: false,
    note: 'probe for whether a non-directory report parent is rejected before environment/step execution',
  });
  rec.expected.zeroSideEffects = true;
  rec.executionObserved = {
    checkSentinelExists: existsSync(fx.checkSentinel),
    stepTraceExists: existsSync(fx.trace),
    stepTrace: existsSync(fx.trace) ? readFileSync(fx.trace, 'utf8') : '',
  };
  if (existsSync(fx.checkSentinel)) {
    rec.verdict = 'fail';
    rec.note = `${rec.note}; environment/step side effects occurred before the report-path error`;
  }
}

// MID-RUN-DRIFT: an approved object changes while the run is executing
{
  const guard = join(WORK, 'mid-run-guard');
  const base = makeFixture({
    objects: [],
    stepSpecs: [
      { id: 'first', tag: 'first', mutate: { path: 'guard.txt', content: 'drifted\n' } },
      { id: 'second', tag: 'second' },
    ],
  });
  base.approval.objects = [{ path: 'guard.txt', sha256: sha256('guard-v1\n') }];
  writeFileSync(base.approvalPath, `${JSON.stringify(base.approval, null, 2)}\n`, 'utf8');
  const rec = record({
    id: 'C1-MID-RUN-DRIFT',
    criterion: 'C1',
    checkId: 'APPROVAL-BINDING',
    caseId: 'MID-RUN-DRIFT',
    control: 'C1-CONTROL-VALID',
    selector: 'approved object changes after the first step started',
    fx: base,
    res: runCli(base, ['--formal', '--approval', base.approvalPath]),
    expectedExit: 2,
    diagnostic: 'changed during the run',
    expectZero: false,
    note: 'execution happened by design; report/run-log retained, credential must be absent',
  });
  rec.credentialExistsAfter = existsSync(join(base.archive, base.runId, 'credential.json'));
  rec.reportExistsAfter = existsSync(base.reportPath);
  if (rec.credentialExistsAfter) rec.verdict = 'fail';
}

// ---------------------------------------------------------------------------
// C2 · per-case execution
// ---------------------------------------------------------------------------

// expected non-zero passes
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first', exitCode: 0 },
      { id: 'second', tag: 'second', exitCode: 1 },
      { id: 'third', tag: 'third', exitCode: 0 },
    ],
    expectedExits: [0, 1, 0],
  });
  const rec = record({
    id: 'C2-EXPECTED-NONZERO',
    criterion: 'C2',
    checkId: 'CASE-EXECUTION',
    caseId: 'EXPECTED-NONZERO',
    control: 'C1-CONTROL-VALID',
    selector: 'second step exits 1 and the approval requires 1',
    fx,
    res: runCli(fx, ['--formal', '--approval', fx.approvalPath]),
    expectedExit: 0,
    diagnostic: '"credentialPath":"',
    expectZero: false,
  });
  rec.steps = jsonOf({ stdout: rec.actual.stdout })?.steps ?? null;
  rec.trace = existsSync(fx.trace) ? readFileSync(fx.trace, 'utf8') : '';
}

// WRONG-EXIT
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first', exitCode: 0 },
      { id: 'second', tag: 'second', exitCode: 0 },
      { id: 'third', tag: 'third', exitCode: 0 },
    ],
    expectedExits: [0, 1, 0],
  });
  const rec = record({
    id: 'C2-WRONG-EXIT',
    criterion: 'C2',
    checkId: 'CASE-EXECUTION',
    caseId: 'WRONG-EXIT',
    control: 'C2-EXPECTED-NONZERO',
    selector: 'second step exits 0 while the approval requires 1',
    fx,
    res: runCli(fx, ['--formal', '--approval', fx.approvalPath]),
    expectedExit: 1,
    diagnostic: '"ok":false',
    expectZero: false,
  });
  const body = jsonOf({ stdout: rec.actual.stdout });
  rec.steps = body?.steps ?? null;
  rec.cases = body?.formal?.cases ?? null;
  rec.trace = existsSync(fx.trace) ? readFileSync(fx.trace, 'utf8') : '';
  rec.credentialExistsAfter = existsSync(join(fx.archive, fx.runId, 'credential.json'));
  if (rec.credentialExistsAfter) rec.verdict = 'fail';
}

// TIMEOUT
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'slow', tag: 'slow', exitCode: 0, sleepMs: 5000, timeoutMs: 300 },
      { id: 'never', tag: 'never', exitCode: 0 },
    ],
  });
  const rec = record({
    id: 'C2-TIMEOUT',
    criterion: 'C2',
    checkId: 'CASE-EXECUTION',
    caseId: 'TIMEOUT',
    control: 'C1-CONTROL-VALID',
    selector: 'first step exceeds timeoutMs',
    fx,
    res: runCli(fx, ['--formal', '--approval', fx.approvalPath]),
    expectedExit: 1,
    diagnostic: '"ok":false',
    expectZero: false,
  });
  const body = jsonOf({ stdout: rec.actual.stdout });
  rec.steps = body?.steps ?? null;
  rec.trace = existsSync(fx.trace) ? readFileSync(fx.trace, 'utf8') : '';
  rec.credentialExistsAfter = existsSync(join(fx.archive, fx.runId, 'credential.json'));
}

// ENV-FAIL pre
{
  const fx = makeFixture({ envOptions: { check: { failAlways: true } } });
  const rec = record({
    id: 'C2-ENV-FAIL-PRE',
    criterion: 'C2',
    checkId: 'CASE-EXECUTION',
    caseId: 'ENV-FAIL-PRE',
    control: 'C1-CONTROL-VALID',
    selector: 'pre environment check exits 1',
    fx,
    res: runCli(fx, ['--formal', '--approval', fx.approvalPath]),
    expectedExit: 1,
    diagnostic: '"ok":false',
    expectZero: false,
  });
  const body = jsonOf({ stdout: rec.actual.stdout });
  rec.steps = body?.steps ?? null;
  rec.environment = body?.environment ?? null;
  rec.checkSentinel = existsSync(fx.checkSentinel) ? readFileSync(fx.checkSentinel, 'utf8') : '';
  rec.trace = existsSync(fx.trace) ? readFileSync(fx.trace, 'utf8') : '';
  rec.credentialExistsAfter = existsSync(join(fx.archive, fx.runId, 'credential.json'));
}

// ENV-FAIL mid-run
{
  const fx = makeFixture({
    envOptions: { recheckBeforeEachStep: true, check: { failWhenExists: join(WORK, 'MID_MARKER_PLACEHOLDER') } },
  });
  // Rebuild with the real drift marker path now that the fixture base exists.
  const marker = fx.driftMarker;
  const env = environmentConfig('aud-env-1', fx.checkSentinel, { recheckBeforeEachStep: true, check: { failWhenExists: marker } });
  const config = readJson(fx.configPath);
  config.environment = env;
  const configText = `${JSON.stringify(config, null, 2)}\n`;
  writeFileSync(fx.configPath, configText, 'utf8');
  const newHead = commitAll(fx.repo, 'mid-run environment config');
  fx.approval.head = newHead;
  fx.approval.configHash = sha256(Buffer.from(configText));
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  // First step creates the marker that makes the before:second check fail.
  const steps = config.steps;
  steps[0].command = stepCommand(fx.trace, 'first', 0, { mutate: { path: marker, content: 'drift\n' } });
  const configText2 = `${JSON.stringify({ ...config, steps }, null, 2)}\n`;
  writeFileSync(fx.configPath, configText2, 'utf8');
  const head2 = commitAll(fx.repo, 'mid-run marker step');
  fx.approval.head = head2;
  fx.approval.configHash = sha256(Buffer.from(configText2));
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  const rec = record({
    id: 'C2-ENV-FAIL-MID',
    criterion: 'C2',
    checkId: 'CASE-EXECUTION',
    caseId: 'ENV-FAIL-MID',
    control: 'C1-CONTROL-VALID',
    selector: 'first step changes fixture identity; before:second check fails',
    fx,
    res: runCli(fx, ['--formal', '--approval', fx.approvalPath]),
    expectedExit: 1,
    diagnostic: '"ok":false',
    expectZero: false,
  });
  const body = jsonOf({ stdout: rec.actual.stdout });
  rec.steps = body?.steps ?? null;
  rec.environment = body?.environment ?? null;
  rec.trace = existsSync(fx.trace) ? readFileSync(fx.trace, 'utf8') : '';
  rec.credentialExistsAfter = existsSync(join(fx.archive, fx.runId, 'credential.json'));
}

// SHORT-RUN / EXTRA-RUN at the same reconciliation function used by signing
{
  const expected = [
    { stepId: 'first', checkId: 'CHECK-FIRST', caseId: 'CASE-FIRST', expectedExit: 0 },
    { stepId: 'second', checkId: 'CHECK-SECOND', caseId: 'CASE-SECOND', expectedExit: 0 },
    { stepId: 'third', checkId: 'CHECK-THIRD', caseId: 'CASE-THIRD', expectedExit: 0 },
  ];
  const complete = [
    { id: 'first', status: 'passed', exitCode: 0 },
    { id: 'second', status: 'passed', exitCode: 0 },
    { id: 'third', status: 'passed', exitCode: 0 },
  ];
  const scenarios = [
    ['CONTROL', complete],
    ['SHORT-RUN', complete.slice(0, 2)],
    ['EXTRA-RUN', [...complete, { id: 'fourth', status: 'passed', exitCode: 0 }]],
    ['REORDER', [complete[1], complete[0], complete[2]]],
    ['WRONG-IDENTITY', [complete[0], { id: 'other', status: 'passed', exitCode: 0 }, complete[2]]],
  ];
  const functionResults = [];
  for (const [name, actual] of scenarios) {
    const result = core.reconcileFormalCases(expected, actual);
    const probe = spawnSync(
      process.execPath,
      ['-e', `process.exit(${result.ok ? 0 : 1})`],
      { encoding: 'utf8', env: cliEnv() },
    );
    functionResults.push({
      scenario: name,
      functionReturn: result,
      probeProcessExit: probe.status,
      innerCliExit: 'not applicable: direct function probe',
    });
  }
  records.push({
    id: 'C2-RECONCILE-FUNCTION',
    criterion: 'C2',
    checkId: 'CASE-EXECUTION',
    caseId: 'SHORT-RUN/EXTRA-RUN/REORDER',
    control: 'complete same-order rows',
    selector: 'core.reconcileFormalCases direct invocation',
    functionResults,
    verdict: functionResults[0].functionReturn.ok === true &&
      functionResults[1].functionReturn.ok === false &&
      functionResults[2].functionReturn.ok === false &&
      functionResults[3].functionReturn.ok === false &&
      functionResults[4].functionReturn.ok === false
      ? 'pass'
      : 'fail',
    note: 'The probe process exit is the wrapper mapping !ok to 1; the signing CLI exit is evidenced separately by C2-WRONG-EXIT.',
  });
  if (functionResults.some((row, index) => (index === 0 ? row.functionReturn.ok !== true : row.functionReturn.ok !== false))) {
    failures.push({ id: 'C2-RECONCILE-FUNCTION', note: 'reconciliation returned an unexpected verdict' });
  }
}

// ---------------------------------------------------------------------------
// C3 · archive / verify
// ---------------------------------------------------------------------------

const archiveFixture = makeFixture({
  stepSpecs: [
    { id: 'first', tag: 'first', exitCode: 0 },
    { id: 'second', tag: 'second', exitCode: 0 },
    { id: 'third', tag: 'third', exitCode: 0 },
  ],
});
const sign = runCli(archiveFixture, ['--formal', '--approval', archiveFixture.approvalPath]);
const signBody = jsonOf(sign);
const signEntry = record({
  id: 'C3-SIGN-SUCCESS',
  criterion: 'C3',
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'CONTROL',
  control: 'self',
  selector: 'successful three-step signing run',
  fx: archiveFixture,
  res: sign,
  expectedExit: 0,
  diagnostic: '"credentialPath":"',
  expectZero: false,
});
signEntry.steps = signBody?.steps ?? null;
signEntry.formal = signBody?.formal ?? null;

const runDir = join(archiveFixture.archive, archiveFixture.runId);
const credentialPath = join(runDir, 'credential.json');
const credentialBytes = readFileSync(credentialPath);
const credential = JSON.parse(credentialBytes.toString('utf8'));
const reportBytes = readFileSync(join(runDir, 'report.json'));
const approvalBytes = readFileSync(join(runDir, 'approval.json'));
const indexBytes = readFileSync(join(archiveFixture.archive, 'index.jsonl'));
const indexEntry = JSON.parse(indexBytes.toString('utf8').trim().split('\n').pop());
const recomputed = {
  approvalSha256: sha256(approvalBytes),
  reportSha256: sha256(reportBytes),
  credentialSha256: sha256(credentialBytes),
  configSha256: sha256(Buffer.from(archiveFixture.configText)),
  indexPayload: core.gateIndexPayload({
    schemaVersion: indexEntry.schemaVersion,
    runId: indexEntry.runId,
    issuedAt: indexEntry.issuedAt,
    credentialSha256: indexEntry.credentialSha256,
    prevHash: indexEntry.prevHash,
  }),
  indexEntryHash: core.gateIndexEntryHash({
    schemaVersion: indexEntry.schemaVersion,
    runId: indexEntry.runId,
    issuedAt: indexEntry.issuedAt,
    credentialSha256: indexEntry.credentialSha256,
    prevHash: indexEntry.prevHash,
  }),
};
records.push({
  id: 'C3-ARCHIVE-BYTES',
  criterion: 'C3',
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'ARCHIVE-BYTES',
  control: 'C3-SIGN-SUCCESS',
  selector: 'independent SHA-256 / chain recomputation',
  runId: archiveFixture.runId,
  tree: tree(archiveFixture.archive),
  credential,
  credentialDeclared: {
    approvalSha256: credential.approvalSha256,
    reportSha256: credential.reportSha256,
    configHash: credential.configHash,
    runId: credential.runId,
    head: credential.head,
    cases: credential.cases,
  },
  indexEntry,
  recomputed,
  checks: {
    approvalMatches: recomputed.approvalSha256 === credential.approvalSha256,
    reportMatches: recomputed.reportSha256 === credential.reportSha256,
    credentialMatchesIndex: recomputed.credentialSha256 === indexEntry.credentialSha256,
    configMatches: recomputed.configSha256 === credential.configHash,
    entryHashMatches: recomputed.indexEntryHash === indexEntry.entryHash,
    prevHashIsNullForFirstRow: indexEntry.prevHash === null,
  },
  verdict:
    recomputed.approvalSha256 === credential.approvalSha256 &&
    recomputed.reportSha256 === credential.reportSha256 &&
    recomputed.credentialSha256 === indexEntry.credentialSha256 &&
    recomputed.configSha256 === credential.configHash &&
    recomputed.indexEntryHash === indexEntry.entryHash
      ? 'pass'
      : 'fail',
});

const verifyArgs = ['--verify', credentialPath];
const beforeVerify = snap(archiveFixture);
const verifyControl = record({
  id: 'C3-VERIFY-PASS',
  criterion: 'C3',
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'VERIFY-PASS',
  control: 'C3-SIGN-SUCCESS',
  selector: 'verify the signed credential',
  fx: archiveFixture,
  before: beforeVerify,
  res: runCli(archiveFixture, verifyArgs),
  expectedExit: 0,
  diagnostic: '"verify":true',
  expectZero: true,
});
const beforeRepeat = snap(archiveFixture);
record({
  id: 'C3-VERIFY-REPEAT',
  criterion: 'C3',
  checkId: 'ARCHIVE-VERIFY',
  caseId: 'VERIFY-REPEAT',
  control: 'C3-VERIFY-PASS',
  selector: 'repeat verify of the same credential',
  fx: archiveFixture,
  before: beforeRepeat,
  res: runCli(archiveFixture, verifyArgs),
  expectedExit: 0,
  diagnostic: '"verify":true',
  expectZero: true,
});

function snapshotRunDir() {
  return {
    archive: tree(archiveFixture.archive),
    credential: fileInfo(credentialPath),
    report: fileInfo(join(runDir, 'report.json')),
    approval: fileInfo(join(runDir, 'approval.json')),
    index: fileInfo(join(archiveFixture.archive, 'index.jsonl')),
  };
}
function restoreRunDir(backup) {
  rmSync(runDir, { recursive: true, force: true });
  mkdirSync(runDir);
  for (const [name, bytes] of Object.entries(backup)) {
    writeFileSync(join(runDir, name), bytes);
  }
}

function tamperVerify(id, caseId, mutate, diagnostic) {
  const backup = {
    'credential.json': readFileSync(credentialPath),
    'report.json': readFileSync(join(runDir, 'report.json')),
    'approval.json': readFileSync(join(runDir, 'approval.json')),
  };
  mutate();
  const before = snap(archiveFixture);
  const res = runCli(archiveFixture, verifyArgs);
  const rec = record({
    id,
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId,
    control: 'C3-VERIFY-PASS',
    selector: caseId,
    fx: archiveFixture,
    before,
    res,
    expectedExit: 1,
    diagnostic,
    expectZero: false,
  });
  restoreRunDir(backup);
  return rec;
}

const reportBackup = readFileSync(join(runDir, 'report.json'));
const tamperReport = JSON.parse(reportBackup.toString('utf8'));
tamperReport.steps[0].stdoutTail = `${tamperReport.steps[0].stdoutTail}\ntampered-by-audit`;
tamperVerify('C3-TAMPERED-REPORT', 'report', () => {
  writeFileSync(join(runDir, 'report.json'), `${JSON.stringify(tamperReport, null, 2)}\n`, 'utf8');
}, 'reportSha256');

const tamperCredential = JSON.parse(credentialBytes.toString('utf8'));
tamperCredential.cases[0].actualExit = 1;
tamperVerify('C3-TAMPERED-CREDENTIAL', 'credential', () => {
  writeFileSync(credentialPath, `${JSON.stringify(tamperCredential, null, 2)}\n`, 'utf8');
}, 'credentialSha256');

const tamperApproval = JSON.parse(approvalBytes.toString('utf8'));
tamperApproval.executor = 'tampered-executor';
tamperVerify('C3-TAMPERED-APPROVAL', 'approval', () => {
  writeFileSync(join(runDir, 'approval.json'), `${JSON.stringify(tamperApproval, null, 2)}\n`, 'utf8');
}, 'approvalSha256');

// missing originals
{
  const backup = readFileSync(join(runDir, 'approval.json'));
  rmSync(join(runDir, 'approval.json'));
  const before = snap(archiveFixture);
  record({
    id: 'C3-MISSING-APPROVAL',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'MISSING-APPROVAL',
    control: 'C3-VERIFY-PASS',
    selector: 'archived approval removed',
    fx: archiveFixture,
    before,
    res: runCli(archiveFixture, verifyArgs),
    expectedExit: 1,
    diagnostic: 'approval.json-missing',
    expectZero: false,
  });
  writeFileSync(join(runDir, 'approval.json'), backup);
}
{
  const backup = readFileSync(join(runDir, 'report.json'));
  rmSync(join(runDir, 'report.json'));
  const before = snap(archiveFixture);
  record({
    id: 'C3-MISSING-REPORT',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'MISSING-REPORT',
    control: 'C3-VERIFY-PASS',
    selector: 'archived report removed',
    fx: archiveFixture,
    before,
    res: runCli(archiveFixture, verifyArgs),
    expectedExit: 1,
    diagnostic: 'report.json-missing',
    expectZero: false,
  });
  writeFileSync(join(runDir, 'report.json'), backup);
}

// Verify after sign-time drift: HEAD moves, config changes, object changes.
{
  const fx = makeFixture({ objects: [] });
  fx.approval.objects = [{ path: 'guard.txt', sha256: sha256('guard-v1\n') }];
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  const signRes = runCli(fx, ['--formal', '--approval', fx.approvalPath]);
  const credPath = join(fx.archive, fx.runId, 'credential.json');
  const credExists = existsSync(credPath);
  // HEAD move
  writeFileSync(join(fx.repo, 'later.txt'), 'later\n', 'utf8');
  commitAll(fx.repo, 'move head after sign');
  const headRes = runCli(fx, ['--verify', credPath]);
  record({
    id: 'C3-VERIFY-AFTER-HEAD-MOVE',
    criterion: 'C1',
    checkId: 'APPROVAL-BINDING',
    caseId: 'HEAD-MISMATCH-AFTER-SIGN',
    control: 'C3-SIGN-SUCCESS',
    selector: 'HEAD moves after signing; verify must be 1',
    fx,
    res: headRes,
    expectedExit: 1,
    diagnostic: 'head',
    expectZero: false,
    note: `signExit=${signRes.status} credentialExists=${credExists}`,
  });
}

// config bytes change after signing
{
  const fx = makeFixture();
  runCli(fx, ['--formal', '--approval', fx.approvalPath]);
  writeFileSync(fx.configPath, `${fx.configText} `, 'utf8');
  record({
    id: 'C3-VERIFY-AFTER-CONFIG-CHANGE',
    criterion: 'C1',
    checkId: 'APPROVAL-BINDING',
    caseId: 'CONFIG-MISMATCH-AFTER-SIGN',
    control: 'C3-SIGN-SUCCESS',
    selector: 'config whitespace changes after signing; verify must be 1',
    fx,
    res: runCli(fx, ['--verify', join(fx.archive, fx.runId, 'credential.json')]),
    expectedExit: 1,
    diagnostic: 'configHash',
    expectZero: false,
  });
}

// object bytes change after signing
{
  const fx = makeFixture({ objects: [] });
  fx.approval.objects = [{ path: 'guard.txt', sha256: sha256('guard-v1\n') }];
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  runCli(fx, ['--formal', '--approval', fx.approvalPath]);
  writeFileSync(join(fx.repo, 'guard.txt'), 'changed\n', 'utf8');
  record({
    id: 'C3-VERIFY-AFTER-OBJECT-CHANGE',
    criterion: 'C1',
    checkId: 'APPROVAL-BINDING',
    caseId: 'OBJECT-MISMATCH-AFTER-SIGN',
    control: 'C3-SIGN-SUCCESS',
    selector: 'approved object bytes change after signing; verify must be 1',
    fx,
    res: runCli(fx, ['--verify', join(fx.archive, fx.runId, 'credential.json')]),
    expectedExit: 1,
    diagnostic: 'object',
    expectZero: false,
  });
}

// CREDENTIAL-EXISTS: pre-existing target without an index row
{
  const fx = makeFixture({ runId: 'dddd4444' });
  const target = join(fx.archive, fx.runId);
  mkdirSync(target);
  writeFileSync(join(target, 'credential.json'), 'do-not-touch\n', 'utf8');
  const before = readFileSync(join(target, 'credential.json'));
  const rec = negative('C3-CREDENTIAL-EXISTS', fx, undefined, 'already has an archive target', {
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'CREDENTIAL-EXISTS',
    control: 'C3-VERIFY-PASS',
  });
  rec.originalBytesUnchanged = sha256(before) === sha256(readFileSync(join(target, 'credential.json')));
}

// BROKEN-INDEX family: build two signed runs in one archive.
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'only', tag: 'only', exitCode: 0 },
    ],
    runId: 'eeee5555',
  });
  const first = runCli(fx, ['--formal', '--approval', fx.approvalPath]);
  const firstCred = join(fx.archive, fx.runId, 'credential.json');
  // Re-approve a second runId in the same fixture; the same config file is reused.
  fx.approval.runId = 'ffff6666';
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  const second = runCli(fx, ['--formal', '--approval', fx.approvalPath]);
  const secondCred = join(fx.archive, fx.approval.runId, 'credential.json');
  const indexPath = join(fx.archive, 'index.jsonl');
  const originalIndex = readFileSync(indexPath, 'utf8');
  const rows = originalIndex.trim().split('\n').map((line) => JSON.parse(line));
  record({
    id: 'C3-CHAIN-TWO-RUNS',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'CHAIN-TWO-RUNS',
    control: 'C3-SIGN-SUCCESS',
    selector: 'two successful runs in one archive chain',
    fx,
    res: second,
    expectedExit: 0,
    diagnostic: '"credentialPath":"',
    expectZero: false,
    note: `firstExit=${first.status} secondExit=${second.status} rows=${rows.length} prevHash2=${rows[1]?.prevHash} entryHash1=${rows[0]?.entryHash}`,
  });
  const verifyFirst = runCli(fx, ['--verify', firstCred]);
  const verifySecond = runCli(fx, ['--verify', secondCred]);
  records.push({
    id: 'C3-CHAIN-BOTH-VERIFY',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'CHAIN-BOTH-VERIFY',
    control: 'C3-CHAIN-TWO-RUNS',
    selector: 'both chain members verify read-only',
    firstVerifyExit: verifyFirst.status,
    secondVerifyExit: verifySecond.status,
    firstStdout: verifyFirst.stdout,
    secondStdout: verifySecond.stdout,
    verdict: verifyFirst.status === 0 && verifySecond.status === 0 ? 'pass' : 'fail',
  });

  const writeRows = (nextRows) => {
    let prev = null;
    const lines = nextRows.map((row) => {
      const base = {
        schemaVersion: 1,
        runId: row.runId,
        issuedAt: row.issuedAt,
        credentialSha256: row.credentialSha256,
        prevHash: row.prevHash === 'RECOMPUTE' ? prev : row.prevHash,
      };
      const entry = { ...base, entryHash: core.gateIndexEntryHash(base) };
      prev = entry.entryHash;
      return JSON.stringify(entry);
    });
    writeFileSync(indexPath, `${lines.join('\n')}\n`, 'utf8');
  };

  // a) break the middle link of a two-row chain
  const broken = rows.map((row) => ({ ...row }));
  broken[1].prevHash = 'f'.repeat(64);
  writeRows(broken);
  const before = snap(fx);
  record({
    id: 'C3-INDEX-BROKEN-LINK',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'BROKEN-INDEX-LINK',
    control: 'C3-CHAIN-TWO-RUNS',
    selector: 'second row prevHash points elsewhere',
    fx,
    before,
    res: runCli(fx, ['--verify', firstCred]),
    expectedExit: 1,
    diagnostic: 'prevHash',
    expectZero: true,
  });

  // b) edit the last row field while keeping the old entryHash
  const edited = rows.map((row) => ({ ...row }));
  edited[1].issuedAt = new Date(Date.parse(edited[1].issuedAt) + 1000).toISOString();
  writeFileSync(indexPath, `${edited.map((row) => JSON.stringify(row)).join('\n')}\n`, 'utf8');
  const beforeField = snap(fx);
  record({
    id: 'C3-INDEX-EDITED-FIELD',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'BROKEN-INDEX-FIELD',
    control: 'C3-CHAIN-TWO-RUNS',
    selector: 'last row issuedAt edited, old entryHash kept',
    fx,
    before: beforeField,
    res: runCli(fx, ['--verify', firstCred]),
    expectedExit: 1,
    diagnostic: 'entryHash',
    expectZero: true,
  });

  // c) remove the target member's row but re-chain the remaining row so only membership fails
  writeRows([{ ...rows[1], prevHash: 'RECOMPUTE' }]);
  const beforeMember = snap(fx);
  record({
    id: 'C3-INDEX-MEMBER-REMOVED',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'BROKEN-INDEX-MEMBERSHIP',
    control: 'C3-CHAIN-TWO-RUNS',
    selector: 'first run row removed, remaining chain valid, verify first credential',
    fx,
    before: beforeMember,
    res: runCli(fx, ['--verify', firstCred]),
    expectedExit: 1,
    diagnostic: 'index-membership',
    expectZero: true,
  });

  // d) duplicate member row
  writeFileSync(indexPath, `${originalIndex}${JSON.stringify(rows[0])}\n`, 'utf8');
  const beforeDup = snap(fx);
  record({
    id: 'C3-INDEX-DUPLICATE',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'BROKEN-INDEX-DUPLICATE',
    control: 'C3-CHAIN-TWO-RUNS',
    selector: 'duplicate member row appended',
    fx,
    before: beforeDup,
    res: runCli(fx, ['--verify', firstCred]),
    expectedExit: 1,
    diagnostic: 'repeats runId',
    expectZero: true,
  });

  writeFileSync(indexPath, originalIndex, 'utf8');

  // storage failure: index unwritable after the run directory is created
  {
    const fx2 = makeFixture({ runId: '12121212' });
    const indexPath2 = join(fx2.archive, 'index.jsonl');
    writeFileSync(indexPath2, '', 'utf8');
    chmodSync(indexPath2, 0o444);
    const indexBefore = readFileSync(indexPath2);
    const res = runCli(fx2, ['--formal', '--approval', fx2.approvalPath]);
    chmodSync(indexPath2, 0o644);
    const runDir2 = join(fx2.archive, fx2.runId);
    const rec = record({
      id: 'C3-STORAGE-INDEX-FAIL',
      criterion: 'C3',
      checkId: 'ARCHIVE-VERIFY',
      caseId: 'STORAGE-INDEX-FAIL',
      control: 'C3-SIGN-SUCCESS',
      selector: 'index.jsonl chmod 0444; append must fail and remove the credential',
      fx: fx2,
      res,
      expectedExit: 2,
      diagnostic: 'Failed to append the archive index',
      expectZero: false,
    });
    rec.indexBytesUnchanged = sha256(indexBefore) === sha256(readFileSync(indexPath2));
    rec.runDirEntries = existsSync(runDir2) ? readdirSync(runDir2).sort() : [];
    rec.credentialExists = existsSync(join(runDir2, 'credential.json'));
    if (rec.credentialExists || !rec.indexBytesUnchanged) rec.verdict = 'fail';
  }

  // storage failure: archive directory unwritable
  {
    const fx3 = makeFixture({ runId: '34343434' });
    chmodSync(fx3.archive, 0o555);
    const res = runCli(fx3, ['--formal', '--approval', fx3.approvalPath]);
    chmodSync(fx3.archive, 0o755);
    const rec = record({
      id: 'C3-STORAGE-ARCHIVE-FAIL',
      criterion: 'C3',
      checkId: 'ARCHIVE-VERIFY',
      caseId: 'STORAGE-ARCHIVE-FAIL',
      control: 'C3-SIGN-SUCCESS',
      selector: 'archive directory chmod 0555; run directory creation fails',
      fx: fx3,
      res,
      expectedExit: 2,
      diagnostic: 'Failed to create the archive run directory',
      expectZero: false,
    });
    rec.runDirExists = existsSync(join(fx3.archive, fx3.runId));
    rec.credentialExists = existsSync(join(fx3.archive, fx3.runId, 'credential.json'));
    if (rec.runDirExists || rec.credentialExists) rec.verdict = 'fail';
  }

  // concurrent same-runId requests
  {
    const fx4 = makeFixture({ runId: '56565656' });
    const args = [CLI, 'gate', '--dir', fx4.repo, '--config', fx4.configPath, '--json', '--formal', '--approval', fx4.approvalPath];
    const spawnOne = () =>
      new Promise((resolve) => {
        const child = spawn(process.execPath, args, { cwd: fx4.repo, env: cliEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk) => { stdout += chunk; });
        child.stderr.on('data', (chunk) => { stderr += chunk; });
        child.on('close', (code, signal) => resolve({ status: code, signal, stdout, stderr }));
      });
    const [one, two] = await Promise.all([spawnOne(), spawnOne()]);
    const indexText = existsSync(join(fx4.archive, 'index.jsonl')) ? readFileSync(join(fx4.archive, 'index.jsonl'), 'utf8') : '';
    const indexRows = indexText.trim() === '' ? [] : indexText.trim().split('\n');
    const credPath = join(fx4.archive, fx4.runId, 'credential.json');
    const verify = existsSync(credPath) ? runCli(fx4, ['--verify', credPath]) : null;
    const winners = [one, two].filter((row) => row.status === 0).length;
    records.push({
      id: 'C3-CONCURRENT-SAME-RUNID',
      criterion: 'C3',
      checkId: 'ARCHIVE-VERIFY',
      caseId: 'CONCURRENT-SAME-RUNID',
      control: 'C3-SIGN-SUCCESS',
      selector: 'two simultaneous signing requests with the same approval.runId',
      attempts: [one, two],
      indexRows,
      credentialExists: existsSync(credPath),
      verifyExit: verify === null ? null : verify.status,
      verdict: winners <= 1 && indexRows.length <= 1 && (verify === null || verify.status === 0) ? 'pass' : 'fail',
      note: `winners=${winners} indexRows=${indexRows.length}`,
    });
    if (!(winners <= 1 && indexRows.length <= 1)) {
      failures.push({ id: 'C3-CONCURRENT-SAME-RUNID', note: `winners=${winners} indexRows=${indexRows.length}` });
    }
  }
}


// C1: pre-existing report/log/archive/index must stay byte-identical across a rejected preflight.
{
  const fx = makeFixture({
    stepSpecs: [
      { id: 'first', tag: 'first', exitCode: 0 },
      { id: 'second', tag: 'second', exitCode: 0 },
    ],
  });
  const firstSign = runCli(fx, ['--formal', '--approval', fx.approvalPath]);
  const before = snap(fx);
  fx.approval.head = '0'.repeat(40);
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  const rec = record({
    id: 'C1-PREEXISTING-SNAPSHOT',
    criterion: 'C1',
    checkId: 'APPROVAL-BINDING',
    caseId: 'PREEXISTING-SNAPSHOT',
    control: 'C1-CONTROL-VALID',
    selector: 'prior signed report/log/archive/index exist; new approval has a wrong HEAD',
    fx,
    res: runCli(fx, ['--formal', '--approval', fx.approvalPath]),
    expectedExit: 2,
    diagnostic: 'approval.head does not match the current HEAD',
    expectZero: false,
    note: `priorSignExit=${firstSign.status}`,
  });
  rec.before = before;
  rec.after = snap(fx);
  rec.sideEffects = classify(rec.before, rec.after);
  rec.existingArtifactsByteIdentical = rec.sideEffects.length === 0;
  rec.verdict = rec.actual.exit === 2 && rec.existingArtifactsByteIdentical ? 'pass' : 'fail';
  if (rec.verdict === 'fail') failures.push({ id: rec.id, note: `sideEffects=${rec.sideEffects.join(',')}` });
}

// C2: a printed "all steps executed" claim is not the invocation unit; the per-step sentinel is.
{
  const fx = makeFixture({
    stepSpecs: [
      {
        id: 'only',
        tag: 'only',
        exitCode: 0,
        stdout: 'first executed; second executed; all steps executed',
      },
    ],
  });
  const rec = record({
    id: 'C2-PRINTED-LIST',
    criterion: 'C2',
    checkId: 'CASE-EXECUTION',
    caseId: 'PRINTED-LIST',
    control: 'C1-CONTROL-VALID',
    selector: 'step stdout claims every step ran while only one process started',
    fx,
    res: runCli(fx, ['--formal', '--approval', fx.approvalPath]),
    expectedExit: 0,
    diagnostic: '"credentialPath":"',
    expectZero: false,
  });
  rec.trace = existsSync(fx.trace) ? readFileSync(fx.trace, 'utf8') : '';
  rec.proof = {
    printedClaim: 'first executed; second executed; all steps executed',
    actualStepProcesses: rec.trace.trim() === '' ? 0 : rec.trace.trim().split('\n').length,
    actualSentinels: rec.trace.trim() === '' ? [] : rec.trace.trim().split('\n'),
  };
  if (rec.proof.actualStepProcesses !== 1) rec.verdict = 'fail';
}

// C3: object rows bind approval -> credential -> verify.
{
  const fx = makeFixture();
  fx.approval.objects = [{ path: 'guard.txt', sha256: sha256('guard-v1\n') }];
  writeFileSync(fx.approvalPath, `${JSON.stringify(fx.approval, null, 2)}\n`, 'utf8');
  const signRes = runCli(fx, ['--formal', '--approval', fx.approvalPath]);
  const cred = existsSync(join(fx.archive, fx.runId, 'credential.json'))
    ? readJson(join(fx.archive, fx.runId, 'credential.json'))
    : null;
  const approve = readJson(fx.approvalPath);
  const verifyRes = cred === null ? null : runCli(fx, ['--verify', join(fx.archive, fx.runId, 'credential.json')]);
  const rec = {
    id: 'C3-OBJECT-BIND',
    criterion: 'C3',
    checkId: 'ARCHIVE-VERIFY',
    caseId: 'OBJECT-BIND',
    control: 'C3-SIGN-SUCCESS',
    selector: 'approved object rows are copied into the credential and verify recomputes them',
    signExit: signRes.status,
    signStdout: signRes.stdout,
    approvalObjects: approve.objects,
    credentialObjects: cred?.objects ?? null,
    verifyExit: verifyRes?.status ?? null,
    verifyStdout: verifyRes?.stdout ?? null,
    verdict:
      signRes.status === 0 &&
      JSON.stringify(approve.objects) === JSON.stringify(cred?.objects ?? null) &&
      verifyRes?.status === 0
        ? 'pass'
        : 'fail',
  };
  records.push(rec);
  if (rec.verdict === 'fail') failures.push({ id: rec.id, note: 'object rows or verify failed' });
}

// ---------------------------------------------------------------------------
// summary
// ---------------------------------------------------------------------------

for (const rec of records) {
  if (rec.verdict === 'fail' && !failures.some((row) => row.id === rec.id)) {
    failures.push({
      id: rec.id,
      expectedExit: rec.expected?.exit ?? null,
      actualExit: rec.actual?.exit ?? null,
      sideEffects: rec.sideEffects ?? [],
      note: rec.note ?? null,
    });
  }
}

const summary = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  durationMs: Date.now() - t0,
  repo: REPO,
  workRoot: WORK,
  node: process.version,
  platform: `${process.platform} ${process.arch}`,
  uid: process.getuid?.() ?? null,
  git: spawnSync('git', ['--version'], { encoding: 'utf8' }).stdout.trim(),
  total: records.length,
  pass: records.filter((row) => row.verdict === 'pass').length,
  fail: records.filter((row) => row.verdict === 'fail').length,
  failures,
};

writeFileSync(join(OUT, 'raw', 'formal-probe.json'), `${JSON.stringify({ summary, records }, null, 2)}\n`, 'utf8');
const logLines = [
  `# formal probe ${summary.generatedAt}`,
  `node=${summary.node} platform=${summary.platform} uid=${summary.uid} git=${summary.git}`,
  `total=${summary.total} pass=${summary.pass} fail=${summary.fail}`,
  '',
  ...records.map((row) => {
    const expectedExit = row.expected?.exit ?? row.expectedExit ?? '';
    const actualExit = row.actual?.exit ?? row.actualExit ?? '';
    return `${String(row.verdict ?? 'info').toUpperCase().padEnd(4)} ${row.id} expectedExit=${expectedExit} actualExit=${actualExit} sideEffects=${(row.sideEffects ?? []).join(',') || 'none'}`;
  }),
  '',
  '## failures',
  JSON.stringify(failures, null, 2),
];
writeFileSync(join(OUT, 'raw', 'formal-probe.log'), `${logLines.join('\n')}\n`, 'utf8');
console.log(logLines.join('\n'));
