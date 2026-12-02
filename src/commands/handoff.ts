/**
 * `handoff` command layer: git reads, project file reads and `--out` writes;
 * fact rendering lives in core.
 *
 * Exit codes are mapped by the CLI:
 * - 0: handoff facts generated (stdout / file);
 * - 2: non-git directory, git command failure, read failure for the directory /
 *   delivery records / report, `--out` conflict or write failure.
 *
 * An unreadable `.flow.json` records "not configured" without failing the
 * command; a malformed gate report only records "cannot parse". No stack traces,
 * no judgements and no next steps.
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { loadFlowConfig } from '../core/config.ts';
import {
  DEFAULT_GATE_REPORT_RELATIVE,
  toPosixRelative,
  worktreeSnapshot,
} from '../core/gate.ts';
import { RUN_LOG_RELATIVE } from '../core/run-log.ts';
import {
  CONFIG_UNKNOWN,
  hasReviewSectionContent,
  parseGateReportFact,
  renderHandoffMarkdown,
  scanUnverifiedText,
} from '../core/handoff.ts';
import type {
  HandoffFacts,
  HandoffGateComparison,
  HandoffGateFact,
  HandoffReviewFileFact,
  HandoffUnverifiedItem,
} from '../core/handoff.ts';
import { parseReviewSections } from '../core/receipt.ts';

export class HandoffInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'HandoffInputError';
    this.hint = hint;
    this.path = path;
  }
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

type GitResult =
  | { ok: true; stdout: string }
  | { ok: false; stderr: string };

function gitOutput(dir: string, args: readonly string[]): GitResult {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined) return { ok: false, stderr: result.error.message };
  if (result.status !== 0) {
    return { ok: false, stderr: (result.stderr ?? '').trim() };
  }
  return { ok: true, stdout: result.stdout ?? '' };
}

function git(dir: string, args: readonly string[]): GitResult {
  const result = gitOutput(dir, args);
  if (!result.ok) return result;
  return { ok: true, stdout: result.stdout.trim() };
}

function requireGit(dir: string, args: readonly string[], message: string, hint: string): string {
  const result = git(dir, args);
  if (!result.ok) throw new HandoffInputError(message, hint, dir);
  return result.stdout;
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const absolute = resolveFrom(cwd, dir ?? '.');
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new HandoffInputError(
        'Project directory does not exist.',
        'Point --dir at an existing project directory; relative paths resolve from the current directory.',
        absolute,
      );
    }
    throw new HandoffInputError('Cannot read the project directory.', 'Check directory permissions and retry.', absolute);
  }
  if (!stats.isDirectory()) {
    throw new HandoffInputError('Project path is not a directory.', '--dir points at a project directory, not a file.', absolute);
  }
  return absolute;
}

function readGateFact(path: string, current: HandoffGateComparison): HandoffGateFact {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { path, status: 'missing' };
    return { path, status: 'unreadable' };
  }
  return parseGateReportFact(text, path, current);
}

interface DeliveryRecordScan {
  unverified: HandoffUnverifiedItem[];
  /** Two-section facts feed Markdown only (`## Delivery self-decisions and review items`), never JSON. */
  reviews: HandoffReviewFileFact[];
}

/** Scan `交付-*.md` once and collect both unverified items and the two receipt sections. */
function scanDeliveryRecords(dir: string): DeliveryRecordScan {
  const tasksDir = join(dir, 'docs', 'engineering', 'tasks');
  let names: string[];
  try {
    names = readdirSync(tasksDir);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { unverified: [], reviews: [] };
    throw new HandoffInputError(
      'Cannot read the tasks directory.',
      'Confirm <project>/docs/engineering/tasks is readable and retry.',
      tasksDir,
    );
  }

  const unverified: HandoffUnverifiedItem[] = [];
  const reviews: HandoffReviewFileFact[] = [];
  for (const file of names.filter((name) => /^交付-.*\.md$/.test(name)).sort()) {
    const fullPath = join(tasksDir, file);
    let stats: Stats;
    try {
      stats = statSync(fullPath);
    } catch {
      throw new HandoffInputError(
        'Cannot read the delivery record.',
        'Confirm the delivery record exists and is readable, then retry.',
        fullPath,
      );
    }
    if (!stats.isFile()) continue;

    let text: string;
    try {
      text = readFileSync(fullPath, 'utf8');
    } catch {
      throw new HandoffInputError(
        'Cannot read the delivery record.',
        'Confirm the delivery record is readable and retry.',
        fullPath,
      );
    }
    const scanned = scanUnverifiedText(text);
    if (scanned !== undefined) unverified.push({ file, firstLine: scanned.firstLine });
    const sections = parseReviewSections(text);
    reviews.push({
      file,
      selfDecisions: sections.selfDecisions,
      reviewItems: sections.reviewItems,
    });
  }
  return { unverified, reviews };
}

function writeHandoffFile(absolutePath: string, markdown: string, force: boolean): void {
  if (existsSync(absolutePath)) {
    let stats: Stats;
    try {
      stats = statSync(absolutePath);
    } catch {
      throw new HandoffInputError(
        'Cannot inspect the output path.',
        'Confirm --out and its parent directory are readable and retry.',
        absolutePath,
      );
    }
    if (stats.isDirectory()) {
      throw new HandoffInputError(
        'Output path is a directory, not a file.',
        '--out must be a file path, including the file name.',
        absolutePath,
      );
    }
    if (!force) {
      throw new HandoffInputError(
        'Output file already exists.',
        'Add --force to overwrite, or choose another --out path.',
        absolutePath,
      );
    }
  }

  const parent = dirname(absolutePath);
  let parentStats: Stats;
  try {
    parentStats = statSync(parent);
  } catch {
    throw new HandoffInputError(
      'Output directory does not exist.',
      'Create the output directory first, or choose another --out path.',
      absolutePath,
    );
  }
  if (!parentStats.isDirectory()) {
    throw new HandoffInputError('Output directory is not a directory.', 'Choose another --out path.', absolutePath);
  }

  try {
    writeFileSync(absolutePath, markdown, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new HandoffInputError(
        'Output file already exists.',
        'Add --force to overwrite, or choose another --out path.',
        absolutePath,
      );
    }
    throw new HandoffInputError(
      `Failed to write the handoff file${code === undefined ? '' : ` (${code})`}.`,
      'Confirm the output path is writable and retry; existing files were not modified.',
      absolutePath,
    );
  }
}

export interface HandoffOptions {
  /** `--dir`; defaults to the current directory. */
  dir?: string;
  /** `--out`; write a file when given, otherwise return Markdown only. */
  outPath?: string;
  /** `--force`: allow overwriting an existing `--out`. */
  force: boolean;
  /** `--gate-report`; defaults to `<dir>/docs/engineering/evidence/gate-latest.json`. */
  gateReportPath?: string;
  /** Root for relative paths, passed by the CLI as the current directory. */
  cwd: string;
}

export interface HandoffResult {
  facts: HandoffFacts;
  markdown: string;
  /** Present only after a successful `--out` write; absolute path. */
  outPath?: string;
}

/**
 * Collect handoff facts and render Markdown. Reads git and project files only;
 * just `--out` writes a file. Non-git / git command failures →
 * HandoffInputError (exit 2).
 */
export function generateHandoff(options: HandoffOptions): HandoffResult {
  const dir = resolveProjectDir(options.cwd, options.dir);

  const probe = git(dir, ['rev-parse', '--git-dir']);
  if (!probe.ok) {
    throw new HandoffInputError(
      'Not a git repository, or git information cannot be read.',
      'Run inside a Git repository, or point --dir at the repository root; confirm git is installed and the repository is readable.',
      dir,
    );
  }

  const branch = requireGit(
    dir,
    ['rev-parse', '--abbrev-ref', 'HEAD'],
    'Cannot read the current branch.',
    'Confirm the repository has at least one commit and git can read HEAD.',
  );
  const head = requireGit(
    dir,
    ['rev-parse', '--short', 'HEAD'],
    'Cannot read HEAD.',
    'Confirm the repository has at least one commit and git can read HEAD.',
  );
  const headFull = requireGit(
    dir,
    ['rev-parse', 'HEAD'],
    'Cannot read HEAD.',
    'Confirm the repository has at least one commit and git can read HEAD.',
  );
  const lastCommit = requireGit(
    dir,
    ['log', '-1', '--format=%h %s'],
    'Cannot read the latest commit.',
    'Confirm the repository has at least one commit and git can read its history.',
  );
  const status = requireGit(
    dir,
    ['status', '--porcelain'],
    'Cannot read worktree status.',
    'Confirm git can read the index and worktree, then retry.',
  );
  const dirtyCount = status === '' ? 0 : status.split('\n').filter((line) => line.trim() !== '').length;

  const originUrl = git(dir, ['remote', 'get-url', 'origin']);
  const originPresent = originUrl.ok && originUrl.stdout !== '';
  let upstream: string | null = null;
  let ahead: number | null = null;
  let behind: number | null = null;
  if (originPresent) {
    const upstreamResult = git(dir, [
      'rev-parse',
      '--abbrev-ref',
      '--symbolic-full-name',
      '@{u}',
    ]);
    if (upstreamResult.ok && upstreamResult.stdout !== '') {
      upstream = upstreamResult.stdout;
      const counts = git(dir, ['rev-list', '--left-right', '--count', `${upstream}...HEAD`]);
      if (counts.ok) {
        const match = /^(\d+)\s+(\d+)$/.exec(counts.stdout);
        if (match !== null) {
          behind = Number(match[1]);
          ahead = Number(match[2]);
        }
      }
    }
  }

  let project = CONFIG_UNKNOWN;
  let kitVersion = CONFIG_UNKNOWN;
  try {
    const config = loadFlowConfig(dir);
    project = config.project;
    kitVersion = config.kit.version;
  } catch {
    // An unreadable `.flow.json` only means a missing fact: record "not configured", never fail.
  }

  const gateReportPath =
    options.gateReportPath !== undefined
      ? resolveFrom(options.cwd, options.gateReportPath)
      : join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  // The current worktree hash uses the gate's rule: raw porcelain output, report file excluded.
  const statusForHash = gitOutput(dir, ['status', '--porcelain', '-uall']);
  if (!statusForHash.ok) {
    throw new HandoffInputError(
      'Cannot read worktree status.',
      'Confirm git can read the index and worktree, then retry.',
      dir,
    );
  }
  const currentWorktree = worktreeSnapshot(
    statusForHash.stdout,
    toPosixRelative(dir, gateReportPath),
    toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE)),
  );
  const gate = readGateFact(gateReportPath, {
    head: headFull,
    worktreeHash: currentWorktree.hash,
  });
  const delivery = scanDeliveryRecords(dir);

  const facts: HandoffFacts = {
    dir,
    branch,
    head,
    lastCommit,
    dirtyCount,
    origin: { present: originPresent, upstream, ahead, behind },
    config: { project, kitVersion },
    gate,
    unverified: delivery.unverified,
  };
  const reviewFiles = delivery.reviews.filter(hasReviewSectionContent);
  const markdown = renderHandoffMarkdown(facts, {
    files: reviewFiles,
    skipped: delivery.reviews.length - reviewFiles.length,
  });

  if (options.outPath === undefined) return { facts, markdown };

  const outAbsolute = resolveFrom(options.cwd, options.outPath);
  writeHandoffFile(outAbsolute, markdown, options.force);
  return { facts, markdown, outPath: outAbsolute };
}
