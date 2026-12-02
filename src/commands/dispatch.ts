/**
 * `dispatch` 命令层：把任务包、任务书与执行者规程拼成一段可直接交给
 * 外部执行器（codex / mimo / antigravity / 人工）的 prompt。
 *
 * 只读：不派单、不起进程、不写 git、不写回执。唯一的写操作是 `--out`。
 * 退出码由 CLI 映射：成功 0；任务包/规程/输出文件问题抛 DispatchInputError → 2。
 */

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BriefInputError, generateBrief } from './brief.ts';
import { BriefPackageError, parseBriefTaskPackage } from '../core/brief.ts';
import type { BriefTaskPackage } from '../core/brief.ts';

export class DispatchInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'DispatchInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface DispatchOptions {
  /** `--task` 任务包 JSON。 */
  taskPath: string;
  /** `--role-card`；透传给 brief。 */
  roleCardPath?: string;
  /** `--out`；给出时把 prompt 写文件，否则只返回。 */
  outPath?: string;
  /** `--force`：允许覆盖已存在的 `--out`。 */
  force: boolean;
  /** `--executor`：执行器名字标签，只用于 prompt 抬头，不做能力校验。 */
  executor?: string;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface DispatchResult {
  prompt: string;
  /** brief 的非致命警告 + dispatch 自己的警告，由 CLI 写 stderr。 */
  warnings: string[];
  taskId: string;
  role: BriefTaskPackage['role'];
  /** 任务包 review.reviewer；未声明时不存在。 */
  reviewer?: string;
  /** 回执路径；所有角色统一在 tasks，角色只影响 prompt 边界与权限。 */
  receiptPath: string;
  executor: string;
  /** 仅 `--out` 成功写入时存在，绝对路径。 */
  outPath?: string;
}

/** 角色规程随仓库发布（package.json files 含 skills）。 */
const BUILDER_SKILL_PATH = fileURLToPath(
  new URL('../../skills/project-flow-builder/SKILL.md', import.meta.url),
);
const AUDITOR_SKILL_PATH = fileURLToPath(
  new URL('../../skills/project-flow-auditor/SKILL.md', import.meta.url),
);

const RECEIPT_DIR = 'docs/engineering/tasks';
const DEFAULT_EXECUTOR = 'external-executor';
const FRONT_MATTER_FIELDS = [
  'title',
  'doc_type',
  'status',
  'owner',
  'last_verified',
  'verified_against',
] as const;

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

/** 去掉 SKILL.md 的 YAML front matter：它是给技能加载器看的，喂给执行器是噪音。 */
function stripFrontMatter(text: string): string {
  if (!text.startsWith('---\n')) return text;
  const end = text.indexOf('\n---\n', 4);
  if (end === -1) return text;
  return text.slice(end + 5).replace(/^\n+/, '');
}

function readSkill(skillPath: string, label: string): string {
  let stats;
  try {
    stats = statSync(skillPath);
  } catch {
    throw new DispatchInputError(
      `找不到${label}。`,
      '确认 project-flow 仓库完整；该文件随 npm 包发布（package.json files 含 skills）。',
      skillPath,
    );
  }
  if (!stats.isFile()) {
    throw new DispatchInputError(
      `${label}路径不是普通文件。`,
      '确认 skills 下的规程文件未被替换成目录。',
      skillPath,
    );
  }
  try {
    return stripFrontMatter(readFileSync(skillPath, 'utf8')).trimEnd();
  } catch {
    throw new DispatchInputError(
      `读取${label}失败。`,
      '确认文件可读后重试。',
      skillPath,
    );
  }
}

/** 审核角色读审核者规程，builder/ops 读执行者规程；两份内容不能互相冒充。 */
function readRoleSkill(role: BriefTaskPackage['role']): string {
  return isReviewRole(role)
    ? readSkill(AUDITOR_SKILL_PATH, '审核者规程 skills/project-flow-auditor/SKILL.md')
    : readSkill(BUILDER_SKILL_PATH, '执行者规程 skills/project-flow-builder/SKILL.md');
}

function readTaskText(cwd: string, taskPath: string): string {
  const absolute = resolveFrom(cwd, taskPath);
  try {
    return readFileSync(absolute, 'utf8');
  } catch {
    throw new DispatchInputError(
      '任务包不存在或不可读。',
      '用 --task 指向存在的任务包 JSON；确认路径拼写。',
      taskPath,
    );
  }
}

function listOrNone(items: readonly string[] | undefined, empty = '未声明'): string {
  if (items === undefined || items.length === 0) return empty;
  return items.map((item) => `  - \`${item}\``).join('\n');
}

function executorLabel(executor: string | undefined): string {
  const label = (executor ?? '').trim();
  return label === '' ? DEFAULT_EXECUTOR : label;
}

function isReviewRole(role: BriefTaskPackage['role']): boolean {
  return role === 'auditor' || role === 'reviewer';
}

/**
 * 回执路径统一为 docs/engineering/tasks/交付-<任务ID>.md。
 * 角色只影响 prompt 边界与权限，不影响回执位置：check-return / review / auto / handoff
 * 都按这一处路径读回执，避免审核角色把回执写到 review 目录后链路找不到。
 * role 参数保留给调用方兼容；调用方必须把同一路径传给 `check-return --receipt`。
 */
export function receiptPathFor(taskId: string, role?: BriefTaskPackage['role']): string {
  void role;
  return `${RECEIPT_DIR}/交付-${taskId}.md`;
}

function writeOutput(
  cwd: string,
  outPath: string,
  text: string,
  force: boolean,
): string {
  const absolute = resolveFrom(cwd, outPath);
  if (existsSync(absolute)) {
    let isDir = false;
    try {
      isDir = statSync(absolute).isDirectory();
    } catch {
      throw new DispatchInputError('无法检查输出路径。', '确认 --out 及上级目录可读后重试。', outPath);
    }
    if (isDir) {
      throw new DispatchInputError('输出路径是目录，不是文件。', '--out 指向文件路径（含文件名）。', outPath);
    }
    if (!force) {
      throw new DispatchInputError(
        '输出文件已存在。',
        '加 --force 覆盖，或换一个 --out 路径。',
        outPath,
      );
    }
  }
  const parent = dirname(absolute);
  try {
    if (!statSync(parent).isDirectory()) throw new Error('not a directory');
  } catch {
    throw new DispatchInputError('输出目录不存在。', '先创建输出目录，或换一个 --out 路径。', parent);
  }
  try {
    writeFileSync(absolute, text, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new DispatchInputError('输出文件已存在。', '加 --force 覆盖，或换一个 --out 路径。', outPath);
    }
    throw new DispatchInputError(
      `写入输出文件失败${code === undefined ? '' : `（${code}）`}。`,
      '确认输出路径可写后重试；本次未修改已有文件。',
      outPath,
    );
  }
  return absolute;
}

function criteriaIds(task: BriefTaskPackage): string[] {
  return task.criteria.map((criterion) => criterion.id);
}

/** 审核角色的边界先于角色规程：只读与三选一结论不能被后文冲淡。 */
function renderRoleBoundary(task: BriefTaskPackage): string[] {
  if (!isReviewRole(task.role)) return [];
  return [
    '## 零、角色边界（优先于角色规程）',
    '',
    `- 你的角色是 ${task.role}：独立审核者，不是实现者。`,
    '- 本任务只读：不要修改任何仓库文件；需要跑测试时只跑，不改测试迁就结论。',
    '- 角色规程中与本节冲突的表述，以本节为准。',
    '- 结论必须落在 ACCEPTED / CHANGES_REQUESTED / BLOCKED 之一，并给出可复核的证据。',
    '- 回执仍写 docs/engineering/tasks/交付-<任务ID>.md；不要把回执写到 review 目录。',
    '- 不要替主会话写 gate 结论或改任务包；发现问题写进回执的「未验证」「需要人工复核」。',
    '',
  ];
}

function renderPrompt(
  task: BriefTaskPackage,
  briefMarkdown: string,
  skill: string,
  executor: string,
  taskPath: string,
): string {
  const allowed = task.access?.allowedPaths;
  const forbidden = task.access?.forbiddenPaths;
  const readOnly = task.access?.readOnly === true || isReviewRole(task.role);
  const receipt = receiptPathFor(task.id, task.role);
  const title = task.title ?? task.id;

  return [
    `# 派单：${title}`,
    '',
    `- 执行器：${executor}`,
    `- 任务 ID：${task.id}`,
    `- 任务包：${taskPath}`,
    `- 回执路径：${receipt}`,
    `- 角色：${task.role}`,
    '',
    ...renderRoleBoundary(task),
    '## 一、角色规程（必读，逐条遵守）',
    '',
    skill,
    '',
    '## 二、任务书（由 flow brief 生成，逐字照此执行）',
    '',
    briefMarkdown.trimEnd(),
    '',
    '## 三、交付前硬性检查',
    '',
    `1. 写回执 \`${receipt}\`，front matter 六个字段缺一不可：${FRONT_MATTER_FIELDS.join(' / ')}。`,
    `2. 逐条覆盖判据 ID（正文点名）：${criteriaIds(task).join('、') || '无'}。`,
    '3. `## 变更文件` 每行一个反引号包裹的仓库相对路径，且必须落在下面「允许路径」内。',
    '4. `## 未验证` 必须存在；有实质未验证项时 `status` 不能写 DONE / ACCEPTED / MERGED。',
    '5. `## 经验系统交付检查` 必须存在且非空；无新增写「无新增」。',
    '6. `## 自决记录` 与 `## 需要人工复核` 各写一节，没有内容写「无」。',
    `7. 自检：\`flow check-return --task ${taskPath} --receipt ${receipt} --base <批次基线提交>\`，红了自己改，不要改判据。`,
    '',
    '## 四、边界',
    '',
    readOnly ? '- 本任务只读：不要修改任何仓库文件。' : '- 只改允许路径，不动禁止路径。',
    '- 允许路径：',
    listOrNone(allowed),
    '- 禁止路径：',
    listOrNone(forbidden, '无'),
    '- 不要 `git push`；不要跑 `gate`；不要改任务包、判据或 `allowed_paths`。',
    '- 跑不通要留现场：在 `## 未验证` 写清命令与输出，不要用改文档、写 TODO 来收尾。',
    '',
    '## 五、结束语',
    '',
    isReviewRole(task.role)
      ? '把完整回执（含 front matter 与各节）作为最后一条消息输出，不要只回摘要；执行器若用 -o 一类选项捕获最后消息，落盘的必须是回执正文。'
      : '只回三句话：回执路径、改了哪些文件、还有什么没验证。',
    '',
  ].join('\n');
}

/**
 * 读任务包 → 生成任务书 → 拼执行者规程与硬性检查 → 按需写 `--out`。
 *
 * 任务包坏、规程缺失、`--out` 已存在都抛 DispatchInputError（退出 2）；
 * 其余异常交给 CLI 兜底。
 */
export function buildDispatchPrompt(options: DispatchOptions): DispatchResult {
  const executor = executorLabel(options.executor);

  let brief;
  try {
    brief = generateBrief({
      taskPath: options.taskPath,
      ...(options.roleCardPath !== undefined ? { roleCardPath: options.roleCardPath } : {}),
      force: false,
      cwd: options.cwd,
    });
  } catch (error) {
    if (error instanceof BriefInputError) {
      throw new DispatchInputError(error.message, error.hint, error.path);
    }
    throw error;
  }

  let task: BriefTaskPackage;
  try {
    task = parseBriefTaskPackage(readTaskText(options.cwd, options.taskPath)).task;
  } catch (error) {
    if (error instanceof BriefPackageError) {
      throw new DispatchInputError(
        `任务包格式错误：${error.message}`,
        '按任务包顶层扁平模型修正 --task 文件：id、role、objective、criteria 必填。',
        options.taskPath,
      );
    }
    throw error;
  }

  const skill = readRoleSkill(task.role);
  const prompt = renderPrompt(task, brief.markdown, skill, executor, options.taskPath);

  const warnings = [...brief.warnings];
  if (task.access?.readOnly !== true && (task.access?.allowedPaths?.length ?? 0) === 0) {
    warnings.push('警告：任务包没有 allowed_paths；派单 prompt 已写「未声明」，执行者可能改到范围外文件。');
  }

  const reviewer = task.review?.reviewer;
  const result: DispatchResult = {
    prompt,
    warnings,
    taskId: task.id,
    role: task.role,
    receiptPath: receiptPathFor(task.id, task.role),
    executor,
    ...(reviewer !== undefined ? { reviewer } : {}),
  };
  if (options.outPath !== undefined) {
    result.outPath = writeOutput(options.cwd, options.outPath, prompt, options.force);
  }
  return result;
}
