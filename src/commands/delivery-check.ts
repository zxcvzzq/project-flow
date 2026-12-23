/**
 * Read-only command layer for flow delivery check.
 *
 * Preflight validates arguments, strict UTF-8 inputs, task JSON shape, git worktree,
 * and the base commit. It then runs all four mechanical sub-checks through their
 * owning modules and reports one aggregated JSON or human-readable result.
 */

import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { TextDecoder } from 'node:util';

import { validateTaskFile } from './task.ts';
import { CheckReturnInputError, checkReturn } from './check-return.ts';
import {
  RECEIPT_HELPER_SCOPE_NOTE,
  ReceiptHelperError,
  checkReceiptText,
  parseReceiptTaskSpec,
} from '../core/receipt-helper.ts';
import type { ReceiptCheckReport, ReceiptFinding } from '../core/receipt-helper.ts';
import type { Finding } from '../core/findings.ts';
import {
  DELIVERY_CHECK_COMMAND,
  DELIVERY_CHECK_SCHEMA_VERSION,
  DELIVERY_GIT_SCOPE_NOTE,
  buildDeliveryCheckReport,
  parseGitDiffCheckOutput,
  renderDeliveryReport,
} from '../core/delivery-check.ts';
import type {
  CheckReturnStep,
  DeliveryCheckReport,
  GitDiffCheckStep,
  ReceiptPreflightStep,
  TaskValidateStep,
} from '../core/delivery-check.ts';

export const DELIVERY_USAGE = [
  'Usage: flow delivery check --task=<task.json> --receipt=<delivery.md> --base=<ref> [--dir=<dir>] [--stdout=<file>] [--json]',
  '       flow delivery check --help | -h',
  '       flow delivery help',
  '',
  'boundary: "mechanical-preflight-only"',
  '',
  'Run four read-only mechanical preflight checks in one call:',
  '  taskValidate      validateTaskFile (the existing task package validator)',
  '  receiptPreflight  parseReceiptTaskSpec + checkReceiptText (optional raw --stdout comparison)',
  '  checkReturn       checkReturn (the existing receipt / CR / DOC checks)',
  '  gitDiffCheck      git --no-optional-locks diff --check <resolvedBase>',
  '',
  'Exit codes: 0 all executed checks pass (non-blocking warnings and legacy receiptPreflight skip allowed);',
  '            1 at least one executed mechanical check failed;',
  '            2 usage, input, or environment error (no stack trace).',
  '',
  'Legacy task packages without top-level output_schema skip receiptPreflight explicitly with',
  'status=skipped, ok=null, reason=output_schema_absent, a skippedSteps entry, and a warning.',
  'Passing --stdout for such a package is an input error (exit 2).',
  'Git scope: only tracked changes relative to the resolved base; untracked files are not scanned for whitespace.',
  '',
  'This boundary is mechanical preflight only: it does not replace independent audit, gate, or ACCEPTED.',
  '边界：仅机械预检，不替代独立审计、gate 或 ACCEPTED 结论。',
  'This command is read-only and never writes files, locks, or git state.',
].join('\n');

export interface DeliveryCheckOptions {
  taskPath: string;
  receiptPath: string;
  base: string;
  dir?: string;
  stdoutPath?: string;
  /** Alias for stdoutPath; both name the optional raw stdout capture file. */
  stdout?: string;
  cwd?: string;
}

export interface DeliveryCheckFailure {
  exitCode: 2;
  ok: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface DeliveryCheckFinished {
  exitCode: 0 | 1;
  ok: boolean;
  report: DeliveryCheckReport;
}

export type DeliveryCheckRunResult = DeliveryCheckFinished | DeliveryCheckFailure;

export class DeliveryCheckInputError extends Error {
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'DeliveryCheckInputError';
    this.code = code;
    this.details = details;
  }
}

interface LoadedFile {
  bytes: Buffer;
  text: string;
}

interface GitInvocation {
  status: number | null;
  stdout: string;
  stderr: string;
  spawnErrorCode?: string;
  spawnErrorMessage?: string;
}

/**
 * checkReturn calls git status without --no-optional-locks. Disable git's optional index
 * refresh for that synchronous call, then restore the caller's environment exactly.
 */
function withOptionalLocksDisabled<T>(fn: () => T): T {
  const previous = process.env.GIT_OPTIONAL_LOCKS;
  process.env.GIT_OPTIONAL_LOCKS = '0';
  try {
    return fn();
  } finally {
    if (previous === undefined) delete process.env.GIT_OPTIONAL_LOCKS;
    else process.env.GIT_OPTIONAL_LOCKS = previous;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return 'UNKNOWN';
}

function loadUtf8File(filePath: string, label: string, unreadableCode: string, utf8Code: string): LoadedFile {
  let stats;
  try {
    stats = statSync(filePath);
  } catch (error) {
    throw new DeliveryCheckInputError(
      unreadableCode,
      'cannot read ' + label + ' file ' + filePath + ': ' + errorMessage(error),
      { path: filePath, causeCode: errorCode(error) },
    );
  }
  if (!stats.isFile()) {
    throw new DeliveryCheckInputError(unreadableCode, label + ' path is not a regular file: ' + filePath, {
      path: filePath,
      causeCode: 'NOT_A_FILE',
    });
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(filePath);
  } catch (error) {
    throw new DeliveryCheckInputError(
      unreadableCode,
      'cannot read ' + label + ' file ' + filePath + ': ' + errorMessage(error),
      { path: filePath, causeCode: errorCode(error) },
    );
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new DeliveryCheckInputError(utf8Code, label + ' file is not valid UTF-8: ' + filePath, {
      path: filePath,
    });
  }
  return { bytes, text };
}

function ensureDirectory(dir: string): void {
  let stats;
  try {
    stats = statSync(dir);
  } catch (error) {
    throw new DeliveryCheckInputError(
      'DIR_UNREADABLE',
      'cannot read --dir directory ' + dir + ': ' + errorMessage(error),
      { path: dir, causeCode: errorCode(error) },
    );
  }
  if (!stats.isDirectory()) {
    throw new DeliveryCheckInputError('DIR_NOT_DIRECTORY', '--dir path is not a directory: ' + dir, {
      path: dir,
      causeCode: 'NOT_A_DIRECTORY',
    });
  }
}

function invokeGit(dir: string, args: string[]): GitInvocation {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      GIT_NO_LAZY_FETCH: '1',
      GIT_OPTIONAL_LOCKS: '0',
    },
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error) {
    const error = result.error as NodeJS.ErrnoException;
    return {
      status: null,
      stdout: '',
      stderr: '',
      spawnErrorCode: error.code ?? 'UNKNOWN',
      spawnErrorMessage: error.message,
    };
  }
  return {
    status: result.status,
    stdout: String(result.stdout ?? ''),
    stderr: String(result.stderr ?? ''),
  };
}

function assertGitStarted(invocation: GitInvocation): void {
  if (invocation.spawnErrorCode !== undefined) {
    if (invocation.spawnErrorCode === 'ENOENT') {
      throw new DeliveryCheckInputError(
        'GIT_NOT_AVAILABLE',
        'git executable could not be started: ' + (invocation.spawnErrorMessage ?? 'ENOENT'),
      );
    }
    throw new DeliveryCheckInputError(
      'GIT_EXEC_FAILED',
      'git could not be started: ' + (invocation.spawnErrorMessage ?? invocation.spawnErrorCode),
    );
  }
  if (invocation.status === null) {
    throw new DeliveryCheckInputError('GIT_EXEC_FAILED', 'git did not exit normally');
  }
}

function failedReceiptPreflightFromHelperError(error: ReceiptHelperError, stdoutCompared: boolean): ReceiptPreflightStep {
  const finding: ReceiptFinding = {
    code: error.code,
    message: error.message,
    line: 1,
  };
  const report: ReceiptCheckReport = {
    schemaVersion: 1,
    tool: 'receipt-helper',
    command: 'check',
    kind: 'preflight',
    ok: false,
    findings: [finding],
    stdoutCompared,
    scopeNote: RECEIPT_HELPER_SCOPE_NOTE,
  };
  return { ...report, status: 'failed' };
}

function foldedCheckReturnInputError(error: CheckReturnInputError): CheckReturnStep {
  const finding: Finding = {
    rule: 'CHECK_RETURN_INPUT_ERROR',
    severity: 'error',
    message: error.message + (error.hint.trim() === '' ? '' : ' Hint: ' + error.hint),
    hint: error.hint,
  };
  if (error.path !== undefined) finding.path = error.path;
  return {
    status: 'failed',
    ok: false,
    summary: { errors: 1, warnings: 0 },
    findings: [finding],
    warnings: [],
  };
}

function executeDeliveryCheck(options: DeliveryCheckOptions): DeliveryCheckFinished {
  const cwd = resolve(options.cwd ?? process.cwd());
  const dir = resolve(cwd, options.dir ?? cwd);
  const taskPath = resolve(cwd, options.taskPath);
  const receiptPath = resolve(cwd, options.receiptPath);
  const base = options.base;
  const baseRef = options.base.trim();
  const stdoutOption = options.stdoutPath ?? options.stdout;

  const taskFile = loadUtf8File(taskPath, '--task', 'TASK_FILE_UNREADABLE', 'TASK_FILE_INVALID_UTF8');
  let parsedTask: unknown;
  try {
    parsedTask = JSON.parse(taskFile.text);
  } catch (error) {
    throw new DeliveryCheckInputError('TASK_JSON_INVALID', 'task package is not valid JSON: ' + errorMessage(error), {
      path: taskPath,
    });
  }
  if (parsedTask === null || typeof parsedTask !== 'object' || Array.isArray(parsedTask)) {
    throw new DeliveryCheckInputError('TASK_JSON_INVALID', 'task package JSON root must be an object', {
      path: taskPath,
    });
  }
  const taskObject = parsedTask as Record<string, unknown>;
  const hasOutputSchema = Object.prototype.hasOwnProperty.call(taskObject, 'output_schema');
  const receiptFile = loadUtf8File(receiptPath, '--receipt', 'RECEIPT_FILE_UNREADABLE', 'RECEIPT_FILE_INVALID_UTF8');

  if (!hasOutputSchema && stdoutOption !== undefined) {
    throw new DeliveryCheckInputError(
      'LEGACY_STDOUT_UNSUPPORTED',
      'legacy task package without top-level output_schema cannot be checked with --stdout; omit --stdout to allow the explicit skipped receiptPreflight step',
      { taskPath },
    );
  }
  let stdoutBytes: Uint8Array | undefined;
  if (stdoutOption !== undefined) {
    const stdoutPath = resolve(cwd, stdoutOption);
    const stdoutFile = loadUtf8File(stdoutPath, '--stdout', 'STDOUT_FILE_UNREADABLE', 'STDOUT_FILE_INVALID_UTF8');
    stdoutBytes = stdoutFile.bytes;
  }

  ensureDirectory(dir);
  const inside = invokeGit(dir, ['--no-optional-locks', 'rev-parse', '--is-inside-work-tree']);
  assertGitStarted(inside);
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') {
    throw new DeliveryCheckInputError(
      'NOT_A_GIT_REPOSITORY',
      '--dir is not inside a git work tree: ' + dir + (inside.stderr.trim() === '' ? '' : ' (' + inside.stderr.trim() + ')'),
      { path: dir },
    );
  }
  if (baseRef === '' || baseRef.startsWith('-') || /[\0\r\n]/.test(baseRef)) {
    throw new DeliveryCheckInputError('INVALID_BASE', 'invalid --base ref: must be a non-empty commit reference not starting with "-"', {
      base,
    });
  }
  const resolved = invokeGit(dir, [
    '--no-optional-locks',
    '--no-replace-objects',
    'rev-parse',
    '--verify',
    '--quiet',
    baseRef + '^{commit}',
  ]);
  assertGitStarted(resolved);
  const resolvedBase = resolved.stdout.trim();
  if (resolved.status !== 0 || !/^[0-9a-f]{40,64}$/.test(resolvedBase)) {
    throw new DeliveryCheckInputError(
      'INVALID_BASE',
      '--base does not resolve to an existing commit in ' + dir + ': ' + base,
      { base },
    );
  }
  const headResult = invokeGit(dir, ['--no-optional-locks', '--no-replace-objects', 'rev-parse', '--verify', 'HEAD']);
  assertGitStarted(headResult);
  if (headResult.status !== 0) {
    throw new DeliveryCheckInputError(
      'GIT_FAILED',
      'cannot resolve HEAD in ' + dir + (headResult.stderr.trim() === '' ? '' : ': ' + headResult.stderr.trim()),
      { path: dir },
    );
  }
  const head = headResult.stdout.trim();
  const statusResult = invokeGit(dir, ['--no-optional-locks', 'status', '--porcelain']);
  assertGitStarted(statusResult);
  if (statusResult.status !== 0) {
    throw new DeliveryCheckInputError(
      'GIT_FAILED',
      'cannot read git status in ' + dir + (statusResult.stderr.trim() === '' ? '' : ': ' + statusResult.stderr.trim()),
      { path: dir },
    );
  }
  const worktreeDirty = statusResult.stdout.trim() !== '';

  const taskResult = withOptionalLocksDisabled(() => validateTaskFile({ taskPath, dir, cwd }));
  const taskValidate: TaskValidateStep = {
    ...taskResult,
    status: taskResult.ok ? 'passed' : 'failed',
  };

  let receiptPreflight: ReceiptPreflightStep;
  if (!hasOutputSchema) {
    receiptPreflight = {
      status: 'skipped',
      ok: null,
      reason: 'output_schema_absent',
      findings: [],
      stdoutCompared: false,
    };
  } else {
    try {
      const spec = parseReceiptTaskSpec(taskFile.text);
      const helperOptions: { receiptBytes: Uint8Array; stdoutBytes?: Uint8Array } = {
        receiptBytes: receiptFile.bytes,
      };
      if (stdoutBytes !== undefined) helperOptions.stdoutBytes = stdoutBytes;
      const helperReport = checkReceiptText(spec, receiptFile.text, helperOptions);
      receiptPreflight = {
        ...helperReport,
        status: helperReport.ok ? 'passed' : 'failed',
      };
    } catch (error) {
      if (error instanceof ReceiptHelperError) {
        receiptPreflight = failedReceiptPreflightFromHelperError(error, stdoutBytes !== undefined);
      } else {
        throw error;
      }
    }
  }

  let checkReturnStep: CheckReturnStep;
  try {
    const result = withOptionalLocksDisabled(() =>
      checkReturn({
        taskPath,
        receiptPath,
        repo: dir,
        base: resolvedBase,
      }),
    );
    checkReturnStep = {
      ...result.data,
      warnings: result.warnings,
      status: result.data.ok ? 'passed' : 'failed',
    };
  } catch (error) {
    if (error instanceof CheckReturnInputError) {
      checkReturnStep = foldedCheckReturnInputError(error);
    } else {
      throw error;
    }
  }

  const diff = invokeGit(dir, ['--no-optional-locks', 'diff', '--check', resolvedBase]);
  assertGitStarted(diff);
  if (diff.status !== 0 && diff.status !== 2) {
    throw new DeliveryCheckInputError(
      'GIT_DIFF_FAILED',
      'git diff --check failed to run in ' + dir + (diff.stderr.trim() === '' ? '' : ': ' + diff.stderr.trim()),
      { path: dir },
    );
  }
  const hits = parseGitDiffCheckOutput(diff.stdout);
  const gitDiffCheck: GitDiffCheckStep = {
    status: diff.status === 0 && hits.length === 0 ? 'passed' : 'failed',
    exitCode: diff.status,
    hits,
    scopeNote: DELIVERY_GIT_SCOPE_NOTE,
  };
  if (diff.stderr.trim() !== '') gitDiffCheck.stderr = diff.stderr.trim();

  const steps = {
    taskValidate,
    receiptPreflight,
    checkReturn: checkReturnStep,
    gitDiffCheck,
  };
  const report = buildDeliveryCheckReport({
    dir,
    taskPath,
    receiptPath,
    base,
    resolvedBase,
    head,
    worktreeDirty,
    steps,
  });
  return { exitCode: report.ok ? 0 : 1, ok: report.ok, report };
}

export function runDeliveryCheck(options: DeliveryCheckOptions): DeliveryCheckRunResult {
  try {
    return executeDeliveryCheck(options);
  } catch (error) {
    if (error instanceof DeliveryCheckInputError) {
      return {
        exitCode: 2,
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details === undefined ? {} : { details: error.details }),
        },
      };
    }
    return {
      exitCode: 2,
      ok: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'delivery-check failed: ' + errorMessage(error),
      },
    };
  }
}

class DeliveryUsageError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'DeliveryUsageError';
    this.code = code;
  }
}

type ParsedDeliveryArgs =
  | { kind: 'help' }
  | {
      kind: 'check';
      taskPath: string;
      receiptPath: string;
      base: string;
      dir?: string;
      stdoutPath?: string;
      json: boolean;
    };

const VALUE_FLAGS = new Set(['task', 'receipt', 'base', 'dir', 'stdout']);

function parseDeliveryArgs(argv: string[]): ParsedDeliveryArgs {
  if (argv.length === 0) {
    throw new DeliveryUsageError('MISSING_SUBCOMMAND', 'missing subcommand: expected "check" (or --help).');
  }
  const first = argv[0];
  if (first === 'help' || first === '--help' || first === '-h') return { kind: 'help' };
  if (first !== 'check') {
    if (first.startsWith('-')) {
      throw new DeliveryUsageError('MISSING_SUBCOMMAND', 'missing subcommand: expected "check" before flags (or use --help).');
    }
    throw new DeliveryUsageError('UNKNOWN_SUBCOMMAND', 'unknown subcommand: ' + first + '; expected "check" (or --help).');
  }

  const rest = argv.slice(1);
  if (rest.some((arg) => arg === '--help' || arg === '-h')) return { kind: 'help' };

  const values = new Map<string, string>();
  let json = false;
  for (const arg of rest) {
    if (arg === '--json') {
      if (json) throw new DeliveryUsageError('DUPLICATE_FLAG', 'duplicate flag: --json');
      json = true;
      continue;
    }
    if (arg.startsWith('--')) {
      const equals = arg.indexOf('=');
      const name = equals < 0 ? arg.slice(2) : arg.slice(2, equals);
      if (!VALUE_FLAGS.has(name)) {
        throw new DeliveryUsageError('UNKNOWN_FLAG', 'unknown flag: ' + arg);
      }
      if (equals < 0) {
        throw new DeliveryUsageError('MISSING_FLAG_VALUE', 'flag --' + name + ' requires =<value>.');
      }
      const value = arg.slice(equals + 1);
      if (value.trim() === '') {
        throw new DeliveryUsageError('EMPTY_FLAG_VALUE', 'flag --' + name + ' must have a non-empty value.');
      }
      if (values.has(name)) {
        throw new DeliveryUsageError('DUPLICATE_FLAG', 'duplicate flag: --' + name);
      }
      values.set(name, value);
      continue;
    }
    if (arg.startsWith('-') && arg !== '-') {
      throw new DeliveryUsageError('UNKNOWN_FLAG', 'unknown flag: ' + arg);
    }
    throw new DeliveryUsageError('UNEXPECTED_ARGUMENT', 'unexpected positional argument: ' + arg);
  }

  const missing = ['task', 'receipt', 'base'].filter((name) => !values.has(name));
  if (missing.length > 0) {
    throw new DeliveryUsageError(
      'MISSING_REQUIRED_FLAG',
      'missing required flag(s): ' + missing.map((name) => '--' + name).join(', '),
    );
  }
  const parsed: ParsedDeliveryArgs = {
    kind: 'check',
    taskPath: values.get('task') as string,
    receiptPath: values.get('receipt') as string,
    base: values.get('base') as string,
    json,
  };
  if (values.has('dir')) parsed.dir = values.get('dir');
  if (values.has('stdout')) parsed.stdoutPath = values.get('stdout');
  return parsed;
}

function writeCliError(json: boolean, error: { code: string; message: string; details?: Record<string, unknown> }): void {
  if (json) {
    process.stdout.write(
      JSON.stringify({
        schemaVersion: DELIVERY_CHECK_SCHEMA_VERSION,
        ok: false,
        command: DELIVERY_CHECK_COMMAND,
        error,
      }) + '\n',
    );
    return;
  }
  process.stderr.write('delivery-check: ' + error.message + '\n');
}

export function runDelivery(argv: string[]): number {
  const wantsJson = argv.includes('--json') || argv.some((arg) => arg.startsWith('--json='));
  try {
    const parsed = parseDeliveryArgs(argv);
    if (parsed.kind === 'help') {
      process.stdout.write(DELIVERY_USAGE + '\n');
      return 0;
    }
    const options: DeliveryCheckOptions = {
      taskPath: parsed.taskPath,
      receiptPath: parsed.receiptPath,
      base: parsed.base,
    };
    if (parsed.dir !== undefined) options.dir = parsed.dir;
    if (parsed.stdoutPath !== undefined) options.stdoutPath = parsed.stdoutPath;
    const result = runDeliveryCheck(options);
    if (result.exitCode === 2) {
      writeCliError(wantsJson, result.error);
      return 2;
    }
    if (parsed.json) {
      process.stdout.write(JSON.stringify(result.report) + '\n');
    } else {
      process.stdout.write(renderDeliveryReport(result.report) + '\n');
    }
    return result.exitCode;
  } catch (error) {
    if (error instanceof DeliveryUsageError) {
      writeCliError(wantsJson, { code: error.code, message: error.message });
      return 2;
    }
    writeCliError(wantsJson, {
      code: 'INTERNAL_ERROR',
      message: 'delivery-check failed: ' + errorMessage(error),
    });
    return 2;
  }
}
