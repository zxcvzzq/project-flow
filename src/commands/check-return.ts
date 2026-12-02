/**
 * `check-return` command layer: IO and orchestration only; the checks live in `src/core/rules.ts`.
 * Input problems throw CheckReturnInputError, which the CLI maps to exit code 2 (no stack traces).
 */

import { readFileSync, realpathSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { NOT_IMPLEMENTED_NOTE, formatFindingLine, formatSummaryLine, summarize } from '../core/findings.ts';
import type { Finding, FindingsSummary } from '../core/findings.ts';
import {
  hasExperienceRecord,
  isNoDiscoveryContent,
  missingDiscoveryFields,
} from '../core/experience.ts';
import { FrontMatterError } from '../core/frontmatter.ts';
import { normalizePath } from '../core/glob.ts';
import {
  REVIEW_ITEM_KEYWORD,
  SELF_DECISION_KEYWORD,
  extractReviewSections,
  findReceiptSection,
  parseReceipt,
} from '../core/receipt.ts';
import type { Receipt, ReviewSectionFact } from '../core/receipt.ts';
import { checkAll } from '../core/rules.ts';
import type { FileFact } from '../core/rules.ts';
import {
  TaskPackageError,
  hasDocImpactDeclaration,
  parseTaskPackageJson,
} from '../core/task-package.ts';
import type { TaskPackageCommon } from '../core/task-package.ts';

export interface CheckReturnOptions {
  taskPath: string;
  receiptPath: string;
  /** `--repo`; the CLI passes the current directory by default. */
  repo: string;
  /** `--base=<ref>`; when set, CR-12 runs against the real git changes. */
  base?: string;
}

export interface CheckReturnData {
  ok: boolean;
  summary: FindingsSummary;
  findings: Finding[];
}

export interface CheckReturnResult {
  /** `--json` prints only this object; warnings never mix into stdout. */
  data: CheckReturnData;
  warnings: string[];
}

export class CheckReturnInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'CheckReturnInputError';
    this.hint = hint;
    this.path = path;
  }
}

function readTextFile(filePath: string, label: string): string {
  const absolute = resolve(filePath);
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new CheckReturnInputError(`${label} not found.`, `Point the matching argument at an existing file; check the path spelling.`, filePath);
    }
    throw new CheckReturnInputError(
      `cannot read ${label}.`,
      'Check file permissions and retry; do not point at an unreadable path.',
      filePath,
    );
  }
  if (!stats.isFile()) {
    throw new CheckReturnInputError(`${label} is not a regular file.`, `Point the argument at a file, not a directory.`, filePath);
  }
  try {
    return readFileSync(absolute, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new CheckReturnInputError(
      `failed to read ${label}${code === undefined ? '' : ` (${code})`}.`,
      'Check the file is readable and retry.',
      filePath,
    );
  }
}

function countLines(text: string): number {
  if (text === '') return 0;
  const newlines = text.split('\n').length - 1;
  return text.endsWith('\n') ? newlines : newlines + 1;
}

/**
 * Resolve a reference relative to --repo into file facts.
 * The --repo realpath is the boundary: realpathSync first, then check the target is still inside the repo;
 * outside returns immediately without stat or read (symlinks must not become an escape route).
 */
function createFileFact(repoRealPath: string): (declaredPath: string) => FileFact {
  return (declaredPath: string): FileFact => {
    const normalized = normalizePath(declaredPath);
    if (
      normalized === '' ||
      normalized.startsWith('/') ||
      normalized === '..' ||
      normalized.startsWith('../')
    ) {
      return { state: 'outside' };
    }

    const absolute = resolve(repoRealPath, normalized);
    let actual: string;
    try {
      actual = realpathSync(absolute);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return { state: 'missing' };
      return {
        state: 'unreadable',
        reason: code ?? (error instanceof Error ? error.message : String(error)),
      };
    }

    const fromRepo = relative(repoRealPath, actual);
    if (fromRepo === '' || fromRepo === '..' || fromRepo.startsWith('../') || isAbsolute(fromRepo)) {
      return { state: 'outside' };
    }

    try {
      const stats = statSync(actual);
      if (!stats.isFile()) return { state: 'missing' };
      return { state: 'ok', lineCount: countLines(readFileSync(actual, 'utf8')) };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') return { state: 'missing' };
      return {
        state: 'unreadable',
        reason: code ?? (error instanceof Error ? error.message : String(error)),
      };
    }
  };
}

function assertRepo(repoInput: string): string {
  const repo = resolve(repoInput);
  let stats: Stats;
  try {
    stats = statSync(repo);
  } catch {
    throw new CheckReturnInputError(
      'Repository directory does not exist.',
      'Point --repo at an existing readable directory (the current directory by default).',
      repoInput,
    );
  }
  if (!stats.isDirectory()) {
    throw new CheckReturnInputError(
      'Repository path is not a directory.',
      'Point --repo at a directory (the current directory by default).',
      repoInput,
    );
  }
  try {
    return realpathSync(repo);
  } catch {
    throw new CheckReturnInputError(
      'Cannot resolve the repository real path.',
      'Check that --repo and its parent directories are readable and executable, then retry.',
      repoInput,
    );
  }
}

const GIT_MAX_BUFFER = 10 * 1024 * 1024;

type GitTextResult = { ok: true; stdout: string } | { ok: false; reason: string };

/** Run git in the given directory; failures return a reason instead of printing/throwing (the caller owns the exit 2 message). */
function gitText(cwd: string, args: readonly string[]): GitTextResult {
  try {
    const stdout = execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      maxBuffer: GIT_MAX_BUFFER,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return { ok: true, stdout };
  } catch (error) {
    const stderr = (error as { stderr?: unknown }).stderr;
    const reason =
      typeof stderr === 'string' && stderr.trim() !== ''
        ? stderr.trim()
        : ((error as NodeJS.ErrnoException).code ??
          (error instanceof Error ? error.message : String(error)));
    return { ok: false, reason };
  }
}

/** Keep only the first error line: git usage messages can span lines and the user should not get all of them. */
function firstLine(text: string): string {
  return text.split(/\r?\n/)[0]?.trim() ?? '';
}

/** Git repository root: git often returns canonical /private/var paths on macOS, so realpath before comparing. */
function gitRootOf(repo: string): string | undefined {
  const result = gitText(repo, ['rev-parse', '--show-toplevel']);
  if (!result.ok) return undefined;
  const raw = result.stdout.trim();
  if (raw === '') return undefined;
  try {
    return realpathSync(raw);
  } catch {
    return resolve(raw);
  }
}

/** Git path (relative to the repo root) -> posix path relative to `--repo`; undefined outside --repo or for invalid paths. */
function toRepoRelativePath(repo: string, gitRoot: string, gitPath: string): string | undefined {
  const normalized = normalizePath(gitPath);
  if (
    normalized === '' ||
    normalized.startsWith('/') ||
    normalized === '..' ||
    normalized.startsWith('../')
  ) {
    return undefined;
  }
  const absolute = resolve(gitRoot, normalized);
  const fromRepo = relative(repo, absolute);
  if (
    fromRepo === '' ||
    fromRepo === '..' ||
    fromRepo.startsWith(`..${sep}`) ||
    isAbsolute(fromRepo)
  ) {
    return undefined;
  }
  return normalizePath(fromRepo.split(sep).join('/'));
}

/**
 * Parse `git status --porcelain -z` records: `XY path`; renames/copies carry an extra old path.
 * -z preserves raw unescaped paths (non-ASCII/space) and is still porcelain output.
 */
function parsePorcelainPaths(output: string): string[] {
  const tokens = output.split('\0');
  const paths: string[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const record = tokens[index] ?? '';
    if (record.length < 4) continue;
    const status = record.slice(0, 2);
    paths.push(record.slice(3));
    if (status.includes('R') || status.includes('C')) index += 1;
  }
  return paths;
}

/** Receipt path relative to `--repo`; undefined outside the repo or when it cannot be resolved. */
function receiptRelativePath(repo: string, receiptPath: string): string | undefined {
  let absolute: string;
  try {
    absolute = realpathSync(resolve(receiptPath));
  } catch {
    absolute = resolve(receiptPath);
  }
  const fromRepo = relative(repo, absolute);
  if (
    fromRepo === '' ||
    fromRepo === '..' ||
    fromRepo.startsWith(`..${sep}`) ||
    isAbsolute(fromRepo)
  ) {
    return undefined;
  }
  return normalizePath(fromRepo.split(sep).join('/'));
}

/**
 * Actual changes = `git diff --name-only <base>...HEAD` union `git status --porcelain`
 * (`-uall` expands files in untracked directories, `-z` keeps paths unescaped) - untracked files included.
 * Normalized to posix paths relative to --repo and sorted; the receipt itself and .git are excluded.
 * Any git read failure throws CheckReturnInputError (the CLI maps it to exit 2).
 */
function readActualChangedPaths(repo: string, base: string, receiptPath: string): string[] {
  const gitRoot = gitRootOf(repo);
  if (gitRoot === undefined) {
    throw new CheckReturnInputError(
      'Cannot read a git repository at --repo; --base only works inside a git repository.',
      'Run inside a git repository, or point --repo at one; confirm git is installed and the repository is readable.',
      repo,
    );
  }

  const baseRevision = gitText(repo, ['rev-parse', '--verify', '--quiet', `${base}^{commit}`]);
  if (!baseRevision.ok) {
    throw new CheckReturnInputError(
      `--base is not a valid git reference: ${base}`,
      'Use a commit, branch or tag that exists in the repository, e.g. --base=HEAD~1 or --base=main.',
    );
  }

  const diff = gitText(repo, ['diff', '--name-only', '-z', `${base}...HEAD`]);
  if (!diff.ok) {
    const detail = firstLine(diff.reason);
    throw new CheckReturnInputError(
      `failed to read git diff; cannot compare actual changes${detail === '' ? '' : ` (${detail})`}.`,
      'Check that --base and HEAD share a common ancestor and that git can read the repository, then retry.',
      repo,
    );
  }
  const status = gitText(repo, ['status', '--porcelain', '-uall', '-z']);
  if (!status.ok) {
    const detail = firstLine(status.reason);
    throw new CheckReturnInputError(
      `failed to read git status; cannot compare actual changes${detail === '' ? '' : ` (${detail})`}.`,
      'Check that git can read the index and worktree, then retry.',
      repo,
    );
  }

  const paths = new Set<string>();
  const collect = (gitPath: string): void => {
    const relativePath = toRepoRelativePath(repo, gitRoot, gitPath);
    if (relativePath !== undefined) paths.add(relativePath);
  };
  for (const gitPath of diff.stdout.split('\0')) collect(gitPath);
  for (const gitPath of parsePorcelainPaths(status.stdout)) collect(gitPath);

  const receipt = receiptRelativePath(repo, receiptPath);
  return [...paths]
    .filter((path) => path !== receipt && path !== '.git' && !path.startsWith('.git/'))
    .sort();
}

/**
 * Whether the task package records an experience search: the criterion lives in `src/core/experience.ts`.
 * This layer only passes the raw `experience` value to the shared pure function and warns; findings are untouched.
 */
const EXPERIENCE_RECORD_WARNING =
  'Warning: task package has no experience record (candidates/rejected/added/note are all empty or missing) (no project-library or kit experience search); before assigning, search with lesson suggest and the kit 06-通用经验, then record the conclusion in the task package.';

/**
 * Task package has no `doc_impact`: DOC-01 has no list to check, so stderr carries a warning.
 * Warning only: findings/summary and the exit code stay unchanged; the criterion is the same pure function as `brief`.
 */
const MISSING_DOC_IMPACT_WARNING =
  'Warning: task package has no doc_impact (update/note both missing); cannot verify that documents declared for update appear in the receipt ## 变更文件 (DOC-01 skipped). Not blocking: findings/summary and the exit code are unchanged.';

/**
 * Warn when `## 本次发现` is not in the six-field format `lesson add` can ingest.
 * Unlike a rule this is stderr-only: no finding, no summary/exit-code change.
 */
const DISCOVERY_FORMAT_WARNING =
  'Warning: ## 本次发现 is not the six-field experience format (trigger signal/one-line conclusion/evidence/scope/expiry condition/review date); lesson add will fail. Rewrite it as one "- field: value" line per field; write "无新增" when there is nothing new.';

/**
 * Warn when the receipt lacks `## 自决记录` or `## 需要人工复核`, or that section is empty.
 *
 * The criterion lives in `extractReviewSections` in `src/core/receipt.ts`, shared by `review` / `handoff`
 * (one implementation); "无"/"无新增" counts as answered (present) and is not warned about. Legacy receipts still work:
 * this only appends a stderr warning; findings/summary, the exit code and the CR rule set are unchanged.
 */
function reviewSectionWarning(fact: ReviewSectionFact, keyword: string): string | undefined {
  if (fact.state === 'present') return undefined;
  const detail =
    fact.state === 'missing'
      ? `missing the "## ${keyword}" section`
      : `the "## ${keyword}" section is empty`;
  const hint =
    keyword === SELF_DECISION_KEYWORD
      ? 'have the subagent record its mid-task judgement calls in that section'
      : 'record the points that need a human decision in that section';
  return `Warning: receipt ${detail}; ${hint}, and write "无" (or "无新增") when there is no content. Hint only: not a finding, findings/summary and exit code unchanged.`;
}

/**
 * Read the task package and receipt and run the 11 checks (10 CRs plus DOC-01).
 * The CLI owns exit code mapping: 0 no error / 1 error findings / 2 input problem (this function throws).
 */
export function checkReturn(options: CheckReturnOptions): CheckReturnResult {
  const repo = assertRepo(options.repo);

  if (!/\.(md|markdown)$/i.test(options.receiptPath)) {
    throw new CheckReturnInputError(
      'Receipt is not a Markdown file.',
      '--receipt must point at a .md or .markdown file.',
      options.receiptPath,
    );
  }

  const taskText = readTextFile(options.taskPath, 'task package');
  let task: TaskPackageCommon;
  let warnings: string[];
  let raw: Record<string, unknown>;
  try {
    const parsed = parseTaskPackageJson(taskText);
    task = parsed.task;
    warnings = parsed.warnings;
    raw = parsed.raw;
  } catch (error) {
    if (error instanceof TaskPackageError) {
      throw new CheckReturnInputError(
        `Invalid task package: ${error.message}`,
        'Fix the --task file to follow the flat top-level task package model: id and criteria[].id are required and criteria must not be empty; legacy access.*/review.* still parses with a migration warning.',
        options.taskPath,
      );
    }
    throw error;
  }

  const receiptText = readTextFile(options.receiptPath, 'receipt');
  let receipt: Receipt;
  try {
    receipt = parseReceipt(receiptText);
  } catch (error) {
    if (error instanceof FrontMatterError) {
      throw new CheckReturnInputError(
        `cannot parse receipt front matter: ${error.message}`,
        error.hint,
        options.receiptPath,
      );
    }
    throw error;
  }

  let actualChangedPaths: string[] | undefined;
  if (options.base === undefined) {
    warnings.push('Warning: --base was not provided; scope checks rely on receipt declarations only and real changes may be missed (limited scope).');
  } else {
    actualChangedPaths = readActualChangedPaths(repo, options.base, options.receiptPath);
  }

  // Both experience warnings are stderr-only and never change findings/summary or the exit code;
  // they come after the migration/limited-scope warnings to keep the order input/scope first, experience format second.
  if (!hasExperienceRecord(raw.experience)) warnings.push(EXPERIENCE_RECORD_WARNING);

  // Without doc_impact, DOC-01 has no list to check; like the experience warning this stays a warning.
  if (!hasDocImpactDeclaration(task.docImpact)) warnings.push(MISSING_DOC_IMPACT_WARNING);

  // The six-field warning matches the format `lesson add` ingests: not a finding and never changes the exit code.
  const discovery = findReceiptSection(receipt, '本次发现');
  if (
    discovery !== undefined &&
    !isNoDiscoveryContent(discovery.content) &&
    missingDiscoveryFields(discovery.content).length > 0
  ) {
    warnings.push(DISCOVERY_FORMAT_WARNING);
  }

  // Missing or empty receipt sections (自决记录 / 需要人工复核) only warn; legacy receipts keep working.
  const review = extractReviewSections(receipt.sections);
  for (const [fact, keyword] of [
    [review.selfDecisions, SELF_DECISION_KEYWORD],
    [review.reviewItems, REVIEW_ITEM_KEYWORD],
  ] as const) {
    const warning = reviewSectionWarning(fact, keyword);
    if (warning !== undefined) warnings.push(warning);
  }

  const findings = checkAll({
    task,
    receipt,
    receiptPath: options.receiptPath,
    fileFact: createFileFact(repo),
    ...(actualChangedPaths !== undefined ? { actualChangedPaths } : {}),
  });
  const summary = summarize(findings);
  return {
    data: { ok: summary.errors === 0, summary, findings },
    warnings,
  };
}

export interface CheckReturnInputErrorReport {
  message: string;
  path?: string;
  hint: string;
}

/** Flatten an input error into three printable parts (reason / path / fix). */
export function describeInputError(error: CheckReturnInputError): CheckReturnInputErrorReport {
  const report: CheckReturnInputErrorReport = {
    message: error.message,
    hint: error.hint,
  };
  if (error.path !== undefined) report.path = error.path;
  return report;
}

/** Human-readable output lines; unused with `--json`. */
export function renderCheckReturn(data: CheckReturnData): string[] {
  const lines: string[] = [];
  if (data.findings.length === 0) lines.push('check-return: passed (no formal issues).');
  for (const finding of data.findings) lines.push(formatFindingLine(finding));
  lines.push(formatSummaryLine(data.summary));
  lines.push(NOT_IMPLEMENTED_NOTE);
  return lines;
}
