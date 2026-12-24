import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
const [label, rootArg] = process.argv.slice(2);
const logDir = process.argv[4];
const root = rootArg && rootArg !== '0' ? Number(rootArg) : 0;
const now = new Date().toISOString();
const full = execFileSync('/bin/ps', ['-axo', 'pid=,ppid=,lstart=,command='], { encoding: 'utf8' });
const rows = full.trimEnd().split('\n').map((line) => { const m = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line); return m ? { pid: Number(m[1]), ppid: Number(m[2]), text: m[3] } : null; }).filter(Boolean);
const tree = new Set(); if (root > 0) { tree.add(root); let changed = true; while (changed) { changed = false; for (const r of rows) if (!tree.has(r.pid) && tree.has(r.ppid)) { tree.add(r.pid); changed = true; } } }
const testRe = /(?:^|\/)(?:node|nodejs)\s+--test\b|\bnpm\s+(?:run\s+)?(?:check|test|typecheck|build)\b|\btsc(?:\s|$)|\/usr\/bin\/time\s+-p\s+npm\s+run\s+check\b/;
const candidates = rows.filter((r) => r.pid !== process.pid && !tree.has(r.pid) && testRe.test(r.text));
appendFileSync(join(logDir, `audit-ps-${label}-full.txt`), `\n===== ${now} root=${root} =====\n${full}`);
const summary = [`sample=${now}`, `label=${label}`, `root_pid=${root}`, `tree_pids=${[...tree].join(',') || 'none'}`, `candidate_count_outside_tree=${candidates.length}`, ...candidates.map((r) => `EXTERNAL pid=${r.pid} ppid=${r.ppid} ${r.text}`)].join('\n') + '\n';
appendFileSync(join(logDir, `audit-ps-${label}.txt`), summary + '\n');
console.log(summary);
if (label === 'pre' || label === 'post') { if (candidates.length > 0) process.exitCode = 1; }