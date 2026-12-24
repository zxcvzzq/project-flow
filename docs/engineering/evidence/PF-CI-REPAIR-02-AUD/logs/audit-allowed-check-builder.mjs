import fs from 'node:fs';
const root = process.argv[2];
const evid = process.argv[3];
const names = fs.readFileSync(evid + '/C6-builder-union-names.zlist', 'utf8').split('\0').filter(Boolean);
const task = JSON.parse(fs.readFileSync(root + '/.worktrees/pf-ci-repair-02-aud/docs/engineering/tasks/PF-CI-REPAIR-02.task.json', 'utf8'));
const allowed = task.allowed_paths;
const match = (p, g) => g.endsWith('/**') ? p.startsWith(g.slice(0, -2)) : p === g;
const bad = names.filter((p) => !allowed.some((g) => match(p, g)));
const cat = {};
for (const p of names) { const g = allowed.find((g) => match(p, g)); cat[g] = (cat[g] || 0) + 1; }
console.log('union_files', names.length);
console.log('outside_allowed', bad.length, JSON.stringify(bad));
console.log('by_allowed_category', JSON.stringify(cat, null, 2));