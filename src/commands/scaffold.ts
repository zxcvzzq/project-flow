import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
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
  created: string[];
  skipped: string[];
}

const DIRS = ['docs/engineering/tasks', 'docs/engineering/evidence', 'docs/engineering/ledger'];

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
`;
}

/**
 * 铺一个项目骨架。**不复制启动包正文**——只记录路径与版本（单一来源原则）。
 * 已存在的文件默认跳过，不覆盖（要覆盖加 --force）。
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

  return { root, kitVersion, created, skipped };
}
