/**
 * `audit` command layer: build the 187-item audit plan, render per-dimension
 * briefs, validate evidence and reuse score.
 *
 * IO and orchestration only; judgement and evidence gathering stay with the
 * human/model. The evidence JSON format matches score's.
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
  /** Required for a dimension brief; optional with --missing (or used to filter one dimension). */
  dimension?: string;
  /** Output only the missing-evidence list for missing/unverified items. */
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
      'Project directory not found.',
      'Pass --dir with an existing project directory; relative paths resolve from the current directory.',
      absolute,
    );
  }
  if (!stats.isDirectory()) {
    throw new AuditInputError('Project path is not a directory.', '--dir must point at a directory, not a file.', absolute);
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
    throw new AuditInputError(`${label} was not found or is not readable.`, hint, path);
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
  const standardText = readText(files.standardPath, 'Quality standard', 'Check that kit.path in .flow.json contains 07-基准/基准-软件工程质量标准-v1.0.md.');
  const checklistText = readText(files.checklistPath, 'Checklist', 'Check that kit.path in .flow.json contains 07-基准/基准-软件工程审计清单-v1.0.md.');
  let standard: QualityStandard;
  let checklist: Checklist;
  try {
    standard = parseStandard(standardText);
  } catch (error) {
    throw new AuditInputError(
      `Failed to parse the quality standard: ${error instanceof Error ? error.message : String(error)}`,
      'Fix it in the standard Markdown; do not edit the kit source.',
      files.standardPath,
    );
  }
  try {
    checklist = parseChecklist(checklistText);
  } catch (error) {
    throw new AuditInputError(
      `Failed to parse the checklist: ${error instanceof Error ? error.message : String(error)}`,
      'Fix it in the checklist Markdown; do not edit the kit source.',
      files.checklistPath,
    );
  }
  const dimensions = parseAuditItems(checklistText);
  const items = flattenAuditItems(dimensions);
  if (items.length !== checklist.totalItems) {
    throw new AuditInputError(
      `Checklist item counts disagree: headings ${items.length}, denominator ${checklist.totalItems}.`,
      'Check that item lines use the form `- **<dimension><number> title**`.',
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
    scope: options.scope?.trim() || 'Whole project',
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
      'Audit plan or evidence already exists.',
      'Add --force to overwrite; otherwise inspect the existing files first.',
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
  const text = readText(path, 'Audit plan', 'Run flow audit init first to generate plan.json.');
  try {
    return JSON.parse(text) as AuditPlan;
  } catch {
    throw new AuditInputError('Audit plan is not valid JSON.', 'Rerun flow audit init --force; do not edit the kit source.', path);
  }
}

function readEvidence(dir: string): { path: string; value: unknown } {
  const path = join(dir, AUDIT_DIR_RELATIVE, AUDIT_EVIDENCE_FILE);
  const text = readText(path, 'Audit evidence', 'Run flow audit init first to generate evidence.json.');
  try {
    return { path, value: JSON.parse(text) as unknown };
  } catch {
    throw new AuditInputError('Audit evidence is not valid JSON.', 'Fix evidence.json; do not edit the kit source.', path);
  }
}

export function auditBrief(options: AuditBriefOptions): AuditBriefResult {
  const dir = resolveDir(options.cwd, options.dir);
  const plan = readPlan(dir);
  const loaded = loadBenchmarks(dir);

  const dimensionRaw = options.dimension?.trim().toUpperCase();
  if (dimensionRaw !== undefined && !/^[A-P]$/.test(dimensionRaw)) {
    throw new AuditInputError('Dimension must be a single letter A—P.', 'For example --dimension=G.');
  }

  if (options.missing === true) {
    const evidence = readEvidence(dir);
    const validation = validateAuditEvidence(plan, evidence.value);
    if (!validation.ok) {
      throw new AuditInputError(
        `Evidence JSON is invalid; fix it before generating the missing-evidence list: ${validation.errors[0] ?? 'unknown error'}`,
        'Run flow audit check to see all errors; do not continue with broken evidence.',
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
              ? 'Item not provided in the evidence JSON'
              : 'Unverified (no reason given)';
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
        throw new AuditInputError('Brief already exists.', 'Add --force to overwrite, or choose another --out.', outPath);
      }
      mkdirSync(dirname(outPath), { recursive: true });
      writeFileAtomic(outPath, markdown);
      result.outPath = outPath;
    }
    return result;
  }

  if (dimensionRaw === undefined) {
    throw new AuditInputError('Missing --dimension (A—P).', 'Use --dimension=G, or add --missing to generate the missing-evidence list.');
  }
  const dimension = loaded.dimensions.find((item) => item.id === dimensionRaw);
  if (dimension === undefined) {
    throw new AuditInputError(`Checklist has no dimension ${dimensionRaw}.`, 'Use an existing dimension A—P.');
  }
  const markdown = renderAuditBrief({ plan, dimension, scope: plan.scope });
  const result: AuditBriefResult = { dimension: dimensionRaw, kind: 'dimension', markdown };
  if (options.outPath !== undefined) {
    const outPath = resolveFrom(options.cwd, options.outPath);
    if (existsSync(outPath) && !options.force) {
      throw new AuditInputError('Brief already exists.', 'Add --force to overwrite, or choose another --out.', outPath);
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
    `Plan: ${result.planPath}`,
    `Evidence: ${result.evidencePath}`,
    ...renderAuditCheck(result.validation),
  ];
  if (result.strict && result.validation.missing.length > 0) {
    lines.push(`Strict mode: ${result.validation.missing.length} items are still missing.`);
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
  /** N/A reason; exactly one of na/unverified/score. */
  na?: string;
  /** Unverified reason; exactly one of na/unverified/score. */
  unverified?: string;
  /** Integer 0—4; exactly one of na/unverified/score. */
  score?: number;
  /** Evidence pointer for the score; required when score > 0. */
  evidence?: string;
  /** Review date for N/A/unverified. */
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
    throw new AuditInputError('--review-by must be YYYY-MM-DD.', 'For example --review-by=2027-04-26.');
  }
}

function auditPlanIds(plan: AuditPlan): Set<string> {
  return new Set(plan.dimensions.flatMap((dimension) => dimension.items.map((item) => item.id)));
}

/**
 * Write one audit evidence entry: exactly one of na / unverified / score. After
 * writing, re-run the same validator and persist atomically. The judgement stays
 * with the human; the command only guarantees format and reproducibility.
 */
export function auditMark(options: AuditMarkOptions): AuditMarkResult {
  const dir = resolveDir(options.cwd, options.dir);
  const plan = readPlan(dir);
  const id = options.id.trim().toUpperCase();
  if (id === '') throw new AuditInputError('--id must not be empty.', 'For example --id=G1.');
  if (!auditPlanIds(plan).has(id)) {
    throw new AuditInputError(`Plan has no item ${id}.`, 'Use an item ID from plan.json (e.g. G1).');
  }

  const modes = [
    options.na !== undefined ? 'na' : null,
    options.unverified !== undefined ? 'unverified' : null,
    options.score !== undefined ? 'score' : null,
  ].filter((item): item is string => item !== null);
  if (modes.length !== 1) {
    throw new AuditInputError(
      'Exactly one of --na / --unverified / --score is required.',
      'For example --na="no login surface" or --score=3 --evidence="command + exit code".',
    );
  }
  assertReviewDate(options.reviewBy);

  const evidence = readEvidence(dir);
  const validation = validateAuditEvidence(plan, evidence.value);
  if (!validation.ok) {
    throw new AuditInputError(
      `Existing evidence JSON is invalid: ${validation.errors[0] ?? 'unknown error'}`,
      'Fix evidence.json (or re-init) before using audit mark.',
      evidence.path,
    );
  }
  const record = evidence.value as AuditEvidence;
  const dimension = id[0] ?? '';
  if (record.dimensions?.[dimension]?.na === true) {
    throw new AuditInputError(
      `Dimension ${dimension} is already whole-dimension N/A; item ${id} cannot also exist.`,
      'Remove the whole-dimension N/A first if you want per-item handling; do not declare both.',
    );
  }

  let entry: AuditEvidenceItem;
  if (options.na !== undefined) {
    const reason = options.na.trim();
    if (reason === '') throw new AuditInputError('--na needs a non-empty reason.', 'State why the capability does not exist.');
    entry = { na: true, reason, ...(options.reviewBy !== undefined ? { reviewBy: options.reviewBy } : {}) };
  } else if (options.unverified !== undefined) {
    const reason = options.unverified.trim();
    if (reason === '') throw new AuditInputError('--unverified needs a non-empty reason.', 'State which evidence is missing or what would unblock it.');
    entry = {
      unverified: true,
      reason,
      ...(options.reviewBy !== undefined ? { reviewBy: options.reviewBy } : {}),
    };
  } else {
    const score = options.score;
    if (score === undefined || !Number.isInteger(score) || score < 0 || score > 4) {
      throw new AuditInputError('--score must be an integer from 0 to 4.', 'For example --score=3.');
    }
    const text = (options.evidence ?? '').trim();
    if (score > 0 && text === '') {
      throw new AuditInputError('--score>0 requires --evidence.', 'Give a command plus exit code, or file:line.');
    }
    entry = { score, evidence: text };
  }

  const updated = structuredClone(record);
  updated.items = { ...updated.items, [id]: entry };
  const recheck = validateAuditEvidence(plan, updated);
  if (!recheck.ok) {
    throw new AuditInputError(
      `Validation failed after writing: ${recheck.errors[0] ?? 'unknown error'}`,
      'Check the ID, score and evidence; nothing was written.',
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

/** Read the latest audit report and compare its HEAD with the current HEAD; report drift only, never replace judgement. */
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
  const text = readText(reportPath, 'Audit report', 'Run an audit and generate a report first.');
  let fields: Record<string, string>;
  try {
    fields = parseFrontMatter(text).fields;
  } catch (error) {
    throw new AuditInputError(
      `Failed to parse the audit report front matter: ${error instanceof Error ? error.message : String(error)}`,
      'Fill in title/doc_type/status/last_verified/verified_against and the other fields.',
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
