/**
 * Pure functions for the run log (runs.jsonl): record type, runId, actor, parse,
 * filter, stats and pruning.
 *
 * The log is append-only, one JSON per line, one record per run. It records only
 * "what ran, who ran it, what state the code/config was in, and how it ended"; it
 * does not record environment variables or command output. IO lives in
 * `src/commands/run-log.ts`; this module reads no files, prints nothing and exits
 * nowhere.
 */

import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

/** Default log location (relative to the project root); same directory as gate-latest.json so they archive together. */
export const RUN_LOG_RELATIVE = join('docs', 'engineering', 'evidence', 'runs.jsonl');

export const RUN_LOG_SCHEMA_VERSION = 1;
export const DEFAULT_RUN_LOG_KEEP = 500;

export interface RunLogStep {
  id: string;
  name: string;
  status: string;
  exitCode: number | null;
  durationMs: number;
}

export interface RunLogRecord {
  schemaVersion: 1;
  /** Short run ID (8 hex chars) shared with the gate report and error envelope. */
  runId: string;
  /** Run start time, ISO-8601 UTC. */
  ts: string;
  command: string;
  argv: string[];
  cwd: string;
  /** Local OS user or CI actor. */
  actor: string;
  ci: boolean;
  head: string | null;
  worktreeHash: string | null;
  worktreeDirty: boolean;
  configHash: string | null;
  ok: boolean;
  durationMs: number;
  steps: RunLogStep[];
  toolVersion: string;
}

export interface RunLogStat {
  command: string;
  total: number;
  ok: number;
  /** Success rate (percentage, one decimal place). */
  successRate: number;
  p50Ms: number;
  p95Ms: number;
  lastFailureAt: string | null;
}

export interface RunLogFilter {
  /** `YYYY-MM-DD` or a full ISO timestamp; compared against the ts prefix. */
  since?: string;
  actor?: string;
  command?: string;
}

/** 8 hex chars; 4 random bytes by default. Tests may inject deterministic bytes. */
export function createRunId(random: (size: number) => Buffer = randomBytes): string {
  return random(4).toString('hex');
}

/** Local user / CI actor; in CI, prefer GitHub Actions' actor. */
export function detectActor(env: NodeJS.ProcessEnv = process.env): {
  actor: string;
  ci: boolean;
} {
  const ci = env.GITHUB_ACTIONS === 'true' || env.CI === 'true' || env.CI === '1';
  const candidates = [env.GITHUB_ACTOR, env.USER, env.USERNAME];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      return { actor: candidate.trim(), ci };
    }
  }
  return { actor: 'unknown', ci };
}

export function serializeRunLog(record: RunLogRecord): string {
  return `${JSON.stringify(record)}\n`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRunLogStep(value: unknown): value is RunLogStep {
  if (!isObject(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.status === 'string' &&
    (value.exitCode === null || typeof value.exitCode === 'number') &&
    typeof value.durationMs === 'number'
  );
}

function isRunLogRecord(value: unknown): value is RunLogRecord {
  if (!isObject(value)) return false;
  return (
    value.schemaVersion === RUN_LOG_SCHEMA_VERSION &&
    typeof value.runId === 'string' &&
    value.runId !== '' &&
    typeof value.ts === 'string' &&
    typeof value.command === 'string' &&
    Array.isArray(value.argv) &&
    value.argv.every((item) => typeof item === 'string') &&
    typeof value.cwd === 'string' &&
    typeof value.actor === 'string' &&
    typeof value.ci === 'boolean' &&
    (value.head === null || typeof value.head === 'string') &&
    (value.worktreeHash === null || typeof value.worktreeHash === 'string') &&
    typeof value.worktreeDirty === 'boolean' &&
    (value.configHash === null || typeof value.configHash === 'string') &&
    typeof value.ok === 'boolean' &&
    typeof value.durationMs === 'number' &&
    Array.isArray(value.steps) &&
    value.steps.every(isRunLogStep) &&
    typeof value.toolVersion === 'string'
  );
}

export interface ParseRunLogResult {
  records: RunLogRecord[];
  /** Lines that cannot be parsed or are incomplete; reading continues and the command layer reports this count. */
  invalid: number;
}

/** Text -> records; skip blank lines, count bad lines, never throw (the log must remain usable with bad lines). */
export function parseRunLog(text: string): ParseRunLogResult {
  const records: RunLogRecord[] = [];
  let invalid = 0;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRunLogRecord(parsed)) records.push(parsed);
      else invalid += 1;
    } catch {
      invalid += 1;
    }
  }
  return { records, invalid };
}

export function filterRunRecords(
  records: readonly RunLogRecord[],
  filter: RunLogFilter = {},
): RunLogRecord[] {
  return records.filter((record) => {
    if (filter.since !== undefined) {
      const key = filter.since.length === 10 ? record.ts.slice(0, 10) : record.ts;
      if (key < filter.since) return false;
    }
    if (filter.actor !== undefined && record.actor.toLowerCase() !== filter.actor.toLowerCase()) {
      return false;
    }
    if (filter.command !== undefined && record.command !== filter.command) return false;
    return true;
  });
}

/** The most recent `limit` records, keeping time order (old -> new); a non-positive limit returns empty. */
export function takeRecentRunRecords(
  records: readonly RunLogRecord[],
  limit: number,
): RunLogRecord[] {
  if (limit <= 0) return [];
  return records.slice(Math.max(0, records.length - limit));
}

function percentile(sorted: readonly number[], ratio: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return Math.round(sorted[index] ?? 0);
}

/** Group by command: count, success rate, P50/P95 and latest failure time; sorted by command name ascending. */
export function computeRunStats(records: readonly RunLogRecord[]): RunLogStat[] {
  const groups = new Map<string, RunLogRecord[]>();
  for (const record of records) {
    const list = groups.get(record.command);
    if (list === undefined) groups.set(record.command, [record]);
    else list.push(record);
  }

  const stats: RunLogStat[] = [];
  for (const [command, list] of [...groups.entries()].sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  )) {
    const durations = list.map((record) => record.durationMs).sort((left, right) => left - right);
    const ok = list.filter((record) => record.ok).length;
    const failures = list.filter((record) => !record.ok).map((record) => record.ts).sort();
    stats.push({
      command,
      total: list.length,
      ok,
      successRate: Math.round((ok / list.length) * 1000) / 10,
      p50Ms: percentile(durations, 0.5),
      p95Ms: percentile(durations, 0.95),
      lastFailureAt: failures.length === 0 ? null : (failures[failures.length - 1] ?? null),
    });
  }
  return stats;
}

/** Keep the most recent `keep` records; a non-positive keep clears the log. */
export function pruneRunRecords(
  records: readonly RunLogRecord[],
  keep: number,
): RunLogRecord[] {
  if (keep <= 0) return [];
  return records.slice(Math.max(0, records.length - keep));
}
