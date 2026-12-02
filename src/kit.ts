import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Default kit location: only reads the `FLOW_KIT` environment variable; returns undefined when unset or blank.
 * No personal path is built in: scaffold must pass `--kit` or set `FLOW_KIT`.
 */
export function defaultKitPath(): string | undefined {
  const value = process.env.FLOW_KIT;
  return value === undefined || value.trim() === '' ? undefined : value;
}

/**
 * Read the newest vX.Y from the kit's "版本说明.md" headings only.
 * Headings only, never guessed; returns null when unavailable so the caller can decide whether to warn.
 */
export function readKitVersion(kitDir: string): string | null {
  const path = join(kitDir, '版本说明.md');
  if (!existsSync(path)) return null;
  const matches = [...readFileSync(path, 'utf8').matchAll(/^## V(\d+\.\d+)/gm)];
  const last = matches.at(-1);
  return last ? `v${last[1]}` : null;
}

export function assertKit(kitDir: string): void {
  if (!existsSync(kitDir)) {
    throw new Error(`Starter kit directory not found: ${kitDir} (pass --kit or set FLOW_KIT)`);
  }
  if (!readKitVersion(kitDir)) {
    throw new Error(`Starter kit directory has no recognizable 版本说明.md: ${kitDir}`);
  }
}
