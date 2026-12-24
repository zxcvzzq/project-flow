# C5 — 极窄写集、机械自检与 READY_FOR_REVIEW 本地交付

- 任务：PF-SCHED-STORE-01（builder）
- 冻结基线（PF_SETUP_OID）：`a4d4fd12587f3dc79acca049d9c86b40494d1a41`
- 工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-store-01`，分支 `pf-sched-store-01`
- 回执：`docs/engineering/tasks/交付-PF-SCHED-STORE-01.md`，`status: READY_FOR_REVIEW`

## 允许写集（任务包 allowed_paths）

- `src/core/scheduler-store.ts`
- `tests/scheduler-store.test.ts`
- `docs/engineering/evidence/PF-SCHED-STORE-01/**`
- `docs/engineering/tasks/交付-PF-SCHED-STORE-01.md`

## 写集与无污染核对

（候选 D 提交后在此填入实际 `git diff --name-status --no-renames <base>` 输出与 `git diff --check` 退出码。）

## 机械自检

（提交后填入 `task validate`、`task preflight`、`receipt check`、`delivery check --base=<base> --json`、`check-return` 的真实命令与退出码。）

## 未触碰边界

- 未改 `src/cli.ts`、`src/core/lock.ts`、`src/core/atomic.ts`、`src/core/job-journal.ts` 或任何既有源码/测试/文档/任务包。
- 未改合同、任务书、判据、allowed_paths；未新增依赖、二进制或符号链接。
- 未运行 gate、未 merge、未 push；仅本地分支提交；未写 `agent-runs.jsonl`。
- 所有持久化仅写系统临时目录（测试）或显式 `<stateDir>`。
