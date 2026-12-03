import { linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isSuccessfulAgentRun, readAgentRunRecords } from '../core/agent-runs.ts';
import type { AgentRunEntry } from '../core/agent-runs.ts';
import type { ReviewScore } from '../core/model-routing.ts';

const FEEDBACK_RELATIVE = join('docs', 'engineering', 'evidence', 'model-feedback');
const RUN_ID = /^[a-z0-9][a-z0-9_-]{0,95}$/;

type FeedbackOutcome = 'accepted' | 'changes-requested';
type FeedbackRun = Pick<
  AgentRunEntry,
  'runId' | 'attempt' | 'at' | 'taskId' | 'role' | 'profile' | 'model' | 'modelName' | 'agent' | 'effort' | 'executor' | 'receiptPath'
>;

interface ModelFeedbackRecord {
  schemaVersion: 1;
  createdAt: string;
  run: FeedbackRun;
  outcome: FeedbackOutcome;
  reason: string;
}

export class ModelFeedbackError extends Error {
  readonly path: string;

  constructor(message: string, path: string) {
    super(message);
    this.name = 'ModelFeedbackError';
    this.path = path;
  }
}

function isOutcome(value: unknown): value is FeedbackOutcome {
  return value === 'accepted' || value === 'changes-requested';
}

function feedbackPath(dir: string, runId: string): string {
  return join(dir, FEEDBACK_RELATIVE, runId + '.json');
}

function feedbackRun(entry: AgentRunEntry): FeedbackRun {
  const { runId, attempt, at, taskId, role, profile, model, modelName, agent, effort, executor, receiptPath } = entry;
  return {
    runId, attempt, at, taskId, role, profile, model, executor, receiptPath,
    ...(modelName !== undefined ? { modelName } : {}),
    ...(agent !== undefined ? { agent } : {}),
    ...(effort !== undefined ? { effort } : {}),
  };
}

function parseFeedback(text: string, entry: AgentRunEntry): ModelFeedbackRecord | null {
  try {
    const value: Partial<ModelFeedbackRecord> | null = JSON.parse(text);
    if (value === null || value.schemaVersion !== 1 || !isOutcome(value.outcome)) return null;
    if (typeof value.reason !== 'string' || value.reason.trim() === '') return null;
    if (typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt))) return null;
    const run = feedbackRun(entry);
    if (!isDeepStrictEqual(value.run, run)) return null;
    return { schemaVersion: 1, createdAt: value.createdAt, outcome: value.outcome, reason: value.reason, run };
  } catch {
    return null;
  }
}

function readFeedback(path: string, entry: AgentRunEntry): ModelFeedbackRecord | null | undefined {
  try {
    return parseFeedback(readFileSync(path, 'utf8'), entry);
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'ENOENT') return undefined;
    throw new ModelFeedbackError(`Cannot read model feedback (${code ?? 'unknown error'}).`, path);
  }
}

/** Score only a review bound to this exact successful attempt. */
export function readModelReviewScore(dir: string, entry: AgentRunEntry): ReviewScore | 'invalid' {
  if (!RUN_ID.test(entry.runId)) return 'invalid';
  const record = readFeedback(feedbackPath(dir, entry.runId), entry);
  if (record === null) return 'invalid';
  if (record === undefined) return 0;
  return record.outcome === 'accepted' ? 4 : -4;
}

/** Publish a complete file without an overwrite race. The temporary file is on the same volume. */
function publishFeedback(path: string, record: ModelFeedbackRecord): boolean {
  const directory = dirname(path);
  let temporaryDir: string | undefined;
  try {
    mkdirSync(directory, { recursive: true });
    temporaryDir = mkdtempSync(join(directory, '.pending-'));
    const staged = join(temporaryDir, 'review.json');
    writeFileSync(staged, JSON.stringify(record) + '\n', { flag: 'wx', mode: 0o600 });
    try {
      linkSync(staged, path);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
      throw error;
    }
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    throw new ModelFeedbackError(`Cannot write model feedback (${code ?? 'unknown error'}).`, path);
  } finally {
    if (temporaryDir !== undefined) {
      try {
        rmSync(temporaryDir, { recursive: true, force: true });
      } catch {
        // A staged file cannot be used as model feedback.
      }
    }
  }
}

export function recordModelFeedback(
  dir: string,
  runId: string,
  outcome: string,
  reason: string,
): { created: boolean; path: string; record: ModelFeedbackRecord; invalidLedgerRows: number } {
  if (!RUN_ID.test(runId)) {
    throw new ModelFeedbackError('--run must be a valid run ID from flow runs.', dir);
  }
  if (!isOutcome(outcome)) {
    throw new ModelFeedbackError('--outcome must be accepted or changes-requested.', dir);
  }
  const trimmedReason = reason.trim();
  if (trimmedReason === '') throw new ModelFeedbackError('--reason must be non-empty.', dir);

  const ledger = readAgentRunRecords(dir, true);
  const attempts = ledger.records.filter((entry) => entry.runId === runId);
  if (attempts.length === 0) throw new ModelFeedbackError(`Run "${runId}" was not found in the dispatch ledger.`, ledger.path);
  const successes = attempts.filter(isSuccessfulAgentRun);
  if (successes.length === 0) {
    throw new ModelFeedbackError(`Run "${runId}" has no successful attempt to review.`, ledger.path);
  }
  const success = successes[0]!;
  const ambiguous = successes.length !== 1 ||
    new Set(attempts.map(({ attempt }) => attempt)).size !== attempts.length ||
    attempts.some((entry) =>
      entry.taskId !== success.taskId || entry.role !== success.role || entry.profile !== success.profile ||
      entry.receiptPath !== success.receiptPath || entry.attempt > success.attempt
    );
  if (ambiguous) throw new ModelFeedbackError(`Run "${runId}" is ambiguous in the dispatch ledger.`, ledger.path);

  const path = feedbackPath(dir, runId);
  const record: ModelFeedbackRecord = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    run: feedbackRun(success),
    outcome,
    reason: trimmedReason,
  };
  if (publishFeedback(path, record)) return { created: true, path, record, invalidLedgerRows: ledger.invalid };

  const existing = readFeedback(path, success);
  if (existing?.outcome === outcome && existing.reason === trimmedReason) {
    return { created: false, path, record: existing, invalidLedgerRows: ledger.invalid };
  }
  throw new ModelFeedbackError(`Run "${runId}" already has a feedback file. The existing review was preserved.`, path);
}
