---
title: Task Brief - PF-SCHED-MVP1-REWORK-01
doc_type: task_brief
status: prepared
owner: builder-sched-mvp1-rework-01
last_verified: 2026-12-24
verified_against: c344f111d55f54c3d3c664df89985491c04d46dc
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-SCHED-MVP1-REWORK-01/v1
  content_sha256: a251b038974f49c830892f8d813ca1dff606034bdfc9f1ef994da1cd41eadcc8
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-SCHED-MVP1-REWORK-01 · 离线调度器 reworkRound 递增缺陷最小返修

## Task facts

- Task ID: `PF-SCHED-MVP1-REWORK-01`（待 lead 审签迁入并基于 `D_SCHED` 冻结返修基线 `S_REWORK`）
- Role: `builder`（可写，严格限于 5 类 `allowed_paths`；与独立只读审计 `PF-SCHED-MVP1-REWORK-01-AUD` 同批起草审签）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline on `main`: `c344f111d55f54c3d3c664df89985491c04d46dc`（`tree` = `1fc65b5fa9fe476c3daafbc04312dc0d6321843f`，已记录首轮审计回执与 lead 裁决单 `审查-PF-SCHED-MVP1-AUD-2026-12-24.md`）
- Rework branch base candidate `D_SCHED`: `9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df`（分支 `pf-sched-mvp1-integration`，`tree` = `cb450992542801842c0bc2ec3d496ed5169d5a55`，未合入 `main`）
- **实际施工基线 `${PF_REWORK_S_OID:?}`（lead 从 `D_SCHED` 切出返修 setup 分支提交本对任务形成 `S_REWORK`）与独立干净工作树 `${PF_REWORK_WORKTREE:?}` 由 lead 派工时绑定；本任务书不编造 SHA**。

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格在 5 类 `allowed_paths` 内按先红后绿实施最小修复、落仓原始日志与十节 `READY_FOR_REVIEW` 回执；不扩权改其它源码/合同/测试、不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

关闭调度器首轮独立只读审计 `PF-SCHED-MVP1-AUD` 的唯一阻断缺陷 F-01（P1）：
- **已核实根因**：在 `D_SCHED`（`9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df`）的 `src/core/scheduler.ts:948` 中，`createTaskState` 将 `reworkRound` 初始化为 `0`；但 `applySchedulerEvent` 的 `case 'escalation_resolved'`（1634–1655 行）及全模块从未递增 `task.reworkRound`。导致 `src/core/scheduler-router.ts:489` 的 `task.reworkRound >= state.config.maxReworkRounds` 硬闸与 `rework_cap_reached` → `escalated_lead` 分支在真实事件流中永不可达；原单测 `tests/scheduler-core.test.ts:958` 靠人工改写 `{ ...atCap.tasks.a1!, reworkRound: 2 }` 才触发了上限。
- **Lead 已锁定的最小修复语义**：
  1. 仅在 `src/core/scheduler.ts` 的 `applySchedulerEvent` 处理 `case 'escalation_resolved'` 且同时满足 `resolution.code === 'supply_rework_package'` 与 `typeof resolution.reworkBatchId === 'string' && resolution.reworkBatchId.trim().length > 0` 时，对对应任务执行 `task.reworkRound += 1`；
  2. 同一 `escalation_resolved` 事件重放（同 `eventId` 同 payload）保持严格幂等不重复递增；非 `supply_rework_package` 解决或缺失/空白 `reworkBatchId` 绝不递增；
  3. 上限检查保留在 `src/core/scheduler-router.ts:489`（零改动）：`maxReworkRounds = 2` 允许 2 轮正式返修，第 3 次 `CHANGES_REQUESTED` 且 `reworkRound = 2` 转 `escalated_lead` / `rework_cap_reached`；`maxReworkRounds = 0` 首次即拒绝返修；
  4. 在 `tests/scheduler-core.test.ts` 与 `tests/scheduler-e2e.test.ts` 补齐真实事件流与真实 CLI 多轮返修回归（禁用人工改 state 的 `reworkRound` 伪造可达性），严格先红后绿落仓并跑通独占全量 `npm run check` exit 0。

## Allowed paths

- `src/core/scheduler.ts`（唯一允许修改的实现文件：仅修 `case 'escalation_resolved'` 的 `task.reworkRound` 递增逻辑，保持纯函数零 IO）
- `tests/scheduler-core.test.ts`（唯一允许修改的核心测试文件：以真实事件流替换原 958 行人工状态篡改，并补齐递增/不递增/幂等/0 与 2 上限边界）
- `tests/scheduler-e2e.test.ts`（唯一允许修改的 CLI E2E 测试文件：补齐真实 CLI `tick`/`escalate`/`feedback`/`status` 多轮 `CHANGES_REQUESTED` 触发 `rework_cap_reached`、非 supply/缺 `reworkBatchId` 不增、重放幂等与 `--max-rework=0` 首拒）
- `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/**`（本返修任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md`（本返修任务十节回执）

## Forbidden paths

- 调度器其它受保护源码与测试：`src/core/scheduler-router.ts`、`src/core/scheduler-store.ts`、`src/core/scheduler-bridge.ts`、`src/commands/scheduler-exec.ts`、`src/commands/scheduler.ts`、`src/cli.ts`、`tests/scheduler-store.test.ts`、`tests/scheduler-bridge.test.ts`。
- 仓库其它源码、配置与文档：`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、全部既有 `PF-SCHED-*` 任务包/书/回执/证据、本批任务包/书及成对审计产物、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改 `scheduler-router.ts`、`scheduler-store.ts`、`scheduler-bridge.ts`、`scheduler-exec.ts`、`commands/scheduler.ts`、`src/cli.ts`、`SCHED-CONTRACT.md`、`package.json` 或任何既有测试/证据。
- 不改动已通过首轮审计的 C1/C2/C4/C5/C6/C7 任何既有行为，不做全调度器重构。
- 不调用真实外部模型 API、网络配额、真实 DSH 宿主 `subagent` 或新增依赖；不合入 `main`、不跑 `gate` 或 `push`。

## Technical details & stopping points

1. **`src/core/scheduler.ts`（1634–1655 行 `case 'escalation_resolved'`）精确改动位置**：
   - 在计算 `outcome`、取得 `task = requireTask(next, escalation.taskId)` 并更新 `task.status = outcome.nextTaskStatus` 后，仅加入受控条件递增：
     ```ts
     if (
       resolution.code === 'supply_rework_package' &&
       typeof resolution.reworkBatchId === 'string' &&
       resolution.reworkBatchId.trim().length > 0
     ) {
       task.reworkRound += 1;
     }
     ```
   - 必须检查 `.trim().length > 0`（因 `src/core/scheduler.ts:355` 的 `isNonEmptyString` 仅判断 `value.length > 0`），确保空白串或缺失 `reworkBatchId` 绝不递增；严禁改动 `normalizeResolution` 对合法载荷的既有错误码契约，亦严禁改动 `appliedEventIds` 幂等前置检查（1305–1312 行）。
   - `src/core/scheduler.ts` 保持严格纯函数（零 `node:fs`、零 `node:child_process`、零壁钟 `Date.now`/`new Date()`、零定时器）。
2. **`tests/scheduler-core.test.ts` 必测矩阵（零人工篡改 `reworkRound`）**：
   - 替换原第 958 行 `{ ...atCap.tasks.a1!, reworkRound: 2 }`：通过真实事件流驱动（`audit_delivered(CHANGES_REQUESTED)` → `escalation_opened` → `escalation_resolved(supply_rework_package + reworkBatchId)` → 下一轮 `task_claimed` → `auditor_started` → `audit_delivered(CHANGES_REQUESTED)`），完整走通 2 轮返修（`reworkRound` 0 → 1 → 2），并在第 3 次 `CHANGES_REQUESTED` 时由 `routeSchedulerFeedback` 命中 `routeTarget: 'lead'`、`nextTaskStatus: 'escalated_lead'`、`trigger: 'rework_cap_reached'`；
   - 验证非 `supply_rework_package`（`manual_override`、`fix_auth_and_resume`、`update_approval_and_plan`、`topup_budget_and_resume`、`adopt_and_close`、`cancel_task`）及 `supply_rework_package` 省略 `reworkBatchId` 或传空白串 `'   '` 时 `reworkRound` 恒不变；
   - 验证相同 `eventId` + 相同 payload 的 `escalation_resolved` 重放严格返回原状态、`reworkRound` 不二次递增；
   - 验证 `config.maxReworkRounds = 0` 时首次 `CHANGES_REQUESTED`（`reworkRound = 0`）即刻路由 `rework_cap_reached` + `escalated_lead`。
3. **`tests/scheduler-e2e.test.ts` 真实 CLI 多轮 E2E 必测矩阵**：
   - 在既有 `supply_rework_package` 端到端用例（约 1135–1186 行）基础上校验首轮 `flow sched escalate` 后 `flow sched status --json` 中 `A1.reworkRound === 1`；
   - 新增真实 CLI 多轮返修触顶用例（默认 `maxReworkRounds = 2`）：`init` → `enqueue` → `tick`（`A1: CHANGES_REQUESTED` → `escalated_planner`，`reworkRound = 0`）→ `escalate`（`supply_rework_package` + `reworkBatchId: 'rework-batch-1'` → `rework_pending`，`reworkRound = 1`；重复调用同参数 `escalate` 返回 `alreadyResolved: true` 且 `reworkRound` 仍为 `1`）→ 第 2 次 `tick`（`CHANGES_REQUESTED` → `escalated_planner`）→ 第 2 次 `escalate`（`reworkBatchId: 'rework-batch-2'` → `rework_pending`，`reworkRound = 2`）→ 第 3 次 `tick`（`CHANGES_REQUESTED` → 无需改任何状态文件即转 `A1.status === 'escalated_lead'`，开放升级 `target === 'lead'`、`trigger === 'rework_cap_reached'`）；
   - 新增 CLI 反例与 0 上限用例：`supply_rework_package` 省略 `reworkBatchId` 与非 `supply_rework_package` 解决均不递增 `reworkRound`；`flow sched enqueue --max-rework=0` 在第 1 次 `tick` 收到 `CHANGES_REQUESTED` 时即刻转 `escalated_lead` / `rework_cap_reached`。
4. **跨分支只读参考提示**：若 `S_REWORK` 直接从 `D_SCHED (9b7e38b)` 切出而未含 `main` 提交 `c344f11`，可用 `git show c344f111d55f54c3d3c664df89985491c04d46dc:docs/engineering/review/审查-PF-SCHED-MVP1-AUD-2026-12-24.md` 只读查阅 lead 裁决单。
5. **硬停止点**：若发现必须修改 `src/core/scheduler-router.ts`、`src/commands/scheduler.ts` 或任何 `allowed_paths` 之外的文件，立即停止并报 lead，严禁越权修改。

## Work items

### C1. 先红后绿回归复现与 `src/core/scheduler.ts` 最小修复

先在未修改 `src/core/scheduler.ts` 前将真实事件流回归写入 `tests/scheduler-core.test.ts` 与 `tests/scheduler-e2e.test.ts` 并实跑落仓真实首红（exit 1）；随后仅在 `src/core/scheduler.ts` 的 `case 'escalation_resolved'` 加入精准递增逻辑（保持纯函数零 IO 与幂等），重跑同命令落仓转绿（exit 0）。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C1-red-green-and-reducer-fix.md`

### C2. 真实事件流与 CLI 多轮回归测试完整性

确保核心与 CLI E2E 完整覆盖首轮 0→1、2 轮后第 3 次 `CHANGES_REQUESTED` 触发 `rework_cap_reached` + `escalated_lead`、非 `supply_rework_package` 与缺/空白 `reworkBatchId` 不增、同事件重放幂等、`maxReworkRounds = 2` 与 `0` 双边界，且全程零人工改写 `state.tasks[id].reworkRound`。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C2-event-flow-and-e2e-tests.md`

### C3. 调度器全套、15 份守卫回归、`typecheck` 与 `docs:check`

运行调度器 4 份测试 + 11 份核心 CLI 守卫回归、`npm run typecheck`、`npm run docs:check` 全部取得真实 exit 0。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-directed-and-guard-regression.md`

### C4. 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

按 OP-008 做 pre / mid / post `ps` 采样确认零外部并发后，独占运行 `/usr/bin/time -p npm run check` 取得真实 exit 0（零失败、零取消、零跳过），全量日志与采样落仓。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C4-exclusive-full-check.md`

### C5. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_REWORK_S_OID:?}` 仅含 5 类允许路径，`git diff --check` 与 4 项机械自检全 exit 0；十节回执如实列明离线未验范围并仅标 `READY_FOR_REVIEW`，在返修分支本地提交 `D_REWORK`，不碰 `main`/gate/push。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 新真实事件流回归在旧实现真实首红（exit 1）→ 仅 `src/core/scheduler.ts` `case 'escalation_resolved'` 精准递增修复后转绿（exit 0），日志持久落仓 | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C1-red-green-and-reducer-fix.md |
| C2 | `tests/scheduler-core.test.ts` 与 `tests/scheduler-e2e.test.ts` 全程经真实事件/CLI 覆盖 0→1→2→第 3 次 `rework_cap_reached`、非 supply/缺 `reworkBatchId` 不增、重放幂等、`maxReworkRounds=2/0` 边界且零人工改状态 | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C2-event-flow-and-e2e-tests.md |
| C3 | 调度器 4 份测试 + 11 份既有守卫测试 + `npm run typecheck` + `npm run docs:check` 全 exit 0 | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-directed-and-guard-regression.md |
| C4 | 干净树 OP-008 独占完整 `npm run check`（含 pre/mid/post `ps` 采样）真实 exit 0（零失败/零取消/零跳过），日志落仓 | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C4-exclusive-full-check.md |
| C5 | 写集严格仅 5 类允许路径，`git diff --check` 与 4 项机械自检全 exit 0，十节回执如实列未验并仅标 `READY_FOR_REVIEW`，本地提交 `D_REWORK` 不碰 main/gate/push | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅改 `src/core/scheduler.ts`、`tests/scheduler-core.test.ts`、`tests/scheduler-e2e.test.ts`、本任务证据目录与本任务回执；绝不碰 `scheduler-router.ts`、`scheduler-store.ts`、`scheduler-bridge.ts`、`commands/scheduler.ts`、`src/cli.ts`、`SCHED-CONTRACT.md` 或任何既有证据。
- Transactions and side effects: `src/core/scheduler.ts` 保持纯函数零 IO/零壁钟；E2E 测试仅使用系统临时目录与离线 mock bridge。
- Idempotency and concurrency: 同 `eventId` 重放幂等不重复递增；全量 `npm run check` 按 OP-008 做 pre/mid/post 采样独占执行。
- Rejection paths: 缺 lead 绑定 `${PF_REWORK_S_OID:?}` / `${PF_REWORK_WORKTREE:?}`、工作树非 clean 或发现必须改动 `allowed_paths` 之外的文件立即停报 lead。
- Red lines: 不人工篡改 state 的 `reworkRound` 伪造上限可达性、不放宽任何既有测试断言、不改非目标文件、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/core/scheduler.ts + 测试；auditor + docs/engineering/tasks + 证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、L-001；拒绝 OP-003、OP-006、OP-009、OP-012。

### OP-008 (hit: operator; path ts; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C4 最终全量 `npm run check` 必须完整留存 pre/mid/post `ps` 采样日志，确保零外部并发取得真实 exit 0。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core/scheduler.ts --tag=测试 --limit=6 --json`

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: F-01 须同时经纯 reducer（`tests/scheduler-core.test.ts`）与 CLI 入口（`tests/scheduler-e2e.test.ts`）用真实事件流双向验证 `reworkRound` 递增与 `maxReworkRounds` 上限完全一致。
- Evidence: project ledger L-001；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core/scheduler.ts --tag=测试 --limit=6 --json`

### Rejected

- OP-003: linked worktree git hooks 路径经验；本返修不操作 git hooks。
- OP-006: `doc_impact` 字段设计经验；本返修不新增文档影响字段，且合同文档已冻结不改。
- OP-009: 封存临时锁与清单删除顺序经验；本返修仅修改纯 reducer，不涉及锁文件封存。
- OP-012: 预算 reserve/begin 生命周期经验；本返修不改动预算闸与 bridge 层。

## Document impact

- Note: 仅修复 `src/core/scheduler.ts` 内 `reworkRound` 递增缺口并补齐真实事件流回归测试；`SCHED-CONTRACT.md` 及主仓库文档已冻结且与本次修复语义一致，本任务不改动任何产品或合同文档，仅交付回执与证据。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 `src/core/scheduler-router.ts`、`src/core/scheduler-store.ts`、`src/core/scheduler-bridge.ts`、`src/commands/scheduler-exec.ts`、`src/commands/scheduler.ts`、`src/cli.ts`、`SCHED-CONTRACT.md` 或 `package.json`。
- [ ] 严禁通过人工改写 `state.tasks[id].reworkRound` 伪造上限可达性，严禁弱化或删除任何既有断言。
- [ ] 严禁在 `src/core/scheduler.ts` 引入 `node:fs`、`node:child_process`、壁钟或定时器，严禁在非 `supply_rework_package` 或缺/空白 `reworkBatchId` 时递增 `reworkRound`。
- [ ] 严禁漏留先红后绿原始日志与 OP-008 pre/mid/post `ps` 采样原件，严禁调用真实模型/网络/DSH 宿主。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交 `D_REWORK`；不自称 `ACCEPTED`、不碰 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3000

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_REWORK_S_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_REWORK_S_OID:?}`。
- Unit/integration: 先红（旧实现跑新增真实事件流测试 exit 1）→ 后绿（修后同命令 exit 0）；调度器 4 份测试 + 11 份核心 CLI 守卫回归；干净树 OP-008 独占完整 `npm run check`（pre/mid/post `ps` 采样）真实 exit 0。
- Negative cases: 非 `supply_rework_package` 全部 6 种解决码不增；`supply_rework_package` 省略或空白 `reworkBatchId` 不增；同 `eventId` 重放及 CLI 同参数重复 `escalate` 幂等不二次递增；`maxReworkRounds = 0` 第 1 次 `CHANGES_REQUESTED` 即拒绝返修。
- Unverified: 真实外部模型 API、真实网络配额、真实 DSH 桌面宿主 `subagent` 联调与 OS 级沙箱（离线 mock 范围，如实记录于 `## 未验证`）。

## 派单预算

- Effective minutes: 45
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 单点 `src/core/scheduler.ts` 修复 + 核心/E2E 真实事件流测试先红后绿 + 15 份守卫回归 + OP-008 独占全量 `npm run check`。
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
- question: 是否审签 `PF-SCHED-MVP1-REWORK-01` 与成对独立审计 `PF-SCHED-MVP1-REWORK-01-AUD`，基于 `D_SCHED`（`9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df`）切出返修 setup 分支提交形成 `S_REWORK` 后派工？
- options: A（审签迁入并基于 `D_SCHED` 冻结 `S_REWORK` 后派 builder 实施极窄修复，交付 `D_REWORK` 后派独立只读审计）/ B（调整回归边界或写集后再签收）
- recommendation: A：单点精准关闭 F-01，保持既有已通过行为零回归风险，且与独立只读审计成对同签。
- consequence: 签收仅授权离线返修与交付 `READY_FOR_REVIEW`，不替代返修后独立只读审计、合并 `main`、gate 或 push。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（先红后绿与 `src/core/scheduler.ts` 最小修复）

- 判据：C1
- 执行角色：builder（先仅改 `tests/scheduler-core.test.ts` 与 `tests/scheduler-e2e.test.ts` 跑首红，再改 `src/core/scheduler.ts` 跑转绿）
- 工具：文件编辑、`node --test`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：`src/core/scheduler.ts`、`tests/scheduler-core.test.ts`、`tests/scheduler-e2e.test.ts`
- 精确命令或发现方法：未改实现前跑 `node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts` 落仓首红日志（exit 1）→ 仅在 `src/core/scheduler.ts` `case 'escalation_resolved'` 实施条件递增后重跑同命令落仓转绿日志（exit 0）
- 预期退出码：首红 exit 1；修复后 exit 0
- 关键输出：首红明确暴露旧实现 `reworkRound` 未递增导致 `rework_cap_reached` 不可达，修复后全绿且零失败
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C1-red-green-and-reducer-fix.md`
- 失败时如何记/停：若发现需改 `allowed_paths` 之外文件立即停报 lead

### C2 执行路线（真实事件流与 CLI 多轮回归完整性）

- 判据：C2
- 执行角色：builder
- 工具：`node --test`、`git diff`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：`tests/scheduler-core.test.ts`、`tests/scheduler-e2e.test.ts`
- 精确命令或发现方法：运行 `node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts` 与 `git diff "${PF_REWORK_S_OID:?}" -- src/core/scheduler.ts tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts`
- 预期退出码：全部 exit 0
- 关键输出：覆盖首轮 0→1、2 轮后第 3 次 `CHANGES_REQUESTED` 命中 `rework_cap_reached` + `escalated_lead`、6 种非 supply 码及缺/空白 `reworkBatchId` 不增、重放幂等、`maxReworkRounds=2/0` 双边界，且无任何人工篡改 `reworkRound`
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C2-event-flow-and-e2e-tests.md`
- 失败时如何记/停：任一边界失败或仍残留人工篡改状态断言即修正后重跑

### C3 执行路线（调度器全套、15 份守卫回归、`typecheck` 与 `docs:check`）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、`npm`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：修改后的工作树
- 精确命令或发现方法：`node --test tests/scheduler-core.test.ts tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts tests/scheduler-e2e.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/dual-seat.test.ts tests/cli-loop.test.ts tests/planner-intake.test.ts tests/managed-job-cli.test.ts tests/managed-job-budget.test.ts tests/e1-four-entry.test.ts tests/fixed-layout-custody.test.ts tests/progress.test.ts`、`npm run typecheck`、`npm run docs:check`
- 预期退出码：全部 exit 0
- 关键输出：全部 15 份测试通过数、0 fail、`typecheck` 与 `docs:check` exit 0
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C3-directed-and-guard-regression.md`
- 失败时如何记/停：任一非 0 立即停查根因并原样留证

### C4 执行路线（干净工作树 OP-008 独占完整 `npm run check`）

- 判据：C4
- 执行角色：builder
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：通过 C3 的工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（零外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（期间周期 mid 采样）→ post `ps` 采样；全量日志与采样落仓
- 预期退出码：真实 exit 0（零失败、零取消、零跳过）
- 关键输出：总测试数、通过数、零失败、耗时与 pre/mid/post 采样汇总
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C4-exclusive-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（极窄写集、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_REWORK_S_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check "${PF_REWORK_S_OID:?}"`、`git -c core.quotePath=false diff --name-status --no-renames "${PF_REWORK_S_OID:?}"`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-SCHED-MVP1-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md --base="${PF_REWORK_S_OID:?}" --json`；全通后于返修分支本地提交 `D_REWORK`
- 预期退出码：全部 exit 0
- 关键输出：仅 5 类允许路径、0 error、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01.md
- Hand off: commit locally on the rework delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against the lead-frozen rework baseline `${PF_REWORK_S_OID:?}`
- Report back: delivery commit `D_REWORK` OID, changed files, exact commands and exit codes, unverified items (explicitly including real models/network/DSH host/OS sandbox), deviations
