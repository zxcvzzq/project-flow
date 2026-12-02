/**
 * `review` command layer: read task packages and delivery receipts, aggregate gate facts, render the change batch review pack.
 *
 * The CLI maps exit codes: 0 rendered / 2 missing or bad task package or receipt, git read failure, `--out` conflict.
 * Inputs are read-only; only `--out` writes a file (an existing file needs `--force`).
 * No invented judgement and no wall-clock time: `as_of` is the current git HEAD (`unknown` outside a git repository).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { DEFAULT_GATE_REPORT_RELATIVE, toPosixRelative, worktreeSnapshot } from '../core/gate.ts';
import { FrontMatterError } from '../core/frontmatter.ts';
import { parseGateReportFact } from '../core/handoff.ts';
import { parseReceipt } from '../core/receipt.ts';
import type { Receipt } from '../core/receipt.ts';
import { buildReviewTaskFact, renderReviewMarkdown } from '../core/review.ts';
import type { ReviewGateFact, ReviewPack, ReviewTaskFact } from '../core/review.ts';
import { RUN_LOG_RELATIVE } from '../core/run-log.ts';

/** Task ids allow only filename-safe characters, blocking traversal such as `../`. */
const TASK_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

const TASKS_RELATIVE = join('docs', 'engineering', 'tasks');

export class ReviewInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'ReviewInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface ReviewOptions {
  /** `--tasks` split into task ids (deduplicated and validated). */
  taskIds: readonly string[];
  /** `--dir`; defaults to the current directory. */
  dir?: string;
  /** `--out`; write a file when given, otherwise return Markdown only. */
  outPath?: string;
  /** `--force`: allow overwriting an existing `--out`. */
  force: boolean;
  /** Root for relative paths; the CLI passes the current directory. */
  cwd: string;
}

export interface ReviewResult {
  pack: ReviewPack;
  markdown: string;
  /** Absolute path, present only after `--out` wrote successfully. */
  outPath?: string;
}

/** Split and validate `--tasks`; an invalid id returns the raw string so the CLI turns it into a usage error. */
export function parseTaskIds(raw: string): { ids: string[]; invalid?: string } {
  const ids: string[] = [];
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (!TASK_ID_PATTERN.test(id)) return { ids, invalid: id };
    if (!ids.includes(id)) ids.push(id);
  }
  return { ids };
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const raw = dir ?? '.';
  const absolute = isAbsolute(raw) ? raw : resolve(cwd, raw);
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new ReviewInputError(
        'Project directory does not exist.',
        'Point --dir at an existing project directory; relative paths resolve from the current directory.',
        absolute,
      );
    }
    throw new ReviewInputError('cannot read the project directory.', 'Check directory permissions and retry.', absolute);
  }
  if (!stats.isDirectory()) {
    throw new ReviewInputError('Project path is not a directory.', 'Point --dir at a project directory, not a file.', absolute);
  }
  return absolute;
}

function readTextFile(absolutePath: string, label: string): string {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new ReviewInputError(
        `${label} not found.`,
        'Check that files under docs/engineering/tasks match their task ids, then retry.',
        absolutePath,
      );
    }
    throw new ReviewInputError(`cannot read ${label}.`, 'Check file permissions and retry.', absolutePath);
  }
  if (!stats.isFile()) {
    throw new ReviewInputError(`${label} is not a regular file.`, 'Point the path at a file, not a directory.', absolutePath);
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new ReviewInputError(
      `failed to read ${label}${code === undefined ? '' : ` (${code})`}.`,
      'Check the file is readable and retry.',
      absolutePath,
    );
  }
}

interface TaskFileFact {
  title: string | null;
}

function readTaskFile(absolutePath: string, id: string): TaskFileFact {
  const text = readTextFile(absolutePath, `task package (${id})`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ReviewInputError(
      `Task package is not valid JSON (${id}).`,
      'Fix the file to follow the flat top-level task package model, then retry.',
      absolutePath,
    );
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new ReviewInputError(
      `Task package is not a JSON object (${id}).`,
      'Fix the file to follow the flat top-level task package model, then retry.',
      absolutePath,
    );
  }
  const title = (parsed as Record<string, unknown>).title;
  return {
    title: typeof title === 'string' && title.trim() !== '' ? title.trim() : null,
  };
}

interface GitState {
  head: string;
  worktreeHash: string;
}

function gitOutput(dir: string, args: readonly string[]): string | undefined {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined || result.status !== 0) return undefined;
  return result.stdout ?? '';
}

/**
 * Current code state: HEAD plus a worktree hash (same basis as gate/handoff: the report itself and the run ledger excluded).
 * Outside a git repository or on read failure returns undefined -> `as_of=unknown`; nothing is guessed.
 */
function readGitState(dir: string, reportPath: string): GitState | undefined {
  const head = gitOutput(dir, ['rev-parse', 'HEAD'])?.trim();
  if (head === undefined || head === '') return undefined;
  const status = gitOutput(dir, ['status', '--porcelain', '-uall']);
  if (status === undefined) return undefined;
  const snapshot = worktreeSnapshot(
    status,
    toPosixRelative(dir, reportPath),
    toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE)),
  );
  return { head, worktreeHash: snapshot.hash };
}

/** Aggregate gate facts; a missing or broken report records unknown and never fails the pack. */
function readGateFact(dir: string, current: GitState | undefined): ReviewGateFact {
  const reportPath = join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  let text: string;
  try {
    text = readFileSync(reportPath, 'utf8');
  } catch {
    return { state: 'unknown', head: null, ranAt: null, ok: null };
  }
  const fact =
    current === undefined
      ? parseGateReportFact(text, reportPath)
      : parseGateReportFact(text, reportPath, current);
  return {
    state: fact.applicability ?? 'unknown',
    head: fact.reportHead ?? null,
    ranAt: fact.ranAt ?? null,
    ok: fact.ok ?? null,
  };
}

function writeReviewFile(cwd: string, outPath: string, markdown: string, force: boolean): string {
  const absolute = isAbsolute(outPath) ? outPath : resolve(cwd, outPath);

  if (existsSync(absolute)) {
    let stats: Stats;
    try {
      stats = statSync(absolute);
    } catch {
      throw new ReviewInputError('cannot inspect the output path.', 'Check that --out and its parent directory are readable, then retry.', absolute);
    }
    if (stats.isDirectory()) {
      throw new ReviewInputError(
        'Output path is a directory, not a file.',
        'Point --out at a file path (including the file name).',
        absolute,
      );
    }
    if (!force) {
      throw new ReviewInputError(
        'Output file already exists.',
        'Add --force to overwrite, or choose another --out path.',
        absolute,
      );
    }
  }

  const parent = dirname(absolute);
  let parentStats: Stats;
  try {
    parentStats = statSync(parent);
  } catch {
    throw new ReviewInputError('Output directory does not exist.', 'Create the output directory first, or choose another --out path.', absolute);
  }
  if (!parentStats.isDirectory()) {
    throw new ReviewInputError('Output parent path is not a directory.', 'Choose another --out path.', absolute);
  }

  try {
    // Without --force use 'wx' so a concurrent create after the check cannot be silently overwritten.
    writeFileSync(absolute, markdown, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new ReviewInputError(
        'Output file already exists.',
        'Add --force to overwrite, or choose another --out path.',
        absolute,
      );
    }
    throw new ReviewInputError(
      `failed to write the review pack${code === undefined ? '' : ` (${code})`}.`,
      'Check the output path is writable and retry; existing files were not modified.',
      absolute,
    );
  }
  return absolute;
}

/**
 * Render the review pack: read each task package plus receipt, aggregate current gate facts.
 *
 * Missing task package/receipt or bad JSON/front matter -> ReviewInputError (exit code 2) naming the path.
 */
export function generateReview(options: ReviewOptions): ReviewResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const tasksDir = join(dir, TASKS_RELATIVE);

  const tasks: ReviewTaskFact[] = [];
  for (const id of options.taskIds) {
    const taskAbsolute = join(tasksDir, `${id}.task.json`);
    const receiptAbsolute = join(tasksDir, `交付-${id}.md`);

    const taskFact = readTaskFile(taskAbsolute, id);
    const receiptText = readTextFile(receiptAbsolute, `delivery receipt (${id})`);
    let receipt: Receipt;
    try {
      receipt = parseReceipt(receiptText);
    } catch (error) {
      if (error instanceof FrontMatterError) {
        throw new ReviewInputError(
          `cannot parse delivery receipt front matter (${id}): ${error.message}`,
          error.hint,
          receiptAbsolute,
        );
      }
      throw error;
    }

    tasks.push(
      buildReviewTaskFact({
        id,
        title: taskFact.title,
        taskPath: toPosixRelative(dir, taskAbsolute),
        receiptPath: toPosixRelative(dir, receiptAbsolute),
        receipt,
      }),
    );
  }

  const gateReportPath = join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  const gitState = readGitState(dir, gateReportPath);
  const pack: ReviewPack = {
    asOf: gitState?.head ?? 'unknown',
    tasks,
    gate: readGateFact(dir, gitState),
  };
  const markdown = renderReviewMarkdown(pack);

  if (options.outPath === undefined) return { pack, markdown };

  const outAbsolute = writeReviewFile(options.cwd, options.outPath, markdown, options.force);
  return { pack, markdown, outPath: outAbsolute };
}
