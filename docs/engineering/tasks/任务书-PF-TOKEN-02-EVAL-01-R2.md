---
title: "B4 R2 重设计：四题×两臂、以 R1 实测重算 caps 与分轮报告"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: ops
owner: evaluation-operator
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 8ebeb139155cf61fb75d917f119dbd68721d570b
authoring:
  seat: Astra
  output_ref: astra-01/PF-TOKEN-02-EVAL-01-R2/v1
  content_sha256: dbce09b44f44ed8e6d694c73b1c310c2fb71e2c2cf40cbb7e5f059cdc50a33e6
---

# Task book · PF-TOKEN-02-EVAL-01-R2 B4 R2 重设计：四题×两臂、以 R1 实测重算 caps 与分轮报告

> v2 按独立复核 REJECT Must-fix 修正：题量仍4×2；caps=total 720,000,000u / per-request 125,000,000u / 单臂已结算 70,000,000u / 单臂64请求；incomplete按125m固定最坏结算；真实budget-gate可用支出上界约595m。未签、未setup、未调用。


## Basic info

- Role: ops
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 8ebeb139155cf61fb75d917f119dbd68721d570b
- Read-only: no
- Allowed paths: docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md
- Forbidden paths: .git/**, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json, docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md, src/core/authoring.ts, src/core/authoring-source-evidence.ts, src/core/task-package.ts, src/core/brief.ts, src/core/contract-seal.ts, src/core/exec-contract.ts, src/core/e1-projection.ts, src/core/e1-preflight.ts, src/core/e1-originals.ts, src/core/e1-owner-record.ts, src/core/e1-owner-seal.ts, src/core/role-view.ts, src/core/budget-gate.ts, src/core/run-continue.ts, src/commands/auto.ts, src/commands/check-return.ts, src/commands/task.ts, src/commands/gate.ts, src/commands/doc.ts, plugin/**, skills/**, scripts/**, AGENTS.md, docs/DESIGN.md, tests/authoring.test.ts, tests/authoring-source-evidence.test.ts, tests/exec-contract.test.ts, tests/e1-projection.test.ts, tests/e1-preflight.test.ts, tests/e1-originals.test.ts, tests/e1-owner-record.test.ts, tests/e1-owner-seal.test.ts, tests/managed-job-cli.test.ts, tests/auto.test.ts, tests/mcp-server.test.ts, tests/task-package-core.test.ts, tests/role-view.test.ts, tests/budget-gate.test.ts, tests/run-continue.test.ts, docs/engineering/tasks/PF-E1-ORIGINALS-01.task.json, docs/engineering/tasks/任务书-PF-E1-ORIGINALS-01.md, docs/engineering/tasks/交付-PF-E1-ORIGINALS-01.md, docs/engineering/evidence/PF-E1-ORIGINALS-01/**, docs/engineering/tasks/PF-E1-OWNER-REASON-02.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-REASON-02.md, docs/engineering/tasks/交付-PF-E1-OWNER-REASON-02.md, docs/engineering/evidence/PF-E1-OWNER-REASON-02/**, docs/engineering/tasks/PF-E1-OWNER-RECORD-01.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-RECORD-01.md, docs/engineering/tasks/交付-PF-E1-OWNER-RECORD-01.md, docs/engineering/evidence/PF-E1-OWNER-RECORD-01/**, docs/engineering/tasks/PF-E1-OWNER-SEAL-01.task.json, docs/engineering/tasks/任务书-PF-E1-OWNER-SEAL-01.md, docs/engineering/tasks/交付-PF-E1-OWNER-SEAL-01.md, docs/engineering/evidence/PF-E1-OWNER-SEAL-01/**, docs/engineering/tasks/PF-E1-PREFLIGHT-01.task.json, docs/engineering/tasks/任务书-PF-E1-PREFLIGHT-01.md, docs/engineering/tasks/交付-PF-E1-PREFLIGHT-01.md, docs/engineering/evidence/PF-E1-PREFLIGHT-01/**, docs/engineering/tasks/PF-E1-PROJECTION-01.task.json, docs/engineering/tasks/任务书-PF-E1-PROJECTION-01.md, docs/engineering/tasks/交付-PF-E1-PROJECTION-01.md, docs/engineering/evidence/PF-E1-PROJECTION-01/**, docs/engineering/evidence/PF-E1-SOURCE-DRY-01/**, docs/engineering/tasks/PF-RUN-BUDGET-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md, docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md, docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**, docs/engineering/evidence/PF-STAGE-AUD-04/**, docs/engineering/tasks/PF-STAGE-AUD-04.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-04.md, docs/engineering/tasks/交付-PF-STAGE-AUD-04.md, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-01.md, .worktrees/**, .scratch/**, src/core/run-budget.ts, src/commands/run-budget.ts, tests/run.test.ts, tests/run-budget.test.ts, docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json, docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md, docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-01.md, docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md, docs/engineering/evidence/PF-RUN-EVIDENCE-01/**, docs/engineering/evidence/PF-RUN-BUDGET-01/**, docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json, docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md, docs/engineering/evidence/PF-RUN-EVIDENCE-02/**, docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json, docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md, docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md, docs/engineering/plans/PF-TOKEN-02-EVAL-01/PF-TOKEN-02-EVAL-01.lock.json, docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/**, src/**, tests/**, docs/engineering/evidence/PF-STAGE-AUD-01/**, docs/engineering/evidence/PF-STAGE-AUD-02/**, docs/engineering/evidence/PF-AUTHOR-ROLE-02/**, docs/engineering/evidence/PF-EXEC-BRIEF-01/**, docs/engineering/evidence/PF-RECEIPT-HELPER-01/**, docs/engineering/evidence/PF-TOKEN-02/**, docs/engineering/evidence/PF-BUDGET-GATE-01/**, docs/engineering/evidence/PF-RUN-CONTINUE-01/**, docs/engineering/tasks/PF-AUTHOR-ROLE-02.task.json, docs/engineering/tasks/任务书-PF-AUTHOR-ROLE-02.md, docs/engineering/tasks/交付-PF-AUTHOR-ROLE-02.md, docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json, docs/engineering/tasks/任务书-PF-EXEC-BRIEF-01.md, docs/engineering/tasks/交付-PF-EXEC-BRIEF-01.md, docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json, docs/engineering/tasks/任务书-PF-RECEIPT-HELPER-01.md, docs/engineering/tasks/交付-PF-RECEIPT-HELPER-01.md, docs/engineering/tasks/PF-TOKEN-02.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02.md, docs/engineering/tasks/交付-PF-TOKEN-02.md, docs/engineering/tasks/PF-BUDGET-GATE-01.task.json, docs/engineering/tasks/任务书-PF-BUDGET-GATE-01.md, docs/engineering/tasks/交付-PF-BUDGET-GATE-01.md, docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md, docs/engineering/tasks/PF-STAGE-AUD-01.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-01.md, docs/engineering/tasks/交付-PF-STAGE-AUD-01.md, docs/engineering/tasks/PF-STAGE-AUD-03.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-03.md, docs/engineering/tasks/PF-STAGE-AUD-02.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-02.md, docs/engineering/tasks/交付-PF-STAGE-AUD-02.md, docs/engineering/evidence/PF-STAGE-AUD-03/**, docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md, docs/engineering/tasks/PF-STAGE-AUD-05.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-05.md, docs/engineering/evidence/PF-STAGE-AUD-05/**, docs/engineering/tasks/交付-PF-STAGE-AUD-05.md, docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md, docs/engineering/tasks/PF-STAGE-AUD-06.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-06.md, docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md, docs/engineering/evidence/PF-RUN-CONTINUE-02/**, docs/engineering/tasks/PF-STAGE-AUD-07.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-07.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/**, docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-HARNESS-01.md, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md, docs/engineering/evidence/PF-STAGE-AUD-07/**, docs/engineering/tasks/交付-PF-STAGE-AUD-07.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**, docs/engineering/evidence/PF-STAGE-AUD-08/**, docs/engineering/tasks/PF-STAGE-AUD-08.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-08.md, docs/engineering/tasks/交付-PF-STAGE-AUD-08.md, docs/engineering/evidence/PF-STAGE-AUD-09/**, docs/engineering/tasks/PF-STAGE-AUD-09.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-09.md, docs/engineering/tasks/交付-PF-STAGE-AUD-09.md, docs/engineering/evidence/PF-RUN-BUDGET-02/**, docs/engineering/tasks/PF-RUN-BUDGET-02.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md, docs/engineering/evidence/PF-RUN-BUDGET-EVIDENCE-01/**, docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json, docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md, docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md, docs/engineering/evidence/PF-STAGE-AUD-10/**, docs/engineering/tasks/PF-STAGE-AUD-10.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-10.md, docs/engineering/tasks/交付-PF-STAGE-AUD-10.md, docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01-R2.md, docs/engineering/evidence/PF-STAGE-AUD-11/**, docs/engineering/tasks/PF-STAGE-AUD-11.task.json, docs/engineering/tasks/任务书-PF-STAGE-AUD-11.md, docs/engineering/tasks/交付-PF-STAGE-AUD-11.md
- Risk: L3

### Required reading

- skills/project-flow-builder/SKILL.md (ops/builder 角色边界与离线交付流程)
- AGENTS.md (角色、路径、交付、经验与硬规则)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-R2-2026-12-23.md (R2 新预算/approvalRef=LEAD-P3-BUDGET-R2-2026-12-23；720,000,000u 上限只用于 B4 重跑)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-2026-12-23-B4-R2-GO.md (B4先行的 tracked 授权；setup 责任为 lead/setup，ops只写activation（以复核后重签为准）)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness-2026-12-23.md (E3/E4 前件现状：B4 未闭合；R2 不是 B4 收口)
- docs/engineering/plans/next-phase-20261222/PLAN.md (§3.2 D1 / §3.3 D2 的依赖、预登记、验收与停止点)
- docs/engineering/plans/next-phase-20261222/PROPOSAL.md (§D B4 真实对照及 §H 前件与边界)
- docs/engineering/plans/next-phase-20261222/HANDOFF.md (旧有限对照与预算边界的历史背景（只读）)
- docs/engineering/review/审查-PF-TOKEN-02-EVAL-01-2026-12-23.md (R1 受限验收；8/8 截断、7/8 无回执、B4 未闭合)
- docs/engineering/review/审查-PF-TOKEN-02-EVAL-HARNESS-01-2026-12-23.md (已验收 eval harness 的边界与不可改范围)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md (R1 原预登记，caps/停止语义/旧池只读历史)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/预登记-PF-TOKEN-02-EVAL-01-R2.md (本 R2 预登记（lead 签后读只读冻结原字节；尚未签时本波草稿）)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/R2-EXECUTION-PLAN.md (R2 setup/lock/executor/relay/ledger 可执行冻结计划（修订版）)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/MANIFEST.json (四道沿用题的清单，task/book/grader 哈希)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs (外部行为 grader（不进 clone/prompt；SHA-256 754d0e0a… 不变）)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/** (T1–T4 原任务包与任务书（R2 完全沿用同字节）)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01/PF-TOKEN-02-EVAL-01.lock.json (R1 setup lock 只读；不得作为 R2 lock 或改写)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/models-eval.json (模型候选集与无 fallback 语义参照；R2 frozen/models-eval.json 是路径重定向副本，非 R1 同字节。)
- docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json (R1 任务包；只读参照)
- docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md (R1 任务书；只读参照)
- docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md (R1 回执：DONE_WITH_UNVERIFIED 与受限限制)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/results.json (R1 results：8 臂 budget_truncated、206 转发/214 尝试、217,976,136u)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/ledger.jsonl (R1 ledger 副本：206 reserve/settle、总 spent/remaining、active=null)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/metrics.json (R1 逐臂指标（只读；不能当 R2 数据）)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C4-budget.md (R1 停止触发/预算表与 R1 caps)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C1-preregistration.md (R1 lock/activation/prompts/setup 冻结先例)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C2-task-set-and-arms.md (R1 4题/2臂/隔离先例)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C5-evidence-and-report.md (R1 原始证据/verify/受限报告先例)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/activation.json (R1 activation：旧 approvalRef 与旧 ledger admitted=0，只读先例)
- docs/engineering/evidence/PF-TOKEN-02-EVAL-01/** (R1 全量证据（只读；不得写/改/重放）)
- src/core/eval-harness.ts (已验收 eval harness 核心；本 R2 不改)
- src/tools/eval-meter-proxy.ts (已验收 loopback 上游计量代理；不改)
- src/tools/eval-matrix.ts (已验收隔离矩阵 prepare/run；R2 使用同一 harness 不重写)
- src/tools/budget-gate.ts (已验收预算 gate CLI：reserve/settle/replay)
- src/core/budget-gate.ts (预算 ledger/semantics；不得修改)
- src/tools/run-evidence.ts (已验收证据包 verify CLI)
- src/core/run-budget.ts (已验收 usage/requestId 规则（只读）)
- src/core/run-evidence.ts (已验收 begin/seal I/O；R2 不改)
- src/commands/run-evidence.ts (已验收证据 I/O 服务)
- src/tools/receipt-helper.ts (回执预检 CLI)
- models.json (dsh-deepseek 当前模型映射（只读参考）)
- /private/tmp/pf-token-02-eval-01/results.json (R1 原始 results（只读 cap 分析）)
- /private/tmp/pf-token-02-eval-01/ledger.jsonl (R1 原始 ledger（只读 cap 分析）)
- /private/tmp/pf-token-02-eval-01/records/** (R1 214 条 request records：bodyBytes/reservation/rejectReason/usage（只读）)
- /private/tmp/pf-token-02-eval-01/run-evidence/** (R1 原始 run-evidence packs（只读；不覆盖）)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/PF-TOKEN-02-EVAL-01-R2.lock.json (R2 setup lock（尚未建；setup 后首调前必须存在并签）)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/** (R2 新 config/prepared-manifest/prompts/runtimes（setup 冻结）)

## Goals and non-goals

### Goal

在负责人明确 B4 先行授权与 720,000,000u 新池（approvalRef=LEAD-P3-BUDGET-R2-2026-12-23）内，按独立复核和 lead 拍板运行 R1 同一 4 题×2 臂（FULL_DISPATCH / ROLE_VIEW）共 8 臂。R2 caps：per-request 125,000,000u、单臂已结算 cap 70,000,000u、单臂 64 请求、总帽 720,000,000u；不设 harness 无法强制的单题 cap。预算语义以真实 budget-gate 为准：每次 reserve 须 remaining≥125,000,000u，累计 spent>595,000,000u 后不能再发起新请求（实际可用支出上界约595m）；8×70m=560m 只留35m 给尾请求超冲，单次 incomplete/缺 usage/非2xx/超时固定按125m结算，故不承诺8臂完成、不补跑、不自动R3、不把720m说成可线性用满。评估问题为描述性：哪些臂能在未触 cap 下到 harness 正常结束及其 grader、回执、token/cache、请求、本地估计和停止原因；不宣称臂优劣/显著、不外推、不称官方账单、不自行称B4收口。R2 用新 EVAL_ROOT 的 8 clones/prompts/runtime/lock/ledger/evidence；R1 只读分轮，无 cherry-pick。

### Non-goals

- 不新建/修改 eval harness、题包、grader、模型/工具/上下文/计价公式；不重定义 R1 结果或把 R1 8 臂的截断说成成功。
- 不新增或重分配旧池剩余 142,467,864u，不向旧 ledger 写、不重放旧已花账、不把 R2 新预算用于 C3/C5/C6 或其它任务。
- 不 cherry-pick，不补跑/只跑 R1 失败臂，不把 R1 通过臂或旧手工样本并入 R2；每臂 R2 只一次，不重答。
- 不把 R2 自判 B4 完整收口、C3/C5/C6、E3/E4 或完整 E1；不声称统计显著、普遍省钱/加速、官方账单或 served-model。
- 不自动续写/第二 invocation、不换模型、不自动重试；缺读数 unknown 不填 0/不编造；不隐去失败或超帽。
- 不修改 R1 原件/旧临时证据/其它任务/评审/账本/配置/docs；不 push/gate/merge；后续独立审与 lead 采纳不由 ops 代做。
- 不承诺8臂一定完成：R1全局均值外推约67.72m<70m但余量仅2.28m(3.3%)、且R1最高单臂均值×64≈90.8m>70m；真实budget-gate可用支出上界约595m，8×70m=560m只留35m给尾请求超冲，单次incomplete固定扣125m可提前触及全局停，后续arm可能not_run_global_stop；触帽如实记录，不因"想凑完整"追加、补跑或改cap。

## Work items

### C1. 预登记与 R2 setup 先于任何真实调用并可验证地冻结。固定作者观察 H=main 8ebeb139155cf61fb75d917f119dbd68721d570b / tree 49649063b786b95a05104c9c5b30f14795d30f53，正式施工用 lead setup 冻结的 PF_SETUP_OID。首次真实上游请求前必须已有：(a) lead 已落盘 B4 先行/720m 授权并按独立复核修正 setup 责任后重签本修订原字节（setup/lock 由 lead/setup 做，ops 只写 activation；旧签收不适用）；在 ops 不可写的 docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/PF-TOKEN-02-EVAL-01-R2.lock.json 与其 frozen/** 中记录新 R2 task/book/grader 哈希、EVAL_ROOT=/private/tmp/pf-token-02-eval-01-r2、EVAL_SOURCE_BASE=b2a25d567ec485b719eb5f4426d7b8f4795c12d2（与 R1 同）、8 个新独立 clean clone 的绝对路径/realpath/HEAD、8 个新 prompt/runtime 的绝对路径/字节/SHA-256、绝对 workdir、新 dispatchId、baseline、budget.approvalRef=LEAD-P3-BUDGET-R2-2026-12-23、新 caps（C4 全部）、模型/工具/权限/超时；不得把 R1 prompts/runtime/clones/lock 当 R2。R2 executor/relay 以 R2 副本和新路径冻结（pinned DSH 复制到 R2 EVAL_ROOT，run-dsh 只改文件头/DSH_PACKAGE_DIR，不依赖 R1 root；R2-only relay port，启动后 GET /healthz 必须 200 且 ok=true），config.proxy 四 caps 必须与 C4 一致。(b) ops 只在 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/activation.json 写 activation，引用 R2 lock 实际 SHA-256，记录首个请求前新 ledgerPath 不存在（尚无 admitted；admitted=0）；不得预建/写0字节 ledger，首调由 eval-matrix run 自动 init。(c) 首调用后不得改预登记、题面、baseline、prompt/runtime、判据、grader、caps 或臂定义，只可 appended deviations；若改变本质则作废/停报。(d) 答案/grader/expected diff 只在模型不可读 host 控制目录，不进 clone/prompt/env。R1 的全部预登记/lock/frozen/evidence/ledger 和 /private/tmp/pf-token-02-eval-01 必须保持原字节只读，R2 不复制或重放 R1 的可变账本/证据；每个 clone 的 node_modules 由 R2 私有目录复制为真实 gitignored 目录（非 symlink、非 R1）。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C1-preregistration.md。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C1-preregistration.md`

### C2. 同一 4 题、同一两臂、全 8 臂新轮各一次且公平；重核后不缩题。与 R1 相同的四题 task/book/manifest 原字节不得改动（docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/** 与 MANIFEST.json；T1 CSV 单行解析器、T2 JSONL 汇总 core+CLI、T3 统一 diff 统计、T4 flow task ids），同一隐藏 grader SHA-256 754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f、同一 R1 source baseline b2a25d567ec485b719eb5f4426d7b8f4795c12d2。题量仍为 4×2=8 臂：缩题/按 R1 结果挑任务会破坏多题覆盖或落入 cherry-pick，故不做。R2 在 /private/tmp/pf-token-02-eval-01-r2/clones/ 预先新建 8 个独立 clean、非 linked-worktree clone（T1-F,T1-V,T2-F,T2-V,T3-V,T3-F,T4-V,T4-F），各臂独立 HOME/DSH_HOME/session/输出；不自动 clone、不共享 common-dir。沿用固定顺序 T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F；8 臂全部在 R2 重新各跑一次（不补跑 R1 失败臂，不用 R1 通过臂当 R2 数据）。两臂同模型候选 deepseek-v4-flash（无 fallback；R2 的 frozen/models-eval.json 是独立副本，只把 executor 路径/任务说明重定向到 R2，非 R1 同字节；候选/参数同语义）、同工具/权限/超时/预算口径与 task/book，仅提示格式不同：FULL_DISPATCH 为 node src/cli.ts dispatch --task=<task> 的完整原始 stdout；ROLE_VIEW 为同一 task/book 与新 clone 的新 frozen runtime 经 exec-contract compile 再 role-view compile --role=builder 的原始 UTF-8 view（含 roleGuidance）；不手改。R2 全新生成 8 份 prompt/runtime 并记 bytes/SHA（因新 EVAL_ROOT/paths/approvalRef/dispatchId 必须重新生成，不能沿用 R1 prompt hash）。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C2-task-set-and-arms.md。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C2-task-set-and-arms.md`

### C3. 重定义的评价问题、观测、判分、诚实 unknown 与 R1/R2 分轮。R2 的主问题：在按 R1 实测重算的 caps 下，8 个预注册 arm 中哪些能在未触 cap 的情况下到 harness 自然结束，其冻结 grader 结果、回执、请求/费用和停止原因各是什么；描述性报告，不宣称某臂显著更优，不把 R1 的 4/8 当基线成功率，不把截断状态当任务成功。记录 R2 每次完整 prompt bytes/SHA（另报正文/envelope）、input/output tokens 与 cache_read/cache_creation、请求数/本地拒绝、重复读（无 trace read→unknown）、本地估计、机器 duration、人工 time、grader diff、回退率、receipt 三查/证据状态；unknown 不填0、不猜。receipt-helper findings、frontmatter/十节、check-return 分别报告；grader 由冻结隐藏 scorer 全断言+allowed/forbidden 判，不从 exit0/模型自报推断。R1 与 R2 分轮报告，不合并 n=16、不用 R2 替换 R1 失败臂、不 cherry-pick；不声称显著、普遍省钱/提速、官方账单或 served-model。最终报告须含全8臂（含失败/触帽）、R2 预算 committed/remaining 与分轮来源 hash；不得自称 B4 收口。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C3-metrics-and-scoring.md。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C3-metrics-and-scoring.md`

### C4. R2 新预算池、按 R1 实测重算的新 caps 与真实 budget-gate 停止。只用 approvalRef=LEAD-P3-BUDGET-R2-2026-12-23；新 independent ledger=/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl，totalCap=720,000,000u（¥7.20）。不得用旧池余142,467,864u，不向R1 ledger写/重放/复制旧账，不改旧cap。首调前 ledgerPath必须不存在，由 eval-matrix run 自动 init；不得setup建0字节/手动budget-gate init（否则LEDGER_EXISTS/LEDGER_EMPTY）。公式：reservationU=bodyBytes*300+maxTokens*1200（max_tokens=4096，常数4,915,200u）；完整usage charge=input*300+cache_read*6+cache_creation*300+output*1200。**incomplete/缺usage/非2xx/超时按 budget-gate 固定 perRequestCap=125,000,000u 最坏结算，不是reservationU**。R1数据（results/ledger副本与 /private/tmp/pf-token-02-eval-01/records/**）：214次=206转发+8本地拒绝，已结算217,976,136u；8/8 budget_truncated、globalStop=null；4臂达32请求(T2-F/T2-V/T3-V/T3-F)，第33次body约183,016–200,480B/59.8–65.1m，撞armRequestCap=32；T1-F/T4-V/T4-F下一body 271,619/281,741/323,657B，按公式推算reservation 86,400,900/89,437,500/102,012,300u（原record因超maxStoredBytes=266,667B截断，maxTokens=null、reservationU=null，三数不是原始实测）；T1-V next body251,046→原始reservation80,229,000u>旧80m。102,012,300u对应T4-F第20次尝试，不是第32请求。R1最高单臂已结算31,677,900u。R2 caps必须在config.proxy与lock一致：totalCap=720,000,000u；perRequestCap=125,000,000u（body容量400,282B；较R1最大323,657B多76,625B=23.7%，较推算最大reservation102,012,300多22,987,700=22.5%）；armSettledCapU=70,000,000u（按已结算，不含当前未结预占）；armRequestCap=64；全局最多8×64=512上游请求。R1全局均值1,058,136.58u/请求×64≈67,720,741u，距70m仅2,279,259u（3.3%）；R1最高单臂均值1,419,205u/请求×64≈90.8m>70m，故不保证完成。**真实budget-gate：remaining=totalCap-spent-activeReserved，每次reserve固定预占125,000,000u且要求remaining≥125,000,000u；eval-matrix每臂启动前亦同检。累计spent>720,000,000−125,000,000=595,000,000u后下一次reserve必INSUFFICIENT_REMAINING→global_cap_exhausted，实际可用支出上界约595,000,000u（最后已发出的预占可结算，但不能发新请求）。8×70m=560m相对595m只留35m给尾请求超冲；单臂最后一条在途/一次incomplete可结算125m，35m可能不够，后续arm可not_run_global_stop。不得把720m当线性可用，不得写8×70<720所以必完成。**不设harness不支持的单题cap。每次转发前必须R2 ledger reserve成功、settle immediately、active未清不下一请求；缺usage/非2xx/超时按上述固定125m。触发：单臂已结算≥70,000,000u、请求≥64或本次reservation>125,000,000u→只该臂budget_truncated、不转发越限请求、不再继续同臂，只有仍有下一臂且全局remaining足够才继续；全局remaining不足/INSUFFICIENT_REMAINING、认证/供应商额度错误、run-evidence证据不变量失败→全局停。若exit0/localRejected0但因刚达64次/70m被harness标budget_truncated，报告须区分自然结束撞边界与被拒截断。不重试、不补跑、不充值、不改cap；如实censored不自动补轮/不自动开R3。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C4-budget.md。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C4-budget.md`

### C5. 原始证据、独立 verify、全 8 臂 R2 新轮完整性与受限报告。每次 R2 invocation 在固定新 clone 开始前用 R2 新唯一 label 调已验收 run-evidence begin，结束后 seal 恰一次，保存实际 request、stdout/stderr 原始字节、final、budget-before/after、session-trace 与 manifest；缺失角色显式 missing/reason，不伪造 completion/outputComplete/usage。对每个 seal pack 独立从磁盘运行 node src/tools/run-evidence.ts verify --pack=<...> --json，至少要求 exit0 且 verification.status=verified；分析/汇总为派生件并引用 manifestSha256，不改写原始件，不拿源文件重验代替 verify；失败原样并停。8 臂都要有 R2 自己的原始证据与状态；单臂 budget_truncated 允许，但不能用 R1 证据/旧标签补缺。可使用已验收 PF-RUN-CONTINUE-01 对显式结构化观察做只读判定；无结构化观察即 unknown/stop、本试验不自动续写给第二 invocation。最终 R2 报告必须含全8 臂逐题×臂原始表（状态/grader/回执三查/prompt bytes/token+cache/重复读/请求数/本地估计/时间/缺失）、两臂描述汇总、预算实际 committed/remaining、数据来源+限制；R1 与 R2 分节，不混样本，不外推，不自称 B4 通过/完整多题/官方账单/served-model；仅交付证据与报告，B4 收口留独立审阅/lead 采纳。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C5-evidence-and-report.md。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C5-evidence-and-report.md`

### C6. 范围、交付门与 R2 自检。本 R2 只允许写 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/** 与 docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md；不改源码、测试、配置、已验收 harness、四题 task/book、grader、R1 任务/证据/评审/账本、R2 预登记/lock/frozen 或任何其它任务/系统。相对 lead 冻结的 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 只出现上述 allowed 普通文件，git diff --check 为0、无重命名/二进制/符号链接/依赖变更。完成全部8次安排调用（或按停止规则记录未完成）并产出 R2 的原始 manifest、report、metrics.json/等价表后：node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --json exit0；npm run typecheck、npm run docs:check、npm run check 全 exit0 并记实际数字（check须独占）；本 R2 回执经 check-return 与 receipt-helper check exit0；补实际 R2 budget committed 与未验证项；本地提交、不 push、不 gate、不 merge。任何前置不满足、触帽、预算/安全/证据失败停报 lead，不扩写集、不补跑、不改 cap；不得把本 R2 说成 B4 已收口、C3/C5/C6、真宿主/模型或其它预算验收。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C6-delivery.md。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C6-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 预登记与 R2 setup 先于任何真实调用并可验证地冻结。固定作者观察 H=main 8ebeb139155cf61fb75d917f119dbd68721d570b / tree 49649063b786b95a05104c9c5b30f14795d30f53，正式施工用 lead setup 冻结的 PF_SETUP_OID。首次真实上游请求前必须已有：(a) lead 已落盘 B4 先行/720m 授权并按独立复核修正 setup 责任后重签本修订原字节（setup/lock 由 lead/setup 做，ops 只写 activation；旧签收不适用）；在 ops 不可写的 docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/PF-TOKEN-02-EVAL-01-R2.lock.json 与其 frozen/** 中记录新 R2 task/book/grader 哈希、EVAL_ROOT=/private/tmp/pf-token-02-eval-01-r2、EVAL_SOURCE_BASE=b2a25d567ec485b719eb5f4426d7b8f4795c12d2（与 R1 同）、8 个新独立 clean clone 的绝对路径/realpath/HEAD、8 个新 prompt/runtime 的绝对路径/字节/SHA-256、绝对 workdir、新 dispatchId、baseline、budget.approvalRef=LEAD-P3-BUDGET-R2-2026-12-23、新 caps（C4 全部）、模型/工具/权限/超时；不得把 R1 prompts/runtime/clones/lock 当 R2。R2 executor/relay 以 R2 副本和新路径冻结（pinned DSH 复制到 R2 EVAL_ROOT，run-dsh 只改文件头/DSH_PACKAGE_DIR，不依赖 R1 root；R2-only relay port，启动后 GET /healthz 必须 200 且 ok=true），config.proxy 四 caps 必须与 C4 一致。(b) ops 只在 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/activation.json 写 activation，引用 R2 lock 实际 SHA-256，记录首个请求前新 ledgerPath 不存在（尚无 admitted；admitted=0）；不得预建/写0字节 ledger，首调由 eval-matrix run 自动 init。(c) 首调用后不得改预登记、题面、baseline、prompt/runtime、判据、grader、caps 或臂定义，只可 appended deviations；若改变本质则作废/停报。(d) 答案/grader/expected diff 只在模型不可读 host 控制目录，不进 clone/prompt/env。R1 的全部预登记/lock/frozen/evidence/ledger 和 /private/tmp/pf-token-02-eval-01 必须保持原字节只读，R2 不复制或重放 R1 的可变账本/证据；每个 clone 的 node_modules 由 R2 私有目录复制为真实 gitignored 目录（非 symlink、非 R1）。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C1-preregistration.md。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C1-preregistration.md |
| C2 | 同一 4 题、同一两臂、全 8 臂新轮各一次且公平；重核后不缩题。与 R1 相同的四题 task/book/manifest 原字节不得改动（docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/** 与 MANIFEST.json；T1 CSV 单行解析器、T2 JSONL 汇总 core+CLI、T3 统一 diff 统计、T4 flow task ids），同一隐藏 grader SHA-256 754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f、同一 R1 source baseline b2a25d567ec485b719eb5f4426d7b8f4795c12d2。题量仍为 4×2=8 臂：缩题/按 R1 结果挑任务会破坏多题覆盖或落入 cherry-pick，故不做。R2 在 /private/tmp/pf-token-02-eval-01-r2/clones/ 预先新建 8 个独立 clean、非 linked-worktree clone（T1-F,T1-V,T2-F,T2-V,T3-V,T3-F,T4-V,T4-F），各臂独立 HOME/DSH_HOME/session/输出；不自动 clone、不共享 common-dir。沿用固定顺序 T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F；8 臂全部在 R2 重新各跑一次（不补跑 R1 失败臂，不用 R1 通过臂当 R2 数据）。两臂同模型候选 deepseek-v4-flash（无 fallback；R2 的 frozen/models-eval.json 是独立副本，只把 executor 路径/任务说明重定向到 R2，非 R1 同字节；候选/参数同语义）、同工具/权限/超时/预算口径与 task/book，仅提示格式不同：FULL_DISPATCH 为 node src/cli.ts dispatch --task=<task> 的完整原始 stdout；ROLE_VIEW 为同一 task/book 与新 clone 的新 frozen runtime 经 exec-contract compile 再 role-view compile --role=builder 的原始 UTF-8 view（含 roleGuidance）；不手改。R2 全新生成 8 份 prompt/runtime 并记 bytes/SHA（因新 EVAL_ROOT/paths/approvalRef/dispatchId 必须重新生成，不能沿用 R1 prompt hash）。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C2-task-set-and-arms.md。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C2-task-set-and-arms.md |
| C3 | 重定义的评价问题、观测、判分、诚实 unknown 与 R1/R2 分轮。R2 的主问题：在按 R1 实测重算的 caps 下，8 个预注册 arm 中哪些能在未触 cap 的情况下到 harness 自然结束，其冻结 grader 结果、回执、请求/费用和停止原因各是什么；描述性报告，不宣称某臂显著更优，不把 R1 的 4/8 当基线成功率，不把截断状态当任务成功。记录 R2 每次完整 prompt bytes/SHA（另报正文/envelope）、input/output tokens 与 cache_read/cache_creation、请求数/本地拒绝、重复读（无 trace read→unknown）、本地估计、机器 duration、人工 time、grader diff、回退率、receipt 三查/证据状态；unknown 不填0、不猜。receipt-helper findings、frontmatter/十节、check-return 分别报告；grader 由冻结隐藏 scorer 全断言+allowed/forbidden 判，不从 exit0/模型自报推断。R1 与 R2 分轮报告，不合并 n=16、不用 R2 替换 R1 失败臂、不 cherry-pick；不声称显著、普遍省钱/提速、官方账单或 served-model。最终报告须含全8臂（含失败/触帽）、R2 预算 committed/remaining 与分轮来源 hash；不得自称 B4 收口。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C3-metrics-and-scoring.md。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C3-metrics-and-scoring.md |
| C4 | R2 新预算池、按 R1 实测重算的新 caps 与真实 budget-gate 停止。只用 approvalRef=LEAD-P3-BUDGET-R2-2026-12-23；新 independent ledger=/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl，totalCap=720,000,000u（¥7.20）。不得用旧池余142,467,864u，不向R1 ledger写/重放/复制旧账，不改旧cap。首调前 ledgerPath必须不存在，由 eval-matrix run 自动 init；不得setup建0字节/手动budget-gate init（否则LEDGER_EXISTS/LEDGER_EMPTY）。公式：reservationU=bodyBytes*300+maxTokens*1200（max_tokens=4096，常数4,915,200u）；完整usage charge=input*300+cache_read*6+cache_creation*300+output*1200。**incomplete/缺usage/非2xx/超时按 budget-gate 固定 perRequestCap=125,000,000u 最坏结算，不是reservationU**。R1数据（results/ledger副本与 /private/tmp/pf-token-02-eval-01/records/**）：214次=206转发+8本地拒绝，已结算217,976,136u；8/8 budget_truncated、globalStop=null；4臂达32请求(T2-F/T2-V/T3-V/T3-F)，第33次body约183,016–200,480B/59.8–65.1m，撞armRequestCap=32；T1-F/T4-V/T4-F下一body 271,619/281,741/323,657B，按公式推算reservation 86,400,900/89,437,500/102,012,300u（原record因超maxStoredBytes=266,667B截断，maxTokens=null、reservationU=null，三数不是原始实测）；T1-V next body251,046→原始reservation80,229,000u>旧80m。102,012,300u对应T4-F第20次尝试，不是第32请求。R1最高单臂已结算31,677,900u。R2 caps必须在config.proxy与lock一致：totalCap=720,000,000u；perRequestCap=125,000,000u（body容量400,282B；较R1最大323,657B多76,625B=23.7%，较推算最大reservation102,012,300多22,987,700=22.5%）；armSettledCapU=70,000,000u（按已结算，不含当前未结预占）；armRequestCap=64；全局最多8×64=512上游请求。R1全局均值1,058,136.58u/请求×64≈67,720,741u，距70m仅2,279,259u（3.3%）；R1最高单臂均值1,419,205u/请求×64≈90.8m>70m，故不保证完成。**真实budget-gate：remaining=totalCap-spent-activeReserved，每次reserve固定预占125,000,000u且要求remaining≥125,000,000u；eval-matrix每臂启动前亦同检。累计spent>720,000,000−125,000,000=595,000,000u后下一次reserve必INSUFFICIENT_REMAINING→global_cap_exhausted，实际可用支出上界约595,000,000u（最后已发出的预占可结算，但不能发新请求）。8×70m=560m相对595m只留35m给尾请求超冲；单臂最后一条在途/一次incomplete可结算125m，35m可能不够，后续arm可not_run_global_stop。不得把720m当线性可用，不得写8×70<720所以必完成。**不设harness不支持的单题cap。每次转发前必须R2 ledger reserve成功、settle immediately、active未清不下一请求；缺usage/非2xx/超时按上述固定125m。触发：单臂已结算≥70,000,000u、请求≥64或本次reservation>125,000,000u→只该臂budget_truncated、不转发越限请求、不再继续同臂，只有仍有下一臂且全局remaining足够才继续；全局remaining不足/INSUFFICIENT_REMAINING、认证/供应商额度错误、run-evidence证据不变量失败→全局停。若exit0/localRejected0但因刚达64次/70m被harness标budget_truncated，报告须区分自然结束撞边界与被拒截断。不重试、不补跑、不充值、不改cap；如实censored不自动补轮/不自动开R3。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C4-budget.md。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C4-budget.md |
| C5 | 原始证据、独立 verify、全 8 臂 R2 新轮完整性与受限报告。每次 R2 invocation 在固定新 clone 开始前用 R2 新唯一 label 调已验收 run-evidence begin，结束后 seal 恰一次，保存实际 request、stdout/stderr 原始字节、final、budget-before/after、session-trace 与 manifest；缺失角色显式 missing/reason，不伪造 completion/outputComplete/usage。对每个 seal pack 独立从磁盘运行 node src/tools/run-evidence.ts verify --pack=<...> --json，至少要求 exit0 且 verification.status=verified；分析/汇总为派生件并引用 manifestSha256，不改写原始件，不拿源文件重验代替 verify；失败原样并停。8 臂都要有 R2 自己的原始证据与状态；单臂 budget_truncated 允许，但不能用 R1 证据/旧标签补缺。可使用已验收 PF-RUN-CONTINUE-01 对显式结构化观察做只读判定；无结构化观察即 unknown/stop、本试验不自动续写给第二 invocation。最终 R2 报告必须含全8 臂逐题×臂原始表（状态/grader/回执三查/prompt bytes/token+cache/重复读/请求数/本地估计/时间/缺失）、两臂描述汇总、预算实际 committed/remaining、数据来源+限制；R1 与 R2 分节，不混样本，不外推，不自称 B4 通过/完整多题/官方账单/served-model；仅交付证据与报告，B4 收口留独立审阅/lead 采纳。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C5-evidence-and-report.md。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C5-evidence-and-report.md |
| C6 | 范围、交付门与 R2 自检。本 R2 只允许写 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/** 与 docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md；不改源码、测试、配置、已验收 harness、四题 task/book、grader、R1 任务/证据/评审/账本、R2 预登记/lock/frozen 或任何其它任务/系统。相对 lead 冻结的 PF_SETUP_OID，git -c core.quotePath=false diff --name-status --no-renames 只出现上述 allowed 普通文件，git diff --check 为0、无重命名/二进制/符号链接/依赖变更。完成全部8次安排调用（或按停止规则记录未完成）并产出 R2 的原始 manifest、report、metrics.json/等价表后：node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --json exit0；npm run typecheck、npm run docs:check、npm run check 全 exit0 并记实际数字（check须独占）；本 R2 回执经 check-return 与 receipt-helper check exit0；补实际 R2 budget committed 与未验证项；本地提交、不 push、不 gate、不 merge。任何前置不满足、触帽、预算/安全/证据失败停报 lead，不扩写集、不补跑、不改 cap；不得把本 R2 说成 B4 已收口、C3/C5/C6、真宿主/模型或其它预算验收。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C6-delivery.md。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/C6-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅 R2 新批准池/四题×两臂；ops 只写 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/** 与交付回执，不改源/题/harness/grader/R1/预登记/lock/frozen。
- Transactions and side effects: 新 EVAL_ROOT、8独立clean clone、新prompts/runtimes/lock/ledger/证据路径；首战前ledgerPath必须不存在，由eval-matrix run自动init（不得手动建0字节/不得用budget-gate init）。按固定顺序8臂各一次。
- Idempotency and concurrency: 固定顺序逐臂串行；每个固定 clone 只一次 invocation；固定新 label/requestId；不复用 R1；不得同 arm 重跑；不补跑、不自动 R3。
- Rejection paths: 输入/哈希/基线/clone/prompt/healthz/ledger前置任一失败在首调前停；reserve 拒绝/超预算/label 重用/证据失败原样记录并停；arm cap/per-request只该臂 budget_truncated，全局不足→global_cap_exhausted。
- Red lines: totalCap720m；per-request125m；armSettled70m；armRequest64；全局≤512；每次reserve需remaining≥125m，累计spent>595m不能再发新请求；incomplete/缺usage/非2xx/超时按125m固定最坏结算；不动R1；不 cherry-pick；不承诺8臂完成；不把本地估计说成官方账单；不自行宣称B4收口。

## Experience

### Search record

2026-12-23 在本仓 cwd 再次只读三源检索（role=ops；tag=预算/账本/预算重算/证据/回执/门禁/测试/重试/封存/对照/预登记，逐 tag --limit=5 --json，exit0）。operator.state=ok（12条），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不写成“无匹配”）。命中：预算/账本→OP-010/OP-011/OP-012；证据→OP-006/OP-012；回执→OP-006/L-002；门禁→OP-008；测试→OP-003/OP-008/OP-009/OP-012/L-001；封存→OP-009/OP-012；重试/对照/预登记无命中。注入 OP-008、OP-009、OP-010；其余 rejected；added=[]，未改账本/kit/GEN。

### OP-008 (hit: operator; tag 门禁/并发)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C6 要求最终全量 check；真实评估本身也串行，避免算力/缓存/会话污染。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=ops --tag=门禁/并发

### OP-009 (hit: operator; tag manifest/封存/真实)

- Rule: 临时锁文件必须在写 manifest 之后、读取最终快照/自验之前删除（finally 保留兜底），并用真实封存到 verify 的回归测试固定该顺序。
- Why: C5 每次调用要 seal 原始证据后独立 verify，且不伪造缺失角色/不可信自报。
- Evidence: operator ledger OP-009；2026-12-23 lesson suggest --include-kit --role=ops --tag=manifest/封存

### OP-010 (hit: operator; tag 预算/账本)

- Rule: 输入与账本预检失败用 RunInputError（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 RunResult.budget（ok=false、CLI exit 1、保留 budget.error.code 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。
- Why: C4 要区分预算预检/触帽等输入或运行期失败并按硬帽停止；不能把触帽写成成功或用默认额度补齐。
- Evidence: operator ledger OP-010；2026-12-23 lesson suggest --include-kit --role=ops --tag=预算/账本

### Rejected

- OP-002: warning 的 stderr 消费者属于实现侧；本评估不新增 warning 代码。
- OP-003: git hook 安装不在本评估范围。
- OP-005: 文档检查器实现不在本评估范围。
- OP-006: doc_impact 机制不涉及本评估；实际报告采用预登记/证据合同。
- OP-007: dev-server HMR ignore 与本评估无关。
- L-001: 共享纯函数做法是产品实现侧；本评估只读复用已验收工具，不新建判定。
- L-002: unknown/拒绝集中分类已在已验收 run-continue/tool 中；本评估只按预登记记录 unknown，不新写分类器。
- OP-011: managed job/可恢复生命周期的预算元数据接线属产品实现侧；R2 只读复用已验收 eval-matrix/budget-gate，不改 lifecycle/reducer。
- OP-012: reserve 后 begin 最坏结算的 runner 实现/黑盒测试方法属产品侧；R2 不新增 runner/故障注入，不改已验收 harness。

## Document impact

- Note: 只新增本 R2 评估证据与回执；R2 预登记、lock、frozen、task/book 在 lead setup 只读冻结，不改产品/设计文档、既有 R1 任务/证据/回执/评审/账本、经验账本或配置。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 预算只能是 R2 新批准池：approvalRef=LEAD-P3-BUDGET-R2-2026-12-23、totalCap=720,000,000u、perRequestCap=125,000,000u、单臂已结算70,000,000u且≤64请求、全局≤512请求（4题×2臂×64）；不设 harness 无法强制的单题cap；真实budget-gate每次reserve须remaining≥125,000,000u，累计spent>595,000,000u后不能发新请求；incomplete/缺usage/非2xx/超时按125,000,000u固定最坏结算；不预建/手动init ledger（首调前ledgerPath不存在，由eval-matrix run自动init），不充值/不改cap，不写R1 ledger。
- [ ] 仅在 R2 预登记、lead 签收、R2 setup lock/frozen、8 新 clone/prompt/runtime/lock、新 ledger 的首调前条件都满足后才可真实调用；缺一项不得以试一次为由调用。
- [ ] 必须 R2 8 臂全部新跑一次；禁止 cherry-pick、只补 R1 失败臂、复用 R1 样本或并入 R1/R2 统计；每臂一次 invocation，不自动重试/不换模型。
- [ ] 只写 allowed_paths；不改 prereg/task/book、已验收 harness、四题/grader、R1 任何文件、源码/测试/配置、其它任务/证据/评审/账本；不 push、不 gate、不 merge。
- [ ] 单臂触帽或预占超限只该臂 budget_truncated：不真正转发越限请求、不再给该臂发请求；全局总帽不足/认证/供应商额度/证据不变量失败才全局停；不得把单臂失败记全局失败或偷偷重试。
- [ ] 缺读数必须 unknown，不能填0/靠提示长度或时长猜；local estimate 不是官方账单/served-model；不得用旧手工/旧 R1 数据充当 R2 数据。
- [ ] 不把 R2 说成 B4 已验收、C3/C5/C6、E1/E3/E4 完成；R2 仅交付证据和报告，B4 收口由独立审阅和 lead 决定。
- [ ] grader/expected diff/答案只在模型不可读 host 控制目录，不进 clone/prompt/env；lock 只存哈希；不得修改/复制 grader 到 clone。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: node src/cli.ts task validate ... --json；npm run typecheck；npm run docs:check；npm run check（独占）；git diff --check；check-return / receipt-helper check。
- Unit/integration: 每个 R2 arm 依固定 prompt 执行后手动独立 verify run-evidence pack；grader JSON 计分；原始 counts/duration 写入报告；所有 exit 原样。
- Negative cases: 输入/账簿/哈希错误必须首调前 exit2 无 stack；已有 ledger→LEDGER_EXISTS、空文件→LEDGER_EMPTY、remaining<125m→INSUFFICIENT_REMAINING/global_cap_exhausted；reserve 拒/触 arm cap 只该臂 budget_truncated 不转发。
- Unverified: 真模型/网络/凭据/DSH宿主/provider/session、官方账单/served-model、真实跨平台均未覆盖；不承诺8臂完成；B4收口不由此包自判。

## 派单预算

- Effective minutes: 240
- Extension minutes: 180
- Source: package
- Confidence: medium
- Basis: R2 4题×2臂8次新真实调用、最多每臂64次（全局≤512）；需要先新 freeze/8 clones/prompt/runtime/lock 和报告，不是自主追加预算；预算上限720,000,000u，fail免补跑。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: 512 / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否重签按复核修订的 B4 R2，并在 lead 修正 setup 责任、setup/lock 完整后允许 ops 执行？
- options: （A）签收 v2 并进入 lead/setup 的 setup；（B）要求继续改写 caps/停止规则后再审。
- recommendation: A：70m+125m per-request+720m总帽+64请求；真实budget-gate可用支出上界约595m，仍有不保证8臂完成的边界。
- consequence: 签收后只可进入 setup；首调前仍需 lead 明示执行起点；不改变旧 R1、不自动开 R3。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations

