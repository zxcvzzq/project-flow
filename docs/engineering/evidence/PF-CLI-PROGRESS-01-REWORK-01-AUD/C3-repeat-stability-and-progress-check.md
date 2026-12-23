# C3 · 独立重复稳定性复跑与 flow progress 无回退抽核

所有命令均在干净 D_REWORK worktree（`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01`，HEAD=`ae3486eda3f6f6e827505018ecbe0166467414a0`，tree=`b00449906bfe12b598261ffcd06a24c4c4a2df4c`）按序串行执行；无其他并发测试进程（序列前 `logs/C3-pre-sequence-ps.log` 为空）。全部原始 stdout/stderr/EXIT 落仓于 `logs/`。

## 1. 定向 timeout 测试连续 10 次

命令（每次独立执行）：`node --test --test-name-pattern='executor timeout and nonzero exit' tests/eval-matrix.test.ts`

| run | exit | tests/pass/fail | duration_ms | elapsed_s | 日志 |
|---|---|---|---|---|---|
| 01 | 0 | 1/1/0 | 84927.568625 | 85 | `logs/C3-targeted-timeout-run-01.log` |
| 02 | 0 | 1/1/0 | 85510.7145 | 86 | `logs/C3-targeted-timeout-run-02.log` |
| 03 | 0 | 1/1/0 | 85255.540875 | 85 | `logs/C3-targeted-timeout-run-03.log` |
| 04 | 0 | 1/1/0 | 85548.298541 | 86 | `logs/C3-targeted-timeout-run-04.log` |
| 05 | 0 | 1/1/0 | 84720.420792 | 84 | `logs/C3-targeted-timeout-run-05.log` |
| 06 | 0 | 1/1/0 | 84593.172833 | 85 | `logs/C3-targeted-timeout-run-06.log` |
| 07 | 0 | 1/1/0 | 85046.329292 | 85 | `logs/C3-targeted-timeout-run-07.log` |
| 08 | 0 | 1/1/0 | 84808.545458 | 85 | `logs/C3-targeted-timeout-run-08.log` |
| 09 | 0 | 1/1/0 | 84477.276708 | 85 | `logs/C3-targeted-timeout-run-09.log` |
| 10 | 0 | 1/1/0 | 84129.800584 | 84 | `logs/C3-targeted-timeout-run-10.log` |

**10/10 exit 0**，每次 `tests 1 / pass 1 / fail 0 / cancelled 0 / skipped 0 / todo 0`。每条测试通过的断言包含原样的 8 marker 与 `executor_timeout`/`timedOut`/`EXECUTOR_TIMEOUT`/`armSettledU=0` 等（C2 已逐条审）。

## 2. 完整 `tests/eval-matrix.test.ts` 连续 3 次

命令：`node --test tests/eval-matrix.test.ts`

| run | exit | tests/pass/fail | duration_ms | elapsed_s | 日志 |
|---|---|---|---|---|---|
| 01 | 0 | 12/12/0 | 173018.636833 | 173 | `logs/C3-eval-matrix-full-run-01.log` |
| 02 | 0 | 12/12/0 | 173428.183833 | 173 | `logs/C3-eval-matrix-full-run-02.log` |
| 03 | 0 | 12/12/0 | 172496.078959 | 173 | `logs/C3-eval-matrix-full-run-03.log` |

**3/3 exit 0**，均为 `cancelled 0 / skipped 0 / todo 0`。

## 3. `tests/progress.test.ts` 独立复跑

命令：`node --test tests/progress.test.ts` → **exit 0**；`tests 36 / pass 36 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 19739.568792`，`ELAPSED_S 20`（`logs/C3-progress-tests.log`）。

## 4. `flow progress` CLI 冒烟（真实 20261223 计划）

命令：`node src/cli.ts progress --plan=docs/engineering/plans/next-phase-20261223 --json` → **exit 0**。

- stdout：`logs/C3-cli-progress.stdout.json`；`schemaVersion:1, ok:true, command:"progress", boundary:"read-only-progress-projection", asOf:"ae3486eda3f6f6e827505018ecbe0166467414a0"`。
- `summary.plannedCount=6`、`summary.completedCount=6`、`summary.completionRate.percent=100`（`numerator=6, denominator=6`），6 个 task 全部 `status:"completed"`。
- stderr：**0 字节**（`logs/C3-cli-progress.stderr.log`，`wc -c` = 0）；`logs/C3-cli-progress-summary.log` 记录 `STDERR_BYTES: 0`、`EXIT: 0`。

## 5. 工作树 clean 复核

- 序列结束（2026-12-23T20:14:31Z）后，D worktree `git status --porcelain` = 0 行；`HEAD` 仍为 `ae3486eda3f6f6e827505018ecbe0166467414a0`，tree 仍为 `b00449906bfe12b598261ffcd06a24c4c4a2df4c`。

## 结论

C3 **met**：10/10 定向、3/3 完整 eval-matrix、36/36 progress tests 全 exit 0；真实计划 CLI 输出 6/6 完成、stderr 严格 0 字节、asOf 为 D_REWORK；`flow progress` 功能与契约零回退。

## 证据目录

- `logs/C3-targeted-timeout-run-01..10.log`、`logs/C3-eval-matrix-full-run-01..03.log`、`logs/C3-progress-tests.log`、`logs/C3-cli-progress*.log/json`。
- 执行脚本 `harness/aud-c3-c4-sequence.sh`（串行、无测试并发；只读 worktree）。
