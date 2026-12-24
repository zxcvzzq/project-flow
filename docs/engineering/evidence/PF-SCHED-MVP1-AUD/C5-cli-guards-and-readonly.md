# C5 · 只读零写入快照、JSON 通道纯净与 15 份守卫回归

## 只读零写入（独立 CLI fixture 前后全目录 SHA-256）

脚本 `scripts/verify-c5-cli.mjs`：**exit 0，31 PASS / 0 FAIL**（`C5-cli-verify-output.txt`、`C5-cli-verify-exit.txt`）。

- fresh（仅 init）：`status`、`enqueue --dry-run`、`tick --dry-run`、`recover --dry-run` 全部 exit 0；state-dir 与 repo 的全目录 SHA-256 快照前后完全一致。
- 已 enqueue 后：`status` / `tick --dry-run` / `recover --dry-run` 全 exit 0，快照一致（tick --dry-run: dryRun=true、dispatched=0）。
- manual tick 持 claim 后：`status` / `tick --dry-run` / `recover --dry-run` 全 exit 0，快照一致（recover --dry-run 报 reclaimed=1、quarantined=1 但不写）。
- 上列各 JSON 的 activePolls 均=0。

## 8 个子命令 --json 通道

- 逐一实跑：init、enqueue、status、tick、tick --dry-run、feedback（builder_delivered_ok）、feedback（audit ACCEPTED_WITH_LIMITATION）、escalate（adopt_and_close）、recover、cancel（各有效输入）→ stdout 严格单行 JSON + 尾换行、stderr 空、无堆栈、exit 0（enqueue 已入队后 dry-run 为 exit 1 但仍单行 JSON+空 stderr）。
- 错参：8 个子命令无必填参数各以 `--json` 实跑 → **全 exit 2**、stdout 单行 JSON（ok:false, error.code 为 MISSING_REQUIRED_FLAG）、stderr 空、无堆栈；未知 flag（INVALID_ARGUMENTS）与坏 JSON（INVALID_JSON）同样 exit 2 单行。

## 15 份守卫测试（在干净 D_SCHED 工作树逐个 `node --test tests/<name>.test.ts`，结果落 `C5-test-<name>.log`）

| 文件 | tests | pass | fail | skipped | exit |
|---|---:|---:|---:|---:|---:|
| scheduler-core | 50 | 50 | 0 | 0 | 0 |
| scheduler-store | 37 | 37 | 0 | 0 | 0 |
| scheduler-bridge | 31 | 31 | 0 | 0 | 0 |
| scheduler-e2e | 26 | 26 | 0 | 0 | 0 |
| cli | 15 | 15 | 0 | 0 | 0 |
| json-contract | 18 | 18 | 0 | 0 | 0 |
| cli-automation-wiring | 31 | 31 | 0 | 0 | 0 |
| dual-seat | 29 | 29 | 0 | 0 | 0 |
| cli-loop | 21 | 21 | 0 | 0 | 0 |
| planner-intake | 28 | 28 | 0 | 0 | 0 |
| managed-job-cli | 25 | 25 | 0 | 0 | 0 |
| managed-job-budget | 24 | 24 | 0 | 0 | 0 |
| e1-four-entry | 26 | 26 | 0 | 0 | 0 |
| fixed-layout-custody | 27 | 27 | 0 | 0 | 0 |
| progress | 36 | 36 | 0 | 0 | 0 |

- 15/15 exit 0（`C5-guard-tests-summary.txt`）；合计 424 tests，0 fail / 0 cancelled / 0 skipped / 0 todo。cancelled 列均为 0（日志完整保留）。
- 结论：C5 met。
