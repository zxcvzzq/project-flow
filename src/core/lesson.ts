/**
 * Pure functions for lesson capture: receipt "## 本次发现" parsing, ledger parsing
 * and rendering, content hashing, and promotion proposals. No file IO, printing,
 * or process exit; errors are expressed with LessonContentError.
 *
 * The command layer/CLI maps exit codes: invalid content → 1; read/parse/usage → 2.
 */

import { createHash } from 'node:crypto';
import { parseFrontMatter } from './frontmatter.ts';
import { findSection, splitSections } from './sections.ts';

/**
 * The six fields required under "## 本次发现", in error-listing order.
 * The labels are receipt protocol tokens and stay Chinese; rendered ledgers use
 * English labels.
 */
export const LESSON_FIELDS = [
  '触发信号',
  '一句话结论',
  '证据',
  '适用范围',
  '失效条件',
  '复核日期',
] as const;

export type LessonField = (typeof LESSON_FIELDS)[number];

/** English display names for the six fields, used only in messages. */
export const LESSON_FIELD_LABELS: Record<LessonField, string> = {
  触发信号: 'trigger',
  一句话结论: 'conclusion',
  证据: 'evidence',
  适用范围: 'scope',
  失效条件: 'invalidation',
  复核日期: 'review date',
};

export interface LessonFinding {
  trigger: string;
  conclusion: string;
  evidence: string;
  scope: string;
  invalidation: string;
  reviewDate: string;
}

/**
 * Invalid content (missing section or field, missing record date, duplicate
 * capture, unknown ID). The command layer maps it to exit code 1; `path` is
 * added by that layer for stderr display.
 */
export class LessonContentError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'LessonContentError';
    this.hint = hint;
    this.path = path;
  }
}

/**
 * Content conflict (the same finding captured twice): still a
 * `LessonContentError` (exit code 1), but the CLI `--json` error code is
 * `conflict` rather than `input`.
 */
export class LessonConflictError extends LessonContentError {
  constructor(message: string, hint: string, path?: string) {
    super(message, hint, path);
    this.name = 'LessonConflictError';
  }
}

/** A line may start with `-` / `*` / `+` / whitespace; both ASCII and full-width colons are accepted. */
const FIELD_LINE = /^\s*(?:[-*+]\s*)?([^：:\n]+?)\s*[：:]\s*(.*)$/;

/** Only `## L-<n>` or `## OP-<n>` starts an entry; `###`, `## L-abc` and `## L-001x` do not. */
const ENTRY_HEADING = /^##[ \t]+(L|OP)-(\d+)(?:[ \t]+(.*))?[ \t]*$/;

/** Ledger entry prefixes: `L-` for the project ledger, `OP-` for the operator ledger. */
export type LessonIdPrefix = 'L' | 'OP';

export type LessonEntrySource = 'operator' | 'project';

const NO_UPDATE_TEXTS = new Set(['无', '无新增', '无新增经验']);

export interface ReceiptFindingNone {
  kind: 'none';
}

export interface ReceiptFinding {
  kind: 'finding';
  finding: LessonFinding;
  lastVerified: string;
  verifiedAgainst?: string;
}

export type LessonReceipt = ReceiptFindingNone | ReceiptFinding;

/** Lines that still have content after removing bullets, headings and trailing punctuation. */
function meaningfulLines(content: string): string[] {
  const lines: string[] = [];
  for (const raw of content.split(/\r?\n/)) {
    let line = raw.trim();
    if (line === '') continue;
    if (/^#{1,6}\s/.test(line)) continue;
    line = line.replace(/^[-*+]\s+/, '').trim();
    line = line.replace(/[。．.;；!！]+$/, '').trim();
    if (line !== '') lines.push(line);
  }
  return lines;
}

/**
 * Parse the receipt's "## 本次发现" section (heading matched by containment).
 *
 * Missing/unclosed front matter throws FrontMatterError (exit code 2 in the
 * command layer); a missing section, missing field or missing last_verified
 * throws LessonContentError (exit code 1). A section that reduces to "无" /
 * "无新增" / "无新增经验" returns kind=none.
 */
export function parseLessonReceipt(text: string): LessonReceipt {
  const frontMatter = parseFrontMatter(text);
  const sections = splitSections(frontMatter.body, frontMatter.bodyStartLine);
  const section = findSection(sections, '本次发现');

  if (section === undefined) {
    throw new LessonContentError(
      'Receipt is missing the "## 本次发现" section.',
      'Add "## 本次发现" to the receipt body and one "- field: value" line for each of the six fields.',
    );
  }

  const contentLines = meaningfulLines(section.content);
  if (contentLines.length === 1) {
    const single = contentLines[0] ?? '';
    // A single "无"/"无新增" line is the common empty placeholder; single-line only so a six-field body is never swallowed.
    if (NO_UPDATE_TEXTS.has(single) || single.startsWith('无新增')) {
      return { kind: 'none' };
    }
  }

  const values: Partial<Record<LessonField, string>> = {};
  for (const line of section.lines) {
    const match = FIELD_LINE.exec(line);
    if (match === null) continue;
    const label = (match[1] ?? '').trim() as LessonField;
    if (!LESSON_FIELDS.includes(label)) continue;
    const value = (match[2] ?? '').trim();
    // A repeated field keeps its first non-empty value; an empty value still counts as missing.
    if (value !== '' && values[label] === undefined) values[label] = value;
  }

  const missing = LESSON_FIELDS.filter((field) => values[field] === undefined);
  if (missing.length > 0) {
    throw new LessonContentError(
      `## 本次发现 is missing fields: ${missing.map((field) => LESSON_FIELD_LABELS[field]).join(', ')}.`,
      'Add all six fields as "- field: value"; no value may be empty.',
    );
  }

  // The recorded date comes only from the receipt front matter, never the clock; if missing, the receipt must add it.
  const lastVerified = (frontMatter.fields['last_verified'] ?? '').trim();
  if (lastVerified === '') {
    throw new LessonContentError(
      'Receipt front matter is missing last_verified.',
      'Add last_verified to the receipt front matter; the recorded date comes only from the receipt, never the current time.',
    );
  }

  const finding: LessonFinding = {
    trigger: values['触发信号'] ?? '',
    conclusion: values['一句话结论'] ?? '',
    evidence: values['证据'] ?? '',
    scope: values['适用范围'] ?? '',
    invalidation: values['失效条件'] ?? '',
    reviewDate: values['复核日期'] ?? '',
  };
  const verifiedAgainst = (frontMatter.fields['verified_against'] ?? '').trim();

  return {
    kind: 'finding',
    finding,
    lastVerified,
    ...(verifiedAgainst !== '' ? { verifiedAgainst } : {}),
  };
}

/** Content hash: first 12 hex chars of sha256 over trigger + conclusion + evidence (trimmed, newline-joined). */
export function contentHash(
  finding: Pick<LessonFinding, 'trigger' | 'conclusion' | 'evidence'>,
): string {
  const material = [finding.trigger, finding.conclusion, finding.evidence]
    .map((part) => part.trim())
    .join('\n');
  return createHash('sha256').update(material, 'utf8').digest('hex').slice(0, 12);
}

export interface LessonEntry {
  /** Zero-padded three-digit ledger ID, e.g. L-001 / OP-001. */
  id: string;
  /** ID prefix: L for the project ledger, OP for the operator ledger. */
  prefix: LessonIdPrefix;
  /** Numeric part, used for ordering and increments. */
  number: number;
  status: string;
  conclusion: string;
  source: string;
  date: string;
  hash: string;
  trigger: string;
  evidence: string;
  scope: string;
  invalidation: string;
  reviewDate: string;
}

/** Ledger field labels: English for rendered entries, Chinese kept for old ledgers. */
const ENTRY_KEYS: Record<string, keyof LessonEntry> = {
  状态: 'status',
  来源: 'source',
  收录日期: 'date',
  触发信号: 'trigger',
  一句话结论: 'conclusion',
  证据: 'evidence',
  适用范围: 'scope',
  失效条件: 'invalidation',
  复核日期: 'reviewDate',
  内容哈希: 'hash',
  status: 'status',
  source: 'source',
  recorded: 'date',
  trigger: 'trigger',
  conclusion: 'conclusion',
  evidence: 'evidence',
  scope: 'scope',
  invalidation: 'invalidation',
  review: 'reviewDate',
  'content hash': 'hash',
};

/**
 * Parse `## L-<n>` blocks in a ledger. Only that heading starts an entry;
 * inside a block only `- field: value` lines are read, unknown fields ignored.
 * The heading text is the fallback conclusion.
 */
export function parseLedger(text: string): LessonEntry[] {
  const entries: LessonEntry[] = [];
  let current:
    | {
        prefix: LessonIdPrefix;
        number: number;
        title: string;
        values: Partial<Record<keyof LessonEntry, string>>;
      }
    | undefined;

  const flush = (): void => {
    if (current === undefined) return;
    const value = (key: keyof LessonEntry): string => current?.values[key] ?? '';
    const { number, prefix } = current;
    entries.push({
      id: `${prefix}-${String(number).padStart(3, '0')}`,
      prefix,
      number,
      status: value('status') || 'CANDIDATE',
      conclusion: value('conclusion') || current.title,
      source: value('source'),
      date: value('date'),
      hash: value('hash'),
      trigger: value('trigger'),
      evidence: value('evidence'),
      scope: value('scope'),
      invalidation: value('invalidation'),
      reviewDate: value('reviewDate'),
    });
    current = undefined;
  };

  for (const line of text.split(/\r?\n/)) {
    const heading = ENTRY_HEADING.exec(line);
    if (heading !== null) {
      flush();
      const prefix = heading[1] as LessonIdPrefix;
      const number = Number(heading[2]);
      if (!Number.isSafeInteger(number)) continue;
      const title = (heading[3] ?? '').trim().replace(/^[·•・:：—–-]\s*/, '').trim();
      current = { prefix, number, title, values: {} };
      continue;
    }
    // A non-entry `##` heading ends the block: following content never belongs to the previous entry.
    if (/^##[ \t]/.test(line)) {
      flush();
      continue;
    }
    if (current === undefined) continue;
    const match = FIELD_LINE.exec(line);
    if (match === null) continue;
    const key = ENTRY_KEYS[(match[1] ?? '').trim().toLowerCase()];
    if (key === undefined) continue;
    const value = (match[2] ?? '').trim();
    if (value !== '' && current.values[key] === undefined) current.values[key] = value;
  }
  flush();

  return entries;
}

/** Sort by ID ascending (no mutation): OP- entries first, then L-, each by number. */
export function sortLedgerEntries<T extends LessonEntry>(entries: readonly T[]): T[] {
  const prefixRank = (entry: LessonEntry): number => (entry.prefix === 'OP' ? 0 : 1);
  return [...entries].sort(
    (left, right) =>
      prefixRank(left) - prefixRank(right) ||
      left.number - right.number ||
      (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
  );
}

/** Next ID: max number for the prefix + 1, zero-padded to three digits; default prefix L keeps the old behaviour. */
export function nextLessonId(
  entries: readonly Pick<LessonEntry, 'number'>[],
  prefix: LessonIdPrefix = 'L',
): string {
  let max = 0;
  for (const entry of entries) {
    const entryPrefix =
      'prefix' in entry && typeof entry.prefix === 'string' ? entry.prefix : 'L';
    if (entryPrefix !== prefix) continue;
    if (Number.isSafeInteger(entry.number) && entry.number > max) max = entry.number;
  }
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

export const LEDGER_HEADER =
  '# Project lesson ledger\n\n> Appended by `flow lesson add`; every entry starts as CANDIDATE and a human changes the status on promotion.';

export const OPERATOR_LEDGER_HEADER =
  '# Operator lesson ledger\n\n> Cross-project lesson library at `$FLOW_HOME/experience/ledger.md`; appended by `flow lesson add` (default `--to=operator`), status starts as CANDIDATE.';

export interface LessonEntryInput {
  id: string;
  finding: LessonFinding;
  /** Receipt path, recorded exactly as the caller passed it, never absolutized. */
  source: string;
  verifiedAgainst?: string;
  /** Recorded date, taken only from the receipt's last_verified. */
  date: string;
  hash: string;
}

/** Render one ledger entry; identical input is byte-identical, and no clock time is written. */
export function renderLessonEntry(input: LessonEntryInput): string {
  const verifiedAgainst = (input.verifiedAgainst ?? '').trim() || 'unmarked';
  return [
    `## ${input.id} · ${input.finding.conclusion}`,
    '- status: CANDIDATE',
    `- source: ${input.source} @ ${verifiedAgainst}`,
    `- recorded: ${input.date}`,
    `- trigger: ${input.finding.trigger}`,
    `- conclusion: ${input.finding.conclusion}`,
    `- evidence: ${input.finding.evidence}`,
    `- scope: ${input.finding.scope}`,
    `- invalidation: ${input.finding.invalidation}`,
    `- review: ${input.finding.reviewDate}`,
    `- content hash: ${input.hash}`,
  ].join('\n');
}

/**
 * Append to a ledger: keep the existing text and add a blank line plus the
 * entry. A missing/empty file gets the header first. Pure string concatenation;
 * the command layer writes once so no half entry is ever left behind.
 * `header` defaults to the project ledger header; pass
 * `OPERATOR_LEDGER_HEADER` for the operator ledger.
 */
export function appendLessonEntry(
  existing: string | undefined,
  entryText: string,
  header: string = LEDGER_HEADER,
): string {
  const block = `${entryText.trimEnd()}\n`;
  if (existing === undefined || existing.trim() === '') {
    return `${header}\n\n${block}`;
  }
  let text = existing;
  if (!text.endsWith('\n')) text += '\n';
  if (!text.endsWith('\n\n')) text += '\n';
  return `${text}${block}`;
}

/** One human-readable `lesson list` line: `L-001  CANDIDATE  conclusion`; `[operator] ` prefixes a source. */
export function renderLedgerLine(
  entry: LessonEntry,
  source?: LessonEntrySource,
): string {
  const prefix = source === undefined ? '' : `[${source}] `;
  return `${prefix}${entry.id}  ${entry.status}  ${entry.conclusion}`;
}

export interface LedgerJsonEntry {
  id: string;
  status: string;
  conclusion: string;
  source: string;
  date: string;
  hash: string;
  /** Lesson source domain; present only in a merged list (default all / merge). */
  sourceDomain?: LessonEntrySource;
}

/** Success contract of `lesson list --json`: arrays are wrapped in `entries`, and `schemaVersion: 1` is frozen at the top level. */
export interface LedgerJson {
  schemaVersion: 1;
  entries: LedgerJsonEntry[];
}

/**
 * Fixed fields of `lesson list --json`; no parser intermediates are emitted.
 * When an entry carries `sourceDomain` it is emitted per entry (`--source=all`); otherwise legacy fields are kept.
 */
export function ledgerJson(
  entries: readonly (LessonEntry & { sourceDomain?: LessonEntrySource })[],
): LedgerJson {
  return {
    schemaVersion: 1,
    entries: entries.map((entry) => ({
      id: entry.id,
      status: entry.status,
      conclusion: entry.conclusion,
      source: entry.source,
      date: entry.date,
      hash: entry.hash,
      ...(entry.sourceDomain !== undefined ? { sourceDomain: entry.sourceDomain } : {}),
    })),
  };
}

/**
 * Starter-kit promotion proposal (Markdown only; never writes the kit or
 * changes ledger status). Project entries stay E1_EVIDENCED (single-project
 * evidence); operator entries are labelled "operator ledger / cross-project
 * evidence". Scope is fixed to GLOBAL and status to PROPOSED.
 */
export function renderPromotionProposal(
  entry: LessonEntry,
  source: LessonEntrySource = 'project',
): string {
  const operator = source === 'operator';
  return [
    `# Starter-kit improvement proposal: ${entry.conclusion}`,
    '',
    '## Candidate entry',
    '',
    `- ID: ${entry.id}`,
    ...(operator ? ['- Ledger: operator ledger / cross-project evidence'] : []),
    '- Maturity: E1_EVIDENCED',
    '- Scope: GLOBAL',
    '- Status: PROPOSED',
    `- Source: ${entry.source}`,
    `- Trigger: ${entry.trigger}`,
    `- Conclusion: ${entry.conclusion}`,
    `- Evidence: ${entry.evidence}`,
    `- Applies to: ${entry.scope}`,
    `- Invalidation: ${entry.invalidation}`,
    `- Review: ${entry.reviewDate}`,
    '',
    '## Boundary',
    '',
    ...(operator
      ? [
          '- Cross-project evidence: from the operator ledger; it may span projects, but it is still not an approved rule.',
          '- Needs review: a starter-kit maintainer reviews it before inclusion; this proposal changes neither the kit nor the ledger status.',
        ]
      : [
          '- Single-project evidence: one project only, with no cross-project reproduction; maturity stays E1_EVIDENCED.',
          '- Not cross-project verified: do not treat it as a mandatory rule or write it into the starter kit directly; re-verify in the target project first.',
          '- Needs review: a starter-kit maintainer reviews it before inclusion; this proposal changes neither the kit nor the ledger status.',
        ]),
    '',
  ].join('\n');
}

/** `lesson suggest` query criteria; at least one non-empty item is enforced by the CLI. */
export interface LessonSuggestQuery {
  role?: string;
  path?: string;
  tag?: string;
}

/** Words split from the criteria: lowercased, deduplicated within each group, order kept. */
export interface LessonSuggestWords {
  role: string[];
  path: string[];
  tag: string[];
}

/** One candidate lesson; fields match the `--json` entries element exactly. */
export interface LessonSuggestion {
  id: string;
  conclusion: string;
  scope: string;
  /** Match reason, e.g. "path src, core; role builder". */
  hit: string;
  score: number;
  /** Lesson source: operator ledger / project ledger / starter-kit general lessons. */
  source?: 'operator' | 'project' | 'kit';
}

/** Operator-ledger status for `lesson suggest`; missing is not an error but must stay visible. */
export interface LessonSuggestOperatorStatus {
  state: 'ok' | 'missing';
  /** Operator ledger path (`$FLOW_HOME/experience/ledger.md`). */
  path: string;
  /** Parsed entry count; 0 when missing. */
  entries: number;
}

/** Starter-kit general-lesson status for `--include-kit`; failures must stay visible, never silently "no hits". */
export interface LessonSuggestKitStatus {
  state: 'ok' | 'unavailable';
  /** Starter-kit `06-通用经验` directory (absolute); may be absent when unconfigured. */
  path?: string;
  /** README.md path; may be absent when the directory/config is unavailable. */
  readme?: string;
  /** Entry rows parsed from the README table. */
  entries: number;
  /** Reason when state=unavailable; suitable for a warning. */
  reason?: string;
}

/** Source status and warnings added to `--json` with `--include-kit` (absent in default mode). */
export interface LessonSuggestMeta {
  kit?: LessonSuggestKitStatus;
  /** Operator-ledger status; always present in the default two-source merge, even when missing. */
  operator?: LessonSuggestOperatorStatus;
  warnings?: readonly string[];
}

export interface LessonSuggestJson {
  schemaVersion: 1;
  entries: LessonSuggestion[];
  limit: number;
  operator?: LessonSuggestOperatorStatus;
  includeKit?: true;
  kit?: LessonSuggestKitStatus;
  warnings?: string[];
}

function pushQueryWord(words: string[], raw: string): void {
  const word = raw.trim().toLowerCase();
  if (word !== '' && !words.includes(word)) words.push(word);
}

/**
 * Query words (v0.1, simple and explainable):
 * - role: the raw value;
 * - path: non-empty segments split on `/`, `\` and `.`;
 * - tag: the raw value plus whitespace/comma-separated parts;
 * all lowercased; deduplicated within a group in order, not across groups
 * (a word scores once).
 */
export function suggestQueryWords(query: LessonSuggestQuery): LessonSuggestWords {
  const role: string[] = [];
  if (query.role !== undefined) pushQueryWord(role, query.role);

  const path: string[] = [];
  for (const part of (query.path ?? '').split(/[\\/.]/)) pushQueryWord(path, part);

  const tag: string[] = [];
  const rawTag = (query.tag ?? '').trim().toLowerCase();
  if (rawTag !== '') tag.push(rawTag);
  for (const part of (query.tag ?? '').split(/[\s,，]+/)) pushQueryWord(tag, part);

  return { role, path, tag };
}

/** Match-reason groups are always ordered path → role → tag. */
const SUGGEST_GROUP_LABELS = {
  path: 'path',
  role: 'role',
  tag: 'tag',
} as const;

interface ScoredText {
  score: number;
  hit: string;
}

/** Query-word hits: a word scores once even across groups; group order is path → role → tag. */
function scoreText(text: string, words: LessonSuggestWords): ScoredText | undefined {
  const lowered = text.toLowerCase();
  const matched: LessonSuggestWords = { role: [], path: [], tag: [] };
  const counted = new Set<string>();
  let score = 0;

  for (const group of ['path', 'role', 'tag'] as const) {
    for (const word of words[group]) {
      if (!lowered.includes(word)) continue;
      matched[group].push(word);
      // A word scores once even when it appears in several groups.
      if (!counted.has(word)) {
        counted.add(word);
        score += 1;
      }
    }
  }

  if (score === 0) return undefined;

  const parts: string[] = [];
  for (const group of ['path', 'role', 'tag'] as const) {
    const hits = matched[group];
    if (hits.length > 0) {
      parts.push(`${SUGGEST_GROUP_LABELS[group]} ${hits.join(', ')}`);
    }
  }
  return { score, hit: parts.join('; ') };
}

function matchSuggestion(
  entry: LessonEntry,
  words: LessonSuggestWords,
  source?: LessonEntrySource,
): { entry: LessonEntry; score: number; hit: string } | undefined {
  // Search only trigger/scope/conclusion; evidence, source and status never count.
  const text = [entry.trigger, entry.scope, entry.conclusion].join('\n');
  const scored = scoreText(text, words);
  if (scored === undefined) return undefined;
  const hit = source === undefined ? scored.hit : `${source}; ${scored.hit}`;
  return { entry, score: scored.score, hit };
}

/**
 * Ledger → candidate lessons: each matching word scores 1, once per word.
 * Sorted by score desc then numeric ID; top limit only (read-only).
 * With `source`, each hit starts with `operator` / `project`.
 */
export function rankLessonSuggestions(
  entries: readonly LessonEntry[],
  query: LessonSuggestQuery,
  limit: number,
  source?: LessonEntrySource,
): LessonSuggestion[] {
  const words = suggestQueryWords(query);
  const scored: Array<{ entry: LessonEntry; score: number; hit: string }> = [];
  for (const entry of entries) {
    const match = matchSuggestion(entry, words, source);
    if (match !== undefined) scored.push(match);
  }
  scored.sort((left, right) => right.score - left.score || left.entry.number - right.entry.number);
  return scored.slice(0, Math.max(0, limit)).map(({ entry, score, hit }) => ({
    id: entry.id,
    conclusion: entry.conclusion,
    scope: entry.scope,
    hit,
    score,
    ...(source !== undefined ? { source } : {}),
  }));
}

/** One row of the starter-kit `06-通用经验/README.md` entry table (trimmed). */
export interface KitLessonEntry {
  id: string;
  topic: string;
  timing: string;
  maturity: string;
  /** Row index in the README (1-based), for stable tie ordering. */
  order: number;
}

const KIT_ENTRY_ID = /^LESSON-GEN-\d+$/;

/**
 * Parse the starter-kit general-experience README table.
 *
 * Only `| LESSON-GEN-<n> | topic | timing | maturity/scope |` rows count;
 * headers, separators, prose and non-entry rows are ignored. Duplicate IDs keep
 * the first row. Pure function: no file IO, bad rows do not throw (the caller
 * reports the parsed count as visible status).
 */
export function parseKitExperienceTable(text: string): KitLessonEntry[] {
  const entries: KitLessonEntry[] = [];
  const seen = new Set<string>();

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith('|')) continue;

    const trimmed = line.replace(/^\|/, '').replace(/\|$/, '');
    const cells = trimmed.split('|').map((cell) => cell.trim());
    if (cells.length < 4) continue;

    const id = cells[0] ?? '';
    if (!KIT_ENTRY_ID.test(id) || seen.has(id)) continue;
    const topic = cells[1] ?? '';
    if (topic === '') continue;
    seen.add(id);
    entries.push({
      id,
      topic,
      timing: cells[2] ?? '',
      maturity: cells[3] ?? '',
      order: entries.length + 1,
    });
  }

  return entries;
}

/** Kit entry → candidate lesson; hit always starts with `kit/06-通用经验` to show the source. */
export function rankKitSuggestions(
  entries: readonly KitLessonEntry[],
  query: LessonSuggestQuery,
  limit: number,
): LessonSuggestion[] {
  const words = suggestQueryWords(query);
  const scored: Array<{ entry: KitLessonEntry; score: number; hit: string }> = [];
  for (const entry of entries) {
    // Search topic/timing/maturity/scope plus the ID so LESSON-GEN-xxx hits directly.
    const text = [entry.topic, entry.timing, entry.maturity, entry.id].join('\n');
    const matched = scoreText(text, words);
    if (matched === undefined) continue;
    scored.push({
      entry,
      score: matched.score,
      hit: `kit/06-通用经验; ${matched.hit}`,
    });
  }
  scored.sort((left, right) => right.score - left.score || left.entry.order - right.entry.order);
  return scored.slice(0, Math.max(0, limit)).map(({ entry, score, hit }) => ({
    id: entry.id,
    conclusion: entry.topic,
    scope:
      entry.maturity === ''
        ? entry.timing
        : entry.timing === ''
          ? entry.maturity
          : `${entry.maturity}; timing: ${entry.timing}`,
    hit,
    score,
    source: 'kit',
  }));
}

function sourceRank(suggestion: LessonSuggestion): number {
  if (suggestion.source === 'operator') return 0;
  if (suggestion.source === 'kit') return 2;
  return 1;
}

/** Numeric part of `L-002` / `OP-001` / `LESSON-GEN-013`; unparseable IDs sort last. */
function suggestionNumber(id: string): number {
  const match = /(\d+)$/.exec(id);
  if (match === null) return Number.MAX_SAFE_INTEGER;
  const value = Number(match[1]);
  return Number.isSafeInteger(value) ? value : Number.MAX_SAFE_INTEGER;
}

/** Candidate set from one lesson source, used for three-source merging. */
export interface LessonSuggestionGroup {
  source: 'operator' | 'project' | 'kit';
  suggestions: readonly LessonSuggestion[];
}

/**
 * Merge candidates from any lesson sources: score desc; ties operator → project
 * → kit, then numeric ID asc. Deduplicated by `source:id` (in-ledger duplicates
 * are removed by the parsers); limit applies after merging.
 */
export function mergeSuggestionGroups(
  groups: readonly LessonSuggestionGroup[],
  limit: number,
): LessonSuggestion[] {
  const merged: LessonSuggestion[] = [];
  const seen = new Set<string>();
  for (const group of groups) {
    for (const suggestion of group.suggestions) {
      const key = `${group.source}:${suggestion.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...suggestion, source: group.source });
    }
  }

  merged.sort(
    (left, right) =>
      right.score - left.score ||
      sourceRank(left) - sourceRank(right) ||
      suggestionNumber(left.id) - suggestionNumber(right.id) ||
      (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
  );
  return merged.slice(0, Math.max(0, limit));
}

/**
 * Merge project and kit candidates (legacy signature, same semantics): score
 * desc; ties favour the project ledger, then numeric ID asc; deduplicated by
 * `source:id`; limit applies after merging.
 */
export function mergeLessonSuggestions(
  project: readonly LessonSuggestion[],
  kit: readonly LessonSuggestion[],
  limit: number,
): LessonSuggestion[] {
  return mergeSuggestionGroups(
    [
      { source: 'project', suggestions: project },
      { source: 'kit', suggestions: kit },
    ],
    limit,
  );
}

/** Two human-readable lines: `L-002  score 3  conclusion` + `  hits: ...`. */
export function renderLessonSuggestionLines(suggestion: LessonSuggestion): string[] {
  return [
    `${suggestion.id}  score ${suggestion.score}  ${suggestion.conclusion}`,
    `  hits: ${suggestion.hit}`,
  ];
}

/**
 * Fixed `lesson suggest --json` object: schemaVersion, entries and limit.
 *
 * `meta.operator` adds the operator-ledger status (visible in the default
 * two-source merge; missing is not an error); `meta.kit` adds
 * `includeKit`/`kit` and any `warnings`. Existing fields never change.
 */
export function lessonSuggestJson(
  suggestions: readonly LessonSuggestion[],
  limit: number,
  meta?: LessonSuggestMeta,
): LessonSuggestJson {
  const json: LessonSuggestJson = {
    schemaVersion: 1,
    entries: suggestions.map((suggestion) => ({
      id: suggestion.id,
      conclusion: suggestion.conclusion,
      scope: suggestion.scope,
      hit: suggestion.hit,
      score: suggestion.score,
      ...(suggestion.source !== undefined ? { source: suggestion.source } : {}),
    })),
    limit,
  };
  if (meta?.operator !== undefined) json.operator = meta.operator;
  if (meta?.kit !== undefined) {
    json.includeKit = true;
    json.kit = meta.kit;
  }
  if (meta?.warnings !== undefined && meta.warnings.length > 0) {
    json.warnings = [...meta.warnings];
  }
  return json;
}

/** Ledger title line: both project and operator forms accepted, English or Chinese. */
const LEDGER_TITLE_LINE = /^#[ \t]+(?:(?:项目|操作者)?经验台账|(?:Project|Operator) lesson ledger)/m;

/**
 * Read-only availability check before searching: returns the defect reason, or
 * undefined when the ledger is usable.
 *
 * Only clearly uninterpretable ledgers are rejected (garbage text, duplicate
 * IDs, NUL/replacement characters); field-level tolerance matches list/promote.
 */
export function findLedgerDefect(text: string): string | undefined {
  const content = text.startsWith('\uFEFF') ? text.slice(1) : text;
  if (content.includes('\u0000')) return 'Ledger contains NUL bytes; it is not a text file.';
  if (content.includes('\uFFFD')) return 'Ledger contains undecodable replacement characters (broken encoding).';

  const entries = parseLedger(content);
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.id)) return `Duplicate entry ID: ${entry.id}.`;
    seen.add(entry.id);
  }

  if (content.trim() !== '' && entries.length === 0 && !LEDGER_TITLE_LINE.test(content)) {
    return 'No ledger title ("# 项目经验台账" / "# 操作者经验台账" / "# Project lesson ledger" / "# Operator lesson ledger") and no "## L-<n>" / "## OP-<n>" entry found.';
  }
  return undefined;
}
