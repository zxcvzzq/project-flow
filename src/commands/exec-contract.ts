/**
 * `flow contract` command layer: a thin product CLI over the accepted pure
 * `compileExecContract` / `checkExecContract` semantics in
 * src/core/exec-contract.ts.
 *
 * Offline only: no models, no network, no default budget from the environment.
 * Local git facts are gathered read-only with `git --no-optional-locks`, with the
 * same collection logic as the standalone src/tools/exec-contract.ts tool.
 * Exit codes: 0 success; 1 semantic rejection / findings; 2 usage, IO, invalid
 * UTF-8 / JSON or overwrite refusal. Errors never print a stack trace.
 */
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { writeFileAtomic } from '../core/atomic.ts';
import { checkExecContract, compileExecContract } from '../core/exec-contract.ts';
import type { ExecContractFinding, ExecContractInput, ExecContractResult, ExecGitFacts } from '../core/exec-contract.ts';

export const CONTRACT_USAGE = [
  'Usage: flow contract compile --task=<task.json> --book=<book.md> --runtime=<runtime.json> [--supplement=<file>] --out=<file> [--force] [--json]',
  '       flow contract check --task=<task.json> --book=<book.md> --runtime=<runtime.json> --contract=<file> [--supplement=<file>] [--json]',
  '       flow contract --help',
  '',
  'Offline product entry over the accepted exec-contract core (compileExecContract /',
  'checkExecContract). It does NOT run models, use the network or read a default budget.',
  'Local git facts are gathered read-only with git --no-optional-locks, exactly as the',
  'standalone src/tools/exec-contract.ts tool does.',
  '',
  'compile',
  '  Writes the compiled contract atomically and byte-for-byte identically to',
  '  node src/tools/exec-contract.ts compile. Without --force an existing --out is',
  '  refused with OUTPUT_EXISTS (exit 2) and left untouched; --force replaces atomically.',
  '  A semantic failure (exit 1) writes nothing, so no partial contract is left behind.',
  '',
  'check',
  '  Read-only: recompiles from the supplied task/book/runtime/supplement sources and',
  '  compares the complete supplied contract byte for byte (contract tamper, runtime',
  '  drift or source drift -> CONTRACT_DRIFT). Exit 0 pass, 1 findings, 2 usage/IO.',
  '',
  '--json',
  '  Prints exactly one JSON object line (schemaVersion, ok, command:"contract",',
  '  subcommand, findings, ...) and keeps stderr empty, including on exit 2 errors.',
  'Exit codes: 0 success; 1 semantic rejection / findings; 2 usage, IO, invalid UTF-8 /',
  'JSON, or overwrite refusal. Errors never print a stack trace.',
].join('\n');

class ContractInputError extends Error {
  readonly code: string;
  readonly path: string | undefined;
  readonly hint: string | undefined;

  constructor(code: string, message: string, options: { path?: string; hint?: string } = {}) {
    super(message);
    this.name = 'ContractInputError';
    this.code = code;
    if (options.path !== undefined) this.path = options.path;
    if (options.hint !== undefined) this.hint = options.hint;
  }
}

interface ContractValues {
  task?: string;
  book?: string;
  runtime?: string;
  supplement?: string;
  out?: string;
  contract?: string;
  force?: boolean;
  json?: boolean;
}

interface ParsedContractArgs {
  kind: 'help' | 'compile' | 'check';
  values: ContractValues;
}

const HELP_TOKENS = new Set(['--help', '-h', 'help']);
const USAGE_HINT = 'Run: flow contract --help for valid flags.';

function ioMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isUsageError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code.startsWith('ERR_PARSE_ARGS_');
}

function parseContractArgs(argv: string[]): ParsedContractArgs {
  if (argv.length === 0) {
    throw new ContractInputError('USAGE_ERROR', 'missing contract subcommand (compile / check)', { hint: USAGE_HINT });
  }
  const first = argv[0] ?? '';
  if (HELP_TOKENS.has(first)) return { kind: 'help', values: {} };
  if (first !== 'compile' && first !== 'check') {
    throw new ContractInputError('USAGE_ERROR', 'unknown contract subcommand: ' + first, { hint: 'Use compile or check; run flow contract --help.' });
  }
  const rest = argv.slice(1);
  if (rest.some((token) => HELP_TOKENS.has(token))) return { kind: 'help', values: {} };
  const options: Record<string, { type: 'string' | 'boolean' }> = {
    task: { type: 'string' },
    book: { type: 'string' },
    runtime: { type: 'string' },
    supplement: { type: 'string' },
    json: { type: 'boolean' },
  };
  if (first === 'compile') {
    options.out = { type: 'string' };
    options.force = { type: 'boolean' };
  } else {
    options.contract = { type: 'string' };
  }
  let parsed: { values: Record<string, unknown> };
  try {
    parsed = parseArgs({ args: rest, options, strict: true, allowPositionals: false }) as { values: Record<string, unknown> };
  } catch (error) {
    if (isUsageError(error)) {
      throw new ContractInputError('USAGE_ERROR', error instanceof Error ? error.message : String(error), { hint: USAGE_HINT });
    }
    throw error;
  }
  const raw = parsed.values;
  const values: ContractValues = {
    ...(typeof raw.task === 'string' ? { task: raw.task } : {}),
    ...(typeof raw.book === 'string' ? { book: raw.book } : {}),
    ...(typeof raw.runtime === 'string' ? { runtime: raw.runtime } : {}),
    ...(typeof raw.supplement === 'string' ? { supplement: raw.supplement } : {}),
    ...(typeof raw.out === 'string' ? { out: raw.out } : {}),
    ...(typeof raw.contract === 'string' ? { contract: raw.contract } : {}),
    ...(raw.force === true ? { force: true } : {}),
    ...(raw.json === true ? { json: true } : {}),
  };
  for (const name of ['task', 'book', 'runtime', 'supplement', 'out', 'contract'] as const) {
    const value = values[name];
    if (value !== undefined && value === '') {
      throw new ContractInputError('USAGE_ERROR', '--' + name + ' requires a non-empty value', { hint: USAGE_HINT });
    }
  }
  if (values.task === undefined) throw new ContractInputError('USAGE_ERROR', 'missing required option --task=<task.json>', { hint: USAGE_HINT });
  if (values.book === undefined) throw new ContractInputError('USAGE_ERROR', 'missing required option --book=<book.md>', { hint: USAGE_HINT });
  if (values.runtime === undefined) throw new ContractInputError('USAGE_ERROR', 'missing required option --runtime=<runtime.json>', { hint: USAGE_HINT });
  if (first === 'compile') {
    if (values.out === undefined) throw new ContractInputError('USAGE_ERROR', 'missing required option --out=<file>', { hint: USAGE_HINT });
  } else if (values.contract === undefined) {
    throw new ContractInputError('USAGE_ERROR', 'missing required option --contract=<file>', { hint: USAGE_HINT });
  }
  return { kind: first, values };
}

function readSource(path: string, label: string): string {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw new ContractInputError('FILE_IO_ERROR', 'cannot read ' + label + ' file (' + (error as NodeJS.ErrnoException).code + '): ' + path, { path });
  }
  try {
    // ignoreBOM keeps a leading BOM in the decoded text, exactly like readFileSync(path, 'utf8').
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new ContractInputError('FILE_ENCODING_ERROR', label + ' file is not valid UTF-8: ' + path, { path });
  }
}

function assertJsonSyntax(raw: string, label: string, path: string): void {
  try {
    JSON.parse(raw);
  } catch {
    throw new ContractInputError('INVALID_JSON', label + ' is not valid JSON: ' + path, { path });
  }
}

function errnoCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

function readContractInput(values: ContractValues): ExecContractInput {
  const taskPath = values.task as string;
  const runtimePath = values.runtime as string;
  const taskRaw = readSource(taskPath, 'task package');
  assertJsonSyntax(taskRaw, 'task package', taskPath);
  const bookRaw = readSource(values.book as string, 'task book');
  const runtimeRaw = readSource(runtimePath, 'runtime facts');
  assertJsonSyntax(runtimeRaw, 'runtime facts', runtimePath);
  const supplementRaw = values.supplement === undefined ? undefined : readSource(values.supplement, 'supplement');
  return {
    taskRaw,
    bookRaw,
    runtimeRaw,
    ...(supplementRaw === undefined ? {} : { supplementRaw }),
    git: collectGitFacts(runtimeRaw),
  };
}

function writeFindings(findings: ExecContractFinding[]): void {
  for (const finding of findings) {
    process.stdout.write(finding.severity + ' ' + finding.code + ' ' + finding.field + ': ' + finding.message + '\n');
  }
}

function reportContractResult(command: 'compile' | 'check', result: ExecContractResult, values: ContractValues, outPath?: string): number {
  const json = values.json === true;
  if (json) {
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: result.ok,
      command: 'contract',
      subcommand: command,
      contractSha256: result.contractSha256,
      coreSha256: result.coreSha256,
      coreByteLength: result.coreByteLength,
      supplementSha256: result.supplementSha256,
      expectedContractSha256: result.expectedContractSha256 ?? null,
      findings: result.findings,
    }) + '\n');
  } else if (command === 'compile') {
    if (result.findings.length > 0) writeFindings(result.findings);
    if (result.ok) {
      process.stdout.write('contract compiled: ' + String(outPath) + ' sha256=' + String(result.contractSha256) + ' bytes=' + String(result.coreByteLength) + '\n');
    } else {
      process.stdout.write('contract compile: ' + result.findings.length + ' finding(s)\n');
    }
  } else {
    if (result.findings.length > 0) writeFindings(result.findings);
    if (result.ok) process.stdout.write('contract check: ok sha256=' + String(result.contractSha256) + '\n');
    else process.stdout.write('contract check: ' + result.findings.length + ' finding(s)\n');
  }
  return result.ok ? 0 : 1;
}

function reportContractFailure(json: boolean, subcommand: 'compile' | 'check' | null, error: unknown): number {
  const mapped = error instanceof ContractInputError
    ? error
    : new ContractInputError('INTERNAL_ERROR', ioMessage(error), { hint: 'Report this output to the maintainer.' });
  if (json) {
    const errorBody: Record<string, unknown> = { code: mapped.code, message: mapped.message };
    if (mapped.path !== undefined) errorBody.path = mapped.path;
    if (mapped.hint !== undefined) errorBody.hint = mapped.hint;
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: false,
      command: 'contract',
      subcommand,
      error: errorBody,
    }) + '\n');
  } else {
    process.stderr.write('contract: ' + mapped.code + ': ' + mapped.message + '\n');
    if (mapped.path !== undefined) process.stderr.write('Path: ' + mapped.path + '\n');
    if (mapped.hint !== undefined) process.stderr.write('Hint: ' + mapped.hint + '\n');
  }
  return 2;
}

function runContractCommand(command: 'compile' | 'check', values: ContractValues): number {
  if (command === 'compile') {
    const outPath = values.out as string;
    const force = values.force === true;
    if (!force && existsSync(outPath)) {
      throw new ContractInputError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + outPath, {
        path: outPath,
        hint: 'Choose another --out path or pass --force explicitly.',
      });
    }
    const input = readContractInput(values);
    const result = compileExecContract(input);
    if (result.ok) {
      if (result.contract === null) {
        throw new ContractInputError('INTERNAL_ERROR', 'compileExecContract reported ok without a contract body');
      }
      try {
        writeFileAtomic(outPath, result.contract, { force });
      } catch (error) {
        if (errnoCode(error) === 'EEXIST') {
          throw new ContractInputError('OUTPUT_EXISTS', 'refusing to overwrite existing output without explicit --force: ' + outPath, {
            path: outPath,
            hint: 'Choose another --out path or pass --force explicitly.',
          });
        }
        throw new ContractInputError('OUTPUT_WRITE_ERROR', 'cannot write contract to ' + outPath + ': ' + ioMessage(error), { path: outPath });
      }
    }
    return reportContractResult('compile', result, values, outPath);
  }
  const input = readContractInput(values);
  const supplied = readSource(values.contract as string, 'supplied contract');
  const result = checkExecContract(input, supplied);
  return reportContractResult('check', result, values);
}

export function runContract(argv: string[]): number {
  const wantsJson = argv.includes('--json');
  let subcommand: 'compile' | 'check' | null = null;
  try {
    const parsed = parseContractArgs(argv);
    if (parsed.kind === 'help') {
      process.stdout.write(CONTRACT_USAGE + '\n');
      return 0;
    }
    subcommand = parsed.kind;
    return runContractCommand(parsed.kind, parsed.values);
  } catch (error) {
    return reportContractFailure(wantsJson, subcommand, error);
  }
}

// ---------------------------------------------------------------------------
// Read-only local git fact collection, kept identical to src/tools/exec-contract.ts
// (which cannot be imported here because that module executes its CLI on import).
// ---------------------------------------------------------------------------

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
