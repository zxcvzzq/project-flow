# C6 写集、原回执、独立检查与三选一结论

结论：**原 R2 的 C6 交付门可由本席独立复核为通过（有全量检查的并发环境注记）；但整体验收因原 C5 强制门槛未满足而为 CHANGES_REQUESTED。**这不是 B4 收口，也不改原 R2 回执/任务状态。

## 写集 / 父 / 类型 / 空白（本席实跑）

在 D worktree 执行：`git -c core.quotePath=false diff --name-status --no-renames 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 b08bd629d3d9b3a9939b290d650830c03add0678`（exit0）：101 行，状态全为 `A`；全部落在 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**`（100 个）与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`（1 个），越界计数 0。`git diff --raw --no-renames S D` 101 行全 `:000000 100644 A`；`git diff --summary` 全是 `create mode 100644`；`git diff --numstat` 没有 binary（`-`）行，无 rename/typechange/symlink/依赖文件。`git diff --check S D` exit0、stdout/stderr 均 0 字节。D 单父 S 已见 C1（唯一父 `1aeedd03...`，tree `c493c096...`）。

## 原回执与自报交叉核对

- D 回执 front matter 为 `doc_type: delivery_receipt`、`status: DONE_WITH_UNVERIFIED`、`owner: ops-r2-run`、`verified_against: 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6`，六字段齐全；正文含变更文件、逐条 C1–C6、验证证据、Findings（无）、派单预算、未验证、自决、需人工复核、经验、发现、需要决定、独立性等节。`receipt-helper` 以原回执实跑 exit0、ok=true、findings=[]。
- D 回执的主论述与原件一致：7 执行/1 not_run、0/8 自然结束、6 budget_truncated+T4-V global_stopped+T4-F not_run_global_stop、7/7 grader pass、5 回执/仅 T3-V 三查严格全绿、T2-F verify exit1/unknown、ledger 596,554,628u/remaining 123,445,372u/active=null。D 回执 **C5 行自报“未完全满足”**，本席核对属实；D 未把 6/7 verify 写成 7/7，也未把 T4-F 写成已跑。
- D 的 C6 行称“满足（含披露）”：其自身 `npm run check` exit0/2410 pass 但披露与 E3 auditor full check 重叠、独占性未证，并称按 lead 指示未重跑。该重叠事实意味着 **ops 自跑的那次不能独立证明独占条件**；本席不照抄该绿色，结果另见下节。

## 本席独立命令（cwd=D worktree）与真实 exit

| 命令 | exit | 复核结果 |
|---|---:|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --json` | 0 | ok=true、errors=[]、warnings=[]；输出 `C6-d-worktree-checks/task-validate.json` |
| `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md --json` | 0 | ok=true、findings=[] |
| `node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md --base=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 --json` | 0 | ok=true、errors=0、warnings=0、findings=[] |
| `npm run typecheck` | 0 | tsc --noEmit 无错误 |
| `npm run docs:check` | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） |
| `npm run check`（D worktree，独立一次） | 0 | tests 2410 / pass 2410 / fail 0 / cancelled 0 / skipped 0 / todo 0；duration_ms 407766.467625；/usr/bin/time real 408.96s |
| 冻结 grader ×7 | 7×0 | 见 C3，逐臂 stdout 与 D 原 JSON 同字节 |
| `run-evidence.ts verify` ×7 | 6×0、1×1 | 见 C5，T2-F 失败原样保留 |

原始输出/退出码在 `C6-d-worktree-checks/` 与 `C6-full-check.*`。`npm run check` 的 process 采样：`C6-full-check.pre.ps.txt`（07:35:03Z）中无 npm run test/check/vitest/node --test；`C6-full-check.post.ps.txt`（07:41:52Z）中出现一个外部仓库 `/Applications/My_everything/dsh/KIE/.worktrees/a8-quote-isolation-01` 的 `npm run test`（PID 45059，15:37:51 本地启动，晚于本席检查开始），本席用 lsof 确认其 cwd 不在 project-flow；之后进程退出。**结论：项目内没有第二个 PF 全量 check，pre 时无任何测试负载；但整机并非严格空闲，存在一个无关仓库的 npm test 并发。**因此本席能确认独立 `npm run check` exit0/2410 及计数，不能声称整机完全独占的计时不受影响；若 OP-008 要求整机零其它负载，则该条仍有未验证环境条件。

## Findings / 三选一

- **F1（P1，原 C5 未满足）**：`docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/results.json` 的 T2-F `runEvidence` 与 `run-evidence-verify/T2-F.json`，本席重跑亦 exit1/ok=false：`verification.status=verified` 只表示包完整且 roles 齐，`classification=unknown`、`reason=invalid-usage:usage-missing`；原 C5 要求每个 seal pack 至少 exit0 且 status=verified，T2-F 不满足。关联原始差：`records/T2-F--32.json` HTTP502、usage null、incomplete settle 125m。建议：不得将此写成 C5 通过；不重试/不改原包，交 lead 按例外或驳回处置。
- **F2（P2，覆盖限制）**：`results.json` T4-F 为 `not_run_global_stop`、`runEvidence=null`，无 pack/grader/receipt；其原因是 C4 的 global_cap_exhausted 与剩余 123,445,372<125m，符合停止规则，不是可伪造的通过或漏跑。影响：无第 4 题 FULL 结果、C5 的 8 臂覆盖不完整，只能作受限 R2 报告。
- **F3（P2，过程注记）**：原 D 自跑 full check 有 E3 auditor 重叠（D 已披露），本席独立 full check 虽项目内无第二个 PF check，但运行中有无关 KIE 仓库 `npm run test` 并发。复核结论采用 exit0/2410 的实测，不把受负载影响的时间当作性能/独占性证据。

三项结果不影响对 D 原写集/回执形式/自检数字的核：C6 交付门本身有独立证据；但原 C1–C6 全部满足的验收不能成立，**Review conclusion = CHANGES_REQUESTED**（不是 BLOCKED：D/S/盘上证据均可读可复核；不是 ACCEPTED_WITH_LIMITATION：原 C5 的每个 pack exit0 是明确原判据，不是可忽略的范围外限制）。本建议只供 lead 审阅；不修改 D/R2 原回执或任务状态，不 gate/push/commit/merge。

## 只读独立性与状态

- 本席 auditor-r2-eval-01 未参与 PF-TOKEN-02-EVAL-01-R2 的实现/运行/提交，无已知利益冲突；只写本 AUD 的 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2-AUD.md` 与 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/**`。未改 D/main 源码/测试、原任务/回执/证据、R1/R2 ledger、frozen/lock/预登记，未 commit/push/gate/merge，未运行 eval-matrix，未发模型/网络请求；仅对已存在 pack/grader 做只读重放。
- 审阅初态：main HEAD=49b101...、status clean；D HEAD=b08bd...、status clean（untracked none）。审计终态：main HEAD 未变、仅 AUD allowed 物未提交；D HEAD=D、status clean。终态快照见 `C6-worktree-state.txt`（收尾采样，main 仅新增本 AUD 目录与回执，D 仍干净）。
- 用 `/private/tmp/pf-r2-audit-20261223-auditor1/` 作为临时审计计算和进程/重跑日志的汇总目录；未写 `/private/tmp/pf-token-02-eval-01-r2` 或 R1 root。该临时目录仅本席自建，结束后清理（证据副本保留在允许的 AUD 目录）。
