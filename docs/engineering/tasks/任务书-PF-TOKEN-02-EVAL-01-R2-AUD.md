---
title: "B4 R2 独立只读验收：0/8 自然结束、T2-F unknown 证据与 T4-F 未运行的受限结果"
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
verified_against: 9e676323973c41ea10025dcb8c2ed3b05cb88b03
authoring:
  seat: Astra
  output_ref: astra-01/PF-TOKEN-02-EVAL-01-R2-AUD/v1
  content_sha256: aaaefce0df82aa38e058d394ca7c80fa3428a8292dfd3ace3278fe5963dbc8db
---

# Task book · PF-TOKEN-02-EVAL-01-R2-AUD B4 R2 独立只读验收：0/8 自然结束、T2-F unknown 证据与 T4-F 未运行的受限结果

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 9e676323973c41ea10025dcb8c2ed3b05cb88b03
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2-AUD.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**, docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**, docs/engineering/evidence/PF-CLI-LOOP-01-AUD/**, docs/engineering/evidence/PF-CLI-LOOP-01/**, docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01-R2.md, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md, docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2-AUD.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01-R2-AUD.md, docs/engineering/tasks/PF-CLI-LOOP-01-AUD.task.json, docs/engineering/tasks/任务书-PF-CLI-LOOP-01-AUD.md, docs/engineering/tasks/交付-PF-CLI-LOOP-01-AUD.md, docs/engineering/tasks/PF-CLI-LOOP-01.task.json, docs/engineering/tasks/任务书-PF-CLI-LOOP-01.md, docs/engineering/tasks/交付-PF-CLI-LOOP-01.md, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json
- Risk: L3

### Required reading

- AGENTS.md (角色、写入边界与硬规则)
- skills/project-flow-auditor/SKILL.md (独立审计、结论三选一、证据和回执格式)
- docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json (原 R2 合同 C1–C6、allowed/forbidden、delivery)
- docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01-R2.md (原 R2 正式任务书与判据全文)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/预登记-PF-TOKEN-02-EVAL-01-R2.md (预登记问题、caps、停止与首调前条件)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/R2-EXECUTION-PLAN.md (setup/lock/activation/首调和证据计划)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/PF-TOKEN-02-EVAL-01-R2.lock.json (冻结路径、哈希、caps 与 8 臂配置)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/LEAD-SIGN-2026-12-23.md (R2 v2 签收/修订后授权与 setup 责任)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-2026-12-23-B4-R2-GO.md (负责人 B4 先行与 720m 授权边界)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-R2-2026-12-23.md (预算决定与不得扩用到 C3/C5/C6)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/config.json (实际 caps、runOrder 与 config.proxy)
- docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/frozen/prepared-manifest.json (frozen 路径/字节/哈希与 run label)

## Goals and non-goals

### Goal

对 B4 R2 PF-TOKEN-02-EVAL-01-R2 已交付的 branch pf-token-02-eval-01-r2-setup @ D=b08bd629d3d9b3a9939b290d650830c03add0678（父 S=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6）做独立只读验收：逐条对照原任务 C1–C6、预登记与冻结/授权，亲自复算 8 臂结果、ledger 预算与停止、7 个 run-evidence verify 的全部 findings、grader、回执和写集，重跑 D worktree 的 check-return（base=S）；判断 0/8 自然结束、T2-F unknown/缺 usage、T4-F not_run_global_stop 对结论的影响。只读 D，只写本 AUD 的证据与回执，结论三选一交 lead。不得把 R2 写成 B4 收口或 C3/C5/C6/E3/E4 通过，不调用真实模型/网络。

### Non-goals

- 不改 D/main 实现、测试、文档、原任务/回执/证据、原 R2 ledger/run-evidence/grader 或任何被审文件；本审计只读，不返修代码。
- 不重新调用 eval-matrix 或 B4 R2，不发起真实模型/宿主/网络请求，不改 cap/预算、不补跑、不伪造缺失第 8 臂。
- 不审 E4、C3/C5/C6、E3 实现或 B4 完整收口；不得把 R2 受限结果当 B4 通过，也不为这些范围新增验收门槛。
- 不 commit/push/gate/merge，不创建/切换 worktree，不 checkout/reset/stash；只写本 AUD 的 evidence 与回执。

## Work items

### C1. 基线、被审对象与原 C1 的冻结/首调前顺序。以 lead 在 main 上提交本 AUD task/book 的 setup baseline 为准（作者起草观察 main=9e676323973c41ea10025dcb8c2ed3b05cb88b03，tree=8d771675dc7e1376c32c33c9478786f8b924e12e）；实读回本任务/任务书、原 PF-TOKEN-02-EVAL-01-R2 task/book（C1–C6）、预登记、R2-EXECUTION-PLAN、R2 lock、LEAD-SIGN、授权决定及 D 的交付回执。固定被审对象是 branch pf-token-02-eval-01-r2-setup 的 D=b08bd629d3d9b3a9939b290d650830c03add0678，唯一父 S=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6；用 git show -s --format='%H %P %s' / rev-parse D^{tree} 独立核直系父与树。读 `.worktrees/pf-token-02-eval-01-r2-setup` 的 HEAD=D 与 tracked 工作树 clean；D/父/树/干净只读根任一不可核实记 BLOCKED，不得拿 main 或重造对象替代。对照原 C1 核：R2 新授权/setup 是否先于首调、lead 是否按复核改签（旧 REJECT 签收不算）；以 sha256/bytes 实算对照 lock 中 R2 task/book、pre-registration、grader、EVAL_ROOT=`/private/tmp/pf-token-02-eval-01-r2`、EVAL_SOURCE_BASE=`b2a25d567ec485b719eb5f4426d7b8f4795c12d2`、config 四 caps；读 activation.json 的 lock SHA、首调前 ledger 不存在/admitted=0 与 `ledger.jsonl` 的首行 init 证据。核 8 clone 路径/realpath/HEAD 来自 lock/preflight（它们是运行后可能被模型改动的，不能要求现在 clean）；R2 路径/executor/relay 不依赖 R1 可变 root，R1 只作只读基线与分区来源；未证明的历史事项列 unverified，不编造。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C1-baseline-and-freeze.md`

### C2. 原 C2 的真实题组、两臂、公平与严格 R2 新跑。独立对照 R1 与 R2 frozen：同四题 T1–T4 的 task/book/MANIFEST 原字节、同隐藏 grader SHA-256 `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`、同 source baseline b2a25…、同模型候选/工具/权限/超时/预算口径；FULL_DISPATCH 与 ROLE_VIEW 只差提示格式（含 roleGuidance），不手改。核 8 个新 clone 是 R2 私有真实目录、路径/realpath 互异且非 linked-worktree、无共享 common-dir；8 份 prompt/runtime 为 R2 新生成并与 lock / prepared-manifest / run 结果哈希一致，不使用 R1 prompt/runtime。检查固定顺序 T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F 与结果时间线，核 7 臂各仅一份一次 invocation 的 R2 新 label/begin/seal，无重试、重答、补跑、换模型或 cherry-pick；T4-F 必须核为 `not_run_global_stop`、没有伪造 pack/grader/回执，不把预注册缺席当完成。此项判的是过程和可比性，不以题面答案或 grader 成功与否代替证据。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C2-arms-fidelity.md`

### C3. 原 C3 的全部 8 臂结果、描述性问题、指标、grader、回执与诚实 unknown，逐项独立复算。以 D 的 results.json、metrics.json（仅派生索引，不是权威）、ledger.jsonl、七份 grader JSON（有则）、receipt-checks、七份 run-evidence verify 与本席重算为据；不全抄 ops 汇总。Ops 自报（须验证）：0/8 自然结束；7 已执行臂 grader 7/7 pass；6 臂 budget_truncated、T4-V global_stopped、T4-F not_run_global_stop；T2-F HTTP 502/incomplete 且 usage/tokens unknown；7 个 pack 中 6 个 verify exit0，T2-F verify exit1/unknown；7/7 已执行臂无 allowed/forbidden 越界；仅 T3-V 三查严格全绿、5 臂有回执。必须输出全 8 臂逐题×臂表：状态/是否触帽或自然结束、grader 断言+diff 路径、receipt 三查（缺为何缺）、prompt bytes/SHA（正文与 envelope）、input/output/cache_read/cache_creation、upstream requests/local rejects、去重读（无 trace 即 unknown）、本地估计 u、机器 duration、人工 time、缺失/停止原因；拒绝把 unknown 填 0，不把 grader pass 当自然完成或把 `not-run` 当 pass。复核总数与逐臂相加、local estimate 与 ledger committed 的差异、R1/R2 分轮不混 n，并判断这些结果对 R2 描述性问题与 B4 收口含义（不得擅自判 B4 收口）。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-outcomes-metrics-and-grader.md`

### C4. 原 C4 的新预算池、caps、逐请求 ledger 与停止原因的独立复算。用脚本/命令直接解析 D 的 ledger.jsonl（并尽可能与 `/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl` 原字节 SHA 交叉核对），核对 approvalRef=LEAD-P3-BUDGET-R2-2026-12-23、totalCap=720,000,000u、perRequestCap=125,000,000u、armSettledCapU=70,000,000u、armRequestCap=64、全局≤512；读 lock/config.proxy 与 results.ledger 对照。逐行核 init/reserve/settle 的 schema、seq 连续、init 仅首行自动创建、每个 reserve 有相应 settle、无悬空 active、按事件实际金额独立求和。Ops 自报（须正式读数）：events=685、reserve=342、settle=342、spent=596,554,628u、remaining=123,445,372u、active=null；必须自己从账本重算。验证 T2-F 的 incomplete/缺 usage/非2xx 按 budget-gate 固定 125,000,000u 最坏结算（不是 reservationU；不得把未知 usage 当0），核 70m 单臂 cap 按已结算触发/可超冲的语义，核 T4-V 下一次 reserve 因 remaining<125m 被拒（global_cap_exhausted）且 T4-F 未开始；核每个触帽臂的最后一笔是否未转发越限请求、无补跑/充值/改cap、未动用 R1池（R1 余 142,467,864u），并解释 0/8 自然结束和实际支出上界约595m。若有资金/发票可读仅按来源标明，本地估计不是官方账单；不能证明的账外事实列未验证。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C4-budget-ledger-and-stops.md`

### C5. 原 C5 的 run-evidence 独立验证、所有 findings 与不完整覆盖的处理。对 7 个实际 seal 的 R2 pack 从盘逐个重新执行 `node src/tools/run-evidence.ts verify --pack=<results.runEvidence.pack> --json`（cwd 用 D 只读 worktree，记真实 exit，不用管道吞码；若 pack 缺失按实记录），同时读 D 的 run-evidence-verify/<arm>.json/stderr 与 results.runEvidence。逐臂列全：exit、ok、verification.status、classification、reasons、verification.errors、manifestSha256。重点核 T2-F：ops 报 verify exit1、`ok=false`、`verification.status=verified`、`classification=unknown`、reason `invalid-usage:usage-missing`；必须分清楚“包完整性 verified”与“结果分类 unknown”，检查原始 request/response/capture/stdout/stderr 与 HTTP502/incomplete/缺 usage 是否一致，不得把它写成篡改、verify 通过、或正常完成。T4-F 无 pack/未执行；验证它是否原停止规则允许的 `not_run_global_stop`，并逐项判断它对 C5 的覆盖/结论影响。不能将 6/7 exit0 简化成全部通过，不伪造第 8 个 pack，不改原始件。最后给出：(a) 0/8 自然结束；(b) T2-F verify 失败/unknown usage；(c) T4-F 未执行，三项分别如何影响是否可认定交付、可接受程度和 B4 收口（不得把有限结果升级为 B4/C3/C5/C6 通过）。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-findings-and-coverage.md`

### C6. 原 C6 的写集、交付、回执、自检与独立三选一结论。独立运行 `git -c core.quotePath=false diff --name-status --no-renames 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 b08bd629d3d9b3a9939b290d650830c03add0678` 并逐路径数与对照：ops 报 101 个新增 allowed 文件，应只落在 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`，无修改/重命名/二进制/符号链接/依赖；核 D 唯一父 S，`git diff --check 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 b08bd629d3d9b3a9939b290d650830c03add0678` exit0。读原回执 frontmatter（应为 DONE_WITH_UNVERIFIED）与十节；对照原始数据检查其自述是否夸大（0/8、T2-F verify 失败、T4-F 未运行、C5 未完全满足等）。在 D 只读 worktree 实跑 task validate、check-return 与 receipt-helper：尤其 `check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md --base=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 --json`，记录 cwd/完整 argv/真实 exit/errors/warnings；并独立核 typecheck/docs:check。原 C6 的全量 `npm run check`（ops 自报 2410/2410、491726ms，但自述与 E3 auditor overlap、独占性未证）必须按 OP-008 独占复核或明确记未验证，不能照抄绿色。核回执声明的检查/证据/未验证与真实命令一致，不能把 builder 的 DONE 当 ACCEPTED。最终结论只能三选一：ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED（不得无条件 ACCEPTED）；具体原判据缺口→CHANGES_REQUESTED，不可读/不可复核→BLOCKED，仅当原 C1–C6 要求有独立证据且余下只是原范围允许的限制才可建议 ACCEPTED_WITH_LIMITATION。必须明确评估 0/8、T2-F unknown、T4-F 未执行、C5 自报未完全满足的影响；即使建议接受也只限本轮受限 R2 证据/报告，不是 B4 收口、不是 C3/C5/C6 或 E3/E4 验收。记录审阅前后 main/D 工作树状态和只读独立性。

- Evidence: `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-writes-checks-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线、被审对象与原 C1 的冻结/首调前顺序。以 lead 在 main 上提交本 AUD task/book 的 setup baseline 为准（作者起草观察 main=9e676323973c41ea10025dcb8c2ed3b05cb88b03，tree=8d771675dc7e1376c32c33c9478786f8b924e12e）；实读回本任务/任务书、原 PF-TOKEN-02-EVAL-01-R2 task/book（C1–C6）、预登记、R2-EXECUTION-PLAN、R2 lock、LEAD-SIGN、授权决定及 D 的交付回执。固定被审对象是 branch pf-token-02-eval-01-r2-setup 的 D=b08bd629d3d9b3a9939b290d650830c03add0678，唯一父 S=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6；用 git show -s --format='%H %P %s' / rev-parse D^{tree} 独立核直系父与树。读 `.worktrees/pf-token-02-eval-01-r2-setup` 的 HEAD=D 与 tracked 工作树 clean；D/父/树/干净只读根任一不可核实记 BLOCKED，不得拿 main 或重造对象替代。对照原 C1 核：R2 新授权/setup 是否先于首调、lead 是否按复核改签（旧 REJECT 签收不算）；以 sha256/bytes 实算对照 lock 中 R2 task/book、pre-registration、grader、EVAL_ROOT=`/private/tmp/pf-token-02-eval-01-r2`、EVAL_SOURCE_BASE=`b2a25d567ec485b719eb5f4426d7b8f4795c12d2`、config 四 caps；读 activation.json 的 lock SHA、首调前 ledger 不存在/admitted=0 与 `ledger.jsonl` 的首行 init 证据。核 8 clone 路径/realpath/HEAD 来自 lock/preflight（它们是运行后可能被模型改动的，不能要求现在 clean）；R2 路径/executor/relay 不依赖 R1 可变 root，R1 只作只读基线与分区来源；未证明的历史事项列 unverified，不编造。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C1-baseline-and-freeze.md |
| C2 | 原 C2 的真实题组、两臂、公平与严格 R2 新跑。独立对照 R1 与 R2 frozen：同四题 T1–T4 的 task/book/MANIFEST 原字节、同隐藏 grader SHA-256 `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`、同 source baseline b2a25…、同模型候选/工具/权限/超时/预算口径；FULL_DISPATCH 与 ROLE_VIEW 只差提示格式（含 roleGuidance），不手改。核 8 个新 clone 是 R2 私有真实目录、路径/realpath 互异且非 linked-worktree、无共享 common-dir；8 份 prompt/runtime 为 R2 新生成并与 lock / prepared-manifest / run 结果哈希一致，不使用 R1 prompt/runtime。检查固定顺序 T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F 与结果时间线，核 7 臂各仅一份一次 invocation 的 R2 新 label/begin/seal，无重试、重答、补跑、换模型或 cherry-pick；T4-F 必须核为 `not_run_global_stop`、没有伪造 pack/grader/回执，不把预注册缺席当完成。此项判的是过程和可比性，不以题面答案或 grader 成功与否代替证据。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C2-arms-fidelity.md |
| C3 | 原 C3 的全部 8 臂结果、描述性问题、指标、grader、回执与诚实 unknown，逐项独立复算。以 D 的 results.json、metrics.json（仅派生索引，不是权威）、ledger.jsonl、七份 grader JSON（有则）、receipt-checks、七份 run-evidence verify 与本席重算为据；不全抄 ops 汇总。Ops 自报（须验证）：0/8 自然结束；7 已执行臂 grader 7/7 pass；6 臂 budget_truncated、T4-V global_stopped、T4-F not_run_global_stop；T2-F HTTP 502/incomplete 且 usage/tokens unknown；7 个 pack 中 6 个 verify exit0，T2-F verify exit1/unknown；7/7 已执行臂无 allowed/forbidden 越界；仅 T3-V 三查严格全绿、5 臂有回执。必须输出全 8 臂逐题×臂表：状态/是否触帽或自然结束、grader 断言+diff 路径、receipt 三查（缺为何缺）、prompt bytes/SHA（正文与 envelope）、input/output/cache_read/cache_creation、upstream requests/local rejects、去重读（无 trace 即 unknown）、本地估计 u、机器 duration、人工 time、缺失/停止原因；拒绝把 unknown 填 0，不把 grader pass 当自然完成或把 `not-run` 当 pass。复核总数与逐臂相加、local estimate 与 ledger committed 的差异、R1/R2 分轮不混 n，并判断这些结果对 R2 描述性问题与 B4 收口含义（不得擅自判 B4 收口）。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C3-outcomes-metrics-and-grader.md |
| C4 | 原 C4 的新预算池、caps、逐请求 ledger 与停止原因的独立复算。用脚本/命令直接解析 D 的 ledger.jsonl（并尽可能与 `/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl` 原字节 SHA 交叉核对），核对 approvalRef=LEAD-P3-BUDGET-R2-2026-12-23、totalCap=720,000,000u、perRequestCap=125,000,000u、armSettledCapU=70,000,000u、armRequestCap=64、全局≤512；读 lock/config.proxy 与 results.ledger 对照。逐行核 init/reserve/settle 的 schema、seq 连续、init 仅首行自动创建、每个 reserve 有相应 settle、无悬空 active、按事件实际金额独立求和。Ops 自报（须正式读数）：events=685、reserve=342、settle=342、spent=596,554,628u、remaining=123,445,372u、active=null；必须自己从账本重算。验证 T2-F 的 incomplete/缺 usage/非2xx 按 budget-gate 固定 125,000,000u 最坏结算（不是 reservationU；不得把未知 usage 当0），核 70m 单臂 cap 按已结算触发/可超冲的语义，核 T4-V 下一次 reserve 因 remaining<125m 被拒（global_cap_exhausted）且 T4-F 未开始；核每个触帽臂的最后一笔是否未转发越限请求、无补跑/充值/改cap、未动用 R1池（R1 余 142,467,864u），并解释 0/8 自然结束和实际支出上界约595m。若有资金/发票可读仅按来源标明，本地估计不是官方账单；不能证明的账外事实列未验证。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C4-budget-ledger-and-stops.md |
| C5 | 原 C5 的 run-evidence 独立验证、所有 findings 与不完整覆盖的处理。对 7 个实际 seal 的 R2 pack 从盘逐个重新执行 `node src/tools/run-evidence.ts verify --pack=<results.runEvidence.pack> --json`（cwd 用 D 只读 worktree，记真实 exit，不用管道吞码；若 pack 缺失按实记录），同时读 D 的 run-evidence-verify/<arm>.json/stderr 与 results.runEvidence。逐臂列全：exit、ok、verification.status、classification、reasons、verification.errors、manifestSha256。重点核 T2-F：ops 报 verify exit1、`ok=false`、`verification.status=verified`、`classification=unknown`、reason `invalid-usage:usage-missing`；必须分清楚“包完整性 verified”与“结果分类 unknown”，检查原始 request/response/capture/stdout/stderr 与 HTTP502/incomplete/缺 usage 是否一致，不得把它写成篡改、verify 通过、或正常完成。T4-F 无 pack/未执行；验证它是否原停止规则允许的 `not_run_global_stop`，并逐项判断它对 C5 的覆盖/结论影响。不能将 6/7 exit0 简化成全部通过，不伪造第 8 个 pack，不改原始件。最后给出：(a) 0/8 自然结束；(b) T2-F verify 失败/unknown usage；(c) T4-F 未执行，三项分别如何影响是否可认定交付、可接受程度和 B4 收口（不得把有限结果升级为 B4/C3/C5/C6 通过）。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C5-verify-findings-and-coverage.md |
| C6 | 原 C6 的写集、交付、回执、自检与独立三选一结论。独立运行 `git -c core.quotePath=false diff --name-status --no-renames 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 b08bd629d3d9b3a9939b290d650830c03add0678` 并逐路径数与对照：ops 报 101 个新增 allowed 文件，应只落在 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md`，无修改/重命名/二进制/符号链接/依赖；核 D 唯一父 S，`git diff --check 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 b08bd629d3d9b3a9939b290d650830c03add0678` exit0。读原回执 frontmatter（应为 DONE_WITH_UNVERIFIED）与十节；对照原始数据检查其自述是否夸大（0/8、T2-F verify 失败、T4-F 未运行、C5 未完全满足等）。在 D 只读 worktree 实跑 task validate、check-return 与 receipt-helper：尤其 `check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2.md --base=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6 --json`，记录 cwd/完整 argv/真实 exit/errors/warnings；并独立核 typecheck/docs:check。原 C6 的全量 `npm run check`（ops 自报 2410/2410、491726ms，但自述与 E3 auditor overlap、独占性未证）必须按 OP-008 独占复核或明确记未验证，不能照抄绿色。核回执声明的检查/证据/未验证与真实命令一致，不能把 builder 的 DONE 当 ACCEPTED。最终结论只能三选一：ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED（不得无条件 ACCEPTED）；具体原判据缺口→CHANGES_REQUESTED，不可读/不可复核→BLOCKED，仅当原 C1–C6 要求有独立证据且余下只是原范围允许的限制才可建议 ACCEPTED_WITH_LIMITATION。必须明确评估 0/8、T2-F unknown、T4-F 未执行、C5 自报未完全满足的影响；即使建议接受也只限本轮受限 R2 证据/报告，不是 B4 收口、不是 C3/C5/C6 或 E3/E4 验收。记录审阅前后 main/D 工作树状态和只读独立性。 | docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/C6-writes-checks-verdict.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审计 D=b08bd629d3d9b3a9939b290d650830c03add0678（父 S=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6），只写 docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2-AUD.md 与 docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/**；其余只读，不作 gate/采纳。
- Transactions and side effects: 不重新运行 R2/eval-matrix、不发起模型/网络/宿主请求，不改 D、ledger、run-evidence 或 frozen；仅只读 git/JSON/测试/verify/check-return。临时独立复算仅在 /private/tmp/pf-r2-audit-<unique>/。
- Idempotency and concurrency: 审计语句本身不改原状态；只读 verify 对 7 个已存在 pack 逐个执行，不重新 seal。全量 check 如要跑必须按 OP-008 独占，否则如实列未验证；不并行起第二个 full check。
- Rejection paths: D/父/工作树不可核实记 BLOCKED；真实缺口/回执与原件矛盾写具体可定位 Findings 并建议 CHANGES_REQUESTED；CLI 输入错误应 exit2 无 stack。发现失败不修复/不留新账、不重试 R2；如实保持 unknown。
- Red lines: 不越 allowed写集；不把 ops 报告/DONE 当结论；不把 6/7 verify exit0 写成全部通过或把 T2-F unknown 填 0；不把 ACCEPTED_WITH_LIMITATION 写 B4 收口/C3/C5/C6/E3/E4 通过。

## Experience

### Search record

2026-12-23 在仓库 cwd 对 role=auditor、tags 证据/预算/门禁 分别运行 lesson suggest --include-kit --limit=5 --json：均 exit0、operator.state=ok/entries=12；project 无直接命中；kit.state=unavailable（目录不存在，未检索，不能称无匹配）。命中 OP-006/008/010/011/012；只借其复核思路，不改 R2 判据。

### OP-008 (hit: operator; tag 门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: R2 的 ops 全量 check 与 E3 auditor 重叠、独占性未证；审计如独立全量必须独占记录真实 exit，否则只能列未验证。
- Evidence: operator ledger OP-008；lesson suggest --include-kit --role=auditor --tag=门禁 --limit=5 --json

### OP-010 (hit: operator; tag 预算)

- Rule: 输入与账本预检失败用 RunInputError（exit 2）；reserve 拒绝与 settle 失败/超支折叠进 RunResult.budget，保留稳定 error.code 和每 attempt 记录，停止后续候选。
- Why: 独立核 R2 reserve INSUFFICIENT_REMAINING/global_cap_exhausted 与每臂 cap 拒绝时，区分运行期预算结果和输入错误，并查验稳定 code。
- Evidence: operator ledger OP-010；lesson suggest --include-kit --role=auditor --tag=预算 --limit=5 --json

### OP-012 (hit: operator; tag 证据)

- Rule: 可回退的 begin 放在 reserve 成功之后、所有启动副作用之前；外层 catch 先对未清 pending 做 completed:false 的无 usage 最坏结算再 seal/重抛。
- Why: R2 的 incomplete/缺 usage 结算、begin/seal 时序和 verify unknown 是重点；审阅时须对照证据原样而不改账。
- Evidence: operator ledger OP-012；lesson suggest --include-kit --role=auditor --tag=证据/预算 --limit=5 --json

### Rejected

- OP-006: 文档影响声明字段属产品实现；本审计只读，不把它新增为 R2 判据。
- OP-011: managed job 受理/预算绑定属实现侧；本审计只读核账，不修代码。

## Document impact

- Note: 仅新增本独立只读审计证据与回执；不改实现、测试、原 R2 任务/书/回执/证据、旧记录或产品文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths；D、main 源码/测试、原 R2/R1 证据、ledger、冻结 task/lock、其它任务仅只读。
- [ ] 必须自己运行命令并读回真实 exit/stdout/JSON；退出码不得被管道吞。DONE/ops summary 不是通过，也不能因 reviewer 预算或时间省略必须的独立复核。
- [ ] 严禁 re-run R2；verify 只对已存在 pack 只读重放，不修复/重写/重新 seal；不得将 T2-F unknown 填 0 或推断缺失 usage。
- [ ] 不得把 0/8 自然结束/PF 的局部任务评估写成全面模型或产品失败；判断须按原预登记描述性问题、停止规则和 C1–C6。不得把 ACCEPTED_WITH_LIMITATION 写成无条件 ACCEPTED 或 B4 收口。
- [ ] 若需要临时独立复算，仅可在 /private/tmp/pf-r2-audit-<unique>/ 自建并在结束后清理；不得写 /private/tmp/pf-token-02-eval-01-r2、R1 root 或任何原证据。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 在 D 只读 worktree 独立运行 task validate、typecheck、docs:check；有独占条件时按 OP-008 跑 npm run check，否则明确未验证；记录 cwd/command/退出码/关键输出。
- Unit/integration: 逐臂重跑 run-evidence verify --pack=<path> --json（7个）；独立解析 ledger 重算 342 reserve/342 settle、spent 596,554,628u/remaining 123,445,372u；独立读 grader 与回执三查；在 D 运行 check-return --base=S 与 receipt-helper。每个给实际 exit。
- Negative cases: 原始 T2-F verify exit1/classification unknown 须原样分析；T4-F not_run 缺失 pack 不得伪造。审计 CLI 自身遇坏输入应 exit2 无 stack；未能复核时不是通过，按 BLOCKED/未验证处理。
- Unverified: 不证明官方账单/served-model/真实供应商充值；不证明 R1 root 的整个历史未被写过（只按冻结哈希/只读引用）；未重跑 R2；B4 完整收口、C3/C5/C6、E3/E4 不在结论内；未获独占则 full check 未验证。

## 派单预算

- Effective minutes: 120
- Extension minutes: 60
- Source: package
- Confidence: medium
- Basis: 只读审 101 文件 R2 交付、8 臂/ledger/7 个 pack 的独立复算与验证、D 的 check-return/基础检查和受限结论；不含重新调模型任务。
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
- question: 是否接受本 AUD 的独立审阅结论作为受限 R2 交付的裁决意见？
- options: （A）接受独立结论并交 lead 决定下一步；（B）退回补证或复核，不自动重跑 R2。
- recommendation: A（仅限独立审计意见与 R2 本轮受限证据，不等于 B4 收口）。
- consequence: lead 可据此决定 B4 是否另案；不自动启用 C3/C5/C6/E4，不重试或补跑 R2。

待你决定（1 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
