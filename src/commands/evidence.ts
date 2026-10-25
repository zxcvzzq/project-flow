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
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, extname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { withLock, LockError } from '../core/lock.ts';
import { createRunId } from '../core/run-log.ts';
import {
  EvidenceIndexError,
  buildEvidenceName,
  formatLocalDate,
  isValidDateString,
  normalizeTopic,
  parseEvidenceIndex,
  renderEvidenceLine,
  sha256Content,
  sortEvidenceEntries,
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
  /** `--break-lock`：删除陈旧锁后再写；默认 false。 */
  breakLock?: boolean;
  /** `--no-wait`：锁被占用时立即失败；默认等待 2s。 */
  noWait?: boolean;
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
 *
 * 并发：整个“读索引—判冲突—复制—写索引”在 `<index>.lock` 内，避免两个 add
 * 同时读到旧索引后互相覆盖。`--force` 覆盖前先把旧文件 rename 成 `.bak-<runId>`，
 * 索引写成功后再删；索引失败则恢复旧文件，避免“覆盖后不可恢复”。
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
  try {
    mkdirSync(evidenceDir, { recursive: true });
  } catch {
    throw new EvidenceInputError(
      '证据目录创建失败。',
      '确认 <项目>/docs/engineering/evidence 可写后重试。',
      evidenceDir,
    );
  }

  const name = buildEvidenceName(normalizedTopic, date, sourceAbsolute);
  const targetPath = join(evidenceDir, name);
  const lockPath = join(evidenceDir, 'index.json.lock');
  const runId = createRunId();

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
    return withLock(
      lockPath,
      () => {
        const entries = readIndex(evidenceDir);
        const replaced = existsSync(targetPath);
        if (replaced && !options.force) {
          throw new EvidenceConflictError(
            '同名证据已存在。',
            '加 --force 覆盖并更新索引，或换一个 --topic/--date。',
            targetPath,
          );
        }

        let backupPath: string | undefined;
        if (replaced) {
          backupPath = `${targetPath}.bak-${runId}`;
          try {
            renameSync(targetPath, backupPath);
          } catch (error) {
            const code = (error as NodeJS.ErrnoException).code;
            throw new EvidenceInputError(
              `备份同名证据失败${code === undefined ? '' : `（${code}）`}。`,
              '确认证据目录可写后重试；未覆盖旧文件。',
              targetPath,
            );
          }
        }

        try {
          copyFileSync(sourceAbsolute, targetPath);
        } catch (error) {
          if (backupPath !== undefined) {
            try {
              renameSync(backupPath, targetPath);
            } catch {
              // best effort：下面按实际状态提示。
            }
          }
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
        try {
          const indexPath = writeIndex(evidenceDir, updated);
          if (backupPath !== undefined) {
            try {
              rmSync(backupPath, { force: true });
            } catch {
              // best effort：残留 .bak 不影响索引，verify 会把它当普通文件忽略。
            }
          }
          return { entry, targetPath, indexPath, replaced };
        } catch (error) {
          if (backupPath !== undefined) {
            try {
              rmSync(targetPath, { force: true });
              renameSync(backupPath, targetPath);
            } catch {
              // best effort：下面按实际状态提示。
            }
          } else if (!replaced) {
            try {
              rmSync(targetPath, { force: true });
            } catch {
              // best effort：删不掉时在下面按实际状态提示人工清理。
            }
          }
          if (error instanceof EvidenceInputError) {
            const hint = replaced
              ? '索引未更新；已尝试恢复同名旧证据，请核对文件与索引后再重试。'
              : existsSync(targetPath)
                ? '索引未更新；本次新复制的文件未能删除，请手工删除后再重试。'
                : '索引未更新；本次新复制的证据文件已删除，修复证据目录权限后重试。';
            throw new EvidenceInputError(error.message, hint, error.path);
          }
          throw error;
        }
      },
      { waitMs: options.noWait === true ? 0 : 2_000, breakStale: options.breakLock === true, command: 'evidence:add' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new EvidenceInputError(error.message, error.hint, error.path);
    }
    throw error;
  }
}

export type EvidenceIssueKind = 'missing' | 'size' | 'sha256' | 'orphan';

export interface EvidenceIssue {
  kind: EvidenceIssueKind;
  name: string;
  detail: string;
}

export interface EvidenceVerifyOptions {
  dir?: string;
  cwd: string;
  /** `--fix`：删掉缺失条目的索引项、把可解析的孤儿文件补进索引；不删文件。 */
  fix?: boolean;
  /** 仅 `--fix` 生效：是否需要清理陈旧锁。 */
  breakLock?: boolean;
}

export interface EvidenceVerifyResult {
  indexPath: string;
  entries: number;
  issues: EvidenceIssue[];
  fixed: boolean;
  /** 本次修复动作数（丢弃缺失项 + 补登孤儿）；未 --fix 时为 0。 */
  fixedCount: number;
}

function specialEvidenceFile(name: string): boolean {
  return (
    name === 'index.json' ||
    name === 'gate-latest.json' ||
    name === 'runs.jsonl' ||
    name.endsWith('.lock') ||
    name.startsWith('index.json.tmp-') ||
    name.includes('.bak-')
  );
}

function collectEvidenceIssues(
  evidenceDir: string,
  entries: readonly EvidenceEntry[],
): { issues: EvidenceIssue[]; files: Set<string> } {
  const issues: EvidenceIssue[] = [];
  const files = new Set<string>();
  try {
    for (const item of readdirSync(evidenceDir, { withFileTypes: true })) {
      if (item.isFile()) files.add(item.name);
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new EvidenceInputError(
      `读取证据目录失败${code === undefined ? '' : `（${code}）`}。`,
      '确认目录可读后重试。',
      evidenceDir,
    );
  }

  for (const entry of entries) {
    if (!files.has(entry.name)) {
      issues.push({ kind: 'missing', name: entry.name, detail: '索引有条目，文件不存在' });
      continue;
    }
    let content: Buffer;
    try {
      content = readFileSync(join(evidenceDir, entry.name));
    } catch {
      issues.push({ kind: 'missing', name: entry.name, detail: '索引有条目，文件不可读' });
      continue;
    }
    if (content.byteLength !== entry.size) {
      issues.push({
        kind: 'size',
        name: entry.name,
        detail: `文件 ${content.byteLength} 字节，索引 ${entry.size} 字节`,
      });
      continue;
    }
    if (sha256Content(content) !== entry.sha256) {
      issues.push({ kind: 'sha256', name: entry.name, detail: '文件 sha256 与索引不一致' });
    }
  }

  const known = new Set(entries.map((entry) => entry.name));
  for (const name of [...files].sort()) {
    if (specialEvidenceFile(name) || known.has(name)) continue;
    issues.push({ kind: 'orphan', name, detail: '文件存在但未登记索引' });
  }
  return { issues, files };
}

/**
 * 校验索引 ↔ 文件一致性；`--fix` 只做可逆修复：丢弃缺失条目的索引项、
 * 把 `<topic>-<date>.<ext>` 的孤儿文件补登（source 记 `(recovered)`）。
 * 哈希/大小不一致不自动“洗白”，保留条目并继续报错，交人判断。
 */
export function verifyEvidence(options: EvidenceVerifyOptions): EvidenceVerifyResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const evidenceDir = join(dir, EVIDENCE_RELATIVE);
  const indexPath = join(evidenceDir, 'index.json');

  if (options.fix !== true) {
    const entries = readIndex(evidenceDir);
    const { issues } = collectEvidenceIssues(evidenceDir, entries);
    return { indexPath, entries: entries.length, issues, fixed: false, fixedCount: 0 };
  }

  try {
    return withLock(
      `${indexPath}.lock`,
      () => {
        const entries = readIndex(evidenceDir);
        const { issues, files } = collectEvidenceIssues(evidenceDir, entries);
        const kept = entries.filter((entry) => files.has(entry.name));
        const existing = new Set(kept.map((entry) => entry.name));
        let fixedCount = entries.length - kept.length;

        for (const issue of issues) {
          if (issue.kind !== 'orphan') continue;
          const match = /^(.*)-(\d{4}-\d{2}-\d{2})(\.[^.]+)$/.exec(issue.name);
          if (match === null) continue;
          const date = match[2];
          if (date === undefined) continue;
          try {
            const content = readFileSync(join(evidenceDir, issue.name));
            kept.push({
              name: issue.name,
              sha256: sha256Content(content),
              size: content.byteLength,
              source: '(recovered)',
              date,
            });
            existing.add(issue.name);
            fixedCount += 1;
          } catch {
            // 读不到就保留 orphan 问题，不猜内容。
          }
        }

        // 仍存在的问题：哈希/大小不一致、无法解析的孤儿、读取失败的孤儿。
        const remaining = issues.filter((issue) => {
          if (issue.kind === 'missing') return false;
          if (issue.kind === 'orphan') return !existing.has(issue.name);
          return true;
        });

        writeIndex(evidenceDir, sortEvidenceEntries(kept));
        return {
          indexPath,
          entries: kept.length,
          issues: remaining,
          fixed: true,
          fixedCount,
        };
      },
      { waitMs: 2_000, breakStale: options.breakLock === true, command: 'evidence:verify' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new EvidenceInputError(error.message, error.hint, error.path);
    }
    throw error;
  }
}

export const DEFAULT_EVIDENCE_LIST_LIMIT = 100;

export interface EvidenceListOptions {
  /** `--dir`；默认当前目录。 */
  dir?: string;
  /** 最多返回条数；缺省 100。 */
  limit?: number;
  /** `--all`：不截断；与 limit 同时出现时 all 优先。 */
  all?: boolean;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface EvidenceListResult {
  /** 截断后的条目（按 name 升序）。 */
  entries: EvidenceEntry[];
  indexPath: string;
  /** 索引文件是否存在；不存在时 entries 为空。 */
  exists: boolean;
  /** 截断前总数。 */
  total: number;
  /** 是否因 limit/默认上限截断。 */
  truncated: boolean;
}

export function listEvidence(options: EvidenceListOptions): EvidenceListResult {
  const dir = resolveProjectDir(options.cwd, options.dir);
  const evidenceDir = join(dir, EVIDENCE_RELATIVE);
  const indexPath = join(evidenceDir, 'index.json');
  const exists = existsSync(indexPath);
  const all = readIndex(evidenceDir);
  const limit = options.all === true ? all.length : (options.limit ?? DEFAULT_EVIDENCE_LIST_LIMIT);
  const entries = all.slice(0, Math.max(0, limit));
  return {
    entries,
    indexPath,
    exists,
    total: all.length,
    truncated: entries.length < all.length,
  };
}

export { renderEvidenceLine };
