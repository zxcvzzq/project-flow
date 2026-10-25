/**
 * `audit` 命令层：生成 187 条审计计划、按维度出任务书、校验证据、复用 score。
 *
 * 只做 IO 与编排；判断与取证仍由人/模型完成。证据 JSON 与 score 的格式一致。
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { writeFileAtomic } from '../core/atomic.ts';
import { CHECKLIST_RELATIVE_PATH, parseChecklist, type Checklist } from '../core/checklist.ts';
import { STANDARD_RELATIVE_PATH, parseStandard, type QualityStandard } from '../core/standard.ts';
import { loadFlowConfig } from '../core/config.ts';
import { parseFrontMatter } from '../core/frontmatter.ts';
import { score, type ScoreResult } from './score.ts';
import {
  buildAuditPlan,
  buildEvidenceSkeleton,
  flattenAuditItems,
  parseAuditItems,
  renderAuditBrief,
  renderAuditCheck,
  renderAuditMissingBrief,
  validateAuditEvidence,
  type AuditDimension,
  type AuditEvidence,
  type AuditEvidenceItem,
  type AuditMissingItem,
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
  /** 维度任务书必填；--missing 时可省略（或用来过滤单维）。 */
  dimension?: string;
  /** 只输出缺失/未验证条目的补证清单。 */
  missing?: boolean;
  outPath?: string;
  force: boolean;
}

export interface AuditBriefResult {
  dimension: string;
  kind: 'dimension' | 'missing';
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
  const plan = readPlan(dir);
  const loaded = loadBenchmarks(dir);

  const dimensionRaw = options.dimension?.trim().toUpperCase();
  if (dimensionRaw !== undefined && !/^[A-P]$/.test(dimensionRaw)) {
    throw new AuditInputError('维度必须是 A—P 的单个字母。', '例如 --dimension=G。');
  }

  if (options.missing === true) {
    const evidence = readEvidence(dir);
    const validation = validateAuditEvidence(plan, evidence.value);
    if (!validation.ok) {
      throw new AuditInputError(
        `证据 JSON 不合法，先修正再生成补证清单：${validation.errors[0] ?? '未知错误'}`,
        '用 flow audit check 查看全部错误；不要带着坏证据继续。',
        evidence.path,
      );
    }
    const record = evidence.value as AuditEvidence;
    const dimNa = new Set(
      Object.entries(record.dimensions ?? {})
        .filter(([, value]) => value.na === true)
        .map(([id]) => id),
    );
    const items: AuditMissingItem[] = [];
    for (const dimension of loaded.dimensions) {
      if (dimNa.has(dimension.id)) continue;
      if (dimensionRaw !== undefined && dimension.id !== dimensionRaw) continue;
      for (const item of dimension.items) {
        const entry = record.items[item.id];
        if (entry?.na === true) continue;
        if (entry !== undefined && entry.unverified !== true && typeof entry.score === 'number') continue;
        const reason =
          entry?.reason !== undefined && entry.reason.trim() !== ''
            ? entry.reason.trim()
            : entry === undefined
              ? '证据 JSON 未提供该条目'
              : '未验证（未给原因）';
        items.push({
          id: item.id,
          title: item.title,
          dimension: dimension.id,
          dimensionTitle: dimension.title,
          line: item.line,
          reason,
        });
      }
    }
    const markdown = renderAuditMissingBrief({ plan, scope: plan.scope, items });
    const result: AuditBriefResult = {
      dimension: dimensionRaw ?? 'ALL',
      kind: 'missing',
      markdown,
    };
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

  if (dimensionRaw === undefined) {
    throw new AuditInputError('缺少 --dimension（A—P）。', '用 --dimension=G，或加 --missing 生成补证清单。');
  }
  const dimension = loaded.dimensions.find((item) => item.id === dimensionRaw);
  if (dimension === undefined) {
    throw new AuditInputError(`清单里没有维度 ${dimensionRaw}。`, '用 A—P 的现有维度。');
  }
  const markdown = renderAuditBrief({ plan, dimension, scope: plan.scope });
  const result: AuditBriefResult = { dimension: dimensionRaw, kind: 'dimension', markdown };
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

export interface AuditMarkOptions {
  cwd: string;
  dir?: string;
  id: string;
  /** 不适用理由；与 unverified/score 三选一。 */
  na?: string;
  /** 未验证原因；与 na/score 三选一。 */
  unverified?: string;
  /** 0—4 整数；与 na/unverified 三选一。 */
  score?: number;
  /** 分数对应的证据指针；score>0 时必填。 */
  evidence?: string;
  /** N/A/未验证的复核日期。 */
  reviewBy?: string;
}

export interface AuditMarkResult {
  id: string;
  entry: AuditEvidenceItem;
  evidencePath: string;
}

function assertReviewDate(reviewBy: string | undefined): void {
  if (reviewBy === undefined) return;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewBy)) {
    throw new AuditInputError('--review-by 必须是 YYYY-MM-DD。', '例如 --review-by=2027-04-26。');
  }
}

function auditPlanIds(plan: AuditPlan): Set<string> {
  return new Set(plan.dimensions.flatMap((dimension) => dimension.items.map((item) => item.id)));
}

/**
 * 写单条审计证据：na / unverified / score 三选一；写完先按同一校验器自检，
 * 再原子落盘。判断仍由人给，命令只保证格式与可复核性。
 */
export function auditMark(options: AuditMarkOptions): AuditMarkResult {
  const dir = resolveDir(options.cwd, options.dir);
  const plan = readPlan(dir);
  const id = options.id.trim().toUpperCase();
  if (id === '') throw new AuditInputError('--id 不能为空。', '例如 --id=G1。');
  if (!auditPlanIds(plan).has(id)) {
    throw new AuditInputError(`计划里没有条目 ${id}。`, '用 plan.json 里的条目 ID（如 G1）。');
  }

  const modes = [
    options.na !== undefined ? 'na' : null,
    options.unverified !== undefined ? 'unverified' : null,
    options.score !== undefined ? 'score' : null,
  ].filter((item): item is string => item !== null);
  if (modes.length !== 1) {
    throw new AuditInputError(
      '--na / --unverified / --score 必须三选一。',
      '例如 --na="无登录面" 或 --score=3 --evidence="命令+退出码"。',
    );
  }
  assertReviewDate(options.reviewBy);

  const evidence = readEvidence(dir);
  const validation = validateAuditEvidence(plan, evidence.value);
  if (!validation.ok) {
    throw new AuditInputError(
      `现有证据 JSON 不合法：${validation.errors[0] ?? '未知错误'}`,
      '先修正 evidence.json（或重新 init），再用 audit mark。',
      evidence.path,
    );
  }
  const record = evidence.value as AuditEvidence;
  const dimension = id[0] ?? '';
  if (record.dimensions?.[dimension]?.na === true) {
    throw new AuditInputError(
      `维度 ${dimension} 已整维 N/A，不能再写条目 ${id}。`,
      '要按条处理就先把整维 N/A 去掉；不要同时声明两种。',
    );
  }

  let entry: AuditEvidenceItem;
  if (options.na !== undefined) {
    const reason = options.na.trim();
    if (reason === '') throw new AuditInputError('--na 需要非空理由。', '写“为什么该能力不存在”。');
    entry = { na: true, reason, ...(options.reviewBy !== undefined ? { reviewBy: options.reviewBy } : {}) };
  } else if (options.unverified !== undefined) {
    const reason = options.unverified.trim();
    if (reason === '') throw new AuditInputError('--unverified 需要非空原因。', '写“缺什么证据/补证条件”。');
    entry = {
      unverified: true,
      reason,
      ...(options.reviewBy !== undefined ? { reviewBy: options.reviewBy } : {}),
    };
  } else {
    const score = options.score;
    if (score === undefined || !Number.isInteger(score) || score < 0 || score > 4) {
      throw new AuditInputError('--score 必须是 0—4 的整数。', '例如 --score=3。');
    }
    const text = (options.evidence ?? '').trim();
    if (score > 0 && text === '') {
      throw new AuditInputError('--score>0 必须同时给 --evidence。', '写命令+退出码或 file:line。');
    }
    entry = { score, evidence: text };
  }

  const updated = structuredClone(record);
  updated.items = { ...updated.items, [id]: entry };
  const recheck = validateAuditEvidence(plan, updated);
  if (!recheck.ok) {
    throw new AuditInputError(
      `写入后校验失败：${recheck.errors[0] ?? '未知错误'}`,
      '检查 ID/分值/证据；本次未写入。',
      evidence.path,
    );
  }
  writeFileAtomic(evidence.path, `${JSON.stringify(updated, null, 2)}\n`, { force: true });
  return { id, entry, evidencePath: evidence.path };
}

export interface AuditStatusOptions {
  cwd: string;
  dir?: string;
}

export interface AuditStatusResult {
  ok: boolean;
  reportPath: string | null;
  reportHead: string | null;
  currentHead: string | null;
  drift: boolean | null;
  lastVerified: string | null;
  nextReview: string | null;
}

function gitHead(dir: string): string | null {
  const result = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: dir, encoding: 'utf8' });
  if (result.error !== undefined || result.status !== 0) return null;
  const head = (result.stdout ?? '').trim();
  return head === '' ? null : head;
}

function plusDays(date: string, days: number): string | null {
  const parsed = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** 读最近一篇审计报告，比较报告 HEAD 与当前 HEAD；不做判断替代，只报漂移。 */
export function auditStatus(options: AuditStatusOptions): AuditStatusResult {
  const dir = resolveDir(options.cwd, options.dir);
  const auditDir = join(dir, AUDIT_DIR_RELATIVE);
  let names: string[] = [];
  try {
    names = readdirSync(auditDir)
      .filter((name) => /^报告-.*\.md$/.test(name))
      .sort();
  } catch {
    names = [];
  }
  const currentHead = gitHead(dir);
  if (names.length === 0) {
    return {
      ok: false,
      reportPath: null,
      reportHead: null,
      currentHead,
      drift: null,
      lastVerified: null,
      nextReview: null,
    };
  }

  const reportPath = join(auditDir, names[names.length - 1] as string);
  const text = readText(reportPath, '审计报告', '先跑一次审计并生成报告。');
  let fields: Record<string, string>;
  try {
    fields = parseFrontMatter(text).fields;
  } catch (error) {
    throw new AuditInputError(
      `审计报告 front matter 解析失败：${error instanceof Error ? error.message : String(error)}`,
      '补 title/doc_type/status/last_verified/verified_against 等字段。',
      reportPath,
    );
  }
  const verified = fields.verified_against ?? '';
  const match = /([0-9a-f]{7,40})/i.exec(verified);
  const reportHead = match?.[1] ?? null;
  const lastVerified = fields.last_verified ?? null;
  const drift =
    reportHead === null || currentHead === null
      ? null
      : !(currentHead.startsWith(reportHead) || reportHead.startsWith(currentHead));
  return {
    ok: drift === false,
    reportPath,
    reportHead,
    currentHead,
    drift,
    lastVerified,
    nextReview: lastVerified === null ? null : plusDays(lastVerified, 180),
  };
}
