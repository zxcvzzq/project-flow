import { readFileSync, statSync } from 'node:fs';
import { projectReadiness, type Observation, type ReadySnapshot, type Resource } from '../core/ready.ts';

export class ReadyInputError extends Error {}

const invalid = (field: string): never => { throw new ReadyInputError('Invalid readiness snapshot field: ' + field); };
const numberLimit = 1024;
const bytesLimit = 1024 * 1024;
const object = (value: unknown, field: string): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid(field);
const list = (value: unknown, field: string): unknown[] =>
  Array.isArray(value) && value.length <= numberLimit ? value : invalid(field);
const label = (value: unknown, field: string): string =>
  typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 1024
    && !/[\x00-\x1f\x7f]/.test(value) ? value : invalid(field);
const oid = (value: unknown, field: string): string =>
  typeof value === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value) ? value : invalid(field);
const resource = (value: unknown): Resource => {
  const v = object(value, 'resource');
  const kind = v.kind;
  if (kind !== 'port' && kind !== 'database' && kind !== 'critical-section') return invalid('resource.kind');
  return { kind, label: label(v.label, 'resource.label') };
};
function observation(v: Record<string, unknown>): Observation {
  let observedAt: string | null = null;
  if (v.observedAt !== null && v.observedAt !== undefined) {
    const text = label(v.observedAt, 'observedAt');
    const timestamp = Date.parse(text);
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(text) || !Number.isFinite(timestamp)) return invalid('observedAt');
    observedAt = new Date(timestamp).toISOString();
    if (observedAt !== text.replace(/Z$/, text.includes('.') ? 'Z' : '.000Z')) return invalid('observedAt');
  }
  return { observedAt, basis: label(v.basis, 'basis') };
}
export function parseReadiness(value: unknown): ReadySnapshot {
  const v = object(value, 'root');
  if (v.schemaVersion !== 1) return invalid('schemaVersion');
  const tasks = list(v.tasks, 'tasks').map(value => {
    const t = object(value, 'task');
    return { id: label(t.id, 'task.id'), candidate: t.candidate === null ? null : oid(t.candidate, 'task.candidate'),
      dependencies: list(t.dependencies, 'task.dependencies').map(id => label(id, 'dependency')),
      resources: t.resources === null ? null : list(t.resources, 'task.resources').map(resource) };
  });
  if (new Set(tasks.map(row => row.id)).size !== tasks.length) return invalid('duplicate task.id');
  const decisions = list(v.decisions, 'decisions').map((value): ReadySnapshot['decisions'][number] => {
    const d = object(value, 'decision');
    const status = d.status;
    if (status !== 'accepted' && status !== 'pending-review' && status !== 'changes-requested') return invalid('decision.status');
    return { task: label(d.task, 'decision.task'), candidate: oid(d.candidate, 'decision.candidate'), status, ...observation(d) };
  });
  const activeClaims = v.activeClaims === null ? null : list(v.activeClaims, 'activeClaims').map(value => {
    const c = object(value, 'claim');
    return { resource: resource(c.resource), owner: label(c.owner, 'claim.owner'), ...observation(c) };
  });
  return { tasks, decisions, activeClaims };
}

export function readReady(path: string) {
  let value: unknown;
  try {
    const st = statSync(path);
    if (!st.isFile() || st.size > bytesLimit) throw new ReadyInputError('Use a local regular JSON snapshot of at most 1 MiB.');
    const contents = readFileSync(path);
    if (contents.length > bytesLimit) throw new ReadyInputError('Snapshot is larger than 1 MiB.');
    value = JSON.parse(contents.toString('utf8'));
  } catch (error) {
    if (error instanceof ReadyInputError) throw error;
    throw new ReadyInputError('Cannot read a valid local JSON readiness snapshot.');
  }
  return projectReadiness(parseReadiness(value));
}
