/**
 * Importable I/O service for offline run-evidence packs (PF-RUN-EVIDENCE-02).
 *
 * Moved from the standalone CLI (src/tools/run-evidence.ts) so the foreground
 * runner calls begin/seal in-process. Importing this module has no side effects:
 * it never reads argv, writes stdout or sets process.exitCode. The pure
 * classification/manifest logic stays in src/core/run-evidence.ts.
 */
import { closeSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, rmdirSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  CAPTURE_METADATA_FILE,
  CLAIM_FILE,
  MANIFEST_FILE,
  RAW_DIR,
  RAW_ROLES,
  SEAL_LOCK_FILE,
  assembleSummary,
  buildRunEvidenceManifest,
  captureMetadataManifestEntryForMissing,
  captureMetadataManifestEntryForPresent,
  captureMetadataPathInPack,
  emptyScopeEvaluation,
  evaluateCaptureMetadata,
  evaluateScope,
  fileManifestEntryForPresent,
  isRecord,
  isRunEvidenceClaim,
  isValidLabel,
  parseScopeTask,
  roleManifestEntryForMissing,
  roleManifestEntryForPresent,
  rolePath,
  roleStateMapFromEntries,
  scopeSnapshotsEqual,
  sha256Hex,
  taskPathInPack,
  verifyPackIntegrity,
} from '../core/run-evidence.ts';
import type {
  CaptureMetadataEvaluation,
  PackFileSnapshot,
  PackSnapshot,
  RoleManifestEntry,
  RunEvidenceClaim,
  RunEvidenceSummary,
  ScopeEvaluation,
  ScopeSnapshot,
  ScopeSnapshotChange,
  ScopeTask,
} from '../core/run-evidence.ts';

export class RunEvidenceInputError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'RunEvidenceInputError';
    this.code = code;
  }
}

export interface BeginRunEvidenceInput {
  root: string;
  label: string;
  workspace: string;
  taskPath: string;
  baseline: string;
  session: string;
  /** The admitted task bytes sha256 the caller already admitted; rejects a drifted task file. */
  expectedTaskSha256?: string;
}

export interface RunEvidenceBeginResult {
  schemaVersion: 1;
  ok: true;
  command: 'begin';
  label: string;
  invocationId: string;
  sessionId: string;
  workspace: string;
  baseline: string;
  taskSha256: string;
  claimPath: string;
  claimSha256: string;
}

export interface SealRunEvidenceInput {
  pack: string;
  capture: string;
}

export interface VerifyRunEvidenceInput {
  pack: string;
  out?: string;
}

export type RunEvidenceSealResult = RunEvidenceSummary & { pack: string };

export const RUNNER_CAPTURE_MISSING_REASONS: Readonly<Record<string, string>> = {
  final: 'no structured final observation is produced by the foreground runner',
  'budget-before': 'no raw budget-before snapshot role is produced by the foreground runner (the local budget gate records reserve/settle events but emits no raw before snapshot)',
  'budget-after': 'no raw budget-after snapshot role is produced by the foreground runner (the local budget gate records reserve/settle events but emits no raw after snapshot)',
  'session-trace': 'no native session trace is observed by the foreground runner',
};

export interface RunnerCaptureObservation {
  requestArgv: readonly string[];
  requestStdin: string;
  stdout: Uint8Array;
  stderr: Uint8Array;
  exitCode: number | null;
  durationMs: number;
  timedOut: boolean;
  signal: string | null;
  spawnError: string | null;
  localError: string | null;
}

/** Actual untruncated argv/stdin of the rendered command, as a deterministic JSON request snapshot. */
export function serializeRunEvidenceRequest(input: { argv: readonly string[]; stdin: string }): Buffer {
  return Buffer.from(JSON.stringify({ schemaVersion: 1, kind: 'run-evidence-request', argv: [...input.argv], stdin: input.stdin }, null, 2) + '\n', 'utf8');
}

/** Write the real process observation of one attempt into a capture directory outside pack and workspace. */
export function writeRunnerCaptureFiles(captureDir: string, observation: RunnerCaptureObservation): void {
  mkdirSync(captureDir, { recursive: true });
  writeFileSync(join(captureDir, 'request'), serializeRunEvidenceRequest({ argv: observation.requestArgv, stdin: observation.requestStdin }));
  writeFileSync(join(captureDir, 'stdout'), Buffer.from(observation.stdout));
  writeFileSync(join(captureDir, 'stderr'), Buffer.from(observation.stderr));
  const metadata = {
    schemaVersion: 1,
    exitCode: observation.exitCode,
    completion: null,
    outputComplete: null,
    usage: null,
    tempWrites: null,
    tempAllowlist: null,
    toolPermissions: null,
    missingRoles: { ...RUNNER_CAPTURE_MISSING_REASONS },
    durationMs: observation.durationMs,
    timedOut: observation.timedOut,
    signal: observation.signal,
    spawnError: observation.spawnError,
    localError: observation.localError,
  };
  writeFileSync(join(captureDir, CAPTURE_METADATA_FILE), JSON.stringify(metadata, null, 2) + '\n');
}

interface RunEvidenceBeginTarget {
  taskAbs: string;
  taskBytes: Uint8Array;
  taskRepoReal: string;
  workspaceReal: string;
}

function inspectRunEvidenceBeginTarget(input: {
  workspaceArg: string;
  taskArg: string;
  baseline: string;
  expectedTaskSha256?: string;
}): RunEvidenceBeginTarget {
  const workspaceArg = input.workspaceArg;
  const taskArg = input.taskArg;
  const baseline = input.baseline;
  const taskAbs = resolve(taskArg);
  const taskBytes = readRegularFile(taskAbs, 'TASK_READ_FAILED', 'task package');
  if (input.expectedTaskSha256 !== undefined && sha256Hex(taskBytes) !== input.expectedTaskSha256) {
    throw new RunEvidenceInputError('TASK_MISMATCH', 'task package bytes do not match the admitted task bytes: ' + taskAbs);
  }
  let taskObject: unknown;
  try {
    taskObject = JSON.parse(Buffer.from(taskBytes).toString('utf8'));
  } catch {
    throw new RunEvidenceInputError('TASK_INVALID', 'task package is not valid JSON: ' + taskAbs);
  }
  if (!isRecord(taskObject) || !isRecord(taskObject.repo) || typeof taskObject.repo.path !== 'string' || taskObject.repo.path === '') {
    throw new RunEvidenceInputError('TASK_INVALID', 'task.repo.path must be a non-empty string');
  }
  let taskRepoReal: string;
  try {
    taskRepoReal = realpathSync(taskObject.repo.path);
  } catch (error) {
    throw new RunEvidenceInputError('TASK_INVALID', 'task.repo.path does not resolve: ' + errorMessage(error));
  }
  const parsedTask = parseScopeTask(taskBytes);
  if (!parsedTask.ok) throw new RunEvidenceInputError('TASK_INVALID', 'task path/identity fields are invalid: ' + parsedTask.errors.join('; '));
  let workspaceReal: string;
  try {
    workspaceReal = realpathSync(resolve(workspaceArg));
  } catch (error) {
    throw new RunEvidenceInputError('WORKSPACE_NOT_FOUND', 'workspace does not resolve: ' + errorMessage(error));
  }
  if (workspaceReal === taskRepoReal) {
    throw new RunEvidenceInputError('WORKSPACE_NOT_INDEPENDENT', 'workspace realpath equals task.repo.path: ' + workspaceReal);
  }
  const inside = git(['rev-parse', '--is-inside-work-tree'], workspaceReal);
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') {
    throw new RunEvidenceInputError('WORKSPACE_NOT_CHECKOUT', 'workspace is not a git work tree: ' + workspaceReal);
  }
  const topReal = gitAbsoluteDir(workspaceReal, '--show-toplevel');
  if (topReal === null || topReal !== workspaceReal) {
    throw new RunEvidenceInputError('WORKSPACE_NOT_CHECKOUT_ROOT', 'workspace must be the root of its own checkout (toplevel ' + String(topReal) + ')');
  }
  const headResult = git(['rev-parse', 'HEAD'], workspaceReal);
  if (headResult.status !== 0) {
    throw new RunEvidenceInputError('WORKSPACE_HEAD_UNKNOWN', 'cannot resolve workspace HEAD: ' + gitFailureDetail(headResult));
  }
  const head = headResult.stdout.trim();
  if (head.toLowerCase() !== baseline.toLowerCase()) {
    throw new RunEvidenceInputError('BASELINE_MISMATCH', 'workspace HEAD ' + head + ' does not equal --baseline ' + baseline);
  }
  const statusResult = git(['status', '--porcelain=v1', '--untracked-files=all'], workspaceReal);
  if (statusResult.status !== 0) {
    throw new RunEvidenceInputError('WORKSPACE_STATUS_FAILED', 'cannot read workspace status: ' + gitFailureDetail(statusResult));
  }
  if (statusResult.stdout.trim() !== '') {
    const preview = statusResult.stdout.trim().split('\n').slice(0, 5).join('; ');
    throw new RunEvidenceInputError('WORKSPACE_DIRTY', 'workspace is not clean at begin: ' + preview);
  }
  const wsCommon = gitCommonDir(workspaceReal);
  const taskCommon = gitCommonDir(taskRepoReal);
  if (wsCommon !== null && taskCommon !== null && wsCommon === taskCommon) {
    throw new RunEvidenceInputError('WORKSPACE_NOT_INDEPENDENT', 'workspace shares the task repository git common dir: ' + wsCommon);
  }

  return { taskAbs, taskBytes, taskRepoReal, workspaceReal };
}

export interface RunEvidencePrecheckInput {
  root: string;
  label: string;
  workspace: string;
  taskPath: string;
  baseline: string;
  expectedTaskSha256?: string;
}

export interface RunEvidencePrecheckResult {
  workspace: string;
  baseline: string;
  taskPath: string;
  taskSha256: string;
}

/** Pure read-only validation of a runner workspace/label before any claim, root directory or ledger write. */
export function precheckRunEvidenceForRunner(input: RunEvidencePrecheckInput): RunEvidencePrecheckResult {
  if (!isValidLabel(input.label)) {
    throw new RunEvidenceInputError('USAGE', 'invalid label ' + JSON.stringify(input.label) + ': use one path segment matching [A-Za-z0-9][A-Za-z0-9._-]{0,127}');
  }
  const baseline = input.baseline.trim();
  if (baseline === '') throw new RunEvidenceInputError('USAGE', '--baseline must be non-empty');
  const target = inspectRunEvidenceBeginTarget({
    workspaceArg: input.workspace,
    taskArg: input.taskPath,
    baseline,
    ...(input.expectedTaskSha256 !== undefined ? { expectedTaskSha256: input.expectedTaskSha256 } : {}),
  });
  const rootLexical = resolve(input.root);
  const packDir = join(rootLexical, input.label);
  try {
    lstatSync(packDir);
    throw new RunEvidenceInputError('LABEL_ALREADY_CLAIMED', 'root+label is already occupied and its claim is untouched: ' + packDir);
  } catch (error) {
    if (error instanceof RunEvidenceInputError) throw error;
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') {
      // label directory does not exist yet: available
    } else if (code === 'ENOTDIR') {
      throw new RunEvidenceInputError('ROOT_INVALID', 'cannot use root directory ' + input.root + ': a path component is not a directory');
    } else {
      throw new RunEvidenceInputError('ROOT_INVALID', 'cannot use root directory ' + input.root + ': ' + errorMessage(error));
    }
  }
  return { workspace: target.workspaceReal, baseline, taskPath: target.taskAbs, taskSha256: sha256Hex(target.taskBytes) };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// ---------------------------------------------------------------------------
// Git facts (read-only)
// ---------------------------------------------------------------------------

interface GitResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error: string | null;
}

function git(args: string[], cwd: string): GitResult {
  const result = spawnSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error) return { status: null, stdout: '', stderr: '', error: result.error.message };
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '', error: null };
}

function gitFailureDetail(result: GitResult): string {
  if (result.error !== null) return result.error;
  const firstLine = result.stderr.trim().split('\n')[0] ?? '';
  return firstLine !== '' ? firstLine : 'git exit ' + String(result.status);
}

function parseNameStatusTokens(tokens: string[]): { changes: ScopeSnapshotChange[]; malformed: boolean } {
  const changes: ScopeSnapshotChange[] = [];
  let malformed = false;
  let index = 0;
  while (index < tokens.length) {
    const status = tokens[index] ?? '';
    if (status === '') {
      index += 1;
      continue;
    }
    const path = tokens[index + 1];
    if (path === undefined || path === '') {
      malformed = true;
      break;
    }
    changes.push({ status, path });
    index += 2;
  }
  return { changes, malformed };
}

interface GitScopeResult {
  ok: boolean;
  head: string | null;
  changes: ScopeSnapshotChange[];
  errors: string[];
}

function collectGitScope(workspace: string, baseline: string): GitScopeResult {
  const errors: string[] = [];
  const headResult = git(['rev-parse', 'HEAD'], workspace);
  if (headResult.status !== 0) {
    errors.push('git-head-unavailable: ' + gitFailureDetail(headResult));
    return { ok: false, head: null, changes: [], errors };
  }
  const head = headResult.stdout.trim();
  const diff = git(['-c', 'core.quotePath=false', 'diff', '--name-status', '-z', '--no-renames', baseline, '--'], workspace);
  if (diff.status !== 0) {
    errors.push('git-diff-unavailable: ' + gitFailureDetail(diff));
    return { ok: false, head, changes: [], errors };
  }
  const tracked = parseNameStatusTokens(diff.stdout.split('\0'));
  if (tracked.malformed) errors.push('git-diff-malformed');
  const untracked = git(['-c', 'core.quotePath=false', 'ls-files', '--others', '--exclude-standard', '-z'], workspace);
  if (untracked.status !== 0) errors.push('git-untracked-unavailable: ' + gitFailureDetail(untracked));
  const merged = new Map<string, string>();
  for (const change of tracked.changes) merged.set(change.path, change.status);
  if (untracked.status === 0) {
    for (const path of untracked.stdout.split('\0')) {
      if (path !== '' && !merged.has(path)) merged.set(path, '??');
    }
  }
  const changes = [...merged.entries()]
    .map(([path, status]) => ({ path, status }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return { ok: errors.length === 0, head, changes, errors };
}

function gitCommonDir(dir: string): string | null {
  const result = git(['rev-parse', '--git-common-dir'], dir);
  if (result.status !== 0) return null;
  const raw = result.stdout.trim();
  if (raw === '') return null;
  try {
    return realpathSync(isAbsolute(raw) ? raw : resolve(dir, raw));
  } catch {
    return null;
  }
}

function gitAbsoluteDir(dir: string, flag: '--absolute-git-dir' | '--show-toplevel'): string | null {
  const result = git(['rev-parse', flag], dir);
  if (result.status !== 0) return null;
  const raw = result.stdout.trim();
  if (raw === '') return null;
  try {
    return realpathSync(resolve(raw));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Filesystem helpers
// ---------------------------------------------------------------------------

function writeBytesExclusive(absPath: string, bytes: Uint8Array, mode = 0o600): void {
  const fd = openSync(absPath, 'wx', mode);
  try {
    let offset = 0;
    while (offset < bytes.length) {
      const written = writeSync(fd, bytes, offset, bytes.length - offset);
      if (written <= 0) throw new Error('short write while writing ' + absPath);
      offset += written;
    }
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function writeFileAtomicExclusive(targetPath: string, bytes: Uint8Array): void {
  const dir = dirname(targetPath);
  const tempPath = join(dir, '.tmp-' + String(process.pid) + '-' + randomBytes(6).toString('hex'));
  writeBytesExclusive(tempPath, bytes);
  try {
    try {
      linkSync(tempPath, targetPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new RunEvidenceInputError('ALREADY_SEALED', 'refusing to overwrite existing manifest: ' + targetPath);
      }
      throw error;
    }
  } finally {
    try {
      unlinkSync(tempPath);
    } catch {
      // best-effort cleanup of the temp link
    }
  }
  try {
    const dirFd = openSync(dir, 'r');
    try {
      fsyncSync(dirFd);
    } finally {
      closeSync(dirFd);
    }
  } catch {
    // directory fsync is best-effort on platforms that do not allow opening a directory
  }
}

function pathExists(absPath: string): boolean {
  try {
    lstatSync(absPath);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ENOENT';
  }
}

function readRegularFile(absPath: string, code: string, label: string): Uint8Array {
  let stat;
  try {
    stat = lstatSync(absPath);
  } catch (error) {
    throw new RunEvidenceInputError(code, 'cannot read ' + label + ' ' + absPath + ': ' + errorMessage(error));
  }
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new RunEvidenceInputError(code, label + ' is not a regular file: ' + absPath);
  }
  try {
    return readFileSync(absPath);
  } catch (error) {
    throw new RunEvidenceInputError(code, 'cannot read ' + label + ' ' + absPath + ': ' + errorMessage(error));
  }
}

function insidePath(root: string, candidate: string): boolean {
  const rel = relative(root, candidate);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

// ---------------------------------------------------------------------------
// begin
// ---------------------------------------------------------------------------

export function beginRunEvidence(input: BeginRunEvidenceInput): RunEvidenceBeginResult {
  const root = input.root;
  const label = input.label;
  const workspaceArg = input.workspace;
  const taskArg = input.taskPath;
  const baseline = input.baseline.trim();
  const sessionId = input.session;
  if (!isValidLabel(label)) {
    throw new RunEvidenceInputError('USAGE', 'invalid label ' + JSON.stringify(label) + ': use one path segment matching [A-Za-z0-9][A-Za-z0-9._-]{0,127}');
  }
  if (sessionId.trim() === '' || baseline === '') throw new RunEvidenceInputError('USAGE', '--session and --baseline must be non-empty');
  let rootAbs = resolve(root);
  try {
    mkdirSync(rootAbs, { recursive: true });
    rootAbs = realpathSync(rootAbs);
  } catch (error) {
    throw new RunEvidenceInputError('ROOT_INVALID', 'cannot use root directory ' + root + ': ' + errorMessage(error));
  }
  const packDir = join(rootAbs, label);
  const target = inspectRunEvidenceBeginTarget({
    workspaceArg,
    taskArg,
    baseline,
    ...(input.expectedTaskSha256 !== undefined ? { expectedTaskSha256: input.expectedTaskSha256 } : {}),
  });
  const { taskAbs, taskBytes, workspaceReal } = target;
  const claim: RunEvidenceClaim = {
    schemaVersion: 1,
    kind: 'run-evidence-claim',
    label,
    invocationId: randomUUID(),
    sessionId,
    workspace: workspaceReal,
    baseline,
    taskSha256: sha256Hex(taskBytes),
    taskPath: taskAbs,
    taskBase64: Buffer.from(taskBytes).toString('base64'),
  };
  try {
    mkdirSync(packDir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new RunEvidenceInputError('LABEL_ALREADY_CLAIMED', 'root+label is already occupied and its claim is untouched: ' + packDir);
    }
    throw new RunEvidenceInputError('CLAIM_CREATE_FAILED', 'cannot create label directory ' + packDir + ': ' + errorMessage(error));
  }
  const claimBytes = Buffer.from(JSON.stringify(claim, null, 2) + '\n', 'utf8');
  try {
    writeBytesExclusive(join(packDir, CLAIM_FILE), claimBytes);
  } catch (error) {
    try {
      unlinkSync(join(packDir, CLAIM_FILE));
    } catch {
      // claim file was not created
    }
    try {
      rmdirSync(packDir);
    } catch {
      // directory was not created by this attempt or is not empty
    }
    if (error instanceof RunEvidenceInputError) throw error;
    throw new RunEvidenceInputError('CLAIM_CREATE_FAILED', 'cannot write claim: ' + errorMessage(error));
  }
  return {
    schemaVersion: 1,
    ok: true,
    command: 'begin',
    label: claim.label,
    invocationId: claim.invocationId,
    sessionId: claim.sessionId,
    workspace: claim.workspace,
    baseline: claim.baseline,
    taskSha256: claim.taskSha256,
    claimPath: join(packDir, CLAIM_FILE),
    claimSha256: sha256Hex(claimBytes),
  };
}
// ---------------------------------------------------------------------------
// seal
// ---------------------------------------------------------------------------

function readClaimFromPack(packAbs: string): { claim: RunEvidenceClaim; claimBytes: Uint8Array } {
  const claimPath = join(packAbs, CLAIM_FILE);
  const claimBytes = readRegularFile(claimPath, 'CLAIM_MISSING', 'claim file');
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(claimBytes).toString('utf8'));
  } catch {
    throw new RunEvidenceInputError('CLAIM_INVALID', 'claim.json is not valid JSON: ' + claimPath);
  }
  if (!isRunEvidenceClaim(parsed)) throw new RunEvidenceInputError('CLAIM_INVALID', 'claim.json does not match the run-evidence claim schema');
  return { claim: parsed, claimBytes };
}

function readCaptureMetadata(captureAbs: string): { bytes: Uint8Array | null; evaluation: CaptureMetadataEvaluation } {
  const metaPath = join(captureAbs, CAPTURE_METADATA_FILE);
  let bytes: Uint8Array | null = null;
  try {
    const stat = lstatSync(metaPath);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      throw new RunEvidenceInputError('CAPTURE_INVALID', 'capture metadata is not a regular file: ' + metaPath);
    }
    bytes = readFileSync(metaPath);
  } catch (error) {
    if (error instanceof RunEvidenceInputError) throw error;
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new RunEvidenceInputError('CAPTURE_INVALID', 'cannot read capture metadata: ' + errorMessage(error));
    }
  }
  return { bytes, evaluation: evaluateCaptureMetadata(bytes) };
}

function buildScope(input: {
  claim: RunEvidenceClaim;
  task: ScopeTask;
  metadata: CaptureMetadataEvaluation;
}): { scope: ScopeEvaluation; snapshot: ScopeSnapshot } | { scope: null; error: string } {
  const gitScope = collectGitScope(input.claim.workspace, input.claim.baseline);
  if (!gitScope.ok || gitScope.head === null) {
    return { scope: null, error: gitScope.errors.join('; ') || 'git scope unavailable' };
  }
  const scope = evaluateScope({
    allowedPaths: input.task.allowedPaths,
    forbiddenPaths: input.task.forbiddenPaths,
    baseline: input.claim.baseline,
    head: gitScope.head,
    changes: gitScope.changes,
    metadata: input.metadata,
  });
  if (gitScope.errors.length > 0) {
    scope.errors.push(...gitScope.errors);
    scope.status = 'unverified';
  }
  return {
    scope,
    snapshot: { baseline: input.claim.baseline, head: gitScope.head, changes: gitScope.changes },
  };
}

export function sealRunEvidence(input: SealRunEvidenceInput): RunEvidenceSealResult {
  const packAbs = resolve(input.pack);
  const captureAbs = resolve(input.capture);
  let packStat;
  try {
    packStat = lstatSync(packAbs);
  } catch (error) {
    throw new RunEvidenceInputError('PACK_MISSING', 'pack directory does not exist: ' + packAbs + ' (' + errorMessage(error) + ')');
  }
  if (packStat.isSymbolicLink() || !packStat.isDirectory()) {
    throw new RunEvidenceInputError('PACK_INVALID', 'pack path is not a real directory (symlinks are not followed): ' + packAbs);
  }
  const { claim, claimBytes } = readClaimFromPack(packAbs);
  if (claim.label !== basename(packAbs)) {
    throw new RunEvidenceInputError('CLAIM_INVALID', 'claim label ' + JSON.stringify(claim.label) + ' does not match pack directory name ' + JSON.stringify(basename(packAbs)));
  }
  if (pathExists(join(packAbs, MANIFEST_FILE))) {
    throw new RunEvidenceInputError('ALREADY_SEALED', 'pack is already sealed; refusing to seal or rewrite again: ' + join(packAbs, MANIFEST_FILE));
  }
  let captureStat;
  try {
    captureStat = lstatSync(captureAbs);
  } catch (error) {
    throw new RunEvidenceInputError('CAPTURE_INVALID', 'capture directory does not exist: ' + captureAbs + ' (' + errorMessage(error) + ')');
  }
  if (captureStat.isSymbolicLink() || !captureStat.isDirectory()) {
    throw new RunEvidenceInputError('CAPTURE_INVALID', 'capture path is not a real directory: ' + captureAbs);
  }
  const taskBytes = Buffer.from(claim.taskBase64, 'base64');
  if (sha256Hex(taskBytes) !== claim.taskSha256) {
    throw new RunEvidenceInputError('CLAIM_INVALID', 'claim task bytes do not match claim.taskSha256');
  }
  const parsedTask = parseScopeTask(taskBytes);
  if (!parsedTask.ok) throw new RunEvidenceInputError('CLAIM_INVALID', 'claimed task is invalid: ' + parsedTask.errors.join('; '));
  const task = parsedTask.task;
  const lockPath = join(packAbs, SEAL_LOCK_FILE);
  let lockFd: number | null = null;
  let locked = false;
  try {
    lockFd = openSync(lockPath, 'wx', 0o600);
    locked = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new RunEvidenceInputError('SEAL_IN_PROGRESS', 'another seal holds the pack lock: ' + lockPath);
    }
    throw new RunEvidenceInputError('SEAL_LOCK_FAILED', 'cannot create seal lock: ' + errorMessage(error));
  } finally {
    if (lockFd !== null) closeSync(lockFd);
  }
  let summary: RunEvidenceSummary;
  try {
    if (pathExists(join(packAbs, MANIFEST_FILE))) {
      throw new RunEvidenceInputError('ALREADY_SEALED', 'pack is already sealed; refusing to seal or rewrite again');
    }
    const entries = readdirSync(packAbs).filter((name) => name !== CLAIM_FILE && name !== SEAL_LOCK_FILE);
    if (entries.length > 0) {
      throw new RunEvidenceInputError('PACK_NOT_CLEAN', 'unsealed pack must contain only claim.json before sealing; found: ' + entries.join(', '));
    }
    const metadataRead = readCaptureMetadata(captureAbs);
    const metadata = metadataRead.evaluation;
    const roleEntries: RoleManifestEntry[] = [];
    const roleBytes = new Map<string, Uint8Array>();
    for (const role of RAW_ROLES) {
      const sourcePath = join(captureAbs, role);
      let bytes: Uint8Array | null = null;
      try {
        const stat = lstatSync(sourcePath);
        if (stat.isSymbolicLink() || !stat.isFile()) {
          throw new RunEvidenceInputError('CAPTURE_INVALID', 'capture role ' + role + ' is not a regular file: ' + sourcePath);
        }
        bytes = readFileSync(sourcePath);
      } catch (error) {
        if (error instanceof RunEvidenceInputError) throw error;
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
          throw new RunEvidenceInputError('CAPTURE_INVALID', 'cannot read capture role ' + role + ': ' + errorMessage(error));
        }
      }
      if (bytes === null) {
        const reason = metadata.missingReasons[role] ?? 'capture file absent: role ' + role + ' was not produced';
        roleEntries.push(roleManifestEntryForMissing(role, reason));
      } else {
        roleEntries.push(roleManifestEntryForPresent(role, rolePath(role), bytes));
        roleBytes.set(role, bytes);
      }
    }
    const built = buildScope({ claim, task, metadata });
    if (built.scope === null) {
      throw new RunEvidenceInputError('GIT_SCOPE_UNAVAILABLE', 'cannot compute real git diff for workspace ' + claim.workspace + ': ' + built.error);
    }
    mkdirSync(join(packAbs, RAW_DIR));
    writeBytesExclusive(join(packAbs, taskPathInPack()), Buffer.from(taskBytes));
    if (metadataRead.bytes !== null) {
      writeBytesExclusive(join(packAbs, captureMetadataPathInPack()), metadataRead.bytes);
    }
    for (const role of RAW_ROLES) {
      const bytes = roleBytes.get(role);
      if (bytes !== undefined) writeBytesExclusive(join(packAbs, rolePath(role)), bytes);
    }
    const files = [fileManifestEntryForPresent('task', taskPathInPack(), taskBytes)];
    const captureMetadataEntry =
      metadataRead.bytes !== null
        ? captureMetadataManifestEntryForPresent(captureMetadataPathInPack(), metadataRead.bytes)
        : captureMetadataManifestEntryForMissing('capture metadata file ' + CAPTURE_METADATA_FILE + ' was not present in the capture directory');
    const manifest = buildRunEvidenceManifest({
      claim,
      claimSha256: sha256Hex(claimBytes),
      exitCode: metadata.exitCode.valid && metadata.exitCode.value !== null ? metadata.exitCode.value : null,
      completion: metadata.completion.valid && metadata.completion.value !== null ? metadata.completion.value : null,
      roles: roleEntries,
      files,
      captureMetadata: captureMetadataEntry,
      scope: built.snapshot,
    });
    const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    writeFileAtomicExclusive(join(packAbs, MANIFEST_FILE), manifestBytes);
    if (locked) {
      try {
        unlinkSync(lockPath);
      } catch {
        // lock release is best-effort before snapshotting
      }
      locked = false;
    }
    const snapshotRead = readPackSnapshot(packAbs);
    const integrity = verifyPackIntegrity(snapshotRead.snapshot);
    const verificationErrors = [...integrity.errors];
    if (snapshotRead.rootError !== null) verificationErrors.unshift(snapshotRead.rootError);
    summary = assembleSummary({
      command: 'seal',
      verificationErrors,
      manifest: integrity.manifest,
      manifestSha256: integrity.manifestSha256,
      metadata,
      roleStates: roleStateMapFromEntries(roleEntries),
      scope: built.scope,
    });
  } finally {
    if (locked) {
      try {
        unlinkSync(lockPath);
      } catch {
        // lock release is best-effort after the seal attempt ended
      }
    }
  }
  return { ...summary, pack: packAbs };
}

// ---------------------------------------------------------------------------
// Pack snapshot + verify
// ---------------------------------------------------------------------------

function readPackSnapshot(packRoot: string): { snapshot: PackSnapshot; rootError: string | null } {
  let rootStat;
  try {
    rootStat = lstatSync(packRoot);
  } catch {
    return { snapshot: { files: [], nonRegular: [] }, rootError: 'pack-missing' };
  }
  if (rootStat.isSymbolicLink()) return { snapshot: { files: [], nonRegular: [] }, rootError: 'pack-root-symlink' };
  if (!rootStat.isDirectory()) return { snapshot: { files: [], nonRegular: [] }, rootError: 'pack-root-not-directory' };
  const files: PackFileSnapshot[] = [];
  const nonRegular: string[] = [];
  const walk = (relativeDir: string): void => {
    const absDir = relativeDir === '' ? packRoot : join(packRoot, relativeDir);
    let entries: string[];
    try {
      entries = readdirSync(absDir);
    } catch {
      nonRegular.push(relativeDir === '' ? '.' : relativeDir);
      return;
    }
    entries.sort();
    for (const name of entries) {
      const rel = relativeDir === '' ? name : relativeDir + '/' + name;
      const abs = join(packRoot, rel);
      let stat;
      try {
        stat = lstatSync(abs);
      } catch {
        nonRegular.push(rel);
        continue;
      }
      if (stat.isSymbolicLink()) {
        nonRegular.push(rel);
        continue;
      }
      if (stat.isDirectory()) {
        walk(rel);
        continue;
      }
      if (!stat.isFile()) {
        nonRegular.push(rel);
        continue;
      }
      try {
        files.push({ path: rel, bytes: readFileSync(abs) });
      } catch {
        nonRegular.push(rel);
      }
    }
  };
  walk('');
  return { snapshot: { files, nonRegular }, rootError: null };
}

function ensureOutSafe(packAbs: string, outAbs: string): void {
  if (insidePath(packAbs, outAbs)) {
    throw new RunEvidenceInputError('OUT_PROTECTED', '--out must not point inside the evidence pack: ' + outAbs);
  }
  let packReal = packAbs;
  try {
    packReal = realpathSync(packAbs);
  } catch {
    // keep the lexical pack path when the pack is absent
  }
  const parent = dirname(outAbs);
  let parentReal = parent;
  try {
    parentReal = realpathSync(parent);
  } catch {
    // parent does not exist yet; lexical containment was already checked above
  }
  const outViaReal = join(parentReal, basename(outAbs));
  if (insidePath(packReal, outViaReal)) {
    throw new RunEvidenceInputError('OUT_PROTECTED', '--out resolves inside the evidence pack: ' + outAbs);
  }
  let exists = false;
  try {
    lstatSync(outAbs);
    exists = true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') exists = true;
  }
  if (exists) {
    throw new RunEvidenceInputError('OUTPUT_EXISTS', 'refusing to overwrite existing --out without explicit force: ' + outAbs);
  }
}

export function verifyRunEvidence(input: VerifyRunEvidenceInput): RunEvidenceSealResult {
  const packAbs = resolve(input.pack);
  const snapshotRead = readPackSnapshot(packAbs);
  const integrity = verifyPackIntegrity(snapshotRead.snapshot);
  const verificationErrors = [...integrity.errors];
  if (snapshotRead.rootError !== null) verificationErrors.unshift(snapshotRead.rootError);
  const manifest = integrity.manifest;
  const metadata = evaluateCaptureMetadata(integrity.captureMetadataBytes);
  let scope: ScopeEvaluation;
  if (verificationErrors.length === 0 && manifest !== null && integrity.taskBytes !== null) {
    const parsedTask = parseScopeTask(integrity.taskBytes);
    if (!parsedTask.ok) {
      verificationErrors.push(...parsedTask.errors.map((entry) => 'task-invalid: ' + entry));
      scope = emptyScopeEvaluation(['task-invalid']);
    } else {
      const gitScope = collectGitScope(manifest.workspace, manifest.baseline);
      if (gitScope.ok && gitScope.head !== null) {
        const liveSnapshot: ScopeSnapshot = { baseline: manifest.baseline, head: gitScope.head, changes: gitScope.changes };
        scope = evaluateScope({
          allowedPaths: parsedTask.task.allowedPaths,
          forbiddenPaths: parsedTask.task.forbiddenPaths,
          baseline: manifest.baseline,
          head: gitScope.head,
          changes: gitScope.changes,
          metadata,
        });
        if (gitScope.errors.length > 0) {
          scope.errors.push(...gitScope.errors);
          scope.status = 'unverified';
        }
        if (!scopeSnapshotsEqual(liveSnapshot, manifest.scope)) {
          verificationErrors.push('scope-snapshot-mismatch: real git diff no longer matches the sealed scope snapshot');
        }
      } else {
        const errors = gitScope.errors.length > 0 ? gitScope.errors : ['git-scope-unavailable'];
        verificationErrors.push(...errors);
        scope = emptyScopeEvaluation(errors);
      }
    }
  } else {
    scope = emptyScopeEvaluation(verificationErrors.length > 0 ? ['evidence-integrity-failed'] : ['scope-unavailable']);
  }
  const summary = assembleSummary({
    command: 'verify',
    verificationErrors,
    manifest,
    manifestSha256: integrity.manifestSha256,
    metadata,
    roleStates: integrity.roleStates,
    scope,
  });
  const outArg = input.out;
  if (outArg !== undefined) {
    const outAbs = resolve(outArg);
    ensureOutSafe(packAbs, outAbs);
    const derivedText = JSON.stringify(summary, null, 2) + '\n';
    try {
      writeBytesExclusive(outAbs, Buffer.from(derivedText, 'utf8'));
    } catch (error) {
      throw new RunEvidenceInputError('OUTPUT_WRITE_FAILED', 'cannot write derived analysis to ' + outAbs + ': ' + errorMessage(error));
    }
  }
  return { ...summary, pack: packAbs };
}
