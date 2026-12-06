import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PF = '/tmp/pf-exp01-aud';
const FIX = PF + '/fixture';
const D = PF + '/delivery';
const ROOT = PF + '/cases/C2';
fs.mkdirSync(ROOT, { recursive: true });

const base = (role, exp, id) => ({
  id, title: 'Audit C2 fixture', plan_version: 1, role,
  read_only: true, reviewer: 'lead', review_level: 'L1',
  objective: 'Exercise experience rendering.',
  allowed_paths: ['docs/**'], forbidden_paths: ['src/**'],
  criteria: [{ id: 'C1', statement: 'fixture criterion', evidence: 'docs/evidence/audit-fixture.md' }],
  doc_impact: { note: 'audit fixture only' },
  experience: exp,
});
const cand = (id, rule, why) => ({ id, hit: 'project; path check-return', rule, why, evidence: 'docs/engineering/ledger/经验台账.md' });

const cases = [
  ['01-note-missing-builder', base('builder', {}, 'AUD-C2-01')],
  ['02-note-blank-auditor-with-entries', base('auditor', {
    note: '   ',
    candidates: [cand('L-001', 'rule one', 'why one')],
    rejected: [{ id: 'L-002', reason: 'not applicable' }],
    added: [{ id: 'GEN-001', reason: 'candidate generic' }],
  }, 'AUD-C2-02')],
  ['03-zero-hit-explicit', base('builder', {
    note: '已执行三源检索：operator/project/kit 均无命中（三源均无命中）。',
    candidates: [], rejected: [], added: [],
  }, 'AUD-C2-03')],
  ['04-two-candidates-order', base('builder', {
    note: '检索命中两条，按 id 顺序注入。',
    candidates: [cand('L-001', 'first rule', 'first why'), cand('L-002', 'second rule', 'second why')],
  }, 'AUD-C2-04')],
  ['05-all-rejected', base('builder', {
    note: '检索命中两条但全部排除。',
    candidates: [], rejected: [{ id: 'L-001', reason: 'duplicate' }, { id: 'L-002', reason: 'wrong path' }],
  }, 'AUD-C2-05')],
  ['06-source-unreadable-in-rejected', base('ops', {
    note: 'operator 库不可读；project 命中一条已注入，kit 无命中。',
    candidates: [cand('L-001', 'rule one', 'why one')],
    rejected: [{ id: 'OP-READ', reason: 'operator ledger unreadable (EACCES)' }],
  }, 'AUD-C2-06')],
  ['07-ambiguous-note-empty', base('builder', {
    note: '已查。',
    candidates: [], rejected: [], added: [],
  }, 'AUD-C2-07')],
  ['08-unreadable-note-empty', base('builder', {
    note: '已查三源，其中 kit 来源不可读，其余未确认。',
    candidates: [], rejected: [], added: [],
  }, 'AUD-C2-08')],
  ['09-partial-candidate-fields', base('ops', {
    note: '命中一条，仅记录部分字段。',
    candidates: [{ id: 'KIT-001' }, { rule: 'no id candidate' }],
  }, 'AUD-C2-09')],
];

const run = (cwd, args) => {
  const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 120000 });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
function extractExp(markdown) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => l === '## Experience');
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  return lines.slice(start, end < 0 ? lines.length : end).join('\n');
}
const sha = (s) => createHash('sha256').update(s).digest('hex');

const rows = [];
for (const [name, pkg] of cases) {
  const dir = path.join(ROOT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const taskPath = path.join(dir, 'task.json');
  fs.writeFileSync(taskPath, JSON.stringify(pkg, null, 2) + '\n');

  const b1 = run(FIX, [D + '/src/cli.ts', 'brief', '--task=' + taskPath]);
  const b2 = run(FIX, [D + '/src/cli.ts', 'brief', '--task=' + taskPath]);
  const d1out = path.join(dir, 'd1.md');
  const d2out = path.join(dir, 'd2.md');
  const d1 = run(FIX, [D + '/src/cli.ts', 'dispatch', '--task=' + taskPath, '--executor=codex', '--out=' + d1out]);
  const d2 = run(FIX, [D + '/src/cli.ts', 'dispatch', '--task=' + taskPath, '--executor=codex', '--out=' + d2out]);
  const prompt1 = fs.readFileSync(d1out, 'utf8');
  const prompt2 = fs.readFileSync(d2out, 'utf8');
  const expBrief = extractExp(b1.out);
  const expPrompt = extractExp(prompt1);
  const checks = {
    briefDeterministic: b1.out === b2.out && b1.err === b2.err && b1.code === b2.code,
    dispatchDeterministic: prompt1 === prompt2 && d1.err === d2.err && d1.code === d2.code,
    crossEntryEqual: expBrief !== null && expBrief === expPrompt,
    briefExit: b1.code, dispatchExit: d1.code,
  };
  fs.writeFileSync(path.join(dir, 'brief.md'), b1.out);
  fs.writeFileSync(path.join(dir, 'brief.rerun.md'), b2.out);
  fs.writeFileSync(path.join(dir, 'dispatch.md'), prompt1);
  fs.writeFileSync(path.join(dir, 'brief.stderr'), b1.err);
  fs.writeFileSync(path.join(dir, 'dispatch.stderr'), d1.err);
  fs.writeFileSync(path.join(dir, 'experience.brief.md'), expBrief ?? '');
  fs.writeFileSync(path.join(dir, 'experience.dispatch.md'), expPrompt ?? '');
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ ...checks, hashes: { brief: sha(b1.out), dispatch: sha(prompt1), expBrief: sha(expBrief ?? ''), expPrompt: sha(expPrompt ?? '') } }, null, 2) + '\n');
  rows.push({ name, ...checks, expHash: sha(expBrief ?? '').slice(0, 12) });
}
fs.writeFileSync(ROOT + '/summary.json', JSON.stringify(rows, null, 2) + '\n');
for (const r of rows) console.log([r.name, 'bExit=' + r.briefExit, 'dExit=' + r.dispatchExit, 'detB=' + r.briefDeterministic, 'detD=' + r.dispatchDeterministic, 'cross=' + r.crossEntryEqual, r.expHash].join('\t'));
