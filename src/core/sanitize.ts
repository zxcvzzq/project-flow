/**
 * 操作者经验库的脱敏扫描：纯函数，只检查文本，不读文件、不改内容。
 *
 * 规则（任务判据 H4）：
 * - 绝对路径：`/Users`、`/home`、`/private`、`/var`、`/opt`、`/srv`、`/Volumes`；
 * - Windows 盘符路径；
 * - IPv4（`127.0.0.1` 除外）；
 * - 邮箱；
 * - 非 localhost 的 http(s) URL（`localhost` / `127.0.0.1` / `[::1]` 视为本地）；
 * - 16 位以上连续 hex / UUID。
 *
 * 正常中文、代码路径（如 `src/core/score.ts`）与技术词不应命中；命中逐条返回，
 * 由命令层列出并退出 1，`--allow-unsafe` 显式覆盖。
 */

import type { LessonField, LessonFinding } from './lesson.ts';

export type SensitiveKind =
  | 'absolute-path'
  | 'windows-path'
  | 'ipv4'
  | 'email'
  | 'url'
  | 'hex';

export interface SensitiveHit {
  field: LessonField;
  kind: SensitiveKind;
  /** 人类可读类型名，如「绝对路径」。 */
  label: string;
  /** 命中的原文（已去掉两端空白与常见标点）。 */
  match: string;
}

export const SENSITIVE_KIND_LABELS: Record<SensitiveKind, string> = {
  'absolute-path': '绝对路径',
  'windows-path': 'Windows 盘符路径',
  ipv4: 'IPv4 地址',
  email: '邮箱',
  url: '非本地 URL',
  hex: '长十六进制串/UUID',
};

const FIELD_VALUES: readonly LessonField[] = [
  '触发信号',
  '一句话结论',
  '证据',
  '适用范围',
  '失效条件',
  '复核日期',
];

function findingText(finding: LessonFinding, field: LessonField): string {
  switch (field) {
    case '触发信号':
      return finding.trigger;
    case '一句话结论':
      return finding.conclusion;
    case '证据':
      return finding.evidence;
    case '适用范围':
      return finding.scope;
    case '失效条件':
      return finding.invalidation;
    case '复核日期':
      return finding.reviewDate;
  }
}

function isIpv4(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false;
    if (Number(part) > 255) return false;
  }
  return true;
}

function isLocalUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
  } catch {
    // 解析不了就按非本地处理，宁可多提示一次。
    return false;
  }
}

interface PatternSpec {
  kind: SensitiveKind;
  pattern: RegExp;
  accept?: (value: string) => boolean;
}

/** 每次扫描新建正则，避免 `g` 正则的 lastIndex 状态串场。 */
function patterns(): PatternSpec[] {
  return [
    {
      kind: 'absolute-path',
      pattern:
        /(?<![\w.-])\/(?:Users|home|private|var|opt|srv|Volumes)(?![A-Za-z0-9_-])(?:\/[^\s，。；、,;:：)）"'`\]】」』]*)*/g,
    },
    {
      kind: 'windows-path',
      pattern:
        /(?<![A-Za-z0-9_])[A-Za-z]:[\\/][^\s，。；、,;:：)）"'`\]】」』]*/g,
    },
    {
      kind: 'ipv4',
      pattern: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
      accept: (value) => isIpv4(value) && value !== '127.0.0.1',
    },
    {
      kind: 'email',
      pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    },
    {
      kind: 'url',
      pattern: /https?:\/\/[^\s，。；、,;:：)）"'`\]】」』]+/gi,
      accept: (value) => !isLocalUrl(value),
    },
    {
      kind: 'hex',
      pattern:
        /(?:\b[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}\b)|(?:\b[0-9a-fA-F]{16,}\b)/g,
    },
  ];
}

/** 扫描一个字段；按出现位置排序，同一类型同一原文只留一条。 */
export function scanSensitiveText(field: LessonField, text: string): SensitiveHit[] {
  interface Positioned {
    index: number;
    order: number;
    hit: SensitiveHit;
  }
  const found: Positioned[] = [];
  let order = 0;

  for (const spec of patterns()) {
    order += 1;
    for (const matched of text.matchAll(spec.pattern)) {
      const raw = matched[0];
      if (raw === '') continue;
      if (spec.accept !== undefined && !spec.accept(raw)) continue;
      found.push({
        index: matched.index ?? 0,
        order,
        hit: {
          field,
          kind: spec.kind,
          label: SENSITIVE_KIND_LABELS[spec.kind],
          match: raw,
        },
      });
    }
  }

  found.sort((left, right) => left.index - right.index || left.order - right.order);
  const seen = new Set<string>();
  const hits: SensitiveHit[] = [];
  for (const item of found) {
    const key = `${item.hit.kind}\u0000${item.hit.match}`;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push(item.hit);
  }
  return hits;
}

/** 扫描「本次发现」六字段；顺序固定为回执字段顺序。 */
export function scanSensitiveFinding(finding: LessonFinding): SensitiveHit[] {
  const hits: SensitiveHit[] = [];
  for (const field of FIELD_VALUES) {
    hits.push(...scanSensitiveText(field, findingText(finding, field)));
  }
  return hits;
}

/** 人类可读命中行：`- 字段「证据」类型「绝对路径」：/Users/...`。 */
export function formatSensitiveHit(hit: SensitiveHit): string {
  return `- 字段「${hit.field}」类型「${hit.label}」：${hit.match}`;
}

export function formatSensitiveHits(hits: readonly SensitiveHit[]): string[] {
  return hits.map((hit) => formatSensitiveHit(hit));
}
