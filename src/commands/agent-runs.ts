/** Filter, order and render the existing public dispatch ledger projection. */
import type { AgentRunEntry, OpenAttemptEntry } from '../core/agent-runs.ts';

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

function isOpenAttempt(record: AgentRunEntry | OpenAttemptEntry): record is OpenAttemptEntry {
  return record.phase === 'queued' || record.phase === 'started';
}

/**
 * One human-readable line. Legacy/ended rows keep the original field order; additive
 * PF-RUN-FACTS-01 lifecycle fields are appended only when present. A queued/started
 * (open) row is rendered as a partial attempt: no exitCode/failure is invented.
 */
export function renderAgentRunLine(record: AgentRunEntry | OpenAttemptEntry): string {
  const raw = record as unknown as Record<string, unknown>;
  const parts: string[] = [
    record.at,
    `runId=${record.runId}`,
    `taskId=${record.taskId}`,
    `role=${record.role}`,
    ...(record.reviewer !== undefined ? [`reviewer=${record.reviewer}`] : []),
    `profile=${record.profile}`,
    `model=${record.model}`,
    `executor=${record.executor}`,
    `attempt=${record.attempt}`,
  ];
  if (isOpenAttempt(record)) {
    parts.push(`phase=${record.phase}`, 'partial=start-only');
    parts.push(`queuedAt=${record.queuedAt}`);
    if (record.startedAt !== undefined) parts.push(`startedAt=${record.startedAt}`);
  } else {
    parts.push(`exitCode=${record.exitCode}`);
    if (record.failure !== 'none') parts.push(`failure=${record.failure}`);
    if (record.usage !== undefined) {
      const { source, requested, resolved, tokens, cacheAccounting } = record.usage;
      const known = (value: string | number | null) => value === null ? 'unknown' : String(value);
      parts.push(`requested=${known(requested.provider)}/${known(requested.model)}`,
        `resolved=${known(resolved.provider)}/${known(resolved.model)}`,
        `usage[input=${known(tokens.input)},output=${known(tokens.output)},cacheRead=${known(tokens.cacheRead)},cacheWrite=${known(tokens.cacheWrite)},total=${known(tokens.total)}]`,
        `cacheAccounting=${cacheAccounting}`);
      if (source !== null) parts.push(`usageSession=${source.sessionRef}`, `usageEvent=${source.eventId}`);
    }
  }
  for (const key of ['project', 'cwdId', 'sessionSource', 'queuedAt', 'startedAt', 'endedAt']) {
    const value = raw[key];
    if (typeof value === 'string' && value !== '' && !parts.some((part) => part.startsWith(`${key}=`))) {
      parts.push(`${key}=${value}`);
    }
  }
  return parts.join('  ');
}
