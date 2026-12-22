import { createHash } from 'node:crypto';
import { AuthoringError, validateAuthoring } from './authoring.ts';
import { canonicalAuthoringTaskBookDigest, canonicalPlanningPackageDigest } from './authoring-source-evidence.ts';
import { parseBriefTaskPackage } from './brief.ts';
import { parseTaskPackageJson, validateTaskPackageRoleContract } from './task-package.ts';
import type { BriefTaskPackage } from './brief.ts';
import type { TaskPackageCommon, TaskRole } from './task-package.ts';

export interface ExecContractFinding {
  severity: 'error' | 'warning';
  code: string;
  field: string;
  message: string;
}

/** Read-only facts the CLI obtains by running local git in the runtime workdir. */
export interface ExecGitFacts {
  available: boolean;
  head: string | null;
  tree: string | null;
  branch: string | null;
  worktreeClean: boolean | null;
  sourceHeadResolves: boolean | null;
  sourceHeadTree: string | null;
  sourceHeadIsAncestorOfHead: boolean | null;
  baselineResolves: boolean | null;
  baselineIsAncestorOfHead: boolean | null;
  errors: string[];
}

export interface ExecContractInput {
  taskRaw: string;
  bookRaw: string;
  runtimeRaw: string;
  supplementRaw?: string;
  git: ExecGitFacts | null;
}

export interface ExecContractResult {
  ok: boolean;
  contract: string | null;
  contractSha256: string | null;
  coreSha256: string | null;
  coreByteLength: number | null;
  supplementSha256: string | null;
  expectedContractSha256?: string | null;
  findings: ExecContractFinding[];
}

type JsonRecord = Record<string, any>;

const GIT_OID = /^[0-9a-f]{40}$/u;
const SUPPLEMENT_BANNER = '人工补充（非冻结合同，不覆盖前文）';

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sha256Text(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function pushFinding(
  findings: ExecContractFinding[],
  severity: ExecContractFinding['severity'],
  code: string,
  field: string,
  message: string,
): void {
  if (findings.some((item) => item.code === code && item.field === field)) return;
  findings.push({ severity, code, field, message });
}

function errorFinding(findings: ExecContractFinding[], code: string, field: string, message: string): void {
  pushFinding(findings, 'error', code, field, message);
}

function failedResult(findings: ExecContractFinding[]): ExecContractResult {
  return {
    ok: false,
    contract: null,
    contractSha256: null,
    coreSha256: null,
    coreByteLength: null,
    supplementSha256: null,
    findings,
  };
}

function scanPlaceholders(text: string, field: string, findings: ExecContractFinding[]): void {
  for (const match of text.matchAll(/\{\{[^{}\r\n]*\}\}/gu)) {
    errorFinding(
      findings,
      'UNRESOLVED_PLACEHOLDER',
      field,
      'unresolved double-brace placeholder in ' + field + ': ' + match[0].slice(0, 120),
    );
  }
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'")))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

interface BookHeader {
  top: Map<string, string>;
  authoring: Map<string, string>;
  body: string;
  hasFrontMatter: boolean;
}

function readBookHeader(book: string): BookHeader {
  const lines = book.split('\n');
  const end = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  const top = new Map<string, string>();
  const authoring = new Map<string, string>();
  if (end < 2) return { top, authoring, body: book, hasFrontMatter: false };
  let current = '';
  for (const line of lines.slice(1, end)) {
    if (line.startsWith('  ')) {
      if (current !== 'authoring') continue;
      const separator = line.indexOf(':');
      if (separator <= 0) continue;
      authoring.set(line.slice(0, separator).trim(), stripQuotes(line.slice(separator + 1).trim()));
      continue;
    }
    if (line.trim() === '' || line.startsWith('#')) continue;
    const separator = line.indexOf(':');
    if (separator <= 0) continue;
    current = line.slice(0, separator).trim();
    top.set(current, stripQuotes(line.slice(separator + 1).trim()));
  }
  return { top, authoring, body: lines.slice(end + 1).join('\n'), hasFrontMatter: true };
}

function readBookDeclaredDigest(book: string): string | null {
  const lines = book.split('\n');
  const end = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  if (end < 2) return null;
  const matches = lines.slice(1, end).filter((line) => /^\s*['"]?content_sha256['"]?\s*:/u.test(line));
  if (matches.length !== 1) return null;
  const match = /^(?: {2})?content_sha256: ([a-f0-9]{64})$/u.exec(matches[0] ?? '');
  return match?.[1] ?? null;
}

function titleIdentityMatches(value: string, taskId: string): boolean {
  if (!value.includes(taskId)) return false;
  const tokens = value.match(/\bPF-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+\b/gu) ?? [];
  return tokens.every((token) => token === taskId);
}

function validateBookIdentity(book: string, rawTask: JsonRecord, findings: ExecContractFinding[]): void {
  const taskId = typeof rawTask.id === 'string' ? rawTask.id : '';
  if (taskId === '') return;
  const header = readBookHeader(book);
  if (!header.hasFrontMatter) {
    errorFinding(findings, 'BOOK_ID_MISMATCH', 'book.frontmatter', 'task book has no closed leading front matter for identity comparison');
    return;
  }
  const title = header.top.get('title');
  if (title === undefined || !titleIdentityMatches(title, taskId)) {
    errorFinding(findings, 'BOOK_ID_MISMATCH', 'book.frontmatter.title', 'book frontmatter title does not bind task id ' + taskId + ': ' + (title ?? '(missing)'));
  }
  const h1 = header.body.split('\n').find((line) => line.startsWith('# '));
  if (h1 === undefined || !titleIdentityMatches(h1.slice(2), taskId)) {
    errorFinding(findings, 'BOOK_ID_MISMATCH', 'book.title', 'book H1 title does not bind task id ' + taskId + ': ' + (h1 ?? '(missing)'));
  }
  const expectedPlan = String(rawTask.plan_version);
  const bookPlan = header.top.get('plan_version');
  if (bookPlan === undefined || bookPlan !== expectedPlan) {
    errorFinding(findings, 'BOOK_ID_MISMATCH', 'book.frontmatter.plan_version', 'book plan_version ' + (bookPlan ?? '(missing)') + ' does not equal task plan_version ' + expectedPlan);
  }
  const taskAuthoring = isRecord(rawTask.authoring) ? rawTask.authoring : {};
  const expectedRef = typeof taskAuthoring.output_ref === 'string' ? taskAuthoring.output_ref : '';
  const bookRef = header.authoring.get('output_ref') ?? header.top.get('output_ref');
  const refSegments = typeof bookRef === 'string' ? bookRef.split('/') : [];
  if (bookRef === undefined || bookRef !== expectedRef || refSegments.length !== 3 || refSegments[1] !== taskId || refSegments[2] !== 'v' + expectedPlan) {
    errorFinding(findings, 'BOOK_ID_MISMATCH', 'book.frontmatter.authoring.output_ref', 'book output_ref ' + (bookRef ?? '(missing)') + ' must equal the task output_ref ' + expectedRef + ' and bind ' + taskId + '/v' + expectedPlan);
  }
  const readings = Array.isArray(rawTask.required_reading) ? rawTask.required_reading : [];
  readings.forEach((item: unknown, index: number) => {
    if (!isRecord(item) || typeof item.path !== 'string') return;
    const path = item.path;
    const field = 'required_reading[' + index + '].path';
    const patterns = [
      /^docs\/engineering\/tasks\/任务书-(.+)\.md$/u,
      /^docs\/engineering\/tasks\/交付-(.+)\.md$/u,
      /^docs\/engineering\/tasks\/(.+)\.task\.json$/u,
      /^docs\/engineering\/evidence\/([^/]+)(?:\/|$)/u,
    ];
    for (const pattern of patterns) {
      const match = pattern.exec(path);
      if (match && match[1] !== taskId) {
        errorFinding(findings, 'BOOK_ID_MISMATCH', field, 'required_reading references another task identity ' + match[1] + ': ' + path);
        return;
      }
    }
    const tokens = path.match(/\bPF-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)+\b/gu) ?? [];
    if (tokens.some((token) => token !== taskId)) {
      errorFinding(findings, 'BOOK_ID_MISMATCH', field, 'required_reading references another task identity: ' + path);
    }
  });
}

function isAbsoluteWorkdir(value: unknown): value is string {
  if (typeof value !== 'string' || value.trim() === '' || value.includes('\0')) return false;
  return value.startsWith('/') || /^[A-Za-z]:[\\/]/u.test(value) || value.startsWith('\\\\');
}

function validateRuntime(
  rawRuntime: JsonRecord,
  rawTask: JsonRecord,
  git: ExecGitFacts | null,
  findings: ExecContractFinding[],
): void {
  const repo = isRecord(rawTask.repo) ? rawTask.repo : {};
  if (rawRuntime.schemaVersion !== 1) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.schemaVersion', 'runtime schemaVersion must be exactly 1');
  }
  if (rawRuntime.taskId !== rawTask.id) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.taskId', 'runtime taskId ' + String(rawRuntime.taskId) + ' does not equal task id ' + String(rawTask.id));
  }
  if (rawRuntime.planVersion !== rawTask.plan_version) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.planVersion', 'runtime planVersion ' + String(rawRuntime.planVersion) + ' does not equal task plan_version ' + String(rawTask.plan_version));
  }
  if (rawRuntime.role !== rawTask.role) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.role', 'runtime role ' + String(rawRuntime.role) + ' does not equal task role ' + String(rawTask.role));
  }
  if (typeof rawRuntime.dispatchId !== 'string' || rawRuntime.dispatchId.trim() === '') {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.dispatchId', 'runtime dispatchId must be an explicit non-empty string');
  }
  if (!isAbsoluteWorkdir(rawRuntime.workdir)) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.workdir', 'runtime workdir must be an explicit absolute path');
  }
  if (typeof rawRuntime.sourceHead !== 'string' || !GIT_OID.test(rawRuntime.sourceHead)) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.sourceHead', 'runtime sourceHead must be a full lowercase 40-hex object id');
  } else if (rawRuntime.sourceHead !== repo.head) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'runtime.sourceHead', 'runtime sourceHead ' + rawRuntime.sourceHead + ' does not equal task repo.head ' + String(repo.head));
  }
  if (typeof rawRuntime.sourceTree !== 'string' || !GIT_OID.test(rawRuntime.sourceTree)) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.sourceTree', 'runtime sourceTree must be a full lowercase 40-hex object id');
  } else if (rawRuntime.sourceTree !== repo.tree) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'runtime.sourceTree', 'runtime sourceTree ' + rawRuntime.sourceTree + ' does not equal task repo.tree ' + String(repo.tree));
  }
  if (typeof rawRuntime.baseline !== 'string' || rawRuntime.baseline.trim() === '') {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.baseline', 'runtime baseline must be an explicit resolvable commit id');
  } else if (!GIT_OID.test(rawRuntime.baseline)) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'runtime.baseline', 'runtime baseline is not a full lowercase 40-hex commit id');
  }
  if (!isRecord(rawRuntime.budget)) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.budget', 'runtime budget must be an explicit object with approvedMinutes, approvedExtensionMinutes and approvalRef');
  } else {
    const budget = rawRuntime.budget;
    if (typeof budget.approvedMinutes !== 'number' || !Number.isInteger(budget.approvedMinutes) || budget.approvedMinutes < 0) {
      errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.budget.approvedMinutes', 'runtime budget.approvedMinutes must be a non-negative integer recorded as a fact');
    }
    if (typeof budget.approvedExtensionMinutes !== 'number' || !Number.isInteger(budget.approvedExtensionMinutes) || budget.approvedExtensionMinutes < 0) {
      errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.budget.approvedExtensionMinutes', 'runtime budget.approvedExtensionMinutes must be a non-negative integer recorded as a fact');
    }
    if (typeof budget.approvalRef !== 'string' || budget.approvalRef.trim() === '') {
      errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime.budget.approvalRef', 'runtime budget.approvalRef must be a non-empty explicit approval reference');
    }
  }
  if (git === null || git.available !== true) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git', 'real git facts for the runtime workdir are unavailable; runtime cannot be verified');
    return;
  }
  if (typeof git.head !== 'string' || !GIT_OID.test(git.head)) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git.head', 'actual git HEAD could not be resolved to a commit id');
  }
  if (typeof git.tree !== 'string' || !GIT_OID.test(git.tree)) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git.tree', 'actual git HEAD tree could not be resolved to a tree id');
  }
  if (git.worktreeClean !== true) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git.worktreeClean', 'runtime workdir is not clean according to real git status');
  }
  if (git.sourceHeadResolves !== true) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git.sourceHeadResolves', 'runtime sourceHead does not resolve to a commit in the workdir repository');
  }
  if (git.sourceHeadTree !== repo.tree) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git.sourceHeadTree', 'resolved sourceHead tree ' + String(git.sourceHeadTree) + ' does not equal declared source tree ' + String(repo.tree));
  }
  if (git.sourceHeadIsAncestorOfHead !== true) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git.sourceHeadIsAncestorOfHead', 'sourceHead is not an ancestor of the actual git HEAD');
  }
  if (git.baselineResolves !== true) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git.baselineResolves', 'runtime baseline does not resolve to a commit in the workdir repository');
  }
  if (git.baselineIsAncestorOfHead !== true) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'git.baselineIsAncestorOfHead', 'runtime baseline is not an ancestor of the actual git HEAD');
  }
}

function buildRuntimeBlock(rawRuntime: JsonRecord, git: ExecGitFacts): JsonRecord {
  const budget = rawRuntime.budget as JsonRecord;
  return {
    schemaVersion: rawRuntime.schemaVersion,
    taskId: rawRuntime.taskId,
    planVersion: rawRuntime.planVersion,
    dispatchId: rawRuntime.dispatchId,
    role: rawRuntime.role,
    workdir: rawRuntime.workdir,
    sourceHead: rawRuntime.sourceHead,
    sourceTree: rawRuntime.sourceTree,
    baseline: rawRuntime.baseline,
    budget: {
      approvedMinutes: budget.approvedMinutes,
      approvedExtensionMinutes: budget.approvedExtensionMinutes,
      approvalRef: budget.approvalRef,
    },
    budget_is_recorded_fact_only: true,
    budget_grants_permission: false,
    actual: {
      head: git.head,
      tree: git.tree,
      branch: git.branch,
      clean: git.worktreeClean,
    },
    checks: {
      sourceHeadResolves: git.sourceHeadResolves,
      sourceHeadTree: git.sourceHeadTree,
      sourceHeadTreeEqualsDeclaredSourceTree: git.sourceHeadTree === rawRuntime.sourceTree,
      sourceHeadIsAncestorOfActualHead: git.sourceHeadIsAncestorOfHead,
      baselineResolves: git.baselineResolves,
      baselineIsAncestorOfActualHead: git.baselineIsAncestorOfHead,
    },
  };
}

function renderSupplement(supplementRaw: string, supplementSha256: string): string {
  const rule = '='.repeat(78);
  return [
    '',
    rule,
    SUPPLEMENT_BANNER,
    'supplementSha256: ' + supplementSha256,
    '本附录独立于冻结合同，仅作补充；不得覆盖、删除或修改前文任何条件。',
    rule,
    supplementRaw,
  ].join('\n');
}

/**
 * Pure compilation from the two frozen source bytes, explicit runtime JSON and
 * caller-supplied read-only git facts. No file system, clock, randomness or
 * environment access happens in this module.
 */
export function compileExecContract(input: ExecContractInput): ExecContractResult {
  const findings: ExecContractFinding[] = [];
  scanPlaceholders(input.taskRaw, 'task', findings);
  scanPlaceholders(input.bookRaw, 'book', findings);

  let rawTask: JsonRecord | null = null;
  try {
    const parsed: unknown = JSON.parse(input.taskRaw);
    if (isRecord(parsed)) rawTask = parsed;
    else errorFinding(findings, 'TASK_SCHEMA_INVALID', 'task', 'task package JSON must be an object');
  } catch (error) {
    errorFinding(findings, 'TASK_SCHEMA_INVALID', 'task', 'task package is not valid JSON: ' + (error instanceof Error ? error.message : String(error)));
  }
  if (rawTask === null) return failedResult(findings);

  let common: TaskPackageCommon | null = null;
  let brief: BriefTaskPackage | null = null;
  try {
    common = parseTaskPackageJson(input.taskRaw).task;
    brief = parseBriefTaskPackage(input.taskRaw).task;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('authoring.output_ref')) {
      errorFinding(findings, 'BOOK_ID_MISMATCH', 'task.authoring.output_ref', message);
    } else if (message.includes('authoring.')) {
      errorFinding(findings, 'AUTHORING_BINDING_INVALID', 'task.authoring', message);
    } else {
      errorFinding(findings, 'TASK_SCHEMA_INVALID', 'task', message);
    }
    return failedResult(findings);
  }
  if (common === null || brief === null) return failedResult(findings);

  const taskAuthoring = isRecord(rawTask.authoring) ? rawTask.authoring : null;
  if (taskAuthoring === null) {
    errorFinding(findings, 'AUTHORING_BINDING_INVALID', 'task.authoring', 'task package must declare authoring for the joint task-book digest');
  } else {
    try {
      validateAuthoring(taskAuthoring, {
        id: typeof rawTask.id === 'string' ? rawTask.id : '',
        planVersion: typeof rawTask.plan_version === 'number' ? rawTask.plan_version : undefined,
        requireDeclaration: true,
      });
    } catch (error) {
      if (error instanceof AuthoringError) {
        if (error.field === 'authoring.output_ref') errorFinding(findings, 'BOOK_ID_MISMATCH', 'task.authoring.output_ref', error.message);
        else errorFinding(findings, 'AUTHORING_BINDING_INVALID', 'task.authoring', error.message);
      } else {
        errorFinding(findings, 'AUTHORING_BINDING_INVALID', 'task.authoring', error instanceof Error ? error.message : String(error));
      }
    }
  }

  let jointDigest: string | null = null;
  let planningDigest: string | null = null;
  try {
    jointDigest = canonicalAuthoringTaskBookDigest(input.taskRaw, input.bookRaw);
  } catch (error) {
    errorFinding(findings, 'AUTHORING_DIGEST_MISMATCH', 'sources.joint_digest', 'cannot compute the canonical joint task-book digest: ' + (error instanceof Error ? error.message : String(error)));
  }
  try {
    planningDigest = canonicalPlanningPackageDigest(input.taskRaw);
  } catch (error) {
    errorFinding(findings, 'AUTHORING_DIGEST_MISMATCH', 'sources.planning_digest', 'cannot compute the canonical planning digest: ' + (error instanceof Error ? error.message : String(error)));
  }
  const declaredTaskDigest = taskAuthoring !== null && typeof taskAuthoring.content_sha256 === 'string' ? taskAuthoring.content_sha256 : null;
  const declaredBookDigest = readBookDeclaredDigest(input.bookRaw);
  if (jointDigest !== null) {
    if (declaredTaskDigest !== jointDigest) {
      errorFinding(findings, 'AUTHORING_DIGEST_MISMATCH', 'task.authoring.content_sha256', 'task authoring.content_sha256 does not match canonicalAuthoringTaskBookDigest for the frozen task and book bytes');
    }
    if (declaredBookDigest !== jointDigest) {
      errorFinding(findings, 'AUTHORING_DIGEST_MISMATCH', 'book.authoring.content_sha256', 'task-book frontmatter authoring.content_sha256 does not match canonicalAuthoringTaskBookDigest');
    }
    if (declaredTaskDigest !== jointDigest || declaredBookDigest !== jointDigest) {
      if ((planningDigest !== null && declaredTaskDigest === planningDigest) || (planningDigest !== null && declaredBookDigest === planningDigest)) {
        pushFinding(
          findings,
          'warning',
          'LEGACY_PLANNING_DIGEST',
          'sources.integrity',
          'declared digest matches canonicalPlanningPackageDigest only; legacy planning-only scope is not joint authority and is rejected',
        );
      }
    }
  }

  validateBookIdentity(input.bookRaw, rawTask, findings);

  const roleIssues = validateTaskPackageRoleContract(rawTask, common, brief.role as TaskRole);
  for (const issue of roleIssues) {
    const code = issue.code === 'PLACEHOLDER_NOT_ALLOWED' ? 'UNRESOLVED_PLACEHOLDER' : 'ROLE_PATH_MISMATCH';
    errorFinding(findings, code, issue.field, issue.message);
  }

  let rawRuntime: JsonRecord | null = null;
  try {
    const parsed: unknown = JSON.parse(input.runtimeRaw);
    if (isRecord(parsed)) rawRuntime = parsed;
    else errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime', 'runtime JSON must be an object');
  } catch (error) {
    errorFinding(findings, 'RUNTIME_IDENTITY_MISMATCH', 'runtime', 'runtime JSON is invalid: ' + (error instanceof Error ? error.message : String(error)));
  }
  if (rawRuntime !== null) validateRuntime(rawRuntime, rawTask, input.git, findings);

  if (findings.some((item) => item.severity === 'error')) return failedResult(findings);
  if (jointDigest === null || planningDigest === null || rawRuntime === null || input.git === null) {
    errorFinding(findings, 'RUNTIME_DRIFT', 'contract', 'compiled state is incomplete after validation');
    return failedResult(findings);
  }

  const outputSchema = isRecord(rawTask.output_schema) ? rawTask.output_schema : {};
  const delivery = isRecord(rawTask.delivery) ? rawTask.delivery : {};
  const sections: string[] = Array.isArray(outputSchema.sections) ? outputSchema.sections : [];
  const statusValues: string[] = Array.isArray(outputSchema.status_values) ? outputSchema.status_values : [];
  const taskBlock = {
    id: rawTask.id,
    title: rawTask.title,
    plan_version: rawTask.plan_version,
    preparation_status: rawTask.preparation_status,
    role: rawTask.role,
    owner: rawTask.owner,
    reviewer: rawTask.reviewer,
    risk: rawTask.risk,
    review_level: rawTask.review_level,
    read_only: rawTask.read_only,
    repo: rawTask.repo,
    planning_source: rawTask.planning_source,
    objective: rawTask.objective,
    dependencies: rawTask.dependencies,
    depends_on_steps: rawTask.depends_on_steps,
    required_reading: rawTask.required_reading,
  };
  const receiptObligations = {
    receipt: outputSchema.receipt,
    format: outputSchema.format,
    required_sections: sections,
    status_values: statusValues,
    require_commit: delivery.requireCommit === true,
    require_check_return: delivery.checkReturn === true,
    delivery_base: delivery.base,
    obligations: [
      'Write the delivery receipt to ' + String(outputSchema.receipt) + ' with exactly these required sections in declared order: ' + sections.join(', ') + '.',
      'Receipt frontmatter must contain six non-empty fields: title, doc_type, status, owner, last_verified, verified_against (the full tested commit OID).',
      'Use only the declared status values: ' + statusValues.join(', ') + '.',
      'Under 变更文件 list every changed repository-relative path once per line in backticks; every path must be inside allowed_paths.',
      'Under 逐条判据结论 cover every criterion ID and state its observable verdict and evidence; never omit or summarize away a criterion.',
      'Under 验证证据 include real commands, exit codes, key outputs and a genuine red-before-green pair; never claim independent review or gate outcomes.',
      'Run check-return against the fixed delivery base before handoff; requireCommit=true means local commits only and no push.',
      'Do not run gate, do not push, and do not edit the frozen task package, task book, authoring digest or runtime facts to force success.',
      'Record experience adoption/rejection, six-field new findings and every decision needed from lead in the receipt.',
      'Any supplement is an appendix only: it cannot remove, relax or override a condition in the complete frozen core contract.',
    ],
  };
  const stoppingRules = [
    'Stop and report whenever any validation finding has severity error; never emit an authoritative contract over a failed preflight.',
    'Write only inside allowed_paths; forbidden_paths are read-only and must never be touched.',
    'Do not run gate, review, push, merge or rebase, and do not widen task scope; sign-off and independent audit belong to lead.',
    'Do not call networks or real models, read credentials, install dependencies, or infer any budget from the environment.',
    'Never edit the frozen task package, task book, authoring digest or runtime facts to make a check pass.',
    'On runtime drift, wrong role or path conflict, stop and report to lead instead of fabricating runtime or identity values.',
    'A human supplement is an appendix only and cannot delete, override or weaken any part of the frozen core contract.',
    'If required runtime, authoring or git facts cannot be verified, leave the state unresolved and reject with a finding rather than guessing.',
  ];
  const contract: JsonRecord = {
    schemaVersion: 1,
    contractKind: 'project-flow-exec-contract',
    task: taskBlock,
    sources: {
      task: {
        sha256: sha256Text(input.taskRaw),
        byteLength: Buffer.byteLength(input.taskRaw, 'utf8'),
        scope: 'complete raw task-package JSON bytes; no summarization',
      },
      book: {
        sha256: sha256Text(input.bookRaw),
        byteLength: Buffer.byteLength(input.bookRaw, 'utf8'),
        scope: 'complete raw task-book Markdown bytes including frontmatter',
      },
      integrity: {
        algorithm: 'sha256',
        digest_function: 'canonicalAuthoringTaskBookDigest',
        joint_digest: jointDigest,
        declared_digest: declaredTaskDigest,
        planning_digest: planningDigest,
        planning_only_authority: false,
        legacy_planning_only_accepted: false,
        scope: 'joint authority over task package and task book; planning-only digest is never authority',
      },
    },
    criteria: rawTask.criteria,
    allowed_paths: rawTask.allowed_paths ?? [],
    forbidden_paths: rawTask.forbidden_paths ?? [],
    non_goals: rawTask.non_goals ?? [],
    red_lines: rawTask.red_lines ?? [],
    self_check: rawTask.self_check ?? [],
    experience: rawTask.experience ?? null,
    doc_impact: rawTask.doc_impact ?? null,
    output_schema: rawTask.output_schema ?? null,
    estimate: rawTask.estimate ?? null,
    delivery: rawTask.delivery ?? null,
    receipt_obligations: receiptObligations,
    authoring: rawTask.authoring,
    runtime: buildRuntimeBlock(rawRuntime, input.git),
    stopping_rules: stoppingRules,
  };
  const coreText = JSON.stringify(contract, null, 2) + '\n';
  const coreSha256 = sha256Text(coreText);
  const coreByteLength = Buffer.byteLength(coreText, 'utf8');
  let supplementSha256: string | null = null;
  let contractText = coreText;
  if (input.supplementRaw !== undefined) {
    supplementSha256 = sha256Text(input.supplementRaw);
    contractText += renderSupplement(input.supplementRaw, supplementSha256);
  }
  return {
    ok: true,
    contract: contractText,
    contractSha256: sha256Text(contractText),
    coreSha256,
    coreByteLength,
    supplementSha256,
    findings,
  };
}

/**
 * Recompile from the original sources and compare the complete supplied bytes.
 * The supplied contract's own claims are never trusted as evidence of identity.
 */
export function checkExecContract(input: ExecContractInput, suppliedContract: string): ExecContractResult {
  const compiled = compileExecContract(input);
  if (!compiled.ok || compiled.contract === null) return compiled;
  const expected = compiled.contract;
  if (suppliedContract === expected) return compiled;
  return {
    ok: false,
    contract: null,
    contractSha256: sha256Text(suppliedContract),
    coreSha256: compiled.coreSha256,
    coreByteLength: compiled.coreByteLength,
    supplementSha256: compiled.supplementSha256,
    expectedContractSha256: compiled.contractSha256,
    findings: [{
      severity: 'error',
      code: 'CONTRACT_DRIFT',
      field: 'contract',
      message: 'supplied contract bytes do not equal the contract freshly recompiled from task, book, runtime and supplement inputs',
    }],
  };
}
