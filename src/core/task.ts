/**
 * 任务包 v0.1（输入 A）解析与校验的兼容出口。
 *
 * 统一模型与旧嵌套归一都搬到 `src/core/task-package.ts`；这里保留
 * `TaskPackage` / `TaskPackageError` / `parseTaskPackage` 导出名，避免
 * `check-return` 与既有调用点的行为漂移。
 */

import { parseTaskPackageCommon } from './task-package.ts';
import type { TaskPackageCommon, TaskPackageCriterion } from './task-package.ts';

export { TaskPackageError } from './task-package.ts';

export type Criterion = TaskPackageCriterion;

export type TaskPackage = TaskPackageCommon;

/** 保留旧入口：返回归一后的任务包；迁移警告由共享解析器另行提供。 */
export function parseTaskPackage(text: string): TaskPackage {
  return parseTaskPackageCommon(text).task;
}
