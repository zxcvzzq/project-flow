// A2 extra: historical out-of-index version -> plugin synthetic Fact (state=unknown/value=null) -> view 'unknown'
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { check, finish, sha256, git, REPO, WS } from './lib.mjs';
const repo = join(WS, 'a2/repo');
const rel = 'docs/engineering/plans/plan-current.md';
const baseCommit = git(repo, ['rev-list', '--max-parents=0', 'HEAD']);
const oldBody = git(repo, ['show', `${baseCommit}:${rel}`]);
const rev = sha256(oldBody + '\n'); // git show trims? verify via blob
const blob = git(repo, ['rev-parse', `${baseCommit}:${rel}`]);
const exact = spawnSync('git', ['cat-file', 'blob', blob], { cwd: repo, encoding: 'utf8' }).stdout;
const revExact = sha256(exact);
const docId = 'doc-' + sha256(rel + '#' + revExact).slice(0, 10);
const r = spawnSync(process.execPath, [REPO + '/plugin/observatory-detail.mjs', 'get', `--root=${repo}`, `--doc=${docId}`, `--revision=${revExact}`, `--locator=${rel}`], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
let j = {}; try { j = JSON.parse(r.stdout); } catch {}
check('A2.adapter.historical-synthetic-fact-view-unknown', r.status === 0 && j.document?.freshness === 'unknown' && j.source?.kind === 'git' && typeof j.document?.freshnessReason === 'string' && /not re-judged/.test(j.document.freshnessReason),
  `exit=${r.status} view=${j.document?.freshness} source=${j.source?.kind} reason=${String(j.document?.freshnessReason).slice(0, 60)}`);
check('A2.adapter.historical-body-served-verbatim', r.status === 0 && j.body === exact);
finish();
