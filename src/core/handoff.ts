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

export interface HandoffGateFact {
  path: string;
  status: HandoffGateStatus;
  /** 仅 status=present 时存在。 */
  ok?: boolean;
  stepCount?: number;
  failedSteps?: HandoffGateFailure[];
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
 */
export function parseGateReportFact(text: string, path: string): HandoffGateFact {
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

  return {
    path,
    status: 'present',
    ok: record.ok,
    stepCount: record.steps.length,
    failedSteps,
  };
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
