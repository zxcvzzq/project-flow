# C6 · 窄写集、双侧机械自检与严格三选一结论

- 独立脚本 `scripts/c6-scope.mjs`；S=`080af007e2417d56d4c28018f2676b426360334a`，D=`23d79f4dcfab5394bcf5f565a7cd1905dfe3c486`。`git -c core.quotePath=false diff --name-status --no-renames S D`：51 项（37 A / 14 M），51 项全在 builder `allowed_paths`，forbidden 命中 0；evidence 33、receipt 1、plugin 10、src 5、tests 2。
- `git diff --numstat`：binary 0；`git diff --summary` / `git ls-tree`：symlink 0、非 blob 0；package/lock 等依赖清单变更 0。doc_impact.update 两文档（`dsh-pf-route-config/README.md`、`dsh-pf-route-config/docs/DETAIL.md`）均在真实变更与 builder 回执中（缺失 0）。`git diff --check S D` exit 0。详见 `logs/audit-c6-scope.log`。
- builder 机械自检（cwd=clean D）：`task validate` exit 0、`task preflight` exit 0、`receipt check` exit 0、`delivery check --base=S` exit 0（仅 CR-12 warning：回执自身路径被 check-return 的 actualChangedPaths 排除；非 error）。详见 `logs/audit-builder-mechanical.log`。
- 本审计自身机械自检（AUD_SETUP=`9290b9b828ee4323950e2c67f68c80fb62cfe26c`）：`task validate` exit 0、`task preflight` exit 0、`receipt check` exit 0、`check-return --base=AUD_SETUP --repo=main` exit 0（errors=0，warnings=1 仅为回执自身路径被 actualChangedPaths 排除的 CR-12 warning；无未声明证据/无红绿/行号错误）。详见 `logs/audit-self-task-validate.log`、`logs/audit-self-task-preflight.log`、`logs/audit-self-receipt-check.log`、`logs/audit-self-check-return.log`。

## 结论依据

- C1–C3、C5–C6 满足；C4 的 F-01（含空格 POSIX 绝对路径未完整脱敏，见 C4 证据）仍开放，因此按严格三选一输出 `CHANGES_REQUESTED`，不输出任务书另处的 `ACCEPTED_WITH_LIMITATION`。
- 本审计未执行 commit/merge/gate/push，未改源码、测试、插件、任务包、设计合同或 builder 证据；D worktree 验前/验后 clean。