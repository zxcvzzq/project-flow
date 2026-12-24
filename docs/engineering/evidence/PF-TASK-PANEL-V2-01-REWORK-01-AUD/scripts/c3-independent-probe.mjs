import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const WT = '/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-rework-01-aud';
const mod = await import(pathToFileURL(path.join(WT, 'dsh-pf-route-config/src/progress-service.js')).href);
const { projectProgressForPanel, createProgressService } = mod;

const results = [];
function ok(name, detail) { results.push({ name, ok: true, detail }); console.log('PASS ' + name + (detail === undefined ? '' : ' :: ' + JSON.stringify(detail))); }
function eq(name, actual, expected) { assert.equal(actual, expected, name); ok(name, actual); }

function rawReport(overrides = {}) {
  return {
    schemaVersion: 1, ok: true, command: 'progress', boundary: 'read-only-progress-projection',
    asOf: '1111111111111111111111111111111111111111', plan: { state: 'known', candidates: [] },
    summary: { completionRate: { state: 'known', percent: 0, numerator: 0, denominator: 0 } },
    waves: [], current: [], next: [], upcoming: [],
    reviews: { scope: 'plan', recent: [], unadoptedAuditReceipts: [] },
    diagnostics: [],
    ...overrides,
  };
}
function msgOf(message) {
  const report = rawReport({ diagnostics: [{ code: 'AUD', message }] });
  return projectProgressForPanel(report, { fetchedAt: '2026-12-24T17:00:00.000Z' }).diagnostics[0].message;
}

console.log('# C3 independent read-only probe (authored by auditor, not copied from builder tests)');
console.log('module=' + path.join(WT, 'dsh-pf-route-config/src/progress-service.js') + ' node=' + process.version);

// 1. F-01 original sentence: full-width parentheses, must be exactly （[path]）
eq('1 F-01 original exact', msgOf('（/Applications/DSH NEXT.app/Contents/Resources/app.asar）'), '（[path]）');
assert.equal(msgOf('（/Applications/DSH NEXT.app/Contents/Resources/app.asar）').includes('NEXT.app'), false);
assert.equal(msgOf('（/Applications/DSH NEXT.app/Contents/Resources/app.asar）').includes('app.asar'), false);
ok('1 F-01 no NEXT.app / app.asar suffix');

// 2. delimiters with a spaced final segment
const delim = [
  ['半角括号', '(/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT)', '([path])'],
  ['双引号', '"/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT"', '"[path]"'],
  ['单引号', "'/Users/alice/My Projects/App V2/index.js'", "'[path]'"],
  ['反引号', '`/Users/alice/Application Support/DSH NEXT/cfg.json`', '`[path]`'],
  ['全角括号末段空格', '（/Users/alice/My Folder/DSH NEXT）', '（[path]）'],
];
for (const [label, input, expected] of delim) eq('2 delimiter ' + label, msgOf(input), expected);

// 3. unquoted sentences with spaced POSIX absolute paths and following prose
eq('3 unquoted asar comma', msgOf('failed at /Applications/DSH NEXT.app/Contents/Resources/app.asar, retry'), 'failed at [path], retry');
eq('3 unquoted chinese prose', msgOf('修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts'), '修复 [path] 与 src/core/scheduler.ts');
eq('3 unquoted english prose', msgOf('see /Users/alice/My Folder/file.ts and src/core/scheduler.ts'), 'see [path] and src/core/scheduler.ts');
eq('3 unquoted CJK full stop', msgOf('路径 /Users/alice/My Projects/app/src/cli.ts。请检查'), '路径 [path]。请检查');
eq('3 prefix equals', msgOf('entry=/Users/alice/My App/src/cli.ts ok'), 'entry=[path] ok');
eq('3 long prose suffix stays', msgOf('failed at /Users/someone/private/secret/project/src/cli.ts ' + 'z'.repeat(30)), 'failed at [path] ' + 'z'.repeat(30));

// 4. relative paths must not be damaged; following prose must not be swallowed
eq('4 rel scheduler', msgOf('src/core/scheduler.ts'), 'src/core/scheduler.ts');
eq('4 rel client', msgOf('dsh-pf-route-config/client.js'), 'dsh-pf-route-config/client.js');
eq('4 rel docs json', msgOf('docs/engineering/tasks/T1.task.json'), 'docs/engineering/tasks/T1.task.json');
eq('4 no swallow after absolute', msgOf('see /Users/secret/file.ts and src/core/scheduler.ts'), 'see [path] and src/core/scheduler.ts');
eq('4 windows drive', msgOf('C:\\Users\\secret\\a.ts and src/core/scheduler.ts'), '[path] and src/core/scheduler.ts');
assert.equal(msgOf('src/core/scheduler.ts and dsh-pf-route-config/client.js').includes('src[path]'), false);
ok('4 no src[path]');

// 5. extra boundary observations (outside acceptance minimum, recorded honestly)
const winSpaced = msgOf('C:\\Users\\alice\\My Folder\\app.ts');
console.log('OBSERVE windows spaced path => ' + JSON.stringify(winSpaced));

// 6. titles / review titles go through same sanitizer
const titled = rawReport({
  current: [{ id: 'T-1', title: '修复 /Users/alice/My App/src/cli.ts 与 src/core/scheduler.ts', displayTitle: '（/Applications/DSH NEXT.app/Contents/Resources/app.asar）', status: 'in_progress' }],
  reviews: { scope: 'plan', recent: [{ subjectId: 'S-1', title: '审查 /Users/alice/My Projects/App V2/index.js', displayTitle: "审查 '/Users/alice/My Projects/App V2/index.js'", verdict: 'accepted' }], unadoptedAuditReceipts: [] },
});
const titledView = projectProgressForPanel(titled, { fetchedAt: '2026-12-24T17:00:00.000Z' });
eq('6 title projection', titledView.current[0].title, '修复 [path] 与 src/core/scheduler.ts');
eq('6 displayTitle projection', titledView.current[0].displayTitle, '（[path]）');
eq('6 review title projection', titledView.reviews.recent[0].title, '审查 [path]');
eq('6 review displayTitle projection', titledView.reviews.recent[0].displayTitle, "审查 '[path]'");
assert.equal(JSON.stringify(titledView).includes('DSH NEXT.app'), false);
assert.equal(JSON.stringify(titledView).includes('/Users/alice'), false);
ok('6 no leak in serialized view');

// 7. pathological 10,000-char strings, each through projectProgressForPanel
const pathological = {
  'slashes-only-10000': '/'.repeat(10000),
  'spaces-only-10000': ' '.repeat(10000),
  'a-spaces-10000': '/a' + ' '.repeat(9998),
  'space-slash-repeat-10000': ' /'.repeat(5000),
  'slash-a-space-x': '/a' + ' '.repeat(2000) + 'x;' + '/a '.repeat(2665) + 'x',
  'a-space-repeat': 'a ' + '/a '.repeat(3332) + 'bb',
  'slash-a-run-10000': '/a' + ' a'.repeat(4998) + 'xy',
};
for (const [name, input] of Object.entries(pathological)) {
  assert.equal(input.length, 10000, name + ' length');
  const rep = rawReport({ diagnostics: [{ code: 'P', message: input }] });
  let max = 0;
  for (let i = 0; i < 3; i += 1) {
    const t0 = performance.now();
    const v = projectProgressForPanel(rep, { fetchedAt: '2026-12-24T17:00:00.000Z' });
    const dt = performance.now() - t0;
    if (dt > max) max = dt;
    assert.equal(typeof v.diagnostics[0].message, 'string');
  }
  ok('7 pathological ' + name + ' max_ms=' + max.toFixed(3));
  assert.ok(max < 50, name + ' took ' + max.toFixed(2) + 'ms (must be < 50ms)');
}

// 8. createProgressService end-to-end with injected read-only runner (system tmpdir fixtures)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-aud-c3-'));
try {
  const projectDir = path.join(tmp, 'project');
  fs.mkdirSync(projectDir, { mode: 0o700 });
  const cliEntry = path.join(projectDir, 'cli.mjs');
  fs.writeFileSync(cliEntry, '// aud probe fixture\n', { mode: 0o600 });
  const caller = { authenticated: true, active: true, sameOrigin: true, principalKind: 'owner', callerId: 'auditor-probe' };
  const report = rawReport({ diagnostics: [{ code: 'AUD', message: '（/Applications/DSH NEXT.app/Contents/Resources/app.asar）' }] });
  let captured = null;
  const svc = createProgressService({ projectDir, cliEntry, now: () => Date.parse('2026-12-24T17:00:00Z'), _execRunner: async (bin, args, opts) => { captured = { bin, args, opts }; return { exitCode: 0, stdout: JSON.stringify(report), stderr: '' }; } });
  const res = await svc.getProgress(caller, {});
  assert.equal(res.ok, true); assert.equal(res.status, 200);
  eq('8 service projection F-01', res.progress.diagnostics[0].message, '（[path]）');
  console.log('OBSERVE service args=' + JSON.stringify(captured.args));
  console.log('OBSERVE service env keys=' + JSON.stringify(Object.keys(captured.opts.env).sort()));
  const allowedEnv = ['ELECTRON_RUN_AS_NODE','GIT_OPTIONAL_LOCKS','GIT_TERMINAL_PROMPT','PATH','HOME','LANG','LC_ALL'];
  assert.ok(Object.keys(captured.opts.env).every((k) => allowedEnv.includes(k)), 'env must stay inside the 7-key allowlist');
  assert.equal(captured.opts.env.ELECTRON_RUN_AS_NODE, '1');
  assert.equal(captured.opts.env.GIT_OPTIONAL_LOCKS, '0');
  assert.equal(captured.opts.env.GIT_TERMINAL_PROMPT, '0');
  assert.ok(captured.args.includes('--json'));
  ok('8 service env allowlist subset of 7 + ELECTRON_RUN_AS_NODE=1');
  let failCaptured = null;
  const svcErr = createProgressService({ projectDir, cliEntry, _execRunner: async () => ({ exitCode: 1, stdout: '', stderr: 'fatal at /Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT, stop' }) });
  const resErr = await svcErr.getProgress(caller, {});
  assert.equal(resErr.ok, false); assert.equal(resErr.status, 502);
  assert.equal(resErr.message.includes('DSH NEXT'), false);
  assert.ok(resErr.message.includes('[path]'));
  ok('8 service failure stderr redacted', resErr.message);
  const svcThrow = createProgressService({ projectDir, cliEntry, _execRunner: async () => { throw new Error('runner failed at /Users/alice/My App/src/cli.ts and src/core/scheduler.ts'); } });
  const resThrow = await svcThrow.getProgress(caller, {});
  assert.equal(resThrow.ok, false); assert.equal(resThrow.status, 502);
  assert.equal(resThrow.message.includes('/Users/alice'), false);
  assert.ok(resThrow.message.includes('src/core/scheduler.ts'));
  ok('8 service thrown error redacted keeps relative path', resThrow.message);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log('ALL_PROBES_PASSED count=' + results.length);