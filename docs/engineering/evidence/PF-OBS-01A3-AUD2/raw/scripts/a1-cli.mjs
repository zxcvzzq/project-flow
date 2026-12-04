// A1 CLI entry: latest-by-provable-date, cross-order fixture (hash order inverted), tie/undated/filename-date.
// usage: node a1-cli.mjs <cli.ts path> <label>
import { join } from 'node:path';
import { check, finish, sha256, write, rmrf, git, initRepo, commitAll, flowConfig, scan, WS } from './lib.mjs';

const CLI = process.argv[2];
const LABEL = process.argv[3] ?? 'run';
const root = join(WS, 'a1-' + LABEL);
rmrf(root);

function receipt(lv, status, marker) {
  return ['---', 'title: 交付-CROSSAUD', 'doc_type: delivery_receipt', `status: ${status}`, 'owner: o',
    ...(lv ? [`last_verified: ${lv}`] : []), 'verified_against: abc123', '---', '', '# r', '', '## 验证证据', '', marker, ''].join('\n');
}
function twoVersionFixture(name, file, contentA, contentB) {
  const repo = join(root, name, 'repo');
  initRepo(repo); flowConfig(repo, name);
  write(join(repo, 'docs/engineering/tasks', file), contentA);
  commitAll(repo, 'old');
  git(repo, ['worktree', 'add', '-q', '-b', 'obs', join(root, name, 'wt2')]);
  write(join(root, name, 'wt2/docs/engineering/tasks', file), contentB);
  commitAll(join(root, name, 'wt2'), 'new');
  return join(root, name);
}

// cross-order: OLD date 2026-11-30 with SMALLER sha; NEW date 2026-12-02 with LARGER sha.
const oldContent = receipt('2026-11-30', 'READY_FOR_REVIEW', 'marker-old-0');
const shaOld = sha256(oldContent);
let n = 0, newContent = receipt('2026-12-02', 'DONE', 'marker-new-0'), shaNew = sha256(newContent);
while (shaNew <= shaOld) { n += 1; newContent = receipt('2026-12-02', 'DONE', `marker-new-${n}`); shaNew = sha256(newContent); }
console.log(`# cross-order brute force: n=${n} shaOld=${shaOld.slice(0, 8)} shaNew=${shaNew.slice(0, 8)} (shaNew > shaOld, dateNew > dateOld)`);
const crossWs = twoVersionFixture('cross', '交付-CROSSAUD.md', oldContent, newContent);
const env = scan(CLI, crossWs);
check('A1.cli.one-project-two-worktrees', env.projects.length === 1 && env.projects[0].worktrees.length === 2,
  `projects=${env.projects.length} wt=${env.projects[0]?.worktrees.length}`);
const lr = (env.projects[0].latestReceipts.value ?? []).find((r) => r.taskId === 'CROSSAUD');
check('A1.cli.latest-picks-newer-date-not-smaller-sha', !!lr && lr.status.state === 'known' && lr.status.value === 'DONE' && lr.sha256 === shaNew,
  lr ? `status=${lr.status.state}/${lr.status.value} sha=${String(lr.sha256).slice(0, 8)} expected=${shaNew.slice(0, 8)}` : 'no entry');
check('A1.cli.lastVerified-bound-to-winner', !!lr && lr.lastVerified.value === '2026-12-02', lr ? String(lr.lastVerified.value) : 'no entry');
const versions = env.projects[0].documents.filter((d) => d.relPath === 'docs/engineering/tasks/交付-CROSSAUD.md');
check('A1.cli.both-versions-projected', versions.length === 2, `versions=${versions.length}`);

// tie: same provable date, different content
const tieWs = twoVersionFixture('tie', '交付-TIEAUD.md', receipt('2026-12-01', 'DONE', 'tie-a'), receipt('2026-12-01', 'DONE', 'tie-b'));
const tieEnv = scan(CLI, tieWs);
const tieDiag = tieEnv.diagnostics.find((d) => d.code === 'latest-version-tie');
const tieEntry = (tieEnv.projects[0].latestReceipts.value ?? []).find((r) => r.taskId === 'TIEAUD');
check('A1.cli.tie-diagnostic-named', !!tieDiag, tieDiag ? `count=${tieDiag.count}` : 'missing');
check('A1.cli.tie-no-version-bound', !!tieEntry && tieEntry.sha256 === null && tieEntry.status.state === 'conflict' && tieEntry.verifiedAgainst.state === 'unknown',
  tieEntry ? `sha=${tieEntry.sha256} state=${tieEntry.status.state}` : 'no entry');

// undated: no front-matter date, no filename date
const undWs = twoVersionFixture('undated', '交付-UNDAUD.md', receipt(null, 'DONE', 'und-a'), receipt(null, 'DONE', 'und-b'));
const undEnv = scan(CLI, undWs);
const undDiag = undEnv.diagnostics.find((d) => d.code === 'latest-version-undated');
const undEntry = (undEnv.projects[0].latestReceipts.value ?? []).find((r) => r.taskId === 'UNDAUD');
check('A1.cli.undated-diagnostic-named', !!undDiag, undDiag ? `count=${undDiag.count}` : 'missing');
check('A1.cli.undated-no-version-bound', !!undEntry && undEntry.sha256 === null && undEntry.status.state === 'unknown',
  undEntry ? `sha=${undEntry.sha256} state=${undEntry.status.state}` : 'no entry');

// filename date fallback at CLI: same filename date token, no front-matter date -> tie by file-name date
const fndWs = twoVersionFixture('fnd', '交付-FNDTIE-2026-12-01.md', receipt(null, 'DONE', 'fnd-a'), receipt(null, 'DONE', 'fnd-b'));
const fndEnv = scan(CLI, fndWs);
const fndDiag = fndEnv.diagnostics.find((d) => d.code === 'latest-version-tie');
check('A1.cli.filename-date-used-for-tie', !!fndDiag && /FNDTIE-2026-12-01/.test(fndDiag.reason), fndDiag ? fndDiag.reason.slice(0, 90) : 'missing');

// single version: trivially decided
const single = join(root, 'single');
initRepo(single); flowConfig(single, 'single');
write(join(single, 'docs/engineering/tasks/交付-SINGLEAUD.md'), receipt('2026-12-03', 'DONE', 'single'));
commitAll(single, 'base');
const sEnv = scan(CLI, single);
const sEntry = (sEnv.projects[0].latestReceipts.value ?? []).find((r) => r.taskId === 'SINGLEAUD');
check('A1.cli.single-version-decided', !!sEntry && sEntry.status.state === 'known' && sEntry.status.value === 'DONE', sEntry ? `${sEntry.status.state}/${sEntry.status.value}` : 'no entry');
finish();
