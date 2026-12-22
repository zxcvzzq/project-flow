# PF-STAGE-AUD-10 · C2 证据 · 范围、allowed_paths/forbidden、doc_impact 与只读边界

## 1. 实际 diff（cwd=/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-02）

- `git -c core.quotePath=false diff --name-status --no-renames 735161787ad170bc553649532a9416cc30f68cb3..HEAD` → 21 条；`git diff --numstat` 21 行；`--stat` → `21 files changed, 4766 insertions(+), 55 deletions(-)`（与声明一致）。原始摘要在 `aud10-scope-summary.txt`（`A=16 M=5 notAllowed=0 forbiddenHit=0`）。
- 5 个 M：`src/core/run-budget.ts`、`src/commands/run-budget.ts`、`src/commands/managed-job.ts`、`src/cli.ts`、`tests/run-budget.test.ts`。
- 16 个 A：`tests/managed-job-budget.test.ts`；`docs/engineering/evidence/PF-RUN-BUDGET-02/` 下 C1.md–C6.md 六份与 `docs-check.log`、`full-check.log`、`help.log`、`red-before-green.log`、`scope-check.log`、`targeted-tests.log`、`task-validate.log`、`typecheck.log` 八份；`docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md`。
- 模式：`git ls-tree D` → 100644×20 + 100755×1（仅 `src/cli.ts`；`git diff --raw` 显示其 100755→100755，未改模式）；无 120000 符号链接、无重命名、numstat 无 `-`（二进制）行。
- `git diff --check 73516178…` → exit 0，stdout 0 B / stderr 0 B（`aud10-diff-check.*`）。
- worktree `git status --porcelain -uall`：审计前 0；本席跑完三文件测试、typecheck、docs:check 后复核仍 0（只读测试仅写系统临时目录）。

## 2. allowed_paths / forbidden_paths / doc_impact

- 被审 task（D 字节）`allowed_paths` 8 条：`src/core/run-budget.ts`、`src/commands/run-budget.ts`、`src/commands/managed-job.ts`、`src/cli.ts`、`tests/managed-job-budget.test.ts`、`tests/run-budget.test.ts`、`docs/engineering/evidence/PF-RUN-BUDGET-02/**`、`docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md`。
- 本席 `aud10-scope.mjs` 按 `*`/`**` 通配逐路径匹配：21/21 allowed；`forbidden_paths`（101 条）对 21 路径命中 0（`aud10-scope-summary.txt`）。
- `doc_impact` 只有 `note`、无 `update`：“本包只新增 managed 预算接线 helper/CLI/测试证据与回执；run/job help 在 src/cli.ts 内更新。按 B1 口径不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，因此无必须更新的既有文档。” 本席读回：实际仅 `src/cli.ts` 的 `RUN_USAGE`/`JOB_USAGE` 文本更新（`git diff` 的 help 行），没有 docs/ 产品文档改动，与 note 一致；DOC-01 无 update 列表，不触发。
- 关键保护文件相对 S9 无 diff（`git diff --name-only S9..D -- <p>` 空）：`src/core/budget-gate.ts`、`src/core/managed-job.ts`、`src/commands/run.ts`、`src/commands/job-supervisor.ts`、`tests/managed-job-cli.test.ts`、`docs/DESIGN.md`、`AGENTS.md`、`package.json`、`package-lock.json`、`gate.json`、`models.json`。无新依赖、未改配置/脚本/其它任务与账本（21 路径之外即无 diff）。
- 被审 `scope-check.log`（1175 B，sha256 `2549181a…`）读回：name-status 21 条（同上）+ `git diff --check S9` 段 `EXIT=0`。

## 3. 任务校验 / 交付门

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --json`（cwd=worktree）→ exit 0，`ok:true`，`errors:[]`，`warnings:[]`，stderr 0 B（`aud10-task-validate.json/.exit/.stderr`；另有非本席创建的 `aud10-task-validate-audited.*` 同值）。
- 被审 `task-validate.log`（260 B，sha256 `e5eb49da…`）：`ok:true, errors:[], warnings:[]`。

## 4. 只读边界（本席写入域）

- 本席写入仅：`docs/engineering/evidence/PF-STAGE-AUD-10/**` 与 `docs/engineering/tasks/交付-PF-STAGE-AUD-10.md`。未改 main 其它路径、被审 worktree、被审 task/book/回执/证据/源码/测试、B1 资料、配置、账本、skills、docs/kit；未 checkout/reset/stash/commit/push/gate；未启动真实模型/网络请求。
- 审计前后 worktree `git status --porcelain -uall` 均为 0（未在被审 worktree 写文件）。`git fsck --no-progress` 未另行执行；缺对象检查通过 `git log`/`git show`/`git cat-file` 读回 21 路径未见缺失。
- 并发写入观察：审计期间证据目录出现一组本席未创建的文件——`aud10-env.txt`、`aud10-head.txt`、`aud10-scope.txt`、`aud10-scope.exit`、`aud10-scope.stderr`、`aud10-check-return-audited.{json,exit,stderr}`、`aud10-task-validate-audited.{json,exit,stderr}`、`aud10-diff-name-status.txt`、`aud10-diff-stat.txt`、`aud10-diff-check.out`、`aud10-typecheck.{out,err}`、`aud10-docs-check.{out,err}`、`aud10-targeted-tests.{out,err}`、`aud10-worktree-status-after.txt`（mtime 06:10–06:12）。本席未创建也未删除；读回其内容与本席独立结果一致（例如 `aud10-check-return-audited.json` 同为 `ok:true, errors 0, warnings 0`；`aud10-head.txt`=D；`aud10-env.txt` 的 Node/OS 同本席）。因 CR-12 以工作区实际新增文件为准，这些文件一并列入本审计回执的 `## 变更文件`；其来源请 lead 复核（另见 `verdict-and-limits.md` 独立性记录与回执「需要人工复核」）。
