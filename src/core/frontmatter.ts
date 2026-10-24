/**
 * front matter 只解析扁平 `key: value`，不引入 YAML 库。
 * 纯函数：不读文件、不打印、不退出。
 */

export interface FrontMatter {
  fields: Record<string, string>;
  /** 1-based 行号，供 finding 定位。 */
  fieldLines: Record<string, number>;
  /** front matter 之后的正文（去掉了分隔行）。 */
  body: string;
  /** 正文第一行在原文中的 1-based 行号。 */
  bodyStartLine: number;
}

export class FrontMatterError extends Error {
  readonly hint: string;

  constructor(message: string, hint: string) {
    super(message);
    this.name = 'FrontMatterError';
    this.hint = hint;
  }
}

const KEY_VALUE = /^([A-Za-z0-9_-]+)[ \t]*:[ \t]*(.*)$/;

function isDelimiter(line: string | undefined): boolean {
  return line !== undefined && line.trim() === '---';
}

/**
 * 解析以 `---` 包裹的 front matter。
 *
 * 允许 CRLF 与开头的空白行；首个非空行必须是 `---`，否则视为“无法解析”，
 * 由命令层转成退出码 2（不是 CR-01）。
 */
export function parseFrontMatter(text: string): FrontMatter {
  const normalized = text.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);

  let open = 0;
  while (open < lines.length && (lines[open] ?? '').trim() === '') open += 1;

  if (!isDelimiter(lines[open])) {
    throw new FrontMatterError(
      '回执缺少 front matter：首个非空行不是 ---。',
      '在文件开头补 --- 包裹的 title/doc_type/status/owner/last_verified/verified_against。',
    );
  }

  let close = -1;
  for (let index = open + 1; index < lines.length; index += 1) {
    if (isDelimiter(lines[index])) {
      close = index;
      break;
    }
  }
  if (close === -1) {
    throw new FrontMatterError(
      '回执 front matter 未闭合：找不到结束的 --- 行。',
      '补上结束的 --- 行；front matter 里只写扁平的 key: value。',
    );
  }

  const fields: Record<string, string> = {};
  const fieldLines: Record<string, number> = {};
  for (let index = open + 1; index < close; index += 1) {
    const match = KEY_VALUE.exec((lines[index] ?? '').trim());
    if (!match) continue;
    const key = match[1] ?? '';
    let value = (match[2] ?? '').trim();
    const quoted =
      value.length >= 2 &&
      ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'")));
    if (quoted) value = value.slice(1, -1);
    fields[key] = value;
    fieldLines[key] = index + 1;
  }

  return {
    fields,
    fieldLines,
    body: lines.slice(close + 1).join('\n'),
    bodyStartLine: close + 2,
  };
}
