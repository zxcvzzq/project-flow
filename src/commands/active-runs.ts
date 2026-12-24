/**
 * `flow task active start|stop|list` — explicit, opt-in active-run markers.
 *
 * The command layer only parses argv, calls the core storage helpers and prints
 * one deterministic result. It never writes to `agent-runs.jsonl` and never touches
 * the git worktree: markers live under `$FLOW_HOME/active-runs/`.
 */

import { resolve } from 'node:path';
import {
  ACTIVE_RUN_ROLES,
  ACTIVE_RUN_RUNNERS,
  ACTIVE_RUN_STOP_REASONS,
  ActiveRunsError,
  isValidTimestamp,
  readActiveRuns,
  recordActiveRunStart,
  recordActiveRunStop,
} from '../core/active-runs.ts';
import type { ActiveRunEntry } from '../core/active-runs.ts';

export const TASK_ACTIVE_USAGE = [
  'Usage: flow task active start --task=<ID> --role=<builder|auditor|reviewer|ops> --runner=<dsh-subagent|manual|external> --session=<ref> [--ttl-minutes=<1..480>] [--pid=<n>] [--note=<text>] [--now=<iso>] [--dir=<dir>] [--force] [--json]',
  '       flow task active stop --task=<ID> [--run-id=<id>] [--reason=<delivered|aborted|superseded|failed>] [--note=<text>] [--now=<iso>] [--dir=<dir>] [--json]',
  '       flow task active list [--dir=<dir>] [--now=<iso>] [--json]',
  '       flow task active --help | -h',
  '',
  'Explicitly record that a task is being worked on (start) or has stopped (stop).',
  'Markers are appended to $FLOW_HOME/active-runs/<projectKey>.jsonl under a lock with',
  'atomic replacement — never inside the git worktree and never in agent-runs.jsonl.',
  'start requires an existing <ID>.task.json, a non-empty --session and a TTL between',
  '1 and 480 minutes (default 120); a second start for an active task exits 1 unless',
  '--force is given (the previous marker is recorded as superseded).',
  'list is strictly read-only; --now makes TTL expiry explicit (otherwise nothing expires).',
  'Exit codes: 0 success, 1 conflict (active run already exists / no active run to stop),',
  '            2 usage, missing task package or invalid FLOW_HOME/timestamp (no stack trace).',
].join('\n');

const COMMAND = 'task active';

interface ParsedActiveArgs {
  kind: 'help' | 'start' | 'stop' | 'list';
  values: Map<string, string>;
  flags: Set<string>;
  json: boolean;
}

function errorJson(code: string, message: string, hint?: string): string {
  return JSON.stringify({
    schemaVersion: 1,
    ok: false,
    command: COMMAND,
    error: { code, message, ...(hint !== undefined && hint !== '' ? { hint } : {}) },
  }) + '\n';
}

function writeError(json: boolean, error: ActiveRunsError): void {
  if (json) {
    process.stdout.write(errorJson(error.code, error.message, error.hint));
    return;
  }
  process.stderr.write(`task active: ${error.message}\n`);
  if (error.hint !== '') process.stderr.write(`${error.hint}\n`);
}

function parseArgs(argv: string[]): ParsedActiveArgs {
  if (argv.length === 0) {
    throw new ActiveRunsError('MISSING_SUBCOMMAND', 'Missing task active subcommand (start / stop / list).', { hint: TASK_ACTIVE_USAGE });
  }
  if (argv[0] === 'help' || argv.includes('--help') || argv.includes('-h')) {
    return { kind: 'help', values: new Map(), flags: new Set(), json: false };
  }
  const kind = argv[0];
  if (kind !== 'start' && kind !== 'stop' && kind !== 'list') {
    throw new ActiveRunsError('UNKNOWN_SUBCOMMAND', `Unknown task active subcommand: ${kind}`, { hint: TASK_ACTIVE_USAGE });
  }
  const valueFlags = new Set(['task', 'role', 'runner', 'session', 'ttl-minutes', 'pid', 'note', 'now', 'dir', 'run-id', 'reason']);
  const booleanFlags = new Set(['json', 'force']);
  const values = new Map<string, string>();
  const flags = new Set<string>();
  let json = false;
  for (const arg of argv.slice(1)) {
    if (arg === '--json') {
      if (json) throw new ActiveRunsError('DUPLICATE_FLAG', 'duplicate flag: --json');
      json = true;
      flags.add('json');
      continue;
    }
    if (arg === '--force') {
      if (flags.has('force')) throw new ActiveRunsError('DUPLICATE_FLAG', 'duplicate flag: --force');
      flags.add('force');
      continue;
    }
    if (arg.startsWith('--')) {
      const body = arg.slice(2);
      const eq = body.indexOf('=');
      if (eq < 0) throw new ActiveRunsError('MISSING_VALUE', `flag --${body} requires a value (use --${body}=<value>).`);
      const name = body.slice(0, eq);
      const value = body.slice(eq + 1);
      if (booleanFlags.has(name)) throw new ActiveRunsError('UNKNOWN_FLAG', `flag --${name} does not take a value.`);
      if (!valueFlags.has(name)) throw new ActiveRunsError('UNKNOWN_FLAG', `unknown flag: --${name}`);
      if (values.has(name)) throw new ActiveRunsError('DUPLICATE_FLAG', `duplicate flag: --${name}`);
      values.set(name, value);
      continue;
    }
    if (arg.startsWith('-') && arg !== '-') throw new ActiveRunsError('UNKNOWN_FLAG', `unknown flag: ${arg}`);
    throw new ActiveRunsError('UNEXPECTED_ARGUMENT', `unexpected positional argument: ${arg}`);
  }
  const allowed: Record<string, string[]> = {
    start: ['task', 'role', 'runner', 'session', 'ttl-minutes', 'pid', 'note', 'now', 'dir'],
    stop: ['task', 'run-id', 'reason', 'note', 'now', 'dir'],
    list: ['dir', 'now'],
  };
  for (const name of values.keys()) {
    if (!allowed[kind]?.includes(name)) {
      throw new ActiveRunsError('UNKNOWN_FLAG', `flag --${name} is not valid for task active ${kind}.`);
    }
  }
  if (kind !== 'start' && flags.has('force')) {
    throw new ActiveRunsError('UNKNOWN_FLAG', '--force is only valid for task active start.');
  }
  return { kind, values, flags, json };
}

function parseNow(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  if (!isValidTimestamp(raw)) throw new ActiveRunsError('INVALID_NOW', `--now is not a valid ISO-8601 timestamp: ${raw}`);
  return new Date(Date.parse(raw)).toISOString();
}

function requireValue(values: Map<string, string>, name: string, code = 'MISSING_VALUE'): string {
  const value = values.get(name);
  if (value === undefined || value.trim() === '') {
    throw new ActiveRunsError(code, `--${name} requires a non-empty value.`);
  }
  return value;
}

function parseTtl(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  if (!/^[0-9]+$/.test(raw)) throw new ActiveRunsError('INVALID_TTL', '--ttl-minutes must be an integer between 1 and 480.');
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1 || value > 480) {
    throw new ActiveRunsError('INVALID_TTL', '--ttl-minutes must be an integer between 1 and 480.');
  }
  return value;
}

function parsePid(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  if (!/^[0-9]+$/.test(raw)) throw new ActiveRunsError('INVALID_PID', '--pid must be a positive integer.');
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) throw new ActiveRunsError('INVALID_PID', '--pid must be a positive integer.');
  return value;
}

function formatEntry(entry: ActiveRunEntry): string {
  return `${entry.taskId} ${entry.runId} role=${entry.role} runner=${entry.runner} session=${entry.sessionRef} started=${entry.startedAt} expires=${entry.expiresAt}`;
}

function runStart(parsed: ParsedActiveArgs): number {
  const values = parsed.values;
  const dirRaw = values.get('dir');
  const projectDir = resolve(dirRaw === undefined ? '.' : dirRaw);
  const taskId = requireValue(values, 'task');
  const role = requireValue(values, 'role');
  const runner = requireValue(values, 'runner');
  if (!ACTIVE_RUN_ROLES.includes(role as (typeof ACTIVE_RUN_ROLES)[number])) {
    throw new ActiveRunsError('INVALID_ROLE', '--role must be one of builder, auditor, reviewer, ops.');
  }
  if (!ACTIVE_RUN_RUNNERS.includes(runner as (typeof ACTIVE_RUN_RUNNERS)[number])) {
    throw new ActiveRunsError('INVALID_RUNNER', '--runner must be one of dsh-subagent, manual, external.');
  }
  const sessionRef = requireValue(values, 'session', 'MISSING_SESSION');
  const ttlMinutes = parseTtl(values.get('ttl-minutes'));
  const pid = parsePid(values.get('pid'));
  const now = parseNow(values.get('now'));
  const result = recordActiveRunStart({
    projectDir,
    taskId,
    role,
    runner,
    sessionRef,
    ...(ttlMinutes !== undefined ? { ttlMinutes } : {}),
    ...(pid !== undefined ? { pid } : {}),
    ...(values.get('note') !== undefined ? { note: values.get('note') } : {}),
    ...(now !== undefined ? { now } : {}),
    force: parsed.flags.has('force'),
  });
  const record = result.record;
  if (parsed.json) {
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: true,
      command: `${COMMAND} start`,
      action: 'started',
      taskId: record.taskId,
      runId: record.runId,
      role: record.role,
      runner: record.runner,
      sessionRef: record.sessionRef,
      startedAt: record.startedAt,
      expiresAt: record.expiresAt,
      pid: record.pid,
      ...(record.note !== undefined ? { note: record.note } : {}),
      supersededRunIds: result.supersededRunIds,
      ledgerPath: result.ledgerPath,
    }) + '\n');
  } else {
    process.stdout.write(`active run started: ${formatEntry(record)}\n`);
    if (result.supersededRunIds.length > 0) {
      process.stdout.write(`superseded: ${result.supersededRunIds.join(', ')}\n`);
    }
  }
  return 0;
}

function runStop(parsed: ParsedActiveArgs): number {
  const values = parsed.values;
  const dirRaw = values.get('dir');
  const projectDir = resolve(dirRaw === undefined ? '.' : dirRaw);
  const taskId = requireValue(values, 'task');
  const reason = values.get('reason');
  if (reason !== undefined && !ACTIVE_RUN_STOP_REASONS.includes(reason as (typeof ACTIVE_RUN_STOP_REASONS)[number])) {
    throw new ActiveRunsError('INVALID_REASON', '--reason must be one of delivered, aborted, superseded, failed.');
  }
  const now = parseNow(values.get('now'));
  const result = recordActiveRunStop({
    projectDir,
    taskId,
    ...(values.get('run-id') !== undefined ? { runId: values.get('run-id') } : {}),
    ...(reason !== undefined ? { reason } : {}),
    ...(values.get('note') !== undefined ? { note: values.get('note') } : {}),
    ...(now !== undefined ? { now } : {}),
  });
  if (parsed.json) {
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: true,
      command: `${COMMAND} stop`,
      action: 'stopped',
      taskId,
      stopped: result.records,
      ledgerPath: result.ledgerPath,
    }) + '\n');
  } else {
    for (const record of result.records) {
      process.stdout.write(`active run stopped: ${record.taskId} ${record.runId} reason=${record.reason} at=${record.stoppedAt}\n`);
    }
  }
  return 0;
}

function runList(parsed: ParsedActiveArgs): number {
  const values = parsed.values;
  const dirRaw = values.get('dir');
  const projectDir = resolve(dirRaw === undefined ? '.' : dirRaw);
  const now = parseNow(values.get('now'));
  const result = readActiveRuns(projectDir, { ...(now !== undefined ? { observedAt: now } : {}) });
  const projection = result.projection;
  if (parsed.json) {
    process.stdout.write(JSON.stringify({
      schemaVersion: 1,
      ok: true,
      command: `${COMMAND} list`,
      observedAt: projection.observedAt,
      active: projection.active,
      expired: projection.expired,
      invalid: projection.invalid,
      ledgerPath: result.ledgerPath,
    }) + '\n');
  } else {
    process.stdout.write(`active runs: ${projection.active.length} (expired: ${projection.expired.length}, invalid rows: ${projection.invalid})\n`);
    for (const entry of projection.active) process.stdout.write(`- ${formatEntry(entry)}\n`);
    for (const entry of projection.expired) process.stdout.write(`- expired ${formatEntry(entry)}\n`);
  }
  return 0;
}

export function runTaskActive(argv: string[]): number {
  const wantsJson = argv.includes('--json');
  try {
    const parsed = parseArgs(argv);
    if (parsed.kind === 'help') {
      process.stdout.write(TASK_ACTIVE_USAGE + '\n');
      return 0;
    }
    if (parsed.kind === 'start') return runStart(parsed);
    if (parsed.kind === 'stop') return runStop(parsed);
    return runList(parsed);
  } catch (error) {
    if (error instanceof ActiveRunsError) {
      writeError(wantsJson, error);
      return error.exitCode;
    }
    const message = error instanceof Error ? error.message : String(error);
    writeError(wantsJson, new ActiveRunsError('INTERNAL_ERROR', `task active failed: ${message}`));
    return 2;
  }
}
