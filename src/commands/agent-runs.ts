/** Filter, order and render the existing public dispatch ledger projection. */
import type { AgentRunEntry } from '../core/agent-runs.ts';

export const DEFAULT_AGENT_RUNS_LIMIT = 20;

export interface AgentRunsFilter {
  taskId?: string;
  role?: string;
}

/** --task/--role are exact matches; an omitted dimension is not filtered. */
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

/** Order by at descending; for equal timestamps reverse file order (latest write first). */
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

/** One human-readable line: all required fields; failure only when not none, reviewer only when present. */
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
