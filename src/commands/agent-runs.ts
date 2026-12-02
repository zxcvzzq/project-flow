/**
 * Read-only query layer for the dispatch ledger: reads
 * `<project>/docs/engineering/evidence/agent-runs.jsonl`, projects it onto
 * AgentRunEntry, filters it and orders it newest first. It never writes the
 * ledger, edits task packages or starts executors.
 *
 * - A missing ledger is not an error: returns exists=false and the command
 *   layer treats it as an empty result;
 * - Bad lines (not JSON / missing schemaVersion / wrong field type) are only
 *   counted, never fatal;
 * - Extra fields are dropped so non-contract fields never leak to callers;
 * - No stack traces; the CLI maps read errors to the error envelope.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AGENT_RUN_LOG_RELATIVE } from './run.ts';
import type { AgentRunEntry } from './run.ts';

export class AgentRunsInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'AgentRunsInputError';
    this.hint = hint;
    this.path = path;
  }
}

export const DEFAULT_AGENT_RUNS_LIMIT = 20;

export interface AgentRunParseResult {
  records: AgentRunEntry[];
  invalid: number;
}

export interface ReadAgentRunRecordsResult {
  path: string;
  exists: boolean;
  records: AgentRunEntry[];
  invalid: number;
}

export interface AgentRunsFilter {
  taskId?: string;
  role?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isFailureKind(value: unknown): value is AgentRunEntry['failure'] {
  return value === 'quota' || value === 'auth' || value === 'other' || value === 'none';
}

/** Validate one record and project it onto AgentRunEntry; null when invalid. */
function projectAgentRunEntry(value: Record<string, unknown>): AgentRunEntry | null {
  if (value.schemaVersion !== 1) return null;

  const { at, runId, taskId, role, profile, model, executor, receiptPath } = value;
  if (
    !isNonEmptyString(at) ||
    !isNonEmptyString(runId) ||
    !isNonEmptyString(taskId) ||
    !isNonEmptyString(role) ||
    !isNonEmptyString(profile) ||
    !isNonEmptyString(model) ||
    !isNonEmptyString(executor) ||
    !isNonEmptyString(receiptPath)
  ) {
    return null;
  }

  const reviewer = value.reviewer;
  if (reviewer !== undefined && !isNonEmptyString(reviewer)) return null;

  const attempt = value.attempt;
  if (typeof attempt !== 'number' || !Number.isInteger(attempt) || attempt < 1) return null;

  const exitCode = value.exitCode;
  if (typeof exitCode !== 'number' || !Number.isInteger(exitCode)) return null;

  const failure = value.failure;
  if (!isFailureKind(failure)) return null;

  const signal = value.signal;
  if (typeof signal !== 'string') return null;

  const durationMs = value.durationMs;
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) return null;

  const projected: AgentRunEntry = {
    schemaVersion: 1,
    at,
    runId,
    taskId,
    role,
    ...(reviewer !== undefined ? { reviewer } : {}),
    profile,
    model,
    executor,
    attempt,
    exitCode,
    failure,
    signal,
    durationMs,
    receiptPath,
  };
  return projected;
}

/** Parse ledger text: skip blank lines without counting them; only count bad lines. */
export function parseAgentRunEntries(text: string): AgentRunParseResult {
  const records: AgentRunEntry[] = [];
  let invalid = 0;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      invalid += 1;
      continue;
    }
    if (!isObject(parsed)) {
      invalid += 1;
      continue;
    }
    const projected = projectAgentRunEntry(parsed);
    if (projected === null) {
      invalid += 1;
      continue;
    }
    records.push(projected);
  }
  return { records, invalid };
}

export function agentRunsPath(projectDir: string): string {
  return join(projectDir, AGENT_RUN_LOG_RELATIVE);
}

/** Read the ledger; return an empty result when missing. Throws AgentRunsInputError on read failure. */
export function readAgentRunRecords(projectDir: string): ReadAgentRunRecordsResult {
  const path = agentRunsPath(projectDir);
  if (!existsSync(path)) return { path, exists: false, records: [], invalid: 0 };

  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new AgentRunsInputError(
      `Cannot read the dispatch ledger${code === undefined ? '' : ` (${code})`}.`,
      'Make sure the ledger is readable, then retry.',
      path,
    );
  }
  const parsed = parseAgentRunEntries(text);
  return { path, exists: true, records: parsed.records, invalid: parsed.invalid };
}

/** --task/--role are exact matches; an omitted dimension is not filtered. */
export function filterAgentRunRecords(
  records: readonly AgentRunEntry[],
  filter: AgentRunsFilter,
): AgentRunEntry[] {
  return records.filter(
    (record) =>
      (filter.taskId === undefined || record.taskId === filter.taskId) &&
      (filter.role === undefined || record.role === filter.role),
  );
}

/** Order by at descending; for equal timestamps reverse file order (latest write first). */
export function orderAgentRunRecordsNewestFirst(records: readonly AgentRunEntry[]): AgentRunEntry[] {
  return records
    .map((record, index) => ({ record, index }))
    .sort((a, b) => {
      if (a.record.at !== b.record.at) return a.record.at < b.record.at ? 1 : -1;
      return b.index - a.index;
    })
    .map((item) => item.record);
}

export function takeAgentRunRecords(records: readonly AgentRunEntry[], limit: number): AgentRunEntry[] {
  return records.slice(0, limit);
}

/** One human-readable line: all required fields; failure only when not none, reviewer only when present. */
export function renderAgentRunLine(record: AgentRunEntry): string {
  const parts = [
    record.at,
    `runId=${record.runId}`,
    `taskId=${record.taskId}`,
    `role=${record.role}`,
    ...(record.reviewer !== undefined ? [`reviewer=${record.reviewer}`] : []),
    `profile=${record.profile}`,
    `model=${record.model}`,
    `executor=${record.executor}`,
    `attempt=${record.attempt}`,
    `exitCode=${record.exitCode}`,
  ];
  if (record.failure !== 'none') parts.push(`failure=${record.failure}`);
  return parts.join('  ');
}
