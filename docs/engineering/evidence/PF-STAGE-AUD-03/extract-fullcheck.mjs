import fs from "node:fs";
import crypto from "node:crypto";
const names = ["pf-token-02", "pf-budget-gate-01", "pf-run-evidence-01", "pf-run-continue-01"];
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
for (const n of names) {
  const p = "/tmp/pf-lead-recheck-" + n;
  const log = fs.readFileSync(p + ".log");
  const exitRaw = fs.readFileSync(p + ".exit");
  const tail = log.toString("utf8").split("\n");
  const start = tail.findLastIndex((l) => /^ℹ tests \d+/.test(l));
  const block = start >= 0 ? tail.slice(start, start + 9).filter((l) => /^ℹ /.test(l)) : [];
  console.log("== " + n);
  console.log("  log bytes=" + log.length + " sha256=" + sha(log) + " mtime=" + fs.statSync(p + ".log").mtime.toISOString());
  console.log("  exit bytes=" + exitRaw.length + " sha256=" + sha(exitRaw) + " content=" + JSON.stringify(exitRaw.toString()) + " mtime=" + fs.statSync(p + ".exit").mtime.toISOString());
  console.log("  summary: " + block.join(" | "));
}
