# C2 · 无人工假进度、无硬编码 ID：计划发现、8 态状态机、并行波次/当前/下一项

- 任务：PF-CLI-PROGRESS-01；冻结基线 S = `2d3831d6f4eeb523e41fe1be91fdfbf9d9334698`。
- 口径权威：`docs/engineering/plans/next-phase-20261224/PLAN.md` §2.2–§2.3。
- 核心：`src/core/progress.ts`（纯，无 fs/child_process/网络/墙钟）；`src/commands/progress.ts` 只做只读读盘与参数校验。
- 全部事实只从既有产物推导：plan 文档、`docs/engineering/tasks/<ID>.task.json`、`交付-<ID>.md`、`docs/engineering/review/审查-*.md`、可选 `docs/engineering/evidence/agent-runs.jsonl`。没有人工进度文件，源码中没有任何具体批次任务 ID（由 `tests/progress.test.ts` 的 real-repository smoke 断言）。

## 1. 计划集合（plan）

| 入口 | 行为 |
|---|---|
| `--tasks=<ID[,ID]>` | `plan.source="tasks-arg"`、`state="known"`；保持输入顺序并去重；ID 仅 `[A-Za-z0-9_-]+`；每个 `docs/engineering/tasks/<ID>.task.json` 必须是可 lstat 的 regular file，缺则 exit 2。 |
| `--plan=<file-or-dir>` | 目录：按序寻根下 `README.md` → `PLAN.md`；文件直接读；拒绝非 UTF-8/非普通文件/符号链接（exit 2）。`extractTaskRefsFromPlanText` 先跳过 Markdown 围栏块（``` / ~~~`，同字符、>= opener 长度才闭合），只按首次出现抽取显式 **路径模式** `docs/engineering/tasks/<ID>.task.json` 的 ID 并去重；纯散文只提 ID/历史 ID 不会抓。提取 0 条 → `state="unknown"`、`reason="no_task_package_refs_in_plan"`（exit 0）。 |
| 零参自动发现 | 扫 `<dir>/docs/engineering/plans/` 一级子目录（lstat；符号链接跳过并在 diagnostics 记 `SYMLINK_SKIPPED`）；候选=README(优先)或PLAN 中 ≥1 条显式引用的目录。按目录名唯一、合法日历日期的 YYYY-MM-DD/YYYYMMDD 取最新：唯一最新才采用；0 候选 → `no_active_plan_discovered`；多候选含无日期 → `undated_plan_candidates`；≥2 候选最新日期并列 → `ambiguous_plan_candidates`；unknown 时 `plan.candidates` 列出全部候选文档路径（POSIX，相对项目根），不静默挑一个；仅 1 个无日期候选仍采用。 |

`plan = {state, source, taskIds, planPath, planDate, reason, candidates}`；`plan.state !== "known"` 时 `taskIds=[]`，`summary.plannedCount=null`、`completedCount=null`、`completionRate={state:"unknown", value:null, percent:null, numerator:null, denominator:null, reason:"plan_unknown"}`，绝不造 0/0。

## 2. 8 态推导（`projectProgress`）

每个任务的证据：task package（id/title/role/depends_on_steps）、`交付-<T>.md`（frontmatter status，AUDITED 时解析 `## Review conclusion`）、直接绑定的 lead 审查单（`subjectId=T`）、覆盖审计 `A`（`role∈{auditor,reviewer}` 且 `A.depends_on_steps` 含 `T`）、可选 dispatch ledger 的未结束 open attempt。

| 状态 | 判定（实现口径） |
|---|---|
| `unknown` | 任务包缺失/`task_package_invalid`/`task_package_id_mismatch`；已有回执 frontmatter 损坏(`receipt_frontmatter_invalid`)/status 缺失或未知/AUDITED 无合法 `## Review conclusion`；同日多份有效审查单结论类冲突 `same_day_review_conflict`；无日期审查单歧义；依赖成环 `dependency_cycle`；计划外未决依赖 `external_dependency_unresolved`；有 lead ACCEPTED 审查单但无有效回执 `accepted_without_receipt`；同日跨来源信号冲突等。 |
| `completed` | `completionBasis` 三选一：(a) `direct_review`：最新有效 lead 审查单 ACCEPTED/ACCEPTED_WITH_LIMITATION 且存在有效回执；(b) `covering_audit_adopted`：T 是 builder/ops 且有非拒收交付回执（READY_FOR_REVIEW/DONE/DONE_WITH_UNVERIFIED），计划内 auditor/reviewer A 的 depends_on_steps 含 T 且 A 被 lead 采纳 ACCEPTED/AWL，`coveredBy=A.id`；(c) `targets_lead_reviewed`：T 是 auditor/reviewer，有 AUDITED 的有效审计回执，depends_on_steps 非空且每个被审任务都有直接 lead 采纳审查单。 |
| `changes_requested` | 最新有效 lead 审查单（直接，或 A 的 lead 审查单通过 depends_on_steps 向下传播）为 CHANGES_REQUESTED；或审计回执 `## Review conclusion`=CHANGES_REQUESTED 且无更新的 lead 审查单覆盖（跨来源按可证明日期取最新，同日冲突→unknown）。 |
| `blocked` | 最新有效 lead 审查单或覆盖/自身审计回执结论为 BLOCKED（传播方式同上）。 |
| `in_review` | 有有效交付回执（READY_FOR_REVIEW/DONE/DONE_WITH_UNVERIFIED/AUDITED），未获 lead 采纳且无 CHANGES_REQUESTED/BLOCKED。AUDITED 时透出 `auditConclusion`，`awaitingLeadAdoption=true`。 |
| `in_progress` | 无回执，但 `agent-runs.jsonl` 中存在该 taskId 的未结束 open attempt（queued/started 且无相同 taskId+runId+attempt 的 ended 记录）。坏 JSON 行容错并记 `agent_runs_invalid_lines`；已 ended 的 attempt 不算。 |
| `ready` | 无回执/无 open attempt/无阻塞结论，且 depends_on_steps 全部满足交接就绪：builder/ops 上游为 `completed` 或 `in_review`（仅 in_review 时标 `upstreamAwaitingAdoption=true`）；auditor/reviewer 上游须 `completed`；计划外上游仅当仓库有该任务直接 lead 采纳审查单或有效非拒收回执才满足，否则 unknown。 |
| `pending` | 尚未满足任一依赖的等待项，`waitingOn` 列出未满足依赖 ID；`upcoming` 仅当 `next` 为空时取最小 wave 的 pending。 |

补充：`changes_requested/blocked` 也由覆盖审计 A 的 lead 审查单向下传播；"同日冲突"按可证明日期归组，normalize ACCEPTED 与 ACCEPTED_WITH_LIMITATION 同属 adoption 类（不误报冲突），CHANGES_REQUESTED/BLOCKED 各自区别于 adoption。按日期降序选最新；同日同结论按路径升序确定性选一；无日期的审查单只有在唯一/同结论时才作为证据，否则 unknown。

## 3. wave / current / next / upcoming / summary

- `wave`：按 `depends_on_steps` 的**计划内**子图拓扑层级（无计划内前置=1，否则 max(dep.wave)+1；环成员与取决于不可算前置的节点=`null`）。`waves:[{wave,taskIds,parallel,completedCount,totalCount}]` 仅数字 wave（null wave 留任务自身字段）。
- `current[]`：状态序 `changes_requested → blocked → in_progress → in_review`，同态内 auditor/reviewer 优先、再按计划顺序；每项都有 `id,title,role,status,wave,receiptPath,receiptStatus,auditConclusion,reviewPath,reviewStatus,reason`（另附 completionBasis/coveredBy/awaitingLeadAdoption/dependsOn/receiptDate/reviewDate/upstreamAwaitingAdoption/waitingOn/openAttemptCount）。
- `next[]`：全部 `ready`，按 wave 升序、计划顺序；顶层与 `summary.nextParallel` 均为 `next.length>1`。
- `upcoming[]`：仅当 `next` 为空且存在 pending 时，取最小 wave 的 pending 任务（含 `waitingOn`），否则 `[]`。
- `summary`：`plannedCount|completedCount|null`、各态计数（inReview/inProgress/ready/pending/changesRequested/blocked/unknown）、`completionRate {state,value,percent,numerator,denominator,reason}`。有 unknown 任务→`partial`；`plannedCount===null` 或 0 →`unknown` + `value:null`；否则 `known`。

## 4. 证据（36 个离线 test 覆盖）

- `C2 pure: extractTaskRefsFromPlanText skips fenced blocks, dedupes and keeps first order` / `planDirDate accepts only one valid calendar date`。
- `C2: explicit --tasks keeps input order, dedupes and reports tasks-arg as the plan source`。
- `C2: explicit --plan file ignores fenced references and prose-only historical IDs`。
- `C2: explicit --plan directory prefers README.md and zero references yields plan unknown`。
- 自动发现 5 例：唯一最新、生日并列 unknown+candidates、含无日期候选 unknown、0 候选 unknown+null 计数、单个无日期候选 known。
- `C4: real CLI subprocess lifecycle goes 0/6 -> parallel middle -> wave 2 -> audit -> 6/6`（真实 `node src/cli.ts progress --json` 子进程 6 步：初始 4 ready 并行、并行中段、Wave2 就绪并标 upstreamAwaitingAdoption、审计就绪、AUDITED 待 lead 采纳、lead ACCEPTED 后 6/6 且 5 个 target 均为 covering_audit_adopted/coveredBy=AUD）。
- `C2: a paired auditor reverse-aligns to completed ...`（targets_lead_reviewed）
- `C2: CHANGES_REQUESTED from a covering audit conclusion propagates ...` / `BLOCKED ... propagates ...`
- `C2: open agent-runs attempts mark in_progress, ended attempts do not, bad lines are tolerated`
- `C2: a dependency cycle yields unknown ...` / `missing or invalid task packages are unknown ...` / `a damaged receipt or an accepted review without a receipt is unknown` / `same-day conflicting lead reviews ... unknown`

## 5. 真实仓库只读 smoke（2026-12-23 批次，`--plan=docs/engineering/plans/next-phase-20261223`）

- `plan.state="known"`、`source="plan-file"`、6 个任务；`summary.plannedCount=6`、`completedCount=6`、`completionRate={state:"known",value:1,percent:100}`；`tasks[]` 全部 `completed`；wave 1 = 4 个并行（parallel=true）、wave 2 = 1、wave 3 = 1。
- 5 个 builder 由 `PF-CLI-AUTO-BATCH-AUD` 的 lead 采纳覆盖传播（`completionBasis="covering_audit_adopted"`），审计任务自身为 direct_review。
- 源码无硬编码批次 ID：`tests/progress.test.ts` 断言 `src/core/progress.ts` + `src/commands/progress.ts` 不含 `PF-CLI-AUTO-|PF-CLI-PROGRESS-01|PF-CLI-AUTO-BATCH-AUD`，也不含 `new Date(|Date.now(`、不 import `node:fs`/`node:child_process`、不含 `progress.json`/`status.yaml`。
- 说明：本任务中 `PF_SETUP_OID` 未在当前子会话 shell 注入；使用 lead 派工绑定的 S `2d3831d6f4eeb523e41fe1be91fdfbf9d9334698` 作为 `--base`/`git diff` 基线。

## 6. 有记录的自决（详见回执 ## 自决记录）

- 覆盖审计正向传播只对 builder/ops 且回执为非拒收交付态生效（PLAN §2.3 (b) 原文）；审计结论正向不单独完成目标，必须等 lead 采纳审查单。
- (c) 反向对齐只用于 accepted-family 的 AUDITED 结论（有 negative 结论时按 changes_requested/blocked 条款处理）。
- 跨来源（直接审查 / 覆盖审计审查 / 审计回执结论）按可证明日期取最新；同日不同 outcome 类→unknown（不猜）。
- 候选路径用计划文档路径（README/PLAN 文件）而非目录路径；与 `--plan=<file-or-dir>` 双向兼容。
