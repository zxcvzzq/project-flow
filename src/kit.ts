import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * 启动包的默认位置：只读 `FLOW_KIT` 环境变量；未设置或空白返回 undefined。
 * 不再内置任何个人路径——scaffold 必须显式用 `--kit` 或 `FLOW_KIT` 指定。
 */
export function defaultKitPath(): string | undefined {
  const value = process.env.FLOW_KIT;
  return value === undefined || value.trim() === '' ? undefined : value;
}

/**
 * 从启动包的「版本说明.md」里取最新的 vX.Y。
 * 只读标题，不猜内容；读不到就返回 null，由调用方决定是否警告。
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
    throw new Error(`找不到启动包目录：${kitDir}（用 --kit 指定，或设 FLOW_KIT）`);
  }
  if (!readKitVersion(kitDir)) {
    throw new Error(`启动包目录里没有可识别的「版本说明.md」：${kitDir}`);
  }
}
