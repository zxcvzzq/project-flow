/**
 * 证据 JSON 解析与 16 维计分（纯函数）。
 *
 * - 输入证据的合法性在这里一次校验完；任何一条不满足抛 `EvidenceError`，由命令层转 exit 1。
 * - 权重、等级、封顶全部来自 `QualityStandard`，分母条数来自配对的 `Checklist`；
 *   本文件不硬编码任何阈值或维度条数。
 * - v1.1 语义：N/A 只剔除条目分母，维度有可计分条目就保留（不再按 1/3 判 unrated）；
 *   未验证/受阻条目按 0 计入分母，并给出 coverage / provisional / unverified 清单。
 * - 覆盖率只认“有 score 且 evidence 非空”的条目；有分数无证据指针仍按填报值计分，
 *   但不计入 coverage，并计入 evidenceMissing / provisional。
 * - 证据 standard.version 与标准文件版本不一致是正式阻断（EvidenceError → exit 1），不再只警告。
 * - 总分按未舍入的维度分计算；等级按未取整的原始总分判，展示值统一保留 1 位小数；
 *   封顶后按封顶值判级。同一证据 + 同一标准必然同分。
 */

import { DIMENSION_IDS, gradeFor } from './standard.ts';
import type { DimensionId, QualityStandard } from './standard.ts';
import type { Checklist } from './checklist.ts';

/** 证据 JSON 不符合契约；`path` 指向具体条目，如 `items.G1`。 */
export class EvidenceError extends Error {
  readonly path: string | undefined;

  constructor(message: string, path?: string) {
    super(message);
    this.name = 'EvidenceError';
    this.path = path;
  }
}

export interface ParsedEvidenceItem {
  /** 证据里的原始键，如 `G1`。 */
  id: string;
  dimension: DimensionId;
  /** 0—4 整数；未验证/受阻条目没有分数（按 0 计）。 */
  score?: number;
  /** 证据指针（可选，仅 score 条目）：指向实际证据的非空字符串。 */
  evidence?: string;
  na: boolean;
  unverified: boolean;
  reason?: string;
  /** 未验证条目的补证条件（可选）。 */
  next?: string;
}

export interface ParsedEvidenceGate {
  id?: string;
  hit: boolean;
}

export interface ParsedEvidence {
  /** `standard.version`；缺省时不产生版本警告。 */
  standardVersion?: string;
  items: ParsedEvidenceItem[];
  /** 整维 N/A：维度 → 理由。 */
  dimensionNa: Partial<Record<DimensionId, string>>;
  gates: ParsedEvidenceGate[];
}

export type DimensionStatus = 'scored' | 'na';

export interface ScoreDimensionRow {
  id: DimensionId;
  weight: number;
  /** 该维清单条目总数（评分分母上限，不再由证据条数决定）。 */
  items: number;
  /** 条目级 N/A 数；整维 N/A 时等于该维清单条数。 */
  na: number;
  /** 证据实际提供的该维条目数（含 score / na / unverified）。 */
  provided: number;
  /** 清单有、证据没给的条目数；按未验证记 0 分并计入分母。 */
  missing: number;
  /** 参与计分条目的得分和。 */
  gained: number;
  /** 维度分（0—100）；不评/整维 N/A 时为 null。 */
  score: number | null;
  /** 维度分 × 权重 / 100；不评/整维 N/A 时为 null。 */
  weighted: number | null;
  status: DimensionStatus;
}

/** 未验证/受阻条目：`--json` 与人类可读输出的清单元素。 */
export interface UnverifiedItem {
  id: string;
  dimension: DimensionId;
  reason: string;
  /** 补证条件（可选）。 */
  next?: string;
}

/** `--json` 的输出形状；也是人类可读输出的唯一数据源。 */
export interface ScoreReport {
  standardVersion: string;
  /** 标准 Markdown 原文的 sha256 全量十六进制（64 位小写）。 */
  standardHash: string;
  /** 审计清单 Markdown 原文的 sha256 全量十六进制（64 位小写）。 */
  checklistHash: string;
  /** 展示用总分：保留 1 位小数；命中封顶时等于封顶值。 */
  total: number;
  /** 按未取整原始总分（封顶后按封顶值）判出的等级。 */
  grade: string;
  capped: boolean;
  capValue: number;
  hitGates: string[];
  /**
   * 有 score 且 evidence 非空的条目数 / (清单条数 − 条目 N/A)（0—1，保留 3 位小数）。
   * 整维 N/A 的维度不进入分母。
   */
  coverage: number;
  /** 存在缺条目、显式 unverified 或有分数无证据指针 → 结论暂定。 */
  provisional: boolean;
  /** 有 score 但没有非空 evidence 指针的条目数（总分仍按填报值计算）。 */
  evidenceMissing: number;
  unverified: UnverifiedItem[];
  dimensions: ScoreDimensionRow[];
  warnings: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireReason(
  value: Record<string, unknown>,
  path: string,
  purpose = '说明为什么不适用',
): string {
  const reason = value.reason;
  if (typeof reason !== 'string' || reason.trim() === '') {
    throw new EvidenceError(`${path} 必须提供非空 reason（${purpose}）`, path);
  }
  return reason;
}

function parseItem(key: string, raw: unknown): ParsedEvidenceItem {
  const path = `items.${key}`;
  if (key === '' || !(DIMENSION_IDS as readonly string[]).includes(key.charAt(0))) {
    throw new EvidenceError(
      `${path}：键首字母必须是 A—P 之一（如 G1）`,
      path,
    );
  }
  const dimension = key.charAt(0) as DimensionId;
  if (!isRecord(raw)) {
    throw new EvidenceError(`${path} 必须是对象`, path);
  }

  const hasScore = Object.hasOwn(raw, 'score');
  const hasNa = Object.hasOwn(raw, 'na');
  const hasUnverified = Object.hasOwn(raw, 'unverified');
  const present = [hasScore, hasNa, hasUnverified].filter(Boolean).length;
  if (present > 1) {
    throw new EvidenceError(`${path} 不能同时有 score、na 与 unverified（三选一）`, path);
  }
  if (present === 0) {
    throw new EvidenceError(
      `${path} 必须三选一：score（0—4 整数）、na:true + 非空 reason，或 unverified:true + 非空 reason`,
      path,
    );
  }

  if (hasScore) {
    const score = raw.score;
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 4) {
      throw new EvidenceError(
        `${path}.score 必须是 0—4 的整数（得到 ${JSON.stringify(score)}）`,
        path,
      );
    }
    const item: ParsedEvidenceItem = { id: key, dimension, score, na: false, unverified: false };
    if (Object.hasOwn(raw, 'evidence')) {
      const evidence = raw.evidence;
      if (typeof evidence !== 'string' || evidence.trim() === '') {
        throw new EvidenceError(
          `${path}.evidence 必须是非空字符串（证据指针，如 permission.middleware.ts:11）`,
          path,
        );
      }
      item.evidence = evidence;
    }
    return item;
  }

  if (hasNa) {
    if (Object.hasOwn(raw, 'evidence')) {
      throw new EvidenceError(`${path}.evidence 只用于 score 条目；na 不接受证据指针`, path);
    }
    if (raw.na !== true) {
      throw new EvidenceError(`${path}.na 只能为 true（表示不适用）`, path);
    }
    return {
      id: key,
      dimension,
      na: true,
      unverified: false,
      reason: requireReason(raw, path),
    };
  }

  if (Object.hasOwn(raw, 'evidence')) {
    throw new EvidenceError(
      `${path}.evidence 只用于 score 条目；unverified 不接受证据指针`,
      path,
    );
  }
  if (raw.unverified !== true) {
    throw new EvidenceError(`${path}.unverified 只能为 true（表示未验证/受阻）`, path);
  }
  const reason = requireReason(raw, path, '说明为什么未验证或受阻');
  const item: ParsedEvidenceItem = {
    id: key,
    dimension,
    na: false,
    unverified: true,
    reason,
  };
  if (Object.hasOwn(raw, 'next')) {
    const next = raw.next;
    if (typeof next !== 'string' || next.trim() === '') {
      throw new EvidenceError(`${path}.next 必须是非空字符串（补证条件）`, path);
    }
    item.next = next;
  }
  return item;
}

function parseDimensionNa(record: Record<string, unknown>): Partial<Record<DimensionId, string>> {
  const result: Partial<Record<DimensionId, string>> = {};
  if (!Object.hasOwn(record, 'dimensions')) return result;

  const raw = record.dimensions;
  if (!isRecord(raw)) {
    throw new EvidenceError('dimensions 必须是对象（维度 → { na:true, reason }）', 'dimensions');
  }
  for (const [key, value] of Object.entries(raw)) {
    const path = `dimensions.${key}`;
    if (!(DIMENSION_IDS as readonly string[]).includes(key)) {
      throw new EvidenceError(`${path}：未知维度键，必须是 A—P 之一`, path);
    }
    if (!isRecord(value)) {
      throw new EvidenceError(`${path} 必须是对象`, path);
    }
    if (value.na !== true) {
      throw new EvidenceError(`${path}.na 只能为 true（整维不适用）`, path);
    }
    result[key as DimensionId] = requireReason(value, path);
  }
  return result;
}

function parseGates(record: Record<string, unknown>): ParsedEvidenceGate[] {
  const gates: ParsedEvidenceGate[] = [];
  if (!Object.hasOwn(record, 'gates')) return gates;

  const raw = record.gates;
  if (!Array.isArray(raw)) {
    throw new EvidenceError('gates 必须是数组', 'gates');
  }
  raw.forEach((value, index) => {
    const path = `gates[${index}]`;
    if (!isRecord(value)) {
      throw new EvidenceError(`${path} 必须是对象`, path);
    }
    if (typeof value.hit !== 'boolean') {
      throw new EvidenceError(`${path}.hit 必须是布尔`, path);
    }
    if (Object.hasOwn(value, 'id') && (typeof value.id !== 'string' || value.id.trim() === '')) {
      throw new EvidenceError(`${path}.id 必须是非空字符串`, path);
    }
    const gate: ParsedEvidenceGate = { hit: value.hit };
    if (typeof value.id === 'string') gate.id = value.id;
    gates.push(gate);
  });
  return gates;
}

function parseStandardVersion(record: Record<string, unknown>): string | undefined {
  if (!Object.hasOwn(record, 'standard')) return undefined;

  const raw = record.standard;
  if (!isRecord(raw)) {
    throw new EvidenceError('standard 必须是对象（如 { "version": "v1.0" }）', 'standard');
  }
  if (!Object.hasOwn(raw, 'version')) return undefined;

  const version = raw.version;
  if (typeof version !== 'string' || version.trim() === '') {
    throw new EvidenceError('standard.version 必须是非空字符串', 'standard.version');
  }
  return version;
}

/**
 * 校验并归一证据 JSON（已 `JSON.parse` 的值）。
 *
 * 任一不满足都抛 `EvidenceError`：items 非空、键首字母 A—P、每项 score/na/unverified 三选一、
 * 每个维度“有条目”或“整维 N/A”二选一、gates[].hit 为布尔、standard.version 为字符串。
 */
export function parseEvidence(value: unknown): ParsedEvidence {
  if (!isRecord(value)) {
    throw new EvidenceError('证据顶层必须是对象', undefined);
  }

  const standardVersion = parseStandardVersion(value);

  if (!Object.hasOwn(value, 'items')) {
    throw new EvidenceError('缺少 items（A—P 维度的条目对象，且不能为空）', 'items');
  }
  const rawItems = value.items;
  if (!isRecord(rawItems) || Object.keys(rawItems).length === 0) {
    throw new EvidenceError('items 必须是非空对象', 'items');
  }

  const items: ParsedEvidenceItem[] = [];
  for (const [key, raw] of Object.entries(rawItems)) {
    items.push(parseItem(key, raw));
  }

  const dimensionNa = parseDimensionNa(value);

  const itemCounts = new Map<DimensionId, number>();
  for (const item of items) {
    itemCounts.set(item.dimension, (itemCounts.get(item.dimension) ?? 0) + 1);
  }
  for (const dimension of DIMENSION_IDS) {
    const hasItems = (itemCounts.get(dimension) ?? 0) > 0;
    const hasWholeNa = dimensionNa[dimension] !== undefined;
    if (hasItems && hasWholeNa) {
      throw new EvidenceError(
        `维度 ${dimension} 同时有条目与整维 N/A（二选一）`,
        `dimensions.${dimension}`,
      );
    }
    if (!hasItems && !hasWholeNa) {
      throw new EvidenceError(
        `缺少维度 ${dimension} 的条目：至少给一个 ${dimension} 维度条目，或 dimensions.${dimension}.na=true + 非空 reason`,
        `dimensions.${dimension}`,
      );
    }
  }

  const gates = parseGates(value);

  const evidence: ParsedEvidence = { items, dimensionNa, gates };
  if (standardVersion !== undefined) evidence.standardVersion = standardVersion;
  return evidence;
}

function round1(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

function round3(value: number): number {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

function normalizeVersion(version: string): string {
  return version.trim().toLowerCase();
}

/** 报告要绑定的标准/清单原文哈希；由命令层读取文件后传入。 */
export interface ScoreContentHashes {
  standardHash: string;
  checklistHash: string;
}

/**
 * 计算 16 维得分、加权分、总分、等级、封顶与覆盖率。
 *
 * - 分母来自清单：维度分 = sum(score) / ((清单条数 − 条目 N/A) × 4) × 100；
 *   证据没给的清单条目记 missing（0 分、计入分母），不再按证据条数缩小分母；
 * - 证据条目必须都在清单内；清单外 ID → `EvidenceError`（exit 1）；
 * - 条目 N/A 只从分母剔除，不再按“超过 1/3”整维 unrated；只有整维 N/A 才剔除权重；
 *   某维清单条目全部 N/A 且没有整维声明 → `EvidenceError`（exit 1）；
 * - 总分 = Σ(维度分 × 权重) / Σ(参与权重)，保留 1 位小数用于展示；
 * - `coverage` = 有 score 且 evidence 非空的条目 / (清单条数 − 条目 N/A)；
 *   有缺条目、显式未验证条目或有分数无证据指针时 `provisional=true`；
 * - 标准版本不一致直接抛 `EvidenceError`（exit 1），不再降级为 warning；
 * - 任一 gate hit → 总分封顶到标准的 capValue（支持小数），等级按封顶值查表；
 * - 未封顶时按**未取整**原始总分判级，避免 94.96 展示成 95.0 后误判 A+。
 *
 * `capped` 表示总分**实际**被压低（存在 hit gate 且原分高于封顶值）；gate 命中本身
 * 通过 `hitGates` 保留，不会因为原分低而丢失。
 */
export function computeScore(
  standard: QualityStandard,
  evidence: ParsedEvidence,
  checklist: Checklist,
  hashes: ScoreContentHashes,
): ScoreReport {
  const warnings: string[] = [];
  if (
    evidence.standardVersion !== undefined &&
    normalizeVersion(evidence.standardVersion) !== normalizeVersion(standard.version)
  ) {
    throw new EvidenceError(
      `证据标准版本 ${evidence.standardVersion} 与标准文件版本 ${standard.version} 不兼容（版本不一致）；` +
        '请用匹配版本的标准/证据重跑，不要按不匹配的版本计算。',
      'standard.version',
    );
  }

  // 证据只能给清单里的条目；清单外 ID 直接 exit 1，并给出该维可用范围。
  const checklistItemsByDimension = new Map<DimensionId, string[]>();
  for (const dimension of checklist.dimensions) {
    checklistItemsByDimension.set(dimension.id, dimension.itemIds);
  }
  const checklistIds = new Set(checklist.itemIds);
  for (const item of evidence.items) {
    if (checklistIds.has(item.id)) continue;
    const available = checklistItemsByDimension.get(item.dimension) ?? [];
    throw new EvidenceError(
      `items.${item.id} 不在审计清单中（${item.dimension} 维可用 ID：${
        available.length > 0 ? available.join('、') : '无'
      }；清单共 ${checklist.totalItems} 条）`,
      `items.${item.id}`,
    );
  }

  const unverified: UnverifiedItem[] = evidence.items
    .filter((item) => item.unverified)
    .map((item) => {
      const entry: UnverifiedItem = {
        id: item.id,
        dimension: item.dimension,
        reason: item.reason ?? '',
      };
      if (item.next !== undefined) entry.next = item.next;
      return entry;
    });

  const itemsByDimension = new Map<DimensionId, ParsedEvidenceItem[]>();
  for (const dimension of DIMENSION_IDS) itemsByDimension.set(dimension, []);
  for (const item of evidence.items) itemsByDimension.get(item.dimension)?.push(item);

  const dimensions: ScoreDimensionRow[] = [];
  let participatingWeight = 0;
  let weightedSum = 0;
  let applicable = 0;
  let verified = 0;
  let missingTotal = 0;
  let evidenceMissingTotal = 0;

  for (const dimension of standard.dimensions) {
    const checklistItemIds = checklistItemsByDimension.get(dimension.id) ?? [];
    if (checklistItemIds.length === 0) {
      throw new EvidenceError(
        `审计清单缺少维度 ${dimension.id} 的条目，无法计算分母`,
        `dimensions.${dimension.id}`,
      );
    }
    const items = checklistItemIds.length;
    const dimensionItems = itemsByDimension.get(dimension.id) ?? [];
    const provided = dimensionItems.length;
    const na = dimensionItems.filter((item) => item.na).length;
    // 清单有、证据没给：按未验证记 0 分，并留在分母里。
    const missing = items - provided;
    // 未验证条目不是 N/A：按 0 分进分母，维度仍然计分。
    const scoredItems = dimensionItems.filter((item) => !item.na);
    const gained = scoredItems.reduce((sum, item) => sum + (item.score ?? 0), 0);

    if (evidence.dimensionNa[dimension.id] !== undefined) {
      // 整维 N/A：该维清单条目全部视为 N/A，不参与权重、不产生 missing。
      dimensions.push({
        id: dimension.id,
        weight: dimension.weight,
        items,
        na: items,
        provided: 0,
        missing: 0,
        gained: 0,
        score: null,
        weighted: null,
        status: 'na',
      });
      continue;
    }

    if (items === na) {
      throw new EvidenceError(
        `维度 ${dimension.id} 的清单 ${items} 条全部标记为 N/A，但没有 dimensions.${dimension.id}.na=true 整维 N/A 声明；` +
          'N/A 只用于审计范围内不存在的能力，请改用整维 N/A 并写清 reason',
        `dimensions.${dimension.id}`,
      );
    }

    // 分母固定为 (清单条数 − 条目 N/A)：缺条目与未验证条目都按 0 分计入分母。
    const rawScore = (gained / ((items - na) * 4)) * 100;
    const weighted = (rawScore * dimension.weight) / 100;
    participatingWeight += dimension.weight;
    weightedSum += weighted;
    applicable += items - na;
    missingTotal += missing;
    // 只有“有 score 且 evidence 非空”的条目才算覆盖；na/unverified 本来就不在覆盖里。
    verified += scoredItems.filter(
      (item) => item.score !== undefined && item.evidence !== undefined,
    ).length;
    evidenceMissingTotal += scoredItems.filter(
      (item) => item.score !== undefined && item.evidence === undefined,
    ).length;
    dimensions.push({
      id: dimension.id,
      weight: dimension.weight,
      items,
      na,
      provided,
      missing,
      gained,
      score: round1(rawScore),
      weighted: round1(weighted),
      status: 'scored',
    });
  }

  const coverage = applicable === 0 ? 0 : round3(verified / applicable);

  if (participatingWeight === 0) {
    throw new EvidenceError(
      '没有任何维度参与计算（全部为整维 N/A），无法计算总分',
      'dimensions',
    );
  }

  // 关键：判级用未取整的 rawTotal；total 只是展示值。
  const rawTotal = (weightedSum / participatingWeight) * 100;
  const hitGates = evidence.gates
    .filter((gate) => gate.hit)
    .map((gate, index) => gate.id ?? `gate[${index + 1}]`);
  const capped = hitGates.length > 0 && rawTotal > standard.capValue;
  const gradeBasis = capped ? standard.capValue : rawTotal;
  const total = capped ? standard.capValue : round1(rawTotal);

  return {
    standardVersion: standard.version,
    standardHash: hashes.standardHash,
    checklistHash: hashes.checklistHash,
    total,
    grade: gradeFor(standard, gradeBasis),
    capped,
    capValue: standard.capValue,
    hitGates,
    coverage,
    provisional: unverified.length > 0 || missingTotal > 0 || evidenceMissingTotal > 0,
    evidenceMissing: evidenceMissingTotal,
    unverified,
    dimensions,
    warnings,
  };
}
