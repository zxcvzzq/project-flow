# PF 任务面板 V2 设计与接口合同（`@local/dsh-pf-route-config` + `flow progress` + `flow task active`）

- 文档状态：**正式待审定稿（现存于 `.scratch/next-phase-20261224/planner/final-panel-v2/PANEL-V2-DESIGN.md`，待 lead 审签迁入 `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md` 并冻结 setup 提交 `S`）**
- 起草席：`agy neon xhigh`（planner，依据负责人 2026-12-23 会话指示担任，不冒充 Astra，不替代 lead 审签、独立审计或 gate）。
- 观察基线：`main` = `a779647123f40052b034c78adc4ef287ac2bbb3b`（`HEAD^{tree}` = `9898c40fc6dfb06592eda50844a87dc7029a9332`；scheduler MVP-1 审计同期独立进行，本设计零改动任何 `scheduler*` 文件或旧任务证据）。
- 成对正式任务（单 builder + 独立只读 auditor，因数据 → 投影 → UI 强耦合不作无谓拆包）：
  - `docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json`（builder）
  - `docs/engineering/tasks/PF-TASK-PANEL-V2-01-AUD.task.json`（独立只读 auditor）

---

## 1. 负责人 8 条诉求逐条映射、源码根因与定案决策

| # | 负责人原话 | 源码核实根因 | V2 定案决策 |
|---|---|---|---|
| 1 | 进度得在路由配置前面，默认显示进度 | `client.js:599` 默认 `useState('routing')`；Tab 渲染顺序为 `routing` 在前、`progress` 在后；挂载时仅 `loadState()` | Tab 顺序改为 **「进度」在前、「路由配置」在后**，`activeTab` 默认 `'progress'`；挂载时独立并行异步触发 `loadProgress('plan')` 与 `loadState()`（绝不串行阻塞，进度 503/504/超时绝不阻塞路由 Tab，零轮询定时器） |
| 2 | 进度只针对当前阶段的任务书，开启新阶段后旧的未采纳审计回执和审核单就不要显示了 | `client.js:602`、`index.js:126`、`progress-service.js:516` 均默认 `reviewScope='all'`，把历史 82 份审核单与 57 份旧阶段未采纳回执全部混入当前阶段视图 | 面板前端 `client.js` **默认且唯一使用当前阶段 `reviewScope='plan'`**，彻底删除审核范围下拉中的「全部历史」选项及任何可切换到 `all` 的前端入口，永远只请求 `/progress?reviewScope=plan&reviewLimit=5`，不再呈现历史 82 份审核单/57 份旧回执；Host 端点与 `progress-service.js` 缺省 `plan`；CLI `flow progress` 保留 `--review-scope=all\|plan` 维持既有 CLI 兼容；`plan.state === 'unknown'` 时诚实显示未知与候选列表，绝不回退全历史 |
| 3 | 这些未采纳的回执明明有很多 ACCEPTED 的，显示有 bug | `src/core/progress.ts:1322-1325` 存在两处真实缺陷：① 仅判断 `acceptedVerdict(review)`，导致已被 lead 写正式 `审查-<AUD>-*.md` 裁决为 `CHANGES_REQUESTED`/`BLOCKED` 的审计回执永远残留；② 仅按 `review.subjectId === taskId` 精确匹配，忽略了正文明确引用 `交付-<AUD>.md`/`<AUD>` 的已裁决审核/决策单，且未对齐同文件第 1138 行的 `targets_lead_reviewed` 反向覆盖规则 | 引入 **三条严格可核实采纳关联规则（A/B/C）**：仅当存在正式已裁决（`ACCEPTED`/`ACCEPTED_WITH_LIMITATION`/`CHANGES_REQUESTED`/`BLOCKED`，排除 `DRAFT`/`SUPERSEDED`/`TRIAL_*`）的直接审核单（A）、正文显式引用该审计回执或完整任务 ID 的已裁决审核/决策单（B）、或 `depends_on_steps` 全部目标已被 lead 接受的反向对齐（C）时才视为已采纳；**严禁仅凭审计回执自身 `ACCEPTED` 隐藏未采纳项** |
| 4 | 最近审核单和未采纳回执显示最近五条就行，要包括时间、任务的具体内容（就像下一项任务里一样） | `reviews.recent` 仅含 `{subjectId, fileName, date, verdict, status, inPlanScope}`，缺任务标题/内容与角色；`unadoptedAuditReceipts` 既未按 `reviewLimit=5` 截断，也无 `date`、`title`/`displayTitle`、`role`，且按字母而非时间倒序 | 两个列表均按 `reviewLimit`（默认 **5**）截断，并增补 `reviews.unadoptedTotalCount` 防静默截断；两类条目均增补 `date`、`dateSource`、`title`、`displayTitle`、`role`（`recent` 另含 `taskStatus`）；统一按**可证明日期倒序 → 同日标识升序 → 无日期置后**排序（绝不用 `mtime`）；UI 用与「当前/下一项任务」一致的卡片行展示时间、任务 ID、语义状态与具体任务内容 |
| 5 | 下一项任务里 `（src[path] & scheduler-router.ts）` 这种东西是啥 | `dsh-pf-route-config/src/progress-service.js:154-160` 的 `redactAbsolutePaths` 使用无前边界锚定的 `/(?:\/[A-Za-z0-9._-]+)+/g`，把任务标题里相对路径 `src/core/scheduler.ts` 的 `/core/scheduler.ts` 替换成了 `[path]`，产生 `src[path]` 乱码，且把内部源码路径括号暴露在用户视图 | 双层根治：① 修复 `redactAbsolutePaths` 前边界，仅脱敏真实绝对路径（行首/空白/括号/引号/冒号/等号后的 `/...` 及 Windows 盘符路径），不再误伤相对路径；② 新增纯函数 `formatDisplayTitle(rawTitle, taskId)`，在保留 `title` 原字段兼容性的同时，生成剥离内部源码路径括号（含 `src/`、`tests/`、`.ts`/`.js` 等技术实现尾巴）的清爽 `displayTitle`，全视图统一展示 `displayTitle` |
| 6 | 现在分明在跑但是当前任务为空，可能初次开始任务时也得更新一下 | 两重根因：① `src/commands/progress.ts:563` 仅读仓内 `docs/engineering/evidence/agent-runs.jsonl`，漏读 PF-EFF-04 写往 `$FLOW_HOME/runner-ledger/projects/<key>/...` 的外部派单账本；② DSH `subagent` 手工派单按 `AGENTS.md` 禁止伪造 `agent-runs.jsonl` 行，导致在跑期间无任何可信“已开工”信号 | 建立**三源只读观测 + 显式开工登记**机制（绝不伪造 `agent-runs.jsonl`，绝不猜测未跟踪文件，不改 `scheduler*` 源码）：① `flow progress` 合并只读仓内与 PF-EFF-04 外部 `agent-runs.jsonl`；② 新增 `$FLOW_HOME/active-runs/<projectKey>.jsonl` 及显式 CLI `flow task active <start\|stop\|list>`，lead 派 DSH subagent 开工/结束时一行登记（零污染 git 工作树，含 TTL 过期自动降级与收到回执自动结束）；③ 可选只读接入 `--sched-state-dir` / `PF_PROGRESS_SCHED_STATE_DIR` 读取调度器 `claims/*.claim.json` |
| 7 | 这个 panel 现在布局和字号、间距、颜色太乱且不统一，出一套统一设计规范重新写 css | 现有 `CSS_TEXT` 存在 4 种杂乱字号、7 种随意间距、3 列 KPI 卡片不等高、所有状态徽标同色灰、未采纳区套粗红框、硬编码色值散落 25+ 处 | 制定统一 **PF Task Panel Design System v2**（`.pf-rc-root` 集中定义颜色/语义态/4 级字号/4px 间距网格/圆角/阴影/焦点与交互 tokens，兼容 DSH 深浅色 `--dsw-*` 回退），全面重写 `CSS_TEXT`：双列等高 KPI + 紧凑状态药丸条 + 统一任务/审核卡片行解剖，同步美化「路由配置」Tab 但**零改动路由保存/撤回语义** |
| 8 | 标题就叫“PF 任务面板”吧，别叫“PF 模型路由与进度”了 | `client.js`、`locale/{zh,en}.json`、`README.md`、`docs/DETAIL.md`、`bundle.test.mjs` 均写旧标题「PF 模型路由与进度」/「PF Routing & Progress」 | 全部用户可见标题统一更新为 **「PF 任务面板」**（en：**`PF Task Panel`**）；保留插件 ID `pf-route-config`、包名 `@local/dsh-pf-route-config`、槽位 `conversation.input.dock` 与 HTTP 前缀 `/pf-route-config` 零变化以保持安装与路由兼容 |

---

## 2. 阶段切换与范围规则（对应诉求 #2）

1. **当前阶段唯一事实源**：沿用 `flow progress` 的既有发现顺序（`--tasks` > `--plan` > `auto-plan` 自动在 `docs/engineering/plans/<dir>/{README.md,PLAN.md}` 中按唯一可证明最新日期选中当前阶段计划文件，并经 `extractTaskRefsFromPlanText` 提取 fenced code 外的 `docs/engineering/tasks/<ID>.task.json` 作为 `plan.taskIds`）。**严禁硬编码任何阶段目录名或任务 ID**。
2. **开启新阶段自动切清**：当 lead 在 `docs/engineering/plans/<新日期目录>/README.md`（或更新当前最新目录 `README.md`）列出新阶段任务包引用时，`auto-plan` 自动将 `plan.taskIds` 切换为新阶段集合；面板默认请求 `reviewScope=plan&reviewLimit=5`，所有 `inPlanScope === false` 的旧阶段审核单、旧未采纳审计回执与旧通过率立即清出默认视图。
3. **无计划 / 计划模糊的诚实降级**：当 `plan.state === 'unknown'`（如 `no_active_plan_discovered`、`undated_plan_candidates`、`ambiguous_plan_candidates`）且 `reviewScope === 'plan'` 时：
   - `reviews.scoped = false`、`reviews.recent = []`、`reviews.unadoptedAuditReceipts = []`、`reviews.unadoptedTotalCount = 0`、`reviews.passRate.state = 'unknown'`（`reason = 'plan_unknown'`）；
   - UI 明确展示「当前阶段未知」+ `plan.reason` + `plan.candidates[]`，**绝不静默回退到展示全历史 82 份旧审核单**。
4. **范围默认值与前端强约束边界**：
   - `flow progress` CLI 保留 `--review-scope=all|plan`（默认保持 `all`，不破坏既有 CLI 测试与历史脚本）；
   - `dsh-pf-route-config/index.js` 与 `dsh-pf-route-config/src/progress-service.js` 缺省 `reviewScope` 均改为 `'plan'`（Host 端点仍可接收显式 `plan`/`all` 参数用于后端协议兼容，但面板永不发 `all`）；
   - **`dsh-pf-route-config/client.js` 唯一固定使用 `reviewScope='plan'`**：彻底移除审核范围下拉框、移除 `scopeAll` /「全部历史」/「All reviews」文案与 `handleScopeChange` 切换路径，永远固定请求 `/progress?reviewScope=plan&reviewLimit=5`，绝不在面板 UI 中暴露切换回历史 82 份审核单/57 份旧回执的任何入口（由 `bundle.test.mjs` 静态测试强制锁死）。

---

## 3. 审计回执“未采纳”判定与 5 条丰富展示契约（对应诉求 #3、#4、#5）

### 3.1 严格可核实的 lead 采纳判定（`src/core/progress.ts`，零伪造）

输入层（`src/commands/progress.ts`）除加载全部 `审查-*.md`（供 `reviews.recent` 与 `passRate` 使用，**不改变 `passRate` 口径**）外，同时只读扫描 `docs/engineering/review/` 根目录其他普通 `.md` 决策文档（跳过符号链接与非正决定状态，作为 `decisionDocs: ProgressReviewFile[]` 传入纯核，仅用于 Rule B/C 采纳证据核验）。

对任一 `status === 'AUDITED'` 且有合法 `auditConclusion` 的审计回执 `交付-<taskId>.md`（可证明日期记为 `receiptDate`），判定 **已由 lead 裁决/采纳（不进入 `unadoptedAuditReceipts`）** 当且仅当满足下列三规则之一（涉及文档均须具备合法 YAML frontmatter 且 `status ∈ {ACCEPTED, ACCEPTED_WITH_LIMITATION, CHANGES_REQUESTED, BLOCKED}`；`DRAFT`、`SUPERSEDED`、`TRIAL_NON_INDEPENDENT_REVIEW`、无 frontmatter 文档一律无效）：

- **Rule A（直接裁决匹配）**：存在 `审查-*.md` 满足 `review.subjectId === taskId` 且 `review.verdict ∈ {accepted, accepted_with_limitation, changes_requested, blocked}`，且若 `review.date` 与 `receiptDate` 均非空则 `review.date >= receiptDate`。（修复此前只判 `acceptedVerdict` 导致已出 `CHANGES_REQUESTED`/`BLOCKED` 正式审查单的审计回执永久滞留的 bug。）
- **Rule B（正文显式引用匹配）**：存在任意已裁决的 `docs/engineering/review/*.md`（含 `审查-<实现任务>-*.md` 或 `*-DECISION-*.md`），其 Markdown 正文（剥离 fenced code blocks 后）显式包含 `交付-${taskId}.md` 或完整边界词元 `(?<![A-Za-z0-9_-])${taskId}(?![A-Za-z0-9_-])`，且若双方均有可证明日期则 `doc.date >= receiptDate`。
- **Rule C（被审目标全采纳反向对齐）**：`<taskId>.task.json` 存在且合法、`role ∈ {'auditor', 'reviewer'}`、`depends_on_steps` 非空、`auditConclusion ∈ {'ACCEPTED', 'ACCEPTED_WITH_LIMITATION'}`，且 `depends_on_steps` 中**每一个**目标 `dep` 均存在 `status ∈ {'ACCEPTED', 'ACCEPTED_WITH_LIMITATION'}` 的直接 `审查-<dep>-*.md` 或 `<dep>-DECISION-*.md`（若双方均有日期则 `doc.date >= receiptDate`）。

> **诚实红线**：若某份审计回执 `auditConclusion` 为 `ACCEPTED` 或 `ACCEPTED_WITH_LIMITATION`，但 Rules A/B/C **全部不成立**（没有任何 lead 正式裁决文档提及该审计或采纳其覆盖目标），则该回执**必须继续留在 `unadoptedAuditReceipts`**（`awaitingLeadAdoption: true`），绝不凭审计单方 `ACCEPTED` 伪造 lead 采纳！

### 3.2 `formatDisplayTitle` 与修复后的路径脱敏（对应诉求 #5）

1. **纯函数 `formatDisplayTitle(rawTitle: string, taskId: string): string`**（导出自 `src/core/progress.ts`，同时在 `progress-service.js` 作为兜底一致实现）：
   - 仅移除末尾（或括号内）包含源码实现路径/文件名特征（`(?:^|[\s（(,&])(?:src|tests|dsh-pf-route-config|scripts|plugin|docs)\/` 或 `\.(?:ts|tsx|js|mjs|cjs|json|md|css)\b` 或 `@local\/`）的括号段 `（...）` / `(...)`；不误删不含代码路径的业务说明括号（如 `（只读审计）`、`（含回归）`）；
   - 去除重复前缀（如 `<taskId> · ` 或 `Task Brief - <taskId>`），合并连续空白，限长 **100** 字符（超出截断加 `…`）；若清洗后为空则回退原 `rawTitle.trim() || taskId`。
   - 示例：
     - `离线调度器纯状态机、写集静态互斥与 12 类反馈路由核心（src/core/scheduler.ts & scheduler-router.ts）` → `离线调度器纯状态机、写集静态互斥与 12 类反馈路由核心`
     - `离线调度器 CLI 装配与离线端到端闭环（src/commands/scheduler.ts & src/cli.ts 单写者集成）` → `离线调度器 CLI 装配与离线端到端闭环`
2. **修复 `dsh-pf-route-config/src/progress-service.js` 的 `redactAbsolutePaths`**：
   - 将原无边界正则 `/(?:\/[A-Za-z0-9._-]+)+/g` 替换为仅匹配**绝对路径起点**的：
     ```js
     function redactAbsolutePaths(value) {
       const text = typeof value === 'string' ? value : String(value ?? '');
       return text
         .replace(/(^|[\s(\uFF08[\{"'`:：=,])((?:\/[A-Za-z0-9._-]+)+)/g, '$1[path]')
         .replace(/[A-Za-z]:\\[^\s"'<>|]+/g, '[path]');
     }
     ```
   - 效果：`/Users/secret/project/file.ts`、`Title /Users/secret/file`、`（/Applications/DSH NEXT.app/...）`、`C:\Users\secret\a.ts` 全部继续脱敏为 `[path]`；而 `src/core/scheduler.ts` 与 `dsh-pf-route-config/client.js` **绝不再被篡改为 `src[path]`**！

### 3.3 增补数据结构与排序/截断契约（`schemaVersion: 1` 向后兼容增补）

所有字段均为 additive 增补，不删除、不改名既有字段：

- **`ProgressTaskProjection`**（`tasks[]` / `current[]` / `next[]` / `upcoming[]`）：
  - 既有字段全部保留；
  - 新增：`displayTitle: string`、`activeRunSource: 'agent_runs' | 'active_marker' | 'sched_claim' | null`、`activeRunStartedAt: string | null`、`activeRunSessionRef: string | null`。
- **`ProgressReviewRecord`**（`reviews.recent[]`，截断至 `reviewLimit`，默认 5）：
  - 既有字段全部保留；
  - 新增：`title: string | null`（优先取 `docs/engineering/tasks/<subjectId>.task.json` 的 `title`，缺失则取该审查单 frontmatter `title` 剥离 `审查[- ·]+<subjectId>...` 前缀，否则 `null`）、`displayTitle: string`、`role: string | null`、`taskStatus: ProgressTaskStatus | null`。
- **`ProgressUnadoptedAuditReceipt`**（`reviews.unadoptedAuditReceipts[]`，截断至 `reviewLimit`，默认 5）：
  - 既有字段全部保留（`taskId`、`receiptPath`、`auditConclusion`、`awaitingLeadAdoption: true`）；
  - 新增：`date: string | null`（来自回执 frontmatter `last_verified` 经 `parseProvableVersionDate`，绝不用 `mtime`）、`dateSource: 'frontmatter' | 'file-name' | null`、`title: string | null`（优先 `<taskId>.task.json` `title`，次选回执 frontmatter `title`，否则 `null`）、`displayTitle: string`、`role: string | null`、`inPlanScope: boolean`；
  - 排序规则：与 `reviews.recent` 一致——`date` 降序 → 同日 `taskId` 升序 → 无日期置后按 `taskId` 升序；
  - `reviews` 对象新增：`unadoptedTotalCount: number`（截断前总数，UI 显示「最近 5 条 / 共 N 条」）、`unadoptedOrderNote: string`。

---

## 4. 可信的“开工 / 正在跑”信号机制（对应诉求 #6）

### 4.1 架构原则（红线零妥协）

1. **`flow progress` 严格保持只读**：绝不写盘、绝不猜“无回执 = 正在跑”、绝不靠未跟踪文件猜测；无 `--now` 时继续保持重复运行字节完全一致。
2. **绝不伪造 `agent-runs.jsonl`**：DSH `subagent` / 人工派单不写 `agent-runs.jsonl`（严格遵守 `AGENTS.md`）。
3. **零改动 scheduler MVP-1**：本批不修改任何 `src/core/scheduler*.ts` 或 `src/commands/scheduler*.ts`。

### 4.2 三源只读观测聚合（按可信优先级合并）

| 优先级 | 来源 (`activeRunSource`) | 写入者与时机 | 持久化位置（零污染 git） | 失效 / 降级与防伪造机制 |
|---|---|---|---|---|
| 1 | `'agent_runs'` | 既有 `flow run` 在 spawn 前写 `phase: 'started'`、结束后写 `phase: 'ended'` | 仓内 `docs/engineering/evidence/agent-runs.jsonl` **与** PF-EFF-04 外部 `$FLOW_HOME/runner-ledger/projects/<projectKey>/docs/engineering/evidence/agent-runs.jsonl`（修复此前漏读外部账本的缺陷） | 收到 `ended` 行或任务已交付回执/审查单自动退出 `in_progress` |
| 2 | `'active_marker'` | **新 CLI `flow task active start / stop`**（lead 派发 DSH subagent 开工与收口时显式调用） | `$FLOW_HOME/active-runs/<projectKey>.jsonl`（append-only JSONL，经 `withLock` + 原子写盘，绝不写进 git 工作树） | ① `start` 校验 `<ID>.task.json` 必须存在，强制非空 `--session=<ref>` 与 `ttlMinutes`（默认 120、上限 480）；② 收到回执或审查单自动退出 `in_progress`（即使忘记 `stop` 也不卡死）；③ 当显式 `--now`（Host `progress-service.js` 传入）`>= expiresAt` 时自动降级为 `ready`/`pending` 并输出诊断 `active_run_expired`；④ 明确标注 `activeRunSource: 'active_marker'`，不冒充内核进程存活证明 |
| 3 | `'sched_claim'`（可选） | 既有 `flow sched` 写 `<state-dir>/claims/<taskId>.claim.json` | 仅当显式传入 `--sched-state-dir=<dir>`（或 Host 安全校验过的 `PF_PROGRESS_SCHED_STATE_DIR`）时只读扫描 `claims/*.claim.json` | 校验 JSON schema；`--now >= leaseExpiresAt` 时忽略并输出诊断 `sched_claim_expired`；路径不安全或缺失仅记诊断不阻塞主投影 |

### 4.3 新增模块与 CLI 契约

- **`src/core/active-runs.ts`（新增纯核 + 独立存储）**：
  - 导出：`ACTIVE_RUNS_SCHEMA_VERSION = 1`、`ACTIVE_RUNS_DIRNAME = 'active-runs'`、`DEFAULT_ACTIVE_TTL_MINUTES = 120`、`MAX_ACTIVE_TTL_MINUTES = 480`、`ActiveRunRecord`、`ActiveRunEntry`、`ActiveRunProjection`、`ActiveRunsError`、`activeRunsLedgerPath(projectDir, options?)`、`parseActiveRunsLedgerText(text, observedAt?)`、`recordActiveRunStart(input)`、`recordActiveRunStop(input)`、`readActiveRuns(projectDir, options?)`。
  - 每条 JSONL 事件形状：
    - start: `{ schemaVersion: 1, kind: 'start', runId, taskId, role, runner: 'dsh-subagent' | 'manual' | 'external', sessionRef, startedAt, expiresAt, pid: number | null, note?: string }`
    - stop: `{ schemaVersion: 1, kind: 'stop', runId, taskId, stoppedAt, reason: 'delivered' | 'aborted' | 'superseded' | 'failed', note?: string }`
- **`src/commands/active-runs.ts`（新增命令层）**，在 `src/cli.ts` `runTaskCommand` 最小接入 `case 'active': return runTaskActive(rest);`：
  - `flow task active start --task=<ID> --role=<builder|auditor|reviewer|ops> --runner=<dsh-subagent|manual|external> --session=<ref> [--ttl-minutes=<1..480>] [--pid=<n>] [--note=<text>] [--now=<iso>] [--dir=<dir>] [--force] [--json]`
  - `flow task active stop --task=<ID> [--run-id=<id>] [--reason=<delivered|aborted|superseded|failed>] [--now=<iso>] [--dir=<dir>] [--json]`
  - `flow task active list [--dir=<dir>] [--now=<iso>] [--json]`（严格只读）
  - 退出码：`0` 成功 / `1` 冲突（如未传 `--force` 重复 start 或无活跃运行可 stop）/ `2` 错参、缺失任务包、非法 `FLOW_HOME`（`--json` 单行 stdout、空 stderr、无堆栈）。
- **`flow progress` 新增可选只读标志**：
  - `--now=<ISO-8601>`：显式观测时间用于判定 `active_marker`/`sched_claim` 是否过期；**省略时保持 `observedAt = null` 零壁钟、100% 字节确定性**；
  - `--sched-state-dir=<dir>`：可选显式调度器状态目录（只读扫描 `claims/*.claim.json`）。
- **Host `dsh-pf-route-config/src/progress-service.js` 接线**：
  - `buildChildEnv()` **保持严格封闭的 7 键白名单**（`ELECTRON_RUN_AS_NODE: '1'`、`GIT_OPTIONAL_LOCKS: '0'`、`GIT_TERMINAL_PROMPT: '0'`、`PATH`、`HOME`、`LANG`、`LC_ALL`），绝不扩大宿主环境变量透传；`HOME` 已在白名单内，故 `$HOME/.project-flow/active-runs/` 与 `$HOME/.project-flow/runner-ledger/` 天然可被子进程只读读取；
  - 调用 `flow progress` 时自动附加 `--now=${new Date(now()).toISOString()}`；若配置了 `PF_PROGRESS_SCHED_STATE_DIR` 且经与 `projectDir` 同级的 `inspectOptionalDir` 安全校验通过，则附加 `--sched-state-dir=<dir>`（不安全时 fail-closed 返回 503 `PROGRESS_SCHED_DIR_UNSAFE`）。

---

## 5. 统一设计规范与 CSS 重写（对应诉求 #7、#8）

> 所有样式集中定义在 `dsh-pf-route-config/client.js` 的 `CSS_TEXT` 中，全部视觉常量收口为 `.pf-rc-root` 上的 `--pf-*` CSS Custom Properties，**禁止在组件规则中散落裸十六进制色值或非 4px 倍数的随意间距**。

### 5.1 Design Tokens（兼容 DSH 浅色/深色主题 `--dsw-*` 变量回退）

| Token 分组 | Token 名称与取值 | 用途 |
|---|---|---|
| **表面色** | `--pf-bg-panel: var(--dsw-specific-menu, var(--dsw-alias-bg-layer-1, #ffffff))`<br>`--pf-bg-surface: var(--dsw-alias-bg-layer-2, rgba(127, 127, 127, 0.06))`<br>`--pf-bg-subtle: var(--dsw-alias-bg-base, rgba(127, 127, 127, 0.03))`<br>`--pf-bg-hover: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12))`<br>`--pf-bg-active: var(--dsw-alias-bg-layer-1, rgba(127, 127, 127, 0.14))` | 面板容器、卡片表面、输入框、悬停、选中态 |
| **边框色** | `--pf-border-subtle: var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.16))`<br>`--pf-border-default: var(--dsw-alias-border-l1, rgba(127, 127, 127, 0.26))`<br>`--pf-border-strong: var(--dsw-alias-border-l2, rgba(127, 127, 127, 0.38))` | 分隔线、卡片边框、控件边框 |
| **文字色** | `--pf-text-primary: var(--dsw-alias-label-primary, inherit)`<br>`--pf-text-secondary: var(--dsw-alias-label-secondary, rgba(127, 127, 127, 0.85))`<br>`--pf-text-muted: var(--dsw-alias-label-tertiary, rgba(127, 127, 127, 0.68))` | 主标题/正文、次级说明、时间/辅助信息 |
| **强调色** | `--pf-accent: var(--dsw-alias-link, #2563eb)`<br>`--pf-accent-soft: rgba(37, 99, 235, 0.12)`<br>`--pf-accent-contrast: #ffffff` | 主按钮、进度条填充、焦点环 |
| **语义态** | **Success**（`completed`/`accepted`/`saved`）：`--pf-tone-success-fg: var(--dsw-alias-state-success-primary, #15803d)` / `--pf-tone-success-bg: rgba(22, 163, 74, 0.12)` / `--pf-tone-success-bd: rgba(22, 163, 74, 0.30)`<br>**Info**（`in_progress`/`in_review`/`accepted_with_limitation`）：`--pf-tone-info-fg: var(--dsw-alias-link, #1d4ed8)` / `--pf-tone-info-bg: rgba(37, 99, 235, 0.11)` / `--pf-tone-info-bd: rgba(37, 99, 235, 0.28)`<br>**Warn**（`changes_requested`/`unadopted`/`partial`/`writeDisabled`）：`--pf-tone-warn-fg: var(--dsw-alias-state-warning-primary, #b45309)` / `--pf-tone-warn-bg: rgba(217, 119, 6, 0.12)` / `--pf-tone-warn-bd: rgba(217, 119, 6, 0.30)`<br>**Danger**（`blocked`/`error`）：`--pf-tone-danger-fg: var(--dsw-alias-state-error-primary, #dc2626)` / `--pf-tone-danger-bg: rgba(220, 38, 38, 0.11)` / `--pf-tone-danger-bd: rgba(220, 38, 38, 0.30)`<br>**Neutral**（`ready`/`pending`/`unknown`/`readonly`）：`--pf-tone-neutral-fg: var(--pf-text-secondary)` / `--pf-tone-neutral-bg: var(--pf-bg-surface)` / `--pf-tone-neutral-bd: var(--pf-border-default)` | 全部状态徽标、提示条、未采纳软警示（取代刺眼大红框） |
| **字号与行高（严格 4 级）** | `--pf-fs-xs: 11px; --pf-lh-xs: 16px;`（时间/徽标/脚注）<br>`--pf-fs-sm: 12px; --pf-lh-sm: 18px;`（正文/Tab/控件/任务标题/分区标题）<br>`--pf-fs-md: 13px; --pf-lh-md: 20px;`（面板主标题「PF 任务面板」）<br>`--pf-fs-kpi: 18px; --pf-lh-kpi: 24px;`（KPI 大数字 + `font-variant-numeric: tabular-nums`） | 消除字号凌乱，确保数字/日期垂直对齐 |
| **间距网格（严格 4px）** | `--pf-sp-1: 4px` / `--pf-sp-2: 8px` / `--pf-sp-3: 12px` / `--pf-sp-4: 16px` | 全部 padding/gap/margin 仅用这 4 档 |
| **圆角 / 阴影 / 交互** | `--pf-radius-sm: 6px` / `--pf-radius-md: 8px` / `--pf-radius-lg: 12px` / `--pf-radius-pill: 999px`<br>`--pf-shadow-panel: var(--dsw-elevation-panel, 0 2px 10px rgba(0, 0, 0, 0.08))`<br>`--pf-ctrl-h: 28px` / `--pf-ctrl-h-xs: 22px` / `--pf-transition: 120ms ease`<br>`:focus-visible { outline: 2px solid var(--pf-accent); outline-offset: 2px; }` / `:disabled { opacity: 0.45; cursor: not-allowed; }` | 统一控件高度、圆角层级与键盘无障碍焦点 |

### 5.2 布局层次与组件规范

1. **标题与折叠头（`.pf-rc-header`）**：
   - 标题固定为 **「PF 任务面板」**（en: **`PF Task Panel`**）；
   - 折叠头摘要优先展示紧凑进度药丸（成功加载且 `plan.state === 'known'` 时：`X/Y`，若有 `in_progress > 0` 则附 `运行中 N` 蓝色药丸），其后柔和展示路由摘要（进度加载失败时绝不覆盖路由摘要、不阻塞路由 Tab）。
2. **分段式 Tab 栏（`.pf-rc-tabs`）**：
   - 顺序固定：**[ 进度（默认 `aria-selected="true"`） | 路由配置 ]**；容器为圆角浅底槽，选中项呈现清晰层次与 `font-weight: 600`。
3. **进度 Tab 视觉节奏（`.pf-rc-prog-body`，`max-height: 360px; overflow-y: auto;`）**：
   - **顶栏工具条**：左置当前阶段只读标识徽标（如 `当前阶段 · 2026-12-24 · 只读`，无范围切换下拉、无「全部历史」入口），右置刷新按钮（`height: 28px`）。
   - **等高双列 KPI 行（`grid-template-columns: repeat(2, minmax(0, 1fr))`）**：
     - 左卡「阶段完成度」：`X/Y`（`18px` tabular）+ 百分比 + `4px` 圆角进度条（`plan` 未知时诚实显示「未知」，无进度条）；
     - 右卡「审核通过率」：`NN% (a/b)` 或「未知」/「部分」语义说明。
   - **紧凑状态分布条（`.pf-rc-status-strip`）**：横向 flex wrap 药丸行，只占 1 行高度，展示 `进行中 / 审核中 / 就绪 / 待前置 / 需修改 / 阻塞 / 未知` 及 `tabular-nums` 计数（非零项带对应语义轻染色，零项保持柔和中性）。
   - **四大统一任务/记录卡片区**（统一 `.pf-task-card` 解剖结构，消除风格割裂）：
     1. **当前任务**（含运行中来源标签 `agent_runs` / `手工开工` / `调度租约` + 开始时间或待采纳警示）；
     2. **下一项任务**（或无就绪项时的「后续待办」）；
     3. **未采纳审计回执（最近 5 条）**（若 `unadoptedTotalCount > unadoptedAuditReceipts.length` 显示 `最近 5 / 共 N 条`；柔和琥珀色左侧 3px 边框取代刺眼全红框；每行显示 `taskId` + 语义结论药丸 + `role` + 右对齐 `date` + 第二行清爽 `displayTitle`）；
     4. **最近审核单（最近 5 条）**（每行显示 `subjectId` + 语义裁决药丸 + `role` + 右对齐 `date` + 第二行清爽 `displayTitle`）。
   - **精简脚注**：计划路径 · 版本短 SHA · 刷新时间 + 只读声明 + 仅非空时渲染诊断列表。
4. **路由配置 Tab**：沿用同一 `--pf-*` Token 体系更新样式，**零改动 `src/service.js`、`src/routing.js` 与预览/确认保存/取消/撤回/内存令牌及 `Escape` 交互语义**。

---

## 6. 精确变更文件矩阵与写集边界

| 文件路径 | 操作 | 职责 |
|---|---|---|
| `src/core/active-runs.ts` | **新增** | `$FLOW_HOME/active-runs/<projectKey>.jsonl` 纯解析/状态投影 + 带锁原子追加 start/stop |
| `src/commands/active-runs.ts` | **新增** | `TASK_ACTIVE_USAGE`、`runTaskActive(argv)`（`flow task active start\|stop\|list`） |
| `src/core/progress.ts` | **修改** | `formatDisplayTitle`、Rules A/B/C 审计采纳核验、`unadoptedAuditReceipts` 排序/5 条截断/富化字段、`reviews.recent` 富化字段、三源 `in_progress` 聚合与可选 `observedAt` TTL 过期降级 |
| `src/commands/progress.ts` | **修改** | 加载辅助已裁决决策文档、任务标题/角色元数据、外部 PF-EFF-04 `agent-runs.jsonl` + `$FLOW_HOME/active-runs/` + 可选 `--sched-state-dir` 与 `--now` |
| `src/cli.ts` | **修改（最小）** | 仅在 `runTaskCommand` 增加 `case 'active': return runTaskActive(rest)` 及对应 `TASK_USAGE`/`USAGE`/错参回退；其余命令零改动 |
| `tests/active-runs.test.ts` | **新增** | >=12 离线测试：`start/stop/list`、重复冲突、`--force`、TTL 过期降级、零污染 git 工作树、与 `flow progress` 联调 |
| `tests/progress.test.ts` | **修改** | 保留既有断言不变，新增 Rules A/B/C 采纳关联（含不伪造单方 ACCEPTED 负例）、`unadoptedAuditReceipts` 5 条倒序+时间+`displayTitle`、`reviews.recent` 富化、`formatDisplayTitle`、三源 `in_progress` 与 `--now` 过期测试 |
| `dsh-pf-route-config/src/progress-service.js` | **修改** | 默认 `reviewScope='plan'`、修复 `redactAbsolutePaths` 前边界、投影 `displayTitle` 与富化审核/未采纳字段、透传 `--now` 与可选安全校验的 `PF_PROGRESS_SCHED_STATE_DIR`、保持封闭 7 键 `buildChildEnv()` 与 `ELECTRON_RUN_AS_NODE='1'` |
| `dsh-pf-route-config/index.js` | **修改（最小）** | 缺省 `reviewScope` 改为 `'plan'`、传入 `PF_PROGRESS_SCHED_STATE_DIR`；7 个路由端点与鉴权零改动 |
| `dsh-pf-route-config/client.js` | **修改** | 标题「PF 任务面板」/「PF Task Panel」、进度 Tab 在前且默认、非阻塞挂载加载、唯一固定 `reviewScope='plan'`（彻底删除「全部历史」下拉及任何切 `all` 入口）、丰富 5 条列表、统一 Design Tokens 与全面重写 `CSS_TEXT`；路由写态零回归 |
| `dsh-pf-route-config/locale/{zh,en}.json` | **修改** | 同步标题为「PF 任务面板」/「PF Task Panel」及描述 |
| `dsh-pf-route-config/README.md` & `docs/DETAIL.md` | **修改** | 同步 V2 标题、默认 Tab、仅当前阶段口径（无全历史入口）、5 条展示与 `flow task active` 说明（对应 `doc_impact.update` / DOC-01） |
| `dsh-pf-route-config/test/{bundle,progress-service,host-progress-endpoint}.test.mjs` | **修改** | 更新并强化静态守卫（断言 `client.js` 不存在「全部历史」/ `All reviews` / `scopeAll` / `reviewScope=all` 入口且固定请求 `reviewScope=plan&reviewLimit=5`）、脱敏回归、默认 `plan`、富化字段、Design Tokens/Tab 顺序/无裸红框/无定时器断言 |
| `src/core/scheduler*.ts`, `src/commands/scheduler*.ts`, `tests/scheduler-*.test.ts` | **严禁修改** | scheduler MVP-1 已冻结，绝对零触碰 |
| `dsh-pf-route-config/src/{service,routing}.js`, `package.json`, `cordis.patch.yml`, `test/{routing,service}.test.mjs` | **严禁修改** | 路由保存安全护栏与零依赖边界原样保留 |

---

## 7. 风险、停止点与诚实限制边界

1. **停止点**：
   - 若实施中发现需改动 `scheduler*.ts`、`dsh-pf-route-config/src/{service,routing}.js`、`src/core/agent-runs.ts` 或 `package.json`，立即停报 lead，严禁扩权；
   - 若发现既有 `tests/progress.test.ts`、`tests/cli.test.ts`、`tests/json-contract.test.ts` 或 `tests/cli-automation-wiring.test.ts` 契约被破坏，先停修兼容，不得删弱既有测试。
2. **诚实限制（必须写入 builder 回执与独立审计 limitation）**：
   - 离线自动化测试（Node 单测、静态 CSS/DOM 结构断言、本地临时 git 仓 + 真实 `flow progress --json` 子进程）可证明数据口径、脱敏、状态机与 DOM/CSS 契约；**真实 DSH 0.3.0-rc.3 浏览器重启后的像素级视觉观感、深浅色主题对比度与真实交互点击仍由 lead 在合入后实机验收**，builder 与 auditor 绝不重启真实 DSH；
   - `flow task active start` 的 `active_marker` 是由 lead/操作者显式登记的运行声明，不等同于 OS 进程实时探活；忘记执行 `stop` 时依赖“收到回执自动切换”与“TTL 过期降级（默认 120 分钟）”双重兜底。
3. **不拆分多 builder 说明**：本次 8 条修改贯穿 `flow progress` 核心 → `flow task active` → `progress-service.js` → `client.js` 同一条端到端数据与呈现链，字段与展示强耦合，合并为单一 builder 任务 `PF-TASK-PANEL-V2-01` + 成对独立只读审计 `PF-TASK-PANEL-V2-01-AUD` 效率最高且零接口漂移。
