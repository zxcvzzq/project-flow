// Independent audit recomputation of scorecard.v1 leadBatches.
// Derived from the frozen contract (PF-OBS-02S-scorecard-v1.md §四/§六/§八/§十二)
// and tests/fixtures/scorecard/README.md — NOT from src/core/scorecard-lead.ts.
// Usage: node independent.mjs <events.json> <expected.json>
// Exit 0 = every semantic field matches the frozen gold; exit 1 = any mismatch.
import { readFileSync } from 'node:fs';

const [evPath, exPath] = process.argv.slice(2);
const ev = JSON.parse(readFileSync(evPath, 'utf8'));
const gold = JSON.parse(readFileSync(exPath, 'utf8')).projects[0].leadBatches;

const { asOf, windowFrom, windowTo } = ev.config;
const inW = (at) => at != null && at >= windowFrom && at < windowTo; // ISO-UTC lexicographic, [from,to)
const mins = (a, b) => (Date.parse(b) - Date.parse(a)) / 60000;
const uniqSorted = (xs) => [...new Set(xs)].sort();
const med = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n === 0 ? null : (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2); };
const r4 = (x) => Math.round(x * 10000) / 10000;

function computeBatch(b) {
  const runs = ev.agentRuns.filter((r) => r.batchId === b.batchId && inW(r.at));
  const tasks = uniqSorted(runs.map((r) => r.taskId));
  const attributed = b.leadAttributionVerifiable === true && b.leadId != null;
  // cross-tree dedup: same (taskId, sourceBlob) counted once, earliest at wins
  const adjRaw = ev.adjudications.filter((a) => a.batchId === b.batchId && inW(a.at));
  const seen = new Map(); const dups = [];
  for (const a of [...adjRaw].sort((x, y) => x.at < y.at ? -1 : x.at > y.at ? 1 : (x.adjudicationId < y.adjudicationId ? -1 : 1))) {
    const k = a.taskId + '|' + a.sourceBlob;
    if (seen.has(k)) dups.push(a.adjudicationId); else seen.set(k, a);
  }
  const kept = [...seen.values()];
  const adjTasks = uniqSorted(kept.map((a) => a.taskId));
  const ds = ev.decisions.filter((d) => d.batchId === b.batchId);
  const pending = ds.filter((d) => d.decidedAt == null && d.materialReadyAt != null)
    .map((d) => ({ decisionId: d.decisionId, waiting_at_asOf_minutes: mins(d.materialReadyAt, asOf), needs: d.needs }))
    .sort((x, y) => x.decisionId < y.decisionId ? -1 : 1);
  const pricedRuns = runs.filter((r) => r.usage && r.usage.priceCredential === true && r.usage.cost && r.usage.cost.amount != null);
  const curCounts = {};
  for (const c of uniqSorted(pricedRuns.map((r) => r.usage.cost.currency))) curCounts[c] = pricedRuns.filter((r) => r.usage.cost.currency === c).length;
  const coverage = { tasksObserved: tasks.length, attemptsObserved: runs.length, adjudicated: adjTasks.length, priced: pricedRuns.length, pricedCurrencyCounts: curCounts, ledgerInvalid: 0, windowsChecked: true };
  const fits = ev.modelFitReviews.filter((f) => f.batchId === b.batchId).sort((x, y) => x.fitId < y.fitId ? -1 : 1)
    .map((f) => ({ fitId: f.fitId, taskId: f.taskId, fit: f.independentlyReviewed === true ? f.fit : 'unknown', requiresPreDispatchConstraints: Array.isArray(f.preDispatchConstraints) && f.preDispatchConstraints.length > 0, independentlyReviewed: f.independentlyReviewed === true, excludedByReason: f.independentlyReviewed === true ? null : 'self_report_only', evidenceIds: ['E-fit-' + f.fitId] }));

  const row = { batchId: b.batchId, leadId: attributed ? b.leadId : null, nBatchTasks: tasks.length, pendingDecisions: pending, modelFitReviews: attributed ? fits : [], coverage };

  if (!attributed) {
    // §六: unattributable -> every metric unknown, batch samples excluded lead_unattributed
    const ids = ['batch_rework_rate', 'decision_latency_median', 'estimate_abs_deviation_median', 'estimate_signed_deviation_median', 'escalation_latency_median']; // gold frozen order
    row.metrics = ids.map((id) => ({ metricId: id, unit: id.includes('latency') ? 'minutes' : 'ratio', value: null, state: 'unknown', numerator: null, denominator: null, nKnown: 0, nEligible: 0, nUnknown: 0, excludedByReason: [{ reason: 'lead_unattributed', count: tasks.length, sampleRefs: tasks }], unknownSampleRefs: [], evidenceIds: [], sampleRefs: [], rankingEligible: false }));
    return row;
  }

  // rework: evidenced sendbacks on adjudicated in-batch tasks only
  const sbTasks = uniqSorted(ev.reworkEvents.filter((e) => e.kind === 'audit_sendback' && adjTasks.includes(e.taskId) && tasks.includes(e.taskId)).map((e) => e.taskId));
  const reworkUnknown = tasks.filter((t) => !adjTasks.includes(t));
  const dN = adjTasks.length;
  const rework = { metricId: 'batch_rework_rate', unit: 'ratio', value: dN === 0 ? null : r4(sbTasks.length / dN), state: dN === 0 ? 'unknown' : 'known', numerator: sbTasks.length, denominator: dN, nKnown: dN, nEligible: dN, nUnknown: reworkUnknown.length, excludedByReason: dups.length ? [{ reason: 'cross_tree_duplicate', count: dups.length, sampleRefs: dups.sort() }] : [], unknownSampleRefs: reworkUnknown, evidenceIds: uniqSorted([...kept.map((a) => 'E-adj-' + a.adjudicationId), ...ev.reworkEvents.filter((e) => e.kind === 'audit_sendback' && adjTasks.includes(e.taskId) && tasks.includes(e.taskId)).map((e) => 'E-rw-' + e.eventId)]), sampleRefs: sbTasks, rankingEligible: false };

  // decision latency
  const decided = ds.filter((d) => d.materialReadyAt != null && d.decidedAt != null && d.decider != null);
  const dUnk = ds.filter((d) => d.materialReadyAt == null);
  const dl = { metricId: 'decision_latency_median', unit: 'minutes', value: med(decided.map((d) => mins(d.materialReadyAt, d.decidedAt))), state: decided.length ? 'known' : 'unknown', numerator: null, denominator: null, nKnown: decided.length, nEligible: decided.length + dUnk.length, nUnknown: dUnk.length, excludedByReason: pending.length ? [{ reason: 'still_pending_at_asOf', count: pending.length, sampleRefs: pending.map((p) => p.decisionId).sort() }] : [], unknownSampleRefs: dUnk.map((d) => d.decisionId).sort(), evidenceIds: uniqSorted([...decided.map((d) => 'E-decision-' + d.decisionId), ...dUnk.map((d) => 'E-decision-' + d.decisionId)]), sampleRefs: decided.map((d) => d.decisionId).sort(), rankingEligible: false };

  // escalation latency: structured escalatedAt->decidedAt only; missing receipt -> unknown
  const esc = ds.filter((d) => d.escalatedAt != null && d.decidedAt != null);
  const escUnk = ds.filter((d) => d.receiptRecord === 'missing');
  const el = { metricId: 'escalation_latency_median', unit: 'minutes', value: med(esc.map((d) => mins(d.escalatedAt, d.decidedAt))), state: esc.length ? 'known' : 'unknown', numerator: null, denominator: null, nKnown: esc.length, nEligible: esc.length + escUnk.length, nUnknown: escUnk.length, excludedByReason: [], unknownSampleRefs: escUnk.map((d) => d.decisionId).sort(), evidenceIds: uniqSorted([...esc.map((d) => 'E-decision-' + d.decisionId), ...escUnk.map((d) => 'E-decision-' + d.decisionId)]), sampleRefs: esc.map((d) => d.decisionId).sort(), rankingEligible: false };

  // estimate deviations: same-scope pairs, planned>0, verifiable actual
  const bs = ev.budgets.filter((x) => x.batchId === b.batchId);
  const usable = bs.filter((x) => x.plannedMinutes > 0 && x.actualMinutes != null);
  const exclP = bs.filter((x) => x.plannedMinutes <= 0).map((x) => x.taskId).sort();
  const unkA = bs.filter((x) => x.plannedMinutes > 0 && x.actualMinutes == null).map((x) => x.taskId).sort();
  const scopes = new Set(usable.map((x) => x.measurementScope ?? '__none__'));
  const multi = scopes.size >= 2;
  const pairs = multi ? [] : usable;
  const signed = pairs.map((x) => (x.actualMinutes - x.plannedMinutes) / x.plannedMinutes);
  const mkDev = (id, val) => ({ metricId: id, unit: 'ratio', value: pairs.length ? r4(val) : null, state: (multi || pairs.length === 0) ? 'unknown' : 'known', numerator: null, denominator: null, nKnown: multi ? 0 : pairs.length, nEligible: multi ? 0 : pairs.length, nUnknown: unkA.length, excludedByReason: [...(exclP.length ? [{ reason: 'planned_not_positive', count: exclP.length, sampleRefs: exclP }] : []), ...(multi ? [{ reason: 'multi_scope_not_comparable', count: usable.length, sampleRefs: usable.map((x) => x.taskId).sort() }] : [])], unknownSampleRefs: unkA, evidenceIds: pairs.map((x) => 'E-budget-' + x.taskId).sort(), sampleRefs: pairs.map((x) => x.taskId).sort(), rankingEligible: false });
  const abs = mkDev('estimate_abs_deviation_median', med(signed.map(Math.abs)));
  const sig = mkDev('estimate_signed_deviation_median', med(signed));

  row.metrics = [rework, dl, el, abs, sig]; // gold frozen order for attributed rows
  return row;
}

const mine = ev.batches.map(computeBatch).sort((a, b) => a.batchId < b.batchId ? -1 : a.batchId > b.batchId ? 1 : ((a.leadId ?? '') < (b.leadId ?? '') ? -1 : 1));

// ---- comparison against the frozen gold ----
const problems = [];
const note = (s) => problems.push(s);
if (mine.length !== gold.length) note(`row count ${mine.length} != gold ${gold.length}`);
const reasonChecks = [];
for (let i = 0; i < Math.min(mine.length, gold.length); i++) {
  const m = mine[i], g = gold[i];
  for (const k of ['batchId', 'leadId', 'nBatchTasks']) if (JSON.stringify(m[k]) !== JSON.stringify(g[k])) note(`row${i}.${k}: ${JSON.stringify(m[k])} != ${JSON.stringify(g[k])}`);
  if (JSON.stringify(m.pendingDecisions) !== JSON.stringify(g.pendingDecisions)) note(`row${i}.pendingDecisions mismatch: ${JSON.stringify(m.pendingDecisions)} vs ${JSON.stringify(g.pendingDecisions)}`);
  if (JSON.stringify(m.modelFitReviews) !== JSON.stringify(g.modelFitReviews)) note(`row${i}.modelFitReviews mismatch`);
  if (JSON.stringify(m.coverage) !== JSON.stringify(g.coverage)) note(`row${i}.coverage mismatch: ${JSON.stringify(m.coverage)} vs ${JSON.stringify(g.coverage)}`);
  if (m.metrics.length !== g.metrics.length) note(`row${i} metric count mismatch`);
  if (JSON.stringify(m.metrics.map((x) => x.metricId)) !== JSON.stringify(g.metrics.map((x) => x.metricId))) note(`row${i} metric order mismatch`);
  for (let j = 0; j < Math.min(m.metrics.length, g.metrics.length); j++) {
    const mm = m.metrics[j], gg = g.metrics[j];
    for (const k of Object.keys(mm)) {
      if (JSON.stringify(mm[k]) !== JSON.stringify(gg[k])) note(`row${i}/${mm.metricId}.${k}: mine=${JSON.stringify(mm[k])} gold=${JSON.stringify(gg[k])}`);
    }
    // reason is free text frozen by the gold, not derivable from the contract:
    // check semantic consistency (embedded counts) instead of exact wording.
    const gr = gg.reason ?? '';
    if (gg.state === 'unknown' && gg.excludedByReason.some((e) => e.reason === 'lead_unattributed')) {
      if (!gr.includes(g.batchId) || !gr.includes(String(g.nBatchTasks))) note(`row${i}/${mm.metricId} unattributed reason lacks batchId/count`);
      reasonChecks.push(`${g.batchId}/${mm.metricId}: reason names batch + ${g.nBatchTasks} samples OK`);
    } else if (/median over (\d+)/.test(gr)) {
      const n = Number(gr.match(/median over (\d+)/)[1]);
      if (n !== gg.nKnown) note(`row${i}/${mm.metricId} reason says ${n} but nKnown=${gg.nKnown}`);
      reasonChecks.push(`${g.batchId}/${mm.metricId}: "median over ${n}" == nKnown OK`);
    }
    // §四 invariants on the gold itself
    if (gg.unknownSampleRefs.length !== gg.nUnknown) note(`GOLD row${i}/${mm.metricId}: unknownSampleRefs.length != nUnknown`);
    for (const e of gg.excludedByReason) if (['running', 'no_price_credential'].includes(e.reason)) note(`GOLD row${i}/${mm.metricId}: unknown-class reason in excludedByReason`);
    if ((gg.state === 'unknown' || gg.state === 'conflict') && gg.value !== null) note(`GOLD row${i}/${mm.metricId}: unknown/conflict with non-null value`);
  }
}
console.log(JSON.stringify({ ok: problems.length === 0, rows: mine.length, semanticMismatches: problems, reasonConsistency: reasonChecks }, null, 2));
process.exit(problems.length === 0 ? 0 : 1);
