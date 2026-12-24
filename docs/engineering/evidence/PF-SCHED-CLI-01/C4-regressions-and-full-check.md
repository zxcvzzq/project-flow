# C4 · 先红后绿、定向回归、typecheck/docs:check 与 OP-008 独占全量门禁

## 先红 → 后绿（同一测试文件原件）

- 基线树：`git archive a779647123f40052b034c78adc4ef287ac2bbb3b`（S_W2，不含 scheduler CLI 接线）解到 `/tmp/pf-sched-red-tree`，只拷入 `tests/scheduler-e2e.test.ts` 后运行 `node --test tests/scheduler-e2e.test.ts` → **exit 1**，`tests 26 / pass 0 / fail 26`（`red-before-e2e.log`、`red-before-e2e.exit`、`red-before-e2e.meta.txt`）。
- 实现后同命令 → **exit 0**，`tests 26 / pass 26 / fail 0`（`green-e2e.log`、`green-e2e.exit`）。

## 15 份定向/守卫回归（单次 node --test 调用）

- 文件：scheduler-e2e、scheduler-core、scheduler-store、scheduler-bridge、cli、json-contract、cli-automation-wiring、dual-seat、cli-loop、planner-intake、managed-job-cli、managed-job-budget、e1-four-entry、fixed-layout-custody、progress。
- 结果：`tests 424 / pass 424 / fail 0 / cancelled 0 / skipped 0 / todo 0`，**exit 0**（`targeted-regressions.log`、`targeted-regressions.exit`）。
- `npx tsc --noEmit` → exit 0（`typecheck.log`、`typecheck.exit`，日志为空=无诊断）。
- `npm run docs:check` → exit 0（`docs-check.log`、`docs-check.exit`）。

## OP-008 独占 `/usr/bin/time -p npm run check`（真实 exit 0，仅一次）

- 命令：`/usr/bin/time -p npm run check`（cwd=本 worktree）。
- 结果：**exit 0**（`full-check.exit` = `0`）；`tests 2839 / pass 2839 / fail 0 / cancelled 0 / skipped 0 / todo 0`；`duration_ms 440807.614792`；`real 441.90 / user 1745.89 / sys 543.96`（`full-check.log` 尾部 `ℹ tests`…与 `real/user/sys`）。
- pre 采样：`ps-pre.txt` matches=0（另存 `ps-pre-full.txt` 全量快照）→ 无其它 check/test/tsc 进程。
- mid 采样（启动后 ~22s）：`ps-mid.txt` matches=12，全部为本轮 check 进程树：`/usr/bin/time -p npm run check`(36811) → `npm run check`(36813) → `sh -c npm run typecheck && npm test`(36835) → `npm test`(36867) → `node --test …`(36898) → 其测试子进程（`--test-isolation=process`），另存 `ps-mid-full.txt`。
- post 采样：`ps-post.txt` matches=0（另存 `ps-post-full.txt` 全量快照）→ 无残留 check/test 进程。
- 说明：全量运行期间未并发执行任何其它测试/tsc 命令；之后未修改任何源码/测试文件（仅补写证据与回执），提交前复跑 `node --test tests/scheduler-e2e.test.ts` 记录在交付验证中。

证据文件：`red-before-e2e.log`、`red-before-e2e.exit`、`green-e2e.log`、`green-e2e.exit`、`targeted-regressions.log`、`targeted-regressions.exit`、`typecheck.log`、`typecheck.exit`、`docs-check.log`、`docs-check.exit`、`full-check.log`、`full-check.exit`、`ps-pre.txt`、`ps-mid.txt`、`ps-post.txt`。
