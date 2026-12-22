# C2 证据 · 范围、allowed_paths/forbidden、doc_impact 与只读边界（PF-STAGE-AUD-05）

全部命令在 `.worktrees/pf-run-budget-01`（final HEAD `d5895a46…`）cwd 执行，退出码原样取得（未接管道）。原始输出：`scope-and-boundaries.raw.txt`、`scope-diff.txt`、`source-diff.txt`、`allow-check.out.json`、`scope-blobs.json`、`commands-exit.txt`、`extra-checks.txt`。

## 1. 实际 diff（S4..HEAD）

`git -c core.quotePath=false diff --name-status --no-renames 773b8f6…..HEAD` exit 0，21 路径：

| 状态 | 路径 | 归属 |
|---|---|---|
| A | `docs/engineering/evidence/PF-RUN-BUDGET-01/C1.md`–`C6.md`（6） | D 文档提交 |
| A | `docs/engineering/evidence/PF-RUN-BUDGET-01/check-return.log`、`docs-check.log`、`full-check.log`、`help.log`、`red-before-green.log`、`scope-check.log`、`targeted-tests.log`、`task-validate.log`、`typecheck.log`（9） | D 文档提交 |
| A | `docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md` | D 文档提交 |
| M | `src/cli.ts` | I 实现提交 |
| M | `src/commands/run.ts` | I 实现提交 |
| A | `src/core/run-budget.ts` | I 实现提交 |
| A | `src/commands/run-budget.ts` | I 实现提交 |
| A | `tests/run-budget.test.ts` | I 实现提交 |

- 计数：21 个文件；`--stat` = `21 files changed, 4166 insertions(+), 2 deletions(-)`；无重命名（用了 `--no-renames`，且 summary 只有 create mode/修改，无 rename）。
- I 提交（`S4..I`）恰 5 个源码/测试路径；D 提交（`I..D`）恰 16 个 docs 路径（6 个 C 证据 + 9 个 log + 回执），无 src/tests（`allow-check.out.json` 的 `iCommitFiles`/`dCommitFiles`）。
- `--numstat` 全为新增行数字（无二进制 `-`）；`verify-blobs.mjs` 无二进制、无软链；`src/cli.ts` 两处均为 100755（S4 基线即 100755，未改 mode）；其余 100644。

## 2. allowed_paths / forbidden / doc_impact 对照

`PF-RUN-BUDGET-01.task.json` 的 `allowed_paths`（8 条）：`src/core/run-budget.ts`、`src/commands/run-budget.ts`、`src/commands/run.ts`、`src/cli.ts`、`tests/run-budget.test.ts`、`tests/run.test.ts`、`docs/engineering/evidence/PF-RUN-BUDGET-01/**`、`docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md`。

- `allow-check.out.json`：`allAllowed:true`、`anyForbidden:false`、`forbiddenHits:[]`；21 路径全部命中 allowed。`tests/run.test.ts` 虽在 allowed 中但 `runTestChanged:false`（未改）。
- 未改：task/book（SHA-256 与 S4 相同，见 `chain-integrity.md`）、`src/core/budget-gate.ts`、`src/commands/managed-job.ts`、`src/commands/run-evidence.ts` 与其它入口/核心/任务/证据/配置（`git diff --name-only` 对保护路径无输出，exit 0）。
- 无新依赖/配置变更：`git diff --name-only S4..HEAD -- package.json package-lock.json models.json models.example.json .flow.json gate.json` 无输出（`extra-checks.txt`）。
- `doc_impact` 只有 `note`，无 `update`；note 原文：本包只新增内部预算接线 helper、runner/CLI 接线改动、测试、证据与回执；run usage/help 在 `src/cli.ts` 内更新，但不改 `docs/DESIGN.md`、`AGENTS.md`、skills 或既有文档，四入口文档与帮助统一在后续任务同步。实际 diff 与之一致（仅上述 21 路径，无设计/入口文档变更）；被审回执 `## 变更文件` 20 条 bullet = 实际 21 路径 − 回执自身，逐条一致（见 `check-return.md`）。
- `git diff --check S4` exit 0（无输出）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --json` exit 0：`ok:true, errors:[], warnings:[]`（`run-budget-task-validate.json`）。注：其返回的 `base` 是当前主仓 HEAD `74c5fea…`，`head` 是任务包作者观察 `377e1c7…`；验证以 S4 为准。

## 3. 审核席只读边界

- 开工时主仓 HEAD `74c5fea7a7e463a6709641a071da65b4b5b0f2bd`、`git status --porcelain -uall` 为空；被审 worktree HEAD `d5895a46…`、status 为空。
- 本席写入仅：`docs/engineering/tasks/交付-PF-STAGE-AUD-05.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-05/**`（所有证据文件 + 五份分析 md）。未改被审 worktree/main 的已跟踪文件；未 checkout/reset/stash/commit/push/gate；未运行 flow run/gate。
- 实跑测试/命令在 worktree 内执行后 `git -C .worktrees/pf-run-budget-01 status --porcelain -uall` 仍为空（`commands-exit.txt` 的 before/after 均无行；`extra-checks.txt`）；测试使用临时目录/临时 `FLOW_HOME` 与假本地 executor。
- 本席自检的交付 base 用主仓当前 HEAD `74c5fea…`（冻结本审计任务包/书的 setup 提交），不是被审 S4 `773b8f6…`；见 `check-return.md`。
- 任务包 `repo.head=773b8f6…` 是审计派工时观测值，主仓现在多了一个冻结本审计包/书的提交 `74c5fea…`；`delivery.base: HEAD` 解析为 `74c5fea…`，`task validate` 亦报 `base=74c5fea…`。

## 4. 未验证

- 未逐文件人工复核 4166 行新增内容（只读抽验关键实现与全部测试运行；源码 diff 已保存 `source-diff.txt`）。
- 未验证远端/CI 环境；未在其它操作系统或 Node 版本运行。