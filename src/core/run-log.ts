/**
 * 运行台账（runs.jsonl）的纯函数：记录类型、runId、actor、解析、过滤、统计与裁剪。
 *
 * 台账是 append-only 的一行一 JSON；一次运行一条记录。只记录“这次跑了什么、
 * 谁跑的、代码/配置是什么状态、结果如何”，不记录环境变量与命令输出正文。
 * IO 在 `src/commands/run-log.ts`；这里不读文件、不打印、不退出。
 */

import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

/** 默认台账位置（相对项目根）；与 gate-latest.json 同目录，便于一起归档。 */
export const RUN_LOG_RELATIVE = join('docs', 'engineering', 'evidence', 'runs.jsonl');

export const RUN_LOG_SCHEMA_VERSION = 1;
export const DEFAULT_RUN_LOG_KEEP = 500;

export interface RunLogStep {
  id: string;
  name: string;
  status: string;
  exitCode: number | null;
  durationMs: number;
}

export interface RunLogRecord {
  schemaVersion: 1;
  /** 本次运行短 ID（8 位十六进制），与 gate 报告/错误信封共用。 */
  runId: string;
  /** 运行开始时间，ISO-8601 UTC。 */
  ts: string;
  command: string;
  argv: string[];
  cwd: string;
  /** 本地 OS 用户或 CI actor。 */
  actor: string;
  ci: boolean;
  head: string | null;
  worktreeHash: string | null;
  worktreeDirty: boolean;
  configHash: string | null;
  ok: boolean;
  durationMs: number;
  steps: RunLogStep[];
  toolVersion: string;
}

export interface RunLogStat {
  command: string;
  total: number;
  ok: number;
  /** 成功率（百分比，保留 1 位小数）。 */
  successRate: number;
  p50Ms: number;
  p95Ms: number;
  lastFailureAt: string | null;
}

export interface RunLogFilter {
  /** `YYYY-MM-DD` 或完整 ISO；按 ts 前缀比较。 */
  since?: string;
  actor?: string;
  command?: string;
}

/** 8 位十六进制；默认 4 字节随机。测试可注入确定性字节。 */
export function createRunId(random: (size: number) => Buffer = randomBytes): string {
  return random(4).toString('hex');
}

/** 本地用户 / CI actor；CI 环境优先 GitHub Actions 的 actor。 */
export function detectActor(env: NodeJS.ProcessEnv = process.env): {
  actor: string;
  ci: boolean;
} {
  const ci = env.GITHUB_ACTIONS === 'true' || env.CI === 'true' || env.CI === '1';
  const candidates = [env.GITHUB_ACTOR, env.USER, env.USERNAME];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      return { actor: candidate.trim(), ci };
    }
  }
  return { actor: 'unknown', ci };
}

export function serializeRunLog(record: RunLogRecord): string {
  return `${JSON.stringify(record)}\n`;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRunLogStep(value: unknown): value is RunLogStep {
  if (!isObject(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.status === 'string' &&
    (value.exitCode === null || typeof value.exitCode === 'number') &&
    typeof value.durationMs === 'number'
  );
}

function isRunLogRecord(value: unknown): value is RunLogRecord {
  if (!isObject(value)) return false;
  return (
    value.schemaVersion === RUN_LOG_SCHEMA_VERSION &&
    typeof value.runId === 'string' &&
    value.runId !== '' &&
    typeof value.ts === 'string' &&
    typeof value.command === 'string' &&
    Array.isArray(value.argv) &&
    value.argv.every((item) => typeof item === 'string') &&
    typeof value.cwd === 'string' &&
    typeof value.actor === 'string' &&
    typeof value.ci === 'boolean' &&
    (value.head === null || typeof value.head === 'string') &&
    (value.worktreeHash === null || typeof value.worktreeHash === 'string') &&
    typeof value.worktreeDirty === 'boolean' &&
    (value.configHash === null || typeof value.configHash === 'string') &&
    typeof value.ok === 'boolean' &&
    typeof value.durationMs === 'number' &&
    Array.isArray(value.steps) &&
    value.steps.every(isRunLogStep) &&
    typeof value.toolVersion === 'string'
  );
}

export interface ParseRunLogResult {
  records: RunLogRecord[];
  /** 无法解析/字段不全的行数；不阻断读取，由命令层提示。 */
  invalid: number;
}

/** 读文本 → 记录；空行跳过，坏行只计数，不抛异常（台账要能“带着坏行继续用”）。 */
export function parseRunLog(text: string): ParseRunLogResult {
  const records: RunLogRecord[] = [];
  let invalid = 0;
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '') continue;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (isRunLogRecord(parsed)) records.push(parsed);
      else invalid += 1;
    } catch {
      invalid += 1;
    }
  }
  return { records, invalid };
}

export function filterRunRecords(
  records: readonly RunLogRecord[],
  filter: RunLogFilter = {},
): RunLogRecord[] {
  return records.filter((record) => {
    if (filter.since !== undefined) {
      const key = filter.since.length === 10 ? record.ts.slice(0, 10) : record.ts;
      if (key < filter.since) return false;
    }
    if (filter.actor !== undefined && record.actor.toLowerCase() !== filter.actor.toLowerCase()) {
      return false;
    }
    if (filter.command !== undefined && record.command !== filter.command) return false;
    return true;
  });
}

/** 最近 `limit` 条，保持时间顺序（旧 → 新）；limit 非正时返回空。 */
export function takeRecentRunRecords(
  records: readonly RunLogRecord[],
  limit: number,
): RunLogRecord[] {
  if (limit <= 0) return [];
  return records.slice(Math.max(0, records.length - limit));
}

function percentile(sorted: readonly number[], ratio: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(ratio * sorted.length) - 1));
  return Math.round(sorted[index] ?? 0);
}

/** 按命令聚合：次数、成功率、P50/P95、最近失败时间；按命令名升序。 */
export function computeRunStats(records: readonly RunLogRecord[]): RunLogStat[] {
  const groups = new Map<string, RunLogRecord[]>();
  for (const record of records) {
    const list = groups.get(record.command);
    if (list === undefined) groups.set(record.command, [record]);
    else list.push(record);
  }

  const stats: RunLogStat[] = [];
  for (const [command, list] of [...groups.entries()].sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  )) {
    const durations = list.map((record) => record.durationMs).sort((left, right) => left - right);
    const ok = list.filter((record) => record.ok).length;
    const failures = list.filter((record) => !record.ok).map((record) => record.ts).sort();
    stats.push({
      command,
      total: list.length,
      ok,
      successRate: Math.round((ok / list.length) * 1000) / 10,
      p50Ms: percentile(durations, 0.5),
      p95Ms: percentile(durations, 0.95),
      lastFailureAt: failures.length === 0 ? null : (failures[failures.length - 1] ?? null),
    });
  }
  return stats;
}

/** 保留最近 `keep` 条；keep 非正时清空。 */
export function pruneRunRecords(
  records: readonly RunLogRecord[],
  keep: number,
): RunLogRecord[] {
  if (keep <= 0) return [];
  return records.slice(Math.max(0, records.length - keep));
}
