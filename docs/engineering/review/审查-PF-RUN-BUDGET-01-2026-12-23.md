---
title: 审查-PF-RUN-BUDGET-01-2026-12-23 · 前台 flow run 显式本地预算闸（E1-B1）
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-23
verified_against: 74c5fea7a7e463a6709641a071da65b4b5b0f2bd
---

# 审查 · PF-RUN-BUDGET-01（E1-B 第一片，2026-12-23）

## 结论

- **PF-RUN-BUDGET-01：ACCEPTED（E1-B 第一片：前台 flow run 的显式本地预算接线）**。C1–C6 经独立审计逐条复算为 met。
- **PF-STAGE-AUD-05（独立审计）：ACCEPTED，建议被 lead 采纳。**
- 本记录不外推为完整 E1-B 或完整 E1：E1-B 的 run-evidence、run-continue、managed 预算片未做，E1 仍 BLOCKED；真实计费/账本对账/真实模型/宿主未验证。

## 对象与水位

- 冻结基线 S4 = `773b8f618f1f3efdde016c98a2396b8ce0a3d0e1`（tree e85769d72a40323ca92bce13e22a65028f1d31d0）。
- 实现提交 I = `1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc`；最终交付 D = `d5895a4607facd818103dab4c772ad8ebe0a226b`（tree 80be1a127d5316a08a380b28eedf18dc2ca4a78c）；chain I→D；S4..D 21 路径（5 源码/测试 + 15 证据 + 回执）。
- 审计在 main `74c5fea7a7e463a6709641a071da65b4b5b0f2bd` 执行；审计产物提交 `df2dd9d4824fc22ab3006c99fe0c845ab1b8b9b4`；merge main = `50deca4b20a012d14b4c37aed88f1040cc74b7c9`。
- 范围：只做前台 flow run 的 `--budget-ledger` + `--budget-approval-ref` 成对显式选项；不接 managed/run-evidence/run-continue；不改 budget-gate 已验收实现。

## lead 复核与验证

- E1-B1 `check-return`（`--base=S4`）exit 0、errors 0 / warnings 0；audit-05 回执 check-return 同样 exit 0。
- 定向：`tests/run-budget.test.ts` 24/24；`tests/run-budget.test.ts + tests/run.test.ts` 80/80；`npm run typecheck`、`npm run docs:check` exit 0（审计独立重跑一致）。
- 全量 `npm run check`：builder 在沙箱内独占一次，exit 0，tests 2246 / pass 2246 / fail 0 / duration_ms 276660.735666；完整日志已随 D 提交在 `docs/engineering/evidence/PF-RUN-BUDGET-01/full-check.log`。lead 未另跑全量，审计未独立重跑全量，只读核对日志与数值；回执按 builder 自报与审计读回记述，未把日志当强绑定。
- 审计（auditor-stage-05）实跑 24/24、80/80、typecheck、docs:check；链/树/字节/canonical（4a32e167…）/21 路径范围复验；无 P0/P1/P2。详见 `docs/engineering/tasks/交付-PF-STAGE-AUD-05.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-05/`。

## 采纳审计建议与裁定（含 C4 解释）

1. **采纳审计结论**：PF-RUN-BUDGET-01 ACCEPTED；PF-STAGE-AUD-05 ACCEPTED。接受 B1 先交付该范围，B2（run-evidence 独立 clean clone 接线）与 B3（run-continue 结构化观察/同 session）另案。
2. **C4 解释裁定（审计提出）**：被审 C4 文字包含“receipt 校验/本地写入失败应 settle 为 incomplete/缺 usage 最坏”，而 C3 以进程正常终止为 complete 条件。实现为：executor 正常退出且 `tokens.total` 已知非负安全整数时按实结（complete-usage）；timeout/spawn error/本地异常/未知 usage 按 incomplete 或缺失走最坏（finally/catch 亦结清）。**lead 裁定接受这一口径**：进程已正常结束且 usage 已知时按实际结算不构成少报（以已知实际消费代替上限估计）；最坏原则适用于无法确认完成或无法取得 usage 的情形。本解释记录在案；若后续负责人要求更保守可另案收紧，不回改本单包判据。
3. **独立性**：审计为 lead 另派 DSH 子会话 auditor-stage-05，与 builder-run-budget-01、lead 不同；runs 台账 total 0，不能证模型异源/盲评；接受为不同会话的独立审计。
4. **验证限制**：全量由 builder 自跑（有日志/数值但无 exit/OID 强绑定），lead 未重跑、审计未重跑；接受并保留未验证，不把它写成独立复跑。外部 SIGKILL 后自动恢复未验证；真实模型/网络/凭据/官方计费、managed/evidence/continue/宿主未验证。
5. **经验**：本包新经验候选已由 lead 用 lesson add 抓为 OP-010（输入/账本预检失败 exit 2 RunInputError vs 运行期 gate 拒绝/结算失败进 RunResult.budget、exit 1、保留稳定 gate code）；未提升为通用库。其他 adopted/rejected 见回执。
6. **不做**：本包无真实模型/网络调用、无新的预算授权；未 push。

## 未验证（保留）

- 全量 exit 0 只由 builder 自报 + 已提交日志；无独立重跑、无退出码/OID 强绑定；builder 首次被 120s 工具上限中断的运行无完整退出码/日志。
- 外部硬杀后的恢复未验证；真实计费/对账/供应商强制限额未验证；managed/evidence/continue/真实宿主未验证。
- 模型/会话血缘无本地台账；非 macOS/Node 24.14.1 平台、并发/断电故障注入、远端保护等未验证。
- gate 结果见 `docs/engineering/evidence/gate-latest.json` 与 flow 日志。

## 下一步

- 在合并后最终 HEAD 上跑 gate 并生成 review pack。
- E1-B 的 B2/B3、E3/E4 前件、真实调用预算仍待负责人/lead 决定；未 push。
