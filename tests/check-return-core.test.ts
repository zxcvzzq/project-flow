import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FrontMatterError, parseFrontMatter } from '../src/core/frontmatter.ts';
import { classifyPathDeclaration, matchPathDeclaration, normalizePath } from '../src/core/glob.ts';
import { extractDeliveryFacts, parseReceipt } from '../src/core/receipt.ts';
import type { DeliveryFacts } from '../src/core/receipt.ts';
import { TaskPackageError, parseTaskPackageCommon } from '../src/core/task-package.ts';
import { checkAll } from '../src/core/rules.ts';
import type { FileFact } from '../src/core/rules.ts';
import type { TaskPackageCommon } from '../src/core/task-package.ts';
import { CheckReturnInputError, checkReturn } from '../src/commands/check-return.ts';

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

/** Build a minimal passing receipt; null means the whole section is missing. */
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

test('passing receipt: 10 rules produce zero findings (CR-12 is skipped without actualChangedPaths)', () => {
  assert.deepEqual(runChecks(receiptText()), []);
});

test('front matter: CRLF parses, field values and body start line are correct', () => {
  const text = '---\r\ntitle: 示例\r\nstatus: DONE\r\n---\r\n\r\n## 未验证\r\n\r\n无。\r\n';
  const frontMatter = parseFrontMatter(text);

  assert.equal(frontMatter.fields.title, '示例');
  assert.equal(frontMatter.fields.status, 'DONE');
  assert.match(frontMatter.body, /## 未验证/);
  assert.equal(frontMatter.bodyStartLine, 5);
  assert.equal(frontMatter.fieldLines.status, 3);
});

test('front matter: missing or unterminated front matter throws FrontMatterError (command layer maps it to exit 2)', () => {
  assert.throws(() => parseFrontMatter('# 没有 front matter\n'), FrontMatterError);
  assert.throws(() => parseFrontMatter('---\ntitle: 示例\n'), FrontMatterError);
});

test('matcher boundaries: exact, dir + double-star, dir + single-star and suffix star only; middle wildcards are unsupported', () => {
  assert.equal(matchPathDeclaration('src/**', 'src/core/x.ts'), true);
  assert.equal(matchPathDeclaration('src/*', 'src/cli.ts'), true);
  assert.equal(matchPathDeclaration('src/*', 'src/core/x.ts'), false);
  assert.equal(matchPathDeclaration('src/config*', 'src/configX.ts'), true);
  assert.equal(matchPathDeclaration('src/config*', 'src/config/deep.ts'), false);
  assert.equal(matchPathDeclaration('package.json', 'package.json'), true);
  assert.equal(matchPathDeclaration('package.json', 'sub/package.json'), false);
  for (const declaration of ['src/*.ts', 'tests/**/x.ts', 'src/?.ts', 'tool*.ts', 'sql/*_validation_trials.sql']) {
    assert.equal(classifyPathDeclaration(declaration), 'unsupported', declaration);
    assert.throws(() => matchPathDeclaration(declaration, 'src/cli.ts'), /[Uu]nsupported path declaration/, declaration);
  }
  assert.equal(normalizePath('./src/../src/cli.ts'), 'src/cli.ts');
});

function taskWith(fields: Record<string, unknown>): TaskPackage {
  return parseTaskPackage(JSON.stringify({ id: 'T-SCOPE', criteria: [{ id: 'K1' }], reviewer: '审查人', ...fields }));
}

test('CR-04: an unsupported declaration in allowed_paths or forbidden_paths errors and names it', () => {
  const findings = runChecks(
    receiptText({ changedFiles: '- `toolfoo.ts`\n' }),
    taskWith({ allowed_paths: ['tool*.ts'], forbidden_paths: ['sql/*_validation_trials.sql'] }),
  );
  assert.deepEqual(rules(findings).filter((rule) => rule === 'CR-04').length, 2, 'one error per bad declaration');
  const messages = findings.map((finding) => finding.message).join('\n');
  assert.match(messages, /unsupported path declaration/);
  assert.match(messages, /tool\*\.ts/);
  assert.match(messages, /sql\/\*_validation_trials\.sql/);
});

test('CR-04: a middle-wildcard path in the receipt 变更文件 is rejected, never treated as exact or suffix', () => {
  const findings = runChecks(receiptText({ changedFiles: '- `sql/*_validation_trials.sql`\n' }));
  assert.deepEqual(rules(findings), ['CR-04']);
  assert.match(findings[0]?.message ?? '', /unsupported path declaration/);
  assert.match(findings[0]?.message ?? '', /sql\/\*_validation_trials\.sql/);
});

test('CR-12: a supported glob declaration is credited against the actual change (no false warning)', () => {
  const task = taskWith({ allowed_paths: ['src/**'] });
  const findings = checkAll({
    task,
    receipt: parseReceipt(receiptText({ changedFiles: '- `src/**`\n' })),
    receiptPath: 'receipt.md',
    fileFact: () => ({ state: 'ok', lineCount: 2 }),
    actualChangedPaths: ['src/a.ts'],
  });
  assert.deepEqual(findings, []);
});

test('CR-12: an unsupported receipt declaration errors and names it instead of matching nothing', () => {
  const task = taskWith({ allowed_paths: ['src/**'] });
  const findings = checkAll({
    task,
    receipt: parseReceipt(receiptText({ changedFiles: '- `tool*.ts`\n' })),
    receiptPath: 'receipt.md',
    fileFact: () => ({ state: 'ok', lineCount: 2 }),
    actualChangedPaths: ['src/a.ts'],
  });
  const cr12 = findings.filter((finding) => finding.rule === 'CR-12');
  assert.ok(
    cr12.some((finding) => /unsupported path declaration/.test(finding.message) && /tool\*\.ts/.test(finding.message)),
    `CR-12 must name the declaration: ${JSON.stringify(findings.map((finding) => finding.message))}`,
  );
});

test('task package validation: bad JSON, missing id, empty criteria, criterion without id and wrong types all throw', () => {
  assert.throws(() => parseTaskPackage('{'), TaskPackageError);
  assert.throws(() => parseTaskPackage('{"criteria":[{"id":"A1"}]}'), /field id/);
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

test('CR-01: a missing required front matter field is an error', () => {
  const text = receiptText().replace('verified_against: d1a0b98\n', '');
  assert.deepEqual(rules(runChecks(text)), ['CR-01']);
});

test('CR-02: criterion IDs match on word boundaries, so K1 cannot be satisfied by K10', () => {
  const missing = runChecks(receiptText({ evidence: '先红：`exit 1`；后绿：`exit 0`。判据 K10 未覆盖。\n' }));
  assert.deepEqual(rules(missing), ['CR-02']);
  assert.match(missing[0]?.message ?? '', /K1/);

  const covered = runChecks(receiptText({ evidence: '先红：`exit 1`；后绿：`exit 0`。判据 K1 通过。\n' }));
  assert.deepEqual(covered, []);
});

test('CR-04: out-of-scope and forbidden paths error, ./ prefix normalizes, missing or empty section errors', () => {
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

test('CR-05: file:line must exist and the line number must be within the file', () => {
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

test('CR-05: failed output inside code fences is not a reference and bad line numbers are not misreported', () => {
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

test('CR-06: needs a red-before-green record, or exit 1 then exit 0; only half also errors', () => {
  assert.deepEqual(rules(runChecks(receiptText({ evidence: '判据 K1 通过。全部通过。\n' }))), ['CR-06']);
  assert.deepEqual(rules(runChecks(receiptText({ evidence: '判据 K1 通过。先红：失败。后绿：通过。\n' }))), []);
  assert.deepEqual(
    rules(runChecks(receiptText({ evidence: '判据 K1 通过。改前 `exit 1`，改后 `exit 0`。\n' }))),
    [],
  );
});

test('CR-06: green before red is not red-before-green (same for exit codes)', () => {
  const reversedText = runChecks(
    receiptText({ evidence: '判据 K1 通过。后绿：通过。先红：失败。\n' }),
  );
  assert.deepEqual(rules(reversedText), ['CR-06']);

  const reversedExit = runChecks(
    receiptText({ evidence: '判据 K1 通过。改后 `exit 0`，改前 `exit 1`。\n' }),
  );
  assert.deepEqual(rules(reversedExit), ['CR-06']);
});

test('CR-06: red before green passes', () => {
  assert.deepEqual(
    runChecks(receiptText({ evidence: '判据 K1 通过。先红：失败。后绿：通过。\n' })),
    [],
  );
});

test('CR-07: missing unverified section errors; real content with status=DONE errors; empty or a bare Chinese no-op is not content', () => {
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

test('CR-07: status takes its first token, so DONE（…）still counts as DONE', () => {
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

test('CR-08: reviewer equal to implementer errors; a task package without reviewer errors too', () => {
  const same = runChecks(receiptText({ owner: '审查人' }));
  assert.deepEqual(rules(same), ['CR-08']);

  const noReviewer = parseTaskPackage(
    JSON.stringify({ id: 'T', criteria: [{ id: 'K1' }], allowed_paths: ['a.md'] }),
  );
  assert.deepEqual(rules(runChecks(receiptText(), noReviewer)), ['CR-08']);
});

test('CR-09: a missing or empty experience-handoff section errors; a suffixed Chinese no-op counts as non-empty', () => {
  assert.deepEqual(rules(runChecks(receiptText({ experience: null }))), ['CR-09']);
  assert.deepEqual(rules(runChecks(receiptText({ experience: '\n' }))), ['CR-09']);
  assert.deepEqual(runChecks(receiptText({ experience: '无新增经验/知识/规则。\n' })), []);
});

test('CR-11: missing or empty section errors; bare/suffixed Chinese no-ops and real findings pass', () => {
  const missing = runChecks(receiptText({ discovery: null }));
  assert.deepEqual(rules(missing), ['CR-11']);
  assert.match(missing[0]?.message ?? '', /Missing ## 本次发现 section/);

  const empty = runChecks(receiptText({ discovery: '' }));
  assert.deepEqual(rules(empty), ['CR-11']);
  assert.match(empty[0]?.message ?? '', /## 本次发现 section is empty/);

  assert.deepEqual(rules(runChecks(receiptText({ discovery: '  \n\n' }))), ['CR-11']);

  // A bare Chinese no-op is an explicit answer and must not count as an empty section.
  assert.deepEqual(runChecks(receiptText({ discovery: '无\n' })), []);
  assert.deepEqual(runChecks(receiptText({ discovery: '无新增\n' })), []);
  assert.deepEqual(runChecks(receiptText({ discovery: '无新增经验/知识/规则。\n' })), []);
  assert.deepEqual(
    runChecks(receiptText({ discovery: '- 触发信号：缺节不会被发现。\n- 结论：新增 CR-11。\n' })),
    [],
  );

  // F-03: only the exact `## 本次发现` title answers CR-11. A suffixed heading and the
  // English `Findings` alias are treated as a missing section, wherever they appear.
  const suffixedOnly = receiptText().replace('## 本次发现\n', '## 本次发现与建议\n');
  assert.deepEqual(rules(runChecks(suffixedOnly)), ['CR-11']);
  assert.match(
    runChecks(suffixedOnly)[0]?.message ?? '',
    /Missing ## 本次发现 section/,
  );

  const findingsOnly = receiptText().replace('## 本次发现\n', '## Findings\n');
  assert.deepEqual(rules(runChecks(findingsOnly)), ['CR-11']);

  // A non-empty Findings before or after cannot answer for an empty exact section.
  const findingsBeforeEmpty = receiptText({ discovery: '' }).replace(
    '## 本次发现\n',
    '## Findings\n\n无新增\n\n## 本次发现\n',
  );
  assert.deepEqual(rules(runChecks(findingsBeforeEmpty)), ['CR-11']);

  const findingsAfterEmpty = receiptText({ discovery: '' }).replace(
    '## 经验系统交付检查\n',
    '## Findings\n\n无新增\n\n## 经验系统交付检查\n',
  );
  assert.deepEqual(rules(runChecks(findingsAfterEmpty)), ['CR-11']);

  // The exact heading still wins when a Findings alias is also present.
  const exactNonEmptyWithFindings = receiptText({ discovery: '无新增\n' }).replace(
    '## 本次发现\n',
    '## Findings\n\n只有别名\n\n## 本次发现\n',
  );
  assert.deepEqual(runChecks(exactNonEmptyWithFindings), []);
});

const EXPERIENCE_WARNING = 'task package has no experience record';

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

test('EXPERIENCE command layer: a missing search record only adds warnings; findings/summary are unchanged', () => {
  const result = runCommand();

  assert.equal(result.data.ok, true);
  assert.deepEqual(result.data.summary, { errors: 0, warnings: 0 });
  assert.deepEqual(result.data.findings, []);
  assert.equal(
    result.warnings.filter((warning) => warning.includes(EXPERIENCE_WARNING)).length,
    1,
    'exactly one search-record warning',
  );
  assert.match(
    result.warnings.find((warning) => warning.includes(EXPERIENCE_WARNING)) ?? '',
    /candidates\/rejected\/added\/note/,
  );
});

test('EXPERIENCE command layer: any of the four equivalent fields suppresses the warning; empty arrays or a blank note still warn', () => {
  const cases: Array<{ name: string; experience: unknown; warn: boolean }> = [
    { name: 'candidates non-empty', experience: { candidates: [{ id: 'L-001' }] }, warn: false },
    { name: 'rejected non-empty', experience: { rejected: [{ id: 'L-007' }] }, warn: false },
    { name: 'added non-empty', experience: { added: [{ id: 'L-020' }] }, warn: false },
    { name: 'note non-empty', experience: { note: '项目库无命中；通用库无命中' }, warn: false },
    { name: 'candidates empty array', experience: { candidates: [] }, warn: true },
    { name: 'rejected/added empty arrays', experience: { rejected: [], added: [] }, warn: true },
    { name: 'note blank', experience: { note: '  \n' }, warn: true },
  ];

  for (const item of cases) {
    const result = runCommand(item.experience);
    const warned = result.warnings.some((warning) => warning.includes(EXPERIENCE_WARNING));
    assert.equal(warned, item.warn, item.name);
    assert.deepEqual(result.data.summary, { errors: 0, warnings: 0 }, item.name);
  }
});

test('PF-EXP-01 C1: a non-object experience exits 2 in the command layer, not a warning', () => {
  // The frozen C1 moves shape validation into the shared parser: a wrong type is an input error
  // (exit 2) instead of a legacy "missing search record" warning.
  for (const experience of [null, [], ['x'], 'x']) {
    assert.throws(
      () => runCommand(experience),
      (error: unknown) =>
        error instanceof CheckReturnInputError && /experience must be an object/.test(error.message),
      JSON.stringify(experience),
    );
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

test('DOC-01: a doc declared for update but absent from the changed-files section errors and names the path', () => {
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

test('DOC-01: reports each missing path; passes once posix normalization finds them all', () => {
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

test('DOC-01: note-only and legacy task packages without doc_impact produce no finding', () => {
  assert.deepEqual(runChecks(receiptText(), docTask({ note: '本次无需更新文档。' })), []);
  assert.deepEqual(runChecks(receiptText()), []);
});

test('DOC-01: a glob declaration cannot stand in for a concrete doc (exact match)', () => {
  const findings = runChecks(
    receiptText({ changedFiles: '- `a.md`\n- `docs/**`\n' }),
    docTask({ update: ['docs/DESIGN.md'] }),
  );
  assert.deepEqual(rules(findings), ['DOC-01']);
  assert.match(findings[0]?.message ?? '', /docs\/DESIGN\.md/);
});

test('DOC-01: a path declared twice is reported once', () => {
  const findings = runChecks(
    receiptText({ changedFiles: '- `a.md`\n' }),
    docTask({ update: ['docs/DESIGN.md', 'docs/DESIGN.md'] }),
  );
  assert.deepEqual(rules(findings), ['DOC-01']);
});

// ---------------------------------------------------------------------------
// PF-EFF-05 C1: pure delivery-fact schema and parser (src/core/receipt.ts).
// Missing or contradictory facts must surface as explicit issues; the parser
// never guesses a value. The blob/head/count verification itself is IO and is
// covered in tests/check-return-diff.test.ts (command layer).
// ---------------------------------------------------------------------------

/** Append a `## 交付事实` section holding one fenced JSON block. */
function factsReceipt(json: string, heading = '交付事实'): string {
  return `${receiptText()}\n## ${heading}\n\n\`\`\`json\n${json}\n\`\`\`\n`;
}

function parseFactsJson(json: string, heading = '交付事实'): DeliveryFacts {
  return extractDeliveryFacts(parseReceipt(factsReceipt(json, heading)));
}

const VALID_FACTS = JSON.stringify({
  base: 'de3e012d773ad2ec7a16f551958ea20c52e0d16b',
  head: '0f1e2d3c4b5a69788796a5b4c3d2e1f091827364',
  changedCount: 3,
  commands: [
    { command: 'npm run check', exitCode: 0, total: 933, passed: 933, failed: 0 },
    { command: 'node --test tests/x.test.ts', exitCode: 1 },
    { command: 'node --test tests/x.test.ts', exitCode: 0 },
  ],
  evidence: [
    { path: 'docs/engineering/evidence/T/C1.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
    { path: 'docs/engineering/evidence/T/C2.md' },
  ],
});

test('facts C1: no facts section at all is a legacy receipt, nothing is asserted', () => {
  const facts = extractDeliveryFacts(parseReceipt(receiptText()));
  assert.equal(facts.sectionFound, false);
  assert.equal(facts.blockFound, false);
  assert.deepEqual(facts.issues, []);
  assert.deepEqual(facts.commands, []);
  assert.deepEqual(facts.evidence, []);
  assert.equal(facts.base, undefined);
  assert.equal(facts.head, undefined);
  assert.equal(facts.changedCount, undefined);
});

test('facts C1: a well-formed block extracts commit, count, command/exit-code and blob facts', () => {
  const facts = parseFactsJson(VALID_FACTS);

  assert.equal(facts.sectionFound, true);
  assert.equal(facts.blockFound, true);
  assert.deepEqual(facts.issues, []);
  assert.equal(facts.base, 'de3e012d773ad2ec7a16f551958ea20c52e0d16b');
  assert.equal(facts.head, '0f1e2d3c4b5a69788796a5b4c3d2e1f091827364');
  assert.equal(facts.changedCount, 3);
  assert.equal(facts.commands.length, 3, 'chronological entries are kept, not collapsed');
  assert.deepEqual(facts.commands[0], {
    command: 'npm run check', exitCode: 0, total: 933, passed: 933, failed: 0,
  });
  assert.deepEqual(facts.evidence[0], {
    path: 'docs/engineering/evidence/T/C1.md',
    blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112',
  });
  assert.deepEqual(facts.evidence[1], { path: 'docs/engineering/evidence/T/C2.md' });
});

test('facts C1: the English section alias is recognized by the parser', () => {
  const facts = parseFactsJson(VALID_FACTS, 'Delivery facts');
  assert.equal(facts.sectionFound, true);
  assert.equal(facts.blockFound, true);
  assert.deepEqual(facts.issues, []);
});

test('facts C1: the same command with different exit codes is a chronology, not a contradiction', () => {
  const facts = parseFactsJson(VALID_FACTS);
  const repeated = facts.commands.filter((entry) => entry.command === 'node --test tests/x.test.ts');
  assert.deepEqual(repeated.map((entry) => entry.exitCode), [1, 0]);
  assert.equal(facts.issues.filter((issue) => issue.kind === 'contradiction').length, 0);
});

test('facts C1: a missing required field is an explicit issue and the value stays undefined, never guessed', () => {
  const json = JSON.stringify({
    head: '0f1e2d3c4b5a69788796a5b4c3d2e1f091827364',
    changedCount: 1,
    commands: [{ command: 'npm run check', exitCode: 0 }],
  });
  const facts = parseFactsJson(json);

  assert.equal(facts.base, undefined);
  const kinds = facts.issues.map((issue) => `${issue.kind}:${issue.detail}`);
  assert.ok(
    kinds.some((entry) => entry.includes('base')),
    `issue must name base: ${JSON.stringify(kinds)}`,
  );
});

test('facts C1: a non-hex commit value is a type issue; the value is dropped, not kept', () => {
  const json = JSON.stringify({
    base: 'de3e012',
    head: 'main',
    changedCount: 1,
    commands: [{ command: 'npm run check', exitCode: 0 }],
  });
  const facts = parseFactsJson(json);

  assert.equal(facts.head, undefined);
  assert.equal(facts.base, 'de3e012', 'a short hex hash is kept verbatim');
  assert.match(
    facts.issues.find((issue) => issue.detail.includes('head'))?.detail ?? '',
    /hex/i,
  );
});

test('facts C1: wrong field types (string count, array commands, non-object command) report per field', () => {
  const countJson = JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: '3',
    commands: [{ command: 'x', exitCode: 0 }],
  });
  assert.match(
    parseFactsJson(countJson).issues.map((issue) => issue.detail).join('; '),
    /changedCount/,
  );

  const commandsJson = JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1, commands: 'npm run check',
  });
  assert.match(
    parseFactsJson(commandsJson).issues.map((issue) => issue.detail).join('; '),
    /commands/,
  );

  const entryJson = JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1, commands: ['npm run check'],
  });
  assert.match(
    parseFactsJson(entryJson).issues.map((issue) => issue.detail).join('; '),
    /commands\[0\]/,
  );
});

test('facts C1: out-of-range exit codes and impossible test counts are explicit issues', () => {
  const rangeJson = JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1,
    commands: [{ command: 'x', exitCode: 256 }],
  });
  assert.match(
    parseFactsJson(rangeJson).issues.map((issue) => issue.kind).join(','),
    /range|type/,
  );

  const countsJson = JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1,
    commands: [{ command: 'x', exitCode: 0, total: 10, passed: 8, failed: 5 }],
  });
  const facts = parseFactsJson(countsJson);
  assert.ok(
    facts.issues.some((issue) => issue.kind === 'contradiction'),
    `passed+failed>total must be a contradiction: ${JSON.stringify(facts.issues)}`,
  );
});

test('facts C1: invalid JSON and a non-object root are explicit parse issues', () => {
  const broken = parseFactsJson('{ base: ');
  assert.equal(broken.blockFound, true);
  assert.ok(broken.issues.some((issue) => issue.kind === 'json'));

  const arrayRoot = parseFactsJson('[1, 2]');
  assert.ok(arrayRoot.issues.some((issue) => issue.kind === 'type'));
});

test('facts C1: a facts section without a fenced JSON block, or with two, is reported as a block issue', () => {
  const section = `${receiptText()}\n## 交付事实\n\n只有散文，没有 JSON 块。\n`;
  const noBlock = extractDeliveryFacts(parseReceipt(section));
  assert.equal(noBlock.sectionFound, true);
  assert.equal(noBlock.blockFound, false);
  assert.ok(noBlock.issues.some((issue) => issue.kind === 'block'));

  const twoBlocks =
    `${receiptText()}\n## 交付事实\n\n` +
    '```json\n{"base":"de3e012","head":"0f1e2d3","changedCount":1,"commands":[{"command":"x","exitCode":0}]}\n```\n\n' +
    '```json\n{"base":"aaaaaaaaaaa","head":"bbbbbbbbbbb","changedCount":2,"commands":[{"command":"y","exitCode":0}]}\n```\n';
  const facts = extractDeliveryFacts(parseReceipt(twoBlocks));
  assert.equal(facts.changedCount, 1, 'the first block is parsed, deterministically');
  assert.ok(facts.issues.some((issue) => issue.kind === 'block'));
});

test('facts C1: unsafe evidence paths and contradictory duplicate blobs are explicit; clean entries survive', () => {
  const json = JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1,
    commands: [{ command: 'x', exitCode: 0 }],
    evidence: [
      { path: '/etc/passwd' },
      { path: '../outside/x.md' },
      { path: 'docs/e/a.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
      { path: 'docs/e/a.md', blob: '00009c0b1d2e3f405162738495a6b7c8d9e0f112' },
    ],
  });
  const facts = parseFactsJson(json);

  assert.equal(facts.evidence.length, 0, 'the contradictory duplicate is not silently resolved');
  const details = facts.issues.map((issue) => issue.detail).join('; ');
  assert.match(details, /absolute|outside|escape/i);
  assert.ok(
    facts.issues.some((issue) => issue.kind === 'contradiction' && issue.detail.includes('docs/e/a.md')),
    `duplicate blobs must be a contradiction: ${details}`,
  );
});

test('facts C1: identical duplicate evidence entries collapse to the first occurrence, order and unique entries untouched', () => {
  const json = JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1,
    commands: [{ command: 'x', exitCode: 0 }],
    evidence: [
      { path: 'docs/e/A.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
      { path: 'docs/e/B.md' },
      { path: 'docs/e/A.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
      { path: 'docs/e/C.md' },
      { path: 'docs/e/B.md' },
      { path: 'docs/e/A.md' },
    ],
  });
  const facts = parseFactsJson(json);

  assert.deepEqual(facts.evidence, [
    { path: 'docs/e/A.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
    { path: 'docs/e/B.md' },
    { path: 'docs/e/C.md' },
  ], 'dedup keeps first-occurrence order and leaves unique entries unchanged');
  assert.deepEqual(facts.issues, [], 'identical duplicates are redundant, not a contradiction');
});

test('facts C1: dedup is deterministic for mixed blob/no-blob repeats and a lone entry is byte-identical', () => {
  const merged = parseFactsJson(JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1,
    commands: [{ command: 'x', exitCode: 0 }],
    evidence: [
      { path: 'docs/e/A.md' },
      { path: 'docs/e/A.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
      { path: 'docs/e/A.md' },
    ],
  }));
  assert.deepEqual(merged.evidence, [
    { path: 'docs/e/A.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
  ], 'the blob-carrying duplicate merges into the first position');
  assert.deepEqual(merged.issues, []);

  const single = parseFactsJson(JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1,
    commands: [{ command: 'x', exitCode: 0 }],
    evidence: [{ path: 'docs/e/Only.md', blob: '00009c0b1d2e3f405162738495a6b7c8d9e0f112' }],
  }));
  assert.deepEqual(single.evidence, [
    { path: 'docs/e/Only.md', blob: '00009c0b1d2e3f405162738495a6b7c8d9e0f112' },
  ], 'a lone entry passes through unchanged');

  const triple = parseFactsJson(JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1,
    commands: [{ command: 'x', exitCode: 0 }],
    evidence: [
      { path: 'docs/e/A.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
      { path: 'docs/e/A.md', blob: '00009c0b1d2e3f405162738495a6b7c8d9e0f112' },
      { path: 'docs/e/A.md', blob: '3f7a9c0b1d2e3f405162738495a6b7c8d9e0f112' },
    ],
  }));
  assert.deepEqual(triple.evidence, [], 'a contradiction involving a repeat drops every entry for that path');
  assert.equal(triple.issues.filter((issue) => issue.kind === 'contradiction').length, 1);
});

test('facts C1: unknown top-level fields are reported, not silently trusted or ignored', () => {
  const json = JSON.stringify({
    base: 'de3e012', head: '0f1e2d3', changedCount: 1,
    commands: [{ command: 'x', exitCode: 0 }],
    gatePassed: true,
  });
  const facts = parseFactsJson(json);
  assert.match(
    facts.issues.map((issue) => issue.detail).join('; '),
    /gatePassed/,
  );
});
