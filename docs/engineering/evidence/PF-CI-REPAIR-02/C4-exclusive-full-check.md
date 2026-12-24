# C4 — 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

- 起点：最终候选 `D=9cce6d47f3f3cee012bc0ce894072570195fe087`（tree `077657b8c64f2c47c0c24e1c4611fdd900372978`），工作树 clean；lead 发出 `RUN_FULLCHECK PF-CI-REPAIR-02` 且确认 lane 空闲后执行。
- 命令：`/usr/bin/time -p npm run check`（`npm run typecheck && npm test`，即 `tsc --noEmit` + `node --test tests/*.test.ts`）。
- 窗口：start=`2026-12-24T17:59:47Z`，end=`2026-12-24T18:07:19Z`，`duration_s=452`（`real 440.57`）。
- 真实结果：**exit 0**（`logs/C4-full-check.exitcode` = `0`）；`ℹ tests 2848 / ℹ pass 2848 / ℹ fail 0 / ℹ cancelled 0 / ℹ skipped 0 / ℹ todo 0`；`ℹ duration_ms 439250.334208`。
- OP-008 采样：脚本 `logs/C4-sampling.sh` 先做 pre、每 15s mid、结束后 post 的 `ps` 快照。
  - pre/post 过滤快照均无测试进程（`logs/C4-full-check-pre.ps.txt`、`logs/C4-full-check-post.ps.txt`）；全量 ps 原件为 `logs/C4-full-check-{pre,post}.full.ps.txt`。
  - mid 共 30 个采样、328 行；按 ppid 链归属本次根进程 33636，`unowned_pids=0`（`logs/C4-full-check-ps-summary.txt`，`logs/C4-full-check-mid.ps.txt`）。
- 原件：`logs/C4-full-check.log`、`logs/C4-full-check.meta.txt`、`logs/C4-full-check.exitcode`、`logs/C4-full-check-{pre,mid,post}.ps.txt`、`logs/C4-full-check-{pre,post}.full.ps.txt`、`logs/C4-full-check-ps-summary.txt`、`logs/C4-sampling.sh`、`logs/C4-full-check.commit.txt`。
