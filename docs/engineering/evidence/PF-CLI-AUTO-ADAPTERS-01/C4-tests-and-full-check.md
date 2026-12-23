# C4 · 离线测试、先红后绿、定向回归与独占全量门禁

- 任务：PF-CLI-AUTO-ADAPTERS-01
- 基线：S = `41516468a44798ece62f02f488a00a416d39df2d`
- 测试：`tests/exec-contract-cli.test.ts`（14 tests）、`tests/receipt-cli.test.ts`（15 tests）；仅用 Node 内置 `node:test` / `node:assert` 与 `/tmp` 临时目录（含临时本地 git 仓库），无真实模型、无网络。

## 先红 → 后绿（同一命令）

1. **先红**（新增两个命令模块尚未写入时，已先写好两份测试）：
   `node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts`
   → **exit 1**；`tests 29 / pass 0 / fail 29 / cancelled 0 / skipped 0 / todo 0 / duration_ms 2209.57`（全部失败：runner 导入缺失模块）。
   完整日志：`C4-red-before-impl.log`。

2. **后绿**（两个命令模块与测试修正完成后，同一命令）：
   `node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts`
   → **exit 0**；`tests 29 / pass 29 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 13018.04`。
   完整日志：`C4-green-after-impl.log`。

分文件计数：`tests/exec-contract-cli.test.ts` → exit 0，tests 14 / pass 14（`C4-contract-cli-tests.log`）；`tests/receipt-cli.test.ts` → exit 0，tests 15 / pass 15（`C4-receipt-cli-tests.log`）。

## 定向回归（6 个测试文件）

`node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts tests/exec-contract.test.ts tests/receipt-helper.test.ts tests/role-view-wiring.test.ts tests/e1-four-entry.test.ts`
→ **exit 0**；`tests 116 / suites 0 / pass 116 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 18262.35`。
完整日志：`C4-targeted-regression.log`。

## 静态检查

- `npm run typecheck` → **exit 0**（`tsc --noEmit`，无输出；`C4-typecheck.log`）。
- `npm run docs:check` → **exit 0**（`文档校验通过（启动包 v4.6，工具 0.1.0）。`；`C4-docs-check.log`）。

## 独占全量门禁（OP-008）

lead 先发 HOLD，确认 window 空后发 RUN_FULLCHECK；以下三次尝试日志均保留，不抹去。

### attempt 1（lead 首次 RUN_FULLCHECK 授权）

- 采样：before `fullCheckCandidates: 0`（`C4-fullcheck-attempt1-ps-before.log`）；mid 仅见本包启动的 `npm run check` 与 `node --test` 进程树（`C4-fullcheck-attempt1-ps-mid.log`）；after `fullCheckCandidates: 0`（`C4-fullcheck-attempt1-ps-after.log`）。
- `npm run check` → **exit 1**；计数 `tests 2532 / pass 2531 / fail 1 / cancelled 0 / skipped 0 / todo 0 / duration_ms 339913.009125`（`C4-fullcheck-attempt1.log`）。
- 唯一失败：`tests/eval-matrix.test.ts:698` `executor timeout and nonzero exit are arm-level failures...`，断言 `tests/eval-matrix.test.ts:704` `readMarkers(...).length` actual 7 !== expected 8（`FAKE_SLEEP_MS=5000` / `timeoutMs=120` 计时型夹具）。该文件不在本包 diff、不 import 本包模块。隔离复跑 `node --test --test-name-pattern='executor timeout and nonzero exit are arm-level failures' tests/eval-matrix.test.ts` → **exit 0**（tests 1 / pass 1 / fail 0 / duration_ms 41094.002917）。
- 已向 lead 报告；按 lead 指示保留这次 exit 1 作为瞬态计时失败的记录。

### attempt 2（lead 允许重跑一次；被 harness 中断，不是有效全量结果）

- before 采样 `fullCheckCandidates: 0`（`C4-fullcheck-attempt2-ps-before.log`）。
- `npm run check` 启动后，调用方只给 `tools.bash` 设了 `timeoutMs=600000`、未给外层 `run_code` 设 `timeoutMs`，外层默认 120s 到点中止整条命令（harness 中断，**没有 npm 退出码**）。
- `C4-fullcheck-attempt2.log`（1466 行）停在 `ℹ tests 1105 / pass 1021 / fail 0`，无最终 summary；尾部是被中止后的 `Promise resolution is still pending but the event loop has already resolved` 连带报错；`ps` 确认相关进程已退出，未生成 after 采样。`C4-fullcheck-attempt2-ps-mid.log` 的 12 条 CANDIDATE 全为本次自身 `npm run check` / `node --test` 树。
- 已停报 lead 并经其确认：这次中断不计有效全量结果，日志保留。

### attempt 3（lead 最终授权，最后一次尝试）

- 采样：before `fullCheckCandidates: 0`（`C4-fullcheck-attempt3-ps-before.log`，2026-12-23T16:33:41Z）；mid `matchingRows: 9` 全为本包 `npm run check` 与其 `node --test` 子进程（`C4-fullcheck-attempt3-ps-mid.log`，16:34:41Z）；after `fullCheckCandidates: 0`（`C4-fullcheck-attempt3-ps-after.log`，16:39:13Z）。
- `npm run check` → **exit 0**（`C4-fullcheck-attempt3.exit`: `0`，`elapsed_s=332`）。
- 计数：`tests 2532 / suites 0 / pass 2532 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 331771.537083`（`C4-fullcheck-attempt3.log`）。

全量历史：attempt1 exit 1（未改动 eval-matrix 的 120ms 计时瞬时失败）→ attempt2 harness 120s 中断（无效结果）→ attempt3 exit 0（2532/2532 pass）。
