import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FROZEN_R2_MATRIX_PATH = join(ROOT, 'docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs');
const SLICE_TEMPLATE_PATH = 'docs/engineering/templates/行为切片.md';
const REPAIR_TEMPLATE_PATH = 'docs/engineering/templates/退修复验.md';

/** Legacy historical-r2 handling is restricted to the frozen R2 matrix replay entry point. */
function isFrozenHistoricalReplay(): boolean {
  const stack = new Error().stack ?? '';
  const argv1 = process.argv[1] ?? '';
  return stack.includes(FROZEN_R2_MATRIX_PATH) || argv1 === FROZEN_R2_MATRIX_PATH;
}
const SLICE_TEMPLATE = readFileSync(join(ROOT, SLICE_TEMPLATE_PATH), 'utf8');
const REPAIR_TEMPLATE = readFileSync(join(ROOT, REPAIR_TEMPLATE_PATH), 'utf8');

function render(template: string, values: Record<string, string>): string {
  let out = template;
  for (const [key, value] of Object.entries(values)) {
    out = out.split(`{{${key}}}`).join(value);
  }
  const leftover = [...out.matchAll(/\{\{([^}]+)\}\}/g)].map((match) => match[1]);
  assert.deepEqual(leftover, [], `unfilled template placeholders: ${leftover.join(', ')}`);
  return out;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function field(doc: string, label: string): string | undefined {
  const match = new RegExp(`^- ${escapeRegExp(label)}：(.*)$`, 'm').exec(doc);
  return match?.[1]?.trim();
}

function requiredField(doc: string, label: string, errors: string[], where = ''): string {
  const value = field(doc, label);
  if (value === undefined || value === '') {
    errors.push(`缺少字段${where === '' ? '' : `（${where}）`}：${label}`);
    return '';
  }
  return value;
}

function section(doc: string, heading: string, nextHeading: string): string {
  const start = doc.indexOf(heading);
  if (start < 0) return '';
  if (nextHeading === '') return doc.slice(start);
  const end = doc.indexOf(nextHeading, start + heading.length);
  return end < 0 ? doc.slice(start) : doc.slice(start, end);
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function rowsAfterHeader(block: string, headerPrefix: string): string[][] | undefined {
  const lines = block.split('\n');
  const headerIndex = lines.findIndex((line) => line.trim().startsWith(headerPrefix));
  if (headerIndex < 0) return undefined;
  const rows: string[][] = [];
  for (let index = headerIndex + 2; index < lines.length; index += 1) {
    const line = lines[index]?.trim() ?? '';
    if (!line.startsWith('|')) break;
    rows.push(splitRow(line));
  }
  return rows;
}

function backtickPaths(value: string): string[] {
  return [...value.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? '').filter(Boolean);
}

function safeRepoPath(path: string): boolean {
  if (path === '' || path.startsWith('/') || path.includes('\\') || path.includes('\0')) return false;
  return !path.split('/').some((segment) => segment === '..' || segment === '.');
}

function pathAllowed(path: string, allowed: string[]): boolean {
  return allowed.some((entry) => {
    if (entry === path) return true;
    if (entry.endsWith('/**')) return path.startsWith(entry.slice(0, -2));
    if (entry.endsWith('/*')) {
      const prefix = entry.slice(0, -1);
      if (!path.startsWith(prefix)) return false;
      return !path.slice(prefix.length).includes('/');
    }
    return false;
  });
}

function sha256File(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function git(repo: string, args: string[]): { status: number; stdout: string; stderr: string } {
  const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' });
  return { status: result.status ?? 1, stdout: result.stdout, stderr: result.stderr };
}

// ---------------------------------------------------------------------------
// F01: actual Markdown clause semantic checks (positive + adverse mutations)
// ---------------------------------------------------------------------------

function checkSliceTemplateText(text: string): string[] {
  const errors: string[] = [];
  for (const heading of [
    '## 1. 可观察行为',
    '## 2. 范围与依赖',
    '## 3. 临界区与单写者',
    '## 4. 可并行只读查询（可选）',
    '## 5. 验收与证据',
    '## 6. 隔离与交付边界',
  ]) {
    if (!text.includes(heading)) errors.push(`模板缺少章节：${heading}`);
  }
  for (const item of ['切片 ID', '允许路径', '包级依赖', '临界区 ID', '唯一写者', '执行方式', '依赖切片', '查询 ID', '只读保证']) {
    if (!text.includes(item)) errors.push(`模板缺少字段：${item}`);
  }
  const clauses: Array<[string, RegExp, string]> = [
    ['single-writer', /同一临界区[^\n]*不得分给两个写者/, '同一临界区不得分给两个写者'],
    ['serial-order', /按依赖顺序排列（被依赖者先）/, '同一临界区按依赖顺序排列（被依赖者先）'],
    ['readonly-no-shared', /只读查询不得与写者的可变状态或临界区共享/, '只读查询不得与写者的可变状态或临界区共享'],
    ['readonly-guarantee', /不共享写者的可变状态/, '只读保证必须声明不共享写者的可变状态'],
    ['parallel-write', /拒绝 `并行写`/, '拒绝并行写'],
    ['deps-frozen', /依赖必须指向已存在或已冻结的切片\/任务/, '依赖必须指向已存在或已冻结的切片/任务'],
    ['deps-no-future', /禁止填写未来、未创建或未冻结的依赖/, '禁止未来/未冻结依赖'],
    ['deps-acyclic', /依赖必须可解析且不得成环/, '依赖不得成环'],
    ['no-refactor', /不得顺手重构/, '不得顺手重构'],
    ['query-frozen', /第 4 节查询必须对应已冻结的 `并行只读` 切片/, '只读查询必须对应已冻结只读切片'],
    ['query-cs-match', /`不触碰的临界区` 必须等于所并行写者的临界区/, '查询不触碰临界区必须匹配写者临界区'],
    ['external-frozen', /外部已冻结前置依赖视为已满足且不纳入本地环图/, '外部冻结前置依赖视为已满足且不入本地环图'],
    ['query-defer', /若只读查询依赖批内写者（直接或传递），必须延后执行，不得列为可并行查询/, '依赖批内写者的查询必须延后'],
  ];
  for (const [key, pattern, description] of clauses) {
    if (!pattern.test(text)) errors.push(`模板条款语义缺失或反转（${key}）：${description}`);
  }
  const sliceSection4 = section(text, '## 4. 可并行只读查询', '## 5.');
  if (!/只读查询不得与写者的可变状态或临界区共享/.test(sliceSection4)) {
    errors.push('模板条款语义缺失或反转（readonly-no-shared-section4）：第 4 节操作规则必须禁止只读查询共享写者可变状态或临界区');
  }
  if (!/不得写入任何路径/.test(sliceSection4)) {
    errors.push('模板条款语义缺失或反转（readonly-no-write-section4）：第 4 节操作规则必须禁止写入路径');
  }
  return errors;
}

function stripQuotedAndRetired(text: string, preserveInlineCode = false): string {
  let out = text;
  out = out.replace(/<!--[\s\S]*?-->/g, ' ');
  const quotePatterns = [
    /“[^”\n]*”/g,
    /「[^」\n]*」/g,
    /『[^』\n]*』/g,
    /"[^"\n]*"/g,
    /'[^'\n]*'/g,
    /‘[^’\n]*’/g,
  ];
  for (const pattern of quotePatterns) out = out.replace(pattern, ' ');
  out = out.replace(
    /[（(][^（）()\n]*(?:已废止|已废弃|废止|历史引文|旧要求|原要求|示例|例如)[^（）()\n]*[）)]/g,
    ' ',
  );
  out = out.replace(/[^。；;\n]*(?:已废止|已废弃|历史引文|旧要求|原要求|旧版示例)[^。；;\n]*/g, ' ');
  return preserveInlineCode ? out : out.replace(/\x60[^\x60\n]*\x60/g, ' ');
}

function extractCurrentRepairHardRules(text: string): {
  rules: Map<number, string>;
  rawRules: Map<number, string>;
  errors: string[];
  cleanSection: string;
} {
  const errors: string[] = [];
  const lines = text.replace(/<!--[\s\S]*?(?:-->|$)/g, ' ').split('\n');
  let fence: string | undefined;
  let sectionStart = -1;
  let sectionEnd = lines.length;
  const sectionHeading = '## 4. 复验边界与结论';
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const fenceMatch = /^\s*(```+|~~~+)/.exec(line);
    if (fenceMatch !== null) {
      if (fence === undefined) fence = fenceMatch[1]?.[0];
      else fence = undefined;
      continue;
    }
    if (fence !== undefined) continue;
    if (/^\s*>/.test(line)) continue;
    if (sectionStart < 0) {
      if (line.trim() === sectionHeading) sectionStart = index;
    } else if (/^##\s+/.test(line)) {
      sectionEnd = index;
      break;
    }
  }
  if (sectionStart < 0) {
    errors.push('模板缺少当前复验边界小节：## 4. 复验边界与结论');
    return { rules: new Map(), rawRules: new Map(), errors, cleanSection: '' };
  }

  fence = undefined;
  const cleanLines: string[] = [];
  for (let index = sectionStart + 1; index < sectionEnd; index += 1) {
    const line = lines[index] ?? '';
    const fenceMatch = /^\s*(```+|~~~+)/.exec(line);
    if (fenceMatch !== null) {
      if (fence === undefined) fence = fenceMatch[1]?.[0];
      else fence = undefined;
      continue;
    }
    if (fence !== undefined) continue;
    if (/^\s*>/.test(line)) continue;
    if (/^\s*<!--/.test(line)) continue;
    cleanLines.push(line);
  }
  const cleanSection = cleanLines.join('\n');
  const headingIndices: number[] = [];
  cleanLines.forEach((line, index) => {
    if (line.trim() === '硬约束（违反任一条即退回）：') headingIndices.push(index);
  });
  if (headingIndices.length === 0) errors.push('第 4 节缺少当前硬约束标题：硬约束（违反任一条即退回）：');
  if (headingIndices.length > 1) errors.push('第 4 节当前硬约束标题重复');
  if (headingIndices.length === 0) return { rules: new Map(), rawRules: new Map(), errors, cleanSection };

  const headingIndex = headingIndices[0] ?? -1;
  const rawRules: Array<{ number: number; text: string }> = [];
  for (let index = headingIndex + 1; index < cleanLines.length; index += 1) {
    const line = cleanLines[index] ?? '';
    const match = /^(\d+)\.\s+(.*)$/.exec(line);
    if (match === null) {
      if (rawRules.length === 0) {
        if (line.trim() === '') continue;
        break;
      }
      break;
    }
    rawRules.push({ number: Number(match[1]), text: match[2] ?? '' });
  }
  if (rawRules.length === 0) errors.push('第 4 节当前硬约束下没有编号规则');

  const counts = new Map<number, number>();
  for (const rule of rawRules) counts.set(rule.number, (counts.get(rule.number) ?? 0) + 1);
  const rules = new Map<number, string>();
  const rawRuleMap = new Map<number, string>();
  for (const rule of rawRules) {
    if ((counts.get(rule.number) ?? 0) > 1) {
      errors.push(`第 4 节当前硬约束编号重复：${rule.number}`);
      continue;
    }
    rules.set(rule.number, stripQuotedAndRetired(rule.text));
    rawRuleMap.set(rule.number, stripQuotedAndRetired(rule.text, true));
  }
  return { rules, rawRules: rawRuleMap, errors, cleanSection };
}

// An explicitly typed field/key is a business operand even if its name is
// identical to a format. Without an explicit format slot, only the exact
// format literals used by this template and its contradictory controls count.
const UNQUALIFIED_FORMAT_LITERALS = new Set(['new-format', 'historical-r2', 'draft-format']);

function isFormatDeclaration(clause: string): boolean {
  const prose = clause.replace(/(\x60+)(?!\x60)[\s\S]*?\1(?!\x60)/gu, (span) => ' '.repeat(span.length));
  const subjects = /新(?:增|提交的)?声明|(?:复验证据|证据)格式/gu;
  for (const subject of prose.matchAll(subjects)) {
    let rest = clause.slice(subject.index + subject[0].length);
    const property = /^\s*(?:的|所用)?\s*(?:复验证据|证据)?格式/u.exec(rest);
    if (property !== null) rest = rest.slice(property[0].length);
    const formatSubject = subject[0].endsWith('格式') || property !== null;
    const verbSelector = /^\s*[,，:：]?\s*(?:只允许|仅允许|只接受|仅接受|必须|务必|只能|仅能|只可|仅可|应当|应|须|需|不得|统一)?\s*(?:使用|采用|选用|选择|指定|接受|支持|改用|切换为|切换到|设置为|设为|定为|写成|绑定为|遵循|适用|取值为|按照|按|为|是|以|用)/u.exec(rest);
    // An exclusive selection modal can directly introduce a value only when
    // the subject is already an explicit format property. Else keep requiring
    // a verb, so ordinary business identifiers do not turn into format rules.
    const modalSelector = verbSelector === null && formatSubject
      ? /^\s*[,，:：]?\s*(?:只允许|仅允许|只接受|仅接受|只能|仅能|只可|仅可)/u.exec(rest)
      : null;
    const selector = verbSelector ?? modalSelector;
    if (selector === null && !formatSubject) continue;
    if (selector !== null) rest = rest.slice(selector[0].length);
    const formatPrefix = /^\s*(?:复验证据|证据)?格式\s*[:：]?/u.exec(rest);
    if (formatPrefix !== null) rest = rest.slice(formatPrefix[0].length);

    // The identifier is the next operand, not a later mention in the clause.
    const operand = /^\s*(?:\x60([A-Za-z][A-Za-z0-9_-]*)\x60|([A-Za-z][A-Za-z0-9_-]*))(?![A-Za-z0-9_-])/u.exec(rest);
    if (operand === null) continue;
    const value = (operand[1] ?? operand[2] ?? '').toLowerCase();
    const qualifier = rest.slice(operand[0].length);
    if (/^\s*(?:[（(]\s*)?(?:格式(?:设置)?字段|字段|键名|数据键|键|列名|列|属性|参数|标识符|标识|名称|编号|标记)/u.test(qualifier)) continue;
    const formatSuffix = /^\s*(?:[（(]\s*)?(?:复验证据|证据)?格式/u.test(qualifier);
    if (formatSubject || formatPrefix !== null || formatSuffix || UNQUALIFIED_FORMAT_LITERALS.has(value)) return true;
  }
  return false;
}

// Read a single standalone format declaration in the operative portion of rule 2.
// Mask inline code when locating prose boundaries, preserving positions in the source:
// a field value containing "示例：" is data, not the start of an example.
function hasOperativeFormatDeclaration(rule: string): boolean {
  const prose = rule.replace(/(\x60+)(?!\x60)[\s\S]*?\1(?!\x60)/gu, (span) => '\0'.repeat(span.length));
  const example = /(?:^|[。！？；，.!?;,])\s*(\*{1,3}|_{1,3})?(?:示例|例如|举例|例子)\1\s*[:：﹕,，、]/u.exec(prose);
  const operative = example === null ? rule : rule.slice(0, example.index);
  // Split at real prose sentence boundaries, not punctuation in Markdown code spans.
  const operativeProse = prose.slice(0, operative.length);
  const clauses: string[] = [];
  let start = 0;
  for (const boundary of operativeProse.matchAll(/[。！？；.!?;]/gu)) {
    clauses.push(operative.slice(start, boundary.index).trim());
    start = boundary.index + 1;
  }
  clauses.push(operative.slice(start).trim());
  const declarations = clauses.filter(isFormatDeclaration);
  return declarations.length === 1 &&
    /^\x60historical-r2\x60\s*仅用于冻结旧矩阵重放，新声明必须使用\s*\x60new-format\x60$/u.test(declarations[0] ?? '');
}

function checkRepairTemplateText(text: string): string[] {
  const errors: string[] = [];
  const extracted = extractCurrentRepairHardRules(text);
  errors.push(...extracted.errors);
  for (const heading of [
    '## 0. 批次与基线',
    '## 1. Finding 清单',
    '## 2. 逐 finding 修复与复验',
    '## 3. 未执行影响面与未验证',
    '## 4. 复验边界与结论',
  ]) {
    if (!text.includes(heading)) errors.push(`模板缺少章节：${heading}`);
  }
  for (const item of [
    '修复前引用（before）',
    '修复后引用（after）',
    '修复前原件',
    '修复后原件',
    '修复前原件 SHA-256',
    '修复后原件 SHA-256',
    '本 finding 允许变更行',
    '本 finding 变更见证（JSON）',
    '实际 diff 摘录（只含本 finding 变更）',
    '修复前验证',
    '修复后验证',
    '复验证据格式',
    '本 finding 精确检查（check）',
    '修复前执行记录（JSON）',
    '修复后执行记录（JSON）',
    '逐 finding 独立复验步骤（Sol 从前后提交重跑）',
    '影响面回归',
    '影响面执行记录（JSON）',
    '证据原件',
    '残余影响',
    '未执行影响面清单',
    '待验条件',
    '未验证',
  ]) {
    if (!text.includes(item)) errors.push(`模板缺少字段：${item}`);
  }

  const clauses: Array<{ key: string; rule: number; pattern: RegExp; description: string }> = [
    { key: 'identical-originals', rule: 1, pattern: /before 与 after 的提交、引用和原件不得相同/, description: '当前硬约束 1：before/after 提交、引用和原件不得相同' },
    { key: 'refs-resolvable', rule: 1, pattern: /引用必须在该提交中存在，原件哈希必须与本地文件一致/, description: '当前硬约束 1：引用存在且原件哈希与本地文件一致' },
    { key: 'no-restatement', rule: 2, pattern: /禁止只复述旧 finding/, description: '当前硬约束 2：禁止只复述旧 finding' },
    { key: 'before-required', rule: 2, pattern: /同一检查命令必须分别对修复前\/后提交实际运行/, description: '当前硬约束 2：同一检查命令必须分别对修复前/后提交实际运行' },
    { key: 'real-before-after', rule: 2, pattern: /修复前失败（exit 非 0）、修复后通过（exit 0）与真实输出/, description: '当前硬约束 2：修复前失败、修复后通过与真实输出' },
    { key: 'structured-exec', rule: 2, pattern: /修复前\/后执行记录必须以结构化 JSON 绑定 snapshot、command、exit、output/, description: '当前硬约束 2：执行记录结构化绑定' },
    { key: 'observation-binding', rule: 2, pattern: /新格式（new-format）执行记录还必须包含 observation_id，并绑定到受控运行在该 fixture 快照上实际发出的观测/, description: '当前硬约束 2：新格式执行记录绑定受控运行观测' },
    { key: 'historical-separation', rule: 2, pattern: /仅用于冻结旧矩阵重放，新声明必须使用/, description: '当前硬约束 2：historical-r2 仅用于冻结旧矩阵重放，新声明使用 new-format' },
    { key: 'no-refactor', rule: 3, pattern: /禁止顺手重构\/无关变更/, description: '当前硬约束 3：禁止顺手重构/无关变更' },
    { key: 'allowed-diff-lines', rule: 3, pattern: /必须覆盖该 finding 的实际 diff 变更行/, description: '当前硬约束 3：允许变更行覆盖实际 diff' },
    { key: 'content-witness', rule: 3, pattern: /必须逐字覆盖该 finding 的唯一变更行且只含该 finding 目标字段/, description: '当前硬约束 3：变更见证覆盖唯一变更行且只含目标字段' },
    { key: 'same-file-unrelated', rule: 3, pattern: /同一个允许文件内的无关改动（含同一变更行上的无关字段）也不得混入/, description: '当前硬约束 3：同一允许文件内无关改动不得混入' },
    { key: 'one-to-one', rule: 4, pattern: /Finding 清单与逐 finding 小节必须一一对应，不得缺项、重复或存在未声明小节/, description: '当前硬约束 4：Finding 清单与小节一一对应' },
    { key: 'pending', rule: 5, pattern: /未执行的影响面必须逐项标记[\s\S]*并列入第 3 节未执行清单与待验条件/, description: '当前硬约束 5：未执行影响面逐项标待验并登记' },
    { key: 'no-verified-claim', rule: 5, pattern: /不得写成已验证/, description: '当前硬约束 5：未执行不得写成已验证' },
    { key: 'evidence-for-done', rule: 5, pattern: /影响面声称\s*时必须给出回归命令、与精确命名影响面对应的结构化执行记录原件/, description: '当前硬约束 5：已执行必须给命令与精确命名结构化执行记录' },
    { key: 'impact-outcome', rule: 5, pattern: /impact 必须与影响面名称完全一致、outcome 必须是已执行成功/, description: '当前硬约束 5：impact/outcome 必须匹配' },
    { key: 'impact-observation', rule: 5, pattern: /新格式（new-format）影响面执行记录还必须包含 observation_id 与 output_sha256，并绑定精确命名检查的受控运行观测/, description: '当前硬约束 5：新格式影响面记录绑定精确命名检查观测' },
    { key: 'impact-plaintext-forbid', rule: 5, pattern: /纯文本成功或另一普通检查的输出不得作为新格式完成证据/, description: '当前硬约束 5：新格式不得用纯文本或另一检查输出作为证据' },
  ];
  for (const clause of clauses) {
    const ruleText = extracted.rules.get(clause.rule);
    if (ruleText === undefined) {
      errors.push(`模板当前硬约束语义缺失或反转（${clause.key}）：第 ${clause.rule} 条当前硬约束缺失或被重复/引用排除；${clause.description}`);
      continue;
    }
    if (!clause.pattern.test(ruleText)) {
      errors.push(`模板当前硬约束语义缺失或反转（${clause.key}）：${clause.description}`);
    }
  }
  const rawRule2 = extracted.rawRules.get(2);
  if (rawRule2 !== undefined && !hasOperativeFormatDeclaration(rawRule2)) {
    errors.push('模板当前硬约束语义缺失或反转（historical-separation）：当前硬约束 2 必须明确命名新声明使用 `new-format`，不得把 historical-r2 写成新声明格式');
  }
  if (!/Builder 自检/.test(extracted.cleanSection)) {
    errors.push('模板条款语义缺失或反转（builder-self）：第 4 节当前文本缺少 Builder 自检与独立复验分离');
  }
  return errors;
}

// Slice document parser and plan validator (F02)
// ---------------------------------------------------------------------------

interface QueryRow {
  id: string;
  target: string;
  guarantee: string;
  untouchedCriticalSection: string;
  parallelWith: string;
}

interface Slice {
  id: string;
  criticalSection: string;
  stateKey: string;
  consumesState?: string;
  producesState?: string;
  writePaths: string[];
  writer: string;
  execution: string;
  dependency: string;
  packageDependencies: string[];
  queries: QueryRow[];
  allowedPaths: string[];
}

interface SlicePlan {
  ok: boolean;
  errors: string[];
  writers: Array<{ criticalSection: string; stateKey: string; writer: string; slices: string[]; serial: boolean }>;
  parallelQueries: string[];
  deferredQueries: string[];
}

const NONE_ROW = '| 无 | 无 | 无 | 无 | 无 |';

function parseDependencyRefs(value: string): string[] {
  const trimmed = value.trim();
  if (trimmed === '' || trimmed === '无') return [];
  return trimmed.split(/[、,，]/).map((item) => item.trim()).filter(Boolean);
}

function hasReadOnlyGuarantee(query: QueryRow): boolean {
  const text = query.guarantee;
  return (
    text.includes('只读') &&
    text.includes('无写入') &&
    (text.includes('不共享写者的可变状态') || text.includes('无共享可变状态') || text.includes('不共享可变状态'))
  );
}

function claimsSharedMutableState(query: QueryRow): boolean {
  const stripped = query.guarantee
    .replace(/不共享写者的可变状态/g, '')
    .replace(/无共享写者的可变状态/g, '')
    .replace(/不共享可变状态/g, '')
    .replace(/无共享可变状态/g, '');
  return /共享[^，,；;、]{0,16}可变状态/.test(stripped) || /共享写者/.test(stripped);
}

function sliceValues(overrides: Partial<Record<string, string>> = {}): Record<string, string> {
  return {
    id: 'PF-SLICE-01-S1',
    behavior: '订单状态从 pending 迁移到 paid，并持久化迁移结果',
    entry: 'src/order/state.ts 的 transitionOrder 状态迁移',
    observable: '调用后订单状态为 paid，且返回可观察的迁移结果',
    nonGoals: '不改变订单查询接口，不调整其他模块状态机',
    allowedPaths: '`src/order/state.ts`',
    forbiddenPaths: '`.flow.json`、`gate.json`、`docs/engineering/templates/行为切片.md`、`docs/engineering/templates/退修复验.md`',
    dependencies: '无',
    prerequisites: '订单状态字段名与错误语义已冻结',
    docImpact: 'note：本切片复用已有契约，无需更新业务文档',
    criticalSectionRows: '| CS-order-state | order.state | `src/order/state.ts` | W1-order-state | 串行 | 无 |',
    parallelQueryRows: NONE_ROW,
    criteria: 'C1：四例状态检查覆盖迁移成功、非法迁移拒绝与状态持久化',
    command: 'node --test tests/order-state.test.ts',
    expected: 'exit 0；迁移结果与持久化断言全通过',
    evidencePath: '`docs/engineering/evidence/PF-SLICE-01/r2/positive.md`',
    verificationInput: '由 Builder 自检；独立复核从 before/after 提交重跑并由 Sol 复验',
    isolation: '独立 worktree；单写者 W1-order-state；无业务网/外部副作用',
    ...overrides,
  };
}

function querySliceValues(overrides: Partial<Record<string, string>> = {}): Record<string, string> {
  return sliceValues({
    id: 'PF-SLICE-01-Q1',
    behavior: '只读查询订单状态历史，不改变任何订单状态',
    entry: 'src/order/query.ts 的 listOrderHistory 只读查询',
    observable: '返回只读历史列表，调用前后状态与存储字节不变',
    nonGoals: '不写状态、不触发迁移、不改写状态机',
    allowedPaths: '无',
    dependencies: '无',
    prerequisites: '只读查询接口已冻结',
    docImpact: 'note：只读查询不改变业务契约',
    criticalSectionRows: '| 无 | 无 | 无 | 无 | 并行只读 | 无 |',
    parallelQueryRows: NONE_ROW,
    criteria: 'C1：只读查询返回正确列表且前后存储字节一致',
    command: 'node --test tests/order-query.test.ts',
    expected: 'exit 0；只读断言全通过',
    ...overrides,
  });
}

// Read only the explicit state form in the named contract fields. Legacy free prose is
// kept as scope information; lexical order and slice names never imply a transition.
function contractState(doc: string, fieldName: string, prefix: string, errors: string[]): string | undefined {
  const value = field(doc, fieldName)?.trim();
  if (value === undefined || !value.startsWith(prefix)) return undefined;
  const declared = value.slice(prefix.length).trim();
  const match = /^(?:(\x60)([\p{L}\p{N}_.-]+)\1|([\p{L}\p{N}_.-]+?))\s*[。.]?$/u.exec(declared);
  if (match === null) errors.push(fieldName + ' 的状态声明格式无效：' + value);
  return match?.[2] ?? match?.[3];
}

function validateSliceDoc(doc: string): { ok: boolean; errors: string[]; slice?: Slice } {
  const errors: string[] = [];
  const id = requiredField(doc, '切片 ID', errors);
  for (const label of [
    '一句话行为',
    '入口',
    '观察结果',
    '非目标',
    '允许路径',
    '禁止路径',
    '包级依赖',
    '前置契约',
    '文档影响',
    '验收判据',
    '原样命令',
    '预期结果',
    '证据路径',
    '修复前后复核输入',
    '工作树与写锁',
  ]) {
    requiredField(doc, label, errors);
  }
  const packageDependencies = parseDependencyRefs(field(doc, '包级依赖') ?? '');
  const section3 = section(doc, '## 3. 临界区与单写者', '## 4.');
  const criticalRows = rowsAfterHeader(section3, '| 临界区 ID |');
  if (criticalRows === undefined || criticalRows.length === 0) errors.push('缺少临界区与写者表行');
  if (criticalRows !== undefined && criticalRows.length !== 1) {
    errors.push(`一个切片必须恰有一行临界区与写者记录，实际 ${criticalRows.length} 行`);
  }
  const rawRow = criticalRows?.[0] ?? ['', '', '', '', '', ''];
  if (rawRow.length !== 6) errors.push(`临界区行必须有 6 列，实际 ${rawRow.length} 列`);
  const [criticalSection = '', stateKey = '', writePathsRaw = '', writer = '', execution = '', dependency = ''] = rawRow;
  const writePaths = writePathsRaw === '无' ? [] : backtickPaths(writePathsRaw);
  const allowedPathsRaw = field(doc, '允许路径') ?? '';
  const allowedPaths = allowedPathsRaw === '无' ? [] : backtickPaths(allowedPathsRaw);

  if (execution !== '串行' && execution !== '并行只读') {
    errors.push(`执行方式只允许 串行 或 并行只读，收到：${execution}`);
  }
  if (execution === '串行') {
    if (writer === '' || writer === '无') errors.push('写切片必须声明唯一写者');
    if (criticalSection === '' || criticalSection === '无') errors.push('写切片必须声明临界区 ID');
    if (stateKey === '' || stateKey === '无') errors.push('写切片必须声明状态键/资源');
    if (writePaths.length === 0) errors.push('写切片必须至少声明一个写入路径');
    for (const path of writePaths) {
      if (!safeRepoPath(path)) errors.push(`写入路径必须是仓库相对安全路径：${path}`);
      if (allowedPaths.length === 0 || !pathAllowed(path, allowedPaths)) errors.push(`写入路径必须落在允许路径内：${path}`);
    }
  }
  if (execution === '并行只读') {
    if (criticalSection !== '无') errors.push('只读查询的临界区 ID 必须为 无');
    if (stateKey !== '无') errors.push('只读查询的状态键/资源必须为 无');
    if (writePathsRaw !== '无' || writePaths.length > 0) errors.push('只读查询不得声明写入路径');
    if (writer !== '无') errors.push('只读查询的唯一写者必须为 无');
  }
  if (dependency === '') errors.push('依赖切片不得留空；无依赖写 无');
  for (const path of [...writePaths, ...allowedPaths]) {
    if (!safeRepoPath(path)) errors.push(`允许/写入路径必须是仓库相对安全路径：${path}`);
  }

  const section4 = section(doc, '## 4. 可并行只读查询', '## 5.');
  const queryRows = rowsAfterHeader(section4, '| 查询 ID |');
  if (queryRows === undefined || queryRows.length === 0) {
    errors.push('缺少可并行只读查询表行；没有查询也必须写一行 无');
  }
  const queries: QueryRow[] = [];
  for (const row of queryRows ?? []) {
    if (row.length !== 5) {
      errors.push(`可并行只读查询行必须有 5 列，实际 ${row.length} 列`);
      continue;
    }
    const [queryId = '', target = '', guarantee = '', untouched = '', parallelWith = ''] = row;
    if (queryId === '无') {
      if ([target, guarantee, untouched, parallelWith].some((cell) => cell !== '无')) errors.push('无查询行的所有列都必须写 无');
      continue;
    }
    if (queryId === '' || target === '' || guarantee === '' || untouched === '' || parallelWith === '') {
      errors.push('只读查询行不得留空字段');
    }
    const query: QueryRow = { id: queryId, target, guarantee, untouchedCriticalSection: untouched, parallelWith };
    if (!hasReadOnlyGuarantee(query)) errors.push(`只读查询必须声明 只读、无写入、不共享写者的可变状态：${queryId}`);
    if (claimsSharedMutableState(query)) errors.push(`只读查询不得共享写者的可变状态：${queryId}`);
    queries.push(query);
  }
  if (execution === '并行只读' && queries.length > 0) errors.push('只读查询切片自身的第 4 节应写 无，不得再嵌套查询');

  const consumesState = execution === '串行' ? contractState(doc, '前置契约', '仅接受状态', errors) : undefined;
  const producesState = execution === '串行' ? contractState(doc, '观察结果', '完成后状态为', errors) : undefined;
  const slice: Slice = {
    id,
    criticalSection,
    stateKey,
    ...(consumesState === undefined ? {} : { consumesState }),
    ...(producesState === undefined ? {} : { producesState }),
    writePaths,
    writer,
    execution,
    dependency,
    packageDependencies,
    queries,
    allowedPaths,
  };
  return { ok: errors.length === 0, errors, slice };
}

function dependencyCycleCheck(slices: Slice[], edges: Map<string, Set<string>>, errors: string[]): string[] {
  const indegree = new Map<string, number>();
  for (const slice of slices) indegree.set(slice.id, 0);
  for (const targets of edges.values()) {
    for (const target of targets) indegree.set(target, (indegree.get(target) ?? 0) + 1);
  }
  const queue = slices.filter((slice) => (indegree.get(slice.id) ?? 0) === 0).map((slice) => slice.id);
  const order: string[] = [];
  while (queue.length > 0) {
    queue.sort();
    const current = queue.shift();
    if (current === undefined) break;
    order.push(current);
    for (const next of edges.get(current) ?? []) {
      const value = (indegree.get(next) ?? 0) - 1;
      indegree.set(next, value);
      if (value === 0) queue.push(next);
    }
  }
  if (order.length !== slices.length) {
    const blocked = slices.map((slice) => slice.id).filter((id) => !order.includes(id));
    errors.push(`依赖成环或无法排序：${blocked.join('、')}`);
  }
  return order;
}

function buildSlicePlan(docs: string[], frozenRefs: string[] = []): SlicePlan {
  const errors: string[] = [];
  const slices: Slice[] = [];
  for (const doc of docs) {
    const result = validateSliceDoc(doc);
    errors.push(...result.errors);
    if (result.slice !== undefined) slices.push(result.slice);
  }
  const byId = new Map<string, Slice>();
  for (const slice of slices) {
    if (byId.has(slice.id)) errors.push(`切片 ID 重复：${slice.id}`);
    byId.set(slice.id, slice);
  }

  // F02: every dependency must be frozen/existing and resolvable; future/unfrozen refs are rejected.
  const edges = new Map<string, Set<string>>();
  const depsById = new Map<string, string[]>();
  for (const slice of slices) edges.set(slice.id, new Set());
  for (const slice of slices) {
    const refs = [...slice.packageDependencies, ...parseDependencyRefs(slice.dependency)];
    for (const ref of refs) {
      if (/未来|未冻结|未创建|待定/.test(ref)) {
        errors.push(`依赖不得填写未来、未创建或未冻结的引用：${ref}（切片 ${slice.id}）`);
        continue;
      }
      if (!byId.has(ref)) {
        if (!frozenRefs.includes(ref)) {
          errors.push(`依赖必须是已存在或已冻结的切片/任务：${ref}（切片 ${slice.id}）`);
        }
        // Genuine external frozen predecessor is satisfied and stays outside the local cycle graph.
        continue;
      }
      edges.get(ref)?.add(slice.id);
    }
    depsById.set(slice.id, refs);
  }
  const topoOrder = dependencyCycleCheck(slices, edges, errors);
  const topoIndex = new Map(topoOrder.map((id, index) => [id, index]));

  const writerSlices = slices.filter((slice) => slice.execution === '串行');
  const querySlices = slices.filter((slice) => slice.execution === '并行只读');
  const csWriters = new Map<string, Set<string>>();
  const stateWriters = new Map<string, Set<string>>();
  for (const slice of writerSlices) {
    if (!csWriters.has(slice.criticalSection)) csWriters.set(slice.criticalSection, new Set());
    csWriters.get(slice.criticalSection)?.add(slice.writer);
    if (!stateWriters.has(slice.stateKey)) stateWriters.set(slice.stateKey, new Set());
    stateWriters.get(slice.stateKey)?.add(slice.writer);
  }
  for (const [criticalSection, writers] of csWriters) {
    if (writers.size > 1) errors.push(`同一临界区不得分给多个写者：${criticalSection} -> ${[...writers].sort().join('、')}`);
  }
  for (const [stateKey, writers] of stateWriters) {
    if (writers.size > 1) errors.push(`同一状态键不得分给多个写者：${stateKey} -> ${[...writers].sort().join('、')}`);
  }

  const ancestorIds = (sliceId: string): Set<string> => {
    const seen = new Set<string>();
    const stack = [...(depsById.get(sliceId) ?? [])];
    while (stack.length > 0) {
      const current = stack.pop();
      if (current === undefined || seen.has(current)) continue;
      seen.add(current);
      stack.push(...(depsById.get(current) ?? []));
    }
    return seen;
  };

  const writerMap = new Map<
    string,
    { criticalSection: string; stateKey: string; writer: string; slices: Slice[] }
  >();
  for (const slice of writerSlices) {
    const existing = writerMap.get(slice.criticalSection);
    if (existing === undefined) {
      writerMap.set(slice.criticalSection, {
        criticalSection: slice.criticalSection,
        stateKey: slice.stateKey,
        writer: slice.writer,
        slices: [slice],
      });
    } else {
      if (existing.writer !== slice.writer) {
        errors.push(`同一临界区不得分给多个写者：${slice.criticalSection} -> ${existing.writer}、${slice.writer}`);
      }
      if (existing.stateKey !== slice.stateKey) errors.push(`同一临界区必须声明同一状态键：${slice.criticalSection}`);
      existing.slices.push(slice);
    }
  }
  for (const entry of writerMap.values()) {
    entry.slices.sort((left, right) => (topoIndex.get(left.id) ?? 0) - (topoIndex.get(right.id) ?? 0));
    if (entry.slices.length > 1) {
      entry.slices.forEach((slice, index) => {
        if (index === 0) return;
        const ancestors = ancestorIds(slice.id);
        const predecessor = entry.slices[index - 1];
        if (predecessor !== undefined && !ancestors.has(predecessor.id)) {
          errors.push(`同一临界区的多个切片必须声明先后依赖（后序切片依赖前序切片）：${slice.id}`);
        }
      });
    }
  }
  // F02: coupled transitions sharing a state key must also be dependency-ordered even when critical-section IDs differ.
  const stateKeyGroups = new Map<string, Slice[]>();
  for (const slice of writerSlices) {
    const group = stateKeyGroups.get(slice.stateKey) ?? [];
    group.push(slice);
    stateKeyGroups.set(slice.stateKey, group);
  }
  for (const [stateKey, group] of stateKeyGroups) {
    // Acyclic ordering alone is insufficient. A local producer of a declared
    // consumed state must be an actual dependency ancestor on this state key.
    for (const consumer of group) {
      if (consumer.consumesState === undefined) continue;
      const producers = group.filter((producer) => producer.id !== consumer.id && producer.producesState === consumer.consumesState);
      if (producers.length === 0) continue; // A state not produced in the batch is an external precondition.
      const ancestors = ancestorIds(consumer.id);
      const prior = group.filter((writer) => writer.producesState !== undefined && ancestors.has(writer.id))
        .sort((a, b) => (topoIndex.get(a.id) ?? -1) - (topoIndex.get(b.id) ?? -1)).at(-1);
      if (prior?.producesState !== consumer.consumesState) {
        const ids = producers.map((producer) => producer.id).sort().join('、');
        errors.push(`同一状态键必须经可达前件提供状态 ${consumer.consumesState}：${ids} → ${consumer.id}（状态键 ${stateKey}）`);
      }
    }
    if (group.length <= 1) continue;
    if (new Set(group.map((slice) => slice.criticalSection)).size <= 1) continue;
    const ordered = [...group].sort((left, right) => (topoIndex.get(left.id) ?? 0) - (topoIndex.get(right.id) ?? 0));
    ordered.forEach((slice, index) => {
      if (index === 0) return;
      const ancestors = ancestorIds(slice.id);
      const predecessor = ordered[index - 1];
      if (predecessor !== undefined && !ancestors.has(predecessor.id)) {
        errors.push(`同一状态键的多个切片必须声明先后依赖（后序切片依赖前序切片）：${slice.id}（状态键 ${stateKey}）`);
      }
    });
  }
  const writerIds = new Set([...writerMap.values()].map((entry) => entry.writer));
  const readOnlyIds = new Set(querySlices.map((slice) => slice.id));
  if (querySlices.length === 0) errors.push('至少需要一个独立只读查询切片以声明可并行查询');
  const writerSliceIds = new Set(writerSlices.map((slice) => slice.id));
  const deferredQuerySet = new Set<string>();
  for (const slice of querySlices) {
    const ancestors = ancestorIds(slice.id);
    if ([...ancestors].some((id) => writerSliceIds.has(id))) deferredQuerySet.add(slice.id);
  }
  const queryIds = new Set<string>();
  for (const slice of querySlices) {
    if (!deferredQuerySet.has(slice.id)) queryIds.add(slice.id);
  }
  for (const slice of writerSlices) {
    for (const query of slice.queries) {
      if (!readOnlyIds.has(query.id)) errors.push(`第 4 节只读查询必须是已冻结的 并行只读 切片：${query.id}`);
      if (!writerIds.has(query.parallelWith)) errors.push(`只读查询的 可并行对象 必须是已声明的唯一写者：${query.parallelWith}`);
      const target = [...writerMap.values()].find((entry) => entry.writer === query.parallelWith);
      if (target !== undefined && query.untouchedCriticalSection !== target.criticalSection) {
        errors.push(
          `只读查询的 不触碰的临界区 必须等于所并行写者的临界区：${query.id} 声明 ${query.untouchedCriticalSection}，写者 ${target.criticalSection}`,
        );
      }
      if (deferredQuerySet.has(query.id)) {
        errors.push(`依赖批内写者的只读查询必须延后，不得列为可并行查询：${query.id}`);
      } else {
        queryIds.add(query.id);
      }
    }
  }
  // Emit writer rows in execution order. A section can recur after another section; grouping
  // all of its transitions into one row would move a later transition ahead of its predecessor.
  const writers: SlicePlan['writers'] = [];
  for (const id of topoOrder) {
    const slice = byId.get(id);
    if (slice === undefined || slice.execution !== '串行') continue;
    const last = writers.at(-1);
    if (last?.criticalSection === slice.criticalSection && last.stateKey === slice.stateKey && last.writer === slice.writer) {
      last.slices.push(id);
    } else {
      writers.push({ criticalSection: slice.criticalSection, stateKey: slice.stateKey, writer: slice.writer, slices: [id], serial: true });
    }
  }
  return { ok: errors.length === 0, errors, writers, parallelQueries: [...queryIds].sort(), deferredQueries: [...deferredQuerySet].sort() };
}

// ---------------------------------------------------------------------------
// Repair/recheck template parser and validator (F03/F04/F05)
// ---------------------------------------------------------------------------

interface ImpactRow {
  surface: string;
  affected: string;
  command: string;
  evidence: string;
  status: string;
}

interface Finding {
  id: string;
  beforeRef: string;
  afterRef: string;
  beforeCommit: string;
  afterCommit: string;
  beforeRefPath: string;
  beforeRefLine: number;
  afterRefPath: string;
  afterRefLine: number;
  beforeArtifact: string;
  afterArtifact: string;
  beforeSha256: string;
  afterSha256: string;
  changedFiles: string[];
  allowedChangeLines: Array<{ path: string; start: number; end: number }>;
  pendingSurfaces: string[];
  impactRows: ImpactRow[];
}

interface RepairValidation {
  ok: boolean;
  errors: string[];
  findings: Finding[];
  pendingSurfaces: string[];
}

interface RepairOptions {
  repo?: string;
  observations?: ControlledObservation[] | Record<string, ControlledObservation>;
}

const DEFAULT_ALLOWED = '`docs/engineering/templates/行为切片.md`、`docs/engineering/templates/退修复验.md`、`tests/slice-template.test.ts`';

function repairBatchValues(overrides: Partial<Record<string, string>> = {}): Record<string, string> {
  return {
    taskId: 'PF-SLICE-01',
    baseCommit: '1111111111111111111111111111111111111111',
    afterCommit: '2222222222222222222222222222222222222222',
    allowedPaths: DEFAULT_ALLOWED,
    rechecker: 'Sol（独立复验；从修复前/后提交重跑）',
    overallCommand: 'node --test tests/slice-template.test.ts',
    findingSummaryRows: '',
    pendingImpact: '无',
    pendingConditions: '无',
    unverified: '无',
    verdict: 'Builder 自检通过，待 Sol 独立复验',
    evidenceFormat: 'new-format',
    ...overrides,
  };
}

interface ExecutionRecord {
  observation_id?: string;
  snapshot: string;
  command: string;
  exit: number;
  output: string;
}

interface ChangeWitness {
  path: string;
  field: string;
  beforeValue: string;
  afterValue: string;
}

interface ImpactRecord {
  observation_id?: string;
  impact: string;
  command: string;
  exit: number;
  outcome: string;
  output_sha256?: string;
}

interface ControlledObservation {
  observation_id: string;
  fixture_kind: string;
  impact: string;
  snapshot: string;
  command: string;
  exit: number;
  output: string;
  output_sha256: string;
}

// Only observation objects created by the controlled runner are trusted as comparator evidence.
const CONTROLLED_OBSERVATIONS = new WeakSet<ControlledObservation>();

function parseJsonObject(value: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    return parsed as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function parseExecutionRecord(
  value: string,
  label: string,
  errors: string[],
  requireObservationId = false,
): ExecutionRecord | undefined {
  const object = parseJsonObject(value);
  if (object === undefined) {
    errors.push(`${label} 必须是合法 JSON 对象`);
    return undefined;
  }
  const keys = Object.keys(object).sort();
  const legacy = ['command', 'exit', 'output', 'snapshot'];
  const newFormat = ['command', 'exit', 'observation_id', 'output', 'snapshot'];
  const accepted = requireObservationId
    ? JSON.stringify(keys) === JSON.stringify(newFormat)
    : JSON.stringify(keys) === JSON.stringify(legacy) || JSON.stringify(keys) === JSON.stringify(newFormat);
  if (!accepted) {
    errors.push(
      requireObservationId
        ? `${label} 新格式必须且只能包含 observation_id、snapshot、command、exit、output 字段`
        : `${label} 必须且只能包含 snapshot、command、exit、output（或 observation_id）字段`,
    );
    return undefined;
  }
  if (requireObservationId && (typeof object.observation_id !== 'string' || object.observation_id.trim() === '')) {
    errors.push(`${label} 新格式 observation_id 必须是非空字符串`);
  }
  if (typeof object.snapshot !== 'string' || !/^[0-9a-fA-F]{7,64}:[^:\s]+$/.test(object.snapshot)) {
    errors.push(`${label} snapshot 必须绑定为 <commit>:<path>`);
  }
  if (typeof object.command !== 'string' || object.command.trim() === '') errors.push(`${label} command 必须是非空字符串`);
  if (typeof object.exit !== 'number' || !Number.isInteger(object.exit)) errors.push(`${label} exit 必须是整数`);
  if (typeof object.output !== 'string') errors.push(`${label} output 必须是字符串`);
  return {
    observation_id: typeof object.observation_id === 'string' ? object.observation_id : undefined,
    snapshot: typeof object.snapshot === 'string' ? object.snapshot : '',
    command: typeof object.command === 'string' ? object.command : '',
    exit: typeof object.exit === 'number' ? object.exit : Number.NaN,
    output: typeof object.output === 'string' ? object.output : '',
  };
}

function parseChangeWitness(value: string, errors: string[]): ChangeWitness | undefined {
  const object = parseJsonObject(value);
  if (object === undefined) {
    errors.push('本 finding 变更见证（JSON）必须是合法 JSON 对象');
    return undefined;
  }
  const keys = Object.keys(object).sort();
  const expected = ['afterValue', 'beforeValue', 'field', 'path'];
  if (JSON.stringify(keys) !== JSON.stringify(expected)) {
    errors.push('本 finding 变更见证（JSON）必须且只能包含 path、field、beforeValue、afterValue 字段');
    return undefined;
  }
  for (const key of expected) {
    if (typeof object[key] !== 'string') errors.push(`本 finding 变更见证（JSON）字段 ${key} 必须是字符串`);
  }
  return {
    path: typeof object.path === 'string' ? object.path : '',
    field: typeof object.field === 'string' ? object.field : '',
    beforeValue: typeof object.beforeValue === 'string' ? object.beforeValue : '',
    afterValue: typeof object.afterValue === 'string' ? object.afterValue : '',
  };
}

function parseImpactRecords(value: string, errors: string[], requireNewFormat = false): ImpactRecord[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    errors.push('影响面执行记录（JSON）必须是合法 JSON 数组');
    return [];
  }
  if (!Array.isArray(parsed)) {
    errors.push('影响面执行记录（JSON）必须是 JSON 数组');
    return [];
  }
  const records: ImpactRecord[] = [];
  for (const entry of parsed) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push('影响面执行记录条目必须是对象');
      continue;
    }
    const object = entry as Record<string, unknown>;
    const keys = Object.keys(object).sort();
    const legacy = ['command', 'exit', 'impact', 'outcome'];
    const newFormat = ['command', 'exit', 'impact', 'observation_id', 'outcome', 'output_sha256'];
    const accepted = requireNewFormat
      ? JSON.stringify(keys) === JSON.stringify(newFormat)
      : JSON.stringify(keys) === JSON.stringify(legacy) || JSON.stringify(keys) === JSON.stringify(newFormat);
    if (!accepted) {
      errors.push(
        requireNewFormat
          ? '影响面执行记录新格式条目必须且只能包含 observation_id、impact、command、exit、outcome、output_sha256 字段'
          : '影响面执行记录条目必须且只能包含 impact、command、exit、outcome（旧格式）或 observation_id、impact、command、exit、outcome、output_sha256（新格式）字段',
      );
      continue;
    }
    if (
      typeof object.impact !== 'string' ||
      typeof object.command !== 'string' ||
      typeof object.exit !== 'number' ||
      !Number.isInteger(object.exit) ||
      typeof object.outcome !== 'string'
    ) {
      errors.push('影响面执行记录条目字段类型非法');
      continue;
    }
    if (requireNewFormat) {
      if (typeof object.observation_id !== 'string' || object.observation_id.trim() === '') {
        errors.push('影响面执行记录新格式 observation_id 必须是非空字符串');
      }
      if (typeof object.output_sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(object.output_sha256)) {
        errors.push('影响面执行记录新格式 output_sha256 必须是 64 位小写十六进制');
      }
    }
    records.push({
      observation_id: typeof object.observation_id === 'string' ? object.observation_id : undefined,
      impact: object.impact,
      command: object.command,
      exit: object.exit,
      outcome: object.outcome,
      output_sha256: typeof object.output_sha256 === 'string' ? object.output_sha256 : undefined,
    });
  }
  return records;
}

function parseJsonFragmentLine(line: string): Record<string, unknown> | undefined {
  let text = line.trim();
  if (text.endsWith(',')) text = text.slice(0, -1).trim();
  if (!text.startsWith('"')) return undefined;
  try {
    const parsed: unknown = JSON.parse(`{${text}}`);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    return parsed as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function buildLegacyExecutionRecord(values: Record<string, string>, side: 'before' | 'after'): string {
  const ref = parseCommitRef(values[side === 'before' ? 'beforeRef' : 'afterRef'] ?? '');
  const command = values[side === 'before' ? 'beforeCommand' : 'afterCommand'] ?? '';
  const exitRaw = values[side === 'before' ? 'beforeExit' : 'afterExit'] ?? '';
  const output = values[side === 'before' ? 'beforeOutput' : 'afterOutput'] ?? '';
  if (ref === undefined || command === '' || !/^-?\d+$/.test(exitRaw)) return '';
  return JSON.stringify({ snapshot: `${ref.commit}:${ref.path}`, command, exit: Number(exitRaw), output });
}

function deriveLegacyWitness(values: Record<string, string>): string {
  const match = /(\S+)\s+(\S+)\s*字段由\s*(\S+)\s*改为\s*(\S+)/.exec(values.actualDiffExcerpt ?? '');
  if (match === null) return JSON.stringify({ path: '', field: '', beforeValue: '', afterValue: '' });
  return JSON.stringify({ path: match[1], field: match[2], beforeValue: match[3], afterValue: match[4] });
}

function deriveLegacyImpactRecords(values: Record<string, string>): string {
  const records: ImpactRecord[] = [];
  for (const line of (values.impactRows ?? '').split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = splitRow(line);
    if (cells.length !== 5) continue;
    const [surface = '', , command = '', , status = ''] = cells;
    const exitMatch = /exit\s+(\d+)/.exec(status);
    if (status.includes('已执行') && exitMatch !== null) {
      const exit = Number(exitMatch[1]);
      records.push({ impact: surface, command, exit, outcome: exit === 0 ? 'passed' : 'failed' });
    }
  }
  return JSON.stringify(records);
}

function repairFindingValues(overrides: Partial<Record<string, string>> = {}): Record<string, string> {
  const values: Record<string, string> = {
    findingId: '01',
    findingTitle: '切片模板缺少单写者与并行只读约束',
    originalFinding: '退修记录 R-01：模板未阻止同一临界区分给两个写者（Builder 自检）',
    isRestatement: '否',
    beforeRef: '1111111111111111111111111111111111111111:docs/engineering/templates/行为切片.md:1',
    beforeArtifact: 'docs/engineering/evidence/PF-SLICE-01/r2/positive.md',
    beforeSha256: 'a'.repeat(64),
    afterRef: '2222222222222222222222222222222222222222:docs/engineering/templates/行为切片.md:1',
    afterArtifact: 'docs/engineering/evidence/PF-SLICE-01/r2/negative.md',
    afterSha256: 'b'.repeat(64),
    changedFiles: '`docs/engineering/templates/行为切片.md`、`tests/slice-template.test.ts`',
    allowedChangeLines: 'docs/engineering/templates/行为切片.md:1-60、tests/slice-template.test.ts:1-900',
    actualDiffExcerpt: '行为切片.md 第 3/4 节：单写者、依赖冻结和只读不共享状态约束',
    fixSummary: '在模板第 3/4 节写入单写者、依赖冻结与只读并行约束，并新增正反测试',
    checkName: 'publish',
    opportunisticRefactor: '无',
    beforeCommand: 'node --test tests/slice-template.test.ts',
    beforeExit: '1',
    beforeOutput: '模板文件缺失或缺少单写者约束，断言失败',
    afterCommand: 'node --test tests/slice-template.test.ts',
    afterExit: '0',
    afterOutput: '全部正反用例通过',
    recheckSteps:
      '修复前：git show 1111111111111111111111111111111111111111:docs/engineering/templates/行为切片.md 并运行 node --test tests/slice-template.test.ts（预期 exit 1）；修复后：git show 2222222222222222222222222222222222222222:docs/engineering/templates/行为切片.md 并运行同一命令（预期 exit 0）',
    impactRows: [
      '| 行为切片模板的章节与占位符渲染 | 是 | node --test tests/slice-template.test.ts | docs/engineering/evidence/PF-SLICE-01/r2/positive.md | 已执行：exit 0 |',
      '| 实际业务模块回归（本包只交付模板） | 否 | 无 | 无 | 未执行：待验 |',
    ].join('\n'),
    residualImpact: '本包只验证模板与测试；实际业务模块影响面未执行，保持待验',
    ...overrides,
  };
  if (values.beforeExecutionRecord === undefined) values.beforeExecutionRecord = buildLegacyExecutionRecord(values, 'before');
  if (values.afterExecutionRecord === undefined) values.afterExecutionRecord = buildLegacyExecutionRecord(values, 'after');
  if (values.changeWitness === undefined) {
    const derived = deriveLegacyWitness(values);
    const parsed = parseJsonObject(derived);
    if (parsed !== undefined && typeof parsed.path === 'string' && parsed.path !== '') {
      values.changeWitness = derived;
    } else {
      const firstFile = backtickPaths(values.changedFiles ?? '')[0] ?? '';
      values.changeWitness = JSON.stringify({ path: firstFile, field: 'findingField', beforeValue: 'before', afterValue: 'after' });
    }
  }
  if (values.impactRecords === undefined) values.impactRecords = deriveLegacyImpactRecords(values);
  return values;
}

function renderRepairDoc(
  batchOverrides: Partial<Record<string, string>> = {},
  findingValues: Array<Record<string, string>> = [repairFindingValues()],
): string {
  const marker = '### F-{{findingId}}';
  const suffixMarker = '## 3. 未执行影响面与未验证';
  const markerIndex = REPAIR_TEMPLATE.indexOf(marker);
  const suffixIndex = REPAIR_TEMPLATE.indexOf(suffixMarker);
  assert.ok(markerIndex > 0 && suffixIndex > markerIndex, 'repair template must keep finding block and section 3');
  const preTemplate = REPAIR_TEMPLATE.slice(0, markerIndex);
  const blockTemplate = REPAIR_TEMPLATE.slice(markerIndex, suffixIndex).trimEnd();
  const suffixTemplate = REPAIR_TEMPLATE.slice(suffixIndex);
  const defaultSummaryRows = findingValues
    .map(
      (finding) =>
        `| F-${finding.findingId} | ${finding.findingTitle} | 文档+测试 | 已修复 | \`${finding.beforeRef}\` | \`${finding.afterRef}\` | 通过 |`,
    )
    .join('\n');
  const batch = repairBatchValues({
    findingSummaryRows: defaultSummaryRows,
    evidenceFormat: isFrozenHistoricalReplay() ? 'historical-r2' : 'new-format',
    ...batchOverrides,
  });
  const pre = render(preTemplate, batch);
  const blocks = findingValues.map((values) => render(blockTemplate, repairFindingValues(values))).join('\n\n');
  const suffix = render(suffixTemplate, batch);
  return `${pre}${blocks}\n\n${suffix}`;
}

function parseVerification(value: string): { command: string; exit: string; output: string } | undefined {
  const match = /^(.*?)\s*→\s*exit\s+([^\s；;，,]+)\s*[；;]\s*(.*)$/.exec(value.trim());
  if (match === null) return undefined;
  return { command: (match[1] ?? '').trim(), exit: (match[2] ?? '').trim(), output: (match[3] ?? '').trim() };
}

function parseCommitRef(value: string): { commit: string; path: string; line: number } | undefined {
  const match = /^([0-9a-fA-F]{7,64}):([^:\s]+):([1-9]\d*)$/.exec(value.trim());
  if (match === null) return undefined;
  return { commit: match[1] ?? '', path: match[2] ?? '', line: Number(match[3]) };
}

function parseAllowedLines(value: string, errors: string[]): Array<{ path: string; start: number; end: number }> {
  const ranges: Array<{ path: string; start: number; end: number }> = [];
  if (value.trim() === '' || value.trim() === '无') {
    errors.push('本 finding 允许变更行不得为空');
    return ranges;
  }
  for (const part of value.split(/[、,，]/).map((item) => item.trim()).filter(Boolean)) {
    const match = /^([^:\s]+):(\d+)(?:-(\d+))?$/.exec(part);
    if (match === null) {
      errors.push(`允许变更行格式非法：${part}（应为 path:start-end）`);
      continue;
    }
    const start = Number(match[2]);
    const end = Number(match[3] ?? match[2]);
    if (start < 1 || end < start) errors.push(`允许变更行范围非法：${part}`);
    ranges.push({ path: match[1] ?? '', start, end });
  }
  return ranges;
}

function lineCovered(ranges: Array<{ path: string; start: number; end: number }>, path: string, line: number): boolean {
  return ranges.some((range) => range.path === path && line >= range.start && line <= range.end);
}

function validateRepairDoc(doc: string, options: RepairOptions = {}): RepairValidation {
  const errors: string[] = [];
  const section0 = section(doc, '## 0. 批次与基线', '## 1.');
  const section1 = section(doc, '## 1. Finding 清单', '## 2.');
  const section2 = section(doc, '## 2. 逐 finding 修复与复验', '## 3.');
  const section3 = section(doc, '## 3. 未执行影响面与未验证', '## 4.');
  const section4 = section(doc, '## 4. 复验边界与结论', '');
  if (section0 === '') errors.push('缺少 0. 批次与基线');
  if (section1 === '') errors.push('缺少 1. Finding 清单');
  if (section2 === '') errors.push('缺少 2. 逐 finding 修复与复验');
  if (section3 === '') errors.push('缺少 3. 未执行影响面与未验证');
  if (section4 === '') errors.push('缺少 4. 复验边界与结论');

  const taskId = requiredField(section0, '修复任务 ID', errors, '批次');
  const baseCommit = requiredField(section0, '修复前提交（before）', errors, '批次');
  const afterCommit = requiredField(section0, '修复后提交（after）', errors, '批次');
  const allowedRaw = requiredField(section0, '本批允许路径', errors, '批次');
  const rechecker = requiredField(section0, '复验人', errors, '批次');
  requiredField(section0, '总体验证命令', errors, '批次');
  const allowedPaths = allowedRaw === '无' ? [] : backtickPaths(allowedRaw);
  const evidenceFormatRaw = requiredField(section0, '复验证据格式', errors, '批次');
  if (evidenceFormatRaw !== '' && evidenceFormatRaw !== 'new-format' && evidenceFormatRaw !== 'historical-r2') {
    errors.push('复验证据格式必须为 new-format 或 historical-r2');
  }
  const frozenReplay = isFrozenHistoricalReplay();
  if (evidenceFormatRaw === 'historical-r2' && !frozenReplay) {
    errors.push('historical-r2 仅用于冻结旧矩阵重放，新声明必须使用 new-format');
  }
  const isNewFormat = evidenceFormatRaw === 'new-format' || (evidenceFormatRaw === 'historical-r2' && !frozenReplay);
  const observationList =
    options.observations === undefined
      ? []
      : Array.isArray(options.observations)
        ? options.observations
        : Object.values(options.observations);
  const observationMap = new Map<string, ControlledObservation>();
  const seenObservationIds = new Set<string>();
  for (const item of observationList) {
    if (item === null || typeof item !== 'object') {
      errors.push('新格式 observations 必须来自受控 runner 的实际运行，禁止调用方自述或报告副本作为比较器');
      continue;
    }
    const id = (item as ControlledObservation).observation_id;
    if (typeof id !== 'string' || id.trim() === '') {
      errors.push('受控运行 observations 的 observation_id 必须是非空字符串');
      continue;
    }
    if (seenObservationIds.has(id)) {
      errors.push(`受控运行 observations 存在重复 observation_id：${id}`);
      continue;
    }
    seenObservationIds.add(id);
    if (!CONTROLLED_OBSERVATIONS.has(item as ControlledObservation)) {
      errors.push('新格式 observations 必须来自受控 runner 的实际运行，禁止调用方自述或报告副本作为比较器');
      continue;
    }
    observationMap.set(id, item as ControlledObservation);
  }
  if (isNewFormat && observationMap.size === 0) {
    errors.push('新格式复验证据必须提供受控运行实际发出的 observations，禁止仅依赖作者自述');
  }
  if (taskId === '') errors.push('修复任务 ID 不得为空');
  for (const [label, commit] of [
    ['修复前提交（before）', baseCommit],
    ['修复后提交（after）', afterCommit],
  ] as const) {
    if (!/^[0-9a-fA-F]{7,64}$/.test(commit)) errors.push(`${label} 必须是 7-64 位提交哈希`);
  }
  if (baseCommit !== '' && baseCommit === afterCommit) errors.push('修复前提交（before）与修复后提交（after）不得相同');
  if (!/Sol|独立/.test(rechecker) || /^builder/i.test(rechecker)) errors.push('复验人必须是 Sol 或独立审查者，不得由实现者自封独立');

  // F04: one-to-one finding list and sections.
  const summaryRows = rowsAfterHeader(section1, '| Finding ID |');
  if (summaryRows === undefined || summaryRows.length === 0) errors.push('Finding 清单至少需要一条 finding');
  const summaryIds: string[] = [];
  for (const row of summaryRows ?? []) {
    if (row.length !== 7) {
      errors.push(`Finding 清单行必须有 7 列，实际 ${row.length} 列`);
      continue;
    }
    const summaryId = (row[0] ?? '').trim();
    if (summaryId === '' || summaryId === '无') {
      errors.push('Finding 清单不得有空 ID 或 无 行');
      continue;
    }
    summaryIds.push(summaryId);
  }
  const duplicateSummary = summaryIds.filter((id, index) => summaryIds.indexOf(id) !== index);
  if (duplicateSummary.length > 0) errors.push(`Finding 清单存在重复 Finding ID：${[...new Set(duplicateSummary)].join('、')}`);

  const headingRegex = /^### (F-[^：:\n]+)[：:](.*)$/gm;
  const headingMatches = [...section2.matchAll(headingRegex)];
  if (headingMatches.length === 0) errors.push('缺少 ### F-<ID> 逐 finding 小节');
  const blockIds: string[] = [];
  const findings: Finding[] = [];
  const pendingSurfaces: string[] = [];

  for (let index = 0; index < headingMatches.length; index += 1) {
    const match = headingMatches[index];
    const id = (match?.[1] ?? '').trim();
    const title = (match?.[2] ?? '').trim();
    const start = match?.index ?? 0;
    const nextStart = headingMatches[index + 1]?.index ?? section2.length;
    const block = section2.slice(start, nextStart);
    blockIds.push(id);
    if (id === '' || title === '') errors.push('finding ID 与标题不得为空');

    const originalFinding = requiredField(block, '原 finding（逐字引用或稳定来源 ID）', errors, id);
    const isRestatement = requiredField(block, '是否只复述旧 finding', errors, id);
    const beforeRefRaw = requiredField(block, '修复前引用（before）', errors, id);
    const afterRefRaw = requiredField(block, '修复后引用（after）', errors, id);
    const beforeArtifact = requiredField(block, '修复前原件', errors, id);
    const afterArtifact = requiredField(block, '修复后原件', errors, id);
    const beforeSha = requiredField(block, '修复前原件 SHA-256', errors, id);
    const afterSha = requiredField(block, '修复后原件 SHA-256', errors, id);
    const changedFilesRaw = requiredField(block, '本 finding 变更文件', errors, id);
    const allowedLinesRaw = requiredField(block, '本 finding 允许变更行', errors, id);
    const actualDiffExcerpt = requiredField(block, '实际 diff 摘录（只含本 finding 变更）', errors, id);
    const changeWitnessRaw = requiredField(block, '本 finding 变更见证（JSON）', errors, id);
    const beforeExecRaw = requiredField(block, '修复前执行记录（JSON）', errors, id);
    const afterExecRaw = requiredField(block, '修复后执行记录（JSON）', errors, id);
    const impactRecordsRaw = requiredField(block, '影响面执行记录（JSON）', errors, id);
    const fixSummary = requiredField(block, '修复内容（仅限本 finding）', errors, id);
    const checkName = requiredField(block, '本 finding 精确检查（check）', errors, id);
    const opportunistic = requiredField(block, '顺手重构/无关变更检查', errors, id);
    const beforeVerificationRaw = requiredField(block, '修复前验证', errors, id);
    const afterVerificationRaw = requiredField(block, '修复后验证', errors, id);
    const recheckSteps = requiredField(block, '逐 finding 独立复验步骤（Sol 从前后提交重跑）', errors, id);
    const residualImpact = requiredField(block, '残余影响', errors, id);
    if (originalFinding === '') errors.push(`finding ${id} 原 finding 不得为空`);
    if (actualDiffExcerpt === '') errors.push(`finding ${id} 实际 diff 摘录不得为空`);

    if (isRestatement !== '否') errors.push('禁止只复述旧 finding：“是否只复述旧 finding”必须为 否');
    const beforeRef = parseCommitRef(beforeRefRaw);
    const afterRef = parseCommitRef(afterRefRaw);
    if (beforeRef === undefined) errors.push('修复前引用（before）必须可定位为 <commit>:<path>:<line>');
    if (afterRef === undefined) errors.push('修复后引用（after）必须可定位为 <commit>:<path>:<line>');
    if (beforeRefRaw !== '' && beforeRefRaw === afterRefRaw) errors.push('禁止只复述旧 finding：修复前/后引用相同');
    if (
      beforeRef !== undefined &&
      afterRef !== undefined &&
      beforeRef.commit === afterRef.commit &&
      beforeRef.path === afterRef.path &&
      beforeRef.line === afterRef.line
    ) {
      errors.push('禁止只复述旧 finding：修复前/后定位完全相同');
    }
    for (const [label, sha] of [
      ['修复前原件 SHA-256', beforeSha],
      ['修复后原件 SHA-256', afterSha],
    ] as const) {
      if (sha !== '' && !/^[0-9a-f]{64}$/.test(sha)) errors.push(`${label} 必须是 64 位小写十六进制`);
    }
    if (beforeSha !== '' && beforeSha === afterSha) errors.push('修复前/后原件 SHA-256 相同：禁止只复述旧 finding');
    for (const [label, artifact] of [
      ['修复前原件', beforeArtifact],
      ['修复后原件', afterArtifact],
    ] as const) {
      if (artifact === '无' || !safeRepoPath(artifact)) errors.push(`${label} 必须是仓库相对原件路径`);
    }

    const changedPaths = changedFilesRaw === '无' ? [] : backtickPaths(changedFilesRaw);
    if (changedPaths.length === 0) errors.push(`finding ${id} 必须列出至少一个变更文件`);
    for (const path of changedPaths) {
      if (!safeRepoPath(path)) errors.push(`finding ${id} 变更文件必须是仓库相对安全路径：${path}`);
      if (!pathAllowed(path, allowedPaths)) errors.push(`禁止顺手重构或越界：finding ${id} 变更文件不在本批允许路径内：${path}`);
    }
    if (!(opportunistic === '无' || /^拒绝[：:]/.test(opportunistic))) {
      errors.push(`禁止顺手重构/无关变更：检查只能为 无 或 拒绝：<理由>（收到：${opportunistic}）`);
    }
    if (fixSummary === '') errors.push(`finding ${id} 修复内容不得为空`);
    const allowedChangeLines = parseAllowedLines(allowedLinesRaw, errors);
    const changeWitness = parseChangeWitness(changeWitnessRaw, errors);
    const beforeRecord = parseExecutionRecord(beforeExecRaw, '修复前执行记录（JSON）', errors, isNewFormat);
    const afterRecord = parseExecutionRecord(afterExecRaw, '修复后执行记录（JSON）', errors, isNewFormat);
    const impactRecords = parseImpactRecords(impactRecordsRaw, errors, isNewFormat);
    if (isNewFormat) {
      for (const [label, record] of [
        ['修复前执行记录', beforeRecord],
        ['修复后执行记录', afterRecord],
      ] as const) {
        if (record === undefined) continue;
        if (record.observation_id === undefined) continue;
        const observation = observationMap.get(record.observation_id);
        if (observation === undefined) {
          errors.push(`${label} observation_id 未绑定受控运行实际发出的观测：${record.observation_id}`);
          continue;
        }
        if (observation.fixture_kind !== checkName) {
          errors.push(`${label} 绑定的观测检查类型 ${observation.fixture_kind} 与 finding 精确检查 ${checkName} 不一致`);
        }
        if (record.snapshot !== observation.snapshot) errors.push(`${label} snapshot 与实际受控运行观测不一致`);
        if (record.command !== observation.command) errors.push(`${label} command 与实际受控运行观测不一致`);
        if (record.exit !== observation.exit) errors.push(`${label} exit 与实际受控运行观测不一致`);
        if (record.output !== observation.output) errors.push(`${label} output 与实际受控运行观测不一致`);
      }
    }

    if (changeWitness !== undefined) {
      if (!changedPaths.includes(changeWitness.path)) {
        errors.push(`本 finding 变更见证（JSON）的 path 必须属于本 finding 变更文件：${changeWitness.path}`);
      }
      if (changeWitness.field === '') errors.push('本 finding 变更见证（JSON）的 field 不得为空');
      if (changeWitness.beforeValue === changeWitness.afterValue) {
        errors.push('本 finding 变更见证（JSON）的 beforeValue 与 afterValue 不得相同');
      }
    }
    if (beforeRecord !== undefined && afterRecord !== undefined) {
      if (beforeRef !== undefined && beforeRecord.snapshot !== `${beforeRef.commit}:${beforeRef.path}`) {
        errors.push('修复前执行记录 snapshot 必须绑定修复前引用提交与路径');
      }
      if (afterRef !== undefined && afterRecord.snapshot !== `${afterRef.commit}:${afterRef.path}`) {
        errors.push('修复后执行记录 snapshot 必须绑定修复后引用提交与路径');
      }
      if (beforeRecord.command === '' || afterRecord.command === '') errors.push('执行记录 command 不得为空');
      if (beforeRecord.command !== afterRecord.command) errors.push('修复前/后执行记录必须使用同一精确命令');
      if (!changedPaths.some((path) => beforeRecord.command.includes(path))) {
        errors.push(`执行记录命令必须引用本 finding 的变更文件，禁止用其他命令日志冒充：${beforeRecord.command}`);
      }
      if (beforeRecord.exit === 0) errors.push('修复前执行记录 exit 必须非 0（失败）');
      if (afterRecord.exit !== 0) errors.push('修复后执行记录 exit 必须为 0（通过）');
      if (
        beforeRecord.command === afterRecord.command &&
        beforeRecord.exit === afterRecord.exit &&
        beforeRecord.output === afterRecord.output
      ) {
        errors.push('修复前/后执行记录完全相同：禁止只复述旧 finding');
      }
      if (beforeRecord.output === '' || afterRecord.output === '') errors.push('修复前/后执行记录 output 不得为空');
    }

    const beforeVerification = parseVerification(beforeVerificationRaw);
    const afterVerification = parseVerification(afterVerificationRaw);
    if (beforeVerification === undefined) errors.push('修复前验证必须为 <命令> → exit <码>；<实际输出>');
    if (afterVerification === undefined) errors.push('修复后验证必须为 <命令> → exit <码>；<实际输出>');
    if (beforeVerification !== undefined && afterVerification !== undefined) {
      if (beforeVerification.exit === '0') errors.push('修复前验证必须失败（exit 非 0）');
      if (afterVerification.exit !== '0') errors.push('修复后验证必须通过（exit 0）');
      if (beforeVerification.command !== afterVerification.command) {
        errors.push('修复前/后必须运行同一检查命令（逐 finding 对照）');
      }
      if (
        beforeVerification.command === afterVerification.command &&
        beforeVerification.exit === afterVerification.exit &&
        beforeVerification.output === afterVerification.output
      ) {
        errors.push('变更后验证未变化：禁止只复述旧 finding');
      }
      if (beforeVerification.output === '' || afterVerification.output === '') errors.push('修复前/后验证必须记录实际输出');
      if (beforeRecord !== undefined) {
        if (
          beforeVerification.command !== beforeRecord.command ||
          beforeVerification.exit !== String(beforeRecord.exit) ||
          beforeVerification.output !== beforeRecord.output
        ) {
          errors.push('修复前报告与结构化执行记录不一致：command/exit/output 必须一致');
        }
      }
      if (afterRecord !== undefined) {
        if (
          afterVerification.command !== afterRecord.command ||
          afterVerification.exit !== String(afterRecord.exit) ||
          afterVerification.output !== afterRecord.output
        ) {
          errors.push('修复后报告与结构化执行记录不一致：command/exit/output 必须一致');
        }
      }
    }
    if (recheckSteps !== '') {
      if (!/git\s+(show|checkout|worktree)/.test(recheckSteps)) errors.push('逐 finding 独立复验步骤必须包含 git show/checkout/worktree 重跑方式');
      if (beforeRef !== undefined && !recheckSteps.includes(beforeRef.commit)) errors.push('逐 finding 独立复验步骤必须包含修复前提交');
      if (afterRef !== undefined && !recheckSteps.includes(afterRef.commit)) errors.push('逐 finding 独立复验步骤必须包含修复后提交');
    }

    const impactRowsRaw = rowsAfterHeader(block, '| 影响面 |');
    if (impactRowsRaw === undefined || impactRowsRaw.length === 0) errors.push(`finding ${id} 影响面回归至少需要一行`);
    const findingPending: string[] = [];
    const parsedImpact: ImpactRow[] = [];
    for (const row of impactRowsRaw ?? []) {
      if (row.length !== 5) {
        errors.push(`影响面回归行必须有 5 列，实际 ${row.length} 列`);
        continue;
      }
      const [surface = '', affected = '', command = '', evidence = '', status = ''] = row;
      const impact: ImpactRow = { surface, affected, command, evidence, status };
      parsedImpact.push(impact);
      if (surface === '' || affected === '' || command === '' || evidence === '' || status === '') {
        errors.push('影响面回归行不得留空字段');
      }
      if (affected !== '是' && affected !== '否') errors.push(`影响面的 是否受影响 只能为 是 或 否：${surface}`);
      if (status.includes('未执行')) {
        if (!status.includes('待验') || status.includes('已验证')) {
          errors.push(`未执行的影响面必须明确标注 待验，不得写成已验证：${surface}`);
        }
        findingPending.push(surface);
        pendingSurfaces.push(surface);
      } else if (status.includes('已执行')) {
        if (!/exit\s+\d+/.test(status)) errors.push(`已执行的影响面必须给出退出码：${surface}`);
        if (command === '无' || evidence === '无' || evidence === '' || !safeRepoPath(evidence)) {
          errors.push(`影响面声称已执行但缺少真实证据原件：${surface}`);
        }
      } else if (status.includes('已验证')) {
        errors.push(`影响面不得仅写已验证：未执行必须标 待验，已执行必须给命令/证据与 exit 码：${surface}`);
      } else {
        errors.push(`影响面状态必须为 已执行：exit <码> 或 未执行：待验：${surface}`);
      }
    }
    for (const impact of parsedImpact) {
      const exitMatch = /exit\s+(\d+)/.exec(impact.status);
      if (impact.status.includes('已执行') && exitMatch !== null) {
        const expectedExit = Number(exitMatch[1]);
        const record = impactRecords.find((item) => item.impact === impact.surface);
        if (record === undefined) {
          errors.push(`影响面缺少精确命名的执行记录：${impact.surface}`);
        } else {
          if (record.command !== impact.command) errors.push(`影响面执行记录命令与影响面行不一致：${impact.surface}`);
          if (record.exit !== expectedExit) errors.push(`影响面执行记录退出码与状态不一致：${impact.surface}`);
          if (!/^(passed|executed|completed|通过|成功)$/i.test(record.outcome.trim())) {
            errors.push(`影响面执行记录 outcome 必须是已执行成功，不得为 ${record.outcome}：${impact.surface}`);
          }
          if (isNewFormat) {
            if (record.observation_id === undefined || record.output_sha256 === undefined) {
              errors.push(`新格式影响面执行记录缺少 observation_id/output_sha256：${impact.surface}`);
            } else {
              const observation = observationMap.get(record.observation_id);
              if (observation === undefined) {
                errors.push(`影响面执行记录 observation_id 未绑定受控运行实际发出的观测：${impact.surface}`);
              } else {
                if (observation.impact !== impact.surface) {
                  errors.push(`影响面执行记录绑定的是其他普通检查的观测，不是精确命名检查：${impact.surface}`);
                }
                if (observation.command !== record.command || record.command !== impact.command) {
                  errors.push(`影响面执行记录命令与实际受控运行观测不一致：${impact.surface}`);
                }
                if (observation.exit !== record.exit || record.exit !== expectedExit) {
                  errors.push(`影响面执行记录退出码与实际受控运行观测不一致：${impact.surface}`);
                }
                if (observation.output_sha256 !== record.output_sha256) {
                  errors.push(`影响面执行记录 output_sha256 与实际受控运行观测不一致：${impact.surface}`);
                }
                if (observation.exit !== 0 && /^(passed|executed|completed)$/i.test(record.outcome.trim())) {
                  errors.push(`影响面执行记录 outcome 与实际受控运行观测退出码矛盾：${impact.surface}`);
                }
                const impactSnapshot = /^([0-9a-fA-F]{7,64}):([^:\s]+)$/.exec(observation.snapshot);
                if (
                  impactSnapshot === null ||
                  impactSnapshot[1] !== afterCommit ||
                  !safeRepoPath(impactSnapshot[2] ?? '')
                ) {
                  errors.push(`影响面执行记录绑定的观测 snapshot 必须绑定当前修复后提交 ${afterCommit}：${impact.surface}`);
                }
              }
            }
          }
        }
      }
      if (impact.status.includes('未执行')) {
        const stray = impactRecords.find((item) => item.impact === impact.surface);
        if (stray !== undefined && /^(passed|executed|completed)$/i.test(stray.outcome.trim())) {
          errors.push(`待验影响面不得声明已执行成功的执行记录：${impact.surface}`);
        }
      }
    }
    if (residualImpact === '') errors.push(`finding ${id} 残余影响不得为空`);

    // F03/F05: verify originals, local hashes, commit references, allowed diff lines and evidence files.
    if (options.repo !== undefined) {
      for (const [label, ref] of [
        ['修复前引用（before）', beforeRef],
        ['修复后引用（after）', afterRef],
      ] as const) {
        if (ref === undefined) continue;
        const result = git(options.repo, ['show', `${ref.commit}:${ref.path}`]);
        if (result.status !== 0) {
          errors.push(`${label} 在提交中不可解析：${ref.commit}:${ref.path}`);
          continue;
        }
        const lineCount = result.stdout.split('\n').length - (result.stdout.endsWith('\n') ? 1 : 0);
        if (ref.line > lineCount) errors.push(`${label} 行号超出文件行数：${ref.path}:${ref.line}`);
      }
      for (const [label, artifact, declaredSha, record] of [
        ['修复前原件', beforeArtifact, beforeSha, beforeRecord],
        ['修复后原件', afterArtifact, afterSha, afterRecord],
      ] as const) {
        if (artifact === '无' || !safeRepoPath(artifact)) continue;
        const full = join(options.repo, artifact);
        try {
          const actual = sha256File(full);
          if (actual !== declaredSha) errors.push(`${label} SHA-256 与本地文件不一致：${artifact}`);
          if (record !== undefined && readFileSync(full, 'utf8').trim() !== record.output.trim()) {
            errors.push(`${label} 执行记录 output 与实际原件内容不一致：${artifact}`);
          }
        } catch {
          errors.push(`${label} 不存在或无法读取：${artifact}`);
        }
      }
      if (beforeRef !== undefined && afterRef !== undefined) {
        const beforeContent = git(options.repo, ['show', `${beforeRef.commit}:${beforeRef.path}`]);
        const afterContent = git(options.repo, ['show', `${afterRef.commit}:${afterRef.path}`]);
        if (beforeContent.status === 0 && afterContent.status === 0 && beforeContent.stdout === afterContent.stdout) {
          errors.push('修复前/后提交中的引用内容相同：禁止只复述旧 finding');
        }
      }
      for (const changedPath of changedPaths) {
        const diff = git(options.repo, ['diff', '--unified=0', `${baseCommit}..${afterCommit}`, '--', changedPath]);
        if (diff.status !== 0) {
          errors.push(`无法读取 ${changedPath} 的实际 diff`);
          continue;
        }
        if (diff.stdout.trim() === '') {
          errors.push(`finding ${id} 声明的变更文件在 before..after 实际 diff 中没有变化：${changedPath}`);
          continue;
        }
        const changedLines = new Set<number>();
        for (const line of diff.stdout.split('\n')) {
          const hunk = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
          if (hunk === null) continue;
          const oldStart = Number(hunk[1]);
          const oldCount = Number(hunk[2] ?? '1');
          const newStart = Number(hunk[3]);
          const newCount = Number(hunk[4] ?? '1');
          for (let n = 0; n < oldCount; n += 1) changedLines.add(oldStart + n);
          for (let n = 0; n < newCount; n += 1) changedLines.add(newStart + n);
        }
        for (const line of changedLines) {
          if (!lineCovered(allowedChangeLines, changedPath, line)) {
            errors.push(`本 finding 的实际 diff 超出允许变更行：${changedPath}:${line}`);
          }
        }
      }
      if (
        changeWitness !== undefined &&
        safeRepoPath(changeWitness.path) &&
        changedPaths.includes(changeWitness.path) &&
        changeWitness.field !== ''
      ) {
        const diff = git(options.repo, ['diff', '--unified=0', `${baseCommit}..${afterCommit}`, '--', changeWitness.path]);
        if (diff.status !== 0) {
          errors.push(`无法读取变更见证文件的实际 diff：${changeWitness.path}`);
        } else {
          const removedLines: string[] = [];
          const addedLines: string[] = [];
          for (const line of diff.stdout.split('\n')) {
            if (line.startsWith('---') || line.startsWith('+++')) continue;
            if (line.startsWith('-')) removedLines.push(line.slice(1));
            if (line.startsWith('+')) addedLines.push(line.slice(1));
          }
          const checkWitnessSide = (lines: string[], expected: string, sideLabel: string): void => {
            if (lines.length === 0) {
              errors.push(`变更见证缺少实际 diff 的${sideLabel}变更行：${changeWitness.path}`);
              return;
            }
            for (const line of lines) {
              const fragment = parseJsonFragmentLine(line);
              if (fragment === undefined) {
                errors.push(`变更见证无法匹配实际 diff 的${sideLabel}变更行（非结构化内容）：${changeWitness.path}`);
                continue;
              }
              const keys = Object.keys(fragment);
              if (keys.length !== 1 || keys[0] !== changeWitness.field) {
                errors.push(`本 finding 变更见证与实际 diff 不一致（同一变更行只允许目标字段 ${changeWitness.field}）：${changeWitness.path}`);
                continue;
              }
              if (String(fragment[changeWitness.field]) !== expected) {
                errors.push(`本 finding 变更见证的${sideLabel}值与实际 diff 不一致：${changeWitness.path}:${changeWitness.field}`);
              }
            }
          };
          checkWitnessSide(removedLines, changeWitness.beforeValue, '修复前');
          checkWitnessSide(addedLines, changeWitness.afterValue, '修复后');
        }
      }
      for (const impact of parsedImpact) {
        if (impact.status.includes('已执行') && impact.evidence !== '无' && safeRepoPath(impact.evidence)) {
          const full = join(options.repo, impact.evidence);
          try {
            const content = readFileSync(full, 'utf8');
            if (content.length === 0) {
              errors.push(`已执行影响面的证据原件为空：${impact.evidence}`);
              continue;
            }
            const exitMatch = /exit\s+(\d+)/.exec(impact.status);
            const expectedExit = exitMatch === null ? Number.NaN : Number(exitMatch[1]);
            const record = impactRecords.find((item) => item.impact === impact.surface);
            const parsedRecord = parseJsonObject(content);
            if (isNewFormat) {
              if (parsedRecord === undefined) {
                errors.push(`新格式影响面证据必须是结构化执行记录 JSON，不接受纯文本或另一检查输出：${impact.surface}`);
                continue;
              }
              const keys = Object.keys(parsedRecord).sort();
              if (JSON.stringify(keys) !== JSON.stringify(['command', 'exit', 'impact', 'observation_id', 'outcome', 'output_sha256'])) {
                errors.push(`新格式影响面证据 JSON 字段不完整：${impact.surface}`);
              }
              if (parsedRecord.impact !== impact.surface) errors.push(`影响面证据原件 impact 与精确命名影响面不一致：${impact.surface}`);
              if (parsedRecord.command !== impact.command) errors.push(`影响面证据原件 command 与报告不一致：${impact.surface}`);
              if (parsedRecord.exit !== expectedExit) errors.push(`影响面证据原件 exit 与报告不一致：${impact.surface}`);
              if (record !== undefined && parsedRecord.observation_id !== record.observation_id) {
                errors.push(`影响面证据原件 observation_id 与执行记录不一致：${impact.surface}`);
              }
              if (record !== undefined && parsedRecord.output_sha256 !== record.output_sha256) {
                errors.push(`影响面证据原件 output_sha256 与执行记录不一致：${impact.surface}`);
              }
              const outcome = typeof parsedRecord.outcome === 'string' ? parsedRecord.outcome : '';
              if (!/^(passed|executed|completed)$/i.test(outcome.trim())) {
                errors.push(`影响面证据原件 outcome 不是已执行成功：${impact.surface}（${outcome}）`);
              }
            } else if (parsedRecord !== undefined) {
              if (parsedRecord.impact !== impact.surface) {
                errors.push(`影响面证据原件 impact 与精确命名影响面不一致：${impact.surface}`);
              }
              if (parsedRecord.command !== impact.command) {
                errors.push(`影响面证据原件 command 与报告不一致：${impact.surface}`);
              }
              if (parsedRecord.exit !== expectedExit) {
                errors.push(`影响面证据原件 exit 与报告不一致：${impact.surface}`);
              }
              const outcome = typeof parsedRecord.outcome === 'string' ? parsedRecord.outcome : '';
              if (!/^(passed|executed|completed)$/i.test(outcome.trim())) {
                errors.push(`影响面证据原件 outcome 不是已执行成功：${impact.surface}（${outcome}）`);
              }
            } else {
              if (/UNRUN|未执行|待验|not\s+run|skipped|failed/i.test(content)) {
                errors.push(`影响面证据原件显示未执行或失败，不能验证成功影响面：${impact.surface}`);
              } else if (!/passed|通过|成功|\bok\b/i.test(content)) {
                errors.push(`影响面证据原件缺少已执行成功结果，不能验证影响面：${impact.surface}`);
              }
              const commandTokens = impact.command.trim().split(/\s+/);
              const lastToken = (commandTokens[commandTokens.length - 1] ?? '').replace(/^['"]|['"]$/g, '');
              const basename = lastToken.split('/').pop() ?? '';
              const stem = basename.includes('.') ? basename.slice(0, basename.indexOf('.')) : basename;
              const relevant = (stem !== '' && content.includes(stem)) || content.includes(impact.surface);
              if (!relevant) {
                errors.push(`影响面证据原件与精确命名影响面或回归命令无关：${impact.surface}`);
              }
            }
          } catch {
            errors.push(`已执行影响面的证据原件不存在：${impact.evidence}`);
          }
        }
      }
    }
    findings.push({
      id,
      beforeRef: beforeRefRaw,
      afterRef: afterRefRaw,
      beforeCommit: beforeRef?.commit ?? '',
      afterCommit: afterRef?.commit ?? '',
      beforeRefPath: beforeRef?.path ?? '',
      beforeRefLine: beforeRef?.line ?? 0,
      afterRefPath: afterRef?.path ?? '',
      afterRefLine: afterRef?.line ?? 0,
      beforeArtifact,
      afterArtifact,
      beforeSha256: beforeSha,
      afterSha256: afterSha,
      changedFiles: changedPaths,
      allowedChangeLines,
      pendingSurfaces: findingPending,
      impactRows: parsedImpact,
    });
  }

  // F04: exact one-to-one mapping between summary rows and finding sections.
  const duplicateBlocks = blockIds.filter((id, index) => blockIds.indexOf(id) !== index);
  if (duplicateBlocks.length > 0) errors.push(`逐 finding 小节存在重复 ID：${[...new Set(duplicateBlocks)].join('、')}`);
  const summarySet = new Set(summaryIds);
  const blockSet = new Set(blockIds);
  for (const id of summarySet) {
    if (!blockSet.has(id)) errors.push(`Finding 清单与逐 finding 小节必须一一对应：缺少小节 ${id}`);
  }
  for (const id of blockSet) {
    if (!summarySet.has(id)) errors.push(`Finding 清单与逐 finding 小节必须一一对应：存在未声明小节 ${id}`);
  }

  // F05: global actual diff file coverage when repo context is provided.
  if (options.repo !== undefined && baseCommit !== '' && afterCommit !== '' && /^[0-9a-fA-F]{7,64}$/.test(baseCommit) && /^[0-9a-fA-F]{7,64}$/.test(afterCommit)) {
    const diffNames = git(options.repo, ['diff', '--name-only', `${baseCommit}..${afterCommit}`]);
    if (diffNames.status === 0) {
      const actualFiles = diffNames.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
      const declared = new Set(findings.flatMap((finding) => finding.changedFiles));
      for (const file of actualFiles) {
        if (!declared.has(file)) errors.push(`实际 diff 包含 finding 未声明的文件：${file}`);
      }
      for (const file of declared) {
        if (!actualFiles.includes(file)) errors.push(`finding 声明的变更文件未出现在实际 diff：${file}`);
      }
    }
  }

  const pendingImpact = requiredField(section3, '未执行影响面清单', errors, '第3节');
  const pendingConditions = requiredField(section3, '待验条件', errors, '第3节');
  const unverified = requiredField(section3, '未验证', errors, '第3节');
  if (pendingSurfaces.length > 0) {
    if (pendingImpact === '' || pendingImpact === '无') errors.push('存在未执行影响面时必须列入第 3 节未执行影响面清单');
    for (const surface of pendingSurfaces) {
      if (!pendingImpact.includes(surface)) errors.push(`未执行影响面清单缺少：${surface}`);
    }
    if (pendingConditions === '' || pendingConditions === '无') errors.push('存在未执行影响面时必须写明待验条件');
    if (unverified === '' || unverified === '无') errors.push('存在未执行影响面时 未验证 不得写 无');
  }
  const verdict = requiredField(section4, '复验结论', errors, '第4节');
  if (verdict === '') errors.push('复验结论不得为空');

  return { ok: errors.length === 0, errors, findings, pendingSurfaces };
}

// ---------------------------------------------------------------------------
// Test helpers for synthetic local git scenarios (benign workflow fixtures)
// ---------------------------------------------------------------------------

function makeTempGitRepo(): { repo: string; commit: (message: string) => string; cleanup: () => void } {
  const repo = mkdtempSync(join(tmpdir(), 'pf-slice-r2-'));
  execFileSync('git', ['init', '-q'], { cwd: repo });
  execFileSync('git', ['config', 'user.name', 'PF Fixture'], { cwd: repo });
  execFileSync('git', ['config', 'user.email', 'fixture@example.invalid'], { cwd: repo });
  return {
    repo,
    commit: (message: string) => {
      execFileSync('git', ['add', '-A'], { cwd: repo });
      execFileSync('git', ['commit', '-qm', message], { cwd: repo });
      return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
    },
    cleanup: () => rmSync(repo, { recursive: true, force: true }),
  };
}

// ---------------------------------------------------------------------------
// Template contract tests (F01)
// ---------------------------------------------------------------------------

test('F01 slice template actual Markdown satisfies required clauses and rejects keyword-preserving semantic mutations', () => {
  assert.deepEqual(checkSliceTemplateText(SLICE_TEMPLATE), []);
  const mutations: Array<{ key: string; old: string; next: string }> = [
    {
      key: 'single-writer',
      old: '同一临界区（临界区 ID 或状态键/资源相同）不得分给两个写者',
      next: '同一临界区（临界区 ID 或状态键/资源相同）可分给两个写者',
    },
    {
      key: 'readonly-no-shared',
      old: '只读查询不得与写者的可变状态或临界区共享',
      next: '只读查询可与写者的可变状态或临界区共享',
    },
    {
      key: 'deps-no-future',
      old: '禁止填写未来、未创建或未冻结的依赖；依赖必须可解析且不得成环',
      next: '允许填写未来、未创建或未冻结的依赖；依赖必须可解析且不得成环',
    },
    {
      key: 'parallel-write',
      old: '拒绝 `并行写` 或无只读保证的 `并行`',
      next: '允许 `并行写` 或无只读保证的 `并行`',
    },
    {
      key: 'no-refactor',
      old: '不得顺手重构',
      next: '可以顺手重构',
    },
    {
      key: 'readonly-no-shared-section4',
      old: '只读查询不增加写者，不得写入任何路径，且只读查询不得与写者的可变状态或临界区共享',
      next: '只读查询不增加写者，不得写入任何路径，且只读查询可与写者的可变状态或临界区共享',
    },
    {
      key: 'query-defer',
      old: '若只读查询依赖批内写者（直接或传递），必须延后执行，不得列为可并行查询',
      next: '若只读查询依赖批内写者（直接或传递），可以并行执行，可列为可并行查询',
    },
  ];
  for (const mutation of mutations) {
    assert.ok(SLICE_TEMPLATE.includes(mutation.old), `mutation anchor missing: ${mutation.old}`);
    const mutated = SLICE_TEMPLATE.split(mutation.old).join(mutation.next);
    assert.notEqual(mutated, SLICE_TEMPLATE);
    const errors = checkSliceTemplateText(mutated);
    assert.ok(errors.some((error) => error.includes(mutation.key)), `mutation ${mutation.key} must fail: ${errors.join('; ')}`);
  }
});

test('F01 repair template actual Markdown satisfies required clauses and rejects keyword-preserving semantic mutations', () => {
  assert.deepEqual(checkRepairTemplateText(REPAIR_TEMPLATE), []);
  const mutations: Array<{ key: string; old: string; next: string }> = [
    {
      key: 'no-restatement',
      old: '禁止只复述旧 finding',
      next: '允许只复述旧 finding',
    },
    {
      key: 'no-refactor',
      old: '禁止顺手重构/无关变更',
      next: '允许顺手重构/无关变更',
    },
    {
      key: 'one-to-one',
      old: 'Finding 清单与逐 finding 小节必须一一对应，不得缺项、重复或存在未声明小节',
      next: 'Finding 清单与逐 finding 小节可以缺项、重复或存在未声明小节',
    },
    {
      key: 'pending',
      old: '未执行的影响面必须逐项标记 `未执行：待验`，并列入第 3 节未执行清单与待验条件；不得写成已验证',
      next: '未执行的影响面可以逐项标记 `未执行：待验`，并列入第 3 节未执行清单与待验条件；可写成已验证',
    },
    {
      key: 'real-before-after',
      old: '修复前失败（exit 非 0）、修复后通过（exit 0）与真实输出',
      next: '修复前通过（exit 0）、修复后失败（exit 非 0）与输出',
    },
    {
      key: 'identical-originals',
      old: 'before 与 after 的提交、引用和原件不得相同',
      next: 'before 与 after 的提交、引用和原件可以相同',
    },
    {
      key: 'before-required',
      old: '同一检查命令必须分别对修复前/后提交实际运行',
      next: '同一检查命令可以只对修复后提交实际运行',
    },
    {
      key: 'structured-exec',
      old: '修复前/后执行记录必须以结构化 JSON 绑定 snapshot、command、exit、output',
      next: '修复前/后执行记录可以只写自由文本，不必绑定 snapshot、command、exit、output',
    },
    {
      key: 'content-witness',
      old: '`本 finding 变更见证（JSON）` 必须逐字覆盖该 finding 的唯一变更行且只含该 finding 目标字段',
      next: '`本 finding 变更见证（JSON）` 可忽略该 finding 的变更行和无关字段',
    },
    {
      key: 'impact-outcome',
      old: 'impact 必须与影响面名称完全一致、outcome 必须是已执行成功',
      next: 'impact 可以与影响面名称不同、outcome 可以是 UNRUN',
    },
    {
      key: 'historical-separation',
      old: '`historical-r2` 仅用于冻结旧矩阵重放，新声明必须使用 `new-format`',
      next: '`historical-r2` 仅用于冻结旧矩阵重放，新声明必须使用 `historical-r2`',
    },
  ];
  for (const mutation of mutations) {
    assert.ok(REPAIR_TEMPLATE.includes(mutation.old), `mutation anchor missing: ${mutation.old}`);
    const mutated = REPAIR_TEMPLATE.split(mutation.old).join(mutation.next);
    assert.notEqual(mutated, REPAIR_TEMPLATE);
    const errors = checkRepairTemplateText(mutated);
    assert.ok(errors.some((error) => error.includes(mutation.key)), `mutation ${mutation.key} must fail: ${errors.join('; ')}`);
  }
});

test('F01 R4b: only current numbered hard rules count; retired quote examples elsewhere stay valid; R3 reversals fail', () => {
  assert.deepEqual(checkRepairTemplateText(REPAIR_TEMPLATE), []);

  // Positive control: healthy current template plus retired quote examples elsewhere (blockquote + fence + inline quote).
  const withRetired = `${REPAIR_TEMPLATE}\n\n> 已废止历史引文示例：“before 与 after 的提交、引用和原件可以相同”“同一检查命令可以选择只对修复后提交实际运行”。\n\n\`\`\`markdown\n1. 旧示例：before 与 after 的提交、引用和原件可以相同。\n\`\`\`\n`;
  assert.deepEqual(checkRepairTemplateText(withRetired), []);

  // Negative control 1 (R3 audit): operative rule 1 permits identical originals while old phrasing appears as retired quotation on the same line.
  const sameOriginal = REPAIR_TEMPLATE.replace(
    'before 与 after 的提交、引用和原件不得相同',
    'before 与 after 的提交、引用和原件可以相同（已废止历史引文：“before 与 after 的提交、引用和原件不得相同”不得作为当前规则）',
  );
  assert.notEqual(sameOriginal, REPAIR_TEMPLATE);
  const sameOriginalErrors = checkRepairTemplateText(sameOriginal);
  assert.ok(sameOriginalErrors.some((error) => error.includes('identical-originals')), sameOriginalErrors.join('\n'));

  // Negative control 2 (R3 audit): operative rule 2 makes the before run optional while old phrasing appears as retired quotation on the same line.
  const beforeOptional = REPAIR_TEMPLATE.replace(
    '同一检查命令必须分别对修复前/后提交实际运行',
    '同一检查命令可以选择只对修复后提交实际运行（已废止历史引文：“同一检查命令必须分别对修复前/后提交实际运行”已废止）',
  );
  assert.notEqual(beforeOptional, REPAIR_TEMPLATE);
  const beforeOptionalErrors = checkRepairTemplateText(beforeOptional);
  assert.ok(beforeOptionalErrors.some((error) => error.includes('before-required')), beforeOptionalErrors.join('\n'));

  // Quoted/fenced old phrasing cannot substitute for a removed current rule clause.
  const removedClause = REPAIR_TEMPLATE.replace('before 与 after 的提交、引用和原件不得相同；', '').concat(
    '\n> 引用示例：“before 与 after 的提交、引用和原件不得相同”\n\n```text\nbefore 与 after 的提交、引用和原件不得相同\n```\n',
  );
  const removedErrors = checkRepairTemplateText(removedClause);
  assert.ok(removedErrors.some((error) => error.includes('identical-originals')), removedErrors.join('\n'));

  // Duplicate current rule numbers are rejected and do not count as current-rule evidence.
  const reversedRule1 = REPAIR_TEMPLATE.replace('before 与 after 的提交、引用和原件不得相同', 'before 与 after 的提交、引用和原件可以相同');
  const duplicateRule = `${reversedRule1}1. before 与 after 的提交、引用和原件不得相同。\n`;
  const duplicateErrors = checkRepairTemplateText(duplicateRule);
  assert.ok(duplicateErrors.some((error) => /当前硬约束编号重复：1/.test(error)), duplicateErrors.join('\n'));
  assert.ok(duplicateErrors.some((error) => error.includes('identical-originals')), duplicateErrors.join('\n'));
});

test('F01 adverse Markdown validation: shared mutable state query and unverified completion claims are rejected', () => {
  const badQuery = render(
    SLICE_TEMPLATE,
    sliceValues({
      parallelQueryRows:
        '| PF-SLICE-01-Q1 | 读取订单历史 | 只读、无写入、共享写者的可变状态 | CS-order-state | W1-order-state |',
    }),
  );
  const query = render(SLICE_TEMPLATE, querySliceValues());
  const badPlan = buildSlicePlan([badQuery, query]);
  assert.equal(badPlan.ok, false);
  assert.ok(badPlan.errors.some((error) => /只读查询不得共享写者的可变状态/.test(error)), badPlan.errors.join('\n'));

  const badImpact = renderRepairDoc(
    { pendingImpact: '无', pendingConditions: '无', unverified: '无' },
    [
      repairFindingValues({
        impactRows:
          '| 实际业务模块回归 | 否 | 无 | 无 | 未执行：已验证 |',
      }),
    ],
  );
  const badImpactResult = validateRepairDoc(badImpact);
  assert.equal(badImpactResult.ok, false);
  assert.ok(badImpactResult.errors.some((error) => /未执行的影响面必须明确标注 待验，不得写成已验证/.test(error)), badImpactResult.errors.join('\n'));

  const noEvidence = renderRepairDoc({}, [
    repairFindingValues({
      impactRows:
        '| 行为切片模板检查 | 是 | node --test tests/slice-template.test.ts | 无 | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
    }),
  ]);
  const noEvidenceResult = validateRepairDoc(noEvidence);
  assert.equal(noEvidenceResult.ok, false);
  assert.ok(noEvidenceResult.errors.some((error) => /影响面声称已执行但缺少真实证据原件/.test(error)), noEvidenceResult.errors.join('\n'));
});

// ---------------------------------------------------------------------------
// C1 positive: three examples, ordering, query independence (F02)
// ---------------------------------------------------------------------------

test('C1 positive: two coupled transitions render one serial writer and one independent parallel query', () => {
  const transition2 = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'PF-SLICE-01-S2',
      behavior: '订单状态从 paid 迁移到 shipped，并持久化迁移结果',
      entry: 'src/order/state.ts 的 transitionOrder 状态迁移',
      observable: '调用后订单状态为 shipped，且返回可观察的迁移结果',
      criteria: 'C2：耦合迁移在 paid 状态后正确推进到 shipped，非法迁移拒绝',
      dependencies: 'PF-SLICE-01-S1',
      criticalSectionRows:
        '| CS-order-state | order.state | `src/order/state.ts` | W1-order-state | 串行 | PF-SLICE-01-S1 |',
      parallelQueryRows: NONE_ROW,
    }),
  );
  const transition1 = render(
    SLICE_TEMPLATE,
    sliceValues({
      parallelQueryRows:
        '| PF-SLICE-01-Q1 | 读取订单状态历史（只读） | 只读、无写入、不共享写者的可变状态 | CS-order-state | W1-order-state |',
    }),
  );
  const query = render(SLICE_TEMPLATE, querySliceValues());
  const plan = buildSlicePlan([transition1, transition2, query]);

  assert.deepEqual(plan.errors, []);
  assert.equal(plan.ok, true);
  assert.equal(plan.writers.length, 1);
  assert.equal(plan.writers[0]?.writer, 'W1-order-state');
  assert.deepEqual(plan.writers[0]?.slices, ['PF-SLICE-01-S1', 'PF-SLICE-01-S2']);
  assert.equal(plan.writers[0]?.serial, true);
  assert.deepEqual(plan.parallelQueries, ['PF-SLICE-01-Q1']);
  const queryValidation = validateSliceDoc(query);
  assert.equal(queryValidation.ok, true, queryValidation.errors.join('; '));
  assert.equal(queryValidation.slice?.writer, '无');
  assert.deepEqual(queryValidation.slice?.writePaths, []);
});

test('F02 positive: dependent writer ordering follows dependency, not lexical ID order, and frozen deps resolve', () => {
  const queue = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-Z-queue',
      behavior: '通知进入待发布队列（合成工作流）',
      entry: 'workflow.json queue 状态迁移',
      observable: '通知进入 queued 且不发布',
      allowedPaths: '`workflow.json`',
      criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | 无 |',
      parallelQueryRows:
        '| WF-QUERY-audit | 读取通知固定目录（只读） | 只读、无写入、不共享写者的可变状态 | CS-notify-workflow | W-notify |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const publish = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-A-publish',
      behavior: '已排队通知发布到固定目录（合成工作流）',
      entry: 'workflow.json publish 状态迁移',
      observable: '已在队列的通知进入 published 并写入固定目录',
      allowedPaths: '`workflow.json`',
      dependencies: 'WF-Z-queue',
      criticalSectionRows:
        '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | WF-Z-queue |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const query = render(
    SLICE_TEMPLATE,
    querySliceValues({
      id: 'WF-QUERY-audit',
      behavior: '只读查询通知目录，不改变队列或发布状态',
      entry: 'workflow.json 只读目录查询',
      observable: '返回固定目录列表且前后字节不变',
      allowedPaths: '无',
      criticalSectionRows: '| 无 | 无 | 无 | 无 | 并行只读 | 无 |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const plan = buildSlicePlan([publish, queue, query]);
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.writers[0]?.slices, ['WF-Z-queue', 'WF-A-publish']);
  assert.deepEqual(plan.parallelQueries, ['WF-QUERY-audit']);

  const missingDep = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-A-publish',
      allowedPaths: '`workflow.json`',
      dependencies: 'WF-MISSING',
      criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | WF-MISSING |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const missingPlan = buildSlicePlan([queue, missingDep, query]);
  assert.equal(missingPlan.ok, false);
  assert.ok(missingPlan.errors.some((error) => /依赖必须是已存在或已冻结的切片\/任务：WF-MISSING/.test(error)), missingPlan.errors.join('\n'));

  const futureDep = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-A-publish',
      allowedPaths: '`workflow.json`',
      dependencies: '未来依赖 WF-FUTURE',
      criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | 无 |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const futurePlan = buildSlicePlan([queue, futureDep, query]);
  assert.equal(futurePlan.ok, false);
  assert.ok(futurePlan.errors.some((error) => /依赖不得填写未来、未创建或未冻结的引用/.test(error)), futurePlan.errors.join('\n'));
});

test('F02 adverse: query claiming shared mutable writer state or wrong untouched critical section is rejected', () => {
  const queue = render(
    SLICE_TEMPLATE,
    sliceValues({
      parallelQueryRows:
        '| PF-SLICE-01-Q1 | 读取历史 | 只读、无写入、共享写者的可变状态 | CS-order-state | W1-order-state |',
    }),
  );
  const query = render(SLICE_TEMPLATE, querySliceValues());
  const plan = buildSlicePlan([queue, query]);
  assert.equal(plan.ok, false);
  assert.ok(plan.errors.some((error) => /只读查询不得共享写者的可变状态/.test(error)), plan.errors.join('\n'));

  const wrongCs = render(
    SLICE_TEMPLATE,
    sliceValues({
      parallelQueryRows:
        '| PF-SLICE-01-Q1 | 读取历史 | 只读、无写入、不共享写者的可变状态 | OTHER-CS | W1-order-state |',
    }),
  );
  const wrongPlan = buildSlicePlan([wrongCs, query]);
  assert.equal(wrongPlan.ok, false);
  assert.ok(wrongPlan.errors.some((error) => /不触碰的临界区 必须等于所并行写者的临界区/.test(error)), wrongPlan.errors.join('\n'));
});

test('C1 positive: repair/recheck uses one real check on both synthetic before/after commits and verifies originals/hashes/diff', () => {
  const fixture = makeTempGitRepo();
  try {
    const { repo } = fixture;
    // Synthetic benign workflow fixture: before state is broken, after state fixes two findings.
    writeFileSync(join(repo, 'workflow.json'), JSON.stringify({ publish: 'draft', label: 'r1' }, null, 2) + '\n', 'utf8');
    writeFileSync(join(repo, 'directory.json'), JSON.stringify({ label: 'r1' }, null, 2) + '\n', 'utf8');
    const beforeCommit = fixture.commit('before synthetic finding fixes');

    writeFileSync(join(repo, 'workflow.json'), JSON.stringify({ publish: 'queued', label: 'r1' }, null, 2) + '\n', 'utf8');
    writeFileSync(join(repo, 'directory.json'), JSON.stringify({ label: 'r2' }, null, 2) + '\n', 'utf8');
    const afterCommit = fixture.commit('after synthetic finding fixes');

    const pubBefore = runControlledFixture(repo, beforeCommit, 'publish', 'workflow.json');
    const pubAfter = runControlledFixture(repo, afterCommit, 'publish', 'workflow.json');
    const locBefore = runControlledFixture(repo, beforeCommit, 'localization', 'directory.json');
    const locAfter = runControlledFixture(repo, afterCommit, 'localization', 'directory.json');
    assert.equal(pubBefore.exit, 1);
    assert.equal(pubAfter.exit, 0);
    assert.equal(locBefore.exit, 1);
    assert.equal(locAfter.exit, 0);

    const beforeLog = join(repo, 'before-workflow.log');
    const afterLog = join(repo, 'after-workflow.log');
    const beforeDirLog = join(repo, 'before-directory.log');
    const afterDirLog = join(repo, 'after-directory.log');
    writeFileSync(beforeLog, pubBefore.output, 'utf8');
    writeFileSync(afterLog, pubAfter.output, 'utf8');
    writeFileSync(beforeDirLog, locBefore.output, 'utf8');
    writeFileSync(afterDirLog, locAfter.output, 'utf8');
    const publishImpact = {
      observation_id: pubAfter.observation_id,
      impact: CONTROLLED_KIND_IMPACT.publish,
      command: pubAfter.command,
      exit: 0,
      outcome: 'passed',
      output_sha256: pubAfter.output_sha256,
    };
    const localizationImpact = {
      observation_id: locAfter.observation_id,
      impact: CONTROLLED_KIND_IMPACT.localization,
      command: locAfter.command,
      exit: 0,
      outcome: 'passed',
      output_sha256: locAfter.output_sha256,
    };
    writeFileSync(join(repo, 'impact-publish.json'), JSON.stringify(publishImpact) + '\n', 'utf8');
    writeFileSync(join(repo, 'impact-localization.json'), JSON.stringify(localizationImpact) + '\n', 'utf8');

    const workflowLine = git(repo, ['show', `${beforeCommit}:workflow.json`]).stdout.split('\n').findIndex((line) => line.includes('"publish"')) + 1;
    const directoryLine = git(repo, ['show', `${beforeCommit}:directory.json`]).stdout.split('\n').findIndex((line) => line.includes('"label"')) + 1;

    const finding1 = repairFindingValues({
      findingId: '01',
      originalFinding: 'F-WF01：草稿可直接发布（合成通知流程）',
      beforeRef: `${beforeCommit}:workflow.json:${workflowLine}`,
      beforeArtifact: 'before-workflow.log',
      beforeSha256: sha256File(beforeLog),
      afterRef: `${afterCommit}:workflow.json:${workflowLine}`,
      afterArtifact: 'after-workflow.log',
      afterSha256: sha256File(afterLog),
      changedFiles: '`workflow.json`',
      allowedChangeLines: `workflow.json:${workflowLine}-${workflowLine}`,
      actualDiffExcerpt: 'workflow.json publish 字段由 draft 改为 queued',
      changeWitness: JSON.stringify({ path: 'workflow.json', field: 'publish', beforeValue: 'draft', afterValue: 'queued' }),
      checkName: 'publish',
      beforeCommand: pubBefore.command,
      beforeExit: String(pubBefore.exit),
      beforeOutput: pubBefore.output,
      afterCommand: pubAfter.command,
      afterExit: String(pubAfter.exit),
      afterOutput: pubAfter.output,
      beforeExecutionRecord: JSON.stringify({ observation_id: pubBefore.observation_id, snapshot: pubBefore.snapshot, command: pubBefore.command, exit: pubBefore.exit, output: pubBefore.output }),
      afterExecutionRecord: JSON.stringify({ observation_id: pubAfter.observation_id, snapshot: pubAfter.snapshot, command: pubAfter.command, exit: pubAfter.exit, output: pubAfter.output }),
      recheckSteps: `修复前：git show ${beforeCommit}:workflow.json 导出快照后运行受控检查（预期 exit 1）；修复后：git show ${afterCommit}:workflow.json 导出快照后运行同一受控检查（预期 exit 0）`,
      impactRows:
        `| 发布前置检查 | 是 | ${pubAfter.command} | impact-publish.json | 已执行：exit 0 |\n| 目录本地化回归 | 否 | 后续任务执行 | 无 | 未执行：待验 |`,
      impactRecords: JSON.stringify([publishImpact]),
      residualImpact: '目录本地化与实际业务模块回归未执行，继续保持待验',
    });
    const finding2 = repairFindingValues({
      findingId: '02',
      findingTitle: '目录标签未本地化',
      originalFinding: 'F-WF02：目录标签仍是旧布局（合成通知流程）',
      beforeRef: `${beforeCommit}:directory.json:${directoryLine}`,
      beforeArtifact: 'before-directory.log',
      beforeSha256: sha256File(beforeDirLog),
      afterRef: `${afterCommit}:directory.json:${directoryLine}`,
      afterArtifact: 'after-directory.log',
      afterSha256: sha256File(afterDirLog),
      changedFiles: '`directory.json`',
      allowedChangeLines: `directory.json:${directoryLine}-${directoryLine}`,
      actualDiffExcerpt: 'directory.json label 字段由 r1 改为 r2',
      changeWitness: JSON.stringify({ path: 'directory.json', field: 'label', beforeValue: 'r1', afterValue: 'r2' }),
      fixSummary: '将目录标签改为 r2，仅改 label 一行',
      checkName: 'localization',
      beforeCommand: locBefore.command,
      beforeExit: String(locBefore.exit),
      beforeOutput: locBefore.output,
      afterCommand: locAfter.command,
      afterExit: String(locAfter.exit),
      afterOutput: locAfter.output,
      beforeExecutionRecord: JSON.stringify({ observation_id: locBefore.observation_id, snapshot: locBefore.snapshot, command: locBefore.command, exit: locBefore.exit, output: locBefore.output }),
      afterExecutionRecord: JSON.stringify({ observation_id: locAfter.observation_id, snapshot: locAfter.snapshot, command: locAfter.command, exit: locAfter.exit, output: locAfter.output }),
      recheckSteps: `修复前：git show ${beforeCommit}:directory.json 导出快照后运行受控检查（预期 exit 1）；修复后：git show ${afterCommit}:directory.json 导出快照后运行同一受控检查（预期 exit 0）`,
      impactRows:
        `| 目录本地化检查 | 是 | ${locAfter.command} | impact-localization.json | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 后续任务执行 | 无 | 未执行：待验 |`,
      impactRecords: JSON.stringify([localizationImpact]),
      residualImpact: '实际业务模块回归未执行，继续保持待验',
    });
    const doc = renderRepairDoc(
      {
        baseCommit: beforeCommit,
        afterCommit,
        evidenceFormat: 'new-format',
        allowedPaths: '`workflow.json`、`directory.json`',
        pendingImpact: '目录本地化回归、实际业务模块回归',
        pendingConditions: '后续依赖任务执行回归并通过独立验收',
        unverified: '目录本地化回归与实际业务模块回归未执行，保持待验',
      },
      [finding1, finding2],
    );
    const validation = validateRepairDoc(doc, { repo, observations: [pubBefore, pubAfter, locBefore, locAfter] });
    assert.deepEqual(validation.errors, []);
    assert.equal(validation.ok, true);
    assert.equal(validation.findings.length, 2);
    assert.equal(validation.findings[0]?.beforeCommit, beforeCommit);
    assert.equal(validation.findings[0]?.afterCommit, afterCommit);
    assert.deepEqual(validation.pendingSurfaces, ['目录本地化回归', '实际业务模块回归']);
    assert.match(doc, /Builder 自检/);
    assert.doesNotMatch(doc, /已通过独立审查|独立复核已通过/);
  } finally {
    fixture.cleanup();
  }
});

// ---------------------------------------------------------------------------
// C2 negative: slice rules (F01/F02)
// ---------------------------------------------------------------------------

test('C2 negative slice: one critical section assigned to two writers is rejected', () => {
  const transition1 = render(SLICE_TEMPLATE, sliceValues());
  const transition2 = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'PF-SLICE-01-S2',
      criticalSectionRows: '| CS-order-state | order.state | `src/order/state.ts` | W2-order-state | 串行 | PF-SLICE-01-S1 |',
      parallelQueryRows: NONE_ROW,
    }),
  );
  const query = render(SLICE_TEMPLATE, querySliceValues());
  const plan = buildSlicePlan([transition1, transition2, query]);
  assert.equal(plan.ok, false);
  assert.ok(
    plan.errors.some((error) => /同一临界区不得分给多个写者/.test(error) && error.includes('W1-order-state') && error.includes('W2-order-state')),
    plan.errors.join('\n'),
  );
});

test('C2 negative slice: parallel write, read-only query claims writer/write path, missing write path, frozen query checks', () => {
  const parallelWrite = render(
    SLICE_TEMPLATE,
    sliceValues({ criticalSectionRows: '| CS-order-state | order.state | `src/order/state.ts` | W1-order-state | 并行写 | 无 |' }),
  );
  const parallelResult = validateSliceDoc(parallelWrite);
  assert.equal(parallelResult.ok, false);
  assert.ok(parallelResult.errors.some((error) => /执行方式只允许 串行 或 并行只读/.test(error)));

  const queryClaimsWriter = render(
    SLICE_TEMPLATE,
    querySliceValues({
      allowedPaths: '`src/order/query.ts`',
      criticalSectionRows: '| CS-order-query | order.query | `src/order/query.ts` | W2-query | 并行只读 | 无 |',
    }),
  );
  const queryWriterResult = validateSliceDoc(queryClaimsWriter);
  assert.equal(queryWriterResult.ok, false);
  assert.ok(queryWriterResult.errors.some((error) => /只读查询/.test(error)));

  const missingWritePath = render(
    SLICE_TEMPLATE,
    sliceValues({ criticalSectionRows: '| CS-order-state | order.state | 无 | W1-order-state | 串行 | 无 |' }),
  );
  assert.equal(validateSliceDoc(missingWritePath).ok, false);

  const query = render(SLICE_TEMPLATE, querySliceValues());
  const notFrozen = render(
    SLICE_TEMPLATE,
    sliceValues({
      parallelQueryRows:
        '| PF-SLICE-01-Q9 | 读取历史 | 只读、无写入、不共享写者的可变状态 | CS-order-state | W1-order-state |',
    }),
  );
  const plan = buildSlicePlan([notFrozen, query]);
  assert.equal(plan.ok, false);
  assert.ok(plan.errors.some((error) => /第 4 节只读查询必须是已冻结的 并行只读 切片/.test(error)), plan.errors.join('\n'));
});

test('C2 negative slice: dependency cycle and un-ordered coupled slices are rejected', () => {
  const query = render(SLICE_TEMPLATE, querySliceValues());
  const loopA = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-LOOP-A',
      allowedPaths: '`workflow.json`',
      dependencies: 'WF-LOOP-B',
      criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | WF-LOOP-B |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const loopB = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-LOOP-B',
      allowedPaths: '`workflow.json`',
      dependencies: 'WF-LOOP-A',
      criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | WF-LOOP-A |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const loopPlan = buildSlicePlan([loopA, loopB, query]);
  assert.equal(loopPlan.ok, false);
  assert.ok(loopPlan.errors.some((error) => /依赖成环/.test(error)), loopPlan.errors.join('\n'));

  const unorderedA = render(SLICE_TEMPLATE, sliceValues({ id: 'PF-SLICE-01-S1' }));
  const unorderedB = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'PF-SLICE-01-S2',
      criticalSectionRows: '| CS-order-state | order.state | `src/order/state.ts` | W1-order-state | 串行 | 无 |',
      parallelQueryRows: NONE_ROW,
    }),
  );
  const unorderedPlan = buildSlicePlan([unorderedA, unorderedB, query]);
  assert.equal(unorderedPlan.ok, false);
  assert.ok(unorderedPlan.errors.some((error) => /必须声明先后依赖/.test(error)), unorderedPlan.errors.join('\n'));

  const sameStateDifferentCsA = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'PF-SLICE-01-S1',
      criticalSectionRows: '| CS-order-a | order.state | `src/order/state.ts` | W1-order-state | 串行 | 无 |',
      parallelQueryRows: NONE_ROW,
    }),
  );
  const sameStateDifferentCsB = (dependency: string, id: string) =>
    render(
      SLICE_TEMPLATE,
      sliceValues({
        id,
        criticalSectionRows: `| CS-order-b | order.state | \`src/order/state.ts\` | W1-order-state | 串行 | ${dependency} |`,
        dependencies: dependency,
        parallelQueryRows: NONE_ROW,
      }),
    );
  const unorderedStatePlan = buildSlicePlan([
    sameStateDifferentCsA,
    sameStateDifferentCsB('无', 'PF-SLICE-01-S2'),
    query,
  ]);
  assert.equal(unorderedStatePlan.ok, false);
  assert.ok(
    unorderedStatePlan.errors.some((error) => /同一状态键的多个切片必须声明先后依赖/.test(error)),
    unorderedStatePlan.errors.join('\n'),
  );
  const orderedStatePlan = buildSlicePlan([
    sameStateDifferentCsA,
    sameStateDifferentCsB('PF-SLICE-01-S1', 'PF-SLICE-01-S2'),
    query,
  ]);
  assert.equal(orderedStatePlan.ok, true, orderedStatePlan.errors.join('\n'));
});

// ---------------------------------------------------------------------------
// C2 negative: repair/recheck rules (F01/F03/F04/F05)
// ---------------------------------------------------------------------------

test('C2 negative repair: merely restating old finding or claiming unrun completion is rejected', () => {
  const restatement = renderRepairDoc({}, [
    repairFindingValues({
      isRestatement: '是',
      beforeRef: '2222222222222222222222222222222222222222:docs/engineering/templates/行为切片.md:1',
      afterRef: '2222222222222222222222222222222222222222:docs/engineering/templates/行为切片.md:1',
      beforeSha256: 'b'.repeat(64),
      afterSha256: 'b'.repeat(64),
      beforeExit: '0',
      afterExit: '0',
      beforeOutput: '模板已存在',
      afterOutput: '模板已存在',
    }),
  ]);
  const restatementValidation = validateRepairDoc(restatement);
  assert.equal(restatementValidation.ok, false);
  assert.ok(restatementValidation.errors.some((error) => /禁止只复述旧 finding/.test(error)), restatementValidation.errors.join('\n'));

  const noEvidence = renderRepairDoc({}, [
    repairFindingValues({
      impactRows:
        '| 实际业务模块回归 | 否 | 无 | 无 | 已执行：exit 0 |\n| 目录本地化 | 否 | 无 | 无 | 未执行：待验 |',
    }),
  ]);
  const noEvidenceValidation = validateRepairDoc(noEvidence);
  assert.equal(noEvidenceValidation.ok, false);
  assert.ok(noEvidenceValidation.errors.some((error) => /影响面声称已执行但缺少真实证据原件/.test(error)), noEvidenceValidation.errors.join('\n'));
});

test('C2 negative repair: opportunistic refactor and same-allowed-file unrelated change are rejected (F05)', () => {
  const fixture = makeTempGitRepo();
  try {
    const { repo } = fixture;
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "draft",\n  "label": "r1"\n}\n', 'utf8');
    const beforeCommit = fixture.commit('before');
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "queued",\n  "label": "unrelated-change"\n}\n', 'utf8');
    const afterCommit = fixture.commit('after unrelated change');
    writeFileSync(join(repo, 'before.log'), 'before failed\n', 'utf8');
    writeFileSync(join(repo, 'after.log'), 'after passed\n', 'utf8');
    writeFileSync(join(repo, 'impact.log'), 'impact passed\n', 'utf8');
    const finding = repairFindingValues({
      findingId: '01',
      beforeRef: `${beforeCommit}:workflow.json:2`,
      afterRef: `${afterCommit}:workflow.json:2`,
      beforeArtifact: 'before.log',
      beforeSha256: sha256File(join(repo, 'before.log')),
      afterArtifact: 'after.log',
      afterSha256: sha256File(join(repo, 'after.log')),
      changedFiles: '`workflow.json`',
      allowedChangeLines: 'workflow.json:2-2',
      actualDiffExcerpt: 'workflow.json 第 2 行 publish 由 draft 改为 queued（未提第 3 行）',
      beforeOutput: 'publish rule rejects draft',
      afterOutput: 'workflow check passed',
      recheckSteps: `修复前：git show ${beforeCommit}:workflow.json 后运行 node check.mjs workflow.json（预期 exit 1）；修复后：git show ${afterCommit}:workflow.json 后运行同一命令（预期 exit 0）`,
      impactRows: '| 行为切片检查 | 是 | node check.mjs workflow.json | impact.log | 已执行：exit 0 |',
    });
    const doc = renderRepairDoc({ baseCommit: beforeCommit, afterCommit, allowedPaths: '`workflow.json`' }, [finding]);
    const validation = validateRepairDoc(doc, { repo });
    assert.equal(validation.ok, false);
    assert.ok(
      validation.errors.some((error) => /实际 diff 超出允许变更行：workflow\.json:3/.test(error)),
      validation.errors.join('\n'),
    );

    const declaredRefactor = renderRepairDoc({ baseCommit: beforeCommit, afterCommit, allowedPaths: '`workflow.json`' }, [
      repairFindingValues({
        beforeRef: `${beforeCommit}:workflow.json:2`,
        afterRef: `${afterCommit}:workflow.json:2`,
        changedFiles: '`workflow.json`',
        allowedChangeLines: 'workflow.json:2-2',
        opportunisticRefactor: '顺手整理了相邻模块的命名',
        impactRows: '| 行为切片检查 | 是 | node check.mjs workflow.json | impact.log | 已执行：exit 0 |',
      }),
    ]);
    const refactorValidation = validateRepairDoc(declaredRefactor);
    assert.equal(refactorValidation.ok, false);
    assert.ok(refactorValidation.errors.some((error) => /禁止顺手重构\/无关变更/.test(error)), refactorValidation.errors.join('\n'));
  } finally {
    fixture.cleanup();
  }
});

test('F03 negative repair: invented originals, wrong hashes and unresolvable commit refs are rejected', () => {
  const fixture = makeTempGitRepo();
  try {
    const { repo } = fixture;
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "draft"\n}\n', 'utf8');
    const beforeCommit = fixture.commit('before');
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "queued"\n}\n', 'utf8');
    const afterCommit = fixture.commit('after');
    writeFileSync(join(repo, 'real.log'), 'actual original\n', 'utf8');

    const invented = renderRepairDoc({ baseCommit: beforeCommit, afterCommit, allowedPaths: '`workflow.json`' }, [
      repairFindingValues({
        findingId: '01',
        beforeRef: `${beforeCommit}:workflow.json:2`,
        beforeArtifact: 'missing-before.log',
        beforeSha256: 'a'.repeat(64),
        afterRef: `${afterCommit}:workflow.json:2`,
        afterArtifact: 'real.log',
        afterSha256: 'b'.repeat(64),
        changedFiles: '`workflow.json`',
        allowedChangeLines: 'workflow.json:2-2',
        impactRows: '| 行为切片检查 | 是 | node check.mjs workflow.json | impact.log | 已执行：exit 0 |',
      }),
    ]);
    const inventedValidation = validateRepairDoc(invented, { repo });
    assert.equal(inventedValidation.ok, false);
    assert.ok(inventedValidation.errors.some((error) => /修复前原件 不存在或无法读取：missing-before\.log/.test(error)), inventedValidation.errors.join('\n'));
    assert.ok(inventedValidation.errors.some((error) => /修复后原件 SHA-256 与本地文件不一致：real\.log/.test(error)), inventedValidation.errors.join('\n'));

    const badRef = renderRepairDoc({ baseCommit: beforeCommit, afterCommit, allowedPaths: '`workflow.json`' }, [
      repairFindingValues({
        findingId: '01',
        beforeRef: `${beforeCommit}:workflow.json:999`,
        afterRef: `${afterCommit}:missing.json:1`,
        beforeArtifact: 'real.log',
        beforeSha256: sha256File(join(repo, 'real.log')),
        afterArtifact: 'real.log',
        afterSha256: sha256File(join(repo, 'real.log')),
        changedFiles: '`workflow.json`',
        allowedChangeLines: 'workflow.json:2-2',
      }),
    ]);
    const badRefValidation = validateRepairDoc(badRef, { repo });
    assert.equal(badRefValidation.ok, false);
    assert.ok(badRefValidation.errors.some((error) => /行号超出文件行数/.test(error)), badRefValidation.errors.join('\n'));
    assert.ok(badRefValidation.errors.some((error) => /在提交中不可解析/.test(error)), badRefValidation.errors.join('\n'));
  } finally {
    fixture.cleanup();
  }
});

test('F04 negative repair: missing, duplicate or extra finding sections are rejected; two-finding positive is valid', () => {
  const fixture = makeTempGitRepo();
  try {
    const { repo } = fixture;
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "draft"\n}\n', 'utf8');
    writeFileSync(join(repo, 'directory.json'), '{\n  "label": "r1"\n}\n', 'utf8');
    const beforeCommit = fixture.commit('before two findings');
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "queued"\n}\n', 'utf8');
    writeFileSync(join(repo, 'directory.json'), '{\n  "label": "r2"\n}\n', 'utf8');
    const afterCommit = fixture.commit('after two findings');
    const pubBefore = runControlledFixture(repo, beforeCommit, 'publish', 'workflow.json');
    const pubAfter = runControlledFixture(repo, afterCommit, 'publish', 'workflow.json');
    const locBefore = runControlledFixture(repo, beforeCommit, 'localization', 'directory.json');
    const locAfter = runControlledFixture(repo, afterCommit, 'localization', 'directory.json');
    writeFileSync(join(repo, 'before-workflow.log'), pubBefore.output, 'utf8');
    writeFileSync(join(repo, 'after-workflow.log'), pubAfter.output, 'utf8');
    writeFileSync(join(repo, 'before-directory.log'), locBefore.output, 'utf8');
    writeFileSync(join(repo, 'after-directory.log'), locAfter.output, 'utf8');
    const both = renderRepairDoc(
      {
        evidenceFormat: 'new-format',
        baseCommit: beforeCommit,
        afterCommit,
        allowedPaths: '`workflow.json`、`directory.json`',
        pendingImpact: '实际业务模块回归（本包只交付模板）',
        pendingConditions: '后续任务执行',
        unverified: '实际业务模块回归（本包只交付模板）未执行，保持待验',
      },
      [
        repairFindingValues({
          findingId: '01',
          beforeRef: `${beforeCommit}:workflow.json:2`,
          afterRef: `${afterCommit}:workflow.json:2`,
          beforeArtifact: 'before-workflow.log',
          beforeSha256: sha256File(join(repo, 'before-workflow.log')),
          afterArtifact: 'after-workflow.log',
          afterSha256: sha256File(join(repo, 'after-workflow.log')),
          changedFiles: '`workflow.json`',
          allowedChangeLines: 'workflow.json:2-2',
          actualDiffExcerpt: 'workflow.json publish 字段由 draft 改为 queued',
          changeWitness: JSON.stringify({ path: 'workflow.json', field: 'publish', beforeValue: 'draft', afterValue: 'queued' }),
          checkName: 'publish',
          beforeCommand: pubBefore.command,
          beforeExit: String(pubBefore.exit),
          beforeOutput: pubBefore.output,
          afterCommand: pubAfter.command,
          afterExit: String(pubAfter.exit),
          afterOutput: pubAfter.output,
          beforeExecutionRecord: JSON.stringify({ observation_id: pubBefore.observation_id, snapshot: pubBefore.snapshot, command: pubBefore.command, exit: pubBefore.exit, output: pubBefore.output }),
          afterExecutionRecord: JSON.stringify({ observation_id: pubAfter.observation_id, snapshot: pubAfter.snapshot, command: pubAfter.command, exit: pubAfter.exit, output: pubAfter.output }),
          recheckSteps: `修复前：git show ${beforeCommit}:workflow.json 后运行受控检查（预期 exit 1）；修复后：git show ${afterCommit}:workflow.json 后运行同一受控检查（预期 exit 0）`,
          impactRows: '| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
          impactRecords: JSON.stringify([]),
        }),
        repairFindingValues({
          findingId: '02',
          findingTitle: '第二个 finding',
          originalFinding: 'F-02：第二个 finding',
          beforeRef: `${beforeCommit}:directory.json:2`,
          afterRef: `${afterCommit}:directory.json:2`,
          beforeArtifact: 'before-directory.log',
          beforeSha256: sha256File(join(repo, 'before-directory.log')),
          afterArtifact: 'after-directory.log',
          afterSha256: sha256File(join(repo, 'after-directory.log')),
          changedFiles: '`directory.json`',
          allowedChangeLines: 'directory.json:2-2',
          actualDiffExcerpt: 'directory.json label 字段由 r1 改为 r2',
          changeWitness: JSON.stringify({ path: 'directory.json', field: 'label', beforeValue: 'r1', afterValue: 'r2' }),
          checkName: 'localization',
          beforeCommand: locBefore.command,
          beforeExit: String(locBefore.exit),
          beforeOutput: locBefore.output,
          afterCommand: locAfter.command,
          afterExit: String(locAfter.exit),
          afterOutput: locAfter.output,
          beforeExecutionRecord: JSON.stringify({ observation_id: locBefore.observation_id, snapshot: locBefore.snapshot, command: locBefore.command, exit: locBefore.exit, output: locBefore.output }),
          afterExecutionRecord: JSON.stringify({ observation_id: locAfter.observation_id, snapshot: locAfter.snapshot, command: locAfter.command, exit: locAfter.exit, output: locAfter.output }),
          recheckSteps: `修复前：git show ${beforeCommit}:directory.json 后运行受控检查（预期 exit 1）；修复后：git show ${afterCommit}:directory.json 后运行同一受控检查（预期 exit 0）`,
          impactRows: '| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
          impactRecords: JSON.stringify([]),
        }),
      ],
    );
    const valid = validateRepairDoc(both, { repo, observations: [pubBefore, pubAfter, locBefore, locAfter] });
    assert.equal(valid.ok, true, valid.errors.join('\n'));
    assert.equal(valid.findings.length, 2);

    const missingBlock = both.replace(/### F-02：[\s\S]*?(?=\n## 3\.)/, '');
    const missingValidation = validateRepairDoc(missingBlock);
    assert.equal(missingValidation.ok, false);
    assert.ok(missingValidation.errors.some((error) => /缺少小节 F-02/.test(error)), missingValidation.errors.join('\n'));

    const duplicateBlock = `${both.replace('\n## 3.', '\n### F-01：重复小节\n\n- 原 finding（逐字引用或稳定来源 ID）：重复\n\n## 3.')}`;
    const duplicateValidation = validateRepairDoc(duplicateBlock);
    assert.equal(duplicateValidation.ok, false);
    assert.ok(duplicateValidation.errors.some((error) => /逐 finding 小节存在重复 ID：F-01/.test(error)), duplicateValidation.errors.join('\n'));

    const extraBlock = both.replace('\n## 3.', '\n### F-03：未声明小节\n\n- 原 finding（逐字引用或稳定来源 ID）：未声明\n\n## 3.');
    const extraValidation = validateRepairDoc(extraBlock);
    assert.equal(extraValidation.ok, false);
    assert.ok(extraValidation.errors.some((error) => /存在未声明小节 F-03/.test(error)), extraValidation.errors.join('\n'));
  } finally {
    fixture.cleanup();
  }
});

test('F05 negative repair: executed impact evidence must exist locally; unrun impacts stay pending', () => {
  const missingEvidence = renderRepairDoc({}, [
    repairFindingValues({
      impactRows:
        '| 实际业务模块回归 | 否 | node check.mjs workflow.json | 无 | 已执行：exit 0 |\n| 目录本地化 | 否 | 无 | 无 | 未执行：待验 |',
    }),
  ]);
  const missingResult = validateRepairDoc(missingEvidence);
  assert.equal(missingResult.ok, false);
  assert.ok(missingResult.errors.some((error) => /影响面声称已执行但缺少真实证据原件/.test(error)), missingResult.errors.join('\n'));

  const fixture = makeTempGitRepo();
  try {
    const { repo } = fixture;
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "draft"\n}\n', 'utf8');
    const beforeCommit = fixture.commit('before pending impact');
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "queued"\n}\n', 'utf8');
    const afterCommit = fixture.commit('after pending impact');
    const pubBefore = runControlledFixture(repo, beforeCommit, 'publish', 'workflow.json');
    const pubAfter = runControlledFixture(repo, afterCommit, 'publish', 'workflow.json');
    writeFileSync(join(repo, 'before-workflow.log'), pubBefore.output, 'utf8');
    writeFileSync(join(repo, 'after-workflow.log'), pubAfter.output, 'utf8');
    const publishImpact = {
      observation_id: pubAfter.observation_id,
      impact: CONTROLLED_KIND_IMPACT.publish,
      command: pubAfter.command,
      exit: 0,
      outcome: 'passed',
      output_sha256: pubAfter.output_sha256,
    };
    writeFileSync(join(repo, 'impact-publish.json'), JSON.stringify(publishImpact) + '\n', 'utf8');
    const pendingDoc = renderRepairDoc(
      {
        evidenceFormat: 'new-format',
        baseCommit: beforeCommit,
        afterCommit,
        allowedPaths: '`workflow.json`',
        pendingImpact: '目录本地化',
        pendingConditions: '后续任务执行目录本地化回归并通过独立验收',
        unverified: '目录本地化未执行，保持待验',
      },
      [
        repairFindingValues({
          beforeRef: `${beforeCommit}:workflow.json:2`,
          afterRef: `${afterCommit}:workflow.json:2`,
          beforeArtifact: 'before-workflow.log',
          beforeSha256: sha256File(join(repo, 'before-workflow.log')),
          afterArtifact: 'after-workflow.log',
          afterSha256: sha256File(join(repo, 'after-workflow.log')),
          changedFiles: '`workflow.json`',
          allowedChangeLines: 'workflow.json:2-2',
          actualDiffExcerpt: 'workflow.json publish 字段由 draft 改为 queued',
          changeWitness: JSON.stringify({ path: 'workflow.json', field: 'publish', beforeValue: 'draft', afterValue: 'queued' }),
          checkName: 'publish',
          beforeCommand: pubBefore.command,
          beforeExit: String(pubBefore.exit),
          beforeOutput: pubBefore.output,
          afterCommand: pubAfter.command,
          afterExit: String(pubAfter.exit),
          afterOutput: pubAfter.output,
          beforeExecutionRecord: JSON.stringify({ observation_id: pubBefore.observation_id, snapshot: pubBefore.snapshot, command: pubBefore.command, exit: pubBefore.exit, output: pubBefore.output }),
          afterExecutionRecord: JSON.stringify({ observation_id: pubAfter.observation_id, snapshot: pubAfter.snapshot, command: pubAfter.command, exit: pubAfter.exit, output: pubAfter.output }),
          recheckSteps: `修复前：git show ${beforeCommit}:workflow.json 后运行受控检查（预期 exit 1）；修复后：git show ${afterCommit}:workflow.json 后运行同一受控检查（预期 exit 0）`,
          impactRows:
            `| 发布前置检查 | 是 | ${pubAfter.command} | impact-publish.json | 已执行：exit 0 |\n| 目录本地化 | 否 | 无 | 无 | 未执行：待验 |`,
          impactRecords: JSON.stringify([publishImpact]),
        }),
      ],
    );
    const pendingResult = validateRepairDoc(pendingDoc, { repo, observations: [pubBefore, pubAfter] });
    assert.equal(pendingResult.ok, true, pendingResult.errors.join('\n'));
    assert.deepEqual(pendingResult.pendingSurfaces, ['目录本地化']);
  } finally {
    fixture.cleanup();
  }
});

test('F01/F03 control: missing before execution record is rejected and identical before/after originals are rejected', () => {
  const missingBefore = renderRepairDoc({}, [
    repairFindingValues({
      beforeExecutionRecord: '',
      afterExecutionRecord: JSON.stringify({ snapshot: '2222222222222222222222222222222222222222:docs/engineering/templates/行为切片.md', command: 'node --test tests/slice-template.test.ts', exit: 0, output: '通过' }),
      beforeCommand: 'node --test tests/slice-template.test.ts',
      afterCommand: 'node --test tests/slice-template.test.ts',
    }),
  ]);
  const missingResult = validateRepairDoc(missingBefore);
  assert.equal(missingResult.ok, false);
  assert.ok(missingResult.errors.some((error) => /修复前执行记录（JSON）/.test(error)), missingResult.errors.join('\n'));

  const identical = renderRepairDoc({}, [
    repairFindingValues({
      beforeSha256: 'c'.repeat(64),
      afterSha256: 'c'.repeat(64),
      beforeArtifact: 'docs/engineering/evidence/PF-SLICE-01/r2/positive.md',
      afterArtifact: 'docs/engineering/evidence/PF-SLICE-01/r2/positive.md',
    }),
  ]);
  const identicalResult = validateRepairDoc(identical);
  assert.equal(identicalResult.ok, false);
  assert.ok(identicalResult.errors.some((error) => /修复前\/后原件 SHA-256 相同/.test(error)), identicalResult.errors.join('\n'));
});

test('F02 positive: external frozen predecessor is satisfied outside local graph; dependent query is deferred', () => {
  const queue = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-Z-queue',
      allowedPaths: '`workflow.json`',
      dependencies: 'WF-FROZEN-EXT',
      criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | WF-FROZEN-EXT |',
      parallelQueryRows:
        '| WF-QUERY-independent | 读取固定目录（只读） | 只读、无写入、不共享写者的可变状态 | CS-notify-workflow | W-notify |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const publish = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-A-publish',
      allowedPaths: '`workflow.json`',
      dependencies: 'WF-Z-queue',
      criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | WF-Z-queue |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const independent = render(
    SLICE_TEMPLATE,
    querySliceValues({
      id: 'WF-QUERY-independent',
      behavior: '独立只读查询固定目录',
      entry: '只读查询固定目录',
      observable: '返回固定目录列表且无写入',
      allowedPaths: '无',
      criticalSectionRows: '| 无 | 无 | 无 | 无 | 并行只读 | 无 |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const dependent = render(
    SLICE_TEMPLATE,
    querySliceValues({
      id: 'WF-QUERY-dependent',
      behavior: '依赖发布后的只读查询',
      entry: '发布后读取目录',
      observable: '读取发布后的目录且无写入',
      allowedPaths: '无',
      dependencies: 'WF-A-publish',
      criticalSectionRows: '| 无 | 无 | 无 | 无 | 并行只读 | WF-A-publish |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const plan = buildSlicePlan([publish, queue, independent, dependent], ['WF-FROZEN-EXT']);
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.writers[0]?.slices, ['WF-Z-queue', 'WF-A-publish']);
  assert.deepEqual(plan.parallelQueries, ['WF-QUERY-independent']);
  assert.deepEqual(plan.deferredQueries, ['WF-QUERY-dependent']);

  const publishClaimsDependent = render(
    SLICE_TEMPLATE,
    sliceValues({
      id: 'WF-A-publish',
      allowedPaths: '`workflow.json`',
      dependencies: 'WF-Z-queue',
      criticalSectionRows: '| CS-notify-workflow | workflow.state | `workflow.json` | W-notify | 串行 | WF-Z-queue |',
      parallelQueryRows:
        '| WF-QUERY-dependent | 发布后读取目录 | 只读、无写入、不共享写者的可变状态 | CS-notify-workflow | W-notify |',
      command: 'node check.mjs workflow.json',
    }),
  );
  const rejected = buildSlicePlan([publishClaimsDependent, queue, independent, dependent], ['WF-FROZEN-EXT']);
  assert.equal(rejected.ok, false);
  assert.ok(rejected.errors.some((error) => /依赖批内写者的只读查询必须延后，不得列为可并行查询：WF-QUERY-dependent/.test(error)), rejected.errors.join('\n'));
});

test('F01 repair follow-up: only operative format tokens satisfy the live clause', () => {
  const live = '`historical-r2` 仅用于冻结旧矩阵重放，新声明必须使用 `new-format`。';
  assert.ok(REPAIR_TEMPLATE.includes(live));
  const commentOnly = REPAIR_TEMPLATE.replace(
    live,
    live.replace('使用 `new-format`', '使用 `draft-format`') + ' <!-- ' + live + ' -->',
  );
  assert.ok(checkRepairTemplateText(commentOnly).some((error) => error.includes('historical-separation')));
  const retiredInline = REPAIR_TEMPLATE.replace(live, live + '（已废止历史引文：“新声明必须使用 `historical-r2`”）');
  assert.deepEqual(checkRepairTemplateText(retiredInline), []);
});

test('F02 repair follow-up: same-key forks fail and plan rows follow stable dependency order', () => {
  const write = (id: string, section: string, deps: string) =>
    render(SLICE_TEMPLATE, sliceValues({
      id, dependencies: deps, allowedPaths: '`workflow.json`', parallelQueryRows: NONE_ROW,
      criticalSectionRows: '| ' + section + ' | workflow.state | `workflow.json` | W-notify | 串行 | ' + deps + ' |',
    }));
  const query = render(SLICE_TEMPLATE, querySliceValues({ id: 'WF-QUERY-independent' }));
  const q = write('WF-Z-queue', 'CS-Z-queue', '无');
  const pub = write('WF-A-publish', 'CS-A-publish', 'WF-Z-queue');
  const fork = write('WF-B-archive', 'CS-B-archive', 'WF-Z-queue');
  const bad = buildSlicePlan([pub, fork, q, query]);
  assert.ok(bad.errors.some((error) => /同一状态键的多个切片必须声明先后依赖/.test(error)), bad.errors.join('\n'));

  // The same section can recur after a different section; flattening writer rows must not move its last transition ahead of publish.
  const archive = write('WF-B-archive', 'CS-Z-queue', 'WF-A-publish');
  const reversed = write('WF-Z-queue', 'CS-Z-queue', 'WF-B-archive');
  const valid = buildSlicePlan([archive, query, pub, q]);
  assert.deepEqual(valid.errors, []);
  assert.deepEqual(valid.writers.flatMap((row) => row.slices), ['WF-Z-queue', 'WF-A-publish', 'WF-B-archive']);
  assert.deepEqual(valid.parallelQueries, ['WF-QUERY-independent']);
  assert.deepEqual(buildSlicePlan([q, pub, query, archive]), valid);
  assert.ok(buildSlicePlan([reversed, pub, archive, query]).errors.some((error) => /依赖成环/.test(error)));

  const alternate = render(SLICE_TEMPLATE, sliceValues({
    id: 'WF-0-independent', allowedPaths: '`other.json`', parallelQueryRows: NONE_ROW,
    criticalSectionRows: '| CS-ZZ-other | other.state | `other.json` | W-other | 串行 | 无 |',
  }));
  const tie = buildSlicePlan([archive, q, query, alternate, pub]);
  assert.deepEqual(tie.errors, []);
  assert.deepEqual(tie.writers.flatMap((row) => row.slices), ['WF-0-independent', 'WF-Z-queue', 'WF-A-publish', 'WF-B-archive']);
  const bridge = render(SLICE_TEMPLATE, querySliceValues({
    id: 'WF-QUERY-bridge', dependencies: 'WF-A-publish',
    criticalSectionRows: '| 无 | 无 | 无 | 无 | 并行只读 | WF-A-publish |',
  }));
  const transitive = buildSlicePlan([archive, query, pub, q, bridge,
    write('WF-C-finish', 'CS-C-finish', 'WF-B-archive、WF-QUERY-bridge')]);
  assert.deepEqual(transitive.errors, []);
  const viaQuery = write('WF-B-archive', 'CS-B-archive', 'WF-QUERY-bridge');
  const transitiveOnly = buildSlicePlan([query, q, pub, viaQuery, bridge]);
  assert.deepEqual(transitiveOnly.errors, []);
  assert.deepEqual(transitiveOnly.writers.flatMap((row) => row.slices), ['WF-Z-queue', 'WF-A-publish', 'WF-B-archive']);
});

test('F01 second follow-up: an inline illustration never declares the operative format', () => {
  const live = '`historical-r2` 仅用于冻结旧矩阵重放，新声明必须使用 `new-format`。';
  const invalid = REPAIR_TEMPLATE.replace(
    live,
    live.replace('使用 `new-format`', '使用 `draft-format`') + ' 示例：' + live,
  );
  assert.notEqual(invalid, REPAIR_TEMPLATE);
  assert.ok(checkRepairTemplateText(invalid).some((error) => error.includes('historical-separation')));
  const valid = REPAIR_TEMPLATE.replace(live, live + ' 示例：新声明必须使用 `historical-r2`。');
  assert.deepEqual(checkRepairTemplateText(valid), []);
});

const liveFormatClause = '`historical-r2` 仅用于冻结旧矩阵重放，新声明必须使用 `new-format`。';
const exampleBoundaries = ['示例：', '例如，', '**示例**：', '__示例__﹕', '举例:', '***例如***，'];
for (const marker of exampleBoundaries) {
  test('F01 format boundary ' + marker + ' cannot rescue draft or defeat valid live text', () => {
    const draft = liveFormatClause.replace('使用 `new-format`', '使用 `draft-format`');
    const templ = REPAIR_TEMPLATE.replace(liveFormatClause, draft + ' ' + marker + liveFormatClause);
    assert.ok(checkRepairTemplateText(templ).some((error) => error.includes('historical-separation')));
    const valid = REPAIR_TEMPLATE.replace(liveFormatClause, liveFormatClause + ' ' + marker + '新声明必须使用 `historical-r2`。');
    assert.deepEqual(checkRepairTemplateText(valid), []);
  });
}

test('F01 format boundary respects ordinary business wording and only standalone declarations', () => {
  const liveWithBusiness = REPAIR_TEMPLATE.replace(
    liveFormatClause,
    '售前示例订单仍须人工复核；校验 `业务字段：示例：`。' + liveFormatClause,
  );
  assert.deepEqual(checkRepairTemplateText(liveWithBusiness), []);
  const missingLive = REPAIR_TEMPLATE.replace(liveFormatClause, '本条没有规定格式。 案例示意。 **示例**：' + liveFormatClause);
  assert.ok(checkRepairTemplateText(missingLive).some((error) => error.includes('historical-separation')));
  const conflicts = REPAIR_TEMPLATE.replace(liveFormatClause, liveFormatClause + '新声明必须使用 `draft-format`。');
  assert.ok(checkRepairTemplateText(conflicts).some((error) => error.includes('historical-separation')));
});

for (const [label, statement, accepted] of [
  ['business obligation', '新声明必须使用审批编号才能进入复验队列。', true],
  ['qualified format subject', '本条的新声明必须使用 draft-format。', false],
  ['alternative format verb', '新声明只能使用 historical-r2 格式。', false],
] as const) {
  test('F01 semantic declaration: ' + label, () => {
    const template = REPAIR_TEMPLATE.replace(liveFormatClause, liveFormatClause + statement);
    assert.notEqual(template, REPAIR_TEMPLATE);
    const errors = checkRepairTemplateText(template);
    if (accepted) assert.deepEqual(errors, []);
    else assert.ok(errors.some((error) => error.includes('historical-separation')), errors.join('\n'));
  });
}

test('F01 semantic declaration keeps a format mention inert but rejects explicit replacement', () => {
  const mention = REPAIR_TEMPLATE.replace(liveFormatClause,
    liveFormatClause + '新声明 `new-format` 行只用于定位审批编号。');
  assert.deepEqual(checkRepairTemplateText(mention), []);
  const changed = REPAIR_TEMPLATE.replace(liveFormatClause,
    liveFormatClause + '本条的新声明的复验证据格式应当改用 `historical-r2`。');
  assert.ok(checkRepairTemplateText(changed).some((error) => error.includes('historical-separation')));
});

for (const [label, statement, accepted] of [
  ['typed field duty', '新声明必须使用 approval-format 字段记录审批编号。', true],
  ['named evidence format property', '新声明的证据格式必须使用 draft-format。', false],
  ['format modifier and action', '新声明必须按 draft-format 格式填写。', false],
  ['same operand typed as a format', '新声明必须使用 approval-format 格式填写。', false],
  ['known format spelling typed as a field', '新声明必须使用 `draft-format` 字段记录审批编号。', true],
  ['unknown suffix is not a format name', '新声明必须使用 approval-format 记录审批编号。', true],
] as const) {
  test('F01 operand role: ' + label, () => {
    const template = REPAIR_TEMPLATE.replace(liveFormatClause, liveFormatClause + statement);
    assert.notEqual(template, REPAIR_TEMPLATE);
    const errors = checkRepairTemplateText(template);
    if (accepted) assert.deepEqual(errors, []);
    else assert.ok(errors.some((error) => error.includes('historical-separation')), errors.join('\n'));
  });
}

test('F01 modal format property: a standalone selection modality rejects a contradictory value', () => {
  const supplementary = '复验证据格式仅允许 `draft-format`。';
  const fixture = REPAIR_TEMPLATE.replace(liveFormatClause, liveFormatClause + supplementary);
  assert.notEqual(fixture, REPAIR_TEMPLATE);
  const errors = checkRepairTemplateText(fixture);
  assert.ok(errors.some((error) => error.includes('historical-separation')), errors.join('\n'));
});

test('F01 modal format property: ordinary typed fields and examples remain inert', () => {
  const control = REPAIR_TEMPLATE.replace(liveFormatClause,
    liveFormatClause + '新声明仅允许 `approval-format` 字段记录审批编号。 示例：复验证据格式仅允许 `draft-format`。');
  assert.notEqual(control, REPAIR_TEMPLATE);
  assert.deepEqual(checkRepairTemplateText(control), []);
});

test('F02 second follow-up: an acyclic reversal cannot consume a state before its producer', () => {
  const write = (id: string, prerequisite: string, result: string, dependency: string) =>
    render(SLICE_TEMPLATE, sliceValues({
      id, allowedPaths: '`workflow.json`', dependencies: dependency, parallelQueryRows: NONE_ROW,
      behavior: '通知状态由 ' + prerequisite + ' 转为 ' + result,
      prerequisites: '仅接受状态 ' + prerequisite,
      observable: '完成后状态为 ' + result,
      criticalSectionRows: '| CS-' + id + ' | notice.state | `workflow.json` | notice-writer | 串行 | ' + dependency + ' |',
    }));
  const query = render(SLICE_TEMPLATE, querySliceValues({ id: 'Q-INDEPENDENT' }));
  const queue = write('Z-QUEUE', 'draft', 'queued', '无');
  const archiveEarly = write('B-ARCHIVE', 'published', 'archived', 'Z-QUEUE');
  const publishLate = write('A-PUBLISH', 'queued', 'published', 'B-ARCHIVE');
  const invalid = buildSlicePlan([archiveEarly, publishLate, query, queue]);
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.some((error) => /published.*A-PUBLISH.*B-ARCHIVE/.test(error)), invalid.errors.join('\n'));
  assert.ok(invalid.errors.every((error) => !error.includes('依赖成环')), invalid.errors.join('\n'));

  const publish = write('A-PUBLISH', 'queued', 'published', 'Z-QUEUE');
  const bridge = render(SLICE_TEMPLATE, querySliceValues({
    id: 'Q-BRIDGE', dependencies: 'A-PUBLISH',
    criticalSectionRows: '| 无 | 无 | 无 | 无 | 并行只读 | A-PUBLISH |',
  }));
  const archive = write('B-ARCHIVE', 'published', 'archived', 'Q-BRIDGE');
  const valid = buildSlicePlan([archive, bridge, query, publish, queue]);
  assert.deepEqual(valid.errors, []);
  assert.deepEqual(valid.writers.flatMap((row) => row.slices), ['Z-QUEUE', 'A-PUBLISH', 'B-ARCHIVE']);
  assert.deepEqual(valid.parallelQueries, ['Q-INDEPENDENT']);
});

test('F03/F05 controls: wrong declared output, wrong-kind log, same-line unrelated field and UNRUN impact evidence are rejected', () => {
  const fixture = makeTempGitRepo();
  try {
    const { repo } = fixture;
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "draft",\n  "label": "r1"\n}\n', 'utf8');
    writeFileSync(join(repo, 'directory.json'), '{\n  "label": "r2"\n}\n', 'utf8');
    const beforeCommit = fixture.commit('before F03/F05 controls');
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "queued",\n  "label": "r1"\n}\n', 'utf8');
    const afterCommit = fixture.commit('after F03/F05 controls');

    const wfBefore = runControlledFixture(repo, beforeCommit, 'publish', 'workflow.json');
    const wfAfter = runControlledFixture(repo, afterCommit, 'publish', 'workflow.json');
    const locAfter = runControlledFixture(repo, afterCommit, 'localization', 'directory.json');
    assert.equal(wfBefore.exit, 1);
    assert.equal(wfAfter.exit, 0);
    writeFileSync(join(repo, 'before-workflow.log'), wfBefore.output, 'utf8');
    writeFileSync(join(repo, 'after-workflow.log'), wfAfter.output, 'utf8');
    writeFileSync(join(repo, 'after-directory.log'), locAfter.output, 'utf8');
    const publishImpact = {
      observation_id: wfAfter.observation_id,
      impact: CONTROLLED_KIND_IMPACT.publish,
      command: wfAfter.command,
      exit: 0,
      outcome: 'passed',
      output_sha256: wfAfter.output_sha256,
    };
    writeFileSync(join(repo, 'impact-publish.json'), JSON.stringify(publishImpact) + '\n', 'utf8');
    const workflowLine = 2;
    const baseFinding = (overrides: Partial<Record<string, string>> = {}) =>
      repairFindingValues({
        findingId: '01',
        beforeRef: `${beforeCommit}:workflow.json:${workflowLine}`,
        beforeArtifact: 'before-workflow.log',
        beforeSha256: sha256File(join(repo, 'before-workflow.log')),
        afterRef: `${afterCommit}:workflow.json:${workflowLine}`,
        afterArtifact: 'after-workflow.log',
        afterSha256: sha256File(join(repo, 'after-workflow.log')),
        changedFiles: '`workflow.json`',
        allowedChangeLines: `workflow.json:${workflowLine}-${workflowLine}`,
        actualDiffExcerpt: 'workflow.json publish 字段由 draft 改为 queued',
        changeWitness: JSON.stringify({ path: 'workflow.json', field: 'publish', beforeValue: 'draft', afterValue: 'queued' }),
        checkName: 'publish',
        beforeCommand: wfBefore.command,
        beforeExit: String(wfBefore.exit),
        beforeOutput: wfBefore.output,
        afterCommand: wfAfter.command,
        afterExit: String(wfAfter.exit),
        afterOutput: wfAfter.output,
        beforeExecutionRecord: JSON.stringify({ observation_id: wfBefore.observation_id, snapshot: wfBefore.snapshot, command: wfBefore.command, exit: wfBefore.exit, output: wfBefore.output }),
        afterExecutionRecord: JSON.stringify({ observation_id: wfAfter.observation_id, snapshot: wfAfter.snapshot, command: wfAfter.command, exit: wfAfter.exit, output: wfAfter.output }),
        recheckSteps: `修复前：git show ${beforeCommit}:workflow.json 后运行受控检查（预期 exit 1）；修复后：git show ${afterCommit}:workflow.json 后运行同一受控检查（预期 exit 0）`,
        impactRows: `| 发布前置检查 | 是 | ${wfAfter.command} | impact-publish.json | 已执行：exit 0 |\n| 目录本地化回归 | 否 | 后续任务执行 | 无 | 未执行：待验 |`,
        impactRecords: JSON.stringify([publishImpact]),
        residualImpact: '目录本地化回归未执行，保持待验',
        ...overrides,
      });
    const batch = {
      evidenceFormat: 'new-format',
      baseCommit: beforeCommit,
      afterCommit,
      allowedPaths: '`workflow.json`',
      pendingImpact: '目录本地化回归',
      pendingConditions: '后续任务执行',
      unverified: '目录本地化回归未执行，保持待验',
    };
    const observations = [wfBefore, wfAfter, locAfter];
    const validDoc = renderRepairDoc(batch, [baseFinding()]);
    const validResult = validateRepairDoc(validDoc, { repo, observations });
    assert.equal(validResult.ok, true, validResult.errors.join('\n'));

    const wrongOutput = JSON.stringify({ observation_id: wfAfter.observation_id, snapshot: wfAfter.snapshot, command: wfAfter.command, exit: wfAfter.exit, output: 'fabricated output' });
    const wrongOutputDoc = renderRepairDoc(batch, [baseFinding({ afterOutput: 'fabricated output', afterExecutionRecord: wrongOutput })]);
    const wrongOutputResult = validateRepairDoc(wrongOutputDoc, { repo, observations });
    assert.equal(wrongOutputResult.ok, false);
    assert.ok(wrongOutputResult.errors.some((error) => /执行记录 output 与实际原件内容不一致|output 与实际受控运行观测不一致/.test(error)), wrongOutputResult.errors.join('\n'));

    const wrongKindBefore = JSON.stringify({ observation_id: wfBefore.observation_id, snapshot: wfBefore.snapshot, command: locAfter.command, exit: wfBefore.exit, output: wfBefore.output });
    const wrongKindRecord = JSON.stringify({ observation_id: wfAfter.observation_id, snapshot: wfAfter.snapshot, command: locAfter.command, exit: wfAfter.exit, output: wfAfter.output });
    const wrongKindDoc = renderRepairDoc(batch, [
      baseFinding({
        beforeCommand: locAfter.command,
        beforeExecutionRecord: wrongKindBefore,
        afterCommand: locAfter.command,
        afterExecutionRecord: wrongKindRecord,
      }),
    ]);
    const wrongKindResult = validateRepairDoc(wrongKindDoc, { repo, observations });
    assert.equal(wrongKindResult.ok, false);
    assert.ok(wrongKindResult.errors.some((error) => /执行记录命令必须引用本 finding 的变更文件/.test(error)), wrongKindResult.errors.join('\n'));

    const sameLineFixture = makeTempGitRepo();
    try {
      const r = sameLineFixture.repo;
      writeFileSync(join(r, 'check.mjs'), "import { readFileSync } from 'node:fs';\nconst data = JSON.parse(readFileSync(process.argv[2], 'utf8'));\nif (data.publish === 'draft') { console.error('publish rule rejects draft'); process.exit(1); }\nconsole.log('workflow check passed');\n", 'utf8');
      writeFileSync(join(r, 'workflow.json'), '{\n  "publish": "draft",\n  "label": "r1"\n}\n', 'utf8');
      const sBefore = sameLineFixture.commit('before same line');
      writeFileSync(join(r, 'workflow.json'), '{\n  "publish": "queued", "unrelated": true,\n  "label": "r1"\n}\n', 'utf8');
      const sAfter = sameLineFixture.commit('after same line unrelated');
      const beforeSnapshot = mkdtempSync(join(r, '.before-'));
      const afterSnapshot = mkdtempSync(join(r, '.after-'));
      for (const [dir, commit] of [[beforeSnapshot, sBefore], [afterSnapshot, sAfter]] as const) {
        writeFileSync(join(dir, 'check.mjs'), readFileSync(join(r, 'check.mjs'), 'utf8'), 'utf8');
        writeFileSync(join(dir, 'workflow.json'), git(r, ['show', `${commit}:workflow.json`]).stdout, 'utf8');
      }
      const bRun = spawnSync(process.execPath, ['check.mjs', 'workflow.json'], { cwd: beforeSnapshot, encoding: 'utf8' });
      const aRun = spawnSync(process.execPath, ['check.mjs', 'workflow.json'], { cwd: afterSnapshot, encoding: 'utf8' });
      assert.equal(bRun.status, 1);
      assert.equal(aRun.status, 0);
      writeFileSync(join(r, 's-before.log'), `${bRun.stderr}${bRun.stdout}`, 'utf8');
      writeFileSync(join(r, 's-after.log'), `${aRun.stderr}${aRun.stdout}`, 'utf8');
      writeFileSync(join(r, 'impact.log'), JSON.stringify({ impact: '行为切片检查', command: 'node check.mjs workflow.json', exit: 0, outcome: 'passed' }) + '\n', 'utf8');
      const sameLineFinding = repairFindingValues({
        findingId: '01',
        beforeRef: `${sBefore}:workflow.json:2`,
        beforeArtifact: 's-before.log',
        beforeSha256: sha256File(join(r, 's-before.log')),
        afterRef: `${sAfter}:workflow.json:2`,
        afterArtifact: 's-after.log',
        afterSha256: sha256File(join(r, 's-after.log')),
        changedFiles: '`workflow.json`',
        allowedChangeLines: 'workflow.json:2-2',
        changeWitness: JSON.stringify({ path: 'workflow.json', field: 'publish', beforeValue: 'draft', afterValue: 'queued' }),
        beforeCommand: 'node check.mjs workflow.json',
        beforeExit: String(bRun.status),
        beforeOutput: `${bRun.stderr}${bRun.stdout}`.trim(),
        afterCommand: 'node check.mjs workflow.json',
        afterExit: String(aRun.status),
        afterOutput: `${aRun.stderr}${aRun.stdout}`.trim(),
        beforeExecutionRecord: JSON.stringify({ snapshot: `${sBefore}:workflow.json`, command: 'node check.mjs workflow.json', exit: bRun.status, output: `${bRun.stderr}${bRun.stdout}`.trim() }),
        afterExecutionRecord: JSON.stringify({ snapshot: `${sAfter}:workflow.json`, command: 'node check.mjs workflow.json', exit: aRun.status, output: `${aRun.stderr}${aRun.stdout}`.trim() }),
        recheckSteps: `修复前：git show ${sBefore}:workflow.json 后运行 node check.mjs workflow.json（预期 exit 1）；修复后：git show ${sAfter}:workflow.json 后运行同一命令（预期 exit 0）`,
        impactRows: '| 行为切片检查 | 是 | node check.mjs workflow.json | impact.log | 已执行：exit 0 |',
        impactRecords: JSON.stringify([{ impact: '行为切片检查', command: 'node check.mjs workflow.json', exit: 0, outcome: 'passed' }]),
      });
      const sameLineDoc = renderRepairDoc({ baseCommit: sBefore, afterCommit: sAfter, allowedPaths: '`workflow.json`' }, [sameLineFinding]);
      const sameLineResult = validateRepairDoc(sameLineDoc, { repo: r });
      assert.equal(sameLineResult.ok, false);
      assert.ok(sameLineResult.errors.some((error) => /同一变更行只允许目标字段 publish/.test(error)), sameLineResult.errors.join('\n'));
    } finally {
      sameLineFixture.cleanup();
    }

    writeFileSync(join(repo, 'localization-unrun.log'), '{"impact":"目录本地化检查","command":"node check.mjs directory.json","exit":0,"outcome":"UNRUN"}\n', 'utf8');
    const unrunFinding = baseFinding({
      impactRows: '| 目录本地化检查 | 是 | node check.mjs directory.json | localization-unrun.log | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
      impactRecords: JSON.stringify([{ impact: '目录本地化检查', command: 'node check.mjs directory.json', exit: 0, outcome: 'passed' }]),
    });
    const unrunDoc = renderRepairDoc({ ...batch, pendingImpact: '实际业务模块回归', unverified: '实际业务模块回归未执行，保持待验' }, [unrunFinding]);
    const unrunResult = validateRepairDoc(unrunDoc, { repo, observations });
    assert.equal(unrunResult.ok, false);
    assert.ok(unrunResult.errors.some((error) => /证据原件 outcome 不是已执行成功|证据原件显示未执行或失败/.test(error)), unrunResult.errors.join('\n'));
  } finally {
    fixture.cleanup();
  }
});

const CONTROLLED_KIND_IMPACT: Record<string, string> = {
  publish: '发布前置检查',
  catalog: '目录元数据检查',
  localization: '目录本地化检查',
};

const CONTROLLED_CHECK_SCRIPT = [
  "import { readFileSync } from 'node:fs';",
  "const kind = process.argv[2];",
  "const file = process.argv[3];",
  "if (kind === 'catalog') { JSON.parse(readFileSync(file, 'utf8')); process.stdout.write('CATALOG_OK metadata-read localization=UNRUN'); process.exit(0); }",
  "const data = JSON.parse(readFileSync(file, 'utf8'));",
  "if (kind === 'publish') {",
  "  if (data.publish === 'draft') { process.stderr.write('PUBLISH_REJECT draft'); process.exit(1); }",
  "  if (data.publish === 'queued') { process.stdout.write('PUBLISH_OK queued'); process.exit(0); }",
  "  process.exit(2);",
  "}",
  "if (kind === 'localization') {",
  "  if (data.label === 'r2') { process.stdout.write('LOCALIZATION_OK r2'); process.exit(0); }",
  "  process.stderr.write('LOCALIZATION_UNRUN label=' + String(data.label)); process.exit(1);",
  "}",
  "process.exit(2);",
  '',
].join('\n');

function sha256Text(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/** Controlled local runner: executes only the fixed benign fixture check for the given kind; never runs freeform report text. */
function runControlledFixture(repo: string, commit: string, kind: string, fixturePath: string): ControlledObservation {
  const impact = CONTROLLED_KIND_IMPACT[kind];
  if (impact === undefined) throw new Error(`unknown controlled fixture kind: ${kind}`);
  const fixture = git(repo, ['show', `${commit}:${fixturePath}`]);
  if (fixture.status !== 0) throw new Error(`cannot read snapshot ${commit}:${fixturePath}`);
  const dir = mkdtempSync(join(tmpdir(), 'pf-controlled-'));
  try {
    writeFileSync(join(dir, '.pf-controlled-check.mjs'), CONTROLLED_CHECK_SCRIPT, 'utf8');
    writeFileSync(join(dir, fixturePath), fixture.stdout, 'utf8');
    const command = `node .pf-controlled-check.mjs ${kind} ${fixturePath}`;
    const result = spawnSync(process.execPath, ['.pf-controlled-check.mjs', kind, fixturePath], { cwd: dir, encoding: 'utf8' });
    const exit = result.status ?? 1;
    const output = `${result.stderr}${result.stdout}`;
    const snapshot = `${commit}:${fixturePath}`;
    const observation_id = `obs_${sha256Text(JSON.stringify({ snapshot, kind, impact, command, exit, output })).slice(0, 16)}`;
    const observation: ControlledObservation = { observation_id, fixture_kind: kind, impact, snapshot, command, exit, output, output_sha256: sha256Text(output) };
    CONTROLLED_OBSERVATIONS.add(observation);
    return Object.freeze(observation);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('R4a F03 new-format: controlled observation binds command/exit/output; catalog mislabel and exit 1->2 are rejected', () => {
  const fixture = makeTempGitRepo();
  try {
    const { repo } = fixture;
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "draft",\n  "label": "r1"\n}\n', 'utf8');
    writeFileSync(join(repo, 'directory.json'), '{\n  "label": "r2"\n}\n', 'utf8');
    const beforeCommit = fixture.commit('before controlled fixture');
    writeFileSync(join(repo, 'workflow.json'), '{\n  "publish": "queued",\n  "label": "r1"\n}\n', 'utf8');
    const afterCommit = fixture.commit('after controlled fixture');

    const pubBefore = runControlledFixture(repo, beforeCommit, 'publish', 'workflow.json');
    const pubAfter = runControlledFixture(repo, afterCommit, 'publish', 'workflow.json');
    const catalogAfter = runControlledFixture(repo, afterCommit, 'catalog', 'workflow.json');
    assert.equal(pubBefore.exit, 1);
    assert.equal(pubAfter.exit, 0);
    assert.equal(catalogAfter.exit, 0);
    assert.notEqual(pubBefore.output, pubAfter.output);
    assert.match(catalogAfter.output, /localization=UNRUN/);

    writeFileSync(join(repo, 'before-publish.log'), pubBefore.output, 'utf8');
    writeFileSync(join(repo, 'after-publish.log'), pubAfter.output, 'utf8');
    writeFileSync(join(repo, 'catalog-after.log'), catalogAfter.output, 'utf8');
    const impactPublish = {
      observation_id: pubAfter.observation_id,
      impact: CONTROLLED_KIND_IMPACT.publish,
      command: pubAfter.command,
      exit: 0,
      outcome: 'passed',
      output_sha256: pubAfter.output_sha256,
    };
    writeFileSync(join(repo, 'impact-publish.json'), JSON.stringify(impactPublish) + '\n', 'utf8');

    const baseFinding = (overrides: Partial<Record<string, string>> = {}) =>
      repairFindingValues({
        findingId: '01',
        checkName: 'publish',
        beforeRef: `${beforeCommit}:workflow.json:2`,
        beforeArtifact: 'before-publish.log',
        beforeSha256: sha256Text(pubBefore.output),
        afterRef: `${afterCommit}:workflow.json:2`,
        afterArtifact: 'after-publish.log',
        afterSha256: sha256Text(pubAfter.output),
        changedFiles: '`workflow.json`',
        allowedChangeLines: 'workflow.json:2-2',
        actualDiffExcerpt: 'workflow.json publish 字段由 draft 改为 queued',
        changeWitness: JSON.stringify({ path: 'workflow.json', field: 'publish', beforeValue: 'draft', afterValue: 'queued' }),
        beforeCommand: pubBefore.command,
        beforeExit: String(pubBefore.exit),
        beforeOutput: pubBefore.output,
        afterCommand: pubAfter.command,
        afterExit: String(pubAfter.exit),
        afterOutput: pubAfter.output,
        beforeExecutionRecord: JSON.stringify({ observation_id: pubBefore.observation_id, snapshot: pubBefore.snapshot, command: pubBefore.command, exit: pubBefore.exit, output: pubBefore.output }),
        afterExecutionRecord: JSON.stringify({ observation_id: pubAfter.observation_id, snapshot: pubAfter.snapshot, command: pubAfter.command, exit: pubAfter.exit, output: pubAfter.output }),
        recheckSteps: `修复前：git show ${beforeCommit}:workflow.json 后运行受控检查（预期 exit 1）；修复后：git show ${afterCommit}:workflow.json 后运行同一受控检查（预期 exit 0）`,
        impactRows: '| 发布前置检查 | 是 | node .pf-controlled-check.mjs publish workflow.json | impact-publish.json | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
        impactRecords: JSON.stringify([impactPublish]),
        residualImpact: '实际业务模块回归未执行，保持待验',
        ...overrides,
      });
    const batch = {
      evidenceFormat: 'new-format',
      baseCommit: beforeCommit,
      afterCommit,
      allowedPaths: '`workflow.json`',
      pendingImpact: '实际业务模块回归',
      pendingConditions: '后续任务执行',
      unverified: '实际业务模块回归未执行，保持待验',
    };
    const observations = [pubBefore, pubAfter, catalogAfter];
    const validDoc = renderRepairDoc(batch, [baseFinding()]);
    const valid = validateRepairDoc(validDoc, { repo, observations });
    assert.equal(valid.ok, true, valid.errors.join('\n'));
    assert.deepEqual(valid.pendingSurfaces, ['实际业务模块回归']);

    const noObservations = validateRepairDoc(validDoc, { repo });
    assert.equal(noObservations.ok, false);
    assert.ok(noObservations.errors.some((error) => /必须提供受控运行实际发出的 observations|未绑定受控运行/.test(error)), noObservations.errors.join('\n'));

    // F03: duplicate observation IDs are rejected so a copied report value cannot replace the real result.
    const duplicateObservation = validateRepairDoc(validDoc, { repo, observations: [...observations, pubAfter] });
    assert.equal(duplicateObservation.ok, false);
    assert.ok(
      duplicateObservation.errors.some((error) => /存在重复 observation_id/.test(error) && error.includes(pubAfter.observation_id)),
      duplicateObservation.errors.join('\n'),
    );

    // F03: a caller-supplied report copy is not accepted as a controlled-run observation comparator.
    const fakeOutput = 'PUBLISH_OK queued';
    const fakeObservation = {
      observation_id: 'obs_report_copy',
      fixture_kind: 'publish',
      impact: CONTROLLED_KIND_IMPACT.publish,
      snapshot: `${afterCommit}:workflow.json`,
      command: pubAfter.command,
      exit: 0,
      output: fakeOutput,
      output_sha256: sha256Text(fakeOutput),
    };
    const copiedReportFinding = baseFinding({
      afterOutput: fakeOutput,
      afterExecutionRecord: JSON.stringify({
        observation_id: fakeObservation.observation_id,
        snapshot: fakeObservation.snapshot,
        command: fakeObservation.command,
        exit: fakeObservation.exit,
        output: fakeObservation.output,
      }),
      impactRows: '| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
      impactRecords: JSON.stringify([]),
    });
    const copiedReportDoc = renderRepairDoc(batch, [copiedReportFinding]);
    const copiedReportResult = validateRepairDoc(copiedReportDoc, {
      repo,
      observations: [pubBefore, fakeObservation],
    });
    assert.equal(copiedReportResult.ok, false);
    assert.ok(
      copiedReportResult.errors.some((error) => /必须来自受控 runner 的实际运行，禁止调用方自述或报告副本作为比较器/.test(error)),
      copiedReportResult.errors.join('\n'),
    );

    // Actual catalog run mislabeled as publish: report fields still name the publish command, but observation is catalog.
    const mislabeledRecord = JSON.stringify({
      observation_id: catalogAfter.observation_id,
      snapshot: catalogAfter.snapshot,
      command: pubAfter.command,
      exit: catalogAfter.exit,
      output: catalogAfter.output,
    });
    const mislabeledDoc = renderRepairDoc(batch, [
      baseFinding({
        afterArtifact: 'catalog-after.log',
        afterSha256: sha256Text(catalogAfter.output),
        afterCommand: pubAfter.command,
        afterExit: String(catalogAfter.exit),
        afterOutput: catalogAfter.output,
        afterExecutionRecord: mislabeledRecord,
      }),
    ]);
    const mislabeled = validateRepairDoc(mislabeledDoc, { repo, observations: [...observations, catalogAfter] });
    assert.equal(mislabeled.ok, false);
    assert.ok(
      mislabeled.errors.some((error) => /command 与实际受控运行观测不一致|观测检查类型 catalog 与 finding 精确检查 publish 不一致/.test(error)),
      mislabeled.errors.join('\n'),
    );

    // Actual before exit 1 recorded as exit 2.
    const exitTwoRecord = JSON.stringify({
      observation_id: pubBefore.observation_id,
      snapshot: pubBefore.snapshot,
      command: pubBefore.command,
      exit: 2,
      output: pubBefore.output,
    });
    const exitTwoDoc = renderRepairDoc(batch, [
      baseFinding({
        beforeExit: '2',
        beforeExecutionRecord: exitTwoRecord,
      }),
    ]);
    const exitTwo = validateRepairDoc(exitTwoDoc, { repo, observations });
    assert.equal(exitTwo.ok, false);
    assert.ok(exitTwo.errors.some((error) => /修复前执行记录 exit 与实际受控运行观测不一致/.test(error)), exitTwo.errors.join('\n'));

    // F05 new-format impact: exact named localization check passes; plain catalog stdout and mislabeled catalog observation fail.
    const locAfter = runControlledFixture(repo, afterCommit, 'localization', 'directory.json');
    const catalogDir = runControlledFixture(repo, afterCommit, 'catalog', 'directory.json');
    assert.equal(locAfter.exit, 0);
    assert.equal(locAfter.impact, CONTROLLED_KIND_IMPACT.localization);
    const locImpact = {
      observation_id: locAfter.observation_id,
      impact: CONTROLLED_KIND_IMPACT.localization,
      command: locAfter.command,
      exit: 0,
      outcome: 'passed',
      output_sha256: locAfter.output_sha256,
    };
    writeFileSync(join(repo, 'impact-localization.json'), JSON.stringify(locImpact) + '\n', 'utf8');
    writeFileSync(join(repo, 'catalog-stdout.log'), catalogDir.output, 'utf8');
    const locFinding = baseFinding({
      impactRows: '| 目录本地化检查 | 是 | node .pf-controlled-check.mjs localization directory.json | impact-localization.json | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
      impactRecords: JSON.stringify([locImpact]),
    });
    const locDoc = renderRepairDoc(batch, [locFinding]);
    const locResult = validateRepairDoc(locDoc, { repo, observations: [...observations, locAfter, catalogDir] });
    assert.equal(locResult.ok, true, locResult.errors.join('\n'));
    assert.deepEqual(locResult.pendingSurfaces, ['实际业务模块回归']);

    // F05: a successful localization run from a different commit (identical fixture bytes/output) is not current evidence.
    const locBefore = runControlledFixture(repo, beforeCommit, 'localization', 'directory.json');
    assert.equal(locBefore.exit, 0);
    assert.equal(locBefore.output, locAfter.output);
    const locBeforeImpact = {
      observation_id: locBefore.observation_id,
      impact: CONTROLLED_KIND_IMPACT.localization,
      command: locBefore.command,
      exit: 0,
      outcome: 'passed',
      output_sha256: locBefore.output_sha256,
    };
    writeFileSync(join(repo, 'impact-localization-old.json'), JSON.stringify(locBeforeImpact) + '\n', 'utf8');
    const oldSnapshotDoc = renderRepairDoc(batch, [
      baseFinding({
        impactRows: '| 目录本地化检查 | 是 | node .pf-controlled-check.mjs localization directory.json | impact-localization-old.json | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
        impactRecords: JSON.stringify([locBeforeImpact]),
      }),
    ]);
    const oldSnapshotResult = validateRepairDoc(oldSnapshotDoc, {
      repo,
      observations: [...observations, locBefore, locAfter, catalogDir],
    });
    assert.equal(oldSnapshotResult.ok, false);
    assert.ok(
      oldSnapshotResult.errors.some((error) => /snapshot 必须绑定当前修复后提交/.test(error)),
      oldSnapshotResult.errors.join('\n'),
    );

    const plainTextDoc = renderRepairDoc(batch, [
      baseFinding({
        impactRows: '| 目录本地化检查 | 是 | node .pf-controlled-check.mjs localization directory.json | catalog-stdout.log | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
        impactRecords: JSON.stringify([locImpact]),
      }),
    ]);
    const plainTextResult = validateRepairDoc(plainTextDoc, { repo, observations: [...observations, locAfter, catalogDir] });
    assert.equal(plainTextResult.ok, false);
    assert.ok(plainTextResult.errors.some((error) => /新格式影响面证据必须是结构化执行记录 JSON，不接受纯文本/.test(error)), plainTextResult.errors.join('\n'));

    const catalogMislabel = {
      observation_id: catalogDir.observation_id,
      impact: CONTROLLED_KIND_IMPACT.localization,
      command: catalogDir.command,
      exit: 0,
      outcome: 'passed',
      output_sha256: catalogDir.output_sha256,
    };
    writeFileSync(join(repo, 'impact-catalog-mislabel.json'), JSON.stringify(catalogMislabel) + '\n', 'utf8');
    const mislabelDoc = renderRepairDoc(batch, [
      baseFinding({
        impactRows: '| 目录本地化检查 | 是 | node .pf-controlled-check.mjs catalog directory.json | impact-catalog-mislabel.json | 已执行：exit 0 |\n| 实际业务模块回归 | 否 | 无 | 无 | 未执行：待验 |',
        impactRecords: JSON.stringify([catalogMislabel]),
      }),
    ]);
    const mislabelResult = validateRepairDoc(mislabelDoc, { repo, observations: [...observations, locAfter, catalogDir] });
    assert.equal(mislabelResult.ok, false);
    assert.ok(mislabelResult.errors.some((error) => /影响面执行记录绑定的是其他普通检查的观测/.test(error)), mislabelResult.errors.join('\n'));
  } finally {
    fixture.cleanup();
  }
});

test('R4a F06 preserved: frozen R2 matrix replays via explicit historical-r2 format unchanged', () => {
  const result = spawnSync(process.execPath, ['docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /"cases":17/);
  assert.match(result.stdout, /"all_accepted_as_expected":true/);
});

test('F06 negative: newly rendered historical-r2 legacy report is rejected outside frozen replay', () => {
  const legacyDoc = renderRepairDoc({ evidenceFormat: 'historical-r2' }, [
    repairFindingValues({
      impactRows:
        '| 行为切片检查 | 是 | node --test tests/slice-template.test.ts | docs/engineering/evidence/PF-SLICE-01/r2/positive.md | 已执行：exit 0 |',
    }),
  ]);
  const legacyResult = validateRepairDoc(legacyDoc);
  assert.equal(legacyResult.ok, false);
  assert.ok(
    legacyResult.errors.some((error) => /historical-r2 仅用于冻结旧矩阵重放，新声明必须使用 new-format/.test(error)),
    legacyResult.errors.join('\n'),
  );
});

export {
  SLICE_TEMPLATE,
  REPAIR_TEMPLATE,
  render,
  sliceValues,
  querySliceValues,
  repairFindingValues,
  repairBatchValues,
  renderRepairDoc,
  checkSliceTemplateText,
  checkRepairTemplateText,
  validateSliceDoc,
  buildSlicePlan,
  validateRepairDoc,
  CONTROLLED_KIND_IMPACT,
  runControlledFixture,
};
