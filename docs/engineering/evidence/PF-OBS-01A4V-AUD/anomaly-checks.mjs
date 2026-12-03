#!/usr/bin/env node
// PF-OBS-01A4V-AUD A4: fixture-level assertions for the five anomaly states (auditor-authored, read-only).
import { readFileSync } from 'node:fs';
const f = JSON.parse(readFileSync(new URL('../../plans/PF-OBS-01A4V/fixtures.json', import.meta.url), 'utf8'));
const s = Object.fromEntries(f.scenarios.map((x) => [x.id, x.payload]));
let failures = 0;
const check = (name, actual, ok) => { console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + ' = ' + String(actual).slice(0, 140)); if (!ok) failures += 1; };
const isFact = (x) => x && typeof x === 'object' && 'value' in x && 'state' in x && 'reason' in x && 'evidenceIds' in x;

// 1. known-zero: enumerated 0 is known, coexists with unknown facts (never conflated)
const kz = s['known-zero'].projects[0];
check('known-zero acceptedCount = known 0', JSON.stringify(kz.stages[0].acceptedCount), kz.stages[0].acceptedCount.state === 'known' && kz.stages[0].acceptedCount.value === 0);
check('known-zero blockers = known []', JSON.stringify(kz.blockers), kz.blockers.state === 'known' && Array.isArray(kz.blockers.value) && kz.blockers.value.length === 0);
check('known-zero budget tokensPlanned still unknown (0 vs unknown coexist)', kz.budget.value[0].tokensPlanned.state, kz.budget.value[0].tokensPlanned.state === 'unknown' && kz.budget.value[0].tokensPlanned.value === null);

// 2. unknown: missing evidence => unknown + reason, value null, never 0
const un = s['unknown'].projects[0];
for (const k of ['batches', 'runs', 'budget', 'latestReceipts']) {
  const fact = un[k];
  check('unknown ' + k + ' = unknown/null/reason', JSON.stringify(fact).slice(0, 120), isFact(fact) && fact.state === 'unknown' && fact.value === null && typeof fact.reason === 'string' && fact.reason.length > 0);
}
check('unknown stages acceptedCount still known 0 (enumerated)', JSON.stringify(un.stages[0].acceptedCount), un.stages[0].acceptedCount.state === 'known' && un.stages[0].acceptedCount.value === 0);

// 3. partial-budget: partial coverage + over-soft + unknown remainder, no invented totals
const pb = s['partial-budget'].projects[0];
check('partial runs = partial with invalid-ledger reason', JSON.stringify(pb.runs).slice(0, 160), pb.runs.state === 'partial' && /invalid ledger/.test(pb.runs.reason));
const b1 = pb.budget.value.find((b) => b.scope.taskId === 'PB1');
const b2 = pb.budget.value.find((b) => b.scope.taskId === 'PB2');
check('PB1 actual 22.5 > soft 20 (over-soft)', b1.actualMinutes.value + '>' + b1.softMinutes.value, b1.actualMinutes.state === 'known' && b1.actualMinutes.value === 22.5 && b1.softMinutes.value === 20 && b1.actualMinutes.value > b1.softMinutes.value);
check('PB2 actualMinutes unknown (not started)', JSON.stringify(b2.actualMinutes), b2.actualMinutes.state === 'unknown' && b2.actualMinutes.value === null);
check('PB1 tokens/cost/wallClock unknown', [b1.tokensPlanned.state, b1.cost.state, b1.wallClockMinutes.state].join(','), b1.tokensPlanned.state === 'unknown' && b1.cost.state === 'unknown' && b1.wallClockMinutes.state === 'unknown');

// 4. bad-doc: five diagnostic codes + partial counts + declared ghost (ghost checks in recompute.mjs)
const bd = s['bad-doc'];
const codes = bd.diagnostics.map((d) => d.code).sort();
const want = ['file-too-large', 'ledger-missing', 'receipt-invalid', 'receipt-name-ignored', 'task-package-invalid'];
check('bad-doc diagnostics codes', codes.join(','), JSON.stringify(codes) === JSON.stringify(want));
check('bad-doc stages plannedCount partial', bd.projects[0].stages[0].plannedCount.state, bd.projects[0].stages[0].plannedCount.state === 'partial');
check('bad-doc batches partial', bd.projects[0].batches.state, bd.projects[0].batches.state === 'partial');
check('bad-doc latestReceipts partial', bd.projects[0].latestReceipts.state, bd.projects[0].latestReceipts.state === 'partial');

// 5. entry-unavailable: exact CLI-shaped error envelope, no success fields
const eu = s['entry-unavailable'];
check('entry-unavailable = {schemaVersion:1,ok:false,error}', Object.keys(eu).sort().join(','), Object.keys(eu).sort().join(',') === 'error,ok,schemaVersion' && eu.schemaVersion === 1 && eu.ok === false && typeof eu.error === 'string' && eu.error.includes('入口不可用'));

console.log(failures === 0 ? 'ANOMALY CHECKS OK' : 'ANOMALY CHECKS FAILED: ' + failures);
process.exit(failures === 0 ? 0 : 1);
