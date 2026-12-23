# LEAD RECORD — 负责人选择、计划更正与本期状态（2026-12-23）

> **2026-12-23 后续授权（lead 记录）：** 负责人随后答「好的」，同意先只动 720,000,000u 做 B4，C6/C3/C5 先出方案和预算估算再批。B4 R2 的 720m 已由此启用（只限 B4 R2）；见 [`LEAD-DECISION-2026-12-23-B4-R2-GO.md`](LEAD-DECISION-2026-12-23-B4-R2-GO.md)。本文 Q1 的“评估不设功能硬门”继续有效；C6/C3/C5 的真实调用仍未批准。

- 记录人：lead。状态：已记录。
- 性质：范围与状态记录，不是任务包、验收结论、gate 报告或 push 授权；不恢复任何真实调用，也不启用任何预算。

## 1. 负责人确定的选择

- **Q1 = A**：功能优先。B4 的完整真实对照、C6 的完整席位评估、C3 的双席真实评估、C5 的真实刷新面板全部从本阶段功能硬门降为非阻塞评估/研究；D2 只作受限 pilot 留档；R2 不签、不 setup、不调用。
- **Q2 = 720,000,000u「待用」**：保留待用、未启用、**当前无调用授权**；不是冻结，不是作废。只限原批准用途 B4 的 R2，不得转用于 C3/C5/C6 等其他项；旧池余 142,467,864u 仍属旧批准，不调拨。将来使用前，负责人须重新明确评估问题、预算与停止规则，lead 重新签 R2。
- **Q3**：同意对 C4/E2/E3/E4 再查旧档并按结果记录；随后要求「把这期做完再说」。
- **负责人对误收尾的原话**：「不是让你收尾，而是如果因为你的失误出错，麻烦向astra问一下可不可以根据目前实验的结果调整计划。」

## 2. 更正与取代

- `9144210` 的 `LEAD-DECISION-2026-12-23-functions-first.md`：保留“功能优先、评估不设门”的方向。其中“720m 作废/不启用”已被 Q2=待用取代；“E3/E4 无权威定义”已被下方旧档检索结果取代。原文保留，加注更正，不得再单独引用为预算或门槛依据。
- `66c276c` 的 `阶段收口-PF-功能范围-2026-12-23.md`：lead 把负责人的“功能优先”误解成“可以收尾”时写的临时记录，现降级、不生效；**不得作为最终阶段验收或 gate/push 依据**。原历史文件保留，frontmatter 标为 SUPERSEDED 并加更正指针。该文中已验收分片的事实仍有效，但不能以“已收口/as-accepted”身份引用。
- `LEAD-DECISION-P3-BUDGET-R2-2026-12-23.md`：R2 预算记录加注；当前为**待用、未启用**，R2 未签、未 setup、未调用；不得据此启动真实调用。
- 两份 E3/E4 readiness 文档中“C4/E2/E3/E4 缺定义/待定义”的笼统表述，已由本次旧档检索结果更正。

## 3. 旧档检索结果（采纳）

完整证据见 [`e3e4-old-definition-search-2026-12-23.md`](e3e4-old-definition-search-2026-12-23.md)：

- **C4 = 旧 `PF-READY-01`（可解释的只读就绪查询）**：**有定义**。仓库外旧任务包 JSON 副本已找回（6,496 B，SHA-256 `9ca6ff2f1039ebae07b5cdeb5e4328e85ad15cfb4449632055d168e6f480307d`）及 objective/C1–C3；现仓库只有 replacement 实现回执（`DONE_WITH_UNVERIFIED`）与 contract，**不是本轮正式验收**。
- **E2 = 旧 `PF-ROUTE-HEALTH-01`（冻结权重与显式渠道健康读数）**：**有定义**。仓库外旧任务包 JSON 副本已找回（6,623 B，SHA-256 `bfda6ad6740e6e4fd08e6ae22e5f87418491f83de142a9300ffcc6001f4cefea`）及 objective/C1–C3；现仓库只有 replacement 实现回执/evidence，**不是本轮正式验收**。`PF-RUN-EVIDENCE-01` 不是它。
- **E3 = 旧 `PF-CLI-LOOP-01`**：只有旧夜间计划目标句（`night-decision.md:73`）与 BATCH-INDEX 的拟路径/前件；**旧任务包 JSON、任务书与完整判据原件找不到**。
- **E4 = 旧 `PF-PLANNER-INTAKE-01`**：只有旧夜间计划目标句（`night-decision.md:75`）、外部条件与索引；**旧任务包 JSON、任务书与完整判据原件找不到**。

因此：不是四项都缺定义，也不是四项都已就绪。C4/E2 有旧完整定义可追；E3/E4 有旧规划目标句但无正式可执行定义原件。四项均**不是本轮已验收**，也不据此派新任务或恢复旧门槛。

另：旧 E3 前件表里的「E1」指旧 `PF-AUTHOR-01B`，不是本轮四入口 E1 的受限验收；不能把后者当作前者的通过。

## 4. 本期状态（按负责人 A）

- 已验收的功能分片按其自身记录保留；E1 整项受限验收（`ACCEPTED_WITH_LIMITATION`）仍然有效，范围不改。
- 真实模型评估：D2 `PF-TOKEN-02-EVAL-01` 只作受限 pilot（8/8 budget_truncated；4/8 grader 在截断时点通过（T1-F 6/6、T2-V 7/7、T3-F 4/4、T4-V 7/7），另 4 臂未过（T1-V 1/6、T2-F 0/7、T3-V 0/4、T4-F 2/7）；7/8 无回执、T3-F 有 1 个 CR-12 warning、8/8 `executor.exitCode=1` 且 `runEvidence.classification=failure`、各 run-evidence verify 通过；本地保守估算花费 217,976,136u，**不是官方账单**）。在 4 个 PER_REQUEST_CAP_EXCEEDED 臂中，T1-F/T4-V/T4-F 的预占数（约 86,400,900/89,437,500/102,012,300u）为按公式推算，原始记录只有 T1-V 的 80,229,000u（另 4 个 ARM_REQUEST_CAP 臂有原始预占记录）；4 题各恰有一臂通过（FULL 2、ROLE_VIEW 2），无完整臂，不能作为两臂优劣信号；`repeatReads`、人工时间、served-model 均 unknown。D2 不是 B4 完整对照，**不能据此判定模型能力或 PF 功能失败**；C6/C3/C5 未做；全部如实记未做/未验证，不阻塞功能，不宣称通过。
- R2 未签、未 setup、未调用；720,000,000u 待用、未启用，只限 B4 R2 用途、当前无调用授权。真实模型/宿主机/凭据/官方账单/旧 E1 信任根等仍未验证或未批准。
- 原先 `66c276c` 的“上一阶段功能交付已收口并可以 push”结论撤回。本期后续是否作最终阶段结论、是否 push，由负责人另行明确；本记录不授权 push。

## 5. 依据

- [`plan-correction-after-owner-qa-2026-12-23.md`](plan-correction-after-owner-qa-2026-12-23.md)（Astra 作者更正说明；lead 采纳）；
- [`e3e4-old-definition-search-2026-12-23.md`](e3e4-old-definition-search-2026-12-23.md)（Astra 只读旧档检索）；
- [`审查-PF-TOKEN-02-EVAL-01-2026-12-23.md`](../../review/审查-PF-TOKEN-02-EVAL-01-2026-12-23.md) 与 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/`。
