# C5 证据 · 极窄写集、机械自检与本地交付提交

任务：PF-SCHED-BRIDGE-01；基线（PF_SETUP_OID）：`a4d4fd12587f3dc79acca049d9c86b40494d1a41`；分支 `pf-sched-bridge-01`，不 push、不碰 main/gate。

## 写集

- 只改 `allowed_paths` 内 5 类路径：`src/core/scheduler-bridge.ts`、`src/commands/scheduler-exec.ts`、`tests/scheduler-bridge.test.ts`、`docs/engineering/evidence/PF-SCHED-BRIDGE-01/**`、`docs/engineering/tasks/交付-PF-SCHED-BRIDGE-01.md`。
- 无新依赖、无二进制、无符号链接；未修改任务包/任务书/合同/既有源码/既有测试。
- 机械核对：`git -c core.quotePath=false diff --name-status --no-renames a4d4fd12587f3dc79acca049d9c86b40494d1a41`（`logs/scope-diff-name-status.txt`）与 `git diff --check a4d4fd12587f3dc79acca049d9c86b40494d1a41`（exit 0，`logs/scope-diff-check.txt`）。

## 机械自检（候选提交后记录）

- 候选 D1：`ad28f4bd2126aa5df1b960c276549ea5be02cb7c`，tree `4b50341bea40b3a8ae709ab5648532740e8fa1eb`（随后仅补充自检日志与证据，代码不变）。
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json --dir=. --json` → exit 0（`logs/task-validate.*`）。
- `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json --book=docs/engineering/tasks/任务书-PF-SCHED-BRIDGE-01.md --dir=. --json` → exit 0（`logs/task-preflight.*`）。
- `node src/cli.ts receipt check --task=... --receipt=... --json` → exit 0（`logs/receipt-check.*`）。
- `node src/cli.ts delivery check --task=... --receipt=... --base=a4d4fd12587f3dc79acca049d9c86b40494d1a41 --json` → exit 0，四步 taskValidate/receiptPreflight/checkReturn/gitDiffCheck 全 passed（`logs/delivery-check.*`）。首次曾因新增日志 `logs/typecheck.txt` 末尾多一个空行导致 gitDiffCheck exit 2；规范化日志尾空行后重跑 exit 0。
- `node src/cli.ts check-return --task=... --receipt=... --base=a4d4fd12587f3dc79acca049d9c86b40494d1a41` → exit 0（`logs/check-return.*`）。
- OP-008 全量：授权后 pre/mid/post ps 采样确认通道独占，完整 `/usr/bin/time -p npm run check` exit 0（2726/2726 pass，real 353.48s；`logs/full-check.*`、`logs/ps-*.txt`），随后补充全量结果到最终回执并本地提交最终 D。
- 仅本地分支提交交付候选/最终 D；未 push、未运行 gate、未写审计评分或独立审查结论。
