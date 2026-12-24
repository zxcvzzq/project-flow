---
title: Task Brief - PF-TASK-PANEL-V2-01-AUD
doc_type: task_brief
status: prepared
owner: auditor-task-panel-v2-01
last_verified: 2026-12-24
verified_against: a779647123f40052b034c78adc4ef287ac2bbb3b
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-TASK-PANEL-V2-01-AUD/v1
  content_sha256: 77f73bdc88ee54b2470f6be3af5c28b079b7c0fc62dee5389f0b9f228f6fa91d
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-TASK-PANEL-V2-01-AUD · PF 任务面板升级全链路独立只读审计

## Task facts

- Task ID: `PF-TASK-PANEL-V2-01-AUD`（成对独立只读审计，与 `PF-TASK-PANEL-V2-01` 同批起草、同批审签）
- Role: `auditor`（独立只读，独立于 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Depends on steps: `PF-TASK-PANEL-V2-01`
- Drafting observation baseline H: `main` = `a779647123f40052b034c78adc4ef287ac2bbb3b`（`tree` = `9898c40fc6dfb06592eda50844a87dc7029a9332`）
- Contract authority: `docs/engineering/plans/next-phase-20261224/PANEL-V2-DESIGN.md`
- **派审前必须由 lead 显式绑定全部 5 项（起草时留空占位，严禁编造 SHA）**：
  - 被审交付提交 OID：`${PF_PANEL_D_OID:?}`（`D` 完整 40 位 SHA）
  - 被审交付树 OID：`${PF_PANEL_D_TREE:?}`（`D^{tree}` 完整 40 位 SHA）
  - 冻结 setup 基线 OID：`${PF_PANEL_S_OID:?}`（`S` 完整 40 位 SHA）
  - 干净只读被审工作树绝对路径：`${PF_PANEL_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_PANEL_AUD_SETUP_OID:?}`

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净 `D` 树复跑正反例与独占全量门禁取一手证据，绝不抄 builder 自述、不改源码/插件/测试/旧证据、不重启真实 DSH、不跑 `gate`/`commit`/`merge`/`push`，严格出具三选一结论交 lead 裁决）。

## Objective

对 `PF-TASK-PANEL-V2-01`（覆盖负责人 8 条「PF 任务面板」升级诉求）在候选交付提交 `D` 上执行独立只读审计：核验 5 项绑定与受保护文件（`scheduler*`、`service.js`、`routing.js`、`agent-runs.ts`）零改动、独立复跑阶段切换与 Rules A/B/C 严格采纳核验（确保绝不凭审计单方 `ACCEPTED` 伪造采纳）、独立复跑三源运行中信号与 `flow task active`（零脏污 git、零伪造 `agent-runs.jsonl`）、独立复跑 Host 脱敏修复（`src/core/scheduler.ts` 不再变 `src[path]` 且 `/Users/...` 仍脱敏）、逐行审查「PF 任务面板」标题同步/进度 Tab 前置默认/`client.js` 彻底移除「全部历史」入口并唯一固定请求 `reviewScope=plan`/非阻塞加载/统一 `--pf-*` Design Tokens CSS 重写、独立复跑插件 5 套与根仓回归及干净 `D` 树 OP-008 独占完整 `npm run check` 真实 **exit 0**，最终出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-AUD.md`
- `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/**`

## Forbidden paths

- 全部源码、插件、测试、技能与配置：`src/**`、`tests/**`、`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`。
- 全部计划、历史与被审文书：`docs/engineering/{plans,review,ledger,experience,audit}/**`、`docs/engineering/evidence/PF-SCHED-*/**`、builder 任务包·书·回执·证据、本审计任务包·书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何源码、插件、测试、`PANEL-V2-DESIGN.md` 或 builder 证据/回执。
- 不重启真实 DSH 宿主、不执行真机浏览器视觉/点击实测（留待 lead 合并后实机验证，必须明示于 limitation）。
- 不调用真实模型/网络，不执行 `git commit`、`merge`、`gate` 或 `push`。

## Work items

### C1. 绑定、血缘、干净树与受保护文件安全红线审查

独立核验 5 项绑定、`S → D` 祖先链、clean 与未提前合入 `main`；核查 `scheduler*`、`agent-runs.ts`、`home.ts`、`service.js`、`routing.js`、`package.json` 零 diff；核查原 4 JS 零 `child_process`、封闭 7 键 `buildChildEnv()` 零扩大、零定时器/零存储；缺绑定立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C1-binding-and-boundary.md`

### C2. 进度核心口径与 Rules A/B/C 严格采纳判定独立复跑

在系统临时目录独立复跑阶段切换、`plan.state='unknown'` 诚实降级、Rules A/B/C 正反例（特别核验仅单方 `ACCEPTED` 且无 lead 裁决时必须保留未采纳、`DRAFT`/`SUPERSEDED` 无效、`passRate` 不受非标准决策单污染）、5 条倒序富化列表与 `formatDisplayTitle`。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C2-progress-core-repro.md`

### C3. 三源运行中信号与 `flow task active` 独立复跑

在独立临时 `FLOW_HOME` 与临时 git 仓实测 `flow task active start|stop|list` 零污染 git、零伪造 `agent-runs.jsonl`、错参/重复 start 负例，以及 `flow progress` 三源聚合、收到回执自动结束、`--now` 过期降级与省略 `--now` 字节确定性。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C3-active-runs-repro.md`

### C4. Host 脱敏修复、UI 重构（含移除全历史入口）与统一 Design Tokens CSS 逐行审查

独立复跑 Host 缺省 `reviewScope='plan'`、路径脱敏回归（`src/core/scheduler.ts` 原样保留、`/Users/...` 仍 `[path]`）、`PF_PROGRESS_SCHED_STATE_DIR` 503 负例；逐行与静态审查 `client.js` / `locale` / 插件两文档：标题「PF 任务面板」、进度 Tab 前置默认且不阻塞路由、彻底删除「全部历史」/`All reviews`/`scopeAll` 下拉且唯一固定请求 `/progress?reviewScope=plan&reviewLimit=5`、5 条丰富卡片、`--pf-*` Design Tokens 与移除刺眼全红未采纳框、路由写态零回归。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C4-host-ui-css-audit.md`

### C5. 插件 5 套全测、根仓回归、红→绿核查与 OP-008 独占全量门禁

核查 builder 红→绿原始日志持久落仓；独立跑通 5 份插件 JS `node --check`、插件 5 套全测、根仓定向回归、`npm run typecheck`、`npm run docs:check`；经 lead 授时独占后按 OP-008 做 pre/mid/post `ps` 采样独占跑完整 `/usr/bin/time -p npm run check` 真实 **exit 0** 且跑后 clean。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C5-regressions-and-exclusive-check.md`

### C6. 极窄写集、双侧机械自检与严格三选一结论

核对相对 `S` 仅含 builder 19 类允许路径（含 DOC-01 两份插件文档）、`git diff --check` exit 0；复跑 builder 四项机械自检与本审计自身对 `${PF_PANEL_AUD_SETUP_OID:?}` 的机械自检；出具严格三选一结论并明示真机 UI 留待 lead 后验的 limitation。

- Evidence: `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C6-scope-receipts-and-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 5 项绑定、血缘、clean 成立；`scheduler*`/`service.js`/`routing.js`/`agent-runs.ts` 零 diff；安全红线与 7 键封闭 `env` 守住 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C1-binding-and-boundary.md |
| C2 | 阶段切清、Rules A/B/C（绝不凭单方 `ACCEPTED` 伪造采纳）、5 条富化倒序列表与 `formatDisplayTitle` 独立复跑全通过 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C2-progress-core-repro.md |
| C3 | `flow task active` 零脏污 git/零伪造 `agent-runs.jsonl`、`flow progress` 三源聚合与 `--now` TTL 降级/确定性独立复跑全通过 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C3-active-runs-repro.md |
| C4 | Host 缺省 `plan`、脱敏不伤 `src/core/scheduler.ts` 且仍脱敏 `/Users/...`、标题「PF 任务面板」/进度前置/UI 零「全部历史」或 `all` 入口且唯一请求 `plan`/Design Tokens CSS 与路由零回归审查全通过 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C4-host-ui-css-audit.md |
| C5 | builder 红→绿落仓核查、插件 5 套全测、根仓定向回归、`typecheck`/`docs:check` 与干净 `D` 树 OP-008 独占全量 `npm run check` 真实 exit 0 且跑后 clean | docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C5-regressions-and-exclusive-check.md |
| C6 | 写集严格 19 类路径、双侧机械自检（含 DOC-01）全 0、严格三选一结论与真实 DSH 重启 UI 留待 lead 实测限制明确 | docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C6-scope-receipts-and-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C6 全 `met`、无 P0/P1、全部 8 条需求独立复跑通过、无采纳伪造与路径泄漏、插件 5 套与根仓回归全绿、干净 `D` 树独立独占全量 `npm run check` 真实 exit 0。**必须明示的限制**：真实 DSH 0.3.0-rc.3 宿主重启后的深浅色像素级视觉呈现、间距观感与浏览器真实点击交互尚未执行（留待 lead 合入后实机验收，本审计未重启 DSH 亦未点 UI）；`active_marker` 为显式开工登记而非 OS 进程实时探活；未覆盖真实模型/网络或其它 OS；本审计不替代 `gate`、`merge` 或 `push`。
- **`CHANGES_REQUESTED`**（必须退修条件）：仅凭审计单方 `ACCEPTED` 隐藏未采纳回执、未清旧阶段审核单、面板 UI 仍保留「全部历史」/`All reviews` 下拉或任何可切到 `reviewScope=all` 的前端入口、`src/core/scheduler.ts` 仍乱码或 `/Users/...` 绝对路径泄漏、`flow task active` 污染 git 工作树或伪造 `agent-runs.jsonl`、扩大 `buildChildEnv` 白名单、进度失败阻塞路由 Tab、触碰 `scheduler*`/`service.js`/`routing.js`、CSS 未按统一 `--pf-*` Tokens 重写或仍保留刺眼全红框、写集越界、缺红→绿落仓原件或干净树独占 `npm run check` 非 0。
- **`BLOCKED`**（必须阻塞条件）：缺 lead 绑定 5 项中任一项、血缘链断裂、工作树非 clean、`D` 已提前合入 `main` 或测试环境不可用。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审计角色；仅写本审计回执与 `docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/**`，绝不碰源码/插件/测试/设计文档或 builder 产物。
- Transactions and side effects: 独立复现脚本与临时 `FLOW_HOME`/git 仓全部建于系统 tmpdir 并清理，绝不污染 `D` 工作树，绝不重启真实 DSH。
- Idempotency and concurrency: C5 经 lead 授时独占后严格按 OP-008 做 pre/mid/post `ps` 采样再跑全量 check。
- Rejection paths: 缺 5 项绑定中任一项或对象/工作树异常立即报 `BLOCKED`。
- Red lines: 不抄 builder 自述代替实跑、不帮修代码、不伪称已点真实 UI、不放水退修条件、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + `docs/engineering/tasks` + 证据；builder + `src/core/progress.ts` + 兼容；builder + `dsh-pf-route-config/client.js` + 测试；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-002、OP-006；拒绝 OP-003、OP-009、OP-012、L-001。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 独立独占全量 `npm run check` 须等 lead 授时独占并留 pre/mid/post `ps` 采样原件。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=dsh-pf-route-config/client.js --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: C2/C3 复验 `flow progress` 与 `flow task active` 在 `--json` 下 stdout 单行 JSON 且 stderr 严格为空。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core/progress.ts --tag=兼容 --limit=6 --json`

### OP-006 (hit: operator; tag 证据)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: C6 复核 `dsh-pf-route-config/README.md` 与 `docs/DETAIL.md` 的 DOC-01 交叉核对。
- Evidence: operator ledger OP-006；2026-12-24 `lesson suggest --include-kit --role=auditor --path=docs/engineering/tasks --tag=证据 --limit=6 --json`

### Rejected

- OP-003: git hooks 路径经验；本审计只读不操作 hooks。
- OP-009: 封存临时锁顺序经验；本审计不执行封存写入。
- OP-012: 预算 reserve/begin/settle 接线经验；本任务不触碰预算账本。
- L-001: 跨入口纯函数经验；已作为 C2 被审项核查，名额优先给 OP-008/OP-002/OP-006。

## Document impact

- Note: 独立只读审计任务，仅输出本审计回执与审计证据目录，不修改源码、插件、测试、设计文档或既有文件。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何源码、插件、测试、`PANEL-V2-DESIGN.md` 或 builder 证据/回执。
- [ ] 严禁在缺 lead 绑定 5 项中任一项时猜测或借用 `main` 替代。
- [ ] 严禁重启真实 DSH 或伪称已验收真机浏览器 UI，严禁在存在并发测试进程时采信全量 `npm run check`。
- [ ] 严禁放行伪造采纳、路径脱敏回退或 `scheduler*`/`service.js`/`routing.js` 越界改动。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁自代 lead 裁决。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 3800

## Verification plan

- Static checks: 5 项绑定与血缘 git 校验、受保护文件零 diff、插件 4 既有 JS 零 `child_process`、7 键封闭 `env` 审查、逐行审查 `client.js` / Design Tokens CSS / 插件两文档、5 份插件 JS `node --check`、`npm run typecheck`、`npm run docs:check`、双侧机械自检。
- Unit/integration: 独立 tmpdir 复跑阶段切换与 Rules A/B/C 正反例、`flow task active` + `flow progress` 三源聚合与 `--now` TTL 过期降级、Host 脱敏回归、插件 5 套全测、根仓定向回归、lead 授时独占后干净 `D` 树 OP-008 独占全量 `npm run check` exit 0。
- Negative cases: 单方 `ACCEPTED` 无 lead 裁决仍留未采纳、`DRAFT`/`SUPERSEDED` 无效、`plan.state='unknown'` 不回退全历史、`/Users/secret/x` 脱敏、不安全 `PF_PROGRESS_SCHED_STATE_DIR` 503、重复 `start` 无 `--force` exit 1。
- Unverified: 真实 DSH 0.3.0-rc.3 宿主重启后的视觉排版/主题对比度与浏览器真实点击（留待 lead 合入后实机验收）、其它 OS/真实模型/网络、未执行 `gate`/`merge`/`push`。

## 派单预算

- Effective minutes: 75
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 8 条需求独立正反例复跑、Design Tokens CSS 审查、插件 5 套与根仓回归、双侧机械自检与干净树 OP-008 独占全量门禁。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否将 `PF-TASK-PANEL-V2-01-AUD` 与实现任务同批审签入 `S`，待 builder 交付 `D` 后绑定 5 项变量派发独立只读审计？
- options: A（同批审签入 S；builder 交付 D 后绑定 5 项变量派发独立只读审计）/ B（调整 C1–C6 审计判据后再签收）
- recommendation: A：同批签收前置锁定不伪造采纳、路径脱敏修复、三源开工信号、Design Tokens 一致性与独占全量门禁。
- consequence: 审签仅确立审计标准，不代表已派审或通过；最终结论须待独立审计席实跑 `D` 后出具。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（5 项绑定、血缘与受保护文件零改动）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`、文件读取
- 工作目录：`${PF_PANEL_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_PANEL_D_OID:?}`、`${PF_PANEL_D_TREE:?}`、`${PF_PANEL_S_OID:?}`、`${PF_PANEL_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_PANEL_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_PANEL_WORKTREE:?}" status --porcelain`、`git -C "${PF_PANEL_WORKTREE:?}" merge-base --is-ancestor "${PF_PANEL_S_OID:?}" "${PF_PANEL_D_OID:?}"`、`git merge-base --is-ancestor "${PF_PANEL_D_OID:?}" main`（须返回 1）；`git -C "${PF_PANEL_WORKTREE:?}" diff "${PF_PANEL_S_OID:?}" "${PF_PANEL_D_OID:?}" -- src/core/scheduler.ts src/core/scheduler-router.ts src/core/scheduler-store.ts src/core/scheduler-bridge.ts src/commands/scheduler-exec.ts src/commands/scheduler.ts src/core/agent-runs.ts src/core/home.ts dsh-pf-route-config/src/service.js dsh-pf-route-config/src/routing.js dsh-pf-route-config/package.json dsh-pf-route-config/cordis.patch.yml package.json`（须为空）
- 预期退出码：绑定与祖先链 exit 0；未合入 `main` exit 1；受保护文件 diff 为空
- 关键输出：全部 OID、血缘、clean 与零改动证明
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C1-binding-and-boundary.md`
- 失败时如何记/停：缺绑定立即报 `BLOCKED`；受保护文件有改动记 P1 退修

### C2 执行路线（阶段切清、Rules A/B/C 与 5 条富化列表独立复跑）

- 判据：C2
- 执行角色：auditor（只读；临时仓仅建系统 tmpdir）
- 工具：`node`
- 工作目录：系统 tmpdir（调用 `${PF_PANEL_WORKTREE:?}/src/cli.ts`）
- 输入：`${PF_PANEL_WORKTREE:?}` 与 `PANEL-V2-DESIGN.md` §2–§3
- 精确命令或发现方法：独立脚本构造多阶段计划、单方 `ACCEPTED` 无 lead 裁决、直接 `CHANGES_REQUESTED` 审查单、正文引用决策单、`DRAFT`/`SUPERSEDED` 文档与超过 5 条记录，验证 `flow progress --review-scope=plan --review-limit=5 --json` 与 `all` 范围全部正反例
- 预期退出码：exit 0
- 关键输出：Rules A/B/C 实测矩阵、单方 `ACCEPTED` 未被伪造隐藏、5 条时间倒序与清爽 `displayTitle`
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C2-progress-core-repro.md`
- 失败时如何记/停：发现伪造采纳或漏清旧阶段即记 P1 退修

### C3 执行路线（三源运行中信号与 `flow task active` 独立复跑）

- 判据：C3
- 执行角色：auditor（只读；独立临时 `FLOW_HOME` 与临时 git 仓）
- 工具：`node`
- 工作目录：系统 tmpdir
- 输入：`${PF_PANEL_WORKTREE:?}/src/cli.ts`
- 精确命令或发现方法：在临时仓与临时 `FLOW_HOME` 实跑 `flow task active start|list|stop`、`flow progress --dir=... --json`（连跑两次比对字节一致）、`flow progress --dir=... --now=... --json`（TTL 过期降级）、PF-EFF-04 外部 `agent-runs.jsonl` 与 `--sched-state-dir` 读取，校验临时仓 SHA-256 前后零变化且无伪造 `agent-runs.jsonl`
- 预期退出码：合法路径 exit 0；负例 exit 1/2
- 关键输出：三源命中记录、过期降级诊断、字节确定性与零工作树污染证明
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C3-active-runs-repro.md`
- 失败时如何记/停：发现脏污工作树或伪造账本记 P0/P1 退修

### C4 执行路线（Host 脱敏、UI 重构与 Design Tokens CSS 审查）

- 判据：C4
- 执行角色：auditor（只读）
- 工具：`node`、文件读取、`git diff`
- 工作目录：`${PF_PANEL_WORKTREE:?}`
- 输入：`dsh-pf-route-config/{src/progress-service.js,index.js,client.js,locale/*.json,README.md,docs/DETAIL.md}`
- 精确命令或发现方法：独立调用 `projectProgressForPanel` 验证 `src/core/scheduler.ts` 不变 `src[path]` 且 `/Users/secret/file` 仍脱敏 `[path]`；逐行与静态审查 `client.js` 新标题、进度 Tab 前置默认、零「全部历史」/`All reviews`/`scopeAll`/`reviewScope=all` 前端入口且唯一请求 `/progress?reviewScope=plan&reviewLimit=5`、非阻塞挂载、`--pf-*` Design Tokens CSS 与路由写态隔离
- 预期退出码：exit 0
- 关键输出：脱敏正反例输出、UI 无全历史入口断言与 CSS Token 检查矩阵
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C4-host-ui-css-audit.md`
- 失败时如何记/停：发现路径泄漏、标题遗漏、UI 保留全历史切换入口、进度阻塞路由或 CSS 仍混乱记 P1 退修

### C5 执行路线（插件 5 套全测、根仓回归、红→绿核查与 OP-008 独占全量门禁）

- 判据：C5
- 执行角色：auditor（只读）
- 工具：`git`、`node --test`、`node --check`、`npm`、`ps`
- 工作目录：`${PF_PANEL_WORKTREE:?}`
- 输入：干净 `D` 工作树（全量 check 须经 lead 授时独占）
- 精确命令或发现方法：核查 `git ls-tree -r --name-only "${PF_PANEL_D_OID:?}" -- docs/engineering/evidence/PF-TASK-PANEL-V2-01`；跑 5 份插件 JS `node --check`、插件 5 套全测、根仓定向回归、`npm run typecheck`、`npm run docs:check`；经 lead 授时独占后按 OP-008 做 pre `ps` 采样（0 并发）→ 独占跑 `/usr/bin/time -p npm run check`（周期 mid 采样）→ post `ps` 采样 → `git status --porcelain` 复核 clean
- 预期退出码：全部真实 **exit 0**
- 关键输出：红→绿核查、插件与根仓测试通过数、全量 0 fail、duration、采样日志与跑后 clean
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C5-regressions-and-exclusive-check.md`
- 失败时如何记/停：任一失败或全量非 0 即退修

### C6 执行路线（极窄写集、双侧机械自检与严格三选一结论）

- 判据：C6
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 `D` 用 `${PF_PANEL_WORKTREE:?}`）
- 输入：`${PF_PANEL_S_OID:?}`、`${PF_PANEL_D_OID:?}`、`${PF_PANEL_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_PANEL_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_PANEL_S_OID:?}" "${PF_PANEL_D_OID:?}"`、`git -C "${PF_PANEL_WORKTREE:?}" diff --check "${PF_PANEL_S_OID:?}" "${PF_PANEL_D_OID:?}"`；复跑 builder 4 项机械自检（含 DOC-01）；在主仓对本审计回执跑 `task validate`、`receipt check`、`check-return --base=${PF_PANEL_AUD_SETUP_OID:?}`
- 预期退出码：全部 exit 0
- 关键输出：仅 19 类允许路径、双侧机械自检 0 error、三选一结论与真实 DSH UI 留待 lead 后验限制
- 证据路径：`docs/engineering/evidence/PF-TASK-PANEL-V2-01-AUD/C6-scope-receipts-and-verdict.md`
- 失败时如何记/停：写集越界或机械自检报错即退修

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-AUD.md
- Hand off: read-only audit (`requireCommit=false`); do not modify source/plugin/tests/design/old evidence, do not restart DSH, do not run gate, commit, merge or push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_PANEL_AUD_SETUP_OID:?}`
- Report back: verdict, per-criterion table (C1–C6), Findings (P0/P1/P2), exact commands and exit codes, limitations (explicitly including post-restart DSH visual/click check left for lead) and unverified items
