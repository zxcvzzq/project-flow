/**
 * `audit` 命令层：生成 187 条审计计划、按维度出任务书、校验证据、复用 score。
 *
 * 只做 IO 与编排；判断与取证仍由人/模型完成。证据 JSON 与 score 的格式一致。
 */

import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { CHECKLIST_RELATIVE_PATH, parseChecklist, type Checklist } from '../core/checklist.ts';
import { STANDARD_RELATIVE_PATH, parseStandard, type QualityStandard } from '../core/standard.ts';
import { loadFlowConfig } from '../core/config.ts';
import { score, type ScoreResult } from './score.ts';
import {
  buildAuditPlan,
  buildEvidenceSkeleton,
  flattenAuditItems,
  parseAuditItems,
  renderAuditBrief,
  renderAuditCheck,
  validateAuditEvidence,
  type AuditDimension,
  type AuditPlan,
  type AuditValidation,
} from '../core/audit.ts';

export const AUDIT_DIR_RELATIVE = 'docs/engineering/audit';
export const AUDIT_PLAN_FILE = 'plan.json';
export const AUDIT_EVIDENCE_FILE = 'evidence.json';

export class AuditInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'AuditInputError';
    this.hint = hint;
    this.path = path;
  }
}

export interface AuditInitOptions {
  cwd: string;
  dir?: string;
  scope?: string;
  force: boolean;
}

export interface AuditInitResult {
  plan: AuditPlan;
  planPath: string;
  evidencePath: string;
}

export interface AuditBriefOptions {
  cwd: string;
  dir?: string;
  dimension: string;
  outPath?: string;
  force: boolean;
}

export interface AuditBriefResult {
  dimension: string;
  markdown: string;
  outPath?: string;
}

export interface AuditCheckResult {
  validation: AuditValidation;
  planPath: string;
  evidencePath: string;
  strict: boolean;
}

export interface AuditScoreResult {
  score: ScoreResult;
  validation: AuditValidation;
  evidencePath: string;
}

function resolveDir(cwd: string, dir: string | undefined): string {
  const absolute = resolve(cwd, dir ?? '.');
  let stats;
  try {
    stats = statSync(absolute);
  } catch {
    throw new AuditInputError(
      '项目目录不存在。',
      '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
      absolute,
    );
  }
  if (!stats.isDirectory()) {
    throw new AuditInputError('项目路径不是目录。', '--dir 指向目录，不是文件。', absolute);
  }
  return absolute;
}

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function readText(path: string, label: string, hint: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    throw new AuditInputError(`${label}不存在或不可读。`, hint, path);
  }
}

function kitFiles(dir: string): { kitDir: string; standardPath: string; checklistPath: string } {
  const config = loadFlowConfig(dir);
  const kitDir = isAbsolute(config.kit.path) ? config.kit.path : resolve(dir, config.kit.path);
  return {
    kitDir,
    standardPath: join(kitDir, STANDARD_RELATIVE_PATH),
    checklistPath: join(kitDir, CHECKLIST_RELATIVE_PATH),
  };
}

function loadBenchmarks(dir: string): {
  standard: QualityStandard;
  standardText: string;
  checklist: Checklist;
  checklistText: string;
  standardPath: string;
  checklistPath: string;
  dimensions: AuditDimension[];
} {
  const files = kitFiles(dir);
  const standardText = readText(files.standardPath, '质量标准', '检查 .flow.json 的 kit.path 下是否有 07-基准/基准-软件工程质量标准-v1.0.md。');
  const checklistText = readText(files.checklistPath, '审计清单', '检查 .flow.json 的 kit.path 下是否有 07-基准/基准-软件工程审计清单-v1.0.md。');
  let standard: QualityStandard;
  let checklist: Checklist;
  try {
    standard = parseStandard(standardText);
  } catch (error) {
    throw new AuditInputError(
      `质量标准解析失败：${error instanceof Error ? error.message : String(error)}`,
      '按标准 Markdown 修正；不改启动包正文。',
      files.standardPath,
    );
  }
  try {
    checklist = parseChecklist(checklistText);
  } catch (error) {
    throw new AuditInputError(
      `审计清单解析失败：${error instanceof Error ? error.message : String(error)}`,
      '按清单 Markdown 修正；不改启动包正文。',
      files.checklistPath,
    );
  }
  const dimensions = parseAuditItems(checklistText);
  const items = flattenAuditItems(dimensions);
  if (items.length !== checklist.totalItems) {
    throw new AuditInputError(
      `清单条目解析不一致：标题 ${items.length} 条，分母 ${checklist.totalItems} 条。`,
      '检查清单条目行是否是 `- **<维度><数字> 标题**` 格式。',
      files.checklistPath,
    );
  }
  return {
    standard,
    standardText,
    checklist,
    checklistText,
    standardPath: files.standardPath,
    checklistPath: files.checklistPath,
    dimensions,
  };
}

export function auditInit(options: AuditInitOptions): AuditInitResult {
  const dir = resolveDir(options.cwd, options.dir);
  const loaded = loadBenchmarks(dir);
  const plan = buildAuditPlan({
    dir,
    scope: options.scope?.trim() || '全项目',
    standard: loaded.standard,
    standardText: loaded.standardText,
    checklist: loaded.checklist,
    checklistText: loaded.checklistText,
    dimensions: loaded.dimensions,
  });
  const auditDir = join(dir, AUDIT_DIR_RELATIVE);
  const planPath = join(auditDir, AUDIT_PLAN_FILE);
  const evidencePath = join(auditDir, AUDIT_EVIDENCE_FILE);
  const existing = [planPath, evidencePath].filter((path) => existsSync(path));
  if (existing.length > 0 && !options.force) {
    throw new AuditInputError(
      '审计计划或证据已存在。',
      '加 --force 覆盖；不覆盖时先看已有文件。',
      existing[0],
    );
  }
  mkdirSync(auditDir, { recursive: true });
  writeFileAtomic(planPath, `${JSON.stringify(plan, null, 2)}\n`);
  writeFileAtomic(evidencePath, `${JSON.stringify(buildEvidenceSkeleton(plan), null, 2)}\n`);
  return { plan, planPath, evidencePath };
}

function readPlan(dir: string): AuditPlan {
  const path = join(dir, AUDIT_DIR_RELATIVE, AUDIT_PLAN_FILE);
  const text = readText(path, '审计计划', '先运行 flow audit init 生成 plan.json。');
  try {
    return JSON.parse(text) as AuditPlan;
  } catch {
    throw new AuditInputError('审计计划不是合法 JSON。', '重新运行 flow audit init --force；不改启动包正文。', path);
  }
}

function readEvidence(dir: string): { path: string; value: unknown } {
  const path = join(dir, AUDIT_DIR_RELATIVE, AUDIT_EVIDENCE_FILE);
  const text = readText(path, '审计证据', '先运行 flow audit init 生成 evidence.json。');
  try {
    return { path, value: JSON.parse(text) as unknown };
  } catch {
    throw new AuditInputError('审计证据不是合法 JSON。', '修正 evidence.json；不改启动包正文。', path);
  }
}

export function auditBrief(options: AuditBriefOptions): AuditBriefResult {
  const dir = resolveDir(options.cwd, options.dir);
  const dimensionId = options.dimension.trim().toUpperCase();
  if (!/^[A-P]$/.test(dimensionId)) {
    throw new AuditInputError('维度必须是 A—P 的单个字母。', '例如 --dimension=G。');
  }
  const plan = readPlan(dir);
  const loaded = loadBenchmarks(dir);
  const dimension = loaded.dimensions.find((item) => item.id === dimensionId);
  if (dimension === undefined) {
    throw new AuditInputError(`清单里没有维度 ${dimensionId}。`, '用 A—P 的现有维度。');
  }
  const markdown = renderAuditBrief({ plan, dimension, scope: plan.scope });
  const result: AuditBriefResult = { dimension: dimensionId, markdown };
  if (options.outPath !== undefined) {
    const outPath = resolveFrom(options.cwd, options.outPath);
    if (existsSync(outPath) && !options.force) {
      throw new AuditInputError('任务书已存在。', '加 --force 覆盖，或换 --out。', outPath);
    }
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileAtomic(outPath, markdown);
    result.outPath = outPath;
  }
  return result;
}

export function auditCheck(options: { cwd: string; dir?: string; strict: boolean }): AuditCheckResult {
  const dir = resolveDir(options.cwd, options.dir);
  const plan = readPlan(dir);
  const evidence = readEvidence(dir);
  const validation = validateAuditEvidence(plan, evidence.value);
  return {
    validation,
    planPath: join(dir, AUDIT_DIR_RELATIVE, AUDIT_PLAN_FILE),
    evidencePath: evidence.path,
    strict: options.strict,
  };
}

export function renderAuditResult(result: AuditCheckResult): string[] {
  const lines = [
    `计划：${result.planPath}`,
    `证据：${result.evidencePath}`,
    ...renderAuditCheck(result.validation),
  ];
  if (result.strict && result.validation.missing.length > 0) {
    lines.push(`严格模式：仍有 ${result.validation.missing.length} 条缺失。`);
  }
  return lines;
}

export function auditScore(options: { cwd: string; dir?: string }): AuditScoreResult {
  const dir = resolveDir(options.cwd, options.dir);
  const plan = readPlan(dir);
  const evidence = readEvidence(dir);
  const validation = validateAuditEvidence(plan, evidence.value);
  const loaded = kitFiles(dir);
  const result = score({
    cwd: dir,
    evidencePath: evidence.path,
    standardPath: loaded.standardPath,
    checklistPath: loaded.checklistPath,
  });
  return { score: result, validation, evidencePath: evidence.path };
}
