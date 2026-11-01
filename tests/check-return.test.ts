import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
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

/** 以子进程方式跑真实 CLI：断言退出码与两个输出流，不做任何 mock。 */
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

/** 退出 2 的错误不允许把堆栈甩给用户（DESIGN §4.4）。 */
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
  { dir: 'bad-10', rule: 'CR-11', token: '为空' },
];

test('B1 好夹具：退出 0，errors=0，无 [error] 行', () => {
  const result = run(fixtureArgs('good'));

  assert.equal(result.status, 0);
  assert.match(result.stdout, /errors=0/);
  assert.match(result.stdout, /warnings=0/);
  assert.doesNotMatch(result.stdout, /\[error\]/);
});

for (const { dir, rule, token } of BAD_CASES) {
  test(`B2—B11 ${dir}：退出 1，只命中 ${rule}`, () => {
    const result = run(fixtureArgs(dir));

    assert.equal(result.status, 1, `stderr：${result.stderr}`);
    assert.match(result.stdout, new RegExp(rule));
    assert.match(result.stdout, new RegExp(token));
    assert.match(result.stdout, /errors=1/);
    assert.match(result.stdout, /warnings=0/);

    // L-003：每个反例只破坏一条规则，不能靠别的规则“顺带”变红。
    for (const other of IMPLEMENTED_RULES) {
      if (other === rule) continue;
      assert.doesNotMatch(result.stdout, new RegExp(other), `${dir} 不应命中 ${other}`);
    }
  });
}

test('B10 --json 好夹具：stdout 只有一个可解析 JSON 对象，字段齐全', () => {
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

test('B10 --json 坏夹具：ok=false，findings 带 rule/severity/message/hint', () => {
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

test('B11 缺 --task：退出 2，stderr 有 --task、修法，无堆栈', () => {
  const result = run(['check-return', `--receipt=${FIXTURES}/good/receipt.md`]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--task/);
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
  assert.equal(result.stdout.trim(), '');
});

test('B11 缺 --receipt：退出 2，stderr 有 --receipt 与修法', () => {
  const result = run(['check-return', `--task=${FIXTURES}/good/task.json`]);

  assert.equal(result.status, 2);
  assert.match(result.stderr, /--receipt/);
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 任务包 JSON 损坏：退出 2，stderr 有路径、原因、修法，无堆栈', () => {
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
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 回执不存在：退出 2，stderr 有路径与修法，无堆栈', () => {
  const missing = `${FIXTURES}/good/nope.md`;
  const result = run([
    'check-return',
    `--task=${FIXTURES}/good/task.json`,
    `--receipt=${missing}`,
  ]);

  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes(missing));
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 回执没有 front matter：退出 2（解析失败），不是 exit 1', () => {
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
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 未知标志 / 空值：退出 2，无堆栈', () => {
  const unknown = run(['check-return', '--nope']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /--nope/);
  assert.deepEqual(stackLines(unknown.stderr), []);

  const empty = run(['check-return', '--task=', `--receipt=${FIXTURES}/good/receipt.md`]);
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /--task/);
  assert.deepEqual(stackLines(empty.stderr), []);
});

test('B11 --repo 不存在：退出 2，stderr 有路径与修法', () => {
  const result = run(fixtureArgs('good', ['--repo=/nope/definitely-not-here']));

  assert.equal(result.status, 2);
  assert.ok(result.stderr.includes('/nope/definitely-not-here'));
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
});

test('B11 任务包字段非法：退出 2，stderr 指出字段名', () => {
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
  assert.match(result.stderr, /修法/);
  assert.deepEqual(stackLines(result.stderr), []);
});


/** 临时仓库 + 最小任务包/回执；供符号链接边界用例复用。 */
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

test('B12 CR-05 的 file:line 相对 --repo 解析：行号在范围内通过，超行报 CR-05', () => {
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


test('F2 符号链接逃逸：仓库内链接指向仓库外 → CR-05，且不读取越界文件', () => {
  const repo = mkdtempSync(join(tmpdir(), 'flow-cr-link-out-'));
  const outside = mkdtempSync(join(tmpdir(), 'flow-cr-outside-'));
  const secret = join(outside, 'secret.txt');
  writeFileSync(secret, 'top secret\n', 'utf8');
  // 越界文件设为不可读：若实现先去读再判断，会报“无法读取”而不是“越出仓库”。
  chmodSync(secret, 0o000);
  symlinkSync(secret, join(repo, 'leak.txt'));

  const { task, receipt } = linkFixture(repo, {
    changed: 'leak.txt',
    evidence: '`leak.txt:1`',
  });
  const result = run(['check-return', `--task=${task}`, `--receipt=${receipt}`, `--repo=${repo}`]);

  assert.equal(result.status, 1);
  assert.match(result.stdout, /CR-05/);
  assert.match(result.stdout, /越出仓库/);
  assert.doesNotMatch(result.stdout, /无法读取/);
  for (const other of IMPLEMENTED_RULES) {
    if (other === 'CR-05') continue;
    assert.doesNotMatch(result.stdout, new RegExp(other), `符号链接越界不应命中 ${other}`);
  }
});

test('F2 符号链接放行：仓库内链接指向仓库内文件 → 通过', () => {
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

test('帮助文本列出 check-return，注明 11 条规则、DOC-01、CR-11/CR-12，以及 CR-03/CR-10 留给人抽样', () => {
  const result = run(['help']);

  assert.equal(result.status, 0);
  assert.match(result.stdout, /check-return/);
  assert.match(result.stdout, /11 条/);
  assert.match(result.stdout, /DOC-01/);
  assert.match(result.stdout, /CR-11/);
  assert.match(result.stdout, /CR-12/);
  assert.match(result.stdout, /CR-03/);
  assert.match(result.stdout, /CR-10/);
  assert.match(result.stdout, /留给人抽样/);
});

const GOOD_RECEIPT = join(FIXTURES, 'good', 'receipt.md');

/** 以好夹具任务包为底，覆盖 experience 后写临时 task.json。 */
function tempTask(overrides: Record<string, unknown> = {}): string {
  const base = JSON.parse(
    readFileSync(join(FIXTURES, 'good', 'task.json'), 'utf8'),
  ) as Record<string, unknown>;
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-exp-'));
  const task = join(dir, 'task.json');
  writeFileSync(task, JSON.stringify({ ...base, ...overrides }), 'utf8');
  return task;
}

test('E3 任务包没有 experience 记录：stderr 追加 warning，退出码与 findings/summary 不变', () => {
  const task = tempTask();

  const human = run(['check-return', `--task=${task}`, `--receipt=${GOOD_RECEIPT}`]);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stderr, /警告：任务包没有 experience 记录/);
  assert.match(human.stderr, /candidates\/rejected\/added\/note/);
  assert.match(human.stderr, /lesson suggest/);
  assert.match(human.stdout, /errors=0 warnings=0/);
  assert.deepEqual(
    human.stdout
      .split('\n')
      .filter((line) => /^\[(error|warning)\]/.test(line)),
    [],
    'warning 不混进 findings 行，findings/summary 语义不变',
  );

  const json = run(['check-return', `--task=${task}`, `--receipt=${GOOD_RECEIPT}`, '--json']);
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.match(json.stderr, /警告：任务包没有 experience 记录/);
  const data = JSON.parse(json.stdout) as {
    ok: boolean;
    summary: { errors: number; warnings: number };
    findings: unknown[];
  };
  assert.equal(data.ok, true);
  assert.deepEqual(data.summary, { errors: 0, warnings: 0 });
  assert.deepEqual(data.findings, []);
});

test('E3 有任意记录（candidates/rejected/added/note）时不 warning；空数组/空白 note 视为缺失', () => {
  const cases: Array<{ name: string; overrides: Record<string, unknown>; warn: boolean }> = [
    { name: '有 candidates', overrides: { experience: { candidates: [{ id: 'L-001' }] } }, warn: false },
    {
      name: 'candidates 非空 + note',
      overrides: { experience: { candidates: [{ id: 'L-001' }], note: '项目库无命中' } },
      warn: false,
    },
    { name: '只有 note', overrides: { experience: { note: '项目库无命中；通用库无命中' } }, warn: false },
    {
      name: '只有 rejected（候选全部被否也算查过库）',
      overrides: { experience: { rejected: [{ id: 'L-007', reason: '误命中' }] } },
      warn: false,
    },
    {
      name: '只有 added',
      overrides: { experience: { added: [{ id: 'L-020', reason: '机器未覆盖' }] } },
      warn: false,
    },
    { name: 'candidates 空数组', overrides: { experience: { candidates: [] } }, warn: true },
    {
      name: 'candidates 空数组 + 空白 note',
      overrides: { experience: { candidates: [], note: '   ' } },
      warn: true,
    },
    {
      name: 'rejected/added 为空数组 + 空白 note',
      overrides: { experience: { rejected: [], added: [], note: '' } },
      warn: true,
    },
    { name: 'experience 不是对象', overrides: { experience: [] }, warn: true },
  ];

  for (const item of cases) {
    const result = run([
      'check-return',
      `--task=${tempTask(item.overrides)}`,
      `--receipt=${GOOD_RECEIPT}`,
    ]);
    assert.equal(result.status, 0, `${item.name}：${result.stderr}`);
    if (item.warn) {
      assert.match(result.stderr, /警告：任务包没有 experience 记录/, item.name);
      assert.match(result.stderr, /candidates\/rejected\/added\/note/, item.name);
    } else {
      assert.doesNotMatch(result.stderr, /任务包没有 experience 记录/, item.name);
    }
  }
});

const GOOD_RECEIPT_TEXT = readFileSync(GOOD_RECEIPT, 'utf8');

/** 用好夹具回执替换 `## 本次发现` 正文；保留其余节与 front matter。 */
function receiptWithDiscovery(discovery: string): string {
  const heading = '## 本次发现';
  const nextHeading = '## 经验系统交付检查';
  const start = GOOD_RECEIPT_TEXT.indexOf(heading);
  const end = GOOD_RECEIPT_TEXT.indexOf(nextHeading);
  assert.ok(start >= 0 && end > start, '好夹具回执必须同时包含本次发现与经验系统交付检查');
  return `${GOOD_RECEIPT_TEXT.slice(0, start)}${heading}\n\n${discovery}\n\n${GOOD_RECEIPT_TEXT.slice(end)}`;
}

/** 用带检索记录的临时任务包 + 指定本次发现回执跑真实 CLI。 */
function runWithDiscovery(discovery: string, extra: string[] = []): RunResult {
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-discovery-'));
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, receiptWithDiscovery(discovery), 'utf8');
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

test('E4 本次发现是编号列表：stderr 追加六字段 warning，退出码与 findings/summary 不变', () => {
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
  assert.match(human.stderr, /六字段/);
  assert.match(human.stderr, /lesson add 会失败/);
  assert.match(human.stderr, /- 字段：值/);
  assert.match(human.stderr, /没有新增写“无新增”/);
  // warning 不是 finding：stdout 的 summary/findings 行不变。
  assert.match(human.stdout, /errors=0 warnings=0/);
  assert.deepEqual(
    human.stdout.split('\n').filter((line) => /^\[(error|warning)\]/.test(line)),
    [],
  );
  // 没有 --base 时仍有“范围受限”提示；新 warning 追加在其后，不是 error 行。
  assert.match(human.stderr, /范围受限/);

  const json = runWithDiscovery(numbered, ['--json']);
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.match(json.stderr, /lesson add 会失败/);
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

test('E5 本次发现：缺字段/空值 warning；六字段齐全/无新增不 warning', () => {
  const cases: Array<{ name: string; discovery: string; warn: boolean }> = [
    {
      name: '缺复核日期',
      discovery: SIX_FIELD_DISCOVERY.split('\n')
        .filter((line) => !line.startsWith('- 复核日期'))
        .join('\n'),
      warn: true,
    },
    {
      name: '证据值为空',
      discovery: SIX_FIELD_DISCOVERY.replace('- 证据：`tests/experience.test.ts:1`。', '- 证据： '),
      warn: true,
    },
    { name: '六字段齐全', discovery: SIX_FIELD_DISCOVERY, warn: false },
    {
      name: '六字段用英文冒号',
      discovery: SIX_FIELD_DISCOVERY.replace(/：/g, ':'),
      warn: false,
    },
    { name: '无', discovery: '无。', warn: false },
    { name: '无新增', discovery: '无新增。', warn: false },
    { name: '无新增经验', discovery: '无新增经验。', warn: false },
  ];

  for (const item of cases) {
    const result = runWithDiscovery(item.discovery);
    assert.equal(result.status, 0, `${item.name}：${result.stdout}${result.stderr}`);
    if (item.warn) {
      assert.match(result.stderr, /六字段/, item.name);
      assert.match(result.stderr, /lesson add 会失败/, item.name);
      assert.match(result.stderr, /- 字段：值/, item.name);
    } else {
      assert.doesNotMatch(result.stderr, /lesson add 会失败/, item.name);
      assert.doesNotMatch(result.stderr, /本次发现.*六字段/, item.name);
    }
    // 无论 warning 与否，findings/summary 与退出码都不变。
    assert.match(result.stdout, /errors=0 warnings=0/, item.name);
    assert.doesNotMatch(result.stdout, /^\[(error|warning)\]/m, item.name);
  }
});

/** 用好夹具回执替换「自决记录 / 需要人工复核」两节；null = 整节缺失，'' = 空节。 */
function receiptWithReview(self: string | null, review: string | null): string {
  const start = GOOD_RECEIPT_TEXT.indexOf('## 自决记录');
  const end = GOOD_RECEIPT_TEXT.indexOf('## 本次发现');
  assert.ok(start >= 0 && end > start, '好夹具回执必须同时包含自决记录与本次发现');
  const block = [
    self === null ? '' : `## 自决记录\n\n${self}\n\n`,
    review === null ? '' : `## 需要人工复核\n\n${review}\n\n`,
  ].join('');
  return `${GOOD_RECEIPT_TEXT.slice(0, start)}${block}${GOOD_RECEIPT_TEXT.slice(end)}`;
}

/** 带检索记录的临时任务包 + 指定两节的回执；隔离其他 warning 的影响。 */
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

test('E6 回执缺两节/空节：stderr warning，退出码与 findings/summary 不变', () => {
  const bothMissing = runWithReview(null, null);
  assert.equal(bothMissing.status, 0, bothMissing.stdout + bothMissing.stderr);
  assert.match(bothMissing.stderr, /缺少「## 自决记录」节（缺节）/);
  assert.match(bothMissing.stderr, /缺少「## 需要人工复核」节（缺节）/);
  assert.doesNotMatch(bothMissing.stderr, /为空（空节）/);
  // warning 不是 finding：stdout 的汇总与明细都不变。
  assert.match(bothMissing.stdout, /errors=0 warnings=0/);
  assert.doesNotMatch(bothMissing.stdout, /^\[(error|warning)\]/m);

  // 空节：有标题但没内容（子标题不算内容）。
  const empty = runWithReview('', '### 只有子标题\n');
  assert.equal(empty.status, 0, empty.stdout + empty.stderr);
  assert.match(empty.stderr, /「## 自决记录」节为空（空节）/);
  assert.match(empty.stderr, /「## 需要人工复核」节为空（空节）/);

  // 只缺一节：只警告缺的那节；另一节写“无新增”算已回答。
  const partial = runWithReview(null, '无新增。');
  assert.equal(partial.status, 0);
  assert.match(partial.stderr, /缺少「## 自决记录」/);
  assert.doesNotMatch(partial.stderr, /## 需要人工复核/);

  // 旧回执仍然可用：exit 1 语义不变（bad-04 只命中 CR-05），只多一条 warning。
  const legacyBad = run(fixtureArgs('bad-04'));
  assert.equal(legacyBad.status, 1);
  assert.match(legacyBad.stdout, /CR-05/);
  assert.match(legacyBad.stdout, /errors=1/);
  assert.match(legacyBad.stderr, /缺少「## 自决记录」节（缺节）/);
  assert.match(legacyBad.stderr, /缺少「## 需要人工复核」节（缺节）/);
});

test('E7 两节“无/无新增”或自由文本通过；不强制表格', () => {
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

test('E8 两节 warning 只在 stderr：--json 的 findings/summary 与顶层字段不变', () => {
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
  assert.match(missing.stderr, /缺少「## 自决记录」节（缺节）/);
  assert.equal(missing.stdout.trim().split('\n').length, 1, '--json 的 stdout 只能有一个对象');

  const noChange = runWithReview('无。', '无。', ['--json']);
  assert.equal(noChange.status, 0);
  assert.doesNotMatch(noChange.stderr, /自决记录|需要人工复核/);
});

/** DOC-01 用最小任务包 + 回执：只替换 doc_impact 与 ## 变更文件。 */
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

test('DOC-01：update 声明的文档缺失 → exit 1，finding 点名路径，其它 CR 不变', () => {
  const result = runDocFixture(
    { update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'] },
    ['docs/DESIGN.md'],
  );

  assert.equal(result.status, 1, result.stdout + result.stderr);
  assert.match(result.stdout, /DOC-01/);
  assert.match(result.stdout, /docs\/RUNBOOK\.md/);
  assert.doesNotMatch(result.stdout, /docs\/DESIGN\.md/);
  assert.match(result.stdout, /errors=1 warnings=0/);
  assert.doesNotMatch(result.stderr, /任务包没有 doc_impact/);
});

test('DOC-01：update 都在（posix 归一化）→ exit 0；note-only → exit 0 且无 finding', () => {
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
  assert.doesNotMatch(noteOnly.stderr, /任务包没有 doc_impact/);
});

test('DOC-01：任务包没写 doc_impact → stderr 非阻断 warning，findings/summary/退出码不变', () => {
  const human = runDocFixture(undefined, ['docs/DESIGN.md']);
  assert.equal(human.status, 0, human.stdout + human.stderr);
  assert.match(human.stderr, /警告：任务包没有 doc_impact/);
  assert.match(human.stderr, /## 变更文件/);
  assert.match(human.stderr, /DOC-01/);
  assert.match(human.stdout, /errors=0 warnings=0/);
  assert.deepEqual(
    human.stdout.split('\n').filter((line) => /^\[(error|warning)\]/.test(line)),
    [],
  );

  const json = runDocFixture(undefined, ['docs/DESIGN.md'], ['--json']);
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.match(json.stderr, /警告：任务包没有 doc_impact/);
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

test('DOC-01：有 update 时不再给“未声明”warning；JSON 报告仍是原形状', () => {
  const json = runDocFixture(
    { update: ['docs/DESIGN.md'] },
    ['docs/DESIGN.md'],
    ['--json'],
  );
  assert.equal(json.status, 0, json.stdout + json.stderr);
  assert.doesNotMatch(json.stderr, /任务包没有 doc_impact/);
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

test('DOC-01：坏 doc_impact 在 check-return 也 exit 2、点名字段、无堆栈', () => {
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
    assert.match(result.stderr, /修法/, JSON.stringify(bad));
    assert.deepEqual(stackLines(result.stderr), [], JSON.stringify(bad));
  }

  const json = runDocFixture({ update: ['/abs/DESIGN.md'] }, ['docs/DESIGN.md'], ['--json']);
  assert.equal(json.status, 2);
  assert.equal(json.stderr, '', 'JSON 错误信封时 stderr 必须为空');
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
