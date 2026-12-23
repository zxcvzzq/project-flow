import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, lstatSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
const { RECEIPT_HELPER_SCOPE_NOTE } = await import(pathToFileURL(join('/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wave2/src/core/receipt-helper.ts')).href);

const WT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wave2';
const CLI = join(WT, 'src/cli.ts');
const TOOL = join(WT, 'src/tools/receipt-helper.ts');
const results = [];
function check(name, cond, detail) {
  results.push({ name, ok: !!cond, detail });
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (cond ? '' : ' :: ' + JSON.stringify(detail).slice(0, 600)));
}
function cli(args, cwd, extraEnv = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...extraEnv } });
  let json = null; try { json = JSON.parse(r.stdout); } catch {}
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json };
}
function git(dir, args) {
  const r = spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('git ' + args.join(' ') + ' failed: ' + r.stderr);
  return r.stdout.trim();
}
function commitAll(dir, msg) {
  git(dir, ['add', '-A']);
  const r = spawnSync('git', ['-c', 'commit.gpgsign=false', 'commit', '-q', '-m', msg], { cwd: dir, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('commit failed: ' + r.stderr);
  return git(dir, ['rev-parse', 'HEAD']);
}
function snapshotTree(dir) {
  const entries = {};
  const visit = (cur, prefix) => {
    for (const e of readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name === '.git') continue;
      const full = join(cur, e.name); const rel = prefix ? prefix + '/' + e.name : e.name;
      const st = lstatSync(full);
      if (st.isDirectory()) visit(full, rel);
      else if (st.isSymbolicLink()) entries[rel] = 'symlink';
      else entries[rel] = createHash('sha256').update(readFileSync(full)).digest('hex');
    }
  };
  visit(dir, '');
  return entries;
}
const DEFAULT_SECTION_ORDER = ['一句话结果','变更文件','逐条判据结论','验证证据','未验证','自决记录','需要人工复核','需要决定','经验系统交付检查','本次发现'];
const SECTION_CONTENT = {
  '一句话结果': '交付检查临时夹具完成，等待复核。',
  '变更文件': '- \`src/allowed.ts\`',
  '逐条判据结论': '| Criterion | Verdict | Evidence |\n|---|---|---|\n| C1 | passed | fixture |\n| C2 | passed | fixture |',
  '验证证据': 'node --test 先红 exit 1，后绿 exit 0。',
  '未验证': '无','自决记录': '无','需要人工复核': '无','需要决定': '无','经验系统交付检查': 'fixture experience record adopted.','本次发现': '无新增',
};
function buildReceipt(head, order = DEFAULT_SECTION_ORDER) {
  const lines = ['---','title: 交付夹具 T-DELIVERY','doc_type: delivery_receipt','status: READY_FOR_REVIEW','owner: builder-fixture','last_verified: 2026-12-23','verified_against: ' + head,'---',''];
  for (const t of order) lines.push('## ' + t, SECTION_CONTENT[t], '');
  return lines.join('\n');
}
function defaultTask(dir, head) {
  return {
    id: 'T-DELIVERY', title: 'Delivery check fixture', plan_version: 1, role: 'builder', owner: 'builder-fixture',
    reviewer: 'lead', risk: 'L2', review_level: 'L2', read_only: false,
    repo: { path: dir, head, branch: 'main' },
    objective: 'Exercise delivery check mechanically without network or models.',
    dependencies: [], required_reading: [],
    allowed_paths: ['src/allowed.ts','src/extra.ts','docs/guide.md','docs/engineering/evidence/T-DELIVERY/**','docs/engineering/tasks/交付-T-DELIVERY.md'],
    forbidden_paths: ['.git/**','src/forbidden.ts','docs/engineering/tasks/T-DELIVERY.task.json'],
    criteria: [{ id: 'C1', statement: 'first fixture criterion', evidence: 'docs/engineering/evidence/T-DELIVERY/C1.md' }, { id: 'C2', statement: 'second fixture criterion', evidence: 'docs/engineering/evidence/T-DELIVERY/C2.md' }],
    non_goals: [], red_lines: [], self_check: {}, experience: { note: 'fixture experience record' },
    doc_impact: { note: 'fixture has no required document update' },
    output_schema: { sections: [...DEFAULT_SECTION_ORDER], columns: ['Criterion', 'Verdict', 'Evidence'] },
  };
}
function mkFixture(opts = {}) {
  const dir = mkdtempSync('/private/tmp/pf-cli-auto-batch-aud.7Hdvwa/fx-c2-');
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['config', 'user.name', 'Audit Fixture']); git(dir, ['config', 'user.email', 'audit@example.invalid']);
  git(dir, ['config', 'commit.gpgsign', 'false']); git(dir, ['config', 'core.quotePath', 'false']);
  const w = (rel, data) => { const p = join(dir, rel); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
  w('src/allowed.ts', 'export const allowed = 1;\n'); w('src/extra.ts', 'export const extra = 1;\n'); w('src/forbidden.ts', 'export const forbidden = 1;\n'); w('docs/guide.md', '# Guide\n\nInitial guide.\n');
  const headA = commitAll(dir, 'fixture initial files');
  const task = defaultTask(dir, headA); if (opts.taskMutator) opts.taskMutator(task);
  const taskPath = join(dir, 'docs/engineering/tasks/T-DELIVERY.task.json');
  w('docs/engineering/tasks/T-DELIVERY.task.json', JSON.stringify(task, null, 2) + '\n');
  const base = commitAll(dir, 'fixture setup');
  w('src/allowed.ts', 'export const allowed = 2;\n');
  const receiptPath = join(dir, 'docs/engineering/tasks/交付-T-DELIVERY.md');
  let receipt = buildReceipt(headA); if (opts.receiptMutator) receipt = opts.receiptMutator(receipt);
  w('docs/engineering/tasks/交付-T-DELIVERY.md', receipt);
  return { dir, base, headA, taskPath, receiptPath, w };
}
function delivery(f, extra = []) {
  return cli(['delivery', 'check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--base=' + f.base, '--dir=' + f.dir, ...extra, '--json'], f.dir);
}

// --- C2 part 1: receipt skeleton parity & overwrite ---
{
  const f = mkFixture();
  const out1 = join(f.dir, 'skeleton-flow.md'); const out2 = join(f.dir, 'skeleton-tool.md');
  const a = cli(['receipt', 'skeleton', '--task=' + f.taskPath, '--out=' + out1, '--json'], f.dir);
  const b = spawnSync(process.execPath, [TOOL, 'skeleton', '--task=' + f.taskPath, '--out=' + out2, '--json'], { cwd: f.dir, encoding: 'utf8' });
  check('C2-1a flow receipt skeleton exit 0', a.status === 0, { status: a.status, stderr: a.stderr.slice(0, 200), out: a.stdout.slice(0, 200) });
  check('C2-1b tool receipt-helper skeleton exit 0', b.status === 0, { status: b.status, stderr: b.stderr.slice(0, 200) });
  const b1 = readFileSync(out1), b2 = readFileSync(out2);
  check('C2-1c skeletons byte-identical', b1.equals(b2), { len1: b1.length, len2: b2.length });
  const txt = b1.toString('utf8');
  check('C2-1d skeleton is all 待填 / no pre-filled verdict', txt.includes('待填') && !/ACCEPTED|CHANGES_REQUESTED|READY_FOR_REVIEW/.test(txt.split('---').slice(2).join('---')), { hint: txt.slice(0, 400) });
  writeFileSync(out1, 'OLD-PROTECTED\n');
  const c = cli(['receipt', 'skeleton', '--task=' + f.taskPath, '--out=' + out1, '--json'], f.dir);
  check('C2-1e existing --out without --force exit 2', c.status === 2, { status: c.status, stdout: c.stdout.slice(0, 200) });
  check('C2-1f existing file untouched', readFileSync(out1, 'utf8') === 'OLD-PROTECTED\n', {});
  const d = cli(['receipt', 'skeleton', '--task=' + f.taskPath, '--out=' + out1, '--force', '--json'], f.dir);
  check('C2-1g --force replaces atomically and equals tool bytes', d.status === 0 && readFileSync(out1).equals(b2), { status: d.status, stderr: d.stderr.slice(0, 200) });

  // --- C2 part 2: receipt check ---
  const sk = cli(['receipt', 'check', '--task=' + f.taskPath, '--receipt=' + out1, '--json'], f.dir);
  check('C2-2a receipt check unfilled skeleton exit 1', sk.status === 1 && sk.stderr === '' && sk.json && sk.json.ok === false, { status: sk.status, stderr: sk.stderr.slice(0, 100), out: sk.stdout.slice(0, 300) });
  const ok = cli(['receipt', 'check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--json'], f.dir);
  check('C2-2b compliant receipt exit 0', ok.status === 0 && ok.stderr === '' && ok.json && ok.json.ok === true, { status: ok.status, stderr: ok.stderr.slice(0, 100), out: ok.stdout.slice(0, 300) });
  check('C2-2c scopeNote equals full core RECEIPT_HELPER_SCOPE_NOTE', ok.json && ok.json.scopeNote === RECEIPT_HELPER_SCOPE_NOTE && RECEIPT_HELPER_SCOPE_NOTE.length > 20, { keys: ok.json ? Object.keys(ok.json) : null, gotLen: ok.json?.scopeNote?.length, expectedLen: RECEIPT_HELPER_SCOPE_NOTE.length });
  const orig = readFileSync(f.receiptPath, 'utf8');
  const cap = join(f.dir, 'stdout-cap.txt'); writeFileSync(cap, orig + '\n');
  const mm = cli(['receipt', 'check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--stdout=' + cap, '--json'], f.dir);
  const finding = mm.json && Array.isArray(mm.json.findings) ? mm.json.findings.find(x => x.code === 'STDOUT_MISMATCH') : null;
  check('C2-2d trailing newline diff gives STDOUT_MISMATCH with 0-based offset and 1-based line', mm.status === 1 && finding && finding.offset === Buffer.byteLength(orig) && finding.line >= 1, { status: mm.status, finding });
}

// --- C2 part 3: delivery positive / negatives / legacy / snapshot ---
{
  const f = mkFixture(); const before = snapshotTree(f.dir);
  const r = delivery(f);
  const after = snapshotTree(f.dir);
  const j = r.json;
  check('C2-3a delivery positive exit 0', r.status === 0 && r.stderr === '' && j && j.ok === true, { status: r.status, stderr: r.stderr.slice(0, 200), out: r.stdout.slice(0, 500) });
  check('C2-3b boundary mechanical-preflight-only', j && j.boundary === 'mechanical-preflight-only', { boundary: j && j.boundary });
  check('C2-3c all four steps passed', j && j.steps && ['taskValidate','receiptPreflight','checkReturn','gitDiffCheck'].every(k => j.steps[k] && j.steps[k].status === 'passed'), { steps: j && Object.fromEntries(Object.entries(j.steps || {}).map(([k,v]) => [k, v.status])) });
  check('C2-3d delivery check leaves tree byte-identical', Object.keys(before).length === Object.keys(after).length && Object.keys(before).every(k => before[k] === after[k]), { beforeCount: Object.keys(before).length });
  const r2 = cli(['receipt', 'check', '--task=' + f.taskPath, '--receipt=' + f.receiptPath, '--json'], f.dir);
  const after2 = snapshotTree(f.dir);
  check('C2-3e receipt check leaves tree byte-identical', r2.status === 0 && Object.keys(before).length === Object.keys(after2).length && Object.keys(before).every(k => before[k] === after2[k]), {});

  const neg = (name, opts, mutate, fn) => {
    const g = mkFixture(opts); if (mutate) mutate(g);
    const x = delivery(g);
    const jj = x.json || {};
    const statuses = jj.steps ? Object.fromEntries(Object.entries(jj.steps).map(([k, v]) => [k, v.status])) : {};
    check(name, x.status === 1 && jj.ok === false && x.stderr === '', { exit: x.status, stderr: x.stderr.slice(0, 100), statuses, findings: jj.steps && { tv: jj.steps.taskValidate.errors?.map(e=>e.code), rp: jj.steps.receiptPreflight.findings?.map(e=>e.code), cr: jj.steps.checkReturn.errors?.map(e=>e.code), git: jj.steps.gitDiffCheck.exitCode } });
    if (fn) fn(x, g);
    return x;
  };
  neg('C2-3f role/write-set violation (WRITE_SET_EXPANSION) exit 1 with later steps passing', { taskMutator: t => { t.allowed_paths = [...t.allowed_paths, 'src/forbidden.ts']; } }, null, (x) => {
    const jj = x.json; check('C2-3f.1 taskValidate fails WRITE_SET_EXPANSION and later steps passed', jj.steps.taskValidate.errors.some(e => e.code === 'WRITE_SET_EXPANSION') && jj.steps.receiptPreflight.status === 'passed' && jj.steps.checkReturn.status === 'passed' && jj.steps.gitDiffCheck.status === 'passed', { statuses: Object.fromEntries(Object.entries(jj.steps).map(([k,v])=>[k,v.status])) });
  });
  neg('C2-3g missing receipt section exit 1', { receiptMutator: s => s.replace('## 未验证\n', '## 未记录\n') }, null, (x) => {
    const s = x.json.steps; check('C2-3g.1 SECTION_MISSING + checkReturn failed + git passed', s.receiptPreflight.findings.some(f => f.code === 'SECTION_MISSING') && s.checkReturn.status === 'failed' && s.gitDiffCheck.status === 'passed', { s: s.receiptPreflight.findings.map(f=>f.code) });
  });
  neg('C2-3h damaged frontmatter (missing title) exit 1', { receiptMutator: s => s.replace('title: 交付夹具 T-DELIVERY\n', '') }, null, (x) => {
    const s = x.json.steps; check('C2-3h.1 receiptPreflight failed and git still passed', s.receiptPreflight.status === 'failed' && s.gitDiffCheck.status === 'passed', { rp: s.receiptPreflight.findings.map(f=>f.code) });
  });
  neg('C2-3i undeclared tracked change CR-12 exit 1', {}, g => { g.w('src/extra.ts', 'export const extra = 99;\n'); }, (x) => {
    const s = x.json.steps; check('C2-3i.1 checkReturn failed and git still passed', s.checkReturn.status === 'failed' && s.gitDiffCheck.status === 'passed', { cr: s.checkReturn.findings.map(e=>e.rule) });
  });
  neg('C2-3j DOC-01 missing declared doc exit 1', { taskMutator: t => { t.doc_impact = { update: ['docs/guide.md'] }; } }, null, (x) => {
    const s = x.json.steps; check('C2-3j.1 checkReturn reports DOC-01', s.checkReturn.findings.some(e=>e.rule === 'DOC-01'), { cr: s.checkReturn.findings.map(e=>e.rule) });
  });
  neg('C2-3k stdout byte mismatch exit 1', {}, g => { writeFileSync(join(g.dir, 'cap.txt'), readFileSync(g.receiptPath, 'utf8') + ' '); }, (x) => {});
  {
    const g = mkFixture(); writeFileSync(join(g.dir, 'cap.txt'), readFileSync(g.receiptPath, 'utf8') + ' ');
    const x = delivery(g, ['--stdout=' + join(g.dir, 'cap.txt')]);
    check('C2-3k.1 delivery --stdout mismatch exit 1 STDOUT_MISMATCH', x.status === 1 && x.json.steps.receiptPreflight.findings.some(f=>f.code === 'STDOUT_MISMATCH'), { exit: x.status, codes: x.json.steps.receiptPreflight.findings.map(f=>f.code) });
  }
  neg('C2-3l trailing whitespace mapped git exit 2 -> delivery exit 1', {}, g => { g.w('src/allowed.ts', 'export const allowed = 2;   \n'); }, (x) => {
    const s = x.json.steps; check('C2-3l.1 gitDiffCheck status failed exitCode 2; other three pass', s.gitDiffCheck.status === 'failed' && s.gitDiffCheck.exitCode === 2 && s.taskValidate.status === 'passed' && s.receiptPreflight.status === 'passed' && s.checkReturn.status === 'passed' && Array.isArray(s.gitDiffCheck.hits) && s.gitDiffCheck.hits.length > 0, { gd: s.gitDiffCheck });
  });
  neg('C2-3m conflict marker mapped git exit 2 -> delivery exit 1', {}, g => { g.w('src/allowed.ts', 'export const allowed = 2;\n<<<<<<< HEAD\n'); }, (x) => {
    const s = x.json.steps; const hit = s.gitDiffCheck.hits && s.gitDiffCheck.hits.some(h => /conflict/i.test(h.message || ''));
    check('C2-3m.1 gitDiffCheck conflict marker hit, exit 2, others pass', s.gitDiffCheck.status === 'failed' && s.gitDiffCheck.exitCode === 2 && hit && s.taskValidate.status === 'passed' && s.receiptPreflight.status === 'passed' && s.checkReturn.status === 'passed', { gd: s.gitDiffCheck });
  });

  // legacy no output_schema without --stdout -> skipped
  const leg = mkFixture({ taskMutator: t => { delete t.output_schema; } });
  const lr = delivery(leg);
  check('C2-4a legacy no output_schema -> receiptPreflight skipped, not passed, overall exit 0', lr.status === 0 && lr.json.steps.receiptPreflight.status === 'skipped' && lr.json.steps.receiptPreflight.ok !== true, { exit: lr.status, rp: lr.json.steps.receiptPreflight && { status: lr.json.steps.receiptPreflight.status, ok: lr.json.steps.receiptPreflight.ok, reason: lr.json.steps.receiptPreflight.reason }, warnings: lr.json.warnings && lr.json.warnings.slice(0,2) });
  check('C2-4a.1 --json stderr empty for legacy run', lr.stderr === '', { stderr: lr.stderr.slice(0,200) });
  const ls = delivery(leg, ['--stdout=' + join(leg.dir, 'cap.txt')]);
  check('C2-4b legacy + --stdout -> exit 2', ls.status === 2 && ls.stderr === '' && ls.json.ok === false, { exit: ls.status, stderr: ls.stderr.slice(0,100), out: ls.stdout.slice(0,200) });
  check('C2-4c delivery warnings array present (complete passthrough object)', Array.isArray(lr.json.warnings), { warningsCount: lr.json.warnings ? lr.json.warnings.length : null });
}
// --- C2 part 4: non-blocking warnings passthrough parity ---
{
  const wf = mkFixture({
    taskMutator: t => { delete t.output_schema; delete t.doc_impact; },
    receiptMutator: s => { const a = s.split('\n'); const i = a.indexOf('## 自决记录'); a.splice(i, 2); return a.join('\n'); },
  });
  const dr = delivery(wf);
  const cr = cli(['check-return','--task=' + wf.taskPath,'--receipt=' + wf.receiptPath,'--repo=' + wf.dir,'--base=' + wf.base,'--json'], wf.dir);
  check('C2-4d direct check-return exit 0 (warnings on stderr)', cr.status === 0 && cr.json && cr.json.ok === true && cr.stderr.length > 0, { status: cr.status, stderr: cr.stderr.slice(0,100), out: cr.stdout.slice(0,500) });
  const cw = cr.stderr.split('\n').filter(line => line.startsWith('Warning: '));
  const dw = dr.json ? dr.json.warnings : [];
  check('C2-4d2 direct check-return emits its warnings on legacy stderr (OP-002)', cw.length > 0 && cr.json.summary.warnings === 0, { cw, summary: cr.json && cr.json.summary });
  check('C2-4e delivery preserves checkReturn warnings exactly', JSON.stringify(dr.json && dr.json.steps.checkReturn.warnings) === JSON.stringify(cw), { cw, scw: dr.json && dr.json.steps.checkReturn.warnings });
  check('C2-4f delivery top-level warnings contains all checkReturn + taskValidate warnings without loss', Array.isArray(dw) && cw.every(w => dw.includes(w)) && dr.json.steps.taskValidate.warnings.every(w => dw.includes(w)), { dw, tvw: dr.json && dr.json.steps.taskValidate.warnings });
  check('C2-4g warning delivery exits 0, --json stderr empty', dr.status === 0 && dr.stderr === '' && dr.json.ok === true && dr.json.skippedSteps.includes('receiptPreflight'), { exit: dr.status, stderr: dr.stderr.slice(0,100), skipped: dr.json.skippedSteps });
}
console.log('SUMMARY ' + JSON.stringify({ total: results.length, failed: results.filter(r => !r.ok).length }));
writeFileSync('/private/tmp/pf-cli-auto-batch-aud.7Hdvwa/c2-results.json', JSON.stringify(results, null, 2));
process.exit(results.every(r => r.ok) ? 0 : 1);