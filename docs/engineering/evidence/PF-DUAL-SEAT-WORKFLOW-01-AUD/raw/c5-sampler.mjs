import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
const out = process.argv[2]; const interval = Number(process.argv[3] ?? 20000); const maxSamples = Number(process.argv[4] ?? 30);
const stamp = () => new Date().toISOString();
for (let i = 0; i < maxSamples; i++) {
  let txt = '';
  try { txt = execFileSync('ps', ['-axo', 'pid,ppid,etime,args'], { encoding: 'utf8' }); } catch {}
  const rows = txt.split('\n').filter(l => /node --test|npm run check|npm test/.test(l) && !/sampler\.mjs/.test(l) && !/grep/.test(l));
  appendFileSync(out, `=== sample ${i} ${stamp()} count=${rows.length}\n` + rows.join('\n') + '\n');
  await new Promise(r => setTimeout(r, interval));
}