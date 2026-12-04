// A6: delivery boundaries & bookkeeping (read-only git facts).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { check, finish, REPO } from './lib.mjs';
const g = (args) => spawnSync('git', args, { cwd: REPO, encoding: 'utf8' });
const files = (c) => g(['-c', 'core.quotepath=off', 'show', '--name-only', '--format=', c]).stdout.trim().split('\n').filter(Boolean);
const ALLOWED_FU = ['src/core/project-status.ts','src/commands/project-status.ts','tests/project-status-core.test.ts','tests/project-status.test.ts','docs/DESIGN.md'];
const ALLOWED_F2 = [...ALLOWED_FU, 'tests/observatory-detail.test.ts','tests/mcp-server.test.ts','plugin/observatory-detail.mjs'];
const inAllowed = (f, prod) => prod.includes(f)
  || f.startsWith('tests/fixtures/project-status/')
  || f.startsWith('docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/')
  || f.startsWith('docs/engineering/evidence/PF-OBS-01A3-F2/')
  || f.startsWith('docs/engineering/experience/')
  || f === 'docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md'
  || f === 'docs/engineering/tasks/交付-PF-OBS-01A3-F2.md';
const forbiddenHit = (f) => f.startsWith('docs/engineering/evidence/PF-OBS-01A3/') || f.startsWith('docs/engineering/evidence/PF-OBS-01A3-FIX/')
  || f.endsWith('.task.json') || f.includes('任务书-') || f === 'models.json' || f === '.flow.json' || f.startsWith('docs/kit/')
  || f.endsWith('agent-runs.jsonl') || f.endsWith('quota.jsonl') || f.startsWith('dsh-plugin/') || f.startsWith('docs/engineering/review/') || f.startsWith('docs/engineering/plans/');
const d1fu = files('4fc4060'), d2fu = files('3b75dda'), d1f2 = files('fdb657e'), d2f2 = files('3d084ef');
check('A6.followup-d1-12-files-allowed', d1fu.length === 12 && d1fu.every((f) => inAllowed(f, ALLOWED_FU) && !forbiddenHit(f)), `n=${d1fu.length}`);
check('A6.followup-d2-only-evidence-receipt-gen', d2fu.length === 21 && d2fu.every((f) => inAllowed(f, ALLOWED_FU) && !forbiddenHit(f)), `n=${d2fu.length}`);
check('A6.f2-d1-7-files-allowed', d1f2.length === 7 && d1f2.every((f) => inAllowed(f, ALLOWED_F2) && !forbiddenHit(f)), `n=${d1f2.length} files=${d1f2.join(',')}`);
check('A6.f2-d2-only-evidence-receipt-bookkeeping', d2f2.length === 19 && d2f2.every((f) => inAllowed(f, ALLOWED_F2) && !forbiddenHit(f)), `n=${d2f2.length}`);
check('A6.f2-d2-touches-followup-receipt-only-for-bookkeeping', d2f2.includes('docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md'));
// commit chain
const chain = ['1fced07','4fc4060','3b75dda','6ac1ea0','fdb657e','3d084ef'];
let chainOk = true;
for (let i = 1; i < chain.length; i++) { if (g(['merge-base', '--is-ancestor', chain[i-1], chain[i]]).status !== 0) chainOk = false; }
check('A6.commit-chain-order', chainOk, chain.join(' -> '));
check('A6.f2-setup-is-parent-of-d1', g(['rev-parse', 'fdb657e^']).stdout.trim().startsWith('6ac1ea0'));
// FOLLOWUP receipt bookkeeping
const fu = spawnSync('cat', [REPO + '/docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md'], { encoding: 'utf8' }).stdout;
check('A6.followup-receipt-done-with-unverified', /status: DONE_WITH_UNVERIFIED/.test(fu) && /verified_against: 4fc4060/.test(fu));
check('A6.followup-receipt-closure-note', /结案注记/.test(fu) && /PF-OBS-01A3-F2/.test(fu) && /DONE_WITH_UNVERIFIED/.test(fu));
// dangling head claim
const t = g(['cat-file', '-t', '2b30544']);
const anc = g(['merge-base', '--is-ancestor', '2b30544', 'HEAD']);
const parent = g(['rev-parse', '2b30544^']).stdout.trim();
const subj = g(['log', '-1', '--format=%s', '2b30544']).stdout.trim();
const pkg = JSON.parse(spawnSync('cat', [REPO + '/docs/engineering/tasks/PF-OBS-01A3-F2.task.json'], { encoding: 'utf8' }).stdout);
check('A6.pkg-head-2b30544-dangling-not-ancestor', pkg.repo.head === '2b30544' && t.stdout.trim() === 'commit' && anc.status === 1 && parent.startsWith('4fc4060') && subj === g(['log', '-1', '--format=%s', '3b75dda']).stdout.trim(),
  `type=${t.stdout.trim()} ancestorExit=${anc.status} parent=${parent.slice(0,7)} subject-match=${subj === g(['log','-1','--format=%s','3b75dda']).stdout.trim()}`);
// historical evidence & ledgers untouched across the whole series range
const hist = g(['diff', '--name-only', '1fced07', '3d084ef', '--', 'docs/engineering/evidence/PF-OBS-01A3/', 'docs/engineering/evidence/PF-OBS-01A3-FIX/', 'docs/engineering/evidence/PF-OBS-01A3-FIX-AUD/', 'docs/engineering/ledger/', 'docs/engineering/evidence/agent-runs.jsonl', 'docs/engineering/evidence/quota.jsonl', 'docs/engineering/evidence/runs.jsonl']);
check('A6.history-evidence-ledgers-zero-change', hist.stdout.trim() === '', hist.stdout.trim() || 'empty diff');
// no push: none of the batch commits reached any remote ref
let pushed = [];
for (const c of ['4fc4060','3b75dda','fdb657e','3d084ef']) {
  const r = g(['branch', '-r', '--contains', c]);
  if (r.stdout.trim() !== '') pushed.push(c + ':' + r.stdout.trim());
}
check('A6.no-push-no-remote-contains', pushed.length === 0, pushed.join(';') || 'no remote branch contains any batch commit; origin/main=' + g(['rev-parse', '--short', 'origin/main']).stdout.trim());
// no formal gate
const gateNow = existsSync(REPO + '/docs/engineering/evidence/gate-latest.json');
const gateAtD2 = g(['ls-tree', '3d084ef', '--', 'docs/engineering/evidence/gate-latest.json']).stdout.trim();
check('A6.no-formal-gate-report', !gateNow && gateAtD2 === '', `worktree=${gateNow} atD2=${gateAtD2 === '' ? 'absent' : 'present'}`);
finish();
