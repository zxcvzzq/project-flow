/**
 * Sanitizing scan for the operator experience library: pure functions that only
 * inspect text; no file reads and no content changes.
 *
 * Rules (task criterion H4):
 * - absolute paths: `/Users`, `/home`, `/private`, `/var`, `/opt`, `/srv`, `/Volumes`;
 * - Windows drive paths;
 * - IPv4 (except `127.0.0.1`);
 * - email addresses;
 * - http(s) URLs whose host is not localhost (`localhost` / `127.0.0.1` / `[::1]` count as local);
 * - hex runs of 16+ characters / UUIDs.
 *
 * Ordinary prose, code paths (such as `src/core/score.ts`) and technical terms
 * should not match; hits are returned one by one, listed by the command layer
 * before exiting 1 unless `--allow-unsafe` overrides.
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
  /** Human-readable kind name, such as "absolute path". */
  label: string;
  /** Matched text (leading/trailing whitespace and common punctuation removed). */
  match: string;
}

export const SENSITIVE_KIND_LABELS: Record<SensitiveKind, string> = {
  'absolute-path': 'absolute path',
  'windows-path': 'Windows drive path',
  ipv4: 'IPv4 address',
  email: 'email address',
  url: 'non-local URL',
  hex: 'long hex string/UUID',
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
    // If it cannot be parsed, treat it as non-local; a false positive is better than a miss.
    return false;
  }
}

interface PatternSpec {
  kind: SensitiveKind;
  pattern: RegExp;
  accept?: (value: string) => boolean;
}

/** Build fresh regexes per scan so `g` regex lastIndex state cannot leak between calls. */
function patterns(): PatternSpec[] {
  return [
    {
      kind: 'absolute-path',
      pattern:
        /(?<![\w.-])\/(?:Users|home|private|var|opt|srv|Volumes)(?![A-Za-z0-9_-])(?:\/[^\s，。；、,;:：)）"'\`\]】」』]*)*/g,
    },
    {
      kind: 'windows-path',
      pattern:
        /(?<![A-Za-z0-9_])[A-Za-z]:[\\/][^\s，。；、,;:：)）"'\`\]】」』]*/g,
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
      pattern: /https?:\/\/[^\s，。；、,;:：)）"'\`\]】」』]+/gi,
      accept: (value) => !isLocalUrl(value),
    },
    {
      kind: 'hex',
      pattern:
        /(?:\b[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}\b)|(?:\b[0-9a-fA-F]{16,}\b)/g,
    },
  ];
}

/** Scan one field; sort by position and keep one hit per kind and text. */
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

/** Scan the six fields of "this discovery"; order follows the receipt field order. */
export function scanSensitiveFinding(finding: LessonFinding): SensitiveHit[] {
  const hits: SensitiveHit[] = [];
  for (const field of FIELD_VALUES) {
    hits.push(...scanSensitiveText(field, findingText(finding, field)));
  }
  return hits;
}

/** Human-readable hit line: `- field "evidence" type "absolute path": /Users/...`. */
export function formatSensitiveHit(hit: SensitiveHit): string {
  return `- field "${hit.field}" type "${hit.label}": ${hit.match}`;
}

export function formatSensitiveHits(hits: readonly SensitiveHit[]): string[] {
  return hits.map((hit) => formatSensitiveHit(hit));
}
