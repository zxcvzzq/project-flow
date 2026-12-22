/**
 * Isolated matrix executor for the offline evaluation harness (PF-TOKEN-02-EVAL-HARNESS-01).
 *
 * prepare: verifies frozen input hashes, creates/validates 8 fixed clean clones,
 *          generates each arm's runtime and the 8 actual prompts with the accepted
 *          dispatch / exec-contract / role-view CLIs, and writes a prepared manifest
 *          with every byte length + sha256.
 * run:     re-verifies every frozen file, clone, runtime, prompt and model/tool hash
 *          before any side effect; then for each arm in the explicit run order:
 *            fresh isolated HOME/DSH_HOME/TMPDIR + fresh run-evidence label begin,
 *            per-arm loopback metering proxy + explicit frozen executor command with
 *            the prompt's raw bytes on stdin, seal exactly once, independent verify,
 *            and aggregate metrics. No retry, no model change, no cap change.
 *
 * This module never calls a real model and never uses the network beyond the
 * configured loopback proxy/upstream. Real D2 execution requires separate approval.
 */
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  EVAL_HARNESS_CONFIG_KIND,
  EVAL_PREPARED_MANIFEST_KIND,
  EvalHarnessError,
  aggregateArmRecords,
  armAccountingFromEvents,
  canonicalDirPath,
  errorMessage,
  evalError,
  initEvalLedger,
  isRecord,
  listArmMeterRecords,
  loadEvalHarnessConfig,
  readLedgerReplay,
  readRegularFileBytes,
  sha256Hex,
  verifyFrozenFiles,
  writeExclusiveOrVerify,
} from '../core/eval-harness.ts';
import type {
  ArmMetrics,
  EvalArmSpec,
  EvalHarnessConfig,
  EvalTaskSpec,
  RawMeterRecord,
} from '../core/eval-harness.ts';
import { beginRunEvidence, sealRunEvidence } from '../commands/run-evidence.ts';
import { startMeterProxy, substituteExecutorEnv } from './eval-meter-proxy.ts';
import type { MeterProxyHandle } from './eval-meter-proxy.ts';

const TOOL_REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const ENTRY_CLI = join(TOOL_REPO_ROOT, 'src', 'cli.ts');
const EXEC_CONTRACT_TOOL = join(TOOL_REPO_ROOT, 'src', 'tools', 'exec-contract.ts');
const ROLE_VIEW_TOOL = join(TOOL_REPO_ROOT, 'src', 'tools', 'role-view.ts');
const RUN_EVIDENCE_TOOL = join(TOOL_REPO_ROOT, 'src', 'tools', 'run-evidence.ts');
const GIT_MAX_BUFFER = 64 * 1024 * 1024;

interface TaskData {
  spec: EvalTaskSpec;
  raw: Buffer;
  task: Record<string, unknown> & { id: string; plan_version: number; role: string; repo: { head: string; tree: string } };
  book: Buffer;
}

interface LoadedConfig {
  config: EvalHarnessConfig;
  configPathAbs: string;
  configRaw: Buffer;
  configSha256: string;
}

interface GitResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function git(cwd: string, args: string[]): GitResult {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: GIT_MAX_BUFFER });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
}

function gitOrThrow(cwd: string, args: string[], code: string, what: string): string {
  const result = git(cwd, args);
  if (result.status !== 0) {
    throw new EvalHarnessError(code, what + ' failed (git ' + args.join(' ') + '): ' + (result.stderr.trim() || 'exit ' + String(result.status)));
  }
  return result.stdout.trim();
}

function isoNow(): string {
  return new Date().toISOString();
}

function labelForArm(config: EvalHarnessConfig, armKey: string): string {
  const label = config.runLabel + '-' + armKey;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u.test(label)) {
    throw new EvalHarnessError('CONFIG_INVALID', 'run-evidence label derived from runLabel+armKey is invalid or too long: ' + label);
  }
  return label;
}

// ---------------------------------------------------------------------------
// Frozen input loading and preflight
// ---------------------------------------------------------------------------

function loadTaskData(config: EvalHarnessConfig): Map<string, TaskData> {
  verifyFrozenFiles(config);
  const tasks = new Map<string, TaskData>();
  for (const spec of config.tasks) {
    const raw = readRegularFileBytes(spec.taskPath, 'FROZEN_FILE_MISSING', 'frozen task package ' + spec.label, spec.taskSha256);
    const book = readRegularFileBytes(spec.bookPath, 'FROZEN_FILE_MISSING', 'frozen task book ' + spec.label, spec.bookSha256);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.toString('utf8'));
    } catch (error) {
      throw new EvalHarnessError('TASK_INVALID', 'frozen task package is not valid JSON: ' + spec.taskPath + ' (' + errorMessage(error) + ')');
    }
    if (!isRecord(parsed) || typeof parsed.id !== 'string' || parsed.id === '' || typeof parsed.plan_version !== 'number' || !Number.isSafeInteger(parsed.plan_version) || typeof parsed.role !== 'string' || parsed.role === '' || !isRecord(parsed.repo) || typeof parsed.repo.head !== 'string' || typeof parsed.repo.tree !== 'string') {
      throw new EvalHarnessError('TASK_INVALID', 'frozen task package is missing id/plan_version/role/repo.head/repo.tree: ' + spec.taskPath);
    }
    if (!/^[0-9a-f]{40}$/u.test(parsed.repo.head) || !/^[0-9a-f]{40}$/u.test(parsed.repo.tree)) {
      throw new EvalHarnessError('TASK_INVALID', 'frozen task package repo.head/repo.tree must be full lowercase commit/tree ids: ' + spec.taskPath);
    }
    tasks.set(spec.label, { spec, raw, task: parsed as TaskData['task'], book });
  }
  return tasks;
}

/** Read-only preflight of frozen source/git identity: no filesystem writes. */
function verifySourceIdentity(config: EvalHarnessConfig, tasks: ReadonlyMap<string, TaskData>): void {
  const sourceRepoReal = gitOrThrow(config.sourceRepo, ['rev-parse', '--git-common-dir'], 'SOURCE_REPO_INVALID', 'resolve source repo');
  if (sourceRepoReal === '') throw new EvalHarnessError('SOURCE_REPO_INVALID', 'sourceRepo is not a git repository: ' + config.sourceRepo);
  const type = git(config.sourceRepo, ['cat-file', '-t', config.evalSourceBase + '^{commit}']);
  if (type.status !== 0 || type.stdout.trim() !== 'commit') {
    throw new EvalHarnessError('EVAL_SOURCE_BASE_INVALID', 'evalSourceBase does not resolve to a commit in sourceRepo: ' + config.evalSourceBase);
  }
  for (const data of tasks.values()) {
    const headExists = git(config.sourceRepo, ['cat-file', '-e', data.task.repo.head + '^{commit}']);
    if (headExists.status !== 0) throw new EvalHarnessError('TASK_SOURCE_HEAD_MISSING', 'task ' + data.spec.label + ' repo.head does not resolve in sourceRepo: ' + data.task.repo.head);
    const tree = git(config.sourceRepo, ['rev-parse', '--verify', '--quiet', data.task.repo.head + '^{tree}']);
    if (tree.status !== 0 || tree.stdout.trim() !== data.task.repo.tree) {
      throw new EvalHarnessError('TASK_SOURCE_TREE_MISMATCH', 'task ' + data.spec.label + ' repo.tree does not equal sourceHead tree');
    }
    const ancestor = git(config.sourceRepo, ['merge-base', '--is-ancestor', data.task.repo.head, config.evalSourceBase]);
    if (ancestor.status !== 0) throw new EvalHarnessError('TASK_SOURCE_ANCESTRY', 'task ' + data.spec.label + ' sourceHead is not an ancestor of evalSourceBase');
  }
}

function isRegularDirectory(path: string): boolean {
  try {
    const stats = lstatSync(path);
    return !stats.isSymbolicLink() && stats.isDirectory();
  } catch {
    return false;
  }
}

function verifyNoForbiddenClonePaths(config: EvalHarnessConfig, cloneDir: string): void {
  for (const rel of config.cloneMustNotContain) {
    const candidate = join(cloneDir, rel);
    if (existsSync(candidate)) {
      throw new EvalHarnessError('CLONE_CONTAINS_FORBIDDEN', 'clone contains an explicitly forbidden path ' + rel + ': ' + cloneDir);
    }
    const tracked = git(cloneDir, ['cat-file', '-e', 'HEAD:' + rel]);
    if (tracked.status === 0) {
      throw new EvalHarnessError('CLONE_CONTAINS_FORBIDDEN', 'clone HEAD contains an explicitly forbidden path ' + rel + ': ' + cloneDir);
    }
  }
}

function verifyCloneState(config: EvalHarnessConfig, clonePath: string): { cloneRealPath: string; head: string } {
  if (!isRegularDirectory(clonePath)) throw new EvalHarnessError('CLONE_INVALID', 'clone path is not a real directory: ' + clonePath);
  const cloneRealPath = canonicalDirPath(clonePath);
  const inside = git(cloneRealPath, ['rev-parse', '--is-inside-work-tree']);
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') throw new EvalHarnessError('CLONE_INVALID', 'clone is not a git work tree: ' + cloneRealPath);
  const top = git(cloneRealPath, ['rev-parse', '--show-toplevel']);
  if (top.status !== 0 || realpathSync(top.stdout.trim()) !== cloneRealPath) {
    throw new EvalHarnessError('CLONE_INVALID', 'clone path must be the toplevel of its own checkout: ' + cloneRealPath);
  }
  const head = gitOrThrow(cloneRealPath, ['rev-parse', 'HEAD'], 'CLONE_INVALID', 'resolve clone HEAD');
  if (head !== config.evalSourceBase) {
    throw new EvalHarnessError('CLONE_DRIFT', 'clone HEAD ' + head + ' does not equal evalSourceBase ' + config.evalSourceBase + ': ' + cloneRealPath);
  }
  const status = gitOrThrow(cloneRealPath, ['status', '--porcelain=v1', '--untracked-files=all'], 'CLONE_INVALID', 'read clone status');
  if (status !== '') throw new EvalHarnessError('CLONE_DIRTY', 'clone is not clean: ' + cloneRealPath + ' :: ' + status.split('\n').slice(0, 3).join('; '));
  const sourceCommon = realpathSync(resolve(config.sourceRepo, gitOrThrow(config.sourceRepo, ['rev-parse', '--git-common-dir'], 'SOURCE_REPO_INVALID', 'resolve source common dir')));
  const cloneCommonRaw = gitOrThrow(cloneRealPath, ['rev-parse', '--git-common-dir'], 'CLONE_INVALID', 'resolve clone common dir');
  const cloneCommon = realpathSync(resolve(cloneRealPath, cloneCommonRaw));
  if (cloneCommon === sourceCommon) throw new EvalHarnessError('CLONE_NOT_INDEPENDENT', 'clone shares the source git common dir: ' + cloneRealPath);
  verifyNoForbiddenClonePaths(config, cloneRealPath);
  return { cloneRealPath, head };
}

function createOrVerifyClone(config: EvalHarnessConfig, arm: EvalArmSpec): { cloneRealPath: string; head: string; outcome: 'created' | 'verified' } {
  let outcome: 'created' | 'verified';
  if (existsSync(arm.clonePath)) {
    const verified = verifyCloneState(config, arm.clonePath);
    return { ...verified, outcome: 'verified' };
  }
  const parent = dirname(arm.clonePath);
  mkdirSync(parent, { recursive: true });
  const clone = git(parent, ['clone', '--quiet', '--no-checkout', config.sourceRepo, arm.clonePath]);
  if (clone.status !== 0) throw new EvalHarnessError('CLONE_FAILED', 'git clone failed for ' + arm.key + ': ' + (clone.stderr.trim() || 'exit ' + String(clone.status)));
  const checkout = git(arm.clonePath, ['checkout', '--quiet', '--detach', config.evalSourceBase]);
  if (checkout.status !== 0) throw new EvalHarnessError('CLONE_FAILED', 'git checkout of evalSourceBase failed for ' + arm.key + ': ' + (checkout.stderr.trim() || 'exit ' + String(checkout.status)));
  outcome = 'created';
  const verified = verifyCloneState(config, arm.clonePath);
  return { ...verified, outcome };
}

function runtimeBufferFor(config: EvalHarnessConfig, arm: EvalArmSpec, task: TaskData['task'], cloneRealPath: string): Buffer {
  const runtime = {
    schemaVersion: 1,
    taskId: task.id,
    planVersion: task.plan_version,
    dispatchId: arm.dispatchId,
    role: task.role,
    workdir: cloneRealPath,
    sourceHead: task.repo.head,
    sourceTree: task.repo.tree,
    baseline: config.evalSourceBase,
    budget: {
      approvedMinutes: config.runtime.approvedMinutes,
      approvedExtensionMinutes: config.runtime.approvedExtensionMinutes,
      approvalRef: config.approvalRef,
    },
  };
  return Buffer.from(JSON.stringify(runtime, null, 2) + '\n', 'utf8');
}

interface CliOutcome {
  status: number | null;
  stdout: Buffer;
  stderr: string;
}

function runAcceptedCli(args: string[]): CliOutcome {
  const result = spawnSync(process.execPath, args, { cwd: TOOL_REPO_ROOT, maxBuffer: 256 * 1024 * 1024 });
  return {
    status: result.status,
    stdout: result.stdout ?? Buffer.alloc(0),
    stderr: result.stderr === undefined ? '' : Buffer.from(result.stderr).toString('utf8'),
  };
}

function parseJsonOutput(bytes: Buffer): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(bytes.toString('utf8'));
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function cliFailureText(outcome: CliOutcome): string {
  const parsed = parseJsonOutput(outcome.stdout);
  if (parsed !== null) {
    if (Array.isArray(parsed.findings)) {
      const findings = parsed.findings as Array<Record<string, unknown>>;
      return findings.slice(0, 6).map((f) => String(f.code ?? '?') + '@' + String(f.field ?? '?') + ': ' + String(f.message ?? '')).join(' | ');
    }
    if (isRecord(parsed.error)) return String(parsed.error.code ?? '?') + ': ' + String(parsed.error.message ?? '');
  }
  return outcome.stderr.trim().slice(0, 400) || 'exit ' + String(outcome.status);
}

function dispatchPromptBytes(task: TaskData): Buffer {
  const outcome = runAcceptedCli([ENTRY_CLI, 'dispatch', '--task=' + task.spec.taskPath]);
  if (outcome.status !== 0) throw new EvalHarnessError('DISPATCH_FAILED', 'accepted flow dispatch failed for ' + task.spec.label + ': ' + cliFailureText(outcome));
  if (outcome.stdout.length === 0) throw new EvalHarnessError('DISPATCH_FAILED', 'accepted flow dispatch produced an empty prompt for ' + task.spec.label);
  return outcome.stdout;
}

function ensureContract(arm: EvalArmSpec, task: TaskData): Buffer {
  const contractPath = arm.contractPath as string;
  const args = [
    EXEC_CONTRACT_TOOL,
    existsSync(contractPath) ? 'check' : 'compile',
    '--task=' + task.spec.taskPath,
    '--book=' + task.spec.bookPath,
    '--runtime=' + arm.runtimePath,
  ];
  if (existsSync(contractPath)) args.push('--contract=' + contractPath);
  else args.push('--out=' + contractPath);
  args.push('--json');
  const outcome = runAcceptedCli(args);
  const parsed = parseJsonOutput(outcome.stdout);
  if (outcome.status !== 0 || parsed === null || parsed.ok !== true) {
    throw new EvalHarnessError(existsSync(contractPath) ? 'CONTRACT_CHECK_FAILED' : 'CONTRACT_COMPILE_FAILED', 'accepted exec-contract ' + (existsSync(contractPath) ? 'check' : 'compile') + ' rejected arm ' + arm.key + ': ' + cliFailureText(outcome));
  }
  return readRegularFileBytes(contractPath, 'CONTRACT_READ_FAILED', 'exec contract');
}

function roleForTask(task: TaskData['task']): string {
  return task.role;
}

function ensureView(arm: EvalArmSpec, task: TaskData): Buffer {
  const contractPath = arm.contractPath as string;
  const viewPath = arm.viewPath as string;
  const role = roleForTask(task.task);
  const exists = existsSync(viewPath);
  const args = [ROLE_VIEW_TOOL, exists ? 'check' : 'compile', '--contract=' + contractPath, '--role=' + role];
  if (exists) args.push('--view=' + viewPath);
  else args.push('--out=' + viewPath);
  args.push('--json');
  const outcome = runAcceptedCli(args);
  const parsed = parseJsonOutput(outcome.stdout);
  if (outcome.status !== 0 || parsed === null || parsed.ok !== true) {
    throw new EvalHarnessError(exists ? 'VIEW_CHECK_FAILED' : 'VIEW_COMPILE_FAILED', 'accepted role-view ' + (exists ? 'check' : 'compile') + ' rejected arm ' + arm.key + ': ' + cliFailureText(outcome));
  }
  return readRegularFileBytes(viewPath, 'VIEW_READ_FAILED', 'role view');
}

export interface PrepareResult {
  manifestPath: string;
  manifestSha256: string;
  manifest: EvalPreparedManifest;
  outcomes: Array<{ key: string; clone: 'created' | 'verified'; runtime: 'created' | 'verified'; prompt: 'created' | 'verified'; promptBytes: number; promptSha256: string }>;
}

export interface PreparedArmEntry {
  key: string;
  taskLabel: string;
  kind: 'FULL_DISPATCH' | 'ROLE_VIEW';
  clonePath: string;
  cloneRealPath: string;
  cloneHead: string;
  dispatchId: string;
  workdir: string;
  baseline: string;
  approvalRef: string;
  runtimePath: string;
  runtimeSha256: string;
  runtimeBytes: number;
  promptPath: string;
  promptSha256: string;
  promptBytes: number;
  contractPath: string | null;
  contractSha256: string | null;
  contractBytes: number | null;
  viewPath: string | null;
  viewSha256: string | null;
  viewBytes: number | null;
  roleGuidancePresent: boolean | null;
}

export interface PreparedTaskEntry {
  label: string;
  taskPath: string;
  taskSha256: string;
  bookPath: string;
  bookSha256: string;
}

export interface EvalPreparedManifest {
  schemaVersion: 1;
  kind: typeof EVAL_PREPARED_MANIFEST_KIND;
  configPath: string;
  configSha256: string;
  sourceRepo: string;
  evalSourceBase: string;
  approvalRef: string;
  tasks: PreparedTaskEntry[];
  arms: PreparedArmEntry[];
  order: string[];
  frozenFiles: Array<{ label: string; path: string; sha256: string }>;
  permissions: string[];
  executor: { command: string; args: string[]; timeoutMs: number; envKeys: string[] };
  cloneMustNotContain: string[];
  runEvidenceRoot: string;
  captureRoot: string;
  isolationRoot: string;
  resultsPath: string;
  runLabel: string;
  proxy: EvalHarnessConfig['proxy'];
}

function validateForPrepare(config: EvalHarnessConfig, tasks: ReadonlyMap<string, TaskData>): void {
  const keys = new Set(config.arms.map((arm) => arm.key));
  for (const arm of config.arms) {
    labelForArm(config, arm.key);
    if (arm.kind === 'ROLE_VIEW' && (arm.contractPath === null || arm.viewPath === null)) {
      throw new EvalHarnessError('CONFIG_INVALID', 'ROLE_VIEW arm ' + arm.key + ' must declare contractPath and viewPath');
    }
    if (!tasks.has(arm.taskLabel)) throw new EvalHarnessError('CONFIG_INVALID', 'arm ' + arm.key + ' references unknown task ' + arm.taskLabel);
  }
  for (const key of config.runOrder) if (!keys.has(key)) throw new EvalHarnessError('CONFIG_INVALID', 'runOrder references unknown arm ' + key);
}

export async function prepareEvalMatrix(loaded: LoadedConfig): Promise<PrepareResult> {
  const config = loaded.config;
  const tasks = loadTaskData(config);
  validateForPrepare(config, tasks);
  verifySourceIdentity(config, tasks);
  const preparedArms: PreparedArmEntry[] = [];
  const outcomes: PrepareResult['outcomes'] = [];
  for (const arm of config.arms) {
    const task = tasks.get(arm.taskLabel) as TaskData;
    const clone = createOrVerifyClone(config, arm);
    const runtimeBytes = runtimeBufferFor(config, arm, task.task, clone.cloneRealPath);
    const runtimeOutcome = writeExclusiveOrVerify(arm.runtimePath, runtimeBytes, 'runtime');
    let promptBytes: Buffer;
    let contractSha256: string | null = null;
    let contractBytes: number | null = null;
    let viewSha256: string | null = null;
    let viewBytes: number | null = null;
    let roleGuidancePresent: boolean | null = null;
    if (arm.kind === 'FULL_DISPATCH') {
      promptBytes = dispatchPromptBytes(task);
    } else {
      mkdirSync(dirname(arm.contractPath as string), { recursive: true });
      mkdirSync(dirname(arm.viewPath as string), { recursive: true });
      const contract = ensureContract(arm, task);
      contractSha256 = sha256Hex(contract);
      contractBytes = contract.length;
      const view = ensureView(arm, task);
      viewSha256 = sha256Hex(view);
      viewBytes = view.length;
      roleGuidancePresent = view.toString('utf8').includes('roleGuidance');
      promptBytes = view;
    }
    const promptOutcome = writeExclusiveOrVerify(arm.promptPath, promptBytes, 'prompt');
    const promptSha256 = sha256Hex(promptBytes);
    preparedArms.push({
      key: arm.key,
      taskLabel: arm.taskLabel,
      kind: arm.kind,
      clonePath: arm.clonePath,
      cloneRealPath: clone.cloneRealPath,
      cloneHead: clone.head,
      dispatchId: arm.dispatchId,
      workdir: clone.cloneRealPath,
      baseline: config.evalSourceBase,
      approvalRef: config.approvalRef,
      runtimePath: arm.runtimePath,
      runtimeSha256: sha256Hex(runtimeBytes),
      runtimeBytes: runtimeBytes.length,
      promptPath: arm.promptPath,
      promptSha256,
      promptBytes: promptBytes.length,
      contractPath: arm.contractPath,
      contractSha256,
      contractBytes,
      viewPath: arm.viewPath,
      viewSha256,
      viewBytes,
      roleGuidancePresent,
    });
    outcomes.push({
      key: arm.key,
      clone: clone.outcome,
      runtime: runtimeOutcome,
      prompt: promptOutcome,
      promptBytes: promptBytes.length,
      promptSha256,
    });
  }
  const manifest: EvalPreparedManifest = {
    schemaVersion: 1,
    kind: EVAL_PREPARED_MANIFEST_KIND,
    configPath: loaded.configPathAbs,
    configSha256: loaded.configSha256,
    sourceRepo: config.sourceRepo,
    evalSourceBase: config.evalSourceBase,
    approvalRef: config.approvalRef,
    tasks: config.tasks.map((task) => ({ label: task.label, taskPath: task.taskPath, taskSha256: task.taskSha256, bookPath: task.bookPath, bookSha256: task.bookSha256 })),
    arms: preparedArms,
    order: [...config.runOrder],
    frozenFiles: config.frozenFiles.map((file) => ({ ...file })),
    permissions: [...config.permissions],
    executor: { command: config.executor.command, args: [...config.executor.args], timeoutMs: config.executor.timeoutMs, envKeys: Object.keys(config.executor.env).sort() },
    cloneMustNotContain: [...config.cloneMustNotContain],
    runEvidenceRoot: config.runEvidenceRoot,
    captureRoot: config.captureRoot,
    isolationRoot: config.isolationRoot,
    resultsPath: config.resultsPath,
    runLabel: config.runLabel,
    proxy: { ...config.proxy, rates: { ...config.proxy.rates } },
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  writeExclusiveOrVerify(config.preparedManifestPath, manifestBytes, 'prepared manifest');
  return { manifestPath: config.preparedManifestPath, manifestSha256: sha256Hex(manifestBytes), manifest, outcomes };
}

// ---------------------------------------------------------------------------
// Prepared manifest verification (all hashes before any invocation)
// ---------------------------------------------------------------------------

function deepEqualJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function verifyPreparedManifest(loaded: LoadedConfig, manifest: EvalPreparedManifest): Map<string, TaskData> {
  const config = loaded.config;
  if (!isRecord(manifest) || manifest.schemaVersion !== 1 || manifest.kind !== EVAL_PREPARED_MANIFEST_KIND) {
    throw new EvalHarnessError('MANIFEST_INVALID', 'prepared manifest has an unexpected schema/kind');
  }
  if (manifest.configPath !== loaded.configPathAbs || manifest.configSha256 !== loaded.configSha256) {
    throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest was not produced from the exact current config bytes/path (config drift)');
  }
  if (manifest.evalSourceBase !== config.evalSourceBase || manifest.approvalRef !== config.approvalRef || manifest.sourceRepo !== config.sourceRepo) {
    throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest base/approvalRef/sourceRepo differ from config');
  }
  if (!deepEqualJson(manifest.order, config.runOrder)) throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest run order differs from config');
  if (!deepEqualJson(manifest.tasks, config.tasks.map((task) => ({ label: task.label, taskPath: task.taskPath, taskSha256: task.taskSha256, bookPath: task.bookPath, bookSha256: task.bookSha256 })))) {
    throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest tasks differ from config');
  }
  if (!deepEqualJson(manifest.frozenFiles, config.frozenFiles)) throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest frozenFiles differ from config');
  if (!deepEqualJson(manifest.permissions, config.permissions)) throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest permissions differ from config');
  if (!deepEqualJson(manifest.cloneMustNotContain, config.cloneMustNotContain)) throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest cloneMustNotContain differs from config');
  if (manifest.runEvidenceRoot !== config.runEvidenceRoot || manifest.captureRoot !== config.captureRoot || manifest.isolationRoot !== config.isolationRoot || manifest.resultsPath !== config.resultsPath || manifest.runLabel !== config.runLabel) {
    throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest run paths/label differ from config');
  }
  if (!deepEqualJson(manifest.executor, { command: config.executor.command, args: config.executor.args, timeoutMs: config.executor.timeoutMs, envKeys: Object.keys(config.executor.env).sort() })) {
    throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest executor differs from config');
  }
  if (!deepEqualJson(manifest.proxy, config.proxy)) throw new EvalHarnessError('MANIFEST_CONFIG_MISMATCH', 'prepared manifest proxy differs from config');

  verifyFrozenFiles(config);
  const tasks = loadTaskData(config);
  validateForPrepare(config, tasks);
  if (!Array.isArray(manifest.arms) || manifest.arms.length !== config.arms.length) throw new EvalHarnessError('MANIFEST_INVALID', 'prepared manifest arms are incomplete');
  const tasksByLabel = new Map(config.tasks.map((task) => [task.label, task]));
  for (let index = 0; index < config.arms.length; index += 1) {
    const arm = config.arms[index] as EvalArmSpec;
    const entry = manifest.arms[index] as PreparedArmEntry;
    if (!isRecord(entry) || entry.key !== arm.key || entry.taskLabel !== arm.taskLabel || entry.kind !== arm.kind || entry.clonePath !== arm.clonePath || entry.dispatchId !== arm.dispatchId || entry.baseline !== config.evalSourceBase || entry.approvalRef !== config.approvalRef) {
      throw new EvalHarnessError('MANIFEST_INVALID', 'prepared manifest arm entry disagrees with config for ' + arm.key);
    }
    const task = tasks.get(arm.taskLabel) as TaskData;
    const specTask = tasksByLabel.get(arm.taskLabel) as EvalTaskSpec;
    void specTask;
    const clone = verifyCloneState(config, arm.clonePath);
    if (clone.cloneRealPath !== entry.cloneRealPath || clone.head !== entry.cloneHead) {
      throw new EvalHarnessError('CLONE_DRIFT', 'clone realpath/HEAD changed after prepare for ' + arm.key);
    }
    const runtimeBytes = readRegularFileBytes(arm.runtimePath, 'RUNTIME_DRIFT', 'runtime ' + arm.key);
    if (sha256Hex(runtimeBytes) !== entry.runtimeSha256) throw new EvalHarnessError('RUNTIME_DRIFT', 'runtime bytes do not match the frozen sha256 for ' + arm.key);
    if (runtimeBytes.length !== entry.runtimeBytes) throw new EvalHarnessError('RUNTIME_DRIFT', 'runtime byte length mismatch for ' + arm.key);
    const expectedRuntime = runtimeBufferFor(config, arm, task.task, clone.cloneRealPath);
    if (!runtimeBytes.equals(expectedRuntime)) throw new EvalHarnessError('RUNTIME_DRIFT', 'runtime bytes drifted from the frozen expected runtime for ' + arm.key);
    let runtimeParsed: unknown;
    try { runtimeParsed = JSON.parse(runtimeBytes.toString('utf8')); } catch { throw new EvalHarnessError('RUNTIME_DRIFT', 'runtime is not valid JSON for ' + arm.key); }
    if (!isRecord(runtimeParsed) || runtimeParsed.dispatchId !== arm.dispatchId || runtimeParsed.workdir !== clone.cloneRealPath || runtimeParsed.baseline !== config.evalSourceBase || !isRecord(runtimeParsed.budget) || runtimeParsed.budget.approvalRef !== config.approvalRef) {
      throw new EvalHarnessError('RUNTIME_DRIFT', 'runtime identity fields drifted for ' + arm.key);
    }
    const promptBytes = readRegularFileBytes(arm.promptPath, 'PROMPT_DRIFT', 'prompt ' + arm.key);
    if (sha256Hex(promptBytes) !== entry.promptSha256) throw new EvalHarnessError('PROMPT_DRIFT', 'prompt bytes do not match the frozen sha256 for ' + arm.key);
    if (promptBytes.length !== entry.promptBytes) throw new EvalHarnessError('PROMPT_DRIFT', 'prompt byte length mismatch for ' + arm.key);
    if (arm.kind === 'ROLE_VIEW') {
      const contractPath = arm.contractPath as string;
      const viewPath = arm.viewPath as string;
      const contractBytes = readRegularFileBytes(contractPath, 'CONTRACT_DRIFT', 'contract ' + arm.key);
      if (sha256Hex(contractBytes) !== entry.contractSha256) throw new EvalHarnessError('CONTRACT_DRIFT', 'contract bytes do not match the frozen sha256 for ' + arm.key);
      if (contractBytes.length !== entry.contractBytes) throw new EvalHarnessError('CONTRACT_DRIFT', 'contract byte length mismatch for ' + arm.key);
      const viewBytes = readRegularFileBytes(viewPath, 'VIEW_DRIFT', 'view ' + arm.key);
      if (sha256Hex(viewBytes) !== entry.viewSha256) throw new EvalHarnessError('VIEW_DRIFT', 'view bytes do not match the frozen sha256 for ' + arm.key);
      if (viewBytes.length !== entry.viewBytes) throw new EvalHarnessError('VIEW_DRIFT', 'view byte length mismatch for ' + arm.key);
      if (!viewBytes.equals(promptBytes)) throw new EvalHarnessError('PROMPT_DRIFT', 'ROLE_VIEW prompt bytes are not the exact role view bytes for ' + arm.key);
      const role = roleForTask(task.task);
      const contractCheck = runAcceptedCli([EXEC_CONTRACT_TOOL, 'check', '--task=' + task.spec.taskPath, '--book=' + task.spec.bookPath, '--runtime=' + arm.runtimePath, '--contract=' + contractPath, '--json']);
      if (contractCheck.status !== 0) throw new EvalHarnessError('CONTRACT_DRIFT', 'accepted exec-contract check rejects stored contract for ' + arm.key + ': ' + cliFailureText(contractCheck));
      const viewCheck = runAcceptedCli([ROLE_VIEW_TOOL, 'check', '--contract=' + contractPath, '--role=' + role, '--view=' + viewPath, '--json']);
      if (viewCheck.status !== 0) throw new EvalHarnessError('VIEW_DRIFT', 'accepted role-view check rejects stored view for ' + arm.key + ': ' + cliFailureText(viewCheck));
    }
  }
  return tasks;
}

// ---------------------------------------------------------------------------
// Executor process observation
// ---------------------------------------------------------------------------

interface ExecOutcome {
  exitCode: number | null;
  signal: string | null;
  timedOut: boolean;
  spawnError: string | null;
  stdout: Buffer;
  stderr: Buffer;
  durationMs: number;
  pid: number | null;
  startedAt: string;
  endedAt: string;
}

function runExecutor(command: string, args: string[], cwd: string, env: Record<string, string>, promptBytes: Buffer, timeoutMs: number): Promise<ExecOutcome> {
  return new Promise((resolvePromise) => {
    const startedAt = isoNow();
    const startMs = Date.now();
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let settled = false;
    let timedOut = false;
    let spawnError: string | null = null;
    let timer: NodeJS.Timeout | null = null;
    let child: ReturnType<typeof spawn> | null = null;
    const finish = (code: number | null, signal: string | null): void => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      resolvePromise({
        exitCode: code,
        signal,
        timedOut,
        spawnError,
        stdout: Buffer.concat(stdoutChunks),
        stderr: Buffer.concat(stderrChunks),
        durationMs: Math.max(0, Date.now() - startMs),
        pid: child?.pid ?? null,
        startedAt,
        endedAt: isoNow(),
      });
    };
    try {
      child = spawn(command, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'], shell: false });
    } catch (error) {
      spawnError = errorMessage(error);
      finish(null, null);
      return;
    }
    if (child.pid === undefined) {
      spawnError = spawnError ?? 'spawn did not return a pid';
    }
    child.stdout?.on('data', (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr?.on('data', (chunk: Buffer) => stderrChunks.push(chunk));
    child.stdin?.on('error', () => { /* executor may close stdin early; not an invocation failure by itself */ });
    child.on('error', (error) => {
      spawnError = spawnError ?? errorMessage(error);
    });
    child.on('close', (code, signal) => finish(code ?? null, signal ?? null));
    timer = setTimeout(() => {
      timedOut = true;
      try { child?.kill('SIGKILL'); } catch { /* already gone */ }
    }, timeoutMs);
    try {
      child.stdin?.end(promptBytes);
    } catch (error) {
      spawnError = spawnError ?? errorMessage(error);
    }
  });
}

// ---------------------------------------------------------------------------
// Evidence helpers
// ---------------------------------------------------------------------------

export interface VerifyOutcome {
  exitCode: number;
  json: Record<string, unknown> | null;
  stdout: string;
  stderr: string;
}

function defaultVerifyPack(packPath: string): VerifyOutcome {
  const result = spawnSync(process.execPath, [RUN_EVIDENCE_TOOL, 'verify', '--pack=' + packPath, '--json'], { cwd: TOOL_REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let parsed: Record<string, unknown> | null = null;
  try {
    const value: unknown = JSON.parse(result.stdout ?? '');
    if (isRecord(value)) parsed = value;
  } catch {
    parsed = null;
  }
  return {
    exitCode: result.status === null ? 1 : result.status,
    json: parsed,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

export interface MatrixRunDeps {
  seal?: typeof sealRunEvidence;
  verify?: (packPath: string) => VerifyOutcome;
  begin?: typeof beginRunEvidence;
}

export interface ArmEvidenceSummary {
  label: string;
  pack: string;
  manifestSha256: string | null;
  verificationStatus: string | null;
  classification: string | null;
  verifyExitCode: number | null;
  verifyOk: boolean | null;
  reasons: string[];
  verificationErrors: string[];
}

export interface ArmBudgetSummary {
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  armSettledU: number;
  armSettledRequests: number;
  armReserveCount: number;
}

export interface ArmRunResult {
  key: string;
  taskLabel: string;
  arm: 'FULL_DISPATCH' | 'ROLE_VIEW';
  status: string;
  errors: Array<{ code: string; message: string }>;
  startedAt: string | null;
  endedAt: string | null;
  durationMs: number;
  prompt: { path: string; bytes: number; sha256: string; roleGuidancePresent: boolean | null };
  executor: {
    command: string;
    args: string[];
    exitCode: number | null;
    signal: string | null;
    timedOut: boolean;
    spawnError: string | null;
    durationMs: number;
    stdoutBytes: number;
    stderrBytes: number;
    stdoutSha256: string;
    stderrSha256: string;
    stdoutPath: string | null;
    stderrPath: string | null;
  } | null;
  isolation: { home: string; dshHome: string; tmpDir: string; session: string } | null;
  runEvidence: ArmEvidenceSummary | null;
  budget: ArmBudgetSummary | null;
  metrics: ArmMetrics | null;
  proxyGlobalStop: string | null;
  repeatReads: { status: 'unknown'; value: null; reason: string };
  grader: { diff: null; status: 'not-run-by-harness'; note: string };
  localEstimateAuthority: 'local-estimate-not-official-bill';
}

export interface MatrixRunResult {
  schemaVersion: 1;
  kind: 'pf-eval-harness-run-result';
  runLabel: string;
  configPath: string;
  configSha256: string;
  manifestPath: string;
  manifestSha256: string;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  globalStop: { reason: string; detail: string | null; at: string } | null;
  arms: ArmRunResult[];
  ledger: { path: string; summary: Record<string, unknown> | null };
  localEstimateAuthority: 'local-estimate-not-official-bill';
  note: string;
}

const REPEAT_READ_REASON = 'executor session trace is a harness-level invocation observation without read events; duplicate reads stay unknown, never 0';
const GRADER_NOTE = 'diff/grade is filled by the external grader after invocation; the harness never runs the grader and never copies it into a clone, prompt or env';

function freshCaptureDir(config: EvalHarnessConfig, label: string): string {
  mkdirSync(config.captureRoot, { recursive: true });
  const captureDir = join(config.captureRoot, label);
  try {
    mkdirSync(captureDir);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new EvalHarnessError('EVIDENCE_DRIFT', 'capture directory already exists for label ' + label + ': ' + captureDir);
    }
    throw new EvalHarnessError('FILE_IO_ERROR', 'cannot create capture directory: ' + captureDir + ' (' + errorMessage(error) + ')');
  }
  return captureDir;
}

function freshIsolationDirs(config: EvalHarnessConfig, label: string): { home: string; dshHome: string; tmpDir: string } {
  mkdirSync(config.isolationRoot, { recursive: true });
  const base = join(config.isolationRoot, label);
  try {
    mkdirSync(base);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new EvalHarnessError('ISOLATION_NOT_FRESH', 'isolation directory already exists for label ' + label + ': ' + base);
    }
    throw new EvalHarnessError('ISOLATION_NOT_FRESH', 'cannot create fresh isolation directory: ' + base + ' (' + errorMessage(error) + ')');
  }
  const home = join(base, 'home');
  const dshHome = join(base, 'dsh-home');
  const tmpDir = join(base, 'tmp');
  for (const dir of [home, dshHome, tmpDir]) mkdirSync(dir, { mode: 0o700 });
  return { home, dshHome, tmpDir };
}

function ledgerStateRecord(state: { approvalRef: string; unit: string; totalCap: number; perRequestCap: number; spent: number; remaining: number; exceeded: boolean; events: number; active: unknown }): Record<string, unknown> {
  return {
    approvalRef: state.approvalRef,
    unit: state.unit,
    totalCap: state.totalCap,
    perRequestCap: state.perRequestCap,
    spent: state.spent,
    remaining: state.remaining,
    exceeded: state.exceeded,
    events: state.events,
    active: state.active,
  };
}

function buildCaptureMetadata(config: EvalHarnessConfig, outcome: ExecOutcome, metrics: ArmMetrics): Record<string, unknown> {
  const exitValid = outcome.exitCode !== null && Number.isSafeInteger(outcome.exitCode) && outcome.exitCode >= 0;
  const tokensKnown = metrics.forwarded > 0 && metrics.tokens.status === 'known' && metrics.tokens.input !== null && metrics.tokens.output !== null && metrics.tokens.cacheRead !== null && metrics.tokens.cacheWrite !== null;
  const usage = tokensKnown
    ? {
        tokens: {
          input: metrics.tokens.input as number,
          output: metrics.tokens.output as number,
          total: (metrics.tokens.input as number) + (metrics.tokens.output as number),
          cacheRead: metrics.tokens.cacheRead as number,
          cacheWrite: metrics.tokens.cacheWrite as number,
        },
        cacheAccounting: 'separate-from-input',
      }
    : null;
  return {
    exitCode: exitValid ? outcome.exitCode : null,
    completion: outcome.timedOut || outcome.spawnError !== null ? 'incomplete' : 'complete',
    outputComplete: !outcome.timedOut && outcome.spawnError === null,
    usage,
    tempWrites: [],
    tempAllowlist: [],
    toolPermissions: [...config.permissions],
    observation: {
      finalSource: 'stdout-observation',
      sessionTrace: 'harness-invocation-observation',
      nativeSessionTrace: null,
      usageSource: tokensKnown ? 'upstream-usage' : 'unknown',
      tempWritesNote: 'the harness observes workspace writes via git scope; executor temporary files stay in the per-arm isolated TMPDIR and are not mapped to repository-relative temp paths',
    },
  };
}

function notRunArmResult(config: EvalHarnessConfig, entry: PreparedArmEntry, reason: string, detail: string | null): ArmRunResult {
  return {
    key: entry.key,
    taskLabel: entry.taskLabel,
    arm: entry.kind,
    status: 'not_run_global_stop',
    errors: [{ code: 'GLOBAL_STOP', message: detail === null ? reason : reason + ': ' + detail }],
    startedAt: null,
    endedAt: null,
    durationMs: 0,
    prompt: { path: entry.promptPath, bytes: entry.promptBytes, sha256: entry.promptSha256, roleGuidancePresent: entry.roleGuidancePresent },
    executor: null,
    isolation: null,
    runEvidence: null,
    budget: null,
    metrics: null,
    proxyGlobalStop: null,
    repeatReads: { status: 'unknown', value: null, reason: REPEAT_READ_REASON },
    grader: { diff: null, status: 'not-run-by-harness', note: GRADER_NOTE },
    localEstimateAuthority: 'local-estimate-not-official-bill',
  };
  void config;
}

export async function runEvalMatrix(loaded: LoadedConfig, deps: MatrixRunDeps = {}): Promise<MatrixRunResult> {
  const config = loaded.config;
  const manifestBytes = readRegularFileBytes(config.preparedManifestPath, 'MANIFEST_READ_FAILED', 'prepared manifest');
  let manifestParsed: unknown;
  try {
    manifestParsed = JSON.parse(manifestBytes.toString('utf8'));
  } catch (error) {
    throw new EvalHarnessError('MANIFEST_INVALID', 'prepared manifest is not valid JSON (' + errorMessage(error) + ')');
  }
  const manifest = manifestParsed as EvalPreparedManifest;
  const manifestSha256 = sha256Hex(manifestBytes);
  const tasks = verifyPreparedManifest(loaded, manifest);

  // All preflight checks passed; check run-specific absence invariants before side effects.
  if (existsSync(config.resultsPath)) throw new EvalHarnessError('RESULTS_EXISTS', 'refusing to overwrite an existing results file: ' + config.resultsPath);
  if (existsSync(config.proxy.ledgerPath)) throw new EvalHarnessError('LEDGER_EXISTS', 'refusing to reuse or overwrite an existing ledger: ' + config.proxy.ledgerPath);
  for (const arm of config.arms) labelForArm(config, arm.key);

  const sealFn = deps.seal ?? sealRunEvidence;
  const verifyFn = deps.verify ?? defaultVerifyPack;
  const beginFn = deps.begin ?? beginRunEvidence;
  const startedAt = isoNow();
  const startedMs = Date.now();
  initEvalLedger(config.proxy);
  let globalStop: MatrixRunResult['globalStop'] = null;
  const stop = (reason: string, detail: string | null): void => {
    if (globalStop === null) globalStop = { reason, detail, at: isoNow() };
  };
  const armResults: ArmRunResult[] = [];
  const currentStop = (): MatrixRunResult['globalStop'] => globalStop;

  for (const armKey of config.runOrder) {
    const entry = manifest.arms.find((item) => item.key === armKey) as PreparedArmEntry;
    const armSpec = config.arms.find((item) => item.key === armKey) as EvalArmSpec;
    const stoppedBefore = currentStop();
    if (stoppedBefore !== null) {
      armResults.push(notRunArmResult(config, entry, stoppedBefore.reason, stoppedBefore.detail));
      continue;
    }
    const task = tasks.get(armSpec.taskLabel) as TaskData;
    const basePrompt = { path: entry.promptPath, bytes: entry.promptBytes, sha256: entry.promptSha256, roleGuidancePresent: entry.roleGuidancePresent };
    const emptyResult = (): ArmRunResult => ({
      key: entry.key,
      taskLabel: entry.taskLabel,
      arm: entry.kind,
      status: 'evidence_failed',
      errors: [],
      startedAt: null,
      endedAt: null,
      durationMs: 0,
      prompt: basePrompt,
      executor: null,
      isolation: null,
      runEvidence: null,
      budget: null,
      metrics: null,
      proxyGlobalStop: null,
      repeatReads: { status: 'unknown', value: null, reason: REPEAT_READ_REASON },
      grader: { diff: null, status: 'not-run-by-harness', note: GRADER_NOTE },
      localEstimateAuthority: 'local-estimate-not-official-bill',
    });
    let result = emptyResult();

    // Ledger pre-state before this arm.
    let preLedger;
    try {
      preLedger = readLedgerReplay(config.proxy.ledgerPath);
    } catch (error) {
      result.errors.push({ code: 'LEDGER_INVALID', message: errorMessage(error) });
      result.status = 'evidence_failed';
      armResults.push(result);
      stop('evidence_integrity_failure', 'ledger invalid before arm ' + armKey + ': ' + errorMessage(error));
      continue;
    }
    if (preLedger.state.active !== null) {
      result.errors.push({ code: 'ACTIVE_RESERVATION_EXISTS', message: 'ledger already has an unsettled active reservation before ' + armKey });
      result.status = 'evidence_failed';
      armResults.push(result);
      stop('active_reservation_exists', 'unsettled active reservation before arm ' + armKey);
      continue;
    }
    if (preLedger.state.exceeded || preLedger.state.remaining < config.proxy.perRequestCap) {
      result.errors.push({ code: 'GLOBAL_CAP_EXHAUSTED', message: 'global budget cannot reserve the next per-request cap before ' + armKey });
      result.status = 'not_run_global_stop';
      armResults.push(result);
      stop('global_cap_exhausted', 'remaining=' + String(preLedger.state.remaining) + ' < perRequestCap=' + String(config.proxy.perRequestCap));
      continue;
    }

    // Re-verify the arm's clone + prompt hash right before invocation (no begin/spawn on drift).
    try {
      const cloneCheck = verifyCloneState(config, entry.clonePath);
      if (cloneCheck.cloneRealPath !== entry.cloneRealPath) throw new EvalHarnessError('CLONE_DRIFT', 'clone realpath changed before arm ' + armKey);
      readRegularFileBytes(entry.promptPath, 'PROMPT_DRIFT', 'prompt ' + armKey, entry.promptSha256);
    } catch (error) {
      result.errors.push({ code: error instanceof EvalHarnessError ? error.code : 'PREFLIGHT_DRIFT', message: errorMessage(error) });
      result.status = 'preflight_drift';
      armResults.push(result);
      stop('evidence_integrity_failure', 'preflight drift before arm ' + armKey + ': ' + errorMessage(error));
      continue;
    }

    const armStartedAt = isoNow();
    const armStartedMs = Date.now();
    result.startedAt = armStartedAt;
    const label = labelForArm(config, armKey);
    const pack = join(config.runEvidenceRoot, label);
    const session = 'session-' + armKey + '-' + randomUUID();
    let begunPack = false;
    try {
      beginFn({
        root: config.runEvidenceRoot,
        label,
        workspace: entry.cloneRealPath,
        taskPath: task.spec.taskPath,
        baseline: config.evalSourceBase,
        session,
        expectedTaskSha256: task.spec.taskSha256,
      });
      begunPack = true;
    } catch (error) {
      result.errors.push({ code: error instanceof EvalHarnessError ? error.code : errorMessage(error), message: 'run-evidence begin failed: ' + errorMessage(error) });
      result.status = 'evidence_failed';
      result.durationMs = Math.max(0, Date.now() - armStartedMs);
      result.endedAt = isoNow();
      armResults.push(result);
      stop('evidence_integrity_failure', 'run-evidence begin failed for ' + armKey + ': ' + errorMessage(error));
      continue;
    }

    let proxy: MeterProxyHandle | null = null;
    let captureDir: string | null = null;
    let isolation: { home: string; dshHome: string; tmpDir: string } | null = null;
    let execOutcome: ExecOutcome | null = null;
    let sealedSummary: ReturnType<typeof sealRunEvidence> | null = null;
    let verifyOutcome: VerifyOutcome | null = null;
    let proxyStop: string | null = null;
    let metrics: ArmMetrics | null = null;
    let budgetBefore: Record<string, unknown> | null = ledgerStateRecord(preLedger.state);
    let budgetAfter: Record<string, unknown> | null = null;
    let armAccounting = { settledU: 0, settleCount: 0, reserveCount: 0 };

    try {
      captureDir = freshCaptureDir(config, label);
      isolation = freshIsolationDirs(config, label);
      result.isolation = { ...isolation, session };
      const ledgerBeforeBytes = readFileSync(config.proxy.ledgerPath);
      writeFileSync(join(captureDir, 'budget-before'), ledgerBeforeBytes, { flag: 'wx', mode: 0o600 });

      proxy = await startMeterProxy({ config, arm: armKey, manageLedger: false });
      const env = substituteExecutorEnv(config.executor.env, {
        proxyBaseUrl: proxy.baseUrl,
        proxyRequestUrl: proxy.requestUrl,
        home: isolation.home,
        dshHome: isolation.dshHome,
        tmpDir: isolation.tmpDir,
      });
      env.HOME = isolation.home;
      env.DSH_HOME = isolation.dshHome;
      env.TMPDIR = isolation.tmpDir;
      const promptBytes = readRegularFileBytes(entry.promptPath, 'PROMPT_DRIFT', 'prompt ' + armKey, entry.promptSha256);
      execOutcome = await runExecutor(config.executor.command, config.executor.args, entry.cloneRealPath, env, promptBytes, config.executor.timeoutMs);
      await proxy.close();
      proxyStop = proxy.getGlobalStop()?.reason ?? null;
      const ledgerAfterBytes = readFileSync(config.proxy.ledgerPath);
      writeFileSync(join(captureDir, 'budget-after'), ledgerAfterBytes, { flag: 'wx', mode: 0o600 });

      const records: RawMeterRecord[] = listArmMeterRecords(config.proxy.recordsDir, armKey);
      metrics = aggregateArmRecords(records);
      const afterReplay = readLedgerReplay(config.proxy.ledgerPath);
      budgetAfter = ledgerStateRecord(afterReplay.state);
      armAccounting = armAccountingFromEvents(afterReplay.events, armKey);

      // Raw seven-role capture (write-once files).
      const requestSnapshot = Buffer.from(JSON.stringify({
        schemaVersion: 1,
        kind: 'pf-eval-harness-request',
        argv: [config.executor.command, ...config.executor.args],
        cwd: entry.cloneRealPath,
        promptSha256: entry.promptSha256,
        promptBytes: promptBytes.length,
        stdinBase64: promptBytes.toString('base64'),
      }, null, 2) + '\n', 'utf8');
      const trace = Buffer.from(JSON.stringify({
        schemaVersion: 1,
        kind: 'harness-invocation-observation',
        arm: armKey,
        label,
        session,
        argv: [config.executor.command, ...config.executor.args],
        cwd: entry.cloneRealPath,
        envKeys: ['HOME', 'DSH_HOME', 'TMPDIR', ...Object.keys(config.executor.env)].sort(),
        isolation,
        promptBytes: promptBytes.length,
        promptSha256: entry.promptSha256,
        pid: execOutcome.pid,
        startedAt: execOutcome.startedAt,
        endedAt: execOutcome.endedAt,
        durationMs: execOutcome.durationMs,
        exitCode: execOutcome.exitCode,
        signal: execOutcome.signal,
        timedOut: execOutcome.timedOut,
        spawnError: execOutcome.spawnError,
        stdoutBytes: execOutcome.stdout.length,
        stdoutSha256: sha256Hex(execOutcome.stdout),
        stderrBytes: execOutcome.stderr.length,
        stderrSha256: sha256Hex(execOutcome.stderr),
        nativeSessionTrace: { status: 'missing', reason: 'external executor protocol has no native session trace channel; no model trace is invented' },
        proxyGlobalStop: proxyStop,
      }, null, 2) + '\n', 'utf8');
      writeFileSync(join(captureDir, 'request'), requestSnapshot, { flag: 'wx', mode: 0o600 });
      writeFileSync(join(captureDir, 'stdout'), execOutcome.stdout, { flag: 'wx', mode: 0o600 });
      writeFileSync(join(captureDir, 'stderr'), execOutcome.stderr, { flag: 'wx', mode: 0o600 });
      writeFileSync(join(captureDir, 'final'), execOutcome.stdout, { flag: 'wx', mode: 0o600 });
      writeFileSync(join(captureDir, 'session-trace'), trace, { flag: 'wx', mode: 0o600 });
      writeFileSync(join(captureDir, 'capture.json'), JSON.stringify(buildCaptureMetadata(config, execOutcome, metrics), null, 2) + '\n', { flag: 'wx', mode: 0o600 });

      result.executor = {
        command: config.executor.command,
        args: [...config.executor.args],
        exitCode: execOutcome.exitCode,
        signal: execOutcome.signal,
        timedOut: execOutcome.timedOut,
        spawnError: execOutcome.spawnError,
        durationMs: execOutcome.durationMs,
        stdoutBytes: execOutcome.stdout.length,
        stderrBytes: execOutcome.stderr.length,
        stdoutSha256: sha256Hex(execOutcome.stdout),
        stderrSha256: sha256Hex(execOutcome.stderr),
        stdoutPath: join(captureDir, 'stdout'),
        stderrPath: join(captureDir, 'stderr'),
      };
      result.metrics = metrics;
      result.proxyGlobalStop = proxyStop;
      result.budget = {
        before: budgetBefore,
        after: budgetAfter,
        armSettledU: armAccounting.settledU,
        armSettledRequests: armAccounting.settleCount,
        armReserveCount: armAccounting.reserveCount,
      };

      sealedSummary = sealFn({ pack, capture: captureDir });
      if (sealedSummary.verification.status !== 'verified') {
        throw new EvalHarnessError('SEAL_FAILED', 'run-evidence seal verification is ' + sealedSummary.verification.status + ': ' + sealedSummary.verification.errors.join('; '));
      }
      verifyOutcome = verifyFn(pack);

      const verifyJson = verifyOutcome.json;
      const verificationStatus = verifyJson !== null && isRecord(verifyJson.verification) ? String(verifyJson.verification.status) : (verifyOutcome.exitCode === 0 ? 'unknown' : 'failed');
      const classification = verifyJson !== null ? String(verifyJson.classification ?? 'unknown') : null;
      const verifyReasons = verifyJson !== null && Array.isArray(verifyJson.reasons) ? (verifyJson.reasons as unknown[]).map(String) : [];
      const verificationErrors = verifyJson !== null && isRecord(verifyJson.verification) && Array.isArray(verifyJson.verification.errors) ? (verifyJson.verification.errors as unknown[]).map(String) : [];
      const verifyOk = verifyJson !== null ? verifyJson.ok === true : false;
      result.runEvidence = {
        label,
        pack,
        manifestSha256: verifyJson !== null ? String(verifyJson.manifestSha256 ?? sealedSummary.manifestSha256 ?? '') || null : sealedSummary.manifestSha256 ?? null,
        verificationStatus,
        classification,
        verifyExitCode: verifyOutcome.exitCode,
        verifyOk,
        reasons: verifyReasons,
        verificationErrors,
      };
      if (verificationStatus !== 'verified') {
        result.errors.push({ code: 'EVIDENCE_INTEGRITY_FAILED', message: 'independent verify did not report verification.status=verified for ' + armKey });
        result.status = 'evidence_failed';
        stop('evidence_integrity_failure', 'independent verify failed integrity for ' + armKey + ': ' + verificationErrors.join('; '));
      } else if (verifyOutcome.json === null || (verifyOutcome.exitCode !== 0 && classification !== 'unknown')) {
        result.errors.push({ code: 'VERIFY_FAILED', message: 'independent run-evidence verify did not exit 0/verified for ' + armKey });
        result.status = 'evidence_failed';
        stop('evidence_integrity_failure', 'independent verify unusable for ' + armKey + ': exit ' + String(verifyOutcome.exitCode));
      } else {
        // Status classification (arm-level outcomes; only listed conditions stop the matrix).
        const settleRejected = (metrics.localRejectReasons['arm_budget_truncated'] ?? 0) > 0;
        const armCapReached = armAccounting.settledU >= config.proxy.armSettledCapU || armAccounting.settleCount >= config.proxy.armRequestCap;
        if (proxyStop === 'provider_auth_failure' || proxyStop === 'provider_quota_failure' || proxyStop === 'global_cap_exhausted' || proxyStop === 'budget_settle_failure' || proxyStop === 'ledger_unreadable' || proxyStop === 'record_integrity_failure' || proxyStop === 'proxy_internal_error') {
          result.status = 'global_stopped';
          result.errors.push({ code: proxyStop.toUpperCase(), message: 'proxy recorded a global stop: ' + proxyStop });
          stop(proxyStop, 'arm ' + armKey + ' triggered global stop');
        } else if (settleRejected || armCapReached) {
          result.status = 'budget_truncated';
        } else if (execOutcome.timedOut) {
          result.status = 'executor_timeout';
          result.errors.push({ code: 'EXECUTOR_TIMEOUT', message: 'executor exceeded explicit executor.timeoutMs' });
        } else if (execOutcome.spawnError !== null) {
          result.status = 'executor_failed';
          result.errors.push({ code: 'EXECUTOR_SPAWN_ERROR', message: execOutcome.spawnError });
        } else if (execOutcome.exitCode !== 0) {
          result.status = 'executor_failed';
          result.errors.push({ code: 'EXECUTOR_EXIT_NONZERO', message: 'executor exited ' + String(execOutcome.exitCode) });
        } else if (metrics.forwarded === 0) {
          result.status = 'no_upstream_requests';
          result.errors.push({ code: 'NO_UPSTREAM_REQUESTS', message: 'executor exited 0 without any forwarded upstream request' });
        } else if (metrics.usageUnknownRequests > 0) {
          result.status = 'completed_metrics_unknown';
        } else if (classification === 'failure') {
          result.status = 'completed_evidence_failure';
        } else {
          result.status = 'completed';
        }
      }
    } catch (error) {
      const code = error instanceof EvalHarnessError ? error.code : 'ARM_EXECUTION_FAILED';
      result.errors.push({ code, message: errorMessage(error) });
      if (result.status !== 'evidence_failed') result.status = 'evidence_failed';
      stop('evidence_integrity_failure', 'arm ' + armKey + ' failed: ' + errorMessage(error));
      if (proxy !== null) {
        try { await proxy.close(); } catch { /* best effort */ }
      }
    } finally {
      if (proxy !== null) {
        const currentStop = proxy.getGlobalStop()?.reason ?? null;
        if (currentStop !== null) proxyStop = proxyStop ?? currentStop;
        try { await proxy.close(); } catch { /* already closed */ }
      }
    }

    // Post-arm ledger invariants (only if evidence was sealed for this arm).
    if (begunPack && sealedSummary !== null && result.runEvidence !== null) {
      try {
        const after = readLedgerReplay(config.proxy.ledgerPath);
        if (budgetAfter === null) budgetAfter = ledgerStateRecord(after.state);
        if (after.state.active !== null) {
          result.errors.push({ code: 'ACTIVE_RESERVATION_AFTER_ARM', message: 'ledger still has an active reservation after arm ' + armKey });
          stop('evidence_integrity_failure', 'active reservation remains after arm ' + armKey);
          if (result.status !== 'global_stopped') result.status = 'evidence_failed';
        }
        if (after.state.exceeded) {
          result.errors.push({ code: 'GLOBAL_CAP_EXCEEDED', message: 'ledger became exceeded after arm ' + armKey });
          stop('global_cap_exhausted', 'ledger exceeded after arm ' + armKey);
          if (result.status === 'completed' || result.status === 'completed_metrics_unknown') result.status = 'global_stopped';
        }
      } catch (error) {
        result.errors.push({ code: 'LEDGER_INVALID', message: errorMessage(error) });
        result.status = 'evidence_failed';
        stop('evidence_integrity_failure', 'ledger replay failed after arm ' + armKey + ': ' + errorMessage(error));
      }
    }
    if (result.budget === null && metrics !== null) {
      result.budget = { before: budgetBefore, after: budgetAfter, armSettledU: armAccounting.settledU, armSettledRequests: armAccounting.settleCount, armReserveCount: armAccounting.reserveCount };
    }
    result.durationMs = Math.max(0, Date.now() - armStartedMs);
    result.endedAt = isoNow();
    armResults.push(result);
  }

  let finalSummary: Record<string, unknown> | null = null;
  try {
    finalSummary = ledgerStateRecord(readLedgerReplay(config.proxy.ledgerPath).state);
  } catch {
    finalSummary = null;
  }
  const endedAt = isoNow();
  const runResult: MatrixRunResult = {
    schemaVersion: 1,
    kind: 'pf-eval-harness-run-result',
    runLabel: config.runLabel,
    configPath: loaded.configPathAbs,
    configSha256: loaded.configSha256,
    manifestPath: config.preparedManifestPath,
    manifestSha256,
    startedAt,
    endedAt,
    durationMs: Math.max(0, Date.now() - startedMs),
    globalStop,
    arms: armResults,
    ledger: { path: config.proxy.ledgerPath, summary: finalSummary },
    localEstimateAuthority: 'local-estimate-not-official-bill',
    note: 'offline evaluation harness run only; local conservative estimates are not official bills; real D2 calls need separate approval under the preregistration',
  };
  mkdirSync(dirname(config.resultsPath), { recursive: true });
  try {
    writeFileSync(config.resultsPath, JSON.stringify(runResult, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new EvalHarnessError('RESULTS_EXISTS', 'results file appeared before write: ' + config.resultsPath);
    throw new EvalHarnessError('RESULTS_WRITE_FAILED', 'cannot write results file: ' + config.resultsPath + ' (' + errorMessage(error) + ')');
  }
  return runResult;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

const USAGE = [
  'usage:',
  '  node src/tools/eval-matrix.ts prepare --config=<config.json> [--json]',
  '  node src/tools/eval-matrix.ts run --config=<config.json> [--manifest=<prepared.json>] [--json]',
  '  node src/tools/eval-matrix.ts --help',
  '',
  'prepare: creates/verifies the 8 fixed clean clones, builds each arm runtime, generates all 8',
  '         prompts through the accepted dispatch/exec-contract/role-view CLIs, writes a prepared',
  '         manifest with every byte length + sha256. No executor is started.',
  'run:     re-verifies every frozen file/clone/runtime/prompt/model-tool hash (any drift exits 2',
  '         before any begin or spawn), then runs the explicit runOrder with per-arm isolated',
  '         HOME/DSH_HOME/TMPDIR, fresh run-evidence label, loopback metering proxy, seal + verify.',
  '',
  'All caps, rates, upstream URL, model, approvalRef, paths and executor command come from the',
  'explicit frozen config; there are no defaults and no real provider is built in.',
  'exit codes: 0 success (or run finished with only arm-level failures); 1 run ended with a global stop;',
  '            2 argument/config/IO/drift error (JSON error with --json, no stack).',
].join('\n');

function parseCli(argv: string[]): { help: boolean; command: 'prepare' | 'run'; configPath: string; manifestPath: string | null; json: boolean } {
  if (argv.length === 0) throw new EvalHarnessError('USAGE', 'missing command; ' + USAGE);
  if (argv.includes('--help') || argv.includes('-h') || argv[0] === 'help') return { help: true, command: 'prepare', configPath: '', manifestPath: null, json: false };
  const command = argv[0];
  if (command !== 'prepare' && command !== 'run') throw new EvalHarnessError('USAGE', 'unknown command ' + JSON.stringify(command) + '; ' + USAGE);
  let configPath = '';
  let manifestPath: string | null = null;
  let json = false;
  for (let index = 1; index < argv.length; index += 1) {
    const arg = argv[index] as string;
    if (arg === '--json') {
      if (json) throw new EvalHarnessError('USAGE', 'duplicate option --json');
      json = true;
      continue;
    }
    if (!arg.startsWith('--') || !arg.includes('=')) throw new EvalHarnessError('USAGE', 'unknown or malformed argument ' + JSON.stringify(arg) + '; ' + USAGE);
    const body = arg.slice(2);
    const eq = body.indexOf('=');
    const name = body.slice(0, eq);
    const value = body.slice(eq + 1);
    if (value === '') throw new EvalHarnessError('USAGE', 'option --' + name + ' requires a non-empty value');
    if (name === 'config') {
      if (configPath !== '') throw new EvalHarnessError('USAGE', 'duplicate option --config');
      configPath = value;
    } else if (name === 'manifest' && command === 'run') {
      if (manifestPath !== null) throw new EvalHarnessError('USAGE', 'duplicate option --manifest');
      manifestPath = value;
    } else {
      throw new EvalHarnessError('USAGE', 'unknown option --' + name + '; ' + USAGE);
    }
  }
  if (configPath === '') throw new EvalHarnessError('USAGE', 'missing required option --config=<config.json>; ' + USAGE);
  return { help: false, command, configPath, manifestPath, json };
}

export async function runEvalMatrixCli(argv: string[]): Promise<number> {
  let json = argv.includes('--json');
  let command: string | null = argv[0] ?? null;
  try {
    const parsed = parseCli(argv);
    json = parsed.json;
    command = parsed.command;
    if (parsed.help) {
      process.stdout.write(USAGE + '\n');
      return 0;
    }
    const loaded = loadEvalHarnessConfig(parsed.configPath);
    if (parsed.command === 'prepare') {
      const result = await prepareEvalMatrix(loaded);
      process.stdout.write(JSON.stringify({
        schemaVersion: 1,
        ok: true,
        command: 'prepare',
        manifestPath: result.manifestPath,
        manifestSha256: result.manifestSha256,
        arms: result.outcomes,
      }) + '\n');
      void EVAL_HARNESS_CONFIG_KIND;
      return 0;
    }
    if (parsed.manifestPath !== null && resolve(parsed.manifestPath) !== loaded.config.preparedManifestPath) {
      throw new EvalHarnessError('USAGE', '--manifest must equal the explicit config.preparedManifestPath (' + loaded.config.preparedManifestPath + ')');
    }
    const result = await runEvalMatrix(loaded);
    process.stdout.write(JSON.stringify({ schemaVersion: 1, ok: result.globalStop === null, command: 'run', result }) + '\n');
    return result.globalStop === null ? 0 : 1;
  } catch (error) {
    const code = error instanceof EvalHarnessError ? error.code : 'UNEXPECTED_ERROR';
    const exitCode = error instanceof EvalHarnessError ? error.exitCode : 1;
    const message = errorMessage(error);
    if (json) process.stdout.write(JSON.stringify({ schemaVersion: 1, ok: false, command: 'eval-matrix', subcommand: command, error: { code, message } }) + '\n');
    else process.stderr.write('eval-matrix: ' + code + ': ' + message + '\n');
    return exitCode;
  }
}

function isEntryPoint(): boolean {
  const arg = process.argv[1];
  if (arg === undefined || arg === '') return false;
  try {
    return realpathSync(resolve(arg)) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  void runEvalMatrixCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}

// EvalPreparedArmEntry is an alias used by external tests/typing.
export type EvalPreparedArmEntry = PreparedArmEntry;
void evalError;

// Keep type-checked references for helpers that are part of the public surface.
void writeExclusiveOrVerify;
void EVAL_HARNESS_CONFIG_KIND;
