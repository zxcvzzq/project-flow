# C2 · 正向与多时刻生命周期投影独立复验

- 独立 harness：`harness/isolated-progress-audit.mjs`（不 import D 源码，只在 OS 临时目录建夹具，通过 D 的真实 `node src/cli.ts progress` 子进程运行）；原始日志 `logs/C2-C3-C4-independent-harness.log`，**439 checks / 439 passed / 0 failed，脚本 exit 0**。
- 输入口径取自 `docs/engineering/plans/next-phase-20261224/PLAN.md` §2.2–§2.5（非抄 builder 证据）。

## 1. 源码只读/无壁钟/无 mtime/无硬编码/无假进度文件

- `src/core/progress.ts` 仅 import 既有纯解析器（frontmatter/receipt/agent-runs/project-status），无 `node:fs`/`node:child_process`/网络/`new Date`/`Date.now`/`performance.now`/`toISOString`；无 `.mtime/.mtimeMs/utimes` 访问；`mtime` 一词只出现在 `reviews.sameDateOrderNote` 说明字符串中（I 节日志）。
- `src/commands/progress.ts` 只用 `lstatSync/readdirSync/readFileSync/statSync` 读取，和 `spawnSync('git', ['--no-optional-locks','rev-parse','HEAD'])`（`GIT_OPTIONAL_LOCKS=0`）；源码无任何 fs 写 API/网络 API/假进度文件名。
- 静态扫描 D 仓 `docs/engineering/tasks/*.task.json` 收集 204 个具体 taskId，两个 progress 源文件均不包含；且不含 `next-phase-2026`、`PF-CLI-PROGRESS`、`PF-CLI-AUTO` 字面量。source sha256：core=`9ac25a3e…`，cmd=`faa2ae20…`（见日志 I 节）。

## 2. 多波次 6 任务生命周期（4 并行 builder + W2 集成 + AUD 整批审计）

夹具：W1-A..W1-D（builder，无依赖）、W2（builder，dependsOn=`W1-A..D`）、AUD（auditor，dependsOn=`W1-A..D,W2`）；计划 `next-phase-20260101/README.md` 显式引用；经真实 CLI `progress --dir=<tmp> --json`。各时刻精确断言全部通过：

| 时刻（动作） | summary | current（顺序） | next / upcoming | waves（completed/total） |
|---|---|---|---|---|
| t0 初始 | planned 6, completed 0, ready 4, pending 2; completionRate known 0/6=0% | `[]` | next=[W1-A..D], parallel=true; upcoming=[] | wave1=4 parallel 0/4；wave2=1 0/1；wave3=1 0/1（W2 waitingOn=wave1；AUD waitingOn=全 5） |
| t1 W1-A/B 交付 `READY_FOR_REVIEW` | inReview 2, ready 2, pending 2; completion 0/6 | `[W1-A,W1-B]`（awaitingLeadAdoption=true） | next=[W1-C,W1-D], parallel=true; upcoming=[] | 同 t0（交付不算 completed） |
| t2 四个 W1 全部交付 | inReview 4, ready 1(W2), pending 1; completion 0/6 | `[W1-A..D]` | next=[W2]（upstreamAwaitingAdoption=true, wave=2）; upcoming=[] | W2 wave2 ready；AUD waitingOn=[W2] |
| t3 W2 交付 `DONE_WITH_UNVERIFIED` | inReview 5, ready 1(AUD), pending 0 | `[W1-A..D,W2]` | next=[AUD]（upstreamAwaitingAdoption=true） | 同上，wave1/wave2 completed 仍 0 |
| t4 AUD 回执 `AUDITED` + `ACCEPTED_WITH_LIMITATION` | inReview 6, ready 0, pending 0; completed 0 | `[AUD, W1-A..D, W2]`（auditor 优先、确定性） | next=[]; upcoming=[] | AUD in_review auditConclusion=AWL awaitingLeadAdoption=true；unadoptedAuditReceipts=[AUD]；passRate unknown/null/no_decided_reviews |
| t5 lead 审查 `审查-AUD-2026-01-06.md`=ACCEPTED | **completed 6/6；completionRate known value 1 percent 100；inReview 0** | `[]` | next=[]; upcoming=[]; nextParallel=false | wave1 4/4、wave2 1/1、wave3 1/1；W1×4+W2 全 `covering_audit_adopted` coveredBy=AUD；AUD `direct_review`（reviewStatus=ACCEPTED, reviewDate=2026-01-06）；passRate 1/1 known 100；unadopted=[] |

- t2 断言 W2 `upstreamAwaitingAdoption:true`（wave1 仅 in_review 未被 lead 采纳即交接就绪）；t3 断言 AUD `upstreamAwaitingAdoption:true`；t0-t5 各自 `tasks[].status/receiptStatus/auditConclusion/completionBasis/coveredBy` 与 `nextParallel` 精确值均通过。

## 3. 两任务成对批次 / 反向对齐 / 负结论传播

- B1：PB builder 回执 + `审查-PB-2026-02-02.md` ACCEPTED；PA auditor(dep PB) `AUDITED` 回执结论 AWL date 2026-02-02 → PB completed/direct_review，PA completed/**targets_lead_reviewed**（`审查-<builderId>-<date>.md` 反向对齐），completedCount=2，passRate 1/1。
- B2：CA auditor(dep CB) AUDITED 回执 `CHANGES_REQUESTED` → CB 与 CA 均 `changes_requested`，reason=`audit_conclusion_changes_requested`，coveredBy=CA；changesRequestedCount=2；current 顺序 `[CA,CB]`（auditor 优先）。
- B3：BLOCKED 同理 → BB/BA 均 `blocked`，reason=`audit_conclusion_blocked`，blockedCount=2。
- B4：EA auditor 的 AUDITED 回执结论 `ACCEPTED` 但无 lead 采纳审查单 → EA 仍 `in_review` awaitingLeadAdoption=true、EB 仍 `in_review`（不被审计结论单独完成）；completedCount=0。

## 4. 计划来源/提取/自动发现

- `--tasks=T2,T1,T2` → plan.source=`tasks-arg`, state=known, taskIds=[T2,T1]（保序去重），planned=2 ready=2。
- `--plan` 文件：`MIX-PLAN.md` 含 ``` 与 ~~~ 围栏内 `docs/engineering/tasks/FENCED-*.task.json`、仅散文裸 ID `HISTORICAL-99`、混入顺序 MIX-B/MIX-A/重复 MIX-B → 仅提取 `[MIX-B,MIX-A]`，忽略围栏与裸 ID，顺序保留、去重。
- `--plan` 目录：README.md 优先于 PLAN.md（`next-phase-20260701` → 仅 ORDER-A）；缺 README 回退 PLAN.md（`next-phase-20260702` → PLANONLY）；显式 plan 文件 0 引用 → state=unknown, source=`plan-file`, reason=`no_task_package_refs_in_plan`，summary planned/completed=null、completionRate unknown/null/plan_unknown，tasks/waves/current/next/upcoming 全空，exit0。
- 零参自动发现：0 候选→unknown/`no_active_plan_discovered`；多个无日期→unknown/`undated_plan_candidates`+候选排序；最新日期并列→unknown/`ambiguous_plan_candidates`+候选排序；唯一无日期单候选→known；多个有日期取唯一最新（2026-01-02 胜 2026-01-01）。

## 5. 真实 D 仓基线 `docs/engineering/plans/next-phase-20261223`

- `node src/cli.ts progress --plan=docs/engineering/plans/next-phase-20261223 --json` 从 D worktree 实跑 exit 0、stderr 空、diagnostics=[]、asOf=D。
- 独立从 plan README 的正则提取 6 个 taskId：`PF-CLI-AUTO-{DELIVERY-01,PREFLIGHT-01,MANIFEST-01,ADAPTERS-01,WIRING-01,BATCH-AUD}`；报告 plan.taskIds 完全一致。
- summary：planned 6 / completed 6 / completionRate known 1（100%）；waves=[wave1 4/4 parallel, wave2 1/1, wave3 1/1]；AUD `completed/direct_review/reviewStatus=ACCEPTED_WITH_LIMITATION/receiptStatus=AUDITED/auditConclusion=ACCEPTED_WITH_LIMITATION`；其余 5 个 builder `completed/covering_audit_adopted/coveredBy=PF-CLI-AUTO-BATCH-AUD`。
- 交叉核对 `docs/engineering/review/审查-PF-CLI-AUTO-BATCH-AUD-2026-12-24.md`：frontmatter `status: ACCEPTED_WITH_LIMITATION`；该文件被报告作为 AUD 的 reviewPath；与 `审查-…` 事实一致（6/6 完成）。

## 6. 状态机“同日/跨来源取最新与 unknown”解释复核（Lead 点名）

- 直接审查：`analyzeDirectReviews` 先按 outcome class 比较同日：同日 ACCEPTED vs CHANGES_REQUESTED → `same_day_review_conflict`→unknown（D.conflict 实测）；ACCEPTED 与 ACCEPTED_WITH_LIMITATION 同属 accepted 类（PLAN 完成条款 (a) 将两者并列），同日同类按 POSIX 路径升序取一，不视作“结论冲突”。
- 跨来源（直接审查/覆盖审计 lead 审查/自身或覆盖审计回执结论）：`buildEvents`+`pickEvent` 仅在可证明日期存在时按最新日期选择；同一最新日期 outcome 不同 → `same_day_signal_conflict`→unknown；日期存在但另有不同 outcome 的无日期事件 → 也取 conflict→unknown；完全无日期且 outcome 不同 → conflict→unknown；不静默猜测。该实现符合 PLAN“最新有效”“同日冲突→unknown”“日期不足不得猜”的保守口径，属 builder 已记录的自决解释，未发现与合同冲突。

## 7. 结论

- C2 met：源码约束与全部正向/生命周期/成对/计划来源/真实基线独立实跑通过（439/439）。