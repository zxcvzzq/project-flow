/**
 * 审计自动化的纯函数：解析清单条目、生成 187 条计划、校验证据 JSON。
 *
 * 不读文件、不打印、不退出；命令层负责 kit 定位与写入。
 * 关键约束：分母永远来自清单（187 条），证据只能补条目，不能缩小分母。
 */

import { createHash } from 'node:crypto';
import type { Checklist } from './checklist.ts';
import type { QualityStandard } from './standard.ts';

export interface AuditItem {
  id: string;
  dimension: string;
  title: string;
  /** 清单里的原始条目行，供任务书引用。 */
  line: string;
}

export interface AuditDimension {
  id: string;
  title: string;
  items: AuditItem[];
}

export interface AuditPlan {
  schemaVersion: 1;
  dir: string;
  scope: string;
  standardVersion: string;
  standardHash: string;
  checklistHash: string;
  totalItems: number;
  dimensions: Array<{
    id: string;
    title: string;
    items: Array<{ id: string; title: string }>;
  }>;
  createdAt: string;
}

export interface AuditEvidenceItem {
  score?: number;
  evidence?: string;
  /** 显式未取证：不冒充 0 分，记缺条目并写原因。 */
  unverified?: boolean;
  /** 整条不适用：必须写理由，不能用来跳过未完成工作。 */
  na?: boolean;
  reason?: string;
  /** N/A/未验证的复核日期（YYYY-MM-DD），用于防止 N/A 永久化。 */
  reviewBy?: string;
  note?: string;
}

export interface AuditEvidence {
  standard: { version: string };
  scope?: string;
  items: Record<string, AuditEvidenceItem>;
  gates?: string[];
  /** 整维 N/A；与 score 语义一致，不计入分母。 */
  dimensions?: Record<string, { na: boolean; reason?: string }>;
}

export interface AuditValidation {
  ok: boolean;
  total: number;
  provided: number;
  missing: string[];
  coverage: number;
  errors: string[];
}

const SECTION = /^##\s+([A-P])\.\s*(.*)$/;
const ITEM = /^[ \t]*-[ \t]+\*\*\s*([A-P]\d+)\s+([^*]+?)\s*\*\*/;

export function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * 从清单 Markdown 提取条目。只认 A—P 的二级节和 `- **G1 标题**` 行；
 * 解析失败/条目缺失由命令层用 parseChecklist 先兜底。
 */
export function parseAuditItems(text: string): AuditDimension[] {
  const dimensions: AuditDimension[] = [];
  let current: AuditDimension | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const section = SECTION.exec(raw);
    if (section !== null) {
      current = { id: section[1] as string, title: section[2]?.trim() ?? '', items: [] };
      dimensions.push(current);
      continue;
    }
    if (/^\s{0,3}##\s+/.test(raw)) {
      current = null;
      continue;
    }
    if (current === null) continue;
    const item = ITEM.exec(raw);
    if (item === null) continue;
    current.items.push({
      id: item[1] as string,
      dimension: current.id,
      title: (item[2] ?? '').trim(),
      line: raw.trim(),
    });
  }
  return dimensions;
}

export function flattenAuditItems(dimensions: readonly AuditDimension[]): AuditItem[] {
  return dimensions.flatMap((dimension) => dimension.items);
}

export function buildAuditPlan(input: {
  dir: string;
  scope: string;
  standard: QualityStandard;
  standardText: string;
  checklist: Checklist;
  checklistText: string;
  dimensions: readonly AuditDimension[];
  now?: Date;
}): AuditPlan {
  return {
    schemaVersion: 1,
    dir: input.dir,
    scope: input.scope,
    standardVersion: input.standard.version,
    standardHash: sha256Text(input.standardText),
    checklistHash: sha256Text(input.checklistText),
    totalItems: input.checklist.totalItems,
    dimensions: input.dimensions.map((dimension) => ({
      id: dimension.id,
      title: dimension.title,
      items: dimension.items.map((item) => ({ id: item.id, title: item.title })),
    })),
    createdAt: (input.now ?? new Date()).toISOString(),
  };
}

export function buildEvidenceSkeleton(plan: AuditPlan): AuditEvidence {
  const items: Record<string, AuditEvidenceItem> = {};
  for (const dimension of plan.dimensions) {
    for (const item of dimension.items) {
      items[item.id] = { unverified: true, reason: '待取证' };
    }
  }
  return {
    standard: { version: plan.standardVersion },
    scope: plan.scope,
    items,
    gates: [],
  };
}

/**
 * 校验证据：未知 ID、分数越界/非整数、有分无证据、版本不一致都是错误；
 * 缺条目只计入 missing/coverage，不冒充错误（允许分批取证）。
 */
export function validateAuditEvidence(plan: AuditPlan, evidence: unknown): AuditValidation {
  const errors: string[] = [];
  if (evidence === null || typeof evidence !== 'object' || Array.isArray(evidence)) {
    return { ok: false, total: plan.totalItems, provided: 0, missing: plan.dimensions.flatMap((dimension) => dimension.items.map((item) => item.id)), coverage: 0, errors: ['证据 JSON 顶层必须是对象'] };
  }
  const record = evidence as Record<string, unknown>;

  const naDimensions = new Set<string>();
  const rawDimensions = record.dimensions;
  if (rawDimensions !== undefined) {
    if (rawDimensions === null || typeof rawDimensions !== 'object' || Array.isArray(rawDimensions)) {
      errors.push('证据 dimensions 必须是对象');
    } else {
      for (const [dimension, raw] of Object.entries(rawDimensions as Record<string, unknown>)) {
        if (!/^[A-P]$/.test(dimension)) {
          errors.push(`整维 N/A 的维度非法：${dimension}`);
          continue;
        }
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
          errors.push(`维度 ${dimension} 的 N/A 必须是对象`);
          continue;
        }
        const entry = raw as Record<string, unknown>;
        if (entry.na === true) {
          if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
            errors.push(`维度 ${dimension} 的 N/A 必须写 reason`);
          }
          naDimensions.add(dimension);
        }
      }
    }
  }

  const itemNa = new Set<string>();
  const rawItemsForNa = record.items;
  if (rawItemsForNa !== null && typeof rawItemsForNa === 'object' && !Array.isArray(rawItemsForNa)) {
    for (const [id, raw] of Object.entries(rawItemsForNa as Record<string, unknown>)) {
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const entry = raw as Record<string, unknown>;
      if (entry.na === true) {
        if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
          errors.push(`条目 ${id} 的 na 必须写 reason`);
        }
        itemNa.add(id);
      }
    }
  }
  const expected = new Set(
    plan.dimensions
      .filter((dimension) => !naDimensions.has(dimension.id))
      .flatMap((dimension) => dimension.items.map((item) => item.id))
      .filter((id) => !itemNa.has(id)),
  );
  const total = expected.size;
  const standard = record.standard;
  if (standard === null || typeof standard !== 'object' || Array.isArray(standard)) {
    errors.push('证据缺少 standard.version');
  } else {
    const version = (standard as Record<string, unknown>).version;
    if (typeof version !== 'string' || version.trim() === '') {
      errors.push('证据缺少 standard.version');
    } else if (version !== plan.standardVersion) {
      errors.push(`证据标准版本 ${version} 与计划 ${plan.standardVersion} 不一致`);
    }
  }

  const items = record.items;
  if (items === null || typeof items !== 'object' || Array.isArray(items)) {
    errors.push('证据 items 必须是对象');
    return { ok: false, total, provided: 0, missing: [...expected], coverage: 0, errors };
  }

  const providedIds = new Set<string>();
  for (const [id, value] of Object.entries(items as Record<string, unknown>)) {
    if (naDimensions.has(id[0] ?? '')) {
      errors.push(`维度 ${id[0]} 已整维 N/A，不能再有条目 ${id}`);
      continue;
    }
    if (itemNa.has(id)) continue;
    if (!expected.has(id)) {
      errors.push(`未知条目 ID：${id}`);
      continue;
    }
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      errors.push(`条目 ${id} 必须是对象`);
      continue;
    }
    const entry = value as Record<string, unknown>;
    const mark = entry.unverified === true ? 'unverified' : entry.na === true ? 'na' : undefined;
    if (mark !== undefined) {
      if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
        errors.push(`条目 ${id} 的 ${mark} 必须写 reason`);
      }
      continue;
    }
    const score = entry.score;
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 4) {
      errors.push(`条目 ${id} 的 score 必须是 0—4 的整数`);
      continue;
    }
    const evidenceText = entry.evidence;
    if (typeof evidenceText !== 'string') {
      errors.push(`条目 ${id} 的 evidence 必须是字符串`);
      continue;
    }
    if (score > 0 && evidenceText.trim() === '') {
      errors.push(`条目 ${id} 有分但 evidence 为空`);
      continue;
    }
    if (evidenceText.trim() !== '') providedIds.add(id);
  }

  const missing = [...expected].filter((id) => !providedIds.has(id));
  return {
    ok: errors.length === 0,
    total,
    provided: providedIds.size,
    missing,
    coverage: total === 0 ? 0 : providedIds.size / total,
    errors,
  };
}

export function renderAuditBrief(input: {
  plan: AuditPlan;
  dimension: AuditDimension;
  scope: string;
}): string {
  const lines: string[] = [
    `# 审计任务书 · 维度 ${input.dimension.id}${input.dimension.title ? ` · ${input.dimension.title}` : ''}`,
    '',
    `- 项目：${input.plan.dir}`,
    `- 范围：${input.scope}`,
    `- 标准：${input.plan.standardVersion}（sha256 ${input.plan.standardHash.slice(0, 12)}）`,
    `- 清单：${input.plan.totalItems} 条（sha256 ${input.plan.checklistHash.slice(0, 12)}）`,
    `- 本维条目：${input.dimension.items.length}`,
    '',
    '## 取证要求',
    '',
    '逐条给出 0—4 分与证据指针（文件:行、命令+退出码、页面/接口路径）。',
    '拿不出证据的条目记 0 分并写“未验证 + 补证条件”，不能写“已排除”。',
    '',
    '## 条目',
    '',
  ];
  for (const item of input.dimension.items) {
    lines.push(`- [ ] **${item.id} ${item.title}**`);
    lines.push(`  - 清单原文：${item.line}`);
    lines.push('  - 结论：待填');
    lines.push('  - 分数：待填（0—4）');
    lines.push('  - 证据：待填');
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export interface AuditMissingItem {
  id: string;
  title: string;
  dimension: string;
  dimensionTitle: string;
  /** 清单原文，含判据与常见坑。 */
  line: string;
  reason: string;
}

/** 生成“补证清单”：只列缺失/未验证条目，不替人给结论。 */
export function renderAuditMissingBrief(input: {
  plan: AuditPlan;
  scope: string;
  items: readonly AuditMissingItem[];
}): string {
  const lines: string[] = [
    `# 审计补证清单 · ${input.scope}`,
    '',
    `- 项目：${input.plan.dir}`,
    `- 标准：${input.plan.standardVersion}（sha256 ${input.plan.standardHash.slice(0, 12)}）`,
    `- 清单：${input.plan.totalItems} 条（sha256 ${input.plan.checklistHash.slice(0, 12)}）`,
    `- 待处理：${input.items.length} 条（缺失 + 显式未验证，不含 N/A）`,
    '',
    '## 处理要求',
    '',
    '- 每条先判断“适用 / 不适用 / 需要补证”，不要为了填满而编造证据。',
    '- 不适用必须写理由与复核日期；补证要给出命令、退出码与关键输出。',
    '- 处理完用 `flow audit check --strict` 核对缺失，再跑 `flow audit score`。',
    '',
    '## 待处理条目',
    '',
  ];
  if (input.items.length === 0) {
    lines.push('- 无缺失/未验证条目。');
  }
  for (const item of input.items) {
    lines.push(`- [ ] **${item.id} ${item.title}**（${item.dimension} ${item.dimensionTitle}）`);
    lines.push(`  - 清单原文：${item.line}`);
    lines.push(`  - 原因：${item.reason}`);
  }
  lines.push('');
  return `${lines.join('\n')}\n`;
}

export function renderAuditCheck(result: AuditValidation): string[] {
  const lines = [
    `条目：${result.provided}/${result.total}（覆盖率 ${(result.coverage * 100).toFixed(1)}%）`,
    `缺失：${result.missing.length} 条`,
  ];
  if (result.errors.length > 0) {
    lines.push('错误：');
    for (const error of result.errors) lines.push(`- ${error}`);
  } else {
    lines.push('校验：通过');
  }
  return lines;
}
