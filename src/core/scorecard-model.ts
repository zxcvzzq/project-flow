/**
 * scorecard.v1 model-card projection (PF-OBS-01B1-M).
 *
 * Pure module: no file system, no wall clock, no network. It turns the frozen
 * fact set (the PF-OBS-02S-FIX fixture shape, `tests/fixtures/scorecard/
 * events.json`) into `modelCards` exactly as the frozen contract defines them
 * (docs/engineering/plans/PF-OBS-02S-scorecard-v1.md §三/§四/§五/§八 plus the
 * §十二 errata). `docs/engineering/evidence/PF-OBS-02S/recompute.mjs` is the
 * gold generator: `buildModelCardsFromEvents(events)` must reproduce
 * `expected.projects[0].modelCards` field-for-field and key-order-for-key-order.
 *
 * Scope guards (task package non-goals): no leadBatches, no aggregation
 * envelope (`projects[]/evidence[]/nextCursor`), no routing scores, no reads
 * of the real `agent-runs.jsonl`/`quota.jsonl`. The later aggregation package
 * composes this projection with the lead projection into the envelope.
 *
 * Determinism: every list is explicitly sorted; ratios round to 4 decimals;
 * unknown-class samples are disclosed only via `nUnknown + unknownSampleRefs`
 * (§十二-1) and a self-check fails loudly if a projection violates that.
 * `snapshotId` is sha256 of the raw input text (first 16 hex chars) when the
 * caller provides it; otherwise a canonical (key-sorted) serialization of the
 * parsed input is hashed, so the same content always yields the same id.
 */

import { createHash } from 'node:crypto';
import { parseAgentRunLedgerText } from './agent-runs.ts';
import type { AgentRunEntry } from './agent-runs.ts';
import type { TaskPackageEstimate } from './task-package.ts';

export type ModelRole = 'builder' | 'auditor' | 'planner' | 'reviewer';

const MODEL_ROLES: readonly string[] = ['builder', 'auditor', 'planner', 'reviewer'];

/** §十二-1: these exclusions are unknown-class and must never enter excludedByReason. */
export const UNKNOWN_CLASS_REASONS: ReadonlySet<string> = new Set(['running', 'no_price_credential']);

export interface ModelIdentity {
  role: ModelRole;
  agent: string;
  requestedModel: string;
  effort: string;
}

export interface DeclaredModelIdentity extends ModelIdentity {
  cardId: string;
}

export interface ModelCardWindow {
  from: string;
  to: string;
}

export interface ModelCardConfig {
  asOf: string;
  windowFrom: string;
  windowTo: string;
  rankingMinN: number;
  metricPolicyVersion: string;
}

export interface ModelRunUsage {
  tokensIn: number | null;
  tokensOut: number | null;
  tokensTotal: number | null;
  cost: { amount: number | null; currency: string; kind: string };
  priceCredential: boolean;
}

/** Normalized one-attempt fact; identity parts are null when the source row omits them. */
export interface ModelRunRecord {
  runId: string;
  taskId: string;
  role: string;
  agent: string | null;
  modelName: string | null;
  effort: string | null;
  profile: string | null;
  model: string | null;
  at: string;
  attempt: number;
  exitCode: number | null;
  failure: string | null;
  durationMs: number | null;
  delivered: boolean | null;
  ok: boolean | null;
  deliveryFailure: string | null;
  reassignedTo: string | null;
  status: string | null;
  usage: ModelRunUsage | null;
}

export interface ModelAdjudicationRecord {
  adjudicationId: string;
  taskId: string;
  batchId: string | null;
  verdict: string;
  firstVerdictOfTask: boolean;
  at: string;
  byRole: string | null;
  sourceBlob: string;
  worktreeId: string | null;
}

export interface ModelReworkRecord {
  eventId: string;
  taskId: string;
  cardId: string;
  kind: 'audit_sendback' | 'manual_resume' | 'quota_substitute';
  at: string;
}

export interface ModelFindingRecord {
  findingId: string;
  taskId: string;
  severity: 'p0' | 'p1' | 'p2';
  rootCauseId: string;
  criterionId: string;
  attributedCardId: string;
  againstCommit: string;
  status: 'confirmed' | 'retracted' | 'dismissed';
  dedupKey: string;
}

export interface ModelMissedRecord {
  missId: string;
  auditedTaskId: string;
  attributedCardId: string;
  status: string;
}

export interface ModelObservationRecord {
  obsId: string;
  runId: string;
  attempt: number;
  type: 'timeout' | 'served_model';
  servedModel: string | null;
  at: string;
}

export interface ModelCardFacts {
  projectId: string | null;
  declaredIdentities: DeclaredModelIdentity[];
  agentRuns: ModelRunRecord[];
  adjudications: ModelAdjudicationRecord[];
  reworkEvents: ModelReworkRecord[];
  findings: ModelFindingRecord[];
  missedFindings: ModelMissedRecord[];
  runObservations: ModelObservationRecord[];
}

export interface ModelMetricExclusion {
  reason: string;
  count: number;
  sampleRefs: string[];
}

/** §四 fact value plus the fixed metric columns (§五). */
export interface ModelMetricEntry {
  metricId: string;
  unit: 'ratio' | 'count';
  value: number | null;
  state: 'known' | 'unknown' | 'partial' | 'conflict';
  reason: string | null;
  numerator: number | null;
  denominator: number | null;
  nKnown: number;
  nEligible: number;
  nUnknown: number;
  excludedByReason: ModelMetricExclusion[];
  unknownSampleRefs: string[];
  evidenceIds: string[];
  sampleRefs: string[];
  rankingEligible: boolean;
}

/** §七 cost entry: per currency, never merged, unknowns disclosed not zeroed. */
export interface ModelCostEntry {
  currency: string;
  kind: string;
  value: number | null;
  state: 'known' | 'unknown' | 'partial' | 'conflict';
  reason: string | null;
  numerator: number | null;
  denominator: number | null;
  nKnown: number;
  nEligible: number;
  nUnknown: number;
  excludedByReason: ModelMetricExclusion[];
  unknownSampleRefs: string[];
  evidenceIds: string[];
  sampleRefs: string[];
  rankingEligible: boolean;
}

export interface ModelCardCoverage {
  tasksObserved: number;
  attemptsObserved: number;
  adjudicated: number;
  priced: number;
  pricedCurrencyCounts: Record<string, number>;
  ledgerInvalid: number;
  windowsChecked: boolean;
}

export interface ModelCard {
  cardId: string;
  identity: ModelIdentity;
  observedServedModels: string[];
  nObservedTasks: number;
  nObservedAttempts: number;
  window: ModelCardWindow;
  sampleInsufficient: boolean;
  rankingEligible: boolean;
  metrics: ModelMetricEntry[];
  cost: ModelCostEntry[];
  coverage: ModelCardCoverage;
}

export interface ModelDiagnostic {
  projectId: string | null;
  reason: string;
  count: number;
  refs: string[];
}

export interface ModelCardsProjection {
  metricPolicyVersion: string;
  asOf: string;
  window: ModelCardWindow;
  snapshotId: string;
  modelCards: ModelCard[];
  diagnostics: ModelDiagnostic[];
}

export interface ModelCardBuildOptions {
  /** Raw source text whose utf8 sha256 becomes the snapshotId. */
  rawText?: string;
}

/** Human-readable, typed input failure; the CLI maps it to exit 2 without printing a stack. */
export class ScorecardModelError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(`Scorecard model input: ${message}`);
    this.name = 'ScorecardModelError';
    this.hint = hint;
  }
}

function fail(message: string, hint: string): never {
  throw new ScorecardModelError(message, hint);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireIsoString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '' || !Number.isFinite(Date.parse(value))) {
    fail(`${field} must be a non-empty ISO-8601 timestamp string`, `Fix ${field} in the events input`);
  }
  return value;
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`${field} must be a non-empty string`, `Fix ${field} in the events input`);
  }
  return value;
}

function optionalStringOrNull(value: unknown, field: string): string | null {
  if (value === undefined || value === null) return null;
  return requireNonEmptyString(value, field);
}

function requireNumberOrNull(value: unknown, field: string): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${field} must be a finite number or null`, `Fix ${field} in the events input`);
  }
  return value;
}

function requireBooleanOrNull(value: unknown, field: string): boolean | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'boolean') {
    fail(`${field} must be true, false or null`, `Fix ${field} in the events input`);
  }
  return value;
}

function requireArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) {
    fail(`${field} must be an array`, `Provide ${field} as an array in the events input`);
  }
  return value;
}

export function identityKeyOf(identity: ModelIdentity): string {
  return `${identity.role}|${identity.agent}|${identity.requestedModel}|${identity.effort}`;
}

/**
 * Card key of a run record (§五: role × agent × requestedModel × effort).
 * The alias `model` is deliberately never part of the key; a row without the
 * frozen identity triple resolves to null and stays unattributed.
 */
export function runIdentityKey(record: ModelRunRecord): string | null {
  const { role, agent, modelName, effort } = record;
  if (agent === null || modelName === null || effort === null) return null;
  return `${role}|${agent}|${modelName}|${effort}`;
}

export function normalizeRunRecord(raw: unknown, index: number): ModelRunRecord {
  const field = (name: string) => `agentRuns[${index}].${name}`;
  if (!isRecord(raw)) fail(`${field('record')} must be an object`, 'Each agentRuns entry is an object');
  const usage = parseUsage(raw.usage, field('usage'));
  return {
    runId: requireNonEmptyString(raw.runId, field('runId')),
    taskId: requireNonEmptyString(raw.taskId, field('taskId')),
    role: requireNonEmptyString(raw.role, field('role')),
    agent: optionalStringOrNull(raw.agent, field('agent')),
    modelName: optionalStringOrNull(raw.modelName, field('modelName')),
    effort: optionalStringOrNull(raw.effort, field('effort')),
    profile: optionalStringOrNull(raw.profile, field('profile')),
    model: optionalStringOrNull(raw.model, field('model')),
    at: requireIsoString(raw.at, field('at')),
    attempt: requirePositiveInt(raw.attempt, field('attempt')),
    exitCode: requireNumberOrNull(raw.exitCode, field('exitCode')),
    failure: optionalStringOrNull(raw.failure, field('failure')),
    durationMs: requireNumberOrNull(raw.durationMs, field('durationMs')),
    delivered: requireBooleanOrNull(raw.delivered, field('delivered')),
    ok: requireBooleanOrNull(raw.ok, field('ok')),
    deliveryFailure: optionalStringOrNull(raw.deliveryFailure, field('deliveryFailure')),
    reassignedTo: optionalStringOrNull(raw.reassignedTo, field('reassignedTo')),
    status: optionalStringOrNull(raw.status, field('status')),
    usage,
  };
}

function requirePositiveInt(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    fail(`${field} must be an integer >= 1`, `Fix ${field} in the events input`);
  }
  return value;
}

function parseUsage(value: unknown, field: string): ModelRunUsage | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) fail(`${field} must be an object`, 'usage rows are objects');
  const cost = value.cost;
  if (!isRecord(cost)) fail(`${field}.cost must be an object`, 'usage rows carry a cost object');
  return {
    tokensIn: requireNumberOrNull(value.tokensIn, `${field}.tokensIn`),
    tokensOut: requireNumberOrNull(value.tokensOut, `${field}.tokensOut`),
    tokensTotal: requireNumberOrNull(value.tokensTotal, `${field}.tokensTotal`),
    cost: {
      amount: requireNumberOrNull(cost.amount, `${field}.cost.amount`),
      currency: requireNonEmptyString(cost.currency, `${field}.cost.currency`),
      kind: requireNonEmptyString(cost.kind, `${field}.cost.kind`),
    },
    priceCredential: cost.priceCredential === true || value.priceCredential === true,
  };
}

/**
 * Map dispatch-ledger text (docs/engineering/evidence/agent-runs.jsonl shape)
 * onto run records, reusing the shared ledger parser. Bad lines are skipped by
 * that parser (and counted there, not here). Rows without the frozen identity
 * triple keep null identity parts and are never aliased into a card.
 */
export function runsFromLedgerText(text: string): ModelRunRecord[] {
  const { records } = parseAgentRunLedgerText(text, true);
  return records.map((entry: AgentRunEntry, index) => normalizeRunRecord(ledgerRowToFacts(entry), index));
}

function ledgerRowToFacts(entry: AgentRunEntry): Record<string, unknown> {
  return {
    runId: entry.runId,
    taskId: entry.taskId,
    role: entry.role,
    agent: entry.agent ?? null,
    modelName: entry.modelName ?? null,
    effort: entry.effort ?? null,
    profile: entry.profile,
    model: entry.model,
    at: entry.at,
    attempt: entry.attempt,
    exitCode: entry.exitCode,
    failure: entry.failure === 'none' ? null : entry.failure,
    durationMs: entry.durationMs,
    delivered: entry.delivered ?? null,
    ok: entry.ok ?? null,
    deliveryFailure: entry.deliveryFailure ?? null,
    reassignedTo: null,
    status: null,
    usage: null,
  };
}

/**
 * Map a parsed task-package estimate model block (src/core/task-package.ts)
 * onto a declared identity, so declared identities come from frozen package
 * fields instead of ad-hoc parsing. Missing identity fields are rejected.
 */
export function declaredIdentityFromEstimate(
  role: string,
  estimate: Pick<TaskPackageEstimate, 'agent' | 'model' | 'effort'>,
  cardId: string,
): DeclaredModelIdentity {
  if (!MODEL_ROLES.includes(role)) {
    fail(`role must be one of ${MODEL_ROLES.join(', ')} (got ${JSON.stringify(role)})`, 'Use one of the four card roles');
  }
  if (typeof estimate.agent !== 'string' || estimate.agent.trim() === '') {
    fail('estimate.agent must be a non-empty string to declare an identity', 'Freeze the agent in the task package estimate block');
  }
  if (typeof estimate.model !== 'string' || estimate.model.trim() === '') {
    fail('estimate.model must be a non-empty string to declare an identity', 'Freeze the model in the task package estimate block');
  }
  if (typeof estimate.effort !== 'string' || estimate.effort.trim() === '') {
    fail('estimate.effort must be a non-empty string to declare an identity', 'Freeze the effort in the task package estimate block');
  }
  return {
    role: role as ModelRole,
    agent: estimate.agent.trim(),
    requestedModel: estimate.model.trim(),
    effort: estimate.effort.trim(),
    cardId,
  };
}

function parseConfig(raw: unknown): ModelCardConfig {
  if (!isRecord(raw)) fail('config must be an object', 'Provide events.config with asOf/windowFrom/windowTo/rankingMinN/metricPolicyVersion');
  const asOf = requireIsoString(raw.asOf, 'config.asOf');
  const windowFrom = requireIsoString(raw.windowFrom, 'config.windowFrom');
  const windowTo = requireIsoString(raw.windowTo, 'config.windowTo');
  if (!(windowFrom < windowTo)) {
    fail('config.windowFrom must be strictly before config.windowTo', 'The evaluation window is [windowFrom, windowTo)');
  }
  if (typeof raw.rankingMinN !== 'number' || !Number.isInteger(raw.rankingMinN) || raw.rankingMinN < 1) {
    fail('config.rankingMinN must be an integer >= 1', 'The frozen default is 10 (§红线 4)');
  }
  const metricPolicyVersion = requireNonEmptyString(raw.metricPolicyVersion, 'config.metricPolicyVersion');
  return { asOf, windowFrom, windowTo, rankingMinN: raw.rankingMinN, metricPolicyVersion };
}

function parseDeclaredIdentities(raw: unknown): DeclaredModelIdentity[] {
  const list = requireArray(raw, 'declaredIdentities');
  if (list.length === 0) fail('declaredIdentities must be a non-empty array', 'Declare at least one identity (full enumeration, §五)');
  const cardIds = new Set<string>();
  const keys = new Set<string>();
  return list.map((value, index) => {
    const field = (name: string) => `declaredIdentities[${index}].${name}`;
    if (!isRecord(value)) fail(`${field('record')} must be an object`, 'Each declared identity is an object');
    const roleValue = requireNonEmptyString(value.role, field('role'));
    if (!MODEL_ROLES.includes(roleValue)) {
      fail(`${field('role')} must be one of ${MODEL_ROLES.join(', ')}`, 'Only the four card roles are projected');
    }
    const identity: DeclaredModelIdentity = {
      role: roleValue as ModelRole,
      agent: requireNonEmptyString(value.agent, field('agent')),
      requestedModel: requireNonEmptyString(value.requestedModel, field('requestedModel')),
      effort: requireNonEmptyString(value.effort, field('effort')),
      cardId: requireNonEmptyString(value.cardId, field('cardId')),
    };
    if (cardIds.has(identity.cardId)) fail(`duplicate cardId ${identity.cardId}`, 'cardId must be unique per declared identity');
    const key = identityKeyOf(identity);
    if (keys.has(key)) fail(`duplicate identity key ${key}`, 'role|agent|requestedModel|effort must be unique per card');
    cardIds.add(identity.cardId);
    keys.add(key);
    return identity;
  });
}

function parseAdjudications(raw: unknown): ModelAdjudicationRecord[] {
  return requireArray(raw, 'adjudications').map((value, index) => {
    const field = (name: string) => `adjudications[${index}].${name}`;
    if (!isRecord(value)) fail(`${field('record')} must be an object`, 'Each adjudication is an object');
    return {
      adjudicationId: requireNonEmptyString(value.adjudicationId, field('adjudicationId')),
      taskId: requireNonEmptyString(value.taskId, field('taskId')),
      batchId: optionalStringOrNull(value.batchId, field('batchId')),
      verdict: requireNonEmptyString(value.verdict, field('verdict')),
      firstVerdictOfTask: value.firstVerdictOfTask === true,
      at: requireIsoString(value.at, field('at')),
      byRole: optionalStringOrNull(value.byRole, field('byRole')),
      sourceBlob: requireNonEmptyString(value.sourceBlob, field('sourceBlob')),
      worktreeId: optionalStringOrNull(value.worktreeId, field('worktreeId')),
    };
  });
}

const REWORK_KINDS: readonly string[] = ['audit_sendback', 'manual_resume', 'quota_substitute'];
const FINDING_STATUSES: readonly string[] = ['confirmed', 'retracted', 'dismissed'];
const FINDING_SEVERITIES: readonly string[] = ['p0', 'p1', 'p2'];
const OBSERVATION_TYPES: readonly string[] = ['timeout', 'served_model'];

function parseReworkEvents(raw: unknown): ModelReworkRecord[] {
  return requireArray(raw, 'reworkEvents').map((value, index) => {
    const field = (name: string) => `reworkEvents[${index}].${name}`;
    if (!isRecord(value)) fail(`${field('record')} must be an object`, 'Each rework event is an object');
    const kind = requireNonEmptyString(value.kind, field('kind'));
    if (!REWORK_KINDS.includes(kind)) {
      fail(`${field('kind')} must be one of ${REWORK_KINDS.join(', ')} (got ${JSON.stringify(kind)})`, 'Only the frozen rework kinds are projected');
    }
    return {
      eventId: requireNonEmptyString(value.eventId, field('eventId')),
      taskId: requireNonEmptyString(value.taskId, field('taskId')),
      cardId: requireNonEmptyString(value.cardId, field('cardId')),
      kind: kind as ModelReworkRecord['kind'],
      at: requireIsoString(value.at, field('at')),
    };
  });
}

function parseFindings(raw: unknown): ModelFindingRecord[] {
  return requireArray(raw, 'findings').map((value, index) => {
    const field = (name: string) => `findings[${index}].${name}`;
    if (!isRecord(value)) fail(`${field('record')} must be an object`, 'Each finding is an object');
    const severity = requireNonEmptyString(value.severity, field('severity'));
    if (!FINDING_SEVERITIES.includes(severity)) {
      fail(`${field('severity')} must be one of ${FINDING_SEVERITIES.join('/')}`, 'Findings disclose per p0/p1/p2');
    }
    const status = requireNonEmptyString(value.status, field('status'));
    if (!FINDING_STATUSES.includes(status)) {
      fail(`${field('status')} must be one of ${FINDING_STATUSES.join('/')}`, 'Only confirmed/retracted/dismissed are disclosed by the frozen contract');
    }
    return {
      findingId: requireNonEmptyString(value.findingId, field('findingId')),
      taskId: requireNonEmptyString(value.taskId, field('taskId')),
      severity: severity as ModelFindingRecord['severity'],
      rootCauseId: requireNonEmptyString(value.rootCauseId, field('rootCauseId')),
      criterionId: requireNonEmptyString(value.criterionId, field('criterionId')),
      attributedCardId: requireNonEmptyString(value.attributedCardId, field('attributedCardId')),
      againstCommit: requireNonEmptyString(value.againstCommit, field('againstCommit')),
      status: status as ModelFindingRecord['status'],
      dedupKey: requireNonEmptyString(value.dedupKey, field('dedupKey')),
    };
  });
}

function parseMissedFindings(raw: unknown): ModelMissedRecord[] {
  return requireArray(raw, 'missedFindings').map((value, index) => {
    const field = (name: string) => `missedFindings[${index}].${name}`;
    if (!isRecord(value)) fail(`${field('record')} must be an object`, 'Each missed finding is an object');
    return {
      missId: requireNonEmptyString(value.missId, field('missId')),
      auditedTaskId: requireNonEmptyString(value.auditedTaskId, field('auditedTaskId')),
      attributedCardId: requireNonEmptyString(value.attributedCardId, field('attributedCardId')),
      status: requireNonEmptyString(value.status, field('status')),
    };
  });
}

function parseRunObservations(raw: unknown): ModelObservationRecord[] {
  return requireArray(raw, 'runObservations').map((value, index) => {
    const field = (name: string) => `runObservations[${index}].${name}`;
    if (!isRecord(value)) fail(`${field('record')} must be an object`, 'Each run observation is an object');
    const type = requireNonEmptyString(value.type, field('type'));
    if (!OBSERVATION_TYPES.includes(type)) {
      fail(`${field('type')} must be one of ${OBSERVATION_TYPES.join(', ')}`, 'Only timeout/served_model observations are projected');
    }
    const attempt = requirePositiveInt(value.attempt, field('attempt'));
    const servedModel = type === 'served_model'
      ? requireNonEmptyString(value.servedModel, field('servedModel'))
      : optionalStringOrNull(value.servedModel, field('servedModel'));
    return {
      obsId: requireNonEmptyString(value.obsId, field('obsId')),
      runId: requireNonEmptyString(value.runId, field('runId')),
      attempt,
      type: type as ModelObservationRecord['type'],
      servedModel,
      at: requireIsoString(value.at, field('at')),
    };
  });
}

/** Validate the full events.json shape and split it into facts + config. */
export function parseScorecardEvents(
  events: unknown,
): { projectId: string | null; facts: ModelCardFacts; config: ModelCardConfig } {
  if (!isRecord(events)) {
    fail('events input must be an object (the events.json shape)', 'Pass the parsed events.json object');
  }
  const config = parseConfig(events.config);
  const project = isRecord(events.project) ? events.project : null;
  const projectId = project === null ? null : optionalStringOrNull(project.projectId, 'project.projectId');
  const declaredIdentities = parseDeclaredIdentities(events.declaredIdentities);
  const agentRuns = requireArray(events.agentRuns, 'agentRuns').map((row, index) => normalizeRunRecord(row, index));
  const adjudications = parseAdjudications(events.adjudications);
  const reworkEvents = parseReworkEvents(events.reworkEvents);
  const findings = parseFindings(events.findings);
  const missedFindings = parseMissedFindings(events.missedFindings);
  const runObservations = parseRunObservations(events.runObservations);

  const cardIds = new Set(declaredIdentities.map((identity) => identity.cardId));
  for (const [index, event] of reworkEvents.entries()) {
    if (!cardIds.has(event.cardId)) {
      fail(`reworkEvents[${index}].cardId ${JSON.stringify(event.cardId)} does not reference a declared cardId`, 'Declare the card or drop the event');
    }
  }
  for (const [index, finding] of findings.entries()) {
    if (!cardIds.has(finding.attributedCardId)) {
      fail(`findings[${index}].attributedCardId ${JSON.stringify(finding.attributedCardId)} does not reference a declared cardId`, 'Declare the card or re-attribute the finding');
    }
  }
  for (const [index, miss] of missedFindings.entries()) {
    if (!cardIds.has(miss.attributedCardId)) {
      fail(`missedFindings[${index}].attributedCardId ${JSON.stringify(miss.attributedCardId)} does not reference a declared cardId`, 'Declare the card or drop the entry');
    }
  }
  const runIds = new Set(agentRuns.map((run) => run.runId));
  for (const [index, observation] of runObservations.entries()) {
    if (!runIds.has(observation.runId)) {
      fail(`runObservations[${index}].runId ${JSON.stringify(observation.runId)} does not reference an agentRuns entry`, 'Observations must attach to a known run');
    }
  }

  return {
    projectId,
    facts: {
      projectId,
      declaredIdentities,
      agentRuns,
      adjudications,
      reworkEvents,
      findings,
      missedFindings,
      runObservations,
    },
    config,
  };
}

/** Stable lexicographic copy (mirrors the gold generator's `srt`). */
function sortedCopy(values: readonly string[]): string[] {
  return [...values].sort();
}

const round4 = (x: number): number => Math.round(x * 10000) / 10000;

/**
 * §八/§十二-4: cross-tree dedup by (taskId, sourceBlob), keeping the earliest
 * `at` (adjudicationId as the stable tie-break). Exported for the lead
 * projection (PF-OBS-01B1-L) so both packages share one dedup rule.
 */
export function dedupeAdjudications<T extends { adjudicationId: string; taskId: string; sourceBlob: string; at: string }>(
  list: readonly T[],
): { kept: T[]; excluded: T[] } {
  const byKey = new Map<string, T>();
  const excluded: T[] = [];
  const ordered = [...list].sort((x, y) =>
    x.at < y.at ? -1 : x.at > y.at ? 1 : x.adjudicationId < y.adjudicationId ? -1 : 1,
  );
  for (const adjudication of ordered) {
    const key = `${adjudication.taskId}|${adjudication.sourceBlob}`;
    if (!byKey.has(key)) byKey.set(key, adjudication);
    else excluded.push(adjudication);
  }
  return { kept: [...byKey.values()], excluded };
}

/** sha256 over the utf8 bytes of the input text, first 16 hex chars (matches recompute.mjs). */
export function computeSnapshotId(rawText: string): string {
  return createHash('sha256').update(rawText, 'utf8').digest('hex').slice(0, 16);
}

function canonicalSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalSerialize).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalSerialize(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

interface FactArgs {
  value: number | null;
  state: 'known' | 'unknown' | 'partial' | 'conflict';
  reason: string | null;
  numerator: number | null;
  denominator: number | null;
  nKnown: number;
  nEligible: number;
  nUnknown: number;
  excluded: Array<{ reason: string; refs: readonly string[] }>;
  unknownRefs: readonly string[];
  evidenceIds: readonly string[];
  sampleRefs: readonly string[];
  rankingEligible: boolean;
}

/** §四 fixed field order; every list is sorted so the output is deterministic. */
function buildFact(args: FactArgs): Omit<ModelMetricEntry, 'metricId' | 'unit'> {
  return {
    value: args.value,
    state: args.state,
    reason: args.reason,
    numerator: args.numerator,
    denominator: args.denominator,
    nKnown: args.nKnown,
    nEligible: args.nEligible,
    nUnknown: args.nUnknown,
    excludedByReason: args.excluded
      .filter((entry) => entry.refs.length > 0)
      .map((entry) => ({ reason: entry.reason, count: entry.refs.length, sampleRefs: sortedCopy(entry.refs) })),
    unknownSampleRefs: sortedCopy(args.unknownRefs),
    evidenceIds: sortedCopy(args.evidenceIds),
    sampleRefs: sortedCopy(args.sampleRefs),
    rankingEligible: args.rankingEligible,
  };
}

function pricedRows(runs: readonly ModelRunRecord[]): ModelRunRecord[] {
  return runs.filter(
    (run) => run.usage !== null && run.usage.priceCredential === true && run.usage.cost.amount !== null,
  );
}

function pricedCounts(usages: readonly ModelRunRecord[]): { priced: number; pricedCurrencyCounts: Record<string, number> } {
  const priced = pricedRows(usages);
  const counts: Record<string, number> = {};
  for (const currency of sortedCopy([...new Set(priced.map((run) => run.usage!.cost.currency))])) {
    counts[currency] = priced.filter((run) => run.usage!.cost.currency === currency).length;
  }
  return { priced: priced.length, pricedCurrencyCounts: counts };
}

/** One card = one declared identity; mirrors buildCardMetrics() in recompute.mjs. */
function buildCard(
  card: DeclaredModelIdentity,
  runsIn: readonly ModelRunRecord[],
  adjIn: readonly ModelAdjudicationRecord[],
  facts: ModelCardFacts,
  config: ModelCardConfig,
): ModelCard {
  const keyToCard = new Map(facts.declaredIdentities.map((identity) => [identityKeyOf(identity), identity.cardId]));
  const runs = runsIn.filter((run) => {
    const key = runIdentityKey(run);
    return key !== null && keyToCard.get(key) === card.cardId;
  });
  const tasks = sortedCopy([...new Set(runs.map((run) => run.taskId))]);
  const attempts = runs.length;

  // ---- delivery_rate (§五 + §十二-1 terminal rule) ----
  const delNumerator: string[] = [];
  const delDenominator: string[] = [];
  const delUnknown: string[] = [];
  const delExcludedReassigned: string[] = [];
  const delExcludedRunning: string[] = [];
  for (const task of tasks) {
    const rs = runs.filter((run) => run.taskId === task);
    if (rs.some((run) => run.delivered === true)) {
      delDenominator.push(task);
      delNumerator.push(task);
    } else if (rs.some((run) => run.deliveryFailure !== null)) {
      delDenominator.push(task);
    } else if (rs.some((run) => run.reassignedTo !== null)) {
      delExcludedReassigned.push(task);
    } else if (rs.some((run) => run.status === 'running')) {
      delExcludedRunning.push(task);
      delUnknown.push(task);
    } else {
      delUnknown.push(task);
    }
  }
  const delN = delDenominator.length;
  const delivery = buildFact({
    value: delN === 0 ? null : round4(delNumerator.length / delN),
    state: 'known',
    reason: delN === 0 ? `declared identity, full enumeration: no runs in window (card ${card.cardId})` : null,
    numerator: delNumerator.length,
    denominator: delN,
    nKnown: delN,
    nEligible: delN,
    nUnknown: delUnknown.length,
    excluded: [{ reason: 'reassigned_quota', refs: delExcludedReassigned }],
    unknownRefs: delUnknown,
    evidenceIds: runs.map((run) => `E-run-${run.runId}`),
    sampleRefs: delNumerator,
    rankingEligible: delN >= config.rankingMinN,
  });

  // ---- first_pass_rate (dedupe cross-tree same blob) ----
  const taskSet = new Set(tasks);
  const scoped = adjIn.filter(
    (adjudication) => taskSet.has(adjudication.taskId)
      && !delExcludedReassigned.includes(adjudication.taskId)
      && !delExcludedRunning.includes(adjudication.taskId),
  );
  const { kept, excluded } = dedupeAdjudications(scoped);
  const adjudicatedTasks = sortedCopy([...new Set(kept.map((adjudication) => adjudication.taskId))]);
  const firstAccepted = adjudicatedTasks.filter((task) => {
    const rows = kept.filter((adjudication) => adjudication.taskId === task)
      .sort((x, y) => (x.at < y.at ? -1 : 1));
    return rows[0].verdict === 'ACCEPTED';
  });
  const noVerdict = tasks.filter(
    (task) => !adjudicatedTasks.includes(task)
      && !delExcludedReassigned.includes(task)
      && !delExcludedRunning.includes(task),
  );
  const fpUnknown = sortedCopy([...new Set(noVerdict.concat(delExcludedRunning))]);
  const fpN = adjudicatedTasks.length;
  const firstPass = buildFact({
    value: fpN === 0 ? null : round4(firstAccepted.length / fpN),
    state: 'known',
    reason: fpN === 0 ? `declared identity, full enumeration: no adjudicated task for card ${card.cardId}` : null,
    numerator: firstAccepted.length,
    denominator: fpN,
    nKnown: fpN,
    nEligible: fpN,
    nUnknown: fpUnknown.length,
    excluded: [
      { reason: 'reassigned_quota', refs: delExcludedReassigned },
      { reason: 'cross_tree_duplicate', refs: excluded.map((adjudication) => adjudication.adjudicationId) },
    ],
    unknownRefs: fpUnknown,
    evidenceIds: kept.map((adjudication) => `E-adj-${adjudication.adjudicationId}`),
    sampleRefs: firstAccepted,
    rankingEligible: false,
  });

  // ---- rework_rounds ----
  const rw = facts.reworkEvents.filter((event) => event.cardId === card.cardId && inWindow(event.at, config));
  const sendbacks = rw.filter((event) => event.kind === 'audit_sendback');
  const rwExcluded = (['manual_resume', 'quota_substitute'] as const).map((kind) => ({
    reason: kind,
    refs: rw.filter((event) => event.kind === kind).map((event) => event.eventId),
  }));
  const rework = buildFact({
    value: sendbacks.length,
    state: 'known',
    reason: 'audit_sendback rounds after full enumeration; excluded kinds do not count as rework',
    numerator: null,
    denominator: null,
    nKnown: sendbacks.length,
    nEligible: tasks.length,
    nUnknown: 0,
    excluded: rwExcluded,
    unknownRefs: [],
    evidenceIds: sendbacks.map((event) => `E-rw-${event.eventId}`).concat(rwExcluded.flatMap((entry) => entry.refs.map((ref) => `E-rw-${ref}`))),
    sampleRefs: sortedCopy(sendbacks.map((event) => event.taskId)),
    rankingEligible: false,
  });

  // ---- confirmed findings p0/p1/p2 (dedup by dedupKey, first findingId wins) ----
  const fAll = facts.findings.filter((finding) => finding.attributedCardId === card.cardId);
  const fConfirmedAll = [...fAll].sort((a, b) => (a.findingId < b.findingId ? -1 : 1));
  const seenKeys = new Set<string>();
  const fDeduped: ModelFindingRecord[] = [];
  const dupRefs: string[] = [];
  for (const finding of fConfirmedAll) {
    if (finding.status !== 'confirmed') continue;
    if (seenKeys.has(finding.dedupKey)) {
      dupRefs.push(finding.findingId);
      continue;
    }
    seenKeys.add(finding.dedupKey);
    fDeduped.push(finding);
  }
  const sevExcluded = [
    { reason: 'duplicate_root_cause', refs: dupRefs },
    { reason: 'retracted', refs: fAll.filter((finding) => finding.status === 'retracted').map((finding) => finding.findingId) },
    { reason: 'dismissed_false_positive', refs: fAll.filter((finding) => finding.status === 'dismissed').map((finding) => finding.findingId) },
  ];
  const findingsMetrics = (['p0', 'p1', 'p2'] as const).map((severity) => ({
    metricId: `confirmed_findings_${severity}`,
    unit: 'count' as const,
    ...buildFact({
      value: fDeduped.filter((finding) => finding.severity === severity).length,
      state: 'known',
      reason: 'counted after full enumeration and dedup by (againstCommit, rootCauseId, criterionId)',
      numerator: null,
      denominator: null,
      nKnown: tasks.length,
      nEligible: tasks.length,
      nUnknown: 0,
      excluded: sevExcluded,
      unknownRefs: [],
      evidenceIds: sortedCopy(
        fDeduped
          .filter((finding) => finding.severity === severity)
          .map((finding) => `E-finding-${finding.findingId}`),
      ).concat(sevExcluded.flatMap((entry) => entry.refs.map((ref) => `E-finding-${ref}`))),
      sampleRefs: sortedCopy(fDeduped.filter((finding) => finding.severity === severity).map((finding) => finding.taskId)),
      rankingEligible: false,
    }),
  }));

  // ---- timeout / quota per attempt ----
  const timeouts = facts.runObservations.filter(
    (observation) => observation.type === 'timeout' && runs.some((run) => run.runId === observation.runId),
  );
  const quotas = runs.filter((run) => run.failure === 'quota');
  const timeout = buildFact({
    value: attempts === 0 ? null : round4(timeouts.length / attempts),
    state: 'known',
    reason: attempts === 0 ? 'declared identity, full enumeration: no attempts in window' : null,
    numerator: timeouts.length,
    denominator: attempts,
    nKnown: attempts,
    nEligible: attempts,
    nUnknown: 0,
    excluded: [],
    unknownRefs: [],
    evidenceIds: timeouts.map((observation) => `E-obs-${observation.obsId}`).concat(runs.map((run) => `E-run-${run.runId}`)),
    sampleRefs: timeouts.map((observation) => observation.runId),
    rankingEligible: false,
  });
  const quota = buildFact({
    value: attempts === 0 ? null : round4(quotas.length / attempts),
    state: 'known',
    reason: attempts === 0 ? 'declared identity, full enumeration: no attempts in window' : null,
    numerator: quotas.length,
    denominator: attempts,
    nKnown: attempts,
    nEligible: attempts,
    nUnknown: 0,
    excluded: [],
    unknownRefs: [],
    evidenceIds: quotas.map((run) => `E-run-${run.runId}`).concat(runs.map((run) => `E-run-${run.runId}`)),
    sampleRefs: quotas.map((run) => run.runId),
    rankingEligible: false,
  });

  const metrics: ModelMetricEntry[] = [
    findingsMetrics[0],
    findingsMetrics[1],
    findingsMetrics[2],
    { metricId: 'delivery_rate', unit: 'ratio', ...delivery },
    { metricId: 'first_pass_rate', unit: 'ratio', ...firstPass },
    { metricId: 'quota_rate', unit: 'ratio', ...quota },
    { metricId: 'rework_rounds', unit: 'count', ...rework },
    { metricId: 'timeout_rate', unit: 'ratio', ...timeout },
  ];
  if (card.role === 'auditor' || card.role === 'reviewer') {
    const missed = facts.missedFindings.filter(
      (miss) => miss.attributedCardId === card.cardId && miss.status === 'confirmed',
    );
    metrics.push({
      metricId: 'missed_findings',
      unit: 'count',
      ...buildFact({
        value: missed.length,
        state: 'known',
        reason: 'counted after full enumeration with independent confirmation',
        numerator: null,
        denominator: null,
        nKnown: tasks.length,
        nEligible: tasks.length,
        nUnknown: 0,
        excluded: [],
        unknownRefs: [],
        evidenceIds: missed.map((miss) => `E-miss-${miss.missId}`),
        sampleRefs: missed.map((miss) => miss.auditedTaskId),
        rankingEligible: false,
      }),
    });
  }

  // ---- cost by currency (never merged, §七) ----
  const usages = runs.filter((run) => run.usage !== null);
  const currencies = sortedCopy([...new Set(usages.map((run) => run.usage!.cost.currency))]);
  const cost: ModelCostEntry[] = currencies.map((currency) => {
    const rows = usages.filter((run) => run.usage!.cost.currency === currency);
    const priced = pricedRows(rows);
    const unpriced = rows.filter((run) => !priced.includes(run));
    const state: 'known' | 'unknown' | 'partial' =
      priced.length === 0 ? 'unknown' : priced.length === rows.length ? 'known' : 'partial';
    return {
      currency,
      kind: 'actual',
      value: priced.length === 0 ? null : round4(priced.reduce((sum, run) => sum + run.usage!.cost.amount!, 0)),
      state,
      reason: state === 'partial'
        ? `${rows.length} ${currency} usage samples, only ${priced.length} with pricing credential; unknown is not summed in`
        : state === 'unknown'
          ? `${rows.length} ${currency} usage samples, none has a pricing credential; 0 requires full enumeration with explicit proof`
          : null,
      numerator: null,
      denominator: null,
      nKnown: priced.length,
      nEligible: rows.length,
      nUnknown: unpriced.length,
      // §十二-1: 缺计价凭据 is unknown-class -> unknownSampleRefs only.
      excludedByReason: [],
      unknownSampleRefs: sortedCopy(unpriced.map((run) => run.runId)),
      evidenceIds: sortedCopy(priced.map((run) => `E-run-${run.runId}`).concat(unpriced.map((run) => `E-run-${run.runId}`))),
      sampleRefs: sortedCopy(priced.map((run) => run.taskId)),
      rankingEligible: false,
    };
  });

  const served = sortedCopy([
    ...new Set(
      facts.runObservations
        .filter((observation) => observation.type === 'served_model' && runs.some((run) => run.runId === observation.runId))
        .map((observation) => observation.servedModel!),
    ),
  ]);
  const pc = pricedCounts(usages);

  return {
    cardId: card.cardId,
    identity: { role: card.role, agent: card.agent, requestedModel: card.requestedModel, effort: card.effort },
    observedServedModels: served,
    nObservedTasks: tasks.length,
    nObservedAttempts: attempts,
    window: { from: config.windowFrom, to: config.windowTo },
    sampleInsufficient: delivery.denominator === null || delivery.denominator < config.rankingMinN,
    rankingEligible: delivery.denominator !== null && delivery.denominator >= config.rankingMinN,
    metrics,
    cost,
    coverage: {
      tasksObserved: tasks.length,
      attemptsObserved: attempts,
      adjudicated: adjudicatedTasks.length,
      priced: pc.priced,
      pricedCurrencyCounts: pc.pricedCurrencyCounts,
      ledgerInvalid: 0,
      windowsChecked: true,
    },
  };
}

function inWindow(at: string, config: ModelCardConfig): boolean {
  return at >= config.windowFrom && at < config.windowTo;
}

/**
 * Core entry: normalized facts + explicit config -> model-card projection.
 * `buildModelCardsFromEvents` is the thin events.json adapter over this.
 */
export function buildModelCards(
  facts: ModelCardFacts,
  config: ModelCardConfig,
  options?: ModelCardBuildOptions,
): ModelCardsProjection {
  const runsIn = facts.agentRuns.filter((run) => inWindow(run.at, config));
  const runsOut = facts.agentRuns.filter((run) => !inWindow(run.at, config));
  const adjIn = facts.adjudications.filter((adjudication) => inWindow(adjudication.at, config));
  const adjOut = facts.adjudications.filter((adjudication) => !inWindow(adjudication.at, config));

  const declaredKeys = new Set(facts.declaredIdentities.map((identity) => identityKeyOf(identity)));
  const unattributedRuns = runsIn.filter((run) => {
    const key = runIdentityKey(run);
    return key === null || !declaredKeys.has(key);
  });

  // §三/§十二-6: order by the card key (NOT by cardId), cardId as tie-break.
  const modelCards = facts.declaredIdentities
    .map((identity) => buildCard(identity, runsIn, adjIn, facts, config))
    .sort((a, b) => {
      const ka = identityKeyOf(a.identity);
      const kb = identityKeyOf(b.identity);
      return ka < kb ? -1 : ka > kb ? 1 : a.cardId < b.cardId ? -1 : a.cardId > b.cardId ? 1 : 0;
    });

  const currencies = new Set(modelCards.flatMap((modelCard) => modelCard.cost.map((entry) => entry.currency)));
  const globalDup = dedupeAdjudications(adjIn).excluded.map((adjudication) => adjudication.adjudicationId);

  const diagnostics: ModelDiagnostic[] = [];
  const push = (reason: string, count: number, refs: string[]) => {
    if (count > 0) diagnostics.push({ projectId: facts.projectId, reason, count, refs: sortedCopy(refs) });
  };
  push('cross_tree_duplicate', globalDup.length, globalDup);
  if (currencies.size > 1) push('multi_currency_not_aggregated', currencies.size, [...currencies]);
  push('out_of_window', runsOut.length + adjOut.length, runsOut.map((run) => run.runId).concat(adjOut.map((adjudication) => adjudication.adjudicationId)));
  push('unattributed_identity', unattributedRuns.length, unattributedRuns.map((run) => run.runId));
  diagnostics.sort((a, b) => (a.reason < b.reason ? -1 : a.reason > b.reason ? 1 : 0));

  assertProjectionInvariants(modelCards);

  return {
    metricPolicyVersion: config.metricPolicyVersion,
    asOf: config.asOf,
    window: { from: config.windowFrom, to: config.windowTo },
    snapshotId: computeSnapshotId(options?.rawText ?? canonicalSerialize(facts)),
    modelCards,
    diagnostics,
  };
}

/** §十二-1 invariant self-check: fails loudly instead of shipping a broken projection. */
function assertProjectionInvariants(modelCards: readonly ModelCard[]): void {
  const problems: string[] = [];
  const check = (label: string, entry: { nUnknown: number; unknownSampleRefs: string[]; excludedByReason: ModelMetricExclusion[] }) => {
    if (entry.unknownSampleRefs.length !== entry.nUnknown) {
      problems.push(`${label}: nUnknown=${entry.nUnknown} but unknownSampleRefs has ${entry.unknownSampleRefs.length} entries`);
    }
    for (const exclusion of entry.excludedByReason) {
      if (UNKNOWN_CLASS_REASONS.has(exclusion.reason)) {
        problems.push(`${label}: unknown-class reason "${exclusion.reason}" must not appear in excludedByReason`);
      }
      if (exclusion.count !== exclusion.sampleRefs.length) {
        problems.push(`${label}: exclusion "${exclusion.reason}" count ${exclusion.count} != ${exclusion.sampleRefs.length} sampleRefs`);
      }
    }
  };
  for (const modelCard of modelCards) {
    for (const metricEntry of modelCard.metrics) check(`card ${modelCard.cardId} metric ${metricEntry.metricId}`, metricEntry);
    for (const costEntry of modelCard.cost) check(`card ${modelCard.cardId} cost ${costEntry.currency}`, costEntry);
  }
  if (problems.length > 0) {
    fail(`projection invariant violated:\n  ${problems.join('\n  ')}`, 'Fix the input facts; the projection refuses to disclose mislabeled unknowns');
  }
}

/** Adapter entry: validates the events.json shape and delegates to buildModelCards. */
export function buildModelCardsFromEvents(
  events: unknown,
  options?: ModelCardBuildOptions,
): ModelCardsProjection {
  const { facts, config } = parseScorecardEvents(events);
  return buildModelCards(facts, config, options);
}
