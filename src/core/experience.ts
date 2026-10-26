/**
 * 经验相关共享判据。纯函数：不读文件、不打印、不退出。
 *
 * 两个入口共用同一份判定，避免各写一份后悄悄漂移：
 * - `brief` 传解析后的 `experience` 对象；
 * - `check-return` 传任务包原始 JSON 里的 `experience` 值。
 */

import { LESSON_FIELDS } from './lesson.ts';
import type { LessonField } from './lesson.ts';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 任务包是否留下“经验两库检索记录”。
 *
 * `candidates` / `rejected` / `added` 任一非空数组，或 `note` 为非空白字符串，
 * 即算查过库（候选全被 rejected 也算）。`experience` 不是对象、数组、空数组、
 * 空白 note 都按缺失处理；只给 warning，不改 findings。
 */
export function hasExperienceRecord(experience: unknown): boolean {
  if (!isObject(experience)) return false;
  for (const key of ['candidates', 'rejected', 'added'] as const) {
    const value = experience[key];
    if (Array.isArray(value) && value.length > 0) return true;
  }
  const note = experience.note;
  return typeof note === 'string' && note.trim() !== '';
}

/** 去掉列表符号、标题与句末标点后仍有内容的行（与 `lesson add` 的“无更新”口径一致）。 */
function meaningfulLines(content: string): string[] {
  const lines: string[] = [];
  for (const raw of content.split(/\r?\n/)) {
    let line = raw.trim();
    if (line === '') continue;
    if (/^#{1,6}\s/.test(line)) continue;
    line = line.replace(/^[-*+]\s+/, '').trim();
    line = line.replace(/[。．.;；!！]+$/, '').trim();
    if (line !== '') lines.push(line);
  }
  return lines;
}

const NO_UPDATE_TEXTS = new Set(['无', '无新增', '无新增经验']);

/**
 * `## 本次发现` 是否是显式的“没有新增”。
 *
 * 与 `lesson add` 一致：去掉空白/列表符号/句末标点后只有一行，且该行是
 * `无` / `无新增` / `无新增经验` 或以 `无新增` 开头（如“无新增经验/知识/规则”）。
 */
export function isNoDiscoveryContent(content: string): boolean {
  const lines = meaningfulLines(content);
  if (lines.length !== 1) return false;
  const line = lines[0] ?? '';
  return NO_UPDATE_TEXTS.has(line) || line.startsWith('无新增');
}

/** 六字段行：必须 `-` 开头，字段名后允许中英文冒号，值非空。 */
const DISCOVERY_FIELD_LINE = /^\s*-\s+([^：:\n]+?)\s*[：:]\s*(.*)$/;

/**
 * 按 `lesson add` 的六字段格式检查 `## 本次发现`，返回缺失字段（按 `LESSON_FIELDS` 顺序）。
 *
 * 只认每个字段一行、以 `-` 开头的 `- 字段：值` / `- 字段: 值`；编号列表、无列表符号
 * 或值留空都按缺失处理。同一字段出现多次时取第一处非空值，与 `lesson add` 一致。
 */
export function missingDiscoveryFields(content: string): LessonField[] {
  const seen = new Set<LessonField>();
  for (const line of content.split(/\r?\n/)) {
    const match = DISCOVERY_FIELD_LINE.exec(line);
    if (match === null) continue;
    const label = (match[1] ?? '').trim() as LessonField;
    if (!LESSON_FIELDS.includes(label)) continue;
    if ((match[2] ?? '').trim() === '') continue;
    seen.add(label);
  }
  return LESSON_FIELDS.filter((field) => !seen.has(field));
}
