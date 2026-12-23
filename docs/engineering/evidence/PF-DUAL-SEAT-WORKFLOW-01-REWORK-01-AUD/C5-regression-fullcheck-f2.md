# C5 · 全量回归、独占性与 F2 日志质量

结论：**not met**。定向 6 文件、typecheck、docs:check、validate、receipt-helper、check-return 均通过；但在 D2 最终提交树（D2 worktree clean）上独占实际运行 `npm run check` **exit 1**（2503 tests / 2502 pass / **1 fail**）。失败为既有 tests/fixed-layout.test.ts:824 C7，因 D2 提交新增证据把 git archive 推过测试的 64MiB spawnSync buffer 上限（ENOBUFS）。按 C5/C6 规则，全量门未真实 exit0，不得给 ACCEPTED_WITH_LIMITATION。

## 我实际运行的命令（cwd = D2 worktree，只读）

| 命令 | exit | 关键输出 | 耗时 | 日志 |
|---|---|---|---|---|
| `node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts` | **0** | 148 tests / 148 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo | 34162.6 ms | raw/targeted.stdout.log, targeted.stderr.log |
| `npm run typecheck` | **0** | tsc --noEmit 无输出 | 0.91s | raw/typecheck.log |
| `npm run docs:check` | **0** | 文档校验通过（启动包 v4.6，工具 0.1.0） | 0.18s | raw/docscheck.log |
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json --json` | **0** | ok:true errors:[] warnings:[] | 0.26s | raw/taskvalidate.log |
| `node src/tools/receipt-helper.ts check --task=...REWORK-01.task.json --receipt=...REWORK-01.md --json` | **0** | ok:true findings:[] | 0.12s | raw/receipthelper.log |
| `node src/cli.ts check-return --task=...REWORK-01.task.json --receipt=...REWORK-01.md --base=10991526f9bf0a04fc0051edaabe3e00877e31fb --json` | **0** | errors:0 warnings:1（CR-12 自列回执路径，line 88） | 0.40s | raw/checkreturn.log |
| `npm run check`（独占） | **1** | 2503 tests / 2502 pass / 1 fail / 0 cancelled / 0 skipped / 0 todo；duration_ms 325937.57 | 326.9s（12:37:09Z–12:42:36Z） | raw/full-check.stdout.log / stderr.log / exit |

- 独占采样（OP-008）：全量前 `ps -eo pid,ppid,etime,command | grep -E "node --test|npm run check|npm test"` 无匹配（0 行，raw/pre-fullcheck-procs.log）；启动/结束时间 raw/full-check-start.txt = 2026-12-23T12:37:09Z，full-check-end.txt = 2026-12-23T12:42:36Z；运行中每 ~3s 采样 raw/full-check-process-samples.log（309 行），只见本 runner/npm run check/npm typecheck/node --test 子进程，无其它 PF 并发 full check。本次是一次完整跑完、无中断/重试，结果如实保留 exit1，不拿重跑抹去。
- 全量失败原文（raw/full-check.stdout.log 1322/2536-2582 行）：
  - `✖ C7 independent temp restore: removing only this slice leaves baseline S byte-identical`
  - `Error: spawnSync git ENOBUFS` at `tests/fixed-layout.test.ts:935:19`
  - spawnargs: `['--no-optional-locks','-C','.../.worktrees/pf-dual-seat-workflow-01-rework-01','archive','--format=tar','85be21205762f76eb71fdd2bffac849f0b568ff2']`
  - 计数：tests 2503, pass 2502, fail 1, cancelled 0, skipped 0, todo 0, duration_ms 325937.565542。
- 单独复验：在 D2 worktree 运行 `node --test tests/fixed-layout.test.ts` → exit **1**，tests 9 / pass 8 / fail 1，同一 C7 同一 ENOBUFS（raw/fixedlayout-d2.log）；D2 worktree 之后 `git status --porcelain=v1` 仍 0 行。

## 根因与定量证据

- `tests/fixed-layout.test.ts:935-937` 以 maxBuffer 64MiB（67,108,864 bytes）执行 `git archive --format=tar <HEAD commit>`。实测 `git archive --format=tar <commit> | wc -c`：main f233a63 = 65,064,960；S2 = 65,003,520（均 < 64MiB）；**D2 = 68,331,520（> 64MiB）** → 确定触发 ENOBUFS。
- D2−S2 增量为 REWORK evidence 目录 3304 KB（磁盘 du）+ REWORK 回执；tar 内增量正好约 3.33MB，推过 64MiB。即 D2 最终提交新增证据导致最终树全量测试失败。
- builder 的 `manifests/full-check-exclusive-final.json` 记录 cwd=D2 worktree、exit0、2503/2503、duration 325876ms、started 2026-12-23T12:21:12Z（结束 12:26:38Z）；其 green 日志第 1322 行显示 C7 当时通过（11.6s）。但 D2 的提交时间为 2026-12-23T20:28:56+08:00 = 12:28:56Z，晚于该全量结束；D2 最终树（commit 所含全部 evidence/log/manifests）上本次独立全量 exit1。故其“最终树实跑 ... exit0”的声明不成立于最终提交 D2；F2 的“final”命名与结论需按最终树修正（同一根因，记 Finding）。

## F2 日志质量复核（builder 的 D2 新 evidence）

- manifests 目录 19 个 JSON；每个均含 argv、cwd、exit_code、tests、pass、fail、duration_ms、stdout_log 路径+bytes+sha256（缺失字段检查 = 全部 miss=空）。逐条计算 38 个日志引用（stdout+stderr）bytes/sha256：**38 checked / 0 mismatch**。
- 语义命名真实：pre-fix-red（exit1，7/2/5）、post-fix-green-targeted（exit0，7/7）、targeted-tests-post-fix 120/120、targeted-tests-final 148/148、full-check-exclusive（exit1，2503/2500/3，真实失败保留）、full-check-exclusive-final（exit0，但见上）、check-return-pre-rebase-failed（exit1 保留）、check-return（exit0）。无把中间红态命名 green。builder 的日志规范化 manifest 有 log_normalization 注明去尾随空白。
- 我独立复跑 targeted 增量（针对 D2 实际 148/148）与 typecheck/docs/task validate/receipt-helper/check-return，与 builder 的最终 manifest 计数一致；但全量结论不一致（builder final 绿 vs 最终 D2 树实测红）。
- 对照原审计 F2（P2）：命令/退出码/命名/原件 sha 的“记录方式”已被明显补齐；但“final green”未覆盖最终提交树，形成新的可接受门槛问题（见 C6 Findings F3）。

## Findings（本文件归属）

- F3（P1）：D2 最终提交树 `npm run check` exit1（tests/fixed-layout.test.ts:824 C7，ENOBUFS on 68,331,520 B archive > 64MiB maxBuffer）。影响：C5 全量门不绿，不能接受。
