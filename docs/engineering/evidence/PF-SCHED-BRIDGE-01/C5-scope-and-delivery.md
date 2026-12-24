# C5 证据 · 极窄写集、机械自检与本地交付提交

任务：PF-SCHED-BRIDGE-01；基线（PF_SETUP_OID）：`a4d4fd12587f3dc79acca049d9c86b40494d1a41`；分支 `pf-sched-bridge-01`，不 push、不碰 main/gate。

## 写集

- 只改 `allowed_paths` 内 5 类路径：`src/core/scheduler-bridge.ts`、`src/commands/scheduler-exec.ts`、`tests/scheduler-bridge.test.ts`、`docs/engineering/evidence/PF-SCHED-BRIDGE-01/**`、`docs/engineering/tasks/交付-PF-SCHED-BRIDGE-01.md`。
- 无新依赖、无二进制、无符号链接；未修改任务包/任务书/合同/既有源码/既有测试。
- 机械核对：`git -c core.quotePath=false diff --name-status --no-renames a4d4fd12587f3dc79acca049d9c86b40494d1a41`（`logs/scope-diff-name-status.txt`）与 `git diff --check a4d4fd12587f3dc79acca049d9c86b40494d1a41`（exit 0，`logs/scope-diff-check.txt`）。

## 机械自检（候选提交后记录）

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json --dir=. --json` → exit 0。
- `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json --book=docs/engineering/tasks/任务书-PF-SCHED-BRIDGE-01.md --dir=. --json` → exit 0。
- `node src/cli.ts receipt check ...`、`node src/cli.ts delivery check --task=... --receipt=... --base=a4d4fd12587f3dc79acca049d9c86b40494d1a41 --json`、`node src/cli.ts check-return --task=... --receipt=... --base=a4d4fd12587f3dc79acca049d9c86b40494d1a41` → 日志与真实 exit 见 `logs/receipt-check.*`、`logs/delivery-check.*`、`logs/check-return.*`。
- 仅本地分支提交交付候选/最终 D；未 push、未运行 gate、未写审计评分或独立审查结论。
