import { existsSync, openSync, closeSync, writeSync, fsyncSync, renameSync, unlinkSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileRoleView, checkRoleView } from '../core/role-view.ts';

const USAGE = [
  'usage:',
  '  node src/tools/role-view.ts compile --contract=<file> --role=<builder|auditor|reviewer|ops> --out=<file> [--force] [--json]',
  '  node src/tools/role-view.ts check --contract=<file> --role=<builder|auditor|reviewer|ops> --view=<file> [--json]',
  '  node src/tools/role-view.ts --help',
  '',
  'exit codes: exit 0 success; exit 1 semantic rejection (invalid contract, invalid role, role-view drift);',
  'exit 2 argument or IO error, including refusing to overwrite an existing --out without --force.',
  'compile writes deterministic UTF-8 bytes via a same-directory temporary file and atomic rename; a failed compile writes no out.',
  'check is read-only: it recompiles the view from the contract and role and compares every byte; it never trusts view-reported hashes.',
  'Both commands run standalone without the runner, network, models, credentials, clock, cwd-dependent output or environment defaults.',
].join('\n');

class CliInputError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

interface ParsedArgs {
  command: 'compile' | 'check';
  values: Record<string, string>;
  json: boolean;
  force: boolean;
}

function emit(value: unknown): void {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function emitError(code: string, message: string): void {
  emit({ schemaVersion: 1, ok: false, error: { code, message } });
}

function parseArgs(argv: string[]): ParsedArgs | 'help' {
  if (argv.length === 0) throw new CliInputError('USAGE', 'missing command; ' + USAGE);
  if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h' || argv[0] === 'help')) return 'help';
  if (argv.includes('--help') || argv.includes('-h')) return 'help';
  const command = argv[0];
  if (command !== 'compile' && command !== 'check') {
    throw new CliInputError('USAGE', 'unknown command ' + JSON.stringify(command) + '; ' + USAGE);
  }
  const valueOptions = command === 'compile' ? new Set(['contract', 'role', 'out']) : new Set(['contract', 'role', 'view']);
  const values: Record<string, string> = {};
  let json = false;
  let force = false;
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (!arg.startsWith('--')) throw new CliInputError('USAGE', 'unexpected argument ' + JSON.stringify(arg) + '; ' + USAGE);
    const body = arg.slice(2);
    const eq = body.indexOf('=');
    if (eq === -1) {
      if (body === 'json') {
        if (json) throw new CliInputError('USAGE', 'duplicate option --json');
        json = true;
        continue;
      }
      if (body === 'force' && command === 'compile') {
        if (force) throw new CliInputError('USAGE', 'duplicate option --force');
        force = true;
        continue;
      }
      throw new CliInputError('USAGE', 'unknown option --' + body + '; ' + USAGE);
    }
    const name = body.slice(0, eq);
    const value = body.slice(eq + 1);
    if (!valueOptions.has(name)) {
      throw new CliInputError('USAGE', 'unknown option --' + name + ' for ' + command + '; ' + USAGE);
    }
    if (Object.prototype.hasOwnProperty.call(values, name)) throw new CliInputError('USAGE', 'duplicate option --' + name);
    if (value === '') throw new CliInputError('USAGE', 'option --' + name + ' requires a non-empty value');
    values[name] = value;
  }
  for (const name of valueOptions) {
    if (values[name] === undefined) {
      throw new CliInputError('USAGE', 'missing required option --' + name + '=<' + (name === 'contract' || name === 'out' || name === 'view' ? 'file' : 'role') + '>; ' + USAGE);
    }
  }
  return { command, values, json, force };
}

function readText(path: string, label: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    throw new CliInputError('FILE_IO_ERROR', 'cannot read ' + label + ' ' + path + ': ' + (error instanceof Error ? error.message : String(error)));
  }
}

function writeAtomic(outPath: string, text: string, force: boolean): void {
  if (!force && existsSync(outPath)) {
    throw new CliInputError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + outPath);
  }
  const absoluteOut = resolve(outPath);
  const data = Buffer.from(text, 'utf8');
  let tempPath: string | null = null;
  let fd: number | null = null;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const candidate = absoluteOut + '.tmp-' + String(process.pid) + '-' + String(attempt);
    try {
      fd = openSync(candidate, 'wx', 0o600);
      tempPath = candidate;
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue;
      throw new CliInputError('FILE_IO_ERROR', 'cannot create temporary role view beside ' + outPath + ': ' + (error instanceof Error ? error.message : String(error)));
    }
  }
  if (fd === null || tempPath === null) {
    throw new CliInputError('FILE_IO_ERROR', 'cannot allocate a unique temporary role view file beside ' + outPath);
  }
  try {
    let offset = 0;
    while (offset < data.length) {
      const written = writeSync(fd, data, offset, data.length - offset);
      if (written <= 0) throw new Error('short write while writing temporary role view');
      offset += written;
    }
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    if (!force && existsSync(absoluteOut)) {
      throw new CliInputError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + outPath);
    }
    renameSync(tempPath, absoluteOut);
    tempPath = null;
  } catch (error) {
    try {
      if (fd !== null) closeSync(fd);
    } catch {
      // The primary failure below is reported; cleanup is best effort.
    }
    try {
      if (tempPath !== null) unlinkSync(tempPath);
    } catch {
      // The primary failure below is reported; cleanup is best effort.
    }
    if (error instanceof CliInputError) throw error;
    throw new CliInputError('FILE_IO_ERROR', 'cannot atomically write role view to ' + outPath + ': ' + (error instanceof Error ? error.message : String(error)));
  }
}

function reportCompile(result: ReturnType<typeof compileRoleView>, json: boolean): number {
  if (result.ok && result.view !== null) {
    if (json) {
      emit({
        schemaVersion: 1, ok: true, command: 'compile', role: result.role,
        contractSha256: result.contractSha256, contractByteLength: result.contractByteLength,
        viewSha256: result.viewSha256,
      });
    } else {
      process.stdout.write('ok role=' + String(result.role) + ' contractSha256=' + String(result.contractSha256) + ' viewSha256=' + String(result.viewSha256) + '\n');
    }
    return 0;
  }
  if (json) {
    emit({
      schemaVersion: 1, ok: false, command: 'compile', role: result.role,
      contractSha256: result.contractSha256, contractByteLength: result.contractByteLength,
      viewSha256: null, findings: result.findings,
    });
  } else {
    process.stdout.write('ok=false\n');
    for (const finding of result.findings) {
      process.stdout.write(finding.code + ' ' + finding.path + ': ' + finding.message + '\n');
    }
  }
  return 1;
}

function reportCheck(result: ReturnType<typeof checkRoleView>, json: boolean): number {
  if (result.ok) {
    if (json) {
      emit({
        schemaVersion: 1, ok: true, command: 'check', role: result.role,
        contractSha256: result.contractSha256, viewSha256: result.viewSha256,
        expectedViewSha256: result.expectedViewSha256,
      });
    } else {
      process.stdout.write('ok role=' + String(result.role) + ' contractSha256=' + String(result.contractSha256) + ' viewSha256=' + String(result.viewSha256) + '\n');
    }
    return 0;
  }
  if (json) {
    emit({
      schemaVersion: 1, ok: false, command: 'check', role: result.role,
      contractSha256: result.contractSha256, viewSha256: result.viewSha256,
      expectedViewSha256: result.expectedViewSha256, findings: result.findings,
    });
  } else {
    process.stdout.write('ok=false\n');
    for (const finding of result.findings) {
      process.stdout.write(finding.code + ' ' + finding.path + ': ' + finding.message + '\n');
    }
  }
  return 1;
}

function run(argv: string[]): number {
  let parsed: ParsedArgs | 'help';
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    if (error instanceof CliInputError) {
      emitError(error.code, error.message);
      return 2;
    }
    emitError('INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
    return 2;
  }
  if (parsed === 'help') {
    process.stdout.write(USAGE + '\n');
    return 0;
  }
  try {
    const json = parsed.json;
    if (parsed.command === 'compile') {
      const outPath = parsed.values.out as string;
      if (!parsed.force && existsSync(outPath)) {
        throw new CliInputError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + outPath);
      }
      const contractRaw = readText(parsed.values.contract as string, 'contract');
      const result = compileRoleView(contractRaw, parsed.values.role as string);
      if (!result.ok || result.view === null) return reportCompile(result, json);
      writeAtomic(outPath, result.view, parsed.force);
      return reportCompile(result, json);
    }
    const contractRaw = readText(parsed.values.contract as string, 'contract');
    const viewRaw = readText(parsed.values.view as string, 'view');
    const result = checkRoleView(contractRaw, parsed.values.role as string, viewRaw);
    return reportCheck(result, json);
  } catch (error) {
    if (error instanceof CliInputError) {
      emitError(error.code, error.message);
      return 2;
    }
    emitError('INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
    return 2;
  }
}

process.exitCode = run(process.argv.slice(2));
