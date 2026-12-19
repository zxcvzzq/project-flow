import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import {
  chmodSync, closeSync, constants as fsConstants, existsSync, fstatSync, fsyncSync, linkSync, lstatSync,
  mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, readlinkSync, realpathSync, renameSync,
  rmdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync, writeSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import type { Stats } from 'node:fs';
import {
  FIXED_LAYOUT_LAYOUT_TEMP_PREFIX, FIXED_LAYOUT_LEGACY_MAX_BYTES,
  FIXED_LAYOUT_METADATA_FIELDS, FIXED_LAYOUT_METADATA_MAX_BYTES, FIXED_LAYOUT_TARGET_RELATIVE,
  FIXED_LAYOUT_UNTRACKED_SENTINEL,
  FixedLayoutInitError, assertAuthority, assertFixedLayoutTarget, assertLayoutBinding, assertObservationIdentity,
  assertSafeRelativeName, createFixtureAuthority,
  createFixedLayoutMetadata, decodeFixedLayoutMetadata, encodeFixedLayoutMetadata,
  initializeFixedLayout, isFixtureAuthorityUsable, isWithinDirectory, metadataMatchesBinding,
  parseCheckIgnoreVerbose, planExcludeEdit,
  previewFixedLayoutInit, readLegacyReference, revokeFixtureAuthority, rollbackFixedLayout,
} from '../src/core/fixed-layout-init.ts';
import * as fixedLayoutInitModule from '../src/core/fixed-layout-init.ts';
import type {
  AppliedLayoutChange, ExcludeSnapshot, ExcludeTree, FixtureAction, FixtureAuthority, GitProbeResult,
  LayoutBinding, LayoutInitIo, LayoutInitObservation, LayoutInitOptions, LayoutInitOutcome, LegacyKind, LegacyReadIo,
  LegacyReferenceBinding, LegacyRootKind, StagedHandle,
} from '../src/core/fixed-layout-init.ts';
import { locateLayoutWorkspace } from '../src/core/fixed-layout.ts';
import { runnerLedgerPaths } from '../src/core/agent-runs.ts';
import { deriveProjectKey } from '../src/core/job-journal.ts';

// PF-LAYOUT-02 test fixtures. The ONLY real-disk adapter lives in this private test file.
// It ignores external PF_LAYOUT_* env vars and creates its own exclusive 0700 root beneath realpathSync(tmpdir()).
interface FrozenDirIdentity {
  readonly path: string;
  readonly parentReal: string;
  readonly uid: number;
  readonly device: number;
  readonly inode: number;
  readonly mode: number;
}

const TMP_PARENT_REAL = realpathSync(tmpdir());
const OWNER_UID = typeof process.getuid === 'function' ? process.getuid() : (() => {
  throw new Error('PF-LAYOUT-02 requires POSIX uid support for fixture identity binding');
})();

function captureFrozenDirIdentity(targetPath: string, parentReal: string, expectedMode = 0o700): FrozenDirIdentity {
  assert.notEqual(targetPath, parentReal, 'system temporary parent itself cannot be a fixture write root');
  const st = lstatSync(targetPath);
  assert.equal(st.isDirectory(), true, 'fixture root must be a directory');
  assert.equal(st.isSymbolicLink(), false, 'fixture root must not be a symbolic link');
  const real = realpathSync(targetPath);
  assert.equal(real, targetPath, 'fixture root must be canonical');
  assert.equal(dirname(real), parentReal, 'fixture root must be a direct child of its parent');
  assert.equal(realpathSync(dirname(real)), parentReal, 'fixture parent realpath must match');
  assert.equal(st.uid, OWNER_UID, 'fixture root owner uid mismatch');
  assert.equal(st.mode & 0o7777, expectedMode, 'fixture root mode mismatch');
  return Object.freeze({
    path: real,
    parentReal,
    uid: st.uid,
    device: Number(st.dev),
    inode: Number(st.ino),
    mode: st.mode & 0o7777,
  });
}

function assertFrozenDirIdentity(candidatePath: string, expected: FrozenDirIdentity): void {
  assert.ok(typeof candidatePath === 'string' && candidatePath.length > 0, 'fixture path must be non-empty');
  assert.notEqual(candidatePath, expected.parentReal, 'parent directory itself cannot satisfy fixture guard');
  const st = lstatSync(candidatePath);
  assert.equal(st.isDirectory(), true, 'fixture path must be a directory');
  assert.equal(st.isSymbolicLink(), false, 'fixture path must not be a symbolic link');
  const real = realpathSync(candidatePath);
  assert.equal(real, expected.path, 'fixture path must equal frozen canonical path');
  assert.equal(candidatePath, expected.path, 'fixture input must equal frozen canonical path');
  assert.equal(dirname(real), expected.parentReal, 'fixture parent mismatch');
  assert.equal(realpathSync(dirname(real)), expected.parentReal, 'fixture parent realpath mismatch');
  assert.equal(st.uid, expected.uid, 'fixture uid mismatch');
  assert.equal(Number(st.dev), expected.device, 'fixture device mismatch');
  assert.equal(Number(st.ino), expected.inode, 'fixture inode mismatch');
  assert.equal(st.mode & 0o7777, expected.mode, 'fixture mode mismatch');
}

const FIXTURE_BASE: string = mkdtempSync(join(TMP_PARENT_REAL, 'pf-layout-02-root-'));
chmodSync(FIXTURE_BASE, 0o700);
const FIXTURE_BASE_ID: FrozenDirIdentity = captureFrozenDirIdentity(FIXTURE_BASE, TMP_PARENT_REAL, 0o700);
const PROJECT_NAME = 'pf-layout-02-synthetic';

function sha256Hex(data: Uint8Array | string): string {
  return createHash('sha256').update(typeof data === 'string' ? Buffer.from(data, 'utf8') : data).digest('hex');
}

interface GitResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly timedOut: boolean;
}

function gitProbe(cwd: string, args: readonly string[], env: NodeJS.ProcessEnv, timeout = 15000): GitResult {
  const result = spawnSync('git', ['--no-optional-locks', '-c', 'core.quotePath=false', ...args], {
    cwd, env, encoding: 'utf8', timeout, maxBuffer: 4 * 1024 * 1024, shell: false,
  });
  const error = result.error as NodeJS.ErrnoException | undefined;
  return {
    status: result.status,
    stdout: typeof result.stdout === 'string' ? result.stdout : '',
    stderr: typeof result.stderr === 'string' ? result.stderr : '',
    timedOut: error !== undefined && error.code === 'ETIMEDOUT',
  };
}

function gitOk(cwd: string, args: readonly string[], env: NodeJS.ProcessEnv): string {
  const result = gitProbe(cwd, args, env);
  if (result.status !== 0) {
    throw new Error('fixture git failed (' + String(result.status) + '): ' + args.join(' ') + ' :: ' + result.stderr.slice(0, 200));
  }
  return result.stdout;
}

function tryLstat(target: string): Stats | null {
  try {
    return lstatSync(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

function syncDirectory(dir: string): void {
  let fd: number | null = null;
  try {
    fd = openSync(dir, 'r');
    fsyncSync(fd);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    // Some platforms cannot fsync a directory descriptor; the file fsync still happened.
    if (code !== 'EINVAL' && code !== 'EISDIR' && code !== 'EBADF' && code !== 'ENOTSUP') throw error;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

function writeNewFile(target: string, content: string, mode: number): void {
  const fd = openSync(target, fsConstants.O_WRONLY | fsConstants.O_CREAT | fsConstants.O_EXCL, mode);
  try {
    const buffer = Buffer.from(content, 'utf8');
    let offset = 0;
    while (offset < buffer.length) offset += writeSync(fd, buffer, offset, buffer.length - offset);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

interface SnapshotEntry {
  readonly type: 'file' | 'dir' | 'symlink' | 'special';
  readonly mode: number;
  readonly size: number;
  readonly sha256?: string;
  readonly target?: string;
}

function snapshotTree(root: string): Record<string, SnapshotEntry> {
  const out: Record<string, SnapshotEntry> = {};
  const walk = (dir: string, rel: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const childRel = rel === '' ? entry.name : rel + '/' + entry.name;
      const childPath = join(dir, entry.name);
      const st = lstatSync(childPath);
      const mode = st.mode & 0o777;
      if (st.isSymbolicLink()) {
        out[childRel] = { type: 'symlink', mode, size: st.size, target: readlinkSync(childPath) };
      } else if (st.isDirectory()) {
        // Directory entry size is filesystem allocation noise, not observable content.
        out[childRel] = { type: 'dir', mode, size: 0 };
        walk(childPath, childRel);
      } else if (st.isFile()) {
        out[childRel] = { type: 'file', mode, size: st.size, sha256: sha256Hex(readFileSync(childPath)) };
      } else {
        out[childRel] = { type: 'special', mode, size: st.size };
      }
    }
  };
  walk(root, '');
  return out;
}

function snapshotDifferences(before: Record<string, SnapshotEntry>, after: Record<string, SnapshotEntry>): string[] {
  const keys = new Set<string>([...Object.keys(before), ...Object.keys(after)]);
  const diffs: string[] = [];
  for (const key of [...keys].sort()) {
    const a = before[key];
    const b = after[key];
    if (JSON.stringify(a) !== JSON.stringify(b)) diffs.push(key);
  }
  return diffs;
}

interface FixtureContext {
  readonly X: string;
  readonly home: string;
  readonly flowHome: string;
  readonly xdgCache: string;
  readonly xdgConfig: string;
  readonly xdgData: string;
  readonly npmCache: string;
  readonly tmp: string;
  readonly W: string;
  readonly L: string;
  readonly mainSub: string;
  readonly linkedSub: string;
  readonly externalRoot: string;
  readonly outsideRoot: string;
  readonly env: NodeJS.ProcessEnv;
  readonly workspaceId: string;
}

const fixtureRoots: string[] = [];
const ownedChildIdentities = new Map<string, FrozenDirIdentity>();
const cleanupApproved = new Set<string>();
const keptRoots = new Set<string>();

function keepFixture(fx: Fixture): void {
  keptRoots.add(fx.ctx.X);
}

function approveCleanup(fx: Fixture): void {
  cleanupApproved.add(fx.ctx.X);
}

after(() => {
  const residuals: string[] = [];
  let baseOk = false;
  try {
    assertFrozenDirIdentity(FIXTURE_BASE, FIXTURE_BASE_ID);
    baseOk = true;
  } catch (err) {
    residuals.push(`FIXTURE_BASE identity drift (${FIXTURE_BASE}): ${String(err)}`);
  }
  for (const root of fixtureRoots) {
    const id = ownedChildIdentities.get(root);
    if (!baseOk || id === undefined) {
      residuals.push(`kept unverified child: ${root}`);
      continue;
    }
    try {
      // Both approved fixtures and kept recovery_required fixtures are owned by this suite
      // and have already had their state/residue assertions completed by each test.
      assertFrozenDirIdentity(root, id);
      rmSync(root, { recursive: true, force: true });
    } catch (err) {
      residuals.push(`refused cleanup for ${root}: ${String(err)}`);
    }
  }
  if (baseOk) {
    try {
      assertFrozenDirIdentity(FIXTURE_BASE, FIXTURE_BASE_ID);
      const remaining = readdirSync(FIXTURE_BASE);
      if (remaining.length > 0) {
        residuals.push(`FIXTURE_BASE not empty: ${remaining.join(', ')}`);
      } else {
        rmSync(FIXTURE_BASE, { recursive: true, force: true });
      }
    } catch (err) {
      residuals.push(`refused FIXTURE_BASE cleanup (${FIXTURE_BASE}): ${String(err)}`);
    }
  }
  if (residuals.length > 0) {
    throw new Error('PF-LAYOUT-02 fixture cleanup blocked: ' + residuals.join(' | '));
  }
});

function isolatedEnvironment(dirs: { home: string; flowHome: string; xdgCache: string; xdgConfig: string; xdgData: string; npmCache: string; tmp: string }): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const key of Object.keys(process.env)) {
    const value = process.env[key];
    if (value === undefined) continue;
    if (key === 'HOME' || key === 'FLOW_HOME' || key === 'TMPDIR' || key === 'npm_config_cache') continue;
    if (key.startsWith('XDG_') || key.startsWith('GIT_')) continue;
    env[key] = value;
  }
  return {
    ...env,
    HOME: dirs.home,
    FLOW_HOME: dirs.flowHome,
    XDG_CACHE_HOME: dirs.xdgCache,
    XDG_CONFIG_HOME: dirs.xdgConfig,
    XDG_DATA_HOME: dirs.xdgData,
    npm_config_cache: dirs.npmCache,
    TMPDIR: dirs.tmp,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
  };
}

function createFixtureContext(): FixtureContext {
  assertFrozenDirIdentity(FIXTURE_BASE, FIXTURE_BASE_ID);
  const X = mkdtempSync(join(FIXTURE_BASE, 'pf-layout-02-'));
  chmodSync(X, 0o700);
  const childId = captureFrozenDirIdentity(X, FIXTURE_BASE, 0o700);
  // Register immediately at allocation so partial initialization failures are still tracked for cleanup.
  fixtureRoots.push(X);
  ownedChildIdentities.set(X, childId);
  const home = join(X, 'home');
  const flowHome = join(X, 'flow-home');
  const xdgCache = join(X, 'xdg-cache');
  const xdgConfig = join(X, 'xdg-config');
  const xdgData = join(X, 'xdg-data');
  const npmCache = join(X, 'npm-cache');
  const tmp = join(X, 'tmp');
  const externalRoot = join(X, '外部 根');
  const outsideRoot = join(X, '界外 哨兵');
  for (const dir of [home, flowHome, xdgCache, xdgConfig, xdgData, npmCache, tmp, externalRoot, outsideRoot]) {
    mkdirSync(dir, { mode: 0o700 });
    chmodSync(dir, 0o700);
  }
  const env = isolatedEnvironment({ home, flowHome, xdgCache, xdgConfig, xdgData, npmCache, tmp });
  const W = join(X, '主 树');
  mkdirSync(W, { mode: 0o700 });
  gitOk(W, ['init', '-q', '-b', 'main'], env);
  writeFileSync(join(W, 'README.md'), '# synthetic fixture\n');
  gitOk(W, ['add', 'README.md'], env);
  gitOk(W, ['-c', 'user.name=PF Layout 02', '-c', 'user.email=layout02@example.invalid', 'commit', '-q', '-m', 'synthetic baseline'], env);
  const L = join(X, '链 接');
  gitOk(W, ['worktree', 'add', '-q', '--detach', L], env);
  const mainSub = join(W, '子 目录');
  const linkedSub = join(L, '子 目录');
  mkdirSync(mainSub, { mode: 0o700 });
  mkdirSync(linkedSub, { mode: 0o700 });
  writeFileSync(join(mainSub, '说明.txt'), '主树子目录\n');
  writeFileSync(join(linkedSub, '说明.txt'), '链接树子目录\n');
  writeFileSync(join(W, FIXED_LAYOUT_UNTRACKED_SENTINEL), 'untracked sentinel in main tree\n');
  writeFileSync(join(L, FIXED_LAYOUT_UNTRACKED_SENTINEL), 'untracked sentinel in linked tree\n');
  writeFileSync(join(outsideRoot, 'sentinel.txt'), 'outside authority sentinel payload\n');
  return { X, home, flowHome, xdgCache, xdgConfig, xdgData, npmCache, tmp, W, L, mainSub, linkedSub, externalRoot, outsideRoot, env, workspaceId: randomBytes(16).toString('hex') };
}

function makeBinding(ctx: FixtureContext): LayoutBinding {
  const located = locateLayoutWorkspace(ctx.W, { env: ctx.env });
  const ledger = runnerLedgerPaths(ctx.W, { env: ctx.env });
  return {
    workspaceRoot: ctx.W,
    commonDir: located.commonDir,
    linkedCheckoutRoot: ctx.L,
    workspaceId: ctx.workspaceId,
    project: PROJECT_NAME,
    cloneKey: basename(ledger.root),
    projectKey: deriveProjectKey({ commonDirToplevel: located.workspaceRoot, project: PROJECT_NAME }),
  };
}

interface StagedRecord {
  readonly path: string;
  readonly kind: 'exclude' | 'layout';
  readonly sha256: string;
  readonly bytes: number;
  readonly prior?: ExcludeSnapshot;
  alive: boolean;
}

// Private real-disk adapter used by these tests only. Never exported from the product module.
class DiskLayoutIo implements LayoutInitIo {
  readonly fx: FixtureContext;
  readonly binding: LayoutBinding;
  readonly calls: string[] = [];
  readonly failures = new Set<string>();
  readonly onAfter = new Map<string, () => void>();
  writeCalls = 0;
  gitOverride: ((tree: ExcludeTree, kind: 'checkIgnore' | 'status', relativePath?: string) => GitProbeResult | null) | null = null;
  private readonly staged = new Map<string, StagedRecord>();
  private verifyStage = '';
  private readonly infoDir: string;
  private readonly excludePath: string;

  constructor(fx: FixtureContext, binding: LayoutBinding) {
    this.fx = fx;
    this.binding = binding;
    this.infoDir = binding.commonDir + '/info';
    this.excludePath = binding.commonDir + '/info/exclude';
  }

  private maybeFail(stage: string): void {
    if (this.failures.has(stage)) {
      this.failures.delete(stage);
      throw new Error('injected failure at ' + stage);
    }
  }

  private runAfter(name: string): void {
    const hook = this.onAfter.get(name);
    if (hook !== undefined) {
      this.onAfter.delete(name);
      hook();
    }
  }

  private requireStaged(handle: StagedHandle, kind: 'exclude' | 'layout'): StagedRecord {
    const record = this.staged.get(handle.token);
    if (record === undefined || record.kind !== kind || !record.alive) throw new Error('unknown or spent staged handle');
    if (handle.sha256 !== record.sha256 || handle.bytes !== record.bytes || handle.kind !== record.kind) throw new Error('staged handle does not match its record');
    const st = tryLstat(record.path);
    if (st === null || !st.isFile() || st.nlink !== 1) throw new Error('staged file is missing or no longer an owned regular file');
    if (sha256Hex(readFileSync(record.path)) !== record.sha256) throw new Error('staged file bytes drifted');
    return record;
  }

  private currentExclude(): { exists: boolean; bytes: string; mode: number | null } {
    const st = tryLstat(this.excludePath);
    if (st === null) return { exists: false, bytes: '', mode: null };
    if (st.isSymbolicLink() || !st.isFile()) throw new Error('exclude is not a regular file');
    return { exists: true, bytes: readFileSync(this.excludePath, 'utf8'), mode: st.mode & 0o777 };
  }

  private observeTree(root: string): LayoutInitObservation['mainTree'] {
    const tracked = gitOk(root, ['ls-files', '--stage', '--', '.pf'], this.fx.env).trim() !== '';
    const staged = gitOk(root, ['diff', '--cached', '--name-only', '--', '.pf'], this.fx.env).trim() !== '';
    const head = gitOk(root, ['ls-tree', '-r', '--name-only', 'HEAD', '--', '.pf'], this.fx.env).trim() !== '';
    const pfDir = join(root, '.pf');
    const pfStat = tryLstat(pfDir);
    if (pfStat === null) {
      return { trackedPf: tracked, stagedPf: staged, headPf: head, pfExists: false, pfMode: null, pfEntryNames: [], layoutExists: false, layoutBytes: null, layoutMode: null, layoutNlink: null, layoutIsFile: false, layoutIsLink: false };
    }
    if (pfStat.isSymbolicLink()) throw new FixedLayoutInitError('BOUNDARY_REFUSED', 'observe', 'the .pf directory path is a symbolic link');
    if (!pfStat.isDirectory()) throw new FixedLayoutInitError('BOUNDARY_REFUSED', 'observe', 'the .pf path is not a directory');
    const entries = [...readdirSync(pfDir)].sort();
    const layoutPath = join(pfDir, 'layout.json');
    const leaf = tryLstat(layoutPath);
    if (leaf === null) {
      return { trackedPf: tracked, stagedPf: staged, headPf: head, pfExists: true, pfMode: pfStat.mode & 0o777, pfEntryNames: entries, layoutExists: false, layoutBytes: null, layoutMode: null, layoutNlink: null, layoutIsFile: false, layoutIsLink: false };
    }
    if (leaf.isSymbolicLink()) throw new FixedLayoutInitError('BOUNDARY_REFUSED', 'observe', 'the layout leaf is a symbolic link');
    if (!leaf.isFile()) throw new FixedLayoutInitError('BOUNDARY_REFUSED', 'observe', 'the layout leaf is not a regular file');
    return { trackedPf: tracked, stagedPf: staged, headPf: head, pfExists: true, pfMode: pfStat.mode & 0o777, pfEntryNames: entries, layoutExists: true, layoutBytes: readFileSync(layoutPath, 'utf8'), layoutMode: leaf.mode & 0o777, layoutNlink: leaf.nlink, layoutIsFile: true, layoutIsLink: false };
  }

  observe(_authority: FixtureAuthority): LayoutInitObservation {
    this.calls.push('observe');
    this.verifyStage = '';
    if (this.failures.has('layout:final-check') && existsSync(join(this.fx.W, '.pf', 'layout.json'))) {
      this.failures.delete('layout:final-check');
      throw new Error('injected failure at layout:final-check');
    }
    const rootStat = statSync(this.fx.X);
    const mainRoot = locateLayoutWorkspace(this.fx.W, { env: this.fx.env });
    const mainSubdir = locateLayoutWorkspace(this.fx.mainSub, { env: this.fx.env });
    const linkedRoot = locateLayoutWorkspace(this.fx.L, { env: this.fx.env });
    const linkedSubdir = locateLayoutWorkspace(this.fx.linkedSub, { env: this.fx.env });
    const originRaw = gitOk(this.fx.W, ['remote'], this.fx.env).trim();
    const ledger = runnerLedgerPaths(this.fx.W, { env: this.fx.env });
    const mainResolved = gitOk(this.fx.W, ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude'], this.fx.env).trim();
    const linkedResolved = gitOk(this.fx.L, ['rev-parse', '--path-format=absolute', '--git-path', 'info/exclude'], this.fx.env).trim();
    const exStat = tryLstat(this.excludePath);
    let exclude: LayoutInitObservation['exclude'];
    if (exStat === null) {
      exclude = { exists: false, bytes: '', mode: null, path: this.excludePath, mainResolved, linkedResolved };
    } else {
      if (exStat.isSymbolicLink() || !exStat.isFile()) throw new FixedLayoutInitError('BOUNDARY_REFUSED', 'observe', 'the git exclude path is not a regular file');
      const raw = readFileSync(this.excludePath);
      if (raw.byteLength > 64 * 1024) throw new FixedLayoutInitError('BOUNDARY_REFUSED', 'observe', 'the git exclude file exceeds 64KiB');
      exclude = { exists: true, bytes: raw.toString('utf8'), mode: exStat.mode & 0o777, path: this.excludePath, mainResolved, linkedResolved };
    }
    return {
      fixture: { rootPath: this.fx.X, device: String(rootStat.dev), inode: String(rootStat.ino), generation: 1 },
      workspaceId: this.fx.workspaceId,
      mainRoot, mainSubdir, linkedRoot, linkedSubdir,
      origin: originRaw === '' ? null : originRaw,
      runnerLedgerRoot: ledger.root,
      runnerLedgerInWorktree: ledger.inWorktree,
      exclude,
      mainTree: this.observeTree(this.fx.W),
      linkedTree: this.observeTree(this.fx.L),
    };
  }

  stageExclude(input: { readonly nextBytes: string; readonly prior: ExcludeSnapshot }): StagedHandle {
    this.calls.push('stageExclude');
    this.maybeFail('exclude:stage');
    const current = this.currentExclude();
    if (current.exists !== input.prior.exists || current.bytes !== input.prior.bytes || current.mode !== input.prior.mode) throw new Error('exclude changed before staging');
    const temp = join(this.infoDir, '.exclude.tmp-' + randomBytes(6).toString('hex'));
    writeNewFile(temp, input.nextBytes, 0o600);
    this.writeCalls += 1;
    const token = randomBytes(8).toString('hex');
    const sha256 = sha256Hex(input.nextBytes);
    const bytes = Buffer.byteLength(input.nextBytes, 'utf8');
    this.staged.set(token, { path: temp, kind: 'exclude', sha256, bytes, prior: input.prior, alive: true });
    return { token, kind: 'exclude', sha256, bytes };
  }

  syncExclude(handle: StagedHandle): void {
    this.calls.push('syncExclude');
    this.maybeFail('exclude:sync');
    const record = this.requireStaged(handle, 'exclude');
    const fd = openSync(record.path, 'r');
    try { fsyncSync(fd); } finally { closeSync(fd); }
    syncDirectory(this.infoDir);
    this.writeCalls += 1;
  }

  publishExclude(handle: StagedHandle): void {
    this.calls.push('publishExclude');
    this.maybeFail('exclude:publish');
    const record = this.requireStaged(handle, 'exclude');
    const prior = record.prior as ExcludeSnapshot;
    const current = this.currentExclude();
    if (current.exists !== prior.exists || current.bytes !== prior.bytes || current.mode !== prior.mode) throw new Error('exclude drifted before atomic publication');
    if (prior.exists) {
      chmodSync(record.path, prior.mode ?? 0o600);
      renameSync(record.path, this.excludePath);
    } else {
      linkSync(record.path, this.excludePath);
      unlinkSync(record.path);
      if (lstatSync(this.excludePath).nlink !== 1) throw new Error('published exclude does not have exactly one link');
    }
    syncDirectory(this.infoDir);
    this.writeCalls += 1;
    record.alive = false;
    this.verifyStage = 'exclude:verify';
  }

  discardStaged(handle: StagedHandle): void {
    this.calls.push('discardStaged:' + handle.kind);
    this.maybeFail(handle.kind === 'layout' ? 'rollback:discard-layout' : 'rollback:discard-exclude');
    const record = this.staged.get(handle.token);
    if (record === undefined || !record.alive || record.kind !== handle.kind) throw new Error('cannot discard an unknown or spent staged handle');
    const st = tryLstat(record.path);
    if (st === null || !st.isFile() || st.nlink !== 1) throw new Error('staged file is missing or no longer owned');
    if (sha256Hex(readFileSync(record.path)) !== record.sha256) throw new Error('staged file drifted before discard');
    unlinkSync(record.path);
    record.alive = false;
    syncDirectory(join(record.path, '..'));
    this.writeCalls += 1;
  }

  checkIgnore(tree: ExcludeTree, relativePath: string): GitProbeResult {
    this.calls.push('checkIgnore:' + tree + ':' + relativePath);
    if (this.verifyStage !== '' && this.failures.has(this.verifyStage)) {
      const stage = this.verifyStage;
      this.failures.delete(stage);
      throw new Error('injected failure at ' + stage);
    }
    if (this.gitOverride !== null) {
      const override = this.gitOverride(tree, 'checkIgnore', relativePath);
      if (override !== null) return override;
    }
    const root = tree === 'main' ? this.fx.W : this.fx.L;
    return gitProbe(root, ['check-ignore', '-v', '--no-index', '--', relativePath], this.fx.env);
  }

  status(tree: ExcludeTree): GitProbeResult {
    this.calls.push('status:' + tree);
    if (this.gitOverride !== null) {
      const override = this.gitOverride(tree, 'status');
      if (override !== null) return override;
    }
    const root = tree === 'main' ? this.fx.W : this.fx.L;
    return gitProbe(root, ['status', '--porcelain=v1', '--untracked-files=all'], this.fx.env);
  }

  createPfDirectory(): void {
    this.calls.push('createPfDirectory');
    this.maybeFail('layout:mkdir');
    mkdirSync(join(this.fx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(this.fx.W, '.pf'), 0o700);
    syncDirectory(this.fx.W);
    this.writeCalls += 1;
  }

  stageLayout(bytes: string): StagedHandle {
    this.calls.push('stageLayout');
    this.maybeFail('layout:stage');
    const temp = join(this.fx.W, '.pf', FIXED_LAYOUT_LAYOUT_TEMP_PREFIX + randomBytes(6).toString('hex'));
    writeNewFile(temp, bytes, 0o600);
    this.writeCalls += 1;
    const token = randomBytes(8).toString('hex');
    const sha256 = sha256Hex(bytes);
    const byteLength = Buffer.byteLength(bytes, 'utf8');
    this.staged.set(token, { path: temp, kind: 'layout', sha256, bytes: byteLength, alive: true });
    return { token, kind: 'layout', sha256, bytes: byteLength };
  }

  syncLayout(handle: StagedHandle): void {
    this.calls.push('syncLayout');
    this.maybeFail('layout:sync');
    const record = this.requireStaged(handle, 'layout');
    const fd = openSync(record.path, 'r');
    try { fsyncSync(fd); } finally { closeSync(fd); }
    syncDirectory(join(this.fx.W, '.pf'));
    this.writeCalls += 1;
  }

  publishLayout(handle: StagedHandle): void {
    this.calls.push('publishLayout');
    this.maybeFail('layout:publish');
    const record = this.requireStaged(handle, 'layout');
    const target = join(this.fx.W, '.pf', 'layout.json');
    linkSync(record.path, target);
    unlinkSync(record.path);
    if (lstatSync(target).nlink !== 1) throw new Error('published layout does not have exactly one link');
    syncDirectory(join(this.fx.W, '.pf'));
    this.writeCalls += 1;
    record.alive = false;
    this.verifyStage = 'layout:verify-exclude';
  }

  readLayout(): { readonly bytes: string; readonly mode: number; readonly nlink: number } {
    this.calls.push('readLayout');
    this.maybeFail('layout:readback');
    const target = join(this.fx.W, '.pf', 'layout.json');
    const st = lstatSync(target);
    if (!st.isFile()) throw new Error('layout leaf is not a regular file');
    const result = { bytes: readFileSync(target, 'utf8'), mode: st.mode & 0o777, nlink: st.nlink };
    this.runAfter('readLayout');
    return result;
  }

  removeLayout(expectedBytes: string): void {
    this.calls.push('removeLayout');
    this.maybeFail('rollback:remove-layout');
    const target = join(this.fx.W, '.pf', 'layout.json');
    const st = lstatSync(target);
    if (!st.isFile() || st.nlink !== 1 || (st.mode & 0o777) !== 0o600 || readFileSync(target, 'utf8') !== expectedBytes) {
      throw new Error('layout target is not the owned post-image; refusing to remove');
    }
    unlinkSync(target);
    syncDirectory(join(this.fx.W, '.pf'));
    this.writeCalls += 1;
  }

  removePfDirectory(): void {
    this.calls.push('removePfDirectory');
    this.maybeFail('rollback:remove-pf-dir');
    const dir = join(this.fx.W, '.pf');
    const st = lstatSync(dir);
    if (!st.isDirectory() || (st.mode & 0o777) !== 0o700) throw new Error('the .pf directory is not the owned directory');
    if (readdirSync(dir).length !== 0) throw new Error('.pf is not empty; refusing recursive removal');
    rmdirSync(dir);
    syncDirectory(this.fx.W);
    this.writeCalls += 1;
  }

  restoreExclude(prior: ExcludeSnapshot): void {
    this.calls.push('restoreExclude');
    this.maybeFail('rollback:restore-exclude');
    if (prior.exists) {
      const temp = join(this.infoDir, '.exclude.restore-' + randomBytes(6).toString('hex'));
      writeNewFile(temp, prior.bytes, 0o600);
      chmodSync(temp, prior.mode ?? 0o600);
      renameSync(temp, this.excludePath);
    } else {
      const st = tryLstat(this.excludePath);
      if (st !== null) {
        if (st.isSymbolicLink() || !st.isFile()) throw new Error('exclude path is not an owned file');
        unlinkSync(this.excludePath);
      }
    }
    syncDirectory(this.infoDir);
    this.writeCalls += 1;
  }
}

interface Fixture {
  readonly ctx: FixtureContext;
  readonly binding: LayoutBinding;
  readonly io: DiskLayoutIo;
}

function createFixture(): Fixture {
  const ctx = createFixtureContext();
  const binding = makeBinding(ctx);
  const io = new DiskLayoutIo(ctx, binding);
  return { ctx, binding, io };
}

function authorityFor(fx: Fixture, overrides: Partial<{ rootPath: string; device: string; inode: string; generation: number; allowedRoots: string[]; actions: FixtureAction[]; expiresAt: number }> = {}): FixtureAuthority {
  const st = statSync(fx.ctx.X);
  return createFixtureAuthority({
    rootPath: fx.ctx.X, device: String(st.dev), inode: String(st.ino), generation: 1,
    allowedRoots: [fx.ctx.W, fx.ctx.L], actions: ['inspect', 'init', 'rollback', 'legacy'], expiresAt: Date.now() + 3600_000,
    ...overrides,
  });
}

function canonicalMetadata(binding: LayoutBinding) {
  return createFixedLayoutMetadata({
    workspaceRoot: binding.workspaceRoot, commonDir: binding.commonDir, workspaceId: binding.workspaceId,
    project: binding.project, cloneKey: binding.cloneKey, projectKey: binding.projectKey,
  });
}

function canonicalMetadataBytes(binding: LayoutBinding): string {
  return encodeFixedLayoutMetadata(canonicalMetadata(binding));
}

function readExclude(fx: Fixture): { exists: boolean; bytes: string; mode: number | null } {
  const st = tryLstat(join(fx.binding.commonDir, 'info', 'exclude'));
  if (st === null) return { exists: false, bytes: '', mode: null };
  return { exists: true, bytes: readFileSync(join(fx.binding.commonDir, 'info', 'exclude'), 'utf8'), mode: st.mode & 0o777 };
}

function readLayoutText(fx: Fixture): string | null {
  const leaf = join(fx.ctx.W, '.pf', 'layout.json');
  const st = tryLstat(leaf);
  if (st === null || st.isSymbolicLink() || !st.isFile()) return null;
  return readFileSync(leaf, 'utf8');
}

function stageNames(outcomes: readonly { stage: string }[]): string[] {
  return outcomes.map((step) => step.stage);
}

function probeResult(status: number | null, stdout = '', stderr = '', timedOut = false): GitProbeResult {
  return { status, stdout, stderr, timedOut };
}

function expectInitRefusedUnchanged(fx: Fixture, code: string, stage: string): LayoutInitOutcome {
  const before = snapshotTree(fx.ctx.X);
  const outcome = initFixture(fx);
  assert.equal(outcome.state, 'refused');
  assert.equal(outcome.code, code);
  assert.equal(outcome.stage, stage);
  assert.equal(outcome.change, null);
  assert.equal(outcome.metadataSha256, null);
  assert.equal(fx.io.writeCalls, 0);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);
  approveCleanup(fx);
  return outcome;
}

function expectFixedError(fn: () => unknown, code: string, stage?: string): FixedLayoutInitError {
  try {
    fn();
  } catch (error) {
    if (!(error instanceof FixedLayoutInitError)) throw error;
    assert.equal(error.code, code, 'unexpected error code: ' + error.message);
    if (stage !== undefined) assert.equal(error.stage, stage, 'unexpected error stage: ' + error.message);
    return error;
  }
  assert.fail('expected FixedLayoutInitError ' + code + ' but no error was thrown');
}

function initFixture(fx: Fixture, overrides: Partial<LayoutInitOptions> = {}): LayoutInitOutcome {
  return initializeFixedLayout({ binding: fx.binding, authority: authorityFor(fx), now: Date.now(), io: fx.io, ...overrides });
}

// ------------------------------------------------------- C2 metadata / binding / authority

test('C2: canonical metadata is stable from all four starts and matches only its binding', () => {
  const fx = createFixture();
  const b = fx.binding;
  const metadata = canonicalMetadata(b);
  assert.deepEqual(Object.keys(metadata), [...FIXED_LAYOUT_METADATA_FIELDS]);
  assert.equal(metadata.schemaVersion, 1);
  assert.equal(metadata.layoutVersion, 1);
  assert.equal(metadata.workspaceRoot, fx.ctx.W);
  assert.equal('linkedCheckoutRoot' in metadata, false);
  assert.equal(Object.isFrozen(metadata), true);
  const bytes = canonicalMetadataBytes(b);
  const parsed = JSON.parse(bytes);
  assert.deepEqual(Object.keys(parsed), [...FIXED_LAYOUT_METADATA_FIELDS]);
  assert.equal(bytes.endsWith('\n'), true);
  assert.equal(bytes.endsWith('\n\n'), false);
  assert.ok(Buffer.byteLength(bytes) <= FIXED_LAYOUT_METADATA_MAX_BYTES);
  assert.equal(encodeFixedLayoutMetadata(decodeFixedLayoutMetadata(bytes)), bytes);
  assert.equal(decodeFixedLayoutMetadata(Buffer.from(bytes, 'utf8')).workspaceRoot, b.workspaceRoot);
  assert.deepEqual(decodeFixedLayoutMetadata(bytes), metadata);
  assert.equal(metadataMatchesBinding(metadata, b), true);
  for (const start of [fx.ctx.W, fx.ctx.mainSub, fx.ctx.L, fx.ctx.linkedSub]) {
    const located = locateLayoutWorkspace(start, { env: fx.ctx.env });
    const expectedRoot = start === fx.ctx.W || start === fx.ctx.mainSub ? fx.ctx.W : fx.ctx.L;
    assert.equal(located.checkoutRoot, expectedRoot);
    assert.equal(located.workspaceRoot, b.workspaceRoot);
    assert.equal(located.commonDir, b.commonDir);
    assert.equal(located.isLinked, expectedRoot === fx.ctx.L);
    const ledger = runnerLedgerPaths(located.checkoutRoot, { env: fx.ctx.env });
    assert.equal(basename(ledger.root), b.cloneKey);
    assert.equal(ledger.inWorktree, false);
    assert.equal(deriveProjectKey({ commonDirToplevel: located.workspaceRoot, project: PROJECT_NAME }), b.projectKey);
  }
  assert.equal(metadataMatchesBinding(metadata, { ...b, project: 'another-project' }), false);
  assert.equal(metadataMatchesBinding(metadata, { ...b, workspaceId: '0'.repeat(32) }), false);
  assert.equal(metadataMatchesBinding(metadata, { ...b, cloneKey: b.cloneKey + '-x' }), false);
  assert.equal(metadataMatchesBinding(metadata, { ...b, projectKey: '0'.repeat(64) }), false);
  assert.equal(metadataMatchesBinding(metadata, { ...b, workspaceRoot: fx.ctx.X }), false);
  approveCleanup(fx);
});

test('C2: strict metadata decoding rejects malformed, non-canonical, mistyped and oversized bytes', () => {
  const fx = createFixture();
  const b = fx.binding;
  const text = canonicalMetadataBytes(b);
  const obj = JSON.parse(text);
  const withoutClone = { ...obj };
  delete withoutClone.cloneKey;
  const reordered: Record<string, unknown> = {};
  for (const key of [...FIXED_LAYOUT_METADATA_FIELDS.slice(1), FIXED_LAYOUT_METADATA_FIELDS[0]]) reordered[key] = obj[key];
  const cases: Array<[string, unknown, string]> = [
    ['empty string', '', 'INVALID_METADATA'],
    ['empty bytes', new Uint8Array(0), 'INVALID_METADATA'],
    ['non-byte value', 17, 'INVALID_METADATA'],
    ['invalid UTF-8', new Uint8Array([0x7b, 0xff, 0x0a]), 'INVALID_METADATA_ENCODING'],
    ['oversized', 'x'.repeat(FIXED_LAYOUT_METADATA_MAX_BYTES + 1), 'METADATA_TOO_LARGE'],
    ['no trailing newline', text.slice(0, -1), 'NON_CANONICAL_METADATA'],
    ['extra blank line', text + '\n', 'NON_CANONICAL_METADATA'],
    ['broken JSON', '{\n', 'INVALID_METADATA_JSON'],
    ['non-object JSON', '[]\n', 'INVALID_METADATA'],
    ['missing field', JSON.stringify(withoutClone) + '\n', 'NON_CANONICAL_METADATA'],
    ['unknown field', JSON.stringify({ ...obj, extra: true }) + '\n', 'NON_CANONICAL_METADATA'],
    ['reordered fields', JSON.stringify(reordered) + '\n', 'NON_CANONICAL_METADATA'],
    ['duplicate field', text.replace('{', '{"schemaVersion":1,'), 'NON_CANONICAL_METADATA'],
    ['whitespace encoding', text.replace('"schemaVersion":1', '"schemaVersion": 1'), 'NON_CANONICAL_METADATA'],
    ['schemaVersion 2', text.replace('"schemaVersion":1', '"schemaVersion":2'), 'UNSUPPORTED_VERSION'],
    ['layoutVersion 2', text.replace('"layoutVersion":1', '"layoutVersion":2'), 'UNSUPPORTED_VERSION'],
    ['bad project name', text.replace(PROJECT_NAME, 'bad project'), 'INVALID_BINDING'],
    ['uppercase workspaceId', text.replace(b.workspaceId, 'A'.repeat(32)), 'INVALID_BINDING'],
    ['relative workspaceRoot', text.replace(JSON.stringify(b.workspaceRoot), JSON.stringify('relative/root')), 'INVALID_BINDING'],
    ['short projectKey', text.replace(b.projectKey, '0'.repeat(63)), 'INVALID_BINDING'],
  ];
  for (const [label, input, code] of cases) {
    expectFixedError(() => decodeFixedLayoutMetadata(input), code, label === 'bad project name' || label === 'uppercase workspaceId' || label === 'relative workspaceRoot' || label === 'short projectKey' ? 'metadata' : undefined);
  }
  approveCleanup(fx);
});

test('C2: binding validation rejects wrong root pairs and malformed key domains', () => {
  const fx = createFixture();
  const b = fx.binding;
  assert.doesNotThrow(() => assertLayoutBinding(b));
  const patches: Array<[string, Partial<LayoutBinding>]> = [
    ['linked equals workspace', { linkedCheckoutRoot: b.workspaceRoot }],
    ['linked nested in workspace', { linkedCheckoutRoot: b.workspaceRoot + '/nested-link' }],
    ['workspace nested in linked', { workspaceRoot: b.linkedCheckoutRoot + '/nested-main' }],
    ['commonDir equals workspace', { commonDir: b.workspaceRoot }],
    ['relative workspaceRoot', { workspaceRoot: 'relative/root' }],
    ['trailing slash workspaceRoot', { workspaceRoot: b.workspaceRoot + '/' }],
    ['double slash commonDir', { commonDir: b.commonDir + '//info' }],
    ['workspaceId uppercase', { workspaceId: 'A'.repeat(32) }],
    ['workspaceId short', { workspaceId: 'abc' }],
    ['project with whitespace', { project: 'bad name' }],
    ['project too long', { project: 'a'.repeat(65) }],
    ['cloneKey with slash', { cloneKey: 'bad/key' }],
    ['cloneKey too long', { cloneKey: 'k'.repeat(201) }],
    ['cloneKey empty', { cloneKey: '' }],
    ['projectKey uppercase', { projectKey: 'A'.repeat(64) }],
    ['projectKey short', { projectKey: 'abc' }],
  ];
  for (const [label, patch] of patches) {
    expectFixedError(() => assertLayoutBinding({ ...b, ...patch }), 'INVALID_BINDING', 'binding');
    assert.ok(label.length > 0);
  }
  expectFixedError(() => assertLayoutBinding(null), 'INVALID_BINDING', 'binding');
  assert.equal(isWithinDirectory('/a/b', '/a/b'), true);
  assert.equal(isWithinDirectory('/a/b', '/a/b/c'), true);
  assert.equal(isWithinDirectory('/a/b', '/a/bc'), false);
  assert.equal(isWithinDirectory('/a/b', '/a/b-old'), false);
  approveCleanup(fx);
});

test('C2: authority is bound to the issued object, roots, actions and expiry', () => {
  const fx = createFixture();
  const auth = authorityFor(fx);
  const check = { now: Date.now(), action: 'init' as const, roots: [fx.ctx.W, fx.ctx.L] };
  assert.doesNotThrow(() => assertAuthority(auth, check));
  assert.equal(isFixtureAuthorityUsable(auth, check), true);
  assert.equal(Object.isFrozen(auth), true);
  assert.equal(Object.isFrozen(auth.allowedRoots), true);
  assert.equal(/^[0-9a-f]{32}$/.test(auth.capabilityId), true);
  assert.equal(auth.rootPath, fx.ctx.X);
  assert.equal(auth.device, String(statSync(fx.ctx.X).dev));
  assert.equal(auth.inode, String(statSync(fx.ctx.X).ino));
  assert.equal(auth.generation, 1);
  expectFixedError(() => assertAuthority({ ...auth }, check), 'CAPABILITY_REQUIRED', 'authority');
  expectFixedError(() => assertAuthority(JSON.parse(JSON.stringify(auth)), check), 'CAPABILITY_REQUIRED', 'authority');
  expectFixedError(() => assertAuthority(null, check), 'CAPABILITY_REQUIRED', 'authority');
  expectFixedError(() => assertAuthority(auth, { ...check, roots: [fx.ctx.outsideRoot] }), 'CAPABILITY_ROOT_DENIED', 'authority');
  expectFixedError(() => assertAuthority(auth, { ...check, roots: [fx.ctx.W + '-sibling'] }), 'CAPABILITY_ROOT_DENIED', 'authority');
  expectFixedError(() => assertAuthority(auth, { ...check, roots: [''] }), 'CAPABILITY_ROOT_DENIED', 'authority');
  const inspectOnly = authorityFor(fx, { actions: ['inspect'] });
  expectFixedError(() => assertAuthority(inspectOnly, check), 'CAPABILITY_ACTION_DENIED', 'authority');
  assert.equal(isFixtureAuthorityUsable(inspectOnly, { ...check, action: 'inspect' }), true);
  const soon = authorityFor(fx, { expiresAt: Date.now() + 10_000 });
  expectFixedError(() => assertAuthority(soon, { ...check, now: Date.now() + 20_000 }), 'CAPABILITY_EXPIRED', 'authority');
  expectFixedError(() => assertAuthority(auth, { ...check, now: Number.NaN }), 'CAPABILITY_EXPIRED', 'authority');
  const revocable = authorityFor(fx);
  assert.equal(revokeFixtureAuthority(revocable), true);
  expectFixedError(() => assertAuthority(revocable, check), 'CAPABILITY_REVOKED', 'authority');
  assert.equal(isFixtureAuthorityUsable(revocable, check), false);
  assert.equal(revokeFixtureAuthority({ ...auth }), false);
  assert.equal(revokeFixtureAuthority(null), false);
  approveCleanup(fx);
});

test('C1: authority and binding refusals occur before observe with zero writes and no snapshot change', () => {
  const fx = createFixture();
  const baseline = snapshotTree(fx.ctx.X);
  const baseNow = Date.now();
  const makeOptions = (overrides: Record<string, unknown>): LayoutInitOptions => ({ binding: fx.binding, authority: authorityFor(fx), now: baseNow, io: fx.io, ...overrides } as LayoutInitOptions);
  const revoked = authorityFor(fx);
  assert.equal(revokeFixtureAuthority(revoked), true);
  const cases: Array<[string, LayoutInitOptions, string, string]> = [
    ['missing authority', makeOptions({ authority: undefined }), 'CAPABILITY_REQUIRED', 'authority'],
    ['replayed authority', makeOptions({ authority: JSON.parse(JSON.stringify(authorityFor(fx))) }), 'CAPABILITY_REQUIRED', 'authority'],
    ['revoked authority', makeOptions({ authority: revoked }), 'CAPABILITY_REVOKED', 'authority'],
    ['expired authority', makeOptions({ authority: authorityFor(fx, { expiresAt: baseNow - 1000 }) }), 'CAPABILITY_EXPIRED', 'authority'],
    ['action denied', makeOptions({ authority: authorityFor(fx, { actions: ['inspect'] }) }), 'CAPABILITY_ACTION_DENIED', 'authority'],
    ['root outside allowlist', makeOptions({ authority: authorityFor(fx, { allowedRoots: [fx.ctx.outsideRoot] }) }), 'CAPABILITY_ROOT_DENIED', 'authority'],
    ['invalid binding root', makeOptions({ binding: { ...fx.binding, linkedCheckoutRoot: fx.binding.workspaceRoot } }), 'INVALID_BINDING', 'binding'],
  ];
  for (const [label, options, code, stage] of cases) {
    const callsBefore = fx.io.calls.length;
    const outcome = initializeFixedLayout(options);
    assert.equal(outcome.state, 'refused', label);
    assert.equal(outcome.code, code, label);
    assert.equal(outcome.stage, stage, label);
    assert.equal(outcome.change, null, label);
    assert.equal(outcome.steps.length, 0, label);
    assert.equal(fx.io.calls.length, callsBefore, label + ' must not call the io port');
    assert.deepEqual(snapshotDifferences(baseline, snapshotTree(fx.ctx.X)), [], label + ' must not change the fixture');
  }
  assert.equal(fx.io.writeCalls, 0);
  approveCleanup(fx);
});

test('C1: a fresh process imports the module without filesystem side effects or an enabled entrypoint', () => {
  const fx = createFixture();
  const baseline = snapshotTree(fx.ctx.X);
  const moduleUrl = new URL('../src/core/fixed-layout-init.ts', import.meta.url).href;
  const script = 'const m = await import(' + JSON.stringify(moduleUrl) + '); console.log(JSON.stringify(Object.keys(m).sort()));';
  const probe = spawnSync(process.execPath, ['--input-type=module', '--no-warnings', '-e', script], {
    cwd: fx.ctx.externalRoot,
    env: fx.ctx.env,
    encoding: 'utf8',
    timeout: 15000,
  });
  assert.equal(probe.error, undefined, 'fresh import probe must start and finish without error');
  assert.equal(probe.signal, null);
  assert.equal(probe.status, 0, 'fresh import must succeed: ' + probe.stderr);
  assert.equal(probe.stderr, '');
  const exported = JSON.parse(probe.stdout.trim()) as string[];
  assert.deepEqual(exported, Object.keys(fixedLayoutInitModule).sort());
  assert.equal(exported.includes('default'), false, 'the module must not install an implicit default entrypoint');
  for (const name of exported) {
    assert.doesNotMatch(name, /^(?:main|run|auto|install|enable|write|approve|migrate|execute)/i, 'import alone must not expose an automatic or write entrypoint: ' + name);
  }
  for (const entry of ['package.json', 'src/cli.ts', 'plugin/mcp-server.mjs', 'plugin/observatory-detail.mjs']) {
    const text = readFileSync(new URL('../' + entry, import.meta.url), 'utf8');
    assert.equal(text.includes('fixed-layout-init'), false, entry + ' must not wire the new module');
  }
  assert.deepEqual(snapshotDifferences(baseline, snapshotTree(fx.ctx.X)), [], 'a fresh import must leave the fixture tree byte-for-byte unchanged');
  assert.equal(fx.io.writeCalls, 0);
  approveCleanup(fx);
});

// ------------------------------------------------------- C3 boundary

test('C3: only W .pf/layout.json is a legal target; all control-code families are refused per code point', () => {
  const fx = createFixture();
  assert.doesNotThrow(() => assertFixedLayoutTarget('W', '.pf/layout.json'));
  assert.equal(FIXED_LAYOUT_TARGET_RELATIVE, '.pf/layout.json');
  for (const root of ['H', 'C', 'O', 'w', 'W ', '', 'W/']) {
    expectFixedError(() => assertFixedLayoutTarget(root, '.pf/layout.json'), 'BOUNDARY_REFUSED', 'boundary');
  }
  const aliases = [
    '.pf/./layout.json', '.pf//layout.json', '.pf/../.pf/layout.json', '/.pf/layout.json',
    '.pf\\layout.json', 'C:.pf/layout.json', '.pf/layout.json/', ' .pf/layout.json', '.pf/layout.json ',
    '.pf-old/layout.json', 'sub/.pf/layout.json', '.pf/layout.json\u0000', '.pf/layout.json\u0085',
    '.pf/Layout.json', '.pf/layout.json.', '.pf/布局.json',
  ];
  for (const alias of aliases) {
    expectFixedError(() => assertFixedLayoutTarget('W', alias), 'BOUNDARY_REFUSED', 'boundary');
  }
  for (const good of ['docs/engineering/evidence/agent-runs.jsonl', '中文目录/说明.txt', '.scratch/notes.txt', '.pf/layout.json']) {
    assert.equal(assertSafeRelativeName(good), good);
  }
  const badNames = ['', '/a', 'a/', 'a//b', 'a/./b', 'a/../b', '..', '.', 'a\\b', 'C:a', 'a:b', 'a b', 'a\tb', 'a\u00a0b', 'e\u0301', 'a'.repeat(4097)];
  for (const bad of badNames) {
    expectFixedError(() => assertSafeRelativeName(bad), 'BOUNDARY_REFUSED');
  }
  for (const bad of [null, 17, {}, []]) {
    expectFixedError(() => assertSafeRelativeName(bad), 'BOUNDARY_REFUSED');
  }
  for (let cp = 0; cp <= 0x1f; cp += 1) {
    expectFixedError(() => assertSafeRelativeName('safe/a' + String.fromCodePoint(cp) + 'b'), 'BOUNDARY_REFUSED');
  }
  expectFixedError(() => assertSafeRelativeName('safe/a' + String.fromCodePoint(0x7f) + 'b'), 'BOUNDARY_REFUSED');
  for (let cp = 0x80; cp <= 0x9f; cp += 1) {
    const error = expectFixedError(() => assertSafeRelativeName('safe/a' + String.fromCodePoint(cp) + 'b'), 'BOUNDARY_REFUSED');
    assert.match(error.reason, new RegExp('C1 control character U\\+' + cp.toString(16).padStart(4, '0'), 'i'));
  }
  const source = readFileSync(new URL('../src/core/fixed-layout-init.ts', import.meta.url), 'utf8');
  const c1Loop = source.indexOf('for (let cp = 0x80; cp <= 0x9f');
  const whitespaceCheck = source.indexOf('if (/\\s/u.test(value))');
  const nfcCheck = source.indexOf("value.normalize('NFC') !== value");
  assert.ok(c1Loop > 0 && whitespaceCheck > c1Loop && nfcCheck > c1Loop, 'the explicit C1 loop must run before whitespace and NFC checks');
  approveCleanup(fx);
});

test('C3: observation identity enforces fixture, workspace, topology, ledger and exclude binding', () => {
  const fx = createFixture();
  const auth = authorityFor(fx);
  const observation = fx.io.observe(auth);
  assert.doesNotThrow(() => assertObservationIdentity(fx.binding, auth, observation));
  const mutations: Array<[string, (copy: any) => void, string]> = [
    ['fixture inode', (o) => { o.fixture.inode = String(Number(o.fixture.inode) + 1); }, 'FIXTURE_IDENTITY_MISMATCH'],
    ['fixture device', (o) => { o.fixture.device = o.fixture.device + '0'; }, 'FIXTURE_IDENTITY_MISMATCH'],
    ['fixture root', (o) => { o.fixture.rootPath = o.fixture.rootPath + '-other'; }, 'FIXTURE_IDENTITY_MISMATCH'],
    ['workspaceId', (o) => { o.workspaceId = '0'.repeat(32) === o.workspaceId ? '1'.repeat(32) : '0'.repeat(32); }, 'WORKSPACE_ID_MISMATCH'],
    ['mainRoot isLinked', (o) => { o.mainRoot.isLinked = true; }, 'WORKSPACE_BINDING_MISMATCH'],
    ['mainRoot commonDir', (o) => { o.mainRoot.commonDir = o.mainRoot.commonDir + '-other'; }, 'WORKSPACE_BINDING_MISMATCH'],
    ['mainSubdir checkoutRoot', (o) => { o.mainSubdir.checkoutRoot = o.linkedRoot.checkoutRoot; }, 'WORKSPACE_BINDING_MISMATCH'],
    ['linkedRoot gitDir', (o) => { o.linkedRoot.gitDir = o.mainRoot.gitDir; }, 'WORKSPACE_BINDING_MISMATCH'],
    ['linkedRoot gitDir outside worktrees', (o) => { o.linkedRoot.gitDir = o.mainRoot.gitDir + '/worktrees-not'; }, 'WORKSPACE_BINDING_MISMATCH'],
    ['linkedSubdir isLinked', (o) => { o.linkedSubdir.isLinked = false; }, 'WORKSPACE_BINDING_MISMATCH'],
    ['linkedSubdir missing', (o) => { delete o.linkedSubdir; }, 'INVALID_OBSERVATION'],
    ['origin present', (o) => { o.origin = 'origin'; }, 'ORIGIN_PRESENT'],
    ['ledger in worktree', (o) => { o.runnerLedgerInWorktree = true; }, 'RUNNER_LEDGER_UNBOUND'],
    ['cloneKey basename', (o) => { o.runnerLedgerRoot = '/tmp/not-the-clone-key'; }, 'CLONE_KEY_MISMATCH'],
    ['exclude path', (o) => { o.exclude.path = o.exclude.path + '-other'; }, 'EXCLUDE_PATH_MISMATCH'],
    ['mainResolved', (o) => { o.exclude.mainResolved = o.mainResolved + '-other'; }, 'EXCLUDE_PATH_MISMATCH'],
    ['linkedResolved', (o) => { o.exclude.linkedResolved = o.exclude.linkedResolved + '-other'; }, 'EXCLUDE_PATH_MISMATCH'],
    ['exclude exists not boolean', (o) => { o.exclude.exists = 'no'; }, 'INVALID_OBSERVATION'],
    ['existing exclude without mode', (o) => { o.exclude.exists = true; o.exclude.bytes = 'x'; o.exclude.mode = null; }, 'INVALID_OBSERVATION'],
    ['missing exclude with bytes', (o) => { o.exclude.exists = false; o.exclude.bytes = 'x'; o.exclude.mode = null; }, 'INVALID_OBSERVATION'],
  ];
  for (const [label, mutate, code] of mutations) {
    const copy = structuredClone(observation);
    mutate(copy);
    expectFixedError(() => assertObservationIdentity(fx.binding, auth, copy), code, 'identity');
    assert.ok(label.length > 0);
  }
  expectFixedError(() => assertObservationIdentity(fx.binding, auth, null as unknown as LayoutInitObservation), 'INVALID_OBSERVATION', 'identity');
  approveCleanup(fx);
});

test('C3: symlinked .pf or leaf, hard-linked leaf and FIFO targets are refused before any write', () => {
  {
    const fx = createFixture();
    symlinkSync(fx.ctx.externalRoot, join(fx.ctx.W, '.pf'));
    const outcome = expectInitRefusedUnchanged(fx, 'BOUNDARY_REFUSED', 'observe');
    assert.deepEqual(stageNames(outcome.steps), []);
    approveCleanup(fx);
  }
  {
    const fx = createFixture();
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    symlinkSync(join(fx.ctx.outsideRoot, 'sentinel.txt'), join(fx.ctx.W, '.pf', 'layout.json'));
    const outcome = expectInitRefusedUnchanged(fx, 'BOUNDARY_REFUSED', 'observe');
    assert.deepEqual(stageNames(outcome.steps), []);
    approveCleanup(fx);
  }
  {
    const fx = createFixture();
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    const source = join(fx.ctx.X, 'hard-source.json');
    writeNewFile(source, canonicalMetadataBytes(fx.binding), 0o600);
    linkSync(source, join(fx.ctx.W, '.pf', 'layout.json'));
    const outcome = expectInitRefusedUnchanged(fx, 'UNEXPECTED_LINK_COUNT', 'preflight');
    assert.deepEqual(stageNames(outcome.steps), ['observe']);
    approveCleanup(fx);
  }
  {
    const fx = createFixture();
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    const made = spawnSync('mkfifo', [join(fx.ctx.W, '.pf', 'layout.json')], { encoding: 'utf8' });
    assert.equal(made.status, 0, made.stderr);
    const outcome = expectInitRefusedUnchanged(fx, 'BOUNDARY_REFUSED', 'observe');
    assert.deepEqual(stageNames(outcome.steps), []);
    approveCleanup(fx);
  }
});

test('C3: replacing the layout leaf after preflight is left for manual recovery, with the sentinel never read', () => {
  const fx = createFixture();
  const auth = authorityFor(fx);
  const now = Date.now();
  const sentinelPath = join(fx.ctx.outsideRoot, 'sentinel.txt');
  const sentinelBefore = readFileSync(sentinelPath);
  const leaf = join(fx.ctx.W, '.pf', 'layout.json');
  fx.io.onAfter.set('readLayout', () => {
    unlinkSync(leaf);
    symlinkSync(sentinelPath, leaf);
  });
  const outcome = initializeFixedLayout({ binding: fx.binding, authority: auth, now, io: fx.io });
  assert.equal(outcome.state, 'recovery_required');
  assert.equal(outcome.code, 'BOUNDARY_REFUSED');
  assert.equal(outcome.stage, 'observe');
  assert.equal(outcome.change, null);
  assert.deepEqual(outcome.differences, ['post-failure observation failed']);
  const finalCheck = outcome.steps.find((step) => step.stage === 'layout:final-check');
  assert.equal(finalCheck?.outcome, 'failed');
  const last = outcome.steps[outcome.steps.length - 1];
  assert.equal(last.stage, 'rollback:observe');
  assert.equal(last.outcome, 'compensation_failed');
  assert.equal(fx.io.calls.includes('removeLayout'), false);
  assert.equal(fx.io.calls.includes('removePfDirectory'), false);
  assert.equal(fx.io.calls.includes('restoreExclude'), false);
  assert.equal(fx.io.calls.includes('readLayout'), true);
  assert.equal(lstatSync(leaf).isSymbolicLink(), true);
  assert.equal(readlinkSync(leaf), sentinelPath);
  assert.deepEqual(readFileSync(sentinelPath), sentinelBefore);
  assert.equal(readExclude(fx).bytes.includes('/.pf/'), true);
  assert.equal(readLayoutText(fx), null);
  keepFixture(fx);
});

test('C4: planExcludeEdit accepts only passive lines and adds the root-anchored rule exactly once', () => {
  const appendCases: Array<[string, string, number]> = [
    ['', '/.pf/\n', 1],
    ['*.log\n', '*.log\n/.pf/\n', 2],
    ['*.log', '*.log\n/.pf/\n', 2],
    ['# note\r\n*.log\r\n', '# note\r\n*.log\r\n/.pf/\r\n', 3],
    ['# no newline', '# no newline\n/.pf/\n', 2],
    ['# /.pf/\n', '# /.pf/\n/.pf/\n', 2],
    ['   # hi\n', '   # hi\n/.pf/\n', 2],
    ['\n', '\n/.pf/\n', 2],
    ['   \n\t\n', '   \n\t\n/.pf/\n', 3],
    ['/node_modules/\n', '/node_modules/\n/.pf/\n', 2],
    ['*.log\r\n', '*.log\r\n/.pf/\r\n', 2],
    ['/pf/\n', '/pf/\n/.pf/\n', 2],
    ['/.pf/*.x\n', '/.pf/*.x\n/.pf/\n', 2],
    ['!.pf\n', '!.pf\n/.pf/\n', 2],
    ['* !.pf\n', '* !.pf\n/.pf/\n', 2],
    ['/.pf \n', '/.pf \n/.pf/\n', 2],
    ['/ .pf/\n', '/ .pf/\n/.pf/\n', 2],
  ];
  for (const [text, nextBytes, ruleLine] of appendCases) {
    const plan = planExcludeEdit(text);
    assert.equal(plan.action, 'append', 'expected append for ' + JSON.stringify(text));
    assert.equal(plan.nextBytes, nextBytes);
    assert.equal(plan.ruleLine, ruleLine);
    assert.equal(plan.nextBytes.startsWith(text), true);
  }
  const noneCases: Array<[string, number]> = [
    ['/.pf/\n', 1],
    ['x\n/.pf/\n', 2],
    ['x\n/.pf/', 2],
    ['/node_modules/\n/.pf/\n', 2],
    ['a\r\n/.pf/\r\n', 2],
  ];
  for (const [text, ruleLine] of noneCases) {
    const plan = planExcludeEdit(text);
    assert.equal(plan.action, 'none');
    assert.equal(plan.nextBytes, text);
    assert.equal(plan.ruleLine, ruleLine);
  }
  const refusals = [
    '/.pf/\n/.pf/\n', '*.log\r\n/.pf/\n', 'a\rb\n',
  ];
  for (const text of refusals) {
    const plan = planExcludeEdit(text);
    assert.equal(plan.action, 'refuse', 'expected refusal for ' + JSON.stringify(text));
    assert.equal(typeof plan.reason, 'string');
    assert.ok(plan.reason.length > 0);
  }
  assert.equal(planExcludeEdit(123 as unknown as string).action, 'refuse');
  assert.equal(planExcludeEdit(null as unknown as string).action, 'refuse');
  assert.equal(planExcludeEdit('#' + 'x'.repeat(65536 - 1)).action, 'append');
  assert.equal(planExcludeEdit('#' + 'x'.repeat(65536)).action, 'refuse');

  const parsed = parseCheckIgnoreVerbose('/repo/.git/info/exclude:3:/.pf/\t.pf/probe\n');
  assert.deepEqual(parsed, [{ source: '/repo/.git/info/exclude', line: 3, pattern: '/.pf/', path: '.pf/probe' }]);
  assert.deepEqual(parseCheckIgnoreVerbose(''), []);
  expectFixedError(() => parseCheckIgnoreVerbose('no-separator\n'), 'MALFORMED_GIT_OUTPUT', 'check-ignore');
  expectFixedError(() => parseCheckIgnoreVerbose('justtext\tfile\n'), 'MALFORMED_GIT_OUTPUT', 'check-ignore');
});

test('C4: existing exclude is preserved and one anchored rule makes git agree in both trees', () => {
  const fx = createFixture();
  const excludePath = join(fx.binding.commonDir, 'info', 'exclude');
  writeFileSync(excludePath, '# local rules\n*.log\n');
  chmodSync(excludePath, 0o644);
  const prior = readExclude(fx);
  assert.equal(prior.exists, true);
  assert.equal(prior.mode, 0o644);
  assert.equal(prior.bytes, '# local rules\n*.log\n');
  const before = snapshotTree(fx.ctx.X);
  const statusBeforeMain = gitOk(fx.ctx.W, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env);
  const statusBeforeLinked = gitOk(fx.ctx.L, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env);
  const auth = authorityFor(fx);
  const out = initializeFixedLayout({ binding: fx.binding, authority: auth, now: Date.now(), io: fx.io });
  assert.equal(out.state, 'applied');
  assert.equal(out.code, null);
  assert.equal(out.stage, null);
  assert.equal(out.reason, null);
  assert.equal(out.change?.kind, 'fixed-layout-init-change');
  assert.equal(out.change?.workspaceRoot, fx.ctx.W);
  assert.equal(out.change?.excludeChanged, true);
  assert.equal(out.change?.createdPfDirectory, true);
  assert.equal(out.change?.layoutCreated, true);
  assert.equal(Object.isFrozen(out.change), true);
  assert.deepEqual(out.change?.steps, out.steps);
  const expectedStages = [
    'observe', 'exclude:stage', 'exclude:sync', 'exclude:publish', 'exclude:verify',
    'layout:mkdir', 'layout:stage', 'layout:sync', 'layout:publish', 'layout:readback',
    'layout:verify-exclude', 'layout:final-check',
  ];
  assert.deepEqual(stageNames(out.steps), expectedStages);
  assert.equal(out.steps.every((step) => step.outcome === 'ok'), true);
  const layoutBytes = canonicalMetadataBytes(fx.binding);
  assert.equal(out.metadataSha256, sha256Hex(layoutBytes));
  assert.equal(out.change?.metadataSha256, out.metadataSha256);

  const afterExclude = readExclude(fx);
  assert.equal(afterExclude.bytes, prior.bytes + '/.pf/\n');
  assert.equal(afterExclude.mode, 0o644);
  assert.equal(readLayoutText(fx), layoutBytes);
  const pfStat = lstatSync(join(fx.ctx.W, '.pf'));
  assert.equal(pfStat.isDirectory(), true);
  assert.equal(pfStat.mode & 0o777, 0o700);
  const leafStat = lstatSync(join(fx.ctx.W, '.pf', 'layout.json'));
  assert.equal(leafStat.isFile(), true);
  assert.equal(leafStat.nlink, 1);
  assert.equal(leafStat.mode & 0o777, 0o600);
  assert.equal(existsSync(join(fx.ctx.L, '.pf')), false);

  for (const [root] of [[fx.ctx.W], [fx.ctx.L]]) {
    for (const rel of ['.pf/layout.json', '.pf/probe']) {
      const result = gitProbe(root, ['check-ignore', '-v', '--no-index', '--', rel], fx.ctx.env);
      assert.equal(result.status, 0, 'check-ignore expected a hit for ' + rel + ': ' + result.stderr);
      const hits = parseCheckIgnoreVerbose(result.stdout);
      assert.equal(hits.length, 1, result.stdout);
      assert.equal(hits[0].path, rel);
      assert.equal(hits[0].line, 3);
      assert.equal(hits[0].pattern, '/.pf/');
      const source = hits[0].source.startsWith('/') ? hits[0].source : resolve(root, hits[0].source);
      assert.equal(source, excludePath);
    }
    for (const rel of ['.pf-old/probe', 'sub/.pf/probe']) {
      const result = gitProbe(root, ['check-ignore', '-v', '--no-index', '--', rel], fx.ctx.env);
      assert.equal(result.status, 1, 'check-ignore expected a miss for ' + rel + ' :: ' + result.stdout);
      assert.equal(result.stdout.trim(), '');
    }
  }
  const statusAfterMain = gitOk(fx.ctx.W, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env);
  const statusAfterLinked = gitOk(fx.ctx.L, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env);
  assert.equal(statusAfterMain, statusBeforeMain);
  assert.equal(statusAfterLinked, statusBeforeLinked);
  assert.equal(statusAfterMain.includes('.pf'), false);
  assert.equal(statusAfterLinked.includes('.pf'), false);

  const afterApplied = snapshotTree(fx.ctx.X);
  assert.deepEqual(snapshotDifferences(before, afterApplied), ['主 树/.git/info/exclude', '主 树/.pf', '主 树/.pf/layout.json']);

  const writesAfterApply = fx.io.writeCalls;
  const second = initFixture(fx);
  assert.equal(second.state, 'unchanged');
  assert.equal(second.code, null);
  assert.equal(second.stage, null);
  assert.equal(second.reason, null);
  assert.equal(second.change, null);
  assert.equal(second.metadataSha256, out.metadataSha256);
  assert.deepEqual(stageNames(second.steps), ['observe']);
  assert.equal(fx.io.writeCalls, writesAfterApply);
  assert.deepEqual(snapshotDifferences(afterApplied, snapshotTree(fx.ctx.X)), []);

  const rolled = rollbackFixedLayout({ change: out.change!, authority: auth, now: Date.now(), io: fx.io });
  assert.equal(rolled.state, 'rolled_back');
  assert.equal(rolled.code, null);
  assert.equal(rolled.stage, null);
  assert.equal(rolled.reason, null);
  assert.equal(rolled.change, null);
  assert.equal(rolled.metadataSha256, out.metadataSha256);
  assert.deepEqual(stageNames(rolled.steps), ['rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify']);
  assert.equal(rolled.steps.every((step) => step.outcome === 'ok'), true);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);
  approveCleanup(fx);
});

test('C4: a missing exclude file is created 0600 with exactly the anchored rule and removed on rollback', () => {
  const fx = createFixture();
  const excludePath = join(fx.binding.commonDir, 'info', 'exclude');
  if (existsSync(excludePath)) unlinkSync(excludePath);
  const before = snapshotTree(fx.ctx.X);
  const auth = authorityFor(fx);
  const out = initializeFixedLayout({ binding: fx.binding, authority: auth, now: Date.now(), io: fx.io });
  assert.equal(out.state, 'applied');
  assert.equal(out.change?.excludeChanged, true);
  const created = readExclude(fx);
  assert.equal(created.exists, true);
  assert.equal(created.bytes, '/.pf/\n');
  assert.equal(created.mode, 0o600);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), ['主 树/.git/info/exclude', '主 树/.pf', '主 树/.pf/layout.json']);
  const rolled = rollbackFixedLayout({ change: out.change!, authority: auth, now: Date.now(), io: fx.io });
  assert.equal(rolled.state, 'rolled_back');
  assert.deepEqual(stageNames(rolled.steps), ['rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify']);
  assert.equal(existsSync(excludePath), false);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);
  approveCleanup(fx);
});

test('C4: conflicting or unsupported existing exclude files are refused before any write', () => {
  const created: Fixture[] = [];
  const conflicts = [
    '/.pf/\n/.pf/\n', '*.log\r\n/.pf/\n', 'a\rb\n',
    '.pf/\n', '/.pf\n', '*\n', '**/.pf/\n', '/.pf/**\n', '/.pf/ \n',
  ];
  for (const text of conflicts) {
    const fx = createFixture();
    created.push(fx);
    const excludePath = join(fx.binding.commonDir, 'info', 'exclude');
    writeFileSync(excludePath, text);
    const outcome = expectInitRefusedUnchanged(fx, 'EXCLUDE_CONFLICT', 'exclude-preflight');
    assert.deepEqual(stageNames(outcome.steps), ['observe']);
  }
  for (const fx of created) approveCleanup(fx);
});

test('C4: tracked, staged, linked and inconsistent existing .pf states are refused before any write', () => {
  const created: Fixture[] = [];
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    writeFileSync(join(fx.ctx.W, '.pf', 'committed.txt'), 'tracked\n');
    gitOk(fx.ctx.W, ['add', '-f', '.pf/committed.txt'], fx.ctx.env);
    gitOk(fx.ctx.W, ['-c', 'user.name=PF Layout 02', '-c', 'user.email=layout02@example.invalid', 'commit', '-q', '-m', 'track .pf'], fx.ctx.env);
    const outcome = expectInitRefusedUnchanged(fx, 'PF_IS_TRACKED', 'git-boundary');
    assert.deepEqual(stageNames(outcome.steps), ['observe']);
  }
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    writeFileSync(join(fx.ctx.W, '.pf', 'staged.txt'), 'staged\n');
    gitOk(fx.ctx.W, ['add', '-f', '.pf/staged.txt'], fx.ctx.env);
    const outcome = expectInitRefusedUnchanged(fx, 'PF_IS_TRACKED', 'git-boundary');
    assert.deepEqual(stageNames(outcome.steps), ['observe']);
  }
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.L, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.L, '.pf'), 0o700);
    const outcome = expectInitRefusedUnchanged(fx, 'PF_IN_LINKED_CHECKOUT', 'git-boundary');
    assert.deepEqual(stageNames(outcome.steps), ['observe']);
  }
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    writeNewFile(join(fx.ctx.W, '.pf', 'layout.json'), canonicalMetadataBytes(fx.binding), 0o600);
    const outcome = expectInitRefusedUnchanged(fx, 'EXISTING_LAYOUT_WITHOUT_EXCLUDE', 'exclude-preflight');
    assert.deepEqual(stageNames(outcome.steps), ['observe']);
  }
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    writeNewFile(join(fx.ctx.W, '.pf', 'layout.json'), canonicalMetadataBytes(fx.binding), 0o600);
    writeFileSync(join(fx.ctx.W, '.pf', 'extra.txt'), 'extra\n');
    expectInitRefusedUnchanged(fx, 'UNEXPECTED_PF_CONTENTS', 'preflight');
  }
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    writeNewFile(join(fx.ctx.W, '.pf', 'layout.json'), canonicalMetadataBytes(fx.binding), 0o600);
    chmodSync(join(fx.ctx.W, '.pf', 'layout.json'), 0o644);
    expectInitRefusedUnchanged(fx, 'UNSAFE_PERMISSIONS', 'preflight');
  }
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o755 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o755);
    writeNewFile(join(fx.ctx.W, '.pf', 'layout.json'), canonicalMetadataBytes(fx.binding), 0o600);
    expectInitRefusedUnchanged(fx, 'UNSAFE_PERMISSIONS', 'preflight');
  }
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    writeNewFile(join(fx.ctx.W, '.pf', 'layout.json'), '{}\n', 0o600);
    expectInitRefusedUnchanged(fx, 'EXISTING_METADATA_MISMATCH', 'preflight');
  }
  {
    const fx = createFixture();
    created.push(fx);
    mkdirSync(join(fx.ctx.W, '.pf'), { mode: 0o700 });
    chmodSync(join(fx.ctx.W, '.pf'), 0o700);
    expectInitRefusedUnchanged(fx, 'UNEXPECTED_PF_CONTENTS', 'preflight');
  }
  for (const fx of created) approveCleanup(fx);
});

test('C4: git probe failures during preflight are refused before any write', () => {
  interface ProbeCase {
    readonly name: string;
    readonly install: (fx: Fixture) => void;
    readonly code: string;
    readonly stage: string;
  }
  const cases: ProbeCase[] = [
    {
      name: 'check-ignore timeout',
      install: (fx) => { fx.io.gitOverride = (_tree, kind) => (kind === 'checkIgnore' ? probeResult(null, '', 'timed out', true) : null); },
      code: 'GIT_FAILED', stage: 'exclude-preflight',
    },
    {
      name: 'check-ignore reports a pre-existing ignore',
      install: (fx) => { fx.io.gitOverride = (_tree, kind) => (kind === 'checkIgnore' ? probeResult(0) : null); },
      code: 'EXCLUDE_CONFLICT', stage: 'exclude-preflight',
    },
    {
      name: 'check-ignore exits 2',
      install: (fx) => { fx.io.gitOverride = (_tree, kind) => (kind === 'checkIgnore' ? probeResult(2, '', 'fatal') : null); },
      code: 'GIT_FAILED', stage: 'exclude-preflight',
    },
    {
      name: 'check-ignore non-match writes output',
      install: (fx) => { fx.io.gitOverride = (_tree, kind) => (kind === 'checkIgnore' ? probeResult(1, 'extra output\n') : null); },
      code: 'MALFORMED_GIT_OUTPUT', stage: 'exclude-preflight',
    },
    {
      name: 'status hides the sentinel',
      install: (fx) => { fx.io.gitOverride = (tree, kind) => (kind === 'status' && tree === 'main' ? probeResult(0, '') : null); },
      code: 'STATUS_SENTINEL_MISSING', stage: 'status',
    },
    {
      name: 'status exposes .pf',
      install: (fx) => { fx.io.gitOverride = (tree, kind) => (kind === 'status' && tree === 'main' ? probeResult(0, '?? .pf/probe\n') : null); },
      code: 'STATUS_SHOWS_PF', stage: 'status',
    },
  ];
  for (const tc of cases) {
    const fx = createFixture();
    tc.install(fx);
    const before = snapshotTree(fx.ctx.X);
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'refused', tc.name + ' => ' + JSON.stringify(outcome));
    assert.equal(outcome.code, tc.code, tc.name);
    assert.equal(outcome.stage, tc.stage, tc.name);
    assert.deepEqual(stageNames(outcome.steps), ['observe'], tc.name);
    assert.equal(fx.io.writeCalls, 0, tc.name);
    assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), [], tc.name);
    approveCleanup(fx);
  }
});

test('C4: wrong git evidence after publication fails exclude:verify and restores the original exclude', () => {
  interface OutputCase {
    readonly name: string;
    readonly install: (fx: Fixture, excludePath: string) => void;
    readonly code: string;
  }
  const ruleLineOf = (fx: Fixture): number => readFileSync(join(fx.binding.commonDir, 'info', 'exclude'), 'utf8').split('\n').indexOf('/.pf/') + 1;
  const cases: OutputCase[] = [
    {
      name: 'malformed verbose line',
      install: (fx) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf/layout.json' && readExclude(fx).bytes.includes('/.pf/') ? probeResult(0, 'garbage-no-separator\n') : null);
      },
      code: 'MALFORMED_GIT_OUTPUT',
    },
    {
      name: 'wrong line number',
      install: (fx, excludePath) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf/layout.json' && readExclude(fx).bytes.includes('/.pf/')
          ? probeResult(0, excludePath + ':' + (ruleLineOf(fx) + 100) + ':/.pf/\t.pf/layout.json\n') : null);
      },
      code: 'EXCLUDE_SOURCE_MISMATCH',
    },
    {
      name: 'wrong pattern',
      install: (fx, excludePath) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf/layout.json' && readExclude(fx).bytes.includes('/.pf/')
          ? probeResult(0, excludePath + ':' + ruleLineOf(fx) + ':*\t.pf/layout.json\n') : null);
      },
      code: 'EXCLUDE_SOURCE_MISMATCH',
    },
    {
      name: 'wrong source file',
      install: (fx) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf/layout.json' && readExclude(fx).bytes.includes('/.pf/')
          ? probeResult(0, '/tmp/elsewhere/exclude:' + ruleLineOf(fx) + ':/.pf/\t.pf/layout.json\n') : null);
      },
      code: 'EXCLUDE_SOURCE_MISMATCH',
    },
    {
      name: 'check-ignore names another path',
      install: (fx, excludePath) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf/layout.json' && readExclude(fx).bytes.includes('/.pf/')
          ? probeResult(0, excludePath + ':' + ruleLineOf(fx) + ':/.pf/\t.pf/other\n') : null);
      },
      code: 'MALFORMED_GIT_OUTPUT',
    },
    {
      name: 'check-ignore reports no match after publication',
      install: (fx) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf/layout.json' && readExclude(fx).bytes.includes('/.pf/') ? probeResult(1, '') : null);
      },
      code: 'EXCLUDE_NOT_EFFECTIVE',
    },
    {
      name: 'check-ignore times out after publication',
      install: (fx) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf/layout.json' && readExclude(fx).bytes.includes('/.pf/') ? probeResult(null, '', 'timed out', true) : null);
      },
      code: 'GIT_FAILED',
    },
    {
      name: 'check-ignore overmatches .pf-old',
      install: (fx) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf-old/probe' && readExclude(fx).bytes.includes('/.pf/') ? probeResult(0) : null);
      },
      code: 'EXCLUDE_OVERMATCH',
    },
    {
      name: 'non-matching path returns rule output',
      install: (fx) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf-old/probe' && readExclude(fx).bytes.includes('/.pf/') ? probeResult(1, 'spurious\n') : null);
      },
      code: 'MALFORMED_GIT_OUTPUT',
    },
    {
      name: 'non-matching check-ignore exits 2',
      install: (fx) => {
        fx.io.gitOverride = (_tree, kind, rel) => (kind === 'checkIgnore' && rel === '.pf-old/probe' && readExclude(fx).bytes.includes('/.pf/') ? probeResult(2, '', 'fatal') : null);
      },
      code: 'GIT_FAILED',
    },
  ];
  for (const tc of cases) {
    const fx = createFixture();
    const excludePath = join(fx.binding.commonDir, 'info', 'exclude');
    const before = snapshotTree(fx.ctx.X);
    tc.install(fx, excludePath);
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'rolled_back', tc.name + ' => ' + JSON.stringify(outcome));
    assert.equal(outcome.code, tc.code, tc.name);
    assert.equal(outcome.stage, 'exclude:verify', tc.name);
    assert.equal(outcome.change, null, tc.name);
    assert.equal(outcome.metadataSha256, sha256Hex(canonicalMetadataBytes(fx.binding)), tc.name);
    const names = stageNames(outcome.steps);
    const failed = outcome.steps.find((step) => step.stage === 'exclude:verify');
    assert.equal(failed?.outcome, 'failed', tc.name);
    assert.deepEqual(names.slice(-2), ['rollback:restore-exclude', 'rollback:verify'], tc.name);
    assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), [], tc.name);
    assert.equal(readExclude(fx).bytes.includes('/.pf/'), false, tc.name);
    assert.equal(existsSync(join(fx.ctx.W, '.pf')), false, tc.name);
    approveCleanup(fx);
  }
});

test('C4: an observation whose exclude paths disagree with the binding is refused before any write', () => {
  const fx = createFixture();
  const baseObserve = fx.io.observe.bind(fx.io);
  fx.io.observe = (authority) => {
    const observation = baseObserve(authority);
    return { ...observation, exclude: { ...observation.exclude, mainResolved: observation.exclude.mainResolved + '-other' } };
  };
  const outcome = expectInitRefusedUnchanged(fx, 'EXCLUDE_PATH_MISMATCH', 'identity');
  assert.deepEqual(stageNames(outcome.steps), ['observe']);
  approveCleanup(fx);
});

function rollbackFixture(
  fx: Fixture,
  change: AppliedLayoutChange | null,
  overrides: Partial<Omit<Parameters<typeof rollbackFixedLayout>[0], 'change'>> = {},
): LayoutInitOutcome {
  return rollbackFixedLayout({ change, authority: authorityFor(fx), now: Date.now(), io: fx.io, ...overrides });
}

// ------------------------------------------------------------ C5 apply / readback / rollback

test('C5: preview is write-free; apply verifies exclusion, publishes one layout, reads it back, is idempotent and rolls back only by its issued record', () => {
  const fx = createFixture();
  const before = snapshotTree(fx.ctx.X);
  const prior = readExclude(fx);
  const planned = planExcludeEdit(prior.bytes);
  assert.ok(planned.action === 'append' || planned.action === 'none');
  const metadataBytes = canonicalMetadataBytes(fx.binding);
  const metadataSha256 = sha256Hex(metadataBytes);
  const preview = previewFixedLayoutInit({ binding: fx.binding, authority: authorityFor(fx), now: Date.now(), io: fx.io });
  assert.equal(preview.state, 'planned');
  assert.equal(preview.code, null);
  assert.equal(preview.stage, null);
  assert.equal(preview.change, null);
  assert.equal(preview.metadataSha256, metadataSha256);
  assert.deepEqual(stageNames(preview.steps), ['observe']);
  assert.equal(fx.io.writeCalls, 0);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);

  const outcome = initFixture(fx);
  assert.equal(outcome.state, 'applied');
  assert.equal(outcome.code, null);
  assert.equal(outcome.stage, null);
  assert.equal(outcome.reason, null);
  assert.equal(outcome.metadataSha256, metadataSha256);
  assert.deepEqual(stageNames(outcome.steps), [
    'observe', 'exclude:stage', 'exclude:sync', 'exclude:publish', 'exclude:verify',
    'layout:mkdir', 'layout:stage', 'layout:sync', 'layout:publish', 'layout:readback',
    'layout:verify-exclude', 'layout:final-check',
  ]);
  for (let i = 0; i < outcome.steps.length; i += 1) {
    assert.equal(outcome.steps[i].seq, i + 1);
    assert.equal(outcome.steps[i].outcome, 'ok');
  }
  const change = outcome.change;
  assert.ok(change !== null);
  assert.equal(change.kind, 'fixed-layout-init-change');
  assert.equal(change.workspaceRoot, fx.ctx.W);
  assert.equal(change.metadataSha256, metadataSha256);
  assert.equal(change.excludeChanged, planned.action === 'append');
  assert.equal(change.createdPfDirectory, true);
  assert.equal(change.layoutCreated, true);
  assert.deepEqual(change.steps, outcome.steps);
  assert.equal(Object.isFrozen(change), true);
  assert.equal(Object.isFrozen(change.steps), true);

  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), [
    '主 树/.git/info/exclude', '主 树/.pf', '主 树/.pf/layout.json',
  ]);
  assert.equal(readLayoutText(fx), metadataBytes);
  assert.equal((lstatSync(join(fx.ctx.W, '.pf')).mode & 0o777), 0o700);
  const layoutStat = lstatSync(join(fx.ctx.W, '.pf', 'layout.json'));
  assert.equal(layoutStat.isFile(), true);
  assert.equal(layoutStat.nlink, 1);
  assert.equal(layoutStat.mode & 0o777, 0o600);
  const afterExclude = readExclude(fx);
  assert.equal(afterExclude.exists, true);
  assert.equal(afterExclude.bytes, planned.nextBytes);
  assert.equal(afterExclude.mode, prior.exists ? prior.mode : 0o600);
  const calls = fx.io.calls;
  const at = (name: string): number => {
    const index = calls.indexOf(name);
    assert.ok(index >= 0, 'missing adapter call ' + name);
    return index;
  };
  const excludedAt = at('publishExclude');
  assert.ok(excludedAt < calls.indexOf('checkIgnore:main:.pf/layout.json', excludedAt));
  const linkedExcludedAt = calls.indexOf('checkIgnore:linked:.pf/layout.json', excludedAt);
  assert.ok(linkedExcludedAt > excludedAt && linkedExcludedAt < at('createPfDirectory'));
  assert.ok(at('createPfDirectory') < at('stageLayout'));
  assert.ok(at('stageLayout') < at('publishLayout'));
  assert.ok(at('publishLayout') < at('readLayout'));

  const writesAtApplied = fx.io.writeCalls;
  const afterApplied = snapshotTree(fx.ctx.X);
  const second = initFixture(fx);
  assert.equal(second.state, 'unchanged');
  assert.equal(second.code, null);
  assert.equal(second.stage, null);
  assert.equal(second.reason, null);
  assert.equal(second.change, null);
  assert.equal(second.metadataSha256, metadataSha256);
  assert.deepEqual(stageNames(second.steps), ['observe']);
  assert.equal(fx.io.writeCalls, writesAtApplied);
  assert.deepEqual(snapshotDifferences(afterApplied, snapshotTree(fx.ctx.X)), []);

  const forged = rollbackFixture(fx, { ...change });
  assert.equal(forged.state, 'refused');
  assert.equal(forged.code, 'CHANGE_RECORD_REQUIRED');
  assert.equal(forged.stage, 'rollback');
  assert.deepEqual(forged.steps, []);
  assert.equal(forged.metadataSha256, null);
  assert.deepEqual(snapshotDifferences(afterApplied, snapshotTree(fx.ctx.X)), []);
  const denied = rollbackFixture(fx, change, { authority: authorityFor(fx, { actions: ['inspect', 'init', 'legacy'] }) });
  assert.equal(denied.state, 'refused');
  assert.equal(denied.code, 'CAPABILITY_ACTION_DENIED');
  assert.equal(denied.stage, 'authority');
  assert.deepEqual(stageNames(denied.steps), []);
  assert.deepEqual(snapshotDifferences(afterApplied, snapshotTree(fx.ctx.X)), []);

  const restored = rollbackFixture(fx, change);
  assert.equal(restored.state, 'rolled_back');
  assert.equal(restored.code, null);
  assert.equal(restored.stage, null);
  assert.equal(restored.reason, null);
  assert.equal(restored.change, null);
  assert.equal(restored.metadataSha256, metadataSha256);
  assert.deepEqual(stageNames(restored.steps), [
    'rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify',
  ]);
  assert.equal(restored.steps.every((step) => step.outcome === 'ok'), true);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);
  assert.equal(readExclude(fx).bytes, prior.bytes);
  assert.equal(existsSync(join(fx.ctx.W, '.pf')), false);
  const afterRollback = snapshotTree(fx.ctx.X);
  const callsAfterRollback = fx.io.calls.length;
  const consumed = rollbackFixture(fx, change);
  assert.equal(consumed.state, 'refused');
  assert.equal(consumed.code, 'ROLLBACK_ALREADY_CONSUMED');
  assert.equal(consumed.stage, 'rollback');
  assert.deepEqual(consumed.steps, []);
  assert.equal(fx.io.calls.length, callsAfterRollback);
  assert.deepEqual(snapshotDifferences(afterRollback, snapshotTree(fx.ctx.X)), []);
  approveCleanup(fx);
});

test('C5: a linked-checkout start produces the same main layout and rolls back through the issued record', () => {
  const fx = createFixture();
  const located = locateLayoutWorkspace(fx.ctx.linkedSub, { env: fx.ctx.env });
  assert.equal(located.checkoutRoot, fx.ctx.L);
  assert.equal(located.workspaceRoot, fx.ctx.W);
  assert.equal(located.commonDir, fx.binding.commonDir);
  assert.equal(located.isLinked, true);
  const linkedBinding: LayoutBinding = {
    workspaceRoot: located.workspaceRoot,
    commonDir: located.commonDir,
    linkedCheckoutRoot: located.checkoutRoot,
    workspaceId: fx.ctx.workspaceId,
    project: PROJECT_NAME,
    cloneKey: basename(runnerLedgerPaths(located.checkoutRoot, { env: fx.ctx.env }).root),
    projectKey: deriveProjectKey({ commonDirToplevel: located.workspaceRoot, project: PROJECT_NAME }),
  };
  assert.deepEqual(linkedBinding, fx.binding);
  const before = snapshotTree(fx.ctx.X);
  const outcome = initFixture(fx, { binding: linkedBinding });
  assert.equal(outcome.state, 'applied');
  assert.ok(outcome.change !== null);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), [
    '主 树/.git/info/exclude', '主 树/.pf', '主 树/.pf/layout.json',
  ]);
  assert.equal(existsSync(join(fx.ctx.L, '.pf')), false);
  const restored = rollbackFixture(fx, outcome.change);
  assert.equal(restored.state, 'rolled_back');
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);
  approveCleanup(fx);
});

test('C5: an injected failure at each apply stage compensates in reverse order and restores the baseline', () => {
  const stages = [
    'exclude:stage', 'exclude:sync', 'exclude:publish', 'exclude:verify',
    'layout:mkdir', 'layout:stage', 'layout:sync', 'layout:publish',
    'layout:readback', 'layout:verify-exclude', 'layout:final-check',
  ];
  const suffixes: Record<string, string[]> = {
    'exclude:stage': ['rollback:verify'],
    'exclude:sync': ['rollback:discard-exclude', 'rollback:verify'],
    'exclude:publish': ['rollback:discard-exclude', 'rollback:verify'],
    'exclude:verify': ['rollback:restore-exclude', 'rollback:verify'],
    'layout:mkdir': ['rollback:restore-exclude', 'rollback:verify'],
    'layout:stage': ['rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify'],
    'layout:sync': ['rollback:discard-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify'],
    'layout:publish': ['rollback:discard-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify'],
    'layout:readback': ['rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify'],
    'layout:verify-exclude': ['rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify'],
    'layout:final-check': ['rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify'],
  };
  for (let i = 0; i < stages.length; i += 1) {
    const stage = stages[i];
    const fx = createFixture();
    const before = snapshotTree(fx.ctx.X);
    const metadataSha256 = sha256Hex(canonicalMetadataBytes(fx.binding));
    fx.io.failures.add(stage);
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'rolled_back', stage + ' => ' + JSON.stringify(outcome));
    assert.equal(outcome.code, 'EFFECT_FAILED', stage);
    assert.equal(outcome.stage, stage, stage);
    assert.equal(outcome.reason, 'effect failed: injected failure at ' + stage, stage);
    assert.equal(outcome.change, null, stage);
    assert.equal(outcome.metadataSha256, metadataSha256, stage);
    assert.deepEqual(stageNames(outcome.steps), ['observe', ...stages.slice(0, i + 1), ...suffixes[stage]], stage);
    const failed = outcome.steps.find((step) => step.stage === stage);
    assert.equal(failed?.outcome, 'failed', stage);
    assert.equal(failed?.detail, 'injected failure at ' + stage, stage);
    for (const step of outcome.steps) {
      if (step.stage !== stage) assert.equal(step.outcome, 'ok', stage + ' unexpected step outcome ' + JSON.stringify(step));
    }
    assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), [], stage);
    assert.equal(readExclude(fx).bytes.includes('/.pf/'), false, stage);
    assert.equal(existsSync(join(fx.ctx.W, '.pf')), false, stage);
    approveCleanup(fx);
  }
});

test('C5: failed compensation is reported as recovery_required and never hides foreign files or unowned staging entries', () => {
  {
    const fx = createFixture();
    const before = snapshotTree(fx.ctx.X);
    const original = fx.io.stageLayout.bind(fx.io);
    fx.io.failures.add('layout:stage');
    fx.io.stageLayout = (bytes: string): StagedHandle => {
      try {
        return original(bytes);
      } catch (error) {
        writeFileSync(join(fx.ctx.W, '.pf', 'foreign.txt'), 'foreign\n');
        throw error;
      }
    };
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'recovery_required');
    assert.equal(outcome.code, 'EFFECT_FAILED');
    assert.equal(outcome.stage, 'layout:stage');
    assert.equal(outcome.change, null);
    assert.deepEqual(outcome.differences, ['the created .pf directory contains unexpected content']);
    assert.deepEqual(stageNames(outcome.steps), [
      'observe', 'exclude:stage', 'exclude:sync', 'exclude:publish', 'exclude:verify', 'layout:mkdir', 'layout:stage',
    ]);
    assert.equal(outcome.steps.at(-1)?.outcome, 'failed');
    const after = snapshotTree(fx.ctx.X);
    assert.notDeepEqual(snapshotDifferences(before, after), []);
    assert.equal(existsSync(join(fx.ctx.W, '.pf', 'foreign.txt')), true);
    assert.equal(readLayoutText(fx), null);
    keepFixture(fx);
  }
  {
    const fx = createFixture();
    const original = fx.io.stageLayout.bind(fx.io);
    fx.io.stageLayout = (bytes: string): StagedHandle => {
      original(bytes);
      writeFileSync(join(fx.ctx.W, '.pf', FIXED_LAYOUT_LAYOUT_TEMP_PREFIX + 'unowned'), 'not owned\n');
      throw new Error('injected after stage layout');
    };
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'recovery_required');
    assert.equal(outcome.code, 'EFFECT_FAILED');
    assert.equal(outcome.stage, 'layout:stage');
    assert.equal(outcome.reason, 'effect failed: injected after stage layout');
    assert.equal(outcome.change, null);
    assert.deepEqual(outcome.differences, [
      'the created .pf directory contains unexpected content',
      'a layout staging file exists without an owned handle',
    ]);
    assert.deepEqual(stageNames(outcome.steps), [
      'observe', 'exclude:stage', 'exclude:sync', 'exclude:publish', 'exclude:verify', 'layout:mkdir', 'layout:stage',
    ]);
    assert.equal(readdirSync(join(fx.ctx.W, '.pf')).filter((name) => name.startsWith(FIXED_LAYOUT_LAYOUT_TEMP_PREFIX)).length, 2);
    assert.equal(existsSync(join(fx.ctx.W, '.pf', 'layout.json')), false);
    keepFixture(fx);
  }
  {
    const fx = createFixture();
    fx.io.failures.add('layout:sync');
    fx.io.failures.add('rollback:discard-layout');
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'recovery_required');
    assert.equal(outcome.code, 'EFFECT_FAILED');
    assert.equal(outcome.stage, 'rollback');
    assert.equal(outcome.change, null);
    assert.deepEqual(outcome.differences, ['compensation did not complete; manual recovery is required']);
    assert.deepEqual(stageNames(outcome.steps), [
      'observe', 'exclude:stage', 'exclude:sync', 'exclude:publish', 'exclude:verify',
      'layout:mkdir', 'layout:stage', 'layout:sync', 'rollback:discard-layout',
    ]);
    assert.equal(outcome.steps.at(-2)?.outcome, 'failed');
    assert.equal(outcome.steps.at(-1)?.outcome, 'failed');
    assert.equal(readdirSync(join(fx.ctx.W, '.pf')).filter((name) => name.startsWith(FIXED_LAYOUT_LAYOUT_TEMP_PREFIX)).length, 1);
    assert.equal(readLayoutText(fx), null);
    assert.equal(readExclude(fx).bytes.includes('/.pf/'), true);
    keepFixture(fx);
  }
  {
    const fx = createFixture();
    fx.io.failures.add('exclude:sync');
    fx.io.failures.add('rollback:discard-exclude');
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'recovery_required');
    assert.equal(outcome.code, 'EFFECT_FAILED');
    assert.equal(outcome.stage, 'rollback');
    assert.deepEqual(outcome.differences, ['compensation did not complete; manual recovery is required']);
    assert.deepEqual(stageNames(outcome.steps), [
      'observe', 'exclude:stage', 'exclude:sync', 'rollback:discard-exclude',
    ]);
    assert.equal(outcome.steps.at(-2)?.outcome, 'failed');
    assert.equal(outcome.steps.at(-1)?.outcome, 'failed');
    assert.equal(readExclude(fx).bytes.includes('/.pf/'), false);
    assert.equal(readdirSync(join(fx.ctx.W, '.git', 'info')).some((name) => name.startsWith('.exclude.tmp-')), true);
    assert.equal(existsSync(join(fx.ctx.W, '.pf')), false);
    keepFixture(fx);
  }
  {
    const fx = createFixture();
    fx.io.failures.add('layout:mkdir');
    fx.io.failures.add('rollback:restore-exclude');
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'recovery_required');
    assert.equal(outcome.code, 'EFFECT_FAILED');
    assert.equal(outcome.stage, 'rollback');
    assert.deepEqual(outcome.differences, ['compensation did not complete; manual recovery is required']);
    assert.deepEqual(stageNames(outcome.steps), [
      'observe', 'exclude:stage', 'exclude:sync', 'exclude:publish', 'exclude:verify', 'layout:mkdir', 'rollback:restore-exclude',
    ]);
    assert.equal(outcome.steps.at(-2)?.outcome, 'failed');
    assert.equal(outcome.steps.at(-1)?.outcome, 'failed');
    assert.equal(readExclude(fx).bytes.includes('/.pf/'), true);
    assert.equal(existsSync(join(fx.ctx.W, '.pf')), false);
    keepFixture(fx);
  }
  {
    const fx = createFixture();
    const original = fx.io.observe.bind(fx.io);
    let count = 0;
    fx.io.observe = (authority: FixtureAuthority): LayoutInitObservation => {
      count += 1;
      if (count === 2) throw new Error('injected observation failure after failure');
      return original(authority);
    };
    fx.io.failures.add('layout:stage');
    const outcome = initFixture(fx);
    assert.equal(outcome.state, 'recovery_required');
    assert.equal(outcome.code, 'EFFECT_FAILED');
    assert.equal(outcome.stage, 'rollback:observe');
    assert.equal(outcome.reason, 'effect failed: injected observation failure after failure');
    assert.deepEqual(outcome.differences, ['post-failure observation failed']);
    assert.deepEqual(stageNames(outcome.steps), [
      'observe', 'exclude:stage', 'exclude:sync', 'exclude:publish', 'exclude:verify', 'layout:mkdir', 'layout:stage', 'rollback:observe',
    ]);
    assert.equal(outcome.steps.at(-1)?.outcome, 'compensation_failed');
    assert.equal(outcome.steps.at(-1)?.detail, 'injected observation failure after failure');
    assert.equal(existsSync(join(fx.ctx.W, '.pf')), true);
    keepFixture(fx);
  }
});

test('C5: a failed explicit rollback is non-retryable by the consumed record and keeps its partial state for recovery', () => {
  const cases: Array<{ stage: string; steps: string[]; remainingLayout: boolean; remainingExclude: boolean }> = [
    { stage: 'rollback:remove-layout', steps: ['rollback:remove-layout'], remainingLayout: true, remainingExclude: true },
    { stage: 'rollback:remove-pf-dir', steps: ['rollback:remove-layout', 'rollback:remove-pf-dir'], remainingLayout: false, remainingExclude: true },
    { stage: 'rollback:restore-exclude', steps: ['rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude'], remainingLayout: false, remainingExclude: true },
  ];
  for (const tc of cases) {
    const fx = createFixture();
    const applied = initFixture(fx);
    assert.equal(applied.state, 'applied');
    assert.ok(applied.change !== null);
    const change = applied.change;
    const metadataSha256 = sha256Hex(canonicalMetadataBytes(fx.binding));
    const afterApply = snapshotTree(fx.ctx.X);
    fx.io.failures.add(tc.stage);
    const failed = rollbackFixture(fx, change);
    assert.equal(failed.state, 'recovery_required', tc.stage + ' => ' + JSON.stringify(failed));
    assert.equal(failed.code, 'EFFECT_FAILED', tc.stage);
    assert.equal(failed.stage, 'rollback', tc.stage);
    assert.equal(failed.reason, 'effect failed: injected failure at ' + tc.stage, tc.stage);
    assert.equal(failed.change, null, tc.stage);
    assert.equal(failed.metadataSha256, metadataSha256, tc.stage);
    assert.deepEqual(failed.differences, ['rollback did not complete; manual recovery is required'], tc.stage);
    assert.deepEqual(stageNames(failed.steps), tc.steps, tc.stage);
    assert.equal(failed.steps.at(-1)?.outcome, 'failed', tc.stage);
    assert.equal(failed.steps.at(-1)?.detail, 'injected failure at ' + tc.stage, tc.stage);
    for (const step of failed.steps.slice(0, -1)) assert.equal(step.outcome, 'ok', tc.stage);
    assert.equal(existsSync(join(fx.ctx.W, '.pf', 'layout.json')), tc.remainingLayout, tc.stage);
    assert.equal(readExclude(fx).bytes.includes('/.pf/'), tc.remainingExclude, tc.stage);
    const partial = snapshotDifferences(afterApply, snapshotTree(fx.ctx.X));
    if (tc.stage === 'rollback:remove-layout') assert.deepEqual(partial, [], tc.stage);
    else assert.notDeepEqual(partial, [], tc.stage);
    const callsAtRecovery = fx.io.calls.length;
    const retried = rollbackFixture(fx, change);
    assert.equal(retried.state, 'refused', tc.stage);
    assert.equal(retried.code, 'ROLLBACK_NOT_AVAILABLE', tc.stage);
    assert.equal(retried.stage, 'rollback', tc.stage);
    assert.deepEqual(retried.steps, [], tc.stage);
    assert.equal(retried.metadataSha256, null, tc.stage);
    assert.equal(fx.io.calls.length, callsAtRecovery, tc.stage);
    keepFixture(fx);
  }
});

test('C5: rollback verification mismatch and post-image observation failure are recovery_required without a second attempt', () => {
  {
    const fx = createFixture();
    const applied = initFixture(fx);
    assert.ok(applied.change !== null);
    const original = fx.io.observe.bind(fx.io);
    let count = 0;
    fx.io.observe = (authority: FixtureAuthority): LayoutInitObservation => {
      count += 1;
      const observed = original(authority);
      if (count === 2) return { ...observed, exclude: { ...observed.exclude, bytes: observed.exclude.bytes + '# drift\n' } };
      return observed;
    };
    const outcome = rollbackFixture(fx, applied.change);
    assert.equal(outcome.state, 'recovery_required');
    assert.equal(outcome.code, 'RESTORE_MISMATCH');
    assert.equal(outcome.stage, 'rollback:verify');
    assert.equal(outcome.change, null);
    assert.deepEqual(outcome.differences, ['rollback did not complete; manual recovery is required']);
    assert.deepEqual(stageNames(outcome.steps), [
      'rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify',
    ]);
    assert.equal(outcome.steps.at(-1)?.outcome, 'failed');
    assert.equal(outcome.steps.slice(0, -1).every((step) => step.outcome === 'ok'), true);
    assert.equal(existsSync(join(fx.ctx.W, '.pf')), false);
    const callsAtRecovery = fx.io.calls.length;
    const retried = rollbackFixture(fx, applied.change);
    assert.equal(retried.state, 'refused');
    assert.equal(retried.code, 'ROLLBACK_NOT_AVAILABLE');
    assert.equal(fx.io.calls.length, callsAtRecovery);
    keepFixture(fx);
  }
  {
    const fx = createFixture();
    const applied = initFixture(fx);
    assert.ok(applied.change !== null);
    fx.io.observe = (_authority: FixtureAuthority): LayoutInitObservation => {
      throw new Error('injected post-image observation failure');
    };
    const afterApply = snapshotTree(fx.ctx.X);
    const callsBefore = fx.io.calls.length;
    const outcome = rollbackFixture(fx, applied.change);
    assert.equal(outcome.state, 'recovery_required');
    assert.equal(outcome.code, 'EFFECT_FAILED');
    assert.equal(outcome.stage, 'rollback:observe');
    assert.equal(outcome.reason, 'effect failed: injected post-image observation failure');
    assert.equal(outcome.change, null);
    assert.equal(outcome.metadataSha256, sha256Hex(canonicalMetadataBytes(fx.binding)));
    assert.deepEqual(outcome.steps, []);
    assert.deepEqual(outcome.differences, ['post-image observation failed']);
    assert.deepEqual(snapshotDifferences(afterApply, snapshotTree(fx.ctx.X)), []);
    assert.equal(fx.io.calls.length, callsBefore);
    const callsAtRecovery = fx.io.calls.length;
    const retried = rollbackFixture(fx, applied.change);
    assert.equal(retried.state, 'refused');
    assert.equal(retried.code, 'ROLLBACK_NOT_AVAILABLE');
    assert.equal(fx.io.calls.length, callsAtRecovery);
    keepFixture(fx);
  }
});

test('C5: layout, exclude or linked-tree drift blocks rollback before removal and preserves the drifted files', () => {
  const driftCases: Array<{ name: string; mutate: (fx: Fixture) => void; difference: string }> = [
    {
      name: 'layout bytes changed',
      mutate: (fx) => writeFileSync(join(fx.ctx.W, '.pf', 'layout.json'), '{"drifted":true}\n'),
      difference: 'the layout target is not the post-image recorded by this change record',
    },
    {
      name: 'exclude bytes changed',
      mutate: (fx) => writeFileSync(join(fx.binding.commonDir, 'info', 'exclude'), readExclude(fx).bytes + '# drift\n'),
      difference: 'exclude is not the post-image recorded by this change record',
    },
    {
      name: 'linked tree gained a .pf directory',
      mutate: (fx) => mkdirSync(join(fx.ctx.L, '.pf'), { mode: 0o700 }),
      difference: 'linked tree changed since the change was issued',
    },
  ];
  for (const tc of driftCases) {
    const fx = createFixture();
    const applied = initFixture(fx);
    assert.equal(applied.state, 'applied', tc.name);
    assert.ok(applied.change !== null, tc.name);
    const change = applied.change;
    tc.mutate(fx);
    const driftSnapshot = snapshotTree(fx.ctx.X);
    const outcome = rollbackFixture(fx, change);
    assert.equal(outcome.state, 'recovery_required', tc.name + ' => ' + JSON.stringify(outcome));
    assert.equal(outcome.code, 'STATE_DRIFT', tc.name);
    assert.equal(outcome.stage, 'rollback:precheck', tc.name);
    assert.equal(outcome.reason, 'the observed state differs from the issued change record', tc.name);
    assert.equal(outcome.change, null, tc.name);
    assert.equal(outcome.metadataSha256, sha256Hex(canonicalMetadataBytes(fx.binding)), tc.name);
    assert.deepEqual(outcome.steps, [], tc.name);
    assert.deepEqual(outcome.differences, [tc.difference], tc.name);
    assert.deepEqual(snapshotDifferences(driftSnapshot, snapshotTree(fx.ctx.X)), [], tc.name);
    const callsAtDrift = fx.io.calls.length;
    const retried = rollbackFixture(fx, change);
    assert.equal(retried.state, 'refused', tc.name);
    assert.equal(retried.code, 'ROLLBACK_NOT_AVAILABLE', tc.name);
    assert.deepEqual(retried.steps, [], tc.name);
    assert.equal(fx.io.calls.length, callsAtDrift, tc.name);
    keepFixture(fx);
  }
});

// ------------------------------------------------------- C6 legacy references (read-only)

// A private test adapter. It is intentionally not exported from the core module: the
// production slice exposes only the read-only port and accepts no write or approval handle.
class DiskLegacyIo implements LegacyReadIo {
  readonly calls: Array<{ readonly rootPath: string; readonly relativeFile: string; readonly maxBytes: number }> = [];
  private readonly roots: readonly string[];

  constructor(roots: readonly string[]) {
    this.roots = [...roots];
  }

  readBoundFile(input: { readonly rootPath: string; readonly relativeFile: string; readonly maxBytes: number }): { readonly bytes: Uint8Array } {
    this.calls.push({ rootPath: input.rootPath, relativeFile: input.relativeFile, maxBytes: input.maxBytes });
    if (input.maxBytes !== FIXED_LAYOUT_LEGACY_MAX_BYTES) throw new Error('unexpected legacy read bound');
    if (!this.roots.includes(input.rootPath)) throw new Error('legacy root is outside the test allowlist');
    const relative = input.relativeFile;
    if (relative.length === 0 || relative.startsWith('/') || relative.endsWith('/')) throw new Error('not a safe relative path');
    const segments = relative.split('/');
    for (const segment of segments) {
      if (segment === '' || segment === '.' || segment === '..') throw new Error('not a safe relative path');
    }
    const rootStat = lstatSync(input.rootPath);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) throw new Error('root is not a real directory');
    let current = input.rootPath;
    let leaf: Stats | null = null;
    for (let i = 0; i < segments.length; i += 1) {
      current = join(current, segments[i]);
      const st = lstatSync(current);
      if (st.isSymbolicLink()) throw new Error('symbolic link encountered');
      if (st.dev !== rootStat.dev) throw new Error('device changed while walking');
      if (i < segments.length - 1) {
        if (!st.isDirectory()) throw new Error('legacy path component is not a directory');
      } else {
        if (!st.isFile()) throw new Error('legacy leaf is not a regular file');
        if (st.nlink !== 1) throw new Error('legacy leaf is not singly linked');
        if (st.size > input.maxBytes) throw new Error('legacy leaf exceeds the declared bound');
        leaf = st;
      }
    }
    if (leaf === null) throw new Error('no legacy leaf');
    const fd = openSync(current, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    try {
      const before = fstatSync(fd);
      if (before.dev !== leaf.dev || before.ino !== leaf.ino || before.size !== leaf.size
        || before.nlink !== leaf.nlink || !before.isFile()) throw new Error('legacy leaf changed before the read');
      const buffer = Buffer.alloc(Math.min(4096, input.maxBytes + 1));
      const chunks: Buffer[] = [];
      let total = 0;
      for (;;) {
        const n = readSync(fd, buffer, 0, buffer.length, null);
        if (n === 0) break;
        total += n;
        if (total > input.maxBytes) throw new Error('legacy leaf grew beyond the declared bound');
        chunks.push(Buffer.from(buffer.subarray(0, n)));
      }
      const afterward = fstatSync(fd);
      if (afterward.dev !== before.dev || afterward.ino !== before.ino || afterward.size !== before.size
        || afterward.size !== total || afterward.nlink !== before.nlink || afterward.mtimeMs !== before.mtimeMs) {
        throw new Error('legacy leaf changed while it was being read');
      }
      return { bytes: Uint8Array.from(Buffer.concat(chunks, total)) };
    } finally {
      closeSync(fd);
    }
  }
}

function legacyRootIdentity(rootPath: string): string {
  const st = statSync(rootPath);
  return String(st.dev) + ':' + String(st.ino);
}

function makeLegacyBinding(
  fx: Fixture,
  kind: LegacyKind,
  rootKind: LegacyRootKind,
  rootPath: string,
  relativeFile: string,
  content: string | Uint8Array,
): LegacyReferenceBinding {
  return {
    kind, rootKind, rootIdentity: legacyRootIdentity(rootPath),
    projectKey: fx.binding.projectKey, workspaceId: fx.ctx.workspaceId,
    relativeFile, bytes: Buffer.byteLength(content), sha256: sha256Hex(content),
  };
}

test('C6: six legacy reference kinds read named ordinary files without .pf and expose only a frozen four-field result', () => {
  const fx = createFixture();
  const rows: Array<{ kind: LegacyKind; rootKind: LegacyRootKind; rootKey: 'W' | 'L' | 'external'; relativeFile: string; content: string }> = [
    { kind: 'old-runs', rootKind: 'C', rootKey: 'W', relativeFile: 'docs/engineering/evidence/agent-runs.jsonl', content: '{"task":"old-legacy","approved":true}\n' },
    { kind: 'old-quota', rootKind: 'C', rootKey: 'L', relativeFile: 'docs/engineering/evidence/quota.jsonl', content: '{"limit":7,"used":1}\n' },
    { kind: 'old-worktrees', rootKind: 'W', rootKey: 'W', relativeFile: '.worktrees/old-run/file.txt', content: 'old worktree log\n' },
    { kind: 'old-scratch', rootKind: 'W', rootKey: 'W', relativeFile: '.scratch/old-note.txt', content: 'old scratch note\n' },
    { kind: 'old-backups', rootKind: 'W', rootKey: 'W', relativeFile: '.backups/old-state.json', content: '{"backup":1}\n' },
    { kind: 'old-external', rootKind: 'O', rootKey: 'external', relativeFile: 'legacy/old-receipt.json', content: 'external receipt bytes\n' },
  ];
  const rootFor = (key: 'W' | 'L' | 'external'): string => key === 'W' ? fx.ctx.W : key === 'L' ? fx.ctx.L : fx.ctx.externalRoot;
  const expectedMtimes = new Map<string, number>();
  for (const row of rows) {
    const target = join(rootFor(row.rootKey), row.relativeFile);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, row.content);
    expectedMtimes.set(target, statSync(target).mtimeMs);
  }
  assert.equal(existsSync(join(fx.ctx.W, '.pf')), false);
  assert.equal(existsSync(join(fx.ctx.L, '.pf')), false);
  const before = snapshotTree(fx.ctx.X);
  const io = new DiskLegacyIo([fx.ctx.W, fx.ctx.L, fx.ctx.externalRoot]);
  for (const row of rows) {
    const rootPath = rootFor(row.rootKey);
    const rootIdentity = legacyRootIdentity(rootPath);
    const binding = makeLegacyBinding(fx, row.kind, row.rootKind, rootPath, row.relativeFile, row.content);
    const callsBefore = io.calls.length;
    const result = readLegacyReference({ binding, identity: fx.binding, rootKind: row.rootKind, rootPath, rootIdentity, io });
    assert.deepEqual(result, {
      kind: row.kind, matched: true,
      bytes: Buffer.byteLength(row.content), sha256: sha256Hex(row.content),
    }, row.kind);
    assert.deepEqual(Object.keys(result).sort(), ['bytes', 'kind', 'matched', 'sha256'], row.kind);
    assert.equal(Object.isFrozen(result), true, row.kind);
    assert.equal(io.calls.length, callsBefore + 1, row.kind);
    assert.deepEqual(io.calls.at(-1), { rootPath, relativeFile: row.relativeFile, maxBytes: FIXED_LAYOUT_LEGACY_MAX_BYTES }, row.kind);
  }
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);
  for (const [target, mtimeMs] of expectedMtimes) assert.equal(statSync(target).mtimeMs, mtimeMs);
  assert.equal(existsSync(join(fx.ctx.W, '.pf')), false);
  assert.equal(existsSync(join(fx.ctx.L, '.pf')), false);
  const suspiciousExports = Object.keys(fixedLayoutInitModule).filter((name) => /(approve|migrate|restore|write|delete|execute)/i.test(name));
  assert.deepEqual(suspiciousExports, []);
  approveCleanup(fx);
});

test('C6: unbound, mismatched, cross-domain, over-limit and unsafe legacy references are refused before any I/O', () => {
  const fx = createFixture();
  mkdirSync(join(fx.ctx.W, '.scratch'), { mode: 0o700 });
  const relative = '.scratch/note.txt';
  const content = 'bound legacy note\n';
  writeFileSync(join(fx.ctx.W, relative), content);
  const rootPath = fx.ctx.W;
  const rootIdentity = legacyRootIdentity(rootPath);
  const io = new DiskLegacyIo([fx.ctx.W, fx.ctx.L, fx.ctx.externalRoot]);
  const validBinding: LegacyReferenceBinding = {
    kind: 'old-scratch', rootKind: 'W', rootIdentity,
    projectKey: fx.binding.projectKey, workspaceId: fx.ctx.workspaceId,
    relativeFile: relative, bytes: Buffer.byteLength(content), sha256: sha256Hex(content),
  };
  const readWith = (overrides: Record<string, unknown> = {}): unknown => readLegacyReference({
    binding: validBinding, identity: fx.binding, rootKind: 'W', rootPath, rootIdentity, io, ...overrides,
  } as unknown as Parameters<typeof readLegacyReference>[0]);
  const before = snapshotTree(fx.ctx.X);
  assert.equal((readWith() as { readonly kind: string }).kind, 'old-scratch');
  io.calls.length = 0;
  const cases: Array<{ name: string; code: string; stage: string; run: () => unknown }> = [
    { name: 'null input', code: 'LEGACY_REFUSED', stage: 'legacy', run: () => readLegacyReference(null as unknown as Parameters<typeof readLegacyReference>[0]) },
    { name: 'null binding', code: 'LEGACY_UNBOUND', stage: 'legacy', run: () => readWith({ binding: null }) },
    { name: 'unknown kind', code: 'LEGACY_UNBOUND', stage: 'legacy', run: () => readWith({ binding: { ...validBinding, kind: 'made-up' } }) },
    { name: 'binding root kind mismatch', code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => readWith({ binding: { ...validBinding, rootKind: 'C' } }) },
    { name: 'observed root kind mismatch', code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => readWith({ rootKind: 'C' }) },
    { name: 'workspaceId mismatch', code: 'LEGACY_IDENTITY_MISMATCH', stage: 'legacy', run: () => readWith({ binding: { ...validBinding, workspaceId: '0'.repeat(32) } }) },
    { name: 'projectKey mismatch', code: 'LEGACY_IDENTITY_MISMATCH', stage: 'legacy', run: () => readWith({ binding: { ...validBinding, projectKey: '0'.repeat(64) } }) },
    { name: 'root identity mismatch', code: 'LEGACY_IDENTITY_MISMATCH', stage: 'legacy', run: () => readWith({ rootIdentity: legacyRootIdentity(fx.ctx.L) }) },
    { name: 'malformed root identity', code: 'LEGACY_IDENTITY_MISMATCH', stage: 'legacy', run: () => readWith({ rootIdentity: 'bad-identity' }) },
  ];
  for (const badBytes of [0, 65537, -1, 1.5, '1']) {
    cases.push({ name: 'bytes ' + String(badBytes), code: 'LEGACY_SIZE_UNBOUND', stage: 'legacy', run: () => readWith({ binding: { ...validBinding, bytes: badBytes } }) });
  }
  for (const badDigest of [sha256Hex(content).toUpperCase(), sha256Hex(content).slice(1), 'g'.repeat(64)]) {
    cases.push({ name: 'sha256 ' + badDigest.slice(0, 8), code: 'LEGACY_DIGEST_UNBOUND', stage: 'legacy', run: () => readWith({ binding: { ...validBinding, sha256: badDigest } }) });
  }
  cases.push({ name: 'non-string relativeFile', code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => readWith({ binding: { ...validBinding, relativeFile: 17 } }) });
  const badRelative = [
    '../escape', '.scratch/../x', '.scratch//x', '.scratch/.', '.scratch/a\\b', '.scratch/a:b',
    '.scratch/a\u0000b', '.scratch/a\u007fb', '.scratch/a b', '.scratch/e\u0301.txt', '/etc/passwd', '',
  ];
  for (const bad of badRelative) {
    cases.push({ name: 'unsafe relative ' + JSON.stringify(bad), code: 'BOUNDARY_REFUSED', stage: 'legacy:boundary', run: () => readWith({ binding: { ...validBinding, relativeFile: bad } }) });
  }
  for (let cp = 0x80; cp <= 0x9f; cp += 1) {
    const bad = '.scratch/a' + String.fromCodePoint(cp) + 'b';
    cases.push({ name: 'C1 relative U+' + cp.toString(16).padStart(4, '0'), code: 'BOUNDARY_REFUSED', stage: 'legacy:boundary', run: () => readWith({ binding: { ...validBinding, relativeFile: bad } }) });
  }
  for (const bad of ['other.txt', '.scratch']) {
    cases.push({ name: 'relative outside its kind domain ' + bad, code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => readWith({ binding: { ...validBinding, relativeFile: bad } }) });
  }
  const atRoot = (target: string, kind: LegacyRootKind, binding: LegacyReferenceBinding): unknown => {
    const identityAtTarget = legacyRootIdentity(target);
    return readWith({ binding: { ...binding, rootKind: kind, rootIdentity: identityAtTarget }, rootKind: kind, rootPath: target, rootIdentity: identityAtTarget });
  };
  cases.push({ name: 'W-domain rooted at linked checkout', code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => atRoot(fx.ctx.L, 'W', validBinding) });
  cases.push({ name: 'W-domain rooted at fixture root', code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => atRoot(fx.ctx.X, 'W', validBinding) });
  const externalBinding: LegacyReferenceBinding = { ...validBinding, kind: 'old-external', rootKind: 'O', relativeFile: 'legacy/old-receipt.json' };
  for (const target of [fx.ctx.W, fx.ctx.L, fx.binding.commonDir, fx.ctx.mainSub, fx.ctx.linkedSub, fx.ctx.X]) {
    cases.push({ name: 'O-domain rooted within or above the workspace: ' + target, code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => atRoot(target, 'O', externalBinding) });
  }
  const oldRunsBinding: LegacyReferenceBinding = { ...validBinding, kind: 'old-runs', rootKind: 'C', relativeFile: 'docs/engineering/evidence/agent-runs.jsonl' };
  cases.push({ name: 'C-domain rooted outside both checkouts', code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => atRoot(fx.ctx.externalRoot, 'C', oldRunsBinding) });
  cases.push({ name: 'C-domain runner file with the wrong name', code: 'LEGACY_DOMAIN_MISMATCH', stage: 'legacy', run: () => readWith({ binding: { ...oldRunsBinding, relativeFile: 'docs/engineering/evidence/other.jsonl' } }) });
  for (const badRoot of ['relative/path', '', rootPath + '/', rootPath + '//x', rootPath + '/x\u007f', rootPath + '/x\u0000']) {
    cases.push({ name: 'non-canonical root ' + JSON.stringify(badRoot), code: 'INVALID_BINDING', stage: 'legacy:boundary', run: () => readWith({ rootPath: badRoot }) });
  }
  for (let cp = 0x80; cp <= 0x9f; cp += 1) {
    const badRoot = rootPath + '/x' + String.fromCodePoint(cp);
    cases.push({ name: 'C1 root U+' + cp.toString(16).padStart(4, '0'), code: 'INVALID_BINDING', stage: 'legacy:boundary', run: () => readWith({ rootPath: badRoot }) });
  }
  cases.push({ name: 'malformed binding identity', code: 'INVALID_BINDING', stage: 'binding', run: () => readWith({ identity: { ...fx.binding, workspaceId: 'bad' } }) });
  cases.push({ name: 'missing binding identity', code: 'INVALID_BINDING', stage: 'binding', run: () => readWith({ identity: null }) });

  for (const tc of cases) {
    expectFixedError(tc.run, tc.code, tc.stage);
    assert.equal(io.calls.length, 0, tc.name + ' must be refused before adapter I/O');
    assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), [], tc.name + ' must not change the fixture');
  }

  const boundRelative = '.scratch/bound.txt';
  const boundContent = '0123456789\n';
  writeFileSync(join(fx.ctx.W, boundRelative), boundContent);
  const boundBinding = makeLegacyBinding(fx, 'old-scratch', 'W', rootPath, boundRelative, boundContent);
  const readBound = (overrides: Record<string, unknown> = {}): unknown => readWith({ binding: boundBinding, ...overrides });
  writeFileSync(join(fx.ctx.W, boundRelative), 'abcdefghij\n');
  let stable = snapshotTree(fx.ctx.X);
  expectFixedError(() => readBound(), 'LEGACY_DIGEST_MISMATCH', 'legacy:read');
  assert.deepEqual(snapshotDifferences(stable, snapshotTree(fx.ctx.X)), []);
  writeFileSync(join(fx.ctx.W, boundRelative), 'short\n');
  stable = snapshotTree(fx.ctx.X);
  expectFixedError(() => readBound(), 'LEGACY_SIZE_MISMATCH', 'legacy:read');
  assert.deepEqual(snapshotDifferences(stable, snapshotTree(fx.ctx.X)), []);
  const callsBeforeAdapters = io.calls.length;
  const wrongTypeIo = { readBoundFile: () => ({ bytes: 'not-bytes' }) } as unknown as LegacyReadIo;
  expectFixedError(() => readLegacyReference({ binding: boundBinding, identity: fx.binding, rootKind: 'W', rootPath, rootIdentity, io: wrongTypeIo }), 'LEGACY_READ_REFUSED', 'legacy:read');
  const throwingIo: LegacyReadIo = { readBoundFile: () => { throw new Error('secret vendor detail: /private/path'); } };
  const secretError = expectFixedError(() => readLegacyReference({ binding: boundBinding, identity: fx.binding, rootKind: 'W', rootPath, rootIdentity, io: throwingIo }), 'LEGACY_READ_REFUSED', 'legacy:read');
  assert.equal(secretError.reason, 'the bound legacy file could not be read safely');
  assert.equal(secretError.message.includes('secret vendor detail'), false);
  assert.equal(secretError.message.includes('/private/path'), false);
  const fixedIo: LegacyReadIo = { readBoundFile: () => { throw new FixedLayoutInitError('BOUNDARY_REFUSED', 'legacy:boundary', 'adapter refused the path'); } };
  const fixedError = expectFixedError(() => readLegacyReference({ binding: boundBinding, identity: fx.binding, rootKind: 'W', rootPath, rootIdentity, io: fixedIo }), 'BOUNDARY_REFUSED', 'legacy:boundary');
  assert.equal(fixedError.reason, 'adapter refused the path');
  assert.equal(io.calls.length, callsBeforeAdapters);
  assert.deepEqual(snapshotDifferences(stable, snapshotTree(fx.ctx.X)), []);
  approveCleanup(fx);
});

test('C6: a real symlink, hard link, FIFO, oversized file and changed file are refused by the private read adapter without mutation', () => {
  const fx = createFixture();
  const scratch = join(fx.ctx.W, '.scratch');
  mkdirSync(scratch, { mode: 0o700 });
  const sentinel = join(fx.ctx.outsideRoot, 'sentinel.txt');
  const sentinelBytes = readFileSync(sentinel);
  symlinkSync(sentinel, join(scratch, 'link.txt'), 'file');
  symlinkSync(fx.ctx.outsideRoot, join(scratch, 'dir-link'), 'dir');
  const hardBase = join(scratch, 'base.txt');
  const hardContent = 'hard linked bytes\n';
  writeFileSync(hardBase, hardContent);
  linkSync(hardBase, join(scratch, 'hard.txt'));
  assert.equal(lstatSync(hardBase).nlink, 2);
  const fifo = join(scratch, 'queue.fifo');
  const mkfifo = spawnSync('mkfifo', [fifo], { encoding: 'utf8' });
  assert.equal(mkfifo.status, 0, 'mkfifo failed: ' + String(mkfifo.stderr));
  assert.equal(lstatSync(fifo).isFIFO(), true);
  writeFileSync(join(scratch, 'oversized.txt'), Buffer.alloc(FIXED_LAYOUT_LEGACY_MAX_BYTES + 1, 0x61));
  const notDir = join(scratch, 'notdir');
  writeFileSync(notDir, 'file where a directory was expected\n');
  const rootIdentity = legacyRootIdentity(fx.ctx.W);
  const cases: Array<{ name: string; binding: LegacyReferenceBinding }> = [
    { name: 'leaf symlink', binding: makeLegacyBinding(fx, 'old-scratch', 'W', fx.ctx.W, '.scratch/link.txt', sentinelBytes) },
    { name: 'directory symlink', binding: makeLegacyBinding(fx, 'old-scratch', 'W', fx.ctx.W, '.scratch/dir-link/sentinel.txt', sentinelBytes) },
    { name: 'multiply linked regular file', binding: makeLegacyBinding(fx, 'old-scratch', 'W', fx.ctx.W, '.scratch/hard.txt', hardContent) },
    { name: 'FIFO', binding: makeLegacyBinding(fx, 'old-scratch', 'W', fx.ctx.W, '.scratch/queue.fifo', 'x') },
    { name: 'oversized file', binding: makeLegacyBinding(fx, 'old-scratch', 'W', fx.ctx.W, '.scratch/oversized.txt', 'x') },
    { name: 'missing file', binding: makeLegacyBinding(fx, 'old-scratch', 'W', fx.ctx.W, '.scratch/missing.txt', 'x') },
    { name: 'regular file as parent', binding: makeLegacyBinding(fx, 'old-scratch', 'W', fx.ctx.W, '.scratch/notdir/x', 'x') },
  ];
  const before = snapshotTree(fx.ctx.X);
  const sentinelBefore = readFileSync(sentinel);
  for (const tc of cases) {
    const io = new DiskLegacyIo([fx.ctx.W, fx.ctx.L, fx.ctx.externalRoot]);
    const error = expectFixedError(() => readLegacyReference({
      binding: tc.binding, identity: fx.binding, rootKind: 'W', rootPath: fx.ctx.W, rootIdentity, io,
    }), 'LEGACY_READ_REFUSED', 'legacy:read');
    assert.equal(error.reason, 'the bound legacy file could not be read safely', tc.name);
    assert.equal(error.message.includes(scratch), false, tc.name);
    assert.equal(io.calls.length, 1, tc.name + ' must reach the private adapter exactly once');
    assert.deepEqual(io.calls[0], { rootPath: fx.ctx.W, relativeFile: tc.binding.relativeFile, maxBytes: FIXED_LAYOUT_LEGACY_MAX_BYTES }, tc.name);
  }
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);
  assert.equal(readFileSync(sentinel).equals(sentinelBefore), true);
  assert.equal(existsSync(join(fx.ctx.W, '.pf')), false);
  assert.equal(existsSync(join(fx.ctx.L, '.pf')), false);
  approveCleanup(fx);
});

// ------------------------------------------------------------ C7 isolation / full snapshot

test('C7: preview, apply, idempotence and rollback change only the declared main-tree bytes and leave every isolated sentinel intact', () => {
  const fx = createFixture();
  const markerDirs = [
    fx.ctx.home, fx.ctx.flowHome, fx.ctx.xdgCache, fx.ctx.xdgConfig, fx.ctx.xdgData,
    fx.ctx.npmCache, fx.ctx.tmp, fx.ctx.externalRoot,
  ];
  for (let i = 0; i < markerDirs.length; i += 1) {
    writeFileSync(join(markerDirs[i], 'marker.txt'), 'isolated marker ' + String(i) + '\n');
  }
  mkdirSync(join(fx.ctx.W, '.scratch'), { mode: 0o700 });
  writeFileSync(join(fx.ctx.W, '.scratch', 'old-note.txt'), 'old scratch bytes\n');
  const before = snapshotTree(fx.ctx.X);
  const statusBefore = {
    main: gitOk(fx.ctx.W, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env),
    linked: gitOk(fx.ctx.L, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env),
  };

  const preview = previewFixedLayoutInit({ binding: fx.binding, authority: authorityFor(fx), now: Date.now(), io: fx.io });
  assert.equal(preview.state, 'planned');
  assert.equal(preview.change, null);
  assert.equal(fx.io.writeCalls, 0);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);

  const applied = initFixture(fx);
  assert.equal(applied.state, 'applied');
  assert.ok(applied.change !== null);
  const afterApply = snapshotTree(fx.ctx.X);
  assert.deepEqual(snapshotDifferences(before, afterApply), [
    '主 树/.git/info/exclude', '主 树/.pf', '主 树/.pf/layout.json',
  ]);
  assert.deepEqual(Object.keys(afterApply).filter((key) => key.startsWith('主 树/') && !key.startsWith('主 树/.pf')), Object.keys(before).filter((key) => key.startsWith('主 树/')));
  assert.deepEqual(Object.keys(afterApply).filter((key) => key.startsWith('主 树/.pf/')), ['主 树/.pf/layout.json']);
  assert.deepEqual(Object.keys(afterApply).filter((key) => /(?:\.exclude\.tmp-|\.exclude\.restore-|\.layout\.json\.tmp-|\.lock$)/.test(key)), []);
  assert.equal(existsSync(join(fx.ctx.L, '.pf')), false);
  assert.equal(gitOk(fx.ctx.W, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env), statusBefore.main);
  assert.equal(gitOk(fx.ctx.L, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env), statusBefore.linked);
  assert.equal(Object.keys(afterApply).filter((key) => key.includes('/.pf')).every((key) => key.startsWith('主 树/.pf')), true);
  assert.equal(readFileSync(join(fx.ctx.outsideRoot, 'sentinel.txt'), 'utf8'), 'outside authority sentinel payload\n');

  const writes = fx.io.writeCalls;
  const again = initFixture(fx);
  assert.equal(again.state, 'unchanged');
  assert.equal(again.change, null);
  assert.equal(fx.io.writeCalls, writes);
  assert.deepEqual(snapshotDifferences(afterApply, snapshotTree(fx.ctx.X)), []);

  const rolledBack = rollbackFixture(fx, applied.change);
  assert.equal(rolledBack.state, 'rolled_back');
  assert.deepEqual(stageNames(rolledBack.steps), [
    'rollback:remove-layout', 'rollback:remove-pf-dir', 'rollback:restore-exclude', 'rollback:verify',
  ]);
  assert.equal(rolledBack.steps.every((step) => step.outcome === 'ok'), true);
  assert.deepEqual(snapshotDifferences(before, snapshotTree(fx.ctx.X)), []);
  assert.equal(gitOk(fx.ctx.W, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env), statusBefore.main);
  assert.equal(gitOk(fx.ctx.L, ['status', '--porcelain=v1', '--untracked-files=all'], fx.ctx.env), statusBefore.linked);
  approveCleanup(fx);
});

// ------------------------------------------------------- F1 root-boundary rework

test('F1/C2: canonical roots reject dot segments and spelling aliases without rejecting ordinary dot-containing names', () => {
  const fx = createFixture();
  const W = fx.ctx.W;
  const b = fx.binding;
  const combining = String.fromCodePoint(0x301);
  const backslash = String.fromCharCode(92);
  const outsideAlias = fx.ctx.outsideRoot + '/../' + basename(W);
  const badRoots = [
    W + '/.', W + '/..', W + '/nested/../main', W + '/.hidden/../x', W + '/.../../x',
    W + '/', W + '//child', W + backslash + 'child', W + ':stream', W + '/e' + combining,
    outsideAlias,
  ];
  for (const bad of badRoots) {
    for (const field of ['workspaceRoot', 'commonDir'] as const) {
      expectFixedError(() => createFixedLayoutMetadata({ ...b, [field]: bad }), 'INVALID_BINDING', 'metadata');
    }
    expectFixedError(() => assertLayoutBinding({ ...b, linkedCheckoutRoot: bad }), 'INVALID_BINDING', 'binding');
    expectFixedError(() => authorityFor(fx, { allowedRoots: [bad] }), 'INVALID_BINDING', 'authority');
    expectFixedError(() => authorityFor(fx, { rootPath: bad }), 'INVALID_BINDING', 'authority');
  }
  for (const commonDir of [b.linkedCheckoutRoot, b.linkedCheckoutRoot + '/.git', fx.ctx.X]) {
    expectFixedError(() => assertLayoutBinding({ ...b, commonDir }), 'INVALID_BINDING', 'binding');
  }
  const namedRoot = '/tmp/pf-layout-f1-root/.../é 名';
  assert.doesNotThrow(() => assertLayoutBinding({
    ...b, workspaceRoot: namedRoot, commonDir: namedRoot + '/.git', linkedCheckoutRoot: '/tmp/pf-layout-f1-linked',
  }));
  assert.doesNotThrow(() => assertLayoutBinding({ ...b, commonDir: b.linkedCheckoutRoot + '-git' }));
  assert.equal(isWithinDirectory('/a/b', '/a/b'), true);
  assert.equal(isWithinDirectory('/a/b', '/a/b/c'), true);
  assert.equal(isWithinDirectory('/a/b', '/a/b/...'), true);
  assert.equal(isWithinDirectory('/a/b', '/a/b/.hidden'), true);
  for (const alias of ['/a/b/.', '/a/b/..', '/a/b/../b', '/a/b/../c', '/a/b//c', '/a/b/', '/a/bc/../b']) {
    assert.equal(isWithinDirectory('/a/b', alias), false, alias);
  }
  assert.equal(isWithinDirectory('/a/b/..', '/a/b'), false);
  approveCleanup(fx);
});

test('F1/C3: authority and observation reject root aliases and only accept canonical path segments', () => {
  const fx = createFixture();
  const auth = authorityFor(fx);
  const observation = fx.io.observe(auth);
  const baseline = snapshotTree(fx.ctx.X);
  const W = fx.ctx.W;
  const b = fx.binding;
  const combining = String.fromCodePoint(0x301);
  assert.doesNotThrow(() => assertObservationIdentity(b, auth, observation));
  const badRequested = [
    W + '/../outside', W + '/nested/..', W + '/.', fx.ctx.outsideRoot + '/../' + basename(W),
    W + String.fromCharCode(92) + 'child', W + '/e' + combining,
  ];
  for (const root of badRequested) {
    expectFixedError(() => assertAuthority(auth, { now: Date.now(), action: 'init', roots: [root] }), 'CAPABILITY_ROOT_DENIED', 'authority');
    assert.equal(isFixtureAuthorityUsable(auth, { now: Date.now(), action: 'init', roots: [root] }), false);
  }
  let clone = structuredClone(observation) as any;
  clone.runnerLedgerRoot = fx.ctx.outsideRoot + '/../' + basename(W) + '/.project-flow/runner-ledger/' + b.cloneKey;
  expectFixedError(() => assertObservationIdentity(b, auth, clone), 'INVALID_BINDING', 'identity');
  clone = structuredClone(observation) as any;
  clone.runnerLedgerRoot = W + '/.project-flow/runner-ledger/' + b.cloneKey;
  expectFixedError(() => assertObservationIdentity(b, auth, clone), 'CLONE_KEY_MISMATCH', 'identity');
  clone = structuredClone(observation) as any;
  clone.runnerLedgerRoot = W + '-near/.project-flow/runner-ledger/' + b.cloneKey;
  assert.doesNotThrow(() => assertObservationIdentity(b, auth, clone));
  clone = structuredClone(observation) as any;
  const badLinkedGitDir = b.commonDir + '/worktrees/alias/../branch';
  clone.linkedRoot.gitDir = badLinkedGitDir;
  clone.linkedSubdir.gitDir = badLinkedGitDir;
  expectFixedError(() => assertObservationIdentity(b, auth, clone), 'WORKSPACE_BINDING_MISMATCH', 'identity');
  assert.deepEqual(snapshotDifferences(baseline, snapshotTree(fx.ctx.X)), []);
  assert.equal(fx.io.writeCalls, 0);
  approveCleanup(fx);
});

test('F1/C3: preview and init reject a canonical commonDir overlapping the linked tree before target I/O', () => {
  const fx = createFixture();
  const auth = authorityFor(fx);
  const baseline = snapshotTree(fx.ctx.X);
  for (const commonDir of [fx.ctx.L, fx.ctx.L + '/.git', fx.ctx.X]) {
    for (const preview of [true, false]) {
      const callsBefore = fx.io.calls.length;
      const outcome = initializeFixedLayout({
        binding: { ...fx.binding, commonDir }, authority: auth, now: Date.now(), io: fx.io, preview,
      });
      assert.equal(outcome.state, 'refused');
      assert.equal(outcome.code, 'INVALID_BINDING');
      assert.equal(outcome.stage, 'binding');
      assert.equal(outcome.change, null);
      assert.deepEqual(stageNames(outcome.steps), []);
      assert.equal(fx.io.calls.length, callsBefore);
      assert.equal(fx.io.writeCalls, 0);
      assert.deepEqual(snapshotDifferences(baseline, snapshotTree(fx.ctx.X)), []);
    }
  }
  approveCleanup(fx);
});

test('F1/C6: O-domain point-segment aliases cannot reach a real fixture file and a genuine sibling prefix still reads', () => {
  const fx = createFixture();
  const W = fx.ctx.W;
  const secretText = 'O-domain secret must never be read through an alias\n';
  writeFileSync(join(W, 'secret.txt'), secretText);
  const nearRoot = W + '-near';
  mkdirSync(join(nearRoot, 'legacy'), { recursive: true });
  const nearText = 'near-prefix external legacy receipt\n';
  writeFileSync(join(nearRoot, 'legacy', 'old-receipt.json'), nearText);
  const baseline = snapshotTree(fx.ctx.X);
  const secretBinding = makeLegacyBinding(fx, 'old-external', 'O', W, 'secret.txt', secretText);
  const reads: Array<{ readonly rootPath: string; readonly relativeFile: string; readonly maxBytes: number }> = [];
  const resolvingIo: LegacyReadIo = {
    readBoundFile(input) {
      reads.push(input);
      return { bytes: readFileSync(join(resolve(input.rootPath), input.relativeFile)) };
    },
  };
  const readWith = (rootPath: string, binding: LegacyReferenceBinding, rootIdentity: string): unknown => readLegacyReference({
    binding, identity: fx.binding, rootKind: 'O', rootPath, rootIdentity, io: resolvingIo,
  });
  const aliases = [
    fx.ctx.externalRoot + '/../' + basename(W),
    fx.ctx.externalRoot + '/../' + basename(W) + '/./',
    fx.ctx.externalRoot + '/../' + basename(W) + '/子 目录/..',
    fx.ctx.X + '/./' + basename(W),
    fx.ctx.X + '/' + basename(W) + '/.',
    fx.ctx.externalRoot + '/../' + basename(W) + '/.git/..',
    fx.ctx.externalRoot + '/..//' + basename(W),
    fx.ctx.externalRoot + '/../' + basename(W) + '/',
    fx.ctx.externalRoot + '/../' + basename(W) + String.fromCharCode(92) + 'child',
    fx.ctx.externalRoot + '/../' + basename(W) + '/e' + String.fromCodePoint(0x301),
  ];
  for (const alias of aliases) {
    expectFixedError(() => readWith(alias, secretBinding, legacyRootIdentity(W)), 'INVALID_BINDING', 'legacy:boundary');
    assert.equal(reads.length, 0, 'no legacy adapter call is allowed for alias ' + JSON.stringify(alias));
  }
  assert.deepEqual(snapshotDifferences(baseline, snapshotTree(fx.ctx.X)), []);
  for (const root of [W, fx.ctx.L, fx.binding.commonDir, W + '/.git/info', fx.ctx.mainSub, fx.ctx.linkedSub, fx.ctx.X]) {
    const binding = makeLegacyBinding(fx, 'old-external', 'O', root, 'secret.txt', secretText);
    expectFixedError(() => readWith(root, binding, legacyRootIdentity(root)), 'LEGACY_DOMAIN_MISMATCH', 'legacy');
    assert.equal(reads.length, 0);
  }
  const nearBinding = makeLegacyBinding(fx, 'old-external', 'O', nearRoot, 'legacy/old-receipt.json', nearText);
  const nearIdentity = legacyRootIdentity(nearRoot);
  const result = readWith(nearRoot, nearBinding, nearIdentity);
  assert.deepEqual(result, {
    kind: 'old-external', matched: true, bytes: Buffer.byteLength(nearText), sha256: sha256Hex(nearText),
  });
  assert.deepEqual(reads, [{ rootPath: nearRoot, relativeFile: 'legacy/old-receipt.json', maxBytes: FIXED_LAYOUT_LEGACY_MAX_BYTES }]);
  assert.deepEqual(snapshotDifferences(baseline, snapshotTree(fx.ctx.X)), []);
  approveCleanup(fx);
});

test('C5: self-owned fixture root guard rejects identity drift, swaps, symlinks, wrong modes, and tmp parent', () => {
  assertFrozenDirIdentity(FIXTURE_BASE, FIXTURE_BASE_ID);
  const fxA = createFixture();
  const fxB = createFixture();
  const idA = ownedChildIdentities.get(fxA.ctx.X)!;
  const idB = ownedChildIdentities.get(fxB.ctx.X)!;
  assert.notEqual(idA.path, idB.path);
  assert.notEqual(idA.inode, idB.inode);
  const sentinelPath = join(fxA.ctx.outsideRoot, 'sentinel.txt');
  const sentinelBefore = readFileSync(sentinelPath, 'utf8');
  const writesBefore = fxA.io.writeCalls;

  assertFrozenDirIdentity(fxA.ctx.X, idA);
  // System tmp parent itself must be refused.
  assert.throws(() => assertFrozenDirIdentity(TMP_PARENT_REAL, FIXTURE_BASE_ID));
  assert.throws(() => assertFrozenDirIdentity(FIXTURE_BASE, { ...FIXTURE_BASE_ID, path: TMP_PARENT_REAL }));
  // Swapped identity between two distinct owned directories.
  assert.throws(() => assertFrozenDirIdentity(fxA.ctx.X, idB));
  assert.throws(() => assertFrozenDirIdentity(fxB.ctx.X, idA));
  // Mutated tuple fields: uid, device, inode, mode, parentReal.
  assert.throws(() => assertFrozenDirIdentity(fxA.ctx.X, { ...idA, uid: idA.uid + 1 }));
  assert.throws(() => assertFrozenDirIdentity(fxA.ctx.X, { ...idA, device: idA.device + 1 }));
  assert.throws(() => assertFrozenDirIdentity(fxA.ctx.X, { ...idA, inode: idA.inode + 1 }));
  assert.throws(() => assertFrozenDirIdentity(fxA.ctx.X, { ...idA, mode: 0o755 }));
  assert.throws(() => assertFrozenDirIdentity(fxA.ctx.X, { ...idA, parentReal: TMP_PARENT_REAL }));
  // Symlink pointing to a real directory is refused.
  const alias = join(fxA.ctx.X, 'alias-link');
  symlinkSync(fxA.ctx.outsideRoot, alias);
  const outsideId = captureFrozenDirIdentity(fxA.ctx.outsideRoot, fxA.ctx.X, 0o700);
  assert.throws(() => assertFrozenDirIdentity(alias, outsideId));
  unlinkSync(alias);
  // Wrong mode on disk is refused without updating frozen identity.
  const probeDir = join(fxA.ctx.X, 'mode-probe');
  mkdirSync(probeDir, { mode: 0o700 });
  const probeId = captureFrozenDirIdentity(probeDir, fxA.ctx.X, 0o700);
  assertFrozenDirIdentity(probeDir, probeId);
  chmodSync(probeDir, 0o755);
  assert.throws(() => assertFrozenDirIdentity(probeDir, probeId));
  chmodSync(probeDir, 0o700);
  // Same-name directory replacement (new inode) is refused.
  const replaced = join(fxA.ctx.X, 'replace-probe');
  mkdirSync(replaced, { mode: 0o700 });
  const replacedId = captureFrozenDirIdentity(replaced, fxA.ctx.X, 0o700);
  rmdirSync(replaced);
  mkdirSync(replaced, { mode: 0o700 });
  assert.throws(() => assertFrozenDirIdentity(replaced, replacedId));
  assert.equal(readFileSync(sentinelPath, 'utf8'), sentinelBefore);
  assert.equal(fxA.io.writeCalls, writesBefore);
  approveCleanup(fxA);
  approveCleanup(fxB);
});
