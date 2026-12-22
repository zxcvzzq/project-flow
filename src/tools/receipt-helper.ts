/**
 * Standalone mechanical receipt-helper entry point (Node built-ins only).
 *
 * Usage:
 *   node src/tools/receipt-helper.ts skeleton --task=<task.json> --out=<file> [--force] --json
 *   node src/tools/receipt-helper.ts check --task=<task.json> --receipt=<file> [--stdout=<file>] --json
 *
 * Exit codes: 0 ok / no findings; 1 findings or existing output without --force;
 * 2 usage, input or IO error. Errors are printed without stack traces.
 */

import { readFileSync, statSync } from 'node:fs';
import { writeFileAtomic } from '../core/atomic.ts';
import {
  buildReceiptSkeleton,
  checkReceiptText,
  parseReceiptTaskSpec,
  RECEIPT_HELPER_SCHEMA_VERSION,
  RECEIPT_HELPER_TOOL,
  ReceiptHelperError,
} from '../core/receipt-helper.ts';
import type { ReceiptTaskSpec } from '../core/receipt-helper.ts';

const USAGE = [
  'Mechanical receipt-helper: deterministic skeleton and read-only preflight.',
  '',
  'Usage:',
  '  node src/tools/receipt-helper.ts skeleton --task=<task.json> --out=<file> [--force] --json',
  '  node src/tools/receipt-helper.ts check --task=<task.json> --receipt=<file> [--stdout=<file>] --json',
  '',
  'Skeleton writes a deterministic task-shaped receipt whose every builder-supplied',
  'value is the placeholder 待填; it never fills evidence or a verdict. An existing',
  'output is not changed without --force; --force replaces it atomically.',
  '',
  'Check reads the receipt only and prints a preflight report. Exit 0 means no',
  'mechanical findings (not acceptance), 1 means findings, 2 means usage/input/IO',
  'error. With --stdout, the whole receipt file is compared byte for byte with the',
  'stdout capture; without --stdout no comparison is claimed.',
  '',
  'Scope limits: this is mechanical preflight only. It does not verify whether',
  'evidence is true or semantically sufficient and does not replace check-return',
  'or acceptance. It cannot detect semantic substitution that the receipt alone',
  'cannot prove (for example, a long script summary presented as full text).',
].join('\n');

interface ParsedArgs {
  command?: string;
  task?: string;
  out?: string;
  receipt?: string;
  stdout?: string;
  force: boolean;
  json: boolean;
  help: boolean;
}

class CliError extends Error {
  readonly code: string;
  readonly exitCode: number;
  readonly path?: string;
  readonly hint?: string;

  constructor(code: string, message: string, exitCode = 2, options: { path?: string; hint?: string } = {}) {
    super(message);
    this.name = 'CliError';
    this.code = code;
    this.exitCode = exitCode;
    if (options.path !== undefined) this.path = options.path;
    if (options.hint !== undefined) this.hint = options.hint;
  }
}

function usageError(message: string, hint?: string): CliError {
  return new CliError('USAGE_ERROR', message, 2, hint === undefined ? {} : { hint });
}

function parseArgv(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = { force: false, json: false, help: false };
  const seenValues = new Set<string>();
  let commandSeen = false;
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i] ?? '';
    if (token === '-h' || token === '--help') {
      parsed.help = true;
      continue;
    }
    if (!token.startsWith('-')) {
      if (commandSeen) throw usageError('unexpected positional argument: ' + token);
      parsed.command = token;
      commandSeen = true;
      continue;
    }
    if (token === '--force' || token === '--json') {
      const flag = token === '--force' ? 'force' : 'json';
      if (parsed[flag]) throw usageError('duplicate option: ' + token);
      parsed[flag] = true;
      continue;
    }
    if (!token.startsWith('--')) throw usageError('unknown option: ' + token);
    const equalsAt = token.indexOf('=');
    const name = equalsAt >= 0 ? token.slice(2, equalsAt) : token.slice(2);
    if (name !== 'task' && name !== 'out' && name !== 'receipt' && name !== 'stdout') {
      throw usageError('unknown option: --' + name);
    }
    let value: string | undefined;
    if (equalsAt >= 0) {
      value = token.slice(equalsAt + 1);
    } else {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) throw usageError('option --' + name + ' requires a value');
      value = next;
      i++;
    }
    if (value === '') throw usageError('option --' + name + ' requires a non-empty value');
    if (seenValues.has(name)) throw usageError('duplicate option: --' + name);
    seenValues.add(name);
    if (name === 'task') parsed.task = value;
    else if (name === 'out') parsed.out = value;
    else if (name === 'receipt') parsed.receipt = value;
    else parsed.stdout = value;
  }
  return parsed;
}

function ioMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function errnoCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

function readBytes(path: string, code: string, label: string): Buffer {
  try {
    return readFileSync(path);
  } catch (error) {
    throw new CliError(code, 'cannot read ' + label + ' file: ' + ioMessage(error), 2, { path });
  }
}

function decodeUtf8(bytes: Uint8Array, invalidCode: string, label: string, path: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new CliError(invalidCode, label + ' file is not valid UTF-8', 2, { path });
  }
}

function parseTask(path: string): ReceiptTaskSpec {
  const bytes = readBytes(path, 'TASK_READ_ERROR', 'task');
  const text = decodeUtf8(bytes, 'TASK_INVALID', 'task', path);
  try {
    return parseReceiptTaskSpec(text);
  } catch (error) {
    if (error instanceof ReceiptHelperError) throw new CliError(error.code, error.message, 2, { path });
    throw error;
  }
}

function printJson(value: unknown): void {
  process.stdout.write(JSON.stringify(value, null, 2) + '\n');
}

function validateSkeletonArgs(args: ParsedArgs): { task: string; out: string } {
  if (args.task === undefined) throw usageError('skeleton requires --task=<file>');
  if (args.out === undefined) throw usageError('skeleton requires --out=<file>');
  if (args.receipt !== undefined) throw usageError('--receipt is only valid for check');
  if (args.stdout !== undefined) throw usageError('--stdout is only valid for check');
  return { task: args.task, out: args.out };
}

function runSkeleton(args: ParsedArgs): number {
  const { task, out } = validateSkeletonArgs(args);
  const spec = parseTask(task);
  const skeleton = buildReceiptSkeleton(spec);

  let outIsDirectory = false;
  try {
    outIsDirectory = statSync(out).isDirectory();
  } catch (error) {
    const code = errnoCode(error);
    if (code !== 'ENOENT' && code !== 'ENOTDIR') {
      throw new CliError('OUTPUT_WRITE_ERROR', 'cannot inspect output path: ' + ioMessage(error), 2, { path: out });
    }
  }
  if (outIsDirectory) {
    throw new CliError('OUTPUT_WRITE_ERROR', 'output path is a directory: ' + out, 2, { path: out });
  }

  let replaced = false;
  try {
    replaced = statSync(out).isFile();
  } catch {
    replaced = false;
  }
  try {
    writeFileAtomic(out, skeleton, { force: args.force });
  } catch (error) {
    if (errnoCode(error) === 'EEXIST') {
      throw new CliError('OUTPUT_EXISTS', 'output file already exists; pass --force to replace it', 1, {
        path: out,
        hint: 're-run with --force to replace the existing file atomically',
      });
    }
    throw new CliError('OUTPUT_WRITE_ERROR', 'cannot write output file: ' + ioMessage(error), 2, { path: out });
  }

  if (args.json) {
    printJson({
      schemaVersion: RECEIPT_HELPER_SCHEMA_VERSION,
      tool: RECEIPT_HELPER_TOOL,
      command: 'skeleton',
      ok: true,
      out,
      replaced,
      sectionCount: spec.sections.length,
      criterionCount: spec.criteria.length,
    });
  } else {
    process.stdout.write('receipt skeleton written: ' + out + '\n');
  }
  return 0;
}

function validateCheckArgs(args: ParsedArgs): { task: string; receipt: string; stdout?: string } {
  if (args.task === undefined) throw usageError('check requires --task=<file>');
  if (args.receipt === undefined) throw usageError('check requires --receipt=<file>');
  if (args.out !== undefined) throw usageError('--out is only valid for skeleton');
  if (args.force) throw usageError('--force is only valid for skeleton');
  return args.stdout === undefined
    ? { task: args.task, receipt: args.receipt }
    : { task: args.task, receipt: args.receipt, stdout: args.stdout };
}

function runCheck(args: ParsedArgs): number {
  const paths = validateCheckArgs(args);
  const spec = parseTask(paths.task);
  const receiptBytes = readBytes(paths.receipt, 'RECEIPT_READ_ERROR', 'receipt');
  const receiptText = decodeUtf8(receiptBytes, 'RECEIPT_INVALID', 'receipt', paths.receipt);

  let stdoutBytes: Uint8Array | undefined;
  if (paths.stdout !== undefined) stdoutBytes = readBytes(paths.stdout, 'STDOUT_READ_ERROR', 'stdout');

  const report = stdoutBytes === undefined
    ? checkReceiptText(spec, receiptText, { receiptBytes })
    : checkReceiptText(spec, receiptText, { receiptBytes, stdoutBytes });

  if (args.json) {
    printJson(report);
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

function errorEnvelope(error: unknown, args: ParsedArgs | undefined): { envelope: Record<string, unknown>; exitCode: number } {
  let code = 'UNEXPECTED_ERROR';
  let message = 'unexpected error';
  let exitCode = 2;
  let path: string | undefined;
  let hint: string | undefined;
  if (error instanceof CliError) {
    code = error.code;
    message = error.message;
    exitCode = error.exitCode;
    path = error.path;
    hint = error.hint;
  } else if (error instanceof ReceiptHelperError) {
    code = error.code;
    message = error.message;
  } else if (error instanceof Error) {
    message = error.message;
  }
  const errorBody: Record<string, unknown> = { code, message };
  if (path !== undefined) errorBody.path = path;
  if (hint !== undefined) errorBody.hint = hint;
  const envelope: Record<string, unknown> = {
    schemaVersion: RECEIPT_HELPER_SCHEMA_VERSION,
    tool: RECEIPT_HELPER_TOOL,
    command: args?.command ?? null,
    ok: false,
    error: errorBody,
  };
  return { envelope, exitCode };
}

function reportFailure(error: unknown, args: ParsedArgs | undefined, wantsJson: boolean): number {
  const { envelope, exitCode } = errorEnvelope(error, args);
  if (wantsJson) {
    printJson(envelope);
  } else {
    const body = envelope.error as { code: string; message: string; hint?: string };
    process.stderr.write('receipt-helper: ' + body.code + ': ' + body.message + '\n');
    if (body.hint !== undefined) process.stderr.write('hint: ' + body.hint + '\n');
    if (body.code === 'USAGE_ERROR') process.stderr.write('\n' + USAGE + '\n');
  }
  return exitCode;
}

function runCli(argv: string[]): number {
  const wantsJson = argv.includes('--json');
  let args: ParsedArgs | undefined;
  try {
    args = parseArgv(argv);
    if (args.help) {
      process.stdout.write(USAGE + '\n');
      return 0;
    }
    if (args.command === undefined) throw usageError('missing command (expected skeleton or check)');
    if (args.command === 'skeleton') return runSkeleton(args);
    if (args.command === 'check') return runCheck(args);
    throw usageError('unknown command: ' + args.command);
  } catch (error) {
    return reportFailure(error, args, wantsJson);
  }
}

process.exitCode = runCli(process.argv.slice(2));
