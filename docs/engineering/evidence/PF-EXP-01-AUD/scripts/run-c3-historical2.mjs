import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const REPO = '/Applications/My_everything/dsh/project-flow';
const PF = '/tmp/pf-exp01-aud';
const OUT = PF + '/cases/C3-historical2';
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const git = (a) => spawnSync('git', a, { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const ls = git(['-c', 'core.quotepath=false', 'ls-tree', '-r', '--name-only', '9c21049', 'docs/engineering/tasks']).stdout.split('\n').filter((p) => /^docs\/engineering\/tasks\/交付-.+\.md$/.test(p));
const section = (t, n) => { const L = t.split('\n'); const s = L.findIndex((l) => l.replace(/^#+\s*/, '').trim() === n && /^##\s/.test(l)); if (s < 0) return null; const e = L.findIndex((l, i) => i > s && /^##\s/.test(l)); return L.slice(s + 1, e < 0 ? L.length : e).join('\n').trim(); };
const run = (root, args) => { const r = spawnSync(process.execPath, [root + '/src/cli.ts', ...args], { cwd: REPO, encoding: 'utf8', timeout: 120000 }); return { code: r.status, out: r.stdout, err: r.stderr }; };

const buckets = { wu: [], free: [], six: [], missing: [] };
for (const p of ls) {
  const text = git(['show', '9c21049:' + p]).stdout;
  if (text.includes('## 交付事实')) continue;
  const task = p.replace('交付-', '').replace(/\.md$/, '.task.json');
  if (git(['cat-file', '-e', '9c21049:' + task]).status !== 0) continue;
  const d = section(text, '本次发现');
  if (d === null) { buckets.missing.push(p); continue; }
  if (d === '无' || d === '无新增' || d === '无新增经验') buckets.wu.push(p);
  else if (d.includes('触发信号：') || d.includes('触发信号:')) buckets.six.push(p);
  else buckets.free.push(p);
}
const chosen = [
  ...buckets.wu.slice(0, 2).map((receipt) => [receipt, 'wu']),
  ...buckets.free.slice(0, 2).map((receipt) => [receipt, 'free']),
  ...buckets.six.slice(0, 3).map((receipt) => [receipt, 'six']),
  ...buckets.missing.slice(0, 1).map((receipt) => [receipt, 'missing']),
];
const rows = [];
for (const [receipt, kind] of chosen) {
  const task = receipt.replace('交付-', '').replace(/\.md$/, '.task.json');
  const safe = receipt.replace(/^docs\/engineering\/tasks\/交付-/, '').replace(/\.md$/, '').replace(/[^\w.-]+/g, '_') || kind;
  const dir = path.join(OUT, kind + '-' + safe);
  fs.mkdirSync(dir, { recursive: true });
  const args = ['check-return', '--task=' + task, '--receipt=' + receipt, '--repo=' + REPO, '--json'];
  const b = run(PF + '/base', args), d = run(PF + '/delivery', args);
  for (const [tag, r] of [['B', b], ['D', d]]) { fs.writeFileSync(path.join(dir, tag + '.stdout'), r.out); fs.writeFileSync(path.join(dir, tag + '.stderr'), r.err); }
  const bj = (() => { try { return JSON.parse(b.out); } catch { return null; } })();
  const dj = (() => { try { return JSON.parse(d.out); } catch { return null; } })();
  const rules = (j) => [...new Set((j?.findings ?? []).map((f) => f.rule))].sort().join(',');
  rows.push({ receipt, kind, Bexit: b.code, Dexit: d.code, Berrors: bj?.summary?.errors, Derrors: dj?.summary?.errors, Brules: rules(bj), Drules: rules(dj), Bexp01: /EXP-01/.test(b.err), Dexp01: /EXP-01/.test(d.err), sameFindings: JSON.stringify(bj?.findings ?? []) === JSON.stringify(dj?.findings ?? []) });
}
fs.writeFileSync(OUT + '/summary.json', JSON.stringify(rows, null, 2) + '\n');
for (const r of rows) console.log([r.kind, r.receipt, 'B=' + r.Bexit + '/' + r.Berrors + '/' + (r.Brules || '-') + '/exp01:' + r.Bexp01, 'D=' + r.Dexit + '/' + r.Derrors + '/' + (r.Drules || '-') + '/exp01:' + r.Dexp01, 'same=' + r.sameFindings].join('\t'));
