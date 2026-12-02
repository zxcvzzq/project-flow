/**
 * Pure functions for gate orchestration: config parsing, report types, worktree
 * hashing, human-readable rendering and output tail truncation.
 * No file reads, no command execution, no printing, no exits; execution and IO
 * live in the command layer.
 *
 * The gate implements no checks itself: every command comes from the local
 * `gate.json`, runs in order and stops at the first failure.
 */

import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';

/** Default gate report location (relative to the project root); handoff reads it too. */
export const DEFAULT_GATE_REPORT_RELATIVE = join(
  'docs',
  'engineering',
  'evidence',
  'gate-latest.json',
);

/** Default `timeoutMs`; config may override it. */
export const DEFAULT_STEP_TIMEOUT_MS = 120_000;

/** Keep only the tail of stdout/stderr so long logs cannot blow up the report. */
export const GATE_TAIL_LIMIT = 4000;

export interface GateConfigStep {
  id: string;
  name: string;
  command: string;
  timeoutMs: number;
}

export interface GateConfig {
  steps: GateConfigStep[];
}

/** A `--dry-run` preview step: same shape as a config step, without execution results. */
export type GateDryRunStep = GateConfigStep;

/**
 * The `--dry-run` preview object; `dryRun` is always true so it cannot be
 * mistaken for an execution report. It has no head/ok/ranAt execution fields:
 * a preview runs nothing and reaches no conclusion.
 */
export interface GateDryRunPlan {
  dryRun: true;
  /** The config file actually read (absolute path). */
  configPath: string;
  /** Where the report would be written on a normal run; dry-run writes nothing. */
  reportPath: string;
  steps: GateDryRunStep[];
}

export type GateStepStatus = 'passed' | 'failed' | 'skipped';

export interface GateStepReport {
  id: string;
  name: string;
  command: string;
  status: GateStepStatus;
  /** null when skipped, timed out, or killed by a signal. */
  exitCode: number | null;
  durationMs: number;
  stdoutTail: string;
  stderrTail: string;
}

export interface GateReport {
  /** Short run ID shared with the run log and error envelope. Older reports may omit it. */
  runId?: string;
  /** Full commit SHA; null when not a git repo or the read fails. */
  head: string | null;
  /** sha256 of raw `git status --porcelain` with report files excluded; null when not a git repo or the read fails. */
  worktreeHash: string | null;
  /** Whether the worktree changed after excluding report files; false when not a git repo or the read fails. */
  worktreeDirty: boolean;
  /** sha256 of the raw gate.json text (not the formatted object). */
  configHash: string;
  /** Version from the paired standard document title (such as v1.1); null when unreadable. */
  standardVersion: string | null;
  /** kit.version from `.flow.json` (the kit version); null when the read fails. */
  kitVersion: string | null;
  /** Execution start time, ISO-8601. */
  ranAt: string;
  ok: boolean;
  steps: GateStepReport[];
}

/** Full sha256 hex (lowercase); an empty string is hashed as usual. */
export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** Absolute path -> POSIX path relative to `fromDir`; aligns report paths with porcelain lines. */
export function toPosixRelative(fromDir: string, targetPath: string): string {
  return relative(fromDir, targetPath).split(sep).join('/');
}

/**
 * Path quoting as git produces with the default `core.quotePath=true` (non-ASCII
 * bytes written as octal UTF-8). Used only to compare report-file lines; this is
 * not a general porcelain parser.
 */
function quoteGitPath(path: string): string {
  let quoted = '"';
  for (const byte of Buffer.from(path, 'utf8')) {
    switch (byte) {
      case 0x07:
        quoted += '\\a';
        break;
      case 0x08:
        quoted += '\\b';
        break;
      case 0x09:
        quoted += '\\t';
        break;
      case 0x0a:
        quoted += '\\n';
        break;
      case 0x0b:
        quoted += '\\v';
        break;
      case 0x0c:
        quoted += '\\f';
        break;
      case 0x0d:
        quoted += '\\r';
        break;
      case 0x22:
        quoted += '\\"';
        break;
      case 0x5c:
        quoted += '\\\\';
        break;
      default:
        quoted +=
          byte < 0x20 || byte >= 0x7f
            ? `\\${byte.toString(8).padStart(3, '0')}`
            : String.fromCharCode(byte);
    }
  }
  return `${quoted}"`;
}

/** Whether a porcelain line points at `rel` (both sides of a rename; accepts git's quoted form). */
function porcelainLineMatches(line: string, rel: string): boolean {
  if (rel === '' || line.length < 4) return false;
  const body = line.slice(3);
  const paths = body.includes(' -> ') ? body.split(' -> ') : [body];
  const quoted = quoteGitPath(rel);
  return paths.some((entry) => entry === rel || entry === quoted);
}

/**
 * Remove the report file's own lines from raw `git status --porcelain` (all other
 * bytes and newlines are preserved). The report is a gate artifact; it must not
 * make the gate judge its own output as "worktree changed". When the report is
 * outside the repo, `reportRelativePath` starts with `..` and matches no porcelain line.
 */
export function excludeWorktreePath(
  statusText: string,
  reportRelativePath: string | null,
  extraRelativePath: string | null = null,
): string {
  const excluded = [reportRelativePath, extraRelativePath].filter(
    (item): item is string => item !== null && item !== '',
  );
  if (excluded.length === 0) return statusText;
  return statusText
    .split('\n')
    .filter((line) => !excluded.some((path) => porcelainLineMatches(line, path)))
    .join('\n');
}

export interface WorktreeSnapshot {
  /** Raw porcelain text with report files excluded. */
  status: string;
  hash: string;
  dirty: boolean;
}

/** Build a comparable worktree snapshot from raw porcelain text. */
export function worktreeSnapshot(
  statusText: string,
  reportRelativePath: string | null,
  extraRelativePath: string | null = null,
): WorktreeSnapshot {
  const status = excludeWorktreePath(statusText, reportRelativePath, extraRelativePath);
  return { status, hash: sha256Text(status), dirty: status.trim() !== '' };
}

/** Config format error; the command layer adds the config path and maps it to exit code 2. */
export class GateConfigError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'GateConfigError';
    this.hint = hint;
  }
}

function fail(message: string, hint: string): never {
  throw new GateConfigError(message, hint);
}

function requireNonEmptyString(
  record: Record<string, unknown>,
  key: string,
  label: string,
): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    return fail(`Step field ${label} must be a non-empty string.`, `Set ${label} on every step; do not leave it empty.`);
  }
  return value;
}

/**
 * Parse `gate.json`: a non-empty `steps` array; each step's id/name/command is a
 * non-empty string; timeoutMs is optional (positive integer, default 120000).
 * Unknown fields are ignored.
 */
export function parseGateConfig(text: string): GateConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return fail(
      `gate config is not valid JSON: ${reason}`,
      'Check the quotes, commas and brackets in gate.json; comments are not allowed.',
    );
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return fail('gate config top level must be an object.', 'Write the top level as {"steps": [...]}.');
  }

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.steps)) {
    return fail('gate config is missing the steps array.', 'Add a steps array at the top level; each step needs id, name and command.');
  }
  if (record.steps.length === 0) {
    return fail('gate config steps must not be empty.', 'Add at least one step; otherwise the gate has nothing to run.');
  }

  const steps: GateConfigStep[] = [];
  for (let index = 0; index < record.steps.length; index += 1) {
    const rawStep: unknown = record.steps[index];
    if (rawStep === null || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
      return fail(
        `gate config step ${index + 1} must be an object.`,
        'Write each step as a {"id","name","command"} object.',
      );
    }
    const step = rawStep as Record<string, unknown>;
    const id = requireNonEmptyString(step, 'id', 'id');
    const name = requireNonEmptyString(step, 'name', 'name');
    const command = requireNonEmptyString(step, 'command', 'command');

    let timeoutMs = DEFAULT_STEP_TIMEOUT_MS;
    if (Object.hasOwn(step, 'timeoutMs')) {
      const value = step.timeoutMs;
      if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value <= 0
      ) {
        return fail(
          `gate config step ${index + 1} (${id}) timeoutMs must be a positive integer.`,
          'timeoutMs is in milliseconds, for example 120000; omit it to default to 120000.',
        );
      }
      timeoutMs = value;
    }

    steps.push({ id, name, command, timeoutMs });
  }

  return { steps };
}

/** Keep only the tail of the text; return it unchanged when its length is within the limit. */
export function tailText(text: string, limit = GATE_TAIL_LIMIT): string {
  if (text.length <= limit) return text;
  return text.slice(-limit);
}

/** Derive the report verdict from completed steps: ok only when all passed. */
export function isGateOk(steps: readonly GateStepReport[]): boolean {
  return steps.every((step) => step.status === 'passed');
}

/** Human-readable: one line per step plus a summary; skipped steps have no exit code and show `-`. */
export function renderGateHuman(report: GateReport): string[] {
  const lines = report.steps.map((step) => {
    const exit = step.exitCode === null ? '-' : String(step.exitCode);
    return `[${step.status}] ${step.id} ${step.name} (exit=${exit})`;
  });

  let passed = 0;
  let failed = 0;
  let skipped = 0;
  for (const step of report.steps) {
    if (step.status === 'passed') passed += 1;
    else if (step.status === 'failed') failed += 1;
    else skipped += 1;
  }
  lines.push(
    `Steps: ${report.steps.length} (passed ${passed}, failed ${failed}, skipped ${skipped})`,
  );

  if (report.ok) {
    lines.push('Gate passed.');
  } else {
    const firstFailed = report.steps.find((step) => step.status === 'failed');
    lines.push(
      firstFailed === undefined
        ? 'Gate failed.'
        : `Gate failed: first failing step ${firstFailed.id} (${firstFailed.name}).`,
    );
  }
  return lines;
}

/**
 * Human-readable `--dry-run` preview.
 * The first and last lines both say nothing runs, so preview output is not
 * mistaken for a gate result.
 */
export function renderGateDryRunHuman(plan: GateDryRunPlan): string[] {
  const lines = [
    'dry-run: preview only; no step runs, gate-latest.json is not written, and runs.jsonl is not appended.',
    `config: ${plan.configPath}`,
    `report (not written): ${plan.reportPath}`,
    `Steps that would run (${plan.steps.length}):`,
  ];
  for (const step of plan.steps) {
    lines.push(`  [dry-run] ${step.id} ${step.name} (timeout=${step.timeoutMs}ms)`);
    lines.push(`    command: ${step.command}`);
  }
  lines.push('This is only a preview; remove --dry-run to run the gate.');
  return lines;
}
