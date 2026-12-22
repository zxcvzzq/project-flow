---
title: "PF-STAGE-AUD-10 · PF-RUN-BUDGET-02 E1-C managed 预算闸独立交付审计"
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
verified_against: 735161787ad170bc553649532a9416cc30f68cb3
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-10/v1
  content_sha256: 8187d4a4c3b3920e5515c921ea0f363bc7d744f58725ebf3b8d94e126dcbc647
---

# PF-STAGE-AUD-10 · PF-RUN-BUDGET-02 E1-C managed 预算闸独立交付审计

**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本次审计执行、复核或 gate。本包只审 `PF-RUN-BUDGET-02`（E1-C managed 预算闸离线片）一个包，不重做或修改它，也不代表 E1 全项收口、真实模型/网络/官方账单或 B4 已收口。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 735161787ad170bc553649532a9416cc30f68cb3
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-STAGE-AUD-10.md, docs/engineering/evidence/PF-STAGE-AUD-10/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-STAGE-AUD-01/**, docs/engineering/evidence/PF-STAGE-AUD-02/**, docs/engineering/evidence/PF-AUTHOR-ROLE-02/**, docs/engineering/evidence/PF-EXEC-BRIEF-01/**, docs/engineering/evidence/PF-RECEIPT-HELPER-01/**, docs/engineering/evidence/PF-TOKEN-02/**, docs/engineering/evidence/PF-BUDGET-GATE-01/**, docs/engineering/evidence/PF-RUN-EVIDENCE-01/**, docs/engineering/evidence/PF-RUN-CONTINUE-01/**, docs/engineering/tasks/PF-AUTHOR-ROLE-02.task.json, docs/engineering/tasks/任务书-PF-AUTHOR-ROLE-02.md, docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md, docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json, docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md, docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md, docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json, docs/engineering/tasks/任务书-PF-RECEIPT-HELPER-01.md, docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md, docs/engineering/tasks/PF-TOKEN-02.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02.md, docs/engineering/tasks/交付-PF-TOKEN-02.md, docs/engineering/tasks/PF-BUDGET-GATE-01.task.json, docs/engineering/tasks/任务书-PF-BUDGET-GATE-01.md, docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md, docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-01.md, docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md, docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-01.md, docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md, docs/engineering/tasks/PF-STAGE-AUD-01.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-01.md, docs/engineering/tasks/交付-PF-STAGE-AUD-01.md, docs/engineering/tasks/PF-STAGE-AUD-03.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-03.md, gate.json, package.json, package-lock.json, models.json, models.example.json, .flow.json, .scratch/**, docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**, docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json, docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md, docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md, docs/engineering/tasks/PF-STAGE-AUD-02.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-02.md, docs/engineering/tasks/交付-PF-STAGE-AUD-02.md, docs/engineering/tasks/PF-STAGE-AUD-04.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-04.md, docs/engineering/evidence/PF-STAGE-AUD-03/**, docs/engineering/evidence/PF-STAGE-AUD-04/**, docs/engineering/evidence/PF-RUN-BUDGET-01/**, docs/engineering/tasks/PF-RUN-BUDGET-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md, docs/engineering/tasks/PF-STAGE-AUD-05.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-05.md, docs/engineering/evidence/PF-STAGE-AUD-05/**, docs/engineering/tasks/交付-PF-STAGE-AUD-05.md, docs/engineering/evidence/PF-RUN-EVIDENCE-02/**, docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json, docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md, docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md, docs/engineering/tasks/PF-STAGE-AUD-06.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-06.md, docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md, docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md, docs/engineering/evidence/PF-RUN-CONTINUE-02/**, docs/engineering/tasks/PF-STAGE-AUD-07.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-07.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/**, docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-HARNESS-01.md, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md, docs/engineering/evidence/PF-STAGE-AUD-07/**, docs/engineering/tasks/交付-PF-STAGE-AUD-07.md, docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**, docs/engineering/evidence/PF-STAGE-AUD-08/**, docs/engineering/tasks/PF-STAGE-AUD-08.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-08.md, docs/engineering/tasks/交付-PF-STAGE-AUD-08.md, docs/engineering/evidence/PF-STAGE-AUD-09/**, docs/engineering/tasks/PF-STAGE-AUD-09.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-09.md, docs/engineering/tasks/交付-PF-STAGE-AUD-09.md, docs/engineering/evidence/PF-RUN-BUDGET-02/**, docs/engineering/tasks/PF-RUN-BUDGET-02.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md
- Risk: L3

### Required reading

- skills/project-flow-auditor/SKILL.md (auditor 只读职责、三选一结论与回执必需节)
- AGENTS.md (仓库角色、路径、交付、经验与硬规则)
- docs/engineering/plans/next-phase-20261222/PLAN.md (下一阶段计划中 E1 剩余片的位置)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness.md (E1 剩余缺口与 E1-C managed 预算片的背景)
- docs/engineering/plans/PF-ROUTING-02B0/contract.md (E1 合同/验收边界与预算闸定位)
- docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md (已验收 B1 的审计/验收结论（只读前置）)
- docs/engineering/tasks/PF-RUN-BUDGET-01.task.json (已验收 B1 任务包（只读前置）)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md (已验收 B1 任务书（只读前置）)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md (已验收 B1 回执（只读前置）)
- docs/engineering/evidence/PF-RUN-BUDGET-01/** (已验收 B1 证据与日志：原前台预算语义)
- docs/engineering/tasks/PF-RUN-BUDGET-02.task.json (被审任务包；C1–C6 与 allowed_paths 唯一机器判据)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md (被审任务书与 authoring 绑定)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md (被审 final 回执；status=DONE_WITH_UNVERIFIED、verified_against=I)
- docs/engineering/evidence/PF-RUN-BUDGET-02/C1.md (被审 C1 证据：选项、输入错误、legacy 兼容)
- docs/engineering/evidence/PF-RUN-BUDGET-02/C2.md (被审 C2 证据：冻结计划与四 launch 预占)
- docs/engineering/evidence/PF-RUN-BUDGET-02/C3.md (被审 C3 证据：结束/取消/takeover 结算与诚实 usage)
- docs/engineering/evidence/PF-RUN-BUDGET-02/C4.md (被审 C4 证据：不变量、拒绝与恢复边界)
- docs/engineering/evidence/PF-RUN-BUDGET-02/C5.md (被审 C5 证据：24 新测试、74 定向、全量自检与红绿)
- docs/engineering/evidence/PF-RUN-BUDGET-02/C6.md (被审 C6 证据：范围、交付门与未验证)
- docs/engineering/evidence/PF-RUN-BUDGET-02/red-before-green.log (被审红→绿日志（24 test/2 pass/22 fail→24/24）)
- docs/engineering/evidence/PF-RUN-BUDGET-02/targeted-tests.log (被审三文件定向测试日志（74/74）)
- docs/engineering/evidence/PF-RUN-BUDGET-02/full-check.log (被审全量 2380/2380 日志（外部环境中断后独占重跑自报）)
- docs/engineering/evidence/PF-RUN-BUDGET-02/typecheck.log (被审 typecheck 日志)
- docs/engineering/evidence/PF-RUN-BUDGET-02/docs-check.log (被审 docs:check 日志)
- docs/engineering/evidence/PF-RUN-BUDGET-02/task-validate.log (被审 task validate 输出)
- docs/engineering/evidence/PF-RUN-BUDGET-02/help.log (被审 help/usage 输出)
- docs/engineering/evidence/PF-RUN-BUDGET-02/scope-check.log (被审 S 范围检查日志)
- src/core/run-budget.ts (被审：ManagedRunBudgetBinding 与 runBudgetRequestId 冻结格式)
- src/commands/run-budget.ts (被审：resolve/runBudgetReserve/settle/managed summary 接线 helper)
- src/commands/managed-job.ts (被审：managed 生命周期预算接线与 plan 持久化)
- src/cli.ts (被审：run/job 选项、互斥、help；recovery 错误输出)
- tests/managed-job-budget.test.ts (被审：24 个新离线 managed 预算用例)
- tests/run-budget.test.ts (被审：旧 managed 互斥改为正向/兼容断言)
- tests/managed-job-cli.test.ts (既有 managed CLI 测试（必须未改且通过）)
- src/core/budget-gate.ts (已验收依赖：reserve/settle 语义；必须未改)
- src/core/managed-job.ts (managed reducer/known event；必须未改)
- src/commands/run.ts (前台 run 预算接线；必须未改)
- src/commands/job-supervisor.ts (job supervisor；必须未改)
- src/core/authoring-source-evidence.ts (canonicalAuthoringTaskBookDigest 的定义)
- src/core/task-package.ts (task validate 与 authoring 解析校验依据)
- src/commands/check-return.ts (check-return 的只读依据)
- src/tools/receipt-helper.ts (receipt-helper 的只读依据)
- docs/engineering/tasks/PF-STAGE-AUD-09.task.json (上一独立审计任务格式参照)
- docs/engineering/tasks/任务书-PF-STAGE-AUD-09.md (上一独立审计任务书格式参照)
- docs/engineering/tasks/交付-PF-STAGE-AUD-09.md (上一独立审计回执格式参照)
- docs/engineering/evidence/PF-STAGE-AUD-09/** (上一独立审计证据结构参照)

## Goals and non-goals

### Goal

对 E1-C managed 预算闸单包 PF-RUN-BUDGET-02 做独立只读交付审计：固定 S9=735161787ad170bc553649532a9416cc30f68cb3（tree=017e52fbfc8b3c0eda568f11c1cfdc665d7b7582）与唯一子提交 final D=695edb7ad6a2c87bb5071fa62169a48adf57a406（tree=bc5f48abc62ed3fd6e3f1ca721aaf4089c8a5a32），核 commit 链/clean/回执实值、task/book canonical 与字节、21 路径 allowed/forbidden；实跑 final check-return 与定向离线测试/typecheck/docs:check；逐条抽验被审 C1–C6，重点核四处 launch 的 reserve、结束/取消/takeover 的结算、无 usage 一律按 perRequestCap 最坏 incomplete、只在显式 recover/cancel/stop --drain 结算、无 supervisor/轮询、不改 core managed reducer；给单包三选一结论与 Findings，标明外部硬杀、exceeded 注入、锁竞争等未验证。只审这一包；不把离线本地片写成真实模型/网络/官方账单、完整 E1 或 B4 已收口。仅写本审计回执/证据，不改被审内容。

### Non-goals

- 不修改任何被审内容（PF-RUN-BUDGET-02 的 task/book、回执、证据/日志、源码/测试）和 main；不修缺陷、不改判据、不补证据、不改写被审结论。
- 不重做 E1-C 实现；不启动真实模型、网络、真实 managed executor、凭据或预算批准；只按已交付的离线假 executor/临时账本复核；不运行 flow gate / auto run / flow run / flow push，不 commit、不 push、不触碰真实远端、不新增依赖。
- 不把全量 npm run check 重跑作为必做；只按 C5 复核 builder 自报、已提交日志与中断记录；若自愿重跑须独占（OP-008）并原样记成功/失败/中断/权限原因，不得并发。
- 不写 docs/engineering/experience/GEN-*.md、不写经验账本或其它台账，不晋升经验；只写本审计的回执与证据。
- 本审计只审 PF-RUN-BUDGET-02（E1-C managed 预算闸离线片）单包；不认证完整 E1 已收口，不重审 B1/B2/B3 或 D2/B4；不把本地保守预算说成真实费用、真实用量、官方账单或 provider/served-model/外部宿主验证，也不把 fake executor 自测当真实 managed 执行。
- 不把未找到、不可读、不可复算或未执行写成已排除/已独立核对/已通过；不得把 builder 的日志写成审计席重跑，也不得把 builder 的 PASS 当审席结论。

## Work items

### C1. 固定水位、提交链与字节绑定。只用只读 git/Node 命令独立复核：S9=735161787ad170bc553649532a9416cc30f68cb3 是 main 且 tree=017e52fbfc8b3c0eda568f11c1cfdc665d7b7582；git log --reverse --format='%H %P %s' S9..D 应恰为 S9→I=33c03b34e08f0e08132104f1371d6a1d1b21b284（tree=0dab88bb11e68cb6a7e6c8f90641777bb22293f5）→D=695edb7ad6a2c87bb5071fa62169a48adf57a406（tree=bc5f48abc62ed3fd6e3f1ca721aaf4089c8a5a32），父链逐项一致、S9 是祖先；final worktree `/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-02`（branch pf-run-budget-02）HEAD=D 且 git status --porcelain -uall 为空，main 在 S9 且 clean，D 未并入 main。读回 final 回执 verified_against 实值必须为 I=33c03b34e08f0e08132104f1371d6a1d1b21b284（不是 final D）。区分 H：被审 task JSON 的 repo.head=911c0561d273f643ebf07b39abd2698b76a18ed1、repo.tree=eaa87b01d7ef6d2c0789842539f405cdf3d4ec53，是作者观察，不是 S9，不得拿 H 代替 S9 做 diff/check-return。对 PF-RUN-BUDGET-02.task.json 和任务书在 S9 与 D 字节分别求 SHA-256 并确认相同：task=84038239480a76d78a55128d0cce2b579bb5f6abbc642393d3e24dbc015728fa（24,675 B），book=f6b6813f44ba1ce3108f776db90e5be916b16013f818f8d06a58a443dd073cf7（27,865 B）；须自行读回重算。用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 8b5d4c3433a2d23e54e056766f1b6b21d322ee68acdf0bd07860a91a43882513，须自算），确认 seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-02/v1、无 waiver。对 D 的 21 路径（至少 task/book、回执、C1–C6 证据、6 源码/测试）用 git show D:<path> 与 worktree 读回记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-10/chain-integrity.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-10/chain-integrity.md`

### C2. 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 git -c core.quotePath=false diff --name-status --no-renames S9..HEAD、--stat 与 git diff --check S9：实际应恰 21 路径且仅由 allowed 覆盖——修改 src/core/run-budget.ts、src/commands/run-budget.ts、src/commands/managed-job.ts、src/cli.ts、tests/run-budget.test.ts；新增 tests/managed-job-budget.test.ts、docs/engineering/evidence/PF-RUN-BUDGET-02/C1.md–C6.md 六份与 docs-check.log、full-check.log、help.log、red-before-green.log、scope-check.log、targeted-tests.log、task-validate.log、typecheck.log 八份日志、以及 docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md；16 A+5 M，起草时 --stat 为 21 files changed, 4766 insertions(+), 55 deletions(-)，须自行读回。该 task JSON 的 allowed_paths（8 条，含 docs evidence glob 与回执）覆盖全部 21 路径；逐路径对照 forbidden 与 doc_impact，不得未声明/少报/多报或禁止改动；无异常模式/二进制/符号链接/重命名，无新依赖，未改 package*.json、配置或脚本。特别核未改 src/core/budget-gate.ts、src/core/managed-job.ts、src/commands/run.ts、src/commands/job-supervisor.ts、已验收 B1/run-evidence/run-continue 代码、tests/managed-job-cli.test.ts 与其它旧测试、task/book、预登记/证据/回执、其它任务/证据/账本、skills、docs/kit；也未改 docs/DESIGN.md 或 AGENTS.md。核对 doc_impact 的 note 与实际 diff/回执一致（不把 help 更新误报为文档）。执行 git diff --check S9 与 node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --json，记录 exit、errors/warnings；读回 worktree clean。审核席自己的写集仅 docs/engineering/tasks/交付-PF-STAGE-AUD-10.md 与 docs/engineering/evidence/PF-STAGE-AUD-10/**；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-10/scope-and-boundaries.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-10/scope-and-boundaries.md`

### C3. 被审回执形式与 check-return。在 final worktree cwd 独立执行 node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md --repo . --base=735161787ad170bc553649532a9416cc30f68cb3 --json，保留原始 exit 与完整 JSON 摘要；起草时 exit 0、ok:true、summary.errors=0、summary.warnings=0、findings=[]，须实际重跑，不能照抄。任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 实值应为 status=DONE_WITH_UNVERIFIED、owner=builder、last_verified=2026-12-23、verified_against=33c03b34e08f0e08132104f1371d6a1d1b21b284（I），不是 D；不得把 DONE_WITH_UNVERIFIED 当审计已通过，也不得照抄任何旧包状态。被审原任务的 output_schema 十节（一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现）齐全，另含 ## 派单预算，且无自相矛盾；C1–C6 逐条结论（C1 PASS、C2 PASS、C3 PASS、C4 PASS（硬杀场景除外，见未验证）、C5 PASS、C6 PASS）须与证据一致；## 未验证 不是“无”，须逐项保留外部硬杀、exceeded 结算注入缺失、锁竞争未做 CLI 故障注入、真实模型/网络/官方账单不在范围、跨平台未复测等。核对 ## 变更文件（按 CR-12 排除回执自身应列 20 条：6 源码/测试 + 14 evidence）与 S9..D 去掉回执后的实际 diff、doc_impact 一致。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链 S9 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-10/check-return.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-10/check-return.md`

### C4. 被审包 C1–C6 逐条抽验与离线实跑。对 PF-RUN-BUDGET-02.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line 或 evidence section）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须在 final worktree cwd 实际运行 node --test tests/managed-job-budget.test.ts tests/run-budget.test.ts tests/managed-job-cli.test.ts（申报 tests 74（其中新增文件 24）、pass 74、fail 0、cancelled 0、skipped 0、todo 0；builder duration 29367.86 仅记录，实际重跑时长另记）、npm run typecheck、npm run docs:check；不能只抄回执。抽验至少覆盖：C1 显式 budget-ledger + budget-approval-ref 只有同时非空才启用，缺一/空值/坏 ledger/replay 失败/approval mismatch 于 stateDir/journal/worktree/attempt_started/spawn/账本写入前 exit2 无栈并保留稳定输入 code，不自动 init，无 flags legacy 输出无 budget 且不读账本，--managed 与 dry-run/profile/policy/run-evidence/run-continue 旧互斥保留，help/usage 一致；C2 预算绑定仅作为既有 plan_frozen 的可选元数据持久化、旧 plan 无字段 disabled、未改 core managed reducer；四处 launch（accept --cmd 首启、queued job start、quota handoff、soft/hard deadline takeover）都在 worktree/attempt_started/spawn 前以同一 runBudgetRequestId(runId,attempt) 形式 reserve，每 attempt 恰好一次且初始受理 reserve 在构造 journal/stateDir 前；reserve 拒绝不落 attempt_started/不建 worktree/不 spawn/不试下一步，handoff 则停 needs_assignment；reserve 成功后本地异常立即用同 requestId 做 incomplete 结算；C3 正常退出观察（succeeded/auth/quota/delivery_failed）、soft/hard takeover（含 unsafe）、jobCancel、job stop --drain、policy/本地异常所有已成功 reserve 的路径都恰用同 ledger+同 requestId settle，且下一次 reserve/成功终态之前；无可信 usage 时一律缺 usage+incomplete，charged=perRequestCap、reason 不是 complete-usage，不读 stdout/stderr/duration 猜 token，不把本地结果写官方账单；settle error/exceeded 不得写 succeeded 或继续候选；启用预算的 JSON 含 requestId/reserved/charged/reason/exceeded/error，无预算旧 shape 保持；C4 每 attempt 至多一次 reserve/settle，重复 recover/cancel/stop --drain 不双扣/不二次 reserve，只依赖 gate 幂等/冲突语义；insufficient/ACTIVE/DUPLICATE/EXCEEDED/corrupt/lock/limit 及 settle error 均 fail closed、不重试/不 reset/不充值/不跳过、不截断/修账；job status 只读且不加锁不写；无 supervisor/轮询/定时器，只在显式 recover/cancel/drain 处理已观察到的结束/取消/takeover；外部硬杀/SIGKILL 后未结 active 不伪称自动恢复；C5 新 tests/managed-job-budget.test.ts 24 个纯离线用例、旧互斥改为正向兼容且 tests/managed-job-cli 未改，核对红→绿及三文件/全量日志中的 counts/duration 与绑定；C6 全部范围/validate/check-return/commit/不 push-gate-merge 与 21 路径限制。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-10/criterion-evidence.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-10/criterion-evidence.md`

### C5. 全量检查复核、未验证、单包三选一与独立性。只读核对 final 回执 交付-PF-RUN-BUDGET-02.md 与 C5/C6 证据及已提交日志：builder 自报新文件 tests/managed-job-budget.test.ts 24 个用例；red-before-green.log 基线 S9 上先红 24 tests / 2 pass / 22 fail / RED_EXIT=1，实现 I 上后绿 24/24 / GREEN_EXIT=0；targeted-tests.log 三文件 74/74、fail 0、duration_ms 29367.86325（回执写 29367.86），typecheck/docs:check exit 0；full-check.log 2380/2380、fail 0、duration_ms 289644.363917、EXIT=0（回执写 289644.36），builder 自报第一次全量被 120s 工具窗口中断后确认无残留并独占重跑（须读回确认能证到何程度，不把自报当审席独立重跑）。须独立 ls/wc/sha256/tail/grep 读回这些已提交日志和 scope/help/task-validate 日志：检查是否绑定 cwd/commit/完整命令/显式 exit；若缺绑定保留限制，不猜补。审核席不要求重跑 npm run check；若自愿重跑必须独占（OP-008）并原样记成功/失败/中断/权限，不并发。核对回执未验证项：SIGKILL 后未结 active 未做真实硬杀自动化、incomplete 下无法自然构造 exceeded=true 的结算注入、LOCK_*/LIMIT* 未做 CLI 级故障注入、真实模型/网络/官方计费未执行、仅当前 macOS/Node 环境、gate/merge 未做；不得把未验证抹成 met 或写 ACCEPTED_WITH_UNVERIFIED。只审 PF-RUN-BUDGET-02 单包（E1-C managed 限额闸离线实现）：## Review conclusion 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致；写清本审计不认证整项 E1 已收口、真实模型/网络/凭据/官方账单/真实预算批准/provider/外部宿主，也不重审 B1/B2/B3 或 B4/D2；B4 收口由 lead 裁量（本片只供其参考）。核对 output_schema 14 节齐全与独立性记录，`## 未验证` 按实际缺项写，evidence 路径与 findings 每条可定位。证据 docs/engineering/evidence/PF-STAGE-AUD-10/verdict-and-limits.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-10/verdict-and-limits.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 固定水位、提交链与字节绑定。只用只读 git/Node 命令独立复核：S9=735161787ad170bc553649532a9416cc30f68cb3 是 main 且 tree=017e52fbfc8b3c0eda568f11c1cfdc665d7b7582；git log --reverse --format='%H %P %s' S9..D 应恰为 S9→I=33c03b34e08f0e08132104f1371d6a1d1b21b284（tree=0dab88bb11e68cb6a7e6c8f90641777bb22293f5）→D=695edb7ad6a2c87bb5071fa62169a48adf57a406（tree=bc5f48abc62ed3fd6e3f1ca721aaf4089c8a5a32），父链逐项一致、S9 是祖先；final worktree `/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-02`（branch pf-run-budget-02）HEAD=D 且 git status --porcelain -uall 为空，main 在 S9 且 clean，D 未并入 main。读回 final 回执 verified_against 实值必须为 I=33c03b34e08f0e08132104f1371d6a1d1b21b284（不是 final D）。区分 H：被审 task JSON 的 repo.head=911c0561d273f643ebf07b39abd2698b76a18ed1、repo.tree=eaa87b01d7ef6d2c0789842539f405cdf3d4ec53，是作者观察，不是 S9，不得拿 H 代替 S9 做 diff/check-return。对 PF-RUN-BUDGET-02.task.json 和任务书在 S9 与 D 字节分别求 SHA-256 并确认相同：task=84038239480a76d78a55128d0cce2b579bb5f6abbc642393d3e24dbc015728fa（24,675 B），book=f6b6813f44ba1ce3108f776db90e5be916b16013f818f8d06a58a443dd073cf7（27,865 B）；须自行读回重算。用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 8b5d4c3433a2d23e54e056766f1b6b21d322ee68acdf0bd07860a91a43882513，须自算），确认 seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-02/v1、无 waiver。对 D 的 21 路径（至少 task/book、回执、C1–C6 证据、6 源码/测试）用 git show D:<path> 与 worktree 读回记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-10/chain-integrity.md。 | docs/engineering/evidence/PF-STAGE-AUD-10/chain-integrity.md |
| C2 | 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 git -c core.quotePath=false diff --name-status --no-renames S9..HEAD、--stat 与 git diff --check S9：实际应恰 21 路径且仅由 allowed 覆盖——修改 src/core/run-budget.ts、src/commands/run-budget.ts、src/commands/managed-job.ts、src/cli.ts、tests/run-budget.test.ts；新增 tests/managed-job-budget.test.ts、docs/engineering/evidence/PF-RUN-BUDGET-02/C1.md–C6.md 六份与 docs-check.log、full-check.log、help.log、red-before-green.log、scope-check.log、targeted-tests.log、task-validate.log、typecheck.log 八份日志、以及 docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md；16 A+5 M，起草时 --stat 为 21 files changed, 4766 insertions(+), 55 deletions(-)，须自行读回。该 task JSON 的 allowed_paths（8 条，含 docs evidence glob 与回执）覆盖全部 21 路径；逐路径对照 forbidden 与 doc_impact，不得未声明/少报/多报或禁止改动；无异常模式/二进制/符号链接/重命名，无新依赖，未改 package*.json、配置或脚本。特别核未改 src/core/budget-gate.ts、src/core/managed-job.ts、src/commands/run.ts、src/commands/job-supervisor.ts、已验收 B1/run-evidence/run-continue 代码、tests/managed-job-cli.test.ts 与其它旧测试、task/book、预登记/证据/回执、其它任务/证据/账本、skills、docs/kit；也未改 docs/DESIGN.md 或 AGENTS.md。核对 doc_impact 的 note 与实际 diff/回执一致（不把 help 更新误报为文档）。执行 git diff --check S9 与 node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --json，记录 exit、errors/warnings；读回 worktree clean。审核席自己的写集仅 docs/engineering/tasks/交付-PF-STAGE-AUD-10.md 与 docs/engineering/evidence/PF-STAGE-AUD-10/**；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-10/scope-and-boundaries.md。 | docs/engineering/evidence/PF-STAGE-AUD-10/scope-and-boundaries.md |
| C3 | 被审回执形式与 check-return。在 final worktree cwd 独立执行 node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-02.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md --repo . --base=735161787ad170bc553649532a9416cc30f68cb3 --json，保留原始 exit 与完整 JSON 摘要；起草时 exit 0、ok:true、summary.errors=0、summary.warnings=0、findings=[]，须实际重跑，不能照抄。任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 实值应为 status=DONE_WITH_UNVERIFIED、owner=builder、last_verified=2026-12-23、verified_against=33c03b34e08f0e08132104f1371d6a1d1b21b284（I），不是 D；不得把 DONE_WITH_UNVERIFIED 当审计已通过，也不得照抄任何旧包状态。被审原任务的 output_schema 十节（一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现）齐全，另含 ## 派单预算，且无自相矛盾；C1–C6 逐条结论（C1 PASS、C2 PASS、C3 PASS、C4 PASS（硬杀场景除外，见未验证）、C5 PASS、C6 PASS）须与证据一致；## 未验证 不是“无”，须逐项保留外部硬杀、exceeded 结算注入缺失、锁竞争未做 CLI 故障注入、真实模型/网络/官方账单不在范围、跨平台未复测等。核对 ## 变更文件（按 CR-12 排除回执自身应列 20 条：6 源码/测试 + 14 evidence）与 S9..D 去掉回执后的实际 diff、doc_impact 一致。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链 S9 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-10/check-return.md。 | docs/engineering/evidence/PF-STAGE-AUD-10/check-return.md |
| C4 | 被审包 C1–C6 逐条抽验与离线实跑。对 PF-RUN-BUDGET-02.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line 或 evidence section）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须在 final worktree cwd 实际运行 node --test tests/managed-job-budget.test.ts tests/run-budget.test.ts tests/managed-job-cli.test.ts（申报 tests 74（其中新增文件 24）、pass 74、fail 0、cancelled 0、skipped 0、todo 0；builder duration 29367.86 仅记录，实际重跑时长另记）、npm run typecheck、npm run docs:check；不能只抄回执。抽验至少覆盖：C1 显式 budget-ledger + budget-approval-ref 只有同时非空才启用，缺一/空值/坏 ledger/replay 失败/approval mismatch 于 stateDir/journal/worktree/attempt_started/spawn/账本写入前 exit2 无栈并保留稳定输入 code，不自动 init，无 flags legacy 输出无 budget 且不读账本，--managed 与 dry-run/profile/policy/run-evidence/run-continue 旧互斥保留，help/usage 一致；C2 预算绑定仅作为既有 plan_frozen 的可选元数据持久化、旧 plan 无字段 disabled、未改 core managed reducer；四处 launch（accept --cmd 首启、queued job start、quota handoff、soft/hard deadline takeover）都在 worktree/attempt_started/spawn 前以同一 runBudgetRequestId(runId,attempt) 形式 reserve，每 attempt 恰好一次且初始受理 reserve 在构造 journal/stateDir 前；reserve 拒绝不落 attempt_started/不建 worktree/不 spawn/不试下一步，handoff 则停 needs_assignment；reserve 成功后本地异常立即用同 requestId 做 incomplete 结算；C3 正常退出观察（succeeded/auth/quota/delivery_failed）、soft/hard takeover（含 unsafe）、jobCancel、job stop --drain、policy/本地异常所有已成功 reserve 的路径都恰用同 ledger+同 requestId settle，且下一次 reserve/成功终态之前；无可信 usage 时一律缺 usage+incomplete，charged=perRequestCap、reason 不是 complete-usage，不读 stdout/stderr/duration 猜 token，不把本地结果写官方账单；settle error/exceeded 不得写 succeeded 或继续候选；启用预算的 JSON 含 requestId/reserved/charged/reason/exceeded/error，无预算旧 shape 保持；C4 每 attempt 至多一次 reserve/settle，重复 recover/cancel/stop --drain 不双扣/不二次 reserve，只依赖 gate 幂等/冲突语义；insufficient/ACTIVE/DUPLICATE/EXCEEDED/corrupt/lock/limit 及 settle error 均 fail closed、不重试/不 reset/不充值/不跳过、不截断/修账；job status 只读且不加锁不写；无 supervisor/轮询/定时器，只在显式 recover/cancel/drain 处理已观察到的结束/取消/takeover；外部硬杀/SIGKILL 后未结 active 不伪称自动恢复；C5 新 tests/managed-job-budget.test.ts 24 个纯离线用例、旧互斥改为正向兼容且 tests/managed-job-cli 未改，核对红→绿及三文件/全量日志中的 counts/duration 与绑定；C6 全部范围/validate/check-return/commit/不 push-gate-merge 与 21 路径限制。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-10/criterion-evidence.md。 | docs/engineering/evidence/PF-STAGE-AUD-10/criterion-evidence.md |
| C5 | 全量检查复核、未验证、单包三选一与独立性。只读核对 final 回执 交付-PF-RUN-BUDGET-02.md 与 C5/C6 证据及已提交日志：builder 自报新文件 tests/managed-job-budget.test.ts 24 个用例；red-before-green.log 基线 S9 上先红 24 tests / 2 pass / 22 fail / RED_EXIT=1，实现 I 上后绿 24/24 / GREEN_EXIT=0；targeted-tests.log 三文件 74/74、fail 0、duration_ms 29367.86325（回执写 29367.86），typecheck/docs:check exit 0；full-check.log 2380/2380、fail 0、duration_ms 289644.363917、EXIT=0（回执写 289644.36），builder 自报第一次全量被 120s 工具窗口中断后确认无残留并独占重跑（须读回确认能证到何程度，不把自报当审席独立重跑）。须独立 ls/wc/sha256/tail/grep 读回这些已提交日志和 scope/help/task-validate 日志：检查是否绑定 cwd/commit/完整命令/显式 exit；若缺绑定保留限制，不猜补。审核席不要求重跑 npm run check；若自愿重跑必须独占（OP-008）并原样记成功/失败/中断/权限，不并发。核对回执未验证项：SIGKILL 后未结 active 未做真实硬杀自动化、incomplete 下无法自然构造 exceeded=true 的结算注入、LOCK_*/LIMIT* 未做 CLI 级故障注入、真实模型/网络/官方计费未执行、仅当前 macOS/Node 环境、gate/merge 未做；不得把未验证抹成 met 或写 ACCEPTED_WITH_UNVERIFIED。只审 PF-RUN-BUDGET-02 单包（E1-C managed 限额闸离线实现）：## Review conclusion 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致；写清本审计不认证整项 E1 已收口、真实模型/网络/凭据/官方账单/真实预算批准/provider/外部宿主，也不重审 B1/B2/B3 或 B4/D2；B4 收口由 lead 裁量（本片只供其参考）。核对 output_schema 14 节齐全与独立性记录，`## 未验证` 按实际缺项写，evidence 路径与 findings 每条可定位。证据 docs/engineering/evidence/PF-STAGE-AUD-10/verdict-and-limits.md。 | docs/engineering/evidence/PF-STAGE-AUD-10/verdict-and-limits.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

2026-12-23 在本仓 cwd 实际运行只读三源检索：node src/cli.ts lesson suggest --include-kit --role=auditor --tag=<审计|证据|预算|门禁|回执|生命周期|managed|重试|结算|未知> --limit=5 --json（逐个 tag，exit 0）。operator.state=ok（11 条），project 命中 L-002（回执 tag），kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。命中：证据/回执→OP-006；预算/结算→OP-010；预算/生命周期/managed→OP-011；门禁→OP-008；回执→L-002。注入 OP-006、OP-010、OP-011；OP-008/其它 rejected；added=[]，未改账本/kit/GEN。

### OP-006 (hit: operator; tag 证据/回执)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: C2/C3 要把被审 PF-RUN-BUDGET-02 的 doc_impact、21 路径 diff 与回执 ## 变更文件（CR-12 下 20 条）逐路径核对。
- Evidence: operator ledger OP-006；2026-12-23 lesson suggest --include-kit --role=auditor --tag=证据/回执

### OP-010 (hit: operator; tag 预算/结算)

- Rule: 输入与账本预检失败用 `RunInputError`（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 `RunResult.budget`（ok=false、CLI exit 1、保留 `budget.error.code` 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。
- Why: C1/C4 区分缺项/账本预检 exit 2 与运行期 reserve 拒绝/settle 失败 exit1 的稳定 gate code 与 fail closed。
- Evidence: operator ledger OP-010；2026-12-23 lesson suggest --include-kit --role=auditor --tag=预算/结算

### OP-011 (hit: operator; tag 预算/生命周期/managed)

- Rule: 把预算绑定作为既有冻结计划事件的可选元数据持久化（不改 reducer），在每条 launch 的 worktree/journal/spawn 之前按稳定 requestId reserve（初始受理的 reserve 要早于 job ledger/journal 分区创建），只在显式观察结束/取消/takeover 时用缺 usage+incomplete 的最坏全额 settle，失败则以带稳定 gate code 的 intervention 停车。
- Why: C2–C4 要独立核四处 launch 的 pre-reserve、所有显式结束/取消/takeover 的 worst-case settle、无轮询与 core reducer 未改。
- Evidence: operator ledger OP-011；2026-12-23 lesson suggest --include-kit --role=auditor --tag=预算/生命周期/managed

### Rejected

- OP-008: 全量重跑不是本审计必做；只在 C5 核对已提交 full-check 日志与 builder 中断自报。
- OP-001: 外部共享状态路径纯函数属实现侧；本审计只读。
- OP-002: stderr warning 消费者属实现侧；本审计只读核验。
- OP-003: git hook 安装不属于本审计动作。
- OP-004: 托管块幂等合并属文档工具实现；与本审计无关。
- OP-005: 文档检查器实现经验不属于本只读审计。
- OP-007: dev-server HMR 配置不在本审计范围。
- OP-009: 临时锁/封存顺序属已验收证据实现；本审计只读核验。
- L-001: 共享纯函数做法属实现侧；本审计只读复核，不写实现。
- L-002: unknown 分类纯函数属实现侧；本审计只读复核，不写实现。

## Document impact

- Note: 只新增本审计任务的回执与证据文件，不改产品/设计文档、既有任务包、任务书、回执、证据或经验账本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 写入仅限 allowed_paths：docs/engineering/tasks/交付-PF-STAGE-AUD-10.md 与 docs/engineering/evidence/PF-STAGE-AUD-10/**；其它一切（含本任务包/书、PF-RUN-BUDGET-02 的 task/book/回执/源码/测试/证据/日志、B1 资料、main、worktree、docs/kit、配置、账本）只读。
- [ ] 审计必须自己执行命令；不得把 builder/lead 的回执、证据文件或日志摘要当本席独立复算，每条结论给 file:line 或完整 OID/commit、命令原文、退出码与关键输出。
- [ ] 退出码原样取得（形如 command; echo exit=$? 或先保存再看），不得被 head/tail/tee 一类管道吞掉；stdout/stderr 的失败分别记录。
- [ ] 不虚构、不涂改：读不到或未实际执行就写 unverified，不写 ACCEPTED_WITH_UNVERIFIED 之类合同外结论；不满足如实记 Findings 并按 C5 三选一，不越权修复、不放宽判据、不修改本任务包。
- [ ] 不 checkout/reset/stash/commit/push/gate，不在被审 worktree 写文件；权限不足、对象缺失、基线冲突时停下记 BLOCKED 或报告 lead。
- [ ] 不得把离线 managed 假 executor/临时账本/本地估算说成真实模型/网络/账单；不得隐去 SIGKILL、exceeded 注入、锁竞争未验证，不得把 DONE_WITH_UNVERIFIED 或 C1–C6 PASS 写成审计通过，不得把 builder 独占重跑日志当审计席或 lead 的独立重跑。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 150
- Extension minutes: 60
- Source: package
- Confidence: medium
- Basis: 单包 E1-C managed 预算闸交付 21 路径（6 源码/测试+14 evidence+回执）：核 S9→I→D、tree/clean、21 路径 allowed/forbidden，读回 14 份证据/日志与回执，实跑 74 定向测试/typecheck/docs:check，逐条抽验四 launch/结算/最坏 incomplete/拒绝与只读边界，并核对全量 2380/2380 自报。时间为估算，不是新一轮调用、权限或花费授权。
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
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-STAGE-AUD-10.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
