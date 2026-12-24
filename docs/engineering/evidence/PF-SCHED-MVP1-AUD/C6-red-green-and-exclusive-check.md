# C6 · 四包红→绿落仓原件核查与干净 D_SCHED 树 OP-008 独占全量门禁

## 1. 四包先红（exit 1）→ 后绿（exit 0）原件（均在 D_SCHED 提交树内）

| 包 | 红原件（exit 1） | 绿原件（exit 0） | 绿版 tests / pass | 达标阈值 | assert.* 出现次数 |
|---|---|---|---:|---:|---:|
| PF-SCHED-CORE-01 | `red-scheduler-core.log`（末尾 `EXIT:1`，ERR_MODULE_NOT_FOUND，fail 1） | `green-scheduler-core.log`（`EXIT:0`） | 50 / 50 | ≥28 | 326 |
| PF-SCHED-STORE-01 | `red-before.log`（`exit code: 1`，fail 1） | `green-scheduler-store.log`（`exit code: 0`） | 37 / 37 | ≥20 | 180 |
| PF-SCHED-BRIDGE-01 | `logs/red-targeted.txt` + `logs/red-targeted.exit` = 1（fail 1） | `logs/green-targeted.txt` + `logs/green-targeted.exit` = 0 | 31 / 31 | ≥20 | 147 |
| PF-SCHED-CLI-01（e2e） | `red-before-e2e.log` + `red-before-e2e.exit` = 1（断言失败，非缺模块） | `green-e2e.log` + `green-e2e.exit` = 0 | 26 / 26 | ≥18 | 357 |

- 四份绿日志均为 `fail 0 / cancelled 0 / skipped 0 / todo 0`，pass=tests；四份红日志为真实先红输出（存在 exit 1 记录）；无空壳：`^test(` 数量与日志 tests 相等（50/37/31/26），assert.* 数量见上表（326/180/147/357）。
- 原始 red/green 摘要见 C1..C4 证据及 D_SCHED 树内四目录原件；本审计未改任何 builder 证据。

## 2. typecheck / docs:check（在干净 D_SCHED 工作树）

- `/usr/bin/time -p npm run typecheck` → **exit 0**（`C6-typecheck.log`；`real 0.97`，tsc --noEmit 无输出）。
- `/usr/bin/time -p npm run docs:check` → **exit 0**（`C6-docs-check.log`；「文档校验通过（启动包 v4.6，工具 0.1.0）」）。

## 3. OP-008 独占全量 `npm run check`（D_SCHED clean 树）

- 开始时间 2026-12-24T23:20:06+08:00，结束 23:26:58+08:00；本轮独立独占运行一次全量 check，命令 `/usr/bin/time -p npm run check`（cwd=clean D_SCHED worktree）。目录内另有更早的 full-check.* 旧产物（mtime 23:05–23:13、exit 0、duration_ms 466239），早于本轮、无重叠，不计入本轮 OP-008 结论。
- ps 采样（完整保存 `C6-ps-pre.txt` / `C6-ps-mid.txt` / `C6-ps-post.txt`）：
  - pre：匹配 `npm run check|node --test|tsc --noEmit|npm test` 且排除采样自身的进程行 = **0**。
  - mid（23:20:26，启动后 20s）：匹配行 = 12，全部为本轮单一进程树（根 `/usr/bin/time -p npm run check` pid 22060 → npm → sh → npm test → 1 个 node --test 主进程 + 其 worker 子进程），未见其他并发测试/全量进程。
  - post（23:26:58）：匹配行 = **0**。
  - 说明：主机另有 1 个非测试类 `agy` planner 进程常驻（CPU 占用低，未被本审计启动，不属于测试/全量门禁进程，采样原始 ps 中可见）；按 lead 派审确认无其它测试/全量进程，本审计未新起别的全量/测试进程。
- 结果：**exit 0**（`C6-full-check.exit` = exit=0；`C6-full-check.log`）：`ℹ tests 2839 / ℹ pass 2839 / ℹ fail 0 / ℹ cancelled 0 / ℹ skipped 0 / ℹ todo 0`，`ℹ duration_ms 411340.046334`，`real 412.55`。
- 跑后复核：D_SCHED worktree `git status --porcelain=v1 -uall` = 0 行；HEAD 仍 = 9b7e38ba…，tree 未动（仍 clean）。

## 结论

C6 met。证据：C6-typecheck.*、C6-docs-check.*、C6-ps-{pre,mid,post}.txt、C6-full-check.log、C6-full-check.exit、C6-full-check-run.txt。
