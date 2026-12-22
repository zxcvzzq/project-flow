# PF-STAGE-AUD-03 / C2 范围、allowed_paths/forbidden 与只读边界

- 日期：2026-12-22；原始输出：`scope-*.log`、`scope-summary.txt`、`task-validate-*.log`、`pre-status.txt`、`post-status.txt`。
- 每支在 final worktree 根独立执行：`git -c core.quotePath=false diff --name-status --no-renames S2..HEAD`、`git diff --numstat --no-renames S2..HEAD`、`git diff --raw --no-renames S2..HEAD`、`git diff --stat S2..HEAD`、`git diff --check S2..HEAD`、`git status --porcelain -uall`、`node src/cli.ts task validate --task=docs/engineering/tasks/<ID>.task.json --json`。

## 逐支结果

| 包 | 实际 diff 路径数 | 状态/模式 | 出 allowed / 命中 forbidden | `git diff --check S2` | task validate |
|---|---|---|---|---|---|
| PF-TOKEN-02 | 10（A×10） | 全部新增普通文件 `100644`，无异常模式 | 0 / 0 | exit 0（无输出） | exit 0，`ok:true`，errors=[]，warnings=[] |
| PF-BUDGET-GATE-01 | 17（A×17） | 全部新增普通文件 `100644`，无异常模式 | 0 / 0 | exit 0（无输出） | exit 0，`ok:true`，errors=[]，warnings=[] |
| PF-RUN-EVIDENCE-01 | 10（A×10） | 全部新增普通文件 `100644`，无异常模式 | 0 / 0 | exit 0（无输出） | exit 0，`ok:true`，errors=[]，warnings=[] |
| PF-RUN-CONTINUE-01 | 10（A×10） | 全部新增普通文件 `100644`，无异常模式 | 0 / 0 | exit 0（无输出） | exit 0，`ok:true`，errors=[]，warnings=[] |

四支均 `--no-renames`：无重命名（状态全为 `A`）；`--numstat` 无 `-\t-\t` 二进制行；`--raw` 全部匹配 `:000000 100644 0000000 <blob> A\t<path>`；无符号链接（mode 120000）或其它模式。

## 路径清单与边界

- **PF-TOKEN-02（10）**：`src/core/role-view.ts`、`src/tools/role-view.ts`、`tests/role-view.test.ts`、`docs/engineering/evidence/PF-TOKEN-02/C1.md`…`C6.md`、`docs/engineering/tasks/交付-PF-TOKEN-02.md`。全部属于该包 allowed_paths（3 个源/测试 + 证据目录 + 回执）。
- **PF-BUDGET-GATE-01（17）**：`src/core/budget-gate.ts`、`src/tools/budget-gate.ts`、`tests/budget-gate.test.ts`、`docs/engineering/evidence/PF-BUDGET-GATE-01/C1.md`…`C6.md`、`budget-gate.test.log`、`cli-scenario-transcript.txt`、`docs-check.log`、`full-check-not-passed.txt`、`red-before-green.log`、`task-validate.log`、`typecheck.log`、`docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md`。全部在该包 allowed_paths 内（3 个源/测试 + 证据目录 + 回执）。
- **PF-RUN-EVIDENCE-01（10）**：`src/core/run-evidence.ts`、`src/tools/run-evidence.ts`、`tests/run-evidence.test.ts`、`docs/engineering/evidence/PF-RUN-EVIDENCE-01/C1.md`…`C6.md`、`docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md`。全部 allowed。
- **PF-RUN-CONTINUE-01（10）**：`src/core/run-continue.ts`、`src/tools/run-continue.ts`、`tests/run-continue.test.ts`、`docs/engineering/evidence/PF-RUN-CONTINUE-01/C1.md`…`C6.md`、`docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md`。全部 allowed。

逐路径判定（含 allowed_paths 原表与 forbidden 命中表）见 `scope-summary.txt`。四支未修改任何 task JSON / 任务书（S2 字节，见 C1 证据）、`src/cli.ts`、`src/commands/**`、既有规则/解析器/测试、其它任务/证据/回执/账本、`docs/kit`、配置或依赖。

## 回执 `## 变更文件` 与实际 diff 交叉核对

- 四份回执的 `## 变更文件` 分别列 9/16/9/9 个路径（除回执自身外全部实际变更）；`listedNotInDiff=[]`，`diffNotListedExcludingReceipt=[]`（`scope-summary.txt`）。check-return 的 CR-12 以 receipt 自身排除，实际 diff 中唯一未在清单的是各回执文件本身，属预期口径；四包 check-return 均通过的原始结果见 `check-return-*.log`。
- 四包 `doc_impact` 均只有非空 `note`（明确只新增内部核心/工具/测试/证据/回执，不改既有文档），无 `update` 路径；与实际 diff 完全一致，无 update 遗漏。

## 审核席自身只读/写入边界

- 主仓开工 HEAD `c27a62df481effa17549bf81d347949de4d64d16`；开工 `git status --porcelain -uall` 仅显示本审计目录的 `pre-status.txt`（创建该目录后立即记录时本席尚未写其它文件；之前主仓工作树无改动）。四支被审 worktree 的 `git status --porcelain -uall` 均为空（HEAD 分别等于各 final）。记录见 `pre-status.txt`。
- 本席写入仅限：`docs/engineering/tasks/交付-PF-STAGE-AUD-03.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-03/**`（全部文件均在此目录，含原始日志/脚本/五份证据与本回执）。未在 `.worktrees/**`、`src/**`、`tests/**`、`docs/engineering/tasks/<其它>`、`.git/**` 写入；未 checkout/reset/stash/commit/push/gate；未修改被审 task/book。
- 收尾状态见 `post-status.txt`：主仓改动仅上述允许路径；四支 worktree HEAD/clean 状态不变。

结论：C2 满足；无越界、无被禁止改动、无未声明/少报/多报，四包范围与回执一致。
