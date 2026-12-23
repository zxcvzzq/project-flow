import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  buildReceiptSkeleton,
  findFirstByteDifference,
  parseReceiptTaskSpec,
  RECEIPT_HELPER_SCOPE_NOTE,
} from '../src/core/receipt-helper.ts';
import type { ReceiptTaskSpec } from '../src/core/receipt-helper.ts';

// Offline dual-entry parity tests for the thin product CLI adapter
// (src/commands/receipt.ts) against the accepted standalone tool
// (src/tools/receipt-helper.ts). Only Node built-ins and temporary files.

type JsonRecord = Record<string, any>;
interface CliResult { status: number; stdout: string; stderr: string; json: JsonRecord | null }

const TEST_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(TEST_DIR, '..');
const TOOL_PATH = join(ROOT, 'src/tools/receipt-helper.ts');
const MODULE_PATH = join(ROOT, 'src/commands/receipt.ts');

const TMP_ROOT = mkdtempSync(join(tmpdir(), 'pf-receipt-cli-test-'));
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
const DEFAULT_CRITERIA = ['C1', 'C2', 'C3'];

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

function writeTask(dir: string, sections: string[] = DEFAULT_SECTIONS, criteria: string[] = DEFAULT_CRITERIA): string {
  const path = join(dir, 'task.json');
  writeFileSync(path, makeTaskText(sections, criteria));
  return path;
}

function baseSpec(): ReceiptTaskSpec {
  return parseReceiptTaskSpec(makeTaskText());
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
    else if (title === '经验系统交付检查') bodies.set(title, '- 使用共享字段口径与正反用例。');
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

const RUNNER_FILE = join(tmpDir(), 'run-receipt.mjs');
writeFileSync(RUNNER_FILE, [
  'import { runReceipt, RECEIPT_USAGE } from ' + JSON.stringify(pathToFileURL(MODULE_PATH).href) + ';',
  "if (process.argv[2] === '__usage__') { process.stdout.write(RECEIPT_USAGE); }",
  'else { process.exitCode = runReceipt(process.argv.slice(2)); }',
].join('\n') + '\n');

function runNode(script: string, args: string[], cwd: string): CliResult {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let json: JsonRecord | null = null;
  try {
    const parsed: unknown = JSON.parse(result.stdout);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) json = parsed as JsonRecord;
  } catch { json = null; }
  return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr, json };
}

function runNew(args: string[], cwd: string = ROOT): CliResult {
  return runNode(RUNNER_FILE, args, cwd);
}

function runTool(args: string[], cwd: string = ROOT): CliResult {
  return runNode(TOOL_PATH, args, cwd);
}

function assertJsonLine(result: CliResult): JsonRecord {
  assert.ok(result.json !== null, 'stdout must be JSON (single line): ' + result.stdout.slice(0, 200));
  const lines = result.stdout.split('\n');
  assert.equal(lines.length, 2, 'stdout must be exactly one JSON line');
  assert.equal(lines[1], '');
  assert.equal(result.stderr, '');
  return result.json as JsonRecord;
}

function findingsOf(result: CliResult): JsonRecord[] {
  return Array.isArray(result.json?.findings) ? result.json.findings as JsonRecord[] : [];
}

function codesOf(result: CliResult): string[] {
  return findingsOf(result).map((finding) => String(finding.code));
}

function snapshotDir(dir: string): string[] {
  const rows: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const stat = statSync(full);
    rows.push(name + '|' + stat.size + '|' + stat.mtimeMs);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// C2: exports, help, JSON channel and argument errors.
// ---------------------------------------------------------------------------

test('C2: exports RECEIPT_USAGE and runReceipt; help forms exit 0 and usage states the exit-2 overwrite alignment', async () => {
  const mod = await import('../src/commands/receipt.ts');
  assert.equal(typeof mod.runReceipt, 'function');
  assert.equal(typeof mod.RECEIPT_USAGE, 'string');
  const usageText = mod.RECEIPT_USAGE;
  assert.match(usageText, /flow receipt skeleton/);
  assert.match(usageText, /flow receipt check/);
  assert.match(usageText, /OUTPUT_EXISTS/);
  assert.match(usageText, /flow brief/);
  assert.match(usageText, /flow role-view/);
  assert.match(usageText, /flow contract/);
  assert.match(usageText, /--force/);
  const usage = runNew(['__usage__']);
  assert.equal(usage.status, 0);
  assert.equal(usage.stdout, usageText);
  const helpForms = [['--help'], ['-h'], ['help'], ['skeleton', '--help'], ['skeleton', '-h'], ['check', '--help'], ['check', '-h'], ['skeleton', 'help']];
  for (const args of helpForms) {
    const r = runNew(args);
    assert.equal(r.status, 0, args.join(' '));
    assert.equal(r.stderr, '');
    assert.equal(r.stdout, usageText + '\n');
  }
});

test('C2: skeleton bytes equal the standalone tool and core output; JSON is one line with counts', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const outNew = join(dir, 'new.md');
  const outTool = join(dir, 'tool.md');
  const r = runNew(['skeleton', '--task=' + task, '--out=' + outNew, '--json'], dir);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const j = assertJsonLine(r);
  assert.equal(j.schemaVersion, 1);
  assert.equal(j.ok, true);
  assert.equal(j.command, 'receipt');
  assert.equal(j.subcommand, 'skeleton');
  assert.equal(j.out, outNew);
  assert.equal(j.replaced, false);
  assert.equal(j.sectionCount, spec.sections.length);
  assert.equal(j.criterionCount, spec.criteria.length);
  const t = runTool(['skeleton', '--task=' + task, '--out=' + outTool, '--json'], dir);
  assert.equal(t.status, 0, t.stderr || t.stdout);
  const newBytes = readFileSync(outNew);
  assert.deepEqual(newBytes, readFileSync(outTool));
  assert.equal(newBytes.toString('utf8'), buildReceiptSkeleton(spec));
  assert.ok(newBytes.toString('utf8').includes('待填'));
});

test('C2: skeleton supports human output and is deterministic across output paths', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const outA = join(dir, 'human-a.md');
  const outB = join(dir, 'human-b.md');
  const r = runNew(['skeleton', '--task=' + task, '--out=' + outA], dir);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.equal(r.stderr, '');
  assert.match(r.stdout, /receipt skeleton written:/);
  assert.equal(r.json, null);
  const b = runNew(['skeleton', '--task=' + task, '--out=' + outB], dir);
  assert.equal(b.status, 0, b.stderr || b.stdout);
  assert.deepEqual(readFileSync(outA), readFileSync(outB));
});

test('C2: existing --out without --force exits 2 OUTPUT_EXISTS, leaves the file untouched, and aligns with product CLI', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const out = join(dir, 'existing.md');
  writeFileSync(out, 'KEEP-ME\n');
  const r = runNew(['skeleton', '--task=' + task, '--out=' + out, '--json'], dir);
  assert.equal(r.status, 2);
  const j = assertJsonLine(r);
  assert.equal(j.ok, false);
  assert.equal(j.command, 'receipt');
  assert.equal(j.error.code, 'OUTPUT_EXISTS');
  assert.equal(j.error.path, out);
  assert.equal(readFileSync(out, 'utf8'), 'KEEP-ME\n');
  assert.deepEqual(readdirSync(dir).filter((name) => name.includes('.tmp-')), []);
  const human = runNew(['skeleton', '--task=' + task, '--out=' + out], dir);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.match(human.stderr, /OUTPUT_EXISTS/);
  assert.doesNotMatch(human.stderr, /^\s+at /m);
  assert.equal(readFileSync(out, 'utf8'), 'KEEP-ME\n');
  // The standalone tool's legacy overwrite conflict is exit 1; the frozen product
  // contract deliberately maps it to exit 2 (same as flow brief / role-view / contract).
  const t = runTool(['skeleton', '--task=' + task, '--out=' + out, '--json'], dir);
  assert.equal(t.status, 1);
  assert.equal(readFileSync(out, 'utf8'), 'KEEP-ME\n');
});

test('C2: skeleton --force atomically replaces an existing file, reports replaced=true and leaves no temp file', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const out = join(dir, 'replace.md');
  writeFileSync(out, 'OLD\n');
  const r = runNew(['skeleton', '--task=' + task, '--out=' + out, '--force', '--json'], dir);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const j = assertJsonLine(r);
  assert.equal(j.replaced, true);
  assert.equal(readFileSync(out, 'utf8'), buildReceiptSkeleton(baseSpec()));
  assert.deepEqual(readdirSync(dir).filter((name) => name.includes('.tmp-')), []);
});

test('C2: skeleton with a bad task package, non-UTF-8 task or missing task exits 2 with an error envelope', () => {
  const dir = tmpDir();
  const badJson = join(dir, 'bad.json');
  writeFileSync(badJson, '{ not json');
  const badUtf8 = join(dir, 'bad-utf8.json');
  writeFileSync(badUtf8, Buffer.from([0xff, 0xfe, 0x80]));
  const noCriteria = join(dir, 'no-criteria.json');
  writeFileSync(noCriteria, JSON.stringify({ id: 'x', criteria: [], output_schema: { sections: DEFAULT_SECTIONS } }));
  const out = join(dir, 'never.md');
  const cases: Array<{ label: string; task: string; expected: string }> = [
    { label: 'bad json', task: badJson, expected: 'TASK_INVALID' },
    { label: 'bad utf8', task: badUtf8, expected: 'TASK_INVALID' },
    { label: 'empty criteria', task: noCriteria, expected: 'TASK_INVALID' },
    { label: 'missing file', task: join(dir, 'missing.json'), expected: 'TASK_READ_ERROR' },
  ];
  for (const c of cases) {
    const r = runNew(['skeleton', '--task=' + c.task, '--out=' + out, '--json'], dir);
    assert.equal(r.status, 2, c.label);
    const j = assertJsonLine(r);
    assert.equal(j.ok, false, c.label);
    assert.equal(j.command, 'receipt', c.label);
    assert.equal(j.error.code, c.expected, c.label);
    assert.equal(typeof j.error.message, 'string', c.label);
  }
  assert.equal(existsSync(out), false);
});

test('C2: usage errors exit 2 with a single-line JSON envelope (stderr empty) or a human hint', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const cases: string[][] = [
    ['--json'],
    ['unknown', '--json'],
    ['skeleton', '--json'],
    ['skeleton', '--task=' + task, '--json'],
    ['skeleton', '--task=' + task, '--out=' + join(dir, 'x.md'), '--receipt=y', '--json'],
    ['check', '--task=' + task, '--receipt=' + join(dir, 'r.md'), '--force', '--json'],
    ['check', '--task=' + task, '--receipt=' + join(dir, 'r.md'), '--bogus=1', '--json'],
    ['skeleton', '--task=', '--out=' + join(dir, 'x.md'), '--json'],
  ];
  for (const args of cases) {
    const r = runNew(args, dir);
    assert.equal(r.status, 2, args.join(' '));
    const j = assertJsonLine(r);
    assert.equal(j.ok, false);
    assert.equal(j.command, 'receipt');
    assert.equal(j.error.code, 'USAGE_ERROR');
  }
  const human = runNew(['unknown'], dir);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.match(human.stderr, /receipt:/);
  assert.doesNotMatch(human.stderr, /^\s+at /m);
});

// ---------------------------------------------------------------------------
// C3: check parity with the standalone tool and the accepted core report.
// ---------------------------------------------------------------------------

test('C2: check passes a compliant receipt, preserves scopeNote and matches the tool findings', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, validReceipt(spec));
  const r = runNew(['check', '--task=' + task, '--receipt=' + receipt, '--json'], dir);
  assert.equal(r.status, 0, r.stderr || r.stdout);
  const j = assertJsonLine(r);
  assert.equal(j.schemaVersion, 1);
  assert.equal(j.ok, true);
  assert.equal(j.command, 'receipt');
  assert.equal(j.subcommand, 'check');
  assert.equal(j.kind, 'preflight');
  assert.equal(j.taskId, 'T-HELPER-FIXTURE');
  assert.deepEqual(j.findings, []);
  assert.equal(j.scopeNote, RECEIPT_HELPER_SCOPE_NOTE);
  assert.equal(j.stdoutCompared, false);
  const t = runTool(['check', '--task=' + task, '--receipt=' + receipt, '--json'], dir);
  assert.equal(t.status, 0);
  assert.deepEqual(codesOf(r), codesOf(t));
  const human = runNew(['check', '--task=' + task, '--receipt=' + receipt], dir);
  assert.equal(human.status, 0);
  assert.equal(human.stderr, '');
  assert.match(human.stdout, /no findings/);
  assert.ok(human.stdout.includes(RECEIPT_HELPER_SCOPE_NOTE));
});

test('C2: check reports placeholder findings for the unfilled skeleton exactly like the tool', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const skeleton = join(dir, 'skeleton.md');
  assert.equal(runNew(['skeleton', '--task=' + task, '--out=' + skeleton, '--json'], dir).status, 0);
  const r = runNew(['check', '--task=' + task, '--receipt=' + skeleton, '--json'], dir);
  const t = runTool(['check', '--task=' + task, '--receipt=' + skeleton, '--json'], dir);
  assert.equal(r.status, 1);
  assert.equal(t.status, 1);
  const j = assertJsonLine(r);
  assert.equal(j.ok, false);
  assert.equal(j.scopeNote, RECEIPT_HELPER_SCOPE_NOTE);
  assert.deepEqual(codesOf(r), codesOf(t));
  assert.ok(codesOf(r).includes('PLACEHOLDER_REMAINS'));
  assert.ok(findingsOf(r).every((finding) => typeof finding.line === 'number' && finding.line >= 1));
});

test('C2: check parity on a missing section, wrong section order and an empty section', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const missingOrder = spec.sections.filter((title) => title !== '未验证');
  const missing = renderReceipt(frontMatterLines(), spec, bodiesFor(spec), missingOrder);
  const swapped = [...spec.sections];
  [swapped[5], swapped[6]] = [swapped[6], swapped[5]];
  const outOfOrder = renderReceipt(frontMatterLines(), spec, bodiesFor(spec), swapped);
  const emptyBodies = bodiesFor(spec);
  emptyBodies.set('自决记录', '');
  const empty = renderReceipt(frontMatterLines(), spec, emptyBodies);
  const cases: Array<{ label: string; text: string; expected: string }> = [
    { label: 'missing section', text: missing, expected: 'SECTION_MISSING' },
    { label: 'wrong order', text: outOfOrder, expected: 'SECTION_ORDER' },
    { label: 'empty section', text: empty, expected: 'SECTION_EMPTY' },
  ];
  for (const c of cases) {
    const file = join(dir, c.label.replace(/ /g, '-') + '.md');
    writeFileSync(file, c.text);
    const r = runNew(['check', '--task=' + task, '--receipt=' + file, '--json'], dir);
    const t = runTool(['check', '--task=' + task, '--receipt=' + file, '--json'], dir);
    assert.equal(r.status, 1, c.label);
    assert.equal(t.status, 1, c.label);
    assert.deepEqual(codesOf(r), codesOf(t), c.label);
    assert.ok(codesOf(r).includes(c.expected), c.label + ': ' + JSON.stringify(codesOf(r)));
  }
});

test('C2: check parity on bad front matter fields (missing field, empty owner, wrong doc_type)', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const variants: Array<{ label: string; front: string[]; expected: string }> = [
    { label: 'missing verified field', front: frontMatterLines().filter((line) => !line.startsWith('verified_against:')), expected: 'FRONT_MATTER_FIELD_MISSING' },
    { label: 'empty owner', front: frontMatterLines().map((line) => line.startsWith('owner:') ? 'owner:' : line), expected: 'FRONT_MATTER_FIELD_EMPTY' },
    { label: 'wrong doc_type', front: frontMatterLines().map((line) => line.startsWith('doc_type:') ? 'doc_type: task' : line), expected: 'FRONT_MATTER_DOC_TYPE_INVALID' },
  ];
  for (const v of variants) {
    const file = join(dir, v.label.replace(/ /g, '-') + '.md');
    writeFileSync(file, renderReceipt(v.front, spec, bodiesFor(spec)));
    const r = runNew(['check', '--task=' + task, '--receipt=' + file, '--json'], dir);
    const t = runTool(['check', '--task=' + task, '--receipt=' + file, '--json'], dir);
    assert.equal(r.status, 1, v.label);
    assert.deepEqual(codesOf(r), codesOf(t), v.label);
    assert.ok(codesOf(r).includes(v.expected), v.label + ': ' + JSON.stringify(codesOf(r)));
  }
});

test('C2: check --stdout parity: exact bytes pass, a trailing-newline difference yields STDOUT_MISMATCH with offset and line', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const text = validReceipt(spec);
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, text);
  const stdoutSame = join(dir, 'stdout-same.txt');
  writeFileSync(stdoutSame, text);
  const good = runNew(['check', '--task=' + task, '--receipt=' + receipt, '--stdout=' + stdoutSame, '--json'], dir);
  assert.equal(good.status, 0, good.stderr || good.stdout);
  const gj = assertJsonLine(good);
  assert.equal(gj.stdoutCompared, true);
  assert.equal(gj.ok, true);
  const shortBytes = Buffer.from(text, 'utf8').subarray(0, Buffer.byteLength(text) - 1);
  const stdoutShort = join(dir, 'stdout-short.txt');
  writeFileSync(stdoutShort, shortBytes);
  const expected = findFirstByteDifference(Buffer.from(text, 'utf8'), shortBytes);
  assert.ok(expected !== null);
  const r = runNew(['check', '--task=' + task, '--receipt=' + receipt, '--stdout=' + stdoutShort, '--json'], dir);
  const t = runTool(['check', '--task=' + task, '--receipt=' + receipt, '--stdout=' + stdoutShort, '--json'], dir);
  assert.equal(r.status, 1);
  assert.equal(t.status, 1);
  assert.deepEqual(codesOf(r), codesOf(t));
  assert.deepEqual(codesOf(r), ['STDOUT_MISMATCH']);
  const finding = findingsOf(r)[0] as JsonRecord;
  assert.equal(finding.offset, expected.offset);
  assert.equal(finding.offset, Buffer.byteLength(text) - 1);
  assert.equal(finding.line, expected.line);
  assert.ok(typeof finding.line === 'number' && finding.line >= 1);
  const tj = JSON.parse(t.stdout) as JsonRecord;
  assert.equal(finding.offset, (tj.findings as JsonRecord[])[0].offset);
  assert.equal(finding.line, (tj.findings as JsonRecord[])[0].line);
});

test('C2: check is read-only in passing and finding cases (directory snapshot unchanged)', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const receipt = join(dir, 'receipt.md');
  writeFileSync(receipt, validReceipt(spec));
  const before = snapshotDir(dir);
  assert.equal(runNew(['check', '--task=' + task, '--receipt=' + receipt, '--json'], dir).status, 0);
  assert.deepEqual(snapshotDir(dir), before);
  writeFileSync(receipt, validReceipt(spec).replace('## 未验证\n\n- 夹具不验证真实模型、网络或外部环境。\n\n', ''));
  const beforeFinding = snapshotDir(dir);
  assert.equal(runNew(['check', '--task=' + task, '--receipt=' + receipt, '--json'], dir).status, 1);
  assert.deepEqual(snapshotDir(dir), beforeFinding);
});

test('C2: check input errors (bad task, non-UTF-8 receipt, missing receipt/stdout) exit 2 with empty stderr', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const goodReceipt = join(dir, 'receipt.md');
  writeFileSync(goodReceipt, validReceipt(spec));
  const badUtf8Receipt = join(dir, 'bad-receipt.md');
  writeFileSync(badUtf8Receipt, Buffer.from([0xff, 0xfe, 0x80]));
  const badTask = join(dir, 'bad-task.json');
  writeFileSync(badTask, '{ not json');
  const cases: Array<{ label: string; args: string[]; expected: string }> = [
    { label: 'missing task', args: ['--task=' + join(dir, 'nope.json'), '--receipt=' + goodReceipt], expected: 'TASK_READ_ERROR' },
    { label: 'bad task json', args: ['--task=' + badTask, '--receipt=' + goodReceipt], expected: 'TASK_INVALID' },
    { label: 'missing receipt', args: ['--task=' + task, '--receipt=' + join(dir, 'nope.md')], expected: 'RECEIPT_READ_ERROR' },
    { label: 'non utf8 receipt', args: ['--task=' + task, '--receipt=' + badUtf8Receipt], expected: 'RECEIPT_INVALID' },
    { label: 'missing stdout', args: ['--task=' + task, '--receipt=' + goodReceipt, '--stdout=' + join(dir, 'nope.txt')], expected: 'STDOUT_READ_ERROR' },
  ];
  for (const c of cases) {
    const r = runNew(['check', ...c.args, '--json'], dir);
    assert.equal(r.status, 2, c.label + ': ' + r.stdout.slice(0, 200));
    const j = assertJsonLine(r);
    assert.equal(j.ok, false, c.label);
    assert.equal(j.command, 'receipt', c.label);
    assert.equal(j.error.code, c.expected, c.label);
    assert.equal(typeof j.error.message, 'string', c.label);
  }
  const human = runNew(['check', '--task=' + task, '--receipt=' + join(dir, 'nope.md')], dir);
  assert.equal(human.status, 2);
  assert.equal(human.stdout, '');
  assert.match(human.stderr, /receipt:/);
  assert.doesNotMatch(human.stderr, /^\s+at /m);
});

test('C2: check parity when a criterion is missing from ## 逐条判据结论', () => {
  const dir = tmpDir();
  const task = writeTask(dir);
  const spec = baseSpec();
  const bodies = bodiesFor(spec);
  bodies.set('逐条判据结论', '- C1：已填写夹具结论。\n- C2：已填写夹具结论。');
  const file = join(dir, 'missing-criterion.md');
  writeFileSync(file, renderReceipt(frontMatterLines(), spec, bodies));
  const r = runNew(['check', '--task=' + task, '--receipt=' + file, '--json'], dir);
  const t = runTool(['check', '--task=' + task, '--receipt=' + file, '--json'], dir);
  assert.equal(r.status, 1);
  assert.equal(t.status, 1);
  assert.deepEqual(codesOf(r), codesOf(t));
  assert.ok(codesOf(r).includes('CRITERION_MISSING'));
  assert.ok(codesOf(r).includes('CRITERION_MISSING'));
  const finding = findingsOf(r).find((item) => item.code === 'CRITERION_MISSING');
  assert.equal(finding?.field, 'C3');
});
