/**
 * 质量标准解析（纯函数）：只从标准 Markdown 读取版本、16 维权重、等级与封顶。
 *
 * 设计约束：
 * - 不内置默认权重/阈值；任何一个必需段落解析失败都抛 `StandardParseError`，由命令层转 exit 2。
 * - 等级表同时兼容 v1.1（`95 ≤ 分数 ≤ 100`、`88 ≤ 分数 < 95`、`分数 < 68`、表头
 *   `总分（未取整）`、小数封顶 67.9）与 v1.0（`95—100`、`< 68`、`**A+ 满分档**`、
 *   整数封顶 69）；两种写法都归一成“min 含 + max（按 maxInclusive 决定含否）”的区间。
 * - 只认 `### 1.3 权重…` 与 `### 1.4 等级…` 两节里的第一张表；不读 §4 的评分卡（那是填写模板）。
 */

export const DIMENSION_IDS = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
] as const;

export type DimensionId = (typeof DIMENSION_IDS)[number];

/** 默认标准文件相对启动包根的位置（`kit.path` + 本路径）。 */
export const STANDARD_RELATIVE_PATH = '07-基准/基准-软件工程质量标准-v1.0.md';

export interface StandardDimension {
  id: DimensionId;
  /** 表格显示的维度名，如“安全”；缺名时回落到维度字母。 */
  name: string;
  weight: number;
}

export interface StandardGrade {
  /** 等级名，如 `A+`、`A`、`B`；去掉 `**` 与后续说明。 */
  grade: string;
  /** 该等级的分数下限（含）。`分数 < 68` 记为 0。 */
  min: number;
  /**
   * 该等级的分数上界：`maxInclusive=true` 时含上界（v1.1 `95 ≤ 分数 ≤ 100`），
   * 否则不含（`88 ≤ 分数 < 95`、v1.0 `88—94` 归一为 [88, 95)）。
   */
  max: number;
  /** 上界是否含；只有覆盖 100 的最高段允许为 true。 */
  maxInclusive: boolean;
}

export interface QualityStandard {
  version: string;
  dimensions: StandardDimension[];
  grades: StandardGrade[];
  capValue: number;
}

/** 标准 Markdown 不符合契约。消息只说哪里不对，不带堆栈。 */
export class StandardParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StandardParseError';
  }
}

function fail(message: string): never {
  throw new StandardParseError(message);
}

function dimensionIndex(id: DimensionId): number {
  return DIMENSION_IDS.indexOf(id);
}

interface TableRow {
  /** 1-based 行号，用于定位错误。 */
  line: number;
  cells: string[];
}

function parseCells(line: string): string[] {
  const inner = line.replace(/^\|/, '').replace(/\|$/, '');
  return inner.split('|').map((cell) => cell.trim());
}

function isSeparator(cells: string[]): boolean {
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

/**
 * 读取 `headingIndex` 之后的第一张连续 Markdown 表。
 * 空行/段落文字不打断（继续找到表头）；表一旦开始，遇到非表格行或下个标题即结束。
 */
function readFirstTable(lines: string[], headingIndex: number): TableRow[] {
  const rows: TableRow[] = [];
  let started = false;
  for (let index = headingIndex + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();
    if (trimmed.startsWith('|')) {
      started = true;
      const cells = parseCells(trimmed);
      if (isSeparator(cells)) continue;
      rows.push({ line: index + 1, cells });
      continue;
    }
    if (!started) {
      if (trimmed === '' || /^#{1,6}\s/.test(trimmed)) {
        if (/^#{1,6}\s/.test(trimmed)) break;
        continue;
      }
      continue;
    }
    break;
  }
  return rows;
}

function findHeading(
  lines: string[],
  pattern: RegExp,
  label: string,
): number {
  const index = lines.findIndex((line) => pattern.test(line));
  if (index === -1) fail(`找不到${label}`);
  return index;
}

function parseVersion(lines: string[]): string {
  for (const line of lines) {
    const heading = /^#\s+(.*)$/.exec(line);
    if (heading === null) continue;
    const version = /v(\d+\.\d+)/i.exec(heading[1] ?? '');
    if (version !== null) return `v${version[1]}`;
  }
  fail('无法解析标准版本：首个一级标题应含 vX.Y（如 # … v1.0）');
}

function parseDimensions(lines: string[]): StandardDimension[] {
  const heading = findHeading(
    lines,
    /^###\s+1\.3\s*权重/,
    '权重表标题（应形如 ### 1.3 权重（合计 100））',
  );
  const rows = readFirstTable(lines, heading);
  if (rows.length === 0) fail('权重表为空：应含 16 行“字母 维度名 | 权重”');

  const dimensions: StandardDimension[] = [];
  for (const row of rows) {
    const first = row.cells[0] ?? '';
    if (first === '维度') continue;

    const match = /^([A-P])[\s、.．]*(.*)$/.exec(first);
    if (match === null) {
      fail(`权重表第 ${row.line} 行无法识别维度：${first}（应形如 G 安全）`);
    }
    const id = match[1] as DimensionId;
    if (dimensions.some((dimension) => dimension.id === id)) {
      fail(`权重表维度 ${id} 重复`);
    }

    const weightText = row.cells[1] ?? '';
    if (!/^\d+$/.test(weightText)) {
      fail(`权重表第 ${row.line} 行权重不是整数：${weightText}`);
    }

    const name = (match[2] ?? '').trim();
    dimensions.push({ id, name: name === '' ? id : name, weight: Number(weightText) });
  }

  if (dimensions.length !== DIMENSION_IDS.length) {
    const present = new Set(dimensions.map((dimension) => dimension.id));
    const missing = DIMENSION_IDS.filter((id) => !present.has(id));
    fail(
      `权重表必须包含 A—P 共 ${DIMENSION_IDS.length} 个维度，实际 ${dimensions.length} 个` +
        (missing.length > 0 ? `；缺少：${missing.join('、')}` : ''),
    );
  }

  const sum = dimensions.reduce((total, dimension) => total + dimension.weight, 0);
  if (sum !== 100) fail(`权重和必须是 100，实际为 ${sum}`);

  dimensions.sort((left, right) => dimensionIndex(left.id) - dimensionIndex(right.id));
  return dimensions;
}

interface ParsedGradeRow extends StandardGrade {
  /** 1-based 行号，用于定位错误。 */
  line: number;
}

const NUMBER_PATTERN = String.raw`\d+(?:\.\d+)?`;
const UPPER_INCLUSIVE = String.raw`(?:≤|<=)`;

function parseGradeRange(
  text: string,
  line: number,
): { min: number; max: number; maxInclusive: boolean } {
  const inclusiveRange = new RegExp(
    `^(${NUMBER_PATTERN})\\s*${UPPER_INCLUSIVE}\\s*分数\\s*${UPPER_INCLUSIVE}\\s*(${NUMBER_PATTERN})$`,
  ).exec(text);
  if (inclusiveRange !== null) {
    const min = Number(inclusiveRange[1]);
    const max = Number(inclusiveRange[2]);
    if (!(min < max)) {
      fail(`等级表第 ${line} 行分数段下限必须小于上界：${text}`);
    }
    return { min, max, maxInclusive: true };
  }

  const halfOpen = new RegExp(
    `^(${NUMBER_PATTERN})\\s*${UPPER_INCLUSIVE}\\s*分数\\s*<\\s*(${NUMBER_PATTERN})$`,
  ).exec(text);
  if (halfOpen !== null) {
    const min = Number(halfOpen[1]);
    const max = Number(halfOpen[2]);
    if (!(min < max)) {
      fail(`等级表第 ${line} 行分数段下限必须小于上界：${text}`);
    }
    return { min, max, maxInclusive: false };
  }

  // v1.1 `分数 < 68` 与 v1.0 `< 68` 都是“从 0 起、不含上界”。
  const below = new RegExp(`^(?:分数\\s*)?<\\s*(${NUMBER_PATTERN})$`).exec(text);
  if (below !== null) {
    const upper = Number(below[1]);
    if (!(upper > 0)) fail(`等级表第 ${line} 行分数段非法：${text}`);
    return { min: 0, max: upper, maxInclusive: false };
  }

  // v1.0 `95—100` / `88—94`：整数闭区间；非最高段归一为 [min, max+1)。
  const range = new RegExp(`^(${NUMBER_PATTERN})\\s*[—–-]\\s*(${NUMBER_PATTERN})$`).exec(text);
  if (range !== null) {
    const min = Number(range[1]);
    const max = Number(range[2]);
    if (min > max) fail(`等级表第 ${line} 行分数段下限大于上限：${text}`);
    if (max >= 100) {
      if (max !== 100) fail(`等级表第 ${line} 行分数段超出 100：${text}`);
      return { min, max: 100, maxInclusive: true };
    }
    return { min, max: max + 1, maxInclusive: false };
  }

  fail(
    `等级表第 ${line} 行无法识别分数段：${text}` +
      '（应形如 95 ≤ 分数 ≤ 100、88 ≤ 分数 < 95、分数 < 68，或 v1.0 的 95—100 / < 68）',
  );
}

function parseGrades(lines: string[]): StandardGrade[] {
  const heading = findHeading(
    lines,
    /^###\s+1\.4\s*等级/,
    '等级表标题（应形如 ### 1.4 等级）',
  );
  const rows = readFirstTable(lines, heading);
  if (rows.length === 0) fail('等级表为空：应含 95 ≤ 分数 ≤ 100 / 分数 < 68 等分数段');

  const grades: ParsedGradeRow[] = [];
  for (const row of rows) {
    const first = row.cells[0] ?? '';
    // v1.1 表头是“总分（未取整）”，v1.0 是“总分”；都不是等级行。
    if (first.startsWith('总分')) continue;

    const range = parseGradeRange(first, row.line);

    // 去掉加粗标记后取第一个词：`**A+ 满分档**` → `A+`。
    const gradeText = (row.cells[1] ?? '').replace(/\*/g, '').trim();
    const grade = gradeText.split(/\s+/)[0] ?? '';
    if (grade === '') fail(`等级表第 ${row.line} 行缺少等级名`);
    if (!/^[A-Za-z][A-Za-z+]*$/.test(grade)) {
      fail(`等级表第 ${row.line} 行等级名不合法：${grade}`);
    }
    if (grades.some((item) => item.grade === grade)) {
      fail(`等级表等级 ${grade} 重复`);
    }
    grades.push({ grade, ...range, line: row.line });
  }

  if (grades.length === 0) fail('等级表没有任何等级行');

  // 分数段必须连续覆盖 0—100：最低从 0 起、相邻段首尾相接、最高含 100。
  grades.sort((left, right) => left.min - right.min);
  const lowest = grades[0];
  if (lowest === undefined || lowest.min !== 0) {
    fail(`等级表最低段必须从 0 分开始（实际从 ${lowest?.min ?? '未知'} 起）`);
  }
  for (let index = 1; index < grades.length; index += 1) {
    const previous = grades[index - 1] as ParsedGradeRow;
    const current = grades[index] as ParsedGradeRow;
    if (previous.maxInclusive) {
      fail(
        `等级表第 ${previous.line} 行（${previous.grade}）不能包含上界：` +
          '只有最高段允许“≤”上界，否则无法连续覆盖 0—100',
      );
    }
    if (current.min < previous.max) {
      fail(
        `等级表分数段重叠：${previous.min}—${previous.max} 与 ${current.min}—${current.max} 重叠`,
      );
    }
    if (current.min > previous.max) {
      fail(
        `等级表分数段有空洞：${previous.max}—${current.min} 没有等级`,
      );
    }
  }
  const highest = grades[grades.length - 1] as ParsedGradeRow;
  if (!highest.maxInclusive || highest.max !== 100) {
    fail(
      `等级表最高段必须包含 100（当前最高段 ${highest.grade} 只到 ${highest.max}` +
        `${highest.maxInclusive ? '' : '（不含）'}；应形如 95 ≤ 分数 ≤ 100）`,
    );
  }

  for (const grade of grades) {
    if (!(grade.min >= 0 && grade.min < 100) || !(grade.max > grade.min && grade.max <= 100)) {
      fail(`等级表第 ${grade.line} 行分数段越界：${grade.min}—${grade.max}`);
    }
  }

  grades.sort((left, right) => right.min - left.min);
  return grades.map(({ grade, min, max, maxInclusive }) => ({ grade, min, max, maxInclusive }));
}

function parseCap(text: string): number {
  // v1.1 用小数 67.9，v1.0 用整数 69；同一表达式都接受。
  const match = /总分封顶\s*[：:]?\s*(\d+(?:\.\d+)?)/.exec(text);
  if (match === null) fail('找不到封顶规则：正文应含“总分封顶 67.9（D）”');
  const capValue = Number(match[1]);
  if (!Number.isFinite(capValue) || capValue < 0 || capValue > 100) {
    fail(`封顶值必须在 0—100 之间，实际为 ${capValue}`);
  }
  return capValue;
}

/**
 * 解析标准 Markdown。顺序：版本 → 权重 → 等级 → 封顶；任一失败即抛错（不回落默认值）。
 */
export function parseStandard(text: string): QualityStandard {
  const lines = text.split(/\r?\n/);
  const version = parseVersion(lines);
  const dimensions = parseDimensions(lines);
  const grades = parseGrades(lines);
  const capValue = parseCap(text);
  return { version, dimensions, grades, capValue };
}

/**
 * 按等级表查等级；分数应为**未取整**的原始总分（封顶命中后再用封顶值）。
 *
 * 区间连续性已在 parseGrades 校验；这里按“min 含 + 上界按 maxInclusive”精确匹配，
 * 所以 94.96 落在 A 的 [88, 95)，95.0 才落在 A+ 的 [95, 100]。
 */
export function gradeFor(standard: QualityStandard, score: number): string {
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    fail(`分数 ${score} 不在 0—100 范围内，无法查等级`);
  }
  const matched = standard.grades.find(
    (grade) => score >= grade.min && (score < grade.max || (grade.maxInclusive && score <= grade.max)),
  );
  if (matched === undefined) {
    fail(`分数 ${score} 不在等级表覆盖范围内`);
  }
  return matched.grade;
}
