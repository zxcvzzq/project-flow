// Audit-side synthetic replays with independently derived expectations.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const ROOT = process.argv[2] ?? "/tmp/pf-obs-b1l-aud/d2"; // pass a D2-snapshot checkout path
const { parseLeadFacts, projectLeadBatches } = await import(ROOT + '/src/core/scorecard-lead.ts');
const ev = JSON.parse(readFileSync(ROOT + '/tests/fixtures/scorecard/events.json', 'utf8'));
const P = (mut) => { const e = structuredClone(ev); if (mut) mut(e); return projectLeadBatches(parseLeadFacts(e)); };
const M = (row, id) => row.metrics.find((m) => m.metricId === id);
const out = [];

// R1 dedup removal: exclusion disappears, 3/14 unchanged (T-B07 counted once either way)
const r1 = P((e) => { e.adjudications = e.adjudications.filter((a) => a.adjudicationId !== 'ADJ-B07-1DUP'); });
assert.equal(M(r1[0], 'batch_rework_rate').excludedByReason.length, 0);
assert.deepEqual([M(r1[0], 'batch_rework_rate').numerator, M(r1[0], 'batch_rework_rate').denominator], [3, 14]);
out.push('R1 remove-DUP: exclusion gone, 3/14 stable OK');

// R2 GAMMA attribution flip: real values appear, driven only by the verifiable fact
const r2 = P((e) => { const b = e.batches.find((x) => x.batchId === 'OB-2S-GAMMA'); b.leadAttributionVerifiable = true; b.leadId = 'L-9'; });
assert.equal(r2[2].leadId, 'L-9');
assert.deepEqual([M(r2[2], 'batch_rework_rate').numerator, M(r2[2], 'batch_rework_rate').denominator], [0, 3]);
assert.equal(M(r2[2], 'estimate_signed_deviation_median').value, 0.1333); // (51-45)/45 = 0.13333 -> r4
assert.equal(M(r2[2], 'decision_latency_median').state, 'unknown'); // DEC-7 still pending, no decided item
assert.deepEqual(r2[2].pendingDecisions, [{ decisionId: 'DEC-7', waiting_at_asOf_minutes: 8040, needs: 'user' }]);
out.push('R2 GAMMA flip: 0/3, signed 0.1333, pending DEC-7 kept OK');

// R3 cross-batch misattributed sendback: ALPHA numerator unmoved
const r3 = P((e) => { e.reworkEvents.push({ eventId: 'RW-AUD-X', taskId: 'T-D01', cardId: 'MC-B1', kind: 'audit_sendback', at: '2026-11-23T09:00:00Z', linkedAdjudicationId: 'ADJ-D01-1' }); });
assert.deepEqual(M(r3[0], 'batch_rework_rate').sampleRefs, ['T-B02', 'T-B12', 'T-P03']);
// and GAMMA (unattributed) still all-unknown despite the sendback claim
for (const m of r3[2].metrics) assert.equal(m.state, 'unknown');
out.push('R3 cross-batch sendback: ALPHA 3/14 unmoved, GAMMA stays unknown OK');

// R4 unadjudicated sendback claim (free declaration) earns nothing
const r4 = P((e) => { e.reworkEvents.push({ eventId: 'RW-AUD-Y', taskId: 'T-B05', cardId: 'MC-B1', kind: 'audit_sendback', at: '2026-11-25T10:00:00Z' }); });
assert.deepEqual([M(r4[0], 'batch_rework_rate').numerator, M(r4[0], 'batch_rework_rate').denominator], [3, 14]);
out.push('R4 unadjudicated claim: 3/14 unchanged OK');

// R5 FIT-A1 self-report flip: downgraded not deleted, constraints flag kept
const r5 = P((e) => { e.modelFitReviews.find((f) => f.fitId === 'FIT-A1').independentlyReviewed = false; });
assert.deepEqual(r5[0].modelFitReviews[0], { fitId: 'FIT-A1', taskId: 'T-B05', fit: 'unknown', requiresPreDispatchConstraints: true, independentlyReviewed: false, excludedByReason: 'self_report_only', evidenceIds: ['E-fit-FIT-A1'] });
out.push('R5 FIT-A1 flip: unknown + self_report_only, still disclosed OK');

// R6 escalation only from structured fields: adding escalatedAt to DEC-1 -> median 22.5
const r6a = P(); assert.deepEqual(M(r6a[0], 'escalation_latency_median').sampleRefs, ['DEC-2']);
const r6 = P((e) => { e.decisions.find((d) => d.decisionId === 'DEC-1').escalatedAt = '2026-11-20T10:15:00Z'; });
assert.equal(M(r6[0], 'escalation_latency_median').value, 22.5); // {15,30} -> 22.5
out.push('R6 structured escalation: before [DEC-2], after 22.5 OK');

// R7 multi-scope: no mixing, full disclosure, missing-actual stays unknown
const r7 = P((e) => { e.budgets.find((b) => b.taskId === 'T-B03').measurementScope = 'executor_attempt_wall'; });
for (const id of ['estimate_signed_deviation_median', 'estimate_abs_deviation_median']) {
  const m = M(r7[0], id);
  assert.deepEqual([m.value, m.state, m.nKnown], [null, 'unknown', 0]);
  assert.deepEqual(m.excludedByReason.find((x) => x.reason === 'multi_scope_not_comparable').sampleRefs, ['T-B01', 'T-B02', 'T-B03', 'T-B04', 'T-B05', 'T-B14']);
  assert.deepEqual(m.unknownSampleRefs, ['T-B06']);
}
out.push('R7 multi-scope: unknown + multi_scope_not_comparable(6), T-B06 unknown OK');

// R8 handoff shape: same batchId with two verifiable leads -> two rows, null-first ordering
const r8 = P((e) => { e.batches.push({ batchId: 'OB-2S-ALPHA', leadId: 'L-0', leadAttributionVerifiable: true }); });
// duplicate (batchId,leadId) is rejected; a DIFFERENT leadId is a second row
assert.equal(r8.filter((r) => r.batchId === 'OB-2S-ALPHA').length, 2);
out.push('R8 handoff: same batch x two leads -> two distinct rows OK');
console.log(out.join('\n')); console.log('REPLAYS OK');
