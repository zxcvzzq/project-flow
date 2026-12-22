import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyRunEvidence,
  computeManifestSha256,
  evaluateCaptureMetadata,
  evaluateScope,
  parseScopeTask,
  RAW_ROLES,
  roleStateMapFromEntries,
  sha256Hex,
  verifyPackIntegrity,
} from '../src/core/run-evidence.ts';
import type {
  PackSnapshot,
  RawRole,
  RunEvidenceManifest,
} from '../src/core/run-evidence.ts';

type JsonRecord = Record<string, any>;

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TEST_DIR, '..');
const TOOL = join(ROOT, 'src/tools/run-evidence.ts');
const CORE = join(ROOT, 'src/core/run-evidence.ts');

const tempDirs: string[] = [];
after(() => {
  for (const dir of tempDirs) {
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // best effort cleanup of the OS temp area
    }
  }
});

const GIT_ENV: NodeJS.ProcessEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: 'PF Fixture',
  GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
  GIT_COMMITTER_NAME: 'PF Fixture',
  GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_TERMINAL_PROMPT: '0',
};

function git(cwd: string, args: string[]): string {
  const result = spawnSync('git', ['-C', cwd, '-c', 'core.autocrlf=false', '-c', 'commit.gpgsign=false', ...args], {
    encoding: 'utf8',
    env: GIT_ENV,
  });
  assert.equal(result.status, 0, 'git ' + args.join(' ') + ' failed: ' + result.stderr);
  return result.stdout ?? '';
}

interface CliResult {
  status: number;
  stdout: string;
  stderr: string;
  json: JsonRecord | null;
}

function cli(args: string[]): CliResult {
  const result = spawnSync(process.execPath, [TOOL, ...args, '--json'], { cwd: ROOT, encoding: 'utf8' });
  let json: JsonRecord | null = null;
  try {
    json = JSON.parse(result.stdout) as JsonRecord;
  } catch {
    json = null;
  }
  return { status: result.status ?? -1, stdout: result.stdout ?? '', stderr: result.stderr ?? '', json };
}

function spawnCliAsync(args: string[]): Promise<{ status: number; stdout: string; stderr: string }> {
  return new Promise((resolvePromise) => {
    const child = spawn(process.execPath, [TOOL, ...args, '--json'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => { stdout += chunk; });
    child.stderr.on('data', (chunk: string) => { stderr += chunk; });
    child.on('close', (code) => resolvePromise({ status: code ?? -1, stdout, stderr }));
  });
}

function defaultRoleBytes(): Record<RawRole, Buffer> {
  return {
    request: Buffer.from('{"argv":["fake-harness","--task","fixture"]}\n', 'utf8'),
    stdout: Buffer.concat([
      Buffer.from('harness stdout line1\r\nline2\n', 'utf8'),
      Buffer.from([0xff, 0xfe]),
      Buffer.from('\n', 'utf8'),
    ]),
    stderr: Buffer.from('', 'utf8'),
    final: Buffer.from('fixture final reply', 'utf8'),
    'budget-before': Buffer.from('{"minutesRemaining":120}\n', 'utf8'),
    'budget-after': Buffer.from('{"minutesRemaining":118}\n', 'utf8'),
    'session-trace': Buffer.from('{"event":"session.started"}\n{"event":"session.finished"}\n', 'utf8'),
  };
}

function defaultMetadata(): JsonRecord {
  return {
    schemaVersion: 1,
    exitCode: 0,
    completion: 'complete',
    outputComplete: true,
    usage: { tokens: { input: 120, output: 30, total: 150 }, cacheAccounting: 'unknown' },
    tempWrites: [],
    tempAllowlist: [],
    toolPermissions: ['read-repository', 'write-workspace'],
    claimedSuccess: false,
  };
}

function withMetadata(patch: JsonRecord): JsonRecord {
  return { ...defaultMetadata(), ...patch };
}

interface FixtureOverrides {
  metadata?: JsonRecord;
  dropRoles?: RawRole[];
  roleEdits?: Partial<Record<RawRole, Buffer>>;
  allowed?: string[];
  forbidden?: string[];
}

interface Fixture {
  dir: string;
  origin: string;
  workspace: string;
  taskPath: string;
  baseline: string;
  packRoot: string;
  label: string;
  sessionId: string;
  packDir: string;
  captureDir: string;
  metaPath: string;
  taskBytes: Buffer;
  roleBytes: Record<RawRole, Buffer>;
}

function makeFixture(overrides: FixtureOverrides = {}): Fixture {
  const dir = mkdtempSync(join(tmpdir(), 'pf-run-evidence-'));
  tempDirs.push(dir);
  const origin = join(dir, 'origin');
  mkdirSync(origin);
  git(origin, ['init', '-b', 'main', '--quiet']);
  mkdirSync(join(origin, 'allowed'));
  mkdirSync(join(origin, 'forbidden'));
  writeFileSync(join(origin, 'allowed/base.txt'), 'allowed base\n');
  writeFileSync(join(origin, 'allowed/secret.txt'), 'forbidden secret\n');
  writeFileSync(join(origin, 'allowed/rename-me.txt'), 'rename me\n');
  writeFileSync(join(origin, 'allowed/move-me.txt'), 'move me\n');
  writeFileSync(join(origin, 'allowed/delete-me.txt'), 'delete me\n');
  writeFileSync(join(origin, 'forbidden/base.txt'), 'forbidden base\n');
  writeFileSync(join(origin, 'outside.txt'), 'outside\n');
  writeFileSync(join(origin, 'deleted-outside.txt'), 'deleted outside\n');
  git(origin, ['add', '-A']);
  git(origin, ['commit', '-q', '-m', 'fixture base commit']);
  const baseline = git(origin, ['rev-parse', 'HEAD']).trim();
  const workspace = join(dir, 'workspace');
  git(dir, ['clone', '--quiet', origin, workspace]);
  const task = {
    id: 'PF-RUN-EVIDENCE-01',
    repo: { path: origin, head: baseline, branch: 'main' },
    allowed_paths: overrides.allowed ?? ['allowed/**', 'allowed.txt'],
    forbidden_paths: overrides.forbidden ?? ['forbidden/**', 'allowed/secret.txt'],
  };
  const taskPath = join(dir, 'task.json');
  const taskBytes = Buffer.from(JSON.stringify(task, null, 2) + '\n', 'utf8');
  writeFileSync(taskPath, taskBytes);
  const captureDir = join(dir, 'capture');
  mkdirSync(captureDir);
  const roleBytes = defaultRoleBytes();
  if (overrides.roleEdits !== undefined) {
    for (const role of RAW_ROLES) {
      const edited = overrides.roleEdits[role];
      if (edited !== undefined) roleBytes[role] = edited;
    }
  }
  const dropped = new Set<RawRole>(overrides.dropRoles ?? []);
  for (const role of RAW_ROLES) {
    if (dropped.has(role)) {
      delete roleBytes[role];
      continue;
    }
    writeFileSync(join(captureDir, role), roleBytes[role]);
  }
  const metadata = overrides.metadata ?? defaultMetadata();
  const metaPath = join(captureDir, 'capture.json');
  writeFileSync(metaPath, JSON.stringify(metadata, null, 2) + '\n');
  const packRoot = join(dir, 'packs');
  mkdirSync(packRoot);
  const label = 'run-fixture-001';
  const sessionId = 'session-fixture-001';
  return {
    dir,
    origin,
    workspace,
    taskPath,
    baseline,
    packRoot,
    label,
    sessionId,
    packDir: join(packRoot, label),
    captureDir,
    metaPath,
    taskBytes,
    roleBytes,
  };
}

function begin(f: Fixture, overrides: { label?: string; baseline?: string; session?: string; workspace?: string; task?: string; root?: string } = {}): CliResult {
  return cli([
    'begin',
    '--root=' + (overrides.root ?? f.packRoot),
    '--label=' + (overrides.label ?? f.label),
    '--workspace=' + (overrides.workspace ?? f.workspace),
    '--task=' + (overrides.task ?? f.taskPath),
    '--baseline=' + (overrides.baseline ?? f.baseline),
    '--session=' + (overrides.session ?? f.sessionId),
  ]);
}

function seal(f: Fixture, capture?: string): CliResult {
  return cli(['seal', '--pack=' + f.packDir, '--capture=' + (capture ?? f.captureDir)]);
}

function verify(f: Fixture, out?: string): CliResult {
  const args = ['verify', '--pack=' + f.packDir];
  if (out !== undefined) args.push('--out=' + out);
  return cli(args);
}

function packSnapshot(dir: string): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  const walk = (relative: string): void => {
    const abs = relative === '' ? dir : join(dir, relative);
    for (const name of readdirSync(abs).sort()) {
      const rel = relative === '' ? name : relative + '/' + name;
      const childAbs = join(dir, rel);
      const stat = lstatSync(childAbs);
      if (stat.isDirectory()) walk(rel);
      else if (stat.isFile()) files.set(rel, readFileSync(childAbs));
    }
  };
  walk('');
  return files;
}

function assertPackEqual(before: Map<string, Buffer>, after: Map<string, Buffer>): void {
  assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort());
  for (const [path, bytes] of before) {
    const current = after.get(path);
    assert.ok(current !== undefined && current.equals(bytes), 'pack file changed: ' + path);
  }
}

function readManifest(f: Fixture): RunEvidenceManifest {
  return JSON.parse(readFileSync(join(f.packDir, 'manifest.json'), 'utf8')) as RunEvidenceManifest;
}

function writeManifest(f: Fixture, manifest: JsonRecord): void {
  writeFileSync(join(f.packDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}

function diskSnapshot(dir: string): PackSnapshot {
  const files = [...packSnapshot(dir).entries()].map(([path, bytes]) => ({ path, bytes }));
  return { files, nonRegular: [] };
}

function sealOk(f: Fixture): CliResult {
  const result = seal(f);
  assert.equal(result.status, 0, 'seal should succeed: ' + result.stdout + result.stderr);
  assert.ok(result.json !== null);
  return result;
}

function beginOk(f: Fixture): CliResult {
  const result = begin(f);
  assert.equal(result.status, 0, 'begin should succeed: ' + result.stdout + result.stderr);
  assert.ok(result.json !== null);
  return result;
}

// ---------------------------------------------------------------------------
// C1: one-shot claims and one seal
// ---------------------------------------------------------------------------

test('C1/C5: fake local harness runs begin, seal and verify end to end', () => {
  const f = makeFixture();
  const began = beginOk(f);
  assert.equal(began.json!.ok, true);
  assert.equal(began.json!.command, 'begin');
  assert.ok(existsSync(join(f.packDir, 'claim.json')));
  assert.equal(existsSync(join(f.packDir, 'manifest.json')), false);
  const harness = join(f.dir, 'fake-harness.mjs');
  writeFileSync(harness, [
    "import { appendFileSync, writeFileSync } from 'node:fs';",
    "import { join } from 'node:path';",
    'const [workspace, capture] = process.argv.slice(2);',
    "writeFileSync(join(capture, 'request'), JSON.stringify({ argv: ['fake-harness'] }) + '\\n');",
    "writeFileSync(join(capture, 'stdout'), Buffer.from([104, 105, 13, 10, 255, 254, 10]));",
    "writeFileSync(join(capture, 'stderr'), '');",
    "writeFileSync(join(capture, 'final'), 'fake final reply');",
    "writeFileSync(join(capture, 'budget-before'), JSON.stringify({ remaining: 10 }));",
    "writeFileSync(join(capture, 'budget-after'), JSON.stringify({ remaining: 9 }));",
    "writeFileSync(join(capture, 'session-trace'), JSON.stringify({ e: 'start' }) + '\\n' + JSON.stringify({ e: 'end' }) + '\\n');",
    "appendFileSync(join(workspace, 'allowed/base.txt'), 'written by harness\\n');",
    "writeFileSync(join(capture, 'capture.json'), JSON.stringify({ exitCode: 0, completion: 'complete', outputComplete: true, usage: { tokens: { input: 1, output: 2, total: 3 } }, tempWrites: [], tempAllowlist: [], toolPermissions: ['write-workspace'] }) + '\\n');",
    "process.stdout.write('fake harness finished\\n');",
    ''
  ].join('\n'));
  const harnessResult = spawnSync(process.execPath, [harness, f.workspace, f.captureDir], { cwd: f.dir, encoding: 'utf8' });
  assert.equal(harnessResult.status, 0, harnessResult.stderr);
  assert.equal(harnessResult.stdout, 'fake harness finished\n');
  const sealed = sealOk(f);
  assert.equal(sealed.json!.classification, 'success');
  assert.equal(sealed.json!.verification.status, 'verified');
  assert.equal(sealed.json!.scope.status, 'verified');
  assert.equal(sealed.json!.isolation.mode, 'observation-only');
  assert.equal(sealed.json!.isolation.enforced, false);
  assert.ok((sealed.json!.scope.changes as JsonRecord[]).some((c) => c.path === 'allowed/base.txt' && c.verdict === 'within-allowed'));
  const rawStdout = readFileSync(join(f.packDir, 'raw', 'stdout'));
  assert.deepEqual([...rawStdout], [104, 105, 13, 10, 255, 254, 10]);
  const checked = verify(f);
  assert.equal(checked.status, 0);
  assert.equal(checked.json!.classification, 'success');
  assert.equal(checked.json!.manifestSha256, sealed.json!.manifestSha256);
  assert.equal(checked.json!.verification.status, 'verified');
});

test('C1: begin binds invocationId, sessionId, real workspace, baseline and task sha256', () => {
  const f = makeFixture();
  const began = beginOk(f);
  const claim = JSON.parse(readFileSync(join(f.packDir, 'claim.json'), 'utf8')) as JsonRecord;
  assert.equal(claim.label, f.label);
  assert.equal(typeof claim.invocationId, 'string');
  assert.ok(claim.invocationId.length > 10);
  assert.equal(claim.invocationId, began.json!.invocationId);
  assert.equal(claim.sessionId, f.sessionId);
  assert.equal(claim.workspace, realpathSync(f.workspace));
  assert.equal(claim.baseline, f.baseline);
  assert.equal(claim.taskSha256, sha256Hex(f.taskBytes));
  assert.equal(began.json!.claimSha256, sha256Hex(readFileSync(join(f.packDir, 'claim.json'))));
  const second = beginOk(makeFixture());
  assert.notEqual(began.json!.invocationId, second.json!.invocationId);
});

test('C1: second begin on the same label fails and leaves the claim untouched', () => {
  const f = makeFixture();
  const first = beginOk(f);
  const before = packSnapshot(f.packDir);
  const again = begin(f, { session: 'other-session' });
  assert.equal(again.status, 2);
  assert.equal(again.json!.ok, false);
  assert.equal(again.json!.error.code, 'LABEL_ALREADY_CLAIMED');
  assertPackEqual(before, packSnapshot(f.packDir));
  const claim = JSON.parse(readFileSync(join(f.packDir, 'claim.json'), 'utf8')) as JsonRecord;
  assert.equal(claim.invocationId, first.json!.invocationId);
});

test('C1: concurrent begin attempts let exactly one claim succeed', async () => {
  const f = makeFixture();
  const args = [
    'begin',
    '--root=' + f.packRoot,
    '--label=' + f.label,
    '--workspace=' + f.workspace,
    '--task=' + f.taskPath,
    '--baseline=' + f.baseline,
    '--session=' + f.sessionId,
  ];
  const results = await Promise.all(Array.from({ length: 8 }, () => spawnCliAsync(args)));
  const winners = results.filter((r) => r.status === 0);
  const losers = results.filter((r) => r.status !== 0);
  assert.equal(winners.length, 1);
  assert.equal(losers.length, 7);
  for (const loser of losers) {
    assert.equal(loser.status, 2);
    const parsed = JSON.parse(loser.stdout) as JsonRecord;
    assert.equal(parsed.error.code, 'LABEL_ALREADY_CLAIMED');
  }
  const winner = JSON.parse(winners[0]!.stdout) as JsonRecord;
  const claim = JSON.parse(readFileSync(join(f.packDir, 'claim.json'), 'utf8')) as JsonRecord;
  assert.equal(claim.invocationId, winner.invocationId);
  assert.deepEqual(readdirSync(f.packDir).sort(), ['claim.json']);
});

test('C1: label validation rejects path escapes and unsafe labels', () => {
  const f = makeFixture();
  for (const label of ['../escape', 'a/b', '/abs', '..', '.', '.hidden', 'a b', 'x'.repeat(129)]) {
    const result = begin(f, { label });
    assert.equal(result.status, 2, 'label should be rejected: ' + label);
    assert.equal(result.json!.error.code, 'USAGE');
  }
  assert.equal(existsSync(f.packDir), false);
  assert.equal(existsSync(join(f.packRoot, 'escape')), false);
  assert.equal(existsSync(join(f.dir, 'escape')), false);
});

test('C1: begin rejects same repo, linked worktree, dirty workspace and wrong baseline', () => {
  const f = makeFixture();
  const same = begin(f, { workspace: f.origin });
  assert.equal(same.status, 2);
  assert.equal(same.json!.error.code, 'WORKSPACE_NOT_INDEPENDENT');
  const linked = join(f.dir, 'linked');
  git(f.origin, ['worktree', 'add', '--quiet', '--detach', linked, 'HEAD']);
  const linkedResult = begin(f, { workspace: linked });
  assert.equal(linkedResult.status, 2);
  assert.equal(linkedResult.json!.error.code, 'WORKSPACE_NOT_INDEPENDENT');
  writeFileSync(join(f.workspace, 'untracked.txt'), 'dirty\n');
  const dirty = begin(f);
  assert.equal(dirty.status, 2);
  assert.equal(dirty.json!.error.code, 'WORKSPACE_DIRTY');
  rmSync(join(f.workspace, 'untracked.txt'));
  const wrong = begin(f, { baseline: '0'.repeat(40) });
  assert.equal(wrong.status, 2);
  assert.equal(wrong.json!.error.code, 'BASELINE_MISMATCH');
  assert.equal(existsSync(f.packDir), false);
  beginOk(f);
});

test('C1: occupied label paths and symlinks are refused without touching them', () => {
  const f = makeFixture();
  mkdirSync(f.packDir);
  writeFileSync(join(f.packDir, 'keep.txt'), 'keep\n');
  const occupied = begin(f);
  assert.equal(occupied.status, 2);
  assert.equal(occupied.json!.error.code, 'LABEL_ALREADY_CLAIMED');
  assert.deepEqual(readdirSync(f.packDir), ['keep.txt']);
  assert.equal(readFileSync(join(f.packDir, 'keep.txt'), 'utf8'), 'keep\n');
  const g = makeFixture();
  const target = join(g.dir, 'target');
  mkdirSync(target);
  writeFileSync(join(target, 'keep.txt'), 'target keep\n');
  symlinkSync(target, g.packDir, 'dir');
  const viaLink = begin(g);
  assert.equal(viaLink.status, 2);
  assert.equal(viaLink.json!.error.code, 'LABEL_ALREADY_CLAIMED');
  assert.equal(lstatSync(g.packDir).isSymbolicLink(), true);
  assert.equal(readFileSync(join(target, 'keep.txt'), 'utf8'), 'target keep\n');
});

test('C1: seal without claim and residual packs without manifest are not success', () => {
  const f = makeFixture();
  mkdirSync(f.packDir);
  const noClaim = seal(f);
  assert.equal(noClaim.status, 2);
  assert.equal(noClaim.json!.error.code, 'CLAIM_MISSING');
  rmSync(f.packDir, { recursive: true, force: true });
  beginOk(f);
  const unsealed = verify(f);
  assert.equal(unsealed.status, 1);
  assert.equal(unsealed.json!.ok, false);
  assert.equal(unsealed.json!.classification, 'unknown');
  assert.equal(unsealed.json!.verification.status, 'failed');
  assert.ok((unsealed.json!.verification.errors as string[]).includes('manifest-missing'));
  const missing = cli(['verify', '--pack=' + join(f.dir, 'no-such-pack')]);
  assert.equal(missing.status, 1);
  assert.equal(missing.json!.classification, 'unknown');
  assert.ok((missing.json!.verification.errors as string[]).includes('pack-missing'));
  const missingPackSeal = cli(['seal', '--pack=' + join(f.dir, 'no-such-pack'), '--capture=' + f.captureDir]);
  assert.equal(missingPackSeal.status, 2);
  assert.equal(missingPackSeal.json!.error.code, 'PACK_MISSING');
});

test('C1: seal succeeds once; a second seal or rewrite attempt is refused with bytes unchanged', () => {
  const f = makeFixture();
  beginOk(f);
  appendFileSync(join(f.workspace, 'allowed/base.txt'), 'allowed change\n');
  const first = sealOk(f);
  assert.equal(first.json!.ok, true);
  assert.equal(first.json!.classification, 'success');
  const after = packSnapshot(f.packDir);
  const second = seal(f);
  assert.equal(second.status, 2);
  assert.equal(second.json!.error.code, 'ALREADY_SEALED');
  assertPackEqual(after, packSnapshot(f.packDir));
  writeFileSync(join(f.packDir, 'raw', 'stdout'), Buffer.from('tampered after seal\n'));
  const tamperedBefore = packSnapshot(f.packDir);
  const third = seal(f);
  assert.equal(third.status, 2);
  assert.equal(third.json!.error.code, 'ALREADY_SEALED');
  assertPackEqual(tamperedBefore, packSnapshot(f.packDir));
  const checked = verify(f);
  assert.equal(checked.status, 1);
  assert.equal(checked.json!.classification, 'unknown');
});

// ---------------------------------------------------------------------------
// C2: raw bytes, manifest and recomputation
// ---------------------------------------------------------------------------

test('C2: manifest lists all seven raw roles with exact paths, lengths and sha256', () => {
  const f = makeFixture();
  beginOk(f);
  const sealed = sealOk(f);
  const manifest = readManifest(f);
  assert.deepEqual(manifest.roles.map((role) => role.role), [...RAW_ROLES]);
  for (const role of RAW_ROLES) {
    const entry = manifest.roles.find((item) => item.role === role);
    assert.ok(entry !== undefined && entry.status === 'present');
    assert.equal(entry.path, 'raw/' + role);
    assert.equal(entry.byteLength, f.roleBytes[role].length);
    assert.equal(entry.sha256, sha256Hex(f.roleBytes[role]));
    assert.ok(readFileSync(join(f.packDir, entry.path)).equals(f.roleBytes[role]));
  }
  const rawStdout = readFileSync(join(f.packDir, 'raw', 'stdout'));
  assert.ok(rawStdout.includes(Buffer.from('\r\n')));
  assert.deepEqual([...rawStdout].slice(-3), [0xff, 0xfe, 0x0a]);
  assert.equal(rawStdout.includes(Buffer.from([0xef, 0xbf, 0xbd])), false);
  assert.equal(manifest.label, f.label);
  assert.equal(manifest.sessionId, f.sessionId);
  assert.equal(manifest.exitCode, 0);
  assert.equal(manifest.completion, 'complete');
  assert.equal(manifest.taskSha256, sha256Hex(f.taskBytes));
  assert.equal(manifest.claimSha256, sha256Hex(readFileSync(join(f.packDir, 'claim.json'))));
  assert.equal(manifest.manifestSha256, computeManifestSha256(manifest as unknown as JsonRecord));
  assert.equal(sealed.json!.manifestSha256, manifest.manifestSha256);
  assert.equal(sealed.json!.verification.manifestSha256, manifest.manifestSha256);
  const rawTask = manifest.files.find((entry) => entry.path === 'raw/task.json');
  assert.ok(rawTask !== undefined && rawTask.sha256 === sha256Hex(f.taskBytes));
  assert.equal(manifest.captureMetadata.status, 'present');
});

test('C2: verify recomputes and passes on an untouched pack without modifying it', () => {
  const f = makeFixture();
  beginOk(f);
  sealOk(f);
  const before = packSnapshot(f.packDir);
  const checked = verify(f);
  assert.equal(checked.status, 0, checked.stdout);
  assert.equal(checked.json!.ok, true);
  assert.equal(checked.json!.classification, 'success');
  assert.equal(checked.json!.verification.status, 'verified');
  assert.deepEqual(checked.json!.verification.errors, []);
  for (const check of checked.json!.verification.checks as JsonRecord[]) assert.equal(check.ok, true);
  assertPackEqual(before, packSnapshot(f.packDir));
});

test('C2/C4: a missing role is listed explicitly with a reason and yields unknown', () => {
  const f = makeFixture({
    dropRoles: ['final'],
    metadata: withMetadata({ missingRoles: { final: 'harness crashed before final reply' } }),
  });
  beginOk(f);
  const sealed = seal(f);
  assert.equal(sealed.status, 1);
  assert.equal(sealed.json!.ok, false);
  assert.equal(sealed.json!.classification, 'unknown');
  assert.ok((sealed.json!.reasons as string[]).includes('missing-role:final:harness crashed before final reply'));
  const manifest = readManifest(f);
  const entry = manifest.roles.find((item) => item.role === 'final');
  assert.ok(entry !== undefined && entry.status === 'missing');
  assert.equal(entry.reason, 'harness crashed before final reply');
  assert.equal(existsSync(join(f.packDir, 'raw', 'final')), false);
  const again = seal(f);
  assert.equal(again.status, 2);
  assert.equal(again.json!.error.code, 'ALREADY_SEALED');
  const checked = verify(f);
  assert.equal(checked.status, 1);
  assert.equal(checked.json!.classification, 'unknown');
});

test('C2: a missing role without an explicit reason still gets an explicit reason', () => {
  const f = makeFixture({ dropRoles: ['stderr'] });
  beginOk(f);
  const sealed = seal(f);
  assert.equal(sealed.status, 1);
  const manifest = readManifest(f);
  const entry = manifest.roles.find((item) => item.role === 'stderr');
  assert.ok(entry !== undefined && entry.status === 'missing');
  assert.equal(entry.reason, 'capture file absent: role stderr was not produced');
  assert.equal(sealed.json!.classification, 'unknown');
});

test('C2: a one-byte stdout change is rejected by verify', () => {
  const f = makeFixture();
  beginOk(f);
  sealOk(f);
  const stdoutPath = join(f.packDir, 'raw', 'stdout');
  const original = readFileSync(stdoutPath);
  const tampered = Buffer.from(original);
  const index = tampered.indexOf('l'.charCodeAt(0));
  assert.ok(index >= 0);
  tampered[index] = 'L'.charCodeAt(0);
  assert.equal(tampered.length, original.length);
  writeFileSync(stdoutPath, tampered);
  const checked = verify(f);
  assert.equal(checked.status, 1);
  assert.equal(checked.json!.ok, false);
  assert.equal(checked.json!.classification, 'unknown');
  assert.equal(checked.json!.verification.status, 'failed');
  const errors = checked.json!.verification.errors as string[];
  assert.ok(errors.includes('role-file-mismatch:stdout:sha256'));
  assert.equal(errors.some((entry) => entry.includes('byteLength')), false);
});

test('C2: an unlisted extra file, a deleted listed file and a deleted manifest are rejected', () => {
  const extra = makeFixture();
  beginOk(extra);
  sealOk(extra);
  writeFileSync(join(extra.packDir, 'raw', 'extra.bin'), 'extra\n');
  const extraChecked = verify(extra);
  assert.equal(extraChecked.status, 1);
  assert.ok((extraChecked.json!.verification.errors as string[]).includes('unexpected-file:raw/extra.bin'));
  const deleted = makeFixture();
  beginOk(deleted);
  sealOk(deleted);
  rmSync(join(deleted.packDir, 'raw', 'final'));
  const deletedChecked = verify(deleted);
  assert.equal(deletedChecked.status, 1);
  assert.ok((deletedChecked.json!.verification.errors as string[]).includes('missing-file:raw/final'));
  const noManifest = makeFixture();
  beginOk(noManifest);
  sealOk(noManifest);
  rmSync(join(noManifest.packDir, 'manifest.json'));
  const noManifestChecked = verify(noManifest);
  assert.equal(noManifestChecked.status, 1);
  assert.ok((noManifestChecked.json!.verification.errors as string[]).includes('manifest-missing'));
  assert.equal(noManifestChecked.json!.classification, 'unknown');
});

test('C2: manifest hash edits and re-hashed manifest edits are both rejected', () => {
  const f = makeFixture();
  beginOk(f);
  sealOk(f);
  const raw = JSON.parse(readFileSync(join(f.packDir, 'manifest.json'), 'utf8')) as JsonRecord;
  const edited = JSON.parse(JSON.stringify(raw)) as JsonRecord;
  edited.exitCode = 1;
  writeManifest(f, edited);
  const mismatch = verify(f);
  assert.equal(mismatch.status, 1);
  assert.ok((mismatch.json!.verification.errors as string[]).includes('manifest-digest-mismatch'));
  const zeroed = JSON.parse(JSON.stringify(raw)) as JsonRecord;
  zeroed.manifestSha256 = '0'.repeat(64);
  writeManifest(f, zeroed);
  const zeroChecked = verify(f);
  assert.equal(zeroChecked.status, 1);
  assert.ok((zeroChecked.json!.verification.errors as string[]).includes('manifest-digest-mismatch'));
  const consistent = JSON.parse(JSON.stringify(raw)) as JsonRecord;
  consistent.exitCode = 1;
  consistent.manifestSha256 = computeManifestSha256(consistent);
  writeManifest(f, consistent);
  const consistentChecked = verify(f);
  assert.equal(consistentChecked.status, 1);
  assert.ok((consistentChecked.json!.verification.errors as string[]).includes('manifest-capture-mismatch:exitCode'));
});

test('C2: newline or encoding normalization is rejected; raw bytes stay byte-exact', () => {
  const f = makeFixture();
  beginOk(f);
  sealOk(f);
  const stdoutPath = join(f.packDir, 'raw', 'stdout');
  const original = readFileSync(stdoutPath);
  assert.ok(original.includes(Buffer.from('\r\n')));
  assert.ok(original.includes(Buffer.from([0xff, 0xfe])));
  assert.equal(verify(f).status, 0);
  const normalized = Buffer.from(original.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  assert.notEqual(sha256Hex(normalized), sha256Hex(original));
  writeFileSync(stdoutPath, normalized);
  const checked = verify(f);
  assert.equal(checked.status, 1);
  const errors = checked.json!.verification.errors as string[];
  assert.ok(errors.includes('role-file-mismatch:stdout:sha256'));
  assert.ok(errors.includes('role-file-mismatch:stdout:byteLength'));
  const g = makeFixture();
  beginOk(g);
  sealOk(g);
  appendFileSync(join(g.packDir, 'raw', 'request'), '\n');
  const requestChecked = verify(g);
  assert.equal(requestChecked.status, 1);
  assert.ok((requestChecked.json!.verification.errors as string[]).includes('role-file-mismatch:request:byteLength'));
});

test('C2: symlinks inside a pack and manifest path escapes are rejected', () => {
  const f = makeFixture();
  beginOk(f);
  sealOk(f);
  const outside = join(f.dir, 'outside-target.txt');
  writeFileSync(outside, 'outside target\n');
  symlinkSync(outside, join(f.packDir, 'raw', 'extra-link'));
  const symlinked = verify(f);
  assert.equal(symlinked.status, 1);
  assert.ok((symlinked.json!.verification.errors as string[]).includes('non-regular-file:raw/extra-link'));
  const g = makeFixture();
  beginOk(g);
  sealOk(g);
  const manifest = JSON.parse(readFileSync(join(g.packDir, 'manifest.json'), 'utf8')) as JsonRecord;
  const role = (manifest.roles as JsonRecord[]).find((item) => item.role === 'final')!;
  role.path = '../escape-final';
  manifest.manifestSha256 = computeManifestSha256(manifest);
  writeManifest(g, manifest);
  const escaped = verify(g);
  assert.equal(escaped.status, 1);
  const errors = escaped.json!.verification.errors as string[];
  assert.ok(errors.includes('manifest-invalid:roles.path:final'));
});

// ---------------------------------------------------------------------------
// C3: real git diff, scope and observation-only isolation
// ---------------------------------------------------------------------------

test('C3: changes inside allowed_paths pass with verified scope', () => {
  const f = makeFixture();
  beginOk(f);
  appendFileSync(join(f.workspace, 'allowed', 'base.txt'), 'allowed edit\n');
  writeFileSync(join(f.workspace, 'allowed', 'new.txt'), 'allowed new\n');
  const sealed = sealOk(f);
  assert.equal(sealed.json!.classification, 'success');
  assert.equal(sealed.json!.scope.status, 'verified');
  assert.deepEqual(sealed.json!.scope.outOfBounds, []);
  assert.deepEqual(sealed.json!.scope.violations, []);
  const changes = sealed.json!.scope.changes as JsonRecord[];
  assert.ok(changes.some((c) => c.path === 'allowed/base.txt' && c.status === 'M' && c.verdict === 'within-allowed'));
  assert.ok(changes.some((c) => c.path === 'allowed/new.txt' && c.status === '??' && c.verdict === 'within-allowed'));
  const checked = verify(f);
  assert.equal(checked.status, 0);
  assert.equal(checked.json!.classification, 'success');
  assert.deepEqual(checked.json!.scope.outOfBounds, []);
});

test('C3: outside-allowed add, modify and delete list explicit out-of-bounds paths', () => {
  const f = makeFixture();
  beginOk(f);
  writeFileSync(join(f.workspace, 'extra.txt'), 'extra\n');
  appendFileSync(join(f.workspace, 'outside.txt'), 'modified\n');
  rmSync(join(f.workspace, 'deleted-outside.txt'));
  const sealed = sealOk(f);
  assert.equal(sealed.json!.classification, 'failure');
  assert.equal(sealed.json!.scope.status, 'verified');
  const out = sealed.json!.scope.outOfBounds as JsonRecord[];
  const byPath = new Map(out.map((item) => [item.path, item]));
  assert.equal(byPath.get('extra.txt')?.status, '??');
  assert.equal(byPath.get('outside.txt')?.status, 'M');
  assert.equal(byPath.get('deleted-outside.txt')?.status, 'D');
  for (const item of out) assert.equal(item.reason, 'outside-allowed-paths');
  const violations = sealed.json!.scope.violations as JsonRecord[];
  assert.equal(violations.filter((v) => v.type === 'write-scope').length, 3);
  const reasons = sealed.json!.reasons as string[];
  assert.ok(reasons.includes('scope-violation:write-scope:extra.txt:outside-allowed-paths'));
  const checked = verify(f);
  assert.equal(checked.status, 0);
  assert.equal(checked.json!.classification, 'failure');
  assert.deepEqual((checked.json!.scope.outOfBounds as JsonRecord[]).map((i) => i.path).sort(), ['deleted-outside.txt', 'extra.txt', 'outside.txt']);
});

test('C3: forbidden wins over allowed and is reported as forbidden-path', () => {
  const f = makeFixture();
  beginOk(f);
  appendFileSync(join(f.workspace, 'allowed', 'secret.txt'), 'changed secret\n');
  appendFileSync(join(f.workspace, 'allowed', 'base.txt'), 'allowed edit\n');
  writeFileSync(join(f.workspace, 'forbidden', 'new.txt'), 'forbidden new\n');
  const sealed = sealOk(f);
  assert.equal(sealed.json!.classification, 'failure');
  const changes = sealed.json!.scope.changes as JsonRecord[];
  const byPath = new Map(changes.map((item) => [item.path, item]));
  assert.equal(byPath.get('allowed/secret.txt')?.verdict, 'forbidden');
  assert.equal(byPath.get('allowed/base.txt')?.verdict, 'within-allowed');
  assert.equal(byPath.get('forbidden/new.txt')?.verdict, 'forbidden');
  const out = sealed.json!.scope.outOfBounds as JsonRecord[];
  assert.ok(out.every((item) => item.reason === 'forbidden-path'));
  assert.deepEqual(out.map((item) => item.path).sort(), ['allowed/secret.txt', 'forbidden/new.txt']);
  const reasons = sealed.json!.reasons as string[];
  assert.ok(reasons.includes('scope-violation:write-scope:allowed/secret.txt:forbidden-path'));
});

test('C3: committed, staged, unstaged, untracked, deleted and renamed changes all come from git', () => {
  const f = makeFixture();
  beginOk(f);
  appendFileSync(join(f.workspace, 'allowed', 'base.txt'), 'committed edit\n');
  git(f.workspace, ['add', 'allowed/base.txt']);
  git(f.workspace, ['commit', '-q', '-m', 'committed edit']);
  appendFileSync(join(f.workspace, 'outside.txt'), 'staged edit\n');
  git(f.workspace, ['add', 'outside.txt']);
  appendFileSync(join(f.workspace, 'allowed', 'rename-me.txt'), 'unstaged edit\n');
  writeFileSync(join(f.workspace, 'allowed', 'new-untracked.txt'), 'untracked\n');
  git(f.workspace, ['mv', 'allowed/move-me.txt', 'outside-moved.txt']);
  rmSync(join(f.workspace, 'allowed', 'delete-me.txt'));
  const sealed = sealOk(f);
  assert.equal(sealed.json!.classification, 'failure');
  const changes = sealed.json!.scope.changes as JsonRecord[];
  const byPath = new Map(changes.map((item) => [item.path, item]));
  assert.equal(byPath.get('allowed/base.txt')?.status, 'M');
  assert.equal(byPath.get('outside.txt')?.status, 'M');
  assert.equal(byPath.get('allowed/rename-me.txt')?.status, 'M');
  assert.equal(byPath.get('allowed/new-untracked.txt')?.status, '??');
  assert.equal(byPath.get('allowed/move-me.txt')?.status, 'D');
  assert.equal(byPath.get('outside-moved.txt')?.status, 'A');
  assert.equal(byPath.get('allowed/delete-me.txt')?.status, 'D');
  assert.equal(changes.some((item) => String(item.status).startsWith('R')), false);
  assert.notEqual(git(f.workspace, ['rev-parse', 'HEAD']).trim(), f.baseline);
  assert.equal(verify(f).json!.classification, 'failure');
});

test('C3: tempWrites outside tempAllowlist violate; missing temp data is unknown', () => {
  const allowedFixture = makeFixture({
    metadata: withMetadata({ tempWrites: ['tmp/a.txt', 'tmp/b/c.log'], tempAllowlist: ['tmp/**'] }),
  });
  beginOk(allowedFixture);
  const allowedSealed = sealOk(allowedFixture);
  assert.equal(allowedSealed.json!.classification, 'success');
  assert.equal(allowedSealed.json!.scope.tempWrites.status, 'verified');
  assert.ok((allowedSealed.json!.scope.tempWrites.entries as JsonRecord[]).every((e) => e.allowlisted === true));
  const violating = makeFixture({
    metadata: withMetadata({ tempWrites: ['tmp/a.txt', 'elsewhere/x.txt'], tempAllowlist: ['tmp/**'] }),
  });
  beginOk(violating);
  const violatingSealed = sealOk(violating);
  assert.equal(violatingSealed.json!.classification, 'failure');
  assert.equal(violatingSealed.json!.scope.tempWrites.status, 'violation');
  assert.deepEqual(violatingSealed.json!.scope.tempWrites.violations, ['elsewhere/x.txt']);
  assert.ok((violatingSealed.json!.reasons as string[]).includes('scope-violation:temp-write:elsewhere/x.txt:temp-write-not-allowlisted'));
  const missingWritesMeta = defaultMetadata();
  delete missingWritesMeta.tempWrites;
  const missingWrites = makeFixture({ metadata: missingWritesMeta });
  beginOk(missingWrites);
  const mw = seal(missingWrites);
  assert.equal(mw.status, 1);
  assert.equal(mw.json!.classification, 'unknown');
  assert.equal(mw.json!.scope.status, 'unverified');
  assert.equal(mw.json!.scope.tempWrites.status, 'unknown');
  assert.ok((mw.json!.reasons as string[]).includes('scope-unverified:temp-writes-unknown'));
  const missingAllowMeta = defaultMetadata();
  delete missingAllowMeta.tempAllowlist;
  const missingAllow = makeFixture({ metadata: missingAllowMeta });
  beginOk(missingAllow);
  const ma = seal(missingAllow);
  assert.equal(ma.status, 1);
  assert.equal(ma.json!.classification, 'unknown');
  assert.ok((ma.json!.reasons as string[]).includes('scope-unverified:temp-allowlist-unknown'));
});

test('C3/C4: tool permission declarations are observation-only and never OS proof', () => {
  const claimed = makeFixture({
    metadata: withMetadata({ toolPermissions: { declared: ['fs:write', 'net:deny'], enforced: true, osEnforced: true } }),
  });
  beginOk(claimed);
  const sealed = sealOk(claimed);
  assert.equal(sealed.json!.classification, 'success');
  assert.equal(sealed.json!.isolation.mode, 'observation-only');
  assert.equal(sealed.json!.isolation.enforced, false);
  assert.equal(sealed.json!.isolation.osSandbox, false);
  assert.ok(String(sealed.json!.isolation.note).includes('observation-only'));
  assert.equal(sealed.json!.scope.toolPermissions.status, 'declared');
  assert.equal(sealed.json!.scope.toolPermissions.enforced, false);
  assert.equal(sealed.json!.scope.toolPermissions.claimedEnforcement, true);
  assert.deepEqual(sealed.json!.scope.toolPermissions.declared, ['fs:write', 'net:deny']);
  assert.ok((sealed.json!.reasons as string[]).includes('tool-permission-enforcement-claim-ignored'));
  assert.ok(String(sealed.json!.note).includes('not task acceptance'));
  const missingMeta = defaultMetadata();
  delete missingMeta.toolPermissions;
  const missing = makeFixture({ metadata: missingMeta });
  beginOk(missing);
  const missingSealed = seal(missing);
  assert.equal(missingSealed.status, 1);
  assert.equal(missingSealed.json!.classification, 'unknown');
  assert.equal(missingSealed.json!.scope.status, 'unverified');
  assert.equal(missingSealed.json!.scope.toolPermissions.status, 'unknown');
  assert.equal(missingSealed.json!.scope.toolPermissions.enforced, false);
  assert.ok((missingSealed.json!.reasons as string[]).includes('scope-unverified:tool-permissions-unknown'));
  const unknown = makeFixture({ metadata: withMetadata({ toolPermissions: 'unknown' }) });
  beginOk(unknown);
  const unknownSealed = seal(unknown);
  assert.equal(unknownSealed.status, 1);
  assert.equal(unknownSealed.json!.scope.status, 'unverified');
  assert.equal(unknownSealed.json!.isolation.enforced, false);
});

// ---------------------------------------------------------------------------
// C4: classification and derived analysis
// ---------------------------------------------------------------------------

test('C4: nonzero exit, incomplete completion and incomplete output are failures even with claimedSuccess', () => {
  const exit = makeFixture({ metadata: withMetadata({ exitCode: 1, claimedSuccess: true }) });
  beginOk(exit);
  const exitSealed = sealOk(exit);
  assert.equal(exitSealed.json!.ok, true);
  assert.equal(exitSealed.json!.classification, 'failure');
  assert.ok((exitSealed.json!.reasons as string[]).includes('exit-code-nonzero:1'));
  assert.equal(verify(exit).status, 0);
  assert.equal(verify(exit).json!.classification, 'failure');
  const incomplete = makeFixture({ metadata: withMetadata({ completion: 'incomplete', claimedSuccess: true }) });
  beginOk(incomplete);
  const incompleteSealed = sealOk(incomplete);
  assert.equal(incompleteSealed.json!.classification, 'failure');
  assert.ok((incompleteSealed.json!.reasons as string[]).includes('completion-incomplete'));
  const output = makeFixture({ metadata: withMetadata({ outputComplete: false }) });
  beginOk(output);
  const outputSealed = sealOk(output);
  assert.equal(outputSealed.json!.classification, 'failure');
  assert.ok((outputSealed.json!.reasons as string[]).includes('output-incomplete'));
  const all = makeFixture({ metadata: withMetadata({ exitCode: 2, completion: 'incomplete', outputComplete: false }) });
  beginOk(all);
  const allSealed = sealOk(all);
  assert.equal(allSealed.json!.classification, 'failure');
  assert.deepEqual((allSealed.json!.reasons as string[]).filter((r) => /exit-code|completion|output/.test(r)).sort(), ['completion-incomplete', 'exit-code-nonzero:2', 'output-incomplete']);
});

test('C4: missing or invalid exitCode, completion and outputComplete are unknown', () => {
  const badExitMeta = defaultMetadata();
  badExitMeta.exitCode = '0';
  const badExit = makeFixture({ metadata: badExitMeta });
  beginOk(badExit);
  const badExitSealed = seal(badExit);
  assert.equal(badExitSealed.status, 1);
  assert.equal(badExitSealed.json!.classification, 'unknown');
  assert.equal(badExitSealed.json!.run.exitCode, null);
  assert.ok((badExitSealed.json!.reasons as string[]).includes('invalid-exit-code'));
  const noExitMeta = defaultMetadata();
  delete noExitMeta.exitCode;
  const noExit = makeFixture({ metadata: noExitMeta });
  beginOk(noExit);
  assert.equal(seal(noExit).json!.classification, 'unknown');
  const badCompletion = makeFixture({ metadata: withMetadata({ completion: 'done' }) });
  beginOk(badCompletion);
  const bc = seal(badCompletion);
  assert.equal(bc.json!.classification, 'unknown');
  assert.ok((bc.json!.reasons as string[]).includes('invalid-completion'));
  const badOutput = makeFixture({ metadata: withMetadata({ outputComplete: 'yes' }) });
  beginOk(badOutput);
  const bo = seal(badOutput);
  assert.equal(bo.json!.classification, 'unknown');
  assert.ok((bo.json!.reasons as string[]).includes('invalid-output-complete'));
  const noOutputMeta = defaultMetadata();
  delete noOutputMeta.outputComplete;
  const noOutput = makeFixture({ metadata: noOutputMeta });
  beginOk(noOutput);
  assert.equal(seal(noOutput).json!.classification, 'unknown');
});

test('C4: missing or incomplete usage is unknown, never zero or success', () => {
  const missingMeta = defaultMetadata();
  delete missingMeta.usage;
  const missing = makeFixture({ metadata: missingMeta });
  beginOk(missing);
  const missingSealed = seal(missing);
  assert.equal(missingSealed.status, 1);
  assert.equal(missingSealed.json!.classification, 'unknown');
  assert.ok((missingSealed.json!.reasons as string[]).includes('invalid-usage:usage-missing'));
  assert.equal(missingSealed.json!.run.usage, null);
  const partial = makeFixture({ metadata: withMetadata({ usage: { tokens: { input: 10, output: 5 } } }) });
  beginOk(partial);
  const partialSealed = seal(partial);
  assert.equal(partialSealed.json!.classification, 'unknown');
  assert.ok((partialSealed.json!.reasons as string[]).includes('invalid-usage:usage-tokens-incomplete'));
  assert.equal(partialSealed.json!.run.usage, null);
  const negative = makeFixture({ metadata: withMetadata({ usage: { tokens: { input: -1, output: 5, total: 4 } } }) });
  beginOk(negative);
  assert.equal(seal(negative).json!.classification, 'unknown');
  const cache = makeFixture({ metadata: withMetadata({ usage: { tokens: { input: 1, output: 1, total: 2, cacheRead: 'nope' } } }) });
  beginOk(cache);
  const cacheSealed = seal(cache);
  assert.equal(cacheSealed.json!.classification, 'unknown');
  assert.ok((cacheSealed.json!.reasons as string[]).includes('invalid-usage:usage-cacheRead-invalid'));
  const bool = makeFixture({ metadata: withMetadata({ usage: { tokens: { input: true, output: 1, total: 2 } } }) });
  beginOk(bool);
  assert.equal(seal(bool).json!.classification, 'unknown');
});

test('C4: missing capture metadata never becomes success', () => {
  const f = makeFixture();
  rmSync(f.metaPath);
  beginOk(f);
  const sealed = seal(f);
  assert.equal(sealed.status, 1);
  assert.equal(sealed.json!.classification, 'unknown');
  assert.equal(sealed.json!.run.exitCode, null);
  assert.equal(sealed.json!.run.usage, null);
  assert.ok((sealed.json!.reasons as string[]).includes('invalid-exit-code'));
  assert.ok((sealed.json!.reasons as string[]).includes('invalid-usage:usage-missing'));
  const manifest = readManifest(f);
  assert.equal(manifest.captureMetadata.status, 'missing');
  const checked = verify(f);
  assert.equal(checked.status, 1);
  assert.equal(checked.json!.classification, 'unknown');
});

test('C4/L-001: seal, verify and the shared pure classifier agree on the same evidence', () => {
  const cases: Array<{ fixture: Fixture; expected: string }> = [
    { fixture: makeFixture(), expected: 'success' },
    { fixture: makeFixture({ metadata: withMetadata({ exitCode: 3 }) }), expected: 'failure' },
    { fixture: makeFixture({ metadata: withMetadata({ usage: { tokens: { input: 1, output: 2 } } }) }), expected: 'unknown' },
  ];
  for (const entry of cases) {
    const f = entry.fixture;
    beginOk(f);
    const sealed = seal(f);
    const checked = verify(f);
    assert.equal(sealed.json!.classification, entry.expected);
    assert.equal(checked.json!.classification, entry.expected);
    const manifest = readManifest(f);
    const snapshot = diskSnapshot(f.packDir);
    const integrity = verifyPackIntegrity(snapshot);
    assert.equal(integrity.ok, true, JSON.stringify(integrity.errors));
    const captureBytes = snapshot.files.find((file) => file.path === 'raw/capture.json')!.bytes;
    const taskBytes = snapshot.files.find((file) => file.path === 'raw/task.json')!.bytes;
    const metadata = evaluateCaptureMetadata(captureBytes);
    const parsedTask = parseScopeTask(taskBytes);
    assert.equal(parsedTask.ok, true);
    if (!parsedTask.ok) continue;
    const scope = evaluateScope({
      allowedPaths: parsedTask.task.allowedPaths,
      forbiddenPaths: parsedTask.task.forbiddenPaths,
      baseline: manifest.baseline,
      head: manifest.scope.head,
      changes: manifest.scope.changes,
      metadata,
    });
    const pure = classifyRunEvidence({
      integrityOk: integrity.ok,
      integrityErrors: integrity.errors,
      roleStates: roleStateMapFromEntries(manifest.roles),
      metadata,
      scope,
    });
    assert.equal(pure.classification, checked.json!.classification);
    assert.deepEqual(pure.reasons, checked.json!.reasons);
    assert.equal(pure.classification, entry.expected);
  }
});

test('C4: verify --out writes a derived analysis outside the pack and never overwrites', () => {
  const f = makeFixture();
  beginOk(f);
  const sealed = sealOk(f);
  const before = packSnapshot(f.packDir);
  const out = join(f.dir, 'analysis.json');
  const checked = verify(f, out);
  assert.equal(checked.status, 0);
  assert.equal(existsSync(out), true);
  const analysis = JSON.parse(readFileSync(out, 'utf8')) as JsonRecord;
  assert.equal(analysis.derived, true);
  assert.equal(analysis.command, 'verify');
  assert.equal(analysis.classification, 'success');
  assert.equal(analysis.manifestSha256, sealed.json!.manifestSha256);
  assertPackEqual(before, packSnapshot(f.packDir));
  const outBytes = readFileSync(out);
  const again = verify(f, out);
  assert.equal(again.status, 2);
  assert.equal(again.json!.error.code, 'OUTPUT_EXISTS');
  assert.ok(readFileSync(out).equals(outBytes));
  const inside = verify(f, join(f.packDir, 'analysis.json'));
  assert.equal(inside.status, 2);
  assert.equal(inside.json!.error.code, 'OUT_PROTECTED');
  assert.equal(existsSync(join(f.packDir, 'analysis.json')), false);
  const escape = verify(f, join(f.packDir, 'raw', '..', 'evil.json'));
  assert.equal(escape.status, 2);
  assert.equal(escape.json!.error.code, 'OUT_PROTECTED');
  const manifestPath = verify(f, join(f.packDir, 'manifest.json'));
  assert.equal(manifestPath.status, 2);
  assert.equal(manifestPath.json!.error.code, 'OUT_PROTECTED');
  const link = join(f.dir, 'pack-link');
  symlinkSync(f.packDir, link, 'dir');
  const viaLink = verify(f, join(link, 'analysis.json'));
  assert.equal(viaLink.status, 2);
  assert.equal(viaLink.json!.error.code, 'OUT_PROTECTED');
  assertPackEqual(before, packSnapshot(f.packDir));
});

test('C4: summary exposes classification, verification, scope, isolation, reasons and manifestSha256', () => {
  const f = makeFixture();
  beginOk(f);
  const sealed = sealOk(f);
  for (const key of ['classification', 'verification', 'scope', 'isolation', 'reasons', 'manifestSha256']) {
    assert.ok(Object.prototype.hasOwnProperty.call(sealed.json!, key), 'missing summary key ' + key);
  }
  assert.equal(sealed.json!.derived, true);
  assert.equal(sealed.json!.isolation.mode, 'observation-only');
  assert.equal(sealed.json!.isolation.enforced, false);
  assert.equal(sealed.json!.isolation.osSandbox, false);
  assert.ok(String(sealed.json!.isolation.note).includes('observation-only'));
  assert.equal(sealed.json!.verification.status, 'verified');
  assert.equal(sealed.json!.manifestSha256, readManifest(f).manifestSha256);
  assert.equal(sealed.json!.scope.status, 'verified');
  assert.equal(sealed.json!.scope.toolPermissions.enforced, false);
  assert.ok((sealed.json!.reasons as string[]).length > 0);
  const checked = verify(f);
  for (const key of ['classification', 'verification', 'scope', 'isolation', 'reasons', 'manifestSha256']) {
    assert.ok(Object.prototype.hasOwnProperty.call(checked.json!, key));
  }
  assert.equal(checked.json!.command, 'verify');
  assert.equal(checked.json!.derived, true);
});

test('C5: CLI usage and IO errors exit 2 with structured JSON and no stack trace', () => {
  const noArgs = cli([]);
  assert.equal(noArgs.status, 2);
  assert.equal(noArgs.json!.ok, false);
  assert.equal(noArgs.json!.error.code, 'USAGE');
  assert.equal(noArgs.stderr, '');
  assert.equal(/\n\s+at /.test(noArgs.stdout), false);
  const unknown = cli(['frobnicate']);
  assert.equal(unknown.status, 2);
  assert.equal(unknown.json!.error.code, 'USAGE');
  const missing = cli(['begin', '--root=/tmp/x']);
  assert.equal(missing.status, 2);
  assert.equal(missing.json!.error.code, 'USAGE');
  const extra = cli(['verify', '--pack=/tmp/x', '--force=yes']);
  assert.equal(extra.status, 2);
  assert.equal(extra.json!.error.code, 'USAGE');
  const duplicate = cli(['verify', '--pack=/tmp/x', '--pack=/tmp/y']);
  assert.equal(duplicate.status, 2);
  assert.equal(duplicate.json!.error.code, 'USAGE');
  const empty = cli(['verify', '--pack=']);
  assert.equal(empty.status, 2);
  assert.equal(empty.json!.error.code, 'USAGE');
  const bare = spawnSync(process.execPath, [TOOL, 'verify'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(bare.status, 2);
  assert.equal(bare.stderr, '');
  assert.equal(JSON.parse(bare.stdout).error.code, 'USAGE');
});

test('C5: core is pure and path scope reuses src/core/glob.ts semantics', () => {
  const coreText = readFileSync(CORE, 'utf8');
  assert.equal(/from ['"]node:(fs|child_process|os|path)['"]/.test(coreText), false);
  assert.equal(/Date\.now|new Date\(|Math\.random|process\.env/.test(coreText), false);
  const coreImports = [...coreText.matchAll(/from ['"]([^'"]+)['"]/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(coreImports)].sort(), ['./glob.ts', 'node:crypto']);
  const toolText = readFileSync(TOOL, 'utf8');
  const toolImports = [...toolText.matchAll(/from ['"]([^'"]+)['"]/g)].map((m) => m[1]);
  for (const spec of toolImports) {
    // PF-RUN-EVIDENCE-02 C3: the CLI adapter calls the shared I/O service in-process.
    assert.ok(
      spec.startsWith('node:') || spec === '../core/run-evidence.ts' || spec === '../commands/run-evidence.ts',
      'unexpected tool import ' + spec,
    );
  }
  const metadata = evaluateCaptureMetadata(Buffer.from(JSON.stringify(defaultMetadata())));
  const changes = [
    { status: 'A', path: 'src/a/b.ts' },
    { status: 'M', path: 'top.txt' },
    { status: 'A', path: 'lib/child.ts' },
    { status: 'A', path: 'lib/deep/child.ts' },
    { status: 'A', path: 'assets/logo-1.png' },
    { status: 'A', path: 'assets/logo/deep.png' },
    { status: 'M', path: 'src/gen/x.ts' },
    { status: 'M', path: 'lib/secret.ts' },
    { status: 'A', path: 'src/x.ts' },
  ];
  const scope = evaluateScope({
    allowedPaths: ['src/**', 'top.txt', 'lib/*', 'assets/logo*'],
    forbiddenPaths: ['src/gen/**', 'lib/secret.ts'],
    baseline: 'a'.repeat(40),
    head: 'b'.repeat(40),
    changes,
    metadata,
  });
  const verdicts = new Map(scope.changes.map((item) => [item.path, item.verdict]));
  assert.equal(verdicts.get('src/a/b.ts'), 'within-allowed');
  assert.equal(verdicts.get('top.txt'), 'within-allowed');
  assert.equal(verdicts.get('lib/child.ts'), 'within-allowed');
  assert.equal(verdicts.get('lib/deep/child.ts'), 'outside-allowed');
  assert.equal(verdicts.get('assets/logo-1.png'), 'within-allowed');
  assert.equal(verdicts.get('assets/logo/deep.png'), 'outside-allowed');
  assert.equal(verdicts.get('src/gen/x.ts'), 'forbidden');
  assert.equal(verdicts.get('lib/secret.ts'), 'forbidden');
  assert.equal(verdicts.get('src/x.ts'), 'within-allowed');
  assert.equal(scope.status, 'verified');
  const bad = evaluateScope({
    allowedPaths: ['tool*.ts'],
    forbiddenPaths: [],
    baseline: 'a'.repeat(40),
    head: 'b'.repeat(40),
    changes: [{ status: 'A', path: 'toolx.ts' }],
    metadata,
  });
  assert.equal(bad.status, 'unverified');
  assert.ok(bad.errors.some((error) => error.startsWith('unsupported-task-path-declaration:tool*.ts')));
  const badTemp = evaluateScope({
    allowedPaths: ['src/**'],
    forbiddenPaths: [],
    baseline: 'a'.repeat(40),
    head: 'b'.repeat(40),
    changes: [],
    metadata: evaluateCaptureMetadata(Buffer.from(JSON.stringify(withMetadata({ tempWrites: ['tmp/a.log'], tempAllowlist: ['tmp/*.log'] })))),
  });
  assert.equal(badTemp.status, 'unverified');
  assert.ok(badTemp.errors.some((error) => error.startsWith('unsupported-temp-allowlist-declaration:tmp/*.log')));
});
