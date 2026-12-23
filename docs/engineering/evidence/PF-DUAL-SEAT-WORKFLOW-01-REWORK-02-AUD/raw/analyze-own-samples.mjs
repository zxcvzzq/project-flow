import { readFileSync } from 'node:fs';
const file = process.argv[2];
const lines = readFileSync(file, 'utf8').split('\n');
const ts = []; const blocks = []; let cur = null;
for (const line of lines) {
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(line)) { cur = { ts: line, procs: [] }; blocks.push(cur); ts.push(line); }
  else if (line.trim() && cur) cur.procs.push(line);
}
const gaps = []; for (let i=1;i<ts.length;i++) gaps.push(Date.parse(ts[i])-Date.parse(ts[i-1]));
let rootLines = new Set(); let otherCandidate = []; let maxCheck = 0, maxRoot = 0;
for (const b of blocks) {
  let nCheck = 0, nRoot = 0;
  for (const p of b.procs) {
    const m = p.match(/^\s*\d+\s+\d+\s+[0-9:-]+\s+(.*)$/); const cmd = m ? m[1] : p;
    if (cmd.includes('npm run check')) nCheck++;
    if ((cmd.includes(' node --test ') || cmd.startsWith('node --test ')) && !cmd.includes('--test-isolation=process')) { nRoot++; rootLines.add(cmd.slice(0, 140)); }
    if (cmd.includes('npm test') && !cmd.includes('run check')) { /* expected inside npm run check script */ }
  }
  maxCheck = Math.max(maxCheck, nCheck); maxRoot = Math.max(maxRoot, nRoot);
}
console.log(JSON.stringify({ first: ts[0], last: ts[ts.length-1], blocks: blocks.length, gap_max_ms: Math.max(...gaps), gap_min_ms: Math.min(...gaps), max_npm_run_check_lines: maxCheck, max_root_node_test_lines: maxRoot, root_node_test_distinct: rootLines.size, root_examples: [...rootLines].slice(0,2) }, null, 2));
