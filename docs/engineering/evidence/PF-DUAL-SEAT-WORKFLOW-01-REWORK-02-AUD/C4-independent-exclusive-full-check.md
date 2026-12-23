# C4 · 最终 D3 干净树独立独占 `npm run check`（OP-008）

结论：**exit 0，2503 tests / 2503 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo**；运行前后 D3 工作树 clean；运行中采样仅本审计单一全量进程链，无其他测试并发。

## 前置采样（OP-008，2026-12-23T13:40:45Z）

- D3 worktree HEAD=`9d6c7d3…`，`git status --porcelain=v1` 0 行。
- `ps -axo pid,ppid,etime,command | grep -E 'node --test|npm run check|npm test|tests/[…]\.test\.ts' | grep -v grep` → 无匹配（`NO_MATCH_TEST_PROCESSES`）。原文 `raw/c4-pre-sample.log`。

## 独占全量运行

- 命令：`npm run check`（= `npm run typecheck && npm test`），cwd=D3 worktree，经 `raw/audit-runner.mjs` 启动；元数据 `raw/c4-exclusive-full-check-d3.meta.json`。
- 起止：started `2026-12-23T13:40:45.599Z`；ended `2026-12-23T13:46:27.321Z`；wall duration **341722 ms**。
- **exit 0**（signal null）；`ℹ tests 2503 / suites 0 / pass 2503 / fail 0 / cancelled 0 / skipped 0 / todo 0`；`ℹ duration_ms 340790.209417`。
- stdout 308568 B sha256 `b823b5fbc595b31e3def92c5667668f2a04ad95c8e6b3bcc756f4c7931b54ff9`；stderr 0 B sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`；输出含 `> project-flow@0.1.0 check` / `npm run typecheck && npm test`，无 `^✖` 行；`✔ C7 independent temp restore … (13900.546042ms)`（stdout 第 1322 行）随全量通过。

## 运行期间持续采样与并发核对

- `raw/c4-sampler.sh` 每约 2 秒执行 `ps -axo pid,ppid,etime,command` 并过滤 `node --test`、`npm run check`、`npm test`、`tests/*.test.ts`；输出 `raw/c4-process-samples.log`。
- 采样时间窗 `13:40:45Z`→`13:46:33Z`，共 **169** 个时间块，相邻块 2000–3000 ms；覆盖运行全程并在结束后继续采到 D3 clean 确认之后。
- 汇总（`raw/c4-sample-summary.json`）：每个块中 `node --test` 根进程至多 **1** 条（唯一一条根命令即本次全量测试文件清单）；`npm run check` 匹配行最多 3 条为同一链（`bash -c … audit-runner … npm run check`、`node audit-runner.mjs … npm run check`、`npm run check` 自身），真正 `npm run check` 进程每块 1 条；其余为本次链的 `sh -c npm run typecheck && npm test`、`npm test`、`node --test` 子进程（`--test-isolation=process`），未见任何其他 cwd/路径的测试进程。
- 运行后 13:46:33Z：D3 HEAD 仍=D3，`git status --porcelain=v1` 0 行（无 tracked/untracked 残留）。

## 证据文件

`raw/c4-pre-sample.log`、`raw/c4-sampler.sh`、`raw/c4-process-samples.log`、`raw/analyze-own-samples.mjs`、`raw/c4-sample-summary.json`、`raw/c4-exclusive-full-check-d3.stdout.log`、`.stderr.log`、`.meta.json`。

（与 builder 外置 post-commit 结果对照：计数同为 2503/2503/0，duration 341007 ms vs 本审计 341722 ms；本审计独立复跑为最终依据。）

