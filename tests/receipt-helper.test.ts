import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildReceiptSkeleton,
  checkReceiptText,
  findFirstByteDifference,
  parseReceiptTaskSpec,
  RECEIPT_HELPER_SCOPE_NOTE,
  ReceiptHelperError,
  REQUIRED_FRONT_MATTER_FIELDS,
} from '../src/core/receipt-helper.ts';
import type { ReceiptCheckReport, ReceiptFinding, ReceiptTaskSpec } from '../src/core/receipt-helper.ts';
import { isNoDiscoveryContent, missingDiscoveryFields } from '../src/core/experience.ts';
import { LESSON_FIELDS } from '../src/core/lesson.ts';
import { parseReceipt } from '../src/core/receipt.ts';
import { checkEscalationTemplate } from '../src/core/rules.ts';
import type { CheckContext } from '../src/core/rules.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const TOOL = join(ROOT, 'src/tools/receipt-helper.ts');
const TASK = join(ROOT, 'docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json');
const FIXTURE_DIR = join(ROOT, 'docs/engineering/evidence/PF-RECEIPT-HELPER-01/fixtures');
const VALID_FIXTURE = join(FIXTURE_DIR, 'valid-receipt.md');
const INVALID_FIXTURE = join(FIXTURE_DIR, 'invalid-receipt.md');
const TMP_ROOT = mkdtempSync(join(tmpdir(), 'pf-receipt-helper-test-'));
let tmpCounter = 0;
after(() => {
  rmSync(TMP_ROOT, { recursive: true, force: true });
});

function tmpDir(): string {
  tmpCounter += 1;
  return mkdtempSync(join(TMP_ROOT, 'case-' + tmpCounter + '-'));
}

const DEFAULT_SECTIONS = [
  '一句话结果',
  '变更文件',
  '逐条判据结论',
  '验证证据',
  '未验证',
  '自决记录',
  '需要人工复核',
  '需要决定',
  '经验系统交付检查',
  '本次发现',
];
const DEFAULT_CRITERIA = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'];

function makeTaskText(sections: string[] = DEFAULT_SECTIONS, criteria: string[] = DEFAULT_CRITERIA): string {
  return JSON.stringify(
    {
      id: 'T-HELPER-FIXTURE',
      title: '回执助手固定夹具',
      role: 'builder',
      objective: '为回执骨架与机械预检提供不依赖时钟或网络的固定输入。',
      criteria: criteria.map((id) => ({ id })),
      output_schema: {
        sections,
        receipt: 'docs/engineering/tasks/交付-T-HELPER-FIXTURE.md',
        format: 'delivery_receipt',
      },
    },
    null,
    2,
  );
}

function baseSpec(): ReceiptTaskSpec {
  return parseReceiptTaskSpec(makeTaskText());
}

function writeTask(dir: string, sections: string[] = DEFAULT_SECTIONS, criteria: string[] = DEFAULT_CRITERIA): string {
  const path = join(dir, 'task.json');
  writeFileSync(path, makeTaskText(sections, criteria));
  return path;
}

function frontMatterLines(): string[] {
  return [
    '---',
    'title: 回执夹具（非交付回执）',
    'doc_type: delivery_receipt',
    'status: READY_FOR_REVIEW',
    'owner: builder-fixture',
    'last_verified: 2026-12-22',
    'verified_against: ' + 'b'.repeat(40),
    '---',
  ];
}

function bodiesFor(spec: ReceiptTaskSpec): Map<string, string> {
  const bodies = new Map<string, string>();
  for (const title of spec.sections) {
    if (title === '一句话结果') bodies.set(title, '夹具正文：机械预检结构与格式已填写。');
    else if (title === '变更文件') bodies.set(title, '- src/core/receipt-helper.ts');
    else if (title === '逐条判据结论') bodies.set(title, spec.criteria.map((id) => '- ' + id + '：已填写夹具结论。').join('\n'));
    else if (title === '验证证据') bodies.set(title, '夹具验证命令：node --test tests/receipt-helper.test.ts\n退出码：0');
    else if (title === '未验证') bodies.set(title, '- 夹具不验证真实模型、网络或外部环境。');
    else if (title === '自决记录') bodies.set(title, '- 使用固定夹具文本，不取当前日期或环境信息。');
    else if (title === '需要人工复核') bodies.set(title, '- 请人工复核夹具是否覆盖占位字段。');
    else if (title === '需要决定') bodies.set(title, '无');
    else if (title === '经验系统交付检查') bodies.set(title, '- adopted: 使用共享字段口径与正反用例。');
    else if (title === '本次发现') bodies.set(title, '无新增');
    else bodies.set(title, '夹具正文（' + title + '）');
  }
  return bodies;
}

function renderReceipt(
  front: string[],
  spec: ReceiptTaskSpec,
  bodies: Map<string, string>,
  order: string[] = spec.sections,
): string {
  const lines: string[] = [...front, ''];
  order.forEach((title, index) => {
    lines.push('## ' + title, '');
    lines.push(...(bodies.get(title) ?? '').split('\n'));
    if (index < order.length - 1) lines.push('');
  });
  return lines.join('\n') + '\n';
}

function validReceipt(spec: ReceiptTaskSpec): string {
  return renderReceipt(frontMatterLines(), spec, bodiesFor(spec));
}

function receiptWith(spec: ReceiptTaskSpec, mutate: (bodies: Map<string, string>) => void): string {
  const bodies = bodiesFor(spec);
  mutate(bodies);
  return renderReceipt(frontMatterLines(), spec, bodies);
}

function lineOf(text: string, needle: string, occurrence = 1): number {
  let seen = 0;
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if ((lines[i] ?? '').includes(needle)) {
      seen += 1;
      if (seen === occurrence) return i + 1;
    }
  }
  throw new Error('lineOf: not found: ' + needle);
}

function findOne(report: ReceiptCheckReport, code: string, field?: string): ReceiptFinding {
  const found = report.findings.find(
    (finding) => finding.code === code && (field === undefined || finding.field === field),
  );
  if (found === undefined) {
    assert.fail('expected finding ' + code + (field === undefined ? '' : ' field ' + field) + '; got ' + JSON.stringify(report.findings));
  }
  return found;
}

interface CliResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function runTool(args: string[], cwd: string = ROOT): CliResult {
  const result = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', cwd });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function parseCliJson(result: CliResult): Record<string, unknown> {
  const value: unknown = JSON.parse(result.stdout);
  assert.ok(typeof value === 'object' && value !== null && !Array.isArray(value), 'CLI JSON must be an object');
  return value as Record<string, unknown>;
}

function reportOf(result: CliResult): ReceiptCheckReport {
  return parseCliJson(result) as unknown as ReceiptCheckReport;
}

function errorCodeOf(result: CliResult): string {
  const json = parseCliJson(result);
  const error = json.error as Record<string, unknown> | undefined;
  assert.ok(error !== undefined, 'error envelope must carry error');
  assert.equal(typeof error.code, 'string');
  return error.code as string;
}

function assertNoStack(result: CliResult): void {
  assert.ok(!/\n\s+at\s+/.test(result.stdout + result.stderr), 'output must not contain a stack trace');
}

function decisionValid(): string {
  return [
    '- needs: lead',
    '- blocking: false',
    '- question: 是否接受该夹具方案？',
    '- options: 接受 / 退回',
    '- recommendation: 接受',
    '- consequence: 退回后需要重做',
  ].join('\n');
}

function discoveryValid(conclusion = '机械格式可以由独立预检稳定定位。'): string {
  return [
    '- 触发信号: 回执骨架存在未知内容',
    '- 一句话结论: ' + conclusion,
    '- 证据: tests/receipt-helper.test.ts 夹具',
    '- 适用范围: 本工具的机械预检',
    '- 失效条件: 任务 schema 或字段口径变化',
    '- 复核日期: 2026-12-22',
  ].join('\n');
}

function cr13Messages(receiptText: string): string[] {
  const context: CheckContext = {
    task: {
      id: 'T-HELPER-FIXTURE',
      criteria: [{ id: 'C1' }],
      delivery: { requireCommit: false, checkReturn: false, base: 'HEAD' },
    },
    receipt: parseReceipt(receiptText),
    receiptPath: 'fixture-receipt.md',
    fileFact: () => ({ state: 'ok', lineCount: 1 }),
  };
  return checkEscalationTemplate(context).map((finding) => finding.message);
}

test('skeleton is deterministic, task-shaped and contains only explicit placeholders', () => {
  const spec = baseSpec();
  const first = buildReceiptSkeleton(spec);
  const second = buildReceiptSkeleton(spec);
  assert.equal(first, second);
  assert.ok(first.startsWith('---\n'));
  assert.equal(first.split('---').length - 1, 2);
  for (const field of REQUIRED_FRONT_MATTER_FIELDS) {
    if (field === 'doc_type') assert.ok(first.includes('\ndoc_type: delivery_receipt\n'));
    else assert.ok(first.includes('\n' + field + ': 待填\n'), field + ' must be an explicit placeholder');
  }
  let previous = -1;
  for (const section of spec.sections) {
    const at = first.indexOf('## ' + section + '\n');
    assert.ok(at > previous, 'section order must follow the schema: ' + section);
    previous = at;
    assert.equal(first.split('## ' + section + '\n').length - 1, 1, 'exactly one heading: ' + section);
  }
  for (const id of spec.criteria) assert.ok(first.includes('\n- ' + id + ': 待填\n'));
  for (const forbidden of ['READY_FOR_REVIEW', 'DONE', 'ACCEPTED', '通过', '接受']) {
    assert.ok(!first.includes(forbidden), 'skeleton must not prefill ' + forbidden);
  }
  const placeholders = first.split('\n').filter((line) => line.includes('待填')).length;
  assert.equal(placeholders, 5 + (spec.sections.length - 1) + spec.criteria.length);
  assert.ok(first.endsWith('\n') && !first.endsWith('\n\n'));
});

test('skeleton CLI writes byte-identical output across two separate processes', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const one = join(dir, 'one.md');
  const two = join(dir, 'two.md');
  const r1 = runTool(['skeleton', '--task=' + task, '--out=' + one, '--json'], dir);
  const r2 = runTool(['skeleton', '--task=' + task, '--out=' + two, '--json'], dir);
  assert.equal(r1.status, 0, r1.stdout + r1.stderr);
  assert.equal(r2.status, 0, r2.stdout + r2.stderr);
  const j1 = parseCliJson(r1);
  assert.equal(j1.ok, true);
  assert.equal(j1.command, 'skeleton');
  assert.equal(j1.sectionCount, DEFAULT_SECTIONS.length);
  assert.equal(j1.criterionCount, DEFAULT_CRITERIA.length);
  assert.equal(j1.replaced, false);
  const a = readFileSync(one);
  const b = readFileSync(two);
  assert.deepEqual(a, b);
  assert.equal(a.toString('utf8'), buildReceiptSkeleton(baseSpec()));
  assert.deepEqual(readdirSync(dir).sort(), ['one.md', 'task.json', 'two.md']);
});

test('skeleton refuses to overwrite without --force and atomically replaces with --force', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const out = join(dir, 'receipt.md');
  writeFileSync(out, 'ORIGINAL BYTES\n');
  const refused = runTool(['skeleton', '--task=' + task, '--out=' + out, '--json'], dir);
  assert.equal(refused.status, 1);
  assert.equal(errorCodeOf(refused), 'OUTPUT_EXISTS');
  assert.equal(readFileSync(out, 'utf8'), 'ORIGINAL BYTES\n');
  assert.deepEqual(readdirSync(dir).sort(), ['receipt.md', 'task.json']);

  const replaced = runTool(['skeleton', '--task=' + task, '--out=' + out, '--force', '--json'], dir);
  assert.equal(replaced.status, 0, replaced.stdout + replaced.stderr);
  const json = parseCliJson(replaced);
  assert.equal(json.ok, true);
  assert.equal(json.replaced, true);
  assert.equal(readFileSync(out, 'utf8'), buildReceiptSkeleton(baseSpec()));
  assert.deepEqual(readdirSync(dir).sort(), ['receipt.md', 'task.json']);
});

test('skeleton takes sections and criteria from output_schema instead of a hard-coded order', () => {
  const dir = tmpDir();
  const sections = ['验证证据', '逐条判据结论', '一句话结果', '自定义小节'];
  const criteria = ['Z9', 'A1'];
  const task = writeTask(dir, sections, criteria);
  const out = join(dir, 'custom.md');
  const result = runTool(['skeleton', '--task=' + task, '--out=' + out, '--json'], dir);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const text = readFileSync(out, 'utf8');
  let previous = -1;
  for (const section of sections) {
    const at = text.indexOf('## ' + section + '\n');
    assert.ok(at > previous);
    previous = at;
  }
  assert.ok(text.indexOf('- Z9: 待填') < text.indexOf('- A1: 待填'));
  const spec = parseReceiptTaskSpec(makeTaskText(sections, criteria));
  assert.equal(checkReceiptText(spec, text).ok, false);
  assert.ok(checkReceiptText(spec, text).findings.some((finding) => finding.code === 'PLACEHOLDER_REMAINS'));
});

test('generated skeleton checks red on placeholders; same receipt filled passes schema-driven check', () => {
  const dir = tmpDir();
  const spec = parseReceiptTaskSpec(readFileSync(TASK, 'utf8'));
  const skeletonPath = join(dir, 'skeleton.md');
  const generation = runTool(['skeleton', '--task=' + TASK, '--out=' + skeletonPath, '--json'], dir);
  assert.equal(generation.status, 0, generation.stdout + generation.stderr);
  const red = runTool(['check', '--task=' + TASK, '--receipt=' + skeletonPath, '--json'], dir);
  assert.equal(red.status, 1);
  const redReport = reportOf(red);
  assert.equal(redReport.ok, false);
  assert.equal(redReport.schemaVersion, 1);
  assert.equal(redReport.tool, 'receipt-helper');
  assert.equal(redReport.command, 'check');
  assert.equal(redReport.kind, 'preflight');
  assert.equal(redReport.stdoutCompared, false);
  const placeholder = findOne(redReport, 'PLACEHOLDER_REMAINS');
  assert.equal(placeholder.line, 2);
  assert.ok(placeholder.message.length > 0);
  assert.ok(redReport.findings.every((finding) => finding.line >= 1 && finding.message.length > 0));

  const filledPath = join(dir, 'filled.md');
  writeFileSync(filledPath, validReceipt(spec));
  const green = runTool(['check', '--task=' + TASK, '--receipt=' + filledPath, '--json'], dir);
  assert.equal(green.status, 0, green.stdout + green.stderr);
  const greenReport = reportOf(green);
  assert.equal(greenReport.ok, true);
  assert.deepEqual(greenReport.findings, []);
  assert.equal(greenReport.stdoutCompared, false);
  assert.equal(greenReport.taskId, 'PF-RECEIPT-HELPER-01');
});

test('check is driven by the task schema: custom sections pass with their own spec', () => {
  const spec = parseReceiptTaskSpec(makeTaskText(['验证证据', '逐条判据结论', '一句话结果'], ['Z9', 'A1']));
  const text = validReceipt(spec);
  const report = checkReceiptText(spec, text);
  assert.equal(report.ok, true, JSON.stringify(report.findings));
  assert.deepEqual(report.findings, []);
  const wrongSpec = parseReceiptTaskSpec(makeTaskText(DEFAULT_SECTIONS, DEFAULT_CRITERIA));
  assert.equal(checkReceiptText(wrongSpec, text).ok, false);
});

test('front matter: missing delimiters, missing fields, empty values and wrong doc_type are located', () => {
  const spec = baseSpec();
  const text = validReceipt(spec);
  const noFrontMatter = checkReceiptText(spec, text.replace(/^---\n[\s\S]*?\n---\n/, ''));
  const missing = findOne(noFrontMatter, 'FRONT_MATTER_MISSING');
  assert.equal(missing.line, 1);

  const unclosedText = renderReceipt(frontMatterLines().slice(0, -1), spec, bodiesFor(spec));
  const unclosed = checkReceiptText(spec, unclosedText);
  assert.equal(findOne(unclosed, 'FRONT_MATTER_MISSING').line, 1);
  assert.match(findOne(unclosed, 'FRONT_MATTER_MISSING').message, /closing/);

  const noOwner = renderReceipt(frontMatterLines().filter((line) => !line.startsWith('owner:')), spec, bodiesFor(spec));
  const missingOwner = findOne(checkReceiptText(spec, noOwner), 'FRONT_MATTER_FIELD_MISSING', 'owner');
  assert.equal(missingOwner.line, 1);

  const emptyStatus = renderReceipt(frontMatterLines().map((line) => line.startsWith('status:') ? 'status:   ' : line), spec, bodiesFor(spec));
  const empty = findOne(checkReceiptText(spec, emptyStatus), 'FRONT_MATTER_FIELD_EMPTY', 'status');
  assert.equal(empty.line, lineOf(emptyStatus, 'status:'));

  const wrongType = renderReceipt(frontMatterLines().map((line) => line.startsWith('doc_type:') ? 'doc_type: task' : line), spec, bodiesFor(spec));
  const wrong = findOne(checkReceiptText(spec, wrongType), 'FRONT_MATTER_DOC_TYPE_INVALID', 'doc_type');
  assert.equal(wrong.line, lineOf(wrongType, 'doc_type: task'));
});

test('missing section, duplicate section, unexpected or wrong heading and wrong order are reported with lines', () => {
  const spec = baseSpec();
  const bodies = bodiesFor(spec);

  const missingOrder = spec.sections.filter((section) => section !== '未验证');
  const missingText = renderReceipt(frontMatterLines(), spec, bodies, missingOrder);
  const missingReport = checkReceiptText(spec, missingText);
  assert.deepEqual(missingReport.findings.map((finding) => finding.code), ['SECTION_MISSING']);
  assert.equal(missingReport.findings[0]?.section, '未验证');
  assert.equal(missingReport.findings[0]?.line, 1);

  const duplicateText = renderReceipt(frontMatterLines(), spec, bodies, [...spec.sections, '验证证据']);
  const duplicateReport = checkReceiptText(spec, duplicateText);
  assert.deepEqual(duplicateReport.findings.map((finding) => finding.code), ['SECTION_DUPLICATE']);
  const duplicate = findOne(duplicateReport, 'SECTION_DUPLICATE');
  assert.equal(duplicate.section, '验证证据');
  assert.equal(duplicate.line, lineOf(duplicateText, '## 验证证据', 2));

  const extraBodies = bodiesFor(spec);
  extraBodies.set('额外章节', '额外内容');
  const extraText = renderReceipt(frontMatterLines(), spec, extraBodies, [...spec.sections, '额外章节']);
  const extraReport = checkReceiptText(spec, extraText);
  assert.deepEqual(extraReport.findings.map((finding) => finding.code), ['SECTION_UNEXPECTED']);
  assert.equal(findOne(extraReport, 'SECTION_UNEXPECTED').line, lineOf(extraText, '## 额外章节'));

  const wrongText = validReceipt(spec).replace('## 未验证', '## 验证');
  const wrongReport = checkReceiptText(spec, wrongText);
  assert.equal(findOne(wrongReport, 'SECTION_UNEXPECTED').line, wrongText.split('\n').indexOf('## 验证') + 1);
  assert.equal(findOne(wrongReport, 'SECTION_MISSING').section, '未验证');

  const swapped = [spec.sections[1] ?? '', spec.sections[0] ?? '', ...spec.sections.slice(2)];
  const orderText = renderReceipt(frontMatterLines(), spec, bodies, swapped);
  const orderReport = checkReceiptText(spec, orderText);
  assert.deepEqual(orderReport.findings.map((finding) => finding.code), ['SECTION_ORDER']);
  const order = findOne(orderReport, 'SECTION_ORDER');
  assert.equal(order.section, '一句话结果');
  assert.equal(order.line, lineOf(orderText, '## 一句话结果'));
});

test('empty or whitespace-only required sections fail; every section needs non-whitespace content', () => {
  const spec = baseSpec();
  const empty = checkReceiptText(spec, receiptWith(spec, (bodies) => bodies.set('未验证', '')));
  assert.deepEqual(empty.findings.map((finding) => finding.code), ['SECTION_EMPTY']);
  assert.equal(findOne(empty, 'SECTION_EMPTY').line, lineOf(validReceipt(spec), '## 未验证'));

  const whitespace = receiptWith(spec, (bodies) => bodies.set('自决记录', '  \t  '));
  const report = checkReceiptText(spec, whitespace);
  assert.deepEqual(report.findings.map((finding) => finding.code), ['SECTION_EMPTY']);
  assert.equal(findOne(report, 'SECTION_EMPTY').section, '自决记录');
});

test('each criterion id must appear as its own token in the criteria section', () => {
  const spec = baseSpec();
  const missing = checkReceiptText(
    spec,
    receiptWith(spec, (bodies) => bodies.set('逐条判据结论', '- C1：已填\n- C2：已填')),
  );
  const missingFields = missing.findings.filter((finding) => finding.code === 'CRITERION_MISSING').map((finding) => finding.field);
  assert.deepEqual(new Set(missingFields), new Set(['C3', 'C4', 'C5', 'C6']));
  assert.equal(findOne(missing, 'CRITERION_MISSING', 'C3').line, lineOf(validReceipt(spec), '## 逐条判据结论'));

  const one = parseReceiptTaskSpec(makeTaskText(DEFAULT_SECTIONS, ['C1']));
  const boundary = checkReceiptText(one, receiptWith(one, (bodies) => bodies.set('逐条判据结论', '- C10：只写另一个判据编号')));
  assert.ok(boundary.findings.some((finding) => finding.code === 'CRITERION_MISSING' && finding.field === 'C1'));
});

test('fenced H2-like text is ignored while a real extra H2 outside fences still fails', () => {
  const spec = baseSpec();
  const tickFence = String.fromCharCode(96).repeat(3);
  const fencedBody = [
    '夹具正文开始',
    tickFence + 'md',
    '## 伪标题甲',
    '## 未验证',
    tickFence,
    '~~~',
    '## 伪标题乙',
    '~~~',
    '夹具正文结束',
  ].join('\n');
  const fencedText = receiptWith(spec, (bodies) => bodies.set('验证证据', fencedBody));
  const fencedReport = checkReceiptText(spec, fencedText);
  assert.equal(fencedReport.ok, true, JSON.stringify(fencedReport.findings));
  const extraText = fencedText.replace('夹具正文结束', '## 真的额外标题\n\n夹具正文结束');
  const extraReport = checkReceiptText(spec, extraText);
  assert.equal(findOne(extraReport, 'SECTION_UNEXPECTED').section, '真的额外标题');
});

test('decision template: valid six-field entries and 无/无新增 controls pass', () => {
  const spec = baseSpec();
  const valid = receiptWith(spec, (bodies) => bodies.set('需要决定', decisionValid()));
  const report = checkReceiptText(spec, valid);
  assert.equal(report.ok, true, JSON.stringify(report.findings));
  const two = receiptWith(spec, (bodies) => bodies.set('需要决定', decisionValid() + '\n\n' + decisionValid().replace('是否接受该夹具方案？', '第二个问题？')));
  assert.equal(checkReceiptText(spec, two).ok, true);
  for (const control of ['无', '无新增', '无\n', '  无新增  ']) {
    const text = receiptWith(spec, (bodies) => bodies.set('需要决定', control));
    const result = checkReceiptText(spec, text);
    assert.equal(result.ok, true, control + ': ' + JSON.stringify(result.findings));
  }
});

test('decision template: same-line fields, missing fields, empty values and invalid enums report line numbers', () => {
  const spec = baseSpec();
  const sameLine = receiptWith(spec, (bodies) => bodies.set('需要决定', '- needs: lead - blocking: true'));
  const sameReport = checkReceiptText(spec, sameLine);
  const invalidNeeds = findOne(sameReport, 'DECISION_FIELD_INVALID', 'needs');
  assert.equal(invalidNeeds.line, lineOf(sameLine, '- needs: lead - blocking: true'));
  for (const field of ['blocking', 'question', 'options', 'recommendation', 'consequence']) {
    const missing = findOne(sameReport, 'DECISION_FIELD_MISSING', field);
    assert.equal(missing.line, lineOf(sameLine, '- needs: lead - blocking: true'));
  }

  const missingField = receiptWith(spec, (bodies) => bodies.set('需要决定', decisionValid().split('\n').filter((line) => !line.startsWith('- recommendation:')).join('\n')));
  const missingReport = checkReceiptText(spec, missingField);
  assert.equal(missingReport.findings.length, 1);
  const missing = findOne(missingReport, 'DECISION_FIELD_MISSING', 'recommendation');
  assert.equal(missing.line, lineOf(missingField, '- needs: lead'));

  const emptyValue = receiptWith(spec, (bodies) => bodies.set('需要决定', decisionValid().replace('- question: 是否接受该夹具方案？', '- question:   ')));
  const emptyReport = checkReceiptText(spec, emptyValue);
  assert.deepEqual(emptyReport.findings.map((finding) => finding.code), ['DECISION_FIELD_EMPTY']);
  const empty = findOne(emptyReport, 'DECISION_FIELD_EMPTY', 'question');
  assert.equal(empty.line, lineOf(emptyValue, '- question:'));

  const badEnum = receiptWith(spec, (bodies) => bodies.set('需要决定', decisionValid().replace('- needs: lead', '- needs: boss').replace('- blocking: false', '- blocking: yes')));
  const enumReport = checkReceiptText(spec, badEnum);
  assert.equal(findOne(enumReport, 'DECISION_FIELD_INVALID', 'needs').line, lineOf(badEnum, '- needs: boss'));
  assert.equal(findOne(enumReport, 'DECISION_FIELD_INVALID', 'blocking').line, lineOf(badEnum, '- blocking: yes'));
  assert.equal(enumReport.findings.length, 2);
  assert.equal(findOne(enumReport, 'DECISION_FIELD_INVALID', 'needs').message, 'needs must be user, lead or astra');

  const noNeeds = receiptWith(spec, (bodies) => bodies.set('需要决定', '- blocking: false\n- question: 无需求入口？\n- options: 是\n- recommendation: 是\n- consequence: 否'));
  const noNeedsReport = checkReceiptText(spec, noNeeds);
  assert.equal(findOne(noNeedsReport, 'DECISION_FIELD_MISSING', 'needs').line, lineOf(noNeeds, '- blocking: false'));
});

test('decision-format judgments agree with check-return CR-13 on structural samples and document its stricter blank-field check', () => {
  const spec = baseSpec();
  const samples = [
    decisionValid(),
    '无',
    '无新增',
    decisionValid().replace('- question: 是否接受该夹具方案？\n', ''),
    decisionValid().replace('- needs: lead', '- needs: manager'),
    decisionValid().replace('- blocking: false', '- blocking: yes'),
    '- needs: lead - blocking: true',
  ];
  for (const sample of samples) {
    const text = receiptWith(spec, (bodies) => bodies.set('需要决定', sample));
    const ours = checkReceiptText(spec, text).findings.filter((finding) => finding.code.startsWith('DECISION_'));
    const theirs = cr13Messages(text);
    assert.equal(ours.length === 0, theirs.length === 0, 'agreement on: ' + JSON.stringify(sample));
  }
  const missingQuestion = receiptWith(spec, (bodies) => bodies.set('需要决定', decisionValid().replace('- question: 是否接受该夹具方案？\n', '')));
  assert.ok(cr13Messages(missingQuestion).includes('missing field question in ## 需要决定'));

  // The helper enforces C3's non-empty single-line values: a blank value before the next
  // field is caught here even though CR-13's whitespace regex can span the newline. Keep
  // this difference explicit so a future attempt to reuse the rule sees the stricter check.
  const blank = receiptWith(spec, (bodies) => bodies.set('需要决定', decisionValid().replace('- question: 是否接受该夹具方案？', '- question:   ')));
  assert.ok(checkReceiptText(spec, blank).findings.some((finding) => finding.code === 'DECISION_FIELD_EMPTY' && finding.field === 'question'));
  assert.deepEqual(cr13Messages(blank), []);
});

test('discovery template: valid six-field records and repeated complete entries pass', () => {
  const spec = baseSpec();
  const valid = receiptWith(spec, (bodies) => bodies.set('本次发现', discoveryValid()));
  const report = checkReceiptText(spec, valid);
  assert.equal(report.ok, true, JSON.stringify(report.findings));
  assert.deepEqual(missingDiscoveryFields(discoveryValid()), []);
  const two = discoveryValid() + '\n\n' + discoveryValid('第二条结论。');
  const twoReport = checkReceiptText(spec, receiptWith(spec, (bodies) => bodies.set('本次发现', two)));
  assert.equal(twoReport.ok, true, JSON.stringify(twoReport.findings));
  assert.equal(isNoDiscoveryContent('无新增'), true);
  for (const control of ['无', '无新增', '无新增经验', '- 无新增']) {
    const text = receiptWith(spec, (bodies) => bodies.set('本次发现', control));
    const result = checkReceiptText(spec, text);
    assert.equal(result.ok, true, control + ': ' + JSON.stringify(result.findings));
  }
});

test('discovery template: missing or empty fields fail with lines; 暂无 is not a no-new declaration', () => {
  const spec = baseSpec();
  const oneMissing = discoveryValid().split('\n').filter((line) => !line.startsWith('- 证据:')).join('\n');
  const oneMissingReport = checkReceiptText(spec, receiptWith(spec, (bodies) => bodies.set('本次发现', oneMissing)));
  assert.equal(oneMissingReport.findings.length, 1);
  const missing = findOne(oneMissingReport, 'DISCOVERY_FIELD_MISSING', '证据');
  assert.equal(missing.line, lineOf(receiptWith(spec, (bodies) => bodies.set('本次发现', oneMissing)), '- 触发信号:'));

  const emptyValue = receiptWith(spec, (bodies) => bodies.set('本次发现', discoveryValid().replace('- 证据: tests/receipt-helper.test.ts 夹具', '- 证据:   ')));
  const emptyReport = checkReceiptText(spec, emptyValue);
  assert.deepEqual(emptyReport.findings.map((finding) => finding.code), ['DISCOVERY_FIELD_EMPTY']);
  assert.equal(findOne(emptyReport, 'DISCOVERY_FIELD_EMPTY', '证据').line, lineOf(emptyValue, '- 证据:'));
  assert.deepEqual(missingDiscoveryFields(discoveryValid().replace('- 证据: tests/receipt-helper.test.ts 夹具', '- 证据:   ')), ['证据']);

  const singleTrigger = '- 触发信号: 只有一个字段';
  const singleReport = checkReceiptText(spec, receiptWith(spec, (bodies) => bodies.set('本次发现', singleTrigger)));
  const fields = singleReport.findings.filter((finding) => finding.code === 'DISCOVERY_FIELD_MISSING').map((finding) => finding.field);
  assert.deepEqual(new Set(fields), new Set(missingDiscoveryFields(singleTrigger)));

  const noContent = receiptWith(spec, (bodies) => bodies.set('本次发现', '暂无'));
  const noContentReport = checkReceiptText(spec, noContent);
  const noContentFields = noContentReport.findings.filter((finding) => finding.code === 'DISCOVERY_FIELD_MISSING').map((finding) => finding.field);
  assert.deepEqual(new Set(noContentFields), new Set(LESSON_FIELDS));
  assert.equal(isNoDiscoveryContent('暂无'), false);

  const second = discoveryValid('第二条。').split('\n').filter((line) => !line.startsWith('- 适用范围:')).join('\n');
  const twoEntries = discoveryValid() + '\n\n' + second;
  const twoReport = checkReceiptText(spec, receiptWith(spec, (bodies) => bodies.set('本次发现', twoEntries)));
  const secondMissing = findOne(twoReport, 'DISCOVERY_FIELD_MISSING', '适用范围');
  assert.equal(secondMissing.line, lineOf(receiptWith(spec, (bodies) => bodies.set('本次发现', twoEntries)), '- 触发信号:', 2));
});

test('stdout check requires byte equality and reports the first offset and 1-based line for every difference', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const receiptText = validReceipt(spec);
  const receiptPath = join(dir, 'receipt.md');
  writeFileSync(receiptPath, receiptText);
  const receiptBytes = readFileSync(receiptPath);

  const samePath = join(dir, 'stdout-same.txt');
  writeFileSync(samePath, receiptBytes);
  const same = runTool(['check', '--task=' + task, '--receipt=' + receiptPath, '--stdout=' + samePath, '--json'], dir);
  assert.equal(same.status, 0, same.stdout + same.stderr);
  const sameReport = reportOf(same);
  assert.equal(sameReport.ok, true);
  assert.equal(sameReport.stdoutCompared, true);
  assert.deepEqual(sameReport.findings, []);

  const variants: Array<{ name: string; text: string }> = [
    { name: 'missing-final-newline', text: receiptText.slice(0, -1) },
    { name: 'extra-final-newline', text: receiptText + '\n' },
    { name: 'missing-inner-newline', text: receiptText.replace('\n\n## 未验证', '\n## 未验证') },
    { name: 'extra-space', text: receiptText.replace('夹具正文：机械预检结构与格式已填写。', '夹具正文：机械预检结构与格式已填写。 ') },
    { name: 'crlf-for-lf', text: receiptText.replace(/\n/g, '\r\n') },
  ];
  for (const variant of variants) {
    const stdoutPath = join(dir, 'stdout-' + variant.name + '.txt');
    writeFileSync(stdoutPath, Buffer.from(variant.text, 'utf8'));
    const actualBytes = readFileSync(stdoutPath);
    let expectedOffset = Math.min(receiptBytes.length, actualBytes.length);
    for (let i = 0; i < Math.min(receiptBytes.length, actualBytes.length); i++) {
      if (receiptBytes[i] !== actualBytes[i]) {
        expectedOffset = i;
        break;
      }
    }
    let expectedLine = 1;
    for (let i = 0; i < expectedOffset; i++) if (receiptBytes[i] === 10) expectedLine += 1;
    const result = runTool(['check', '--task=' + task, '--receipt=' + receiptPath, '--stdout=' + stdoutPath, '--json'], dir);
    assert.equal(result.status, 1, variant.name + ': ' + result.stdout + result.stderr);
    const report = reportOf(result);
    assert.equal(report.ok, false);
    assert.equal(report.stdoutCompared, true);
    assert.deepEqual(report.findings.map((finding) => finding.code), ['STDOUT_MISMATCH']);
    const mismatch = findOne(report, 'STDOUT_MISMATCH');
    assert.equal(mismatch.offset, expectedOffset);
    assert.equal(mismatch.line, expectedLine);
    assert.ok(mismatch.message.includes('byte offset ' + expectedOffset));
    assert.ok(mismatch.message.includes('line ' + expectedLine));
  }
});

test('without --stdout, check does not claim a stdout comparison', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const receiptPath = join(dir, 'receipt.md');
  writeFileSync(receiptPath, validReceipt(baseSpec()));
  writeFileSync(join(dir, 'unrelated-other-bytes.txt'), 'something else\n');
  const result = runTool(['check', '--task=' + task, '--receipt=' + receiptPath, '--json'], dir);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const report = reportOf(result);
  assert.equal(report.ok, true);
  assert.equal(report.stdoutCompared, false);
  assert.ok(!Object.hasOwn(report, 'stdoutBytes'));
});

test('scope note and help honestly state mechanical-preflight limits', () => {
  const spec = baseSpec();
  const report = checkReceiptText(spec, validReceipt(spec));
  assert.equal(report.scopeNote, RECEIPT_HELPER_SCOPE_NOTE);
  assert.match(report.scopeNote, /does not verify evidence truth or semantic sufficiency/);
  assert.match(report.scopeNote, /does not replace check-return or acceptance/);
  assert.match(report.scopeNote, /long script summary presented as full text/);
  const help = runTool(['--help'], ROOT);
  assert.equal(help.status, 0);
  assert.equal(help.stderr, '');
  assert.match(help.stdout, /does not verify whether/);
  assert.match(help.stdout, /does not replace check-return/);
  assert.match(help.stdout, /cannot detect semantic substitution/);
});

test('check is read-only and produces identical findings for repeated runs of the same defect', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const badText = receiptWith(spec, (bodies) => {
    bodies.set('需要决定', decisionValid().replace('- blocking: false', '- blocking: yes'));
    bodies.set('本次发现', discoveryValid().split('\n').filter((line) => !line.startsWith('- 证据:')).join('\n'));
  });
  const receiptPath = join(dir, 'bad.md');
  writeFileSync(receiptPath, badText);
  const snapshot = readFileSync(receiptPath);
  const before = readdirSync(dir).sort();
  const first = runTool(['check', '--task=' + task, '--receipt=' + receiptPath, '--json'], dir);
  const second = runTool(['check', '--task=' + task, '--receipt=' + receiptPath, '--json'], dir);
  assert.equal(first.status, 1);
  assert.equal(second.status, 1);
  assert.equal(first.stderr, '');
  assert.equal(first.stdout, second.stdout);
  assert.deepEqual(readFileSync(receiptPath), snapshot);
  assert.deepEqual(readdirSync(dir).sort(), before);
  const report = reportOf(first);
  assert.ok(report.findings.some((finding) => finding.code === 'DECISION_FIELD_INVALID' && finding.field === 'blocking'));
  assert.ok(report.findings.some((finding) => finding.code === 'DISCOVERY_FIELD_MISSING' && finding.field === '证据'));
});

test('CLI maps usage, input and IO errors to exit 2 without a stack trace', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const receiptPath = join(dir, 'receipt.md');
  writeFileSync(receiptPath, validReceipt(baseSpec()));
  const missingPath = join(dir, 'missing.json');
  const invalidJsonTask = join(dir, 'bad-task.json');
  writeFileSync(invalidJsonTask, '{not json');
  const invalidShapeTask = join(dir, 'bad-shape-task.json');
  writeFileSync(invalidShapeTask, JSON.stringify({ criteria: [], output_schema: { sections: [] } }));
  const invalidUtf8Receipt = join(dir, 'invalid-utf8.md');
  writeFileSync(invalidUtf8Receipt, Buffer.from([0xff, 0xfe, 0x80]));
  const outDirectory = join(dir, 'out-directory');
  mkdirSync(outDirectory);

  const plain = runTool([], dir);
  assert.equal(plain.status, 2);
  assert.ok(plain.stderr.includes('missing command'));
  assertNoStack(plain);

  const cases: Array<{ name: string; args: string[]; code: string }> = [
    { name: 'unknown-command', args: ['bogus', '--json'], code: 'USAGE_ERROR' },
    { name: 'skeleton-missing-task', args: ['skeleton', '--out=' + join(dir, 'no-task.md'), '--json'], code: 'USAGE_ERROR' },
    { name: 'skeleton-missing-out', args: ['skeleton', '--task=' + task, '--json'], code: 'USAGE_ERROR' },
    { name: 'skeleton-receipt-option', args: ['skeleton', '--task=' + task, '--out=' + join(dir, 'x.md'), '--receipt=' + receiptPath, '--json'], code: 'USAGE_ERROR' },
    { name: 'skeleton-unknown-option', args: ['skeleton', '--task=' + task, '--out=' + join(dir, 'x.md'), '--verbose', '--json'], code: 'USAGE_ERROR' },
    { name: 'skeleton-duplicate-task', args: ['skeleton', '--task=' + task, '--task=' + task, '--out=' + join(dir, 'x.md'), '--json'], code: 'USAGE_ERROR' },
    { name: 'check-missing-receipt', args: ['check', '--task=' + task, '--json'], code: 'USAGE_ERROR' },
    { name: 'check-force-option', args: ['check', '--task=' + task, '--receipt=' + receiptPath, '--force', '--json'], code: 'USAGE_ERROR' },
    { name: 'check-out-option', args: ['check', '--task=' + task, '--receipt=' + receiptPath, '--out=' + join(dir, 'y.md'), '--json'], code: 'USAGE_ERROR' },
    { name: 'task-missing', args: ['check', '--task=' + missingPath, '--receipt=' + receiptPath, '--json'], code: 'TASK_READ_ERROR' },
    { name: 'task-invalid-json', args: ['check', '--task=' + invalidJsonTask, '--receipt=' + receiptPath, '--json'], code: 'TASK_INVALID' },
    { name: 'task-invalid-shape', args: ['check', '--task=' + invalidShapeTask, '--receipt=' + receiptPath, '--json'], code: 'TASK_INVALID' },
    { name: 'receipt-missing', args: ['check', '--task=' + task, '--receipt=' + missingPath, '--json'], code: 'RECEIPT_READ_ERROR' },
    { name: 'receipt-invalid-utf8', args: ['check', '--task=' + task, '--receipt=' + invalidUtf8Receipt, '--json'], code: 'RECEIPT_INVALID' },
    { name: 'stdout-missing', args: ['check', '--task=' + task, '--receipt=' + receiptPath, '--stdout=' + missingPath, '--json'], code: 'STDOUT_READ_ERROR' },
    { name: 'output-is-directory', args: ['skeleton', '--task=' + task, '--out=' + outDirectory, '--json'], code: 'OUTPUT_WRITE_ERROR' },
    { name: 'output-parent-missing', args: ['skeleton', '--task=' + task, '--out=' + join(dir, 'no-parent', 'out.md'), '--json'], code: 'OUTPUT_WRITE_ERROR' },
  ];
  for (const item of cases) {
    const result = runTool(item.args, dir);
    assert.equal(result.status, 2, item.name + ': ' + result.stdout + result.stderr);
    assert.equal(errorCodeOf(result), item.code, item.name);
    assert.equal(parseCliJson(result).ok, false);
    assertNoStack(result);
  }
  assert.equal(existsSync(join(dir, 'no-parent')), false);
  assert.equal(readdirSync(outDirectory).length, 0);
  assert.ok(!readdirSync(dir).some((name) => name.includes('.tmp-')));
});

test('task spec parser rejects missing/empty/duplicate sections and criteria with typed errors', () => {
  const badTasks = [
    'not json',
    '{}',
    JSON.stringify({ criteria: [], output_schema: { sections: ['a'] } }),
    JSON.stringify({ criteria: [{ id: ' ' }], output_schema: { sections: ['a'] } }),
    JSON.stringify({ criteria: [{ id: 'C1' }], output_schema: { sections: [] } }),
    JSON.stringify({ criteria: [{ id: 'C1' }], output_schema: { sections: ['a', 'a'] } }),
    JSON.stringify({ criteria: [{ id: 'C1' }, { id: 'C1' }], output_schema: { sections: ['a'] } }),
    JSON.stringify({ criteria: [{ id: 'C1' }], output_schema: { sections: ['a', ' '] } }),
  ];
  for (const text of badTasks) {
    assert.throws(
      () => parseReceiptTaskSpec(text),
      (error: unknown) => error instanceof ReceiptHelperError && error.code === 'TASK_INVALID',
      text,
    );
  }
});

test('findFirstByteDifference reports EOF, differing bytes and 1-based lines without normalization', () => {
  const expected = Buffer.from('ab\ncd\n', 'utf8');
  assert.equal(findFirstByteDifference(expected, Buffer.from('ab\ncd\n', 'utf8')), null);
  const eof = findFirstByteDifference(expected, Buffer.from('ab\ncd', 'utf8'));
  assert.deepEqual(eof, { offset: 5, line: 2, expectedByte: 10, actualByte: null });
  const crlf = findFirstByteDifference(expected, Buffer.from('ab\r\ncd\n', 'utf8'));
  assert.deepEqual(crlf, { offset: 2, line: 1, expectedByte: 10, actualByte: 13 });
  const extra = findFirstByteDifference(expected, Buffer.concat([expected, Buffer.from('x')]));
  assert.deepEqual(extra, { offset: 6, line: 3, expectedByte: null, actualByte: 120 });
});

test('CLI reads back the stored compliant and non-compliant fixtures', () => {
  const validBytes = readFileSync(VALID_FIXTURE);
  const invalidBytes = readFileSync(INVALID_FIXTURE);
  const validResult = runTool(['check', '--task=' + TASK, '--receipt=' + VALID_FIXTURE, '--json'], ROOT);
  assert.equal(validResult.status, 0, validResult.stdout + validResult.stderr);
  const validReport = reportOf(validResult);
  assert.equal(validReport.ok, true);
  assert.deepEqual(validReport.findings, []);
  assert.equal(validReport.taskId, 'PF-RECEIPT-HELPER-01');

  const invalidResult = runTool(['check', '--task=' + TASK, '--receipt=' + INVALID_FIXTURE, '--json'], ROOT);
  assert.equal(invalidResult.status, 1);
  const invalidReport = reportOf(invalidResult);
  assert.equal(invalidReport.ok, false);
  const invalidFinding = findOne(invalidReport, 'DECISION_FIELD_INVALID', 'blocking');
  assert.equal(invalidFinding.line, lineOf(invalidBytes.toString('utf8'), '- blocking: yes'));
  assert.match(invalidFinding.message, /blocking must be true or false/);
  assert.deepEqual(readFileSync(VALID_FIXTURE), validBytes);
  assert.deepEqual(readFileSync(INVALID_FIXTURE), invalidBytes);

  assert.deepEqual(cr13Messages(validBytes.toString('utf8')), []);
  assert.ok(cr13Messages(invalidBytes.toString('utf8')).includes('blocking must be true or false'));
});
