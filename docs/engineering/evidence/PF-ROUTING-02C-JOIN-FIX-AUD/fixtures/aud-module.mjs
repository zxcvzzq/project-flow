// Independent audit MODULE probe (PF-ROUTING-02C-JOIN-FIX-AUD). Self-built fixtures,
// imports the real src modules read-only. Covers A2 legacy fallback / orphan,
// A3 tie/unprovable/different-triple, A4 revoke/mixed-supersedes/non-lead.
import { buildAttributionFacts, mapFeedbackFact } from '/Applications/My_everything/dsh/project-flow-routing-02c-join-fix-aud/src/core/routing-attribution.ts';
import { computeRoutingPolicyV1 } from '/Applications/My_everything/dsh/project-flow-routing-02c-join-fix-aud/src/core/routing-policy-v1.ts';

const DAY = 86400000;
const NOW = Date.parse('2026-12-04T00:00:00.000Z');
const iso = (d) => new Date(NOW - d * DAY).toISOString();
let fails = 0;
const check = (name, cond, detail) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? ' :: ' + detail : '')); if (!cond) fails++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const identities = {
  pa: { agent: 'aud-agent', modelName: 'aud-model', effort: 'high' },
  pb: { agent: 'aud-agent', modelName: 'aud-model', effort: 'high' },
  solo: { agent: 'aud-agent', modelName: 'other-model', effort: null },
};
const runFact = (runId, taskId, alias, extra = {}) => ({
  runId, attempt: 1, taskId, role: 'builder', profile: 'builder', model: alias,
  agent: identities[alias].agent, modelName: identities[alias].modelName,
  ...(identities[alias].effort !== null ? { effort: identities[alias].effort } : {}),
  at: iso(3), exitCode: 0, failure: 'none', signal: '', delivered: true, ok: true, ...extra,
});
const factsFor = (runs, feedback, current = 'current') => buildAttributionFacts({
  identities, runs, feedback,
  scope: { project: 'aud-proj', role: 'builder', profile: 'builder', currentTaskId: current, candidates: ['pa', 'pb', 'solo'], mode: 'adaptive', nowIso: iso(0) },
});
const samplesOf = (facts, alias) => computeRoutingPolicyV1(facts, 'live', 'current').candidates.find((c) => c.alias === alias).samples;
const verdict = (runId, eventId, outcome, ageDays, extra = {}) => ({ runId, eventId, kind: 'verdict', attempt: 1, outcome, by: 'lead', state: 'confirmed', adjudicatedAt: iso(ageDays), ...extra });

// === A2: legacy record WITHOUT attempt falls back to latest ledger attempt and scores ===
{
  const runs = [runFact('r1', 'T1', 'pa', { attempt: 1 }), runFact('r1', 'T1', 'pa', { attempt: 2, at: iso(2) })];
  const legacy = { runId: 'r1', eventId: 'EV-LEG', kind: 'verdict', outcome: 'accepted', by: 'lead', state: 'confirmed', adjudicatedAt: iso(1) }; // no attempt
  const built = factsFor(runs, [legacy]);
  check('A2 legacy no-attempt scores +4', eq(samplesOf(built.facts, 'pa').T1, [1, 4, 0, 5, 5]), JSON.stringify(samplesOf(built.facts, 'pa').T1));
  check('A2 legacy no orphan diagnostic', !built.diagnostics.some((d) => /orphan/.test(d)), JSON.stringify(built.diagnostics));
}
// === A2: explicit missing attempt is orphaned, not re-bound ===
{
  const runs = [runFact('r1', 'T1', 'pa', { attempt: 1 }), runFact('r1', 'T1', 'pa', { attempt: 2, at: iso(2) })];
  const dead = { runId: 'r1', eventId: 'EV-DEAD', kind: 'verdict', attempt: 99, outcome: 'accepted', by: 'lead', state: 'confirmed', adjudicatedAt: iso(0.5) };
  const built = factsFor(runs, [dead]);
  check('A2 explicit miss named orphan_feedback_attempt', built.diagnostics.some((d) => d === 'orphan_feedback_attempt:EV-DEAD:99'), JSON.stringify(built.diagnostics));
  check('A2 explicit miss not scored (Q=0)', eq(samplesOf(built.facts, 'pa').T1, [1, 0, 0, 1, 1]), JSON.stringify(samplesOf(built.facts, 'pa').T1));
}
// === A2: unknown runId still named orphan_feedback (CE-2 unchanged) ===
{
  const runs = [runFact('r1', 'T1', 'pa')];
  const orphan = { runId: 'r-nope', eventId: 'EV-ORPH', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'lead', state: 'confirmed', adjudicatedAt: iso(1) };
  const built = factsFor(runs, [orphan]);
  check('A2 unknown runId named orphan_feedback', built.diagnostics.some((d) => d.startsWith('orphan_feedback:')), JSON.stringify(built.diagnostics));
}
// === A3: cross-alias tie -> one named conflict covering both aliases ===
{
  const runs = [runFact('r1', 'T1', 'pa'), runFact('r2', 'T1', 'pb')];
  const fb = [verdict('r1', 'EV-T1', 'accepted', 2), verdict('r2', 'EV-T2', 'changesRequested', 2)];
  const built = factsFor(runs, fb);
  check('A3 cross-alias tie one conflict', built.diagnostics.some((d) => /verdict_conflict:T1\/pa,pb\/1:EV-T1,EV-T2/.test(d)), JSON.stringify(built.diagnostics));
  check('A3 cross-alias tie neither applies', eq(samplesOf(built.facts, 'pa').T1, [1, 0, 0, 1, 1]), JSON.stringify(samplesOf(built.facts, 'pa').T1));
}
// === A3: cross-alias unprovable time -> named unknown ===
{
  const runs = [runFact('r1', 'T1', 'pa'), runFact('r2', 'T1', 'pb')];
  const fb = [
    { runId: 'r1', eventId: 'EV-U1', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'lead', state: 'confirmed' },
    { runId: 'r2', eventId: 'EV-U2', kind: 'verdict', attempt: 1, outcome: 'changesRequested', by: 'lead', state: 'confirmed' },
  ];
  const built = factsFor(runs, fb);
  check('A3 cross-alias unprovable named unknown', built.diagnostics.some((d) => /verdict_unknown_time:T1\/pa,pb\/1:EV-U1,EV-U2/.test(d)), JSON.stringify(built.diagnostics));
  check('A3 unprovable neither applies', eq(samplesOf(built.facts, 'pa').T1, [1, 0, 0, 1, 1]), '');
}
// === A3: same-alias conflict keeps single-alias key format ===
{
  const runs = [runFact('r1', 'T1', 'pa')];
  const fb = [verdict('r1', 'EV-A', 'accepted', 2), verdict('r1', 'EV-B', 'changesRequested', 2)];
  const built = factsFor(runs, fb);
  check('A3 same-alias key format', built.diagnostics.some((d) => /verdict_conflict:T1\/pa\/1:EV-A,EV-B/.test(d)), JSON.stringify(built.diagnostics));
}
// === A3: different triple on same task does NOT join the dup group ===
{
  const runs = [runFact('r1', 'T1', 'pa'), runFact('r9', 'T1', 'solo')];
  const fb = [verdict('r1', 'EV-A', 'accepted', 2), verdict('r1', 'EV-B', 'changesRequested', 2)];
  const built = factsFor(runs, fb);
  const conflicts = built.diagnostics.filter((d) => d.startsWith('verdict_conflict'));
  check('A3 different triple stays separate (1 conflict)', conflicts.length === 1, JSON.stringify(conflicts));
  check('A3 solo unaffected by dup conflict', eq(samplesOf(built.facts, 'solo').T1, [1, 0, 0, 1, 1]), JSON.stringify(samplesOf(built.facts, 'solo').T1));
}
// === A4: revoke latest does NOT resurrect older ===
{
  const runs = [runFact('r1', 'T1', 'pa')];
  const fb = [verdict('r1', 'EV-R1', 'accepted', 2), verdict('r1', 'EV-R2', 'changesRequested', 1.5),
    { runId: 'r1', eventId: 'EV-R3', kind: 'revoke', attempt: 1, outcome: 'falsePositive', by: 'lead', state: 'confirmed', adjudicatedAt: iso(1), supersedes: 'EV-R2' }];
  const built = factsFor(runs, fb);
  check('A4 revoke no resurrection', eq(samplesOf(built.facts, 'pa').T1, [1, 0, 0, 1, 1]), JSON.stringify(samplesOf(built.facts, 'pa').T1));
}
// === A4: mixed supersedes group left to frozen replay, remaining sum ===
{
  const runs = [runFact('r1', 'T1', 'pa')];
  const fb = [verdict('r1', 'EV-M1', 'accepted', 3), verdict('r1', 'EV-M2', 'changesRequested', 2, { supersedes: 'EV-M1' }), verdict('r1', 'EV-M3', 'accepted', 1)];
  const built = factsFor(runs, fb);
  check('A4 mixed supersedes no conflict/unknown', !built.diagnostics.some((d) => /conflict|unknown_time/.test(d)), JSON.stringify(built.diagnostics));
  check('A4 mixed supersedes remaining sum Q=0', eq(samplesOf(built.facts, 'pa').T1, [1, 0, 0, 1, 1]), JSON.stringify(samplesOf(built.facts, 'pa').T1));
}
// === A4: non-lead confirmed named at mapping layer, never scored ===
{
  const run = runFact('r1', 'T1', 'pa');
  const third = { runId: 'r1', eventId: 'EV-3P', kind: 'verdict', attempt: 1, outcome: 'accepted', by: 'peer-x', state: 'confirmed', adjudicatedAt: iso(1), evidence: 'ev' };
  const mapped = mapFeedbackFact(third, run);
  check('A4 mapFeedbackFact names non_lead', eq(mapped.diagnostics, ['non_lead_confirmed_excluded:EV-3P']), JSON.stringify(mapped.diagnostics));
  const lead = mapFeedbackFact({ ...third, eventId: 'EV-LD', by: 'lead' }, run);
  check('A4 lead-confirmed stays silent', eq(lead.diagnostics, []), JSON.stringify(lead.diagnostics));
  const built = factsFor([run], [third]);
  check('A4 third-party unscored', eq(samplesOf(built.facts, 'pa').T1, [1, 0, 0, 1, 1]), JSON.stringify(samplesOf(built.facts, 'pa').T1));
}
console.log(fails === 0 ? 'ALL PASS' : ('FAILURES=' + fails));
process.exit(fails === 0 ? 0 : 1);
