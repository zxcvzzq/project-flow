/**
 * check-return 的 11 条形式检查：10 条 CR（CR-01/02/04/05/06/07/08/09/11/12）
 * + DOC-01（doc_impact 声明的文档必须出现在回执 `## 变更文件`）。
 * 每条都是 `(context) => Finding[]` 的纯函数：不读文件、不打印、不退出；
 * 文件事实与实际 diff 由命令层通过 `fileFact` / `actualChangedPaths` 注入。
 */

import { makeFinding } from './findings.ts';
import type { Finding } from './findings.ts';
import { matchesAny, normalizePath } from './glob.ts';
import { extractChangedPaths, extractFileLineRefs, findReceiptSection } from './receipt.ts';
import type { Receipt } from './receipt.ts';
import { hasSubstantiveContent } from './sections.ts';
import type { TaskPackageCommon } from './task-package.ts';

export type FileFact =
  | { state: 'ok'; lineCount: number }
  | { state: 'missing' }
  | { state: 'outside' }
  | { state: 'unreadable'; reason: string };

export interface CheckContext {
  task: TaskPackageCommon;
  receipt: Receipt;
  /** 用户传入的回执路径，用于 finding 的 path。 */
  receiptPath: string;
  /** 相对 `--repo` 的路径 → 文件事实（命令层注入 IO）。 */
  fileFact: (repoRelativePath: string) => FileFact;
  /**
   * `--base` 时由命令层注入的“实际改动”仓库相对 posix 路径（回执自身已排除）。
   * `undefined` 表示没有做实际 diff 对照（范围受限），CR-12 不执行。
   */
  actualChangedPaths?: readonly string[];
}

export const REQUIRED_FRONT_MATTER_FIELDS = [
  'title',
  'doc_type',
  'status',
  'owner',
  'last_verified',
  'verified_against',
] as const;

export const IMPLEMENTED_RULE_IDS = [
  'CR-01',
  'CR-02',
  'CR-04',
  'CR-05',
  'CR-06',
  'CR-07',
  'CR-08',
  'CR-09',
  'CR-11',
  'CR-12',
] as const;

const DONE_LIKE_STATUSES = new Set(['DONE', 'ACCEPTED', 'MERGED']);

function error(
  context: CheckContext,
  rule: string,
  message: string,
  hint: string,
  line?: number,
): Finding {
  return makeFinding(rule, 'error', message, hint, { path: context.receiptPath, line });
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 词边界匹配：判据 A1 不能被 A10 顶替。 */
function containsToken(text: string, token: string): boolean {
  const pattern = new RegExp(`(?:^|[^A-Za-z0-9_-])${escapeRegExp(token)}(?![A-Za-z0-9_-])`, 'm');
  return pattern.test(text);
}

function normalizePerson(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** CR-01：front matter 六个必填字段齐全且非空。 */
export function checkFrontMatter(context: CheckContext): Finding[] {
  const findings: Finding[] = [];
  for (const field of REQUIRED_FRONT_MATTER_FIELDS) {
    const value: string | undefined = context.receipt.frontMatter[field];
    if (typeof value !== 'string' || value.trim() === '') {
      findings.push(
        error(
          context,
          'CR-01',
          `front matter 缺少必填字段 ${field}`,
          `在回执开头的 front matter 补 ${field}（非空）`,
          context.receipt.frontMatterLines[field],
        ),
      );
    }
  }
  return findings;
}

/** CR-02：任务包每条判据 ID 在回执正文出现。 */
export function checkCriteriaCoverage(context: CheckContext): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();

  for (const criterion of context.task.criteria) {
    if (seen.has(criterion.id)) continue;
    seen.add(criterion.id);
    if (!containsToken(context.receipt.body, criterion.id)) {
      findings.push(
        error(
          context,
          'CR-02',
          `判据 ${criterion.id} 未在回执正文出现`,
          `在回执里写明判据 ${criterion.id} 的结论与证据`,
        ),
      );
    }
  }
  return findings;
}

/** CR-04：`## 变更文件` 的反引号路径 ⊆ allowed_paths，且不命中 forbidden_paths。 */
export function checkChangedPaths(context: CheckContext): Finding[] {
  const section = findReceiptSection(context.receipt, '变更文件');
  if (section === undefined) {
    return [
      error(
        context,
        'CR-04',
        '缺少 ## 变更文件 节，无法核对改动路径',
        '补 ## 变更文件 节，用反引号逐个列出改动路径',
      ),
    ];
  }

  const declarations = extractChangedPaths(context.receipt);
  if (declarations.length === 0) {
    return [
      error(
        context,
        'CR-04',
        '## 变更文件 节里没有用反引号声明的路径',
        '在节内用 `path` 形式列出每个改动文件',
        section.startLine,
      ),
    ];
  }

  const allowed = context.task.allowedPaths;
  if (allowed === undefined) {
    return [
      error(
        context,
        'CR-04',
        '任务包缺少 allowed_paths，无法核对路径是否越界',
        '在 --task 的 JSON 里补 allowed_paths 数组',
      ),
    ];
  }

  const findings: Finding[] = [];
  const forbidden = context.task.forbiddenPaths ?? [];

  for (const declaration of declarations) {
    const normalized = normalizePath(declaration.path);
    if (matchesAny(forbidden, normalized)) {
      findings.push(
        error(
          context,
          'CR-04',
          `路径越界：\`${declaration.raw}\` 命中 forbidden_paths`,
          '从 ## 变更文件 移除该路径，或解除任务包的禁止声明',
          declaration.line,
        ),
      );
      continue;
    }
    if (!matchesAny(allowed, normalized)) {
      findings.push(
        error(
          context,
          'CR-04',
          `路径越界：\`${declaration.raw}\` 不在 allowed_paths 内`,
          '从 ## 变更文件 移除该路径，或在任务包 allowed_paths 里声明它',
          declaration.line,
        ),
      );
    }
  }
  return findings;
}

/** CR-05：每个 `file:line` 的文件存在、行号在文件行数内。 */
export function checkFileLineRefs(context: CheckContext): Finding[] {
  const findings: Finding[] = [];

  for (const ref of extractFileLineRefs(context.receipt)) {
    const fact = context.fileFact(ref.path);
    if (fact.state === 'outside') {
      findings.push(
        error(
          context,
          'CR-05',
          `file:line 引用越出仓库：\`${ref.raw}\``,
          '引用必须相对 --repo，且不能指向仓库外',
          ref.receiptLine,
        ),
      );
      continue;
    }
    if (fact.state === 'missing') {
      findings.push(
        error(
          context,
          'CR-05',
          `file:line 引用的文件不存在：\`${ref.raw}\``,
          '修正引用路径，或删除无法复现的证据',
          ref.receiptLine,
        ),
      );
      continue;
    }
    if (fact.state === 'unreadable') {
      findings.push(
        error(
          context,
          'CR-05',
          `file:line 引用的文件无法读取：\`${ref.raw}\`（${fact.reason}）`,
          '确认文件权限，或改引可读取的证据文件',
          ref.receiptLine,
        ),
      );
      continue;
    }

    if (ref.line < 1) {
      findings.push(
        error(
          context,
          'CR-05',
          `file:line 行号无效：\`${ref.raw}\`（行号必须 ≥ 1）`,
          '改成文件内真实存在的行号',
          ref.receiptLine,
        ),
      );
    } else if (ref.line > fact.lineCount) {
      findings.push(
        error(
          context,
          'CR-05',
          `file:line 行号超出文件行数：\`${ref.raw}\`（文件共 ${fact.lineCount} 行）`,
          '改成文件内真实存在的行号，或更新证据',
          ref.receiptLine,
        ),
      );
    }
  }
  return findings;
}

/** CR-06：正文有“先红后绿”，或 exit 1 与 exit 0 各至少一次；红必须在绿之前。 */
export function checkFirstRedThenGreen(context: CheckContext): Finding[] {
  const body = context.receipt.body;

  const redIndex = body.indexOf('先红');
  const greenIndex = body.indexOf('后绿');
  const redGreen = redIndex !== -1 && greenIndex !== -1 && redIndex < greenIndex;

  const exit1 = /exit[ \t]+1(?![0-9])/i.exec(body);
  const exit0 = /exit[ \t]+0(?![0-9])/i.exec(body);
  const exitCodes =
    exit1 !== null && exit0 !== null && (exit1.index ?? Number.POSITIVE_INFINITY) < (exit0.index ?? Number.NEGATIVE_INFINITY);

  if (redGreen || exitCodes) return [];
  return [
    error(
      context,
      'CR-06',
      '没有“先红后绿”记录：需要“先红”在前且“后绿”在后，或 exit 1 在前且 exit 0 在后',
      '在 ## 验证证据 先写改实现前的失败输出（exit 1），再写改实现后的通过输出（exit 0）',
    ),
  ];
}

/** status 只取第一个 token：`DONE（文档交付；未验）` 按 `DONE` 判断。 */
function firstStatusToken(raw: string): string {
  const token = raw
    .trim()
    .toUpperCase()
    .split(/[\s（(）)；;,，]+/)
    .find((part) => part !== '');
  return token ?? '';
}

/** CR-07：`## 未验证` 节必须存在；有实质内容时 status 不得是 DONE/ACCEPTED/MERGED。 */
export function checkUnverifiedStatus(context: CheckContext): Finding[] {
  const section = findReceiptSection(context.receipt, '未验证');
  if (section === undefined) {
    return [
      error(
        context,
        'CR-07',
        '缺少 ## 未验证 节：未声明是否存在未验证项',
        '补 ## 未验证 节；没有未验证项就写“无”',
      ),
    ];
  }

  if (!hasSubstantiveContent(section.content)) return [];

  const status = firstStatusToken(context.receipt.frontMatter.status ?? '');
  if (!DONE_LIKE_STATUSES.has(status)) return [];

  return [
    error(
      context,
      'CR-07',
      `未验证节有实质内容，但 status=${status}`,
      '把 status 改为 DONE_WITH_UNVERIFIED / BLOCKED，或清空未验证项',
      section.startLine,
    ),
  ];
}

/** CR-08：reviewer ≠ 回执 front matter 的 owner（实现者）。 */
export function checkReviewerIndependence(context: CheckContext): Finding[] {
  const reviewer = context.task.reviewer?.trim();
  if (reviewer === undefined || reviewer === '') {
    return [
      error(
        context,
        'CR-08',
        '任务包缺少 reviewer，无法核对审查独立性',
        '在 --task 的 JSON 里补 reviewer（非实现者）',
      ),
    ];
  }

  const owner = (context.receipt.frontMatter.owner ?? '').trim();
  if (owner === '') return []; // 缺 owner 由 CR-01 报，避免重复

  if (normalizePerson(reviewer) !== normalizePerson(owner)) return [];

  return [
    error(
      context,
      'CR-08',
      `审查人与实现者相同：${owner}`,
      '让非实现者审查，并更新任务包 reviewer 或回执 owner',
      context.receipt.frontMatterLines.owner,
    ),
  ];
}

/** CR-09：`## 经验系统交付检查` 节存在且非空（“无新增”算非空）。 */
export function checkExperienceSection(context: CheckContext): Finding[] {
  const section = findReceiptSection(context.receipt, '经验系统交付检查');
  if (section === undefined) {
    return [
      error(
        context,
        'CR-09',
        '缺少 ## 经验系统交付检查 节',
        '补该节；没有新增就写“无新增经验/知识/规则”',
      ),
    ];
  }

  if (hasSubstantiveContent(section.content)) return [];

  return [
    error(
      context,
      'CR-09',
      '## 经验系统交付检查 节为空',
      '写检索到的经验与采用理由；没有新增写“无新增经验/知识/规则”',
      section.startLine,
    ),
  ];
}

/**
 * CR-11：`## 本次发现` 节存在且非空；没有发现就显式写“无”。
 * “无”/“无新增…”与正常发现一样都是非空回答，所以这里只拦缺节与空节。
 */
export function checkDiscoverySection(context: CheckContext): Finding[] {
  const section = findReceiptSection(context.receipt, '本次发现');
  if (section === undefined) {
    return [
      error(
        context,
        'CR-11',
        '缺少 ## 本次发现 节',
        '补 ## 本次发现 节；没有发现就写“无”',
      ),
    ];
  }

  if (section.content.trim() === '') {
    return [
      error(
        context,
        'CR-11',
        '## 本次发现 节为空',
        '在节内写本次发现；没有发现就写“无”',
        section.startLine,
      ),
    ];
  }

  return [];
}

/**
 * CR-12：实际改动 ⊆ 回执 `## 变更文件` 声明（只在命令层提供 `actualChangedPaths` 时执行）。
 * 有未声明路径 → error 并点名；声明了但实际没改 → 只 warning，不阻断。
 * 声明路径沿用 CR-04 的 glob 语义（`matchesAny`），避免 `src/**` 这类声明被误报。
 */
export function checkActualDiff(context: CheckContext): Finding[] {
  const actual = context.actualChangedPaths;
  if (actual === undefined) return [];

  const actualPaths = [
    ...new Set(
      actual
        .map((path) => normalizePath(path))
        .filter((path) => path !== ''),
    ),
  ];

  const declarations: Array<{ path: string; raw: string; line: number }> = [];
  const seen = new Set<string>();
  for (const declaration of extractChangedPaths(context.receipt)) {
    const normalized = normalizePath(declaration.path);
    if (normalized === '' || seen.has(normalized)) continue;
    seen.add(normalized);
    declarations.push({ path: normalized, raw: declaration.raw, line: declaration.line });
  }
  const declaredPaths = declarations.map((declaration) => declaration.path);

  const findings: Finding[] = [];
  for (const path of actualPaths) {
    if (matchesAny(declaredPaths, path)) continue;
    findings.push(
      error(
        context,
        'CR-12',
        `实际改动未在 ## 变更文件 声明：\`${path}\``,
        '在回执 ## 变更文件 补上该路径，或撤销该改动；确认 --base 与实际改动范围一致',
      ),
    );
  }

  for (const declaration of declarations) {
    if (matchesAny(actualPaths, declaration.path)) continue;
    findings.push(
      makeFinding(
        'CR-12',
        'warning',
        `## 变更文件 声明了但实际未改动：\`${declaration.raw}\``,
        '从 ## 变更文件 移除该路径，或确认 --base 指向的基线是否应为预期改动起点',
        { path: context.receiptPath, line: declaration.line },
      ),
    );
  }
  return findings;
}

/**
 * DOC-01：任务包 `doc_impact.update` 的每个路径都必须出现在回执 `## 变更文件`。
 *
 * 两边都做 posix 归一化后**精确**比较（声明写 `docs/**` 不能顶替具体文档）；
 * 缺失逐条报 error 并点名路径；note-only / 未声明 doc_impact 不产生 finding。
 * 只读 `task.docImpact`（共享解析器结果），不在这里重新解析任务包。
 */
export function checkDocImpact(context: CheckContext): Finding[] {
  const update = [...new Set((context.task.docImpact?.update ?? []).map((path) => normalizePath(path)))].filter(
    (path) => path !== '',
  );
  if (update.length === 0) return [];

  const declared = new Set(
    extractChangedPaths(context.receipt).map((declaration) => normalizePath(declaration.path)),
  );
  return update
    .filter((path) => !declared.has(path))
    .map((path) =>
      error(
        context,
        'DOC-01',
        `doc_impact 声明要更新的文档未在 ## 变更文件 出现：\`${path}\``,
        '在回执 ## 变更文件 补上该文档；确实不更新就从任务包 doc_impact.update 移除并说明理由',
      ),
    );
}

/** 按规则编号顺序执行；输出稳定，便于 diff。 */
export function checkAll(context: CheckContext): Finding[] {
  return [
    ...checkFrontMatter(context),
    ...checkCriteriaCoverage(context),
    ...checkChangedPaths(context),
    ...checkFileLineRefs(context),
    ...checkFirstRedThenGreen(context),
    ...checkUnverifiedStatus(context),
    ...checkReviewerIndependence(context),
    ...checkExperienceSection(context),
    ...checkDiscoverySection(context),
    ...checkActualDiff(context),
    ...checkDocImpact(context),
  ];
}
