/**
 * `brief` command layer: file IO and orchestration only; parsing/rendering live in `src/core/brief.ts`.
 *
 * The CLI maps exit codes: 0 on success; task package/role card/output problems throw BriefInputError -> 2.
 * Errors never print stack traces; files are written only for `--out`, and an existing file needs `--force`.
 */

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { ConfigError, loadFlowConfig } from '../core/config.ts';
import { hasExperienceRecord } from '../core/experience.ts';
import { BriefPackageError, parseBriefTaskPackage, renderBrief } from '../core/brief.ts';
import { hasDocImpactDeclaration } from '../core/task-package.ts';
import type { BriefRole, BriefRoleCard, BriefTaskPackage } from '../core/brief.ts';
import {
  captureE1Admission,
  e1RefusalHint,
  e1RefusalMessage,
  E1AdmissionError,
} from './e1-admission.ts';
import type { E1AdmissionSnapshot } from './e1-admission.ts';

export class BriefInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'BriefInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface BriefOptions {
  /** `--task` task package JSON. */
  taskPath: string;
  /** `--role-card`; must exist when given, otherwise looked up by role under the kit's `08-角色卡/`. */
  roleCardPath?: string;
  /** `--book=<file>` optional explicit task book; default is beside the task, 任务书-<task.id>.md. */
  bookPath?: string;
  /** `--out`; write a file when given, otherwise return Markdown only. */
  outPath?: string;
  /** `--force`: allow overwriting an existing `--out`. */
  force: boolean;
  /** Root for relative paths and `.flow.json`; the CLI passes the current directory. */
  cwd: string;
  /** Internal reuse: a snapshot already captured by buildDispatchPrompt (same bytes). */
  snapshot?: E1AdmissionSnapshot;
}

export interface BriefResult {
  markdown: string;
  /** Non-fatal warnings (no role card, truncated candidates, no experience record) written to stderr by the CLI. */
  warnings: string[];
  taskId: string;
  /** Absolute path, present only after `--out` wrote successfully. */
  outPath?: string;
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function readTextFile(
  absolutePath: string,
  label: string,
  missingHint: string,
): string {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new BriefInputError(
        `${label} not found.`,
        missingHint,
        absolutePath,
      );
    }
    throw new BriefInputError(`cannot read ${label}.`, 'Check file permissions and retry.', absolutePath);
  }
  if (!stats.isFile()) {
    throw new BriefInputError(`${label} is not a regular file.`, missingHint, absolutePath);
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new BriefInputError(
      `failed to read ${label}${code === undefined ? '' : ` (${code})`}.`,
      'Check the file is readable and retry.',
      absolutePath,
    );
  }
}

function readRoleCard(cwd: string, roleCardPath: string): BriefRoleCard {
  const absolute = resolveFrom(cwd, roleCardPath);
  return {
    path: roleCardPath,
    content: readTextFile(
      absolute,
      'role card',
      'Point --role-card at an existing role card file, or omit --role-card to let brief find one by role.',
    ),
  };
}

function warnNoRoleCard(warnings: string[], detail: string): void {
  warnings.push(`Warning: no role card (${detail}); the task book was generated without one.`);
}

/** Default role card: read kit.path from `.flow.json` in cwd and try `<kit>/08-角色卡/<role>.md`. */
function findDefaultRoleCard(
  cwd: string,
  role: BriefRole,
  warnings: string[],
): BriefRoleCard | undefined {
  let kitPath: string;
  try {
    kitPath = loadFlowConfig(cwd).kit.path;
  } catch (error) {
    const reason =
      error instanceof ConfigError
        ? `${join(resolve(cwd), '.flow.json')}: ${error.message}`
        : String(error);
    warnNoRoleCard(warnings, `failed to read .flow.json (${reason})`);
    return undefined;
  }

  const kitDir = isAbsolute(kitPath) ? kitPath : resolve(cwd, kitPath);
  const cardPath = join(kitDir, '08-角色卡', `${role}.md`);

  let stats: Stats;
  try {
    stats = statSync(cardPath);
  } catch {
    warnNoRoleCard(warnings, `${cardPath} not found`);
    return undefined;
  }
  if (!stats.isFile()) {
    warnNoRoleCard(warnings, `${cardPath} is not a regular file`);
    return undefined;
  }
  try {
    return { path: cardPath, content: readFileSync(cardPath, 'utf8') };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    warnNoRoleCard(
      warnings,
      `failed to read ${cardPath}${code === undefined ? '' : ` (${code})`}`,
    );
    return undefined;
  }
}

function writeOutput(
  cwd: string,
  outPath: string,
  markdown: string,
  force: boolean,
): string {
  const absolute = resolveFrom(cwd, outPath);

  if (existsSync(absolute)) {
    let stats: Stats;
    try {
      stats = statSync(absolute);
    } catch {
      throw new BriefInputError('cannot inspect the output path.', 'Check that --out and its parent directory are readable, then retry.', outPath);
    }
    if (stats.isDirectory()) {
      throw new BriefInputError(
        'Output path is a directory, not a file.',
        'Point --out at a file path (including the file name).',
        outPath,
      );
    }
    if (!force) {
      throw new BriefInputError(
        'Output file already exists.',
        'Add --force to overwrite, or choose another --out path.',
        outPath,
      );
    }
  }

  const parent = dirname(absolute);
  let parentStats: Stats;
  try {
    parentStats = statSync(parent);
  } catch {
    throw new BriefInputError(
      'Output directory does not exist.',
      'Create the output directory first, or choose another --out path.',
      parent,
    );
  }
  if (!parentStats.isDirectory()) {
    throw new BriefInputError('Output parent path is not a directory.', 'Choose another --out path.', parent);
  }

  try {
    // Without --force use 'wx' so a concurrent create after the check cannot be silently overwritten (E8).
    writeFileSync(absolute, markdown, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new BriefInputError(
        'Output file already exists.',
        'Add --force to overwrite, or choose another --out path.',
        outPath,
      );
    }
    throw new BriefInputError(
      `failed to write the output file${code === undefined ? '' : ` (${code})`}.`,
      'Check the output path is writable and retry; existing files were not modified.',
      outPath,
    );
  }
  return absolute;
}

/**
 * Whether the task package records an experience search.
 *
 * The criterion lives in `src/core/experience.ts`: any non-empty array among `candidates` / `rejected` / `added`,
 * or a non-blank `note`, counts as searched (even when every candidate was rejected).
 */
const MISSING_EXPERIENCE_WARNING =
  'Warning: task package has no experience record (candidates/rejected/added/note are all empty or missing); before assigning, search the project library (lesson suggest) and the kit 06-通用经验, then record the conclusion in the task package. The task book was generated; this is not blocking.';

/**
 * Task package has no `doc_impact`: the task book still renders ("not declared") and stderr carries a warning.
 * The criterion is `hasDocImpactDeclaration` in `src/core/task-package.ts`, shared with `check-return`.
 */
const MISSING_DOC_IMPACT_WARNING =
  'Warning: task package has no doc_impact (update/note both missing); the task book writes "not declared" under "## Document impact". Confirm whether this change needs documentation updates before assigning; not blocking, exit code unchanged.';

/**
 * Read the task package, parse it, pick the role card, render, and write `--out` when asked.
 *
 * Pure input problems (bad JSON, missing required fields, absent role card, existing `--out`) throw BriefInputError;
 * anything else is left to the CLI; no stack traces either way.
 */
export function generateBrief(options: BriefOptions): BriefResult {
  let captured: E1AdmissionSnapshot;
  if (options.snapshot !== undefined) {
    captured = options.snapshot;
  } else {
    try {
      captured = captureE1Admission({
        cwd: options.cwd,
        taskPath: options.taskPath,
        ...(options.bookPath !== undefined ? { bookPath: options.bookPath } : {}),
      });
    } catch (error) {
      if (error instanceof E1AdmissionError) {
        throw new BriefInputError(error.message, error.hint, error.path);
      }
      throw error;
    }
  }
  if (!captured.decision.allowed) {
    throw new BriefInputError(
      e1RefusalMessage(captured.decision),
      e1RefusalHint(captured.decision),
      options.taskPath,
    );
  }
  const taskText = captured.taskRaw;

  let task: BriefTaskPackage;
  let warnings: string[];
  try {
    const parsed = parseBriefTaskPackage(taskText);
    task = parsed.task;
    warnings = parsed.warnings;
  } catch (error) {
    if (error instanceof BriefPackageError) {
      throw new BriefInputError(
        `Invalid task package: ${error.message}`,
        'Fix the --task file to follow the flat top-level task package model: id, role, objective and criteria are required; criteria must be non-empty and each entry needs an id; legacy access.*/review.* still parses with a migration warning.',
        options.taskPath,
      );
    }
    throw error;
  }

  let roleCard: BriefRoleCard | undefined;
  if (options.roleCardPath !== undefined) {
    roleCard = readRoleCard(options.cwd, options.roleCardPath);
  } else {
    roleCard = findDefaultRoleCard(options.cwd, task.role, warnings);
  }

  if (!hasExperienceRecord(task.experience)) {
    warnings.push(MISSING_EXPERIENCE_WARNING);
  }

  if (!hasDocImpactDeclaration(task.docImpact)) {
    warnings.push(MISSING_DOC_IMPACT_WARNING);
  }

  const markdown = renderBrief(task, roleCard);

  const result: BriefResult = {
    markdown,
    warnings,
    taskId: task.id,
  };
  if (options.outPath !== undefined) {
    result.outPath = writeOutput(options.cwd, options.outPath, markdown, options.force);
  }
  return result;
}
