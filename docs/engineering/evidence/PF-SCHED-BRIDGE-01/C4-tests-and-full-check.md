# C4 证据 · 全离线测试、先红后绿与 OP-008 独占全量门禁

任务：PF-SCHED-BRIDGE-01；新增测试：`tests/scheduler-bridge.test.ts`（31 个独立离线 test）。

## 先红 → 后绿原件

- 先红：实现文件落盘前运行 `node --test tests/scheduler-bridge.test.ts`，真实 exit 1；失败为 `ERR_MODULE_NOT_FOUND .../src/core/scheduler-bridge.ts`，tests 1 / pass 0 / fail 1。原件：`logs/red-targeted.txt`、`logs/red-targeted.exit`（内容 `1`）。
- 后绿：同一命令在 `src/core/scheduler-bridge.ts` 与 `src/commands/scheduler-exec.ts` 落盘后运行，真实 exit 0；tests 31 / pass 31 / fail 0。原件：`logs/green-targeted.txt`、`logs/green-targeted.exit`（内容 `0`）。

## 离线覆盖

- 全部测试使用系统临时目录 + 系统临时 git 仓 + `process.execPath -e` 本地 mock CLI / mock bridge；零真实模型、零网络、零真实 DSH 宿主。
- 覆盖：validate/parse ACK/Outcome 正反例与 4096B 截断；8787/8812 禁连端口在子进程启动前拒绝；bridge sync/async/blocked/坏 JSON/多行/dispatchId 不一致；manual outbox 原子写入且无 agent-runs.jsonl；readOnly 硬门（含无 estimate 可写候选）；builder detach worktree 不动主仓；auditor 独立 clone 与审后篡改/HEAD 移动检出；mechanical check 血缘/clean/runDeliveryCheck；预检五项正反例；dry-run 零 side effect；预算 reserve 拒绝不启动、异常最坏结算；cli-run-task quota 切候选、auth 立即停；synthetic-fixture 缺 runner fail-closed；Wave 1A/1B 零交叉导入静态守卫。

## 命令与真实 exit

| 命令 | exit | 结果 |
|---|---|---|
| `node --test tests/scheduler-bridge.test.ts`（实现前） | 1 | `ERR_MODULE_NOT_FOUND`，先红 |
| `node --test tests/scheduler-bridge.test.ts`（实现后） | 0 | 31/31 pass |
| `node --test tests/scheduler-bridge.test.ts tests/dual-seat.test.ts tests/run.test.ts tests/run-budget.test.ts tests/delivery-check.test.ts tests/task-preflight.test.ts` | 0 | 208/208 pass |
| `npm run typecheck` | 0 | tsc --noEmit 通过 |
| `npm run docs:check` | 0 | 文档校验通过（启动包 v4.6） |

日志：`logs/targeted-regressions.txt`、`logs/typecheck.txt`、`logs/docs-check.txt` 及对应 `.exit` 文件。

## OP-008 独占全量门禁

- 候选 D `75a8d32e0748b79bf8bc971653fc08a700d92452`（tree `9278e0cf295ccc0e46dbddb57fd1283bf6b2122e`）提交后向 lead 发送 `READY_FOR_FULLCHECK PF-SCHED-BRIDGE-01 D=75a8d32e0748b79bf8bc971653fc08a700d92452`，停等；收到 `RUN_FULLCHECK` 授权后独占执行一次。
- pre/mid/post `ps` 采样：pre 匹配 check/test 进程 0；mid 仅本任务自身进程树（`/usr/bin/time -p npm run check` → `npm test` → `node --test tests/...` 全部文件，12 个匹配进程）；post 匹配 0。原件 `logs/ps-pre.txt`、`logs/ps-mid.txt`、`logs/ps-post.txt`。
- 命令：`/usr/bin/time -p npm run check`（独占完整运行一次）→ **exit 0**；tests 2726 / pass 2726 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 352435.864；real 353.48s。日志：`logs/full-check.txt`、`logs/full-check.exit`（内容 `0`）。
