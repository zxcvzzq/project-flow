# C5 — 干净 D 独立 OP-008 独占完整 npm run check

- 在同一干净 D（`197ecffc…`，worktree 0 行）上按 OP-008 串行执行 `bash logs/op008-sampling.sh /tmp/... C5-full-check npm run check`；内部 `/usr/bin/time -p npm run check` -> **exit 0**（`logs/C5-full-check.exitcode`、`C5-full-check-summary.txt`）。
- 结果：`ℹ tests 2875 / pass 2875 / fail 0 / cancelled 0 / skipped 0 / todo 0`，duration_ms 456203.201125，real **457.34**（`logs/C5-full-check.log`）；满足 ≥2872、0 fail/cancel/skip。
- 采样：root_pid=6152，start=2026-12-25T01:35:55Z，end=01:43:43Z，duration_s=468；pre/post 匹配行 0；mid 31 样本、OWNED 342、EXTERNAL **0**（`logs/C5-full-check.meta.txt`、`C5-full-check-{pre,mid,post}.ps.txt` 与 `*.full.ps.txt`）；跑后 D `git status --porcelain` 0 行。
