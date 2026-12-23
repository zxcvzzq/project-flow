import { readFileSync } from 'node:fs';
const file = process.argv[2];
const lines = readFileSync(file, 'utf8').split('\n');
const ts = [];
const blocks = [];
let cur = null;
for (const line of lines) {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(line)) { cur = { ts: line, procs: [] }; blocks.push(cur); ts.push(line); }
  else if (line.trim() && cur) cur.procs.push(line);
}
const gapMs = [];
for (let i = 1; i < ts.length; i++) gapMs.push(Date.parse(ts[i]) - Date.parse(ts[i-1]));
const kinds = new Map();
let other = [];
for (const b of blocks) for (const p of b.procs) {
  const m = p.match(/^\s*(\d+)\s+(\d+)\s+([0-9:-]+)\s+(.*)$/);
  const cmd = m ? m[4] : p;
  let k = 'other';
  if (cmd.includes('npm run check')) k = 'npm run check';
  else if (cmd.includes('node --test') || cmd.includes('--test-isolation=process')) k = 'node test runner';
  else if (cmd.includes('npm test')) k = 'npm test';
  else if (cmd.includes('pf-rework02-postcommit-run.mjs')) k = 'builder wrapper';
  else if (cmd.includes('npm exec') || cmd.includes('npm run')) k = 'npm other';
  kinds.set(k, (kinds.get(k) || 0) + 1);
  if (k === 'other' || k === 'npm other') other.push(cmd.slice(0, 200));
}
const summary = { first: ts[0], last: ts[ts.length - 1], blocks: blocks.length, gaps: { max_ms: Math.max(...gapMs), min_ms: Math.min(...gapMs) }, kinds: Object.fromEntries(kinds), other_examples: [...new Set(other)].slice(0, 10), other_count: other.length };
console.log(JSON.stringify(summary, null, 2));
// concurrency check: max number of npm-run-check starters at once; max distinct test runner roots
let maxChecks = 0;
for (const b of blocks) { const n = b.procs.filter(p => p.includes('npm run check')).length; if (n > maxChecks) maxChecks = n; }
console.log('max npm-run-check lines in one block:', maxChecks);
