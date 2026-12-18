import { createHash } from 'node:crypto';
import { basename } from 'node:path';

export type CacheAccounting = 'included-in-input' | 'separate-from-input' | 'unknown';

export interface UsageTokens {
  input: number | null;
  output: number | null;
  cacheRead: number | null;
  cacheWrite: number | null;
  total: number | null;
}

export interface RunUsageSource {
  kind: 'codex-jsonl';
  sessionRef: string;
  eventId: string;
  /** Digest and 1-based location of the literal adapter stdout event; no prompt or raw output persisted. */
  eventSha256: string;
  line: number;
}

export interface RunUsage {
  schemaVersion: 1;
  configuredAlias: string;
  requested: { provider: string | null; model: string | null };
  /** An adapter can report identity, but does not attest reviewers or authorize any action. */
  resolved: { provider: string | null; model: string | null };
  tokens: UsageTokens;
  source: RunUsageSource | null;
  cacheAccounting: CacheAccounting;
  reason: string | null;
}

export interface UsageAttemptCapture {
  alias: string;
  requestedModel: string | null;
  adapter: string;
  argv: readonly string[];
  stdout: string;
}

const FIELDS = ['input', 'output', 'cacheRead', 'cacheWrite', 'total'] as const;
const PROFILES = ['included-in-input','separate-from-input','unknown'] as const;
const identifier = (value: unknown): string | null =>
  typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,199}$/.test(value) ? value : null;
const count = (value: unknown): number | null =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}
function emptyTokens(): UsageTokens { return { input: null, output: null, cacheRead: null, cacheWrite: null, total: null }; }

function usageTokens(value: Record<string, unknown>, cacheAccounting: CacheAccounting): UsageTokens {
  const projected = Object.fromEntries(FIELDS.map((field) => [field, count(value[field])])) as unknown as UsageTokens;
  if (cacheAccounting === 'included-in-input' && projected.input !== null &&
      projected.cacheRead !== null && projected.cacheRead > projected.input) projected.cacheRead = null;
  return projected;
}

function requestedProvider(argv: readonly string[]): string | null {
  const choices = new Set<string>();
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    const raw = arg === '-c' || arg === '--config' ? argv[i + 1] : arg.startsWith('--config=') ? arg.slice(9) : undefined;
    const match = raw?.match(/^model_provider\s*=\s*(?:"([^"]+)"|'([^']+)'|([^ "']+))$/u);
    const provider = identifier(match?.[1] ?? match?.[2] ?? match?.[3]);
    if (provider !== null) choices.add(provider);
  }
  return choices.size === 1 ? [...choices][0] ?? null : null;
}

/**
 * Observe only the top-level system event stream of a known adapter explicitly
 * configured for JSON. Never scrape prompts, tool/item messages, receipts or a
 * configured alias for resolved identity. Ambiguous or unknown sources stay null.
 * No model/provider action: observations come from stdout already captured by run.
 */
export function captureRunUsage(input: UsageAttemptCapture): RunUsage {
  const nativeCodex = input.adapter === 'codex' && basename(input.argv[0] ?? '') === 'codex' &&
    input.argv[1] === 'exec';
  const unknown = (reason: string): RunUsage => ({
    schemaVersion: 1, configuredAlias: input.alias,
    requested: { provider: nativeCodex ? requestedProvider(input.argv) : null, model: identifier(input.requestedModel) },
    resolved: { provider: null, model: null }, tokens: emptyTokens(),
    source: null, cacheAccounting: 'unknown', reason,
  });
  if (!nativeCodex || !input.argv.includes('--json')) return unknown('adapter-event-stream-not-supported');
  const sessions = new Set<string>();
  const completed: Array<{ event: Record<string, unknown>; raw: string; index: number }> = [];
  let threadStarts = 0;
  let starts = 0;
  for (const [index, raw] of input.stdout.split(/\r?\n/u).entries()) {
    const trimmed = raw.trim();
    if (trimmed === '') continue;
    let event: Record<string, unknown> | null;
    try { event = record(JSON.parse(trimmed)); } catch { return unknown('adapter-event-stream-malformed'); }
    if (event === null || typeof event.type !== 'string') return unknown('adapter-event-stream-malformed');
    if (event.type === 'thread.started') {
      const session = identifier(event.thread_id);
      if (session === null) return unknown('adapter-session-missing');
      threadStarts += 1;
      sessions.add(session);
      if (threadStarts !== 1 || starts !== 0) return unknown('adapter-event-order-invalid');
    } else if (event.type === 'turn.started') {
      if (threadStarts !== 1 || starts !== 0) return unknown('adapter-event-order-invalid');
      starts += 1;
    } else if (event.type === 'turn.failed') return unknown('adapter-turn-incomplete');
    else if (event.type === 'turn.completed') {
      if (starts !== 1 || completed.length !== 0) return unknown('adapter-event-order-invalid');
      if (event.thread_id !== undefined && !sessions.has(identifier(event.thread_id) ?? '')) {
        return unknown('adapter-session-conflict');
      }
      completed.push({ event, raw, index });
    }
  }
  if (sessions.size !== 1 || starts !== 1 || completed.length !== 1) return unknown('adapter-turn-ambiguous-or-missing');
  const terminal = completed[0]!;
  const resumed = input.argv.includes('resume');
  const eventId = identifier(terminal.event.turn_id) ?? (resumed ? null : 'initial-turn');
  if (eventId === null) return unknown('adapter-event-id-missing-for-resume');
  const native = record(terminal.event.usage) ?? {};
  // Codex cached_input_tokens are an input subset, not additional billable input.
  // Keep total strictly as reported, even when local arithmetic is possible.
  const tokens = usageTokens({ input: native.input_tokens, output: native.output_tokens,
    cacheRead: native.cached_input_tokens, cacheWrite: native.cache_write_input_tokens,
    total: native.total_tokens }, 'included-in-input');
  const source: RunUsageSource = {
    kind: 'codex-jsonl', sessionRef: [...sessions][0]!, eventId,
    eventSha256: createHash('sha256').update(terminal.raw).digest('hex'), line: terminal.index + 1,
  };
  return {
    ...unknown('usage-unavailable'), tokens, source, cacheAccounting: 'included-in-input',
    // Optional explicit adapter observations; standard streams that omit them remain unknown.
    resolved: { provider: identifier(terminal.event.resolved_provider), model: identifier(terminal.event.resolved_model) },
    reason: FIELDS.some((f) => tokens[f] !== null) ? null : 'adapter-usage-missing',
  };
}

/** Project additive v1 ledger data. Invalid provenance cannot turn into known usage or resolved identity. */
export function readRunUsage(value: unknown): RunUsage | undefined {
  const row = record(value);
  if (row?.schemaVersion !== 1) return undefined;
  const configuredAlias = identifier(row.configuredAlias);
  if (configuredAlias === null) return undefined;
  const src = record(row.source);
  const sessionRef = identifier(src?.sessionRef);
  const eventId = identifier(src?.eventId);
  const line = count(src?.line);
  const digest = src?.eventSha256;
  const source: RunUsageSource | null = src?.kind === 'codex-jsonl' && sessionRef !== null && eventId !== null &&
    typeof digest === 'string' && /^[a-f0-9]{64}$/u.test(digest) && line !== null && line > 0
    ? { kind: 'codex-jsonl', sessionRef, eventId, eventSha256: digest, line } : null;
  const rawRequested = record(row.requested);
  const rawResolved = record(row.resolved);
  const cacheAccounting = source !== null && PROFILES.includes(row.cacheAccounting as CacheAccounting)
    ? row.cacheAccounting as CacheAccounting : 'unknown';
  return {
    schemaVersion: 1, configuredAlias,
    requested: { provider: identifier(rawRequested?.provider), model: identifier(rawRequested?.model) },
    resolved: {
      provider: source === null ? null : identifier(rawResolved?.provider),
      model: source === null ? null : identifier(rawResolved?.model),
    },
    tokens: source === null ? emptyTokens() : usageTokens(record(row.tokens) ?? {}, cacheAccounting),
    source, cacheAccounting,
    reason: source === null ? identifier(row.reason) ?? 'source-unverified' : identifier(row.reason),
  };
}

export interface UsageRow {
  taskId: string;
  runId: string;
  attempt: number;
  projectKey?: string;
  phase?: string;
  durationMs?: number;
  usage?: RunUsage;
}

interface UsageMetric { sumKnown: number | null; known: number; unknown: number; sumOverflow: boolean }
function metric(values: readonly (number | null)[]): UsageMetric {
  const known = values.filter((value): value is number => value !== null);
  const sum = known.reduce((a, b) => a + b, 0);
  const sumOverflow = !Number.isSafeInteger(sum);
  return { sumKnown: known.length === 0 || sumOverflow ? null : sum, known: known.length, unknown: values.length - known.length, sumOverflow };
}

function attemptKey(row: UsageRow): string {
  return JSON.stringify([row.projectKey ?? null, row.taskId, row.runId, row.attempt]);
}
function sourceKey(source: RunUsageSource): string {
  return JSON.stringify([source.kind, source.sessionRef, source.eventId]);
}
interface UsageGroup { usage: RunUsage | null; signatures: Set<string>; conflicted: boolean }

/**
 * Summarize usage events and attempt duration on different denominators. One
 * stable event counts once, even across sessions' duplicate ledger exports.
 * Conflicting versions of an attempt or raw event do not pick a winner.
 */
export function summarizeRunUsage(rows: readonly UsageRow[]) {
  const attempts = new Map<string, UsageRow[]>();
  for (const row of rows) {
    if (row.phase === 'queued' || row.phase === 'started') continue;
    const key = attemptKey(row);
    const group = attempts.get(key) ?? [];
    group.push(row);
    attempts.set(key, group);
  }
  const events = new Map<string, UsageGroup>();
  const durations: (number | null)[] = [];
  let duplicateAttempts = 0;
  let duplicateEvents = 0;
  for (const [key, group] of attempts) {
    duplicateAttempts += group.length - 1;
    const usageClaims = group.map((row) => readRunUsage(row.usage) ?? null);
    const usageSig = (usage: RunUsage | null) => JSON.stringify(usage === null ? null : {
      resolved: usage.resolved, source: usage.source === null ? null :
        [sourceKey(usage.source),usage.source.eventSha256], tokens: usage.tokens, cacheAccounting: usage.cacheAccounting,
    });
    const singular = new Set(usageClaims.map(usageSig));
    const usage = singular.size === 1 ? usageClaims[0] ?? null : null;
    const duration = new Set(group.map((row) => count(row.durationMs)));
    durations.push(duration.size === 1 ? [...duration][0] ?? null : null);
    // Conflicted claims still reserve their event identities; a copy elsewhere
    // cannot make this group billable by silently discarding the disagreement.
    const sources = new Map<string, RunUsage>();
    for (const claim of usageClaims) if (claim?.source) sources.set(sourceKey(claim.source),claim);
    const keys = sources.size === 0 ? ['unknown:' + key] : [...sources.keys()];
    for (const eventKey of keys) {
      const previous = events.get(eventKey);
      const candidate = singular.size === 1 && usage?.source ? usage : null;
      if (previous === undefined) {
        events.set(eventKey, {
          usage: candidate, signatures: new Set([usageSig(candidate)]), conflicted: singular.size > 1,
        });
      } else {
        duplicateEvents += 1;
        previous.signatures.add(usageSig(candidate));
        if (singular.size > 1 || previous.signatures.size > 1) previous.conflicted = true;
        if (previous.conflicted) previous.usage = null;
      }
    }
  }
  const groups = [...events.values()];
  const byIdentity = new Map<string, UsageGroup[]>();
  for (const group of groups) {
    const model = group.usage?.resolved ?? { provider: null, model: null };
    const key = JSON.stringify([model.provider, model.model]);
    const items = byIdentity.get(key) ?? [];
    items.push(group);
    byIdentity.set(key, items);
  }
  const totalOf = (set: UsageGroup[]) => Object.fromEntries(FIELDS.map((field) => [field, metric(set.map((group) => group.usage?.tokens[field] ?? null))])) as Record<keyof UsageTokens, UsageMetric>;
  return {
    attempts: attempts.size, duplicateAttempts, usageEvents: groups.length, duplicateEvents,
    conflictingEvents: groups.filter((group) => group.conflicted).length,
    durationMs: metric(durations), metrics: totalOf(groups),
    cacheAccounting: Object.fromEntries(PROFILES.map((profile) => [profile, groups.filter((group) => (group.usage?.cacheAccounting ?? 'unknown') === profile).length])),
    byResolvedIdentity: [...byIdentity.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([key, members]) => {
      const [provider, model] = JSON.parse(key) as [string | null, string | null];
      return { provider, model, usageEvents: members.length, metrics: totalOf(members) };
    }),
  };
}

/**
 * Callers supply independently adjudicated task IDs; delivery success, model
 * labels and local event presence never imply acceptance. An event copied
 * across tasks remains one global event; its task-level attribution is unknown.
 */
export function summarizeAcceptedTaskUsage(rows: readonly UsageRow[], acceptedTaskIds: ReadonlySet<string>) {
  const taskBySource = new Map<string, Set<string>>();
  // A pending task is evidence about attribution, not part of the accepted totals.
  for (const row of rows) {
    if (row.phase === 'queued' || row.phase === 'started') continue;
    const source = readRunUsage(row.usage)?.source;
    if (!source) continue;
    const key = sourceKey(source);
    const tasks = taskBySource.get(key) ?? new Set<string>();
    tasks.add(row.taskId);
    taskBySource.set(key, tasks);
  }
  const ambiguousSources = new Set([...taskBySource]
    .filter(([, tasks]) => tasks.size > 1 && [...tasks].some((taskId) => acceptedTaskIds.has(taskId)))
    .map(([key]) => key));
  const selected = rows.filter((row) => acceptedTaskIds.has(row.taskId));
  const attributable = selected.map((row) => {
    const usage = readRunUsage(row.usage);
    if (!usage?.source || !ambiguousSources.has(sourceKey(usage.source))) return row;
    return {
      ...row,
      usage: { ...usage, resolved: { provider: null, model: null }, tokens: emptyTokens(),
        cacheAccounting: 'unknown' as const, reason: 'cross-task-attribution-ambiguous' },
    };
  });
  return {
    acceptedTasks: acceptedTaskIds.size,
    ...summarizeRunUsage(selected),
    crossTaskEvents: ambiguousSources.size,
    byTask: [...acceptedTaskIds].sort().map((taskId) => ({ taskId, ...summarizeRunUsage(attributable.filter((row) => row.taskId === taskId)) })),
  };
}
