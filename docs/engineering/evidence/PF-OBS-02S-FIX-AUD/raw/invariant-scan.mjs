import { readFileSync } from "node:fs";
const e = JSON.parse(readFileSync(process.argv[2], "utf8"));
const p = e.projects[0];
let fail = 0; const bad = (m) => { fail++; console.log("VIOLATION:", m); };
// unknown-class reasons per contract §四/§十二-1 (still_pending_at_asOf is NON-unknown per §六)
const unknownReasons = ["running","no_adjudication","missing_actual","no_price_credential","terminal_no_delivery_fact","lead_unattributed_unknown"];
const allMetrics = [];
for (const c of p.modelCards) { for (const m of c.metrics) allMetrics.push([c.cardId, m]); for (const m of c.cost) allMetrics.push([c.cardId + "/cost", m]); }
for (const b of p.leadBatches) for (const m of b.metrics) allMetrics.push([b.batchId, m]);
for (const [id, m] of allMetrics) {
  if ((m.unknownSampleRefs || []).length !== m.nUnknown) bad(id + "/" + m.metricId + " refs len != nUnknown");
  for (const x of m.excludedByReason || []) if (unknownReasons.includes(x.reason)) bad(id + "/" + m.metricId + " unknown-class in excluded: " + x.reason);
  if ((m.state === "unknown" || m.state === "conflict") && (m.value !== null || !m.reason)) bad(id + "/" + m.metricId + " unknown state contract");
}
for (const x of e.evidence) {
  if (x.projectId !== "proj-demo-alpha") bad("evidence projectId " + x.id);
  if (["adjudication","agent_run","run_observation"].includes(x.kind) && !x.worktreeId) bad("evidence worktreeId " + x.id);
}
const evIds = new Set(e.evidence.map(x => x.id));
for (const [id, m] of allMetrics) for (const eid of m.evidenceIds || []) if (!evIds.has(eid)) bad("dangling " + eid);
console.log("metrics:", allMetrics.length, "evidence:", e.evidence.length, "violations:", fail);
process.exit(fail ? 1 : 0);
