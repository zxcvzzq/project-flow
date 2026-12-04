#!/usr/bin/env node
/**
 * PF-EFF-01-FIX-AUD contract probes (auditor-written). Checks the delivered
 * protocol prose + lane-rules.json against criteria C2/C3/C4 clause surfaces:
 * verdict vocabulary, capCounts basis, conditional mismatch wording, redaction
 * lists + S5 consequence, contract-surface guards, 16 record fields.
 * Read-only. Exit 0 all probes true; 1 any probe false; 2 invalid input.
 * usage: node probes.mjs [--rules=<lane-rules.json>] [--protocol=<protocol.md>]
 */
import { readFileSync } from 'node:fs';
function die(m){process.stdout.write(JSON.stringify({ok:false,error:m})+'\n');process.exit(2);}
function arg(n,d){const a=process.argv.find(x=>x.startsWith(`--${n}=`));return a?a.slice(n.length+3):d;}
let rules, prose;
try { rules = JSON.parse(readFileSync(arg('rules','tests/fixtures/pf-eff-lane/lane-rules.json'),'utf8')); } catch(e){ die(`rules: ${e.message}`); }
try { prose = readFileSync(arg('protocol','docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md'),'utf8'); } catch(e){ die(`protocol: ${e.message}`); }
const rulesText = JSON.stringify(rules);
const flat = prose.replace(/[*`]/g,'').replace(/\s+/g,' '); // strip emphasis/ticks, fold whitespace
const has = (s, ...needles) => needles.every(n => s.includes(n));

const recordFields16 = ["schemaVersion","taskId","packageBlobSha","assignedBy","claimedLane","declaredSignals","scopeGuardMatches","computedFloor","verdict","reasonCodes","effectiveLane","checkerSession","checkerModel","executorModel","decidedAt","bindingCommit"];
const red = rules.shadowAudit?.redaction ?? {};
const join = (a) => (a ?? []).join(' | ');
const contracts = rules.scopeGuards?.contracts ?? [];

const probes = {
  // C2: verdict vocabulary
  verdictsEnumConfirmVeto: JSON.stringify(rules.preBuildCheck?.verdicts) === JSON.stringify(["confirm","veto"]),
  noEscalateVerdictValue: !rulesText.includes('"escalate"'),
  proseNoConfirmEscalateEnum: !flat.includes('confirm|escalate') && !flat.includes('confirm | escalate'),
  proseVerdictConfirmVeto: has(flat,'confirm | veto') && has(flat,'confirm or veto'),
  verdictSemanticsEffectiveLane: has(rules.preBuildCheck?.verdictSemantics ?? '', 'effectiveLane', 'not a verdict'),
  // C2: cap basis
  capCountsEffectiveLane: has(rules.shadowAudit?.capCounts ?? '', 'effectiveLane', 'L0 or L1'),
  capCountsNoVerdictInequality: !(rules.shadowAudit?.capCounts ?? '').includes('verdict != veto'),
  proseCapEffectiveLane: has(flat, 'effectiveLane is L0 or L1', 'not a light-cap hit'),
  // C1/F1: conditional mismatch wording, both sides
  fixtureMismatchConditional: has(rules.reasonCodes?.['SCOPE-SIGNAL-MISMATCH'] ?? '', 'higher than the claimed lane', 'does not fire'),
  proseMismatchConditional: has(flat, 'whose floor is higher than the claimed lane', 'does not fire the code'),
  proseAtFloorNoFire: has(flat, 'matching at exactly the claimed lane'),
  // C3: field-level redaction + S5
  redactionTaskPackage: has(join(red.taskPackageCopy), 'claimedLane', 'signals', 'estimate'),
  redactionEvidence: has(join(red.evidenceFiles), 'lane-check', 'light audit receipts'),
  redactionReceipt: has(join(red.receiptText), 'budget', 'reviewer', 'timing'),
  redactionViolationS5: has(red.violation ?? '', 'S5'),
  proseRedactionFieldByField: has(flat, 'field by field', 'task-package copy', 'evidence files', 'receipt text'),
  proseRedactionViolationS5: has(flat, 'blinding break (S5)'),
  // C4: contract-surface guards
  guardProtocolExact: contracts.includes('docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md'),
  guardPlansStar: contracts.includes('docs/engineering/plans/*'),
  guardFixtureRecursive: contracts.includes('tests/fixtures/pf-eff-lane/**'),
  // C2/§2.4: record fields unchanged
  recordFields16: JSON.stringify(rules.preBuildCheck?.recordFields) === JSON.stringify(recordFields16),
};
const failed = Object.entries(probes).filter(([,v]) => !v).map(([k]) => k);
process.stdout.write(JSON.stringify({ ok: failed.length === 0, probes, failed }, null, 2) + '\n');
process.exit(failed.length === 0 ? 0 : 1);
