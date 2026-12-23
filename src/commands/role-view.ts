/**
 * `flow role-view` command layer: a thin product CLI over the accepted pure
 * `compileRoleView` / `checkRoleView` semantics in src/core/role-view.ts.
 *
 * Offline only: it does not run models, open the network, read host/runtime
 * state, or depend on the clock or cwd for its output bytes.
 * Exit codes: 0 success; 1 semantic rejection (invalid contract, invalid role,
 * view drift); 2 argument/IO error, including refusing to overwrite --out
 * without --force. Errors never print a stack trace.
 */
import {
  closeSync,
  existsSync,
  fsyncSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { checkRoleView, compileRoleView } from '../core/role-view.ts';
import type { RoleViewCheckResult, RoleViewCompileResult, RoleViewFinding } from '../core/role-view.ts';

export const ROLE_VIEW_USAGE = [
  'Usage: flow role-view compile --contract=<file> --role=<builder|auditor|reviewer|ops> --out=<file> [--force] [--json]',
  '       flow role-view check --contract=<file> --role=<builder|auditor|reviewer|ops> --view=<file> [--json]',
  '       flow role-view --help',
  '',
  'Offline product entry over the accepted role-view core: it does NOT run models,',
  'does not access the network, and does not call host/runtime services.',
  'compile writes the exact core view bytes atomically; without --force it refuses',
  'to overwrite an existing --out and a failed compile leaves no output file.',
  'check is read-only: it recompiles from the contract and role and compares the',
  'complete view bytes, never trusting a hash reported by the supplied view.',
  '--json prints schemaVersion/ok/command/role/contractSha256 (compile also viewSha256;',
  'failures include stable findings). Exit 0 success; 1 semantic rejection; 2 argument/IO error.',
].join('\n');

class RoleViewInputError extends Error {
  readonly code: string;
  readonly fix: string;
  readonly path: string | undefined;

  constructor(code: string, message: string, fix: string, path?: string) {
    super(message);
    this.name = 'RoleViewInputError';
    this.code = code;
    this.fix = fix;
    this.path = path;
  }
}

function isUsageError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code !== undefined &&
    typeof (error as { code?: unknown }).code === 'string' &&
    ((error as { code: string }).code.startsWith('ERR_PARSE_ARGS_'));
}

function emitJson(value: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

function inputFailure(
  json: boolean,
  command: string | null,
  role: string | null,
  contractSha256: string | null,
  error: RoleViewInputError,
): number {
  if (json) {
    const findings: RoleViewFinding[] = [{
      severity: 'error',
      code: error.code,
      path: error.path ?? 'arguments',
      message: error.message,
    }];
    emitJson({
      schemaVersion: 1,
      ok: false,
      command,
      role,
      contractSha256,
      ...(command === 'compile' ? { viewSha256: null } : {}),
      findings,
    });
  } else {
    process.stderr.write(`role-view: ${error.code}: ${error.message}\n`);
    if (error.path !== undefined) process.stderr.write(`Path: ${error.path}\n`);
    process.stderr.write(`Fix: ${error.fix}\n`);
  }
  return 2;
}

function readText(filePath: string, label: string): string {
  try {
    return readFileSync(filePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new RoleViewInputError(
      'FILE_IO_ERROR',
      `cannot read ${label} file${code === undefined ? '' : ` (${code})`}: ${filePath}`,
      `Make sure the ${label} file exists and is readable, then retry.`,
      filePath,
    );
  }
}

function atomicWrite(outPath: string, text: string, force: boolean): void {
  const absolute = isAbsolute(outPath) ? outPath : resolve(process.cwd(), outPath);
  if (!force && existsSync(absolute)) {
    throw new RoleViewInputError(
      'OUTPUT_EXISTS',
      `refusing to overwrite existing output without explicit --force: ${outPath}`,
      'Choose another --out path or pass --force explicitly.',
      outPath,
    );
  }
  let parentIsDirectory = false;
  try {
    parentIsDirectory = statSync(dirname(absolute)).isDirectory();
  } catch {
    parentIsDirectory = false;
  }
  if (!parentIsDirectory) {
    throw new RoleViewInputError(
      'OUTPUT_DIR_MISSING',
      `output directory does not exist: ${dirname(absolute)}`,
      'Create the output directory first or choose another --out path.',
      outPath,
    );
  }
  const tempPath = resolve(dirname(absolute), `.flow-role-view-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}-${basename(absolute)}.tmp`);
  let fd: number | null = null;
  let wroteTemp = false;
  try {
    fd = openSync(tempPath, 'wx', 0o644);
    wroteTemp = true;
    const data = Buffer.from(text, 'utf8');
    let offset = 0;
    while (offset < data.length) {
      const written = writeSync(fd, data, offset, data.length - offset);
      if (written <= 0) throw new Error('short write while writing temporary role view');
      offset += written;
    }
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    if (!force && existsSync(absolute)) {
      throw new RoleViewInputError(
        'OUTPUT_EXISTS',
        `refusing to overwrite existing output without explicit --force: ${outPath}`,
        'Choose another --out path or pass --force explicitly.',
        outPath,
      );
    }
    renameSync(tempPath, absolute);
    wroteTemp = false;
  } catch (error) {
    try {
      if (fd !== null) closeSync(fd);
    } catch {
      // The primary failure below is reported; cleanup is best effort.
    }
    try {
      if (wroteTemp) unlinkSync(tempPath);
    } catch {
      // The primary failure below is reported; cleanup is best effort.
    }
    if (error instanceof RoleViewInputError) throw error;
    throw new RoleViewInputError(
      'FILE_IO_ERROR',
      `cannot atomically write role view to ${outPath}: ${error instanceof Error ? error.message : String(error)}`,
      'Check the output path and permissions, then retry; no partial output is kept.',
      outPath,
    );
  }
}

function reportCompile(result: RoleViewCompileResult, json: boolean): number {
  if (result.ok && result.view !== null) {
    if (json) {
      emitJson({
        schemaVersion: 1,
        ok: true,
        command: 'compile',
        role: result.role,
        contractSha256: result.contractSha256,
        contractByteLength: result.contractByteLength,
        viewSha256: result.viewSha256,
        findings: [],
      });
    } else {
      process.stdout.write(`ok role=${String(result.role)} contractSha256=${String(result.contractSha256)} viewSha256=${String(result.viewSha256)}\n`);
    }
    return 0;
  }
  if (json) {
    emitJson({
      schemaVersion: 1,
      ok: false,
      command: 'compile',
      role: result.role,
      contractSha256: result.contractSha256,
      contractByteLength: result.contractByteLength,
      viewSha256: null,
      findings: result.findings,
    });
  } else {
    process.stdout.write('ok=false\n');
    for (const finding of result.findings) {
      process.stdout.write(`${finding.code} ${finding.path}: ${finding.message}\n`);
    }
  }
  return 1;
}

function reportCheck(result: RoleViewCheckResult, json: boolean): number {
  if (result.ok) {
    if (json) {
      emitJson({
        schemaVersion: 1,
        ok: true,
        command: 'check',
        role: result.role,
        contractSha256: result.contractSha256,
        viewSha256: result.viewSha256,
        expectedViewSha256: result.expectedViewSha256,
        findings: [],
      });
    } else {
      process.stdout.write(`ok role=${String(result.role)} contractSha256=${String(result.contractSha256)} viewSha256=${String(result.viewSha256)}\n`);
    }
    return 0;
  }
  if (json) {
    emitJson({
      schemaVersion: 1,
      ok: false,
      command: 'check',
      role: result.role,
      contractSha256: result.contractSha256,
      viewSha256: result.viewSha256,
      expectedViewSha256: result.expectedViewSha256,
      findings: result.findings,
    });
  } else {
    process.stdout.write('ok=false\n');
    for (const finding of result.findings) {
      process.stdout.write(`${finding.code} ${finding.path}: ${finding.message}\n`);
    }
  }
  return 1;
}

interface ParsedCommand {
  kind: 'help' | 'compile' | 'check';
  values: {
    contract?: string;
    role?: string;
    out?: string;
    view?: string;
    force?: boolean;
    json?: boolean;
  };
}

export function parseRoleViewArgs(argv: string[]): ParsedCommand {
  if (argv.length === 0) {
    throw new RoleViewInputError('MISSING_SUBCOMMAND', 'missing role-view subcommand (compile / check)', 'Run: flow role-view --help');
  }
  const first = argv[0] as string;
  if (first === '--help' || first === '-h' || first === 'help') return { kind: 'help', values: {} };
  if (first !== 'compile' && first !== 'check') {
    throw new RoleViewInputError('UNKNOWN_SUBCOMMAND', `unknown role-view subcommand: ${first}`, 'Use compile or check; run flow role-view --help.');
  }
  if (argv.slice(1).includes('--help') || argv.slice(1).includes('-h')) return { kind: 'help', values: {} };
  // Lazy import keeps the helper usable without pulling parseArgs at module load.
  return { kind: first, values: parseFlags(first, argv.slice(1)) };
}

function parseFlags(command: 'compile' | 'check', args: string[]): ParsedCommand['values'] {
  const options: Record<string, { type: 'string' | 'boolean' }> = {
    contract: { type: 'string' },
    role: { type: 'string' },
    json: { type: 'boolean' },
  };
  if (command === 'compile') {
    options.out = { type: 'string' };
    options.force = { type: 'boolean' };
  } else {
    options.view = { type: 'string' };
  }
  let parsed: { values: Record<string, unknown> };
  try {
    parsed = parseArgs({ args, options, strict: true, allowPositionals: false }) as { values: Record<string, unknown> };
  } catch (error) {
    if (isUsageError(error)) {
      throw new RoleViewInputError(
        'INVALID_ARGUMENT',
        error instanceof Error ? error.message : String(error),
        'Run flow role-view --help for valid flags.',
      );
    }
    throw error;
  }
  const values: ParsedCommand['values'] = {
    ...(parsed.values.contract !== undefined ? { contract: parsed.values.contract as string } : {}),
    ...(parsed.values.role !== undefined ? { role: parsed.values.role as string } : {}),
    ...(parsed.values.json === true ? { json: true } : {}),
    ...(command === 'compile' && parsed.values.out !== undefined ? { out: parsed.values.out as string } : {}),
    ...(command === 'compile' && parsed.values.force === true ? { force: true } : {}),
    ...(command === 'check' && parsed.values.view !== undefined ? { view: parsed.values.view as string } : {}),
  };
  const requireValue = (flag: string, value: string | undefined): string => {
    if (value === undefined) {
      throw new RoleViewInputError('MISSING_ARGUMENT', `missing --${flag}=<file> argument`, `Pass --${flag}=<file>; run flow role-view --help.`);
    }
    if (value === '') {
      throw new RoleViewInputError('EMPTY_ARGUMENT', `--${flag} requires a non-empty value`, `Pass a non-empty --${flag} value; run flow role-view --help.`);
    }
    return value;
  };
  requireValue('contract', values.contract);
  requireValue('role', values.role);
  if (command === 'compile') requireValue('out', values.out);
  else requireValue('view', values.view);
  return values;
}

export function runRoleView(argv: string[]): number {
  const jsonFlag = argv.includes('--json');
  let parsed: ParsedCommand | undefined;
  try {
    parsed = parseRoleViewArgs(argv);
  } catch (error) {
    if (error instanceof RoleViewInputError) return inputFailure(jsonFlag, null, null, null, error);
    return inputFailure(jsonFlag, null, null, null, new RoleViewInputError('INTERNAL_ERROR', error instanceof Error ? error.message : String(error), 'Report this to the maintainer.'));
  }
  if (parsed.kind === 'help') {
    process.stdout.write(`${ROLE_VIEW_USAGE}\n`);
    return 0;
  }
  const command = parsed.kind;
  const json = parsed.values.json === true;
  const role = parsed.values.role as string;
  const contractPath = parsed.values.contract as string;
  let contractRaw = '';
  let contractSha256: string | null = null;
  try {
    if (command === 'compile') {
      const outPath = parsed.values.out as string;
      const absoluteOut = isAbsolute(outPath) ? outPath : resolve(process.cwd(), outPath);
      if (parsed.values.force !== true && existsSync(absoluteOut)) {
        throw new RoleViewInputError(
          'OUTPUT_EXISTS',
          `refusing to overwrite existing output without explicit --force: ${outPath}`,
          'Choose another --out path or pass --force explicitly.',
          outPath,
        );
      }
      contractRaw = readText(contractPath, 'contract');
      contractSha256 = createSha256(contractRaw);
      const result = compileRoleView(contractRaw, role);
      if (!result.ok || result.view === null) return reportCompile(result, json);
      atomicWrite(outPath, result.view, parsed.values.force === true);
      return reportCompile(result, json);
    }
    contractRaw = readText(contractPath, 'contract');
    contractSha256 = createSha256(contractRaw);
    const viewRaw = readText(parsed.values.view as string, 'view');
    const result = checkRoleView(contractRaw, role, viewRaw);
    return reportCheck(result, json);
  } catch (error) {
    if (error instanceof RoleViewInputError) {
      return inputFailure(json, command, role, contractSha256, error);
    }
    return inputFailure(
      json,
      command,
      role,
      contractSha256,
      new RoleViewInputError('INTERNAL_ERROR', error instanceof Error ? error.message : String(error), 'Report this output to the maintainer; no output file is kept.'),
    );
  }
}

function createSha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}
