---
title: Task Brief - PF-SCHED-BRIDGE-01
doc_type: task_brief
status: prepared
owner: builder-sched-bridge-01
last_verified: 2026-12-24
verified_against: a5f12d422b028b76a0eae96b81f78a85c0332093
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-SCHED-BRIDGE-01/v1
  content_sha256: 70f975f351a6f68ff4647af20d0abc674b63597e940d8f0c0a2304c98f6c7563
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-SCHED-BRIDGE-01 · 离线调度器执行后端协议、隔离工作树与只读审计编排

## Task facts

- Task ID: `PF-SCHED-BRIDGE-01`（Wave 1C，与 `PF-SCHED-CORE-01`、`PF-SCHED-STORE-01` 三路并行；待 lead 审签迁入冻结 setup 提交 `S`）
- Role: `builder`（可写，严格限于 allowed_paths 5 类路径）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline H: `main` = `a5f12d422b028b76a0eae96b81f78a85c0332093`（`tree` = `fcb4a511a273a3b8cccd6a75fb3adfcb55b3b273`）
- **实际施工基线 `${PF_SETUP_OID:?}`（冻结 setup `S` 完整 40 位 OID）与独立干净工作树 `${PF_WORKTREE:?}` 由 lead 派工时绑定；本任务书不编造 SHA**。
- Contract authority: `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`（§1、§2、§5）

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格按冻结合同在 allowed_paths 内先红后绿实现、落仓全部原始日志与十节 `READY_FOR_REVIEW` 回执；不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

按 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`（§1、§2、§5）实现调度器执行桥接层 `src/core/scheduler-bridge.ts` 与本地隔离执行编排 `src/commands/scheduler-exec.ts`：完整提供 `cli-run-task`、`bridge-command`（`pf-sched-bridge.v1` stdin/stdout sync+async）、`manual-bridge` outbox 与受控 `synthetic-fixture` 后端；强制守住 `auditor`/`reviewer` 全候选 `readOnly === true`、独立 `git worktree` / 独立只读审计 clone + 审后防篡改校验、OP-011/OP-012 预算 `reserve → exec → worst-case settle` 与 `dry-run` 零副作用。不导入 Wave 1A/1B 文件，确保独立通过 `npm run typecheck` 与独占 `npm run check`。

## Allowed paths

- `src/core/scheduler-bridge.ts`（新增：`pf-sched-bridge.v1` 协议、红线守卫与 `manual-bridge` outbox）
- `src/commands/scheduler-exec.ts`（新增：隔离工作树、只读审计 clone、入队预检、机械检查、预算接线与三后端分发）
- `tests/scheduler-bridge.test.ts`（新增：>=20 个全离线本地 mock 测试）
- `docs/engineering/evidence/PF-SCHED-BRIDGE-01/**`（本任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-SCHED-BRIDGE-01.md`（本任务十节回执）

## Forbidden paths

- 共享入口与兄弟模块：`src/cli.ts`、`src/tools/**`、`src/core/scheduler.ts`、`src/core/scheduler-router.ts`、`src/core/scheduler-store.ts`、`src/commands/scheduler.ts`、`tests/scheduler-core.test.ts`、`tests/scheduler-store.test.ts`、`tests/scheduler-e2e.test.ts`。
- 既有核心、命令与测试：`src/commands/{run,dispatch,task,task-preflight,delivery-check,dual-seat,run-budget,managed-job,progress,brief,check-return}.ts`、`src/core/{models,dual-seat,job-dsh-transport,task-package,task-preflight,planner-intake,progress,atomic,lock,run-budget,run-continue}.ts`、`tests/{dual-seat,run,run-budget,delivery-check,task-preflight,cli,json-contract}.test.ts`。
- 其他受保护目录与文件：`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、全部 5 对任务包/书与兄弟回执/证据、`.git/**`、`.worktrees/**`。

## Non-goals

- 不实现状态机 reducer/路由（归属 Wave 1A）、事件账本/锁（归属 Wave 1B）或 `src/cli.ts` 接线（归属 Wave 2）。
- 不调用真实外部模型/网络/真实 DSH 宿主，不探测 `8787`/`8812` 端口，不伪造 `agent-runs.jsonl` 行。
- 不修改既有命令/核心源码与测试，不新增依赖，不执行 `merge`/`gate`/`push`。

## Frozen technical interfaces & stopping points

1. **Wave 1 并行零交叉导入硬规则**：`src/core/scheduler-bridge.ts` 与 `src/commands/scheduler-exec.ts` **严禁导入** `scheduler.ts`、`scheduler-router.ts`、`scheduler-store.ts`；只可复用 §2 既有模块与合同 §5 定义的精确导出接口。
2. **`src/core/scheduler-bridge.ts` 必导符号（§5.1）**：
   - `SCHED_BRIDGE_PROTOCOL = 'pf-sched-bridge.v1'`、`SCHED_BRIDGE_ENV = 'FLOW_SCHED_BRIDGE_CMD'`、`SCHED_BRIDGE_MAX_SNIPPET_BYTES = 4096`、`SchedulerBridgeError`、`validateDispatchEnvelope`、`parseBridgeAck`、`parseDispatchOutcome`、`assertBridgeCommandSafe`（复用 `FORBIDDEN_HOST_PORTS` 禁 `8787`/`8812`）、`writeManualBridgeOutbox`、`runBridgeCommand`（未命名 fail-closed `status: 'blocked', failureKind: 'bridge_blocked'`）。
3. **`src/commands/scheduler-exec.ts` 必导符号（§5.2）**：
   - `assertAllAuditorsReadOnly`（关闭无 `estimate` 可写 reviewer 绕过，任一候选 `readOnly !== true` 即拒返 `AUDITOR_NOT_READONLY`）；
   - `runEnqueuePreflightChecks`（复用 `extractTaskRefsFromPlanText`、`parsePlannerIntakeSnapshot` + `projectPlannerIntake`、`validateTaskFile` + `preflightTaskPackage`，静默不污染 stdout）；
   - `prepareBuilderWorktree`、`prepareAuditorReadOnlyClone`、`verifyAuditorReadOnlyClone`（复用 `snapshotWorktree`、`diffSnapshots`、`parseReviewConclusion`）；
   - `runPostBuilderMechanicalCheck`（复用 `gitHeadOf`、`gitIsAncestor`、`gitWorktreeClean`、`runDeliveryCheck`）；
   - `executeScheduledDispatch`（`dryRun` 零副作用；预算遵循 OP-011/OP-012 先 `reserve` 后执行、异常 `finally` 最坏 `settle`；绝不伪造 `agent-runs.jsonl`）。
4. **硬停止点**：若发现既有 `runTask`/`runDeliveryCheck`/`run-budget` 需要修改源码才能调用，立即停报 lead，绝不擅改既有源码。

## Work items

### C1. `pf-sched-bridge.v1` 协议、`manual-bridge` outbox 与红线守卫

在 `src/core/scheduler-bridge.ts` 实现信封/响应校验、8787/8812 端口硬禁、未命名 bridge fail-closed `bridge_blocked`、sync/async stdin-stdout 桥与 `manual-bridge` 原子 outbox（绝不伪造 `agent-runs.jsonl`）。

- Evidence: `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C1-bridge-protocol.md`

### C2. 独立 worktree、独立只读审计 clone 与 F1 级只读硬门

在 `src/commands/scheduler-exec.ts` 实现 `assertAllAuditorsReadOnly`、`prepareBuilderWorktree`、`prepareAuditorReadOnlyClone`、`verifyAuditorReadOnlyClone` 与 `runPostBuilderMechanicalCheck`。

- Evidence: `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C2-worktree-and-readonly-clone.md`

### C3. 入队预检、OP-011/OP-012 预算生命周期与 `dry-run` 零副作用

实现 `runEnqueuePreflightChecks`（复用 `preflightTaskPackage` / `projectPlannerIntake` / `extractTaskRefsFromPlanText`）与 `executeScheduledDispatch`（预算 `reserve → exec → worst-case settle`、`dryRun` 零写盘/零启动）。

- Evidence: `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C3-budget-preflight-and-dryrun.md`

### C4. 全离线 mock 测试、先红后绿落仓与 OP-008 独占全量门禁

新增 `tests/scheduler-bridge.test.ts`（>=20 test，零真实模型/网络），留存红→绿原件；通过定向回归、`typecheck`、`docs:check` 与 OP-008 独占 `npm run check`（pre/mid/post 采样）真实 exit 0。

- Evidence: `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C4-tests-and-full-check.md`

### C5. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅含 5 类允许路径，`git diff --check` 与 4 项机械自检全 exit 0；交付十节 `READY_FOR_REVIEW` 回执与本地提交。

- Evidence: `docs/engineering/evidence/PF-SCHED-BRIDGE-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `pf-sched-bridge.v1` sync/async/blocked、8787/8812 硬禁与 `manual-bridge` outbox（零伪造 `agent-runs.jsonl`）全通过 | docs/engineering/evidence/PF-SCHED-BRIDGE-01/C1-bridge-protocol.md |
| C2 | 无 `estimate` 可写 auditor 硬拒、独立 builder worktree、独立只读审计 clone 篡改检出与机械检查复用全通过 | docs/engineering/evidence/PF-SCHED-BRIDGE-01/C2-worktree-and-readonly-clone.md |
| C3 | 入队 5 项预检真实复用、预算 `reserve→exec→worst-case settle`（OP-011/OP-012）与 `dryRun` 零副作用全通过 | docs/engineering/evidence/PF-SCHED-BRIDGE-01/C3-budget-preflight-and-dryrun.md |
| C4 | `tests/scheduler-bridge.test.ts` >=20 离线 mock test 先红后绿落仓，定向回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 真实 exit 0 | docs/engineering/evidence/PF-SCHED-BRIDGE-01/C4-tests-and-full-check.md |
| C5 | 写集严格仅 5 类路径，机械自检与 `delivery check --base=${PF_SETUP_OID:?}` 全 exit 0，十节 `READY_FOR_REVIEW` 回执本地提交不碰 main/gate/push | docs/engineering/evidence/PF-SCHED-BRIDGE-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅创建 `src/core/scheduler-bridge.ts`、`src/commands/scheduler-exec.ts`、`tests/scheduler-bridge.test.ts`、本包证据目录与回执；严禁触碰 `src/cli.ts`、既有模块或兄弟任务文件。
- Transactions and side effects: 所有测试仓、预算账本、worktree 与只读 clone 均建在系统临时目录；绝不修改主仓分支、绝不伪造 `agent-runs.jsonl`。
- Idempotency and concurrency: `dryRun` 零副作用；全量 `npm run check` 严格 OP-008 独占并留 pre/mid/post `ps` 采样。
- Rejection paths: 缺 lead 绑定 `${PF_SETUP_OID:?}` / `${PF_WORKTREE:?}` 或发现需修改既有命令/核心源码立即停报 lead。
- Red lines: 不探测 8787/8812 端口、不伪造 `agent-runs.jsonl`、不放行非 `readOnly` 审计执行器、不调用真实模型/网络、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/commands + 预算；builder + src/core + 测试；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-010、OP-011、OP-012；拒绝 OP-003、OP-009、L-001。

### OP-010 (hit: operator; tag 预算)

- Rule: 输入与账本预检失败用 `RunInputError`（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 `RunResult.budget`（ok=false、CLI exit 1、保留 `budget.error.code` 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。
- Why: 区分输入错与运行期 `budget_denied` 并稳定传递错误码。
- Evidence: operator ledger OP-010；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=预算 --limit=6 --json`

### OP-011 (hit: operator; tag 预算)

- Rule: 把预算绑定作为既有冻结计划事件的可选元数据持久化（不改 reducer），在每条 launch 的 worktree/journal/spawn 之前按稳定 requestId reserve（初始受理的 reserve 要早于 job ledger/journal 分区创建），只在显式观察结束/取消/takeover 时用缺 usage+incomplete 的最坏全额 settle，失败则以带稳定 gate code 的 intervention 停车。
- Why: 确保预算 `reserve` 早于一切副作用且异常时按最坏全额结算。
- Evidence: operator ledger OP-011；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=预算 --limit=6 --json`

### OP-012 (hit: operator; tag 预算)

- Rule: 把可回退的 begin 放在 reserve 成功之后、所有队列/启动副作用之前，外层 catch 必须先对未清 pending 做 `completed:false` 的无 usage 最坏结算再 seal/重抛；测试该分支时不要把 ledger 放进被 precheck 要求 clean 的 workspace（会在 reserve 前就失败），可用已存在但只读(0555) 的 evidence root 触发 begin 建目录失败，从而无需内部 hook 地覆盖 begin-after-reserve。
- Why: 指导外层 `try/finally` 最坏结算与预算账本同干净工作树分离测试布局。
- Evidence: operator ledger OP-012；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=预算 --limit=6 --json`

### Rejected

- OP-003: git hooks 路径经验；本任务不操作 hooks。
- OP-009: 封存临时锁顺序经验；归属 Wave 1B 存储锁任务。
- L-001: 跨入口纯函数经验；本任务已直接复用既有命令核且名额优先给预算 3 条。

## Document impact

- Note: 设计合同 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` 已随 setup 提交 S 冻结；本任务仅交付执行桥接源码、离线测试、证据与回执，不修改 `README.md` 或其他文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 `src/cli.ts`、任何既有 `src/core/*` / `src/commands/*` / `tests/*` 或兄弟任务文件。
- [ ] 严禁交叉导入 `scheduler.ts`、`scheduler-router.ts` 或 `scheduler-store.ts`。
- [ ] 严禁放行未声明 `readOnly: true` 的审计执行器、严禁探测 8787/8812 端口、严禁在未命名 bridge 上假成功、严禁伪造 `agent-runs.jsonl` 行。
- [ ] 严禁调用真实模型/网络或跳过预算异常最坏结算，严禁自称 `ACCEPTED` 或操作 `main`/gate/push。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_SETUP_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_SETUP_OID:?}`。
- Unit/integration: 先红（exit 1）→ 后绿（`node --test tests/scheduler-bridge.test.ts` >=20 离线 mock test exit 0）；定向回归（`dual-seat`/`run`/`run-budget`/`delivery-check`/`task-preflight`）；OP-008 独占 `/usr/bin/time -p npm run check` exit 0。
- Negative cases: 无 `estimate` 可写 auditor 被拒、未命名 bridge `bridge_blocked`、8787/8812 端口拦截、坏 `BridgeAck`、预算 `reserve` 拒绝与异常最坏结算、审计 clone 越界篡改检出、入队预检摘要不符拒绝、`dryRun` 零写入。
- Unverified: 与 Wave 1A/1B/Wave 2 的端到端 CLI 集成、真实模型 API 与真实 DSH 宿主 `subagent` 联调（Wave 2/3 验离线全链路；真模型/真 DSH 不在本批）。

## 派单预算

- Effective minutes: 90
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: `pf-sched-bridge.v1` 协议 + 本地隔离工作树/只读审计 clone/预检/预算接线 + >=20 离线 mock 测试 + 独占全量门禁。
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
- question: 是否审签 `PF-SCHED-BRIDGE-01` 并与 `SCHED-CONTRACT.md` 及同批另 4 份任务冻结入 setup 提交 `S` 后三路并行派工？
- options: A（审签迁入冻结 S 并三路并行派发 Wave 1A/1B/1C）/ B（调整 `SCHED-CONTRACT.md` §5 接口后再签收）
- recommendation: A：Wave 1C 与 1A/1B 写集零重叠、零交叉导入，三层后端与安全硬门均可全离线测透。
- consequence: 签收仅授权离线实现与交付 `READY_FOR_REVIEW`，不替代 Wave 2、Wave 3 独立审计、gate 或 push。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（`pf-sched-bridge.v1` 协议与 `manual-bridge` outbox）

- 判据：C1
- 执行角色：builder（可写）
- 工具：文件编辑、`node --test`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` §5.1、`src/core/job-dsh-transport.ts`
- 精确命令或发现方法：运行 `node --test --test-name-pattern="C1|bridge|outbox|port|blocked" tests/scheduler-bridge.test.ts` 与 `npm run typecheck`
- 预期退出码：exit 0
- 关键输出：sync/async/blocked、8787/8812 硬禁与 outbox 零伪造 `agent-runs.jsonl` 全部通过
- 证据路径：`docs/engineering/evidence/PF-SCHED-BRIDGE-01/C1-bridge-protocol.md`
- 失败时如何记/停：遇端口或协议歧义停报 lead

### C2 执行路线（独立 worktree、只读审计 clone 与 F1 级只读硬门）

- 判据：C2
- 执行角色：builder（可写）
- 工具：`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/core/dual-seat.ts`、`src/commands/delivery-check.ts`、`src/commands/scheduler-exec.ts`
- 精确命令或发现方法：运行 `node --test --test-name-pattern="C2|worktree|clone|readonly|mechanical" tests/scheduler-bridge.test.ts`
- 预期退出码：exit 0
- 关键输出：无 `estimate` 可写 auditor 被拒、独立 worktree、审计 clone 篡改检出与机械检查复用通过
- 证据路径：`docs/engineering/evidence/PF-SCHED-BRIDGE-01/C2-worktree-and-readonly-clone.md`
- 失败时如何记/停：若发现需改 `dual-seat.ts` 或 `run.ts` 立即停报 lead

### C3 执行路线（入队预检、预算生命周期与 `dry-run` 零副作用）

- 判据：C3
- 执行角色：builder（可写）
- 工具：`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/commands/run-budget.ts`、`src/core/task-preflight.ts`、`src/core/planner-intake.ts`
- 精确命令或发现方法：运行 `node --test --test-name-pattern="C3|preflight|budget|dry" tests/scheduler-bridge.test.ts`
- 预期退出码：exit 0
- 关键输出：入队 5 项预检、预算 `reserve→exec→worst-case settle` 与 `dryRun` 零写入通过
- 证据路径：`docs/engineering/evidence/PF-SCHED-BRIDGE-01/C3-budget-preflight-and-dryrun.md`
- 失败时如何记/停：失败原样留证并修正

### C4 执行路线（先红后绿、定向回归与 OP-008 独占全量 check）

- 判据：C4
- 执行角色：builder（可写）
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/scheduler-bridge.test.ts` 与干净工作树
- 精确命令或发现方法：先仅写测试跑 `node --test tests/scheduler-bridge.test.ts` 存首红（exit 1）→ 实现后重跑转绿（exit 0，>=20 test）；跑 `node --test tests/scheduler-bridge.test.ts tests/dual-seat.test.ts tests/run.test.ts tests/run-budget.test.ts tests/delivery-check.test.ts tests/task-preflight.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 做 pre/mid/post `ps` 采样确认零并发后独占运行 `/usr/bin/time -p npm run check`
- 预期退出码：首红 exit 1；转绿与定向、静态检查、独占全量 check 全 exit 0
- 关键输出：首红日志、转绿 >=20 pass、全量 0 fail 与采样汇总
- 证据路径：`docs/engineering/evidence/PF-SCHED-BRIDGE-01/C4-tests-and-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（写集核对、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder（可写）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-BRIDGE-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-BRIDGE-01.md --base=${PF_SETUP_OID:?} --json`；通过后本地提交
- 预期退出码：全部 exit 0
- 关键输出：仅 5 类允许路径、0 error、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-SCHED-BRIDGE-01/C5-scope-and-delivery.md`
- 失败时如何记/停：越界或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-SCHED-BRIDGE-01.md
- Hand off: commit locally on the Wave 1C delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against lead-frozen baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, exact commands and exit codes, unverified items (Wave 2/3 integration, real model/DSH live calls), deviations
