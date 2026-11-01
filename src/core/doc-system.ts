/**
 * 文档系统核心：解析 `docs/.doc-system.json`、校验纳管文档的 front matter 与本地链接。
 *
 * 纯函数：不读文件、不打印、不退出；文件系统访问留给 `src/commands/doc.ts`。
 *
 * v1 范围（有意收窄，完整规则仍以启动包 `check-doc-system.py` 为准）：
 * - 只查 9 项元数据、枚举/日期、active current-state/contract 的 verified_against、
 *   deprecated 的 replaced_by 与本地 Markdown 链接；
 * - **不查** doc_type 必需章节、generated 三节、legacy LESSON 例外。
 */

/** 固定配置文件：相对 `docs/` 目录。 */
export const DOC_SYSTEM_FILE = '.doc-system.json';

/** 唯一支持的配置格式版本。 */
export const DOC_FORMAT_VERSION = 1;

/** 9 个必需元数据字段（按报告顺序固定，保证输出可复现）。 */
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

/** active 的 current-state/contract 不允许用这些占位值冒充“当前已验证”。 */
export const PLACEHOLDER_VERIFIED_AGAINST = ['not-version-bound', 'unknown', 'pending', 'tbd'];

const LAST_VERIFIED_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LINK_PATTERN = /!?\[[^\]]*\]\(([^)]*)\)/g;

export interface DocSystemConfig {
  formatVersion: number;
  project: string;
  allowEmptyManagedDocs: boolean;
  /** 相对 `docs/` 目录的纳管路径（已去首尾空白，保持配置顺序）。 */
  managedDocs: string[];
}

export type DocConfigResult =
  | { ok: true; config: DocSystemConfig }
  | { ok: false; message: string };

export interface DocFrontMatter {
  fields: Record<string, string>;
  /** front matter 之后的正文。 */
  body: string;
}

export type DocFrontMatterResult =
  | { ok: true; frontMatter: DocFrontMatter }
  | { ok: false; message: string };

export interface LocalLink {
  /** 原样目标（已去首尾空白与可选 < >），用于报错点名。 */
  target: string;
  /** 解码并去掉 #fragment / ?query 后的本地路径；空串表示目标为空。 */
  path: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * 解析配置文件文本。缺字段、类型不对、空清单（未显式 allow）都在这里拒绝。
 * 调用方负责把 `message` 包进带路径的错误里。
 */
export function parseDocSystemConfig(text: string): DocConfigResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: '不是合法 JSON。' };
  }
  if (!isPlainObject(parsed)) {
    return { ok: false, message: '顶层必须是对象。' };
  }

  if (!Object.hasOwn(parsed, 'format_version')) {
    return { ok: false, message: '缺少 format_version（当前只支持 1）。' };
  }
  if (parsed.format_version !== DOC_FORMAT_VERSION) {
    return { ok: false, message: 'format_version 只支持 1。' };
  }

  if (!Object.hasOwn(parsed, 'project')) {
    return { ok: false, message: '缺少 project（非空字符串）。' };
  }
  if (typeof parsed.project !== 'string' || parsed.project.trim() === '') {
    return { ok: false, message: 'project 必须是非空字符串。' };
  }

  let allowEmpty = false;
  if (Object.hasOwn(parsed, 'allow_empty_managed_docs')) {
    if (typeof parsed.allow_empty_managed_docs !== 'boolean') {
      return { ok: false, message: 'allow_empty_managed_docs 必须是布尔值。' };
    }
    allowEmpty = parsed.allow_empty_managed_docs;
  }

  if (!Object.hasOwn(parsed, 'managed_docs')) {
    return { ok: false, message: '缺少 managed_docs（相对 docs 目录的字符串数组）。' };
  }
  const rawManaged = parsed.managed_docs;
  if (!Array.isArray(rawManaged)) {
    return { ok: false, message: 'managed_docs 必须是字符串数组。' };
  }
  const managedDocs: string[] = [];
  for (const item of rawManaged) {
    if (typeof item !== 'string' || item.trim() === '') {
      return { ok: false, message: 'managed_docs 条目必须是非空字符串。' };
    }
    managedDocs.push(item.trim());
  }
  if (managedDocs.length === 0 && !allowEmpty) {
    return {
      ok: false,
      message: 'managed_docs 为空；确属有意请设置 allow_empty_managed_docs=true。',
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
 * 解析文档 front matter（扁平 `key: value`，与回执解析器同形，但不复用其回执措辞）。
 *
 * 与启动包检查器一致：拒绝空键、重复键与不是 `key: value` 的行；
 * 引号包裹的值去掉一层引号。只解析，不做字段语义校验。
 */
export function parseDocFrontMatter(text: string): DocFrontMatterResult {
  const normalized = text.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);

  let open = 0;
  while (open < lines.length && (lines[open] ?? '').trim() === '') open += 1;
  if ((lines[open] ?? '').trim() !== '---') {
    return { ok: false, message: '缺少 YAML front matter（首个非空行必须是 ---）。' };
  }

  let close = -1;
  for (let index = open + 1; index < lines.length; index += 1) {
    if ((lines[index] ?? '').trim() === '---') {
      close = index;
      break;
    }
  }
  if (close === -1) {
    return { ok: false, message: 'front matter 未闭合（缺少结束的 --- 行）。' };
  }

  const fields: Record<string, string> = {};
  for (let index = open + 1; index < close; index += 1) {
    const line = (lines[index] ?? '').trim();
    if (line === '' || line.startsWith('#')) continue;
    const colon = line.indexOf(':');
    if (colon <= 0) {
      return { ok: false, message: `front matter 第 ${index + 1} 行不是 key: value。` };
    }
    const key = line.slice(0, colon).trim();
    let value = line.slice(colon + 1).trim();
    if (key === '') {
      return { ok: false, message: `front matter 第 ${index + 1} 行键为空。` };
    }
    if (Object.hasOwn(fields, key)) {
      return { ok: false, message: `front matter 第 ${index + 1} 行键重复：'${key}'。` };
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
 * 校验 9 项元数据与状态相关规则；返回人类可读的错误消息（空数组 = 通过）。
 * 只做语义校验；`deprecated` 的 replaced_by 目标是否存在由命令层查文件系统。
 */
export function validateDocMetadata(fields: Record<string, string>): string[] {
  const messages: string[] = [];

  for (const field of REQUIRED_META_FIELDS) {
    if (!Object.hasOwn(fields, field)) {
      messages.push(`缺少元数据字段 '${field}'`);
    } else if ((fields[field] ?? '').trim() === '') {
      messages.push(`元数据字段 '${field}' 为空`);
    }
  }

  const docType = fields.doc_type;
  if (hasValue(fields, 'doc_type') && !DOC_TYPES.includes(docType as (typeof DOC_TYPES)[number])) {
    messages.push(`非法 doc_type '${docType}'`);
  }

  const mode = fields.maintenance_mode;
  if (
    hasValue(fields, 'maintenance_mode') &&
    !DOC_MAINTENANCE_MODES.includes(mode as (typeof DOC_MAINTENANCE_MODES)[number])
  ) {
    messages.push(`非法 maintenance_mode '${mode}'`);
  }

  const status = fields.status;
  if (hasValue(fields, 'status') && !DOC_STATUSES.includes(status as (typeof DOC_STATUSES)[number])) {
    messages.push(`非法 status '${status}'`);
  }

  if (hasValue(fields, 'last_verified')) {
    if (!LAST_VERIFIED_PATTERN.test(fields.last_verified ?? '')) {
      messages.push('last_verified 必须使用 YYYY-MM-DD');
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
      `active ${fields.doc_type} 的 verified_against 必须绑定 commit/tag/schema 版本，不能是占位值 '${verifiedAgainst}'`,
    );
  }

  if (fields.status === 'deprecated' && (fields.replaced_by ?? '').trim() === '') {
    messages.push('deprecated 文档必须设置 replaced_by（本地路径或 http(s) URL）');
  }

  return messages;
}

/** 去掉 fenced code block（``` / ~~~）内容，保留行数。 */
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
 * 提取正文中需要检查的本地 Markdown 链接（含图片）。
 *
 * - 先去掉 fenced code 与行内代码，避免示例被当成真链接；
 * - 忽略 http(s)/mailto/#/data；
 * - 保留空目标（`[]()`），由命令层报“链接目标为空”；
 * - 返回的 `path` 已解码并去掉 fragment/query，但相对路径由调用方按文件所在目录解析。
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

/** `replaced_by` 支持逗号/分号/空白分隔多个目标。 */
export function splitReplacedBy(value: string): string[] {
  return value
    .split(/[,;]\s*|\s+/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}
