import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = fileURLToPath(new URL('../scripts/archive-inventory.mjs', import.meta.url));

function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function blobOid(data: string | Buffer): string {
  const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
  return createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex');
}

function fixtureGitEnv(home: string): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '/usr/bin:/bin:/usr/local/bin',
    TMPDIR: process.env.TMPDIR ?? tmpdir(),
    HOME: home,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ATTR_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_PAGER: 'cat',
    LC_ALL: 'C',
    LANG: 'C',
  };
}

interface Fixture {
  base: string;
  root: string;
  home: string;
  git: (cwd: string, args: string[]) => string;
  cleanup: () => void;
}

function makeFixture(): Fixture {
  const baseRaw = mkdtempSync(join(tmpdir(), 'flow-archive-inv-'));
  const base = realpathSync(baseRaw);
  const home = join(base, 'home');
  mkdirSync(home, { recursive: true });
  const root = join(base, 'repo');
  mkdirSync(root, { recursive: true });
  const git = (cwd: string, args: string[]): string => {
    const result = spawnSync('git', ['-C', cwd, ...args], {
      env: fixtureGitEnv(home),
      encoding: 'utf8',
    });
    assert.equal(
      result.status,
      0,
      `git ${args.join(' ')} failed: ${result.stderr || result.stdout}`,
    );
    return result.stdout;
  };
  writeFileSync(join(root, '.gitignore'), '.worktrees/\n.inventory/\n', 'utf8');
  writeFileSync(join(root, 'README.md'), 'base\n', 'utf8');
  git(root, ['init', '-b', 'main']);
  git(root, ['config', 'user.name', 'fixture']);
  git(root, ['config', 'user.email', 'fixture@example.invalid']);
  git(root, ['add', '.gitignore', 'README.md']);
  git(root, ['commit', '-m', 'base']);
  return {
    base,
    root: realpathSync(root),
    home,
    git,
    cleanup: () => {
      // Only the freshly created mkdtemp fixture directory is removed.
      const realBase = realpathSync(base);
      assert.ok(realBase.startsWith(realpathSync(tmpdir())));
      rmSync(realBase, { recursive: true, force: true });
    },
  };
}

interface BaseBranches {
  uniqueOid: string;
}

function makeBranches(fixture: Fixture): BaseBranches {
  const { root, git } = fixture;
  writeFileSync(join(root, 'merged.txt'), 'merged\n', 'utf8');
  git(root, ['checkout', '-b', 'feature/merged']);
  git(root, ['add', 'merged.txt']);
  git(root, ['commit', '-m', 'merged change']);
  git(root, ['checkout', 'main']);
  git(root, ['merge', '--no-ff', '-m', 'merge feature/merged', 'feature/merged']);
  git(root, ['checkout', '-b', 'feature/unique']);
  writeFileSync(join(root, 'unique.txt'), 'unique\n', 'utf8');
  git(root, ['add', 'unique.txt']);
  git(root, ['commit', '-m', 'unique commit']);
  const uniqueOid = git(root, ['rev-parse', 'HEAD']).trim();
  git(root, ['checkout', 'main']);
  return { uniqueOid };
}

function addWorktree(fixture: Fixture, name: string, branch: string, startPoint: string): string {
  const path = join(fixture.root, '.worktrees', name);
  fixture.git(fixture.root, ['worktree', 'add', '-b', branch, path, startPoint]);
  return realpathSync(path);
}

function writeArtifact(fixture: Fixture, name: string, content: string): { path: string; sha256: string; size: number } {
  const dir = join(fixture.root, '.inventory', 'artifacts');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, name);
  writeFileSync(path, content, 'utf8');
  const buffer = Buffer.from(content, 'utf8');
  return { path, sha256: sha256(buffer), size: buffer.length };
}

function writeSessions(fixture: Fixture, sessions: unknown[]): string {
  const dir = join(fixture.root, '.inventory');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'sessions.json');
  writeFileSync(path, `${JSON.stringify({ schema: 'archive-inventory-sessions.v1', sessions }, null, 2)}\n`, 'utf8');
  return path;
}

function writeLedger(fixture: Fixture, references: unknown[]): string {
  const dir = join(fixture.root, '.inventory');
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'ledger.json');
  writeFileSync(path, `${JSON.stringify({ schema: 'archive-inventory-ledger.v1', references }, null, 2)}\n`, 'utf8');
  return path;
}

function runCli(args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH ?? '/usr/bin:/bin:/usr/local/bin',
      TMPDIR: process.env.TMPDIR ?? tmpdir(),
    },
  });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

interface ReportLike {
  schema: string;
  schemaVersion: number;
  readOnly: boolean;
  noDeletionRecommendation: boolean;
  destructiveActions: unknown[];
  guards: {
    readOnly: boolean;
    fileWrites: boolean;
    gitMutations: boolean;
    followsSymlinks: boolean;
    deletionRecommended: boolean;
  };
  branches: Array<{
    name: string;
    tipOid: string;
    merged: boolean;
    mergedInto: string | null;
    uniqueCommitOids: string[];
    classification: string;
    externalEvidencePresent: boolean;
    externalEvidenceIds: string[];
    reasons: Array<{ code: string; detail: string }>;
  }>;
  mergedBranches: Array<{ branch: string; tipOid: string; mergedInto: string }>;
  worktrees: Array<{
    path: string;
    branch: string | null;
    classification: string;
    ownerConfirmed: boolean;
    externalEvidencePresent: boolean;
    externalEvidenceIds: string[];
    inUse: boolean;
    activeSessionIds: string[];
    dirty: boolean;
    untrackedCount: number;
    reasons: Array<{ code: string; detail: string }>;
  }>;
  uniqueCommits: Array<{
    oid: string;
    branches: string[];
    detachedSources: Array<{ worktree: string; head: string }>;
    subject: string | null;
    classification: string;
    reasons: Array<{ code: string; detail: string }>;
  }>;
  untrackedEvidence: Array<{
    worktree: string;
    path: string;
    size: number | null;
    sha256: string | null;
    gitBlobOid: string | null;
    classification: string;
    reasons: Array<{ code: string; detail: string }>;
  }>;
  inUseResources: Array<{
    sessionId: string;
    owner: string | null;
    state: string;
    worktree: string | null;
    targetInsideExplicitRoot: boolean;
    classification: string;
    reasons: Array<{ code: string; detail: string }>;
  }>;
  externalLedgerReferences: Array<{
    referenceId: string;
    targetWorktree: string | null;
    targetBranch: string | null;
    artifact: string | null;
    artifactSha256: string | null;
    usableExternalEvidence: boolean;
    classification: string;
    reasons: Array<{ code: string; detail: string }>;
  }>;
  items: Array<{ id: string; kind: string; classification: string; oid: string | null; reasons: Array<{ code: string; detail: string }> }>;
  summary: {
    total: number;
    byClassification: Record<string, number>;
    byKind: Record<string, Record<string, number>>;
  };
  readOnlyCheck: {
    unchanged: boolean;
    checks: Array<{ kind: string; target: string; beforeSha256: string; afterSha256: string; equal: boolean }>;
    diffs: unknown[];
    beforeSnapshotSha256: string;
    afterSnapshotSha256: string;
  };
  diagnostics: Array<{ code: string; message: string }>;
  rejectedInputs: Array<{ kind: string; input: string; code: string; detail: string }>;
}

function expectReason(entry: { reasons: Array<{ code: string; detail: string }> }, code: string): void {
  assert.ok(
    entry.reasons.some((item) => item.code === code),
    `expected reason ${code}, got ${entry.reasons.map((item) => item.code).join(', ')}`,
  );
}

function externalState(
  fixture: Fixture,
  worktreePaths: string[],
): {
  refs: string;
  worktreeList: string;
  indexes: Record<string, string>;
  worktreeHeads: Record<string, string>;
  worktreeStatuses: Record<string, string>;
} {
  const refs = fixture.git(fixture.root, [
    'for-each-ref',
    '--format=%(refname)%00%(objectname)%00%(objecttype)',
  ]);
  const worktreeList = fixture.git(fixture.root, ['worktree', 'list', '--porcelain']);
  const indexes: Record<string, string> = {};
  const worktreeHeads: Record<string, string> = {};
  const worktreeStatuses: Record<string, string> = {};
  for (const path of worktreePaths) {
    const gitPath = fixture.git(path, ['rev-parse', '--path-format=absolute', '--git-path', 'index']).trim();
    indexes[path] = existsSync(gitPath) ? sha256(readFileSync(gitPath)) : 'missing';
    worktreeHeads[path] = fixture.git(path, ['rev-parse', '--verify', 'HEAD']).trim();
    worktreeStatuses[path] = fixture.git(path, [
      '--no-optional-locks', 'status',
      '--porcelain=v1',
      '-z',
      '--untracked-files=all',
      '--ignored=no',
    ]);
  }
  return { refs, worktreeList, indexes, worktreeHeads, worktreeStatuses };
}

function buildPositiveFixture(fixture: Fixture): {
  uniqueOid: string;
  wtMerged: string;
  wtActive: string;
  wtDirty: string;
  sessions: string;
  ledger: string;
  untrackedContent: string;
  untrackedPath: string;
  artifactHashes: Record<string, string>;
} {
  const { uniqueOid } = makeBranches(fixture);
  const wtMerged = addWorktree(fixture, 'wt-merged', 'archive/merged', 'main');
  const wtActive = addWorktree(fixture, 'wt-active', 'wip/active', 'main');
  const wtDirty = addWorktree(fixture, 'wt-dirty', 'wip/dirty', 'feature/unique');
  const untrackedContent = 'untracked evidence\n';
  writeFileSync(join(wtDirty, 'evidence.txt'), untrackedContent, 'utf8');
  const untrackedPath = join(wtDirty, 'evidence.txt');

  const artifactMerged = writeArtifact(fixture, 'wt-merged.md', 'archive evidence for wt-merged\n');
  const artifactBranchMerged = writeArtifact(fixture, 'branch-merged.md', 'archive evidence for feature/merged\n');
  const artifactBranchUnique = writeArtifact(fixture, 'branch-unique.md', 'archive evidence for feature/unique\n');

  const sessions = writeSessions(fixture, [
    { id: 'sess-active', owner: 'alice', worktree: '.worktrees/wt-active', state: 'active' },
  ]);
  const ledger = writeLedger(fixture, [
    {
      id: 'L-wt-merged',
      worktree: '.worktrees/wt-merged',
      branch: 'archive/merged',
      repository: '.',
      commit: fixture.git(fixture.root, ['rev-parse', 'refs/heads/archive/merged']).trim(),
      owner: 'alice',
      ownerConfirmed: true,
      artifact: 'artifacts/wt-merged.md',
      sha256: artifactMerged.sha256,
      reference: 'ledger://archive/wt-merged',
    },
    {
      id: 'L-branch-merged',
      branch: 'feature/merged',
      repository: '.',
      commit: fixture.git(fixture.root, ['rev-parse', 'refs/heads/feature/merged']).trim(),
      owner: 'alice',
      ownerConfirmed: true,
      artifact: 'artifacts/branch-merged.md',
      sha256: artifactBranchMerged.sha256,
      reference: 'ledger://archive/feature-merged',
    },
    {
      id: 'L-branch-unique',
      branch: 'feature/unique',
      repository: '.',
      commit: fixture.git(fixture.root, ['rev-parse', 'refs/heads/feature/unique']).trim(),
      owner: 'alice',
      ownerConfirmed: true,
      artifact: 'artifacts/branch-unique.md',
      sha256: artifactBranchUnique.sha256,
      reference: 'ledger://archive/feature-unique',
    },
  ]);
  return {
    uniqueOid,
    wtMerged,
    wtActive,
    wtDirty,
    sessions,
    ledger,
    untrackedContent,
    untrackedPath,
    artifactHashes: {
      'wt-merged.md': artifactMerged.sha256,
      'branch-merged.md': artifactBranchMerged.sha256,
      'branch-unique.md': artifactBranchUnique.sha256,
    },
  };
}

test('C1 positive: multi-worktree CLI reports unique commits, merged branches, untracked originals, in-use resources and OIDs', (t) => {
  const fixture = makeFixture();
  t.after(() => fixture.cleanup());
  const positive = buildPositiveFixture(fixture);
  const before = externalState(fixture, [fixture.root, positive.wtMerged, positive.wtActive, positive.wtDirty]);

  const result = runCli([
    `--root=${fixture.root}`,
    `--sessions=${positive.sessions}`,
    `--ledger=${positive.ledger}`,
    '--as-of=2026-12-18T00:00:00.000Z',
    '--json',
  ]);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout) as ReportLike;
  assert.equal(report.schema, 'archive-inventory.v1');
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.readOnly, true);
  assert.equal(report.noDeletionRecommendation, true);
  assert.deepEqual(report.destructiveActions, []);
  assert.equal(report.guards.fileWrites, false);
  assert.equal(report.guards.gitMutations, false);
  assert.equal(report.guards.followsSymlinks, false);
  assert.equal(report.guards.deletionRecommended, false);

  const mainBranch = report.branches.find((branch) => branch.name === 'main');
  assert.ok(mainBranch);
  assert.equal(mainBranch.classification, 'keep');
  expectReason(mainBranch, 'primary-branch');
  assert.equal(mainBranch.merged, true);

  const mergedBranch = report.branches.find((branch) => branch.name === 'feature/merged');
  assert.ok(mergedBranch);
  assert.equal(mergedBranch.merged, true);
  assert.equal(mergedBranch.mergedInto, 'main');
  assert.equal(mergedBranch.classification, 'pending-archive');
  assert.equal(mergedBranch.externalEvidencePresent, true);
  assert.ok(mergedBranch.externalEvidenceIds.some((id) => id.includes('L-branch-merged')));

  const archiveBranch = report.branches.find((branch) => branch.name === 'archive/merged');
  assert.ok(archiveBranch);
  assert.equal(archiveBranch.classification, 'pending-archive');
  assert.equal(archiveBranch.merged, true);

  const uniqueBranch = report.branches.find((branch) => branch.name === 'feature/unique');
  assert.ok(uniqueBranch);
  assert.equal(uniqueBranch.merged, false);
  assert.equal(uniqueBranch.classification, 'keep');
  assert.ok(uniqueBranch.uniqueCommitOids.includes(positive.uniqueOid));
  expectReason(uniqueBranch, 'unique-commits');

  const uniqueCommit = report.uniqueCommits.find((commit) => commit.oid === positive.uniqueOid);
  assert.ok(uniqueCommit);
  assert.equal(uniqueCommit.subject, 'unique commit');
  assert.ok(uniqueCommit.branches.includes('feature/unique'));
  assert.ok(uniqueCommit.branches.includes('wip/dirty'));
  assert.equal(uniqueCommit.classification, 'keep');
  expectReason(uniqueCommit, 'unique-commit-preserve');

  assert.ok(report.mergedBranches.some((item) => item.branch === 'feature/merged' && item.tipOid.length === 40));
  assert.ok(report.mergedBranches.some((item) => item.branch === 'archive/merged'));

  const mainWorktree = report.worktrees.find((worktree) => worktree.path === fixture.root);
  assert.ok(mainWorktree);
  assert.equal(mainWorktree.classification, 'keep');
  expectReason(mainWorktree, 'primary-worktree');

  const wtMerged = report.worktrees.find((worktree) => worktree.path === positive.wtMerged);
  assert.ok(wtMerged);
  assert.equal(wtMerged.branch, 'archive/merged');
  assert.equal(wtMerged.classification, 'pending-archive');
  assert.equal(wtMerged.ownerConfirmed, true);
  assert.equal(wtMerged.externalEvidencePresent, true);
  assert.ok(wtMerged.externalEvidenceIds.some((id) => id.includes('L-wt-merged')));
  expectReason(wtMerged, 'merged-clean-confirmed-external-evidence');

  const wtActive = report.worktrees.find((worktree) => worktree.path === positive.wtActive);
  assert.ok(wtActive);
  assert.equal(wtActive.classification, 'keep');
  assert.equal(wtActive.inUse, true);
  assert.deepEqual(wtActive.activeSessionIds, ['sess-active']);
  expectReason(wtActive, 'in-use-session');

  const wtDirty = report.worktrees.find((worktree) => worktree.path === positive.wtDirty);
  assert.ok(wtDirty);
  assert.equal(wtDirty.classification, 'manual-review');
  assert.equal(wtDirty.dirty, true);
  assert.equal(wtDirty.untrackedCount, 1);
  expectReason(wtDirty, 'dirty-worktree');

  const evidence = report.untrackedEvidence.find((entry) => entry.path === 'evidence.txt');
  assert.ok(evidence);
  assert.equal(evidence.worktree, '.worktrees/wt-dirty');
  assert.equal(evidence.size, Buffer.byteLength(positive.untrackedContent));
  assert.equal(evidence.sha256, sha256(positive.untrackedContent));
  assert.equal(evidence.gitBlobOid, blobOid(positive.untrackedContent));
  assert.equal(evidence.classification, 'keep');
  expectReason(evidence, 'untracked-original-preserve');

  const resource = report.inUseResources.find((entry) => entry.sessionId === 'sess-active');
  assert.ok(resource);
  assert.equal(resource.owner, 'alice');
  assert.equal(resource.state, 'active');
  assert.equal(resource.worktree, '.worktrees/wt-active');
  assert.equal(resource.targetInsideExplicitRoot, true);
  assert.equal(resource.classification, 'keep');
  expectReason(resource, 'in-use-session');

  const ledgerMerged = report.externalLedgerReferences.find((entry) => entry.referenceId === 'L-wt-merged');
  assert.ok(ledgerMerged);
  assert.equal(ledgerMerged.targetWorktree, '.worktrees/wt-merged');
  assert.equal(ledgerMerged.targetBranch, 'archive/merged');
  assert.equal(ledgerMerged.artifact, 'artifacts/wt-merged.md');
  assert.equal(ledgerMerged.artifactSha256, positive.artifactHashes['wt-merged.md']);
  assert.equal(ledgerMerged.usableExternalEvidence, true);
  assert.equal(ledgerMerged.classification, 'keep');
  expectReason(ledgerMerged, 'external-ledger-reference');

  assert.equal(report.summary.total, report.items.length);
  assert.equal(
    report.summary.byClassification.keep +
      report.summary.byClassification['pending-archive'] +
      report.summary.byClassification['manual-review'],
    report.items.length,
  );
  assert.ok(report.summary.byClassification['pending-archive'] >= 2);

  assert.equal(report.readOnlyCheck.unchanged, true);
  assert.equal(report.readOnlyCheck.diffs.length, 0);
  assert.ok(report.readOnlyCheck.checks.length >= 4);
  assert.ok(report.readOnlyCheck.checks.every((check) => check.equal && check.beforeSha256 === check.afterSha256));
  assert.equal(report.readOnlyCheck.beforeSnapshotSha256, report.readOnlyCheck.afterSnapshotSha256);

  const after = externalState(fixture, [fixture.root, positive.wtMerged, positive.wtActive, positive.wtDirty]);
  assert.deepEqual(after, before);

  const human = runCli([
    `--root=${fixture.root}`,
    `--sessions=${positive.sessions}`,
    `--ledger=${positive.ledger}`,
    '--as-of=2026-12-18T00:00:00.000Z',
  ]);
  assert.equal(human.status, 0);
  assert.match(human.stdout, /archive-inventory\.v1/);
  assert.match(human.stdout, new RegExp(positive.uniqueOid));
  assert.match(human.stdout, /sess-active/);
  assert.match(human.stdout, /untracked-original-preserve/);
  assert.match(human.stdout, /read-only check: unchanged=yes/);
  assert.equal(human.stderr, '');
});

test('C2 negative: unconfirmed owner, missing external evidence, dirty tree and path escape are manual-review and never deletion advice', (t) => {
  const fixture = makeFixture();
  t.after(() => fixture.cleanup());
  const { uniqueOid } = makeBranches(fixture);
  const wtMerged = addWorktree(fixture, 'wt-merged', 'archive/merged', 'main');
  const wtNouser = addWorktree(fixture, 'wt-nouser', 'archive/nouser', 'main');
  const wtNoevidence = addWorktree(fixture, 'wt-noevidence', 'archive/noevidence', 'main');
  const wtDirty = addWorktree(fixture, 'wt-dirty', 'wip/dirty', 'feature/unique');
  writeFileSync(join(wtDirty, 'evidence.txt'), 'dirty evidence\n', 'utf8');
  writeFileSync(join(wtDirty, 'README.md'), 'dirty tracked change\n', 'utf8');

  const outside = join(fixture.base, 'outside.txt');
  writeFileSync(outside, 'outside file must not be read or changed\n', 'utf8');
  const outsideSha = sha256(readFileSync(outside));
  symlinkSync(outside, join(wtDirty, 'escape-link'));

  const artifactMerged = writeArtifact(fixture, 'wt-merged.md', 'merged archive evidence\n');
  const sessions = writeSessions(fixture, [
    { id: 'sess-escape', owner: 'eve', worktree: '../../outside.txt', state: 'active' },
  ]);
  const ledger = writeLedger(fixture, [
    {
      id: 'L-wt-merged',
      worktree: '.worktrees/wt-merged',
      branch: 'archive/merged',
      repository: '.',
      commit: fixture.git(fixture.root, ['rev-parse', 'refs/heads/archive/merged']).trim(),
      owner: 'alice',
      ownerConfirmed: true,
      artifact: 'artifacts/wt-merged.md',
      sha256: artifactMerged.sha256,
    },
    {
      id: 'L-noevidence',
      worktree: '.worktrees/wt-noevidence',
      branch: 'archive/noevidence',
      repository: '.',
      commit: fixture.git(fixture.root, ['rev-parse', 'refs/heads/archive/noevidence']).trim(),
      owner: 'bob',
      ownerConfirmed: true,
      artifact: 'artifacts/does-not-exist.md',
      sha256: sha256('missing'),
    },
  ]);

  const worktreePaths = [fixture.root, wtMerged, wtNouser, wtNoevidence, wtDirty];
  const before = externalState(fixture, worktreePaths);
  const result = runCli([
    `--root=${fixture.root}`,
    `--sessions=${sessions}`,
    `--ledger=${ledger}`,
    '--as-of=2026-12-18T00:00:00.000Z',
    '--json',
  ]);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const report = JSON.parse(result.stdout) as ReportLike;
  assert.equal(report.noDeletionRecommendation, true);
  assert.equal(report.guards.deletionRecommended, false);
  assert.equal(report.readOnlyCheck.unchanged, true);
  assert.ok(report.items.every((item) => ['keep', 'pending-archive', 'manual-review'].includes(item.classification)));

  const nouser = report.worktrees.find((worktree) => worktree.path === wtNouser);
  assert.ok(nouser);
  assert.equal(nouser.classification, 'manual-review');
  assert.equal(nouser.ownerConfirmed, false);
  expectReason(nouser, 'owner-unconfirmed');
  const nouserBranch = report.branches.find((branch) => branch.name === 'archive/nouser');
  assert.ok(nouserBranch);
  assert.equal(nouserBranch.classification, 'manual-review');
  expectReason(nouserBranch, 'owner-unconfirmed');

  const noevidence = report.worktrees.find((worktree) => worktree.path === wtNoevidence);
  assert.ok(noevidence);
  assert.equal(noevidence.classification, 'manual-review');
  assert.equal(noevidence.ownerConfirmed, true);
  assert.equal(noevidence.externalEvidencePresent, false);
  expectReason(noevidence, 'external-evidence-missing');
  const noevidenceRef = report.externalLedgerReferences.find((entry) => entry.referenceId === 'L-noevidence');
  assert.ok(noevidenceRef);
  assert.equal(noevidenceRef.usableExternalEvidence, false);
  assert.equal(noevidenceRef.classification, 'manual-review');
  expectReason(noevidenceRef, 'external-evidence-missing');

  const dirty = report.worktrees.find((worktree) => worktree.path === wtDirty);
  assert.ok(dirty);
  assert.equal(dirty.classification, 'manual-review');
  assert.equal(dirty.dirty, true);
  expectReason(dirty, 'dirty-worktree');
  const dirtyBranch = report.branches.find((branch) => branch.name === 'wip/dirty');
  assert.ok(dirtyBranch);
  assert.equal(dirtyBranch.classification, 'manual-review');
  expectReason(dirtyBranch, 'associated-worktree-dirty');
  const dirtyUntracked = report.untrackedEvidence.find((entry) => entry.path === 'evidence.txt');
  assert.ok(dirtyUntracked);
  assert.equal(dirtyUntracked.classification, 'keep');
  const escaped = report.untrackedEvidence.find((entry) => entry.path === 'escape-link');
  assert.ok(escaped);
  assert.equal(escaped.classification, 'manual-review');
  assert.equal(escaped.sha256, null);
  assert.equal(escaped.gitBlobOid, null);
  expectReason(escaped, 'path-escape');

  const escapeResource = report.inUseResources.find((entry) => entry.sessionId === 'sess-escape');
  assert.ok(escapeResource);
  assert.equal(escapeResource.classification, 'manual-review');
  assert.equal(escapeResource.targetInsideExplicitRoot, false);
  expectReason(escapeResource, 'path-escape');

  const merged = report.worktrees.find((worktree) => worktree.path === wtMerged);
  assert.ok(merged);
  assert.equal(merged.classification, 'pending-archive');
  assert.ok(report.uniqueCommits.some((commit) => commit.oid === uniqueOid));
  assert.equal(sha256(readFileSync(outside)), outsideSha);

  const after = externalState(fixture, worktreePaths);
  assert.deepEqual(after, before);
});

test('C2 path escape inputs: ledger/artifact outside explicit roots are rejected without reading and stay manual-review', (t) => {
  const fixture = makeFixture();
  t.after(() => fixture.cleanup());
  makeBranches(fixture);
  const wtMerged = addWorktree(fixture, 'wt-merged', 'archive/merged', 'main');
  const artifactMerged = writeArtifact(fixture, 'wt-merged.md', 'in-root evidence\n');
  const outsideArtifact = join(fixture.base, 'outside-artifact.txt');
  writeFileSync(outsideArtifact, 'outside artifact must not be hashed\n', 'utf8');
  const outsideArtifactSha = sha256(readFileSync(outsideArtifact));

  const ledger = writeLedger(fixture, [
    {
      id: 'L-artifact-escape',
      worktree: '.worktrees/wt-merged',
      branch: 'archive/merged',
      repository: '.',
      commit: fixture.git(fixture.root, ['rev-parse', 'refs/heads/archive/merged']).trim(),
      owner: 'alice',
      ownerConfirmed: true,
      artifact: '../../outside-artifact.txt',
      sha256: outsideArtifactSha,
    },
    {
      id: 'L-target-escape',
      worktree: '../../outside-artifact.txt',
      owner: 'alice',
      ownerConfirmed: true,
      artifact: 'artifacts/wt-merged.md',
      sha256: artifactMerged.sha256,
    },
  ]);
  const result = runCli([`--root=${fixture.root}`, `--ledger=${ledger}`, '--json']);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const report = JSON.parse(result.stdout) as ReportLike;
  assert.equal(report.readOnlyCheck.unchanged, true);

  const artifactEscape = report.externalLedgerReferences.find((entry) => entry.referenceId === 'L-artifact-escape');
  assert.ok(artifactEscape);
  assert.equal(artifactEscape.usableExternalEvidence, false);
  assert.equal(artifactEscape.artifactSha256, null);
  assert.equal(artifactEscape.classification, 'manual-review');
  expectReason(artifactEscape, 'path-escape');
  assert.ok(report.rejectedInputs.some((item) => item.kind === 'artifact' && item.code === 'path-escape'));

  const targetEscape = report.externalLedgerReferences.find((entry) => entry.referenceId === 'L-target-escape');
  assert.ok(targetEscape);
  assert.equal(targetEscape.usableExternalEvidence, false);
  assert.equal(targetEscape.classification, 'manual-review');
  expectReason(targetEscape, 'path-escape');

  const merged = report.worktrees.find((worktree) => worktree.path === wtMerged);
  assert.ok(merged);
  // Only escaped references exist for this worktree, so it must stay manual-review.
  assert.equal(merged.classification, 'manual-review');
  assert.equal(merged.externalEvidencePresent, false);
  expectReason(merged, 'external-evidence-missing');
  assert.equal(
    report.externalLedgerReferences.filter((entry) => entry.usableExternalEvidence).length,
    0,
  );
  assert.equal(sha256(readFileSync(outsideArtifact)), outsideArtifactSha);

  // A ledger input file itself outside the explicit root is rejected and never parsed.
  const outsideLedger = join(fixture.base, 'outside-ledger.json');
  writeFileSync(outsideLedger, '{"references":[{"id":"SHOULD_NOT_BE_READ"}]}\n', 'utf8');
  const outsideLedgerSha = sha256(readFileSync(outsideLedger));
  const outsideResult = runCli([`--root=${fixture.root}`, `--ledger=${outsideLedger}`, '--json']);
  assert.equal(outsideResult.status, 0, outsideResult.stderr || outsideResult.stdout);
  const outsideReport = JSON.parse(outsideResult.stdout) as ReportLike;
  assert.ok(
    outsideReport.rejectedInputs.some(
      (item) => item.kind === 'ledger' && item.code === 'path-escape' && item.input === outsideLedger,
    ),
  );
  assert.equal(
    outsideReport.externalLedgerReferences.some((entry) => entry.referenceId === 'SHOULD_NOT_BE_READ'),
    false,
  );
  const outsideMerged = outsideReport.worktrees.find((worktree) => worktree.path === wtMerged);
  assert.ok(outsideMerged);
  assert.equal(outsideMerged.classification, 'manual-review');
  expectReason(outsideMerged, 'owner-unconfirmed');
  assert.equal(sha256(readFileSync(outsideLedger)), outsideLedgerSha);
});

test('read-only output guards: write-like CLI flags exit 2 without touching files or git state', (t) => {
  const fixture = makeFixture();
  t.after(() => fixture.cleanup());
  const positive = buildPositiveFixture(fixture);
  const worktreePaths = [fixture.root, positive.wtMerged, positive.wtActive, positive.wtDirty];
  const before = externalState(fixture, worktreePaths);
  const rootEntriesBefore = fixture.git(fixture.root, ['status', '--porcelain=v1', '--untracked-files=all']);

  const guardFlags = [
    `--out=${join(fixture.root, 'should-not-exist.json')}`,
    '--write',
    '--fix',
    '--prune',
    '--delete',
  ];
  for (const flag of guardFlags) {
    const result = runCli([`--root=${fixture.root}`, flag, '--json']);
    assert.equal(result.status, 2, `flag ${flag} must exit 2`);
    const error = JSON.parse(result.stdout) as { schemaVersion: number; ok: boolean; error: { code: string; message: string } };
    assert.equal(error.schemaVersion, 1);
    assert.equal(error.ok, false);
    assert.equal(error.error.code, 'usage');
    assert.match(error.error.message, /unknown option/);
    assert.equal(result.stderr, '');
  }
  assert.equal(existsSync(join(fixture.root, 'should-not-exist.json')), false);

  const missingRoot = runCli(['--json']);
  assert.equal(missingRoot.status, 2);
  const missingError = JSON.parse(missingRoot.stdout) as { ok: boolean; error: { code: string } };
  assert.equal(missingError.ok, false);
  assert.equal(missingError.error.code, 'usage');

  const notGit = join(fixture.base, 'not-git');
  mkdirSync(notGit, { recursive: true });
  // tmpdir may live under a parent git repository in sandboxed test environments; break discovery.
  writeFileSync(join(notGit, '.git'), 'gitdir: /nonexistent/invalid-gitdir\n', 'utf8');
  const badRoot = runCli([`--root=${notGit}`, '--json']);
  assert.equal(badRoot.status, 2);
  const badError = JSON.parse(badRoot.stdout) as { ok: boolean; error: { code: string; message: string } };
  assert.equal(badError.ok, false);
  assert.equal(badError.error.code, 'not-git-worktree');
  assert.doesNotMatch(badRoot.stdout, /\n\s+at /);

  const after = externalState(fixture, worktreePaths);
  assert.deepEqual(after, before);
  assert.equal(
    fixture.git(fixture.root, ['status', '--porcelain=v1', '--untracked-files=all']),
    rootEntriesBefore,
  );
});

test('D3 repair: unknown session evidence leaves attributable resources for review', (t) => {
  const f = makeFixture();
  t.after(f.cleanup);
  const tree = addWorktree(f, 'history', 'history', 'main');
  const artifact = writeArtifact(f, 'receipt.md', 'fixture receipt\n');
  const ledger = writeLedger(f, [{
    worktree: '.worktrees/history', branch: 'history', repository: '.',
    commit: f.git(tree, ['rev-parse', 'HEAD']).trim(), owner: 'fixture', ownerConfirmed: true,
    artifact: 'artifacts/receipt.md', sha256: artifact.sha256,
  }]);
  const malformed = join(f.root, '.inventory', 'malformed.json');
  writeFileSync(malformed, '{', 'utf8');
  const unknown = writeSessions(f, [{ id: 'unknown-fixture', worktree: '.worktrees/history', state: 'unknown' }]);
  const before = externalState(f, [f.root, tree]);
  for (const args of [[], ['--sessions=' + join(f.root, '.inventory', 'nonexistent.json')], ['--sessions=' + malformed], ['--sessions=' + unknown]]) {
    const run = runCli(['--root=' + f.root, '--ledger=' + ledger, '--json', ...args]);
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout) as ReportLike;
    const branch = report.branches.find((b) => b.name === 'history');
    const worktree = report.worktrees.find((w) => w.path === tree);
    assert.ok(branch && worktree);
    for (const entry of [branch, worktree]) {
      assert.equal(entry.classification, 'manual-review', args.join(' '));
      expectReason(entry, 'session-state-unknown');
    }
    assert.deepEqual(report.destructiveActions, []);
    assert.equal(report.readOnlyCheck.unchanged, true);
    assert.deepEqual(externalState(f, [f.root, tree]), before);
  }
});

test('D3 repair: digest, resource, repository and OID bind evidence; locked checkout protects its branch', (t) => {
  const f = makeFixture();
  const second = makeFixture();
  t.after(f.cleanup);
  t.after(second.cleanup);
  const tree = addWorktree(f, 'history', 'history', 'main');
  const other = addWorktree(second, 'history', 'history', 'main');
  const artifact = writeArtifact(f, 'receipt.md', 'fixture receipt\n');
  const sessions = writeSessions(f, []);
  const exact = {
    worktree: '.worktrees/history', branch: 'history', repository: '.',
    commit: f.git(tree, ['rev-parse', 'HEAD']).trim(), owner: 'fixture', ownerConfirmed: true,
    artifact: 'artifacts/receipt.md', sha256: artifact.sha256,
  };
  const inputs = [
    { ...exact, sha256: undefined }, { ...exact, sha256: 'f'.repeat(64) },
    { ...exact, commit: undefined }, { ...exact, commit: '0'.repeat(40) },
    { ...exact, branch: 'nonexistent' }, { ...exact, repository: second.root },
    { ...exact, repository: undefined, worktree: undefined }, exact,
  ];
  for (const record of inputs) {
    const ledger = writeLedger(f, [record]);
    const before = externalState(f, [f.root, tree]);
    const otherBefore = externalState(second, [second.root, other]);
    const run = runCli(['--root=' + f.root, '--root=' + second.root, '--sessions=' + sessions, '--ledger=' + ledger, '--json']);
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout) as ReportLike;
    const own = report.worktrees.find((w) => w.path === tree);
    assert.equal(own?.classification, record === exact ? 'pending-archive' : 'manual-review');
    assert.equal(report.worktrees.find((w) => w.path === other)?.classification, 'manual-review');
    assert.equal(report.branches.filter((b) => b.name === 'history' && b.classification === 'pending-archive').length, record === exact ? 1 : 0);
    assert.equal(report.externalLedgerReferences[0]?.usableExternalEvidence, record === exact);
    assert.equal(report.readOnlyCheck.unchanged, true);
    assert.deepEqual(report.destructiveActions, []);
    assert.deepEqual(externalState(f, [f.root, tree]), before);
    assert.deepEqual(externalState(second, [second.root, other]), otherBefore);
  }
  f.git(f.root, ['worktree', 'lock', '--reason', 'fixture retention', tree]);
  const ledger = writeLedger(f, [exact]);
  const before = externalState(f, [f.root, tree]);
  const run = runCli(['--root=' + f.root, '--sessions=' + sessions, '--ledger=' + ledger, '--json']);
  assert.equal(run.status, 0, run.stderr);
  const report = JSON.parse(run.stdout) as ReportLike;
  const branch = report.branches.find((b) => b.name === 'history');
  assert.ok(branch);
  assert.equal(branch.classification, 'keep');
  expectReason(branch, 'associated-worktree-locked');
  assert.equal(report.worktrees.find((w) => w.path === tree)?.classification, 'keep');
  assert.deepEqual(report.destructiveActions, []);
  assert.deepEqual(externalState(f, [f.root, tree]), before);
});

test('D3 repair: detached-only ancestor coverage retains all source worktrees without duplicating a shared ancestor', (t) => {
  const f = makeFixture();
  t.after(f.cleanup);
  const { root, git } = f;
  const addDetached = (name: string, from: string) => {
    const path = join(root, '.worktrees', name);
    git(root, ['worktree', 'add', '--detach', path, from]);
    return realpathSync(path);
  };
  const commit = (path: string, message: string) => {
    git(path, ['commit', '--allow-empty', '-m', message]);
    return git(path, ['rev-parse', 'HEAD']).trim();
  };
  const first = addDetached('detached-first', 'main');
  const named = commit(first, 'named by tag');
  git(root, ['tag', 'named-control', named]);
  const ancestor = commit(first, 'shared detached ancestor');
  const firstHead = commit(first, 'first detached head');
  const second = addDetached('detached-second', ancestor);
  const secondHead = commit(second, 'second detached head');
  const args = ['--root=' + root, '--as-of=2026-12-18T00:00:00.000Z', '--json'];
  const before = externalState(f, [root, first, second]);
  const run = runCli(args);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(runCli(args).stdout, run.stdout);
  const report = JSON.parse(run.stdout) as ReportLike;
  assert.deepEqual(report.uniqueCommits.map((entry) => entry.oid).sort(), [ancestor, firstHead, secondHead].sort());
  const shared = report.uniqueCommits.find((entry) => entry.oid === ancestor);
  assert.ok(shared);
  assert.deepEqual(shared.detachedSources, [
    { worktree: first, head: firstHead }, { worktree: second, head: secondHead },
  ]);
  for (const entry of report.uniqueCommits) {
    assert.equal(entry.classification, 'keep');
    expectReason(entry, 'detached-unique-commit-preserve');
  }
  assert.ok(report.worktrees.filter((entry) => entry.path === first || entry.path === second).every((entry) => entry.classification !== 'pending-archive'));
  assert.equal(report.readOnlyCheck.unchanged, true);
  assert.deepEqual(report.destructiveActions, []);
  assert.deepEqual(externalState(f, [root, first, second]), before);
});

test('D3 followup: malformed and unresolved session targets hold eligibility; valid conflicting associations protect both trees', (t) => {
  const f = makeFixture();
  t.after(f.cleanup);
  const a = addWorktree(f, 'history-a', 'history-a', 'main');
  const b = addWorktree(f, 'history-b', 'history-b', 'main');
  const artifact = writeArtifact(f, 'coherent.md', 'fixture evidence\n');
  const ledger = writeLedger(f, [a, b].map((path, i) => ({
    id: String(i), worktree: '.worktrees/history-' + (i === 0 ? 'a' : 'b'),
    branch: i === 0 ? 'history-a' : 'history-b', repository: '.',
    commit: f.git(path, ['rev-parse', 'HEAD']).trim(),
    owner: 'fixture', ownerConfirmed: true, artifact: 'artifacts/coherent.md', sha256: artifact.sha256,
  })));
  for (const [entry, expected] of [
    [null, 'pending-archive'],
    [{ id: 'bad', state: 'unknown', worktree: 42 }, 'manual-review'],
    [{ id: 'missing', state: 'unknown', worktree: '.worktrees/unresolved' }, 'manual-review'],
    [{ id: 'missing-branch', state: 'unknown', branch: 'unresolved-historical' }, 'manual-review'],
    [{ id: 'conflict', state: 'active', worktree: '.worktrees/history-b', branch: 'refs/heads/history-a' }, 'keep'],
  ] as const) {
    const sessions = writeSessions(f, entry === null ? [] : [entry]);
    const before = externalState(f, [f.root, a, b]);
    const run = runCli(['--root=' + f.root, '--ledger=' + ledger, '--sessions=' + sessions, '--json']);
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout) as ReportLike;
    assert.deepEqual(report.worktrees.filter((row) => [a,b].includes(row.path)).map((row) => row.classification), [expected, expected]);
    assert.deepEqual(report.branches.filter((row) => row.name === 'history-a' || row.name === 'history-b').map((row) => row.classification), [expected, expected]);
    assert.deepEqual(report.destructiveActions, []);
    assert.equal(report.readOnlyCheck.unchanged, true);
    assert.deepEqual(externalState(f, [f.root, a, b]), before);
  }
});

test('D3 followup: reject malformed or contradictory flat and nested reference fields, retaining coherent dual representations', (t) => {
  const f = makeFixture();
  t.after(f.cleanup);
  const tree = addWorktree(f, 'history', 'history', 'main');
  const artifact = writeArtifact(f, 'coherent.md', 'fixture evidence\n');
  const sessions = writeSessions(f, []);
  const association = {
    repository: '.', worktree: '.worktrees/history', branch: 'history',
    commit: f.git(tree, ['rev-parse', 'HEAD']).trim(),
  };
  const coherent = { ...association, target: { ...association, repository: f.root, branch: 'refs/heads/history' } };
  for (const data of [
    coherent,
    { ...association, repository: 17 },
    { ...association, branch: 17 },
    { ...association, target: { repository: '.worktrees/history' } },
    { ...association, target: { branch: 'other' } },
    { ...association, target: { worktree: '.worktrees/other' } },
    { ...association, target: { commit: '0'.repeat(40) } },
    { ...association, target: false },
    { ...association, target: { branch: null } },
  ]) {
    const ledger = writeLedger(f, [{ ...data, owner: 'fixture', ownerConfirmed: true, artifact: 'artifacts/coherent.md', sha256: artifact.sha256 }]);
    const before = externalState(f, [f.root, tree]);
    const run = runCli(['--root=' + f.root, '--ledger=' + ledger, '--sessions=' + sessions, '--json']);
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout) as ReportLike;
    const expected = data === coherent ? 'pending-archive' : 'manual-review';
    assert.equal(report.worktrees.find((row) => row.path === tree)?.classification, expected);
    assert.equal(report.branches.find((row) => row.name === 'history')?.classification, expected);
    assert.equal(report.externalLedgerReferences[0]?.usableExternalEvidence, data === coherent);
    assert.deepEqual(report.destructiveActions, []);
    assert.equal(report.readOnlyCheck.unchanged, true);
    assert.deepEqual(externalState(f, [f.root, tree]), before);
  }
});

test('D3 0842: active unresolved target holds possible resources without changing the inventory inputs', (t) => {
  const f = makeFixture();
  t.after(f.cleanup);
  const a = addWorktree(f, 'history-a', 'history-a', 'main');
  const b = addWorktree(f, 'history-b', 'history-b', 'main');
  const plain = join(f.root, '.worktrees', 'plain-directory');
  mkdirSync(plain);
  writeFileSync(join(plain, 'other.txt'), 'ordinary directory, not a checkout\n');
  const artifact = writeArtifact(f, 'paired.md', 'fixture evidence\n');
  const watched = [a, b] as const;
  const ledger = writeLedger(f, watched.map((path, index) => {
    const branch = index === 0 ? 'history-a' : 'history-b';
    return {
      id: branch, worktree: '.worktrees/' + branch, branch, repository: '.',
      commit: f.git(path, ['rev-parse', 'HEAD']).trim(),
      owner: 'fixture', ownerConfirmed: true, artifact: 'artifacts/paired.md', sha256: artifact.sha256,
    };
  }));
  const pending = 'pending-archive';
  const review = 'manual-review';
  const keep = 'keep';
  const cases: ReadonlyArray<readonly [
    string, unknown[], readonly [string, string], boolean
  ]> = [
    ['no live session', [], [pending, pending], false],
    ['missing checkout', [{ id: 'm', state: 'active', worktree: '.worktrees/not-on-disk' }], [review, review], true],
    ['ordinary directory', [{ id: 'p', state: 'active', worktree: '.worktrees/plain-directory' }], [review, review], true],
    ['unknown branch', [{ id: 'b', state: 'active', branch: 'not-a-local-branch' }], [review, review], true],
    ['no association supplied', [{ id: 'n', state: 'active' }], [review, review], true],
    ['named checkout plus unresolved branch', [{ id: 'mix', state: 'active', worktree: '.worktrees/history-a', branch: 'unknown' }], [keep, review], true],
    ['named branch plus unresolved checkout', [{ id: 'mix', state: 'active', worktree: '.worktrees/plain-directory', branch: 'history-a' }], [keep, review], true],
    ['known branch only', [{ id: 'b', state: 'active', branch: 'history-a' }], [keep, pending], false],
    ['known checkout only', [{ id: 'a', state: 'active', worktree: '.worktrees/history-a' }], [keep, pending], false],
    ['known inactive old checkout', [{ id: 'i', state: 'inactive', worktree: '.worktrees/gone' }], [pending, pending], false],
  ];
  for (const [label, entries, expected, unresolved] of cases) {
    const sessions = writeSessions(f, entries);
    const before = externalState(f, [f.root, a, b]);
    const fileSamples = [sessions, ledger, artifact.path, join(plain, 'other.txt'), join(a, 'README.md'), join(b, 'README.md')];
    const bytesBefore = fileSamples.map((path) => readFileSync(path));
    const run = runCli(['--root=' + f.root, '--ledger=' + ledger, '--sessions=' + sessions, '--json']);
    assert.equal(run.status, 0, label + ': ' + run.stderr);
    const report = JSON.parse(run.stdout) as ReportLike;
    const worktrees = watched.map((path) => report.worktrees.find((row) => row.path === path)?.classification);
    const branches = ['history-a', 'history-b'].map((name) => report.branches.find((row) => row.name === name)?.classification);
    assert.deepEqual(worktrees, expected, label);
    assert.deepEqual(branches, expected, label);
    if (unresolved) {
      for (const row of report.worktrees.filter((item) => watched.some((path) => item.path === path) && item.classification === review)) {
        expectReason(row, 'session-state-unknown');
      }
      assert.ok(report.diagnostics.some((item) => item.code === 'session-association-unresolved'), label);
    }
    assert.equal(report.readOnlyCheck.unchanged, true, label);
    assert.deepEqual(report.destructiveActions, [], label);
    assert.deepEqual(externalState(f, [f.root, a, b]), before, label);
    assert.deepEqual(fileSamples.map((path) => readFileSync(path)), bytesBefore, label);
    if (process.env.D3_TRACE === '1') console.log('D3 0842', JSON.stringify({ label, expected, worktrees, branches,
      exit: run.status, unchanged: report.readOnlyCheck.unchanged, destructiveActions: report.destructiveActions }));
  }
});

test('D3 0850: exclusively external paths do not taint local history, but any ambiguous association still holds it', (t) => {
  const f = makeFixture();
  t.after(f.cleanup);
  const a = addWorktree(f, 'local-a', 'local-a', 'main');
  const b = addWorktree(f, 'local-b', 'local-b', 'main');
  const external = join(f.base, 'fixture-external-sentinel');
  const sentinel = 'synthetic outside contents should not be in the inventory\n';
  writeFileSync(external, sentinel);
  const artifact = writeArtifact(f, 'scope.md', 'exact local evidence\n');
  const ledger = writeLedger(f, [a, b].map((path, index) => {
    const branch = index === 0 ? 'local-a' : 'local-b';
    return { id: branch, repository: '.', branch, worktree: '.worktrees/' + branch,
      commit: f.git(path, ['rev-parse', 'HEAD']).trim(), owner: 'fixture', ownerConfirmed: true,
      artifact: 'artifacts/scope.md', sha256: artifact.sha256 };
  }));
  const externalAbsolute = { id: 'external', state: 'active', worktree: external };
  const pending = 'pending-archive';
  const review = 'manual-review';
  const cases: ReadonlyArray<readonly [string, unknown[], readonly string[]]> = [
    ['outside absolute', [externalAbsolute], [pending, pending]],
    ['outside relative', [{ ...externalAbsolute, worktree: '../fixture-external-sentinel' }], [pending, pending]],
    ['outside plus known local branch', [{ ...externalAbsolute, branch: 'local-a' }], ['keep', review]],
    ['outside plus unresolved branch', [{ ...externalAbsolute, branch: 'unresolved' }], [review, review]],
    ['outside plus malformed association', [{ ...externalAbsolute, branch: 14 }], [review, review]],
    ['outside plus unknown state itself', [{ ...externalAbsolute, state: 'unknown' }], [review, review]],
    ['outside alongside a separate unresolved active row',
      [externalAbsolute, { id: 'missing', state: 'active', worktree: '.worktrees/missing' }], [review, review]],
  ];
  for (const [label, rows, expected] of cases) {
    const sessions = writeSessions(f, rows);
    const before = externalState(f, [f.root, a, b]);
    const immutable = [sessions, ledger, artifact.path, external].map((p) => readFileSync(p));
    const result = runCli(['--root=' + f.root, '--sessions=' + sessions, '--ledger=' + ledger, '--json']);
    assert.equal(result.status, 0, label + ': ' + result.stderr);
    assert.ok(!result.stdout.includes(sentinel.trim()), label);
    const report = JSON.parse(result.stdout) as ReportLike;
    const actualWorktrees = [a, b].map((path) => report.worktrees.find((row) => row.path === path)?.classification);
    const actualBranches = ['local-a', 'local-b'].map((name) => report.branches.find((row) => row.name === name)?.classification);
    if (process.env.D3_TRACE === '1') console.log('D3 0850', JSON.stringify({ label, expected, actualWorktrees, actualBranches }));
    assert.deepEqual(actualWorktrees, expected, label);
    assert.deepEqual(actualBranches, expected, label);
    const row = report.inUseResources.find((entry) => entry.sessionId === 'external');
    assert.ok(row);
    assert.equal(row.targetInsideExplicitRoot, false, label);
    assert.equal(row.classification, review, label);
    expectReason(row, 'path-escape');
    assert.ok(report.externalLedgerReferences.every((entry) => entry.usableExternalEvidence), label);
    assert.equal(report.readOnlyCheck.unchanged, true, label);
    assert.deepEqual(report.destructiveActions, [], label);
    assert.deepEqual(externalState(f, [f.root, a, b]), before, label);
    assert.deepEqual([sessions, ledger, artifact.path, external].map((p) => readFileSync(p)), immutable, label);
  }
});
