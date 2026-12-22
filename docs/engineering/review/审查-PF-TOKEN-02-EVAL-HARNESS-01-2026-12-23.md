---
title: 审查-PF-TOKEN-02-EVAL-HARNESS-01-2026-12-23 · D2 离线评估 harness
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-23
verified_against: e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d
---

# 审查 · PF-TOKEN-02-EVAL-HARNESS-01（2026-12-23）

## 结论

- **PF-TOKEN-02-EVAL-HARNESS-01：ACCEPTED（仅离线评估 harness）**。C1–C6 经独立审计逐条复算为 met。
- **PF-STAGE-AUD-08（独立审计）：ACCEPTED，建议被 lead 采纳。**
- 本包只实现/验证离线 harness（loopback 逐请求计量代理、隔离矩阵执行器、假上游/假 executor 测试）；未发任何真实模型/网络请求。D2 真实调用仍需 D2 预登记、lock/clone/prompt 冻结与另签，才可派发。

## 对象与水位

- 冻结基线 S7 = `79bcb30133536a299a9332dde4ab7dfa184533b2`（tree 24b2bcf50e9c98a3f2b0dce342c9752bf910f718）。
- 实现提交 I = `80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`；最终交付 D = `4c6d504866764b36537acf0c4f97fc634383cec5`（tree 5b4edc8cc879a7b4f9debbcb2a86c8008581545f）；S7→I→D 唯一链，diff 13 路径（3 src + 3 tests + C1–C6 + 回执）。
- 审计在 main `e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d` 执行；审计产物提交 `8b674b09dffa7b8bb071b6102789adb51310ad4c`；merge main = `9739106dbda09d6d7e21ccf71b06d5fe1604ae8a`。

## lead 复核与验证

- `check-return`（final，`--base=S7`）：exit 0、errors 0 / warnings 0（lead、auditor 重跑一致）；回执 status=DONE、## 未验证=无、verified_against=I。
- 新增 tests/eval-harness.test.ts、eval-meter-proxy.test.ts、eval-matrix.test.ts：auditor 实跑 37/37（11+14+12）；typecheck、docs:check exit 0；两个 CLI --help exit 0、缺参 JSON exit 2 无堆栈。
- 全量 npm run check：builder 自报 exit 0、2355/2355、duration 284536.782417。此前一次首次全量因 builder 会话探针临时 clone 占满 /var/folders 卷而 ENOSPC（exit 1，27 fail、52 处 ENOSPC）；清理其自建的 pf-matrix-probe-* 后独占重跑绿（自报；auditor 只读日志核对，日志无 pf-matrix-probe 字样）。lead 未另跑全量。
- 独立审计（auditor-stage-08）另外实跑 37/37、typecheck、docs/check，链/字节/canonical（e1bad45b…）与 13 路径 allowed 全部复验；无 P0/P1/P2；详见 `docs/engineering/tasks/交付-PF-STAGE-AUD-08.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-08/`。
- lead 直接复核：审计回执 `check-return` exit 0；merge 无冲突；本记录写后在最终 HEAD 上跑 gate。

## 采纳审计建议与裁定

1. **采纳审计结论**：PF-TOKEN-02-EVAL-HARNESS-01 单包 ACCEPTED；PF-STAGE-AUD-08 ACCEPTED。
2. **范围**：只认离线 harness（计量代理 + 矩阵执行器 + fake 上游/executor）；不代表真实 D2、真实模型/网络/宿主/账单、完整 E1-B4-E3-E4 已通过。
3. **独立性**：审计由 lead 另派的 DSH 子会话 auditor-stage-08 执行，与 builder-eval-harness-01、lead 不同；runs 台账 total 0，不能证模型异源/盲评；接受为不同会话的独立审计。
4. **全量限制**：全量由 builder 自己跑并留日志；lead、审计均未重跑；审计只读核对 /tmp 日志（失败/成功两份）。接受该限制，未验证项保留。
5. **ENOSPC 自述**：auditor 核对日志确有 52 处 mkdtemp ENOSPC 与失败→成功两份全量；但“只清理自建 probe 目录、5.2G”为 builder 自述，日志无直接证据。接受为已披露限制，不阻断。
6. **经验**：本包 ## 本次发现无新增；未改经验账本/kit。
7. **不做**：本包无真实模型/网络调用、无新的预算授权；未 push。

## 未验证（保留）

- 全量 npm run check 未由 lead 或审计重跑；日志无 commit/cwd 绑定；历史红→绿与 ENOSPC 的 probe 清理细节未重演。
- 真实 D2、真实模型/网络/DSH 宿主、provider/session、账单、完整 E1-B4-E3-E4 未验证（范围外）。
- 模型/会话血缘无本地台账；非 macOS/Node 24.14.1 平台等未验证。
- gate 结果见 `docs/engineering/evidence/gate-latest.json` 与 flow 日志。

## 下一步

- 在合并后最终 HEAD 上跑 gate 并生成 review pack。
- 之后按 D2 预登记准备 lock / 8 个独立 clone / 8 份 prompt 与 runtime 的成立（lead/setup），再派 PF-TOKEN-02-EVAL-01；任何真实调用不得超过 approvalRef LEAD-P3-BUDGET-2026-12-23 的 360,444,000u 总帽。
