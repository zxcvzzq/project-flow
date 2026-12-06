/**
 * `dispatch` command layer: compose the task package, task brief and executor
 * playbook into one prompt that can be handed directly to an external executor
 * (codex / mimo / antigravity / a human).
 *
 * Read-only: it does not dispatch, start processes, write git or write a
 * receipt. The only write is `--out`.
 * The CLI maps exit codes: 0 on success; task package / playbook / output file
 * problems throw DispatchInputError -> 2.
 */

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BriefInputError, generateBrief } from './brief.ts';
import { BriefPackageError, parseBriefTaskPackage, renderBrief } from '../core/brief.ts';
import type { BriefRoleCard, BriefTaskPackage } from '../core/brief.ts';
import { assertAuthoringDeclaration, AuthoringError } from '../core/authoring.ts';
import { loadFlowConfig } from '../core/config.ts';
import { ContractSealError, verifyContractSeal } from '../core/contract-seal.ts';
import { hasExperienceRecord } from '../core/experience.ts';
import { findUnsupportedPathDeclarations, unsupportedPathDeclarationsMessage } from '../core/glob.ts';
import { parseTaskPackageJson, TaskPackageError } from '../core/task-package.ts';
import type { TaskPackageCommon, TaskPackageParseResult } from '../core/task-package.ts';

export class DispatchInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'DispatchInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface DispatchOptions {
  /** `--task` task package JSON. */
  taskPath: string;
  /** `--role-card`; passed through to brief. */
  roleCardPath?: string;
  /** `--out`; write the prompt to a file when given, otherwise only return it. */
  outPath?: string;
  /** `--force`: allow overwriting an existing `--out`. */
  force: boolean;
  /** `--executor`: executor name label used only in the prompt header; no capability check. */
  executor?: string;
  /** Root for resolving relative paths; the CLI passes the current directory. */
  cwd: string;
  /** For run, validate against the repository where the executor will start. */
  executionDir?: string;
}

export interface DispatchResult {
  prompt: string;
  /** Non-fatal brief warnings plus dispatch warnings; the CLI writes them to stderr. */
  warnings: string[];
  taskId: string;
  role: BriefTaskPackage['role'];
  /** Task package review.reviewer; absent when not declared. */
  reviewer?: string;
  /** Receipt path; every role writes under tasks, and the role only changes prompt boundaries and permissions. */
  receiptPath: string;
  executor: string;
  /** Present only after a successful `--out` write; absolute path. */
  outPath?: string;
  /** run consumes the same approved package snapshot used to render a sealed prompt. */
  verifiedTask?: TaskPackageCommon;
}

/** Role playbooks ship with the repository (package.json files includes skills). */
const BUILDER_SKILL_PATH = fileURLToPath(
  new URL('../../skills/project-flow-builder/SKILL.md', import.meta.url),
);
const AUDITOR_SKILL_PATH = fileURLToPath(
  new URL('../../skills/project-flow-auditor/SKILL.md', import.meta.url),
);

const RECEIPT_DIR = 'docs/engineering/tasks';
const DEFAULT_EXECUTOR = 'external-executor';
const FRONT_MATTER_FIELDS = [
  'title',
  'doc_type',
  'status',
  'owner',
  'last_verified',
  'verified_against',
] as const;

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

/** Strip SKILL.md YAML front matter: it is for the skill loader and is noise for an executor. */
function stripFrontMatter(text: string): string {
  if (!text.startsWith('---\n')) return text;
  const end = text.indexOf('\n---\n', 4);
  if (end === -1) return text;
  return text.slice(end + 5).replace(/^\n+/, '');
}

function readSkill(skillPath: string, label: string): string {
  let stats;
  try {
    stats = statSync(skillPath);
  } catch {
    throw new DispatchInputError(
      `Cannot find ${label}.`,
      'Make sure the project-flow repository is complete; the file ships in the npm package (package.json files includes skills).',
      skillPath,
    );
  }
  if (!stats.isFile()) {
    throw new DispatchInputError(
      `${label} path is not a regular file.`,
      'Make sure the playbook files under skills were not replaced by directories.',
      skillPath,
    );
  }
  try {
    return stripFrontMatter(readFileSync(skillPath, 'utf8')).trimEnd();
  } catch {
    throw new DispatchInputError(
      `Cannot read ${label}.`,
      'Make sure the file is readable, then retry.',
      skillPath,
    );
  }
}

/** Auditor roles read the auditor playbook; builder/ops read the builder playbook. The two must not impersonate each other. */
function readRoleSkill(role: BriefTaskPackage['role']): string {
  return isReviewRole(role)
    ? readSkill(AUDITOR_SKILL_PATH, 'auditor playbook skills/project-flow-auditor/SKILL.md')
    : readSkill(BUILDER_SKILL_PATH, 'builder playbook skills/project-flow-builder/SKILL.md');
}

function readTaskText(cwd: string, taskPath: string): string {
  const absolute = resolveFrom(cwd, taskPath);
  try {
    return readFileSync(absolute, 'utf8');
  } catch {
    throw new DispatchInputError(
      'Task package is missing or unreadable.',
      'Point --task at an existing task package JSON; check the path spelling.',
      taskPath,
    );
  }
}

function listOrNone(items: readonly string[] | undefined, empty = 'not declared'): string {
  if (items === undefined || items.length === 0) return empty;
  return items.map((item) => `  - \`${item}\``).join('\n');
}

function executorLabel(executor: string | undefined): string {
  const label = (executor ?? '').trim();
  return label === '' ? DEFAULT_EXECUTOR : label;
}

function isReviewRole(role: BriefTaskPackage['role']): boolean {
  return role === 'auditor' || role === 'reviewer';
}

/**
 * Receipt paths are always docs/engineering/tasks/交付-<task-id>.md.
 * The role only changes prompt boundaries and permissions, not the receipt
 * location: check-return / review / auto / handoff all read receipts from this
 * one path, so an auditor cannot write to the review directory and break the
 * chain. The role parameter stays for caller compatibility; callers must pass
 * the same path to `check-return --receipt`.
 */
export function receiptPathFor(taskId: string, role?: BriefTaskPackage['role']): string {
  void role;
  return `${RECEIPT_DIR}/交付-${taskId}.md`;
}

function writeOutput(
  cwd: string,
  outPath: string,
  text: string,
  force: boolean,
): string {
  const absolute = resolveFrom(cwd, outPath);
  if (existsSync(absolute)) {
    let isDir = false;
    try {
      isDir = statSync(absolute).isDirectory();
    } catch {
      throw new DispatchInputError('Cannot inspect the output path.', 'Make sure --out and its parent directory are readable, then retry.', outPath);
    }
    if (isDir) {
      throw new DispatchInputError('Output path is a directory, not a file.', 'Point --out at a file path (including the file name).', outPath);
    }
    if (!force) {
      throw new DispatchInputError(
        'Output file already exists.',
        'Add --force to overwrite, or choose another --out path.',
        outPath,
      );
    }
  }
  const parent = dirname(absolute);
  try {
    if (!statSync(parent).isDirectory()) throw new Error('not a directory');
  } catch {
    throw new DispatchInputError('Output directory does not exist.', 'Create the output directory first, or choose another --out path.', parent);
  }
  try {
    writeFileSync(absolute, text, { encoding: 'utf8', flag: force ? 'w' : 'wx' });
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') {
      throw new DispatchInputError('Output file already exists.', 'Add --force to overwrite, or choose another --out path.', outPath);
    }
    throw new DispatchInputError(
      `Cannot write the output file${code === undefined ? '' : ` (${code})`}.`,
      'Make sure the output path is writable, then retry; no existing file was modified.',
      outPath,
    );
  }
  return absolute;
}

function criteriaIds(task: BriefTaskPackage): string[] {
  return task.criteria.map((criterion) => criterion.id);
}

/** Auditor boundaries come before the role playbook: read-only and the three-way conclusion must not be diluted later. */
function renderRoleBoundary(task: BriefTaskPackage): string[] {
  if (!isReviewRole(task.role)) return [];
  return [
    '## 0. Role boundary (takes precedence over the role playbook)',
    '',
    `- Your role is ${task.role}: an independent auditor, not an implementer.`,
    '- This task is read-only: do not modify any repository file. Run tests when needed; do not change tests to fit your conclusion.',
    '- If the role playbook conflicts with this section, this section wins.',
    '- The conclusion must be exactly one of ACCEPTED / CHANGES_REQUESTED / BLOCKED, with reproducible evidence.',
    '- The receipt still goes to docs/engineering/tasks/交付-<task-id>.md; do not write it under the review directory.',
    '- Your final message must start with the receipt front matter (---); do not print commentary before it, and use doc_type: delivery_receipt rather than copying the task book front matter.',
    '- Do not write gate conclusions for the main session or edit the task package; record problems under the receipt sections "未验证" and "需要人工复核".',
    '',
  ];
}

function renderPrompt(
  task: BriefTaskPackage,
  briefMarkdown: string,
  skill: string,
  executor: string,
  taskPath: string,
): string {
  const allowed = task.access?.allowedPaths;
  const forbidden = task.access?.forbiddenPaths;
  const readOnly = task.access?.readOnly === true || isReviewRole(task.role);
  const receipt = receiptPathFor(task.id, task.role);
  const title = task.title ?? task.id;

  return [
    `# Dispatch: ${title}`,
    '',
    `- Executor: ${executor}`,
    `- Task ID: ${task.id}`,
    `- Task package: ${taskPath}`,
    `- Receipt path: ${receipt}`,
    `- Role: ${task.role}`,
    '',
    ...renderRoleBoundary(task),
    '## 1. Role playbook (read first, follow every item)',
    '',
    skill,
    '',
    '## 2. Task brief (generated by flow brief; follow it verbatim)',
    '',
    briefMarkdown.trimEnd(),
    '',
    '## 3. Pre-delivery hard checks',
    '',
    `1. Write the receipt \`${receipt}\`; the front matter must contain all six fields: ${FRONT_MATTER_FIELDS.join(' / ')}.`,
    `2. Cover every criterion ID explicitly in the body: ${criteriaIds(task).join(', ') || 'none'}.`,
    '3. `## 变更文件` lists one backticked repository-relative path per line; every path must be inside the allowed paths below.',
    '4. `## 未验证` must exist; when it has real unverified items, `status` must not be DONE / ACCEPTED / MERGED.',
    '5. `## 经验系统交付检查` must exist and be non-empty; write "无新增" when nothing is new.',
    '6. Write one section each for `## 自决记录` and `## 需要人工复核`; write "无" when there is nothing to report.',
    `7. Self-check: \`flow check-return --task ${taskPath} --receipt ${receipt} --base <batch-baseline>\`; fix your own failures, do not change criteria.`,
    '8. The receipt must start with `---` on its first line and use `doc_type: delivery_receipt`; do not copy the task book front matter (`doc_type: task`) or print commentary before it.',
    '9. For a read-only audit, `## 变更文件` must list the receipt path itself as the only changed file; do not write "无".',
    '10. `## 验证证据` must contain a real red-before-green pair: a check that first fails with exit 1, then the same or corrected check passes with exit 0; include both outputs.',
    '',
    '## 4. Boundaries',
    '',
    readOnly ? '- This task is read-only: do not modify any repository file.' : '- Change only the allowed paths; never touch the forbidden paths.',
    '- Allowed paths:',
    listOrNone(allowed),
    '- Forbidden paths:',
    listOrNone(forbidden, 'none'),
    '- Do not run `git push`; do not run `gate`; do not edit the task package, criteria or `allowed_paths`.',
    '- Leave evidence when something fails: record the command and output under `## 未验证`; do not close out by editing docs or filing a TODO.',
    '',
    '## 5. Closing',
    '',
    isReviewRole(task.role)
      ? 'Output the complete receipt (front matter and all sections) as your final message, starting with --- on the first line; do not reply with a summary only. If the executor captures the last message with an option such as -o, the saved file must contain the receipt body.'
      : 'Reply with three sentences only: the receipt path, which files changed, and what remains unverified.',
    '',
  ].join('\n');
}

/**
 * Read the task package -> generate the brief -> combine the role playbook and
 * hard checks -> write `--out` when requested.
 *
 * A bad task package, a missing playbook or an existing `--out` throws
 * DispatchInputError (exit 2); other errors fall through to the CLI.
 */
export function buildDispatchPrompt(options: DispatchOptions): DispatchResult {
  const executor = executorLabel(options.executor);
  const taskAbsolute = resolveFrom(options.cwd, options.taskPath);
  let snapshot: { bytes: Buffer; text: string; parsed: TaskPackageParseResult } | undefined;
  try {
    if (statSync(taskAbsolute).isFile()) {
      const bytes = readFileSync(taskAbsolute);
      const text = bytes.toString('utf8');
      const parsed = parseTaskPackageJson(text);
      if (parsed.task.dispatchContract !== undefined) snapshot = { bytes, text, parsed };
    }
  } catch {
    // generateBrief below retains the legacy task input diagnostics.
  }

  let brief;
  if (snapshot === undefined) {
    try {
      brief = generateBrief({
        taskPath: options.taskPath,
        ...(options.roleCardPath !== undefined ? { roleCardPath: options.roleCardPath } : {}),
        force: false,
        cwd: options.cwd,
      });
    } catch (error) {
      if (error instanceof BriefInputError) {
        throw new DispatchInputError(error.message, error.hint, error.path);
      }
      throw error;
    }
  }

  let task: BriefTaskPackage;
  try {
    const taskText = snapshot?.text ?? readTaskText(options.cwd, options.taskPath);
    // If the file changed into a sealed package during the legacy brief read, never
    // emit that brief as an approved dispatch. Retry from a fresh snapshot.
    if (snapshot === undefined && parseTaskPackageJson(taskText).task.dispatchContract !== undefined) {
      throw new DispatchInputError('Task package changed during dispatch.', 'Retry with the committed task package.', options.taskPath);
    }
    task = parseBriefTaskPackage(taskText).task;
  } catch (error) {
    if (error instanceof BriefPackageError || error instanceof TaskPackageError) {
      throw new DispatchInputError(
        `Invalid task package: ${error.message}`,
        'Fix the --task file to the flat top-level task package model: id, role, objective and criteria are required.',
        options.taskPath,
      );
    }
    throw error;
  }

  // PF-AUTHOR-01A: validate the same parsed snapshot before the path preflight, seal check,
  // brief render, prompt composition or `--out`. PF-AUTHOR-01B will flip requireDeclaration.
  try {
    assertAuthoringDeclaration(task.authoring, {
      id: task.id,
      planVersion: task.planVersion,
      requireDeclaration: false,
    });
  } catch (error) {
    if (error instanceof AuthoringError) {
      throw new DispatchInputError(
        `Invalid task package: ${error.message}`,
        'Fix the authoring declaration: seat must be "Astra" or equal waiver.substitute, output_ref must be <session>/<task id>/v<plan_version>, and content_sha256 must be 64 lowercase hexadecimal characters. No dispatch prompt was produced and no --out file was written.',
        options.taskPath,
      );
    }
    throw error;
  }

  // PF-EFF-06 C1: the task package must use only declarations `src/core/glob.ts`
  // supports. Reject before the prompt is composed or `--out` written (and before
  // `flow run`, which routes through this function, reaches any git or executor
  // call), naming every offending declaration verbatim.
  const unsupported = [
    ...findUnsupportedPathDeclarations(task.access?.allowedPaths ?? []).map((declaration) => ({ where: 'allowed_paths', declaration })),
    ...findUnsupportedPathDeclarations(task.access?.forbiddenPaths ?? []).map((declaration) => ({ where: 'forbidden_paths', declaration })),
  ];
  if (unsupported.length > 0) {
    throw new DispatchInputError(
      unsupportedPathDeclarationsMessage(unsupported),
      'Fix the task package to declare exact paths, `<dir>/**`, `<dir>/*` or a trailing `*` only; no dispatch prompt was produced.',
      options.taskPath,
    );
  }

  const verifiedTask = snapshot?.parsed.task;
  if (snapshot !== undefined && verifiedTask?.dispatchContract !== undefined) {
    try {
      verifyContractSeal({
        cwd: options.executionDir ?? options.cwd,
        taskPath: taskAbsolute,
        taskBytes: snapshot.bytes,
        task: { ...verifiedTask, dispatchContract: verifiedTask.dispatchContract },
        raw: snapshot.parsed.raw,
      });
    } catch (error) {
      if (error instanceof ContractSealError) {
        throw new DispatchInputError(
          error.message,
          'Use the committed task package and its matching approved external seal. For contract changes, raise plan_version and obtain a fresh approval and seal before retrying.',
          error.path,
        );
      }
      throw error;
    }
  }

  // For a sealed task render the checked snapshot, without asking brief to reread
  // the package path. Keep the legacy brief path and its diagnostics intact.
  const preparedBrief = brief ?? renderSealedBrief(task, options, snapshot?.parsed.warnings ?? []);
  const skill = readRoleSkill(task.role);
  const prompt = renderPrompt(task, preparedBrief.markdown, skill, executor, options.taskPath);

  const warnings = [...preparedBrief.warnings];
  if (task.access?.readOnly !== true && (task.access?.allowedPaths?.length ?? 0) === 0) {
    warnings.push('Warning: the task package has no allowed_paths; the dispatch prompt says "not declared", so the executor may change files outside the intended scope.');
  }

  const reviewer = task.review?.reviewer;
  const result: DispatchResult = {
    prompt,
    warnings,
    taskId: task.id,
    role: task.role,
    receiptPath: receiptPathFor(task.id, task.role),
    executor,
    ...(reviewer !== undefined ? { reviewer } : {}),
    ...(verifiedTask !== undefined ? { verifiedTask } : {}),
  };
  if (options.outPath !== undefined) {
    result.outPath = writeOutput(options.cwd, options.outPath, prompt, options.force);
  }
  return result;
}

function renderSealedBrief(task: BriefTaskPackage, options: DispatchOptions, taskWarnings: string[]) {
  const warnings = [...taskWarnings];
  let card: BriefRoleCard | undefined;
  try {
    const path = options.roleCardPath ?? join(
      resolveFrom(options.cwd, loadFlowConfig(options.cwd).kit.path),
      '08-角色卡',
      `${task.role}.md`,
    );
    const absolute = resolveFrom(options.cwd, path);
    if (!statSync(absolute).isFile()) throw new Error('Role card must be a regular file.');
    card = { path, content: readFileSync(absolute, 'utf8') };
  } catch (error) {
    if (options.roleCardPath !== undefined) {
      throw new DispatchInputError('Cannot read role card.', 'Point --role-card at a readable regular file.', options.roleCardPath);
    }
    warnings.push(`Warning: no role card (${error instanceof Error ? error.message : String(error)}); the task book was generated without one.`);
  }

  if (!hasExperienceRecord(task.experience)) warnings.push('Warning: task package has no experience record.');
  if (task.docImpact === undefined) warnings.push('Warning: task package has no doc_impact.');
  return { markdown: renderBrief(task, card), warnings };
}
