# C3 · Host 进度服务与端点升级

## 实现

- `dsh-pf-route-config/src/progress-service.js`：
  - `redactAbsolutePaths` 改为仅匹配绝对路径起点：`/(^|[\s(\uFF08[\{"'`:：=,])((?:\/[A-Za-z0-9._-]+)+)/g → $1[path]`，并保留盘符 `[A-Za-z]:\\...` → `[path]`；`src/core/scheduler.ts` 与 `dsh-pf-route-config/client.js` 等相对路径不再被改成 `src[path]`。
  - 导出兜底纯函数 `formatDisplayTitle(rawTitle, taskId)`（与核心同规则）。
  - `getProgress` 默认 `reviewScope='plan'`（仍接受显式 all|plan 与 reviewLimit 1..20）；`runProgress` 始终追加 `--now=<YYYY-MM-DDTHH:mm:ss.sssZ>`（由 `new Date(now()).toISOString()` 生成），并仅在经校验的 `PF_PROGRESS_SCHED_STATE_DIR`（`options.schedStateDir` 或环境变量）存在时追加 `--sched-state-dir=<dir>`；该目录校验：非空绝对路径、无 NUL、存在、非符号链接、目录、属主为当前用户、`mode & 0o022 === 0`、祖先无非系统符号链接；不满足返回 503 `PROGRESS_SCHED_DIR_UNSAFE`（不调用 runner）。
  - `projectProgressForPanel` 白名单投影增补：任务（current/next/upcoming 共用）`displayTitle`、`activeRunSource`（仅 agent_runs|active_marker|sched_claim）、`activeRunStartedAt`、`activeRunSessionRef`；`reviews.recent` 的 `title`/`displayTitle`/`role`/`taskStatus`；`reviews.unadoptedAuditReceipts` 的 `date`/`dateSource`/`title`/`displayTitle`/`role`/`inPlanScope`/`awaitingLeadAdoption`；`reviews.unadoptedTotalCount`/`unadoptedOrderNote`。
  - `buildChildEnv()` 保持封闭 7 键（ELECTRON_RUN_AS_NODE=1、GIT_OPTIONAL_LOCKS=0、GIT_TERMINAL_PROMPT=0、PATH、HOME、LANG、LC_ALL）零扩大；`execFile` 显式 `shell:false`、无写盘 API、无动态 import、不读取项目内部模块。
- `dsh-pf-route-config/index.js`：缺省 `reviewScope` 改为 `'plan'`；`createProgressService` 传入 `schedStateDir: process.env.PF_PROGRESS_SCHED_STATE_DIR`；7 个既有路由端点与鉴权代码零改动。

## 测试与证据

- 更新 `dsh-pf-route-config/test/progress-service.test.mjs`：默认 args 含 `--now=...`、默认 scope plan、封闭 env 7 键、投影形状含新字段、`redactAbsolutePaths` 保留 `src/core/scheduler.ts` 且脱敏 /Users 与盘符路径、`formatDisplayTitle` 导出、`PF_PROGRESS_SCHED_STATE_DIR` 安全/非法（503 PROGRESS_SCHED_DIR_UNSAFE 且 0 次 runner 调用）。
- 更新 `dsh-pf-route-config/test/host-progress-endpoint.test.mjs`：`GET /progress` 默认 `plan/5`、argv 含 `--now=ISO`、显式 scope/limit 通过、`PF_PROGRESS_SCHED_STATE_DIR` 安全时透传且不安全时 503 不调用 CLI、富化字段经白名单端点返回、既有 7 端点仍工作。
- 插件三套测试（bundle/progress-service/host-progress-endpoint）：`node --test …` → **exit 0**，`tests 55 / pass 55 / fail 0`（`logs/green-plugin.log`、`logs/green-plugin.exit`）；基线树同命令先红 exit 1（`logs/red-plugin.log`）。
- 5 份插件 JS `node --check`（index.js、client.js、src/progress-service.js、src/routing.js、src/service.js）见 C5 日志；插件全部 5 套测试见 C5。
