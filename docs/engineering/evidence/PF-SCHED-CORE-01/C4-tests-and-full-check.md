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

## OP-008 独占全量 check

- 候选 D 已提交后按 lead 绑定发送 `READY_FOR_FULLCHECK PF-SCHED-CORE-01 D=<sha>`，停等 `RUN_FULLCHECK PF-SCHED-CORE-01` 授权。
- 本候选版证据的未验证项：完整 `npm run check` 尚未在授权独占窗口运行，pre/mid/post `ps` 采样与原始日志待授权后追加到本节并更新回执。
