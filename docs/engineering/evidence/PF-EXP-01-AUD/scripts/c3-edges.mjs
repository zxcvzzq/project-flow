import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const PF = '/tmp/pf-exp01-aud', FIX = PF + '/fixture', D = PF + '/delivery';
const base = fs.readFileSync(PF + '/cases/C3/04-disposition-L/receipt.md', 'utf8');
const lines = ['- 采纳 L-001的做法。', '- 采纳L-001', '- 采纳 L-001。', '- 未采纳 L-002：理由。', '- 采纳 L-001（附注）。'];
const out = [];
for (const line of lines) {
  const text = base.replace('- 采纳 L-001：同一夹具。', line);
  const p = PF + '/cases/C3/edge.md';
  fs.writeFileSync(p, text);
  const r = spawnSync(process.execPath, [D + '/src/cli.ts', 'check-return', '--task=' + PF + '/cases/C3/task.json', '--receipt=' + p, '--repo=' + FIX, '--json'], { cwd: FIX, encoding: 'utf8' });
  out.push({ line, exit: r.status, exp01: /EXP-01/.test(r.stderr) });
}
console.log(JSON.stringify(out, null, 2));
fs.writeFileSync(PF + '/logs/c3-edges.json', JSON.stringify(out, null, 2) + '\n');
