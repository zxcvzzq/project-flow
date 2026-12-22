---
title: "PF-STAGE-AUD-11 · PF-RUN-BUDGET-EVIDENCE-01 E1-D 前台预算×证据组合独立交付审计"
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
verified_against: d39676f57e349778f9532d4392ddf762dc64bbe8
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-11/v1
  content_sha256: 5f290ba11fc8977d91ae942551b3663cdc8d8363990f1fe519a6ebe5eb146ee1
---

# PF-STAGE-AUD-11 · PF-RUN-BUDGET-EVIDENCE-01 E1-D 前台预算与证据组合独立交付审计

**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本次审计执行、复核或 gate。本包只审 `PF-RUN-BUDGET-EVIDENCE-01`（E1-D 前台预算×证据组合离线片）一个包，不重做或修改它，也不代表 E1 全项收口、真实模型/网络/官方账单或 B4 已收口。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: d39676f57e349778f9532d4392ddf762dc64bbe8
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-STAGE-AUD-11.md, docs/engineering/evidence/PF-STAGE-AUD-11/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-STAGE-AUD-01/**, docs/engineering/evidence/PF-STAGE-AUD-02/**, docs/engineering/evidence/PF-AUTHOR-ROLE-02/**, docs/engineering/evidence/PF-EXEC-BRIEF-01/**, docs/engineering/evidence/PF-RECEIPT-HELPER-01/**, docs/engineering/evidence/PF-TOKEN-02/**, docs/engineering/evidence/PF-BUDGET-GATE-01/**, docs/engineering/evidence/PF-RUN-EVIDENCE-01/**, docs/engineering/evidence/PF-RUN-CONTINUE-01/**, docs/engineering/tasks/PF-AUTHOR-ROLE-02.task.json, docs/engineering/tasks/任务书-PF-AUTHOR-ROLE-02.md, docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md, docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json, docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md, docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md, docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json, docs/engineering/tasks/任务书-PF-RECEIPT-HELPER-01.md, docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md, docs/engineering/tasks/PF-TOKEN-02.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02.md, docs/engineering/tasks/交付-PF-TOKEN-02.md, docs/engineering/tasks/PF-BUDGET-GATE-01.task.json, docs/engineering/tasks/任务书-PF-BUDGET-GATE-01.md, docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md, docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-01.md, docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md, docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-01.md, docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md, docs/engineering/tasks/PF-STAGE-AUD-01.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-01.md, docs/engineering/tasks/交付-PF-STAGE-AUD-01.md, docs/engineering/tasks/PF-STAGE-AUD-03.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-03.md, gate.json, package.json, package-lock.json, models.json, models.example.json, .flow.json, .scratch/**, docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**, docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json, docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md, docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md, docs/engineering/tasks/PF-STAGE-AUD-02.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-02.md, docs/engineering/tasks/交付-PF-STAGE-AUD-02.md, docs/engineering/tasks/PF-STAGE-AUD-04.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-04.md, docs/engineering/evidence/PF-STAGE-AUD-03/**, docs/engineering/evidence/PF-STAGE-AUD-04/**, docs/engineering/evidence/PF-RUN-BUDGET-01/**, docs/engineering/tasks/PF-RUN-BUDGET-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md, docs/engineering/tasks/PF-STAGE-AUD-05.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-05.md, docs/engineering/evidence/PF-STAGE-AUD-05/**, docs/engineering/tasks/交付-PF-STAGE-AUD-05.md, docs/engineering/evidence/PF-RUN-EVIDENCE-02/**, docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json, docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md, docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md, docs/engineering/tasks/PF-STAGE-AUD-06.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-06.md, docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md, docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md, docs/engineering/evidence/PF-RUN-CONTINUE-02/**, docs/engineering/tasks/PF-STAGE-AUD-07.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-07.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/**, docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-HARNESS-01.md, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md, docs/engineering/evidence/PF-STAGE-AUD-07/**, docs/engineering/tasks/交付-PF-STAGE-AUD-07.md, docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**, docs/engineering/evidence/PF-STAGE-AUD-08/**, docs/engineering/tasks/PF-STAGE-AUD-08.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-08.md, docs/engineering/tasks/交付-PF-STAGE-AUD-08.md, docs/engineering/evidence/PF-STAGE-AUD-09/**, docs/engineering/tasks/PF-STAGE-AUD-09.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-09.md, docs/engineering/tasks/交付-PF-STAGE-AUD-09.md, docs/engineering/evidence/PF-RUN-BUDGET-02/**, docs/engineering/tasks/PF-RUN-BUDGET-02.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md, docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/**, docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md, docs/engineering/evidence/PF-STAGE-AUD-10/**, docs/engineering/tasks/PF-STAGE-AUD-10.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-10.md, docs/engineering/tasks/交付-PF-STAGE-AUD-10.md
- Risk: L3

### Required reading

- skills/project-flow-auditor/SKILL.md (auditor 只读职责、三选一结论与回执必需节)
- AGENTS.md (仓库角色、路径、交付、经验与硬规则)
- docs/engineering/plans/next-phase-20261222/PLAN.md (下一阶段计划中 E1 剩余片及本片的背景)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness.md (E1 剩余缺口、已验收 B1/B2 与前台预算×证据组合背景)
- docs/engineering/plans/PF-ROUTING-02B0/contract.md (E1 合同/验收边界与预算闸定位)
- docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md (已验收 B1 的审计/验收结论（只读前置）)
- docs/engineering/evidence/PF-RUN-BUDGET-01/** (已验收 B1 证据与日志：原前台预算语义)
- docs/engineering/tasks/PF-RUN-BUDGET-01.task.json (已验收 B1 任务包（只读前置）)
- docs/engineering/review/审查-PF-RUN-EVIDENCE-02-2026-12-23.md (已验收 B2 的审计/验收结论（只读前置）)
- docs/engineering/evidence/PF-RUN-EVIDENCE-02/** (已验收 B2 证据与日志：前台 run-evidence 的 begin/seal 边界)
- docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json (已验收 B2 任务包（只读前置）)
- docs/engineering/review/审查-PF-RUN-BUDGET-02-2026-12-23.md (已验收 E1-C managed 预算闸结论（只读前置，不可回退其语义）)
- docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json (被审任务包；C1–C6 与 allowed_paths 的唯一机器判据)
- docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md (被审任务书与 authoring 绑定)
- docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md (被审 final 回执；status=DONE、verified_against=I、未验证=无)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md (被审 C1 证据：选项组合、只读预检与 legacy/B1-only/B2-only 兼容)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C2.md (被审 C2 证据：同一 attempt 的 reserve→begin 顺序、拒绝无副作用)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C3.md (被审 C3 证据：settle→seal、usage 映射、双重结果与 ok 语义)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C4.md (被审 C4 证据：失败不变量、begin 失败 worst-case settle、目录共存)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C5.md (被审 C5 证据：30 个新测试、213 定向、全量自检与红绿)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C6.md (被审 C6 证据：19 路径范围、交付门与只读边界)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/new-combined-tests.log (被审新测试日志（30/30）)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/red-before-green.log (被审红→绿摘要日志)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/targeted-tests.log (被审六文件定向日志（213/213）)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/full-check-summary.log (被审全量摘要（2410/2410，自报独占重跑）)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/typecheck.log (被审 typecheck 日志)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/docs-check.log (被审 docs:check 日志)
- docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/task-validate.log (被审 task validate 输出)
- src/cli.ts (被审：仅 help/RUN_USAGE 文案更新；CLI 选项/parser 不变)
- src/commands/run.ts (被审：组合校验、runId/预算/证据的同一 attempt 顺序、结果双摘要)
- src/commands/run-evidence.ts (被审：RUNNER_CAPTURE_MISSING_REASONS 的诚实缺省原因，不改 B2 seal 核心)
- tests/run-budget-evidence-runner.test.ts (被审：30 个新离线预算×证据组合用例)
- tests/run-evidence-runner.test.ts (被审：旧互斥/help 断言同步更新；其余 guard 保留)
- src/core/run-evidence.ts (已验收 B2 核心：begin/seal/verify；必须未改（只读）)
- src/core/run-budget.ts (已验收 B1/E1-C 预算核心：usage 处理/请求 ID；必须未改（只读）)
- src/core/budget-gate.ts (已验收预算 gate：reserve/settle/replay 语义；必须未改（只读）)
- src/commands/run-budget.ts (已验收前台预算 helper；必须未改（只读）)
- src/commands/managed-job.ts (已验收 E1-C managed 预算路径；必须未改（只读）)
- src/commands/job-supervisor.ts (managed supervisor；必须未改（只读）)
- src/core/authoring-source-evidence.ts (canonicalAuthoringTaskBookDigest 的定义)
- src/core/task-package.ts (task validate 与 authoring 解析校验依据)
- src/commands/check-return.ts (check-return 的只读依据)
- src/tools/receipt-helper.ts (receipt-helper 的只读依据)
- docs/engineering/tasks/PF-STAGE-AUD-10.task.json (上一独立审计任务格式参照)
- docs/engineering/tasks/任务书-PF-STAGE-AUD-10.md (上一独立审计任务书格式参照)
- docs/engineering/tasks/交付-PF-STAGE-AUD-10.md (上一独立审计回执格式参照)
- docs/engineering/evidence/PF-STAGE-AUD-10/** (上一独立审计证据结构参照)
- /tmp/pf-run-budget-evidence-01-red-before.log (builder 外部红日志（30/6/24）须独立读回、记录 cwd/commit/exit 绑定限制)
- /tmp/pf-run-budget-evidence-01-full-check.log (builder 被 120s 窗口截断的首次全量（非结论）须独立读回)
- /tmp/pf-run-budget-evidence-01-full-check-2.log (builder 独占重跑全量原始输出（2410/2410）须独立读回)
- /tmp/pf-run-budget-evidence-01-check-return.log (builder 最终 check-return 外部输出；须独立读回并与本席重跑区分)

## Goals and non-goals

### Goal

对 E1-D 前台 flow run 显式预算闸与 run-evidence 组合单包 PF-RUN-BUDGET-EVIDENCE-01 做独立只读交付审计：固定 S10=d39676f57e349778f9532d4392ddf762dc64bbe8（tree=b5465cce0d0537d3f2d99c3b6ba38861823b88dc）与唯一链 S10→I=28affa49c00d643607bfbd5dcd9151125ec6a1c0（tree=8b8dac8d5f76b498aec20aa61fdc6b56405e8453）→D=00c09437dd942e6d73636003fb38a5e8b1d881fa（tree=189fc2fe75af4453c6bd5997bb4e1b388e571bf1）；核 worktree clean、回执实值 status=DONE 与 verified_against=I、未验证；核 task/book 的 canonical 摘要与 S10/D 字节；按 19 路径核 allowed/forbidden/doc_impact；重跑 final check-return；逐条抽验被审包 C1–C6 并实际运行新测试、六文件定向测试、typecheck、docs:check；重点核 reserve→begin→queue/start→spawn→settle→seal 的同一 attempt 顺序、begin 失败 worst-case settle、attempt1/no fallback、fake unknown→ok=false、不伪造 budget-before/after、reserve 拒无 runEvidence、旧互斥测试合规及核心路径未改；只审此包并给 ACCEPTED / CHANGES_REQUESTED / BLOCKED 之一与 Findings。不认证整项 E1、真实模型/网络/凭据/官方账单、其它包或 B4。只写本审计回执/证据，不改被审内容。

### Non-goals

- 不修改任何被审内容（PF-RUN-BUDGET-EVIDENCE-01 的 task/book、回执、证据/日志、源码/测试）和 main；不修缺陷、不改判据、不补证据、不改写被审结论。
- 不重做 E1-D 组合实现；不启动真实模型、网络、凭据或真实预算批准；只按已交付的离线假 executor/临时账本复核；不运行 flow gate / auto run / flow run / flow push，不 commit、不 push、不触碰真实远端、不新增依赖。
- 不把全量 npm run check 重跑作为必做；只按 C5 复核 builder 自报、已提交日志与已存在的外部日志；若自愿重跑须独占（OP-008）并原样记成功/失败/中断/权限原因，不得并发。
- 不写 docs/engineering/experience/GEN-*.md、不写经验账本或其它台账，不晋升经验；只写本审计的回执与证据。
- 本审计只审 PF-RUN-BUDGET-EVIDENCE-01（E1-D 前台预算×证据组合离线片）单包；不认证整项 E1 已收口，不重审 B1/B2/B3/E1-C 或 D2/B4；不把普通 fake 证据的 unknown 说成 success，不把本地预算说成真实费用、官方账单或 provider/served-model/外部宿主验证。
- 不把未找到、不可读、不可复算或未执行写成已排除/已独立核对/已通过；不得把 builder 的日志写成审计席重跑，也不得把 builder 的 DONE 或 C1–C6 PASS 当审席结论。

## Work items

### C1. 固定水位、提交链与字节绑定。只用只读 git/Node 命令独立复核：S10=d39676f57e349778f9532d4392ddf762dc64bbe8 是 main 且 tree=b5465cce0d0537d3f2d99c3b6ba38861823b88dc；git log --reverse --format='%H %P %s' S10..D 应恰为 S10→I=28affa49c00d643607bfbd5dcd9151125ec6a1c0（tree=8b8dac8d5f76b498aec20aa61fdc6b56405e8453）→D=00c09437dd942e6d73636003fb38a5e8b1d881fa（tree=189fc2fe75af4453c6bd5997bb4e1b388e571bf1），父链逐项一致、S10 是祖先；final worktree /Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-evidence-01（branch pf-run-budget-evidence-01）HEAD=D 且 git status --porcelain -uall 为空，main 在 S10 且 clean，D 未并入 main。读回 final 回执 verified_against 实值必须为 I=28affa49c00d643607bfbd5dcd9151125ec6a1c0（不是 final D）。区分 H：被审 task JSON 的 repo.head=7d3adfeae7d41668f83f23c857e1dd8362f4cc7c、repo.tree=3fe521dc999925a50f59e74fba9b4f53983b420e，是作者观察，不是 S10，不得拿 H 代替 S10 做 diff/check-return。对 PF-RUN-BUDGET-EVIDENCE-01.task.json 和任务书在 S10 与 D 字节分别求 SHA-256 并确认相同：task=d96efc07d93b658c57db668f2a9689c226d0761c92a57586d15ede6a4a294b42（28,084 B），book=8180c782f978bace1634d7fd67f763441c23af96d3eef692d39722bef5ed9621（34,915 B）；须自行读回重算。用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 ab18b891882e4cad4fdb24fe8c705a953a74b09130fdd3ec3b4fce4e7f17a2ee，须自算），确认 seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-EVIDENCE-01/v1、无 waiver。对 D 的 19 路径（至少 task/book、回执、C1–C6 证据、3 源码+2 测试）用 git show D:<path> 与 worktree 读回记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-11/chain-integrity.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-11/chain-integrity.md`

### C2. 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 git -c core.quotePath=false diff --name-status --no-renames S10..HEAD、--stat 与 git diff --check S10：实际应恰 19 路径且仅由 allowed 覆盖——修改 4 个：src/cli.ts、src/commands/run.ts、src/commands/run-evidence.ts、tests/run-evidence-runner.test.ts；新增 15 个：tests/run-budget-evidence-runner.test.ts、docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md–C6.md 六份、docs-check.log、full-check-summary.log、new-combined-tests.log、red-before-green.log、targeted-tests.log、task-validate.log、typecheck.log 七份、以及 docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md；4 M+15 A，起草时 --stat 为 19 files changed, 1769 insertions(+), 46 deletions(-)，须自行读回。该 task JSON 的 allowed_paths（7 条，含 docs evidence glob 与回执）覆盖全部 19 路径；逐路径对照 forbidden 与 doc_impact，不得未声明/少报/多报或禁止改动；无异常模式/二进制/符号链接/重命名，无新依赖，未改 package*.json、配置或脚本。特别核未改 src/core/run-evidence.ts、src/core/run-budget.ts、src/core/budget-gate.ts、src/commands/run-budget.ts、src/commands/managed-job.ts、src/commands/job-supervisor.ts、src/core/run-continue.ts、旧 B1/B2/E1-C 任务、证据、审查、账本、其它 task/book、skills、docs/kit；也未改 docs/DESIGN.md 或 AGENTS.md。只允许旧测试 tests/run-evidence-runner.test.ts 中 C1 互斥/help 断言按合同同步，须看 diff 是否最小且不弱化其他 guard。核对 doc_impact 的 note 与实际 diff/回执一致（不把 help 更新误报为文档）。执行 git diff --check S10 与 node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --json，记录 exit、errors/warnings；读回 worktree clean。审核席自己的写集仅 docs/engineering/tasks/交付-PF-STAGE-AUD-11.md 与 docs/engineering/evidence/PF-STAGE-AUD-11/**；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-11/scope-and-boundaries.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-11/scope-and-boundaries.md`

### C3. 被审回执形式与 check-return。在 final worktree cwd 独立执行 node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md --repo . --base=d39676f57e349778f9532d4392ddf762dc64bbe8 --json，保留原始 exit 与完整 JSON 摘要；起草时 exit 0、ok:true、summary.errors=0、summary.warnings=0、findings=[]，须实际重跑，不能照抄。任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 实值应为 status=DONE、owner=builder-run-budget-evidence-01、last_verified=2026-12-23、verified_against=28affa49c00d643607bfbd5dcd9151125ec6a1c0（I），不是 D；不得把 DONE 当审计已通过，也不得照抄任何旧包状态。被审原任务的 output_schema 十节（一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现）齐全，另含 ## 派单预算，且无自相矛盾；C1–C6 逐条结论均写“通过”，须与证据一致；## 未验证 实值为“无”，但独立审计仍要判断它是否成立。核对 ## 变更文件（按 CR-12 排除回执自身应列 18 条：5 源码/测试 + 13 evidence）与 S10..D 去掉回执后的实际 diff、doc_impact 一致。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链 S10 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-11/check-return.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-11/check-return.md`

### C4. 被审包 C1–C6 逐条抽验与离线实跑。对 PF-RUN-BUDGET-EVIDENCE-01.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line 或 evidence section）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须在 final worktree cwd 实际运行 node --test tests/run-budget-evidence-runner.test.ts（申报 tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0；builder duration 16298.166666 仅记录，实际重跑时长另记）、node --test tests/run-budget-evidence-runner.test.ts tests/run-evidence-runner.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/budget-gate.test.ts tests/run.test.ts（申报 tests 213 / pass 213 / fail 0 / cancelled 0 / skipped 0 / todo 0；builder duration 36063.782708 仅记录）、npm run typecheck、npm run docs:check；不能只抄回执。抽验至少覆盖：C1 只移除 evidence 块内预算对互斥拒绝，缺一/空/非法 label/坏 ledger/replay fail/approval mismatch 及 dirty、共享 common-dir、HEAD 不符、label 占用等证据预检都必须在 reserve/begin 前 exit2 无栈，账本原字节不变、无 root/label/claim/spawn；--run-evidence-* 与 --dry-run/--managed 旧互斥、--run-continue-* 与 budget/evidence 旧互斥、--managed+预算的 E1-C 路径均保留；无 flags legacy 与 B1-only/B2-only 的输出/退出/顺序不变；help/RUN_USAGE 说明组合允许、attempt1 only 与边界且无新 CLI 选项/parser 改动。C2 组合下 begin 在本次 reserve 成功后才调用且在 queue/start 行、attempt ledger 与 spawn 前；B2-only 仍在 loop 前 begin；reserve 用 runBudgetRequestId(runId,attempt) 且仅 ok:true && exitCode 0 继续；begin 保持 workspace=realpath(--dir)、baseline 完整 OID、sessionId=runId、taskPath 与 taskSha 绑定；reserve 拒绝时不得 begin、建 root/label/claim、写 queue/start/attempt ledger、spawn 或试候选，RunResult 只有带稳定 code 的 budget.error 且无 runEvidence，exit1；reserve 后 begin 失败须同 requestId 做 worst-case incomplete settle、active=null、exit2、无 queue/start/attempt ledger/spawn；证据模式 limit=1 无 fallback。C3 正常顺序先 settle 后 seal，各恰一次且 settle 前清 pending；所有成功 reserve 的 exit0/非0、quota/auth、timeout、spawn error、本地异常等覆盖；usage 只可依已验收 B1 的完成判定与 captureRunUsage：仅 tokens 且已知安全非负 total 可作 usage，缺/部分/非 tokens 由 gate 按 perRequestCap 最坏全额，不得用 capture/evidence 元数据、stdout/stderr、duration 或 estimate 猜 token；settle error/exceeded 仍只 seal 一次且停止候选/fail，seal 失败不得重试或覆盖、不得丢 budget、不得留 active；RunResult JSON 与 human 报告必须同时含原有 budget 与 runEvidence，形状不改，budget.attempts 的 requestId/charged/reason/exceeded/error 与账本相符；ok 仍为 runOk && evidenceGateOk，普通 fake 证据 unknown 时 ok=false/exit1，不能因有 budget 洗成 success。C4 外层 catch 先对 pending 做 completed:false、无 usage 的最坏结算，再 seal 一次并重抛；reserve 成功后 timeout、spawn error、quota/auth、receipt validation、local spawn exception、settle error、exceeded、seal failure 以及 begin-after-reserve 失败都不得留未结 active 或自动重试/fallback；正常 settle 前先清 pending 保证最多一次 reserve/一次 settle，不双扣；gate 拒绝结算/超限要 budgetStop/runOk=false，原样记录 error、不伪造清除；RUNNER_CAPTURE_MISSING_REASONS 的 budget-before/budget-after 只改诚实缺省说明、不得伪造这两角色；ledger 与 evidence root 可同普通父目录 sibling 共存，但 ledger 不得放 <root>/<label> 包内，也不得写进 clone 或改原件；无新增 supervisor/轮询/自动 clone。C5 核对新 tests/run-budget-evidence-runner.test.ts 30 个纯离线用例、旧 tests/run-evidence-runner.test.ts 仅同步旧互斥/help 断言且不弱化其它 guard；核对红→绿日志与三文件/全量自报绑定；C6 范围、task validate、check-return、commit、不 push/gate/merge、19 路径限制。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-11/criterion-evidence.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-11/criterion-evidence.md`

### C5. 全量检查复核、未验证、单包三选一与独立性。只读核对 final 回执、C5/C6 证据和已提交日志：新文件 tests/run-budget-evidence-runner.test.ts 30 个用例，new-combined-tests.log 为 tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 16298.166666 / NEW_TEST_EXIT=0；targeted-tests.log 为六文件 tests 213 / pass 213 / fail 0 / duration_ms 36063.782708 / TARGETED_EXIT=0；typecheck.log 与 docs-check.log 均为 exit0。red-before-green.log 只有 RED 14 个失败名、RED_EXIT=1 与 GREEN 213/213 摘要（GREEN 与 targeted 相同）；回执/ C5 所称 30 tests/6 pass/24 fail/duration_ms 11549.303417 须独立读回 /tmp/pf-run-budget-evidence-01-red-before.log 核实其是否含总结（起草时该外部文件 55,538 B，SHA-256 f7bbcfc0cf0e8dff1ddad7bd04e6f87f899469884ae98e0ed0f2df959b98b0b7）；不可把未出现在提交日志的汇总当提交内证据，若只存在外部日志要标出绑定限制。full-check-summary.log 为 tests 2410 / pass 2410 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 306265.806792 / FULL_EXIT=0；回执称首次被 120s 窗口截断后确认无残留进程再独占重跑，须独立读回 /tmp/pf-run-budget-evidence-01-full-check.log（162,944 B，SHA-256 d341aaebe7a277fc75819fe561133d88b8c8eff00e283f6fad3eab038148746c）与 /tmp/pf-run-budget-evidence-01-full-check-2.log（298,997 B，SHA-256 ebcc3b2fdcef987cab084b571f3923be3c92ef3fbc7952204d8b2115c2f6e995）以及 /tmp/pf-run-budget-evidence-01-check-return.log；截断输出（起草时 tests 1205 / pass 1134 / fail 0 / cancelled 71 / duration_ms 119002.836083）不是结论，也不得写成 builder 成功全量；要独立 ls/wc/sha256/tail/grep，检查日志是否绑定 cwd/commit/完整命令/显式 exit，缺绑定保留限制，不猜补。审核席不要求重跑 npm run check；若自愿重跑必须独占（OP-008）并原样记成功/失败/中断/权限，不并发。核对回执 ## 未验证 实值为“无”；如审计发现不成立应写 Findings/未验证，不得照抄。只审 PF-RUN-BUDGET-EVIDENCE-01 单包（E1-D 前台预算×证据组合离线片）：## Review conclusion 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致，不得 ACCEPTED_WITH_UNVERIFIED。写清本审计不认证整项 E1 已收口、真实模型/网络/凭据/官方账单/真实预算批准/provider/外部宿主、B4 或其它包，也不把普通 fake 的 evidence unknown 说成 success；是否接受/further gate 由 lead 裁量。核对 output_schema 14 节齐全与独立性记录，## 未验证 按实际缺项写，evidence 路径与 findings 每条可定位。证据 docs/engineering/evidence/PF-STAGE-AUD-11/verdict-and-limits.md。

- Evidence: `docs/engineering/evidence/PF-STAGE-AUD-11/verdict-and-limits.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 固定水位、提交链与字节绑定。只用只读 git/Node 命令独立复核：S10=d39676f57e349778f9532d4392ddf762dc64bbe8 是 main 且 tree=b5465cce0d0537d3f2d99c3b6ba38861823b88dc；git log --reverse --format='%H %P %s' S10..D 应恰为 S10→I=28affa49c00d643607bfbd5dcd9151125ec6a1c0（tree=8b8dac8d5f76b498aec20aa61fdc6b56405e8453）→D=00c09437dd942e6d73636003fb38a5e8b1d881fa（tree=189fc2fe75af4453c6bd5997bb4e1b388e571bf1），父链逐项一致、S10 是祖先；final worktree /Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-evidence-01（branch pf-run-budget-evidence-01）HEAD=D 且 git status --porcelain -uall 为空，main 在 S10 且 clean，D 未并入 main。读回 final 回执 verified_against 实值必须为 I=28affa49c00d643607bfbd5dcd9151125ec6a1c0（不是 final D）。区分 H：被审 task JSON 的 repo.head=7d3adfeae7d41668f83f23c857e1dd8362f4cc7c、repo.tree=3fe521dc999925a50f59e74fba9b4f53983b420e，是作者观察，不是 S10，不得拿 H 代替 S10 做 diff/check-return。对 PF-RUN-BUDGET-EVIDENCE-01.task.json 和任务书在 S10 与 D 字节分别求 SHA-256 并确认相同：task=d96efc07d93b658c57db668f2a9689c226d0761c92a57586d15ede6a4a294b42（28,084 B），book=8180c782f978bace1634d7fd67f763441c23af96d3eef692d39722bef5ed9621（34,915 B）；须自行读回重算。用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 ab18b891882e4cad4fdb24fe8c705a953a74b09130fdd3ec3b4fce4e7f17a2ee，须自算），确认 seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-EVIDENCE-01/v1、无 waiver。对 D 的 19 路径（至少 task/book、回执、C1–C6 证据、3 源码+2 测试）用 git show D:<path> 与 worktree 读回记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-11/chain-integrity.md。 | docs/engineering/evidence/PF-STAGE-AUD-11/chain-integrity.md |
| C2 | 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 git -c core.quotePath=false diff --name-status --no-renames S10..HEAD、--stat 与 git diff --check S10：实际应恰 19 路径且仅由 allowed 覆盖——修改 4 个：src/cli.ts、src/commands/run.ts、src/commands/run-evidence.ts、tests/run-evidence-runner.test.ts；新增 15 个：tests/run-budget-evidence-runner.test.ts、docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/C1.md–C6.md 六份、docs-check.log、full-check-summary.log、new-combined-tests.log、red-before-green.log、targeted-tests.log、task-validate.log、typecheck.log 七份、以及 docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md；4 M+15 A，起草时 --stat 为 19 files changed, 1769 insertions(+), 46 deletions(-)，须自行读回。该 task JSON 的 allowed_paths（7 条，含 docs evidence glob 与回执）覆盖全部 19 路径；逐路径对照 forbidden 与 doc_impact，不得未声明/少报/多报或禁止改动；无异常模式/二进制/符号链接/重命名，无新依赖，未改 package*.json、配置或脚本。特别核未改 src/core/run-evidence.ts、src/core/run-budget.ts、src/core/budget-gate.ts、src/commands/run-budget.ts、src/commands/managed-job.ts、src/commands/job-supervisor.ts、src/core/run-continue.ts、旧 B1/B2/E1-C 任务、证据、审查、账本、其它 task/book、skills、docs/kit；也未改 docs/DESIGN.md 或 AGENTS.md。只允许旧测试 tests/run-evidence-runner.test.ts 中 C1 互斥/help 断言按合同同步，须看 diff 是否最小且不弱化其他 guard。核对 doc_impact 的 note 与实际 diff/回执一致（不把 help 更新误报为文档）。执行 git diff --check S10 与 node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --json，记录 exit、errors/warnings；读回 worktree clean。审核席自己的写集仅 docs/engineering/tasks/交付-PF-STAGE-AUD-11.md 与 docs/engineering/evidence/PF-STAGE-AUD-11/**；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-11/scope-and-boundaries.md。 | docs/engineering/evidence/PF-STAGE-AUD-11/scope-and-boundaries.md |
| C3 | 被审回执形式与 check-return。在 final worktree cwd 独立执行 node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md --repo . --base=d39676f57e349778f9532d4392ddf762dc64bbe8 --json，保留原始 exit 与完整 JSON 摘要；起草时 exit 0、ok:true、summary.errors=0、summary.warnings=0、findings=[]，须实际重跑，不能照抄。任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 实值应为 status=DONE、owner=builder-run-budget-evidence-01、last_verified=2026-12-23、verified_against=28affa49c00d643607bfbd5dcd9151125ec6a1c0（I），不是 D；不得把 DONE 当审计已通过，也不得照抄任何旧包状态。被审原任务的 output_schema 十节（一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现）齐全，另含 ## 派单预算，且无自相矛盾；C1–C6 逐条结论均写“通过”，须与证据一致；## 未验证 实值为“无”，但独立审计仍要判断它是否成立。核对 ## 变更文件（按 CR-12 排除回执自身应列 18 条：5 源码/测试 + 13 evidence）与 S10..D 去掉回执后的实际 diff、doc_impact 一致。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链 S10 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-11/check-return.md。 | docs/engineering/evidence/PF-STAGE-AUD-11/check-return.md |
| C4 | 被审包 C1–C6 逐条抽验与离线实跑。对 PF-RUN-BUDGET-EVIDENCE-01.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line 或 evidence section）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须在 final worktree cwd 实际运行 node --test tests/run-budget-evidence-runner.test.ts（申报 tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0；builder duration 16298.166666 仅记录，实际重跑时长另记）、node --test tests/run-budget-evidence-runner.test.ts tests/run-evidence-runner.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/budget-gate.test.ts tests/run.test.ts（申报 tests 213 / pass 213 / fail 0 / cancelled 0 / skipped 0 / todo 0；builder duration 36063.782708 仅记录）、npm run typecheck、npm run docs:check；不能只抄回执。抽验至少覆盖：C1 只移除 evidence 块内预算对互斥拒绝，缺一/空/非法 label/坏 ledger/replay fail/approval mismatch 及 dirty、共享 common-dir、HEAD 不符、label 占用等证据预检都必须在 reserve/begin 前 exit2 无栈，账本原字节不变、无 root/label/claim/spawn；--run-evidence-* 与 --dry-run/--managed 旧互斥、--run-continue-* 与 budget/evidence 旧互斥、--managed+预算的 E1-C 路径均保留；无 flags legacy 与 B1-only/B2-only 的输出/退出/顺序不变；help/RUN_USAGE 说明组合允许、attempt1 only 与边界且无新 CLI 选项/parser 改动。C2 组合下 begin 在本次 reserve 成功后才调用且在 queue/start 行、attempt ledger 与 spawn 前；B2-only 仍在 loop 前 begin；reserve 用 runBudgetRequestId(runId,attempt) 且仅 ok:true && exitCode 0 继续；begin 保持 workspace=realpath(--dir)、baseline 完整 OID、sessionId=runId、taskPath 与 taskSha 绑定；reserve 拒绝时不得 begin、建 root/label/claim、写 queue/start/attempt ledger、spawn 或试候选，RunResult 只有带稳定 code 的 budget.error 且无 runEvidence，exit1；reserve 后 begin 失败须同 requestId 做 worst-case incomplete settle、active=null、exit2、无 queue/start/attempt ledger/spawn；证据模式 limit=1 无 fallback。C3 正常顺序先 settle 后 seal，各恰一次且 settle 前清 pending；所有成功 reserve 的 exit0/非0、quota/auth、timeout、spawn error、本地异常等覆盖；usage 只可依已验收 B1 的完成判定与 captureRunUsage：仅 tokens 且已知安全非负 total 可作 usage，缺/部分/非 tokens 由 gate 按 perRequestCap 最坏全额，不得用 capture/evidence 元数据、stdout/stderr、duration 或 estimate 猜 token；settle error/exceeded 仍只 seal 一次且停止候选/fail，seal 失败不得重试或覆盖、不得丢 budget、不得留 active；RunResult JSON 与 human 报告必须同时含原有 budget 与 runEvidence，形状不改，budget.attempts 的 requestId/charged/reason/exceeded/error 与账本相符；ok 仍为 runOk && evidenceGateOk，普通 fake 证据 unknown 时 ok=false/exit1，不能因有 budget 洗成 success。C4 外层 catch 先对 pending 做 completed:false、无 usage 的最坏结算，再 seal 一次并重抛；reserve 成功后 timeout、spawn error、quota/auth、receipt validation、local spawn exception、settle error、exceeded、seal failure 以及 begin-after-reserve 失败都不得留未结 active 或自动重试/fallback；正常 settle 前先清 pending 保证最多一次 reserve/一次 settle，不双扣；gate 拒绝结算/超限要 budgetStop/runOk=false，原样记录 error、不伪造清除；RUNNER_CAPTURE_MISSING_REASONS 的 budget-before/budget-after 只改诚实缺省说明、不得伪造这两角色；ledger 与 evidence root 可同普通父目录 sibling 共存，但 ledger 不得放 <root>/<label> 包内，也不得写进 clone 或改原件；无新增 supervisor/轮询/自动 clone。C5 核对新 tests/run-budget-evidence-runner.test.ts 30 个纯离线用例、旧 tests/run-evidence-runner.test.ts 仅同步旧互斥/help 断言且不弱化其它 guard；核对红→绿日志与三文件/全量自报绑定；C6 范围、task validate、check-return、commit、不 push/gate/merge、19 路径限制。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-11/criterion-evidence.md。 | docs/engineering/evidence/PF-STAGE-AUD-11/criterion-evidence.md |
| C5 | 全量检查复核、未验证、单包三选一与独立性。只读核对 final 回执、C5/C6 证据和已提交日志：新文件 tests/run-budget-evidence-runner.test.ts 30 个用例，new-combined-tests.log 为 tests 30 / pass 30 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 16298.166666 / NEW_TEST_EXIT=0；targeted-tests.log 为六文件 tests 213 / pass 213 / fail 0 / duration_ms 36063.782708 / TARGETED_EXIT=0；typecheck.log 与 docs-check.log 均为 exit0。red-before-green.log 只有 RED 14 个失败名、RED_EXIT=1 与 GREEN 213/213 摘要（GREEN 与 targeted 相同）；回执/ C5 所称 30 tests/6 pass/24 fail/duration_ms 11549.303417 须独立读回 /tmp/pf-run-budget-evidence-01-red-before.log 核实其是否含总结（起草时该外部文件 55,538 B，SHA-256 f7bbcfc0cf0e8dff1ddad7bd04e6f87f899469884ae98e0ed0f2df959b98b0b7）；不可把未出现在提交日志的汇总当提交内证据，若只存在外部日志要标出绑定限制。full-check-summary.log 为 tests 2410 / pass 2410 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 306265.806792 / FULL_EXIT=0；回执称首次被 120s 窗口截断后确认无残留进程再独占重跑，须独立读回 /tmp/pf-run-budget-evidence-01-full-check.log（162,944 B，SHA-256 d341aaebe7a277fc75819fe561133d88b8c8eff00e283f6fad3eab038148746c）与 /tmp/pf-run-budget-evidence-01-full-check-2.log（298,997 B，SHA-256 ebcc3b2fdcef987cab084b571f3923be3c92ef3fbc7952204d8b2115c2f6e995）以及 /tmp/pf-run-budget-evidence-01-check-return.log；截断输出（起草时 tests 1205 / pass 1134 / fail 0 / cancelled 71 / duration_ms 119002.836083）不是结论，也不得写成 builder 成功全量；要独立 ls/wc/sha256/tail/grep，检查日志是否绑定 cwd/commit/完整命令/显式 exit，缺绑定保留限制，不猜补。审核席不要求重跑 npm run check；若自愿重跑必须独占（OP-008）并原样记成功/失败/中断/权限，不并发。核对回执 ## 未验证 实值为“无”；如审计发现不成立应写 Findings/未验证，不得照抄。只审 PF-RUN-BUDGET-EVIDENCE-01 单包（E1-D 前台预算×证据组合离线片）：## Review conclusion 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致，不得 ACCEPTED_WITH_UNVERIFIED。写清本审计不认证整项 E1 已收口、真实模型/网络/凭据/官方账单/真实预算批准/provider/外部宿主、B4 或其它包，也不把普通 fake 的 evidence unknown 说成 success；是否接受/further gate 由 lead 裁量。核对 output_schema 14 节齐全与独立性记录，## 未验证 按实际缺项写，evidence 路径与 findings 每条可定位。证据 docs/engineering/evidence/PF-STAGE-AUD-11/verdict-and-limits.md。 | docs/engineering/evidence/PF-STAGE-AUD-11/verdict-and-limits.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

2026-12-23 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=auditor --tag=审计|证据|预算|封存|测试|失败|顺序|门禁|交付|验收 --limit=5 --json`（逐个 tag，exit 0）。operator.state=ok（12 条），project 命中 L-001，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。命中：审计/证据/预算/封存/测试/失败→OP-012；证据/交付→OP-006；预算/失败→OP-010、OP-011；封存/测试/顺序→OP-009；测试/失败/门禁→OP-008；测试→OP-003、L-001；失败→OP-005。注入 OP-012、OP-009、OP-008；其余 rejected；added=[]，未改账本/kit/GEN。

### OP-012 (hit: operator; tag 审计/证据/预算/封存/测试/失败)

- Rule: 把可回退的 begin 放在 reserve 成功之后、所有队列/启动副作用之前，外层 catch 必须先对未清 pending 做 `completed:false` 的无 usage 最坏结算再 seal/重抛；测试该分支时不要把 ledger 放进被 precheck 要求 clean 的 workspace（会在 reserve 前就失败），可用已存在但只读(0555) 的 evidence root 触发 begin 建目录失败，从而无需内部 hook 地覆盖 begin-after-reserve。
- Why: C2/C4 要独立核对 reserve→begin 顺序、begin 后失败的最坏结算、seal/重抛顺序与对应黑盒测试，不能只在回执里接受。
- Evidence: operator ledger OP-012；2026-12-23 lesson suggest --include-kit --role=auditor --tag=审计 --limit=5 --json

### OP-009 (hit: operator; tag 封存/测试/顺序)

- Rule: 临时锁文件必须在写 manifest 之后、读取最终快照/自验之前删除（finally 保留兜底），并用真实封存到 verify 的回归测试固定该顺序。
- Why: C3/C4 要核对 settle→seal、seal 恰一次、manifest 完整与失败不重试不覆盖；不能把摘要或写入当封存证据。
- Evidence: operator ledger OP-009；2026-12-23 lesson suggest --include-kit --role=auditor --tag=封存 --limit=5 --json

### OP-008 (hit: operator; tag 测试/失败/门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 要分清 builder 的截断、独占成功全量、外部日志与审核席是否重跑；若自愿重跑必须独占并如实记录中断。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=auditor --tag=门禁 --limit=5 --json

### Rejected

- OP-006: doc_impact 核对由既有 check-return/本审计 C2 直接完成，不修改文档影响机制。
- OP-010: 预算错误分层是已验收 B1/E1-C 依赖；本片不修改其语义，与 OP-012 重点重叠。
- OP-011: managed 生命周期属已验收 E1-C，本审计只读边界参照，不继续修改 managed。
- OP-003: git hook 安装不属于本审计动作。
- OP-005: 文档检查器实现经验不属于本只读审计。
- L-001: 跨入口复用/共享纯函数属实现侧，本审计只读复核，不写实现。

## Document impact

- Note: 本审计只新增本审计回执与证据文件，不改产品/设计文档、既有任务包、任务书、回执、证据或经验账本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 写入仅限 allowed_paths：docs/engineering/tasks/交付-PF-STAGE-AUD-11.md 与 docs/engineering/evidence/PF-STAGE-AUD-11/**；其它一切（含本任务包/书、PF-RUN-BUDGET-EVIDENCE-01 的 task/book/回执/源码/测试/证据/日志、B1/B2/E1-C 资料、main、worktree、docs/kit、配置、账本）只读。
- [ ] 审计必须自己执行命令；不得把 builder/lead 的回执、证据文件或日志摘要当本席独立复算，每条结论给 file:line 或完整 OID/commit、命令原文、退出码与关键输出。
- [ ] 退出码原样取得（形如 command; echo exit=$? 或先保存再看），不得被 head/tail/tee 一类管道吞掉；stdout/stderr 的失败分别记录。
- [ ] 不虚构、不涂改：读不到或未实际执行就写 unverified，不写 ACCEPTED_WITH_UNVERIFIED 之类合同外结论；不满足如实记 Findings 并按 C5 三选一，不越权修复、不放宽判据、不修改本任务包。
- [ ] 不 checkout/reset/stash/commit/push/gate，不在被审 worktree 写文件；权限不足、对象缺失、基线冲突时停下记 BLOCKED 或报告 lead。
- [ ] 不得把离线 fake executor/临时账本/本地估算说成真实模型/网络/账单；不得把普通证据 capture 的 unknown 改说成 success；不得把 DONE 或被审 C1–C6 的通过写成审计通过，不得把 builder 独占重跑日志当审计席或 lead 的独立重跑。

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
- Basis: 单包 E1-D 前台预算×证据组合 19 路径（3 src + 2 tests + 13 evidence + 回执）：核 S10→I→D、tree/clean、task/book canonical、19 路径 allowed/forbidden，读回 13 份证据/日志与回执，实跑 30 新测试、六文件 213 定向、typecheck/docs:check，逐条抽验 reserve→begin→queue/start→spawn→settle→seal、begin 失败 worst-case settle、attempt1/no fallback、unknown 不当 success 与核心未改；并核对全量 2410/2410 自报。时间为估算，不是新的调用、权限或花费授权。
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

- Receipt: docs/engineering/tasks/交付-PF-STAGE-AUD-11.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
