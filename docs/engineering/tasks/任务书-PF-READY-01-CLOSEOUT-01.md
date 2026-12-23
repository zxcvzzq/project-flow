---
title: "C4 PF-READY-01 独立收口验收：可解释的只读就绪查询"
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
  output_ref: astra-01/PF-READY-01-CLOSEOUT-01/v1
  content_sha256: e45f5608402e2386f280605b024ce14636e24af064b1f86e8616ad1aa740bbd4
---

# Task book · PF-READY-01-CLOSEOUT-01 C4 PF-READY-01 独立收口验收：可解释的只读就绪查询

> 本审阅只针对旧任务原义与现有 replacement，不是返修任务；不改源码/旧证据。结论仅供 lead，非 gate。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 1f75d7df46eeb205ebf9f723fde35129a6109195
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-READY-01-CLOSEOUT-01.md, docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/**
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
- docs/engineering/tasks/交付-PF-READY-01.md (被审 replacement 回执（DONE_WITH_UNVERIFIED）)
- docs/engineering/evidence/PF-READY-01/contract.md (被审 replacement 公开快照合同)
- docs/engineering/evidence/PF-READY-01/positive.md (C1/C2 正例原文)
- docs/engineering/evidence/PF-READY-01/negative.md (C1/C2 反例原文)
- docs/engineering/evidence/PF-READY-01/manifest.json (旧证据清单/baseCommit（历史基线，不是当前 main）)
- docs/engineering/evidence/PF-READY-01/** (完整旧证据目录，含 raw logs)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/C4/input/PF-READY-01.task.json (C4 唯一旧 objective/C1–C3 原文；旧原件副本)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/night-decision.md (旧 24 项计划表第 70 行 C4 目标句)
- /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/input/BATCH-INDEX.json (旧 C4 索引/前件/拟写集（只作渊源）)
- docs/engineering/tasks/PF-STAGE-AUD-11.task.json (最近独立审计任务包格式参照)
- docs/engineering/tasks/任务书-PF-STAGE-AUD-11.md (最近独立审计任务书格式参照)
- docs/engineering/review/审查-PF-E1-CLOSEOUT-01-2026-12-23.md (E1 整项受限验收的既定范围与限制)

## Goals and non-goals

### Goal

对旧 C4 PF-READY-01 的 replacement 做独立只读收口验收，不返修、不改代码：固定 main=1f75d7df46eeb205ebf9f723fde35129a6109195（tree 4f0faa06ad6d5433dc60badf82d4f68e5d7064cd，clean），以旧任务 JSON 原义（/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/C4/input/PF-READY-01.task.json，SHA-256 9ca6ff2f1039ebae07b5cdeb5e4328e85ad15cfb4449632055d168e6f480307d）的 objective 与 C1–C3 为准，逐条对照当前 main 的 code/tests/evidence，独立复跑测试和只读核验，列明限制与未验证。只给本收口范围内 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED 建议；不判定 E3/E4、真实环境、旧 owner 信任根或 E1 整项。仅写本收口回执与 evidence；lead 最终采纳。

### Non-goals

- 不改实现/测试/旧交接与旧证据、不改任何旧任务或已验收记录；不在本验收包里返修代码。
- 不执行真实模型/网络/外部宿主/凭据访问，不跑 gate/push/commit；不改 main 或其它 worktree。
- 不把本项目外的生产性/安全/真实宿主/旧信任根验证纳入这次 scope，不把旧 limitation 当新通过；不自行称 E1 整项或 E3/E4 验收。

## Work items

### C1. 基线、旧定义与当前对象的只读绑定。固定 main=1f75d7df46eeb205ebf9f723fde35129a6109195、tree=4f0faa06ad6d5433dc60badf82d4f68e5d7064cd 且 clean；独立读外部旧任务 JSON /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/C4/input/PF-READY-01.task.json（6496 B，SHA-256 9ca6ff2f1039ebae07b5cdeb5e4328e85ad15cfb4449632055d168e6f480307d）并验证摘要，声明它才是旧 C4 objective/C1–C3 的原文（不是前件、不是后来的名称）。读回当前 docs/engineering/tasks/交付-PF-READY-01.md：frontmatter status=DONE_WITH_UNVERIFIED、owner=replacement-c4-builder、verified_against=10e10c…（旧历史 OID，不是当前 main）；旧 evidence manifest 的 baseCommit/条目只是历史证据：须核对其列文件在当前 main 是否仍同字节（注意 src/cli.ts 已被后来工作改动，不得拿旧 manifest 证明当前），并读当前 src/core/ready.ts、src/commands/ready.ts、tests/ready.test.ts、src/cli.ts 的 ready 入口。任何无法证明的链路记 limitation/Findings；不把旧回执状态当审席通过。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/baseline-and-meaning.md。

- Evidence: `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/baseline-and-meaning.md`

### C2. 旧 objective 与 C1–C3 原义逐条对照（只读）。必须从旧 task JSON 的原文引用三个 C 判据及 objective，给 1×3 行 met/not met/unverified 表（位置/原文、证据、本席读回或命令、结论），不得拿 replacement 回执代替。至少判断：C1 — A/B 独立、B 在 A 待审可派、A 当前版本确被接受后 C 即就绪且不等 B、等待带观测时刻和依据；C2 — 旧版本接受、环、缺依赖、port/database/critical-section 冲突分别解释，无时间写 null，查询不加锁/不开进程/不通知/不改文件；C3 — 实际 diff 属冻结写集，回执有命令/退出码/原件/未验证和可定位修复前后版本与影响面回归。旧 task 的 release_criteria/旧前件只要没有成为 C1–C3 功能断言，不另增门槛；对“当前 main 上不可重现的旧 diff/旧基线”如实标注限制不作为伪造通过。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/criteria-review.md。

- Evidence: `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/criteria-review.md`

### C3. 当前 main 的独立实跑与源码读回。审核席须自己执行 node --test tests/ready.test.ts（起草时 11/11，须重记 exit/tests/pass/fail/cancelled/skipped/todo/duration/cwd）、npm run typecheck、npm run docs:check 并读关键输出；读 src/core/ready.ts 的三态/原因/等待时间/资源冲突/去重比较与 src/commands/ready.ts 的显式快照解析、无落盘/无进程; 用临时 fixture 或测试证实查询不改输入/文件。核旧 positive/negative/contract 与当前测试是否真的覆盖旧 C1–C3，不能只数 test 名或照抄旧 green。审核席不要求重跑 npm run check；若自愿须按 OP-008 独占并记真实 exit/中断/权限。不得改任何源码/测试/旧证据。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/spot-checks.md。

- Evidence: `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/spot-checks.md`

### C4. 限制、未验证与旧证据适用性。逐项读旧回执 ## 未验证（未独审、未真实派发/环境准入/原生 TCP/生产/混合版本/真实来源权威、全量回归未跑等）和旧 manifest 的 baseCommit 与 current main 的差异；区分（a）本来就超出旧 C1–C3 的实现诉求、（b）本收口在当前 main 新发现/仍未验证的事实。不得把旧限制当本轮通过，也不得把与 C1–C3 无关的旧前件/生产环境要求新增为当前验收硬门槛。确认当前实现是否仅提供离线 advisory 投影、不执行/不授权，与旧 non_goals 是否一致；如有未覆盖的 C1–C3 行为写成 P1/P2 Finding，不得越权返修。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/limitations.md。

- Evidence: `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/limitations.md`

### C5. 只读收口结论与回执。只有在旧 C1–C3 全部有当前 main 证据支持且主要限制只是旧范围外时才能建议 ACCEPTED_WITH_LIMITATION；有具体旧判据缺口给 CHANGES_REQUESTED 并写可定位 Finding 和建议返修范围；缺基线/不可读/无法复核给 BLOCKED。## Review conclusion 首行严格三选一：ACCEPTED_WITH_LIMITATION —— <一句理由> / CHANGES_REQUESTED —— <一句理由> / BLOCKED —— <一句理由>，不得写无条件 ACCEPTED 或 ACCEPTED_WITH_UNVERIFIED。逐条 C1–C6 的 met/not met/unverified 与 Findings/未验证一致；结论只供 lead，非本人 gate。回执必须按 output_schema 14 节顺序完整，并含 ## 独立性记录（写入范围、前后 git status、可证/不能证的独立性）。若已建议接受，须写清：仅旧 C4 C1–C3 的离线功能收口，不是 E1/E3/E4 或真实宿主/真实授权验收。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/verdict-and-independence.md。

- Evidence: `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/verdict-and-independence.md`

### C6. 范围、只读和交付自检。仅写 docs/engineering/tasks/交付-PF-READY-01-CLOSEOUT-01.md 与 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/**；不改 src、tests、旧 PF-READY-01 任务/回执/证据、其它任务/评审/账本、main 或 worktree。用只读命令核 worktree clean，并记录审阅前后 git status/允许域写入；不 checkout/reset/stash/commit/push/gate。任务自身写完后按 delivery（requireCommit:false,checkReturn:true,base:HEAD）在当前交付 base 跑 check-return 并记 exit，不用旧任务 base 代替；不得把本审计回执写成 lead 已采纳。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/scope-and-receipt-check.md。

- Evidence: `docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/scope-and-receipt-check.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线、旧定义与当前对象的只读绑定。固定 main=1f75d7df46eeb205ebf9f723fde35129a6109195、tree=4f0faa06ad6d5433dc60badf82d4f68e5d7064cd 且 clean；独立读外部旧任务 JSON /Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/C4/input/PF-READY-01.task.json（6496 B，SHA-256 9ca6ff2f1039ebae07b5cdeb5e4328e85ad15cfb4449632055d168e6f480307d）并验证摘要，声明它才是旧 C4 objective/C1–C3 的原文（不是前件、不是后来的名称）。读回当前 docs/engineering/tasks/交付-PF-READY-01.md：frontmatter status=DONE_WITH_UNVERIFIED、owner=replacement-c4-builder、verified_against=10e10c…（旧历史 OID，不是当前 main）；旧 evidence manifest 的 baseCommit/条目只是历史证据：须核对其列文件在当前 main 是否仍同字节（注意 src/cli.ts 已被后来工作改动，不得拿旧 manifest 证明当前），并读当前 src/core/ready.ts、src/commands/ready.ts、tests/ready.test.ts、src/cli.ts 的 ready 入口。任何无法证明的链路记 limitation/Findings；不把旧回执状态当审席通过。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/baseline-and-meaning.md。 | docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/baseline-and-meaning.md |
| C2 | 旧 objective 与 C1–C3 原义逐条对照（只读）。必须从旧 task JSON 的原文引用三个 C 判据及 objective，给 1×3 行 met/not met/unverified 表（位置/原文、证据、本席读回或命令、结论），不得拿 replacement 回执代替。至少判断：C1 — A/B 独立、B 在 A 待审可派、A 当前版本确被接受后 C 即就绪且不等 B、等待带观测时刻和依据；C2 — 旧版本接受、环、缺依赖、port/database/critical-section 冲突分别解释，无时间写 null，查询不加锁/不开进程/不通知/不改文件；C3 — 实际 diff 属冻结写集，回执有命令/退出码/原件/未验证和可定位修复前后版本与影响面回归。旧 task 的 release_criteria/旧前件只要没有成为 C1–C3 功能断言，不另增门槛；对“当前 main 上不可重现的旧 diff/旧基线”如实标注限制不作为伪造通过。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/criteria-review.md。 | docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/criteria-review.md |
| C3 | 当前 main 的独立实跑与源码读回。审核席须自己执行 node --test tests/ready.test.ts（起草时 11/11，须重记 exit/tests/pass/fail/cancelled/skipped/todo/duration/cwd）、npm run typecheck、npm run docs:check 并读关键输出；读 src/core/ready.ts 的三态/原因/等待时间/资源冲突/去重比较与 src/commands/ready.ts 的显式快照解析、无落盘/无进程; 用临时 fixture 或测试证实查询不改输入/文件。核旧 positive/negative/contract 与当前测试是否真的覆盖旧 C1–C3，不能只数 test 名或照抄旧 green。审核席不要求重跑 npm run check；若自愿须按 OP-008 独占并记真实 exit/中断/权限。不得改任何源码/测试/旧证据。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/spot-checks.md。 | docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/spot-checks.md |
| C4 | 限制、未验证与旧证据适用性。逐项读旧回执 ## 未验证（未独审、未真实派发/环境准入/原生 TCP/生产/混合版本/真实来源权威、全量回归未跑等）和旧 manifest 的 baseCommit 与 current main 的差异；区分（a）本来就超出旧 C1–C3 的实现诉求、（b）本收口在当前 main 新发现/仍未验证的事实。不得把旧限制当本轮通过，也不得把与 C1–C3 无关的旧前件/生产环境要求新增为当前验收硬门槛。确认当前实现是否仅提供离线 advisory 投影、不执行/不授权，与旧 non_goals 是否一致；如有未覆盖的 C1–C3 行为写成 P1/P2 Finding，不得越权返修。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/limitations.md。 | docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/limitations.md |
| C5 | 只读收口结论与回执。只有在旧 C1–C3 全部有当前 main 证据支持且主要限制只是旧范围外时才能建议 ACCEPTED_WITH_LIMITATION；有具体旧判据缺口给 CHANGES_REQUESTED 并写可定位 Finding 和建议返修范围；缺基线/不可读/无法复核给 BLOCKED。## Review conclusion 首行严格三选一：ACCEPTED_WITH_LIMITATION —— <一句理由> / CHANGES_REQUESTED —— <一句理由> / BLOCKED —— <一句理由>，不得写无条件 ACCEPTED 或 ACCEPTED_WITH_UNVERIFIED。逐条 C1–C6 的 met/not met/unverified 与 Findings/未验证一致；结论只供 lead，非本人 gate。回执必须按 output_schema 14 节顺序完整，并含 ## 独立性记录（写入范围、前后 git status、可证/不能证的独立性）。若已建议接受，须写清：仅旧 C4 C1–C3 的离线功能收口，不是 E1/E3/E4 或真实宿主/真实授权验收。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/verdict-and-independence.md。 | docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/verdict-and-independence.md |
| C6 | 范围、只读和交付自检。仅写 docs/engineering/tasks/交付-PF-READY-01-CLOSEOUT-01.md 与 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/**；不改 src、tests、旧 PF-READY-01 任务/回执/证据、其它任务/评审/账本、main 或 worktree。用只读命令核 worktree clean，并记录审阅前后 git status/允许域写入；不 checkout/reset/stash/commit/push/gate。任务自身写完后按 delivery（requireCommit:false,checkReturn:true,base:HEAD）在当前交付 base 跑 check-return 并记 exit，不用旧任务 base 代替；不得把本审计回执写成 lead 已采纳。证据 docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/scope-and-receipt-check.md。 | docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/scope-and-receipt-check.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审 PF-READY-01 replacement；仅写本审计 evidence/** 与交付回执，不改源码/测试/旧任务/旧证据/main。
- Transactions and side effects: 只新增本回执/证据；读旧 JSON、源码、测试与 manifest；不执行真实派发、不启动进程、不 commit/push/gate。
- Idempotency and concurrency: 无业务写入；重复读同一文件须同结果；摘要当前重算，不缓存旧 manifest 结论。
- Rejection paths: 旧定义不可读、基线不一致或材料缺失则 BLOCKED；若有 C1–C3 缺口写 CHANGES_REQUESTED + Findings，不改实现。
- Red lines: 旧回执 DONE_WITH_UNVERIFIED 不是本轮通过；旧 limitation 不抹掉；结论只三选一，只有 allowed 写集，不 commit/push/gate。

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

- Static checks: node src/cli.ts task validate --task=docs/engineering/tasks/PF-READY-01-CLOSEOUT-01.task.json --json；npm run typecheck；npm run docs:check；git status clean；check-return。
- Unit/integration: node --test tests/ready.test.ts（起草时 11/11；以本席实跑为准）；核对 old criteria C1–C3 逐条证据与旧 manifest。
- Negative cases: 缺材料/坏输入按约定 exit2；ready 读取不改快照；无时间写 null；不把旧 receipt 自报当验证。未验证：真实派发/环境/生产/混版/真实来源权威，全量未要求重跑。
- Unverified: 见对应任务包的未验证/限制；本片无真实模型、网络、宿主或真实 owner 批准。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: medium
- Basis: 审计现有 PF-READY-01 replacement，不写代码；至少实跑 11 个 ready 测试、typecheck/docs:check，读旧原义/证据/当前源码，出 3–6 page 收口回执。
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

- Receipt: docs/engineering/tasks/交付-PF-READY-01-CLOSEOUT-01.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
