import { createHash } from 'node:crypto';

export const ROLE_VIEW_ROLES = ['builder', 'auditor', 'reviewer', 'ops'] as const;
export type RoleViewRole = typeof ROLE_VIEW_ROLES[number];

export const ROLE_VIEW_SCHEMA_VERSION = 1;
export const ROLE_VIEW_KIND = 'project-flow-role-view';
export const EXEC_CONTRACT_KIND = 'project-flow-exec-contract';

export interface RoleViewFinding {
  severity: 'error';
  code: string;
  path: string;
  message: string;
}

export interface RoleViewCompileResult {
  ok: boolean;
  role: string | null;
  view: string | null;
  contractSha256: string | null;
  contractByteLength: number | null;
  viewSha256: string | null;
  findings: RoleViewFinding[];
}

export interface RoleViewCheckResult {
  ok: boolean;
  role: string | null;
  contractSha256: string | null;
  viewSha256: string | null;
  expectedViewSha256: string | null;
  findings: RoleViewFinding[];
}

type JsonRecord = Record<string, unknown>;

const SHA256_HEX = /^[0-9a-f]{64}$/;
const PLACEHOLDER = /\{\{[\s\S]*?\}\}/;

const NON_AUTHORITATIVE_NOTE = [
  '本视图仅为非权威展示投影，不得覆盖合同；不得用视图改变合同、权限或证据要求。',
  '本视图只消费上游已验合同，不重算也不独立认证 task/book 原字节；contract 与 sources 均原样保留。',
].join('');

const ROLE_GUIDANCE: Record<RoleViewRole, string> = {
  builder: '角色 builder：可按合同写，仅限 allowed_paths 内的普通文件，并按合同完成测试、证据、回执与本地提交；合同不授予额外权限，超出 allowed_paths 或弱化判据的要求一律无效。',
  ops: '角色 ops：可按合同写，仅限 allowed_paths 内的普通文件以执行合同允许的运维与交付操作，并遵守同一合同、证据和验收要求；合同不授予额外权限。',
  auditor: '角色 auditor：只读，不得写入或修改仓库文件；只按合同独立核验证据与交付并报告结论，不得改动实现、合同、权限或证据要求。',
  reviewer: '角色 reviewer：只读，不得写入或修改仓库文件；按合同审查证据、判据与交付事实并给出结论，不得改动实现、合同、权限或证据要求。',
};

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRole(value: unknown): value is RoleViewRole {
  return typeof value === 'string' && (ROLE_VIEW_ROLES as readonly string[]).includes(value);
}

function errorFinding(findings: RoleViewFinding[], code: string, path: string, message: string): void {
  findings.push({ severity: 'error', code, path, message });
}

function scanPlaceholders(value: unknown, path: string, findings: RoleViewFinding[]): void {
  if (typeof value === 'string') {
    if (PLACEHOLDER.test(value)) {
      errorFinding(findings, 'UNRESOLVED_PLACEHOLDER', path, 'contract still contains an unresolved {{...}} placeholder');
    }
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanPlaceholders(item, path + '[' + String(index) + ']', findings));
    return;
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      scanPlaceholders(key, path + '.<key>', findings);
      scanPlaceholders(child, path === '' ? key : path + '.' + key, findings);
    }
  }
}

function requireField(record: JsonRecord, key: string, path: string, findings: RoleViewFinding[]): unknown {
  if (!Object.prototype.hasOwnProperty.call(record, key)) {
    errorFinding(findings, 'MISSING_FIELD', path + '.' + key, 'required contract field is missing: ' + path + '.' + key);
    return undefined;
  }
  return record[key];
}

function requireRecord(record: JsonRecord, key: string, path: string, findings: RoleViewFinding[]): JsonRecord | null {
  const value = requireField(record, key, path, findings);
  if (value === undefined) return null;
  if (!isRecord(value)) {
    errorFinding(findings, 'INVALID_SHAPE', path + '.' + key, path + '.' + key + ' must be an object');
    return null;
  }
  return value;
}

function requireNonEmptyString(record: JsonRecord, key: string, path: string, findings: RoleViewFinding[]): string | null {
  const value = requireField(record, key, path, findings);
  if (value === undefined) return null;
  if (typeof value !== 'string' || value.length === 0) {
    errorFinding(findings, 'INVALID_SHAPE', path + '.' + key, path + '.' + key + ' must be a non-empty string');
    return null;
  }
  return value;
}

function requireHexDigest(record: JsonRecord, key: string, path: string, findings: RoleViewFinding[]): string | null {
  const value = requireField(record, key, path, findings);
  if (value === undefined) return null;
  if (typeof value !== 'string' || !SHA256_HEX.test(value)) {
    errorFinding(findings, 'INVALID_SHAPE', path + '.' + key, path + '.' + key + ' must be a lowercase 64-hex sha256 digest');
    return null;
  }
  return value;
}

function requireBoolean(record: JsonRecord, key: string, path: string, findings: RoleViewFinding[]): boolean | null {
  const value = requireField(record, key, path, findings);
  if (value === undefined) return null;
  if (typeof value !== 'boolean') {
    errorFinding(findings, 'INVALID_SHAPE', path + '.' + key, path + '.' + key + ' must be a boolean');
    return null;
  }
  return value;
}

function requireStringArray(record: JsonRecord, key: string, path: string, findings: RoleViewFinding[], nonEmptyArray: boolean): string[] | null {
  const value = requireField(record, key, path, findings);
  if (value === undefined) return null;
  if (!Array.isArray(value) || (nonEmptyArray && value.length === 0) || value.some((item) => typeof item !== 'string' || item.length === 0)) {
    errorFinding(findings, 'INVALID_SHAPE', path + '.' + key, path + '.' + key + ' must be ' + (nonEmptyArray ? 'a non-empty' : 'an') + ' array of non-empty strings');
    return null;
  }
  return value as string[];
}

function requireNullableRecord(record: JsonRecord, key: string, path: string, findings: RoleViewFinding[]): void {
  const value = requireField(record, key, path, findings);
  if (value === undefined) return;
  if (value !== null && !isRecord(value)) {
    errorFinding(findings, 'INVALID_SHAPE', path + '.' + key, path + '.' + key + ' must be an object or null');
  }
}

function validateSource(contract: JsonRecord, key: 'task' | 'book', findings: RoleViewFinding[]): void {
  const sources = requireRecord(contract, 'sources', 'contract', findings);
  if (sources === null) return;
  const source = requireRecord(sources, key, 'contract.sources', findings);
  if (source === null) return;
  const base = 'contract.sources.' + key;
  requireHexDigest(source, 'sha256', base, findings);
  const byteLength = requireField(source, 'byteLength', base, findings);
  if (byteLength !== undefined && (typeof byteLength !== 'number' || !Number.isInteger(byteLength) || byteLength < 0)) {
    errorFinding(findings, 'INVALID_SHAPE', base + '.byteLength', base + '.byteLength must be a non-negative integer');
  }
  requireNonEmptyString(source, 'scope', base, findings);
}

function validateShape(contract: JsonRecord, findings: RoleViewFinding[]): void {
  const schemaVersion = requireField(contract, 'schemaVersion', 'contract', findings);
  if (schemaVersion !== undefined && schemaVersion !== ROLE_VIEW_SCHEMA_VERSION) {
    errorFinding(findings, 'UNSUPPORTED_SCHEMA_VERSION', 'contract.schemaVersion', 'only schemaVersion 1 execution contracts are accepted');
  }
  const contractKind = requireField(contract, 'contractKind', 'contract', findings);
  if (contractKind !== undefined && contractKind !== EXEC_CONTRACT_KIND) {
    errorFinding(findings, 'UNSUPPORTED_CONTRACT_KIND', 'contract.contractKind', 'only ' + EXEC_CONTRACT_KIND + ' is accepted');
  }

  const task = requireRecord(contract, 'task', 'contract', findings);
  if (task !== null) {
    requireNonEmptyString(task, 'id', 'contract.task', findings);
    requireNonEmptyString(task, 'title', 'contract.task', findings);
    requireNonEmptyString(task, 'objective', 'contract.task', findings);
  }

  const sources = requireRecord(contract, 'sources', 'contract', findings);
  if (sources !== null) {
    validateSource(contract, 'task', findings);
    validateSource(contract, 'book', findings);
    const integrity = requireRecord(sources, 'integrity', 'contract.sources', findings);
    if (integrity !== null) {
      const base = 'contract.sources.integrity';
      requireNonEmptyString(integrity, 'algorithm', base, findings);
      requireNonEmptyString(integrity, 'digest_function', base, findings);
      requireHexDigest(integrity, 'joint_digest', base, findings);
      requireHexDigest(integrity, 'declared_digest', base, findings);
      requireHexDigest(integrity, 'planning_digest', base, findings);
      requireBoolean(integrity, 'planning_only_authority', base, findings);
      requireBoolean(integrity, 'legacy_planning_only_accepted', base, findings);
      requireNonEmptyString(integrity, 'scope', base, findings);
    }
  }

  const criteria = requireField(contract, 'criteria', 'contract', findings);
  if (criteria !== undefined) {
    if (!Array.isArray(criteria) || criteria.length === 0) {
      errorFinding(findings, 'INVALID_SHAPE', 'contract.criteria', 'contract.criteria must be a non-empty array of criterion objects');
    } else {
      criteria.forEach((criterion, index) => {
        const base = 'contract.criteria[' + String(index) + ']';
        if (!isRecord(criterion)) {
          errorFinding(findings, 'INVALID_SHAPE', base, base + ' must be an object');
          return;
        }
        requireNonEmptyString(criterion, 'id', base, findings);
        requireNonEmptyString(criterion, 'statement', base, findings);
      });
    }
  }

  requireStringArray(contract, 'allowed_paths', 'contract', findings, false);
  requireStringArray(contract, 'forbidden_paths', 'contract', findings, false);
  requireStringArray(contract, 'non_goals', 'contract', findings, false);
  requireStringArray(contract, 'red_lines', 'contract', findings, false);
  requireStringArray(contract, 'self_check', 'contract', findings, false);
  requireField(contract, 'experience', 'contract', findings);
  requireNullableRecord(contract, 'doc_impact', 'contract', findings);
  requireNullableRecord(contract, 'output_schema', 'contract', findings);
  requireNullableRecord(contract, 'estimate', 'contract', findings);
  requireNullableRecord(contract, 'delivery', 'contract', findings);

  const obligations = requireRecord(contract, 'receipt_obligations', 'contract', findings);
  if (obligations !== null) {
    const base = 'contract.receipt_obligations';
    requireNonEmptyString(obligations, 'receipt', base, findings);
    requireNonEmptyString(obligations, 'format', base, findings);
    requireStringArray(obligations, 'required_sections', base, findings, false);
    requireStringArray(obligations, 'status_values', base, findings, false);
    requireBoolean(obligations, 'require_commit', base, findings);
    requireBoolean(obligations, 'require_check_return', base, findings);
    const deliveryBase = requireField(obligations, 'delivery_base', base, findings);
    if (deliveryBase !== undefined && deliveryBase !== null && typeof deliveryBase !== 'string') {
      errorFinding(findings, 'INVALID_SHAPE', base + '.delivery_base', base + '.delivery_base must be a string or null');
    }
    requireStringArray(obligations, 'obligations', base, findings, true);
  }

  const authoring = requireRecord(contract, 'authoring', 'contract', findings);
  if (authoring !== null) requireHexDigest(authoring, 'content_sha256', 'contract.authoring', findings);
  requireRecord(contract, 'runtime', 'contract', findings);
  requireStringArray(contract, 'stopping_rules', 'contract', findings, true);
}

function validateIntegrity(contract: JsonRecord, findings: RoleViewFinding[]): void {
  const sources = contract.sources as JsonRecord;
  const integrity = sources.integrity as JsonRecord;
  const authoring = contract.authoring as JsonRecord;
  const base = 'contract.sources.integrity';
  if (integrity.algorithm !== 'sha256') {
    errorFinding(findings, 'AUTHORING_DIGEST_MISMATCH', base + '.algorithm', 'integrity algorithm must be sha256');
  }
  if (integrity.digest_function !== 'canonicalAuthoringTaskBookDigest') {
    errorFinding(findings, 'AUTHORING_DIGEST_MISMATCH', base + '.digest_function', 'integrity digest_function must be canonicalAuthoringTaskBookDigest');
  }
  const joint = integrity.joint_digest as string;
  const declared = integrity.declared_digest as string;
  const planning = integrity.planning_digest as string;
  const authoringDigest = authoring.content_sha256 as string;
  if (integrity.planning_only_authority !== false || integrity.legacy_planning_only_accepted !== false ||
    joint === planning || declared === planning || authoringDigest === planning) {
    errorFinding(findings, 'LEGACY_PLANNING_DIGEST', base, 'planning-only or legacy planning authority is not accepted; the joint authoring digest must be distinct from planning_digest');
  }
  if (joint !== declared || declared !== authoringDigest) {
    errorFinding(findings, 'AUTHORING_DIGEST_MISMATCH', base + '.joint_digest', 'joint_digest, declared_digest and authoring.content_sha256 must be identical');
  }
}

function roleGuidance(role: RoleViewRole): string {
  return ROLE_GUIDANCE[role] + '\n' + NON_AUTHORITATIVE_NOTE;
}

export function compileRoleView(contractRaw: string, role: string): RoleViewCompileResult {
  const findings: RoleViewFinding[] = [];
  const contractSha256 = typeof contractRaw === 'string' ? sha256Text(contractRaw) : null;
  const contractByteLength = typeof contractRaw === 'string' ? Buffer.byteLength(contractRaw, 'utf8') : null;
  const fail = (): RoleViewCompileResult => ({
    ok: false, role: typeof role === 'string' ? role : null, view: null, contractSha256, contractByteLength, viewSha256: null, findings,
  });
  if (!isRole(role)) {
    errorFinding(findings, 'INVALID_ROLE', 'role', 'role must be one of builder, auditor, reviewer, ops');
  }
  if (typeof contractRaw !== 'string' || contractRaw.length === 0) {
    errorFinding(findings, 'EMPTY_CONTRACT', 'contract', 'contract input must be a non-empty UTF-8 string');
    return fail();
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(contractRaw);
  } catch {
    errorFinding(findings, 'INVALID_CONTRACT_JSON', 'contract', 'contract input is not valid JSON');
    return fail();
  }
  if (!isRecord(parsed)) {
    errorFinding(findings, 'CONTRACT_NOT_OBJECT', 'contract', 'contract JSON root must be an object');
    return fail();
  }
  scanPlaceholders(parsed, 'contract', findings);
  const shapeFindings: RoleViewFinding[] = [];
  validateShape(parsed, shapeFindings);
  findings.push(...shapeFindings);
  if (shapeFindings.length === 0 && findings.every((finding) => finding.code === 'INVALID_ROLE')) {
    validateIntegrity(parsed, findings);
  }
  if (findings.length > 0) return fail();
  const typedRole = role as RoleViewRole;
  const viewObject = {
    schemaVersion: ROLE_VIEW_SCHEMA_VERSION,
    kind: ROLE_VIEW_KIND,
    role: typedRole,
    contractSha256: contractSha256 as string,
    contractByteLength: contractByteLength as number,
    roleGuidance: roleGuidance(typedRole),
    contract: parsed,
  };
  const view = JSON.stringify(viewObject, null, 2) + '\n';
  return {
    ok: true,
    role: typedRole,
    view,
    contractSha256: contractSha256 as string,
    contractByteLength: contractByteLength as number,
    viewSha256: sha256Text(view),
    findings: [],
  };
}

export function checkRoleView(contractRaw: string, role: string, viewRaw: string): RoleViewCheckResult {
  const compiled = compileRoleView(contractRaw, role);
  if (!compiled.ok || compiled.view === null) {
    return {
      ok: false,
      role: typeof role === 'string' ? role : null,
      contractSha256: compiled.contractSha256,
      viewSha256: typeof viewRaw === 'string' ? sha256Text(viewRaw) : null,
      expectedViewSha256: null,
      findings: compiled.findings,
    };
  }
  const suppliedSha = typeof viewRaw === 'string' ? sha256Text(viewRaw) : null;
  if (typeof viewRaw !== 'string' || viewRaw !== compiled.view) {
    return {
      ok: false,
      role: compiled.role,
      contractSha256: compiled.contractSha256,
      viewSha256: suppliedSha,
      expectedViewSha256: compiled.viewSha256,
      findings: [{
        severity: 'error',
        code: 'ROLE_VIEW_DRIFT',
        path: 'view',
        message: 'supplied view bytes do not equal the view freshly recompiled from the contract and role; supplied view hashes are never trusted',
      }],
    };
  }
  return {
    ok: true,
    role: compiled.role,
    contractSha256: compiled.contractSha256,
    viewSha256: suppliedSha,
    expectedViewSha256: compiled.viewSha256,
    findings: [],
  };
}
