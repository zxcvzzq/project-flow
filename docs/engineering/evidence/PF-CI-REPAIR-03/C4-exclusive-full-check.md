# C4 — 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

- 任务：`PF-CI-REPAIR-03`（builder）
- 起点：`a19f8a367cd7e93b29f08114d78a25f6d576d515`（tree `67ee7904d5d38ea250f3ff67af202c1db9c48d62`），工作树 clean（`git status --porcelain` 0 行），运行前 `ps` 未见其它测试进程。
- lead 已在派工中一次性授权本 lane 直接完成全量独占运行，无需中途等待 `RUN_FULLCHECK`。
- 命令：`/usr/bin/time -p npm run check`（`npm run typecheck && npm test`，即 `tsc --noEmit` + `node --test tests/*.test.ts`），由 `logs/op008-sampling.sh` 以 pre / 每 15s mid / post 的 `ps -axo pid,ppid,etime,command` 采样包裹，按 ppid 链归属到根进程。
- 真实结果：**exit 0**（`logs/C4-full-check.exitcode`）；`ℹ tests 2875 / pass 2875 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 494073.410167`，`real 495.22`；总测试数 2875 ≥ 2872。
- OP-008 采样：`root_pid=15534`；start=`2026-12-25T00:37:41Z`，end=`2026-12-25T00:46:00Z`，`duration_s=499`，`mid_samples=33`；pre/post 匹配行均为 0；mid 共 362 条匹配进程行，全部 OWNED，**EXTERNAL=0**。见 `logs/C4-full-check-ps-summary.txt`、`logs/C4-full-check-mid.ps.txt`、`logs/C4-full-check-{pre,post}.ps.txt`、`logs/C4-full-check-{pre,post}.full.ps.txt`、`logs/C4-full-check.meta.txt`。
- 全量日志：`logs/C4-full-check.log`（2875 tests / 2875 pass / 0 fail / 0 cancelled / 0 skipped）。
