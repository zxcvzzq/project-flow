import { readFileSync } from 'node:fs';
import { decide, validateObservation, validateState, RUN_CONTINUE_SCHEMA_VERSION } from '../core/run-continue.ts';

class CliInputError extends Error {
  code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'CliInputError';
    this.code = code;
  }
}

interface ParsedArgs {
  statePath: string;
  observationPath: string;
}

const USAGE = 'usage: node src/tools/run-continue.ts decide --state=<state.json> --observation=<observation.json> --json';

function parseArgs(argv: string[]): ParsedArgs {
  if (argv[0] !== 'decide') {
    throw new CliInputError('USAGE', 'expected the decide command; ' + USAGE);
  }
  const values: Record<string, string> = {};
  let json = false;
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index] ?? '';
    if (!arg.startsWith('--') || arg === '--') {
      throw new CliInputError('USAGE', 'unexpected positional argument: ' + arg + '; ' + USAGE);
    }
    const equals = arg.indexOf('=');
    if (equals < 0) {
      if (arg === '--json') {
        json = true;
        continue;
      }
      throw new CliInputError('USAGE', 'unknown or non-value option ' + arg + '; ' + USAGE);
    }
    const name = arg.slice(2, equals);
    if (name !== 'state' && name !== 'observation') {
      throw new CliInputError('USAGE', 'unknown option --' + name + '; ' + USAGE);
    }
    const value = arg.slice(equals + 1);
    if (value === '') throw new CliInputError('USAGE', 'option --' + name + ' requires a non-empty value');
    if (Object.prototype.hasOwnProperty.call(values, name)) {
      throw new CliInputError('USAGE', 'duplicate option --' + name);
    }
    values[name] = value;
  }
  void json;
  if (values.state === undefined) {
    throw new CliInputError('USAGE', 'missing required option --state=<path>; ' + USAGE);
  }
  if (values.observation === undefined) {
    throw new CliInputError('USAGE', 'missing required option --observation=<path>; ' + USAGE);
  }
  return { statePath: values.state, observationPath: values.observation };
}

function emit(value: unknown): void {
  process.stdout.write(JSON.stringify(value) + '\n');
}

function emitError(code: string, message: string): void {
  emit({ schemaVersion: 1, ok: false, error: { code, message } });
}

function readJson(path: string, label: string): unknown {
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    throw new CliInputError('FILE_IO_ERROR', 'cannot read ' + label + ' ' + path + ': ' + (error instanceof Error ? error.message : String(error)));
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new CliInputError('INVALID_JSON', label + ' is not valid JSON: ' + (error instanceof Error ? error.message : String(error)));
  }
}

function run(argv: string[]): number {
  try {
    const args = parseArgs(argv);
    const stateRaw = readJson(args.statePath, 'state');
    const observationRaw = readJson(args.observationPath, 'observation');
    const state = validateState(stateRaw);
    if (!state.ok) {
      throw new CliInputError('INVALID_STATE', 'state schema invalid: ' + state.errors.join('; '));
    }
    const observation = validateObservation(observationRaw);
    if (!observation.ok) {
      throw new CliInputError('INVALID_OBSERVATION', 'observation schema invalid: ' + observation.errors.join('; '));
    }
    const decision = decide(state.value, observation.value);
    emit({ schemaVersion: RUN_CONTINUE_SCHEMA_VERSION, ok: true, command: 'decide', ...decision });
    return 0;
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
