/**
 * scorecard.v1 lead projection: `leadBatches[]` rows + their evidence entries
 * (pure functions, no I/O).
 *
 * PF-OBS-01B1-L. Semantics are the frozen contract
 * `docs/engineering/plans/PF-OBS-02S-scorecard-v1.md` §六/§八 with the
 * 2026-12-04 PF-OBS-02S-FIX errata (§十二-1..7) applied; the gold standard is
 * `tests/fixtures/scorecard/{events,expected}.json` (read-only). The
 * reproduction is exact, including key insertion order (byte-identical
 * serialization), because the frozen expected output is the acceptance oracle.
 *
 * Deliberate scope cuts (plan 56 「OBS M / L / B1」 row + task non-goals):
 * - Independent of the model-card projection (PF-OBS-01B1-M): this file never
 *   touches modelCards, cost entries, card metrics or attribution ledgers.
 * - No response envelope, no roots/authorization, no pagination, no CLI/MCP
 *   entry — those belong to the merge package (PF-OBS-01B1).
 *
 * Determinism: the evaluation time is `config.asOf` from the input fact set,
 * never a live clock; same input => same bytes. Bad input throws
 * `ScorecardLeadInputError` with the offending field path (the command layer
 * turns it into an error envelope, no stack leak).
 *
 * Contract-silent choice (disclosed in the receipt, not in the frozen gold):
 * budgets of one batch spanning >=2 `measurementScope` buckets are NOT mixed
 * into a single median (§六 「跨 scope 不混排」); the deviation metrics then
 * report `unknown` with every usable pair in `excludedByReason` under
 * `multi_scope_not_comparable`. With a single bucket (the fixture case) the
 * frozen values are reproduced unchanged.
 */

/** Input record does not match the frozen scorecard fact shape; `path` names the field. */
export class ScorecardLeadInputError extends Error {
  readonly path: string;

  constructor(message: string, path: string) {
    super(message);
    this.name = 'ScorecardLeadInputError';
    this.path = path;
  }
}

export type FactState = 'known' | 'unknown' | 'partial' | 'conflict';

export interface LeadExclusion {
  reason: string;
  count: number;
  sampleRefs: string[];
}

/** One lead metric: the fixed §四 fact value set with metricId/unit. */
export interface LeadMetric {
  metricId: string;
  unit: string;
  value: number | null;
  state: FactState;
  reason: string | null;
  numerator: number | null;
  denominator: number | null;
  nKnown: number;
  nEligible: number;
  nUnknown: number;
  excludedByReason: LeadExclusion[];
  unknownSampleRefs: string[];
  evidenceIds: string[];
  sampleRefs: string[];
  rankingEligible: boolean;
}

export interface LeadPendingDecision {
  decisionId: string;
  waiting_at_asOf_minutes: number;
  needs: string | null;
}

/** §六 fixed projection (erratum §十二-3): no entry may drop a field. */
export interface LeadModelFitReview {
  fitId: string;
  taskId: string;
  fit: string;
  requiresPreDispatchConstraints: boolean;
  independentlyReviewed: boolean;
  excludedByReason: string | null;
  evidenceIds: string[];
}

/** Three-level coverage field set (§十二-5): identical names on every level. */
export interface LeadCoverage {
  tasksObserved: number;
  attemptsObserved: number;
  adjudicated: number;
  priced: number;
  pricedCurrencyCounts: Record<string, number>;
  ledgerInvalid: number;
  windowsChecked: boolean;
}

export interface LeadBatchRow {
  batchId: string;
  leadId: string | null;
  nBatchTasks: number;
  metrics: LeadMetric[];
  pendingDecisions: LeadPendingDecision[];
  modelFitReviews: LeadModelFitReview[];
  coverage: LeadCoverage;
}

/** Evidence entry (§八): projectId always; adjudication entries carry worktreeId. */
export interface LeadEvidenceEntry {
  id: string;
  projectId: string | null;
  worktreeId: string | null;
  kind: string;
  locator: string;
  docId?: string;
}

// ---- normalized input fact types ----

interface BatchFact {
  batchId: string;
  leadId: string | null;
  leadAttributionVerifiable: boolean;
}

interface RunFact {
  runId: string;
  taskId: string;
  batchId: string | null;
  at: string;
  usage: { priceCredential: boolean; amount: number | null; currency: string | null } | null;
}

interface AdjudicationFact {
  adjudicationId: string;
  taskId: string;
  batchId: string;
  at: string;
  sourceBlob: string;
  worktreeId: string | null;
}

interface ReworkFact {
  eventId: string;
  taskId: string;
  kind: string;
}

interface BudgetFact {
  taskId: string;
  batchId: string;
  plannedMinutes: number;
  actualMinutes: number | null;
  measurementScope: string | null;
}

interface DecisionFact {
  decisionId: string;
  batchId: string;
  materialReadyAt: string | null;
  escalatedAt: string | null;
  decidedAt: string | null;
  decider: string | null;
  needs: string | null;
  receiptRecord: string | null;
}

interface FitFact {
  fitId: string;
  batchId: string;
  taskId: string;
  fit: string;
  requiresPreDispatchConstraints: boolean;
  independentlyReviewed: boolean;
}

export interface ScorecardLeadFacts {
  projectId: string | null;
  asOf: string;
  windowFrom: string;
  windowTo: string;
  batches: BatchFact[];
  agentRuns: RunFact[];
  adjudications: AdjudicationFact[];
  reworkEvents: ReworkFact[];
  budgets: BudgetFact[];
  decisions: DecisionFact[];
  modelFitReviews: FitFact[];
}

// ---- parsing ----

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function reqArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) throw new ScorecardLeadInputError(`${path} must be an array in the scorecard fact set`, path);
  return value;
}

function reqString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value === '') {
    throw new ScorecardLeadInputError(`${path} must be a non-empty string`, path);
  }
  return value;
}

function isoString(value: unknown, path: string): string {
  const s = reqString(value, path);
  if (!Number.isFinite(Date.parse(s))) throw new ScorecardLeadInputError(`${path} is not a parseable UTC timestamp: ${s}`, path);
  return s;
}

function strOrNull(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new ScorecardLeadInputError(`${path} must be a string or null`, path);
  return value;
}

function isoOrNull(value: unknown, path: string): string | null {
  if (value === null || value === undefined) return null;
  return isoString(value, path);
}

function numOrNull(value: unknown, path: string): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ScorecardLeadInputError(`${path} must be a finite number or null`, path);
  }
  return value;
}

function reqNumber(value: unknown, path: string): number {
  const n = numOrNull(value, path);
  if (n === null) throw new ScorecardLeadInputError(`${path} must be a finite number`, path);
  return n;
}

/** Parse and normalize a scorecard fact set (the events document). */
export function parseLeadFacts(input: unknown): ScorecardLeadFacts {
  if (!isRecord(input)) throw new ScorecardLeadInputError('scorecard fact set must be an object', '(root)');
  const config = isRecord(input.config) ? input.config : (() => {
    throw new ScorecardLeadInputError('config must be an object', 'config');
  })();
  const asOf = isoString(config.asOf, 'config.asOf');
  const windowFrom = isoString(config.windowFrom, 'config.windowFrom');
  const windowTo = isoString(config.windowTo, 'config.windowTo');

  const project = isRecord(input.project) ? input.project : null;
  const projectId = project ? strOrNull(project.projectId, 'project.projectId') : null;

  const batchesRaw = reqArray(input.batches, 'batches');
  const batches: BatchFact[] = batchesRaw.map((b, i) => {
    if (!isRecord(b)) throw new ScorecardLeadInputError(`batches[${i}] must be an object`, `batches[${i}]`);
    return {
      batchId: reqString(b.batchId, `batches[${i}].batchId`),
      leadId: strOrNull(b.leadId, `batches[${i}].leadId`),
      leadAttributionVerifiable: b.leadAttributionVerifiable === true,
    };
  });
  const seenRow = new Set<string>();
  for (const b of batches) {
    const k = `${b.batchId}|${b.leadId ?? ''}`;
    if (seenRow.has(k)) {
      throw new ScorecardLeadInputError(`duplicate batchId x leadId row in batches: ${b.batchId}`, 'batches');
    }
    seenRow.add(k);
  }

  const agentRuns: RunFact[] = reqArray(input.agentRuns, 'agentRuns').map((r, i) => {
    if (!isRecord(r)) throw new ScorecardLeadInputError(`agentRuns[${i}] must be an object`, `agentRuns[${i}]`);
    let usage: RunFact['usage'] = null;
    if (r.usage !== undefined && r.usage !== null) {
      if (!isRecord(r.usage)) throw new ScorecardLeadInputError(`agentRuns[${i}].usage must be an object`, `agentRuns[${i}].usage`);
      const cost = isRecord(r.usage.cost) ? r.usage.cost : {};
      usage = {
        priceCredential: r.usage.priceCredential === true,
        amount: numOrNull(cost.amount, `agentRuns[${i}].usage.cost.amount`),
        currency: strOrNull(cost.currency, `agentRuns[${i}].usage.cost.currency`),
      };
    }
    return {
      runId: reqString(r.runId, `agentRuns[${i}].runId`),
      taskId: reqString(r.taskId, `agentRuns[${i}].taskId`),
      batchId: strOrNull(r.batchId, `agentRuns[${i}].batchId`),
      at: isoString(r.at, `agentRuns[${i}].at`),
      usage,
    };
  });

  const adjudications: AdjudicationFact[] = reqArray(input.adjudications, 'adjudications').map((a, i) => {
    if (!isRecord(a)) throw new ScorecardLeadInputError(`adjudications[${i}] must be an object`, `adjudications[${i}]`);
    return {
      adjudicationId: reqString(a.adjudicationId, `adjudications[${i}].adjudicationId`),
      taskId: reqString(a.taskId, `adjudications[${i}].taskId`),
      batchId: reqString(a.batchId, `adjudications[${i}].batchId`),
      at: isoString(a.at, `adjudications[${i}].at`),
      sourceBlob: reqString(a.sourceBlob, `adjudications[${i}].sourceBlob`),
      worktreeId: strOrNull(a.worktreeId, `adjudications[${i}].worktreeId`),
    };
  });

  const reworkEvents: ReworkFact[] = reqArray(input.reworkEvents, 'reworkEvents').map((e, i) => {
    if (!isRecord(e)) throw new ScorecardLeadInputError(`reworkEvents[${i}] must be an object`, `reworkEvents[${i}]`);
    return {
      eventId: reqString(e.eventId, `reworkEvents[${i}].eventId`),
      taskId: reqString(e.taskId, `reworkEvents[${i}].taskId`),
      kind: reqString(e.kind, `reworkEvents[${i}].kind`),
    };
  });

  const budgets: BudgetFact[] = reqArray(input.budgets, 'budgets').map((b, i) => {
    if (!isRecord(b)) throw new ScorecardLeadInputError(`budgets[${i}] must be an object`, `budgets[${i}]`);
    return {
      taskId: reqString(b.taskId, `budgets[${i}].taskId`),
      batchId: reqString(b.batchId, `budgets[${i}].batchId`),
      plannedMinutes: reqNumber(b.plannedMinutes, `budgets[${i}].plannedMinutes`),
      actualMinutes: numOrNull(b.actualMinutes, `budgets[${i}].actualMinutes`),
      measurementScope: strOrNull(b.measurementScope, `budgets[${i}].measurementScope`),
    };
  });
  const seenBudget = new Set<string>();
  for (const b of budgets) {
    if (seenBudget.has(b.taskId)) {
      throw new ScorecardLeadInputError(`duplicate budget taskId: ${b.taskId} (budget evidence ids key on taskId)`, 'budgets');
    }
    seenBudget.add(b.taskId);
  }

  const decisions: DecisionFact[] = reqArray(input.decisions, 'decisions').map((d, i) => {
    if (!isRecord(d)) throw new ScorecardLeadInputError(`decisions[${i}] must be an object`, `decisions[${i}]`);
    return {
      decisionId: reqString(d.decisionId, `decisions[${i}].decisionId`),
      batchId: reqString(d.batchId, `decisions[${i}].batchId`),
      materialReadyAt: isoOrNull(d.materialReadyAt, `decisions[${i}].materialReadyAt`),
      escalatedAt: isoOrNull(d.escalatedAt, `decisions[${i}].escalatedAt`),
      decidedAt: isoOrNull(d.decidedAt, `decisions[${i}].decidedAt`),
      decider: strOrNull(d.decider, `decisions[${i}].decider`),
      needs: strOrNull(d.needs, `decisions[${i}].needs`),
      receiptRecord: strOrNull(d.receiptRecord, `decisions[${i}].receiptRecord`),
    };
  });

  const modelFitReviews: FitFact[] = reqArray(input.modelFitReviews, 'modelFitReviews').map((f, i) => {
    if (!isRecord(f)) throw new ScorecardLeadInputError(`modelFitReviews[${i}] must be an object`, `modelFitReviews[${i}]`);
    const fit = reqString(f.fit, `modelFitReviews[${i}].fit`);
    if (fit !== 'fit' && fit !== 'not_fit' && fit !== 'unknown') {
      throw new ScorecardLeadInputError(`modelFitReviews[${i}].fit must be fit|not_fit|unknown, got ${fit}`, `modelFitReviews[${i}].fit`);
    }
    return {
      fitId: reqString(f.fitId, `modelFitReviews[${i}].fitId`),
      batchId: reqString(f.batchId, `modelFitReviews[${i}].batchId`),
      taskId: reqString(f.taskId, `modelFitReviews[${i}].taskId`),
      fit,
      requiresPreDispatchConstraints: Array.isArray(f.preDispatchConstraints) && f.preDispatchConstraints.length > 0,
      independentlyReviewed: f.independentlyReviewed === true,
    };
  });

  return {
    projectId, asOf, windowFrom, windowTo,
    batches, agentRuns, adjudications, reworkEvents, budgets, decisions, modelFitReviews,
  };
}

// ---- derivation helpers (frozen recompute semantics) ----

const srt = (xs: string[]): string[] => [...xs].sort();
/** Window check is lexicographic on ISO-UTC strings, left-closed right-open. */
const inWindowOf = (from: string, to: string) => (at: string | null): boolean =>
  at !== null && at >= from && at < to;
const minutes = (a: string, b: string): number => Math.round((Date.parse(b) - Date.parse(a)) / 60000);
const r4 = (x: number): number => Math.round(x * 10000) / 10000;
const median = (xs: number[]): number => {
  const s = [...xs].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

interface DedupResult {
  kept: AdjudicationFact[];
  excluded: AdjudicationFact[];
}

/** Cross-tree dedup by (taskId, sourceBlob); earliest `at` wins, tie breaks on id. */
function dedupeAdjudications(list: AdjudicationFact[]): DedupResult {
  const byKey = new Map<string, AdjudicationFact>();
  const excluded: AdjudicationFact[] = [];
  const ordered = [...list].sort((x, y) =>
    x.at < y.at ? -1 : x.at > y.at ? 1 : (x.adjudicationId < y.adjudicationId ? -1 : x.adjudicationId > y.adjudicationId ? 1 : 0));
  for (const a of ordered) {
    const k = `${a.taskId}|${a.sourceBlob}`;
    if (!byKey.has(k)) byKey.set(k, a);
    else excluded.push(a);
  }
  return { kept: [...byKey.values()], excluded };
}

/** §四/§十二-1: unknown-class samples never land in excludedByReason. */
const UNKNOWN_CLASS_REASONS = new Set(['running', 'no_price_credential']);

interface ExclInput {
  reason: string;
  refs: string[];
}

interface FactInput {
  value: number | null;
  state: FactState;
  reason: string | null;
  numerator: number | null;
  denominator: number | null;
  nKnown: number;
  nEligible: number;
  nUnknown: number;
  excluded: ExclInput[];
  unknownRefs: string[];
  evidenceIds: string[];
  sampleRefs: string[];
}

/** Builds a metric body with the fixed §四 key insertion order. */
function fact(input: FactInput): Omit<LeadMetric, 'metricId' | 'unit'> {
  const excludedByReason = input.excluded
    .filter((e) => e.refs.length > 0)
    .map((e) => ({ reason: e.reason, count: e.refs.length, sampleRefs: srt(e.refs) }));
  return {
    // §四: unknown/conflict must carry value null (callers pass null there).
    value: input.value,
    state: input.state,
    reason: input.reason,
    numerator: input.numerator,
    denominator: input.denominator,
    nKnown: input.nKnown,
    nEligible: input.nEligible,
    nUnknown: input.nUnknown,
    excludedByReason,
    unknownSampleRefs: srt(input.unknownRefs),
    evidenceIds: srt(input.evidenceIds),
    sampleRefs: srt(input.sampleRefs),
    rankingEligible: false,
  };
}

function pricedCounts(usages: RunFact[], from: string, to: string): { priced: number; pricedCurrencyCounts: Record<string, number> } {
  const inW = inWindowOf(from, to);
  const priced = usages.filter((r) =>
    r.usage !== null && inW(r.at) && r.usage.priceCredential === true && r.usage.amount !== null);
  const counts: Record<string, number> = {};
  const currencies = [...new Set(
    priced.map((r) => r.usage!.currency).filter((c): c is string => c !== null),
  )];
  for (const cur of srt(currencies)) {
    counts[cur] = priced.filter((r) => r.usage!.currency === cur).length;
  }
  return { priced: priced.length, pricedCurrencyCounts: counts };
}

// ---- lead rows ----

/**
 * Attributed rows emit metrics in the frozen order
 * batch_rework_rate → decision_latency_median → escalation_latency_median →
 * estimate_abs_deviation_median → estimate_signed_deviation_median.
 */
/** Unattributed rows keep the frozen (lexicographic) order of the gold output. */
const UNATTRIBUTED_METRIC_IDS = [
  'batch_rework_rate', 'decision_latency_median', 'estimate_abs_deviation_median',
  'estimate_signed_deviation_median', 'escalation_latency_median',
];
const unitFor = (id: string): string => (id.includes('latency') ? 'minutes' : 'ratio');

function buildLeadRow(batch: BatchFact, f: ScorecardLeadFacts): LeadBatchRow {
  const inW = inWindowOf(f.windowFrom, f.windowTo);
  const attributed = batch.leadAttributionVerifiable === true && batch.leadId !== null;
  const batchRuns = f.agentRuns.filter((r) => r.batchId === batch.batchId && inW(r.at));
  const batchTasks = srt([...new Set(batchRuns.map((r) => r.taskId))]);
  const ds = f.decisions.filter((d) => d.batchId === batch.batchId);
  // §十二-2: pending entry needs decidedAt:null && materialReadyAt set only;
  // receiptRecord:"missing" never hides a pending item, and unattributed
  // rows list pending too.
  const pending: LeadPendingDecision[] = ds
    .filter((d) => d.decidedAt === null && d.materialReadyAt !== null)
    .map((d) => ({ decisionId: d.decisionId, waiting_at_asOf_minutes: minutes(d.materialReadyAt as string, f.asOf), needs: d.needs }))
    .sort((x, y) => (x.decisionId < y.decisionId ? -1 : x.decisionId > y.decisionId ? 1 : 0));
  const { kept: keptAdj, excluded: dupAdj } = dedupeAdjudications(
    f.adjudications.filter((a) => a.batchId === batch.batchId && inW(a.at)));
  const adjudicated = srt([...new Set(keptAdj.map((a) => a.taskId))]);
  const pc = pricedCounts(batchRuns, f.windowFrom, f.windowTo);
  const coverage: LeadCoverage = {
    tasksObserved: batchTasks.length,
    attemptsObserved: batchRuns.length,
    adjudicated: adjudicated.length,
    priced: pc.priced,
    pricedCurrencyCounts: pc.pricedCurrencyCounts,
    ledgerInvalid: 0,
    windowsChecked: true,
  };
  const row: LeadBatchRow = {
    batchId: batch.batchId,
    leadId: attributed ? batch.leadId : null,
    nBatchTasks: batchTasks.length,
    metrics: [],
    pendingDecisions: pending,
    modelFitReviews: [],
    coverage,
  };

  if (!attributed) {
    // §六: takeover identity/time not verifiable -> every metric unknown,
    // batch samples excluded as lead_unattributed; never attributed onward.
    for (const id of UNATTRIBUTED_METRIC_IDS) {
      row.metrics.push({
        metricId: id,
        unit: unitFor(id),
        ...fact({
          value: null, state: 'unknown',
          reason: `lead takeover identity/time not verifiable for ${batch.batchId}; not attributed to the current lead (${batchTasks.length} samples in batch excluded as lead_unattributed)`,
          numerator: null, denominator: null, nKnown: 0, nEligible: 0, nUnknown: 0,
          excluded: [{ reason: 'lead_unattributed', refs: srt(batchTasks) }],
          unknownRefs: [], evidenceIds: [], sampleRefs: [],
        }),
      });
    }
    return row;
  }

  // ---- estimate deviations (§六: same task, same measurementScope) ----
  const bs = f.budgets.filter((b) => b.batchId === batch.batchId);
  const usableAll = bs.filter((b) => b.plannedMinutes > 0 && b.actualMinutes !== null);
  const exclPlanned = bs.filter((b) => b.plannedMinutes <= 0);
  const unkActual = bs.filter((b) => b.plannedMinutes > 0 && b.actualMinutes === null);
  const buckets = new Map<string, BudgetFact[]>();
  for (const b of usableAll) {
    const k = b.measurementScope ?? '__no_scope__';
    const arr = buckets.get(k) ?? [];
    arr.push(b);
    buckets.set(k, arr);
  }
  const multiScope = buckets.size >= 2;
  const usable = multiScope ? [] : usableAll;
  const n = usable.length;
  const signed = usable.map((b) => ((b.actualMinutes as number) - b.plannedMinutes) / b.plannedMinutes);
  const medS = n === 0 ? null : r4(median(signed));
  const medA = n === 0 ? null : r4(median(signed.map(Math.abs)));
  const budgetRef = (b: BudgetFact): string => `E-budget-${b.taskId}`;
  const mkDev = (metricId: string, value: number | null): LeadMetric => {
    const exclusions: ExclInput[] = [
      { reason: 'planned_not_positive', refs: exclPlanned.map((b) => b.taskId) },
    ];
    if (multiScope) exclusions.push({ reason: 'multi_scope_not_comparable', refs: usableAll.map((b) => b.taskId) });
    return {
      metricId,
      unit: 'ratio',
      ...fact({
        value,
        state: multiScope || n === 0 ? 'unknown' : 'known',
        reason: multiScope
          ? `batch budgets span ${buckets.size} measurementScope buckets; scorecard-metrics.v1 does not mix scopes into one median`
          : (n === 0 ? 'no pair with planned>0 and verifiable actual after enumeration' : `median over ${n} same-scope pairs; even N averages the two middle values`),
        numerator: null, denominator: null,
        nKnown: multiScope ? 0 : n, nEligible: multiScope ? 0 : n, nUnknown: unkActual.length,
        excluded: exclusions,
        unknownRefs: unkActual.map((b) => b.taskId),
        evidenceIds: usable.map(budgetRef),
        sampleRefs: usable.map((b) => b.taskId),
      }),
    };
  };

  // ---- batch rework rate: evidenced sendbacks only, deduped cross-tree ----
  const sendbacks = f.reworkEvents.filter((e) => e.kind === 'audit_sendback'
    && adjudicated.includes(e.taskId)
    && batchRuns.some((r) => r.taskId === e.taskId));
  const reworkTasks = srt([...new Set(sendbacks.map((e) => e.taskId))]);
  const dN = adjudicated.length;
  const reworkUnknown = batchTasks.filter((t) => !adjudicated.includes(t));

  // ---- decision / escalation latency ----
  const latencies = ds
    .filter((d) => d.materialReadyAt !== null && d.decidedAt !== null && d.decider !== null)
    .map((d) => ({ id: d.decisionId, m: minutes(d.materialReadyAt as string, d.decidedAt as string) }));
  const esc = ds
    .filter((d) => d.escalatedAt !== null && d.decidedAt !== null)
    .map((d) => ({ id: d.decisionId, m: minutes(d.escalatedAt as string, d.decidedAt as string) }));
  // §六/§十二-2: unknown for decision latency = missing material-ready time;
  // pending items are excluded from the median but stay visible above.
  const dUnknown = ds.filter((d) => d.materialReadyAt === null);
  // 缺接收记录 (receiptRecord:"missing") -> escalation nUnknown; never "escalated".
  const escUnknown = ds.filter((d) => d.receiptRecord === 'missing');
  const medLat = latencies.length === 0 ? null : median(latencies.map((x) => x.m));
  const medEsc = esc.length === 0 ? null : median(esc.map((x) => x.m));

  row.metrics = [
    {
      metricId: 'batch_rework_rate',
      unit: 'ratio',
      ...fact({
        value: dN === 0 ? null : r4(reworkTasks.length / dN),
        state: dN === 0 ? 'unknown' : 'known',
        reason: dN === 0 ? 'no adjudicated task in batch' : null,
        numerator: reworkTasks.length, denominator: dN, nKnown: dN, nEligible: dN, nUnknown: reworkUnknown.length,
        excluded: [{ reason: 'cross_tree_duplicate', refs: dupAdj.map((a) => a.adjudicationId) }],
        unknownRefs: reworkUnknown,
        evidenceIds: keptAdj.map((a) => `E-adj-${a.adjudicationId}`).concat(sendbacks.map((e) => `E-rw-${e.eventId}`)),
        sampleRefs: reworkTasks,
      }),
    },
    {
      metricId: 'decision_latency_median',
      unit: 'minutes',
      ...fact({
        value: medLat,
        state: latencies.length === 0 ? 'unknown' : 'known',
        reason: latencies.length === 0
          ? 'no pair with verifiable material-ready and decision time'
          : `median over ${latencies.length} decided items; open items are listed separately, not averaged in`,
        numerator: null, denominator: null,
        nKnown: latencies.length, nEligible: latencies.length + dUnknown.length, nUnknown: dUnknown.length,
        excluded: [{ reason: 'still_pending_at_asOf', refs: pending.map((p) => p.decisionId) }],
        unknownRefs: dUnknown.map((d) => d.decisionId),
        evidenceIds: latencies.map((x) => `E-decision-${x.id}`).concat(dUnknown.map((x) => `E-decision-${x.decisionId}`)),
        sampleRefs: latencies.map((x) => x.id),
      }),
    },
    {
      metricId: 'escalation_latency_median',
      unit: 'minutes',
      ...fact({
        value: medEsc,
        state: esc.length === 0 ? 'unknown' : 'known',
        reason: esc.length === 0
          ? 'no verified escalation receipt'
          : `median over ${esc.length} escalated items (transfer-received -> decision; user wait listed separately)`,
        numerator: null, denominator: null,
        nKnown: esc.length, nEligible: esc.length + escUnknown.length, nUnknown: escUnknown.length,
        excluded: [],
        unknownRefs: escUnknown.map((d) => d.decisionId),
        evidenceIds: esc.map((x) => `E-decision-${x.id}`).concat(escUnknown.map((d) => `E-decision-${d.decisionId}`)),
        sampleRefs: esc.map((x) => x.id),
      }),
    },
    mkDev('estimate_abs_deviation_median', medA),
    mkDev('estimate_signed_deviation_median', medS),
  ];
  // Sanity: unknown-class reasons must never be emitted as exclusions (§四).
  for (const m of row.metrics) {
    for (const e of m.excludedByReason) {
      if (UNKNOWN_CLASS_REASONS.has(e.reason)) {
        throw new ScorecardLeadInputError(`internal invariant violated: unknown-class reason ${e.reason} in excludedByReason of ${batch.batchId}/${m.metricId}`, m.metricId);
      }
    }
  }

  row.modelFitReviews = f.modelFitReviews
    .filter((x) => x.batchId === batch.batchId)
    .sort((x, y) => (x.fitId < y.fitId ? -1 : x.fitId > y.fitId ? 1 : 0))
    .map((x): LeadModelFitReview => ({
      fitId: x.fitId,
      taskId: x.taskId,
      fit: x.independentlyReviewed ? x.fit : 'unknown',
      requiresPreDispatchConstraints: x.requiresPreDispatchConstraints,
      independentlyReviewed: x.independentlyReviewed,
      excludedByReason: x.independentlyReviewed ? null : 'self_report_only',
      evidenceIds: [`E-fit-${x.fitId}`],
    }));
  return row;
}

/**
 * Project the frozen fact set into `leadBatches[]` rows, ordered by
 * (batchId, leadId) with the unattributed row (leadId null) first inside a
 * batch so hand-offs (same batchId, different leadId) stay traceable.
 */
export function projectLeadBatches(f: ScorecardLeadFacts): LeadBatchRow[] {
  return f.batches
    .map((b) => buildLeadRow(b, f))
    .sort((a, b) => (a.batchId < b.batchId ? -1 : a.batchId > b.batchId ? 1
      : ((a.leadId ?? '') < (b.leadId ?? '') ? -1 : (a.leadId ?? '') > (b.leadId ?? '') ? 1 : 0)));
}

/**
 * Drill candidates for excluded/unknown sample refs (§八: 分母/排除/未知样本
 * 必须可展开到证据 ID). Only samples keyed by lead-side fact kinds (budget
 * taskIds, adjudication ids, decision ids) get candidates; task samples whose
 * chain runs through agent runs (e.g. rework unknowns) are drilled by the
 * envelope owner (PF-OBS-01B1), which owns the agent_run evidence kind.
 */
function drillCandidates(metricId: string, kind: 'excluded' | 'unknown', reason: string | undefined, list: string[]): string[] {
  if (metricId.startsWith('estimate_')) {
    // lead_unattributed refs are batch-level task exclusions, not budget-row
    // exclusions; only the budget-caliber reasons expand to E-budget ids.
    if (kind === 'unknown' || reason === 'planned_not_positive' || reason === 'multi_scope_not_comparable') {
      return list.map((t) => `E-budget-${t}`);
    }
    return [];
  }
  if (metricId === 'batch_rework_rate' && kind === 'excluded' && reason === 'cross_tree_duplicate') {
    return list.map((id) => `E-adj-${id}`);
  }
  if (metricId === 'decision_latency_median'
    && (kind === 'unknown' || (kind === 'excluded' && reason === 'still_pending_at_asOf'))) {
    return list.map((id) => `E-decision-${id}`);
  }
  return [];
}

/**
 * Evidence entries backing the lead rows (§八 drill chain): every evidenceId
 * referenced by a metric or fit review, the decision entries of pending
 * items, and the resolved exclusions/unknowns that lead-side kinds can
 * expand to. Entries match the frozen gold shape: `projectId` always,
 * `worktreeId` per side for adjudications.
 */
export function buildLeadEvidence(f: ScorecardLeadFacts, rows: LeadBatchRow[]): LeadEvidenceEntry[] {
  const refs = new Set<string>();
  const derived = new Set<string>();
  for (const row of rows) {
    for (const m of row.metrics) {
      for (const id of m.evidenceIds) refs.add(id);
      for (const e of m.excludedByReason) {
        for (const id of drillCandidates(m.metricId, 'excluded', e.reason, e.sampleRefs)) derived.add(id);
      }
      for (const id of drillCandidates(m.metricId, 'unknown', undefined, m.unknownSampleRefs)) derived.add(id);
    }
    for (const r of row.modelFitReviews) for (const id of r.evidenceIds) refs.add(id);
    for (const p of row.pendingDecisions) refs.add(`E-decision-${p.decisionId}`);
  }
  const byId = new Map<string, LeadEvidenceEntry>();
  for (const a of f.adjudications) {
    byId.set(`E-adj-${a.adjudicationId}`, {
      id: `E-adj-${a.adjudicationId}`, projectId: f.projectId, worktreeId: a.worktreeId,
      kind: 'adjudication', locator: `events.json#adjudications/${a.adjudicationId}`, docId: a.sourceBlob,
    });
  }
  for (const e of f.reworkEvents) {
    byId.set(`E-rw-${e.eventId}`, {
      id: `E-rw-${e.eventId}`, projectId: f.projectId, worktreeId: null,
      kind: 'rework_event', locator: `events.json#reworkEvents/${e.eventId}`,
    });
  }
  for (const b of f.budgets) {
    byId.set(`E-budget-${b.taskId}`, {
      id: `E-budget-${b.taskId}`, projectId: f.projectId, worktreeId: null,
      kind: 'budget', locator: `events.json#budgets/${b.taskId}`,
    });
  }
  for (const d of f.decisions) {
    byId.set(`E-decision-${d.decisionId}`, {
      id: `E-decision-${d.decisionId}`, projectId: f.projectId, worktreeId: null,
      kind: 'decision', locator: `events.json#decisions/${d.decisionId}`,
    });
  }
  for (const x of f.modelFitReviews) {
    byId.set(`E-fit-${x.fitId}`, {
      id: `E-fit-${x.fitId}`, projectId: f.projectId, worktreeId: null,
      kind: 'model_fit_review', locator: `events.json#modelFitReviews/${x.fitId}`,
    });
  }
  const out: LeadEvidenceEntry[] = [];
  for (const id of refs) {
    const e = byId.get(id);
    if (!e) throw new ScorecardLeadInputError(`unresolved lead evidence reference ${id}`, id);
    out.push(e);
  }
  for (const id of derived) {
    const e = byId.get(id);
    if (e && !refs.has(id)) out.push(e);
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
