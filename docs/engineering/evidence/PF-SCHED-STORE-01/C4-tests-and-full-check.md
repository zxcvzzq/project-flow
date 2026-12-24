# C4 — 多进程并发测试、先红后绿与 OP-008 独占全量门禁

- 任务：PF-SCHED-STORE-01（builder）
- 测试文件：`tests/scheduler-store.test.ts`（37 个独立 `test(...)`，无外部网络/模型/依赖）
- 冻结基线：`a4d4fd12587f3dc79acca049d9c86b40494d1a41`

## 1. 先红（模块未实现，测试已落盘）

原件：`docs/engineering/evidence/PF-SCHED-STORE-01/red-before.log`

```
# date: 2026-12-24T13:54:54Z
# command: node --test tests/scheduler-store.test.ts
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../src/core/scheduler-store.ts'
✖ tests/scheduler-store.test.ts
ℹ tests 1 / pass 0 / fail 1
exit code: 1
```

## 2. 后绿（同一测试文件，补上实现后）

原件：`docs/engineering/evidence/PF-SCHED-STORE-01/green-scheduler-store.log`、`green-targeted.log`

```bash
$ node --test tests/scheduler-store.test.ts
ℹ tests 37
ℹ pass 37
ℹ fail 0
exit code: 0

$ node --test tests/scheduler-store.test.ts tests/lock.test.ts tests/atomic.test.ts tests/job-journal.test.ts
ℹ tests 73
ℹ pass 73
ℹ fail 0
exit code: 0

$ npm run typecheck
exit code: 0   # typecheck.log

$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
exit code: 0   # docs-check.log
```

测试覆盖（按判据）：

- C1：18 个 test（初始化/重复初始化/未初始化 open、追加顺序、canonical payload 幂等不重写、EVENT_CONFLICT、CAS_CONFLICT、截断尾行/中间损坏/seq 断号行号定位、损坏后 append 零写入、原子快照/升级单无 `.tmp-` 残留、非法输入、LOCK_BUSY）。
- C2：7 个 test（0o600 租约文件与字段、重复 claim LEASE_CONFLICT、错 token renew/release 拒绝、正确 token 延长/删除、list 排序、inspect 死 PID/过期/两者与纯观测不删文件）。
- C3：11 个 test（0o600 O_EXCL 建锁、live/异 UID/未满 300s 争夺、死 PID 同 UID 满 300s 回收并记录 reclaimedStale、损坏锁拒绝且不删、外部测试进程探测拒绝、错 token 释放拒绝、inspect 三态、**双子进程文件屏障真实互斥争用**）。
- C4：2 个 test（**6 个子进程文件屏障同时 appendEvent，同一 expectedStateVersion=0：恰 1 胜者 appended、5 个 CAS_CONFLICT、账本 1 行且 readEvents 零损坏**；`scheduler-store.ts` 零交叉导入守卫，仅允许 node 内置 + lock.ts/atomic.ts/job-journal.ts）。

## 3. 定向回归（含相邻只读模块）

`green-targeted.log`：`node --test tests/scheduler-store.test.ts tests/lock.test.ts tests/atomic.test.ts tests/job-journal.test.ts` → 73 tests / 73 pass / 0 fail，exit 0。未改 `lock.ts` / `atomic.ts` / `job-journal.ts`。

## 4. OP-008 独占全量门禁（`/usr/bin/time -p npm run check`）

- 授权：lead `RUN_FULLCHECK PF-SCHED-STORE-01`（2026-12-24）；执行候选 D `444d36354e6ab4f40fad714ccfe32f88b39b6ed8`。
- 命令：`/usr/bin/time -p npm run check`，完整输出落 `full-check.log`（首行记 started_at / candidate_commit / authorization），退出码原样落 `full-check.exit`。
- 结果：**exit 0**；`ℹ tests 2732`、`ℹ pass 2732`、`ℹ fail 0`、`ℹ cancelled 0`、`ℹ skipped 0`，`duration_ms 412054.841875`，`real 413.21 user 1579.34 sys 509.31`（日志 2026-12-24T14:01:41Z 起，14:08:34Z 完）。
- OP-008 独占采样（`ps -eo pid=,ppid=,etime=,command=`；采样脚本排除自身及祖先，命中条件 `npm run check|npm test|node --test|tests/*.test.ts`；原件 `full-check-ps-pre.txt` / `full-check-ps-mid.txt` / `full-check-ps-post.txt`）：
  - pre（14:01:41Z，启动前）：matches=0；
  - mid（14:01:44Z，运行中约 3s）：matches=12，均为本次 `/usr/bin/time -p npm run check` → `npm run check` → `sh -c npm run typecheck && npm test` → `npm test` → node --test 子进程；无其它会话的 check/test；
  - post（14:08:34Z，结束后）：matches=0。
- 失败尝试原件（如实归档，不作门禁结论）：第一次工具调用在启动全量 check 后因外层 `run_code` 120s 执行上限被中止，进程被杀、没有 exit code（日志末尾 `cancelled 104` 全是中止导致的 cancelled，`fail 0`）；归档为 `attempt1-tool-timeout-full-check.log` / `attempt1-tool-timeout-ps-pre.txt` / `attempt1-tool-timeout-ps-mid.txt`。随后以外层 600s 预算、在 pre 采样确认 0 并发下完整重跑一次，即本节上述 exit 0 记录。
