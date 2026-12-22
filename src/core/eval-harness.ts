/**
 * Offline evaluation harness core (PF-TOKEN-02-EVAL-HARNESS-01).
 *
 * Shared by the loopback metering proxy (src/tools/eval-meter-proxy.ts) and the
 * isolated matrix executor (src/tools/eval-matrix.ts). Pure helpers only: no
 * network calls, no credentials, no mutable module state.
 *
 * Every authorization value (caps, rates, upstream URL, model, approvalRef,
 * paths, permissions) comes from an explicit config/frozen manifest. There are
 * no built-in caps, no default provider and no default rates.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { replayLedger, runBudgetInit } from './budget-gate.ts';
import type { BudgetState, LedgerEvent, ReplaySuccess } from './budget-gate.ts';

export const EVAL_HARNESS_CONFIG_KIND = 'pf-eval-harness-config' as const;
export const EVAL_PREPARED_MANIFEST_KIND = 'pf-eval-harness-prepared-manifest' as const;
export const EVAL_METER_RECORD_KIND = 'pf-eval-meter-record' as const;
export const LOCAL_ESTIMATE_AUTHORITY = 'local-estimate-not-official-bill' as const;

export class EvalHarnessError extends Error {
  readonly code: string;
  readonly exitCode: number;

  constructor(code: string, message: string, exitCode = 2) {
    super(message);
    this.name = 'EvalHarnessError';
    this.code = code;
    this.exitCode = exitCode;
  }
}

export function evalError(code: string, message: string, exitCode = 2): never {
  throw new EvalHarnessError(code, message, exitCode);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function sha256Hex(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isSafeNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isSafePositiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

const SHA256_HEX = /^[0-9a-f]{64}$/u;
const FULL_OID = /^[0-9a-f]{40}$/u;
const ARM_KEY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const RUN_LABEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const TASK_LABEL = /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/u;
const ENV_PLACEHOLDER = /\{([A-Za-z0-9_]+)\}/gu;
const ENV_PLACEHOLDERS = new Set(['proxyBaseUrl', 'proxyRequestUrl', 'home', 'dshHome', 'tmpDir']);

// ---------------------------------------------------------------------------
// Config types and strict explicit parsing
// ---------------------------------------------------------------------------

export type EvalArmKind = 'FULL_DISPATCH' | 'ROLE_VIEW';

export interface EvalRates {
  inputMiss: number;
  cacheHit: number;
  cacheWrite: number;
  output: number;
}

export interface EvalProxyConfig {
  listenHost: '127.0.0.1';
  listenPort: number;
  requestPath: string;
  upstreamUrl: string;
  model: string;
  approvalRef: string;
  unit: string;
  totalCap: number;
  perRequestCap: number;
  armSettledCapU: number;
  armRequestCap: number;
  upstreamTimeoutMs: number;
  maxResponseBytes: number;
  ledgerPath: string;
  recordsDir: string;
  rates: EvalRates;
}

export interface EvalTaskSpec {
  label: string;
  taskPath: string;
  taskSha256: string;
  bookPath: string;
  bookSha256: string;
}

export interface EvalArmSpec {
  key: string;
  taskLabel: string;
  kind: EvalArmKind;
  clonePath: string;
  runtimePath: string;
  promptPath: string;
  dispatchId: string;
  contractPath: string | null;
  viewPath: string | null;
}

export interface EvalFrozenFile {
  label: string;
  path: string;
  sha256: string;
}

export interface EvalExecutorSpec {
  command: string;
  args: string[];
  env: Record<string, string>;
  timeoutMs: number;
}

export interface EvalHarnessConfig {
  schemaVersion: 1;
  kind: typeof EVAL_HARNESS_CONFIG_KIND;
  rootDir: string;
  sourceRepo: string;
  evalSourceBase: string;
  approvalRef: string;
  runtime: { approvedMinutes: number; approvedExtensionMinutes: number };
  tasks: EvalTaskSpec[];
  arms: EvalArmSpec[];
  runOrder: string[];
  executor: EvalExecutorSpec;
  proxy: EvalProxyConfig;
  permissions: string[];
  frozenFiles: EvalFrozenFile[];
  runLabel: string;
  runEvidenceRoot: string;
  captureRoot: string;
  isolationRoot: string;
  resultsPath: string;
  preparedManifestPath: string;
  cloneMustNotContain: string[];
}

function parseError(message: string): never {
  throw new EvalHarnessError('CONFIG_INVALID', message);
}

function requiredString(obj: Record<string, unknown>, key: string, path: string): string {
  const value = obj[key];
  if (!isNonEmptyString(value)) parseError(path + '.' + key + ' must be a non-empty string');
  return value;
}

function requiredAbsolutePath(obj: Record<string, unknown>, key: string, path: string): string {
  const value = requiredString(obj, key, path);
  if (value.includes('\0') || !isAbsolute(value)) parseError(path + '.' + key + ' must be an explicit absolute path');
  return resolve(value);
}

function requiredPositiveInt(obj: Record<string, unknown>, key: string, path: string): number {
  const value = obj[key];
  if (!isSafePositiveInteger(value)) parseError(path + '.' + key + ' must be an explicit positive safe integer');
  return value;
}

function requiredNonNegativeInt(obj: Record<string, unknown>, key: string, path: string): number {
  const value = obj[key];
  if (!isSafeNonNegativeInteger(value)) parseError(path + '.' + key + ' must be an explicit non-negative safe integer');
  return value;
}

function requiredObject(obj: Record<string, unknown>, key: string, path: string): Record<string, unknown> {
  const value = obj[key];
  if (!isRecord(value)) parseError(path + '.' + key + ' must be an explicit object');
  return value;
}

function requiredArray(obj: Record<string, unknown>, key: string, path: string): unknown[] {
  const value = obj[key];
  if (!Array.isArray(value)) parseError(path + '.' + key + ' must be an explicit array');
  return value;
}

function requiredSha256(obj: Record<string, unknown>, key: string, path: string): string {
  const value = requiredString(obj, key, path);
  if (!SHA256_HEX.test(value)) parseError(path + '.' + key + ' must be a lowercase 64-hex sha256');
  return value;
}

export function isLoopbackHostname(hostname: string): boolean {
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '[::1]' || hostname === '::1';
}

/** Accept only an explicit http:// loopback URL (no credentials, no fragment). */
export function parseLoopbackHttpUrl(raw: string, field: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return parseError(field + ' must be an absolute http:// loopback URL');
  }
  if (url.protocol !== 'http:') parseError(field + ' must use http:// (offline loopback only)');
  if (!isLoopbackHostname(url.hostname)) parseError(field + ' must point at a loopback host (127.0.0.1/localhost/[::1])');
  if (url.username !== '' || url.password !== '') parseError(field + ' must not embed credentials');
  if (url.hash !== '') parseError(field + ' must not contain a fragment');
  return url;
}

function parseRates(raw: unknown, path: string): EvalRates {
  if (!isRecord(raw)) parseError(path + ' must be an explicit object with inputMiss/cacheHit/cacheWrite/output');
  return {
    inputMiss: requiredPositiveInt(raw, 'inputMiss', path),
    cacheHit: requiredPositiveInt(raw, 'cacheHit', path),
    cacheWrite: requiredPositiveInt(raw, 'cacheWrite', path),
    output: requiredPositiveInt(raw, 'output', path),
  };
}

function parseTaskSpecs(raw: unknown): EvalTaskSpec[] {
  if (!Array.isArray(raw) || raw.length !== 4) parseError('tasks must be an explicit array of exactly 4 frozen tasks');
  const tasks: EvalTaskSpec[] = [];
  const labels = new Set<string>();
  for (let index = 0; index < raw.length; index += 1) {
    const item = raw[index];
    const path = 'tasks[' + String(index) + ']';
    if (!isRecord(item)) parseError(path + ' must be an object');
    const label = requiredString(item, 'label', path);
    if (!TASK_LABEL.test(label)) parseError(path + '.label must match ' + String(TASK_LABEL));
    if (labels.has(label)) parseError('duplicate task label ' + label);
    labels.add(label);
    tasks.push({
      label,
      taskPath: requiredAbsolutePath(item, 'taskPath', path),
      taskSha256: requiredSha256(item, 'taskSha256', path),
      bookPath: requiredAbsolutePath(item, 'bookPath', path),
      bookSha256: requiredSha256(item, 'bookSha256', path),
    });
  }
  return tasks;
}

export function parseEvalHarnessConfig(rawText: string, configPath: string): EvalHarnessConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (error) {
    throw new EvalHarnessError('CONFIG_INVALID_JSON', 'config is not valid JSON: ' + errorMessage(error));
  }
  if (!isRecord(parsed)) parseError('config must be a JSON object');
  if (parsed.schemaVersion !== 1) parseError('config.schemaVersion must be exactly 1');
  if (parsed.kind !== EVAL_HARNESS_CONFIG_KIND) parseError('config.kind must be ' + EVAL_HARNESS_CONFIG_KIND);
  const tasks = parseTaskSpecs(parsed.tasks);
  const arms = parseArmSpecs(parsed.arms, tasks);
  const orderRaw = parsed.runOrder;
  if (!Array.isArray(orderRaw) || orderRaw.length !== 8) parseError('runOrder must be an explicit permutation of all 8 arm keys');
  const runOrder: string[] = [];
  const seen = new Set<string>();
  for (const item of orderRaw) {
    if (typeof item !== 'string' || !keysOf(arms).has(item)) parseError('runOrder contains an unknown arm key ' + String(item));
    if (seen.has(item)) parseError('runOrder contains duplicate arm key ' + item);
    seen.add(item);
    runOrder.push(item);
  }
  for (const arm of arms) if (!seen.has(arm.key)) parseError('runOrder must list every arm key (missing ' + arm.key + ')');
  return finishConfigParse(parsed, configPath, tasks, arms, runOrder);
}

function keysOf(arms: readonly EvalArmSpec[]): Set<string> {
  return new Set(arms.map((arm) => arm.key));
}

function parseArmSpecs(raw: unknown, tasks: readonly EvalTaskSpec[]): EvalArmSpec[] {
  if (!Array.isArray(raw)) parseError('arms must be an explicit array of exactly 8 arms (4 tasks x 2 arms)');
  if (raw.length !== 8) parseError('arms must be an explicit array of exactly 8 arms (4 tasks x 2 arms)');
  const taskLabels = new Set(tasks.map((task) => task.label));
  const arms: EvalArmSpec[] = [];
  const keys = new Set<string>();
  const pairs = new Set<string>();
  const clonePaths = new Set<string>();
  const runtimePaths = new Set<string>();
  const promptPaths = new Set<string>();
  for (let index = 0; index < raw.length; index += 1) {
    const item = raw[index];
    const path = 'arms[' + String(index) + ']';
    if (!isRecord(item)) parseError(path + ' must be an object');
    const key = requiredString(item, 'key', path);
    if (!ARM_KEY.test(key)) parseError(path + '.key must match ' + String(ARM_KEY));
    if (keys.has(key)) parseError('duplicate arm key ' + key);
    keys.add(key);
    const taskLabel = requiredString(item, 'taskLabel', path);
    if (!taskLabels.has(taskLabel)) parseError(path + '.taskLabel ' + taskLabel + ' is not a frozen task label');
    const kindRaw = requiredString(item, 'kind', path);
    if (kindRaw !== 'FULL_DISPATCH' && kindRaw !== 'ROLE_VIEW') parseError(path + '.kind must be FULL_DISPATCH or ROLE_VIEW');
    const kind: EvalArmKind = kindRaw;
    const pairKey = taskLabel + '/' + kind;
    if (pairs.has(pairKey)) parseError('duplicate task/arm pair ' + pairKey);
    pairs.add(pairKey);
    const clonePath = requiredAbsolutePath(item, 'clonePath', path);
    const runtimePath = requiredAbsolutePath(item, 'runtimePath', path);
    const promptPath = requiredAbsolutePath(item, 'promptPath', path);
    if (clonePaths.has(clonePath)) parseError('duplicate clonePath ' + clonePath);
    if (runtimePaths.has(runtimePath)) parseError('duplicate runtimePath ' + runtimePath);
    if (promptPaths.has(promptPath)) parseError('duplicate promptPath ' + promptPath);
    clonePaths.add(clonePath);
    runtimePaths.add(runtimePath);
    promptPaths.add(promptPath);
    const dispatchId = requiredString(item, 'dispatchId', path);
    if (/[\r\n\t]/u.test(dispatchId)) parseError(path + '.dispatchId must be a single-line string');
    let contractPath: string | null = null;
    let viewPath: string | null = null;
    if (kind === 'ROLE_VIEW') {
      contractPath = requiredAbsolutePath(item, 'contractPath', path);
      viewPath = requiredAbsolutePath(item, 'viewPath', path);
      if (contractPath === runtimePath || contractPath === promptPath || contractPath === clonePath) {
        parseError(path + '.contractPath must not collide with clonePath/runtimePath/promptPath');
      }
    } else if (item.contractPath !== undefined || item.viewPath !== undefined) {
      parseError(path + ' FULL_DISPATCH arm must not declare contractPath/viewPath');
    }
    arms.push({ key, taskLabel, kind, clonePath, runtimePath, promptPath, dispatchId, contractPath, viewPath });
  }
  for (const task of tasks) {
    for (const kind of ['FULL_DISPATCH', 'ROLE_VIEW'] as const) {
      if (!pairs.has(task.label + '/' + kind)) parseError('missing arm pair ' + task.label + '/' + kind);
    }
  }
  return arms;
}

function finishConfigParse(
  parsed: Record<string, unknown>,
  configPath: string,
  tasks: EvalTaskSpec[],
  arms: EvalArmSpec[],
  runOrder: string[],
): EvalHarnessConfig {
  const rootDir = requiredAbsolutePath(parsed, 'rootDir', 'config');
  const sourceRepo = requiredAbsolutePath(parsed, 'sourceRepo', 'config');
  const evalSourceBase = requiredString(parsed, 'evalSourceBase', 'config');
  if (!FULL_OID.test(evalSourceBase)) parseError('config.evalSourceBase must be a full lowercase 40-hex commit id');
  const approvalRef = requiredString(parsed, 'approvalRef', 'config');
  if (/[\r\n]/u.test(approvalRef)) parseError('config.approvalRef must be a single-line string');
  const runtimeRaw = requiredObject(parsed, 'runtime', 'config');
  const approvedMinutes = requiredNonNegativeInt(runtimeRaw, 'approvedMinutes', 'config.runtime');
  const approvedExtensionMinutes = requiredNonNegativeInt(runtimeRaw, 'approvedExtensionMinutes', 'config.runtime');
  const executorRaw = requiredObject(parsed, 'executor', 'config');
  const command = requiredAbsolutePath(executorRaw, 'command', 'config.executor');
  const argsRaw = requiredArray(executorRaw, 'args', 'config.executor');
  const args: string[] = [];
  for (let i = 0; i < argsRaw.length; i += 1) {
    if (typeof argsRaw[i] !== 'string') parseError('config.executor.args[' + String(i) + '] must be a string');
    args.push(argsRaw[i] as string);
  }
  const envRaw = requiredObject(executorRaw, 'env', 'config.executor');
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(envRaw)) {
    if (key === 'HOME' || key === 'DSH_HOME' || key === 'TMPDIR') {
      parseError('config.executor.env must not override the harness-owned isolation variables (' + key + ')');
    }
    if (typeof value !== 'string') parseError('config.executor.env.' + key + ' must be a string');
    for (const match of value.matchAll(ENV_PLACEHOLDER)) {
      if (!ENV_PLACEHOLDERS.has(match[1])) parseError('config.executor.env.' + key + ' contains unknown placeholder {' + match[1] + '}');
    }
    env[key] = value;
  }
  const timeoutMs = requiredPositiveInt(executorRaw, 'timeoutMs', 'config.executor');

  const proxyRaw = requiredObject(parsed, 'proxy', 'config');
  const rates = parseRates(proxyRaw.rates, 'config.proxy.rates');
  const listenHost = requiredString(proxyRaw, 'listenHost', 'config.proxy');
  if (listenHost !== '127.0.0.1') parseError('config.proxy.listenHost must be exactly 127.0.0.1 (loopback only)');
  const listenPort = requiredNonNegativeInt(proxyRaw, 'listenPort', 'config.proxy');
  if (listenPort > 65535) parseError('config.proxy.listenPort must be 0..65535');
  const requestPath = requiredString(proxyRaw, 'requestPath', 'config.proxy');
  if (!requestPath.startsWith('/') || /[?#\s]/u.test(requestPath)) parseError('config.proxy.requestPath must be an explicit absolute path without query/fragment/whitespace');
  const upstreamUrl = requiredString(proxyRaw, 'upstreamUrl', 'config.proxy');
  parseLoopbackHttpUrl(upstreamUrl, 'config.proxy.upstreamUrl');
  const model = requiredString(proxyRaw, 'model', 'config.proxy');
  const proxyApprovalRef = requiredString(proxyRaw, 'approvalRef', 'config.proxy');
  if (proxyApprovalRef !== approvalRef) parseError('config conflict: proxy.approvalRef does not equal config.approvalRef');
  const unit = requiredString(proxyRaw, 'unit', 'config.proxy');
  const totalCap = requiredPositiveInt(proxyRaw, 'totalCap', 'config.proxy');
  const perRequestCap = requiredPositiveInt(proxyRaw, 'perRequestCap', 'config.proxy');
  if (totalCap < perRequestCap) parseError('config.proxy.totalCap must be >= perRequestCap (a smaller total could never reserve one request)');
  const armSettledCapU = requiredPositiveInt(proxyRaw, 'armSettledCapU', 'config.proxy');
  const armRequestCap = requiredPositiveInt(proxyRaw, 'armRequestCap', 'config.proxy');
  const upstreamTimeoutMs = requiredPositiveInt(proxyRaw, 'upstreamTimeoutMs', 'config.proxy');
  const maxResponseBytes = requiredPositiveInt(proxyRaw, 'maxResponseBytes', 'config.proxy');
  const ledgerPath = requiredAbsolutePath(proxyRaw, 'ledgerPath', 'config.proxy');
  const recordsDir = requiredAbsolutePath(proxyRaw, 'recordsDir', 'config.proxy');

  const permissionsRaw = requiredArray(parsed, 'permissions', 'config');
  const permissions: string[] = [];
  for (let i = 0; i < permissionsRaw.length; i += 1) {
    if (!isNonEmptyString(permissionsRaw[i])) parseError('config.permissions[' + String(i) + '] must be a non-empty string');
    permissions.push(permissionsRaw[i] as string);
  }
  if (permissions.length === 0) parseError('config.permissions must explicitly declare the shared tool permissions');

  const frozenRaw = requiredArray(parsed, 'frozenFiles', 'config');
  const frozenFiles: EvalFrozenFile[] = [];
  const frozenLabels = new Set<string>();
  for (let i = 0; i < frozenRaw.length; i += 1) {
    const item = frozenRaw[i];
    const path = 'config.frozenFiles[' + String(i) + ']';
    if (!isRecord(item)) parseError(path + ' must be an object');
    const label = requiredString(item, 'label', path);
    if (frozenLabels.has(label)) parseError('duplicate frozen file label ' + label);
    frozenLabels.add(label);
    frozenFiles.push({
      label,
      path: requiredAbsolutePath(item, 'path', path),
      sha256: requiredSha256(item, 'sha256', path),
    });
  }
  if (frozenFiles.length === 0) parseError('config.frozenFiles must explicitly freeze at least one model/tool configuration file');

  const cloneMustNotContainRaw = requiredArray(parsed, 'cloneMustNotContain', 'config');
  const cloneMustNotContain: string[] = [];
  for (let i = 0; i < cloneMustNotContainRaw.length; i += 1) {
    const value = cloneMustNotContainRaw[i];
    if (!isNonEmptyString(value) || isAbsolute(value) || value.includes('\\') || /[*?\[\]]/u.test(value)) {
      parseError('config.cloneMustNotContain[' + String(i) + '] must be an exact clone-relative path without wildcards');
    }
    const segments = value.split('/');
    if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
      parseError('config.cloneMustNotContain[' + String(i) + '] must be a normalized relative path');
    }
    cloneMustNotContain.push(value);
  }
  if (cloneMustNotContain.length === 0) parseError('config.cloneMustNotContain must explicitly list answer/grader paths that must be absent from every clone');

  const runLabel = requiredString(parsed, 'runLabel', 'config');
  if (!RUN_LABEL.test(runLabel)) parseError('config.runLabel must match ' + String(RUN_LABEL));
  const runEvidenceRoot = requiredAbsolutePath(parsed, 'runEvidenceRoot', 'config');
  const captureRoot = requiredAbsolutePath(parsed, 'captureRoot', 'config');
  const isolationRoot = requiredAbsolutePath(parsed, 'isolationRoot', 'config');
  const resultsPath = requiredAbsolutePath(parsed, 'resultsPath', 'config');
  const preparedManifestPath = requiredAbsolutePath(parsed, 'preparedManifestPath', 'config');
  void configPath;

  return {
    schemaVersion: 1,
    kind: EVAL_HARNESS_CONFIG_KIND,
    rootDir,
    sourceRepo,
    evalSourceBase,
    approvalRef,
    runtime: { approvedMinutes, approvedExtensionMinutes },
    tasks,
    arms,
    runOrder,
    executor: { command, args, env, timeoutMs },
    proxy: {
      listenHost: '127.0.0.1',
      listenPort,
      requestPath,
      upstreamUrl,
      model,
      approvalRef,
      unit,
      totalCap,
      perRequestCap,
      armSettledCapU,
      armRequestCap,
      upstreamTimeoutMs,
      maxResponseBytes,
      ledgerPath,
      recordsDir,
      rates,
    },
    permissions,
    frozenFiles,
    runLabel,
    runEvidenceRoot,
    captureRoot,
    isolationRoot,
    resultsPath,
    preparedManifestPath,
    cloneMustNotContain,
  };
}

/** Read a regular (non-symlink) file, throwing an EvalHarnessError with a stable code. */
export function readRegularFileBytes(path: string, code: string, label: string, expectedSha256?: string): Buffer {
  let stats;
  try {
    stats = lstatSync(path);
  } catch (error) {
    throw new EvalHarnessError(code, label + ' cannot be read: ' + path + ' (' + errorMessage(error) + ')');
  }
  if (stats.isSymbolicLink() || !stats.isFile()) {
    throw new EvalHarnessError(code, label + ' is not a regular file: ' + path);
  }
  let bytes: Buffer;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw new EvalHarnessError(code, label + ' cannot be read: ' + path + ' (' + errorMessage(error) + ')');
  }
  if (expectedSha256 !== undefined && sha256Hex(bytes) !== expectedSha256) {
    throw new EvalHarnessError('FROZEN_FILE_DRIFT', label + ' bytes do not match the frozen sha256: ' + path);
  }
  return bytes;
}

export function loadEvalHarnessConfig(configPath: string): { config: EvalHarnessConfig; configPathAbs: string; configRaw: Buffer; configSha256: string } {
  const configPathAbs = resolve(configPath);
  const configRaw = readRegularFileBytes(configPathAbs, 'CONFIG_READ_FAILED', 'config');
  const config = parseEvalHarnessConfig(configRaw.toString('utf8'), configPathAbs);
  return { config, configPathAbs, configRaw, configSha256: sha256Hex(configRaw) };
}

// ---------------------------------------------------------------------------
// Conservative arithmetic (explicit rates only; no defaults)
// ---------------------------------------------------------------------------

export interface ParsedUsage {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

function assertRates(rates: EvalRates): void {
  for (const key of ['inputMiss', 'cacheHit', 'cacheWrite', 'output'] as const) {
    if (!isSafePositiveInteger(rates[key])) throw new EvalHarnessError('INVALID_RATE', 'rates.' + key + ' must be an explicit positive safe integer');
  }
}

export function computeReservationU(bodyBytes: number, maxTokens: number, rates: EvalRates): number {
  assertRates(rates);
  if (!isSafeNonNegativeInteger(bodyBytes)) throw new EvalHarnessError('INVALID_BODY_BYTES', 'bodyBytes must be a non-negative safe integer');
  if (!isSafeNonNegativeInteger(maxTokens)) throw new EvalHarnessError('INVALID_MAX_TOKENS', 'maxTokens must be a non-negative safe integer');
  const value = bodyBytes * rates.inputMiss + maxTokens * rates.output;
  if (!Number.isSafeInteger(value)) throw new EvalHarnessError('RESERVATION_OVERFLOW', 'reservation exceeds the safe integer range');
  return value;
}

export function computeChargeEstimateU(usage: ParsedUsage, rates: EvalRates): number {
  assertRates(rates);
  const fields: Array<[keyof ParsedUsage, number]> = [
    ['input', rates.inputMiss],
    ['cacheRead', rates.cacheHit],
    ['cacheWrite', rates.cacheWrite],
    ['output', rates.output],
  ];
  let total = 0;
  for (const [key, rate] of fields) {
    const value = usage[key];
    if (!isSafeNonNegativeInteger(value)) {
      throw new EvalHarnessError('USAGE_INCOMPLETE', 'usage.' + key + ' must be an explicit non-negative safe integer before charging');
    }
    const part = value * rate;
    if (!Number.isSafeInteger(part) || !Number.isSafeInteger(total + part)) {
      throw new EvalHarnessError('CHARGE_OVERFLOW', 'charge estimate exceeds the safe integer range');
    }
    total += part;
  }
  return total;
}

// ---------------------------------------------------------------------------
// Upstream usage parsing (Anthropic-style SSE usage + plain JSON usage)
// ---------------------------------------------------------------------------

export interface UsageParseResult {
  usage: ParsedUsage | null;
  source: 'sse' | 'json' | 'none';
  complete: boolean;
  completionMarker: boolean;
  errorEvent: boolean;
  errors: string[];
}

const USAGE_FIELDS: Array<{ key: keyof ParsedUsage; names: readonly string[] }> = [
  { key: 'input', names: ['input_tokens', 'prompt_tokens'] },
  { key: 'output', names: ['output_tokens', 'completion_tokens'] },
  { key: 'cacheRead', names: ['cache_read_input_tokens'] },
  { key: 'cacheWrite', names: ['cache_creation_input_tokens'] },
];

interface UsageAccumulator {
  values: Partial<Record<keyof ParsedUsage, number>>;
  invalid: string[];
}

function collectUsageObjects(value: unknown, out: Record<string, unknown>[], depth: number): void {
  if (depth > 10 || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) collectUsageObjects(item, out, depth + 1);
    return;
  }
  const record = value as Record<string, unknown>;
  if (USAGE_FIELDS.some((field) => field.names.some((name) => record[name] !== undefined))) out.push(record);
  for (const child of Object.values(record)) collectUsageObjects(child, out, depth + 1);
}

function mergeUsageObjects(objects: readonly Record<string, unknown>[], acc: UsageAccumulator): void {
  for (const object of objects) {
    for (const field of USAGE_FIELDS) {
      for (const name of field.names) {
        if (!Object.prototype.hasOwnProperty.call(object, name)) continue;
        const raw = object[name];
        if (!isSafeNonNegativeInteger(raw)) {
          acc.invalid.push(name);
          continue;
        }
        const previous = acc.values[field.key];
        if (previous === undefined || raw > previous) acc.values[field.key] = raw;
      }
    }
  }
}

function finalizeUsage(acc: UsageAccumulator, errors: string[]): { usage: ParsedUsage | null; missing: string[] } {
  const missing: string[] = [];
  for (const field of USAGE_FIELDS) {
    if (acc.values[field.key] === undefined) missing.push(field.key);
  }
  if (acc.invalid.length > 0) errors.push('usage-invalid:' + [...new Set(acc.invalid)].join(','));
  if (missing.length > 0) errors.push('usage-missing:' + missing.join(','));
  if (acc.invalid.length > 0 || missing.length > 0) return { usage: null, missing };
  return {
    usage: {
      input: acc.values.input as number,
      output: acc.values.output as number,
      cacheRead: acc.values.cacheRead as number,
      cacheWrite: acc.values.cacheWrite as number,
    },
    missing,
  };
}

export function parseUsageFromUpstream(status: number, contentType: string | null, body: Uint8Array): UsageParseResult {
  const errors: string[] = [];
  if (!Number.isInteger(status) || status < 200 || status >= 300) {
    return { usage: null, source: 'none', complete: false, completionMarker: false, errorEvent: false, errors: ['non-2xx-status:' + String(status)] };
  }
  let text: string;
  try {
    text = Buffer.from(body).toString('utf8');
  } catch (error) {
    return { usage: null, source: 'none', complete: false, completionMarker: false, errorEvent: false, errors: ['body-decode-failed:' + errorMessage(error)] };
  }
  const trimmed = text.trim();
  const looksSse = (contentType ?? '').toLowerCase().includes('text/event-stream') || /^(?:event|data):/mu.test(trimmed);
  if (looksSse) {
    const acc: UsageAccumulator = { values: {}, invalid: [] };
    let completionMarker = false;
    let errorEvent = false;
    let parseError = false;
    const lines = text.split(/\r?\n/u);
    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (line.startsWith('event:')) {
        if (line.slice(6).trim() === 'message_stop') completionMarker = true;
        continue;
      }
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '') continue;
      if (payload === '[DONE]') {
        completionMarker = true;
        continue;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(payload);
      } catch {
        parseError = true;
        errors.push('sse-invalid-json');
        continue;
      }
      if (!isRecord(parsed)) continue;
      if (parsed.type === 'error' || isRecord(parsed.error)) errorEvent = true;
      if (parsed.type === 'message_stop') completionMarker = true;
      const objects: Record<string, unknown>[] = [];
      collectUsageObjects(parsed, objects, 0);
      mergeUsageObjects(objects, acc);
    }
    if (errorEvent) errors.push('sse-error-event');
    if (parseError) errors.push('sse-parse-incomplete');
    if (!completionMarker) errors.push('sse-message-stop-missing');
    const finalized = finalizeUsage(acc, errors);
    const complete = !errorEvent && !parseError && completionMarker && finalized.usage !== null;
    return {
      usage: complete ? finalized.usage : null,
      source: 'sse',
      complete,
      completionMarker,
      errorEvent,
      errors,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { usage: null, source: 'none', complete: false, completionMarker: false, errorEvent: false, errors: ['body-invalid-json'] };
  }
  if (!isRecord(parsed)) return { usage: null, source: 'none', complete: false, completionMarker: false, errorEvent: false, errors: ['body-not-object'] };
  const errorEvent = parsed.type === 'error' || isRecord(parsed.error);
  const objects: Record<string, unknown>[] = [];
  collectUsageObjects(parsed, objects, 0);
  const acc: UsageAccumulator = { values: {}, invalid: [] };
  mergeUsageObjects(objects, acc);
  if (errorEvent) errors.push('error-event');
  const finalized = finalizeUsage(acc, errors);
  const complete = !errorEvent && finalized.usage !== null;
  return {
    usage: complete ? finalized.usage : null,
    source: 'json',
    complete,
    completionMarker: complete,
    errorEvent,
    errors,
  };
}

// ---------------------------------------------------------------------------
// Budget ledger helpers (same ledger; no second accounting)
// ---------------------------------------------------------------------------

export function requestIdForArm(armKey: string, seq: number): string {
  return armKey + '--' + String(seq);
}

function armIdPattern(armKey: string): RegExp {
  return new RegExp('^' + armKey.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&') + '--(\\d+)$', 'u');
}

export interface ArmAccounting {
  settledU: number;
  settleCount: number;
  reserveCount: number;
}

export function armAccountingFromEvents(events: readonly LedgerEvent[], armKey: string): ArmAccounting {
  const pattern = armIdPattern(armKey);
  let settledU = 0;
  let settleCount = 0;
  let reserveCount = 0;
  for (const event of events) {
    if (event.type === 'init') continue;
    if (!pattern.test(event.requestId)) continue;
    if (event.type === 'reserve') reserveCount += 1;
    else if (event.type === 'settle') {
      settleCount += 1;
      settledU += event.charged;
      if (!Number.isSafeInteger(settledU)) throw new EvalHarnessError('LEDGER_AMOUNT_OVERFLOW', 'arm settled total overflows safe integer range');
    }
  }
  return { settledU, settleCount, reserveCount };
}

export function nextArmSeq(events: readonly LedgerEvent[], recordsDir: string, armKey: string): number {
  const pattern = armIdPattern(armKey);
  let max = 0;
  for (const event of events) {
    if (event.type === 'init') continue;
    const match = pattern.exec(event.requestId);
    if (match !== null) max = Math.max(max, Number.parseInt(match[1] as string, 10));
  }
  if (existsSync(recordsDir)) {
    for (const name of readdirSync(recordsDir)) {
      const match = /^(.*)--(\d+)\.json$/u.exec(name);
      if (match === null || match[1] !== armKey) continue;
      max = Math.max(max, Number.parseInt(match[2] as string, 10));
    }
  }
  return max + 1;
}

export function readLedgerReplay(ledgerPath: string): ReplaySuccess {
  let content: string;
  try {
    content = readFileSync(ledgerPath, 'utf8');
  } catch (error) {
    throw new EvalHarnessError('LEDGER_READ_FAILED', 'cannot read budget ledger: ' + ledgerPath + ' (' + errorMessage(error) + ')');
  }
  const replay = replayLedger(content);
  if (!replay.ok) throw new EvalHarnessError('LEDGER_INVALID', 'budget ledger failed replay: ' + replay.error.message);
  return replay;
}

/** Create the new (absent) ledger with the explicit caps/unit/approvalRef from config. */
export function initEvalLedger(proxy: EvalProxyConfig): void {
  if (existsSync(proxy.ledgerPath)) {
    throw new EvalHarnessError('LEDGER_EXISTS', 'refusing to reuse or overwrite an existing ledger: ' + proxy.ledgerPath);
  }
  const parent = dirname(proxy.ledgerPath);
  mkdirSync(parent, { recursive: true });
  const outcome = runBudgetInit({
    ledger: proxy.ledgerPath,
    approvalRef: proxy.approvalRef,
    unit: proxy.unit,
    totalCap: String(proxy.totalCap),
    perRequestCap: String(proxy.perRequestCap),
  });
  if (outcome.exitCode !== 0 || outcome.body.ok !== true) {
    throw new EvalHarnessError('LEDGER_INIT_FAILED', 'budget-gate init failed: ' + (outcome.body.error?.code ?? 'unknown') + ': ' + (outcome.body.error?.message ?? 'unknown error'));
  }
  const replay = readLedgerReplay(proxy.ledgerPath);
  assertLedgerMatchesProxyConfig(replay.state, proxy);
}

/** Reject a ledger whose init header disagrees with the explicit config. */
export function assertLedgerMatchesProxyConfig(state: BudgetState, proxy: EvalProxyConfig): void {
  if (state.approvalRef !== proxy.approvalRef) throw new EvalHarnessError('LEDGER_CONFIG_MISMATCH', 'ledger approvalRef does not equal explicit config.approvalRef');
  if (state.unit !== proxy.unit) throw new EvalHarnessError('LEDGER_CONFIG_MISMATCH', 'ledger unit does not equal explicit config.proxy.unit');
  if (state.totalCap !== proxy.totalCap) throw new EvalHarnessError('LEDGER_CONFIG_MISMATCH', 'ledger totalCap does not equal explicit config.proxy.totalCap');
  if (state.perRequestCap !== proxy.perRequestCap) throw new EvalHarnessError('LEDGER_CONFIG_MISMATCH', 'ledger perRequestCap does not equal explicit config.proxy.perRequestCap');
}

export function ledgerSummary(state: BudgetState): Record<string, number | string | boolean | null> {
  return {
    authority: state.authority,
    approvalRef: state.approvalRef,
    unit: state.unit,
    totalCap: state.totalCap,
    perRequestCap: state.perRequestCap,
    spent: state.spent,
    remaining: state.remaining,
    canReserve: state.canReserve,
    exceeded: state.exceeded,
    events: state.events,
    activeRequestId: state.activeRequestId,
    activeReserved: state.activeReserved,
    settlementCount: state.settlements.length,
  };
}

// ---------------------------------------------------------------------------
// Raw meter records (write-once, no credentials, no payload bytes)
// ---------------------------------------------------------------------------

export interface RawMeterRecord {
  schemaVersion: 1;
  kind: typeof EVAL_METER_RECORD_KIND;
  id: string;
  arm: string;
  seq: number;
  requestPath: string;
  bodyBytes: number;
  maxTokens: number | null;
  model: string | null;
  reservationU: number | null;
  decision: 'forwarded' | 'local_reject';
  rejectReason: string | null;
  status: number | null;
  error: { code: string; message: string } | null;
  usage: ParsedUsage | null;
  usageSource: 'sse' | 'json' | 'none';
  usageComplete: boolean;
  completionMarker: boolean;
  usageErrors: string[];
  chargeEstimateU: number | null;
  reservation: { requestId: string; reservedU: number; eventSeq: number } | null;
  settle: { chargedU: number; eventSeq: number | null; reason: string | null; complete: boolean; incomplete: boolean; usageU: number | null } | null;
  timings: {
    startedAt: string;
    reservedAt: string | null;
    forwardedAt: string | null;
    responseAt: string | null;
    settledAt: string | null;
    durationMs: number;
  };
  globalStop: string | null;
  localEstimateAuthority: typeof LOCAL_ESTIMATE_AUTHORITY;
}

export function meterRecordPath(recordsDir: string, id: string): string {
  return join(recordsDir, id + '.json');
}

export function writeMeterRecordExclusive(recordsDir: string, record: RawMeterRecord): void {
  mkdirSync(recordsDir, { recursive: true });
  const path = meterRecordPath(recordsDir, record.id);
  try {
    writeFileSync(path, JSON.stringify(record, null, 2) + '\n', { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new EvalHarnessError('RECORD_EXISTS', 'refusing to overwrite an existing raw meter record: ' + path);
    }
    throw new EvalHarnessError('RECORD_WRITE_FAILED', 'cannot write raw meter record: ' + path + ' (' + errorMessage(error) + ')');
  }
}

export function listArmMeterRecords(recordsDir: string, armKey: string): RawMeterRecord[] {
  if (!existsSync(recordsDir)) return [];
  const pattern = new RegExp('^' + armKey.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&') + '--(\\d+)\.json$', 'u');
  const entries: Array<{ seq: number; name: string }> = [];
  for (const name of readdirSync(recordsDir)) {
    const match = pattern.exec(name);
    if (match === null) continue;
    entries.push({ seq: Number.parseInt(match[1] as string, 10), name });
  }
  entries.sort((a, b) => a.seq - b.seq);
  const records: RawMeterRecord[] = [];
  for (const entry of entries) {
    const path = join(recordsDir, entry.name);
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(path, 'utf8'));
    } catch (error) {
      throw new EvalHarnessError('RECORD_INVALID', 'raw meter record is not valid JSON: ' + path + ' (' + errorMessage(error) + ')');
    }
    if (!isRecord(parsed) || parsed.schemaVersion !== 1 || parsed.kind !== EVAL_METER_RECORD_KIND || parsed.id !== entry.name.replace(/\.json$/u, '')) {
      throw new EvalHarnessError('RECORD_INVALID', 'raw meter record identity mismatch: ' + path);
    }
    records.push(parsed as unknown as RawMeterRecord);
  }
  return records;
}

export interface ArmMetrics {
  requestsTotal: number;
  forwarded: number;
  localRejected: number;
  localRejectReasons: Record<string, number>;
  tokens: {
    status: 'known' | 'unknown';
    input: number | null;
    output: number | null;
    cacheRead: number | null;
    cacheWrite: number | null;
    source: 'upstream-usage' | 'unknown';
    unknownRequests: number;
  };
  chargeEstimateU: number | null;
  locallyComputedChargeEstimateU: number | null;
  settleChargedU: number | null;
  settleReasons: Record<string, number>;
  usageUnknownRequests: number;
  httpStatuses: Record<string, number>;
  upstreamDurationMs: number;
  localEstimateAuthority: typeof LOCAL_ESTIMATE_AUTHORITY;
}

export function aggregateArmRecords(records: readonly RawMeterRecord[]): ArmMetrics {
  const localRejectReasons: Record<string, number> = {};
  const settleReasons: Record<string, number> = {};
  const httpStatuses: Record<string, number> = {};
  let forwarded = 0;
  let localRejected = 0;
  let usageUnknownRequests = 0;
  let upstreamDurationMs = 0;
  let settleChargedU: number | null = 0;
  let settleMissing = false;
  let input = 0;
  let output = 0;
  let cacheRead = 0;
  let cacheWrite = 0;
  let chargeEstimateU: number | null = 0;
  for (const record of records) {
    upstreamDurationMs += Math.max(0, Number.isFinite(record.timings.durationMs) ? record.timings.durationMs : 0);
    if (record.decision === 'local_reject') {
      localRejected += 1;
      const reason = record.rejectReason ?? 'unknown';
      localRejectReasons[reason] = (localRejectReasons[reason] ?? 0) + 1;
      continue;
    }
    forwarded += 1;
    if (record.status !== null) httpStatuses[String(record.status)] = (httpStatuses[String(record.status)] ?? 0) + 1;
    if (record.settle === null) {
      settleMissing = true;
      settleChargedU = null;
    } else {
      if (settleChargedU !== null) settleChargedU += record.settle.chargedU;
      const reason = record.settle.reason ?? 'unknown';
      settleReasons[reason] = (settleReasons[reason] ?? 0) + 1;
    }
    if (!record.usageComplete || record.usage === null || record.chargeEstimateU === null) {
      usageUnknownRequests += 1;
    } else {
      if (chargeEstimateU !== null) chargeEstimateU += record.chargeEstimateU;
      input += record.usage.input;
      output += record.usage.output;
      cacheRead += record.usage.cacheRead;
      cacheWrite += record.usage.cacheWrite;
    }
  }
  void settleMissing;
  const tokensKnown = forwarded > 0 && usageUnknownRequests === 0;
  const tokens = {
    status: tokensKnown ? ('known' as const) : ('unknown' as const),
    input: tokensKnown ? input : null,
    output: tokensKnown ? output : null,
    cacheRead: tokensKnown ? cacheRead : null,
    cacheWrite: tokensKnown ? cacheWrite : null,
    source: tokensKnown ? ('upstream-usage' as const) : ('unknown' as const),
    unknownRequests: usageUnknownRequests,
  };
  const finalCharge = tokensKnown ? chargeEstimateU : null;
  return {
    requestsTotal: records.length,
    forwarded,
    localRejected,
    localRejectReasons,
    tokens,
    chargeEstimateU: finalCharge,
    locallyComputedChargeEstimateU: finalCharge,
    settleChargedU,
    settleReasons,
    usageUnknownRequests,
    httpStatuses,
    upstreamDurationMs,
    localEstimateAuthority: LOCAL_ESTIMATE_AUTHORITY,
  };
}

// ---------------------------------------------------------------------------
// Frozen file checks and write-once-or-verify helpers
// ---------------------------------------------------------------------------

export function verifyFrozenFiles(config: EvalHarnessConfig): void {
  for (const task of config.tasks) {
    readRegularFileBytes(task.taskPath, 'FROZEN_FILE_MISSING', 'frozen task package ' + task.label, task.taskSha256);
    readRegularFileBytes(task.bookPath, 'FROZEN_FILE_MISSING', 'frozen task book ' + task.label, task.bookSha256);
  }
  for (const frozen of config.frozenFiles) {
    readRegularFileBytes(frozen.path, 'FROZEN_FILE_MISSING', 'frozen file ' + frozen.label, frozen.sha256);
  }
}

export type WriteOrVerifyOutcome = 'created' | 'verified';

/** Write a file with O_EXCL, or verify that an existing regular file has exactly the expected bytes. */
export function writeExclusiveOrVerify(path: string, bytes: Uint8Array, label: string): WriteOrVerifyOutcome {
  let stats;
  try {
    stats = lstatSync(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new EvalHarnessError('FILE_IO_ERROR', 'cannot inspect ' + label + ': ' + path + ' (' + errorMessage(error) + ')');
    }
  }
  if (stats !== undefined) {
    if (stats.isSymbolicLink() || !stats.isFile()) {
      throw new EvalHarnessError('OUTPUT_DRIFT', label + ' exists but is not a regular file: ' + path);
    }
    const existing = readFileSync(path);
    if (!existing.equals(Buffer.from(bytes))) {
      throw new EvalHarnessError('OUTPUT_DRIFT', label + ' exists with different bytes (frozen input drift): ' + path);
    }
    return 'verified';
  }
  mkdirSync(dirname(path), { recursive: true });
  try {
    writeFileSync(path, bytes, { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      const existing = readFileSync(path);
      if (existing.equals(Buffer.from(bytes))) return 'verified';
      throw new EvalHarnessError('OUTPUT_DRIFT', label + ' appeared with different bytes: ' + path);
    }
    throw new EvalHarnessError('FILE_IO_ERROR', 'cannot write ' + label + ': ' + path + ' (' + errorMessage(error) + ')');
  }
  return 'created';
}

export function isAbsoluteInside(parent: string, child: string): boolean {
  const rel = relative(parent, child);
  return rel !== '' && !rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel);
}

export function canonicalDirPath(path: string): string {
  try {
    return realpathSync(path);
  } catch (error) {
    throw new EvalHarnessError('FILE_IO_ERROR', 'cannot resolve path: ' + path + ' (' + errorMessage(error) + ')');
  }
}
