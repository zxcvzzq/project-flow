---
title: "E3 重新定义最小离线片：有界一次收件→独审→退修 loop（原旧规划 PF-CLI-LOOP-01 目标句，非找回原件）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder-cli-loop-01
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 1f75d7df46eeb205ebf9f723fde35129a6109195
authoring:
  seat: Astra
  output_ref: astra-01/PF-CLI-LOOP-01/v1
  content_sha256: e1d3a76cfaac7843de88febce6dcad56c8d699b5341b76b3c8ab8c6cf0864e3a
---

# Task book · PF-CLI-LOOP-01 E3 重新定义最小离线片：有界一次收件→独审→退修 loop（原旧规划 PF-CLI-LOOP-01 目标句，非找回原件）

> 重新定义声明：旧夜间计划只留 E3 目标句，无旧正式任务原件；本包是当前 main 上的最小离线新定义，不冒充找回原合同。

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 1f75d7df46eeb205ebf9f723fde35129a6109195
- Read-only: no
- Allowed paths: src/core/cli-loop.ts, src/commands/cli-loop.ts, src/cli.ts, tests/cli-loop.test.ts, docs/engineering/evidence/PF-CLI-LOOP-01/**, docs/engineering/tasks/交付-PF-CLI-LOOP-01.md
- Forbidden paths: .git/**, .worktrees/**, src/commands/run.ts, src/commands/managed-job.ts, src/commands/job-supervisor.ts, src/commands/run-evidence.ts, src/commands/run-continue.ts, src/commands/run-budget.ts, src/core/managed-job.ts, src/core/job-journal.ts, src/core/run-budget.ts, src/core/budget-gate.ts, src/core/run-evidence.ts, src/core/run-continue.ts, src/core/e1-admission.ts, src/core/ready.ts, src/core/model-routing.ts, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/PF-READY-01/**, docs/engineering/evidence/PF-ROUTE-HEALTH-01/**, docs/engineering/tasks/交付-PF-READY-01.md, docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01.md, docs/engineering/tasks/PF-READY-01-CLOSEOUT-01.task.json, docs/engineering/tasks/任务书-PF-READY-01-CLOSEOUT-01.md, docs/engineering/tasks/PF-ROUTE-HEALTH-01-CLOSEOUT-01.task.json, docs/engineering/tasks/任务书-PF-ROUTE-HEALTH-01-CLOSEOUT-01.md, docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json, docs/engineering/tasks/任务书-PF-PLANNER-INTAKE-01.md, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, tests/ready.test.ts, tests/route-health.test.ts, tests/run.test.ts
- Risk: L3

### Required reading

- skills/project-flow-builder/SKILL.md (builder 执行、证据、回执职责)
- AGENTS.md (仓库角色、路径和硬规则)
- docs/engineering/plans/next-phase-20261222/e3e4-old-definition-search-2026-12-23.md (E3/E4 只有旧规划目标句、无正式原件的检索结论)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness-2026-12-23.md (当前前件矩阵)
- docs/engineering/plans/next-phase-20261222/LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md (负责人功能优先与范围更正)
- docs/engineering/plans/next-phase-20261222/PLAN.md (阶段目标与诚实边界)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/night-decision.md (旧 24 项计划的目标句)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/input/BATCH-INDEX.json (旧 E3/E4 索引、前件、拟写集（只作渊源，不是已确认合同）)
- src/cli.ts (命令注册、usage/help、parser 与输出约定)
- src/core/task-package.ts (任务包字段/校验约定（只读）)
- src/commands/check-return.ts (回执 check-return 的只读定义（只读）)
- src/core/authoring-source-evidence.ts (canonical 摘要定义（只读）)
- docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json (已验收 builder 任务包格式参照)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md (已验收 builder 任务书格式参照)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md (已验收 builder 回执格式参照)
- tests/ready.test.ts (小型纯投影/CLI 测试风格参照（只读）)
- src/commands/run-evidence.ts (已验收 run-evidence 的显式证据形态；本片只读参考，不改它)
- src/tools/run-continue.ts (已验收 run-continue 判定与 unknown 边界；本片不自动续写)
- src/core/run-evidence.ts (原始角色/证据边界（只读）)
- src/core/run-continue.ts (advisory 判定边界（只读）)
- docs/engineering/evidence/PF-E1-CLOSEOUT-01/verdict-and-independence.md (E1 受限整项验收的已用范围与限制)

## Goals and non-goals

### Goal

按旧规划目标句“有界推进一次收件→独审→退修闭环，重启不重复派单；进程退出/收件/机械检查/Sol 意见/Dot 接收五项分别取证”重新定义的最小离线功能片：在 flow CLI 新增显式事件驱动、文件持久化的有界 loop 投影。初始化一个 loop journal 后，可记录五类严格分开的证据事件（process_exit、delivery_received、mechanical_check、review_opinion、requester_receipt），按固定状态机仅展开一轮 receipt→mechanical→review→(退修或待 requester 接受回执) 的闭环；状态完全从 journal 重放，重复 eventId 不追加、不重复发出 review/rework dispatch，状态查询只读。**这不是旧任务的正式原定义（旧原件缺失），不调用模型/网络/真实宿主，不真正派单或改 run/managed 生命周期，不证明真实独立 reviewer 身份或 Dot 真实接收。**

### Non-goals

- 不调用真实模型/网络/外部宿主/供应商，不调用 runTask/run/managed/local job，不执行任何真实派单或子进程；本片仅在本地用户指定 journal 中记录/重放显式事件。
- 不实现真正的 worker runner、不接 run-evidence/run-continue 的自动执行，不自动接第二 invocation；不声称实现完整 E3 旧需求（旧原件缺失）。
- 不改 src/commands/run.ts、managed-job/job-supervisor/预算/证据/续写 core、已验收任务或其它 CLI 行为；不新增依赖。
- 不把 caller 的 reviewer 字符串当独立身份证明，不把输入的回执/机械检查当已自动验证，不把要求人接收写成已接收。

## Work items

### C1. 范围、命令入口与无副作用边界。在 main 1f75d7d 新增 flow loop 的最小 CLI：init 创建新 journal（flow loop init --journal=<file> --loop-id=<id> --task-id=<id> --builder=<id> --reviewer=<id> [--json]），record 只按一个显式事件文件追加推进（flow loop record --journal=<file> --event=<file> [--json]），status 纯读回快照（flow loop status --journal=<file> [--json]）。三者须注册到 node src/cli.ts help 与相应 usage；builder 与 reviewer 作为不同非空标签记录但不声称身份认证。传参缺失/未知 flag/空 id/非法数字/坏 JSON 等输入错：exit 2、结构化错误、无 stack、无文件写入。未给 subtask 执行时不得改变旧 CLI 命令/退出码；不接 run.ts/managed/evidence/continue、不 spawn、不联网、不调用真实模型。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C1.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01/C1.md`

### C2. 显式事件合同与五类证据分开。每个 event JSON 和输出都必须明确 schemaVersion 与 eventId/kind/sourceRef，并至少支持 kind：process_exit（exitCode 可为 null，绝不从其他事件推断）、delivery_received（有 receiptRef）、mechanical_check（pass|fail 与理由/来源）、review_opinion（reviewer 等于 init 的 reviewer 标签，opinion=accepted|changes_requested）、requester_receipt（Dot/requester 的确认引用；不得由 accepted 推断）。事件可有 asserted 的 observedAt (合法 ISO 或 null) 与来源说明，不允许伪造时间。状态输出的 evidence 区必须分别给出这五类：见到则 eventId/sourceRef（及必要事实），未见则 present:false 且缺失原因/值 null；任一 true/false 不得跨类代填。字段名可微调但语义和 CLI 文档须明确可独立测试。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C2.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01/C2.md`

### C3. 有界状态机与一次收件→独审→退修闭环。init 后为 awaiting_delivery；delivery_received→awaiting_mechanical；mechanical_check pass→awaiting_review 并恰发一次 review dispatch，fail→blocked（不发 review）；review_opinion accepted→awaiting_requester_receipt，changes_requested→returned_for_revision 并恰发一次 rework dispatch；之后不得再 review/再次 rework（有界一轮），对终态候选的新非重复事件 exit2 且不改 journal。requester_receipt 只允许在 accepted 路径且 process_exit 已存在时把状态变为 closed；缺 process_exit 时不能伪造 closed（状态须如实显示缺失）。process_exit 可在任何未终态阶段作为只记录事实的事件出现，不改变阶段；所有其他乱序/重复 kind/非法 review→exit2 无写。状态/输出须含稳定原因 code 和缺失字段，不能以成功退出代替语义通过。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C3.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01/C3.md`

### C4. 持久化、幂等与重启不重复派单。journal 必须是文件上的 append-only JSONL（init 用 exclusive create 不覆盖已有，后续 record 拒绝坏行/坏状态且不截断/修复/重置）；同 eventId 同内容的重复 record 必须返回幂等结果且不改 journal、不新增 dispatch（跨两个独立 Node 调用/重新启动也一样），同 eventId 不同内容 exit2 且无写。review/rework 的 dispatch 必须有确定性 id（如 loopId:review:1 / loopId:rework:1，于任务书冻结的实际格式）且只在触发转移那次出现；status 后只展示已发过的 dispatch，不产生新 dispatch；同一状态不因重启重复。fail-closed：坏 journal/冲突/IO错误 exit2 无 stack，不创建替身或继续；用字节比较证明无写入。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C4.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01/C4.md`

### C5. 离线测试与自检。新增 tests/cli-loop.test.ts，使用 node:test/assert 和临时目录/临时 journal，不联网、不真实模型、不启动真实 worker（至少 18 个测试）：full path、accepted+requester 收口、changes_requested 只一次 rework、process_exit 不与 receipt 合并、无 process_exit 时不 closed、乱序/重复 kind、相同 eventId 幂等与不同内容冲突、跨进程重启无重复 dispatch、status 只读、坏 journal、init 不覆盖、invalid args exit2 no stack、help/usage、五类 evidence 状态独立。实跑 node --test tests/cli-loop.test.ts、npm run typecheck、npm run docs:check、npm run check，逐项记 exit/counts/duration/cwd；修复前后需有真实红→绿，不能只宣称。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C5.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01/C5.md`

### C6. 范围、交付与禁止边界。相对 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 只含 allowed_paths：src/core/cli-loop.ts、src/commands/cli-loop.ts、src/cli.ts、tests/cli-loop.test.ts、本任务证据目录和回执；git diff --check exit0、无新依赖/符号链接/二进制。不得改 run.ts/managed-job/job-supervisor/预算/run-evidence/run-continue core 等价模块、旧任务/评审/账本/配置或其它文档；不得改 E4 的文件，不改 base 外工作树。node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-LOOP-01.task.json --json exit0；check-return 与 receipt-helper check exit0；按十节回执并记录命令/exit/原件/未验证；只做实现、测试与证据；不 push/gate/commit 由 builder 按 delivery 提交，不碰真实模型/宿主。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C6.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01/C6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 范围、命令入口与无副作用边界。在 main 1f75d7d 新增 flow loop 的最小 CLI：init 创建新 journal（flow loop init --journal=<file> --loop-id=<id> --task-id=<id> --builder=<id> --reviewer=<id> [--json]），record 只按一个显式事件文件追加推进（flow loop record --journal=<file> --event=<file> [--json]），status 纯读回快照（flow loop status --journal=<file> [--json]）。三者须注册到 node src/cli.ts help 与相应 usage；builder 与 reviewer 作为不同非空标签记录但不声称身份认证。传参缺失/未知 flag/空 id/非法数字/坏 JSON 等输入错：exit 2、结构化错误、无 stack、无文件写入。未给 subtask 执行时不得改变旧 CLI 命令/退出码；不接 run.ts/managed/evidence/continue、不 spawn、不联网、不调用真实模型。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C1.md。 | docs/engineering/evidence/PF-CLI-LOOP-01/C1.md |
| C2 | 显式事件合同与五类证据分开。每个 event JSON 和输出都必须明确 schemaVersion 与 eventId/kind/sourceRef，并至少支持 kind：process_exit（exitCode 可为 null，绝不从其他事件推断）、delivery_received（有 receiptRef）、mechanical_check（pass\|fail 与理由/来源）、review_opinion（reviewer 等于 init 的 reviewer 标签，opinion=accepted\|changes_requested）、requester_receipt（Dot/requester 的确认引用；不得由 accepted 推断）。事件可有 asserted 的 observedAt (合法 ISO 或 null) 与来源说明，不允许伪造时间。状态输出的 evidence 区必须分别给出这五类：见到则 eventId/sourceRef（及必要事实），未见则 present:false 且缺失原因/值 null；任一 true/false 不得跨类代填。字段名可微调但语义和 CLI 文档须明确可独立测试。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C2.md。 | docs/engineering/evidence/PF-CLI-LOOP-01/C2.md |
| C3 | 有界状态机与一次收件→独审→退修闭环。init 后为 awaiting_delivery；delivery_received→awaiting_mechanical；mechanical_check pass→awaiting_review 并恰发一次 review dispatch，fail→blocked（不发 review）；review_opinion accepted→awaiting_requester_receipt，changes_requested→returned_for_revision 并恰发一次 rework dispatch；之后不得再 review/再次 rework（有界一轮），对终态候选的新非重复事件 exit2 且不改 journal。requester_receipt 只允许在 accepted 路径且 process_exit 已存在时把状态变为 closed；缺 process_exit 时不能伪造 closed（状态须如实显示缺失）。process_exit 可在任何未终态阶段作为只记录事实的事件出现，不改变阶段；所有其他乱序/重复 kind/非法 review→exit2 无写。状态/输出须含稳定原因 code 和缺失字段，不能以成功退出代替语义通过。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C3.md。 | docs/engineering/evidence/PF-CLI-LOOP-01/C3.md |
| C4 | 持久化、幂等与重启不重复派单。journal 必须是文件上的 append-only JSONL（init 用 exclusive create 不覆盖已有，后续 record 拒绝坏行/坏状态且不截断/修复/重置）；同 eventId 同内容的重复 record 必须返回幂等结果且不改 journal、不新增 dispatch（跨两个独立 Node 调用/重新启动也一样），同 eventId 不同内容 exit2 且无写。review/rework 的 dispatch 必须有确定性 id（如 loopId:review:1 / loopId:rework:1，于任务书冻结的实际格式）且只在触发转移那次出现；status 后只展示已发过的 dispatch，不产生新 dispatch；同一状态不因重启重复。fail-closed：坏 journal/冲突/IO错误 exit2 无 stack，不创建替身或继续；用字节比较证明无写入。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C4.md。 | docs/engineering/evidence/PF-CLI-LOOP-01/C4.md |
| C5 | 离线测试与自检。新增 tests/cli-loop.test.ts，使用 node:test/assert 和临时目录/临时 journal，不联网、不真实模型、不启动真实 worker（至少 18 个测试）：full path、accepted+requester 收口、changes_requested 只一次 rework、process_exit 不与 receipt 合并、无 process_exit 时不 closed、乱序/重复 kind、相同 eventId 幂等与不同内容冲突、跨进程重启无重复 dispatch、status 只读、坏 journal、init 不覆盖、invalid args exit2 no stack、help/usage、五类 evidence 状态独立。实跑 node --test tests/cli-loop.test.ts、npm run typecheck、npm run docs:check、npm run check，逐项记 exit/counts/duration/cwd；修复前后需有真实红→绿，不能只宣称。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C5.md。 | docs/engineering/evidence/PF-CLI-LOOP-01/C5.md |
| C6 | 范围、交付与禁止边界。相对 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 只含 allowed_paths：src/core/cli-loop.ts、src/commands/cli-loop.ts、src/cli.ts、tests/cli-loop.test.ts、本任务证据目录和回执；git diff --check exit0、无新依赖/符号链接/二进制。不得改 run.ts/managed-job/job-supervisor/预算/run-evidence/run-continue core 等价模块、旧任务/评审/账本/配置或其它文档；不得改 E4 的文件，不改 base 外工作树。node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-LOOP-01.task.json --json exit0；check-return 与 receipt-helper check exit0；按十节回执并记录命令/exit/原件/未验证；只做实现、测试与证据；不 push/gate/commit 由 builder 按 delivery 提交，不碰真实模型/宿主。证据 docs/engineering/evidence/PF-CLI-LOOP-01/C6.md。 | docs/engineering/evidence/PF-CLI-LOOP-01/C6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅新增 src/core/cli-loop.ts、src/commands/cli-loop.ts、tests/cli-loop.test.ts、src/cli.ts 子命令与证据回执；不接 run/managed，不改其它模块。
- Transactions and side effects: record 只追加 caller 指定 journal，status 只读，init exclusive 创建；无真实派单、无子进程、无模型/网络；测试用临时目录。
- Idempotency and concurrency: 同 eventId 同内容幂等不写；冲突 exit2；独立进程重启从 journal 重放；review/rework 各至多一次；status 不产生新 dispatch。
- Rejection paths: 无效参数/状态转移/journal → exit2 无写无栈；reviewer 不等于 init 的 review opinion 要拒；缺 process_exit 不能 closed。
- Red lines: 五类证据分开；不把 process_exit 当收件/不把机械检查当独审/不把 review 当 Dot 接收；不改旧/其它模块，不真实模型/宿主，不 commit/push/gate。

## Experience

### Search record

2026-12-23 本仓 cwd 只读检索 experience：node src/cli.ts lesson suggest --include-kit --role=builder --tag=计划/预算/状态机/重启/收件/独审/退修/幂等, --limit=5 --json，exit0；operator.state=ok，project 无直接命中，kit.state=unavailable（目录不存在，未检索）。命中 OP-004（幂等合并）与少量预算通用条目；本任务只将 OP-004 的“区分新增/未改动”思路用于事件重放测试。

### OP-004 (hit: operator; tag 幂等)

- Rule: 托管块按条目幂等合并，区分新增/未改动，不能把文件已在当成内容一致。
- Why: E3 loop 需重复 eventId 不追加/不改文件、内容冲突要拒绝，且在重启后保持一致。
- Evidence: operator ledger OP-004；2026-12-23 lesson suggest --include-kit --role=builder --tag=幂等

## Document impact

- Note: 只新增 E3 离线 loop 核心/命令/测试、CLI usage 与证据回执；src/cli.ts 内更新 help 文案。不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths 的普通文件；不改任何旧任务/旧回执/旧证据/配置/账本；不 commit/push/gate。
- [ ] 五类证据分别记录：process_exit 不得推断 delivery_received，mechanical_check 不得推断独审通过，review_opinion 不得推断 Dot 接收；缺失一律显式 missing/null。
- [ ] 状态机有界：至多 1 次 review dispatch、至多 1 次 rework dispatch；重复 eventId、重启、status 查询不得再发新 dispatch；无自动重试。
- [ ] 所有写前先验证：无效 event/顺序/冲突/损坏 journal 且无写入；退出码原样；不得用可写状态替代只读查询。
- [ ] 不得把本离线片说成真实托管/真实模型/真实 owner 验证、E1 全项或旧 E3 已通过；如需要扩大写集或真实能力，停报 lead。
- [ ] 若发现 loop 需要改 run/managed/evidence，停在本片并另报，不在本包内自行接线。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-LOOP-01.task.json --json；npm run typecheck；npm run docs:check；npm run check（独占）；git diff --check。
- Unit/integration: node --test tests/cli-loop.test.ts（≥18，起草时全通过为准）；实记 tests/pass/fail/duration/cwd，先红后绿。
- Negative cases: 乱序/重复/坏 journal/坏 event/非法 reviewer 都 exit2 不改文件；temporarily test missing/duplicate；未验证：真实派单/runner/模型/宿主/旧 E3 原件没有。
- Unverified: 见对应任务包的未验证/限制；本片无真实模型、网络、宿主或真实 owner 批准。

## 派单预算

- Effective minutes: 150
- Extension minutes: 90
- Source: package
- Confidence: medium
- Basis: 新增一个纯离线 loop reducer + journal 文件命令 + CLI 两项子命令 + 18 个以上测试；不接真实 run/model。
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
- question: 是否同意将本包作为旧规划目标的重定义最小离线片，并在前置验收后派工？
- options: （A）按本草案审签、依依赖串行派工；（B）要求缩范围或改写后再审。
- recommendation: A：不真实调用、不切相邻模块、测试可离线验证。
- consequence: 审签/派工才会开始实现，不产生真实模型/宿主/预算授权。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-LOOP-01.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations

