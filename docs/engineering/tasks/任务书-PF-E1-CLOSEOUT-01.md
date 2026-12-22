---
title: "PF-E1-CLOSEOUT-01 · E1 整项收口独立审阅：四入口离线接线与已验收公共流程"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: auditor
owner: independent-auditor
reviewer: lead
risk: L3
review_level: L3
read_only: true
plan_version: 1
last_verified: 2026-12-23
verified_against: 9a93f99430a6f7bc52c80a367af9254d89f5dc77
authoring:
  seat: Astra
  output_ref: astra-01/PF-E1-CLOSEOUT-01/v1
  content_sha256: 6d1f20dc1ddd1a00e09f3e3d070b755d77ee8f28f5c739111f1ed401cf70ee45
---
# PF-E1-CLOSEOUT-01 · E1 整项收口独立审阅：四入口离线接线与已验收公共流程


**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、验收结论或授权；lead 审阅范围、写集和固定水位后另行 setup、签发并派工。本任务为**独立只读整项审阅**（不是新代码包）：只写本审阅回执和 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/**`，不改被审源码、测试、验收记录、main、账本或历史任务。

> Role：auditor；`read_only=true`；owner=independent-auditor；reviewer=lead；risk/review_level=L3。

## 0. lead 的 E1 收口范围裁定（本审阅的唯一验收边界）

2026-12-23 lead 按 PLAN H.3 字面裁定：**本次 E1 整项验收只覆盖“四入口 `brief` / `dispatch` / `run` / `run --managed` 接入已验收公共流程的离线接线与测试”**，即 E1-A 的共享准入 + E1-B1/B2/B3 + E1-C + E1-D 的已验收切片，按各入口适用。

- 明确**不要求所有跨组合都做完**；仍显式互斥的如 managed evidence、run-continue 组合等，记为**未支持**，不作为本片缺陷或未满足。
- 真实宿主/模型、旧 E1 owner 签发/信任根/原件库、旧包逐项审批**不**作为本次整项验收门槛，全部记为后续另行批准/未验证。
- 旧 `PF-FIXED-LAYOUT` 未关闭的旧要求记为**历史未核**，不冒充已满足。
- 本审阅只给整项建议；E1 整项正式采纳/验收仍由 lead 作出。审核席不得把某个切片的 `ACCEPTED_WITH_LIMITATION` 当作整项通过，也不得把 lead 的裁定扩成“所有组合已完成”。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 9a93f99430a6f7bc52c80a367af9254d89f5dc77
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-E1-CLOSEOUT-01.md, docs/engineering/evidence/PF-E1-CLOSEOUT-01/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-STAGE-AUD-01/**, docs/engineering/evidence/PF-STAGE-AUD-02/**, docs/engineering/evidence/PF-AUTHOR-ROLE-02/**, docs/engineering/evidence/PF-EXEC-BRIEF-01/**, docs/engineering/evidence/PF-RECEIPT-HELPER-01/**, docs/engineering/evidence/PF-TOKEN-02/**, docs/engineering/evidence/PF-BUDGET-GATE-01/**, docs/engineering/evidence/PF-RUN-EVIDENCE-01/**, docs/engineering/evidence/PF-RUN-CONTINUE-01/**, docs/engineering/tasks/PF-AUTHOR-ROLE-02.task.json, docs/engineering/tasks/任务书-PF-AUTHOR-ROLE-02.md, docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md, docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json, docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md, docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md, docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json, docs/engineering/tasks/任务书-PF-RECEIPT-HELPER-01.md, docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md, docs/engineering/tasks/PF-TOKEN-02.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02.md, docs/engineering/tasks/交付-PF-TOKEN-02.md, docs/engineering/tasks/PF-BUDGET-GATE-01.task.json, docs/engineering/tasks/任务书-PF-BUDGET-GATE-01.md, docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md, docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-01.md, docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md, docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-01.md, docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md, docs/engineering/tasks/PF-STAGE-AUD-01.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-01.md, docs/engineering/tasks/交付-PF-STAGE-AUD-01.md, docs/engineering/tasks/PF-STAGE-AUD-03.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-03.md, gate.json, package.json, package-lock.json, models.json, models.example.json, .flow.json, .scratch/**, docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**, docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json, docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md, docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md, docs/engineering/tasks/PF-STAGE-AUD-02.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-02.md, docs/engineering/tasks/交付-PF-STAGE-AUD-02.md, docs/engineering/tasks/PF-STAGE-AUD-04.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-04.md, docs/engineering/evidence/PF-STAGE-AUD-03/**, docs/engineering/evidence/PF-STAGE-AUD-04/**, docs/engineering/evidence/PF-RUN-BUDGET-01/**, docs/engineering/tasks/PF-RUN-BUDGET-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md, docs/engineering/tasks/PF-STAGE-AUD-05.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-05.md, docs/engineering/evidence/PF-STAGE-AUD-05/**, docs/engineering/tasks/交付-PF-STAGE-AUD-05.md, docs/engineering/evidence/PF-RUN-EVIDENCE-02/**, docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json, docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md, docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md, docs/engineering/tasks/PF-STAGE-AUD-06.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-06.md, docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md, docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md, docs/engineering/evidence/PF-RUN-CONTINUE-02/**, docs/engineering/tasks/PF-STAGE-AUD-07.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-07.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/**, docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-HARNESS-01.md, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md, docs/engineering/evidence/PF-STAGE-AUD-07/**, docs/engineering/tasks/交付-PF-STAGE-AUD-07.md, docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**, docs/engineering/evidence/PF-STAGE-AUD-08/**, docs/engineering/tasks/PF-STAGE-AUD-08.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-08.md, docs/engineering/tasks/交付-PF-STAGE-AUD-08.md, docs/engineering/evidence/PF-STAGE-AUD-09/**, docs/engineering/tasks/PF-STAGE-AUD-09.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-09.md, docs/engineering/tasks/交付-PF-STAGE-AUD-09.md, docs/engineering/evidence/PF-RUN-BUDGET-02/**, docs/engineering/tasks/PF-RUN-BUDGET-02.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md, docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/**, docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md, docs/engineering/evidence/PF-STAGE-AUD-10/**, docs/engineering/tasks/PF-STAGE-AUD-10.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-10.md, docs/engineering/tasks/交付-PF-STAGE-AUD-10.md
- Risk: L3

### Required reading

- skills/project-flow-auditor/SKILL.md (auditor 只读职责、结论与回执必需节；本任务按 lead 授权使用 ACCEPTED_WITH_LIMITATION 作为整项建议词)
- AGENTS.md (仓库角色、路径、交付、经验与硬规则)
- docs/engineering/plans/next-phase-20261222/PLAN.md (H.3 E1 整项验收字面要求（135–139 行）与 E1/E3/E4 边界)
- docs/engineering/plans/next-phase-20261222/HANDOFF.md (§5 当前未闭环内容与历史快照（E1:66）；不要把旧快照当现状)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness.md (旧 E1 剩余缺口快照（早于 E1-C/D；只作历史参照，须与当前 main 区分）)
- docs/engineering/plans/PF-FIXED-LAYOUT.md (旧 E1 阻塞文（62–74 行）；只作“历史未核、不冒充已满足”的对照)
- docs/engineering/plans/PF-ROUTING-02B0/contract.md (E1 公共流程、四入口与预算闸的合同背景)
- docs/engineering/evidence/gate-latest.json (当前 main gate 记录：head/worktreeDirty/ok/steps；审核席须实际读回)
- docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json (E1-A 已验收任务包：原范围、allowed_paths、判据（只读）)
- docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md (E1-A 已验收任务书（只读）)
- docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md (E1-A 已验收交付回执；区分它自己的 status 与 lead review 的采纳状态)
- docs/engineering/review/审查-PF-E1-A-2026-12-23.md (E1-A 的 lead 验收记录；status/owner/verified_against、范围与未验证)
- docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/** (E1-A 已验收证据/日志/审计材料（只读）)
- docs/engineering/tasks/PF-RUN-BUDGET-01.task.json (E1-B1 已验收任务包：原范围、allowed_paths、判据（只读）)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md (E1-B1 已验收任务书（只读）)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md (E1-B1 已验收交付回执；区分它自己的 status 与 lead review 的采纳状态)
- docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md (E1-B1 的 lead 验收记录；status/owner/verified_against、范围与未验证)
- docs/engineering/evidence/PF-RUN-BUDGET-01/** (E1-B1 已验收证据/日志/审计材料（只读）)
- docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json (E1-B2 已验收任务包：原范围、allowed_paths、判据（只读）)
- docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md (E1-B2 已验收任务书（只读）)
- docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md (E1-B2 已验收交付回执；区分它自己的 status 与 lead review 的采纳状态)
- docs/engineering/review/审查-PF-RUN-EVIDENCE-02-2026-12-23.md (E1-B2 的 lead 验收记录；status/owner/verified_against、范围与未验证)
- docs/engineering/evidence/PF-RUN-EVIDENCE-02/** (E1-B2 已验收证据/日志/审计材料（只读）)
- docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json (E1-B3 已验收任务包：原范围、allowed_paths、判据（只读）)
- docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md (E1-B3 已验收任务书（只读）)
- docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md (E1-B3 已验收交付回执；区分它自己的 status 与 lead review 的采纳状态)
- docs/engineering/review/审查-PF-RUN-CONTINUE-02-2026-12-23.md (E1-B3 的 lead 验收记录；status/owner/verified_against、范围与未验证)
- docs/engineering/evidence/PF-RUN-CONTINUE-02/** (E1-B3 已验收证据/日志/审计材料（只读）)
- docs/engineering/tasks/PF-RUN-BUDGET-02.task.json (E1-C 已验收任务包：原范围、allowed_paths、判据（只读）)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md (E1-C 已验收任务书（只读）)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md (E1-C 已验收交付回执；区分它自己的 status 与 lead review 的采纳状态)
- docs/engineering/review/审查-PF-RUN-BUDGET-02-2026-12-23.md (E1-C 的 lead 验收记录；status/owner/verified_against、范围与未验证)
- docs/engineering/evidence/PF-RUN-BUDGET-02/** (E1-C 已验收证据/日志/审计材料（只读）)
- docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json (E1-D 已验收任务包：原范围、allowed_paths、判据（只读）)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md (E1-D 已验收任务书（只读）)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md (E1-D 已验收交付回执；区分它自己的 status 与 lead review 的采纳状态)
- docs/engineering/review/审查-PF-RUN-BUDGET-EVIDENCE-01-2026-12-23.md (E1-D 的 lead 验收记录；status/owner/verified_against、范围与未验证)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/** (E1-D 已验收证据/日志/审计材料（只读）)
- src/core/e1-admission.ts (共享纯节点 decideE1Admission（:114）与准入判定边界)
- src/commands/e1-admission.ts (共享快照读取 captureE1Admission（:87）)
- src/core/authoring-source-evidence.ts (canonicalAuthoringTaskBookDigest 的现行定义)
- src/commands/brief.ts (flow brief 入口与 E1 准调用)
- src/commands/dispatch.ts (flow dispatch 入口、旧 dispatch_contract seal 与 E1 准调用)
- src/commands/run.ts (flow run 前台：预算/证据/续写/组合、互斥防护、attempt 与结果摘要)
- src/commands/managed-job.ts (flow run --managed：受理、预算绑定、显式结束路径与 linked worktree)
- src/cli.ts (四入口 CLI 路由、help/RUN_USAGE 与组合互斥错误)
- src/commands/auto.ts (auto next → generateBrief 共享别名)
- plugin/mcp-server.mjs (MCP flow_brief 与 CLI brief 同源别名；只读核验)
- src/core/run-budget.ts (已验收 B1 预算核心：requestId、usage 映射与结果形状)
- src/commands/run-budget.ts (已验收 B1 前台预算 helper)
- src/core/run-evidence.ts (已验收 B2 证据 core：begin/seal/verify)
- src/commands/run-evidence.ts (已验收 B2 runner 证据 helper)
- src/core/run-continue.ts (已验收 B3 advisory 判定与状态语义)
- src/core/budget-gate.ts (已验收预算 gate：reserve/settle/replay 语义)
- src/core/task-package.ts (task validate 与任务包解析依据)
- tests/e1-four-entry.test.ts (E1-A 四入口共享准入与别名测试)
- tests/run-budget.test.ts (B1 前台预算测试（含 E1-D 对旧互斥/兼容断言的更新）)
- tests/run-evidence-runner.test.ts (B2 现场证据接线测试（E1-D 对旧互斥/help 的更新）)
- tests/run-evidence.test.ts (B2 证据 core 测试)
- tests/run-continue-runner.test.ts (B3 前台 run-continue 判定接线测试)
- tests/run-continue.test.ts (B3 run-continue core 测试)
- tests/managed-job-budget.test.ts (E1-C managed 预算 24 个离线测试)
- tests/managed-job-cli.test.ts (managed CLI 既有边界测试)
- tests/run-budget-evidence-runner.test.ts (E1-D 前台预算×证据组合 30 个离线测试)
- docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md (旧 E1 合成片 PF-E1-PREFLIGHT-01 的回执（历史、未见正式采纳；不作为当前验收依据）)
- docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md (旧 E1 合成片 PF-E1-PROJECTION-01 的回执（历史、未见正式采纳；不作为当前验收依据）)
- docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md (旧 E1 合成片 PF-E1-OWNER-RECORD-01 的回执（历史、未见正式采纳；不作为当前验收依据）)
- docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md (旧 E1 合成片 PF-E1-OWNER-REASON-02 的回执（历史、未见正式采纳；不作为当前验收依据）)
- docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md (旧 E1 合成片 PF-E1-OWNER-SEAL-01 的回执（历史、未见正式采纳；不作为当前验收依据）)
- docs/engineering/tasks/交付-PF-E1-ORIGINALS-01.md (旧 E1 合成片 PF-E1-ORIGINALS-01 的回执（历史、未见正式采纳；不作为当前验收依据）)
- docs/engineering/tasks/交付-PF-E1-SOURCE-DRY-01.md (旧 E1 合成片 PF-E1-SOURCE-DRY-01 的回执（历史、未见正式采纳；不作为当前验收依据）)

## Goals and non-goals

### Goal

对 E1 整项收口做独立只读审阅（不是新代码包，不替换 lead 正式验收）。按 lead 的 E1 收口范围裁定（2026-12-23，按 PLAN H.3 字面）：本次 E1 整项验收只覆盖“四入口 brief / dispatch / run / run --managed 接入已验收公共流程的离线接线与测试”——即 E1-A 共享准入、E1-B1/B2/B3、E1-C、E1-D 的已验收切片，按各入口适用；明确不要求所有跨组合都做完（仍显式互斥的 managed evidence、run-continue 组合等记为未支持），不把真实宿主/模型、旧 E1 owner 签发/信任根/原件库、旧包逐项审批作为本次整项验收门槛，全部记为后续另行批准/未验证；旧 PF-FIXED-LAYOUT 未关闭旧要求记历史未核、不冒充已满足。审阅当前 main=9a93f99430a6f7bc52c80a367af9254d89f5dc77 与六个已验收切片的验收记录、现行源码和关键测试/读回；逐入口现状、六份验收一致性、未支持组合/未验证边界，并给整项三选一建议（ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED）。只写本审阅回执和 evidence；不改任何被审内容，未改原件，不把单切片通过扩成整项；最终 E1 正式采纳由 lead 作出。

### Non-goals

- 不新增或修改任何被审源码、测试、任务包/书、六份验收记录、回执、证据、账本或配置；不重做六个切片、不实现新功能；只写本审计的回执与 evidence。
- 不运行 flow gate、auto run、flow run、flow push、commit、push 或合并；不发起真实模型、网络、provider、凭证或预算调用；审计只读。
- 不把全量 npm run check 重跑作为必做；审核席抽样运行指定测试/typecheck/docs:check；若自愿重跑全量必须按 OP-008 独占并如实记录，不能把已存在 gate/别人日志当自己重跑。
- 不把 E3/E4、B4/D2、C3/C5/C6、D5、生产部署/全平台等其它前件或范围纳入本审阅；不重审已验收单包的每个实现细节，只做整项一致性与抽样。
- 不把 lead 的 E1 范围裁定扩成“所有组合完成”；不把未支持组合、真实宿主/模型、旧 E1 owner/信任根/旧包、历史旧要求写成已满足；不把本审阅建议说成 lead 已正式验收。
- 不写 docs/engineering/experience/GEN-*.md、经验账本或其它台账，不晋升经验；未找到/未跑/不可读就写未验证，不猜补。

## Work items

### C1. 逐入口现状、接线与引用验收。在 main=9a93f99430a6f7bc52c80a367af9254d89f5dc77（tree=d5bbd5423295e8b1b51c301bb3b106390dfb39ca，clean）上逐条读回真实入口与调用链，产出恰好四行 brief / dispatch / run / run --managed 的现况表。每行至少写：入口函数和当前 file:line；接到的公共流程（同一 task/book 原始字节快照 → `src/commands/e1-admission.ts:87 captureE1Admission` → `src/core/e1-admission.ts:114 decideE1Admission`，authoring 的 seat/output_ref/waiver 与 canonical 三处相等，旧包 legacy 政策）；适用的已验收分片与 lead 验收记录；负责该入口边的测试/读回证据；本入口“不适用”的能力。当前代码锚应复核到：brief `src/cli.ts:770` → `:799 generateBrief` → `src/commands/brief.ts:249,255`；dispatch `src/cli.ts:843` → `:875 buildDispatchPrompt` → `src/commands/dispatch.ts:312,319`，有 dispatch_contract 时 `:400-406` 走旧 seal；foreground run `src/cli.ts:919` → `:1008 runTask` → `src/commands/run.ts:589,694`；managed `src/cli.ts:919,982` → `src/commands/managed-job.ts:587,604`（accept 时准入，之后 job start/handoff 用冻结 plan）。四入口共享 E1-A；B1/B2/B3/E1-D 只适用 foreground run，E1-C 只适用 managed。brief/dispatch 没有 attempt，不适用预算/证据/续写，不得把它们列为缺口。E1-A 别名（`src/commands/auto.ts:406` → generateBrief；`src/cli.ts:1323` model explain dry-run → runTask；`plugin/mcp-server.mjs` 的 flow_brief → CLI brief）只列作共享准入覆盖，不算第五入口。每行引用原始验收记录（文件名+结论）并区分“已接的公共流程”与“不适用”；若发现入口漏接、无共享准入或调用链断言错误，记 Findings。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/entry-inventory.md`。

- Evidence: `docs/engineering/evidence/PF-E1-CLOSEOUT-01/entry-inventory.md`

### C2. 六个 E1 验收记录与当前 main 的一致性和适用范围。独立读当前 main（9a93f99430a6f7bc52c80a367af9254d89f5dc77，tree d5bbd5423295e8b1b51c301bb3b106390dfb39ca，git status clean），并读 `docs/engineering/evidence/gate-latest.json` 的 head/worktreeDirty/ok 与 check 步骤实测字段（起草时 main=head、worktreeDirty=false、ok=true、check passed/exit0；不得照抄本句，须自行读回；如报告支持，注明 2410/2410 的 readback 来源）。对以下六份 lead 验收记录逐份读回 frontmatter 与结论/范围/未验证：`审查-PF-E1-A-2026-12-23.md`→PF-E1-FOUR-ENTRY-01；`审查-PF-RUN-BUDGET-01-2026-12-23.md`→B1；`审查-PF-RUN-EVIDENCE-02-2026-12-23.md`→B2；`审查-PF-RUN-CONTINUE-02-2026-12-23.md`→B3；`审查-PF-RUN-BUDGET-02-2026-12-23.md`→E1-C；`审查-PF-RUN-BUDGET-EVIDENCE-01-2026-12-23.md`→E1-D。核对 owner=lead、doc_type=review、status=ACCEPTED_WITH_LIMITATION；核对正文确有“本切片 accepted/已验收”及明确“E1整项仍未收口/BLOCKED”的限定，不把其中任何单份当作 E1 整项验收。把每份 review 的 `verified_against` OID 读出并用 git 对象/祖先检查其可达；确认六份刚好覆盖 lead 裁定的六个已验收切片，没有把 B1/B2/B3/E1-C/E1-D 中的未支持组合写进其接受范围。逐份读其“范围/采纳/未验证”行，指出任何与当前 main 冲突或已被更晚验收解决的陈述（例如早期记录仍说 B1+B2 未做、managed 预算未做，之后 E1-D/E1-C 已验收）；不能把过期声明当当前缺口，也不能把更晚验收扩写成整项已收。检查 e3e4-readiness 是早于 E1-C/D 的旧快照，不能充当当前验收依据。列入的 6×接受范围/证据映射表须可定位到审查文件行号或章节。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/acceptance-consistency.md`。

- Evidence: `docs/engineering/evidence/PF-E1-CLOSEOUT-01/acceptance-consistency.md`

### C3. 关键测试、源代码与 gate 读回的抽样复核。审核席须自己执行只读抽样，不能只复述六份 review 或 lead 消息。至少在 main cwd 实际运行 `node --test tests/e1-four-entry.test.ts tests/run-budget.test.ts tests/run-evidence-runner.test.ts tests/run-continue-runner.test.ts tests/managed-job-budget.test.ts tests/run-budget-evidence-runner.test.ts`，逐项记录 exit、tests/pass/fail/cancelled/skipped/todo、duration 与 cwd；再运行 `npm run typecheck`、`npm run docs:check`（记录 exit、输出关键行）。读取当前 main 的 `docs/engineering/evidence/gate-latest.json`，核对 head=当前 main、worktreeDirty=false、steps 中 `npm run check` 的 status/exitCode 及其中可读到的测试计数；记录 lead 已说明 gate 2410/2410，但审核席只把它标作 lead/gate 记录，不写成自己重跑。抽核关键实现读回至少覆盖：四入口共享准入调用与 authoring/legacy 边界；`src/commands/run.ts:674-679` 允许 B1+B2 与 `:1101` 的 evidence attempt 1 only；`src/cli.ts:970-977` 与 `src/commands/run.ts:620-633` 当前所有互斥；`src/commands/managed-job.ts:919-923` 的 linked worktree 与 B2 clean-clone 要求的不同；`src/commands/run.ts:1685-1692` B3 在 loop 后只读 observation、advisory 不改 ok/exit。阅读每条测试是否真覆盖相关合同而非只断言名称。若某测试失败/被跳过/不可执行，原样记录并依据 C5；不得修改代码、测试、验收记录或账本。审核席不要求重跑全量 `npm run check`；若自愿重跑必须按 OP-008 独占，记录真实 exit/中断/权限限制，不能把别人日志当自己运行；也不要因重跑导致 baseline 变化。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/spot-checks.md`。

- Evidence: `docs/engineering/evidence/PF-E1-CLOSEOUT-01/spot-checks.md`

### C4. 未支持组合、未验证边界、历史未核与后续批准项。依据当前 main 的 CLI/run 守卫、help 和六份验收 review，列出一张显式矩阵并至少覆盖：已支持=四入口 E1-A；foreground run 的 B1 单开、B2 单开、B3 单开、B1+B2（E1-D，attempt 1/no fallback）；managed 的 E1-C 预算单开。仍明确不支持/输入拒绝（可能 exit2，不得当缺陷，必须如实列为未支持）：foreground 的 B1+B3、B2+B3、B1+B2+B3；managed 的 run-evidence；managed 的 run-continue；以及 B1/B2 与 B3 的含 B3 组合。evidence 与 dry-run、run-continue 与 dry-run 的旧互斥按契约保留；`brief`/`dispatch` 的预算/证据/续写是不适用，不是未支持。写清这些由 `src/cli.ts:970-977`、`:972-973` 和 `src/commands/run.ts:620-633` 的代码/错误文字实际证实。 列明当前限制（引用 source review/现行代码，不能拿早期过时陈述）：B2/E1-D only attempt1/no fallback（`src/commands/run.ts:1101`）、普通 fake 证据 unknown→ok=false、不伪造 budget-before/after；B3 advisory/not executed、不改 ok/exit、不重 spawn、不接真实 session；E1-C 无可信 usage→incomplete worst-case、只在显式 recover/cancel/stop --drain 结算，无 supervisor/轮询，外部硬杀不自动恢复；`managed-job.ts:919-923` linked worktree 与 B2 clean clone 预检不一致。列明未验证/后续批准：真实模型/网络/凭据/DSH provider/session/宿主、真实预算批准/官方账单、真实同 session 续写、真实跨平台；旧 E1 owner 签发/信任根/原件库/旧包逐项审批（旧 synthetic `PF-E1-*` 仅自留/无 command 导入、旧回执无 review 采纳）；`PF-FIXED-LAYOUT.md:64` 的旧 E1 未关闭要求属历史未核，不冒充已满足。对照 lead 的范围裁定：上述跨组合与真实/信任根项明确不构成本次 E1 整项验收门槛，但不等于实现/验证；不得擅自把它们补成门槛或写成已通过。若有任何“已支持”其实被代码拒绝、或未验证项被错写为已验证，记 Findings。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/scope-limitations.md`。

- Evidence: `docs/engineering/evidence/PF-E1-CLOSEOUT-01/scope-limitations.md`

### C5. 整项三选一建议、回执完整性与独立性。产出独立只读审阅回执；`## Review conclusion` 的首行必须且只能写以下三选一建议之一（本任务 lead 授权专用词表，其他审计任务不自动适用）：`ACCEPTED_WITH_LIMITATION —— <一句理由>` / `CHANGES_REQUESTED —— <一句理由>` / `BLOCKED —— <一句理由>`；不得写无条件 ACCEPTED 或 ACCEPTED_WITH_UNVERIFIED。审核席只能建议，E1 整项最终采纳由 lead 作出。若建议 ACCEPTED_WITH_LIMITATION，须确认 C1–C4 均在 lead 范围下 met，列清范围为“四入口离线接线与已验收公共流程（E1-A+B1+B2+B3+E1-C+E1-D 按适用）”，并明确未支持组合、真实宿主/模型、旧 owner 信任根、历史旧 E1 未核项均不计入本轮验收（不是已实现）；若 C1–C4 有实质性不满足/矛盾，给 CHANGES_REQUESTED 并写可定位 Finding；缺基线/不可读/无法判断则 BLOCKED。回执按本任务 output_schema 的 14 节齐全且顺序一致（Review conclusion/一句话结果/逐条判据结论/变更文件/验证证据/Findings/派单预算/未验证/自决记录/需要人工复核/经验系统交付检查/本次发现/需要决定/独立性记录）；`## 逐条判据结论` 给 C1–C5 的 met/not met/unverified + 证据路径，与 Findings 一致；`## 独立性记录` 写实际只读写入范围、前后 git status 与可证/不能证独立性；如有 Finding 按 P0/P1/P2 给位置、事实、影响、建议，无则写“无”。写完后按本任务 delivery（requireCommit:false/checkReturn:true/base:HEAD）在自身交付 base 上实际运行 check-return 并记 exit；不得用某一 slicer 的 base 当整项审阅 base。只写 allowed_paths 的审计回执/证据，不得改被审代码、六份验收记录、任务包/书、main 或账本；不自称完成 lead 验收。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/verdict-and-independence.md`。

- Evidence: `docs/engineering/evidence/PF-E1-CLOSEOUT-01/verdict-and-independence.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 逐入口现状、接线与引用验收。在 main=9a93f99430a6f7bc52c80a367af9254d89f5dc77（tree=d5bbd5423295e8b1b51c301bb3b106390dfb39ca，clean）上逐条读回真实入口与调用链，产出恰好四行 brief / dispatch / run / run --managed 的现况表。每行至少写：入口函数和当前 file:line；接到的公共流程（同一 task/book 原始字节快照 → `src/commands/e1-admission.ts:87 captureE1Admission` → `src/core/e1-admission.ts:114 decideE1Admission`，authoring 的 seat/output_ref/waiver 与 canonical 三处相等，旧包 legacy 政策）；适用的已验收分片与 lead 验收记录；负责该入口边的测试/读回证据；本入口“不适用”的能力。当前代码锚应复核到：brief `src/cli.ts:770` → `:799 generateBrief` → `src/commands/brief.ts:249,255`；dispatch `src/cli.ts:843` → `:875 buildDispatchPrompt` → `src/commands/dispatch.ts:312,319`，有 dispatch_contract 时 `:400-406` 走旧 seal；foreground run `src/cli.ts:919` → `:1008 runTask` → `src/commands/run.ts:589,694`；managed `src/cli.ts:919,982` → `src/commands/managed-job.ts:587,604`（accept 时准入，之后 job start/handoff 用冻结 plan）。四入口共享 E1-A；B1/B2/B3/E1-D 只适用 foreground run，E1-C 只适用 managed。brief/dispatch 没有 attempt，不适用预算/证据/续写，不得把它们列为缺口。E1-A 别名（`src/commands/auto.ts:406` → generateBrief；`src/cli.ts:1323` model explain dry-run → runTask；`plugin/mcp-server.mjs` 的 flow_brief → CLI brief）只列作共享准入覆盖，不算第五入口。每行引用原始验收记录（文件名+结论）并区分“已接的公共流程”与“不适用”；若发现入口漏接、无共享准入或调用链断言错误，记 Findings。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/entry-inventory.md`。 | docs/engineering/evidence/PF-E1-CLOSEOUT-01/entry-inventory.md |
| C2 | 六个 E1 验收记录与当前 main 的一致性和适用范围。独立读当前 main（9a93f99430a6f7bc52c80a367af9254d89f5dc77，tree d5bbd5423295e8b1b51c301bb3b106390dfb39ca，git status clean），并读 `docs/engineering/evidence/gate-latest.json` 的 head/worktreeDirty/ok 与 check 步骤实测字段（起草时 main=head、worktreeDirty=false、ok=true、check passed/exit0；不得照抄本句，须自行读回；如报告支持，注明 2410/2410 的 readback 来源）。对以下六份 lead 验收记录逐份读回 frontmatter 与结论/范围/未验证：`审查-PF-E1-A-2026-12-23.md`→PF-E1-FOUR-ENTRY-01；`审查-PF-RUN-BUDGET-01-2026-12-23.md`→B1；`审查-PF-RUN-EVIDENCE-02-2026-12-23.md`→B2；`审查-PF-RUN-CONTINUE-02-2026-12-23.md`→B3；`审查-PF-RUN-BUDGET-02-2026-12-23.md`→E1-C；`审查-PF-RUN-BUDGET-EVIDENCE-01-2026-12-23.md`→E1-D。核对 owner=lead、doc_type=review、status=ACCEPTED_WITH_LIMITATION；核对正文确有“本切片 accepted/已验收”及明确“E1整项仍未收口/BLOCKED”的限定，不把其中任何单份当作 E1 整项验收。把每份 review 的 `verified_against` OID 读出并用 git 对象/祖先检查其可达；确认六份刚好覆盖 lead 裁定的六个已验收切片，没有把 B1/B2/B3/E1-C/E1-D 中的未支持组合写进其接受范围。逐份读其“范围/采纳/未验证”行，指出任何与当前 main 冲突或已被更晚验收解决的陈述（例如早期记录仍说 B1+B2 未做、managed 预算未做，之后 E1-D/E1-C 已验收）；不能把过期声明当当前缺口，也不能把更晚验收扩写成整项已收。检查 e3e4-readiness 是早于 E1-C/D 的旧快照，不能充当当前验收依据。列入的 6×接受范围/证据映射表须可定位到审查文件行号或章节。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/acceptance-consistency.md`。 | docs/engineering/evidence/PF-E1-CLOSEOUT-01/acceptance-consistency.md |
| C3 | 关键测试、源代码与 gate 读回的抽样复核。审核席须自己执行只读抽样，不能只复述六份 review 或 lead 消息。至少在 main cwd 实际运行 `node --test tests/e1-four-entry.test.ts tests/run-budget.test.ts tests/run-evidence-runner.test.ts tests/run-continue-runner.test.ts tests/managed-job-budget.test.ts tests/run-budget-evidence-runner.test.ts`，逐项记录 exit、tests/pass/fail/cancelled/skipped/todo、duration 与 cwd；再运行 `npm run typecheck`、`npm run docs:check`（记录 exit、输出关键行）。读取当前 main 的 `docs/engineering/evidence/gate-latest.json`，核对 head=当前 main、worktreeDirty=false、steps 中 `npm run check` 的 status/exitCode 及其中可读到的测试计数；记录 lead 已说明 gate 2410/2410，但审核席只把它标作 lead/gate 记录，不写成自己重跑。抽核关键实现读回至少覆盖：四入口共享准入调用与 authoring/legacy 边界；`src/commands/run.ts:674-679` 允许 B1+B2 与 `:1101` 的 evidence attempt 1 only；`src/cli.ts:970-977` 与 `src/commands/run.ts:620-633` 当前所有互斥；`src/commands/managed-job.ts:919-923` 的 linked worktree 与 B2 clean-clone 要求的不同；`src/commands/run.ts:1685-1692` B3 在 loop 后只读 observation、advisory 不改 ok/exit。阅读每条测试是否真覆盖相关合同而非只断言名称。若某测试失败/被跳过/不可执行，原样记录并依据 C5；不得修改代码、测试、验收记录或账本。审核席不要求重跑全量 `npm run check`；若自愿重跑必须按 OP-008 独占，记录真实 exit/中断/权限限制，不能把别人日志当自己运行；也不要因重跑导致 baseline 变化。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/spot-checks.md`。 | docs/engineering/evidence/PF-E1-CLOSEOUT-01/spot-checks.md |
| C4 | 未支持组合、未验证边界、历史未核与后续批准项。依据当前 main 的 CLI/run 守卫、help 和六份验收 review，列出一张显式矩阵并至少覆盖：已支持=四入口 E1-A；foreground run 的 B1 单开、B2 单开、B3 单开、B1+B2（E1-D，attempt 1/no fallback）；managed 的 E1-C 预算单开。仍明确不支持/输入拒绝（可能 exit2，不得当缺陷，必须如实列为未支持）：foreground 的 B1+B3、B2+B3、B1+B2+B3；managed 的 run-evidence；managed 的 run-continue；以及 B1/B2 与 B3 的含 B3 组合。evidence 与 dry-run、run-continue 与 dry-run 的旧互斥按契约保留；`brief`/`dispatch` 的预算/证据/续写是不适用，不是未支持。写清这些由 `src/cli.ts:970-977`、`:972-973` 和 `src/commands/run.ts:620-633` 的代码/错误文字实际证实。 列明当前限制（引用 source review/现行代码，不能拿早期过时陈述）：B2/E1-D only attempt1/no fallback（`src/commands/run.ts:1101`）、普通 fake 证据 unknown→ok=false、不伪造 budget-before/after；B3 advisory/not executed、不改 ok/exit、不重 spawn、不接真实 session；E1-C 无可信 usage→incomplete worst-case、只在显式 recover/cancel/stop --drain 结算，无 supervisor/轮询，外部硬杀不自动恢复；`managed-job.ts:919-923` linked worktree 与 B2 clean clone 预检不一致。列明未验证/后续批准：真实模型/网络/凭据/DSH provider/session/宿主、真实预算批准/官方账单、真实同 session 续写、真实跨平台；旧 E1 owner 签发/信任根/原件库/旧包逐项审批（旧 synthetic `PF-E1-*` 仅自留/无 command 导入、旧回执无 review 采纳）；`PF-FIXED-LAYOUT.md:64` 的旧 E1 未关闭要求属历史未核，不冒充已满足。对照 lead 的范围裁定：上述跨组合与真实/信任根项明确不构成本次 E1 整项验收门槛，但不等于实现/验证；不得擅自把它们补成门槛或写成已通过。若有任何“已支持”其实被代码拒绝、或未验证项被错写为已验证，记 Findings。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/scope-limitations.md`。 | docs/engineering/evidence/PF-E1-CLOSEOUT-01/scope-limitations.md |
| C5 | 整项三选一建议、回执完整性与独立性。产出独立只读审阅回执；`## Review conclusion` 的首行必须且只能写以下三选一建议之一（本任务 lead 授权专用词表，其他审计任务不自动适用）：`ACCEPTED_WITH_LIMITATION —— <一句理由>` / `CHANGES_REQUESTED —— <一句理由>` / `BLOCKED —— <一句理由>`；不得写无条件 ACCEPTED 或 ACCEPTED_WITH_UNVERIFIED。审核席只能建议，E1 整项最终采纳由 lead 作出。若建议 ACCEPTED_WITH_LIMITATION，须确认 C1–C4 均在 lead 范围下 met，列清范围为“四入口离线接线与已验收公共流程（E1-A+B1+B2+B3+E1-C+E1-D 按适用）”，并明确未支持组合、真实宿主/模型、旧 owner 信任根、历史旧 E1 未核项均不计入本轮验收（不是已实现）；若 C1–C4 有实质性不满足/矛盾，给 CHANGES_REQUESTED 并写可定位 Finding；缺基线/不可读/无法判断则 BLOCKED。回执按本任务 output_schema 的 14 节齐全且顺序一致（Review conclusion/一句话结果/逐条判据结论/变更文件/验证证据/Findings/派单预算/未验证/自决记录/需要人工复核/经验系统交付检查/本次发现/需要决定/独立性记录）；`## 逐条判据结论` 给 C1–C5 的 met/not met/unverified + 证据路径，与 Findings 一致；`## 独立性记录` 写实际只读写入范围、前后 git status 与可证/不能证独立性；如有 Finding 按 P0/P1/P2 给位置、事实、影响、建议，无则写“无”。写完后按本任务 delivery（requireCommit:false/checkReturn:true/base:HEAD）在自身交付 base 上实际运行 check-return 并记 exit；不得用某一 slicer 的 base 当整项审阅 base。只写 allowed_paths 的审计回执/证据，不得改被审代码、六份验收记录、任务包/书、main 或账本；不自称完成 lead 验收。证据写 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/verdict-and-independence.md`。 | docs/engineering/evidence/PF-E1-CLOSEOUT-01/verdict-and-independence.md |

## Pre-work self-check

- Scope and permissions: 只读审阅；基线 main=`9a93f99430a6f7bc52c80a367af9254d89f5dc77` clean；写入仅本审阅回执与 `docs/engineering/evidence/PF-E1-CLOSEOUT-01/**`，不改源码、测试、六份验收/审查/证据或账本。
- Transactions and side effects: 审阅不提交、不 push/gate、不启动 executor；读回命令须保持 main 不变；测试产生的临时目录按测试自身清理规则处理，不能改仓库。
- Idempotency and concurrency: 不复用旧输出；测试/读回按当前 main 实跑并记录时间/exit；不运行全量门禁并发（若自愿跑全量须 OP-008 独占），不把旧审计的测量当本席实跑。
- Rejection paths: 若当前基线/六份验收/必要读回不可用，记录证据并走 C5 的 BLOCKED 或 CHANGES_REQUESTED；不修源码、不补造证据、不把缺失写成通过。
- Red lines: 以下红线须逐条遵守；特别是不把切片接纳当 E1 整项签收，不把未支持组合/真实宿主/信任根项写成已实现。

## Experience

### Search record

2026-12-23 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=auditor --tag=收口|验收|范围|审计|回执|证据|测试|预算 --limit=5 --json` 逐 tag，exit 0。operator.state=ok（12 条），project 命中 L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。命中：审计→OP-012；回执/证据→OP-006；测试→OP-003/OP-008/OP-009/OP-012/L-001；预算→OP-010/OP-011/OP-012；范围→OP-007；收口/验收无命中。注入 OP-012、OP-006、OP-008；其余 rejected；added=[]，未改账本/GEN。

### OP-012 (hit: operator; tag 审计/测试/预算)

- Rule: 把可回退的 begin 放在 reserve 成功之后、所有队列/启动副作用之前，外层 catch 必须先对未清 pending 做 `completed:false` 的无 usage 最坏结算再 seal/重抛；测试该分支时不要把 ledger 放进被 precheck 要求 clean 的 workspace（会在 reserve 前就失败），可用已存在但只读(0555) 的 evidence root 触发 begin 建目录失败，从而无需内部 hook 地覆盖 begin-after-reserve。
- Why: C3/C4 要核当前已验收切片的能力边界和抽样测试，尤其 B1+B2 的 attempt 顺序与失败不变量，不能把过时或未支持的组合写成已支持。
- Evidence: operator ledger OP-012；2026-12-23 lesson suggest --include-kit --role=auditor --tag=审计 --limit=5 --json

### OP-006 (hit: operator; tag 证据/回执)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: C2/C5 要核对审计回执/证据的变更声明是否与实际写集一致，尤其 allowed_paths 只有本审计的回执与证据目录；这不改变被审六个切片。
- Evidence: operator ledger OP-006；2026-12-23 lesson suggest --include-kit --role=auditor --tag=回执 --limit=5 --json

### OP-008 (hit: operator; tag 测试/门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C3 只要求抽样测试；现有 gate 全量记录是 lead 的记录，审计席不把它当自己重跑，若自愿重跑必须独占。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=auditor --tag=测试 --limit=5 --json

### Rejected

- OP-001: 运行台账查询语义不在本次收口范围。
- OP-002: warning stderr 消费者属实现侧；本审阅只读。
- OP-003: git hook 安装不属于本审阅动作。
- OP-004: 托管块幂等合并属实现侧。
- OP-005: 文档检查器实现经验不适用于整项收口审阅。
- OP-007: dev-server HMR 范围经验与本审阅无关。
- OP-009: 封存实现经验属已验收切片，本次只作边界参照、不修改。
- OP-010: 预算错误分层是已验收 B1/E1-C 语义；本次只读复核。
- OP-011: managed 生命周期属已验收 E1-C；本次只读引用。
- L-001: 跨入口复用实现做法不作本审阅改造项。
- L-002: unknown 分类纯函数属实现侧；本审阅只读核验边界。

## Document impact

- Note: 本审阅只新增本审阅回执与证据文件，不改产品/设计文档、既有任务包、任务书、验收审查、回执、证据或经验账本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 写入仅限 allowed_paths：docs/engineering/tasks/交付-PF-E1-CLOSEOUT-01.md 与 docs/engineering/evidence/PF-E1-CLOSEOUT-01/**；其它（源码、测试、六份验证/审查/证据、其它任务包/书/回执、main、worktree、配置、账本、经验）只读。
- [ ] 审计必须自己执行命令；不得把前次审计/lead/验收记录里的摘要当本席复算，每条结论给 file:line 或完整 OID、命令原文、退出码与关键输出；只能引用已明确标注来源的旧审阅事实做跨切片对照。
- [ ] 退出码原样取得（先保存再看），不得被 head/tail/tee 等管道吞掉；stdout/stderr 的失败分别记录。
- [ ] 不虚构、不涂改、不改草稿判据或基线。C5 的三选一为 lead 本任务授权词表；不得用 ACCEPTED_WITH_UNVERIFIED。若发现 C1–C4 有实质缺陷，如实 CHANGES_REQUESTED/BLOCKED，不放宽判据。
- [ ] 不 checkout/reset/stash/commit/push/gate，不在其它 worktree/主工作树写文件；权限不足、对象缺失、基线冲突停并记 BLOCKED 或报告 lead。
- [ ] 不得把离线假 executor/临时账本/本地估算说成真实模型/网络/官方账单；不得把 slice 的 ACCEPTED_WITH_LIMITATION 写成 E1 整项已签收；不得把旧 E1 合成片/旧要求算成已满足。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 读 `docs/engineering/evidence/gate-latest.json` 的 head/worktreeDirty/ok/steps 字段；读六份 review 的 frontmatter 与 accepted scope；读当前入口/互斥/限流/证据代码锚；确认 main 与 worktree clean。
- Unit/integration: 在 main cwd 实跑 C3 指定的六个代表测试文件并记录 counts/duration，再实跑 `npm run typecheck`、`npm run docs:check`；原样记录 exit。
- Negative cases: 核实现有 explicit rejection/不适用矩阵（C4）与六份 review 保留的限制；若测试/读回失败照实记录并按 C5 给结论，不得修文件或把失败略去。
- Unverified: 未支持组合、真实模型/网络/宿主/provider/凭据/官方账单、旧 E1 owner 信任根/原件库与旧包审批、旧 PF-FIXED-LAYOUT 历史项均逐项列入 `## 未验证`/限制，不冒充已满足。

## 派单预算

- Effective minutes: 150
- Extension minutes: 60
- Source: package
- Confidence: medium
- Basis: 整项 E1 收口只读审阅：读四入口现行代码与六份已验收切片/审判记录，核当前 main/gate、逐条比对已验收范围与限制，实跑 6 个代表测试文件、typecheck、docs:check，列未支持组合/未验证与三选一建议；不要求重跑全量。时间为估算，不是新的调用、权限或花费授权。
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
- question: 是否按此草案审签 `PF-E1-CLOSEOUT-01`（独立只读 E1 整项收口审阅）并按 lead 的范围裁定 setup 后派工？
- options: 按此草案签；或要求作者修订范围/判据/资料
- recommendation: 按此草案审签（范围已由 lead 裁定，审阅只读、不动代码）
- consequence: 签审并 setup 后由独立 auditor 执行，给 lead 一个整项三选一建议；未签前不派工。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-E1-CLOSEOUT-01.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
