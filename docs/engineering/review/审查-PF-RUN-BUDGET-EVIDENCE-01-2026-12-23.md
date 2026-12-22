---
title: 审查-PF-RUN-BUDGET-EVIDENCE-01-2026-12-23 · E1-D 前台 run 的预算+证据组合
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-23
verified_against: 927efab1d18f718b5424e64a49ff2779392f39b8
---

# 审查 · PF-RUN-BUDGET-EVIDENCE-01（E1-D，2026-12-23）

## 结论

- **PF-RUN-BUDGET-EVIDENCE-01：ACCEPTED（仅 E1-D：前台 flow run 的显式预算闸与 run-evidence 组合离线片）**。C1–C6 经独立审计逐条复算为 met。
- **PF-STAGE-AUD-11（独立审计）：ACCEPTED，建议被 lead 采纳。**
- 本包只证明组合排序（reserve→begin→queue/start→spawn→settle→seal）、begin 失败先最坏结算、attempt1/no fallback、fake 普通证据仍 unknown→ok=false、无伪造 budget-before/after。**整项 E1 仍未收口**（真实宿主/模型、owner 签发/信任根/原件库、旧包政策、managed 组合仍未做）；本包也不代表 B4 闭合。

## 对象与水位

- 冻结基线 S10 = `d39676f57e349778f9532d4392ddf762dc64bbe8`（tree b5465cce0d0537d3f2d99c3b6ba38861823b88dc）。
- 实现提交 I = `28affa49c00d643607bfbd5dcd9151125ec6a1c0`；最终交付 D = `00c09437dd942e6d73636003fb38a5e8b1d881fa`（tree 189fc2fe75af4453c6bd5997bb4e1b388e571bf1）；S10→I→D 唯一链，diff 19 路径（3 src + 2 tests + C1–C6/日志 + 回执）。
- 审计在 main `927efab1d18f718b5424e64a49ff2779392f39b8` 执行；审计产物提交 `0cd7ac618304ca3b7ad54ae2fb6e61d8e9e71f47`；merge main = `1ba1068b284d9e8e5d7a71c4d8d071d3c65e9c4a`。

## lead 复核与验证

- `check-return`（final，`--base=S10`）：exit 0、errors 0 / warnings 0（lead、auditor 重跑一致）；回执 status=DONE、## 未验证=无、verified_against=I。
- 新 tests/run-budget-evidence-runner.test.ts 30/30；六文件定向 213/213；typecheck、docs:check exit 0（auditor 实跑）。
- 全量 npm run check：builder 自报 exit 0、2410/2410、duration 306265.806792（首次 120s 中断后独占重跑；原始 /tmp/full-check-2.log，提交 full-check-summary.log 为手写摘要）。lead 未另跑全量。审计只读核对，未独立重跑。
- 审计另记录两条 P2 信息性限制：提交的 red-before-green.log 只列 24 个红侧失败名中的 14 个且无 30/6/24 汇总（汇总仅在 /tmp/...red-before.log，无 cwd/commit/exit 绑定）；全量摘要为手写、原始日志在 /tmp。审计未在 S10 临时副本重跑红侧。
- 独立审计（auditor-stage-11）实跑 30/30、213/213、typecheck、docs/check；链/字节/canonical（ab18b891…）与 19 路径 allowed 全部复验；无 P0/P1/P2 验收缺陷；详见 `docs/engineering/tasks/交付-PF-STAGE-AUD-11.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-11/`。
- lead 直接复核：审计回执 `check-return` exit 0；merge 无冲突；本记录写后在最终 HEAD 上跑 gate。

## 采纳审计建议与裁定

1. **采纳审计结论**：PF-RUN-BUDGET-EVIDENCE-01 单包 ACCEPTED；PF-STAGE-AUD-11 ACCEPTED。
2. **范围**：只认 E1-D 离线组合片（reserve 成功后、queue/start/spawn 之前 begin；外层 catch 先 worst-case incomplete settle 再 seal；attempt1/no fallback；fake 普通证据仍 unknown/ok=false；不伪造 budget-before/after；reserve 被拒无 runEvidence）。整项 E1 仍 BLOCKED；不认证真实模型/网络/凭据/账单/provider/外部宿主、B4 或其它包。
3. **独立性**：审计由 lead 另派的 DSH 子会话 auditor-stage-11 执行，与 builder-run-budget-evidence-01、lead 不同；runs 台账 total 0，不能证模型异源/盲评；接受为不同会话的独立审计。
4. **全量限制**：全量由 builder 自己跑并留 /tmp 日志；lead、审计均未重跑；接受该限制，未验证项保留。
5. **P2 信息性限制**：red-before-green.log 只列 14/24 失败名、无 30/6/24 汇总；全量摘要为手写、原始在 /tmp。接受为已披露限制，不阻断；不据此宣称独立复现了红侧或全量。
6. **经验**：本包新经验候选已由 lead 抓为 OP-012（operator 账本）；未自动 promote，未改 docs/kit。
7. **不做**：本包无真实模型/网络调用、无新的预算授权；未 push。

## 未验证（保留）

- 审计未独立重跑全量；全量日志无 cwd/commit 绑定、首次 120s 截断无原始日志；红侧 /tmp 日志无 cwd/commit/exit 绑定、未在 S10 副本重跑。
- 真实模型/网络/凭据/账单/预算批准/provider/外部宿主不在范围；仅 macOS + Node v24.14.1 + npm 11.11.0。
- 模型/会话血缘无本地台账；未认证整项 E1/B4 收口。
- gate 结果见 `docs/engineering/evidence/gate-latest.json` 与 flow 日志。

## 下一步

- 在合并后最终 HEAD 上跑 gate 并生成 review pack。
- E1 剩余：真实宿主/模型、owner 签发/信任根/原件库、旧包政策、managed 的组合等；D2 后的预算选择（保留余额另批 / 用剩 ¥1.42 再试 / 先停）仍待负责人决定。
