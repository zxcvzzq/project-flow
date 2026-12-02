/**
 * Front matter: parse flat `key: value` only, no YAML library.
 * Pure functions: no file reads, no printing, no exits.
 */

export interface FrontMatter {
  fields: Record<string, string>;
  /** 1-based line number, for finding locations. */
  fieldLines: Record<string, number>;
  /** Body after the front matter (delimiter lines removed). */
  body: string;
  /** 1-based line number of the body's first line in the original text. */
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
 * Parse front matter delimited by `---`.
 *
 * CRLF and leading blank lines are allowed; the first non-empty line must be
 * `---`, otherwise it is "cannot parse" and the command layer maps it to exit
 * code 2 (not CR-01).
 */
export function parseFrontMatter(text: string): FrontMatter {
  const normalized = text.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);

  let open = 0;
  while (open < lines.length && (lines[open] ?? '').trim() === '') open += 1;

  if (!isDelimiter(lines[open])) {
    throw new FrontMatterError(
      'Receipt is missing front matter: the first non-empty line is not ---.',
      'Add a --- delimited block at the top of the file with title/doc_type/status/owner/last_verified/verified_against.',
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
      'Receipt front matter is not closed: no closing --- line found.',
      'Add the closing --- line; front matter holds flat key: value pairs only.',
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
