/**
 * `flow task preflight` read-only CLI surface (PF-CLI-AUTO-PREFLIGHT-01).
 *
 * It reads the explicit --task package, its paired task book (--book or 任务书-<id>.md next to the task)
 * and the optional --frozen-inputs file, and prints a preflight report. It never writes files, creates
 * locks, touches git refs, executes task-book text or reads runtime.json/budget files.
 */
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { TextDecoder } from 'node:util';
import { TASK_ROLE_VALUES } from '../core/task-package.ts';
import {
  mergeTaskPreflightFrozenInputs,
  preflightTaskPackage,
  renderTaskPreflightReport,
  isSafeFrozenInputPath,
} from '../core/task-preflight.ts';
import type {
  TaskPreflightBookSnapshot,
  TaskPreflightFinding,
  TaskPreflightFrozenFileFacts,
  TaskPreflightFrozenInputDeclaration,
} from '../core/task-preflight.ts';
import { TaskInputError, validateTaskFile } from './task.ts';

export { preflightTaskPackage } from '../core/task-preflight.ts';
export type {
  TaskPreflightAuthoringReport,
  TaskPreflightFinding,
  TaskPreflightFrozenInputDeclaration,
  TaskPreflightFrozenInputsReport,
  TaskPreflightOptions,
  TaskPreflightReport,
} from '../core/task-preflight.ts';

export const TASK_PREFLIGHT_USAGE: string = [
  'Usage: flow task preflight --task=<task.json> [--book=<book.md>] [--dir=<dir>] [--role=<role>] [--frozen-inputs=<file.json>] [--json]',
  '',
  'Read-only author preflight for a task package before dispatch (boundary: "author-preflight-only").',
  'It reuses task validate, verifies the authoring declaration and the canonical joint digest of the',
  'task package + task book (task JSON and book frontmatter must agree), scans for unresolved',
  'placeholders and stale other-task ids, and can verify optional frozen read-only inputs.',
  'It does not require runtime.json, never writes, never executes a task-book command and never',
  'proves author provenance; it does not replace lead sign-off, independent audit or PF-AUTHOR-01B.',
  '',
  'Options:',
  '  --task=<task.json>           Task package JSON (required).',
  '  --book=<book.md>             Paired task book; default: 任务书-<id>.md next to --task.',
  '  --dir=<dir>                  Existing repository root for commit resolution and frozen inputs (default: cwd).',
  '  --role=<role>                Expected role: auditor | builder | reviewer | ops.',
  '  --frozen-inputs=<file.json>  Extra frozen read-only inputs: { "schemaVersion": 1, "inputs": [{ "path", "sha256", "note?" }] }.',
  '  --json                       Single-line JSON report on stdout; errors are single-line JSON envelopes.',
  '  -h, --help                   Show this help and exit 0.',
  '',
  'Frozen inputs may also be declared in the task package as frozen_inputs: [{ path, sha256, note? }].',
  'For each one: safe repository-relative path, 64 lowercase hex sha256, existing regular file that is',
  'not a symlink and stays inside --dir after realpath, raw-byte sha256 match, and not covered by',
  'allowed_paths. When neither source declares frozen inputs the report says frozenInputs.status = "skipped".',
  'When the task package has no authoring declaration the report says authoring.status = "skipped".',
  '',
  'Exit codes: 0 no error findings; 1 at least one error finding; 2 usage, unreadable/non-UTF-8 input,',
  'invalid JSON, invalid --role, missing --dir or a malformed --frozen-inputs file (no stack trace).',
  'Report fields (--json): schemaVersion, ok, command="task-preflight", boundary="author-preflight-only",',
  'taskPath, bookPath, taskId, role, planVersion, authoring, frozenInputs, findings[], warnings[].',
].join('\n');

class PreflightInputError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PreflightInputError';
    this.code = code;
  }
}

interface ParsedPreflightArgs {
  task: string;
  book: string | null;
  dir: string | null;
  role: string | null;
  frozenInputs: string | null;
  json: boolean;
}

const VALUE_FLAGS = new Set(['task', 'book', 'dir', 'role', 'frozen-inputs']);

function parsePreflightArgs(argv: string[]): ParsedPreflightArgs {
  const values = new Map<string, string>();
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--json') {
      if (json) throw new PreflightInputError('INVALID_ARGUMENTS', 'duplicate flag: --json');
      json = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      const name = eq === -1 ? arg.slice(2) : arg.slice(2, eq);
      if (!VALUE_FLAGS.has(name)) {
        throw new PreflightInputError('INVALID_ARGUMENTS', `unknown flag: --${name}`);
      }
      if (values.has(name)) {
        throw new PreflightInputError('INVALID_ARGUMENTS', `duplicate flag: --${name}`);
      }
      let value: string;
      if (eq === -1) {
        const next = argv[i + 1];
        if (next === undefined) {
          throw new PreflightInputError('INVALID_ARGUMENTS', `--${name} requires a value (use --${name}=<value>).`);
        }
        i += 1;
        value = next;
      } else {
        value = arg.slice(eq + 1);
      }
      if (value.trim() === '') {
        throw new PreflightInputError('INVALID_ARGUMENTS', `--${name} requires a non-empty value.`);
      }
      values.set(name, value);
      continue;
    }
    throw new PreflightInputError('INVALID_ARGUMENTS', `positional arguments are not accepted: ${arg}`);
  }
  const task = values.get('task');
  if (task === undefined) {
    throw new PreflightInputError('INVALID_ARGUMENTS', 'Missing --task (task package JSON path).');
  }
  return {
    task,
    book: values.get('book') ?? null,
    dir: values.get('dir') ?? null,
    role: values.get('role') ?? null,
    frozenInputs: values.get('frozen-inputs') ?? null,
    json,
  };
}

function decodeStrictUtf8(bytes: Uint8Array): string | null {
  try {
    // ignoreBOM keeps a leading BOM in the text so JSON.parse / the book checks see it.
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

function readStrictInputFile(path: string, prefix: 'TASK' | 'FROZEN_INPUTS', label: string): string {
  let stats;
  try {
    stats = statSync(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new PreflightInputError(`${prefix}_NOT_FOUND`, `${label} not found: ${path}`);
    }
    throw new PreflightInputError(`${prefix}_UNREADABLE`, `cannot read ${label}: ${path}`);
  }
  if (!stats.isFile()) {
    throw new PreflightInputError(`${prefix}_UNREADABLE`, `${label} path is not a regular file: ${path}`);
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch {
    throw new PreflightInputError(`${prefix}_UNREADABLE`, `cannot read ${label}: ${path}`);
  }
  const text = decodeStrictUtf8(bytes);
  if (text === null) {
    throw new PreflightInputError(`${prefix}_ENCODING_INVALID`, `${label} is not valid UTF-8: ${path}`);
  }
  return text;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseCliFrozenInputs(data: unknown): TaskPreflightFrozenInputDeclaration[] {
  const fail = (message: string): never => {
    throw new PreflightInputError('FROZEN_INPUTS_SCHEMA_INVALID', message);
  };
  if (!isPlainObject(data)) fail('--frozen-inputs file must contain a JSON object with schemaVersion 1 and inputs[].');
  const record = data as Record<string, unknown>;
  if (record.schemaVersion !== 1) fail('--frozen-inputs file schemaVersion must be the number 1.');
  if (!Array.isArray(record.inputs)) fail('--frozen-inputs file must contain an inputs array.');
  const inputs = record.inputs as unknown[];
  return inputs.map((item, index) => {
    if (!isPlainObject(item)) fail(`--frozen-inputs inputs[${index}] must be an object.`);
    const entry = item as Record<string, unknown>;
    if (typeof entry.path !== 'string' || entry.path === '') {
      fail(`--frozen-inputs inputs[${index}].path must be a non-empty string.`);
    }
    if (typeof entry.sha256 !== 'string' || entry.sha256 === '') {
      fail(`--frozen-inputs inputs[${index}].sha256 must be a non-empty string.`);
    }
    if (entry.note !== undefined && typeof entry.note !== 'string') {
      fail(`--frozen-inputs inputs[${index}].note must be a string when present.`);
    }
    const parsed: TaskPreflightFrozenInputDeclaration = {
      path: entry.path as string,
      sha256: entry.sha256 as string,
    };
    if (typeof entry.note === 'string') parsed.note = entry.note;
    return parsed;
  });
}

function observeBook(path: string, explicit: boolean): TaskPreflightBookSnapshot {
  let stats;
  try {
    stats = statSync(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { path, state: 'missing', raw: null, explicit };
    return { path, state: 'unreadable', raw: null, explicit };
  }
  if (!stats.isFile()) return { path, state: 'unreadable', raw: null, explicit };
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch {
    return { path, state: 'unreadable', raw: null, explicit };
  }
  const raw = decodeStrictUtf8(bytes);
  if (raw === null) return { path, state: 'invalid_utf8', raw: null, explicit };
  return { path, state: 'read', raw, explicit };
}

function observeFrozenPath(baseAbs: string, baseReal: string, relPath: string): TaskPreflightFrozenFileFacts {
  const target = join(baseAbs, relPath);
  let stats;
  try {
    stats = lstatSync(target);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return { lstat: 'missing', realPathInsideDir: null, actualSha256: null };
    return { lstat: 'unreadable', realPathInsideDir: null, actualSha256: null, detail: String(code ?? 'lstat') };
  }
  if (stats.isSymbolicLink()) return { lstat: 'symlink', realPathInsideDir: null, actualSha256: null };
  if (!stats.isFile()) return { lstat: 'other', realPathInsideDir: null, actualSha256: null };
  let real: string;
  try {
    real = realpathSync(target);
  } catch {
    return { lstat: 'unreadable', realPathInsideDir: null, actualSha256: null };
  }
  const boundary = baseReal.endsWith(sep) ? baseReal : baseReal + sep;
  if (real !== baseReal && !real.startsWith(boundary)) {
    return { lstat: 'file', realPathInsideDir: false, actualSha256: null };
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(target);
  } catch {
    return { lstat: 'unreadable', realPathInsideDir: true, actualSha256: null };
  }
  const actualSha256 = createHash('sha256').update(bytes).digest('hex');
  return { lstat: 'file', realPathInsideDir: true, actualSha256 };
}

function emitInputError(jsonMode: boolean, code: string, message: string): number {
  if (jsonMode) {
    process.stdout.write(
      `${JSON.stringify({ schemaVersion: 1, ok: false, command: 'task-preflight', error: { code, message } })}\n`,
    );
  } else {
    process.stderr.write(`task preflight: ${message}\nCode: ${code}\n`);
    if (code === 'INVALID_ARGUMENTS') process.stderr.write(`${TASK_PREFLIGHT_USAGE}\n`);
  }
  return 2;
}

function executePreflight(parsed: ParsedPreflightArgs): number {
  const cwd = process.cwd();
  const taskAbsPath = isAbsolute(parsed.task) ? parsed.task : resolve(cwd, parsed.task);

  let expectedRole: string | null = null;
  if (parsed.role !== null) {
    expectedRole = parsed.role.trim().toLowerCase();
    if (!(TASK_ROLE_VALUES as readonly string[]).includes(expectedRole)) {
      throw new PreflightInputError('INVALID_ROLE', `Invalid --role \`${parsed.role}\`; expected one of: ${TASK_ROLE_VALUES.join(', ')}.`);
    }
  }

  let dirAbs: string | null = null;
  if (parsed.dir !== null) {
    dirAbs = isAbsolute(parsed.dir) ? parsed.dir : resolve(cwd, parsed.dir);
    let dirStats;
    try {
      dirStats = statSync(dirAbs);
    } catch {
      throw new PreflightInputError('DIR_NOT_FOUND', `--dir does not exist: ${dirAbs}`);
    }
    if (!dirStats.isDirectory()) {
      throw new PreflightInputError('DIR_NOT_FOUND', `--dir is not a directory: ${dirAbs}`);
    }
  }
  const frozenBaseDir = dirAbs ?? cwd;

  const taskRaw = readStrictInputFile(taskAbsPath, 'TASK', 'task package');
  let parsedTask: unknown;
  try {
    parsedTask = JSON.parse(taskRaw);
  } catch (error) {
    throw new PreflightInputError('TASK_JSON_INVALID', `Task package is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }

  let validation;
  try {
    validation = validateTaskFile({
      taskPath: parsed.task,
      ...(parsed.dir !== null ? { dir: parsed.dir } : {}),
      ...(expectedRole !== null ? { expectedRole } : {}),
      cwd,
    });
  } catch (error) {
    if (error instanceof TaskInputError) {
      throw new PreflightInputError('TASK_INPUT_ERROR', `${error.message}${error.hint === '' ? '' : ` ${error.hint}`}`);
    }
    throw error;
  }

  const taskObject = isPlainObject(parsedTask) ? parsedTask : null;
  const taskId = taskObject !== null && typeof taskObject.id === 'string' ? taskObject.id : null;
  let bookPath: string | null = null;
  let bookExplicit = false;
  if (parsed.book !== null) {
    bookPath = isAbsolute(parsed.book) ? parsed.book : resolve(cwd, parsed.book);
    bookExplicit = true;
  } else if (taskId !== null && /^[A-Za-z0-9][A-Za-z0-9_-]*$/u.test(taskId)) {
    bookPath = join(dirname(taskAbsPath), `任务书-${taskId}.md`);
  }
  const book = bookPath === null ? null : observeBook(bookPath, bookExplicit);

  let cliFrozenInputs: TaskPreflightFrozenInputDeclaration[] | null = null;
  if (parsed.frozenInputs !== null) {
    const frozenPath = isAbsolute(parsed.frozenInputs) ? parsed.frozenInputs : resolve(cwd, parsed.frozenInputs);
    const frozenRaw = readStrictInputFile(frozenPath, 'FROZEN_INPUTS', '--frozen-inputs file');
    let frozenData: unknown;
    try {
      frozenData = JSON.parse(frozenRaw);
    } catch (error) {
      throw new PreflightInputError('FROZEN_INPUTS_JSON_INVALID', `--frozen-inputs file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
    cliFrozenInputs = parseCliFrozenInputs(frozenData);
  }

  const merge = mergeTaskPreflightFrozenInputs(taskObject === null ? undefined : taskObject.frozen_inputs, cliFrozenInputs);
  const frozenFileFacts: Record<string, TaskPreflightFrozenFileFacts> = Object.create(null) as Record<string, TaskPreflightFrozenFileFacts>;
  if (merge.declared) {
    let baseReal: string;
    try {
      baseReal = realpathSync(frozenBaseDir);
    } catch {
      throw new PreflightInputError('DIR_NOT_FOUND', `cannot resolve --dir directory: ${frozenBaseDir}`);
    }
    for (const entry of merge.entries) {
      if (!isSafeFrozenInputPath(entry.path)) continue;
      if (Object.hasOwn(frozenFileFacts, entry.path)) continue;
      frozenFileFacts[entry.path] = observeFrozenPath(frozenBaseDir, baseReal, entry.path);
    }
  }

  const report = preflightTaskPackage({
    taskPath: taskAbsPath,
    taskRaw,
    validation: { errors: validation.errors as TaskPreflightFinding[], warnings: validation.warnings },
    book,
    cliFrozenInputs,
    frozenFileFacts,
  });
  if (parsed.json) process.stdout.write(`${JSON.stringify(report)}\n`);
  else process.stdout.write(renderTaskPreflightReport(report));
  return report.ok ? 0 : 1;
}

export function runTaskPreflight(argv: string[]): number {
  const wantsHelp = argv.length > 0 && (argv[0] === 'help' || argv.includes('--help') || argv.includes('-h'));
  if (wantsHelp) {
    process.stdout.write(`${TASK_PREFLIGHT_USAGE}\n`);
    return 0;
  }
  const jsonMode = argv.includes('--json');
  try {
    const parsed = parsePreflightArgs(argv);
    return executePreflight(parsed);
  } catch (error) {
    if (error instanceof PreflightInputError) return emitInputError(jsonMode, error.code, error.message);
    const message = error instanceof Error ? error.message : String(error);
    return emitInputError(jsonMode, 'INTERNAL_ERROR', `task preflight failed unexpectedly: ${message}`);
  }
}
