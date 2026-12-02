/**
 * 派单台账的只读查询层：读取
 * `<项目>/docs/engineering/evidence/agent-runs.jsonl`，按 AgentRunEntry 投影、
 * 过滤、按时间倒序排列。不写台账、不改任务包、不启动执行器。
 *
 * - 台账不存在不是错误：返回 exists=false，由命令层按空结果处理；
 * - 坏行（非 JSON / 缺 schemaVersion / 字段类型不符）只计数，不阻断；
 * - 额外字段丢弃，避免把台账里的非契约字段透传给命令行使用者；
 * - 不打印堆栈；读取错误由 CLI 映射为错误信封。
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AGENT_RUN_LOG_RELATIVE } from './run.ts';
import type { AgentRunEntry } from './run.ts';

export class AgentRunsInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'AgentRunsInputError';
    this.hint = hint;
    this.path = path;
  }
}

export const DEFAULT_AGENT_RUNS_LIMIT = 20;

export interface AgentRunParseResult {
  records: AgentRunEntry[];
  invalid: number;
}

export interface ReadAgentRunRecordsResult {
  path: string;
  exists: boolean;
  records: AgentRunEntry[];
  invalid: number;
}

export interface AgentRunsFilter {
  taskId?: string;
  role?: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isFailureKind(value: unknown): value is AgentRunEntry['failure'] {
  return value === 'quota' || value === 'auth' || value === 'other' || value === 'none';
}

/** 校验一条记录并按 AgentRunEntry 投影；不合格返回 null。 */
function projectAgentRunEntry(value: Record<string, unknown>): AgentRunEntry | null {
  if (value.schemaVersion !== 1) return null;

  const { at, runId, taskId, role, profile, model, executor, receiptPath } = value;
  if (
    !isNonEmptyString(at) ||
    !isNonEmptyString(runId) ||
    !isNonEmptyString(taskId) ||
    !isNonEmptyString(role) ||
    !isNonEmptyString(profile) ||
    !isNonEmptyString(model) ||
    !isNonEmptyString(executor) ||
    !isNonEmptyString(receiptPath)
  ) {
    return null;
  }

  const reviewer = value.reviewer;
  if (reviewer !== undefined && !isNonEmptyString(reviewer)) return null;

  const attempt = value.attempt;
  if (typeof attempt !== 'number' || !Number.isInteger(attempt) || attempt < 1) return null;

  const exitCode = value.exitCode;
  if (typeof exitCode !== 'number' || !Number.isInteger(exitCode)) return null;

  const failure = value.failure;
  if (!isFailureKind(failure)) return null;

  const signal = value.signal;
  if (typeof signal !== 'string') return null;

  const durationMs = value.durationMs;
  if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) return null;

  const projected: AgentRunEntry = {
    schemaVersion: 1,
    at,
    runId,
    taskId,
    role,
    ...(reviewer !== undefined ? { reviewer } : {}),
    profile,
    model,
    executor,
    attempt,
    exitCode,
    failure,
    signal,
    durationMs,
    receiptPath,
  };
  return projected;
}

/** 解析台账文本：空行跳过且不计 invalid；坏行只计数。 */
export function parseAgentRunEntries(text: string): AgentRunParseResult {
  const records: AgentRunEntry[] = [];
  let invalid = 0;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      invalid += 1;
      continue;
    }
    if (!isObject(parsed)) {
      invalid += 1;
      continue;
    }
    const projected = projectAgentRunEntry(parsed);
    if (projected === null) {
      invalid += 1;
      continue;
    }
    records.push(projected);
  }
  return { records, invalid };
}

export function agentRunsPath(projectDir: string): string {
  return join(projectDir, AGENT_RUN_LOG_RELATIVE);
}

/** 读取台账；缺失返回空结果。读取失败抛 AgentRunsInputError。 */
export function readAgentRunRecords(projectDir: string): ReadAgentRunRecordsResult {
  const path = agentRunsPath(projectDir);
  if (!existsSync(path)) return { path, exists: false, records: [], invalid: 0 };

  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new AgentRunsInputError(
      `读取派单台账失败${code === undefined ? '' : `（${code}）`}。`,
      '确认台账可读后重试。',
      path,
    );
  }
  const parsed = parseAgentRunEntries(text);
  return { path, exists: true, records: parsed.records, invalid: parsed.invalid };
}

/** --task/--role 都是精确匹配；未提供的维度不过滤。 */
export function filterAgentRunRecords(
  records: readonly AgentRunEntry[],
  filter: AgentRunsFilter,
): AgentRunEntry[] {
  return records.filter(
    (record) =>
      (filter.taskId === undefined || record.taskId === filter.taskId) &&
      (filter.role === undefined || record.role === filter.role),
  );
}

/** 按 at 倒序；同一时间保持文件顺序反转（后写入的在前）。 */
export function orderAgentRunRecordsNewestFirst(records: readonly AgentRunEntry[]): AgentRunEntry[] {
  return records
    .map((record, index) => ({ record, index }))
    .sort((a, b) => {
      if (a.record.at !== b.record.at) return a.record.at < b.record.at ? 1 : -1;
      return b.index - a.index;
    })
    .map((item) => item.record);
}

export function takeAgentRunRecords(records: readonly AgentRunEntry[], limit: number): AgentRunEntry[] {
  return records.slice(0, limit);
}

/** 人读一行：必须字段全列；failure 仅非 none、reviewer 仅有值时显示。 */
export function renderAgentRunLine(record: AgentRunEntry): string {
  const parts = [
    record.at,
    `runId=${record.runId}`,
    `taskId=${record.taskId}`,
    `role=${record.role}`,
    ...(record.reviewer !== undefined ? [`reviewer=${record.reviewer}`] : []),
    `profile=${record.profile}`,
    `model=${record.model}`,
    `executor=${record.executor}`,
    `attempt=${record.attempt}`,
    `exitCode=${record.exitCode}`,
  ];
  if (record.failure !== 'none') parts.push(`failure=${record.failure}`);
  return parts.join('  ');
}
