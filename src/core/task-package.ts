/**
 * 任务包单一模型：顶层扁平字段是唯一规范模型，旧 `access.*` / `review.*`
 * 嵌套只作为迁移输入。`brief` 与 `check-return` 都从这里归一。
 *
 * 纯函数：不读文件、不打印、不退出。旧格式仍可用（不硬失败），但会返回
 * 以 `警告：` 开头的迁移/冲突文案，由命令层原样写 stderr，绝不静默按空处理。
 *
 * `doc_impact` 的解析/类型校验只在这里做一处（L-002 / LESSON-GEN-017）：
 * `brief` 渲染与 `check-return` 的 DOC-01 都读同一个 `TaskPackageCommon.docImpact`。
 */

import { normalizePath } from './glob.ts';

export interface TaskPackageCriterion {
  id: string;
  statement?: string;
  /** `brief` 使用的证据指针；`check-return` 不读，但同一解析器统一校验类型。 */
  evidence?: string;
}

/**
 * 任务包声明的文档影响：`update` 是仓库相对路径，`note` 是不更新时的说明。
 * 未写该字段 = 未声明；两个子字段至少有一个（由解析器保证非空）。
 */
export interface TaskPackageDocImpact {
  update?: string[];
  note?: string;
}

export interface TaskPackageCommon {
  id: string;
  title?: string;
  criteria: TaskPackageCriterion[];
  allowedPaths?: string[];
  forbiddenPaths?: string[];
  reviewer?: string;
  readOnly?: boolean;
  reviewLevel?: string;
  docImpact?: TaskPackageDocImpact;
}

export interface TaskPackageParseResult {
  task: TaskPackageCommon;
  warnings: string[];
  /** 原始 JSON 对象；供 `brief` 解析自身字段时复用同一次 JSON.parse。 */
  raw: Record<string, unknown>;
}

export class TaskPackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskPackageError';
  }
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function has(record: JsonObject, key: string): boolean {
  return Object.hasOwn(record, key);
}

function requireObject(value: unknown, field: string): JsonObject {
  if (!isObject(value)) {
    throw new TaskPackageError(`任务包字段 ${field} 必须是对象。`);
  }
  return value;
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new TaskPackageError(`任务包字段 ${field} 必须是字符串。`);
  }
  if (value.trim() === '') {
    throw new TaskPackageError(`任务包字段 ${field} 必须是非空字符串。`);
  }
  return value.trim();
}

function optionalString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    throw new TaskPackageError(`任务包字段 ${field} 必须是字符串。`);
  }
  return value.trim();
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new TaskPackageError(`任务包字段 ${field} 必须是布尔值。`);
  }
  return value;
}

function requireStringArray(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    throw new TaskPackageError(`任务包字段 ${field} 必须是字符串数组。`);
  }
  return value.map((item, index) => {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new TaskPackageError(`任务包字段 ${field}[${index}] 必须是非空字符串。`);
    }
    return item.trim();
  });
}

/** `doc_impact.update` 条目：非空、仓库相对 posix 路径；拒绝绝对路径与 `..` 段。 */
function requireRepoRelativePath(value: unknown, field: string): string {
  const text = requireNonEmptyString(value, field);
  const unix = text.replace(/\\/g, '/');
  if (unix.startsWith('/') || /^[A-Za-z]:\//.test(unix)) {
    throw new TaskPackageError(`任务包字段 ${field} 必须是仓库相对路径，不能是绝对路径。`);
  }
  if (unix.split('/').includes('..')) {
    throw new TaskPackageError(`任务包字段 ${field} 不能包含 .. 段。`);
  }
  const normalized = normalizePath(unix);
  if (normalized === '') {
    throw new TaskPackageError(`任务包字段 ${field} 必须是非空字符串。`);
  }
  return normalized;
}

/**
 * 解析可选 `doc_impact`：对象；`update` 非空数组（仓库相对路径），`note` 非空字符串；
 * 两者至少一个。字段存在但为空/类型错都抛 TaskPackageError（命令层映射 exit 2）。
 */
function parseDocImpact(value: unknown): TaskPackageDocImpact {
  const record = requireObject(value, 'doc_impact');
  const docImpact: TaskPackageDocImpact = {};
  let declared = false;

  if (has(record, 'update')) {
    if (!Array.isArray(record.update)) {
      throw new TaskPackageError('任务包字段 doc_impact.update 必须是字符串数组。');
    }
    if (record.update.length === 0) {
      throw new TaskPackageError('任务包字段 doc_impact.update 不得为空；不需要更新时改用 note。');
    }
    docImpact.update = record.update.map((item, index) =>
      requireRepoRelativePath(item, `doc_impact.update[${index}]`),
    );
    declared = true;
  }

  if (has(record, 'note')) {
    docImpact.note = requireNonEmptyString(record.note, 'doc_impact.note');
    declared = true;
  }

  if (!declared) {
    throw new TaskPackageError('任务包字段 doc_impact 至少需要 update 或 note 之一（且非空）。');
  }
  return docImpact;
}

function parseCriteria(value: unknown): TaskPackageCriterion[] {
  if (!Array.isArray(value)) {
    throw new TaskPackageError('任务包字段 criteria 必须是数组。');
  }
  if (value.length === 0) {
    throw new TaskPackageError('任务包字段 criteria 不得为空。');
  }
  return value.map((item, index) => {
    if (!isObject(item)) {
      throw new TaskPackageError(`任务包字段 criteria[${index}] 必须是对象。`);
    }
    const criterion: TaskPackageCriterion = {
      id: requireNonEmptyString(item.id, `criteria[${index}].id`),
    };
    const statement = optionalString(item.statement, `criteria[${index}].statement`);
    if (statement !== undefined) criterion.statement = statement;
    const evidence = optionalString(item.evidence, `criteria[${index}].evidence`);
    if (evidence !== undefined) criterion.evidence = evidence;
    return criterion;
  });
}

function migrationWarning(legacyField: string, flatField: string): string {
  return `警告：任务包使用了旧嵌套字段 ${legacyField}，已归一为顶层 ${flatField}；请把任务包迁移到顶层扁平模型（flow help 查看字段）。`;
}

function conflictWarning(flatField: string, legacyField: string): string {
  return `警告：任务包字段冲突：同时提供顶层 ${flatField} 与旧嵌套 ${legacyField}；顶层优先，已忽略 ${legacyField}；请删除旧嵌套字段。`;
}

/**
 * 解析一个可迁移字段：顶层存在时只读顶层；否则回落到旧嵌套并给迁移警告。
 * 顶层与嵌套同时存在时顶层优先，并给冲突警告；被忽略的嵌套值不做类型校验。
 */
function resolveField<T>(
  raw: JsonObject,
  warnings: string[],
  flatKey: string,
  legacyContainerKey: string,
  legacyKey: string,
  legacyRecord: JsonObject | undefined,
  parse: (value: unknown, field: string) => T,
): T | undefined {
  const legacyField = `${legacyContainerKey}.${legacyKey}`;
  const hasLegacy = legacyRecord !== undefined && has(legacyRecord, legacyKey);

  if (has(raw, flatKey)) {
    const value = parse(raw[flatKey], flatKey);
    if (hasLegacy) warnings.push(conflictWarning(flatKey, legacyField));
    return value;
  }
  if (hasLegacy) {
    const value = parse(legacyRecord[legacyKey], legacyField);
    warnings.push(migrationWarning(legacyField, flatKey));
    return value;
  }
  return undefined;
}

/** 解析 JSON 并归一共享字段；`raw` 供调用方继续解析各自扩展字段。 */
export function parseTaskPackageJson(text: string): TaskPackageParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new TaskPackageError(`任务包 JSON 解析失败：${reason}`);
  }
  if (!isObject(raw)) {
    throw new TaskPackageError('任务包必须是 JSON 对象。');
  }

  const warnings: string[] = [];
  const id = requireNonEmptyString(raw.id, 'id');
  const criteria = parseCriteria(raw.criteria);

  const task: TaskPackageCommon = { id, criteria };

  const title = optionalString(raw.title, 'title');
  if (title !== undefined) task.title = title;

  // 旧容器本身格式错误仍是硬错误；字段是否采用由顶层优先规则决定。
  const access = has(raw, 'access') ? requireObject(raw.access, 'access') : undefined;
  const review = has(raw, 'review') ? requireObject(raw.review, 'review') : undefined;

  const readOnly = resolveField(
    raw,
    warnings,
    'read_only',
    'access',
    'read_only',
    access,
    requireBoolean,
  );
  if (readOnly !== undefined) task.readOnly = readOnly;

  const allowedPaths = resolveField(
    raw,
    warnings,
    'allowed_paths',
    'access',
    'allowed_paths',
    access,
    requireStringArray,
  );
  if (allowedPaths !== undefined) task.allowedPaths = allowedPaths;

  const forbiddenPaths = resolveField(
    raw,
    warnings,
    'forbidden_paths',
    'access',
    'forbidden_paths',
    access,
    requireStringArray,
  );
  if (forbiddenPaths !== undefined) task.forbiddenPaths = forbiddenPaths;

  const reviewer = resolveField(
    raw,
    warnings,
    'reviewer',
    'review',
    'reviewer',
    review,
    requireNonEmptyString,
  );
  if (reviewer !== undefined) task.reviewer = reviewer;

  const reviewLevel = resolveField(
    raw,
    warnings,
    'review_level',
    'review',
    'level',
    review,
    requireNonEmptyString,
  );
  if (reviewLevel !== undefined) task.reviewLevel = reviewLevel;

  if (has(raw, 'doc_impact')) task.docImpact = parseDocImpact(raw.doc_impact);

  return { task, warnings, raw };
}

/**
 * `brief` 与 `check-return` 共用的“任务包是否声明了 doc_impact”判据。
 *
 * 解析器已保证“声明了就一定非空”；这里只判断字段是否存在，两个入口都调用它，
 * 避免一个入口把空对象当声明、另一个当未声明（L-002 / LESSON-GEN-017）。
 */
export function hasDocImpactDeclaration(docImpact: TaskPackageDocImpact | undefined): boolean {
  return docImpact !== undefined;
}

/** 两个命令共用的最小解析入口；警告文案可直接逐行写 stderr。 */
export function parseTaskPackageCommon(text: string): {
  task: TaskPackageCommon;
  warnings: string[];
} {
  const { task, warnings } = parseTaskPackageJson(text);
  return { task, warnings };
}
