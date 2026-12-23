# C4 — 离线测试、先红后绿、定向回归与独占全量门禁（OP-008）

## 离线测试与先红后绿

- 测试仅使用 `node:test`、`node:assert/strict`、Node 内置模块与系统临时目录；无网络、无真实模型、无新依赖。
- 先红命令：`node --test tests/delivery-check.test.ts` → exit 1（模块尚不存在，`ERR_MODULE_NOT_FOUND`；tests=1, pass=0, fail=1）；日志 `C4-red-before-green-initial.log`。
- 实现后同命令转绿：`node --test tests/delivery-check.test.ts` → exit 0；tests=28, pass=28, fail=0, cancelled=0, skipped=0, todo=0, duration_ms=12906.157917；日志 `C4-red-before-green-green.log`。
- 28 个独立 test 覆盖 C1–C3 正反例、多缺陷同报、JSON 子进程 stdout/stderr/exit、L-001 跨入口一致性、旧包 skipped、frontmatter 折叠、warning 透传与只读快照。

## 定向回归与静态检查

- `node --test tests/delivery-check.test.ts tests/task-tools.test.ts tests/receipt-helper.test.ts tests/check-return.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/e1-four-entry.test.ts` → exit 0；tests=167, pass=167, fail=0, cancelled=0, skipped=0, todo=0, duration_ms=31467.730541；日志 `C4-directed-regression.log`。
- `npm run typecheck` → exit 0；日志 `C4-typecheck.log`。
- `npm run docs:check` → exit 0（文档校验通过，启动包 v4.6，工具 0.1.0）；日志 `C4-docs-check.log`。

## 独占全量门禁（OP-008）

- 授权：仅在 lead 回复 `RUN_FULLCHECK PF-CLI-AUTO-DELIVERY-01` 后启动；此前按 HOLD 未运行测试。
- 采样：运行前 `ps -axo pid,ppid,etime,command` 对 `node --test|npm run check|npm test`（排除采样命令自身）计数 **0**；运行后同法计数 **0**。
- 独占运行：cwd=`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-delivery-01`，argv=`npm run check` → **exit 0**；shell elapsed=345s；`npm test` 计数 **tests=2531, pass=2531, fail=0, cancelled=0, skipped=0, todo=0, duration_ms=343394.626292**。
- 原始日志 `C4-full-check.log` 含 COMMAND/CWD/EXIT/PRECHECK_SAMPLE_COUNT=0/PRE_PS 空/POSTCHECK_SAMPLE_COUNT=0/POST_PS 空/START_EPOCH/END_EPOCH/ELAPSED_SECONDS/output；完整输出已保存。
