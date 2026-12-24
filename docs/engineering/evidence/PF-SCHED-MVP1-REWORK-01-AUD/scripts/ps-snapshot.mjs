// Read-only ps snapshot helper for OP-008 sampling (auditor probe).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
const [mode, logPath, rootArg] = process.argv.slice(2);
const root = Number(rootArg);
const out = execFileSync('ps', ['-axo', 'pid=,ppid=,etime=,command='], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const rows = out.split('\n').filter((line) => line.trim() !== '').map((line) => {
  const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/);
  return m ? { pid: Number(m[1]), ppid: Number(m[2]), etime: m[3], command: m[4] } : null;
}).filter(Boolean);
const byPid = new Map(rows.map((r) => [r.pid, r]));
function isDescendant(pid) {
  let cur = pid;
  for (let i = 0; i < 64; i += 1) {
    const r = byPid.get(cur);
    if (!r) return false;
    if (r.pid === root) return true;
    if (r.ppid <= 1) return false;
    cur = r.ppid;
  }
  return false;
}
const re = /node\s+--test|--test-concurrency|npm\s+run\s+(check|test|typecheck)|vitest|tsc\s+--noEmit|flow\s+gate/;
const matches = rows.filter((r) => re.test(r.command));
let own = 0; let external = 0;
const lines = ['# ps snapshot ' + mode + ' ' + new Date().toISOString() + ' root=' + root];
for (const r of matches) {
  const mine = isDescendant(r.pid);
  if (mine) own += 1; else external += 1;
  lines.push((mine ? 'OWN' : 'EXTERNAL') + ' pid=' + r.pid + ' ppid=' + r.ppid + ' etime=' + r.etime + ' cmd=' + r.command.slice(0, 260));
}
lines.push('# matches=' + matches.length + ' own=' + own + ' external=' + external);
fs.appendFileSync(logPath, lines.join('\n') + '\n');
if (mode === 'pre' && external > 0) process.exit(3);
if (mode === 'post' && external > 0) process.exit(4);
process.exit(0);