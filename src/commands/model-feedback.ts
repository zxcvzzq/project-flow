import { appendFileSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isSuccessfulAgentRun, readAgentRunRecords } from '../core/agent-runs.ts';
import type { AgentRunEntry } from '../core/agent-runs.ts';
import { FEEDBACK_OUTCOMES } from '../core/routing-attribution.ts';
import type { FeedbackFact } from '../core/routing-attribution.ts';
import type { ReviewScore } from '../core/model-routing.ts';

const FEEDBACK_RELATIVE = join('docs', 'engineering', 'evidence', 'model-feedback');
const RUN_ID = /^[a-z0-9][a-z0-9_-]{0,95}$/;
const EVENT_ID = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/;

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

// ---------------------------------------------------------------------------
// PF-ROUTING-02C-JOIN · attribution records (append-only events + legacy view)
// ---------------------------------------------------------------------------

export interface AttributionReadResult {
  records: FeedbackFact[];
  invalid: number;
}

function isRecordLike(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeAttribution(value: Record<string, unknown>, boundRunId: string, anchorAttempt: number): FeedbackFact | string {
  if (value.schemaVersion !== 1) return 'invalid_schema_version';
  const runId = value.runId === undefined ? boundRunId : value.runId;
  if (typeof runId !== 'string' || runId === '') return 'invalid_run_field';
  if (runId !== boundRunId) return 'run_mismatch';
  const outcome = value.outcome;
  if (typeof outcome !== 'string' || outcome === '') return 'missing_outcome';
  const kind = typeof value.kind === 'string' ? value.kind : 'verdict';
  const eventId = typeof value.eventId === 'string' ? value.eventId
    : `feedback:${boundRunId}:${typeof value.attempt === 'number' ? value.attempt : anchorAttempt}:${kind}:${outcome}`;
  if (!EVENT_ID.test(eventId)) return `invalid_event_id:${eventId}`;
  if (typeof value.by !== 'string' || value.by.trim() === '') return 'missing_by';
  const state = value.state === undefined ? 'confirmed' : value.state;
  if (state !== 'confirmed' && state !== 'pending') return `invalid_state:${String(state)}`;
  const attempt = value.attempt === undefined ? anchorAttempt : value.attempt;
  if (typeof attempt !== 'number' || !Number.isInteger(attempt) || attempt < 1) return 'invalid_attempt';
  const record: FeedbackFact = { runId: boundRunId, eventId, kind, outcome, by: value.by.trim(), state, attempt };
  for (const field of ['supersedes', 'rootCauseId', 'evidence', 'deliveryVersion', 'auditVersion', 'createdAt', 'adjudicatedAt', 'recordedAt', 'reason'] as const) {
    const item = value[field];
    if (item !== undefined) {
      if (typeof item !== 'string') return `invalid_${field.replace(/([A-Z])/g, '_$1').toLowerCase()}`;
      (record as unknown as Record<string, unknown>)[field] = item;
    }
  }
  return record;
}

function canonicalAttribution(record: FeedbackFact): string {
  return JSON.stringify(Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b))));
}

/**
 * Read the feedback store as attribution facts: legacy single-outcome records
 * keep their original meaning (a lead-confirmed verdict), and appended event
 * lines add the version/root-cause/evidence bindings. Read-only: this function
 * never writes (previews and explains use it).
 */
export function readAttributionRecords(dir: string): AttributionReadResult {
  const root = join(dir, FEEDBACK_RELATIVE);
  const records: FeedbackFact[] = [];
  let invalid = 0;
  let names: string[];
  try {
    names = readdirSync(root).sort();
  } catch {
    return { records, invalid };
  }
  for (const name of names) {
    const path = join(root, name);
    if (name.endsWith('.events.jsonl')) {
      let text = '';
      try {
        text = readFileSync(path, 'utf8');
      } catch {
        invalid += 1;
        continue;
      }
      for (const line of text.split(/\r?\n/)) {
        if (line.trim() === '') continue;
        let value: unknown;
        try {
          value = JSON.parse(line);
        } catch {
          invalid += 1;
          continue;
        }
        if (!isRecordLike(value)) { invalid += 1; continue; }
        const normalized = normalizeAttribution(value, name.slice(0, -'.events.jsonl'.length), 1);
        if (typeof normalized === 'string') { invalid += 1; continue; }
        records.push(normalized);
      }
      continue;
    }
    if (!name.endsWith('.json')) continue;
    let value: unknown;
    try {
      value = JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      continue;
    }
    if (!isRecordLike(value) || value.schemaVersion !== 1 || !isOutcome(value.outcome)) continue;
    const run = isRecordLike(value.run) ? value.run : undefined;
    const runId = typeof run?.runId === 'string' ? run.runId : name.slice(0, -'.json'.length);
    records.push({
      runId,
      eventId: `feedback:${runId}:${typeof run?.attempt === 'number' ? run.attempt : 1}:verdict:${value.outcome}`,
      kind: 'verdict',
      attempt: typeof run?.attempt === 'number' ? run.attempt : 1,
      outcome: value.outcome === 'accepted' ? 'accepted' : 'changesRequested',
      by: 'lead',
      state: 'confirmed',
      ...(typeof value.createdAt === 'string' ? { createdAt: value.createdAt } : {}),
    });
  }
  return { records, invalid };
}

export interface AttributionWriteResult {
  created: boolean;
  path: string;
  skipped: number;
  events: FeedbackFact[];
  diagnostics: string[];
  invalidLedgerRows: number;
}

/**
 * Append independently-confirmed attribution events for one dispatched run.
 * Write-side boundary checks (02C-IMPL adjudication F-AUD-03): vocabulary,
 * dates, evidence binding, self-signing rejection and supersedes targets are
 * enforced here, so nothing unparseable reaches the frozen scorer. With
 * `preview` the same validation runs but NOTHING is written.
 *
 * F-JOIN-AUD-01 (PF-ROUTING-02C-JOIN-FIX F1): an explicit `attempt` must exist
 * in the dispatch ledger for this run — a typo or out-of-range attempt is
 * rejected as `unknown_attempt` (exit 2, zero writes) and never re-bound to
 * the latest attempt. Records without an attempt still anchor to the highest
 * ledger attempt of the run.
 */
export function recordModelAttribution(
  dir: string,
  runId: string,
  filePath: string,
  options: { preview?: boolean } = {},
): AttributionWriteResult {
  if (!RUN_ID.test(runId)) {
    throw new ModelFeedbackError('--run must be a valid run ID from flow runs.', dir);
  }
  const ledger = readAgentRunRecords(dir, true);
  const attempts = ledger.records.filter((entry) => entry.runId === runId);
  if (attempts.length === 0) throw new ModelFeedbackError(`Run "${runId}" was not found in the dispatch ledger.`, ledger.path);
  let anchor = attempts[0]!;
  for (const entry of attempts) if (entry.attempt > anchor.attempt) anchor = entry;

  let text: string;
  try {
    text = readFileSync(filePath, 'utf8');
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException;
    throw new ModelFeedbackError(`Cannot read the attribution file (${code ?? 'unknown error'}).`, filePath);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new ModelFeedbackError('Attribution file is not valid JSON.', filePath);
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  if (items.length === 0) throw new ModelFeedbackError('Attribution file contains no records.', filePath);

  const errors: string[] = [];
  const diagnostics: string[] = [];
  const records: FeedbackFact[] = [];
  const existingById = new Map<string, FeedbackFact>();
  for (const record of readAttributionRecords(dir).records) {
    if (record.eventId !== undefined) existingById.set(record.eventId, record);
  }
  const subjectStrings = [anchor.model, anchor.modelName, anchor.agent, anchor.executor]
    .filter((value): value is string => typeof value === 'string' && value !== '');
  const ledgerAttempts = new Set(attempts.map((entry) => entry.attempt));

  items.forEach((item, index) => {
    if (!isRecordLike(item)) {
      errors.push(`record ${index + 1}: invalid_attribution_record`);
      return;
    }
    const normalized = normalizeAttribution(item, runId, anchor.attempt);
    if (typeof normalized === 'string') {
      errors.push(`record ${index + 1}: ${normalized}`);
      return;
    }
    // F-JOIN-AUD-01: explicit attempts must exist in the ledger; unknown ones
    // are named and rejected here instead of being silently re-anchored.
    if (item.attempt !== undefined && normalized.attempt !== undefined && !ledgerAttempts.has(normalized.attempt)) {
      errors.push(`record ${index + 1}: unknown_attempt:${normalized.attempt}`);
      return;
    }
    const kindVocabulary = FEEDBACK_OUTCOMES[normalized.kind ?? 'verdict'];
    if (kindVocabulary === undefined) {
      errors.push(`record ${index + 1}: unknown_kind:${normalized.kind}`);
      return;
    }
    if (!kindVocabulary.has(normalized.outcome)) {
      errors.push(`record ${index + 1}: unknown_outcome:${normalized.kind}/${normalized.outcome}`);
      return;
    }
    for (const field of ['createdAt', 'adjudicatedAt', 'recordedAt'] as const) {
      const value = normalized[field];
      if (value !== undefined && Number.isNaN(Date.parse(value))) {
        errors.push(`record ${index + 1}: invalid_${field.replace(/([A-Z])/g, '_$1').toLowerCase()}:${normalized.eventId}`);
      }
    }
    const lowerBy = normalized.by!.trim().toLowerCase();
    if (['subject', 'self'].includes(lowerBy) || subjectStrings.some((value) => value.toLowerCase() === lowerBy)) {
      errors.push(`record ${index + 1}: self-signing is not allowed: by "${normalized.by}" matches the evaluated run`);
      return;
    }
    if (normalized.state === 'confirmed' && (normalized.evidence === undefined || normalized.evidence.trim() === '')) {
      errors.push(`record ${index + 1}: missing_evidence:confirmed verdicts must bind evidence (${normalized.eventId})`);
      return;
    }
    if (normalized.supersedes !== undefined) {
      const target = existingById.get(normalized.supersedes);
      if (target === undefined) {
        errors.push(`record ${index + 1}: supersedes_unknown_target:${normalized.supersedes}`);
        return;
      }
      if ((target.kind ?? 'verdict') === 'attempt') {
        errors.push(`record ${index + 1}: supersedes_attempt_immutable:${normalized.supersedes}`);
        return;
      }
    }
    const duplicate = existingById.get(normalized.eventId!);
    if (duplicate !== undefined) {
      if (canonicalAttribution(duplicate) === canonicalAttribution(normalized)) {
        diagnostics.push(`duplicate_ignored:${normalized.eventId}`);
        return;
      }
      errors.push(`record ${index + 1}: duplicate_event_conflict:${normalized.eventId}`);
      return;
    }
    existingById.set(normalized.eventId!, normalized);
    records.push(normalized);
  });

  if (errors.length > 0) {
    throw new ModelFeedbackError(`Attribution rejected: ${errors.join('; ')}.`, filePath);
  }

  const path = join(dir, FEEDBACK_RELATIVE, runId + '.events.jsonl');
  if (options.preview === true) {
    return { created: false, path, skipped: diagnostics.length, events: records, diagnostics, invalidLedgerRows: ledger.invalid };
  }
  if (records.length > 0) {
    try {
      mkdirSync(dirname(path), { recursive: true });
      appendFileSync(path, records.map((record) => JSON.stringify({ schemaVersion: 1, ...record })).join('\n') + '\n', { encoding: 'utf8', mode: 0o600 });
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      throw new ModelFeedbackError(`Cannot write model attribution (${code ?? 'unknown error'}).`, path);
    }
  }
  return { created: records.length > 0, path, skipped: diagnostics.length, events: records, diagnostics, invalidLedgerRows: ledger.invalid };
}
