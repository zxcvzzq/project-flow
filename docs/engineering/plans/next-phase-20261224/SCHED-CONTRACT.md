# `project-flow` 离线调度器 MVP-1 设计与接口合同（`flow sched`）

- 文档状态：**正式定稿（lead 已审签，冻结于 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`，由 setup 提交 `S` 承载）**
- 权威地位：**`flow sched` MVP-1 实现与独立审计的唯一接口与语义事实源**；所有 Wave 1 / Wave 2 builder 必须严格按本合同导出符号、类型字段、稳定错误码与退出码实现，严禁自行发明冲突语义或修改既有模块。
- 起草席：`agy neon xhigh`（planner，依据负责人 2026-12-23 会话指示担任，不冒充 Astra，不替代 lead 审签、独立审计或 gate）。
- 观察基线：`main` = `a5f12d422b028b76a0eae96b81f78a85c0332093`（`HEAD^{tree}` = `fcb4a511a273a3b8cccd6a75fb3adfcb55b3b273`，clean，与 `origin/main` 一致）。
- 批次目标：把 lead 的日常执行工作（批次入队、并行派单、选/招模型、生成派工输入、拉起 builder / 独立只读 auditor、接收全部成功/失败/超时/退回/歧义反馈并确定性路由至正确处理者）流程化为离线可审计 CLI 闭环；同时严格守住人类治理边界——新需求、改范围、出正式任务与审计材料仍由人类与 lead 商量转 planner、或人类直接与 planner 商量后冻结入队，调度器绝不自行修改合同、放宽判据、扩权写集或自动 `merge`/`gate`/`push`。

---

## 1. 已锁定设计决策（全部定案）

以下六项决策均已由 lead 与负责人定案，为本批次硬约束：

1. **机械失败与审计退修分离**：
   - `mechanical_check_failed`（仅 builder 自检 / `flow delivery check` 失败、尚未送审）：原地退回原 builder 在原 worktree 最小修复，最多 `maxMechanicalRetries = 2` 次；达上限转 `escalated_lead`。
   - 独立审计 `CHANGES_REQUESTED`：无论缺陷是否在原范围内，**一律生成 `EscalationPacket(target: 'planner')`**（经 lead 复核转 planner），由 planner 起草并由 lead 冻结正式 `-REWORK-0N` 任务与审计对后重新入队；`reworkRound >= maxReworkRounds`（默认 `2`）时强制转 `escalated_lead`。调度器永不自行改合同、放宽判据或自动扩权。
2. **三层执行后端并存（全部离线可测）**：
   - `cli-run-task`（默认）：直连既有 `src/commands/run.ts`（`runTask`）与 `models.json` CLI 执行器；
   - `bridge-command`：通过 `pf-sched-bridge.v1` stdin/stdout 单行 JSON 协议桥接外部执行器或 DSH `subagent` 桥接进程（支持 `sync` 与 `async` 模式）；任何未命名 bridge 必须 fail-closed 返回 `failureKind: 'bridge_blocked'`，绝不假成功；
   - `manual-bridge`：将准备完毕的 `DispatchEnvelope` 落盘到 `<state-dir>/outbox/dispatch-<dispatchId>.json` 供人工/lead 摘取交给 DSH `subagent`，结束后经 `flow sched feedback` 回填推进；另提供仅供离线单测使用的 `synthetic-fixture` 替身标识。
   - DSH Web Host 一键派单与升级确认面板（`PF-SCHED-DSH-HOST-01`）留作 MVP-2，不在本批范围。
3. **固定默认运行参数与无轮询纪律**：
   - `maxParallelBuilders = 2`（硬上限 `4`，合法整数 `1..4`）；
   - `maxMechanicalRetries = 2`（合法整数 `0..5`）；
   - `maxReworkRounds = 2`（合法整数 `0..5`）；
   - `maxTransientRetries = 1`（合法整数 `0..3`）；
   - `defaultLeaseTtlMs = 30 * 60 * 1000`（30 分钟，可通过参数注入或测试覆盖）；
   - `activePolls = 0`（构造期固定为 `0`）：仅提供显式单步 `flow sched tick` 推进，零 `setInterval` / `setTimeout` 常驻定时器、零后台守护进程。
4. **五条不可绕过的硬闸**：
   - `audit_accepted`（审计回执 `ACCEPTED_WITH_LIMITATION`）只能迁入 `awaiting_lead_adoption`，绝不自动进入 `completed`，绝不自动执行 `merge`/`gate`/`push`；
   - `auth_failed` 立即停止并转 `escalated_user`，绝不切换候选模型；
   - `quota_exhausted` 记录配额并切换角色池下一未耗尽候选，候选池耗尽时转 `escalated_user`；
   - `output_truncated` 必须调用既有 `src/core/run-continue.ts` 的 `decide()` 判定 `continue_same_session`（进 `resume_pending`）或 `stop`（转 `escalated_lead`）；
   - `budget_denied_or_exhausted` 立即将整批置为 `paused_budget` 并转 `escalated_user`；
   - 任何 `auditor` / `reviewer` 任务无论是否声明 `estimate`，均强制验证解析出的全部候选执行器满足 `executor.readOnly === true`（彻底封闭双席 F1 同类绕过）。
5. **固定 5 任务与三波并行结构**：
   - Wave 1（3 路并行，写集 0 重叠，**模块间零相互 import**）：`PF-SCHED-CORE-01`、`PF-SCHED-STORE-01`、`PF-SCHED-BRIDGE-01`；
   - Wave 2（唯一 `src/cli.ts` 写者）：`PF-SCHED-CLI-01`；
   - Wave 3（整批统一独立只读审计）：`PF-SCHED-MVP1-AUD`。
6. **文档与写集纪律**：
   - 本合同由 lead 审签并冻结于 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`；
   - 本批不修改根目录 `README.md`、`docs/DESIGN.md`、`package.json`、`plugin/**`、`skills/**` 或任何既有测试文件；不新增任何第三方依赖。

---

## 2. 仓库既有模块精确复用清单（遵守 L-001，严禁复制判定逻辑）

以下导出符号均已在基线 `a5f12d422b028b76a0eae96b81f78a85c0332093` 源码中核实存在：

| 复用域 | 既有文件 | 精确导出符号 | 复用者 | IO 属性 |
|---|---|---|---|---|
| 路径写集匹配 | `src/core/glob.ts` | `normalizePath`, `classifyPathDeclaration`, `isSupportedPathDeclaration`, `findUnsupportedPathDeclarations`, `matchPathDeclaration`, `matchesAny` | Wave 1A (`scheduler.ts`) | 纯函数零 IO |
| 模型配置与失败分类 | `src/core/models.ts` | `parseModelsConfig`, `resolveRoleProfile`, `resolveProfile`, `classifyFailure`, `DEFAULT_QUOTA_PATTERNS`, `DEFAULT_AUTH_PATTERNS`, `FailureKind`, `ModelsConfig` | Wave 1A (`scheduler-router.ts`)、Wave 1C (`scheduler-exec.ts`) | 纯函数零 IO |
| 同会话续跑判定 | `src/core/run-continue.ts` | `decide`, `validateState`, `validateObservation`, `RunContinueState`, `RunObservation`, `ContinueDecision` | Wave 1A (`scheduler-router.ts`) | 纯函数零 IO |
| 任务包解析与角色合同 | `src/core/task-package.ts` | `parseTaskPackageJson`, `isReadOnlyTaskRole`, `taskReceiptPath`, `TaskPackageCommon`, `TaskRole` | Wave 1A、Wave 1C | 纯函数零 IO |
| 计划任务引用提取 | `src/core/progress.ts` | `extractTaskRefsFromPlanText` | Wave 1C (`scheduler-exec.ts`) | 纯函数零 IO |
| 规划准入校验 | `src/core/planner-intake.ts` | `parsePlannerIntakeSnapshot`, `projectPlannerIntake`, `PlannerIntakeReport` | Wave 1C (`scheduler-exec.ts`) | 纯函数零 IO |
| 作者预检纯核与验证器 | `src/core/task-preflight.ts`, `src/commands/task.ts` | `preflightTaskPackage`, `mergeTaskPreflightFrozenInputs`, `isSafeFrozenInputPath`, `validateTaskFile` | Wave 1C (`scheduler-exec.ts`) | 只读（不写 stdout） |
| 交付 4 合 1 机械总检 | `src/commands/delivery-check.ts` | `runDeliveryCheck`, `DeliveryCheckRunResult` | Wave 1C (`scheduler-exec.ts`) | 只读（不写 stdout） |
| 派工 Prompt 组装 | `src/commands/dispatch.ts` | `buildDispatchPrompt`, `receiptPathFor` | Wave 1C (`scheduler-exec.ts`) | 仅在 `--out` 写文件 |
| 单任务执行器 | `src/commands/run.ts` | `runTask`, `serializeRunResult`, `RunOptions`, `RunResult` | Wave 1C (`scheduler-exec.ts`) | 写外部 runner-ledger |
| 预算预占与最坏结算 | `src/commands/run-budget.ts`, `src/core/run-budget.ts` | `resolveRunBudget`, `reserveRunBudgetAttempt`, `settleRunBudgetAttempt`, `runBudgetRequestId` | Wave 1C (`scheduler-exec.ts`) | 显式预算账本锁写 |
| 双席 git/快照/审计结论 | `src/core/dual-seat.ts` | `parseReviewConclusion`, `isDualSeatReviewDecision`, `snapshotWorktree`, `diffSnapshots`, `gitRun`, `gitOut`, `gitHeadOf`, `gitIsAncestor`, `gitWorktreeClean`, `gitWorktreeRootOf`, `sha256Bytes`, `sha256FileOrNull`, `DUAL_SEAT_REVIEW_DECISIONS` | Wave 1C (`scheduler-exec.ts`) | 本地 git/fs 只读 |
| 跨进程锁与原子写盘 | `src/core/lock.ts`, `src/core/atomic.ts`, `src/core/job-journal.ts` | `withLock`, `LockError`, `writeFileAtomic`, `deriveProjectKey`, `resolveProjectKey` | Wave 1B (`scheduler-store.ts`) | 仅写 `<state-dir>` |
| DSH 禁连端口常量 | `src/core/job-dsh-transport.ts` | `FORBIDDEN_HOST_PORTS` (`[8787, 8812]`) | Wave 1C (`scheduler-bridge.ts`) | 常量 |

> **Wave 1 并行零交叉导入硬规则（关键架构约定）**：
> Wave 1A（`PF-SCHED-CORE-01`）、Wave 1B（`PF-SCHED-STORE-01`）、Wave 1C（`PF-SCHED-BRIDGE-01`）在同一冻结 setup 提交 `S` 上**三路并行开工**，且各自必须在独立分支通过 `npm run typecheck` 与 `npm run check`。因此：
> - Wave 1A（`src/core/scheduler.ts`、`src/core/scheduler-router.ts`）**严禁 import** `scheduler-store.ts`、`scheduler-bridge.ts`、`scheduler-exec.ts`，且严禁 import `node:fs` / `node:child_process` / `src/core/dual-seat.ts`（保持 100% 纯函数零 IO）；
> - Wave 1B（`src/core/scheduler-store.ts`）**严禁 import** `scheduler.ts`、`scheduler-router.ts`、`scheduler-bridge.ts`、`scheduler-exec.ts`；必须严格采用本合同 §4 定义的结构化兼容类型 `PersistedSchedulerEvent` / `ClaimLeaseRecord` / `FullCheckLockRecord`；
> - Wave 1C（`src/core/scheduler-bridge.ts`、`src/commands/scheduler-exec.ts`）**严禁 import** `scheduler.ts`、`scheduler-router.ts`、`scheduler-store.ts`；必须严格采用本合同 §5 定义的线缆与执行类型；
> - Wave 2（`PF-SCHED-CLI-01` 的 `src/commands/scheduler.ts`）在 Wave 1 三包合入集成基线 `S_W2` 后同时 import Wave 1A、1B、1C 并完成零强转类型装配。

---

## 3. Wave 1A 合同：纯状态机、写集互斥与 12 类反馈路由

### 3.1 `src/core/scheduler.ts` 精确导出符号与类型

```ts
export const SCHED_SCHEMA_VERSION = 1 as const;
export const SCHED_ENQUEUE_KIND = 'project-flow-sched-enqueue' as const;
export const SCHED_ESCALATION_KIND = 'project-flow-sched-escalation' as const;

export const DEFAULT_SCHED_CONFIG = {
  maxParallelBuilders: 2,
  maxParallelBuildersCap: 4,
  maxMechanicalRetries: 2,
  maxReworkRounds: 2,
  maxTransientRetries: 1,
  defaultLeaseTtlMs: 30 * 60 * 1000,
  activePolls: 0,
} as const;

export type SchedulerTaskStatus =
  | 'queued'
  | 'admitted'
  | 'claimed'
  | 'running_builder'
  | 'resume_pending'
  | 'builder_delivered'
  | 'preflight_checking'
  | 'rework_pending'
  | 'running_auditor'
  | 'audit_delivered'
  | 'awaiting_lead_adoption'
  | 'completed'
  | 'escalated_planner'
  | 'escalated_lead'
  | 'escalated_user'
  | 'failed_terminal'
  | 'cancelled';

export type SchedulerBatchStatus =
  | 'initialized'
  | 'active'
  | 'paused_budget'
  | 'paused_escalation'
  | 'awaiting_lead_adoption'
  | 'completed'
  | 'cancelled';

export type SchedulerRole = 'builder' | 'ops' | 'auditor' | 'reviewer';
export type EnqueueOrigin = 'lead-after-owner-discussion' | 'owner-with-planner';

export interface SchedulerConfig {
  maxParallelBuilders: number;      // 1..4，默认 2
  maxMechanicalRetries: number;     // 0..5，默认 2
  maxReworkRounds: number;          // 0..5，默认 2
  maxTransientRetries: number;      // 0..3，默认 1
  defaultLeaseTtlMs: number;        // 正整数毫秒，默认 1800000
  activePolls: 0;                   // 永远为 0
}

export interface EnqueueAuditPair {
  auditorTaskId: string;
  targetTaskIds: string[];
}

export interface EnqueueManifest {
  schemaVersion: 1;
  kind: 'project-flow-sched-enqueue';
  batchId: string;
  origin: EnqueueOrigin;
  approvalRef: string;
  approvedPlanSha256: string;       // 64 位小写 hex
  setupCommit: string;              // 40 位小写 hex Git commit OID
  planPath: string;                 // 仓库相对路径，不含 ..
  intakeSnapshotPath?: string;      // 可选：交由 projectPlannerIntake 核验
  taskIds: string[];                // 非空去重有序列表
  auditPairs: EnqueueAuditPair[];   // 覆盖所有 builder/ops 任务
}

export interface SchedulerTaskDescriptor {
  id: string;
  role: SchedulerRole;
  readOnly: boolean;
  dependsOn: string[];
  allowedPaths: string[];
  forbiddenPaths: string[];
  taskPath: string;
  bookPath: string;
  receiptPath: string;
  auditTargets?: string[];          // 仅 auditor/reviewer
}

export interface WriteSetConflictEdge {
  taskA: string;                    // 字典序较小 ID
  taskB: string;                    // 字典序较大 ID
  overlappingRules: Array<{ pathA: string; pathB: string; reason: string }>;
}

export interface SchedulerClaimState {
  claimId: string;
  dispatchId: string;
  ownerId: string;
  ownerPid: number;
  workdir: string;
  acquiredAt: string;
  leaseExpiresAt: string;
  backend: 'cli-run-task' | 'bridge-command' | 'manual-bridge' | 'synthetic-fixture';
  profile: string;
  modelHint: string | null;
  sessionId: string | null;
}

export interface SchedulerTaskState {
  descriptor: SchedulerTaskDescriptor;
  status: SchedulerTaskStatus;
  attempt: number;
  mechanicalRetryCount: number;
  reworkRound: number;
  transientRetryCount: number;
  continuationCount: number;
  exhaustedModels: string[];
  activeClaim: SchedulerClaimState | null;
  resumeSessionId: string | null;
  deliveryCommit: string | null;
  deliveryTree: string | null;
  receiptPath: string | null;
  auditConclusion: 'ACCEPTED_WITH_LIMITATION' | 'CHANGES_REQUESTED' | 'BLOCKED' | null;
  openEscalationId: string | null;
  quarantinedDispatches: string[];
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  updatedAt: string | null;
}

export interface EscalationActionHint {
  code:
    | 'supply_rework_package'
    | 'update_approval_and_plan'
    | 'fix_auth_and_resume'
    | 'topup_budget_and_resume'
    | 'adopt_and_close'
    | 'cancel_task'
    | 'manual_override';
  description: string;
}

export type EscalationTarget = 'planner' | 'lead' | 'user';

export type EscalationTrigger =
  | 'scope_ambiguous_or_change_required'
  | 'contract_conflict'
  | 'rework_cap_reached'
  | 'mechanical_retry_cap_reached'
  | 'quota_pool_exhausted'
  | 'auth_required'
  | 'budget_denied_or_exhausted'
  | 'audit_blocked'
  | 'audit_changes_requested_needs_rework_package'
  | 'write_boundary_or_redline_violation'
  | 'lead_adoption_required'
  | 'unrecoverable_crash_or_dirty_state';

export interface EscalationPacket {
  schemaVersion: 1;
  kind: 'project-flow-sched-escalation';
  escalationId: string;
  batchId: string;
  taskId: string;
  target: EscalationTarget;
  trigger: EscalationTrigger;
  summary: string;
  evidenceRefs: string[];
  suggestedActions: EscalationActionHint[];
  resumeCommandHint: string;
  createdAt: string;
  status: 'open' | 'resolved' | 'cancelled';
  resolution?: {
    code: EscalationActionHint['code'];
    note: string;
    resolvedBy: string;
    resolvedAt: string;
    reworkBatchId?: string;
  };
}

export type SchedulerEventType =
  | 'scheduler_initialized'
  | 'batch_enqueued'
  | 'task_claimed'
  | 'dispatch_started'
  | 'builder_delivered'
  | 'mechanical_check_passed'
  | 'mechanical_check_failed'
  | 'quota_exhausted'
  | 'auth_failed'
  | 'resume_scheduled'
  | 'transient_failure_requeued'
  | 'auditor_started'
  | 'audit_delivered'
  | 'escalation_opened'
  | 'escalation_resolved'
  | 'claim_revoked'
  | 'process_reaped'
  | 'worktree_frozen'
  | 'late_artifact_quarantined'
  | 'batch_paused_budget'
  | 'redline_violation'
  | 'task_completed'
  | 'task_cancelled'
  | 'batch_cancelled';

export interface SchedulerEvent {
  schemaVersion: 1;
  eventId: string;
  seq: number;                      // 从 1 严格单调递增
  stateVersion: number;             // 等于 seq，供 CAS 校验
  at: string;                       // ISO-8601 时间戳（由调用方注入，纯核绝不读壁钟）
  type: SchedulerEventType;
  payload: Record<string, unknown>;
}

export interface SchedulerState {
  schemaVersion: 1;
  stateVersion: number;
  activePolls: 0;
  repoDir: string;
  projectKey: string;
  config: SchedulerConfig;
  batchId: string | null;
  batchStatus: SchedulerBatchStatus;
  setupCommit: string | null;
  approvalRef: string | null;
  planPath: string | null;
  approvedPlanSha256: string | null;
  taskOrder: string[];
  tasks: Record<string, SchedulerTaskState>;
  conflictEdges: WriteSetConflictEdge[];
  escalations: Record<string, EscalationPacket>;
  appliedEventIds: Record<string, string>; // eventId -> payload canonical digest
}
```

#### 精确导出函数与错误类（`src/core/scheduler.ts`）

- `export class SchedulerCoreError extends Error { readonly code: SchedulerCoreErrorCode; readonly details?: Record<string, unknown>; }`
  - 稳定 `code` 枚举：`'INVALID_MANIFEST' | 'INVALID_CONFIG' | 'INVALID_EVENT' | 'INVALID_TRANSITION' | 'EVENT_SEQ_MISMATCH' | 'EVENT_CONFLICT' | 'DAG_CYCLE' | 'DANGLING_DEPENDENCY' | 'UNCOVERED_AUDIT_TARGET' | 'NON_READONLY_AUDITOR' | 'UNSUPPORTED_PATH_DECLARATION' | 'UNKNOWN_TASK' | 'UNKNOWN_ESCALATION' | 'WRITE_SET_CONFLICT'`
- `export function normalizeSchedulerConfig(input?: Partial<SchedulerConfig>): SchedulerConfig`（强制 `maxParallelBuilders` ∈ `[1, 4]`、`maxMechanicalRetries` ∈ `[0, 5]`、`maxReworkRounds` ∈ `[0, 5]`、`activePolls === 0`，越界抛 `INVALID_CONFIG`）
- `export function parseEnqueueManifest(raw: unknown): EnqueueManifest`（校验全部字段、64 位小写 hex `approvedPlanSha256`、40 位小写 hex `setupCommit`、安全相对 `planPath`、去重非空 `taskIds`、非空 `auditPairs`）
- `export function validateBatchGraphAndCoverage(tasks: readonly SchedulerTaskDescriptor[], auditPairs: readonly EnqueueAuditPair[]): { ok: true; topologicalOrder: string[] }`（校验 DAG 无环、无悬空依赖、所有 `builder`/`ops` 均被 `readOnly: true` 的 `auditor`/`reviewer` 覆盖、审计任务 `dependsOn` 包含其全部 `targetTaskIds`，违规抛 `DAG_CYCLE` / `DANGLING_DEPENDENCY` / `UNCOVERED_AUDIT_TARGET` / `NON_READONLY_AUDITOR`）
- `export function pathsMayOverlap(ruleA: string, ruleB: string): { overlaps: boolean; reason: string }`（基于 `src/core/glob.ts` 的 `normalizePath` + `classifyPathDeclaration` 对全部 4 种合法声明形式 `exact` / `recursive (<dir>/**)` / `children (<dir>/*)` / `suffix (<dir>/<prefix>*)` 做对称精确静态交集判断；遇不支持通配符直接抛 `UNSUPPORTED_PATH_DECLARATION`）
- `export function detectWriteSetConflicts(tasks: readonly SchedulerTaskDescriptor[]): WriteSetConflictEdge[]`（仅对可写角色 `builder`/`ops` 两两检测 `allowedPaths` 是否相交；确定性按 `(taskA, taskB)` 字典序排序）
- `export function createInitialSchedulerState(input: { repoDir: string; projectKey: string; config?: Partial<SchedulerConfig> }): SchedulerState`
- `export function applySchedulerEvent(state: SchedulerState, event: SchedulerEvent): SchedulerState`（不可变纯函数；校验 `seq === state.stateVersion + 1`、`stateVersion === seq`、合法状态迁移；禁止 `audit_delivered` 直接转 `completed`；禁止 `claimed` 任务与运行中任务存在写集冲突）
- `export function replaySchedulerEvents(events: readonly SchedulerEvent[]): SchedulerState`（重放并保证相同输入得到字节完全一致的 `SchedulerState`）
- `export function selectNextClaimableTasks(state: SchedulerState): SchedulerTaskDescriptor[]`（严格受 `batchStatus === 'active'`、`activeBuilders.length < config.maxParallelBuilders`、全部前置依赖已满足——对 builder 为前置 `completed` 或（同批前序波次已通过机械预检并由配置允许时仅按 DAG）、对 auditor 为所有 `auditTargets` 均已 `builder_delivered` 且机械预检通过、且与当前运行中及本轮已选 builder 写集 0 重叠；按 `taskOrder` 确定性返回）

### 3.2 `src/core/scheduler-router.ts` 精确导出符号与 12 类确定性路由表

```ts
export type FeedbackKind =
  | 'builder_delivered_ok'
  | 'mechanical_check_failed'
  | 'quota_exhausted'
  | 'auth_failed'
  | 'output_truncated'
  | 'timeout_or_transient_network'
  | 'audit_accepted'
  | 'audit_changes_requested_in_scope'
  | 'scope_ambiguous_or_change_required'
  | 'audit_blocked'
  | 'budget_denied_or_exhausted'
  | 'write_boundary_or_redline_violation';

export type RouteTarget =
  | 'auditor'
  | 'builder'
  | 'model_router'
  | 'same_executor_resume'
  | 'planner'
  | 'lead'
  | 'user';

export interface DispatchFeedbackInput {
  taskId: string;
  dispatchId: string;
  at: string;
  role: SchedulerRole;
  exitCode: number | null;
  timedOut?: boolean;
  networkError?: boolean;
  stdoutSnippet?: string;
  stderrSnippet?: string;
  quotaPatterns?: readonly string[];
  authPatterns?: readonly string[];
  deliveryCommit?: string | null;
  deliveryTree?: string | null;
  receiptPath?: string | null;
  mechanicalCheck?: { ok: boolean; findings: Array<{ code: string; message: string }> } | null;
  auditConclusion?: 'ACCEPTED_WITH_LIMITATION' | 'CHANGES_REQUESTED' | 'BLOCKED' | null;
  auditFindings?: Array<{ severity: string; message: string }>;
  scopeAmbiguousReason?: string | null;
  budgetDenied?: { code: string; message: string } | null;
  redlineViolation?: { code: string; message: string; changedPaths?: string[] } | null;
  runContinueState?: RunContinueState | null;
  runContinueObservation?: RunObservation | null;
  availableFallbackModels?: readonly string[];
  evidenceRefs?: readonly string[];
  stateDirHint?: string;
}

export interface RoutingDecision {
  feedbackKind: FeedbackKind;
  routeTarget: RouteTarget;
  nextTaskStatus: SchedulerTaskStatus;
  nextBatchStatus: SchedulerBatchStatus;
  switchModelTo: string | null;     // 仅 quota_exhausted 且有剩余候选时非 null；auth_failed 永远为 null
  resumeSessionId: string | null;   // 仅 output_truncated/transient 且允许续跑时非 null
  reworkFindings?: Array<{ code: string; message: string }>;
  escalation: EscalationPacket | null;
  pauseBatch: boolean;
  isolateWorktree: boolean;
  reason: string;
}
```

#### 精确导出函数（`src/core/scheduler-router.ts`）

- `export function classifyDispatchFeedback(input: DispatchFeedbackInput): { kind: FeedbackKind; reason: string; continueDecision?: ContinueDecision }`
  - **严格优先级**（高危优先，避免被低危信号掩盖）：
    1. `redlineViolation` 非空 → `'write_boundary_or_redline_violation'`
    2. `budgetDenied` 非空 → `'budget_denied_or_exhausted'`
    3. `scopeAmbiguousReason` 非空 → `'scope_ambiguous_or_change_required'`
    4. `classifyFailure(stdout+stderr, quotaPatterns, authPatterns) === 'auth'` → `'auth_failed'`（绝不先判 quota）
    5. `classifyFailure(...) === 'quota'` → `'quota_exhausted'`
    6. 存在 `runContinueState` 与 `runContinueObservation` 且 `decide(state, obs)` 返回 `classification === 'output_truncated'` → `'output_truncated'`（直接复用 `src/core/run-continue.ts` 的 `decide()`，零重写）
    7. `timedOut === true || networkError === true` → `'timeout_or_transient_network'`
    8. `role === 'auditor' || role === 'reviewer'`：按 `auditConclusion` 映射到 `'audit_accepted'` / `'audit_changes_requested_in_scope'` / `'audit_blocked'`（未知或缺失结论 → `'audit_blocked'`）
    9. `mechanicalCheck !== null && mechanicalCheck.ok === false` → `'mechanical_check_failed'`
    10. `exitCode === 0 && deliveryCommit != null && mechanicalCheck?.ok === true` → `'builder_delivered_ok'`
    11. 其余非 0 异常 → `'timeout_or_transient_network'`（受 `maxTransientRetries` 约束，超限升 lead）
- `export function buildEscalationPacket(input: { batchId: string; taskId: string; target: EscalationTarget; trigger: EscalationTrigger; summary: string; evidenceRefs: readonly string[]; suggestedActions: readonly EscalationActionHint[]; stateDirHint?: string; createdAt: string; seqHint?: number }): EscalationPacket`
- `export function routeSchedulerFeedback(state: SchedulerState, input: DispatchFeedbackInput): RoutingDecision`（完整覆盖全部 12 类路由与上限判断，强制遵守 §1 全部硬闸）
- `export function validateEscalationResolution(state: SchedulerState, escalationId: string, resolution: { code: EscalationActionHint['code']; note: string; resolvedBy: string; resolvedAt: string; reworkBatchId?: string }): { nextTaskStatus: SchedulerTaskStatus; nextBatchStatus: SchedulerBatchStatus; clearExhaustedModels: boolean }`

---

## 4. Wave 1B 合同：事件账本、CAS/幂等、Claim/Lease 恢复与 OP-008 独占锁

### 4.1 `src/core/scheduler-store.ts` 精确导出符号与类型

> **零交叉导入要求**：本文件仅依赖 Node 内置模块、`src/core/lock.ts`、`src/core/atomic.ts`、`src/core/job-journal.ts`（`deriveProjectKey`），绝不导入 `scheduler.ts` / `scheduler-router.ts` / `scheduler-bridge.ts`。

```ts
export const SCHED_STORE_SCHEMA_VERSION = 1 as const;
export const FULL_CHECK_LOCK_STALE_MS = 300_000; // 300 秒死进程安全回收阈值

export type SchedulerStoreErrorCode =
  | 'STATE_DIR_ALREADY_EXISTS'
  | 'STATE_DIR_NOT_INITIALIZED'
  | 'CAS_CONFLICT'
  | 'EVENT_CONFLICT'
  | 'CORRUPT_JOURNAL'
  | 'LOCK_BUSY'
  | 'LEASE_NOT_FOUND'
  | 'LEASE_CONFLICT'
  | 'FULL_CHECK_CONTENDED'
  | 'FULL_CHECK_LOCK_CORRUPT'
  | 'INVALID_STORE_INPUT';

export class SchedulerStoreError extends Error {
  readonly code: SchedulerStoreErrorCode;
  readonly path?: string;
  readonly lineNumber?: number;
  readonly details?: Record<string, unknown>;
}

/** 与 Wave 1A SchedulerEvent 结构完全兼容（TypeScript 结构可赋值） */
export interface PersistedSchedulerEvent {
  schemaVersion: 1;
  eventId: string;
  seq: number;
  stateVersion: number;
  at: string;
  type: string;
  payload: Record<string, unknown>;
}

export interface AppendEventInput {
  eventId: string;
  type: string;
  at: string;
  payload: Record<string, unknown>;
  expectedStateVersion: number;
}

export interface AppendEventResult {
  action: 'appended' | 'idempotent';
  event: PersistedSchedulerEvent;
  stateVersion: number;
}

export interface ClaimLeaseRecord {
  schemaVersion: 1;
  claimId: string;
  dispatchId: string;
  taskId: string;
  ownerId: string;
  ownerPid: number;
  workdir: string;
  acquiredAt: string;
  renewedAt: string;
  leaseExpiresAt: string;
  token: string;
}

export interface StaleClaimRecoveryItem {
  claim: ClaimLeaseRecord;
  reason: 'pid_dead' | 'lease_expired' | 'pid_dead_and_expired';
  steps: ['claim_revoked', 'process_reaped', 'worktree_frozen'];
  quarantineLateOutput: boolean;
}

export interface FullCheckLockRecord {
  schemaVersion: 1;
  pid: number;
  uid: number;
  ownerId: string;
  taskId: string;
  token: string;
  acquiredAt: string;
}

export interface FullCheckSlotHandle {
  lockPath: string;
  record: FullCheckLockRecord;
  reclaimedStale: FullCheckLockRecord | null;
}

export interface FullCheckSlotInspection {
  locked: boolean;
  lockPath: string;
  record: FullCheckLockRecord | null;
  corrupt: boolean;
  pidAlive: boolean | null;
  ageMs: number | null;
}
```

#### 持久化目录布局（全部位于显式 `--state-dir` 内，绝不污染主仓工作树）

- `<state-dir>/meta.json`：初始化元数据 `{ schemaVersion: 1, repoDir, projectKey, config, createdAt }`（原子写盘）
- `<state-dir>/sched-events.jsonl`：append-only 唯一事实源，每行单行 JSON + `\n`，追加后 `fsyncSync`
- `<state-dir>/state.json`：可选只读缓存快照（由 `writeStateSnapshot` 原子写盘，永远可由 `sched-events.jsonl` 完整重建）
- `<state-dir>/claims/<taskId>.claim.json`：活跃租约文件（`0o600` 原子写盘）
- `<state-dir>/locks/journal.lock`：账本写入互斥锁（经 `withLock`）
- `<state-dir>/locks/full-check.lock`：OP-008 全局全量门禁独占槽（`0o600` `O_CREAT | O_EXCL`）
- `<state-dir>/escalations/<escalationId>.json`：升级单持久化文件（原子写盘）
- `<state-dir>/outbox/dispatch-<dispatchId>.json`：`manual-bridge` 派单信封（由 Wave 1C/Wave 2 写）
- `<state-dir>/prompts/<dispatchId>.md`：落盘派工提示词

#### 精确导出函数与类（`src/core/scheduler-store.ts`）

- `export function initSchedulerStore(input: { stateDir: string; repoDir: string; projectKey?: string; config: Record<string, unknown>; now: string; initialEvent?: { eventId: string; payload: Record<string, unknown> } }): SchedulerStore`（若 `<state-dir>/meta.json` 或 `sched-events.jsonl` 已存在则抛 `STATE_DIR_ALREADY_EXISTS`，绝不覆盖）
- `export function openSchedulerStore(stateDir: string): SchedulerStore`（不存在抛 `STATE_DIR_NOT_INITIALIZED`）
- `export class SchedulerStore`:
  - `readMeta(): { schemaVersion: 1; repoDir: string; projectKey: string; config: Record<string, unknown>; createdAt: string }`
  - `readEvents(): PersistedSchedulerEvent[]`（逐行严格 JSON 校验 + `seq` 连续性校验；任何损坏/截断尾行抛 `CORRUPT_JOURNAL` 并附 `lineNumber`，绝不静默丢行）
  - `appendEvent(input: AppendEventInput): AppendEventResult`（在 `withLock(journal.lock)` 内读取最新事件并检查：① 若 `eventId` 已存在且 canonical payload 摘要相同 → 返回 `{ action: 'idempotent', ... }` 不写盘；② 若 `eventId` 已存在但 payload 不同 → 抛 `EVENT_CONFLICT`；③ 若 `expectedStateVersion !== currentStateVersion` → 抛 `CAS_CONFLICT`；④ 否则写入 `seq = current + 1, stateVersion = current + 1` 并 `fsyncSync`）
  - `writeStateSnapshot(snapshot: Record<string, unknown>): string`（经 `writeFileAtomic` 写 `state.json`）
  - `writeEscalationFile(escalationId: string, packet: Record<string, unknown>): string`
  - `claimTaskLease(input: { claimId: string; dispatchId: string; taskId: string; ownerId: string; ownerPid: number; workdir: string; now: string; leaseTtlMs: number }): ClaimLeaseRecord`（`withLock` 保护，已有未释放同任务租约抛 `LEASE_CONFLICT`）
  - `renewTaskLease(input: { taskId: string; token: string; now: string; leaseTtlMs: number }): ClaimLeaseRecord`
  - `releaseTaskLease(input: { taskId: string; token: string }): boolean`（核验 `token` 匹配才删除，避免误删新租约）
  - `listClaimLeases(): ClaimLeaseRecord[]`
  - `inspectStaleClaims(options: { now: string; isPidAlive?: (pid: number) => boolean }): StaleClaimRecoveryItem[]`（纯观测不删文件；支持注入 `isPidAlive` 离线测试死 PID 与过期租约）
- OP-008 全局全量门禁独占槽 API：
  - `export function acquireFullCheckSlot(input: { stateDir: string; ownerId: string; taskId: string; nowMs?: number; pid?: number; uid?: number; isPidAlive?: (pid: number) => boolean; probeActiveTestProcs?: () => string[] }): FullCheckSlotHandle`
    - 顺序：① 先调 `probeActiveTestProcs`（若返回非空外部并发测试进程列表立即抛 `FULL_CHECK_CONTENDED`）；② 尝试 `openSync(lockPath, O_CREAT | O_EXCL | O_WRONLY, 0o600)` 写 `FullCheckLockRecord`；③ 若 `EEXIST`，读取既有锁记录：损坏锁抛 `FULL_CHECK_LOCK_CORRUPT`（绝不自动删）；活进程/异 UID/未满 `FULL_CHECK_LOCK_STALE_MS` (300s) 一律抛 `FULL_CHECK_CONTENDED`；仅当同 UID + `!isPidAlive(record.pid)` + `ageMs >= 300_000` 时允许单次安全回收并把旧记录挂在 `reclaimedStale` 返回。
  - `export function releaseFullCheckSlot(handle: FullCheckSlotHandle): { released: boolean; reason?: string }`（仅当锁文件内 `token === handle.record.token` 时 `unlinkSync`，绝不误删他人锁）
  - `export function inspectFullCheckSlot(stateDir: string, options?: { nowMs?: number; isPidAlive?: (pid: number) => boolean }): FullCheckSlotInspection`

---

## 5. Wave 1C 合同：执行后端协议（`pf-sched-bridge.v1`）与本地隔离执行编排

### 5.1 `src/core/scheduler-bridge.ts` 精确导出符号与协议契约

> **零交叉导入要求**：仅依赖 Node 内置模块、`src/core/atomic.ts`、`src/core/job-dsh-transport.ts`（`FORBIDDEN_HOST_PORTS`），绝不导入 `scheduler.ts` / `scheduler-router.ts` / `scheduler-store.ts`。

```ts
export const SCHED_BRIDGE_PROTOCOL = 'pf-sched-bridge.v1' as const;
export const SCHED_BRIDGE_ENV = 'FLOW_SCHED_BRIDGE_CMD' as const;
export const SCHED_BRIDGE_MAX_SNIPPET_BYTES = 4096;

export type BackendKind = 'cli-run-task' | 'bridge-command' | 'manual-bridge' | 'synthetic-fixture';

export type DispatchFailureKind =
  | 'none'
  | 'quota'
  | 'auth'
  | 'timeout'
  | 'network'
  | 'runtime'
  | 'bridge_blocked';

export interface DispatchEnvelope {
  schemaVersion: 1;
  protocol: 'pf-sched-bridge.v1';
  dispatchId: string;
  batchId: string;
  taskId: string;
  role: 'builder' | 'ops' | 'auditor' | 'reviewer';
  readOnly: boolean;                // auditor/reviewer 强制 true
  workdir: string;
  setupCommit: string;              // 40 位小写 hex
  targetCommit?: string;            // 仅 auditor/reviewer: 40 位小写 hex D OID
  taskPath: string;
  bookPath: string;
  promptPath: string;
  promptSha256: string;             // 64 位小写 hex
  receiptPath: string;
  profile: string;
  modelHint: string | null;
  resumeSessionId: string | null;
  timeoutMs: number;
  maxFullCheckExclusive: boolean;
}

export interface DispatchOutcome {
  schemaVersion: 1;
  dispatchId: string;
  transport: BackendKind;
  executorLabel: string;
  modelServed: string | null;
  sessionId: string | null;
  exitCode: number | null;
  signal: string;
  timedOut: boolean;
  failureKind: DispatchFailureKind;
  stdoutSnippet: string;            // 截断 <= 4096 字节
  stderrSnippet: string;            // 截断 <= 4096 字节
  receiptPresent: boolean;
  deliveryCommit: string | null;
  usage: { elapsedMs: number | null; tokens: number | null; turns: number | null } | null;
}

export interface BridgeAck {
  schemaVersion: 1;
  protocol: 'pf-sched-bridge.v1';
  dispatchId: string;
  accepted: boolean;
  mode: 'sync' | 'async';
  outcome?: DispatchOutcome;        // mode === 'sync' 且 accepted === true 时必填
  sessionRef?: string;              // mode === 'async' 且 accepted === true 时必填
  reason?: string;
}

export class SchedulerBridgeError extends Error {
  readonly code:
    | 'INVALID_ENVELOPE'
    | 'INVALID_BRIDGE_ACK'
    | 'INVALID_DISPATCH_OUTCOME'
    | 'FORBIDDEN_BRIDGE_PORT'
    | 'BRIDGE_BLOCKED'
    | 'BRIDGE_EXEC_FAILED';
}
```

#### 精确导出函数与红线守卫（`src/core/scheduler-bridge.ts`）

- `export function validateDispatchEnvelope(raw: unknown): DispatchEnvelope`（`auditor`/`reviewer` 若 `readOnly !== true` 立即抛 `INVALID_ENVELOPE`）
- `export function parseBridgeAck(raw: unknown, expectedDispatchId?: string): BridgeAck`
- `export function parseDispatchOutcome(raw: unknown, expectedDispatchId?: string): DispatchOutcome`
- `export function assertBridgeCommandSafe(command: string): void`（拒绝空命令、拒绝包含未文档化宿主端口 `8787`/`8812` 的地址探测如 `127.0.0.1:8787` / `localhost:8812` / `:8787` / `:8812`，抛 `FORBIDDEN_BRIDGE_PORT`）
- `export function writeManualBridgeOutbox(stateDir: string, envelope: DispatchEnvelope): { outboxPath: string; envelopeSha256: string }`（经 `writeFileAtomic` 写 `<state-dir>/outbox/dispatch-<dispatchId>.json`，绝不写 `agent-runs.jsonl`）
- `export function runBridgeCommand(input: { bridgeCmd?: string; env?: NodeJS.ProcessEnv; envelope: DispatchEnvelope; timeoutMs?: number }): { status: 'sync_outcome'; outcome: DispatchOutcome; ack: BridgeAck } | { status: 'async_accepted'; sessionRef: string; ack: BridgeAck } | { status: 'blocked'; outcome: DispatchOutcome }`
  - 若 `bridgeCmd` 与 `env[FLOW_SCHED_BRIDGE_CMD]` 均为空：fail-closed 返回 `{ status: 'blocked', outcome: { ..., failureKind: 'bridge_blocked', exitCode: null } }`，绝不伪造成功、绝不伪造 `agent-runs.jsonl`；
  - 调用前必走 `assertBridgeCommandSafe`；经 `spawnSync('/bin/sh', ['-c', cmd], { input: JSON.stringify(envelope) + '\n', encoding: 'utf8', timeout, maxBuffer: 4 * 1024 * 1024, env: sanitizedEnv })` 通信，校验返回单行 JSON `BridgeAck` 与 `dispatchId` 一致。

### 5.2 `src/commands/scheduler-exec.ts` 精确导出符号与隔离编排

> **零交叉导入要求**：可复用 `src/core/scheduler-bridge.ts` 及 §2 列出的全部既有模块，绝不导入 `scheduler.ts` / `scheduler-router.ts` / `scheduler-store.ts`。

```ts
export interface EnqueuePreflightCheckItem {
  check: 'approval_and_plan_hash' | 'intake_snapshot' | 'setup_commit' | 'task_preflight' | 'audit_pair_coverage';
  ok: boolean;
  code: string;
  message: string;
  taskId?: string;
}

export interface EnqueuePreflightResult {
  ok: boolean;
  checks: EnqueuePreflightCheckItem[];
  taskDescriptors: Array<{
    id: string;
    role: 'builder' | 'ops' | 'auditor' | 'reviewer';
    readOnly: boolean;
    dependsOn: string[];
    allowedPaths: string[];
    forbiddenPaths: string[];
    taskPath: string;
    bookPath: string;
    receiptPath: string;
    auditTargets?: string[];
  }>;
}

export interface PreparedWorktree {
  workdir: string;
  setupCommit: string;
  head: string;
  baselineSnapshotDigest: string;
}

export interface PreparedAuditorClone {
  workdir: string;
  targetCommit: string;
  head: string;
  baselineSnapshot: WorktreeSnapshot;
  baselineSnapshotDigest: string;
}

export interface AuditedCloneVerification {
  ok: boolean;
  headUnchanged: boolean;
  unexpectedChanges: Array<{ path: string; kind: string }>;
  auditConclusion: 'ACCEPTED_WITH_LIMITATION' | 'CHANGES_REQUESTED' | 'BLOCKED' | null;
  conclusionError?: string;
}
```

#### 精确导出函数（`src/commands/scheduler-exec.ts`）

- `export function assertAllAuditorsReadOnly(modelsPath: string, role: string, profileOverride?: string): { ok: true; profile: string; candidates: string[] } | { ok: false; code: 'AUDITOR_NOT_READONLY' | 'MODELS_CONFIG_ERROR'; message: string }`
  - 针对 `role === 'auditor' || role === 'reviewer'`，解析 `models.json` 中目标 profile 的**全部候选别名**（无论任务包是否有 `estimate`），任一候选对应的 `executor.readOnly !== true` 立即拒绝返回 `AUDITOR_NOT_READONLY`（彻底封闭双席 F1 同类绕过）。
- `export function runEnqueuePreflightChecks(input: { repoDir: string; manifest: { batchId: string; approvalRef: string; approvedPlanSha256: string; setupCommit: string; planPath: string; intakeSnapshotPath?: string; taskIds: string[]; auditPairs: Array<{ auditorTaskId: string; targetTaskIds: string[] }> } }): EnqueuePreflightResult`
  - 真实复用：
    1. 读 `planPath` 算原始字节 SHA-256 严格比对 `approvedPlanSha256`，并用 `extractTaskRefsFromPlanText` 校验计划引用与 `taskIds` 对齐（计划内声明了 `docs/engineering/tasks/<ID>.task.json` 时必须覆盖）；
    2. 若给 `intakeSnapshotPath`，真实调用 `parsePlannerIntakeSnapshot` + `projectPlannerIntake` 核验 `state === 'ready'`；
    3. 核验 `setupCommit` 为真实存在的 40 位 commit 且主仓 task/book 无未提交漂移；
    4. 对每个 `taskId` 真实调用 `validateTaskFile` + `preflightTaskPackage`（复用 `mergeTaskPreflightFrozenInputs` / `isSafeFrozenInputPath`）核验 `report.ok === true`；
    5. 核验每个 `builder`/`ops` 被 `auditPairs` 中 `read_only: true` 的 `auditor`/`reviewer` 覆盖且 `depends_on_steps` 包含目标。
- `export function prepareBuilderWorktree(input: { repoDir: string; stateDir: string; taskId: string; claimId: string; setupCommit: string }): PreparedWorktree`（执行 `git worktree add --detach <stateDir>/worktrees/<taskId>-<claimShort> <setupCommit>`，绝不修改主仓分支或 `HEAD`）
- `export function prepareAuditorReadOnlyClone(input: { repoDir: string; stateDir: string; taskId: string; claimId: string; targetCommit: string }): PreparedAuditorClone`（基于 builder 交付对象库创建独立 `git clone --no-hardlinks` 并 `checkout --detach <targetCommit>`，采集 `snapshotWorktree` 基线；严禁共享 builder 工作树）
- `export function verifyAuditorReadOnlyClone(input: { clone: PreparedAuditorClone; allowedPaths: readonly string[]; receiptAbsPath: string }): AuditedCloneVerification`（审后重采 `snapshotWorktree` 与 `diffSnapshots`，确认 HEAD 未动、除 `allowedPaths` 外零篡改，并用 `parseReviewConclusion` 解析审计回执三选一结论）
- `export function runPostBuilderMechanicalCheck(input: { workdir: string; taskPath: string; receiptPath: string; setupCommit: string }): { ok: boolean; exitCode: 0 | 1 | 2; deliveryCommit: string | null; deliveryTree: string | null; worktreeClean: boolean; findings: Array<{ code: string; message: string }>; rawReport?: unknown }`（先校验 `gitHeadOf` 是 `setupCommit` 的严格后代且 `gitWorktreeClean === true`，再真实调用 `runDeliveryCheck`）
- `export function executeScheduledDispatch(input: { backend: BackendKind; repoDir: string; stateDir: string; envelope: DispatchEnvelope; modelsPath?: string; bridgeCmd?: string; budgetLedger?: string; budgetApprovalRef?: string; fullCheckLockPath?: string; dryRun?: boolean; env?: NodeJS.ProcessEnv; syntheticRunner?: (envelope: DispatchEnvelope) => DispatchOutcome }): { status: 'completed' | 'async_pending' | 'manual_outbox' | 'dry_run' | 'budget_denied' | 'blocked'; outcome?: DispatchOutcome; outboxPath?: string; sessionRef?: string; budgetError?: { code: string; message: string } }`
  - **关键执行纪律**：
    - `dryRun === true`：零工作树创建、零预算预占、零子进程启动、零 outbox 写盘；
    - `auditor`/`reviewer` 在任何副作用前必先通过 `assertAllAuditorsReadOnly`；
    - 配置了 `budgetLedger` + `budgetApprovalRef` 时，严格按 **OP-011 / OP-012** 顺序执行：`resolveRunBudget` → `reserveRunBudgetAttempt(ledger, runBudgetRequestId(dispatchId, 1), 1)`（失败立即返回 `status: 'budget_denied'` 且不启动任何进程）→ 执行后端 → `try/finally` 内调用 `settleRunBudgetAttempt`（异常或失败以 `completed: false`、无 usage 最坏结算）；
    - `cli-run-task`：复用 `buildDispatchPrompt` 写 `<stateDir>/prompts/<dispatchId>.md` 后调用 `runTask`（不在 `models.json` 之外伪造 `agent-runs.jsonl`）；
    - `bridge-command`：写 prompt 后调用 `runBridgeCommand`；
    - `manual-bridge`：写 prompt 后调用 `writeManualBridgeOutbox` 返回 `status: 'manual_outbox'`；
    - `synthetic-fixture`：仅允许调用方显式传入 `syntheticRunner`（否则 fail-closed 抛错）。

---

## 6. Wave 2 合同：`flow sched` CLI 子命令、参数、退出码与 JSON 契约

### 6.1 `src/commands/scheduler.ts` 与 `src/cli.ts` 最小接线

- `src/commands/scheduler.ts` 导出：`export const SCHED_USAGE: string`、`export function runSched(argv: string[]): number`（同步或 `Promise<number>`，按 `src/cli.ts` 的 `await` 调用习惯）。
- `src/cli.ts`（Wave 2 唯一写者，最小改动）：
  - 顶层 `import { SCHED_USAGE, runSched } from './commands/scheduler.ts';`
  - `USAGE` 末尾增加 `flow sched <init|enqueue|tick|feedback|status|escalate|recover|cancel> ...` 简洁说明行与 `Notes:` 条目（既有命令文本零改动）；
  - `help sched` / `--help sched` 输出 `SCHED_USAGE` 并 exit 0；
  - `switch (command)` 增加 `case 'sched': return runSched(rest);`；
  - `catch` 分支增加 `if (command === 'sched') fail(error.message, SCHED_USAGE);`。

### 6.2 八个子命令精确语法、退出码与 `--json` 契约

> **全局 CLI 纪律（OP-002 / OP-010）**：
> - 所有参数错误、未知标志、缺失必填项、坏 JSON 文件均 **exit 2** 且**绝不打印堆栈**；
> - `--json` 模式下：stdout 永远为**严格单行 JSON + 单个 `\n`**，**stderr 严格为空**；错误使用 `{ schemaVersion: 1, ok: false, command: "sched-<subcommand>" | "sched", error: { code, message, hint?, path? } }`；
> - 所有子命令输出均包含 `activePolls: 0`（无定时器、无隐式轮询）。

| 子命令 | 完整参数语法 | 读写性 | 退出码 | `--json` 成功/报告顶层字段 |
|---|---|---|---|---|
| `init` | `flow sched init --state-dir=<dir> --repo=<dir> [--models=<file>] [--budget-ledger=<file> --budget-approval-ref=<ref>] [--max-parallel=<1..4>] [--max-mechanical-retries=<0..5>] [--max-rework=<0..5>] [--now=<iso>] [--json]` | 写 `<state-dir>` | `0` 成功 / `2` 错参或已存在 | `{ schemaVersion:1, ok:true, command:"sched-init", activePolls:0, stateDir, repoDir, projectKey, config, stateVersion }` |
| `enqueue` | `flow sched enqueue --state-dir=<dir> --manifest=<enqueue.json> [--dry-run] [--now=<iso>] [--json]` | 写账本（`--dry-run` 只读） | `0` 通过 / `1` 门禁拒绝 / `2` 错参或坏文件 | `{ schemaVersion:1, ok, command:"sched-enqueue", activePolls:0, dryRun, batchId, admittedTaskIds[], conflictEdges[], gateChecks[], stateVersion }` |
| `tick` | `flow sched tick --state-dir=<dir> [--once] [--dry-run] [--backend=cli-run-task\|bridge-command\|manual-bridge] [--bridge-cmd=<cmd>] [--models=<file>] [--now=<iso>] [--json]` | 推进状态与派发（`--dry-run` 只读） | `0` 本步推进或无待办 / `1` 触发升级·预算暂停·失败暂停 / `2` 错参或坏状态 | `{ schemaVersion:1, ok, command:"sched-tick", activePolls:0, dryRun, batchStatus, actions[], dispatched[], escalated[], outboxPaths[], stateVersion, summary }` |
| `feedback` | `flow sched feedback --state-dir=<dir> --event=<event.json> [--now=<iso>] [--json]` | 幂等追加账本 | `0` 记录或幂等 / `1` 业务拒绝 / `2` 错参或冲突 | `{ schemaVersion:1, ok, command:"sched-feedback", activePolls:0, action:"recorded"\|"idempotent", taskId, routingDecision, taskState, batchStatus, stateVersion }` |
| `status` | `flow sched status --state-dir=<dir> [--task=<id>] [--json]` | **严格只读（前后目录 SHA-256 零变化）** | `0` 成功 / `2` 缺失或坏日志 | `{ schemaVersion:1, ok:true, command:"sched-status", activePolls:0, batchId, batchStatus, stateVersion, counts, tasks[], activeClaims[], openEscalations[], fullCheckLock }` |
| `escalate` | `flow sched escalate --state-dir=<dir> --id=<escId> --resolution=<res.json> [--now=<iso>] [--json]` | 写解决事件 | `0` 已解除或已关闭 / `1` 不满足恢复条件 / `2` 错参 | `{ schemaVersion:1, ok, command:"sched-escalate", activePolls:0, escalationId, taskId, nextTaskState, nextBatchState, stateVersion }` |
| `recover` | `flow sched recover --state-dir=<dir> [--now=<iso>] [--dry-run] [--json]` | 写恢复事件（`--dry-run` 只读） | `0` 完成 / `2` 错参或日志损坏 | `{ schemaVersion:1, ok:true, command:"sched-recover", activePolls:0, dryRun, reclaimed[], quarantined[], escalated[], stateVersion }` |
| `cancel` | `flow sched cancel --state-dir=<dir> [--task=<id>] --reason=<text> [--now=<iso>] [--json]` | 写取消事件 | `0` 完成 / `2` 错参 | `{ schemaVersion:1, ok:true, command:"sched-cancel", activePolls:0, cancelledTaskIds[], batchStatus, stateVersion }` |

### 6.3 稳定 CLI 错误码集合

- 参数与输入（exit 2）：`INVALID_ARGUMENTS`、`MISSING_REQUIRED_FLAG`、`UNKNOWN_SUBCOMMAND`、`INVALID_JSON`、`FILE_NOT_FOUND`、`STATE_DIR_ALREADY_EXISTS`、`STATE_DIR_NOT_INITIALIZED`、`CORRUPT_JOURNAL`、`CAS_CONFLICT`、`EVENT_CONFLICT`、`FORBIDDEN_BRIDGE_PORT`、`BUDGET_OPTIONS_INCOMPLETE`、`MODELS_CONFIG_ERROR`
- 运行期与业务门禁（exit 1）：`ENQUEUE_GATE_REJECTED`、`WRITE_SET_CONFLICT`、`AUDITOR_NOT_READONLY`、`BUDGET_DENIED`、`FULL_CHECK_CONTENDED`、`BRIDGE_BLOCKED`、`ESCALATION_OPENED`、`INVALID_ESCALATION_RESOLUTION`

---

## 7. 安全、只读与治理边界

1. **绝不自动触碰主分支与发布链路**：调度器仅在 `<state-dir>/worktrees/` 与 `<state-dir>/clones/` 内操作；绝不向主仓 `main` 执行 `git merge`/`rebase`/`reset`/`commit`，绝不调用 `flow gate` 或 `flow push`。
2. **审计只读不可绕过**：所有 `auditor`/`reviewer` 派发必须在独立只读 clone 中运行，并双重校验 `executor.readOnly === true` 与审后 `diffSnapshots` 零越界；同时如实声明：这是路径/进程/角色能力隔离层，不是 OS 级沙箱。
3. **禁止未文档化宿主端口与假账本**：硬禁 `8787`/`8812` 端口探测；`bridge-command` 与 `manual-bridge` 绝不向 `agent-runs.jsonl` 伪造执行行（仅在 `<state-dir>/sched-events.jsonl` 记录真实 `transport`）。
4. **只读命令零副作用**：`flow sched status`、`enqueue --dry-run`、`tick --dry-run`、`recover --dry-run` 执行前后 `<state-dir>` 与目标仓文件树 SHA-256 必须 100% 一致。
5. **诚实限制边界（必须如实写入审计 limitation）**：MVP-1 验收全程离线（本地临时 git 仓 + 本地 Node mock 执行器/桥接进程），不代表真实外部模型 API 稳定性、真实网络配额、真实 DSH 桌面宿主 `subagent` 联调或 OS 沙箱防护。

---

## 8. 实施波次、精确写集与铅封绑定契约

| 波次 | 任务 ID | 角色 | 并行关系 | 唯一允许写集（0 重叠） | 依赖 | 需由 lead 绑定的运行时占位 |
|---|---|---|---|---|---|---|
| Wave 1A | `PF-SCHED-CORE-01` | `builder` | 与 1B/1C 三路并行 | `src/core/scheduler.ts`, `src/core/scheduler-router.ts`, `tests/scheduler-core.test.ts`, `docs/engineering/evidence/PF-SCHED-CORE-01/**`, `docs/engineering/tasks/交付-PF-SCHED-CORE-01.md` | 冻结 setup `S` | `PF_SETUP_OID`, `PF_WORKTREE` |
| Wave 1B | `PF-SCHED-STORE-01` | `builder` | 与 1A/1C 三路并行 | `src/core/scheduler-store.ts`, `tests/scheduler-store.test.ts`, `docs/engineering/evidence/PF-SCHED-STORE-01/**`, `docs/engineering/tasks/交付-PF-SCHED-STORE-01.md` | 冻结 setup `S` | `PF_SETUP_OID`, `PF_WORKTREE` |
| Wave 1C | `PF-SCHED-BRIDGE-01` | `builder` | 与 1A/1B 三路并行 | `src/core/scheduler-bridge.ts`, `src/commands/scheduler-exec.ts`, `tests/scheduler-bridge.test.ts`, `docs/engineering/evidence/PF-SCHED-BRIDGE-01/**`, `docs/engineering/tasks/交付-PF-SCHED-BRIDGE-01.md` | 冻结 setup `S` | `PF_SETUP_OID`, `PF_WORKTREE` |
| Wave 2 | `PF-SCHED-CLI-01` | `builder` | 串行（唯一 `src/cli.ts` 写者） | `src/commands/scheduler.ts`, `src/cli.ts`, `tests/scheduler-e2e.test.ts`, `docs/engineering/evidence/PF-SCHED-CLI-01/**`, `docs/engineering/tasks/交付-PF-SCHED-CLI-01.md` | Wave 1 三包合入 `S_W2` | `PF_SETUP_OID`（即 `S_W2`）, `PF_WORKTREE` |
| Wave 3 | `PF-SCHED-MVP1-AUD` | `auditor`（只读） | 整批统一独立审计 | `docs/engineering/tasks/交付-PF-SCHED-MVP1-AUD.md`, `docs/engineering/evidence/PF-SCHED-MVP1-AUD/**` | Wave 2 交付 `D_SCHED` | `PF_SCHED_D_OID`, `PF_SCHED_D_TREE`, `PF_SCHED_S_OID`, `PF_SCHED_S_W2_OID`, `PF_SCHED_WAVE1_OIDS`, `PF_SCHED_WORKTREE`, `PF_SCHED_AUD_SETUP_OID` |

### 正式任务文件索引（供 `flow progress` / `enqueue` 精确解析）

- `docs/engineering/tasks/PF-SCHED-CORE-01.task.json`
- `docs/engineering/tasks/PF-SCHED-STORE-01.task.json`
- `docs/engineering/tasks/PF-SCHED-BRIDGE-01.task.json`
- `docs/engineering/tasks/PF-SCHED-CLI-01.task.json`
- `docs/engineering/tasks/PF-SCHED-MVP1-AUD.task.json`

### 整批验收与归口说明

1. Lead 已审签本合同与 5 对正式任务包/书，迁入 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` 与 `docs/engineering/tasks/` 并提交单一冻结 setup 提交 `S`（`PF_SETUP_OID`）。
2. Wave 1 三路 builder 在各自基于 `S` 的干净 worktree 并行开工，均须交付先红后绿落仓日志、OP-008 独占 `npm run check` exit 0、`delivery check --base=${PF_SETUP_OID:?}` exit 0 与 `READY_FOR_REVIEW` 本地提交。
3. Lead 将 Wave 1 三个交付提交合并至集成分支形成 `S_W2`，绑定 `PF_SETUP_OID=S_W2` 派发 Wave 2 `PF-SCHED-CLI-01` 完成 `src/commands/scheduler.ts`、`src/cli.ts` 与端到端离线闭环测试，交付 `D_SCHED`。
4. Lead 绑定 7 项审计变量（`PF_SCHED_D_OID`、`PF_SCHED_D_TREE`、`PF_SCHED_S_OID`、`PF_SCHED_S_W2_OID`、`PF_SCHED_WAVE1_OIDS`、`PF_SCHED_WORKTREE`、`PF_SCHED_AUD_SETUP_OID`）派发唯一独立只读审计 `PF-SCHED-MVP1-AUD`，由其独立复跑核心正反例、写集与干净 `D_SCHED` 树 OP-008 独占 `npm run check` exit 0 并出具三选一结论，交 lead 裁决采纳、合并与后续 gate/push。
