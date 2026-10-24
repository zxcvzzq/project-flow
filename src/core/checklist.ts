/**
 * 审计清单解析（纯函数）：从清单 Markdown 读取 16 维条目 ID 与每维条数。
 *
 * 清单是标准的配对文件：标准给权重/等级/封顶，清单给“查什么、共有多少条”。
 * `score` 的分母必须来自这里，而不是证据 JSON 实际填了多少条——否则少填条目会放大分数。
 *
 * 设计约束：
 * - 只认 `## A.` — `## P.` 十六节；其它二级标题（如 `## 0. 怎么用`、`## 附录`）里的内容一律忽略。
 * - 条目行只认 `- **<维度><数字> ...`；不解析条目正文，只取 ID 与每维条数。
 * - 16 维齐全、每维至少 1 条、ID 全局不重复、ID 前缀与所在节一致、无法解析的加粗条目行都抛
 *   `ChecklistParseError`，由命令层转 exit 2；不回落证据条数，也不内置任何维度/条数默认值。
 */

import { DIMENSION_IDS } from './standard.ts';
import type { DimensionId } from './standard.ts';

/** 默认审计清单相对启动包根的位置（`kit.path` + 本路径）。 */
export const CHECKLIST_RELATIVE_PATH = '07-基准/基准-软件工程审计清单-v1.0.md';

export interface ChecklistDimension {
  id: DimensionId;
  /** 该维清单条目 ID，按文件出现顺序。 */
  itemIds: string[];
}

export interface Checklist {
  /** 按 A—P 顺序排列的 16 维。 */
  dimensions: ChecklistDimension[];
  /** 全部条目 ID，按维度 A—P、文件出现顺序展开。 */
  itemIds: string[];
  /** 清单条目总数（16 维之和），即评分分母的条数上限。 */
  totalItems: number;
}

/** 清单 Markdown 不符合契约。消息只说哪里不对，由命令层转 exit 2。 */
export class ChecklistParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ChecklistParseError';
  }
}

function fail(message: string): never {
  throw new ChecklistParseError(message);
}

/** `## A. 需求与对外契约`；只认 A—P + ASCII 句点。 */
const SECTION_HEADING = /^\s{0,3}##\s+([A-P])\.\s*.*$/;
/** 任意二级标题：结束上一个 A—P 节的扫描。 */
const ANY_LEVEL2_HEADING = /^\s{0,3}##\s+/;
/** 以 `- **` 开头的加粗条目行；用于揪出无法解析的条目，避免静默漏计。 */
const BOLD_BULLET = /^[ \t]*-[ \t]+\*\*/;
/** 条目行：`- **G1 越权** ...`；数字后不能紧跟数字（避免把 G10 截成 G1）。 */
const ITEM_LINE = /^[ \t]*-[ \t]+\*\*\s*([A-P])(\d+)(?![0-9])/;

/**
 * 解析审计清单 Markdown。
 *
 * 返回每维 ID 列表、总条数；任一契约不满足抛 `ChecklistParseError`：
 * - 缺少某个 `## X.` 节；
 * - 某节没有任何条目；
 * - 条目 ID 重复；
 * - 条目 ID 前缀与所在节不一致；
 * - 节内出现无法解析的 `- **…` 条目行。
 */
export function parseChecklist(text: string): Checklist {
  const lines = text.split(/\r?\n/);
  const byDimension = new Map<DimensionId, string[]>();
  const seen = new Set<string>();
  let current: DimensionId | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const section = SECTION_HEADING.exec(line);
    if (section !== null) {
      const dimension = section[1] as DimensionId;
      if (byDimension.has(dimension)) {
        fail(`第 ${index + 1} 行：维度 ${dimension} 的章节重复`);
      }
      byDimension.set(dimension, []);
      current = dimension;
      continue;
    }
    if (ANY_LEVEL2_HEADING.test(line)) {
      current = null;
      continue;
    }
    if (current === null || !BOLD_BULLET.test(line)) continue;

    const item = ITEM_LINE.exec(line);
    if (item === null) {
      fail(`第 ${index + 1} 行：无法解析条目 ID（${current} 节应形如 - **${current}1 …）`);
    }
    const id = `${item[1]}${item[2]}`;
    if (item[1] !== current) {
      fail(
        `第 ${index + 1} 行：条目 ${id} 出现在 ${current} 节（ID 前缀必须与维度一致）`,
      );
    }
    if (seen.has(id)) {
      fail(`第 ${index + 1} 行：条目 ID ${id} 重复`);
    }
    seen.add(id);
    byDimension.get(current)?.push(id);
  }

  const missing = DIMENSION_IDS.filter((dimension) => !byDimension.has(dimension));
  if (missing.length > 0) {
    fail(
      `清单必须包含 ## A. — ## P. 共 ${DIMENSION_IDS.length} 节，缺少：${missing.join('、')}`,
    );
  }
  for (const dimension of DIMENSION_IDS) {
    if ((byDimension.get(dimension)?.length ?? 0) === 0) {
      fail(`维度 ${dimension} 没有任何条目（每维至少 1 条）`);
    }
  }

  const dimensions: ChecklistDimension[] = DIMENSION_IDS.map((dimension) => ({
    id: dimension,
    itemIds: byDimension.get(dimension) ?? [],
  }));
  const itemIds = dimensions.flatMap((dimension) => dimension.itemIds);
  return { dimensions, itemIds, totalItems: itemIds.length };
}
