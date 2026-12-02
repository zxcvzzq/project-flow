/**
 * `lesson` command layer: file IO and orchestration only; receipt/ledger
 * parsing and rendering live in `src/core/lesson.ts`.
 *
 * Exit codes are mapped by the CLI:
 * - 0: recorded / nothing new / listed / proposal generated;
 * - 1: content violation (missing section, missing fields, missing
 *   last_verified, duplicate capture, unknown ID);
 * - 2: usage, read, parse (including missing front matter) or write error.
 * No stack traces; `add` uses `<ledger>.lock` beside the ledger for mutual
 * exclusion, reads the full text then atomically appends, and leaves no partial
 * entry on failure; `finally` releases the lock.
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { withLock, LockError } from '../core/lock.ts';
import { ConfigError, loadFlowConfig } from '../core/config.ts';
import { FrontMatterError } from '../core/frontmatter.ts';
import { FlowHomeError, operatorLedgerPath, resolveFlowHome } from '../core/home.ts';
import { formatSensitiveHits, scanSensitiveFinding } from '../core/sanitize.ts';
import {
  LessonConflictError,
  LessonContentError,
  OPERATOR_LEDGER_HEADER,
  appendLessonEntry,
  contentHash,
  findLedgerDefect,
  ledgerJson,
  lessonSuggestJson,
  mergeSuggestionGroups,
  nextLessonId,
  parseKitExperienceTable,
  parseLedger,
  parseLessonReceipt,
  rankKitSuggestions,
  rankLessonSuggestions,
  renderLedgerLine,
  renderLessonEntry,
  renderLessonSuggestionLines,
  renderPromotionProposal,
  sortLedgerEntries,
} from '../core/lesson.ts';
import type {
  KitLessonEntry,
  LessonEntry,
  LessonEntrySource,
  LessonIdPrefix,
  LessonSuggestOperatorStatus,
  LessonSuggestKitStatus,
  LessonSuggestQuery,
  LessonSuggestion,
} from '../core/lesson.ts';

/** Lesson source for `lesson add` / `list`; add defaults to the operator library, list reads all. */
export type LessonTarget = 'operator' | 'project';
export type LessonListSource = LessonTarget | 'all';

/** Operator lesson contains suspected sensitive data: still a content error (exit 1), but nothing is written. */
export class LessonUnsafeError extends LessonContentError {
  constructor(message: string, hint: string, path?: string) {
    super(message, hint, path);
    this.name = 'LessonUnsafeError';
  }
}

export class LessonInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'LessonInputError';
    this.hint = hint;
    this.path = path;
  }
}

/** Default ledger location: `<--dir>/docs/engineering/ledger/经验台账.md`. */
export const DEFAULT_LEDGER_RELATIVE = join('docs', 'engineering', 'ledger', '经验台账.md');

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

interface LedgerOptions {
  /** `--ledger`; defaults to `<--dir>/docs/engineering/ledger/经验台账.md`. */
  ledgerPath?: string;
  /** `--dir`; defaults to the current directory. */
  dir?: string;
  /** Root for relative paths, passed by the CLI as the current directory. */
  cwd: string;
}

function resolveLedgerPath(options: LedgerOptions): string {
  if (options.ledgerPath !== undefined) return resolveFrom(options.cwd, options.ledgerPath);
  const dir = resolveFrom(options.cwd, options.dir ?? '.');
  return join(dir, DEFAULT_LEDGER_RELATIVE);
}

/**
 * Operator ledger path: `$FLOW_HOME/experience/ledger.md`.
 * An invalid FLOW_HOME becomes LessonInputError (exit 2); never falls back and
 * never creates directories.
 */
function resolveOperatorLedgerPath(): string {
  try {
    return operatorLedgerPath(resolveFlowHome());
  } catch (error) {
    if (error instanceof FlowHomeError) {
      throw new LessonInputError(error.message, error.hint);
    }
    throw error;
  }
}

/** Strict read-only operator-library read: missing returns undefined; bad encoding/read errors exit 2. */
function readOperatorLedgerStrict(absolutePath: string): string | undefined {
  try {
    return readLedgerTextStrict(absolutePath);
  } catch (error) {
    if (error instanceof LessonInputError) {
      throw new LessonInputError(
        `Operator lesson library cannot be read: ${error.message}`,
        error.hint,
        absolutePath,
      );
    }
    throw error;
  }
}

/** Plain operator-library read (add/promote): missing returns undefined; read errors exit 2. */
function readOperatorLedgerText(absolutePath: string): string | undefined {
  return readLedgerText(absolutePath);
}

function readReceiptText(absolutePath: string): string {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new LessonInputError(
        'Delivery record not found.',
        'Point --from at an existing delivery-record Markdown; relative paths resolve from the current directory.',
        absolutePath,
      );
    }
    throw new LessonInputError('Delivery record cannot be read.', 'Check file permissions and retry.', absolutePath);
  }
  if (!stats.isFile()) {
    throw new LessonInputError(
      'Delivery record is not a regular file.',
      '--from points at a Markdown file, not a directory.',
      absolutePath,
    );
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LessonInputError(
      `Failed to read delivery record${code === undefined ? '' : ` (${code})`}.`,
      'Confirm the file is readable and retry.',
      absolutePath,
    );
  }
}

/** Read the ledger; missing returns undefined (the caller decides what "no ledger" means). */
function readLedgerText(absolutePath: string): string | undefined {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw new LessonInputError('Ledger cannot be read.', 'Check the ledger path and permissions, then retry.', absolutePath);
  }
  if (!stats.isFile()) {
    throw new LessonInputError(
      'Ledger is not a regular file.',
      '--ledger points at a Markdown file; the default ledger is docs/engineering/ledger/经验台账.md.',
      absolutePath,
    );
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LessonInputError(
      `Failed to read ledger${code === undefined ? '' : ` (${code})`}.`,
      'Confirm the ledger is readable and retry; nothing was written.',
      absolutePath,
    );
  }
}

/**
 * Read-only read for `suggest`: strict UTF-8 decoding; bad bytes mean a
 * corrupted ledger (exit 2) and replacement characters are never searchable.
 * Missing still returns undefined (the caller reports an empty ledger).
 */
function readLedgerTextStrict(absolutePath: string): string | undefined {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return undefined;
    throw new LessonInputError(
      'Ledger cannot be read.',
      'Check the ledger path and permissions, then retry; suggest is read-only and never changes the ledger.',
      absolutePath,
    );
  }
  if (!stats.isFile()) {
    throw new LessonInputError(
      'Ledger is not a regular file.',
      'The ledger must be docs/engineering/ledger/经验台账.md; suggest is read-only and never creates or rewrites files.',
      absolutePath,
    );
  }

  let bytes: Buffer;
  try {
    bytes = readFileSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LessonInputError(
      `Failed to read ledger${code === undefined ? '' : ` (${code})`}.`,
      'Confirm the ledger is readable and retry; suggest is read-only and never changes the ledger.',
      absolutePath,
    );
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new LessonInputError(
      'Ledger is corrupted: not valid UTF-8 text.',
      'Re-save the ledger as UTF-8 and retry; suggest is read-only and never changes the ledger.',
      absolutePath,
    );
  }
}

/** Read + append + single write; directories are created on demand and failures leave no partial entry. */
function writeLedgerText(absolutePath: string, text: string): void {
  try {
    mkdirSync(dirname(absolutePath), { recursive: true });
  } catch {
    throw new LessonInputError(
      'Failed to create the ledger directory.',
      'Confirm the parent directory is writable and retry; nothing was written.',
      absolutePath,
    );
  }
  try {
    writeFileAtomic(absolutePath, text, { force: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new LessonInputError(
      `Failed to write the ledger${code === undefined ? '' : ` (${code})`}.`,
      'Confirm the directory is writable and retry; no partial entry was written.',
      absolutePath,
    );
  }
}

function withContentPath(error: LessonContentError, path: string): LessonContentError {
  if (error.path !== undefined) return error;
  return new LessonContentError(error.message, error.hint, path);
}

export interface AddLessonOptions extends LedgerOptions {
  /** `--from` delivery-record Markdown. */
  fromPath: string;
  /** `--to`: defaults to operator; project keeps legacy behaviour. */
  to?: LessonTarget;
  /** `--allow-unsafe`: write the operator entry even when the redaction scan hits. */
  allowUnsafe?: boolean;
  /** `--break-lock`: remove a stale lock before writing; defaults to false. */
  breakLock?: boolean;
  /** `--no-wait`: fail at once when the lock is held; defaults to waiting 2s. */
  noWait?: boolean;
}

export type AddLessonResult =
  | { kind: 'none' }
  | {
      kind: 'added';
      id: string;
      conclusion: string;
      ledgerPath: string;
      source: LessonTarget;
      /** Non-fatal warnings (e.g. "not redacted, needs review" with `--allow-unsafe`); the CLI writes them to stderr. */
      warnings?: string[];
    };

/**
 * Capture the receipt's "## 本次发现" into a lesson library.
 *
 * - By default writes the operator library `$FLOW_HOME/experience/ledger.md` (OP-xxx);
 * - `--to=project` writes the project ledger (L-xxx, legacy behaviour);
 * - Operator capture runs the redaction scan first; a hit without
 *   `--allow-unsafe` exits 1 and creates/writes nothing;
 * - A section reduced to "无 / 无新增 / 无新增经验" → kind=none, no ledger created;
 * - Missing section/fields/last_verified or an existing content hash →
 *   LessonContentError (exit 1);
 * - Read or front matter parse failures → LessonInputError (exit 2).
 */
export function addLesson(options: AddLessonOptions): AddLessonResult {
  const receiptAbsolute = resolveFrom(options.cwd, options.fromPath);
  const receiptText = readReceiptText(receiptAbsolute);

  let parsed: ReturnType<typeof parseLessonReceipt>;
  try {
    parsed = parseLessonReceipt(receiptText);
  } catch (error) {
    if (error instanceof FrontMatterError) {
      throw new LessonInputError(
        `Delivery record format error: ${error.message}`,
        error.hint,
        receiptAbsolute,
      );
    }
    if (error instanceof LessonContentError) throw withContentPath(error, receiptAbsolute);
    throw error;
  }

  if (parsed.kind === 'none') return { kind: 'none' };

  // An explicit --ledger without --to means the project ledger (legacy use);
  // only --to=operator with --ledger conflicts (never silently ignore --ledger).
  const to: LessonTarget =
    options.to ?? (options.ledgerPath !== undefined ? 'project' : 'operator');
  if (options.to === 'operator' && options.ledgerPath !== undefined) {
    throw new LessonInputError(
      '--ledger is for the project lesson ledger only and cannot be combined with --to=operator.',
      'Omit --ledger when writing the operator library; add --to=project to write a specific project ledger.',
    );
  }

  const ledgerAbsolute =
    to === 'operator' ? resolveOperatorLedgerPath() : resolveLedgerPath(options);

  let warnings: string[] | undefined;
  if (to === 'operator') {
    const hits = scanSensitiveFinding(parsed.finding);
    if (hits.length > 0) {
      const lines = formatSensitiveHits(hits);
      if (options.allowUnsafe !== true) {
        throw new LessonUnsafeError(
          [`Operator lesson contains suspected sensitive data (${hits.length} hit(s)); not recorded:`, ...lines].join('\n'),
          'Redact each hit and retry; if the content is safe to publish, add --allow-unsafe (it prints "not redacted, needs review").',
          ledgerAbsolute,
        );
      }
      warnings = [`Warning: not redacted, needs review (${hits.length} hit(s)); recorded anyway because --allow-unsafe was given.`, ...lines];
    }
  }

  const prefix: LessonIdPrefix = to === 'operator' ? 'OP' : 'L';
  const header = to === 'operator' ? OPERATOR_LEDGER_HEADER : undefined;

  // The lock covers read-check-write so two concurrent adds cannot overwrite each other.
  try {
    return withLock(
      `${ledgerAbsolute}.lock`,
      () => {
        const existing = readLedgerText(ledgerAbsolute);
        const entries = existing === undefined ? [] : parseLedger(existing);

        const hash = contentHash(parsed.finding);
        const duplicate = entries.find((entry) => entry.hash === hash);
        if (duplicate !== undefined) {
          throw new LessonConflictError(
            `Already recorded: content hash ${hash} is already in the ledger (${duplicate.id}).`,
            'The same finding is never appended twice; edit the ledger by hand to change content.',
            ledgerAbsolute,
          );
        }

        const id = nextLessonId(entries, prefix);
        const entryText = renderLessonEntry({
          id,
          finding: parsed.finding,
          source: options.fromPath,
          ...(parsed.verifiedAgainst !== undefined
            ? { verifiedAgainst: parsed.verifiedAgainst }
            : {}),
          date: parsed.lastVerified,
          hash,
        });

        writeLedgerText(
          ledgerAbsolute,
          appendLessonEntry(existing, entryText, header),
        );
        return {
          kind: 'added',
          id,
          conclusion: parsed.finding.conclusion,
          ledgerPath: ledgerAbsolute,
          source: to,
          ...(warnings !== undefined ? { warnings } : {}),
        };
      },
      { waitMs: options.noWait === true ? 0 : 2_000, breakStale: options.breakLock === true, command: 'lesson:add' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new LessonInputError(error.message, error.hint, error.path);
    }
    throw error;
  }
}

export const DEFAULT_LESSON_LIST_LIMIT = 100;

export interface ListLessonsOptions extends LedgerOptions {
  /** Maximum entries returned; defaults to 100. */
  limit?: number;
  /** `--all`: no truncation; wins over limit when both are given. */
  all?: boolean;
  /** `--source`: operator / project / all; defaults to all. */
  source?: LessonListSource;
}

/** Read status of one lesson source; missing is not an error. */
export interface LessonSourceStatus {
  path: string;
  exists: boolean;
  entries: number;
}

/** Listed entry with its source; human output prefixes `[operator]` / `[project]`. */
export interface ListedLessonEntry extends LessonEntry {
  sourceDomain: LessonEntrySource;
}

export interface ListLessonsResult {
  /** Project ledger path (legacy field); still the default project path with `--source=operator`. */
  ledgerPath: string;
  /** Whether the project ledger exists (legacy field). */
  exists: boolean;
  /** Entries after truncation (operator OP- first, project L- after). */
  entries: ListedLessonEntry[];
  /** Human-readable lines, sorted by ID ascending, with a `[source]` prefix. */
  lines: string[];
  /** `--json` text (single line, no indentation), sorted by ID ascending. */
  json: string;
  /** Total before truncation. */
  total: number;
  /** Whether limit or the default cap truncated the list. */
  truncated: boolean;
  operator: LessonSourceStatus;
  project: LessonSourceStatus;
}

export function listLessons(options: ListLessonsOptions): ListLessonsResult {
  const source: LessonListSource = options.source ?? 'all';
  const ledgerAbsolute = resolveLedgerPath(options);
  const needsOperator = source !== 'project';
  const operatorAbsolute = needsOperator ? resolveOperatorLedgerPath() : '';

  const projectText =
    source === 'operator' ? undefined : readLedgerText(ledgerAbsolute);
  const operatorText =
    needsOperator ? readOperatorLedgerText(operatorAbsolute) : undefined;

  const projectEntries = projectText === undefined ? [] : parseLedger(projectText);
  const operatorEntries = operatorText === undefined ? [] : parseLedger(operatorText);

  const annotated: ListedLessonEntry[] = [
    ...operatorEntries.map((entry) => ({ ...entry, sourceDomain: 'operator' as const })),
    ...projectEntries.map((entry) => ({ ...entry, sourceDomain: 'project' as const })),
  ];
  const allEntries = sortLedgerEntries(annotated);
  const limit =
    options.all === true
      ? allEntries.length
      : (options.limit ?? DEFAULT_LESSON_LIST_LIMIT);
  const entries = allEntries.slice(0, Math.max(0, limit));
  const truncated = entries.length < allEntries.length;
  return {
    ledgerPath: ledgerAbsolute,
    exists: projectText !== undefined,
    entries,
    lines: entries.map((entry) => renderLedgerLine(entry, entry.sourceDomain)),
    json: JSON.stringify({ ...ledgerJson(entries), total: allEntries.length, truncated }),
    total: allEntries.length,
    truncated,
    operator: {
      path: operatorAbsolute,
      exists: operatorText !== undefined,
      entries: operatorEntries.length,
    },
    project: {
      path: ledgerAbsolute,
      exists: projectText !== undefined,
      entries: projectEntries.length,
    },
  };
}

export interface SuggestLessonsOptions extends LedgerOptions {
  /** At least one non-empty search criterion; enforced by the CLI. */
  query: LessonSuggestQuery;
  /** Positive integer, enforced by the CLI. */
  limit: number;
  /** `--include-kit`: also search `.flow.json`'s `kit.path/06-通用经验`; defaults to false. */
  includeKit?: boolean;
}

export interface SuggestLessonsResult {
  /** Project ledger path. */
  ledgerPath: string;
  /** Whether the project ledger exists; suggestions may still come from the operator library when it does not. */
  exists: boolean;
  suggestions: LessonSuggestion[];
  /** Human-readable lines (two per suggestion), sorted by score desc then ID asc. */
  lines: string[];
  /** `--json` text (single line, no indentation). */
  json: string;
  limit: number;
  /** Non-fatal warnings (including kit status with `--include-kit`); the CLI writes them to stderr. */
  warnings: string[];
  /** Operator-library status; missing is visible state, not an error. */
  operator: LessonSuggestOperatorStatus;
  /** Present only with `--include-kit`. */
  kit?: LessonSuggestKitStatus;
}

interface KitExperienceRead {
  status: LessonSuggestKitStatus;
  entries: KitLessonEntry[];
}

function unavailableKit(reason: string): KitExperienceRead {
  return { status: { state: 'unavailable', entries: 0, reason }, entries: [] };
}

/**
 * Read starter-kit general lessons: `.flow.json` → `kit.path/06-通用经验/README.md`.
 *
 * Missing/unreadable config, directory or README all return `state=unavailable`
 * with a reason that the caller turns into a visible warning; never throws,
 * creates files or writes the starter kit.
 */
function readKitExperience(projectDir: string): KitExperienceRead {
  const configPath = join(projectDir, '.flow.json');
  let kitPath: string;
  try {
    kitPath = loadFlowConfig(projectDir).kit.path;
  } catch (error) {
    const reason = error instanceof ConfigError ? error.message : String(error);
    return unavailableKit(`Cannot read ${configPath}: ${reason}`);
  }

  const kitRoot = isAbsolute(kitPath) ? kitPath : resolve(projectDir, kitPath);
  const kitDir = join(kitRoot, '06-通用经验');
  const readme = join(kitDir, 'README.md');

  let dirStats: Stats;
  try {
    dirStats = statSync(kitDir);
  } catch {
    return unavailableKit(`Starter-kit general-lesson directory does not exist: ${kitDir}`);
  }
  if (!dirStats.isDirectory()) {
    return unavailableKit(`Starter-kit general-lesson path is not a directory: ${kitDir}`);
  }

  let readmeStats: Stats;
  try {
    readmeStats = statSync(readme);
  } catch {
    return unavailableKit(`Starter-kit general-lesson README does not exist: ${readme}`);
  }
  if (!readmeStats.isFile()) {
    return unavailableKit(`Starter-kit general-lesson README is not a regular file: ${readme}`);
  }

  let text: string;
  try {
    text = readFileSync(readme, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    return unavailableKit(`Failed to read starter-kit general-lesson README${code === undefined ? '' : ` (${code})`}: ${readme}`);
  }

  const entries = parseKitExperienceTable(text);
  return {
    status: { state: 'ok', path: kitDir, readme, entries: entries.length },
    entries,
  };
}

/**
 * Read-only search: read ledgers → check corruption → rank by criteria → top limit.
 * With `--include-kit`, also read the starter-kit `06-通用经验`; sources merge
 * before the limit applies. Never adopts a lesson, edits a ledger or writes the
 * kit; a missing ledger/kit is not an error (exit 0), but an unavailable kit must
 * produce a visible warning, never a silent "no hits".
 */
export function suggestLessons(options: SuggestLessonsOptions): SuggestLessonsResult {
  const ledgerAbsolute = resolveLedgerPath(options);
  const existing = readLedgerTextStrict(ledgerAbsolute);
  const operatorLedgerAbsolute = resolveOperatorLedgerPath();
  const operatorText = readOperatorLedgerStrict(operatorLedgerAbsolute);

  let projectEntries: LessonEntry[] = [];
  if (existing !== undefined) {
    const defect = findLedgerDefect(existing);
    if (defect !== undefined) {
      throw new LessonInputError(
        `Ledger is corrupted: ${defect}`,
        'Fix the ledger by hand and retry; suggest is read-only and never changes the ledger.',
        ledgerAbsolute,
      );
    }
    projectEntries = parseLedger(existing);
  }

  let operatorEntries: LessonEntry[] = [];
  if (operatorText !== undefined) {
    const defect = findLedgerDefect(operatorText);
    if (defect !== undefined) {
      throw new LessonInputError(
        `Operator lesson library is corrupted: ${defect}`,
        'Fix or remove the operator lesson library and retry; suggest is read-only and never changes files.',
        operatorLedgerAbsolute,
      );
    }
    operatorEntries = parseLedger(operatorText);
  }

  const operator: LessonSuggestOperatorStatus = {
    state: operatorText === undefined ? 'missing' : 'ok',
    path: operatorLedgerAbsolute,
    entries: operatorEntries.length,
  };

  const operatorSuggestions = rankLessonSuggestions(
    operatorEntries,
    options.query,
    options.limit,
    'operator',
  );
  const projectSuggestions = rankLessonSuggestions(
    projectEntries,
    options.query,
    options.limit,
    'project',
  );

  if (options.includeKit !== true) {
    const suggestions = mergeSuggestionGroups(
      [
        { source: 'operator', suggestions: operatorSuggestions },
        { source: 'project', suggestions: projectSuggestions },
      ],
      options.limit,
    );
    return {
      ledgerPath: ledgerAbsolute,
      exists: existing !== undefined,
      suggestions,
      lines: suggestions.flatMap((suggestion) => renderLessonSuggestionLines(suggestion)),
      json: JSON.stringify(lessonSuggestJson(suggestions, options.limit, { operator })),
      limit: options.limit,
      warnings: [],
      operator,
    };
  }

  const warnings: string[] = [];
  if (existing === undefined) {
    warnings.push(`Warning: project ledger does not exist (${ledgerAbsolute}); this search covered the operator library and starter-kit general lessons.`);
  }

  const projectDir = resolveFrom(options.cwd, options.dir ?? '.');
  const kit = readKitExperience(projectDir);
  if (kit.status.state === 'unavailable') {
    warnings.push(
      `Warning: starter-kit general lessons were not searched (${kit.status.reason ?? 'reason unknown'}); results from other sources are still returned.`,
    );
  } else if (kit.entries.length === 0) {
    warnings.push(
      `Warning: no entries parsed from starter-kit 06-通用经验/README.md (${kit.status.readme ?? ''}); results from other sources are still returned.`,
    );
  }

  const kitSuggestions = rankKitSuggestions(kit.entries, options.query, options.limit);
  const suggestions = mergeSuggestionGroups(
    [
      { source: 'operator', suggestions: operatorSuggestions },
      { source: 'project', suggestions: projectSuggestions },
      { source: 'kit', suggestions: kitSuggestions },
    ],
    options.limit,
  );
  return {
    ledgerPath: ledgerAbsolute,
    exists: existing !== undefined,
    suggestions,
    lines: suggestions.flatMap((suggestion) => renderLessonSuggestionLines(suggestion)),
    json: JSON.stringify(
      lessonSuggestJson(suggestions, options.limit, {
        operator,
        kit: kit.status,
        warnings,
      }),
    ),
    limit: options.limit,
    warnings,
    operator,
    kit: kit.status,
  };
}

export interface PromoteLessonOptions extends LedgerOptions {
  /** `--id`, e.g. L-001 / OP-001; must match the ID in that library exactly. */
  id: string;
  /** `--out`; write a file when given, otherwise return Markdown only. */
  outPath?: string;
  /** `--force`: allow overwriting an existing `--out`. */
  force: boolean;
}

export interface PromoteLessonResult {
  id: string;
  /** Source library of the proposal. */
  source: LessonEntrySource;
  markdown: string;
  /** Present only after a successful `--out` write; absolute path. */
  outPath?: string;
}

function formatAvailableIds(entries: readonly LessonEntry[]): string {
  if (entries.length === 0) return 'none';
  return sortLedgerEntries(entries)
    .map((entry) => entry.id)
    .join(', ');
}

function writeProposalFile(absolutePath: string, markdown: string, force: boolean): void {
  if (existsSync(absolutePath)) {
    let stats: Stats;
    try {
      stats = statSync(absolutePath);
    } catch {
      throw new LessonInputError(
        'Cannot inspect the output path.',
        'Confirm --out and its parent directory are readable and retry.',
        absolutePath,
      );
    }
    if (stats.isDirectory()) {
      throw new LessonInputError(
        'Output path is a directory, not a file.',
        '--out must be a file path, including the file name.',
        absolutePath,
      );
    }
    if (!force) {
      throw new LessonInputError(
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
    throw new LessonInputError(
      'Output directory does not exist.',
      'Create the output directory first, or choose another --out path.',
      absolutePath,
    );
  }
  if (!parentStats.isDirectory()) {
    throw new LessonInputError('Output directory is not a directory.', 'Choose another --out path.', absolutePath);
  }

  try {
    // Without --force use 'wx': a concurrent creation after the check is never silently overwritten.
    writeFileSync(absolutePath, markdown, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new LessonInputError(
        'Output file already exists.',
        'Add --force to overwrite, or choose another --out path.',
        absolutePath,
      );
    }
    throw new LessonInputError(
      `Failed to write the proposal${code === undefined ? '' : ` (${code})`}.`,
      'Confirm the output path is writable and retry; existing files were not modified.',
      absolutePath,
    );
  }
}

/**
 * Generate a starter-kit promotion proposal: read the ledger, find the ID,
 * render Markdown and optionally write `--out`. Never writes the starter kit or
 * changes ledger status; an unknown ID → LessonContentError (exit 1).
 */
export function promoteLesson(options: PromoteLessonOptions): PromoteLessonResult {
  const operator = /^OP-\d+$/.test(options.id);
  if (operator && options.ledgerPath !== undefined) {
    throw new LessonInputError(
      '--ledger is for the project lesson ledger only; OP-xxx always reads the operator lesson library.',
      'Remove --ledger, or change --id to an L-xxx from the project ledger.',
    );
  }

  const source: LessonEntrySource = operator ? 'operator' : 'project';
  const ledgerAbsolute = operator ? resolveOperatorLedgerPath() : resolveLedgerPath(options);
  const existing = operator
    ? readOperatorLedgerText(ledgerAbsolute)
    : readLedgerText(ledgerAbsolute);
  if (existing === undefined) {
    const label = operator ? 'operator lesson library' : 'ledger';
    throw new LessonContentError(
      `${label} has no ${options.id}: ${ledgerAbsolute} does not exist.`,
      operator
        ? 'Record the entry in the operator library first (plain flow lesson add writes there).'
        : 'Run flow lesson add --to=project first, or point --ledger at the right ledger.',
      ledgerAbsolute,
    );
  }

  const entries = parseLedger(existing);
  const entry = entries.find((item) => item.id === options.id);
  if (entry === undefined) {
    const label = operator ? 'operator lesson library' : 'ledger';
    throw new LessonContentError(
      `${label} has no ${options.id} (available: ${formatAvailableIds(entries)}).`,
      operator
        ? 'Run flow lesson list --source=operator to see available IDs; OP-xxx must match exactly.'
        : 'Run flow lesson list --source=project to see available IDs; --id must match the ledger exactly, e.g. L-001.',
      ledgerAbsolute,
    );
  }

  const markdown = renderPromotionProposal(entry, source);
  if (options.outPath === undefined) {
    return { id: entry.id, source, markdown };
  }

  const outAbsolute = resolveFrom(options.cwd, options.outPath);
  writeProposalFile(outAbsolute, markdown, options.force);
  return { id: entry.id, source, markdown, outPath: outAbsolute };
}
