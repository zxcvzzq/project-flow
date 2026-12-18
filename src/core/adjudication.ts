/** Local finding bookkeeping. These records are observations, never release authority. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { isCanonicalRepoRelativeFilePath } from './check-contract.ts';
import { FrontMatterError, parseFrontMatter } from './frontmatter.ts';

export class AdjudicationError extends Error {
  readonly exitCode: 1 | 2;
  constructor(message: string, exitCode: 1 | 2 = 2) {
    super(message);
    this.name = 'AdjudicationError';
    this.exitCode = exitCode;
  }
}

interface ObjectPin { commit: string; path: string; blob: string; sha256: string }
export interface Decision {
  taskId: string;
  candidate: string;
  findingId: string;
  sequence: number;
  at: string;
  disposition: 'fixed' | 'accepted' | 'deferred';
  actor: { id: string; role: 'lead' | 'owner'; ref: string };
  reason: string;
  audit: ObjectPin;
  fixCommit?: string;
  nextTask?: { taskId: string; source: ObjectPin };
  waiver?: ObjectPin;
}

type Dict = Record<string, unknown>;
interface AuditIndex {
  original: ObjectPin;
  originalCandidateBinding: 'verified' | 'not-verified';
  reviewerId: string;
  findings: Array<{ id: string; criterionId: string }>;
}
const oidPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u;
const tokenPattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/u;
const shaPattern = /^[a-f0-9]{64}$/u;
const orderText = (left: string, right: string): number => left < right ? -1 : left > right ? 1 : 0;

function dict(value: unknown, key: string): Dict {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new AdjudicationError(key + ' must be an object.');
  return value as Dict;
}
function exactKeys(value: Dict, allowed: string[], key: string): void {
  for (const k of Object.keys(value)) if (!allowed.includes(k)) throw new AdjudicationError(key + ': unknown field ' + k + '.');
}
function nonblank(value: unknown, key: string): string {
  if (typeof value !== 'string' || value.trim() === '' || value.length > 4000) {
    throw new AdjudicationError(key + ' must be a nonempty string of at most 4000 characters.');
  }
  return value.trim();
}
function token(value: unknown, key: string): string {
  if (typeof value !== 'string' || !tokenPattern.test(value)) throw new AdjudicationError(key + ' must be a stable identifier.');
  return value;
}
function oid(value: unknown, key: string): string {
  if (typeof value !== 'string' || !oidPattern.test(value)) throw new AdjudicationError(key + ' must be a complete lowercase Git object ID.');
  return value;
}
function pin(value: unknown, key: string): ObjectPin {
  const item = dict(value, key);
  exactKeys(item, ['commit', 'path', 'blob', 'sha256'], key);
  const path = nonblank(item.path, key + '.path');
  if (path !== item.path || !isCanonicalRepoRelativeFilePath(path)) throw new AdjudicationError(key + '.path must be repository-relative.');
  if (typeof item.sha256 !== 'string' || !shaPattern.test(item.sha256)) throw new AdjudicationError(key + '.sha256 must be a full SHA-256 digest.');
  return { commit: oid(item.commit, key + '.commit'), path, blob: oid(item.blob, key + '.blob'), sha256: item.sha256 };
}
export function parseDecision(value: unknown): Decision {
  const raw = dict(value, 'decision');
  exactKeys(raw, ['taskId','candidate','findingId','sequence','at','disposition','actor','reason','audit','fixCommit','nextTask','waiver'], 'decision');
  const taskId = token(raw.taskId, 'taskId');
  const candidate = oid(raw.candidate, 'candidate');
  const findingId = token(raw.findingId, 'findingId');
  const sequence = raw.sequence;
  if (typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence < 1) throw new AdjudicationError('sequence must be a positive integer.');
  const at = raw.at;
  if (typeof at !== 'string' || !Number.isFinite(Date.parse(at)) || new Date(at).toISOString() !== at) {
    throw new AdjudicationError('at must be a canonical UTC ISO timestamp with milliseconds.');
  }
  const disposition = raw.disposition;
  if (disposition !== 'fixed' && disposition !== 'accepted' && disposition !== 'deferred') {
    throw new AdjudicationError('disposition must be fixed, accepted or deferred.');
  }
  const actor = dict(raw.actor, 'actor');
  exactKeys(actor, ['id','role','ref'], 'actor');
  const role = actor.role;
  if (role !== 'lead' && role !== 'owner') throw new AdjudicationError('actor.role must be lead or owner metadata; an auditor opinion alone is not a disposition.');
  const parsedActor = { id: token(actor.id, 'actor.id'), role, ref: nonblank(actor.ref, 'actor.ref') };
  if ((raw.fixCommit !== undefined) !== (disposition === 'fixed')) {
    throw new AdjudicationError('fixCommit is required only for a fixed finding.');
  }
  if ((raw.nextTask !== undefined) !== (disposition === 'deferred')) {
    throw new AdjudicationError('nextTask with committed source is required only for a deferred finding.');
  }
  let nextTask: Decision['nextTask'];
  if (raw.nextTask !== undefined) {
    const obj = dict(raw.nextTask, 'nextTask');
    exactKeys(obj, ['taskId','source'], 'nextTask');
    const id = token(obj.taskId, 'nextTask.taskId');
    if (id === taskId) throw new AdjudicationError('nextTask must be a different task.');
    nextTask = { taskId: id, source: pin(obj.source, 'nextTask.source') };
  }
  return {
    taskId, candidate, findingId, sequence, at, disposition,
    actor: { ...parsedActor, role }, reason: nonblank(raw.reason, 'reason'),
    audit: pin(raw.audit, 'audit'), ...(raw.fixCommit !== undefined ? { fixCommit: oid(raw.fixCommit, 'fixCommit') } : {}),
    ...(nextTask !== undefined ? { nextTask } : {}), ...(raw.waiver !== undefined ? { waiver: pin(raw.waiver, 'waiver') } : {}),
  };
}

export function parseJson(bytes: Buffer, label: string): unknown {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new AdjudicationError(label + ' is not valid UTF-8 JSON.'); }
}
function git(repo: string, argv: string[], key: string): Buffer {
  try {
    return execFileSync('git', ['--no-optional-locks', '--no-replace-objects', '--literal-pathspecs', ...argv], {
      cwd: repo, stdio: ['ignore','pipe','pipe'], maxBuffer: 2 * 1024 * 1024,
      env: { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0' },
    });
  } catch { throw new AdjudicationError(key + ' could not be read from local Git.', 1); }
}
export function adjudicationWorktree(repo: string): string {
  const top = git(repo, ['rev-parse', '--show-toplevel'], 'working tree').toString('utf8').trim();
  if (top === '') throw new AdjudicationError('The selected directory must belong to a Git checkout.');
  return top;
}
function requireCommit(repo: string, value: string, key: string): void {
  if (git(repo, ['rev-parse','--verify', value + '^{commit}'], key).toString('utf8').trim() !== value) {
    throw new AdjudicationError(key + ' must name the exact committed object.', 1);
  }
}
function readPin(repo: string, value: ObjectPin, key: string): Buffer {
  requireCommit(repo, value.commit, key + '.commit');
  const entry = git(repo, ['ls-tree','--full-tree','-z', value.commit, '--', value.path], key).toString('utf8');
  if (!['100644','100755'].some((mode) => entry === mode + ' blob ' + value.blob + '\t' + value.path + '\0')) {
    throw new AdjudicationError(key + ' does not match the exact committed file/blob.', 1);
  }
  const bytes = git(repo, ['cat-file','blob',value.blob], key);
  if (createHash('sha256').update(bytes).digest('hex') !== value.sha256) {
    throw new AdjudicationError(key + ' committed bytes do not match SHA-256.', 1);
  }
  return bytes;
}
const readPinnedJson = (repo: string, source: ObjectPin, key: string): Dict =>
  dict(parseJson(readPin(repo, source, key), key), key);

// Use only flat, top-level verified_against declarations in the original
// report. The generic parser keeps the last value, so inspect every declaration
// here rather than treating duplicate fields or prose as proof of binding.
function originalCandidateBinding(report: string, candidate: string): AuditIndex['originalCandidateBinding'] {
  let bodyStartLine: number;
  try { ({ bodyStartLine } = parseFrontMatter(report)); }
  catch (error) {
    if (error instanceof FrontMatterError) return 'not-verified';
    throw error;
  }

  const lines = report.replace(/^\uFEFF/u, '').split(/\r?\n/u);
  const open = lines.findIndex((line) => line.trim() !== '');
  const header = lines.slice(open + 1, bodyStartLine - 2);
  // The canonical parser accepts uniformly indented flat fields. Remove only
  // the common margin, preserving relative indentation in nested/block text.
  // Blank and comment lines do not establish a declaration column.
  let margin: string | undefined;
  for (const line of header) {
    if (line.trim() === '' || line.trimStart().startsWith('#')) continue;
    const indentation = /^[ \t]*/u.exec(line)![0];
    if (margin === undefined) margin = indentation;
    else {
      let common = 0;
      while (common < margin.length && margin[common] === indentation[common]) common++;
      margin = margin.slice(0, common);
    }
  }
  const declarations = header.flatMap((line) => {
    const content = line.startsWith(margin ?? '') ? line.slice(margin?.length ?? 0) : line;
    const match = /^verified_against[ \t]*:[ \t]*(.*)$/u.exec(content);
    return match === null ? [] : [match[1]!.trim()];
  });
  const exact = declarations.map((value) => {
    const match = /^(?:"([a-f0-9]+)"|'([a-f0-9]+)'|([a-f0-9]+))(?:[ \t]+#.*)?$/iu.exec(value);
    const id = (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').toLowerCase();
    return oidPattern.test(id) ? id : undefined;
  });
  if (exact.some((id) => id !== undefined && id !== candidate)) {
    throw new AdjudicationError('Audit original declared candidate does not match the selected candidate.', 1);
  }
  return exact.length === 1 && exact[0] === candidate ? 'verified' : 'not-verified';
}

export function verifyDecision(repo: string, item: Decision): AuditIndex {
  requireCommit(repo, item.candidate, 'candidate');
  const audit = readPinnedJson(repo, item.audit, 'audit');
  if (audit.schema !== 'pf-finding-audit.v1' || audit.taskId !== item.taskId || audit.candidate !== item.candidate || audit.role !== 'auditor') {
    throw new AdjudicationError('Audit index must explicitly match the task, candidate and auditor role.', 1);
  }
  const reviewerId = token(audit.reviewerId, 'audit.reviewerId');
  if (reviewerId === item.actor.id) throw new AdjudicationError('Reviewer and recorded disposition actor must differ.', 1);
  const original = pin(audit.original, 'audit.original');
  if (original.path === item.audit.path || !original.path.endsWith('.md')) {
    throw new AdjudicationError('Audit original must reference a separate committed Markdown report.', 1);
  }
  const originalText = readPin(repo, original, 'audit.original').toString('utf8');
  if (originalText.trim() === '') {
    throw new AdjudicationError('Audit original must not be empty.', 1);
  }
  const binding = originalCandidateBinding(originalText, item.candidate);
  if (!Array.isArray(audit.findings) || audit.findings.length === 0 || audit.findings.length > 1000) {
    throw new AdjudicationError('Audit index must contain a bounded, nonempty finding list.', 1);
  }
  const findings = audit.findings.map((value: unknown, i: number) => {
    const f = dict(value, 'audit.findings[' + i + ']');
    return { id: token(f.id, 'audit.finding.id'), criterionId: token(f.criterionId, 'audit.finding.criterionId') };
  });
  const ids = new Set(findings.map((f) => f.id));
  if (ids.size !== findings.length || !ids.has(item.findingId)) throw new AdjudicationError('Audit finding absent or ambiguous.', 1);
  if (item.fixCommit !== undefined) {
    requireCommit(repo, item.fixCommit, 'fixCommit');
    if (item.fixCommit === item.candidate) throw new AdjudicationError('fixCommit must be a later revision, not the reviewed candidate.', 1);
    git(repo, ['merge-base','--is-ancestor', item.candidate, item.fixCommit], 'candidate to fixCommit history');
  }
  if (item.nextTask !== undefined) {
    const task = readPinnedJson(repo, item.nextTask.source, 'nextTask.source');
    if (task.id !== item.nextTask.taskId) throw new AdjudicationError('Deferred next-task ID does not match its committed source.', 1);
  }
  if (item.waiver !== undefined) {
    const waiver = readPinnedJson(repo, item.waiver, 'waiver');
    if (waiver.schema !== 'pf-waiver-reference.v1' || waiver.taskId !== item.taskId || waiver.candidate !== item.candidate ||
        waiver.findingId !== item.findingId || typeof waiver.issuerId !== 'string' || !tokenPattern.test(waiver.issuerId)) {
      throw new AdjudicationError('Waiver reference must explicitly match the finding, candidate, task, and recorded issuer.', 1);
    }
  }
  return { original, originalCandidateBinding: binding, reviewerId, findings: findings.sort((a,b) => orderText(a.id,b.id)) };
}

const keyOf = (r: Decision): string => JSON.stringify([r.taskId,r.candidate,r.findingId]);
export function addDecision(rows: readonly Decision[], row: Decision): { rows: Decision[]; replayed: boolean } {
  const prior = rows.filter((entry) => keyOf(entry) === keyOf(row));
  const existing = prior.find((entry) => entry.sequence === row.sequence);
  if (existing !== undefined) {
    if (JSON.stringify(existing) !== JSON.stringify(row)) throw new AdjudicationError('Conflicting decision at the existing candidate/finding/sequence.', 1);
    return { rows: [...rows], replayed: true };
  }
  const prev = prior.at(-1);
  if (row.sequence !== (prev?.sequence ?? 0) + 1 || (prev !== undefined && row.at < prev.at)) {
    throw new AdjudicationError('History must advance by one sequence without moving backward in time.', 1);
  }
  return { rows: [...rows,row], replayed: false };
}

export function readLedger(value: unknown): Decision[] {
  const data = dict(value, 'ledger');
  exactKeys(data, ['schema','records'], 'ledger');
  if (data.schema !== 'pf-adjudication.v1' || !Array.isArray(data.records) || data.records.length > 10000) {
    throw new AdjudicationError('Ledger schema invalid or record count above 10000.');
  }
  let rows: Decision[] = [];
  for (const input of data.records) rows = addDecision(rows, parseDecision(input)).rows;
  return rows;
}

export function showCandidate(repo: string, rows: readonly Decision[], taskInput: string, candidateInput: string) {
  const taskId = token(taskInput, 'taskId');
  const candidate = oid(candidateInput, 'candidate');
  requireCommit(repo, candidate, 'candidate');
  const selected = rows.filter((row) => row.taskId === taskId && row.candidate === candidate);
  const history = selected.sort((a,b) => orderText(a.findingId,b.findingId) || a.sequence - b.sequence)
    .map((row) => ({ ...row, auditDetails: verifyDecision(repo,row) }));
  const current = new Map(history.map((row) => [row.findingId,row]));
  const expected = new Set([...current.values()].flatMap((row) => row.auditDetails.findings.map((finding) => finding.id)));
  return {
    taskId, candidate, state: current.size === 0 ? 'unrecorded' as const : 'recorded' as const,
    coverage: [...expected].sort(orderText).map((findingId) => ({ findingId, recorded: current.has(findingId) })),
    current: [...current.values()], history,
  };
}
