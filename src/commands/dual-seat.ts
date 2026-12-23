import { mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { writeFileAtomic } from '../core/atomic.ts';
import { matchesAny } from '../core/glob.ts';
import { parseTaskPackageJson, TaskPackageError } from '../core/task-package.ts';
import {
  canonicalizePath,
  DUAL_SEAT_BASELINE_KIND,
  DUAL_SEAT_CODES,
  DUAL_SEAT_STATE_KIND,
  diffSnapshots,
  DualSeatInputError,
  gitCommonDirOf,
  gitHeadOf,
  gitIsAncestor,
  gitRun,
  gitWorktreeClean,
  gitWorktreeRootOf,
  isWithinOrEqual,
  parseDualSeatPlan,
  parseReviewConclusion,
  safeLstat,
  sha256Bytes,
  sha256FileOrNull,
  snapshotDigest,
  snapshotWorktree,
} from '../core/dual-seat.ts';
import type { DualSeatPlan, DualSeatReviewDecision, SnapshotChange, WorktreeSnapshot } from '../core/dual-seat.ts';
import { runTask, serializeRunResult } from './run.ts';
import type { RunResult } from './run.ts';

export const DUAL_SEAT_USAGE = [
  'Usage: flow dual-seat run --plan=<file> --state-dir=<dir> [--models=<file>] [--dry-run] [--json]',
  '       flow dual-seat status --state-dir=<dir> [--json]',
  '',
  'Dual-seat review workflow (offline MVP): one explicit plan binds a builder seat and an',
  'independent read-only auditor/reviewer seat. run validates the plan, calls the existing',
  'runTask success path once per seat (builder first; reviewer only after a committed builder',
  'handoff), and persists state under <state-dir>/state.json. status only reads that state.',
  'Isolation is a path/process/role capability layer, not an OS sandbox: it cannot stop an',
  'executor from chmod, reading outside its clone, or other host-level actions. Real models,',
  'network calls, signatures/identities, concurrent users and automatic retries are not part',
  'of this MVP.',
  '',
  '--dry-run validates the plan, task packages and workspaces and prints a preview; it creates',
  'no state-dir, writes no ledger, starts no executor and makes no network call.',
  'run exit codes: 0 completed (any legal review conclusion), 1 failed state persisted,',
  '2 input/conflict before any state or process. status exit codes: 0 when a persisted state is',
  'read (status reports completed/failed/running), 2 for a missing or invalid state.',
  '',
  'State files: <state-dir>/state.json, <state-dir>/builder-result.json,',
  '<state-dir>/reviewer-result.json, <state-dir>/baseline.json.',
  'Review conclusion: ## Review conclusion first/next line must be one of',
  'ACCEPTED_WITH_LIMITATION, CHANGES_REQUESTED or BLOCKED; any of them completes the loop',
  'and never implies lead acceptance. Overview: flow help',
].join('\n');

const DUAL_SEAT_STATUS_USAGE = [
  'Usage: flow dual-seat status --state-dir=<dir> [--json]',
  'Read <state-dir>/state.json without running or writing anything.',
  'Exit 0 when the persisted state is readable; exit 2 when it is missing or invalid.',
  'A persisted failed workflow is reported as status=failed in an ok=true read result.',
].join('\n');

const CODES = DUAL_SEAT_CODES;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function oneLine(text: string): string {
  return text.replace(/\s+/gu, ' ').trim().slice(0, 400);
}

interface TaskInfo {
  id: string;
  role: string;
  allowedPaths: string[];
  forbiddenPaths: string[];
}

interface PreflightInfo {
  builderReal: string;
  builderCommonDir: string;
  builderHead: string;
  reviewerCanonical: string;
  stateCanonical: string;
  statePath: string;
  builderTask: TaskInfo;
  reviewerTask: TaskInfo;
}

interface SeatSession {
  source: 'runId' | 'runEvidence';
  runId: string | null;
  logicalSessionRef: string | null;
  invocationId?: string | null;
  sessionId?: string | null;
}

interface SeatState {
  seatId: string;
  role: string;
  taskId: string;
  runId: string | null;
  profile: string | null;
  model: string | null;
  modelKnown: boolean;
  attempts: RunResult['attempts'];
  usageSummary: RunResult['usageSummary'] | null;
  usageKnown: boolean;
  usageSource: string;
  receiptPath: string | null;
  receiptAbsolutePath: string | null;
  receiptSha256: string | null;
  resultFile: string;
  resultSha256: string | null;
  startedAt: string | null;
  endedAt: string | null;
  workdir: string;
  taskPath: string;
  bookPath: string;
  gitCommonDir: string | null;
  head: string | null;
  commit: string | null;
  baseHead: string | null;
  reviewHead: string | null;
  invocationId: string | null;
  sessionId: string | null;
  session: SeatSession;
}

interface DualSeatState {
  schemaVersion: 1;
  kind: string;
  workflowId: string;
  baseSha: string;
  status: 'builder_running' | 'reviewer_running' | 'completed' | 'failed';
  phase: 'builder' | 'reviewer' | 'handoff' | 'done';
  code: string | null;
  message: string | null;
  error: { code: string; message: string } | null;
  reviewDecision: DualSeatReviewDecision | null;
  statePath: string;
  createdAt: string;
  updatedAt: string;
  endedAt: string | null;
  plan: {
    workflowId: string;
    baseSha: string;
    builder: { seatId: string; taskPath: string; bookPath: string; workdir: string };
    reviewer: { seatId: string; taskPath: string; bookPath: string; workdir: string };
  };
  builder: SeatState;
  reviewer: SeatState;
  handoff: {
    builderCommit: string | null;
    reviewerBaseHead: string | null;
    reviewHead: string | null;
    builderGitCommonDir: string | null;
    reviewerGitCommonDir: string | null;
  };
  protectedBaseline: {
    file: string;
    builderFileCount: number;
    reviewerFileCount: number;
    builderDigest: string;
    reviewerDigest: string;
  } | null;
  seatsBySeatId: Record<string, SeatState>;
}

function emitJson(payload: unknown): void {
  process.stdout.write(JSON.stringify(payload) + '\n');
}

function emitCommandError(
  jsonMode: boolean,
  command: string | null,
  code: string,
  text: string,
  statePath: string | null,
  workflowId: string | null,
  exitCode: number,
): number {
  if (jsonMode) {
    emitJson({
      schemaVersion: 1,
      ok: false,
      command,
      workflowId,
      status: null,
      statePath,
      builder: null,
      reviewer: null,
      seatsBySeatId: {},
      error: { code, message: text },
    });
  } else {
    process.stderr.write((code + ': ' + text + '\n'));
  }
  return exitCode;
}

function loadTask(taskPath: string, errorCode: string): TaskInfo {
  let text: string;
  try {
    text = readFileSync(taskPath, 'utf8');
  } catch (error) {
    throw new DualSeatInputError(errorCode, 'cannot read task package ' + taskPath + ': ' + messageOf(error));
  }
  try {
    const parsed = parseTaskPackageJson(text);
    const role = typeof parsed.raw.role === 'string' ? parsed.raw.role : '';
    return {
      id: parsed.task.id,
      role,
      allowedPaths: parsed.task.allowedPaths ?? [],
      forbiddenPaths: parsed.task.forbiddenPaths ?? [],
    };
  } catch (error) {
    if (error instanceof TaskPackageError) {
      throw new DualSeatInputError(errorCode, 'invalid task package ' + taskPath + ': ' + error.message);
    }
    throw new DualSeatInputError(errorCode, 'invalid task package ' + taskPath + ': ' + messageOf(error));
  }
}

function preflightDualSeat(plan: DualSeatPlan, stateDirAbs: string): PreflightInfo {
  const statePath = join(stateDirAbs, 'state.json');
  if (safeLstat(stateDirAbs) !== null) {
    throw new DualSeatInputError(CODES.stateDirExists, 'state-dir already exists: ' + stateDirAbs);
  }
  const builderLstat = safeLstat(plan.builder.workdir);
  if (builderLstat === null) {
    throw new DualSeatInputError(CODES.builderWorkdirMissing, 'builder.workdir does not exist: ' + plan.builder.workdir);
  }
  if (!builderLstat.isDirectory() || builderLstat.isSymbolicLink()) {
    throw new DualSeatInputError(CODES.builderWorkdirNotDirectory, 'builder.workdir must be an ordinary directory: ' + plan.builder.workdir);
  }
  let builderReal: string;
  try {
    builderReal = realpathSync(plan.builder.workdir);
  } catch (error) {
    throw new DualSeatInputError(CODES.builderWorkdirNotDirectory, 'cannot resolve builder.workdir: ' + messageOf(error));
  }
  const builderRoot = gitWorktreeRootOf(builderReal);
  if (builderRoot === null) {
    throw new DualSeatInputError(CODES.builderWorkdirNotGit, 'builder.workdir is not a git worktree: ' + builderReal);
  }
  if (builderRoot !== builderReal) {
    throw new DualSeatInputError(CODES.builderWorkdirRootMismatch, 'builder.workdir must be the git worktree root: ' + builderReal);
  }
  const builderCommonDir = gitCommonDirOf(builderReal);
  if (builderCommonDir === null) {
    throw new DualSeatInputError(CODES.builderWorkdirNotGit, 'cannot resolve builder git common-dir');
  }
  const builderHead = gitHeadOf(builderReal);
  if (builderHead === null) {
    throw new DualSeatInputError(CODES.builderHeadInvalid, 'builder.workdir has no resolvable HEAD commit');
  }
  if (builderHead !== plan.baseSha) {
    throw new DualSeatInputError(
      CODES.builderHeadMismatch,
      'builder HEAD ' + builderHead + ' does not match plan.baseSha ' + plan.baseSha,
    );
  }
  if (!gitWorktreeClean(builderReal)) {
    throw new DualSeatInputError(CODES.builderWorkdirDirty, 'builder.workdir has tracked or untracked changes: ' + builderReal);
  }
  if (safeLstat(plan.reviewer.workdir) !== null) {
    throw new DualSeatInputError(CODES.reviewerWorkdirExists, 'reviewer.workdir must not exist yet: ' + plan.reviewer.workdir);
  }
  const reviewerParent = dirname(resolve(plan.reviewer.workdir));
  let parentStat;
  try {
    parentStat = statSync(reviewerParent);
  } catch {
    throw new DualSeatInputError(CODES.reviewerWorkdirParentMissing, 'reviewer.workdir parent directory does not exist: ' + reviewerParent);
  }
  if (!parentStat.isDirectory()) {
    throw new DualSeatInputError(CODES.reviewerWorkdirParentMissing, 'reviewer.workdir parent is not a directory: ' + reviewerParent);
  }
  const reviewerCanonical = join(realpathSync(reviewerParent), basename(resolve(plan.reviewer.workdir)));
  if (isWithinOrEqual(builderReal, reviewerCanonical) || isWithinOrEqual(reviewerCanonical, builderReal)) {
    throw new DualSeatInputError(CODES.workdirOverlap, 'builder.workdir and reviewer.workdir must not be equal or nested');
  }
  const stateCanonical = canonicalizePath(stateDirAbs);
  if (isWithinOrEqual(builderReal, stateCanonical) || isWithinOrEqual(reviewerCanonical, stateCanonical)) {
    throw new DualSeatInputError(CODES.stateDirInsideWorkdir, 'state-dir must not be inside builder.workdir or reviewer.workdir');
  }
  const builderTask = loadTask(plan.builder.taskPath, CODES.builderTaskInvalid);
  if (builderTask.role !== 'builder') {
    throw new DualSeatInputError(
      CODES.builderRoleInvalid,
      'builder task role must be "builder", got "' + builderTask.role + '"',
    );
  }
  const reviewerTask = loadTask(plan.reviewer.taskPath, CODES.reviewerTaskInvalid);
  if (reviewerTask.role !== 'auditor' && reviewerTask.role !== 'reviewer') {
    throw new DualSeatInputError(
      CODES.reviewerRoleInvalid,
      'reviewer task role must be "auditor" or "reviewer", got "' + reviewerTask.role + '"',
    );
  }
  if (builderTask.id === reviewerTask.id) {
    throw new DualSeatInputError(CODES.taskIdNotDistinct, 'builder and reviewer tasks must have different taskIds');
  }
  return {
    builderReal,
    builderCommonDir,
    builderHead,
    reviewerCanonical,
    stateCanonical,
    statePath,
    builderTask,
    reviewerTask,
  };
}

function usageHasKnownNumbers(summary: RunResult['usageSummary'] | undefined): boolean {
  if (summary === undefined) return false;
  const metrics = summary.metrics as Record<string, { sumKnown: number | null }>;
  return Object.values(metrics).some((metric) => metric.sumKnown !== null);
}

function previewSeat(seatId: string, role: string, taskId: string, workdir: string): Record<string, unknown> {
  return {
    seatId,
    role,
    taskId,
    runId: null,
    profile: null,
    model: null,
    modelKnown: false,
    attempts: [],
    usageSummary: null,
    usageKnown: false,
    usageSource: 'unavailable',
    receiptPath: null,
    receiptSha256: null,
    resultSha256: null,
    startedAt: null,
    endedAt: null,
    workdir,
  };
}

function buildDryRunPayload(plan: DualSeatPlan, pre: PreflightInfo, stateDirAbs: string): Record<string, unknown> {
  const builder = previewSeat(plan.builder.seatId, 'builder', pre.builderTask.id, pre.builderReal);
  const reviewer = previewSeat(plan.reviewer.seatId, pre.reviewerTask.role, pre.reviewerTask.id, pre.reviewerCanonical);
  return {
    schemaVersion: 1,
    ok: true,
    command: 'run',
    workflowId: plan.workflowId,
    status: 'dry_run',
    dryRun: true,
    baseSha: plan.baseSha,
    statePath: join(stateDirAbs, 'state.json'),
    builder,
    reviewer,
    seatsBySeatId: { [plan.builder.seatId]: builder, [plan.reviewer.seatId]: reviewer },
  };
}

function buildPreview(plan: DualSeatPlan, pre: PreflightInfo, stateDirAbs: string): string {
  return [
    'dual-seat plan: ' + plan.workflowId,
    'baseSha: ' + plan.baseSha,
    'builder: seat=' + plan.builder.seatId + ' role=builder taskId=' + pre.builderTask.id + ' workdir=' + pre.builderReal +
      ' task=' + plan.builder.taskPath + ' book=' + plan.builder.bookPath,
    'reviewer: seat=' + plan.reviewer.seatId + ' role=' + pre.reviewerTask.role + ' taskId=' + pre.reviewerTask.id +
      ' workdir=' + pre.reviewerCanonical + ' task=' + plan.reviewer.taskPath + ' book=' + plan.reviewer.bookPath,
    'statePath: ' + join(stateDirAbs, 'state.json'),
    'dry-run: no state-dir created, no state or ledger written, no executor started, no model or network call made.',
  ].join('\n') + '\n';
}

function buildInitialState(plan: DualSeatPlan, pre: PreflightInfo, statePath: string): DualSeatState {
  const now = new Date().toISOString();
  const builderSeat: SeatState = {
    seatId: plan.builder.seatId,
    role: 'builder',
    taskId: pre.builderTask.id,
    runId: null,
    profile: null,
    model: null,
    modelKnown: false,
    attempts: [],
    usageSummary: null,
    usageKnown: false,
    usageSource: 'unavailable',
    receiptPath: null,
    receiptAbsolutePath: null,
    receiptSha256: null,
    resultFile: 'builder-result.json',
    resultSha256: null,
    startedAt: now,
    endedAt: null,
    workdir: pre.builderReal,
    taskPath: plan.builder.taskPath,
    bookPath: plan.builder.bookPath,
    gitCommonDir: pre.builderCommonDir,
    head: pre.builderHead,
    commit: null,
    baseHead: null,
    reviewHead: null,
    invocationId: null,
    sessionId: null,
    session: { source: 'runId', runId: null, logicalSessionRef: null, invocationId: null, sessionId: null },
  };
  const reviewerSeat: SeatState = {
    seatId: plan.reviewer.seatId,
    role: pre.reviewerTask.role,
    taskId: pre.reviewerTask.id,
    runId: null,
    profile: null,
    model: null,
    modelKnown: false,
    attempts: [],
    usageSummary: null,
    usageKnown: false,
    usageSource: 'unavailable',
    receiptPath: null,
    receiptAbsolutePath: null,
    receiptSha256: null,
    resultFile: 'reviewer-result.json',
    resultSha256: null,
    startedAt: null,
    endedAt: null,
    workdir: pre.reviewerCanonical,
    taskPath: plan.reviewer.taskPath,
    bookPath: plan.reviewer.bookPath,
    gitCommonDir: null,
    head: null,
    commit: null,
    baseHead: null,
    reviewHead: null,
    invocationId: null,
    sessionId: null,
    session: { source: 'runId', runId: null, logicalSessionRef: null, invocationId: null, sessionId: null },
  };
  return {
    schemaVersion: 1,
    kind: DUAL_SEAT_STATE_KIND,
    workflowId: plan.workflowId,
    baseSha: plan.baseSha,
    status: 'builder_running',
    phase: 'builder',
    code: null,
    message: null,
    error: null,
    reviewDecision: null,
    statePath,
    createdAt: now,
    updatedAt: now,
    endedAt: null,
    plan: {
      workflowId: plan.workflowId,
      baseSha: plan.baseSha,
      builder: { seatId: plan.builder.seatId, taskPath: plan.builder.taskPath, bookPath: plan.builder.bookPath, workdir: pre.builderReal },
      reviewer: { seatId: plan.reviewer.seatId, taskPath: plan.reviewer.taskPath, bookPath: plan.reviewer.bookPath, workdir: pre.reviewerCanonical },
    },
    builder: builderSeat,
    reviewer: reviewerSeat,
    handoff: {
      builderCommit: null,
      reviewerBaseHead: null,
      reviewHead: null,
      builderGitCommonDir: pre.builderCommonDir,
      reviewerGitCommonDir: null,
    },
    protectedBaseline: null,
    seatsBySeatId: {},
  };
}

function persistState(state: DualSeatState, statePath: string): void {
  state.seatsBySeatId = {
    [state.builder.seatId]: JSON.parse(JSON.stringify(state.builder)) as SeatState,
    [state.reviewer.seatId]: JSON.parse(JSON.stringify(state.reviewer)) as SeatState,
  };
  state.updatedAt = new Date().toISOString();
  writeFileAtomic(statePath, JSON.stringify(state, null, 2) + '\n', { force: true });
}

function applyRunResult(seat: SeatState, result: RunResult, workdir: string, resultFile: string, raw: string): void {
  seat.runId = result.runId;
  seat.role = result.role;
  seat.taskId = result.taskId;
  seat.profile = result.profile;
  seat.model = result.model ?? null;
  seat.modelKnown = result.model !== undefined;
  seat.attempts = result.attempts;
  seat.usageSummary = result.usageSummary ?? null;
  seat.usageKnown = usageHasKnownNumbers(result.usageSummary);
  seat.usageSource = result.usageSummary !== undefined ? 'runTask.usageSummary' : 'unavailable';
  seat.receiptPath = result.receiptPath;
  seat.receiptAbsolutePath = join(workdir, result.receiptPath);
  seat.receiptSha256 = sha256FileOrNull(join(workdir, result.receiptPath));
  seat.resultFile = resultFile;
  seat.resultSha256 = sha256Bytes(Buffer.from(raw, 'utf8'));
  seat.endedAt = new Date().toISOString();
  const evidence = result.runEvidence;
  if (evidence !== undefined) {
    seat.invocationId = evidence.invocationId;
    seat.sessionId = evidence.sessionId;
    seat.session = {
      source: 'runEvidence',
      runId: result.runId,
      logicalSessionRef: result.runId,
      invocationId: evidence.invocationId,
      sessionId: evidence.sessionId,
    };
  } else {
    seat.invocationId = null;
    seat.sessionId = null;
    seat.session = {
      source: 'runId',
      runId: result.runId,
      logicalSessionRef: result.runId,
      invocationId: null,
      sessionId: null,
    };
  }
}

function failState(state: DualSeatState, statePath: string, phase: 'builder' | 'reviewer' | 'handoff', code: string, text: string): void {
  state.status = 'failed';
  state.phase = phase;
  state.code = code;
  state.message = text;
  state.error = { code, message: text };
  state.reviewDecision = null;
  state.endedAt = new Date().toISOString();
  persistState(state, statePath);
}

function runPayload(state: DualSeatState, command: string): Record<string, unknown> {
  return {
    schemaVersion: 1,
    ok: state.status === 'completed',
    command,
    workflowId: state.workflowId,
    status: state.status,
    phase: state.phase,
    statePath: state.statePath,
    baseSha: state.baseSha,
    reviewDecision: state.reviewDecision,
    builder: state.builder,
    reviewer: state.reviewer,
    seatsBySeatId: state.seatsBySeatId,
    handoff: state.handoff,
    protectedBaseline: state.protectedBaseline,
    ...(state.status === 'failed' && state.error !== null ? { error: state.error } : {}),
  };
}

function emitRunOutcome(state: DualSeatState, jsonMode: boolean, command: string): void {
  if (jsonMode) {
    emitJson(runPayload(state, command));
    return;
  }
  const lines = [
    'workflow: ' + state.workflowId,
    'status: ' + state.status,
    ...(state.reviewDecision !== null ? ['reviewDecision: ' + state.reviewDecision] : []),
    'builder: seat=' + state.builder.seatId + ' taskId=' + state.builder.taskId + ' runId=' + (state.builder.runId ?? '-') +
      ' receipt=' + (state.builder.receiptPath ?? '-') + ' sha256=' + (state.builder.receiptSha256 ?? '-'),
    'reviewer: seat=' + state.reviewer.seatId + ' taskId=' + state.reviewer.taskId + ' runId=' + (state.reviewer.runId ?? '-') +
      ' receipt=' + (state.reviewer.receiptPath ?? '-') + ' sha256=' + (state.reviewer.receiptSha256 ?? '-'),
    'state: ' + state.statePath,
  ];
  process.stdout.write(lines.join('\n') + '\n');
  if (state.status === 'failed' && state.error !== null) {
    process.stderr.write(state.error.code + ': ' + state.error.message + '\n');
  }
}

function isAllowedReviewerChange(change: SnapshotChange, after: WorktreeSnapshot, task: TaskInfo): boolean {
  if (change.change === 'deleted') return false;
  const entry = after[change.path];
  if (entry === undefined || entry.kind !== 'file') return false;
  if (!matchesAny(task.allowedPaths, change.path)) return false;
  const receiptRel = 'docs/engineering/tasks/交付-' + task.id + '.md';
  const evidencePrefix = 'docs/engineering/evidence/' + task.id + '/';
  return change.path === receiptRel || change.path.startsWith(evidencePrefix);
}

function executeRun(
  plan: DualSeatPlan,
  pre: PreflightInfo,
  stateDirAbs: string,
  modelsPath: string | undefined,
  cwd: string,
  jsonMode: boolean,
): number {
  const statePath = pre.statePath;
  mkdirSync(stateDirAbs, { recursive: true });
  const state = buildInitialState(plan, pre, statePath);
  persistState(state, statePath);
  const fail = (phase: 'builder' | 'reviewer' | 'handoff', code: string, text: string): number => {
    failState(state, statePath, phase, code, text);
    emitRunOutcome(state, jsonMode, 'run');
    return 1;
  };
  try {
    state.builder.startedAt = new Date().toISOString();
    persistState(state, statePath);
    let builderResult: RunResult;
    try {
      builderResult = runTask({
        taskPath: plan.builder.taskPath,
        bookPath: plan.builder.bookPath,
        ...(modelsPath !== undefined ? { modelsPath } : {}),
        dir: pre.builderReal,
        cwd,
        dryRun: false,
      });
    } catch (error) {
      state.builder.endedAt = new Date().toISOString();
      return fail('builder', CODES.builderRunError, 'builder runTask threw: ' + messageOf(error));
    }
    const builderRaw = serializeRunResult(builderResult);
    writeFileAtomic(join(stateDirAbs, 'builder-result.json'), builderRaw, { force: true });
    applyRunResult(state.builder, builderResult, pre.builderReal, 'builder-result.json', builderRaw);
    state.builder.head = gitHeadOf(pre.builderReal) ?? pre.builderHead;
    persistState(state, statePath);
    if (!(builderResult.ok && builderResult.delivered && builderResult.checkReturn?.exitCode === 0)) {
      return fail(
        'builder',
        CODES.builderNotDelivered,
        'builder runTask did not deliver: ok=' + String(builderResult.ok) + ' delivered=' + String(builderResult.delivered) +
          ' checkReturn.exitCode=' + String(builderResult.checkReturn?.exitCode ?? 'missing'),
      );
    }
    if (!gitWorktreeClean(pre.builderReal)) {
      return fail('builder', CODES.builderWorkdirNotClean, 'builder workdir is not clean after runTask reported delivery');
    }
    const headD = gitHeadOf(pre.builderReal);
    if (headD === null) {
      return fail('builder', CODES.builderHeadInvalid, 'builder HEAD is not a full commit id after runTask reported delivery');
    }
    if (headD === plan.baseSha) {
      return fail('builder', CODES.builderHeadNotAdvanced, 'builder HEAD did not advance past the planned baseSha');
    }
    if (!gitIsAncestor(pre.builderReal, plan.baseSha, headD)) {
      return fail('builder', CODES.builderHeadNotDescendant, 'builder HEAD is not a descendant of the planned baseSha');
    }
    state.builder.commit = headD;
    state.builder.head = headD;
    state.handoff.builderCommit = headD;
    persistState(state, statePath);

    const reviewerTarget = pre.reviewerCanonical;
    const clone = gitRun(
      dirname(reviewerTarget),
      ['clone', '--quiet', '--no-local', '--no-hardlinks', pre.builderReal, reviewerTarget],
      { GIT_ALLOW_PROTOCOL: 'file' },
    );
    if (!clone.ok) {
      return fail('reviewer', CODES.reviewerCloneFailed, 'local git clone failed: ' + oneLine(clone.stderr));
    }
    const checkout = gitRun(reviewerTarget, ['checkout', '--quiet', '--detach', headD]);
    if (!checkout.ok) {
      return fail('reviewer', CODES.reviewerCloneFailed, 'checkout of builder commit in reviewer clone failed: ' + oneLine(checkout.stderr));
    }
    const reviewerStat = safeLstat(reviewerTarget);
    if (reviewerStat === null || !reviewerStat.isDirectory() || reviewerStat.isSymbolicLink()) {
      return fail('reviewer', CODES.reviewerCloneFailed, 'reviewer clone is not a fresh ordinary directory');
    }
    let reviewerReal: string;
    try {
      reviewerReal = realpathSync(reviewerTarget);
    } catch (error) {
      return fail('reviewer', CODES.reviewerCloneFailed, 'cannot resolve reviewer clone realpath: ' + messageOf(error));
    }
    const reviewerHead = gitHeadOf(reviewerReal);
    if (reviewerHead !== headD) {
      return fail(
        'reviewer',
        CODES.reviewerCloneHeadMismatch,
        'reviewer clone HEAD ' + String(reviewerHead) + ' does not match builder commit ' + headD,
      );
    }
    const reviewerCommon = gitCommonDirOf(reviewerReal);
    if (reviewerCommon === null || reviewerCommon === pre.builderCommonDir || !isWithinOrEqual(reviewerReal, reviewerCommon)) {
      return fail(
        'reviewer',
        CODES.reviewerGitIsolationFailed,
        'reviewer clone does not have an independent git common-dir inside its own directory',
      );
    }
    const builderSnapshot = snapshotWorktree(pre.builderReal);
    const reviewerSnapshot = snapshotWorktree(reviewerReal);
    const builderDigest = snapshotDigest(builderSnapshot);
    const reviewerDigest = snapshotDigest(reviewerSnapshot);
    const baseline = {
      schemaVersion: 1,
      kind: DUAL_SEAT_BASELINE_KIND,
      workflowId: plan.workflowId,
      baseSha: plan.baseSha,
      builderCommit: headD,
      builder: {
        head: headD,
        workdir: pre.builderReal,
        gitCommonDir: pre.builderCommonDir,
        digest: builderDigest,
        files: builderSnapshot,
      },
      reviewer: {
        head: headD,
        workdir: reviewerReal,
        gitCommonDir: reviewerCommon,
        digest: reviewerDigest,
        files: reviewerSnapshot,
      },
    };
    writeFileAtomic(join(stateDirAbs, 'baseline.json'), JSON.stringify(baseline, null, 2) + '\n', { force: true });
    state.protectedBaseline = {
      file: 'baseline.json',
      builderFileCount: Object.keys(builderSnapshot).length,
      reviewerFileCount: Object.keys(reviewerSnapshot).length,
      builderDigest,
      reviewerDigest,
    };
    state.handoff.reviewerGitCommonDir = reviewerCommon;
    state.reviewer.workdir = reviewerReal;
    state.reviewer.gitCommonDir = reviewerCommon;
    state.reviewer.baseHead = headD;
    state.handoff.reviewerBaseHead = headD;
    state.reviewer.reviewHead = headD;
    state.reviewer.startedAt = new Date().toISOString();
    state.status = 'reviewer_running';
    state.phase = 'reviewer';
    persistState(state, statePath);

    let reviewerResult: RunResult;
    try {
      reviewerResult = runTask({
        taskPath: plan.reviewer.taskPath,
        bookPath: plan.reviewer.bookPath,
        ...(modelsPath !== undefined ? { modelsPath } : {}),
        dir: reviewerReal,
        cwd,
        dryRun: false,
      });
    } catch (error) {
      state.reviewer.endedAt = new Date().toISOString();
      const text = messageOf(error);
      const code = /not read-only/i.test(text) ? CODES.reviewerReadonlyGate : CODES.reviewerRunError;
      return fail('reviewer', code, 'reviewer runTask threw: ' + text);
    }
    const reviewerRaw = serializeRunResult(reviewerResult);
    writeFileAtomic(join(stateDirAbs, 'reviewer-result.json'), reviewerRaw, { force: true });
    applyRunResult(state.reviewer, reviewerResult, reviewerReal, 'reviewer-result.json', reviewerRaw);
    const reviewHeadNow = gitHeadOf(reviewerReal);
    state.reviewer.reviewHead = reviewHeadNow;
    state.handoff.reviewHead = reviewHeadNow;
    persistState(state, statePath);

    const builderAfter = snapshotWorktree(pre.builderReal);
    const builderChanges = diffSnapshots(builderSnapshot, builderAfter);
    const builderHeadAfter = gitHeadOf(pre.builderReal);
    if (builderChanges.length > 0 || builderHeadAfter !== headD || gitCommonDirOf(pre.builderReal) !== pre.builderCommonDir) {
      const detail = builderChanges.length > 0
        ? builderChanges.map((change) => change.path + ' (' + change.change + ')').join(', ')
        : 'HEAD ' + String(builderHeadAfter) + ' / git-common-dir changed';
      return fail('reviewer', CODES.builderWorkdirMutated, 'builder workdir changed while reviewer ran: ' + detail);
    }
    if (sha256FileOrNull(join(stateDirAbs, 'builder-result.json')) !== state.builder.resultSha256) {
      return fail('handoff', CODES.builderArtifactMutated, 'builder-result.json changed while reviewer ran');
    }
    if (reviewHeadNow !== headD) {
      return fail(
        'reviewer',
        CODES.reviewerHeadChanged,
        'reviewer HEAD changed from ' + headD + ' to ' + String(reviewHeadNow),
      );
    }
    const reviewerAfter = snapshotWorktree(reviewerReal);
    const reviewerChanges = diffSnapshots(reviewerSnapshot, reviewerAfter);
    const violations = reviewerChanges.filter((change) => !isAllowedReviewerChange(change, reviewerAfter, pre.reviewerTask));
    if (violations.length > 0) {
      return fail(
        'reviewer',
        CODES.reviewerBoundaryViolation,
        'reviewer worktree changed outside its own allowed evidence/receipt: ' +
          violations.map((change) => change.path + ' (' + change.change + ')').join(', '),
      );
    }
    if (!(reviewerResult.ok && reviewerResult.delivered && reviewerResult.checkReturn?.exitCode === 0)) {
      return fail(
        'reviewer',
        CODES.reviewerNotDelivered,
        'reviewer runTask did not deliver: ok=' + String(reviewerResult.ok) + ' delivered=' + String(reviewerResult.delivered) +
          ' checkReturn.exitCode=' + String(reviewerResult.checkReturn?.exitCode ?? 'missing'),
      );
    }
    if (typeof state.builder.runId !== 'string' || state.builder.runId === '') {
      return fail('handoff', CODES.seatIdentityInvalid, 'builder runId is missing');
    }
    if (typeof state.reviewer.runId !== 'string' || state.reviewer.runId === '') {
      return fail('handoff', CODES.seatIdentityInvalid, 'reviewer runId is missing');
    }
    if (state.reviewer.runId === state.builder.runId) {
      return fail('handoff', CODES.duplicateRunId, 'reviewer runId equals builder runId; both seats must have distinct runIds');
    }
    if (
      state.reviewer.taskId === state.builder.taskId ||
      state.reviewer.role === state.builder.role ||
      state.reviewer.receiptPath === state.builder.receiptPath
    ) {
      return fail('handoff', CODES.seatIdentityInvalid, 'reviewer taskId/role/receiptPath must be distinct from builder');
    }
    let reviewerReceiptText: string;
    try {
      reviewerReceiptText = readFileSync(join(reviewerReal, reviewerResult.receiptPath), 'utf8');
    } catch (error) {
      return fail(
        'reviewer',
        CODES.reviewConclusionInvalid,
        'cannot read reviewer receipt ' + reviewerResult.receiptPath + ': ' + messageOf(error),
      );
    }
    const conclusion = parseReviewConclusion(reviewerReceiptText);
    if (!conclusion.ok) {
      return fail('reviewer', CODES.reviewConclusionInvalid, conclusion.message);
    }
    state.reviewDecision = conclusion.decision;
    state.status = 'completed';
    state.phase = 'done';
    state.code = null;
    state.message = null;
    state.error = null;
    state.reviewer.reviewHead = headD;
    state.handoff.reviewHead = headD;
    state.endedAt = new Date().toISOString();
    persistState(state, statePath);
    emitRunOutcome(state, jsonMode, 'run');
    return 0;
  } catch (error) {
    const text = 'unexpected dual-seat error: ' + messageOf(error);
    try {
      const phase = state.status === 'builder_running' ? 'builder' : state.status === 'reviewer_running' ? 'reviewer' : 'handoff';
      return fail(phase, CODES.internalError, text);
    } catch {
      return emitCommandError(jsonMode, 'run', CODES.internalError, text, statePath, plan.workflowId, 1);
    }
  }
}

function isStateShape(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== 1 || candidate.kind !== DUAL_SEAT_STATE_KIND) return false;
  if (typeof candidate.workflowId !== 'string') return false;
  if (!['builder_running', 'reviewer_running', 'completed', 'failed'].includes(String(candidate.status))) return false;
  for (const key of ['builder', 'reviewer']) {
    const seat = candidate[key];
    if (typeof seat !== 'object' || seat === null || Array.isArray(seat)) return false;
    const record = seat as Record<string, unknown>;
    if (typeof record.seatId !== 'string' || typeof record.role !== 'string' || typeof record.taskId !== 'string') return false;
  }
  return true;
}

function executeStatus(stateDirAbs: string, jsonMode: boolean): number {
  const statePath = join(stateDirAbs, 'state.json');
  const stat = safeLstat(statePath);
  if (stat === null || !stat.isFile()) {
    return emitCommandError(jsonMode, 'status', CODES.stateNotFound, 'state file not found: ' + statePath, statePath, null, 2);
  }
  let text: string;
  try {
    text = readFileSync(statePath, 'utf8');
  } catch (error) {
    return emitCommandError(jsonMode, 'status', CODES.stateNotFound, 'cannot read state file: ' + messageOf(error), statePath, null, 2);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch {
    return emitCommandError(jsonMode, 'status', CODES.stateInvalid, 'state.json is not valid JSON', statePath, null, 2);
  }
  if (!isStateShape(raw)) {
    return emitCommandError(jsonMode, 'status', CODES.stateInvalid, 'state.json does not match the dual-seat state shape', statePath, null, 2);
  }
  const state = raw as DualSeatState;
  const seatsBySeatId = state.seatsBySeatId ?? {
    [state.builder.seatId]: state.builder,
    [state.reviewer.seatId]: state.reviewer,
  };
  const payload = {
    schemaVersion: 1,
    ok: true,
    command: 'status',
    workflowId: state.workflowId,
    status: state.status,
    phase: state.phase,
    statePath,
    baseSha: state.baseSha,
    reviewDecision: state.reviewDecision ?? null,
    builder: state.builder,
    reviewer: state.reviewer,
    seatsBySeatId,
    handoff: state.handoff,
    protectedBaseline: state.protectedBaseline ?? null,
    ...(state.status === 'failed' && state.error !== undefined && state.error !== null ? { error: state.error } : {}),
  };
  if (jsonMode) {
    emitJson(payload);
    return 0;
  }
  process.stdout.write([
    'workflow: ' + state.workflowId,
    'status: ' + state.status,
    ...(state.reviewDecision ? ['reviewDecision: ' + state.reviewDecision] : []),
    ...(state.status === 'failed' && state.error ? ['error: ' + state.error.code + ': ' + state.error.message] : []),
    'builder: seat=' + state.builder.seatId + ' runId=' + String(state.builder.runId) + ' receipt=' + String(state.builder.receiptPath),
    'reviewer: seat=' + state.reviewer.seatId + ' runId=' + String(state.reviewer.runId) + ' receipt=' + String(state.reviewer.receiptPath),
    'state: ' + statePath,
  ].join('\n') + '\n');
  return 0;
}

export function runDualSeat(argv: string[]): number {
  const jsonRequested = argv.includes('--json');
  const subcommand = argv[0];
  if (subcommand === undefined || subcommand === '--help' || subcommand === '-h' || subcommand === 'help') {
    process.stdout.write(DUAL_SEAT_USAGE + '\n');
    return 0;
  }
  if (subcommand !== 'run' && subcommand !== 'status') {
    return emitCommandError(
      jsonRequested,
      null,
      CODES.unknownSubcommand,
      'Unknown dual-seat subcommand: ' + subcommand + '. Use run or status.',
      null,
      null,
      2,
    );
  }
  const command = subcommand;
  const rest = argv.slice(1);
  if (rest.includes('--help') || rest.includes('-h') || rest[0] === 'help') {
    process.stdout.write((command === 'status' ? DUAL_SEAT_STATUS_USAGE : DUAL_SEAT_USAGE) + '\n');
    return 0;
  }
  let values: Record<string, unknown>;
  try {
    const parsed = command === 'run'
      ? parseArgs({
          args: rest,
          options: {
            plan: { type: 'string' },
            'state-dir': { type: 'string' },
            models: { type: 'string' },
            'dry-run': { type: 'boolean' },
            json: { type: 'boolean' },
          },
          strict: true,
          allowPositionals: false,
        })
      : parseArgs({
          args: rest,
          options: {
            'state-dir': { type: 'string' },
            json: { type: 'boolean' },
          },
          strict: true,
          allowPositionals: false,
        });
    values = parsed.values as Record<string, unknown>;
  } catch (error) {
    return emitCommandError(jsonRequested, command, CODES.usage, messageOf(error), null, null, 2);
  }
  const jsonMode = values.json === true || jsonRequested;
  const stateDirValue = typeof values['state-dir'] === 'string' ? values['state-dir'] : undefined;
  if (stateDirValue === undefined || stateDirValue.trim() === '') {
    return emitCommandError(jsonMode, command, CODES.usage, '--state-dir=<dir> is required and must be non-empty.', null, null, 2);
  }
  const stateDirAbs = resolve(process.cwd(), stateDirValue);
  const statePath = join(stateDirAbs, 'state.json');
  if (command === 'status') {
    return executeStatus(stateDirAbs, jsonMode);
  }
  const planValue = typeof values.plan === 'string' ? values.plan : undefined;
  if (planValue === undefined || planValue.trim() === '') {
    return emitCommandError(jsonMode, 'run', CODES.usage, '--plan=<file> is required and must be non-empty.', statePath, null, 2);
  }
  const modelsValue = values.models;
  if (modelsValue !== undefined && (typeof modelsValue !== 'string' || modelsValue.trim() === '')) {
    return emitCommandError(jsonMode, 'run', CODES.usage, '--models must be a non-empty file path when given.', statePath, null, 2);
  }
  const modelsPath = typeof modelsValue === 'string' ? modelsValue : undefined;
  const planPath = resolve(process.cwd(), planValue);
  let planText: string;
  try {
    planText = readFileSync(planPath, 'utf8');
  } catch (error) {
    return emitCommandError(jsonMode, 'run', CODES.invalidPlan, 'cannot read plan file ' + planPath + ': ' + messageOf(error), statePath, null, 2);
  }
  let plan: DualSeatPlan;
  try {
    plan = parseDualSeatPlan(planText);
  } catch (error) {
    if (error instanceof DualSeatInputError) {
      return emitCommandError(jsonMode, 'run', error.code, error.message, statePath, null, 2);
    }
    throw error;
  }
  let pre: PreflightInfo;
  try {
    pre = preflightDualSeat(plan, stateDirAbs);
  } catch (error) {
    if (error instanceof DualSeatInputError) {
      return emitCommandError(jsonMode, 'run', error.code, error.message, statePath, plan.workflowId, 2);
    }
    throw error;
  }
  if (values['dry-run'] === true) {
    if (jsonMode) emitJson(buildDryRunPayload(plan, pre, stateDirAbs));
    else process.stdout.write(buildPreview(plan, pre, stateDirAbs));
    return 0;
  }
  try {
    return executeRun(plan, pre, stateDirAbs, modelsPath, process.cwd(), jsonMode);
  } catch (error) {
    return emitCommandError(
      jsonMode,
      'run',
      CODES.internalError,
      'unexpected dual-seat error: ' + messageOf(error),
      statePath,
      plan.workflowId,
      2,
    );
  }
}
