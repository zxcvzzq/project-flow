---
title: "双席返修：关闭无 estimate 的 writable reviewer 绕过并补全命令/退出码证据"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder-dual-seat-workflow-01-rework-01
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 8441f0d8e35a0860cfab076608a672add3b5bd9a
authoring:
  seat: Astra
  output_ref: astra-01/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/v1
  content_sha256: 6048e9e9d0e1ccf64d86b1983e3ecf6033b2a29c349410a6098a94bf287a9298
---

# Task book · PF-DUAL-SEAT-WORKFLOW-01-REWORK-01 双席返修：关闭无 estimate 的 writable reviewer 绕过并补全命令/退出码证据

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 8441f0d8e35a0860cfab076608a672add3b5bd9a
- Read-only: no
- Allowed paths: src/commands/run.ts, tests/dual-seat.test.ts, tests/run.test.ts, tests/model-routing.test.ts, tests/routing-shadow.test.ts, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md
- Forbidden paths: .git/**, .worktrees/**, src/commands/dual-seat.ts, src/commands/dispatch.ts, src/commands/check-return.ts, src/cli.ts, src/core/**, src/tools/**, plugin/**, skills/**, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/plans/**, package.json, package-lock.json, .flow.json, gate.json, models.json, models.example.json
- Risk: L3

### Required reading

- AGENTS.md (作者/实现角色、写集与硬规则)
- skills/project-flow-builder/SKILL.md (builder 执行、证据、回执与检查)
- docs/engineering/review/审查-PF-DUAL-SEAT-WORKFLOW-01-AUD-2026-12-23.md (F1 P1 与 F2 P2 原文、复现与接受条件)
- docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md (原 C1–C6 与 F1/F2 定位)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/C2-isolation-handoff.md (无 estimate writable reviewer 的真实反例)
- docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json (原功能合同（只读，不改）)
- src/commands/run.ts (D0 的 runTask 与 assertReadOnlyEligible 调用点，返修主要位置)
- src/commands/dual-seat.ts (reviewer runTask 调用与 reviewer_readonly_gate 映射（只读参照）)
- tests/dual-seat.test.ts (已有成功/负例和测试 fixture 风格，返修需补无 estimate 负例)
- tests/run.test.ts (已有 flow run 只读 gate 负例，返修需补无 estimate 调用者回归)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/green-after.txt (F2 旧命名/退出码自证问题的实例，只读不改)

## Goals and non-goals

### Goal

承接已由 lead 采纳的双席审计 CHANGES_REQUESTED，只修 F1（P1）与 F2（P2）：以原交付 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 为代码基线建立新返修分支，修复 runTask 对 no-estimate auditor/reviewer writable executor 的只读绕过，并保证 reviewer 绝不被启动；补真实负例/回归测试，补明确命令与真实退出的证据日志。最小改动，不扩展新功能，不调用真实模型、网络或宿主。

### Non-goals

- 不扩功能、不改契约/CLI、不改正常 readOnly 成功路径、不改原有错误码语义（除消除绕过必需）。
- 不修无关评审发现、不做 C6/C5/C3；不触真实模型/网络/宿主/预算；不做 OS 沙箱或身份签名。
- 不改原 D0、旧审计、旧证据、plan/评审/账本或其它 worktree；不 push/gate/merge。

## Work items

### C1. 返修分支、基线、提交与 F1/F2 范围。新分支 pf-dual-seat-workflow-01-rework-01 从原 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 起（原 branch/commit 保留不改）；从 lead 冻结的 S_rework（加入本 REWORK task/book 的 setup commit）开始施工，交付唯一本地 commit D2（不改 main、不 push/gate/merge），完成任务书、回执及返修证据。读原审计 F1/F2 与 D0 的 src/commands/run.ts/tests；由 lead 绑定并核 S_rework、D2、树/父关系（如果 setup 字段尚未填，仅可报告 BLOCKED 给 lead，不能假定）。不改旧 D0/证据/任务/审计。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C1-baseline-scope.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C1-baseline-scope.md

### C2. F1 在 runTask 共享路径修根因：role=auditor/reviewer 且 task 无 estimate（legacy default estimate）时，任何由 role/profile 默认解析出的候选（含所有 fallback / 候选池成员）都必须在首个 ledger/attempt/executor 副作用前约束 executor.readOnly===true；不能仅依赖 estimate.primary/estimate.fallback。补在共享 runTask 的最终候选校验点，使同一规则覆盖所有候选，不仅修 dual-seat；有 estimate 时原行为/错误语义保持。对任何 writable 候选必须以输入错误拒绝且绝不启动任何候选、不写本次 attempt/ledger/结果；正常无 estimate 且 readOnly=true 的 auditor/reviewer 继续成功。帮助/回执必须如实区分“路径/角色能力层，不是 OS 沙箱”。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C2-f1-fix.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C2-f1-fix.md

### C3. F1 的可观测边界与其他调用者：亲自复现 D0 的 no-estimate writable reviewer 负例（旧结果可完成且执行 writable reviewer）；D2 上 dual-seat 最小兼容结果是该 reviewer 绝不执行：不得 completed；可走既有路径 run exit1/state.failed phase=reviewer/code=reviewer_readonly_gate，且 fake executor events 证明 reviewer 启动0次；若实现选择更早 preflight exit2，则必须无 state/无 reviewer 进程，并明确记录替代语义。同时检查共享 runTask 的所有直接调用者：flow run（前景）在 no-estimate auditor/reviewer writable 时必须拒绝且不启动/不写 attempt/ledger；flow model explain（dryRun）也不得把该配置当成功选择；dual-seat 必须覆盖。确认 flow dispatch 不执行 executor；flow run --managed 是另一路径，本包不改它，如仍存在同型缺口，仅记 Findings/需要人工复核和建议后续任务，不扩张修复。列出受影响 caller 的只读检查结果与解释。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C3-callers-boundaries.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C3-callers-boundaries.md

### C4. 负例与回归测试。在 allowed 的 tests/dual-seat.test.ts 和 tests/run.test.ts（可新增测试块，不改旧断言强度）补可独立复跑的测试，至少覆盖：① 无 estimate 的 auditor 与 reviewer 各自 + writable executor：拒绝、无 reviewer 启动、非 completed（state/code 按 C3）；② 无 estimate + 全 readOnly 候选：成功控制组；③ model profile/候选池中混合 readWrite 与 writable fallback：任一 writable 都拒绝且首个也不启动；④ 直接 flow run no-estimate writable auditor/reviewer：输入拒绝且无 attempt/ledger；⑤ flow model explain dry-run 同类拒绝；⑥ 原 estimate.primary/fallback writable 负例与 readOnly 正向不退化。另允许并预期对旧回归 tests/model-routing.test.ts（当前失败在 211、427 行）与 tests/routing-shadow.test.ts（当前失败在 567 行）做最小更新：这些旧 fixture 仍把 writable executor 配给 auditor/reviewer 并期望 dry-run 成功，与新只读契约冲突。只可把相关 fixture/断言改为按新契约拒绝 writable auditor/reviewer；若保留原策略断言而只把 fixture 的 executor 改为 readOnly:true，必须逐处说明该断言不再覆盖只读门。不得放宽只读门、删除/削弱旧断言或改回旧语义。全量 npm run check 必须最终真实 exit 0。使用临时 git clone/fake executor/models，不调真实模型/网络；不能靠 mock 掉 assertReadOnlyEligible。测试先红→后绿，红态须确因缺修复而断言失败，实际退出/计数写入 C5 日志。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C4-tests.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C4-tests.md

### C5. F2 日志与自检。所有新证据日志按语义命名（如 pre-fix-red、post-fix-green、interrupted-1），不把中间红态命名 green；每条命令有独立 manifest/记录：真实 argv、cwd、exit_code、tests/pass/fail/cancelled/skipped/todo、duration、原始输出日志路径与 sha256。先跑新增测试在未修代码上得红（支持在 S_rework 临时树上），再修后绿；保留任何失败/中断试次不删。独立实跑 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts、npm run typecheck、npm run docs:check；独占 npm run check（按 OP-008 记录独占/进程采证；中断绝不算 pass）；该门必须最终真实 exit 0，若有失败不得以 READY_FOR_REVIEW 交付（修复后须留下真实重跑与计数）；tests/model-routing.test.ts 两处和 tests/routing-shadow.test.ts 一处的旧 fixture 允许按 C4 最小修改后重跑，但不得删测试或降低断言；并实跑 task validate、receipt-helper check、check-return --base=<lead 绑定的 S_rework> 记录真实 exit/errors/warnings。不得改旧证据/补造历史。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C5-verification-and-f2-logs.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C5-verification-and-f2-logs.md

### C6. 最小写集、回执与交付前置。相对 S_rework 的 git -c core.quotePath=false diff --name-status --no-renames 仅可出现 src/commands/run.ts、tests/dual-seat.test.ts、tests/run.test.ts、tests/model-routing.test.ts、tests/routing-shadow.test.ts、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md；不新增/不删其它生产文件，不改 src/commands/dual-seat.ts/core/cli/dispatch/check-return/role-view/loop/planner、旧任务/评审/账本/配置，不改旧证据；git diff --check 0、无新依赖/符号链接/二进制。tests/model-routing.test.ts 与 tests/routing-shadow.test.ts 只允许按 C4 的边界最小更新旧 fixture/断言，不得放宽只读门或改回旧语义。写十节回执、逐条回应 F1/F2、列未验证（真实模型/网络/宿主/OS 沙箱/签名/并发仍无）、自决/需人复核/经验；完成只 READY_FOR_REVIEW，不称 ACCEPTED/不自行推真实模型验证；交独立复审 PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C6-scope-delivery.md。

- Evidence: docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C6-scope-delivery.md

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 返修分支、基线、提交与 F1/F2 范围。新分支 pf-dual-seat-workflow-01-rework-01 从原 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 起（原 branch/commit 保留不改）；从 lead 冻结的 S_rework（加入本 REWORK task/book 的 setup commit）开始施工，交付唯一本地 commit D2（不改 main、不 push/gate/merge），完成任务书、回执及返修证据。读原审计 F1/F2 与 D0 的 src/commands/run.ts/tests；由 lead 绑定并核 S_rework、D2、树/父关系（如果 setup 字段尚未填，仅可报告 BLOCKED 给 lead，不能假定）。不改旧 D0/证据/任务/审计。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C1-baseline-scope.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C1-baseline-scope.md |
| C2 | F1 在 runTask 共享路径修根因：role=auditor/reviewer 且 task 无 estimate（legacy default estimate）时，任何由 role/profile 默认解析出的候选（含所有 fallback / 候选池成员）都必须在首个 ledger/attempt/executor 副作用前约束 executor.readOnly===true；不能仅依赖 estimate.primary/estimate.fallback。补在共享 runTask 的最终候选校验点，使同一规则覆盖所有候选，不仅修 dual-seat；有 estimate 时原行为/错误语义保持。对任何 writable 候选必须以输入错误拒绝且绝不启动任何候选、不写本次 attempt/ledger/结果；正常无 estimate 且 readOnly=true 的 auditor/reviewer 继续成功。帮助/回执必须如实区分“路径/角色能力层，不是 OS 沙箱”。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C2-f1-fix.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C2-f1-fix.md |
| C3 | F1 的可观测边界与其他调用者：亲自复现 D0 的 no-estimate writable reviewer 负例（旧结果可完成且执行 writable reviewer）；D2 上 dual-seat 最小兼容结果是该 reviewer 绝不执行：不得 completed；可走既有路径 run exit1/state.failed phase=reviewer/code=reviewer_readonly_gate，且 fake executor events 证明 reviewer 启动0次；若实现选择更早 preflight exit2，则必须无 state/无 reviewer 进程，并明确记录替代语义。同时检查共享 runTask 的所有直接调用者：flow run（前景）在 no-estimate auditor/reviewer writable 时必须拒绝且不启动/不写 attempt/ledger；flow model explain（dryRun）也不得把该配置当成功选择；dual-seat 必须覆盖。确认 flow dispatch 不执行 executor；flow run --managed 是另一路径，本包不改它，如仍存在同型缺口，仅记 Findings/需要人工复核和建议后续任务，不扩张修复。列出受影响 caller 的只读检查结果与解释。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C3-callers-boundaries.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C3-callers-boundaries.md |
| C4 | 负例与回归测试。在 allowed 的 tests/dual-seat.test.ts 和 tests/run.test.ts（可新增测试块，不改旧断言强度）补可独立复跑的测试，至少覆盖：① 无 estimate 的 auditor 与 reviewer 各自 + writable executor：拒绝、无 reviewer 启动、非 completed（state/code 按 C3）；② 无 estimate + 全 readOnly 候选：成功控制组；③ model profile/候选池中混合 readWrite 与 writable fallback：任一 writable 都拒绝且首个也不启动；④ 直接 flow run no-estimate writable auditor/reviewer：输入拒绝且无 attempt/ledger；⑤ flow model explain dry-run 同类拒绝；⑥ 原 estimate.primary/fallback writable 负例与 readOnly 正向不退化。另允许并预期对旧回归 tests/model-routing.test.ts（当前失败在 211、427 行）与 tests/routing-shadow.test.ts（当前失败在 567 行）做最小更新：这些旧 fixture 仍把 writable executor 配给 auditor/reviewer 并期望 dry-run 成功，与新只读契约冲突。只可把相关 fixture/断言改为按新契约拒绝 writable auditor/reviewer；若保留原策略断言而只把 fixture 的 executor 改为 readOnly:true，必须逐处说明该断言不再覆盖只读门。不得放宽只读门、删除/削弱旧断言或改回旧语义。全量 npm run check 必须最终真实 exit 0。使用临时 git clone/fake executor/models，不调真实模型/网络；不能靠 mock 掉 assertReadOnlyEligible。测试先红→后绿，红态须确因缺修复而断言失败，实际退出/计数写入 C5 日志。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C4-tests.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C4-tests.md |
| C5 | F2 日志与自检。所有新证据日志按语义命名（如 pre-fix-red、post-fix-green、interrupted-1），不把中间红态命名 green；每条命令有独立 manifest/记录：真实 argv、cwd、exit_code、tests/pass/fail/cancelled/skipped/todo、duration、原始输出日志路径与 sha256。先跑新增测试在未修代码上得红（支持在 S_rework 临时树上），再修后绿；保留任何失败/中断试次不删。独立实跑 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts、npm run typecheck、npm run docs:check；独占 npm run check（按 OP-008 记录独占/进程采证；中断绝不算 pass）；该门必须最终真实 exit 0，若有失败不得以 READY_FOR_REVIEW 交付（修复后须留下真实重跑与计数）；tests/model-routing.test.ts 两处和 tests/routing-shadow.test.ts 一处的旧 fixture 允许按 C4 最小修改后重跑，但不得删测试或降低断言；并实跑 task validate、receipt-helper check、check-return --base=<lead 绑定的 S_rework> 记录真实 exit/errors/warnings。不得改旧证据/补造历史。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C5-verification-and-f2-logs.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C5-verification-and-f2-logs.md |
| C6 | 最小写集、回执与交付前置。相对 S_rework 的 git -c core.quotePath=false diff --name-status --no-renames 仅可出现 src/commands/run.ts、tests/dual-seat.test.ts、tests/run.test.ts、tests/model-routing.test.ts、tests/routing-shadow.test.ts、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md；不新增/不删其它生产文件，不改 src/commands/dual-seat.ts/core/cli/dispatch/check-return/role-view/loop/planner、旧任务/评审/账本/配置，不改旧证据；git diff --check 0、无新依赖/符号链接/二进制。tests/model-routing.test.ts 与 tests/routing-shadow.test.ts 只允许按 C4 的边界最小更新旧 fixture/断言，不得放宽只读门或改回旧语义。写十节回执、逐条回应 F1/F2、列未验证（真实模型/网络/宿主/OS 沙箱/签名/并发仍无）、自决/需人复核/经验；完成只 READY_FOR_REVIEW，不称 ACCEPTED/不自行推真实模型验证；交独立复审 PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD。证据 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C6-scope-delivery.md。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/C6-scope-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只写 allowed；实现只改 runTask 共享只读资格守卫与相关双席/run 回归，其他全只读；不触 D0、原证据、生产/旧任务/配置。
- Transactions and side effects: 修复在候选解析后、ledger/attempt/执行器副作用前拒绝；正常无 estimate/readonly 成功路径不变；临时 fixture 用 /private/tmp 唯一目录，不写仓库。
- Idempotency and concurrency: 重复运行只读测试不写；全量 check 独占、无其它 full check 并发，保留真实 exit/process 采样；不并发改其它分支/证据。
- Rejection paths: audit/reviewer 任一 writable 候选（无 estimate 默认 profile、fallback 或混合池）在任何执行前 exit2/输入错；dual-seat 不得 completed 且 reviewer 绝不启动。
- Red lines: 不放宽只读门、不做 dual-seat 特判、不伪造日志/旧红态、不调用真实模型/网络、不改旧证据与 D0、不 push/gate/merge。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 lesson suggest --include-kit --role=builder --tag=只读 / --tag=测试：operator.state=ok、entries=12、kit.state=unavailable（通用目录不存在，未检索）。只读 tag 仅命中 OP-012，测试 tag 命中 OP-003/008/009/012 与 L-001。选 OP-008（独占 full check）与 L-001（跨入口同输入回归）；OP-012/003/009（预算/ hooks/临时锁）不适用，拒绝。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 返修必须重跑独占 full check；旧审计有中断/多次试次，须用真实退出码与进程证据，不能只写绿。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=builder --tag=测试 --limit=5 --json

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加同一份无记录输入分别跑两个入口的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: F1 同时影响 dual-seat 与直接 runTask 调用者，需共享入口修复并以同一无 estimate fixture 覆盖多入口。
- Evidence: project ledger L-001；2026-12-23 lesson suggest --include-kit --role=builder --tag=测试 --limit=5 --json

### Rejected

- OP-012: 预算 reserve/begin 生命周期；本返修不涉及预算。
- OP-003: linked worktree hooks；本返修不改 hooks/worktree。
- OP-009: 临时锁封存顺序；本任务无该锁实现。

## Document impact

- Note: 仅为返修新增 evidence 与交付回执；不改 CLI help/README/设计文档或旧文档（F1 是 bug 修复，用户入口不变）。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只修改 allowed_paths；相对 S_rework 的 diff 仅限 allowed_paths 中的路径（含两个旧回归测试的最小更新），禁止夹带任务书/旧证据等。
- [ ] F1 允许的最小语义：reviewer 绝不启动；不得把 writable reviewer 的 completed 当成功，不得仅靠 dual-seat 特判绕过 runTask 公共路径。
- [ ] 必须亲自先红→后绿，保留真实 exit；full check 不独占则不算通过，失败/中断不当绿。
- [ ] 不调用真实模型/网络/宿主，不打印/不读凭据；临时 fixture 只在 /private/tmp 自建目录。
- [ ] 不能改旧 D0/原 audit 结论或重写历史；最终仅交 READY_FOR_REVIEW；独立复审由 lead 派。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: 记录真实命令/exit/计数：task validate；npm run typecheck；npm run docs:check；独占 npm run check；receipt-helper；check-return --base=S_rework。失败/中断如实保留。
- Unit/integration: node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts 必须 exit0；逐条 C1–C6 给命令、cwd、exit、原件/证据路径。
- Negative cases: no-estimate writable auditor/reviewer 在 dual-seat 不得 completed、reviewer 执行0；直接 flow run/model explain 同类拒绝且无 attempt/ledger；坏输入 exit2 无栈无写。
- Unverified: 真实模型/网络/宿主、OS 沙箱、真实身份签名、并发多用户、预算/官方账单；managed 非 runTask 路径不扩修，若同型缺口只记 Findings/建议另签。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: medium
- Basis: 读 runTask 只读资格与既有 tests，做一处共享候选守卫、补负例/回归、重跑定向与独占 full check；全离线 fake executor，无真实模型。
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
- question: 是否签收仅修 F1/F2 的返修任务，并要求独立复审后再决定功能接受？
- options: A（签收返修）/ B（要求调整）
- recommendation: A：共享 runTask 只读守卫补 F1、补清晰日志补 F2，最小写集+独立复审。
- consequence: 签收不等于接受原 D0 或准许真实模型；修复后仍需独立复审和 lead 采纳。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
