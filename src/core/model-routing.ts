import { createHash } from 'node:crypto';
import { isSuccessfulAgentRun } from './agent-runs.ts';
import type { AgentRunEntry } from './agent-runs.ts';
import { computeRoutingPolicyV1 } from './routing-policy-v1.ts';
import type { Contribution, RoutingFacts, SampleVector } from './routing-policy-v1.ts';
import type { ModelsConfig } from './models.ts';

export const HISTORY_DAYS = 30;
export const HISTORY_TASK_LIMIT = 5;
const BASELINE_STEP = 2;
const WINDOW_MS = HISTORY_DAYS * 24 * 60 * 60 * 1000;
const EXPLORATION_SHARE = 0.15;
const SCORE_INTERVAL = 4;

export type ReviewScore = -4 | 0 | 4;
export type RoutingStrategy = 'ranked' | 'weighted';

interface RoutingScope {
  role: string;
  profile: string;
  taskId: string;
}

export interface RoutingIdentity {
  agent: string;
  modelName: string;
  /** null means the adapter uses its configured or provider default. */
  reasoning: string | null;
}

export interface ModelRoutingSample {
  runId: string;
  taskId: string;
  at: string;
  execution: -1 | 1;
  review: ReviewScore;
}

export interface ModelRoutingScore extends RoutingIdentity {
  /** Local model alias in the profile. */
  model: string;
  baseline: number;
  executionScore: number;
  reviewScore: number;
  score: number;
  samples: ModelRoutingSample[];
  /** Long-run share of first-choice selections, as a fraction from 0 to 1. */
  chance?: number;
}

export function modelIdentity(config: Pick<ModelsConfig, 'models' | 'executors'>, modelId: string): RoutingIdentity {
  const entry = config.models[modelId]!;
  const agent = config.executors[entry.executor]!.agent ?? entry.executor;
  return { agent, modelName: entry.model, reasoning: entry.effort ?? null };
}

function identityKey({ agent, modelName, reasoning }: RoutingIdentity): string {
  return JSON.stringify([agent, modelName, reasoning]);
}

function recordIdentityKey(record: AgentRunEntry): string | undefined {
  if (record.modelName === undefined) return undefined;
  return identityKey({
    agent: record.agent ?? record.executor,
    modelName: record.modelName,
    reasoning: record.effort ?? null,
  });
}

export function rankModelCandidates(
  candidates: readonly string[],
  config: Pick<ModelsConfig, 'models' | 'executors'>,
  scope: RoutingScope,
  records: readonly AgentRunEntry[],
  reviewScoreFor: (record: AgentRunEntry) => ReviewScore,
  now: number,
  strategy: RoutingStrategy,
): ModelRoutingScore[] {
  const configuredKeys = new Set<string>();
  const configured = candidates.flatMap((model) => {
    const identity = modelIdentity(config, model);
    const key = identityKey(identity);
    if (strategy === 'weighted' && configuredKeys.has(key)) return [];
    configuredKeys.add(key);
    return [{ model, identity, key }];
  });
  const recent = records
    .map((record, index) => ({ record, index, time: Date.parse(record.at), key: recordIdentityKey(record) }))
    .filter(({ record, time, key }) => {
      if (key === undefined || !configuredKeys.has(key)) return false;
      if (record.role !== scope.role || record.profile !== scope.profile || record.taskId === scope.taskId) return false;
      if (time < now - WINDOW_MS || !(time <= now)) return false;
      return isSuccessfulAgentRun(record) || (record.exitCode !== 0 && record.failure === 'other');
    })
    .sort((a, b) => b.time - a.time || b.index - a.index);

  const samplesByIdentity = new Map<string, Map<string, ModelRoutingSample>>();
  for (const { record, key } of recent) {
    let samples = samplesByIdentity.get(key!);
    if (samples === undefined) {
      samples = new Map();
      samplesByIdentity.set(key!, samples);
    }
    if (samples.size === HISTORY_TASK_LIMIT || samples.has(record.taskId)) continue;
    const successful = isSuccessfulAgentRun(record);
    samples.set(record.taskId, {
      runId: record.runId,
      taskId: record.taskId,
      at: record.at,
      execution: successful ? 1 : -1,
      review: successful ? reviewScoreFor(record) : 0,
    });
  }

  const ranked = configured.map(({ model, identity, key }, index) => {
    const baseline = index === 0 ? 0 : -index * BASELINE_STEP;
    const samples = [...(samplesByIdentity.get(key)?.values() ?? [])];
    const executionScore = samples.reduce((sum, item) => sum + item.execution, 0);
    const reviewScore = samples.reduce((sum, item) => sum + item.review, 0);
    return { model, ...identity, baseline, executionScore, reviewScore, score: baseline + executionScore + reviewScore, samples };
  }).sort((a, b) => b.score - a.score || b.baseline - a.baseline);

  return strategy === 'weighted' ? orderWeightedCandidates(ranked, scope) : ranked;
}

/**
 * Reproducible per-dispatch draw: six SHA-256 bytes give an exactly
 * representable fraction in [0, 1) seeded by role, profile and taskId.
 * Shared by the legacy weighted strategy and the policy v1 shadow (M3: the
 * same seed governs both entries so order and fallback are comparable).
 */
export function hashDraw(scope: { role: string; profile: string; taskId: string }): number {
  return createHash('sha256')
    .update(JSON.stringify([scope.role, scope.profile, scope.taskId]))
    .digest()
    .readUIntBE(0, 6) / 2 ** 48;
}

function orderWeightedCandidates(ranked: ModelRoutingScore[], scope: RoutingScope): ModelRoutingScore[] {
  const highestScore = ranked[0]!.score;
  const weights = ranked.map(({ score }) => 2 ** ((score - highestScore) / SCORE_INTERVAL));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const eligible = ranked.map((candidate, index) => ({
    ...candidate,
    chance: (1 - EXPLORATION_SHARE) * (weights[index]! / total) + EXPLORATION_SHARE / ranked.length,
  }));

  const draw = hashDraw(scope);
  let cumulative = 0;
  const primaryIndex = eligible.findIndex(({ chance }) => {
    cumulative += chance;
    return draw < cumulative;
  });
  // The last share also covers any fractional rounding gap.
  const [primary] = eligible.splice(primaryIndex, 1);
  return [primary!, ...eligible];
}

// ---------------------------------------------------------------------------
// PF-ROUTING-02C-JOIN · policy v1 shadow comparison
// ---------------------------------------------------------------------------

export interface ShadowCandidateView {
  alias: string;
  baseScore: number;
  historyAdjustment: number;
  score: number;
  relativeWeight: number | null;
  probability: number;
  displayPercent: string;
  samples: Record<string, SampleVector>;
  contributions: Contribution[];
}

export interface ShadowComparison {
  policyVersion: string;
  mode: 'adaptive' | 'fixed';
  /** The reproducible draw inputs (F-AUD-04: asOf/knownAt defaults live in the scorer). */
  seed: { role: string; profile: string; taskId: string; draw: number | null };
  /** Scorer candidates, in deduplicated candidate order (not the draw order). */
  candidates: ShadowCandidateView[];
  /** The chain v1 WOULD dispatch: drawn first for adaptive, configured order for fixed. */
  order: string[];
  primary: string;
  oldPrimary: string;
  oldOrder: string[];
  drift: boolean;
  diagnostics: string[];
}

/**
 * Score the same live input with the frozen policy v1 and compare it with the
 * order the old selector produced. This never mutates the old path: it is the
 * read side of shadow mode (the caller decides whether to apply `order`).
 */
export function compareShadowSelection(args: {
  facts: RoutingFacts;
  scenarioId: string;
  queryId: string;
  scope: { role: string; profile: string; taskId: string };
  oldOrder: readonly string[];
  diagnostics?: readonly string[];
}): ShadowComparison {
  const result = computeRoutingPolicyV1(args.facts, args.scenarioId, args.queryId);
  const candidates: ShadowCandidateView[] = result.candidates.map((candidate) => ({
    alias: candidate.alias,
    baseScore: candidate.baseScore,
    historyAdjustment: candidate.historyAdjustment,
    score: candidate.score,
    relativeWeight: candidate.relativeWeight,
    probability: candidate.probability,
    displayPercent: candidate.displayPercent,
    samples: candidate.samples,
    contributions: candidate.explain.contributions,
  }));
  let order: string[];
  let draw: number | null = null;
  if (result.mode === 'fixed') {
    // Fixed profiles keep the deduplicated configured order (frozen policy).
    order = candidates.map((candidate) => candidate.alias);
  } else {
    draw = hashDraw(args.scope);
    const remaining = [...candidates];
    let cumulative = 0;
    const picked = remaining.findIndex((candidate) => {
      cumulative += candidate.probability;
      return draw !== null && draw < cumulative;
    });
    // The last share also covers any fractional rounding gap (same rule as the legacy draw).
    const [primary] = remaining.splice(picked === -1 ? remaining.length - 1 : picked, 1);
    order = [primary!.alias, ...remaining.map((candidate) => candidate.alias)];
  }
  const primary = result.mode === 'fixed' && result.primary !== undefined && result.primary !== ''
    ? result.primary
    : order[0]!;
  const oldPrimary = args.oldOrder[0] ?? '';
  return {
    policyVersion: result.policyVersion,
    mode: result.mode,
    seed: { role: args.scope.role, profile: args.scope.profile, taskId: args.scope.taskId, draw },
    candidates,
    order,
    primary,
    oldPrimary,
    oldOrder: [...args.oldOrder],
    drift: primary !== oldPrimary,
    diagnostics: [...(args.diagnostics ?? [])],
  };
}

// PF-ROUTE-HEALTH-01 · pure, non-authorizing view of a frozen local decision.
export interface RouteHealthSource { sourceRef: string; observedAt: string }
type Sourced<T> = RouteHealthSource & { value: T };
type RouteFailure = 'quota' | 'auth' | 'authentication' | 'authorization' | 'timeout' | 'policy' | 'security' | 'other' | 'unknown';
type NormalizedRouteFailure = Exclude<RouteFailure, 'auth'>;
type FrozenSeatScore = Pick<ShadowCandidateView, 'alias' | 'score' | 'relativeWeight' | 'probability' | 'contributions'>;
type FrozenRouteExplain = {
  policyVersion: string;
  order: readonly string[];
  candidates: readonly FrozenSeatScore[];
};

export type RouteHealthObservation =
  | ({ alias: string; kind: 'backend' } & Sourced<string>)
  | ({ alias: string; kind: 'balance' } & Sourced<{ remaining: number | null; resetAt: string | null }>)
  | ({ alias: string; kind: 'failure' } & Sourced<RouteFailure>)
  | ({ alias: string; kind: 'scorecard' } & Sourced<string>);

export interface RouteHealthInput {
  asOf: string;
  approvedAliases: readonly string[];
  ownerSeat?: string | null;
  /** This is an explicit permission to reorder the report, not to route. */
  allowQuotaDeprioritization?: boolean;
  frozenExplain?: Sourced<FrozenRouteExplain>;
  observations: readonly RouteHealthObservation[];
}

function routeTime(raw: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(raw)) return null;
  const time = Date.parse(raw);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString() === (raw.length === 20 ? raw.slice(0, -1) + '.000Z' : raw) ? time : null;
}

function sourcedBy(fact: RouteHealthSource, clock: number | null): boolean {
  const at = routeTime(fact.observedAt);
  return fact.sourceRef.trim() !== '' && at !== null && clock !== null && at <= clock;
}

function cmpRouteText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function routeSource(fact: RouteHealthSource): RouteHealthSource {
  return { sourceRef: fact.sourceRef, observedAt: fact.observedAt };
}

function latestRouteFact<T>(facts: readonly Sourced<T>[]): Sourced<T> | null {
  const ordered = [...facts].sort((a, b) => routeTime(b.observedAt)! - routeTime(a.observedAt)! ||
    cmpRouteText(a.sourceRef, b.sourceRef) || cmpRouteText(a.observedAt, b.observedAt));
  const first = ordered[0];
  if (first === undefined) return null;
  const time = routeTime(first.observedAt);
  // At the same time, disagreement means no attributable reading, never a tie-breaker.
  return ordered.some((fact) => routeTime(fact.observedAt) === time &&
    JSON.stringify(fact.value) !== JSON.stringify(first.value)) ? null : first;
}

function normalizeRouteFailure(value: RouteFailure): NormalizedRouteFailure {
  if (value === 'auth') return 'authentication';
  return ['quota', 'authentication', 'authorization', 'timeout', 'policy', 'security', 'other'].includes(value)
    ? value : 'unknown';
}

/**
 * Explain local proposals; no executor, dispatch, state write or authorization
 * is part of this API. Its observations apply to this decision window only.
 * Caller supplies the allowlist independently of scores and evidence.
 */
export function explainRouteHealth(input: RouteHealthInput) {
  const asOf = routeTime(input.asOf);
  const aliases = [...new Set(input.approvedAliases.filter((alias) => alias !== '' && alias.trim() === alias))];
  const ownerSeat = input.ownerSeat ?? null;
  const approved = new Set(aliases);
  const observations = input.observations.filter((fact) => approved.has(fact.alias) && sourcedBy(fact, asOf));
  const snapshot = input.frozenExplain;
  const explain = snapshot !== undefined && sourcedBy(snapshot, asOf) ? snapshot : null;
  const frozenOrder = new Map<string, number>();
  for (const alias of explain?.value.order ?? []) {
    if (approved.has(alias) && !frozenOrder.has(alias)) frozenOrder.set(alias, frozenOrder.size);
  }
  const candidates = aliases.map((alias) => {
    const rows = observations.filter((fact) => fact.alias === alias);
    const backend = latestRouteFact(rows.filter((fact) => fact.kind === 'backend').filter((fact) => fact.value.trim() !== ''));
    const balance = latestRouteFact(rows.filter((fact) => fact.kind === 'balance').map((fact) => ({
      ...routeSource(fact), value: {
        remaining: Number.isSafeInteger(fact.value.remaining) && (fact.value.remaining ?? -1) >= 0 ? fact.value.remaining : null,
        resetAt: fact.value.resetAt !== null && routeTime(fact.value.resetAt) !== null ? fact.value.resetAt : null,
      },
    })));
    const failure = latestRouteFact(rows.filter((fact) => fact.kind === 'failure')
      .map((fact) => ({ ...routeSource(fact), value: normalizeRouteFailure(fact.value) })));
    const cards = rows.filter((fact) => fact.kind === 'scorecard').filter((fact) => fact.value.trim() !== '')
      .map((fact) => ({ ...routeSource(fact), evidenceRef: fact.value }))
      .sort((a, b) => cmpRouteText(a.evidenceRef, b.evidenceRef) || cmpRouteText(a.observedAt, b.observedAt) || cmpRouteText(a.sourceRef, b.sourceRef));
    const scores = explain?.value.candidates.filter((row) => row.alias === alias) ?? [];
    const score = scores.length === 1 ? scores[0] : undefined;
    const quotaConcern = balance?.value.remaining === 0 || failure?.value === 'quota';
    return {
      alias,
      rankingReasons: [
        ...(alias === ownerSeat ? ['owner-preference'] : []),
        ...(alias !== ownerSeat && input.allowQuotaDeprioritization === true && quotaConcern
          ? ['observed-quota-deprioritized'] : []),
        frozenOrder.has(alias) ? 'frozen-explain-order' : 'allowlist-order',
        ...(balance?.value.remaining == null ? ['balance-unknown'] : []),
        ...(backend === null ? ['backend-unknown'] : []),
      ],
      backend: backend === null ? null : { backend: backend.value, ...routeSource(backend) },
      balance: balance === null ? { remaining: null, resetAt: null, sourceRef: null, observedAt: null }
        : { ...balance.value, ...routeSource(balance) },
      failure: failure === null ? null : { outcome: failure.value, ...routeSource(failure) },
      frozenRouting: score === undefined || explain === null ? null : {
        policyVersion: explain.value.policyVersion, ...routeSource(explain), score: score.score,
        relativeWeight: score.relativeWeight, probability: score.probability,
        // Existing scorer contributions are displayed, never recalculated or learned here.
        contributions: score.contributions.map((contribution) => ({ ...contribution })),
      },
      scorecards: cards,
    };
  });
  const hardKinds = new Set<NormalizedRouteFailure>(['authentication', 'authorization', 'policy', 'security']);
  const hardStops = observations.filter((fact) => fact.kind === 'failure').filter((fact) => hardKinds.has(normalizeRouteFailure(fact.value)))
    .map((fact) => ({ alias: fact.alias, outcome: normalizeRouteFailure(fact.value), ...routeSource(fact) }))
    .sort((a, b) => cmpRouteText(a.alias, b.alias) || cmpRouteText(a.outcome, b.outcome) ||
      cmpRouteText(a.observedAt, b.observedAt) || cmpRouteText(a.sourceRef, b.sourceRef));
  const diagnostics = [
    ...(asOf === null ? ['invalid-decision-time'] : []),
    ...(ownerSeat !== null && !approved.has(ownerSeat) ? ['owner-seat-not-approved'] : []),
    ...(aliases.length === 0 ? ['no-approved-seats'] : []),
    ...(hardStops.length > 0 ? ['requires-human-review-no-channel-change'] : []),
    ...(explain === null ? ['no-sourced-frozen-explain'] : []),
  ];
  const blocked = asOf === null || (ownerSeat !== null && !approved.has(ownerSeat)) || hardStops.length > 0 || aliases.length === 0;
  const ranks = new Map(aliases.map((alias, index) => [alias, index]));
  const low = (row: typeof candidates[number]) => input.allowQuotaDeprioritization === true &&
    (row.balance.remaining === 0 || row.failure?.outcome === 'quota');
  const suggestedOrder = blocked ? [] : [...candidates].sort((a, b) =>
    Number(b.alias === ownerSeat) - Number(a.alias === ownerSeat) ||
    Number(low(a)) - Number(low(b)) ||
    (frozenOrder.get(a.alias) ?? aliases.length) - (frozenOrder.get(b.alias) ?? aliases.length) ||
    ranks.get(a.alias)! - ranks.get(b.alias)!
  ).map((row) => row.alias);
  const groups = new Map<string, string[]>();
  for (const row of candidates) {
    if (row.backend === null) continue;
    const aliasesForBackend = groups.get(row.backend.backend) ?? [];
    aliasesForBackend.push(row.alias);
    groups.set(row.backend.backend, aliasesForBackend);
  }
  return {
    state: blocked ? 'BLOCKED' as const : 'ADVISORY' as const,
    authorization: 'NONE' as const,
    asOf: input.asOf,
    recommendation: suggestedOrder[0] ?? null,
    suggestedOrder,
    candidates,
    hardStops,
    diagnostics,
    distinctKnownBackends: groups.size,
    backendGroups: [...groups.entries()].sort(([a], [b]) => cmpRouteText(a, b)).map(([backend, seats]) => ({
      backend, aliases: seats.sort(cmpRouteText),
    })),
    unknownBackendAliases: candidates.filter((row) => row.backend === null).map((row) => row.alias),
  };
}
