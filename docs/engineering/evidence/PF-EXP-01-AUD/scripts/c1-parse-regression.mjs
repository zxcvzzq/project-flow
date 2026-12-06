import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const PF = '/tmp/pf-exp01-aud';
const { parseTaskPackageJson: parseB } = await import(PF + '/base/src/core/task-package.ts');
const { parseTaskPackageJson: parseD } = await import(PF + '/delivery/src/core/task-package.ts');
const REPO = '/Applications/My_everything/dsh/project-flow';
const git = (a) => spawnSync('git', a, { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const files = git(['-c', 'core.quotepath=false', 'ls-tree', '-r', '--name-only', '9c21049', 'docs/engineering/tasks']).stdout.split('\n').filter((p) => p.endsWith('.task.json'));
const rows = [];
for (const file of files) {
  const buf = git(['show', '9c21049:' + file]).stdout;
  if (buf === '') continue;
  let b, d;
  try { parseB(buf); b = { ok: true }; } catch (e) { b = { ok: false, message: e.message }; }
  try { parseD(buf); d = { ok: true }; } catch (e) { d = { ok: false, message: e.message }; }
  rows.push({ file, bOk: b.ok, dOk: d.ok, bMsg: b.message, dMsg: d.message });
}
const summary = {
  total: rows.length,
  bOk: rows.filter((r) => r.bOk).length,
  dOk: rows.filter((r) => r.dOk).length,
  previouslyRejected: rows.filter((r) => !r.bOk).map((r) => ({ file: r.file, message: r.bMsg })),
  newlyRejected: rows.filter((r) => r.bOk && !r.dOk).map((r) => ({ file: r.file, message: r.dMsg })),
  bothOk: rows.filter((r) => r.bOk && r.dOk).length,
  changedMessage: rows.filter((r) => !r.bOk && !r.dOk && r.bMsg !== r.dMsg).map((r) => ({ file: r.file, bMsg: r.bMsg, dMsg: r.dMsg })),
};
fs.writeFileSync(PF + '/logs/c1-parse-regression.json', JSON.stringify({ summary, rows }, null, 2) + '\n');
console.log(JSON.stringify({ total: summary.total, bOk: summary.bOk, dOk: summary.dOk, previouslyRejected: summary.previouslyRejected.length, newlyRejected: summary.newlyRejected.length, bothOk: summary.bothOk, changedMessage: summary.changedMessage.length }, null, 2));
for (const r of summary.newlyRejected) console.log('NEW-REJECT', r.file, r.message);
for (const r of summary.changedMessage) console.log('MSG-CHANGED', r.file, '|', r.bMsg, '=>', r.dMsg);
