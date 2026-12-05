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

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import {
  DEFAULT_GATE_REPORT_RELATIVE,
  GateConfigError,
  isGateOk,
  parseGateConfig,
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
import { appendRunRecord, RunLogInputError } from './run-log.ts';
import { VERSION } from '../version.ts';
import type {
  GateConfig,
  GateConfigStep,
  GateDryRunPlan,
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

function writeReport(reportPath: string, report: GateReport): void {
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
    writeFileAtomic(reportPath, `${JSON.stringify(report, null, 2)}\n`, { force: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new GateInputError(
      `Failed to write the gate report${code === undefined ? '' : ` (${code})`}.`,
      'Check that the report path is writable, then retry.',
      reportPath,
    );
  }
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
  try {
    appendRunRecord(dir, {
      schemaVersion: 1,
      runId,
      ts: ranAt,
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

  return { report, configPath, reportPath };
}
