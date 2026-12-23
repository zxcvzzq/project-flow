/**
 * Pure core of `flow task preflight` (PF-CLI-AUTO-PREFLIGHT-01).
 *
 * No filesystem, child_process, network, clock or random calls live here: the read-only command
 * layer (src/commands/task-preflight.ts) reads the task package, the paired task book and optional
 * frozen input observations and hands them to `preflightTaskPackage(options)`.
 *
 * It reuses (never re-implements) the shared task-package validator results, validateAuthoring and
 * the canonical joint digest. Everything returned is an error finding (exit 1) - never a mutation.
 */
import { AuthoringError, validateAuthoring } from './authoring.ts';
import {
  canonicalAuthoringTaskBookDigest,
  canonicalPlanningPackageDigest,
} from './authoring-source-evidence.ts';
import { matchesAny, normalizePath } from './glob.ts';

export const TASK_PREFLIGHT_COMMAND = 'task-preflight' as const;
export const TASK_PREFLIGHT_BOUNDARY = 'author-preflight-only' as const;

export interface TaskPreflightFinding {
  severity: 'error' | 'warning';
  code: string;
  field: string;
  message: string;
  fix?: string;
}

export interface TaskPreflightFrozenInputDeclaration {
  path: string;
  sha256: string;
  note?: string;
}

/** Filesystem facts the command layer observed for one declared frozen input path (never followed). */
export interface TaskPreflightFrozenFileFacts {
  lstat: 'file' | 'missing' | 'symlink' | 'other' | 'unreadable';
  realPathInsideDir: boolean | null;
  actualSha256: string | null;
  detail?: string;
}

export interface TaskPreflightBookSnapshot {
  /** Resolved candidate path, or null when no candidate exists (e.g. task id is not readable). */
  path: string | null;
  state: 'read' | 'missing' | 'unreadable' | 'invalid_utf8';
  raw: string | null;
  /** True when --book was given explicitly; an explicitly requested missing book is always an error. */
  explicit: boolean;
}

export interface TaskPreflightValidationSnapshot {
  errors: readonly TaskPreflightFinding[];
  warnings: readonly string[];
}

export interface TaskPreflightOptions {
  taskPath: string;
  taskRaw: string;
  validation: TaskPreflightValidationSnapshot;
  book: TaskPreflightBookSnapshot | null;
  cliFrozenInputs: readonly TaskPreflightFrozenInputDeclaration[] | null;
  /** Keyed by the declared path verbatim; absent entries are treated as missing. */
  frozenFileFacts: Readonly<Record<string, TaskPreflightFrozenFileFacts>>;
  warnings?: readonly string[];
}

export interface TaskPreflightAuthoringReport {
  status: 'skipped' | 'passed' | 'failed';
  reason?: string;
  seat?: string;
  outputRef?: string;
  waiver?: boolean;
  declaredContentSha256?: string | null;
  bookContentSha256?: string | null;
  recomputedContentSha256?: string | null;
}

export interface TaskPreflightFrozenInputItemReport {
  path: string;
  sha256: string | null;
  note?: string;
  sources: Array<'task' | 'cli'>;
  status: 'passed' | 'failed';
  actualSha256: string | null;
  codes: string[];
}

export interface TaskPreflightFrozenInputsReport {
  status: 'skipped' | 'passed' | 'failed';
  reason?: string;
  checked: number;
  items: TaskPreflightFrozenInputItemReport[];
}

export interface TaskPreflightReport {
  schemaVersion: 1;
  ok: boolean;
  command: typeof TASK_PREFLIGHT_COMMAND;
  boundary: typeof TASK_PREFLIGHT_BOUNDARY;
  taskPath: string;
  bookPath: string | null;
  taskId: string | null;
  role: string | null;
  planVersion: number | null;
  authoring: TaskPreflightAuthoringReport;
  frozenInputs: TaskPreflightFrozenInputsReport;
  findings: TaskPreflightFinding[];
  warnings: string[];
}

export interface TaskPreflightFrozenMergeEntry {
  path: string;
  /** null when one path is declared with conflicting sha256 values. */
  sha256: string | null;
  declaredSha256s: string[];
  note?: string;
  sources: Array<'task' | 'cli'>;
  conflict: boolean;
}

export interface TaskPreflightFrozenMergeResult {
  declared: boolean;
  entries: TaskPreflightFrozenMergeEntry[];
  findings: TaskPreflightFinding[];
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorFinding(code: string, field: string, message: string, fix?: string): TaskPreflightFinding {
  return fix === undefined ? { severity: 'error', code, field, message } : { severity: 'error', code, field, message, fix };
}

/** Mirrors the exec-contract placeholder regex exactly (double braces, same line). */
const DOUBLE_BRACE_PLACEHOLDER = /\{\{[^{}\r\n]*\}\}/gu;

function isFillPlaceholder(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === '待填' || trimmed === '<待填>';
}

function lineNumberAt(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i += 1) if (text.charCodeAt(i) === 10) line += 1;
  return line;
}

function scanDoubleBrace(text: string, origin: 'task' | 'book', findings: TaskPreflightFinding[]): void {
  DOUBLE_BRACE_PLACEHOLDER.lastIndex = 0;
  for (const match of text.matchAll(DOUBLE_BRACE_PLACEHOLDER)) {
    const index = match.index ?? 0;
    findings.push(
      errorFinding(
        'UNRESOLVED_PLACEHOLDER',
        origin,
        `unresolved double-brace placeholder in ${origin} at line ${lineNumberAt(text, index)}: ${match[0].slice(0, 120)}`,
        `Replace ${match[0].slice(0, 80)} with the concrete value before dispatch.`,
      ),
    );
  }
}

function walkTaskStringLeaves(
  value: unknown,
  path: string,
  visit: (field: string, value: string) => void,
): void {
  if (typeof value === 'string') {
    visit(path, value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkTaskStringLeaves(item, `${path}[${index}]`, visit));
    return;
  }
  if (isPlainRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      walkTaskStringLeaves(child, path === '' ? key : `${path}.${key}`, visit);
    }
  }
}

function unquoteYamlScalar(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed;
    } catch {
      // fall through to a plain unquote
    }
    return trimmed.slice(1, -1);
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replace(/''/gu, "'");
  }
  return trimmed;
}

interface BookFrontMatter {
  present: boolean;
  closeLine: number;
  values: Map<string, string>;
}

function parseBookFrontMatter(lines: readonly string[]): BookFrontMatter {
  const values = new Map<string, string>();
  if (lines[0] !== '---') return { present: false, closeLine: -1, values };
  let closeLine = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i] === '---') {
      closeLine = i;
      break;
    }
  }
  if (closeLine < 2) return { present: false, closeLine, values };
  const stack: Array<{ indent: number; key: string }> = [];
  for (let i = 1; i < closeLine; i += 1) {
    const line = lines[i] ?? '';
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const match = /^(\s*)([A-Za-z0-9_][A-Za-z0-9_.-]*):(?:\s*(.*))?$/u.exec(line);
    if (match === null) continue;
    const indent = (match[1] ?? '').length;
    const key = match[2] ?? '';
    const rawValue = (match[3] ?? '').trim();
    while (stack.length > 0 && (stack[stack.length - 1]?.indent ?? -1) >= indent) stack.pop();
    const prefix = stack.map((item) => item.key).join('.');
    const dotted = prefix === '' ? key : `${prefix}.${key}`;
    stack.push({ indent, key });
    values.set(dotted, unquoteYamlScalar(rawValue));
  }
  return { present: true, closeLine, values };
}

const TASK_ID_TOKEN = /\b[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+\b/gu;

function otherTaskIdsIn(text: string, taskId: string): string[] {
  TASK_ID_TOKEN.lastIndex = 0;
  const found: string[] = [];
  for (const match of text.matchAll(TASK_ID_TOKEN)) {
    const token = match[0];
    if (token !== taskId && !found.includes(token)) found.push(token);
  }
  return found;
}

function scanStaleTaskId(
  text: unknown,
  field: string,
  taskId: string,
  findings: TaskPreflightFinding[],
  label: string,
): void {
  if (typeof text !== 'string') return;
  const others = otherTaskIdsIn(text, taskId);
  if (others.length === 0) return;
  findings.push(
    errorFinding(
      'STALE_TASK_ID',
      field,
      `${label} still references another task id (${others.join(', ')}); only ${taskId} is bound to this package.`,
      `Use the current task id ${taskId} for evidence, receipt and output_ref paths; keep historical references only in required_reading/forbidden_paths/dependencies.`,
    ),
  );
}

const FROZEN_SHA256 = /^[a-f0-9]{64}$/u;

/** Safe repository-relative POSIX path: no NUL, no absolute drive/root, no `..` segment. */
export function isSafeFrozenInputPath(rawPath: string): boolean {
  if (rawPath.length === 0 || rawPath.includes('\0')) return false;
  if (rawPath.startsWith('/') || rawPath.startsWith('\\') || /^[A-Za-z]:/u.test(rawPath)) return false;
  const segments = rawPath.replace(/\\/gu, '/').split('/');
  return segments.every((segment) => segment !== '..');
}

export function mergeTaskPreflightFrozenInputs(
  taskFrozenValue: unknown,
  cliInputs: readonly TaskPreflightFrozenInputDeclaration[] | null,
): TaskPreflightFrozenMergeResult {
  const findings: TaskPreflightFinding[] = [];
  const raw: Array<{ path: string; sha256: string; note?: string; source: 'task' | 'cli' }> = [];
  const declared = taskFrozenValue !== undefined || cliInputs !== null;
  if (taskFrozenValue !== undefined) {
    if (!Array.isArray(taskFrozenValue)) {
      findings.push(
        errorFinding(
          'FROZEN_INPUT_DECLARATION_INVALID',
          'frozen_inputs',
          'frozen_inputs must be an array of { path, sha256, note? } declarations.',
        ),
      );
    } else {
      taskFrozenValue.forEach((item, index) => {
        if (!isPlainRecord(item)) {
          findings.push(
            errorFinding('FROZEN_INPUT_DECLARATION_INVALID', `frozen_inputs[${index}]`, 'frozen_inputs entry must be an object.'),
          );
          return;
        }
        const path = item.path;
        const sha256 = item.sha256;
        const note = item.note;
        if (typeof path !== 'string' || path === '' || typeof sha256 !== 'string' || sha256 === '') {
          findings.push(
            errorFinding(
              'FROZEN_INPUT_DECLARATION_INVALID',
              `frozen_inputs[${index}]`,
              'frozen_inputs entry must have non-empty string path and sha256.',
            ),
          );
          return;
        }
        if (note !== undefined && typeof note !== 'string') {
          findings.push(
            errorFinding('FROZEN_INPUT_DECLARATION_INVALID', `frozen_inputs[${index}].note`, 'frozen_inputs note must be a string when present.'),
          );
          return;
        }
        raw.push(note === undefined ? { path, sha256, source: 'task' } : { path, sha256, note, source: 'task' });
      });
    }
  }
  if (cliInputs !== null) {
    for (const item of cliInputs) raw.push(item.note === undefined ? { path: item.path, sha256: item.sha256, source: 'cli' } : { path: item.path, sha256: item.sha256, note: item.note, source: 'cli' });
  }
  const byPath = new Map<string, typeof raw>();
  for (const item of raw) {
    const bucket = byPath.get(item.path);
    if (bucket === undefined) byPath.set(item.path, [item]);
    else bucket.push(item);
  }
  const entries: TaskPreflightFrozenMergeEntry[] = [];
  for (const [path, items] of byPath) {
    const declaredSha256s: string[] = [];
    const sources: Array<'task' | 'cli'> = [];
    for (const item of items) {
      if (!declaredSha256s.includes(item.sha256)) declaredSha256s.push(item.sha256);
      if (!sources.includes(item.source)) sources.push(item.source);
    }
    const note = items.find((item) => item.note !== undefined)?.note;
    if (declaredSha256s.length > 1) {
      findings.push(
        errorFinding(
          'FROZEN_INPUT_CONFLICT',
          'frozen_inputs',
          `frozen input ${JSON.stringify(path)} is declared with conflicting sha256 values: ${declaredSha256s.join(', ')}.`,
          'Declare each frozen input path with exactly one sha256 value across the task package and --frozen-inputs.',
        ),
      );
      entries.push({ path, sha256: null, declaredSha256s, sources, conflict: true, ...(note === undefined ? {} : { note }) });
    } else {
      const only = declaredSha256s[0] ?? '';
      entries.push({ path, sha256: only, declaredSha256s, sources, conflict: false, ...(note === undefined ? {} : { note }) });
    }
  }
  return { declared, entries, findings };
}

interface ParsedTaskShape {
  taskId: string | null;
  role: string | null;
  planVersion: number | null;
  task: Record<string, unknown> | null;
}

function readTaskShape(taskRaw: string): ParsedTaskShape {
  let parsed: unknown;
  try {
    parsed = JSON.parse(taskRaw);
  } catch {
    parsed = undefined;
  }
  const task = isPlainRecord(parsed) ? parsed : null;
  return {
    taskId: task !== null && typeof task.id === 'string' ? task.id : null,
    role: task !== null && typeof task.role === 'string' ? task.role : null,
    planVersion: task !== null && typeof task.plan_version === 'number' ? task.plan_version : null,
    task,
  };
}

export function preflightTaskPackage(options: TaskPreflightOptions): TaskPreflightReport {
  const findings: TaskPreflightFinding[] = [];
  const warnings: string[] = [];
  for (const warning of options.validation.warnings) warnings.push(warning);
  for (const warning of options.warnings ?? []) warnings.push(warning);
  for (const issue of options.validation.errors) {
    findings.push(
      issue.fix === undefined
        ? { severity: issue.severity, code: issue.code, field: issue.field, message: issue.message }
        : { severity: issue.severity, code: issue.code, field: issue.field, message: issue.message, fix: issue.fix },
    );
  }

  const shape = readTaskShape(options.taskRaw);
  const task = shape.task;
  const taskId = shape.taskId;
  const taskObject = task ?? {};
  const taskHasAuthoring = task !== null && task.authoring !== undefined;

  // 1) Unresolved double-brace placeholders in the task JSON and the raw task book text.
  scanDoubleBrace(options.taskRaw, 'task', findings);
  const book = options.book;
  const bookRaw = book !== null && book.state === 'read' ? book.raw : null;
  if (bookRaw !== null) scanDoubleBrace(bookRaw, 'book', findings);

  // 2) Leaf string values of the task JSON must not be 待填 / <待填>.
  walkTaskStringLeaves(task, '', (field, value) => {
    if (isFillPlaceholder(value)) {
      findings.push(
        errorFinding(
          'UNRESOLVED_PLACEHOLDER',
          field === '' ? '(root)' : field,
          `unresolved placeholder value ${JSON.stringify(value)} at ${field === '' ? '(root)' : field}.`,
          'Fill the field with the concrete value before dispatch.',
        ),
      );
    }
  });

  // 3) Book snapshot handling (missing / unreadable / invalid UTF-8 / read).
  const declared = taskHasAuthoring;
  let bookFrontMatter: BookFrontMatter = { present: false, closeLine: -1, values: new Map() };
  let bookLines: string[] = [];
  let bookDigest: string | null = null;
  let bookH1: string | null = null;
  let bookReadOk = false;
  if (book !== null) {
    if (book.state === 'missing') {
      if (declared || book.explicit) {
        findings.push(
          errorFinding('BOOK_MISSING', 'book', `task book not found: ${book.path ?? '(unknown path)'}.`, 'Create the paired task book at --book or next to the task package as 任务书-<id>.md.'),
        );
      } else {
        warnings.push(`task book not found at ${book.path ?? '(unknown path)'}; book identity and placeholder checks were skipped (authoring not declared).`);
      }
    } else if (book.state === 'unreadable') {
      findings.push(errorFinding('BOOK_UNREADABLE', 'book', `task book is not a readable regular file: ${book.path ?? '(unknown path)'}.`));
    } else if (book.state === 'invalid_utf8') {
      findings.push(errorFinding('BOOK_ENCODING_INVALID', 'book', `task book is not strict UTF-8: ${book.path ?? '(unknown path)'}.`));
    } else if (book.raw !== null) {
      bookReadOk = true;
      const raw = book.raw;
      if (raw.includes('\r')) {
        findings.push(errorFinding('BOOK_ENCODING_INVALID', 'book', 'task book must use pure LF line endings (CR/CRLF found).'));
      }
      if (raw.includes('\0')) {
        findings.push(errorFinding('BOOK_ENCODING_INVALID', 'book', 'task book must not contain NUL bytes.'));
      }
      if (raw.startsWith('\uFEFF')) {
        findings.push(errorFinding('BOOK_ENCODING_INVALID', 'book', 'task book must not start with a UTF-8 BOM.'));
      }
      bookLines = raw.split('\n');
      bookFrontMatter = parseBookFrontMatter(bookLines);
      if (!bookFrontMatter.present) {
        if (declared) {
          findings.push(errorFinding('BOOK_FRONTMATTER_INVALID', 'book', 'task book must start with a --- frontmatter block closed by a --- line.'));
        } else {
          warnings.push('task book has no leading --- frontmatter; book identity checks were skipped (authoring not declared).');
        }
      } else {
        const closeLine = bookFrontMatter.closeLine;
        if (declared) {
        const fmLines = bookLines.slice(1, closeLine);
        const digestCandidates: number[] = [];
        fmLines.forEach((line, index) => {
          if (/^\s*['"]?content_sha256['"]?\s*:/u.test(line)) digestCandidates.push(index + 1);
        });
        if (digestCandidates.length === 0) {
          findings.push(errorFinding('BOOK_CONTENT_SHA256_MISSING', 'book', 'task book frontmatter has no content_sha256 line.'));
        } else if (digestCandidates.length > 1) {
          findings.push(errorFinding('BOOK_CONTENT_SHA256_DUPLICATE', 'book', `task book frontmatter must have exactly one content_sha256 line (found ${digestCandidates.length}).`));
        } else {
          const digestLine = bookLines[digestCandidates[0] ?? -1] ?? '';
          const digestMatch = /^( {2})?content_sha256: ([a-f0-9]{64})$/u.exec(digestLine);
          let digestLineOk = digestMatch !== null;
          if (digestMatch !== null && digestMatch[1] !== undefined) {
            let parent: string | undefined;
            for (let i = digestCandidates[0]! - 1; i >= 1; i -= 1) {
              const candidate = bookLines[i] ?? '';
              if (/^[^ \t#]/u.test(candidate)) {
                parent = candidate;
                break;
              }
            }
            if (parent !== 'authoring:') digestLineOk = false;
          }
          if (digestMatch === null || !digestLineOk) {
            findings.push(
              errorFinding('BOOK_CONTENT_SHA256_INVALID', 'book', 'task book content_sha256 line must be exactly `  content_sha256: <64 lowercase hex>` under authoring: (or one top-level line).'),
            );
          } else {
            bookDigest = digestMatch[2] ?? null;
          }
        }
        }
        for (const [key, value] of bookFrontMatter.values) {
          if (isFillPlaceholder(value)) {
            findings.push(
              errorFinding(
                'UNRESOLVED_PLACEHOLDER',
                `book.frontmatter.${key}`,
                `unresolved placeholder value ${JSON.stringify(value)} at task book frontmatter field ${key}.`,
              ),
            );
          }
        }
        for (let i = closeLine + 1; i < bookLines.length; i += 1) {
          const line = bookLines[i] ?? '';
          if (/^#\s+/u.test(line)) {
            bookH1 = line;
            break;
          }
        }
      }
    }
  }

  // 4) Stale other-task ids (only in binding-bearing fields - historical references stay legal).
  if (taskId !== null) {
    const allowed = Array.isArray(taskObject.allowed_paths) ? taskObject.allowed_paths : [];
    allowed.forEach((entry, index) => {
      if (typeof entry === 'string') scanStaleTaskId(entry, `allowed_paths[${index}]`, taskId, findings, 'allowed_paths entry');
    });
    const criteria = Array.isArray(taskObject.criteria) ? taskObject.criteria : [];
    criteria.forEach((criterion, index) => {
      if (!isPlainRecord(criterion)) return;
      const evidence = criterion.evidence;
      if (typeof evidence === 'string') scanStaleTaskId(evidence, `criteria[${index}].evidence`, taskId, findings, 'criteria evidence');
      else if (Array.isArray(evidence)) {
        evidence.forEach((entry, eIndex) => {
          if (typeof entry === 'string') scanStaleTaskId(entry, `criteria[${index}].evidence[${eIndex}]`, taskId, findings, 'criteria evidence');
        });
      }
    });
    const outputSchema = taskObject.output_schema;
    if (isPlainRecord(outputSchema)) {
      scanStaleTaskId(outputSchema.receipt, 'output_schema.receipt', taskId, findings, 'output_schema.receipt');
    }
    if (isPlainRecord(taskObject.authoring)) {
      scanStaleTaskId(taskObject.authoring.output_ref, 'authoring.output_ref', taskId, findings, 'authoring.output_ref');
    }
    if (bookReadOk) {
      if (bookFrontMatter.present) {
        const fmTitle = bookFrontMatter.values.get('title');
        scanStaleTaskId(fmTitle, 'book.title', taskId, findings, 'task book frontmatter title');
        scanStaleTaskId(bookFrontMatter.values.get('authoring.output_ref'), 'book.authoring.output_ref', taskId, findings, 'task book authoring.output_ref');
      }
      if (bookH1 !== null) scanStaleTaskId(bookH1, 'book.h1', taskId, findings, 'task book H1');
    }
  }

  // 5) Authoring declaration: validateAuthoring + canonical joint digest.
  let jointDigest: string | null = null;
  let planningDigest: string | null = null;
  let taskDeclaredDigest: string | null = null;
  let authoringSeat: string | undefined;
  let authoringOutputRef: string | undefined;
  let authoringWaiver: boolean | undefined;
  if (taskHasAuthoring && task !== null) {
    const authoringRaw = task.authoring;
    if (isPlainRecord(authoringRaw)) {
      if (typeof authoringRaw.seat === 'string') authoringSeat = authoringRaw.seat;
      if (typeof authoringRaw.output_ref === 'string') authoringOutputRef = authoringRaw.output_ref;
      authoringWaiver = authoringRaw.waiver !== undefined;
      if (typeof authoringRaw.content_sha256 === 'string') taskDeclaredDigest = authoringRaw.content_sha256;
    }
    try {
      validateAuthoring(task.authoring, {
        id: taskId ?? '',
        ...(shape.planVersion !== null ? { planVersion: shape.planVersion } : {}),
        requireDeclaration: true,
      });
    } catch (error) {
      if (error instanceof AuthoringError) {
        findings.push(errorFinding('AUTHORING_INVALID', error.field, error.message));
      } else {
        findings.push(errorFinding('AUTHORING_INVALID', 'authoring', error instanceof Error ? error.message : String(error)));
      }
    }
    try {
      planningDigest = canonicalPlanningPackageDigest(options.taskRaw);
    } catch {
      planningDigest = null;
    }
    if (bookRaw !== null) {
      try {
        jointDigest = canonicalAuthoringTaskBookDigest(options.taskRaw, bookRaw);
      } catch (error) {
        findings.push(
          errorFinding(
            'AUTHORING_DIGEST_INVALID',
            'authoring.content_sha256',
            `canonical joint digest could not be recomputed: ${error instanceof Error ? error.message : String(error)}`,
          ),
        );
      }
    }
    if (planningDigest !== null) {
      const taskOnly = taskDeclaredDigest === planningDigest && taskDeclaredDigest !== jointDigest;
      const bookOnly = bookDigest === planningDigest && bookDigest !== jointDigest;
      if (taskOnly || bookOnly) {
        findings.push(
          errorFinding(
            'LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE',
            taskOnly ? 'authoring.content_sha256' : 'book.content_sha256',
            'the declared content_sha256 equals canonicalPlanningPackageDigest (planning-only self-digest); it is not a canonical joint task-package + task-book digest and must not be accepted.',
            'Recompute the canonical joint digest with canonicalAuthoringTaskBookDigest(taskRaw, bookRaw) and write the same value in the task package and the task book.',
          ),
        );
      }
    }
    if (jointDigest !== null) {
      if (taskDeclaredDigest !== null && taskDeclaredDigest !== jointDigest) {
        findings.push(
          errorFinding(
            'AUTHORING_DIGEST_MISMATCH',
            'authoring.content_sha256',
            `task package authoring.content_sha256 (${taskDeclaredDigest}) does not equal the canonical joint digest ${jointDigest}.`,
            'Recompute canonicalAuthoringTaskBookDigest(taskRaw, bookRaw) and update the task package and task book digest lines together.',
          ),
        );
      }
      if (bookDigest !== null && bookDigest !== jointDigest) {
        findings.push(
          errorFinding(
            'AUTHORING_DIGEST_MISMATCH',
            'book.content_sha256',
            `task book content_sha256 (${bookDigest}) does not equal the canonical joint digest ${jointDigest}.`,
          ),
        );
      }
    }
  }

  // 6) Book <-> package identity binding (checked only when the book was read).
  if (bookReadOk && bookFrontMatter.present) {
    if (taskId !== null) {
      if (bookH1 === null) {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.h1', 'task book has no level-1 heading; H1 must bind the current task id.'));
      } else if (!bookH1.includes(taskId)) {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.h1', `task book H1 does not contain the current task id ${taskId}: ${bookH1.slice(0, 160)}`));
      }
    }
    const fmTitle = bookFrontMatter.values.get('title');
    const taskTitle = task !== null && typeof task.title === 'string' ? task.title : null;
    if (declared) {
      if (fmTitle === undefined || fmTitle.trim() === '') {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.title', 'task book frontmatter title is missing.'));
      } else if (taskTitle !== null && fmTitle === taskTitle) {
        // authored books use the task package title verbatim
      } else if (taskId !== null && fmTitle.includes(taskId)) {
        // brief-rendered books use "Task book · <id>"
      } else {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.title', 'task book frontmatter title must equal the task package title or bind the current task id.'));
      }
      const fmPlan = bookFrontMatter.values.get('plan_version');
      const fmPlanNumber = fmPlan !== undefined && /^-?\d+$/u.test(fmPlan.trim()) ? Number(fmPlan.trim()) : null;
      if (fmPlan === undefined) {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.plan_version', 'task book frontmatter has no plan_version; it must equal the task package plan_version.'));
      } else if (shape.planVersion === null || fmPlanNumber !== shape.planVersion) {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.plan_version', `task book plan_version ${JSON.stringify(fmPlan)} does not equal task package plan_version ${String(shape.planVersion)}.`));
      }
      const fmOutputRef = bookFrontMatter.values.get('authoring.output_ref');
      if (fmOutputRef === undefined) {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.authoring.output_ref', 'task book frontmatter has no authoring.output_ref.'));
      } else if (authoringOutputRef !== undefined && fmOutputRef !== authoringOutputRef) {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.authoring.output_ref', 'task book authoring.output_ref does not equal the task package authoring.output_ref.'));
      }
    } else {
      const fmPlan = bookFrontMatter.values.get('plan_version');
      if (fmPlan !== undefined && shape.planVersion !== null && /^-?\d+$/u.test(fmPlan.trim()) && Number(fmPlan.trim()) !== shape.planVersion) {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.plan_version', `task book plan_version ${JSON.stringify(fmPlan)} does not equal task package plan_version ${String(shape.planVersion)}.`));
      }
      const fmOutputRef = bookFrontMatter.values.get('authoring.output_ref');
      if (fmOutputRef !== undefined && authoringOutputRef !== undefined && fmOutputRef !== authoringOutputRef) {
        findings.push(errorFinding('BOOK_ID_MISMATCH', 'book.authoring.output_ref', 'task book authoring.output_ref does not equal the task package authoring.output_ref.'));
      }
    }
  }

  // 7) Frozen read-only inputs (optional; both absent -> skipped, never passed).
  const frozenValue = taskObject.frozen_inputs;
  const merge = mergeTaskPreflightFrozenInputs(frozenValue, options.cliFrozenInputs);
  findings.push(...merge.findings);
  let frozenInputsReport: TaskPreflightFrozenInputsReport;
  if (!merge.declared) {
    frozenInputsReport = { status: 'skipped', reason: 'not_declared', checked: 0, items: [] };
  } else {
    const allowed = Array.isArray(taskObject.allowed_paths) ? taskObject.allowed_paths.filter((entry): entry is string => typeof entry === 'string') : [];
    const items: TaskPreflightFrozenInputItemReport[] = [];
    merge.entries.forEach((entry, index) => {
      if (entry.conflict) {
        items.push({
          path: entry.path,
          sha256: entry.sha256,
          ...(entry.note === undefined ? {} : { note: entry.note }),
          sources: entry.sources,
          status: 'failed',
          actualSha256: null,
          codes: ['FROZEN_INPUT_CONFLICT'],
        });
        return;
      }
      const codes: string[] = [];
      const pushFrozen = (code: string, suffix: string, message: string, fix?: string): void => {
        findings.push(errorFinding(code, `frozen_inputs[${index}]${suffix}`, message, fix));
        codes.push(code);
      };
      const pathSafe = isSafeFrozenInputPath(entry.path);
      if (!pathSafe) {
        pushFrozen('FROZEN_INPUT_PATH_INVALID', '.path', `frozen input path ${JSON.stringify(entry.path)} must be a safe repository-relative path (no absolute path, no '..' segment, no NUL).`);
      }
      const shaOk = entry.sha256 !== null && FROZEN_SHA256.test(entry.sha256);
      if (!shaOk) {
        pushFrozen('FROZEN_INPUT_SHA256_INVALID', '.sha256', `frozen input ${JSON.stringify(entry.path)} sha256 must be 64 lowercase hexadecimal characters.`);
      }
      const facts = Object.hasOwn(options.frozenFileFacts, entry.path) ? options.frozenFileFacts[entry.path] : undefined;
      if (pathSafe) {
        let overlaps = false;
        try {
          overlaps = matchesAny(allowed, normalizePath(entry.path));
        } catch {
          overlaps = false;
        }
        if (overlaps) {
          pushFrozen('FROZEN_INPUT_WRITABLE', '.path', `frozen input ${JSON.stringify(entry.path)} is covered by task allowed_paths; a frozen read-only input must not be writable.`, 'Move the frozen input outside allowed_paths (for example into a read-only fixtures/scripts directory) and update its declaration.');
        }
        if (facts === undefined || facts.lstat === 'missing') {
          pushFrozen('FROZEN_INPUT_MISSING', '.path', `frozen input not found: ${JSON.stringify(entry.path)}.`);
        } else if (facts.lstat === 'symlink') {
          pushFrozen('FROZEN_INPUT_SYMLINK', '.path', `frozen input ${JSON.stringify(entry.path)} is a symbolic link; symlinks are never followed.`);
        } else if (facts.lstat === 'other') {
          pushFrozen('FROZEN_INPUT_NOT_REGULAR_FILE', '.path', `frozen input ${JSON.stringify(entry.path)} is not a regular file.`);
        } else if (facts.lstat === 'unreadable') {
          pushFrozen('FROZEN_INPUT_UNREADABLE', '.path', `frozen input ${JSON.stringify(entry.path)} could not be read.`);
        } else {
          if (facts.realPathInsideDir !== true) {
            pushFrozen('FROZEN_INPUT_OUTSIDE_DIR', '.path', `frozen input ${JSON.stringify(entry.path)} resolves outside --dir after realpath.`);
          } else if (shaOk && facts.actualSha256 !== entry.sha256) {
            pushFrozen('FROZEN_INPUT_SHA256_MISMATCH', '.sha256', `frozen input ${JSON.stringify(entry.path)} raw-byte sha256 is ${String(facts.actualSha256)}, declared ${String(entry.sha256)}.`);
          }
        }
      }
      items.push({
        path: entry.path,
        sha256: entry.sha256,
        ...(entry.note === undefined ? {} : { note: entry.note }),
        sources: entry.sources,
        status: codes.length === 0 ? 'passed' : 'failed',
        actualSha256: facts?.actualSha256 ?? null,
        codes,
      });
    });
    const failed = items.some((item) => item.status === 'failed') || findings.some((finding) => finding.code.startsWith('FROZEN_INPUT'));
    frozenInputsReport = { status: failed ? 'failed' : 'passed', checked: items.length, items };
  }

  // 8) Authoring report status (never 'passed' when skipped).
  let authoringReport: TaskPreflightAuthoringReport;
  if (!taskHasAuthoring) {
    authoringReport = { status: 'skipped', reason: 'authoring_not_declared' };
  } else {
    const authoringRelated = findings.some((finding) =>
      finding.code.startsWith('AUTHORING') ||
      finding.code.startsWith('BOOK_') ||
      finding.code === 'LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE' ||
      finding.code === 'STALE_TASK_ID',
    );
    authoringReport = {
      status: authoringRelated ? 'failed' : 'passed',
      ...(authoringSeat === undefined ? {} : { seat: authoringSeat }),
      ...(authoringOutputRef === undefined ? {} : { outputRef: authoringOutputRef }),
      ...(authoringWaiver === undefined ? {} : { waiver: authoringWaiver }),
      declaredContentSha256: taskDeclaredDigest,
      bookContentSha256: bookDigest,
      recomputedContentSha256: jointDigest,
    };
  }

  const ok = !findings.some((finding) => finding.severity === 'error');
  return {
    schemaVersion: 1,
    ok,
    command: TASK_PREFLIGHT_COMMAND,
    boundary: TASK_PREFLIGHT_BOUNDARY,
    taskPath: options.taskPath,
    bookPath: book !== null ? book.path : null,
    taskId,
    role: shape.role,
    planVersion: shape.planVersion,
    authoring: authoringReport,
    frozenInputs: frozenInputsReport,
    findings,
    warnings,
  };
}

/** Human-readable report lines (never a judgement about lead sign-off or independent audit). */
export function renderTaskPreflightReport(report: TaskPreflightReport): string {
  const lines: string[] = [];
  lines.push(`task preflight: ${report.ok ? 'ok' : 'failed'}${report.taskId === null ? '' : ` (${report.taskId})`}`);
  lines.push(`boundary: "${report.boundary}" (does not replace lead sign-off, independent audit or PF-AUTHOR-01B provenance)`);
  lines.push(`task: ${report.taskPath}`);
  lines.push(`book: ${report.bookPath === null ? '(none)' : report.bookPath}`);
  lines.push(`role: ${report.role === null ? '(unknown)' : report.role}`);
  lines.push(`planVersion: ${report.planVersion === null ? '(unknown)' : String(report.planVersion)}`);
  lines.push(`authoring: ${report.authoring.status}${report.authoring.reason === undefined ? '' : ` (${report.authoring.reason})`}`);
  lines.push(`frozenInputs: ${report.frozenInputs.status}${report.frozenInputs.reason === undefined ? '' : ` (${report.frozenInputs.reason})`} checked=${report.frozenInputs.checked}`);
  lines.push(`findings: ${report.findings.length}`);
  for (const finding of report.findings) {
    lines.push(`  ${finding.severity.toUpperCase()} ${finding.code} [${finding.field}]: ${finding.message}`);
    if (finding.fix !== undefined) lines.push(`    fix: ${finding.fix}`);
  }
  lines.push(`warnings: ${report.warnings.length}`);
  for (const warning of report.warnings) lines.push(`  ${warning}`);
  return `${lines.join('\n')}\n`;
}
