import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { readKitVersion } from '../kit.ts';

export interface ScaffoldOptions {
  target: string;
  name?: string;
  /** 启动包目录（已由 CLI 解析成绝对路径） */
  kitDir: string;
  force?: boolean;
}

export interface ScaffoldResult {
  root: string;
  kitVersion: string;
  /** 本次新建的文件（含新建的 `.gitignore`）。 */
  created: string[];
  /** 本次往已有文件里追加了内容的文件（目前只有 `.gitignore` 的 managed 块）。 */
  appended: string[];
  /** 已存在且本次未改动的文件；`--force` 可覆盖的那些才会进这里，`.gitignore` 不在其中。 */
  skipped: string[];
}

const DIRS = ['docs/engineering/tasks', 'docs/engineering/evidence', 'docs/engineering/ledger'];

/**
 * managed `.gitignore` 块：只放 project-flow 自己的门禁本地产物。
 * 不放 `.scratch/`、`dist/` 这类项目特定路径——那些由项目在块外自己决定。
 */
const MANAGED_IGNORE_ENTRIES = [
  'docs/engineering/evidence/gate-latest.json',
  'docs/engineering/evidence/runs.jsonl',
] as const;

const MANAGED_IGNORE_MARKER =
  '# project-flow：门禁本地产物（managed 块，块内勿手改；项目自己的忽略项写在块外）';

function managedIgnoreBlock(entries: readonly string[], eol: string, withMarker: boolean): string {
  const lines = withMarker ? [MANAGED_IGNORE_MARKER, ...entries] : [...entries];
  return `${lines.join(eol)}${eol}`;
}

function detectEol(content: string): string {
  return content.includes('\r\n') ? '\r\n' : '\n';
}

/**
 * 把缺失的忽略项接在原文之后：原内容逐字保留、不重排，已有条目不重复写。
 * 只追加缺失行（不追加已有条目的副本）；已有注释标记时不再重复标记。
 */
function appendManagedIgnore(
  content: string,
  missing: readonly string[],
  withMarker: boolean,
): string {
  const eol = detectEol(content);
  let separator = '';
  if (content !== '') {
    if (!content.endsWith('\n')) separator = `${eol}${eol}`;
    else if (!content.endsWith(`${eol}${eol}`)) separator = eol;
  }
  return `${content}${separator}${managedIgnoreBlock(missing, eol, withMarker)}`;
}

/**
 * `.gitignore` 是 append-only：新建时写 managed 块；已有文件只补缺失项；
 * 两条都在时一个字节都不改。`--force` 对它无效——项目自己的规则不能被覆盖掉。
 */
function ensureGitignore(root: string, created: string[], appended: string[]): void {
  const path = join(root, '.gitignore');
  if (!existsSync(path)) {
    writeFileSync(path, managedIgnoreBlock(MANAGED_IGNORE_ENTRIES, '\n', true), 'utf8');
    created.push('.gitignore');
    return;
  }

  const content = readFileSync(path, 'utf8');
  const lines = content.split(/\r?\n/).map((line) => line.trim());
  const present = new Set(lines);
  const missing = MANAGED_IGNORE_ENTRIES.filter((entry) => !present.has(entry));
  if (missing.length === 0) return;

  // 标记已在就别再加一行；只补条目，保持块少而干净。
  const withMarker = !lines.includes(MANAGED_IGNORE_MARKER);
  writeFileSync(path, appendManagedIgnore(content, missing, withMarker), 'utf8');
  appended.push('.gitignore');
}

function readme(name: string, kitVersion: string, kitPath: string): string {
  return `# ${name}

> 本项目的**规则不写在这里**：见启动包 \`${kitVersion}\`（\`${kitPath}\`）。
> 任务单、交付记录、评审必达项、红线都在启动包里；本项目只放事实与证据。

## 目录

- \`docs/engineering/tasks/\`：任务单与交付记录（从启动包模板复制后填写）
- \`docs/engineering/evidence/\`：证据（命令输出、截图、日志，文件名带日期）
- \`docs/engineering/ledger/\`：缺陷与风险台账
- \`.flow.json\`：流程配置（启动包路径与版本）

## 下一步

- [ ] 写第一条需求：编号 + 可观察的验收判据
- [ ] 复制启动包的「任务单」模板，先填**施工自检 5 行**
- [ ] 把本项目接入门禁（启动包 \`03-脚本\`），红灯不许提交
- [ ] 第一次提交前，按「项目基线清单」补全仓库/需求/工程质量三节
`;
}

function engineeringReadme(kitVersion: string, kitPath: string): string {
  return `# 工程文档

规则与模板全部在启动包 \`${kitVersion}\`：\`${kitPath}\`。这里只放**本项目事实**。

| 要什么 | 去哪 |
|---|---|
| 任务单 / 交付记录 / 评审清单 | 启动包 \`01-模板\` |
| 项目基线 / 指标模板 | 启动包 \`02-工程模板\` |
| 红线与门禁 | 启动包 \`00-核心规范\` |
| 审计基准（尺子） | 启动包 \`07-基准\` |

约定：证据放 \`evidence/\`，文件名带日期；结论与判定写进任务单或交付记录，不写在证据里。

## 派单前 / 收口

- **先提交 baseline**：\`.flow.json\`、\`docs/engineering/\`、任务包与任务书先做成一个 setup 提交，\`check-return\` 用它作 \`--base\`；setup 未提交时不要用 \`--base=HEAD\`，否则编排产物会被算成实现改动。
- **复核包写到被忽略目录或仓库外**：提交复核包会让 \`as_of\` 过期；写进仓库就不要提交。
- **不要靠删除 gate 产物凑干净工作区**：\`gate-latest.json\`、\`runs.jsonl\` 已由 \`.gitignore\` 的 managed 块排除。
`;
}

/**
 * 铺一个项目骨架。**不复制启动包正文**——只记录路径与版本（单一来源原则）。
 * 已存在的文件默认跳过，不覆盖（要覆盖加 --force）；`.gitignore` 例外：始终 append-only。
 */
export function scaffold(options: ScaffoldOptions): ScaffoldResult {
  const root = resolve(options.target);
  const kitDir = resolve(options.kitDir);
  const kitVersion = readKitVersion(kitDir);
  if (!kitVersion) {
    throw new Error(`启动包里读不到版本号：${kitDir}/版本说明.md`);
  }

  for (const dir of DIRS) mkdirSync(join(root, dir), { recursive: true });

  const name = options.name?.trim() || basename(root);
  const created: string[] = [];
  const appended: string[] = [];
  const skipped: string[] = [];

  const write = (relative: string, content: string): void => {
    const path = join(root, relative);
    if (existsSync(path) && !options.force) {
      skipped.push(relative);
      return;
    }
    writeFileSync(path, content, 'utf8');
    created.push(relative);
  };

  write('README.md', readme(name, kitVersion, kitDir));
  write('docs/engineering/README.md', engineeringReadme(kitVersion, kitDir));
  write(
    '.flow.json',
    `${JSON.stringify(
      {
        project: name,
        kit: { path: kitDir, version: kitVersion },
        generator: 'project-flow 0.0.1',
        createdAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
  );
  ensureGitignore(root, created, appended);

  return { root, kitVersion, created, appended, skipped };
}
