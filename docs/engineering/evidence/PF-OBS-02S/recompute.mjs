#!/usr/bin/env node
/**
 * PF-OBS-02S fixture recompute tool (evidence, not product code).
 * Reads tests/fixtures/scorecard/events.json, applies the frozen
 * scorecard-metrics.v1 semantics from
 * docs/engineering/plans/PF-OBS-02S-scorecard-v1.md (including the
 * 2026-12-04 PF-OBS-02S-FIX errata, contract §十二), and prints
 * tests/fixtures/scorecard/expected.json on stdout.
 *
 * Determinism (F8-fixed wording): no clock reads (no Date.now), no network,
 * and the only filesystem input is the single events file. The only
 * environment input is the OPTIONAL SC_FIXTURE_DIR fixture-directory
 * override: it selects where the input lives, never changes its content;
 * with it unset the path is fixed to tests/fixtures/scorecard/events.json
 * relative to this script (recorded real usage + negative test: M8.md §2).
 * Fixed key order, lexicographic sorts, ratios rounded to 4 decimals.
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
const projectId = ev.project.projectId;
const inWindow = (at) => at !== null && at >= from && at < to;
const minutes = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 60000);
const r4 = (x) => Math.round(x * 10000) / 10000;
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const cardKey = (r) => `${r.role}|${r.agent}|${r.modelName}|${r.effort}`;
const identityKey = (i) => `${i.role}|${i.agent}|${i.requestedModel}|${i.effort}`;
const cardById = new Map(ev.declaredIdentities.map((c) => [c.cardId, c]));
const keyToCard = new Map(ev.declaredIdentities.map((c) => [identityKey(c), c.cardId]));

/** Sample list -> {evidenceIds, sampleRefs} helpers keep output stable. */
const srt = (xs) => [...xs].sort();

/**
 * Contract §四 (erratum §十二-1): unknown-class samples (running, no verdict,
 * terminal-fail without deliveryFailure, missing actual, missing price
 * credential) are disclosed only via nUnknown + unknownSampleRefs; they must
 * never appear in excludedByReason, which covers non-unknown exclusions only.
 */
const UNKNOWN_CLASS_REASONS = new Set(['running', 'no_price_credential']);

const runsIn = ev.agentRuns.filter((r) => inWindow(r.at));
const runsOut = ev.agentRuns.filter((r) => !inWindow(r.at));
const adjIn = ev.adjudications.filter((a) => inWindow(a.at));
const adjOut = ev.adjudications.filter((a) => !inWindow(a.at));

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

/** priced = usage rows with a pricing credential and a non-null amount. */
const isPriced = (r) => r.usage.priceCredential === true && r.usage.cost.amount !== null;
function pricedCounts(usages) {
  const priced = usages.filter(isPriced);
  const counts = {};
  for (const cur of srt([...new Set(priced.map((r) => r.usage.cost.currency))])) {
    counts[cur] = priced.filter((r) => r.usage.cost.currency === cur).length;
  }
  return { priced: priced.length, pricedCurrencyCounts: counts };
}

function fact(value, state, reason, numerator, denominator, nKnown, nEligible, nUnknown, excluded, unknownRefs, evidenceIds, sampleRefs, rankingEligible) {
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
    unknownSampleRefs: srt(unknownRefs),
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
  // Contract §五 (erratum §十二-1): the denominator admits only tasks whose
  // delivery fact is judgeable — delivered true, or an explicit terminal
  // deliveryFailure label. A task whose attempts all terminated but with no
  // delivered=true, no deliveryFailure and no adjudication (T-B11) stays
  // nUnknown (delivery fact not yet adjudicable), NOT the denominator, and
  // is drilled via unknownSampleRefs. running is an unknown-class exclusion
  // and therefore never lands in excludedByReason (§四 invariant).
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
    ].filter((e) => e.refs.length > 0),
    delUnknown,
    runs.map((r) => `E-run-${r.runId}`),
    delNumerator,
    delN >= ev.config.rankingMinN,
  );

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
  const fpUnknown = srt([...new Set(noVerdict.concat(delExcluded.running))]);
  const fpN = adjudicatedTasks.length;
  const firstPass = fact(
    fpN === 0 ? null : r4(firstAccepted.length / fpN),
    'known',
    fpN === 0 ? `declared identity, full enumeration: no adjudicated task for card ${cardId}` : null,
    firstAccepted.length, fpN, fpN, fpN, fpUnknown.length,
    [
      { reason: 'reassigned_quota', refs: delExcluded.reassigned },
      { reason: 'cross_tree_duplicate', refs: excluded.map((a) => a.adjudicationId) },
    ].filter((e) => e.refs.length > 0),
    fpUnknown,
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
    null, null, sendbacks.length, tasks.length, 0, rwExcluded, [],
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
    null, null, tasks.length, tasks.length, 0, sevExcluded, [],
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
    timeouts.length, attempts, attempts, attempts, 0, [], [],
    srt(timeouts.map((o) => `E-obs-${o.obsId}`).concat(runs.map((r) => `E-run-${r.runId}`))),
    srt(timeouts.map((o) => o.runId)), false,
  );
  const quota = fact(
    attempts === 0 ? null : r4(quotas.length / attempts),
    'known',
    attempts === 0 ? `declared identity, full enumeration: no attempts in window` : null,
    quotas.length, attempts, attempts, attempts, 0, [], [],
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
      null, null, tasks.length, tasks.length, 0, [], [],
      srt(missed.map((m) => `E-miss-${m.missId}`)), srt(missed.map((m) => m.auditedTaskId)), false,
    ) });
  }

  // ---- cost by currency (never merged) ----
  const usages = runs.filter((r) => r.usage);
  const currencies = srt([...new Set(usages.map((r) => r.usage.cost.currency))]);
  const cost = currencies.map((cur) => {
    const rows = usages.filter((r) => r.usage.cost.currency === cur);
    const priced = rows.filter(isPriced);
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
      // §四/§十二-1: 缺计价凭据 is an unknown-class exclusion -> unknownSampleRefs only.
      excludedByReason: [],
      unknownSampleRefs: srt(unpriced.map((r) => r.runId)),
      evidenceIds: srt(priced.map((r) => `E-run-${r.runId}`).concat(unpriced.map((r) => `E-run-${r.runId}`))),
      sampleRefs: srt(priced.map((r) => r.taskId)),
      rankingEligible: false,
    };
  });

  const served = srt([...new Set(ev.runObservations
    .filter((o) => o.type === 'served_model' && runs.some((r) => r.runId === o.runId))
    .map((o) => o.servedModel))]);
  const pc = pricedCounts(usages);

  return {
    cardId,
    identity: { role: card.role, agent: card.agent, requestedModel: card.requestedModel, effort: card.effort },
    observedServedModels: served,
    nObservedTasks: tasks.length,
    nObservedAttempts: attempts,
    window: { from, to },
    sampleInsufficient: delivery.denominator === null || delivery.denominator < ev.config.rankingMinN,
    rankingEligible: delivery.denominator !== null && delivery.denominator >= ev.config.rankingMinN,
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

function buildLeadRow(batch) {
  const attributed = batch.leadAttributionVerifiable === true && batch.leadId !== null;
  const batchRuns = runsIn.filter((r) => r.batchId === batch.batchId);
  const batchTasks = srt([...new Set(batchRuns.map((r) => r.taskId))]);
  const ds = ev.decisions.filter((d) => d.batchId === batch.batchId);
  // Contract §六 (erratum §十二-2): pending items enter pendingDecisions by
  // decidedAt:null && materialReadyAt!=null alone. receiptRecord:"missing"
  // restricts only the escalation-receipt fact (escalation nUnknown); it
  // never hides a pending decision. Unattributed lead rows list pending too.
  const pending = ds
    .filter((d) => d.decidedAt === null && d.materialReadyAt !== null)
    .map((d) => ({ decisionId: d.decisionId, waiting_at_asOf_minutes: minutes(d.materialReadyAt, asOf), needs: d.needs }))
    .sort((x, y) => (x.decisionId < y.decisionId ? -1 : x.decisionId > y.decisionId ? 1 : 0));
  const batchAdj = adjIn.filter((a) => a.batchId === batch.batchId);
  const { kept: keptAdj, excluded: dupAdj } = dedupeAdjudications(batchAdj);
  const adjudicated = srt([...new Set(keptAdj.map((a) => a.taskId))]);
  const pc = pricedCounts(batchRuns.filter((r) => r.usage));
  const base = {
    batchId: batch.batchId,
    leadId: attributed ? batch.leadId : null,
    nBatchTasks: batchTasks.length,
    metrics: [],
  };
  const unattributed = (num) => fact(null, 'unknown',
    `lead takeover identity/time not verifiable for ${batch.batchId}; not attributed to the current lead (${num} samples in batch excluded as lead_unattributed)`,
    null, null, 0, 0, 0,
    [{ reason: 'lead_unattributed', refs: srt(batchTasks) }], [], [], [], false);

  if (!attributed) {
    for (const id of ['batch_rework_rate', 'decision_latency_median', 'estimate_abs_deviation_median', 'estimate_signed_deviation_median', 'escalation_latency_median']) {
      base.metrics.push({ metricId: id, unit: id.includes('latency') ? 'minutes' : 'ratio', ...unattributed(batchTasks.length) });
    }
    base.pendingDecisions = pending;
    base.modelFitReviews = [];
    base.coverage = {
      tasksObserved: batchTasks.length,
      attemptsObserved: batchRuns.length,
      adjudicated: adjudicated.length,
      priced: pc.priced,
      pricedCurrencyCounts: pc.pricedCurrencyCounts,
      ledgerInvalid: 0,
      windowsChecked: true,
    };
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
    unkActual.map((b) => b.taskId),
    srt(refs), srt(usable.map((b) => b.taskId)), false);
  const budgetRefs = (b) => `E-budget-${b.taskId}`;

  // ---- batch rework rate (dedupe adjudications cross-tree within batch) ----
  const sendbacks = ev.reworkEvents.filter((e) => e.kind === 'audit_sendback' && adjudicated.includes(e.taskId)
    && runsIn.some((r) => r.taskId === e.taskId && r.batchId === batch.batchId));
  const reworkTasks = srt([...new Set(sendbacks.map((e) => e.taskId))]);
  const dN = adjudicated.length;
  const reworkUnknown = batchTasks.filter((t) => !adjudicated.includes(t));

  // ---- decision latency ----
  const latencies = ds.filter((d) => d.materialReadyAt !== null && d.decidedAt !== null && d.decider !== null)
    .map((d) => ({ id: d.decisionId, m: minutes(d.materialReadyAt, d.decidedAt) }));
  const esc = ds.filter((d) => d.escalatedAt !== null && d.decidedAt !== null)
    .map((d) => ({ id: d.decisionId, m: minutes(d.escalatedAt, d.decidedAt) }));
  // §六/§十二-2: unknown for decision latency = missing material-ready time
  // (DEC-4); pending items are excluded from the median but remain visible
  // in pendingDecisions, they are NOT hidden by receiptRecord:"missing".
  const dUnknown = ds.filter((d) => d.materialReadyAt === null);
  // escalation: 缺接收记录 (receiptRecord:"missing") -> nUnknown, never "已升级"
  const escUnknown = ds.filter((d) => d.receiptRecord === 'missing');

  const medLat = latencies.length === 0 ? null : median(latencies.map((x) => x.m));
  const medEsc = esc.length === 0 ? null : median(esc.map((x) => x.m));

  base.metrics = [
    { metricId: 'batch_rework_rate', unit: 'ratio', ...fact(
      dN === 0 ? null : r4(reworkTasks.length / dN), dN === 0 ? 'unknown' : 'known',
      dN === 0 ? 'no adjudicated task in batch' : null,
      reworkTasks.length, dN, dN, dN, reworkUnknown.length,
      [{ reason: 'cross_tree_duplicate', refs: dupAdj.map((a) => a.adjudicationId) }].filter((e) => e.refs.length > 0),
      reworkUnknown,
      srt(keptAdj.map((a) => `E-adj-${a.adjudicationId}`).concat(sendbacks.map((e) => `E-rw-${e.eventId}`))),
      reworkTasks, false) },
    { metricId: 'decision_latency_median', unit: 'minutes', ...fact(
      medLat, latencies.length === 0 ? 'unknown' : 'known',
      latencies.length === 0 ? 'no pair with verifiable material-ready and decision time' : `median over ${latencies.length} decided items; open items are listed separately, not averaged in`,
      null, null, latencies.length, latencies.length + dUnknown.length, dUnknown.length,
      [{ reason: 'still_pending_at_asOf', refs: pending.map((p) => p.decisionId) }].filter((e) => e.refs.length > 0),
      dUnknown.map((d) => d.decisionId),
      srt(latencies.map((x) => `E-decision-${x.id}`).concat(dUnknown.map((x) => `E-decision-${x.decisionId}`))),
      srt(latencies.map((x) => x.id)), false) },
    { metricId: 'escalation_latency_median', unit: 'minutes', ...fact(
      medEsc, esc.length === 0 ? 'unknown' : 'known',
      esc.length === 0 ? 'no verified escalation receipt' : `median over ${esc.length} escalated items (transfer-received -> decision; user wait listed separately)`,
      null, null, esc.length, esc.length + escUnknown.length, escUnknown.length, [],
      escUnknown.map((d) => d.decisionId),
      srt(esc.map((x) => `E-decision-${x.id}`).concat(escUnknown.map((d) => `E-decision-${d.decisionId}`))), srt(esc.map((x) => x.id)), false) },
    { metricId: 'estimate_abs_deviation_median', unit: 'ratio', ...mkDev('estimate_abs_deviation_median', medA, usable.map(budgetRefs)) },
    { metricId: 'estimate_signed_deviation_median', unit: 'ratio', ...mkDev('estimate_signed_deviation_median', medS, usable.map(budgetRefs)) },
  ];
  base.pendingDecisions = pending;
  base.modelFitReviews = ev.modelFitReviews.filter((f) => f.batchId === batch.batchId)
    .sort((x, y) => (x.fitId < y.fitId ? -1 : x.fitId > y.fitId ? 1 : 0))
    .map((f) => ({
      fitId: f.fitId,
      taskId: f.taskId,
      fit: f.independentlyReviewed ? f.fit : 'unknown',
      // Contract §六 fixed projection (erratum §十二-3).
      requiresPreDispatchConstraints: Array.isArray(f.preDispatchConstraints) && f.preDispatchConstraints.length > 0,
      independentlyReviewed: f.independentlyReviewed === true,
      excludedByReason: f.independentlyReviewed ? null : 'self_report_only',
      evidenceIds: [`E-fit-${f.fitId}`],
    }));
  base.coverage = {
    tasksObserved: batchTasks.length,
    attemptsObserved: batchRuns.length,
    adjudicated: adjudicated.length,
    priced: pc.priced,
    pricedCurrencyCounts: pc.pricedCurrencyCounts,
    ledgerInvalid: 0,
    windowsChecked: true,
  };
  return base;
}

// ---- assemble ----
// Contract §三: modelCards are ordered by the card key
// role|agent|requestedModel|effort lexicographically (NOT by cardId), so the
// auto card sorts before synth-a within the same role/agent/effort.
const modelCards = ev.declaredIdentities
  .map((c) => buildCardMetrics(c.cardId))
  .sort((a, b) => {
    const ka = identityKey(a.identity);
    const kb = identityKey(b.identity);
    return ka < kb ? -1 : ka > kb ? 1 : (a.cardId < b.cardId ? -1 : a.cardId > b.cardId ? 1 : 0);
  });

const currencySet = new Set(modelCards.flatMap((c) => c.cost.map((e) => e.currency)));

const leadBatches = ev.batches.map(buildLeadRow)
  .sort((a, b) => (a.batchId < b.batchId ? -1 : 1));

// Contract §八 (erratum §十二-4): every evidence entry carries projectId;
// adjudication/run/run_observation entries carry worktreeId (null for kinds
// whose source record has no tree). Both sides of a cross-tree duplicate
// keep their own worktreeId so the dedup rule is independently checkable.
const runWt = new Map(ev.agentRuns.map((r) => [r.runId, r.worktreeId ?? null]));
const evidence = [];
for (const r of ev.agentRuns) evidence.push({ id: `E-run-${r.runId}`, projectId, worktreeId: r.worktreeId ?? null, kind: 'agent_run', locator: `events.json#agentRuns/${r.runId}`, runId: r.runId, attempt: r.attempt });
for (const a of ev.adjudications) evidence.push({ id: `E-adj-${a.adjudicationId}`, projectId, worktreeId: a.worktreeId ?? null, kind: 'adjudication', locator: `events.json#adjudications/${a.adjudicationId}`, docId: a.sourceBlob });
for (const f of ev.findings) evidence.push({ id: `E-finding-${f.findingId}`, projectId, worktreeId: null, kind: 'finding', locator: `events.json#findings/${f.findingId}`, revision: f.againstCommit });
for (const m of ev.missedFindings) evidence.push({ id: `E-miss-${m.missId}`, projectId, worktreeId: null, kind: 'missed_finding', locator: `events.json#missedFindings/${m.missId}` });
for (const e of ev.reworkEvents) evidence.push({ id: `E-rw-${e.eventId}`, projectId, worktreeId: null, kind: 'rework_event', locator: `events.json#reworkEvents/${e.eventId}` });
for (const b of ev.budgets) evidence.push({ id: `E-budget-${b.taskId}`, projectId, worktreeId: null, kind: 'budget', locator: `events.json#budgets/${b.taskId}` });
for (const d of ev.decisions) evidence.push({ id: `E-decision-${d.decisionId}`, projectId, worktreeId: null, kind: 'decision', locator: `events.json#decisions/${d.decisionId}` });
for (const o of ev.runObservations) evidence.push({ id: `E-obs-${o.obsId}`, projectId, worktreeId: runWt.get(o.runId) ?? null, kind: 'run_observation', locator: `events.json#runObservations/${o.obsId}`, runId: o.runId, attempt: o.attempt });
for (const f of ev.modelFitReviews) evidence.push({ id: `E-fit-${f.fitId}`, projectId, worktreeId: null, kind: 'model_fit_review', locator: `events.json#modelFitReviews/${f.fitId}` });
evidence.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

// Contract §三 (erratum §十二-7): every diagnostics entry carries projectId.
// cross_tree_duplicate is DERIVED from the input (global adjudication dedup),
// never hardcoded (F8).
const globalDup = dedupeAdjudications(adjIn).excluded.map((a) => a.adjudicationId);
const diagnostics = [];
if (runsOut.length + adjOut.length > 0) diagnostics.push({ projectId, reason: 'out_of_window', count: runsOut.length + adjOut.length, refs: srt(runsOut.map((r) => r.runId).concat(adjOut.map((a) => a.adjudicationId))) });
if (globalDup.length > 0) diagnostics.push({ projectId, reason: 'cross_tree_duplicate', count: globalDup.length, refs: srt(globalDup) });
if (currencySet.size > 1) diagnostics.push({ projectId, reason: 'multi_currency_not_aggregated', count: currencySet.size, refs: srt([...currencySet]) });
diagnostics.sort((a, b) => (a.reason < b.reason ? -1 : 1));

const snapshotId = createHash('sha256').update(raw).digest('hex').slice(0, 16);

const allTasks = srt([...new Set(runsIn.map((r) => r.taskId))]);
const projectPc = pricedCounts(runsIn.filter((r) => r.usage));
const out = {
  schema: 'scorecard.v1',
  asOf,
  snapshotId,
  projects: [{
    projectId,
    name: ev.project.name,
    worktrees: ev.project.worktrees,
    window: { from, to },
    metricPolicyVersion: ev.config.metricPolicyVersion,
    modelCards,
    leadBatches,
    coverage: {
      tasksObserved: allTasks.length,
      attemptsObserved: runsIn.length,
      adjudicated: srt([...new Set(dedupeAdjudications(adjIn).kept.map((a) => a.taskId))]).length,
      priced: projectPc.priced,
      pricedCurrencyCounts: projectPc.pricedCurrencyCounts,
      ledgerInvalid: 0,
      windowsChecked: true,
    },
  }],
  evidence,
  diagnostics,
  nextCursor: null,
};

// ---- consistency self-check (contract §四 invariant; fails loudly) ----
{
  const problems = [];
  const check = (m, where) => {
    if (!Array.isArray(m.unknownSampleRefs) || m.unknownSampleRefs.length !== m.nUnknown) {
      problems.push(`${where}: nUnknown=${m.nUnknown} but unknownSampleRefs has ${Array.isArray(m.unknownSampleRefs) ? m.unknownSampleRefs.length : 'no'} entries`);
    }
    for (const e of m.excludedByReason ?? []) {
      if (UNKNOWN_CLASS_REASONS.has(e.reason)) problems.push(`${where}: unknown-class reason "${e.reason}" must not appear in excludedByReason`);
    }
  };
  for (const c of modelCards) {
    c.metrics.forEach((m) => check(m, `card ${c.cardId} metric ${m.metricId}`));
    c.cost.forEach((m) => check(m, `card ${c.cardId} cost ${m.currency}`));
  }
  for (const b of leadBatches) b.metrics.forEach((m) => check(m, `batch ${b.batchId} metric ${m.metricId}`));
  if (problems.length > 0) {
    process.stderr.write(`recompute self-check failed:\n  ${problems.join('\n  ')}\n`);
    process.exit(1);
  }
}

process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
