/**
 * PF-OBS-01B1-M-AUD independent audit replay (auditor-owned evidence).
 * Read-only against the repository: reads frozen fixtures + the module under
 * audit, writes nothing. Every metric is recomputed from raw events.json with
 * auditor-written logic (no module helpers), then compared to the module
 * output AND to the frozen expected.json.
 *
 * Usage: node audit-replay.mjs [--expected=<path>] [--repo=<root>]
 * Exit 0 = all checks pass; exit 1 = at least one check fails (prints FAIL lines).
 * The --expected flag exists so a tampered gold copy can prove the parity
 * check bites (red), before the frozen gold passes (green).
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const argOf = (name, dflt) => {
  const hit = args.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : dflt;
};
const REPO = argOf('repo', join(HERE, '..', '..', '..', '..'));
const EXPECTED_PATH = argOf('expected', join(REPO, 'tests', 'fixtures', 'scorecard', 'expected.json'));
const EVENTS_PATH = join(REPO, 'tests', 'fixtures', 'scorecard', 'events.json');
const RAW = readFileSync(EVENTS_PATH, 'utf8');
const EV = JSON.parse(RAW);
const EXP = JSON.parse(readFileSync(EXPECTED_PATH, 'utf8'));
const M = await import(pathToFileURL(join(REPO, 'src', 'core', 'scorecard-model.ts')).href);

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); };
const eq = (name, actual, want) => {
  const a = JSON.stringify(actual); const w = JSON.stringify(want);
  if (a === w) { check(name, true); return; }
  let i = 0; while (i < Math.min(a.length, w.length) && a[i] === w[i]) i++;
  const ctx = (x) => x.slice(Math.max(0, i - 60), i + 80);
  check(name, false, `first diff at char ${i}: actual…${ctx(a)}… want…${ctx(w)}… (len ${a.length} vs ${w.length})`);
};
const clone = (x) => JSON.parse(JSON.stringify(x));
const round4 = (x) => Math.round(x * 10000) / 10000;
const srt = (xs) => [...xs].sort();
const W = EV.config;
const inWin = (at) => at >= W.windowFrom && at < W.windowTo;

const proj = M.buildModelCardsFromEvents(EV, { rawText: RAW });
const GOLD = EXP.projects[0].modelCards;
const cardOf = (p, id) => p.modelCards.find((c) => c.cardId === id);
const metOf = (p, id, mid) => cardOf(p, id).metrics.find((m) => m.metricId === mid);

// ---------- A. parity with the frozen expected (values AND key order) ----------
eq('A1 modelCards byte-identical to expected', JSON.stringify(proj.modelCards), JSON.stringify(GOLD));
eq('A2 diagnostics byte-identical to expected', proj.diagnostics, EXP.diagnostics);
eq('A3 snapshotId equals expected', proj.snapshotId, EXP.snapshotId);
eq('A4 snapshotId = sha256(events raw).slice(0,16) [independent]', proj.snapshotId,
  createHash('sha256').update(RAW, 'utf8').digest('hex').slice(0, 16));
eq('A5 window/asOf/metricPolicyVersion echo', [proj.window, proj.asOf, proj.metricPolicyVersion],
  [EXP.projects[0].window, EXP.asOf, EXP.projects[0].metricPolicyVersion]);
eq('A6 seven cards, four roles', [proj.modelCards.length, srt([...new Set(proj.modelCards.map((c) => c.identity.role))])],
  [7, ['auditor', 'builder', 'planner', 'reviewer']]);

// ---------- B. auditor-independent recomputation from raw events ----------
// Own logic; does not call any module helper. Contract §五 + §十二-1.
const runsIn = EV.agentRuns.filter((r) => inWin(r.at));
const adjIn = EV.adjudications.filter((a) => inWin(a.at));
function myCardRuns(id) {
  const d = EV.declaredIdentities.find((x) => x.cardId === id);
  return runsIn.filter((r) => r.role === d.role && r.agent === d.agent && r.modelName === d.requestedModel && r.effort === d.effort);
}
function myDelivery(rs) {
  const tasks = srt([...new Set(rs.map((r) => r.taskId))]);
  const num = []; const den = []; const unk = []; const reas = [];
  for (const t of tasks) {
    const rows = rs.filter((r) => r.taskId === t);
    if (rows.some((r) => r.delivered === true)) { den.push(t); num.push(t); }
    else if (rows.some((r) => r.deliveryFailure != null)) { den.push(t); }
    else if (rows.some((r) => r.reassignedTo != null)) { reas.push(t); }
    else { unk.push(t); } // running OR all-terminal-no-label-no-verdict (§十二-1)
  }
  return { tasks, num, den, unk, reas, value: den.length === 0 ? null : round4(num.length / den.length) };
}
function myFirstPass(rs, del) {
  const scope = del.tasks.filter((t) => !del.reas.includes(t));
  const rows = adjIn.filter((a) => scope.includes(a.taskId));
  const byKey = new Map();
  for (const a of [...rows].sort((x, y) => x.at < y.at ? -1 : x.at > y.at ? 1 : x.adjudicationId < y.adjudicationId ? -1 : 1)) {
    const k = `${a.taskId}|${a.sourceBlob}`;
    if (!byKey.has(k)) byKey.set(k, a);
  }
  const kept = [...byKey.values()];
  const adjTasks = srt([...new Set(kept.map((a) => a.taskId))]);
  const firstAcc = adjTasks.filter((t) => kept.filter((a) => a.taskId === t).sort((x, y) => x.at < y.at ? -1 : 1)[0].verdict === 'ACCEPTED');
  const running = del.tasks.filter((t) => rs.some((r) => r.taskId === t && r.status === 'running'));
  const unk = srt(del.tasks.filter((t) => !adjTasks.includes(t) && !del.reas.includes(t) || running.includes(t)));
  return { adjTasks, firstAcc, unk, dupExcluded: rows.length - kept.length,
    value: adjTasks.length === 0 ? null : round4(firstAcc.length / adjTasks.length) };
}
function myFindings(id) {
  const all = EV.findings.filter((f) => f.attributedCardId === id);
  const seen = new Set(); const kept = [];
  for (const f of [...all].sort((a, b) => a.findingId < b.findingId ? -1 : 1)) {
    if (f.status !== 'confirmed') continue;
    if (seen.has(f.dedupKey)) continue;
    seen.add(f.dedupKey); kept.push(f);
  }
  return { p0: kept.filter((f) => f.severity === 'p0').length, p1: kept.filter((f) => f.severity === 'p1').length, p2: kept.filter((f) => f.severity === 'p2').length };
}
for (const d of EV.declaredIdentities) {
  const id = d.cardId;
  const rs = myCardRuns(id);
  const del = myDelivery(rs);
  const fp = myFirstPass(rs, del);
  const mc = cardOf(proj, id);
  const dm = metOf(proj, id, 'delivery_rate');
  const fm = metOf(proj, id, 'first_pass_rate');
  eq(`B/${id} delivery num/den/value`, [dm.numerator, dm.denominator, dm.value], [del.num.length, del.den.length, del.value]);
  eq(`B/${id} delivery unknown+excluded`, [dm.unknownSampleRefs, dm.excludedByReason],
    [srt(del.unk), del.reas.length ? [{ reason: 'reassigned_quota', count: del.reas.length, sampleRefs: srt(del.reas) }] : []]);
  eq(`B/${id} first_pass num/den/value`, [fm.numerator, fm.denominator, fm.value], [fp.firstAcc.length, fp.adjTasks.length, fp.value]);
  eq(`B/${id} first_pass unknown`, fm.unknownSampleRefs, fp.unk);
  eq(`B/${id} observed tasks/attempts`, [mc.nObservedTasks, mc.nObservedAttempts], [del.tasks.length, rs.length]);
  const rw = EV.reworkEvents.filter((e) => e.cardId === id && inWin(e.at));
  eq(`B/${id} rework_rounds`, metOf(proj, id, 'rework_rounds').value, rw.filter((e) => e.kind === 'audit_sendback').length);
  const to = EV.runObservations.filter((o) => o.type === 'timeout' && rs.some((r) => r.runId === o.runId));
  const tm = metOf(proj, id, 'timeout_rate');
  eq(`B/${id} timeout num/den/value`, [tm.numerator, tm.denominator, tm.value], [to.length, rs.length, rs.length === 0 ? null : round4(to.length / rs.length)]);
  const q = rs.filter((r) => r.failure === 'quota');
  const qm = metOf(proj, id, 'quota_rate');
  eq(`B/${id} quota num/den/value`, [qm.numerator, qm.denominator, qm.value], [q.length, rs.length, rs.length === 0 ? null : round4(q.length / rs.length)]);
  const mf = myFindings(id);
  eq(`B/${id} findings p0/p1/p2`, ['p0', 'p1', 'p2'].map((s) => metOf(proj, id, `confirmed_findings_${s}`).value), [mf.p0, mf.p1, mf.p2]);
  if (d.role === 'auditor' || d.role === 'reviewer') {
    eq(`B/${id} missed_findings`, metOf(proj, id, 'missed_findings').value,
      EV.missedFindings.filter((x) => x.attributedCardId === id && x.status === 'confirmed').length);
  }
  const usages = rs.filter((r) => r.usage != null);
  for (const cur of srt([...new Set(usages.map((r) => r.usage.cost.currency))])) {
    const rows = usages.filter((r) => r.usage.cost.currency === cur);
    const priced = rows.filter((r) => r.usage.priceCredential === true && r.usage.cost.amount !== null);
    const unpriced = rows.filter((r) => !priced.includes(r));
    const ce = mc.cost.find((c) => c.currency === cur);
    eq(`B/${id} cost ${cur}`, [ce.value, ce.state, ce.nKnown, ce.nEligible, ce.nUnknown, ce.unknownSampleRefs],
      [priced.length === 0 ? null : round4(priced.reduce((s, r) => s + r.usage.cost.amount, 0)),
        priced.length === 0 ? 'unknown' : priced.length === rows.length ? 'known' : 'partial',
        priced.length, rows.length, unpriced.length, srt(unpriced.map((r) => r.runId))]);
  }
  eq(`B/${id} rankingEligible`, mc.rankingEligible, del.den.length >= W.rankingMinN);
  const served = srt([...new Set(EV.runObservations.filter((o) => o.type === 'served_model' && rs.some((r) => r.runId === o.runId)).map((o) => o.servedModel))]);
  eq(`B/${id} observedServedModels`, mc.observedServedModels, served);
}
// MC-B1 denominator trace pinned to the auditor's manual reading of events.json:
eq('B/MC-B1 manual trace 9/10', [metOf(proj, 'MC-B1', 'delivery_rate').numerator, metOf(proj, 'MC-B1', 'delivery_rate').denominator,
  metOf(proj, 'MC-B1', 'delivery_rate').sampleRefs, metOf(proj, 'MC-B1', 'delivery_rate').unknownSampleRefs],
  [9, 10, ['T-B01', 'T-B02', 'T-B03', 'T-B05', 'T-B06', 'T-B07', 'T-B08', 'T-B12', 'T-B14'], ['T-B09', 'T-B11']]);

// ---------- C. contract invariants, full scan ----------
{
  let bad = [];
  const METRIC_KEYS = ['metricId', 'unit', 'value', 'state', 'reason', 'numerator', 'denominator', 'nKnown', 'nEligible', 'nUnknown', 'excludedByReason', 'unknownSampleRefs', 'evidenceIds', 'sampleRefs', 'rankingEligible'];
  for (const c of proj.modelCards) {
    for (const e of [...c.metrics, ...c.cost.map((x) => ({ ...x, metricId: `cost:${x.currency}` }))]) {
      const label = `${c.cardId}/${e.metricId}`;
      if (e.unknownSampleRefs.length !== e.nUnknown) bad.push(`${label} refs!=nUnknown`);
      for (const x of e.excludedByReason) {
        if (['running', 'no_price_credential'].includes(x.reason)) bad.push(`${label} unknown-class in excluded`);
        if (x.count !== x.sampleRefs.length) bad.push(`${label} exclusion count mismatch`);
      }
      if ((e.state === 'unknown' || e.state === 'conflict') && (e.value !== null || !e.reason)) bad.push(`${label} unknown/conflict must be null+reason`);
      for (const k of ['unknownSampleRefs', 'evidenceIds', 'sampleRefs']) {
        if (JSON.stringify(e[k]) !== JSON.stringify(srt(e[k]))) bad.push(`${label} ${k} not sorted`);
      }
    }
    for (const m of c.metrics) if (JSON.stringify(Object.keys(m)) !== JSON.stringify(METRIC_KEYS)) bad.push(`${c.cardId}/${m.metricId} key set/order`);
  }
  check('C1 invariant scan (7 cards x metrics+cost)', bad.length === 0, bad.join('; '));
  const totalMetrics = proj.modelCards.reduce((s, c) => s + c.metrics.length, 0);
  const totalCost = proj.modelCards.reduce((s, c) => s + c.cost.length, 0);
  eq('C2 58 metric entries + 2 cost entries', [totalMetrics, totalCost], [58, 2]);
}

// ---------- D. window / ordering / asOf / determinism ----------
{
  const out = proj.diagnostics.find((x) => x.reason === 'out_of_window');
  eq('D1 out_of_window refs', out && out.refs, ['r-b00', 'r-b16']);
  check('D2 at==from inside (T-B14)', metOf(proj, 'MC-B1', 'delivery_rate').sampleRefs.includes('T-B14'));
  let leak = [];
  for (const c of proj.modelCards) for (const m of [...c.metrics, ...c.cost]) {
    for (const k of ['sampleRefs', 'unknownSampleRefs']) if (m[k].some((s) => ['T-B00', 'T-B16', 'r-b00', 'r-b16'].includes(s))) leak.push(`${c.cardId}/${m.metricId}/${k}`);
  }
  check('D3 out-of-window samples never enter cards', leak.length === 0, leak.join(';'));
  const keys = proj.modelCards.map((c) => M.identityKeyOf(c.identity));
  eq('D4 card-key lexicographic order', keys, srt(keys));
  check('D5 auto before synth-a', keys.indexOf('builder|claude|auto|high') < keys.indexOf('builder|claude|synth-a|high'));
  eq('D6 card order equals expected', proj.modelCards.map((c) => c.cardId), GOLD.map((c) => c.cardId));
  const shifted = clone(EV); shifted.config.asOf = '2026-12-05T00:00:00Z';
  const p2 = M.buildModelCardsFromEvents(shifted, { rawText: RAW });
  eq('D7 asOf shift leaves modelCards byte-identical', JSON.stringify(p2.modelCards), JSON.stringify(proj.modelCards));
  eq('D8 same input twice byte-identical', JSON.stringify(M.buildModelCardsFromEvents(clone(EV), { rawText: RAW })), JSON.stringify(proj));
}

// ---------- E. dedup / alias / dual entry / unattributed ----------
{
  const dupRows = EV.adjudications.filter((a) => a.sourceBlob === 'blob-77aa');
  const k1 = M.dedupeAdjudications(dupRows);
  const k2 = M.dedupeAdjudications([...dupRows].reverse());
  eq('E1 blob-77aa keeps ADJ-B07-1@wt-w1 (both input orders)',
    [k1.kept.map((a) => [a.adjudicationId, a.worktreeId]), k2.kept.map((a) => [a.adjudicationId, a.worktreeId]), k1.excluded.map((a) => a.adjudicationId)],
    [[['ADJ-B07-1', 'wt-w1']], [['ADJ-B07-1', 'wt-w1']], ['ADJ-B07-1DUP']]);
  const tie = M.dedupeAdjudications([
    { adjudicationId: 'ZZZ', taskId: 'T-T', sourceBlob: 'b', at: '2026-11-10T00:00:00Z' },
    { adjudicationId: 'AAA', taskId: 'T-T', sourceBlob: 'b', at: '2026-11-10T00:00:00Z' },
  ]);
  eq('E2 same-at tie-break keeps smaller adjudicationId', tie.kept.map((a) => a.adjudicationId), ['AAA']);
  eq('E3 card-level cross_tree_duplicate disclosure', metOf(proj, 'MC-B1', 'first_pass_rate').excludedByReason.find((x) => x.reason === 'cross_tree_duplicate'),
    { reason: 'cross_tree_duplicate', count: 1, sampleRefs: ['ADJ-B07-1DUP'] });
  eq('E4 project diagnostic cross_tree_duplicate', proj.diagnostics.find((x) => x.reason === 'cross_tree_duplicate'),
    { projectId: 'proj-demo-alpha', reason: 'cross_tree_duplicate', count: 1, refs: ['ADJ-B07-1DUP'] });
  const aliased = clone(EV);
  for (const r of aliased.agentRuns) { r.model = 'alias-renamed-aud'; r.profile = 'profile-renamed-aud'; }
  eq('E5 alias/profile rename: cards byte-identical', JSON.stringify(M.buildModelCardsFromEvents(aliased).modelCards), JSON.stringify(GOLD));
  const { facts, config } = M.parseScorecardEvents(EV);
  eq('E6 dual entry byte-identical', JSON.stringify(M.buildModelCards(facts, config, { rawText: RAW })), JSON.stringify(proj));
  const legacy = { runId: 'r-legacy-aud', taskId: 'T-LEGACY-AUD', role: 'builder', model: 'alias-a', profile: 'cc-synth-a-h',
    at: '2026-11-21T09:00:00Z', attempt: 1, exitCode: 0, failure: 'none', durationMs: 1000, delivered: true, ok: true };
  const ev2 = clone(EV); ev2.agentRuns = [...ev2.agentRuns, legacy];
  const p3 = M.buildModelCardsFromEvents(ev2);
  eq('E7 identity-less row: cards unchanged', JSON.stringify(p3.modelCards), JSON.stringify(GOLD));
  eq('E8 identity-less row disclosed as unattributed_identity', p3.diagnostics.find((x) => x.reason === 'unattributed_identity'),
    { projectId: 'proj-demo-alpha', reason: 'unattributed_identity', count: 1, refs: ['r-legacy-aud'] });
}

// ---------- F. evidence-deletion counterexamples (clones only) ----------
{
  const g1 = clone(EV);
  g1.agentRuns = g1.agentRuns.filter((r) => r.taskId !== 'T-B11');
  g1.runObservations = g1.runObservations.filter((o) => o.obsId !== 'OBS-TO1');
  const d1 = metOf(M.buildModelCardsFromEvents(g1), 'MC-B1', 'delivery_rate');
  eq('F1 drop T-B11 attempts+OBS-TO1: unknown shrinks to [T-B09], 9/10 stays', [d1.nUnknown, d1.unknownSampleRefs, d1.numerator, d1.denominator], [1, ['T-B09'], 9, 10]);

  const g2 = clone(EV); g2.adjudications = g2.adjudications.filter((a) => a.sourceBlob !== 'blob-77aa');
  const p2 = M.buildModelCardsFromEvents(g2); const f2 = metOf(p2, 'MC-B1', 'first_pass_rate');
  eq('F2 drop both blob-77aa rows: 4/6=0.6667, T-B07 unknown, dup disclosure gone',
    [f2.numerator, f2.denominator, f2.value, f2.unknownSampleRefs.includes('T-B07'),
      f2.excludedByReason.some((x) => x.reason === 'cross_tree_duplicate'), p2.diagnostics.some((x) => x.reason === 'cross_tree_duplicate')],
    [4, 6, 0.6667, true, false, false]);

  const g3 = clone(EV); g3.adjudications = g3.adjudications.filter((a) => a.adjudicationId !== 'ADJ-B07-1DUP');
  const p3 = M.buildModelCardsFromEvents(g3); const f3 = metOf(p3, 'MC-B1', 'first_pass_rate');
  eq('F3 drop only DUP: 5/7 stays, dup disclosure gone',
    [f3.numerator, f3.denominator, f3.excludedByReason.some((x) => x.reason === 'cross_tree_duplicate'), p3.diagnostics.some((x) => x.reason === 'cross_tree_duplicate')],
    [5, 7, false, false]);

  const g4 = clone(EV); g4.runObservations = g4.runObservations.filter((o) => o.obsId !== 'OBS-TO1');
  const t4 = metOf(M.buildModelCardsFromEvents(g4), 'MC-B1', 'timeout_rate');
  eq('F4 drop OBS-TO1: timeout 0/15=0 (full enumeration), den unchanged', [t4.value, t4.numerator, t4.denominator], [0, 0, 15]);

  const g5 = clone(EV); g5.agentRuns = g5.agentRuns.filter((r) => r.runId !== 'r-b11a2');
  const d5 = metOf(M.buildModelCardsFromEvents(g5), 'MC-B1', 'delivery_rate');
  eq('F5 drop ONLY r-b11a2: still 9/10, nUnknown=2 (dispatch narrative 9/9=1 refuted)', [d5.numerator, d5.denominator, d5.nUnknown, d5.unknownSampleRefs], [9, 10, 2, ['T-B09', 'T-B11']]);

  const g6 = clone(EV); g6.agentRuns.find((r) => r.runId === 'r-b05').usage.priceCredential = false;
  const usd6 = cardOf(M.buildModelCardsFromEvents(g6), 'MC-B1').cost.find((c) => c.currency === 'USD');
  eq('F6 remove r-b05 price credential: USD unknown, value null, reason set, 2 unknown refs',
    [usd6.state, usd6.value, usd6.nUnknown, usd6.unknownSampleRefs, usd6.excludedByReason, typeof usd6.reason === 'string' && usd6.reason.length > 0],
    ['unknown', null, 2, ['r-b05', 'r-b14'], [], true]);

  const g7 = clone(EV);
  const droppedIds = new Set(g7.agentRuns.filter((r) => r.role === 'builder' && r.agent === 'claude' && r.modelName === 'synth-a' && r.effort === 'high').map((r) => r.runId));
  g7.agentRuns = g7.agentRuns.filter((r) => !droppedIds.has(r.runId));
  g7.runObservations = g7.runObservations.filter((o) => !droppedIds.has(o.runId)); // dangling observations are rejected by validation (see G)
  const b17 = cardOf(M.buildModelCardsFromEvents(g7), 'MC-B1');
  const ratiosNull = b17.metrics.filter((m) => m.unit === 'ratio').every((m) => m.value === null && m.reason);
  // findings/rework are attributed by cardId and stay disclosed even with zero runs;
  // run-derived surfaces (observed counts, cost, ratios) must show full-enumeration emptiness.
  check('F7 empty MC-B1: ratios null+reason, zero observed, no cost (full enumeration)',
    ratiosNull && b17.nObservedTasks === 0 && b17.nObservedAttempts === 0 && b17.cost.length === 0
    && metOf(M.buildModelCardsFromEvents(g7), 'MC-B1', 'delivery_rate').denominator === 0);
}

// ---------- G. negative inputs: typed errors, field-named, no stack ----------
{
  const cfg = EV.config;
  const cases = [
    ['null input', null, /must be an object/],
    ['empty object', {}, /config/],
    ['rankingMinN=0', { ...clone(EV), config: { ...cfg, rankingMinN: 0 } }, /rankingMinN/],
    ['windowFrom==windowTo', { ...clone(EV), config: { ...cfg, windowFrom: cfg.windowTo } }, /windowFrom/],
    ['attempt=0', { ...clone(EV), agentRuns: [{ ...EV.agentRuns[0], attempt: 0 }] }, /attempt/],
    ['bad timestamp', { ...clone(EV), agentRuns: [{ ...EV.agentRuns[0], at: 'not-a-date' }] }, /at/],
    ['finding on undeclared card', { ...clone(EV), findings: [{ ...EV.findings[0], attributedCardId: 'MC-NOPE' }] }, /attributedCardId/],
    ['unknown rework kind', { ...clone(EV), reworkEvents: [{ ...EV.reworkEvents[0], kind: 'made_up' }] }, /kind/],
    ['dangling observation', { ...clone(EV), runObservations: [{ ...EV.runObservations[0], runId: 'r-none' }] }, /runId/],
    ['no declared identities', { ...clone(EV), declaredIdentities: [] }, /declaredIdentities/],
  ];
  for (const [label, input, re] of cases) {
    let ok = false; let detail = 'no error thrown';
    try { M.buildModelCardsFromEvents(input); } catch (e) {
      ok = e instanceof M.ScorecardModelError && re.test(e.message) && typeof e.hint === 'string' && e.hint.length > 0 && !/\n\s+at /.test(e.message);
      detail = ok ? '' : `name=${e.name} message=${e.message}`;
    }
    check(`G negative: ${label}`, ok, detail);
  }
}

// ---------- report ----------
let fails = 0;
for (const r of results) {
  if (!r.ok) fails++;
  console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ` :: ${r.detail}` : ''}`);
}
console.log(`SUMMARY: ${results.length - fails}/${results.length} checks passed; expected=${EXPECTED_PATH}`);
process.exit(fails === 0 ? 0 : 1);
