# C6 · 写集、回执、接受标准与三选一

结论：**CHANGES_REQUESTED**（理由见下）。

## 写集与范围（在 D2 worktree 实跑）

- `git -C <D2 worktree> -c core.quotePath=false diff --name-status --no-renames S2 D2`：71 路径 = 66 A + 5 M；全部在 REWORK allowed：`src/commands/run.ts`、`tests/dual-seat.test.ts`、`tests/run.test.ts`、`tests/model-routing.test.ts`、`tests/routing-shadow.test.ts`、`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**`、`docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md`（raw/s2-d2-names.txt）。awk 校验无 allowed 之外路径（输出为空）。
- 仅 5 个 M（均为 allowed 的 run.ts 与 4 个测试）；66 A 为 REWORK evidence + receipt。raw 模式：全部 `:000000 100644` / `:100644 100644` → 无符号链接、无二进制模式（无可执行位）；无 package.json/lock/配置/旧任务/旧审计/旧证据改动。
- `git diff --check S2 D2` exit 0（raw/diffcheck.txt 空）。
- D0..D2 = S2..D2 + 仅 4 个 setup 任务/任务书文件（REWORK/AUD task.json 与 book）；raw/d0-d2-names.txt。
- D2 本地提交（非 main 已合并）：`git merge-base --is-ancestor D2 main` exit 1；D0 branch pf-dual-seat-workflow-01 仍 = D0；D2 worktree 干净（porcelain 0）。

## D2 回执与校验实跑（cwd = D2 worktree，raw/*）

- `task validate --task=...REWORK-01.task.json --json` → exit 0, ok true, errors[] warnings[]（raw/taskvalidate.log）。
- `receipt-helper check --task=... --receipt=...REWORK-01.md --json` → exit 0, ok true, findings[]（raw/receipthelper.log）。
- `check-return --task=...REWORK-01.task.json --receipt=...REWORK-01.md --base=S2 --json` → exit 0, summary errors 0, warnings 1；唯一 warning CR-12 “declared in ## 变更文件 but not actually changed: ...REWORK-01.md”（line 88），为回执自列路径的既有规则预期 warning（raw/checkreturn.log）。
- D2 回执节（自读）：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 自决记录 / 需要人工复核 / 需要决定 / 经验系统交付检查 / 本次发现（12 节）；C2/C3/C4/C5 节逐条回应 F1/F2；未验证列真实模型/网络/宿主/OS 沙箱/managed 独立路径缺只读约束；不称 ACCEPTED，仅 READY_FOR_REVIEW。
- 对照 builder 的“最终树全量 exit0”声明：与本次独立复跑冲突（C5），如实记 Finding。

## 独立性记录

- 审计者 auditor-dual-seat-rework-01（独立子会話）；未参与 D0/D2 实现，未改任何实现/测试/回执；未调用真实模型/网络/宿主/凭据；fixture 为 /private/tmp 下自建真实 temp git repo + fake executor/models。
- main worktree 只写本 AUD 允许的 evidence/回执；D0/D2/main 实现与旧任务/审计/证据保持不变。所有只读核验基于 D2 worktree 与 git archive 导出副本，不用 main 现行源码替代 D2。
- 结论：**CHANGES_REQUESTED**（C1/C2/C3/C4 met；**C5 not met**：最终 D2 提交树独占 `npm run check` 实测 exit1，C7 fixed-layout ENOBUFS，2503/2502/1；C6 因全量门失败不满足接受前置）。F1 已由共享修复关闭，但 C6 要求“C1–C5 全 met、无回归、全量真实 exit0”才可给出 ACCEPTED_WITH_LIMITATION；存在全量红即 CHANGES_REQUESTED，不得用 C2/C3/C4 的通过覆盖。

## 接受标准三选一

- 本审计唯一结论：**CHANGES_REQUESTED**。修复要求：使最终提交树 `npm run check` 真实 exit0（该类 C7 ENOBUFS 因 D2 证据目录使 archive 68,331,520 B 超过测试 64MiB buffer；需在不删弱测试的前提下处理归档上限/证据体量或等价可复验最小修复），并在最终提交上重跑独占全量并如实记录；之后重新提交复审。不得把 builder 的 `full-check-exclusive-final`（12:21:12Z–12:26:38Z，早于 D2 提交 12:28:56Z）当作最终 D2 树绿证。

## 本 AUD 回执自检（cwd=main，base=f233a63）

- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md --base=f233a63b97f459f856d7cd24c381c8dd1f881b1d --json` → exit **0**，ok:true，errors:0，warnings:1（仅 CR-12 “declared in ## 变更文件 but not actually changed” 指向本回执自身，为既有规则预期）；日志 raw/aud-check-return.json / .err（空）/ .exit。
- 审计写集仅本 AUD allowed：docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/** 与 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md；未写其它路径。
