---
title: Task Brief - PF-TASK-PANEL-V2-01
doc_type: task_brief
status: prepared
owner: builder-task-panel-v2-01
last_verified: 2026-12-24
verified_against: a779647123f40052b034c78adc4ef287ac2bbb3b
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-TASK-PANEL-V2-01/v1
  content_sha256: 4450bc9d3b14d3b4f51d362d95b2aff287c8449bace4fa4dfad8d84421e6440c
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-TASK-PANEL-V2-01 · PF 任务面板升级与统一设计规范重构

## Task facts

- Task ID: `PF-TASK-PANEL-V2-01`（单一全链路 builder，与成对独立只读审计 `PF-TASK-PANEL-V2-01-AUD` 同批审签）
- Role: `builder`（可写，严格限于 allowed_paths 19 类路径）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline H: `main` = `a779647123f40052b034c78adc4ef287ac2bbb3b`（`tree` = `9898c40fc6dfb06592eda50844a87dc7029a9332`）
- **实际施工基线 `${PF_SETUP_OID:?}`（lead 冻结 setup 提交 `S` 完整 40 位 OID）与独立干净工作树 `${PF_WORKTREE:?}` 由 lead 派工时绑定；本任务书不编造 SHA**。
- Contract authority: `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md`

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格按冻结合同在 allowed_paths 内先红后绿实现、落仓全部原始日志与十节 `READY_FOR_REVIEW` 回执；不重启真实 DSH、不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

按 `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md` 一次性落地负责人对「PF 任务面板」的全部 8 条修改：
1. **进度前置且默认选中**：Tab 顺序 `[进度, 路由配置]`，默认 `'progress'`；挂载时独立非阻塞并行加载，进度失败绝不阻塞路由配置 Tab；
2. **仅当前阶段口径（前端永不请求 `all`）**：`client.js` 默认且唯一固定使用 `reviewScope='plan'`，彻底删除审核范围下拉中的「全部历史」选项及任何可切到 `all` 的前端入口，永远只请求 `/progress?reviewScope=plan&reviewLimit=5`（Host 端点与 `progress-service` 缺省 `plan`，CLI 保留 `--review-scope=all|plan` 兼容既有调用）；开启新阶段自动切清旧阶段审核单与旧未采纳回执，无计划时诚实显示未知；
3. **修复未采纳审计回执判定 bug**：以严格可核实 Rules A/B/C（直接已裁决审核单、已裁决审核/决策单正文显式引用、覆盖目标全采纳反向对齐）消除误报，严禁仅凭审计单方 `ACCEPTED` 伪造采纳；
4. **双列表限最近 5 条 + 时间与具体任务内容**：`reviews.recent` 与 `unadoptedAuditReceipts` 均按可证明日期倒序限 5 条（附 `unadoptedTotalCount`），补齐 `date`、`title`、`displayTitle`、`role`；
5. **根治 `src[path]` 乱码并优化用户可读标题**：修复 `progress-service.js` 的 `redactAbsolutePaths` 前边界仅脱敏绝对路径，并新增纯函数 `formatDisplayTitle` 剥离源码路径尾巴；
6. **建立可信“开工 / 正在跑”信号**：`flow progress` 严格保持只读并聚合三源（仓内 + PF-EFF-04 外部 `agent-runs.jsonl`、新增 `$FLOW_HOME/active-runs/` + `flow task active <start|stop|list>`、可选 `--sched-state-dir`），支持 `--now` TTL 过期降级且零伪造 `agent-runs.jsonl`；
7. **统一 Design Tokens + 全面重写 CSS**：在 `.pf-rc-root` 集中定义 `--pf-*` Tokens（兼容 DSH 深浅色回退、4 级字号+tabular-nums、4px 网格、5 语义色系），重构为等高双列 KPI + 紧凑状态药丸条 + 统一卡片行，路由保存/撤回语义零改动；
8. **标题统一为「PF 任务面板」**（en: `PF Task Panel`），保持插件 ID `pf-route-config` 与路由前缀 `/pf-route-config` 不变。

## Allowed paths

- `src/core/active-runs.ts`（新增：`$FLOW_HOME/active-runs/` 纯解析/投影与锁写存储）
- `src/commands/active-runs.ts`（新增：`flow task active <start|stop|list>` 命令层）
- `src/core/progress.ts`（修改：`formatDisplayTitle`、Rules A/B/C、5 条排序富化、三源活跃运行投影与 `observedAt` TTL 过期）
- `src/commands/progress.ts`（修改：辅助决策文档、任务标题/角色元数据、外部 `agent-runs.jsonl` + `active-runs` + `--sched-state-dir` + `--now`）
- `src/cli.ts`（最小修改：仅在 `runTaskCommand` 注册 `case 'active'`、`TASK_USAGE`/`USAGE` 与错参回退）
- `tests/active-runs.test.ts`（新增：>=12 离线测试）
- `tests/progress.test.ts`（修改：保留既有断言并新增 8 条相关离线测试）
- `dsh-pf-route-config/src/progress-service.js`（修改：默认 `plan`、修复 `redactAbsolutePaths`、富化白名单投影、透传 `--now` 与可选 `PF_PROGRESS_SCHED_STATE_DIR`、守封闭 7 键 `env`）
- `dsh-pf-route-config/index.js`（最小修改：默认 `reviewScope='plan'` 与 `PF_PROGRESS_SCHED_STATE_DIR` 注入）
- `dsh-pf-route-config/client.js`（修改：新标题、Tab 重排与默认进度、唯一固定 `reviewScope='plan'` 并删除「全部历史」下拉及切 `all` 入口、丰富 5 条卡片、统一 Design Tokens 与重写 `CSS_TEXT`）
- `dsh-pf-route-config/locale/zh.json` & `dsh-pf-route-config/locale/en.json`（同步新标题与描述）
- `dsh-pf-route-config/README.md` & `dsh-pf-route-config/docs/DETAIL.md`（同步文档，对应 `doc_impact.update`）
- `dsh-pf-route-config/test/bundle.test.mjs`、`dsh-pf-route-config/test/progress-service.test.mjs`、`dsh-pf-route-config/test/host-progress-endpoint.test.mjs`（更新与强化离线测试）
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01/**`（本任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01.md`（本任务十节回执）

## Forbidden paths

- scheduler 已冻结产物：`src/core/scheduler*.ts`、`src/commands/scheduler*.ts`、`tests/scheduler-*.test.ts`、`docs/engineering/evidence/PF-SCHED-*/**`。
- 插件路由核心与既有配置：`dsh-pf-route-config/src/service.js`、`dsh-pf-route-config/src/routing.js`、`dsh-pf-route-config/package.json`、`dsh-pf-route-config/cordis.patch.yml`、`dsh-pf-route-config/icon.svg`、`dsh-pf-route-config/test/routing.test.mjs`、`dsh-pf-route-config/test/service.test.mjs`。
- 仓库受保护核心与测试：`src/core/{agent-runs,home,lock,atomic,task-package,frontmatter,receipt,project-status}.ts`、`src/commands/{task,run,dispatch,brief,delivery-check,task-preflight}.ts`、`src/tools/**`、`tests/{cli,json-contract,cli-automation-wiring,agent-runs}.test.ts`。
- 其他受保护目录与文件：`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、本对任务包/书与审计产物、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何 `scheduler*` 源码/测试/合同/审计证据。
- 不修改路由保存/预览/撤回/CST 补丁逻辑（`service.js`/`routing.js`），不新增任何 npm 依赖。
- 不伪造 `agent-runs.jsonl`，不凭未跟踪文件猜测正在运行，不凭审计单方 `ACCEPTED` 伪造 lead 采纳，不扩大 `buildChildEnv()` 7 键白名单，不在面板 UI 保留「全部历史」下拉或任何切换到 `reviewScope=all` 的入口。
- 不加定时轮询/浏览器存储，不重启真实 DSH 宿主，不执行真机浏览器点击（留待 lead 合入后验）。

## Frozen technical details & stopping points

1. **采纳关联三规则（`src/core/progress.ts`，详细见 `PANEL-V2-DESIGN.md` §3.1）**：
   - 仅 `status ∈ {ACCEPTED, ACCEPTED_WITH_LIMITATION, CHANGES_REQUESTED, BLOCKED}` 的合法 frontmatter 文档才可作为采纳依据（排除 `DRAFT`/`SUPERSEDED`/`TRIAL_*`）；
   - Rule A：直接 `审查-<taskId>-*.md` 任一已裁决 verdict（修复此前漏掉 `CHANGES_REQUESTED`/`BLOCKED` 的 bug）；
   - Rule B：任意 `docs/engineering/review/*.md` 已裁决文档正文（剥离 fenced code）显式引用 `交付-<taskId>.md` 或完整边界 `<taskId>`；
   - Rule C：`auditor`/`reviewer` 任务 `depends_on_steps` 全部目标均有 lead 接受的 `审查-<dep>-*.md` 或 `<dep>-DECISION-*.md`；
   - 以上日期均须满足 `doc.date >= receiptDate`（双方均有日期时）；三者皆不满足时即使审计结论是 `ACCEPTED` 也必须保留在 `unadoptedAuditReceipts`。
2. **`formatDisplayTitle` 与修复后的 `redactAbsolutePaths`（§3.2）**：
   - `redactAbsolutePaths` 仅脱敏位于行首或 `[\s(\uFF08[\{"'`:：=,]` 后的 `/...` 绝对路径及 Windows 盘符路径，绝不再把 `src/core/scheduler.ts` 变成 `src[path]`；
   - `formatDisplayTitle(rawTitle, taskId)` 剥离含源码路径/扩展名的括号段，保留普通中文说明，保留原 `title` 兼容字段。
3. **三源活跃运行观测与 `flow task active`（§4）**：
   - `$FLOW_HOME/active-runs/<projectKey>.jsonl`（绝不写入 git 工作树）；`flow task active start|stop|list`；
   - `flow progress` 合并仓内与 PF-EFF-04 外部 `agent-runs.jsonl` + `$FLOW_HOME/active-runs/` + 可选 `--sched-state-dir`；省略 `--now` 时零壁钟 100% 字节确定性；传入 `--now` 时过期标记自动降级并报 `active_run_expired`。
4. **Design Tokens & CSS 重写（§5）**：
   - `.pf-rc-root` 集中定义全套 `--pf-*` tokens（表面/边框/文字/强调/5 语义态/4 级字号+`tabular-nums`/4px 间距网格/圆角/阴影/焦点/禁用）；
   - 等高双列 KPI + 紧凑状态药丸条 + 统一卡片行（Task ID + 语义药丸 + Role/Wave + 右对齐日期 + 2 行截断 `displayTitle`），去除刺眼全红未采纳外框；
   - `bundle.test.mjs` 静态/行为锁定新标题、进度 Tab 前置默认、非阻塞挂载、`client.js` 零「全部历史」/`All reviews`/`scopeAll`/`reviewScope=all` 入口且固定请求 `/progress?reviewScope=plan&reviewLimit=5`、`--pf-` token 体系与零定时器/零存储/原 4 文件零 `child_process`。
5. **硬停止点**：若发现必须修改 `scheduler*`、`service.js`、`routing.js`、`agent-runs.ts` 或 `package.json`，立即停报 lead。

## Work items

### C1. 核心进度数据口径升级（`progress.ts` / `commands/progress.ts`）

实现 `formatDisplayTitle`、Rules A/B/C 严格采纳核验、`unadoptedAuditReceipts` 5 条时间倒序+富化字段+`unadoptedTotalCount`、`reviews.recent` 富化字段与 `plan` 阶段切清逻辑。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C1-progress-core-and-adoption.md`

### C2. 三源开工/运行中信号与 `flow task active` CLI

新增 `src/core/active-runs.ts`、`src/commands/active-runs.ts` 并在 `src/cli.ts` 最小注册 `flow task active <start|stop|list>`；在 `flow progress` 接入外部 PF-EFF-04 `agent-runs.jsonl`、`active-runs`、可选 `--sched-state-dir` 与 `--now` TTL 过期降级。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C2-active-runs-and-start-signal.md`

### C3. Host 进度服务与端点升级（`progress-service.js` / `index.js`）

默认 `reviewScope='plan'`、修复 `redactAbsolutePaths` 前边界、投影全部 V2 新增字段、透传 `--now` 与可选安全校验的 `PF_PROGRESS_SCHED_STATE_DIR`，守住封闭 7 键 `buildChildEnv()` 与 7 路由端点零改动。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C3-host-service-and-redaction.md`

### C4. Dock 面板重构、统一 Design Tokens CSS 重写与文档同步

统一标题「PF 任务面板」/「PF Task Panel」，进度 Tab 前置默认并并行非阻塞加载，`client.js` 唯一固定 `reviewScope='plan'` 且彻底移除「全部历史」下拉及任何切 `all` 入口，展示丰富 5 条审核单与未采纳回执，按 §5 全面重写 `CSS_TEXT`，同步 `locale/{zh,en}.json`、`README.md`、`docs/DETAIL.md`（DOC-01），保持路由保存/撤回零回归。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C4-panel-ui-css-and-docs.md`

### C5. 先红后绿、离线测试覆盖、插件全测与 OP-008 独占全量门禁

新增 `tests/active-runs.test.ts`（>=12 test）并强化 `tests/progress.test.ts` 与插件 3 份测试；保留红→绿落仓原件；跑通插件 5 套测试、5 JS `node --check`、定向根仓回归、`typecheck`、`docs:check`，经 lead 授时独占后按 OP-008 跑通完整 `npm run check` 真实 exit 0。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C5-tests-and-full-check.md`

### C6. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅含 19 类允许路径、`git diff --check` 与 4 项机械自检（含 DOC-01）全 exit 0；十节回执如实列真机 DSH UI 留待 lead 验证，仅标 `READY_FOR_REVIEW`，本地分支提交。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01/C6-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `formatDisplayTitle`、Rules A/B/C（不凭单方 ACCEPTED 伪造采纳）、5 条倒序富化 `unadoptedAuditReceipts`/`recent` 与阶段切清全通过 | docs/engineering/evidence/PF-TASK-PANEL-V2-01/C1-progress-core-and-adoption.md |
| C2 | `$FLOW_HOME/active-runs/` + `flow task active start\|stop\|list` 零污染 git；`flow progress` 三源聚合与 `--now` TTL 降级、省略 `--now` 字节确定性全通过 | docs/engineering/evidence/PF-TASK-PANEL-V2-01/C2-active-runs-and-start-signal.md |
| C3 | Host 默认 `plan`、`redactAbsolutePaths` 不伤 `src/core/scheduler.ts` 且仍脱敏 `/Users/...`、封闭 7 键 env 与 7 路由端点零改动全通过 | docs/engineering/evidence/PF-TASK-PANEL-V2-01/C3-host-service-and-redaction.md |
| C4 | 标题「PF 任务面板」全同步、进度 Tab 前置默认且不阻塞路由、UI 彻底移除「全部历史」入口并唯一请求 `reviewScope=plan`、5 条丰富卡片、完整 `--pf-*` Design Tokens 重写 CSS 与 DOC-01 两插件文档全达标 | docs/engineering/evidence/PF-TASK-PANEL-V2-01/C4-panel-ui-css-and-docs.md |
| C5 | 先红后绿落仓、`active-runs.test.ts` >=12 test、插件 5 套全测 + 定向回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 真实 exit 0 | docs/engineering/evidence/PF-TASK-PANEL-V2-01/C5-tests-and-full-check.md |
| C6 | 写集严格仅 19 类允许路径、scheduler 与 routing/service 零改动、机械自检（含 DOC-01）全 0、十节 `READY_FOR_REVIEW` 回执本地提交不碰 main/gate/push | docs/engineering/evidence/PF-TASK-PANEL-V2-01/C6-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 严格限于 allowed_paths 19 类路径；绝不碰 `scheduler*`、`service.js`、`routing.js`、`agent-runs.ts`、`package.json` 或 `docs/engineering/plans/**`。
- Transactions and side effects: `flow progress` 保持严格只读；`flow task active` 仅写 `$FLOW_HOME/active-runs/`（测试用临时 `FLOW_HOME`），绝不脏污 git 工作树，不重启 DSH。
- Idempotency and concurrency: 省略 `--now` 时 `flow progress` 重复执行字节一致；最终 `npm run check` 须等 lead 授时独占并留 pre/mid/post `ps` 采样。
- Rejection paths: 缺 lead 绑定 `${PF_SETUP_OID:?}` / `${PF_WORKTREE:?}` 或发现需改动受保护文件立即停报 lead。
- Red lines: 不伪造 `agent-runs.jsonl`、不凭单方 `ACCEPTED` 隐藏未采纳项、不扩大 `buildChildEnv` 白名单、不加定时器/存储、不重启 DSH、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + `src/core/progress.ts` + 兼容；builder + `dsh-pf-route-config/client.js` + 测试；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-002、L-001、OP-008；拒绝 OP-003、OP-009、OP-012。

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 确保 `flow progress` 与 `flow task active` 在 `--json` 下 stdout 单行纯净、stderr 严格为空。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core/progress.ts --tag=兼容 --limit=6 --json`

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 保证 `unadoptedAuditReceipts` 采纳判定与任务完成度 `targets_lead_reviewed` 同源一致，`formatDisplayTitle` 跨 CLI 与 Host 表现一致。
- Evidence: project ledger L-001；2026-12-24 `lesson suggest --include-kit --role=builder --path=dsh-pf-route-config/client.js --tag=测试 --limit=6 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 等 lead 授时独占后执行最终 `npm run check` 并留 pre/mid/post `ps` 采样原件。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=dsh-pf-route-config/client.js --tag=测试 --limit=6 --json`

### Rejected

- OP-003: git hooks 路径经验；本任务不操作 hooks。
- OP-009: 封存临时锁顺序经验；`active-runs` 复用 `withLock`，不涉封存清单。
- OP-012: 预算 reserve/begin/settle 接线经验；本任务不触碰预算账本。

## Document impact

- Update:
  - `dsh-pf-route-config/README.md`
  - `dsh-pf-route-config/docs/DETAIL.md`
- Note: 同步更新两份插件文档的「PF 任务面板」标题、默认进度 Tab、仅当前阶段口径（无全历史入口）、最近 5 条丰富展示、脱敏口径与 `flow task active` 说明（满足 DOC-01）；设计合同 `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md` 已随 setup S 冻结，不修改根仓 `README.md` 或 `docs/DESIGN.md`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 `src/core/scheduler*.ts`、`src/commands/scheduler*.ts`、`tests/scheduler-*.test.ts` 或 `docs/engineering/evidence/PF-SCHED-*/**`。
- [ ] 严禁修改 `dsh-pf-route-config/src/{service,routing}.js`、`package.json`、`cordis.patch.yml` 或既有路由测试。
- [ ] 严禁伪造 `agent-runs.jsonl` 行、严禁凭审计单方 `ACCEPTED` 伪造 lead 采纳、严禁扩大 `buildChildEnv()` 7 键白名单、严禁在面板 UI 保留「全部历史」选项或任何请求 `reviewScope=all` 的路径。
- [ ] 严禁加定时器/轮询/浏览器存储、严禁重启真实 DSH 或伪称已点击真实 UI、严禁自称 `ACCEPTED` 或操作 `main`/gate/push。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3800

## Verification plan

- Static checks: 插件 5 份 JS `node --check`、`npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_SETUP_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_SETUP_OID:?}`（核 DOC-01）。
- Unit/integration: 先红（exit 1）→ 后绿（exit 0）；`tests/active-runs.test.ts`（>=12 test）、`tests/progress.test.ts`、插件全部 5 套测试（`bundle`/`routing`/`service`/`progress-service`/`host-progress-endpoint`）、既有 CLI 守卫回归；lead 授时独占后跑完整 `/usr/bin/time -p npm run check`（pre/mid/post 采样）exit 0。
- Negative cases: 仅单方 `ACCEPTED` 且无 lead 裁决的审计回执必须保留在 `unadoptedAuditReceipts`；`DRAFT`/`SUPERSEDED` 文档不生效；`plan.state==='unknown'` 时不回退全历史；`/Users/secret/file` 仍脱敏为 `[path]` 且 `src/core/scheduler.ts` 不变 `src[path]`；`PF_PROGRESS_SCHED_STATE_DIR` 指向符号链接或 0777 返 503；过期 `active_marker` 传 `--now` 后自动降级；`flow task active start` 对缺失任务包 exit 2 且重复 start 无 `--force` exit 1。
- Unverified: 真实 DSH 0.3.0-rc.3 宿主重启后的深浅色像素级视觉验收与真实浏览器交互点击（留待 lead 合并后实机验证，不得由 builder 重启 DSH）。

## 派单预算

- Effective minutes: 120
- Extension minutes: 45
- Source: package
- Confidence: high
- Basis: 全链路 8 条需求贯通（progress 核心 + active-runs 显式开工信号 + Host 脱敏与默认范围 + client.js Tab 重排与全套 Design Tokens CSS 重写 + 全量离线测试与独占 check）。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否审签 `PANEL-V2-DESIGN.md` 与 `PF-TASK-PANEL-V2-01` / `PF-TASK-PANEL-V2-01-AUD` 成对任务，待 scheduler 审计收口后冻结 setup `S` 派工？
- options: A（审签迁入冻结 S 后由单 builder 实施全链路，交付 D 后派独立审计，合入后由 lead 重启 DSH 验真实 UI）/ B（调整 8 条中的某项口径或样式规范后再签收）
- recommendation: A：全链路强耦合单包效率最高、零接口漂移，且与 scheduler 写集完全隔离。
- consequence: 签收仅授权离线实现与交付 `READY_FOR_REVIEW`，不替代独立审计、真机 UI 验收、gate 或 push。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（核心进度口径升级与采纳核验）

- 判据：C1
- 执行角色：builder（可写）
- 工具：文件编辑、`node --test`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md` §2–§3、`src/core/progress.ts`、`src/commands/progress.ts`
- 精确命令或发现方法：`node --test tests/progress.test.ts` 与 `npm run typecheck`
- 预期退出码：exit 0
- 关键输出：Rules A/B/C 正反例、单方 `ACCEPTED` 不伪造采纳、5 条时间倒序+富化字段与 `formatDisplayTitle` 全部通过
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01/C1-progress-core-and-adoption.md`
- 失败时如何记/停：若发现需改 `agent-runs.ts` 或破坏既有进度测试立即停修或报 lead

### C2 执行路线（三源开工/运行中信号与 `flow task active` CLI）

- 判据：C2
- 执行角色：builder（可写）
- 工具：文件编辑、`node --test`、`node src/cli.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`PANEL-V2-DESIGN.md` §4、`src/core/home.ts`、`src/core/agent-runs.ts`、`src/cli.ts`
- 精确命令或发现方法：`node --test tests/active-runs.test.ts tests/progress.test.ts`、`node src/cli.ts task active --help`
- 预期退出码：exit 0
- 关键输出：`active-runs.test.ts` >=12 pass、外部 `agent-runs` + `active-runs` + `--sched-state-dir` 三源聚合、`--now` 过期降级、省略 `--now` 字节一致、零脏污 git 工作树
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01/C2-active-runs-and-start-signal.md`
- 失败时如何记/停：若发现需改动 `scheduler*` 源码立即停报 lead

### C3 执行路线（Host 进度服务、脱敏修复与端点升级）

- 判据：C3
- 执行角色：builder（可写）
- 工具：`node --test`、`node --check`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/index.js`
- 精确命令或发现方法：`node --test dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`
- 预期退出码：exit 0
- 关键输出：默认 `reviewScope='plan'`、`src/core/scheduler.ts` 不再变 `src[path]`、`/Users/...` 仍脱敏、7 键封闭 `env` 零扩大、7 路由端点零改动
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01/C3-host-service-and-redaction.md`
- 失败时如何记/停：发现需改动 `service.js`/`routing.js` 立即停报 lead

### C4 执行路线（面板 UI 重构、统一 Design Tokens CSS 重写与文档同步）

- 判据：C4
- 执行角色：builder（可写）
- 工具：`node --check`、`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`dsh-pf-route-config/client.js`、`locale/{zh,en}.json`、`README.md`、`docs/DETAIL.md`、`test/bundle.test.mjs`
- 精确命令或发现方法：`node --check dsh-pf-route-config/index.js dsh-pf-route-config/client.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/src/service.js dsh-pf-route-config/src/progress-service.js`、`node --test dsh-pf-route-config/test/bundle.test.mjs`
- 预期退出码：exit 0
- 关键输出：标题「PF 任务面板」全同步、进度 Tab 前置默认且不阻塞路由、UI 零「全部历史」/`All reviews`/`reviewScope=all` 入口且固定请求 `reviewScope=plan&reviewLimit=5`、完整 `--pf-*` Design Tokens、移除全红未采纳框、零定时器/存储、两份插件文档完整同步
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01/C4-panel-ui-css-and-docs.md`
- 失败时如何记/停：静态守卫不通过立即修正

### C5 执行路线（先红后绿、插件全测、定向回归与 OP-008 独占全量门禁）

- 判据：C5
- 执行角色：builder（可写）
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：全部新增/更新测试与干净工作树（全量 check 须等 lead 授时独占）
- 精确命令或发现方法：先写新测试跑首红落仓（exit 1）→ 实现后转绿（exit 0）；跑插件 5 套全测 `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/routing.test.mjs dsh-pf-route-config/test/service.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs`；跑根仓定向回归 `node --test tests/active-runs.test.ts tests/progress.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/agent-runs.test.ts`、`npm run typecheck`、`npm run docs:check`；经 lead 授时独占后按 OP-008 做 pre/mid/post `ps` 采样独占跑 `/usr/bin/time -p npm run check`
- 预期退出码：首红 exit 1；转绿、插件 5 套、定向回归、静态检查与独占全量 check 全 exit 0
- 关键输出：首红日志、转绿汇总、全量 0 fail 与采样日志
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01/C5-tests-and-full-check.md`
- 失败时如何记/停：遇并发等待独占重跑；遇真实失败停修并原样留证

### C6 执行路线（写集核对、机械自检与本地交付提交）

- 判据：C6
- 执行角色：builder（可写）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-TASK-PANEL-V2-01.task.json --receipt=docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01.md --base=${PF_SETUP_OID:?} --json`；通过后本地提交
- 预期退出码：全部 exit 0
- 关键输出：仅 19 类允许路径、DOC-01 通过、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01/C6-scope-and-delivery.md`
- 失败时如何记/停：越界或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01.md
- Hand off: commit locally on the delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against lead-frozen baseline `${PF_SETUP_OID:?}` (including DOC-01 for both plugin docs)
- Report back: delivery commit OID, changed files, exact commands and exit codes, unverified items (explicitly including post-restart DSH host visual/click check left for lead), deviations
