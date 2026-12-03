/**
 * scorecard.v1 core (PF-OBS-01B1): query contract, ingestion guards, envelope assembly.
 *
 * Pure layer — no filesystem access (the scan lives in `src/commands/scorecard.ts`).
 * Judgement is delegated to the accepted projections: model cards come from
 * `scorecard-model.ts` (PF-OBS-01B1-M), lead rows from `scorecard-lead.ts`
 * (PF-OBS-01B1-L); this module only owns the public envelope, the authorized
 * query surface, coverage/evidence assembly and the ingestion-time guards that
 * close the M/L audit P3 items before real data reaches the frozen modules.
 *
 * Guards implemented here (M6 pre-join checklist; frozen gold values untouched):
 * - P3-A: agent runs deduplicated by (runId, attempt) before the modules see them.
 * - P3-B: timeout observations count only when verifiedBy is a managed signal.
 * - P3-C: cost.kind === "estimated" never sums into actual (demoted to unknown-class).
 * - P3-D: every timestamp is normalized to canonical UTC second form (the frozen
 *   modules compare ISO strings lexicographically).
 * - P3-G: firstVerdictOfTask flags are re-derived from the earliest-at order the
 *   modules actually use, so flag and rule can never disagree.
 * - PF-OBS-01B1-L P3-3: model fit reviews of an unattributed lead row stay
 *   visible (excluded as lead_unattributed) instead of being suppressed.
 *
 * Deterministic: same inputs + same asOf -> byte-identical envelope; no wall
 * clock inside (the caller resolves the effective asOf).
 */

import { createHash } from 'node:crypto';
import {
  buildModelCardsFromEvents,
  dedupeAdjudications,
  type ModelDiagnostic,
} from './scorecard-model.ts';
import { parseLeadFacts, projectLeadBatches, type LeadBatchRow } from './scorecard-lead.ts';

export const SCORECARD_SCHEMA = 'scorecard.v1';
export const SCORECARD_METRIC_POLICY_VERSION = 'scorecard-metrics.v1';
export const SCORECARD_DEFAULT_WINDOW_DAYS = 30;
export const SCORECARD_RANKING_MIN_N = 10;
/** Evidence page size when the snapshot is larger (contract §八 long-list pagination). */
export const SCORECARD_EVIDENCE_PAGE_SIZE = 200;

const MODEL_ROLES = ['builder', 'auditor', 'planner', 'reviewer'] as const;
export type ScorecardRole = (typeof MODEL_ROLES)[number];

/** Opaque authorized-root id: letters/digits with . _ - ; never a path, URL or command. */
const ROOT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const CANONICAL_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
/** Managed verification signals accepted for timeout observations (§五 "可核实超时"). */
const MANAGED_TIMEOUT_VERIFIERS = new Set(['managed_job_event', 'managed_job_timeout']);

export class ScorecardInputError extends Error {
  readonly hint: string;
  readonly code: string;

  constructor(message: string, hint: string, code = 'input') {
    super(message);
    this.name = 'ScorecardInputError';
    this.hint = hint;
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(message: string, hint: string, code = 'input'): never {
  throw new ScorecardInputError(message, hint, code);
}

export function scorecardCanonicalSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(scorecardCanonicalSerialize).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${scorecardCanonicalSerialize(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** Canonical UTC second form; offsets/other representations normalize losslessly (M6 P3-D). */
export function normalizeIsoTime(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    fail(`${field} must be a non-empty ISO-8601 timestamp`, `Fix ${field} in the query or in the events material`);
  }
  if (CANONICAL_ISO_RE.test(value)) return value;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) {
    fail(`${field} is not a parseable timestamp: ${JSON.stringify(value)}`, 'Use ISO-8601 UTC, e.g. 2026-12-04T00:00:00Z');
  }
  return new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z');
}

/** Second-precision ISO now, canonical shape (used only as the fallback asOf). */
export function canonicalNowIso(): string {
  return new Date(Math.floor(Date.now() / 1000) * 1000).toISOString().replace('.000Z', 'Z');
}

// ---------------------------------------------------------------------------
// Query contract (§二): only roots/role/window/asOf/cursor; everything else rejected.
// ---------------------------------------------------------------------------

export interface ScorecardWindow {
  from: string;
  to: string;
}

export interface ScorecardQuery {
  roots: string[] | null;
  role: ScorecardRole | null;
  window: ScorecardWindow | null;
  asOf: string | null;
  cursor: string | null;
}

export function parseScorecardQuery(raw: unknown): ScorecardQuery {
  if (raw === undefined || raw === null) return { roots: null, role: null, window: null, asOf: null, cursor: null };
  if (!isRecord(raw)) fail('query must be an object', 'Pass an object with only roots/role/window/asOf/cursor');
  const unknownKeys = Object.keys(raw).filter((key) => !['roots', 'role', 'window', 'asOf', 'cursor'].includes(key));
  if (unknownKeys.length > 0) {
    fail(`query keys ${unknownKeys.join(', ')} are not accepted`, 'scorecard.v1 requests carry only roots/role/window/asOf/cursor (additionalProperties:false)');
  }
  let roots: string[] | null = null;
  if (raw.roots !== undefined) {
    if (raw.roots === null) fail('roots must be an array of opaque ids when present', 'Omit roots to use the host-injected authorized set');
    if (!Array.isArray(raw.roots) || raw.roots.length === 0) {
      fail('roots must be a non-empty array of opaque authorized-root ids', 'Omit roots to use the host-injected authorized set');
    }
    roots = raw.roots.map((item, index) => {
      if (typeof item !== 'string' || item.trim() === '') {
        fail(`roots[${index}] must be a non-empty string`, 'Only opaque authorized-root ids are accepted');
      }
      if (item.includes('/') || item.includes('\\') || item.includes(':') || item.startsWith('.')) {
        fail(`roots[${index}] looks like a path or URL, not an opaque authorized-root id`, 'Select ids from the host-injected authorized set; paths are never accepted');
      }
      if (!ROOT_ID_RE.test(item)) {
        fail(`roots[${index}] is not a valid opaque authorized-root id`, 'Ids match [A-Za-z0-9][A-Za-z0-9._-]{0,63}');
      }
      return item;
    });
  }
  let role: ScorecardRole | null = null;
  if (raw.role !== undefined) {
    if (raw.role === null) fail('role must be one of the four card roles when present', 'Use builder, auditor, planner or reviewer');
    if (typeof raw.role !== 'string' || !(MODEL_ROLES as readonly string[]).includes(raw.role)) {
      fail(`role must be one of ${MODEL_ROLES.join(', ')}`, 'Other values are outside the scorecard.v1 enum');
    }
    role = raw.role as ScorecardRole;
  }
  let window: ScorecardWindow | null = null;
  if (raw.window !== undefined) {
    if (!isRecord(raw.window)) fail('window must be an object with ISO from/to', 'Use {"from":"…","to":"…"} or omit it for the 30-day default');
    const windowKeys = Object.keys(raw.window).filter((key) => key !== 'from' && key !== 'to');
    if (windowKeys.length > 0) fail(`window keys ${windowKeys.join(', ')} are not accepted`, 'window carries only from/to');
    const from = raw.window.from !== undefined ? normalizeIsoTime(raw.window.from, 'window.from') : null;
    const to = raw.window.to !== undefined ? normalizeIsoTime(raw.window.to, 'window.to') : null;
    if (from === null && to === null) fail('window needs at least one of from/to', 'Or omit window for the default [asOf−30d, asOf)');
    window = { from: from ?? '', to: to ?? '' };
  }
  const asOf = raw.asOf !== undefined ? normalizeIsoTime(raw.asOf, 'asOf') : null;
  let cursor: string | null = null;
  if (raw.cursor !== undefined) {
    if (typeof raw.cursor !== 'string' || raw.cursor.trim() === '') {
      fail('cursor must be a non-empty opaque string', 'Reuse the nextCursor value from a previous response');
    }
    cursor = raw.cursor;
  }
  return { roots, role, window, asOf, cursor };
}

/** Effective window per §二: explicit parts win, then material config, then [asOf−30d, asOf). */
export function resolveWindow(queryWindow: ScorecardWindow | null, asOf: string, config: { windowFrom?: string; windowTo?: string } | null): ScorecardWindow {
  const to = queryWindow && queryWindow.to !== '' ? queryWindow.to : (config?.windowTo ?? asOf);
  let from = queryWindow && queryWindow.from !== '' ? queryWindow.from : (config?.windowFrom ?? '');
  if (from === '') {
    from = new Date(Date.parse(to) - SCORECARD_DEFAULT_WINDOW_DAYS * 86400_000).toISOString().replace('.000Z', 'Z');
  }
  if (!(from < to)) {
    fail(`resolved window [${from}, ${to}) is empty or reversed`, 'window.from must be strictly before window.to');
  }
  return { from, to };
}

// ---------------------------------------------------------------------------
// Cursor: opaque, snapshot-bound (§二/§三).
// ---------------------------------------------------------------------------

export interface ScorecardCursorState {
  v: 1;
  snapshotId: string;
  offset: number;
}

export function encodeScorecardCursor(state: ScorecardCursorState): string {
  return Buffer.from(JSON.stringify(state), 'utf8').toString('base64url');
}

export function decodeScorecardCursor(text: string): ScorecardCursorState | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  if (parsed.v !== 1 || typeof parsed.snapshotId !== 'string' || typeof parsed.offset !== 'number' || !Number.isInteger(parsed.offset) || parsed.offset < 0) {
    return null;
  }
  return { v: 1, snapshotId: parsed.snapshotId, offset: parsed.offset };
}

/**
 * Canonical project order for the snapshot hash: by projectId, never by the
 * authorized-root id order the scan happened to walk. Both the envelope
 * snapshotId (assembleScorecard) and the cursor-bound snapshotId validated in
 * the command layer must derive from this one ordering, or a cursor handed back
 * by page 1 would be judged expired on page 2 whenever the two orders differ.
 */
export function orderProjectsByProjectId<T extends { projectId: string }>(projects: readonly T[]): T[] {
  return [...projects].sort((a, b) => (a.projectId < b.projectId ? -1 : a.projectId > b.projectId ? 1 : 0));
}

/**
 * Snapshot id over ordered project source bytes (single project = hash of its
 * own bytes, matching the frozen gold generator; multi project = concatenation).
 */
export function snapshotIdFromTexts(texts: string[]): string {
  return createHash('sha256')
    .update(texts.length === 1 ? texts[0] : texts.join(''))
    .digest('hex')
    .slice(0, 16);
}

// ---------------------------------------------------------------------------
// Ingestion guards (M6) applied to the canonical events document before the
// frozen modules see it. On already-canonical fixtures every guard is a no-op,
// which is what keeps the FIX gold sample byte-identical (M1).
// ---------------------------------------------------------------------------

export interface GuardNote {
  reason: string;
  refs: string[];
}

function normalizeTimeFields(value: unknown): void {
  if (Array.isArray(value)) {
    for (const item of value) normalizeTimeFields(item);
    return;
  }
  if (!isRecord(value)) return;
  for (const [key, item] of Object.entries(value)) {
    if ((key === 'at' || key === 'materialReadyAt' || key === 'escalatedAt' || key === 'decidedAt' || key === 'confirmedAt' || key === 'observedAt') && typeof item === 'string') {
      value[key] = normalizeIsoTime(item, key);
      continue;
    }
    normalizeTimeFields(item);
  }
}

/**
 * Guards for the events document: time normalization (P3-D), run dedup (P3-A),
 * timeout verification (P3-B), cost kind split (P3-C), first-verdict flag
 * alignment (P3-G). Returns notes for the envelope diagnostics.
 */
export function applyIngestionGuards(eventsDoc: Record<string, unknown>): GuardNote[] {
  const notes: GuardNote[] = [];

  // P3-D: canonicalize every timestamp before any lexicographic comparison.
  normalizeTimeFields(eventsDoc);
  if (isRecord(eventsDoc.config)) {
    const config = eventsDoc.config as Record<string, unknown>;
    for (const key of ['asOf', 'windowFrom', 'windowTo'] as const) {
      if (typeof config[key] === 'string') config[key] = normalizeIsoTime(config[key], `config.${key}`);
    }
  }

  // P3-A: one record per (runId, attempt); later cross-tree copies are notes.
  if (Array.isArray(eventsDoc.agentRuns)) {
    const seen = new Set<string>();
    const kept: unknown[] = [];
    const dupRefs: string[] = [];
    for (const row of eventsDoc.agentRuns) {
      if (isRecord(row) && typeof row.runId === 'string') {
        const key = `${row.runId}|${typeof row.attempt === 'number' ? row.attempt : 1}`;
        if (seen.has(key)) {
          dupRefs.push(key);
          continue;
        }
        seen.add(key);
      }
      kept.push(row);
    }
    eventsDoc.agentRuns = kept;
    if (dupRefs.length > 0) notes.push({ reason: 'duplicate_run_records', refs: dupRefs });
  }

  // P3-B: timeout counts only with a managed verification signal.
  if (Array.isArray(eventsDoc.runObservations)) {
    const kept: unknown[] = [];
    const refs: string[] = [];
    for (const obs of eventsDoc.runObservations) {
      if (isRecord(obs) && obs.type === 'timeout' && obs.verifiedBy !== undefined && !MANAGED_TIMEOUT_VERIFIERS.has(String(obs.verifiedBy))) {
        refs.push(String(obs.obsId ?? 'obs'));
        continue;
      }
      kept.push(obs);
    }
    eventsDoc.runObservations = kept;
    if (refs.length > 0) notes.push({ reason: 'timeout_unverified_excluded', refs });
  }

  // P3-C: no non-actual money ever enters the actual totals (unknown-class, not 0).
  // The frozen model aggregates by priceCredential + amount alone (it does not look
  // at kind), so kind is trimmed and *every* non-`actual` value is downgraded here:
  // canonical `estimated`, and any case/whitespace/out-of-enum variant alike. An
  // already-clean `unknown` row (amount null, no credential — e.g. gold r-b14) is a
  // no-op and is not re-disclosed, which keeps the frozen gold byte-identical.
  if (Array.isArray(eventsDoc.agentRuns)) {
    const estimatedRefs: string[] = [];
    const nonActualRefs: string[] = [];
    for (const row of eventsDoc.agentRuns) {
      if (!isRecord(row) || !isRecord(row.usage)) continue;
      const usage = row.usage as Record<string, unknown>;
      if (!isRecord(usage.cost)) continue;
      const cost = usage.cost as Record<string, unknown>;
      const kind = typeof cost.kind === 'string' ? cost.kind.trim() : cost.kind;
      if (kind === 'actual') {
        cost.kind = kind;
        continue;
      }
      const carriedPrice = (cost.amount !== null && cost.amount !== undefined) || usage.priceCredential === true;
      cost.kind = 'unknown';
      cost.amount = null;
      usage.priceCredential = false;
      if (!carriedPrice) continue;
      const ref = String(row.runId ?? 'run');
      if (kind === 'estimated') estimatedRefs.push(ref);
      else nonActualRefs.push(ref);
    }
    if (estimatedRefs.length > 0) notes.push({ reason: 'estimated_cost_not_aggregated', refs: estimatedRefs });
    if (nonActualRefs.length > 0) notes.push({ reason: 'non_actual_cost_not_aggregated', refs: nonActualRefs });
  }

  // P3-G: derive firstVerdictOfTask from the earliest-at order the modules use.
  if (Array.isArray(eventsDoc.adjudications)) {
    const byTask = new Map<string, Record<string, unknown>[]>();
    for (const adj of eventsDoc.adjudications) {
      if (!isRecord(adj) || typeof adj.taskId !== 'string') continue;
      const list = byTask.get(adj.taskId) ?? [];
      list.push(adj);
      byTask.set(adj.taskId, list);
    }
    for (const list of byTask.values()) {
      const ordered = [...list].sort((a, b) => {
        const atA = typeof a.at === 'string' ? a.at : '';
        const atB = typeof b.at === 'string' ? b.at : '';
        const idA = typeof a.adjudicationId === 'string' ? a.adjudicationId : '';
        const idB = typeof b.adjudicationId === 'string' ? b.adjudicationId : '';
        return atA < atB ? -1 : atA > atB ? 1 : idA < idB ? -1 : idA > idB ? 1 : 0;
      });
      ordered.forEach((adj, index) => {
        adj.firstVerdictOfTask = index === 0;
      });
    }
  }

  return notes;
}

// ---------------------------------------------------------------------------
// Unattributed-batch fit visibility (PF-OBS-01B1-L audit P3-3).
// ---------------------------------------------------------------------------

interface FitRowPatch {
  fitId: string;
  taskId: string;
  fit: string;
  requiresPreDispatchConstraints: boolean;
  independentlyReviewed: boolean;
  excludedByReason: string;
  evidenceIds: string[];
}

/**
 * The accepted lead module returns `modelFitReviews: []` on an unattributed
 * lead row; that would silently drop fit records of such batches. Keep them
 * visible here with the §六 lead_unattributed exclusion so nothing is hidden
 * by the attribution failure. No-op on the frozen fixture (its unattributed
 * batch has no fit records), so the gold stays byte-identical.
 */
export function attachUnattributedFitReviews(eventsDoc: Record<string, unknown>, rows: LeadBatchRow[]): void {
  const fits = Array.isArray(eventsDoc.modelFitReviews) ? (eventsDoc.modelFitReviews as unknown[]) : [];
  if (fits.length === 0) return;
  for (const row of rows) {
    if (row.leadId !== null) continue;
    if (row.modelFitReviews.length > 0) continue;
    const visible: FitRowPatch[] = fits
      .filter((fit): fit is Record<string, unknown> => isRecord(fit) && fit.batchId === row.batchId)
      .sort((a, b) => (String(a.fitId) < String(b.fitId) ? -1 : String(a.fitId) > String(b.fitId) ? 1 : 0))
      .map((fit) => ({
        fitId: String(fit.fitId),
        taskId: String(fit.taskId),
        fit: fit.independentlyReviewed === true && typeof fit.fit === 'string' ? fit.fit : 'unknown',
        requiresPreDispatchConstraints: Array.isArray(fit.preDispatchConstraints) && fit.preDispatchConstraints.length > 0,
        independentlyReviewed: fit.independentlyReviewed === true,
        excludedByReason: 'lead_unattributed',
        evidenceIds: [`E-fit-${String(fit.fitId)}`],
      }));
    if (visible.length > 0) {
      row.modelFitReviews = visible as unknown as LeadBatchRow['modelFitReviews'];
    }
  }
}

// ---------------------------------------------------------------------------
// Evidence / coverage (public envelope ownership, §八/§十二-4/5)
// ---------------------------------------------------------------------------

interface EvidenceEntry {
  id: string;
  projectId: string | null;
  worktreeId: string | null;
  kind: string;
  locator: string;
  docId?: string;
  revision?: string;
  runId?: string;
  attempt?: number;
}

function inWindow(at: unknown, window: ScorecardWindow): boolean {
  return typeof at === 'string' && at >= window.from && at < window.to;
}

/** Full evidence list derived from the canonical events document (mirrors the frozen gold shape). */
export function buildScorecardEvidence(projectId: string | null, eventsDoc: Record<string, unknown>): EvidenceEntry[] {
  const list = (name: string): Record<string, unknown>[] => (Array.isArray(eventsDoc[name]) ? (eventsDoc[name] as Record<string, unknown>[]) : []);
  const runWt = new Map<string, string | null>();
  for (const run of list('agentRuns')) runWt.set(String(run.runId), typeof run.worktreeId === 'string' ? run.worktreeId : null);
  const out: EvidenceEntry[] = [];
  for (const r of list('agentRuns')) {
    out.push({ id: `E-run-${String(r.runId)}`, projectId, worktreeId: typeof r.worktreeId === 'string' ? r.worktreeId : null, kind: 'agent_run', locator: `events.json#agentRuns/${String(r.runId)}`, runId: String(r.runId), attempt: typeof r.attempt === 'number' ? r.attempt : 1 });
  }
  for (const a of list('adjudications')) {
    out.push({ id: `E-adj-${String(a.adjudicationId)}`, projectId, worktreeId: typeof a.worktreeId === 'string' ? a.worktreeId : null, kind: 'adjudication', locator: `events.json#adjudications/${String(a.adjudicationId)}`, docId: String(a.sourceBlob ?? '') });
  }
  for (const f of list('findings')) {
    out.push({ id: `E-finding-${String(f.findingId)}`, projectId, worktreeId: null, kind: 'finding', locator: `events.json#findings/${String(f.findingId)}`, revision: String(f.againstCommit ?? '') });
  }
  for (const m of list('missedFindings')) {
    out.push({ id: `E-miss-${String(m.missId)}`, projectId, worktreeId: null, kind: 'missed_finding', locator: `events.json#missedFindings/${String(m.missId)}` });
  }
  for (const e of list('reworkEvents')) {
    out.push({ id: `E-rw-${String(e.eventId)}`, projectId, worktreeId: null, kind: 'rework_event', locator: `events.json#reworkEvents/${String(e.eventId)}` });
  }
  for (const b of list('budgets')) {
    out.push({ id: `E-budget-${String(b.taskId)}`, projectId, worktreeId: null, kind: 'budget', locator: `events.json#budgets/${String(b.taskId)}` });
  }
  for (const d of list('decisions')) {
    out.push({ id: `E-decision-${String(d.decisionId)}`, projectId, worktreeId: null, kind: 'decision', locator: `events.json#decisions/${String(d.decisionId)}` });
  }
  for (const o of list('runObservations')) {
    out.push({ id: `E-obs-${String(o.obsId)}`, projectId, worktreeId: runWt.get(String(o.runId)) ?? null, kind: 'run_observation', locator: `events.json#runObservations/${String(o.obsId)}`, runId: String(o.runId), attempt: typeof o.attempt === 'number' ? o.attempt : 1 });
  }
  for (const f of list('modelFitReviews')) {
    out.push({ id: `E-fit-${String(f.fitId)}`, projectId, worktreeId: null, kind: 'model_fit_review', locator: `events.json#modelFitReviews/${String(f.fitId)}` });
  }
  return out;
}

function pricedCounts(usages: Record<string, unknown>[]): { priced: number; pricedCurrencyCounts: Record<string, number> } {
  const priced = usages.filter((u) => {
    const cost = isRecord(u.cost) ? (u.cost as Record<string, unknown>) : {};
    return u.priceCredential === true && cost.amount !== null && cost.amount !== undefined;
  });
  const counts: Record<string, number> = {};
  for (const cur of [...new Set(priced.map((u) => String((u.cost as Record<string, unknown>).currency)))].sort()) {
    counts[cur] = priced.filter((u) => String((u.cost as Record<string, unknown>).currency) === cur).length;
  }
  return { priced: priced.length, pricedCurrencyCounts: counts };
}

export function buildScorecardCoverage(eventsDoc: Record<string, unknown>, window: ScorecardWindow, ledgerInvalid: number): Record<string, unknown> {
  const runs = Array.isArray(eventsDoc.agentRuns) ? (eventsDoc.agentRuns as Record<string, unknown>[]) : [];
  const adjs = Array.isArray(eventsDoc.adjudications) ? (eventsDoc.adjudications as Record<string, unknown>[]) : [];
  const runsIn = runs.filter((r) => inWindow(r.at, window));
  const adjIn = adjs.filter((a) => inWindow(a.at, window));
  const adjudicatedTasks = dedupeAdjudications(adjIn as unknown as Parameters<typeof dedupeAdjudications>[0]).kept.map((a) => String(a.taskId));
  const pc = pricedCounts(runsIn.filter((r) => isRecord(r.usage)).map((r) => r.usage as Record<string, unknown>));
  return {
    tasksObserved: [...new Set(runsIn.map((r) => String(r.taskId)))].length,
    attemptsObserved: runsIn.length,
    adjudicated: new Set(adjudicatedTasks).size,
    priced: pc.priced,
    pricedCurrencyCounts: pc.pricedCurrencyCounts,
    ledgerInvalid,
    windowsChecked: true,
  };
}

// ---------------------------------------------------------------------------
// Envelope assembly
// ---------------------------------------------------------------------------

export interface ScorecardProjectInput {
  projectId: string;
  name: string;
  /** Already guard-processed canonical events document for this project. */
  events: Record<string, unknown>;
  /** Exact source bytes for the snapshot hash (events file content or canonicalSerialize). */
  snapshotText: string;
  /** Diagnostics produced while scanning (bad lines, guards, missing config…). */
  scanDiagnostics: GuardNote[];
  /** Count of unreadable ledger lines (§八 coverage.ledgerInvalid). */
  ledgerInvalid: number;
  /** False when findings material could not be enumerated (scan mode): §红线2 downgrade. */
  findingsMachineReadable: boolean;
  /** Skip the model projection with this reason (e.g. no declared identities). */
  modelSkipReason: string | null;
}

export interface AssembleOptions {
  asOf: string;
  window: ScorecardWindow;
  role: ScorecardRole | null;
  pageSize: number;
  cursorOffset: number;
}

export interface AssembledScorecard {
  envelope: Record<string, unknown>;
  snapshotId: string;
  totalEvidence: number;
}

function downgradeFindingMetric(entry: Record<string, unknown>): void {
  entry.value = null;
  entry.state = 'unknown';
  entry.reason = 'scan source has no machine-readable findings material in v1; an unproven enumeration is unknown, not 0 (findings format attributed to the follow-up batch)';
  entry.nKnown = 0;
  entry.nEligible = 0;
  entry.nUnknown = 0;
  entry.excludedByReason = [];
  entry.unknownSampleRefs = [];
  entry.evidenceIds = [];
  entry.sampleRefs = [];
  entry.rankingEligible = false;
}

export function assembleScorecard(projects: ScorecardProjectInput[], options: AssembleOptions): AssembledScorecard {
  const ordered = orderProjectsByProjectId(projects);
  const snapshotId = snapshotIdFromTexts(ordered.map((project) => project.snapshotText));

  const envelopeProjects: Record<string, unknown>[] = [];
  const allEvidence: EvidenceEntry[] = [];
  const allDiagnostics: Array<Record<string, unknown>> = [];

  for (const project of ordered) {
    const eventsDoc = project.events;
    const projectDiagnostics: Array<Record<string, unknown>> = [];

    let modelCards: Record<string, unknown>[] = [];
    if (project.modelSkipReason === null) {
      try {
        const projection = buildModelCardsFromEvents(eventsDoc, { rawText: project.snapshotText });
        modelCards = projection.modelCards as unknown as Record<string, unknown>[];
        for (const diagnostic of projection.diagnostics as ModelDiagnostic[]) {
          projectDiagnostics.push({ projectId: project.projectId, reason: diagnostic.reason, count: diagnostic.count, refs: diagnostic.refs });
        }
      } catch (error) {
        // §三: one broken project yields a local diagnostic; the other projects still produce numbers.
        projectDiagnostics.push({ projectId: project.projectId, reason: 'model_projection_invalid', count: 1, refs: [error instanceof Error ? error.message : String(error)] });
      }
    } else {
      projectDiagnostics.push({ projectId: project.projectId, reason: 'model_projection_skipped', count: 1, refs: [project.modelSkipReason] });
    }

    let leadRows: LeadBatchRow[] = [];
    if (Array.isArray(eventsDoc.batches)) {
      try {
        const leadFacts = parseLeadFacts(eventsDoc);
        leadRows = projectLeadBatches(leadFacts);
        attachUnattributedFitReviews(eventsDoc, leadRows);
      } catch (error) {
        projectDiagnostics.push({ projectId: project.projectId, reason: 'lead_projection_invalid', count: 1, refs: [error instanceof Error ? error.message : String(error)] });
      }
    } else {
      projectDiagnostics.push({ projectId: project.projectId, reason: 'lead_projection_skipped', count: 1, refs: ['events.batches missing'] });
    }

    if (!project.findingsMachineReadable) {
      for (const card of modelCards) {
        for (const metric of (card.metrics ?? []) as Record<string, unknown>[]) {
          if (typeof metric.metricId === 'string' && (metric.metricId.startsWith('confirmed_findings_') || metric.metricId === 'missed_findings')) {
            downgradeFindingMetric(metric);
          }
        }
      }
      projectDiagnostics.push({ projectId: project.projectId, reason: 'findings_source_not_machine_readable', count: 1, refs: [project.projectId] });
    }

    for (const note of project.scanDiagnostics) {
      const refs = [...new Set(note.refs)].sort();
      projectDiagnostics.push({ projectId: project.projectId, reason: note.reason, count: refs.length, refs });
    }

    if (options.role !== null) {
      modelCards = modelCards.filter((card) => isRecord(card.identity) && card.identity.role === options.role);
    }

    const projectEntry: Record<string, unknown> = {
      projectId: project.projectId,
      name: project.name,
    };
    const worktrees = isRecord(eventsDoc.project) && Array.isArray(eventsDoc.project.worktrees) ? eventsDoc.project.worktrees : null;
    if (worktrees !== null && worktrees.length > 0) projectEntry.worktrees = worktrees;
    projectEntry.window = { from: options.window.from, to: options.window.to };
    projectEntry.metricPolicyVersion = SCORECARD_METRIC_POLICY_VERSION;
    projectEntry.modelCards = modelCards;
    projectEntry.leadBatches = leadRows;
    projectEntry.coverage = buildScorecardCoverage(eventsDoc, options.window, project.ledgerInvalid);
    envelopeProjects.push(projectEntry);

    allEvidence.push(...buildScorecardEvidence(project.projectId, eventsDoc));
    allDiagnostics.push(...projectDiagnostics);
  }

  allEvidence.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : String(a.projectId) < String(b.projectId) ? -1 : 1));
  allDiagnostics.sort((a, b) => {
    const ra = String(a.reason);
    const rb = String(b.reason);
    if (ra !== rb) return ra < rb ? -1 : 1;
    return String(a.projectId) < String(b.projectId) ? -1 : String(a.projectId) > String(b.projectId) ? 1 : 0;
  });

  const pageSize = Math.max(1, options.pageSize);
  const offset = options.cursorOffset;
  const page = allEvidence.slice(offset, offset + pageSize);
  const nextOffset = offset + page.length;
  const nextCursor = nextOffset < allEvidence.length ? encodeScorecardCursor({ v: 1, snapshotId, offset: nextOffset }) : null;

  const envelope: Record<string, unknown> = {
    schema: SCORECARD_SCHEMA,
    asOf: options.asOf,
    snapshotId,
    projects: envelopeProjects,
    evidence: page,
    diagnostics: allDiagnostics,
    nextCursor,
  };
  return { envelope, snapshotId, totalEvidence: allEvidence.length };
}

/** Short human summary; never adds judgement beyond the facts in the envelope. */
export function renderScorecardMarkdown(envelope: Record<string, unknown>): string {
  const projects = Array.isArray(envelope.projects) ? (envelope.projects as Record<string, unknown>[]) : [];
  const diagnostics = Array.isArray(envelope.diagnostics) ? (envelope.diagnostics as Record<string, unknown>[]) : [];
  const evidence = Array.isArray(envelope.evidence) ? envelope.evidence.length : 0;
  const lines = [
    `# scorecard.v1 · asOf ${String(envelope.asOf)} · snapshot ${String(envelope.snapshotId)}`,
    '',
    `Projects: ${projects.length} · evidence rows: ${evidence}${envelope.nextCursor ? ' (more pages; nextCursor set)' : ''}`,
    '',
  ];
  for (const project of projects) {
    const cards = Array.isArray(project.modelCards) ? (project.modelCards as Record<string, unknown>[]) : [];
    const batches = Array.isArray(project.leadBatches) ? project.leadBatches.length : 0;
    const coverage = isRecord(project.coverage) ? project.coverage : {};
    lines.push(`## ${String(project.projectId)} — ${String(project.name)}`);
    lines.push(`- model cards: ${cards.length} · lead batches: ${batches}`);
    lines.push(`- coverage: tasks=${String(coverage.tasksObserved)} attempts=${String(coverage.attemptsObserved)} adjudicated=${String(coverage.adjudicated)} ledgerInvalid=${String(coverage.ledgerInvalid)}`);
    for (const batch of (Array.isArray(project.leadBatches) ? (project.leadBatches as Record<string, unknown>[]) : [])) {
      const pending = Array.isArray(batch.pendingDecisions) ? (batch.pendingDecisions as unknown[]) : [];
      if (pending.length > 0) lines.push(`- batch ${String(batch.batchId)}: ${pending.length} pending decision(s)`);
    }
    lines.push('');
  }
  if (diagnostics.length > 0) {
    lines.push('## Diagnostics');
    for (const d of diagnostics) {
      lines.push(`- ${String(d.projectId)}: ${String(d.reason)} (count ${String(d.count)})`);
    }
    lines.push('');
  }
  lines.push('No scores, no rankings, no routing weights: read-only descriptive statistics; unknown is never 0.');
  return lines.join('\n');
}
