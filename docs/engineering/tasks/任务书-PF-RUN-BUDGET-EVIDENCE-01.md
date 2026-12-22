---
title: "PF-RUN-BUDGET-EVIDENCE-01 · E1-D 前台 flow run 的显式预算闸与 run-evidence 组合（离线）"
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
verified_against: 7d3adfeae7d41668f83f23c857e1dd8362f4cc7c
authoring:
  seat: Astra
  output_ref: astra-01/PF-RUN-BUDGET-EVIDENCE-01/v1
  content_sha256: ab18b891882e4cad4fdb24fe8c705a953a74b09130fdd3ec3b4fce4e7f17a2ee
---

# PF-RUN-BUDGET-EVIDENCE-01 · E1-D 前台 flow run 的显式预算闸与 run-evidence 组合（离线）

> 状态：Astra 2026-12-23 的 E1 剩余离线片候选草案（只写 .scratch）；**未审签、未派工、未落 tracked**。lead 审阅语义、写集和冻结 setup 后另行签发；本包不是 E1 全项收口，也不含真实模型/网络调用。

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 7d3adfeae7d41668f83f23c857e1dd8362f4cc7c
- Read-only: no
- Allowed paths: src/commands/run.ts, src/commands/run-evidence.ts, src/cli.ts, tests/run-evidence-runner.test.ts, tests/run-budget-evidence-runner.test.ts, docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/**, docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md
- Forbidden paths: .git/**, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json, docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md, src/core/authoring.ts, src/core/authoring-source-evidence.ts, src/core/task-package.ts, src/core/brief.ts, src/core/contract-seal.ts, src/core/exec-contract.ts, src/core/e1-projection.ts, src/core/e1-preflight.ts, src/core/e1-originals.ts, src/core/e1-owner-record.ts, src/core/e1-owner-seal.ts, src/core/role-view.ts, src/core/budget-gate.ts, src/core/run-evidence.ts, src/core/run-continue.ts, src/commands/auto.ts, src/commands/check-return.ts, src/commands/task.ts, src/commands/gate.ts, src/commands/doc.ts, src/tools/**, plugin/**, skills/**, scripts/**, AGENTS.md, docs/DESIGN.md, tests/authoring.test.ts, tests/authoring-source-evidence.test.ts, tests/exec-contract.test.ts, tests/e1-projection.test.ts, tests/e1-preflight.test.ts, tests/e1-originals.test.ts, tests/e1-owner-record.test.ts, tests/e1-owner-seal.test.ts, tests/managed-job-cli.test.ts, tests/auto.test.ts, tests/mcp-server.test.ts, tests/task-package-core.test.ts, tests/role-view.test.ts, tests/budget-gate.test.ts, tests/run-evidence.test.ts, tests/run-continue.test.ts, docs/engineering/tasks/PF-E1-ORIGINALS-01.task.json, docs/engineering/tasks/任务书-PF-E1-ORIGINALS-01.md, docs/engineering/tasks/交付-PF-E1-ORIGINALS-01.md, docs/engineering/evidence/PF-E1-ORIGINALS-01/**, docs/engineering/tasks/PF-E1-OWNER-REASON-02.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-REASON-02.md, docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md, docs/engineering/evidence/PF-E1-OWNER-REASON-02/**, docs/engineering/tasks/PF-E1-OWNER-RECORD-01.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-RECORD-01.md, docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md, docs/engineering/evidence/PF-E1-OWNER-RECORD-01/**, docs/engineering/tasks/PF-E1-OWNER-SEAL-01.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-SEAL-01.md, docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md, docs/engineering/evidence/PF-E1-OWNER-SEAL-01/**, docs/engineering/tasks/PF-E1-PREFLIGHT-01.task.json, docs/engineering/tasks/任务书-PF-E1-PREFLIGHT-01.md, docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md, docs/engineering/evidence/PF-E1-PREFLIGHT-01/**, docs/engineering/tasks/PF-E1-PROJECTION-01.task.json, docs/engineering/tasks/任务书-PF-E1-PROJECTION-01.md, docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md, docs/engineering/evidence/PF-E1-PROJECTION-01/**, docs/engineering/evidence/PF-E1-SOURCE-DRY-01/**, docs/engineering/tasks/PF-RUN-BUDGET-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md, docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md, docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**, docs/engineering/evidence/PF-STAGE-AUD-04/**, docs/engineering/tasks/PF-STAGE-AUD-04.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-04.md, docs/engineering/tasks/交付-PF-STAGE-AUD-04.md, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-01.md, docs/engineering/evidence/PF-RUN-BUDGET-01/**, src/commands/job-supervisor.ts, src/core/managed-job.ts, src/core/run-budget.ts, src/commands/run-budget.ts, src/commands/managed-job.ts
- Risk: L3

### Required reading

- AGENTS.md (仓库角色、流程、路径与硬规则)
- skills/project-flow-builder/SKILL.md (builder 执行与回执职责)
- skills/project-flow/SKILL.md (project-flow 流程总览)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness.md (E1 剩余缺口与组合片背景（E1 未收口）)
- docs/engineering/plans/next-phase-20261222/PLAN.md (当前阶段范围)
- docs/engineering/plans/PF-ROUTING-02B0/contract.md (managed 状态机边界；本片不改)
- docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md (B1 已验收审查)
- docs/engineering/review/审查-PF-RUN-EVIDENCE-02-2026-12-23.md (B2 已验收审查)
- docs/engineering/review/审查-PF-RUN-BUDGET-02-2026-12-23.md (E1-C 已验收审查与剩余边界)
- docs/engineering/tasks/PF-RUN-BUDGET-01.task.json (B1 任务包（只读已验收合同）)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md (B1 任务书)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md (B1 回执)
- docs/engineering/evidence/PF-RUN-BUDGET-01/** (B1 C1–C4 证据与日志)
- docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json (B2 任务包（只读已验收合同）)
- docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md (B2 任务书)
- docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md (B2 回执)
- docs/engineering/evidence/PF-RUN-EVIDENCE-02/** (B2 证据、clean clone/顺序/unknown 依据)
- docs/engineering/tasks/PF-RUN-BUDGET-02.task.json (E1-C 已验收任务边界（只读）)
- docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json (raw evidence roles 与 verify 原始合同)
- src/commands/run.ts (当前前台 runTask 生命周期、互斥与 budget/evidence 摘要)
- src/commands/run-budget.ts (已验收 B1 预算 resolve/reserve/settle helper（只读复用）)
- src/commands/run-evidence.ts (已验收 B2 begin/seal 服务、clean clone 预检与 missing reasons)
- src/core/run-budget.ts (B1 RunBudgetSummary/requestId/usage 映射（只读）)
- src/core/run-evidence.ts (B2 raw roles、classification 与 verify 语义（只读）)
- src/core/budget-gate.ts (已验收预算 gate 的 reserve/settle/replay 语义（只读）)
- src/cli.ts (runRun 选项解析、RUN_USAGE 与 help)
- tests/run-budget.test.ts (B1 既有测试与旧互斥/help 锚点)
- tests/run-evidence-runner.test.ts (B2 runner 测试、旧互斥/help 断言)
- tests/run-evidence.test.ts (B2 evidence core/CLI 测试)
- tests/budget-gate.test.ts (预算 gate 既有测试)
- tests/run.test.ts (既有 run 回归与 helper)
- docs/engineering/evidence/PF-RUN-BUDGET-01/C1.md (B1 选项与兼容证据)
- docs/engineering/evidence/PF-RUN-BUDGET-01/C4.md (B1 失败后最坏结算不变量)
- docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md (B2 选项/互斥旧证据)
- docs/engineering/evidence/PF-RUN-EVIDENCE-02/C4.md (B2 runner 顺序、unknown 与 seal 失败证据)

## Goals and non-goals

### Goal

E1-D 离线接线：在 main 7d3adfeae7d41668f83f23c857e1dd8362f4cc7c 已验收的 B1/B2 上，仅为前台 flow run 打开显式预算 pair 与显式 run-evidence pair 的组合；按同一 attempt 的 reserve→begin→executor→settle→seal 顺序接线，确保 reserve 拒绝先于 begin/queue/start/spawn，reserve 后的本地失败先 worst-case incomplete settle，无 usage 仍由 gate 按 perRequestCap 最坏全额，budget 与 runEvidence 摘要同时保留，证据仅 attempt1 且诚实 unknown 不改。不接 --managed，不改 core/managed reducer/既有任务/账本，不真实调用模型/网络。

### Non-goals

- 不做 B3/run-continue、真实模型/网络/凭据/宿主或证据分类 success 的新语义；不改 --managed 的 E1-C 逻辑。
- 不自动 init/reset/充值/补跑，不增 supervisor/轮询/自动 clone，不写入证据 pack 的额外控制文件，不把预算 ledger 塞进 pack。
- 不修改 src/core/budget-gate.ts、src/core/run-evidence.ts、src/core/run-budget.ts、src/commands/run-budget.ts、src/commands/managed-job.ts、src/commands/job-supervisor.ts、既有 task/book/receipt/evidence/review/ledger/config。
- 不把 B1+B2 的组合结论说成完整 E1、真实模型/宿主/官方账单/B4/E3/E4 收口；不把普通 evidence 的 unknown 用 budget 洗成 success。
- 不 push/gate/merge；不删弱旧测试，只按本片允许的互斥解除更新断言。

## Work items

### C1. 选项组合、只读预检与兼容边界。在 main 7d3adfeae7d41668f83f23c857e1dd8362f4cc1c 的 runTask 上，仅前台 flow run 允许同时给显式 --budget-ledger/--budget-approval-ref 与 --run-evidence-root/--run-evidence-label；只移除 evidence 块中 budget 互斥拒绝（src/commands/run.ts:674-679），不新增 CLI 选项、不改 parser、不自动 init/reset。缺一、空值、非法 label、ledger 不存在/不可读、replay 失败、approvalRef 不符都须在 begin/claim、reserve、queue/start、executor spawn 和任何预算账本写入之前按既有 RunInputError 输入错误 exit2、无栈、稳定 code 拒绝；证据预检（非独立/不 clean clone、HEAD 不匹配、label 已占用等）也必须先于 reserve，并保持账本字节不变、无 evidence 目录/claim/spawn。保留 --run-evidence-* 与 --dry-run、--managed 的互斥；保留 run-continue 与 budget/evidence 的全部旧互斥；--managed 的 E1-C 预算路径不变。保留无 flags legacy 及单开 B1-only/B2-only 的输出/退出码/顺序。更新 RUN_USAGE 与 help（src/cli.ts:234-235,308-310）以说明组合允许、attempt1 only 与边界。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md`

### C2. 同一 attempt 的前置顺序：reserve→begin。当前 beginRunEvidence 在 loop 前（src/commands/run.ts:1060-1093），而 reserve 在 loop 内（:1192-1205）。启用组合时必须把 begin 移入 attempt 内、只在本次 reserve 成功后且在本次 queue/start 写入、attempt ledger 行和 spawnSync 之前调用；begin 沿用 B2 的 workspace(realpath --dir)、baseline(完整 delivery.base OID)、sessionId=runId、taskPath、taskSha 绑定，不放宽 clean independent clone。每 attempt 先以 runBudgetRequestId(runId,attempt) 调 runBudgetReserve；只有 ok:true 且 exitCode 0 才允许 begin。reserve 拒绝时不得 begin，不得创建 root/label/claim，不得 queue/start/spawn/尝试候选，RunResult 有带稳定 code 的 budget error 且无 runEvidence（不伪造 pack），exit1。证据模式仍 limit=1、无 fallback；预算 enabled 不得改变。无预算的 B2-only 保持 begin 先于 queue/start/spawn；无证据的 B1-only 保持原行为。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C2.md。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C2.md`

### C3. 结算、证据封存与双重结果：settle→seal。每个成功 reserve 的 attempt 必须恰用同 ledger、同 requestId settle 一次，并在 seal 之前完成；沿用 B1 的完成判定与 usage 映射（仅 tokens 且已知安全非负 total 可作 usage；无 usage/不完整仍由 gate 按 perRequestCap 最坏全额），不得用 evidence/capture 元数据、stdout/stderr、duration 或 estimate 猜 token。settle 后必须对本次真实观察调用 sealEvidenceOnce 恰一次（覆盖 exit0/非0、quota/auth、timeout、spawn error、local error 等），即使 settle 返回 error 或 exceeded 也不得跳过这次 seal；下一次 launch、成功终态或返回前不得仍有未结算 reserve。settle error/exceeded 必须使该 run 失败并停止后续候选；seal 失败不得重试/覆盖、不得丢 budget。启用组合且 begin 成功时，RunResult JSON 与 human 报告必须同时含原有 budget 与 runEvidence 两个摘要，形状不改（RunResult 已有可选字段，serialize 已 spread）；budget.attempts 的 requestId/charged/reason/exceeded/error 与 ledger 相符。ok 仍须 runOk && evidenceGateOk，不得因有 budget 而把普通证据 capture 的 unknown 改成功；普通 combined 可能 exit1，不得伪称完整多题/真实调用成功。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C3.md。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C3.md`

### C4. 失败不变量、无残留 active 与目录共存。reserve 成功后、正常 settle 前发生任何抛出或提前停止（尤其 beginRunEvidence 失败，或 begin 后的本地 capture/记录/验证失败）都必须在重抛前用同 ledger/requestId 调 settleRunBudgetAttempt，completed:false、不带 usage（incomplete；gate 拒绝则原样记录 error，不能伪造清除）。外层 catch 必须先把 pending reservation 结算，再做 seal 或重抛，不能沿用当前先 seal 后 settle；正常 settle 前先清 pending，保证最多一次 reserve/一次 settle、不双扣、不自动重试。begin 在 reserve 后失败时不得 queue/start/写 attempt ledger/spawn，并应使 ledger 有该 reserve 的 worst-case settlement 后 active 归 null（若 gate 本身可结算）；settle 失败/超限要 budgetStop/runOk=false，不得继续 fallback，且仍只 seal 一次。seal 失败发生在 settle 之后时不得留 active，也不得丢掉 budget；重复读 result/ledger/证据不再改写原件。修改 src/commands/run-evidence.ts 的 RUNNER_CAPTURE_MISSING_REASONS 中 budget-before/budget-after 的旧互斥说明为不放宽的诚实缺省原因（不伪造这两角色）。允许 budget 文件与 evidence root 同一普通父目录共存，但不得把 ledger 放证据 <root>/<label> 包内（seal 要求未封存 pack 只有 claim.json）；测试放 clone 外；不得新增 supervisor/轮询或自动 clone。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C4.md。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C4.md`

### C5. 离线测试与自检。新增 tests/run-budget-evidence-runner.test.ts，全部临时目录/临时已 init 账本/假本地 executor，无网络/真实模型，至少 18 个用例，覆盖：两对选项缺一/空/坏 ledger/replay fail/approval mismatch（exit2 且无 reserve/claim/spawn、ledger 原字节不变）；证据不 clean/共享 common-dir/HEAD 不符与 valid budget 组合时在 reserve 前拒（ledger 原字节不变、无 root/claim）；无 flags legacy、B1-only、B2-only 与原测试不变；组合成功路径的 reserve→begin→queue/start→spawn→settle→seal 次序（spawn 前 ledger 有 active 且 claim 存在；返回后 active=null、manifest 存在、两项结果同时出现）、证据仍 attempt1 only 不 fallback；reserve 不足/已有 active 拒绝不建 evidence；begin 在 reserve 后失败→同 requestId worst-case settle、active=null、无 spawn；timeout/spawn error/quota/auth/receipt validation 失败→按 B1 结算再 seal，无重试；settle error/exceeded→停止候选且仍 seal；seal 失败→预算已结算/不丢 budget；无 usage 与 tokens 已知整数、非 tokens 的 B1 usage 规则；预算账本与 evidence root 同父目录 sibling 共存；同时验证 JSON+human 的 budget/runEvidence 和更新后 help。同步更新 tests/run-evidence-runner.test.ts 第 336-357/396-404 的旧互斥断言，保留其他 guard 与旧测试强度。实跑至少 node --test tests/run-budget-evidence-runner.test.ts tests/run-evidence-runner.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/budget-gate.test.ts tests/run.test.ts、npm run typecheck、npm run docs:check、npm run check（全量独占 OP-008，遇环境错误保留原样），记录 exit/tests/pass/fail/duration。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C5.md。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C5.md`

### C6. 范围、交付门与只读边界。相对 lead 冻结的 setup OID S，git -c core.quotePath=false diff --name-status --no-renames S 与 git diff --check S 只能包含 allowed_paths 中的普通文件（7 条：src/commands/run.ts、src/commands/run-evidence.ts、src/cli.ts、tests/run-evidence-runner.test.ts、tests/run-budget-evidence-runner.test.ts、docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/**、docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md）；不得改 src/core/run-evidence.ts、src/core/run-budget.ts、src/commands/run-budget.ts、src/core/budget-gate.ts、src/commands/managed-job.ts 或 managed-job/job-supervisor/run-continue/既有 B1/B2/B3/E1-C 任务、证据、审查、账本、配置、依赖、符号链接或重命名。node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --json 须 exit0/errors[]/warnings[]。按 delivery 合同形成本地受测提交 D 与十节完整回执（真实命令+exit、证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现）；不 push/gate/merge，不在本片真实发起模型/网络/凭据调用。需改 allowed 外或 core 语义立即停报 lead。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C6.md。

- Evidence: `docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 选项组合、只读预检与兼容边界。在 main 7d3adfeae7d41668f83f23c857e1dd8362f4cc1c 的 runTask 上，仅前台 flow run 允许同时给显式 --budget-ledger/--budget-approval-ref 与 --run-evidence-root/--run-evidence-label；只移除 evidence 块中 budget 互斥拒绝（src/commands/run.ts:674-679），不新增 CLI 选项、不改 parser、不自动 init/reset。缺一、空值、非法 label、ledger 不存在/不可读、replay 失败、approvalRef 不符都须在 begin/claim、reserve、queue/start、executor spawn 和任何预算账本写入之前按既有 RunInputError 输入错误 exit2、无栈、稳定 code 拒绝；证据预检（非独立/不 clean clone、HEAD 不匹配、label 已占用等）也必须先于 reserve，并保持账本字节不变、无 evidence 目录/claim/spawn。保留 --run-evidence-* 与 --dry-run、--managed 的互斥；保留 run-continue 与 budget/evidence 的全部旧互斥；--managed 的 E1-C 预算路径不变。保留无 flags legacy 及单开 B1-only/B2-only 的输出/退出码/顺序。更新 RUN_USAGE 与 help（src/cli.ts:234-235,308-310）以说明组合允许、attempt1 only 与边界。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md。 | docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md |
| C2 | 同一 attempt 的前置顺序：reserve→begin。当前 beginRunEvidence 在 loop 前（src/commands/run.ts:1060-1093），而 reserve 在 loop 内（:1192-1205）。启用组合时必须把 begin 移入 attempt 内、只在本次 reserve 成功后且在本次 queue/start 写入、attempt ledger 行和 spawnSync 之前调用；begin 沿用 B2 的 workspace(realpath --dir)、baseline(完整 delivery.base OID)、sessionId=runId、taskPath、taskSha 绑定，不放宽 clean independent clone。每 attempt 先以 runBudgetRequestId(runId,attempt) 调 runBudgetReserve；只有 ok:true 且 exitCode 0 才允许 begin。reserve 拒绝时不得 begin，不得创建 root/label/claim，不得 queue/start/spawn/尝试候选，RunResult 有带稳定 code 的 budget error 且无 runEvidence（不伪造 pack），exit1。证据模式仍 limit=1、无 fallback；预算 enabled 不得改变。无预算的 B2-only 保持 begin 先于 queue/start/spawn；无证据的 B1-only 保持原行为。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C2.md。 | docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C2.md |
| C3 | 结算、证据封存与双重结果：settle→seal。每个成功 reserve 的 attempt 必须恰用同 ledger、同 requestId settle 一次，并在 seal 之前完成；沿用 B1 的完成判定与 usage 映射（仅 tokens 且已知安全非负 total 可作 usage；无 usage/不完整仍由 gate 按 perRequestCap 最坏全额），不得用 evidence/capture 元数据、stdout/stderr、duration 或 estimate 猜 token。settle 后必须对本次真实观察调用 sealEvidenceOnce 恰一次（覆盖 exit0/非0、quota/auth、timeout、spawn error、local error 等），即使 settle 返回 error 或 exceeded 也不得跳过这次 seal；下一次 launch、成功终态或返回前不得仍有未结算 reserve。settle error/exceeded 必须使该 run 失败并停止后续候选；seal 失败不得重试/覆盖、不得丢 budget。启用组合且 begin 成功时，RunResult JSON 与 human 报告必须同时含原有 budget 与 runEvidence 两个摘要，形状不改（RunResult 已有可选字段，serialize 已 spread）；budget.attempts 的 requestId/charged/reason/exceeded/error 与 ledger 相符。ok 仍须 runOk && evidenceGateOk，不得因有 budget 而把普通证据 capture 的 unknown 改成功；普通 combined 可能 exit1，不得伪称完整多题/真实调用成功。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C3.md。 | docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C3.md |
| C4 | 失败不变量、无残留 active 与目录共存。reserve 成功后、正常 settle 前发生任何抛出或提前停止（尤其 beginRunEvidence 失败，或 begin 后的本地 capture/记录/验证失败）都必须在重抛前用同 ledger/requestId 调 settleRunBudgetAttempt，completed:false、不带 usage（incomplete；gate 拒绝则原样记录 error，不能伪造清除）。外层 catch 必须先把 pending reservation 结算，再做 seal 或重抛，不能沿用当前先 seal 后 settle；正常 settle 前先清 pending，保证最多一次 reserve/一次 settle、不双扣、不自动重试。begin 在 reserve 后失败时不得 queue/start/写 attempt ledger/spawn，并应使 ledger 有该 reserve 的 worst-case settlement 后 active 归 null（若 gate 本身可结算）；settle 失败/超限要 budgetStop/runOk=false，不得继续 fallback，且仍只 seal 一次。seal 失败发生在 settle 之后时不得留 active，也不得丢掉 budget；重复读 result/ledger/证据不再改写原件。修改 src/commands/run-evidence.ts 的 RUNNER_CAPTURE_MISSING_REASONS 中 budget-before/budget-after 的旧互斥说明为不放宽的诚实缺省原因（不伪造这两角色）。允许 budget 文件与 evidence root 同一普通父目录共存，但不得把 ledger 放证据 <root>/<label> 包内（seal 要求未封存 pack 只有 claim.json）；测试放 clone 外；不得新增 supervisor/轮询或自动 clone。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C4.md。 | docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C4.md |
| C5 | 离线测试与自检。新增 tests/run-budget-evidence-runner.test.ts，全部临时目录/临时已 init 账本/假本地 executor，无网络/真实模型，至少 18 个用例，覆盖：两对选项缺一/空/坏 ledger/replay fail/approval mismatch（exit2 且无 reserve/claim/spawn、ledger 原字节不变）；证据不 clean/共享 common-dir/HEAD 不符与 valid budget 组合时在 reserve 前拒（ledger 原字节不变、无 root/claim）；无 flags legacy、B1-only、B2-only 与原测试不变；组合成功路径的 reserve→begin→queue/start→spawn→settle→seal 次序（spawn 前 ledger 有 active 且 claim 存在；返回后 active=null、manifest 存在、两项结果同时出现）、证据仍 attempt1 only 不 fallback；reserve 不足/已有 active 拒绝不建 evidence；begin 在 reserve 后失败→同 requestId worst-case settle、active=null、无 spawn；timeout/spawn error/quota/auth/receipt validation 失败→按 B1 结算再 seal，无重试；settle error/exceeded→停止候选且仍 seal；seal 失败→预算已结算/不丢 budget；无 usage 与 tokens 已知整数、非 tokens 的 B1 usage 规则；预算账本与 evidence root 同父目录 sibling 共存；同时验证 JSON+human 的 budget/runEvidence 和更新后 help。同步更新 tests/run-evidence-runner.test.ts 第 336-357/396-404 的旧互斥断言，保留其他 guard 与旧测试强度。实跑至少 node --test tests/run-budget-evidence-runner.test.ts tests/run-evidence-runner.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/budget-gate.test.ts tests/run.test.ts、npm run typecheck、npm run docs:check、npm run check（全量独占 OP-008，遇环境错误保留原样），记录 exit/tests/pass/fail/duration。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C5.md。 | docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C5.md |
| C6 | 范围、交付门与只读边界。相对 lead 冻结的 setup OID S，git -c core.quotePath=false diff --name-status --no-renames S 与 git diff --check S 只能包含 allowed_paths 中的普通文件（7 条：src/commands/run.ts、src/commands/run-evidence.ts、src/cli.ts、tests/run-evidence-runner.test.ts、tests/run-budget-evidence-runner.test.ts、docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/**、docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md）；不得改 src/core/run-evidence.ts、src/core/run-budget.ts、src/commands/run-budget.ts、src/core/budget-gate.ts、src/commands/managed-job.ts 或 managed-job/job-supervisor/run-continue/既有 B1/B2/B3/E1-C 任务、证据、审查、账本、配置、依赖、符号链接或重命名。node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --json 须 exit0/errors[]/warnings[]。按 delivery 合同形成本地受测提交 D 与十节完整回执（真实命令+exit、证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现）；不 push/gate/merge，不在本片真实发起模型/网络/凭据调用。需改 allowed 外或 core 语义立即停报 lead。证据 docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C6.md。 | docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 写入只限 allowed_paths 的 7 条；不改预算/证据 core、budget-gate、managed-job、既有任务/回执/证据/账本、配置或依赖。
- Transactions and side effects: 所有显式输入与 clean clone 预检先于 reserve；同一 attempt 顺序为 reserve→begin→queue/start→spawn→settle→seal；任何 reserve 后 throw 先 worst-case incomplete settle 再 seal/重抛。
- Idempotency and concurrency: 每 attempt 至多一 reserve/一 settle/一 seal；不自动重试、双扣、reset 或充值；全量 npm run check 按 OP-008 独占。
- Rejection paths: 缺一/空/坏 ledger/replay/approval mismatch 为 exit2 无栈且无 claim/reserve/spawn；reserve 运行期拒绝是 exit1 + 稳定 gate code；--managed/--dry-run/--run-continue 的旧互斥保留。
- Red lines: 不伪造 completion/usage/budget-before/after 或 evidence success；不把这一组合说成完整 E1；需要扩 allowed 或改 core 时停报 lead。

## Experience

### Search record

2026-12-23 在本仓 cwd 对 builder 做只读三源检索：node src/cli.ts lesson suggest --include-kit --role=builder --tag=<预算|证据|生命周期|幂等|并发|测试|离线|失败|验收|封存|回执|状态> --limit=5 --json，逐 tag exit0。operator.state=ok（11 条）、project 返回 L-001/L-002、kit.state=unavailable（目录不存在，未检索，不能写无匹配）。命中：预算/离线/失败→OP-010；证据/回执→OP-006；生命周期/失败→OP-011；幂等→OP-004；并发/测试/失败/状态→OP-008；测试→OP-003、OP-009、L-001；失败→OP-005、L-002；封存→OP-009；状态→OP-001。注入 OP-010/OP-008/OP-009（与本片 exit2 vs 运行拒绝、全量独占、seal 一次边界直接相关）；其余 rejected，OP-011 属 managed 生命周期不照搬；added=[]，未改账本/kit。

### OP-010 (hit: operator; tag 预算/离线/失败)

- Rule: 输入与账本预检失败用 RunInputError（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 RunResult.budget（ok=false、CLI exit 1、保留 budget.error.code 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。
- Why: C1/C2/C3/C4 继续区分显式预算输入错误 (exit2) 与运行期 reserve/settle 拒绝 (exit1、稳定 code、停止候选)，不在组合模式重写这一语义。
- Evidence: operator ledger OP-010；2026-12-23 lesson suggest --include-kit --role=builder --tag=预算 --limit=5 --json

### OP-008 (hit: operator; tag 并发/测试/失败/状态)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 要跑新增定向与 npm run check；全量仍须独占，不能与其它全量并发。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=builder --tag=测试 --limit=5 --json

### OP-009 (hit: operator; tag 测试/封存)

- Rule: 临时锁文件必须在写 manifest 之后、读取最终快照/自验之前删除（finally 保留兜底），并用真实封存到 verify 的回归测试固定该顺序。
- Why: C3/C4 要重排 settle→seal 且保持 B2 的 seal 一次/verify/不覆盖语义；不修改已验收 core。
- Evidence: operator ledger OP-009；2026-12-23 lesson suggest --include-kit --role=builder --tag=封存 --limit=5 --json

### Rejected

- OP-002: 非阻断 warning 的 stderr 消费者不属于本预算×证据接线范围。
- OP-003: git hook 安装不在本任务。
- OP-004: 托管文档块幂等合并与预算/证据无关。
- OP-005: 文档检查器实现经验不属本任务。
- OP-006: doc_impact 核对由既有 check-return 管；本包只有 note，不改该机制。
- OP-007: dev-server HMR 与预算/证据无关。
- L-001: 跨入口共享纯函数经验不直接用于本片；本片在单个 runner 内组合，不新建跨入口分类器。
- L-002: 缺失 usage 判定已在已验收 budget-gate/run-budget 中，不改 core。
- OP-011: OP-011 是 managed 计划／launch/显式结束时的预算生命周期经验，本片只做前台组合，不照搬 managed 语义。

## Document impact

- Note: 本包只新增/修改前台预算×证据组合接线、测试、证据与回执；run usage/help 文字在 src/cli.ts 内更新。按 B1/B2 口径不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，因此无必须更新的既有文档。按 B1/B2 口径不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，因此无必须更新的既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 写入只限本包 allowed_paths 的 7 条；其它源码、core、既有 B1/B2/E1-C 产物、任务/账本、docs 或配置只读。
- [ ] 审计必须由 auditor 独立做，但本包 builder 须自己实跑命令：exit 原样取得不得被管道吞，每条判据给 file:line / 命令/exit/关键输出；未跑写未验证。
- [ ] reserve 成功后才 begin；begin 只能在当前 attempt 的 queue/start attempt 行和 spawn 之前；不允许先 begin 后 reserve。
- [ ] 任何 reserve 后 throw 必须先 worst-case incomplete settle 再 seal/重抛；不得留没尝试结算的 active；不重试/双扣/自动清账。
- [ ] 不得伪造 completion/outputComplete/final/session-trace/budget-before/budget-after/usage 或把 budget 当 proof 的 success；seal 失败不覆盖/重试。
- [ ] 不 checkout/reset/stash 被审仓库；缺前置、需扩 allowed 或需真实模型/网络时停报 lead。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 按 output_schema 写十节，尽量简短并保留命令、退出码与证据定位。

## Verification plan

- Static checks: node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --json；npm run typecheck；npm run docs:check。
- Unit/integration: node --test tests/run-budget-evidence-runner.test.ts tests/run-evidence-runner.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/budget-gate.test.ts tests/run.test.ts；npm run check（独占）；记录真实 exit/tests/pass/fail/duration。
- Negative cases: 缺一/空/坏 ledger/replay fail/approval mismatch 等须 exit2、无栈、无 claim/reserve/spawn；运行期拒绝、settle failure/exceeded 原样记 exit/error。
- Unverified: 外部 SIGKILL 后未被显式触达的 active、真实模型/网络/凭据、官方账单、完整 E1/E3/E4。

## 派单预算

- Effective minutes: 150
- Extension minutes: 90
- Source: package
- Confidence: medium
- Basis: 在已验收 B1/B2 上只做前台组合与顺序调整：run.ts/run-evidence.ts/cli.ts + 更新旧 assertions + 新组合测试；不改预算/证据 core 或 managed。无真实模型/网络。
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

- Receipt: docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
