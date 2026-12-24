# C1 · 核心进度数据口径升级（progress 核心与命令层）

## 实现

- `src/core/progress.ts` 新增并导出纯函数 `formatDisplayTitle(rawTitle, taskId)`：折叠空白、去除重复 `<taskId> · ` / `Task Brief - <taskId>` 前缀，仅移除括号内包含源码路径/代码文件后缀（`src/`、`tests/`、`dsh-pf-route-config/`、`.ts/.js/.json/.md/...`、`@local/`）的括号段，保留普通业务说明括号（如「（只读审计）」「（含回归）」），限长 100 字符并加 `…`，清洗后为空回退原 `rawTitle.trim() || taskId`。
- `ProgressTaskProjection` 增补 `displayTitle`、`activeRunSource`、`activeRunStartedAt`、`activeRunSessionRef`；`ProgressReviewRecord` 增补 `title`、`displayTitle`、`role`、`taskStatus`；`ProgressUnadoptedAuditReceipt` 增补 `date`、`dateSource`、`title`、`displayTitle`、`role`、`inPlanScope`；`ProgressReviews` 增补 `unadoptedTotalCount`、`unadoptedOrderNote`。既有字段全部保留（schemaVersion 仍为 1，additive）。
- 读取 `docs/engineering/review/` 根目录普通 `.md` 决策文档传入 `decisionDocs`，仅用于采纳证据核验，不进入 `reviews.recent` / `passRate`（passRate 仍仅计 `审查-*.md`）。
- 严格三规则（`isAdoptedAuditReceipt`）：
  - Rule A：存在 `审查-<taskId>-*.md` 已裁决（ACCEPTED / ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED），且双方都有日期时 `review.date >= receiptDate`；
  - Rule B：任一已裁决的 review 目录文档（含 `审查-*` 与非审查决策文档）在剥离 fenced code blocks 后的正文显式包含 `交付-<taskId>.md` 或完整边界词元 `taskId`，并满足日期先后；
  - Rule C：审计任务包合法、`role ∈ {auditor, reviewer}`、`depends_on_steps` 非空、`auditConclusion ∈ {ACCEPTED, ACCEPTED_WITH_LIMITATION}`，且每个 depends_on_steps 目标都存在 lead 接受的直接 `审查-<dep>-*.md` 或 `<dep>-DECISION-*.md`（日期不早于审计回执日期）。
  - 审计单方 `ACCEPTED` 但 A/B/C 均不成立时保留在 `unadoptedAuditReceipts` 且 `awaitingLeadAdoption: true`。
- `unadoptedAuditReceipts` 按可证明日期（frontmatter `last_verified` 或文件名单一日期）倒序 → 同日 taskId 升序 → 无日期置后，截断至 `reviewLimit`（默认 5），`unadoptedTotalCount` 记录截断前总数。
- CLI `flow progress` 默认 `--review-scope=all` 保持兼容；`--review-scope=plan` 在新阶段切换后仅见新计划任务：旧阶段审核单与未采纳回执全部清出；`plan.state === 'unknown'` 时 `reviews.scoped=false`、recent/unadopted 为空、total=0、passRate `plan_unknown`，绝不回退全历史。
- `ProgressProjectInput` 增补可选 `decisionDocs`、`externalAgentRuns`、`activeRuns`、`schedClaims`、`observedAt`；`src/commands/progress.ts` 只读扫描外部 PF-EFF-04 `agent-runs.jsonl`、`$FLOW_HOME/active-runs/<projectKey>.jsonl`、`--sched-state-dir` 的 `claims/*.claim.json`，并支持 `--now=<ISO>`（缺省不读时钟，输出字节确定）。

## 测试与证据

- 新增于 `tests/progress.test.ts` 的 V2 用例（formatDisplayTitle、字段富化、Rule A/B/C 正反例、单方 ACCEPTED 不伪造、5 条排序/截断/total、plan scope/unknown）：`node --test tests/progress.test.ts tests/active-runs.test.ts` → **exit 0**，`tests 60 / pass 60 / fail 0`（`logs/green-root.log`、`logs/green-root.exit`）。
- 同一命令在基线 080af00 树（仅覆盖新测试文件）先红：`exit 1`（`logs/red-root.log`、`logs/red-root.exit`）。
- 定向根仓回归（progress/active-runs/cli/json-contract/cli-automation-wiring/agent-runs）：`tests 159 / pass 159 / fail 0`，**exit 0**（`logs/targeted-root.log`、`logs/targeted-root.exit`）。
- 既有 `tests/progress.test.ts` 断言（C1–C4 原有用例）全部保留并通过。

## 关键证据位置

- `tests/progress.test.ts` 新用例：V2/C1 `formatDisplayTitle`、`task/review/unadopted projections …`、`Rule A …`、`Rule B …`、`Rule C …`、`unadopted receipts sort …`、`--review-scope=plan clears old-stage …`。
- 代码入口：`src/core/progress.ts` 的 `formatDisplayTitle`、`projectProgress`；`src/commands/progress.ts` 的 `loadProject` / `buildProgressReport` / `parseProgressArgs`。
