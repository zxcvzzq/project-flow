---
title: Task Brief - PF-SCHED-MVP1-AUD
doc_type: task_brief
status: prepared
owner: auditor-sched-mvp1
last_verified: 2026-12-24
verified_against: a5f12d422b028b76a0eae96b81f78a85c0332093
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-SCHED-MVP1-AUD/v1
  content_sha256: ec0a94581b8323771fc9c90161ab069654c8b3617ab662af5c68c7498233e1a5
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-SCHED-MVP1-AUD · 离线调度器整批合并交付独立只读审计

## Task facts

- Task ID: `PF-SCHED-MVP1-AUD`（Wave 3，整批唯一统一独立审计；与 4 个实现任务同批交付审签）
- Role: `auditor`（独立只读，独立于全部 4 个 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Depends on steps: `PF-SCHED-CORE-01`、`PF-SCHED-STORE-01`、`PF-SCHED-BRIDGE-01`、`PF-SCHED-CLI-01`
- Drafting observation baseline H: `main` = `a5f12d422b028b76a0eae96b81f78a85c0332093`（`tree` = `fcb4a511a273a3b8cccd6a75fb3adfcb55b3b273`）
- Contract authority: `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`
- **派审前必须由 lead 显式绑定全部 7 项（起草时留空占位，严禁编造 SHA）**：
  - 最终合并交付提交 OID：`${PF_SCHED_D_OID:?}`（`D_SCHED` 完整 40 位 SHA）
  - 最终交付树 OID：`${PF_SCHED_D_TREE:?}`（`D_SCHED^{tree}` 完整 40 位 SHA）
  - 初始冻结 setup 基线 OID：`${PF_SCHED_S_OID:?}`（`S` 完整 40 位 SHA）
  - Wave 2 集成基线 OID：`${PF_SCHED_S_W2_OID:?}`（`S_W2` 完整 40 位 SHA）
  - Wave 1 三包交付 OID 列表：`${PF_SCHED_WAVE1_OIDS:?}`（`D_1A,D_1B,D_1C`）
  - 干净只读被审工作树绝对路径：`${PF_SCHED_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_SCHED_AUD_SETUP_OID:?}`

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净 `D_SCHED` 树上复跑真实正反例与全量门禁取一手证据，绝不抄 builder 自述、不改源码/测试/旧证据、不跑 `gate`/`commit`/`merge`/`push`，严格出具三选一结论交 lead 裁决）。

## Objective

对离线调度器 MVP-1 整批四个实现任务（`PF-SCHED-CORE-01`、`PF-SCHED-STORE-01`、`PF-SCHED-BRIDGE-01`、`PF-SCHED-CLI-01`）合并后的最终交付 `D_SCHED` 执行唯一整批独立只读验收：对照 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` 独立核验七项绑定与血缘、纯状态机与入队 6 项硬闸、写集静态互斥、全部 12 类反馈路由正反例与五条硬闸、账本 CAS/幂等/损坏尾行、`recover` 接管与迟到产出隔离、OP-008 全量独占锁、三层桥接（含零伪造 `agent-runs.jsonl` 与禁 8787/8812 端口）、只读零写入快照、四包红→绿原件落仓、15 份既有守卫回归以及干净 `D_SCHED` 树 OP-008 独占完整 `npm run check` 真实 **exit 0**，出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-SCHED-MVP1-AUD.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-AUD/**`

## Forbidden paths

- 全部源码、测试、插件、技能与配置：`src/**`、`tests/**`、`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`。
- 全部计划、历史与被审文书：`docs/engineering/{plans,review,ledger,experience,audit}/**`、4 个 builder 的任务包·书·回执·证据、本审计任务包·书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何源码、测试、`SCHED-CONTRACT.md`、计划文档或 4 个 builder 的回执/证据。
- 不执行真实外部模型 API、真实网络配额或真实 DSH 桌面宿主 `subagent` 联调（必须明示于 limitation）。
- 不执行 `git commit`、`merge`、`gate` 或 `push`，不自代 lead 裁决。

## Work items

### C1. 七项派审绑定、血缘拓扑与 CLI 帮助边界审查

独立核验 lead 绑定的 7 项变量、`S → Wave 1 → S_W2 → D_SCHED` 血缘、工作树 clean 且未提前合入 `main`；复查 `flow help`、`flow help sched` 与 `git diff S D_SCHED -- src/cli.ts` 最小接线；缺任一绑定立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-binding-and-cli-boundary.md`

### C2. 纯状态机、入队 6 项硬闸与写集静态互斥独立复跑

在系统临时目录独立运行只读验证脚本核实 `scheduler.ts`/`scheduler-router.ts` 纯度、`enqueue` 6 项硬闸拒单正反例、`maxParallelBuilders=2`（cap 4）并行与写集互斥、重放确定性。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C2-core-enqueue-and-writeset.md`

### C3. 全部 12 类反馈路由正反例与五条硬闸独立复跑

独立复跑全部 12 类 `FeedbackKind`：重点验证 `auth_failed` 绝不切模型、`audit_accepted` 仅到 `awaiting_lead_adoption` 绝不自动 merge/gate/push、`CHANGES_REQUESTED` 必生成 `target:'planner'` 升级单、机械失败原地退回 <=2、`output_truncated` 复用 `run-continue` `decide()`、`budget_denied` 暂停全批且最坏结算、无 `estimate` 可写 auditor 必被 `AUDITOR_NOT_READONLY` 硬拒。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C3-twelve-feedback-routes.md`

### C4. 持久化账本、崩溃恢复、OP-008 独占锁与三层桥接独立复跑

独立复跑多进程 CAS 争用、同 `eventId` 幂等/冲突、截断尾行 `CORRUPT_JOURNAL` 行号定位、死 PID `recover` 三步接管与迟到隔离、OP-008 `full-check.lock` 互斥与安全回收、`bridge-command` sync/async/blocked/8787 拦截与 `manual-bridge` outbox 零伪造 `agent-runs.jsonl`、`activePolls: 0`。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C4-store-recovery-lock-and-bridge.md`

### C5. 只读零写入快照、JSON 通道纯净与 15 份既有守卫回归

验证 `status` 与全部 `--dry-run` 前后目录 SHA-256 零变化、8 子命令 `--json` 单行空 stderr、错参 exit 2 无堆栈，并独立跑通 15 份调度器与既有 CLI 守卫测试全 exit 0。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-cli-guards-and-readonly.md`

### C6. 四包红→绿落仓原件核查与干净 `D_SCHED` 树 OP-008 独占全量门禁

核查 4 个 builder 证据目录均持久落仓先红后绿日志且测试数达标；独立跑 `npm run typecheck`、`npm run docs:check` 及按 OP-008 做 pre/mid/post `ps` 采样的干净 `D_SCHED` 树独占完整 `/usr/bin/time -p npm run check` 真实 **exit 0**，跑后复核 clean。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-red-green-and-exclusive-check.md`

### C7. 整批写集纯净、双侧机械自检与严格三选一结论

核对相对 `S` 仅含 4 包 `allowed_paths` 并集、`git diff --check S D_SCHED` exit 0、无新依赖/二进制/符号链接；复跑 4 份 builder 回执校验与本审计自身对 `${PF_SCHED_AUD_SETUP_OID:?}` 的机械自检；出具严格三选一结论并明示全部限制。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-scope-receipts-and-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 7 项绑定、祖先链、clean 与未合入 `main` 成立，`flow help sched` 与 `src/cli.ts` 最小改动诚实纯净 | docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-binding-and-cli-boundary.md |
| C2 | 纯度、入队 6 项硬闸、并行上限（2/cap 4）、写集静态互斥与重放确定性独立复跑全通过 | docs/engineering/evidence/PF-SCHED-MVP1-AUD/C2-core-enqueue-and-writeset.md |
| C3 | 12 类反馈路由正反例与 5 条硬闸（含无 `estimate` 可写 auditor 硬拒与 OP-012 最坏结算）独立复跑全通过 | docs/engineering/evidence/PF-SCHED-MVP1-AUD/C3-twelve-feedback-routes.md |
| C4 | CAS 并发/幂等/坏日志、死租约 `recover`、OP-008 锁互斥、三层桥接（禁 8787/8812、零伪造 `agent-runs.jsonl`、`activePolls=0`）全通过 | docs/engineering/evidence/PF-SCHED-MVP1-AUD/C4-store-recovery-lock-and-bridge.md |
| C5 | `status`/`--dry-run` 零写入快照、8 子命令 `--json` 单行空 stderr 与 15 份相关/守卫测试全 exit 0 | docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-cli-guards-and-readonly.md |
| C6 | 4 包红→绿原件持久落仓、测试数达标，`typecheck`/`docs:check` 与干净 `D_SCHED` 树 OP-008 独占全量 `npm run check` 真实 exit 0 且跑后 clean | docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-red-green-and-exclusive-check.md |
| C7 | 整批写集严格落于 4 包 `allowed_paths` 并集，双侧机械自检全 0，严格三选一结论与离线/mock/非 OS 沙箱限制清晰完整 | docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-scope-receipts-and-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C7 全 `met`、无 P0/P1、全部硬闸与 12 类路由独立复跑通过、4 包红→绿原件与写集纯净、干净 `D_SCHED` 树独立独占全量 `npm run check` 真实 exit 0。**必须明示的限制**：全部验证为离线本地临时 git 仓 + 本地 Node mock 执行器/桥接进程，不覆盖真实外部模型 API 稳定性、真实网络配额或真实 DSH 桌面宿主 `subagent` 联调；审计只读隔离是路径/进程/角色能力层，**不是 OS 级沙箱**；DSH Web 一键派单与升级确认面板留作 MVP-2；本审计不替代 lead 最终采纳、合并、`gate` 或 `push`。
- **`CHANGES_REQUESTED`**（必须退修条件）：任一硬闸失守（如 `auth_failed` 切模型、`audit_accepted` 自动合入或直接 `completed`、审计 `CHANGES_REQUESTED` 未升 planner 而私自放宽合同、无 `estimate` 可写 auditor 被放行、预算未先 `reserve` 或异常未最坏 `settle`）、8787/8812 端口未拦截、伪造 `agent-runs.jsonl`、存在隐式定时器（`activePolls !== 0`）、只读命令写盘、写集越界、4 包任一缺红→绿落仓原件、或干净树独占 `npm run check` 非 0。
- **`BLOCKED`**（必须阻塞条件）：缺 lead 绑定 7 项中任一项、血缘链断裂、工作树非 clean、`D_SCHED` 已被提前合入 `main` 或测试环境不可用。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审计角色；仅写本审计回执与 `docs/engineering/evidence/PF-SCHED-MVP1-AUD/**`，绝不碰 `src/**`、`tests/**`、`SCHED-CONTRACT.md` 或 4 包 builder 产物。
- Transactions and side effects: 独立复现脚本、临时 git 仓与 `stateDir` 全部创建在系统 tmpdir 并清理，绝不污染 `D_SCHED` 工作树。
- Idempotency and concurrency: C6 严格按 OP-008 做 pre/mid/post `ps` 采样确认零外部并发后再独占跑全量 `npm run check`。
- Rejection paths: 缺 7 项绑定中任一项或对象/工作树异常立即报 `BLOCKED`，绝不借用 `main` 替代。
- Red lines: 不抄 builder 自述代替实跑、不帮修代码、不夸大离线 mock 为真实模型/真实 DSH 宿主实测、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + docs/engineering/tasks + 证据；builder + src/core + 测试；builder + src/core + 兼容；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-012、OP-002；拒绝 OP-006、OP-003、OP-009、L-001。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 指导 C6 独立独占全量 `npm run check` 采样留证与 C4 对 `full-check.lock` 互斥实现的复验。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-012 (hit: operator; tag 证据)

- Rule: 把可回退的 begin 放在 reserve 成功之后、所有队列/启动副作用之前，外层 catch 必须先对未清 pending 做 `completed:false` 的无 usage 最坏结算再 seal/重抛；测试该分支时不要把 ledger 放进被 precheck 要求 clean 的 workspace（会在 reserve 前就失败），可用已存在但只读(0555) 的 evidence root 触发 begin 建目录失败，从而无需内部 hook 地覆盖 begin-after-reserve。
- Why: 指导 C3 独立复核预算 `reserve`-before-spawn 与外层异常最坏结算分支。
- Evidence: operator ledger OP-012；2026-12-24 `lesson suggest --include-kit --role=auditor --path=docs/engineering/tasks --tag=证据 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 指导 C5 独立实测全部 8 个 `flow sched` 子命令 `--json` 单行 stdout 与严格空 stderr。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=兼容 --limit=6 --json`

### Rejected

- OP-006: `doc_impact` 字段设计经验；本审计仅复核不新增字段。
- OP-003: git hooks 路径经验；本审计只读不操作 hooks。
- OP-009: 封存临时锁顺序经验；作为 C4 被审项覆盖，本审计不写封存。
- L-001: 跨入口纯函数经验；作为 C2/C3 被审项覆盖，名额优先给 OP-008/OP-012/OP-002。

## Document impact

- Note: 独立只读整批审计任务，仅输出本审计回执与审计证据目录，不修改源码、测试、`SCHED-CONTRACT.md`、`README.md` 或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何源码、测试、`SCHED-CONTRACT.md`、计划文档或 4 个 builder 的证据/回执。
- [ ] 严禁在缺 lead 绑定 7 项中任一项时猜测或借用 `main` 替代。
- [ ] 严禁抄 builder 结论代替独立实跑，严禁在存在并发测试进程时采信全量 `npm run check`。
- [ ] 严禁把离线 mock 验收夸大为真实模型/真实 DSH 宿主实测或 OS 沙箱证明。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁自代 lead 裁决。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 4000

## Verification plan

- Static checks: 7 项绑定与拓扑 git 校验、`src/cli.ts` diff 审查、纯度与无定时器审查、4 包红→绿原件核查、整批写集并集核对、`npm run typecheck`、`npm run docs:check`、双侧机械自检。
- Unit/integration: 独立复跑入队 6 项硬闸、写集静态互斥、全部 12 类路由正反例、多进程 CAS/幂等/坏日志、死租约 `recover`、OP-008 锁争用、三层桥接（含 8787 拦截与零伪造 `agent-runs.jsonl`）、`status`/`--dry-run` 零写入快照、15 份相关/守卫回归与干净 `D_SCHED` 树 OP-008 独占全量 `npm run check` exit 0。
- Negative cases: 缺批准/摘要不符/无配对只读审计/环依赖、`auth_failed` 禁切模型、无 `estimate` 可写 auditor 硬拒、未命名 bridge `bridge_blocked`、损坏尾行/损坏锁、预算拒绝与异常最坏结算。
- Unverified: 真实外部模型 API、真实网络配额、真实 DSH 桌面宿主 `subagent` 联调、OS 级沙箱、MVP-2 Web 面板、真实 `gate`/`merge`/`push`。

## 派单预算

- Effective minutes: 90
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 整批 4 包合并树统一审计（核心状态机、存储锁恢复、三层桥接、8 子命令 CLI）、12 类路由正反例、15 份守卫回归与干净树 OP-008 独占全量门禁。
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
- question: 是否将 `PF-SCHED-MVP1-AUD` 与 `SCHED-CONTRACT.md` 及 4 个实现任务同批审签入 `S`，待 Wave 2 交付 `D_SCHED` 后绑定全部 7 项变量派发唯一独立只读审计？
- options: A（同批审签入 S；Wave 2 交付 D_SCHED 后绑定 7 项变量派发独立只读审计）/ B（调整 C1–C7 审计判据或限制口径后再签收）
- recommendation: A：整批统一独立审计可前置锁定 12 类硬闸、只读隔离、OP-008 独占门禁与诚实限制边界。
- consequence: 审签仅确立审计标准，不代表已派审或通过；实际结论须待独立审计席实跑 `D_SCHED` 后出具。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C7）与冻结长输入记录

### C1 执行路线（七项绑定、拓扑血缘与 CLI 帮助边界）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_SCHED_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SCHED_D_OID:?}`、`${PF_SCHED_D_TREE:?}`、`${PF_SCHED_S_OID:?}`、`${PF_SCHED_S_W2_OID:?}`、`${PF_SCHED_WAVE1_OIDS:?}`、`${PF_SCHED_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_SCHED_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_SCHED_WORKTREE:?}" status --porcelain`、`git -C "${PF_SCHED_WORKTREE:?}" merge-base --is-ancestor "${PF_SCHED_S_OID:?}" "${PF_SCHED_S_W2_OID:?}"`、`git -C "${PF_SCHED_WORKTREE:?}" merge-base --is-ancestor "${PF_SCHED_S_W2_OID:?}" "${PF_SCHED_D_OID:?}"`、`git merge-base --is-ancestor "${PF_SCHED_D_OID:?}" main`（须返回 1）；`node "${PF_SCHED_WORKTREE:?}/src/cli.ts" help sched`；`git -C "${PF_SCHED_WORKTREE:?}" diff "${PF_SCHED_S_OID:?}" "${PF_SCHED_D_OID:?}" -- src/cli.ts`
- 预期退出码：绑定与祖先链 exit 0；未合入 `main` exit 1；help exit 0
- 关键输出：全部 OID、血缘、clean、`src/cli.ts` 仅最小接线
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-AUD/C1-binding-and-cli-boundary.md`
- 失败时如何记/停：缺任一绑定或血缘断裂立即报 `BLOCKED`

### C2 执行路线（纯状态机、入队硬闸与写集互斥独立复跑）

- 判据：C2
- 执行角色：auditor（只读；临时测试仓仅建系统 tmpdir）
- 工具：`node`
- 工作目录：系统 tmpdir（引用 `${PF_SCHED_WORKTREE:?}` 模块与 CLI）
- 输入：`${PF_SCHED_WORKTREE:?}` 与 `SCHED-CONTRACT.md` §3/§5/§6
- 精确命令或发现方法：在 tmpdir 运行独立只读验证脚本检查纯度、6 项 `enqueue` 硬闸负例、`maxParallelBuilders`（2/cap 4）与写集互斥、replay 确定性
- 预期退出码：exit 0
- 关键输出：全部正反例输入、exit code 与结构化输出对比
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-AUD/C2-core-enqueue-and-writeset.md`
- 失败时如何记/停：任一硬闸失守记 P1 退修

### C3 执行路线（12 类反馈路由正反例与五条硬闸独立复跑）

- 判据：C3
- 执行角色：auditor（只读）
- 工具：`node`
- 工作目录：系统 tmpdir（引用 `${PF_SCHED_WORKTREE:?}`）
- 输入：`SCHED-CONTRACT.md` §1/§3.2/§5.2
- 精确命令或发现方法：独立运行 12 类 `FeedbackKind` 正反例脚本（覆盖 `auth_failed` 不切模型、`audit_accepted` 仅到 `awaiting_lead_adoption`、`CHANGES_REQUESTED` 必出 `target:'planner'` 升级单、机械失败 <=2、`output_truncated` 调 `run-continue`、预算拒绝停批与 OP-012 最坏结算、无 `estimate` 可写 auditor 硬拒）
- 预期退出码：exit 0
- 关键输出：12 类路由表实测矩阵与五条硬闸实证
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-AUD/C3-twelve-feedback-routes.md`
- 失败时如何记/停：任一硬闸失守记 P0/P1 退修

### C4 执行路线（账本 CAS/幂等/恢复、OP-008 锁与三层桥接独立复跑）

- 判据：C4
- 执行角色：auditor（只读）
- 工具：`node`
- 工作目录：系统 tmpdir（引用 `${PF_SCHED_WORKTREE:?}`）
- 输入：`src/core/scheduler-store.ts`、`src/core/scheduler-bridge.ts`、`src/commands/scheduler.ts`
- 精确命令或发现方法：独立复跑多进程 CAS 争用、同 `eventId` 幂等/冲突、截断尾行行号定位、死 PID `recover`、OP-008 双进程锁互斥与回收、`bridge-command` sync/async/blocked/8787 拒绝、`manual-bridge` outbox + `feedback` 幂等（核验零伪造 `agent-runs.jsonl` 与 `activePolls: 0`）
- 预期退出码：exit 0
- 关键输出：各项并发、恢复、锁与桥接原始命令及输出
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-AUD/C4-store-recovery-lock-and-bridge.md`
- 失败时如何记/停：发现伪造账本、锁竞态损坏或 8787 未拦截记 P0/P1 退修

### C5 执行路线（只读零写入快照、JSON 通道纯净与 15 份守卫回归）

- 判据：C5
- 执行角色：auditor（只读）
- 工具：`node --test`、`node`
- 工作目录：`${PF_SCHED_WORKTREE:?}`（快照测试在系统 tmpdir）
- 输入：干净 `D_SCHED` 工作树
- 精确命令或发现方法：在 tmpdir 对 `status` 与全部 `--dry-run` 做前后 SHA-256 快照比对；在 `${PF_SCHED_WORKTREE:?}` 运行 `node --test tests/scheduler-core.test.ts tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts tests/scheduler-e2e.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/dual-seat.test.ts tests/cli-loop.test.ts tests/planner-intake.test.ts tests/managed-job-cli.test.ts tests/managed-job-budget.test.ts tests/e1-four-entry.test.ts tests/fixed-layout-custody.test.ts tests/progress.test.ts`
- 预期退出码：全部 exit 0
- 关键输出：只读前后快照一致证明、JSON 通道空 stderr 证明与 15 份测试全绿汇总
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-AUD/C5-cli-guards-and-readonly.md`
- 失败时如何记/停：任一回归失败记 P1 退修

### C6 执行路线（四包红→绿原件核查与干净 `D_SCHED` 树 OP-008 独占全量门禁）

- 判据：C6
- 执行角色：auditor（只读）
- 工具：`git`、`npm`、`ps`
- 工作目录：`${PF_SCHED_WORKTREE:?}`
- 输入：干净 `D_SCHED` 工作树
- 精确命令或发现方法：核查 `git ls-tree -r --name-only "${PF_SCHED_D_OID:?}" -- docs/engineering/evidence/PF-SCHED-CORE-01 docs/engineering/evidence/PF-SCHED-STORE-01 docs/engineering/evidence/PF-SCHED-BRIDGE-01 docs/engineering/evidence/PF-SCHED-CLI-01`；跑 `npm run typecheck`、`npm run docs:check`；按 OP-008 做 pre `ps` 采样（0 并发）→ 独占运行 `/usr/bin/time -p npm run check`（周期 mid 采样）→ post `ps` 采样 → `git status --porcelain` 复核 clean
- 预期退出码：全部真实 **exit 0**
- 关键输出：四包红→绿落仓核查、测试总数/通过数/0 fail/duration、采样汇总与跑后 clean
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-AUD/C6-red-green-and-exclusive-check.md`
- 失败时如何记/停：全量非 0 即退修

### C7 执行路线（整批写集纯净、双侧机械自检与严格三选一结论）

- 判据：C7
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 `D_SCHED` 用 `${PF_SCHED_WORKTREE:?}`）
- 输入：`${PF_SCHED_S_OID:?}`、`${PF_SCHED_D_OID:?}`、`${PF_SCHED_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_SCHED_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_SCHED_S_OID:?}" "${PF_SCHED_D_OID:?}"`、`git -C "${PF_SCHED_WORKTREE:?}" diff --check "${PF_SCHED_S_OID:?}" "${PF_SCHED_D_OID:?}"`；复核 4 份 builder 回执机械校验；在主仓对本审计回执跑 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-MVP1-AUD.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-SCHED-MVP1-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-AUD.md --json`、`node src/cli.ts check-return --task=docs/engineering/tasks/PF-SCHED-MVP1-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-AUD.md --repo=. --base=${PF_SCHED_AUD_SETUP_OID:?} --json`
- 预期退出码：全部 exit 0
- 关键输出：整批写集并集纯净、双侧机械自检 0 error、三选一结论与离线/mock/非 OS 沙箱限制
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-AUD/C7-scope-receipts-and-verdict.md`
- 失败时如何记/停：写集越界或机械自检报错即退修

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-SCHED-MVP1-AUD.md
- Hand off: read-only unified batch audit (`requireCommit=false`); do not modify source/tests/contract/old evidence, do not run gate, commit, merge or push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_SCHED_AUD_SETUP_OID:?}`
- Report back: verdict, per-criterion table (C1–C7), Findings (P0/P1/P2), exact commands and exit codes, limitations (offline/mock/non-OS-sandbox/no live model or DSH host) and unverified items
