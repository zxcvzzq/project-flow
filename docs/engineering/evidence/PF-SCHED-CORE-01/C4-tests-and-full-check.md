# C4 证据 · 纯度守卫、先红后绿与独占全量门禁

- 实现与测试：`src/core/scheduler.ts`、`src/core/scheduler-router.ts`、`tests/scheduler-core.test.ts`（50 个独立离线 test）。
- 测试覆盖：全部事件类型/状态迁移与非法迁移负例、reducer 幂等与冲突、replay 字节确定性、4 种路径声明形式重叠正反例与对称性、中置通配符异常、并行上限与写集互斥/DAG/preflight 就绪、全部 12 类反馈路由及全部上限分支、升级单与解决校验、静态纯度守卫。
- 静态纯度：测试读取两源码文件断言无 `node:fs`、`node:child_process`、`Date.now`/`new Date()`、`setInterval`/`setTimeout`、无 `scheduler-store/scheduler-bridge/scheduler-exec/dual-seat` 引用、无 console/stdout/stderr 输出；并断言 scheduler.ts import 既有 glob.ts（normalizePath/classifyPathDeclaration/matchPathDeclaration）、router import models.ts（classifyFailure/DEFAULT_QUOTA_PATTERNS/DEFAULT_AUTH_PATTERNS）与 run-continue.ts（decide）。

## 先红后绿原始记录

- 先红：`red-scheduler-core.log` — 写完 `tests/scheduler-core.test.ts` 后、实现模块前运行 `node --test tests/scheduler-core.test.ts`，因 `src/core/scheduler.ts` 不存在报 `ERR_MODULE_NOT_FOUND`，`tests 1 / pass 0 / fail 1`，**EXIT:1**。
- 转绿：`green-scheduler-core.log` — 实现后同一命令 `node --test tests/scheduler-core.test.ts`，`tests 50 / pass 50 / fail 0`，**EXIT:0**。

## 定向与静态验证（均落原始日志）

- `targeted-tests.log`：`node --test tests/scheduler-core.test.ts tests/glob.test.ts tests/models.test.ts tests/run-continue.test.ts` → tests 128 / pass 128 / fail 0，**EXIT:0**（含既有 glob/models/run-continue 回归）。
- `typecheck.log`：`npm run typecheck` → **EXIT:0**。
- `docs-check.log`：`npm run docs:check` → 文档校验通过，**EXIT:0**。

## OP-008 独占全量 check（已完成）

- 流程：候选 D `7cc863325c7c81658b3c4648bb2595ac4863b5f6` 本地提交后发送 `READY_FOR_FULLCHECK PF-SCHED-CORE-01 D=7cc8633...` 停等；收到 `SLOT_FREE` 与 `RUN_FULLCHECK PF-SCHED-CORE-01` 授权后独占运行一次，运行结束即发 `SLOT_FREE` 归还通道。
- 命令：`/usr/bin/time -p npm run check`（唯一一次；工作树 clean，HEAD=`7cc8633`）。
- 原始日志：`full-check.log` — `tests 2745 / suites 0 / pass 2745 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 409463.12`，`real 410.72 / user 1560.19 / sys 499.14`，日志末尾 **EXIT:0**（`full-check-meta.txt` 记录 check_exit 0、开始/结束时间与命令）。
- 并发采样：`full-check-pre.ps.txt`（启动前）、`full-check-mid.ps.txt`（启动后 10s）、`full-check-post.ps.txt`（退出后）为完整 `ps -axo pid,ppid,etime,command` 快照（仅剥离行尾列宽填充空白以满足 `git diff --check`，进程字段不变）；pre/post 仅有采样脚本自身 bash，无其它 `npm run check`/`npm test`/`node --test`/`tsc` 进程；mid 中 `node --test` 及其 8 个子进程全部属于本次 check 进程树 `56034 (/usr/bin/time) → 56036 (npm run) → 56060 (sh -c) → 56095 (npm test) → 56125 (node --test)`，无其它 check/test 并发。
- 结论：OP-008 独占全量门禁真实 exit 0、0 fail；定向/静态验证与本全量结果一致，无未验证的全量项。
