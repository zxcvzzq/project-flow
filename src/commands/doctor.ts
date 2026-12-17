import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import {
  ENVIRONMENT_ISOLATION_RELATIVE,
  EnvironmentIsolationError,
  parseEnvironmentIsolation,
  validateEnvironmentIsolation,
} from '../core/environment.ts';
import { DEFAULT_GATE_REPORT_RELATIVE, toPosixRelative, worktreeSnapshot } from '../core/gate.ts';
import { parseGateReportFact } from '../core/handoff.ts';
import { RUN_LOG_RELATIVE } from '../core/run-log.ts';
import { readKitVersion } from '../kit.ts';
import { loadFlowConfig, type FlowConfig } from '../core/config.ts';
import {
  FlowHomeError,
  operatorExperienceDir,
  operatorLedgerPath,
  resolveFlowHome,
} from '../core/home.ts';
import { findLedgerDefect, parseLedger } from '../core/lesson.ts';
import { syncIndex } from './index.ts';

export type DoctorStatus = 'ok' | 'warn' | 'fail';

export interface DoctorCheck {
  id: string;
  status: DoctorStatus;
  message: string;
  path?: string;
}

export interface DoctorSummary {
  ok: number;
  warn: number;
  fail: number;
}

/** Read-only operator home / experience ledger status; a top-level `--json` field. */
export interface DoctorHomeStatus {
  /** Absolute path resolved from FLOW_HOME. */
  path: string;
  /** `$FLOW_HOME/experience`。 */
  experienceDir: string;
  experienceDirExists: boolean;
  /** `$FLOW_HOME/experience/ledger.md`。 */
  ledger: string;
  ledgerExists: boolean;
  /** Number of entries; 0 when the ledger is missing. */
  entries: number;
}

export interface DoctorReport {
  ok: boolean;
  checks: DoctorCheck[];
  summary: DoctorSummary;
  home: DoctorHomeStatus;
}

export interface DoctorCheckIndex {
  /** Index directory relative to --dir. */
  dir: string;
  /** Target file relative to --dir. */
  file: string;
}

export interface DoctorOptions {
  dir: string;
  fix?: boolean;
  checkIndex?: DoctorCheckIndex;
}

/** Usage/read precondition error: the command layer maps it to exit 2 without a stack trace. */
export class DoctorInputError extends Error {
  readonly path?: string;
  readonly hint: string;

  constructor(message: string, options: { path?: string; hint: string }) {
    super(message);
    this.name = 'DoctorInputError';
    this.path = options.path;
    this.hint = options.hint;
  }
}

const REQUIRED_DIRS = [
  'docs/engineering/tasks',
  'docs/engineering/evidence',
  'docs/engineering/ledger',
] as const;
const REVIEW_DIR = 'docs/engineering/review';

function isDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function normalizeVersion(version: string): string {
  return version.trim().toLowerCase();
}

function countIndexRows(text: string): number {
  return text.split('\n').filter((line) => line.startsWith('| [')).length;
}

function checkConfig(root: string): { config: FlowConfig | null; check: DoctorCheck } {
  const path = join(root, '.flow.json');
  if (!existsSync(path)) {
    return {
      config: null,
      check: {
        id: 'D1',
        status: 'fail',
        message: 'missing .flow.json (run flow scaffold to create it)',
        path,
      },
    };
  }
  // Bad JSON, missing fields or wrong types throw ConfigError; the command layer maps them to exit 2.
  const config = loadFlowConfig(root);
  return { config, check: { id: 'D1', status: 'ok', message: 'config is readable', path } };
}

function checkKit(
  config: FlowConfig | null,
  root: string,
  configPath: string,
): DoctorCheck[] {
  if (config === null) {
    return [
      { id: 'D2', status: 'fail', message: 'cannot check the kit: .flow.json is missing' },
      { id: 'D3', status: 'warn', message: 'cannot compare kit versions: .flow.json is missing' },
    ];
  }

  const rawKitPath = config.kit.path;
  const kitDir = isAbsolute(rawKitPath) ? rawKitPath : resolve(root, rawKitPath);
  const versionFile = join(kitDir, '版本说明.md');

  if (!existsSync(kitDir)) {
    return [
      { id: 'D2', status: 'fail', message: 'kit directory does not exist', path: kitDir },
      { id: 'D3', status: 'warn', message: 'cannot compare kit versions: kit directory does not exist', path: kitDir },
    ];
  }
  if (!isDirectory(kitDir)) {
    return [
      { id: 'D2', status: 'fail', message: 'kit path is not a directory', path: kitDir },
      { id: 'D3', status: 'warn', message: 'cannot compare kit versions: kit path is not a directory', path: kitDir },
    ];
  }
  if (!existsSync(versionFile)) {
    return [
      { id: 'D2', status: 'fail', message: 'kit is missing 版本说明.md', path: versionFile },
      { id: 'D3', status: 'warn', message: 'cannot compare kit versions: 版本说明.md is missing', path: versionFile },
    ];
  }

  let version: string | null;
  try {
    version = readKitVersion(kitDir);
  } catch (error) {
    const reason = errorMessage(error);
    return [
      {
        id: 'D2',
        status: 'fail',
        message: `版本说明.md is not readable: ${reason}`,
        path: versionFile,
      },
      {
        id: 'D3',
        status: 'warn',
        message: `cannot compare kit versions: 版本说明.md is not readable (${reason})`,
        path: versionFile,
      },
    ];
  }
  if (version === null) {
    return [
      {
        id: 'D2',
        status: 'fail',
        message: '版本说明.md has no ## Vx.y version heading',
        path: versionFile,
      },
      {
        id: 'D3',
        status: 'warn',
        message: 'cannot compare kit versions: 版本说明.md has no version heading',
        path: versionFile,
      },
    ];
  }

  const d2: DoctorCheck = {
    id: 'D2',
    status: 'ok',
    message: `kit directory exists; 版本说明.md is readable (${version})`,
    path: kitDir,
  };
  const recorded = config.kit.version;
  const d3: DoctorCheck =
    normalizeVersion(recorded) === normalizeVersion(version)
      ? {
          id: 'D3',
          status: 'ok',
          message: `kit version matches (${version})`,
          path: configPath,
        }
      : {
          id: 'D3',
          status: 'warn',
          message: `kit version mismatch: config records ${recorded}, kit has ${version} (warning only; not changed automatically)`,
          path: configPath,
        };
  return [d2, d3];
}

function checkRequiredDirs(root: string, fix: boolean): DoctorCheck {
  const missing = REQUIRED_DIRS.filter((rel) => !isDirectory(join(root, rel)));
  if (missing.length === 0) {
    return {
      id: 'D4',
      status: 'ok',
      message: `engineering directories present (${REQUIRED_DIRS.length}/${REQUIRED_DIRS.length})`,
    };
  }

  const firstMissing = join(root, missing[0]);
  if (!fix) {
    return {
      id: 'D4',
      status: 'fail',
      message: `missing engineering directories: ${missing.join(', ')} (add --fix to create empty directories)`,
      path: firstMissing,
    };
  }

  const created: string[] = [];
  const failed: string[] = [];
  for (const rel of missing) {
    try {
      mkdirSync(join(root, rel), { recursive: true });
      if (isDirectory(join(root, rel))) created.push(rel);
      else failed.push(`${rel} (still not a directory after creation)`);
    } catch (error) {
      failed.push(`${rel} (${errorMessage(error)})`);
    }
  }

  if (failed.length > 0) {
    const createdText = created.length > 0 ? created.join(', ') : 'none';
    return {
      id: 'D4',
      status: 'fail',
      message: `failed to create engineering directories: ${failed.join(', ')}; created: ${createdText}`,
      path: firstMissing,
    };
  }
  return {
    id: 'D4',
    status: 'ok',
    message: `created missing directories: ${created.join(', ')}`,
  };
}

function checkReviewDir(root: string): DoctorCheck {
  const review = join(root, REVIEW_DIR);
  if (isDirectory(review)) {
    return { id: 'D5', status: 'ok', message: 'review directory exists', path: review };
  }
  if (existsSync(review)) {
    return { id: 'D5', status: 'warn', message: 'review directory exists but is not a directory', path: review };
  }
  return {
    id: 'D5',
    status: 'warn',
    message: 'review directory is missing (optional; --fix does not create it)',
    path: review,
  };
}

/**
 * D8: operator home and cross-project experience ledger (read-only; a missing
 * ledger is only a warning — no directories are created, no files written).
 * The caller maps an invalid FLOW_HOME to DoctorInputError (exit code 2) with a hint.
 */
function checkHome(): { home: DoctorHomeStatus; check: DoctorCheck } {
  const homePath = resolveFlowHome();
  const experienceDir = operatorExperienceDir(homePath);
  const ledger = operatorLedgerPath(homePath);
  const experienceDirExists = isDirectory(experienceDir);

  let ledgerExists = false;
  let entries = 0;
  let check: DoctorCheck;

  if (!existsSync(ledger)) {
    check = {
      id: 'D8',
      status: 'warn',
      message: experienceDirExists
        ? 'operator experience directory exists, but the experience ledger is not created yet (created on the first lesson add)'
        : 'operator experience ledger is not created yet (created on the first lesson add)',
      path: ledger,
    };
  } else if (!isDirectory(ledger)) {
    try {
      if (!statSync(ledger).isFile()) {
        check = {
          id: 'D8',
          status: 'warn',
          message: 'operator experience ledger is not a regular file',
          path: ledger,
        };
        return {
          home: { path: homePath, experienceDir, experienceDirExists, ledger, ledgerExists, entries },
          check,
        };
      }
    } catch {
      check = {
        id: 'D8',
        status: 'warn',
        message: 'operator experience ledger exists but cannot be read',
        path: ledger,
      };
      return {
        home: { path: homePath, experienceDir, experienceDirExists, ledger, ledgerExists, entries },
        check,
      };
    }

    ledgerExists = true;
    let text: string;
    try {
      text = readFileSync(ledger, 'utf8');
    } catch {
      check = {
        id: 'D8',
        status: 'warn',
        message: 'operator experience ledger exists but cannot be read',
        path: ledger,
      };
      return {
        home: { path: homePath, experienceDir, experienceDirExists, ledger, ledgerExists, entries },
        check,
      };
    }

    entries = parseLedger(text).length;
    const defect = findLedgerDefect(text);
    check =
      defect === undefined
        ? {
            id: 'D8',
            status: 'ok',
            message: `operator experience ledger exists (${entries} entries)`,
            path: ledger,
          }
        : {
            id: 'D8',
            status: 'warn',
            message: `operator experience ledger may be corrupted: ${defect} (${entries} parseable entries)`,
            path: ledger,
          };
  } else {
    check = {
      id: 'D8',
      status: 'warn',
      message: 'operator experience ledger path is a directory, not a file',
      path: ledger,
    };
  }

  return {
    home: { path: homePath, experienceDir, experienceDirExists, ledger, ledgerExists, entries },
    check,
  };
}

function checkIndexDrift(root: string, spec: DoctorCheckIndex): DoctorCheck {
  const indexDir = resolve(root, spec.dir);
  const filePath = resolve(root, spec.file);

  if (!isDirectory(indexDir)) {
    return {
      id: 'D6',
      status: 'fail',
      message: 'index directory does not exist or is not a directory',
      path: indexDir,
    };
  }
  if (isDirectory(filePath)) {
    return {
      id: 'D6',
      status: 'fail',
      message: 'index target path is a directory, not a file',
      path: filePath,
    };
  }

  let result: ReturnType<typeof syncIndex>;
  try {
    result = syncIndex(indexDir, filePath);
  } catch (error) {
    return {
      id: 'D6',
      status: 'fail',
      message: `cannot compare the index: ${errorMessage(error)}`,
      path: filePath,
    };
  }

  const rows = countIndexRows(result.text);
  if (!result.exists) {
    return {
      id: 'D6',
      status: 'fail',
      message: `index target file does not exist (expected ${rows} rows); run flow index --write to create it`,
      path: filePath,
    };
  }
  if (result.changed) {
    return {
      id: 'D6',
      status: 'fail',
      message: `index does not match the target file (expected ${rows} rows); run flow index --write to update it`,
      path: filePath,
    };
  }
  return {
    id: 'D6',
    status: 'ok',
    message: `index matches the target file (${rows} rows)`,
    path: filePath,
  };
}

function gitText(root: string, args: readonly string[]): string | null {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  if (result.error !== undefined || result.status !== 0) return null;
  return result.stdout ?? '';
}

/**
 * D7: whether the latest gate report still matches the current HEAD/worktree.
 * Checked only when gate-latest.json exists; no report is not a failure (a new
 * project may not have run the gate yet).
 */
function checkGateFreshness(root: string): DoctorCheck | null {
  const reportPath = join(root, DEFAULT_GATE_REPORT_RELATIVE);
  if (!existsSync(reportPath)) return null;

  let text: string;
  try {
    text = readFileSync(reportPath, 'utf8');
  } catch {
    return { id: 'D7', status: 'warn', message: 'gate report exists but cannot be read', path: reportPath };
  }

  const headText = gitText(root, ['rev-parse', 'HEAD']);
  const statusText = gitText(root, ['status', '--porcelain', '-uall']);
  if (headText === null || statusText === null) {
    return {
      id: 'D7',
      status: 'warn',
      message: 'cannot read git status; cannot tell whether the gate report applies',
      path: reportPath,
    };
  }
  const head = headText.trim();
  if (head === '') {
    return { id: 'D7', status: 'warn', message: 'HEAD is empty; cannot tell whether the gate report applies', path: reportPath };
  }

  const runLogRelative = toPosixRelative(root, join(root, RUN_LOG_RELATIVE));
  const snapshot = worktreeSnapshot(
    statusText,
    toPosixRelative(root, reportPath),
    runLogRelative,
  );
  const fact = parseGateReportFact(text, reportPath, {
    head,
    worktreeHash: snapshot.hash,
  });

  if (fact.status !== 'present') {
    return {
      id: 'D7',
      status: 'warn',
      message: 'gate report cannot be parsed or read; cannot tell whether it applies',
      path: reportPath,
    };
  }
  if (fact.applicability === 'stale') {
    return {
      id: 'D7',
      status: 'warn',
      message: 'the latest gate run is stale (report HEAD/worktree does not match the current state)',
      path: reportPath,
    };
  }
  if (fact.ok !== true) {
    return {
      id: 'D7',
      status: 'warn',
      message: 'the latest gate run did not pass',
      path: reportPath,
    };
  }
  if (fact.applicability !== 'current') {
    return {
      id: 'D7',
      status: 'warn',
      message: 'cannot tell whether the gate report matches the current code',
      path: reportPath,
    };
  }
  return {
    id: 'D7',
    status: 'ok',
    message: 'the latest gate run matches the current code',
    path: reportPath,
  };
}

/**
 * D9: optional per-role isolation declaration preflight. Absent declaration keeps
 * the historical doctor check list unchanged; when present it is validated
 * read-only (no sockets bound, no leases acquired, no workspace created) and
 * reports only runtime variable names/presence, never values.
 */
function checkEnvironmentIsolation(root: string): DoctorCheck | null {
  const path = join(root, ENVIRONMENT_ISOLATION_RELATIVE);
  if (!existsSync(path)) return null;

  let parsed: unknown;
  try {
    const text = readFileSync(path, 'utf8');
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      return {
        id: 'D9',
        status: 'fail',
        message: `environment isolation declaration is not valid JSON: ${errorMessage(error)}`,
        path,
      };
    }
  } catch (error) {
    return {
      id: 'D9',
      status: 'fail',
      message: `environment isolation declaration is not readable: ${errorMessage(error)}`,
      path,
    };
  }

  let declaration: ReturnType<typeof parseEnvironmentIsolation>;
  try {
    declaration = parseEnvironmentIsolation(parsed);
  } catch (error) {
    if (error instanceof EnvironmentIsolationError) {
      return {
        id: 'D9',
        status: 'fail',
        message: `environment isolation declaration is invalid: ${error.message} Hint: ${error.hint}`,
        path,
      };
    }
    return {
      id: 'D9',
      status: 'fail',
      message: `environment isolation declaration is invalid: ${errorMessage(error)}`,
      path,
    };
  }

  const headText = gitText(root, ['rev-parse', 'HEAD']);
  const observedHead = headText === null || headText.trim() === '' ? null : headText.trim();
  const report = validateEnvironmentIsolation(declaration, {
    baseDir: root,
    env: process.env,
    observedTarget: { root, head: observedHead },
  });
  if (!report.ok) {
    const details = report.issues.map((issue) => `${issue.code}: ${issue.message}`).join('; ');
    return {
      id: 'D9',
      status: 'fail',
      message: `environment isolation preflight failed: ${details}`,
      path,
    };
  }
  return {
    id: 'D9',
    status: 'ok',
    message: `environment isolation preflight passed (${report.roles.length} role(s); offline and clock strategies declared)`,
    path,
  };
}

function summarize(checks: DoctorCheck[]): DoctorSummary {
  const summary: DoctorSummary = { ok: 0, warn: 0, fail: 0 };
  for (const check of checks) summary[check.status] += 1;
  return summary;
}

/**
 * Read-only self-check: config, kit path/version, directory conventions, and
 * optional index drift. `--fix` creates only the three missing engineering
 * directories; it writes no files, does not create review, and does not change
 * versions.
 */
export function doctor(options: DoctorOptions): DoctorReport {
  const root = resolve(options.dir);
  if (!existsSync(root)) {
    throw new DoctorInputError(`project directory does not exist: ${root}`, {
      path: root,
      hint: 'Point --dir at an existing project directory, or omit --dir to use the current directory.',
    });
  }
  if (!isDirectory(root)) {
    throw new DoctorInputError(`--dir is not a directory: ${root}`, {
      path: root,
      hint: 'Point --dir at a project directory, not a file.',
    });
  }

  const { config, check: configCheck } = checkConfig(root);
  const configPath = join(root, '.flow.json');
  let homeCheck: ReturnType<typeof checkHome>;
  try {
    homeCheck = checkHome();
  } catch (error) {
    if (error instanceof FlowHomeError) {
      throw new DoctorInputError(`FLOW_HOME is unusable: ${error.message}`, {
        hint: error.hint,
      });
    }
    throw error;
  }
  const checks: DoctorCheck[] = [
    configCheck,
    ...checkKit(config, root, configPath),
    checkRequiredDirs(root, options.fix === true),
    checkReviewDir(root),
    homeCheck.check,
  ];
  const isolationCheck = checkEnvironmentIsolation(root);
  if (isolationCheck !== null) checks.push(isolationCheck);
  const gateFreshness = checkGateFreshness(root);
  if (gateFreshness !== null) checks.push(gateFreshness);
  if (options.checkIndex !== undefined) {
    checks.push(checkIndexDrift(root, options.checkIndex));
  }

  const summary = summarize(checks);
  return { ok: summary.fail === 0, checks, summary, home: homeCheck.home };
}

/** Human-readable output; uses the same checks/summary as `--json`. */
export function renderDoctor(report: DoctorReport): string[] {
  const lines = report.checks.map((check) => {
    const location = check.path === undefined ? '' : ` (${check.path})`;
    return `[${check.status}] ${check.id} ${check.message}${location}`;
  });
  const { ok, warn, fail } = report.summary;
  lines.push(`ok=${ok} warn=${warn} fail=${fail}`);
  return lines;
}
