# C5 · 干净 D_REWORK 树 OP-008 独占完整 `npm run check` 真实 exit 0

## 1. 运行条件

- 于 lead 发出 `LANE_CLEAR`（确认 CI builder coverage 结束、lane 空闲、授予独占）后，按 C2→C3→C4→C5 依次执行；全量只跑一次。
- cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-task-panel-v2-01-rework-01-aud`（干净 detached D_REWORK：`HEAD=4a769767ef20b8539389814c2dbcc68f080429b2`，`tree=42c69988329871950f3de75422f820dd53a57852`）。
- 运行前 `git status --porcelain=v1 --untracked-files=all` = **0 行**；Node `v24.14.1` / npm `11.11.0`。
- 命令：`/usr/bin/time -p npm run check`（`check = npm run typecheck && npm test`）。
- 时间：`utc_start=2026-12-24T17:50:28Z` → `utc_end=2026-12-24T17:57:31Z`（约 421.67s）。
- 原始命令输出全量：`logs/C5-full-check.log`（2907 行，尾部 `FULL_CHECK_EXIT=0`）；运行元信息：`logs/C5-run-meta.log`；采样汇总：`logs/C5-sampling.log`（含重复样本说明见下）、`logs/C5-ps-full.log`（16477 行，pre/mid/post 全量 `ps -axo pid=,ppid=,lstart=,command=` 原样）。

## 2. OP-008 pre / mid / post 进程采样

采样器 `scripts/ps-sample.mjs` 以驱动 shell PID 5980 为根，按 `ps -axo pid=,ppid=,lstart=,command=` 计算进程树；候选测试进程正则覆盖 `node --test`、`npm run check|test|typecheck|build`、`tsc`、`/usr/bin/time -p npm run check`；每 20s 一次 mid。

| 阶段 | 样本数 | 候选测试进程 | 结论 |
|---|---|---|---|
| pre（17:50:28.591Z） | 1 | `candidate_total=0`，outside_tree=0 | 运行前本机无测试进程 |
| mid（17:50:48.732Z → 17:57:11.750Z） | 20（去重后；见说明） | 每份 `candidate_inside_tree` 6–11（合计 214），`candidate_outside_tree=0` 全部 20 份 | 独占：采样到的候选测试进程全部在本次驱动 shell 进程树内，零外部并发 |
| post（17:57:31.389Z） | 1 | `candidate_total=0`，outside_tree=0 | 结束后无残留测试进程 |

- **去重说明**：`scripts/ps-sample.mjs` 同时 `appendFileSync` 与 `console.log`，驱动又将其 stdout 重定向回 `C5-sampling.log`，因此原始 `C5-sampling.log` 中每个样本行出现 2 次：44 行 = 22 个不同样本 ×2（1 pre + 20 mid + 1 post）。`C5-run-meta.log` 的 `mid_sample_count=40`、`inside_total=428` 是原始行计数；去重后为 20 个 mid 样本、inside 合计 214、outside 合计 0。`C5-ps-full.log` 每样本仅一次（appendFileSync），未重复；本差异不影响独占判断。
- 每次 mid 均捕获到至少 6 个 in-tree 测试候选进程，说明采样期覆盖了实际测试阶段；所有 `candidate_outside_tree` 值为 0（`grep -v candidate_outside_tree=0` 无输出）。

## 3. 真实结果

`logs/C5-full-check.log` 尾部原文：

```
ℹ tests 2863
ℹ suites 0
ℹ pass 2863
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 420635.712292
real 421.67
user 1733.76
sys 530.10
FULL_CHECK_EXIT=0
```

- **exit code 0**（`check_exit=0`）；`grep -cE '^✖|failing tests|^not ok' C5-full-check.log` = 0。
- 测试计数：tests 2863 / pass 2863 / fail 0 / cancelled 0 / skipped 0 / todo 0（与 builder 宣称口径一致）。
- 运行后复核（`C5-run-meta.log`）：`post_HEAD=4a769767…`、`post_tree=42c69988…`、`post_status_entries=0`（clean）；C2/C3/C4 的早期定向检查均在同一 clean 树完成、无写入。
- 本次为独立全量：未重复运行、无失败重跑、未改写日志；`pre_sample_rc=0`、`post_sample_rc=0`。

## 结论

**met**：OP-008 pre/mid(20)/post 采样候选进程全部在本链内、外部并发 0；独占完整 `npm run check` 真实 exit 0（2863/2863，0 fail/cancelled/skipped）；跑后 D_REWORK 仍 clean。