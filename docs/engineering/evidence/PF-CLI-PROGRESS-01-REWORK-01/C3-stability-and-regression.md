# C3 · 重复稳定性验证、完整 eval-matrix、定向回归与静态检查（原始日志全部落仓）

cwd = `/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01`（修改后的同一工作树）。
所有命令原始输出/退出码均在 `logs/`，未用 `/tmp` 代替。

## 1. 修复后 `--test-name-pattern='executor timeout and nonzero exit'` 连续 10 次

命令（逐次独立执行，串行、无并发其它测试进程；开始前采样 `logs/C3-pre-repeat-ps.log` 无匹配进程）：

```
node --test --test-name-pattern='executor timeout and nonzero exit' tests/eval-matrix.test.ts
```

结果（`logs/C3-targeted-timeout-summary.log` + 每次原始日志 `logs/C3-targeted-timeout-run-01..10.log`）：

| run | exit | seconds | tests/pass/fail |
|---|---|---|---|
| 01 | 0 | 84 | 1/1/0 |
| 02 | 0 | 86 | 1/1/0 |
| 03 | 0 | 83 | 1/1/0 |
| 04 | 0 | 85 | 1/1/0 |
| 05 | 0 | 87 | 1/1/0 |
| 06 | 0 | 85 | 1/1/0 |
| 07 | 0 | 84 | 1/1/0 |
| 08 | 0 | 83 | 1/1/0 |
| 09 | 0 | 83 | 1/1/0 |
| 10 | 0 | 82 | 1/1/0 |

- **10/10 exit 0**；每次均 `tests 1 / pass 1 / fail 0 / cancelled 0 / skipped 0 / todo 0`。
- duration_ms 范围 82362.121334–86931.738875（均值约 84174），每次真实超时 8 个 arm（断言逐字未改，见 C2）。
- 第 01 次即 `logs/C2-postfix-timeout-fixture-run1.log` 的同一结果（此前已记录），不重复计数为额外稳定性证据。

## 2. 完整 `node --test tests/eval-matrix.test.ts` 连续 3 次

命令：`node --test tests/eval-matrix.test.ts`（同工作树，串行）。原始日志 `logs/C3-eval-matrix-full-run-01..03.log`，
汇总 `logs/C3-eval-matrix-full-summary.log`：

- run 01：exit 0；tests 12 / pass 12 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 172648.282125；real 173s。
- run 02：exit 0；tests 12 / pass 12 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 173119.7675；real 173s。
- run 03：exit 0；tests 12 / pass 12 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 172400.761791；real 172s。

3/3 全部 exit 0，无 flake。

## 3. 六文件定向回归

命令：

```
node --test tests/eval-matrix.test.ts tests/eval-harness.test.ts tests/progress.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts
```

结果：**exit 0**；tests 123 / pass 123 / fail 0 / cancelled 0 / skipped 0 / todo 0；
duration_ms 181343.691834；real 182s（`logs/C3-targeted-regression.log`，`logs/C3-targeted-regression-summary.log`）。

## 4. 静态检查

- `npm run typecheck` → **exit 0**（`tsc --noEmit`，real 1.03s）——`logs/C3-typecheck.log`。
- `npm run docs:check` → **exit 0**（启动包 v4.6，工具 0.1.0）——`logs/C3-docs-check.log`。

## 5. 小结

C3 要求的 10× 定向 timeout 测试、3× 完整 eval-matrix、六文件定向回归、typecheck 与 docs:check
全部真实 exit 0，原始日志均已落仓；无跳过/取消/失败的测试。
