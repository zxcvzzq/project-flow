import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PF = '/tmp/pf-exp01-aud';
const FIX = PF + '/fixture';
const D = PF + '/delivery';
const ROOT = PF + '/cases/C3';
fs.mkdirSync(ROOT, { recursive: true });

const task = {
  id: 'AUD-C3', title: 'Audit C3 fixture', plan_version: 1, role: 'builder',
  read_only: true, reviewer: 'lead', review_level: 'L1',
  objective: 'Exercise receipt closure.',
  allowed_paths: ['docs/**'], forbidden_paths: ['src/**'],
  criteria: [{ id: 'C1', statement: 'fixture criterion', evidence: 'docs/evidence/audit-fixture.md' }],
  doc_impact: { note: 'audit fixture only' },
  experience: { note: 'three sources searched', candidates: [{ id: 'L-001', rule: 'r' }] },
};
const taskPath = PF + '/cases/C3/task.json';
fs.writeFileSync(taskPath, JSON.stringify(task, null, 2) + '\n');

const six = [
  '- 触发信号：冻结判据把软告警升级为硬拒绝。',
  '- 一句话结论：形状校验收敛到共享解析器并同步旧断言。',
  '- 证据：两次旧断言先红后绿。',
  '- 适用范围：多入口共享解析器。',
  '- 失效条件：产品要求保留旧告警。',
  '- 复核日期：2026-12-06。',
].join('\n');

const receipt = (discovery, expSection = '- 采用 L-001（fixture）。', extraSections = '') => `---
title: Audit C3 fixture receipt
doc_type: delivery_receipt
status: AUDITED
owner: fixture-auditor
last_verified: 2026-12-06
verified_against: fixture
---

# Audit C3 fixture receipt

## Review conclusion
ACCEPTED — fixture only. Criterion C1.

## 变更文件
- \`docs/engineering/tasks/交付-AUD-C3.md\`

## 验证证据
先红 exit 1; 后绿 exit 0.

## 经验系统交付检查
${expSection}
${extraSections}
## 本次发现
${discovery}

## 未验证
无

## 自决记录
无

## 需要人工复核
无
`;

const cases = [
  ['01-no-new', receipt('无新增经验')],
  ['02-no-new-embedded', receipt('说明：本节无新增经验。')],
  ['03-disposition-OP', receipt('- 采纳 OP-001：隔离夹具。')],
  ['04-disposition-L', receipt('- 采纳 L-001：同一夹具。')],
  ['05-disposition-KIT', receipt('- 未采纳 KIT-001：不适用。')],
  ['06-disposition-GEN', receipt('- 采纳 GEN-001：来源通用库。')],
  ['07-disposition-LESSON-GEN', receipt('- 采纳 LESSON-GEN-001：全称。')],
  ['08-action-only', receipt('- 采纳：用同一夹具核对。')],
  ['09-id-only', receipt('- L-001：用同一夹具核对。')],
  ['10-bare-prefix', receipt('- 采纳 L-：同一夹具。')],
  ['11-dirty-word', receipt('- 采纳 NULL-001：脏词子串。')],
  ['12-split-lines', receipt('- 采纳：用同一夹具核对。\n- L-001')],
  ['13-id-other-section', receipt('已处理，见经验系统交付检查。', '- 采用 L-001（fixture）。')],
  ['14-historical-wu', receipt('无')],
  ['15-free-text', receipt('本次没有新增经验，详见上文。')],
  ['16-six-fields-only', receipt(six)],
  ['17-six-fields-minus-one', receipt(six.split('\n').slice(0, 5).join('\n'))],
  ['18-six-plus-disposition', receipt(six + '\n- 采纳 L-001：同一夹具。')],
  ['19-missing-discovery', receipt('无新增经验').replace(/\n## 本次发现\n[^\n]*\n/, '\n')],
  ['20-empty-discovery', receipt('')],
  ['21-missing-exp-section', receipt('无新增经验').replace(/## 经验系统交付检查\n[^\n]*\n/, '')],
  ['22-empty-exp-section', receipt('无新增经验', '')],
];

const run = (cwd, args, env = {}) => {
  const r = spawnSync(process.execPath, args, { cwd, encoding: 'utf8', timeout: 120000, env: { ...process.env, ...env } });
  return { code: r.status, out: r.stdout, err: r.stderr };
};

const rows = [];
for (const [name, text] of cases) {
  const dir = path.join(ROOT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const receiptPath = path.join(dir, 'receipt.md');
  fs.writeFileSync(receiptPath, text);
  const r = run(FIX, [D + '/src/cli.ts', 'check-return', '--task=' + taskPath, '--receipt=' + receiptPath, '--repo=' + FIX, '--json']);
  let summary = null;
  try { summary = JSON.parse(r.out); } catch {}
  const findings = summary?.findings ?? [];
  const rules = [...new Set(findings.map((f) => f.rule))];
  const exp01 = /EXP-01/.test(r.err);
  const sixWarn = /six-field experience format/.test(r.err);
  const cr09 = findings.some((f) => f.rule === 'CR-09');
  const cr11 = findings.some((f) => f.rule === 'CR-11');
  fs.writeFileSync(path.join(dir, 'check-return.json'), r.out);
  fs.writeFileSync(path.join(dir, 'check-return.stderr'), r.err);
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ name, exit: r.code, ok: summary?.ok, errors: summary?.summary?.errors, warnings: summary?.summary?.warnings, rules, exp01, sixWarn }, null, 2) + '\n');
  rows.push({ name, exit: r.code, ok: summary?.ok, errors: summary?.summary?.errors, rules: rules.join(','), EXP01: exp01, sixWarn, cr09, cr11 });
}
fs.writeFileSync(ROOT + '/summary.json', JSON.stringify(rows, null, 2) + '\n');
for (const r of rows) console.log([r.name, 'exit=' + r.exit, 'ok=' + r.ok, 'errors=' + r.errors, 'rules=' + r.rules, 'EXP-01=' + r.EXP01, 'sixWarn=' + r.sixWarn].join('\t'));
