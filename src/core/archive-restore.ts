import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanArchiveInventory } from './archive-inventory.ts';

const targetRef = 'refs/heads/fixture-history';
const receiptPath = 'fixture-receipt.md';
const evidencePath = 'fixture-evidence.txt';
const fixedTime = '2026-04-04T00:00:00.000Z';
const fixtureScope = 'DISPOSABLE_PROJECT_FLOW_FIXTURE';
const oid = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const sha = /^[0-9a-f]{64}$/;

const digest = (data: string | Buffer): string => createHash('sha256').update(data).digest('hex');
const encode = (value: unknown): Buffer => Buffer.from(JSON.stringify(value, null, 2) + '\n');

function fixtureGit(cwd: string, args: string[]): string {
  // Every caller below uses one of the newly allocated fixture directories.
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
  if (output.error || output.status !== 0) throw new Error('Disposably scoped Git fixture operation failed: ' + args[0]);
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

/**
 * Creates a brand-new private fixture under the process's temporary directory.
 * Does not accept a repository, an existing destination, a command, or user bytes.
 * No removal or cleanup operation exists in this module.
 */
export function rehearseDisposableArchiveRestore() {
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
  return { root, source, store, recoveredRoot, binding };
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
