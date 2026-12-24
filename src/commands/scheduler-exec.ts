/**
 * Local scheduler execution orchestration: read-only auditor gates, isolated
 * git worktrees/clones, enqueue preflight and budgeted dispatch backends.
 *
 * Wave 1C intentionally never imports scheduler.ts / scheduler-router.ts /
 * scheduler-store.ts (Wave 1A/1B land in parallel). All judgements reuse the
 * existing project-flow modules rather than copying them.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { TextDecoder } from 'node:util';
import { writeFileAtomic } from '../core/atomic.ts';
import {
  diffSnapshots,
  gitHeadOf,
  gitIsAncestor,
  gitOut,
  gitRun,
  gitWorktreeClean,
  parseReviewConclusion,
  sha256Bytes,
  snapshotDigest,
  snapshotWorktree,
} from '../core/dual-seat.ts';
import type { WorktreeSnapshot } from '../core/dual-seat.ts';
import { matchesAny } from '../core/glob.ts';
import {
  ModelsConfigError,
  parseModelsConfig,
  resolveProfile,
  resolveRoleProfile,
} from '../core/models.ts';
import { parsePlannerIntakeSnapshot, projectPlannerIntake } from '../core/planner-intake.ts';
import { extractTaskRefsFromPlanText } from '../core/progress.ts';
import { runBudgetRequestId } from '../core/run-budget.ts';
import {
  isSafeFrozenInputPath,
  mergeTaskPreflightFrozenInputs,
  preflightTaskPackage,
} from '../core/task-preflight.ts';
import type {
  TaskPreflightBookSnapshot,
  TaskPreflightFinding,
  TaskPreflightFrozenFileFacts,
} from '../core/task-preflight.ts';
import { runDeliveryCheck } from './delivery-check.ts';
import { buildDispatchPrompt } from './dispatch.ts';
import { resolveRunBudget, reserveRunBudgetAttempt, settleRunBudgetAttempt } from './run-budget.ts';
import { runTask } from './run.ts';
import { validateTaskFile } from './task.ts';
import {
  SchedulerBridgeError,
  runBridgeCommand,
  validateDispatchEnvelope,
  writeManualBridgeOutbox,
} from '../core/scheduler-bridge.ts';
import type {
  BackendKind,
  DispatchEnvelope,
  DispatchFailureKind,
  DispatchOutcome,
} from '../core/scheduler-bridge.ts';

export interface EnqueuePreflightCheckItem {
  check: 'approval_and_plan_hash' | 'intake_snapshot' | 'setup_commit' | 'task_preflight' | 'audit_pair_coverage';
  ok: boolean;
  code: string;
  message: string;
  taskId?: string;
}

export interface EnqueuePreflightResult {
  ok: boolean;
  checks: EnqueuePreflightCheckItem[];
  taskDescriptors: Array<{
    id: string;
    role: 'builder' | 'ops' | 'auditor' | 'reviewer';
    readOnly: boolean;
    dependsOn: string[];
    allowedPaths: string[];
    forbiddenPaths: string[];
    taskPath: string;
    bookPath: string;
    receiptPath: string;
    auditTargets?: string[];
  }>;
}

export interface PreparedWorktree {
  workdir: string;
  setupCommit: string;
  head: string;
  baselineSnapshotDigest: string;
}

export interface PreparedAuditorClone {
  workdir: string;
  targetCommit: string;
  head: string;
  baselineSnapshot: WorktreeSnapshot;
  baselineSnapshotDigest: string;
}

export interface AuditedCloneVerification {
  ok: boolean;
  headUnchanged: boolean;
  unexpectedChanges: Array<{ path: string; kind: string }>;
  auditConclusion: 'ACCEPTED_WITH_LIMITATION' | 'CHANGES_REQUESTED' | 'BLOCKED' | null;
  conclusionError?: string;
}

export type ScheduledDispatchResult = {
  status: 'completed' | 'async_pending' | 'manual_outbox' | 'dry_run' | 'budget_denied' | 'blocked';
  outcome?: DispatchOutcome;
  outboxPath?: string;
  sessionRef?: string;
  budgetError?: { code: string; message: string };
};

const ROLES = ['builder', 'ops', 'auditor', 'reviewer'] as const;
const ROLE_SET: readonly string[] = ROLES;
const TASK_DIR = 'docs/engineering/tasks';
const HEX40 = /^[0-9a-f]{40}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const SAFE_TOKEN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isReviewRole(role: string): boolean {
  return role === 'auditor' || role === 'reviewer';
}

// --- read-only auditor gate ------------------------------------------------

export function assertAllAuditorsReadOnly(
  modelsPath: string,
  role: string,
  profileOverride?: string,
): { ok: true; profile: string; candidates: string[] } | { ok: false; code: 'AUDITOR_NOT_READONLY' | 'MODELS_CONFIG_ERROR'; message: string } {
  const requestedProfile = profileOverride !== undefined && profileOverride.trim() !== '' ? profileOverride.trim() : undefined;
  if (!isReviewRole(role)) {
    return { ok: true, profile: requestedProfile ?? role, candidates: [] };
  }
  let config: ReturnType<typeof parseModelsConfig>;
  try {
    const raw = readFileSync(modelsPath, 'utf8');
    config = parseModelsConfig(raw, modelsPath);
  } catch (error) {
    return { ok: false, code: 'MODELS_CONFIG_ERROR', message: `cannot load models config ${modelsPath}: ${errorMessage(error)}` };
  }
  let profile: string;
  try {
    profile = requestedProfile ?? resolveRoleProfile(config, role);
  } catch (error) {
    if (error instanceof ModelsConfigError) {
      return { ok: false, code: 'MODELS_CONFIG_ERROR', message: error.message };
    }
    return { ok: false, code: 'MODELS_CONFIG_ERROR', message: errorMessage(error) };
  }
  let candidates: string[];
  try {
    candidates = resolveProfile(config, profile);
  } catch (error) {
    return { ok: false, code: 'MODELS_CONFIG_ERROR', message: errorMessage(error) };
  }
  if (candidates.length === 0) {
    return { ok: false, code: 'MODELS_CONFIG_ERROR', message: `profile "${profile}" has no candidate models for role "${role}"` };
  }
  for (const alias of candidates) {
    const entry = config.models[alias];
    if (entry === undefined) {
      return { ok: false, code: 'MODELS_CONFIG_ERROR', message: `profile "${profile}" references unknown model alias "${alias}"` };
    }
    const executor = config.executors[entry.executor];
    if (executor === undefined) {
      return { ok: false, code: 'MODELS_CONFIG_ERROR', message: `model alias "${alias}" references unknown executor "${entry.executor}"` };
    }
    if (executor.readOnly !== true) {
      return {
        ok: false,
        code: 'AUDITOR_NOT_READONLY',
        message: `candidate "${alias}" of profile "${profile}" resolves to a writable executor for role "${role}"`,
      };
    }
  }
  return { ok: true, profile, candidates };
}

// --- isolated worktrees and read-only clones -------------------------------

function claimFolder(stateDir: string, collection: 'worktrees' | 'clones', taskId: string, claimId: string): string {
  if (!SAFE_TOKEN.test(taskId)) throw new Error(`invalid taskId for ${collection}: ${taskId}`);
  if (!SAFE_TOKEN.test(claimId)) throw new Error(`invalid claimId for ${collection}: ${claimId}`);
  const claimShort = claimId.slice(0, 8);
  const base = resolve(stateDir);
  return join(base, collection, `${taskId}-${claimShort}`);
}

export function prepareBuilderWorktree(input: {
  repoDir: string;
  stateDir: string;
  taskId: string;
  claimId: string;
  setupCommit: string;
}): PreparedWorktree {
  if (!HEX40.test(input.setupCommit)) throw new Error('setupCommit must be 40 lowercase hex characters');
  const repoDir = resolve(input.repoDir);
  const workdir = claimFolder(input.stateDir, 'worktrees', input.taskId, input.claimId);
  if (existsSync(workdir)) throw new Error(`builder worktree already exists: ${workdir}`);
  mkdirSync(dirname(workdir), { recursive: true });
  const added = gitRun(repoDir, ['worktree', 'add', '--detach', '--quiet', workdir, input.setupCommit]);
  if (!added.ok) {
    throw new Error(`git worktree add failed: ${(added.stderr || added.stdout).trim()}`);
  }
  const head = gitHeadOf(workdir);
  if (head === null) throw new Error(`cannot resolve HEAD of created worktree ${workdir}`);
  const baselineSnapshotDigest = snapshotDigest(snapshotWorktree(workdir));
  return { workdir, setupCommit: input.setupCommit, head, baselineSnapshotDigest };
}

export function prepareAuditorReadOnlyClone(input: {
  repoDir: string;
  stateDir: string;
  taskId: string;
  claimId: string;
  targetCommit: string;
}): PreparedAuditorClone {
  if (!HEX40.test(input.targetCommit)) throw new Error('targetCommit must be 40 lowercase hex characters');
  const repoDir = resolve(input.repoDir);
  const workdir = claimFolder(input.stateDir, 'clones', input.taskId, input.claimId);
  if (existsSync(workdir)) throw new Error(`auditor clone already exists: ${workdir}`);
  mkdirSync(dirname(workdir), { recursive: true });
  const cloned = gitRun(dirname(workdir), ['clone', '--no-hardlinks', '--quiet', '--no-checkout', repoDir, workdir]);
  if (!cloned.ok) {
    throw new Error(`git clone failed: ${(cloned.stderr || cloned.stdout).trim()}`);
  }
  const checkedOut = gitRun(workdir, ['checkout', '--detach', '--quiet', input.targetCommit]);
  if (!checkedOut.ok) {
    throw new Error(`git checkout --detach ${input.targetCommit} failed: ${(checkedOut.stderr || checkedOut.stdout).trim()}`);
  }
  const head = gitHeadOf(workdir);
  if (head === null || head !== input.targetCommit) {
    throw new Error(`auditor clone HEAD ${String(head)} did not resolve to targetCommit ${input.targetCommit}`);
  }
  const baselineSnapshot = snapshotWorktree(workdir);
  return {
    workdir,
    targetCommit: input.targetCommit,
    head,
    baselineSnapshot,
    baselineSnapshotDigest: snapshotDigest(baselineSnapshot),
  };
}

export function verifyAuditorReadOnlyClone(input: {
  clone: PreparedAuditorClone;
  allowedPaths: readonly string[];
  receiptAbsPath: string;
}): AuditedCloneVerification {
  const { clone, allowedPaths, receiptAbsPath } = input;
  const after = snapshotWorktree(clone.workdir);
  const changes = diffSnapshots(clone.baselineSnapshot, after);
  const unexpectedChanges: Array<{ path: string; kind: string }> = [];
  for (const change of changes) {
    let allowed = false;
    try {
      allowed = matchesAny(allowedPaths, change.path);
    } catch {
      allowed = false;
    }
    if (!allowed) unexpectedChanges.push({ path: change.path, kind: change.change });
  }
  const currentHead = gitHeadOf(clone.workdir);
  const headUnchanged = currentHead !== null && currentHead === clone.head && currentHead === clone.targetCommit;
  let auditConclusion: AuditedCloneVerification['auditConclusion'] = null;
  let conclusionError: string | undefined;
  try {
    const receiptText = readFileSync(receiptAbsPath, 'utf8');
    const parsed = parseReviewConclusion(receiptText);
    if (parsed.ok) auditConclusion = parsed.decision;
    else conclusionError = parsed.message;
  } catch (error) {
    conclusionError = `cannot read audit receipt ${receiptAbsPath}: ${errorMessage(error)}`;
  }
  const ok = headUnchanged && unexpectedChanges.length === 0 && auditConclusion !== null;
  return {
    ok,
    headUnchanged,
    unexpectedChanges,
    auditConclusion,
    ...(conclusionError !== undefined ? { conclusionError } : {}),
  };
}

function collectDeliveryFindings(report: any): Array<{ code: string; message: string }> {
  const findings: Array<{ code: string; message: string }> = [];
  const steps = report?.steps;
  if (!isRecord(steps)) return findings;
  const taskValidate = steps.taskValidate;
  if (isRecord(taskValidate) && taskValidate.status === 'failed' && Array.isArray(taskValidate.errors)) {
    for (const issue of taskValidate.errors) {
      if (isRecord(issue)) findings.push({ code: String(issue.code ?? 'TASK_VALIDATE_FAILED'), message: String(issue.message ?? 'task validation failed') });
    }
  }
  const receiptPreflight = steps.receiptPreflight;
  if (isRecord(receiptPreflight) && receiptPreflight.status === 'failed' && Array.isArray(receiptPreflight.findings)) {
    for (const issue of receiptPreflight.findings) {
      if (isRecord(issue)) findings.push({ code: String(issue.code ?? 'RECEIPT_PREFLIGHT_FAILED'), message: String(issue.message ?? 'receipt preflight failed') });
    }
  }
  const checkReturn = steps.checkReturn;
  if (isRecord(checkReturn) && checkReturn.status === 'failed' && Array.isArray(checkReturn.findings)) {
    for (const issue of checkReturn.findings) {
      if (isRecord(issue)) findings.push({ code: String(issue.code ?? 'CHECK_RETURN_FAILED'), message: String(issue.message ?? 'check-return failed') });
    }
  }
  const gitDiffCheck = steps.gitDiffCheck;
  if (isRecord(gitDiffCheck) && gitDiffCheck.status === 'failed') {
    if (Array.isArray(gitDiffCheck.hits) && gitDiffCheck.hits.length > 0) {
      for (const hit of gitDiffCheck.hits) {
        if (isRecord(hit)) findings.push({ code: 'GIT_DIFF_CHECK_FAILED', message: `${String(hit.path)}:${String(hit.line)} ${String(hit.message)}` });
      }
    } else {
      findings.push({ code: 'GIT_DIFF_CHECK_FAILED', message: 'git diff --check failed' });
    }
  }
  return findings;
}

export function runPostBuilderMechanicalCheck(input: {
  workdir: string;
  taskPath: string;
  receiptPath: string;
  setupCommit: string;
}): {
  ok: boolean;
  exitCode: 0 | 1 | 2;
  deliveryCommit: string | null;
  deliveryTree: string | null;
  worktreeClean: boolean;
  findings: Array<{ code: string; message: string }>;
  rawReport?: unknown;
} {
  const workdir = resolve(input.workdir);
  const taskPath = isAbsolute(input.taskPath) ? input.taskPath : resolve(workdir, input.taskPath);
  const receiptPath = isAbsolute(input.receiptPath) ? input.receiptPath : resolve(workdir, input.receiptPath);
  const deliveryCommit = gitHeadOf(workdir);
  const worktreeClean = gitWorktreeClean(workdir);
  const deliveryTree = deliveryCommit === null ? null : gitOut(workdir, ['rev-parse', `${deliveryCommit}^{tree}`]);
  const findings: Array<{ code: string; message: string }> = [];
  let preconditionOk = true;
  if (deliveryCommit === null) {
    preconditionOk = false;
    findings.push({ code: 'DELIVERY_HEAD_UNAVAILABLE', message: `cannot resolve HEAD in ${workdir}` });
  } else if (deliveryCommit === input.setupCommit || !gitIsAncestor(workdir, input.setupCommit, deliveryCommit)) {
    preconditionOk = false;
    findings.push({
      code: 'DELIVERY_NOT_DESCENDANT',
      message: `delivery commit ${deliveryCommit} is not a strict descendant of setup commit ${input.setupCommit}`,
    });
  }
  if (!worktreeClean) {
    preconditionOk = false;
    findings.push({ code: 'WORKTREE_DIRTY', message: `builder worktree ${workdir} is not clean` });
  }
  let checkResult: ReturnType<typeof runDeliveryCheck>;
  try {
    checkResult = runDeliveryCheck({
      taskPath,
      receiptPath,
      base: input.setupCommit,
      dir: workdir,
      cwd: workdir,
    });
  } catch (error) {
    return {
      ok: false,
      exitCode: 2,
      deliveryCommit,
      deliveryTree,
      worktreeClean,
      findings: [...findings, { code: 'DELIVERY_CHECK_EXCEPTION', message: errorMessage(error) }],
    };
  }
  if (checkResult.exitCode === 2) {
    return {
      ok: false,
      exitCode: 2,
      deliveryCommit,
      deliveryTree,
      worktreeClean,
      findings: [...findings, { code: checkResult.error.code, message: checkResult.error.message }],
    };
  }
  const report = checkResult.report;
  if (!checkResult.ok) findings.push(...collectDeliveryFindings(report));
  const ok = preconditionOk && checkResult.ok;
  return {
    ok,
    exitCode: ok ? 0 : 1,
    deliveryCommit,
    deliveryTree,
    worktreeClean,
    findings,
    rawReport: report,
  };
}

// --- enqueue preflight ------------------------------------------------------

function readStrictText(path: string): { raw: string | null; state: 'read' | 'missing' | 'unreadable' | 'invalid_utf8' } {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return { raw: null, state: code === 'ENOENT' || code === 'ENOTDIR' ? 'missing' : 'unreadable' };
  }
  try {
    return { raw: new TextDecoder('utf-8', { fatal: true }).decode(bytes), state: 'read' };
  } catch {
    return { raw: null, state: 'invalid_utf8' };
  }
}

function observeBook(path: string): TaskPreflightBookSnapshot {
  const observed = readStrictText(path);
  return { path, state: observed.state, raw: observed.raw, explicit: false };
}

function observeFrozenPath(baseAbs: string, baseReal: string, relPath: string): TaskPreflightFrozenFileFacts {
  const target = join(baseAbs, relPath);
  let stats: Stats;
  try {
    stats = lstatSync(target);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { lstat: 'missing', realPathInsideDir: null, actualSha256: null };
    return { lstat: 'unreadable', realPathInsideDir: null, actualSha256: null, detail: String(code ?? 'lstat') };
  }
  if (stats.isSymbolicLink()) return { lstat: 'symlink', realPathInsideDir: null, actualSha256: null };
  if (!stats.isFile()) return { lstat: 'other', realPathInsideDir: null, actualSha256: null };
  let real: string;
  try {
    real = realpathSync(target);
  } catch {
    return { lstat: 'unreadable', realPathInsideDir: null, actualSha256: null };
  }
  const boundary = baseReal.endsWith(sep) ? baseReal : baseReal + sep;
  if (real !== baseReal && !real.startsWith(boundary)) {
    return { lstat: 'file', realPathInsideDir: false, actualSha256: null };
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(target);
  } catch {
    return { lstat: 'unreadable', realPathInsideDir: true, actualSha256: null };
  }
  return { lstat: 'file', realPathInsideDir: true, actualSha256: sha256Bytes(bytes) };
}

function safeRepoRelative(repoDir: string, relPath: string): string | null {
  if (!isSafeFrozenInputPath(relPath)) return null;
  const absolute = resolve(repoDir, relPath);
  return absolute;
}

export function runEnqueuePreflightChecks(input: {
  repoDir: string;
  manifest: {
    batchId: string;
    approvalRef: string;
    approvedPlanSha256: string;
    setupCommit: string;
    planPath: string;
    intakeSnapshotPath?: string;
    taskIds: string[];
    auditPairs: Array<{ auditorTaskId: string; targetTaskIds: string[] }>;
  };
}): EnqueuePreflightResult {
  const repoDir = resolve(input.repoDir);
  const manifest = input.manifest;
  const checks: EnqueuePreflightCheckItem[] = [];
  const taskIds = Array.isArray(manifest.taskIds) ? manifest.taskIds.filter((id): id is string => typeof id === 'string') : [];
  const auditPairs = Array.isArray(manifest.auditPairs) ? manifest.auditPairs : [];
  const descriptors: EnqueuePreflightResult['taskDescriptors'] = [];
  const records = new Map<string, { taskAbs: string; bookAbs: string; taskRel: string; bookRel: string; raw: string | null; json: Record<string, unknown> | null }>();

  for (const taskId of taskIds) {
    const taskRel = `${TASK_DIR}/${taskId}.task.json`;
    const bookRel = `${TASK_DIR}/任务书-${taskId}.md`;
    const taskAbs = join(repoDir, taskRel);
    const bookAbs = join(repoDir, bookRel);
    const observed = readStrictText(taskAbs);
    let json: Record<string, unknown> | null = null;
    if (observed.raw !== null) {
      try {
        const parsed: unknown = JSON.parse(observed.raw);
        if (isRecord(parsed)) json = parsed;
      } catch {
        json = null;
      }
    }
    records.set(taskId, { taskAbs, bookAbs, taskRel, bookRel, raw: observed.raw, json });
    if (json !== null) {
      const roleValue = typeof json.role === 'string' && ROLE_SET.includes(json.role) ? (json.role as 'builder' | 'ops' | 'auditor' | 'reviewer') : 'builder';
      const descriptor: EnqueuePreflightResult['taskDescriptors'][number] = {
        id: typeof json.id === 'string' && json.id !== '' ? json.id : taskId,
        role: roleValue,
        readOnly: json.read_only === true,
        dependsOn: stringArray(json.depends_on_steps),
        allowedPaths: stringArray(json.allowed_paths),
        forbiddenPaths: stringArray(json.forbidden_paths),
        taskPath: taskRel,
        bookPath: bookRel,
        receiptPath: `${TASK_DIR}/交付-${taskId}.md`,
      };
      descriptors.push(descriptor);
    }
  }

  // 1) approval reference + plan raw-byte digest + plan task references
  {
    let ok = true;
    let code = 'OK';
    let message = 'approval, plan hash and task references are aligned';
    if (!nonEmpty(manifest.batchId) || !nonEmpty(manifest.approvalRef)) {
      ok = false;
      code = 'APPROVAL_REF_INVALID';
      message = 'manifest batchId and approvalRef must be non-empty strings';
    } else if (typeof manifest.approvedPlanSha256 !== 'string' || !HEX64.test(manifest.approvedPlanSha256)) {
      ok = false;
      code = 'PLAN_HASH_INVALID';
      message = 'approvedPlanSha256 must be 64 lowercase hex characters';
    } else if (taskIds.length === 0 || new Set(taskIds).size !== taskIds.length) {
      ok = false;
      code = 'TASK_IDS_INVALID';
      message = 'taskIds must be a non-empty unique list';
    } else {
      const planAbs = typeof manifest.planPath === 'string' ? safeRepoRelative(repoDir, manifest.planPath) : null;
      if (planAbs === null) {
        ok = false;
        code = 'PLAN_PATH_INVALID';
        message = 'planPath must be a safe repository-relative path';
      } else {
        try {
          const planBytes = readFileSync(planAbs);
          const actualHash = sha256Bytes(planBytes);
          if (actualHash !== manifest.approvedPlanSha256) {
            ok = false;
            code = 'PLAN_HASH_MISMATCH';
            message = `plan sha256 ${actualHash} does not match approvedPlanSha256 ${manifest.approvedPlanSha256}`;
          } else {
            const planText = planBytes.toString('utf8');
            const refs = extractTaskRefsFromPlanText(planText);
            const missing = refs.filter((id) => !taskIds.includes(id));
            if (missing.length > 0) {
              ok = false;
              code = 'PLAN_TASK_REFS_UNCOVERED';
              message = `plan references tasks not present in taskIds: ${missing.join(', ')}`;
            }
          }
        } catch (error) {
          ok = false;
          code = 'PLAN_READ_FAILED';
          message = `cannot read plan ${manifest.planPath}: ${errorMessage(error)}`;
        }
      }
    }
    checks.push({ check: 'approval_and_plan_hash', ok, code, message });
  }

  // 2) optional planner intake snapshot
  if (manifest.intakeSnapshotPath === undefined) {
    checks.push({ check: 'intake_snapshot', ok: true, code: 'NOT_PROVIDED', message: 'no intake snapshot path was supplied' });
  } else {
    let ok = false;
    let code = 'INTAKE_INVALID';
    let message = 'intake snapshot is invalid';
    const snapshotAbs = safeRepoRelative(repoDir, manifest.intakeSnapshotPath);
    if (snapshotAbs === null) {
      message = 'intakeSnapshotPath must be a safe repository-relative path';
    } else {
      try {
        const parsed: unknown = JSON.parse(readFileSync(snapshotAbs, 'utf8'));
        const snapshot = parsePlannerIntakeSnapshot(parsed);
        const report = projectPlannerIntake(snapshot);
        if (report.state === 'ready') {
          ok = true;
          code = 'OK';
          message = 'planner intake snapshot is ready';
        } else {
          code = report.reasons[0]?.code ?? 'INTAKE_BLOCKED';
          message = report.reasons.map((reason) => `${reason.code}: ${reason.detail}`).join('; ') || 'planner intake snapshot is blocked';
        }
      } catch (error) {
        code = 'INTAKE_INVALID';
        message = `cannot validate intake snapshot: ${errorMessage(error)}`;
      }
    }
    checks.push({ check: 'intake_snapshot', ok, code, message });
  }

  // 3) setup commit exists and the task/book pair has no uncommitted drift
  {
    let ok = true;
    let code = 'OK';
    let message = `setupCommit ${manifest.setupCommit} exists and task/book files match the committed state`;
    if (typeof manifest.setupCommit !== 'string' || !HEX40.test(manifest.setupCommit)) {
      ok = false;
      code = 'SETUP_COMMIT_INVALID';
      message = 'setupCommit must be 40 lowercase hex characters';
    } else if (gitOut(repoDir, ['cat-file', '-t', manifest.setupCommit]) !== 'commit') {
      ok = false;
      code = 'SETUP_COMMIT_UNKNOWN';
      message = `setupCommit ${manifest.setupCommit} is not a commit in ${repoDir}`;
    } else {
      const paths: string[] = [];
      for (const taskId of taskIds) {
        const record = records.get(taskId);
        if (record !== undefined) paths.push(record.taskRel, record.bookRel);
      }
      const status = gitRun(repoDir, ['status', '--porcelain=v1', '--untracked-files=all', '--', ...paths]);
      if (!status.ok) {
        ok = false;
        code = 'SETUP_STATUS_FAILED';
        message = `cannot inspect task/book drift: ${status.stderr.trim()}`;
      } else if (status.stdout.trim() !== '') {
        ok = false;
        code = 'TASK_BOOK_DRIFT';
        message = `task/book files have uncommitted drift: ${status.stdout.trim().split(/\r?\n/u).join('; ')}`;
      }
    }
    checks.push({ check: 'setup_commit', ok, code, message });
  }

  // 4) task validate + task preflight for every task id
  for (const taskId of taskIds) {
    const record = records.get(taskId);
    let ok = false;
    let code = 'TASK_FILE_MISSING';
    let message = `task package not found: ${record?.taskRel ?? taskId}`;
    if (record !== undefined && record.raw !== null && record.json !== null) {
      try {
        const validation = validateTaskFile({ taskPath: record.taskAbs, dir: repoDir, cwd: repoDir });
        const book = observeBook(record.bookAbs);
        const merge = mergeTaskPreflightFrozenInputs(record.json.frozen_inputs, null);
        const frozenFileFacts: Record<string, TaskPreflightFrozenFileFacts> = Object.create(null) as Record<string, TaskPreflightFrozenFileFacts>;
        if (merge.declared) {
          let baseReal: string;
          try {
            baseReal = realpathSync(repoDir);
          } catch {
            baseReal = repoDir;
          }
          for (const entry of merge.entries) {
            if (!isSafeFrozenInputPath(entry.path)) continue;
            if (Object.hasOwn(frozenFileFacts, entry.path)) continue;
            frozenFileFacts[entry.path] = observeFrozenPath(repoDir, baseReal, entry.path);
          }
        }
        const report = preflightTaskPackage({
          taskPath: record.taskAbs,
          taskRaw: record.raw,
          validation: { errors: validation.errors as TaskPreflightFinding[], warnings: validation.warnings },
          book,
          cliFrozenInputs: null,
          frozenFileFacts,
        });
        ok = report.ok;
        code = report.ok ? 'OK' : report.findings.find((finding) => finding.severity === 'error')?.code ?? 'TASK_PREFLIGHT_FAILED';
        message = report.ok ? 'task package preflight passed' : report.findings.find((finding) => finding.severity === 'error')?.message ?? 'task package preflight failed';
      } catch (error) {
        ok = false;
        code = 'TASK_PREFLIGHT_ERROR';
        message = errorMessage(error);
      }
    } else if (record !== undefined && record.raw !== null) {
      code = 'TASK_JSON_INVALID';
      message = `task package is not a JSON object: ${record.taskRel}`;
    }
    checks.push({ check: 'task_preflight', taskId, ok, code, message });
  }

  // 5) every builder/ops task is covered by a read-only auditor whose depends_on_steps names it
  const byId = new Map(descriptors.map((descriptor) => [descriptor.id, descriptor]));
  for (const descriptor of descriptors) {
    if (isReviewRole(descriptor.role)) {
      const targets = [...new Set(auditPairs.filter((pair) => pair.auditorTaskId === descriptor.id).flatMap((pair) => stringArray(pair.targetTaskIds)))];
      if (targets.length > 0) descriptor.auditTargets = targets;
    }
  }
  const builderTasks = descriptors.filter((descriptor) => descriptor.role === 'builder' || descriptor.role === 'ops');
  if (builderTasks.length === 0) {
    checks.push({ check: 'audit_pair_coverage', ok: true, code: 'NO_BUILDER_TASKS', message: 'no builder/ops task requires an audit pair' });
  }
  for (const descriptor of builderTasks) {
    const pairs = auditPairs.filter((pair) => stringArray(pair.targetTaskIds).includes(descriptor.id));
    let ok = false;
    let code = 'UNCOVERED_AUDIT_TARGET';
    let message = `builder/ops task ${descriptor.id} has no audit pair coverage`;
    if (pairs.length > 0) {
      code = 'AUDIT_PAIR_INVALID';
      message = `audit pairs for ${descriptor.id} do not resolve to a read-only auditor that depends on it`;
      for (const pair of pairs) {
        const auditor = byId.get(pair.auditorTaskId);
        if (auditor === undefined) {
          code = 'AUDIT_TASK_MISSING';
          message = `audit pair references missing auditor task ${pair.auditorTaskId} for target ${descriptor.id}`;
          continue;
        }
        if (!isReviewRole(auditor.role)) {
          code = 'AUDIT_PAIR_ROLE_INVALID';
          message = `task ${auditor.id} assigned as auditor is role ${auditor.role}`;
          continue;
        }
        if (auditor.readOnly !== true) {
          code = 'AUDITOR_NOT_READONLY';
          message = `auditor task ${auditor.id} is not declared read_only: true`;
          continue;
        }
        if (!auditor.dependsOn.includes(descriptor.id)) {
          code = 'AUDIT_DEPENDS_MISSING';
          message = `auditor task ${auditor.id} does not list ${descriptor.id} in depends_on_steps`;
          continue;
        }
        ok = true;
        code = 'OK';
        message = `covered by read-only auditor ${auditor.id}`;
        break;
      }
    }
    checks.push({ check: 'audit_pair_coverage', taskId: descriptor.id, ok, code, message });
  }

  return { ok: checks.every((check) => check.ok), checks, taskDescriptors: descriptors };
}

// --- dispatch execution -----------------------------------------------------

function failureKindForRun(result: any): DispatchFailureKind {
  if (result.ok === true) return 'none';
  const attempts = Array.isArray(result.attempts) ? result.attempts : [];
  const last = attempts[attempts.length - 1];
  if (result.authBlocked === true || last?.failure === 'auth') return 'auth';
  if (last?.failure === 'quota') return 'quota';
  return 'runtime';
}

function resolveEnvelopePath(repoDir: string, pathValue: string): string {
  return isAbsolute(pathValue) ? pathValue : resolve(repoDir, pathValue);
}

function resolveWorkdirPath(workdir: string, pathValue: string): string {
  return isAbsolute(pathValue) ? pathValue : resolve(workdir, pathValue);
}

function writePromptFiles(input: {
  repoDir: string;
  stateDir: string;
  envelope: DispatchEnvelope;
}): { promptText: string; promptSha256: string; promptPath: string } {
  const { repoDir, stateDir, envelope } = input;
  const taskPath = resolveEnvelopePath(repoDir, envelope.taskPath);
  const bookPath = resolveEnvelopePath(repoDir, envelope.bookPath);
  const dispatch = buildDispatchPrompt({
    taskPath,
    ...(existsSync(bookPath) ? { bookPath } : {}),
    force: false,
    cwd: repoDir,
    executionDir: envelope.workdir,
  });
  const promptText = dispatch.prompt;
  const canonical = join(resolve(stateDir), 'prompts', `${envelope.dispatchId}.md`);
  mkdirSync(dirname(canonical), { recursive: true });
  writeFileAtomic(canonical, promptText, { force: true });
  const promptSha256 = createHash('sha256').update(Buffer.from(promptText, 'utf8')).digest('hex');
  return { promptText, promptSha256, promptPath: canonical };
}

function cliRunOutcome(input: {
  repoDir: string;
  envelope: DispatchEnvelope;
  modelsPath?: string;
  taskPath: string;
  bookPath: string;
}): { outcome: DispatchOutcome; usage: unknown } {
  const { repoDir, envelope, taskPath, bookPath } = input;
  const modelsPath = input.modelsPath === undefined ? undefined : resolveEnvelopePath(repoDir, input.modelsPath);
  const result = runTask({
    taskPath,
    ...(existsSync(bookPath) ? { bookPath } : {}),
    profile: envelope.profile,
    ...(modelsPath !== undefined ? { modelsPath } : {}),
    dir: envelope.workdir,
    dryRun: false,
    cwd: repoDir,
  });
  const attempts = Array.isArray(result.attempts) ? result.attempts : [];
  const last = attempts[attempts.length - 1];
  const failureKind = failureKindForRun(result);
  const exitCode = last !== undefined && typeof last.exitCode === 'number' ? last.exitCode : result.ok ? 0 : 1;
  const signal = typeof last?.signal === 'string' ? last.signal : '';
  const receiptAbs = resolveWorkdirPath(envelope.workdir, envelope.receiptPath);
  const head = gitHeadOf(envelope.workdir);
  const deliveryCommit = head !== null && head !== envelope.setupCommit ? head : null;
  const usageTokens = last?.usage?.tokens?.total;
  const elapsedMs = attempts.reduce((sum: number, attempt: any) => sum + (typeof attempt?.durationMs === 'number' ? attempt.durationMs : 0), 0);
  const outcome: DispatchOutcome = {
    schemaVersion: 1,
    dispatchId: envelope.dispatchId,
    transport: 'cli-run-task',
    executorLabel: typeof last?.executor === 'string' ? last.executor : 'external-executor',
    modelServed: typeof result.model === 'string' ? result.model : null,
    sessionId: typeof result.runEvidence?.sessionId === 'string' ? result.runEvidence.sessionId : null,
    exitCode,
    signal,
    timedOut: false,
    failureKind,
    stdoutSnippet: truncateForOutcome(JSON.stringify({ ok: result.ok, delivered: result.delivered, attempts: attempts.length, failure: result.deliveryFailure ?? null })),
    stderrSnippet: truncateForOutcome(typeof result.deliveryFailure === 'string' ? result.deliveryFailure : ''),
    receiptPresent: existsSync(receiptAbs),
    deliveryCommit,
    usage: {
      elapsedMs: attempts.length === 0 ? null : elapsedMs,
      tokens: typeof usageTokens === 'number' ? usageTokens : null,
      turns: null,
    },
  };
  return { outcome, usage: last?.usage };
}

function truncateForOutcome(value: string): string {
  const bytes = Buffer.from(value, 'utf8');
  if (bytes.length <= 4096) return value;
  const text = new TextDecoder('utf-8', { fatal: true });
  for (let end = 4096; end >= 0; end -= 1) {
    try {
      return text.decode(bytes.subarray(0, end));
    } catch {
      // keep trimming until the byte cut does not split a code point
    }
  }
  return '';
}

export function executeScheduledDispatch(input: {
  backend: BackendKind;
  repoDir: string;
  stateDir: string;
  envelope: DispatchEnvelope;
  modelsPath?: string;
  bridgeCmd?: string;
  budgetLedger?: string;
  budgetApprovalRef?: string;
  fullCheckLockPath?: string;
  dryRun?: boolean;
  env?: NodeJS.ProcessEnv;
  syntheticRunner?: (envelope: DispatchEnvelope) => DispatchOutcome;
}): ScheduledDispatchResult {
  void input.fullCheckLockPath;
  const envelope = validateDispatchEnvelope(input.envelope);
  const repoDir = resolve(input.repoDir);
  const stateDir = resolve(input.stateDir);
  if (input.dryRun === true) return { status: 'dry_run' };

  if (isReviewRole(envelope.role)) {
    const modelsPath = input.modelsPath === undefined ? resolve(repoDir, 'models.json') : resolveEnvelopePath(repoDir, input.modelsPath);
    const gate = assertAllAuditorsReadOnly(modelsPath, envelope.role, envelope.profile);
    if (!gate.ok) {
      const outcome: DispatchOutcome = {
        schemaVersion: 1,
        dispatchId: envelope.dispatchId,
        transport: input.backend,
        executorLabel: envelope.profile,
        modelServed: null,
        sessionId: null,
        exitCode: null,
        signal: '',
        timedOut: false,
        failureKind: 'runtime',
        stdoutSnippet: '',
        stderrSnippet: `[${gate.code}] ${gate.message}`,
        receiptPresent: false,
        deliveryCommit: null,
        usage: null,
      };
      return { status: 'blocked', outcome };
    }
  }

  let budgetContext: { ledger: string; requestId: string; unit: string; reserved: number | null } | undefined;
  if (input.budgetLedger !== undefined || input.budgetApprovalRef !== undefined) {
    const resolution = resolveRunBudget({
      ...(input.budgetLedger !== undefined ? { ledger: input.budgetLedger } : {}),
      ...(input.budgetApprovalRef !== undefined ? { approvalRef: input.budgetApprovalRef } : {}),
      cwd: repoDir,
    });
    if (resolution.kind === 'error') {
      return { status: 'budget_denied', budgetError: { code: resolution.error.code, message: resolution.error.message } };
    }
    if (resolution.kind === 'enabled') {
      const requestId = runBudgetRequestId(envelope.dispatchId, 1);
      const reservation = reserveRunBudgetAttempt(resolution.ledger, requestId, 1);
      if (!reservation.ok) {
        return {
          status: 'budget_denied',
          budgetError: {
            code: reservation.error?.code ?? 'BUDGET_RESERVE_FAILED',
            message: reservation.error?.message ?? 'budget reserve was rejected',
          },
        };
      }
      budgetContext = { ledger: resolution.ledger, requestId, unit: resolution.state.unit, reserved: reservation.record.reserved };
    }
  }

  let backendResult: ScheduledDispatchResult | undefined;
  let pendingError: unknown;
  let completed = false;
  let settleUsage: unknown;
  try {
    if (input.backend === 'synthetic-fixture') {
      if (input.syntheticRunner === undefined) {
        throw new SchedulerBridgeError('BRIDGE_EXEC_FAILED', 'synthetic-fixture requires an explicit syntheticRunner');
      }
      const outcome = input.syntheticRunner(envelope);
      completed = outcome.failureKind === 'none' && (outcome.exitCode === 0 || outcome.exitCode === null);
      backendResult = { status: outcome.failureKind === 'bridge_blocked' ? 'blocked' : 'completed', outcome };
    } else {
      const taskPath = resolveEnvelopePath(repoDir, envelope.taskPath);
      const bookPath = resolveEnvelopePath(repoDir, envelope.bookPath);
      writePromptFiles({ repoDir, stateDir, envelope });
      if (input.backend === 'cli-run-task') {
        const { outcome, usage } = cliRunOutcome({ repoDir, envelope, modelsPath: input.modelsPath, taskPath, bookPath });
        completed = outcome.failureKind === 'none' && outcome.exitCode === 0;
        settleUsage = completed ? usage : undefined;
        backendResult = { status: outcome.failureKind === 'bridge_blocked' ? 'blocked' : 'completed', outcome };
      } else if (input.backend === 'bridge-command') {
        const bridged = runBridgeCommand({
          ...(input.bridgeCmd !== undefined ? { bridgeCmd: input.bridgeCmd } : {}),
          ...(input.env !== undefined ? { env: input.env } : {}),
          envelope,
          timeoutMs: envelope.timeoutMs,
        });
        if (bridged.status === 'sync_outcome') {
          completed = bridged.outcome.failureKind === 'none' && bridged.outcome.exitCode === 0;
          backendResult = { status: 'completed', outcome: bridged.outcome };
        } else if (bridged.status === 'async_accepted') {
          backendResult = { status: 'async_pending', sessionRef: bridged.sessionRef };
        } else {
          backendResult = { status: 'blocked', outcome: bridged.outcome };
        }
      } else if (input.backend === 'manual-bridge') {
        const outbox = writeManualBridgeOutbox(stateDir, envelope);
        backendResult = { status: 'manual_outbox', outboxPath: outbox.outboxPath };
      } else {
        throw new Error(`unknown dispatch backend: ${String(input.backend)}`);
      }
    }
  } catch (error) {
    pendingError = error;
  } finally {
    if (budgetContext !== undefined) {
      const settled = settleRunBudgetAttempt({
        ledger: budgetContext.ledger,
        requestId: budgetContext.requestId,
        attempt: 1,
        unit: budgetContext.unit,
        ...(completed && settleUsage !== undefined ? { usage: settleUsage as any } : {}),
        completed,
        reserved: budgetContext.reserved,
      });
      if (backendResult !== undefined) {
        if (settled.error !== undefined) {
          backendResult = { ...backendResult, status: 'blocked', budgetError: settled.error };
        } else if (settled.exceeded) {
          backendResult = {
            ...backendResult,
            status: 'blocked',
            budgetError: { code: 'BUDGET_EXCEEDED', message: `budget settlement exceeded the cap (charged ${String(settled.charged)})` },
          };
        }
      }
    }
  }
  if (pendingError !== undefined) throw pendingError;
  if (backendResult === undefined) throw new Error('dispatch backend produced no result');
  return backendResult;
}
