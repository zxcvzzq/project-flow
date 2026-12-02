/**
 * Pure handoff functions: unverified-item scanning, gate-report fact extraction
 * and Markdown rendering. No file IO, git, printing or exits; the command layer
 * supplies every fact.
 *
 * Constraint: `handoff` writes facts only, never judgements or next-step advice.
 */

import { parseFrontMatter } from './frontmatter.ts';
import { firstSubstantiveLine } from './receipt.ts';
import type { ReviewSectionFact } from './receipt.ts';
import { findSection, hasSubstantiveContent, splitSections } from './sections.ts';

/** Written for both config values when `.flow.json` cannot be read; never fails, never guesses. */
export const CONFIG_UNKNOWN = 'not configured';

export interface HandoffGateFailure {
  id: string;
  name: string;
}

export type HandoffGateStatus = 'present' | 'missing' | 'unreadable' | 'invalid';

/** Comparison of a report with the current code state; legacy reports without binding fields are unknown. */
export type HandoffGateApplicability = 'current' | 'stale' | 'unknown';

export interface HandoffGateFact {
  path: string;
  status: HandoffGateStatus;
  /** Present only when status=present. */
  ok?: boolean;
  stepCount?: number;
  failedSteps?: HandoffGateFailure[];
  /** status=present only: current / stale / unknown. */
  applicability?: HandoffGateApplicability;
  /** Full HEAD recorded in the report; null for legacy or non-git reports. */
  reportHead?: string | null;
  /** Worktree hash recorded in the report (excluding the report file); null for legacy or non-git reports. */
  reportWorktreeHash?: string | null;
  /** Report generation time; null for legacy reports. */
  ranAt?: string | null;
  /** Only when comparable: current full HEAD, for showing the short current SHA. */
  currentHead?: string | null;
  /** Only when comparable: whether the worktree hash differs from the current one. */
  worktreeChanged?: boolean;
}

/** Current code state from the command layer; both fields are required to compare. */
export interface HandoffGateComparison {
  head: string;
  worktreeHash: string;
}

export interface HandoffOriginFact {
  present: boolean;
  upstream: string | null;
  ahead: number | null;
  behind: number | null;
}

export interface HandoffConfigFact {
  project: string;
  kitVersion: string;
}

export interface HandoffUnverifiedItem {
  file: string;
  firstLine: string;
}

/** Facts from the `## 自决记录` and `## 需要人工复核` sections of delivery records (Markdown only, never JSON). */
export interface HandoffReviewFileFact {
  file: string;
  selfDecisions: ReviewSectionFact;
  reviewItems: ReviewSectionFact;
}

/**
 * Two-section summary for handoff Markdown: keep delivery records with at least
 * one present section; records with both sections missing/empty are counted in
 * `skipped` and reported in one closing line instead of being expanded.
 */
export interface HandoffReviewSummary {
  files: readonly HandoffReviewFileFact[];
  skipped: number;
}

/** Expand a record only when at least one section has substantive content (or an explicit "无"/"无新增" answer). */
export function hasReviewSectionContent(item: HandoffReviewFileFact): boolean {
  return item.selfDecisions.state === 'present' || item.reviewItems.state === 'present';
}

export interface HandoffFacts {
  /** Absolute project root. */
  dir: string;
  branch: string;
  head: string;
  lastCommit: string;
  dirtyCount: number;
  origin: HandoffOriginFact;
  config: HandoffConfigFact;
  gate: HandoffGateFact;
  unverified: HandoffUnverifiedItem[];
}

/**
 * Scan a Markdown file's unverified section (heading matched by containment).
 * Only the Chinese `未验证` protocol keyword is accepted; English aliases wait
 * for a separate protocol migration.
 * Missing section, or only blank lines/subheadings/placeholders → undefined.
 */
export function scanUnverifiedText(text: string): { firstLine: string } | undefined {
  let body = text;
  let bodyStartLine = 1;
  try {
    const frontMatter = parseFrontMatter(text);
    body = frontMatter.body;
    bodyStartLine = frontMatter.bodyStartLine;
  } catch {
    // Delivery records may have no front matter; fall back to the whole text so format issues never hide facts.
  }

  const section = findSection(splitSections(body, bodyStartLine), '未验证');
  if (section === undefined) return undefined;
  if (!hasSubstantiveContent(section.content)) return undefined;
  const firstLine = firstSubstantiveLine(section.content);
  return firstLine === undefined ? undefined : { firstLine };
}

/**
 * Parse the facts handoff needs from a gate report (`gate-latest.json`).
 * Bad format returns invalid instead of failing the command; the command layer
 * passes unreadable for read failures.
 *
 * Legacy reports (v1.0, no head/worktreeHash) still parse as present but have
 * applicability unknown: an unbound old result is never "currently passing".
 */
export function parseGateReportFact(
  text: string,
  path: string,
  current?: HandoffGateComparison,
): HandoffGateFact {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { path, status: 'invalid' };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { path, status: 'invalid' };
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.ok !== 'boolean' || !Array.isArray(record.steps)) {
    return { path, status: 'invalid' };
  }

  const failedSteps: HandoffGateFailure[] = [];
  for (const rawStep of record.steps) {
    if (rawStep === null || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
      return { path, status: 'invalid' };
    }
    const step = rawStep as Record<string, unknown>;
    if (typeof step.id !== 'string' || step.id.trim() === '') return { path, status: 'invalid' };
    if (typeof step.name !== 'string') return { path, status: 'invalid' };
    if (step.status === 'failed') failedSteps.push({ id: step.id, name: step.name });
  }

  const reportHead = presentString(record.head);
  const reportWorktreeHash = presentString(record.worktreeHash);
  const ranAt = presentString(record.ranAt);

  const fact: HandoffGateFact = {
    path,
    status: 'present',
    ok: record.ok,
    stepCount: record.steps.length,
    failedSteps,
    applicability: 'unknown',
    reportHead,
    reportWorktreeHash,
    ranAt,
  };

  if (reportHead !== null && reportWorktreeHash !== null && current !== undefined) {
    const worktreeChanged = current.worktreeHash !== reportWorktreeHash;
    fact.currentHead = current.head;
    fact.worktreeChanged = worktreeChanged;
    fact.applicability =
      current.head === reportHead && !worktreeChanged ? 'current' : 'stale';
  }
  return fact;
}

/** Optional report binding field: present only as a non-empty string; null when legacy reports omit it. */
function presentString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function renderOriginLine(origin: HandoffOriginFact): string {
  if (!origin.present) return '- origin: none';
  return '- origin: present';
}

function renderAheadBehind(origin: HandoffOriginFact): string {
  if (!origin.present) return '- ahead/behind: unavailable (no origin)';
  if (
    origin.upstream === null ||
    origin.ahead === null ||
    origin.behind === null
  ) {
    return '- ahead/behind: unavailable (branch has no upstream)';
  }
  return `- ahead/behind: ahead ${origin.ahead}, behind ${origin.behind} (${origin.upstream})`;
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

/** Applicability states the comparison only; it never tells the reader whether to ship. */
function renderApplicabilityLine(gate: HandoffGateFact): string {
  switch (gate.applicability) {
    case 'current':
      return '- applicability: current';
    case 'stale': {
      const reportHead = gate.reportHead ?? null;
      const currentHead = gate.currentHead ?? null;
      const headChanged =
        reportHead !== null && currentHead !== null && reportHead !== currentHead;
      const reasons: string[] = [];
      if (headChanged) {
        reasons.push(`report HEAD ${shortSha(reportHead)}, current ${shortSha(currentHead)}`);
      }
      if (gate.worktreeChanged === true) reasons.push('worktree changed');
      else if (headChanged) reasons.push('worktree unchanged');
      return `- applicability: stale (${reasons.join('; ')})`;
    }
    default:
      return gate.reportHead === null || gate.reportHead === undefined
        ? '- applicability: unknown (legacy report is not bound to HEAD)'
        : '- applicability: unknown (report is not bound to a full code state)';
  }
}

function renderGateLines(gate: HandoffGateFact): string[] {
  switch (gate.status) {
    case 'missing':
      return ['- no record'];
    case 'unreadable':
      return [`- no record (cannot read ${gate.path})`];
    case 'invalid':
      return [`- no record (cannot parse ${gate.path})`];
    case 'present': {
      const failed = gate.failedSteps ?? [];
      const failedText =
        failed.length === 0 ? 'none' : failed.map((step) => `${step.id} (${step.name})`).join(', ');
      return [
        `- result: ${gate.ok === true ? 'passed' : 'failed'}`,
        `- steps: ${gate.stepCount ?? 0}`,
        `- failed steps: ${failedText}`,
        `- report HEAD: ${
          gate.reportHead === null || gate.reportHead === undefined
            ? 'not recorded'
            : shortSha(gate.reportHead)
        }`,
        renderApplicabilityLine(gate),
      ];
    }
  }
}

function renderUnverifiedLines(items: readonly HandoffUnverifiedItem[]): string[] {
  if (items.length === 0) return ['- none'];
  return items.map((item) => `- ${item.file}: ${item.firstLine}`);
}

/** One section: list items, render "none" for an explicit no-op answer, and state empty/missing honestly. */
function renderReviewFactLines(label: string, fact: ReviewSectionFact): string[] {
  if (fact.state === 'missing') return [`  - ${label}: not provided`];
  if (fact.noChange) return [`  - ${label}: none`];
  if (fact.items.length === 0) return [`  - ${label}: (empty)`];
  return [`  - ${label}:`, ...fact.items.map((item) => `    - ${item}`)];
}

/** Body of `## Delivery self-decisions and review items`; never invents, missing sections read "not provided". */
function renderReviewSectionLines(review: HandoffReviewSummary): string[] {
  const lines: string[] = [];
  for (const item of review.files) {
    lines.push(`- ${item.file}`);
    lines.push(...renderReviewFactLines('Self-decisions', item.selfDecisions));
    lines.push(...renderReviewFactLines('Needs human review', item.reviewItems));
  }
  if (lines.length === 0 && review.skipped === 0) return ['- no delivery records'];
  if (review.skipped > 0) {
    lines.push(`- ${review.skipped} older delivery record(s) omitted: neither section provided`);
  }
  return lines;
}

/**
 * Render handoff Markdown: front matter + fact sections + two blank headings.
 * Fixed format, no clock time; identical facts render byte-identically.
 *
 * `review` affects Markdown only (`## Delivery self-decisions and review items`)
 * and never enters `HandoffFacts`, so `handoff --json` and exit codes are unchanged.
 */
export function renderHandoffMarkdown(
  facts: HandoffFacts,
  review: HandoffReviewSummary = { files: [], skipped: 0 },
): string {
  const lines = [
    '---',
    'title: Handoff',
    'doc_type: handoff',
    'status: DRAFT',
    '---',
    '',
    '# Handoff',
    '',
    '## Repository facts',
    '',
    `- directory: ${facts.dir}`,
    `- branch: ${facts.branch}`,
    `- HEAD: ${facts.head}`,
    `- last commit: ${facts.lastCommit}`,
    renderOriginLine(facts.origin),
    renderAheadBehind(facts.origin),
    `- worktree changes: ${facts.dirtyCount} file(s)`,
    '',
    '## Configuration',
    '',
    `- project: ${facts.config.project}`,
    `- starter-kit version: ${facts.config.kitVersion}`,
    '',
    '## Latest gate',
    '',
    ...renderGateLines(facts.gate),
    '',
    '## Unverified items',
    '',
    ...renderUnverifiedLines(facts.unverified),
    '',
    '## Delivery self-decisions and review items',
    '',
    ...renderReviewSectionLines(review),
    '',
    '## Judgement (leave blank)',
    '',
    '## Next steps (leave blank)',
  ];
  return `${lines.join('\n')}\n`;
}
