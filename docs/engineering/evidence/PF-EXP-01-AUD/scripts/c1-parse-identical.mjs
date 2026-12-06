import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const PF = '/tmp/pf-exp01-aud';
const { parseTaskPackageJson: parseB } = await import(PF + '/base/src/core/task-package.ts');
const { parseTaskPackageJson: parseD } = await import(PF + '/delivery/src/core/task-package.ts');
const REPO = '/Applications/My_everything/dsh/project-flow';
const git = (a) => spawnSync('git', a, { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const files = git(['-c', 'core.quotepath=false', 'ls-tree', '-r', '--name-only', '9c21049', 'docs/engineering/tasks']).stdout.split('\n').filter((p) => p.endsWith('.task.json'));
const canon = (v) => JSON.stringify(v);
const rows = [];
for (const file of files) {
  const buf = git(['show', '9c21049:' + file]).stdout;
  if (buf === '') continue;
  const raw = JSON.parse(buf);
  const b = parseB(buf).task, d = parseD(buf).task;
  rows.push({ file, hasExperience: Object.prototype.hasOwnProperty.call(raw, 'experience'), identical: canon(b) === canon(d) });
}
const noExp = rows.filter((r) => !r.hasExperience);
const withExp = rows.filter((r) => r.hasExperience);
console.log(JSON.stringify({ total: rows.length, withoutExperience: noExp.length, identicalWithoutExperience: noExp.filter((r) => r.identical).length, withExperience: withExp.length, identicalWithExperience: withExp.filter((r) => r.identical).length }, null, 2));
fs.writeFileSync(PF + '/logs/c1-parse-identical.json', JSON.stringify({ total: rows.length, withoutExperience: noExp.length, identicalWithoutExperience: noExp.filter((r) => r.identical).length, withExperience: withExp.length, identicalWithExperience: withExp.filter((r) => r.identical).length, rows }, null, 2) + '\n');
