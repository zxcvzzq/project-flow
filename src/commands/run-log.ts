/**
 * 运行台账的 IO 层：追加、读取、裁剪。只写
 * `<项目>/docs/engineering/evidence/runs.jsonl`，不做业务判断。
 *
 * - 追加/裁剪都走 `<台账>.lock`，避免 gate 与 prune 同时写；
 * - 追加用 appendFileSync（O_APPEND），裁剪用临时文件 + rename；
 * - 坏行不阻断读取：返回 invalid 计数，由命令层提示；
 * - 不打印堆栈；错误由 CLI 映射为错误信封。
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { withLock, LockError } from '../core/lock.ts';
import {
  RUN_LOG_RELATIVE,
  parseRunLog,
  pruneRunRecords,
  serializeRunLog,
} from '../core/run-log.ts';
import type { RunLogRecord } from '../core/run-log.ts';

export class RunLogInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'RunLogInputError';
    this.hint = hint;
    this.path = path;
  }
}

export function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const absolute = isAbsolute(dir ?? '.') ? (dir ?? '.') : resolve(cwd, dir ?? '.');
  let stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new RunLogInputError('项目目录不存在。', '用 --dir 指向存在的项目目录。', absolute);
    }
    throw new RunLogInputError('无法读取项目目录。', '确认目录权限后重试。', absolute);
  }
  if (!stats.isDirectory()) {
    throw new RunLogInputError('项目路径不是目录。', '--dir 指向项目目录，不是文件。', absolute);
  }
  return absolute;
}

export function runLogPath(projectDir: string): string {
  return join(projectDir, RUN_LOG_RELATIVE);
}

/**
 * 追加一条记录。成功返回台账路径；锁冲突/写失败抛 RunLogInputError。
 * 追加不判断重复：同一 runId 重试会留下两条，属可接受的审计冗余。
 */
export function appendRunRecord(projectDir: string, record: RunLogRecord): string {
  const path = runLogPath(projectDir);
  try {
    mkdirSync(dirname(path), { recursive: true });
    withLock(
      `${path}.lock`,
      () => {
        appendFileSync(path, serializeRunLog(record), 'utf8');
      },
      { waitMs: 2_000, command: `append:${record.command}` },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new RunLogInputError(error.message, error.hint, error.path);
    }
    const code = (error as NodeJS.ErrnoException).code;
    throw new RunLogInputError(
      `写入运行台账失败${code === undefined ? '' : `（${code}）`}。`,
      '确认 docs/engineering/evidence 可写后重试；门禁报告已写，台账未写。',
      path,
    );
  }
  return path;
}

export interface ReadRunRecordsResult {
  path: string;
  exists: boolean;
  records: RunLogRecord[];
  invalid: number;
}

export function readRunRecords(projectDir: string): ReadRunRecordsResult {
  const path = runLogPath(projectDir);
  if (!existsSync(path)) return { path, exists: false, records: [], invalid: 0 };
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new RunLogInputError(
      `读取运行台账失败${code === undefined ? '' : `（${code}）`}。`,
      '确认台账可读后重试。',
      path,
    );
  }
  const parsed = parseRunLog(text);
  return { path, exists: true, records: parsed.records, invalid: parsed.invalid };
}

export interface PruneRunRecordsResult {
  path: string;
  before: number;
  after: number;
  invalid: number;
}

/** 保留最近 `keep` 条；坏行会被丢弃（好行保留）。失败不改原文件。 */
export function pruneRunRecordsFile(projectDir: string, keep: number): PruneRunRecordsResult {
  const path = runLogPath(projectDir);
  try {
    mkdirSync(dirname(path), { recursive: true });
    return withLock(
      `${path}.lock`,
      () => {
        if (!existsSync(path)) return { path, before: 0, after: 0, invalid: 0 };
        const text = readFileSync(path, 'utf8');
        const parsed = parseRunLog(text);
        const kept = pruneRunRecords(parsed.records, keep);
        writeFileAtomic(path, kept.map((record) => serializeRunLog(record)).join(''), {
          force: true,
        });
        return {
          path,
          before: parsed.records.length,
          after: kept.length,
          invalid: parsed.invalid,
        };
      },
      { waitMs: 2_000, command: 'prune:log' },
    );
  } catch (error) {
    if (error instanceof LockError) {
      throw new RunLogInputError(error.message, error.hint, error.path);
    }
    const code = (error as NodeJS.ErrnoException).code;
    throw new RunLogInputError(
      `裁剪运行台账失败${code === undefined ? '' : `（${code}）`}。`,
      '确认台账可写后重试；原台账未被替换。',
      path,
    );
  }
}
