# 进度面板自动汇总与刷新 CLI 设计与执行计划（2026-12-24 · `flow progress`）

- 状态：**正式起草待 lead 审签（未批准、未 commit、未派工、未跑 gate/push）。**
- 起草席：`agy neon xhigh`（依据负责人 2026-12-23 会话指示改由 `agy neon xhigh` 担任 planner，不再用 Astra；不替代 lead 审签、独立审计或 gate）。
- 仓库与起草观察基线 H：`/Applications/My_everything/dsh/project-flow`，`main` = `origin/main` = `bb8bc672c55b7d4cdb71a1672ea2e8a726f55362`（`HEAD^{tree}` = `a62e55542133746906b7133d977942528793db8f`），工作树 clean。此处 H 仅为起草观察基线，**不是**将来 lead 冻结的 setup 提交 `S`。
- 同批成对交付：实现任务 `PF-CLI-PROGRESS-01`（builder）与独立只读审计任务 `PF-CLI-PROGRESS-01-AUD`（auditor），由 lead 同批审签、先冻结 setup `S` 再派 builder，builder 交付 `D` 后由 lead 绑定 `D`/`S`/worktree/`AUDIT_SETUP_BASE` 派独立审计。索引见 [README.md](README.md)。

---

## 1. 职责边界：CLI 算数据，GenUI 面板只做显示层

1. **CLI 负责什么（`flow progress`）**：离线、只读地从仓库既有真实工程产物（计划索引、任务包、交付回执、lead 审查单、可选 `agent-runs.jsonl` 与只读 git HEAD）推算当前批次的客观进度概览数据，输出稳定的 `--json`（及人类可读摘要）。
2. **lead 什么时候调用**：每当一份新的任务回执（`交付-*.md`）或 lead 审查单（`docs/engineering/review/审查-*.md`）落盘，或批次启动/合入阶段切换时，由 lead 显式执行 `node src/cli.ts progress --json`（或指定 `--plan=` / `--tasks=`）获取最新事实快照，再把数据交给 `dsh-genui` 的 `render_ui(panel: true)` 重渲染「进度面板」。
3. **GenUI panel 的角色**：`dsh-genui` 面板仍纯粹是**显示层**；CLI 进程不能也不尝试直接修改会话 UI。
4. **明确不做**：
   - **不新增人工维护的假“进度文件”**（如手写 `progress.json` / `status.yaml`）；全部数据从真实产物推导。
   - **不把当前或历史批次的任务 ID 硬编码进产品代码**（如硬编码 `PF-CLI-AUTO-*` 6 个 ID）。
   - **不碰 DSH UI、DSH 插件、MCP 工具（`plugin/mcp-server.mjs`）、定时轮询器/守护进程**。
   - **不调用真实模型、网络或宿主服务，不新增 npm 依赖**。
   - **不修改既有核心模块或既有测试文件**（`src/core/{project-status,receipt,frontmatter,task-package,review,agent-runs}.ts`、`src/commands/*` 既有文件、`tests/*` 既有文件均只读不改）。
   - **不做自动审批/采纳/派工/gate/commit/push**：输出明确标注 `boundary: "read-only-progress-projection"`。

---

## 2. 冻结 CLI 接口与数据推导口径（CONTRACT v1）

### 2.1 命令行语法与退出码

```text
flow progress [--dir=<dir>] [--plan=<file-or-dir> | --tasks=<ID[,ID]>] [--review-scope=all|plan] [--review-limit=<n>] [--json]
flow progress --help | -h
flow help progress
```

- `--dir=<dir>`：项目根目录，默认当前目录（必须为已存在目录）。
- `--plan=<file-or-dir>`：显式指定计划目录（优先读其 `README.md`，否则 `PLAN.md`）或计划 Markdown 文件；与 `--tasks` 互斥。
- `--tasks=<ID[,ID]>`：显式逗号分隔任务 ID 列表（按输入顺序去重；每个 ID 仅允许 `[A-Za-z0-9_-]+`，且对应 `docs/engineering/tasks/<ID>.task.json` 必须存在）；与 `--plan` 互斥。
- `--review-scope=all|plan`：审核单统计范围，默认 `all`（扫描 `<dir>/docs/engineering/review/审查-*.md` 全部记录）；`plan` 仅统计匹配当前计划集合的审查单（若当前计划 `state === "unknown"`，则 `reviews.passRate.state = "unknown"`，`reason = "plan_unknown"`）。
- `--review-limit=<n>`：`reviews.recent` 返回条数上限，正整数，默认 `5`。
- `--json`：stdout 输出且仅输出单行 JSON（含 `schemaVersion: 1`、`ok`、`command: "progress"`、`boundary: "read-only-progress-projection"`）；无论成功还是 exit 2 错误，**`--json` 下 stderr 必须为空**（`OP-002`）。
- **退出码**：
  - `0`：合法的只读投影完成（即使 `plan.state` 或 `reviews.passRate.state` 为 `unknown`/`partial`，或存在 `changes_requested`/`blocked` 任务，均属正常观测输出而非 CLI 崩溃）以及 `--help`/`-h`/`help`。
  - `2`：用法/参数错误（未知 flag、重复 flag、空值、多余位置参数、`--plan` 与 `--tasks` 同时传入、非法 `--review-limit` 或 `--review-scope`、非法任务 ID）、`--dir` 或显式 `--plan` 缺失/不可读/非 UTF-8、显式 `--tasks` 中对应 `.task.json` 缺失。无堆栈泄漏。

### 2.2 计划集合来源（`plan`）

按优先级三选一，绝不硬编码任何任务 ID：

1. **显式 `--tasks=<ID[,ID]>`**：`plan.source = "tasks-arg"`，`plan.state = "known"`（顺序保留、去重）。
2. **显式 `--plan=<file-or-dir>`**：
   - 若为目录，按序查找该目录根下 `README.md`、其次 `PLAN.md`（均不存在则 exit 2）；若为文件，直接读取（拒绝非 UTF-8 或非普通文件，exit 2）。
   - **严格提取规则**：跳过 Markdown 围栏代码块（```` ``` ```` / `~~~`），仅按首次出现顺序提取显式路径模式 `docs/engineering/tasks/<ID>.task.json` 中的 `<ID>`（去重）。**绝不**从散文说明里猜测历史背景任务 ID（如正文提及的既有参考任务）。
   - 若文件内提取到 >=1 个 ID：`plan.state = "known"`、`plan.source = "plan-file"`。若提取到 0 个 ID：不猜，返回 `plan.state = "unknown"`、`plan.reason = "no_task_package_refs_in_plan"`（exit 0，并给诊断提示）。
3. **默认自动发现（未传 `--plan` 且未传 `--tasks`）**：
   - 扫描 `<dir>/docs/engineering/plans/` 一级子目录（`lstatSync`，跳过符号链接并记录 `SYMLINK_SKIPPED`），仅保留其 `README.md`（优先）或 `PLAN.md` 中含 >=1 条显式 `docs/engineering/tasks/<ID>.task.json` 引用的目录作为候选计划。
   - **可证明日期裁决（复用 `project-status` 防静默乱猜原则）**：从候选目录名提取唯一可证明日期（`YYYY-MM-DD` 或 `YYYYMMDD`，须为合法日历日）。
     - 若有 0 个候选：`plan.state = "unknown"`，`reason = "no_active_plan_discovered"`。
     - 若仅 1 个候选：直接采用（即便目录名无日期，`plan.state = "known"`、`source = "auto-plan"`）。
     - 若 >=2 个候选：要求全部候选携带可证明日期且最新日期唯一，则选唯一最新目录；若存在无日期候选或最新日期并列（>=2 目录同日），**绝不静默挑一个**，返回 `plan.state = "unknown"`，`reason = "ambiguous_plan_candidates"`（或 `"undated_plan_candidates"`），并在 `plan.candidates` 中列出所有候选路径供 lead 显式传 `--plan=`。

### 2.3 单任务状态、并行波次与完成度口径

对计划内每个任务 `T`，只读读取 `docs/engineering/tasks/<T>.task.json`、`docs/engineering/tasks/交付-<T>.md`、`docs/engineering/review/审查-*.md` 以及可选 `docs/engineering/evidence/agent-runs.jsonl`：

1. **任务状态枚举（8 态，全部从真实文件推导）**：
   - `unknown`：`<T>.task.json` 缺失/非法 JSON、已有回执 frontmatter 损坏、同日多份 `审查-<T>-*.md` 结论冲突、或 `depends_on_steps` 存在环路 / 指向计划外未决任务。绝不静默降级为 `pending` 或 `completed`。
   - `completed`（计入已完成）：满足以下任一**明确 lead 采纳证据**，且无更新的反向结论：
     - (a) 存在直接绑定该任务的 lead 审查单 `审查-<T>[-YYYY-MM-DD].md`，且最新有效 `status` 为 `ACCEPTED` 或 `ACCEPTED_WITH_LIMITATION`（若为 builder/auditor 任务须同时存在对应交付回执，缺回执时标 `unknown` 防幽灵通过）；
     - (b) **整批/成对审计覆盖传播**：`T` 是 `builder`/`ops` 任务且已有非拒收交付回执（`READY_FOR_REVIEW` / `DONE` / `DONE_WITH_UNVERIFIED`），且计划内存在 `auditor`/`reviewer` 任务 `A` 的 `depends_on_steps` 显式包含 `T.id`，且 `A` 已被 lead 采纳为 `ACCEPTED` / `ACCEPTED_WITH_LIMITATION`（记 `completionBasis: "covering_audit_adopted"`, `coveredBy: A.id`）；
     - (c) **成对审计反向对齐**：`T` 是 `auditor`/`reviewer` 任务且已交付有效审计回执（`status: AUDITED` 且 `## Review conclusion` 为合法结论），其 `depends_on_steps` 非空，且其中**每一个**被审任务都已有直接 lead 采纳审查单 `审查-<B>[-YYYY-MM-DD].md`（`ACCEPTED` / `ACCEPTED_WITH_LIMITATION`）（记 `completionBasis: "targets_lead_reviewed"`，兼容既有 `审查-<builderId>-<date>.md` 命名惯例）。
   - `changes_requested`：最新有效 lead 审查单为 `CHANGES_REQUESTED`（直接或通过覆盖审计 `A` 传播），或审计任务已交付 `## Review conclusion` 为 `CHANGES_REQUESTED` 且尚无更新的 lead 审查单覆盖。
   - `blocked`：最新有效 lead 审查单或覆盖/自身审计回执结论为 `BLOCKED`。
   - `in_review`（已交付待审/待采纳）：存在有效交付回执（`READY_FOR_REVIEW` / `DONE` / `DONE_WITH_UNVERIFIED` / `AUDITED`），尚未获 lead `ACCEPTED`/`ACCEPTED_WITH_LIMITATION` 采纳且非 `CHANGES_REQUESTED`/`BLOCKED`。若为审计回执（`AUDITED`），透出解析到的 `auditConclusion` 与 `awaitingLeadAdoption: true`。
   - `in_progress`：尚无回执，但只读 `docs/engineering/evidence/agent-runs.jsonl` 中存在该 `taskId` 的未结束打开尝试（`queued`/`started` 且无对应 `ended`）。注：DSH 子代理不写 `agent-runs.jsonl`，因此不猜测未落盘的运行态。
   - `ready`：尚无回执、无未结束 `agent-runs.jsonl` 尝试、无阻塞结论，且其 `depends_on_steps` 全部满足**交接就绪条件**：
     - 上游为 `builder`/`ops` 时：`completed` 或 `in_review`（已交付有效回执且未被拒收，支持 Wave 1 交付后即派 Wave 2 接线、或 builder 交付后即派成对/整批审计；若上游仅 `in_review` 尚未 lead 采纳，本项标 `upstreamAwaitingAdoption: true`）；
     - 上游为 `auditor`/`reviewer` 时：须为 `completed`（已 lead 采纳）；
     - 上游在计划外时：仅当仓库内可查到该任务直接 lead 采纳审查单或有效非拒收回执时满足，否则标 `unknown`（`reason: "external_dependency_unresolved"`）。
   - `pending`：尚无回执，且至少一个 `depends_on_steps` 尚未满足（未报错/未成环）。
2. **并行波次与当前/下一项表示**：
   - 按 `depends_on_steps`（计划内子图）计算拓扑层级 `wave`（无计划内前置为 `1`，其余为 `max(dep.wave) + 1`，成环或缺失任务包为 `null`），并输出汇总数组 `waves: [{ wave, taskIds, parallel, completedCount, totalCount }]`。
   - **`current`（数组，原生支持并行）**：当前处于活跃/待处理前沿的任务，顺序为 `changes_requested` → `blocked` → `in_progress` → `in_review`（同态内 `auditor`/`reviewer` 优先、再按计划顺序）。每项携带 `id`、`title`、`role`、`status`、`wave`、`receiptPath`、`receiptStatus`、`auditConclusion`、`reviewPath`、`reviewStatus`、`reason`。
   - **`next`（数组，原生支持并行）**：所有处于 `ready` 状态的任务（按 `wave` 升序、计划顺序排列），同时在 `summary` 或顶层注明 `nextParallel: next.length > 1`。
   - **`upcoming`（数组）**：当 `next` 为空且仍有 `pending` 任务时，列出最小 `wave` 的 `pending` 任务及其 `waitingOn: string[]`（绝不谎称其 `ready`）；否则为空数组 `[]`。
3. **完成进度计数（`summary`）**：
   - `plannedCount` / `completedCount`（当 `plan.state !== "known"` 时均为 `null`，绝不造 `0/0`），加各状态计数（`inReviewCount`、`inProgressCount`、`readyCount`、`pendingCount`、`changesRequestedCount`、`blockedCount`、`unknownCount`）与 `completionRate` Fact（`known` / `partial` / `unknown`：存在 `unknown` 任务时 `state: "partial"`；`plannedCount === null || plannedCount === 0` 时 `state: "unknown", value: null`）。

### 2.4 最近审核单与审核通过率口径（`reviews`）

1. **权威审核单集合**：扫描 `<dir>/docs/engineering/review/` 根下所有 `审查-*.md` 普通文件（`lstatSync`，跳过符号链接记 `SYMLINK_SKIPPED`；非 `审查-*.md` 的决策/复盘/阶段收口文件不混入审核单分母）。缺 `docs/engineering/review/` 目录不报错，记 `passRate.state = "unknown", reason = "review_dir_missing"`。
2. **单份审核单解析**：
   - `subjectId`：文件名去掉前缀 `审查-`、后缀 `.md` 以及可选末尾 `-YYYY-MM-DD`。
   - `date` / `dateSource`：仅接受可证明 `YYYY-MM-DD`（优先 frontmatter `last_verified`，其次文件名单一日历日期；**绝不用 `fs.stat().mtime`**）。
   - `verdict`：仅从可解析 frontmatter `status` 严格映射：`ACCEPTED`、`ACCEPTED_WITH_LIMITATION`、`CHANGES_REQUESTED`、`BLOCKED`；`SUPERSEDED`/`DRAFT`/`READY_FOR_REVIEW`/`TRIAL_NON_INDEPENDENT_REVIEW` 等归入 `excluded`；无 frontmatter 或 frontmatter 损坏归入 `unknown`（`reason: "frontmatter_missing" | "frontmatter_invalid"`，**绝不从正文散文硬猜结论**）。
3. **最近审核单排序（`reviews.recent`）**：按 `date` 降序（无日期排在有日期之后），同日按 POSIX 相对路径升序（确定性可复现，明确注记 `sameDateOrderNote`）；截断至 `--review-limit`（默认 `5`）。
4. **未采纳独立审计回执（`reviews.unadoptedAuditReceipts`）**：列出当前范围内已存在 `交付-<ID>.md`（`status: AUDITED`）但尚无对应 lead `审查-*.md` 采纳记录的审计回执，避免 lead 漏看刚交回的审计回执；**不混入** `reviews.passRate` 分母（防重复计数）。
5. **审核通过率（`reviews.passRate` Fact）**：
   - `numerator = strictAcceptedCount + acceptedWithLimitationCount`
   - `denominator = numerator + changesRequestedCount + blockedCount`
   - `state`:
     - `denominator === 0` → `state: "unknown"`, `value: null`, `percent: null`, `reason: "no_decided_reviews"`（或 `"review_dir_missing"` / `"plan_unknown"`）；
     - `denominator > 0 && unknownCount === 0` → `state: "known"`, `value = numerator / denominator`, `percent = Math.round(value * 1000) / 10`；
     - `denominator > 0 && unknownCount > 0` → `state: "partial"`, `value = numerator / denominator`, `percent = Math.round(value * 1000) / 10`, `reason: "unparsed_or_missing_frontmatter_reviews_excluded"`（并列出 `unknownCount`、`excludedCount`、`unknownFiles` 样本）。

### 2.5 确定性与只读保证

- **无壁钟时间**：不输出 `new Date()`；`asOf` 仅通过只读 `git --no-optional-locks rev-parse HEAD`（`GIT_OPTIONAL_LOCKS=0`）获取，非 git 目录输出 `"unknown"`。相同仓库目录树两次运行 stdout 必须**逐字节相等**。
- **零写入副作用**：不写任何文件、锁、缓存或 `.git/index`；测试须在正常 / `unknown` / `exit 2` 三类路径下做前后全目录 SHA-256 快照比对。

---

## 3. 签收、执行与独立验收顺序

1. **lead 审签与冻结 setup `S`**：lead 审阅本计划、索引与两份成对任务包/书后，自行 commit 形成冻结 setup 提交 `S`。
2. **实现任务 `PF-CLI-PROGRESS-01`（builder）**：在基于 `S` 的独立工作树/分支上实现 `src/core/progress.ts`、`src/commands/progress.ts`、最小 `src/cli.ts` 注册与 `tests/progress.test.ts`，留存先红后绿日志原件于任务证据目录、跑通定向回归与 OP-008 独占全量 `npm run check`、交 `READY_FOR_REVIEW` 回执与本地提交 `D`。
3. **独立只读审计 `PF-CLI-PROGRESS-01-AUD`（auditor）**：lead 派审前显式绑定 `PF_PROGRESS_D_OID`、`PF_PROGRESS_D_TREE`、`PF_PROGRESS_S_OID`、`PF_PROGRESS_WORKTREE` 与 `PF_PROGRESS_AUD_SETUP_OID`，独立只读复跑 C1–C6 并出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。
4. **收口**：审计通过后由 lead 裁决合入 `main`、运行 `gate`、生成 ignored `review` pack 并按授权推送；此后 lead 即可通过 `node src/cli.ts progress --json` 驱动 `dsh-genui` 面板刷新。
