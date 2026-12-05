/**
 * Pure functions for the optional gate environment contract: strict config
 * validation, sanitized environment construction, expected-text evaluation and
 * report types.
 *
 * No file reads, no command execution, no printing, no exits; execution and IO
 * live in the command layer. A config without an `environment` block never
 * reaches this module.
 */

/** Default `environment.checks[].timeoutMs`; config may override it. */
export const DEFAULT_ENVIRONMENT_CHECK_TIMEOUT_MS = 15_000;

/** Variables inherited when `environment.inheritEnv` is omitted. */
export const DEFAULT_INHERIT_ENV: readonly string[] = [
  'PATH',
  'HOME',
  'TMPDIR',
  'TMP',
  'TEMP',
  'LANG',
  'LC_ALL',
  'SHELL',
  'SYSTEMROOT',
  'COMSPEC',
  'PATHEXT',
];

export interface GateEnvironmentCheckConfig {
  id: string;
  command: string;
  /** Every item must appear in stdout; empty means no positive expectation. */
  expectContains: string[];
  /** No item may appear in stdout; empty means no negative expectation. */
  expectNotContains: string[];
  timeoutMs: number;
}

export interface GateEnvironmentConfig {
  id: string;
  inheritEnv: string[];
  vars: Record<string, string>;
  recheckBeforeEachStep: boolean;
  checks: GateEnvironmentCheckConfig[];
}

export type GateEnvironmentStatus = 'passed' | 'failed';

/** One check attempt; a re-run before a later step adds another entry with its own `phase`. */
export interface GateEnvironmentCheckReport {
  id: string;
  /** `pre` or `before:<stepId>`. */
  phase: string;
  status: GateEnvironmentStatus;
  /** null when the check timed out or could not be started. */
  exitCode: number | null;
  durationMs: number;
  stdoutTail: string;
  stderrTail: string;
}

export interface GateEnvironmentReport {
  id: string;
  status: GateEnvironmentStatus;
  recheckBeforeEachStep: boolean;
  checks: GateEnvironmentCheckReport[];
}

/** `--dry-run` preview of the environment block; no check runs. */
export interface GateEnvironmentDryRun {
  id: string;
  recheckBeforeEachStep: boolean;
  checks: Array<{ id: string; command: string; timeoutMs: number }>;
}

export interface GateEnvironmentExpectationFailure {
  kind: 'missing' | 'unexpected';
  text: string;
}

/** Invalid `environment` config; the gate command layer maps it to exit code 2. */
export class GateEnvironmentConfigError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'GateEnvironmentConfigError';
    this.hint = hint;
  }
}

function fail(message: string, hint: string): never {
  throw new GateEnvironmentConfigError(message, hint);
}

const ENVIRONMENT_KEYS = ['id', 'inheritEnv', 'vars', 'recheckBeforeEachStep', 'checks'] as const;
const CHECK_KEYS = ['id', 'command', 'expectContains', 'expectNotContains', 'timeoutMs'] as const;
const ENVIRONMENT_ID_PATTERN = /^[A-Za-z0-9._-]+$/;
const ENV_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function asRecord(value: unknown, label: string, hint: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return fail(`${label} must be an object.`, hint);
  }
  return value as Record<string, unknown>;
}

function assertKnownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
): void {
  for (const key of Object.keys(record)) {
    if (allowed.includes(key)) continue;
    return fail(
      `${label} has unknown field "${key}".`,
      `Allowed ${label} fields: ${allowed.join(', ')}. Remove the unknown field or fix its spelling.`,
    );
  }
}

function requireText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    return fail(`${field} must be a non-empty string.`, `Set ${field} to a non-empty string.`);
  }
  return value;
}

function requireIdentifier(value: unknown, field: string): string {
  const text = requireText(value, field);
  if (!ENVIRONMENT_ID_PATTERN.test(text)) {
    return fail(
      `${field} may contain only letters, digits, dot, underscore and hyphen.`,
      `Use an identifier such as "compose-project" for ${field}.`,
    );
  }
  return text;
}

function parseTextList(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    return fail(`${field} must be an array of non-empty strings.`, `Write ${field} as ["text", ...] or omit it.`);
  }
  const items: string[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const item: unknown = value[index];
    if (typeof item !== 'string' || item === '') {
      return fail(
        `${field}[${index}] must be a non-empty string.`,
        `Each ${field} item is text that must (or must not) appear in stdout; remove empty values.`,
      );
    }
    items.push(item);
  }
  return items;
}

function parseChecks(value: unknown): GateEnvironmentCheckConfig[] {
  if (!Array.isArray(value) || value.length === 0) {
    return fail(
      'environment.checks must be a non-empty array.',
      'Declare at least one read-only check that proves the approved target identity.',
    );
  }

  const checks: GateEnvironmentCheckConfig[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < value.length; index += 1) {
    const rawCheck: unknown = value[index];
    const check = asRecord(
      rawCheck,
      `environment.checks[${index}]`,
      'Write each check as an {"id","command","expectContains","expectNotContains","timeoutMs"} object.',
    );
    assertKnownKeys(check, CHECK_KEYS, `environment.checks[${index}]`);

    const id = requireIdentifier(check.id, `environment.checks[${index}].id`);
    if (seen.has(id)) {
      return fail(
        `environment.checks contains duplicate id "${id}".`,
        'Give every check a unique id; duplicate ids make the report ambiguous.',
      );
    }
    seen.add(id);

    const command = requireText(check.command, `environment.checks[${index}] (${id}).command`);

    const expectContains = Object.hasOwn(check, 'expectContains')
      ? parseTextList(check.expectContains, `environment.checks[${index}] (${id}).expectContains`)
      : [];
    const expectNotContains = Object.hasOwn(check, 'expectNotContains')
      ? parseTextList(check.expectNotContains, `environment.checks[${index}] (${id}).expectNotContains`)
      : [];

    let timeoutMs = DEFAULT_ENVIRONMENT_CHECK_TIMEOUT_MS;
    if (Object.hasOwn(check, 'timeoutMs')) {
      const rawTimeout = check.timeoutMs;
      if (
        typeof rawTimeout !== 'number' ||
        !Number.isSafeInteger(rawTimeout) ||
        rawTimeout <= 0
      ) {
        return fail(
          `environment.checks[${index}] (${id}).timeoutMs must be a positive integer.`,
          'timeoutMs is in milliseconds, for example 15000; omit it to default to 15000.',
        );
      }
      timeoutMs = rawTimeout;
    }

    checks.push({ id, command, expectContains, expectNotContains, timeoutMs });
  }
  return checks;
}

function parseInheritEnv(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return fail(
      'environment.inheritEnv must be an array of environment variable names.',
      'Write inheritEnv as ["PATH","HOME",...]; only these host variables reach checks and steps.',
    );
  }
  const names: string[] = [];
  for (let index = 0; index < value.length; index += 1) {
    const rawName: unknown = value[index];
    if (typeof rawName !== 'string' || rawName.trim() === '') {
      return fail(
        `environment.inheritEnv[${index}] must be a non-empty string.`,
        'List only environment variable names, for example "PATH".',
      );
    }
    if (!ENV_NAME_PATTERN.test(rawName)) {
      return fail(
        `environment.inheritEnv[${index}] ("${rawName}") is not a valid environment variable name.`,
        'Variable names use letters, digits and underscores and do not start with a digit.',
      );
    }
    if (!names.includes(rawName)) names.push(rawName);
  }
  return names;
}

function parseVars(value: unknown): Record<string, string> {
  const record = asRecord(
    value,
    'environment.vars',
    'Write vars as {"NAME": "value"}; every value must be a string.',
  );
  // Null prototype: a variable literally named "__proto__" must stay an own data
  // property instead of mutating the prototype.
  const vars: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [name, rawValue] of Object.entries(record)) {
    if (!ENV_NAME_PATTERN.test(name)) {
      return fail(
        `environment.vars key "${name}" is not a valid environment variable name.`,
        'Variable names use letters, digits and underscores and do not start with a digit.',
      );
    }
    if (typeof rawValue !== 'string') {
      return fail(
        `environment.vars.${name} must be a string.`,
        'vars values are plain strings; quote numbers and booleans, or omit the variable.',
      );
    }
    vars[name] = rawValue;
  }
  return vars;
}

/**
 * Strictly parse the optional `environment` block. Unknown fields, wrong types,
 * duplicate/empty check ids, empty checks, invalid timeouts and a configuration
 * that cannot supply PATH all fail with `GateEnvironmentConfigError`.
 */
export function parseGateEnvironment(raw: unknown): GateEnvironmentConfig {
  const record = asRecord(
    raw,
    'environment',
    'Write environment as an object with id, checks and optional inheritEnv/vars/recheckBeforeEachStep.',
  );
  assertKnownKeys(record, ENVIRONMENT_KEYS, 'environment');

  const id = requireIdentifier(record.id, 'environment.id');
  const checks = parseChecks(record.checks);

  let inheritEnv = [...DEFAULT_INHERIT_ENV];
  if (Object.hasOwn(record, 'inheritEnv')) {
    inheritEnv = parseInheritEnv(record.inheritEnv);
  }

  let vars: Record<string, string> = Object.create(null) as Record<string, string>;
  if (Object.hasOwn(record, 'vars')) {
    vars = parseVars(record.vars);
  }

  let recheckBeforeEachStep = true;
  if (Object.hasOwn(record, 'recheckBeforeEachStep')) {
    const rawRecheck = record.recheckBeforeEachStep;
    if (typeof rawRecheck !== 'boolean') {
      return fail(
        'environment.recheckBeforeEachStep must be a boolean.',
        'Use true to re-run every check before each later step, false to check only once.',
      );
    }
    recheckBeforeEachStep = rawRecheck;
  }

  const pathProvided =
    inheritEnv.includes('PATH') || (vars.PATH !== undefined && vars.PATH.trim() !== '');
  if (!pathProvided) {
    return fail(
      'environment must receive PATH from inheritEnv or vars.',
      'Add "PATH" to inheritEnv, or set vars.PATH to an approved search path; otherwise checks and steps cannot resolve commands.',
    );
  }

  return { id, inheritEnv, vars, recheckBeforeEachStep, checks };
}

/**
 * Build the environment shared by checks and steps: only `inheritEnv` names
 * present on the host, then `vars` overriding them. The project `.env` is never
 * read and no other host variable is copied.
 */
export function buildGateEnvironment(
  config: GateEnvironmentConfig,
  source: NodeJS.ProcessEnv = process.env,
): Record<string, string> {
  const env: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const name of config.inheritEnv) {
    const value = source[name];
    if (typeof value === 'string') env[name] = value;
  }
  for (const [name, value] of Object.entries(config.vars)) env[name] = value;

  const path = env.PATH;
  if (path === undefined || path.trim() === '') {
    throw new GateEnvironmentConfigError(
      'environment PATH is not available from the host or vars.',
      'Add PATH to inheritEnv on a host that sets PATH, or set vars.PATH to an approved search path.',
    );
  }
  return env;
}

/** Expected-text failures: a required string is absent, or a forbidden string is present. */
export function checkEnvironmentExpectations(
  check: GateEnvironmentCheckConfig,
  stdout: string,
): GateEnvironmentExpectationFailure[] {
  const failures: GateEnvironmentExpectationFailure[] = [];
  for (const text of check.expectContains) {
    if (!stdout.includes(text)) failures.push({ kind: 'missing', text });
  }
  for (const text of check.expectNotContains) {
    if (stdout.includes(text)) failures.push({ kind: 'unexpected', text });
  }
  return failures;
}

/** Append-only explanation for the report's `stderrTail`; the command layer does the appending. */
export function describeEnvironmentExpectationFailure(
  checkId: string,
  failure: GateEnvironmentExpectationFailure,
): string {
  return failure.kind === 'missing'
    ? `[flow gate] environment check ${checkId} did not print expected text ${JSON.stringify(failure.text)}.`
    : `[flow gate] environment check ${checkId} printed forbidden text ${JSON.stringify(failure.text)}.`;
}

/** Environment status is derived from check attempts only; step failures are reported on `steps`. */
export function isEnvironmentPassed(checks: readonly GateEnvironmentCheckReport[]): boolean {
  return checks.length > 0 && checks.every((check) => check.status === 'passed');
}

/** `--dry-run` preview: ids/commands/timeouts only, no execution. */
export function environmentDryRun(config: GateEnvironmentConfig): GateEnvironmentDryRun {
  return {
    id: config.id,
    recheckBeforeEachStep: config.recheckBeforeEachStep,
    checks: config.checks.map((check) => ({
      id: check.id,
      command: check.command,
      timeoutMs: check.timeoutMs,
    })),
  };
}
