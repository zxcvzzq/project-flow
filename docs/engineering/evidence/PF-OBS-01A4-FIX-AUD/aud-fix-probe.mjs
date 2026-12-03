#!/usr/bin/env node
/**
 * PF-OBS-01A4-FIX-AUD · independent F-01 probe (auditor-built, NOT the builder's probe).
 * Independent fixture: different file names, different markers, sensitive name exercises
 * the `credential` regex branch (builder used `token[-_.]`), plus locator-suffix laundering
 * attempt (:N), ghost-revision and tampered-docId negative controls.
 * usage: node aud-fix-probe.mjs --plugin=<observatory-detail.mjs> --cli=<src/cli.ts>
 * exit 0 = all expectations met; exit 1 = at least one violated (never a stack).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const argv = process.argv.slice(2);
const flag = (n) => { const h = argv.find((a) => a.startsWith(`--${n}=`)); return h === undefined ? undefined : h.slice(n.length + 3); };
const PLUGIN = flag('plugin'); const CLI = flag('cli');
if (!PLUGIN || !CLI) { console.log('usage: --plugin=<path> --cli=<path>'); process.exit(2); }
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const docIdOf = (rel, rev) => 'doc-' + sha(rel + '#' + rev).slice(0, 10);
const write = (p, t) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, t, 'utf8'); };
const git = (cwd, args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' } }); if (r.status !== 0) throw new Error('git ' + args.join(' ') + ': ' + r.stderr); return r.stdout; };

const EV_CUR = '# alpha evidence\nAUDX-EV-CUR-8a41 current evidence body\n';
const EV_OLD = '# beta evidence\nAUDX-EV-OLD-2f7c historical evidence body\n';
const EV_NEW = '# beta evidence\nAUDX-EV-NEW-4d90 replacement body\n';
const CRED_OLD = '# credential rotation\nAUDX-CRED-OLD-6e13 rotated secret text\n';
const CRED_NEW = '# credential rotation\nAUDX-CRED-NEW current text\n';
const CTL_V1 = ['---','title: 交付-AUDXCTL','doc_type: delivery_receipt','status: DONE','owner: aud','last_verified: 2026-12-01','verified_against: HEAD','---','','# ctl','AUDX-CTL-V1-9b57 control marker',''].join('\n');
const CTL_V2 = CTL_V1.replace('AUDX-CTL-V1-9b57', 'AUDX-CTL-V2');

const tmp = mkdtempSync(join(tmpdir(), 'audx-fix-'));
const home = mkdtempSync(join(tmpdir(), 'audx-home-'));
const proj = join(tmp, 'proj');
let failures = 0;
const row = (name, expect, fact) => { const ok = expect === fact; if (!ok) failures += 1; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} :: expect ${expect} :: got ${fact}`); };
function run(args) {
  const r = spawnSync(process.execPath, [PLUGIN, ...args], { encoding: 'utf8', timeout: 120_000, env: { ...process.env, PROJECT_FLOW_CLI: CLI, FLOW_HOME: home, NO_COLOR: '1', GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' } });
  let j = null; try { j = JSON.parse(r.stdout); } catch {}
  return { status: r.status ?? -1, stdout: r.stdout ?? '', stderr: r.stderr ?? '', j };
}
const shape = (r, marker) => `exit=${r.status} ok=${r.j?.ok} code=${r.j?.error?.code ?? '-'} leaked=${r.stdout.includes(marker)} lines=${r.stdout.trim().split('\n').length} stack=${/^\s+at\s/m.test(r.stdout + r.stderr)}`;
try {
  write(join(proj, '.flow.json'), JSON.stringify({ project: 'audfix', kit: { path: '/kit', version: 'v4.6' } }));
  write(join(proj, 'docs/engineering/evidence/alpha-current.md'), EV_CUR);
  write(join(proj, 'docs/engineering/evidence/beta-history.md'), EV_OLD);
  write(join(proj, 'docs/engineering/plans/credential-rotation.md'), CRED_OLD);
  write(join(proj, 'docs/engineering/tasks/交付-AUDXCTL.md'), CTL_V1);
  git(proj, ['init', '-q', '-b', 'main']);
  git(proj, ['config', 'user.email', 'aud@example.invalid']);
  git(proj, ['config', 'user.name', 'aud']);
  git(proj, ['add', '-A']); git(proj, ['commit', '-q', '-m', 'v1']);
  write(join(proj, 'docs/engineering/evidence/beta-history.md'), EV_NEW);
  write(join(proj, 'docs/engineering/plans/credential-rotation.md'), CRED_NEW);
  write(join(proj, 'docs/engineering/tasks/交付-AUDXCTL.md'), CTL_V2);
  git(proj, ['add', '-A']); git(proj, ['commit', '-q', '-m', 'v2']);

  const fallback = (rel, rev, locator = rel) => run(['get', `--root=${proj}`, `--doc=${docIdOf(rel, rev)}`, `--revision=${rev}`, `--locator=${locator}`]);
  const REFUSED = (code) => `exit=1 ok=false code=${code} leaked=false lines=1 stack=false`;
  // X1 evidence CURRENT via out-of-index fallback
  row('X1 evidence-current fallback', REFUSED('evidence_metadata_only'), shape(fallback('docs/engineering/evidence/alpha-current.md', sha(EV_CUR)), 'AUDX-EV-CUR-8a41'));
  // X2 evidence HISTORICAL via fallback
  row('X2 evidence-historical fallback', REFUSED('evidence_metadata_only'), shape(fallback('docs/engineering/evidence/beta-history.md', sha(EV_OLD)), 'AUDX-EV-OLD-2f7c'));
  // X3 sensitive-named HISTORICAL via fallback (credential branch)
  row('X3 sensitive-historical fallback', REFUSED('sensitive_path'), shape(fallback('docs/engineering/plans/credential-rotation.md', sha(CRED_OLD)), 'AUDX-CRED-OLD-6e13'));
  // X3b laundering attempt: line-number suffix on the locator must not dodge the name gate
  row('X3b sensitive-historical :3 locator suffix', REFUSED('sensitive_path'), shape(fallback('docs/engineering/plans/credential-rotation.md', sha(CRED_OLD), 'docs/engineering/plans/credential-rotation.md:3'), 'AUDX-CRED-OLD-6e13'));
  // X4 control: admitted tasks historical body still served from git
  const ctl = fallback('docs/engineering/tasks/交付-AUDXCTL.md', sha(CTL_V1));
  row('X4 admitted-historical control', 'exit=0 ok=true source=git category=tasks bodyExact=true', `exit=${ctl.status} ok=${ctl.j?.ok} source=${ctl.j?.source?.kind} category=${ctl.j?.document?.category} bodyExact=${ctl.j?.body === CTL_V1}`);
  // indexed-hit controls (must be identical before/after the fix)
  const idx = spawnSync(process.execPath, [CLI, 'project-status', `--root=${proj}`, '--json'], { encoding: 'utf8', env: { ...process.env, FLOW_HOME: home, NO_COLOR: '1' } });
  const docs = JSON.parse(idx.stdout).projects[0].documents;
  const byRel = (rel) => docs.find((d) => d.relPath === rel);
  const n1 = run(['get', `--root=${proj}`, `--doc=${byRel('docs/engineering/evidence/alpha-current.md').docId}`]);
  row('N1 evidence indexed hit', 'exit=1 code=evidence_metadata_only', `exit=${n1.status} code=${n1.j?.error?.code}`);
  const n2 = run(['get', `--root=${proj}`, `--doc=${byRel('docs/engineering/plans/credential-rotation.md').docId}`]);
  row('N2 sensitive indexed hit', 'exit=1 code=sensitive_path', `exit=${n2.status} code=${n2.j?.error?.code}`);
  // N3 ghost revision on an admitted anchor: explicit refusal, no silent version swap
  const ghost = sha('audx-never-committed');
  const n3 = fallback('docs/engineering/tasks/交付-AUDXCTL.md', ghost);
  row('N3 ghost revision', 'exit=1 code=revision_unlocatable', `exit=${n3.status} code=${n3.j?.error?.code}`);
  // N4 tampered docId with valid (relPath, revision)
  const n4 = run(['get', `--root=${proj}`, '--doc=doc-0000000000', `--revision=${sha(CTL_V1)}`, '--locator=docs/engineering/tasks/交付-AUDXCTL.md']);
  row('N4 tampered docId', 'exit=1 code=docid_mismatch', `exit=${n4.status} code=${n4.j?.error?.code}`);
} finally {
  rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}
console.log(failures === 0 ? 'RESULT: contract holds (independent auditor probe)' : `RESULT: ${failures} expectation(s) violated`);
process.exit(failures === 0 ? 0 : 1);
