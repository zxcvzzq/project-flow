// A2: freshness Fact shape (core via real CLI) + observatory-detail adapter mapping (synthetic + real).
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { check, finish, sha256, write, rmrf, git, initRepo, commitAll, flowConfig, scan, docByPath, runCli, WS, REPO } from './lib.mjs';

const root = join(WS, 'a2');
rmrf(root);
const repo = join(root, 'repo');
initRepo(repo); flowConfig(repo, 'a2proj');
write(join(repo, 'src/a.ts'), 'a\n');
write(join(repo, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
const plan = (name, va, status, applies) => ['---', `title: plan ${name}`, 'doc_type: plan', `status: ${status}`, 'owner: o',
  'last_verified: 2026-11-30', `verified_against: ${va}`, ...(applies ? [`applies_to: ${applies}`] : []), '---', '', '# plan', ''].join('\n');
write(join(repo, 'docs/engineering/plans/plan-current.md'), plan('current', 'PLACEHOLDER', 'ACTIVE', 'src/a.ts'));
write(join(repo, 'docs/engineering/plans/plan-expired.md'), plan('expired', 'PLACEHOLDER', 'SUPERSEDED', 'src/a.ts'));
write(join(repo, 'docs/engineering/plans/plan-noverify.md'), ['---', 'title: noverify', 'doc_type: plan', 'status: ACTIVE', 'owner: o', '---', '', '# plan', ''].join('\n'));
write(join(repo, 'docs/engineering/tasks/交付-DIRTYAUD.md'), ['---', 'title: 交付-DIRTYAUD', 'doc_type: delivery_receipt', 'status: DONE', 'owner: o',
  'last_verified: 2026-11-30', 'verified_against: PLACEHOLDER', '---', '', '## 变更文件', '', '- `src/a.ts`', ''].join('\n'));
commitAll(repo, 'base');
const v1 = git(repo, ['rev-parse', 'HEAD']);
write(join(repo, 'docs/engineering/plans/plan-current.md'), plan('current', v1, 'ACTIVE', 'src/a.ts'));
write(join(repo, 'docs/engineering/plans/plan-expired.md'), plan('expired', v1, 'SUPERSEDED', 'src/a.ts'));
commitAll(repo, 'docs');
write(join(repo, 'README.md'), 'advance\n');
commitAll(repo, 'advance');
// dirty non-ASCII receipt (tracked modification after commit)
write(join(repo, 'docs/engineering/tasks/交付-DIRTYAUD.md'), ['---', 'title: 交付-DIRTYAUD', 'doc_type: delivery_receipt', 'status: DONE', 'owner: o',
  'last_verified: 2026-12-04', 'verified_against: ' + v1, '---', '', '## 变更文件', '', '- `src/a.ts`', '', 'dirty-edit', ''].join('\n'));

const env = scan(REPO + '/src/cli.ts', repo);
const proj = env.projects[0];
const cur = docByPath(proj, 'docs/engineering/plans/plan-current.md');
const exp = docByPath(proj, 'docs/engineering/plans/plan-expired.md');
const nov = docByPath(proj, 'docs/engineering/plans/plan-noverify.md');
const drt = docByPath(proj, 'docs/engineering/tasks/交付-DIRTYAUD.md');
check('A2.core.current-known-string', cur?.freshness.state === 'known' && cur.freshness.value === 'current' && cur.freshness.reason === null,
  `${cur?.freshness.state}/${cur?.freshness.value}`);
check('A2.core.expired-known-string-reason', exp?.freshness.state === 'known' && exp.freshness.value === 'expired' && typeof exp.freshness.reason === 'string' && exp.freshness.reason.length > 0,
  `${exp?.freshness.state}/${exp?.freshness.value} reason=${exp?.freshness.reason}`);
check('A2.core.dirty-unknown-null-reason', drt?.freshness.state === 'unknown' && drt.freshness.value === null && /uncommitted/.test(String(drt.freshness.reason)),
  `${drt?.freshness.state}/${JSON.stringify(drt?.freshness.value)} reason=${drt?.freshness.reason}`);
check('A2.core.noverify-unknown-null-reason', nov?.freshness.state === 'unknown' && nov.freshness.value === null && /verified_against/.test(String(nov.freshness.reason)),
  `${nov?.freshness.state}/${JSON.stringify(nov?.freshness.value)}`);
check('A2.core.entry-reason-survives', drt?.reason === drt?.freshness.reason && exp?.reason === exp?.freshness.reason);
const allUnknown = proj.documents.filter((d) => d.freshness.state === 'unknown');
check('A2.core.no-known-unknown-string-anywhere', proj.documents.every((d) => !(d.freshness.state === 'known' && d.freshness.value === 'unknown')) && allUnknown.every((d) => d.freshness.value === null),
  `unknown=${allUnknown.length} docs=${proj.documents.length}`);

// real adapter path: dirty non-ASCII receipt through plugin get (D6 scenario, independent fixture)
const det = spawnSync(process.execPath, [REPO + '/plugin/observatory-detail.mjs', 'get', `--root=${repo}`, `--doc=${drt.docId}`], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
const detJson = JSON.parse(det.stdout);
check('A2.adapter.real-dirty-view-unknown-string', det.status === 0 && detJson.document.freshness === 'unknown' && detJson.document.freshnessReason !== null,
  `exit=${det.status} view=${detJson.document?.freshness}`);
const detCur = spawnSync(process.execPath, [REPO + '/plugin/observatory-detail.mjs', 'get', `--root=${repo}`, `--doc=${cur.docId}`], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
check('A2.adapter.real-current-view-passes-value', detCur.status === 0 && JSON.parse(detCur.stdout).document.freshness === 'current');

// synthetic adapter sweep: stub CLI emits a minimal envelope; every non-known shape must map to 'unknown', never null
const stubRoot = join(root, 'stub');
const body = '# stub plan\n\nbody\n';
write(join(stubRoot, 'docs/engineering/plans/stub.md'), body);
const rev = sha256(body);
const docId = 'doc-' + sha256('docs/engineering/plans/stub.md#' + rev).slice(0, 10);
const shapes = [
  ['known-current', { value: 'current', state: 'known', reason: null }, 'current'],
  ['known-expired', { value: 'expired', state: 'known', reason: 'superseded' }, 'expired'],
  ['unknown-null', { value: null, state: 'unknown', reason: 'undecidable' }, 'unknown'],
  ['legacy-known-unknown-string', { value: 'unknown', state: 'known', reason: null }, 'unknown'],
  ['conflict-null', { value: null, state: 'conflict', reason: 'versions' }, 'unknown'],
  ['partial-current', { value: 'current', state: 'partial', reason: 'partial' }, 'unknown'],
  ['known-null-defensive', { value: null, state: 'known', reason: null }, 'unknown'],
  ['missing-freshness', undefined, 'unknown'],
];
for (const [name, fact, expected] of shapes) {
  const envelope = {
    schemaVersion: 1, ok: true, schema: 'project-status.v1', asOf: '2026-12-04T00:00:00.000Z', snapshotId: '0123456789abcdef',
    projects: [{ projectId: 'prj-0123456789', name: 'stub', path: stubRoot, worktrees: [{ worktreeId: 'wt-01234567', path: stubRoot }],
      documents: [{ docId, category: 'plans', relPath: 'docs/engineering/plans/stub.md', title: 'stub', taskId: null, batchId: null,
        locator: 'docs/engineering/plans/stub.md', ...(fact !== undefined ? { freshness: fact } : {}) }] }],
    evidence: [{ id: 'ev-1', projectId: 'prj-0123456789', worktreeId: 'wt-01234567', kind: 'document', docId, revision: rev, locator: 'docs/engineering/plans/stub.md', runId: null, attempt: null }],
    diagnostics: [], nextCursor: null, scan: { roots: [stubRoot], truncated: false, caps: {} },
  };
  const stubCli = join(root, `stub-cli-${name}.mjs`);
  write(stubCli, `process.stdout.write(${JSON.stringify(JSON.stringify(envelope))} + '\\n');\n`);
  const r = spawnSync(process.execPath, [REPO + '/plugin/observatory-detail.mjs', 'get', `--root=${stubRoot}`, `--doc=${docId}`],
    { encoding: 'utf8', env: { ...process.env, PROJECT_FLOW_CLI: stubCli, NO_COLOR: '1' } });
  let view = '<no-json>';
  try { view = JSON.parse(r.stdout).document.freshness; } catch { view = '<err:' + r.stdout.slice(0, 80) + '>'; }
  check(`A2.adapter.synthetic-${name}`, r.status === 0 && view === expected, `exit=${r.status} view=${JSON.stringify(view)} expected=${expected}`);
}
finish();
