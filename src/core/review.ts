/**
 * Pure functions for the change-batch review pack (`flow review`): task facts to Markdown / JSON data.
 *
 * No file reads, git calls, printing, exits or current timestamps; the same input renders byte-identically.
 * Gate facts reuse `parseGateReportFact` for current/stale/unknown;
 * this module only carries and renders facts, it does not invent its own criteria.
 */

import {
  firstSubstantiveLine,
  extractReviewSections,
  extractSectionFact,
} from './receipt.ts';
import type { Receipt, ReviewSectionFact } from './receipt.ts';
import { findSection } from './sections.ts';

/** Report applicability against the current HEAD; same meaning as handoff. */
export type ReviewGateState = 'current' | 'stale' | 'unknown';

/** Aggregated gate facts; a missing or broken report yields null ok/head/ranAt and unknown state. */
export interface ReviewGateFact {
  state: ReviewGateState;
  /** Full HEAD recorded by the report; null without a report or with a stale one. */
  head: string | null;
  /** Report generation time; null without a report or with a stale one. */
  ranAt: string | null;
  /** Report verdict; null without a report or when unparsable. */
  ok: boolean | null;
}

export interface ReviewTaskFact {
  id: string;
  /** Task package title; null when absent (never invented). */
  title: string | null;
  /** Task package path (posix, relative to the project directory). */
  taskPath: string;
  /** Receipt path (posix, relative to the project directory). */
  receiptPath: string;
  /** First substantive line of `## 一句话结果`; null when the section is missing or empty. */
  oneLineResult: string | null;
  /** The two receipt sections; shared criteria with check-return / handoff. */
  selfDecisions: ReviewSectionFact;
  reviewItems: ReviewSectionFact;
  /** `## 未验证` section fact (missing, empty and an explicit 无 are distinct). */
  unverified: ReviewSectionFact;
}

export interface ReviewPack {
  /** Current git HEAD (full SHA); `unknown` outside git or when unreadable. */
  asOf: string;
  tasks: ReviewTaskFact[];
  gate: ReviewGateFact;
}

/** First substantive line of a section outside the two review sections (一句话结果 / 未验证). */
function sectionFirstLine(receipt: Receipt, keyword: string): string | null {
  const section = findSection(receipt.sections, keyword);
  if (section === undefined) return null;
  return firstSubstantiveLine(section.content) ?? null;
}

/**
 * Result facts for one task. The command layer parses `receipt` with `parseReceipt`;
 * the two review sections and 未验证 all use the shared criteria in `src/core/receipt.ts`.
 */
export function buildReviewTaskFact(input: {
  id: string;
  title: string | null;
  taskPath: string;
  receiptPath: string;
  receipt: Receipt;
}): ReviewTaskFact {
  const review = extractReviewSections(input.receipt.sections);
  return {
    id: input.id,
    title: input.title,
    taskPath: input.taskPath,
    receiptPath: input.receiptPath,
    oneLineResult: sectionFirstLine(input.receipt, '一句话结果'),
    selfDecisions: review.selfDecisions,
    reviewItems: review.reviewItems,
    unverified: extractSectionFact(input.receipt.sections, '未验证'),
  };
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

function renderFactLines(label: string, fact: ReviewSectionFact): string[] {
  if (fact.state === 'missing') return [`- ${label}: not provided`];
  if (fact.noChange) return [`- ${label}: none`];
  if (fact.items.length === 0) return [`- ${label}: (empty)`];
  return [`- ${label}:`, ...fact.items.map((item) => `  - ${item}`)];
}

function gateResultText(gate: ReviewGateFact): string {
  if (gate.ok === null) return 'no record';
  return gate.ok ? 'passed' : 'failed';
}

function gateStateText(state: ReviewGateState): string {
  switch (state) {
    case 'current':
      return 'current';
    case 'stale':
      return 'stale';
    default:
      return 'cannot determine';
  }
}

/**
 * Render the human-readable review pack: batch info -> per-task facts -> gate facts -> suggested next step.
 *
 * No pass/fail verdicts and no current timestamp; `as_of` states HEAD or unknown,
 * and gate only states report facts and their applicability to the current HEAD.
 */
export function renderReviewMarkdown(pack: ReviewPack): string {
  const asOfText = pack.asOf === 'unknown' ? 'unknown' : shortSha(pack.asOf);
  const lines: string[] = [
    '# Change batch review pack',
    '',
    '## Batch info',
    '',
    `- as_of: ${asOfText}`,
    `- Tasks: ${pack.tasks.length}`,
    '- Task list:',
    ...pack.tasks.map(
      (task) => `  - ${task.id}: ${task.title === null ? '(task package has no title)' : task.title}`,
    ),
    '',
  ];

  for (const task of pack.tasks) {
    lines.push(
      `## Task: ${task.id}${task.title === null ? '' : ` ${task.title}`}`,
      '',
      `- Task package: ${task.taskPath}`,
      `- Receipt: ${task.receiptPath}`,
      `- One-line result: ${task.oneLineResult ?? 'not provided'}`,
      ...renderFactLines('Self-decisions', task.selfDecisions),
      ...renderFactLines('Needs human review', task.reviewItems),
      ...renderFactLines('Unverified', task.unverified),
      '',
    );
  }

  lines.push(
    '## Gate facts',
    '',
    `- Result: ${gateResultText(pack.gate)}`,
    `- Report HEAD: ${pack.gate.head === null ? 'not recorded' : shortSha(pack.gate.head)}`,
    `- Generated at: ${pack.gate.ranAt ?? 'not recorded'}`,
    `- Against current HEAD: ${gateStateText(pack.gate.state)}`,
    '',
    '## Suggested next step (human judgement)',
  );

  return `${lines.join('\n')}\n`;
}
