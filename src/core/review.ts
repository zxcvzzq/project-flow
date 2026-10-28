/**
 * 「变更批次复核包」（`flow review`）的纯函数：任务事实 → Markdown / JSON 数据。
 *
 * 不读文件、不跑 git、不打印、不退出、不写当前时间；同一输入逐字一致。
 * 关闸事实的 current/stale/unknown 判定沿用 `parseGateReportFact`
 * （`src/core/handoff.ts`），这里只做事实搬运与渲染，不另造一套判据。
 */

import {
  firstSubstantiveLine,
  extractReviewSections,
  extractSectionFact,
} from './receipt.ts';
import type { Receipt, ReviewSectionFact } from './receipt.ts';
import { findSection } from './sections.ts';

/** 报告与当前代码状态的比较结论；与 handoff 的适用性同义。 */
export type ReviewGateState = 'current' | 'stale' | 'unknown';

/** 聚合闸门事实；缺报告/坏报告时 ok/head/ranAt 为 null、state 为 unknown。 */
export interface ReviewGateFact {
  state: ReviewGateState;
  /** 报告记录的完整 HEAD；没有报告或旧报告为 null。 */
  head: string | null;
  /** 报告生成时间；没有报告或旧报告为 null。 */
  ranAt: string | null;
  /** 报告结论；没有报告/无法解析为 null。 */
  ok: boolean | null;
}

export interface ReviewTaskFact {
  id: string;
  /** 任务包 title；没写为 null（不编造）。 */
  title: string | null;
  /** 任务包路径（相对项目目录的 posix 路径）。 */
  taskPath: string;
  /** 交付记录路径（相对项目目录的 posix 路径）。 */
  receiptPath: string;
  /** 回执 `## 一句话结果` 的第一条实质行；缺节/空节为 null。 */
  oneLineResult: string | null;
  /** 回执两节：与 check-return / handoff 共用同一份判定。 */
  selfDecisions: ReviewSectionFact;
  reviewItems: ReviewSectionFact;
  /** 回执 `## 未验证` 节的事实（缺节/空节/显式“无”可区分）。 */
  unverified: ReviewSectionFact;
}

export interface ReviewPack {
  /** 当前 git HEAD（完整 SHA）；非 git 或读取失败为 `unknown`。 */
  asOf: string;
  tasks: ReviewTaskFact[];
  gate: ReviewGateFact;
}

/** 两节以外的节（一句话结果 / 未验证）取第一条实质行。 */
function sectionFirstLine(receipt: Receipt, keyword: string): string | null {
  const section = findSection(receipt.sections, keyword);
  if (section === undefined) return null;
  return firstSubstantiveLine(section.content) ?? null;
}

/**
 * 单个任务的结果事实。`receipt` 由命令层用 `parseReceipt` 解析后传入，
 * 两节与未验证节走 `src/core/receipt.ts` 的同一批判据。
 */
export function buildReviewTaskFact(input: {
  id: string;
  title: string | null;
  taskPath: string;
  receiptPath: string;
  receipt: Receipt;
}): ReviewTaskFact {
  const review = extractReviewSections(input.receipt.sections);
  return {
    id: input.id,
    title: input.title,
    taskPath: input.taskPath,
    receiptPath: input.receiptPath,
    oneLineResult: sectionFirstLine(input.receipt, '一句话结果'),
    selfDecisions: review.selfDecisions,
    reviewItems: review.reviewItems,
    unverified: extractSectionFact(input.receipt.sections, '未验证'),
  };
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

function renderFactLines(label: string, fact: ReviewSectionFact): string[] {
  if (fact.state === 'missing') return [`- ${label}：未提供`];
  if (fact.noChange) return [`- ${label}：无`];
  if (fact.items.length === 0) return [`- ${label}：（空）`];
  return [`- ${label}：`, ...fact.items.map((item) => `  - ${item}`)];
}

function gateResultText(gate: ReviewGateFact): string {
  if (gate.ok === null) return '无记录';
  return gate.ok ? 'passed' : 'failed';
}

function gateStateText(state: ReviewGateState): string {
  switch (state) {
    case 'current':
      return '当前';
    case 'stale':
      return '过期';
    default:
      return '无法判断';
  }
}

/**
 * 渲染人读的复核包 Markdown：批次信息 → 逐任务事实 → 闸门事实 → 建议下一步（留空）。
 *
 * 不写“通过/不通过”的判断，也不写当前时间；`as_of` 只陈述 HEAD 或 unknown，
 * gate 只陈述报告事实与对当前 HEAD 的适用性。
 */
export function renderReviewMarkdown(pack: ReviewPack): string {
  const asOfText = pack.asOf === 'unknown' ? 'unknown' : shortSha(pack.asOf);
  const lines: string[] = [
    '# 变更批次复核包',
    '',
    '## 批次信息',
    '',
    `- as_of：${asOfText}`,
    `- 任务数：${pack.tasks.length}`,
    '- 任务列表：',
    ...pack.tasks.map(
      (task) => `  - ${task.id}：${task.title === null ? '（任务包未写 title）' : task.title}`,
    ),
    '',
  ];

  for (const task of pack.tasks) {
    lines.push(
      `## 任务：${task.id}${task.title === null ? '' : ` ${task.title}`}`,
      '',
      `- 任务包：${task.taskPath}`,
      `- 交付记录：${task.receiptPath}`,
      `- 一句话结果：${task.oneLineResult ?? '未提供'}`,
      ...renderFactLines('自决记录', task.selfDecisions),
      ...renderFactLines('需要人工复核', task.reviewItems),
      ...renderFactLines('未验证', task.unverified),
      '',
    );
  }

  lines.push(
    '## 闸门事实',
    '',
    `- 结果：${gateResultText(pack.gate)}`,
    `- 报告 HEAD：${pack.gate.head === null ? '未记录' : shortSha(pack.gate.head)}`,
    `- 生成时间：${pack.gate.ranAt ?? '未记录'}`,
    `- 对当前 HEAD：${gateStateText(pack.gate.state)}`,
    '',
    '## 建议下一步（待人工判断）',
  );

  return `${lines.join('\n')}\n`;
}
