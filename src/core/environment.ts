/**
 * Environment contracts:
 *
 * 1. Gate environment contract (pure functions): strict config validation,
 *    sanitized environment construction, expected-text evaluation and report types.
 *    No file reads, no command execution, no printing, no exits; execution and IO
 *    live in the command layer. A config without an `environment` block never
 *    reaches this module.
 * 2. Per-role isolation declaration and reusable preflight: strict declaration
 *    parsing, conflict/target/env/path validation, loopback-only dynamic port
 *    allocation and owned filesystem leases. Runtime environment values are only
 *    checked for presence; reports carry source and presence, never values.
 */

import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';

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

// ---------------------------------------------------------------------------
// Per-role isolation declaration and reusable preflight
// ---------------------------------------------------------------------------

/** Project-relative location read by `doctor`; absence preserves old doctor checks. */
export const ENVIRONMENT_ISOLATION_RELATIVE = 'docs/engineering/environment-isolation.json';

export interface IsolationTargetDeclaration {
  /** Expected project/target root; relative paths resolve against `baseDir`. */
  root: string;
  /** Optional full git OID (40 or 64 lowercase hex) expected at the target. */
  head?: string;
}

export interface IsolationClockDeclaration {
  mode: 'injected' | 'system';
  /** Required when mode is `injected`; UTC ISO timestamp. */
  at?: string;
}

export interface IsolationTestDeclaration {
  /** Must be true: offline tests only, no business network/DB target. */
  offline: boolean;
  clock: IsolationClockDeclaration;
}

export interface IsolationEnvDeclaration {
  name: string;
  /** Required variables must exist in the runtime environment at preflight. */
  required: boolean;
}

export interface EnvironmentIsolationRoleDeclaration {
  role: string;
  taskId?: string;
  workspace: string;
  /** 0 allocates an ephemeral loopback port; 1..65535 claims that explicit port. */
  port: number;
  databaseKey: string;
  writableDependencyDir: string;
  env: IsolationEnvDeclaration[];
  test: IsolationTestDeclaration;
}

export interface EnvironmentIsolationDeclaration {
  version: 1;
  target?: IsolationTargetDeclaration;
  roles: EnvironmentIsolationRoleDeclaration[];
}

/** Invalid isolation declaration; the layer above maps it to exit code 2 or a D9 failure. */
export class EnvironmentIsolationError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'EnvironmentIsolationError';
    this.hint = hint;
  }
}

function isolationFail(message: string, hint: string): never {
  throw new EnvironmentIsolationError(message, hint);
}

const ISOLATION_KEYS = ['version', 'target', 'roles'] as const;
const TARGET_KEYS = ['root', 'head'] as const;
const ROLE_KEYS = [
  'role',
  'taskId',
  'workspace',
  'port',
  'databaseKey',
  'writableDependencyDir',
  'env',
  'test',
] as const;
const ENV_KEYS = ['name', 'required'] as const;
const TEST_KEYS = ['offline', 'clock'] as const;
const CLOCK_KEYS = ['mode', 'at'] as const;
const FULL_OID_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const UTC_ISO_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

function isolationRecord(value: unknown, label: string, hint: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return isolationFail(`${label} must be an object.`, hint);
  }
  return value as Record<string, unknown>;
}

function isolationKnownKeys(record: Record<string, unknown>, allowed: readonly string[], label: string): void {
  for (const key of Object.keys(record)) {
    if (allowed.includes(key)) continue;
    return isolationFail(
      `${label} has unknown field "${key}".`,
      `Allowed ${label} fields: ${allowed.join(', ')}. Remove the unknown field or fix its spelling.`,
    );
  }
}

function isolationText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    return isolationFail(`${field} must be a non-empty string.`, `Set ${field} to a non-empty string.`);
  }
  return value;
}

function isolationIdentifier(value: unknown, field: string): string {
  const text = isolationText(value, field);
  if (!ENVIRONMENT_ID_PATTERN.test(text)) {
    return isolationFail(
      `${field} may contain only letters, digits, dot, underscore and hyphen.`,
      `Use an identifier such as "task-a" for ${field}.`,
    );
  }
  return text;
}

function parseIsolationTarget(value: unknown): IsolationTargetDeclaration {
  const record = isolationRecord(
    value,
    'environment isolation target',
    'Write target as {"root": "<path>"} with an optional full "head" OID.',
  );
  isolationKnownKeys(record, TARGET_KEYS, 'environment isolation target');
  const root = isolationText(record.root, 'environment isolation target.root');
  if (!Object.hasOwn(record, 'head')) return { root };
  const head = isolationText(record.head, 'environment isolation target.head');
  if (!FULL_OID_PATTERN.test(head)) {
    return isolationFail(
      'environment isolation target.head must be a full lowercase 40- or 64-character OID.',
      'Use a complete commit OID, not a short prefix or symbolic ref.',
    );
  }
  return { root, head };
}

/** JavaScript normalizes some invalid civil dates; keep only exact calendar dates. */
function parseExactUtcTimestamp(at: string): number | undefined {
  if (!UTC_ISO_PATTERN.test(at)) return undefined;
  const fixedMs = Date.parse(at);
  if (!Number.isFinite(fixedMs)) return undefined;
  const seconds = at.slice(0, 19);
  const millis = at.slice(19, -1).replace(/^\./, '').padEnd(3, '0').slice(0, 3);
  return new Date(fixedMs).toISOString() === `${seconds}.${millis}Z` ? fixedMs : undefined;
}

function parseIsolationClock(value: unknown, field: string): IsolationClockDeclaration {
  const record = isolationRecord(
    value,
    field,
    'Write clock as {"mode":"injected","at":"<UTC ISO>"} or {"mode":"system"}.',
  );
  isolationKnownKeys(record, CLOCK_KEYS, field);
  const mode = isolationText(record.mode, `${field}.mode`);
  if (mode !== 'injected' && mode !== 'system') {
    return isolationFail(
      `${field}.mode must be "injected" or "system".`,
      'Use "injected" with a fixed UTC timestamp for deterministic tests, or "system" to declare host time.',
    );
  }
  if (mode === 'injected') {
    if (!Object.hasOwn(record, 'at')) {
      return isolationFail(
        `${field}.at is required when clock mode is "injected".`,
        'Set clock.at to a UTC ISO timestamp such as "2026-12-15T00:00:00.000Z".',
      );
    }
    const at = isolationText(record.at, `${field}.at`);
    if (parseExactUtcTimestamp(at) === undefined) {
      return isolationFail(
        `${field}.at must be a valid UTC ISO timestamp.`,
        'Use a timestamp such as "2026-12-15T00:00:00.000Z".',
      );
    }
    return { mode, at };
  }
  if (Object.hasOwn(record, 'at')) {
    return isolationFail(
      `${field}.at is only allowed when clock mode is "injected".`,
      'Remove clock.at or switch clock.mode to "injected".',
    );
  }
  return { mode };
}

function parseIsolationEnv(value: unknown, field: string): IsolationEnvDeclaration[] {
  if (!Array.isArray(value)) {
    return isolationFail(`${field} must be an array of variable declarations.`, 'Write env as [{"name":"VAR","required":true}].');
  }
  const items: IsolationEnvDeclaration[] = [];
  const seen = new Set<string>();
  for (let index = 0; index < value.length; index += 1) {
    const itemField = `${field}[${index}]`;
    const record = isolationRecord(
      value[index],
      itemField,
      'Write env entries as {"name":"VAR","required":true}.',
    );
    isolationKnownKeys(record, ENV_KEYS, itemField);
    const name = isolationText(record.name, `${itemField}.name`);
    if (!ENV_NAME_PATTERN.test(name)) {
      return isolationFail(
        `${itemField}.name ("${name}") is not a valid environment variable name.`,
        'Variable names use letters, digits and underscores and do not start with a digit.',
      );
    }
    if (seen.has(name)) {
      return isolationFail(`${field} contains duplicate variable name "${name}".`, 'Declare each variable once.');
    }
    seen.add(name);
    let required = true;
    if (Object.hasOwn(record, 'required')) {
      if (typeof record.required !== 'boolean') {
        return isolationFail(`${itemField}.required must be a boolean.`, 'Use true for a required runtime variable or false for optional.');
      }
      required = record.required;
    }
    items.push({ name, required });
  }
  return items;
}

function parseIsolationTest(value: unknown, field: string): IsolationTestDeclaration {
  const record = isolationRecord(
    value,
    field,
    'Write test as {"offline":true,"clock":{...}}.',
  );
  isolationKnownKeys(record, TEST_KEYS, field);
  if (record.offline !== true) {
    return isolationFail(
      `${field}.offline must be true.`,
      'This package runs benign offline fixtures only; external network and business DB targets are not allowed.',
    );
  }
  if (!Object.hasOwn(record, 'clock')) {
    return isolationFail(`${field}.clock is required.`, 'Declare an injected fixed clock or an explicit system clock strategy.');
  }
  return { offline: true, clock: parseIsolationClock(record.clock, `${field}.clock`) };
}

function parseIsolationRoles(value: unknown): EnvironmentIsolationRoleDeclaration[] {
  if (!Array.isArray(value) || value.length === 0) {
    return isolationFail('environment isolation roles must be a non-empty array.', 'Declare at least one role with its isolated resources.');
  }
  const roles: EnvironmentIsolationRoleDeclaration[] = [];
  const seenRoleIds = new Set<string>();
  for (let index = 0; index < value.length; index += 1) {
    const label = `environment isolation roles[${index}]`;
    const record = isolationRecord(
      value[index],
      label,
      'Write each role as an object with workspace, port, databaseKey, writableDependencyDir, env and test.',
    );
    isolationKnownKeys(record, ROLE_KEYS, label);
    const role = isolationIdentifier(record.role, `${label}.role`);
    const parsed: EnvironmentIsolationRoleDeclaration = {
      role,
      workspace: isolationText(record.workspace, `${label}.workspace`),
      port: parseIsolationPort(record.port, `${label}.port`),
      databaseKey: isolationIdentifier(record.databaseKey, `${label}.databaseKey`),
      writableDependencyDir: isolationText(record.writableDependencyDir, `${label}.writableDependencyDir`),
      env: Object.hasOwn(record, 'env') ? parseIsolationEnv(record.env, `${label}.env`) : [],
      test: parseIsolationTest(record.test, `${label}.test`),
    };
    if (Object.hasOwn(record, 'taskId')) parsed.taskId = isolationIdentifier(record.taskId, `${label}.taskId`);
    const roleId = parsed.taskId === undefined ? parsed.role : `${parsed.taskId}/${parsed.role}`;
    if (seenRoleIds.has(roleId)) {
      return isolationFail(
        `environment isolation roles contains duplicate role "${roleId}".`,
        'Give every task/role a unique role or taskId so exclusive resources stay unambiguous.',
      );
    }
    seenRoleIds.add(roleId);
    roles.push(parsed);
  }
  return roles;
}

function parseIsolationPort(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 65535) {
    return isolationFail(`${field} must be an integer from 0 to 65535 (0 means dynamic loopback port).`, 'Use 0 for a dynamic loopback port or an explicit port number.');
  }
  return value;
}

/** Strictly parse one environment-isolation declaration. No IO or environment reads happen here. */
export function parseEnvironmentIsolation(raw: unknown): EnvironmentIsolationDeclaration {
  const record = isolationRecord(
    raw,
    'environment isolation',
    'Write {"version":1,"roles":[...]} with optional target {root, head}.',
  );
  isolationKnownKeys(record, ISOLATION_KEYS, 'environment isolation');
  if (record.version !== 1) {
    return isolationFail('environment isolation version must be 1.', 'Set "version": 1.');
  }
  const parsed: EnvironmentIsolationDeclaration = {
    version: 1,
    roles: parseIsolationRoles(record.roles),
  };
  if (Object.hasOwn(record, 'target')) parsed.target = parseIsolationTarget(record.target);
  return parsed;
}

/** Deterministic clock handle; injected mode always returns a fresh Date for the declared timestamp. */
export interface TaskClock {
  readonly mode: 'injected' | 'system';
  now(): Date;
}

export function createTaskClock(clock: IsolationClockDeclaration): TaskClock {
  if (clock.mode === 'injected') {
    if (clock.at === undefined) {
      throw new EnvironmentIsolationError('injected clock requires clock.at.', 'Declare a fixed UTC timestamp for the injected clock.');
    }
    const fixedMs = parseExactUtcTimestamp(clock.at);
    if (fixedMs === undefined) {
      throw new EnvironmentIsolationError('injected clock.at is not a valid timestamp.', 'Declare a fixed UTC ISO timestamp for the injected clock.');
    }
    return { mode: 'injected', now: () => new Date(fixedMs) };
  }
  return { mode: 'system', now: () => new Date() };
}

/** Benign in-memory database test substitute; it never opens a database or file. */
export interface DatabaseTestDouble {
  readonly key: string;
  get(record: string): string | undefined;
  set(record: string, value: string): void;
  delete(record: string): boolean;
  size(): number;
  entries(): Array<[string, string]>;
}

export function createDatabaseTestDouble(databaseKey: string): DatabaseTestDouble {
  if (typeof databaseKey !== 'string' || databaseKey.trim() === '') {
    throw new EnvironmentIsolationError('databaseKey must be a non-empty string.', 'Pass the declared databaseKey for the test substitute.');
  }
  const data = new Map<string, string>();
  return {
    key: databaseKey,
    get: (record) => data.get(record),
    set: (record, value) => {
      data.set(record, value);
    },
    delete: (record) => data.delete(record),
    size: () => data.size,
    entries: () => [...data.entries()],
  };
}

export type EnvironmentIsolationIssueCode =
  | 'path-traversal'
  | 'dependency-outside-workspace'
  | 'duplicate-role'
  | 'workspace-overlap'
  | 'duplicate-port'
  | 'duplicate-database-key'
  | 'duplicate-dependency-dir'
  | 'env-missing'
  | 'target-drift'
  | 'target-head-drift'
  | 'target-head-unverified'
  | 'lease-conflict'
  | 'port-in-use'
  | 'port-probe-failed'
  | 'port-allocation-failed'
  | 'lease-write-failed';

export interface EnvironmentIsolationIssue {
  code: EnvironmentIsolationIssueCode;
  roleIds: string[];
  message: string;
}

export interface EnvironmentIsolationEnvFact {
  name: string;
  required: boolean;
  source: 'runtime';
  present: boolean;
}

export interface EnvironmentIsolationRolePlan {
  roleId: string;
  role: string;
  taskId?: string;
  workspace: string;
  port: number | 'dynamic';
  databaseKey: string;
  writableDependencyDir: string;
  env: EnvironmentIsolationEnvFact[];
  clock: IsolationClockDeclaration;
  offline: true;
}

export interface EnvironmentIsolationReport {
  ok: boolean;
  issues: EnvironmentIsolationIssue[];
  roles: EnvironmentIsolationRolePlan[];
  target?: {
    expectedRoot?: string;
    expectedHead?: string;
    observedRoot?: string;
    observedHead?: string | null;
  };
}

export interface EnvironmentIsolationValidationOptions {
  baseDir: string;
  env?: Record<string, string | undefined>;
  observedTarget?: { root: string; head?: string | null };
}

function canonicalizePath(path: string): string {
  const absolute = resolve(path);
  try {
    return realpathSync(absolute);
  } catch {
    let current = absolute;
    const tail: string[] = [];
    while (true) {
      const parent = dirname(current);
      if (parent === current) return absolute;
      tail.unshift(basename(current));
      current = parent;
      try {
        const real = realpathSync(current);
        return join(real, ...tail);
      } catch {
        // Keep walking up to the nearest existing ancestor.
      }
    }
  }
}

function isPathWithin(parent: string, child: string): boolean {
  if (child === parent) return true;
  const prefix = parent.endsWith(sep) ? parent : `${parent}${sep}`;
  return child.startsWith(prefix);
}

function roleIdentifier(role: Pick<EnvironmentIsolationRoleDeclaration, 'role' | 'taskId'>): string {
  return role.taskId === undefined ? role.role : `${role.taskId}/${role.role}`;
}

function resolveDeclaredPath(
  raw: string,
  baseDirAbsolute: string,
  baseDirCanonical: string,
): { absolute: string; canonical: string; escaped: boolean } {
  const absolute = isAbsolute(raw) ? resolve(raw) : resolve(baseDirAbsolute, raw);
  const canonical = canonicalizePath(absolute);
  return { absolute, canonical, escaped: !isAbsolute(raw) && !isPathWithin(baseDirCanonical, canonical) };
}

/**
 * Validate a parsed declaration without writing files, binding sockets or reading
 * variable values beyond presence. `env` only contributes presence; reports never
 * contain values.
 */
export function validateEnvironmentIsolation(
  declaration: EnvironmentIsolationDeclaration,
  options: EnvironmentIsolationValidationOptions,
): EnvironmentIsolationReport {
  const baseDirAbsolute = resolve(options.baseDir);
  const baseDirCanonical = canonicalizePath(baseDirAbsolute);
  const runtimeEnv = options.env ?? process.env;
  const issues: EnvironmentIsolationIssue[] = [];
  const plans: EnvironmentIsolationRolePlan[] = [];
  const internals: Array<{
    roleId: string;
    workspace: string;
    dependency: string;
    port: number;
    databaseKey: string;
  }> = [];
  const seenRoleIds = new Set<string>();

  for (const role of declaration.roles) {
    const roleId = roleIdentifier(role);
    if (seenRoleIds.has(roleId)) {
      issues.push({
        code: 'duplicate-role',
        roleIds: [roleId],
        message: `duplicate role declaration "${roleId}".`,
      });
    }
    seenRoleIds.add(roleId);

    const workspace = resolveDeclaredPath(role.workspace, baseDirAbsolute, baseDirCanonical);
    if (workspace.escaped) {
      issues.push({
        code: 'path-traversal',
        roleIds: [roleId],
        message: `role ${roleId} workspace escapes the project root.`,
      });
    }
    const dependency = isAbsolute(role.writableDependencyDir)
      ? resolve(role.writableDependencyDir)
      : resolve(workspace.absolute, role.writableDependencyDir);
    const dependencyCanonical = canonicalizePath(dependency);
    if (!isPathWithin(workspace.canonical, dependencyCanonical)) {
      issues.push({
        code: 'dependency-outside-workspace',
        roleIds: [roleId],
        message: `role ${roleId} writableDependencyDir must stay inside its own workspace.`,
      });
    }

    const envFacts: EnvironmentIsolationEnvFact[] = [];
    for (const variable of role.env) {
      const value = runtimeEnv[variable.name];
      const present = typeof value === 'string' && value !== '';
      envFacts.push({
        name: variable.name,
        required: variable.required,
        source: 'runtime',
        present,
      });
      if (variable.required && !present) {
        issues.push({
          code: 'env-missing',
          roleIds: [roleId],
          message: `role ${roleId} is missing required runtime environment variable ${variable.name} (source runtime; value not read into output).`,
        });
      }
    }

    plans.push({
      roleId,
      role: role.role,
      ...(role.taskId === undefined ? {} : { taskId: role.taskId }),
      workspace: workspace.canonical,
      port: role.port === 0 ? 'dynamic' : role.port,
      databaseKey: role.databaseKey,
      writableDependencyDir: dependencyCanonical,
      env: envFacts,
      clock: { ...role.test.clock },
      offline: true,
    });
    internals.push({
      roleId,
      workspace: workspace.canonical,
      dependency: dependencyCanonical,
      port: role.port,
      databaseKey: role.databaseKey,
    });
  }

  for (let left = 0; left < internals.length; left += 1) {
    for (let right = left + 1; right < internals.length; right += 1) {
      const a = internals[left];
      const b = internals[right];
      if (a === undefined || b === undefined) continue;
      const roleIds = [a.roleId, b.roleId];
      if (isPathWithin(a.workspace, b.workspace) || isPathWithin(b.workspace, a.workspace)) {
        issues.push({
          code: 'workspace-overlap',
          roleIds,
          message: `roles ${a.roleId} and ${b.roleId} share or nest their workspace paths.`,
        });
      }
      if (a.dependency === b.dependency) {
        issues.push({
          code: 'duplicate-dependency-dir',
          roleIds,
          message: `roles ${a.roleId} and ${b.roleId} share the same writable dependency directory.`,
        });
      }
      if (a.port !== 0 && b.port !== 0 && a.port === b.port) {
        issues.push({
          code: 'duplicate-port',
          roleIds,
          message: `roles ${a.roleId} and ${b.roleId} declare the same port ${a.port}.`,
        });
      }
      if (a.databaseKey === b.databaseKey) {
        issues.push({
          code: 'duplicate-database-key',
          roleIds,
          message: `roles ${a.roleId} and ${b.roleId} declare the same databaseKey "${a.databaseKey}".`,
        });
      }
    }
  }

  let targetReport: EnvironmentIsolationReport['target'];
  if (declaration.target !== undefined) {
    const expectedRootResolved = resolveDeclaredPath(declaration.target.root, baseDirAbsolute, baseDirCanonical);
    if (expectedRootResolved.escaped) {
      issues.push({
        code: 'path-traversal',
        roleIds: [],
        message: 'target.root escapes the project root.',
      });
    }
    const observed = options.observedTarget;
    targetReport = {
      expectedRoot: expectedRootResolved.canonical,
      ...(declaration.target.head === undefined ? {} : { expectedHead: declaration.target.head }),
      ...(observed === undefined ? {} : { observedRoot: canonicalizePath(observed.root) }),
      ...(observed === undefined ? {} : { observedHead: observed.head ?? null }),
    };
    if (observed === undefined) {
      issues.push({
        code: 'target-head-unverified',
        roleIds: [],
        message: 'target drift cannot be checked because no observed target was supplied.',
      });
    } else {
      if (canonicalizePath(observed.root) !== expectedRootResolved.canonical) {
        issues.push({
          code: 'target-drift',
          roleIds: [],
          message: 'observed target root does not match the declared target.root.',
        });
      }
      if (declaration.target.head !== undefined) {
        if (observed.head === undefined || observed.head === null || observed.head === '') {
          issues.push({
            code: 'target-head-unverified',
            roleIds: [],
            message: `expected target head ${declaration.target.head} cannot be verified because the observed head is unknown.`,
          });
        } else if (observed.head.toLowerCase() !== declaration.target.head) {
          issues.push({
            code: 'target-head-drift',
            roleIds: [],
            message: `observed target head ${observed.head} does not match expected ${declaration.target.head}.`,
          });
        }
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    roles: plans,
    ...(targetReport === undefined ? {} : { target: targetReport }),
  };
}

export interface IsolationLease {
  readonly leaseDir: string;
  readonly keys: readonly string[];
  /** Releases only leases created by this call; idempotent and never deletes foreign resources. */
  release(): void;
}

export interface EnvironmentIsolationPreflightOptions extends EnvironmentIsolationValidationOptions {
  /** Shared lease directory used to detect cross-task reuse; the caller owns its lifecycle. */
  leaseDir: string;
}

export interface EnvironmentIsolationPreflightResult {
  report: EnvironmentIsolationReport;
  lease?: IsolationLease;
}

interface LeaseResourceClaim {
  roleId: string;
  resource: 'workspace' | 'port' | 'database' | 'dependency';
  key: string;
  description: string;
  directory?: string;
}

function hashLeaseValue(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 32);
}

function leaseKeyFor(resource: LeaseResourceClaim['resource'], value: string): string {
  if (resource === 'port') return `port-${value}`;
  if (resource === 'database') return `db-${value}`;
  if (resource === 'dependency') return `dep-${hashLeaseValue(value)}`;
  return `ws-${hashLeaseValue(value)}`;
}

const LEASE_REGISTRATION_LOCK = 'registration.lock';

function activeDirectoryClaims(leaseDir: string): string[] | undefined {
  try {
    const active: string[] = [];
    for (const key of readdirSync(leaseDir)) {
      if (!/^(ws|dep)-[a-f0-9]{32}$/.test(key)) continue;
      let owner: unknown;
      try {
        owner = JSON.parse(readFileSync(join(leaseDir, key, 'owner.json'), 'utf8'));
      } catch (error) {
        // A concurrent release can remove an existing key while reading it.
        if ((error as NodeJS.ErrnoException).code === 'ENOENT' && !existsSync(join(leaseDir, key))) continue;
        return undefined;
      }
      if (owner === null || typeof owner !== 'object') return undefined;
      const { resource, directory } = owner as Record<string, unknown>;
      const expectedResource = key.startsWith('ws-') ? 'workspace' : 'dependency';
      if (resource !== expectedResource || typeof directory !== 'string' || !isAbsolute(directory) ||
          leaseKeyFor(expectedResource, directory) !== key) return undefined;
      active.push(directory);
    }
    return active;
  } catch {
    return undefined;
  }
}

function probeLoopbackPort(port: number): Promise<{ ok: boolean; code?: string }> {
  return new Promise((resolvePromise) => {
    const server = createServer();
    server.unref();
    server.once('error', (error: NodeJS.ErrnoException) => {
      resolvePromise({ ok: false, code: error.code ?? error.message });
    });
    server.listen({ port, host: '127.0.0.1', exclusive: true }, () => {
      server.close(() => resolvePromise({ ok: true }));
    });
  });
}

function allocateEphemeralLoopbackPort(): Promise<number> {
  return new Promise((resolvePromise, reject) => {
    const server = createServer();
    server.unref();
    server.once('error', reject);
    server.listen({ port: 0, host: '127.0.0.1', exclusive: true }, () => {
      const address = server.address();
      if (address === null || typeof address === 'string') {
        server.close();
        reject(new Error('loopback server did not return a TCP port'));
        return;
      }
      const port = address.port;
      server.close((error) => (error === undefined ? resolvePromise(port) : reject(error)));
    });
  });
}

function removeOwnedLeaseKey(leaseDir: string, key: string, token: string): void {
  const base = resolve(leaseDir);
  const target = resolve(base, key);
  if (target === base || !isPathWithin(base, target)) return;
  const ownerPath = join(target, 'owner.json');
  if (!existsSync(ownerPath)) return;
  let owner: unknown;
  try {
    owner = JSON.parse(readFileSync(ownerPath, 'utf8'));
  } catch {
    return;
  }
  if (owner === null || typeof owner !== 'object') return;
  if ((owner as Record<string, unknown>).token !== token) return;
  try {
    rmSync(target, { recursive: true, force: false });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

/**
 * Validate and, when accepted, reserve all declared exclusive resources (workspace,
 * loopback port, database key, writable dependency directory) before any task starts.
 * Explicit ports are probed on loopback; dynamic ports are allocated from an ephemeral
 * loopback bind and then leased. Rejections leave no lease keys and no workspaces.
 */
export async function preflightEnvironmentIsolation(
  declaration: EnvironmentIsolationDeclaration,
  options: EnvironmentIsolationPreflightOptions,
): Promise<EnvironmentIsolationPreflightResult> {
  const report = validateEnvironmentIsolation(declaration, options);
  if (!report.ok) return { report };

  const leaseDir = resolve(options.leaseDir);
  const issues: EnvironmentIsolationIssue[] = [];
  const { roles } = report;
  const roleDeclarations = declaration.roles;
  const portByRole = new Map<string, number>();
  const usedPorts = new Set<number>();

  for (let index = 0; index < roles.length; index += 1) {
    const plan = roles[index];
    const role = roleDeclarations[index];
    if (plan === undefined || role === undefined) continue;
    if (role.port === 0) {
      let allocated: number | undefined;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        let candidate: number;
        try {
          candidate = await allocateEphemeralLoopbackPort();
        } catch {
          issues.push({
            code: 'port-allocation-failed',
            roleIds: [plan.roleId],
            message: `role ${plan.roleId} could not allocate a dynamic loopback port.`,
          });
          allocated = undefined;
          break;
        }
        const key = leaseKeyFor('port', String(candidate));
        if (usedPorts.has(candidate) || existsSync(join(leaseDir, key))) continue;
        allocated = candidate;
        break;
      }
      if (allocated === undefined) {
        if (!issues.some((issue) => issue.code === 'port-allocation-failed' && issue.roleIds.includes(plan.roleId))) {
          issues.push({
            code: 'port-allocation-failed',
            roleIds: [plan.roleId],
            message: `role ${plan.roleId} could not allocate a unique dynamic loopback port.`,
          });
        }
        continue;
      }
      usedPorts.add(allocated);
      portByRole.set(plan.roleId, allocated);
    } else {
      const key = leaseKeyFor('port', String(role.port));
      if (existsSync(join(leaseDir, key))) {
        issues.push({
          code: 'lease-conflict',
          roleIds: [plan.roleId],
          message: `role ${plan.roleId} port ${role.port} is already leased by another active task.`,
        });
        continue;
      }
      const probe = await probeLoopbackPort(role.port);
      if (!probe.ok) {
        issues.push({
          code: probe.code === 'EADDRINUSE' ? 'port-in-use' : 'port-probe-failed',
          roleIds: [plan.roleId],
          message:
            probe.code === 'EADDRINUSE'
              ? `role ${plan.roleId} port ${role.port} is already in use on loopback; refusing before startup (no process was terminated).`
              : `role ${plan.roleId} port ${role.port} could not be checked on loopback (${probe.code ?? 'unknown error'}).`,
        });
        continue;
      }
      usedPorts.add(role.port);
      portByRole.set(plan.roleId, role.port);
    }
  }

  const claims: LeaseResourceClaim[] = [];
  for (let index = 0; index < roles.length; index += 1) {
    const plan = roles[index];
    const role = roleDeclarations[index];
    if (plan === undefined || role === undefined) continue;
    const port = portByRole.get(plan.roleId);
    if (port === undefined) continue;
    claims.push({
      roleId: plan.roleId,
      resource: 'workspace',
      key: leaseKeyFor('workspace', plan.workspace),
      description: 'workspace',
      directory: plan.workspace,
    });
    claims.push({
      roleId: plan.roleId,
      resource: 'port',
      key: leaseKeyFor('port', String(port)),
      description: `port ${port}`,
    });
    claims.push({
      roleId: plan.roleId,
      resource: 'database',
      key: leaseKeyFor('database', plan.databaseKey),
      description: `databaseKey ${plan.databaseKey}`,
    });
    claims.push({
      roleId: plan.roleId,
      resource: 'dependency',
      key: leaseKeyFor('dependency', plan.writableDependencyDir),
      description: 'writable dependency directory',
      directory: plan.writableDependencyDir,
    });
  }

  if (issues.length > 0) return { report: { ...report, ok: false, issues } };

  const leaseDirExisted = existsSync(leaseDir);
  const registrationLock = join(leaseDir, LEASE_REGISTRATION_LOCK);
  try {
    mkdirSync(leaseDir, { recursive: true });
    mkdirSync(registrationLock);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code ?? 'unknown error';
    return { report: { ...report, ok: false, issues: [{
      code: code === 'EEXIST' ? 'lease-conflict' : 'lease-write-failed',
      roleIds: roles.map((plan) => plan.roleId),
      message: code === 'EEXIST'
        ? 'Another lease registration is in progress; retry after that registration completes.'
        : `The lease registry could not be opened (${code}).`,
    }] } };
  }

  let registered = false;
  try {
    const active = activeDirectoryClaims(leaseDir);
    if (active === undefined) {
      return { report: { ...report, ok: false, issues: [{
        code: 'lease-conflict',
        roleIds: roles.map((plan) => plan.roleId),
        message: 'An active directory lease lacks usable ownership metadata; wait for its owner to release it.',
      }] } };
    }
    const claimedKeys = new Set<string>();
    for (const claim of claims) {
      const directory = claim.directory;
      const overlapsActive = directory !== undefined && active.some(
        (registered) => isPathWithin(registered, directory) || isPathWithin(directory, registered),
      );
      const conflict = overlapsActive || claimedKeys.has(claim.key) || existsSync(join(leaseDir, claim.key));
      if (conflict) {
        issues.push({
          code: 'lease-conflict',
          roleIds: [claim.roleId],
          message: `role ${claim.roleId} ${claim.description} is already leased by another active task.`,
        });
      }
      claimedKeys.add(claim.key);
    }

    if (issues.length > 0) {
      const failedReport: EnvironmentIsolationReport = { ...report, ok: false, issues };
      return { report: failedReport };
    }

    const token = randomUUID();
    const acquired: string[] = [];
    const ownerTime = new Date().toISOString();
    let failed = false;

    for (const claim of claims) {
      const keyPath = join(leaseDir, claim.key);
      try {
        mkdirSync(keyPath);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
          issues.push({
            code: 'lease-conflict',
            roleIds: [claim.roleId],
            message: `role ${claim.roleId} ${claim.description} was leased concurrently before startup.`,
          });
        } else {
          issues.push({
            code: 'lease-write-failed',
            roleIds: [claim.roleId],
            message: `role ${claim.roleId} ${claim.description} lease could not be created: ${(error as NodeJS.ErrnoException).code ?? 'unknown error'}.`,
          });
        }
        failed = true;
        break;
      }
      acquired.push(claim.key);
      try {
        writeFileSync(
          join(keyPath, 'owner.json'),
          `${JSON.stringify({
            token,
            roleId: claim.roleId,
            resource: claim.resource,
            ...(claim.directory === undefined ? {} : { directory: claim.directory }),
            acquiredAt: ownerTime,
          })}\n`,
          'utf8',
        );
      } catch (error) {
        try {
          rmSync(keyPath, { recursive: true, force: false });
        } catch {
          // Best-effort cleanup of our own just-created lease key.
        }
        acquired.pop();
        issues.push({
          code: 'lease-write-failed',
          roleIds: [claim.roleId],
          message: `role ${claim.roleId} ${claim.description} lease metadata could not be written: ${(error as NodeJS.ErrnoException).code ?? 'unknown error'}.`,
        });
        failed = true;
        break;
      }
    }

    if (failed) {
      for (const key of acquired.reverse()) removeOwnedLeaseKey(leaseDir, key, token);
      return { report: { ...report, ok: false, issues } };
    }

    for (const plan of roles) {
      const port = portByRole.get(plan.roleId);
      if (port !== undefined) plan.port = port;
    }

    let released = false;
    const keys = [...acquired];
    const lease: IsolationLease = {
      leaseDir,
      keys,
      release: () => {
        if (released) return;
        released = true;
        for (const key of keys) removeOwnedLeaseKey(leaseDir, key, token);
      },
    };
    registered = true;
    return { report, lease };
  } finally {
    // Only remove the mutex this call created, never unrelated leases.
    rmdirSync(registrationLock);
    if (!registered && !leaseDirExisted) {
      try { rmdirSync(leaseDir); } catch { /* Keep a registry now in use by another owner. */ }
    }
  }
}
