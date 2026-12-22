---
title: "B4 真实工具多题对照：FULL_DISPATCH 与 ROLE_VIEW 的预登记评估"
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
verified_against: b2a25d567ec485b719eb5f4426d7b8f4795c12d2
authoring:
  seat: Astra
  output_ref: astra-01/PF-TOKEN-02-EVAL-01/v1
  content_sha256: ecc2056edd4f83cd9c29711b9b706bdf98c60e71d7a76b20a9d916e930450544
---

# PF-TOKEN-02-EVAL-01 · B4 真实工具多题对照：FULL_DISPATCH 与 ROLE_VIEW 的预登记评估

> 状态：Astra 预登记/任务包 v2 草案；**未审签、未派工、未落 tracked**，不得据此开始任何真实调用。v2 按 lead/agy 复核修订了预算、授权引用、前置 harness 与冻结方案。它只给 B4 的真实多题对照出证据，不是 B4 或任何其它阶段的验收结论。

## 1. 定位、基线与已核事实

- 作者观察 H：main `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`（tree `a83656aba98232b438eb17b6d41430a1e27f6c7d`；Astra 写稿时工作树干净）。真实施工/批准基线以 lead 在 setup 冻结的 `PF_SETUP_OID` 为准，`delivery.base: HEAD` 由派工入口解析。**H 不是 S**，不得拿它代替 S 做 diff/check-return。
- 依据 `PLAN.md` §3.3 D2、`PROPOSAL.md` §D 和 `HANDOFF.md` §5/§6：B4 需要真实工具多题对照，不能拿旧有限单题样本或纯内存证明代替。`PF-TOKEN-02`（无损角色视图）、`PF-EXEC-BRIEF-01`、`PF-RECEIPT-HELPER-01`、`PF-BUDGET-GATE-01`、`PF-RUN-EVIDENCE-01`、`PF-RUN-CONTINUE-01` 均已正式验收；B1/B2/B3 runner 分片已在 main，但**同一 flow run 中 B1 预算与 B2 证据互斥**，`run` 也不接受外部完整 prompt/role-view。
- 预算授权见 `docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-2026-12-23.md`：用户 2026-12-23 授权 lead 调配，总帽 **360,444,000u（约¥3.60444）**，**approvalRef=`LEAD-P3-BUDGET-2026-12-23`**；不新增资金、不动旧已花账，超出需问用户。
- **当前前置**：`PF-TOKEN-02-EVAL-HARNESS-01`（离线）已在 wave-08 起草；必须由独立审阅接受后才能启动 D2。4 道新评估题与隐藏 grader 已由 Astra 起草于 wave-08，待 lead 审签；harness builder 不得写题/改 grader。

## 2. 要做什么

1. 首次真实调用前冻结 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/PF-TOKEN-02-EVAL-01.lock.json`（ops forbidden，setup 写入）及其 frozen prompts/runtime 文件：4 题×2 臂共 8 个预先离线建好的固定绝对路径 clean clone；全部 8 份实际 prompt 字节/SHA-256；runtime 绝对 workdir、固定 dispatchId、baseline、approvalRef、模型/工具/权限/超时、全部 caps、lead approval/lock 哈希。lock 不能只放 ops 可写 evidence/**。
2. 用已验收 `exec-contract`/`role-view` 生成 ROLE_VIEW；用当前 `flow dispatch` 完整 stdout 作 FULL_DISPATCH。两臂只差提示/格式版本，任务/基线/模型/工具/预算口径相同。
3. 用已验收的离线 harness 执行 4 题×2 臂=8 次独立 invocation，按预登记固定顺序、各自固定 clone/HOME/DSH_HOME/session。四题（T1 CSV 单行解析、T2 JSONL 汇总 core+CLI、T3 统一 diff 统计、T4 `flow task ids`）都至少 2 个受跟踪文件真实改动+可执行复核；隐藏 grader 在 clone 外，不进 prompt/clone。
4. 逐 upstream 请求用已验收预算 gate 对新 ledger reserve/settle。修订预算：per-request 80,000,000u；单臂已结算 cap 40,000,000u、≤32 请求；单题两臂 80,000,000u；全局 360,444,000u、≤256 请求。单臂触帽仅该臂 `budget_truncated`；只有总帽不足/认证/额度/证据不变量失败才全局停；不重试/不充值。
5. 保存实际提示字节+哈希、上游 token/cache、重复读、请求数、退回率、diff 正确性、回执有效性与人工时间；每个 invocation 用 run-evidence begin/seal 留包并独立 verify；缺失必须 unknown，不当 0，不把本地估算写成账单。最终交全部逐题×臂原始表、指标和受限分析报告；不自行裁决 B4 通过。

## 3. 明确不做（non-goals）

- 不新建/修改 eval harness、runner 或其它实现；如需 harness/题包，另开并验收 PF-TOKEN-02-EVAL-HARNESS-01；本 D2 只在其正式验收后才能真实运行。
- 不新增资金、不向旧 ledger 写入、不重放旧已花账、不改旧临时文件；不重跑旧校准，不把旧手工单题样本算本轮样本。
- 不把此单试验说成 B4 完整验收、C6、C3、E1、E3/E4 或完整 E1；不声明统计显著、普遍省钱/提速、官方账单或 served-model 证明。
- 不做自动续写/第二 invocation、不换模型、不自动重试；不将 unknown 当 0/成功；不隐去失败或超帽。
- 不修改既有任务/回执/评审/账本/经验/配置/docs 外正文；不 push/gate/merge；不改变后续独立审/lead 采纳。
- 不把四题/grader 的起草交给 harness builder，也不允许其修改四题/判分器/预登记。

## 4. 红线（red lines）

- 不新增/不重分配预算：总 cap 不得超旧池剩余 360,444,000u，不向旧 ledger 写任何字节、不重放旧已花账、不把本试验叫官方账单。
- 仅在冻结预登记、lead approvalRef 和线下 harness 验收之后才可发起真实调用；无这些前件不得以“先试一次”为由调用。
- 不自动 retry、换模型、增补样本、重跑失败臂、改题/改判据/改候选；任何 cap、认证、预算或证据不变量失败都停止后续调用并原样保留失败。
- 只写 allowed_paths；不改 prereg/task/book、既有任务/证据/评审/代码/测试/配置/经验账本；不 push、不 gate、不合并。
- 缺读数必须 unknown，不能用 0、提示长度或估算代替；local estimate 不得写成官方账单或 served-model 证明；不得用旧手工样本充当新数据。
- 不把本试验说成 B4 已验收、C6、C3、E1 或 E3/E4 的完成证据；D2 的交付只供独立审阅和 lead 裁定。
- lock/pre-registration/题集/grader/答案（含预期 diff）不在 allowed 路径；不得修改或复制进 clone/prompt；不将 expected 答案作为提示。
- 单臂 budget_truncated 只停该臂；只有总帽/认证/额度/证据不变量失败才全局停止；不得把单臂失败记成全局失败或偷偷重试。

## 5. 必须读取的来源（`required_reading`）

1. `skills/project-flow-builder/SKILL.md` — ops/builder 角色边界与离线交付流程
2. `AGENTS.md` — 角色、路径、交付、经验与硬规则
3. `docs/engineering/plans/next-phase-20261222/HANDOFF.md` — §3/§5 已做有限对照不是 B4 完成，旧池与预算上下文
4. `docs/engineering/plans/next-phase-20261222/PROPOSAL.md` — §D B4 真实对照及 §H 前件与边界
5. `docs/engineering/plans/next-phase-20261222/PLAN.md` — §3.2 D1 / §3.3 D2 的依赖、预登记、验收与停止点
6. `docs/engineering/review/审查-PF-SECONDWAVE-01-2026-12-22.md` — PF-TOKEN-02、PF-BUDGET-GATE-01、PF-RUN-EVIDENCE-01、PF-RUN-CONTINUE-01 已验收
7. `docs/engineering/review/审查-PF-FIRSTWAVE-01-2026-12-22.md` — PF-EXEC-BRIEF-01 / PF-RECEIPT-HELPER-01 已验收
8. `docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md` — B1 已验收范围及其与证据互斥
9. `docs/engineering/review/审查-PF-RUN-EVIDENCE-02-2026-12-23.md` — B2 已验收范围及与 B1 互斥
10. `docs/engineering/tasks/PF-TOKEN-02.task.json` — 角色视图的无损合同/不可改 hash 与接受边界
11. `docs/engineering/tasks/任务书-PF-TOKEN-02.md` — PF-TOKEN-02 正式任务书
12. `docs/engineering/tasks/PF-EXEC-BRIEF-01.task.json` — exec-contract 输入/契约形状
13. `docs/engineering/tasks/PF-RECEIPT-HELPER-01.task.json` — receipt-helper 机械检查契约
14. `docs/engineering/tasks/PF-BUDGET-GATE-01.task.json` — 预算 gate 的 init/reserve/settle/usage 语义
15. `docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json` — run-evidence 七角色/manifest/verify 语义
16. `docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json` — run-continue 纯判定与 unknown/stop 语义
17. `src/core/exec-contract.ts` — 执行合同生成与完整性字段
18. `src/tools/exec-contract.ts` — exec-contract compile/check CLI
19. `src/core/role-view.ts` — 无损角色视图 contract/roleGuidance
20. `src/tools/role-view.ts` — role-view compile/check CLI
21. `src/tools/receipt-helper.ts` — 回执预检 CLI
22. `src/tools/budget-gate.ts` — 预算闸 CLI init/reserve/settle
23. `src/tools/run-evidence.ts` — 证据包 begin/seal/verify CLI
24. `src/commands/run-evidence.ts` — 已验收 begin/seal I/O 服务
25. `src/core/run-continue.ts` — 已验收 decide 与 RunObservation 形状
26. `src/tools/run-continue.ts` — run-continue 独立 CLI
27. `src/commands/run.ts` — run 现有提示生成、预算/证据接线与 B1/B2 互斥
28. `src/cli.ts` — run/help 与现有选项边界
29. `models.json` — dsh-deepseek 模型映射与当前模型配置（只读参考）
30. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md` — 本任务预登记（尚未冻结最终，签发后按只读版本）
31. `/private/tmp/pf-c6b4-final-eval.NN0th1/proxy/budget-summary.final.json` — 旧池 remainingU=360444000 与 19 请求统计；只读，不是账单
32. `/private/tmp/pf-c6b4-final-eval.NN0th1/proxy/budget-ledger.jsonl` — 旧 19 请求 reservation/usage 只读数据（不要改/重放）
33. `/private/tmp/pf-c6b4-final-eval.NN0th1/models.tools.json` — 旧模型/executor 配置参考，不作新授权
34. `/private/tmp/pf-c6b4-final-eval.NN0th1/LEAD-EVALUATION-REPORT-PF-C6B4-FINAL-01.md` — 旧有限单题对照的失败与限制（不是本轮样本）
35. `docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-2026-12-23.md` — approvalRef 与旧池剩余总帽授权
36. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/MANIFEST.json` — 四道由 Astra 起草待签的评估题与隐藏 grader 清单
37. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs` — 外部行为 grader（不得进入 clone 或 prompt）
38. `docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json` — 必需的前置 harness 正式任务包草案
39. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/PF-TOKEN-02-EVAL-01.lock.json` — lead setup 冻结的预登记锁（只读；写入 setup/forbidden，不在 ops allowed）

## 6. 写入边界、交付与回执

- 只允许 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**` 与 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md`；预登记原稿、lock、frozen prompt/runtime、4题、grader（含答案/预期 diff）及所有既有代码/测试/配置/文档/账本只读；不得把它们复制进任何 clone/prompt。
- 最终交付：逐 run 原始证据（run-evidence pack+manifest）、`metrics.json`/等价表、受限分析报告、D2 十节回执、预算/缺失/未验证清单和本地提交。
- 回执十节：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 自决记录 / 需要人工复核 / 需要决定 / 经验系统交付检查 / 本次发现；C1–C6 逐条回答，无内容写“无/无新增”。自报不等于验收。
- 状态值：`READY_FOR_REVIEW` / `DONE_WITH_UNVERIFIED` / `BLOCKED`；触帽或前置未达时如实写，不得伪称完成。

## 7. 判据 C1–C6（原文，与 task JSON 一致）

- **C1** 预登记先于任何真实调用并可验证地冻结。lead 在 setup 冻结 PF_SETUP_OID（作者观察 H 是 main b2a25d567ec485b719eb5f4426d7b8f4795c12d2，不是施工基线）。首次真实上游请求前，(a) 预登记原字节、4 个由 lead 签的题包/书与隐藏 grader、8 个提前离线建好的固定绝对路径 clean clone 及其 realpath/HEAD、全部 8 份预生成实际 prompt 的字节/SHA-256、冻结 runtime 的绝对 workdir/dispatchId/baseline/approvalRef=LEAD-P3-BUDGET-2026-12-23、固定模型/工具/权限/超时与全部预算 caps，必须写入**ops 不可写的 setup 路径** `docs/engineering/plans/PF-TOKEN-02-EVAL-01/PF-TOKEN-02-EVAL-01.lock.json` 与其引用的 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/**`（不能只放 ops 可写 evidence/**；这两个路径在 forbidden_paths）。(b) ops 只可在 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/activation.json` 写 activation 记录，须引用 setup lock 的实际 SHA-256、记录首个请求前新 ledger admitted=0。(c) 首调用后不得改预登记、题面、基线、prompt/runtime、判据、grader、预算值或臂定义，只可追加 deviations；若改变本质则作废/停报。(d) 预期答案/判分器/expected diff 只在模型不可读的控制目录，不进 prompt、clone 或 env；lock 可存其哈希，不存答案。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C1-preregistration.md。
- **C2** 新题集、同源两臂与公平性。恰为 4 道新的真实仓库任务（T1 CSV 单行解析器、T2 JSONL 汇总 core+CLI、T3 统一 diff 统计、T4 flow task ids，题包/书/隐藏 grader 由 Astra 起草、lead 审签；不得用旧 B4/C6 手工样本）。所有 clone 都在真实调用前离线建好在固定绝对路径，且来自同一冻结 source baseline：4×2=8 个 isolated clean clone、独立 HOME/DSH_HOME 与新 DSH session，不共享 common-dir/会话/未完成输出。两臂固定同一模型（当前 models.json 的 dsh-deepseek 指向的 DSH / deepseek-v4-flash 版本，专用 models-eval.json 只留该候选、无 fallback）、同一工具集/权限、同一超时、同一计价口径与 task/book，只改变提示/格式版本：FULL_DISPATCH 是当前 `node src/cli.ts dispatch --task=<task.json>` 的完整 stdout（含完整 task book 与 builder playbook）；ROLE_VIEW 是同一 task/book 与本次固定 clone 的 frozen runtime 经 `node src/tools/exec-contract.ts compile ...`，再用 `node src/tools/role-view.ts compile --role=builder` 得到的原始 UTF-8 view（含 roleGuidance）；两臂都不手工改写。首次调用前先为 8 个固定 clone 生成全部 8 份 prompts 并记 bytes/SHA-256；runtime 的绝对 workdir、固定 dispatchId、baseline 与 approvalRef 必须固定，不能运行后重新生成；任何预调用 hash 不符拒绝启动。每题至少 2 个受跟踪文件需真实改动（源码/测试）并有可执行验收，覆盖不同难度且至少一题要求按检查失败复核；不能单行替换/纯问答。预登记固定顺序 T1/T2=F→V、T3/T4=V→F；每臂恰好一次有效 invocation，不重答。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C2-task-set-and-arms.md。
- **C3** 观测、判分与诚实未知。按预登记为每次 run 保存实际发给 executor 的完整提示字节与 SHA-256（另报正文/envelope）、上游响应提供的 input/output tokens 与 cache_read/cache_creation tokens（按请求与汇总）、上游请求数、重复读（同路径第 2 次起的成功 read 次数，另报总 read/distinct paths）、本地上界费用估计、机器 duration 与人工时间、diff 正确性、退回率、回执有效性和证据状态。`receipt-helper check` findings、完整 frontmatter/十节、`check-return --base=<该题基线>` 三项分别报告，不得互相替代；退回率按预登记定义（首轮 check-return 非零或缺 receipt / 各臂已跑次数）。diff 正确性由预登记独立 scorer 按题目行为/测试与 allowed/forbidden 判定，不从 exit 0、模型自报或提示长度推断。任何 token/cache/重复读/人工时间等没有实际来源均写 unknown，不能当 0、不能由字符数猜；本地估计只可写 locallyComputedChargeEstimateU，并明示不是官方账单或 served-model 证明。同一题结果按逐 run 原始表和两臂汇总报告，不隐去失败，不把 prompt 字节下降写成费用下降。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C3-metrics-and-scoring.md。
- **C4** 预算分配、逐请求硬帽与停止。只在旧池剩余内开支：totalCap=360,444,000u（¥3.60444，1u=¥0.00000001），approvalRef=LEAD-P3-BUDGET-2026-12-23（见 lead 决定），新独立 ledger；`/private/tmp` 旧账只读，不改写/不重放/不新增资金。采用修订的可复核本地保守上界（官方高点价快照×1.5，非账单）：请求前 reservationU=bodyBytes*300+max_tokens*1200（max_tokens=4096）；完整 usage 后 chargeEstimateU=input_tokens*300+cache_read_input_tokens*6+cache_creation_input_tokens*300+output_tokens*1200；缺 usage/非2xx/超时/不完整按最坏 reservation settle。正式轮 R1–R4 重算为 13,126,524 / 28,119,312 / 29,315,892 / 7,238,400u（旧口径 82.38m/218.58m/254.54m/52.30m），最大 reservation 62,504,400u。冻结 caps：per-request=80,000,000u（4096 max_tokens 下可容 250,282B body，比历史最大 reservation 高28%）；单臂累计 cap=40,000,000u 且最多32次上游请求，**按已结算累计、不含当前未结预占**（当前预占只由全局总帽+gate 计数；达到/越过40m或32次即停该臂并记 budget_truncated）；单题两臂已结算 cap=80,000,000u；全局硬总帽360,444,000u（已结算+当前未结预占由 gate 强制），最多256次请求。按建议值，8臂各到40m合计320m，留40.444m（11.2%）；前7臂各40m时余80.444m仍够第8臂的80m预占。每次转发前必须用已验收 PF-BUDGET-GATE-01 新 ledger 的 reserve 成功，响应后立即 settle；active 未清不得下一请求；失败/超时/缺 usage 按最坏 reservation 并计入请求数与费用；不得重试、不充值、不改 caps。**单臂触帽或单请求预占>80m仅该臂记 budget_truncated，其他臂可继续；只有总帽不足、认证/供应商额度错误、run-evidence 等证据不变量失败才全局停**；模型改错/缺回执/timeout 是单臂结果。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C4-budget.md。
- **C5** 原始证据、独立 verify 与受限报告。每次 invocation 在真正干净 clone 开始前以唯一 label 调用已验收 run-evidence begin/seal（可经其已验收 service/CLI），保存其可取得的实际 request、stdout、stderr、final、budget-before/after、session-trace 及 manifest；缺失角色显式 missing/reason，不能伪造 completion/outputComplete/usage。对每个 seal 的 pack 独立从磁盘运行 `node src/tools/run-evidence.ts verify --pack=<...> --json`，要求 exit 0 且 verification.status=verified（失败原样并停）；分析/汇总为派生件，引用 manifestSha256，不改写原始件，不拿源文件重验代替verify。可使用已验收 PF-RUN-CONTINUE-01 对显式结构化观察作只读分类，但无结构观察即 unknown/stop、本试验不自动续写、不发起隐藏的第二调用。最终报告须含全部 8 次安排的逐题×臂原始表（正确性/回执/提示字节/token/cache/重复读/请求数/本地估计/时间/缺失）、两臂描述汇总、失败与预算实际 committed、数据来源和限制；不得把旧手工样本当本轮数据，不得声称统计显著、普遍省钱/加速或 served-model 证明，也不得自判 B4 通过。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C5-evidence-and-report.md。
- **C6** 范围、交付与验收前自检。本 D2 合同本身只准在 docs/engineering/evidence/PF-TOKEN-02-EVAL-01/** 与 docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md 内交付，不改源码、测试、配置、预登记或任何既有任务/回执/评审/账本；eval harness 与题包如为新建，须另经 PF-TOKEN-02-EVAL-HARNESS-01 正式验收，不能在本包内偷写。完成全部 8 次计划调用（或按停止规则记录未完成）并产出预登记要求的原始 manifest、report 与 metrics.json/等价表后：以 PF_SETUP_OID 为 base 的记录必须只有上述允许路径；`node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json --json` exit 0；`npm run typecheck`、`npm run docs:check`、`npm run check` 全 exit 0 并记实际数字；D2 自己的 receipt 用 check-return 与 receipt-helper check 后 exit 0；补实际 budget committed 与未验证清单；本地提交、不 push、不 gate、不合并。任何前置不满足、预算触帽或安全/证据失败停报 lead，不扩写集、不补跑。证据 docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C6-delivery.md。

## 8. 起草时源码/工具锚点（H=b2a25d5；builder 按 S 重核）

- 已验收格式生成：`node src/tools/exec-contract.ts compile ... --json`、`node src/tools/role-view.ts compile --contract=... --role=builder --out=... --json`；role-view 的 `contract` 原样保留且 `roleGuidance` 非权威。
- `src/commands/run.ts` 的 B1 `--budget-ledger` 与 B2 `--run-evidence-root` 组合在 H 显式拒绝；`flow run` 不接受外部完整 prompt/role-view。B1 的 per-attempt reserve 不是逐 upstream 请求预算。因此走 harness + 新 ledger；不修改 runner。
- `models.json` 的 `dsh-deepseek` 映射 DSH / `deepseek-v4-flash`，仅作身份参考；实际须专用冻结 `models-eval.json` 且无 fallback。
- 预算依据：正式 R1–R4 的 ledger（只读）与修订公式见 `预登记` §6；旧 `/private/tmp/pf-c6b4-final-eval.NN0th1` 只作旧失败参考，不得当新数据。

## 9. 经验与自检

- 注入 operator OP-008（独占全量）、OP-009（封存/verify 顺序）、OP-010（输入/预算错误与稳定 code）；任务包 note 记实际 lesson suggest 命中，其余 rejected，无新增；不写经验账本/GEN。
- 执行前 validate；执行中逐请求预算/证据、receipt-helper check；最终 `npm run typecheck`、`npm run docs:check`、`npm run check`（独占 OP-008）、`check-return --base=PF_SETUP_OID`、`git diff --check`。
- 未验证/缺读数一律 unknown；不得把未获得 upstream usage 当0、不得把本地估算当官方账单、不得把旧样本当新数据。

## 10. 审签前请 lead 注意（含剩余决定）

1. 先独立验收 wave-08 的 `PF-TOKEN-02-EVAL-HARNESS-01`（离线）；该 harness 范围含逐请求计量代理（假上游测试）与矩阵执行器（clone/HOME、提示注入、run-evidence begin/seal/verify）。未验收前 D2 不真实调用。
2. 预算授权已落到 lead decision；请确认 caps：总360,444,000u；per-request80,000,000u；单臂已结算40,000,000u且≤32请求；单题两臂80,000,000u；全局≤256请求。首调用前锁定；超出需问用户。
3. 请审签 wave-08 的 4 题与隐藏 grader；并要求 setup 提前建好 8 个固定路径 clean clone、生成全部 8 份 prompt、记录 runtime 绝对路径/dispatchId/approvalRef 哈希；lock 放 setup/forbidden（不是 ops 可写 evidence/**）；预期答案/grader 不进 clone 或 prompt。
4. 实验口径：FULL_DISPATCH 是完整 flow dispatch stdout；ROLE_VIEW 是 exec-contract→role-view builder 原始 UTF-8；不保证更短。4 题与提示/顺序在首调用前由 lock 冻住；若 lead 改题数/caps，先改预登记和任务再签，不能由 builder 自解。
5. `LEAD-P3-BUDGET-2026-12-23` 是上限+approvalRef 的当前授权记录；没有 lock/预登记/已验 harness 前不得用它直接调用。
