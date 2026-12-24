# C5 — 极窄写集、机械自检与 READY_FOR_REVIEW 本地交付

- 任务：PF-SCHED-STORE-01（builder）
- 冻结基线（PF_SETUP_OID）：`a4d4fd12587f3dc79acca049d9c86b40494d1a41`
- 工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-store-01`，分支 `pf-sched-store-01`
- 回执：`docs/engineering/tasks/交付-PF-SCHED-STORE-01.md`，`status: READY_FOR_REVIEW`
- 本地提交：候选 D `444d36354e6ab4f40fad714ccfe32f88b39b6ed8` → 本最终交付提交（`git rev-parse HEAD`，见交接消息）；未 push、未 merge、未运行 gate。

## 允许写集（任务包 allowed_paths）

- `src/core/scheduler-store.ts`
- `tests/scheduler-store.test.ts`
- `docs/engineering/evidence/PF-SCHED-STORE-01/**`
- `docs/engineering/tasks/交付-PF-SCHED-STORE-01.md`

## 写集与无污染核对

`git -c core.quotePath=false diff --name-status --no-renames a4d4fd12587f3dc79acca049d9c86b40494d1a41`
（最终提交后执行，全部为 A，且逐项落在上述 4 类 allowed_paths 内）：

- `A src/core/scheduler-store.ts`
- `A tests/scheduler-store.test.ts`
- `A docs/engineering/tasks/交付-PF-SCHED-STORE-01.md`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/C1-event-journal.md`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/C2-claim-lease-recovery.md`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/C3-full-check-lock.md`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/C4-tests-and-full-check.md`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/C5-scope-and-delivery.md`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/red-before.log`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/green-scheduler-store.log`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/green-targeted.log`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/typecheck.log`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/docs-check.log`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/full-check.log`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/full-check.exit`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/full-check-ps-pre.txt`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/full-check-ps-mid.txt`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/full-check-ps-post.txt`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/attempt1-tool-timeout-full-check.log`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/attempt1-tool-timeout-ps-pre.txt`
- `A docs/engineering/evidence/PF-SCHED-STORE-01/attempt1-tool-timeout-ps-mid.txt`

- `git diff --check a4d4fd12587f3dc79acca049d9c86b40494d1a41` → exit 0（无空白错误）。
- 相对基线无 `package.json` / `package-lock.json` 变化、无新依赖；无二进制与符号链接（仅普通 `.ts`/`.md`/`.log`/`.txt` 文件）。
- 未触碰任何 forbidden_paths：`src/cli.ts`、`src/core/lock.ts`、`src/core/atomic.ts`、`src/core/job-journal.ts`、既有测试/源码/文档/任务包均不在 diff 中。

## 机械自检

以下命令均在最终提交（分支 HEAD）上实跑；均为只读检查，不写工作树：

| 命令 | exit | 关键输出 |
|---|---|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --dir=. --role=builder --json` | 0 | `ok:true`，`errors:[]`，`warnings:[]` |
| `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --book=docs/engineering/tasks/任务书-PF-SCHED-STORE-01.md --dir=. --role=builder --json` | 0 | `ok:true`，`authoring.status:passed`，`findings:[]`，`warnings:[]` |
| `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-STORE-01.md --json` | 0 | `ok:true`，`findings:[]` |
| `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-STORE-01.md --base=a4d4fd12587f3dc79acca049d9c86b40494d1a41 --dir=. --json` | 0 | `ok:true`；`taskValidate` / `receiptPreflight` / `checkReturn` / `gitDiffCheck` 全 `passed`；唯一 warning 为 CR-12「receipt 本身不计入 actual change」约定项 |
| `node src/cli.ts check-return --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-STORE-01.md --base=a4d4fd12587f3dc79acca049d9c86b40494d1a41 --json` | 0 | `ok:true`，`errors:0`，`warnings:1`（同上，仅 receipt 自引用 CR-12 warning） |
| `git diff --check a4d4fd12587f3dc79acca049d9c86b40494d1a41` | 0 | 无输出 |

备注：`check-return` 的 `actualChangedPaths` 按工具约定排除 receipt 自身，因此回执 `## 变更文件` 按仓库惯例列出自身路径只产生 1 条非阻断 CR-12 warning；其余全部声明与真实 diff 一一对应。

## 未触碰边界

- 未改 `src/cli.ts`、`src/core/lock.ts`、`src/core/atomic.ts`、`src/core/job-journal.ts` 或任何既有源码/测试/文档/任务包。
- 未改合同、任务书、判据、allowed_paths；未新增依赖、二进制或符号链接。
- 未运行 gate、未 merge、未 push；仅本地分支提交；未写 `agent-runs.jsonl`。
- 所有持久化仅写系统临时目录（测试）或显式 `<stateDir>`。

## OP-008 全量门禁

授权后的独占完整 `/usr/bin/time -p npm run check` exit 0（2732/2732 pass，0 fail，0 cancelled，real 413.21s），pre/mid/post `ps` matches=0/12（仅本次 check 进程树）/0，日志与采样见 `C4-tests-and-full-check.md` 与同目录 `full-check*` 文件。
