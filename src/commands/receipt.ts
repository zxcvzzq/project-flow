/**
 * `flow receipt` command layer: a thin product CLI over the accepted pure
 * `parseReceiptTaskSpec` / `buildReceiptSkeleton` / `checkReceiptText` semantics in
 * src/core/receipt-helper.ts.
 *
 * Offline only: no models, no network, no clock in output bytes.
 * Exit codes: 0 success / no findings; 1 mechanical findings; 2 usage, IO,
 * non-UTF-8, invalid task package or overwrite refusal. Errors never print a stack.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { writeFileAtomic } from '../core/atomic.ts';
import {
  buildReceiptSkeleton,
  checkReceiptText,
  parseReceiptTaskSpec,
  RECEIPT_HELPER_SCOPE_NOTE,
  ReceiptHelperError,
} from '../core/receipt-helper.ts';
import type { ReceiptTaskSpec } from '../core/receipt-helper.ts';

export const RECEIPT_USAGE = [
  'Mechanical receipt product CLI: deterministic skeleton and read-only preflight.',
  '',
  'Usage:',
  '  flow receipt skeleton --task=<task.json> --out=<file> [--force] [--json]',
  '  flow receipt check --task=<task.json> --receipt=<file> [--stdout=<file>] [--json]',
  '  flow receipt --help',
  '',
  'skeleton writes a deterministic task-shaped receipt whose every builder-supplied',
  'value is the placeholder 待填; it never fills evidence or a verdict. The output is',
  'byte-for-byte identical to node src/tools/receipt-helper.ts skeleton. It is written',
  'atomically. An existing --out without --force is refused with OUTPUT_EXISTS and',
  'exit code 2 (the same overwrite-conflict exit code as flow brief, flow role-view',
  'and flow contract; the standalone src/tools/receipt-helper.ts tool exits 1 here).',
  'The existing file is left untouched; --force replaces it atomically.',
  '',
  'check reads the receipt only and prints a preflight report. Exit 0 means no',
  'mechanical findings (not acceptance), 1 means findings (including STDOUT_MISMATCH',
  'with a 0-based offset and 1-based line), 2 means usage/input/IO error. With',
  '--stdout, the whole receipt file is compared byte for byte with the stdout capture;',
  'without --stdout no comparison is claimed.',
  '',
  'Scope limits: ' + RECEIPT_HELPER_SCOPE_NOTE,
  '',
  '--json prints exactly one schemaVersion/ok JSON object line and keeps stderr empty,',
  'including on exit 2 errors. Exit codes: 0 success; 1 findings; 2 usage/IO/overwrite.',
].join('\n');

class ReceiptCliError extends Error {
  readonly code: string;
  readonly path: string | undefined;
  readonly hint: string | undefined;

  constructor(code: string, message: string, options: { path?: string; hint?: string } = {}) {
    super(message);
    this.name = 'ReceiptCliError';
    this.code = code;
    if (options.path !== undefined) this.path = options.path;
    if (options.hint !== undefined) this.hint = options.hint;
  }
}

interface ReceiptValues {
  task?: string;
  out?: string;
  receipt?: string;
  stdout?: string;
  force?: boolean;
  json?: boolean;
}

interface ParsedReceiptArgs {
  kind: 'help' | 'skeleton' | 'check';
  values: ReceiptValues;
}

const HELP_TOKENS = new Set(['--help', '-h', 'help']);
const USAGE_HINT = 'Run: flow receipt --help for valid flags.';

function ioMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errnoCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

function isUsageError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code.startsWith('ERR_PARSE_ARGS_');
}

function parseReceiptArgs(argv: string[]): ParsedReceiptArgs {
  if (argv.length === 0) {
    throw new ReceiptCliError('USAGE_ERROR', 'missing receipt subcommand (skeleton / check)', { hint: USAGE_HINT });
  }
  const first = argv[0] ?? '';
  if (HELP_TOKENS.has(first)) return { kind: 'help', values: {} };
  if (first !== 'skeleton' && first !== 'check') {
    throw new ReceiptCliError('USAGE_ERROR', 'unknown receipt subcommand: ' + first, { hint: 'Use skeleton or check; run flow receipt --help.' });
  }
  const rest = argv.slice(1);
  if (rest.some((token) => HELP_TOKENS.has(token))) return { kind: 'help', values: {} };
  const options: Record<string, { type: 'string' | 'boolean' }> = {
    task: { type: 'string' },
    json: { type: 'boolean' },
  };
  if (first === 'skeleton') {
    options.out = { type: 'string' };
    options.force = { type: 'boolean' };
  } else {
    options.receipt = { type: 'string' };
    options.stdout = { type: 'string' };
  }
  let parsed: { values: Record<string, unknown> };
  try {
    parsed = parseArgs({ args: rest, options, strict: true, allowPositionals: false }) as { values: Record<string, unknown> };
  } catch (error) {
    if (isUsageError(error)) {
      throw new ReceiptCliError('USAGE_ERROR', error instanceof Error ? error.message : String(error), { hint: USAGE_HINT });
    }
    throw error;
  }
  const raw = parsed.values;
  const values: ReceiptValues = {
    ...(typeof raw.task === 'string' ? { task: raw.task } : {}),
    ...(typeof raw.out === 'string' ? { out: raw.out } : {}),
    ...(typeof raw.receipt === 'string' ? { receipt: raw.receipt } : {}),
    ...(typeof raw.stdout === 'string' ? { stdout: raw.stdout } : {}),
    ...(raw.force === true ? { force: true } : {}),
    ...(raw.json === true ? { json: true } : {}),
  };
  for (const name of ['task', 'out', 'receipt', 'stdout'] as const) {
    const value = values[name];
    if (value !== undefined && value === '') {
      throw new ReceiptCliError('USAGE_ERROR', '--' + name + ' requires a non-empty value', { hint: USAGE_HINT });
    }
  }
  if (values.task === undefined) throw new ReceiptCliError('USAGE_ERROR', 'missing required option --task=<task.json>', { hint: USAGE_HINT });
  if (first === 'skeleton') {
    if (values.out === undefined) throw new ReceiptCliError('USAGE_ERROR', 'missing required option --out=<file>', { hint: USAGE_HINT });
  } else if (values.receipt === undefined) {
    throw new ReceiptCliError('USAGE_ERROR', 'missing required option --receipt=<file>', { hint: USAGE_HINT });
  }
  return { kind: first, values };
}

function readBytes(path: string, code: string, label: string): Buffer {
  try {
    return readFileSync(path);
  } catch (error) {
    throw new ReceiptCliError(code, 'cannot read ' + label + ' file: ' + ioMessage(error), { path });
  }
}

function decodeUtf8(bytes: Uint8Array, invalidCode: string, label: string, path: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new ReceiptCliError(invalidCode, label + ' file is not valid UTF-8', { path });
  }
}

function parseTask(path: string): ReceiptTaskSpec {
  const bytes = readBytes(path, 'TASK_READ_ERROR', 'task');
  const text = decodeUtf8(bytes, 'TASK_INVALID', 'task', path);
  try {
    return parseReceiptTaskSpec(text);
  } catch (error) {
    if (error instanceof ReceiptHelperError) throw new ReceiptCliError(error.code, error.message, { path });
    throw error;
  }
}

function runSkeleton(values: ReceiptValues): number {
  const task = values.task as string;
  const out = values.out as string;
  const force = values.force === true;
  const spec = parseTask(task);
  const skeleton = buildReceiptSkeleton(spec);

  let outIsDirectory = false;
  try {
    outIsDirectory = statSync(out).isDirectory();
  } catch (error) {
    const code = errnoCode(error);
    if (code !== 'ENOENT' && code !== 'ENOTDIR') {
      throw new ReceiptCliError('OUTPUT_WRITE_ERROR', 'cannot inspect output path: ' + ioMessage(error), { path: out });
    }
  }
  if (outIsDirectory) {
    throw new ReceiptCliError('OUTPUT_WRITE_ERROR', 'output path is a directory: ' + out, { path: out });
  }
  if (!force && existsSync(out)) {
    throw new ReceiptCliError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + out, {
      path: out,
      hint: 'Choose another --out path or pass --force explicitly.',
    });
  }
  let replaced = false;
  try {
    replaced = statSync(out).isFile();
  } catch {
    replaced = false;
  }
  try {
    writeFileAtomic(out, skeleton, { force });
  } catch (error) {
    if (errnoCode(error) === 'EEXIST') {
      throw new ReceiptCliError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + out, {
        path: out,
        hint: 'Choose another --out path or pass --force explicitly.',
      });
    }
    throw new ReceiptCliError('OUTPUT_WRITE_ERROR', 'cannot write output file: ' + ioMessage(error), { path: out });
  }
  if (values.json === true) {
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: true,
      command: 'receipt',
      subcommand: 'skeleton',
      out,
      replaced,
      sectionCount: spec.sections.length,
      criterionCount: spec.criteria.length,
    }) + '\n');
  } else {
    process.stdout.write('receipt skeleton written: ' + out + '\n');
  }
  return 0;
}

function runCheck(values: ReceiptValues): number {
  const task = values.task as string;
  const receipt = values.receipt as string;
  const spec = parseTask(task);
  const receiptBytes = readBytes(receipt, 'RECEIPT_READ_ERROR', 'receipt');
  const receiptText = decodeUtf8(receiptBytes, 'RECEIPT_INVALID', 'receipt', receipt);
  let stdoutBytes: Uint8Array | undefined;
  if (values.stdout !== undefined) stdoutBytes = readBytes(values.stdout, 'STDOUT_READ_ERROR', 'stdout');
  const report = stdoutBytes === undefined
    ? checkReceiptText(spec, receiptText, { receiptBytes })
    : checkReceiptText(spec, receiptText, { receiptBytes, stdoutBytes });
  if (values.json === true) {
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: report.ok,
      command: 'receipt',
      subcommand: 'check',
      kind: report.kind,
      ...(report.taskId === undefined ? {} : { taskId: report.taskId }),
      stdoutCompared: report.stdoutCompared,
      findings: report.findings,
      scopeNote: report.scopeNote,
    }) + '\n');
  } else {
    if (report.ok) {
      process.stdout.write('receipt preflight: no findings' + (report.stdoutCompared ? ' (stdout matches byte for byte)' : '') + '\n');
    } else {
      for (const finding of report.findings) {
        process.stdout.write('line ' + finding.line + ' ' + finding.code + ': ' + finding.message + '\n');
      }
      process.stdout.write('receipt preflight: ' + report.findings.length + ' finding(s)\n');
    }
    process.stdout.write(report.scopeNote + '\n');
  }
  return report.ok ? 0 : 1;
}

function reportReceiptFailure(json: boolean, subcommand: 'skeleton' | 'check' | null, error: unknown): number {
  let code = 'INTERNAL_ERROR';
  let message = ioMessage(error);
  let path: string | undefined;
  let hint: string | undefined;
  if (error instanceof ReceiptCliError) {
    code = error.code;
    message = error.message;
    path = error.path;
    hint = error.hint;
  } else if (error instanceof ReceiptHelperError) {
    code = error.code;
    message = error.message;
  }
  if (json) {
    const errorBody: Record<string, unknown> = { code, message };
    if (path !== undefined) errorBody.path = path;
    if (hint !== undefined) errorBody.hint = hint;
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: false,
      command: 'receipt',
      subcommand,
      error: errorBody,
    }) + '\n');
  } else {
    process.stderr.write('receipt: ' + code + ': ' + message + '\n');
    if (path !== undefined) process.stderr.write('Path: ' + path + '\n');
    if (hint !== undefined) process.stderr.write('Hint: ' + hint + '\n');
  }
  return 2;
}

export function runReceipt(argv: string[]): number {
  const wantsJson = argv.includes('--json');
  let subcommand: 'skeleton' | 'check' | null = null;
  try {
    const parsed = parseReceiptArgs(argv);
    if (parsed.kind === 'help') {
      process.stdout.write(RECEIPT_USAGE + '\n');
      return 0;
    }
    subcommand = parsed.kind;
    return parsed.kind === 'skeleton' ? runSkeleton(parsed.values) : runCheck(parsed.values);
  } catch (error) {
    return reportReceiptFailure(wantsJson, subcommand, error);
  }
}
