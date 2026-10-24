/**
 * 交接事实（handoff）的纯函数：未验证项扫描、闸门报告事实提取、Markdown 渲染。
 * 不读文件、不跑 git、不打印、不退出；所有事实由命令层传入。
 *
 * 约束：`handoff` 只写事实，不写判断，也不给“下一步做什么”的建议。
 */

import { parseFrontMatter } from './frontmatter.ts';
import { findSection, hasSubstantiveContent, splitSections } from './sections.ts';

/** `.flow.json` 读不到时两处都写这个值；不失败、不猜。 */
export const CONFIG_UNKNOWN = '未配置';

export interface HandoffGateFailure {
  id: string;
  name: string;
}

export type HandoffGateStatus = 'present' | 'missing' | 'unreadable' | 'invalid';

/** 报告与当前代码状态的比较结论；旧报告缺绑定字段时为 unknown。 */
export type HandoffGateApplicability = 'current' | 'stale' | 'unknown';

export interface HandoffGateFact {
  path: string;
  status: HandoffGateStatus;
  /** 仅 status=present 时存在。 */
  ok?: boolean;
  stepCount?: number;
  failedSteps?: HandoffGateFailure[];
  /** 仅 status=present：current / stale / unknown。 */
  applicability?: HandoffGateApplicability;
  /** 报告记录的完整 HEAD；旧报告或非 git 生成的报告为 null。 */
  reportHead?: string | null;
  /** 报告记录的（排除报告文件后的）工作区哈希；旧报告或非 git 生成时为 null。 */
  reportWorktreeHash?: string | null;
  /** 报告生成时间；旧报告为 null。 */
  ranAt?: string | null;
  /** 仅可比较时：当前完整 HEAD，供展示“当前”短 SHA。 */
  currentHead?: string | null;
  /** 仅可比较时：报告工作区哈希与当前是否不同。 */
  worktreeChanged?: boolean;
}

/** 命令层取到的当前代码状态；缺一不可比较。 */
export interface HandoffGateComparison {
  head: string;
  worktreeHash: string;
}

export interface HandoffOriginFact {
  present: boolean;
  upstream: string | null;
  ahead: number | null;
  behind: number | null;
}

export interface HandoffConfigFact {
  project: string;
  kitVersion: string;
}

export interface HandoffUnverifiedItem {
  file: string;
  firstLine: string;
}

export interface HandoffFacts {
  /** 项目根绝对路径。 */
  dir: string;
  branch: string;
  head: string;
  lastCommit: string;
  dirtyCount: number;
  origin: HandoffOriginFact;
  config: HandoffConfigFact;
  gate: HandoffGateFact;
  unverified: HandoffUnverifiedItem[];
}

function firstSubstantiveLine(content: string): string | undefined {
  for (const raw of content.split(/\r?\n/)) {
    let line = raw.trim();
    if (line === '') continue;
    if (/^#{1,6}\s/.test(line)) continue;
    line = line.replace(/^[-*+]\s+/, '').trim();
    line = line.replace(/^\d+[.)]\s+/, '').trim();
    if (line === '') continue;
    // 复用 sections 的占位判定：单行交给 hasSubstantiveContent，避免两套“无”清单。
    if (hasSubstantiveContent(line)) return line;
  }
  return undefined;
}

/**
 * 扫描一份 Markdown 的“未验证”节（标题按包含匹配）。
 * 没有该节、或节内只有空行/子标题/“无”之类占位 → undefined。
 */
export function scanUnverifiedText(text: string): { firstLine: string } | undefined {
  let body = text;
  let bodyStartLine = 1;
  try {
    const frontMatter = parseFrontMatter(text);
    body = frontMatter.body;
    bodyStartLine = frontMatter.bodyStartLine;
  } catch {
    // 交付记录可能没有 front matter；退化为扫描全文，不因格式问题漏掉事实。
  }

  const section = findSection(splitSections(body, bodyStartLine), '未验证');
  if (section === undefined) return undefined;
  if (!hasSubstantiveContent(section.content)) return undefined;
  const firstLine = firstSubstantiveLine(section.content);
  return firstLine === undefined ? undefined : { firstLine };
}

/**
 * 解析闸门报告（`gate-latest.json`）中 handoff 需要的事实。
 * 格式不对只返回 invalid，不让交接命令失败；读取失败由命令层传 unreadable。
 *
 * 旧报告（v1.0，无 head/worktreeHash 等字段）仍按 present 读取，
 * 但 applicability 为 unknown——不能把未绑定的旧结果当成当前通过。
 */
export function parseGateReportFact(
  text: string,
  path: string,
  current?: HandoffGateComparison,
): HandoffGateFact {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { path, status: 'invalid' };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { path, status: 'invalid' };
  }
  const record = parsed as Record<string, unknown>;
  if (typeof record.ok !== 'boolean' || !Array.isArray(record.steps)) {
    return { path, status: 'invalid' };
  }

  const failedSteps: HandoffGateFailure[] = [];
  for (const rawStep of record.steps) {
    if (rawStep === null || typeof rawStep !== 'object' || Array.isArray(rawStep)) {
      return { path, status: 'invalid' };
    }
    const step = rawStep as Record<string, unknown>;
    if (typeof step.id !== 'string' || step.id.trim() === '') return { path, status: 'invalid' };
    if (typeof step.name !== 'string') return { path, status: 'invalid' };
    if (step.status === 'failed') failedSteps.push({ id: step.id, name: step.name });
  }

  const reportHead = presentString(record.head);
  const reportWorktreeHash = presentString(record.worktreeHash);
  const ranAt = presentString(record.ranAt);

  const fact: HandoffGateFact = {
    path,
    status: 'present',
    ok: record.ok,
    stepCount: record.steps.length,
    failedSteps,
    applicability: 'unknown',
    reportHead,
    reportWorktreeHash,
    ranAt,
  };

  if (reportHead !== null && reportWorktreeHash !== null && current !== undefined) {
    const worktreeChanged = current.worktreeHash !== reportWorktreeHash;
    fact.currentHead = current.head;
    fact.worktreeChanged = worktreeChanged;
    fact.applicability =
      current.head === reportHead && !worktreeChanged ? 'current' : 'stale';
  }
  return fact;
}

/** 报告可选绑定字段：非空字符串才算存在；旧报告缺失时为 null。 */
function presentString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function renderOriginLine(origin: HandoffOriginFact): string {
  if (!origin.present) return '- origin：无';
  return '- origin：有';
}

function renderAheadBehind(origin: HandoffOriginFact): string {
  if (!origin.present) return '- 领先/落后：无法计算（无 origin）';
  if (
    origin.upstream === null ||
    origin.ahead === null ||
    origin.behind === null
  ) {
    return '- 领先/落后：无法计算（当前分支没有上游）';
  }
  return `- 领先/落后：ahead ${origin.ahead}、behind ${origin.behind}（${origin.upstream}）`;
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

/** 适用性只陈述比较结果，不替读者下“能否放行”的判断。 */
function renderApplicabilityLine(gate: HandoffGateFact): string {
  switch (gate.applicability) {
    case 'current':
      return '- 适用性：当前';
    case 'stale': {
      const reportHead = gate.reportHead ?? null;
      const currentHead = gate.currentHead ?? null;
      const headChanged =
        reportHead !== null && currentHead !== null && reportHead !== currentHead;
      const reasons: string[] = [];
      if (headChanged) {
        reasons.push(`报告 HEAD ${shortSha(reportHead)}，当前 ${shortSha(currentHead)}`);
      }
      if (gate.worktreeChanged === true) reasons.push('工作区已变化');
      else if (headChanged) reasons.push('工作区未变化');
      return `- 适用性：过期（${reasons.join('；')}）`;
    }
    default:
      return gate.reportHead === null || gate.reportHead === undefined
        ? '- 适用性：无法判断（旧报告未绑定 HEAD）'
        : '- 适用性：无法判断（报告未绑定完整代码状态）';
  }
}

function renderGateLines(gate: HandoffGateFact): string[] {
  switch (gate.status) {
    case 'missing':
      return ['- 无记录'];
    case 'unreadable':
      return [`- 无记录（${gate.path} 无法读取）`];
    case 'invalid':
      return [`- 无记录（${gate.path} 无法解析）`];
    case 'present': {
      const failed = gate.failedSteps ?? [];
      const failedText =
        failed.length === 0 ? '无' : failed.map((step) => `${step.id}（${step.name}）`).join('、');
      return [
        `- 结果：${gate.ok === true ? 'passed' : 'failed'}`,
        `- 步骤数：${gate.stepCount ?? 0}`,
        `- 失败步骤：${failedText}`,
        `- 报告 HEAD：${
          gate.reportHead === null || gate.reportHead === undefined
            ? '未记录'
            : shortSha(gate.reportHead)
        }`,
        renderApplicabilityLine(gate),
      ];
    }
  }
}

function renderUnverifiedLines(items: readonly HandoffUnverifiedItem[]): string[] {
  if (items.length === 0) return ['- 无'];
  return items.map((item) => `- ${item.file}：${item.firstLine}`);
}

/**
 * 渲染交接 Markdown：front matter + 事实各节 + 两个留空标题。
 * 固定格式、不含当前时间；同一事实输入逐字一致。
 */
export function renderHandoffMarkdown(facts: HandoffFacts): string {
  const lines = [
    '---',
    'title: 任务交接',
    'doc_type: handoff',
    'status: DRAFT',
    '---',
    '',
    '# 任务交接',
    '',
    '## 仓库事实',
    '',
    `- 目录：${facts.dir}`,
    `- 分支：${facts.branch}`,
    `- HEAD：${facts.head}`,
    `- 最近提交：${facts.lastCommit}`,
    renderOriginLine(facts.origin),
    renderAheadBehind(facts.origin),
    `- 工作区改动：${facts.dirtyCount} 项`,
    '',
    '## 配置',
    '',
    `- 项目：${facts.config.project}`,
    `- 启动包版本：${facts.config.kitVersion}`,
    '',
    '## 最近闸门',
    '',
    ...renderGateLines(facts.gate),
    '',
    '## 未验证项',
    '',
    ...renderUnverifiedLines(facts.unverified),
    '',
    '## 判断（留空）',
    '',
    '## 下一步（留空）',
  ];
  return `${lines.join('\n')}\n`;
}
