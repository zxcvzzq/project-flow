import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { readKitVersion } from '../kit.ts';

export interface ScaffoldOptions {
  target: string;
  name?: string;
  /** Kit directory (already resolved to an absolute path by the CLI). */
  kitDir: string;
  force?: boolean;
}

export interface ScaffoldResult {
  root: string;
  kitVersion: string;
  /** Files created in this run (including a newly created `.gitignore`). */
  created: string[];
  /** Files appended to in this run (currently only the managed block in `.gitignore`). */
  appended: string[];
  /** Files that already existed and were not changed; only files `--force` may overwrite land here, and `.gitignore` is not one. */
  skipped: string[];
}

const DIRS = ['docs/engineering/tasks', 'docs/engineering/evidence', 'docs/engineering/ledger'];

/**
 * managed `.gitignore` block: only project-flow's own gate local artifacts.
 * Project-specific paths such as `.scratch/` or `dist/` stay outside the block.
 */
const MANAGED_IGNORE_ENTRIES = [
  'docs/engineering/evidence/gate-latest.json',
  'docs/engineering/evidence/runs.jsonl',
] as const;

const MANAGED_IGNORE_MARKER =
  '# project-flow: gate local artifacts (managed block; do not edit inside; put project-specific ignores outside)';

function managedIgnoreBlock(entries: readonly string[], eol: string, withMarker: boolean): string {
  const lines = withMarker ? [MANAGED_IGNORE_MARKER, ...entries] : [...entries];
  return `${lines.join(eol)}${eol}`;
}

function detectEol(content: string): string {
  return content.includes('\r\n') ? '\r\n' : '\n';
}

/**
 * Append missing ignore entries after the original text: existing content is kept byte for byte
 * and not reordered, and existing entries are not duplicated. Only missing lines are added; an
 * existing marker comment is not repeated.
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
 * `.gitignore` is append-only: a new file gets the managed block; an existing file only gains
 * missing entries; when both are present, nothing changes. `--force` does not apply: project
 * rules must not be overwritten.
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

  // Skip the marker when it is already there; add only entries, keeping the block small.
  const withMarker = !lines.includes(MANAGED_IGNORE_MARKER);
  writeFileSync(path, appendManagedIgnore(content, missing, withMarker), 'utf8');
  appended.push('.gitignore');
}

function readme(name: string, kitVersion: string, kitPath: string): string {
  return `# ${name}

> This project's **rules are not written here**: see kit \`${kitVersion}\` (\`${kitPath}\`).
> Task orders, delivery records, review must-haves and red lines live in the kit; this project holds facts and evidence only.

## Directories

- \`docs/engineering/tasks/\`: task orders and delivery records (copy the kit template, then fill it in)
- \`docs/engineering/evidence/\`: evidence (command output, screenshots, logs; date in the filename)
- \`docs/engineering/ledger/\`: defect and risk ledger
- \`.flow.json\`: flow config (kit path and version)

## Next steps

- [ ] Write the first requirement: an id plus observable acceptance criteria
- [ ] Copy the kit's "task order" template and fill in the **5-line builder self-check** first
- [ ] Wire this project into the gate (kit \`03-脚本\`); red means no commit
- [ ] Before the first commit, complete the repository / requirements / engineering-quality sections per the "project baseline checklist"
`;
}

function engineeringReadme(kitVersion: string, kitPath: string): string {
  return `# Engineering docs

All rules and templates live in kit \`${kitVersion}\`: \`${kitPath}\`. This directory holds **this project's facts** only.

| What | Where |
|---|---|
| Task orders / delivery records / review checklist | kit \`01-模板\` |
| Project baseline / metrics templates | kit \`02-工程模板\` |
| Red lines and gate | kit \`00-核心规范\` |
| Audit baseline (the ruler) | kit \`07-基准\` |

Convention: evidence goes in \`evidence/\` with the date in the filename; conclusions and verdicts go in the task order or delivery record, not in evidence.

## Before dispatch / close-out

- **Commit the baseline first**: commit \`.flow.json\`, \`docs/engineering/\`, the task package and the task book as one setup commit; \`check-return\` uses it as \`--base\`. Do not use \`--base=HEAD\` before that setup commit, or orchestration artifacts are counted as implementation changes.
- **Write the review package to an ignored directory or outside the repository**: committing it invalidates \`as_of\`; if it is inside the repository, do not commit it.
- **Do not delete gate artifacts just to get a clean worktree**: \`gate-latest.json\` and \`runs.jsonl\` are already excluded by the \`.gitignore\` managed block.
`;
}

/**
 * Initial task index: a static, hand-maintained convention document. This is the single source
 * of truth; `docs/engineering/tasks/README.md` in this repository is its byte-identical output
 * and a test guards the two against drift. Deliberately free of project name / kit version so
 * every project starts from the same empty, seven-column table.
 */
export function tasksReadme(): string {
  const lines = [
    '# 任务索引与交付链接约定',
    '',
    '本文件是**人工维护**的任务索引：读者按尝试找到任务书、真实回执及产物或裁决。它不是自动生成的通用 `flow index`。`flow index` 扫描目录首层 `.md` 生成 `File / Title` 两列表（默认排除 `README.md`、缺 H1 时用文件名），由命令按目录刷新；本索引由人按任务登记，不要把 `index --write` 的输出写到这里。',
    '',
    '## 链接落点（只链已核实存在的目标）',
    '',
    '- **标题。** 任务 ID 用于识别；任务书列用任务标题作链接文字，落到同项目的 `任务书-<ID>.md`。已有任务包时可从 ID 链到包；任务书尚未生成时该格写纯文本。',
    '- **状态。** 有真实回执时，回执列和状态文字都链接到本次尝试对应版本的 `交付-<ID>.md`。无回执即未交付，状态保留纯文本；失败日志与取消裁决只占各自适用的产物/裁决位置。',
    '- **产物。** 链到同次尝试实际生成的业务产物、证据或裁决文件，不指向任务描述。加链接前核对项目、文件、版本及所用锚点；若规范文件名被后一次尝试复用，前一次须定位到已归档副本或不可变提交中的文件，仅有版本号时先写纯文本，等有可核实目标后再补链接。',
    '',
    '## 链接四态与生命周期',
    '',
    '链接四态在对应单元格或备注明示：',
    '',
    '- `present`：目标存在并已核对。',
    '- `missing`：尚无目标。',
    '- `failed`：该尝试失败。',
    '- `cancelled`：该尝试取消。',
    '',
    '状态列是**独立**的生命周期，单列取值：',
    '',
    '- `pending`：待交付，尚无真实回执。',
    '- `delivered-pending-review`：已有真实回执，待独立验收。',
    '- `accepted`：该交付版本已通过**独立验收**，须有验收依据。',
    '- `cancelled`：任务取消，须有取消依据。',
    '',
    '缺回执即未交付；只有独立验收通过才可标 `accepted`，执行器跑完不计完成。待审与未交付都不计完成。失败、取消按实际保留事实；同一行可同时有 `failed` 的交付项与 `present` 的失败日志。新增索引行不产生交付或证据。',
    '',
    '## 表外示例（虚构，勿作活动链接或正式数据行）',
    '',
    '以下三条均属虚构项目 `EXAMPLE-PROJECT`，只作文字样例。每条写全项目、任务、尝试和交付版本；无交付版本时写“无”。逐行绑定项目、任务、尝试与交付版本，保留多尝试事实：',
    '',
    '    EXAMPLE-PROJECT / EXAMPLE-A / 尝试 1 / 无交付版本 — 构建失败，仅留该次日志；任务标题可链任务书；回执项记 failed、无链接；产物项可链实际失败日志；生命周期仍 pending。',
    '    EXAMPLE-PROJECT / EXAMPLE-A / 尝试 2 / 示例版本 v2 — 同一任务重新交付；标题仍指任务书，回执与 delivered-pending-review 指向 v2 回执，产物指向 v2 文件；独立验收后在本行把状态改为 accepted 并给出 v2 裁决落点；保留尝试 1。',
    '    EXAMPLE-PROJECT / EXAMPLE-B / 尝试 1 / 无交付版本 — 交付前取消；状态 cancelled 用纯文本，回执项记 cancelled 并注明未交付；取消裁决若已存在，只在产物/裁决列链接该裁决。',
    '',
    '## 正式表',
    '',
    '正式表只有下列表头与分隔行，初始化零条记录。本版 scaffold 写空表；仓库内已有的历史任务不回填。后续人工可登记已知任务和已有任务包的链接。',
    '',
    '| 任务 ID | 任务书 | 交付回执 | 产物/裁决 | 状态 | 尝试/版本 | 备注 |',
    '|---|---|---|---|---|---|---|',
  ];
  return `${lines.join('\n')}\n`;
}

/**
 * Lay out a project skeleton. **Does not copy kit content**: only the path and version are
 * recorded (single source of truth). Existing files are skipped by default and not overwritten
 * (use --force). `.gitignore` is the exception: always append-only.
 */
export function scaffold(options: ScaffoldOptions): ScaffoldResult {
  const root = resolve(options.target);
  const kitDir = resolve(options.kitDir);
  const kitVersion = readKitVersion(kitDir);
  if (!kitVersion) {
    throw new Error(`Cannot read the kit version: ${kitDir}/版本说明.md`);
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
  write('docs/engineering/tasks/README.md', tasksReadme());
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
