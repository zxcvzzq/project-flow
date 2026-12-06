import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PF = '/tmp/pf-exp01-aud';
const FIX = PF + '/fixture';
const D = PF + '/delivery';
const ROOT = PF + '/cases/C1';
fs.mkdirSync(ROOT, { recursive: true });

const base = {
  id: 'AUD-C1', title: 'Audit C1 fixture', plan_version: 1, role: 'builder',
  read_only: true, reviewer: 'lead', review_level: 'L1',
  objective: 'Exercise experience validation.',
  allowed_paths: ['docs/**'], forbidden_paths: ['src/**'],
  criteria: [{ id: 'C1', statement: 'fixture criterion', evidence: 'docs/evidence/audit-fixture.md' }],
  doc_impact: { note: 'audit fixture only' },
};
const withExp = (exp) => ({ ...base, experience: exp });
const cand = (i, extra = {}) => ({ id: `L-00${i}`, hit: `project; path f${i}`, rule: `rule ${i}`, why: `why ${i}`, evidence: `docs/engineering/ledger/经验台账.md`, ...extra });

const cases = [
  ['01-pos-empty-object', withExp({})],
  ['02-pos-zero-lists', withExp({ note: 'three sources searched, no hits', candidates: [], rejected: [], added: [] })],
  ['03-pos-three-candidates', withExp({ note: 'three hits', candidates: [cand(1), cand(2), cand(3)] })],
  ['04-pos-partial-fields', withExp({ note: 'partial fields', candidates: [{ id: 'L-001', rule: 'only two fields' }], rejected: [{ id: 'L-002', reason: 'duplicate' }], added: [{ id: 'GEN-001', reason: 'new generic' }] })],
  ['05-neg-null', withExp(null)],
  ['06-neg-array-empty', withExp([])],
  ['07-neg-array-nonempty', withExp([{ id: 'x' }])],
  ['08-neg-scalar-string', withExp('x')],
  ['09-neg-scalar-number', withExp(7)],
  ['10-neg-note-null', withExp({ note: null })],
  ['11-neg-note-number', withExp({ note: 5 })],
  ['12-neg-candidates-object', withExp({ candidates: {} })],
  ['13-neg-candidates-string', withExp({ candidates: 'x' })],
  ['14-neg-candidates-null', withExp({ candidates: null })],
  ['15-neg-candidate-elem-null', withExp({ candidates: [null] })],
  ['16-neg-candidate-elem-scalar', withExp({ candidates: ['x'] })],
  ['17-neg-candidate-elem-array', withExp({ candidates: [[]] })],
  ['18-neg-candidate-field-number', withExp({ candidates: [{ id: 5 }] })],
  ['19-neg-candidate-field-object', withExp({ candidates: [{ rule: {} }] })],
  ['20-neg-rejected-container', withExp({ rejected: 'x' })],
  ['21-neg-rejected-elem-scalar', withExp({ rejected: [3] })],
  ['22-neg-rejected-field-number', withExp({ rejected: [{ reason: 9 }] })],
  ['23-neg-added-container', withExp({ added: {} })],
  ['24-neg-added-field-boolean', withExp({ added: [{ reason: false }] })],
  ['25-neg-four-candidates', withExp({ note: 'four', candidates: [cand(1), cand(2), cand(3), cand(4)] })],
];

const receipt = `---
title: Audit C1 fixture receipt
doc_type: delivery_receipt
status: AUDITED
owner: fixture-auditor
last_verified: 2026-12-06
verified_against: fixture
---

# Audit C1 fixture receipt

## Review conclusion
ACCEPTED — fixture only.

## 变更文件
- \`docs/engineering/tasks/交付-AUD-C1.md\`

## 验证证据
先红 exit 1; 后绿 exit 0. Criterion C1.

## 未验证
无

## 自决记录
无

## 需要人工复核
无

## 经验系统交付检查
- 采用 L-001（fixture）。

## 本次发现
无新增
`;
fs.writeFileSync(PF + '/fixture/docs/engineering/tasks/交付-AUD-C1.md', receipt);

function treeHash(root) {
  const out = [];
  const walk = (dir, rel) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const abs = path.join(dir, name);
      const r = rel ? rel + '/' + name : name;
      const st = fs.lstatSync(abs);
      if (st.isDirectory()) walk(abs, r);
      else if (st.isFile()) out.push(r + ' ' + createHash('sha256').update(fs.readFileSync(abs)).digest('hex'));
      else out.push(r + ' <' + st.mode.toString(8) + '>');
    }
  };
  walk(root, '');
  return out.join('\n') + '\n';
}
function snapshot() {
  return {
    fixture: createHash('sha256').update(treeHash(FIX)).digest('hex'),
    operator: createHash('sha256').update(treeHash(PF + '/operator')).digest('hex'),
    kit: createHash('sha256').update(treeHash(PF + '/kit')).digest('hex'),
  };
}
const run = (cwd, args) => {
  const r = spawnSync(process.execPath, args, { cwd, encoding: 'buffer', timeout: 120000 });
  return { code: r.status, out: r.stdout, err: r.stderr, signal: r.signal };
};

const rows = [];
for (const [name, pkg] of cases) {
  const dir = path.join(ROOT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const taskPath = path.join(dir, 'task.json');
  fs.writeFileSync(taskPath, JSON.stringify(pkg, null, 2) + '\n');
  const before = snapshot();
  const results = {};
  results.brief = { ...run(FIX, [D + '/src/cli.ts', 'brief', '--task=' + taskPath]) };
  const outPath = path.join(dir, 'dispatch.md');
  results.dispatch = { ...run(FIX, [D + '/src/cli.ts', 'dispatch', '--task=' + taskPath, '--executor=codex', '--out=' + outPath]) };
  results.dispatchOutExists = fs.existsSync(outPath);
  results.checkReturn = { ...run(FIX, [D + '/src/cli.ts', 'check-return', '--task=' + taskPath, '--receipt=' + PF + '/fixture/docs/engineering/tasks/交付-AUD-C1.md', '--repo=' + FIX, '--json']) };
  const after = snapshot();
  for (const k of ['brief', 'dispatch', 'checkReturn']) {
    fs.writeFileSync(path.join(dir, k + '.stdout'), results[k].out);
    fs.writeFileSync(path.join(dir, k + '.stderr'), results[k].err);
  }
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ name, exit: { brief: results.brief.code, dispatch: results.dispatch.code, checkReturn: results.checkReturn.code }, dispatchOutExists: results.dispatchOutExists, before, after }, null, 2) + '\n');
  rows.push({
    name,
    brief: results.brief.code,
    dispatch: results.dispatch.code,
    checkReturn: results.checkReturn.code,
    out: results.dispatchOutExists,
    sideEffects: JSON.stringify(before) === JSON.stringify(after) ? 'none' : 'CHANGED',
    briefMsg: (results.brief.err.toString().split('\n').find(l => l.includes('Task package field')) ?? ''),
    dispatchMsg: (results.dispatch.err.toString().split('\n').find(l => l.includes('Task package field')) ?? ''),
    crMsg: (results.checkReturn.err.toString().split('\n').find(l => l.includes('Task package field')) ?? ''),
  });
}
fs.writeFileSync(ROOT + '/summary.json', JSON.stringify(rows, null, 2) + '\n');
for (const r of rows) console.log([r.name, 'brief=' + r.brief, 'dispatch=' + r.dispatch, 'cr=' + r.checkReturn, 'out=' + r.out, r.sideEffects, r.briefMsg].join('\t'));
