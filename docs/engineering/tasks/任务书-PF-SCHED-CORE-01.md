---
title: Task Brief - PF-SCHED-CORE-01
doc_type: task_brief
status: prepared
owner: builder-sched-core-01
last_verified: 2026-12-24
verified_against: a5f12d422b028b76a0eae96b81f78a85c0332093
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-SCHED-CORE-01/v1
  content_sha256: eb282cbe2adb537682746c2b7fa4ac33449e2b155605e715631716b41fb65c44
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-SCHED-CORE-01 · 离线调度器纯状态机、写集互斥与 12 类反馈路由核

## Task facts

- Task ID: `PF-SCHED-CORE-01`（Wave 1A，与 `PF-SCHED-STORE-01`、`PF-SCHED-BRIDGE-01` 三路并行；待 lead 审签迁入冻结 setup 提交 `S`）
- Role: `builder`（可写，严格限于 allowed_paths 5 类路径）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline H: `main` = `a5f12d422b028b76a0eae96b81f78a85c0332093`（`tree` = `fcb4a511a273a3b8cccd6a75fb3adfcb55b3b273`）
- **实际施工基线 `${PF_SETUP_OID:?}`（冻结 setup `S` 完整 40 位 OID）与独立干净工作树 `${PF_WORKTREE:?}` 由 lead 派工时绑定；本任务书不编造 SHA**。
- Contract authority: `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`（§1、§2、§3）

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格按冻结合同在 allowed_paths 内先红后绿实现、落仓全部原始日志与十节 `READY_FOR_REVIEW` 回执；不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

按 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`（§1、§2、§3）实现 `flow sched` 的 100% 纯函数调度核 `src/core/scheduler.ts` 与 12 类反馈路由核 `src/core/scheduler-router.ts`：覆盖 17 态任务状态机、7 态批次状态机、入队清单与 DAG/审计覆盖校验、基于 `src/core/glob.ts` 的 4 形式对称写集冲突静态检测、并行可派发筛选与全部 12 类反馈路由硬闸。模块零 IO、零壁钟、零进程副作用，且不导入任何 Wave 1B/1C 未合并模块，确保独立通过 `npm run typecheck` 与独占 `npm run check`。

## Allowed paths

- `src/core/scheduler.ts`（新增：纯状态机、schema、DAG/覆盖校验、写集静态互斥与可派发筛选）
- `src/core/scheduler-router.ts`（新增：12 类反馈分类器、确定性路由表、升级单工厂与升级解挂校验）
- `tests/scheduler-core.test.ts`（新增：>=28 个独立离线测试，含静态纯度守卫）
- `docs/engineering/evidence/PF-SCHED-CORE-01/**`（本任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-SCHED-CORE-01.md`（本任务十节回执）

## Forbidden paths

- 共享入口与命令层：`src/cli.ts`、`src/commands/**`、`src/tools/**`。
- 同批兄弟模块与测试：`src/core/scheduler-store.ts`、`src/core/scheduler-bridge.ts`、`tests/scheduler-store.test.ts`、`tests/scheduler-bridge.test.ts`、`tests/scheduler-e2e.test.ts`。
- 全部既有核心与既有测试：`src/core/{glob,models,model-routing,run-continue,task-package,dual-seat,cli-loop,job-journal,managed-job,job-dsh-transport,lock,atomic,planner-intake,progress,run-budget,task-preflight,delivery-check,authoring,authoring-source-evidence}.ts`、`tests/{cli,json-contract,cli-automation-wiring,dual-seat,cli-loop,run-continue,glob}.test.ts`。
- 其他受保护目录与文件：`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、全部 5 对任务包/书与兄弟回执/证据、`.git/**`、`.worktrees/**`。

## Non-goals

- 不写文件持久化、事件锁、租约/OP-008 锁（归属 Wave 1B `PF-SCHED-STORE-01`）。
- 不写桥接协议、git worktree、只读审计 clone 或执行器调用（归属 Wave 1C `PF-SCHED-BRIDGE-01`）。
- 不碰 `src/cli.ts` 或 CLI 子命令解析（归属 Wave 2 `PF-SCHED-CLI-01`）。
- 不新增依赖、不调网络/真实模型、不改合同与既有测试、不执行 `merge`/`gate`/`push`。

## Frozen technical interfaces & stopping points

1. **Wave 1 并行零交叉导入硬规则**：`src/core/scheduler.ts` 与 `src/core/scheduler-router.ts` 只可导入 Node 纯内置或既有纯模块（`src/core/glob.ts`、`src/core/models.ts`、`src/core/run-continue.ts`、`src/core/task-package.ts`）；**严禁导入** `node:fs`、`node:child_process`、`src/core/dual-seat.ts` 或任何 Wave 1B/1C 文件；严禁使用 `Date.now()` / `new Date()`（时间戳一律由事件或入参显式传入）。
2. **`src/core/scheduler.ts` 必导符号（逐字对齐 `SCHED-CONTRACT.md` §3.1）**：
   - 常量：`SCHED_SCHEMA_VERSION = 1`、`SCHED_ENQUEUE_KIND`、`SCHED_ESCALATION_KIND`、`DEFAULT_SCHED_CONFIG`（`maxParallelBuilders: 2`, `maxParallelBuildersCap: 4`, `maxMechanicalRetries: 2`, `maxReworkRounds: 2`, `maxTransientRetries: 1`, `defaultLeaseTtlMs: 1800000`, `activePolls: 0`）。
   - 错误类：`SchedulerCoreError(code, message, details?)`，覆盖 14 个稳定错误码（`INVALID_MANIFEST`、`INVALID_CONFIG`、`INVALID_EVENT`、`INVALID_TRANSITION`、`EVENT_SEQ_MISMATCH`、`EVENT_CONFLICT`、`DAG_CYCLE`、`DANGLING_DEPENDENCY`、`UNCOVERED_AUDIT_TARGET`、`NON_READONLY_AUDITOR`、`UNSUPPORTED_PATH_DECLARATION`、`UNKNOWN_TASK`、`UNKNOWN_ESCALATION`、`WRITE_SET_CONFLICT`）。
   - 纯函数：`normalizeSchedulerConfig`、`parseEnqueueManifest`、`validateBatchGraphAndCoverage`、`pathsMayOverlap`、`detectWriteSetConflicts`、`createInitialSchedulerState`、`applySchedulerEvent`、`replaySchedulerEvents`、`selectNextClaimableTasks`。
3. **`src/core/scheduler-router.ts` 必导符号（逐字对齐 `SCHED-CONTRACT.md` §3.2）**：
   - `classifyDispatchFeedback`（严格按 §3.2 11 级优先级分类，复用 `classifyFailure` 与 `run-continue` `decide()`）；
   - `buildEscalationPacket`（输出 `EscalationPacket`，附 `resumeCommandHint`）；
   - `routeSchedulerFeedback`（完整覆盖 12 类 `FeedbackKind` 与全部上限和硬闸）；
   - `validateEscalationResolution`（校验人工/lead/planner 解挂动作合法性与下一任务/批次状态）。
4. **硬停止点**：若发现既有纯模块导出签名与 `SCHED-CONTRACT.md` §2/§3 冲突，或需要改既有文件，立即停报 lead，绝不擅自改既有源码或私改合同。

## Work items

### C1. Schema、配置边界、入队图校验与纯 Reducer

在 `src/core/scheduler.ts` 实现全部合同类型、配置校验、清单解析、DAG 无环与只读审计全覆盖校验以及不可变纯 reducer（`applySchedulerEvent`/`replaySchedulerEvents`）。

- Evidence: `docs/engineering/evidence/PF-SCHED-CORE-01/C1-state-machine.md`

### C2. 写集静态互斥与并行可派发筛选

复用 `src/core/glob.ts` 实现 `pathsMayOverlap`、`detectWriteSetConflicts` 与 `selectNextClaimableTasks`，准确拦截 4 种合法声明形式的任意交集并遵守 `maxParallelBuilders` 与拓扑顺序。

- Evidence: `docs/engineering/evidence/PF-SCHED-CORE-01/C2-writeset-conflicts.md`

### C3. 12 类反馈分类器、确定性路由表与升级单工厂

在 `src/core/scheduler-router.ts` 完整实现 12 类反馈分类与确定性路由，硬锁 `auth_failed` 不切模型、`audit_accepted` 止步 `awaiting_lead_adoption`、审计 `CHANGES_REQUESTED` 必出 `target:'planner'` 升级单、机械失败原 builder 最多 2 次、`output_truncated` 复用 `run-continue` `decide()`、`budget_denied` 暂停全批。

- Evidence: `docs/engineering/evidence/PF-SCHED-CORE-01/C3-feedback-router.md`

### C4. 纯度守卫、先红后绿落仓与 OP-008 独占全量门禁

编写 `tests/scheduler-core.test.ts`（>=28 test，含源码静态纯度守卫），先红（exit 1）后绿（exit 0）原件落仓；通过定向测试、`typecheck`、`docs:check` 与 OP-008 独占 `npm run check`（pre/mid/post `ps` 采样）真实 exit 0。

- Evidence: `docs/engineering/evidence/PF-SCHED-CORE-01/C4-tests-and-full-check.md`

### C5. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅含 5 类允许路径，跑通 `git diff --check` 与 4 项机械自检；交付含自决/人工复核/经验检查的十节 `READY_FOR_REVIEW` 回执并本地提交。

- Evidence: `docs/engineering/evidence/PF-SCHED-CORE-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `src/core/scheduler.ts` 导出全部合同符号与 14 错误码，配置边界、DAG/只读审计覆盖与不可变重放全部确定性通过 | docs/engineering/evidence/PF-SCHED-CORE-01/C1-state-machine.md |
| C2 | 复用 `glob.ts` 准确判定 4 种合法声明写集交集，并行筛选严格守 `maxParallelBuilders`、DAG 与写集 0 重叠 | docs/engineering/evidence/PF-SCHED-CORE-01/C2-writeset-conflicts.md |
| C3 | `src/core/scheduler-router.ts` 覆盖 12 类路由与全部硬闸（auth 不切、audit_accepted 不自动合入、CHANGES_REQUESTED 升 planner、机械失败 <=2、budget 停批） | docs/engineering/evidence/PF-SCHED-CORE-01/C3-feedback-router.md |
| C4 | `tests/scheduler-core.test.ts` >=28 test + 静态纯度守卫先红后绿落仓，定向回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 真实 exit 0 | docs/engineering/evidence/PF-SCHED-CORE-01/C4-tests-and-full-check.md |
| C5 | 写集严格仅 5 类路径，机械自检与 `delivery check --base=${PF_SETUP_OID:?}` 全 exit 0，十节 `READY_FOR_REVIEW` 回执本地提交不碰 main/gate/push | docs/engineering/evidence/PF-SCHED-CORE-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅创建 `src/core/scheduler.ts`、`src/core/scheduler-router.ts`、`tests/scheduler-core.test.ts`、本包证据目录与回执；严禁触碰 `src/cli.ts`、既有核心或兄弟任务文件。
- Transactions and side effects: 两核心模块 100% 纯函数，零文件系统、零子进程、零壁钟、零网络副作用。
- Idempotency and concurrency: 同一事件序列重复 `replaySchedulerEvents` 产生字节完全一致的状态；全量 `npm run check` 严格按 OP-008 独占执行并留 pre/mid/post 采样。
- Rejection paths: 缺 lead 绑定 `${PF_SETUP_OID:?}` / `${PF_WORKTREE:?}` 或发现合同与既有纯模块冲突立即停报 lead。
- Red lines: 不复制 `glob`/`models`/`run-continue` 判定逻辑、不绕过 `audit_accepted` / `auth_failed` / `CHANGES_REQUESTED` 硬闸、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/core + 兼容；builder + src/core + 测试；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 L-001、OP-002、OP-008；拒绝 OP-003、OP-009、OP-012。

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 直接复用 `glob.ts`、`models.ts`、`run-continue.ts` 并用一致性测试锁住同语义。
- Evidence: project ledger L-001；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 纯核绝不写 `console`/`stderr`，全部错误和诊断均通过结构化返回值传递。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=兼容 --limit=6 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 最终全量 `npm run check` 必须完整保留 pre/mid/post `ps` 采样日志。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### Rejected

- OP-003: linked worktree hooks 路径经验；本纯核零 IO 不触碰 git。
- OP-009: 封存临时锁顺序经验；归属 Wave 1B 存储任务。
- OP-012: 预算 reserve/begin/settle 接线经验；归属 Wave 1C 执行层。

## Document impact

- Note: 设计合同 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` 已随 setup 提交 S 冻结；本任务仅交付纯核源码、单测、证据与交付回执，不修改 `README.md`、`docs/DESIGN.md` 或其他文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 `src/cli.ts`、任何既有 `src/core/*` / `src/commands/*` / `tests/*` 或兄弟任务写集。
- [ ] 严禁在 `src/core/scheduler.ts` 或 `src/core/scheduler-router.ts` 中导入 `node:fs`、`node:child_process`、使用壁钟或交叉导入 Wave 1B/1C 模块。
- [ ] 严禁让 `auth_failed` 切换模型、`audit_accepted` 直接进 `completed` 或允许 `CHANGES_REQUESTED` 自动放宽合同。
- [ ] 严禁跳过先红后绿落仓或 OP-008 独占采样，严禁在回执中自称 `ACCEPTED` 或操作 `main`/gate/push。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_SETUP_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_SETUP_OID:?}`。
- Unit/integration: 先红（写测试未实现 exit 1）→ 后绿（`node --test tests/scheduler-core.test.ts` >=28 test exit 0）；定向回归（`glob`/`models`/`run-continue`）；OP-008 独占全量 `/usr/bin/time -p npm run check` exit 0。
- Negative cases: 环依赖、悬空依赖、未覆盖审计、非只读审计、4 形式写集重叠、中置通配符、`auth_failed` 禁切模型、`audit_accepted` 禁直通 `completed`、机械重试超限、返修轮次超限、预算拒单、红线违规。
- Unverified: 与 Wave 1B/1C/Wave 2 的端到端跨模块 CLI 集成（留待 Wave 2 `PF-SCHED-CLI-01` 与 Wave 3 `PF-SCHED-MVP1-AUD` 统一实测）。

## 派单预算

- Effective minutes: 75
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 零 IO 纯状态机与 12 类确定性路由核实现 + >=28 离线测试 + OP-008 独占全量门禁。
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
- question: 是否审签 `PF-SCHED-CORE-01` 并与 `SCHED-CONTRACT.md` 及同批另 4 份任务冻结入 setup 提交 `S` 后三路并行派工？
- options: A（审签迁入冻结 S 并三路并行派发 Wave 1A/1B/1C）/ B（调整 `SCHED-CONTRACT.md` §3 接口或判据后再签收）
- recommendation: A：Wave 1A 零 IO、零交叉导入、写集 0 重叠，可与 1B/1C 真正并行。
- consequence: 签收仅授权离线实现与交付 `READY_FOR_REVIEW`，不替代 Wave 2、Wave 3 独立审计、gate 或 push。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（纯状态机与入队图校验）

- 判据：C1
- 执行角色：builder（可写，仅限 allowed_paths）
- 工具：文件编辑、`node --test`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` §3.1
- 精确命令或发现方法：实现 `src/core/scheduler.ts` 后运行 `node --test --test-name-pattern="C1|state|manifest|graph|replay" tests/scheduler-core.test.ts` 与 `npm run typecheck`
- 预期退出码：exit 0
- 关键输出：全部配置边界、入队图校验、17 态迁移与确定性重放测试通过
- 证据路径：`docs/engineering/evidence/PF-SCHED-CORE-01/C1-state-machine.md`
- 失败时如何记/停：若发现合同与既有纯模块类型冲突立即停报 lead

### C2 执行路线（写集静态互斥与并行筛选）

- 判据：C2
- 执行角色：builder（可写）
- 工具：`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/core/glob.ts`、`src/core/scheduler.ts`、`tests/scheduler-core.test.ts`
- 精确命令或发现方法：运行 `node --test --test-name-pattern="C2|conflict|overlap|claimable" tests/scheduler-core.test.ts`
- 预期退出码：exit 0
- 关键输出：4 种声明形式写集重叠、不支持通配符拒绝与 `selectNextClaimableTasks` 全部通过
- 证据路径：`docs/engineering/evidence/PF-SCHED-CORE-01/C2-writeset-conflicts.md`
- 失败时如何记/停：发现 `glob.ts` 语义疑义时以 `src/core/glob.ts` 源码为准，遇冲突停报 lead

### C3 执行路线（12 类反馈路由与升级单工厂）

- 判据：C3
- 执行角色：builder（可写）
- 工具：`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/core/models.ts`、`src/core/run-continue.ts`、`src/core/scheduler-router.ts`
- 精确命令或发现方法：运行 `node --test --test-name-pattern="C3|route|feedback|escalation" tests/scheduler-core.test.ts`
- 预期退出码：exit 0
- 关键输出：全部 12 类反馈分支、优先级、硬闸与升级解挂校验通过
- 证据路径：`docs/engineering/evidence/PF-SCHED-CORE-01/C3-feedback-router.md`
- 失败时如何记/停：若任一硬闸语义不明立即停报 lead

### C4 执行路线（先红后绿、纯度守卫与 OP-008 独占全量 check）

- 判据：C4
- 执行角色：builder（可写）
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/scheduler-core.test.ts` 与干净工作树
- 精确命令或发现方法：先仅写测试跑 `node --test tests/scheduler-core.test.ts` 存首红日志（exit 1）→ 完成后重跑转绿（exit 0，>=28 test）；跑 `node --test tests/scheduler-core.test.ts tests/glob.test.ts tests/models.test.ts tests/run-continue.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 做 pre/mid/post `ps` 采样确认零并发后独占运行 `/usr/bin/time -p npm run check`
- 预期退出码：首红 exit 1；转绿与定向、静态检查、独占全量 check 全 exit 0
- 关键输出：首红日志、转绿 >=28 pass、静态纯度守卫通过、全量 0 fail 与采样汇总
- 证据路径：`docs/engineering/evidence/PF-SCHED-CORE-01/C4-tests-and-full-check.md`
- 失败时如何记/停：全量遇并发等待独占重跑；遇真实失败停修并原样留证

### C5 执行路线（写集核对、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder（可写）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-CORE-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-CORE-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-SCHED-CORE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-CORE-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-SCHED-CORE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-CORE-01.md --base=${PF_SETUP_OID:?} --json`；通过后于独立分支本地提交
- 预期退出码：全部 exit 0
- 关键输出：仅 5 类允许路径、0 error、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-SCHED-CORE-01/C5-scope-and-delivery.md`
- 失败时如何记/停：越界或机械检查报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-SCHED-CORE-01.md
- Hand off: commit locally on the Wave 1A delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against lead-frozen baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, exact commands and exit codes, unverified items (Wave 2/3 integration left for downstream), deviations
