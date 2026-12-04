// A7: regression & failure paths + independent pre-A3-FIX comparison. usage: node a7.mjs <cli> <label>
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { check, finish, write, rmrf, git, initRepo, commitAll, flowConfig, scan, docByPath, WS } from './lib.mjs';
const CLI = process.argv[2];
const LABEL = process.argv[3] ?? 'run';
const root = join(WS, 'a7-' + LABEL); rmrf(root);
const repo = join(root, 'repo');
initRepo(repo); flowConfig(repo, 'a7proj');
write(join(repo, 'src/a.ts'), 'a\n');
write(join(repo, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
const rc = (title, va, lv) => ['---', `title: ${title}`, 'doc_type: delivery_receipt', 'status: DONE', 'owner: o',
  `last_verified: ${lv}`, `verified_against: ${va}`, '---', '', '## 变更文件', '', '- `src/a.ts`', ''].join('\n');
const plan = (va) => ['---', 'title: plan ascii', 'doc_type: plan', 'status: ACTIVE', 'owner: o', 'last_verified: 2026-11-30',
  `verified_against: ${va}`, 'applies_to: src/a.ts', '---', '', '# plan', ''].join('\n');
write(join(repo, 'docs/engineering/tasks/交付-CLEANZH.md'), rc('交付-CLEANZH', 'PLACEHOLDER', '2026-11-30'));
write(join(repo, 'docs/engineering/tasks/交付-DIRTYZH.md'), rc('交付-DIRTYZH', 'PLACEHOLDER', '2026-11-30'));
write(join(repo, 'docs/engineering/tasks/交付-DIRTYASCII.md'), rc('交付-DIRTYASCII', 'PLACEHOLDER', '2026-11-30'));
write(join(repo, 'docs/engineering/plans/plan-ascii.md'), plan('PLACEHOLDER'));
write(join(repo, 'docs/engineering/plans/RENOLD.md'), '# ren old\n');
write(join(repo, 'docs/engineering/plans/plan-dirty-ascii.md'), plan('PLACEHOLDER'));
commitAll(repo, 'base');
const v1 = git(repo, ['rev-parse', 'HEAD']);
write(join(repo, 'docs/engineering/tasks/交付-CLEANZH.md'), rc('交付-CLEANZH', v1, '2026-11-30'));
write(join(repo, 'docs/engineering/plans/plan-ascii.md'), plan(v1));
write(join(repo, 'docs/engineering/plans/plan-dirty-ascii.md'), plan(v1));
commitAll(repo, 'docs');
write(join(repo, 'README.md'), 'advance\n');
commitAll(repo, 'advance');
// tracked modifications (dirty)
write(join(repo, 'docs/engineering/tasks/交付-DIRTYZH.md'), rc('交付-DIRTYZH', v1, '2026-12-04') + '\ndirty-zh\n');
write(join(repo, 'docs/engineering/tasks/交付-DIRTYASCII.md'), rc('交付-DIRTYASCII', v1, '2026-12-04') + '\ndirty-ascii\n');
// staged rename
git(repo, ['mv', 'docs/engineering/plans/RENOLD.md', 'docs/engineering/plans/RENNEW.md']);
write(join(repo, 'docs/engineering/plans/plan-dirty-ascii.md'), plan(v1) + '\ndirty-ascii-plan\n');
// untracked non-ASCII + literal arrow (with front matter so the uncommitted reason is the deciding branch)
const untrackedDoc = (t) => ['---', `title: ${t}`, 'doc_type: plan', 'status: ACTIVE', 'owner: o', '---', '', '# d', ''].join('\n');
write(join(repo, 'docs/engineering/plans/计划-未跟踪.md'), untrackedDoc('untracked cjk'));
write(join(repo, 'docs/engineering/plans/箭头 -> 幻影.md'), untrackedDoc('literal arrow'));
// ledger: legacy alias line + bad-time line
const line1 = JSON.stringify({ schemaVersion: 1, at: '2026-11-30T10:00:00.000Z', runId: 'r1', taskId: 'T1', role: 'builder', profile: 'p', model: 'alias-x', executor: 'e', attempt: 1, exitCode: 0, failure: 'none', signal: '', durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md' });
const line2 = JSON.stringify({ schemaVersion: 1, at: 'not-a-time', runId: 'r2', taskId: 'T1', role: 'builder', profile: 'p', model: 'alias-x', executor: 'e', attempt: 2, exitCode: 0, failure: 'none', signal: '', durationMs: 60000, receiptPath: 'docs/engineering/tasks/交付-T1.md' });
write(join(repo, 'docs/engineering/evidence/agent-runs.jsonl'), line1 + '\n' + line2 + '\n');

const env = scan(CLI, repo);
const proj = env.projects[0];
const verdict = (d) => (d?.freshness.state === 'known' ? d.freshness.value : 'unknown');
const clean = docByPath(proj, 'docs/engineering/tasks/交付-CLEANZH.md');
const dirtyZh = docByPath(proj, 'docs/engineering/tasks/交付-DIRTYZH.md');
const dirtyAscii = docByPath(proj, 'docs/engineering/tasks/交付-DIRTYASCII.md');
const untracked = docByPath(proj, 'docs/engineering/plans/计划-未跟踪.md');
const renNew = docByPath(proj, 'docs/engineering/plans/RENNEW.md');
const renOld = docByPath(proj, 'docs/engineering/plans/RENOLD.md');
const arrow = docByPath(proj, 'docs/engineering/plans/箭头 -> 幻影.md');
const phantom = proj.documents.find((d) => d.relPath.endsWith('/幻影.md'));
const ascii = docByPath(proj, 'docs/engineering/plans/plan-ascii.md');
check('A7.clean-non-ascii-stays-current', verdict(clean) === 'current', verdict(clean));
check('A7.dirty-non-ascii-unknown', verdict(dirtyZh) === 'unknown' && /uncommitted/.test(String(dirtyZh?.freshness.reason)), verdict(dirtyZh));
check('A7.untracked-cjk-unknown', verdict(untracked) === 'unknown' && /uncommitted/.test(String(untracked?.freshness.reason)), verdict(untracked));
check('A7.rename-target-unknown-source-absent', verdict(renNew) === 'unknown' && renOld === undefined, `RENNEW=${verdict(renNew)} RENOLD=${renOld === undefined ? 'absent' : 'present'}`);
const raw = spawnSync('git', ['-c', 'core.quotepath=off', 'status', '--porcelain', '-z', '-uall'], { cwd: repo, encoding: 'utf8' }).stdout;
const recs = raw.split('\0').filter((x) => x !== '');
const renRec = recs.findIndex((r) => r.startsWith('R') && r.includes('RENNEW.md'));
check('A7.raw-z-rename-target-first', renRec >= 0 && recs[renRec].includes('RENNEW.md') && recs[renRec + 1] === 'docs/engineering/plans/RENOLD.md',
  `record=${JSON.stringify(recs[renRec])} next=${JSON.stringify(recs[renRec + 1])}`);
check('A7.literal-arrow-full-path-unknown-no-phantom', verdict(arrow) === 'unknown' && phantom === undefined, `arrow=${verdict(arrow)} phantom=${phantom === undefined ? 'none' : phantom.relPath}`);
const dirtyAsciiPlan = docByPath(proj, 'docs/engineering/plans/plan-dirty-ascii.md');
check('A7.dirty-ascii-plan-unknown', verdict(dirtyAsciiPlan) === 'unknown' && /uncommitted/.test(String(dirtyAsciiPlan?.freshness.reason)), verdict(dirtyAsciiPlan));
check('A7.dirty-receipt-ascii-suffix-unknown', verdict(dirtyAscii) === 'unknown', verdict(dirtyAscii));
check('A7.clean-ascii-current', verdict(ascii) === 'current', verdict(ascii));
const runs = proj.runs.value ?? [];
const r1 = runs.find((r) => r.runId === 'r1'), r2 = runs.find((r) => r.runId === 'r2');
check('A7.legacy-alias-named-unknown', !!r1 && r1.requestedModel.state === 'unknown' && /legacy line records only the local alias/.test(String(r1.requestedModel.reason)),
  r1 ? `${r1.requestedModel.state}: ${r1.requestedModel.reason}` : 'no r1');
check('A7.bad-time-named-unknown', !!r2 && r2.startedAt.state === 'unknown' && /not a parseable time/.test(String(r2.startedAt.reason)),
  r2 ? `${r2.startedAt.state}: ${r2.startedAt.reason}` : 'no r2');
console.log('# verdicts ' + JSON.stringify({ clean: verdict(clean), dirtyZh: verdict(dirtyZh), dirtyAsciiReceipt: verdict(dirtyAscii), dirtyAsciiPlan: verdict(dirtyAsciiPlan), ascii: verdict(ascii), untracked: verdict(untracked), renNew: verdict(renNew), arrow: verdict(arrow) }));
finish();
