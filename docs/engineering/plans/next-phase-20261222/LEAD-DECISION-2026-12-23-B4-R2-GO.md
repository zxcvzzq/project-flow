# LEAD DECISION — 负责人批准 B4 先行，启用 R2 的 720m（2026-12-23）

- Source: lead 2026-12-23 向负责人提出：「建议顺序 B4 → C6 → C3 → C5；先只动 720m 做 B4，其余等方案和预算估算后再批。行的话我就让 Astra 把这几项的预登记也排上。」负责人答：「好的」。
- 记录性质：负责人授权与范围记录；不是任务验收、不是 gate，也不等于预登记已经冻结或可立即发真实调用。

## 决定

1. **B4 先行。** `approvalRef = LEAD-P3-BUDGET-R2-2026-12-23` 下的 720,000,000u 现仅对 `PF-TOKEN-02-EVAL-01-R2` 启用（同一 R2 新池，非旧池）。旧池余 142,467,864u 不使用、不转拨。
2. **R2 按重新预登记跑。** 4 题 × 两臂 = 8 arm，题目/grader 原字节不变；全 8 臂各一次新 invocation，新 EVAL_ROOT/克隆/prompt/lock/ledger/证据；新 caps：total 720,000,000u、per-request 125,000,000u、arm settled 84,000,000u、arm 64 请求、全局最多512请求。不得沿用旧 caps、旧 ledger、旧 prompt。**不承诺 8 臂一定完成**；触帽如实记 `budget_truncated`，不补跑、不自动开 R3、不改 cap。
3. **C6（PF-SEAT-01）、C3（PF-DUAL-SEAT-01）、C5（PF-REFRESH-PANEL-01）** 只做方案、预算和窗口估算，等负责人另行批钱/批窗口；本记录不授权它们真实调用。
4. **真实调用边界：** 预登记、任务包/任务书须 lead 审签并在 tracked 冻结；ops 按书完成 setup、lock、activation 后，由 lead 再发明确的执行起点指令才可首调。在此之前不得发起任何真实调用。

## 与旧记录的关系

- 本记录只取代 2026-12-23 早先 `LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md` 中「R2 不签、不 setup、不调用；720m 待用、未启用」对 B4 的状态。此前 Q1=A 的其它边界仍有效：完整真实评估不是功能硬门，不影响已在册的功能验收。
- C6/C3/C5 仍未获批真实调用；A/B/C、D1、E-F 和 E1 的已验收分片记录不变。