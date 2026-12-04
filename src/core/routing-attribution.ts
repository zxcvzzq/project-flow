/**
 * PF-ROUTING-02C-JOIN · attribution mapping onto the frozen policy v1 scorer.
 *
 * The pure scorer (`src/core/routing-policy-v1.ts`) and its fixture protocol
 * (`docs/engineering/plans/PF-ROUTING-02C0/`) stay frozen: this module is the
 * one place that turns real dispatch facts into that input shape.
 *
 * Inputs are the two fact sources already accepted upstream:
 *  - native job/attempt facts — the dispatch ledger rows (runId/attempt/
 *    exitCode/failure/delivered/ok/deliveryFailure plus the identity triple);
 *  - independently confirmed feedback — the model-feedback store (legacy
 *    single-outcome records and the append-only attribution events).
 *
 * Decisions taken in the 02C-IMPL adjudication and implemented HERE (the
 * scorer itself must not change):
 *  - F-AUD-01: when several lead-confirmed verdicts exist for the same sample
 *    and none supersedes another, the one with the latest provable time wins —
 *    they are never summed. A tie, or a time that cannot be proven, is
 *    recorded as `verdict_conflict` / `verdict_unknown_time` with the event IDs
 *    named in the diagnostics; nothing is applied silently. Per
 *    F-JOIN-AUD-02 (PF-ROUTING-02C-JOIN-FIX F3) the resolution runs once per
 *    identity TRIPLE — configuration aliases that dedupe to the same triple
 *    share one resolution result, matching the frozen scorer's merge key
 *    (project × role × profile × triple × taskId); resolving per alias row and
 *    letting the scorer sum the merged rows bypassed the latest-wins rule.
 *  - F-JOIN-AUD-01 (PF-ROUTING-02C-JOIN-FIX F2): the write side rejects an
 *    explicit attempt the dispatch ledger never recorded (`unknown_attempt`);
 *    when such a line nevertheless reaches the store (e.g. written before the
 *    fix) it is named `orphan_feedback_attempt` here and skipped — never
 *    re-bound to the latest attempt. Legacy records WITHOUT an attempt still
 *    fall back to the run's latest ledger attempt.
 *  - F-JOIN-AUD-05 (PF-ROUTING-02C-JOIN-FIX F4): a third-party `confirmed`
 *    record (by ≠ lead, not the subject) is not scored by the frozen replay —
 *    `non_lead_confirmed_excluded` names it instead of a silent zero.
 *  - F-AUD-03: unknown outcome strings and unparseable dates are named
 *    diagnostics (`unknown_outcome:...`, `invalid_recorded_at:...`,
 *    `invalid_run_time:...`); the scorer's neutral zero is never the only
 *    signal a caller sees.
 *  - F-AUD-04: default rule for the clock — `query.asOf ?? clock.asOf` and
 *    `query.knownAt ?? clock.asOf`. Note that a per-query `asOf` override does
 *    NOT move `knownAt`: visibility still defaults to the scenario clock. This
 *    mapping follows exactly that convention (comments in
 *    `routing-policy-v1.ts` `computeQuery` are the authority).
 *
 * The module is pure: no file, network, clock or randomness access; identical
 * input yields identical output so corrections can be replayed.
 */

import { HISTORY_DAYS, POLICY_VERSION } from './routing-policy-v1.ts';
import type { Identity, RoutingEvent, RoutingFacts, TaskRow } from './routing-policy-v1.ts';

const DAY_MS = 86_400_000;

/** Attempt outcomes accepted by the frozen scorer (`kind: "attempt"`). */
export const ATTEMPT_OUTCOMES = new Set([
  'onTimeOk', 'extendedOk', 'extensionApproved', 'timeoutReplaced', 'missingReceipt', 'missingCommit',
  'executionFailed', 'verificationFailed', 'legacyExitOnly', 'quota', 'auth', 'platformFailure',
  'requirementChange', 'externalBlock',
]);

/** Feedback kinds and their outcome vocabularies (02C0 policy §D/Q/R). */
export const FEEDBACK_OUTCOMES: Record<string, Set<string>> = {
  verdict: new Set(['accepted', 'changesRequested', 'blocked']),
  defect: new Set(['substantive']),
  finding: new Set(['blocking', 'nonBlocking', 'falsePositive', 'laterRequirement', 'miss']),
  bonus: new Set(['aboveExpectation']),
  revoke: new Set(['falsePositive', 'retracted', 'superseded']),
};

/** One native job/attempt fact (a dispatch ledger row, plus optional managed-job overlay). */
export interface RunFact {
  runId: string;
  attempt: number;
  taskId: string;
  role: string;
  profile: string;
  /** Configured local alias. */
  model: string;
  agent?: string;
  modelName?: string;
  effort?: string;
  executor?: string;
  at: string;
  exitCode: number;
  /** 'none' | 'quota' | 'auth' | 'other' (ledger classification). */
  failure: string;
  signal: string;
  /** Absent on legacy rows: the delivery verdict is then unknown, not false. */
  delivered?: boolean;
  ok?: boolean;
  deliveryFailure?: string;
  /** Managed-job overlay (02B contract facts); only set when such facts were received. */
  extensionApproved?: boolean;
  extensionCause?: string;
  timedOut?: boolean;
}

/** One independently confirmed feedback record (legacy single outcome or appended event). */
export interface FeedbackFact {
  runId: string;
  eventId?: string;
  kind?: string;
  attempt?: number;
  outcome: string;
  by?: string;
  state?: string;
  createdAt?: string;
  adjudicatedAt?: string;
  recordedAt?: string;
  supersedes?: string;
  rootCauseId?: string;
  evidence?: string;
  deliveryVersion?: string;
  auditVersion?: string;
  reason?: string;
}

/** A RoutingEvent enriched with the attribution bindings (versions, evidence). */
export interface AttributionEvent extends RoutingEvent {
  adjudicatedAt?: string;
  deliveryVersion?: string;
  auditVersion?: string;
  evidence?: string;
}

export interface AttributionScope {
  project: string;
  role: string;
  profile: string;
  currentTaskId: string;
  candidates: readonly string[];
  mode: 'adaptive' | 'fixed';
  /** ISO instant used as the scenario clock; the caller owns the real clock. */
  nowIso: string;
  asOf?: string;
  knownAt?: string;
}

export interface MappedResult {
  events: AttributionEvent[];
  diagnostics: string[];
}

function parseTime(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? undefined : ms;
}

/** Stable snake-case field names for diagnostics (recordedAt -> recorded_at). */
function snake(value: string): string {
  return value.replace(/([A-Z])/g, '_$1').toLowerCase();
}

// ---------------------------------------------------------------------------
// Native job/attempt facts -> attempt events
// ---------------------------------------------------------------------------

/**
 * Map one native run fact onto the frozen attempt vocabulary.
 *
 * Outcome rules (02A delivery contract + 02B terminal facts, cross-checked
 * against the 02C0 fixture vocabulary):
 *  - quota / auth are neutral facts about the platform, not the model;
 *  - a timed-out attempt replaced by policy is `timeoutReplaced`;
 *  - exit 0 with a valid delivery is `onTimeOk`, or `extendedOk` when the
 *    extension fact says this success came after an approved extension;
 *  - exit 0 without a valid receipt/commit keeps the explicit
 *    `missingReceipt` / `missingCommit`; exit 0 with a VERIFIED-but-unknown
 *    delivery (legacy rows without `delivered`/`ok`) stays `legacyExitOnly`:
 *    the record is unknown, never silently promoted (+1) or demoted (-5);
 *  - a failed check-return over delivered artifacts is `verificationFailed`;
 *  - infrastructure failures are `platformFailure` (neutral);
 *  - anything else keeps outcome `unknown` plus a named diagnostic.
 */
export function mapRunFact(fact: RunFact): MappedResult {
  const diagnostics: string[] = [];
  if (parseTime(fact.at) === undefined) {
    return { events: [], diagnostics: [`invalid_run_time:${fact.runId}`] };
  }
  const events: AttributionEvent[] = [];
  let outcome: string;
  if (fact.failure === 'quota') outcome = 'quota';
  else if (fact.failure === 'auth') outcome = 'auth';
  else if (fact.timedOut === true) outcome = 'timeoutReplaced';
  else if (fact.exitCode === 0 && fact.delivered === undefined && fact.ok === undefined) outcome = 'legacyExitOnly';
  else if (fact.exitCode === 0 && fact.delivered === true && fact.ok === true) outcome = fact.extensionApproved === true ? 'extendedOk' : 'onTimeOk';
  else if (fact.exitCode === 0 && fact.deliveryFailure === 'verification_failed') outcome = 'verificationFailed';
  else if (fact.exitCode === 0 && fact.deliveryFailure === 'infrastructure_failed') outcome = 'platformFailure';
  else if (fact.exitCode === 0 && (fact.deliveryFailure === 'missing_receipt' || fact.deliveryFailure === 'invalid_receipt')) outcome = 'missingReceipt';
  else if (fact.exitCode === 0 && (fact.deliveryFailure === 'missing_commit' || fact.deliveryFailure === 'invalid_commit')) outcome = 'missingCommit';
  else if (fact.exitCode === 0 && fact.delivered === false && fact.deliveryFailure === undefined) outcome = 'missingReceipt';
  else if (fact.exitCode !== 0 && fact.failure === 'other') outcome = 'executionFailed';
  else if (fact.exitCode !== 0 && fact.failure === 'none') {
    diagnostics.push(`malformed_run_fact:${fact.runId}`);
    outcome = 'unknown';
  } else {
    diagnostics.push(`unknown_delivery_failure:${fact.deliveryFailure ?? fact.failure}`);
    outcome = 'unknown';
  }
  if (outcome !== 'unknown' && !ATTEMPT_OUTCOMES.has(outcome)) {
    diagnostics.push(`unknown_outcome:attempt/${outcome}`);
    outcome = 'unknown';
  }
  if (fact.extensionApproved === true && outcome === 'onTimeOk') outcome = 'extendedOk';
  const base: Omit<AttributionEvent, 'outcome'> = {
    eventId: `attempt:${fact.runId}:${fact.attempt}`,
    kind: 'attempt',
    attempt: fact.attempt,
    recordedAt: fact.at,
    processExitCode: fact.exitCode,
    ...(fact.delivered !== undefined ? { delivered: fact.delivered } : {}),
    ...(fact.ok !== undefined ? { ok: fact.ok } : {}),
  };
  let cause: string | undefined;
  if (fact.extensionApproved === true) {
    cause = typeof fact.extensionCause === 'string' ? fact.extensionCause : undefined;
    if (cause !== undefined && cause !== 'external' && cause !== 'own') {
      diagnostics.push(`unknown_extension_cause:${cause}`);
      cause = undefined;
    }
    events.push({ ...base, eventId: `${base.eventId}:extension`, outcome: 'extensionApproved', ...(cause !== undefined ? { extensionCause: cause } : {}) });
  }
  events.push({ ...base, outcome, ...(cause !== undefined && outcome === 'extendedOk' ? { extensionCause: cause } : {}) });
  return { events, diagnostics };
}

// ---------------------------------------------------------------------------
// Feedback records -> verdict / defect / finding / bonus / revoke events
// ---------------------------------------------------------------------------

/**
 * Map one independently confirmed feedback record onto a scorer feedback event.
 * `run` is the ledger fact the record binds to: attribution is only valid for
 * an existing attempt, bound to its delivery/audit versions, root cause and
 * evidence. A record written by the evaluated subject itself never counts as
 * lead-confirmed (`self_signed_excluded`).
 */
export function mapFeedbackFact(fact: FeedbackFact, run: RunFact | undefined): MappedResult {
  const diagnostics: string[] = [];
  const eventId = fact.eventId ?? `feedback:${fact.runId}:${fact.attempt ?? 0}:${fact.kind ?? 'verdict'}:${fact.outcome}`;
  if (run === undefined) {
    return { events: [], diagnostics: [`orphan_feedback:${eventId}`] };
  }
  const kind = fact.kind ?? 'verdict';
  if (!Object.hasOwn(FEEDBACK_OUTCOMES, kind)) {
    diagnostics.push(`unknown_kind:${kind}`);
  }
  let outcome = fact.outcome;
  const vocabulary = FEEDBACK_OUTCOMES[kind];
  if (vocabulary !== undefined && !vocabulary.has(outcome)) {
    diagnostics.push(`unknown_outcome:${kind}/${outcome}`);
    outcome = 'unknown';
  }
  let by = fact.by ?? 'lead';
  let state = fact.state ?? (by === 'lead' ? 'confirmed' : 'pending');
  const subjectStrings = [run.model, run.modelName, run.agent, run.executor].filter(
    (value): value is string => typeof value === 'string' && value !== '',
  );
  if (['subject', 'self'].includes(String(by).toLowerCase()) || subjectStrings.some((value) => value.toLowerCase() === String(by).toLowerCase())) {
    diagnostics.push(`self_signed_excluded:${eventId}`);
    by = 'subject';
    state = 'pending';
  }
  // F-JOIN-AUD-05: the frozen replay only credits lead-confirmed feedback, so a
  // third-party confirmed record never scores. Name it instead of leaving the
  // neutral zero as the only signal (status quo kept — no scoring change).
  if (state === 'confirmed' && by !== 'lead') {
    diagnostics.push(`non_lead_confirmed_excluded:${eventId}`);
  }
  let recordedAt: string | undefined;
  for (const field of ['recordedAt', 'adjudicatedAt', 'createdAt'] as const) {
    const value = fact[field];
    if (value === undefined) continue;
    if (parseTime(value) === undefined) diagnostics.push(`invalid_${snake(field)}:${eventId}`);
    else if (field === 'recordedAt') recordedAt = value;
  }
  if (recordedAt === undefined && fact.recordedAt === undefined && parseTime(fact.createdAt ?? '') !== undefined) {
    recordedAt = fact.createdAt;
  }
  const event: AttributionEvent = {
    eventId,
    kind,
    outcome,
    attempt: fact.attempt ?? run.attempt,
    by,
    state,
    ...(recordedAt !== undefined ? { recordedAt } : {}),
    ...(fact.supersedes !== undefined ? { supersedes: fact.supersedes } : {}),
    ...(fact.rootCauseId !== undefined ? { rootCauseId: fact.rootCauseId } : {}),
    ...(fact.adjudicatedAt !== undefined && parseTime(fact.adjudicatedAt) !== undefined
      ? { adjudicatedAt: fact.adjudicatedAt }
      : {}),
    ...(fact.deliveryVersion !== undefined ? { deliveryVersion: fact.deliveryVersion } : {}),
    ...(fact.auditVersion !== undefined ? { auditVersion: fact.auditVersion } : {}),
    ...(fact.evidence !== undefined ? { evidence: fact.evidence } : {}),
  };
  return { events: [event], diagnostics };
}

// ---------------------------------------------------------------------------
// F-AUD-01: several confirmed verdicts, no supersedes -> latest provable wins
// ---------------------------------------------------------------------------

/**
 * Within one sample (task × identity triple × attempt — the caller passes the
 * events of ALL aliases that dedupe to one triple, per F-JOIN-AUD-02), if more
 * than one lead-confirmed verdict is effective and no `supersedes` link exists
 * between them, the adjudication says: keep the verdict with the latest
 * provable time (never sum the verdicts). A tie at the maximum, or a verdict
 * whose time cannot be proven, is recorded as a conflict/unknown: none of them
 * applies, and every involved eventId is named in a diagnostic.
 *
 * Current semantics locked by fixtures, deliberately NOT changed here:
 *  - F-JOIN-AUD-03: this latest-wins pass runs BEFORE the frozen replay and
 *    only inspects verdict-class supersedes links, so revoking the winning
 *    verdict does NOT resurrect the older one — the sample ends up with no
 *    effective verdict.
 *  - F-JOIN-AUD-04: a verdict group that DOES carry supersedes links is left
 *    untouched (the frozen replay owns it), where the remaining unlinked
 *    verdicts sum.
 */
export function resolveSampleVerdicts(events: AttributionEvent[], key: string): MappedResult {
  const diagnostics: string[] = [];
  const groups = new Map<string, AttributionEvent[]>();
  for (const event of events) {
    if (event.kind !== 'verdict' || event.by !== 'lead' || event.state !== 'confirmed') continue;
    if (event.outcome === 'unknown') continue;
    const groupKey = `${event.attempt ?? 0}`;
    const list = groups.get(groupKey) ?? [];
    list.push(event);
    groups.set(groupKey, list);
  }
  const dropped = new Set<string>();
  for (const [groupKey, group] of groups) {
    if (group.length < 2) continue;
    if (group.some((event) => event.supersedes !== undefined)) continue;
    const times = group.map((event) =>
      parseTime(event.adjudicatedAt ?? event.recordedAt));
    if (times.every((time) => time !== undefined)) {
      const max = Math.max(...(times as number[]));
      const winners = group.filter((_event, index) => times[index] === max);
      if (winners.length === 1) {
        for (const event of group) if (event !== winners[0]) dropped.add(event.eventId);
        continue;
      }
      diagnostics.push(`verdict_conflict:${key}/${groupKey}:${group.map((event) => event.eventId).join(',')}`);
    } else {
      diagnostics.push(`verdict_unknown_time:${key}/${groupKey}:${group.map((event) => event.eventId).join(',')}`);
    }
    for (const event of group) dropped.add(event.eventId);
  }
  return {
    events: dropped.size === 0 ? events : events.filter((event) => !dropped.has(event.eventId)),
    diagnostics,
  };
}

// ---------------------------------------------------------------------------
// Full fact -> RoutingFacts assembly
// ---------------------------------------------------------------------------

export interface AttributionInput {
  /** alias -> identity triple (normally `modelIdentity` per configured alias). */
  identities: Record<string, Identity>;
  runs: readonly RunFact[];
  feedback: readonly FeedbackFact[];
  scope: AttributionScope;
}

export interface AttributionResult {
  facts: RoutingFacts;
  diagnostics: string[];
  scenarioId: string;
  queryId: string;
}

/**
 * Assemble the frozen scorer input from native facts.
 * Clock defaults follow F-AUD-04: `asOf` and `knownAt` both default to
 * `clock.asOf` (= `scope.nowIso`), and a query-level `asOf` override does not
 * move `knownAt`. The sample window and the 30-day boundary are computed by
 * the scorer, never here.
 */
export function buildAttributionFacts(input: AttributionInput): AttributionResult {
  const diagnostics: string[] = [];
  const runsByRunId = new Map<string, RunFact>();
  interface Row { taskId: string; originalTaskAt: string; project: string; role: string; profile: string; alias: string; events: AttributionEvent[]; }
  const rows = new Map<string, Row>();
  const subjects: Record<string, Identity> = {};

  const ensureSubject = (alias: string): void => {
    if (subjects[alias] !== undefined) return;
    const identity = input.identities[alias];
    if (identity !== undefined) { subjects[alias] = identity; return; }
    diagnostics.push(`unknown_alias:${alias}`);
    subjects[alias] = { agent: 'unknown', modelName: alias, effort: null };
  };

  // Earliest valid run time per task = the original task date (selection window
  // always uses the ORIGINAL date, later corrections never refresh it).
  const taskDates = new Map<string, number>();
  const latestByRunId = new Map<string, RunFact>();
  for (const run of input.runs) {
    const ms = parseTime(run.at);
    if (ms === undefined) continue;
    const existing = taskDates.get(run.taskId);
    if (existing === undefined || ms < existing) taskDates.set(run.taskId, ms);
    runsByRunId.set(`${run.runId}\0${run.attempt}`, run);
    const latest = latestByRunId.get(run.runId);
    if (latest === undefined || run.attempt > latest.attempt) latestByRunId.set(run.runId, run);
    ensureSubject(run.model);
  }

  for (const run of input.runs) {
    const mapped = mapRunFact(run);
    diagnostics.push(...mapped.diagnostics);
    if (mapped.events.length === 0) continue;
    const key = `${run.role}\0${run.profile}\0${run.model}\0${run.taskId}`;
    let row = rows.get(key);
    if (row === undefined) {
      const ms = taskDates.get(run.taskId) ?? parseTime(run.at) ?? Date.parse(input.scope.nowIso);
      row = {
        taskId: run.taskId,
        originalTaskAt: new Date(ms).toISOString(),
        project: input.scope.project,
        role: run.role,
        profile: run.profile,
        alias: run.model,
        events: [],
      };
      rows.set(key, row);
    }
    row.events.push(...mapped.events);
  }

  for (const fact of input.feedback) {
    let run: RunFact | undefined;
    if (fact.attempt !== undefined && latestByRunId.has(fact.runId)) {
      run = runsByRunId.get(`${fact.runId}\0${fact.attempt}`);
      if (run === undefined) {
        // F-JOIN-AUD-01: an explicit attempt the ledger never recorded for a
        // known run must not be re-bound to the latest attempt and scored.
        diagnostics.push(`orphan_feedback_attempt:${fact.eventId ?? fact.runId}:${fact.attempt}`);
        continue;
      }
    }
    if (fact.attempt === undefined) {
      // Legacy records without an attempt keep falling back to the latest one.
      run = latestByRunId.get(fact.runId);
    }
    const mapped = mapFeedbackFact(fact, run);
    diagnostics.push(...mapped.diagnostics);
    if (run === undefined || mapped.events.length === 0) continue;
    const key = `${run.role}\0${run.profile}\0${run.model}\0${run.taskId}`;
    const row = rows.get(key);
    if (row === undefined) {
      diagnostics.push(`orphan_feedback_row:${mapped.events[0]!.eventId}`);
      continue;
    }
    row.events.push(...mapped.events);
  }

  // F-AUD-01 resolution runs at the identity-triple granularity (F-JOIN-AUD-02):
  // aliases that the frozen scorer will merge (same role × profile × triple ×
  // task) must SHARE one resolution result, otherwise per-alias latest-wins
  // leaves one verdict per row and the scorer sums them. The triple mirrors
  // `identityKey(identityOf(facts.subjects, alias))` in routing-policy-v1.ts.
  const tripleOf = (alias: string): string => {
    const subject = subjects[alias] ?? { agent: 'unknown', modelName: alias, effort: null };
    return JSON.stringify([subject.agent, subject.modelName, subject.effort ?? null]);
  };
  const groupKeyOf = (row: Row): string => `${row.role}\0${row.profile}\0${tripleOf(row.alias)}\0${row.taskId}`;
  const groups = new Map<string, { taskId: string; aliases: Set<string>; events: AttributionEvent[] }>();
  for (const row of rows.values()) {
    const key = groupKeyOf(row);
    let group = groups.get(key);
    if (group === undefined) {
      group = { taskId: row.taskId, aliases: new Set(), events: [] };
      groups.set(key, group);
    }
    group.aliases.add(row.alias);
    group.events.push(...row.events);
  }
  const resolvedGroups = new Map<string, MappedResult>();
  for (const [key, group] of groups) {
    // Single-alias groups keep the established `taskId/alias` diagnostic key;
    // a cross-alias group names all its aliases, deterministically sorted.
    const scopeKey = `${group.taskId}/${[...group.aliases].sort().join(',')}`;
    const resolved = resolveSampleVerdicts(group.events, scopeKey);
    diagnostics.push(...resolved.diagnostics);
    resolvedGroups.set(key, resolved);
  }

  const tasks: TaskRow[] = [];
  for (const row of [...rows.values()].sort((a, b) =>
    a.taskId.localeCompare(b.taskId) || a.alias.localeCompare(b.alias))) {
    const kept = new Set(resolvedGroups.get(groupKeyOf(row))!.events.map((event) => event.eventId));
    tasks.push({
      taskId: row.taskId,
      originalTaskAt: row.originalTaskAt,
      project: row.project,
      role: row.role,
      profile: row.profile,
      alias: row.alias,
      events: row.events.filter((event) => kept.has(event.eventId)),
    });
  }

  for (const alias of input.scope.candidates) ensureSubject(alias);

  const nowMs = parseTime(input.scope.nowIso) ?? Date.parse(new Date(0).toISOString());
  const facts: RoutingFacts = {
    schemaVersion: 1,
    policyVersion: POLICY_VERSION,
    clock: {
      asOf: input.scope.nowIso,
      lowerInclusive: new Date(nowMs - HISTORY_DAYS * DAY_MS).toISOString(),
      currentTaskId: input.scope.currentTaskId,
    },
    subjects,
    scenarios: [{
      id: 'live',
      tasks,
      queries: [{
        id: 'current',
        project: input.scope.project,
        role: input.scope.role,
        profile: input.scope.profile,
        mode: input.scope.mode,
        candidates: [...input.scope.candidates],
        ...(input.scope.asOf !== undefined ? { asOf: input.scope.asOf } : {}),
        ...(input.scope.knownAt !== undefined ? { knownAt: input.scope.knownAt } : {}),
      }],
    }],
  };
  const unique = [...new Set(diagnostics)].sort();
  return { facts, diagnostics: unique, scenarioId: 'live', queryId: 'current' };
}
