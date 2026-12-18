import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, sep } from 'node:path';
import { scanArchiveInventory } from './archive-inventory.ts';

const targetRef = 'refs/heads/fixture-history';
const primaryRef = 'refs/heads/fixture-primary';
const receiptPath = 'fixture-receipt.md';
const evidencePath = 'fixture-evidence.txt';
const sessionsPath = 'fixture-sessions.json';
const ledgerPath = 'fixture-ledger.json';
const fixedTime = '2026-04-04T00:00:00.000Z';
const fixtureScope = 'DISPOSABLE_PROJECT_FLOW_FIXTURE';
const cleanupMode = 'DISPOSABLE_FIXTURE_SINGLE_ITEM_CLEANUP' as const;
const authorizationMode = 'DISPOSABLE_FIXTURE_SINGLE_ITEM_AUTHORIZATION' as const;
const auditPrefix = 'cleanup-audit-';
const maxFixtureFileBytes = 16 * 1024 * 1024;
const oid = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const sha = /^[0-9a-f]{64}$/;

const digest = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex');
const encode = (value: unknown): Buffer => Buffer.from(JSON.stringify(value, null, 2) + '\n');

interface FixtureGitResult {
  readonly ok: boolean;
  readonly stdout: string;
  readonly stderr: string;
}

function runFixtureGit(cwd: string, args: string[]): FixtureGitResult {
  // Every caller uses a newly allocated fixture directory held in this module's private registry.
  const output = spawnSync('git', ['--no-optional-locks', '-C', cwd, ...args], {
    env: {
      PATH: process.env.PATH ?? '/usr/bin:/bin',
      TMPDIR: tmpdir(),
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_SYSTEM: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_TERMINAL_PROMPT: '0',
      GIT_OPTIONAL_LOCKS: '0',
      LC_ALL: 'C',
    },
    encoding: 'utf8',
    timeout: 20_000,
    maxBuffer: 4 * 1024 * 1024,
  });
  return {
    ok: !output.error && output.status === 0,
    stdout: typeof output.stdout === 'string' ? output.stdout : '',
    stderr: typeof output.stderr === 'string' ? output.stderr : '',
  };
}

function fixtureGit(cwd: string, args: string[]): string {
  const output = runFixtureGit(cwd, args);
  if (!output.ok) throw new Error('Disposably scoped Git fixture operation failed: ' + args[0]);
  return output.stdout.trim();
}

export interface ArchiveRestoreFixtureBinding {
  readonly mode: 'DISPOSABLE_PROJECT_FLOW_FIXTURE';
  readonly targetRef: string;
  readonly sourceHead: string;
  readonly targetCommit: string;
  readonly targetTree: string;
  readonly receiptBlob: string;
  readonly inventorySha256: string;
  readonly manifestSha256: string;
  readonly bundleSha256: string;
  readonly receiptSha256: string;
  readonly evidenceSha256: string;
  readonly recovered: true;
  readonly sourceMerged: true;
}

export interface DisposableArchiveRestoreFixture {
  readonly root: string;
  readonly source: string;
  readonly store: string;
  readonly recoveredRoot: string;
  readonly binding: ArchiveRestoreFixtureBinding;
}

interface RegisteredCleanupFixture {
  readonly fixtureId: string;
  readonly root: string;
  readonly rootReal: string;
  readonly source: string;
  readonly store: string;
  readonly recoveredRoot: string;
  readonly binding: ArchiveRestoreFixtureBinding;
  readonly sessionsSha256: string;
  readonly ledgerSha256: string;
  readonly expectedStoreEntries: readonly string[];
}

// Only the exact frozen object returned below is a fixture handle. Paths and binding
// fields on a caller-supplied lookalike are never consulted.
const cleanupFixtures = new WeakMap<object, RegisteredCleanupFixture>();

/**
 * Creates a brand-new private fixture under the process's temporary directory.
 * Does not accept a repository, an existing destination, a command, or user bytes.
 * Cleanup, when separately authorized below, can delete only this fixture's one
 * exact synthetic Git ref. No real repository, path, or external resource is accepted.
 */
export function rehearseDisposableArchiveRestore(): DisposableArchiveRestoreFixture {
  const root = mkdtempSync(join(tmpdir(), 'pf-archive-restore-fixture-'));
  const source = join(root, 'source');
  const store = join(root, 'addressed');
  const recoveredRoot = join(root, 'recovered');
  const noHooks = join(root, 'empty-git-template');
  for (const dir of [source, store, recoveredRoot, noHooks]) mkdirSync(dir, { mode: 0o700 });
  const init = (dir: string) => fixtureGit(dir, ['init', '-q', '-b', 'fixture-primary', '--template=' + noHooks]);
  init(source);
  const receipt = Buffer.from('Disposable archive rehearsal receipt\n');
  const evidence = Buffer.from('Untracked evidence from a synthetic task only\n');
  writeFileSync(join(source, '.gitignore'), '/fixture-evidence.txt\n/fixture-sessions.json\n/fixture-ledger.json\n');
  writeFileSync(join(source, receiptPath), receipt);
  writeFileSync(join(source, evidencePath), evidence);
  fixtureGit(source, ['add', '--', '.gitignore', receiptPath]);
  fixtureGit(source, ['-c', 'user.name=PF Disposable Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Synthetic archive rehearsal']);
  fixtureGit(source, ['branch', 'fixture-history']);
  const sourceHead = fixtureGit(source, ['rev-parse', 'HEAD']);
  const targetCommit = fixtureGit(source, ['rev-parse', targetRef]);
  const targetTree = fixtureGit(source, ['rev-parse', targetRef + '^{tree}']);
  const receiptBlob = fixtureGit(source, ['rev-parse', targetCommit + ':' + receiptPath]);
  if (fixtureGit(source, ['ls-files', '--', evidencePath]) !== '') throw new Error('Fixture evidence must not be tracked');
  if (fixtureGit(source, ['status', '--porcelain']) !== '') throw new Error('Disposable source must start clean');

  const sessions = join(source, 'fixture-sessions.json');
  const ledger = join(source, 'fixture-ledger.json');
  writeFileSync(sessions, encode({ sessions: [] }));
  writeFileSync(ledger, encode({ references: [{
    id: 'fixture-inactive-history', repository: '.', branch: 'fixture-history', commit: targetCommit,
    owner: 'synthetic-fixture-owner', ownerConfirmed: true, artifact: receiptPath, sha256: digest(receipt),
  }] }));
  const report = scanArchiveInventory({ roots: [source], sessionsFiles: [sessions], ledgerFiles: [ledger], asOf: fixedTime });
  const row = report.branches.find((item) => item.name === 'fixture-history' && item.tipOid === targetCommit);
  if (!report.readOnly || !report.readOnlyCheck.unchanged || !report.noDeletionRecommendation ||
      report.destructiveActions.length !== 0 || row?.merged !== true || row.classification !== 'pending-archive') {
    throw new Error('Exact read-only D3 fixture inventory is not eligible for the rehearsal');
  }
  const inventory = encode(report);
  const inventorySha256 = digest(inventory);

  const provisionalBundle = join(root, 'disposable.bundle');
  fixtureGit(source, ['bundle', 'create', provisionalBundle, targetRef]);
  const bundle = readFileSync(provisionalBundle);
  const bundleSha256 = digest(bundle);
  const receiptSha256 = digest(receipt);
  const evidenceSha256 = digest(evidence);
  const manifest = encode({ mode: fixtureScope, targetRef, sourceHead, targetCommit, targetTree, receiptBlob,
    inventorySha256, bundleSha256, receiptSha256, evidenceSha256 });
  const manifestSha256 = digest(manifest);

  // Digest addresses have fixed suffixes and are write-once within this private root.
  const object = (hash: string, suffix: string) => join(store, hash + suffix);
  writeFileSync(object(bundleSha256, '.bundle'), bundle, { flag: 'wx' });
  writeFileSync(object(inventorySha256, '.inventory.json'), inventory, { flag: 'wx' });
  writeFileSync(object(receiptSha256, '.receipt.txt'), receipt, { flag: 'wx' });
  writeFileSync(object(evidenceSha256, '.evidence.txt'), evidence, { flag: 'wx' });
  writeFileSync(object(manifestSha256, '.manifest.json'), manifest, { flag: 'wx' });

  const checkBytes = (hash: string, suffix: string) => {
    const bytes = readFileSync(object(hash, suffix));
    if (digest(bytes) !== hash) throw new Error('Fixture archive address does not match bytes');
    return bytes;
  };
  checkBytes(manifestSha256, '.manifest.json');
  checkBytes(inventorySha256, '.inventory.json');
  checkBytes(bundleSha256, '.bundle');
  const archivedReceipt = checkBytes(receiptSha256, '.receipt.txt');
  const archivedEvidence = checkBytes(evidenceSha256, '.evidence.txt');
  const savedBundle = object(bundleSha256, '.bundle');

  // Restore independently into a differently initialized empty root, not into source.
  init(recoveredRoot);
  fixtureGit(recoveredRoot, ['bundle', 'verify', savedBundle]);
  if (fixtureGit(recoveredRoot, ['bundle', 'list-heads', savedBundle]) !== targetCommit + ' ' + targetRef) {
    throw new Error('Fixture bundle contains the wrong exact ref');
  }
  fixtureGit(recoveredRoot, ['bundle', 'unbundle', savedBundle]);
  fixtureGit(recoveredRoot, ['update-ref', targetRef, targetCommit]);
  fixtureGit(recoveredRoot, ['checkout', '-q', 'fixture-history']);
  writeFileSync(join(recoveredRoot, evidencePath), archivedEvidence, { flag: 'wx' });
  if (fixtureGit(recoveredRoot, ['rev-parse', 'HEAD']) !== targetCommit ||
      fixtureGit(recoveredRoot, ['rev-parse', 'HEAD^{tree}']) !== targetTree ||
      fixtureGit(recoveredRoot, ['rev-parse', 'HEAD:' + receiptPath]) !== receiptBlob ||
      !readFileSync(join(recoveredRoot, receiptPath)).equals(archivedReceipt) ||
      digest(readFileSync(join(recoveredRoot, evidencePath))) !== evidenceSha256 ||
      fixtureGit(recoveredRoot, ['ls-files', '--', evidencePath]) !== '' ||
      fixtureGit(source, ['rev-parse', 'HEAD']) !== sourceHead ||
      fixtureGit(source, ['rev-parse', targetRef]) !== targetCommit ||
      fixtureGit(source, ['status', '--porcelain']) !== '' ||
      digest(readFileSync(join(source, evidencePath))) !== evidenceSha256) {
    throw new Error('Exact Git object or evidence restoration did not match');
  }
  const binding: ArchiveRestoreFixtureBinding = Object.freeze({
    mode: fixtureScope, targetRef, sourceHead, targetCommit, targetTree, receiptBlob, inventorySha256,
    manifestSha256, bundleSha256, receiptSha256, evidenceSha256, sourceMerged: true, recovered: true,
  });
  const fixture: DisposableArchiveRestoreFixture = Object.freeze({ root, source, store, recoveredRoot, binding });
  const expectedStoreEntries = [
    bundleSha256 + '.bundle:' + bundleSha256,
    inventorySha256 + '.inventory.json:' + inventorySha256,
    receiptSha256 + '.receipt.txt:' + receiptSha256,
    evidenceSha256 + '.evidence.txt:' + evidenceSha256,
    manifestSha256 + '.manifest.json:' + manifestSha256,
  ].sort();
  cleanupFixtures.set(fixture, {
    fixtureId: randomUUID(), root, rootReal: realpathSync(root), source, store, recoveredRoot, binding,
    sessionsSha256: digest(readFileSync(sessions)), ledgerSha256: digest(readFileSync(ledger)), expectedStoreEntries,
  });
  return fixture;
}

export interface FixtureArchiveCurrent {
  candidateRef: string | null;
  sourceHead: string | null;
  targetCommit: string | null;
  inventorySha256: string | null;
  archiveManifestSha256: string | null;
  merged: boolean | null;
  inUse: boolean | null;
  dirty: boolean | null;
  archiveRecoverable: boolean | null;
}

export interface SyntheticArchiveDecision {
  state: 'draft' | 'synthetic-review';
  targetRef: string;
  targetCommit: string;
  manifestSha256: string;
  expiresAt: string;
}

function fixtureUtc(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value ? time : null;
}

/** Histories and decisions here are inert evidence values, never capabilities or a writer callback. */
export function previewDisposableArchive(
  binding: ArchiveRestoreFixtureBinding,
  current: FixtureArchiveCurrent,
  decision: SyntheticArchiveDecision | null,
  now: string,
) {
  const reasons: string[] = [];
  const checkedAt = fixtureUtc(now);
  const expiresAt = decision === null ? null : fixtureUtc(decision.expiresAt);
  if (binding.mode !== fixtureScope || binding.targetRef !== targetRef || binding.sourceMerged !== true ||
      ![binding.sourceHead, binding.targetCommit, binding.targetTree, binding.receiptBlob].every((n) => oid.test(n)) ||
      ![binding.inventorySha256, binding.manifestSha256, binding.bundleSha256, binding.receiptSha256, binding.evidenceSha256].every((n) => sha.test(n))) {
    reasons.push('unknown-fixture-binding');
  }
  if (current.candidateRef !== binding.targetRef || current.sourceHead !== binding.sourceHead ||
      current.targetCommit !== binding.targetCommit || current.inventorySha256 !== binding.inventorySha256 ||
      current.archiveManifestSha256 !== binding.manifestSha256) reasons.push('stale-or-unknown-exact-object');
  if (current.merged !== true) reasons.push('unmerged-or-unknown');
  if (current.inUse !== false) reasons.push('in-use-or-unknown');
  if (current.dirty !== false) reasons.push('dirty-or-unknown');
  if (current.archiveRecoverable !== true || binding.recovered !== true) reasons.push('archive-unverified');
  if (decision === null || decision.state !== 'synthetic-review') reasons.push('no-bound-synthetic-review');
  if (checkedAt === null || expiresAt === null || expiresAt <= checkedAt) reasons.push('expired-or-unknown-review-time');
  if (decision !== null && (decision.targetRef !== binding.targetRef || decision.targetCommit !== binding.targetCommit ||
      decision.manifestSha256 !== binding.manifestSha256)) reasons.push('wrong-review-object');
  return {
    mode: 'PREVIEW_ONLY' as const,
    authorization: 'NONE' as const,
    deletions: 0 as const,
    destructiveActions: [] as [],
    reasons,
    proposal: reasons.length === 0 ? {
      targetRef: binding.targetRef,
      targetCommit: binding.targetCommit,
      manifestSha256: binding.manifestSha256,
      inventorySha256: binding.inventorySha256,
      nextAction: 'HUMAN_REVIEW_ONLY' as const,
    } : null,
  };
}

export interface DisposableArchiveCleanupSnapshot {
  readonly source: {
    readonly head: string | null;
    readonly headRef: string | null;
    readonly tree: string | null;
    readonly receiptBlob: string | null;
    readonly clean: boolean;
    readonly receiptSha256: string | null;
    readonly evidenceSha256: string | null;
    readonly evidenceUntracked: boolean;
    readonly sessionsSha256: string | null;
    readonly ledgerSha256: string | null;
  };
  readonly target: {
    readonly ref: string;
    readonly commit: string | null;
    readonly tree: string | null;
    readonly receiptBlob: string | null;
  };
  readonly recovered: {
    readonly head: string | null;
    readonly headRef: string | null;
    readonly tree: string | null;
    readonly receiptBlob: string | null;
    readonly targetRefOid: string | null;
    readonly clean: boolean;
    readonly receiptSha256: string | null;
    readonly evidenceSha256: string | null;
    readonly evidenceUntracked: boolean;
  };
  readonly archive: {
    readonly manifestSha256: string | null;
    readonly manifestMatchesBinding: boolean;
    readonly inventorySha256: string | null;
    readonly bundleSha256: string | null;
    readonly receiptSha256: string | null;
    readonly evidenceSha256: string | null;
    readonly storeEntries: readonly string[] | null;
    readonly bundleVerified: boolean;
    readonly bundleHeads: string | null;
  };
  readonly inventory: {
    readonly reportSha256: string | null;
    readonly branchTipOid: string | null;
    readonly classification: string | null;
    readonly merged: boolean | null;
    readonly inUse: boolean | null;
    readonly activeSessionIds: readonly string[];
    readonly checkedOutCount: number | null;
    readonly ownerConfirmed: boolean | null;
    readonly externalEvidencePresent: boolean | null;
    readonly inUseResources: number | null;
    readonly readOnlyUnchanged: boolean | null;
    readonly noDeletionRecommendation: boolean | null;
    readonly destructiveActions: number | null;
    readonly diagnostics: number | null;
    readonly rejectedInputs: number | null;
    readonly primaryRef: string | null;
    readonly primaryOid: string | null;
  };
}

const uniqueReasons = (values: readonly string[]): string[] => [...new Set(values)];
const sameJson = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);

function insideFixture(rootReal: string, candidate: string): boolean {
  const rel = relative(rootReal, candidate);
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

function registeredFixtureBoundaryValid(state: RegisteredCleanupFixture): boolean {
  try {
    const rootInfo = lstatSync(state.root);
    if (!rootInfo.isDirectory() || realpathSync(state.root) !== state.rootReal) return false;
    for (const dir of [state.source, state.store, state.recoveredRoot]) {
      const info = lstatSync(dir);
      if (!info.isDirectory() || !insideFixture(state.rootReal, realpathSync(dir))) return false;
    }
    return true;
  } catch {
    return false;
  }
}

function readFixtureRegularFile(path: string, boundary: string): Buffer | null {
  try {
    const info = lstatSync(path);
    if (!info.isFile() || info.size > maxFixtureFileBytes) return null;
    const real = realpathSync(path);
    if (!insideFixture(boundary, real)) return null;
    return readFileSync(real);
  } catch {
    return null;
  }
}

function digestOrNull(bytes: Buffer | null): string | null {
  return bytes === null ? null : digest(bytes);
}

function gitValue(cwd: string, ref: string): string | null {
  const output = runFixtureGit(cwd, ['rev-parse', '--verify', '--quiet', ref]);
  const value = output.ok ? output.stdout.trim() : '';
  return value.length > 0 ? value : null;
}

function gitHeadRef(cwd: string): string | null {
  const output = runFixtureGit(cwd, ['symbolic-ref', '-q', 'HEAD']);
  return output.ok ? output.stdout.trim() || null : null;
}

function gitStatusClean(cwd: string): boolean {
  const output = runFixtureGit(cwd, ['status', '--porcelain=v1', '--untracked-files=all']);
  return output.ok && output.stdout.trim() === '';
}

function gitFileUntracked(cwd: string, path: string): boolean {
  const output = runFixtureGit(cwd, ['ls-files', '--', path]);
  return output.ok && output.stdout.trim() === '';
}

interface CleanupInspection {
  readonly snapshot: DisposableArchiveCleanupSnapshot;
  readonly snapshotSha256: string;
  readonly current: FixtureArchiveCurrent;
  readonly reasons: readonly string[];
}

function inspectRegisteredFixture(state: RegisteredCleanupFixture): CleanupInspection {
  const binding = state.binding;
  const sourceHead = gitValue(state.source, 'HEAD');
  const sourceHeadRef = gitHeadRef(state.source);
  const sourceTree = gitValue(state.source, 'HEAD^{tree}');
  const sourceReceiptBlob = gitValue(state.source, 'HEAD:' + receiptPath);
  const targetCommit = gitValue(state.source, targetRef);
  const targetTree = gitValue(state.source, targetRef + '^{tree}');
  const targetReceiptBlob = gitValue(state.source, targetRef + ':' + receiptPath);
  const sourceClean = gitStatusClean(state.source);
  const recoveredHead = gitValue(state.recoveredRoot, 'HEAD');
  const recoveredHeadRef = gitHeadRef(state.recoveredRoot);
  const recoveredTree = gitValue(state.recoveredRoot, 'HEAD^{tree}');
  const recoveredReceiptBlob = gitValue(state.recoveredRoot, 'HEAD:' + receiptPath);
  const recoveredTargetRefOid = gitValue(state.recoveredRoot, targetRef);
  const recoveredClean = gitStatusClean(state.recoveredRoot);
  const sourceReceipt = readFixtureRegularFile(join(state.source, receiptPath), state.rootReal);
  const sourceEvidence = readFixtureRegularFile(join(state.source, evidencePath), state.rootReal);
  const sourceSessions = readFixtureRegularFile(join(state.source, sessionsPath), state.rootReal);
  const sourceLedger = readFixtureRegularFile(join(state.source, ledgerPath), state.rootReal);
  const recoveredReceipt = readFixtureRegularFile(join(state.recoveredRoot, receiptPath), state.rootReal);
  const recoveredEvidence = readFixtureRegularFile(join(state.recoveredRoot, evidencePath), state.rootReal);

  let storeEntries: string[] | null = null;
  try {
    const names = readdirSync(state.store).sort();
    const rows = names.map((name) => {
      const bytes = readFixtureRegularFile(join(state.store, name), state.rootReal);
      return bytes === null ? null : name + ':' + digest(bytes);
    });
    if (rows.every((row): row is string => row !== null)) storeEntries = rows;
  } catch {
    storeEntries = null;
  }
  const archived = (hash: string, suffix: string): Buffer | null =>
    readFixtureRegularFile(join(state.store, hash + suffix), state.rootReal);
  const manifestBytes = archived(binding.manifestSha256, '.manifest.json');
  const inventoryBytes = archived(binding.inventorySha256, '.inventory.json');
  const bundleBytes = archived(binding.bundleSha256, '.bundle');
  const archivedReceipt = archived(binding.receiptSha256, '.receipt.txt');
  const archivedEvidence = archived(binding.evidenceSha256, '.evidence.txt');
  let manifestMatchesBinding = false;
  if (manifestBytes !== null) {
    try {
      const value = JSON.parse(manifestBytes.toString('utf8')) as unknown;
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        const m = value as Record<string, unknown>;
        manifestMatchesBinding = m.mode === binding.mode && m.targetRef === binding.targetRef &&
          m.sourceHead === binding.sourceHead && m.targetCommit === binding.targetCommit &&
          m.targetTree === binding.targetTree && m.receiptBlob === binding.receiptBlob &&
          m.inventorySha256 === binding.inventorySha256 && m.bundleSha256 === binding.bundleSha256 &&
          m.receiptSha256 === binding.receiptSha256 && m.evidenceSha256 === binding.evidenceSha256;
      }
    } catch {
      manifestMatchesBinding = false;
    }
  }
  const bundlePath = join(state.store, binding.bundleSha256 + '.bundle');
  const bundleVerify = runFixtureGit(state.recoveredRoot, ['bundle', 'verify', bundlePath]);
  const bundleList = runFixtureGit(state.recoveredRoot, ['bundle', 'list-heads', bundlePath]);
  const bundleHeads = bundleList.ok ? bundleList.stdout.trim() : null;
  const bundleVerified = bundleVerify.ok && bundleHeads === binding.targetCommit + ' ' + targetRef;

  let report: ReturnType<typeof scanArchiveInventory> | null = null;
  try {
    report = scanArchiveInventory({ roots: [state.source], sessionsFiles: [join(state.source, sessionsPath)],
      ledgerFiles: [join(state.source, ledgerPath)], asOf: fixedTime });
  } catch {
    report = null;
  }
  const reportSha256 = report === null ? null : digest(encode(report));
  const branch = report?.branches.find((item) => item.name === 'fixture-history') ?? null;
  const repository = report?.repositories[0] ?? null;
  const snapshot: DisposableArchiveCleanupSnapshot = {
    source: {
      head: sourceHead, headRef: sourceHeadRef, tree: sourceTree, receiptBlob: sourceReceiptBlob, clean: sourceClean,
      receiptSha256: digestOrNull(sourceReceipt), evidenceSha256: digestOrNull(sourceEvidence),
      evidenceUntracked: gitFileUntracked(state.source, evidencePath),
      sessionsSha256: digestOrNull(sourceSessions), ledgerSha256: digestOrNull(sourceLedger),
    },
    target: { ref: targetRef, commit: targetCommit, tree: targetTree, receiptBlob: targetReceiptBlob },
    recovered: {
      head: recoveredHead, headRef: recoveredHeadRef, tree: recoveredTree, receiptBlob: recoveredReceiptBlob,
      targetRefOid: recoveredTargetRefOid, clean: recoveredClean, receiptSha256: digestOrNull(recoveredReceipt),
      evidenceSha256: digestOrNull(recoveredEvidence),
      evidenceUntracked: gitFileUntracked(state.recoveredRoot, evidencePath),
    },
    archive: {
      manifestSha256: digestOrNull(manifestBytes), manifestMatchesBinding, inventorySha256: digestOrNull(inventoryBytes),
      bundleSha256: digestOrNull(bundleBytes), receiptSha256: digestOrNull(archivedReceipt),
      evidenceSha256: digestOrNull(archivedEvidence), storeEntries, bundleVerified, bundleHeads,
    },
    inventory: {
      reportSha256, branchTipOid: branch?.tipOid ?? null, classification: branch?.classification ?? null,
      merged: branch?.merged ?? null, inUse: branch?.inUse ?? null,
      activeSessionIds: branch?.activeSessionIds ?? [], checkedOutCount: branch?.checkedOutIn.length ?? null,
      ownerConfirmed: branch?.ownerConfirmed ?? null, externalEvidencePresent: branch?.externalEvidencePresent ?? null,
      inUseResources: report?.inUseResources.length ?? null, readOnlyUnchanged: report?.readOnlyCheck.unchanged ?? null,
      noDeletionRecommendation: report?.noDeletionRecommendation ?? null,
      destructiveActions: report?.destructiveActions.length ?? null, diagnostics: report?.diagnostics.length ?? null,
      rejectedInputs: report?.rejectedInputs.length ?? null, primaryRef: repository?.primaryRef ?? null,
      primaryOid: repository?.primaryOid ?? null,
    },
  };
  const reasons: string[] = [];
  const addReason = (reason: string): void => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };
  if (binding.mode !== fixtureScope || binding.targetRef !== targetRef || binding.sourceMerged !== true || binding.recovered !== true ||
      ![binding.sourceHead, binding.targetCommit, binding.targetTree, binding.receiptBlob].every((n) => oid.test(n)) ||
      ![binding.inventorySha256, binding.manifestSha256, binding.bundleSha256, binding.receiptSha256, binding.evidenceSha256].every((n) => sha.test(n))) {
    addReason('unknown-fixture-binding');
  }
  if (sourceHead !== binding.sourceHead) addReason('stale-or-unknown-exact-object');
  if (sourceHeadRef !== primaryRef) addReason('source-head-ref-drift');
  if (targetCommit === null) addReason('target-ref-missing');
  if (targetCommit !== binding.targetCommit) addReason('target-commit-mismatch');
  if (targetTree !== binding.targetTree) addReason('target-tree-mismatch');
  if (targetReceiptBlob !== binding.receiptBlob) addReason('target-receipt-blob-mismatch');
  if (sourceTree !== binding.targetTree) addReason('source-tree-mismatch');
  if (sourceReceiptBlob !== binding.receiptBlob) addReason('source-receipt-blob-mismatch');
  if (digestOrNull(sourceReceipt) !== binding.receiptSha256) addReason('source-receipt-sha-mismatch');
  if (digestOrNull(sourceEvidence) !== binding.evidenceSha256) addReason('source-evidence-sha-mismatch');
  if (!snapshot.source.evidenceUntracked) addReason('source-evidence-tracked');
  if (!sourceClean || !recoveredClean) addReason('dirty-or-unknown');
  if (digestOrNull(sourceSessions) !== state.sessionsSha256) addReason('sessions-or-lock-state-changed');
  if (digestOrNull(sourceLedger) !== state.ledgerSha256) addReason('fixture-ledger-state-changed');
  const recoveredIntact = recoveredHead === binding.targetCommit && recoveredHeadRef === targetRef &&
    recoveredTree === binding.targetTree && recoveredReceiptBlob === binding.receiptBlob &&
    recoveredTargetRefOid === binding.targetCommit && recoveredClean &&
    digestOrNull(recoveredReceipt) === binding.receiptSha256 && digestOrNull(recoveredEvidence) === binding.evidenceSha256 &&
    snapshot.recovered.evidenceUntracked;
  if (!recoveredIntact) addReason('recovered-original-mismatch');
  const storeExact = storeEntries !== null && sameJson(storeEntries, state.expectedStoreEntries);
  if (!storeExact) addReason('archive-store-mismatch');
  if (digestOrNull(manifestBytes) !== binding.manifestSha256 || !manifestMatchesBinding) addReason('archive-manifest-mismatch');
  if (digestOrNull(inventoryBytes) !== binding.inventorySha256) addReason('archive-inventory-mismatch');
  if (digestOrNull(archivedReceipt) !== binding.receiptSha256 || digestOrNull(archivedEvidence) !== binding.evidenceSha256) addReason('archive-object-mismatch');
  if (digestOrNull(bundleBytes) !== binding.bundleSha256 || !bundleVerified) addReason('archive-bundle-unverified');
  if (report === null) {
    addReason('inventory-state-unavailable');
  } else {
    if (!report.readOnlyCheck.unchanged) addReason('inventory-readonly-drift');
    if (!report.noDeletionRecommendation || report.destructiveActions.length !== 0) addReason('inventory-safety-guard-invalid');
    if (report.diagnostics.length !== 0 || report.rejectedInputs.length !== 0) addReason('inventory-input-issues');
    if (report.inUseResources.length !== 0) addReason('in-use-or-unknown');
    if (branch === null) addReason('inventory-target-absent');
    else {
      if (branch.tipOid !== binding.targetCommit) addReason('inventory-target-mismatch');
      if (branch.classification !== 'pending-archive') addReason('inventory-not-pending-archive');
      if (branch.merged !== true) addReason('unmerged-or-unknown');
      if (branch.inUse !== false || branch.activeSessionIds.length !== 0 || branch.checkedOutIn.length !== 0) addReason('in-use-or-unknown');
      if (branch.ownerConfirmed !== true || branch.externalEvidencePresent !== true) addReason('inventory-external-evidence-missing');
    }
    if (repository === null || repository.primaryRef !== 'fixture-primary' || repository.primaryOid !== binding.targetCommit) addReason('repository-primary-ref-mismatch');
    if (reportSha256 !== binding.inventorySha256) addReason('inventory-hash-mismatch');
  }
  const archiveObjectsIntact = storeExact && manifestMatchesBinding && digestOrNull(manifestBytes) === binding.manifestSha256 &&
    digestOrNull(inventoryBytes) === binding.inventorySha256 && digestOrNull(bundleBytes) === binding.bundleSha256 &&
    digestOrNull(archivedReceipt) === binding.receiptSha256 && digestOrNull(archivedEvidence) === binding.evidenceSha256;
  const archiveRecoverable = archiveObjectsIntact && bundleVerified && recoveredIntact;
  if (!archiveRecoverable) addReason('archive-unverified');
  const sessionsChanged = digestOrNull(sourceSessions) !== state.sessionsSha256;
  const inUseNow: boolean | null = branch === null ? null : (branch.inUse === false &&
    branch.activeSessionIds.length === 0 && branch.checkedOutIn.length === 0 && report?.inUseResources.length === 0 && !sessionsChanged ? false : true);
  const dirtyNow = sourceClean && recoveredClean ? false : true;
  const current: FixtureArchiveCurrent = {
    candidateRef: targetCommit === null ? null : targetRef,
    sourceHead,
    targetCommit,
    inventorySha256: reportSha256,
    archiveManifestSha256: digestOrNull(manifestBytes),
    merged: branch?.merged ?? null,
    inUse: inUseNow,
    dirty: dirtyNow,
    archiveRecoverable,
  };
  if (current.merged !== true) addReason('unmerged-or-unknown');
  if (current.inUse !== false) addReason('in-use-or-unknown');
  if (current.dirty !== false) addReason('dirty-or-unknown');
  if (current.archiveManifestSha256 !== binding.manifestSha256) addReason('archive-manifest-mismatch');
  if (current.inventorySha256 !== binding.inventorySha256) addReason('inventory-hash-mismatch');
  return { snapshot, snapshotSha256: digest(encode(snapshot)), current, reasons };
}

export interface DisposableArchiveCleanupItem {
  readonly kind: 'git-ref';
  readonly ref: string;
  readonly commit: string;
}

export interface DisposableArchiveCleanupAuthorization {
  readonly mode: 'DISPOSABLE_FIXTURE_SINGLE_ITEM_AUTHORIZATION';
  readonly id: string;
  readonly fixtureId: string;
  readonly item: DisposableArchiveCleanupItem;
  readonly binding: ArchiveRestoreFixtureBinding;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly singleUse: true;
  readonly precheckSha256: string;
}

interface CleanupAuthorizationRecord {
  readonly id: string;
  readonly state: RegisteredCleanupFixture;
  readonly item: DisposableArchiveCleanupItem;
  readonly binding: ArchiveRestoreFixtureBinding;
  readonly review: SyntheticArchiveDecision | null;
  readonly preview: ReturnType<typeof previewDisposableArchive>;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly precheckSnapshot: DisposableArchiveCleanupSnapshot;
  readonly precheckSnapshotSha256: string;
  readonly authorization: DisposableArchiveCleanupAuthorization;
  consumed: boolean;
  consumedAt: string | null;
}

const cleanupAuthorizations = new WeakMap<object, CleanupAuthorizationRecord>();

function copySyntheticDecision(decision: SyntheticArchiveDecision | null): SyntheticArchiveDecision | null {
  if (decision === null || typeof decision !== 'object') return null;
  return {
    state: decision.state, targetRef: decision.targetRef, targetCommit: decision.targetCommit,
    manifestSha256: decision.manifestSha256, expiresAt: decision.expiresAt,
  };
}

export interface DisposableArchiveCleanupAuthorizationResult {
  readonly mode: 'DISPOSABLE_FIXTURE_SINGLE_ITEM_AUTHORIZATION';
  readonly ok: boolean;
  readonly authorization: DisposableArchiveCleanupAuthorization | null;
  readonly preview: ReturnType<typeof previewDisposableArchive> | null;
  readonly reasons: readonly string[];
}

export function authorizeDisposableArchiveCleanup(
  fixture: DisposableArchiveRestoreFixture,
  decision: SyntheticArchiveDecision | null,
  now: string,
): DisposableArchiveCleanupAuthorizationResult {
  const state = typeof fixture === 'object' && fixture !== null ? cleanupFixtures.get(fixture) : undefined;
  if (state === undefined) return { mode: authorizationMode, ok: false, authorization: null, preview: null, reasons: ['unknown-fixture'] };
  if (!registeredFixtureBoundaryValid(state)) {
    return { mode: authorizationMode, ok: false, authorization: null, preview: null, reasons: ['fixture-boundary-invalid'] };
  }
  const review = copySyntheticDecision(decision);
  const inspection = inspectRegisteredFixture(state);
  const preview = previewDisposableArchive(state.binding, inspection.current, review, now);
  const reasons = uniqueReasons([...inspection.reasons, ...preview.reasons]);
  if (preview.proposal === null) reasons.push('preview-not-authorized');
  if (reasons.length > 0 || preview.proposal === null || review === null) {
    return { mode: authorizationMode, ok: false, authorization: null, preview, reasons: uniqueReasons(reasons) };
  }
  const id = randomUUID();
  const item: DisposableArchiveCleanupItem = Object.freeze({ kind: 'git-ref', ref: targetRef, commit: state.binding.targetCommit });
  const authorization: DisposableArchiveCleanupAuthorization = Object.freeze({
    mode: authorizationMode, id, fixtureId: state.fixtureId, item, binding: state.binding, issuedAt: now,
    expiresAt: review.expiresAt, singleUse: true, precheckSha256: inspection.snapshotSha256,
  });
  cleanupAuthorizations.set(authorization, {
    id, state, item, binding: state.binding, review, preview, issuedAt: now, expiresAt: review.expiresAt,
    precheckSnapshot: inspection.snapshot, precheckSnapshotSha256: inspection.snapshotSha256, authorization,
    consumed: false, consumedAt: null,
  });
  return { mode: authorizationMode, ok: true, authorization, preview, reasons: [] };
}

export interface DisposableArchiveCleanupPostcheck {
  readonly ok: boolean;
  readonly checkedAt: string;
  readonly targetRefAbsent: boolean;
  readonly primaryRef: string;
  readonly primaryRefOid: string | null;
  readonly source: DisposableArchiveCleanupSnapshot['source'];
  readonly recovered: DisposableArchiveCleanupSnapshot['recovered'];
  readonly archive: DisposableArchiveCleanupSnapshot['archive'];
  readonly sourceHead: string | null;
  readonly sourceHeadRef: string | null;
  readonly sourceClean: boolean;
  readonly sourceReceiptSha256: string | null;
  readonly sourceEvidenceSha256: string | null;
  readonly storeEntriesUnchanged: boolean;
  readonly bundleVerified: boolean;
  readonly snapshot: DisposableArchiveCleanupSnapshot;
  readonly snapshotSha256: string;
  readonly reasons: readonly string[];
}

function buildCleanupPostcheck(
  state: RegisteredCleanupFixture,
  record: CleanupAuthorizationRecord,
  checkedAt: string,
): DisposableArchiveCleanupPostcheck {
  const inspected = inspectRegisteredFixture(state);
  const snapshot = inspected.snapshot;
  const before = record.precheckSnapshot;
  const reasons: string[] = [];
  const addReason = (reason: string): void => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };
  if (!sameJson(snapshot.source, before.source)) addReason('post-source-drift');
  if (!sameJson(snapshot.recovered, before.recovered)) addReason('post-recovered-drift');
  if (!sameJson(snapshot.archive, before.archive)) addReason('post-archive-drift');
  const targetRefAbsent = snapshot.target.commit === null && snapshot.target.tree === null && snapshot.target.receiptBlob === null;
  if (!targetRefAbsent) addReason('target-ref-still-present');
  const primaryRefOid = gitValue(state.source, primaryRef);
  if (primaryRefOid !== record.binding.targetCommit) addReason('post-primary-ref-drift');
  if (!snapshot.source.clean || !snapshot.recovered.clean) addReason('post-state-dirty');
  if (!snapshot.archive.bundleVerified || !sameJson(snapshot.archive.storeEntries, before.archive.storeEntries)) addReason('post-archive-unverified');
  if (!snapshot.recovered.evidenceUntracked || !sameJson(snapshot.recovered, before.recovered)) addReason('post-recovered-drift');
  if (snapshot.inventory.readOnlyUnchanged !== true || snapshot.inventory.diagnostics !== 0 || snapshot.inventory.rejectedInputs !== 0) addReason('post-inventory-check-failed');
  return {
    ok: reasons.length === 0, checkedAt, targetRefAbsent, primaryRef, primaryRefOid, source: snapshot.source,
    recovered: snapshot.recovered, archive: snapshot.archive, sourceHead: snapshot.source.head,
    sourceHeadRef: snapshot.source.headRef, sourceClean: snapshot.source.clean,
    sourceReceiptSha256: snapshot.source.receiptSha256, sourceEvidenceSha256: snapshot.source.evidenceSha256,
    storeEntriesUnchanged: sameJson(snapshot.archive.storeEntries, before.archive.storeEntries),
    bundleVerified: snapshot.archive.bundleVerified, snapshot, snapshotSha256: inspected.snapshotSha256, reasons,
  };
}

function persistCleanupAudit(state: RegisteredCleanupFixture, attemptId: string, audit: Record<string, unknown>): boolean {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(attemptId)) return false;
  if (!registeredFixtureBoundaryValid(state)) return false;
  try {
    writeFileSync(join(state.root, auditPrefix + attemptId + '.json'), encode(audit), { flag: 'wx', mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

export interface DisposableArchiveCleanupResult {
  readonly mode: 'DISPOSABLE_FIXTURE_SINGLE_ITEM_CLEANUP';
  readonly attemptId: string;
  readonly ok: boolean;
  readonly result: 'EXECUTED' | 'DENIED';
  readonly deletions: 0 | 1;
  readonly deleted: DisposableArchiveCleanupItem | null;
  readonly reasons: readonly string[];
  readonly authorizationId: string | null;
  readonly audit: Record<string, unknown> | null;
  readonly auditSha256: string | null;
  readonly auditPersisted: boolean;
}

export function executeDisposableArchiveCleanup(
  fixture: DisposableArchiveRestoreFixture,
  authorization: DisposableArchiveCleanupAuthorization,
  now: string,
): DisposableArchiveCleanupResult {
  const attemptId = randomUUID();
  const negative = (message: string, audit: Record<string, unknown> | null = null, auditSha256: string | null = null, auditPersisted = false): DisposableArchiveCleanupResult => ({
    mode: cleanupMode, attemptId, ok: false, result: 'DENIED', deletions: 0, deleted: null, reasons: [message],
    authorizationId: null, audit, auditSha256, auditPersisted,
  });
  const state = typeof fixture === 'object' && fixture !== null ? cleanupFixtures.get(fixture) : undefined;
  if (state === undefined) return negative('unknown-fixture');
  if (!registeredFixtureBoundaryValid(state)) return negative('fixture-boundary-invalid');
  const candidate = authorization !== null && typeof authorization === 'object'
    ? cleanupAuthorizations.get(authorization) : undefined;
  let record: CleanupAuthorizationRecord | undefined;
  const reasons: string[] = [];
  if (candidate === undefined) reasons.push('invalid-or-unknown-authorization');
  else if (candidate.state !== state) reasons.push('foreign-fixture-authorization');
  else record = candidate;
  let inspection: CleanupInspection | null = null;
  let deleted: DisposableArchiveCleanupItem | null = null;
  let postcheck: DisposableArchiveCleanupPostcheck | null = null;
  if (record !== undefined) {
    if (record.consumed) reasons.push('authorization-consumed');
    else {
      record.consumed = true;
      record.consumedAt = now;
      inspection = inspectRegisteredFixture(state);
      const executionPreview = previewDisposableArchive(state.binding, inspection.current, record.review, now);
      reasons.push(...inspection.reasons, ...executionPreview.reasons);
      if (inspection.snapshotSha256 !== record.precheckSnapshotSha256) reasons.push('drift-since-authorization');
      if (executionPreview.proposal === null) reasons.push('preview-not-authorized');
      else {
        if (executionPreview.proposal.targetRef !== record.item.ref || executionPreview.proposal.targetCommit !== record.item.commit ||
            executionPreview.proposal.manifestSha256 !== record.binding.manifestSha256 ||
            executionPreview.proposal.inventorySha256 !== record.binding.inventorySha256 ||
            !sameJson(executionPreview.proposal, record.preview.proposal)) reasons.push('authorization-binding-mismatch');
      }
      if (record.item.kind !== 'git-ref' || record.item.ref !== targetRef || record.item.commit !== record.binding.targetCommit) {
        reasons.push('authorization-binding-mismatch');
      }
      if (uniqueReasons(reasons).length === 0) {
        const deletion = runFixtureGit(state.source, ['update-ref', '-d', targetRef, record.item.commit]);
        if (deletion.ok) deleted = record.item;
        else reasons.push('target-ref-delete-rejected');
      }
      if (deleted !== null) {
        postcheck = buildCleanupPostcheck(state, record, now);
        reasons.push(...postcheck.reasons);
      }
    }
  }
  const finalReasons = uniqueReasons(reasons);
  const deletionCount: 0 | 1 = deleted === null ? 0 : 1;
  let ok = deletionCount === 1 && postcheck?.ok === true && finalReasons.length === 0;
  const observed = inspection === null ? null : {
    evaluatedAt: now, snapshot: inspection.snapshot, snapshotSha256: inspection.snapshotSha256,
    current: inspection.current, reasons: [...inspection.reasons],
  };
  const audit: Record<string, unknown> = {
    schema: 'archive-cleanup-audit.v1',
    attemptId,
    mode: cleanupMode,
    fixtureId: state.fixtureId,
    scope: {
      fixtureId: state.fixtureId, itemKind: 'git-ref', targetRef, targetCommit: state.binding.targetCommit,
      binding: state.binding,
    },
    authorization: record === undefined ? null : record.authorization,
    precheck: record === undefined ? null : {
      checkedAt: record.issuedAt, snapshot: record.precheckSnapshot, snapshotSha256: record.precheckSnapshotSha256,
      review: record.review, preview: record.preview,
    },
    execution: {
      at: now, result: ok ? 'EXECUTED' : 'DENIED', deletions: deletionCount, deleted,
      reasons: finalReasons, observed,
    },
    postcheck,
  };
  let auditSha256 = digest(encode(audit));
  let auditPersisted = persistCleanupAudit(state, attemptId, audit);
  if (ok && !auditPersisted) {
    ok = false;
    finalReasons.push('audit-persistence-failed');
    const execution = audit.execution as Record<string, unknown>;
    execution.result = 'DENIED';
    execution.reasons = finalReasons;
    auditSha256 = digest(encode(audit));
  }
  return {
    mode: cleanupMode, attemptId, ok, result: ok ? 'EXECUTED' : 'DENIED', deletions: deletionCount, deleted,
    reasons: finalReasons, authorizationId: record?.id ?? null, audit, auditSha256, auditPersisted,
  };
}
