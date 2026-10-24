/**
 * 原子写辅助：先写目标同目录的临时文件，再 rename 覆盖目标。
 *
 * 目的：进程在写盘中途失败时，目标文件要么保持旧内容、要么是新内容，不会留下半截。
 * 只做 IO，不做业务判断——调用方仍负责“存在则拒绝 / --force”等规则。
 *
 * - 临时文件名：`<basename>.tmp-<pid>-<随机>`，与目标同目录（保证 rename 不跨设备）；
 * - `force` 默认 false：目标已存在时抛 EEXIST，不覆盖；true 才允许替换；
 * - 任一步失败：best effort 删除临时文件，并把原始错误抛给调用方。
 */

import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export interface WriteFileAtomicOptions {
  /** 允许替换已存在的目标文件；默认 false（已存在则抛 EEXIST）。 */
  force?: boolean;
}

function existsError(path: string): NodeJS.ErrnoException {
  const error: NodeJS.ErrnoException = new Error(`目标已存在，未覆盖：${path}`);
  error.code = 'EEXIST';
  error.path = path;
  return error;
}

export function writeFileAtomic(
  path: string,
  content: string,
  options: WriteFileAtomicOptions = {},
): void {
  if (options.force !== true && existsSync(path)) throw existsError(path);

  const directory = dirname(path);
  const tempPath = join(
    directory,
    `${basename(path)}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 10)}`,
  );

  try {
    writeFileSync(tempPath, content, 'utf8');
    renameSync(tempPath, path);
  } catch (error) {
    try {
      rmSync(tempPath, { force: true });
    } catch {
      // 清理是 best effort：保留原始错误更有信息量。
    }
    throw error;
  }
}
