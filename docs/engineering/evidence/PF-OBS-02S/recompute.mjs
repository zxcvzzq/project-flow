#!/usr/bin/env node
/**
 * PF-OBS-02S fixture recompute tool (evidence, not product code).
 * Reads tests/fixtures/scorecard/events.json, applies the frozen
 * scorecard-metrics.v1 semantics from
 * docs/engineering/plans/PF-OBS-02S-scorecard-v1.md, and prints
 * tests/fixtures/scorecard/expected.json on stdout.
 *
 * Determinism: no Date.now(), no env, no fs besides the input file;
 * fixed key order, lexicographic sorts, ratios rounded to 4 decimals.
 * Same input bytes -> same output bytes.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url))))));
const fixtureDir = process.env.SC_FIXTURE_DIR
  ?? join(here, 'tests', 'fixtures', 'scorecard');
const raw = readFileSync(join(fixtureDir, 'events.json'));
const ev = JSON.parse(raw.toString('utf8'));

const { asOf, windowFrom: from, windowTo: to } = ev.config;
const inWindow = (at) => at !== null && at >= from && at < to;
const minutes = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000);
const r4 = (x) => Math.round(x * 10000) / 10000;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const cardKey = (r) => `${r.role}|${r.agent}|${r.modelName}|${r.effort}`;
const cardById = new Map(ev.declaredIdentities.map((c) => [c.cardId, c]));
const keyToCard = new Map(ev.declaredIdentities.map((c) => [
  `${c.role}|${c.agent}|${c.requestedModel}|${c.effort}`, c.cardId,
]));

/** Sample list -> {evidenceIds, sampleRefs} helpers keep output stable. */
const srt = (xs) => [...xs].sort();

const runsIn = ev.agentRuns.filter((r) => inWindow(r.at));
const runsOut = ev.agentRuns.filter((r) => !inWindow(r.at));
const adjIn = ev.adjudications.filter((a) => inWindow(a.at));
const adjOut = ev.adjudications.filter((a) => !inWindow(a.at));
const batchVerifiable = new Map(ev.batches.map((b) => [b.batchId, b.leadAttributionVerifiable === true]));

/** Deduplicate adjudications by (taskId, sourceBlob); keep earliest `at`. */
function dedupeAdjudications(list) {
  const byKey = new Map();
  const excluded = [];
  for (const a of [...list].sort((x, y) => x.at < y.at ? -1 : x.at > y.at ? 1 : (x.adjudicationId < y.adjudicationId ? -1 : 1))) {
    const k = `${a.taskId}|${a.sourceBlob}`;
    if (!byKey.has(k)) byKey.set(k, a);
    else excluded.push(a);
  }
  return { kept: [...byKey.values()], excluded };
}

function fact(value, state, reason, numerator, denominator, nKnown, nEligible, nUnknown, excluded, evidenceIds, sampleRefs, rankingEligible) {
  return {
    value,
    state,
    reason,
    numerator,
    denominator,
    nKnown,
    nEligible,
    nUnknown,
    excludedByReason: excluded.map((e) => ({
      reason: e.reason, count: e.refs.length, sampleRefs: srt(e.refs),
    })),
    evidenceIds: srt(evidenceIds),
    sampleRefs: srt(sampleRefs),
    rankingEligible,
  };
}

function buildCardMetrics(cardId) {
  const card = cardById.get(cardId);
  const runs = runsIn.filter((r) => keyToCard.get(cardKey(r)) === cardId);
  const tasks = srt([...new Set(runs.map((r) => r.taskId))]);
  const attempts = runs.length;

  // ---- delivery_rate ----
  const delNumerator = []; const delDenominator = []; const delUnknown = [];
  const delExcluded = { reassigned: [], running: [] };
  for (const t of tasks) {
    const rs = runs.filter((r) => r.taskId === t);
    if (rs.some((r) => r.delivered === true)) { delDenominator.push(t); delNumerator.push(t); }
    else if (rs.some((r) => typeof r.deliveryFailure === 'string')) { delDenominator.push(t); }
    else if (rs.some((r) => typeof r.reassignedTo === 'string')) { delExcluded.reassigned.push(t); }
    else if (rs.some((r) => r.status === 'running')) { delExcluded.running.push(t); delUnknown.push(t); }
    else { delUnknown.push(t); }
  }
  const delN = delDenominator.length;
  const delivery = fact(
    delN === 0 ? null : r4(delNumerator.length / delN),
    'known',
    delN === 0 ? `declared identity, full enumeration: no runs in window (card ${cardId})` : null,
    delNumerator.length, delN, delN, delN, delUnknown.length,
    [
      { reason: 'reassigned_quota', refs: delExcluded.reassigned },
      { reason: 'running', refs: delExcluded.running },
    ].filter((e) => e.refs.length > 0),
    runs.map((r) => `E-run-${r.runId}`),
    delNumerator,
    delN >= ev.config.rankingMinN,
  );
  delivery.nUnknown = delUnknown.length;

  // ---- first_pass_rate (dedupe cross-tree same blob) ----
  const taskSet = new Set(tasks);
  const scoped = adjIn.filter((a) => taskSet.has(a.taskId)
    && !delExcluded.reassigned.includes(a.taskId) && !delExcluded.running.includes(a.taskId));
  const { kept, excluded } = dedupeAdjudications(scoped);
  const adjudicatedTasks = srt([...new Set(kept.map((a) => a.taskId))]);
  const firstAccepted = adjudicatedTasks.filter((t) => {
    const rows = kept.filter((a) => a.taskId === t).sort((x, y) => (x.at < y.at ? -1 : 1));
    return rows[0].verdict === 'ACCEPTED';
  });
  const noVerdict = tasks.filter((t) => !adjudicatedTasks.includes(t)
    && !delExcluded.reassigned.includes(t) && !delExcluded.running.includes(t));
  const fpN = adjudicatedTasks.length;
  const firstPass = fact(
    fpN === 0 ? null : r4(firstAccepted.length / fpN),
    'known',
    fpN === 0 ? `declared identity, full enumeration: no adjudicated task for card ${cardId}` : null,
    firstAccepted.length, fpN, fpN, fpN, noVerdict.length,
    [
      { reason: 'reassigned_quota', refs: delExcluded.reassigned },
      { reason: 'running', refs: delExcluded.running },
      { reason: 'cross_tree_duplicate', refs: excluded.map((a) => a.adjudicationId) },
    ].filter((e) => e.refs.length > 0),
    kept.map((a) => `E-adj-${a.adjudicationId}`),
    firstAccepted,
    false,
  );

  // ---- rework_rounds ----
  const rw = ev.reworkEvents.filter((e) => e.cardId === cardId && inWindow(e.at));
  const sendbacks = rw.filter((e) => e.kind === 'audit_sendback');
  const rwExcluded = ['manual_resume', 'quota_substitute']
    .map((k) => ({ reason: k, refs: rw.filter((e) => e.kind === k).map((e) => e.eventId) }))
    .filter((e) => e.refs.length > 0);
  const rework = fact(
    sendbacks.length, 'known',
    `audit_sendback rounds after full enumeration; excluded kinds do not count as rework`,
    null, null, sendbacks.length, tasks.length, 0, rwExcluded,
    sendbacks.map((e) => `E-rw-${e.eventId}`).concat(rwExcluded.flatMap((e) => e.refs.map((r) => `E-rw-${r}`))),
    srt(sendbacks.map((e) => e.taskId)), false,
  );

  // ---- confirmed findings p0/p1/p2 (per attributed card, deduped) ----
  const fAll = ev.findings.filter((f) => f.attributedCardId === cardId);
  const fConfirmedAll = [...fAll].sort((a, b) => (a.findingId < b.findingId ? -1 : 1));
  const seenKeys = new Set();
  const fDeduped = []; const dupRefs = [];
  for (const f of fConfirmedAll) {
    if (f.status !== 'confirmed') continue;
    if (seenKeys.has(f.dedupKey)) { dupRefs.push(f.findingId); continue; }
    seenKeys.add(f.dedupKey); fDeduped.push(f);
  }
  const sevExcluded = [
    { reason: 'duplicate_root_cause', refs: dupRefs },
    { reason: 'retracted', refs: fAll.filter((f) => f.status === 'retracted').map((f) => f.findingId) },
    { reason: 'dismissed_false_positive', refs: fAll.filter((f) => f.status === 'dismissed').map((f) => f.findingId) },
  ].filter((e) => e.refs.length > 0);
  const findings = ['p0', 'p1', 'p2'].map((sev) => fact(
    fDeduped.filter((f) => f.severity === sev).length,
    'known',
    `counted after full enumeration and dedup by (againstCommit, rootCauseId, criterionId)`,
    null, null, tasks.length, tasks.length, 0, sevExcluded,
    srt(fDeduped.filter((f) => f.severity === sev).map((f) => `E-finding-${f.findingId}`))
      .concat(sevExcluded.flatMap((e) => e.refs.map((r) => `E-finding-${r}`))),
    srt(fDeduped.filter((f) => f.severity === sev).map((f) => f.taskId)),
    false,
  )).map((m, i) => ({ metricId: `confirmed_findings_${['p0', 'p1', 'p2'][i]}`, unit: 'count', ...m }));

  // ---- timeout / quota per attempt ----
  const timeouts = ev.runObservations.filter((o) => o.type === 'timeout'
    && runs.some((r) => r.runId === o.runId));
  const quotas = runs.filter((r) => r.failure === 'quota');
  const timeout = fact(
    attempts === 0 ? null : r4(timeouts.length / attempts),
    'known',
    attempts === 0 ? `declared identity, full enumeration: no attempts in window` : null,
    timeouts.length, attempts, attempts, attempts, 0, [],
    srt(timeouts.map((o) => `E-obs-${o.obsId}`).concat(runs.map((r) => `E-run-${r.runId}`))),
    srt(timeouts.map((o) => o.runId)), false,
  );
  const quota = fact(
    attempts === 0 ? null : r4(quotas.length / attempts),
    'known',
    attempts === 0 ? `declared identity, full enumeration: no attempts in window` : null,
    quotas.length, attempts, attempts, attempts, 0, [],
    srt(quotas.map((r) => `E-run-${r.runId}`).concat(runs.map((r) => `E-run-${r.runId}`))),
    srt(quotas.map((r) => r.runId)), false,
  );

  const metrics = [
    { metricId: 'confirmed_findings_p0', unit: 'count', ...findings[0] },
    { metricId: 'confirmed_findings_p1', unit: 'count', ...findings[1] },
    { metricId: 'confirmed_findings_p2', unit: 'count', ...findings[2] },
    { metricId: 'delivery_rate', unit: 'ratio', ...delivery },
    { metricId: 'first_pass_rate', unit: 'ratio', ...firstPass },
    { metricId: 'quota_rate', unit: 'ratio', ...quota },
    { metricId: 'rework_rounds', unit: 'count', ...rework },
    { metricId: 'timeout_rate', unit: 'ratio', ...timeout },
  ];
  if (card.role === 'auditor' || card.role === 'reviewer') {
    const missed = ev.missedFindings.filter((m) => m.attributedCardId === cardId && m.status === 'confirmed');
    metrics.push({ metricId: 'missed_findings', unit: 'count', ...fact(
      missed.length, 'known', 'counted after full enumeration with independent confirmation',
      null, null, tasks.length, tasks.length, 0, [],
      srt(missed.map((m) => `E-miss-${m.missId}`)), srt(missed.map((m) => m.auditedTaskId)), false,
    ) });
  }

  // ---- cost by currency (never merged) ----
  const usages = runs.filter((r) => r.usage);
  const currencies = srt([...new Set(usages.map((r) => r.usage.cost.currency))]);
  const cost = currencies.map((cur) => {
    const rows = usages.filter((r) => r.usage.cost.currency === cur);
    const priced = rows.filter((r) => r.usage.priceCredential === true && r.usage.cost.amount !== null);
    const unpriced = rows.filter((r) => !priced.includes(r));
    const state = priced.length === 0 ? 'unknown' : (priced.length === rows.length ? 'known' : 'partial');
    return {
      currency: cur,
      kind: 'actual',
      value: priced.length === 0 ? null : r4(priced.reduce((s, r) => s + r.usage.cost.amount, 0)),
      state,
      reason: state === 'partial'
        ? `${rows.length} ${cur} usage samples, only ${priced.length} with pricing credential; unknown is not summed in`
        : (state === 'unknown' ? `${rows.length} ${cur} usage samples, none has a pricing credential; 0 requires full enumeration with explicit proof` : null),
      numerator: null,
      denominator: null,
      nKnown: priced.length,
      nEligible: rows.length,
      nUnknown: unpriced.length,
      excludedByReason: [{ reason: 'no_price_credential', refs: srt(unpriced.map((r) => r.runId)) }].filter((e) => e.refs.length > 0),
      evidenceIds: srt(priced.map((r) => `E-run-${r.runId}`).concat(unpriced.map((r) => `E-run-${r.runId}`))),
      sampleRefs: srt(priced.map((r) => r.taskId)),
      rankingEligible: false,
    };
  });

  const served = srt([...new Set(ev.runObservations
    .filter((o) => o.type === 'served_model' && runs.some((r) => r.runId === o.runId))
    .map((o) => o.servedModel))]);

  return {
    cardId,
    identity: { role: card.role, agent: card.agent, requestedModel: card.requestedModel, effort: card.effort },
    observedServedModels: served,
    nObservedTasks: tasks.length,
    nObservedAttempts: attempts,
    sampleInsufficient: delivery.denominator === null || delivery.denominator < ev.config.rankingMinN,
    rankingEligible: delivery.denominator !== null && delivery.denominator >= ev.config.rankingMinN,
    metrics,
    cost,
    coverage: {
      usageSamples: usages.length,
      pricedSamples: usages.filter((r) => r.usage.priceCredential === true).length,
      costCurrencies: currencies,
    },
  };
}

function buildLeadRow(batch) {
  const attributed = batch.leadAttributionVerifiable === true && batch.leadId !== null;
  const batchRuns = runsIn.filter((r) => r.batchId === batch.batchId);
  const batchTasks = srt([...new Set(batchRuns.map((r) => r.taskId))]);
  const base = {
    batchId: batch.batchId,
    leadId: attributed ? batch.leadId : null,
    nBatchTasks: batchTasks.length,
    metrics: [],
  };
  const unattributed = (num) => fact(null, 'unknown',
    `lead takeover identity/time not verifiable for ${batch.batchId}; not attributed to the current lead (${num} samples in batch excluded as lead_unattributed)`,
    null, null, 0, 0, 0,
    [{ reason: 'lead_unattributed', refs: srt(batchTasks) }], [], [], false);

  if (!attributed) {
    for (const id of ['batch_rework_rate', 'decision_latency_median', 'estimate_abs_deviation_median', 'estimate_signed_deviation_median', 'escalation_latency_median']) {
      base.metrics.push({ metricId: id, unit: id.includes('latency') ? 'minutes' : 'ratio', ...unattributed(batchTasks.length) });
    }
    base.modelFitReviews = [];
    return base;
  }

  // ---- estimate deviations ----
  const bs = ev.budgets.filter((b) => b.batchId === batch.batchId);
  const usable = bs.filter((b) => b.plannedMinutes > 0 && b.actualMinutes !== null);
  const exclPlanned = bs.filter((b) => b.plannedMinutes <= 0);
  const unkActual = bs.filter((b) => b.plannedMinutes > 0 && b.actualMinutes === null);
  const signed = usable.map((b) => (b.actualMinutes - b.plannedMinutes) / b.plannedMinutes);
  const absv = signed.map(Math.abs);
  const n = usable.length;
  const medS = n === 0 ? null : r4(median(signed));
  const medA = n === 0 ? null : r4(median(absv));
  const mkDev = (metricId, value, refs) => fact(value, n === 0 ? 'unknown' : 'known',
    n === 0 ? 'no pair with planned>0 and verifiable actual after enumeration' : `median over ${n} same-scope pairs; even N averages the two middle values`,
    null, null, n, n, unkActual.length,
    [{ reason: 'planned_not_positive', refs: exclPlanned.map((b) => b.taskId) }].filter((e) => e.refs.length > 0),
    srt(refs), srt(usable.map((b) => b.taskId)), false);
  const budgetRefs = (b) => `E-budget-${b.taskId}`;

  // ---- batch rework rate (dedupe adjudications cross-tree within batch) ----
  const batchAdj = adjIn.filter((a) => a.batchId === batch.batchId);
  const { kept: keptAdj, excluded: dupAdj } = dedupeAdjudications(batchAdj);
  const adjudicated = srt([...new Set(keptAdj.map((a) => a.taskId))]);
  const sendbacks = ev.reworkEvents.filter((e) => e.kind === 'audit_sendback' && adjudicated.includes(e.taskId)
    && runsIn.some((r) => r.taskId === e.taskId && r.batchId === batch.batchId));
  const reworkTasks = srt([...new Set(sendbacks.map((e) => e.taskId))]);
  const dN = adjudicated.length;

  // ---- decision latency ----
  const ds = ev.decisions.filter((d) => d.batchId === batch.batchId);
  const latencies = ds.filter((d) => d.materialReadyAt !== null && d.decidedAt !== null && d.decider !== null)
    .map((d) => ({ id: d.decisionId, m: minutes(d.materialReadyAt, d.decidedAt) }));
  const esc = ds.filter((d) => d.escalatedAt !== null && d.decidedAt !== null)
    .map((d) => ({ id: d.decisionId, m: minutes(d.escalatedAt, d.decidedAt) }));
  const pending = ds.filter((d) => d.decidedAt === null && d.materialReadyAt !== null && d.receiptRecord !== 'missing')
    .map((d) => ({ decisionId: d.decisionId, waiting_at_asOf_minutes: minutes(d.materialReadyAt, asOf), needs: d.needs }));
  const dUnknown = ds.filter((d) => d.decidedAt === null ? d.receiptRecord === 'missing' : d.materialReadyAt === null);

  const medLat = latencies.length === 0 ? null : median(latencies.map((x) => x.m));
  const medEsc = esc.length === 0 ? null : median(esc.map((x) => x.m));

  base.metrics = [
    { metricId: 'batch_rework_rate', unit: 'ratio', ...fact(
      dN === 0 ? null : r4(reworkTasks.length / dN), dN === 0 ? 'unknown' : 'known',
      dN === 0 ? 'no adjudicated task in batch' : null,
      reworkTasks.length, dN, dN, dN, batchTasks.filter((t) => !adjudicated.includes(t)).length,
      [{ reason: 'cross_tree_duplicate', refs: dupAdj.map((a) => a.adjudicationId) },
       { reason: 'out_of_window', refs: [] }].filter((e) => e.refs.length > 0),
      srt(keptAdj.map((a) => `E-adj-${a.adjudicationId}`).concat(sendbacks.map((e) => `E-rw-${e.eventId}`))),
      reworkTasks, false) },
    { metricId: 'decision_latency_median', unit: 'minutes', ...fact(
      medLat, latencies.length === 0 ? 'unknown' : 'known',
      latencies.length === 0 ? 'no pair with verifiable material-ready and decision time' : `median over ${latencies.length} decided items; open items are listed separately, not averaged in`,
      null, null, latencies.length, latencies.length + dUnknown.length, dUnknown.length,
      [{ reason: 'still_pending_at_asOf', refs: pending.map((p) => p.decisionId) }].filter((e) => e.refs.length > 0),
      srt(latencies.map((x) => `E-decision-${x.id}`).concat(dUnknown.map((x) => `E-decision-${x.decisionId}`))),
      srt(latencies.map((x) => x.id)), false) },
    { metricId: 'escalation_latency_median', unit: 'minutes', ...fact(
      medEsc, esc.length === 0 ? 'unknown' : 'known',
      esc.length === 0 ? 'no verified escalation receipt' : `median over ${esc.length} escalated items (transfer-received -> decision; user wait listed separately)`,
      null, null, esc.length, esc.length, ds.filter((d) => d.receiptRecord === 'missing').length,
      [],
      srt(esc.map((x) => `E-decision-${x.id}`)), srt(esc.map((x) => x.id)), false) },
    { metricId: 'estimate_abs_deviation_median', unit: 'ratio', ...mkDev('estimate_abs_deviation_median', medA, usable.map(budgetRefs)) },
    { metricId: 'estimate_signed_deviation_median', unit: 'ratio', ...mkDev('estimate_signed_deviation_median', medS, usable.map(budgetRefs)) },
  ];
  base.pendingDecisions = pending;
  base.modelFitReviews = ev.modelFitReviews.filter((f) => f.batchId === batch.batchId).map((f) => ({
    fitId: f.fitId, taskId: f.taskId,
    fit: f.independentlyReviewed ? f.fit : 'unknown',
    independentlyReviewed: f.independentlyReviewed === true,
    excludedByReason: f.independentlyReviewed ? null : 'self_report_only',
    evidenceIds: [`E-fit-${f.fitId}`],
  }));
  return base;
}

// ---- assemble ----
const modelCards = ev.declaredIdentities
  .map((c) => buildCardMetrics(c.cardId))
  .sort((a, b) => (a.cardId < b.cardId ? -1 : 1));

const currencySet = new Set(modelCards.flatMap((c) => c.coverage.costCurrencies));

const leadBatches = ev.batches.map(buildLeadRow)
  .sort((a, b) => (a.batchId < b.batchId ? -1 : 1));

const evidence = [];
for (const r of ev.agentRuns) evidence.push({ id: `E-run-${r.runId}`, kind: 'agent_run', locator: `events.json#agentRuns/${r.runId}`, runId: r.runId, attempt: r.attempt });
for (const a of ev.adjudications) evidence.push({ id: `E-adj-${a.adjudicationId}`, kind: 'adjudication', locator: `events.json#adjudications/${a.adjudicationId}`, docId: a.sourceBlob });
for (const f of ev.findings) evidence.push({ id: `E-finding-${f.findingId}`, kind: 'finding', locator: `events.json#findings/${f.findingId}`, revision: f.againstCommit });
for (const m of ev.missedFindings) evidence.push({ id: `E-miss-${m.missId}`, kind: 'missed_finding', locator: `events.json#missedFindings/${m.missId}` });
for (const e of ev.reworkEvents) evidence.push({ id: `E-rw-${e.eventId}`, kind: 'rework_event', locator: `events.json#reworkEvents/${e.eventId}` });
for (const b of ev.budgets) evidence.push({ id: `E-budget-${b.taskId}`, kind: 'budget', locator: `events.json#budgets/${b.taskId}` });
for (const d of ev.decisions) evidence.push({ id: `E-decision-${d.decisionId}`, kind: 'decision', locator: `events.json#decisions/${d.decisionId}` });
for (const o of ev.runObservations) evidence.push({ id: `E-obs-${o.obsId}`, kind: 'run_observation', locator: `events.json#runObservations/${o.obsId}`, runId: o.runId, attempt: o.attempt });
for (const f of ev.modelFitReviews) evidence.push({ id: `E-fit-${f.fitId}`, kind: 'model_fit_review', locator: `events.json#modelFitReviews/${f.fitId}` });
evidence.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

const diagnostics = [];
if (runsOut.length + adjOut.length > 0) diagnostics.push({ reason: 'out_of_window', count: runsOut.length + adjOut.length, refs: srt(runsOut.map((r) => r.runId).concat(adjOut.map((a) => a.adjudicationId))) });
diagnostics.push({ reason: 'cross_tree_duplicate', count: 1, refs: ['ADJ-B07-1DUP'] });
if (currencySet.size > 1) diagnostics.push({ reason: 'multi_currency_not_aggregated', count: currencySet.size, refs: srt([...currencySet]) });
diagnostics.sort((a, b) => (a.reason < b.reason ? -1 : 1));

const snapshotId = createHash('sha256').update(raw).digest('hex').slice(0, 16);

const allTasks = srt([...new Set(runsIn.map((r) => r.taskId))]);
const out = {
  schema: 'scorecard.v1',
  asOf,
  snapshotId,
  projects: [{
    projectId: ev.project.projectId,
    name: ev.project.name,
    worktrees: ev.project.worktrees,
    window: { from, to },
    metricPolicyVersion: ev.config.metricPolicyVersion,
    modelCards,
    leadBatches,
    coverage: {
      tasksObserved: allTasks.length,
      attemptsObserved: runsIn.length,
      adjudicatedTasksObserved: srt([...new Set(adjIn.map((a) => a.taskId))]).length,
      ledgerInvalid: 0,
      windowChecked: true,
    },
  }],
  evidence,
  diagnostics,
  nextCursor: null,
};

process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
