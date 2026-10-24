/**
 * 任务包 v0.1（输入 A）解析与校验。纯函数：不读文件、不打印、不退出。
 */

export interface Criterion {
  id: string;
  statement?: string;
}

export interface TaskPackage {
  id: string;
  title?: string;
  criteria: Criterion[];
  allowedPaths?: string[];
  forbiddenPaths?: string[];
  reviewer?: string;
}

export class TaskPackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TaskPackageError';
  }
}

function requireNonEmptyString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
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

function optionalStringArray(value: unknown, field: string): string[] | undefined {
  if (value === undefined) return undefined;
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

export function parseTaskPackage(text: string): TaskPackage {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new TaskPackageError(`任务包 JSON 解析失败：${reason}`);
  }

  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new TaskPackageError('任务包必须是 JSON 对象。');
  }
  const record = raw as Record<string, unknown>;

  const id = requireNonEmptyString(record.id, 'id');

  if (!Array.isArray(record.criteria)) {
    throw new TaskPackageError('任务包字段 criteria 必须是数组。');
  }
  if (record.criteria.length === 0) {
    throw new TaskPackageError('任务包字段 criteria 不得为空。');
  }
  const criteria = record.criteria.map((item, index) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new TaskPackageError(`任务包字段 criteria[${index}] 必须是对象。`);
    }
    const criterion = item as Record<string, unknown>;
    const criterionId = requireNonEmptyString(criterion.id, `criteria[${index}].id`);
    if (criterion.statement !== undefined && typeof criterion.statement !== 'string') {
      throw new TaskPackageError(`任务包字段 criteria[${index}].statement 必须是字符串。`);
    }
    return criterion.statement === undefined
      ? { id: criterionId }
      : { id: criterionId, statement: criterion.statement.trim() };
  });

  const task: TaskPackage = { id, criteria };

  const title = optionalString(record.title, 'title');
  if (title !== undefined) task.title = title;

  const allowedPaths = optionalStringArray(record.allowed_paths, 'allowed_paths');
  if (allowedPaths !== undefined) task.allowedPaths = allowedPaths;

  const forbiddenPaths = optionalStringArray(record.forbidden_paths, 'forbidden_paths');
  if (forbiddenPaths !== undefined) task.forbiddenPaths = forbiddenPaths;

  if (record.reviewer !== undefined) {
    task.reviewer = requireNonEmptyString(record.reviewer, 'reviewer');
  }

  return task;
}
