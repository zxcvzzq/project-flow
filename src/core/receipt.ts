/**
 * Receipt (input B) parsing: front matter + level-2 sections + path reference extraction. Pure functions.
 *
 * The receipt sections `## 自决记录` and `## 需要人工复核` are judged in one place here,
 * shared by `check-return` (warning), `handoff` (Markdown append) and `review` (batch review pack),
 * so missing/empty/none judgements cannot drift between entry points.
 */

import { isNoDiscoveryContent } from './experience.ts';
import { parseFrontMatter } from './frontmatter.ts';
import { normalizePath } from './glob.ts';
import { findSection, hasSubstantiveContent, splitSections } from './sections.ts';
import type { Section } from './sections.ts';

export interface Receipt {
  /** Body after the front matter. */
  body: string;
  bodyStartLine: number;
  frontMatter: Record<string, string>;
  frontMatterLines: Record<string, number>;
  sections: Section[];
}

export interface PathDeclaration {
  /** Raw backtick content (may carry a `:line` suffix). */
  raw: string;
  /** Path without the `:line` suffix, used for glob matching. */
  path: string;
  /** 1-based line number in the receipt. */
  line: number;
}

export interface FileLineRef {
  /** Raw backtick content, e.g. `src/cli.ts:42`. */
  raw: string;
  path: string;
  line: number;
  /** 1-based line number of this reference in the receipt. */
  receiptLine: number;
}

/**
 * Parse a receipt; missing or unclosed front matter throws FrontMatterError,
 * which the command layer maps to exit code 2.
 */
export function parseReceipt(text: string): Receipt {
  const frontMatter = parseFrontMatter(text);
  return {
    body: frontMatter.body,
    bodyStartLine: frontMatter.bodyStartLine,
    frontMatter: frontMatter.fields,
    frontMatterLines: frontMatter.fieldLines,
    sections: splitSections(frontMatter.body, frontMatter.bodyStartLine),
  };
}

/**
 * Receipt section lookup used by the rules and by EXP-01.
 *
 * `## 本次发现` is the one contract section that must match its exact level-2 title: EXP-01 and
 * CR-11 may not be answered by the English `Findings` alias or by a suffixed heading such as
 * `## 本次发现与建议`, whether that heading comes before or after the exact one. Every other
 * keyword keeps the generic alias/containment lookup in `findSection`; `lesson add` calls
 * `findSection` directly, so its historical alias behaviour is unchanged.
 */
export function findReceiptSection(receipt: Receipt, keyword: string): Section | undefined {
  if (keyword === '本次发现') {
    return receipt.sections.find((section) => section.title === '本次发现');
  }
  return findSection(receipt.sections, keyword);
}

function stripLineSuffix(raw: string): string {
  const match = /^(.+?):\d+(?::\d+)?$/.exec(raw);
  return match ? (match[1] ?? raw) : raw;
}

const BACKTICK = /`([^`\n]+)`/g;

/** Fenced code blocks hold examples/output, not inline references. */
function isFenceDelimiter(line: string): boolean {
  return /^\s{0,3}(?:```|~~~)/.test(line);
}

/** Extract backtick paths from the `## 变更文件` section; empty when the section is absent. */
export function extractChangedPaths(receipt: Receipt): PathDeclaration[] {
  const section = findReceiptSection(receipt, '变更文件');
  if (section === undefined) return [];

  const declarations: PathDeclaration[] = [];
  let inFence = false;
  for (let index = 0; index < section.lines.length; index += 1) {
    const line = section.lines[index] ?? '';
    if (isFenceDelimiter(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    for (const match of line.matchAll(BACKTICK)) {
      const raw = (match[1] ?? '').trim();
      if (raw === '') continue;
      declarations.push({
        raw,
        path: stripLineSuffix(raw),
        line: section.startLine + index + 1,
      });
    }
  }
  return declarations;
}

/**
 * Detect `path:line` (optionally `:col`) inside backticks.
 * The path must contain `.` or `/` so text like `12:30` is not mistaken for a reference.
 */
function parseFileLineRef(raw: string): { path: string; line: number } | undefined {
  const match = /^(.+?):(\d+)(?::\d+)?$/.exec(raw);
  if (!match) return undefined;
  const path = (match[1] ?? '').trim();
  const line = Number(match[2]);
  if (path === '' || /\s/.test(path)) return undefined;
  if (!path.includes('.') && !path.includes('/')) return undefined;
  if (path.includes('://')) return undefined;
  if (!Number.isSafeInteger(line)) return undefined;
  return { path, line };
}

/** Heading keywords for the two receipt sections; substring matched, so `## 自决记录（续）` counts too. */
export const SELF_DECISION_KEYWORD = '自决记录';
export const REVIEW_ITEM_KEYWORD = '需要人工复核';

/**
 * Three states for a review section:
 * - `missing`: the receipt has no such section;
 * - `empty`: the section exists but holds only blank lines/subheadings/placeholders (no 无, no content);
 * - `present`: substantive items, or an explicit 无/无新增….
 */
export type ReviewSectionState = 'missing' | 'empty' | 'present';

export interface ReviewSectionFact {
  /** Heading text of the matched section; null when missing. */
  title: string | null;
  state: ReviewSectionState;
  /** Section body (free text, may be a table or list); empty when missing. */
  content: string;
  /** Explicit 无/无新增… (counts as answered, no warning). */
  noChange: boolean;
  /** Substantive lines after stripping headings and list markers; placeholders like `无` do not count. */
  items: string[];
}

export interface ReceiptReviewSections {
  selfDecisions: ReviewSectionFact;
  reviewItems: ReviewSectionFact;
}

/** Whether one line is substantive: reuses the sections placeholder list, so blanks/subheadings/无 do not count. */
function substantiveLine(line: string): string | undefined {
  let text = line.trim();
  if (text === '') return undefined;
  if (/^#{1,6}\s/.test(text)) return undefined;
  text = text.replace(/^[-*+]\s+/, '').trim();
  text = text.replace(/^\d+[.)]\s+/, '').trim();
  if (text === '') return undefined;
  return hasSubstantiveContent(text) ? text : undefined;
}

/** Substantive lines in a section (free text, one per line); an explicit 无/无新增 yields no items. */
function reviewItemsOf(content: string): string[] {
  const items: string[] = [];
  for (const line of content.split(/\r?\n/)) {
    const item = substantiveLine(line);
    if (item !== undefined) items.push(item);
  }
  return items;
}

export function extractSectionFact(sections: readonly Section[], keyword: string): ReviewSectionFact {
  const section = findSection(sections, keyword);
  if (section === undefined) {
    return { title: null, state: 'missing', content: '', noChange: false, items: [] };
  }
  // 无/无新增… is an acceptable explicit answer: the section exists and is not empty.
  const noChange = isNoDiscoveryContent(section.content);
  const items = noChange ? [] : reviewItemsOf(section.content);
  return {
    title: section.title,
    state: noChange || items.length > 0 ? 'present' : 'empty',
    content: section.content,
    noChange,
    items,
  };
}

/** Take the two review sections from parsed receipt sections; shared by check-return and review. */
export function extractReviewSections(sections: readonly Section[]): ReceiptReviewSections {
  return {
    selfDecisions: extractSectionFact(sections, SELF_DECISION_KEYWORD),
    reviewItems: extractSectionFact(sections, REVIEW_ITEM_KEYWORD),
  };
}

/**
 * Take the two sections from raw Markdown; used by handoff when scanning `交付-*.md`.
 * Missing or broken front matter does not fail; fall back to scanning the whole body (same as `未验证`).
 */
export function parseReviewSections(text: string): ReceiptReviewSections {
  let body = text;
  let bodyStartLine = 1;
  try {
    const frontMatter = parseFrontMatter(text);
    body = frontMatter.body;
    bodyStartLine = frontMatter.bodyStartLine;
  } catch {
    // Receipts may lack front matter; do not drop facts over a format issue.
  }
  return extractReviewSections(splitSections(body, bodyStartLine));
}

/** First substantive line in a section (skips blanks, subheadings, list markers and 无-like placeholders). */
export function firstSubstantiveLine(content: string): string | undefined {
  for (const line of content.split(/\r?\n/)) {
    const item = substantiveLine(line);
    if (item !== undefined) return item;
  }
  return undefined;
}

/** Scan the whole body for `file:line` references (skips code fences, deduplicates). */
export function extractFileLineRefs(receipt: Receipt): FileLineRef[] {
  const lines = receipt.body.split(/\r?\n/);
  const refs: FileLineRef[] = [];
  const seen = new Set<string>();
  let inFence = false;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (isFenceDelimiter(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    for (const match of line.matchAll(BACKTICK)) {
      const raw = (match[1] ?? '').trim();
      const parsed = parseFileLineRef(raw);
      if (parsed === undefined) continue;
      const key = `${parsed.path}:${parsed.line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      refs.push({
        raw,
        path: parsed.path,
        line: parsed.line,
        receiptLine: receipt.bodyStartLine + index,
      });
    }
  }
  return refs;
}

// ---------------------------------------------------------------------------
// PF-EFF-05: delivery-fact schema and parser (pure; no filesystem, no git).
//
// A sealed receipt may declare machine-readable facts in a `## 交付事实`
// (`## Delivery facts`) section holding exactly one fenced ```json block:
//
//   {
//     "base": "<commit>", "head": "<commit>", "changedCount": <int>,
//     "commands": [{ "command": "...", "exitCode": <0..255>,
//                    "total": <int>, "passed": <int>, "failed": <int> }],
//     "evidence": [{ "path": "<repo-relative>", "blob": "<hex>" }]
//   }
//
// The parser never guesses: a missing, malformed or internally contradictory
// value is reported as an explicit issue and the corresponding field stays
// undefined/absent. Verification against real git objects happens in the
// check-return command layer (FACT-01..FACT-05); see
// docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md for the contract.
// ---------------------------------------------------------------------------

/** Section heading keywords; substring matched like the other receipt sections. */
export const DELIVERY_FACTS_KEYWORDS = ['交付事实', 'Delivery facts'] as const;

/** 7-64 hex commit id (also the shape check for a rev-parse'd blob). Exported for the sealing helpers below. */
export const COMMIT_HEX = /^[0-9a-fA-F]{7,64}$/;
/** Full blob hash: 40 (sha-1) or 64 (sha-256) hex. */
export const BLOB_HEX = /^[0-9a-fA-F]{40,64}$/;
const KNOWN_FACT_FIELDS = ['base', 'head', 'changedCount', 'commands', 'evidence'] as const;

export type FactIssueKind =
  | 'block'
  | 'json'
  | 'field'
  | 'type'
  | 'range'
  | 'contradiction'
  | 'unknown-field';

export interface FactIssue {
  kind: FactIssueKind;
  detail: string;
  /** 1-based line of the fenced JSON block (or the facts heading). */
  line?: number;
}

export interface CommandFact {
  command: string;
  /** Absent only when an explicit issue names it; never guessed. */
  exitCode?: number;
  total?: number;
  passed?: number;
  failed?: number;
}

export interface EvidenceFact {
  path: string;
  blob?: string;
}

export interface DeliveryFacts {
  /** Whether the receipt carries a facts section at all (false = legacy receipt). */
  sectionFound: boolean;
  /** Whether exactly one fenced ```json block was located inside the section. */
  blockFound: boolean;
  /** Line of the interpreted block; used to anchor downstream findings. */
  blockLine?: number;
  issues: FactIssue[];
  base?: string;
  head?: string;
  changedCount?: number;
  commands: CommandFact[];
  evidence: EvidenceFact[];
}

function findFactsSection(receipt: Receipt): Section | undefined {
  return receipt.sections.find((section) =>
    DELIVERY_FACTS_KEYWORDS.some((keyword) => section.title.includes(keyword)) ||
    /delivery\s+facts/i.test(section.title),
  );
}

interface FencedBlock {
  text: string;
  /** 1-based line of the opening fence. */
  line: number;
}

/** Collect the fenced code blocks whose info string is `json` inside the section. */
function collectJsonBlocks(section: Section): FencedBlock[] {
  const blocks: FencedBlock[] = [];
  let open: { fence: string; info: string; startIndex: number; lines: string[] } | undefined;
  for (let index = 0; index < section.lines.length; index += 1) {
    const line = section.lines[index] ?? '';
    const match = /^\s{0,3}(`{3,}|~{3,})([A-Za-z0-9_+-]*)\s*$/.exec(line);
    if (open === undefined) {
      if (match) {
        open = {
          fence: (match[1] ?? '').slice(0, 3),
          info: (match[2] ?? '').toLowerCase(),
          startIndex: index,
          lines: [],
        };
      }
      continue;
    }
    const closing = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
    if (closing !== null && (closing[1] ?? '').slice(0, 3) === open.fence) {
      if (open.info === 'json') {
        blocks.push({ text: open.lines.join('\n'), line: section.startLine + open.startIndex + 1 });
      }
      open = undefined;
    } else {
      open.lines.push(line);
    }
  }
  return blocks;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseCommitField(root: Record<string, unknown>, field: string, issues: FactIssue[], line: number | undefined): string | undefined {
  const value = root[field];
  if (value === undefined) {
    issues.push({ kind: 'field', detail: `${field} is missing (a commit hash the facts were measured against)`, line });
    return undefined;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    issues.push({ kind: 'type', detail: `${field} must be a commit hash string`, line });
    return undefined;
  }
  const trimmed = value.trim();
  if (!COMMIT_HEX.test(trimmed)) {
    issues.push({ kind: 'field', detail: `${field} "${trimmed}" is not a hex commit hash (7-64 characters)`, line });
    return undefined;
  }
  return trimmed.toLowerCase();
}

function parseNonNegativeInt(value: unknown, label: string, issues: FactIssue[], line: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    issues.push({ kind: 'type', detail: `${label} must be an integer`, line });
    return undefined;
  }
  if ((value as number) < 0) {
    issues.push({ kind: 'range', detail: `${label} must be >= 0`, line });
    return undefined;
  }
  return value as number;
}

function parseCommands(value: unknown, issues: FactIssue[], line: number | undefined): CommandFact[] {
  if (value === undefined) {
    issues.push({ kind: 'field', detail: 'commands is missing (captured commands with exit codes)', line });
    return [];
  }
  if (!Array.isArray(value)) {
    issues.push({ kind: 'type', detail: 'commands must be an array of command facts', line });
    return [];
  }
  if (value.length === 0) {
    issues.push({ kind: 'field', detail: 'commands is empty; at least one captured command must be declared', line });
    return [];
  }

  const commands: CommandFact[] = [];
  value.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      issues.push({ kind: 'type', detail: `commands[${index}] must be an object`, line });
      return;
    }
    const rawCommand = entry.command;
    if (typeof rawCommand !== 'string' || rawCommand.trim() === '') {
      issues.push({ kind: 'field', detail: `commands[${index}].command is missing or not a string`, line });
      return;
    }
    const command: CommandFact = { command: rawCommand.trim() };

    const rawExit = entry.exitCode;
    if (rawExit === undefined) {
      issues.push({ kind: 'field', detail: `commands[${index}].exitCode is missing for "${command.command}"`, line });
    } else if (typeof rawExit !== 'number' || !Number.isInteger(rawExit)) {
      issues.push({ kind: 'type', detail: `commands[${index}].exitCode must be an integer for "${command.command}"`, line });
    } else if (rawExit < 0 || rawExit > 255) {
      issues.push({ kind: 'range', detail: `commands[${index}].exitCode ${rawExit} is outside 0..255 for "${command.command}"`, line });
    } else {
      command.exitCode = rawExit;
    }

    command.total = parseNonNegativeInt(entry.total, `commands[${index}].total`, issues, line);
    command.passed = parseNonNegativeInt(entry.passed, `commands[${index}].passed`, issues, line);
    command.failed = parseNonNegativeInt(entry.failed, `commands[${index}].failed`, issues, line);

    const label = `commands[${index}] ("${command.command}")`;
    if (command.passed !== undefined && command.total !== undefined && command.passed > command.total) {
      issues.push({ kind: 'contradiction', detail: `${label}: passed ${command.passed} exceeds total ${command.total}`, line });
    }
    if (command.failed !== undefined && command.total !== undefined && command.failed > command.total) {
      issues.push({ kind: 'contradiction', detail: `${label}: failed ${command.failed} exceeds total ${command.total}`, line });
    }
    if (command.passed !== undefined && command.failed !== undefined && command.total !== undefined && command.passed + command.failed > command.total) {
      issues.push({
        kind: 'contradiction',
        detail: `${label}: passed ${command.passed} + failed ${command.failed} exceeds total ${command.total}`,
        line,
      });
    }
    commands.push(command);
  });
  return commands;
}

function parseEvidence(value: unknown, issues: FactIssue[], line: number | undefined): EvidenceFact[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    issues.push({ kind: 'type', detail: 'evidence must be an array of {path, blob?} entries', line });
    return [];
  }

  const accepted: EvidenceFact[] = [];
  const dropped = new Set<number>();
  value.forEach((entry, index) => {
    if (!isPlainObject(entry)) {
      issues.push({ kind: 'type', detail: `evidence[${index}] must be an object`, line });
      return;
    }
    const rawPath = entry.path;
    if (typeof rawPath !== 'string' || rawPath.trim() === '') {
      issues.push({ kind: 'field', detail: `evidence[${index}].path is missing or not a string`, line });
      return;
    }
    const normalized = normalizePath(rawPath.trim());
    if (normalized === '' || normalized.startsWith('/') || normalized === '..' || normalized.startsWith('../')) {
      issues.push({ kind: 'field', detail: `evidence[${index}].path "${rawPath.trim()}" is absolute or escapes the repository`, line });
      return;
    }
    let blob: string | undefined;
    if (entry.blob !== undefined) {
      if (typeof entry.blob !== 'string' || !BLOB_HEX.test(entry.blob.trim())) {
        issues.push({ kind: 'type', detail: `evidence[${index}].blob must be a 40-64 hex blob hash`, line });
      } else {
        blob = entry.blob.trim().toLowerCase();
      }
    }
    accepted.push(blob === undefined ? { path: normalized } : { path: normalized, blob });
  });

  // Deterministic dedup, first-occurrence order: identical repeats (and repeats that only
  // drop the blob the kept entry already carries) collapse into the first entry; a blob-carrying
  // repeat merges into the first position. Contradictory blobs on one path are never resolved:
  // every entry for that path, repeats included, is dropped.
  for (let i = 0; i < accepted.length; i += 1) {
    if (dropped.has(i)) continue;
    for (let j = i + 1; j < accepted.length; j += 1) {
      if (dropped.has(j)) continue;
      const first = accepted[i] as EvidenceFact;
      const second = accepted[j] as EvidenceFact;
      if (first.path !== second.path) continue;
      if (first.blob !== undefined && second.blob !== undefined && first.blob !== second.blob) {
        issues.push({
          kind: 'contradiction',
          detail: `evidence path ${first.path} is declared twice with different blobs (${first.blob} vs ${second.blob})`,
          line,
        });
        dropped.add(i);
        dropped.add(j);
      } else if (second.blob !== undefined && first.blob === undefined) {
        accepted[i] = second;
        dropped.add(j);
      } else {
        dropped.add(j);
      }
    }
  }
  return accepted.filter((_entry, index) => !dropped.has(index));
}

/**
 * Extract the delivery-fact block from a parsed receipt. Pure function: it only
 * reports what the receipt declares. A receipt without the section is a legacy
 * receipt (`sectionFound: false`) and the caller must verify nothing.
 */
export function extractDeliveryFacts(receipt: Receipt): DeliveryFacts {
  const section = findFactsSection(receipt);
  if (section === undefined) {
    return { sectionFound: false, blockFound: false, issues: [], commands: [], evidence: [] };
  }
  const headingLine = section.startLine;

  const blocks = collectJsonBlocks(section);
  const issues: FactIssue[] = [];
  if (blocks.length === 0) {
    issues.push({ kind: 'block', detail: 'the 交付事实 section holds no fenced ```json block; facts cannot be parsed', line: headingLine });
    return { sectionFound: true, blockFound: false, blockLine: headingLine, issues, commands: [], evidence: [] };
  }
  if (blocks.length > 1) {
    issues.push({
      kind: 'block',
      detail: `the 交付事实 section holds ${blocks.length} fenced JSON blocks; only the first is interpreted, never merged`,
      line: headingLine,
    });
  }
  const block = blocks[0] as FencedBlock;

  let parsed: unknown;
  try {
    parsed = JSON.parse(block.text);
  } catch {
    issues.push({ kind: 'json', detail: 'the fenced JSON block is not valid JSON', line: block.line });
    return { sectionFound: true, blockFound: true, blockLine: block.line, issues, commands: [], evidence: [] };
  }
  if (!isPlainObject(parsed)) {
    issues.push({ kind: 'type', detail: 'the facts block must be a JSON object', line: block.line });
    return { sectionFound: true, blockFound: true, blockLine: block.line, issues, commands: [], evidence: [] };
  }

  for (const key of Object.keys(parsed)) {
    if (!(KNOWN_FACT_FIELDS as readonly string[]).includes(key)) {
      issues.push({ kind: 'unknown-field', detail: `unknown field ${key} is not part of the fact schema`, line: block.line });
    }
  }

  const base = parseCommitField(parsed, 'base', issues, block.line);
  const head = parseCommitField(parsed, 'head', issues, block.line);

  let changedCount: number | undefined;
  if (parsed.changedCount === undefined) {
    issues.push({ kind: 'field', detail: 'changedCount is missing (count of changed paths, excluding the receipt itself)', line: block.line });
  } else {
    changedCount = parseNonNegativeInt(parsed.changedCount, 'changedCount', issues, block.line);
  }

  return {
    sectionFound: true,
    blockFound: true,
    blockLine: block.line,
    issues,
    ...(base !== undefined ? { base } : {}),
    ...(head !== undefined ? { head } : {}),
    ...(changedCount !== undefined ? { changedCount } : {}),
    commands: parseCommands(parsed.commands, issues, block.line),
    evidence: parseEvidence(parsed.evidence, issues, block.line),
  };
}

// ---------------------------------------------------------------------------
// PF-EFF-06: committed-blob sealing helpers — the single implementation of
// "how a receipt seals itself against git objects", consumed by `check-return`
// (docs/engineering/plans/PF-EFF-RECEIPT-FACTS.md). Which git query resolves a
// commit, hashes a working-tree file or a committed blob, walks the ancestor
// chain and re-reads the committed copy through the fact parser is decided
// HERE only; a command file re-implementing any of it would be the "second
// parser" this section exists to prevent. The git transport is injected
// (`SealingGit`) so this module stays free of `node:child_process` — the
// command layer owns process handling, the verdicts are shared.
// ---------------------------------------------------------------------------

/** Transport seam: run git, report trimmed stdout or a zero exit status only. */
export interface SealingGit {
  /** Trimmed stdout, or undefined when the git call failed in any way. */
  text(args: readonly string[]): string | undefined;
  /** True exactly when the git call exited 0 (used for `merge-base --is-ancestor`). */
  statusOk(args: readonly string[]): boolean;
}

/** Full commit sha for a hex prefix/ref; undefined when it does not resolve. */
export function resolveCommitSha(git: SealingGit, ref: string): string | undefined {
  const out = git.text(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  if (out === undefined || out === '') return undefined;
  return out;
}

/** True when `ancestor` is an ancestor of, or equal to, `descendant` (resolved shas). */
export function isAncestorOrEqual(git: SealingGit, ancestor: string, descendant: string): boolean {
  return git.statusOk(['merge-base', '--is-ancestor', ancestor, descendant]);
}

/** Blob hash of a working-tree file (the same object id git would store when committed). */
export function workingBlobSha(git: SealingGit, absolutePath: string): string | undefined {
  const out = git.text(['hash-object', '-t', 'blob', '--', absolutePath]);
  if (out === undefined || out === '') return undefined;
  return out.toLowerCase();
}

/** Blob hash of a committed path; undefined when the path is absent from HEAD. */
export function committedBlobSha(git: SealingGit, repoRelativePath: string): string | undefined {
  const out = git.text(['rev-parse', '--verify', `HEAD:${repoRelativePath}`]);
  if (out === undefined) return undefined;
  return COMMIT_HEX.test(out) ? out.toLowerCase() : undefined;
}

/** State of reading and parsing the receipt blob committed at HEAD (the authoritative copy). */
export type CommittedCopy =
  | { state: 'missing' }
  | { state: 'unparsable'; blob: string }
  | { state: 'ok'; blob: string; receipt: Receipt; facts: DeliveryFacts };

/**
 * Read and parse the committed receipt copy (FACT-02 authority chain: the
 * committed blob wins, so every downstream fact check runs against this parse).
 * `missing`: no receipt-relative path/blob, or `git show` failed;
 * `unparsable`: the blob exists but its front matter does not parse.
 */
export function readCommittedReceipt(git: SealingGit, receiptRel: string | undefined, blob: string | undefined): CommittedCopy {
  if (receiptRel === undefined || blob === undefined) return { state: 'missing' };
  const shown = git.text(['show', `HEAD:${receiptRel}`]);
  if (shown === undefined) return { state: 'missing' };
  let committedReceipt: Receipt;
  try {
    committedReceipt = parseReceipt(shown);
  } catch {
    return { state: 'unparsable', blob };
  }
  return { state: 'ok', blob, receipt: committedReceipt, facts: extractDeliveryFacts(committedReceipt) };
}

// ---------------------------------------------------------------------------
// PF-CHECK-01: strict formal receipt section & `## 检查结果` parser (pure).
// Only invoked when the task package declares `check_contract`.
// Legacy receipts never call these functions and keep their original leniency.
// ---------------------------------------------------------------------------

export type CheckResultState = 'executed' | 'planned' | 'skipped' | 'pending_review';
export type CheckResultOutcome = 'pass' | 'fail' | 'unverified';

export interface CheckResultRow {
  checkId: string;
  criterionId: string;
  state: CheckResultState;
  outcome: CheckResultOutcome;
  evidencePath?: string;
  executedBy?: string;
  reviewRef?: string;
  reason?: string;
}

export interface ParsedCheckResults {
  schemaVersion: 1;
  taskId: string;
  planVersion: number;
  sealSha256?: string;
  objectVersion: string;
  results: CheckResultRow[];
}

export interface FormalSectionIssue {
  message: string;
  hint: string;
  line?: number;
  checkId?: string;
}

export type FormalExactJsonResult =
  | { ok: true; section: Section; blockLine: number; parsed: unknown }
  | { ok: false; issue: FormalSectionIssue };

/**
 * Locate an exact level-2 heading (`## <exactTitle>`) containing exactly one closed
 * fenced ```json block and parse it strictly. Rejects missing, duplicate, unclosed,
 * multi-block or invalid JSON sections.
 */
export function parseExactJsonSection(receipt: Receipt, exactTitle: string): FormalExactJsonResult {
  const matches = receipt.sections.filter((section) => section.title.trim() === exactTitle);
  if (matches.length === 0) {
    return {
      ok: false,
      issue: {
        message: `missing required ## ${exactTitle} section`,
        hint: `Add an exact ## ${exactTitle} section containing one closed fenced \`\`\`json block.`,
      },
    };
  }
  if (matches.length > 1) {
    return {
      ok: false,
      issue: {
        message: `duplicate ## ${exactTitle} section (${matches.length} occurrences)`,
        hint: `Keep exactly one ## ${exactTitle} section in the receipt.`,
        line: matches[1]!.startLine,
      },
    };
  }

  const section = matches[0]!;
  const jsonBlocks: FencedBlock[] = [];
  let open: { fence: string; info: string; startIndex: number; lines: string[] } | undefined;

  for (let index = 0; index < section.lines.length; index += 1) {
    const line = section.lines[index] ?? '';
    const openMatch = /^\s{0,3}(`{3,}|~{3,})([A-Za-z0-9_+-]*)\s*$/.exec(line);
    if (open === undefined) {
      if (openMatch) {
        open = {
          fence: (openMatch[1] ?? '').slice(0, 3),
          info: (openMatch[2] ?? '').toLowerCase(),
          startIndex: index,
          lines: [],
        };
      }
      continue;
    }
    const closing = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line);
    if (closing !== null && (closing[1] ?? '').slice(0, 3) === open.fence) {
      if (open.info === 'json') {
        jsonBlocks.push({ text: open.lines.join('\n'), line: section.startLine + open.startIndex + 1 });
      }
      open = undefined;
    } else {
      open.lines.push(line);
    }
  }

  if (open !== undefined) {
    return {
      ok: false,
      issue: {
        message: `unclosed fenced block inside ## ${exactTitle}`,
        hint: `Close the fenced code block inside ## ${exactTitle}.`,
        line: section.startLine + open.startIndex + 1,
      },
    };
  }
  if (jsonBlocks.length === 0) {
    return {
      ok: false,
      issue: {
        message: `## ${exactTitle} holds no closed fenced \`\`\`json block`,
        hint: `Add exactly one closed \`\`\`json block inside ## ${exactTitle}.`,
        line: section.startLine,
      },
    };
  }
  if (jsonBlocks.length > 1) {
    return {
      ok: false,
      issue: {
        message: `## ${exactTitle} holds ${jsonBlocks.length} fenced \`\`\`json blocks; expected exactly one`,
        hint: `Keep only one \`\`\`json block inside ## ${exactTitle}.`,
        line: jsonBlocks[1]!.line,
      },
    };
  }

  const block = jsonBlocks[0]!;
  let parsed: unknown;
  try {
    parsed = JSON.parse(block.text);
  } catch {
    return {
      ok: false,
      issue: {
        message: `## ${exactTitle} fenced JSON block is not valid JSON`,
        hint: `Fix the JSON syntax inside ## ${exactTitle}.`,
        line: block.line,
      },
    };
  }
  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      issue: {
        message: `## ${exactTitle} JSON block must be a JSON object`,
        hint: `Replace the JSON value inside ## ${exactTitle} with an object.`,
        line: block.line,
      },
    };
  }

  return { ok: true, section, blockLine: block.line, parsed };
}

const CHECK_RESULTS_ROOT_KEYS = new Set([
  'schemaVersion',
  'taskId',
  'planVersion',
  'sealSha256',
  'objectVersion',
  'results',
]);

const CHECK_RESULT_ROW_KEYS = new Set([
  'checkId',
  'criterionId',
  'state',
  'outcome',
  'evidencePath',
  'executedBy',
  'reviewRef',
  'reason',
]);

const CHECK_RESULT_STATES = new Set<CheckResultState>(['executed', 'planned', 'skipped', 'pending_review']);
const CHECK_RESULT_OUTCOMES = new Set<CheckResultOutcome>(['pass', 'fail', 'unverified']);

export interface FormalCheckResultsParseOutput {
  sectionFound: boolean;
  blockLine?: number;
  rootValid: boolean;
  root?: Omit<ParsedCheckResults, 'results'> & { results: Array<{ index: number; rawCheckId?: string; row?: CheckResultRow }> };
  issues: FormalSectionIssue[];
}

function exactNonEmptyStr(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  if (value.trim() === '' || value !== value.trim()) return undefined;
  return value;
}

/**
 * Strictly parse `## 检查结果` for formal packages. Returns root metadata + parsed rows + issues;
 * invalid root fields set `rootValid: false` so downstream CR-15/CR-16/CR-17 can skip derived checks.
 */
export function parseFormalCheckResultsSection(receipt: Receipt): FormalCheckResultsParseOutput {
  const exact = parseExactJsonSection(receipt, '检查结果');
  if (!exact.ok) {
    const missing = exact.issue.message.startsWith('missing required ');
    return {
      sectionFound: !missing,
      ...(exact.issue.line !== undefined ? { blockLine: exact.issue.line } : {}),
      rootValid: false,
      issues: [exact.issue],
    };
  }

  const line = exact.blockLine;
  const obj = exact.parsed as Record<string, unknown>;
  const issues: FormalSectionIssue[] = [];
  let rootValid = true;

  for (const key of Object.keys(obj)) {
    if (!CHECK_RESULTS_ROOT_KEYS.has(key)) {
      rootValid = false;
      issues.push({
        message: `## 检查结果 has unknown root field "${key}"`,
        hint: 'Use only schemaVersion, taskId, planVersion, sealSha256 (when sealed), objectVersion, and results.',
        line,
      });
    }
  }

  if (obj.schemaVersion !== 1) {
    rootValid = false;
    issues.push({
      message: '## 检查结果 schemaVersion must be 1',
      hint: 'Set schemaVersion to integer 1.',
      line,
    });
  }

  const taskId = exactNonEmptyStr(obj.taskId);
  if (taskId === undefined) {
    rootValid = false;
    issues.push({
      message: '## 检查结果 taskId must be a non-empty string without surrounding whitespace',
      hint: 'Set taskId to the task package id.',
      line,
    });
  }

  const planVersion =
    typeof obj.planVersion === 'number' && Number.isSafeInteger(obj.planVersion) && obj.planVersion > 0
      ? obj.planVersion
      : undefined;
  if (planVersion === undefined) {
    rootValid = false;
    issues.push({
      message: '## 检查结果 planVersion must be a positive safe integer',
      hint: 'Set planVersion to match check_contract.planVersion.',
      line,
    });
  }

  let sealSha256: string | undefined;
  if (Object.hasOwn(obj, 'sealSha256')) {
    if (typeof obj.sealSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(obj.sealSha256)) {
      rootValid = false;
      issues.push({
        message: '## 检查结果 sealSha256 must be 64 lowercase hexadecimal characters',
        hint: 'Set sealSha256 to match dispatch_contract.seal_sha256, or omit it when unsealed.',
        line,
      });
    } else {
      sealSha256 = obj.sealSha256;
    }
  }

  let objectVersion: string | undefined;
  if (typeof obj.objectVersion !== 'string' || !/^[0-9a-f]{40,64}$/.test(obj.objectVersion)) {
    rootValid = false;
    issues.push({
      message: '## 检查结果 objectVersion must be a full lowercase commit OID',
      hint: 'Set objectVersion to the full lowercase commit hash matching facts.head.',
      line,
    });
  } else {
    objectVersion = obj.objectVersion;
  }

  if (!Array.isArray(obj.results)) {
    rootValid = false;
    issues.push({
      message: '## 检查结果 results must be an array',
      hint: 'Provide a results array with one entry per check_contract check.',
      line,
    });
    return { sectionFound: true, blockLine: line, rootValid: false, issues };
  }

  const parsedRows: Array<{ index: number; rawCheckId?: string; row?: CheckResultRow }> = [];
  obj.results.forEach((entry, index) => {
    const prefix = `results[${index}]`;
    if (!isPlainObject(entry)) {
      issues.push({
        message: `## 检查结果 ${prefix} must be an object`,
        hint: 'Each entry in results must be a JSON object.',
        line,
      });
      parsedRows.push({ index });
      return;
    }

    const rawCheckId = typeof entry.checkId === 'string' ? entry.checkId : undefined;
    const rowIssuesStart = issues.length;

    for (const key of Object.keys(entry)) {
      if (!CHECK_RESULT_ROW_KEYS.has(key)) {
        issues.push({
          message: `## 检查结果 ${prefix}${rawCheckId ? ` (${rawCheckId})` : ''} has unknown field "${key}"`,
          hint: 'Allowed result fields: checkId, criterionId, state, outcome, evidencePath, executedBy, reviewRef, reason.',
          line,
          ...(rawCheckId !== undefined ? { checkId: rawCheckId } : {}),
        });
      }
    }

    const checkId = exactNonEmptyStr(entry.checkId);
    if (checkId === undefined) {
      issues.push({
        message: `## 检查结果 ${prefix}.checkId must be a non-empty string without surrounding whitespace`,
        hint: 'Set checkId to the contract checkId.',
        line,
      });
    }

    const criterionId = exactNonEmptyStr(entry.criterionId);
    if (criterionId === undefined) {
      issues.push({
        message: `## 检查结果 ${prefix}.criterionId${checkId ? ` (${checkId})` : ''} must be a non-empty string without surrounding whitespace`,
        hint: 'Set criterionId to the contract criterionId for this check.',
        line,
        ...(checkId !== undefined ? { checkId } : {}),
      });
    }

    const state =
      typeof entry.state === 'string' && CHECK_RESULT_STATES.has(entry.state as CheckResultState)
        ? (entry.state as CheckResultState)
        : undefined;
    if (state === undefined) {
      issues.push({
        message: `## 检查结果 ${prefix}.state${checkId ? ` (${checkId})` : ''} must be executed, planned, skipped or pending_review`,
        hint: 'Use one of executed, planned, skipped, pending_review.',
        line,
        ...(checkId !== undefined ? { checkId } : {}),
      });
    }

    const outcome =
      typeof entry.outcome === 'string' && CHECK_RESULT_OUTCOMES.has(entry.outcome as CheckResultOutcome)
        ? (entry.outcome as CheckResultOutcome)
        : undefined;
    if (outcome === undefined) {
      issues.push({
        message: `## 检查结果 ${prefix}.outcome${checkId ? ` (${checkId})` : ''} must be pass, fail or unverified`,
        hint: 'Use pass or fail when executed; use unverified when planned/skipped/pending_review.',
        line,
        ...(checkId !== undefined ? { checkId } : {}),
      });
    }

    const optionalNonEmpty = (field: 'evidencePath' | 'executedBy' | 'reviewRef' | 'reason'): string | undefined => {
      if (!Object.hasOwn(entry, field)) return undefined;
      const value = entry[field];
      if (typeof value !== 'string' || value.trim() === '') {
        issues.push({
          message: `## 检查结果 ${prefix}.${field}${checkId ? ` (${checkId})` : ''} must be a non-empty string`,
          hint: `Provide a non-empty string for ${field} or omit it if optional for this state.`,
          line,
          ...(checkId !== undefined ? { checkId } : {}),
        });
        return undefined;
      }
      return value.trim();
    };

    const evidencePath = optionalNonEmpty('evidencePath');
    const executedBy = optionalNonEmpty('executedBy');
    const reviewRef = optionalNonEmpty('reviewRef');
    const reason = optionalNonEmpty('reason');

    if (state === 'executed') {
      if (outcome === 'unverified') {
        issues.push({
          message: `## 检查结果 ${prefix}${checkId ? ` (${checkId})` : ''} has state=executed with outcome=unverified`,
          hint: 'An executed check must have outcome=pass or outcome=fail.',
          line,
          ...(checkId !== undefined ? { checkId } : {}),
        });
      }
      for (const [reqName, reqVal] of [
        ['evidencePath', evidencePath],
        ['executedBy', executedBy],
        ['reviewRef', reviewRef],
      ] as const) {
        if (reqVal === undefined && !Object.hasOwn(entry, reqName)) {
          issues.push({
            message: `## 检查结果 ${prefix}${checkId ? ` (${checkId})` : ''} with state=executed requires ${reqName}`,
            hint: `Add non-empty ${reqName} to the executed check result.`,
            line,
            ...(checkId !== undefined ? { checkId } : {}),
          });
        }
      }
    } else if (state !== undefined) {
      if (outcome !== undefined && outcome !== 'unverified') {
        issues.push({
          message: `## 检查结果 ${prefix}${checkId ? ` (${checkId})` : ''} has state=${state} with outcome=${outcome}`,
          hint: 'Checks with state planned, skipped or pending_review must have outcome=unverified.',
          line,
          ...(checkId !== undefined ? { checkId } : {}),
        });
      }
      if (reason === undefined && !Object.hasOwn(entry, 'reason')) {
        issues.push({
          message: `## 检查结果 ${prefix}${checkId ? ` (${checkId})` : ''} with state=${state} requires non-empty reason`,
          hint: 'Provide a non-empty reason explaining why the check is not executed/verified.',
          line,
          ...(checkId !== undefined ? { checkId } : {}),
        });
      }
    }

    if (issues.length === rowIssuesStart && checkId !== undefined && criterionId !== undefined && state !== undefined && outcome !== undefined) {
      parsedRows.push({
        index,
        rawCheckId: checkId,
        row: {
          checkId,
          criterionId,
          state,
          outcome,
          ...(evidencePath !== undefined ? { evidencePath } : {}),
          ...(executedBy !== undefined ? { executedBy } : {}),
          ...(reviewRef !== undefined ? { reviewRef } : {}),
          ...(reason !== undefined ? { reason } : {}),
        },
      });
    } else {
      parsedRows.push({ index, ...(rawCheckId !== undefined ? { rawCheckId } : {}) });
    }
  });

  if (!rootValid || taskId === undefined || planVersion === undefined || objectVersion === undefined) {
    return { sectionFound: true, blockLine: line, rootValid: false, issues };
  }

  return {
    sectionFound: true,
    blockLine: line,
    rootValid: true,
    root: {
      schemaVersion: 1,
      taskId,
      planVersion,
      ...(sealSha256 !== undefined ? { sealSha256 } : {}),
      objectVersion,
      results: parsedRows,
    },
    issues,
  };
}
