# C5 — 干净 D_REWORK 树按 OP-008 独占完整 `npm run check`

运行目录：绑定工作树（HEAD=D_REWORK `ca2aaa...`，tree=`6ccf...`，起始 clean）。唯一一次完整全量由本审计以 `/usr/bin/time -p npm run check` 串行执行，其 stdout+stderr 全量落 `raw/C5-full-check.log`（327805 字节），退出码落 `raw/C5-full-check.exit`。

## 时间与结果

- 开始：`START_TIMESTAMP=2026-12-24T09:06:21+0800`；结束：`END_TIMESTAMP=2026-12-24T09:15:07+0800`；`ELAPSED_SECONDS=526`（`raw/C5-timing.txt`）。
- **exit 0**（`raw/C5-full-check.exit` = `0`；`raw/C5-timing.txt` 记为 `FULL_CHECK_EXIT=0`）。
- 日志末尾摘要：`ℹ tests 2695`、`ℹ suites 0`、`ℹ pass 2695`、`ℹ fail 0`、`ℹ cancelled 0`、`ℹ skipped 0`、`ℹ todo 0`、`ℹ duration_ms 524751.002667`。
- `/usr/bin/time -p`：`real 525.97`、`user 1641.68`、`sys 539.82`。
- `npm run check` 脚本内容（根 `package.json`）为 `npm run typecheck && npm test`；全量日志显示先跑 `tsc --noEmit` 再跑 `node --test tests/*.test.ts`，tests 计数 2695。`docs:check` 不属于 `npm run check`，已按 C4 单独运行并 exit 0。

## OP-008 pre / mid / post 采样

采集方式（原始命令见启动本任务的工具记录，以下是已落盘原件）：
- pre：运行前 `date`、`git rev-parse HEAD`/`HEAD^{tree}`、`git status --porcelain`，再 `ps -axo pid,ppid,etime,command`（全量 `raw/C5-pre-ps-full.log`；按 node/npm/tsc 过滤 `raw/C5-pre-ps.log`；test-runner marker 扫描同文件末节）。
- mid：5 秒周期 `ps -axo pid,ppid,etime,command` 采样，共 **104** 个样本，首样本 `2026-12-24T09:06:21+0800`、末样本 `2026-12-24T09:15:06+0800`（`raw/C5-mid-ps.log`，1393478 字节）。
- post：进程结束即采同一组信息（`raw/C5-post-ps-full.log`、`raw/C5-post-ps.log`），并复核 HEAD/tree/status。

关键事实（分析明细存 `raw/C5-op008-analysis.txt`）：
- **pre**：工作树 status 空、HEAD/tree 匹配；node/npm 过滤列表为 8 个持续已有进程（`kie web`、3 个 `plugin/mcp-server.mjs`、`rea.mjs mcp`、`pnpm exec vite --port 5183` 及其 vite 子进程、`node -e setInterval(...)`）；`test-runner marker scan` 结果为空。没有其他 `npm run check` / `node --test` / `tsc --noEmit` 进程。
- **mid**：104 个样本中 104 个都能看到唯一全量根进程 PID 46618 `node /usr/local/bin/npm run check`（PPID 46615）；其后是 `npm test`（PID 46682，103 个样本）→ `node --test tests/*.test.ts`（PID 46712，103 个样本）→ 81 个测试 worker PID（均为 PID 46712 的子进程）以及这些 worker 产生的短命测试子进程（命令均落在本工作树 `src/cli.ts`、`src/tools/...`、`scripts/...` 或测试的 `pf-*`/`flow-*` 临时目录中）。除下方 8 个持续非测试进程外，采样中不存在第二个全量链或外部 test runner/tsc；pre/post 的 marker scan 为空。
- 8 个持续外部 node 进程在 pre、全部 104 个 mid 样本、post 均存在（PID 33836/55923/55926/55927/58805/61505/61506/80897，命令见上），它们不是测试进程（无 `--test`、`tsc`、`npm run check` 等标志），在本次全量前后保持不变。
- mid 中有 4 个 `node .../T/pf-02b3-*/scripts/executor-*.mjs`、`.../T/pf-run-budget-02-*/scripts/executor-timeout-handoff.mjs` 的短命进程采样时 PPID=1（父 worker 已退出被 init 接管），均为本次 2695 项测试创建的临时夹具路径，非独立外部测试会话。
- 采样为 5 秒一次观测：可证明全量期间未观察到其它并发 test runner/全量进程，不能穷尽两次采样之间的瞬时进程；这是 OP-008 过程证据的固有边界，不阻断。

## 跑后复核

- `raw/C5-post-ps.log`：`WT_HEAD=ca2aaa34b2ac8589c7527dc52d3a5ce825363017`，`WT_TREE=6ccf1298d62b417af0ac5b2dcf965396901fc4a0`，status 区间为空（0 行）。
- 本审计此后还跑了 C4 定向测试与探针等短测试，工作树仍 clean；C3 后同样复核 0 行。

## 结论

在干净 D_REWORK 工作树上按 OP-008 完成 pre/104 次 mid/post 采样，确认无外部并发测试进程后独占执行完整 `npm run check`，真实 **exit 0（2695/2695，0 fail/cancelled/skipped/todo）**，跑后仍 clean。**C5 met。**
