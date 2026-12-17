/**
 * PF-TASK-TOOLS-01 command layer: public `flow task new` / `flow task validate`.
 *
 * Reuses the shared task-package parser (`src/core/task-package.ts`) and the brief
 * parser/renderer (`src/core/brief.ts`) instead of defining a second schema. IO, git
 * commit resolution and writes live here; semantic field checks live in the core.
 *
 * Exit semantics (mapped by the CLI):
 * - `task new`: 0 written; 2 usage/input/conflict/existing-file (never overwrites).
 * - `task validate`: 0 valid; 1 validation findings (report object); 2 usage/read error.
 * Both commands are read-only except `task new` writing its one new JSON file.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { parseBriefTaskPackage, renderBrief } from '../core/brief.ts';
import type { BriefTaskPackage } from '../core/brief.ts';
import { normalizePath } from '../core/glob.ts';
import {
  TASK_ROLE_VALUES,
  TaskPackageError,
  defaultForbiddenPathsForRole,
  diagnoseTaskPackageParseError,
  fixForTaskField,
  isReadOnlyTaskRole,
  parseTaskPackageJson,
  taskEvidenceGlob,
  taskReceiptPath,
  validateTaskPackageRoleContract,
} from '../core/task-package.ts';
import type { TaskContractIssue, TaskPackageParseResult, TaskRole } from '../core/task-package.ts';

export class TaskInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;
  readonly field: string | undefined;

  constructor(message: string, hint: string, path?: string, field?: string) {
    super(message);
    this.name = 'TaskInputError';
    this.hint = hint;
    this.path = path;
    this.field = field;
  }
}

const TASK_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const PLACEHOLDER_ID = /^(TBD|TODO)$/i;

function isRole(value: string): value is TaskRole {
  return (TASK_ROLE_VALUES as readonly string[]).includes(value);
}

function normalizeRole(raw: string): string {
  return raw.trim().toLowerCase();
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function resolveDirectory(cwd: string, rawDir: string | undefined, label: string): string {
  const absolute = rawDir === undefined ? cwd : resolveFrom(cwd, rawDir);
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new TaskInputError(
        `${label} directory does not exist.`,
        `Point ${label} at an existing directory; relative paths resolve from the current directory.`,
        absolute,
      );
    }
    throw new TaskInputError(
      `cannot read ${label} directory.`,
      'Check directory permissions and retry.',
      absolute,
    );
  }
  if (!stats.isDirectory()) {
    throw new TaskInputError(
      `${label} path is not a directory.`,
      `Point ${label} at a directory, not a file.`,
      absolute,
    );
  }
  return absolute;
}

type CommitResolution =
  | { ok: true; oid: string }
  | { ok: false; reason: string };

/** Resolve one ref to an existing git commit object in `dir` (read-only git plumbing only). */
function resolveCommit(dir: string, rawRef: string): CommitResolution {
  const ref = rawRef.trim();
  if (ref === '' || ref.startsWith('-') || /[\0\r\n]/.test(ref)) {
    return { ok: false, reason: 'ref is empty, starts with "-", or contains control characters' };
  }
  try {
    const output = execFileSync(
      'git',
      ['--no-optional-locks', '--no-replace-objects', 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`],
      {
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 15_000,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' },
      },
    ).trim();
    if (!/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(output)) {
      return { ok: false, reason: 'git did not return a canonical commit OID' };
    }
    return { ok: true, oid: output };
  } catch (error) {
    const stderr =
      error !== null && typeof error === 'object' && 'stderr' in error
        ? String((error as { stderr?: unknown }).stderr ?? '').trim()
        : '';
    const reason = stderr === '' ? 'git rev-parse could not resolve the commit' : stderr.split('\n')[0];
    return { ok: false, reason: reason ?? 'git rev-parse could not resolve the commit' };
  }
}

export interface NewTaskOptions {
  /** Normalized task id (letters, digits, `_`, `-`). */
  id: string;
  /** Role name; normalized to lowercase and checked against the four task roles. */
  role: string;
  /** Existing git commit/ref; resolved to a canonical OID. */
  commit: string;
  /** Optional title/objective/reviewer overrides. */
  title?: string;
  objective?: string;
  reviewer?: string;
  /** Task-specific allowed paths explicitly requested by the caller. */
  allowedPaths: readonly string[];
  /** Project directory (defaults to cwd); used for git resolution and default output path. */
  dir?: string;
  /** Output file; relative paths resolve against cwd. Omit for docs/engineering/tasks/<id>.task.json under --dir. */
  outPath?: string;
  /** Print the package JSON to stdout instead of writing a file (`--out=-`). */
  stdoutOnly?: boolean;
  /** Root for relative paths; the CLI passes the current directory. */
  cwd: string;
}

export interface NewTaskResult {
  path?: string;
  id: string;
  role: TaskRole;
  commit: string;
  task: Record<string, unknown>;
}

export interface ValidateTaskOptions {
  taskPath: string;
  /** Optional repo root for commit resolution; defaults to repo.path when it exists, else cwd. */
  dir?: string;
  /** Optional expected role; a mismatch is reported at field `role`. */
  expectedRole?: string;
  cwd: string;
}

export interface ValidateTaskResult {
  ok: boolean;
  taskPath: string;
  id?: string;
  role?: string;
  head?: string;
  base?: string;
  errors: TaskContractIssue[];
  warnings: string[];
}

function dedupePaths(paths: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of paths) {
    const normalized = normalizePath(raw);
    if (normalized === '' || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

/** Build the minimal role-bound package object (pure; commit OID is already resolved). */
export function buildRoleTaskPackage(args: {
  id: string;
  role: TaskRole;
  commit: string;
  repoPath: string;
  title?: string;
  objective?: string;
  reviewer?: string;
  allowedPaths: readonly string[];
}): Record<string, unknown> {
  const { id, role, commit, repoPath } = args;
  const readOnly = isReadOnlyTaskRole(role);
  const receipt = taskReceiptPath(id);
  const evidenceGlob = taskEvidenceGlob(id);
  const explicitPaths = dedupePaths(args.allowedPaths).filter((path) => path !== receipt && path !== evidenceGlob);
  const allowedPaths = [...explicitPaths, receipt, evidenceGlob];
  const title = args.title !== undefined && args.title.trim() !== '' ? args.title.trim() : `任务 ${id}`;
  const objective =
    args.objective !== undefined && args.objective.trim() !== ''
      ? args.objective.trim()
      : `完成 ${id} 的冻结判据并提交可复核证据（由 flow task new 生成的最小角色包）。`;
  const reviewer = args.reviewer !== undefined && args.reviewer.trim() !== '' ? args.reviewer.trim() : 'Dot';
  return {
    id,
    plan_version: 1,
    title,
    role,
    objective,
    read_only: readOnly,
    allowed_paths: allowedPaths,
    forbidden_paths: defaultForbiddenPathsForRole(id, role),
    reviewer,
    risk: 'L2',
    review_level: 'L2',
    repo: { path: repoPath, head: commit },
    criteria: [
      {
        id: 'C1',
        statement: `完成 ${id} 的冻结判据并提交可复核证据`,
        evidence: `docs/engineering/evidence/${id}/`,
      },
    ],
    doc_impact: {
      note: '由 flow task new 生成的最小角色包；如涉及文档更新，请显式声明 doc_impact.update。',
    },
    delivery: {
      requireCommit: !readOnly,
      checkReturn: !readOnly,
      base: commit,
    },
    experience: {
      note: 'flow task new 生成时尚未执行经验检索；领单前请完成三源检索并更新 candidates/rejected/added。',
    },
  };
}

function writeNewFile(
  absolutePath: string,
  text: string,
  displayPath: string,
): void {
  if (existsSync(absolutePath)) {
    let stats: Stats | undefined;
    try {
      stats = lstatSync(absolutePath);
    } catch {
      stats = undefined;
    }
    const kind = stats?.isDirectory() === true ? 'directory' : 'file';
    throw new TaskInputError(
      `Output path already exists as a ${kind}; the original was preserved and not modified.`,
      'Choose another --out path; flow task new never overwrites an existing file.',
      absolutePath,
    );
  }
  const parent = dirname(absolutePath);
  let parentStats: Stats | undefined;
  try {
    parentStats = statSync(parent);
  } catch {
    parentStats = undefined;
  }
  if (parentStats === undefined) {
    try {
      mkdirSync(parent, { recursive: true });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      throw new TaskInputError(
        `failed to create the output directory${code === undefined ? '' : ` (${code})`}.`,
        'Check the output path and permissions, then retry; nothing was overwritten.',
        parent,
      );
    }
  } else if (!parentStats.isDirectory()) {
    throw new TaskInputError(
      'Output parent path is not a directory.',
      'Choose another --out path.',
      parent,
    );
  }
  try {
    // 'wx' is an exclusive create: an existing file (or concurrent create) is never overwritten.
    writeFileSync(absolutePath, text, { encoding: 'utf8', flag: 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new TaskInputError(
        'Output path already exists; the original was preserved and not modified.',
        'Choose another --out path; flow task new never overwrites an existing file.',
        absolutePath,
      );
    }
    throw new TaskInputError(
      `failed to write the task package${code === undefined ? '' : ` (${code})`}.`,
      'Check the output path is writable and retry; existing files were not modified.',
      displayPath,
    );
  }
}

/** Generate one minimal role-bound task package with an existing resolved commit. Never overwrites. */
export function createRoleTaskPackage(options: NewTaskOptions): NewTaskResult {
  const id = options.id.trim();
  if (id === '') {
    throw new TaskInputError('Task id must not be empty.', 'Pass --id=<task-id>, e.g. --id=PF-TASK-TOOLS-01.', undefined, 'id');
  }
  if (!TASK_ID_PATTERN.test(id) || PLACEHOLDER_ID.test(id)) {
    throw new TaskInputError(
      `Invalid task id \`${id}\`: use letters, digits, underscores and hyphens, starting with a letter or digit (no placeholder).`,
      'Example: --id=PF-TASK-TOOLS-01.',
      undefined,
      'id',
    );
  }
  const roleText = normalizeRole(options.role);
  if (!isRole(roleText)) {
    throw new TaskInputError(
      `Invalid role \`${options.role}\`; expected one of: ${TASK_ROLE_VALUES.join(', ')}.`,
      'Example: --role=builder or --role=auditor.',
      undefined,
      'role',
    );
  }
  const role = roleText;

  const repoDir = resolveDirectory(options.cwd, options.dir, '--dir');
  const commitResult = resolveCommit(repoDir, options.commit);
  if (!commitResult.ok) {
    throw new TaskInputError(
      `Commit \`${options.commit}\` does not resolve to an existing git commit in ${repoDir}: ${commitResult.reason}`,
      'Specify an existing commit with --commit=<oid or ref>; verify with git rev-parse --verify <ref>^{commit}. No file was written.',
      undefined,
      'commit',
    );
  }

  const task = buildRoleTaskPackage({
    id,
    role,
    commit: commitResult.oid,
    repoPath: repoDir,
    ...(options.title !== undefined ? { title: options.title } : {}),
    ...(options.objective !== undefined ? { objective: options.objective } : {}),
    ...(options.reviewer !== undefined ? { reviewer: options.reviewer } : {}),
    allowedPaths: options.allowedPaths,
  });
  const text = `${JSON.stringify(task, null, 2)}\n`;

  // Self-check the generated package through the same shared parser/brief/role contract before writing.
  let parsed: TaskPackageParseResult;
  let briefTask: BriefTaskPackage;
  try {
    parsed = parseTaskPackageJson(text);
    briefTask = parseBriefTaskPackage(text).task;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new TaskInputError(
      `Generated package failed the shared task-package/brief parser: ${message}`,
      'Check --id/--role/--allowed values; no file was written.',
      undefined,
      'task',
    );
  }
  const issues = validateTaskPackageRoleContract(parsed.raw, parsed.task, role);
  for (const issue of issues) {
    if (issue.severity !== 'error') continue;
    throw new TaskInputError(
      `Generated package violates the role contract at field \`${issue.field}\`: ${issue.message}`,
      `${issue.fix} (no file was written)`,
      undefined,
      issue.field,
    );
  }
  renderBrief(briefTask);

  if (options.stdoutOnly === true || options.outPath === '-') {
    return { id, role, commit: commitResult.oid, task };
  }

  const absoluteOut =
    options.outPath === undefined
      ? resolve(repoDir, 'docs', 'engineering', 'tasks', `${id}.task.json`)
      : resolveFrom(options.cwd, options.outPath);
  writeNewFile(absoluteOut, text, options.outPath ?? absoluteOut);
  return {
    path: absoluteOut,
    id,
    role,
    commit: commitResult.oid,
    task,
  };
}

function readTaskFile(absolutePath: string): string {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new TaskInputError(
        'Task package not found.',
        'Point --task at an existing task package JSON file; check the path spelling.',
        absolutePath,
      );
    }
    throw new TaskInputError(
      'Cannot read the task package.',
      'Check file permissions and retry.',
      absolutePath,
    );
  }
  if (!stats.isFile()) {
    throw new TaskInputError(
      'Task package path is not a regular file.',
      'Point --task at a JSON file, not a directory.',
      absolutePath,
    );
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new TaskInputError(
      `failed to read the task package${code === undefined ? '' : ` (${code})`}.`,
      'Check the file is readable and retry.',
      absolutePath,
    );
  }
}

function pickCommitRepoDir(cwd: string, optionsDir: string | undefined, raw: Record<string, unknown>): string {
  if (optionsDir !== undefined) {
    return resolveDirectory(cwd, optionsDir, '--dir');
  }
  const repo = raw.repo;
  if (repo !== null && typeof repo === 'object' && !Array.isArray(repo)) {
    const repoPath = (repo as Record<string, unknown>).path;
    if (typeof repoPath === 'string' && repoPath.trim() !== '') {
      const candidate = resolveFrom(cwd, repoPath.trim());
      try {
        if (statSync(candidate).isDirectory()) return candidate;
      } catch {
        // Fall back to cwd when the recorded repo path is not available in this environment.
      }
    }
  }
  return cwd;
}

function appendCommitIssues(
  issues: TaskContractIssue[],
  field: string,
  ref: unknown,
  repoDir: string,
): string | undefined {
  if (typeof ref !== 'string' || ref.trim() === '') return undefined;
  if (/(?:^|[^A-Za-z0-9_])(?:TBD|TODO)(?:$|[^A-Za-z0-9_])/i.test(ref)) {
    // Placeholder scan already produced a field-level finding; do not duplicate with git.
    return undefined;
  }
  const resolved = resolveCommit(repoDir, ref);
  if (!resolved.ok) {
    issues.push({
      severity: 'error',
      code: 'INVALID_COMMIT',
      field,
      message: `\`${ref}\` does not resolve to an existing git commit in ${repoDir}: ${resolved.reason}`,
      fix: `Run \`git rev-parse --verify <ref>^{commit}\` in the repository and put the resulting full OID in \`${field}\`, or point --dir at the repository that contains the commit.`,
    });
    return undefined;
  }
  return resolved.oid;
}

/**
 * Validate one task package file: shared parser shape + brief shape + role-bound contract +
 * real commit resolution. Read-only: never writes, normalizes or expands any declaration.
 */
export function validateTaskFile(options: ValidateTaskOptions): ValidateTaskResult {
  const cwd = options.cwd;
  const absolutePath = resolveFrom(cwd, options.taskPath);
  const text = readTaskFile(absolutePath);
  const result: ValidateTaskResult = {
    ok: false,
    taskPath: options.taskPath,
    errors: [],
    warnings: [],
  };

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    result.errors.push({
      severity: 'error',
      code: 'INVALID_JSON',
      field: '(root)',
      message: `Task package is not valid JSON: ${reason}`,
      fix: 'Fix the JSON syntax so the file parses as one object; check quotes, commas and the top-level braces.',
    });
    return result;
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    result.errors.push({
      severity: 'error',
      code: 'INVALID_ROOT',
      field: '(root)',
      message: 'Task package JSON root must be an object.',
      fix: fixForTaskField('(root)'),
    });
    return result;
  }
  const rawObject = raw as Record<string, unknown>;

  // Always surface a legacy acceptance field even when the parser also rejects the missing criteria.
  if (Object.hasOwn(rawObject, 'acceptance') || Object.hasOwn(rawObject, 'acceptance_criteria')) {
    for (const legacy of ['acceptance', 'acceptance_criteria']) {
      if (!Object.hasOwn(rawObject, legacy)) continue;
      result.errors.push({
        severity: 'error',
        code: 'FIELD_UNSUPPORTED',
        field: legacy,
        message: `field \`${legacy}\` is not a supported task-package field; acceptance criteria belong in \`criteria\``,
        fix: fixForTaskField('criteria'),
      });
    }
  }

  let parsed: TaskPackageParseResult;
  try {
    parsed = parseTaskPackageJson(text);
    result.warnings.push(...parsed.warnings);
  } catch (error) {
    if (error instanceof TaskPackageError) {
      const diagnosis = diagnoseTaskPackageParseError(error.message);
      result.errors.push({
        severity: 'error',
        code: 'PARSE_ERROR',
        field: diagnosis.field,
        message: error.message,
        fix: diagnosis.fix,
      });
      return result;
    }
    throw error;
  }

  let briefTask: BriefTaskPackage;
  try {
    briefTask = parseBriefTaskPackage(text).task;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const match = /Task package field ([^\s]+)/.exec(message);
    const field = match?.[1] ?? '(root)';
    result.errors.push({
      severity: 'error',
      code: 'BRIEF_PARSE_ERROR',
      field,
      message,
      fix: fixForTaskField(field, message),
    });
    return result;
  }
  result.id = briefTask.id;
  result.role = briefTask.role;

  if (options.expectedRole !== undefined) {
    const expected = normalizeRole(options.expectedRole);
    if (!isRole(expected)) {
      throw new TaskInputError(
        `Invalid --role \`${options.expectedRole}\`; expected one of: ${TASK_ROLE_VALUES.join(', ')}.`,
        'Example: --role=builder.',
        undefined,
        'role',
      );
    }
    if (expected !== briefTask.role) {
      result.errors.push({
        severity: 'error',
        code: 'ROLE_MISMATCH',
        field: 'role',
        message: `task package role is \`${briefTask.role}\`, but --role expected \`${expected}\``,
        fix: `Use the matching role in the package or drop --role; example: "role": "${expected}".`,
      });
    }
  }

  result.errors.push(...validateTaskPackageRoleContract(rawObject, parsed.task, briefTask.role));

  // Reuse the brief renderer so a validate-passing package is also renderable by brief.
  try {
    renderBrief(briefTask);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    result.errors.push({
      severity: 'error',
      code: 'BRIEF_RENDER_ERROR',
      field: '(render)',
      message: `brief could not render the package: ${message}`,
      fix: 'Fix the field named by the renderer; the package must stay compatible with flow brief.',
    });
  }

  // Resolve real commits after static checks; git failures are field-level findings, not crashes.
  const repoDir = pickCommitRepoDir(cwd, options.dir, rawObject);
  const repo = rawObject.repo;
  const headValue =
    repo !== null && typeof repo === 'object' && !Array.isArray(repo)
      ? (repo as Record<string, unknown>).head
      : undefined;
  if (headValue === undefined || (typeof headValue === 'string' && headValue.trim() === '')) {
    result.errors.push({
      severity: 'error',
      code: 'COMMIT_MISSING',
      field: 'repo.head',
      message: 'task package must bind an existing commit in `repo.head`',
      fix: `"repo": {"path": "${repoDir}", "head": "<git rev-parse --verify HEAD^{commit}>"}`,
    });
  } else if (typeof headValue !== 'string') {
    result.errors.push({
      severity: 'error',
      code: 'COMMIT_INVALID',
      field: 'repo.head',
      message: 'field `repo.head` must be a string commit reference',
      fix: fixForTaskField('repo.head'),
    });
  } else {
    const resolvedHead = appendCommitIssues(result.errors, 'repo.head', headValue, repoDir);
    if (resolvedHead !== undefined) result.head = resolvedHead;
  }

  const delivery = rawObject.delivery;
  if (delivery !== null && typeof delivery === 'object' && !Array.isArray(delivery)) {
    const baseValue = (delivery as Record<string, unknown>).base;
    if (baseValue !== undefined) {
      if (typeof baseValue !== 'string') {
        result.errors.push({
          severity: 'error',
          code: 'COMMIT_INVALID',
          field: 'delivery.base',
          message: 'field `delivery.base` must be a string commit reference',
          fix: fixForTaskField('delivery.base'),
        });
      } else {
        const resolvedBase = appendCommitIssues(result.errors, 'delivery.base', baseValue, repoDir);
        if (resolvedBase !== undefined) result.base = resolvedBase;
      }
    }
  }

  result.ok = result.errors.length === 0;
  return result;
}

/** Human-readable validation output lines (the CLI writes warnings separately to stderr). */
export function renderTaskValidation(result: ValidateTaskResult): string[] {
  const lines: string[] = [];
  if (result.ok) {
    const parts = [`task validate: ok (${result.taskPath})`];
    if (result.id !== undefined) parts.push(`id=${result.id}`);
    if (result.role !== undefined) parts.push(`role=${result.role}`);
    if (result.head !== undefined) parts.push(`head=${result.head}`);
    if (result.base !== undefined) parts.push(`base=${result.base}`);
    lines.push(parts.join(' '));
    return lines;
  }
  for (const error of result.errors) {
    lines.push(`[error] ${error.code} field=${error.field}: ${error.message}`);
    lines.push(`  fix: ${error.fix}`);
  }
  lines.push(`task validate: failed (${result.errors.length} error(s), ${result.warnings.length} warning(s)).`);
  return lines;
}

/** Human-readable summary for `task new`. */
export function renderTaskNew(result: NewTaskResult): string {
  if (result.path === undefined) return '';
  return `Wrote ${result.path} (task ${result.id}, role ${result.role}, commit ${result.commit}).`;
}
