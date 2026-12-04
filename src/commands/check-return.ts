/**
 * `check-return` command layer: IO and orchestration only; the checks live in `src/core/rules.ts`.
 * Input problems throw CheckReturnInputError, which the CLI maps to exit code 2 (no stack traces).
 */

import { readFileSync, realpathSync, statSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { NOT_IMPLEMENTED_NOTE, formatFindingLine, formatSummaryLine, makeFinding, summarize } from '../core/findings.ts';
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
  extractChangedPaths,
  extractDeliveryFacts,
  extractReviewSections,
  findReceiptSection,
  parseReceipt,
} from '../core/receipt.ts';
import type { DeliveryFacts, Receipt, ReviewSectionFact } from '../core/receipt.ts';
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

// ---------------------------------------------------------------------------
// PF-EFF-05 C2: delivery-fact verification (FACT-01..FACT-05).
//
// Opt-in: rules only fire when the receipt carries a `## 交付事实` block
// (extractDeliveryFacts), so legacy receipts are untouched. The layer compares
// the declared facts against git reality — the committed receipt blob, current
// HEAD and the base diff — and never invokes a model or re-runs tests.
//
// Sealing rule (red line): when the working-tree receipt differs from its
// committed blob, the committed blob is authoritative; the working-tree copy
// is never trusted, and when the receipt is not committed at all no fact is
// verified at all — only the FACT-02 finding stands. Opt-in detection follows
// the same authority: the section may be absent from the working copy only
// when the committed blob never sealed one either (PF-EFF-05 audit varF), so
// deleting the section in the working tree fails FACT-02 instead of skipping
// the whole fact layer. See docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md.
// ---------------------------------------------------------------------------

const COMMIT_HEX = /^[0-9a-fA-F]{7,64}$/;

function gitIsAncestor(repo: string, ancestor: string, descendant: string): boolean {
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', ancestor, descendant], {
      cwd: repo,
      stdio: 'ignore',
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return true;
  } catch {
    return false;
  }
}

/** Full commit sha for a hex prefix/ref; undefined when it does not resolve. */
function resolveCommitSha(repo: string, ref: string): string | undefined {
  const result = gitText(repo, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  if (!result.ok) return undefined;
  const sha = result.stdout.trim();
  return sha === '' ? undefined : sha;
}

/** Blob hash of a working-tree file (same object id git stores when committed). */
function workingBlobSha(repo: string, absolutePath: string): string | undefined {
  const result = gitText(repo, ['hash-object', '-t', 'blob', '--', absolutePath]);
  if (!result.ok) return undefined;
  const sha = result.stdout.trim();
  return sha === '' ? undefined : sha;
}

/** Blob hash of a committed path; undefined when the path is absent from HEAD. */
function committedBlobSha(repo: string, repoRelativePath: string): string | undefined {
  const result = gitText(repo, ['rev-parse', '--verify', `HEAD:${repoRelativePath}`]);
  if (!result.ok) return undefined;
  const sha = result.stdout.trim();
  return COMMIT_HEX.test(sha) ? sha.toLowerCase() : undefined;
}

interface FactsVerificationArgs {
  repo: string;
  receiptPath: string;
  receipt: Receipt;
  actualChangedPaths: readonly string[] | undefined;
  baseInput: string | undefined;
  criteriaEvidence: readonly string[];
  fileFact: (repoRelativePath: string) => FileFact;
}

interface FactsVerification {
  findings: Finding[];
  warnings: string[];
}

/** State of reading and parsing the receipt blob committed at HEAD. */
type CommittedCopy =
  | { state: 'missing' }
  | { state: 'unparsable'; blob: string }
  | { state: 'ok'; blob: string; receipt: Receipt; facts: DeliveryFacts };

/**
 * Read and parse the receipt committed at HEAD (the authoritative copy).
 * `missing`: no HEAD/receipt-relative path/blob, or `git show` failed;
 * `unparsable`: the blob exists but its front matter does not parse.
 */
function readCommittedCopy(repo: string, receiptRel: string | undefined, blob: string | undefined): CommittedCopy {
  if (receiptRel === undefined || blob === undefined) return { state: 'missing' };
  const shown = gitText(repo, ['show', `HEAD:${receiptRel}`]);
  if (!shown.ok) return { state: 'missing' };
  let committedReceipt: Receipt;
  try {
    committedReceipt = parseReceipt(shown.stdout);
  } catch {
    return { state: 'unparsable', blob };
  }
  return { state: 'ok', blob, receipt: committedReceipt, facts: extractDeliveryFacts(committedReceipt) };
}

/**
 * Verify the declared facts against the committed receipt blob and the base diff.
 * Findings are errors (never prose warnings): a factual mismatch must block.
 */
export function verifyDeliveryFacts(args: FactsVerificationArgs): FactsVerification {
  const findings: Finding[] = [];
  const warnings: string[] = [];
  const workingFacts = extractDeliveryFacts(args.receipt);

  const push = (rule: string, message: string, hint: string, line?: number): void => {
    const location: { path: string; line?: number } = { path: args.receiptPath };
    if (line !== undefined) location.line = line;
    findings.push(makeFinding(rule, 'error', message, hint, location));
  };

  // --- FACT-02: committed-blob sealing (red line: the committed blob wins) ---
  const headResult = gitText(args.repo, ['rev-parse', '--verify', '--quiet', 'HEAD']);
  const currentHead = headResult.ok ? headResult.stdout.trim() : '';
  const receiptRel = receiptRelativePath(args.repo, args.receiptPath);
  const committed = currentHead === '' || receiptRel === undefined
    ? undefined
    : committedBlobSha(args.repo, receiptRel);

  let facts: DeliveryFacts = workingFacts;
  let receipt = args.receipt;

  if (!workingFacts.sectionFound) {
    // Opt-out detection reads the committed blob too: a working-tree edit that deleted the
    // `## 交付事实` section sealed at HEAD must fail FACT-02, never skip the fact layer (varF).
    const sealed = readCommittedCopy(args.repo, receiptRel, committed);
    if (sealed.state === 'missing') return { findings, warnings };
    const working = workingBlobSha(args.repo, resolve(args.receiptPath));
    if (sealed.state === 'unparsable') {
      push('FACT-02', `the working-tree receipt hashes to ${working ?? 'unhashable'} and carries no ## 交付事实 section, but it differs from the committed receipt blob ${sealed.blob}, which has no parsable front matter; check-return cannot confirm the committed copy sealed no facts`, 'Repair and commit a receipt with parsable front matter (or restore the deleted ## 交付事实 section), then rerun; a working-tree copy that differs from HEAD never opts a receipt out of the fact layer.');
      return { findings, warnings };
    }
    if (!sealed.facts.sectionFound) return { findings, warnings };
    push('FACT-02', `section-removal bypass: the working-tree receipt ${args.receiptPath} hashes to ${working ?? 'unhashable'} and carries no ## 交付事实 section, but the committed receipt blob ${sealed.blob} at HEAD seals delivery facts; the committed blob is authoritative`, 'Restore the deleted ## 交付事实 section, or re-seal the facts and commit the edited receipt; deleting the section in the working tree never opts a sealed receipt out of fact verification.');
    facts = sealed.facts;
    receipt = sealed.receipt;
    if (!facts.blockFound) {
      for (const issue of facts.issues) push('FACT-01', `delivery facts: ${issue.detail}`, 'Fix the ## 交付事实 section to hold exactly one fenced ```json block following the fact schema.', issue.line);
      return { findings, warnings };
    }
  } else if (!workingFacts.blockFound) {
    for (const issue of workingFacts.issues) push('FACT-01', `delivery facts: ${issue.detail}`, 'Fix the ## 交付事实 section to hold exactly one fenced ```json block following the fact schema.', issue.line);
    return { findings, warnings };
  } else if (currentHead === '' || receiptRel === undefined) {
    const why = currentHead === '' ? 'repository HEAD does not resolve' : 'the receipt path lies outside --repo';
    push('FACT-02', `delivery facts cannot be sealed: ${why}; declared facts stay unverified`, 'Commit the receipt inside the repository; check-return only trusts the receipt blob committed at HEAD.', workingFacts.blockLine);
    return { findings, warnings };
  } else if (committed === undefined) {
    push('FACT-02', `receipt is not committed at HEAD ${currentHead}; the working-tree facts are not sealed`, 'Stage and commit the receipt (the delivery base must contain the receipt blob), then rerun check-return; do not expect the other FACT rules to run against an unsealed receipt.', workingFacts.blockLine);
    return { findings, warnings };
  } else {
    const working = workingBlobSha(args.repo, resolve(args.receiptPath));
    if (working === undefined) {
      push('FACT-02', `cannot hash the working-tree receipt against committed blob ${committed}`, 'Check the receipt file is readable, then rerun.', workingFacts.blockLine);
      return { findings, warnings };
    }
    if (working !== committed) {
      push('FACT-02', `stale receipt: the working-tree copy hashes to ${working} but the committed receipt blob is ${committed}; the committed blob is authoritative`, 'Re-stage and commit the edited receipt (or revert the working-tree edit), then rerun; a factual mismatch is not a warning.', workingFacts.blockLine);
      const sealed = readCommittedCopy(args.repo, receiptRel, committed);
      if (sealed.state === 'missing') return { findings, warnings };
      if (sealed.state === 'unparsable') {
        push('FACT-02', `the committed receipt blob ${committed} has no parsable front matter`, 'Repair and commit a receipt whose front matter parses.', workingFacts.blockLine);
        return { findings, warnings };
      }
      facts = sealed.facts;
      if (!facts.sectionFound || !facts.blockFound) return { findings, warnings };
      receipt = sealed.receipt;
    }
  }

  // --- FACT-01: declared facts must be present, well-typed and non-contradictory ---
  for (const issue of facts.issues) {
    push('FACT-01', `delivery facts: ${issue.detail}`, 'Fix the fenced JSON block so every fact is present, well-typed and free of contradictions; check-return never guesses a value.', issue.line ?? facts.blockLine);
  }

  // --- FACT-03: sealed commits vs git reality ---
  if (facts.head !== undefined) {
    const sealed = resolveCommitSha(args.repo, facts.head);
    if (sealed === undefined) {
      push('FACT-03', `facts.head "${facts.head}" does not resolve to a commit in this repository`, 'Point facts.head at a commit on this repository history, then re-seal.', facts.blockLine);
    } else if (!gitIsAncestor(args.repo, sealed, currentHead)) {
      push('FACT-03', `facts.head ${sealed} is not an ancestor of current HEAD ${currentHead}`, 'Re-seal the receipt against the delivered history (facts.head must lie on the commit chain ending at HEAD).', facts.blockLine);
    } else {
      const between = gitText(args.repo, ['diff', '--name-only', '-z', `${sealed}..${currentHead}`]);
      const afterSeal = between.ok
        ? [...new Set(between.stdout.split('\0').map((path) => normalizePath(path)).filter((path) => path !== '' && path !== receiptRel))]
        : [];
      if (!between.ok) {
        push('FACT-03', `cannot diff facts.head ${sealed} against HEAD ${currentHead}`, 'Confirm both commits exist and share history, then rerun.', facts.blockLine);
      } else if (afterSeal.length > 0) {
        const listed = afterSeal.slice(0, 5).map((path) => `\`${path}\``).join(', ');
        push('FACT-03', `receipt is stale: facts were sealed at ${sealed} but ${afterSeal.length} committed path(s) changed after it: ${listed}${afterSeal.length > 5 ? ' …' : ''}`, 'Re-seal the receipt (update facts.head/verified_against and the changed-path facts) so it reflects the delivered HEAD.', facts.blockLine);
      }
    }

    const verifiedAgainst = (receipt.frontMatter.verified_against ?? '').trim();
    if (verifiedAgainst === '') {
      // CR-01 already reports the missing field; do not stack a second claim here.
    } else if (!COMMIT_HEX.test(verifiedAgainst)) {
      push('FACT-03', `front matter verified_against "${verifiedAgainst}" must name a commit hash once ## 交付事实 seals the receipt`, 'Set verified_against to the commit the receipt was verified against (a 7-64 hex commit id).', receipt.frontMatterLines.verified_against);
    } else {
      const va = verifiedAgainst.toLowerCase();
      const matchesSeal = facts.head !== undefined && facts.head.startsWith(va);
      const matchesHead = currentHead.toLowerCase().startsWith(va);
      if (!matchesSeal && !matchesHead) {
        push('FACT-03', `front matter verified_against ${verifiedAgainst} contradicts the sealed facts: it is neither a prefix of facts.head (${facts.head ?? 'missing'}) nor of current HEAD ${currentHead} (stale receipt)`, 'Update verified_against (and facts.head) to the delivered commit, then re-seal.', receipt.frontMatterLines.verified_against);
      }
    }
  }

  if (facts.base !== undefined && args.baseInput !== undefined) {
    const declaredBase = resolveCommitSha(args.repo, facts.base);
    const comparedBase = resolveCommitSha(args.repo, args.baseInput);
    if (declaredBase === undefined) {
      push('FACT-03', `facts.base "${facts.base}" does not resolve to a commit in this repository`, 'Point facts.base at the batch baseline commit that --base uses.', facts.blockLine);
    } else if (comparedBase !== undefined && declaredBase !== comparedBase) {
      push('FACT-03', `facts.base resolves to ${declaredBase} but --base compared ${comparedBase}`, 'Declare the same baseline in facts.base and pass it as --base, then rerun.', facts.blockLine);
    }
  }

  // --- FACT-04: declared path counts vs the declared list and the real diff ---
  if (facts.changedCount !== undefined) {
    if (args.actualChangedPaths === undefined) {
      warnings.push('Warning: the receipt declares a ## 交付事实 (delivery facts) block but --base was not provided; declared-vs-actual path counts cannot be compared (limited scope).');
    } else {
      const declaredPaths = [
        ...new Set(
          extractChangedPaths(receipt)
            .map((declaration) => normalizePath(declaration.path))
            .filter((path) => path !== '' && path !== receiptRel),
        ),
      ];
      const actualPaths = [
        ...new Set(args.actualChangedPaths.map((path) => normalizePath(path)).filter((path) => path !== '')),
      ];
      if (facts.changedCount !== declaredPaths.length) {
        push('FACT-04', `declared changedCount=${facts.changedCount} does not match the ## 变更文件 list (${declaredPaths.length} path(s), the receipt itself excluded)`, 'Set changedCount to the number of delivered changed paths (receipt excluded), or fix the changed-files list.', facts.blockLine);
      }
      if (facts.changedCount !== actualPaths.length) {
        push('FACT-04', `declared changedCount=${facts.changedCount} does not match the actual base diff (${actualPaths.length} changed path(s))`, 'Fix the receipt or the diff: declare the true changed-path count and re-seal.', facts.blockLine);
      }
    }
  }

  // --- FACT-05: evidence paths and committed blobs ---
  const declaredEvidence = facts.evidence;
  const declaredByPath = new Map(declaredEvidence.map((entry) => [entry.path, entry]));
  for (const criteriaPath of args.criteriaEvidence) {
    const normalized = normalizePath(criteriaPath);
    if (normalized !== '' && !declaredByPath.has(normalized)) {
      push('FACT-05', `criteria evidence path ${criteriaPath} is not declared in the facts evidence list`, 'Declare every criteria evidence path in the ## 交付事实 JSON block (path and, once sealed, blob).', facts.blockLine);
    }
  }
  for (const entry of declaredEvidence) {
    const committedEvidence = committedBlobSha(args.repo, entry.path);
    if (committedEvidence === undefined) {
      const fact = args.fileFact(entry.path);
      const where = fact.state === 'ok' ? 'it exists in the working tree but is not committed' : 'it exists neither in the working tree nor at HEAD';
      push('FACT-05', `missing evidence path ${entry.path}: ${where}`, 'Commit the evidence file inside the delivery; a sealed receipt only stands on committed evidence.', facts.blockLine);
      continue;
    }
    if (entry.blob !== undefined && entry.blob !== committedEvidence) {
      push('FACT-05', `declared evidence blob ${entry.blob} for ${entry.path} differs from the committed blob ${committedEvidence}`, 'Correct the declared blob (git rev-parse HEAD:<path>) and re-seal; do not overwrite the committed evidence to fit the claim.', facts.blockLine);
    }
    const workingEvidence = args.fileFact(entry.path);
    if (workingEvidence.state === 'ok') {
      const workingHash = workingBlobSha(args.repo, resolve(args.repo, entry.path));
      if (workingHash !== undefined && workingHash !== committedEvidence) {
        push('FACT-05', `evidence ${entry.path} drifted from its committed blob (committed ${committedEvidence}, working tree ${workingHash})`, 'Revert the working-tree edit or commit the new evidence version and re-seal the receipt.', facts.blockLine);
      }
    }
  }

  return { findings, warnings };
}

/**
 * Read the task package and receipt and run the 11 checks (10 CRs plus DOC-01),
 * plus the FACT-01..FACT-05 delivery-fact verification when the receipt seals facts.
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

  const fileFact = createFileFact(repo);
  const findings = checkAll({
    task,
    receipt,
    receiptPath: options.receiptPath,
    fileFact,
    ...(actualChangedPaths !== undefined ? { actualChangedPaths } : {}),
  });
  const factLayer = verifyDeliveryFacts({
    repo,
    receiptPath: options.receiptPath,
    receipt,
    actualChangedPaths,
    baseInput: options.base,
    criteriaEvidence: task.criteria
      .map((criterion) => criterion.evidence)
      .filter((path): path is string => typeof path === 'string' && path.trim() !== ''),
    fileFact,
  });
  findings.push(...factLayer.findings);
  warnings.push(...factLayer.warnings);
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
