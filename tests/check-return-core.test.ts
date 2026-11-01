import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FrontMatterError, parseFrontMatter } from '../src/core/frontmatter.ts';
import { matchGlob, normalizePath } from '../src/core/glob.ts';
import { parseReceipt } from '../src/core/receipt.ts';
import { TaskPackageError, parseTaskPackageCommon } from '../src/core/task-package.ts';
import { checkAll } from '../src/core/rules.ts';
import type { FileFact } from '../src/core/rules.ts';
import type { TaskPackageCommon } from '../src/core/task-package.ts';
import { checkReturn } from '../src/commands/check-return.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

type TaskPackage = TaskPackageCommon;

function parseTaskPackage(text: string): TaskPackage {
  return parseTaskPackageCommon(text).task;
}
import type { Finding } from '../src/core/findings.ts';

const TASK: TaskPackage = parseTaskPackage(
  JSON.stringify({
    id: 'T-UNIT',
    criteria: [{ id: 'K1' }],
    allowed_paths: ['a.md', 'src/**'],
    forbidden_paths: ['secret/**'],
    reviewer: '审查人',
  }),
);

interface ReceiptParts {
  status?: string;
  owner?: string;
  changedFiles?: string;
  evidence?: string;
  unverified?: string | null;
  discovery?: string | null;
  experience?: string | null;
}

/** 组装一份最小合格回执；用 null 表示“整节缺失”。 */
function receiptText(parts: ReceiptParts = {}): string {
  const {
    status = 'READY_FOR_REVIEW',
    owner = '实现者',
    changedFiles = '- `a.md`\n',
    evidence = '先红：`exit 1`；后绿：`exit 0`。判据 K1 通过。\n',
    unverified = '无。\n',
    discovery = '无。\n',
    experience = '无新增经验/知识/规则。\n',
  } = parts;

  const blocks = [
    `## 变更文件\n\n${changedFiles}`,
    `## 验证证据\n\n${evidence}`,
    unverified === null ? '' : `## 未验证\n\n${unverified}`,
    discovery === null ? '' : `## 本次发现\n\n${discovery}`,
    experience === null ? '' : `## 经验系统交付检查\n\n${experience}`,
  ].filter((block) => block !== '');

  return `---
title: 示例回执
doc_type: record
status: ${status}
owner: ${owner}
last_verified: 2026-10-24
verified_against: d1a0b98
---

# 示例回执

${blocks.join('\n')}`;
}

function runChecks(
  text: string,
  task: TaskPackage = TASK,
  fileFact: (path: string) => FileFact = () => ({ state: 'ok', lineCount: 2 }),
): Finding[] {
  return checkAll({
    task,
    receipt: parseReceipt(text),
    receiptPath: 'receipt.md',
    fileFact,
  });
}

function rules(findings: Finding[]): string[] {
  return findings.map((finding) => finding.rule);
}

test('合格回执：10 条规则零 finding（未提供 actualChangedPaths 时 CR-12 不跑）', () => {
  assert.deepEqual(runChecks(receiptText()), []);
});

test('front matter：CRLF 可解析，字段与正文起始行正确', () => {
  const text = '---\r\ntitle: 示例\r\nstatus: DONE\r\n---\r\n\r\n## 未验证\r\n\r\n无。\r\n';
  const frontMatter = parseFrontMatter(text);

  assert.equal(frontMatter.fields.title, '示例');
  assert.equal(frontMatter.fields.status, 'DONE');
  assert.match(frontMatter.body, /## 未验证/);
  assert.equal(frontMatter.bodyStartLine, 5);
  assert.equal(frontMatter.fieldLines.status, 3);
});

test('front matter：缺失或未闭合时抛出 FrontMatterError（命令层转 exit 2）', () => {
  assert.throws(() => parseFrontMatter('# 没有 front matter\n'), FrontMatterError);
  assert.throws(() => parseFrontMatter('---\ntitle: 示例\n'), FrontMatterError);
});

test('glob 边界：* 不跨 /，** 跨目录，? 单字符，精确路径精确匹配', () => {
  assert.equal(matchGlob('src/*.ts', 'src/cli.ts'), true);
  assert.equal(matchGlob('src/*.ts', 'src/core/x.ts'), false);
  assert.equal(matchGlob('src/**', 'src/core/x.ts'), true);
  assert.equal(matchGlob('tests/**/x.ts', 'tests/x.ts'), true);
  assert.equal(matchGlob('tests/**/x.ts', 'tests/a/b/x.ts'), true);
  assert.equal(matchGlob('src/?.ts', 'src/a.ts'), true);
  assert.equal(matchGlob('src/?.ts', 'src/ab.ts'), false);
  assert.equal(matchGlob('package.json', 'package.json'), true);
  assert.equal(matchGlob('package.json', 'sub/package.json'), false);
  assert.equal(normalizePath('./src/../src/cli.ts'), 'src/cli.ts');
});

test('任务包校验：JSON 损坏、缺 id、criteria 为空、判据缺 id、类型不对都抛错', () => {
  assert.throws(() => parseTaskPackage('{'), TaskPackageError);
  assert.throws(() => parseTaskPackage('{"criteria":[{"id":"A1"}]}'), /字段 id/);
  assert.throws(() => parseTaskPackage('{"id":"T","criteria":[]}'), /criteria/);
  assert.throws(() => parseTaskPackage('{"id":"T","criteria":[{"statement":"x"}]}'), /criteria\[0\]\.id/);
  assert.throws(
    () => parseTaskPackage('{"id":"T","criteria":[{"id":"A1"}],"allowed_paths":"src/**"}'),
    /allowed_paths/,
  );
  const valid = parseTaskPackage(
    '{"id":"T","criteria":[{"id":"A1"}],"allowed_paths":["src/**"],"forbidden_paths":[],"reviewer":"R"}',
  );
  assert.equal(valid.criteria[0]?.id, 'A1');
  assert.deepEqual(valid.allowedPaths, ['src/**']);
});

test('CR-01：front matter 缺必填字段报 error', () => {
  const text = receiptText().replace('verified_against: d1a0b98\n', '');
  assert.deepEqual(rules(runChecks(text)), ['CR-01']);
});

test('CR-02：判据 ID 按词边界匹配，K1 不能被 K10 顶替', () => {
  const missing = runChecks(receiptText({ evidence: '先红：`exit 1`；后绿：`exit 0`。判据 K10 未覆盖。\n' }));
  assert.deepEqual(rules(missing), ['CR-02']);
  assert.match(missing[0]?.message ?? '', /K1/);

  const covered = runChecks(receiptText({ evidence: '先红：`exit 1`；后绿：`exit 0`。判据 K1 通过。\n' }));
  assert.deepEqual(covered, []);
});

test('CR-04：路径越界 / 命中禁止路径报错，./ 前缀可归一化；缺节或空节也报错', () => {
  const forbidden = runChecks(receiptText({ changedFiles: '- `secret/x.md`\n' }));
  assert.deepEqual(rules(forbidden), ['CR-04']);
  assert.match(forbidden[0]?.message ?? '', /secret\/x\.md/);

  const outside = runChecks(receiptText({ changedFiles: '- `README.md`\n' }));
  assert.deepEqual(rules(outside), ['CR-04']);

  const normalized = runChecks(receiptText({ changedFiles: '- `./a.md`\n' }));
  assert.deepEqual(normalized, []);

  const missingSection = runChecks(receiptText().replace(/## 变更文件\n\n- `a.md`\n\n/, ''));
  assert.deepEqual(rules(missingSection), ['CR-04']);

  const emptySection = runChecks(receiptText({ changedFiles: '' }));
  assert.deepEqual(rules(emptySection), ['CR-04']);
});

test('CR-05：file:line 必须存在且行号在文件行数内', () => {
  const ok = runChecks(receiptText({ evidence: '先红：`exit 1`。后绿：`exit 0`。判据 K1 通过。证据 `a.md:2`。\n' }));
  assert.deepEqual(ok, []);

  const overLine = runChecks(
    receiptText({ evidence: '先红：`exit 1`。后绿：`exit 0`。判据 K1 通过。证据 `a.md:3`。\n' }),
  );
  assert.deepEqual(rules(overLine), ['CR-05']);
  assert.match(overLine[0]?.message ?? '', /a\.md:3/);

  const missing = runChecks(
    receiptText({ evidence: '先红：`exit 1`。后绿：`exit 0`。判据 K1 通过。证据 `a.md:1`。\n' }),
    TASK,
    () => ({ state: 'missing' }),
  );
  assert.deepEqual(rules(missing), ['CR-05']);
});

test('CR-05：代码块里的失败输出不当作引用，坏行号不会被误报', () => {
  const fenced = runChecks(
    receiptText({
      evidence:
        '先红：`exit 1`；后绿：`exit 0`。判据 K1 通过。\n\n```console\n$ node x --receipt=bad.md:999\n```\n',
    }),
  );
  assert.deepEqual(fenced, []);

  const inline = runChecks(
    receiptText({ evidence: '先红：`exit 1`；后绿：`exit 0`。判据 K1 通过。证据 `a.md:3`。\n' }),
  );
  assert.deepEqual(rules(inline), ['CR-05']);
});

test('CR-06：需要先红+后绿，或 exit 1+exit 0；只有一半也报错', () => {
  assert.deepEqual(rules(runChecks(receiptText({ evidence: '判据 K1 通过。全部通过。\n' }))), ['CR-06']);
  assert.deepEqual(rules(runChecks(receiptText({ evidence: '判据 K1 通过。先红：失败。后绿：通过。\n' }))), []);
  assert.deepEqual(
    rules(runChecks(receiptText({ evidence: '判据 K1 通过。改前 `exit 1`，改后 `exit 0`。\n' }))),
    [],
  );
});

test('CR-06：绿在前、红在后不算先红后绿（exit 码同理）', () => {
  const reversedText = runChecks(
    receiptText({ evidence: '判据 K1 通过。后绿：通过。先红：失败。\n' }),
  );
  assert.deepEqual(rules(reversedText), ['CR-06']);

  const reversedExit = runChecks(
    receiptText({ evidence: '判据 K1 通过。改后 `exit 0`，改前 `exit 1`。\n' }),
  );
  assert.deepEqual(rules(reversedExit), ['CR-06']);
});

test('CR-06：红在前、绿在后通过', () => {
  assert.deepEqual(
    runChecks(receiptText({ evidence: '判据 K1 通过。先红：失败。后绿：通过。\n' })),
    [],
  );
});

test('CR-07：缺未验证节报错；有实质内容且 status=DONE 报错；空/“无”不算内容', () => {
  assert.deepEqual(rules(runChecks(receiptText({ unverified: null }))), ['CR-07']);

  const done = runChecks(receiptText({ status: 'DONE', unverified: '- 并发场景未实测。\n' }));
  assert.deepEqual(rules(done), ['CR-07']);
  assert.match(done[0]?.message ?? '', /DONE/);

  assert.deepEqual(
    runChecks(receiptText({ status: 'DONE_WITH_UNVERIFIED', unverified: '- 并发场景未实测。\n' })),
    [],
  );
  assert.deepEqual(runChecks(receiptText({ status: 'DONE', unverified: '无。\n' })), []);
});

test('CR-07：status 取第一个 token，DONE（…）仍按 DONE 处理', () => {
  const bracketed = runChecks(
    receiptText({ status: 'DONE（文档交付；未验）', unverified: '- 并发场景未实测。\n' }),
  );
  assert.deepEqual(rules(bracketed), ['CR-07']);

  const comma = runChecks(
    receiptText({ status: 'DONE，ACCEPTED', unverified: '- 并发场景未实测。\n' }),
  );
  assert.deepEqual(rules(comma), ['CR-07']);

  assert.deepEqual(
    runChecks(receiptText({ status: 'DONE_WITH_UNVERIFIED', unverified: '- 并发场景未实测。\n' })),
    [],
  );
});

test('CR-08：审查人等于实现者报错；任务包缺 reviewer 也报错', () => {
  const same = runChecks(receiptText({ owner: '审查人' }));
  assert.deepEqual(rules(same), ['CR-08']);

  const noReviewer = parseTaskPackage(
    JSON.stringify({ id: 'T', criteria: [{ id: 'K1' }], allowed_paths: ['a.md'] }),
  );
  assert.deepEqual(rules(runChecks(receiptText(), noReviewer)), ['CR-08']);
});

test('CR-09：经验节缺失或为空报错，“无新增”算非空', () => {
  assert.deepEqual(rules(runChecks(receiptText({ experience: null }))), ['CR-09']);
  assert.deepEqual(rules(runChecks(receiptText({ experience: '\n' }))), ['CR-09']);
  assert.deepEqual(runChecks(receiptText({ experience: '无新增经验/知识/规则。\n' })), []);
});

test('CR-11：缺节/空节报错；“无”“无新增…”与正常发现通过', () => {
  const missing = runChecks(receiptText({ discovery: null }));
  assert.deepEqual(rules(missing), ['CR-11']);
  assert.match(missing[0]?.message ?? '', /缺少 ## 本次发现 节/);

  const empty = runChecks(receiptText({ discovery: '' }));
  assert.deepEqual(rules(empty), ['CR-11']);
  assert.match(empty[0]?.message ?? '', /## 本次发现 节为空/);

  assert.deepEqual(rules(runChecks(receiptText({ discovery: '  \n\n' }))), ['CR-11']);

  // “无”也是显式回答，不能当成空节。
  assert.deepEqual(runChecks(receiptText({ discovery: '无\n' })), []);
  assert.deepEqual(runChecks(receiptText({ discovery: '无新增\n' })), []);
  assert.deepEqual(runChecks(receiptText({ discovery: '无新增经验/知识/规则。\n' })), []);
  assert.deepEqual(
    runChecks(receiptText({ discovery: '- 触发信号：缺节不会被发现。\n- 结论：新增 CR-11。\n' })),
    [],
  );

  // 标题按包含匹配：带后缀的“本次发现”也算该节。
  const suffixed = receiptText().replace('## 本次发现\n', '## 本次发现与建议\n');
  assert.deepEqual(runChecks(suffixed), []);
});

const EXPERIENCE_WARNING = '任务包没有 experience 记录';

function goodTaskPath(experience?: unknown): string {
  const base = JSON.parse(
    readFileSync(join(ROOT, 'tests/fixtures/check-return/good/task.json'), 'utf8'),
  ) as Record<string, unknown>;
  if (experience !== undefined) base.experience = experience;
  const dir = mkdtempSync(join(tmpdir(), 'flow-cr-core-exp-'));
  const task = join(dir, 'task.json');
  writeFileSync(task, JSON.stringify(base), 'utf8');
  return task;
}

function runCommand(experience?: unknown): ReturnType<typeof checkReturn> {
  return checkReturn({
    taskPath: goodTaskPath(experience),
    receiptPath: join(ROOT, 'tests/fixtures/check-return/good/receipt.md'),
    repo: ROOT,
  });
}

test('EXPERIENCE 命令层：缺检索记录只进 warnings，findings/summary 不变', () => {
  const result = runCommand();

  assert.equal(result.data.ok, true);
  assert.deepEqual(result.data.summary, { errors: 0, warnings: 0 });
  assert.deepEqual(result.data.findings, []);
  assert.equal(
    result.warnings.filter((warning) => warning.includes(EXPERIENCE_WARNING)).length,
    1,
    '恰好一条检索记录 warning',
  );
  assert.match(
    result.warnings.find((warning) => warning.includes(EXPERIENCE_WARNING)) ?? '',
    /candidates\/rejected\/added\/note/,
  );
});

test('EXPERIENCE 命令层：四个等价字段任一非空即不警告；空数组/空白 note 仍警告', () => {
  const cases: Array<{ name: string; experience: unknown; warn: boolean }> = [
    { name: 'candidates 非空', experience: { candidates: [{ id: 'L-001' }] }, warn: false },
    { name: 'rejected 非空', experience: { rejected: [{ id: 'L-007' }] }, warn: false },
    { name: 'added 非空', experience: { added: [{ id: 'L-020' }] }, warn: false },
    { name: 'note 非空', experience: { note: '项目库无命中；通用库无命中' }, warn: false },
    { name: 'candidates 空数组', experience: { candidates: [] }, warn: true },
    { name: 'rejected/added 空数组', experience: { rejected: [], added: [] }, warn: true },
    { name: 'note 空白', experience: { note: '  \n' }, warn: true },
    { name: 'experience 类型错', experience: ['x'], warn: true },
  ];

  for (const item of cases) {
    const result = runCommand(item.experience);
    const warned = result.warnings.some((warning) => warning.includes(EXPERIENCE_WARNING));
    assert.equal(warned, item.warn, item.name);
    assert.deepEqual(result.data.summary, { errors: 0, warnings: 0 }, item.name);
  }
});

function docTask(docImpact: unknown): TaskPackage {
  return {
    id: 'T-DOC-01',
    criteria: [{ id: 'K1' }],
    allowedPaths: ['a.md', 'docs/**'],
    reviewer: '审查人',
    docImpact: docImpact as TaskPackage['docImpact'],
  };
}

test('DOC-01：声明要更新的文档没出现在 ## 变更文件 → error 点名该路径', () => {
  const findings = runChecks(
    receiptText({ changedFiles: '- `a.md`\n' }),
    docTask({ update: ['a.md', 'docs/DESIGN.md'] }),
  );

  assert.deepEqual(rules(findings), ['DOC-01']);
  const finding = findings[0];
  assert.equal(finding?.severity, 'error');
  assert.match(finding?.message ?? '', /docs\/DESIGN\.md/);
  assert.doesNotMatch(finding?.message ?? '', /a\.md/);
});

test('DOC-01：逐条报缺失路径；posix 归一化后都在则通过', () => {
  const missing = runChecks(
    receiptText({ changedFiles: '- `a.md`\n' }),
    docTask({ update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'] }),
  );
  assert.deepEqual(rules(missing), ['DOC-01', 'DOC-01']);
  assert.match(missing[0]?.message ?? '', /docs\/DESIGN\.md/);
  assert.match(missing[1]?.message ?? '', /docs\/RUNBOOK\.md/);

  const normalized = runChecks(
    receiptText({ changedFiles: '- `./a.md`\n- `.\/docs\/\/DESIGN.md`\n- `docs//RUNBOOK.md`\n' }),
    docTask({ update: ['docs/DESIGN.md', 'docs/RUNBOOK.md'] }),
  );
  assert.deepEqual(normalized, []);
});

test('DOC-01：note-only 与旧任务包（没写 doc_impact）都不产生 finding', () => {
  assert.deepEqual(runChecks(receiptText(), docTask({ note: '本次无需更新文档。' })), []);
  assert.deepEqual(runChecks(receiptText()), []);
});

test('DOC-01：声明用 glob 不能顶替具体文档（精确匹配）', () => {
  const findings = runChecks(
    receiptText({ changedFiles: '- `a.md`\n- `docs/**`\n' }),
    docTask({ update: ['docs/DESIGN.md'] }),
  );
  assert.deepEqual(rules(findings), ['DOC-01']);
  assert.match(findings[0]?.message ?? '', /docs\/DESIGN\.md/);
});

test('DOC-01：重复声明同一路径只报一次', () => {
  const findings = runChecks(
    receiptText({ changedFiles: '- `a.md`\n' }),
    docTask({ update: ['docs/DESIGN.md', 'docs/DESIGN.md'] }),
  );
  assert.deepEqual(rules(findings), ['DOC-01']);
});
