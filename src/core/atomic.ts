/**
 * Atomic-write helper: write a temp file beside the target, then rename over it.
 *
 * Goal: if the process dies mid-write, the target keeps either the old content or
 * the new content, never a partial file. This does IO only, no policy -- callers
 * still own rules such as "refuse if present / --force".
 *
 * - temp name: `<basename>.tmp-<pid>-<random>`, in the target directory (so rename never crosses devices);
 * - `force` defaults to false: an existing target raises EEXIST instead of being overwritten; true allows replacement;
 * - any failure: best-effort remove the temp file and rethrow the original error to the caller.
 */

import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

export interface WriteFileAtomicOptions {
  /** Allow replacing an existing target file; default false (an existing target raises EEXIST). */
  force?: boolean;
}

function existsError(path: string): NodeJS.ErrnoException {
  const error: NodeJS.ErrnoException = new Error(`Target already exists; not overwritten: ${path}`);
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
      // Cleanup is best effort: preserving the original error is more informative.
    }
    throw error;
  }
}
