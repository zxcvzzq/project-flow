---
title: "E4 重新定义最小离线片：需求、方案确认引用、批次与 fork 对照投影（原旧规划 PF-PLANNER-INTAKE-01 目标句，非找回原件）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder-planner-intake-01
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 1f75d7df46eeb205ebf9f723fde35129a6109195
authoring:
  seat: Astra
  output_ref: astra-01/PF-PLANNER-INTAKE-01/v1
  content_sha256: b275ff34ce116b69afb9b014cd1c492701e436aa61da0d362829ccff1ce4e77b
---

# Task book · PF-PLANNER-INTAKE-01 E4 重新定义最小离线片：需求、方案确认引用、批次与 fork 对照投影（原旧规划 PF-PLANNER-INTAKE-01 目标句，非找回原件）

> 重新定义声明：旧夜间计划只留 E4 目标句，无旧正式任务原件；本包是当前 main 上的只读投影新定义，不冒充找回原合同。

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 1f75d7df46eeb205ebf9f723fde35129a6109195
- Read-only: no
- Allowed paths: src/core/planner-intake.ts, src/commands/planner-intake.ts, src/cli.ts, tests/planner-intake.test.ts, docs/engineering/evidence/PF-PLANNER-INTAKE-01/**, docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01.md
- Forbidden paths: .git/**, .worktrees/**, src/commands/run.ts, src/commands/managed-job.ts, src/commands/job-supervisor.ts, src/commands/run-evidence.ts, src/commands/run-continue.ts, src/commands/run-budget.ts, src/core/managed-job.ts, src/core/job-journal.ts, src/core/run-budget.ts, src/core/budget-gate.ts, src/core/run-evidence.ts, src/core/run-continue.ts, src/core/e1-admission.ts, src/core/ready.ts, src/core/model-routing.ts, src/core/cli-loop.ts, src/commands/cli-loop.ts, tests/cli-loop.test.ts, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/PF-CLI-LOOP-01/**, docs/engineering/tasks/PF-CLI-LOOP-01.task.json, docs/engineering/tasks/任务书-PF-CLI-LOOP-01.md, docs/engineering/tasks/交付-PF-CLI-LOOP-01.md, docs/engineering/evidence/PF-READY-01/**, docs/engineering/evidence/PF-ROUTE-HEALTH-01/**, docs/engineering/tasks/交付-PF-READY-01.md, docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01.md, docs/engineering/tasks/PF-READY-01-CLOSEOUT-01.task.json, docs/engineering/tasks/任务书-PF-READY-01-CLOSEOUT-01.md, docs/engineering/tasks/PF-ROUTE-HEALTH-01-CLOSEOUT-01.task.json, docs/engineering/tasks/任务书-PF-ROUTE-HEALTH-01-CLOSEOUT-01.md, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json
- Risk: L2

### Required reading

- skills/project-flow-builder/SKILL.md (builder 执行/证据/回执职责)
- AGENTS.md (仓库角色和硬规则)
- docs/engineering/plans/next-phase-20261222/e3e4-old-definition-search-2026-12-23.md (E4 只有旧规划目标句、无正式原件的检索结论)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness-2026-12-23.md (当前前件矩阵)
- docs/engineering/plans/next-phase-20261222/LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md (负责人功能优先与范围更正)
- docs/engineering/plans/next-phase-20261222/PLAN.md (阶段范围与诚实边界)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/night-decision.md (旧 24 项计划第 75 行 E4 目标句)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/input/BATCH-INDEX.json (旧 E4 索引、前件、拟写集（只作渊源）)
- src/cli.ts (命令注册、usage/help、parser 与输出约定)
- src/core/task-package.ts (任务包字段约定（只读）)
- src/commands/check-return.ts (check-return 只读定义)
- src/core/authoring-source-evidence.ts (canonical 摘要定义（只读）)
- docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json (已验收 builder 任务包格式参照)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md (已验收 builder 任务书格式参照)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md (已验收 builder 回执格式参照)
- src/core/ready.ts (只读纯投影分隔/无副作用风格参考（只读，不改）)

## Goals and non-goals

### Goal

按旧规划目标句“准备需求、方案确认引用、批次和 fork 对照 → 从负责人确认落盘的方案贯通，fork 保持主方案完整”重新定义的最小离线纯投影：新增只读 flow planner intake CLI，读取一份显式 JSON 快照，把需求、负责人方案确认的引用（仅引用+计划摘要）、当前方案、批次映射和各 fork 的父方案摘要做确定性对照。结构/一致性全部满足时输出 ready；缺需求/确认引用、方案摘要不符、批次越界、fork 父摘要不符等输出 blocked 和稳定原因。**不验证真实负责人签名/审批、不访问预算/模型/宿主、不写项目或主方案；approval.reference 只是 caller 提供的引用，不是已核实授权。** 该 E4 是新定义，旧正式定义原件缺失。

### Non-goals

- 不验证真实负责人签字、原件库、approval.reference 真实性、签名/权限/防伪、真实预算或权限；不写任何 plan 文件，不实际创建/合并 fork。
- 不调用真实模型/网络/外部宿主，不接入 runTask/run/managed/CLI 实际执行，不生成新任务派单/预算。
- 不改 E3 文件，不并行改 src/cli.ts；E4 必须等 E3 验收后串行。
- 不把 READY 写成 ownerConfirmed 或 authorized；缺字段 → blocked 或 exit2，但不得猜 evidence。
- 不改变现有 CLI 任何命令的默认输出或退出码；不新增依赖或配置。

## Work items

### C1. 范围、CLI 入口与只读兼容边界。在 main 1f75d7d 新增 flow planner intake --snapshot=<file> [--json]（以及必要 usage/help 文案），读取一个显式 JSON 快照并只向 stdout/stderr 输出；不写文件、不读其它外部状态、不调用模型/网络。缺 snapshot、未知 flag、非读文件、坏 JSON/错误顶层/字段类型按已承认输入错误 exit2、无 stack；合法快照即便判定 blocked 仍 exit0 并输出结构化状态。未使用该子命令时旧命令/输出/退出码无变化；不改 run/managed/evidence/continue/budget。不改 E3 的 cli-loop 文件；E4 只能在 E3 验收后串行改 src/cli.ts。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C1.md。

- Evidence: `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C1.md`

### C2. 显式 snapshot 合同、字段与来源诚实。须在 help/测试固定 schemaVersion=1 的输入：requirements 数组（每项 id、text、sourceRef 非空；id 不重复）、approval 对象（reference 非空字符串；approvedPlanSha256 为 64 位小写 hex）、plan 对象（id 非空；sha256 64 位小写 hex）、batch 数组（至少一项，每项 id 不重复、requirementId、planSha256）、forks 数组（每项 id 不重复、parentPlanSha256、sha256；可为空数组表示无 fork）。任何字段缺失/类型错/非法 hex 按输入错 exit2；语义空洞（如 requirements 为空、reference 为空）可输出 blocked 加稳定原因。只把 caller 提供的 reference 记为引用，绝不声称已读取或认证 owner 签名/真实批准；输出必须含 authority=advisory-reference-only 与 ownerConfirmationVerified=false、budgetAuthorized=false（字段名可小调但语义不得省），并且不得访问预算或修改 models.json。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C2.md。

- Evidence: `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C2.md`

### C3. 确定性对照规则、状态与原因。只有全部满足才 READY：至少一个 requirement；审批引用非空且 approval.approvedPlanSha256 严格等于 plan.sha256；batch 至少一项且每项 requirementId 属于 requirements、planSha256 等于 plan.sha256；每个 fork 的 parentPlanSha256 等于 plan.sha256 且 fork.sha256 有效；必要 id 不重复。否则 state=blocked，并返回可定位的稳定 reasons（可按 requirement/batch/fork 项给 code；至少覆盖缺需求、缺确认引用、approval-plan-mismatch、batch-empty、batch-unknown-requirement、batch-plan-mismatch、fork-parent-mismatch、duplicate id）。输出 batchChecks/forkChecks 逐项，不能只看总结；相同输入重复调用对同字节结果（顺序按输入或固定排序确定）且不修改快照/主方案。输出须标 mainPlanPreserved（或等价字段）=true 并由只读不写文件保证；不把“对照通过”写成真实 owner 批准/预算可用。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C3.md。

- Evidence: `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C3.md`

### C4. 输入不可变、无副作用、错误边界。整个 projection 不得写 snapshot、不得创建/修改 docs 或其它文件、不得创建锁/临时残留/进程/网络；读取前后文件树/字节不变。错误（缺文件、schema 错、hash malformed、重复 id 等）exit2 无 stack，正常 blocked 也 exit0 但不得伪 READY；stdout 的 JSON 与 human 输出都要明确 state 和 reasons，不能把 blocked 隐藏在成功文案。无真实负责人确认、无真实预算/签名、无真实 plan 执行/回写、无 fork 写入；不通过读 ~/ 或其它项目来验证 reference（只能读 caller 给的 snapshot）。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C4.md。

- Evidence: `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C4.md`

### C5. 离线测试与自检。新增 tests/planner-intake.test.ts 使用 node:test/assert 与临时 snapshot（至少 16 个测试）：ready 正例；空 requirements；缺 approval.reference；approval 与 plan 摘要不符；batch 为空/未知 requirement/摘要错/重复；forks 空/合法/父摘要错/重复/非法 sha；两处决定仅因一个摘要不同而相互独立；重复调用同字节同输出；snapshot 文件字节不变；exit2 的缺/坏 JSON/类型无效无 stack；help/usage／--json 与 human 状态。实跑 node --test tests/planner-intake.test.ts、npm run typecheck、npm run docs:check、npm run check 并逐项记 exit/counts/duration/cwd；新测试须有先红→后绿。不得调用真实模型/网络。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C5.md。

- Evidence: `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C5.md`

### C6. 范围、交付与串行约束。相对 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 仅 allowed_paths：src/core/planner-intake.ts、src/commands/planner-intake.ts、src/cli.ts、tests/planner-intake.test.ts、本任务证据目录和回执；git diff --check 0、无新依赖/符号链接/二进制。不得改 E3/cli-loop、run.ts/managed-job/job-supervisor、预算/run-evidence/run-continue core、旧任务/评审/账本/配置/文档（src/cli.ts 仅本子命令的小改增）。本包由 lead 只在 PF-CLI-LOOP-01 验收后串行派工，不并行改 src/cli.ts。node src/cli.ts task validate --task=docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json --json exit0；check-return 与 receipt-helper exit0；按十节回执、记命令/exit/原件/未验证；不 push/gate；不真实模型/宿主/预算。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C6.md。

- Evidence: `docs/engineering/evidence/PF-PLANNER-INTAKE-01/C6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 范围、CLI 入口与只读兼容边界。在 main 1f75d7d 新增 flow planner intake --snapshot=<file> [--json]（以及必要 usage/help 文案），读取一个显式 JSON 快照并只向 stdout/stderr 输出；不写文件、不读其它外部状态、不调用模型/网络。缺 snapshot、未知 flag、非读文件、坏 JSON/错误顶层/字段类型按已承认输入错误 exit2、无 stack；合法快照即便判定 blocked 仍 exit0 并输出结构化状态。未使用该子命令时旧命令/输出/退出码无变化；不改 run/managed/evidence/continue/budget。不改 E3 的 cli-loop 文件；E4 只能在 E3 验收后串行改 src/cli.ts。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C1.md。 | docs/engineering/evidence/PF-PLANNER-INTAKE-01/C1.md |
| C2 | 显式 snapshot 合同、字段与来源诚实。须在 help/测试固定 schemaVersion=1 的输入：requirements 数组（每项 id、text、sourceRef 非空；id 不重复）、approval 对象（reference 非空字符串；approvedPlanSha256 为 64 位小写 hex）、plan 对象（id 非空；sha256 64 位小写 hex）、batch 数组（至少一项，每项 id 不重复、requirementId、planSha256）、forks 数组（每项 id 不重复、parentPlanSha256、sha256；可为空数组表示无 fork）。任何字段缺失/类型错/非法 hex 按输入错 exit2；语义空洞（如 requirements 为空、reference 为空）可输出 blocked 加稳定原因。只把 caller 提供的 reference 记为引用，绝不声称已读取或认证 owner 签名/真实批准；输出必须含 authority=advisory-reference-only 与 ownerConfirmationVerified=false、budgetAuthorized=false（字段名可小调但语义不得省），并且不得访问预算或修改 models.json。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C2.md。 | docs/engineering/evidence/PF-PLANNER-INTAKE-01/C2.md |
| C3 | 确定性对照规则、状态与原因。只有全部满足才 READY：至少一个 requirement；审批引用非空且 approval.approvedPlanSha256 严格等于 plan.sha256；batch 至少一项且每项 requirementId 属于 requirements、planSha256 等于 plan.sha256；每个 fork 的 parentPlanSha256 等于 plan.sha256 且 fork.sha256 有效；必要 id 不重复。否则 state=blocked，并返回可定位的稳定 reasons（可按 requirement/batch/fork 项给 code；至少覆盖缺需求、缺确认引用、approval-plan-mismatch、batch-empty、batch-unknown-requirement、batch-plan-mismatch、fork-parent-mismatch、duplicate id）。输出 batchChecks/forkChecks 逐项，不能只看总结；相同输入重复调用对同字节结果（顺序按输入或固定排序确定）且不修改快照/主方案。输出须标 mainPlanPreserved（或等价字段）=true 并由只读不写文件保证；不把“对照通过”写成真实 owner 批准/预算可用。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C3.md。 | docs/engineering/evidence/PF-PLANNER-INTAKE-01/C3.md |
| C4 | 输入不可变、无副作用、错误边界。整个 projection 不得写 snapshot、不得创建/修改 docs 或其它文件、不得创建锁/临时残留/进程/网络；读取前后文件树/字节不变。错误（缺文件、schema 错、hash malformed、重复 id 等）exit2 无 stack，正常 blocked 也 exit0 但不得伪 READY；stdout 的 JSON 与 human 输出都要明确 state 和 reasons，不能把 blocked 隐藏在成功文案。无真实负责人确认、无真实预算/签名、无真实 plan 执行/回写、无 fork 写入；不通过读 ~/ 或其它项目来验证 reference（只能读 caller 给的 snapshot）。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C4.md。 | docs/engineering/evidence/PF-PLANNER-INTAKE-01/C4.md |
| C5 | 离线测试与自检。新增 tests/planner-intake.test.ts 使用 node:test/assert 与临时 snapshot（至少 16 个测试）：ready 正例；空 requirements；缺 approval.reference；approval 与 plan 摘要不符；batch 为空/未知 requirement/摘要错/重复；forks 空/合法/父摘要错/重复/非法 sha；两处决定仅因一个摘要不同而相互独立；重复调用同字节同输出；snapshot 文件字节不变；exit2 的缺/坏 JSON/类型无效无 stack；help/usage／--json 与 human 状态。实跑 node --test tests/planner-intake.test.ts、npm run typecheck、npm run docs:check、npm run check 并逐项记 exit/counts/duration/cwd；新测试须有先红→后绿。不得调用真实模型/网络。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C5.md。 | docs/engineering/evidence/PF-PLANNER-INTAKE-01/C5.md |
| C6 | 范围、交付与串行约束。相对 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 仅 allowed_paths：src/core/planner-intake.ts、src/commands/planner-intake.ts、src/cli.ts、tests/planner-intake.test.ts、本任务证据目录和回执；git diff --check 0、无新依赖/符号链接/二进制。不得改 E3/cli-loop、run.ts/managed-job/job-supervisor、预算/run-evidence/run-continue core、旧任务/评审/账本/配置/文档（src/cli.ts 仅本子命令的小改增）。本包由 lead 只在 PF-CLI-LOOP-01 验收后串行派工，不并行改 src/cli.ts。node src/cli.ts task validate --task=docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json --json exit0；check-return 与 receipt-helper exit0；按十节回执、记命令/exit/原件/未验证；不 push/gate；不真实模型/宿主/预算。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01/C6.md。 | docs/engineering/evidence/PF-PLANNER-INTAKE-01/C6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅新增 planner intake core/command/test 及 src/cli.ts 的子命令/help 和证据回执；不改 E3/cli-loop、run/managed、其它模块。
- Transactions and side effects: flow planner intake 只读 --snapshot 并 stdout；不写文件/不建锁/不启动进程/不传网络/不写 models；快照前后字节一致。
- Idempotency and concurrency: 同一 snapshot 重复输出同字节；输入顺序按固定规则稳定；无输入修改；重复 id/缺字段 blocked 或 exit2。
- Rejection paths: 坏 JSON/未解析字段/type 错 exit2 无 stack 无写；semantic missing → blocked；任何父摘要不匹配阻止 READY，不能伪 READY。
- Red lines: 不验证真实 owner 签名/审批/预算，输出只 reference-only；fork 主方案保持完整（全只读）；不改 E3/cli-loop；不真实模型/宿主/预算，不 commit/push/gate。

## Experience

### Search record

2026-12-23 本仓 cwd 只读检索 experience：node src/cli.ts lesson suggest --include-kit --role=builder --tag=计划/预算/状态机/重启/幂等, --limit=5 --json，exit0；operator.state=ok，project 未命中相关条目，kit.state=unavailable（目录不存在，未检索）。无直接适用候选；本任务采用既有只读投影与诚实 unknown 原则。

未注入候选

## Document impact

- Note: 只新增 E4 纯投影 core/命令/测试、CLI usage 与证据回执；src/cli.ts 内更新 help。不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths 常规文件；不动 E3/cli-loop、其它已验收模块、旧任务/证据/回执/文档/配置/账本；不 commit/push/gate。
- [ ] 不作真实 owner 审批/预算/模型/宿主证明；输出必须明确 reference-only 和未验证，不得说已授权可执行。
- [ ] 所有输入要显式；缺字段/非法类型/坏 JSON exit2 无 stack 无写入；语义 blocked 不可当 READY；重复/确定性无关输入顺序不改变结果。
- [ ] fork 对照须保持主方案不变（只读、快照不改、不写文件）；任何父摘要不符阻止 READY。
- [ ] E3 → E4 串行；同时修改 src/cli.ts 的并行 builder 禁止；若依赖/基线不满足停报 lead。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: node src/cli.ts task validate --task=docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json --json；npm run typecheck；npm run docs:check；npm run check（独占）；git diff --check。
- Unit/integration: node --test tests/planner-intake.test.ts（≥16）；实记 tests/pass/fail/duration/cwd，先红后绿。
- Negative cases: 缺需求/确认引用、approval-plan mismatch、batch空/未知/摘要错、fork父摘要错均 blocked；坏输入 exit2 无栈无写；未验证：真实签名/预算/方案执行/fork 写。
- Unverified: 见对应任务包的未验证/限制；本片无真实模型、网络、宿主或真实 owner 批准。

## 派单预算

- Effective minutes: 120
- Extension minutes: 60
- Source: package
- Confidence: medium
- Basis: 新增一个纯离线 planner intake 解析/对照模块 + CLI 命令 + 16+测试，不写数据、不接模型/宿主。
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

- Receipt: docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations

