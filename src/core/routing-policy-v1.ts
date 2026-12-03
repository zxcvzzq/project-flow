/**
 * PF-ROUTING-02C-IMPL · routing policy v1 pure scorer.
 *
 * Implements the frozen PF-ROUTING-02C0/v1 policy (see
 * docs/engineering/plans/PF-ROUTING-02C0/policy.md and PF-ROUTING-02 §六).
 * The module is pure: it takes scoring facts (the cases.json shape) plus a
 * query identity and returns explainable D/Q/R components, first-choice
 * probabilities and the fixed strategy ordering. It performs NO file/network
 * I/O, reads no clock and uses no randomness, so identical input yields
 * byte-stable output. The frozen expected.json is a regression fixture for the
 * caller/test; it is never read or required by this module.
 *
 * Two entry points share one computation (experience L-001: feed the same input
 * to both entries and check the judgement agrees):
 *   - computeRoutingPolicyV1(...) -> full scored result
 *   - explainRoutingPolicyV1(...) -> explanation view of the same result
 */

export const POLICY_VERSION = 'PF-ROUTING-02C0/v1';
export const HISTORY_DAYS = 30;
export const HISTORY_TASK_LIMIT = 5;

const DAY_MS = 86_400_000;
const BASELINE_STEP = 2;
const SCORE_INTERVAL = 4;
const EXPLORATION_SHARE = 0.15;
const FIRST_CHOICE_SHARE = 0.85;
const T_CAP = 8;
const H_CAP = 40;
const D_MIN = -6;
const D_MAX = 1;
const R_POSITIVE_CAP = 4;

// ---------------------------------------------------------------------------
// Input model (mirrors docs/engineering/plans/PF-ROUTING-02C0/cases.json)
// ---------------------------------------------------------------------------

export interface Identity {
  agent: string;
  modelName: string;
  effort: string | null;
}

export interface Clock {
  asOf: string;
  lowerInclusive: string;
  currentTaskId: string;
}

export interface RoutingEvent {
  eventId: string;
  kind: string;
  attempt?: number;
  outcome: string;
  by?: string;
  state?: string;
  recordedAt?: string;
  supersedes?: string;
  rootCauseId?: string;
  attributable?: boolean;
  processExitCode?: number;
  receiptValid?: boolean;
  commitRequired?: boolean;
  commitValid?: boolean;
  delivered?: boolean;
  ok?: boolean;
  preRegistered?: boolean;
  comparableScope?: boolean;
  unit?: string;
  baseline?: number;
  measured?: number | null;
  threshold?: number;
  allCriteriaMet?: boolean;
  allCoverageMet?: boolean;
  openKnownDefects?: number;
  extensionCause?: string;
  fixedVersionHadIssue?: boolean;
  inPreRegisteredCriteria?: boolean;
  discoverable?: boolean;
}

export interface TaskRow {
  taskId: string;
  originalTaskAt: string;
  project: string;
  role: string;
  profile: string;
  alias: string;
  events: RoutingEvent[];
}

export interface Query {
  id: string;
  project: string;
  role: string;
  profile: string;
  mode: string;
  candidates: string[];
  knownAt?: string;
  asOf?: string;
}

export interface Scenario {
  id: string;
  tasks: TaskRow[];
  queries: Query[];
}

export interface RoutingFacts {
  schemaVersion: number;
  policyVersion: string;
  synthetic?: boolean;
  clock: Clock;
  subjects: Record<string, Identity>;
  scenarios: Scenario[];
}

// ---------------------------------------------------------------------------
// Output model
// ---------------------------------------------------------------------------

/** [D, Q, R, raw, T] for one history sample (task). */
export type SampleVector = [number, number, number, number, number];

export interface Contribution {
  eventId: string;
  taskId: string;
  category: 'D' | 'Q' | 'R';
  value: number;
  /** Root-cause id, or '' when the fact carries no root. */
  root: string;
  attempt: number | null;
  outcome: string;
}

export interface SampleDetail {
  vector: SampleVector;
  contributions: Contribution[];
  dComponents: { provisional: number; externalOffset: number };
  rComponents: {
    positiveByRoot: Record<string, number>;
    positiveRaw: number;
    positiveCapped: number;
    negativeByRoot: Record<string, number>;
  };
}

export interface CandidateResult {
  alias: string;
  identity: Identity;
  samples: Record<string, SampleVector>;
  historyAdjustment: number;
  baseScore: number;
  score: number;
  relativeWeight: number | null;
  probability: number;
  displayPercent: string;
  explain: {
    contributions: Contribution[];
    dComponents: { extensionProvisional: number; externalOffset: number };
    rComponents: {
      uniquePositiveByRoot: Record<string, number>;
      positiveRaw: number;
      positiveCapped: number;
      negativeByRoot: Record<string, number>;
    };
  };
}

export interface QueryResult {
  id: string;
  scenarioId: string;
  policyVersion: string;
  mode: 'adaptive' | 'fixed';
  candidates: CandidateResult[];
  /** Fixed mode: first deduplicated candidate. */
  primary?: string;
  /** Fixed mode: remaining deduplicated candidates in order. */
  fallbackOrder?: string[];
}

export interface ExplainResult {
  id: string;
  scenarioId: string;
  candidates: Array<{
    alias: string;
    score: number;
    probability: number;
    displayPercent: string;
    contributions: Contribution[];
  }>;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function identityOf(subjects: Record<string, Identity>, alias: string): Identity {
  const subject = subjects[alias];
  if (subject === undefined) throw new Error(`unknown subject alias: ${alias}`);
  return { agent: subject.agent, modelName: subject.modelName, effort: subject.effort ?? null };
}

function identityKey(identity: Identity): string {
  return JSON.stringify([identity.agent, identity.modelName, identity.effort]);
}

function recordedAtMs(event: RoutingEvent, fallbackIso: string): number {
  const ms = Date.parse(event.recordedAt ?? fallbackIso);
  return Number.isNaN(ms) ? 0 : ms;
}

function isLeadConfirmed(event: RoutingEvent): boolean {
  return event.by === 'lead' && event.state === 'confirmed';
}

/** Attempt events are direct run facts; feedback must be lead-verified. */
function validFact(event: RoutingEvent): boolean {
  return event.kind === 'attempt' || isLeadConfirmed(event);
}

/** D value of a stand-alone attempt outcome (no approved extension in the attempt). */
const ATTEMPT_VALUE: Record<string, number> = {
  onTimeOk: 1,
  extendedOk: 0,
  extensionApproved: -2,
  timeoutReplaced: -6,
  missingReceipt: -5,
  missingCommit: -5,
  executionFailed: -1,
  verificationFailed: -1,
  legacyExitOnly: 0,
  quota: 0,
  auth: 0,
  platformFailure: 0,
  requirementChange: 0,
  externalBlock: 0,
};

const FAILURE_OUTCOMES = new Set([
  'timeoutReplaced',
  'missingReceipt',
  'missingCommit',
  'executionFailed',
  'verificationFailed',
]);

function attemptValue(outcome: string): number {
  return ATTEMPT_VALUE[outcome] ?? 0;
}

/** Same-root dedup: keep the heaviest contribution per root; root-less facts are always kept. */
function foldByRoot(contributions: Contribution[]): Contribution[] {
  const byRoot = new Map<string, Contribution>();
  const result: Contribution[] = [];
  for (const contribution of contributions) {
    if (contribution.root === '') {
      result.push(contribution);
      continue;
    }
    const existing = byRoot.get(contribution.root);
    if (existing === undefined || Math.abs(contribution.value) > Math.abs(existing.value)) {
      byRoot.set(contribution.root, contribution);
    }
  }
  for (const contribution of byRoot.values()) result.push(contribution);
  return result;
}

// ---------------------------------------------------------------------------
// Event replay: visibility, validity, supersedes corrections
// ---------------------------------------------------------------------------

/**
 * Replay one (project, taskId, role, profile, triple) sample's rows into its
 * effective facts. Scenarios are isolated by the caller (rows come from one
 * scenario only).
 *
 *  - Dedupe repeated eventId (keep first).
 *  - Visibility: recordedAt (or the task's originalTaskAt) <= knownAt. Record
 *    time controls visibility only; the selection window uses originalTaskAt.
 *  - Only lead-confirmed feedback counts; pending, subject self-review and
 *    later expanded requirements never silently take effect.
 *  - A verified `supersedes` replaces a single effective feedback: the target
 *    is removed, and the correction itself reprojects (a `revoke` adds no new
 *    contribution). Missing/cross-identity/cyclic/unauthorized corrections are
 *    ineffective (the original fact is kept, the correction adds nothing).
 */
function resolveEffectiveEvents(rows: TaskRow[], knownAtMs: number): RoutingEvent[] {
  const fallbackIso = rows[0]?.originalTaskAt ?? '';

  const byId = new Map<string, RoutingEvent>();
  for (const row of rows) {
    for (const event of row.events) {
      if (!byId.has(event.eventId)) byId.set(event.eventId, event);
    }
  }

  const visible = [...byId.values()].filter(
    (event) => recordedAtMs(event, fallbackIso) <= knownAtMs && validFact(event),
  );
  const present = new Map<string, RoutingEvent>();
  for (const event of visible) present.set(event.eventId, event);

  const supersedesOf = new Map<string, string>();
  for (const event of visible) {
    if (event.supersedes !== undefined) supersedesOf.set(event.eventId, event.supersedes);
  }
  /** Whether following the supersedes chain from `from` reaches `target` (a cycle). */
  const leadsBackTo = (from: string, target: string): boolean => {
    let cursor: string | undefined = from;
    const seen = new Set<string>();
    while (cursor !== undefined && !seen.has(cursor)) {
      seen.add(cursor);
      if (cursor === target) return true;
      cursor = supersedesOf.get(cursor);
    }
    return false;
  };

  const removed = new Set<string>();
  const ineffective = new Set<string>();
  for (const event of visible) {
    if (event.supersedes === undefined) continue;
    const target = present.get(event.supersedes);
    if (target === undefined || target.kind === 'attempt' || !isLeadConfirmed(target)) {
      ineffective.add(event.eventId);
      continue;
    }
    if (leadsBackTo(event.supersedes, event.eventId)) {
      ineffective.add(event.eventId);
      continue;
    }
    removed.add(target.eventId);
  }

  return visible.filter(
    (event) => !removed.has(event.eventId) && !ineffective.has(event.eventId),
  );
}

// ---------------------------------------------------------------------------
// One sample: [D, Q, R, raw, T] plus the explainable contributions
// ---------------------------------------------------------------------------

function computeSampleDetail(effective: RoutingEvent[], taskId: string): SampleDetail {
  const attemptEvents = effective.filter((event) => event.kind === 'attempt');
  const feedbackEvents = effective.filter(
    (event) => event.kind !== 'attempt' && event.kind !== 'revoke',
  );

  const hasValidDelivery = attemptEvents.some(
    (event) =>
      (event.outcome === 'onTimeOk' || event.outcome === 'extendedOk') &&
      event.delivered === true &&
      event.ok === true,
  );

  // ---- D: one terminal value per independent attempt, summed then clamped ----
  const byAttempt = new Map<number, RoutingEvent[]>();
  for (const event of attemptEvents) {
    const number = event.attempt ?? 1;
    const list = byAttempt.get(number) ?? [];
    list.push(event);
    byAttempt.set(number, list);
  }
  const dContribs: Contribution[] = [];
  const dComponents = { provisional: 0, externalOffset: 0 };
  for (const evs of byAttempt.values()) {
    const hasExtension = evs.some((event) => event.outcome === 'extensionApproved');
    let value: number;
    let representative = evs[evs.length - 1]!;
    if (hasExtension) {
      value = -2;
      dComponents.provisional += -2;
      const extendedOk = evs.find((event) => event.outcome === 'extendedOk');
      if (extendedOk !== undefined) {
        if (extendedOk.extensionCause === 'external') {
          value += 2;
          dComponents.externalOffset += 2;
        }
        representative = extendedOk;
      } else {
        const failure = evs.find((event) => FAILURE_OUTCOMES.has(event.outcome));
        if (failure !== undefined) {
          value = Math.min(-2, attemptValue(failure.outcome));
          representative = failure;
        }
      }
    } else {
      value = attemptValue(representative.outcome);
    }
    dContribs.push({
      eventId: representative.eventId,
      taskId,
      category: 'D',
      value,
      root: representative.rootCauseId ?? '',
      attempt: representative.attempt ?? 1,
      outcome: representative.outcome,
    });
  }

  // ---- Q: verdict / defect first, then bonus (only after ACCEPTED) ----
  const qContribs: Contribution[] = [];
  const bonusEvents: RoutingEvent[] = [];
  for (const event of feedbackEvents) {
    const root = event.rootCauseId ?? '';
    if (event.kind === 'verdict') {
      let value = 0;
      if (event.outcome === 'accepted') value = 4;
      else if (event.outcome === 'changesRequested') value = -4;
      else if (event.outcome === 'blocked') value = event.attributable === true ? -6 : 0;
      // Positive quality rewards require a valid delivery; penalties always count.
      if (value !== 0 && (value < 0 || hasValidDelivery)) {
        qContribs.push({
          eventId: event.eventId,
          taskId,
          category: 'Q',
          value,
          root,
          attempt: event.attempt ?? null,
          outcome: event.outcome,
        });
      }
    } else if (event.kind === 'defect' && event.outcome === 'substantive') {
      qContribs.push({
        eventId: event.eventId,
        taskId,
        category: 'Q',
        value: -6,
        root,
        attempt: event.attempt ?? null,
        outcome: event.outcome,
      });
    } else if (event.kind === 'bonus') {
      bonusEvents.push(event);
    }
  }
  const hasAccepted = qContribs.some((contribution) => contribution.value === 4);
  for (const event of bonusEvents) {
    if (event.outcome !== 'aboveExpectation' || !hasAccepted || !hasValidDelivery) continue;
    if (event.preRegistered !== true || event.comparableScope !== true) continue;
    if (event.allCriteriaMet !== true || event.allCoverageMet !== true) continue;
    if (event.openKnownDefects !== 0) continue;
    if (typeof event.measured !== 'number' || typeof event.baseline !== 'number' || event.baseline <= 0) continue;
    const threshold = typeof event.threshold === 'number' ? event.threshold : 0.2;
    if ((event.baseline - event.measured) / event.baseline < threshold) continue;
    qContribs.push({
      eventId: event.eventId,
      taskId,
      category: 'Q',
      value: 2,
      root: '',
      attempt: event.attempt ?? null,
      outcome: event.outcome,
    });
  }

  // ---- R: findings; positive roots capped at +4, then negatives added ----
  const rContribs: Contribution[] = [];
  for (const event of feedbackEvents) {
    if (event.kind !== 'finding') continue;
    let value = 0;
    if (event.outcome === 'blocking') value = 2;
    else if (event.outcome === 'nonBlocking') value = 1;
    else if (event.outcome === 'falsePositive') value = -1;
    else if (event.outcome === 'miss') {
      value =
        event.fixedVersionHadIssue === true &&
        event.inPreRegisteredCriteria === true &&
        event.discoverable === true
          ? -6
          : 0;
    }
    if (value === 0) continue;
    rContribs.push({
      eventId: event.eventId,
      taskId,
      category: 'R',
      value,
      root: event.rootCauseId ?? event.eventId,
      attempt: event.attempt ?? null,
      outcome: event.outcome,
    });
  }

  // ---- Folding happens before truncation (policy §合并顺序) ----
  // Same-root dedup across D+Q (eliminate the lighter duplicate contribution),
  // and separately within R.
  const keptDq = foldByRoot([...dContribs, ...qContribs]);
  let dRaw = 0;
  let q = 0;
  for (const contribution of keptDq) {
    if (contribution.category === 'D') dRaw += contribution.value;
    else if (contribution.category === 'Q') q += contribution.value;
  }
  const D = clamp(dRaw, D_MIN, D_MAX);

  const keptR = foldByRoot(rContribs);
  const positiveByRoot: Record<string, number> = {};
  const negativeByRoot: Record<string, number> = {};
  let positiveRaw = 0;
  let negativeSum = 0;
  for (const contribution of keptR) {
    if (contribution.value > 0) {
      positiveByRoot[contribution.root] = contribution.value;
      positiveRaw += contribution.value;
    } else if (contribution.value < 0) {
      negativeByRoot[contribution.root] = contribution.value;
      negativeSum += contribution.value;
    }
  }
  const positiveCapped = Math.min(positiveRaw, R_POSITIVE_CAP);
  const R = positiveCapped + negativeSum;

  const raw = D + q + R;
  const T = clamp(raw, -T_CAP, T_CAP);
  const vector: SampleVector = [D, q, R, raw, T];

  return {
    vector,
    contributions: [...keptDq, ...keptR],
    dComponents,
    rComponents: { positiveByRoot, positiveRaw, positiveCapped, negativeByRoot },
  };
}

// ---------------------------------------------------------------------------
// Query evaluation
// ---------------------------------------------------------------------------

interface SampleGroup {
  project: string;
  role: string;
  profile: string;
  triple: string;
  taskId: string;
  originalTaskAtMs: number;
  rows: TaskRow[];
}

function computeQuery(facts: RoutingFacts, scenario: Scenario, query: Query): QueryResult {
  const asOfMs = Date.parse(query.asOf ?? facts.clock.asOf);
  const lowerMs = asOfMs - HISTORY_DAYS * DAY_MS;
  const knownAtMs = Date.parse(query.knownAt ?? facts.clock.asOf);
  const currentTaskId = facts.clock.currentTaskId;
  const mode: 'adaptive' | 'fixed' = query.mode === 'fixed' ? 'fixed' : 'adaptive';

  // Authorized candidates: dedupe by identity triple, keep first-occurring alias.
  const seenIdentities = new Set<string>();
  const deduped: Array<{ alias: string; identity: Identity; key: string }> = [];
  for (const alias of query.candidates) {
    const identity = identityOf(facts.subjects, alias);
    const key = identityKey(identity);
    if (seenIdentities.has(key)) continue;
    seenIdentities.add(key);
    deduped.push({ alias, identity, key });
  }
  const N = deduped.length;

  // Group rows by sample key: project × role × profile × triple × taskId.
  const groups = new Map<string, SampleGroup>();
  for (const row of scenario.tasks) {
    const triple = identityKey(identityOf(facts.subjects, row.alias));
    const key = [row.project, row.role, row.profile, triple, row.taskId].join('\u0000');
    const existing = groups.get(key);
    if (existing !== undefined) {
      existing.rows.push(row);
      continue;
    }
    groups.set(key, {
      project: row.project,
      role: row.role,
      profile: row.profile,
      triple,
      taskId: row.taskId,
      originalTaskAtMs: Date.parse(row.originalTaskAt),
      rows: [row],
    });
  }

  // Effective facts + sample detail per group. A task with only invalid
  // feedback (no run fact) does not constitute a sample.
  const detailByKey = new Map<string, SampleDetail>();
  for (const [key, group] of groups) {
    const effective = resolveEffectiveEvents(group.rows, knownAtMs);
    if (!effective.some((event) => event.kind === 'attempt')) continue;
    detailByKey.set(key, computeSampleDetail(effective, group.taskId));
  }

  const candidates: CandidateResult[] = deduped.map((entry, index) => {
    // Eligible history: matching scope, inside the closed 30-day window,
    // excluding the current task. Newest first; ASCII taskId ascending on ties.
    const eligible = [...groups.entries()]
      .filter(
        ([key, group]) =>
          detailByKey.has(key) &&
          group.project === query.project &&
          group.role === query.role &&
          group.profile === query.profile &&
          group.triple === entry.key &&
          group.taskId !== currentTaskId &&
          group.originalTaskAtMs >= lowerMs &&
          group.originalTaskAtMs <= asOfMs,
      )
      .map(([key, group]) => ({ key, group }));
    const seenTasks = new Set<string>();
    const ordered = eligible
      .filter(({ group }) => {
        if (seenTasks.has(group.taskId)) return false;
        seenTasks.add(group.taskId);
        return true;
      })
      .sort(
        (a, b) =>
          b.group.originalTaskAtMs - a.group.originalTaskAtMs ||
          (a.group.taskId < b.group.taskId ? -1 : a.group.taskId > b.group.taskId ? 1 : 0),
      );
    const selected = ordered.slice(0, HISTORY_TASK_LIMIT);

    const samples: Record<string, SampleVector> = {};
    const contributions: Contribution[] = [];
    let historyAdjustment = 0;
    const dComponents = { extensionProvisional: 0, externalOffset: 0 };
    const rComponents = {
      uniquePositiveByRoot: {} as Record<string, number>,
      positiveRaw: 0,
      positiveCapped: 0,
      negativeByRoot: {} as Record<string, number>,
    };
    for (const { key, group } of selected) {
      const detail = detailByKey.get(key)!;
      samples[group.taskId] = detail.vector;
      historyAdjustment += detail.vector[4];
      contributions.push(...detail.contributions);
      dComponents.extensionProvisional += detail.dComponents.provisional;
      dComponents.externalOffset += detail.dComponents.externalOffset;
      rComponents.positiveRaw += detail.rComponents.positiveRaw;
      rComponents.positiveCapped += detail.rComponents.positiveCapped;
      for (const [root, value] of Object.entries(detail.rComponents.positiveByRoot)) {
        rComponents.uniquePositiveByRoot[root] = (rComponents.uniquePositiveByRoot[root] ?? 0) + value;
      }
      for (const [root, value] of Object.entries(detail.rComponents.negativeByRoot)) {
        rComponents.negativeByRoot[root] = (rComponents.negativeByRoot[root] ?? 0) + value;
      }
    }
    historyAdjustment = clamp(historyAdjustment, -H_CAP, H_CAP);
    // `0 - i*step` (not `-i*step`) so index 0 yields +0, not -0;
    // assert.strictEqual distinguishes -0 from 0 via Object.is.
    const baseScore = 0 - index * BASELINE_STEP;
    return {
      alias: entry.alias,
      identity: entry.identity,
      samples,
      historyAdjustment,
      baseScore,
      score: baseScore + historyAdjustment,
      relativeWeight: null,
      probability: 0,
      displayPercent: '',
      explain: { contributions, dComponents, rComponents },
    };
  });

  // Weights / probabilities. Doubles are kept at full precision; only the
  // display percentage is rounded to two decimals.
  if (mode === 'adaptive') {
    const maxScore = Math.max(...candidates.map((candidate) => candidate.score));
    const weights = candidates.map((candidate) => 2 ** ((candidate.score - maxScore) / SCORE_INTERVAL));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index]!;
      const weight = weights[index]!;
      candidate.relativeWeight = weight;
      // Association is `(0.85 * w) / Σw`, not `0.85 * (w / Σw)`: the two differ
      // in the last double bit and the frozen 02C0 golden uses the former
      // (verified digit-exact on all 39 rows). No early rounding anywhere.
      candidate.probability = (FIRST_CHOICE_SHARE * weight) / total + EXPLORATION_SHARE / N;
      candidate.displayPercent = (candidate.probability * 100).toFixed(2) + '%';
    }
  } else {
    // Fixed profile: keep the deduplicated configuration order; first is 1,
    // the rest 0, while still recording every candidate's score.
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index]!;
      candidate.relativeWeight = null;
      candidate.probability = index === 0 ? 1 : 0;
      candidate.displayPercent = (candidate.probability * 100).toFixed(2) + '%';
    }
  }

  const result: QueryResult = {
    id: query.id,
    scenarioId: scenario.id,
    policyVersion: POLICY_VERSION,
    mode,
    candidates,
  };
  if (mode === 'fixed') {
    result.primary = deduped[0]?.alias ?? '';
    result.fallbackOrder = deduped.slice(1).map((entry) => entry.alias);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Public entry points
// ---------------------------------------------------------------------------

/** Score one query of one scenario against the frozen policy v1. */
export function computeRoutingPolicyV1(
  facts: RoutingFacts,
  scenarioId: string,
  queryId: string,
): QueryResult {
  const scenario = facts.scenarios.find((item) => item.id === scenarioId);
  if (scenario === undefined) throw new Error(`unknown scenario: ${scenarioId}`);
  const query = scenario.queries.find((item) => item.id === queryId);
  if (query === undefined) throw new Error(`unknown query: ${queryId}`);
  return computeQuery(facts, scenario, query);
}

/** Score every query of every scenario (deterministic order: scenario -> query). */
export function evaluateAllQueries(facts: RoutingFacts): QueryResult[] {
  const results: QueryResult[] = [];
  for (const scenario of facts.scenarios) {
    for (const query of scenario.queries) {
      results.push(computeQuery(facts, scenario, query));
    }
  }
  return results;
}

/** Explanation view of the same computation (shares computeRoutingPolicyV1). */
export function explainRoutingPolicyV1(
  facts: RoutingFacts,
  scenarioId: string,
  queryId: string,
): ExplainResult {
  const result = computeRoutingPolicyV1(facts, scenarioId, queryId);
  return {
    id: result.id,
    scenarioId: result.scenarioId,
    candidates: result.candidates.map((candidate) => ({
      alias: candidate.alias,
      score: candidate.score,
      probability: candidate.probability,
      displayPercent: candidate.displayPercent,
      contributions: candidate.explain.contributions,
    })),
  };
}
