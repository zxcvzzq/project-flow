/**
 * Pure receipt-helper core: deterministic skeleton generation and mechanical preflight.
 *
 * Scope: this module only reads text it is handed. It does not touch files, run
 * commands, read credentials, use the network, or look at the clock, process
 * environment, or current user. It checks receipt structure and field format; it
 * does not judge the truth or sufficiency of evidence and never replaces
 * check-return or acceptance.
 */

import { isNoDiscoveryContent } from './experience.ts';
import { LESSON_FIELDS } from './lesson.ts';

export const RECEIPT_HELPER_SCHEMA_VERSION = 1;
export const RECEIPT_HELPER_TOOL = 'receipt-helper';

/** Scope statement attached to every check report. */
export const RECEIPT_HELPER_SCOPE_NOTE =
  'Mechanical preflight only: checks receipt structure and field format, does not verify evidence truth or semantic sufficiency, cannot detect semantic substitution that the receipt alone cannot prove (for example a long script summary presented as full text), and does not replace check-return or acceptance.';

export const REQUIRED_FRONT_MATTER_FIELDS = [
  'title',
  'doc_type',
  'status',
  'owner',
  'last_verified',
  'verified_against',
] as const;

export const DECISION_FIELDS = [
  'needs',
  'blocking',
  'question',
  'options',
  'recommendation',
  'consequence',
] as const;

export const DECISION_NEEDS = ['user', 'lead', 'astra'] as const;
export const DECISION_BLOCKING = ['true', 'false'] as const;

export const CRITERIA_SECTION_TITLE = '逐条判据结论';
export const DECISIONS_SECTION_TITLE = '需要决定';
export const DISCOVERY_SECTION_TITLE = '本次发现';

export interface ReceiptTaskSpec {
  id?: string;
  sections: string[];
  criteria: string[];
}

export interface ReceiptFinding {
  code: string;
  message: string;
  /** 1-based line in the receipt file. */
  line: number;
  field?: string;
  section?: string;
  /** 0-based byte offset in the receipt file; only set by STDOUT_MISMATCH. */
  offset?: number;
}

export interface ReceiptCheckReport {
  schemaVersion: 1;
  tool: 'receipt-helper';
  command: 'check';
  kind: 'preflight';
  ok: boolean;
  findings: ReceiptFinding[];
  taskId?: string;
  stdoutCompared: boolean;
  scopeNote: string;
}

export interface ReceiptCheckOptions {
  /** Raw stdout-capture bytes. When omitted, no stdout comparison is performed or claimed. */
  stdoutBytes?: Uint8Array;
  /** Raw receipt file bytes for the byte comparison (keeps a BOM or other details intact). */
  receiptBytes?: Uint8Array;
}

export interface FirstByteDifference {
  /** 0-based offset of the first differing byte (may be at the end of the shorter input). */
  offset: number;
  /** 1-based line in the receipt bytes at that offset. */
  line: number;
  expectedByte: number | null;
  actualByte: number | null;
}

/** An input/shape problem found before checking; the CLI maps this to exit code 2. */
export class ReceiptHelperError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ReceiptHelperError';
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse only the task facts the helper needs: output_schema.sections and criteria[].id.
 * Deliberately not the full task-package validator: the helper is a small independent
 * preflight, and the canonical validation remains task validate.
 */
export function parseReceiptTaskSpec(taskText: string): ReceiptTaskSpec {
  let parsed: unknown;
  try {
    parsed = JSON.parse(taskText);
  } catch {
    throw new ReceiptHelperError('TASK_INVALID', 'task package is not valid JSON');
  }
  if (!isRecord(parsed)) {
    throw new ReceiptHelperError('TASK_INVALID', 'task package must be a JSON object');
  }

  const rawCriteria = parsed.criteria;
  if (!Array.isArray(rawCriteria) || rawCriteria.length === 0) {
    throw new ReceiptHelperError('TASK_INVALID', 'task criteria must be a non-empty array');
  }
  const criteria: string[] = [];
  for (const rawCriterion of rawCriteria) {
    if (!isRecord(rawCriterion) || typeof rawCriterion.id !== 'string' || rawCriterion.id.trim() === '') {
      throw new ReceiptHelperError('TASK_INVALID', 'each criterion must be an object with a non-empty string id');
    }
    const id = rawCriterion.id.trim();
    if (/[\r\n]/.test(id)) {
      throw new ReceiptHelperError('TASK_INVALID', 'criterion id must be a single line');
    }
    criteria.push(id);
  }
  if (new Set(criteria).size !== criteria.length) {
    throw new ReceiptHelperError('TASK_INVALID', 'task criteria contain duplicate ids');
  }

  const outputSchema = parsed.output_schema;
  if (!isRecord(outputSchema)) {
    throw new ReceiptHelperError('TASK_INVALID', 'task output_schema must be an object');
  }
  const rawSections = outputSchema.sections;
  if (!Array.isArray(rawSections) || rawSections.length === 0) {
    throw new ReceiptHelperError('TASK_INVALID', 'task output_schema.sections must be a non-empty array');
  }
  const sections: string[] = [];
  for (const rawSection of rawSections) {
    if (typeof rawSection !== 'string' || rawSection.trim() === '') {
      throw new ReceiptHelperError('TASK_INVALID', 'each output_schema section must be a non-empty string');
    }
    const title = rawSection.trim();
    if (/[\r\n]/.test(title)) {
      throw new ReceiptHelperError('TASK_INVALID', 'output_schema section titles must be single lines');
    }
    sections.push(title);
  }
  if (new Set(sections).size !== sections.length) {
    throw new ReceiptHelperError('TASK_INVALID', 'task output_schema.sections contain duplicate titles');
  }

  const id = typeof parsed.id === 'string' && parsed.id.trim() !== '' ? parsed.id.trim() : undefined;
  return id === undefined ? { sections, criteria } : { id, sections, criteria };
}

/**
 * Deterministic receipt skeleton. Every value a builder must supply is 待填.
 * The only fixed front-matter value is doc_type: delivery_receipt; no date,
 * owner, verdict, evidence or acceptance wording is inferred.
 */
export function buildReceiptSkeleton(spec: ReceiptTaskSpec): string {
  const lines: string[] = [
    '---',
    'title: 待填',
    'doc_type: delivery_receipt',
    'status: 待填',
    'owner: 待填',
    'last_verified: 待填',
    'verified_against: 待填',
    '---',
    '',
  ];
  for (let index = 0; index < spec.sections.length; index++) {
    const section = spec.sections[index] ?? '';
    lines.push('## ' + section, '');
    if (section === CRITERIA_SECTION_TITLE) {
      for (const id of spec.criteria) lines.push('- ' + id + ': 待填');
    } else {
      lines.push('待填');
    }
    if (index < spec.sections.length - 1) lines.push('');
  }
  return lines.join('\n') + '\n';
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&');
}

function containsToken(text: string, token: string): boolean {
  return new RegExp('(?:^|[^A-Za-z0-9_-])' + escapeRegExp(token) + '(?![A-Za-z0-9_-])', 'm').test(text);
}

interface FrontMatterScan {
  hasFrontMatter: boolean;
  openingLine: number;
  fields: Record<string, string>;
  fieldLines: Record<string, number>;
  bodyStartIndex: number;
  findings: ReceiptFinding[];
}

function scanFrontMatter(lines: string[]): FrontMatterScan {
  let first = -1;
  for (let i = 0; i < lines.length; i++) {
    if ((lines[i] ?? '').trim() !== '') {
      first = i;
      break;
    }
  }
  const empty: FrontMatterScan = {
    hasFrontMatter: false,
    openingLine: 1,
    fields: {},
    fieldLines: {},
    bodyStartIndex: 0,
    findings: [],
  };
  if (first === -1 || (lines[first] ?? '').trim() !== '---') {
    empty.findings.push({
      code: 'FRONT_MATTER_MISSING',
      line: 1,
      message: 'missing YAML front matter: the first non-empty line must be ---',
    });
    return empty;
  }

  let close = -1;
  for (let i = first + 1; i < lines.length; i++) {
    if ((lines[i] ?? '').trim() === '---') {
      close = i;
      break;
    }
  }
  if (close === -1) {
    empty.findings.push({
      code: 'FRONT_MATTER_MISSING',
      line: first + 1,
      message: 'malformed YAML front matter: missing closing --- delimiter',
    });
    empty.bodyStartIndex = lines.length;
    return empty;
  }

  const fields: Record<string, string> = {};
  const fieldLines: Record<string, number> = {};
  const keyValue = /^([A-Za-z0-9_-]+)[ \t]*:[ \t]*(.*)$/;
  for (let i = first + 1; i < close; i++) {
    const match = keyValue.exec((lines[i] ?? '').trim());
    if (match === null) continue;
    const key = match[1] ?? '';
    let value = (match[2] ?? '').trim();
    if (value.length >= 2) {
      const firstChar = value[0];
      const lastChar = value[value.length - 1];
      if ((firstChar === '"' && lastChar === '"') || (firstChar === "'" && lastChar === "'")) {
        value = value.slice(1, -1);
      }
    }
    fields[key] = value;
    fieldLines[key] = i + 1;
  }

  return {
    hasFrontMatter: true,
    openingLine: first + 1,
    fields,
    fieldLines,
    bodyStartIndex: close + 1,
    findings: [],
  };
}

interface ScannedSection {
  title: string;
  /** 1-based line of the heading. */
  line: number;
  content: string;
  /** 1-based line where the content after the heading begins. */
  contentStartLine: number;
}

/**
 * Scan raw H2 headings outside fenced code blocks. Fences are backtick or tilde
 * runs (up to three leading spaces), closed only by the same character with at
 * least the opening run length and no info text. H2-looking lines inside fences
 * are content, not headings.
 */
function scanSections(lines: string[], startIndex: number): ScannedSection[] {
  interface Heading {
    title: string;
    index: number;
  }
  const headings: Heading[] = [];
  let fence: { char: string; length: number } | undefined;
  const tick = String.fromCharCode(96);

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (fence !== undefined) {
      const closeMatch = /^ {0,3}((?:[~]{3,})|(?:[\x60]{3,}))[ \t]*$/.exec(line);
      if (closeMatch !== null) {
        const marker = closeMatch[1] ?? '';
        if (marker.charAt(0) === fence.char && marker.length >= fence.length) fence = undefined;
      }
      continue;
    }
    const openMatch = /^ {0,3}((?:[~]{3,})|(?:[\x60]{3,}))(.*)$/.exec(line);
    if (openMatch !== null) {
      const marker = openMatch[1] ?? '';
      const info = openMatch[2] ?? '';
      // A backtick fence's info string may not contain a backtick (CommonMark).
      if (!(marker.charAt(0) === tick && info.includes(tick))) {
        fence = { char: marker.charAt(0), length: marker.length };
        continue;
      }
    }
    const headingMatch = /^##[ \t]+(.+?)[ \t]*$/.exec(line);
    if (headingMatch !== null) {
      headings.push({ title: (headingMatch[1] ?? '').trim(), index: i });
    }
  }

  const sections: ScannedSection[] = [];
  for (let k = 0; k < headings.length; k++) {
    const current = headings[k]!;
    const next = headings[k + 1]?.index ?? lines.length;
    sections.push({
      title: current.title,
      line: current.index + 1,
      content: lines.slice(current.index + 1, next).join('\n'),
      contentStartLine: current.index + 2,
    });
  }
  return sections;
}

function lineNumberAtOffset(content: string, firstLine: number, offset: number): number {
  let line = firstLine;
  const end = Math.min(Math.max(offset, 0), content.length);
  for (let i = 0; i < end; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

function firstContentLine(content: string, contentStartLine: number): number {
  let offset = 0;
  while (offset < content.length) {
    const char = content.charAt(offset);
    if (char !== ' ' && char !== '\t' && char !== '\r' && char !== '\n') break;
    offset++;
  }
  return lineNumberAtOffset(content, contentStartLine, offset);
}

/**
 * Mirror the format rules of check-return's CR-13 escalation template, with
 * exact source lines. Entries are split at '- needs:' lines exactly as the
 * rule does; each entry must carry six single-line fields and valid enums.
 */
function checkDecisionSection(content: string, contentStartLine: number): ReceiptFinding[] {
  const findings: ReceiptFinding[] = [];
  if (/^无(?:新增)?\s*$/.test(content.trim())) return findings;

  const boundaries: number[] = [];
  const boundaryRe = /^- needs:\s*[^\n]*/gm;
  for (let match = boundaryRe.exec(content); match !== null; match = boundaryRe.exec(content)) {
    boundaries.push(match.index);
  }

  interface Chunk {
    text: string;
    offset: number;
  }
  const rawChunks: Chunk[] = [];
  if (boundaries.length === 0) {
    rawChunks.push({ text: content, offset: 0 });
  } else {
    const firstBoundary = boundaries[0]!;
    if (firstBoundary > 0) rawChunks.push({ text: content.slice(0, firstBoundary), offset: 0 });
    for (let i = 0; i < boundaries.length; i++) {
      const start = boundaries[i]!;
      const end = i + 1 < boundaries.length ? boundaries[i + 1]! : content.length;
      rawChunks.push({ text: content.slice(start, end), offset: start });
    }
  }

  const entries: Chunk[] = [];
  for (const chunk of rawChunks) {
    const trimmed = chunk.text.trim();
    if (trimmed.length === 0 || trimmed.startsWith('无')) continue;
    entries.push(chunk);
  }

  if (entries.length === 0) {
    findings.push({
      code: 'DECISION_FIELD_MISSING',
      field: 'needs',
      section: DECISIONS_SECTION_TITLE,
      line: firstContentLine(content, contentStartLine),
      message: 'missing field needs in ## 需要决定',
    });
    return findings;
  }

  for (const chunk of entries) {
    const trimmedStart = chunk.text.length - chunk.text.trimStart().length;
    const entryAnchorLine = lineNumberAtOffset(content, contentStartLine, chunk.offset + trimmedStart);
    for (const field of DECISION_FIELDS) {
      const fieldRe = new RegExp('(?:^|\\n)- ' + field + ':[ \\t]*([^\\n]*)', 'm');
      const match = fieldRe.exec(chunk.text);
      if (match === null) {
        findings.push({
          code: 'DECISION_FIELD_MISSING',
          field,
          section: DECISIONS_SECTION_TITLE,
          line: entryAnchorLine,
          message: 'missing field ' + field + ' in ## 需要决定',
        });
        continue;
      }
      const rawIndex = match.index;
      const fieldOffset = chunk.text.charAt(rawIndex) === '\n' ? rawIndex + 1 : rawIndex;
      const line = lineNumberAtOffset(content, contentStartLine, chunk.offset + fieldOffset);
      const value = (match[1] ?? '').trim();
      if (value === '') {
        findings.push({
          code: 'DECISION_FIELD_EMPTY',
          field,
          section: DECISIONS_SECTION_TITLE,
          line,
          message: 'field ' + field + ' is empty in ## 需要决定',
        });
        continue;
      }
      if (field === 'needs' && !(DECISION_NEEDS as readonly string[]).includes(value)) {
        findings.push({
          code: 'DECISION_FIELD_INVALID',
          field,
          section: DECISIONS_SECTION_TITLE,
          line,
          message: 'needs must be user, lead or astra',
        });
      }
      if (field === 'blocking' && !(DECISION_BLOCKING as readonly string[]).includes(value)) {
        findings.push({
          code: 'DECISION_FIELD_INVALID',
          field,
          section: DECISIONS_SECTION_TITLE,
          line,
          message: 'blocking must be true or false',
        });
      }
    }
  }
  return findings;
}

/**
 * Check the discovery six-field format item by item. A repeated field label
 * starts the next item; each item must itself carry all six labels with
 * non-empty single-line values. '无' / '无新增' (shared no-discovery predicate)
 * needs no six-field record.
 */
function checkDiscoverySection(content: string, contentStartLine: number): ReceiptFinding[] {
  if (isNoDiscoveryContent(content)) return [];

  const fieldSet = new Set<string>(LESSON_FIELDS as readonly string[]);
  interface DiscoveryRow {
    line: number;
    value: string;
  }
  interface DiscoveryGroup {
    startLine: number;
    rows: Map<string, DiscoveryRow>;
  }
  const groups: DiscoveryGroup[] = [];
  const fieldLine = /^\s*-\s+([^：:\n]+?)\s*[：:]\s*(.*)$/;
  const rawLines = content.split(/\r?\n/);
  for (let i = 0; i < rawLines.length; i++) {
    const match = fieldLine.exec(rawLines[i] ?? '');
    if (match === null) continue;
    const label = (match[1] ?? '').trim();
    if (!fieldSet.has(label)) continue;
    const value = (match[2] ?? '').trim();
    const line = contentStartLine + i;
    let group: DiscoveryGroup | undefined = groups.length > 0 ? groups[groups.length - 1] : undefined;
    if (group === undefined || group.rows.has(label) || group.rows.size === LESSON_FIELDS.length) {
      group = { startLine: line, rows: new Map<string, DiscoveryRow>() };
      groups.push(group);
    }
    group.rows.set(label, { line, value });
  }

  const findings: ReceiptFinding[] = [];
  if (groups.length === 0) {
    const anchor = firstContentLine(content, contentStartLine);
    for (const field of LESSON_FIELDS) {
      findings.push({
        code: 'DISCOVERY_FIELD_MISSING',
        field,
        section: DISCOVERY_SECTION_TITLE,
        line: anchor,
        message: 'missing field ' + field + ' in ## 本次发现',
      });
    }
    return findings;
  }

  for (const group of groups) {
    for (const field of LESSON_FIELDS) {
      const row = group.rows.get(field);
      if (row === undefined) {
        findings.push({
          code: 'DISCOVERY_FIELD_MISSING',
          field,
          section: DISCOVERY_SECTION_TITLE,
          line: group.startLine,
          message: 'missing field ' + field + ' in ## 本次发现',
        });
      } else if (row.value.trim() === '') {
        findings.push({
          code: 'DISCOVERY_FIELD_EMPTY',
          field,
          section: DISCOVERY_SECTION_TITLE,
          line: row.line,
          message: 'field ' + field + ' is empty in ## 本次发现',
        });
      }
    }
  }
  return findings;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * First differing byte between the receipt bytes (expected) and stdout bytes (actual).
 * No newline or encoding normalization is applied. line is 1-based and counted in receipt bytes.
 */
export function findFirstByteDifference(expected: Uint8Array, actual: Uint8Array): FirstByteDifference | null {
  const limit = Math.min(expected.length, actual.length);
  let offset = -1;
  for (let i = 0; i < limit; i++) {
    if (expected[i] !== actual[i]) {
      offset = i;
      break;
    }
  }
  if (offset === -1) {
    if (expected.length === actual.length) return null;
    offset = limit;
  }
  let line = 1;
  for (let i = 0; i < offset; i++) {
    if (expected[i] === 10) line++;
  }
  return {
    offset,
    line,
    expectedByte: offset < expected.length ? (expected[offset] ?? null) : null,
    actualByte: offset < actual.length ? (actual[offset] ?? null) : null,
  };
}

function describeByte(value: number | null): string {
  return value === null ? 'EOF' : '0x' + value.toString(16).padStart(2, '0');
}

/**
 * Check one receipt text against the task spec. Pure: no file writes, no clock,
 * no randomness or environment reads. The returned findings are sorted into a
 * deterministic order; ok is true iff there are no findings.
 */
export function checkReceiptText(
  spec: ReceiptTaskSpec,
  receiptText: string,
  options: ReceiptCheckOptions = {},
): ReceiptCheckReport {
  const normalized = receiptText.charCodeAt(0) === 0xfeff ? receiptText.slice(1) : receiptText;
  const lines = normalized.split(/\r?\n/);
  const findings: ReceiptFinding[] = [];

  const frontMatter = scanFrontMatter(lines);
  findings.push(...frontMatter.findings);
  if (frontMatter.hasFrontMatter) {
    for (const field of REQUIRED_FRONT_MATTER_FIELDS) {
      if (!(field in frontMatter.fields)) {
        findings.push({
          code: 'FRONT_MATTER_FIELD_MISSING',
          field,
          line: frontMatter.openingLine,
          message: 'missing required front matter field: ' + field,
        });
      } else if ((frontMatter.fields[field] ?? '').trim() === '') {
        findings.push({
          code: 'FRONT_MATTER_FIELD_EMPTY',
          field,
          line: frontMatter.fieldLines[field] ?? frontMatter.openingLine,
          message: 'required front matter field is empty: ' + field,
        });
      }
    }
    const docType = (frontMatter.fields.doc_type ?? '').trim();
    if (docType !== '' && docType !== 'delivery_receipt') {
      findings.push({
        code: 'FRONT_MATTER_DOC_TYPE_INVALID',
        field: 'doc_type',
        line: frontMatter.fieldLines.doc_type ?? frontMatter.openingLine,
        message: 'front matter doc_type must be delivery_receipt',
      });
    }
  }

  const sections = scanSections(lines, frontMatter.bodyStartIndex);
  const expectedIndex = new Map<string, number>();
  spec.sections.forEach((title, index) => expectedIndex.set(title, index));
  const firstByTitle = new Map<string, ScannedSection>();
  const seenTitles = new Set<string>();
  let maxExpectedIndex = -1;

  for (const section of sections) {
    const expectedAt = expectedIndex.get(section.title);
    if (expectedAt === undefined) {
      findings.push({
        code: 'SECTION_UNEXPECTED',
        section: section.title,
        line: section.line,
        message: 'unexpected section heading: ## ' + section.title,
      });
      continue;
    }
    if (seenTitles.has(section.title)) {
      findings.push({
        code: 'SECTION_DUPLICATE',
        section: section.title,
        line: section.line,
        message: 'duplicate section heading: ## ' + section.title,
      });
      continue;
    }
    seenTitles.add(section.title);
    firstByTitle.set(section.title, section);
    if (expectedAt < maxExpectedIndex) {
      findings.push({
        code: 'SECTION_ORDER',
        section: section.title,
        line: section.line,
        message: 'section is out of order: ## ' + section.title,
      });
    } else {
      maxExpectedIndex = expectedAt;
    }
    if (section.content.trim() === '') {
      findings.push({
        code: 'SECTION_EMPTY',
        section: section.title,
        line: section.line,
        message: 'required section is empty: ## ' + section.title,
      });
    }
  }

  for (const title of spec.sections) {
    if (!seenTitles.has(title)) {
      findings.push({
        code: 'SECTION_MISSING',
        section: title,
        line: 1,
        message: 'missing required section: ## ' + title,
      });
    }
  }

  const criteriaSection = firstByTitle.get(CRITERIA_SECTION_TITLE);
  if (criteriaSection !== undefined && criteriaSection.content.trim() !== '') {
    for (const id of spec.criteria) {
      if (!containsToken(criteriaSection.content, id)) {
        findings.push({
          code: 'CRITERION_MISSING',
          field: id,
          section: CRITERIA_SECTION_TITLE,
          line: criteriaSection.line,
          message: 'criterion ' + id + ' is missing from ## ' + CRITERIA_SECTION_TITLE,
        });
      }
    }
  }

  for (let i = 0; i < lines.length; i++) {
    if ((lines[i] ?? '').includes('待填')) {
      findings.push({
        code: 'PLACEHOLDER_REMAINS',
        line: i + 1,
        message: 'unfilled placeholder 待填 remains on line ' + (i + 1),
      });
    }
  }

  const decisionSection = firstByTitle.get(DECISIONS_SECTION_TITLE);
  if (decisionSection !== undefined && decisionSection.content.trim() !== '') {
    findings.push(...checkDecisionSection(decisionSection.content, decisionSection.contentStartLine));
  }

  const discoverySection = firstByTitle.get(DISCOVERY_SECTION_TITLE);
  if (discoverySection !== undefined && discoverySection.content.trim() !== '') {
    findings.push(...checkDiscoverySection(discoverySection.content, discoverySection.contentStartLine));
  }

  const stdoutBytes = options.stdoutBytes;
  if (stdoutBytes !== undefined) {
    const receiptBytes = options.receiptBytes ?? new TextEncoder().encode(receiptText);
    const difference = findFirstByteDifference(receiptBytes, stdoutBytes);
    if (difference !== null) {
      findings.push({
        code: 'STDOUT_MISMATCH',
        offset: difference.offset,
        line: difference.line,
        message:
          'stdout differs from receipt at byte offset ' +
          difference.offset +
          ' (line ' +
          difference.line +
          '): receipt byte ' +
          describeByte(difference.expectedByte) +
          ', stdout byte ' +
          describeByte(difference.actualByte),
      });
    }
  }

  const deduped: ReceiptFinding[] = [];
  const keys = new Set<string>();
  for (const finding of findings) {
    const key = JSON.stringify([
      finding.code,
      finding.line,
      finding.message,
      finding.field ?? '',
      finding.section ?? '',
      finding.offset ?? -1,
    ]);
    if (keys.has(key)) continue;
    keys.add(key);
    deduped.push(finding);
  }
  deduped.sort((a, b) => {
    if (a.line !== b.line) return a.line - b.line;
    const codeCompare = compareText(a.code, b.code);
    if (codeCompare !== 0) return codeCompare;
    const offsetCompare = (a.offset ?? -1) - (b.offset ?? -1);
    if (offsetCompare !== 0) return offsetCompare;
    const fieldCompare = compareText(a.field ?? '', b.field ?? '');
    if (fieldCompare !== 0) return fieldCompare;
    return compareText(a.message, b.message);
  });

  const report: ReceiptCheckReport = {
    schemaVersion: RECEIPT_HELPER_SCHEMA_VERSION,
    tool: RECEIPT_HELPER_TOOL,
    command: 'check',
    kind: 'preflight',
    ok: deduped.length === 0,
    findings: deduped,
    stdoutCompared: stdoutBytes !== undefined,
    scopeNote: RECEIPT_HELPER_SCOPE_NOTE,
  };
  if (spec.id !== undefined) report.taskId = spec.id;
  return report;
}
