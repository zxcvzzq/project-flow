import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const D = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wave2';
const CLI = join(D, 'src/cli.ts');
const REAL_TASK = join(D, 'docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json');
const REAL_TASK_RAW = readFileSync(REAL_TASK, 'utf8');
const EXEC_TASK = join(D, 'docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json');
const EXEC_BOOK = join(D, 'docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md');
const { canonicalAuthoringTaskBookDigest, canonicalPlanningPackageDigest } = await import(pathToFileURL(join(D, 'src/core/authoring-source-evidence.ts')).href);
const ZERO = '0'.repeat(64);
const tmpRoot = '/private/tmp';
const results = [];
let failed = 0;
function sha(v) { return createHash('sha256').update(v).digest('hex'); }
function rec(ok, name, detail) { results.push({name, ok, detail}); if (!ok) failed++; process.stdout.write((ok ? 'PASS ' : 'FAIL ') + name + '\n'); if (!ok) process.stdout.write(JSON.stringify(detail).slice(0, 1200) + '\n'); }
function runCli(args, cwd) { const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }); let json = null; try { json = JSON.parse(r.stdout); } catch {} return {status: r.status, stdout: r.stdout, stderr: r.stderr, json}; }
function runGit(dir, args) { const r = spawnSync('git', args, {cwd: dir, encoding:'utf8'}); if (r.status !== 0) throw new Error('git '+args.join(' ')+' '+r.stderr); return r.stdout.trim(); }
function snapshotTree(dir) {
  const rows = [];
  const walk = (cur, rel) => { for (const name of readdirSync(cur).sort()) { const full = join(cur, name); const r = rel ? rel + '/' + name : name; const st = lstatSync(full); if (st.isSymbolicLink()) rows.push(r + '|link|' + readFileSync(full).toString('hex')); else if (st.isDirectory()) { rows.push(r + '|dir'); walk(full, r); } else rows.push(r + '|file|' + st.size + '|' + sha(readFileSync(full))); } };
  walk(dir, ''); return rows.join('\n');
}
function makeRepo() {
  const dir = mkdtempSync(join(tmpRoot, 'pf-aud-c3-repo-'));
  runGit(dir, ['init', '-q', '-b', 'main']);
  runGit(dir, ['config', 'user.name', 'PF Batch Auditor']);
  runGit(dir, ['config', 'user.email', 'auditor@example.invalid']);
  runGit(dir, ['config', 'commit.gpgsign', 'false']);
  writeFileSync(join(dir, 'seed.txt'), 'seed\n');
  runGit(dir, ['add', 'seed.txt']);
  runGit(dir, ['commit', '-q', '-m', 'seed']);
  return {dir, head: runGit(dir, ['rev-parse', 'HEAD']), tree: runGit(dir, ['rev-parse', 'HEAD^{tree}'])};
}
function buildBook(task, legacy=false) {
  const lines = ['---', 'title: ' + JSON.stringify(task.title), 'doc_type: task', 'status: READY'];
  if (!legacy) { lines.push('plan_version: ' + String(task.plan_version), 'authoring:', '  seat: ' + String(task.authoring.seat), '  output_ref: ' + String(task.authoring.output_ref), '  content_sha256: ' + ZERO); }
  lines.push('---','','# Task book · ' + task.id + ' ' + task.title,'','## Notes','','正文说明：回执中写「待填」只是讨论文字，不是未替换的占位。','All evidence belongs under docs/engineering/evidence/' + task.id + '/.','');
  return lines.join('\n');
}
function signPair(task, book) {
  const draft = JSON.parse(JSON.stringify(task)); draft.authoring.content_sha256 = ZERO;
  const taskZeroRaw = JSON.stringify(draft, null, 2);
  if (!/^  content_sha256: [0-9a-f]{64}$/mu.test(book)) throw new Error('book has no digest line');
  const zeroBook = book.replace(/^(  content_sha256: )[0-9a-f]{64}$/mu, '$1' + ZERO);
  const digest = canonicalAuthoringTaskBookDigest(taskZeroRaw, zeroBook);
  const taskRaw = taskZeroRaw.replace('\"content_sha256\": \"' + ZERO + '\"', '\"content_sha256\": \"' + digest + '\"');
  const bookRaw = book.replace(/^(  content_sha256: )[0-9a-f]{64}$/mu, '$1' + digest);
  return {task: JSON.parse(taskRaw), taskRaw, bookRaw, digest};
}
function createFixture(options={}) {
  const id = options.id || 'PF-TP-AUD-01';
  const repo = makeRepo();
  const task = JSON.parse(REAL_TASK_RAW);
  task.id = id; task.title = 'Fixture task ' + id; task.plan_version = 1; task.role = 'builder'; task.read_only = false;
  task.repo = {...task.repo, path: repo.dir, branch:'main', head: repo.head, tree: repo.tree};
  task.allowed_paths = ['src/fixture-tool.ts', 'tests/fixture-tool.test.ts', 'docs/engineering/evidence/' + id + '/**', 'docs/engineering/tasks/交付-' + id + '.md'];
  task.forbidden_paths = ['.git/**', 'src/cli.ts'];
  task.required_reading = [{path:'AGENTS.md', section:'all'}, {path:'docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json', section:'historical reference'}];
  task.dependencies = ['Read-only historical context: PF-CLI-AUTO-DELIVERY-01.'];
  task.criteria = task.criteria.map((c,i)=>({...c, evidence:'docs/engineering/evidence/' + id + '/C' + (i+1) + '.md'}));
  task.output_schema = {...task.output_schema, receipt:'docs/engineering/tasks/交付-' + id + '.md'};
  task.authoring = {seat:'builder-fixture-seat', output_ref:'builder-fixture-seat/' + id + '/v1', content_sha256: ZERO, waiver:{approval_ref:'fixture-approval', reason:'fixture seat is covered by a recorded waiver', substitute:'builder-fixture-seat'}};
  if (options.patchTask) options.patchTask(task);
  let book = buildBook(task, options.noAuthoring === true);
  if (options.patchBook) book = options.patchBook(book);
  let signed;
  if (options.noAuthoring === true) { delete task.authoring; signed = {task, taskRaw: JSON.stringify(task, null, 2), bookRaw: book, digest:''}; }
  else signed = signPair(task, book);
  const taskPath = join(repo.dir, 'task.json'); const bookPath = join(repo.dir, '任务书-' + id + '.md');
  writeFileSync(taskPath, signed.taskRaw); if (options.writeBook !== false) writeFileSync(bookPath, signed.bookRaw);
  return {id, dir: repo.dir, head: repo.head, task: signed.task, taskRaw: signed.taskRaw, bookRaw: signed.bookRaw, digest: signed.digest, taskPath, bookPath};
}
function resignFixture(fix, mutate) { const task = JSON.parse(fix.taskRaw); mutate(task); const signed = signPair(task, fix.bookRaw); writeFileSync(fix.taskPath, signed.taskRaw); writeFileSync(fix.bookPath, signed.bookRaw); Object.assign(fix, {task:signed.task, taskRaw:signed.taskRaw, bookRaw:signed.bookRaw, digest:signed.digest}); }
function pre(fix, extra=[]) { return runCli(['task', 'preflight', '--task=' + fix.taskPath, '--dir=' + fix.dir, ...extra, '--json'], fix.dir); }
function codes(r) { return (r.json?.findings || []).map(f => f.code); }
function hasFinding(r, code, field) { return (r.json?.findings || []).some(f => f.code === code && (field === undefined || f.field === field)); }
function expectOk(name, r, extraCheck) { rec(r.status === 0 && r.stderr === '' && r.json?.ok === true && (!extraCheck || extraCheck(r)), name, {status:r.status, stderr:r.stderr, json: r.json && {ok:r.json.ok, authoring:r.json.authoring, frozenInputs:r.json.frozenInputs, findings:r.json.findings}}); }
function expectFail(name, r, code) { rec(r.status === 1 && r.stderr === '' && r.json?.ok === false && (!code || codes(r).includes(code)), name, {status:r.status, stderr:r.stderr, codes:codes(r), json:r.json && {ok:r.json.ok, authoring:r.json.authoring, frozenInputs:r.json.frozenInputs}}); }

// --- C3 task preflight: authoring positives and negatives ---
{ const f = createFixture(); const r = pre(f); expectOk('C3-1a valid authoring+waiver exit 0 (boundary author-preflight-only)', r, x => x.json.boundary === 'author-preflight-only' && x.json.authoring.status === 'passed' && x.json.frozenInputs.status === 'skipped' && hasFinding(x,'',undefined) === false); }
{ const f = createFixture(); const r = pre(f); rec(r.json?.authoring?.status === 'passed' && r.json?.authoring?.waiver === true, 'C3-1a2 waiver recognized in authoring report', r.json?.authoring); }
{ const f = createFixture({noAuthoring:true}); const r = pre(f); expectOk('C3-1b no authoring -> skipped (not failed)', r, x => x.json.authoring.status === 'skipped' && x.json.frozenInputs.status === 'skipped'); }
{ const f = createFixture(); rmSync(f.bookPath); const r = pre(f); expectFail('C3-1c missing book -> exit 1 BOOK_MISSING', r, 'BOOK_MISSING'); }
{ const f = createFixture(); writeFileSync(f.bookPath, f.bookRaw.replace(/\n/g, '\r\n')); const r = pre(f); expectFail('C3-1d CRLF book -> exit 1 BOOK_ENCODING_INVALID', r, 'BOOK_ENCODING_INVALID'); }
{ const f = createFixture(); const line = '  content_sha256: ' + f.digest; writeFileSync(f.bookPath, f.bookRaw.replace(line, line + '\n' + line)); const r = pre(f); expectFail('C3-1e duplicate digest line -> exit 1 BOOK_CONTENT_SHA256_DUPLICATE', r, 'BOOK_CONTENT_SHA256_DUPLICATE'); }
{ const f = createFixture(); writeFileSync(f.bookPath, f.bookRaw.replace('## Notes', '## Notez')); const r = pre(f); expectFail('C3-1f one-byte book tamper -> exit 1 AUTHORING_DIGEST_MISMATCH', r, 'AUTHORING_DIGEST_MISMATCH'); }
{ const f = createFixture(); const planning = canonicalPlanningPackageDigest(f.taskRaw); const t = JSON.parse(f.taskRaw); t.authoring.content_sha256 = planning; writeFileSync(f.taskPath, JSON.stringify(t, null, 2)); writeFileSync(f.bookPath, f.bookRaw.replace(/^(  content_sha256: )[0-9a-f]{64}$/mu, '$1' + planning)); const r = pre(f); expectFail('C3-1g planning-only digest masquerade -> exit 1 LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE', r, 'LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE'); }
{ const f = createFixture({patchTask:t => { t.plan_version = 3; }}); const r = pre(f); expectFail('C3-1h output_ref v1 against plan_version 3 -> exit 1 AUTHORING_INVALID', r, 'AUTHORING_INVALID'); rec(hasFinding(r, 'AUTHORING_INVALID', 'authoring.output_ref'), 'C3-1h2 field authoring.output_ref pinpointed', {findings:r.json?.findings}); }
{ const f = createFixture({patchTask:t => { t.objective = 'Objective {{MODEL_SLOT}} before dispatch'; }, patchBook:b => b + '\nRun {{BOOK_COMMAND}} exactly.\n'}); const r = pre(f); expectFail('C3-1i double-brace placeholders -> exit 1 UNRESOLVED_PLACEHOLDER', r, 'UNRESOLVED_PLACEHOLDER'); rec(hasFinding(r,'UNRESOLVED_PLACEHOLDER','task') && hasFinding(r,'UNRESOLVED_PLACEHOLDER','book'), 'C3-1i2 both task and book placeholder fields flagged', {findings:r.json?.findings}); }
{ const f = createFixture({patchTask:t => { t.role = 'auditor'; t.read_only = true; }}); const r = pre(f); expectFail('C3-1j auditor allowed_paths write scope -> exit 1 ROLE_READ_ONLY_PATH', r, 'ROLE_READ_ONLY_PATH'); }
{ const f = createFixture({patchTask:t => { t.criteria[0].evidence = 'docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C1.md'; t.output_schema.receipt = 'docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md'; }}); const r = pre(f); expectFail('C3-1k borrowed prior-task evidence/receipt -> exit 1 STALE_TASK_ID', r, 'STALE_TASK_ID'); rec(hasFinding(r,'STALE_TASK_ID','criteria[0].evidence') && hasFinding(r,'STALE_TASK_ID','output_schema.receipt'), 'C3-1k2 stale fields pinpointed', {findings:r.json?.findings}); }
{ const f = createFixture({patchTask:t => { t.forbidden_paths = ['.git/**', 'src/cli.ts', 'docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/**']; }}); const r = pre(f); expectOk('C3-1l legal historical refs in required_reading/forbidden_paths/dependencies not misflagged', r); }

// --- C3 frozen inputs ---
{ const f = createFixture(); mkdirSync(join(f.dir,'fixtures'),{recursive:true}); const s='#!/bin/sh\ntouch FROZEN_EXECUTED_MARKER\n'; writeFileSync(join(f.dir,'fixtures/frozen.sh'), s); resignFixture(f, t => { t.frozen_inputs = [{path:'fixtures/frozen.sh', sha256:sha(s), note:'frozen script'}]; }); const before = snapshotTree(f.dir); const r = pre(f); rec(r.status === 0 && r.stderr === '' && r.json?.frozenInputs?.status === 'passed' && r.json?.frozenInputs?.checked === 1 && r.json?.frozenInputs?.items?.[0]?.actualSha256 === sha(s) && r.json?.frozenInputs?.items?.[0]?.sources?.[0] === 'task', 'C3-2a task-declared frozen script sha256 match -> passed', {status:r.status, frozenInputs:r.json?.frozenInputs, err:r.stderr}); rec(!existsSync(join(f.dir,'FROZEN_EXECUTED_MARKER')), 'C3-2a2 frozen script was NOT executed', {}); rec(snapshotTree(f.dir) === before, 'C3-2a3 positive preflight zero write (directory snapshot before==after)', {}); }
{ const f = createFixture(); mkdirSync(join(f.dir,'fixtures'),{recursive:true}); writeFileSync(join(f.dir,'fixtures/a.txt'),'A bytes\n'); writeFileSync(join(f.dir,'fixtures/b.txt'),'B bytes\n'); resignFixture(f, t => { t.frozen_inputs = [{path:'fixtures/a.txt', sha256:sha('A bytes\n')}]; }); const inp = join(f.dir,'frozen-inputs.json'); writeFileSync(inp, JSON.stringify({schemaVersion:1, inputs:[{path:'fixtures/b.txt', sha256:sha('B bytes\n')}]})); const r = pre(f, ['--frozen-inputs='+inp]); rec(r.status === 0 && r.json?.frozenInputs?.status === 'passed' && r.json?.frozenInputs?.checked === 2 && r.json?.frozenInputs?.items?.every(i => i.status === 'passed'), 'C3-2b task + --frozen-inputs merge -> passed checked=2', {status:r.status, frozenInputs:r.json?.frozenInputs}); const inp2=join(f.dir,'frozen-conflict.json'); writeFileSync(inp2, JSON.stringify({schemaVersion:1, inputs:[{path:'fixtures/a.txt', sha256:sha('different\n')}]})); const c = pre(f, ['--frozen-inputs='+inp2]); expectFail('C3-2c conflicting dual-source sha256 -> exit 1 FROZEN_INPUT_CONFLICT', c, 'FROZEN_INPUT_CONFLICT'); rec(c.json?.frozenInputs?.status === 'failed', 'C3-2c2 conflict leaves frozenInputs status failed', c.json?.frozenInputs); }
{ const f = createFixture(); resignFixture(f, t => { t.frozen_inputs=[{path:'fixtures/nope.bin', sha256:'a'.repeat(64)}]; }); const r = pre(f); expectFail('C3-2d missing frozen input -> exit 1 FROZEN_INPUT_MISSING', r, 'FROZEN_INPUT_MISSING'); }
{ const f = createFixture(); mkdirSync(join(f.dir,'fixtures'),{recursive:true}); writeFileSync(join(f.dir,'fixtures/data.bin'),'AAAA'); resignFixture(f, t => { t.frozen_inputs=[{path:'fixtures/data.bin', sha256:sha('AAAA')}]; }); writeFileSync(join(f.dir,'fixtures/data.bin'),'AAAB'); const r = pre(f); expectFail('C3-2e one-byte frozen input tamper -> exit 1 FROZEN_INPUT_SHA256_MISMATCH', r, 'FROZEN_INPUT_SHA256_MISMATCH'); }
{ const f = createFixture(); mkdirSync(join(f.dir,'fixtures'),{recursive:true}); writeFileSync(join(f.dir,'fixtures/target.txt'),'target\n'); symlinkSync('target.txt', join(f.dir,'fixtures/link.txt')); resignFixture(f, t => { t.frozen_inputs=[{path:'fixtures/link.txt', sha256:sha('target\n')}]; }); const r = pre(f); expectFail('C3-2f symlink frozen input -> exit 1 FROZEN_INPUT_SYMLINK', r, 'FROZEN_INPUT_SYMLINK'); rec(!codes(r).includes('FROZEN_INPUT_SHA256_MISMATCH'), 'C3-2f2 symlink rejected without following/hash-mismatch', {codes:codes(r)}); }
{ const f = createFixture(); mkdirSync(join(f.dir,'fixtures'),{recursive:true}); writeFileSync(join(f.dir,'fixtures/ok.txt'),'ok\n'); resignFixture(f, t => { t.frozen_inputs=[{path:'../escape.txt',sha256:'a'.repeat(64)},{path:'/etc/passwd',sha256:'a'.repeat(64)},{path:'fixtures/a\u0000b',sha256:'a'.repeat(64)},{path:'fixtures/ok.txt',sha256:'NOT-A-SHA256'}]; }); const r = pre(f); expectFail('C3-2g path traversal/absolute/NUL/malformed sha -> exit 1', r); rec((r.json?.findings||[]).filter(x=>x.code==='FROZEN_INPUT_PATH_INVALID').length===3 && hasFinding(r,'FROZEN_INPUT_SHA256_INVALID','frozen_inputs[3].sha256'), 'C3-2g2 three unsafe paths + bad sha each flagged', {findings:r.json?.findings}); }
{ const f = createFixture(); mkdirSync(join(f.dir,'src'),{recursive:true}); writeFileSync(join(f.dir,'src/fixture-tool.ts'),'writable\n'); resignFixture(f, t => { t.frozen_inputs=[{path:'src/fixture-tool.ts',sha256:sha('writable\n')}]; }); const r = pre(f); expectFail('C3-2h frozen input inside allowed_paths -> exit 1 FROZEN_INPUT_WRITABLE', r, 'FROZEN_INPUT_WRITABLE'); }
{ const f = createFixture(); mkdirSync(join(f.dir,'fixtures'),{recursive:true}); writeFileSync(join(f.dir,'fixtures/frozen.txt'),'readonly bytes\n'); resignFixture(f, t => { t.frozen_inputs=[{path:'fixtures/frozen.txt',sha256:sha('readonly bytes\n')}]; }); const before=snapshotTree(f.dir); const ok=pre(f); const after=snapshotTree(f.dir); rec(ok.status===0 && before===after, 'C3-2i preflight pass leaves directory snapshot 0 diff', {status:ok.status}); writeFileSync(join(f.dir,'fixtures/frozen.txt'),'tampered after snapshot\n'); const b2=snapshotTree(f.dir); const bad=pre(f); rec(bad.status===1 && snapshotTree(f.dir)===b2, 'C3-2i2 preflight fail leaves directory snapshot 0 diff', {status:bad.status}); }

// --- C3 contract compile/check and E2E role-view dispatch ---
function makeContractFixture() {
  const repo = mkdtempSync(join(tmpRoot, 'pf-aud-c3-crepo-'));
  runGit(repo,['init','-q','-b','main']); runGit(repo,['config','user.name','PF Batch Auditor']); runGit(repo,['config','user.email','auditor@example.invalid']); runGit(repo,['config','commit.gpgsign','false']);
  writeFileSync(join(repo,'source.txt'),'source\n'); runGit(repo,['add','source.txt']); runGit(repo,['commit','-q','-m','source']); const sourceHead=runGit(repo,['rev-parse','HEAD']); const sourceTree=runGit(repo,['rev-parse','HEAD^{tree}']);
  writeFileSync(join(repo,'advance.txt'),'advance\n'); runGit(repo,['add','advance.txt']); runGit(repo,['commit','-q','-m','advance']);
  const task = JSON.parse(readFileSync(EXEC_TASK,'utf8')); task.repo = {...task.repo, path:repo, branch:'main', head:sourceHead, tree:sourceTree};
  const signed=signPair(task, readFileSync(EXEC_BOOK,'utf8'));
  const runtime={schemaVersion:1, taskId:signed.task.id, planVersion:signed.task.plan_version, dispatchId:'dispatch-aud-001', role:signed.task.role, workdir:repo, sourceHead, sourceTree, baseline:sourceHead, budget:{approvedMinutes:120,approvedExtensionMinutes:60,approvalRef:'approval-aud-001'}};
  const dir=mkdtempSync(join(tmpRoot,'pf-aud-c3-cwork-')); const taskPath=join(dir,'task.json'), bookPath=join(dir,'book.md'), runtimePath=join(dir,'runtime.json');
  writeFileSync(taskPath, signed.taskRaw); writeFileSync(bookPath, signed.bookRaw); writeFileSync(runtimePath, JSON.stringify(runtime,null,2)+'\n');
  return {repo,dir,taskPath,bookPath,runtimePath,contractPath:join(dir,'contract.md'),viewPath:join(dir,'view.json'),runtime};
}
const cf=makeContractFixture();
const cargs=(out)=>['contract','compile','--task='+cf.taskPath,'--book='+cf.bookPath,'--runtime='+cf.runtimePath,'--out='+out,'--json'];
const toolOut=join(cf.dir,'contract-tool.md');
const tool=spawnSync(process.execPath,[join(D,'src/tools/exec-contract.ts'),...cargs(toolOut).slice(1)],{cwd:cf.dir,encoding:'utf8',maxBuffer:32*1024*1024});
const comp=runCli(cargs(cf.contractPath),cf.dir);
rec(comp.status===0 && comp.stderr==='' && comp.json?.ok===true && tool.status===0, 'C3-3a flow contract compile exit 0 --json stderr empty', {status:comp.status, stderr:comp.stderr, out:comp.stdout.slice(0,240)});
rec(existsSync(cf.contractPath) && existsSync(toolOut) && readFileSync(cf.contractPath).equals(readFileSync(toolOut)), 'C3-3b flow contract compile bytes == node src/tools/exec-contract.ts compile bytes', {contractSha: existsSync(cf.contractPath)?sha(readFileSync(cf.contractPath)):null, toolSha:existsSync(toolOut)?sha(readFileSync(toolOut)):null});
const cBefore=readFileSync(cf.contractPath); const exists=runCli(cargs(cf.contractPath),cf.dir); rec(exists.status===2 && exists.stderr==='' && exists.json?.error?.code==='OUTPUT_EXISTS' && readFileSync(cf.contractPath).equals(cBefore), 'C3-3c existing --out without --force exit 2 OUTPUT_EXISTS, bytes unchanged', {status:exists.status, error:exists.json?.error});
const ck=runCli(['contract','check','--task='+cf.taskPath,'--book='+cf.bookPath,'--runtime='+cf.runtimePath,'--contract='+cf.contractPath,'--json'],cf.dir); rec(ck.status===0 && ck.stderr==='' && ck.json?.ok===true, 'C3-3d contract check clean exit 0', {status:ck.status, stderr:ck.stderr, out:ck.stdout.slice(0,200)});
{ const base=readFileSync(cf.contractPath,'utf8'); const tam=base.replace('src/core/exec-contract.ts','src/core/exec-contractX.ts'); rec(tam!==base,'C3-3e0 core drift mutation actually changed bytes',{}); const tp=join(cf.dir,'tampered.md'); writeFileSync(tp,tam); const r=runCli(['contract','check','--task='+cf.taskPath,'--book='+cf.bookPath,'--runtime='+cf.runtimePath,'--contract='+tp,'--json'],cf.dir); expectFail('C3-3e contract core drift -> check exit 1 CONTRACT_DRIFT', r, 'CONTRACT_DRIFT'); }
{ const rp=join(cf.dir,'runtime-drift.json'); writeFileSync(rp, JSON.stringify({...cf.runtime, dispatchId:'dispatch-aud-002'},null,2)+'\n'); const r=runCli(['contract','check','--task='+cf.taskPath,'--book='+cf.bookPath,'--runtime='+rp,'--contract='+cf.contractPath,'--json'],cf.dir); expectFail('C3-3f runtime drift -> check exit 1 CONTRACT_DRIFT', r, 'CONTRACT_DRIFT'); }
{ const supp=join(cf.dir,'supp.md'); writeFileSync(supp,'supplement original bytes\n'); const out=join(cf.dir,'with-supp.md'); const r=runCli([...cargs(out),'--supplement='+supp],cf.dir); rec(r.status===0,'C3-3g0 compile with supplement exit 0',{status:r.status,out:r.stdout.slice(0,200)}); const c=runCli(['contract','check','--task='+cf.taskPath,'--book='+cf.bookPath,'--runtime='+cf.runtimePath,'--contract='+out,'--supplement='+supp,'--json'],cf.dir); rec(c.status===0,'C3-3g1 check clean with supplement exit 0',{status:c.status}); writeFileSync(supp,'supplement edited bytes\n'); const d=runCli(['contract','check','--task='+cf.taskPath,'--book='+cf.bookPath,'--runtime='+cf.runtimePath,'--contract='+out,'--supplement='+supp,'--json'],cf.dir); expectFail('C3-3g2 edited supplement -> check exit 1 CONTRACT_DRIFT', d, 'CONTRACT_DRIFT'); }
const rv=runCli(['role-view','compile','--contract='+cf.contractPath,'--role=builder','--out='+cf.viewPath,'--json'],cf.dir); rec(rv.status===0 && rv.stderr==='' && rv.json?.ok===true && existsSync(cf.viewPath), 'C3-4a flow role-view compile accepts flow contract output exit 0', {status:rv.status, stderr:rv.stderr, out:rv.stdout.slice(0,200)});
const d=runCli(['dispatch','--task='+cf.taskPath,'--book='+cf.bookPath,'--prompt-format=role-view','--exec-contract='+cf.contractPath],cf.dir);
rec(d.status===0 && Buffer.from(d.stdout,'utf8').equals(readFileSync(cf.viewPath)), 'C3-4b dispatch role-view exit 0 and prompt bytes == role view file bytes', {status:d.status, stderr:d.stderr, stdoutLen:Buffer.byteLength(d.stdout), viewLen: readFileSync(cf.viewPath).length, shaPrompt:sha(Buffer.from(d.stdout,'utf8')), shaView:sha(readFileSync(cf.viewPath))});

process.stdout.write('SUMMARY ' + JSON.stringify({total:results.length, failed}) + '\n');
writeFileSync('/private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c3-results.json', JSON.stringify(results, null, 2));
process.exitCode = failed ? 1 : 0;
function rmSyncSafe(p) { try { writeFileSync(p, ''); } catch {} }
