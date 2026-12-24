# C5 — 干净 D_REWORK 树 OP-008 独占完整 `npm run check` 真实 exit 0

- 运行位置：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-sched-mvp1-rework-aud`；HEAD `4a51fbb99c2a4a442c55e30032ccdd53fc455804`（tree `a52bffb9…`），起点 `git status --porcelain` 0 entries。
- 结论：**C5 满足**：pre/mid/post `ps` 采样确认独占；`/usr/bin/time -p npm run check` 真实 exit **0**；tests 2846 / pass 2846 / fail 0 / cancelled 0 / skipped 0；跑后工作树仍 clean。

## 1. 独占前置（OP-008）

- lead 于 2026-12-25 00:35 左右发 `LANE_CLEAR`；本审计随后执行唯一一次 wrapper：`/private/tmp/pf-rework-audit/exclusive-fullcheck.sh`（副本 `scripts/exclusive-fullcheck.sh` + `scripts/ps-snapshot.mjs`），内部自建 pre 采样后立即启动全量。
- pre 上下文（`logs/C5-pre-context.log`）：开始本地时间 00:35:27；`HEAD=4a51fbb…`、`TREE=a52bffb9…`、`porcelain_before=0`、node v24.14.1、tsc 7.0.2（从主仓 `node_modules/.bin` 取，D worktree 本身无 node_modules，未写任何文件）、`pre_snapshot_exit=0`、`check_pid=19750`。
- `logs/C5-pre-ps.log`：`# matches=0 own=0 external=0`；采样判定零外部 test/check/typecheck 进程后才启动。

## 2. 唯一一次独占完整 check

```
/usr/bin/time -p env PATH=/Applications/My_everything/dsh/project-flow/node_modules/.bin:$PATH npm run check
# = npm run typecheck && npm test ; npm test = node --test tests/*.test.ts
```

- 全过程后台 wrapper 的 ps 采样（`scripts/ps-snapshot.mjs`）每约 20s 一次，写入 `logs/C5-mid-ps.log`：**23 次**，覆盖 16:35:48Z → 16:43:11Z；`# matches=… external=0` 全部成立（229 行 `OWN`，0 行 `EXTERNAL`；命中仅本轮 `bash→/usr/bin/time→npm run check→sh→npm run typecheck/node --test` 进程树及自身）。
- post（`logs/C5-post-ps.log`）：`external=0`，`post_snapshot_exit=0`；`logs/C5-post-context.log`：`fullcheck_exit=0`、`mid_samples=23`、`porcelain_after=0`、`HEAD_after=4a51fbb…`。
- 汇总（`logs/C5-full-check.log` 末尾）：`tests 2846 / suites 0 / pass 2846 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 456997.598125`；`real 458.15 / user 1745.73 / sys 539.32`。
- 真实 exit 原件：`logs/C5-full-check.exit` = **0**。

## 3. 失败原件与已知 flake 的独立复核

- builder 自身有过一次 attempt 1（在 D0=`8f275ef…`，D0→D 仅 docs 证据/回执变化，零 src/tests 变化）：`C4-full-check-attempt1-failed.exit=1`，唯一失败为既有 `tests/deepseek-calibration-gate.test.ts` C7 R3 30s callback 超时（1 fail / 2845 pass）；该原件仍保存在 D 提交树中，未被覆盖或改写。其 attempt 2 为 2846/2846 exit 0（`C4-full-check.log/.exit`）。
- 本审计独立隔离复跑 C7 R3 三次（`logs/C5-C7-R3-isolated.log`）：
  - `node --test --test-name-pattern='C7 R3 low-level HTTPS callback boundary' tests/deepseek-calibration-gate.test.ts`，顺序 3 次，全部 `exit 0`（每次 tests 1 / pass 1 / fail 0，约 0.7–0.8s）。
  - `git diff --name-only S_REWORK D_REWORK -- tests/deepseek-calibration-gate.test.ts` 为空（0 个文件变化）。
- 判断：builder attempt1 的失败发生在未被本任务改动的既有测试上，隔离下连续通过，本审计独占全量也未复现；这些事实与「高负载下该既有测试的 30s 定时回调超时的环境/负载敏感 flake」一致。但**一次隔离通过不能证明它永远不会再 flake**（见回执 未验证/Findings）。本审计未掩盖 attempt1 失败，也未用隔离结果替代全量结果。

## 4. 结论

在干净 D_REWORK 上按 OP-008 取得唯一独占全量样本：exit 0、2846/2846 pass、零 fail/cancel/skip；pre/mid/post 采样 external=0；跑后 clean。**C5 满足**。
