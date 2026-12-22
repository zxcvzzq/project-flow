# C2 证据 — 范围、allowed/forbidden、doc_impact 与只读边界

被审 worktree cwd：/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-evidence-02；
基线 S5=d4c47c09549aaedc3bf3c3c353fc703d82b90b0d；HEAD=D=3b92d9ad2d5077a183834806b152b2da7243950b。
本席执行的原始输出：audit-c2-namestatus.txt、audit-c2-stat.txt、audit-c2-check.txt、
audit-c2-task-validate.json、scope-summary.txt、scope-renames.txt、scope-allowed.json。

## 1. 实际 diff（13 路径）

git -c core.quotePath=false diff --name-status --no-renames S5..HEAD exit 0
（audit-c2-namestatus.exit=0，原始行见 audit-c2-namestatus.txt）：

- M src/cli.ts、src/commands/run.ts、src/tools/run-evidence.ts、tests/run-evidence.test.ts
- A src/commands/run-evidence.ts、tests/run-evidence-runner.test.ts
- A docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md … C6.md（6 份）
- A docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md

合计 13（--stat：13 files changed, 2479 insertions(+), 788 deletions(-)，exit 0，audit-c2-stat.txt）。
git diff --check S5 exit 0、stdout/stderr 空（audit-c2-check.exit=0）。
不传 --no-renames 的 git diff --name-status S5..HEAD 仍全是 A/M、无 R
（scope-renames.txt，exit 0）；git diff --summary 仅显示新普通文件 create mode 100644，无 mode change/symlink
（scope-summary.txt，exit 0；raw 模式见 chain-git.txt：修改文件为 100644/100755 原 mode）。无二进制/异常模式。

PF-RUN-EVIDENCE-02.task.json:146-156 有 9 条 allowed_paths，含 src/core/run-evidence.ts；
实际 diff 不含 src/core/run-evidence.ts（scope-allowed.json 中 allowed_but_unchanged 仅此一项，
core_run_evidence_changed=false），未把未改文件写进实际 diff。

scope-check.mjs 独立按 allowed_paths/forbidden_paths 核对 13 行：changed_count=13、
expected_count=13、all_allowed=true、none_forbidden=true（scope-allowed.json，exit 0）。
无 package.json/package-lock.json 变更（package_json_changed=false），无新依赖。
未修改 task/book（字节与 S5 相同，见 chain-integrity.md）、既有任务/回执/证据/账本、旧 E1-B1/budget/core、
skills、docs/kit、配置。

## 2. doc_impact 交叉核对

PF-RUN-EVIDENCE-02.task.json:390-392 的 doc_impact 只有 note：
“本包只新增/修改 run-evidence I/O 抽取、runner/CLI 接线、测试、证据与回执；帮助文字在 src/cli.ts 内更新，
但不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档。没有必须更新的既有文档。”

实际 diff 的文档部分仅新增 6 份 C1–C6 证据与 1 份交付回执，无被要求更新的既有文档；
回执 ## 变更文件 12 条（排除回执自身）与 6 源码/测试 + 6 证据一致（见 check-return.md）。
声明、实际 diff、回执三者一致，无少报/多报/未声明路径。

## 3. task validate 与 clean

node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --json：
exit 0（audit-c2-task-validate.exit=0），stdout 原始 JSON 含
"ok":true,"errors":[],"warnings":[]（audit-c2-task-validate.json；head=H、base=72552388… 为 CLI 回显字段）。
worktree git status --porcelain -uall 为空（worktree-status-after-tests.txt，exit 0）。

## 4. 审计席自身写入边界

开工 main HEAD=72552388ec9f6a8a5a165c15aa9475850d0d21f4（freeze PF-STAGE-AUD-06 task/book 的 setup 提交），
开工 git status --porcelain -uall 为空；被审 worktree HEAD=D、status 为空。审计未 commit/push/gate、未改被审 worktree 源码/测试/回执/证据。
允许写集仅为 docs/engineering/tasks/交付-PF-STAGE-AUD-06.md 与 docs/engineering/evidence/PF-STAGE-AUD-06/**；
实际新增文件清单见回执 ## 变更文件（CR-12 排除回执自身），结束时主仓未出现允许域外 tracked/untracked 修改。

程序偏差（如实记录）：取证时两次从 worktree cwd 误用 ../ 重定向，临时输出落在
.worktrees/audit-c2-*（12 个）与 .worktrees/help-output.*（3 个），位于允许写集之外、但均不被 git 跟踪且不在被审 worktree 内。
已立即原样移入 docs/engineering/evidence/PF-STAGE-AUD-06/ 并从 .worktrees/ 删除；被审 worktree 仍 clean、tracked 内容未变。
此审计程序偏差列于回执“需要人工复核”，不改变 C2 对被审包范围的结论。
结论：C2 met。
