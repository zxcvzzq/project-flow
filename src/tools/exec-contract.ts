import { closeSync, existsSync, fsyncSync, linkSync, openSync, readFileSync, renameSync, unlinkSync, writeSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { checkExecContract, compileExecContract } from '../core/exec-contract.ts';
import type { ExecContractInput, ExecContractResult, ExecGitFacts } from '../core/exec-contract.ts';

class CliInputError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CliInputError';
    this.code = code;
  }
}

interface ParsedArgs {
  command: 'compile' | 'check';
  values: Record<string, string>;
  json: boolean;
  force: boolean;
}

const VALUE_FLAGS = new Set(['task', 'book', 'runtime', 'out', 'contract', 'supplement']);
const USAGE = 'usage: node src/tools/exec-contract.ts compile --task=<task.json> --book=<book.md> --runtime=<runtime.json> [--supplement=<file>] --out=<file> [--force] --json | check --task=<task.json> --book=<book.md> --runtime=<runtime.json> --contract=<file> [--supplement=<file>] --json';

function parseArgs(argv: string[]): ParsedArgs {
  const command = argv[0];
  if (command !== 'compile' && command !== 'check') {
    throw new CliInputError('USAGE', USAGE);
  }
  const values: Record<string, string> = {};
  let json = false;
  let force = false;
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';
    if (!arg.startsWith('--') || arg === '--') throw new CliInputError('USAGE', 'unexpected positional argument: ' + arg + '; ' + USAGE);
    const equals = arg.indexOf('=');
    if (equals < 0) {
      const name = arg.slice(2);
      if (name === 'json') {
        json = true;
        continue;
      }
      if (name === 'force' && command === 'compile') {
        force = true;
        continue;
      }
      throw new CliInputError('USAGE', 'unknown or non-value option ' + arg + '; ' + USAGE);
    }
    const name = arg.slice(2, equals);
    const value = arg.slice(equals + 1);
    if (!VALUE_FLAGS.has(name)) throw new CliInputError('USAGE', 'unknown option --' + name + '; ' + USAGE);
    if (command === 'compile' && name === 'contract') throw new CliInputError('USAGE', '--contract is only valid for check; ' + USAGE);
    if (command === 'check' && name === 'out') throw new CliInputError('USAGE', '--out is only valid for compile; ' + USAGE);
    if (Object.prototype.hasOwnProperty.call(values, name)) throw new CliInputError('USAGE', 'duplicate option --' + name);
    if (value === '') throw new CliInputError('USAGE', 'option --' + name + ' requires a non-empty value');
    values[name] = value;
  }
  const required = command === 'compile' ? ['task', 'book', 'runtime', 'out'] : ['task', 'book', 'runtime', 'contract'];
  for (const name of required) {
    if (values[name] === undefined) throw new CliInputError('USAGE', 'missing required option --' + name + '=<path>; ' + USAGE);
  }
  return { command, values, json, force };
}

function emit(value: unknown): void {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function emitError(code: string, message: string): void {
  emit({ schemaVersion: 1, ok: false, error: { code, message } });
}

function readText(path: string, label: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    throw new CliInputError('FILE_IO_ERROR', 'cannot read ' + label + ' ' + path + ': ' + (error instanceof Error ? error.message : String(error)));
  }
}

function writeContractAtomic(outPath: string, text: string, force: boolean): void {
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
      throw new CliInputError('FILE_IO_ERROR', 'cannot create temporary contract beside ' + outPath + ': ' + (error instanceof Error ? error.message : String(error)));
    }
  }
  if (fd === null || tempPath === null) {
    throw new CliInputError('FILE_IO_ERROR', 'cannot allocate a unique temporary contract file beside ' + outPath);
  }
  try {
    let offset = 0;
    while (offset < data.length) {
      const written = writeSync(fd, data, offset, data.length - offset);
      if (written <= 0) throw new Error('short write while writing temporary contract');
      offset += written;
    }
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    if (force) {
      renameSync(tempPath, absoluteOut);
      tempPath = null;
    } else {
      linkSync(tempPath, absoluteOut);
      unlinkSync(tempPath);
      tempPath = null;
    }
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
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new CliInputError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + outPath);
    }
    throw new CliInputError('FILE_IO_ERROR', 'cannot atomically write contract to ' + outPath + ': ' + (error instanceof Error ? error.message : String(error)));
  }
}

interface GitRunResult {
  status: number | null;
  stdout: string;
  stderr: string;
  error?: Error;
}

function runGit(workdir: string, args: string[]): GitRunResult {
  const result = spawnSync('git', ['--no-optional-locks', '-C', workdir, ...args], {
    cwd: workdir,
    encoding: 'utf8',
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
    maxBuffer: 4 * 1024 * 1024,
  });
  return {
    status: typeof result.status === 'number' ? result.status : null,
    stdout: typeof result.stdout === 'string' ? result.stdout.trim() : '',
    stderr: typeof result.stderr === 'string' ? result.stderr.trim() : '',
    error: result.error instanceof Error ? result.error : undefined,
  };
}

function unavailableGit(message: string): ExecGitFacts {
  return {
    available: false,
    head: null,
    tree: null,
    branch: null,
    worktreeClean: null,
    sourceHeadResolves: false,
    sourceHeadTree: null,
    sourceHeadIsAncestorOfHead: false,
    baselineResolves: false,
    baselineIsAncestorOfHead: false,
    errors: [message],
  };
}

function readGitFacts(workdir: string, sourceHead: string | null, baseline: string | null): ExecGitFacts {
  const errors: string[] = [];
  const recordError = (result: GitRunResult): void => {
    if (result.error) errors.push(result.error.message);
    else if (result.status !== 0 && result.stderr !== '') errors.push(result.stderr);
  };
  const headResult = runGit(workdir, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']);
  if (headResult.error) return unavailableGit(headResult.error.message);
  if (headResult.status !== 0) recordError(headResult);
  const head = headResult.status === 0 && /^[0-9a-f]{40}$/u.test(headResult.stdout) ? headResult.stdout : null;
  const treeResult = runGit(workdir, ['rev-parse', '--verify', '--quiet', 'HEAD^{tree}']);
  if (treeResult.status !== 0) recordError(treeResult);
  const tree = treeResult.status === 0 && /^[0-9a-f]{40}$/u.test(treeResult.stdout) ? treeResult.stdout : null;
  const branchResult = runGit(workdir, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  if (branchResult.status !== 0 && branchResult.status !== 1) recordError(branchResult);
  const branch = branchResult.status === 0 && branchResult.stdout !== '' ? branchResult.stdout : null;
  const statusResult = runGit(workdir, ['status', '--porcelain', '--untracked-files=all']);
  if (statusResult.status !== 0) recordError(statusResult);
  const worktreeClean = statusResult.status === 0 ? statusResult.stdout === '' : null;

  let sourceHeadResolves: boolean | null = false;
  let sourceHeadTree: string | null = null;
  let sourceHeadIsAncestorOfHead: boolean | null = false;
  if (sourceHead !== null && /^[0-9a-f]{40}$/u.test(sourceHead)) {
    const sourceResolve = runGit(workdir, ['rev-parse', '--verify', '--quiet', sourceHead + '^{commit}']);
    sourceHeadResolves = sourceResolve.status === 0 && sourceResolve.stdout === sourceHead;
    if (!sourceHeadResolves) recordError(sourceResolve);
    if (sourceHeadResolves) {
      const sourceTree = runGit(workdir, ['rev-parse', '--verify', '--quiet', sourceHead + '^{tree}']);
      sourceHeadTree = sourceTree.status === 0 ? sourceTree.stdout : null;
      if (sourceTree.status !== 0) recordError(sourceTree);
      const ancestor = runGit(workdir, ['merge-base', '--is-ancestor', sourceHead, 'HEAD']);
      if (ancestor.status === 0) sourceHeadIsAncestorOfHead = true;
      else if (ancestor.status === 1) sourceHeadIsAncestorOfHead = false;
      else {
        sourceHeadIsAncestorOfHead = null;
        recordError(ancestor);
      }
    }
  }

  let baselineResolves: boolean | null = false;
  let baselineIsAncestorOfHead: boolean | null = false;
  if (baseline !== null && /^[0-9a-f]{40}$/u.test(baseline)) {
    const baselineResolve = runGit(workdir, ['rev-parse', '--verify', '--quiet', baseline + '^{commit}']);
    baselineResolves = baselineResolve.status === 0 && baselineResolve.stdout === baseline;
    if (!baselineResolves) recordError(baselineResolve);
    if (baselineResolves) {
      const ancestor = runGit(workdir, ['merge-base', '--is-ancestor', baseline, 'HEAD']);
      if (ancestor.status === 0) baselineIsAncestorOfHead = true;
      else if (ancestor.status === 1) baselineIsAncestorOfHead = false;
      else {
        baselineIsAncestorOfHead = null;
        recordError(ancestor);
      }
    }
  }

  return {
    available: true,
    head,
    tree,
    branch,
    worktreeClean,
    sourceHeadResolves,
    sourceHeadTree,
    sourceHeadIsAncestorOfHead,
    baselineResolves,
    baselineIsAncestorOfHead,
    errors: [...new Set(errors)].slice(0, 30),
  };
}

function collectGitFacts(runtimeRaw: string): ExecGitFacts | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(runtimeRaw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
  const runtime = parsed as Record<string, unknown>;
  const workdir = typeof runtime.workdir === 'string' && runtime.workdir.trim() !== '' ? runtime.workdir : null;
  if (workdir === null || !isAbsolute(workdir)) return null;
  const sourceHead = typeof runtime.sourceHead === 'string' && runtime.sourceHead.trim() !== '' ? runtime.sourceHead : null;
  const baseline = typeof runtime.baseline === 'string' && runtime.baseline.trim() !== '' ? runtime.baseline : null;
  try {
    return readGitFacts(workdir, sourceHead, baseline);
  } catch (error) {
    return unavailableGit(error instanceof Error ? error.message : String(error));
  }
}

function semanticPayload(command: 'compile' | 'check', result: ExecContractResult): Record<string, unknown> {
  return {
    schemaVersion: 1,
    ok: result.ok,
    command,
    contractSha256: result.contractSha256,
    coreSha256: result.coreSha256,
    coreByteLength: result.coreByteLength,
    supplementSha256: result.supplementSha256,
    expectedContractSha256: result.expectedContractSha256 ?? null,
    findings: result.findings,
  };
}

function run(argv: string[]): number {
  try {
    const args = parseArgs(argv);
    if (args.command === 'compile' && !args.force && existsSync(args.values.out as string)) {
      throw new CliInputError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + args.values.out);
    }
    const taskRaw = readText(args.values.task as string, 'task package');
    const bookRaw = readText(args.values.book as string, 'task book');
    const runtimeRaw = readText(args.values.runtime as string, 'runtime facts');
    const supplementRaw = args.values.supplement === undefined ? undefined : readText(args.values.supplement, 'supplement');
    const input: ExecContractInput = {
      taskRaw,
      bookRaw,
      runtimeRaw,
      ...(supplementRaw === undefined ? {} : { supplementRaw }),
      git: collectGitFacts(runtimeRaw),
    };
    let result: ExecContractResult;
    if (args.command === 'compile') {
      result = compileExecContract(input);
      if (result.ok && result.contract !== null) {
        writeContractAtomic(args.values.out as string, result.contract, args.force);
      }
    } else {
      const supplied = readText(args.values.contract as string, 'supplied contract');
      result = checkExecContract(input, supplied);
    }
    emit(semanticPayload(args.command, result));
    return result.ok ? 0 : 1;
  } catch (error) {
    if (error instanceof CliInputError) {
      emitError(error.code, error.message);
      return 2;
    }
    emitError('TOOL_ERROR', error instanceof Error ? error.message : String(error));
    return 2;
  }
}

process.exitCode = run(process.argv.slice(2));
