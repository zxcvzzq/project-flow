/**
 * `gate` command layer: read config, run steps in order with spawnSync, stop on
 * the first failure, write the report.
 *
 * The CLI maps exit codes:
 * - 0: every step passed;
 * - 1: a step failed (later steps are skipped);
 * - 2: config/directory/report read or write error, or usage error.
 *
 * Commands come from local config and are treated as trusted; no network, no
 * retries, no auto-repair.
 */

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { approvalDraftStatus, createApprovalDraft, readApprovalDraft } from '../core/approval-draft.ts';
import { writeFileAtomic } from '../core/atomic.ts';
import { withLock, LockError } from '../core/lock.ts';
import {
  DEFAULT_GATE_REPORT_RELATIVE,
  GateConfigError,
  gateIndexEntryHash,
  isGateOk,
  parseGateApproval,
  parseGateConfig,
  parseGateCredential,
  parseGateIndexEntry,
  reconcileFormalCases,
  serializeFormalJson,
  serializeGateIndexEntry,
  sha256Text,
  tailText,
  toPosixRelative,
  worktreeSnapshot,
} from '../core/gate.ts';
import {
  GateEnvironmentConfigError,
  buildGateEnvironment,
  checkEnvironmentExpectations,
  describeEnvironmentExpectationFailure,
  environmentDryRun,
  isEnvironmentPassed,
} from '../core/environment.ts';
import { STANDARD_RELATIVE_PATH } from '../core/standard.ts';
import { RUN_LOG_RELATIVE, createRunId, detectActor } from '../core/run-log.ts';
import { appendRunRecord, readRunRecords, RunLogInputError } from './run-log.ts';
import { VERSION } from '../version.ts';
import type {
  FormalCaseReconciliation,
  GateApproval,
  GateConfig,
  GateConfigStep,
  GateCredential,
  GateDryRunPlan,
  GateFormalCase,
  GateFormalConfig,
  GateFormalReportCase,
  GateIndexEntry,
  GateReport,
  GateStepReport,
  GateStepStatus,
} from '../core/gate.ts';
import type {
  GateEnvironmentCheckConfig,
  GateEnvironmentCheckReport,
  GateEnvironmentConfig,
  GateEnvironmentReport,
  GateEnvironmentStatus,
} from '../core/environment.ts';

export class GateInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'GateInputError';
    this.hint = hint;
    this.path = path;
  }
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const absolute = resolveFrom(cwd, dir ?? '.');
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new GateInputError(
        'Project directory does not exist.',
        '--dir must point to an existing project directory; relative paths resolve from the current directory.',
        absolute,
      );
    }
    throw new GateInputError(
      'Cannot read the project directory.',
      'Check directory permissions, then retry.',
      absolute,
    );
  }
  if (!stats.isDirectory()) {
    throw new GateInputError(
      'Project path is not a directory.',
      '--dir must point to a project directory, not a file.',
      absolute,
    );
  }
  return absolute;
}

/** Run git and return untrimmed stdout; missing/failed git -> null (callers degrade to unknown, never block the gate). */
function gitText(dir: string, args: readonly string[]): string | null {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined) return null;
  if (result.status !== 0) return null;
  return result.stdout ?? '';
}

/** Read the exact HEAD of the named project without loading gate configuration. */
function approvalDraftHead(projectDir: string): string {
  const root = gitText(projectDir, ['--no-replace-objects', 'rev-parse', '--show-toplevel'])?.trim();
  const head = gitText(projectDir, ['--no-replace-objects', 'rev-parse', '--verify', 'HEAD^{commit}'])?.trim();
  if (root === undefined || head === undefined || !/^[0-9a-f]{40}(?:[0-9a-f]{24})?$/.test(head) ||
      realpathSync(root) !== realpathSync(projectDir)) {
    throw new GateInputError('Draft target is not an exact project HEAD.', 'Use --dir for the Git worktree root with an existing commit.');
  }
  return head;
}

interface ApprovalDraftLocation {
  cwd: string;
  dir?: string;
  draftPath: string;
  batch: string;
}

function resolveApprovalDraftPath(cwd: string, file: string): string {
  if (!file.endsWith('.draft.json') || basename(file) === '.draft.json') {
    throw new GateInputError('Draft path must end in .draft.json.', 'Use a distinct file such as review.draft.json.');
  }
  return resolveFrom(cwd, file);
}

/** Exclusive creation is the only write in the draft workflow. No gate can run here. */
export function writeGateApprovalDraft(options: ApprovalDraftLocation & {
  scope: string[];
  environmentTarget: string;
  budgetMinutes: number;
}) {
  const path = resolveApprovalDraftPath(options.cwd, options.draftPath);
  const targetHead = approvalDraftHead(resolveProjectDir(options.cwd, options.dir));
  const draft = createApprovalDraft({ targetHead, batch: options.batch, scope: options.scope,
    environmentTarget: options.environmentTarget, budgetMinutes: options.budgetMinutes });
  try {
    writeFileSync(path, `${JSON.stringify(draft, null, 2)}\n`, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(code === 'EEXIST' ? 'Draft output already exists; nothing was overwritten.' :
      `Cannot create draft output${code === undefined ? '' : ` (${code})`}.`,
    'Choose a new .draft.json file in an existing writable directory.', path);
  }
  return { draftPath: path, draft };
}

/** Read and compare an unsigned draft; does not run or verify a gate. */
export function inspectGateApprovalDraft(options: ApprovalDraftLocation) {
  const path = resolveApprovalDraftPath(options.cwd, options.draftPath);
  const currentHead = approvalDraftHead(resolveProjectDir(options.cwd, options.dir));
  let text: string;
  try {
    if (!statSync(path).isFile()) throw new Error('not a regular file');
    text = readFileSync(path, 'utf8');
  } catch {
    throw new GateInputError('Cannot read the draft document.', 'Use --draft for an existing .draft.json file.', path);
  }
  return { draftPath: path, ...approvalDraftStatus(readApprovalDraft(text), currentHead, options.batch) };
}

interface GitBinding {
  head: string | null;
  worktreeHash: string | null;
  worktreeDirty: boolean;
}

/**
 * Capture code state before running: full HEAD + `git status --porcelain` (untracked
 * files listed one by one). The report file itself is excluded from the worktree
 * hash; otherwise writing the report would keep handoffs permanently stale.
 * Not a git repo / read failed: head and hash are null, dirty is false, and the
 * gate still runs.
 */
function readGitBinding(dir: string, reportPath: string): GitBinding {
  const headText = gitText(dir, ['rev-parse', 'HEAD']);
  const head = headText === null ? null : headText.trim() === '' ? null : headText.trim();
  const statusText = gitText(dir, ['status', '--porcelain', '-uall']);
  if (statusText === null) return { head, worktreeHash: null, worktreeDirty: false };

  const reportRelativePath = toPosixRelative(dir, reportPath);
  const runLogRelativePath = toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE));
  const snapshot = worktreeSnapshot(statusText, reportRelativePath, runLogRelativePath);
  return { head, worktreeHash: snapshot.hash, worktreeDirty: snapshot.dirty };
}

/**
 * Read the kit version and standard version from `.flow.json`; a missing file, bad
 * JSON or wrong shape yields null and never blocks the gate. `standardVersion` is
 * the `vX.Y` from the paired standard document title (for example v1.1), not the kit
 * version.
 */
function readVersions(dir: string): { kitVersion: string | null; standardVersion: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(join(dir, '.flow.json'), 'utf8'));
  } catch {
    return { kitVersion: null, standardVersion: null };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { kitVersion: null, standardVersion: null };
  }
  const kit = (parsed as Record<string, unknown>).kit;
  if (kit === null || typeof kit !== 'object' || Array.isArray(kit)) {
    return { kitVersion: null, standardVersion: null };
  }
  const version = (kit as Record<string, unknown>).version;
  const kitVersion = typeof version === 'string' && version.trim() !== '' ? version : null;

  let standardVersion: string | null = null;
  const kitPath = (kit as Record<string, unknown>).path;
  if (typeof kitPath === 'string' && kitPath.trim() !== '') {
    const kitDir = isAbsolute(kitPath) ? kitPath : resolve(dir, kitPath);
    try {
      const text = readFileSync(join(kitDir, STANDARD_RELATIVE_PATH), 'utf8');
      const match = /^#\s+.*?\bv(\d+\.\d+)\b/m.exec(text);
      if (match !== null) standardVersion = `v${match[1]}`;
    } catch {
      // An unreadable standard file does not affect the gate; the report keeps null.
    }
  }

  return { kitVersion, standardVersion };
}

function readConfigText(configPath: string): string {
  let stats: Stats;
  try {
    stats = statSync(configPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new GateInputError(
        'gate config does not exist.',
        'Write the config at <project>/gate.json, or point --config at a config file; relative paths resolve from the current directory.',
        configPath,
      );
    }
    throw new GateInputError(
      'Cannot read the gate config.',
      'Check the config path and permissions, then retry.',
      configPath,
    );
  }
  if (!stats.isFile()) {
    throw new GateInputError(
      'gate config is not a regular file.',
      '--config must point to a JSON file, not a directory.',
      configPath,
    );
  }
  try {
    return readFileSync(configPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(
      `Failed to read the gate config${code === undefined ? '' : ` (${code})`}.`,
      'Check that the config file is readable, then retry.',
      configPath,
    );
  }
}

function loadConfig(configPath: string): { config: GateConfig; text: string } {
  const text = readConfigText(configPath);
  try {
    return { config: parseGateConfig(text), text };
  } catch (error) {
    if (error instanceof GateConfigError) {
      throw new GateInputError(error.message, error.hint, configPath);
    }
    throw error;
  }
}

function skippedStep(step: GateConfigStep): GateStepReport {
  return {
    id: step.id,
    name: step.name,
    command: step.command,
    status: 'skipped',
    exitCode: null,
    durationMs: 0,
    stdoutTail: '',
    stderrTail: '',
  };
}

function executeStep(
  step: GateConfigStep,
  dir: string,
  env?: Record<string, string>,
): GateStepReport {
  const startedAt = Date.now();
  const result = spawnSync(step.command, {
    cwd: dir,
    shell: true,
    encoding: 'utf8',
    timeout: step.timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
    ...(env !== undefined ? { env } : {}),
  });
  const durationMs = Math.max(0, Date.now() - startedAt);
  const stdout = typeof result.stdout === 'string' ? result.stdout : '';
  let stderr = typeof result.stderr === 'string' ? result.stderr : '';

  let status: GateStepStatus = result.status === 0 && result.error === undefined ? 'passed' : 'failed';
  if (result.error !== undefined) {
    const code = (result.error as NodeJS.ErrnoException).code;
    const reason =
      code === 'ETIMEDOUT'
        ? `Command timed out (> ${step.timeoutMs}ms); it was terminated.`
        : `Command failed to run: ${result.error.message}`;
    stderr = stderr === '' ? `[flow gate] ${reason}` : `${stderr}\n[flow gate] ${reason}`;
  }
  if (result.status !== 0) status = 'failed';

  return {
    id: step.id,
    name: step.name,
    command: step.command,
    status,
    exitCode: typeof result.status === 'number' ? result.status : null,
    durationMs,
    stdoutTail: tailText(stdout),
    stderrTail: tailText(stderr),
  };
}

/** Execute one read-only environment check in the sanitized environment. */
function executeEnvironmentCheck(
  check: GateEnvironmentCheckConfig,
  phase: string,
  dir: string,
  env: Record<string, string>,
): GateEnvironmentCheckReport {
  const startedAt = Date.now();
  const result = spawnSync(check.command, {
    cwd: dir,
    shell: true,
    encoding: 'utf8',
    timeout: check.timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
    env,
  });
  const durationMs = Math.max(0, Date.now() - startedAt);
  const stdout = typeof result.stdout === 'string' ? result.stdout : '';
  let stderr = typeof result.stderr === 'string' ? result.stderr : '';

  let status: GateEnvironmentStatus =
    result.status === 0 && result.error === undefined ? 'passed' : 'failed';
  if (result.error !== undefined) {
    const code = (result.error as NodeJS.ErrnoException).code;
    const reason =
      code === 'ETIMEDOUT'
        ? `Command timed out (> ${check.timeoutMs}ms); it was terminated.`
        : `Command failed to run: ${result.error.message}`;
    stderr = stderr === '' ? `[flow gate] ${reason}` : `${stderr}\n[flow gate] ${reason}`;
  } else {
    const failures = checkEnvironmentExpectations(check, stdout);
    if (failures.length > 0) {
      status = 'failed';
      for (const failure of failures) {
        const line = describeEnvironmentExpectationFailure(check.id, failure);
        stderr = stderr === '' ? line : `${stderr}\n${line}`;
      }
    }
  }
  if (result.status !== 0) status = 'failed';

  return {
    id: check.id,
    phase,
    status,
    exitCode: typeof result.status === 'number' ? result.status : null,
    durationMs,
    stdoutTail: tailText(stdout),
    stderrTail: tailText(stderr),
  };
}

/** Run the checks in declaration order and stop at the first failure (that phase only). */
function executeEnvironmentChecks(
  config: GateEnvironmentConfig,
  phase: string,
  dir: string,
  env: Record<string, string>,
): GateEnvironmentCheckReport[] {
  const checks: GateEnvironmentCheckReport[] = [];
  for (const check of config.checks) {
    const executed = executeEnvironmentCheck(check, phase, dir, env);
    checks.push(executed);
    if (executed.status === 'failed') break;
  }
  return checks;
}

interface GateExecution {
  ok: boolean;
  steps: GateStepReport[];
  environment?: GateEnvironmentReport;
}

/** Legacy path: no environment block, no checks, steps inherit the process environment. */
function executeGate(config: GateConfig, dir: string): GateExecution {
  const steps: GateStepReport[] = [];
  let stopped = false;
  for (const step of config.steps) {
    if (stopped) {
      steps.push(skippedStep(step));
      continue;
    }
    const executed = executeStep(step, dir);
    steps.push(executed);
    if (executed.status === 'failed') stopped = true;
  }
  return { ok: isGateOk(steps), steps };
}

/**
 * Environment path: all checks run before the first step, and (by default) again
 * before each later step. A failed phase skips every step it guards; no target
 * is started, repaired or reconfigured.
 */
function executeGateWithEnvironment(
  config: GateConfig,
  dir: string,
  env: Record<string, string>,
  expectedExitFor?: (step: GateConfigStep) => number | undefined,
): GateExecution {
  const environment = config.environment as GateEnvironmentConfig;
  const checks: GateEnvironmentCheckReport[] = [];
  const steps: GateStepReport[] = [];

  const runPhase = (phase: string): boolean => {
    const batch = executeEnvironmentChecks(environment, phase, dir, env);
    checks.push(...batch);
    return batch.every((check) => check.status === 'passed');
  };

  const skipFrom = (index: number): void => {
    for (let next = index; next < config.steps.length; next += 1) {
      steps.push(skippedStep(config.steps[next] as GateConfigStep));
    }
  };

  if (!runPhase('pre')) {
    skipFrom(0);
  } else {
    for (let index = 0; index < config.steps.length; index += 1) {
      const step = config.steps[index] as GateConfigStep;
      if (index > 0 && environment.recheckBeforeEachStep && !runPhase(`before:${step.id}`)) {
        skipFrom(index);
        break;
      }
      const executed = executeStep(step, dir, env);
      const expectedExit = expectedExitFor?.(step);
      if (expectedExit !== undefined) {
        // Formal case: a normal exit equal to the approved code passes, including
        // an approved non-zero code. Timeouts/signals (null) never pass.
        executed.status =
          executed.exitCode !== null && executed.exitCode === expectedExit ? 'passed' : 'failed';
      }
      steps.push(executed);
      if (executed.status === 'failed') {
        skipFrom(index + 1);
        break;
      }
    }
  }

  const environmentReport: GateEnvironmentReport = {
    id: environment.id,
    status: isEnvironmentPassed(checks) ? 'passed' : 'failed',
    recheckBeforeEachStep: environment.recheckBeforeEachStep,
    checks,
  };
  return { ok: isGateOk(steps), steps, environment: environmentReport };
}

function writeReportText(reportPath: string, text: string): void {
  if (existsSync(reportPath)) {
    let stats: Stats;
    try {
      stats = statSync(reportPath);
    } catch {
      throw new GateInputError(
        'Cannot check the report path.',
        'Check that --report and its parent directory are readable, then retry.',
        reportPath,
      );
    }
    if (stats.isDirectory()) {
      throw new GateInputError(
        'Report path is a directory, not a file.',
        '--report must point to a file path (including the file name).',
        reportPath,
      );
    }
  }

  try {
    mkdirSync(dirname(reportPath), { recursive: true });
  } catch {
    throw new GateInputError(
      'Failed to create the report directory.',
      'Check that the report parent directory is writable, then retry.',
      reportPath,
    );
  }
  try {
    writeFileAtomic(reportPath, text, { force: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(
      `Failed to write the gate report${code === undefined ? '' : ` (${code})`}.`,
      'Check that the report path is writable, then retry.',
      reportPath,
    );
  }
}

function writeReport(reportPath: string, report: GateReport): void {
  writeReportText(reportPath, serializeFormalJson(report));
}

export interface GateOptions {
  /** `--config`; defaults to `<dir>/gate.json`. */
  configPath?: string;
  /** `--dir`; defaults to the current directory. */
  dir?: string;
  /** `--report`; defaults to `<dir>/docs/engineering/evidence/gate-latest.json`. */
  reportPath?: string;
  /** Root for resolving relative paths; the CLI passes the current directory. */
  cwd: string;
}

export interface GateRunResult {
  report: GateReport;
  configPath: string;
  reportPath: string;
}

interface GateTargets {
  dir: string;
  configPath: string;
  reportPath: string;
}

/**
 * Resolve the project directory, config file and report path; shared by run and
 * preview. One resolution path keeps the preview from being laxer about invalid
 * config or pointing at different files.
 */
function resolveGateTargets(options: GateOptions): GateTargets {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const configPath =
    options.configPath !== undefined
      ? resolveFrom(options.cwd, options.configPath)
      : join(dir, 'gate.json');
  const reportPath =
    options.reportPath !== undefined
      ? resolveFrom(options.cwd, options.reportPath)
      : join(dir, DEFAULT_GATE_REPORT_RELATIVE);
  return { dir, configPath, reportPath };
}

/**
 * Preview the gate: read config and return the steps that would run; no command
 * runs, no report is written, no run-log entry is appended. Preview shares
 * `loadConfig` with a real run and maps config errors to exit code 2 as well.
 */
export function runGateDryRun(options: GateOptions): GateDryRunPlan {
  const { configPath, reportPath } = resolveGateTargets(options);
  const { config } = loadConfig(configPath);
  return {
    dryRun: true,
    configPath,
    reportPath,
    steps: config.steps.map((step) => ({ ...step })),
    ...(config.environment !== undefined
      ? { environment: environmentDryRun(config.environment) }
      : {}),
  };
}

/**
 * Run the gate: read config -> run in order -> write the report. A failed report
 * write also exits 2 (treated as no evidence retained). The report defaults to
 * `<dir>/docs/engineering/evidence/gate-latest.json`.
 */
export function runGate(options: GateOptions): GateRunResult {
  const { dir, configPath, reportPath } = resolveGateTargets(options);
  const { config, text: configText } = loadConfig(configPath);

  // Build the sanitized environment before any check or step runs; a host with
  // no usable PATH is a config error (exit 2), not a failed check.
  let sanitizedEnv: Record<string, string> | undefined;
  if (config.environment !== undefined) {
    try {
      sanitizedEnv = buildGateEnvironment(config.environment, process.env);
    } catch (error) {
      if (error instanceof GateEnvironmentConfigError) {
        throw new GateInputError(error.message, error.hint, configPath);
      }
      throw error;
    }
  }

  // Capture binding info before running: the report is written afterwards, so it records the code/config state at run time.
  const startedMs = Date.now();
  const ranAt = new Date(startedMs).toISOString();
  const runId = process.env.FLOW_RUN_ID ?? createRunId();
  const binding = readGitBinding(dir, reportPath);
  const versions = readVersions(dir);
  const executed =
    sanitizedEnv === undefined
      ? executeGate(config, dir)
      : executeGateWithEnvironment(config, dir, sanitizedEnv);

  const report: GateReport = {
    runId,
    head: binding.head,
    worktreeHash: binding.worktreeHash,
    worktreeDirty: binding.worktreeDirty,
    configHash: sha256Text(configText),
    standardVersion: versions.standardVersion,
    kitVersion: versions.kitVersion,
    ranAt,
    ok: executed.ok,
    steps: executed.steps,
    ...(executed.environment !== undefined ? { environment: executed.environment } : {}),
  };
  writeReport(reportPath, report);

  // The report is the latest snapshot and the run log is history; only when both are written is the run trustworthy.
  appendGateRunRecord(dir, report, startedMs);

  return { report, configPath, reportPath };
}

function appendGateRunRecord(dir: string, report: GateReport, startedMs: number): void {
  const runId = report.runId ?? createRunId();
  try {
    appendRunRecord(dir, {
      schemaVersion: 1,
      runId,
      ts: report.ranAt,
      command: 'gate',
      argv: process.argv.slice(2),
      cwd: process.cwd(),
      actor: detectActor().actor,
      ci: detectActor().ci,
      head: report.head,
      worktreeHash: report.worktreeHash,
      worktreeDirty: report.worktreeDirty,
      configHash: report.configHash,
      ok: report.ok,
      durationMs: Math.max(0, Date.now() - startedMs),
      steps: report.steps.map((step) => ({
        id: step.id,
        name: step.name,
        status: step.status,
        exitCode: step.exitCode,
        durationMs: step.durationMs,
      })),
      toolVersion: VERSION,
    });
  } catch (error) {
    if (error instanceof RunLogInputError) {
      throw new GateInputError(error.message, error.hint, error.path);
    }
    throw error;
  }
}

// ---------------------------------------------------------------------------
// PF-GATE-01B: formal signing (`--formal --approval`) and read-only verify.
// ---------------------------------------------------------------------------

function sha256Buffer(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

function gitStrict(dir: string, args: readonly string[]): string {
  const result = spawnSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined || result.status !== 0) {
    const detail =
      result.error !== undefined
        ? result.error.message
        : (result.stderr ?? '').trim() || `git exited ${String(result.status)}`;
    throw new GateInputError(
      `git ${args.join(' ')} failed: ${detail}`,
      'A formal run needs a readable Git repository with a full HEAD; fix the repository, then retry. Nothing was run.',
      dir,
    );
  }
  return result.stdout ?? '';
}

function gitBlob(dir: string, spec: string): Buffer {
  const result = spawnSync('git', ['cat-file', 'blob', spec], {
    cwd: dir,
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error !== undefined || result.status !== 0 || result.stdout === null) {
    throw new GateInputError(
      `approved object "${spec}" is not present in the approved commit.`,
      'Commit every approved object at the approved HEAD, then re-approve or retry. Nothing was run.',
      dir,
    );
  }
  return result.stdout;
}

function realpathStrict(path: string, label: string, hint: string): string {
  try {
    return realpathSync(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(
      `${label} cannot be resolved${code === undefined ? '' : ` (${code})`}: ${path}`,
      hint,
      path,
    );
  }
}

function statStrict(path: string, label: string, hint: string): Stats {
  try {
    return statSync(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(
      `${label} cannot be read${code === undefined ? '' : ` (${code})`}: ${path}`,
      hint,
      path,
    );
  }
}

function isPathInside(parentReal: string, child: string): boolean {
  const rel = relative(parentReal, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function assertOutsideRepo(repoReal: string, targetReal: string, label: string): void {
  if (isPathInside(repoReal, targetReal)) {
    throw new GateInputError(
      `${label} must be outside the repository: ${targetReal}`,
      'Custody paths inside the repository are builder-writable; use an absolute path outside the repository.',
      targetReal,
    );
  }
}

function readBufferStrict(path: string, label: string, hint: string): Buffer {
  const stats = statStrict(path, label, hint);
  if (!stats.isFile()) {
    throw new GateInputError(
      `${label} is not a regular file: ${path}`,
      'Point the formal path at a regular file, not a directory or device.',
      path,
    );
  }
  try {
    return readFileSync(path);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(
      `${label} cannot be read${code === undefined ? '' : ` (${code})`}: ${path}`,
      hint,
      path,
    );
  }
}

function sameFormalCases(expected: readonly GateFormalCase[], actual: readonly GateFormalCase[]): boolean {
  return (
    expected.length === actual.length &&
    expected.every((row, index) => {
      const other = actual[index];
      return (
        other !== undefined &&
        row.stepId === other.stepId &&
        row.checkId === other.checkId &&
        row.caseId === other.caseId &&
        row.expectedExit === other.expectedExit
      );
    })
  );
}

function describeCaseDifference(
  expected: readonly GateFormalCase[],
  actual: readonly GateFormalCase[],
): string {
  if (expected.length !== actual.length) {
    return `formal.cases has ${expected.length} row(s) but the approval has ${actual.length}.`;
  }
  for (let index = 0; index < expected.length; index += 1) {
    const left = expected[index] as GateFormalCase;
    const right = actual[index] as GateFormalCase;
    if (left.stepId !== right.stepId || left.checkId !== right.checkId || left.caseId !== right.caseId || left.expectedExit !== right.expectedExit) {
      return `case row ${index + 1} differs (config ${left.stepId}/${left.checkId}/${left.caseId}@${left.expectedExit} vs approval ${right.stepId}/${right.checkId}/${right.caseId}@${right.expectedExit}).`;
    }
  }
  return 'case rows differ.';
}

interface FormalContext {
  dir: string;
  configPath: string;
  reportPath: string;
  config: GateConfig;
  configText: string;
  formal: GateFormalConfig;
  approval: GateApproval;
  approvalBytes: Buffer;
  approvalSha256: string;
  approvalRealPath: string;
  archiveRealPath: string;
  repoRealPath: string;
  head: string;
  worktreeHash: string;
  reportRelativePath: string;
  objectsRealPaths: string[];
}

/**
 * Read-only preflight. Every check runs before the environment is built and
 * before any check/step: a failure exits 2 with no environment call, step,
 * report, run-log or credential write.
 */
function prepareFormalRun(options: GateFormalOptions): FormalContext {
  const { dir, configPath, reportPath } = resolveGateTargets(options);
  const { config, text: configText } = loadConfig(configPath);
  if (config.formal === undefined) {
    throw new GateInputError(
      'gate config has no formal block.',
      'Add a formal block with approvalPath/archiveDir/approver/custodian/cases, or run the ordinary gate.',
      configPath,
    );
  }
  if (config.environment === undefined) {
    throw new GateInputError(
      'a formal run requires an environment block.',
      'Add an environment block and approve its id; a formal credential is never signed without an asserted environment.',
      configPath,
    );
  }
  const formal = config.formal;

  const repoTop = gitStrict(dir, ['rev-parse', '--show-toplevel']).trim();
  const repoRealPath = realpathStrict(repoTop, 'Git top level', 'Run --dir inside the intended Git repository.');
  const dirRealPath = realpathStrict(dir, 'Project directory', 'Point --dir at an existing project directory.');
  if (repoRealPath !== dirRealPath) {
    throw new GateInputError(
      'formal runs require --dir to be the Git repository root.',
      'Point --dir at the repository root; a subdirectory makes the worktree binding ambiguous.',
      dir,
    );
  }

  const approvalGiven = resolveFrom(options.cwd, options.approvalPath);
  const approvalBytes = readBufferStrict(
    approvalGiven,
    'approval file',
    'Point --approval at the custodian approval file; relative paths resolve from the current directory.',
  );
  const approvalText = approvalBytes.toString('utf8');
  const approvalRealPath = realpathStrict(approvalGiven, 'approval file', 'The approval file must be readable.');
  assertOutsideRepo(repoRealPath, approvalRealPath, 'approval file');

  const configuredApprovalReal = realpathStrict(
    formal.approvalPath,
    'formal.approvalPath',
    'formal.approvalPath must be the same readable approval file passed to --approval.',
  );
  if (configuredApprovalReal !== approvalRealPath) {
    throw new GateInputError(
      'formal.approvalPath does not resolve to the file passed to --approval.',
      'The config and CLI must name the same real approval file; fix the path rather than pointing at another approval.',
      formal.approvalPath,
    );
  }

  const archiveStats = statStrict(
    formal.archiveDir,
    'formal.archiveDir',
    'The custodian must create the archive directory before the run; archiveDir must be a directory outside the repository.',
  );
  if (!archiveStats.isDirectory()) {
    throw new GateInputError(
      'formal.archiveDir is not a directory.',
      'Point formal.archiveDir at the custodian archive directory.',
      formal.archiveDir,
    );
  }
  const archiveRealPath = realpathStrict(formal.archiveDir, 'formal.archiveDir', 'The archive directory must be readable.');
  assertOutsideRepo(repoRealPath, archiveRealPath, 'formal.archiveDir');

  let approval: GateApproval;
  try {
    approval = parseGateApproval(approvalText);
  } catch (error) {
    if (error instanceof GateConfigError) {
      throw new GateInputError(error.message, error.hint, approvalRealPath);
    }
    throw error;
  }

  if (approval.approver !== formal.approver || approval.custodian !== formal.custodian) {
    throw new GateInputError(
      `approval seats do not match formal config (approval ${approval.approver}/${approval.custodian}, config ${formal.approver}/${formal.custodian}).`,
      'The approval must name the same approver and custodian seats as gate.json.',
      approvalRealPath,
    );
  }
  const environment = config.environment;
  if (approval.environmentId !== environment.id) {
    throw new GateInputError(
      `approval.environmentId "${approval.environmentId}" does not match environment.id "${environment.id}".`,
      'Approve the asserted environment id; a mismatch would bind the report to another target.',
      approvalRealPath,
    );
  }
  if (!sameFormalCases(formal.cases, approval.cases)) {
    throw new GateInputError(
      `approval.cases does not match formal.cases: ${describeCaseDifference(formal.cases, approval.cases)}`,
      'The approval and the config must declare the same cases in the same order; missing, extra and reordered rows are all rejected.',
      approvalRealPath,
    );
  }

  const configHash = sha256Text(configText);
  if (approval.configHash !== configHash) {
    throw new GateInputError(
      `approval.configHash does not match the current config bytes (approval ${approval.configHash}, current ${configHash}).`,
      'The approved config bytes changed. Re-approve the current config; do not edit the approval to match.',
      configPath,
    );
  }

  const head = gitStrict(dir, ['rev-parse', 'HEAD']).trim();
  if (approval.head !== head) {
    throw new GateInputError(
      `approval.head does not match the current HEAD (approval ${approval.head}, current ${head}).`,
      'The approved delivery is not checked out. Check out the approved commit and re-run; HEAD is never inferred.',
      dir,
    );
  }

  const reportRelativePath = toPosixRelative(dir, reportPath);
  const runLogRelativePath = toPosixRelative(dir, join(dir, RUN_LOG_RELATIVE));
  const statusText = gitStrict(dir, ['status', '--porcelain', '-uall']);
  const snapshot = worktreeSnapshot(statusText, reportRelativePath, runLogRelativePath);
  if (snapshot.dirty) {
    throw new GateInputError(
      'the worktree is dirty; a formal run requires a clean approved delivery.',
      'Commit or stash all changes (except the gate report and run log), then retry. Nothing was run.',
      dir,
    );
  }
  if (snapshot.hash === null) {
    throw new GateInputError('the worktree snapshot is unknown.', 'Make Git status readable, then retry.', dir);
  }

  const objectsRealPaths: string[] = [];
  for (const object of approval.objects) {
    const absolute = resolve(repoRealPath, object.path);
    const objectReal = realpathStrict(
      absolute,
      `approved object "${object.path}"`,
      'Every approved object must exist as a regular file inside the repository.',
    );
    if (!isPathInside(repoRealPath, objectReal)) {
      throw new GateInputError(
        `approved object "${object.path}" resolves outside the repository.`,
        'Approved objects are repository-relative ordinary files; symlinks may not escape.',
        absolute,
      );
    }
    const stats = statStrict(objectReal, `approved object "${object.path}"`, 'Approved objects must be regular files.');
    if (!stats.isFile()) {
      throw new GateInputError(
        `approved object "${object.path}" is not a regular file.`,
        'List only ordinary files as approved objects.',
        absolute,
      );
    }
    const currentHash = sha256Buffer(readFileSync(objectReal));
    if (currentHash !== object.sha256) {
      throw new GateInputError(
        `approved object "${object.path}" current bytes are ${currentHash}, not the approved ${object.sha256}.`,
        'The approved object changed. Re-approve the current bytes; do not copy a new digest into the old approval.',
        absolute,
      );
    }
    const committedHash = sha256Buffer(gitBlob(dir, `${head}:${object.path}`));
    if (committedHash !== object.sha256) {
      throw new GateInputError(
        `approved object "${object.path}" at commit ${head} is ${committedHash}, not the approved ${object.sha256}.`,
        'The approved commit does not carry the approved bytes. Re-approve the commit and object list.',
        absolute,
      );
    }
    objectsRealPaths.push(objectReal);
  }

  const protectedPaths = [
    approvalRealPath,
    configPath,
    join(dir, RUN_LOG_RELATIVE),
    archiveRealPath,
    ...objectsRealPaths,
  ];
  const reportResolved = resolve(reportPath);
  const reportParentResolved = dirname(reportResolved);
  const reportExists = existsSync(reportPath);
  const reportParentExists = existsSync(reportParentResolved);
  // Type errors are decidable here for a formal run, before the environment is
  // built and before any step can run. The shared write path keeps its own
  // checks for the ordinary gate and as defense in depth.
  let reportStats: Stats | null = null;
  if (reportExists) {
    try {
      reportStats = statSync(reportPath);
    } catch {
      throw new GateInputError(
        'Cannot check the report path.',
        'Check that --report and its parent directory are readable, then retry.',
        reportPath,
      );
    }
  }
  let reportParentStats: Stats | null = null;
  if (reportParentExists) {
    try {
      reportParentStats = statSync(reportParentResolved);
    } catch {
      throw new GateInputError(
        'Cannot check the report parent directory.',
        'Check that the --report parent directory is readable, then retry.',
        reportPath,
      );
    }
  }
  const reportExistingReal = reportExists ? realpathStrict(reportPath, 'report path', 'Check the --report path.') : null;
  const reportParentReal = reportParentExists
    ? realpathStrict(reportParentResolved, 'report parent directory', 'Check the --report parent directory.')
    : reportParentResolved;
  const reportCandidateReal = reportExistingReal ?? join(reportParentReal, basename(reportResolved));
  for (const protectedPath of protectedPaths) {
    const protectedReal = existsSync(protectedPath)
      ? realpathStrict(protectedPath, 'protected path', 'Check the protected path.')
      : resolve(protectedPath);
    if (reportExistingReal === protectedReal || reportCandidateReal === protectedReal) {
      throw new GateInputError(
        `--report may not point at a protected formal input: ${reportPath}`,
        'Choose a report path that is not the approval, config, run log, archive index or credential.',
        reportPath,
      );
    }
  }
  if (isPathInside(archiveRealPath, reportCandidateReal)) {
    throw new GateInputError(
      `--report may not point inside the formal archive: ${reportPath}`,
      'The archive is custodian-owned; the ordinary report must live elsewhere.',
      reportPath,
    );
  }
  if (reportStats !== null && !reportStats.isFile()) {
    throw new GateInputError(
      `--report path is not a regular file: ${reportPath}`,
      '--report must name a file path (including the file name); an existing directory or other non-file cannot receive the report.',
      reportPath,
    );
  }
  if (reportParentStats !== null && !reportParentStats.isDirectory()) {
    throw new GateInputError(
      `--report parent path is not a directory: ${reportParentResolved}`,
      'Point --report at a file inside a directory; the parent path is an ordinary file, so the report cannot be created.',
      reportPath,
    );
  }

  if (options.runIdExplicit === true && process.env.FLOW_RUN_ID !== approval.runId) {
    throw new GateInputError(
      `explicit FLOW_RUN_ID "${process.env.FLOW_RUN_ID ?? ''}" does not match approval.runId "${approval.runId}".`,
      'Omit FLOW_RUN_ID to use the approved id, or pass the exact approved id.',
      approvalRealPath,
    );
  }

  const runTarget = join(archiveRealPath, approval.runId);
  if (existsSync(runTarget)) {
    throw new GateInputError(
      `runId "${approval.runId}" already has an archive target; a signed run is single-use.`,
      'Start a new approval with a fresh runId; existing artifacts are never overwritten.',
      runTarget,
    );
  }
  const existingEntries = readGateIndex(archiveRealPath);
  if (existingEntries.some((entry) => entry.runId === approval.runId)) {
    throw new GateInputError(
      `runId "${approval.runId}" already exists in the archive index.`,
      'A runId may be signed once; start a new approval with a fresh runId.',
      join(archiveRealPath, 'index.jsonl'),
    );
  }
  let records;
  try {
    records = readRunRecords(dir);
  } catch (error) {
    if (error instanceof RunLogInputError) {
      throw new GateInputError(error.message, error.hint, error.path);
    }
    throw error;
  }
  if (records.records.some((record) => record.runId === approval.runId)) {
    throw new GateInputError(
      `runId "${approval.runId}" is already present in the run log.`,
      'A runId may be used once; start a new approval with a fresh runId.',
      records.path,
    );
  }

  return {
    dir,
    configPath,
    reportPath,
    config,
    configText,
    formal,
    approval,
    approvalBytes,
    approvalSha256: sha256Buffer(approvalBytes),
    approvalRealPath,
    archiveRealPath,
    repoRealPath,
    head,
    worktreeHash: snapshot.hash,
    reportRelativePath,
    objectsRealPaths,
  };
}

function fsFailure(error: unknown, message: string, path: string): GateInputError {
  if (error instanceof GateInputError) return error;
  const code = (error as NodeJS.ErrnoException).code;
  return new GateInputError(
    `${message}${code === undefined ? '' : ` (${code})`}`,
    'The run was not issued; keep the collected report and fix the custody path before retrying.',
    path,
  );
}

function writeExclusive(path: string, content: string | Buffer): void {
  writeFileSync(path, content, { flag: 'wx', mode: 0o600 });
}

/** Read and fully verify the append-only chain; any broken link/line refuses further issuance. */
function readGateIndex(archiveDir: string): GateIndexEntry[] {
  const indexPath = join(archiveDir, 'index.jsonl');
  if (!existsSync(indexPath)) return [];
  let text: string;
  try {
    text = readFileSync(indexPath, 'utf8');
  } catch (error) {
    throw fsFailure(error, 'Archive index cannot be read.', indexPath);
  }
  const entries: GateIndexEntry[] = [];
  const seen = new Set<string>();
  let previousHash: string | null = null;
  let lineNumber = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    lineNumber += 1;
    let entry: GateIndexEntry;
    try {
      entry = parseGateIndexEntry(line);
    } catch (error) {
      if (error instanceof GateConfigError) {
        throw new GateInputError(
          `archive index line ${lineNumber} is invalid: ${error.message}`,
          'Do not edit index.jsonl; restore the custodian original and retry.',
          indexPath,
        );
      }
      throw error;
    }
    if (seen.has(entry.runId)) {
      throw new GateInputError(
        `archive index line ${lineNumber} repeats runId "${entry.runId}".`,
        'The index must contain one row per signed run.',
        indexPath,
      );
    }
    seen.add(entry.runId);
    if (entry.prevHash !== previousHash) {
      throw new GateInputError(
        `archive index line ${lineNumber} prevHash ${String(entry.prevHash)} does not match the previous entryHash ${String(previousHash)}.`,
        'The hash chain is broken; do not issue new credentials until the custodian restores it.',
        indexPath,
      );
    }
    const expectedHash = gateIndexEntryHash(entry);
    if (entry.entryHash !== expectedHash) {
      throw new GateInputError(
        `archive index line ${lineNumber} entryHash is ${entry.entryHash}, not the recomputed ${expectedHash}.`,
        'The index row was edited; restore the custodian original before issuing.',
        indexPath,
      );
    }
    entries.push(entry);
    previousHash = entry.entryHash;
  }
  return entries;
}

function appendGateIndex(
  archiveDir: string,
  runId: string,
  issuedAt: string,
  credentialSha256: string,
): GateIndexEntry {
  const indexPath = join(archiveDir, 'index.jsonl');
  try {
    return withLock(
      `${indexPath}.lock`,
      () => {
        const entries = readGateIndex(archiveDir);
        if (entries.some((entry) => entry.runId === runId)) {
          throw new GateInputError(
            `runId "${runId}" already exists in the archive index.`,
            'A runId may be signed once; start a new approval with a fresh runId.',
            indexPath,
          );
        }
        const prevHash = entries.length === 0 ? null : (entries[entries.length - 1] as GateIndexEntry).entryHash;
        const base = {
          schemaVersion: 1 as const,
          runId,
          issuedAt,
          credentialSha256,
          prevHash,
        };
        const entry: GateIndexEntry = { ...base, entryHash: gateIndexEntryHash(base) };
        const fd = openSync(indexPath, 'a', 0o600);
        try {
          writeSync(fd, serializeGateIndexEntry(entry));
          fsyncSync(fd);
        } finally {
          closeSync(fd);
        }
        return entry;
      },
      { waitMs: 2_000, command: 'gate-formal-index' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new GateInputError(error.message, error.hint, error.path);
    }
    throw fsFailure(error, 'Failed to append the archive index.', indexPath);
  }
}

/**
 * Pre-signing re-check: a step may have changed the config or an approved
 * object while the gate was running. The credential must bind the approved
 * bytes, never a mid-run drift.
 */
function recheckFormalBinding(context: FormalContext): void {
  const currentConfig = readBufferStrict(
    context.configPath,
    'gate config',
    'The config must still be readable before signing.',
  );
  if (sha256Buffer(currentConfig) !== context.approval.configHash) {
    throw new GateInputError(
      'the gate config changed during the run; the approved bytes are no longer on disk.',
      'Do not sign drifted input. Restore the approved config or re-approve and start a new runId.',
      context.configPath,
    );
  }
  const currentHead = gitStrict(context.dir, ['rev-parse', 'HEAD']).trim();
  if (currentHead !== context.approval.head) {
    throw new GateInputError(
      `HEAD changed during the run (${context.approval.head} -> ${currentHead}); the approved delivery is gone.`,
      'Do not sign a moved HEAD. Return to the approved commit or re-approve and start a new runId.',
      context.dir,
    );
  }
  for (const object of context.approval.objects) {
    const absolute = resolve(context.repoRealPath, object.path);
    const currentHash = sha256Buffer(readFileSync(absolute));
    if (currentHash !== object.sha256) {
      throw new GateInputError(
        `approved object "${object.path}" changed during the run (${object.sha256} -> ${currentHash}).`,
        'Do not sign drifted objects. Restore the approved bytes or re-approve and start a new runId.',
        absolute,
      );
    }
    const committedHash = sha256Buffer(gitBlob(context.dir, `${context.approval.head}:${object.path}`));
    if (committedHash !== object.sha256) {
      throw new GateInputError(
        `approved object "${object.path}" at ${context.approval.head} no longer matches the approval.`,
        'Do not sign a mismatched object list; re-approve the commit and objects.',
        absolute,
      );
    }
  }
}

interface IssuedArtifacts {
  credentialPath: string;
  credentialSha256: string;
  reportSha256: string;
  indexEntry: GateIndexEntry;
}

/** Create the run directory exclusively, then approval copy, report copy, credential and index. */
function issueFormalArtifacts(
  context: FormalContext,
  reportText: string,
  cases: readonly GateFormalReportCase[],
  ranAt: string,
): IssuedArtifacts {
  const runDir = join(context.archiveRealPath, context.approval.runId);
  const approvalCopyPath = join(runDir, 'approval.json');
  const reportCopyPath = join(runDir, 'report.json');
  const credentialPath = join(runDir, 'credential.json');
  try {
    mkdirSync(runDir, { mode: 0o700 });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new GateInputError(
        `runId "${context.approval.runId}" already has an archive target; nothing was overwritten.`,
        'Start a new approval with a fresh runId; the existing archive is immutable for this run.',
        runDir,
      );
    }
    throw fsFailure(error, 'Failed to create the archive run directory.', runDir);
  }

  let credentialSha256: string | null = null;
  try {
    writeExclusive(approvalCopyPath, context.approvalBytes);
    writeExclusive(reportCopyPath, reportText);
    const reportSha256 = sha256Text(reportText);
    const issuedAt = new Date().toISOString();
    const credential: GateCredential = {
      schemaVersion: 1,
      runId: context.approval.runId,
      issuedAt,
      ranAt,
      head: context.head,
      worktreeHash: context.worktreeHash,
      worktreeDirty: false,
      configHash: sha256Text(context.configText),
      approvalSha256: context.approvalSha256,
      reportSha256,
      approver: context.approval.approver,
      custodian: context.approval.custodian,
      executor: context.approval.executor,
      environmentId: context.approval.environmentId,
      reportPath: 'report.json',
      approvalPath: 'approval.json',
      reportRelativePath: context.reportRelativePath,
      objects: context.approval.objects,
      cases: [...cases],
    };
    const credentialText = serializeFormalJson(credential);
    credentialSha256 = sha256Text(credentialText);
    writeExclusive(credentialPath, credentialText);
    const indexEntry = appendGateIndex(
      context.archiveRealPath,
      context.approval.runId,
      issuedAt,
      credentialSha256,
    );
    return { credentialPath, credentialSha256, reportSha256, indexEntry };
  } catch (error) {
    // A credential without a valid index row is never acceptable: remove the
    // just-written credential so the interrupted run directory has no usable
    // signed artifact. The report/approval copies stay as the failure record.
    if (credentialSha256 !== null) {
      try {
        rmSync(credentialPath, { force: true });
      } catch {
        // Leaving the file is the explicit interrupted state: verify still fails
        // because the index has no membership row.
      }
    }
    throw fsFailure(error, 'Failed to publish the formal credential.', runDir);
  }
}

export interface GateFormalOptions extends GateOptions {
  approvalPath: string;
  /** True when the caller supplied FLOW_RUN_ID explicitly; it must equal the approval runId. */
  runIdExplicit?: boolean;
}

export interface GateFormalRunResult {
  report: GateReport;
  configPath: string;
  reportPath: string;
  credentialPath: string | null;
  credentialSha256: string | null;
  reportSha256: string | null;
  approvalSha256: string;
  indexEntry: GateIndexEntry | null;
  reconciliation: FormalCaseReconciliation;
}

/**
 * Formal signing run: preflight everything read-only, execute the approved
 * cases in the asserted environment, write the report/run log, reconcile the
 * expected and observed cases, and only then create the exclusive archive
 * credential plus its index row.
 */
export function runGateFormal(options: GateFormalOptions): GateFormalRunResult {
  const context = prepareFormalRun(options);
  let sanitizedEnv: Record<string, string>;
  try {
    sanitizedEnv = buildGateEnvironment(context.config.environment as NonNullable<GateConfig['environment']>, process.env);
  } catch (error) {
    if (error instanceof GateEnvironmentConfigError) {
      throw new GateInputError(error.message, error.hint, context.configPath);
    }
    throw error;
  }

  const startedMs = Date.now();
  const ranAt = new Date(startedMs).toISOString();
  const versions = readVersions(context.dir);
  const expectedByStep = new Map(context.formal.cases.map((row) => [row.stepId, row.expectedExit]));
  const executed = executeGateWithEnvironment(context.config, context.dir, sanitizedEnv, (step) =>
    expectedByStep.get(step.id),
  );
  const cases: GateFormalReportCase[] = context.formal.cases.map((row, index) => {
    const step = executed.steps[index];
    return {
      ...row,
      actualExit: step === undefined ? null : step.exitCode,
      status: step === undefined ? 'skipped' : step.status,
    };
  });
  const report: GateReport = {
    runId: context.approval.runId,
    head: context.head,
    worktreeHash: context.worktreeHash,
    worktreeDirty: false,
    configHash: sha256Text(context.configText),
    standardVersion: versions.standardVersion,
    kitVersion: versions.kitVersion,
    ranAt,
    ok: executed.ok,
    steps: executed.steps,
    ...(executed.environment !== undefined ? { environment: executed.environment } : {}),
    formal: {
      schemaVersion: 1,
      approvalSha256: context.approvalSha256,
      environmentId: context.approval.environmentId,
      cases,
    },
  };
  const reportText = serializeFormalJson(report);
  writeReportText(context.reportPath, reportText);
  appendGateRunRecord(context.dir, report, startedMs);

  const reconciliation = reconcileFormalCases(
    context.formal.cases,
    executed.steps.map((step) => ({ id: step.id, status: step.status, exitCode: step.exitCode })),
  );
  if (!report.ok || !reconciliation.ok) {
    return {
      report,
      configPath: context.configPath,
      reportPath: context.reportPath,
      credentialPath: null,
      credentialSha256: null,
      reportSha256: null,
      approvalSha256: context.approvalSha256,
      indexEntry: null,
      reconciliation,
    };
  }

  recheckFormalBinding(context);
  const issued = issueFormalArtifacts(context, reportText, cases, ranAt);
  return {
    report,
    configPath: context.configPath,
    reportPath: context.reportPath,
    credentialPath: issued.credentialPath,
    credentialSha256: issued.credentialSha256,
    reportSha256: issued.reportSha256,
    approvalSha256: context.approvalSha256,
    indexEntry: issued.indexEntry,
    reconciliation,
  };
}

export interface GateVerifyIssue {
  code: string;
  message: string;
  path?: string;
}

export interface GateVerifyResult {
  ok: boolean;
  verify: true;
  runId: string | null;
  credentialPath: string;
  credentialSha256: string | null;
  archiveDir: string | null;
  indexLength: number;
  issues: GateVerifyIssue[];
}

export interface GateVerifyOptions extends GateOptions {
  credentialPath: string;
}

/**
 * Read-only credential verification. Never runs an environment check, project
 * step or write: it reads the credential/approval/report bytes, the full index
 * chain, the current config/HEAD and the approved object bytes, then reports
 * every mismatch by name. Missing originals and every mismatch exit 1 at the
 * command layer.
 */
export function verifyGateCredential(options: GateVerifyOptions): GateVerifyResult {
  const { dir, configPath } = resolveGateTargets(options);
  const issues: GateVerifyIssue[] = [];
  const add = (code: string, message: string, path?: string): void => {
    issues.push(path === undefined ? { code, message } : { code, message, path });
  };
  const credentialGiven = resolveFrom(options.cwd, options.credentialPath);
  let resultRunId: string | null = null;
  let resultCredentialSha256: string | null = null;
  let archiveRealPath: string | null = null;
  let indexLength = 0;
  const result = (): GateVerifyResult => ({
    ok: issues.length === 0,
    verify: true,
    runId: resultRunId,
    credentialPath: credentialGiven,
    credentialSha256: resultCredentialSha256,
    archiveDir: archiveRealPath,
    indexLength,
    issues,
  });

  const { config, text: configText } = loadConfig(configPath);
  const formal = config.formal;
  const environment = config.environment;
  if (formal === undefined || environment === undefined) {
    add(
      'formal-config-missing',
      'the current config has no formal and environment block, so the expected archive root cannot be determined.',
      configPath,
    );
    return result();
  }

  let credentialBytes: Buffer;
  let credentialRealPath: string;
  try {
    credentialBytes = readBufferStrict(credentialGiven, 'credential file', 'Point --verify at the archived credential.json.');
    credentialRealPath = realpathStrict(credentialGiven, 'credential file', 'The credential must be a regular file.');
  } catch (error) {
    if (error instanceof GateInputError) {
      add('credential-missing', error.message, error.path);
      return result();
    }
    throw error;
  }
  const credentialSha256 = sha256Buffer(credentialBytes);
  resultCredentialSha256 = credentialSha256;
  let credential: GateCredential;
  try {
    credential = parseGateCredential(credentialBytes.toString('utf8'));
  } catch (error) {
    if (error instanceof GateConfigError) {
      add('credential-invalid', error.message, credentialGiven);
      return result();
    }
    throw error;
  }
  resultRunId = credential.runId;
  if (Date.parse(credential.issuedAt) < Date.parse(credential.ranAt)) {
    add(
      'issuedAt',
      `credential.issuedAt ${credential.issuedAt} is before ranAt ${credential.ranAt}.`,
      credentialGiven,
    );
  }

  try {
    archiveRealPath = realpathStrict(formal.archiveDir, 'formal.archiveDir', 'The archive directory must exist and be readable.');
  } catch (error) {
    if (error instanceof GateInputError) {
      add('archive-missing', error.message, error.path);
      return result();
    }
    throw error;
  }

  const expectedRunDir = join(archiveRealPath, credential.runId);
  const expectedCredential = join(expectedRunDir, 'credential.json');
  if (credentialRealPath !== expectedCredential) {
    add(
      'credential-location',
      `credential real path ${credentialRealPath} is not the expected ${expectedCredential}.`,
      credentialRealPath,
    );
  }

  const readCopy = (name: string): Buffer | null => {
    const path = join(expectedRunDir, name);
    try {
      const bytes = readBufferStrict(path, `archived ${name}`, 'The archive must stay intact; do not edit or remove originals.');
      const real = realpathStrict(path, `archived ${name}`, 'The archived copy must be a regular file.');
      if (real !== path) {
        add(`${name}-symlink`, `archived ${name} resolves to ${real}, not ${path}.`, path);
      }
      return bytes;
    } catch (error) {
      if (error instanceof GateInputError) {
        add(`${name}-missing`, error.message, error.path);
        return null;
      }
      throw error;
    }
  };
  const approvalBytes = readCopy('approval.json');
  const reportBytes = readCopy('report.json');
  const approvalText = approvalBytes === null ? null : approvalBytes.toString('utf8');
  const reportText = reportBytes === null ? null : reportBytes.toString('utf8');
  if (approvalText !== null) {
    const approvalSha256 = sha256Buffer(approvalBytes as Buffer);
    if (approvalSha256 !== credential.approvalSha256) {
      add(
        'approvalSha256',
        `archived approval.json is ${approvalSha256}, not the credential's ${credential.approvalSha256}.`,
        join(expectedRunDir, 'approval.json'),
      );
    }
    let approval: GateApproval | null = null;
    try {
      approval = parseGateApproval(approvalText);
    } catch (error) {
      if (error instanceof GateConfigError) add('approval-invalid', error.message, join(expectedRunDir, 'approval.json'));
      else throw error;
    }
    if (approval !== null) {
      const compare: Array<[string, string, string]> = [
        ['runId', approval.runId, credential.runId],
        ['approver', approval.approver, credential.approver],
        ['custodian', approval.custodian, credential.custodian],
        ['executor', approval.executor, credential.executor],
        ['environmentId', approval.environmentId, credential.environmentId],
        ['head', approval.head, credential.head],
        ['configHash', approval.configHash, credential.configHash],
      ];
      for (const [field, approved, recorded] of compare) {
        if (approved !== recorded) {
          add(`approval-${field}`, `approval.${field} ${approved} does not match the credential ${recorded}.`, join(expectedRunDir, 'approval.json'));
        }
      }
      if (!sameFormalCases(
        approval.cases,
        credential.cases.map(({ stepId, checkId, caseId, expectedExit }) => ({ stepId, checkId, caseId, expectedExit })),
      )) {
        add('approval-cases', 'approval.cases does not match the credential case rows.', join(expectedRunDir, 'approval.json'));
      }
      if (approval.approver !== formal.approver || approval.custodian !== formal.custodian) {
        add('seat-mismatch', 'approval seats do not match the current config.', join(expectedRunDir, 'approval.json'));
      }
      if (approval.environmentId !== environment.id) {
        add('environment-mismatch', `approval environment ${approval.environmentId} does not match config ${environment.id}.`, configPath);
      }
      if (!sameFormalCases(formal.cases, approval.cases)) {
        add('config-cases', 'current formal.cases does not match the archived approval cases.', configPath);
      }
      const recordedObjects = JSON.stringify(credential.objects);
      if (JSON.stringify(approval.objects) !== recordedObjects) {
        add('approval-objects', 'approval.objects do not match the credential object rows.', join(expectedRunDir, 'approval.json'));
      }
    }
  }

  const currentConfigHash = sha256Text(configText);
  if (currentConfigHash !== credential.configHash) {
    add(
      'configHash',
      `current config bytes hash to ${currentConfigHash}, not the credential's ${credential.configHash}.`,
      configPath,
    );
  }
  if (credential.worktreeHash !== sha256Text('')) {
    add('worktreeHash', 'the signed run was not captured from a clean worktree.', join(expectedRunDir, 'credential.json'));
  }

  let currentHead: string | null = null;
  try {
    currentHead = gitStrict(dir, ['rev-parse', 'HEAD']).trim();
  } catch (error) {
    if (error instanceof GateInputError) add('git', error.message, dir);
    else throw error;
  }
  if (currentHead !== null && currentHead !== credential.head) {
    add('head', `current HEAD ${currentHead} is not the approved ${credential.head}.`, dir);
  }

  for (const object of credential.objects) {
    const absolute = resolve(dir, object.path);
    try {
      const real = realpathStrict(absolute, `approved object "${object.path}"`, 'The approved object must still exist.');
      const currentHash = sha256Buffer(readFileSync(real));
      if (currentHash !== object.sha256) {
        add('object', `approved object "${object.path}" current bytes are ${currentHash}, not ${object.sha256}.`, absolute);
      }
      const committedHash = sha256Buffer(gitBlob(dir, `${credential.head}:${object.path}`));
      if (committedHash !== object.sha256) {
        add('object-commit', `approved object "${object.path}" at ${credential.head} is ${committedHash}, not ${object.sha256}.`, absolute);
      }
    } catch (error) {
      if (error instanceof GateInputError) add('object', error.message, absolute);
      else throw error;
    }
  }

  try {
    const entries = readGateIndex(archiveRealPath);
    indexLength = entries.length;
    const members = entries.filter((entry) => entry.runId === credential.runId);
    if (members.length !== 1) {
      add(
        'index-membership',
        `runId "${credential.runId}" appears ${members.length} time(s) in the archive index; exactly one is required.`,
        join(archiveRealPath, 'index.jsonl'),
      );
    } else {
      const entry = members[0] as GateIndexEntry;
      if (entry.credentialSha256 !== credentialSha256) {
        add(
          'credentialSha256',
          `index entry records ${entry.credentialSha256} but the credential bytes hash to ${credentialSha256}.`,
          join(archiveRealPath, 'index.jsonl'),
        );
      }
      if (entry.issuedAt !== credential.issuedAt) {
        add('index-issuedAt', 'index entry issuedAt does not match the credential.', join(archiveRealPath, 'index.jsonl'));
      }
    }
  } catch (error) {
    if (error instanceof GateInputError) add('index', error.message, error.path);
    else throw error;
  }

  if (reportText !== null && reportBytes !== null) {
    const reportSha256 = sha256Buffer(reportBytes);
    if (reportSha256 !== credential.reportSha256) {
      add(
        'reportSha256',
        `archived report.json is ${reportSha256}, not the credential's ${credential.reportSha256}.`,
        join(expectedRunDir, 'report.json'),
      );
    }
    let report: Record<string, unknown> | null = null;
    try {
      const parsed: unknown = JSON.parse(reportText);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        add('report-invalid', 'archived report.json is not an object.', join(expectedRunDir, 'report.json'));
      } else {
        report = parsed as Record<string, unknown>;
      }
    } catch (error) {
      add('report-invalid', `archived report.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`, join(expectedRunDir, 'report.json'));
    }
    if (report !== null) {
      const fields: Array<[string, unknown, unknown]> = [
        ['runId', report.runId, credential.runId],
        ['head', report.head, credential.head],
        ['worktreeHash', report.worktreeHash, credential.worktreeHash],
        ['worktreeDirty', report.worktreeDirty, false],
        ['configHash', report.configHash, credential.configHash],
        ['ranAt', report.ranAt, credential.ranAt],
        ['ok', report.ok, true],
      ];
      for (const [field, observed, expected] of fields) {
        if (observed !== expected) {
          add(`report-${field}`, `report.${field} ${String(observed)} does not match ${String(expected)}.`, join(expectedRunDir, 'report.json'));
        }
      }
      const reportFormal = report.formal;
      if (reportFormal === null || typeof reportFormal !== 'object' || Array.isArray(reportFormal)) {
        add('report-formal', 'archived report has no formal block.', join(expectedRunDir, 'report.json'));
      } else {
        const formalBlock = reportFormal as Record<string, unknown>;
        if (formalBlock.approvalSha256 !== credential.approvalSha256) {
          add('report-approvalSha256', 'report.formal.approvalSha256 does not match the credential.', join(expectedRunDir, 'report.json'));
        }
        if (formalBlock.environmentId !== credential.environmentId) {
          add('report-environmentId', 'report.formal.environmentId does not match the credential.', join(expectedRunDir, 'report.json'));
        }
      }
      const reportEnvironment = report.environment;
      if (reportEnvironment === null || typeof reportEnvironment !== 'object' || Array.isArray(reportEnvironment)) {
        add('report-environment', 'archived report has no environment block.', join(expectedRunDir, 'report.json'));
      } else {
        const environmentBlock = reportEnvironment as Record<string, unknown>;
        if (environmentBlock.id !== credential.environmentId) {
          add('report-environment-id', 'report.environment.id does not match the credential.', join(expectedRunDir, 'report.json'));
        }
        if (environmentBlock.status !== 'passed') {
          add('report-environment-status', 'report.environment.status is not passed.', join(expectedRunDir, 'report.json'));
        }
      }
      const steps = report.steps;
      if (!Array.isArray(steps) || steps.length !== credential.cases.length) {
        add(
          'report-cases',
          `report.steps has ${Array.isArray(steps) ? steps.length : 'non-array'} row(s) but the credential has ${credential.cases.length}.`,
          join(expectedRunDir, 'report.json'),
        );
      } else {
        for (let index = 0; index < credential.cases.length; index += 1) {
          const approved = credential.cases[index] as GateFormalReportCase;
          const step = steps[index];
          if (step === null || typeof step !== 'object' || Array.isArray(step)) {
            add(`report-step-${index}`, `report.steps[${index}] is not an object.`, join(expectedRunDir, 'report.json'));
            continue;
          }
          const stepRecord = step as Record<string, unknown>;
          if (
            stepRecord.id !== approved.stepId ||
            stepRecord.status !== 'passed' ||
            stepRecord.exitCode !== approved.expectedExit
          ) {
            add(
              `report-step-${index}`,
              `report.steps[${index}] is ${String(stepRecord.id)}/${String(stepRecord.status)}@${String(stepRecord.exitCode)}, expected ${approved.stepId}/passed@${approved.expectedExit}.`,
              join(expectedRunDir, 'report.json'),
            );
          }
          if (approved.status !== 'passed' || approved.actualExit !== approved.expectedExit) {
            add(
              `case-${index}`,
              `credential case ${approved.stepId} is ${approved.status}@${String(approved.actualExit)}, not passed@${approved.expectedExit}.`,
              join(expectedRunDir, 'credential.json'),
            );
          }
        }
      }
    }
  }

  return result();
}
