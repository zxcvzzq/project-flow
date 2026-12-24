# C5 证据 · 极窄写集、机械自检与本地交付

- 冻结 setup：`a4d4fd12587f3dc79acca049d9c86b40494d1a41`（分支 `pf-sched-core-01`）。
- 允许写集仅：`src/core/scheduler.ts`、`src/core/scheduler-router.ts`、`tests/scheduler-core.test.ts`、`docs/engineering/evidence/PF-SCHED-CORE-01/**`、`docs/engineering/tasks/交付-PF-SCHED-CORE-01.md`。
- 未改合同/任务包/任务书/既有源码/既有测试/README/scripts/依赖/锁文件；未运行 gate、未 push、未创建二进制或符号链接。
- 候选阶段写集与空白检查：见 `scope-diff.log`（`git -c core.quotePath=false diff --cached --name-status --no-renames a4d4fd12587f3dc79acca049d9c86b40494d1a41` 与 `git diff --check --cached a4d4fd12587f3dc79acca049d9c86b40494d1a41`，候选提交前快照）。
- 机械自检日志：`task-validate.log`、`task-preflight.log`、`receipt-check.log`、`delivery-check.log`、`check-return.log`（命令与真实退出码）。
- 本地分支提交交付：候选 D `7cc863325c7c81658b3c4648bb2595ac4863b5f6`（tree `edfb56b358e16fa62b4afaebdb358e3dc9794306`），授权独占 `/usr/bin/time -p npm run check` 真实 exit 0（2745/2745 pass，见 `C4-tests-and-full-check.md` 与 `full-check*.log/ps.txt`），随后更新最终回执与证据并本地提交最终 D；未碰 main、未运行 gate、未 push。
