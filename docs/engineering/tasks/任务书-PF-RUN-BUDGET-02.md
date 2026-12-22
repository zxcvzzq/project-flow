---
title: "PF-RUN-BUDGET-02 · E1 剩余片：managed run 的显式预算闸生命周期接线"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 911c0561d273f643ebf07b39abd2698b76a18ed1
authoring:
  seat: Astra
  output_ref: astra-01/PF-RUN-BUDGET-02/v1
  content_sha256: 8b5d4c3433a2d23e54e056766f1b6b21d322ee68acdf0bd07860a91a43882513
---

# PF-RUN-BUDGET-02 · E1 剩余片：managed run 的显式预算闸生命周期接线

> 状态：Astra 2026-12-23 的 E1 剩余离线片候选草案（只写 .scratch）；**未审签、未派工、未落 tracked**。lead 审阅语义、写集和冻结 setup 后另行签发；本包不是 E1 全项收口，也不含真实模型/网络调用。

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 911c0561d273f643ebf07b39abd2698b76a18ed1
- Read-only: no
- Allowed paths: src/core/run-budget.ts, src/commands/run-budget.ts, src/commands/managed-job.ts, src/cli.ts, tests/managed-job-budget.test.ts, tests/run-budget.test.ts, docs/engineering/evidence/PF-RUN-BUDGET-02/**, docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md
- Forbidden paths: src/commands/run.ts, src/commands/job-supervisor.ts, src/core/managed-job.ts, .git/**, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json, docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md, src/core/authoring.ts, src/core/authoring-source-evidence.ts, src/core/task-package.ts, src/core/brief.ts, src/core/contract-seal.ts, src/core/exec-contract.ts, src/core/e1-projection.ts, src/core/e1-preflight.ts, src/core/e1-originals.ts, src/core/e1-owner-record.ts, src/core/e1-owner-seal.ts, src/core/role-view.ts, src/core/budget-gate.ts, src/core/run-evidence.ts, src/core/run-continue.ts, src/commands/auto.ts, src/commands/check-return.ts, src/commands/task.ts, src/commands/gate.ts, src/commands/doc.ts, src/tools/**, plugin/**, skills/**, scripts/**, AGENTS.md, docs/DESIGN.md, tests/authoring.test.ts, tests/authoring-source-evidence.test.ts, tests/exec-contract.test.ts, tests/e1-projection.test.ts, tests/e1-preflight.test.ts, tests/e1-originals.test.ts, tests/e1-owner-record.test.ts, tests/e1-owner-seal.test.ts, tests/managed-job-cli.test.ts, tests/auto.test.ts, tests/mcp-server.test.ts, tests/task-package-core.test.ts, tests/role-view.test.ts, tests/budget-gate.test.ts, tests/run-evidence.test.ts, tests/run-continue.test.ts, docs/engineering/tasks/PF-E1-ORIGINALS-01.task.json, docs/engineering/tasks/任务书-PF-E1-ORIGINALS-01.md, docs/engineering/tasks/交付-PF-E1-ORIGINALS-01.md, docs/engineering/evidence/PF-E1-ORIGINALS-01/**, docs/engineering/tasks/PF-E1-OWNER-REASON-02.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-REASON-02.md, docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md, docs/engineering/evidence/PF-E1-OWNER-REASON-02/**, docs/engineering/tasks/PF-E1-OWNER-RECORD-01.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-RECORD-01.md, docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md, docs/engineering/evidence/PF-E1-OWNER-RECORD-01/**, docs/engineering/tasks/PF-E1-OWNER-SEAL-01.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-SEAL-01.md, docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md, docs/engineering/evidence/PF-E1-OWNER-SEAL-01/**, docs/engineering/tasks/PF-E1-PREFLIGHT-01.task.json, docs/engineering/tasks/任务书-PF-E1-PREFLIGHT-01.md, docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md, docs/engineering/evidence/PF-E1-PREFLIGHT-01/**, docs/engineering/tasks/PF-E1-PROJECTION-01.task.json, docs/engineering/tasks/任务书-PF-E1-PROJECTION-01.md, docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md, docs/engineering/evidence/PF-E1-PROJECTION-01/**, docs/engineering/evidence/PF-E1-SOURCE-DRY-01/**, docs/engineering/tasks/PF-RUN-BUDGET-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md, docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md, docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**, docs/engineering/evidence/PF-STAGE-AUD-04/**, docs/engineering/tasks/PF-STAGE-AUD-04.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-04.md, docs/engineering/tasks/交付-PF-STAGE-AUD-04.md, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-01.md, docs/engineering/evidence/PF-RUN-BUDGET-01/**
- Risk: L3

### Required reading

- AGENTS.md (仓库角色、交付、经验与硬规则)
- skills/project-flow/SKILL.md (project-flow 使用边界)
- skills/project-flow-builder/SKILL.md (builder 交付与回执要求)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness.md (E1 剩余缺口：managed 预算片)
- docs/engineering/plans/next-phase-20261222/PLAN.md (E1 四入口及不冒充完整 E1 的边界)
- docs/engineering/plans/PF-ROUTING-02B0/contract.md (managed 状态机、handoff 守卫与用户硬预算)
- docs/engineering/review/审查-PF-E1-A-2026-12-23.md (四入口/统一准入与 E1 未收口)
- docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md (已验收 B1 的精确范围与 managed 排除)
- docs/engineering/tasks/PF-RUN-BUDGET-01.task.json (B1 合同原文（只读，不改）)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md (B1 任务书（只读）)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md (B1 交付回执（只读）)
- docs/engineering/evidence/PF-RUN-BUDGET-01/** (B1 验收证据（只读）)
- docs/engineering/tasks/PF-BUDGET-GATE-01.task.json (已验收预算闸合同)
- docs/engineering/evidence/PF-BUDGET-GATE-01/** (预算闸证据（只读）)
- src/core/budget-gate.ts (已验收 gate API；本包不改)
- src/core/run-budget.ts (runBudgetRequestId 与 usage 映射)
- src/commands/run-budget.ts (B1 resolve/reserve/settle 封装)
- src/commands/run.ts (B1 前台 reserve/settle 对照)
- src/commands/managed-job.ts (被改：managed 受理/启动/恢复/取消生命周期)
- src/core/managed-job.ts (read-only：managed reducer/封闭事件类型)
- src/cli.ts (被改：run/job CLI 与 help)
- src/core/run-usage.ts (前台 usage 捕获与 managed 无结构化 usage 的对照)
- tests/run-budget.test.ts (现有 B1 预算测试（须更新 managed 互斥断言）)
- tests/managed-job-cli.test.ts (既有 managed 生命周期回归测试)
- docs/DESIGN.md (既有设计边界（只读）)

## Goals and non-goals

### Goal

把已验收 PF-RUN-BUDGET-01 的显式本地预算闸接到 flow run --managed / managed-job 的实际 attempt 生命周期：仍只接受同时给出的 --budget-ledger 与 --budget-approval-ref，不默认、不自动 init、不重放旧池。每个实际 managed attempt 在 worktree/attempt_started/spawn 之前以 runBudgetRequestId(runId, attempt) 预留，并在结束观察或取消时用同 requestId 结算；覆盖 accept 首启、queued job start、quota handoff、soft/hard takeover、job cancel 及 job stop --drain。没有可信结构化 usage 的 managed 路径必须按缺失 usage/incomplete 的最坏 perRequestCap 结算，不从日志猜 token。预算拒绝、settle 失败或 exceeded 必须停止后续启动并 fail closed。无预算 flag 的旧 managed 行为完全保持；只做离线 fake executor 测试，不发真实模型/网络请求，不改已验收预算闸、前台 run 或 managed reducer。

### Non-goals

- 不改 src/core/budget-gate.ts、src/core/managed-job.ts reducer、src/commands/run.ts、src/commands/job-supervisor.ts 或已验收 PF-RUN-BUDGET-01；不把前台 B1 或 E1-A 重做为不同合同。
- 不接 run-evidence/run-continue、不建立 B1+B2/B3 组合；不改它们在 CLI 的互斥行为；不引入 managed 宿主或真实执行器。
- 不发起真实模型、网络、凭据、provider 或真实预算批准；不建 supervisor/daemon/定时器，不修改 flow job status 的只读性质。
- 不从 stdout/stderr 或 duration 猜 usage，不把缺失 usage 当 0，不把本地保守记录当官方账单，不重置/充值/自动重试/跳过 gate。
- 不扩写集修复被审计/已验收其它任务；不改 docs/DESIGN.md、skills、docs/kit、配置或既有任务/书/证据。

## Work items

### C1. 选项与兼容边界。 在 main 911c 上，只解除 `flow run --managed` 与显式预算 pair 的互斥，并允许 `--budget-ledger`/`--budget-approval-ref` 透传到 managed；两者同时给出且非空才启用。缺一、空值、账本不存在/不可读、replay 失败、approvalRef 不符须走现有输入错误（exit 2、无栈）并有稳定 code；在 stateDir/journal/worktree/attempt_started/spawn/账本写入前拒绝，绝不自动 init。无 flags 的旧 managed 行为、输出与退出码不变，不读预算账本、不出现 budget 字段。managed 与 dry-run/profile/policy/run-evidence/run-continue 的旧互斥仍保留；更新 CLI help/usage 以与行为一致。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C1.md`。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-02/C1.md`

### C2. 冻结计划与启动前预占。 启用预算时，将预算绑定（绝对 ledger path、approvalRef、unit）随既有 `plan_frozen`/`ManagedRunPlan` 持久化，旧 plan 无字段时保持 disabled；不得改 `src/core/managed-job.ts` 的 known event/reducer。每个实际 attempt 在 worktree 创建、attempt_started 落账或子进程 spawn 之前，以 `runBudgetRequestId(runId,attempt)` 调已验收 `runBudgetReserve`，且每次 attempt 恰好一次。必须同时覆盖：accept `--cmd` 首启、queued 的 `job start`、quota handoff 的新 attempt、soft/hard deadline takeover 后的新 attempt。reserve 拒绝时不得落 attempt_started/建 worktree/spawn，也不得尝试其它候选；初始受理须不留下可列出的已受理 job，handoff 则停到需要介入的状态并提出稳定 gate code。reserve 后退到本地异常须立即用同 requestId settle 为最坏（incomplete）再抛错。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C2.md`。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-02/C2.md`

### C3. 结束结算与诚实 usage。 任何成功 reserve 的 managed attempt 必须恰用同 ledger + 同 requestId 结算一次：覆盖正常退出观察后的 succeeded/auth/quota/delivery_failed、soft/hard deadline 的 takeover（成功或 unsafe）、`jobCancel`、`job stop --drain`，以及 reserve 后本地异常；在下一次 launch/reserve 或成功终态之前完成。因当前 managed 路径没有可信 `RunUsage`/wait status，必须以缺失 usage 且非 complete（incomplete）由 gate 按 perRequestCap 最坏全额结算：`charged` 等于 perRequestCap、reason 不得是 `complete-usage`，不得由 stdout/stderr 猜 token 或用 duration。若 settle error 或 exceeded=true，不得记 succeeded 或继续候选，须 fail closed 并露出稳定 gate code。启用预算时 `--json` 能读到 attempt 的 requestId/reserved/charged/reason/exceeded/error；无预算时旧输出 shape 保持。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C3.md`。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-02/C3.md`

### C4. 不变量、拒绝与恢复边界。 单次 attempt 最多一次 reserve、一次 settle；重复 `job recover`/`job cancel`/`job stop --drain` 不双扣、不二次 reserve，重复结算只依赖 gate 既有幂等/冲突语义，不手工改账本。任何 reserve 成功后发生的 local launch/journal/spawn/验证失败都必须尝试 settle 为 incomplete/缺 usage 的最坏并清 active，不得只 catch 后静默。预算 gate 的 insufficient/active/duplicate/corrupt/lock/limit 等拒绝及 settle error/exceeded 必须 fail closed：停止后续 launch，不重试/不 reset/不充值/不跳过，不截断/修账。外部硬杀造成的未结 active 不得伪称自动恢复；只能如实记未验证，并以 gate 真实状态报冲突。`job status` 保持 read-only，不新增后台轮询或未受控进程。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C4.md`。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-02/C4.md`

### C5. 离线测试与自检。 新增 `tests/managed-job-budget.test.ts`，全部用临时目录/临时已 init 账本/假本地 executor，无网络/真实模型；至少 18 个用例，覆盖：缺一/空/坏 ledger/replay fail/approval mismatch exit2 且无 journal/worktree/spawn/ledger 改变；无 flags 的 legacy managed 行为与旧测试不变；`--managed --cmd` 首启 reserve→fake exit→`job recover` 结算并清 active；queued accept 不 reserve、`job start` 首启前才 reserve；quota handoff 与 timeout takeover 各为下一 attempt 独立 reserve、前次先 settle，且不足/拒绝不启动下一 attempt；`job cancel`/`job stop --drain` 回收后 settle；reserve 后本地 launch 失败仍 settle；重复 recover/cancel 不双扣；settle failure/exceeded 阻断成功终态与后续候选；没有 usage 时 charged=perRequestCap、reason 不是 complete-usage；显式拒绝/异常无子进程或后续 attempt_started。并改为 `tests/run-budget.test.ts` 原 `--managed` 互斥用例的正向/兼容断言。实跑至少 `node --test tests/managed-job-budget.test.ts tests/run-budget.test.ts tests/managed-job-cli.test.ts`、`npm run typecheck`、`npm run docs:check`、`npm run check`；记录 exit、tests/pass/fail 与 duration（全量独占，遇环境错误保留原样）。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C5.md`。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-02/C5.md`

### C6. 范围、交付门与只读边界。 相对 lead 冻结的 setup S，`git -c core.quotePath=false diff --name-status --no-renames S` 只能包含第 4 节 allowed 的普通文件；`git diff --check S` exit0；不得改 `src/core/budget-gate.ts`、`src/core/managed-job.ts`、`src/commands/run.ts`、`src/commands/job-supervisor.ts`、已验收任务/证据/文档/配置，无新依赖、无符号链接。`node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --json` exit0。按 delivery 合同形成本地受测提交 D 与十节回执（真实命令与退出码、证据、未验证、自决记录、需要人工复核、需要决定、经验检查、本次发现）；不 push、不 gate、不 merge，不在本片真实发起任何模型/网络调用。缺前置、要改禁止文件或需新预算授权就停报 lead。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C6.md`。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-02/C6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 选项与兼容边界。 在 main 911c 上，只解除 `flow run --managed` 与显式预算 pair 的互斥，并允许 `--budget-ledger`/`--budget-approval-ref` 透传到 managed；两者同时给出且非空才启用。缺一、空值、账本不存在/不可读、replay 失败、approvalRef 不符须走现有输入错误（exit 2、无栈）并有稳定 code；在 stateDir/journal/worktree/attempt_started/spawn/账本写入前拒绝，绝不自动 init。无 flags 的旧 managed 行为、输出与退出码不变，不读预算账本、不出现 budget 字段。managed 与 dry-run/profile/policy/run-evidence/run-continue 的旧互斥仍保留；更新 CLI help/usage 以与行为一致。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C1.md`。 | docs/engineering/evidence/PF-RUN-BUDGET-02/C1.md |
| C2 | 冻结计划与启动前预占。 启用预算时，将预算绑定（绝对 ledger path、approvalRef、unit）随既有 `plan_frozen`/`ManagedRunPlan` 持久化，旧 plan 无字段时保持 disabled；不得改 `src/core/managed-job.ts` 的 known event/reducer。每个实际 attempt 在 worktree 创建、attempt_started 落账或子进程 spawn 之前，以 `runBudgetRequestId(runId,attempt)` 调已验收 `runBudgetReserve`，且每次 attempt 恰好一次。必须同时覆盖：accept `--cmd` 首启、queued 的 `job start`、quota handoff 的新 attempt、soft/hard deadline takeover 后的新 attempt。reserve 拒绝时不得落 attempt_started/建 worktree/spawn，也不得尝试其它候选；初始受理须不留下可列出的已受理 job，handoff 则停到需要介入的状态并提出稳定 gate code。reserve 后退到本地异常须立即用同 requestId settle 为最坏（incomplete）再抛错。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C2.md`。 | docs/engineering/evidence/PF-RUN-BUDGET-02/C2.md |
| C3 | 结束结算与诚实 usage。 任何成功 reserve 的 managed attempt 必须恰用同 ledger + 同 requestId 结算一次：覆盖正常退出观察后的 succeeded/auth/quota/delivery_failed、soft/hard deadline 的 takeover（成功或 unsafe）、`jobCancel`、`job stop --drain`，以及 reserve 后本地异常；在下一次 launch/reserve 或成功终态之前完成。因当前 managed 路径没有可信 `RunUsage`/wait status，必须以缺失 usage 且非 complete（incomplete）由 gate 按 perRequestCap 最坏全额结算：`charged` 等于 perRequestCap、reason 不得是 `complete-usage`，不得由 stdout/stderr 猜 token 或用 duration。若 settle error 或 exceeded=true，不得记 succeeded 或继续候选，须 fail closed 并露出稳定 gate code。启用预算时 `--json` 能读到 attempt 的 requestId/reserved/charged/reason/exceeded/error；无预算时旧输出 shape 保持。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C3.md`。 | docs/engineering/evidence/PF-RUN-BUDGET-02/C3.md |
| C4 | 不变量、拒绝与恢复边界。 单次 attempt 最多一次 reserve、一次 settle；重复 `job recover`/`job cancel`/`job stop --drain` 不双扣、不二次 reserve，重复结算只依赖 gate 既有幂等/冲突语义，不手工改账本。任何 reserve 成功后发生的 local launch/journal/spawn/验证失败都必须尝试 settle 为 incomplete/缺 usage 的最坏并清 active，不得只 catch 后静默。预算 gate 的 insufficient/active/duplicate/corrupt/lock/limit 等拒绝及 settle error/exceeded 必须 fail closed：停止后续 launch，不重试/不 reset/不充值/不跳过，不截断/修账。外部硬杀造成的未结 active 不得伪称自动恢复；只能如实记未验证，并以 gate 真实状态报冲突。`job status` 保持 read-only，不新增后台轮询或未受控进程。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C4.md`。 | docs/engineering/evidence/PF-RUN-BUDGET-02/C4.md |
| C5 | 离线测试与自检。 新增 `tests/managed-job-budget.test.ts`，全部用临时目录/临时已 init 账本/假本地 executor，无网络/真实模型；至少 18 个用例，覆盖：缺一/空/坏 ledger/replay fail/approval mismatch exit2 且无 journal/worktree/spawn/ledger 改变；无 flags 的 legacy managed 行为与旧测试不变；`--managed --cmd` 首启 reserve→fake exit→`job recover` 结算并清 active；queued accept 不 reserve、`job start` 首启前才 reserve；quota handoff 与 timeout takeover 各为下一 attempt 独立 reserve、前次先 settle，且不足/拒绝不启动下一 attempt；`job cancel`/`job stop --drain` 回收后 settle；reserve 后本地 launch 失败仍 settle；重复 recover/cancel 不双扣；settle failure/exceeded 阻断成功终态与后续候选；没有 usage 时 charged=perRequestCap、reason 不是 complete-usage；显式拒绝/异常无子进程或后续 attempt_started。并改为 `tests/run-budget.test.ts` 原 `--managed` 互斥用例的正向/兼容断言。实跑至少 `node --test tests/managed-job-budget.test.ts tests/run-budget.test.ts tests/managed-job-cli.test.ts`、`npm run typecheck`、`npm run docs:check`、`npm run check`；记录 exit、tests/pass/fail 与 duration（全量独占，遇环境错误保留原样）。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C5.md`。 | docs/engineering/evidence/PF-RUN-BUDGET-02/C5.md |
| C6 | 范围、交付门与只读边界。 相对 lead 冻结的 setup S，`git -c core.quotePath=false diff --name-status --no-renames S` 只能包含第 4 节 allowed 的普通文件；`git diff --check S` exit0；不得改 `src/core/budget-gate.ts`、`src/core/managed-job.ts`、`src/commands/run.ts`、`src/commands/job-supervisor.ts`、已验收任务/证据/文档/配置，无新依赖、无符号链接。`node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --json` exit0。按 delivery 合同形成本地受测提交 D 与十节回执（真实命令与退出码、证据、未验证、自决记录、需要人工复核、需要决定、经验检查、本次发现）；不 push、不 gate、不 merge，不在本片真实发起任何模型/网络调用。缺前置、要改禁止文件或需新预算授权就停报 lead。证据：`docs/engineering/evidence/PF-RUN-BUDGET-02/C6.md`。 | docs/engineering/evidence/PF-RUN-BUDGET-02/C6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

2026-12-23 在本仓 cwd 对审计/构建经验做只读三源检索（node src/cli.ts lesson suggest --include-kit --role=builder --tag=<预算|账本|生命周期|状态|崩溃|幂等|并发|测试|回执|契约|预算闸|managed> --limit=5 --json，逐 tag，exit 0）。operator.state=ok（10 条）、project 返回 L-001/L-002、kit.state=unavailable（目录不存在，未检索，不能写无匹配）。命中：预算/账本→OP-010；状态/契约→OP-001；状态/并发/测试→OP-008；测试→OP-003、OP-009、L-001；回执→OP-006、L-002；契约→OP-002、OP-005；幂等→OP-004；managed 无命中。注入 OP-010、OP-001、OP-008；其余 rejected；added=[]；未改账本/kit。

### OP-010 (hit: operator; tag 预算/账本)

- Rule: 输入与账本预检失败用 RunInputError（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 RunResult.budget（ok=false、CLI exit 1、保留 budget.error.code 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。
- Why: C1/C2/C4 要区分显式预算输入错误 (exit2) 与 managed launch 的 reserve/settle 拒绝（exit非0、稳定 gate code、停后续 attempt），不能把预算拒绝报成成功或误报输入。
- Evidence: operator ledger OP-010；2026-12-23 node src/cli.ts lesson suggest --include-kit --role=builder --tag=预算 --limit=5 --json

### OP-001 (hit: operator; tag 状态/契约)

- Rule: 外部共享状态要同时锁定路径纯函数、读路径零副作用、来源域/合并后上限、写前脱敏四件事；缺一件就会把“看不见的状态”带进契约。
- Why: 预算 ledger 是跨 managed attempt/跨进程的共享状态：只读 preflight 与幂等写必须分清，所有 attempt 对同 ledger/path/requestId 操作。
- Evidence: operator ledger OP-001；2026-12-23 node src/cli.ts lesson suggest --include-kit --role=builder --tag=状态 --limit=5 --json

### OP-008 (hit: operator; tag 状态/并发/测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 要跑全量；沿已验收 op 只在独占时运行，不把并发 load 误红归因代码。
- Evidence: operator ledger OP-008；2026-12-23 node src/cli.ts lesson suggest --include-kit --role=builder --tag=并发 --limit=5 --json

### Rejected

- OP-002: 非阻断 warning 的 stderr 消费者不属于本预算接线范围。
- OP-003: git hook 安装不在本任务。
- OP-004: 托管文档块幂等合并不属于 managed budget。
- OP-005: 文档检查器实现经验不属本任务。
- OP-006: doc_impact 核对由既有 check-return 管；本包只有 note，不改该机制。
- OP-007: dev-server HMR 忽略策略与预算接线无关。
- OP-009: 临时锁/run-evidence 封存顺序属于已验证证据实现；本包只调预算 gate 的既有锁。
- L-001: 跨入口复用做法属实现侧；本包只要求新测试覆盖同源 managed 路径，不重写前台逻辑。
- L-002: 缺失 usage 的既有共享判定由已验收 budget-gate/run-budget 提供；本包不改其 core。

## Document impact

- Note: 本包只新增 managed 预算接线 helper/CLI/测试证据与回执；run/job help 在 src/cli.ts 内更新。按 B1 口径不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，因此无必须更新的既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths；已验收预算闸、前台 run、managed reducer/core、既有任务/证据/配置只读。若必须改 allowed 外，停报 lead，不能偷改。
- [ ] 没有显式 pair 不得启用预算；不得默认 ledger/approval；不得自动 init/reset/recharge；未给两项时旧 managed 行为不变。
- [ ] 每次实际 attempt 必须有且仅有一次成功 reserve（在没有执行前不得绕过）；每次已成功 reserve 的 attempt 必须有且仅有一次 settle；任何本地失败后都不得遗留 active。
- [ ] 预算拒绝、replay/corrupt/lock/settle 失败或 exceeded 必须 fail closed：不转发/不新建 attempt/spawn、不记 succeeded、不试其它候选、不伪造结算。
- [ ] 不把 managed 缺结构化 usage 说成实际用量或官方账单；沿用 worst-case incomplete；不虚构已自动结算/崩溃恢复。
- [ ] 不 push、不 gate、不 commit 以外的写操作；外席/已验收文件不改；缺前置或合同需扩大即停报 lead。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 180
- Extension minutes: 120
- Source: package
- Confidence: medium
- Basis: managed 生命周期接线跨 accept/launchAttempt/recover handoff/takeover/jobStart/cancel；需改 managed job/CLI 和测试，新增至少 18 个离线 fake-executor/临时 ledger 用例与全量自检，无真实模型/网络。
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
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
