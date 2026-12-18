import { posix } from 'node:path';

const fields = [
  'taskId', 'role', 'executor', 'model', 'cwd', 'sessionRef', 'packageBlob', 'inputSha256',
] as const;

type Field = typeof fields[number];
type Binding = Record<Field, string>;

type Refusal =
  | 'record-missing' | 'invalid-record' | 'checkpoint-unverified' | 'invalid-request'
  | 'observation-missing' | 'invalid-observation' | 'session-unavailable' | 'session-in-use';

export type RoleSessionPreflight =
  | { ready: true; reason: 'exact-snapshot-match'; mode: 'metadata-only' }
  | { ready: false; reason: Refusal; mode: 'metadata-only' }
  | { ready: false; reason: 'binding-changed' | 'observation-binding-changed'; fields: Field[]; mode: 'metadata-only' };

function object(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

function label(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 &&
    value === value.trim() && !/[\x00-\x1f\x7f]/.test(value);
}

function binding(value: unknown): Binding | undefined {
  const data = object(value);
  if (!data || !fields.every(field => Object.hasOwn(data, field) && label(data[field]))) return;
  const exact = Object.fromEntries(fields.map(field => [field, data[field]])) as Binding;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(exact.taskId) ||
      !/^[a-z][a-z0-9-]*$/.test(exact.role) ||
      !/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(exact.sessionRef) ||
      !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(exact.packageBlob) ||
      !/^[a-f0-9]{64}$/.test(exact.inputSha256)) return;
  // CWD is a supplied canonical POSIX path; this checker never resolves a symlink or touches disk.
  if (!posix.isAbsolute(exact.cwd) || exact.cwd.includes('\\') ||
      posix.normalize(exact.cwd) !== exact.cwd || (exact.cwd.length > 1 && exact.cwd.endsWith('/'))) return;
  return exact;
}

function refuse(reason: Refusal): RoleSessionPreflight {
  return { ready: false, reason, mode: 'metadata-only' };
}

/**
 * Compare explicit snapshots only. A match never conveys authority, acquires a
 * lease, vouches for provenance, or proves current process/provider state.
 * Invalid/different metadata is rejected; no recovery or session search is attempted.
 */
export function checkRoleSession(record: unknown, request: unknown, observation: unknown): RoleSessionPreflight {
  if (record === null || record === undefined) return refuse('record-missing');
  const saved = object(record);
  const expected = binding(saved?.binding);
  if (!saved || saved.schema !== 'pf-role-session.v1' || !expected) return refuse('invalid-record');
  if (saved.checkpoint !== 'no-side-effects') return refuse('checkpoint-unverified');

  const requested = binding(request);
  if (!requested) return refuse('invalid-request');
  const changed = fields.filter(field => expected[field] !== requested[field]);
  if (changed.length) return { ready: false, reason: 'binding-changed', fields: changed, mode: 'metadata-only' };

  if (observation === null || observation === undefined) return refuse('observation-missing');
  const observed = object(observation);
  const actual = binding(observed?.binding);
  const state = observed?.state;
  if (!actual || (state !== 'available' && state !== 'in-use' && state !== 'unavailable')) {
    return refuse('invalid-observation');
  }
  const mismatched = fields.filter(field => expected[field] !== actual[field]);
  if (mismatched.length) {
    return { ready: false, reason: 'observation-binding-changed', fields: mismatched, mode: 'metadata-only' };
  }
  if (state === 'in-use') return refuse('session-in-use');
  if (state === 'unavailable') return refuse('session-unavailable');
  return { ready: true, reason: 'exact-snapshot-match', mode: 'metadata-only' };
}
