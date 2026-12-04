#!/usr/bin/env node
/**
 * PF-EFF-01-FIX-AUD C3 probe: one constructed violating artifact per redaction
 * surface (task-package copy / evidence allowlist / receipt text). For each,
 * assert every leaked field class is named in the fixture machine list
 * (shadowAudit.redaction) and that the stated consequence of the leak is S5
 * (fixture violation clause + prose §3.3 + stopConditions.S5).
 *
 * This is a CONTRACT-level check: no wired redactor exists yet (PF-EFF-06),
 * so "violation trips S5" is verified as the stated consequence, not as
 * runtime behavior. Read-only. Exit 0 all covered; 1 any gap; 2 invalid input.
 */
import { readFileSync } from 'node:fs';
function die(m){process.stdout.write(JSON.stringify({ok:false,error:m})+'\n');process.exit(2);}
let rules, prose;
try { rules = JSON.parse(readFileSync('tests/fixtures/pf-eff-lane/lane-rules.json','utf8')); } catch(e){ die(e.message); }
try { prose = readFileSync('docs/engineering/plans/PF-EFF-LANE-PROTOCOL.md','utf8').replace(/[*`]/g,'').replace(/\s+/g,' '); } catch(e){ die(e.message); }
const red = rules.shadowAudit?.redaction;
if (!red) die('shadowAudit.redaction missing');

// Constructed violating artifacts (what a naive file-by-file allowlist would hand in).
const violations = [
  { id: 'AUD2-RED-PKG', surface: 'taskPackageCopy',
    artifact: { id: 'X-01', claimedLane: 'L0', signals: ['docs-only'],
                estimate: { minutes: 45, extensionMinutes: 20, basis: 'small fix', primary: 'cc-qwen38-flash' } },
    leaked: ['claimedLane', 'signals', 'estimate.minutes', 'estimate.extensionMinutes', 'estimate.basis', 'estimate.primary'],
    needles: ['claimedLane', 'signals', 'estimate'] },
  { id: 'AUD2-RED-EVID', surface: 'evidenceFiles',
    artifact: ['docs/engineering/evidence/X-01/C1.md',
               'docs/engineering/evidence/X-01/lane-check.json',
               'docs/engineering/tasks/交付-X-01-LIGHT-AUD.md'],
    leaked: ['lane-check record (§2.4)', 'light audit receipt (verdict + reviewer identity)'],
    needles: ['lane-check', 'light audit receipts'] },
  { id: 'AUD2-RED-RECEIPT', surface: 'receiptText',
    artifact: '## 派单预算\n- Effective minutes: 45 ...\n- reviewer: lead\n- decidedAt: 2026-12-04T10:00:00Z\n- sealedAt: ...',
    leaked: ['dispatch budget section', 'reviewer identity', 'decidedAt/sealedAt timing lines'],
    needles: ['budget', 'reviewer', 'timing'] },
];

const results = violations.map((v) => {
  const list = (red[v.surface] ?? []).join(' | ');
  const covered = v.needles.every((n) => list.toLowerCase().includes(n.toLowerCase()));
  const consequenceS5 = (red.violation ?? '').includes('S5')
    && prose.includes('blinding break (S5)')
    && (rules.stopConditions?.S5 ?? '').includes('blinding breaks');
  return { id: v.id, surface: v.surface, leakedFields: v.leaked, machineList: red[v.surface], covered, statedConsequence: consequenceS5 ? 'S5' : 'MISSING' };
});
const ok = results.every((r) => r.covered && r.statedConsequence === 'S5');
process.stdout.write(JSON.stringify({ ok, note: 'contract-level coverage; wired redactor behavior belongs to PF-EFF-06', results }, null, 2) + '\n');
process.exit(ok ? 0 : 1);
