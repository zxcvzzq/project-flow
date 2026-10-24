/**
 * `score` 命令层：只做文件 IO 与编排；标准/清单解析与计算在 `src/core/`。
 *
 * 错误映射：
 * - 用法/读取/标准解析/清单解析失败 → `ScoreInputError`（CLI 转 exit 2）；
 * - 证据 JSON 非法（含坏 JSON、条目/维度/gate 不合约）→ `EvidenceError`（CLI 转 exit 1）。
 * 不写文件、不打印堆栈、不回落默认权重。
 */

import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { ConfigError, loadFlowConfig } from '../core/config.ts';
import { EvidenceError, computeScore, parseEvidence } from '../core/score.ts';
import type { ParsedEvidence, ScoreReport } from '../core/score.ts';
import {
  CHECKLIST_RELATIVE_PATH,
  ChecklistParseError,
  parseChecklist,
} from '../core/checklist.ts';
import type { Checklist } from '../core/checklist.ts';
import {
  STANDARD_RELATIVE_PATH,
  StandardParseError,
  parseStandard,
} from '../core/standard.ts';
import type { QualityStandard } from '../core/standard.ts';

export class ScoreInputError extends Error {
  readonly path: string | undefined;
  readonly hint: string;

  constructor(message: string, hint: string, path?: string) {
    super(message);
    this.name = 'ScoreInputError';
    this.path = path;
    this.hint = hint;
  }
}

export interface ScoreOptions {
  /** `--evidence` 证据 JSON。 */
  evidencePath: string;
  /** `--standard`；缺省时从 cwd 的 `.flow.json` 定位启动包标准。 */
  standardPath?: string;
  /** `--checklist`；缺省时从 cwd 的 `.flow.json` 定位启动包审计清单。 */
  checklistPath?: string;
  /** 解析相对路径与 `.flow.json` 的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface ScoreResult {
  report: ScoreReport;
  /** 维度名（如 G → 安全），只用于人类可读表，不进入 `--json`。 */
  dimensionNames: Record<string, string>;
}

const EVIDENCE_HINT = '用 --evidence 指向存在的证据 JSON；确认路径拼写。';
const STANDARD_HINT = `用 --standard 显式指定标准 Markdown，或检查 .flow.json 的 kit.path 下是否存在 ${STANDARD_RELATIVE_PATH}。`;
const CHECKLIST_HINT = `用 --checklist 显式指定审计清单 Markdown，或检查 .flow.json 的 kit.path 下是否存在 ${CHECKLIST_RELATIVE_PATH}。`;
const PARSE_HINT =
  '按标准 Markdown 修正：首个一级标题含 vX.Y、### 1.3 权重表含 A—P 16 维且和为 100、### 1.4 等级表连续覆盖 0—100（跳过表头“总分（未取整）”，不空洞/不重叠，最高段含 100）、正文含“总分封顶 67.9”。';
const CHECKLIST_PARSE_HINT =
  '按审计清单 Markdown 修正：只认 ## A. — ## P. 共 16 节，每节至少一条 `- **<维度><数字> …` 条目；ID 全局不重复，且前缀必须与所在节一致。';

function resolveFrom(cwd: string, filePath: string): string {
  return isAbsolute(filePath) ? filePath : resolve(cwd, filePath);
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** 报告绑定的原文哈希：sha256 全量十六进制（64 位小写）。 */
function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function readRequiredFile(absolutePath: string, label: string, hint: string): string {
  let stats: ReturnType<typeof statSync>;
  try {
    stats = statSync(absolutePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new ScoreInputError(`${label}不存在。`, hint, absolutePath);
    }
    throw new ScoreInputError(
      `${label}无法读取${code === undefined ? '' : `（${code}）`}。`,
      hint,
      absolutePath,
    );
  }
  if (!stats.isFile()) {
    throw new ScoreInputError(`${label}不是普通文件。`, hint, absolutePath);
  }
  try {
    return readFileSync(absolutePath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new ScoreInputError(
      `${label}读取失败${code === undefined ? '' : `（${code}）`}。`,
      '确认文件权限后重试；本次未修改任何文件。',
      absolutePath,
    );
  }
}

/** 默认标准：`.flow.json` 的 `kit.path` + `07-基准/基准-软件工程质量标准-v1.0.md`。 */
function defaultStandardPath(cwd: string): string {
  let config;
  try {
    config = loadFlowConfig(cwd);
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new ScoreInputError(
        `无法读取 .flow.json，不能定位默认标准（${error.message}）。`,
        '用 --standard 显式指定标准文件，或修正 .flow.json 后重试。',
        error.path,
      );
    }
    throw error;
  }
  const kitDir = isAbsolute(config.kit.path) ? config.kit.path : resolve(cwd, config.kit.path);
  return join(kitDir, STANDARD_RELATIVE_PATH);
}

/** 默认清单：`.flow.json` 的 `kit.path` + `07-基准/基准-软件工程审计清单-v1.0.md`。 */
function defaultChecklistPath(cwd: string): string {
  let config;
  try {
    config = loadFlowConfig(cwd);
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new ScoreInputError(
        `无法读取 .flow.json，不能定位默认清单（${error.message}）。`,
        '用 --checklist 显式指定审计清单，或修正 .flow.json 后重试。',
        error.path,
      );
    }
    throw error;
  }
  const kitDir = isAbsolute(config.kit.path) ? config.kit.path : resolve(cwd, config.kit.path);
  return join(kitDir, CHECKLIST_RELATIVE_PATH);
}

function wrapEvidenceError(error: EvidenceError, evidencePath: string): EvidenceError {
  return new EvidenceError(`${evidencePath}：${error.message}`, error.path);
}

/**
 * 读证据与标准、解析、计算，返回报告与人类可读表要用的维度名。
 *
 * 先读三个文件（任一读不到 → exit 2），再解析标准/清单（失败 → exit 2），最后校验证据
 * （失败 → exit 1）并计算。证据文件本身不会被修改；标准/清单原文的 sha256 随报告返回。
 */
export function score(options: ScoreOptions): ScoreResult {
  const evidencePath = resolveFrom(options.cwd, options.evidencePath);
  const standardPath =
    options.standardPath !== undefined
      ? resolveFrom(options.cwd, options.standardPath)
      : defaultStandardPath(options.cwd);
  const checklistPath =
    options.checklistPath !== undefined
      ? resolveFrom(options.cwd, options.checklistPath)
      : defaultChecklistPath(options.cwd);

  const evidenceText = readRequiredFile(evidencePath, '证据文件', EVIDENCE_HINT);
  const standardText = readRequiredFile(standardPath, '标准文件', STANDARD_HINT);
  const checklistText = readRequiredFile(checklistPath, '审计清单文件', CHECKLIST_HINT);
  // 哈希绑定的是命令层实际读到的原文（含原始换行），不是解析后的结构。
  const standardHash = sha256Text(standardText);
  const checklistHash = sha256Text(checklistText);

  let standard: QualityStandard;
  try {
    standard = parseStandard(standardText);
  } catch (error) {
    if (error instanceof StandardParseError) {
      throw new ScoreInputError(`标准解析失败：${error.message}`, PARSE_HINT, standardPath);
    }
    throw error;
  }

  let checklist: Checklist;
  try {
    checklist = parseChecklist(checklistText);
  } catch (error) {
    if (error instanceof ChecklistParseError) {
      throw new ScoreInputError(
        `清单解析失败：${error.message}`,
        CHECKLIST_PARSE_HINT,
        checklistPath,
      );
    }
    throw error;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(evidenceText);
  } catch (error) {
    throw new EvidenceError(`证据文件不是合法 JSON：${errorMessage(error)}`, evidencePath);
  }

  let evidence: ParsedEvidence;
  try {
    evidence = parseEvidence(parsed);
  } catch (error) {
    if (error instanceof EvidenceError) throw wrapEvidenceError(error, evidencePath);
    throw error;
  }

  let report: ScoreReport;
  try {
    report = computeScore(standard, evidence, checklist, { standardHash, checklistHash });
  } catch (error) {
    if (error instanceof EvidenceError) throw wrapEvidenceError(error, evidencePath);
    throw error;
  }
  const dimensionNames: Record<string, string> = {};
  for (const dimension of standard.dimensions) {
    dimensionNames[dimension.id] = dimension.name;
  }
  return { report, dimensionNames };
}

function format1(value: number): string {
  return value.toFixed(1);
}

/** 人类可读输出：16 行表 + 总分/等级/封顶/gate/覆盖率/证据缺失/哈希/暂定/未验证/警告。 */
export function renderScore(
  report: ScoreReport,
  dimensionNames: Record<string, string>,
): string[] {
  const lines: string[] = [
    '| 维度 | 权重 | 条目 | N/A | 实得 | 维度分 | 加权分 | 状态 |',
    '|---|---|---|---|---|---|---|---|',
  ];

  for (const dimension of report.dimensions) {
    const name = dimensionNames[dimension.id];
    const label = name === undefined || name === '' ? dimension.id : `${dimension.id} ${name}`;
    const score = dimension.score === null ? '—' : format1(dimension.score);
    const weighted = dimension.weighted === null ? '—' : format1(dimension.weighted);
    lines.push(
      `| ${label} | ${dimension.weight} | ${dimension.items} | ${dimension.na} | ${dimension.gained} | ${score} | ${weighted} | ${dimension.status} |`,
    );
  }

  lines.push('');
  lines.push(`总分：${format1(report.total)}`);
  lines.push(`等级：${report.grade}`);

  if (report.hitGates.length === 0) {
    lines.push(`封顶：未命中（封顶值 ${report.capValue}）`);
    lines.push('命中 gate：无');
  } else {
    const gates = report.hitGates.join('、');
    lines.push(
      report.capped
        ? `封顶：命中 ${gates}，总分封顶 ${report.capValue}`
        : `封顶：命中 ${gates}，封顶值 ${report.capValue}（总分未超过封顶）`,
    );
    lines.push(`命中 gate：${gates}`);
  }

  const applicable = report.dimensions.reduce(
    (sum, dimension) =>
      sum + (dimension.status === 'scored' ? dimension.items - dimension.na : 0),
    0,
  );
  const missing = report.dimensions.reduce((sum, dimension) => sum + dimension.missing, 0);
  // 已验证 = 适用条目 − 缺条目 − 显式未验证 − 有分数无证据指针；与 core 的 coverage 同源。
  const verified =
    applicable - missing - report.unverified.length - report.evidenceMissing;
  lines.push(`覆盖率：${format1(report.coverage * 100)}%（${verified}/${applicable}）`);
  lines.push(`缺条目：${missing}`);
  lines.push(
    report.evidenceMissing === 0
      ? '证据缺失：无'
      : `证据缺失：${report.evidenceMissing} 条（有分数但无证据指针）`,
  );
  lines.push(`标准哈希：${report.standardHash.slice(0, 12)}`);
  lines.push(`清单哈希：${report.checklistHash.slice(0, 12)}`);
  lines.push(
    report.provisional
      ? report.evidenceMissing > 0
        ? `暂定：是（缺条目 ${missing} 条、显式未验证 ${report.unverified.length} 条、证据缺失 ${report.evidenceMissing} 条，结论仅供参考）`
        : missing > 0
          ? `暂定：是（缺条目 ${missing} 条、显式未验证 ${report.unverified.length} 条，结论仅供参考）`
          : `暂定：是（未验证 ${report.unverified.length} 条，结论仅供参考）`
      : '暂定：否',
  );
  if (report.unverified.length === 0) {
    lines.push('未验证：无');
  } else {
    for (const item of report.unverified) {
      const name = dimensionNames[item.dimension];
      const label =
        name === undefined || name === '' ? item.dimension : `${item.dimension} ${name}`;
      lines.push(
        `未验证：${item.id}（${label}）：${item.reason}` +
          (item.next === undefined ? '' : `；补证：${item.next}`),
      );
    }
  }

  if (report.warnings.length === 0) {
    lines.push('警告：无');
  } else {
    for (const warning of report.warnings) lines.push(`警告：${warning}`);
  }
  return lines;
}
