// Audit replay of the builder module at the D2 snapshot (independent of its test file).
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const ROOT = process.argv[2] ?? "/tmp/pf-obs-b1l-aud/d2"; // pass a D2-snapshot checkout path
const { parseLeadFacts, projectLeadBatches, buildLeadEvidence, ScorecardLeadInputError } =
  await import(ROOT + '/src/core/scorecard-lead.ts');
const ev = JSON.parse(readFileSync(ROOT + '/tests/fixtures/scorecard/events.json', 'utf8'));
const expected = JSON.parse(readFileSync(ROOT + '/tests/fixtures/scorecard/expected.json', 'utf8'));
const GOLD = expected.projects[0].leadBatches;
const out = [];

// 1. byte + deep identity at fixed asOf
const facts = parseLeadFacts(structuredClone(ev));
const rows = projectLeadBatches(facts);
assert.deepStrictEqual(rows, GOLD);
assert.equal(JSON.stringify(rows), JSON.stringify(GOLD));
out.push('byte+deep identity: OK (' + rows.length + ' rows)');

// 2. double-run stability + input immutability
const snap = JSON.stringify(ev);
const r2 = projectLeadBatches(parseLeadFacts(structuredClone(ev)));
assert.equal(JSON.stringify(rows), JSON.stringify(r2));
assert.equal(JSON.stringify(ev), snap);
out.push('double-run byte-identical, input unmutated: OK');

// 3. asOf honored (shift +1h -> waiting +60, medians unchanged)
const ev2 = structuredClone(ev); ev2.config.asOf = '2026-12-04T01:00:00Z';
const shifted = projectLeadBatches(parseLeadFacts(ev2));
assert.deepEqual(shifted.map((r) => r.pendingDecisions[0]?.waiting_at_asOf_minutes), [12480, 9540, 8100]);
for (let i = 0; i < 3; i++) for (const m of shifted[i].metrics) {
  const g = rows[i].metrics.find((x) => x.metricId === m.metricId);
  assert.equal(m.value, g.value);
}
out.push('asOf +1h: waiting 12480/9540/8100, all metric values unchanged: OK');

// 4. evidence set vs frozen gold entries
const produced = buildLeadEvidence(facts, rows);
const goldById = new Map(expected.evidence.map((e) => [e.id, e]));
assert.equal(produced.length, 55);
const kinds = {};
for (const e of produced) {
  assert.ok(goldById.has(e.id), 'not in gold: ' + e.id);
  assert.deepStrictEqual(e, goldById.get(e.id), 'shape differs from gold: ' + e.id);
  assert.equal(e.projectId, 'proj-demo-alpha');
  kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
}
// every evidenceId referenced by gold lead rows resolves; both DUP sides keep their own worktreeId
for (const row of GOLD) for (const m of row.metrics) for (const id of m.evidenceIds) assert.ok(produced.some((e) => e.id === id), 'unresolved ' + id);
assert.equal(produced.find((e) => e.id === 'E-adj-ADJ-B07-1').worktreeId, 'wt-w1');
assert.equal(produced.find((e) => e.id === 'E-adj-ADJ-B07-1DUP').worktreeId, 'wt-w2');
out.push('evidence: 55 entries, each deep-equal to gold entry; kinds=' + JSON.stringify(kinds));

// 5. drill expansion of excluded/unknown samples (lead-side kinds)
const byId = new Map(produced.map((e) => [e.id, e]));
for (const id of ['E-adj-ADJ-B07-1DUP', 'E-budget-T-B12', 'E-budget-T-B06', 'E-decision-DEC-3', 'E-decision-DEC-6', 'E-decision-DEC-7', 'E-decision-DEC-4']) assert.ok(byId.has(id), 'drill missing ' + id);
// rework unknown samples drill via agent_run entries on the gold (envelope side)
for (const t of ['T-B04', 'T-B05', 'T-B09', 'T-B11', 'T-P05']) {
  const runIds = ev.agentRuns.filter((r) => r.taskId === t).map((r) => r.runId);
  const has = runIds.some((rid) => expected.evidence.some((e) => e.id === 'E-run-' + rid));
  assert.ok(has, 'no gold agent_run evidence for ' + t);
}
out.push('drill chain: lead-side exclusions/unknowns expand; rework unknowns have gold E-run-* entries (envelope side)');

// 6. negative inputs: typed errors naming the field, never silent zero-fill
const neg = (mut, re) => {
  const bad = structuredClone(ev); mut(bad);
  try { parseLeadFacts(bad); } catch (e) {
    assert.ok(e instanceof ScorecardLeadInputError, 'wrong error type: ' + e.name);
    assert.ok(re.test(e.message), 'message lacks field: ' + e.message);
    assert.ok(typeof e.path === 'string' && e.path.length > 0);
    return e.name + ': ' + e.message;
  }
  throw new Error('negative case did not throw');
};
out.push(neg((b) => { b.config.asOf = null; }, /asOf/));
out.push(neg((b) => { b.batches.push({ batchId: 'OB-2S-ALPHA', leadId: 'L-1', leadAttributionVerifiable: true }); }, /batchId/));
out.push(neg((b) => { b.budgets.push(structuredClone(b.budgets[0])); }, /duplicate budget taskId/));
out.push(neg((b) => { b.modelFitReviews[0].fit = 'probably_fit'; }, /fit\|not_fit\|unknown/));
out.push(neg((b) => { b.decisions = [{ decisionId: 'D' }]; }, /decisions/));
// unresolved evidence reference must throw, not skip
{
  const f2 = parseLeadFacts(structuredClone(ev));
  f2.adjudications = f2.adjudications.filter((a) => a.adjudicationId !== 'ADJ-B01-1');
  const rows2 = projectLeadBatches(f2);
  // removing the adjudication changes refs; force an unresolved ref instead:
  const f3 = parseLeadFacts(structuredClone(ev));
  const rows3 = projectLeadBatches(f3);
  rows3[0].metrics[0].evidenceIds.push('E-adj-NONEXISTENT');
  try { buildLeadEvidence(f3, rows3); throw new Error('did not throw'); }
  catch (e) { assert.ok(e instanceof ScorecardLeadInputError && /unresolved/.test(e.message)); out.push('unresolved evidence ref throws: ' + e.message); }
}
console.log(out.join('\n'));
console.log('MODULE-REPLAY OK');
