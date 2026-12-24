/**
 * Read-only command layer for `flow progress`.
 *
 * Reads the repository artifacts (plan documents, task packages, delivery receipts, lead
 * review records and the optional dispatch ledger), asks git for the current HEAD in a
 * strictly read-only way, and hands the raw text to the pure projection core.
 * Nothing in this module writes a file, a lock, a cache or git state.
 */

import { spawnSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { TextDecoder } from 'node:util';
import type { Stats } from 'node:fs';

import {
  PROGRESS_BOUNDARY,
  PROGRESS_COMMAND,
  PROGRESS_SCHEMA_VERSION,
  extractTaskRefsFromPlanText,
  planDirDate,
  projectProgress,
  renderProgressText,
  selectAutoPlanCandidate,
} from '../core/progress.ts';
import type {
  ProgressDiagnostic,
  ProgressPlan,
  ProgressPlanCandidate,
  ProgressReport,
  ProgressReviewFile,
  ProgressSchedClaimFile,
  ProgressTextFile,
} from '../core/progress.ts';
import { AgentRunsInputError, runnerLedgerPaths } from '../core/agent-runs.ts';
import { FlowHomeError, resolveFlowHome } from '../core/home.ts';
import { ACTIVE_RUNS_DIRNAME } from '../core/active-runs.ts';

export const PROGRESS_USAGE = [
  'Usage: flow progress [--dir=<dir>] [--plan=<file-or-dir> | --tasks=<ID[,ID]>] [--review-scope=all|plan] [--review-limit=<n>] [--now=<iso>] [--sched-state-dir=<dir>] [--json]',
  '       flow progress --help | -h',
  '       flow help progress',
  '',
  'boundary: "read-only-progress-projection"',
  '',
  'Read-only, offline progress projection derived only from existing engineering artifacts:',
  '  plan references (docs/engineering/plans/<dir>/{README,PLAN}.md, or an explicit --plan/--tasks),',
  '  task packages, delivery receipts, lead review records and the optional agent-runs.jsonl ledger.',
  'It never writes a progress file, never invents a status and never hardcodes a task ID;',
  'anything that cannot be proven is reported as unknown with an explicit reason.',
  '',
  'Options:',
  '  --dir=<dir>              project root (default: current directory; must be an existing directory)',
  '  --plan=<file-or-dir>     explicit plan Markdown file or directory (README.md preferred, then PLAN.md);',
  '                           only explicit docs/engineering/tasks/<ID>.task.json paths outside fenced code blocks count',
  '  --tasks=<ID[,ID]>        explicit task IDs (letters/digits/underscore/hyphen; each .task.json must exist);',
  '                           mutually exclusive with --plan, input order kept and duplicates removed',
  '  --review-scope=all|plan  review statistics scope (default all); plan = only reviews matching the known plan task IDs',
  '  --review-limit=<n>       number of recent review records and unadopted audit receipts (positive integer, default 5)',
  '  --now=<iso>              explicit observation time for active-marker / scheduler-claim TTL expiry;',
  '                           omit it to keep the projection clock-free and byte-identical',
  '  --sched-state-dir=<dir>  optional scheduler state directory; read-only scan of claims/*.claim.json',
  '  --json                   one-line JSON envelope on stdout; stderr stays empty on success and error',
  '',
  'Exit codes: 0 projection complete (plan/passRate may be unknown or partial; changes_requested/blocked are observations);',
  '            2 usage or input error (no stack trace).',
  '',
  'JSON contract: schemaVersion=1, ok, command="progress", boundary="read-only-progress-projection";',
  'plan{state,source,taskIds,planPath,planDate,reason,candidates}; tasks[]; waves[]; current[]; next[];',
  'nextParallel; upcoming[]; summary{plannedCount,completedCount,...,completionRate};',
  'reviews{recent,unadoptedAuditReceipts,unadoptedTotalCount,passRate}; diagnostics[].',
  'Without --now no wall-clock time is emitted: asOf is the read-only git HEAD or "unknown"; repeated runs are byte-identical.',
].join('\n');

export class ProgressInputError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ProgressInputError';
    this.code = code;
  }
}

export interface BuildProgressOptions {
  dir?: string;
  plan?: string;
  tasks?: string[] | string;
  reviewScope?: 'all' | 'plan';
  reviewLimit?: number;
  now?: string;
  schedStateDir?: string;
}

type ParsedProgressArgs =
  | { kind: 'help' }
  | { kind: 'run'; options: BuildProgressOptions; json: boolean };

const VALUE_FLAGS = new Set(['dir', 'plan', 'tasks', 'review-scope', 'review-limit', 'now', 'sched-state-dir']);
const TASK_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

function parseProgressArgs(argv: string[]): ParsedProgressArgs {
  if (argv[0] === 'help' || argv.includes('--help') || argv.includes('-h')) {
    return { kind: 'help' };
  }
  const values = new Map<string, string>();
  let json = false;
  for (const arg of argv) {
    if (arg === '--json') {
      if (json) throw new ProgressInputError('DUPLICATE_FLAG', 'duplicate flag: --json');
      json = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const equals = arg.indexOf('=');
      const name = equals < 0 ? arg.slice(2) : arg.slice(2, equals);
      if (!VALUE_FLAGS.has(name)) {
        throw new ProgressInputError('UNKNOWN_FLAG', 'unknown flag: ' + arg);
      }
      if (equals < 0) {
        throw new ProgressInputError('MISSING_FLAG_VALUE', 'flag --' + name + ' requires =<value>.');
      }
      const value = arg.slice(equals + 1);
      if (value.trim() === '') {
        throw new ProgressInputError('EMPTY_FLAG_VALUE', 'flag --' + name + ' must have a non-empty value.');
      }
      if (values.has(name)) {
        throw new ProgressInputError('DUPLICATE_FLAG', 'duplicate flag: --' + name);
      }
      values.set(name, value);
      continue;
    }
    if (arg.startsWith('-') && arg !== '-') {
      throw new ProgressInputError('UNKNOWN_FLAG', 'unknown flag: ' + arg);
    }
    throw new ProgressInputError('UNEXPECTED_ARGUMENT', 'unexpected positional argument: ' + arg);
  }

  const planArg = values.get('plan');
  const tasksArg = values.get('tasks');
  if (planArg !== undefined && tasksArg !== undefined) {
    throw new ProgressInputError('CONFLICTING_SELECTORS', '--plan and --tasks are mutually exclusive.');
  }

  const options: BuildProgressOptions = {};
  const dir = values.get('dir');
  if (dir !== undefined) options.dir = dir;
  if (planArg !== undefined) options.plan = planArg;
  if (tasksArg !== undefined) options.tasks = tasksArg;

  const scope = values.get('review-scope');
  if (scope !== undefined) {
    if (scope !== 'all' && scope !== 'plan') {
      throw new ProgressInputError('INVALID_REVIEW_SCOPE', 'invalid --review-scope: ' + scope + ' (expected all|plan).');
    }
    options.reviewScope = scope;
  }
  const limit = values.get('review-limit');
  if (limit !== undefined) {
    if (!/^[0-9]+$/.test(limit)) {
      throw new ProgressInputError('INVALID_REVIEW_LIMIT', 'invalid --review-limit: ' + limit + ' (expected a positive integer).');
    }
    const parsed = Number(limit);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      throw new ProgressInputError('INVALID_REVIEW_LIMIT', 'invalid --review-limit: ' + limit + ' (expected a positive integer).');
    }
    options.reviewLimit = parsed;
  }
  const nowArg = values.get('now');
  if (nowArg !== undefined) {
    if (nowArg.trim() === '' || Number.isNaN(Date.parse(nowArg))) {
      throw new ProgressInputError('INVALID_NOW', 'invalid --now: ' + nowArg + ' (expected an ISO-8601 timestamp).');
    }
    options.now = nowArg.trim();
  }
  const schedArg = values.get('sched-state-dir');
  if (schedArg !== undefined) {
    if (schedArg.trim() === '') {
      throw new ProgressInputError('INVALID_SCHED_STATE_DIR', '--sched-state-dir requires a non-empty path.');
    }
    options.schedStateDir = schedArg;
  }
  return { kind: 'run', options, json };
}

function writeCliError(json: boolean, code: string, message: string): void {
  if (json) {
    process.stdout.write(
      JSON.stringify({
        schemaVersion: PROGRESS_SCHEMA_VERSION,
        ok: false,
        command: PROGRESS_COMMAND,
        boundary: PROGRESS_BOUNDARY,
        error: { code, message },
      }) + '\n',
    );
    return;
  }
  process.stderr.write('progress: ' + message + '\n');
}

function toPosix(value: string): string {
  return value.split(sep).join('/');
}

function displayPath(dirAbs: string, absPath: string): string {
  const rel = relative(dirAbs, absPath);
  if (rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)) return toPosix(rel);
  return toPosix(absPath);
}

function safeLstat(path: string): Stats | null {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}

function readTextFileSafe(absPath: string): ProgressTextFile {
  let bytes: Buffer;
  try {
    bytes = readFileSync(absPath);
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { exists: false };
    return { exists: true, error: 'read_error' };
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { exists: true, text };
  } catch {
    return { exists: true, error: 'invalid_utf8' };
  }
}

function readStrictUtf8(absPath: string, label: string): string {
  let bytes: Buffer;
  try {
    bytes = readFileSync(absPath);
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    throw new ProgressInputError(
      'PLAN_FILE_UNREADABLE',
      'cannot read ' + label + ' (' + String(code ?? 'read error') + ').',
    );
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new ProgressInputError('PLAN_FILE_NOT_UTF8', label + ' is not valid UTF-8.');
  }
}

function listDirectorySafe(absPath: string): string[] | null {
  try {
    return readdirSync(absPath);
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw new ProgressInputError('DIR_UNREADABLE', 'cannot read directory ' + absPath + ' (' + String(code ?? 'read error') + ').');
  }
}

function normalizeTasksOption(tasks: string[] | string | undefined): string[] | undefined {
  if (tasks === undefined) return undefined;
  const parts = typeof tasks === 'string' ? tasks.split(',') : tasks;
  if (parts.length === 0) {
    throw new ProgressInputError('EMPTY_TASKS', '--tasks must name at least one task ID.');
  }
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const part of parts) {
    if (typeof part !== 'string' || !TASK_ID_PATTERN.test(part)) {
      throw new ProgressInputError('INVALID_TASK_ID', 'invalid task ID: ' + String(part) + ' (allowed: [A-Za-z0-9_-]+).');
    }
    if (!seen.has(part)) {
      seen.add(part);
      ids.push(part);
    }
  }
  return ids;
}

function resolvePlanArgument(value: string, dirAbs: string, cwd: string): string {
  if (isAbsolute(value)) {
    if (safeLstat(value) !== null) return value;
    throw new ProgressInputError('PLAN_INPUT_MISSING', '--plan path does not exist: ' + value);
  }
  const bases = [cwd];
  if (resolve(dirAbs) !== resolve(cwd)) bases.push(dirAbs);
  for (const base of bases) {
    const candidate = resolve(base, value);
    if (safeLstat(candidate) !== null) return candidate;
  }
  throw new ProgressInputError('PLAN_INPUT_MISSING', '--plan path does not exist: ' + value);
}

function resolveExplicitPlan(
  value: string,
  dirAbs: string,
  cwd: string,
  diagnostics: ProgressDiagnostic[],
): ProgressPlan {
  const target = resolvePlanArgument(value, dirAbs, cwd);
  const stat = safeLstat(target);
  if (stat === null) throw new ProgressInputError('PLAN_INPUT_MISSING', '--plan path does not exist: ' + value);
  if (stat.isSymbolicLink()) {
    throw new ProgressInputError('PLAN_INPUT_NOT_REGULAR', '--plan must name a regular file or directory (not a symlink): ' + value);
  }
  let planAbs = target;
  if (stat.isDirectory()) {
    let found: string | null = null;
    for (const name of ['README.md', 'PLAN.md']) {
      const candidate = join(target, name);
      const candidateStat = safeLstat(candidate);
      if (candidateStat === null) continue;
      if (candidateStat.isSymbolicLink()) {
        diagnostics.push({
          code: 'SYMLINK_SKIPPED',
          message: 'symlink plan document skipped: ' + name,
          path: displayPath(dirAbs, candidate),
        });
        continue;
      }
      if (!candidateStat.isFile()) continue;
      found = candidate;
      break;
    }
    if (found === null) {
      throw new ProgressInputError('PLAN_FILE_MISSING', 'no README.md or PLAN.md found in plan directory: ' + value);
    }
    planAbs = found;
  } else if (!stat.isFile()) {
    throw new ProgressInputError('PLAN_INPUT_NOT_REGULAR', '--plan must name a regular file or directory: ' + value);
  }
  const text = readStrictUtf8(planAbs, '--plan file');
  const taskIds = extractTaskRefsFromPlanText(text);
  if (taskIds.length === 0) {
    return {
      state: 'unknown',
      source: 'plan-file',
      taskIds: [],
      planPath: displayPath(dirAbs, planAbs),
      planDate: null,
      reason: 'no_task_package_refs_in_plan',
      candidates: [],
    };
  }
  return {
    state: 'known',
    source: 'plan-file',
    taskIds,
    planPath: displayPath(dirAbs, planAbs),
    planDate: null,
    reason: null,
    candidates: [],
  };
}

function autoDiscoverPlan(dirAbs: string, diagnostics: ProgressDiagnostic[]): ProgressPlan {
  const plansDir = join(dirAbs, 'docs', 'engineering', 'plans');
  let names: string[] | null;
  try {
    names = listDirectorySafe(plansDir);
  } catch (error) {
    diagnostics.push({
      code: 'plans_dir_unreadable',
      message: error instanceof Error ? error.message : String(error),
      path: displayPath(dirAbs, plansDir),
    });
    names = null;
  }
  if (names === null) {
    return {
      state: 'unknown',
      source: 'auto-plan',
      taskIds: [],
      planPath: null,
      planDate: null,
      reason: 'no_active_plan_discovered',
      candidates: [],
    };
  }
  const candidates: ProgressPlanCandidate[] = [];
  for (const name of [...names].sort()) {
    const dirPath = join(plansDir, name);
    const dirStat = safeLstat(dirPath);
    if (dirStat === null) continue;
    if (dirStat.isSymbolicLink()) {
      diagnostics.push({
        code: 'SYMLINK_SKIPPED',
        message: 'symlink plan candidate skipped: ' + name,
        path: displayPath(dirAbs, dirPath),
      });
      continue;
    }
    if (!dirStat.isDirectory()) continue;
    let planFile: string | null = null;
    for (const candidateName of ['README.md', 'PLAN.md']) {
      const candidatePath = join(dirPath, candidateName);
      const candidateStat = safeLstat(candidatePath);
      if (candidateStat === null) continue;
      if (candidateStat.isSymbolicLink()) {
        diagnostics.push({
          code: 'SYMLINK_SKIPPED',
          message: 'symlink plan document skipped: ' + candidateName,
          path: displayPath(dirAbs, candidatePath),
        });
        continue;
      }
      if (!candidateStat.isFile()) continue;
      planFile = candidateName;
      break;
    }
    if (planFile === null) continue;
    const docAbs = join(dirPath, planFile);
    let text: string;
    try {
      text = readStrictUtf8(docAbs, 'plan document');
    } catch {
      diagnostics.push({
        code: 'plan_candidate_unreadable',
        message: 'plan candidate skipped because its plan document is unreadable or not UTF-8',
        path: displayPath(dirAbs, docAbs),
      });
      continue;
    }
    const taskIds = extractTaskRefsFromPlanText(text);
    if (taskIds.length === 0) continue;
    candidates.push({
      path: displayPath(dirAbs, docAbs),
      dirName: name,
      planFile,
      taskIds,
      date: planDirDate(name),
    });
  }
  const candidatePaths = candidates.map((candidate) => candidate.path).sort();
  const selection = selectAutoPlanCandidate(candidates);
  if (selection.state === 'unknown') {
    return {
      state: 'unknown',
      source: 'auto-plan',
      taskIds: [],
      planPath: null,
      planDate: null,
      reason: selection.reason,
      candidates: candidatePaths,
    };
  }
  return {
    state: 'known',
    source: 'auto-plan',
    taskIds: selection.candidate.taskIds,
    planPath: selection.candidate.path,
    planDate: selection.candidate.date,
    reason: null,
    candidates: candidatePaths,
  };
}

function readGitHeadReadOnly(dirAbs: string): string {
  const result = spawnSync('git', ['--no-optional-locks', 'rev-parse', 'HEAD'], {
    cwd: dirAbs,
    encoding: 'utf8',
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    timeout: 5000,
    maxBuffer: 1024 * 1024,
  });
  if (result.error !== undefined || result.status !== 0) return 'unknown';
  const stdout = (result.stdout ?? '').trim();
  return /^[0-9a-f]{40,64}$/.test(stdout) ? stdout : 'unknown';
}

interface LoadedProject {
  plan: ProgressPlan;
  taskPackages: Record<string, ProgressTextFile>;
  receipts: Record<string, ProgressTextFile>;
  reviews: ProgressReviewFile[];
  decisionDocs: ProgressReviewFile[];
  reviewDirectoryPresent: boolean;
  agentRuns: ProgressTextFile;
  externalAgentRuns?: ProgressTextFile;
  activeRuns?: ProgressTextFile;
  schedClaims: ProgressSchedClaimFile[];
  diagnostics: ProgressDiagnostic[];
}

function loadSchedClaims(
  dirAbs: string,
  schedStateDir: string | undefined,
  cwd: string,
  diagnostics: ProgressDiagnostic[],
): ProgressSchedClaimFile[] {
  const claims: ProgressSchedClaimFile[] = [];
  if (schedStateDir === undefined) return claims;
  const stateAbs = isAbsolute(schedStateDir) ? schedStateDir : resolve(cwd, schedStateDir);
  const stateStat = safeLstat(stateAbs);
  if (stateStat === null) {
    diagnostics.push({
      code: 'sched_state_dir_missing',
      message: 'Scheduler state directory does not exist; no claims were read.',
    });
    return claims;
  }
  if (stateStat.isSymbolicLink() || !stateStat.isDirectory()) {
    diagnostics.push({
      code: 'sched_state_dir_unsafe',
      message: 'Scheduler state directory is a symlink or not a directory; no claims were read.',
    });
    return claims;
  }
  const claimsDir = join(stateAbs, 'claims');
  const claimsStat = safeLstat(claimsDir);
  if (claimsStat === null) {
    diagnostics.push({
      code: 'sched_state_dir_missing',
      message: 'Scheduler state directory has no claims directory; no claims were read.',
    });
    return claims;
  }
  if (claimsStat.isSymbolicLink() || !claimsStat.isDirectory()) {
    diagnostics.push({
      code: 'sched_state_dir_unsafe',
      message: 'Scheduler claims path is a symlink or not a directory; no claims were read.',
    });
    return claims;
  }
  let names: string[];
  try {
    names = readdirSync(claimsDir);
  } catch {
    diagnostics.push({
      code: 'sched_state_dir_unsafe',
      message: 'Scheduler claims directory could not be read; no claims were read.',
    });
    return claims;
  }
  for (const name of [...names].sort()) {
    if (!name.endsWith('.claim.json')) continue;
    const absPath = join(claimsDir, name);
    const stat = safeLstat(absPath);
    if (stat === null) continue;
    if (stat.isSymbolicLink()) {
      diagnostics.push({
        code: 'SYMLINK_SKIPPED',
        message: 'symlink scheduler claim skipped: ' + name,
        path: displayPath(dirAbs, absPath),
      });
      continue;
    }
    if (!stat.isFile()) continue;
    claims.push({
      path: displayPath(dirAbs, absPath),
      file: readTextFileSafe(absPath),
    });
  }
  return claims;
}

function loadProject(dirAbs: string, options: BuildProgressOptions, cwd: string): LoadedProject {
  const diagnostics: ProgressDiagnostic[] = [];
  const planArg = options.plan;
  const explicitTasks = normalizeTasksOption(options.tasks);
  if (planArg !== undefined && explicitTasks !== undefined) {
    throw new ProgressInputError('CONFLICTING_SELECTORS', '--plan and --tasks are mutually exclusive.');
  }

  let plan: ProgressPlan;
  if (explicitTasks !== undefined) {
    for (const id of explicitTasks) {
      const packagePath = join(dirAbs, 'docs', 'engineering', 'tasks', id + '.task.json');
      const stat = safeLstat(packagePath);
      if (stat === null || !stat.isFile()) {
        throw new ProgressInputError(
          'TASK_PACKAGE_MISSING',
          'explicit --tasks entry has no task package: docs/engineering/tasks/' + id + '.task.json',
        );
      }
    }
    plan = {
      state: 'known',
      source: 'tasks-arg',
      taskIds: explicitTasks,
      planPath: null,
      planDate: null,
      reason: null,
      candidates: [],
    };
  } else if (planArg !== undefined) {
    plan = resolveExplicitPlan(planArg, dirAbs, cwd, diagnostics);
  } else {
    plan = autoDiscoverPlan(dirAbs, diagnostics);
  }

  const taskPackages: Record<string, ProgressTextFile> = {};
  for (const id of plan.taskIds) {
    taskPackages[id] = readTextFileSafe(join(dirAbs, 'docs', 'engineering', 'tasks', id + '.task.json'));
  }

  // Load every delivery receipt so unadopted independent audit receipts are visible even
  // when they belong to a task outside the active plan. Plan-task lookups use the same map.
  const receipts: Record<string, ProgressTextFile> = {};
  const tasksDir = join(dirAbs, 'docs', 'engineering', 'tasks');
  const taskNames = listDirectorySafe(tasksDir) ?? [];
  for (const name of [...taskNames].sort()) {
    const match = /^交付-(.+)\.md$/.exec(name);
    if (match === null) continue;
    const taskId = match[1] ?? '';
    if (taskId === '') continue;
    receipts[taskId] = readTextFileSafe(join(tasksDir, name));
  }
  for (const id of plan.taskIds) {
    if (receipts[id] === undefined) {
      receipts[id] = readTextFileSafe(join(tasksDir, '交付-' + id + '.md'));
    }
  }

  // Reviews: regular 审查-*.md files drive passRate/recent; other regular .md files in
  // the review directory are decided-document candidates for adoption Rules B/C only.
  const reviews: ProgressReviewFile[] = [];
  const decisionDocs: ProgressReviewFile[] = [];
  const reviewDirAbs = join(dirAbs, 'docs', 'engineering', 'review');
  let reviewNames: string[] | null = null;
  try {
    reviewNames = listDirectorySafe(reviewDirAbs);
  } catch (error) {
    diagnostics.push({
      code: 'review_dir_unreadable',
      message: error instanceof Error ? error.message : String(error),
      path: displayPath(dirAbs, reviewDirAbs),
    });
    reviewNames = null;
  }
  const reviewDirectoryPresent = reviewNames !== null;
  for (const name of [...(reviewNames ?? [])].sort()) {
    if (!name.endsWith('.md')) continue;
    const isReview = /^审查-.*\.md$/.test(name);
    const absPath = join(reviewDirAbs, name);
    const stat = safeLstat(absPath);
    if (stat === null) continue;
    if (stat.isSymbolicLink()) {
      diagnostics.push({
        code: 'SYMLINK_SKIPPED',
        message: (isReview ? 'symlink review file skipped: ' : 'symlink review-directory document skipped: ') + name,
        path: displayPath(dirAbs, absPath),
      });
      continue;
    }
    if (!stat.isFile()) continue;
    const entry: ProgressReviewFile = {
      path: displayPath(dirAbs, absPath),
      file: readTextFileSafe(absPath),
    };
    if (isReview) reviews.push(entry);
    else decisionDocs.push(entry);
  }

  // Task package metadata for every task that can appear in review/receipt lists, so
  // titles/roles are enriched even outside the active plan (plan tasks already loaded).
  const extraIds = new Set<string>();
  for (const id of Object.keys(receipts)) extraIds.add(id);
  for (const name of [...(reviewNames ?? [])]) {
    if (!name.endsWith('.md')) continue;
    let id = name.slice(0, -3);
    if (id.startsWith('审查-')) id = id.slice(3);
    id = id.replace(/-\d{4}-\d{2}-\d{2}$/, '');
    if (/^[A-Za-z0-9_-]+$/.test(id)) extraIds.add(id);
  }
  for (const id of extraIds) {
    if (taskPackages[id] === undefined) {
      taskPackages[id] = readTextFileSafe(join(tasksDir, id + '.task.json'));
    }
  }

  const agentRuns = readTextFileSafe(join(dirAbs, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl'));
  let externalAgentRuns: ProgressTextFile | undefined;
  let activeRuns: ProgressTextFile | undefined;
  try {
    const ledgerPaths = runnerLedgerPaths(dirAbs);
    const legacyAgentRuns = join(dirAbs, 'docs', 'engineering', 'evidence', 'agent-runs.jsonl');
    if (ledgerPaths.agentRuns !== legacyAgentRuns) {
      externalAgentRuns = readTextFileSafe(ledgerPaths.agentRuns);
    }
    const flowHome = resolveFlowHome();
    activeRuns = readTextFileSafe(join(flowHome, ACTIVE_RUNS_DIRNAME, ledgerPaths.projectKey + '.jsonl'));
  } catch (error) {
    if (error instanceof FlowHomeError || error instanceof AgentRunsInputError) {
      diagnostics.push({
        code: 'runner_ledger_unavailable',
        message: 'External runner / active-run ledgers could not be located ('
          + (error instanceof FlowHomeError ? 'FLOW_HOME' : 'git project identity')
          + '); they are ignored for this projection.',
      });
    } else {
      throw error;
    }
  }
  const schedClaims = loadSchedClaims(dirAbs, options.schedStateDir, cwd, diagnostics);

  return {
    plan,
    taskPackages,
    receipts,
    reviews,
    decisionDocs,
    reviewDirectoryPresent,
    agentRuns,
    externalAgentRuns,
    activeRuns,
    schedClaims,
    diagnostics,
  };
}

/**
 * Programmatic entry: same projection as the CLI (no printing, no exit). Throws
 * ProgressInputError for the same usage/input failures the CLI maps to exit 2.
 */
export function buildProgressReport(options: BuildProgressOptions = {}): ProgressReport {
  const cwd = process.cwd();
  const dirAbs = resolve(cwd, options.dir ?? '.');
  let dirStat: Stats | null = null;
  try {
    dirStat = statSync(dirAbs);
  } catch {
    throw new ProgressInputError('INPUT_DIR_MISSING', '--dir does not exist: ' + (options.dir ?? '.'));
  }
  if (dirStat === null || !dirStat.isDirectory()) {
    throw new ProgressInputError('INPUT_DIR_NOT_DIRECTORY', '--dir is not a directory: ' + (options.dir ?? '.'));
  }
  try {
    readdirSync(dirAbs);
  } catch {
    throw new ProgressInputError('INPUT_DIR_UNREADABLE', '--dir is not readable: ' + (options.dir ?? '.'));
  }

  const scope = options.reviewScope ?? 'all';
  if (scope !== 'all' && scope !== 'plan') {
    throw new ProgressInputError('INVALID_REVIEW_SCOPE', 'invalid reviewScope: ' + String(scope));
  }
  const limit = options.reviewLimit ?? 5;
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new ProgressInputError('INVALID_REVIEW_LIMIT', 'reviewLimit must be a positive integer.');
  }

  const loaded = loadProject(dirAbs, options, cwd);
  const asOf = readGitHeadReadOnly(dirAbs);
  return projectProgress({
    asOf,
    plan: loaded.plan,
    reviewScope: scope,
    reviewLimit: limit,
    taskPackages: loaded.taskPackages,
    receipts: loaded.receipts,
    reviews: loaded.reviews,
    decisionDocs: loaded.decisionDocs,
    agentRuns: loaded.agentRuns,
    ...(loaded.externalAgentRuns !== undefined ? { externalAgentRuns: loaded.externalAgentRuns } : {}),
    ...(loaded.activeRuns !== undefined ? { activeRuns: loaded.activeRuns } : {}),
    schedClaims: loaded.schedClaims,
    observedAt: options.now ?? null,
    reviewDirectoryPresent: loaded.reviewDirectoryPresent,
    initialDiagnostics: loaded.diagnostics,
  });
}

export function runProgress(argv: string[]): number {
  const wantsJson = argv.includes('--json') || argv.some((arg) => arg.startsWith('--json='));
  try {
    const parsed = parseProgressArgs(argv);
    if (parsed.kind === 'help') {
      process.stdout.write(PROGRESS_USAGE + '\n');
      return 0;
    }
    const report = buildProgressReport(parsed.options);
    if (parsed.json) {
      process.stdout.write(JSON.stringify(report) + '\n');
    } else {
      process.stdout.write(renderProgressText(report) + '\n');
    }
    return 0;
  } catch (error) {
    if (error instanceof ProgressInputError) {
      writeCliError(wantsJson, error.code, error.message);
      return 2;
    }
    const message = error instanceof Error ? error.message : String(error);
    writeCliError(wantsJson, 'internal_error', 'progress failed: ' + message);
    return 2;
  }
}
