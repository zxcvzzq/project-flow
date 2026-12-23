
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';

const ROOT = '/Applications/My_everything/dsh/project-flow';
const WT = process.env.AUD_D_WORKTREE || path.join(ROOT, '.worktrees', 'pf-dock-progress-tab-01');
const pkg = path.join(WT, 'dsh-pf-route-config');
const realCli = path.join(WT, 'src', 'cli.ts');
const { inspectProgressConfig, projectProgressForPanel, createProgressService } = await import(pathToFileURL(path.join(pkg, 'src', 'progress-service.js')).href);
const { apply } = await import(pathToFileURL(path.join(pkg, 'index.js')).href);

const startedAt = new Date().toISOString();
const results = [];
let passed = 0;
let failed = 0;
function section(title) { console.log('\n===== ' + title + ' ====='); }
function check(name, cond, detail) {
  if (cond) { passed += 1; console.log('PASS ' + name + (detail === undefined ? '' : ' :: ' + detail)); }
  else { failed += 1; console.log('FAIL ' + name + (detail === undefined ? '' : ' :: ' + detail)); }
  results.push({ name, ok: Boolean(cond), detail });
}
function summary(label, data) { console.log(label + ' ' + JSON.stringify(data)); }

const PROJECT_ROOTS = [];
function mkProject(label) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-aud-c2-' + label + '-'));
  fs.chmodSync(root, 0o700);
  const project = path.join(root, 'project');
  fs.mkdirSync(project, { mode: 0o700 });
  fs.chmodSync(project, 0o700);
  PROJECT_ROOTS.push(root);
  return { root, project };
}
function put(root, rel, content, mode = 0o644) {
  const abs = path.join(root, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, { mode });
  fs.chmodSync(abs, mode);
  return abs;
}
const ZERO = '0'.repeat(40);
function task(project, id, role = 'builder', deps = []) {
  put(project, 'docs/engineering/tasks/' + id + '.task.json', JSON.stringify({ id, title: 'Fixture task ' + id, role, depends_on_steps: deps }, null, 2) + '\n');
}
function delivery(project, id) {
  put(project, 'docs/engineering/tasks/交付-' + id + '.md',
    '---\ntitle: Delivery ' + id + '\ndoc_type: delivery_receipt\nstatus: READY_FOR_REVIEW\nowner: builder-fixture\nlast_verified: 2026-12-24\nverified_against: ' + ZERO + '\n---\n\n# Delivery ' + id + '\n');
}
function auditReceipt(project, id, conclusion) {
  put(project, 'docs/engineering/tasks/交付-' + id + '.md',
    '---\ntitle: Audit ' + id + '\ndoc_type: delivery_receipt\nstatus: AUDITED\nowner: auditor-fixture\nlast_verified: 2026-12-24\nverified_against: ' + ZERO + '\n---\n\n## Review conclusion\n\n' + conclusion + '\n\n## Findings\n\n无\n');
}
function review(project, id, status = 'ACCEPTED', date = '2026-12-24') {
  put(project, 'docs/engineering/review/审查-' + id + '-' + date + '.md',
    '---\ntitle: Review ' + id + '\ndoc_type: review\nstatus: ' + status + '\nowner: reviewer-fixture\nlast_verified: ' + date + '\nverified_against: ' + ZERO + '\n---\n\n# Review ' + id + '\n');
}
function brokenReview(project, name) {
  put(project, 'docs/engineering/review/审查-' + name + '-2026-12-24.md', '# Review without front matter\n');
}
function plan(project, ids, dirName = 'next-phase-20261224') {
  const lines = ['# Fixture plan', '', '| ID | Package |', '| --- | --- |'];
  for (const id of ids) lines.push('| ' + id + ' | docs/engineering/tasks/' + id + '.task.json |');
  put(project, 'docs/engineering/plans/' + dirName + '/README.md', lines.join('\n') + '\n');
}
function gitInit(project) {
  execFileSync('git', ['init', '-q'], { cwd: project, stdio: 'pipe' });
  execFileSync('git', ['-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', 'add', '.'], { cwd: project, stdio: 'pipe' });
  execFileSync('git', ['-c', 'user.email=fixture@example.invalid', '-c', 'user.name=Fixture', 'commit', '-q', '-m', 'fixture'], { cwd: project, stdio: 'pipe' });
}
function runCli(project, scope = 'all', limit = 5) {
  const out = execFileSync(process.execPath, [realCli, 'progress', '--dir=' + project, '--review-scope=' + scope, '--review-limit=' + String(limit), '--json'], {
    encoding: 'utf8', timeout: 60000, maxBuffer: 4 * 1024 * 1024,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' },
  });
  return JSON.parse(out);
}
function treeSnapshot(root) {
  const rows = [];
  const walk = (dir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(root, abs).split(path.sep).join('/');
      const st = fs.lstatSync(abs);
      if (entry.isSymbolicLink()) rows.push('L ' + rel + ' -> ' + fs.readlinkSync(abs));
      else if (entry.isDirectory()) { rows.push('D ' + rel + ' mode=' + (st.mode & 0o777).toString(8)); walk(abs); }
      else if (entry.isFile()) rows.push('F ' + rel + ' mode=' + (st.mode & 0o777).toString(8) + ' size=' + st.size + ' sha256=' + crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex'));
    }
  };
  walk(root);
  return crypto.createHash('sha256').update(rows.join('\n')).digest('hex');
}
function allStrings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const item of value) allStrings(item, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) allStrings(v, out);
  return out;
}
function assertNoHostPath(label, view, forbidden) {
  const text = JSON.stringify(view);
  let ok = true;
  const hits = [];
  for (const needle of forbidden) {
    if (typeof needle === 'string' && needle.length > 1 && text.includes(needle)) { ok = false; hits.push(needle); }
  }
  for (const s of allStrings(view)) {
    if (/(^|[^A-Za-z0-9._-])\/(Applications|Users|private|var|tmp)\b/.test(s)) { ok = false; hits.push('absolute-looking: ' + s); }
  }
  check(label + ': no host absolute path in serialized view', ok, hits.length ? JSON.stringify(hits).slice(0, 400) : 'none');
}

const owner = (over = {}) => ({ callerId: 'owner-fixture', authenticated: true, active: true, sameOrigin: true, principalKind: 'owner', ...over });

function makeReq(method, url, headers, body) {
  const req = Readable.from(body === undefined ? [] : [Buffer.from(body, 'utf8')]);
  req.method = method;
  req.url = url;
  req.headers = headers;
  return req;
}
function makeRes() {
  return {
    statusCode: 0, headers: {}, body: '', writableEnded: false, destroyed: false,
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = String(v); },
    writeHead(status, headers = {}) { this.statusCode = status; for (const [k, v] of Object.entries(headers)) this.headers[String(k).toLowerCase()] = String(v); return this; },
    end(chunk) { if (chunk !== undefined) this.body += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8'); this.writableEnded = true; return this; },
  };
}
const OWNER_PEER = { id: 'owner-peer', principal: { kind: 'owner' }, signal: { aborted: false } };
function authHeaders(extra = {}) {
  return { host: '127.0.0.1:54508', cookie: 'dsh-auth-fixture=ok', 'x-pf-route-ui': 'conversation.input.dock', 'sec-fetch-site': 'same-origin', ...extra };
}
const ENV_KEYS = ['PF_PROGRESS_PROJECT_DIR', 'PF_PROGRESS_CLI_ENTRY', 'PF_ROUTE_MODELS_PATH'];
function mount(patch) {
  const prev = {};
  for (const key of ENV_KEYS) {
    prev[key] = process.env[key];
    if (patch[key] === undefined) delete process.env[key]; else process.env[key] = patch[key];
  }
  let registration = null;
  let toolsTouched = false;
  const ctx = {
    inject(names, cb) { cb({ webServer: { protocol: 'http:', register(reg) { registration = reg; } } }); },
    effect() {},
  };
  Object.defineProperty(ctx, 'tools', { get() { toolsTouched = true; throw new Error('ctx.tools must not be accessed'); } });
  try { apply(ctx); } finally {
    for (const key of ENV_KEYS) { if (prev[key] === undefined) delete process.env[key]; else process.env[key] = prev[key]; }
  }
  if (!registration) throw new Error('no web server registration');
  return { registration, get toolsTouched() { return toolsTouched; } };
}
async function invoke(reg, opt = {}) {
  const method = opt.method ?? 'GET';
  const url = opt.url ?? '/pf-route-config/progress';
  const headers = opt.headers ?? authHeaders(method === 'POST' ? { origin: 'http://127.0.0.1:54508' } : {});
  const req = makeReq(method, url, headers, opt.body);
  const res = makeRes();
  await reg.handler(req, res, Object.prototype.hasOwnProperty.call(opt, 'peer') ? opt.peer : OWNER_PEER);
  let json = null; try { json = JSON.parse(res.body); } catch {}
  return { status: res.statusCode, headers: res.headers, body: res.body, json };
}

console.log('C2 independent Host/endpoint reproduction');
console.log('started_at=' + startedAt);
console.log('node=' + process.version + ' platform=' + process.platform + ' uid=' + process.getuid());
console.log('D_WORKTREE=' + WT);
console.log('realCli=' + realCli);
console.log('inspect(realCli)=' + JSON.stringify(inspectProgressConfig({ projectDir: os.tmpdir(), cliEntry: realCli })));

// ---------------- fixtures ----------------
section('Fixtures (temp git repos, real public CLI)');
const A = mkProject('known6');
const idsA = ['PF-AUD-A01', 'PF-AUD-A02', 'PF-AUD-A03', 'PF-AUD-A04', 'PF-AUD-A05', 'PF-AUD-A06'];
for (const id of idsA) { task(A.project, id); delivery(A.project, id); review(A.project, id, 'ACCEPTED'); }
brokenReview(A.project, 'PF-AUD-PARTIAL');
auditReceipt(A.project, 'PF-AUD-UNADOPTED', 'ACCEPTED_WITH_LIMITATION');
plan(A.project, idsA);
gitInit(A.project);

const B = mkProject('parallel-change');
const idsB = ['PF-AUD-B01', 'PF-AUD-B02', 'PF-AUD-B03'];
for (const id of idsB) task(B.project, id);
review(B.project, 'PF-AUD-B01', 'CHANGES_REQUESTED');
plan(B.project, idsB);
gitInit(B.project);

const C = mkProject('unknown-plan');
put(C.project, 'docs/engineering/README.md', '# placeholder\n');
gitInit(C.project);

section('Fixture raw flow progress facts');
const rawA = runCli(A.project);
const rawB = runCli(B.project);
const rawC = runCli(C.project);
summary('A raw summary', { plan: rawA.plan.state, planned: rawA.summary.plannedCount, completed: rawA.summary.completedCount, passRate: rawA.reviews.passRate.state, passPercent: rawA.reviews.passRate.percent, unknownCount: rawA.reviews.passRate.unknownCount, unadopted: rawA.reviews.unadoptedAuditReceipts.map(x => x.taskId + ':' + x.auditConclusion), tasks: rawA.tasks.map(t => t.id + ':' + t.status).join(',') });
summary('B raw summary', { plan: rawB.plan.state, planned: rawB.summary.plannedCount, changesRequested: rawB.summary.changesRequestedCount, ready: rawB.summary.readyCount, nextParallel: rawB.summary.nextParallel, next: rawB.next.map(t => t.id + ':' + t.status), current: rawB.current.map(t => t.id + ':' + t.status), passRate: rawB.reviews.passRate.state });
summary('C raw summary', { plan: rawC.plan.state, planReason: rawC.plan.reason, planned: rawC.summary.plannedCount, completed: rawC.summary.completedCount, completionRate: rawC.summary.completionRate.state, passRate: rawC.reviews.passRate.state, passReason: rawC.reviews.passRate.reason });
check('fixture A raw: 6/6 completed', rawA.summary.plannedCount === 6 && rawA.summary.completedCount === 6 && rawA.tasks.every(t => t.status === 'completed'));
check('fixture A raw: passRate partial (unknown review present)', rawA.reviews.passRate.state === 'partial' && rawA.reviews.passRate.unknownCount === 1 && rawA.reviews.passRate.percent === 100);
check('fixture A raw: unadopted audit receipt', rawA.reviews.unadoptedAuditReceipts.some(x => x.taskId === 'PF-AUD-UNADOPTED' && x.auditConclusion === 'ACCEPTED_WITH_LIMITATION'));
check('fixture B raw: changes_requested + parallel ready', rawB.summary.changesRequestedCount === 1 && rawB.summary.readyCount === 2 && rawB.summary.nextParallel === true && rawB.next.length === 2);
check('fixture C raw: plan unknown + passRate unknown', rawC.plan.state === 'unknown' && rawC.summary.plannedCount === null && rawC.reviews.passRate.state === 'unknown');

// ---------------- projection consistency ----------------
section('Service projection vs direct flow progress (fixture A)');
const configA = inspectProgressConfig({ projectDir: A.project, cliEntry: realCli });
check('inspectProgressConfig accepts real repo CLI and temp project', configA.safe === true, JSON.stringify(configA));
const serviceA = createProgressService({ projectDir: A.project, cliEntry: realCli, timeoutMs: 60000 });
const beforeA = treeSnapshot(A.project);
const resA = await serviceA.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 });
if (!resA.ok) console.log('A service error: ' + JSON.stringify(resA));
check('A service getProgress ok (200)', resA.ok === true && resA.status === 200 && Boolean(resA.progress));
const viewA = resA.progress;
console.log('A projected summary: ' + JSON.stringify({ plan: viewA.plan.state, planned: viewA.summary.plannedCount, completed: viewA.summary.completedCount, completionRate: viewA.summary.completionRate.state, nextParallel: viewA.summary.nextParallel, passRate: viewA.reviews.passRate.state, passPercent: viewA.reviews.passRate.percent, unknownCount: viewA.reviews.passRate.unknownCount, unadopted: viewA.reviews.unadoptedAuditReceipts }));
check('A projection equals raw counts (planned/completed/inReview/changesRequested/unknown)', viewA.summary.plannedCount === rawA.summary.plannedCount && viewA.summary.completedCount === rawA.summary.completedCount && viewA.summary.inReviewCount === rawA.summary.inReviewCount && viewA.summary.changesRequestedCount === rawA.summary.changesRequestedCount && viewA.summary.unknownCount === rawA.summary.unknownCount);
check('A projection equals raw passRate state/percent/numerator/denominator', viewA.reviews.passRate.state === rawA.reviews.passRate.state && viewA.reviews.passRate.percent === rawA.reviews.passRate.percent && viewA.reviews.passRate.numerator === rawA.reviews.passRate.numerator && viewA.reviews.passRate.denominator === rawA.reviews.passRate.denominator);
check('A projection carries unadopted audit receipt fact', viewA.reviews.unadoptedAuditReceipts.length === 1 && viewA.reviews.unadoptedAuditReceipts[0].taskId === 'PF-AUD-UNADOPTED' && viewA.reviews.unadoptedAuditReceipts[0].auditConclusion === 'ACCEPTED_WITH_LIMITATION');
check('A projection plan/asOf facts', viewA.plan.state === 'known' && viewA.plan.planPath === rawA.plan.planPath && viewA.asOf === rawA.asOf && viewA.asOfShort === rawA.asOf.slice(0, 12) && viewA.available === true && viewA.boundary === 'read-only-progress-projection');
check('A projection whitelist top-level keys', JSON.stringify(Object.keys(viewA).sort()) === JSON.stringify(['asOf','asOfShort','available','boundary','current','diagnostics','fetchedAt','next','plan','reviews','summary','upcoming','waves'].sort()), Object.keys(viewA).join(','));
check('A projection has no raw-only fields (tasks/dir)', !Object.prototype.hasOwnProperty.call(viewA, 'tasks') && !Object.prototype.hasOwnProperty.call(viewA, 'dir') && !JSON.stringify(viewA).includes('"tasks"'));
assertNoHostPath('A projection', viewA, [A.project, A.root, os.tmpdir(), realCli, WT, ROOT]);
const afterA = treeSnapshot(A.project);
check('A temp repo full tree (incl .git) SHA-256 unchanged after CLI call', afterA === beforeA, beforeA + ' -> ' + afterA);

section('Service projection fixture B (plan scope) and C');
const serviceB = createProgressService({ projectDir: B.project, cliEntry: realCli, timeoutMs: 60000 });
const resB = await serviceB.getProgress(owner(), { reviewScope: 'plan', reviewLimit: 20 });
if (!resB.ok) console.log('B service error: ' + JSON.stringify(resB));
check('B service plan scope ok', resB.ok === true && resB.progress.reviews.scope === 'plan');
check('B projection parallel ready', resB.progress.next.length === 2 && resB.progress.summary.nextParallel === true && resB.progress.summary.readyCount === 2);
check('B projection changes_requested', resB.progress.summary.changesRequestedCount === 1 && resB.progress.current.some(t => t.id === 'PF-AUD-B01' && t.status === 'changes_requested'));
assertNoHostPath('B projection', resB.progress, [B.project, B.root, os.tmpdir(), realCli, WT, ROOT]);
const serviceC = createProgressService({ projectDir: C.project, cliEntry: realCli, timeoutMs: 60000 });
const resC = await serviceC.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 });
if (!resC.ok) console.log('C service error: ' + JSON.stringify(resC));
check('C service unknown plan/passRate honest nulls', resC.ok === true && resC.progress.plan.state === 'unknown' && resC.progress.summary.plannedCount === null && resC.progress.summary.completedCount === null && resC.progress.summary.completionRate.state === 'unknown' && resC.progress.reviews.passRate.state === 'unknown' && resC.progress.reviews.passRate.percent === null);
assertNoHostPath('C projection', resC.progress, [C.project, C.root, os.tmpdir(), realCli, WT, ROOT]);

// ---------------- endpoint positive ----------------
section('GET /pf-route-config/progress positive path via real index.js');
const mGood = mount({ PF_PROGRESS_PROJECT_DIR: A.project, PF_PROGRESS_CLI_ENTRY: realCli });
check('mount does not touch ctx.tools', mGood.toolsTouched === false);
check('registration is required prefix /pf-route-config', mGood.registration.kind === 'prefix' && mGood.registration.path === '/pf-route-config' && mGood.registration.auth === 'required', JSON.stringify({ k: mGood.registration.kind, p: mGood.registration.path, a: mGood.registration.auth }));
const beforeEndA = treeSnapshot(A.project);
const eA = await invoke(mGood.registration);
const afterEndA = treeSnapshot(A.project);
check('A temp repo full tree (incl .git) SHA-256 unchanged after endpoint GET', afterEndA === beforeEndA, beforeEndA + ' -> ' + afterEndA);
check('endpoint GET default -> 200 JSON projection', eA.status === 200 && eA.json && eA.json.ok === true && eA.json.progress && eA.json.progress.summary.plannedCount === 6 && eA.json.progress.summary.completedCount === 6 && eA.json.progress.reviews.unadoptedAuditReceipts[0].taskId === 'PF-AUD-UNADOPTED', 'status=' + eA.status);
check('endpoint sets no-store/nosniff content type', String(eA.headers['content-type'] || '').startsWith('application/json') && eA.headers['cache-control'] === 'no-store' && eA.headers['x-content-type-options'] === 'nosniff');
assertNoHostPath('endpoint A response', eA.json.progress, [A.project, A.root, os.tmpdir(), realCli, WT, ROOT]);
const eAplan = await invoke(mGood.registration, { url: '/pf-route-config/progress?reviewScope=plan&reviewLimit=20' });
check('endpoint GET explicit plan/20 -> 200 scope plan', eAplan.status === 200 && eAplan.json && eAplan.json.ok === true && eAplan.json.progress.reviews.scope === 'plan');
const eC = await invoke((() => { const m = mount({ PF_PROGRESS_PROJECT_DIR: C.project, PF_PROGRESS_CLI_ENTRY: realCli }); return m; })().registration);
check('endpoint GET unknown plan fixture -> 200 honest unknown', eC.status === 200 && eC.json.ok === true && eC.json.progress.plan.state === 'unknown' && eC.json.progress.summary.plannedCount === null);

// ---------------- endpoint 405/400/auth ----------------
section('Endpoint 405 / 400 / 401 / 403 boundaries');
for (const method of ['POST', 'PUT', 'DELETE']) {
  const r = await invoke(mGood.registration, { method });
  check('non-GET ' + method + ' -> 405 Allow: GET', r.status === 405 && r.headers.allow === 'GET' && r.json && r.json.code === 'METHOD_NOT_ALLOWED', 'status=' + r.status + ' allow=' + r.headers.allow);
}
const mNoCfg = mount({});
for (const q of ['reviewScope=bad', 'reviewScope=', 'reviewLimit=0', 'reviewLimit=21', 'reviewLimit=-1', 'reviewLimit=abc', 'reviewLimit=1.5', 'reviewScope=all&reviewScope=plan', 'reviewLimit=5&reviewLimit=5']) {
  const r = await invoke(mNoCfg.registration, { url: '/pf-route-config/progress?' + q });
  check('invalid query ' + q + ' -> 400 (before config 503)', r.status === 400 && r.json && r.json.code === 'INVALID_QUERY', 'status=' + r.status);
}
const baseline = await invoke(mGood.registration);
const authCases = [
  ['missing peer -> 401', { peer: null }, 401],
  ['aborted peer -> 401', { peer: { id: 'owner-peer', principal: { kind: 'owner' }, signal: { aborted: true } } }, 401],
  ['non-owner peer -> 403', { peer: { id: 'user-peer', principal: { kind: 'user' }, signal: { aborted: false } } }, 403],
  ['cross-site -> 403', { headers: authHeaders({ 'sec-fetch-site': 'cross-site' }) }, 403],
  ['cross-origin mismatch -> 403', { headers: authHeaders({ origin: 'http://evil.example:54508' }) }, 403],
  ['missing x-pf-route-ui -> 403', { headers: (() => { const h = authHeaders(); delete h['x-pf-route-ui']; return h; })() }, 403],
  ['missing cookie -> 401', { headers: (() => { const h = authHeaders(); delete h.cookie; return h; })() }, 401],
  ['bad x-pf-route-ui -> 403', { headers: authHeaders({ 'x-pf-route-ui': 'other' }) }, 403],
];
for (const [name, opt, expected] of authCases) {
  const r = await invoke(mGood.registration, opt);
  check(name, r.status === expected && r.body !== baseline.body, 'status=' + r.status + ' code=' + (r.json && r.json.code));
}

// ---------------- endpoint 503 config negatives ----------------
section('Endpoint fail-closed 503 config/security negatives');
const negRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-aud-c2-neg-'));
fs.chmodSync(negRoot, 0o700);
PROJECT_ROOTS.push(negRoot);
const safeProj = path.join(negRoot, 'project'); fs.mkdirSync(safeProj, { mode: 0o700 }); fs.chmodSync(safeProj, 0o700);
const safeBin = path.join(negRoot, 'bin'); fs.mkdirSync(safeBin, { mode: 0o700 }); fs.chmodSync(safeBin, 0o700);
const safeCli = path.join(safeBin, 'cli.js'); fs.writeFileSync(safeCli, '// fixture cli\n', { mode: 0o600 }); fs.chmodSync(safeCli, 0o600);
const dirLink = path.join(negRoot, 'project-link'); fs.symlinkSync(safeProj, dirLink);
const ancReal = path.join(negRoot, 'anc-real'); fs.mkdirSync(path.join(ancReal, 'project'), { recursive: true, mode: 0o700 }); fs.chmodSync(ancReal, 0o700); fs.chmodSync(path.join(ancReal, 'project'), 0o700);
const ancLink = path.join(negRoot, 'anc-link'); fs.symlinkSync(ancReal, ancLink);
const wideDir = path.join(negRoot, 'wide'); fs.mkdirSync(wideDir, { mode: 0o700 }); fs.chmodSync(wideDir, 0o777);
const cliJulia = path.join(safeBin, 'cli.json'); fs.writeFileSync(cliJulia, '{}', { mode: 0o600 }); fs.chmodSync(cliJulia, 0o600);
const bin2 = path.join(negRoot, 'bin2'); fs.mkdirSync(bin2, { mode: 0o700 }); fs.chmodSync(bin2, 0o700);
const cliLink = path.join(bin2, 'cli.js'); fs.symlinkSync(safeCli, cliLink);
const cliAncLink = path.join(negRoot, 'cli-anc-link'); fs.symlinkSync(safeBin, cliAncLink);
const binWide = path.join(negRoot, 'bin-wide'); fs.mkdirSync(binWide, { mode: 0o700 }); fs.chmodSync(binWide, 0o700);
const cliWide = path.join(binWide, 'cli.js'); fs.writeFileSync(cliWide, '// wide\n', { mode: 0o600 }); fs.chmodSync(cliWide, 0o666);

const negativeCases = [
  ['missing PF_PROGRESS_PROJECT_DIR', { PF_PROGRESS_CLI_ENTRY: safeCli }, 'PROGRESS_DIR_MISSING'],
  ['relative project dir', { PF_PROGRESS_PROJECT_DIR: 'relative/project', PF_PROGRESS_CLI_ENTRY: safeCli }, 'PROGRESS_DIR_UNSAFE'],
  ['symlink project dir', { PF_PROGRESS_PROJECT_DIR: dirLink, PF_PROGRESS_CLI_ENTRY: safeCli }, 'PROGRESS_DIR_UNSAFE'],
  ['non-system ancestor symlink', { PF_PROGRESS_PROJECT_DIR: path.join(ancLink, 'project'), PF_PROGRESS_CLI_ENTRY: safeCli }, 'PROGRESS_DIR_UNSAFE'],
  ['0777 project dir', { PF_PROGRESS_PROJECT_DIR: wideDir, PF_PROGRESS_CLI_ENTRY: safeCli }, 'PROGRESS_DIR_UNSAFE'],
  ['missing PF_PROGRESS_CLI_ENTRY', { PF_PROGRESS_PROJECT_DIR: safeProj }, 'PROGRESS_CLI_MISSING'],
  ['invalid cli suffix', { PF_PROGRESS_PROJECT_DIR: safeProj, PF_PROGRESS_CLI_ENTRY: cliJulia }, 'PROGRESS_CLI_UNSAFE'],
  ['symlink cli entry', { PF_PROGRESS_PROJECT_DIR: safeProj, PF_PROGRESS_CLI_ENTRY: cliLink }, 'PROGRESS_CLI_UNSAFE'],
  ['cli ancestor symlink', { PF_PROGRESS_PROJECT_DIR: safeProj, PF_PROGRESS_CLI_ENTRY: path.join(cliAncLink, 'cli.js') }, 'PROGRESS_CLI_UNSAFE'],
  ['0666 cli entry', { PF_PROGRESS_PROJECT_DIR: safeProj, PF_PROGRESS_CLI_ENTRY: cliWide }, 'PROGRESS_CLI_UNSAFE'],
];
for (const [name, env, expectedCode] of negativeCases) {
  const m = mount(env);
  const r = await invoke(m.registration);
  check(name + ' -> 503 ' + expectedCode, r.status === 503 && r.json && r.json.ok === false && r.json.code === expectedCode, 'status=' + r.status + ' code=' + (r.json && r.json.code) + ' message=' + (r.json && r.json.message));
  const svc = createProgressService({ projectDir: env.PF_PROGRESS_PROJECT_DIR, cliEntry: env.PF_PROGRESS_CLI_ENTRY });
  const sr = await svc.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 });
  check('service layer same negative ' + name + ' -> 503 ' + expectedCode, sr.ok === false && sr.status === 503 && sr.code === expectedCode, JSON.stringify(sr));
}

// ---------------- concurrency + errors with real child processes ----------------
section('Concurrency single execution + error mapping (real child processes)');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-aud-c2-run-'));
fs.chmodSync(work, 0o700); PROJECT_ROOTS.push(work);
const runProj = path.join(work, 'project'); fs.mkdirSync(runProj, { mode: 0o700 }); fs.chmodSync(runProj, 0o700);
const runBin = path.join(work, 'bin'); fs.mkdirSync(runBin, { mode: 0o700 }); fs.chmodSync(runBin, 0o700);
const makeReport = (extra = {}) => ({
  schemaVersion: 1, ok: true, command: 'progress', boundary: 'read-only-progress-projection', asOf: 'a'.repeat(40),
  plan: { state: 'unknown', source: 'auto-plan', planPath: null, planDate: null, reason: 'fixture', candidates: [] },
  tasks: [], waves: [], current: [], next: [], nextParallel: false, upcoming: [], summary: {}, reviews: {}, diagnostics: [], ...extra,
});
const compactReport = { schemaVersion: 1, ok: true, command: 'progress', boundary: 'read-only-progress-projection', asOf: 'a'.repeat(40), plan: { state: 'unknown', source: 'auto-plan', planPath: null, planDate: null, reason: 'fixture', candidates: [] }, tasks: [], waves: [], current: [], next: [], upcoming: [], summary: {}, reviews: {}, diagnostics: [] };
const countLog = path.join(work, 'invocations.log');
const countCli = path.join(runBin, 'cli.js');
fs.writeFileSync(countCli, "const fs=require('node:fs');\nfs.appendFileSync(" + JSON.stringify(countLog) + ", 'invoked\\n');\nsetTimeout(function(){ process.stdout.write(" + JSON.stringify(JSON.stringify(compactReport)) + " + '\\n'); }, 350);\n", { mode: 0o600 });
fs.chmodSync(countCli, 0o600);
const svcCount = createProgressService({ projectDir: runProj, cliEntry: countCli, timeoutMs: 5000 });
const t0 = Date.now();
const [c1, c2] = await Promise.all([
  svcCount.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 }),
  svcCount.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 }),
]);
const elapsed = Date.now() - t0;
const lines1 = fs.existsSync(countLog) ? fs.readFileSync(countLog, 'utf8').trim().split('\n').filter(Boolean).length : 0;
check('two concurrent identical requests both ok', c1.ok === true && c2.ok === true);
check('two concurrent identical requests share ONE child execution', lines1 === 1, 'invocations=' + lines1 + ' elapsed_ms=' + elapsed);
const c3 = await svcCount.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 });
const lines2 = fs.readFileSync(countLog, 'utf8').trim().split('\n').filter(Boolean).length;
check('after settle a new request executes again (inFlight cleared)', c3.ok === true && lines2 === 2, 'invocations=' + lines2);
const [d1, d2] = await Promise.all([
  svcCount.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 }),
  svcCount.getProgress(owner(), { reviewScope: 'plan', reviewLimit: 5 }),
]);
const lines3 = fs.readFileSync(countLog, 'utf8').trim().split('\n').filter(Boolean).length;
check('different scope keys are NOT coalesced', d1.ok === true && d2.ok === true && lines3 === 4, 'invocations=' + lines3);

const errCase = async (label, cliBody, expectedStatus, expectedCode, timeoutMs = 5000) => {
  const bin = fs.mkdtempSync(path.join(work, 'err-'));
  fs.chmodSync(bin, 0o700);
  const cli = path.join(bin, 'cli.js');
  fs.writeFileSync(cli, cliBody, { mode: 0o600 }); fs.chmodSync(cli, 0o600);
  const svc = createProgressService({ projectDir: runProj, cliEntry: cli, timeoutMs });
  const r = await svc.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 });
  check(label + ' -> ' + expectedStatus + ' ' + expectedCode, r.ok === false && r.status === expectedStatus && r.code === expectedCode && typeof r.message === 'string' && r.message.length <= 240, 'status=' + r.status + ' code=' + r.code + ' msg=' + r.message);
  return r;
};
const e1 = await errCase('non-zero child exit with absolute stderr', "process.stderr.write('boom at ' + " + JSON.stringify(work + '/secret/project/src/cli.ts') + " + ' ' + 'x'.repeat(400)); process.exit(3);\n", 502, 'PROGRESS_CLI_FAILED');
check('non-zero stderr is redacted (no host path) and truncated', !e1.message.includes(work) && e1.message.includes('[path]') && e1.message.length <= 240, e1.message);
const e2 = await errCase('timeout child', "setTimeout(function(){}, 8000);\n", 504, 'PROGRESS_TIMEOUT', 200);
const e3 = await errCase('bad JSON stdout', "process.stdout.write('not-json\\n');\n", 502, 'PROGRESS_INVALID_OUTPUT');
const e4 = await errCase('wrong schema JSON stdout', "process.stdout.write(JSON.stringify({schemaVersion:1,ok:true,command:'other',boundary:'read-only-progress-projection'})+'\\n');\n", 502, 'PROGRESS_INVALID_OUTPUT');
const leakBin = fs.mkdtempSync(path.join(work, 'leak-'));
fs.chmodSync(leakBin, 0o700);
const leakCli = path.join(leakBin, 'cli.js');
const leakReport = JSON.parse(JSON.stringify(compactReport));
leakReport.plan = { state: 'known', source: 'auto-plan', planPath: work + '/docs/plans/PLAN.md', planDate: '2026-12-24', reason: 'read ' + work + '/secret/reason', candidates: [work + '/abs/plan.md', 'docs/rel-plan.md'] };
leakReport.summary = { plannedCount: 1, completedCount: 0, inReviewCount: 0, inProgressCount: 0, readyCount: 1, pendingCount: 0, changesRequestedCount: 0, blockedCount: 0, unknownCount: 0, completionRate: { state: 'unknown', percent: null, numerator: null, denominator: null, reason: 'see ' + work + '/secret/rate' } };
leakReport.current = [{ id: 'T-X', title: 'open ' + work + '/secret/file.js', role: 'builder', status: 'ready', wave: 1 }];
leakReport.diagnostics = [{ code: 'NOTE', message: 'read ' + work + '/private/secret failed', path: work + '/abs/secret' }];
leakReport.reviews = { scope: 'all', totalReviewFiles: 1, scannedReviewFiles: 1, recent: [{ subjectId: 'T-X', fileName: '审查-T-X-2026-12-24.md', date: '2026-12-24', verdict: 'accepted', status: 'ACCEPTED', inPlanScope: true }], unadoptedAuditReceipts: [{ taskId: 'T-Y', receiptPath: work + '/docs/tasks/r.md', auditConclusion: 'ACCEPTED' }], passRate: { state: 'partial', percent: 50, numerator: 1, denominator: 2, reason: 'see ' + work + '/secret/pass' } };
const leakCliSource = 'process.stdout.write(' + JSON.stringify(JSON.stringify(leakReport) + '\n') + ');';
fs.writeFileSync(leakCli, leakCliSource, { mode: 0o600 });
fs.chmodSync(leakCli, 0o600);
const svcLeak = createProgressService({ projectDir: runProj, cliEntry: leakCli, timeoutMs: 5000 });
const leakRes = await svcLeak.getProgress(owner(), { reviewScope: 'all', reviewLimit: 5 });
check('successful report with absolute paths still projects ok', leakRes.ok === true && leakRes.status === 200);
const leakView = leakRes.progress;
check('projection drops absolute planPath and non-relative candidates', leakView.plan.planPath === null && JSON.stringify(leakView.plan.candidates) === JSON.stringify(['docs/rel-plan.md']));
check('projection redacts absolute strings in reason/title/messages', leakView.plan.reason.includes('[path]') && leakView.current[0].title.includes('[path]') && leakView.diagnostics[0].message.includes('[path]') && leakView.reviews.passRate.reason.includes('[path]') && leakView.summary.completionRate.reason.includes('[path]'));
check('projection omits absolute diagnostic path and nulls absolute receiptPath', !Object.prototype.hasOwnProperty.call(leakView.diagnostics[0], 'path') && leakView.reviews.unadoptedAuditReceipts[0].receiptPath === null);
check('projection response contains no temp/work absolute path', !JSON.stringify(leakView).includes(work) && !JSON.stringify(leakView).includes(os.tmpdir()));

section('Cleanup and result');
for (const root of PROJECT_ROOTS) { try { fs.rmSync(root, { recursive: true, force: true }); } catch {} }
console.log('C2_AUDIT_RESULT passed=' + passed + ' failed=' + failed + ' total=' + (passed + failed));
process.exit(failed === 0 ? 0 : 1);

