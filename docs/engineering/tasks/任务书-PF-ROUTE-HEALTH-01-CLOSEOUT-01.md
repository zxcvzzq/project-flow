---
title: "E2 PF-ROUTE-HEALTH-01 独立收口验收：冻结权重、显式渠道健康读数与离线建议"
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
verified_against: 1f75d7df46eeb205ebf9f723fde35129a6109195
authoring:
  seat: Astra
  output_ref: astra-01/PF-ROUTE-HEALTH-01-CLOSEOUT-01/v1
  content_sha256: 03285f25dfb77476750c76ae1fdce4f263771c562b25a63db6b643d4e6fa2af5
---

# Task book · PF-ROUTE-HEALTH-01-CLOSEOUT-01 E2 PF-ROUTE-HEALTH-01 独立收口验收：冻结权重、显式渠道健康读数与离线建议

> 本审阅只针对旧任务原义与现有 replacement，不是返修任务；不改源码/旧证据。结论仅供 lead，非 gate。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 1f75d7df46eeb205ebf9f723fde35129a6109195
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01-CLOSEOUT-01.md, docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/tasks/交付-PF-READY-01.md, docs/engineering/evidence/PF-READY-01/**, docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01.md, docs/engineering/evidence/PF-ROUTE-HEALTH-01/**, docs/engineering/tasks/PF-READY-01-CLOSEOUT-01.task.json, docs/engineering/tasks/任务书-PF-READY-01-CLOSEOUT-01.md, docs/engineering/tasks/PF-ROUTE-HEALTH-01-CLOSEOUT-01.task.json, docs/engineering/tasks/任务书-PF-ROUTE-HEALTH-01-CLOSEOUT-01.md, docs/engineering/tasks/PF-CLI-LOOP-01.task.json, docs/engineering/tasks/任务书-PF-CLI-LOOP-01.md, docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json, docs/engineering/tasks/任务书-PF-PLANNER-INTAKE-01.md
- Risk: L3

### Required reading

- skills/project-flow-auditor/SKILL.md (审计只读职责、结论词与回执结构)
- AGENTS.md (角色边界、交付和硬规则)
- docs/engineering/plans/next-phase-20261222/e3e4-old-definition-search-2026-12-23.md (C4/E2 找回的旧定义与 E3/E4 仅有目标句的检索出处)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness-2026-12-23.md (当前前件矩阵与已验收边界)
- docs/engineering/plans/next-phase-20261222/LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md (功能优先/评估非门及旧定义更正)
- docs/engineering/plans/next-phase-20261222/PLAN.md (阶段范围、非目标与验收纪律)
- src/core/authoring-source-evidence.ts (canonicalAuthoringTaskBookDigest 现行定义)
- src/commands/check-return.ts (check-return 的只读校验/退出码)
- docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01.md (被审 replacement 回执（DONE_WITH_UNVERIFIED）)
- docs/engineering/evidence/PF-ROUTE-HEALTH-01/positive.md (C1/C2 正例原文)
- docs/engineering/evidence/PF-ROUTE-HEALTH-01/negative.md (C1/C2 反例原文)
- docs/engineering/evidence/PF-ROUTE-HEALTH-01/positive.json (C1 正例结构化输出)
- docs/engineering/evidence/PF-ROUTE-HEALTH-01/negative.json (C2 反例结构化输出)
- docs/engineering/evidence/PF-ROUTE-HEALTH-01/green.log (历史定向测试（复盘用，不是本席重跑）)
- docs/engineering/evidence/PF-ROUTE-HEALTH-01/manifest.json (旧证据清单/baseCommit（历史基线）)
- docs/engineering/evidence/PF-ROUTE-HEALTH-01/** (完整旧证据目录)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/E2/input/PF-ROUTE-HEALTH-01.task.json (E2 唯一旧 objective/C1–C3 原文；旧原件副本)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/night-decision.md (旧 24 项计划表第 65 行 E2 目标句)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/input/BATCH-INDEX.json (旧 E2 索引/前件/拟写集（只作渊源）)
- docs/engineering/tasks/PF-STAGE-AUD-11.task.json (最近独立审计任务包格式参照)
- docs/engineering/tasks/任务书-PF-STAGE-AUD-11.md (最近独立审计任务书格式参照)
- docs/engineering/review/审查-PF-E1-CLOSEOUT-01-2026-12-23.md (E1 整项受限验收的既定范围与限制)

## Goals and non-goals

### Goal

对旧 E2 PF-ROUTE-HEALTH-01 的 replacement 做独立只读收口验收，不返修、不改代码：固定 main=1f75d7df46eeb205ebf9f723fde35129a6109195（tree 4f0faa06ad6d5433dc60badf82d4f68e5d7064cd，clean），以旧任务 JSON 原义（/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/E2/input/PF-ROUTE-HEALTH-01.task.json，SHA-256 bfda6ad6740e6e4fd08e6ae22e5f87418491f83de142a9300ffcc6001f4cefea）的 objective 与 C1–C3 为准，逐条对照当前 main 的 code/tests/evidence，独立复跑测试和只读核验，列明限制与未验证。只给本收口范围内 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED 建议；不判定 E3/E4、真实环境、旧 owner 信任根或 E1 整项。仅写本收口回执与 evidence；lead 最终采纳。

### Non-goals

- 不改实现/测试/旧交接与旧证据、不改任何旧任务或已验收记录；不在本验收包里返修代码。
- 不执行真实模型/网络/外部宿主/凭据访问，不跑 gate/push/commit；不改 main 或其它 worktree。
- 不把本项目外的生产性/安全/真实宿主/旧信任根验证纳入这次 scope，不把旧 limitation 当新通过；不自行称 E1 整项或 E3/E4 验收。

## Work items

### C1. 基线、旧定义与当前对象的只读绑定。固定 main=1f75d7df46eeb205ebf9f723fde35129a6109195、tree=4f0faa06ad6d5433dc60badf82d4f68e5d7064cd 且 clean；独立读外部旧任务 JSON /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/E2/input/PF-ROUTE-HEALTH-01.task.json（6623 B，SHA-256 bfda6ad6740e6e4fd08e6ae22e5f87418491f83de142a9300ffcc6001f4cefea）并验证摘要，作为旧 E2 objective/C1–C3 的原文；读回当前 docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01.md（status=DONE_WITH_UNVERIFIED、owner=replacement-e2-builder、verified_against=877536c… 旧 OID，不是 current main）、其 evidence/manifest.json、green/red logs 与正反例子；读 src/core/model-routing.ts 的 explainRouteHealth、src/core/routing-policy-v1.ts、src/core/models.ts、tests/route-health.test.ts、src/cli.ts 的 model explain 附近。核对旧 manifest 条目/哈希与当前是否一致，但不得把旧回执当当前通过；不得用 PF-RUN-EVIDENCE-01 或 E2 前件代替 E2。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/baseline-and-meaning.md。

- Evidence: `docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/baseline-and-meaning.md`

### C2. 旧 objective 与 C1–C3 原义逐条对照（只读）。从旧 task JSON 引用 objective 和 C1–C3，给 1×3 行 met/not met/unverified 表，每条有原文、定位、本席读回/命令、结论。至少判断：C1 — 同一冻结输入重复给相同排序/理由，负责人显式席位优先，额度读数附来源与时刻，失败影响只在授权策略内生效；C2 — 未上报不推算余额，认证/安全阻断不得换渠道，投影不自动学权重/改 models.json/扩大候选/把同后端不同壳计独立；C3 — 实际 diff 属冻结写集，回执有 C1/C2 命令/退出码/原件/未验证及可定位修复前后版本/影响回归。核旧 objective 的复用 model explain/已有权重/scorecard/feedback 语义；当前 replacement 只提供纯视图、未接 CLI/runner 这一事实要对照旧 non_goals/C1–C3 判断是限制还是缺口，不擅自添加旧任务没有的要求。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/criteria-review.md。

- Evidence: `docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/criteria-review.md`

### C3. 当前 main 的独立实跑与源码读回。审核席须自己执行 node --test tests/route-health.test.ts（起草时 5/5，须自记 exit/counts/duration/cwd）、npm run typecheck、npm run docs:check，核读 src/core/model-routing.ts 的 RouteHealthInput/RouteHealthObservation/explainRouteHealth 与 routing-policy-v1 的冻结权重/贡献承接、owner seat、未知余额/重置、认证/安全阻断、同后端归并及无副作用；阅读旧 positive/negative JSON 与 current test，确认它们不是只覆盖名称。不得改文件。审核席不要求重跑 npm run check；如自愿须按 OP-008 独占并记录真实结果/中断/权限。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/spot-checks.md。

- Evidence: `docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/spot-checks.md`

### C4. 限制、未验证与旧证据适用性。逐项读旧回执 ## 未验证（没有接入 CLI/执行路径、没有真实 provider/额度/认证/重置/调度/真实渠道替换/完整套件；不得当实际许可/权重学习/正式验收）及旧 manifest baseCommit 877536c… 的时效；区分超旧 C1–C3 与真缺口，不把旧 limitation 写成现在已通过，也不把自己新加的真实环境/前件要求当原判据门槛。核当前实现是否 has no side effects、no models change、no candidate widening。若有 C1–C3 的实质缺口才列 P1/P2 Finding 并建议返修；不得改实现。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/limitations.md。

- Evidence: `docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/limitations.md`

### C5. 只读收口结论与回执。仅当旧 C1–C3 在当前 main 全部有证据时建议 ACCEPTED_WITH_LIMITATION；否则给 CHANGES_REQUESTED（具体旧判据缺口、可定位 Finding、建议返修范围，不改代码）或 BLOCKED（缺基线/不可读/无法复核）。## Review conclusion 首行只能：ACCEPTED_WITH_LIMITATION —— <一句理由> / CHANGES_REQUESTED —— <一句理由> / BLOCKED —— <一句理由>；不得写无条件 ACCEPTED 或 ACCEPTED_WITH_UNVERIFIED。逐条 C1–C6 met/not met/unverified 与 Findings/未验证一致；回执按 output_schema 14 节齐全并含 ## 独立性记录；接受时注明仅旧 E2 C1–C3 离线功能收口，不是 E1/E3/E4、真实渠道/授权验收。最终采纳由 lead。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/verdict-and-independence.md。

- Evidence: `docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/verdict-and-independence.md`

### C6. 范围、只读和交付自检。只写 docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01-CLOSEOUT-01.md 与本证据目录；不改 src/tests/旧 PF-ROUTE-HEALTH-01 任务书/回执/证据、其它任务/评审/账本/main/worktree。只读核 worktree clean、记录前后 git status 与写入范围，不 checkout/reset/stash/commit/push/gate。写完后按 delivery（requireCommit:false,checkReturn:true,base:HEAD）在当前交付 base 实跑 check-return 并记 exit，不用旧任务 base。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/scope-and-receipt-check.md。

- Evidence: `docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/scope-and-receipt-check.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线、旧定义与当前对象的只读绑定。固定 main=1f75d7df46eeb205ebf9f723fde35129a6109195、tree=4f0faa06ad6d5433dc60badf82d4f68e5d7064cd 且 clean；独立读外部旧任务 JSON /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/E2/input/PF-ROUTE-HEALTH-01.task.json（6623 B，SHA-256 bfda6ad6740e6e4fd08e6ae22e5f87418491f83de142a9300ffcc6001f4cefea）并验证摘要，作为旧 E2 objective/C1–C3 的原文；读回当前 docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01.md（status=DONE_WITH_UNVERIFIED、owner=replacement-e2-builder、verified_against=877536c… 旧 OID，不是 current main）、其 evidence/manifest.json、green/red logs 与正反例子；读 src/core/model-routing.ts 的 explainRouteHealth、src/core/routing-policy-v1.ts、src/core/models.ts、tests/route-health.test.ts、src/cli.ts 的 model explain 附近。核对旧 manifest 条目/哈希与当前是否一致，但不得把旧回执当当前通过；不得用 PF-RUN-EVIDENCE-01 或 E2 前件代替 E2。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/baseline-and-meaning.md。 | docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/baseline-and-meaning.md |
| C2 | 旧 objective 与 C1–C3 原义逐条对照（只读）。从旧 task JSON 引用 objective 和 C1–C3，给 1×3 行 met/not met/unverified 表，每条有原文、定位、本席读回/命令、结论。至少判断：C1 — 同一冻结输入重复给相同排序/理由，负责人显式席位优先，额度读数附来源与时刻，失败影响只在授权策略内生效；C2 — 未上报不推算余额，认证/安全阻断不得换渠道，投影不自动学权重/改 models.json/扩大候选/把同后端不同壳计独立；C3 — 实际 diff 属冻结写集，回执有 C1/C2 命令/退出码/原件/未验证及可定位修复前后版本/影响回归。核旧 objective 的复用 model explain/已有权重/scorecard/feedback 语义；当前 replacement 只提供纯视图、未接 CLI/runner 这一事实要对照旧 non_goals/C1–C3 判断是限制还是缺口，不擅自添加旧任务没有的要求。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/criteria-review.md。 | docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/criteria-review.md |
| C3 | 当前 main 的独立实跑与源码读回。审核席须自己执行 node --test tests/route-health.test.ts（起草时 5/5，须自记 exit/counts/duration/cwd）、npm run typecheck、npm run docs:check，核读 src/core/model-routing.ts 的 RouteHealthInput/RouteHealthObservation/explainRouteHealth 与 routing-policy-v1 的冻结权重/贡献承接、owner seat、未知余额/重置、认证/安全阻断、同后端归并及无副作用；阅读旧 positive/negative JSON 与 current test，确认它们不是只覆盖名称。不得改文件。审核席不要求重跑 npm run check；如自愿须按 OP-008 独占并记录真实结果/中断/权限。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/spot-checks.md。 | docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/spot-checks.md |
| C4 | 限制、未验证与旧证据适用性。逐项读旧回执 ## 未验证（没有接入 CLI/执行路径、没有真实 provider/额度/认证/重置/调度/真实渠道替换/完整套件；不得当实际许可/权重学习/正式验收）及旧 manifest baseCommit 877536c… 的时效；区分超旧 C1–C3 与真缺口，不把旧 limitation 写成现在已通过，也不把自己新加的真实环境/前件要求当原判据门槛。核当前实现是否 has no side effects、no models change、no candidate widening。若有 C1–C3 的实质缺口才列 P1/P2 Finding 并建议返修；不得改实现。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/limitations.md。 | docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/limitations.md |
| C5 | 只读收口结论与回执。仅当旧 C1–C3 在当前 main 全部有证据时建议 ACCEPTED_WITH_LIMITATION；否则给 CHANGES_REQUESTED（具体旧判据缺口、可定位 Finding、建议返修范围，不改代码）或 BLOCKED（缺基线/不可读/无法复核）。## Review conclusion 首行只能：ACCEPTED_WITH_LIMITATION —— <一句理由> / CHANGES_REQUESTED —— <一句理由> / BLOCKED —— <一句理由>；不得写无条件 ACCEPTED 或 ACCEPTED_WITH_UNVERIFIED。逐条 C1–C6 met/not met/unverified 与 Findings/未验证一致；回执按 output_schema 14 节齐全并含 ## 独立性记录；接受时注明仅旧 E2 C1–C3 离线功能收口，不是 E1/E3/E4、真实渠道/授权验收。最终采纳由 lead。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/verdict-and-independence.md。 | docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/verdict-and-independence.md |
| C6 | 范围、只读和交付自检。只写 docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01-CLOSEOUT-01.md 与本证据目录；不改 src/tests/旧 PF-ROUTE-HEALTH-01 任务书/回执/证据、其它任务/评审/账本/main/worktree。只读核 worktree clean、记录前后 git status 与写入范围，不 checkout/reset/stash/commit/push/gate。写完后按 delivery（requireCommit:false,checkReturn:true,base:HEAD）在当前交付 base 实跑 check-return 并记 exit，不用旧任务 base。证据 docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/scope-and-receipt-check.md。 | docs/engineering/evidence/PF-ROUTE-HEALTH-01-CLOSEOUT-01/scope-and-receipt-check.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审 PF-ROUTE-HEALTH-01 replacement；仅写本审计 evidence/** 与交付回执，不改源码/测试/旧证据/main。
- Transactions and side effects: 只新增本回执/证据；读源码、旧 JSON/测试/manifest；不调真实 provider，不写 models，不 commit/push/gate。
- Idempotency and concurrency: 无业务写入；同一冻结输入重复投影结果一致；摘要当前重算，不依赖旧 green 自报。
- Rejection paths: 旧定义不可读、基线不一致或材料缺失则 BLOCKED；旧 C1–C3 有 gap 则 CHANGES_REQUESTED + Findings，不能改代码。
- Red lines: 旧 DONE_WITH_UNVERIFIED 不是本轮通过；不把旧 limitation 抹掉；不把纯视图说成真实模型/渠道许可，结论只三选一，不动 allowed 外路径。

## Experience

### Search record

2026-12-23 本仓 cwd 只读检索 experience：node src/cli.ts lesson suggest --include-kit --role=auditor --tag=审计/证据/交付/复核/门禁/失败/验收, --limit=5 --json，exit0；operator.state=ok，project 返回 L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。仅取通用约束；未命中本两件旧定义的专门经验。

### OP-006 (hit: operator; tag 证据/交付)

- Rule: 文档影响声明与回执、实际变更文件交叉核对。
- Why: 用于对本独立收口回执的变更文件、证据路径和只读范围做自检。
- Evidence: operator ledger OP-006；2026-12-23 lesson suggest --include-kit --role=auditor --tag=证据

## Document impact

- Note: 只新增本独立收口审阅的回执与证据；不改实现、测试、旧任务/书/回执/证据、产品或设计文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写本任务 allowed_paths；对旧任务、主仓源码/测试、旧证据和其它任务/账本/评审都只读。
- [ ] 必须以当前 main 上自己执行的命令和读回为据，不能只抄旧回执；退出码不得被管道吞。
- [ ] 旧 task JSON 只是旧原义，不是本轮可改文件；不得把旧 manifest 当当前原文 hash 的证明。
- [ ] 结论只能用 allowed verdict vocabulary；不编造缺失、不把 limitation 抹成 met。
- [ ] 不 checkout/reset/stash/commit/push/gate；如遇 baseline/对象缺失或不可读，记 BLOCKED 或报告 lead。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: node src/cli.ts task validate --task=docs/engineering/tasks/PF-ROUTE-HEALTH-01-CLOSEOUT-01.task.json --json；npm run typecheck；npm run docs:check；git status clean；check-return。
- Unit/integration: node --test tests/route-health.test.ts（起草时 5/5；以本席实跑为准）；逐条核旧 E2 C1–C3 和负例证据。
- Negative cases: 未知/缺失不得当0或推断；非法输入 exit2；不改 models.json/不扩候选；未验证：真实 provider/额度/重置/调度/完整套件。全量未要求重跑。
- Unverified: 见对应任务包的未验证/限制；本片无真实模型、网络、宿主或真实 owner 批准。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: medium
- Basis: 审计现有 PF-ROUTE-HEALTH-01 replacement，不写代码；至少实跑 5 个 route-health 测试、typecheck/docs:check，读旧原义/证据/当前源码，出收口回执。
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
- question: 是否审签本独立收口任务（仅旧 C1–C3、只读、不改代码）并派 auditor？
- options: （A）按本草案审签并派工；（B）要求修订后再审。
- recommendation: A：范围小、当前 main 可复核；最终是否接受由 auditor 报告/lead 采纳，不由草案预设。
- consequence: 审签后才可 setup/派工；不改变任何实现。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01-CLOSEOUT-01.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations

