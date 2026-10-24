/**
 * `evidence` 命令层：证据复制、sha256/size 计算、索引读写。
 *
 * 退出码由 CLI 映射：
 * - 0：登记 / 列出（含空索引）；
 * - 1：同名证据已存在且未加 --force；
 * - 2：用法、源文件缺失/不是文件、日期非法、主题为空、索引损坏、读写失败。
 *
 * 只写 `<dir>/docs/engineering/evidence/`；add 复制源文件（不移动），索引用
 * `<index>.tmp-*` + rename 原子写；索引写失败且本次是新建目标文件时删除它。
 * 不打印堆栈。
 */

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import {
  EvidenceIndexError,
  buildEvidenceName,
  formatLocalDate,
  isValidDateString,
  normalizeTopic,
  parseEvidenceIndex,
  renderEvidenceLine,
  sha256Content,
  upsertEvidenceEntry,
} from '../core/evidence.ts';
import type { EvidenceEntry } from '../core/evidence.ts';

export const EVIDENCE_RELATIVE = join('docs', 'engineering', 'evidence');

export class EvidenceInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'EvidenceInputError';
    this.hint = hint;
    this.path = path;
  }
}

/** 同名证据冲突（退出码 1，不是输入错误）。 */
export class EvidenceConflictError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'EvidenceConflictError';
    this.hint = hint;
    this.path = path;
  }
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const absolute = resolveFrom(cwd, dir ?? '.');
  let stats: Stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new EvidenceInputError(
        '项目目录不存在。',
        '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
        absolute,
      );
    }
    throw new EvidenceInputError('无法读取项目目录。', '确认目录权限后重试。', absolute);
  }
  if (!stats.isDirectory()) {
    throw new EvidenceInputError('项目路径不是目录。', '--dir 指向项目目录，不是文件。', absolute);
  }
  return absolute;
}

/** 读索引；不存在返回空数组（list 的“证据为空”、add 的首次登记）。 */
function readIndex(evidenceDir: string): EvidenceEntry[] {
  const indexPath = join(evidenceDir, 'index.json');
  let stats: Stats;
  try {
    stats = statSync(indexPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return [];
    throw new EvidenceInputError('无法读取证据索引。', '确认索引路径与权限后重试。', indexPath);
  }
  if (!stats.isFile()) {
    throw new EvidenceInputError(
      '证据索引不是普通文件。',
      'index.json 应是数组；当前路径不是文件。',
      indexPath,
    );
  }

  let text: string;
  try {
    text = readFileSync(indexPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `读取证据索引失败${code === undefined ? '' : `（${code}）`}。`,
      '确认索引可读后重试。',
      indexPath,
    );
  }

  try {
    return parseEvidenceIndex(text);
  } catch (error) {
    if (error instanceof EvidenceIndexError) {
      throw new EvidenceInputError(error.message, error.hint, indexPath);
    }
    throw error;
  }
}

function writeIndex(evidenceDir: string, entries: readonly EvidenceEntry[]): string {
  const indexPath = join(evidenceDir, 'index.json');
  try {
    mkdirSync(dirname(indexPath), { recursive: true });
  } catch {
    throw new EvidenceInputError(
      '证据目录创建失败。',
      '确认 <项目>/docs/engineering/evidence 可写后重试。',
      indexPath,
    );
  }
  try {
    writeFileAtomic(indexPath, `${JSON.stringify(entries, null, 2)}\n`, { force: true });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `写证据索引失败${code === undefined ? '' : `（${code}）`}。`,
      '确认证据目录可写后重试；索引未更新。',
      indexPath,
    );
  }
  return indexPath;
}

function assertSourceFile(sourceAbsolute: string): Stats {
  let stats: Stats;
  try {
    stats = statSync(sourceAbsolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new EvidenceInputError(
        '源文件不存在。',
        '用 --from 指向存在的证据文件；相对路径按当前目录解析。',
        sourceAbsolute,
      );
    }
    throw new EvidenceInputError('无法读取源文件。', '确认文件权限后重试。', sourceAbsolute);
  }
  if (!stats.isFile()) {
    throw new EvidenceInputError(
      '源文件不是普通文件。',
      '--from 指向文件，不是目录。',
      sourceAbsolute,
    );
  }
  return stats;
}

export interface EvidenceAddOptions {
  /** `--from` 源文件。 */
  fromPath: string;
  /** `--topic` 主题。 */
  topic: string;
  /** `--date=YYYY-MM-DD`；缺省本机当天。 */
  date?: string;
  /** `--command` 可选来源命令。 */
  command?: string;
  /** `--dir`；默认当前目录。 */
  dir?: string;
  /** `--force`：允许覆盖同名证据并更新索引。 */
  force: boolean;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface EvidenceAddResult {
  entry: EvidenceEntry;
  targetPath: string;
  indexPath: string;
  /** 是否覆盖了已存在的同名证据。 */
  replaced: boolean;
}

/**
 * 复制源文件到 `<dir>/docs/engineering/evidence/<topic>-<date>.<ext>`，
 * 计算 sha256/size，更新 index.json（按 name 升序、同 name 替换）。
 */
export function addEvidence(options: EvidenceAddOptions): EvidenceAddResult {
  const sourceAbsolute = resolveFrom(options.cwd, options.fromPath);
  assertSourceFile(sourceAbsolute);

  const date = options.date ?? formatLocalDate(new Date());
  if (!isValidDateString(date)) {
    throw new EvidenceInputError(
      `日期不是合法的 YYYY-MM-DD：${date}。`,
      '用 --date=YYYY-MM-DD 传真实存在的日期（如 2026-10-25），不传则取本机当天。',
    );
  }

  const normalizedTopic = normalizeTopic(options.topic);
  if (normalizedTopic === '') {
    throw new EvidenceInputError(
      '主题规范化后为空。',
      '--topic 至少包含一个非空白、非斜杠字符；空白与斜杠会被替换为 -。',
    );
  }

  const extension = extname(sourceAbsolute);
  if (extension === '') {
    throw new EvidenceInputError(
      '源文件没有扩展名，无法按 <topic>-<date>.<ext> 命名。',
      '换一个有扩展名的源文件，或先把源文件保存成带扩展名的文件。',
      sourceAbsolute,
    );
  }

  let command: string | undefined;
  if (options.command !== undefined) {
    command = options.command.trim();
    if (command === '') {
      throw new EvidenceInputError(
        '--command 不能为空字符串。',
        '去掉 --command，或写产生该证据的命令。',
      );
    }
  }

  const dir = resolveProjectDir(options.cwd, options.dir);
  const evidenceDir = join(dir, EVIDENCE_RELATIVE);
  const entries = readIndex(evidenceDir);

  const name = buildEvidenceName(normalizedTopic, date, sourceAbsolute);
  const targetPath = join(evidenceDir, name);
  const replaced = existsSync(targetPath);
  if (replaced && !options.force) {
    throw new EvidenceConflictError(
      '同名证据已存在。',
      '加 --force 覆盖并更新索引，或换一个 --topic/--date。',
      targetPath,
    );
  }

  let content: Buffer;
  try {
    content = readFileSync(sourceAbsolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `读取源文件失败${code === undefined ? '' : `（${code}）`}。`,
      '确认源文件可读后重试。',
      sourceAbsolute,
    );
  }

  try {
    mkdirSync(evidenceDir, { recursive: true });
  } catch {
    throw new EvidenceInputError(
      '证据目录创建失败。',
      '确认 <项目>/docs/engineering/evidence 可写后重试。',
      evidenceDir,
    );
  }
  try {
    copyFileSync(sourceAbsolute, targetPath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `复制证据失败${code === undefined ? '' : `（${code}）`}。`,
      '确认证据目录可写后重试；索引未更新。',
      targetPath,
    );
  }

  const entry: EvidenceEntry = {
    name,
    sha256: sha256Content(content),
    size: content.byteLength,
    source: options.fromPath,
    ...(command !== undefined ? { command } : {}),
    date,
  };
  const updated = upsertEvidenceEntry(entries, entry);
  let indexPath: string;
  try {
    indexPath = writeIndex(evidenceDir, updated);
  } catch (error) {
    // 索引没写成功：新建的目标文件要删掉，避免“有文件无索引”；--force 覆盖的旧文件已无法恢复。
    if (!replaced) {
      try {
        rmSync(targetPath, { force: true });
      } catch {
        // best effort：删不掉时在下面按实际状态提示人工清理。
      }
    }
    if (error instanceof EvidenceInputError) {
      const hint = replaced
        ? '索引未更新；同名证据已被覆盖且无法恢复，请按实际文件手工重建索引（或修复后重试）。'
        : existsSync(targetPath)
          ? '索引未更新；本次新复制的文件未能删除，请手工删除后再重试。'
          : '索引未更新；本次新复制的证据文件已删除，修复证据目录权限后重试。';
      throw new EvidenceInputError(error.message, hint, error.path);
    }
    throw error;
  }

  return { entry, targetPath, indexPath, replaced };
}

export interface EvidenceListOptions {
  /** `--dir`；默认当前目录。 */
  dir?: string;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface EvidenceListResult {
  entries: EvidenceEntry[];
  indexPath: string;
  /** 索引文件是否存在；不存在时 entries 为空。 */
  exists: boolean;
}

export function listEvidence(options: EvidenceListOptions): EvidenceListResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const evidenceDir = join(dir, EVIDENCE_RELATIVE);
  const indexPath = join(evidenceDir, 'index.json');
  const exists = existsSync(indexPath);
  return { entries: readIndex(evidenceDir), indexPath, exists };
}

export { renderEvidenceLine };
