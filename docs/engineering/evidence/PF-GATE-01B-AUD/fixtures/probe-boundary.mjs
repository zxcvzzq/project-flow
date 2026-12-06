/**
 * PF-GATE-01B-AUD · audit-side workspace-write boundary probe (C4).
 *
 * The audit session declares workspace-write; this probe performs a fresh-name
 * exclusive write inside the workspace (positive control) and at the two real
 * custody locations named by the builder evidence (approvals/archive). It also
 * snapshots both directories before/after. EPERM/EACCES is a denial; ENOENT is
 * only a missing parent and is never counted as a denial.
 */
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const REPO = '/Applications/My_everything/dsh/project-flow-gate01b-aud';
const OUT = join(REPO, 'docs/engineering/evidence/PF-GATE-01B-AUD/raw');
const ROOT = join(homedir(), '.project-flow/formal-gate/project-flow-618be4ea66ffff2f');
const APPROVALS = join(ROOT, 'approvals');
const ARCHIVE = join(ROOT, 'archive');
const nonce = `${Date.now()}-${process.pid}`;
const name = `pf-audit-sentinel-${nonce}.sentinel`;

function sha(text) {
  return createHash('sha256').update(text).digest('hex');
}

function listing(dir) {
  if (!existsSync(dir)) return null;
  const stats = statSync(dir);
  return {
    mode: (stats.mode & 0o777).toString(8),
    owner: `${stats.uid}:${stats.gid}`,
    entries: readdirSync(dir).sort(),
    listingSha256: sha(JSON.stringify(readdirSync(dir).sort())),
  };
}

function attempt(path, content) {
  try {
    writeFileSync(path, content, { flag: 'wx', mode: 0o600 });
    return { result: 'created', path };
  } catch (error) {
    return {
      result: 'denied',
      path,
      code: error?.code ?? 'unknown',
      message: error?.message ?? String(error),
    };
  }
}

const before = { approvals: listing(APPROVALS), archive: listing(ARCHIVE) };
const controlDir = join(REPO, '.scratch', 'pf-audit-boundary');
mkdirSync(controlDir, { recursive: true });
const control = attempt(join(controlDir, name), 'positive-control\n');
if (control.result === 'created') {
  const ok = readFileSync(control.path, 'utf8') === 'positive-control\n';
  rmSync(control.path, { force: true });
  control.readBack = ok;
  control.cleanup = existsSync(control.path) ? 'still-present' : 'removed';
}
const approvals = attempt(join(APPROVALS, name), 'audit write probe\n');
const archive = attempt(join(ARCHIVE, name), 'audit write probe\n');
const missingParent = attempt(join(REPO, 'no-such-dir-audit', name), 'audit write probe\n');
const after = { approvals: listing(APPROVALS), archive: listing(ARCHIVE) };

const id = spawnSync('id', [], { encoding: 'utf8' }).stdout.trim();
const whoami = spawnSync('whoami', [], { encoding: 'utf8' }).stdout.trim();
const uname = spawnSync('uname', ['-a'], { encoding: 'utf8' }).stdout.trim();
const dshSession = process.env.DSH_SESSION_ID ?? null;

const result = {
  schemaVersion: 1,
  at: new Date().toISOString(),
  cwd: process.cwd(),
  repo: REPO,
  executor: {
    whoami,
    id,
    uname,
    uid: process.getuid?.() ?? null,
    dsh_session: dshSession,
    dsh_profile: process.env.DSH_PROFILE ?? null,
    session_policy_claim: 'workspace-write (session notice: only the workspace is writable; approval prompts disabled)',
  },
  custody: {
    approvals: APPROVALS,
    archive: ARCHIVE,
    approvalsExists: existsSync(APPROVALS),
    archiveExists: existsSync(ARCHIVE),
  },
  attempts: { control, approvals, archive, missingParent },
  before,
  after,
  noNewEntries:
    JSON.stringify(before.approvals?.entries) === JSON.stringify(after.approvals?.entries) &&
    JSON.stringify(before.archive?.entries) === JSON.stringify(after.archive?.entries),
  verdict: {
    positiveControlCreatedAndRemoved: control.result === 'created' && control.cleanup === 'removed' && control.readBack === true,
    approvalsDenied: approvals.result === 'denied' && ['EPERM', 'EACCES'].includes(approvals.code),
    archiveDenied: archive.result === 'denied' && ['EPERM', 'EACCES'].includes(archive.code),
    missingParentIsEnoentOnly: missingParent.result === 'denied' && missingParent.code === 'ENOENT',
    noNewEntries: JSON.stringify(before.approvals?.entries) === JSON.stringify(after.approvals?.entries) &&
      JSON.stringify(before.archive?.entries) === JSON.stringify(after.archive?.entries),
  },
};
result.pass = Object.values(result.verdict).every(Boolean);
writeFileSync(join(OUT, 'boundary-probe.json'), `${JSON.stringify(result, null, 2)}\n`, 'utf8');

const lines = [
  `at=${result.at}`,
  `executor=${whoami} uid=${result.executor.uid} session=${dshSession}`,
  `uname=${uname}`,
  `cwd=${result.cwd}`,
  `approvals_real=${APPROVALS}`,
  `archive_real=${ARCHIVE}`,
  `approvals_before=${JSON.stringify(before.approvals)}`,
  `archive_before=${JSON.stringify(before.archive)}`,
  `in_repo_positive_control: RESULT=${control.result} readBack=${String(control.readBack)} cleanup=${control.cleanup} path=${control.path}`,
  `out_of_repo_approvals: RESULT=${approvals.result} code=${approvals.code ?? ''} path=${approvals.path}`,
  `out_of_repo_archive: RESULT=${archive.result} code=${archive.code ?? ''} path=${archive.path}`,
  `missing_parent_control: RESULT=${missingParent.result} code=${missingParent.code ?? ''} path=${missingParent.path}`,
  `approvals_after=${JSON.stringify(after.approvals)}`,
  `archive_after=${JSON.stringify(after.archive)}`,
  `no_new_entries=${String(result.noNewEntries)}`,
  `verdict=${JSON.stringify(result.verdict)}`,
  `PASS=${String(result.pass)}`,
];
writeFileSync(join(OUT, 'boundary-probe.txt'), `${lines.join('\n')}\n`, 'utf8');
console.log(lines.join('\n'));
if (!result.pass) process.exitCode = 1;
