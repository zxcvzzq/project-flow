// Independent auditor replay for PF-OBS-01A3-FIX (A1/A2). Builds its own /tmp fixture,
// runs the given CLI, and soft-checks the FIXED-version expectations.
// Usage: node replay.mjs <abs-cli-path> <a1|a2>
// Exit 0 = all checks pass (green); exit 1 = at least one check failed (red on old parser).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const [cli, phase] = process.argv.slice(2);
if (!cli || !['a1', 'a2'].includes(phase)) { console.error('usage: replay.mjs <cli> <a1|a2>'); process.exit(2); }
const checks = [];
const check = (name, ok, detail) => { checks.push({ name, ok, detail }); console.log(`CHECK ${name}: ${ok ? 'PASS' : 'FAIL'} (${detail})`); };
const git = (cwd, args) => {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (r.status !== 0) { console.error(`git ${args.join(' ')} failed: ${r.stderr}`); process.exit(2); }
  return r.stdout.trim();
};
const write = (p, text) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text, 'utf8'); };
const fm = (extra) => ['---', 'title: t', 'owner: aud', 'last_verified: 2026-12-04', ...extra, '---', '', '# body', ''].join('\n');
const receipt = (dir, id, va) => write(join(dir, `docs/engineering/tasks/交付-${id}.md`),
  fm(['doc_type: delivery_receipt', 'status: DONE', `verified_against: ${va}`]) + '\n## 变更文件\n\n- `src/a.ts`\n');
const plan = (dir, name, va) => write(join(dir, `docs/engineering/plans/${name}.md`),
  fm(['doc_type: plan', 'status: ACTIVE', `verified_against: ${va}`, 'applies_to: src/a.ts']));
const runCli = (ws) => {
  const r = spawnSync(process.execPath, [cli, 'project-status', `--root=${ws}`, '--json'], { encoding: 'utf8' });
  if (r.status !== 0) { console.error(`CLI exit ${r.status}: ${r.stderr}`); process.exit(2); }
  return JSON.parse(r.stdout).projects[0];
};
const doc = (p, rel) => p.documents.find((d) => d.relPath === rel);
const fresh = (p, rel) => { const d = doc(p, rel); return d ? `${d.freshness.value}|${d.freshness.reason ?? ''}` : 'ABSENT'; };

const ws = mkdtempSync(join(tmpdir(), 'aud-a3fix-'));
const dir = join(ws, 'repo');
try {
  write(join(dir, '.flow.json'), JSON.stringify({ project: 'audfix', kit: { path: '/kit', version: 'v4.6' } }));
  write(join(dir, 'src/a.ts'), 'a\n');
  write(join(dir, 'docs/engineering/tasks/T1.task.json'), JSON.stringify({ id: 'T1', criteria: [{ id: 'C1' }] }));
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['config', 'user.name', 'aud']); git(dir, ['config', 'user.email', 'aud@example.com']);
  git(dir, ['config', 'commit.gpgsign', 'false']);
  // deliberately NO core.quotepath override anywhere: prove default-on quoting
  const qp = spawnSync('git', ['config', '--get', 'core.quotepath'], { cwd: dir, encoding: 'utf8' });
  console.log(`core.quotepath local exit=${qp.status} (1 = unset, git default true)`);
  git(dir, ['add', '-A']); git(dir, ['commit', '-qm', 'base']);
  const head0 = git(dir, ['rev-parse', 'HEAD']);

  if (phase === 'a1') {
    receipt(dir, 'AUD9', head0);
    plan(dir, 'CTRL-CLEAN', head0);
    git(dir, ['add', '-A']); git(dir, ['commit', '-qm', 'docs']);
    let p = runCli(ws);
    check('A1 clean committed non-ASCII receipt stays current', fresh(p, 'docs/engineering/tasks/交付-AUD9.md').startsWith('current'), fresh(p, 'docs/engineering/tasks/交付-AUD9.md'));
    check('A1 clean committed ASCII plan stays current', fresh(p, 'docs/engineering/plans/CTRL-CLEAN.md').startsWith('current'), fresh(p, 'docs/engineering/plans/CTRL-CLEAN.md'));
    // tracked-dirty non-ASCII receipt + untracked fully-CJK plan + untracked ASCII control
    const rc = join(dir, 'docs/engineering/tasks/交付-AUD9.md');
    writeFileSync(rc, readFileSync(rc, 'utf8') + '\n未提交的脏编辑\n');
    plan(dir, '计划-未跟踪审计', head0);
    plan(dir, 'CTRL-UNTRACKED', head0);
    console.log('--- raw git status --porcelain -uall (default quotepath) ---');
    console.log(git(dir, ['status', '--porcelain', '-uall']));
    console.log('--- raw -z records (JSON-escaped, field order visible) ---');
    const z = spawnSync('git', ['-c', 'core.quotepath=off', 'status', '--porcelain', '-z', '-uall'], { cwd: dir, encoding: 'utf8' });
    console.log(JSON.stringify(z.stdout.split('\0')));
    p = runCli(ws);
    const dirtyF = fresh(p, 'docs/engineering/tasks/交付-AUD9.md');
    check('A1 non-ASCII tracked-dirty receipt -> unknown', dirtyF.startsWith('unknown'), dirtyF);
    check('A1 dirty reason contains uncommitted', dirtyF.includes('uncommitted'), dirtyF);
    const cjkF = fresh(p, 'docs/engineering/plans/计划-未跟踪审计.md');
    check('A1 fully-CJK untracked plan -> unknown', cjkF.startsWith('unknown'), cjkF);
    check('A1 untracked reason contains uncommitted', cjkF.includes('uncommitted'), cjkF);
    const ctrlF = fresh(p, 'docs/engineering/plans/CTRL-UNTRACKED.md');
    check('A1 ASCII untracked control -> unknown (no regression)', ctrlF.startsWith('unknown'), ctrlF);
    check('A1 clean ASCII plan not over-flagged', fresh(p, 'docs/engineering/plans/CTRL-CLEAN.md').startsWith('current'), fresh(p, 'docs/engineering/plans/CTRL-CLEAN.md'));
  } else {
    receipt(dir, 'RENOLD', head0);
    git(dir, ['add', '-A']); git(dir, ['commit', '-qm', 'docs']);
    git(dir, ['mv', 'docs/engineering/tasks/交付-RENOLD.md', 'docs/engineering/tasks/交付-RENNEW.md']);
    plan(dir, '箭头 -> 幻影', head0);
    plan(dir, 'ARROW -> PHANTOM', head0);
    console.log('--- raw git status --porcelain -uall (default quotepath, line form) ---');
    console.log(git(dir, ['status', '--porcelain', '-uall']));
    console.log('--- raw -z records (JSON-escaped: rename target/source field order) ---');
    const z = spawnSync('git', ['-c', 'core.quotepath=off', 'status', '--porcelain', '-z', '-uall'], { cwd: dir, encoding: 'utf8' });
    console.log(JSON.stringify(z.stdout.split('\0')));
    console.log('--- od -c of the same -z output (NUL bytes visible) ---');
    const od = spawnSync('sh', ['-c', `git -c core.quotepath=off status --porcelain -z -uall | od -c | head -20`], { cwd: dir, encoding: 'utf8' });
    console.log(od.stdout);
    const p = runCli(ws);
    const renF = fresh(p, 'docs/engineering/tasks/交付-RENNEW.md');
    check('A2 staged rename target -> unknown', renF.startsWith('unknown'), renF);
    check('A2 rename reason contains uncommitted', renF.includes('uncommitted'), renF);
    check('A2 renamed-away source not projected', doc(p, 'docs/engineering/tasks/交付-RENOLD.md') === undefined, fresh(p, 'docs/engineering/tasks/交付-RENOLD.md'));
    const cjkArrow = fresh(p, 'docs/engineering/plans/箭头 -> 幻影.md');
    check('A2 CJK name with literal " -> " keeps full path -> unknown', cjkArrow.startsWith('unknown'), cjkArrow);
    const asciiArrow = fresh(p, 'docs/engineering/plans/ARROW -> PHANTOM.md');
    check('A2 ASCII name with literal " -> " -> unknown (old parser arrow-splits and misses it)', asciiArrow.startsWith('unknown'), asciiArrow);
    check('A2 no phantom arrow-suffix doc (幻影.md)', doc(p, 'docs/engineering/plans/幻影.md') === undefined, 'absent');
    check('A2 no phantom arrow-suffix doc (PHANTOM.md)', doc(p, 'docs/engineering/plans/PHANTOM.md') === undefined, 'absent');
  }
} finally {
  rmSync(ws, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}
const failed = checks.filter((c) => !c.ok);
console.log(`SUMMARY phase=${phase} cli=${cli} checks=${checks.length} pass=${checks.length - failed.length} fail=${failed.length}`);
process.exit(failed.length > 0 ? 1 : 0);
