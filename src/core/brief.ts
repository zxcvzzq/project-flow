/**
 * `brief` 的纯核心：任务包 v0.1（输入）解析 + 确定性 Markdown 渲染。
 *
 * 这里不读文件、不打印、不退出；IO 与退出码都在 `src/commands/brief.ts`。
 * 渲染只依赖任务包与可选角色卡正文：不写当前时间、不依赖文件系统遍历顺序，
 * 同一输入两次输出逐字一致。
 */

import { TaskPackageError, parseTaskPackageJson } from './task-package.ts';
import type { TaskPackageDocImpact, TaskPackageParseResult } from './task-package.ts';

/** 经验注入预算：只取候选前 3 条。 */
export const MAX_EXPERIENCE_CANDIDATES = 3;

/** 任务包 v0.1 允许的角色（DESIGN §6.2）。 */
export const ROLE_VALUES = ['auditor', 'builder', 'reviewer', 'ops'] as const;
export type BriefRole = (typeof ROLE_VALUES)[number];

export interface BriefCriterion {
  id: string;
  statement?: string;
  evidence?: string;
}

export interface BriefReading {
  path: string;
  section?: string;
}

export interface BriefRepo {
  path?: string;
  head?: string;
}

export interface BriefAccess {
  readOnly?: boolean;
  allowedPaths?: string[];
  forbiddenPaths?: string[];
}

export interface BriefOutputSchema {
  columns?: string[];
  sections?: string[];
  maxWords?: number;
}

export interface BriefReview {
  reviewer?: string;
  level?: string;
}

export interface BriefExperienceCandidate {
  id?: string;
  hit?: string;
  rule?: string;
  why?: string;
  evidence?: string;
}

export interface BriefExperienceRejection {
  id?: string;
  reason?: string;
}

export interface BriefExperienceAddition {
  id?: string;
  reason?: string;
}

export interface BriefExperience {
  /** 项目库/通用库检索结论；有 note 时任务书先展示检索记录，再展示候选。 */
  note?: string;
  candidates?: BriefExperienceCandidate[];
  rejected?: BriefExperienceRejection[];
  added?: BriefExperienceAddition[];
}

export interface BriefTaskPackage {
  id: string;
  title?: string;
  role: BriefRole;
  objective: string;
  nonGoals?: string[];
  repo?: BriefRepo;
  access?: BriefAccess;
  requiredReading?: BriefReading[];
  risk?: string;
  criteria: BriefCriterion[];
  redLines?: string[];
  outputSchema?: BriefOutputSchema;
  review?: BriefReview;
  experience?: BriefExperience;
  /** 任务包 `doc_impact`：只由共享解析器产出，渲染不重新校验。 */
  docImpact?: TaskPackageDocImpact;
  planVersion?: number;
}

export interface BriefParseResult {
  task: BriefTaskPackage;
  /** 共享解析器返回的迁移/冲突警告；命令层原样写 stderr。 */
  warnings: string[];
}

/** 任务包解析/校验失败；消息必须点名出问题的字段。 */
export class BriefPackageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BriefPackageError';
  }
}

export interface BriefRoleCard {
  /** 展示在 `## 角色卡（<path>）` 标题里的路径（显式参数原样，缺省时为绝对路径）。 */
  path: string;
  /** 角色卡正文，逐字引用（渲染时只去掉末尾换行，便于确定性地拼节）。 */
  content: string;
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireObject(value: unknown, field: string): JsonObject {
  if (!isObject(value)) {
    throw new BriefPackageError(`任务包字段 ${field} 必须是对象。`);
  }
  return value;
}

function has(record: JsonObject, key: string): boolean {
  return Object.hasOwn(record, key);
}

function stringField(value: unknown, field: string): string {
  if (typeof value !== 'string') {
    throw new BriefPackageError(`任务包字段 ${field} 必须是字符串。`);
  }
  return value.trim();
}

function nonEmptyStringField(value: unknown, field: string): string {
  const text = stringField(value, field);
  if (text === '') {
    throw new BriefPackageError(`任务包字段 ${field} 必须是非空字符串。`);
  }
  return text;
}

function optionalStringField(record: JsonObject, key: string, field: string): string | undefined {
  if (!has(record, key)) return undefined;
  return stringField(record[key], field);
}

function optionalNonEmptyStringField(
  record: JsonObject,
  key: string,
  field: string,
): string | undefined {
  if (!has(record, key)) return undefined;
  return nonEmptyStringField(record[key], field);
}

function stringListField(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    throw new BriefPackageError(`任务包字段 ${field} 必须是字符串数组。`);
  }
  return value.map((item, index) => {
    if (typeof item !== 'string' || item.trim() === '') {
      throw new BriefPackageError(`任务包字段 ${field}[${index}] 必须是非空字符串。`);
    }
    return item.trim();
  });
}

function optionalStringListField(
  record: JsonObject,
  key: string,
  field: string,
): string[] | undefined {
  if (!has(record, key)) return undefined;
  return stringListField(record[key], field);
}

function parseRepo(value: unknown): BriefRepo {
  const record = requireObject(value, 'repo');
  const repo: BriefRepo = {};
  const path = optionalNonEmptyStringField(record, 'path', 'repo.path');
  const head = optionalNonEmptyStringField(record, 'head', 'repo.head');
  if (path !== undefined) repo.path = path;
  if (head !== undefined) repo.head = head;
  return repo;
}

function parseRequiredReading(value: unknown): BriefReading[] {
  if (!Array.isArray(value)) {
    throw new BriefPackageError('任务包字段 required_reading 必须是数组。');
  }
  return value.map((item, index) => {
    const record = requireObject(item, `required_reading[${index}]`);
    const reading: BriefReading = {
      path: nonEmptyStringField(record.path, `required_reading[${index}].path`),
    };
    const section = optionalStringField(record, 'section', `required_reading[${index}].section`);
    if (section !== undefined) reading.section = section;
    return reading;
  });
}

function parseOutputSchema(value: unknown): BriefOutputSchema {
  const record = requireObject(value, 'output_schema');
  const schema: BriefOutputSchema = {};
  const columns = optionalStringListField(record, 'columns', 'output_schema.columns');
  const sections = optionalStringListField(record, 'sections', 'output_schema.sections');
  if (columns !== undefined) schema.columns = columns;
  if (sections !== undefined) schema.sections = sections;
  if (has(record, 'max_words')) {
    const maxWords = record.max_words;
    if (typeof maxWords !== 'number' || !Number.isInteger(maxWords) || maxWords <= 0) {
      throw new BriefPackageError('任务包字段 output_schema.max_words 必须是正整数。');
    }
    schema.maxWords = maxWords;
  }
  return schema;
}

function parseCandidate(value: unknown, field: string): BriefExperienceCandidate {
  const record = requireObject(value, field);
  const candidate: BriefExperienceCandidate = {};
  for (const key of ['id', 'hit', 'rule', 'why', 'evidence'] as const) {
    const text = optionalStringField(record, key, `${field}.${key}`);
    if (text !== undefined) candidate[key] = text;
  }
  return candidate;
}

function parseRejection(value: unknown, field: string): BriefExperienceRejection {
  const record = requireObject(value, field);
  const rejection: BriefExperienceRejection = {};
  for (const key of ['id', 'reason'] as const) {
    const text = optionalStringField(record, key, `${field}.${key}`);
    if (text !== undefined) rejection[key] = text;
  }
  return rejection;
}

function parseAddition(value: unknown, field: string): BriefExperienceAddition {
  const record = requireObject(value, field);
  const addition: BriefExperienceAddition = {};
  for (const key of ['id', 'reason'] as const) {
    const text = optionalStringField(record, key, `${field}.${key}`);
    if (text !== undefined) addition[key] = text;
  }
  return addition;
}

function parseExperience(value: unknown): BriefExperience {
  const record = requireObject(value, 'experience');
  const experience: BriefExperience = {};

  const note = optionalStringField(record, 'note', 'experience.note');
  if (note !== undefined) experience.note = note;

  if (has(record, 'candidates')) {
    if (!Array.isArray(record.candidates)) {
      throw new BriefPackageError('任务包字段 experience.candidates 必须是数组。');
    }
    experience.candidates = record.candidates.map((item, index) =>
      parseCandidate(item, `experience.candidates[${index}]`),
    );
  }
  if (has(record, 'rejected')) {
    if (!Array.isArray(record.rejected)) {
      throw new BriefPackageError('任务包字段 experience.rejected 必须是数组。');
    }
    experience.rejected = record.rejected.map((item, index) =>
      parseRejection(item, `experience.rejected[${index}]`),
    );
  }
  if (has(record, 'added')) {
    if (!Array.isArray(record.added)) {
      throw new BriefPackageError('任务包字段 experience.added 必须是数组。');
    }
    experience.added = record.added.map((item, index) =>
      parseAddition(item, `experience.added[${index}]`),
    );
  }
  return experience;
}

/**
 * 解析任务包 v0.1。
 *
 * 共享解析器负责 `id`/`criteria`/`access`/`review` 归一（顶层扁平优先，
 * 旧嵌套可读并返回迁移/冲突警告）；这里只解析 brief 专有字段。
 * 必填：`id`、`role`、`objective`、`criteria`（非空，每条有 `id`）。
 * 类型不对、必填缺失、role 不在枚举内都抛 `BriefPackageError`，消息点名字段；
 * 未知字段忽略，不猜测意图、不回落默认值。
 */
export function parseBriefTaskPackage(text: string): BriefParseResult {
  let parsed: TaskPackageParseResult;
  try {
    parsed = parseTaskPackageJson(text);
  } catch (error) {
    if (error instanceof TaskPackageError) {
      throw new BriefPackageError(error.message);
    }
    throw error;
  }
  const { raw, task: common, warnings } = parsed;

  const roleText = nonEmptyStringField(raw.role, 'role');
  if (!(ROLE_VALUES as readonly string[]).includes(roleText)) {
    throw new BriefPackageError(
      `任务包字段 role 必须是 ${ROLE_VALUES.join('、')} 之一。`,
    );
  }
  const role = roleText as BriefRole;
  const objective = nonEmptyStringField(raw.objective, 'objective');

  const task: BriefTaskPackage = {
    id: common.id,
    role,
    objective,
    criteria: common.criteria,
  };

  if (common.title !== undefined) {
    if (common.title === '') {
      throw new BriefPackageError('任务包字段 title 必须是非空字符串。');
    }
    task.title = common.title;
  }

  const nonGoals = optionalStringListField(raw, 'non_goals', 'non_goals');
  if (nonGoals !== undefined) task.nonGoals = nonGoals;

  if (has(raw, 'repo')) task.repo = parseRepo(raw.repo);
  if (has(raw, 'required_reading')) {
    task.requiredReading = parseRequiredReading(raw.required_reading);
  }

  const risk = optionalNonEmptyStringField(raw, 'risk', 'risk');
  if (risk !== undefined) task.risk = risk;

  const redLines = optionalStringListField(raw, 'red_lines', 'red_lines');
  if (redLines !== undefined) task.redLines = redLines;

  if (has(raw, 'output_schema')) task.outputSchema = parseOutputSchema(raw.output_schema);

  // 渲染层继续用 access/review 内部结构；输入已在共享解析器归一，不存在第二套路径。
  const access: BriefAccess = {};
  if (common.readOnly !== undefined) access.readOnly = common.readOnly;
  if (common.allowedPaths !== undefined) access.allowedPaths = common.allowedPaths;
  if (common.forbiddenPaths !== undefined) access.forbiddenPaths = common.forbiddenPaths;
  if (Object.keys(access).length > 0 || has(raw, 'access')) task.access = access;

  const review: BriefReview = {};
  if (common.reviewer !== undefined) review.reviewer = common.reviewer;
  if (common.reviewLevel !== undefined) review.level = common.reviewLevel;
  if (Object.keys(review).length > 0 || has(raw, 'review')) task.review = review;

  if (has(raw, 'experience')) task.experience = parseExperience(raw.experience);

  if (common.docImpact !== undefined) task.docImpact = common.docImpact;

  if (has(raw, 'plan_version')) {
    const planVersion = raw.plan_version;
    if (typeof planVersion !== 'number' || !Number.isFinite(planVersion)) {
      throw new BriefPackageError('任务包字段 plan_version 必须是数字。');
    }
    task.planVersion = planVersion;
  }

  return { task, warnings };
}

/** 兼容入口：只返回任务包；需要迁移警告时用 parseBriefTaskPackage。 */
export function parseBriefTask(text: string): BriefTaskPackage {
  return parseBriefTaskPackage(text).task;
}

const PLACEHOLDER = '待填';
const REVIEWER_PLACEHOLDER = '待指定';

function definedText(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text === undefined || text === '' ? undefined : text;
}

/** 单行文本兜底：缺省/空白写“待填”，换行压成空格。 */
function inline(value: string | undefined): string {
  return (definedText(value) ?? PLACEHOLDER).replace(/\r?\n/g, ' ');
}

/** Markdown 表格单元格：压平换行并转义竖线。 */
function tableCell(value: string | undefined): string {
  return inline(value).replace(/\|/g, '\\|');
}

function joinItems(values: string[] | undefined): string {
  const items = (values ?? []).map((item) => item.trim()).filter(Boolean);
  return items.length === 0 ? PLACEHOLDER : items.join('、');
}

function listOrPlaceholder(values: string[] | undefined): string[] {
  const items = (values ?? []).map((item) => item.trim()).filter(Boolean);
  return items.length === 0 ? [`- ${PLACEHOLDER}`] : items.map((item) => `- ${item}`);
}

/** front matter 标量：只在可能破坏 YAML 时加双引号。 */
function yamlScalar(value: string): string {
  if (value === '') return '""';
  if (/[:#\[\]{}&*!|>'"%@`]/.test(value) || /^\s|\s$/.test(value)) {
    return JSON.stringify(value);
  }
  return value;
}

function renderFrontMatter(task: BriefTaskPackage): string {
  return [
    '---',
    `title: ${yamlScalar(`任务单 · ${task.id}`)}`,
    'doc_type: task',
    'status: READY',
    'owner: 待分配',
    `reviewer: ${yamlScalar(definedText(task.review?.reviewer) ?? REVIEWER_PLACEHOLDER)}`,
    `verified_against: ${yamlScalar(definedText(task.repo?.head) ?? PLACEHOLDER)}`,
    `risk: ${yamlScalar(definedText(task.risk) ?? PLACEHOLDER)}`,
    '---',
  ].join('\n');
}

function renderBasicInfo(task: BriefTaskPackage): string {
  const readings = task.requiredReading ?? [];
  return [
    '## 基本信息',
    '',
    `- 角色：${definedText(task.role) ?? PLACEHOLDER}`,
    `- 审查人：${definedText(task.review?.reviewer) ?? REVIEWER_PLACEHOLDER}`,
    `- 审查等级：${definedText(task.review?.level) ?? PLACEHOLDER}`,
    `- 仓库：${definedText(task.repo?.path) ?? PLACEHOLDER}`,
    `- HEAD：${definedText(task.repo?.head) ?? PLACEHOLDER}`,
    `- 只读：${renderReadOnly(task.access?.readOnly)}`,
    `- 允许路径：${joinItems(task.access?.allowedPaths)}`,
    `- 禁止路径：${joinItems(task.access?.forbiddenPaths)}`,
    `- 风险：${definedText(task.risk) ?? PLACEHOLDER}`,
    '',
    '### 必读片段',
    '',
    ...(readings.length === 0
      ? [`- ${PLACEHOLDER}`]
      : readings.map(
          (reading) =>
            `- ${inline(reading.path)}${definedText(reading.section) === undefined ? '' : `（${inline(reading.section)}）`}`,
        )),
  ].join('\n');
}

function renderReadOnly(value: boolean | undefined): string {
  if (value === undefined) return PLACEHOLDER;
  return value ? '是' : '否';
}

function renderGoals(task: BriefTaskPackage): string {
  return [
    '## 目标与非目标',
    '',
    '### 目标',
    '',
    inline(task.objective),
    '',
    '### 非目标',
    '',
    ...listOrPlaceholder(task.nonGoals),
  ].join('\n');
}

function renderWorkItems(task: BriefTaskPackage): string {
  const lines = ['## 工作项', ''];
  task.criteria.forEach((criterion, index) => {
    if (index > 0) lines.push('');
    lines.push(`### ${inline(criterion.id)}. ${inline(criterion.statement)}`);
    lines.push('');
    const evidence = definedText(criterion.evidence);
    lines.push(`- 证据：${evidence === undefined ? PLACEHOLDER : `\`${inline(evidence)}\``}`);
  });
  return lines.join('\n');
}

function renderCriteria(task: BriefTaskPackage): string {
  return [
    '## 验收判据',
    '',
    '| ID | 可观察结果 | 证据 |',
    '|---|---|---|',
    ...task.criteria.map(
      (criterion) =>
        `| ${tableCell(criterion.id)} | ${tableCell(criterion.statement)} | ${tableCell(criterion.evidence)} |`,
    ),
  ].join('\n');
}

function renderSelfCheck(): string {
  return [
    '## 施工自检',
    '',
    '开工前逐条作答，不得留空：',
    '',
    '- 权限与范围：待填',
    '- 事务与副作用：待填',
    '- 幂等与并发：待填',
    '- 拒绝路径：待填',
    '- 红线自检：待填',
  ].join('\n');
}

function renderExperience(task: BriefTaskPackage): string {
  const note = definedText(task.experience?.note);
  const candidates = task.experience?.candidates ?? [];
  const rejected = task.experience?.rejected ?? [];
  const added = task.experience?.added ?? [];
  const lines = ['## 经验', ''];

  // 检索记录在前：先说明查过哪些库、结论是什么，再列候选/未采用。
  if (note !== undefined) {
    lines.push('### 检索记录', '', note);
  }

  if (candidates.length === 0) {
    if (note === undefined) {
      lines.push('无命中');
    } else {
      lines.push('', '未注入候选。');
    }
  } else {
    if (note !== undefined) lines.push('');
    candidates.slice(0, MAX_EXPERIENCE_CANDIDATES).forEach((candidate, index) => {
      if (index > 0) lines.push('');
      const id = definedText(candidate.id) ?? `候选 ${index + 1}`;
      const hit = definedText(candidate.hit);
      lines.push(`### ${inline(id)}${hit === undefined ? '' : `（命中：${inline(hit)}）`}`);
      lines.push('');
      lines.push(`- 规则：${inline(candidate.rule)}`);
      lines.push(`- 为什么：${inline(candidate.why)}`);
      lines.push(`- 证据：${inline(candidate.evidence)}`);
    });
  }

  if (rejected.length > 0) {
    lines.push('', '### 未采用', '');
    for (const item of rejected) {
      lines.push(`- ${inline(item.id)}：${inline(item.reason)}`);
    }
  }
  if (added.length > 0) {
    lines.push('', '### 本次新增', '');
    for (const item of added) {
      lines.push(`- ${inline(item.id)}：${inline(item.reason)}`);
    }
  }
  return lines.join('\n');
}

/**
 * `## 文档影响`：有 update 逐条列出，有 note 显示说明；未声明写“未声明”。
 *
 * 未声明的 stderr warning 在命令层，不写进任务书正文；渲染只依赖任务包，确定性。
 */
function renderDocImpact(task: BriefTaskPackage): string {
  const update = task.docImpact?.update ?? [];
  const note = definedText(task.docImpact?.note);
  if (update.length === 0 && note === undefined) {
    return ['## 文档影响', '', '未声明'].join('\n');
  }
  const lines = ['## 文档影响', ''];
  for (const path of update) {
    lines.push(`- 需更新：\`${inline(path)}\``);
  }
  if (note !== undefined) {
    lines.push(`- 说明：${inline(note)}`);
  }
  return lines.join('\n');
}

function renderRoleCard(roleCard: BriefRoleCard): string {
  // 只去掉末尾换行，便于确定性拼节；正文其余字符（含行尾空格）原样保留。
  return [`## 角色卡（${roleCard.path}）`, '', roleCard.content.replace(/\n+$/, '')].join('\n');
}

function renderRedLines(task: BriefTaskPackage): string {
  const redLines = (task.redLines ?? []).map((item) => item.trim()).filter(Boolean);
  const items = redLines.length === 0 ? [`- [ ] ${PLACEHOLDER}`] : redLines.map((item) => `- [ ] ${item}`);
  return [
    '## 红线自检',
    '',
    '逐条确认未触碰；命中任一条即停止并上报：',
    '',
    ...items,
  ].join('\n');
}

function renderOutputSchema(task: BriefTaskPackage): string {
  const columns = (task.outputSchema?.columns ?? []).map((item) => item.trim()).filter(Boolean);
  const sections = (task.outputSchema?.sections ?? []).map((item) => item.trim()).filter(Boolean);
  const maxWords = task.outputSchema?.maxWords;
  return [
    '## 输出 schema',
    '',
    `- 表格列：${columns.length === 0 ? '判据 | 结论 | 证据' : columns.join(' | ')}`,
    `- 固定节：${sections.length === 0 ? '改动文件、验证证据、未验证、经验系统交付检查' : sections.join('、')}`,
    `- 字数上限：${maxWords === undefined ? PLACEHOLDER : String(maxWords)}`,
  ].join('\n');
}

function renderVerificationPlan(): string {
  return [
    '## 验证计划',
    '',
    '- 静态检查：按仓库既有命令执行（待填）',
    '- 单元/集成：逐条判据给出命令与退出码（待填）',
    '- 负向用例：非法输入应 exit 2 且不打印堆栈（待填）',
    '- 未验证：列出未覆盖的环境与场景（待填）',
  ].join('\n');
}

function renderDelivery(task: BriefTaskPackage): string {
  return [
    '## 交付方式',
    '',
    `- 交付记录：docs/engineering/tasks/交付-${inline(task.id)}.md`,
    '- 交审查人复核；不要 git add / commit / push',
    '- 报回：改动文件、命令与退出码、未验证项、偏离',
  ].join('\n');
}

/**
 * 渲染任务书。固定顺序：front matter → 标题 → 基本信息 → 目标与非目标 → 工作项
 * → 验收判据 → 施工自检 → 经验 → 文档影响 →（角色卡）→ 红线自检 → 输出 schema
 * → 验证计划 → 交付方式。
 *
 * 角色卡是唯一可选的整节；不传时没有 `## 角色卡`，也不留空节。
 */
export function renderBrief(task: BriefTaskPackage, roleCard?: BriefRoleCard): string {
  const heading = `# 任务单 · ${inline(task.id)}${definedText(task.title) === undefined ? '' : ` ${inline(task.title)}`}`;
  const parts = [
    renderFrontMatter(task),
    heading,
    renderBasicInfo(task),
    renderGoals(task),
    renderWorkItems(task),
    renderCriteria(task),
    renderSelfCheck(),
    renderExperience(task),
    renderDocImpact(task),
  ];
  if (roleCard !== undefined) {
    parts.push(renderRoleCard(roleCard));
  }
  parts.push(
    renderRedLines(task),
    renderOutputSchema(task),
    renderVerificationPlan(),
    renderDelivery(task),
  );
  return `${parts.join('\n\n')}\n`;
}
