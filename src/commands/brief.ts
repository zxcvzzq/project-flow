/**
 * `brief` 命令层：只做文件 IO 与编排；解析/渲染全在 `src/core/brief.ts`。
 *
 * 退出码由 CLI 映射：成功 0；任务包/角色卡/输出文件问题抛 BriefInputError → 2。
 * 所有错误不打印堆栈；写文件只发生在 `--out`，且已存在时必须有 `--force`。
 */

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { ConfigError, loadFlowConfig } from '../core/config.ts';
import { hasExperienceRecord } from '../core/experience.ts';
import {
  BriefPackageError,
  MAX_EXPERIENCE_CANDIDATES,
  parseBriefTaskPackage,
  renderBrief,
} from '../core/brief.ts';
import { hasDocImpactDeclaration } from '../core/task-package.ts';
import type { BriefRole, BriefRoleCard, BriefTaskPackage } from '../core/brief.ts';

export class BriefInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'BriefInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface BriefOptions {
  /** `--task` 任务包 JSON。 */
  taskPath: string;
  /** `--role-card`；给出时必须存在，缺省时按角色到启动包 `08-角色卡/` 找。 */
  roleCardPath?: string;
  /** `--out`；给出时写文件，否则只返回 Markdown。 */
  outPath?: string;
  /** `--force`：允许覆盖已存在的 `--out`。 */
  force: boolean;
  /** 解析相对路径与 `.flow.json` 的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface BriefResult {
  markdown: string;
  /** 非致命警告（无角色卡、经验候选截断、无经验检索记录），由 CLI 写 stderr。 */
  warnings: string[];
  taskId: string;
  /** 仅 `--out` 成功写入时存在，绝对路径。 */
  outPath?: string;
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function readTextFile(
  absolutePath: string,
  label: string,
  missingHint: string,
): string {
  let stats: Stats;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new BriefInputError(
        `${label}不存在。`,
        missingHint,
        absolutePath,
      );
    }
    throw new BriefInputError(`${label}无法读取。`, '确认文件权限后重试。', absolutePath);
  }
  if (!stats.isFile()) {
    throw new BriefInputError(`${label}不是普通文件。`, missingHint, absolutePath);
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new BriefInputError(
      `读取${label}失败${code === undefined ? '' : `（${code}）`}。`,
      '确认文件可读后重试。',
      absolutePath,
    );
  }
}

function readRoleCard(cwd: string, roleCardPath: string): BriefRoleCard {
  const absolute = resolveFrom(cwd, roleCardPath);
  return {
    path: roleCardPath,
    content: readTextFile(
      absolute,
      '角色卡',
      '用 --role-card 指向存在的角色卡文件，或省略 --role-card 让 brief 按角色自动查找。',
    ),
  };
}

function warnNoRoleCard(warnings: string[], detail: string): void {
  warnings.push(`警告：无角色卡（${detail}）；任务书已生成，不带角色卡。`);
}

/** 缺省角色卡：从 cwd 的 `.flow.json` 取 kit.path，尝试 `<kit>/08-角色卡/<role>.md`。 */
function findDefaultRoleCard(
  cwd: string,
  role: BriefRole,
  warnings: string[],
): BriefRoleCard | undefined {
  let kitPath: string;
  try {
    kitPath = loadFlowConfig(cwd).kit.path;
  } catch (error) {
    const reason =
      error instanceof ConfigError
        ? `${join(resolve(cwd), '.flow.json')}：${error.message}`
        : String(error);
    warnNoRoleCard(warnings, `读取 .flow.json 失败（${reason}）`);
    return undefined;
  }

  const kitDir = isAbsolute(kitPath) ? kitPath : resolve(cwd, kitPath);
  const cardPath = join(kitDir, '08-角色卡', `${role}.md`);

  let stats: Stats;
  try {
    stats = statSync(cardPath);
  } catch {
    warnNoRoleCard(warnings, `未找到 ${cardPath}`);
    return undefined;
  }
  if (!stats.isFile()) {
    warnNoRoleCard(warnings, `${cardPath} 不是普通文件`);
    return undefined;
  }
  try {
    return { path: cardPath, content: readFileSync(cardPath, 'utf8') };
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    warnNoRoleCard(
      warnings,
      `读取 ${cardPath} 失败${code === undefined ? '' : `（${code}）`}`,
    );
    return undefined;
  }
}

function writeOutput(
  cwd: string,
  outPath: string,
  markdown: string,
  force: boolean,
): string {
  const absolute = resolveFrom(cwd, outPath);

  if (existsSync(absolute)) {
    let stats: Stats;
    try {
      stats = statSync(absolute);
    } catch {
      throw new BriefInputError('无法检查输出路径。', '确认 --out 及上级目录可读后重试。', outPath);
    }
    if (stats.isDirectory()) {
      throw new BriefInputError(
        '输出路径是目录，不是文件。',
        '--out 指向文件路径（含文件名）。',
        outPath,
      );
    }
    if (!force) {
      throw new BriefInputError(
        '输出文件已存在。',
        '加 --force 覆盖，或换一个 --out 路径。',
        outPath,
      );
    }
  }

  const parent = dirname(absolute);
  let parentStats: Stats;
  try {
    parentStats = statSync(parent);
  } catch {
    throw new BriefInputError(
      '输出目录不存在。',
      '先创建输出目录，或换一个 --out 路径。',
      parent,
    );
  }
  if (!parentStats.isDirectory()) {
    throw new BriefInputError('输出目录不是目录。', '换一个 --out 路径。', parent);
  }

  try {
    // 不带 --force 时用 'wx'：即使检查后被并行创建，也不会静默覆盖（E8）。
    writeFileSync(absolute, markdown, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new BriefInputError(
        '输出文件已存在。',
        '加 --force 覆盖，或换一个 --out 路径。',
        outPath,
      );
    }
    throw new BriefInputError(
      `写入输出文件失败${code === undefined ? '' : `（${code}）`}。`,
      '确认输出路径可写后重试；本次未修改已有文件。',
      outPath,
    );
  }
  return absolute;
}

/**
 * 任务包是否留下“经验两库检索记录”。
 *
 * 判据统一在 `src/core/experience.ts`：`candidates` / `rejected` / `added` 任一非空数组，
 * 或 `note` 是非空白字符串，即算查过库（候选全被否也算）。
 */
const MISSING_EXPERIENCE_WARNING =
  '警告：任务包没有 experience 记录（candidates/rejected/added/note 都为空或缺失）；派单前先查项目库（lesson suggest）与启动包 06-通用经验，把检索结论写进任务包。任务书已生成，不阻断。';

/**
 * 任务包没写 `doc_impact`：任务书照常生成（正文写“未声明”），只在 stderr 提醒。
 * 判据在 `src/core/task-package.ts` 的 `hasDocImpactDeclaration`，`check-return` 共用。
 */
const MISSING_DOC_IMPACT_WARNING =
  '警告：任务包没有 doc_impact（update/note 都缺失）；任务书「## 文档影响」写“未声明”。派单前确认本次改动是否需要更新文档；该提醒不阻断、不改退出码。';

/**
 * 读任务包、解析、决定角色卡、渲染，按需写 `--out`。
 *
 * 纯输入问题（坏 JSON、必填缺失、角色卡不存在、`--out` 已存在）抛 BriefInputError；
 * 其余异常交给 CLI 兜底，均不打印堆栈。
 */
export function generateBrief(options: BriefOptions): BriefResult {
  const taskAbsolute = resolveFrom(options.cwd, options.taskPath);
  const taskText = readTextFile(
    taskAbsolute,
    '任务包',
    '用 --task 指向存在的任务包 JSON；确认路径拼写。',
  );

  let task: BriefTaskPackage;
  let warnings: string[];
  try {
    const parsed = parseBriefTaskPackage(taskText);
    task = parsed.task;
    warnings = parsed.warnings;
  } catch (error) {
    if (error instanceof BriefPackageError) {
      throw new BriefInputError(
        `任务包格式错误：${error.message}`,
        '按任务包顶层扁平模型修正 --task 文件：id、role、objective、criteria 必填，criteria 非空且每条有 id；旧 access.*/review.* 仍可读但会提示迁移。',
        options.taskPath,
      );
    }
    throw error;
  }

  let roleCard: BriefRoleCard | undefined;
  if (options.roleCardPath !== undefined) {
    roleCard = readRoleCard(options.cwd, options.roleCardPath);
  } else {
    roleCard = findDefaultRoleCard(options.cwd, task.role, warnings);
  }

  const candidateCount = task.experience?.candidates?.length ?? 0;
  if (candidateCount > MAX_EXPERIENCE_CANDIDATES) {
    warnings.push(
      `警告：经验候选 ${candidateCount} 条，截断到 top-3（只注入前 ${MAX_EXPERIENCE_CANDIDATES} 条）。`,
    );
  }

  if (!hasExperienceRecord(task.experience)) {
    warnings.push(MISSING_EXPERIENCE_WARNING);
  }

  if (!hasDocImpactDeclaration(task.docImpact)) {
    warnings.push(MISSING_DOC_IMPACT_WARNING);
  }

  const markdown = renderBrief(task, roleCard);

  const result: BriefResult = {
    markdown,
    warnings,
    taskId: task.id,
  };
  if (options.outPath !== undefined) {
    result.outPath = writeOutput(options.cwd, options.outPath, markdown, options.force);
  }
  return result;
}
