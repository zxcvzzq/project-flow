/**
 * `doc` 命令层：`doc init` 幂等铺文档骨架；`doc check` 按 `docs/.doc-system.json` 校验纳管文档。
 *
 * 退出码由 CLI 映射：
 * - 0：check 无 error / init 成功；
 * - 1：check 有 error（元数据、枚举、替代目标、断链、越界/缺失/非 .md 纳管项）；
 * - 2：用法、项目目录/配置读取、配置非法、纳管文件读不到。
 *
 * v1 只查元数据与本地链接；不查 doc_type 必需章节、generated 三节、legacy LESSON 例外。
 * 完整规则仍以启动包 `check-doc-system.py` 为准。
 */

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  DOC_SYSTEM_FILE,
  findLocalLinks,
  parseDocFrontMatter,
  parseDocSystemConfig,
  splitReplacedBy,
  validateDocMetadata,
} from '../core/doc-system.ts';

export type DocErrorCode = 'input' | 'config';

export class DocInputError extends Error {
  readonly hint: string;
  readonly path: string | undefined;
  readonly code: DocErrorCode;

  constructor(
    message: string,
    hint: string,
    options: { path?: string; code?: DocErrorCode } = {},
  ) {
    super(message);
    this.name = 'DocInputError';
    this.hint = hint;
    this.code = options.code ?? 'input';
    this.path = options.path;
  }
}

export interface DocCommandOptions {
  /** `--dir`：项目根目录（docs 在其下）。缺省当前目录。 */
  dir?: string;
  /** 解析相对路径的根，由 CLI 传当前目录。 */
  cwd: string;
}

export interface DocIssue {
  /** 相对项目根目录的 POSIX 路径（确定性、可读）。 */
  path: string;
  message: string;
}

export interface DocCheckReport {
  ok: boolean;
  docsDir: string;
  checked: number;
  errors: DocIssue[];
}

export interface DocInitResult {
  ok: true;
  docsDir: string;
  /** 相对项目根目录的 POSIX 路径；目录带尾斜杠。 */
  created: string[];
  skipped: string[];
}

function resolveProjectDir(cwd: string, dir: string | undefined): string {
  const raw = dir ?? '.';
  const absolute = isAbsolute(raw) ? raw : resolve(cwd, raw);
  let stats;
  try {
    stats = statSync(absolute);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new DocInputError(
        '项目目录不存在。',
        '用 --dir 指向存在的项目目录；相对路径按当前目录解析。',
        { path: absolute },
      );
    }
    throw new DocInputError('无法读取项目目录。', '确认目录权限后重试。', { path: absolute });
  }
  if (!stats.isDirectory()) {
    throw new DocInputError('项目路径不是目录。', '--dir 指向项目目录，不是文件。', {
      path: absolute,
    });
  }
  return absolute;
}

/** 相对项目根目录的 POSIX 路径；越界时保留 `../`，保证确定性。 */
function displayPath(projectDir: string, absolutePath: string): string {
  const rel = relative(projectDir, absolutePath);
  if (rel === '') return '.';
  return rel.split(sep).join('/');
}

function docsDirOf(projectDir: string): string {
  return join(projectDir, 'docs');
}

function ensureDirectory(path: string): boolean {
  if (existsSync(path)) {
    if (!statSync(path).isDirectory()) {
      throw new DocInputError('目标路径已存在且不是目录。', '移走同名文件后重试。', {
        path,
      });
    }
    return false;
  }
  mkdirSync(path, { recursive: true });
  return true;
}

function readTextFile(path: string, label: string): string {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    throw new DocInputError(
      `无法读取${label}${code === undefined ? '' : `（${code}）`}。`,
      '确认文件存在且可读后重试。',
      { path },
    );
  }
}

function isInside(root: string, target: string): boolean {
  return target === root || target.startsWith(`${root}${sep}`);
}

/** 与启动包检查器同口径：http(s) 允许；其余按文档所在目录解析。 */
function replacementTargetExists(filePath: string, target: string): boolean {
  const local = target.split('#')[0]?.split('?')[0] ?? '';
  if (local === '') return true;
  let decoded = local;
  try {
    decoded = decodeURIComponent(local);
  } catch {
    decoded = local;
  }
  return existsSync(resolve(dirname(filePath), decoded));
}

/** 本地 Markdown 链接：相对文档所在目录解析；fragment/query 不算路径。 */
function linkExists(filePath: string, target: string): boolean {
  return existsSync(resolve(dirname(filePath), target));
}

export function docCheck(options: DocCommandOptions): DocCheckReport {
  const projectDir = resolveProjectDir(options.cwd, options.dir);
  const docsDir = docsDirOf(projectDir);
  const configPath = join(docsDir, DOC_SYSTEM_FILE);

  if (existsSync(docsDir) && !statSync(docsDir).isDirectory()) {
    throw new DocInputError(
      'docs 路径不是目录。',
      '把 docs 恢复为目录，或换一个项目目录。',
      { path: docsDir, code: 'config' },
    );
  }

  let configText: string;
  try {
    configText = readFileSync(configPath, 'utf8');
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      throw new DocInputError(
        `${DOC_SYSTEM_FILE} 不存在。`,
        '运行 flow doc init 创建 docs/.doc-system.json（或手写该文件）。',
        { path: configPath, code: 'config' },
      );
    }
    throw new DocInputError('无法读取文档系统配置。', '确认文件权限后重试。', {
      path: configPath,
      code: 'config',
    });
  }

  const parsedConfig = parseDocSystemConfig(configText);
  if (!parsedConfig.ok) {
    throw new DocInputError(
      `文档系统配置非法：${parsedConfig.message}`,
      '按 docs/.doc-system.json 契约修正 format_version/project/managed_docs 后重试；或运行 flow doc init 重新生成。',
      { path: configPath, code: 'config' },
    );
  }
  const config = parsedConfig.config;

  const errors: DocIssue[] = [];
  let checked = 0;

  for (const entry of config.managedDocs) {
    const absolute = resolve(docsDir, entry);
    const display = displayPath(projectDir, absolute);

    if (isAbsolute(entry) || !isInside(docsDir, absolute)) {
      errors.push({
        path: display,
        message: `纳管路径越界（必须是 docs 目录内的相对路径）：'${entry}'`,
      });
      continue;
    }

    let stats;
    try {
      stats = statSync(absolute);
    } catch {
      errors.push({ path: display, message: `纳管文件不存在：'${entry}'` });
      continue;
    }
    if (!stats.isFile()) {
      errors.push({ path: display, message: `纳管路径不是文件：'${entry}'` });
      continue;
    }
    if (!entry.toLowerCase().endsWith('.md')) {
      errors.push({ path: display, message: `纳管文件必须是 .md：'${entry}'` });
      continue;
    }

    const text = readTextFile(absolute, '纳管文档');
    checked += 1;

    const parsed = parseDocFrontMatter(text);
    if (!parsed.ok) {
      errors.push({ path: display, message: parsed.message });
      continue;
    }
    const { fields, body } = parsed.frontMatter;

    for (const message of validateDocMetadata(fields)) {
      errors.push({ path: display, message });
    }

    if (fields.status === 'deprecated') {
      const replacedBy = (fields.replaced_by ?? '').trim();
      if (replacedBy !== '') {
        for (const target of splitReplacedBy(replacedBy)) {
          if (target.startsWith('http://') || target.startsWith('https://')) continue;
          if (!replacementTargetExists(absolute, target)) {
            errors.push({ path: display, message: `replaced_by 目标不存在：'${target}'` });
          }
        }
      }
    }

    for (const link of findLocalLinks(body)) {
      if (link.path === '') {
        errors.push({ path: display, message: '链接目标为空' });
        continue;
      }
      if (!linkExists(absolute, link.path)) {
        errors.push({ path: display, message: `本地链接不可达：'${link.target}'` });
      }
    }
  }

  return { ok: errors.length === 0, docsDir, checked, errors };
}

function todayLocal(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function indexFrontMatter(title: string, sourceOfTruth: string): string {
  return [
    '---',
    `title: ${title}`,
    'doc_type: index',
    'maintenance_mode: manual',
    'status: active',
    'owner: 待填写',
    'audience: 新成员 + agent',
    `source_of_truth: ${sourceOfTruth}`,
    `last_verified: ${todayLocal()}`,
    'verified_against: not-version-bound',
    '---',
    '',
    '',
  ].join('\n');
}

function readmeTemplate(project: string): string {
  return `${indexFrontMatter(`${project} 文档入口`, '本文件（文档入口）；权威内容以各链接文档为准')}# ${project} 文档入口

> 由 \`flow doc init\` 生成。补全内容后把 \`last_verified\` 改成实际核验日期。

## 适用范围

本文件是项目的唯一文档入口：说明先读什么、当前状态在哪、权威来源是什么。

## 快速导航

- 摘要层：[summaries/README.md](summaries/README.md)
- 设计文档：待补充（放在 \`docs/design/\`）

## 当前状态

待补充。

## 权威来源

- 运行手册：\`docs/RUNBOOK.md\`（待创建）
- 技术债：\`docs/TECH-DEBT.md\`（待创建）

## 文档检查

\`\`\`bash
node src/cli.ts doc check --dir=.
\`\`\`

\`docs/.doc-system.json\` 是唯一纳管清单；v1 只检查元数据与本地链接，不检查章节。
`;
}

function summariesReadmeTemplate(project: string): string {
  return `${indexFrontMatter(`${project} 摘要层`, '摘要只做导航；事实以对应源文档为准。')}# ${project} 摘要层

> 由 \`flow doc init\` 生成；当前没有摘要文档。

## 适用范围

给人读的短摘要：每个主题一页，结论先行，细节链接到权威文档。

## 快速导航

- 项目入口：[../README.md](../README.md)

## 当前状态

还没有摘要。等真实读者需要时再添加；不生成空摘要。

## 权威来源

摘要只做导航，事实以对应源文档为准。

## 文档检查

\`\`\`bash
node src/cli.ts doc check --dir=.
\`\`\`
`;
}

function configTemplate(project: string): string {
  const config = {
    format_version: 1,
    project,
    allow_empty_managed_docs: false,
    managed_docs: ['README.md', 'summaries/README.md'],
    description:
      '由 `flow doc init` 生成；managed_docs 是相对 docs 目录的纳管清单，按项目逐步加入。空清单默认报错，只有 allow_empty_managed_docs=true 才允许。',
  };
  return `${JSON.stringify(config, null, 2)}\n`;
}

function writeNewFile(path: string, content: string, created: string[], skipped: string[], label: string): void {
  const display = label;
  if (existsSync(path)) {
    if (!statSync(path).isFile()) {
      throw new DocInputError('目标路径已存在且不是文件。', '移走同名目录后重试。', { path });
    }
    skipped.push(display);
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
  created.push(display);
}

export function docInit(options: DocCommandOptions): DocInitResult {
  const projectDir = resolveProjectDir(options.cwd, options.dir);
  const docsDir = docsDirOf(projectDir);
  const project = basename(projectDir) === '' ? '本项目' : basename(projectDir);

  const created: string[] = [];
  const skipped: string[] = [];

  ensureDirectory(docsDir);

  const readmePath = join(docsDir, 'README.md');
  writeNewFile(
    readmePath,
    readmeTemplate(project),
    created,
    skipped,
    displayPath(projectDir, readmePath),
  );

  const summariesReadmePath = join(docsDir, 'summaries', 'README.md');
  writeNewFile(
    summariesReadmePath,
    summariesReadmeTemplate(project),
    created,
    skipped,
    displayPath(projectDir, summariesReadmePath),
  );

  const designDir = join(docsDir, 'design');
  if (ensureDirectory(designDir)) {
    created.push(`${displayPath(projectDir, designDir)}/`);
  } else {
    skipped.push(`${displayPath(projectDir, designDir)}/`);
  }

  const configPath = join(docsDir, DOC_SYSTEM_FILE);
  writeNewFile(
    configPath,
    configTemplate(project),
    created,
    skipped,
    displayPath(projectDir, configPath),
  );

  return { ok: true, docsDir, created, skipped };
}
