# C5 · 插件/根仓回归、先红后绿原件与 OP-008 独占全量门禁

- 被审对象：`PF_PANEL_D_OID=23d79f4dcfab5394bcf5f565a7cd1905dfe3c486` / tree `62daf5ca1121b2a77fcd3fd6ffd5b4dc1594a1f7`；独立复跑 cwd 为干净 D worktree（每次运行后复核 status 为空）。
- 下面是本审计 2026-12-25 的独立复跑结果；原始日志在 `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/logs/audit-*.log`，退出码在对应 `.exit`。

## 独立复跑（全部 exit 0）

| 检查 | 命令/范围 | 结果 | 日志 |
|---|---|---|---|
| 5 份插件 JS 语法 | `node --check`：index.js、client.js、src/progress-service.js、src/routing.js、src/service.js | 5/5 exit 0 | `logs/audit-node-check.log/.exit` |
| 插件 5 套 | `node --test`：bundle、routing、service、progress-service、host-progress-endpoint | tests 76 / pass 76 / fail 0 / skipped 0 | `logs/audit-plugin-five.log/.exit` |
| 根仓定向 | `node --test`：active-runs、progress、cli、json-contract、cli-automation-wiring、agent-runs | tests 159 / pass 159 / fail 0 / skipped 0 | `logs/audit-targeted-root.log/.exit` |
| 类型 | `npm run typecheck`（tsc --noEmit） | exit 0 | `logs/audit-typecheck.log/.exit` |
| 文档 | `npm run docs:check` | exit 0（启动包 v4.6，工具 0.1.0） | `logs/audit-docs-check.log/.exit` |

## 先红 → 后绿原件核查（D 内 builder 证据）

- D 的 `docs/engineering/evidence/PF-TASK-PANEL-V2-01/logs/red-root.exit` = 1；`red-root.log` 显示基线快照缺少新模块 `src/core/active-runs.ts`，2 个测试文件失败（tests 2 / pass 0 / fail 2）。
- `red-plugin.exit` = 1；`red-plugin.log` 显示 9 failed / 14 passed / 23 tests，失败点包括默认 activeTab 非 progress、缺 `--pf-bg-panel` token、默认 scope、argv 缺 `--now`、缺 `formatDisplayTitle` 导出等真实契约断言，不是空断言。
- `green-root.exit` = 0（tests 60 / pass 60 / fail 0）、`green-plugin.exit` = 0（tests 55 / pass 55 / fail 0）；同内容测试在 D 上经本审计定向复跑仍为 159/159 与 76/76（上表）。
- 断言强度复核：新增测试覆盖正反例（单方 `ACCEPTED` 保留、已裁决/正文引用/目标全采纳移出、新旧阶段切清、TTL 过期、外部账本/active marker/sched claim、脱敏、默认 Tab/固定 plan 请求、5 条富化/token 约束）。被删改的旧断言是把旧的 `routing` 默认 Tab、`scope=all` 默认与旧标题期望改为本任务新合同，不是弱化保留项；diff 统计：bundle +131/-21、host-progress +100/-9、progress-service +161/-14、active-runs +426、progress +301/-2。

## OP-008 独占全量（本轮独立执行）

- 执行前：`git -C D status --porcelain` 为空；`git rev-parse HEAD`=`23d79f4…`，tree=`62daf5ca…`。pre `ps` 采样 `candidate_count_outside_tree=0`（`logs/audit-ps-pre.txt`、`audit-ps-pre-full.txt`）。
- 执行中：独立采样器每约 20 秒取一次 `ps -axo pid,ppid,lstart,command`，按 root PID 进程树归类 `node --test`/`npm run check|test|typecheck|build`/`tsc`；22 次 mid 样本全部 `candidate_count_outside_tree=0`（`logs/audit-ps-mid.txt`、`audit-ps-mid-full.txt`）。
- 执行令（cwd=D，唯一全量进程）：`/usr/bin/time -p npm run check`。原始结果：**exit 0**；`tests 2863 / pass 2863 / fail 0 / cancelled 0 / skipped 0 / todo 0`；`duration_ms 433300.362458`；`real 434.62 / user 1740.30 / sys 532.23`（`logs/audit-full-check.log`、`audit-full-check.exit`）。
- 执行后：post `ps` 采样 `candidate_count_outside_tree=0`（`logs/audit-ps-post.txt`）；D 仍 clean、HEAD/tree 未变（`logs/audit-final-state.txt`）。

结论：C5 全部独立复跑 exit 0；独占全量真实 exit 0；D 保持 clean。