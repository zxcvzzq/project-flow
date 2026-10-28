import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LEDGER_HEADER,
  OPERATOR_LEDGER_HEADER,
  LessonContentError,
  appendLessonEntry,
  contentHash,
  findLedgerDefect,
  ledgerJson,
  nextLessonId,
  parseLedger,
  parseLessonReceipt,
  renderLedgerLine,
  renderLessonEntry,
  renderPromotionProposal,
  sortLedgerEntries,
} from '../src/core/lesson.ts';
import type { LessonFinding } from '../src/core/lesson.ts';

const FIXTURES = fileURLToPath(new URL('./fixtures/lesson/', import.meta.url));

function readFixture(name: string): string {
  return readFileSync(join(FIXTURES, name), 'utf8');
}

const FINDING: LessonFinding = {
  trigger: '改 CLI 参数解析',
  conclusion: '非法参数必须显式失败，不能回落默认值',
  evidence: 'DESIGN §10.1；tests/cli.test.ts',
  scope: '所有 CLI 命令',
  invalidation: '参数解析换成库且库自身抛错',
  reviewDate: '2026-10-24',
};

function receiptBody(section: string): string {
  return [
    '---',
    'title: 测试',
    'last_verified: 2026-10-24',
    'verified_against: f807d5d',
    '---',
    '',
    '# 交付记录',
    '',
    '## 本次发现',
    '',
    section,
    '',
  ].join('\n');
}

test('L-C1 正常回执：解析出六字段与 last_verified/verified_against', () => {
  const result = parseLessonReceipt(readFixture('receipt-normal.md'));

  assert.equal(result.kind, 'finding');
  if (result.kind !== 'finding') assert.fail('应当解析出本次发现');
  assert.deepEqual(result.finding, FINDING);
  assert.equal(result.lastVerified, '2026-10-24');
  assert.equal(result.verifiedAgainst, 'f807d5d');
});

test('L-C2 缺 ## 本次发现：抛 LessonContentError 且点名缺节', () => {
  assert.throws(
    () => parseLessonReceipt(readFixture('receipt-no-section.md')),
    (error: unknown) => {
      assert.ok(error instanceof LessonContentError);
      assert.match(error.message, /交付记录缺 ## 本次发现/);
      return true;
    },
  );
});

test('L-C3 无/无新增/无新增经验（含列表符号与句号）：kind=none', () => {
  for (const section of [
    '无',
    '无新增',
    '无新增经验',
    '无新增知识',
    '无新增规则',
    '无新增经验/知识/规则',
    '- 无。',
    '* 无新增经验。',
    '- 无新增经验/知识/规则',
    '  无  ',
  ]) {
    const result = parseLessonReceipt(receiptBody(section));
    assert.equal(result.kind, 'none', `「${section}」应视为无新增`);
  }
});

test('L-C12 只有单行「无新增」才判 none；含六字段的正常内容不受影响', () => {
  const section = [
    '无新增记录',
    '- 触发信号：改 CLI 参数解析',
    '- 一句话结论：非法参数必须显式失败',
    '- 证据：tests/cli.test.ts',
    '- 适用范围：所有 CLI 命令',
    '- 失效条件：参数解析换成库',
    '- 复核日期：2026-10-24',
  ].join('\n');

  const result = parseLessonReceipt(receiptBody(section));
  assert.equal(result.kind, 'finding');
  if (result.kind !== 'finding') assert.fail('多行内容不应被判为无新增');
  assert.equal(result.finding.conclusion, '非法参数必须显式失败');
});

test('L-C4 缺字段与空值：点名缺哪些，按顺序列全', () => {
  assert.throws(
    () => parseLessonReceipt(readFixture('receipt-missing-fields.md')),
    (error: unknown) => {
      assert.ok(error instanceof LessonContentError);
      assert.match(error.message, /本次发现缺字段/);
      for (const name of ['证据', '适用范围', '失效条件', '复核日期']) {
        assert.match(error.message, new RegExp(name));
      }
      assert.doesNotMatch(error.message, /触发信号|一句话结论/);
      return true;
    },
  );

  assert.throws(
    () => parseLessonReceipt(readFixture('receipt-empty-field.md')),
    (error: unknown) => {
      assert.ok(error instanceof LessonContentError);
      assert.match(error.message, /缺字段：证据/);
      return true;
    },
  );
});

test('L-C5 缺 last_verified：抛 LessonContentError，不取当前日期', () => {
  assert.throws(
    () => parseLessonReceipt(readFixture('receipt-no-last-verified.md')),
    (error: unknown) => {
      assert.ok(error instanceof LessonContentError);
      assert.match(error.message, /last_verified/);
      return true;
    },
  );
});

test('L-C6 内容哈希 = 触发信号+结论+证据 的 sha256 前 12 位，且去首尾空白', () => {
  const expected = createHash('sha256')
    .update(`${FINDING.trigger}\n${FINDING.conclusion}\n${FINDING.evidence}`)
    .digest('hex')
    .slice(0, 12);
  assert.equal(contentHash(FINDING), expected);
  assert.equal(contentHash({ ...FINDING, trigger: `  ${FINDING.trigger}  ` }), expected);
  assert.equal(contentHash(FINDING), contentHash({ ...FINDING }));
});

test('L-C7 台账解析只认 ## L-数字：忽略 ### 与非法 ID，按数字排序', () => {
  const text = [
    '## L-002 · 结论二',
    '- 状态：CANDIDATE',
    '- 一句话结论：结论二',
    '',
    '### L-099 不是条目',
    '## L-abc 不是条目',
    '## L-001x 不是条目',
    '## L-001 · 结论一',
    '- 状态：CANDIDATE',
    '- 一句话结论：结论一',
    '- 适用范围：范围一',
    '',
    '## 说明',
    '- 适用范围：尾部说明不应覆盖条目字段',
    '',
  ].join('\n');

  const entries = parseLedger(text);
  assert.deepEqual(
    entries.map((entry) => entry.id),
    ['L-002', 'L-001'],
  );
  const first = entries.find((entry) => entry.id === 'L-001');
  assert.equal(first?.scope, '范围一');
  assert.deepEqual(sortLedgerEntries(entries).map((entry) => entry.id), ['L-001', 'L-002']);
  assert.equal(nextLessonId(entries), 'L-003');
  assert.equal(nextLessonId([{ number: 9 }]), 'L-010');
  assert.equal(nextLessonId([]), 'L-001');
});

test('L-C8 渲染条目/追加：字段齐全、同输入同输出、追加不覆盖旧内容', () => {
  const entry = renderLessonEntry({
    id: 'L-004',
    finding: FINDING,
    source: 'docs/engineering/tasks/交付-X.md',
    verifiedAgainst: 'f807d5d',
    date: '2026-10-24',
    hash: '0123456789ab',
  });

  assert.equal(
    entry,
    [
      '## L-004 · 非法参数必须显式失败，不能回落默认值',
      '- 状态：CANDIDATE',
      '- 来源：docs/engineering/tasks/交付-X.md @ f807d5d',
      '- 收录日期：2026-10-24',
      '- 触发信号：改 CLI 参数解析',
      '- 一句话结论：非法参数必须显式失败，不能回落默认值',
      '- 证据：DESIGN §10.1；tests/cli.test.ts',
      '- 适用范围：所有 CLI 命令',
      '- 失效条件：参数解析换成库且库自身抛错',
      '- 复核日期：2026-10-24',
      '- 内容哈希：0123456789ab',
    ].join('\n'),
  );
  assert.equal(entry, renderLessonEntry({
    id: 'L-004',
    finding: FINDING,
    source: 'docs/engineering/tasks/交付-X.md',
    verifiedAgainst: 'f807d5d',
    date: '2026-10-24',
    hash: '0123456789ab',
  }));

  const created = appendLessonEntry(undefined, entry);
  assert.ok(created.startsWith(LEDGER_HEADER));
  assert.ok(created.trimEnd().endsWith('内容哈希：0123456789ab'));

  const old = '# 自定义台账\n\n## L-007 · 旧条目\n- 状态：CANDIDATE\n';
  const appended = appendLessonEntry(old, entry);
  assert.ok(appended.startsWith(old), '追加不得改写已有内容');
  assert.ok(appended.includes('## L-007 · 旧条目'));
  assert.ok(appended.trimEnd().endsWith('内容哈希：0123456789ab'));

  assert.equal(
    renderLedgerLine(parseLedger(entry)[0]),
    'L-004  CANDIDATE  非法参数必须显式失败，不能回落默认值',
  );
});

test('L-C9 台账 JSON：schemaVersion=1，entries 字段固定为 id/status/conclusion/source/date/hash', () => {
  const entries = parseLedger(readFixture('ledger-two.md'));
  assert.deepEqual(ledgerJson(entries), {
    schemaVersion: 1,
    entries: [
      {
        id: 'L-002',
        status: 'CANDIDATE',
        conclusion: '结论二',
        source: 'docs/engineering/tasks/交付-B.md @ abc1234',
        date: '2026-10-21',
        hash: '222222222222',
      },
      {
        id: 'L-001',
        status: 'CANDIDATE',
        conclusion: '结论一',
        source: 'docs/engineering/tasks/交付-A.md @ f807d5d',
        date: '2026-10-20',
        hash: '111111111111',
      },
    ],
  });
});

test('L-C10 标题按包含匹配：## 本次发现与建议 也能解析', () => {
  const text = [
    '---',
    'last_verified: 2026-10-24',
    'verified_against: f807d5d',
    '---',
    '',
    '## 本次发现与建议',
    '',
    '- 触发信号：标题包含匹配',
    '- 一句话结论：本次发现可以带后缀',
    '- 证据：tests/lesson-core.test.ts',
    '- 适用范围：所有回执',
    '- 失效条件：标题匹配改成精确相等',
    '- 复核日期：2026-10-24',
    '',
  ].join('\n');

  const result = parseLessonReceipt(text);
  assert.equal(result.kind, 'finding');
  if (result.kind !== 'finding') assert.fail('应当解析出本次发现');
  assert.equal(result.finding.trigger, '标题包含匹配');
});

test('L-C11 晋级提案：含标题、六字段、E1/GLOBAL/PROPOSED 与边界，且确定性', () => {
  const entry = parseLedger(readFixture('ledger-two.md')).find((item) => item.id === 'L-001');
  if (entry === undefined) assert.fail('夹具应含 L-001');
  const markdown = renderPromotionProposal(entry);

  for (const expected of [
    '# 启动包改进提案：结论一',
    '## 候选条目',
    '- ID：L-001',
    '- 成熟度：E1_EVIDENCED',
    '- 作用域：GLOBAL',
    '- 状态：PROPOSED',
    '- 来源：docs/engineering/tasks/交付-A.md @ f807d5d',
    '- 触发信号：触发一',
    '- 一句话结论：结论一',
    '- 证据：证据一；DESIGN §9',
    '- 适用范围：范围一',
    '- 失效条件：失效一',
    '- 复核日期：2026-10-20',
    '## 边界',
    '单项目证据',
    '未跨项目验证',
    '需评审',
  ]) {
    assert.ok(markdown.includes(expected), `提案缺少：${expected}`);
  }
  assert.equal(renderPromotionProposal(entry), markdown);
});

test('L-C13 操作者台账：OP- 前缀解析、表头、人类行与 JSON 的来源域', () => {
  const entry = renderLessonEntry({
    id: 'OP-001',
    finding: FINDING,
    source: 'docs/engineering/tasks/交付-OP.md',
    date: '2026-10-28',
    hash: '0123456789ab',
  });
  const created = appendLessonEntry(undefined, entry, OPERATOR_LEDGER_HEADER);
  assert.ok(created.startsWith(OPERATOR_LEDGER_HEADER));
  assert.ok(created.includes('## OP-001 · 非法参数必须显式失败，不能回落默认值'));

  const entries = parseLedger(created);
  assert.equal(entries.length, 1);
  assert.equal(entries[0]?.id, 'OP-001');
  assert.equal(entries[0]?.prefix, 'OP');
  assert.equal(nextLessonId(entries, 'OP'), 'OP-002');
  assert.equal(nextLessonId(entries), 'L-001');
  assert.equal(
    renderLedgerLine(entries[0]!, 'operator'),
    '[operator] OP-001  CANDIDATE  非法参数必须显式失败，不能回落默认值',
  );
  assert.equal(
    renderLedgerLine(entries[0]!),
    'OP-001  CANDIDATE  非法参数必须显式失败，不能回落默认值',
  );

  const json = ledgerJson(entries.map((item) => ({ ...item, sourceDomain: 'operator' as const })));
  assert.deepEqual(json.entries[0]?.sourceDomain, 'operator');
  assert.equal(json.entries[0]?.id, 'OP-001');
});

test('L-C14 操作者提案：标明操作者经验库/跨项目证据，不改六字段与确定性', () => {
  const entries = parseLedger(
    [
      '## OP-001 · 跨项目结论',
      '- 状态：CANDIDATE',
      '- 来源：docs/engineering/tasks/交付-OP.md @ 0123456',
      '- 触发信号：跨项目触发',
      '- 一句话结论：跨项目结论',
      '- 证据：跨项目证据',
      '- 适用范围：全项目',
      '- 失效条件：边界变化',
      '- 复核日期：2026-10-28',
      '- 内容哈希：aaaaaaaaaaaa',
    ].join('\n'),
  );
  const entry = entries[0]!;
  const markdown = renderPromotionProposal(entry, 'operator');
  assert.match(markdown, /操作者经验库\/跨项目证据/);
  assert.match(markdown, /跨项目证据：来自操作者经验库/);
  assert.doesNotMatch(markdown, /单项目证据/);
  assert.equal(markdown, renderPromotionProposal(entry, 'operator'));
});

test('L-C15 台账损坏判据：操作者标题可接受，混合前缀同 ID 才算重复', () => {
  const operatorNormal = [
    '# 操作者经验台账',
    '',
    '## OP-001 · 结论一',
    '- 触发信号：触发一',
    '',
  ].join('\n');
  assert.equal(findLedgerDefect(operatorNormal), undefined);

  const mixed = [
    '# 操作者经验台账',
    '',
    '## OP-001 · 结论一',
    '- 触发信号：触发一',
    '',
    '## L-001 · 结论二',
    '- 触发信号：触发二',
    '',
  ].join('\n');
  assert.equal(findLedgerDefect(mixed), undefined, 'L-001 与 OP-001 不是重复 ID');

  const duplicate = [
    '# 操作者经验台账',
    '',
    '## OP-001 · 结论一',
    '- 触发信号：触发一',
    '',
    '## OP-001 · 结论二',
    '- 触发信号：触发二',
    '',
  ].join('\n');
  assert.match(findLedgerDefect(duplicate) ?? '', /重复/);
});
