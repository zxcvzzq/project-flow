---
title: Task Brief - PF-SCHED-STORE-01
doc_type: task_brief
status: prepared
owner: builder-sched-store-01
last_verified: 2026-12-24
verified_against: a5f12d422b028b76a0eae96b81f78a85c0332093
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-SCHED-STORE-01/v1
  content_sha256: 70142351c93fe9848baae290af244af923ce788ebc1cd3150714af6855518d32
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-SCHED-STORE-01 · 离线调度器事件账本、CAS 幂等、租约恢复与全量独占锁

## Task facts

- Task ID: `PF-SCHED-STORE-01`（Wave 1B，与 `PF-SCHED-CORE-01`、`PF-SCHED-BRIDGE-01` 三路并行；待 lead 审签迁入冻结 setup 提交 `S`）
- Role: `builder`（可写，严格限于 allowed_paths 4 类路径）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline H: `main` = `a5f12d422b028b76a0eae96b81f78a85c0332093`（`tree` = `fcb4a511a273a3b8cccd6a75fb3adfcb55b3b273`）
- **实际施工基线 `${PF_SETUP_OID:?}`（冻结 setup `S` 完整 40 位 OID）与独立干净工作树 `${PF_WORKTREE:?}` 由 lead 派工时绑定；本任务书不编造 SHA**。
- Contract authority: `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`（§1、§2、§4）

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格按冻结合同在 allowed_paths 内先红后绿实现、落仓全部原始日志与十节 `READY_FOR_REVIEW` 回执；不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

按 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`（§1、§2、§4）实现调度器持久化与并发互斥层 `src/core/scheduler-store.ts`：包含 append-only 事件账本 `sched-events.jsonl`、跨进程锁与 CAS 乐观并发、同 `eventId` 幂等与冲突拦截、损坏行 fail-closed 报错、任务 claim/lease 租约与死进程恢复检测，以及 OP-008 全量门禁独占槽 `FullCheckExclusiveSlot`。全部文件仅落入显式 `--state-dir`，不导入 Wave 1A/1C 模块，确保独立通过 `npm run typecheck` 与独占 `npm run check`。

## Allowed paths

- `src/core/scheduler-store.ts`（新增：持久化事件账本、CAS 幂等、租约恢复原语与 OP-008 独占槽）
- `tests/scheduler-store.test.ts`（新增：>=20 个离线测试，含真实多子进程并发争用）
- `docs/engineering/evidence/PF-SCHED-STORE-01/**`（本任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-SCHED-STORE-01.md`（本任务十节回执）

## Forbidden paths

- 共享入口与命令层：`src/cli.ts`、`src/commands/**`、`src/tools/**`。
- 同批兄弟模块与测试：`src/core/scheduler.ts`、`src/core/scheduler-router.ts`、`src/core/scheduler-bridge.ts`、`tests/scheduler-core.test.ts`、`tests/scheduler-bridge.test.ts`、`tests/scheduler-e2e.test.ts`。
- 既有核心与测试：`src/core/{lock,atomic,job-journal,managed-job,cli-loop,dual-seat,glob,models,run-continue,run-budget,task-package,progress}.ts`、`tests/{lock,atomic,job-journal,cli,json-contract}.test.ts`。
- 其他受保护目录与文件：`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、全部 5 对任务包/书与兄弟回执/证据、`.git/**`、`.worktrees/**`。

## Non-goals

- 不实现状态机 reducer 或 12 类反馈路由（归属 Wave 1A `PF-SCHED-CORE-01`）。
- 不实现桥接协议、git worktree 或执行器调用（归属 Wave 1C `PF-SCHED-BRIDGE-01`）。
- 不修改 `src/cli.ts`、`src/core/lock.ts`、`src/core/atomic.ts` 或任何既有文件，不新增依赖，不起定时器。

## Frozen technical interfaces & stopping points

1. **Wave 1 并行零交叉导入硬规则**：`src/core/scheduler-store.ts` 仅依赖 Node 内置、`src/core/lock.ts`、`src/core/atomic.ts`、`src/core/job-journal.ts`（`deriveProjectKey`），**严禁导入** `scheduler.ts`、`scheduler-router.ts`、`scheduler-bridge.ts`、`scheduler-exec.ts`；严格使用合同 §4 定义的 `PersistedSchedulerEvent` 字段形状以保证 Wave 2 零强转结构兼容。
2. **必导符号（逐字对齐 `SCHED-CONTRACT.md` §4）**：
   - 常量与错误：`SCHED_STORE_SCHEMA_VERSION = 1`、`FULL_CHECK_LOCK_STALE_MS = 300_000`、`SchedulerStoreError`（11 个稳定错误码：`STATE_DIR_ALREADY_EXISTS`、`STATE_DIR_NOT_INITIALIZED`、`CAS_CONFLICT`、`EVENT_CONFLICT`、`CORRUPT_JOURNAL`、`LOCK_BUSY`、`LEASE_NOT_FOUND`、`LEASE_CONFLICT`、`FULL_CHECK_CONTENDED`、`FULL_CHECK_LOCK_CORRUPT`、`INVALID_STORE_INPUT`）。
   - 存储类与工厂：`initSchedulerStore`、`openSchedulerStore`、`SchedulerStore`（`readMeta`、`readEvents`、`appendEvent`、`writeStateSnapshot`、`writeEscalationFile`、`claimTaskLease`、`renewTaskLease`、`releaseTaskLease`、`listClaimLeases`、`inspectStaleClaims`）。
   - OP-008 独占槽：`acquireFullCheckSlot`、`releaseFullCheckSlot`、`inspectFullCheckSlot`。
3. **安全与锁纪律**：
   - `sched-events.jsonl` 写盘必须在 `withLock(<stateDir>/locks/journal.lock)` 内完成并 `fsyncSync`；
   - `full-check.lock` 必须 `0o600` `O_CREAT | O_EXCL`；损坏锁一律抛 `FULL_CHECK_LOCK_CORRUPT` 绝不静默删；仅同 UID + `!isPidAlive(pid)` + `ageMs >= 300_000` 时允许单次安全回收并在 `handle.reclaimedStale` 记录；释放必验 `token`；
   - 测试中允许注入 `isPidAlive` 与 `probeActiveTestProcs` 实现 100% 离线确定性，且必须包含真实多子进程并发 CAS 与锁争用用例。
4. **硬停止点**：若发现需改动 `src/core/lock.ts` / `atomic.ts` 或 `src/cli.ts`，立即停报 lead，绝不扩权。

## Work items

### C1. Append-only 事件账本、CAS 乐观锁与幂等/损坏容错

实现 `initSchedulerStore`、`openSchedulerStore` 与 `SchedulerStore` 的事件读写、CAS 校验、同 `eventId` 幂等/冲突拦截与截断尾行行号定位报错。

- Evidence: `docs/engineering/evidence/PF-SCHED-STORE-01/C1-event-journal.md`

### C2. 任务 Claim/Lease 租约与崩溃恢复检测原语

实现 `claimTaskLease`、`renewTaskLease`、`releaseTaskLease`、`listClaimLeases` 与只读观测 `inspectStaleClaims`，严格按 `['claim_revoked', 'process_reaped', 'worktree_frozen']` 输出恢复计划与迟到产物隔离标记。

- Evidence: `docs/engineering/evidence/PF-SCHED-STORE-01/C2-claim-lease-recovery.md`

### C3. OP-008 全局全量门禁独占槽

实现 `acquireFullCheckSlot`、`releaseFullCheckSlot`、`inspectFullCheckSlot`（`0o600` `O_EXCL`、外部并发测试探测、仅同 UID + 死 PID + >=300s 单次回收、释放核验 token）。

- Evidence: `docs/engineering/evidence/PF-SCHED-STORE-01/C3-full-check-lock.md`

### C4. 多进程并发测试、先红后绿落仓与 OP-008 独占全量门禁

编写 `tests/scheduler-store.test.ts`（>=20 test，含真实多子进程并发 CAS 与 OP-008 锁争用），留存红→绿原件；跑通定向测试、`typecheck`、`docs:check` 与 OP-008 独占 `npm run check`（pre/mid/post 采样）真实 exit 0。

- Evidence: `docs/engineering/evidence/PF-SCHED-STORE-01/C4-tests-and-full-check.md`

### C5. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅含 4 类允许路径，跑通 `git diff --check` 与 4 项机械自检；提交十节 `READY_FOR_REVIEW` 回执与本地分支。

- Evidence: `docs/engineering/evidence/PF-SCHED-STORE-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `sched-events.jsonl` CAS/幂等/`EVENT_CONFLICT`/`CORRUPT_JOURNAL`（带行号）与原子快照/升级单写入全部按 §4 通过 | docs/engineering/evidence/PF-SCHED-STORE-01/C1-event-journal.md |
| C2 | Claim/Lease 增续释与 `inspectStaleClaims` 准确区分活租约与死 PID/过期租约，严格核验 token 且不误删 | docs/engineering/evidence/PF-SCHED-STORE-01/C2-claim-lease-recovery.md |
| C3 | OP-008 `full-check.lock` `0o600` `O_EXCL` 互斥、外部并发探测、仅同 UID 死 PID >=300s 回收与损坏锁拒绝全通过 | docs/engineering/evidence/PF-SCHED-STORE-01/C3-full-check-lock.md |
| C4 | `tests/scheduler-store.test.ts` >=20 test（含多进程并发争用）先红后绿落仓，定向回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 真实 exit 0 | docs/engineering/evidence/PF-SCHED-STORE-01/C4-tests-and-full-check.md |
| C5 | 写集严格仅 4 类路径，机械自检与 `delivery check --base=${PF_SETUP_OID:?}` 全 exit 0，十节 `READY_FOR_REVIEW` 回执本地提交不碰 main/gate/push | docs/engineering/evidence/PF-SCHED-STORE-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅创建 `src/core/scheduler-store.ts`、`tests/scheduler-store.test.ts`、本包证据目录与回执；严禁改 `src/cli.ts`、`lock.ts`、`atomic.ts` 或兄弟任务文件。
- Transactions and side effects: 所有测试与运行时持久化仅写入系统临时目录或显式 `stateDir`，绝不污染主仓工作树。
- Idempotency and concurrency: 同 `eventId` 同 payload 幂等；多进程并发追加由 `withLock` + CAS 保障零损坏；全量 `npm run check` 严格 OP-008 独占。
- Rejection paths: 缺 lead 绑定 `${PF_SETUP_OID:?}` / `${PF_WORKTREE:?}` 或发现需改既有锁/原子模块立即停报 lead。
- Red lines: 不静默丢弃损坏尾行、不无条件删损坏锁或活进程锁、不交叉导入 Wave 1A/1C、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/core + 测试；exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-009、OP-003；拒绝 L-001、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 指导 C3 全量独占锁设计与 C4 交付前独占全量 check。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-009 (hit: operator; tag 测试)

- Rule: 临时锁文件必须在写 manifest 之后、读取最终快照/自验之前删除（finally 保留兜底），并用真实封存到 verify 的回归测试固定该顺序。
- Why: 锁定 `journal.lock` 与 `full-check.lock` 的 token 核验释放顺序与 `finally` 兜底。
- Evidence: operator ledger OP-009；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-003 (hit: operator; tag 测试)

- Rule: git 在 linked worktree 里执行的是 common hooks（`git rev-parse --git-path hooks`），不是该 worktree 的 git-dir；安装路径必须用 git 实际读取的 hooks 路径，而令牌/授权文件才按 worktree 的 git-dir 分开放。
- Why: 显式分离共享 `stateDir` 账本/全局锁与单 worktree 状态，不混写主仓目录。
- Evidence: operator ledger OP-003；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本存储层直接复用既有 `lock.ts` 与 `atomic.ts`。
- OP-012: 预算 reserve/begin/settle 接线经验；归属 Wave 1C 执行层。

## Document impact

- Note: 设计合同 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` 已随 setup 提交 S 冻结；本任务仅交付存储模块、单测、证据与交付回执，不修改 `README.md` 或其他文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 `src/cli.ts`、`src/core/lock.ts`、`src/core/atomic.ts` 或任何兄弟任务文件。
- [ ] 严禁交叉导入 `scheduler.ts`、`scheduler-router.ts`、`scheduler-bridge.ts` 或 `scheduler-exec.ts`。
- [ ] 严禁静默跳过损坏日志行、严禁删除损坏或活进程的 `full-check.lock`、严禁不验 token 删除租约/锁。
- [ ] 严禁漏留先红后绿日志或 OP-008 采样原件，严禁自称 `ACCEPTED` 或操作 `main`/gate/push。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_SETUP_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_SETUP_OID:?}`。
- Unit/integration: 先红（exit 1）→ 后绿（`node --test tests/scheduler-store.test.ts` >=20 test exit 0，含多子进程真实 CAS 与 OP-008 锁争用）；定向回归（`lock`/`atomic`/`job-journal`）；OP-008 独占 `/usr/bin/time -p npm run check` exit 0。
- Negative cases: 重复 `init`、未 `init` `open`、并发 `CAS_CONFLICT`、同 `eventId` 异 payload `EVENT_CONFLICT`、损坏半行 `CORRUPT_JOURNAL`、错 token 续/释租约、外部测试进程占槽拒绝、损坏/未满 300s/异 UID 锁拒绝回收。
- Unverified: 与 Wave 1A/1C/Wave 2 的端到端 CLI 集成（留待 Wave 2 与 Wave 3 独立审计统一复验）。

## 派单预算

- Effective minutes: 75
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 事件账本 CAS/幂等 + 租约恢复原语 + OP-008 独占槽 + >=20 含多进程并发测试 + 独占全量门禁。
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
- question: 是否审签 `PF-SCHED-STORE-01` 并与 `SCHED-CONTRACT.md` 及同批另 4 份任务冻结入 setup 提交 `S` 后三路并行派工？
- options: A（审签迁入冻结 S 并三路并行派发 Wave 1A/1B/1C）/ B（调整 `SCHED-CONTRACT.md` §4 存储/锁接口后再签收）
- recommendation: A：Wave 1B 与 1A/1C 写集零重叠、零交叉导入，可并行施工并独立验绿。
- consequence: 签收仅授权离线实现与交付 `READY_FOR_REVIEW`，不替代 Wave 2、Wave 3 独立审计、gate 或 push。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（事件账本、CAS 与幂等/损坏容错）

- 判据：C1
- 执行角色：builder（可写）
- 工具：文件编辑、`node --test`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` §4、`src/core/lock.ts`、`src/core/atomic.ts`
- 精确命令或发现方法：运行 `node --test --test-name-pattern="C1|journal|cas|idempotent|corrupt" tests/scheduler-store.test.ts` 与 `npm run typecheck`
- 预期退出码：exit 0
- 关键输出：CAS 冲突、幂等重放、事件冲突与损坏行定位全绿
- 证据路径：`docs/engineering/evidence/PF-SCHED-STORE-01/C1-event-journal.md`
- 失败时如何记/停：若发现需改 `lock.ts`/`atomic.ts` 立即停报 lead

### C2 执行路线（Claim/Lease 租约与崩溃恢复检测）

- 判据：C2
- 执行角色：builder（可写）
- 工具：`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/core/scheduler-store.ts`、`tests/scheduler-store.test.ts`
- 精确命令或发现方法：运行 `node --test --test-name-pattern="C2|lease|claim|stale" tests/scheduler-store.test.ts`
- 预期退出码：exit 0
- 关键输出：租约增/续/释、错 token 拒绝与死 PID/过期检测全绿
- 证据路径：`docs/engineering/evidence/PF-SCHED-STORE-01/C2-claim-lease-recovery.md`
- 失败时如何记/停：测试失败原样留证并修正

### C3 执行路线（OP-008 全局全量门禁独占槽）

- 判据：C3
- 执行角色：builder（可写）
- 工具：`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/core/scheduler-store.ts`、`tests/scheduler-store.test.ts`
- 精确命令或发现方法：运行 `node --test --test-name-pattern="C3|full-check|slot|contended" tests/scheduler-store.test.ts`
- 预期退出码：exit 0
- 关键输出：`0o600` `O_EXCL` 双进程互斥、外部测试探测、同 UID 死 PID >=300s 回收与损坏锁拒绝全绿
- 证据路径：`docs/engineering/evidence/PF-SCHED-STORE-01/C3-full-check-lock.md`
- 失败时如何记/停：失败原样留证并修正

### C4 执行路线（先红后绿、多进程并发与 OP-008 独占全量 check）

- 判据：C4
- 执行角色：builder（可写）
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/scheduler-store.test.ts` 与干净工作树
- 精确命令或发现方法：先仅写测试跑 `node --test tests/scheduler-store.test.ts` 存首红（exit 1）→ 实现后重跑转绿（exit 0，>=20 test）；跑 `node --test tests/scheduler-store.test.ts tests/lock.test.ts tests/atomic.test.ts tests/job-journal.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 做 pre/mid/post `ps` 采样确认零并发后独占运行 `/usr/bin/time -p npm run check`
- 预期退出码：首红 exit 1；转绿与定向、静态检查、独占全量 check 全 exit 0
- 关键输出：首红日志、转绿 >=20 pass、多进程争用通过、全量 0 fail 与采样汇总
- 证据路径：`docs/engineering/evidence/PF-SCHED-STORE-01/C4-tests-and-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（写集核对、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder（可写）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-STORE-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-SCHED-STORE-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-STORE-01.md --base=${PF_SETUP_OID:?} --json`；通过后本地提交
- 预期退出码：全部 exit 0
- 关键输出：仅 4 类允许路径、0 error、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-SCHED-STORE-01/C5-scope-and-delivery.md`
- 失败时如何记/停：越界或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-SCHED-STORE-01.md
- Hand off: commit locally on the Wave 1B delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against lead-frozen baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, exact commands and exit codes, unverified items (Wave 2/3 integration left for downstream), deviations
