#!/usr/bin/env node
/**
 * Independent CLI for offline run evidence packs (PF-RUN-EVIDENCE-01/02).
 *
 *   begin  --root=<dir> --label=<id> --workspace=<clean-copy> --task=<task.json> --baseline=<oid> --session=<id> [--json]
 *   seal   --pack=<root>/<label> --capture=<dir> [--json]
 *   verify --pack=<dir> [--out=<file>] [--json]
 *
 * This file keeps only argv parsing, JSON emission and exit-code adaptation.
 * The begin/seal/verify I/O bodies live in src/commands/run-evidence.ts so
 * the foreground runner calls the same implementation in-process.
 */
import {
  RunEvidenceInputError,
  beginRunEvidence,
  sealRunEvidence,
  verifyRunEvidence,
} from '../commands/run-evidence.ts';

type Command = 'begin' | 'seal' | 'verify';

interface ParsedArgs {
  command: Command;
  values: Record<string, string>;
  json: boolean;
}

const USAGE =
  'usage: node src/tools/run-evidence.ts begin --root=<dir> --label=<id> --workspace=<clean-copy> --task=<task.json> --baseline=<oid> --session=<id> [--json] | seal --pack=<root>/<label> --capture=<dir> [--json] | verify --pack=<dir> [--out=<file>] [--json]';

const VALUE_FLAGS: Record<Command, Set<string>> = {
  begin: new Set(['root', 'label', 'workspace', 'task', 'baseline', 'session']),
  seal: new Set(['pack', 'capture']),
  verify: new Set(['pack', 'out']),
};

const REQUIRED_FLAGS: Record<Command, string[]> = {
  begin: ['root', 'label', 'workspace', 'task', 'baseline', 'session'],
  seal: ['pack', 'capture'],
  verify: ['pack'],
};

function parseArgs(argv: string[]): ParsedArgs {
  const command = argv[0];
  if (command !== 'begin' && command !== 'seal' && command !== 'verify') {
    throw new RunEvidenceInputError('USAGE', USAGE);
  }
  const values: Record<string, string> = {};
  let json = false;
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';
    if (arg === '--json') {
      json = true;
      continue;
    }
    if (!arg.startsWith('--') || arg === '--') {
      throw new RunEvidenceInputError('USAGE', 'unexpected positional argument: ' + arg + '; ' + USAGE);
    }
    const equals = arg.indexOf('=');
    if (equals < 0) {
      throw new RunEvidenceInputError('USAGE', 'unknown or non-value option ' + arg + '; ' + USAGE);
    }
    const name = arg.slice(2, equals);
    const value = arg.slice(equals + 1);
    if (!VALUE_FLAGS[command].has(name)) {
      throw new RunEvidenceInputError('USAGE', 'unknown option --' + name + ' for ' + command + '; ' + USAGE);
    }
    if (Object.prototype.hasOwnProperty.call(values, name)) {
      throw new RunEvidenceInputError('USAGE', 'duplicate option --' + name);
    }
    if (value === '') {
      throw new RunEvidenceInputError('USAGE', 'option --' + name + ' requires a non-empty value');
    }
    values[name] = value;
  }
  for (const name of REQUIRED_FLAGS[command]) {
    if (values[name] === undefined) {
      throw new RunEvidenceInputError('USAGE', 'missing required option --' + name + '=<value>; ' + USAGE);
    }
  }
  return { command, values, json };
}

function emit(value: unknown): void {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function emitError(command: string | null, code: string, message: string): void {
  emit({ schemaVersion: 1, ok: false, ...(command === null ? {} : { command }), error: { code, message } });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function main(argv: string[]): number {
  const commandName = argv[0] === 'begin' || argv[0] === 'seal' || argv[0] === 'verify' ? argv[0] : null;
  try {
    const args = parseArgs(argv);
    if (args.command === 'begin') {
      const result = beginRunEvidence({
        root: args.values.root as string,
        label: args.values.label as string,
        workspace: args.values.workspace as string,
        taskPath: args.values.task as string,
        baseline: args.values.baseline as string,
        session: args.values.session as string,
      });
      emit(result);
      return 0;
    }
    if (args.command === 'seal') {
      const result = sealRunEvidence({ pack: args.values.pack as string, capture: args.values.capture as string });
      emit(result);
      return result.ok ? 0 : 1;
    }
    const result = verifyRunEvidence({
      pack: args.values.pack as string,
      ...(args.values.out !== undefined ? { out: args.values.out } : {}),
    });
    emit(result);
    return result.ok ? 0 : 1;
  } catch (error) {
    if (error instanceof RunEvidenceInputError) {
      emitError(commandName, error.code, error.message);
      return 2;
    }
    emitError(commandName, 'TOOL_ERROR', errorMessage(error));
    return 2;
  }
}

process.exitCode = main(process.argv.slice(2));
