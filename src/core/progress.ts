/**
 * Pure, read-only progress projection core for `flow progress`.
 *
 * No fs, no child_process, no network and no wall-clock access lives here. The command
 * layer reads the real engineering artifacts (plan files, task packages, delivery
 * receipts, lead review records, the optional dispatch ledger) and the read-only git
 * HEAD, then hands their raw text to `projectProgress`. Every fact in the returned
 * report is derived from those real artifacts; anything that cannot be proven is
 * reported as `unknown` together with an explicit reason.
 *
 * The module deliberately contains no concrete task IDs and no bespoke progress file:
 * `tests/progress.test.ts` guards both invariants.
 */

import { parseFrontMatter } from './frontmatter.ts';
import { parseReceipt } from './receipt.ts';
import { parseAgentRunLedgerText } from './agent-runs.ts';
import { parseProvableVersionDate } from './project-status.ts';
import { parseActiveRunsLedgerText } from './active-runs.ts';

export const PROGRESS_COMMAND = 'progress';
export const PROGRESS_SCHEMA_VERSION = 1;
export const PROGRESS_BOUNDARY = 'read-only-progress-projection';

export type ProgressTaskStatus =
  | 'completed'
  | 'changes_requested'
  | 'blocked'
  | 'in_review'
  | 'in_progress'
  | 'ready'
  | 'pending'
  | 'unknown';

export interface ProgressDiagnostic {
  code: string;
  message: string;
  path?: string;
}

export interface ProgressPlan {
  state: 'known' | 'unknown';
  source: 'tasks-arg' | 'plan-file' | 'auto-plan';
  taskIds: string[];
  planPath: string | null;
  planDate: string | null;
  reason: string | null;
  candidates: string[];
}

export interface ProgressPlanCandidate {
  /** POSIX path relative to the project root (display path). */
  path: string;
  /** Directory name used for the provable-date decision. */
  dirName: string;
  /** Plan document file name: README.md or PLAN.md. */
  planFile: string;
  taskIds: string[];
  date: string | null;
}

export type ProgressAutoPlanSelection =
  | { state: 'known'; candidate: ProgressPlanCandidate }
  | { state: 'unknown'; reason: string; candidates: string[] };

export type ReviewVerdict =
  | 'accepted'
  | 'accepted_with_limitation'
  | 'changes_requested'
  | 'blocked'
  | 'excluded'
  | 'unknown';

export interface ProgressReviewRecord {
  /** POSIX path relative to the project root. */
  path: string;
  fileName: string;
  subjectId: string;
  date: string | null;
  dateSource: 'frontmatter' | 'file-name' | null;
  /** Raw frontmatter status (null when unreadable). */
  status: string | null;
  verdict: ReviewVerdict;
  reason: string | null;
  inPlanScope: boolean;
  /** Raw task-package title when available, else the cleaned review frontmatter title. */
  title: string | null;
  /** Code-path-free display title; falls back to the subject id. */
  displayTitle: string;
  role: string | null;
  taskStatus: ProgressTaskStatus | null;
}

export interface ProgressPassRate {
  state: 'known' | 'partial' | 'unknown';
  value: number | null;
  percent: number | null;
  numerator: number;
  denominator: number;
  strictAcceptedCount: number;
  acceptedWithLimitationCount: number;
  changesRequestedCount: number;
  blockedCount: number;
  excludedCount: number;
  unknownCount: number;
  totalReviewFiles: number;
  unknownFiles: string[];
  reason: string | null;
}

export interface ProgressUnadoptedAuditReceipt {
  taskId: string;
  receiptPath: string;
  auditConclusion: string | null;
  awaitingLeadAdoption: true;
  date: string | null;
  dateSource: 'frontmatter' | 'file-name' | null;
  title: string | null;
  displayTitle: string;
  role: string | null;
  inPlanScope: boolean;
}

export interface ProgressReviews {
  scope: 'all' | 'plan';
  scoped: boolean;
  /** Review files in the effective scope (same number as passRate.totalReviewFiles). */
  totalReviewFiles: number;
  /** Review files scanned before scope filtering. */
  scannedReviewFiles: number;
  recent: ProgressReviewRecord[];
  unadoptedAuditReceipts: ProgressUnadoptedAuditReceipt[];
  unadoptedTotalCount: number;
  unadoptedOrderNote: string;
  passRate: ProgressPassRate;
  sameDateOrderNote: string;
}

export interface ProgressTaskProjection {
  id: string;
  title: string;
  role: string | null;
  status: ProgressTaskStatus;
  wave: number | null;
  dependsOn: string[];
  receiptPath: string | null;
  receiptStatus: string | null;
  receiptDate: string | null;
  auditConclusion: string | null;
  reviewPath: string | null;
  reviewStatus: string | null;
  reviewDate: string | null;
  completionBasis: 'direct_review' | 'covering_audit_adopted' | 'targets_lead_reviewed' | null;
  coveredBy: string | null;
  reason: string | null;
  awaitingLeadAdoption: boolean;
  upstreamAwaitingAdoption: boolean;
  waitingOn: string[];
  openAttemptCount: number;
  displayTitle: string;
  activeRunSource: 'agent_runs' | 'active_marker' | 'sched_claim' | null;
  activeRunStartedAt: string | null;
  activeRunSessionRef: string | null;
}

export interface ProgressWave {
  wave: number;
  taskIds: string[];
  parallel: boolean;
  completedCount: number;
  totalCount: number;
}

export interface ProgressCompletionRate {
  state: 'known' | 'partial' | 'unknown';
  value: number | null;
  percent: number | null;
  numerator: number | null;
  denominator: number | null;
  reason: string | null;
}

export interface ProgressSummary {
  plannedCount: number | null;
  completedCount: number | null;
  inReviewCount: number;
  inProgressCount: number;
  readyCount: number;
  pendingCount: number;
  changesRequestedCount: number;
  blockedCount: number;
  unknownCount: number;
  completionRate: ProgressCompletionRate;
  nextParallel: boolean;
}

export interface ProgressReport {
  schemaVersion: typeof PROGRESS_SCHEMA_VERSION;
  ok: true;
  command: typeof PROGRESS_COMMAND;
  boundary: typeof PROGRESS_BOUNDARY;
  asOf: string;
  plan: ProgressPlan;
  tasks: ProgressTaskProjection[];
  waves: ProgressWave[];
  current: ProgressTaskProjection[];
  next: ProgressTaskProjection[];
  nextParallel: boolean;
  upcoming: ProgressTaskProjection[];
  summary: ProgressSummary;
  reviews: ProgressReviews;
  diagnostics: ProgressDiagnostic[];
}

export interface ProgressTextFile {
  exists: boolean;
  text?: string;
  /** Command-layer read/decode error marker, e.g. 'invalid_utf8' or 'read_error'. */
  error?: string;
}

export interface ProgressReviewFile {
  /** POSIX path relative to the project root. */
  path: string;
  file: ProgressTextFile;
}

export interface ProgressSchedClaimFile {
  /** POSIX display path (repo-relative when inside the project; never secrets). */
  path: string;
  file: ProgressTextFile;
}

export interface ProgressProjectInput {
  asOf: string;
  plan: ProgressPlan;
  reviewScope: 'all' | 'plan';
  reviewLimit: number;
  /** Raw task package text keyed by task ID (missing key = missing file). */
  taskPackages: Record<string, ProgressTextFile>;
  /** Raw delivery receipt text keyed by task ID (missing key = missing receipt). */
  receipts: Record<string, ProgressTextFile>;
  reviews: ProgressReviewFile[];
  /** Decided non-审查 review-directory documents used only by adoption Rules B/C. */
  decisionDocs?: ProgressReviewFile[];
  agentRuns: ProgressTextFile;
  /** PF-EFF-04 external per-project agent-runs ledger (optional, read-only). */
  externalAgentRuns?: ProgressTextFile;
  /** $FLOW_HOME/active-runs/<projectKey>.jsonl raw text (optional, read-only). */
  activeRuns?: ProgressTextFile;
  /** Optional scheduler claim files scanned only when an explicit directory was given. */
  schedClaims?: ProgressSchedClaimFile[];
  /** Explicit observation time; null/undefined keeps the projection clock-free. */
  observedAt?: string | null;
  reviewDirectoryPresent: boolean;
  initialDiagnostics?: ProgressDiagnostic[];
}

// ---------------------------------------------------------------------------
// Pure plan-discovery helpers
// ---------------------------------------------------------------------------

/**
 * Strip Markdown fenced code blocks and return the remaining lines. Fence openers may be
 * indented up to three spaces; closing fences use the same character with at least the
 * opener length. Unclosed fences hide everything after them (never treated as references).
 */
export function markdownLinesOutsideFences(text: string): string[] {
  const out: string[] = [];
  let fenceChar: string | null = null;
  let fenceLength = 0;
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (fenceChar === null) {
      const open = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line);
      if (open !== null) {
        const run = open[1] ?? '';
        const info = open[2] ?? '';
        // CommonMark: a backtick fence's info string may not contain a backtick.
        if (!(run.startsWith('`') && info.includes('`'))) {
          fenceChar = run.charAt(0);
          fenceLength = run.length;
          continue;
        }
      }
      out.push(line);
      continue;
    }
    const close = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
    if (close !== null) {
      const run = close[1] ?? '';
      if (run.charAt(0) === fenceChar && run.length >= fenceLength) {
        fenceChar = null;
        fenceLength = 0;
        continue;
      }
    }
  }
  return out;
}

const TASK_REF_PATTERN = /docs\/engineering\/tasks\/([A-Za-z0-9_-]+)\.task\.json/g;

/**
 * Extract explicit `docs/engineering/tasks/<ID>.task.json` references outside fenced code
 * blocks, in first-occurrence order, deduplicated. Prose mentions of historical task IDs
 * are never guessed.
 */
export function extractTaskRefsFromPlanText(text: string): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const line of markdownLinesOutsideFences(text)) {
    for (const match of line.matchAll(TASK_REF_PATTERN)) {
      const id = match[1];
      if (id !== undefined && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
  }
  return ids;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const monthLength = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= (monthLength[month - 1] ?? 0);
}

/** Parse an explicit YYYY-MM-DD token; returns null for impossible calendar dates. */
export function parseCalendarDate(text: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (m === null) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (!isValidCalendarDate(year, month, day)) return null;
  return text;
}

/**
 * The single provable date carried by a plan directory name (YYYY-MM-DD or YYYYMMDD).
 * Multiple distinct valid dates, zero dates or an impossible calendar date are unprovable.
 */
export function planDirDate(dirName: string): string | null {
  const found = new Set<string>();
  for (const m of dirName.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (isValidCalendarDate(y, mo, d)) found.add(m[0]);
  }
  for (const m of dirName.matchAll(/(?<!\d)(\d{4})(\d{2})(\d{2})(?!\d)/g)) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (isValidCalendarDate(y, mo, d)) found.add(m[1] + '-' + m[2] + '-' + m[3]);
  }
  if (found.size !== 1) return null;
  return [...found][0] ?? null;
}

/**
 * Provable-date arbitration over auto-discovered plan candidates. Never silently picks a
 * candidate whose date is unprovable or tied with another newest candidate.
 */
export function selectAutoPlanCandidate(candidates: ProgressPlanCandidate[]): ProgressAutoPlanSelection {
  const paths = candidates.map((candidate) => candidate.path).sort(compareStrings);
  if (candidates.length === 0) {
    return { state: 'unknown', reason: 'no_active_plan_discovered', candidates: paths };
  }
  if (candidates.length === 1) {
    return { state: 'known', candidate: candidates[0] as ProgressPlanCandidate };
  }
  if (candidates.some((candidate) => candidate.date === null)) {
    return { state: 'unknown', reason: 'undated_plan_candidates', candidates: paths };
  }
  let newest = '';
  for (const candidate of candidates) {
    if (candidate.date !== null && candidate.date > newest) newest = candidate.date;
  }
  const winners = candidates.filter((candidate) => candidate.date === newest);
  if (winners.length !== 1) {
    return { state: 'unknown', reason: 'ambiguous_plan_candidates', candidates: paths };
  }
  return { state: 'known', candidate: winners[0] as ProgressPlanCandidate };
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
}

/**
 * Bracketed tails that name source implementation paths/files are removed from task
 * titles; ordinary business notes such as "（只读审计）" stay intact.
 */
const CODE_BRACKET_PATTERN = /(?:^|[\s（(,&])(?:src|tests|dsh-pf-route-config|scripts|plugin|docs)\//.source
  + '|'
  + /\.(?:ts|tsx|js|mjs|cjs|json|md|css)\b/.source
  + '|'
  + /@local\//.source;
const CODE_BRACKET_RE = new RegExp(CODE_BRACKET_PATTERN);

/**
 * Deterministic display-title cleaner shared by the CLI projection and the panel
 * service fallback: collapses whitespace, drops duplicated task-id / "Task Brief -"
 * prefixes, removes brackets that carry source-path/file-extension markers, caps the
 * result at 100 characters (ellipsis) and falls back to the raw title or task id.
 */
export function formatDisplayTitle(rawTitle: string, taskId: string): string {
  const raw = typeof rawTitle === 'string' ? rawTitle : String(rawTitle ?? '');
  const id = typeof taskId === 'string' ? taskId : String(taskId ?? '');
  let title = raw.replace(/\s+/g, ' ').trim();
  const esc = id === '' ? null : escapeRegExp(id);
  for (let round = 0; round < 4; round += 1) {
    const before = title;
    if (esc !== null) {
      title = title.replace(new RegExp('^' + esc + '\\s*[·:—–-]\\s+'), '');
      title = title.replace(new RegExp('^Task Brief\\s*[-–—:·]\\s*' + esc + '(?:\\s*[·:—–-])?\\s*', 'i'), '');
      title = title.replace(new RegExp('^任务书\\s*[·:—–-]\\s*' + esc + '\\s*[·:—–-]?\\s*'), '');
    }
    if (title === before) break;
  }
  title = title.replace(/[（(]([^（）()]*)[）)]/g, (match, inner: string) => (CODE_BRACKET_RE.test(inner) ? ' ' : match));
  title = title.replace(/\s+/g, ' ').trim();
  if (title === '') title = raw.trim() || id;
  const chars = Array.from(title);
  if (chars.length > 100) title = chars.slice(0, 99).join('') + '…';
  return title;
}

function frontMatterTitle(text: string): string | null {
  try {
    const fm = parseFrontMatter(text);
    const raw = fm.fields.title;
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed === '' ? null : trimmed;
  } catch {
    return null;
  }
}

function reviewTitleFromFrontmatter(rawTitle: string | null, subjectId: string): string | null {
  if (rawTitle === null) return null;
  let title = rawTitle.trim();
  if (title === '') return null;
  const esc = escapeRegExp(subjectId);
  const prefix = new RegExp('^审查\\s*[-·：:]?\\s*' + esc + '(?:\\s*[-·：:]?\\s*\\d{4}-\\d{2}-\\d{2})?(?:\\s*[-·：:]\\s*)?');
  if (prefix.test(title)) {
    title = title.replace(prefix, '').trim();
    return title === '' ? null : title;
  }
  if (title === '审查' || title === subjectId || title === `审查-${subjectId}`) return null;
  return title;
}

function isDecidedReviewStatus(status: string | null): boolean {
  return status === 'ACCEPTED' || status === 'ACCEPTED_WITH_LIMITATION' || status === 'CHANGES_REQUESTED' || status === 'BLOCKED';
}

function isAcceptedReviewStatus(status: string | null): boolean {
  return status === 'ACCEPTED' || status === 'ACCEPTED_WITH_LIMITATION';
}

// ---------------------------------------------------------------------------
// Review parsing and pass-rate facts
// ---------------------------------------------------------------------------

const DECIDED_REVIEW_VERDICTS: Readonly<Record<string, ReviewVerdict>> = {
  ACCEPTED: 'accepted',
  ACCEPTED_WITH_LIMITATION: 'accepted_with_limitation',
  CHANGES_REQUESTED: 'changes_requested',
  BLOCKED: 'blocked',
};

function reviewSubjectId(fileName: string): string {
  const withoutExt = fileName.endsWith('.md') ? fileName.slice(0, -3) : fileName;
  const withoutPrefix = withoutExt.startsWith('审查-') ? withoutExt.slice(3) : withoutExt;
  const dateSuffix = /-(\d{4})-(\d{2})-(\d{2})$/.exec(withoutPrefix);
  if (dateSuffix !== null) {
    const token = dateSuffix[0].slice(1);
    if (parseCalendarDate(token) !== null) {
      return withoutPrefix.slice(0, withoutPrefix.length - dateSuffix[0].length);
    }
  }
  return withoutPrefix;
}

function looksLikeFrontMatterOpen(text: string): boolean {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (const line of lines) {
    if (line.trim() === '') continue;
    return line.trim() === '---';
  }
  return false;
}

function dateFromProvable(
  path: string,
  lastVerified: string | null | undefined,
): { date: string | null; dateSource: 'frontmatter' | 'file-name' | null } {
  const provable = parseProvableVersionDate(path, lastVerified);
  if (provable === null) return { date: null, dateSource: null };
  return { date: provable.date, dateSource: provable.source === 'front-matter' ? 'frontmatter' : 'file-name' };
}

interface ReviewCore {
  path: string;
  fileName: string;
  subjectId: string;
  date: string | null;
  dateSource: 'frontmatter' | 'file-name' | null;
  status: string | null;
  verdict: ReviewVerdict;
  reason: string | null;
  inPlanScope: boolean;
}

interface ParsedReview extends ProgressReviewRecord {
  frontMatterTitle: string | null;
  rawText: string;
}

function parseReviewFile(input: ProgressReviewFile, planKnown: boolean, planIds: ReadonlySet<string>): ParsedReview {
  const core = parseReviewCore(input, planKnown, planIds);
  const rawText = input.file.text ?? '';
  return {
    ...core,
    title: null,
    displayTitle: core.subjectId,
    role: null,
    taskStatus: null,
    frontMatterTitle: frontMatterTitle(rawText),
    rawText,
  };
}

function parseReviewCore(input: ProgressReviewFile, planKnown: boolean, planIds: ReadonlySet<string>): ReviewCore {
  const path = input.path;
  const fileName = path.split('/').pop() ?? path;
  const subjectId = reviewSubjectId(fileName);
  const inPlanScope = planKnown && planIds.has(subjectId);
  const file = input.file;

  if (!file.exists) {
    return {
      path, fileName, subjectId,
      date: dateFromProvable(path, null).date, dateSource: dateFromProvable(path, null).dateSource,
      status: null, verdict: 'unknown', reason: 'read_error', inPlanScope,
    };
  }
  if (file.error !== undefined) {
    const dateInfo = dateFromProvable(path, null);
    return {
      path, fileName, subjectId, ...dateInfo,
      status: null, verdict: 'unknown', reason: file.error, inPlanScope,
    };
  }
  const text = file.text ?? '';
  let status: string | null = null;
  let lastVerified: string | null = null;
  try {
    const fm = parseFrontMatter(text);
    const raw = (fm.fields.status ?? '').trim();
    status = raw === '' ? null : raw;
    lastVerified = fm.fields.last_verified ?? null;
  } catch {
    const dateInfo = dateFromProvable(path, null);
    return {
      path, fileName, subjectId, ...dateInfo,
      status: null, verdict: 'unknown',
      reason: looksLikeFrontMatterOpen(text) ? 'frontmatter_invalid' : 'frontmatter_missing',
      inPlanScope,
    };
  }
  const dateInfo = dateFromProvable(path, lastVerified);
  if (status === null) {
    return {
      path, fileName, subjectId, ...dateInfo,
      status: null, verdict: 'unknown', reason: 'frontmatter_missing', inPlanScope,
    };
  }
  const mapped = DECIDED_REVIEW_VERDICTS[status];
  if (mapped !== undefined) {
    return { path, fileName, subjectId, ...dateInfo, status, verdict: mapped, reason: null, inPlanScope };
  }
  return { path, fileName, subjectId, ...dateInfo, status, verdict: 'excluded', reason: null, inPlanScope };
}

function compareReviewRecent(a: ProgressReviewRecord, b: ProgressReviewRecord): number {
  if (a.date !== null && b.date !== null) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return compareStrings(a.path, b.path);
  }
  if (a.date !== null) return -1;
  if (b.date !== null) return 1;
  return compareStrings(a.path, b.path);
}

function emptyPassRate(
  state: 'unknown',
  reason: string,
  totalReviewFiles: number,
): ProgressPassRate {
  return {
    state,
    value: null,
    percent: null,
    numerator: 0,
    denominator: 0,
    strictAcceptedCount: 0,
    acceptedWithLimitationCount: 0,
    changesRequestedCount: 0,
    blockedCount: 0,
    excludedCount: 0,
    unknownCount: 0,
    totalReviewFiles,
    unknownFiles: [],
    reason,
  };
}

export interface PassRateInput {
  reviews: ProgressReviewRecord[];
  reviewDirectoryPresent: boolean;
  planKnown: boolean;
  scope: 'all' | 'plan';
}

export function buildPassRate(input: PassRateInput): ProgressPassRate {
  if (!input.reviewDirectoryPresent) return emptyPassRate('unknown', 'review_dir_missing', 0);
  if (input.scope === 'plan' && !input.planKnown) return emptyPassRate('unknown', 'plan_unknown', 0);

  const scoped = input.reviews.filter((review) => input.scope === 'all' || review.inPlanScope);
  let strictAcceptedCount = 0;
  let acceptedWithLimitationCount = 0;
  let changesRequestedCount = 0;
  let blockedCount = 0;
  let excludedCount = 0;
  let unknownCount = 0;
  const unknownFiles: string[] = [];
  for (const review of scoped) {
    switch (review.verdict) {
      case 'accepted':
        strictAcceptedCount += 1;
        break;
      case 'accepted_with_limitation':
        acceptedWithLimitationCount += 1;
        break;
      case 'changes_requested':
        changesRequestedCount += 1;
        break;
      case 'blocked':
        blockedCount += 1;
        break;
      case 'excluded':
        excludedCount += 1;
        break;
      default:
        unknownCount += 1;
        if (unknownFiles.length < 5) unknownFiles.push(review.path);
        break;
    }
  }
  const numerator = strictAcceptedCount + acceptedWithLimitationCount;
  const denominator = numerator + changesRequestedCount + blockedCount;
  const value = denominator > 0 ? numerator / denominator : null;
  const percent = value === null ? null : Math.round(value * 1000) / 10;
  let state: 'known' | 'partial' | 'unknown';
  let reason: string | null;
  if (denominator === 0) {
    state = 'unknown';
    reason = 'no_decided_reviews';
  } else if (unknownCount > 0) {
    state = 'partial';
    reason = 'unparsed_or_missing_frontmatter_reviews_excluded';
  } else {
    state = 'known';
    reason = null;
  }
  return {
    state,
    value,
    percent,
    numerator,
    denominator,
    strictAcceptedCount,
    acceptedWithLimitationCount,
    changesRequestedCount,
    blockedCount,
    excludedCount,
    unknownCount,
    totalReviewFiles: scoped.length,
    unknownFiles,
    reason,
  };
}

// ---------------------------------------------------------------------------
// Receipt parsing helpers (delivery receipt status and audit conclusion)
// ---------------------------------------------------------------------------

const DELIVERY_RECEIPT_STATUSES = new Set(['READY_FOR_REVIEW', 'DONE', 'DONE_WITH_UNVERIFIED']);
const AUDIT_CONCLUSIONS = ['ACCEPTED_WITH_LIMITATION', 'ACCEPTED', 'CHANGES_REQUESTED', 'BLOCKED'] as const;
export type AuditConclusion = (typeof AUDIT_CONCLUSIONS)[number];

function parseAuditConclusionFromText(text: string): AuditConclusion | null {
  let receipt: ReturnType<typeof parseReceipt>;
  try {
    receipt = parseReceipt(text);
  } catch {
    return null;
  }
  const section = receipt.sections.find((candidate) => /^Review conclusion(?:\s|$)/.test(candidate.title));
  if (section === undefined) return null;
  for (const rawLine of section.content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '') continue;
    const normalized = line.replace(/^[\s*_`>"'\u201c\u201d\u2018\u2019-]+/u, '');
    for (const token of AUDIT_CONCLUSIONS) {
      if (normalized.startsWith(token)) {
        const rest = normalized.charAt(token.length);
        if (rest === '' || !/[A-Za-z_]/.test(rest)) return token;
      }
    }
    return null;
  }
  return null;
}

interface ReceiptInfo {
  status: string;
  kind: 'delivery' | 'audit';
  auditConclusion: AuditConclusion | null;
  date: string | null;
  dateSource: 'frontmatter' | 'file-name' | null;
  title: string | null;
}

type ReceiptParseOutcome =
  | { ok: true; info: ReceiptInfo }
  | { ok: false; reason: string };

function parseReceiptText(text: string, receiptPath: string): ReceiptParseOutcome {
  let receipt: ReturnType<typeof parseReceipt>;
  try {
    receipt = parseReceipt(text);
  } catch {
    return { ok: false, reason: 'receipt_frontmatter_invalid' };
  }
  const status = (receipt.frontMatter.status ?? '').trim();
  if (status === '') return { ok: false, reason: 'receipt_status_missing' };
  const provable = parseProvableVersionDate(receiptPath, receipt.frontMatter.last_verified ?? null);
  const date = provable === null ? null : provable.date;
  const dateSource = provable === null ? null : provable.source === 'front-matter' ? 'frontmatter' : 'file-name';
  const titleRaw = receipt.frontMatter.title;
  const title = typeof titleRaw === 'string' && titleRaw.trim() !== '' ? titleRaw.trim() : null;
  if (DELIVERY_RECEIPT_STATUSES.has(status)) {
    return { ok: true, info: { status, kind: 'delivery', auditConclusion: null, date, dateSource, title } };
  }
  if (status === 'AUDITED') {
    const conclusion = parseAuditConclusionFromText(text);
    if (conclusion === null) return { ok: false, reason: 'audit_conclusion_invalid' };
    return { ok: true, info: { status, kind: 'audit', auditConclusion: conclusion, date, dateSource, title } };
  }
  return { ok: false, reason: 'receipt_status_unrecognized' };
}

// ---------------------------------------------------------------------------
// Task evidence assembly
// ---------------------------------------------------------------------------

interface TaskPackageInfo {
  title: string;
  role: string;
  dependsOn: string[];
}

type TaskPackageOutcome = { ok: true; info: TaskPackageInfo } | { ok: false; reason: string };

function parseTaskPackageText(taskId: string, text: string): TaskPackageOutcome {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'task_package_invalid' };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'task_package_invalid' };
  }
  const record = parsed as Record<string, unknown>;
  if (record.id !== taskId) return { ok: false, reason: 'task_package_id_mismatch' };
  if (typeof record.role !== 'string' || record.role.trim() === '') {
    return { ok: false, reason: 'task_package_invalid' };
  }
  let dependsOn: string[] = [];
  if (record.depends_on_steps !== undefined) {
    if (!Array.isArray(record.depends_on_steps)) return { ok: false, reason: 'task_package_invalid' };
    for (const dep of record.depends_on_steps) {
      if (typeof dep !== 'string' || dep.trim() === '') return { ok: false, reason: 'task_package_invalid' };
    }
    dependsOn = record.depends_on_steps as string[];
  }
  const title = typeof record.title === 'string' && record.title.trim() !== '' ? record.title : taskId;
  return {
    ok: true,
    info: { title, role: record.role.trim(), dependsOn: [...new Set(dependsOn)] },
  };
}

function taskPackageInfo(input: ProgressProjectInput, taskId: string): TaskPackageInfo | null {
  const file = input.taskPackages[taskId];
  if (file === undefined || !file.exists || file.error !== undefined) return null;
  const outcome = parseTaskPackageText(taskId, file.text ?? '');
  return outcome.ok ? outcome.info : null;
}

interface DirectReviewAnalysis {
  decision: ProgressReviewRecord | null;
  conflictPaths: string[] | null;
  undatedAmbiguity: boolean;
}

function reviewOutcomeClass(verdict: ReviewVerdict): 'accepted' | 'changes_requested' | 'blocked' | null {
  if (verdict === 'accepted' || verdict === 'accepted_with_limitation') return 'accepted';
  if (verdict === 'changes_requested') return 'changes_requested';
  if (verdict === 'blocked') return 'blocked';
  return null;
}

function analyzeDirectReviews(records: ProgressReviewRecord[], taskId: string): DirectReviewAnalysis {
  const decided = records.filter(
    (review) => review.subjectId === taskId && reviewOutcomeClass(review.verdict) !== null,
  );
  decided.sort(compareReviewRecent);
  const byDate = new Map<string, ProgressReviewRecord[]>();
  for (const review of decided) {
    if (review.date === null) continue;
    const list = byDate.get(review.date);
    if (list === undefined) byDate.set(review.date, [review]);
    else list.push(review);
  }
  for (const list of byDate.values()) {
    const classes = new Set(list.map((review) => reviewOutcomeClass(review.verdict)));
    if (classes.size > 1) {
      return { decision: null, conflictPaths: list.map((review) => review.path), undatedAmbiguity: false };
    }
  }
  const dated = decided.filter((review) => review.date !== null);
  const undated = decided.filter((review) => review.date === null);
  if (dated.length > 0) {
    const newestDate = dated[0]?.date ?? null;
    const top = dated.filter((review) => review.date === newestDate);
    top.sort((a, b) => compareStrings(a.path, b.path));
    const chosen = top[0] ?? null;
    if (chosen === null) return { decision: null, conflictPaths: null, undatedAmbiguity: false };
    const outcome = reviewOutcomeClass(chosen.verdict);
    if (undated.some((review) => reviewOutcomeClass(review.verdict) !== outcome)) {
      return { decision: null, conflictPaths: null, undatedAmbiguity: true };
    }
    return { decision: chosen, conflictPaths: null, undatedAmbiguity: false };
  }
  if (undated.length > 0) {
    const classes = new Set(undated.map((review) => reviewOutcomeClass(review.verdict)));
    if (classes.size > 1) return { decision: null, conflictPaths: null, undatedAmbiguity: true };
    const sortedByPath = [...undated].sort((a, b) => compareStrings(a.path, b.path));
    return { decision: sortedByPath[0] ?? null, conflictPaths: null, undatedAmbiguity: false };
  }
  return { decision: null, conflictPaths: null, undatedAmbiguity: false };
}

interface TaskFacts {
  id: string;
  index: number;
  title: string;
  role: string | null;
  isAuditorRole: boolean;
  isBuilderRole: boolean;
  dependsOn: string[];
  packageError: string | null;
  receiptPath: string;
  receiptExists: boolean;
  receiptStatus: string | null;
  receiptKind: 'delivery' | 'audit' | null;
  auditConclusion: AuditConclusion | null;
  receiptDate: string | null;
  receiptError: string | null;
  direct: DirectReviewAnalysis;
  openAttemptCount: number;
  wave: number | null;
  cycleMember: boolean;
}

function emptyDirect(): DirectReviewAnalysis {
  return { decision: null, conflictPaths: null, undatedAmbiguity: false };
}

function buildTaskFacts(
  id: string,
  index: number,
  input: ProgressProjectInput,
  reviewRecords: ProgressReviewRecord[],
  openAttemptsByTask: Map<string, number>,
  wave: number | null,
  cycleMember: boolean,
): TaskFacts {
  const pkgFile = input.taskPackages[id];
  let packageError: string | null = null;
  let info: TaskPackageInfo | null = null;
  if (pkgFile === undefined || !pkgFile.exists) {
    packageError = 'task_package_missing';
  } else if (pkgFile.error !== undefined) {
    packageError = 'task_package_unreadable';
  } else {
    const outcome = parseTaskPackageText(id, pkgFile.text ?? '');
    if (outcome.ok) info = outcome.info;
    else packageError = outcome.reason;
  }
  const role = info?.role ?? null;
  const receiptPath = 'docs/engineering/tasks/交付-' + id + '.md';
  const receiptFile = input.receipts[id];
  const receiptExists = receiptFile !== undefined && receiptFile.exists;
  let receiptStatus: string | null = null;
  let receiptKind: 'delivery' | 'audit' | null = null;
  let auditConclusion: AuditConclusion | null = null;
  let receiptDate: string | null = null;
  let receiptError: string | null = null;
  if (receiptExists) {
    if (receiptFile?.error !== undefined) {
      receiptError = 'receipt_unreadable';
    } else {
      const outcome = parseReceiptText(receiptFile?.text ?? '', receiptPath);
      if (outcome.ok) {
        receiptStatus = outcome.info.status;
        receiptKind = outcome.info.kind;
        auditConclusion = outcome.info.auditConclusion;
        receiptDate = outcome.info.date;
      } else {
        receiptError = outcome.reason;
      }
    }
  }
  const direct = analyzeDirectReviews(reviewRecords, id);
  return {
    id,
    index,
    title: info?.title ?? id,
    role,
    isAuditorRole: role === 'auditor' || role === 'reviewer',
    isBuilderRole: role === 'builder' || role === 'ops',
    dependsOn: info?.dependsOn ?? [],
    packageError,
    receiptPath,
    receiptExists,
    receiptStatus,
    receiptKind,
    auditConclusion,
    receiptDate,
    receiptError,
    direct,
    openAttemptCount: openAttemptsByTask.get(id) ?? 0,
    wave,
    cycleMember,
  };
}

interface VerdictEvent {
  source: 'direct_review' | 'covering_audit_review' | 'own_audit_conclusion' | 'covering_audit_conclusion';
  outcome: 'accepted' | 'changes_requested' | 'blocked';
  date: string | null;
  path: string;
  by: string | null;
}

const EVENT_SOURCE_PRIORITY: Readonly<Record<VerdictEvent['source'], number>> = {
  direct_review: 0,
  covering_audit_review: 1,
  own_audit_conclusion: 2,
  covering_audit_conclusion: 3,
};

type ParsedTaskSlot = {
  facts: TaskFacts;
  slot:
    | { kind: 'state'; state: ProgressTaskStatus; reason: string | null; basis: ProgressTaskProjection['completionBasis']; coveredBy: string | null; awaitingLeadAdoption: boolean }
    | { kind: 'needs-readiness' };
  events: VerdictEvent[];
  waitingOn?: string[];
  upstreamAwaiting?: boolean;
};

function acceptedVerdict(review: ProgressReviewRecord): boolean {
  return review.verdict === 'accepted' || review.verdict === 'accepted_with_limitation';
}

function directAcceptedFor(reviewRecords: ProgressReviewRecord[], subjectId: string): boolean {
  const direct = analyzeDirectReviews(reviewRecords, subjectId);
  return direct.decision !== null && acceptedVerdict(direct.decision);
}

function buildEvents(
  facts: TaskFacts,
  allFacts: TaskFacts[],
): VerdictEvent[] {
  const events: VerdictEvent[] = [];
  if (facts.direct.decision !== null) {
    const outcome = reviewOutcomeClass(facts.direct.decision.verdict);
    if (outcome !== null) {
      events.push({
        source: 'direct_review',
        outcome,
        date: facts.direct.decision.date,
        path: facts.direct.decision.path,
        by: null,
      });
    }
  }
  for (const auditor of allFacts) {
    if (auditor.id === facts.id) continue;
    if (!auditor.isAuditorRole) continue;
    if (!auditor.dependsOn.includes(facts.id)) continue;
    if (auditor.direct.decision !== null) {
      const outcome = reviewOutcomeClass(auditor.direct.decision.verdict);
      if (outcome !== null) {
        if (outcome === 'accepted' && !(facts.isBuilderRole && facts.receiptKind === 'delivery')) {
          // A covering audit's lead adoption only completes builder/ops targets that
          // actually delivered a non-rejected receipt.
        } else {
          events.push({
            source: 'covering_audit_review',
            outcome,
            date: auditor.direct.decision.date,
            path: auditor.direct.decision.path,
            by: auditor.id,
          });
        }
      }
    }
    if (auditor.auditConclusion !== null) {
      const outcome = auditConclusionOutcome(auditor.auditConclusion);
      if (outcome !== null && outcome !== 'accepted') {
        events.push({
          source: 'covering_audit_conclusion',
          outcome,
          date: auditor.receiptDate,
          path: auditor.receiptPath,
          by: auditor.id,
        });
      }
    }
  }
  if (facts.isAuditorRole && facts.auditConclusion !== null) {
    const outcome = auditConclusionOutcome(facts.auditConclusion);
    if (outcome !== null && outcome !== 'accepted') {
      events.push({
        source: 'own_audit_conclusion',
        outcome,
        date: facts.receiptDate,
        path: facts.receiptPath,
        by: facts.id,
      });
    }
  }
  return events;
}

function auditConclusionOutcome(conclusion: AuditConclusion): 'accepted' | 'changes_requested' | 'blocked' | null {
  if (conclusion === 'ACCEPTED' || conclusion === 'ACCEPTED_WITH_LIMITATION') return 'accepted';
  if (conclusion === 'CHANGES_REQUESTED') return 'changes_requested';
  if (conclusion === 'BLOCKED') return 'blocked';
  return null;
}

type EventPick =
  | { kind: 'none' }
  | { kind: 'picked'; event: VerdictEvent }
  | { kind: 'conflict' };

function compareEvent(a: VerdictEvent, b: VerdictEvent): number {
  const aDated = a.date !== null;
  const bDated = b.date !== null;
  if (aDated && bDated && a.date !== b.date) return a.date! < b.date! ? 1 : -1;
  if (aDated !== bDated) return aDated ? -1 : 1;
  const pa = EVENT_SOURCE_PRIORITY[a.source];
  const pb = EVENT_SOURCE_PRIORITY[b.source];
  if (pa !== pb) return pa - pb;
  return compareStrings(a.path, b.path);
}

function pickEvent(events: VerdictEvent[]): EventPick {
  if (events.length === 0) return { kind: 'none' };
  const dated = events.filter((event) => event.date !== null);
  if (dated.length > 0) {
    let newest = '';
    for (const event of dated) {
      if (event.date !== null && event.date > newest) newest = event.date;
    }
    const top = dated.filter((event) => event.date === newest).sort(compareEvent);
    const classes = new Set(top.map((event) => event.outcome));
    if (classes.size > 1) return { kind: 'conflict' };
    const chosen = top[0] as VerdictEvent;
    const undated = events.filter((event) => event.date === null);
    if (undated.some((event) => event.outcome !== chosen.outcome)) return { kind: 'conflict' };
    return { kind: 'picked', event: chosen };
  }
  const classes = new Set(events.map((event) => event.outcome));
  if (classes.size > 1) return { kind: 'conflict' };
  const sorted = [...events].sort(compareEvent);
  return { kind: 'picked', event: sorted[0] as VerdictEvent };
}

function computeWaves(
  ids: string[],
  factsById: Map<string, TaskFacts>,
): { waves: Map<string, number | null>; cycleMembers: Set<string> } {
  const waves = new Map<string, number | null>();
  const cycleMembers = new Set<string>();
  const state = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];

  const visit = (id: string): void => {
    const facts = factsById.get(id);
    if (facts === undefined) return;
    if (facts.packageError !== null) return;
    const current = state.get(id) ?? 0;
    if (current === 2) return;
    if (current === 1) {
      const start = stack.indexOf(id);
      if (start >= 0) {
        for (let index = start; index < stack.length; index += 1) {
          const member = stack[index];
          if (member !== undefined) cycleMembers.add(member);
        }
      }
      return;
    }
    state.set(id, 1);
    stack.push(id);
    for (const dep of facts.dependsOn) {
      if (factsById.has(dep)) visit(dep);
    }
    stack.pop();
    state.set(id, 2);
  };
  for (const id of ids) visit(id);

  const compute = (id: string, visiting: Set<string>): number | null => {
    if (waves.has(id)) return waves.get(id) ?? null;
    const facts = factsById.get(id);
    if (facts === undefined) return null;
    if (facts.packageError !== null || cycleMembers.has(id)) {
      waves.set(id, null);
      return null;
    }
    if (visiting.has(id)) {
      waves.set(id, null);
      return null;
    }
    visiting.add(id);
    let max = 0;
    let blocked = false;
    for (const dep of facts.dependsOn) {
      if (!factsById.has(dep)) continue; // external deps do not contribute to the wave
      const depFacts = factsById.get(dep);
      if (depFacts === undefined || depFacts.packageError !== null) {
        blocked = true;
        continue;
      }
      const depWave = compute(dep, visiting);
      if (depWave === null) {
        blocked = true;
        continue;
      }
      if (depWave > max) max = depWave;
    }
    visiting.delete(id);
    if (blocked) {
      waves.set(id, null);
      return null;
    }
    const wave = max + 1;
    waves.set(id, wave);
    return wave;
  };

  for (const id of ids) compute(id, new Set<string>());
  return { waves, cycleMembers };
}

interface ActiveSignalSource {
  source: 'agent_runs' | 'active_marker' | 'sched_claim';
  startedAt: string | null;
  sessionRef: string | null;
}

interface OpenAttemptInfo {
  taskId: string;
  runId: string;
  attempt: number;
  startedAt: string | null;
  sessionRef: string | null;
}

function collectOpenAttempts(
  files: ProgressTextFile[],
  diagnostics: ProgressDiagnostic[],
): { counts: Map<string, number>; latest: Map<string, ActiveSignalSource> } {
  const counts = new Map<string, number>();
  const latest = new Map<string, ActiveSignalSource>();
  const ended = new Set<string>();
  const open = new Map<string, OpenAttemptInfo>();
  let reportedUnreadable = false;
  let invalidTotal = 0;
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    if (file === undefined || !file.exists) continue;
    if (file.error !== undefined) {
      if (!reportedUnreadable) {
        diagnostics.push({
          code: 'agent_runs_unreadable',
          message: 'The optional dispatch ledger could not be read; open attempts are unknown.',
          path: 'docs/engineering/evidence/agent-runs.jsonl',
        });
        reportedUnreadable = true;
      }
      continue;
    }
    const parsed = parseAgentRunLedgerText(file.text ?? '');
    invalidTotal += parsed.invalid;
    for (const record of parsed.records) {
      ended.add(record.taskId + '\u0000' + record.runId + '\u0000' + String(record.attempt));
    }
    for (const attempt of parsed.openAttempts) {
      const key = attempt.taskId + '\u0000' + attempt.runId + '\u0000' + String(attempt.attempt);
      if (open.has(key)) continue;
      open.set(key, {
        taskId: attempt.taskId,
        runId: attempt.runId,
        attempt: attempt.attempt,
        startedAt: attempt.startedAt ?? attempt.queuedAt ?? null,
        sessionRef: attempt.sessionRef ?? null,
      });
    }
  }
  if (invalidTotal > 0) {
    diagnostics.push({
      code: 'agent_runs_invalid_lines',
      message: invalidTotal + ' invalid dispatch-ledger line(s) were ignored; valid rows still count.',
    });
  }
  const sortedOpen = [...open.entries()].sort((a, b) => compareStrings(a[0], b[0]));
  for (const [key, attempt] of sortedOpen) {
    if (ended.has(key)) continue;
    counts.set(attempt.taskId, (counts.get(attempt.taskId) ?? 0) + 1);
    const existing = latest.get(attempt.taskId);
    if (existing === undefined) {
      latest.set(attempt.taskId, { source: 'agent_runs', startedAt: attempt.startedAt, sessionRef: attempt.sessionRef });
      continue;
    }
    const prev = existing.startedAt ?? '';
    const cur = attempt.startedAt ?? '';
    if (cur > prev) latest.set(attempt.taskId, { source: 'agent_runs', startedAt: attempt.startedAt, sessionRef: attempt.sessionRef });
  }
  return { counts, latest };
}

function collectActiveMarkerSignals(
  input: ProgressProjectInput,
  diagnostics: ProgressDiagnostic[],
): Map<string, ActiveSignalSource> {
  const result = new Map<string, ActiveSignalSource>();
  const file = input.activeRuns;
  if (file === undefined || !file.exists) return result;
  if (file.error !== undefined) {
    diagnostics.push({
      code: 'active_runs_unreadable',
      message: 'The optional active-runs marker ledger could not be read; explicit markers are ignored.',
    });
    return result;
  }
  const observedAt = input.observedAt ?? null;
  const projection = parseActiveRunsLedgerText(file.text ?? '', observedAt);
  if (projection.invalid > 0) {
    diagnostics.push({
      code: 'active_runs_invalid_lines',
      message: projection.invalid + ' invalid active-runs line(s) were ignored; valid rows still count.',
    });
  }
  for (const entry of projection.expired) {
    diagnostics.push({
      code: 'active_run_expired',
      message: 'Active run marker for task ' + entry.taskId + ' expired at ' + entry.expiresAt + '; not counted as in_progress.',
    });
  }
  const sorted = [...projection.active].sort((a, b) => {
    if (a.taskId !== b.taskId) return compareStrings(a.taskId, b.taskId);
    if (a.startedAt !== b.startedAt) return a.startedAt < b.startedAt ? 1 : -1;
    return compareStrings(a.runId, b.runId);
  });
  for (const entry of sorted) {
    if (result.has(entry.taskId)) continue;
    result.set(entry.taskId, { source: 'active_marker', startedAt: entry.startedAt, sessionRef: entry.sessionRef });
  }
  return result;
}

interface SchedClaimInfo {
  taskId: string;
  claimId: string;
  startedAt: string;
  leaseExpiresAt: string;
}

function parseSchedClaim(path: string, file: ProgressTextFile, diagnostics: ProgressDiagnostic[]): SchedClaimInfo | null {
  if (!file.exists) return null;
  if (file.error !== undefined) {
    diagnostics.push({
      code: 'sched_claim_invalid',
      message: 'A scheduler claim file could not be read or decoded and was ignored.',
      path,
    });
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(file.text ?? '');
  } catch {
    diagnostics.push({
      code: 'sched_claim_invalid',
      message: 'A scheduler claim file is not valid JSON and was ignored.',
      path,
    });
    return null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    diagnostics.push({ code: 'sched_claim_invalid', message: 'A scheduler claim file is not an object and was ignored.', path });
    return null;
  }
  const record = parsed as Record<string, unknown>;
  const okSchema = record.schemaVersion === 1;
  const okText = ['claimId', 'taskId', 'acquiredAt', 'leaseExpiresAt'].every(
    (field) => typeof record[field] === 'string' && (record[field] as string).trim() !== '',
  );
  const okDates = typeof record.acquiredAt === 'string' && typeof record.leaseExpiresAt === 'string'
    && !Number.isNaN(Date.parse(record.acquiredAt)) && !Number.isNaN(Date.parse(record.leaseExpiresAt));
  if (!okSchema || !okText || !okDates) {
    diagnostics.push({
      code: 'sched_claim_invalid',
      message: 'A scheduler claim file does not satisfy the claim schema and was ignored.',
      path,
    });
    return null;
  }
  return {
    taskId: record.taskId as string,
    claimId: record.claimId as string,
    startedAt: record.acquiredAt as string,
    leaseExpiresAt: record.leaseExpiresAt as string,
  };
}

function collectSchedClaimSignals(
  input: ProgressProjectInput,
  diagnostics: ProgressDiagnostic[],
): Map<string, ActiveSignalSource> {
  const result = new Map<string, ActiveSignalSource>();
  const observedAt = input.observedAt ?? null;
  const observedMs = observedAt !== null && !Number.isNaN(Date.parse(observedAt)) ? Date.parse(observedAt) : null;
  const claims = input.schedClaims ?? [];
  for (const item of claims) {
    const claim = parseSchedClaim(item.path, item.file, diagnostics);
    if (claim === null) continue;
    if (observedMs !== null && Date.parse(claim.leaseExpiresAt) <= observedMs) {
      diagnostics.push({
        code: 'sched_claim_expired',
        message: 'Scheduler claim for task ' + claim.taskId + ' expired at ' + claim.leaseExpiresAt + '; not counted as in_progress.',
      });
      continue;
    }
    if (result.has(claim.taskId)) continue;
    result.set(claim.taskId, { source: 'sched_claim', startedAt: claim.startedAt, sessionRef: claim.claimId });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Main projection
// ---------------------------------------------------------------------------

function normalizePlan(plan: ProgressPlan): ProgressPlan {
  return {
    state: plan.state,
    source: plan.source,
    taskIds: plan.state === 'known' ? [...new Set(plan.taskIds)] : [],
    planPath: plan.planPath,
    planDate: plan.planDate,
    reason: plan.reason,
    candidates: [...(plan.candidates ?? [])],
  };
}

function emptyCompletionRate(reason: string): ProgressCompletionRate {
  return { state: 'unknown', value: null, percent: null, numerator: null, denominator: null, reason };
}

export function projectProgress(input: ProgressProjectInput): ProgressReport {
  const diagnostics: ProgressDiagnostic[] = [...(input.initialDiagnostics ?? [])];
  const plan = normalizePlan(input.plan);
  if (!input.reviewDirectoryPresent) {
    diagnostics.push({
      code: 'review_dir_missing',
      message: 'docs/engineering/review is missing; review facts are reported as unknown.',
      path: 'docs/engineering/review',
    });
  }
  const planIds = new Set(plan.taskIds);
  const planKnown = plan.state === 'known';

  // Reviews (审查-*.md) drive passRate/recent/state; other decided review-dir documents
  // (e.g. *-DECISION-*.md) are only evidence for adoption Rules B/C.
  const reviewRecords = input.reviews
    .map((review) => parseReviewFile(review, planKnown, planIds))
    .sort((a, b) => compareStrings(a.path, b.path));
  const decisionRecords = (input.decisionDocs ?? [])
    .map((review) => parseReviewFile(review, planKnown, planIds))
    .sort((a, b) => compareStrings(a.path, b.path));
  const rawTextByPath = new Map<string, string>();
  for (const record of reviewRecords) rawTextByPath.set(record.path, record.rawText);
  for (const record of decisionRecords) rawTextByPath.set(record.path, record.rawText);
  const scannedReviewFiles = reviewRecords.length;
  const scopedKnown = input.reviewScope === 'all' || planKnown;
  const scopedReviews = scopedKnown
    ? reviewRecords.filter((review) => input.reviewScope === 'all' || review.inPlanScope)
    : [];
  const passRate = buildPassRate({
    reviews: reviewRecords,
    reviewDirectoryPresent: input.reviewDirectoryPresent,
    planKnown,
    scope: input.reviewScope,
  });
  const recentBase = [...scopedReviews].sort(compareReviewRecent).slice(0, input.reviewLimit);

  // Dispatch-ledger open attempts (in-repo + PF-EFF-04 external), explicit active
  // markers and optional scheduler claims are all read-only observations.
  const ledgerFiles: ProgressTextFile[] = [input.agentRuns];
  if (input.externalAgentRuns !== undefined) ledgerFiles.push(input.externalAgentRuns);
  const openAttempts = collectOpenAttempts(ledgerFiles, diagnostics);
  const openAttemptsByTask = openAttempts.counts;
  const activeMarkerSignals = collectActiveMarkerSignals(input, diagnostics);
  const schedClaimSignals = collectSchedClaimSignals(input, diagnostics);
  const activeSignals = new Map<string, ActiveSignalSource>();
  for (const [taskId, signal] of openAttempts.latest) activeSignals.set(taskId, signal);
  for (const [taskId, signal] of activeMarkerSignals) if (!activeSignals.has(taskId)) activeSignals.set(taskId, signal);
  for (const [taskId, signal] of schedClaimSignals) if (!activeSignals.has(taskId)) activeSignals.set(taskId, signal);

  // Task facts: package + receipt + direct review evidence
  const factsList: TaskFacts[] = plan.taskIds.map((id, index) => ({
    id,
    index,
    title: id,
    role: null,
    isAuditorRole: false,
    isBuilderRole: false,
    dependsOn: [],
    packageError: 'task_package_missing',
    receiptPath: 'docs/engineering/tasks/交付-' + id + '.md',
    receiptExists: false,
    receiptStatus: null,
    receiptKind: null,
    auditConclusion: null,
    receiptDate: null,
    receiptError: null,
    direct: emptyDirect(),
    openAttemptCount: openAttemptsByTask.get(id) ?? 0,
    wave: null,
    cycleMember: false,
  }));
  const factsById = new Map<string, TaskFacts>();
  for (let index = 0; index < plan.taskIds.length; index += 1) {
    const id = plan.taskIds[index] as string;
    factsList[index] = buildTaskFacts(
      id,
      index,
      input,
      reviewRecords,
      openAttemptsByTask,
      null,
      false,
    );
    factsById.set(id, factsList[index] as TaskFacts);
  }
  const { waves, cycleMembers } = computeWaves(plan.taskIds, factsById);
  for (const facts of factsList) {
    facts.wave = waves.get(facts.id) ?? null;
    facts.cycleMember = cycleMembers.has(facts.id);
  }

  // External dependency resolution (a dep outside the plan is satisfied only when the
  // repository shows an accepted direct lead review or a valid non-rejected receipt).
  const externalResolution = new Map<string, boolean>();
  const externalIdSeen = new Set<string>();
  for (const facts of factsList) {
    for (const dep of facts.dependsOn) {
      if (!factsById.has(dep)) externalIdSeen.add(dep);
    }
  }
  for (const dep of externalIdSeen) {
    let resolved = directAcceptedFor(reviewRecords, dep);
    if (!resolved) {
      const receipt = input.receipts[dep];
      if (receipt !== undefined && receipt.exists && receipt.error === undefined) {
        const outcome = parseReceiptText(receipt.text ?? '', 'docs/engineering/tasks/交付-' + dep + '.md');
        if (outcome.ok) resolved = outcome.info.kind === 'delivery' || outcome.info.kind === 'audit';
      }
    }
    externalResolution.set(dep, resolved);
  }
  const unresolvedExternal = new Set<string>();
  for (const facts of factsList) {
    for (const dep of facts.dependsOn) {
      if (!factsById.has(dep) && externalResolution.get(dep) !== true) unresolvedExternal.add(facts.id);
    }
  }

  // Pre-compute events and the state decision that does not depend on upstream states.
  const slots = new Map<string, ParsedTaskSlot>();
  for (const facts of factsList) {
    let slot: ParsedTaskSlot['slot'];
    if (facts.packageError !== null) {
      slot = { kind: 'state', state: 'unknown', reason: facts.packageError, basis: null, coveredBy: null, awaitingLeadAdoption: false };
    } else if (facts.receiptError !== null) {
      slot = { kind: 'state', state: 'unknown', reason: facts.receiptError, basis: null, coveredBy: null, awaitingLeadAdoption: false };
    } else if (facts.direct.conflictPaths !== null) {
      slot = { kind: 'state', state: 'unknown', reason: 'same_day_review_conflict', basis: null, coveredBy: null, awaitingLeadAdoption: false };
    } else if (facts.direct.undatedAmbiguity) {
      slot = { kind: 'state', state: 'unknown', reason: 'undated_review_ambiguity', basis: null, coveredBy: null, awaitingLeadAdoption: false };
    } else if (facts.wave === null) {
      slot = {
        kind: 'state',
        state: 'unknown',
        reason: facts.cycleMember ? 'dependency_cycle' : 'dependency_unresolved',
        basis: null,
        coveredBy: null,
        awaitingLeadAdoption: false,
      };
    } else if (unresolvedExternal.has(facts.id)) {
      slot = { kind: 'state', state: 'unknown', reason: 'external_dependency_unresolved', basis: null, coveredBy: null, awaitingLeadAdoption: false };
    } else {
      slot = { kind: 'needs-readiness' };
    }
    slots.set(facts.id, { facts, slot, events: buildEvents(facts, factsList) });
  }

  // Tasks not yet decided: select the latest effective verdict event.
  for (const facts of factsList) {
    const entry = slots.get(facts.id);
    if (entry === undefined || entry.slot.kind !== 'needs-readiness') continue;
    const picked = pickEvent(entry.events);
    if (picked.kind === 'conflict') {
      entry.slot = { kind: 'state', state: 'unknown', reason: 'same_day_signal_conflict', basis: null, coveredBy: null, awaitingLeadAdoption: false };
      continue;
    }
    if (picked.kind === 'picked') {
      const event = picked.event;
      if (event.outcome === 'accepted') {
        if (event.source === 'direct_review') {
          if (facts.receiptKind === null) {
            entry.slot = { kind: 'state', state: 'unknown', reason: 'accepted_without_receipt', basis: null, coveredBy: null, awaitingLeadAdoption: false };
          } else {
            entry.slot = { kind: 'state', state: 'completed', reason: null, basis: 'direct_review', coveredBy: null, awaitingLeadAdoption: false };
          }
        } else if (event.source === 'covering_audit_review') {
          entry.slot = { kind: 'state', state: 'completed', reason: null, basis: 'covering_audit_adopted', coveredBy: event.by, awaitingLeadAdoption: false };
        }
      } else if (event.outcome === 'changes_requested') {
        entry.slot = {
          kind: 'state',
          state: 'changes_requested',
          reason: event.source === 'direct_review'
            ? 'direct_review_changes_requested'
            : event.source === 'covering_audit_review'
              ? 'covering_audit_changes_requested'
              : 'audit_conclusion_changes_requested',
          basis: null,
          coveredBy: event.by,
          awaitingLeadAdoption: false,
        };
      } else if (event.outcome === 'blocked') {
        entry.slot = {
          kind: 'state',
          state: 'blocked',
          reason: event.source === 'direct_review'
            ? 'direct_review_blocked'
            : event.source === 'covering_audit_review'
              ? 'covering_audit_blocked'
              : 'audit_conclusion_blocked',
          basis: null,
          coveredBy: event.by,
          awaitingLeadAdoption: false,
        };
      }
    }
    if (entry.slot.kind !== 'needs-readiness') continue;

    // No decisive verdict event: receipt-based in_review, audit reverse alignment, or readiness.
    if (facts.receiptKind === 'delivery') {
      entry.slot = {
        kind: 'state',
        state: 'in_review',
        reason: 'awaiting_lead_adoption',
        basis: null,
        coveredBy: null,
        awaitingLeadAdoption: true,
      };
      continue;
    }
    if (facts.receiptKind === 'audit') {
      let reverse = false;
      if (facts.isAuditorRole && facts.dependsOn.length > 0 && facts.auditConclusion !== null) {
        const outcome = auditConclusionOutcome(facts.auditConclusion);
        if (outcome === 'accepted') {
          reverse = facts.dependsOn.every((dep) => directAcceptedFor(reviewRecords, dep));
        }
      }
      if (reverse) {
        entry.slot = { kind: 'state', state: 'completed', reason: null, basis: 'targets_lead_reviewed', coveredBy: null, awaitingLeadAdoption: false };
      } else {
        entry.slot = {
          kind: 'state',
          state: 'in_review',
          reason: 'audit_awaiting_lead_adoption',
          basis: null,
          coveredBy: null,
          awaitingLeadAdoption: true,
        };
      }
      continue;
    }
    const suppressedByArtifact = facts.receiptExists
      || reviewRecords.some((review) => review.subjectId === facts.id);
    const signal = suppressedByArtifact ? undefined : activeSignals.get(facts.id);
    if (signal !== undefined) {
      const reason = signal.source === 'agent_runs'
        ? 'open_agent_run_attempt'
        : signal.source === 'active_marker'
          ? 'active_run_marker'
          : 'sched_claim_lease';
      entry.slot = { kind: 'state', state: 'in_progress', reason, basis: null, coveredBy: null, awaitingLeadAdoption: false };
    }
  }

  // Readiness is evaluated in wave order so upstream states are known first.
  const orderedByWave = [...factsList].sort((a, b) => {
    const aw = a.wave ?? Number.MAX_SAFE_INTEGER;
    const bw = b.wave ?? Number.MAX_SAFE_INTEGER;
    if (aw !== bw) return aw - bw;
    return a.index - b.index;
  });
  const finalStates = new Map<string, ProgressTaskStatus>();
  for (const facts of factsList) {
    const entry = slots.get(facts.id);
    if (entry !== undefined && entry.slot.kind === 'state') finalStates.set(facts.id, entry.slot.state);
  }
  for (const facts of orderedByWave) {
    const entry = slots.get(facts.id);
    if (entry === undefined || entry.slot.kind !== 'needs-readiness') continue;
    let waiting = false;
    let upstreamAwaiting = false;
    const waitingOn: string[] = [];
    for (const dep of facts.dependsOn) {
      if (!factsById.has(dep)) continue; // external deps were already proven satisfied
      const depFacts = factsById.get(dep) as TaskFacts;
      const depState = finalStates.get(dep) ?? 'unknown';
      let satisfied = false;
      if (depFacts.isAuditorRole) satisfied = depState === 'completed';
      else if (depFacts.isBuilderRole) satisfied = depState === 'completed' || depState === 'in_review';
      else satisfied = depState === 'completed';
      if (satisfied) {
        if (depFacts.isBuilderRole && depState === 'in_review') upstreamAwaiting = true;
      } else {
        waiting = true;
        waitingOn.push(dep);
      }
    }
    if (waiting) {
      entry.slot = { kind: 'state', state: 'pending', reason: 'waiting_on_dependencies', basis: null, coveredBy: null, awaitingLeadAdoption: false };
      entry.waitingOn = waitingOn;
    } else {
      entry.slot = { kind: 'state', state: 'ready', reason: null, basis: null, coveredBy: null, awaitingLeadAdoption: false };
      entry.upstreamAwaiting = upstreamAwaiting;
    }
    finalStates.set(facts.id, entry.slot.state);
  }

  // Build task projections.
  const tasks: ProgressTaskProjection[] = factsList.map((facts) => {
    const entry = slots.get(facts.id) as ParsedTaskSlot;
    const slot = entry.slot as Extract<ParsedTaskSlot['slot'], { kind: 'state' }>;
    const activeSignal = slot.state === 'in_progress' ? activeSignals.get(facts.id) : undefined;
    return {
      id: facts.id,
      title: facts.title,
      displayTitle: formatDisplayTitle(facts.title, facts.id),
      role: facts.role,
      status: slot.state,
      wave: facts.wave,
      dependsOn: facts.dependsOn,
      receiptPath: facts.receiptExists ? facts.receiptPath : null,
      receiptStatus: facts.receiptStatus,
      receiptDate: facts.receiptDate,
      auditConclusion: facts.auditConclusion,
      reviewPath: facts.direct.decision?.path ?? null,
      reviewStatus: facts.direct.decision?.status ?? null,
      reviewDate: facts.direct.decision?.date ?? null,
      completionBasis: slot.basis,
      coveredBy: slot.coveredBy,
      reason: slot.reason,
      awaitingLeadAdoption: slot.awaitingLeadAdoption,
      upstreamAwaitingAdoption: entry.upstreamAwaiting === true,
      waitingOn: entry.waitingOn ?? [],
      openAttemptCount: facts.openAttemptCount,
      activeRunSource: activeSignal?.source ?? null,
      activeRunStartedAt: activeSignal?.startedAt ?? null,
      activeRunSessionRef: activeSignal?.sessionRef ?? null,
    };
  });
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const enrichReview = (record: ParsedReview): ProgressReviewRecord => {
    const pkg = taskPackageInfo(input, record.subjectId);
    let title: string | null = pkg !== null && pkg.title.trim() !== '' ? pkg.title.trim() : null;
    if (title === null) title = reviewTitleFromFrontmatter(record.frontMatterTitle, record.subjectId);
    return {
      path: record.path,
      fileName: record.fileName,
      subjectId: record.subjectId,
      date: record.date,
      dateSource: record.dateSource,
      status: record.status,
      verdict: record.verdict,
      reason: record.reason,
      inPlanScope: record.inPlanScope,
      title,
      displayTitle: formatDisplayTitle(title ?? record.subjectId, record.subjectId),
      role: pkg !== null ? pkg.role : null,
      taskStatus: taskById.get(record.subjectId)?.status ?? null,
    };
  };
  const recent: ProgressReviewRecord[] = recentBase.map(enrichReview);
  const planIndex = new Map<string, number>();
  plan.taskIds.forEach((id, index) => planIndex.set(id, index));

  // Waves summary
  const waveMap = new Map<number, ProgressTaskProjection[]>();
  for (const task of tasks) {
    if (task.wave === null) continue;
    const list = waveMap.get(task.wave);
    if (list === undefined) waveMap.set(task.wave, [task]);
    else list.push(task);
  }
  const wavesOut: ProgressWave[] = [...waveMap.keys()].sort((a, b) => a - b).map((wave) => {
    const list = waveMap.get(wave) as ProgressTaskProjection[];
    return {
      wave,
      taskIds: list.map((task) => task.id),
      parallel: list.length > 1,
      completedCount: list.filter((task) => task.status === 'completed').length,
      totalCount: list.length,
    };
  });

  const stateRank: Readonly<Record<ProgressTaskStatus, number>> = {
    changes_requested: 0,
    blocked: 1,
    in_progress: 2,
    in_review: 3,
    completed: 4,
    ready: 5,
    pending: 6,
    unknown: 7,
  };
  const currentStates = new Set<ProgressTaskStatus>(['changes_requested', 'blocked', 'in_progress', 'in_review']);
  const roleRank = (task: ProgressTaskProjection): number => (task.role === 'auditor' || task.role === 'reviewer' ? 0 : 1);
  const current = tasks
    .filter((task) => currentStates.has(task.status))
    .sort((a, b) => {
      const sr = stateRank[a.status] - stateRank[b.status];
      if (sr !== 0) return sr;
      const rr = roleRank(a) - roleRank(b);
      if (rr !== 0) return rr;
      return (planIndex.get(a.id) ?? 0) - (planIndex.get(b.id) ?? 0);
    });
  const next = tasks
    .filter((task) => task.status === 'ready')
    .sort((a, b) => {
      const aw = a.wave ?? Number.MAX_SAFE_INTEGER;
      const bw = b.wave ?? Number.MAX_SAFE_INTEGER;
      if (aw !== bw) return aw - bw;
      return (planIndex.get(a.id) ?? 0) - (planIndex.get(b.id) ?? 0);
    });
  const nextParallel = next.length > 1;
  let upcoming: ProgressTaskProjection[] = [];
  if (next.length === 0) {
    const pending = tasks.filter((task) => task.status === 'pending');
    if (pending.length > 0) {
      let minWave = Number.MAX_SAFE_INTEGER;
      for (const task of pending) {
        if (task.wave !== null && task.wave < minWave) minWave = task.wave;
      }
      upcoming = pending
        .filter((task) => task.wave === minWave)
        .sort((a, b) => (planIndex.get(a.id) ?? 0) - (planIndex.get(b.id) ?? 0));
    }
  }

  // Summary
  const countState = (state: ProgressTaskStatus): number => tasks.filter((task) => task.status === state).length;
  const plannedCount = planKnown ? plan.taskIds.length : null;
  const completedCount = planKnown ? countState('completed') : null;
  let completionRate: ProgressCompletionRate;
  if (plannedCount === null) {
    completionRate = emptyCompletionRate('plan_unknown');
  } else if (plannedCount === 0) {
    completionRate = { state: 'unknown', value: null, percent: null, numerator: 0, denominator: 0, reason: 'no_planned_tasks' };
  } else {
    const completed = completedCount ?? 0;
    const value = completed / plannedCount;
    const unknownCount = countState('unknown');
    completionRate = {
      state: unknownCount > 0 ? 'partial' : 'known',
      value,
      percent: Math.round(value * 1000) / 10,
      numerator: completed,
      denominator: plannedCount,
      reason: unknownCount > 0 ? 'unknown_tasks_present' : null,
    };
  }
  const summary: ProgressSummary = {
    plannedCount,
    completedCount,
    inReviewCount: countState('in_review'),
    inProgressCount: countState('in_progress'),
    readyCount: countState('ready'),
    pendingCount: countState('pending'),
    changesRequestedCount: countState('changes_requested'),
    blockedCount: countState('blocked'),
    unknownCount: countState('unknown'),
    completionRate,
    nextParallel,
  };

  // Unadopted independent audit receipts: strict, verifiable lead adoption Rules A/B/C.
  const docDateOk = (docDate: string | null, receiptDate: string | null): boolean =>
    docDate === null || receiptDate === null || docDate >= receiptDate;
  const bodyMentionsTask = (rawText: string, taskId: string): boolean => {
    const body = markdownLinesOutsideFences(rawText).join('\n');
    if (body.includes('交付-' + taskId + '.md')) return true;
    try {
      return new RegExp('(?<![A-Za-z0-9_-])' + escapeRegExp(taskId) + '(?![A-Za-z0-9_-])').test(body);
    } catch {
      return false;
    }
  };
  const hasDirectAcceptedDecision = (dep: string, receiptDate: string | null): boolean => {
    for (const doc of reviewRecords) {
      if (doc.subjectId === dep && isAcceptedReviewStatus(doc.status) && docDateOk(doc.date, receiptDate)) return true;
    }
    for (const doc of decisionRecords) {
      if (!isAcceptedReviewStatus(doc.status) || !docDateOk(doc.date, receiptDate)) continue;
      if (doc.fileName.startsWith(dep + '-DECISION-') && doc.fileName.endsWith('.md')) return true;
      if (doc.fileName.startsWith('审查-' + dep + '-')) return true;
    }
    return false;
  };
  const isAdoptedAuditReceipt = (
    taskId: string,
    receiptDate: string | null,
    auditConclusion: string | null,
  ): boolean => {
    // Rule A: a decided direct 审查-<taskId>-*.md (accepted/changes_requested/blocked).
    for (const doc of reviewRecords) {
      if (doc.subjectId === taskId && isDecidedReviewStatus(doc.status) && docDateOk(doc.date, receiptDate)) return true;
    }
    // Rule B: a decided review-directory document whose body (outside fences) names
    // the audit receipt file or the full task-id token.
    for (const doc of [...reviewRecords, ...decisionRecords]) {
      if (!isDecidedReviewStatus(doc.status) || !docDateOk(doc.date, receiptDate)) continue;
      if (bodyMentionsTask(rawTextByPath.get(doc.path) ?? '', taskId)) return true;
    }
    // Rule C: an accepted audit receipt whose every depends_on_steps target already
    // has a direct lead-accepted review or decision document.
    if (auditConclusion === 'ACCEPTED' || auditConclusion === 'ACCEPTED_WITH_LIMITATION') {
      const pkg = taskPackageInfo(input, taskId);
      if (
        pkg !== null
        && (pkg.role === 'auditor' || pkg.role === 'reviewer')
        && pkg.dependsOn.length > 0
        && pkg.dependsOn.every((dep) => hasDirectAcceptedDecision(dep, receiptDate))
      ) {
        return true;
      }
    }
    return false;
  };
  const unadoptedAll: ProgressUnadoptedAuditReceipt[] = [];
  if (scopedKnown) {
    const candidateIds = input.reviewScope === 'all' ? [...new Set([...Object.keys(input.receipts), ...plan.taskIds])] : plan.taskIds;
    const seen = new Set<string>();
    for (const taskId of candidateIds) {
      if (seen.has(taskId)) continue;
      seen.add(taskId);
      const file = input.receipts[taskId];
      if (file === undefined || !file.exists || file.error !== undefined) continue;
      const receiptPath = 'docs/engineering/tasks/交付-' + taskId + '.md';
      const outcome = parseReceiptText(file.text ?? '', receiptPath);
      if (!outcome.ok || outcome.info.status !== 'AUDITED') continue;
      if (isAdoptedAuditReceipt(taskId, outcome.info.date, outcome.info.auditConclusion)) continue;
      const pkg = taskPackageInfo(input, taskId);
      const title: string | null = pkg !== null && pkg.title.trim() !== '' ? pkg.title.trim() : outcome.info.title;
      unadoptedAll.push({
        taskId,
        receiptPath,
        auditConclusion: outcome.info.auditConclusion,
        awaitingLeadAdoption: true,
        date: outcome.info.date,
        dateSource: outcome.info.dateSource,
        title,
        displayTitle: formatDisplayTitle(title ?? taskId, taskId),
        role: pkg !== null ? pkg.role : null,
        inPlanScope: planKnown && planIds.has(taskId),
      });
    }
    unadoptedAll.sort((a, b) => {
      if (a.date !== null && b.date !== null) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return compareStrings(a.taskId, b.taskId);
      }
      if (a.date !== null) return -1;
      if (b.date !== null) return 1;
      return compareStrings(a.taskId, b.taskId);
    });
  }
  const unadoptedTotalCount = unadoptedAll.length;
  const unadoptedAuditReceipts = unadoptedAll.slice(0, input.reviewLimit);
  const unadoptedOrderNote = 'unadoptedAuditReceipts is ordered by provable date descending, then taskId ascending for the same date; undated receipts come last. Filesystem mtime is never used.';

  return {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    ok: true,
    command: PROGRESS_COMMAND,
    boundary: PROGRESS_BOUNDARY,
    asOf: input.asOf,
    plan,
    tasks,
    waves: wavesOut,
    current,
    next,
    nextParallel,
    upcoming,
    summary,
    reviews: {
      scope: input.reviewScope,
      scoped: scopedKnown,
      totalReviewFiles: scopedReviews.length,
      scannedReviewFiles,
      recent,
      unadoptedAuditReceipts,
      unadoptedTotalCount,
      unadoptedOrderNote,
      passRate,
      sameDateOrderNote:
        'reviews.recent is ordered by provable date descending, then POSIX path ascending for the same date; undated files come last. Filesystem mtime is never used.',
    },
    diagnostics,
  };
}

// ---------------------------------------------------------------------------
// Human-readable rendering
// ---------------------------------------------------------------------------

function formatPercent(percent: number | null): string {
  if (percent === null) return 'n/a';
  return percent.toFixed(1) + '%';
}

export function renderProgressText(report: ProgressReport): string {
  const lines: string[] = [];
  lines.push('flow progress · read-only progress projection');
  lines.push('asOf: ' + report.asOf);
  if (report.plan.state === 'known') {
    lines.push('plan: known (' + report.plan.source + ')' + (report.plan.planPath === null ? '' : ' ' + report.plan.planPath));
  } else {
    lines.push('plan: unknown (' + report.plan.source + ') reason=' + (report.plan.reason ?? 'unknown'));
    if (report.plan.candidates.length > 0) {
      lines.push('plan candidates: ' + report.plan.candidates.join(', '));
    }
  }
  const summary = report.summary;
  if (summary.plannedCount !== null) {
    lines.push(
      'progress: ' + String(summary.completedCount) + '/' + String(summary.plannedCount) +
        ' completed (' + formatPercent(summary.completionRate.percent) + ', ' + summary.completionRate.state + ')',
    );
  } else {
    lines.push('progress: unknown (plan unknown)');
  }
  lines.push(
    'states: in_review=' + summary.inReviewCount + ' in_progress=' + summary.inProgressCount +
      ' ready=' + summary.readyCount + ' pending=' + summary.pendingCount +
      ' changes_requested=' + summary.changesRequestedCount + ' blocked=' + summary.blockedCount +
      ' unknown=' + summary.unknownCount,
  );
  if (report.waves.length > 0) {
    lines.push('waves:');
    for (const wave of report.waves) {
      lines.push(
        '  wave ' + String(wave.wave) + (wave.parallel ? ' (parallel)' : '') + ': ' +
          wave.taskIds.join(', ') + ' — completed ' + wave.completedCount + '/' + wave.totalCount,
      );
    }
  }
  if (report.current.length > 0) {
    lines.push('current:');
    for (const task of report.current) {
      lines.push(
        '  - [' + task.status + '] ' + task.id + ' (' + (task.role ?? 'role?') + ', wave ' +
          (task.wave === null ? '?' : String(task.wave)) + ')' + (task.reason === null ? '' : ' — ' + task.reason),
      );
    }
  } else {
    lines.push('current: []');
  }
  if (report.next.length > 0) {
    lines.push(
      'next' + (report.nextParallel ? ' (parallel)' : '') + ': ' + report.next.map((task) => task.id).join(', '),
    );
  } else {
    lines.push('next: []');
  }
  if (report.upcoming.length > 0) {
    lines.push('upcoming:');
    for (const task of report.upcoming) {
      lines.push('  - ' + task.id + ' waitingOn=' + (task.waitingOn.length === 0 ? '-' : task.waitingOn.join(',')));
    }
  }
  const rate = report.reviews.passRate;
  lines.push(
    'reviews: ' + String(rate.numerator) + '/' + String(rate.denominator) + ' (' + rate.state + ', ' +
      (rate.percent === null ? 'n/a' : String(rate.percent) + '%') + ')' + (rate.reason === null ? '' : ' reason=' + rate.reason),
  );
  for (const review of report.reviews.recent) {
    lines.push(
      '  - ' + (review.date ?? 'undated') + ' ' + review.verdict + ' ' + review.path + ' [' + review.subjectId + ']',
    );
  }
  if (report.reviews.unadoptedAuditReceipts.length > 0) {
    lines.push('unadopted audit receipts: ' + report.reviews.unadoptedAuditReceipts.map((entry) => entry.taskId).join(', '));
  }
  if (report.diagnostics.length > 0) {
    lines.push('diagnostics:');
    for (const diagnostic of report.diagnostics) {
      lines.push('  - ' + diagnostic.code + ': ' + diagnostic.message);
    }
  }
  return lines.join('\n');
}
