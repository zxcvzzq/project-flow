import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { matchesAny, normalizePath } from './glob.ts';
import type { TaskPackageCommon } from './task-package.ts';

export class ContractSealError extends Error {
  readonly path: string;

  constructor(message: string, path: string) {
    super(message);
    this.name = 'ContractSealError';
    this.path = path;
  }
}

const ASSET_ROLES = [
  'task_package', 'plan', 'gate', 'package_manifest', 'script', 'config', 'test', 'fixture',
];

function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value === 'boolean' || typeof value === 'string'
    || (typeof value === 'number' && Number.isFinite(value))) {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map((key) =>
      JSON.stringify(key) + ':' + canonicalJson(record[key]),
    ).join(',') + '}';
  }
  throw new TypeError('Canonical JSON requires finite numbers and JSON values.');
}

function inside(root: string, path: string): boolean {
  const fromRoot = relative(root, path);
  return fromRoot !== '..' && !fromRoot.startsWith('..' + sep) && !isAbsolute(fromRoot);
}

function git(cwd: string, ...args: string[]): Buffer {
  return execFileSync('git', ['--no-optional-locks', '--no-replace-objects', '--literal-pathspecs', ...args], {
    cwd, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: Infinity,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' },
  });
}

function headBlob(root: string, head: string, path: string, field: string): Buffer {
  let entry: string;
  try {
    entry = git(root, 'ls-tree', '--full-tree', '-z', head, '--', path).toString('utf8');
  } catch {
    throw new ContractSealError(`Cannot inspect ${field} "${path}" at HEAD.`, path);
  }
  const header = /^(100644|100755) blob ([a-f0-9]+)\t/u.exec(entry);
  if (header === null || entry.slice(header[0].length) !== path + '\0') {
    throw new ContractSealError(`${field} "${path}" must be a committed regular file at HEAD.`, path);
  }
  try {
    return git(root, 'cat-file', 'blob', header[2]!);
  } catch {
    throw new ContractSealError(`Cannot read the HEAD blob for ${field} "${path}".`, path);
  }
}

function readExternalSeal(root: string, path: string): Buffer {
  let real: string;
  try {
    if (!lstatSync(path).isFile()) throw new Error('Not a regular file');
    real = realpathSync(path);
  } catch {
    throw new ContractSealError(`dispatch_contract.seal_path "${path}" must name a readable regular file without a file symlink.`, path);
  }
  if (inside(root, path) || inside(root, real)) {
    throw new ContractSealError(`dispatch_contract.seal_path "${path}" must be outside the repository.`, path);
  }

  try {
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const opened = fstatSync(fd);
      const checked = statSync(real);
      if (!opened.isFile() || opened.dev !== checked.dev || opened.ino !== checked.ino) {
        throw new Error('Seal changed while opening');
      }
      return readFileSync(fd);
    } finally {
      closeSync(fd);
    }
  } catch {
    throw new ContractSealError(`Cannot read dispatch_contract.seal_path "${path}" as a regular file.`, path);
  }
}

/** Check one task snapshot against an approved seal and one immutable HEAD for all blobs. */
export function verifyContractSeal(options: {
  cwd: string;
  taskPath: string;
  taskBytes: Buffer;
  task: TaskPackageCommon & { dispatchContract: NonNullable<TaskPackageCommon['dispatchContract']> };
  raw: Record<string, unknown>;
}): void {
  const { cwd, taskPath, taskBytes, task, raw } = options;
  const contract = task.dispatchContract;
  let root: string;
  let head: string;
  try {
    const realCwd = realpathSync(cwd);
    root = realpathSync(git(realCwd, 'rev-parse', '--show-toplevel').toString('utf8').replace(/\r?\n$/u, ''));
    head = git(root, 'rev-parse', '--verify', 'HEAD^{commit}').toString('ascii').trim();
  } catch {
    throw new ContractSealError(`Cannot resolve the repository root and a committed HEAD in "${cwd}" for "${taskPath}".`, taskPath);
  }
  let taskReal: string;
  try {
    if (!lstatSync(taskPath).isFile()) throw new Error('Not a regular file');
    taskReal = realpathSync(taskPath);
  } catch {
    throw new ContractSealError(`task_package "${taskPath}" must be a readable regular file without a file symlink.`, taskPath);
  }
  const taskRelative = relative(root, taskReal).split(sep).join('/');
  if (!inside(root, taskReal) || taskRelative === '') {
    throw new ContractSealError(`task_package "${taskPath}" must map directly to a file in the repository "${root}".`, taskPath);
  }
  if (!headBlob(root, head, taskRelative, 'task_package').equals(taskBytes)) {
    throw new ContractSealError(`task_package "${taskRelative}" worktree bytes differ from the HEAD blob.`, taskRelative);
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(taskBytes);
  } catch {
    throw new ContractSealError(`task_package "${taskRelative}" must use valid UTF-8 for its projection.`, taskRelative);
  }

  const sealPath = resolve(root, contract.sealPath);
  const bytes = readExternalSeal(root, sealPath);
  const fail = (message: string) => new ContractSealError(message, sealPath);
  if (sha256(bytes) !== contract.sealSha256) {
    throw fail(`dispatch_contract.seal_sha256 does not match the original bytes of "${sealPath}".`);
  }

  let json: unknown;
  try {
    // Preserve a BOM so JSON.parse rejects it; fatal decoding also rejects stray UTF-8 bytes.
    json = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes));
  } catch {
    throw fail(`Seal "${sealPath}" must be valid UTF-8 JSON without a BOM.`);
  }
  function object(value: unknown, field: string): Record<string, unknown> {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      throw fail(`Seal field ${field} must be an object.`);
    }
    return value as Record<string, unknown>;
  }
  function array(value: unknown, field: string): unknown[] {
    if (!Array.isArray(value)) throw fail(`Seal field ${field} must be an array.`);
    return value;
  }
  function string(value: unknown, field: string): string {
    if (typeof value !== 'string' || value.trim() === '') {
      throw fail(`Seal field ${field} must be a non-empty string.`);
    }
    return value;
  }
  function digest(value: unknown, field: string): string {
    if (typeof value !== 'string' || value.length !== 64 || !/^[a-f0-9]{64}$/u.test(value)) {
      throw fail(`Seal field ${field} must be a 64-character lowercase SHA-256.`);
    }
    return value;
  }
  function filePath(value: unknown, field: string): string {
    const input = string(value, field);
    const unix = input.replace(/\\/g, '/');
    const normalized = normalizePath(unix);
    if (normalized === '' || unix.startsWith('/') || /^[A-Za-z]:/u.test(unix)
      || unix.includes('\0') || unix.split('/').includes('..')) {
      throw fail(`Seal field ${field} "${input}" must be a repository-relative file path without .. segments.`);
    }
    return normalized;
  }

  const seal = object(json, 'root');
  if (seal.schema_version !== 1) throw fail('Seal field schema_version must be 1.');
  const approval = object(seal.approval, 'approval');
  const approvalRef = string(approval.ref, 'approval.ref');
  string(approval.approver, 'approval.approver');
  string(approval.approved_at, 'approval.approved_at');
  string(approval.scope, 'approval.scope');
  const criteria = digest(seal.criteria_sha256, 'criteria_sha256');
  const assets = array(seal.assets, 'assets').map((value, index) => {
    const field = `assets[${index}]`;
    const asset = object(value, field);
    const role = string(asset.role, `${field}.role`);
    if (!ASSET_ROLES.includes(role)) throw fail(`Unknown seal field ${field}.role "${role}".`);
    const path = filePath(asset.path, `${field}.path`);
    return { field, role, path, sha256: digest(asset.sha256, `${field}.sha256 (${path})`) };
  });
  const probes = array(seal.probes, 'probes').map((value, index) => {
    const field = `probes[${index}]`;
    const probe = object(value, field);
    const id = string(probe.probe_id, `${field}.probe_id`);
    const path = filePath(probe.path, `${field}.path`);
    const author = string(probe.author, `${field}.author (${id})`).trim();
    const custodian = string(probe.custodian, `${field}.custodian (${id})`).trim();
    string(probe.handoff_ref, `${field}.handoff_ref (${id})`);
    return { id, path, author, custodian, sha256: digest(probe.sha256, `${field}.sha256 (${path})`) };
  });
  if (seal.task_id !== task.id) throw fail(`Seal task_id must match task_package id "${task.id}".`);
  if (seal.plan_version !== contract.planVersion) {
    throw fail(`Seal plan_version must match dispatch_contract.plan_version ${contract.planVersion}.`);
  }
  if (approvalRef !== contract.approvalRef) throw fail('Seal approval.ref must match dispatch_contract.approval_ref.');
  if (criteria !== sha256(canonicalJson(task.criteria))) throw fail('Seal criteria_sha256 does not match task_package criteria.');

  for (const [role, path] of [['task_package', taskRelative], ['gate', 'gate.json'], ['package_manifest', 'package.json']]) {
    if (!assets.some((asset) => asset.role === role && asset.path === path)) {
      throw fail(`Seal assets must include role ${role} at "${path}".`);
    }
  }
  const { seal_sha256: _pointer, ...contractProjection } = object(raw.dispatch_contract, 'dispatch_contract');
  let projection: string;
  try {
    projection = sha256(canonicalJson({ ...raw, dispatch_contract: contractProjection }));
  } catch {
    throw fail('Cannot canonicalize task_package projection. Use only finite JSON values.');
  }
  for (const asset of assets.filter(({ role }) => role === 'task_package')) {
    if (asset.path !== taskRelative) throw fail(`Seal ${asset.field}.path for task_package must be "${taskRelative}".`);
    if (asset.sha256 !== projection) throw fail(`Seal task_package "${asset.path}" sha256 does not match its projection.`);
  }
  for (const asset of assets.filter(({ role }) => role !== 'task_package')) {
    if (sha256(headBlob(root, head, asset.path, asset.field)) !== asset.sha256) {
      throw fail(`Seal ${asset.field}.sha256 for "${asset.path}" does not match the HEAD blob.`);
    }
  }

  const ids = new Set(probes.map(({ id }) => id));
  if (ids.size !== probes.length) throw fail('Seal probes[].probe_id entries must be unique.');
  const missing = contract.probeIds.filter((id) => !ids.has(id));
  const extra = [...ids].filter((id) => !contract.probeIds.includes(id));
  if (missing.length > 0 || extra.length > 0) {
    throw fail(`Seal probes[].probe_id must match dispatch_contract.probe_ids (missing: ${missing.join(', ') || 'none'}; extra: ${extra.join(', ') || 'none'}).`);
  }
  for (const probe of probes) {
    const label = `probe "${probe.id}" at "${probe.path}"`;
    if (probe.author === probe.custodian) throw fail(`Seal ${label} must have different author and custodian.`);
    if (!matchesAny(contract.protectedPaths, probe.path)) {
      throw fail(`Seal ${label} is not covered by dispatch_contract.protected_paths.`);
    }
    if (matchesAny(task.allowedPaths ?? [], probe.path)) throw fail(`Seal ${label} overlaps allowed_paths.`);
    if (sha256(headBlob(root, head, probe.path, label)) !== probe.sha256) {
      throw fail(`Seal ${label} sha256 does not match the HEAD blob.`);
    }
  }
}
