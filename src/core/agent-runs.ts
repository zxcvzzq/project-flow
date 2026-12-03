/** Shared dispatch ledger for reporting, feedback and model selection. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FailureKind } from './models.ts';

export const AGENT_RUN_LOG_RELATIVE = join('docs', 'engineering', 'evidence', 'agent-runs.jsonl');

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

/** One ledger row per agent dispatch: who (role/model/executor) did what on which task. */
export interface AgentRunEntry {
  schemaVersion: 1;
  at: string;
  runId: string;
  taskId: string;
  role: string;
  reviewer?: string;
  profile: string;
  model: string;
  /** Exact configured identity, present on new runs. `model` is the local alias. */
  modelName?: string;
  agent?: string;
  effort?: string;
  executor: string;
  attempt: number;
  exitCode: number;
  failure: FailureKind | 'none';
  signal: string;
  durationMs: number;
  receiptPath: string;
  delivered?: boolean;
  ok?: boolean;
  deliveryFailure?: string;
}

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
function projectAgentRunEntry(
  value: Record<string, unknown>,
  includeModelIdentity: boolean,
): AgentRunEntry | null {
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

  const { agent, modelName, effort } = value;
  if (includeModelIdentity) {
    if (modelName !== undefined && !isNonEmptyString(modelName)) return null;
    if (effort !== undefined && (!isNonEmptyString(effort) || modelName === undefined)) return null;
    if (agent !== undefined && (!isNonEmptyString(agent) || modelName === undefined)) return null;
    if (modelName !== undefined && !Number.isFinite(Date.parse(at))) return null;
  }

  const projected: AgentRunEntry = {
    schemaVersion: 1,
    at,
    runId,
    taskId,
    role,
    ...(reviewer !== undefined ? { reviewer } : {}),
    profile,
    model,
    ...(includeModelIdentity && typeof modelName === 'string' ? { modelName } : {}),
    ...(includeModelIdentity && typeof agent === 'string' ? { agent } : {}),
    ...(includeModelIdentity && typeof effort === 'string' ? { effort } : {}),
    executor,
    attempt,
    exitCode,
    failure,
    signal,
    durationMs,
    receiptPath,
    ...(typeof value.delivered === 'boolean' ? { delivered: value.delivered } : {}),
    ...(typeof value.ok === 'boolean' ? { ok: value.ok } : {}),
    ...(isNonEmptyString(value.deliveryFailure) ? { deliveryFailure: value.deliveryFailure } : {}),
  };
  return projected;
}

/** Parse ledger text: skip blank lines without counting them; only count bad lines. */
function parseAgentRunEntries(text: string, includeModelIdentity: boolean): AgentRunParseResult {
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
    const projected = projectAgentRunEntry(parsed, includeModelIdentity);
    if (projected === null) {
      invalid += 1;
      continue;
    }
    records.push(projected);
  }
  return { records, invalid };
}

/**
 * Parse ledger text with the same rules as `readAgentRunRecords` (blank lines skipped, bad lines counted).
 * Entry point for readers that already hold the text (project-status projection); no fs access.
 */
export function parseAgentRunLedgerText(text: string, includeModelIdentity = true): AgentRunParseResult {
  return parseAgentRunEntries(text, includeModelIdentity);
}

function agentRunsPath(projectDir: string): string {
  return join(projectDir, AGENT_RUN_LOG_RELATIVE);
}

/** Read the ledger; return an empty result when missing. Throws AgentRunsInputError on read failure. */
export function readAgentRunRecords(
  projectDir: string,
  includeModelIdentity = false,
): ReadAgentRunRecordsResult {
  const path = agentRunsPath(projectDir);

  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT') return { path, exists: false, records: [], invalid: 0 };
    throw new AgentRunsInputError(
      `Cannot read the dispatch ledger${code === undefined ? '' : ` (${code})`}.`,
      'Make sure the ledger is readable, then retry.',
      path,
    );
  }
  const parsed = parseAgentRunEntries(text, includeModelIdentity);
  return { path, exists: true, records: parsed.records, invalid: parsed.invalid };
}

export function isSuccessfulAgentRun(record: AgentRunEntry): boolean {
  return record.exitCode === 0 && record.failure === 'none';
}
