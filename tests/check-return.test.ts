import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(ROOT, 'src/cli.ts');
const FIXTURES = 'tests/fixtures/check-return';

interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Run the real CLI in a subprocess: assert exit code and both output streams, with no mocks. */
function run(args: string[]): RunResult {
  const result = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', cwd: ROOT });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function fixtureArgs(name: string, extra: string[] = []): string[] {
  return [
    'check-return',
    `--task=${FIXTURES}/${name}/task.json`,
    `--receipt=${FIXTURES}/${name}/receipt.md`,
    ...extra,
  ];
}

/** Exit-2 errors must not dump a stack trace on the user (DESIGN §4.4). */
function stackLines(text: string): string[] {
  return text.split('\n').filter((line) => /^\s+at\s+/.test(line));
}

const IMPLEMENTED_RULES = [
  'CR-01',
  'CR-02',
  'CR-04',
  'CR-05',
  'CR-06',
  'CR-07',
  'CR-08',
  'CR-09',
  'CR-11',
  'CR-12',
];

const BAD_CASES: Array<{ dir: string; rule: string; token: string }> = [
  { dir: 'bad-01', rule: 'CR-01', token: 'status' },
  { dir: 'bad-02', rule: 'CR-02', token: 'A2' },
  { dir: 'bad-03', rule: 'CR-04', token: 'src/commands/scaffold.ts' },
  { dir: 'bad-04', rule: 'CR-05', token: '999999' },
  { dir: 'bad-05', rule: 'CR-06', token: '先红' },
  { dir: 'bad-06', rule: 'CR-07', token: 'DONE' },
  { dir: 'bad-07', rule: 'CR-08', token: '施工子 Agent C' },
  { dir: 'bad-08', rule: 'CR-09', token: '经验系统交付检查' },
  { dir: 'bad-09', rule: 'CR-11', token: '本次发现' },
  { dir: 'bad-10', rule: 'CR-11', token: 'empty' },
];

test('B1 good fixture: exit 0, errors=0, no [error] line', () => {
  const result = run(fixtureArgs('good'));

  assert.equal(result.status, 0);
  assert.match(result.stdout, /errors=0/);
  assert.match(result.stdout, /warnings=0/);
  assert.doesNotMatch(result.stdout, /\[error\]/);
});

test('a present empty delivery contract requires a decision template; an absent legacy contract does not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-delivery-contract-'));
  const task = JSON.parse(readFileSync(`${FIXTURES}/good/task.json`, 'utf8')) as Record<string, unknown>;
  const receipt = readFileSync(`${FIXTURES}/good/receipt.md`, 'utf8');
  const taskFile = join(dir, 'task.json');
  const receiptFile = join(dir, 'receipt.md');
  writeFileSync(taskFile, `${JSON.stringify({ ...task, delivery: {} }, null, 2)}\n`, 'utf8');
  writeFileSync(receiptFile, receipt, 'utf8');

  const legacy = run(fixtureArgs('good', ['--json']));
  assert.equal(legacy.status, 0, legacy.stdout + legacy.stderr);

  const missing = run(['check-return', `--task=${taskFile}`, `--receipt=${receiptFile}`, '--json']);
  assert.equal(missing.status, 1, missing.stdout + missing.stderr);
  const missingReport = JSON.parse(missing.stdout) as {
    findings: Array<{ rule: string; message: string }>;
  };
  assert.ok(missingReport.findings.some((finding) => finding.rule === 'CR-13' && /需要决定/.test(finding.message)));

  const completeReceipt = `${receipt}\n## 需要决定\n\n- needs: lead\n- blocking: false\n- question: Is this ready?\n- options: Accept or defer\n- recommendation: Accept\n- consequence: Review can proceed\n`;
  writeFileSync(receiptFile, completeReceipt, 'utf8');
  const complete = run(['check-return', `--task=${taskFile}`, `--receipt=${receiptFile}`, '--json']);
  assert.equal(complete.status, 0, complete.stdout + complete.stderr);
});

for (const { dir, rule, token } of BAD_CASES) {
  test(`B2-B11 ${dir}: exit 1 and only ${rule} fires`, () => {
    const result = run(fixtureArgs(dir));

    assert.equal(result.status, 1, `stderr: ${result.stderr}`);
    assert.match(result.stdout, new RegExp(rule));
    assert.match(result.stdout, new RegExp(token));
    assert.match(result.stdout, /errors=1/);
    assert.match(result.stdout, /warnings=0/);

    // L-003: each counterexample breaks exactly one rule; no other rule may turn red along the way.
    for (const other of IMPLEMENTED_RULES) {
      if (other === rule) continue;
      assert.doesNotMatch(result.stdout, new RegExp(other), `${dir} must not fire ${other}`);
    }
  });
}

test('B10 --json good fixture: stdout is one parseable JSON object with every field', () => {
  const result = run(fixtureArgs('good', ['--json']));

  assert.equal(result.status, 0);
  assert.equal(result.stdout.trim().startsWith('{'), true);
  assert.equal(result.stdout.trim().endsWith('}'), true);

  const data = JSON.parse(result.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.deepEqual(Object.keys(data).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  assert.equal(data.schemaVersion, 1);
  assert.deepEqual(Object.keys(data.summary).sort(), ['errors', 'warnings']);
  assert.equal(data.ok, true);
  assert.equal(data.summary.errors, 0);
  assert.equal(data.summary.warnings, 0);
  assert.deepEqual(data.findings, []);
});

test('B10 --json bad fixture: ok=false, findings carry rule/severity/message/hint', () => {
  const result = run(fixtureArgs('bad-04', ['--json']));

  assert.equal(result.status, 1);
  const data = JSON.parse(result.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: Array<{ rule: string; severity: string; message: string; hint: string }>;
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, false);
  assert.equal(data.summary.errors, 1);
  assert.equal(data.findings.length, 1);
  assert.equal(data.findings[0]?.rule, 'CR-05');
  assert.equal(data.findings[0]?.severity, 'error');
  assert.match(data.findings[0]?.message ?? '', /999999/);
  assert.ok((data.findings[0]?.hint ?? '').length > 0);
});

test('B11 missing --task: exit 2, stderr names --task, no stack trace', () => {
  const result = run(['check-return', `--receipt=${FIXTURES}/good/receipt.md`]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--task/);
  assert.match(result.stderr, /Fix/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('B11 missing --receipt: exit 2, stderr names --receipt', () => {
  const result = run(['check-return', `--task=${FIXTURES}/good/task.json`]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--receipt/);
  assert.match(result.stderr, /Fix/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 damaged task package JSON: exit 2, stderr carries path, reason and fix, no stack trace', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-json-'));
  const task = join(dir, 'task.json');
  writeFileSync(task, '{ not json', 'utf8');

  const result = run([
    'check-return',
    `--task=${task}`,
    `--receipt=${FIXTURES}/good/receipt.md`,
  ]);

  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes(task));
  assert.match(result.stderr, /JSON/);
  assert.match(result.stderr, /Fix the --task file/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 receipt missing: exit 2, stderr carries the path and a fix, no stack trace', () => {
  const missing = `${FIXTURES}/good/nope.md`;
  const result = run([
    'check-return',
    `--task=${FIXTURES}/good/task.json`,
    `--receipt=${missing}`,
  ]);

  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes(missing));
  assert.match(result.stderr, /receipt not found/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 receipt without front matter: exit 2 (parse failure), not exit 1', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-nofm-'));
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, '# 没有 front matter\n\n## 变更文件\n\n无。\n', 'utf8');

  const result = run([
    'check-return',
    `--task=${FIXTURES}/good/task.json`,
    `--receipt=${receipt}`,
  ]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /front matter/);
  assert.match(result.stderr, /Fix/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 unknown flag / empty value: exit 2, no stack trace', () => {
  const unknown = run(['check-return', '--nope']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /--nope/);
  assert.deepEqual(stackLines(unknown.stderr), []);

  const empty = run(['check-return', '--task=', `--receipt=${FIXTURES}/good/receipt.md`]);
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /--task/);
  assert.deepEqual(stackLines(empty.stderr), []);
});

test('B11 --repo missing: exit 2, stderr carries the path and a fix', () => {
  const result = run(fixtureArgs('good', ['--repo=/nope/definitely-not-here']));

  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes('/nope/definitely-not-here'));
  assert.match(result.stderr, /Repository directory does not exist/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 invalid task package field: exit 2, stderr names the field', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-task-'));
  const task = join(dir, 'task.json');
  writeFileSync(task, JSON.stringify({ id: 'T', criteria: [] }), 'utf8');

  const result = run([
    'check-return',
    `--task=${task}`,
    `--receipt=${FIXTURES}/good/receipt.md`,
  ]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /criteria/);
  assert.match(result.stderr, /Fix the --task file/);
  assert.deepEqual(stackLines(result.stderr), []);
});


/** Temp repo plus a minimal task package and receipt; reused by the symlink boundary cases. */
function linkFixture(
  repo: string,
  options: { changed: string; evidence: string },
): { task: string; receipt: string } {
  const task = join(repo, 'task.json');
  writeFileSync(
    task,
    JSON.stringify({
      id: 'T-LINK',
      criteria: [{ id: 'K1' }],
      allowed_paths: [options.changed],
      forbidden_paths: [],
      reviewer: '审查人',
    }),
    'utf8',
  );
  const receipt = join(repo, 'receipt.md');
  writeFileSync(
    receipt,
    `---
title: 交付记录 · T-LINK
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-10-24
verified_against: d1a0b98
---

# 交付记录：T-LINK

## 变更文件

- \`${options.changed}\`

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 K1 通过。证据：${options.evidence}。

## 未验证

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。
`,
    'utf8',
  );
  return { task, receipt };
}

test('B12 CR-05 file:line resolves against --repo: in-range passes, past-the-end fires CR-05', () => {
  const repo = mkdtempSync(join(tmpdir(), 'flow-cr-repo-'));
  writeFileSync(join(repo, 'a.md'), 'line one\nline two\n', 'utf8');

  const task = join(repo, 'task.json');
  writeFileSync(
    task,
    JSON.stringify({
      id: 'T-REPO',
      criteria: [{ id: 'K1' }],
      allowed_paths: ['a.md'],
      forbidden_paths: [],
      reviewer: '审查人',
    }),
    'utf8',
  );

  const receiptBody = (refLine: number): string => `---
title: 交付记录 · T-REPO
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-10-24
verified_against: d1a0b98
---

# 交付记录：T-REPO

## 变更文件

- \`a.md\`

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 K1 通过。
证据：\`a.md:${refLine}\`。

## 未验证

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。
`;

  const okReceipt = join(repo, 'ok.md');
  writeFileSync(okReceipt, receiptBody(2), 'utf8');
  const ok = run(['check-return', `--task=${task}`, `--receipt=${okReceipt}`, `--repo=${repo}`]);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);

  const badReceipt = join(repo, 'bad.md');
  writeFileSync(badReceipt, receiptBody(3), 'utf8');
  const bad = run(['check-return', `--task=${task}`, `--receipt=${badReceipt}`, `--repo=${repo}`]);
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /CR-05/);
  assert.match(bad.stdout, /a\.md:3/);
});


test('F2 symlink escape: an in-repo link pointing outside fires CR-05 and the outside file is not read', () => {
  const repo = mkdtempSync(join(tmpdir(), 'flow-cr-link-out-'));
  const outside = mkdtempSync(join(tmpdir(), 'flow-cr-outside-'));
  const secret = join(outside, 'secret.txt');
  writeFileSync(secret, 'top secret\n', 'utf8');
  // Make the outside file unreadable: an implementation that reads before checking would say "cannot read" instead of "escapes the repository".
  chmodSync(secret, 0o000);
  symlinkSync(secret, join(repo, 'leak.txt'));

  const { task, receipt } = linkFixture(repo, {
    changed: 'leak.txt',
    evidence: '`leak.txt:1`',
  });
  const result = run(['check-return', `--task=${task}`, `--receipt=${receipt}`, `--repo=${repo}`]);

  assert.equal(result.status, 1);
  assert.match(result.stdout, /CR-05/);
  assert.match(result.stdout, /escapes the repository/);
  assert.doesNotMatch(result.stdout, /cannot read the file:line target/);
  for (const other of IMPLEMENTED_RULES) {
    if (other === 'CR-05') continue;
    assert.doesNotMatch(result.stdout, new RegExp(other), `a symlink escape must not fire ${other}`);
  }
});

test('F2 symlink allowed: an in-repo link to an in-repo file passes', () => {
  const repo = mkdtempSync(join(tmpdir(), 'flow-cr-link-in-'));
  writeFileSync(join(repo, 'real.md'), 'line one\nline two\n', 'utf8');
  symlinkSync('real.md', join(repo, 'link.md'));

  const { task, receipt } = linkFixture(repo, {
    changed: 'link.md',
    evidence: '`link.md:2`',
  });
  const result = run(['check-return', `--task=${task}`, `--receipt=${receipt}`, `--repo=${repo}`]);

  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('help text lists check-return with DOC-01 and CR-11/CR-12, leaving CR-03/CR-10 to human sampling', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /check-return/);
  assert.match(result.stdout, /DOC-01/);
  assert.match(result.stdout, /CR-11/);
  assert.match(result.stdout, /CR-12/);
  assert.match(result.stdout, /CR-03/);
  assert.match(result.stdout, /CR-10/);
  assert.match(result.stdout, /11 rules/);
  assert.match(result.stdout, /humans sample them/);
});

const GOOD_RECEIPT = join(FIXTURES, 'good', 'receipt.md');

/** Start from the good fixture task package, override fields, write a temp task.json. */
function tempTask(overrides: Record<string, unknown> = {}): string {
  const base = JSON.parse(
    readFileSync(join(FIXTURES, 'good', 'task.json'), 'utf8'),
  ) as Record<string, unknown>;
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-exp-'));
  const task = join(dir, 'task.json');
  writeFileSync(task, JSON.stringify({ ...base, ...overrides }), 'utf8');
  return task;
}

test('E3 task package without an experience record: stderr gains a warning; exit code and findings/summary are unchanged', () => {
  const task = tempTask();

  const human = run(['check-return', `--task=${task}`, `--receipt=${GOOD_RECEIPT}`]);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stderr, /Warning: task package has no experience record/);
  assert.match(human.stderr, /candidates\/rejected\/added\/note/);
  assert.match(human.stderr, /lesson suggest/);
  assert.match(human.stdout, /errors=0 warnings=0/);
  assert.deepEqual(
    human.stdout
      .split('\n')
      .filter((line) => /^\[(error|warning)\]/.test(line)),
    [],
    'warnings never mix into findings lines; findings/summary semantics are unchanged',
  );

  const json = run(['check-return', `--task=${task}`, `--receipt=${GOOD_RECEIPT}`, '--json']);
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.match(json.stderr, /Warning: task package has no experience record/);
  const data = JSON.parse(json.stdout) as {
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.equal(data.ok, true);
  assert.deepEqual(data.summary, { errors: 0, warnings: 0 });
  assert.deepEqual(data.findings, []);
});

test('E3 any record (candidates/rejected/added/note) suppresses the warning; empty arrays or a blank note count as missing', () => {
  const cases: Array<{ name: string; overrides: Record<string, unknown>; warn: boolean }> = [
    { name: 'has candidates', overrides: { experience: { candidates: [{ id: 'L-001' }] } }, warn: false },
    {
      name: 'candidates and note',
      overrides: { experience: { candidates: [{ id: 'L-001' }], note: '项目库无命中' } },
      warn: false,
    },
    { name: 'only note', overrides: { experience: { note: '项目库无命中；通用库无命中' } }, warn: false },
    {
      name: 'only rejected (searching counts even when every candidate is rejected)',
      overrides: { experience: { rejected: [{ id: 'L-007', reason: '误命中' }] } },
      warn: false,
    },
    {
      name: 'only added',
      overrides: { experience: { added: [{ id: 'L-020', reason: '机器未覆盖' }] } },
      warn: false,
    },
    { name: 'candidates empty array', overrides: { experience: { candidates: [] } }, warn: true },
    {
      name: 'candidates empty array and blank note',
      overrides: { experience: { candidates: [], note: '   ' } },
      warn: true,
    },
    {
      name: 'rejected/added empty arrays and blank note',
      overrides: { experience: { rejected: [], added: [], note: '' } },
      warn: true,
    },
  ];

  for (const item of cases) {
    const result = run([
      'check-return',
      `--task=${tempTask(item.overrides)}`,
      `--receipt=${GOOD_RECEIPT}`,
    ]);
    assert.equal(result.status, 0, `${item.name}: ${result.stderr}`);
    if (item.warn) {
      assert.match(result.stderr, /Warning: task package has no experience record/, item.name);
      assert.match(result.stderr, /candidates\/rejected\/added\/note/, item.name);
    } else {
      assert.doesNotMatch(result.stderr, /task package has no experience record/, item.name);
    }
  }
});

const GOOD_RECEIPT_TEXT = readFileSync(GOOD_RECEIPT, 'utf8');

/** Replace the findings-section body in the good fixture receipt; keep other sections and front matter. */
function receiptWithDiscovery(discovery: string): string {
  const heading = '## 本次发现';
  const nextHeading = '## 经验系统交付检查';
  const start = GOOD_RECEIPT_TEXT.indexOf(heading);
  const end = GOOD_RECEIPT_TEXT.indexOf(nextHeading);
  assert.ok(start >= 0 && end > start, 'the good fixture receipt must contain both 本次发现 and 经验系统交付检查');
  return `${GOOD_RECEIPT_TEXT.slice(0, start)}${heading}\n\n${discovery}\n\n${GOOD_RECEIPT_TEXT.slice(end)}`;
}

/** Run the real CLI with a search-recorded temp task package and a receipt carrying the given findings body. */
function runWithDiscovery(discovery: string, extra: string[] = []): RunResult {
  return runWithReceiptText(receiptWithDiscovery(discovery), extra);
}

/** Run the real CLI with a search-recorded temp task package and an arbitrary receipt body. */
function runWithReceiptText(text: string, extra: string[] = []): RunResult {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-receipt-'));
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, text, 'utf8');
  const task = tempTask({ experience: { note: '项目库无命中；通用库无命中（夹具）' } });
  return run(['check-return', `--task=${task}`, `--receipt=${receipt}`, ...extra]);
}

const SIX_FIELD_DISCOVERY = [
  '- 触发信号：两个入口各写一份经验判据。',
  '- 一句话结论：判据收敛到 src/core/experience.ts 的共享纯函数。',
  '- 证据：`tests/experience.test.ts:1`。',
  '- 适用范围：brief 与 check-return 的经验记录判定。',
  '- 失效条件：两个入口不再共用同一判据时重新评估。',
  '- 复核日期：2026-11-26。',
].join('\n');

test('E4 findings section is a numbered list: stderr gains a six-field warning; exit code and findings/summary are unchanged', () => {
  const numbered = [
    '1. 触发信号：两个入口各写一份经验判据。',
    '2. 一句话结论：判据收敛到共享纯函数。',
    '3. 证据：先红后绿。',
    '4. 适用范围：brief 与 check-return。',
    '5. 失效条件：两个入口不再共用判据。',
    '6. 复核日期：2026-11-26。',
  ].join('\n');

  const human = runWithDiscovery(numbered);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stderr, /## 本次发现/);
  assert.match(human.stderr, /six-field/);
  assert.match(human.stderr, /lesson add will fail/);
  assert.match(human.stderr, /- field: value/);
  assert.match(human.stderr, /无新增/);
  // A warning is not a finding: stdout summary/findings lines are unchanged.
  assert.match(human.stdout, /errors=0 warnings=0/);
  assert.deepEqual(
    human.stdout.split('\n').filter((line) => /^\[(error|warning)\]/.test(line)),
    [],
  );
  // Without --base the limited-scope note still appears; the new warning is appended after it, never as an error line.
  assert.match(human.stderr, /limited scope/);

  const json = runWithDiscovery(numbered, ['--json']);
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.match(json.stderr, /lesson add will fail/);
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.deepEqual(data.summary, { errors: 0, warnings: 0 });
  assert.deepEqual(data.findings, []);
});

test('E5 findings section: missing fields or empty values warn; a complete six-field block or a suffixed Chinese no-op does not', () => {
  const cases: Array<{ name: string; discovery: string; warn: boolean }> = [
    {
      name: 'missing review date',
      discovery: SIX_FIELD_DISCOVERY.split('\n')
        .filter((line) => !line.startsWith('- 复核日期'))
        .join('\n'),
      warn: true,
    },
    {
      name: 'empty evidence value',
      discovery: SIX_FIELD_DISCOVERY.replace('- 证据：`tests/experience.test.ts:1`。', '- 证据： '),
      warn: true,
    },
    { name: 'all six fields present', discovery: SIX_FIELD_DISCOVERY, warn: false },
    {
      name: 'six fields with ASCII colons',
      discovery: SIX_FIELD_DISCOVERY.replace(/：/g, ':'),
      warn: false,
    },
    { name: 'bare no-op', discovery: '无。', warn: false },
    { name: 'suffixed no-op', discovery: '无新增。', warn: false },
    { name: 'no-op with experience suffix', discovery: '无新增经验。', warn: false },
  ];

  for (const item of cases) {
    const result = runWithDiscovery(item.discovery);
    assert.equal(result.status, 0, `${item.name}: ${result.stdout}${result.stderr}`);
    if (item.warn) {
      assert.match(result.stderr, /six-field/, item.name);
      assert.match(result.stderr, /lesson add will fail/, item.name);
      assert.match(result.stderr, /- field: value/, item.name);
    } else {
      assert.doesNotMatch(result.stderr, /lesson add will fail/, item.name);
      assert.doesNotMatch(result.stderr, /本次发现.*six-field/, item.name);
    }
    // With or without the warning, findings/summary and the exit code are unchanged.
    assert.match(result.stdout, /errors=0 warnings=0/, item.name);
    assert.doesNotMatch(result.stdout, /^\[(error|warning)\]/m, item.name);
  }
});

// --- PF-EXP-01 C3: named EXP-01 experience-closure warning -------------------

test('PF-EXP-01 C3: a complete no-new declaration or a same-line disposition closes 本次发现 (no EXP-01 warning)', () => {
  const cases = [
    '无新增经验',
    '无新增经验/知识/规则',
    '无新增。',
    '- 采纳 L-001：用同一夹具核对两个入口。',
    '- 采纳 L-001的做法。', // F-02: an ID glued to the following Han text still closes.
    '- 未采纳 L-002的提议：本次未改变收录格式。',
    '- 未采纳 L-002：本次未改变收录格式。',
    '- 采纳 LESSON-GEN-017：门禁自身要能证明会红。',
    '- 采纳 OP-003 与 KIT-002、GEN-PF-EXP-01：按来源记录。',
  ];
  for (const discovery of cases) {
    const result = runWithDiscovery(discovery);
    assert.equal(result.status, 0, `${discovery}: ${result.stdout}${result.stderr}`);
    assert.doesNotMatch(result.stderr, /EXP-01/, discovery);
    assert.match(result.stdout, /errors=0 warnings=0/, discovery);
    assert.doesNotMatch(result.stdout, /^\[(error|warning)\]/m, discovery);
  }
});

test('PF-EXP-01 C3: missing closure gives a named EXP-01 warning but keeps exit 0 and unchanged findings', () => {
  const cases = [
    '无', // historical bare no-op
    '本次顺手整理了两处注释。', // free text
    '- L-001：用同一夹具核对两个入口。', // only an ID
    '- 采纳：无来源记录。', // only an action
    '- 采纳 L-：未记录编号。', // bare prefix
    '- 采纳 NULL-001：脏词子串。', // ID as a dirty-word substring
    SIX_FIELD_DISCOVERY, // brand-new discovery with no citable old experience
  ];
  for (const discovery of cases) {
    const result = runWithDiscovery(discovery);
    assert.equal(result.status, 0, `${discovery}: ${result.stdout}${result.stderr}`);
    assert.match(result.stderr, /EXP-01/, discovery);
    assert.match(result.stderr, /## 本次发现/, discovery);
    // Only asserting exit 0 would let a missed detection pass; assert the warning itself.
    assert.match(result.stdout, /errors=0 warnings=0/, discovery);
    assert.doesNotMatch(result.stdout, /^\[(error|warning)\]/m, discovery);
  }
});

test('PF-EXP-01 C3: --json keeps stdout pure while the EXP-01 warning stays on stderr', () => {
  const result = runWithDiscovery('无', ['--json']);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /EXP-01/);
  const data = JSON.parse(result.stdout) as {
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.equal(data.ok, true);
  assert.deepEqual(data.summary, { errors: 0, warnings: 0 });
  assert.deepEqual(data.findings, []);
});

test('PF-EXP-01 C3: an ID mentioned in another section cannot close 本次发现', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-exp-isolation-'));
  const receipt = join(dir, 'receipt.md');
  const withId = GOOD_RECEIPT_TEXT.replace(
    '## 经验系统交付检查\n\n',
    '## 经验系统交付检查\n\n- 采纳 L-001：别处提及。\n',
  );
  const start = withId.indexOf('## 本次发现');
  const end = withId.indexOf('## 经验系统交付检查');
  writeFileSync(
    receipt,
    `${withId.slice(0, start)}## 本次发现\n\n本次顺手整理了两处注释。\n\n${withId.slice(end)}`,
    'utf8',
  );
  const task = tempTask({ experience: { note: '项目库无命中；通用库无命中（夹具）' } });
  const result = run(['check-return', `--task=${task}`, `--receipt=${receipt}`]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stderr, /EXP-01/);
});

test('PF-EXP-01-FIX C2: EXP-01/CR-11 read only the exact "## 本次发现" title (F-03)', () => {
  const base = receiptWithDiscovery('无新增');
  const missingExact = base.replace('## 本次发现\n', '## Findings\n');
  const suffixedOnly = base.replace('## 本次发现\n', '## 本次发现与建议\n');
  const emptyExact = receiptWithDiscovery('');

  // Missing exact title: CR-11 fires; EXP-01 has no section to warn about.
  for (const [name, text] of [
    ['Findings only', missingExact],
    ['suffixed title only', suffixedOnly],
    ['empty exact title', emptyExact],
  ] as const) {
    const result = runWithReceiptText(text);
    assert.equal(result.status, 1, `${name}: ${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /CR-11/, name);
    assert.match(result.stdout, /本次发现/, name);
    if (name !== 'empty exact title') assert.doesNotMatch(result.stderr, /EXP-01/, name);
  }

  // Findings before or after an empty exact section cannot answer for it.
  const findingsBefore = emptyExact.replace(
    '## 本次发现\n',
    '## Findings\n\n无新增\n\n## 本次发现\n',
  );
  const findingsAfter = emptyExact.replace(
    '## 经验系统交付检查\n',
    '## Findings\n\n无新增\n\n## 经验系统交付检查\n',
  );
  for (const [name, text] of [
    ['Findings before', findingsBefore],
    ['Findings after', findingsAfter],
  ] as const) {
    const result = runWithReceiptText(text);
    assert.equal(result.status, 1, `${name}: ${result.stdout}${result.stderr}`);
    assert.match(result.stdout, /CR-11/, name);
    assert.match(result.stdout, /本次发现/, name);
  }

  // A non-empty unclosed exact section: no CR-11, but EXP-01 warns and the exit code stays 0.
  const unclosed = runWithReceiptText(receiptWithDiscovery('本次顺手整理了两处注释。'));
  assert.equal(unclosed.status, 0, unclosed.stdout + unclosed.stderr);
  assert.doesNotMatch(unclosed.stdout, /CR-11/);
  assert.match(unclosed.stderr, /EXP-01/);
  assert.match(unclosed.stdout, /errors=0 warnings=0/);

  // A closed exact section using the same-line "采纳 L-001的做法" form: no CR-11 and no EXP-01.
  const closed = runWithReceiptText(receiptWithDiscovery('- 采纳 L-001的做法。'));
  assert.equal(closed.status, 0, closed.stdout + closed.stderr);
  assert.doesNotMatch(closed.stdout, /CR-11/);
  assert.doesNotMatch(closed.stderr, /EXP-01/);
  assert.match(closed.stdout, /errors=0 warnings=0/);
});

test('PF-EXP-01 C3: disposition-only sections get no false six-field warning; a started but incomplete record still does', () => {
  const dispositionOnly = runWithDiscovery('- 采纳 L-001：用同一夹具核对两个入口。');
  assert.equal(dispositionOnly.status, 0);
  assert.doesNotMatch(dispositionOnly.stderr, /lesson add will fail/);
  assert.doesNotMatch(dispositionOnly.stderr, /EXP-01/);

  const incomplete = SIX_FIELD_DISCOVERY.split('\n')
    .filter((line) => !line.startsWith('- 复核日期'))
    .join('\n');
  const started = runWithDiscovery(incomplete);
  assert.equal(started.status, 0);
  assert.match(started.stderr, /lesson add will fail/);
  assert.match(started.stderr, /EXP-01/);
});

test('PF-EXP-01 C3: CR-09 / CR-11 and input errors keep their exit codes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-exp-cr-rules-'));
  const receipt = join(dir, 'receipt.md');
  const task = tempTask({ experience: { note: '项目库无命中；通用库无命中（夹具）' } });

  const noExperienceSection = GOOD_RECEIPT_TEXT.replace(/## 经验系统交付检查[\s\S]*$/, '');
  writeFileSync(receipt, noExperienceSection, 'utf8');
  const cr09 = run(['check-return', `--task=${task}`, `--receipt=${receipt}`]);
  assert.equal(cr09.status, 1);
  assert.match(cr09.stdout, /CR-09/);

  const noDiscovery = GOOD_RECEIPT_TEXT.replace(/## 本次发现[\s\S]*?(?=## 经验系统交付检查)/, '');
  writeFileSync(receipt, noDiscovery, 'utf8');
  const cr11 = run(['check-return', `--task=${task}`, `--receipt=${receipt}`]);
  assert.equal(cr11.status, 1);
  assert.match(cr11.stdout, /CR-11/);
});

test('PF-EXP-01 C1: a malformed experience exits 2 in check-return, naming the field and printing no stack', () => {
  const cases: Array<[unknown, RegExp]> = [
    [null, /experience must be an object/],
    [[], /experience must be an object/],
    [{ candidates: 'x' }, /experience\.candidates must be an array/],
    [{ candidates: [1] }, /experience\.candidates\[0\] must be an object/],
    [{ candidates: [{ id: 7 }] }, /experience\.candidates\[0\]\.id must be a string/],
    [{ candidates: [{}, {}, {}, {}] }, /experience\.candidates.*at most 3/],
  ];
  for (const [experience, field] of cases) {
    const result = run([
      'check-return',
      `--task=${tempTask({ experience })}`,
      `--receipt=${GOOD_RECEIPT}`,
    ]);
    assert.equal(result.status, 2, `${JSON.stringify(experience)}: ${result.stderr}`);
    assert.match(result.stderr, field);
    assert.equal(result.stdout, '');
    assert.deepEqual(stackLines(result.stderr), []);
  }
});

/** Replace the self-decision / human-review sections in the good fixture receipt; null = whole section missing, '' = empty section. */
function receiptWithReview(self: string | null, review: string | null): string {
  const start = GOOD_RECEIPT_TEXT.indexOf('## 自决记录');
  const end = GOOD_RECEIPT_TEXT.indexOf('## 本次发现');
  assert.ok(start >= 0 && end > start, 'the good fixture receipt must contain both 自决记录 and 本次发现');
  const block = [
    self === null ? '' : `## 自决记录\n\n${self}\n\n`,
    review === null ? '' : `## 需要人工复核\n\n${review}\n\n`,
  ].join('');
  return `${GOOD_RECEIPT_TEXT.slice(0, start)}${block}${GOOD_RECEIPT_TEXT.slice(end)}`;
}

/** Temp task package with a search record plus a receipt with the two given sections; isolates other warnings. */
function runWithReview(
  self: string | null,
  review: string | null,
  extra: string[] = [],
): RunResult {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-review-'));
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, receiptWithReview(self, review), 'utf8');
  const task = tempTask({ experience: { note: '项目库无命中；通用库无命中（夹具）' } });
  return run(['check-return', `--task=${task}`, `--receipt=${receipt}`, ...extra]);
}

test('E6 receipt missing or emptying both sections: stderr warnings; exit code and findings/summary are unchanged', () => {
  const bothMissing = runWithReview(null, null);
  assert.equal(bothMissing.status, 0, bothMissing.stdout + bothMissing.stderr);
  assert.match(bothMissing.stderr, /missing the "## 自决记录" section/);
  assert.match(bothMissing.stderr, /missing the "## 需要人工复核" section/);
  assert.doesNotMatch(bothMissing.stderr, /section is empty/);
  // A warning is not a finding: neither stdout summary nor findings change.
  assert.match(bothMissing.stdout, /errors=0 warnings=0/);
  assert.doesNotMatch(bothMissing.stdout, /^\[(error|warning)\]/m);

  // Empty section: the heading exists but has no content (subheadings do not count).
  const empty = runWithReview('', '### 只有子标题\n');
  assert.equal(empty.status, 0, empty.stdout + empty.stderr);
  assert.match(empty.stderr, /the "## 自决记录" section is empty/);
  assert.match(empty.stderr, /the "## 需要人工复核" section is empty/);

  // Only one section missing: warn about that one only; a suffixed Chinese no-op in the other counts as answered.
  const partial = runWithReview(null, '无新增。');
  assert.equal(partial.status, 0);
  assert.match(partial.stderr, /missing the "## 自决记录" section/);
  assert.doesNotMatch(partial.stderr, /## 需要人工复核/);

  // Legacy receipts still work: exit 1 semantics are unchanged (bad-04 fires CR-05 only), plus one extra warning.
  const legacyBad = run(fixtureArgs('bad-04'));
  assert.equal(legacyBad.status, 1);
  assert.match(legacyBad.stdout, /CR-05/);
  assert.match(legacyBad.stdout, /errors=1/);
  assert.match(legacyBad.stderr, /missing the "## 自决记录" section/);
  assert.match(legacyBad.stderr, /missing the "## 需要人工复核" section/);
});

test('E7 Chinese no-op forms (bare/suffixed) or free text passes in both sections; no table required', () => {
  const noChange = runWithReview('无。', '无新增。');
  assert.equal(noChange.status, 0, noChange.stdout + noChange.stderr);
  assert.doesNotMatch(noChange.stderr, /自决记录|需要人工复核/);
  assert.match(noChange.stdout, /errors=0 warnings=0/);

  const freeText = runWithReview(
    '- 自决 1：先按任务包契约做，不中途提问。\n- 自决 2：测试缺夹具时自建临时目录。\n\n补充段落：不强制表格。',
    '| 项 | 说明 |\n|---|---|\n| 命名 | 需要人确认 |',
  );
  assert.equal(freeText.status, 0, freeText.stdout + freeText.stderr);
  assert.doesNotMatch(freeText.stderr, /自决记录|需要人工复核/);
  assert.doesNotMatch(freeText.stdout, /^\[(error|warning)\]/m);
});

test('E8 section warnings stay on stderr: --json findings/summary and top-level fields are unchanged', () => {
  const missing = runWithReview(null, null, ['--json']);
  assert.equal(missing.status, 0, missing.stdout + missing.stderr);
  const data = JSON.parse(missing.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.deepEqual(Object.keys(data).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.ok, true);
  assert.deepEqual(data.summary, { errors: 0, warnings: 0 });
  assert.deepEqual(data.findings, []);
  assert.match(missing.stderr, /missing the "## 自决记录" section/);
  assert.equal(missing.stdout.trim().split('\n').length, 1, '--json stdout carries exactly one object');

  const noChange = runWithReview('无。', '无。', ['--json']);
  assert.equal(noChange.status, 0);
  assert.doesNotMatch(noChange.stderr, /自决记录|需要人工复核/);
});

/** DOC-01 minimal task package plus receipt: only doc_impact and the changed-files section vary. */
function docImpactFixture(
  docImpact: unknown | undefined,
  changedFiles: string[],
): { task: string; receipt: string } {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-doc-'));
  const task: Record<string, unknown> = {
    id: 'T-DOC-01',
    criteria: [{ id: 'K1', statement: '文档影响闭环' }],
    allowed_paths: ['docs/**'],
    forbidden_paths: [],
    reviewer: '主会话',
  };
  if (docImpact !== undefined) task.doc_impact = docImpact;
  const taskPath = join(dir, 'task.json');
  writeFileSync(taskPath, `${JSON.stringify(task, null, 2)}\n`, 'utf8');

  const receiptPath = join(dir, 'receipt.md');
  writeFileSync(
    receiptPath,
    `---
title: 交付记录 · T-DOC-01
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-11-01
verified_against: HEAD
---

# 交付记录：T-DOC-01

## 变更文件

${changedFiles.map((path) => `- \`${path}\``).join('\n')}

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 K1 通过。

## 未验证

无。

## 自决记录

无。

## 需要人工复核

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。
`,
    'utf8',
  );
  return { task: taskPath, receipt: receiptPath };
}

function runDocFixture(
  docImpact: unknown | undefined,
  changedFiles: string[],
  extra: string[] = [],
): RunResult {
  const fixture = docImpactFixture(docImpact, changedFiles);
  return run([
    'check-return',
    `--task=${fixture.task}`,
    `--receipt=${fixture.receipt}`,
    ...extra,
  ]);
}

test('DOC-01: a declared update missing from the receipt exits 1, names the path, and leaves other CRs alone', () => {
  const result = runDocFixture(
    { update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'] },
    ['docs/DESIGN.md'],
  );

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /DOC-01/);
  assert.match(result.stdout, /docs\/RUNBOOK\.md/);
  assert.doesNotMatch(result.stdout, /docs\/DESIGN\.md/);
  assert.match(result.stdout, /errors=1 warnings=0/);
  assert.doesNotMatch(result.stderr, /task package has no doc_impact/);
});

test('DOC-01: all updates present after posix normalization exits 0; note-only exits 0 with no finding', () => {
  const ok = runDocFixture(
    { update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'] },
    ['./docs/DESIGN.md', 'docs//RUNBOOK.md'],
  );
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.doesNotMatch(ok.stdout, /DOC-01/);
  assert.match(ok.stdout, /errors=0 warnings=0/);

  const noteOnly = runDocFixture({ note: '本次只改代码，不需更新文档。' }, ['docs/DESIGN.md']);
  assert.equal(noteOnly.status, 0, noteOnly.stdout + noteOnly.stderr);
  assert.doesNotMatch(noteOnly.stdout, /DOC-01/);
  assert.doesNotMatch(noteOnly.stderr, /task package has no doc_impact/);
});

test('DOC-01: a task package without doc_impact warns on stderr only; findings/summary/exit code are unchanged', () => {
  const human = runDocFixture(undefined, ['docs/DESIGN.md']);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stderr, /Warning: task package has no doc_impact/);
  assert.match(human.stderr, /## 变更文件/);
  assert.match(human.stderr, /DOC-01/);
  assert.match(human.stdout, /errors=0 warnings=0/);
  assert.deepEqual(
    human.stdout.split('\n').filter((line) => /^\[(error|warning)\]/.test(line)),
    [],
  );

  const json = runDocFixture(undefined, ['docs/DESIGN.md'], ['--json']);
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.match(json.stderr, /Warning: task package has no doc_impact/);
  const data = JSON.parse(json.stdout) as {
    schemaVersion: number;
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.deepEqual(Object.keys(data).sort(), ['findings', 'ok', 'schemaVersion', 'summary']);
  assert.equal(data.ok, true);
  assert.deepEqual(data.summary, { errors: 0, warnings: 0 });
  assert.deepEqual(data.findings, []);
});

test('DOC-01: a declared update suppresses the "not declared" warning; the JSON report keeps its shape', () => {
  const json = runDocFixture(
    { update: ['docs/DESIGN.md'] },
    ['docs/DESIGN.md'],
    ['--json'],
  );
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.doesNotMatch(json.stderr, /task package has no doc_impact/);
  const data = JSON.parse(json.stdout) as {
    ok: boolean;
    findings: Array<{ rule: string }>;
  };
  assert.equal(data.ok, true);
  assert.deepEqual(data.findings, []);

  const missing = runDocFixture(
    { update: ['docs/DESIGN.md'] },
    ['docs/RUNBOOK.md'],
    ['--json'],
  );
  assert.equal(missing.status, 1, missing.stdout + missing.stderr);
  const report = JSON.parse(missing.stdout) as {
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: Array<{ rule: string; severity: string; message: string }>;
  };
  assert.equal(report.ok, false);
  assert.deepEqual(report.summary, { errors: 1, warnings: 0 });
  assert.equal(report.findings[0]?.rule, 'DOC-01');
  assert.equal(report.findings[0]?.severity, 'error');
  assert.match(report.findings[0]?.message ?? '', /docs\/DESIGN\.md/);
});

test('DOC-01: bad doc_impact also exits 2 in check-return, names the field, and shows no stack trace', () => {
  for (const bad of [
    {},
    { update: [] },
    { update: ['/abs/DESIGN.md'] },
    { update: ['../DESIGN.md'] },
    { note: 42 },
  ]) {
    const result = runDocFixture(bad, ['docs/DESIGN.md']);
    assert.equal(result.status, 2, JSON.stringify(bad));
    assert.match(result.stderr, /doc_impact/, JSON.stringify(bad));
    assert.match(result.stderr, /Fix the --task file/, JSON.stringify(bad));
    assert.deepEqual(stackLines(result.stderr), [], JSON.stringify(bad));
  }

  const json = runDocFixture({ update: ['/abs/DESIGN.md'] }, ['docs/DESIGN.md'], ['--json']);
  assert.equal(json.status, 2);
  assert.equal(json.stderr, '', 'stderr must be empty for a JSON error envelope');
  const envelope = JSON.parse(json.stdout) as {
    schemaVersion: number;
    ok: boolean;
    error: { code: string; message: string };
  };
  assert.equal(envelope.schemaVersion, 1);
  assert.equal(envelope.ok, false);
  assert.equal(envelope.error.code, 'input');
  assert.match(envelope.error.message, /doc_impact\.update\[0\]/);
});

// ---------------------------------------------------------------------------
// PF-EFF-06 C1: unsupported task-package path declarations are rejected before
// any git command — exit 2, naming every declaration verbatim.
// Red before the wiring: the same package produced CR-04/CR-12 findings from a
// check-return that had already run `git diff`/`git status` (exit 1).
// ---------------------------------------------------------------------------

test('PF-EFF-06 C1: check-return exits 2 naming the middle wildcard before any git command', () => {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-preflight-'));
  const taskFile = join(dir, 'task.json');
  const receiptFile = join(dir, 'receipt.md');
  writeFileSync(
    taskFile,
    JSON.stringify({
      id: 'T-PREFLIGHT',
      title: 'wildcard preflight',
      role: 'builder',
      criteria: [{ id: 'K1', statement: 'K1' }],
      allowed_paths: ['src/**', 'tool*.ts'],
      forbidden_paths: ['sql/*_validation_trials.sql'],
      reviewer: 'lead',
    }),
    'utf8',
  );
  writeFileSync(
    receiptFile,
    [
      '---',
      'title: 交付记录 · T-PREFLIGHT',
      'doc_type: delivery_receipt',
      'status: READY_FOR_REVIEW',
      'owner: builder',
      'last_verified: 2026-12-04',
      'verified_against: 0104a90',
      '---',
      '',
      '## 变更文件',
      '',
      '- `src/app.ts`',
      '',
    ].join('\n'),
    'utf8',
  );
  // Run against the real repository with --base: pre-fix, the git diff ran and
  // the result was exit 1 with CR findings; post-fix nothing touches git.
  const result = run(['check-return', `--task=${taskFile}`, `--receipt=${receiptFile}`, '--base=HEAD', '--json']);
  assert.equal(result.status, 2, `${result.stdout}\n${result.stderr}`);
  assert.match(`${result.stdout}${result.stderr}`, /tool\*\.ts/, 'allowed_paths offender must be named verbatim');
  assert.match(`${result.stdout}${result.stderr}`, /sql\/\*_validation_trials\.sql/, 'forbidden_paths offender must be named verbatim');
  assert.doesNotMatch(result.stdout, /CR-12/, 'no git-diff-derived finding may appear: git was never consulted');
  assert.doesNotMatch(result.stderr, /^\s+at\s+/m, 'exit-2 errors carry no stack trace');
});

// ---------------------------------------------------------------------------
// PF-EFF-06 C3: the check-return fact layer keeps its sealing verdicts exact
// after the sealing helpers moved to src/core/receipt.ts. Both regressions use
// a real temp git repository with a sealed receipt (base -> D1 -> receipt D2).
// ---------------------------------------------------------------------------

function gitIn(repo: string, args: string[]): string {
  const result = spawnSync('git', args, {
    cwd: repo,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  assert.equal(result.status, 0, `git ${args.join(' ')} failed: ${result.stderr}`);
  return result.stdout.trim();
}

function sealedFactsRepo(t: { after: (fn: () => void) => void }): {
  repo: string;
  task: string;
  receiptAbs: string;
  receiptRel: string;
  base: string;
  head: string;
} {
  const repo = mkdtempSync(join(tmpdir(), 'flow-cr-sealed-'));
  t.after(() => {
    try {
      rmSync(repo, { recursive: true, force: true });
    } catch {}
  });
  gitIn(repo, ['init', '-q', '-b', 'main']);
  gitIn(repo, ['config', 'user.name', 'Fixture Author']);
  gitIn(repo, ['config', 'user.email', 'fixture@example.com']);
  gitIn(repo, ['config', 'commit.gpgsign', 'false']);
  mkdirSync(join(repo, 'src'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/evidence/T-SEAL'), { recursive: true });
  mkdirSync(join(repo, 'docs/engineering/tasks'), { recursive: true });
  writeFileSync(join(repo, 'src/app.ts'), 'export const value = 1;\n', 'utf8');
  gitIn(repo, ['add', '-A']);
  gitIn(repo, ['commit', '-qm', 'baseline']);
  const base = gitIn(repo, ['rev-parse', 'HEAD']);

  const evidenceRel = 'docs/engineering/evidence/T-SEAL/K1.md';
  const receiptRel = 'docs/engineering/tasks/交付-T-SEAL.md';
  writeFileSync(join(repo, 'src/app.ts'), 'export const value = 2;\n', 'utf8');
  writeFileSync(join(repo, evidenceRel), '# 证据 K1\n\n命令与退出码见回执。\n', 'utf8');
  gitIn(repo, ['add', '-A']);
  gitIn(repo, ['commit', '-qm', 'implement']);
  const head = gitIn(repo, ['rev-parse', 'HEAD']);
  const evidenceBlob = gitIn(repo, ['rev-parse', `HEAD:${evidenceRel}`]);

  const facts = JSON.stringify(
    {
      base,
      head,
      changedCount: 2,
      commands: [{ command: 'node --test tests/x.test.ts', exitCode: 0, total: 3, passed: 3, failed: 0 }],
      evidence: [{ path: evidenceRel, blob: evidenceBlob }],
    },
    null,
    2,
  );
  const receiptAbs = join(repo, receiptRel);
  writeFileSync(
    receiptAbs,
    `---
title: 交付记录 · T-SEAL
doc_type: record
status: READY_FOR_REVIEW
owner: 实现者
last_verified: 2026-12-04
verified_against: ${head}
---

# 交付记录：T-SEAL

## 变更文件

- \`src/app.ts\`
- \`${evidenceRel}\`
- \`${receiptRel}\`

## 验证证据

先红：\`exit 1\`；后绿：\`exit 0\`。判据 K1 通过。

## 未验证

无。

## 本次发现

无。

## 经验系统交付检查

无新增经验/知识/规则。

## 交付事实

\`\`\`json
${facts}
\`\`\`
`,
    'utf8',
  );
  const fixtureDir = mkdtempSync(join(tmpdir(), 'flow-cr-sealed-task-'));
  t.after(() => {
    try {
      rmSync(fixtureDir, { recursive: true, force: true });
    } catch {}
  });
  const task = join(fixtureDir, 'task.json');
  writeFileSync(
    task,
    JSON.stringify({
      id: 'T-SEAL',
      title: 'sealed receipt wiring',
      role: 'builder',
      criteria: [{ id: 'K1', statement: 'criterion 1', evidence: evidenceRel }],
      allowed_paths: ['src/app.ts', 'docs/engineering/tasks/交付-T-SEAL.md', 'docs/engineering/evidence/T-SEAL/**'],
      forbidden_paths: [],
      reviewer: '审查人',
    }),
    'utf8',
  );
  gitIn(repo, ['add', '-A']);
  gitIn(repo, ['commit', '-qm', 'receipt']);
  return { repo, task, receiptAbs, receiptRel, base, head };
}

function runSealed(f: { repo: string; task: string; receiptAbs: string; base: string }, extra: string[] = []): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(
    process.execPath,
    [
      CLI,
      'check-return',
      `--task=${f.task}`,
      `--receipt=${f.receiptAbs}`,
      `--repo=${f.repo}`,
      `--base=${f.base}`,
      ...extra,
    ],
    { encoding: 'utf8', cwd: f.repo },
  );
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

test('PF-EFF-06 C3: a working-tree edit deleting ## 交付事实 fails FACT-02 naming BOTH blobs (receipt.ts sealing helpers)', (t) => {
  const f = sealedFactsRepo(t);
  const committed = gitIn(f.repo, ['rev-parse', `HEAD:${f.receiptRel}`]);
  const text = readFileSync(f.receiptAbs, 'utf8');
  const cut = text.indexOf('\n## 交付事实');
  assert.notEqual(cut, -1, 'the fixture must seal a facts section');
  writeFileSync(f.receiptAbs, `${text.slice(0, cut)}\n`, 'utf8');
  const working = gitIn(f.repo, ['hash-object', '--', f.receiptAbs]);
  assert.notEqual(working, committed);

  const result = runSealed(f);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /\[error\] FACT-02/);
  assert.match(result.stdout, /section-removal bypass/);
  assert.match(result.stdout, new RegExp(working), 'the working-tree hash must be named');
  assert.match(result.stdout, new RegExp(committed), 'the committed blob must be named');
});

test('PF-EFF-06 C3: a stale committed receipt fails FACT-02 with the EXACT expected/actual hashes (no model rerun)', (t) => {
  const f = sealedFactsRepo(t);
  const committed = gitIn(f.repo, ['rev-parse', `HEAD:${f.receiptRel}`]);
  writeFileSync(f.receiptAbs, `${readFileSync(f.receiptAbs, 'utf8')}\n`, 'utf8');
  const working = gitIn(f.repo, ['hash-object', '--', f.receiptAbs]);
  assert.notEqual(working, committed);

  const result = runSealed(f, ['--json']);
  assert.equal(result.status, 1, `${result.stdout}\n${result.stderr}`);
  const data = JSON.parse(result.stdout) as { findings: Array<{ rule: string; message: string }> };
  const fact02 = data.findings.filter((finding) => finding.rule === 'FACT-02');
  assert.equal(fact02.length, 1, JSON.stringify(data.findings, null, 2));
  const message = fact02[0]?.message ?? '';
  assert.match(message, new RegExp(`hashes to ${working}\\b`), `exact working hash expected in: ${message}`);
  assert.match(message, new RegExp(`blob is ${committed}\\b`), `exact committed hash expected in: ${message}`);
});
