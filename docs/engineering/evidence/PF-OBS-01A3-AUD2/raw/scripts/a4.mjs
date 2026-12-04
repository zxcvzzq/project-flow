// A4: real-scale cap fixtures. usage: node a4.mjs <cli.ts> <label>
import { join } from 'node:path';
import { check, finish, write, rmrf, git, initRepo, commitAll, flowConfig, scan, docByPath, WS } from './lib.mjs';
const CLI = process.argv[2];
const LABEL = process.argv[3] ?? 'run';
const root = join(WS, 'a4-' + LABEL); rmrf(root);

// --- probe cap: 200 plans + 200 review + 200 evidence + 1 package + 1 receipt = 602 probe items > 600 ---
const pc = join(root, 'probecap');
initRepo(pc); flowConfig(pc, 'probecap');
const doc = (t) => ['---', `title: ${t}`, 'doc_type: plan', 'status: ACTIVE', 'owner: o', '---', '', '# d', ''].join('\n');
for (let i = 0; i < 200; i++) write(join(pc, 'docs/engineering/plans', `p${String(i).padStart(3, '0')}.md`), doc('p' + i));
for (let i = 0; i < 200; i++) write(join(pc, 'docs/engineering/review', `r${String(i).padStart(3, '0')}.md`), doc('r' + i));
for (let i = 0; i < 200; i++) write(join(pc, 'docs/engineering/evidence', `e${String(i).padStart(3, '0')}.md`), '# e\n');
write(join(pc, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
write(join(pc, 'docs/engineering/tasks/交付-T1.md'), ['---', 'title: 交付-T1', 'doc_type: delivery_receipt', 'status: DONE', 'owner: o', '---', '', '# r', ''].join('\n'));
commitAll(pc, 'base');
const t0 = Date.now();
const pEnv = scan(CLI, pc);
console.log(`# probecap scan took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
const pDocs = pEnv.projects[0].documents;
const probeDiag = pEnv.diagnostics.find((d) => d.code === 'git-probe-cap');
const noFacts = pDocs.filter((d) => /no git facts for this version/.test(String(d.freshness.reason)));
check('A4.probecap-truncated-true', pEnv.scan.truncated === true);
check('A4.probecap-aggregate-diagnostic-with-count', !!probeDiag && probeDiag.count === 2 && /2 path\(s\) were not probed/.test(probeDiag.reason),
  probeDiag ? `count=${probeDiag.count} reason=${probeDiag.reason.slice(0, 110)}` : 'missing');
check('A4.probecap-unprobed-unknown', noFacts.length === 2 && noFacts.every((d) => d.freshness.state === 'unknown' && d.freshness.value === null),
  `noFacts=${noFacts.length} paths=${noFacts.map((d) => d.relPath.split('/').pop()).join(',')}`);
check('A4.probecap-no-silent-current', pDocs.every((d) => d.freshness.value !== 'current'), `docs=${pDocs.length}`);

// --- status cap: a plan that IS current without fillers must degrade to unknown with >5000 status records ---
const sc = join(root, 'statuscap');
initRepo(sc); flowConfig(sc, 'statuscap');
write(join(sc, 'src/a.ts'), 'a\n');
const plan = (va) => ['---', 'title: plan cap', 'doc_type: plan', 'status: ACTIVE', 'owner: o', 'last_verified: 2026-11-30',
  `verified_against: ${va}`, 'applies_to: src/a.ts', '---', '', '# plan', ''].join('\n');
write(join(sc, 'docs/engineering/plans/plan-cap.md'), plan('PLACEHOLDER'));
commitAll(sc, 'base');
const v1 = git(sc, ['rev-parse', 'HEAD']);
write(join(sc, 'docs/engineering/plans/plan-cap.md'), plan(v1));
commitAll(sc, 'docs');
write(join(sc, 'README.md'), 'advance\n');
commitAll(sc, 'advance');
const preEnv = scan(CLI, sc);
const prePlan = docByPath(preEnv.projects[0], 'docs/engineering/plans/plan-cap.md');
check('A4.statuscap-precondition-current', prePlan?.freshness.state === 'known' && prePlan.freshness.value === 'current',
  `${prePlan?.freshness.state}/${prePlan?.freshness.value}`);
for (let i = 0; i < 5005; i++) write(join(sc, 'filler', `f${String(i).padStart(5, '0')}.txt`), 'x\n');
const t1 = Date.now();
const sEnv = scan(CLI, sc);
console.log(`# statuscap scan took ${((Date.now() - t1) / 1000).toFixed(1)}s`);
const sPlan = docByPath(sEnv.projects[0], 'docs/engineering/plans/plan-cap.md');
const statusDiag = sEnv.diagnostics.find((d) => d.code === 'git-status-cap');
check('A4.statuscap-truncated-true', sEnv.scan.truncated === true);
check('A4.statuscap-aggregate-diagnostic-with-count', !!statusDiag && statusDiag.count === 5005 && /5005 records, above the line cap \(5000\)/.test(statusDiag.reason),
  statusDiag ? `count=${statusDiag.count}` : 'missing');
check('A4.statuscap-conservative-unknown-never-current', sPlan?.freshness.state === 'unknown' && sPlan.freshness.value === null && /line cap; dirty\/untracked changes are not observable/.test(String(sPlan.freshness.reason)),
  `${sPlan?.freshness.state}/${sPlan?.freshness.value} reason=${String(sPlan?.freshness.reason).slice(0, 90)}`);
finish();
