/**
 * Documentation-system core: parse `docs/.doc-system.json`, validate the front
 * matter and local links of managed documents.
 *
 * Pure functions: no file reads, no printing, no exits; filesystem access lives
 * in `src/commands/doc.ts`.
 *
 * v1 scope (intentionally narrow; the kit's `check-doc-system.py` remains the
 * full rule set):
 * - only the 9 metadata fields, enums/dates, verified_against for active
 *   current-state/contract docs, replaced_by for deprecated docs, and local
 *   Markdown links;
 * - **does not check** required doc_type sections, the three generated sections,
 *   or the legacy LESSON exception.
 */

/** Fixed config file: relative to the `docs/` directory. */
export const DOC_SYSTEM_FILE = '.doc-system.json';

/** The only supported config format version. */
export const DOC_FORMAT_VERSION = 1;

/** The 9 required metadata fields (fixed report order for reproducible output). */
export const REQUIRED_META_FIELDS = [
  'title',
  'doc_type',
  'maintenance_mode',
  'status',
  'owner',
  'audience',
  'source_of_truth',
  'last_verified',
  'verified_against',
] as const;

export type RequiredMetaField = (typeof REQUIRED_META_FIELDS)[number];

export const DOC_TYPES = [
  'index',
  'requirement',
  'design',
  'current-state',
  'contract',
  'guide',
  'decision',
  'record',
  'evidence',
] as const;

export const DOC_MAINTENANCE_MODES = ['manual', 'generated', 'evidence'] as const;

export const DOC_STATUSES = ['active', 'needs-verification', 'deprecated', 'archived'] as const;

/** Active current-state/contract docs may not use these placeholders to fake "currently verified". */
export const PLACEHOLDER_VERIFIED_AGAINST = ['not-version-bound', 'unknown', 'pending', 'tbd'];

const LAST_VERIFIED_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LINK_PATTERN = /!?\[[^\]]*\]\(([^)]*)\)/g;

export interface DocSystemConfig {
  formatVersion: number;
  project: string;
  allowEmptyManagedDocs: boolean;
  /** Managed paths relative to the `docs/` directory (trimmed, config order preserved). */
  managedDocs: string[];
}

export type DocConfigResult =
  | { ok: true; config: DocSystemConfig }
  | { ok: false; message: string };

export interface DocFrontMatter {
  fields: Record<string, string>;
  /** Body after the front matter. */
  body: string;
}

export type DocFrontMatterResult =
  | { ok: true; frontMatter: DocFrontMatter }
  | { ok: false; message: string };

export interface LocalLink {
  /** Original target (trimmed, optional < > removed), used to name the failing link. */
  target: string;
  /** Decoded local path with #fragment / ?query removed; an empty string means an empty target. */
  path: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Parse the config file text. Missing fields, wrong types and an empty list
 * (without an explicit allow) are rejected here. Callers wrap `message` in an
 * error that includes the path.
 */
export function parseDocSystemConfig(text: string): DocConfigResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: 'Not valid JSON.' };
  }
  if (!isPlainObject(parsed)) {
    return { ok: false, message: 'Top level must be an object.' };
  }

  if (!Object.hasOwn(parsed, 'format_version')) {
    return { ok: false, message: 'Missing format_version (only 1 is supported).' };
  }
  if (parsed.format_version !== DOC_FORMAT_VERSION) {
    return { ok: false, message: 'format_version only supports 1.' };
  }

  if (!Object.hasOwn(parsed, 'project')) {
    return { ok: false, message: 'Missing project (non-empty string).' };
  }
  if (typeof parsed.project !== 'string' || parsed.project.trim() === '') {
    return { ok: false, message: 'project must be a non-empty string.' };
  }

  let allowEmpty = false;
  if (Object.hasOwn(parsed, 'allow_empty_managed_docs')) {
    if (typeof parsed.allow_empty_managed_docs !== 'boolean') {
      return { ok: false, message: 'allow_empty_managed_docs must be a boolean.' };
    }
    allowEmpty = parsed.allow_empty_managed_docs;
  }

  if (!Object.hasOwn(parsed, 'managed_docs')) {
    return { ok: false, message: 'Missing managed_docs (array of strings relative to the docs directory).' };
  }
  const rawManaged = parsed.managed_docs;
  if (!Array.isArray(rawManaged)) {
    return { ok: false, message: 'managed_docs must be an array of strings.' };
  }
  const managedDocs: string[] = [];
  for (const item of rawManaged) {
    if (typeof item !== 'string' || item.trim() === '') {
      return { ok: false, message: 'managed_docs entries must be non-empty strings.' };
    }
    managedDocs.push(item.trim());
  }
  if (managedDocs.length === 0 && !allowEmpty) {
    return {
      ok: false,
      message: 'managed_docs is empty; set allow_empty_managed_docs=true if this is intentional.',
    };
  }

  return {
    ok: true,
    config: {
      formatVersion: DOC_FORMAT_VERSION,
      project: parsed.project,
      allowEmptyManagedDocs: allowEmpty,
      managedDocs,
    },
  };
}

/**
 * Parse document front matter (flat `key: value`, same shape as the receipt
 * parser but with its own wording).
 *
 * Matches the kit checker: reject empty keys, duplicate keys and lines that are
 * not `key: value`; strip one layer of surrounding quotes. Parse only, no field
 * semantics.
 */
export function parseDocFrontMatter(text: string): DocFrontMatterResult {
  const normalized = text.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);

  let open = 0;
  while (open < lines.length && (lines[open] ?? '').trim() === '') open += 1;
  if ((lines[open] ?? '').trim() !== '---') {
    return { ok: false, message: 'Missing YAML front matter (the first non-empty line must be ---).' };
  }

  let close = -1;
  for (let index = open + 1; index < lines.length; index += 1) {
    if ((lines[index] ?? '').trim() === '---') {
      close = index;
      break;
    }
  }
  if (close === -1) {
    return { ok: false, message: 'front matter is not closed (missing closing --- line).' };
  }

  const fields: Record<string, string> = {};
  for (let index = open + 1; index < close; index += 1) {
    const line = (lines[index] ?? '').trim();
    if (line === '' || line.startsWith('#')) continue;
    const colon = line.indexOf(':');
    if (colon <= 0) {
      return { ok: false, message: `front matter line ${index + 1} is not key: value.` };
    }
    const key = line.slice(0, colon).trim();
    let value = line.slice(colon + 1).trim();
    if (key === '') {
      return { ok: false, message: `front matter line ${index + 1} has an empty key.` };
    }
    if (Object.hasOwn(fields, key)) {
      return { ok: false, message: `front matter line ${index + 1} repeats key '${key}'.` };
    }
    if (value.length >= 2) {
      const first = value[0];
      const last = value[value.length - 1];
      if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
        value = value.slice(1, -1);
      }
    }
    fields[key] = value;
  }

  return {
    ok: true,
    frontMatter: { fields, body: lines.slice(close + 1).join('\n') },
  };
}

function hasValue(fields: Record<string, string>, key: string): boolean {
  const value = fields[key];
  return value !== undefined && value.trim() !== '';
}

/**
 * Validate the 9 metadata fields and status rules; return human-readable error
 * messages (an empty array means pass). Semantic validation only; whether a
 * `deprecated` doc's replaced_by target exists is checked by the command layer.
 */
export function validateDocMetadata(fields: Record<string, string>): string[] {
  const messages: string[] = [];

  for (const field of REQUIRED_META_FIELDS) {
    if (!Object.hasOwn(fields, field)) {
      messages.push(`missing metadata field '${field}'`);
    } else if ((fields[field] ?? '').trim() === '') {
      messages.push(`metadata field '${field}' is empty`);
    }
  }

  const docType = fields.doc_type;
  if (hasValue(fields, 'doc_type') && !DOC_TYPES.includes(docType as (typeof DOC_TYPES)[number])) {
    messages.push(`invalid doc_type '${docType}'`);
  }

  const mode = fields.maintenance_mode;
  if (
    hasValue(fields, 'maintenance_mode') &&
    !DOC_MAINTENANCE_MODES.includes(mode as (typeof DOC_MAINTENANCE_MODES)[number])
  ) {
    messages.push(`invalid maintenance_mode '${mode}'`);
  }

  const status = fields.status;
  if (hasValue(fields, 'status') && !DOC_STATUSES.includes(status as (typeof DOC_STATUSES)[number])) {
    messages.push(`invalid status '${status}'`);
  }

  if (hasValue(fields, 'last_verified')) {
    if (!LAST_VERIFIED_PATTERN.test(fields.last_verified ?? '')) {
      messages.push('last_verified must use YYYY-MM-DD');
    }
  }

  const verifiedAgainst = (fields.verified_against ?? '').trim();
  if (
    fields.status === 'active' &&
    (fields.doc_type === 'current-state' || fields.doc_type === 'contract') &&
    verifiedAgainst !== '' &&
    PLACEHOLDER_VERIFIED_AGAINST.includes(verifiedAgainst.toLowerCase())
  ) {
    messages.push(
      `active ${fields.doc_type} verified_against must bind a commit/tag/schema version, not the placeholder '${verifiedAgainst}'`,
    );
  }

  if (fields.status === 'deprecated' && (fields.replaced_by ?? '').trim() === '') {
    messages.push('deprecated documents must set replaced_by (local path or http(s) URL)');
  }

  return messages;
}

/** Remove fenced code block (``` / ~~~) content while preserving line count. */
function stripFencedCode(text: string): string {
  const out: string[] = [];
  let fence: string | null = null;
  for (const line of text.split('\n')) {
    const match = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fence === null) {
      if (match !== null) {
        fence = match[1]?.[0] ?? '`';
        out.push('');
      } else {
        out.push(line);
      }
    } else {
      if (match !== null && match[1]?.[0] === fence) fence = null;
      out.push('');
    }
  }
  return out.join('\n');
}

function stripInlineCode(text: string): string {
  return text.replace(/`[^`\n]*`/g, '');
}

function isExternalTarget(target: string): boolean {
  return (
    target.startsWith('http://') ||
    target.startsWith('https://') ||
    target.startsWith('mailto:') ||
    target.startsWith('#') ||
    target.startsWith('data:')
  );
}

function extractTarget(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('<')) {
    const end = trimmed.indexOf('>');
    if (end > 0) return trimmed.slice(1, end).trim();
  }
  const first = trimmed.split(/\s+/)[0] ?? '';
  return first;
}

function localPath(target: string): string {
  const withoutFragment = target.split('#')[0] ?? '';
  const withoutQuery = withoutFragment.split('?')[0] ?? '';
  if (withoutQuery === '') return '';
  try {
    return decodeURIComponent(withoutQuery);
  } catch {
    return withoutQuery;
  }
}

/**
 * Extract local Markdown links (including images) that need checking.
 *
 * - Strip fenced code and inline code first so examples are not treated as real links;
 * - ignore http(s)/mailto/#/data;
 * - keep empty targets (`[]()`); the command layer reports "empty link target";
 * - the returned `path` is decoded and has fragment/query removed; callers
 *   resolve relative paths against the document's directory.
 */
export function findLocalLinks(body: string): LocalLink[] {
  const text = stripInlineCode(stripFencedCode(body));
  const links: LocalLink[] = [];
  for (const match of text.matchAll(LINK_PATTERN)) {
    const raw = match[1] ?? '';
    const target = extractTarget(raw);
    if (target === '') {
      links.push({ target, path: '' });
      continue;
    }
    if (isExternalTarget(target)) continue;
    links.push({ target, path: localPath(target) });
  }
  return links;
}

/** `replaced_by` accepts multiple targets separated by commas, semicolons or whitespace. */
export function splitReplacedBy(value: string): string[] {
  return value
    .split(/[,;]\s*|\s+/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}
