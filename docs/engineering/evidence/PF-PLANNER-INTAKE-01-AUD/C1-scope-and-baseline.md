# C1 · 基线、被审对象与只读边界

判据 ID：C1　独立结论：**met**

## 事实与读数（本席实跑）

- 审计 setup baseline：main `HEAD=43d6f2e2d28bad53ed7cf937ea854d3f1650385d`，tree `cba7faefdc38c4a3a3b7691b7eb70dcdb2aced67`。`git diff --name-status 7e1b7fdf1541f7924f6694a4afa923a18a83d1e7 43d6f2e` 仅新增 `PF-PLANNER-INTAKE-01-AUD.task.json` 与同名任务书两文件；起草时 main `7e1b7fdf…` 的 tree 为任务包所记 `d1e9abad…`。见 `baseline-initial.log`。
- AUD task：`role=auditor`、`read_only=true`、`reviewer=lead`、allowed_paths 仅 `docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01-AUD.md` 与 `docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/**`。包 SHA-256 `80e40c97…`，书 SHA-256 `6f6bb370…`（`baseline-initial.log`）。
- 被审对象：D=`87c66f971f34d49e9d0c07626e63648beab9f90a`，`git show -s --format="%H %P %s"` 显示唯一父 S=`9e676323973c41ea10025dcb8c2ed3b05cb88b03`（`rev-list --parents` fields=2），tree=`103c541f3f59fa81c5607d5a0b0407db48dc9f0e`；分支 `pf-planner-intake-01`，worktree `.worktrees/pf-planner-intake-01` HEAD=D，审阅前 `git status --porcelain -uall` 为空（`baseline-initial.log`、`original-scope.log`、`independent-cli-scenarios.json` 的 `post.dStatus=""`）。
- 已读回：AUD task/book、E4 原 task/book（`PF-PLANNER-INTAKE-01.task.json` 的 C1–C6 与 allowed/forbidden）、D 的交付回执（`交付-PF-PLANNER-INTAKE-01.md`，front matter 与十个 section）、E3 已采纳记录 `docs/engineering/review/审查-PF-CLI-LOOP-01-2026-12-23.md`（status `ACCEPTED_WITH_LIMITATION`、verified_against `96125d7d…`；仅 E3，不构成 E4 判据）。
- 本席写入仅限 AUD 回执与 `docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/**`；D worktree 只读（HEAD、tree、status 全程未变）。main HEAD 未移动；不 commit/push/gate/merge/checkout/reset/stash/新建 worktree。最终 main status 见 `final-state.log`。

## 证据

- `baseline-initial.log`（审阅前 main/D HEAD、tree、status、AUD 包与 process 采样）
- `original-scope.log`（D/S/树/父数与 26 路径）
- `final-state.log`（审阅后状态）
- 同会话早前一轮实跑留存于 `logs/`（`logs/C1-baseline.log`、`logs/01-targeted.log`…`logs/07-static-boundary.log`，16:01–16:02，结果与 16:04 后复核一致）；本轮判定以 16:04 之后的日志为主。

结论：C1 met；无 P0/P1/P2。