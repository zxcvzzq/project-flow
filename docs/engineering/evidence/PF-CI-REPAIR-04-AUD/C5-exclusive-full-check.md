---
title: "C5 OP-008 独占完整 npm run check 独立复跑"
doc_type: evidence
status: READY_FOR_REVIEW
owner: auditor-ci-repair-04
last_verified: 2026-12-25
verified_against: ec9d60d0ac3272de11c0246961aced25e6124bb0
---

# C5 — 完整 `npm run check`，OP-008 独占

判据结论：**met**。

## 独立运行结果

- 环境：`HEAD=ec9d60d0ac3272de11c0246961aced25e6124bb0`，tree `99c751bf3dd3ae574181ec6fd541457f4bef4cfb`；先前 coverage 已完成且退出，无其它全量测试启动。
- 唯一完整门禁进程 `/usr/bin/time -p npm run check`，2026-12-25 11:00:42→11:08:44 +0800，**exit 0**，`real 464.13s`，`duration_ms 462983.189542`。全日志 `logs/C5-full-check.log`、退出标量 `logs/C5-full-check.exitcode`、元数据 `logs/C5-full-check-meta.txt`。
- 测试：**2879 tests / 2879 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo**。
- 跑后 `git diff --name-status D --` 为空；状态仅 91 个本审计允许的未跟踪文件，无 D 跟踪内容改写、无 `dist/`。

## OP-008 pre/mid/post ps

- pre：`logs/C5-full-check-pre.ps.txt` 0 行；post：`logs/C5-full-check-post.ps.txt` 0 行。
- mid：`logs/C5-full-check-mid.ps.txt` 15 次周期采样（每 30s，首 11:01:12、末 11:08:14），15 个采样头 + **269 条进程行**。根 `/usr/bin/time` PID 47614；记录整棵后代树，不只按命令名筛选。
- `logs/C5-full-check-ps-analysis.json`：**15/15 样本、269/269 行均可沿 ppid 链回溯到根，outside=0**；覆盖根 time → npm run check → typecheck / npm test → 测试 worker 及其全部 CLI 子调用。无任何外部并发测试进程或残留。

## 对照 builder

D 中 builder 原始 `C4-full-check.log` 与回执一致：2879 tests / 2879 pass / 0 fail，real 464.26s，exit=0；其 10 次 mid 样本全属自身进程树。本审计独立 run 为 real 464.13s，计数相同，以审计日志为准。
