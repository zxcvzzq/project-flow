/**
 * Read-only archive inventory for explicit roots.
 *
 * The inventory collects git worktrees, branches, merge relationships, unique commits,
 * untracked evidence, in-use session resources (explicit fixture/evidence file) and external
 * ledger references, then classifies each item as:
 *   - `keep` (保留)
 *   - `pending-archive` (待归档)
 *   - `manual-review` (待人工核实)
 *
 * It never recommends deletion and never writes to the filesystem or git object database.
 * Every git invocation uses `--no-optional-locks`, avoids global/system/user git config and
 * terminal prompts, and only uses read-only plumbing. Before/after snapshots prove refs,
 * index bytes and worktree state did not change.
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { devNull, tmpdir } from 'node:os';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

export const ARCHIVE_INVENTORY_SCHEMA = 'archive-inventory.v1';
export const ARCHIVE_INVENTORY_SCHEMA_VERSION = 1;
export const ARCHIVE_INVENTORY_DEFAULT_MAX_FILE_BYTES = 8 * 1024 * 1024;

export type Classification = 'keep' | 'pending-archive' | 'manual-review';

export interface Reason {
  code: string;
  detail: string;
}

export interface ScanOptions {
  roots: string[];
  sessionsFiles?: string[];
  ledgerFiles?: string[];
  asOf?: string;
  maxFileBytes?: number;
}

export interface RootInfo {
  input: string;
  resolved: string;
}

export interface RepositoryInfo {
  commonGitDir: string;
  rootWorktree: string;
  primaryRef: string;
  primaryOid: string | null;
}

export interface BranchEntry {
  id: string;
  kind: 'branch';
  repository: string;
  name: string;
  tipOid: string;
  merged: boolean;
  mergedInto: string | null;
  mergedIntoTipOid: string | null;
  uniqueCommitOids: string[];
  checkedOutIn: string[];
  inUse: boolean;
  activeSessionIds: string[];
  ownerConfirmed: boolean;
  externalEvidencePresent: boolean;
  externalEvidenceIds: string[];
  classification: Classification;
  reasons: Reason[];
}

export interface MergedBranchEntry {
  repository: string;
  branch: string;
  tipOid: string;
  mergedInto: string;
  mergedIntoTipOid: string | null;
  reasons: Reason[];
}

export interface WorktreeEntry {
  id: string;
  kind: 'worktree';
  repository: string;
  path: string;
  resolvedPath: string | null;
  insideExplicitRoot: boolean;
  isMain: boolean;
  head: string | null;
  branch: string | null;
  detached: boolean;
  bare: boolean;
  locked: boolean;
  lockedReason: string | null;
  prunable: boolean;
  dirty: boolean;
  dirtyEntries: string[];
  untrackedCount: number;
  inUse: boolean;
  activeSessionIds: string[];
  ownerConfirmed: boolean;
  owner: string | null;
  externalEvidencePresent: boolean;
  externalEvidenceIds: string[];
  uniqueCommitOids: string[];
  classification: Classification;
  reasons: Reason[];
}

export interface UniqueCommitEntry {
  id: string;
  kind: 'unique-commit';
  repository: string;
  oid: string;
  branches: string[];
  detachedSources: Array<{ worktree: string; head: string }>;
  subject: string | null;
  classification: 'keep';
  reasons: Reason[];
}

export interface UntrackedEvidenceEntry {
  id: string;
  kind: 'untracked-evidence';
  worktree: string;
  path: string;
  resolvedPath: string | null;
  insideExplicitRoot: boolean;
  symlink: boolean;
  size: number | null;
  sha256: string | null;
  gitBlobOid: string | null;
  classification: Classification;
  reasons: Reason[];
}

export interface InUseResourceEntry {
  id: string;
  kind: 'in-use-resource';
  resourceKind: 'session';
  sessionId: string;
  owner: string | null;
  state: string;
  active: boolean;
  worktree: string | null;
  branch: string | null;
  targetInsideExplicitRoot: boolean;
  sourceFile: string | null;
  sourceSha256: string | null;
  classification: Classification;
  reasons: Reason[];
}

export interface ExternalLedgerReferenceEntry {
  id: string;
  kind: 'external-ledger-reference';
  referenceId: string;
  sourceFile: string;
  sourceSha256: string;
  targetRepository: string | null;
  targetWorktree: string | null;
  targetBranch: string | null;
  targetCommit: string | null;
  owner: string | null;
  ownerConfirmed: boolean;
  artifact: string | null;
  artifactResolvedPath: string | null;
  artifactSize: number | null;
  artifactSha256: string | null;
  expectedSha256: string | null;
  usableExternalEvidence: boolean;
  classification: Classification;
  reasons: Reason[];
}

export interface InventoryItem {
  id: string;
  kind: string;
  classification: Classification;
  oid: string | null;
  path: string | null;
  ref: string | null;
  reasons: Reason[];
}

export interface Diagnostic {
  code: string;
  message: string;
  path?: string;
}

export interface RejectedInput {
  kind: 'sessions' | 'ledger' | 'artifact' | 'root';
  input: string;
  code: string;
  detail: string;
}

export interface ReadOnlyCheckEntry {
  kind: 'refs' | 'index' | 'worktree' | 'worktree-list';
  target: string;
  beforeSha256: string;
  afterSha256: string;
  equal: boolean;
}

export interface ReadOnlyCheck {
  unchanged: boolean;
  checks: ReadOnlyCheckEntry[];
  diffs: Array<{ kind: string; target: string; detail: string }>;
  beforeSnapshotSha256: string;
  afterSnapshotSha256: string;
}

export interface ArchiveInventorySummary {
  total: number;
  byClassification: Record<Classification, number>;
  byKind: Record<string, Record<Classification, number>>;
}

export interface ArchiveInventoryReport {
  schema: typeof ARCHIVE_INVENTORY_SCHEMA;
  schemaVersion: typeof ARCHIVE_INVENTORY_SCHEMA_VERSION;
  asOf: string;
  readOnly: true;
  noDeletionRecommendation: true;
  destructiveActions: [];
  guards: {
    readOnly: true;
    fileWrites: false;
    gitMutations: false;
    followsSymlinks: false;
    deletionRecommended: false;
  };
  roots: RootInfo[];
  repositories: RepositoryInfo[];
  branches: BranchEntry[];
  mergedBranches: MergedBranchEntry[];
  worktrees: WorktreeEntry[];
  uniqueCommits: UniqueCommitEntry[];
  untrackedEvidence: UntrackedEvidenceEntry[];
  inUseResources: InUseResourceEntry[];
  externalLedgerReferences: ExternalLedgerReferenceEntry[];
  items: InventoryItem[];
  summary: ArchiveInventorySummary;
  readOnlyCheck: ReadOnlyCheck;
  diagnostics: Diagnostic[];
  rejectedInputs: RejectedInput[];
}

export class ArchiveInventoryInputError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ArchiveInventoryInputError';
    this.code = code;
  }
}

interface GitResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

interface WorktreeFact {
  path: string;
  head: string | null;
  branchRef: string | null;
  branch: string | null;
  detached: boolean;
  bare: boolean;
  locked: boolean;
  lockedReason: string | null;
  prunable: boolean;
  isMain: boolean;
}

interface RepoContext {
  key: string;
  commonGitDir: string;
  rootWorktree: string;
  primaryRef: string;
  primaryOid: string | null;
  worktrees: WorktreeFact[];
  branches: RawBranch[];
  insideWorktrees: WorktreeScan[];
}

interface RawBranch {
  name: string;
  tipOid: string;
  merged: boolean;
  uniqueCommitOids: string[];
  checkedOutIn: string[];
}

interface WorktreeScan {
  fact: WorktreeFact;
  path: string;
  resolvedPath: string | null;
  insideExplicitRoot: boolean;
  exists: boolean;
  statusEntries: string[];
  dirtyEntries: string[];
  untrackedPaths: string[];
  statusUnavailable: boolean;
}

interface StatusResult {
  entries: string[];
  untrackedPaths: string[];
  dirtyEntries: string[];
  ok: boolean;
}

interface SessionRecord {
  id: string;
  owner: string | null;
  state: string;
  stateKnown: boolean;
  active: boolean;
  worktreeRaw: string | null;
  branchRaw: string | null;
  sourceFile: string | null;
  sourceSha256: string | null;
  targetResolved: string | null;
  targetInsideRoot: boolean;
  targetExplicitlyOutside: boolean;
  targetCode: string | null;
  targetDetail: string | null;
}

interface LedgerRecord {
  id: string;
  referenceId: string;
  sourceFile: string;
  sourceSha256: string;
  targetRepository: string | null;
  targetWorktreeRaw: string | null;
  targetWorktreeResolved: string | null;
  targetWorktreeInsideRoot: boolean;
  targetWorktreeCode: string | null;
  targetWorktreeDetail: string | null;
  targetBranch: string | null;
  targetCommit: string | null;
  owner: string | null;
  ownerConfirmed: boolean;
  artifact: string | null;
  artifactResolvedPath: string | null;
  artifactSize: number | null;
  artifactSha256: string | null;
  expectedSha256: string | null;
  usableExternalEvidence: boolean;
  reasons: Reason[];
}

interface InternalSnapshot {
  refs: Map<string, string>;
  indexes: Map<string, string>;
  worktreeList: Map<string, string>;
  worktreeStates: Map<string, string>;
  combinedSha256: string;
}

function sha256(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function gitBlobOid(data: Buffer): string {
  return createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
}

function reason(code: string, detail: string): Reason {
  return { code, detail };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function isAssociationString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !value.includes('\0');
}

function safeRealpath(path: string): string | null {
  try {
    return realpathSync(path);
  } catch {
    return null;
  }
}

function minimalGitEnv(): NodeJS.ProcessEnv {
  return {
    PATH: process.env.PATH ?? '/usr/bin:/bin:/usr/local/bin',
    TMPDIR: process.env.TMPDIR ?? tmpdir(),
    GIT_CONFIG_GLOBAL: devNull,
    GIT_CONFIG_SYSTEM: devNull,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ATTR_NOSYSTEM: '1',
    GIT_OPTIONAL_LOCKS: '0',
    GIT_TERMINAL_PROMPT: '0',
    GIT_PAGER: 'cat',
    LC_ALL: 'C',
    LANG: 'C',
  };
}

function runGit(cwd: string, args: string[]): GitResult {
  const result = spawnSync('git', ['--no-optional-locks', '-C', cwd, ...args], {
    env: minimalGitEnv(),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error !== undefined) {
    return { status: null, stdout: '', stderr: result.error.message };
  }
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

function isPathInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

function toDisplayPath(path: string | null, roots: string[]): string | null {
  if (path === null) return null;
  for (const root of roots) {
    const rel = relative(root, path);
    if (rel === '') return '.';
    if (!rel.startsWith('..') && !isAbsolute(rel)) return rel;
  }
  return path;
}

interface InspectPathResult {
  lexicalInside: boolean;
  allowed: boolean;
  inside: boolean;
  resolved: string | null;
  exists: boolean;
  symlink: boolean;
  code: string | null;
  detail: string | null;
}

/**
 * Guard an input path against escaping any explicit root. Symlinks are never followed for
 * reading; an existing path is additionally checked through realpath so a directory symlink
 * cannot escape the explicit root.
 */
function inspectPath(rawPath: string, baseDir: string | null, roots: string[]): InspectPathResult {
  if (typeof rawPath !== 'string' || rawPath.length === 0) {
    return {
      lexicalInside: false,
      allowed: false,
      inside: false,
      resolved: null,
      exists: false,
      symlink: false,
      code: 'path-empty',
      detail: 'path is empty',
    };
  }
  if (rawPath.includes('\0')) {
    return {
      lexicalInside: false,
      allowed: false,
      inside: false,
      resolved: null,
      exists: false,
      symlink: false,
      code: 'path-escape',
      detail: 'path contains NUL',
    };
  }
  const absolute = isAbsolute(rawPath)
    ? resolve(rawPath)
    : baseDir !== null
      ? resolve(baseDir, rawPath)
      : null;
  if (absolute === null) {
    return {
      lexicalInside: false,
      allowed: false,
      inside: false,
      resolved: null,
      exists: false,
      symlink: false,
      code: 'path-not-absolute',
      detail: 'relative path has no base directory',
    };
  }
  let lexicalInside = false;
  for (const root of roots) {
    if (isPathInside(root, absolute)) {
      lexicalInside = true;
      break;
    }
  }
  if (!lexicalInside) {
    return {
      lexicalInside: false,
      allowed: false,
      inside: false,
      resolved: absolute,
      // An out-of-scope declaration must not cause even an existence probe.
      exists: false,
      symlink: false,
      code: 'path-escape',
      detail: 'path escapes every explicit root',
    };
  }
  let exists = false;
  let symlink = false;
  try {
    const stat = lstatSync(absolute);
    exists = true;
    symlink = stat.isSymbolicLink();
  } catch {
    exists = false;
  }
  if (symlink) {
    const real = safeRealpath(absolute);
    const realInside = real !== null && roots.some((root) => isPathInside(root, real));
    return {
      lexicalInside: true,
      allowed: false,
      inside: realInside,
      resolved: real,
      exists: true,
      symlink: true,
      code: realInside ? 'symlink-not-followed' : 'path-escape',
      detail: realInside
        ? 'symlink is not followed for read-only inventory'
        : 'symlink resolves outside every explicit root',
    };
  }
  if (exists) {
    const real = safeRealpath(absolute);
    if (real === null) {
      return {
        lexicalInside: true,
        allowed: false,
        inside: false,
        resolved: null,
        exists: true,
        symlink: false,
        code: 'path-unreadable',
        detail: 'realpath failed',
      };
    }
    if (!roots.some((root) => isPathInside(root, real))) {
      return {
        lexicalInside: true,
        allowed: false,
        inside: false,
        resolved: real,
        exists: true,
        symlink: false,
        code: 'path-escape',
        detail: 'resolved path escapes every explicit root',
      };
    }
    // Reject intermediate symlinks as well: walk existing components below the containing root.
    const containingRoot = roots.find((root) => isPathInside(root, real)) ?? roots[0];
    if (containingRoot !== undefined) {
      const rel = relative(containingRoot, absolute);
      const parts = rel.split('/').filter((part) => part.length > 0);
      let cursor = containingRoot;
      for (const part of parts) {
        cursor = resolve(cursor, part);
        try {
          if (lstatSync(cursor).isSymbolicLink()) {
            return {
              lexicalInside: true,
              allowed: false,
              inside: true,
              resolved: real,
              exists: true,
              symlink: true,
              code: 'symlink-not-followed',
              detail: 'a path component is a symlink and is not followed',
            };
          }
        } catch {
          break;
        }
      }
    }
    return {
      lexicalInside: true,
      allowed: true,
      inside: true,
      resolved: real,
      exists: true,
      symlink: false,
      code: null,
      detail: null,
    };
  }
  // Missing path: verify no existing ancestor below a root is a symlink.
  let ancestor = dirname(absolute);
  const checked = new Set<string>();
  while (ancestor !== dirname(ancestor) && !checked.has(ancestor)) {
    checked.add(ancestor);
    try {
      if (lstatSync(ancestor).isSymbolicLink()) {
        const real = safeRealpath(ancestor);
        if (real === null || !roots.some((root) => isPathInside(root, real))) {
          return {
            lexicalInside: true,
            allowed: false,
            inside: false,
            resolved: real,
            exists: false,
            symlink: true,
            code: 'path-escape',
            detail: 'path ancestor symlink escapes every explicit root',
          };
        }
      }
    } catch {
      // keep walking up
    }
    ancestor = dirname(ancestor);
  }
  return {
    lexicalInside: true,
    allowed: true,
    inside: true,
    resolved: absolute,
    exists: false,
    symlink: false,
    code: null,
    detail: null,
  };
}

function parseWorktreesPorcelain(raw: string): WorktreeFact[] {
  const blocks = raw.split(/\n\n+/).map((block) => block.trim()).filter((block) => block.length > 0);
  const result: WorktreeFact[] = [];
  for (const block of blocks) {
    const lines = block.split('\n');
    let path = '';
    let head: string | null = null;
    let branchRef: string | null = null;
    let detached = false;
    let bare = false;
    let locked = false;
    let lockedReason: string | null = null;
    let prunable = false;
    for (const line of lines) {
      if (line.startsWith('worktree ')) path = line.slice('worktree '.length).trim();
      else if (line.startsWith('HEAD ')) head = line.slice('HEAD '.length).trim() || null;
      else if (line.startsWith('branch ')) branchRef = line.slice('branch '.length).trim() || null;
      else if (line === 'detached') detached = true;
      else if (line === 'bare') bare = true;
      else if (line === 'locked') {
        locked = true;
        lockedReason = '';
      } else if (line.startsWith('locked ')) {
        locked = true;
        lockedReason = line.slice('locked '.length).trim();
      } else if (line === 'prunable') prunable = true;
      else if (line.startsWith('prunable ')) prunable = true;
    }
    const branch =
      branchRef !== null && branchRef.startsWith('refs/heads/')
        ? branchRef.slice('refs/heads/'.length)
        : branchRef;
    result.push({
      path,
      head,
      branchRef,
      branch,
      detached,
      bare,
      locked,
      lockedReason,
      prunable,
      isMain: result.length === 0,
    });
  }
  return result;
}

function parsePorcelainV1Z(raw: string): StatusResult {
  const tokens = raw.split('\0');
  const entries: string[] = [];
  const untrackedPaths: string[] = [];
  const dirtyEntries: string[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i] ?? '';
    if (token.length === 0) continue;
    if (token.length < 3) continue;
    const xy = token.slice(0, 2);
    const path = token.slice(3);
    entries.push(`${xy} ${path}`);
    dirtyEntries.push(`${xy} ${path}`);
    if (xy === '??') untrackedPaths.push(path);
    if (xy.includes('R') || xy.includes('C')) {
      // In -z output a rename/copy entry is followed by the original path token.
      i += 1;
    }
  }
  return { entries, untrackedPaths, dirtyEntries, ok: true };
}

function getWorktreeStatus(worktreePath: string): StatusResult {
  const result = runGit(worktreePath, [
    'status',
    '--porcelain=v1',
    '-z',
    '--untracked-files=all',
    '--ignored=no',
  ]);
  if (result.status !== 0) {
    return { entries: [], untrackedPaths: [], dirtyEntries: [], ok: false };
  }
  return parsePorcelainV1Z(result.stdout);
}

function discoverRepositories(
  roots: RootInfo[],
  diagnostics: Diagnostic[],
): RepoContext[] {
  const byCommon = new Map<string, RepoContext>();
  for (const rootInfo of roots) {
    const inside = runGit(rootInfo.resolved, ['rev-parse', '--is-inside-work-tree']);
    if (inside.status !== 0 || inside.stdout.trim() !== 'true') {
      throw new ArchiveInventoryInputError(
        'not-git-worktree',
        `root is not a git worktree: ${rootInfo.input}`,
      );
    }
    const common = runGit(rootInfo.resolved, [
      'rev-parse',
      '--path-format=absolute',
      '--git-common-dir',
    ]);
    if (common.status !== 0) {
      throw new ArchiveInventoryInputError(
        'git-common-dir-unavailable',
        `cannot resolve git common dir for root: ${rootInfo.input}`,
      );
    }
    const commonPathRaw = common.stdout.trim();
    const commonDir = safeRealpath(commonPathRaw) ?? resolve(commonPathRaw);
    if (!byCommon.has(commonDir)) {
      const worktreeList = runGit(rootInfo.resolved, ['worktree', 'list', '--porcelain']);
      if (worktreeList.status !== 0) {
        diagnostics.push({
          code: 'worktree-list-unavailable',
          message: worktreeList.stderr.trim() || 'git worktree list failed',
          path: rootInfo.resolved,
        });
      }
      const worktrees = parseWorktreesPorcelain(worktreeList.stdout);
      const mainWorktree = worktrees[0]?.path ?? rootInfo.resolved;
      const maintReal = safeRealpath(mainWorktree) ?? mainWorktree;
      let primaryRef = 'HEAD';
      let primaryOid: string | null = null;
      const symbolic = runGit(maintReal, ['symbolic-ref', '--short', '-q', 'HEAD']);
      if (symbolic.status === 0 && symbolic.stdout.trim().length > 0) {
        primaryRef = symbolic.stdout.trim();
      }
      const mainHead = runGit(maintReal, ['rev-parse', '--verify', 'HEAD']);
      if (mainHead.status === 0) {
        primaryOid = mainHead.stdout.trim() || null;
      }
      byCommon.set(commonDir, {
        key: sha256(commonDir).slice(0, 12),
        commonGitDir: commonDir,
        rootWorktree: maintReal,
        primaryRef,
        primaryOid,
        worktrees,
        branches: [],
        insideWorktrees: [],
      });
    }
  }
  return [...byCommon.values()];
}

function resolveRoots(rootInputs: string[]): RootInfo[] {
  if (!Array.isArray(rootInputs) || rootInputs.length === 0) {
    throw new ArchiveInventoryInputError('root-required', 'at least one --root=<dir> is required');
  }
  const roots: RootInfo[] = [];
  const seen = new Set<string>();
  for (const input of rootInputs) {
    if (typeof input !== 'string' || input.length === 0 || input.includes('\0')) {
      throw new ArchiveInventoryInputError('root-invalid', 'root path is empty or contains NUL');
    }
    const absolute = resolve(input);
    let stat;
    try {
      stat = lstatSync(absolute);
    } catch {
      throw new ArchiveInventoryInputError('root-not-found', `root does not exist: ${input}`);
    }
    if (stat.isSymbolicLink()) {
      throw new ArchiveInventoryInputError(
        'root-symlink-rejected',
        `root symlink is rejected: ${input}`,
      );
    }
    if (!stat.isDirectory()) {
      throw new ArchiveInventoryInputError('root-not-directory', `root is not a directory: ${input}`);
    }
    const resolved = safeRealpath(absolute);
    if (resolved === null) {
      throw new ArchiveInventoryInputError('root-unreadable', `root realpath failed: ${input}`);
    }
    if (!seen.has(resolved)) {
      seen.add(resolved);
      roots.push({ input, resolved });
    }
  }
  return roots;
}

function buildScanWorktrees(
  repo: RepoContext,
  rootReals: string[],
): WorktreeScan[] {
  const scans: WorktreeScan[] = [];
  for (const fact of repo.worktrees) {
    const absolute = resolve(fact.path);
    const resolved = safeRealpath(absolute);
    const insideExplicitRoot =
      resolved !== null && rootReals.some((root) => isPathInside(root, resolved));
    const exists = resolved !== null;
    const status = insideExplicitRoot && exists ? getWorktreeStatus(resolved) : null;
    scans.push({
      fact,
      path: absolute,
      resolvedPath: resolved,
      insideExplicitRoot,
      exists,
      statusEntries: status?.entries ?? [],
      dirtyEntries: status?.dirtyEntries ?? [],
      untrackedPaths: status?.untrackedPaths ?? [],
      statusUnavailable: status !== null && !status.ok,
    });
  }
  return scans;
}

function collectBranches(repo: RepoContext): RawBranch[] {
  const refs = runGit(repo.rootWorktree, [
    'for-each-ref',
    '--format=%(refname)%00%(objectname)%00%(objecttype)',
    'refs/heads',
  ]);
  if (refs.status !== 0) return [];
  const branchNames: string[] = [];
  for (const line of refs.stdout.split('\n')) {
    if (line.length === 0) continue;
    const parts = line.split('\0');
    const refname = parts[0] ?? '';
    if (!refname.startsWith('refs/heads/')) continue;
    branchNames.push(refname.slice('refs/heads/'.length));
  }
  const rawTips = new Map<string, string>();
  for (const line of refs.stdout.split('\n')) {
    if (line.length === 0) continue;
    const parts = line.split('\0');
    const refname = parts[0] ?? '';
    const oid = parts[1] ?? '';
    if (!refname.startsWith('refs/heads/') || oid.length === 0) continue;
    rawTips.set(refname.slice('refs/heads/'.length), oid);
  }
  const branches: RawBranch[] = [];
  for (const name of branchNames.sort()) {
    const tipOid = rawTips.get(name);
    if (tipOid === undefined) continue;
    let merged = false;
    if (repo.primaryOid !== null) {
      const ancestor = runGit(repo.rootWorktree, [
        'merge-base',
        '--is-ancestor',
        tipOid,
        repo.primaryOid,
      ]);
      merged = ancestor.status === 0;
    }
    let uniqueCommitOids: string[] = [];
    if (!merged) {
      const revArgs =
        repo.primaryOid !== null
          ? ['rev-list', tipOid, `^${repo.primaryOid}`]
          : ['rev-list', tipOid];
      const rev = runGit(repo.rootWorktree, revArgs);
      if (rev.status === 0) {
        uniqueCommitOids = rev.stdout
          .split(/\s+/)
          .map((item) => item.trim())
          .filter((item) => item.length > 0);
      }
    }
    const checkedOutIn = repo.worktrees
      .filter((worktree) => worktree.branch === name)
      .map((worktree) => {
        const resolved = safeRealpath(resolve(worktree.path));
        return resolved ?? resolve(worktree.path);
      });
    branches.push({ name, tipOid, merged, uniqueCommitOids, checkedOutIn });
  }
  return branches;
}

function inspectPathForRoots(rawPath: string, baseDir: string | null, roots: string[]): InspectPathResult {
  return inspectPath(rawPath, baseDir, roots);
}

function containingRootFor(path: string, roots: string[]): string | null {
  let best: string | null = null;
  for (const root of roots) {
    if (isPathInside(root, path)) {
      if (best === null || root.length > best.length) best = root;
    }
  }
  return best;
}

function readExplicitJsonInput(
  kind: 'sessions' | 'ledger',
  rawInput: string,
  roots: string[],
  diagnostics: Diagnostic[],
  rejectedInputs: RejectedInput[],
): { resolved: string; display: string; sha256: string; parsed: unknown } | null {
  const absolute = isAbsolute(rawInput) ? resolve(rawInput) : resolve(process.cwd(), rawInput);
  const inspected = inspectPathForRoots(absolute, null, roots);
  if (!inspected.allowed) {
    const code = inspected.code ?? 'path-escape';
    const detail = inspected.detail ?? 'input path is outside explicit roots';
    rejectedInputs.push({ kind, input: rawInput, code, detail });
    diagnostics.push({ code: `${kind}-input-rejected`, message: detail, path: rawInput });
    return null;
  }
  if (!inspected.exists || inspected.resolved === null) {
    rejectedInputs.push({ kind, input: rawInput, code: 'input-missing', detail: 'file does not exist' });
    diagnostics.push({ code: `${kind}-missing`, message: 'explicit input file does not exist', path: rawInput });
    return null;
  }
  const resolved = inspected.resolved;
  let buffer: Buffer;
  try {
    buffer = readFileSync(resolved);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'read failed';
    rejectedInputs.push({ kind, input: rawInput, code: 'input-unreadable', detail });
    diagnostics.push({ code: `${kind}-unreadable`, message: detail, path: rawInput });
    return null;
  }
  const digest = sha256(buffer);
  let parsed: unknown;
  try {
    parsed = JSON.parse(buffer.toString('utf8')) as unknown;
  } catch {
    rejectedInputs.push({ kind, input: rawInput, code: 'input-invalid-json', detail: 'invalid JSON' });
    diagnostics.push({ code: `${kind}-invalid-json`, message: 'file is not valid JSON', path: rawInput });
    return null;
  }
  const display = toDisplayPath(resolved, roots) ?? rawInput;
  return { resolved, display, sha256: digest, parsed };
}

function parseSessionsInputs(
  files: string[],
  roots: string[],
  diagnostics: Diagnostic[],
  rejectedInputs: RejectedInput[],
): SessionRecord[] {
  const records: SessionRecord[] = [];
  let sequence = 0;
  for (const file of files) {
    const loaded = readExplicitJsonInput('sessions', file, roots, diagnostics, rejectedInputs);
    if (loaded === null) continue;
    let list: unknown[] = [];
    if (Array.isArray(loaded.parsed)) list = loaded.parsed;
    else if (isRecord(loaded.parsed) && Array.isArray(loaded.parsed.sessions)) {
      list = loaded.parsed.sessions;
    } else {
      rejectedInputs.push({
        kind: 'sessions',
        input: file,
        code: 'input-invalid-schema',
        detail: 'expected a JSON array or an object with sessions[]',
      });
      diagnostics.push({
        code: 'sessions-invalid-schema',
        message: 'sessions file has an unsupported shape',
        path: loaded.display,
      });
      continue;
    }
    const sourceRoot = containingRootFor(loaded.resolved, roots);
    for (const item of list) {
      sequence += 1;
      if (!isRecord(item)) {
        rejectedInputs.push({
          kind: 'sessions',
          input: `${file}#${sequence}`,
          code: 'session-invalid',
          detail: 'session entry is not an object',
        });
        continue;
      }
      const malformed = ['worktree', 'branch'].filter((field) =>
        Object.hasOwn(item, field) && !isAssociationString(item[field]));
      if (malformed.length > 0) {
        const detail = `session association field(s) must be nonempty strings: ${malformed.join(', ')}`;
        rejectedInputs.push({ kind: 'sessions', input: `${file}#${sequence}`, code: 'session-association-invalid', detail });
        diagnostics.push({ code: 'session-association-invalid', message: detail, path: loaded.display });
      }
      // Preserve any valid association even when a second supplied field is malformed.
      const targetRaw = isAssociationString(item.worktree) ? item.worktree : null;
      const branchRaw = isAssociationString(item.branch) ? item.branch.replace(/^refs\/heads\//, '') : null;
      const baseDir = sourceRoot ?? (dirname(loaded.resolved) || null);
      let targetResolved: string | null = null;
      let targetInsideRoot = false;
      let targetExplicitlyOutside = false;
      let targetCode: string | null = null;
      let targetDetail: string | null = null;
      if (targetRaw !== null) {
        const inspected = inspectPathForRoots(targetRaw, baseDir, roots);
        targetResolved = inspected.resolved;
        targetInsideRoot = inspected.inside && inspected.allowed;
        const declaredPath = inspected.resolved;
        // Only a lexical outside-root declaration can be excluded from local
        // attribution. A path starting inside a root and escaping via a symlink
        // stays ambiguous. Potential case/Unicode aliases likewise stay held.
        targetExplicitlyOutside = !inspected.lexicalInside && inspected.code === 'path-escape' &&
          declaredPath !== null && roots.every((root) => {
            const scoped = relative(root.normalize('NFC').toLowerCase(), declaredPath.normalize('NFC').toLowerCase());
            return scoped === '..' || scoped.startsWith('..' + sep) || isAbsolute(scoped);
          });
        if (!inspected.allowed) {
          targetCode = inspected.code ?? 'path-escape';
          targetDetail = inspected.detail ?? 'session worktree path is outside explicit roots';
        } else if (!inspected.exists) {
          targetInsideRoot = true;
          targetCode = 'session-target-missing';
          targetDetail = 'session target worktree does not exist';
        }
      }
      const state = asString(item.state) ?? 'unknown';
      const stateKnown = ['active', 'inactive', 'closed', 'completed', 'ended', 'stopped', 'finished'].includes(state);
      records.push({
        id: asString(item.id) ?? `session-${sequence}`,
        owner: asString(item.owner),
        state,
        stateKnown,
        active: state === 'active',
        worktreeRaw: targetRaw,
        branchRaw,
        sourceFile: loaded.display,
        sourceSha256: loaded.sha256,
        targetResolved,
        targetInsideRoot,
        targetExplicitlyOutside,
        targetCode,
        targetDetail,
      });
    }
  }
  return records;
}

function parseLedgerInputs(
  files: string[],
  roots: string[],
  maxFileBytes: number,
  diagnostics: Diagnostic[],
  rejectedInputs: RejectedInput[],
): LedgerRecord[] {
  const records: LedgerRecord[] = [];
  let sequence = 0;
  for (const file of files) {
    const loaded = readExplicitJsonInput('ledger', file, roots, diagnostics, rejectedInputs);
    if (loaded === null) continue;
    let list: unknown[] = [];
    if (Array.isArray(loaded.parsed)) list = loaded.parsed;
    else if (isRecord(loaded.parsed)) {
      if (Array.isArray(loaded.parsed.references)) list = loaded.parsed.references;
      else if (Array.isArray(loaded.parsed.ledgerReferences)) list = loaded.parsed.ledgerReferences;
    }
    if (list.length === 0) {
      if (!Array.isArray(loaded.parsed) && !isRecord(loaded.parsed)) {
        rejectedInputs.push({
          kind: 'ledger',
          input: file,
          code: 'input-invalid-schema',
          detail: 'expected a JSON array or an object with references[]',
        });
        diagnostics.push({
          code: 'ledger-invalid-schema',
          message: 'ledger file has an unsupported shape',
          path: loaded.display,
        });
      }
      continue;
    }
    for (const item of list) {
      sequence += 1;
      if (!isRecord(item)) {
        rejectedInputs.push({
          kind: 'ledger',
          input: `${file}#${sequence}`,
          code: 'reference-invalid',
          detail: 'ledger reference is not an object',
        });
        continue;
      }
      const target = isRecord(item.target) ? item.target : {};
      const sourceRoot = containingRootFor(loaded.resolved, roots) ?? dirname(loaded.resolved);
      const malformedAssociation: string[] = [];
      if (Object.hasOwn(item, 'target') && !isRecord(item.target)) malformedAssociation.push('target');
      for (const field of ['worktree', 'branch', 'repository', 'commit']) {
        const flat = item[field];
        const nested = target[field];
        if ((Object.hasOwn(item, field) && !isAssociationString(flat)) ||
            (Object.hasOwn(target, field) && !isAssociationString(nested))) {
          malformedAssociation.push(field);
          continue;
        }
        if (isAssociationString(flat) && isAssociationString(nested)) {
          const normalize = (value: string): string => field === 'branch'
            ? value.replace(/^refs\/heads\//, '')
            : (field === 'commit' ? value.toLowerCase() : resolve(sourceRoot, value));
          if (normalize(flat) !== normalize(nested)) malformedAssociation.push(field);
        }
      }
      const worktreeRaw = asString(item.worktree) ?? asString(target.worktree);
      const rawBranch = asString(item.branch) ?? asString(target.branch);
      const branch = rawBranch?.replace(/^refs\/heads\//, '') ?? null;
      const repositoryRaw = asString(item.repository) ?? asString(target.repository);
      const commit = (asString(item.commit) ?? asString(target.commit))?.toLowerCase() ?? null;
      const owner = asString(item.owner);
      const ownerConfirmed = item.ownerConfirmed === true;
      const artifact = asString(item.artifact);
      const expectedSha256 = asString(item.sha256);
      const refId = asString(item.id) ?? `reference-${sequence}`;
      const reasons: Reason[] = [];
      let targetResolved: string | null = null;
      let targetInside = false;
      let targetCode: string | null = null;
      let targetDetail: string | null = null;
      let targetRepository: string | null = null;
      if (repositoryRaw !== null) {
        const sourceRoot = containingRootFor(loaded.resolved, roots);
        const inspected = inspectPathForRoots(repositoryRaw, sourceRoot ?? dirname(loaded.resolved), roots);
        if (inspected.allowed && inspected.exists && inspected.resolved !== null) {
          targetRepository = inspected.resolved;
        } else {
          targetCode = inspected.code ?? 'reference-repository-unavailable';
          targetDetail = inspected.detail ?? 'ledger repository identity cannot be resolved in explicit roots';
          reasons.push(reason(targetCode, targetDetail));
        }
      }
      if (worktreeRaw !== null) {
        const sourceRoot = containingRootFor(loaded.resolved, roots);
        const baseDir = sourceRoot ?? dirname(loaded.resolved);
        const inspected = inspectPathForRoots(worktreeRaw, baseDir, roots);
        targetResolved = inspected.resolved;
        targetInside = inspected.inside && inspected.allowed;
        if (!inspected.allowed) {
          targetCode = inspected.code ?? 'path-escape';
          targetDetail = inspected.detail ?? 'ledger target worktree escapes explicit roots';
          reasons.push(reason(targetCode, targetDetail));
        }
      }
      if (worktreeRaw !== null && worktreeRaw.includes('\0')) {
        targetCode = 'path-escape';
        targetDetail = 'ledger target worktree contains NUL';
        reasons.push(reason(targetCode, targetDetail));
      }
      if (malformedAssociation.length > 0) {
        const detail = `ledger association is malformed or contradictory: ${malformedAssociation.join(', ')}`;
        targetCode = targetCode ?? 'reference-association-invalid';
        targetDetail = targetDetail ?? detail;
        reasons.push(reason('reference-association-invalid', detail));
        rejectedInputs.push({ kind: 'ledger', input: `${file}#${sequence}`, code: 'reference-association-invalid', detail });
      }
      let artifactResolved: string | null = null;
      let artifactSize: number | null = null;
      let artifactSha256: string | null = null;
      let usableExternalEvidence = false;
      if (artifact === null) {
        reasons.push(reason('external-evidence-missing', 'ledger reference has no artifact path'));
      } else {
        const inspected = inspectPathForRoots(artifact, dirname(loaded.resolved), roots);
        if (!inspected.allowed) {
          const code = inspected.code ?? 'path-escape';
          const detail = inspected.detail ?? 'ledger artifact escapes explicit roots';
          reasons.push(reason(code, detail));
          rejectedInputs.push({ kind: 'artifact', input: artifact, code, detail });
          diagnostics.push({ code: 'ledger-artifact-rejected', message: detail, path: artifact });
        } else if (!inspected.exists || inspected.resolved === null) {
          reasons.push(reason('external-evidence-missing', 'ledger artifact file does not exist'));
        } else {
          artifactResolved = inspected.resolved;
          let buffer: Buffer | null = null;
          try {
            const stat = lstatSync(artifactResolved);
            if (stat.size > maxFileBytes) {
              reasons.push(
                reason(
                  'file-too-large',
                  `ledger artifact size ${stat.size} exceeds ${maxFileBytes} bytes`,
                ),
              );
            } else {
              buffer = readFileSync(artifactResolved);
            }
          } catch {
            reasons.push(reason('external-evidence-missing', 'ledger artifact is unreadable'));
          }
          if (buffer !== null) {
            artifactSize = buffer.length;
            artifactSha256 = sha256(buffer);
            if (expectedSha256 === null) {
              reasons.push(reason('external-evidence-digest-missing', 'ledger artifact has no expected SHA-256'));
            } else if (expectedSha256.toLowerCase() !== artifactSha256) {
              reasons.push(
                reason(
                  'external-evidence-sha256-mismatch',
                  `expected ${expectedSha256}, got ${artifactSha256}`,
                ),
              );
            } else {
              usableExternalEvidence = true;
            }
          }
        }
      }
      if (worktreeRaw === null && branch === null && commit === null) {
        reasons.push(reason('reference-target-missing', 'ledger reference has no target'));
      }
      if (targetCode !== null) {
        // A path-escaped target is never usable as evidence for any in-root worktree.
        usableExternalEvidence = false;
      }
      const hasRejection = reasons.some(
        (itemReason) =>
          itemReason.code === 'path-escape' ||
          itemReason.code === 'symlink-not-followed' ||
          itemReason.code === 'reference-target-missing',
      );
      records.push({
        id: `ledger:${loaded.sha256.slice(0, 12)}:${refId}`,
        referenceId: refId,
        sourceFile: loaded.display,
        sourceSha256: loaded.sha256,
        targetRepository,
        targetWorktreeRaw: worktreeRaw,
        targetWorktreeResolved: targetResolved,
        targetWorktreeInsideRoot: targetInside,
        targetWorktreeCode: targetCode,
        targetWorktreeDetail: targetDetail,
        targetBranch: branch,
        targetCommit: commit,
        owner,
        ownerConfirmed,
        artifact,
        artifactResolvedPath: artifactResolved,
        artifactSize,
        artifactSha256,
        expectedSha256,
        usableExternalEvidence: usableExternalEvidence && !hasRejection,
        reasons,
      });
    }
  }
  return records;
}

function scanUntracked(
  worktreePath: string,
  untrackedPaths: string[],
  roots: string[],
  maxFileBytes: number,
  diagnostics: Diagnostic[],
): UntrackedEvidenceEntry[] {
  const entries: UntrackedEvidenceEntry[] = [];
  for (const relPath of untrackedPaths.sort()) {
    const inspected = inspectPath(relPath, worktreePath, roots);
    const id = `untracked:${toDisplayPath(worktreePath, roots) ?? worktreePath}:${relPath}`;
    if (!inspected.allowed) {
      const code = inspected.code ?? 'path-escape';
      entries.push({
        id,
        kind: 'untracked-evidence',
        worktree: toDisplayPath(worktreePath, roots) ?? worktreePath,
        path: relPath,
        resolvedPath: null,
        insideExplicitRoot: false,
        symlink: inspected.symlink,
        size: null,
        sha256: null,
        gitBlobOid: null,
        classification: 'manual-review',
        reasons: [reason(code, inspected.detail ?? 'untracked path is outside explicit roots')],
      });
      diagnostics.push({
        code: 'untracked-path-rejected',
        message: inspected.detail ?? 'untracked path rejected',
        path: relPath,
      });
      continue;
    }
    if (!inspected.exists || inspected.resolved === null) {
      entries.push({
        id,
        kind: 'untracked-evidence',
        worktree: toDisplayPath(worktreePath, roots) ?? worktreePath,
        path: relPath,
        resolvedPath: inspected.resolved,
        insideExplicitRoot: inspected.inside,
        symlink: inspected.symlink,
        size: null,
        sha256: null,
        gitBlobOid: null,
        classification: 'manual-review',
        reasons: [reason('untracked-missing', 'untracked entry disappeared or is unreadable')],
      });
      continue;
    }
    let size: number | null = null;
    let sha: string | null = null;
    let blobOid: string | null = null;
    let classification: Classification = 'keep';
    const reasons: Reason[] = [
      reason('untracked-original-preserve', 'untracked original is preserved as evidence, never removed'),
    ];
    try {
      const stat = lstatSync(inspected.resolved);
      size = stat.size;
      if (!stat.isFile()) {
        classification = 'manual-review';
        reasons.push(reason('untracked-not-regular-file', 'untracked entry is not a regular file'));
      } else if (stat.size > maxFileBytes) {
        classification = 'manual-review';
        reasons.push(
          reason('file-too-large', `file size ${stat.size} exceeds ${maxFileBytes} bytes`),
        );
      } else {
        const buffer = readFileSync(inspected.resolved);
        size = buffer.length;
        sha = sha256(buffer);
        blobOid = gitBlobOid(buffer);
      }
    } catch {
      classification = 'manual-review';
      reasons.push(reason('untracked-unreadable', 'untracked entry could not be read'));
    }
    entries.push({
      id,
      kind: 'untracked-evidence',
      worktree: toDisplayPath(worktreePath, roots) ?? worktreePath,
      path: relPath,
      resolvedPath: inspected.resolved,
      insideExplicitRoot: inspected.inside,
      symlink: false,
      size,
      sha256: sha,
      gitBlobOid: blobOid,
      classification,
      reasons,
    });
  }
  return entries;
}

function takeSnapshot(repos: RepoContext[], roots: string[]): InternalSnapshot {
  const refs = new Map<string, string>();
  const indexes = new Map<string, string>();
  const worktreeList = new Map<string, string>();
  const worktreeStates = new Map<string, string>();
  for (const repo of repos) {
    const refsResult = runGit(repo.rootWorktree, [
      'for-each-ref',
      '--format=%(refname)%00%(objectname)%00%(objecttype)',
    ]);
    refs.set(repo.commonGitDir, sha256(refsResult.stdout));
    const wtResult = runGit(repo.rootWorktree, ['worktree', 'list', '--porcelain']);
    worktreeList.set(repo.commonGitDir, sha256(wtResult.stdout));
    const worktrees = parseWorktreesPorcelain(wtResult.stdout);
    for (const fact of worktrees) {
      const resolved = safeRealpath(resolve(fact.path));
      if (resolved === null) continue;
      if (!roots.some((root) => isPathInside(root, resolved))) continue;
      const gitPath = runGit(resolved, ['rev-parse', '--path-format=absolute', '--git-path', 'index']);
      let indexDigest = 'missing';
      if (gitPath.status === 0) {
        const indexPath = gitPath.stdout.trim();
        if (indexPath.length > 0 && existsSync(indexPath)) {
          try {
            indexDigest = sha256(readFileSync(indexPath));
          } catch {
            indexDigest = 'unreadable';
          }
        }
      }
      indexes.set(resolved, indexDigest);
      const head = runGit(resolved, ['rev-parse', '--verify', 'HEAD']);
      const status = runGit(resolved, [
        'status',
        '--porcelain=v1',
        '-z',
        '--untracked-files=all',
        '--ignored=no',
      ]);
      worktreeStates.set(
        resolved,
        sha256(
          `${head.status === 0 ? head.stdout.trim() : 'no-head'}\0${status.status}\0${status.stdout}`,
        ),
      );
    }
  }
  const sortedRefs = [...refs.entries()].sort(([a], [b]) => a.localeCompare(b));
  const sortedIndexes = [...indexes.entries()].sort(([a], [b]) => a.localeCompare(b));
  const sortedWorktreeList = [...worktreeList.entries()].sort(([a], [b]) => a.localeCompare(b));
  const sortedWorktreeStates = [...worktreeStates.entries()].sort(([a], [b]) => a.localeCompare(b));
  const combinedSha256 = sha256(
    JSON.stringify({
      refs: sortedRefs,
      indexes: sortedIndexes,
      worktreeList: sortedWorktreeList,
      worktreeStates: sortedWorktreeStates,
    }),
  );
  return {
    refs,
    indexes,
    worktreeList,
    worktreeStates,
    combinedSha256,
  };
}

function compareSnapshots(before: InternalSnapshot, after: InternalSnapshot): ReadOnlyCheck {
  const checks: ReadOnlyCheckEntry[] = [];
  const diffs: Array<{ kind: string; target: string; detail: string }> = [];
  const compareMap = (
    kind: ReadOnlyCheckEntry['kind'],
    beforeMap: Map<string, string>,
    afterMap: Map<string, string>,
  ): void => {
    const targets = [...new Set([...beforeMap.keys(), ...afterMap.keys()])].sort();
    for (const target of targets) {
      const beforeValue = beforeMap.get(target) ?? 'absent';
      const afterValue = afterMap.get(target) ?? 'absent';
      const equal = beforeValue === afterValue;
      checks.push({
        kind,
        target,
        beforeSha256: beforeValue,
        afterSha256: afterValue,
        equal,
      });
      if (!equal) {
        diffs.push({
          kind,
          target,
          detail: `before=${beforeValue} after=${afterValue}`,
        });
      }
    }
  };
  compareMap('refs', before.refs, after.refs);
  compareMap('worktree-list', before.worktreeList, after.worktreeList);
  compareMap('index', before.indexes, after.indexes);
  compareMap('worktree', before.worktreeStates, after.worktreeStates);
  return {
    unchanged: diffs.length === 0,
    checks,
    diffs,
    beforeSnapshotSha256: before.combinedSha256,
    afterSnapshotSha256: after.combinedSha256,
  };
}

function pushItem(
  items: InventoryItem[],
  entry: {
    id: string;
    kind: string;
    classification: Classification;
    reasons: Reason[];
    oid?: string | null;
    path?: string | null;
    ref?: string | null;
  },
): void {
  items.push({
    id: entry.id,
    kind: entry.kind,
    classification: entry.classification,
    oid: entry.oid ?? null,
    path: entry.path ?? null,
    ref: entry.ref ?? null,
    reasons: entry.reasons,
  });
}

function sessionStateUnverified(
  sessions: SessionRecord[],
  inputComplete: boolean,
  paths: string[],
  branch: string | null,
): boolean {
  return !inputComplete || sessions.some((record) => !record.stateKnown && (
    (record.targetResolved !== null && paths.includes(record.targetResolved)) ||
    (record.branchRaw !== null && record.branchRaw === branch) ||
    (record.targetResolved === null && record.branchRaw === null)
  ));
}

function refMatchesWorktree(record: LedgerRecord, repo: RepoContext, scan: WorktreeScan): boolean {
  return scan.insideExplicitRoot && scan.exists &&
    scan.resolvedPath !== null && record.targetWorktreeResolved === scan.resolvedPath &&
    record.targetWorktreeInsideRoot && record.targetWorktreeCode === null &&
    (record.targetRepository === null ||
      record.targetRepository === repo.rootWorktree || record.targetRepository === repo.commonGitDir) &&
    (record.targetBranch === null || record.targetBranch === scan.fact.branch) &&
    scan.fact.head !== null && record.targetCommit === scan.fact.head;
}

function refMatchesBranch(record: LedgerRecord, repo: RepoContext, raw: RawBranch): boolean {
  if (record.targetWorktreeCode !== null || record.targetCommit !== raw.tipOid ||
      (record.targetBranch !== null && record.targetBranch !== raw.name)) return false;
  if (record.targetWorktreeRaw !== null) {
    return repo.insideWorktrees.some((scan) =>
      scan.fact.branch === raw.name && refMatchesWorktree(record, repo, scan));
  }
  return record.targetBranch === raw.name &&
    (record.targetRepository === repo.commonGitDir || record.targetRepository === repo.rootWorktree);
}

interface DetachedInventory {
  byPath: Map<string, { oids: string[]; complete: boolean }>;
}

function collectDetached(
  repo: RepoContext,
  diagnostics: Diagnostic[],
): DetachedInventory {
  const byPath: DetachedInventory['byPath'] = new Map();
  const isShallow = runGit(repo.rootWorktree, ['rev-parse', '--is-shallow-repository']);
  for (const scan of repo.insideWorktrees) {
    const head = scan.fact.head;
    if (!scan.fact.detached || !scan.insideExplicitRoot || !scan.exists || head === null) continue;
    const revisions = runGit(repo.rootWorktree, [
      'rev-list', head, '--not', '--glob=refs/*',
      ...(repo.primaryOid === null ? [] : [repo.primaryOid]),
    ]);
    const complete = revisions.status === 0 && isShallow.status === 0 && isShallow.stdout.trim() === 'false';
    const oids = revisions.status === 0
      ? revisions.stdout.split('\n').map((item) => item.trim()).filter(Boolean).sort()
      : [];
    byPath.set(scan.path, { oids, complete });
    if (!complete) {
      diagnostics.push({
        code: 'detached-history-unverified',
        message: 'detached ancestry is incomplete; hold for manual review',
        path: scan.path,
      });
    }
  }
  return { byPath };
}

function classifyWorktree(
  scan: WorktreeScan,
  repo: RepoContext,
  sessions: SessionRecord[],
  ledger: LedgerRecord[],
  branchByName: Map<string, BranchEntry>,
  sessionsKnown: boolean,
  detached: DetachedInventory,
): WorktreeEntry {
  const fact = scan.fact;
  const resolved = scan.resolvedPath;
  const branchName = fact.branch;
  // Disagreeing valid hints name two possible resources, not one authoritative target.
  const activeSessions = sessions.filter((session) =>
    session.active &&
    ((resolved !== null && session.targetResolved === resolved) ||
      (branchName !== null && session.branchRaw === branchName)));
  const matchingRefs = ledger.filter((ref) => refMatchesWorktree(ref, repo, scan));
  const unknownSessions = sessionStateUnverified(sessions, sessionsKnown, resolved === null ? [] : [resolved], branchName);
  const usableRefs = matchingRefs.filter((ref) => ref.usableExternalEvidence);
  const ownerCandidates = [
    ...matchingRefs
      .filter((ref) => ref.ownerConfirmed && ref.owner !== null && ref.targetWorktreeCode === null)
      .map((ref) => ref.owner as string),
    ...activeSessions
      .filter((session) => session.owner !== null && session.targetCode === null)
      .map((session) => session.owner as string),
  ];
  const owner = ownerCandidates.length > 0 ? ownerCandidates[0] : null;
  const ownerConfirmed = owner !== null;
  const inUse = activeSessions.length > 0;
  const branch = branchName !== null ? branchByName.get(branchName) : undefined;
  const detachedHistory = detached.byPath.get(scan.path);
  const uniqueCommitOids = fact.detached ? (detachedHistory?.oids ?? []) : (branch?.uniqueCommitOids ?? []);
  const reasons: Reason[] = [];
  let classification: Classification = 'manual-review';

  if (!scan.insideExplicitRoot) {
    reasons.push(
      reason(
        'path-escape',
        'worktree path is outside every explicit root; it is not opened or read',
      ),
    );
  } else if (!scan.exists || resolved === null) {
    reasons.push(reason('worktree-missing', 'worktree directory does not exist on disk'));
  } else if (fact.bare) {
    reasons.push(reason('bare-worktree', 'bare repository entries require manual review'));
  } else if (fact.prunable) {
    reasons.push(reason('worktree-prunable', 'git reports the worktree as prunable; no prune is performed'));
  } else if (fact.locked) {
    reasons.push(
      reason('worktree-locked', fact.lockedReason !== null && fact.lockedReason.length > 0 ? fact.lockedReason : 'worktree is locked'),
    );
    classification = 'keep';
  } else if (inUse) {
    reasons.push(
      reason(
        'in-use-session',
        `active session(s): ${activeSessions.map((session) => `${session.id}${session.owner !== null ? `(${session.owner})` : ''}`).join(', ')}`,
      ),
    );
    classification = 'keep';
  } else if (scan.statusUnavailable) {
    reasons.push(reason('status-unavailable', 'git status failed; worktree dirtiness is unknown'));
    classification = 'manual-review';
  } else if (scan.dirtyEntries.length > 0) {
    reasons.push(
      reason(
        'dirty-worktree',
        `worktree has ${scan.dirtyEntries.length} changed/untracked entry(ies): ${scan.dirtyEntries.slice(0, 5).join(', ')}`,
      ),
    );
    classification = 'manual-review';
  } else if (fact.detached) {
    reasons.push(reason('detached-head', 'detached worktree and its reference are retained for manual review'));
    if (detachedHistory === undefined || !detachedHistory.complete) {
      reasons.push(reason('detached-history-unverified', 'detached ancestry is not completely verified'));
    }
    classification = 'manual-review';
  } else if (fact.isMain) {
    reasons.push(reason('primary-worktree', 'main worktree of the repository is retained'));
    classification = 'keep';
  } else if (!ownerConfirmed) {
    reasons.push(
      reason(
        'owner-unconfirmed',
        'no confirmed owner from active session or external ledger reference',
      ),
    );
    classification = 'manual-review';
  } else if (usableRefs.length === 0 || !usableRefs.some((ref) => ref.ownerConfirmed && ref.owner === owner)) {
    reasons.push(
      reason(
        'external-evidence-missing',
        'no valid external ledger reference artifact with matching digest covers this worktree',
      ),
    );
    classification = 'manual-review';
  } else if (uniqueCommitOids.length > 0) {
    reasons.push(
      reason(
        'unique-commits',
        `branch ${branchName ?? '(unknown)'} has ${uniqueCommitOids.length} unmerged unique commit(s)`,
      ),
    );
    classification = 'keep';
  } else if (unknownSessions) {
    reasons.push(reason('session-state-unknown', 'session evidence does not establish that the worktree is inactive'));
  } else if (branch !== undefined && branch.merged) {
    reasons.push(
      reason(
        'merged-clean-confirmed-external-evidence',
        `branch ${branch.name} is merged into ${repo.primaryRef}; clean worktree, confirmed owner and external evidence present`,
      ),
    );
    classification = 'pending-archive';
  } else if (branchName === null) {
    reasons.push(reason('branch-missing', 'worktree has no local branch (detached or bare)'));
    classification = 'manual-review';
  } else {
    reasons.push(
      reason(
        'not-merged-or-unverified',
        `branch ${branchName} has no merge proof against ${repo.primaryRef}`,
      ),
    );
    classification = 'manual-review';
  }

  return {
    id: `worktree:${repo.key}:${toDisplayPath(scan.path, []) ?? scan.path}`,
    kind: 'worktree',
    repository: repo.commonGitDir,
    path: scan.path,
    resolvedPath: resolved,
    insideExplicitRoot: scan.insideExplicitRoot,
    isMain: fact.isMain,
    head: fact.head,
    branch: branchName,
    detached: fact.detached,
    bare: fact.bare,
    locked: fact.locked,
    lockedReason: fact.lockedReason,
    prunable: fact.prunable,
    dirty: scan.dirtyEntries.length > 0 || scan.statusUnavailable,
    dirtyEntries: scan.dirtyEntries,
    untrackedCount: scan.untrackedPaths.length,
    inUse,
    activeSessionIds: activeSessions.map((session) => session.id),
    ownerConfirmed,
    owner,
    externalEvidencePresent: usableRefs.length > 0,
    externalEvidenceIds: usableRefs.map((ref) => ref.id),
    uniqueCommitOids,
    classification,
    reasons,
  };
}

function classifyBranch(
  raw: RawBranch,
  repo: RepoContext,
  worktreesByBranch: Map<string, WorktreeEntry[]>,
  sessions: SessionRecord[],
  ledger: LedgerRecord[],
  sessionsKnown: boolean,
): BranchEntry {
  const worktrees = worktreesByBranch.get(raw.name) ?? [];
  const matchingRefs = ledger.filter((ref) => refMatchesBranch(ref, repo, raw));
  const mergedUsableRefs = matchingRefs.filter((ref) => ref.usableExternalEvidence);
  const ownerRefs = matchingRefs.filter((ref) => ref.ownerConfirmed && ref.owner !== null);
  const worktreePaths = worktrees.map((worktree) => worktree.resolvedPath).filter((path): path is string => path !== null);
  const unknownSessions = sessionStateUnverified(sessions, sessionsKnown, worktreePaths, raw.name);
  const activeSessions = sessions.filter((session) => {
    if (!session.active) return false;
    if (session.branchRaw === raw.name) return true;
    if (session.targetResolved === null) return false;
    return worktreePaths.includes(session.targetResolved);
  });
  const owner =
    ownerRefs[0]?.owner ??
    activeSessions.find((session) => session.owner !== null)?.owner ??
    null;
  const ownerConfirmed = owner !== null;
  const inUse = activeSessions.length > 0 || worktrees.some((worktree) => worktree.inUse);
  const reasons: Reason[] = [];
  let classification: Classification = 'manual-review';

  if (raw.name === repo.primaryRef) {
    reasons.push(reason('primary-branch', `primary branch ${repo.primaryRef} is retained`));
    classification = 'keep';
  } else if (inUse) {
    reasons.push(
      reason(
        'in-use-session',
        `branch is used by active session(s): ${activeSessions.map((session) => session.id).join(', ') || worktrees.flatMap((worktree) => worktree.activeSessionIds).join(', ')}`,
      ),
    );
    classification = 'keep';
  } else if (worktrees.some((worktree) => worktree.locked)) {
    reasons.push(reason('associated-worktree-locked', 'branch is checked out in a locked worktree'));
    classification = 'keep';
  } else if (worktrees.some((worktree) => !worktree.insideExplicitRoot)) {
    reasons.push(
      reason('checked-out-outside-scope', 'branch is checked out in a worktree outside explicit roots'),
    );
    classification = 'manual-review';
  } else if (worktrees.some((worktree) => worktree.dirty)) {
    reasons.push(
      reason('associated-worktree-dirty', 'branch is checked out in a dirty or status-unknown worktree'),
    );
    classification = 'manual-review';
  } else if (!raw.merged) {
    if (raw.uniqueCommitOids.length > 0) {
      reasons.push(
        reason(
          'unique-commits',
          `branch has ${raw.uniqueCommitOids.length} unique commit(s) not merged into ${repo.primaryRef}`,
        ),
      );
      classification = 'keep';
    } else {
      reasons.push(
        reason('unmerged-no-unique', `branch is not merged into ${repo.primaryRef}`),
      );
      classification = 'manual-review';
    }
  } else if (!ownerConfirmed) {
    reasons.push(reason('owner-unconfirmed', 'no confirmed owner from external ledger reference'));
    classification = 'manual-review';
  } else if (mergedUsableRefs.length === 0 || !mergedUsableRefs.some((ref) => ref.ownerConfirmed && ref.owner === owner)) {
    reasons.push(
      reason(
        'external-evidence-missing',
        'no valid external ledger reference artifact with matching digest covers this branch',
      ),
    );
    classification = 'manual-review';
  } else if (unknownSessions) {
    reasons.push(reason('session-state-unknown', 'session evidence does not establish that the branch is inactive'));
  } else {
    reasons.push(
      reason(
        'merged-confirmed-external-evidence',
        `branch is merged into ${repo.primaryRef}, owner confirmed and external evidence present`,
      ),
    );
    classification = 'pending-archive';
  }

  if (raw.merged) {
    reasons.push(
      reason('merged', `tip ${raw.tipOid} is an ancestor of ${repo.primaryRef}@${repo.primaryOid ?? 'unknown'}`),
    );
  }

  return {
    id: `branch:${repo.key}:${raw.name}`,
    kind: 'branch',
    repository: repo.commonGitDir,
    name: raw.name,
    tipOid: raw.tipOid,
    merged: raw.merged,
    mergedInto: raw.merged ? repo.primaryRef : null,
    mergedIntoTipOid: raw.merged ? repo.primaryOid : null,
    uniqueCommitOids: raw.uniqueCommitOids,
    checkedOutIn: worktrees.map((worktree) => worktree.path),
    inUse,
    activeSessionIds: [
      ...new Set([
        ...activeSessions.map((session) => session.id),
        ...worktrees.flatMap((worktree) => worktree.activeSessionIds),
      ]),
    ],
    ownerConfirmed,
    externalEvidencePresent: mergedUsableRefs.length > 0,
    externalEvidenceIds: mergedUsableRefs.map((ref) => ref.id),
    classification,
    reasons,
  };
}

function commitSubject(repo: RepoContext, oid: string): string | null {
  const result = runGit(repo.rootWorktree, ['show', '-s', '--format=%s', oid]);
  if (result.status !== 0) return null;
  const subject = result.stdout.trim();
  return subject.length > 0 ? subject : null;
}

function buildSummary(items: InventoryItem[]): ArchiveInventorySummary {
  const byClassification: Record<Classification, number> = {
    keep: 0,
    'pending-archive': 0,
    'manual-review': 0,
  };
  const byKind: Record<string, Record<Classification, number>> = {};
  for (const item of items) {
    byClassification[item.classification] += 1;
    const counts = byKind[item.kind] ?? {
      keep: 0,
      'pending-archive': 0,
      'manual-review': 0,
    };
    counts[item.classification] += 1;
    byKind[item.kind] = counts;
  }
  return { total: items.length, byClassification, byKind };
}

/**
 * Run the read-only archive inventory. Throws ArchiveInventoryInputError for invalid roots or
 * arguments; per-input evidence/ledger problems become diagnostics and manual-review entries.
 */
export function scanArchiveInventory(options: ScanOptions): ArchiveInventoryReport {
  const maxFileBytes =
    options.maxFileBytes !== undefined && Number.isFinite(options.maxFileBytes) && options.maxFileBytes > 0
      ? Math.floor(options.maxFileBytes)
      : ARCHIVE_INVENTORY_DEFAULT_MAX_FILE_BYTES;
  const asOf = options.asOf ?? new Date().toISOString();
  const rootInfos = resolveRoots(options.roots);
  const rootReals = rootInfos.map((root) => root.resolved);
  const diagnostics: Diagnostic[] = [];
  const rejectedInputs: RejectedInput[] = [];
  const repos = discoverRepositories(rootInfos, diagnostics);

  // First snapshot is taken before any inventory reads (only repository discovery preceded it).
  const snapshotBefore = takeSnapshot(repos, rootReals);

  const sessionFiles = options.sessionsFiles ?? [];
  const sessions = parseSessionsInputs(
    sessionFiles,
    rootReals,
    diagnostics,
    rejectedInputs,
  );
  for (const repo of repos) {
    repo.branches = collectBranches(repo);
    repo.insideWorktrees = buildScanWorktrees(repo, rootReals);
  }
  const knownBranches = new Set(repos.flatMap((repo) => repo.branches.map((branch) => branch.name)));
  const workingPaths = new Set(repos.flatMap((repo) => repo.insideWorktrees.flatMap((scan) => (
    scan.insideExplicitRoot && scan.exists && !scan.fact.bare && !scan.fact.prunable && scan.resolvedPath !== null
      ? [scan.resolvedPath]
      : []
  ))));
  // Only a legibly inactive session can be ignored even when old targets have
  // disappeared. An active/unknown session whose supplied hints do not resolve
  // does not prove that unrelated-looking inventory resources are idle.
  const unresolvedSessions = new Map<SessionRecord, string>();
  for (const record of sessions) {
    if (record.stateKnown && !record.active) continue;
    // This active row is still reported as manual-review for path-escape; it
    // cannot establish any local association on its own. Conflicting/missing
    // local hints, unknown states and malformed records still trigger holds.
    if (record.active && record.targetExplicitlyOutside && record.branchRaw === null) continue;
    const missing: string[] = [];
    if (record.worktreeRaw !== null && (
      record.targetCode !== null || record.targetResolved === null || !workingPaths.has(record.targetResolved)
    )) {
      missing.push('worktree is not a usable registered checkout within the inventory roots');
    }
    if (record.branchRaw !== null && !knownBranches.has(record.branchRaw)) {
      missing.push('branch is not a discovered local branch');
    }
    if (record.worktreeRaw === null && record.branchRaw === null) {
      missing.push('neither worktree nor branch is available');
    }
    if (missing.length === 0) continue;
    const detail = 'session ' + record.id + ': ' + missing.join('; ');
    unresolvedSessions.set(record, detail);
    diagnostics.push({ code: 'session-association-unresolved', message: detail,
      ...(record.sourceFile !== null ? { path: record.sourceFile } : {}) });
  }
  const sessionsKnown = sessionFiles.length > 0 &&
    !rejectedInputs.some((input) => input.kind === 'sessions') &&
    unresolvedSessions.size === 0;
  const ledger = parseLedgerInputs(
    options.ledgerFiles ?? [],
    rootReals,
    maxFileBytes,
    diagnostics,
    rejectedInputs,
  );

  const branches: BranchEntry[] = [];
  const mergedBranches: MergedBranchEntry[] = [];
  const worktrees: WorktreeEntry[] = [];
  const uniqueCommitEntries: UniqueCommitEntry[] = [];
  const untrackedEvidence: UntrackedEvidenceEntry[] = [];
  const inUseResources: InUseResourceEntry[] = [];
  const externalLedgerReferences: ExternalLedgerReferenceEntry[] = [];
  const items: InventoryItem[] = [];
  const repositories: RepositoryInfo[] = [];
  const boundReferences = new Set<LedgerRecord>();

  for (const repo of repos) {
    repositories.push({
      commonGitDir: repo.commonGitDir,
      rootWorktree: repo.rootWorktree,
      primaryRef: repo.primaryRef,
      primaryOid: repo.primaryOid,
    });
    const detached = collectDetached(repo, diagnostics);
    for (const ref of ledger) {
      if (repo.insideWorktrees.some((scan) => refMatchesWorktree(ref, repo, scan)) ||
          repo.branches.some((raw) => refMatchesBranch(ref, repo, raw))) boundReferences.add(ref);
    }
    const rawBranchByName = new Map(repo.branches.map((branch) => [branch.name, branch]));

    // Provisional branch entries are built after worktree classification needs branch facts.
    const provisionalBranches = new Map<string, RawBranch>(rawBranchByName);

    // Untracked evidence and per-worktree scans (only for worktrees inside explicit roots).
    for (const scan of repo.insideWorktrees) {
      const resolved = scan.resolvedPath;
      if (scan.insideExplicitRoot && scan.exists && resolved !== null && !scan.fact.bare) {
        const found = scanUntracked(
          resolved,
          scan.untrackedPaths,
          rootReals,
          maxFileBytes,
          diagnostics,
        );
        untrackedEvidence.push(...found);
      }
    }

    // Placeholder worktree entries needed for branch classification (dirty status / paths).
    const worktreesByBranch = new Map<string, WorktreeEntry[]>();
    const provisionalWorktrees: WorktreeEntry[] = [];
    for (const scan of repo.insideWorktrees) {
      const branchName = scan.fact.branch;
      const branchRaw = branchName !== null ? provisionalBranches.get(branchName) : undefined;
      const uniqueCommitOids = scan.fact.detached
        ? (detached.byPath.get(scan.path)?.oids ?? [])
        : (branchRaw?.uniqueCommitOids ?? []);
      const activeSessions = sessions.filter((session) =>
        session.active &&
        ((scan.resolvedPath !== null && session.targetResolved === scan.resolvedPath) ||
          (branchName !== null && session.branchRaw === branchName)));
      provisionalWorktrees.push({
        id: `worktree:${repo.key}:${scan.path}`,
        kind: 'worktree',
        repository: repo.commonGitDir,
        path: scan.path,
        resolvedPath: scan.resolvedPath,
        insideExplicitRoot: scan.insideExplicitRoot,
        isMain: scan.fact.isMain,
        head: scan.fact.head,
        branch: branchName,
        detached: scan.fact.detached,
        bare: scan.fact.bare,
        locked: scan.fact.locked,
        lockedReason: scan.fact.lockedReason,
        prunable: scan.fact.prunable,
        dirty: scan.dirtyEntries.length > 0 || scan.statusUnavailable,
        dirtyEntries: scan.dirtyEntries,
        untrackedCount: scan.untrackedPaths.length,
        inUse: activeSessions.length > 0,
        activeSessionIds: activeSessions.map((session) => session.id),
        ownerConfirmed: false,
        owner: null,
        externalEvidencePresent: false,
        externalEvidenceIds: [],
        uniqueCommitOids,
        classification: 'manual-review',
        reasons: [],
      });
    }
    for (const worktree of provisionalWorktrees) {
      if (worktree.branch === null) continue;
      const list = worktreesByBranch.get(worktree.branch) ?? [];
      list.push(worktree);
      worktreesByBranch.set(worktree.branch, list);
    }
    const branchByName = new Map<string, BranchEntry>();
    const repoBranches: BranchEntry[] = [];
    for (const raw of repo.branches) {
      const entry = classifyBranch(raw, repo, worktreesByBranch, sessions, ledger, sessionsKnown);
      branchByName.set(raw.name, entry);
      repoBranches.push(entry);
    }
    const finalWorktrees: WorktreeEntry[] = [];
    for (const scan of repo.insideWorktrees) {
      const entry = classifyWorktree(scan, repo, sessions, ledger, branchByName, sessionsKnown, detached);
      finalWorktrees.push(entry);
    }
    // Re-run branch classification now that final worktrees (with inUse flags) are known.
    const finalWorktreesByBranch = new Map<string, WorktreeEntry[]>();
    for (const worktree of finalWorktrees) {
      if (worktree.branch === null) continue;
      const list = finalWorktreesByBranch.get(worktree.branch) ?? [];
      list.push(worktree);
      finalWorktreesByBranch.set(worktree.branch, list);
    }
    for (let i = 0; i < repo.branches.length; i += 1) {
      const raw = repo.branches[i];
      if (raw === undefined) continue;
      repoBranches[i] = classifyBranch(raw, repo, finalWorktreesByBranch, sessions, ledger, sessionsKnown);
    }
    for (const entry of repoBranches) {
      branches.push(entry);
      if (entry.merged) {
        mergedBranches.push({
          repository: repo.commonGitDir,
          branch: entry.name,
          tipOid: entry.tipOid,
          mergedInto: entry.mergedInto ?? repo.primaryRef,
          mergedIntoTipOid: entry.mergedIntoTipOid,
          reasons: entry.reasons.filter((item) => item.code === 'merged' || item.code === 'unique-commits'),
        });
      }
      pushItem(items, {
        id: entry.id,
        kind: 'branch',
        classification: entry.classification,
        reasons: entry.reasons,
        oid: entry.tipOid,
        ref: entry.name,
      });
    }
    for (const entry of finalWorktrees) {
      worktrees.push(entry);
      pushItem(items, {
        id: entry.id,
        kind: 'worktree',
        classification: entry.classification,
        reasons: entry.reasons,
        oid: entry.head,
        path: entry.path,
        ref: entry.branch,
      });
    }

    // Unique commits: keep every unmerged unique commit with its OID and subject.
    const uniqueMap = new Map<string, { branches: string[]; detachedSources: UniqueCommitEntry['detachedSources']; subject: string | null }>();
    const commitInfo = (oid: string) => {
      let info = uniqueMap.get(oid);
      if (info === undefined) {
        info = { branches: [], detachedSources: [], subject: commitSubject(repo, oid) };
        uniqueMap.set(oid, info);
      }
      return info;
    };
    for (const raw of repo.branches) {
      for (const oid of raw.uniqueCommitOids) {
        const info = commitInfo(oid);
        if (!info.branches.includes(raw.name)) info.branches.push(raw.name);
      }
    }
    for (const scan of repo.insideWorktrees) {
      const head = scan.fact.head;
      if (head === null) continue;
      const observed = detached.byPath.get(scan.path);
      if (observed === undefined) continue;
      for (const oid of observed.oids) {
        commitInfo(oid).detachedSources.push({ worktree: scan.path, head });
      }
    }
    for (const [oid, info] of [...uniqueMap.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      const entry: UniqueCommitEntry = {
        id: `commit:${repo.commonGitDir}:${oid}`,
        kind: 'unique-commit',
        repository: repo.commonGitDir,
        oid,
        branches: info.branches.sort(),
        detachedSources: info.detachedSources.sort((a, b) => a.worktree.localeCompare(b.worktree)),
        subject: info.subject,
        classification: 'keep',
        reasons: [
          ...(info.branches.length > 0 ? [reason(
            'unique-commit-preserve',
            `unmerged commit reachable from branch(es): ${info.branches.join(', ')}`,
          )] : []),
          ...(info.detachedSources.length > 0 ? [reason(
            'detached-unique-commit-preserve',
            'observed detached-only commit and its worktree references are protected',
          )] : []),
        ],
      };
      uniqueCommitEntries.push(entry);
      pushItem(items, {
        id: entry.id,
        kind: 'unique-commit',
        classification: entry.classification,
        reasons: entry.reasons,
        oid: entry.oid,
      });
    }
  }

  // In-use session resources.
  for (const session of sessions) {
    const unresolvedAssociation = unresolvedSessions.get(session);
    const reasons: Reason[] = [];
    let classification: Classification = 'keep';
    if (session.targetCode !== null) {
      reasons.push(
        reason(
          session.targetCode,
          session.targetDetail ?? 'session target is outside explicit roots or missing',
        ),
      );
      classification = 'manual-review';
    } else if (unresolvedAssociation !== undefined) {
      reasons.push(reason('session-association-unresolved', unresolvedAssociation));
      classification = 'manual-review';
    } else if (!session.stateKnown) {
      reasons.push(reason('session-state-unknown', 'session state is not established'));
      classification = 'manual-review';
    } else if (session.active) {
      reasons.push(
        reason(
          'in-use-session',
          `active session ${session.id}${session.owner !== null ? ` owned by ${session.owner}` : ''}`,
        ),
      );
      classification = 'keep';
    } else {
      reasons.push(reason('session-record-preserve', `session ${session.id} state=${session.state}`));
      classification = 'keep';
    }
    const entry: InUseResourceEntry = {
      id: `session:${session.id}`,
      kind: 'in-use-resource',
      resourceKind: 'session',
      sessionId: session.id,
      owner: session.owner,
      state: session.state,
      active: session.active,
      worktree: session.targetResolved !== null ? (toDisplayPath(session.targetResolved, rootReals) ?? session.targetResolved) : session.worktreeRaw,
      branch: session.branchRaw,
      targetInsideExplicitRoot: session.targetInsideRoot,
      sourceFile: session.sourceFile,
      sourceSha256: session.sourceSha256,
      classification,
      reasons,
    };
    inUseResources.push(entry);
    pushItem(items, {
      id: entry.id,
      kind: 'in-use-resource',
      classification: entry.classification,
      reasons: entry.reasons,
      path: entry.worktree,
      ref: entry.branch,
    });
  }

  // External ledger references.
  for (const record of ledger) {
    const reasons = record.reasons.length > 0 ? [...record.reasons] : [];
    let classification: Classification = 'keep';
    const bound = boundReferences.has(record);
    const usable = record.usableExternalEvidence && bound;
    if (!bound) reasons.push(reason('reference-target-unverified', 'no exact repository, resource and current commit binding was found'));
    if (!usable) {
      classification = 'manual-review';
      if (!reasons.some((item) => item.code === 'external-evidence-missing')) {
        if (reasons.length === 0) {
          reasons.push(reason('external-evidence-missing', 'reference does not prove usable external evidence'));
        }
      }
    } else {
      reasons.push(
        reason(
          'external-ledger-reference',
          `valid external ledger reference ${record.referenceId}`,
        ),
      );
    }
    const entry: ExternalLedgerReferenceEntry = {
      id: record.id,
      kind: 'external-ledger-reference',
      referenceId: record.referenceId,
      sourceFile: record.sourceFile,
      sourceSha256: record.sourceSha256,
      targetRepository: record.targetRepository,
      targetWorktree:
        record.targetWorktreeResolved !== null
          ? (toDisplayPath(record.targetWorktreeResolved, rootReals) ?? record.targetWorktreeResolved)
          : record.targetWorktreeRaw,
      targetBranch: record.targetBranch,
      targetCommit: record.targetCommit,
      owner: record.owner,
      ownerConfirmed: record.ownerConfirmed,
      artifact: record.artifact,
      artifactResolvedPath: record.artifactResolvedPath,
      artifactSize: record.artifactSize,
      artifactSha256: record.artifactSha256,
      expectedSha256: record.expectedSha256,
      usableExternalEvidence: usable,
      classification,
      reasons,
    };
    externalLedgerReferences.push(entry);
    pushItem(items, {
      id: entry.id,
      kind: 'external-ledger-reference',
      classification: entry.classification,
      reasons: entry.reasons,
      oid: entry.targetCommit,
      path: entry.targetWorktree,
      ref: entry.targetBranch,
    });
  }

  // Untracked evidence items.
  for (const entry of untrackedEvidence) {
    pushItem(items, {
      id: entry.id,
      kind: 'untracked-evidence',
      classification: entry.classification,
      reasons: entry.reasons,
      oid: entry.gitBlobOid,
      path: entry.path,
    });
  }

  const snapshotAfter = takeSnapshot(repos, rootReals);
  const readOnlyCheck = compareSnapshots(snapshotBefore, snapshotAfter);
  if (!readOnlyCheck.unchanged) {
    diagnostics.push({
      code: 'read-only-violation',
      message: `query changed repository state: ${readOnlyCheck.diffs.map((diff) => `${diff.kind}:${diff.target}`).join(', ')}`,
    });
  }

  return {
    schema: ARCHIVE_INVENTORY_SCHEMA,
    schemaVersion: ARCHIVE_INVENTORY_SCHEMA_VERSION,
    asOf,
    readOnly: true,
    noDeletionRecommendation: true,
    destructiveActions: [],
    guards: {
      readOnly: true,
      fileWrites: false,
      gitMutations: false,
      followsSymlinks: false,
      deletionRecommended: false,
    },
    roots: rootInfos,
    repositories,
    branches,
    mergedBranches,
    worktrees,
    uniqueCommits: uniqueCommitEntries,
    untrackedEvidence,
    inUseResources,
    externalLedgerReferences,
    items,
    summary: buildSummary(items),
    readOnlyCheck,
    diagnostics,
    rejectedInputs,
  };
}

function formatReasons(reasons: Reason[]): string {
  return reasons.map((item) => `${item.code}(${item.detail})`).join('; ');
}

export function renderArchiveInventoryHuman(report: ArchiveInventoryReport): string {
  const lines: string[] = [];
  lines.push(`${report.schema} (${report.schemaVersion}) read-only inventory`);
  lines.push(`asOf: ${report.asOf}`);
  lines.push('guards: readOnly=true fileWrites=false gitMutations=false followsSymlinks=false deletionRecommended=false');
  lines.push(`roots: ${report.roots.map((root) => root.resolved).join(', ')}`);
  for (const repo of report.repositories) {
    lines.push(
      `repository: commonDir=${repo.commonGitDir} primary=${repo.primaryRef}@${repo.primaryOid ?? 'unknown'}`,
    );
  }
  lines.push('branches:');
  for (const branch of report.branches) {
    const merged = branch.merged ? `merged=yes into=${branch.mergedInto}@${branch.mergedIntoTipOid ?? 'unknown'}` : 'merged=no';
    const unique = branch.uniqueCommitOids.length > 0 ? ` unique=${branch.uniqueCommitOids.join(',')}` : '';
    lines.push(
      `  [${branch.classification}] ${branch.name} tip=${branch.tipOid} ${merged}${unique} reasons=${formatReasons(branch.reasons)}`,
    );
  }
  if (report.mergedBranches.length > 0) {
    lines.push('merged branches:');
    for (const merged of report.mergedBranches) {
      lines.push(
        `  ${merged.branch} tip=${merged.tipOid} into=${merged.mergedInto}@${merged.mergedIntoTipOid ?? 'unknown'}`,
      );
    }
  }
  lines.push('unique commits:');
  for (const commit of report.uniqueCommits) {
    lines.push(
      `  [${commit.classification}] ${commit.oid} branches=${commit.branches.join(',')} subject=${commit.subject ?? '(unknown)'} reasons=${formatReasons(commit.reasons)}`,
    );
  }
  lines.push('worktrees:');
  for (const worktree of report.worktrees) {
    lines.push(
      `  [${worktree.classification}] ${worktree.path} branch=${worktree.branch ?? '(detached)'} head=${worktree.head ?? 'unknown'} dirty=${worktree.dirty ? 'yes' : 'no'} inUse=${worktree.inUse ? 'yes' : 'no'} reasons=${formatReasons(worktree.reasons)}`,
    );
  }
  lines.push('untracked evidence:');
  for (const evidence of report.untrackedEvidence) {
    lines.push(
      `  [${evidence.classification}] ${evidence.worktree}/${evidence.path} size=${evidence.size ?? 'unknown'} sha256=${evidence.sha256 ?? 'null'} blobOid=${evidence.gitBlobOid ?? 'null'} reasons=${formatReasons(evidence.reasons)}`,
    );
  }
  lines.push('in-use resources:');
  for (const resource of report.inUseResources) {
    lines.push(
      `  [${resource.classification}] session=${resource.sessionId} owner=${resource.owner ?? 'unknown'} state=${resource.state} worktree=${resource.worktree ?? 'unknown'} reasons=${formatReasons(resource.reasons)}`,
    );
  }
  lines.push('external ledger references:');
  for (const reference of report.externalLedgerReferences) {
    lines.push(
      `  [${reference.classification}] ${reference.referenceId} worktree=${reference.targetWorktree ?? '-'} branch=${reference.targetBranch ?? '-'} commit=${reference.targetCommit ?? '-'} artifact=${reference.artifact ?? '-'} sha256=${reference.artifactSha256 ?? 'null'} reasons=${formatReasons(reference.reasons)}`,
    );
  }
  lines.push(
    `summary: total=${report.summary.total} keep=${report.summary.byClassification.keep} pending-archive=${report.summary.byClassification['pending-archive']} manual-review=${report.summary.byClassification['manual-review']}`,
  );
  lines.push(
    `read-only check: unchanged=${report.readOnlyCheck.unchanged ? 'yes' : 'no'} checks=${report.readOnlyCheck.checks.length} before=${report.readOnlyCheck.beforeSnapshotSha256} after=${report.readOnlyCheck.afterSnapshotSha256}`,
  );
  for (const check of report.readOnlyCheck.checks) {
    lines.push(
      `  ${check.kind} ${check.target} equal=${check.equal ? 'yes' : 'no'} before=${check.beforeSha256} after=${check.afterSha256}`,
    );
  }
  if (report.diagnostics.length > 0) {
    lines.push('diagnostics:');
    for (const diagnostic of report.diagnostics) {
      lines.push(`  [${diagnostic.code}] ${diagnostic.message}${diagnostic.path !== undefined ? ` path=${diagnostic.path}` : ''}`);
    }
  }
  if (report.rejectedInputs.length > 0) {
    lines.push('rejected inputs:');
    for (const rejected of report.rejectedInputs) {
      lines.push(`  [${rejected.kind}] ${rejected.input} code=${rejected.code} detail=${rejected.detail}`);
    }
  }
  return `${lines.join('\n')}\n`;
}
