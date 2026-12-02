/**
 * Quality standard parser (pure function): read the version, 16 dimension weights, grades, and cap from the standard Markdown only.
 *
 * Design constraints:
 * - No built-in default weights/thresholds; any required section that fails to parse throws `StandardParseError`, which the command layer maps to exit 2.
 * - The grade table accepts both v1.1 (`95 ≤ 分数 ≤ 100`, `88 ≤ 分数 < 95`, `分数 < 68`, header
 *   `总分（未取整）`, decimal cap 67.9) and v1.0 (`95—100`, `< 68`, `**A+ 满分档**`,
 *   integer cap 69); both forms normalize to an interval with an inclusive min and a max whose inclusion is set by maxInclusive.
 * - Read only the first table under `### 1.3 权重…` and `### 1.4 等级…`; ignore the §4 scoring card (a fill-in template).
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

/** Default standard path relative to the kit root (`kit.path` + this path). */
export const STANDARD_RELATIVE_PATH = '07-基准/基准-软件工程质量标准-v1.0.md';

export interface StandardDimension {
  id: DimensionId;
  /** Dimension name shown in tables (for example "Security"); falls back to the dimension letter when absent. */
  name: string;
  weight: number;
}

export interface StandardGrade {
  /** Grade name such as `A+`, `A`, `B`; strips `**` and any trailing note. */
  grade: string;
  /** Inclusive lower bound. `分数 < 68` (input syntax) is recorded as 0. */
  min: number;
  /**
   * The grade's upper bound: inclusive when `maxInclusive=true` (v1.1 `95 ≤ 分数 ≤ 100`),
   * exclusive otherwise (`88 ≤ 分数 < 95`; v1.0 `88—94` normalizes to [88, 95)).
   */
  max: number;
  /** Whether the upper bound is inclusive; only the highest range covering 100 may be true. */
  maxInclusive: boolean;
}

export interface QualityStandard {
  version: string;
  dimensions: StandardDimension[];
  grades: StandardGrade[];
  capValue: number;
}

/** The standard Markdown violates the contract. The message only says what is wrong; no stack. */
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
  /** 1-based line number for error locations. */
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
 * Read the first contiguous Markdown table after `headingIndex`.
 * Blank lines and paragraph text do not interrupt (keep looking for the header); once the table starts, a non-table line or the next heading ends it.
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
  if (index === -1) fail(`Cannot find ${label}`);
  return index;
}

function parseVersion(lines: string[]): string {
  for (const line of lines) {
    const heading = /^#\s+(.*)$/.exec(line);
    if (heading === null) continue;
    const version = /v(\d+\.\d+)/i.exec(heading[1] ?? '');
    if (version !== null) return `v${version[1]}`;
  }
  fail('Cannot parse the standard version: the first level-1 heading must contain vX.Y (for example # … v1.0)');
}

function parseDimensions(lines: string[]): StandardDimension[] {
  const heading = findHeading(
    lines,
    /^###\s+1\.3\s*权重/,
    'weight table heading (expected ### 1.3 权重（合计 100）)',
  );
  const rows = readFirstTable(lines, heading);
  if (rows.length === 0) fail('Weight table is empty: expected 16 rows of "letter dimension-name | weight"');

  const dimensions: StandardDimension[] = [];
  for (const row of rows) {
    const first = row.cells[0] ?? '';
    if (first === '维度') continue;

    const match = /^([A-P])[\s、.．]*(.*)$/.exec(first);
    if (match === null) {
      fail(`Weight table line ${row.line}: cannot recognize dimension: ${first} (expected e.g. G 安全)`);
    }
    const id = match[1] as DimensionId;
    if (dimensions.some((dimension) => dimension.id === id)) {
      fail(`Weight table dimension ${id} is duplicated`);
    }

    const weightText = row.cells[1] ?? '';
    if (!/^\d+$/.test(weightText)) {
      fail(`Weight table line ${row.line}: weight is not an integer: ${weightText}`);
    }

    const name = (match[2] ?? '').trim();
    dimensions.push({ id, name: name === '' ? id : name, weight: Number(weightText) });
  }

  if (dimensions.length !== DIMENSION_IDS.length) {
    const present = new Set(dimensions.map((dimension) => dimension.id));
    const missing = DIMENSION_IDS.filter((id) => !present.has(id));
    fail(
      `Weight table must contain all ${DIMENSION_IDS.length} dimensions A—P; found ${dimensions.length}` +
        (missing.length > 0 ? `; missing: ${missing.join(', ')}` : ''),
    );
  }

  const sum = dimensions.reduce((total, dimension) => total + dimension.weight, 0);
  if (sum !== 100) fail(`Weights must sum to 100; actual sum is ${sum}`);

  dimensions.sort((left, right) => dimensionIndex(left.id) - dimensionIndex(right.id));
  return dimensions;
}

interface ParsedGradeRow extends StandardGrade {
  /** 1-based line number for error locations. */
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
      fail(`Grade table line ${line}: range lower bound must be less than the upper bound: ${text}`);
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
      fail(`Grade table line ${line}: range lower bound must be less than the upper bound: ${text}`);
    }
    return { min, max, maxInclusive: false };
  }

  // v1.1 `分数 < 68` and v1.0 `< 68` both mean "start at 0, exclusive upper bound".
  const below = new RegExp(`^(?:分数\\s*)?<\\s*(${NUMBER_PATTERN})$`).exec(text);
  if (below !== null) {
    const upper = Number(below[1]);
    if (!(upper > 0)) fail(`Grade table line ${line}: invalid range: ${text}`);
    return { min: 0, max: upper, maxInclusive: false };
  }

  // v1.0 `95—100` / `88—94`: integer closed range; non-highest ranges normalize to [min, max+1).
  const range = new RegExp(`^(${NUMBER_PATTERN})\\s*[—–-]\\s*(${NUMBER_PATTERN})$`).exec(text);
  if (range !== null) {
    const min = Number(range[1]);
    const max = Number(range[2]);
    if (min > max) fail(`Grade table line ${line}: range lower bound is greater than the upper bound: ${text}`);
    if (max >= 100) {
      if (max !== 100) fail(`Grade table line ${line}: range exceeds 100: ${text}`);
      return { min, max: 100, maxInclusive: true };
    }
    return { min, max: max + 1, maxInclusive: false };
  }

  fail(
    `Grade table line ${line}: cannot recognize the score range: ${text}` +
      ' (expected e.g. 95 ≤ 分数 ≤ 100, 88 ≤ 分数 < 95, 分数 < 68, or v1.0 95—100 / < 68)',
  );
}

function parseGrades(lines: string[]): StandardGrade[] {
  const heading = findHeading(
    lines,
    /^###\s+1\.4\s*等级/,
    'grade table heading (expected ### 1.4 等级)',
  );
  const rows = readFirstTable(lines, heading);
  if (rows.length === 0) fail('Grade table is empty: expected ranges such as 95 ≤ 分数 ≤ 100 or 分数 < 68');

  const grades: ParsedGradeRow[] = [];
  for (const row of rows) {
    const first = row.cells[0] ?? '';
    // The v1.1 header is "总分（未取整）" and the v1.0 header is "总分"; neither is a grade row.
    if (first.startsWith('总分')) continue;

    const range = parseGradeRange(first, row.line);

    // Strip bold markers and take the first word: `**A+ 满分档**` → `A+`.
    const gradeText = (row.cells[1] ?? '').replace(/\*/g, '').trim();
    const grade = gradeText.split(/\s+/)[0] ?? '';
    if (grade === '') fail(`Grade table line ${row.line}: missing grade name`);
    if (!/^[A-Za-z][A-Za-z+]*$/.test(grade)) {
      fail(`Grade table line ${row.line}: invalid grade name: ${grade}`);
    }
    if (grades.some((item) => item.grade === grade)) {
      fail(`Grade ${grade} is duplicated`);
    }
    grades.push({ grade, ...range, line: row.line });
  }

  if (grades.length === 0) fail('Grade table has no grade rows');

  // Ranges must cover 0—100 continuously: lowest starts at 0, adjacent ranges meet, highest includes 100.
  grades.sort((left, right) => left.min - right.min);
  const lowest = grades[0];
  if (lowest === undefined || lowest.min !== 0) {
    fail(`Lowest grade range must start at 0 (actual start: ${lowest?.min ?? 'unknown'})`);
  }
  for (let index = 1; index < grades.length; index += 1) {
    const previous = grades[index - 1] as ParsedGradeRow;
    const current = grades[index] as ParsedGradeRow;
    if (previous.maxInclusive) {
      fail(
        `Grade table line ${previous.line} (${previous.grade}) cannot include its upper bound: ` +
          'only the highest range may use a "≤" upper bound, otherwise 0—100 cannot be covered continuously',
      );
    }
    if (current.min < previous.max) {
      fail(
        `Grade ranges overlap: ${previous.min}—${previous.max} and ${current.min}—${current.max}`,
      );
    }
    if (current.min > previous.max) {
      fail(
        `Grade ranges have a gap: no grade covers ${previous.max}—${current.min}`,
      );
    }
  }
  const highest = grades[grades.length - 1] as ParsedGradeRow;
  if (!highest.maxInclusive || highest.max !== 100) {
    fail(
      `The highest grade range must include 100 (current highest ${highest.grade} stops at ${highest.max}` +
        `${highest.maxInclusive ? '' : ' (exclusive)'}; expected e.g. 95 ≤ 分数 ≤ 100)`,
    );
  }

  for (const grade of grades) {
    if (!(grade.min >= 0 && grade.min < 100) || !(grade.max > grade.min && grade.max <= 100)) {
      fail(`Grade table line ${grade.line}: range out of bounds: ${grade.min}—${grade.max}`);
    }
  }

  grades.sort((left, right) => right.min - left.min);
  return grades.map(({ grade, min, max, maxInclusive }) => ({ grade, min, max, maxInclusive }));
}

function parseCap(text: string): number {
  // v1.1 uses the decimal 67.9 and v1.0 the integer 69; one expression accepts both.
  const match = /总分封顶\s*[：:]?\s*(\d+(?:\.\d+)?)/.exec(text);
  if (match === null) fail('Cannot find the cap rule: the text must contain "总分封顶 67.9（D）"');
  const capValue = Number(match[1]);
  if (!Number.isFinite(capValue) || capValue < 0 || capValue > 100) {
    fail(`Cap value must be between 0 and 100; actual value is ${capValue}`);
  }
  return capValue;
}

/**
 * Parse the standard Markdown. Order: version → weights → grades → cap; throw on any failure (no default fallback).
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
 * Look up a grade from the grade table; the score must be the **unrounded** raw total (use the
 * capped value after a cap hit).
 *
 * Range continuity is validated in parseGrades; matching is exact ("min inclusive" plus the
 * upper bound per maxInclusive), so 94.96 falls in A's [88, 95) while 95.0 falls in A+'s [95, 100].
 */
export function gradeFor(standard: QualityStandard, score: number): string {
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    fail(`Score ${score} is outside 0—100; cannot look up a grade`);
  }
  const matched = standard.grades.find(
    (grade) => score >= grade.min && (score < grade.max || (grade.maxInclusive && score <= grade.max)),
  );
  if (matched === undefined) {
    fail(`Score ${score} is not covered by the grade table`);
  }
  return matched.grade;
}
