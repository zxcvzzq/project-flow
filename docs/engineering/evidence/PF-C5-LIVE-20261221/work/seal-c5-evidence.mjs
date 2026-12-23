import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (p) => path.relative(R, p).split(path.sep).join('/');
const abs = (p) => path.resolve(R, p);
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const read = (p) => JSON.parse(fs.readFileSync(path.join(R, p), 'utf8'));
const before = read('raw/budget-before-refresh-summary.json');
const after = read('raw/budget-after-refresh-summary.json');
const ledger = fs.readFileSync(path.join(R, 'raw/budget-after-refresh-ledger.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
const finalizations = ledger.filter((e) => e.event === 'finalize');
const admissions = ledger.filter((e) => e.event === 'admit');
const chargeTotal = finalizations.reduce((s, e) => s + BigInt(e.chargeU), 0n);
const delta = BigInt(after.committedU) - BigInt(before.committedU);
if (String(chargeTotal) !== after.committedU || String(chargeTotal) !== after.locallyComputedChargeEstimateU) throw new Error('charge total mismatch');
if (String(chargeTotal - BigInt(before.committedU)) !== String(delta)) throw new Error('delta mismatch');
if (after.overrun !== false || after.outstandingReservedU !== '0' || after.heldWorstCase !== 0 || BigInt(after.committedU) > BigInt(after.budgetU)) throw new Error('budget state not settled');
if (finalizations.some((e) => e.status !== 200 || e.overrun !== false || e.stopSeen !== true)) throw new Error('unsettled finalization');
const budget = {
  schema: 'pf-c5-live-budget-comparison.v1',
  note: 'Local conservative hard-stop credit estimate, not a provider bill, amount actually paid, served-model attestation or tail-charge proof.',
  budgetU: after.budgetU, unitYuan: '1e-8', budgetYuan: '2',
  beforeCommittedU: before.committedU, beforeCommittedYuan: '0.308608',
  afterCommittedU: after.committedU, afterCommittedYuan: '0.545408',
  refreshDeltaU: String(delta), refreshDeltaYuan: '0.2368',
  remainingU: after.remainingU, remainingYuan: '1.454592',
  admittedBefore: before.admitted, admittedAfter: after.admitted, finalizedBefore: before.finalized, finalizedAfter: after.finalized,
  outstandingReservedU: after.outstandingReservedU, heldWorstCase: after.heldWorstCase, overrun: after.overrun,
  modelRequests: admissions.map((e) => ({ request: e.req, seq: e.seq, at: e.ts, model: e.model, maxTokens: e.maxTokens, bodyBytes: e.bodyBytes, reservationU: e.reservationU })),
  settledCharges: finalizations.map((e) => ({ request: e.req, seq: e.seq, status: e.status, localizedUpperEstimateU: e.chargeU, stopSeen: e.stopSeen })),
  localRejectedEvents: ledger.filter((e) => e.event === 'reject').map((e) => ({ seq: e.seq, status: e.status, reason: e.reason, note: e.note })),
  billingAuthoritative: after.billingAuthoritative
};
fs.writeFileSync(path.join(R,'raw/budget-comparison.json'), JSON.stringify(budget,null,2)+'\n');
const paths = new Set();
function add(p) { const a = abs(p); const s = fs.statSync(a); if (!s.isFile()) throw new Error('not a file '+p); paths.add(rel(a)); }
function addDir(dir) { for (const e of fs.readdirSync(abs(dir), { withFileTypes: true })) { if (e.isSymbolicLink()) throw new Error('unexpected symlink'); const p = dir + '/' + e.name; if (e.isDirectory()) addDir(p); else if (e.isFile()) add(p); else throw new Error('unexpected entry'); } }
add('C5-LIVE-REAL-REFRESH-RECEIPT.md');
add('raw/budget-comparison.json');
for (const d of ['raw/live-refresh','raw/live-refresh-precheck-noclick','raw/reopen-after-refresh','raw/session-snapshots']) { try { addDir(d); } catch (e) { if (d !== 'raw/live-refresh-precheck-noclick') throw e; } }
for (const f of ['raw/budget-before-refresh-summary.json','raw/budget-after-refresh-summary.json','raw/budget-before-refresh-ledger.jsonl','raw/budget-after-refresh-ledger.jsonl','raw/after-B-status.json','raw/after-B-status-summary.json','raw/after-B-status-stdout.sha256','work/prompt-initial.md','work/initial-turn.mjs','work/refresh-live.mjs','work/reopen-after-refresh.mjs','work/analyze-refresh-session.mjs','work/evaluate-refresh.mjs','work/seal-c5-evidence.mjs']) { try { add(f); } catch (e) { if (!f.includes('after-B-status-summary') && !f.includes('after-B-status-stdout')) throw e; } }
const files = [...paths].sort().map((p) => { const a = abs(p); return { path: p, bytes: fs.statSync(a).size, sha256: sha256(a) }; });
const manifest = { schema: 'pf-c5-live-evidence-manifest.v1', generatedAt: new Date().toISOString(), root: R, conclusion: 'TECHNICAL_PASS_ISOLATED_REAL_REFRESH_ONLY', scopeNote: 'One isolated real user refresh on a synthetic PF project; not product source change, formal gate, merge, push or full official C5 acceptance.', manifestExcludesItself: true, budgetComparison: { beforeCommittedU: before.committedU, afterCommittedU: after.committedU, refreshDeltaU: String(delta), remainingU: after.remainingU, locallyComputedChargeEstimateOnly: true }, fileCount: files.length, files };
fs.writeFileSync(path.join(R,'C5-LIVE-EVIDENCE-MANIFEST.json'), JSON.stringify(manifest,null,2)+'\n');
fs.writeFileSync(path.join(R,'C5-LIVE-RECEIPT.sha256'), `${sha256(abs('C5-LIVE-REAL-REFRESH-RECEIPT.md'))}  C5-LIVE-REAL-REFRESH-RECEIPT.md\n`);
fs.writeFileSync(path.join(R,'C5-LIVE-EVIDENCE-SHA256SUMS'), files.map((f)=>`${f.sha256}  ${f.path}`).join('\n')+'\n');
console.log(JSON.stringify({ fileCount: files.length, receiptSha256: sha256(abs('C5-LIVE-REAL-REFRESH-RECEIPT.md')), manifestSha256: sha256(abs('C5-LIVE-EVIDENCE-MANIFEST.json')), budgetU: after.committedU, deltaU: String(delta) }, null, 2));