---
title: 审查-PF-RUN-EVIDENCE-02-2026-12-23 · E1-B2 前台 run-evidence 接线
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-23
verified_against: 72552388ec9f6a8a5a165c15aa9475850d0d21f4
---

# 审查 · PF-RUN-EVIDENCE-02（E1-B2，2026-12-23）

## 结论

- **PF-RUN-EVIDENCE-02：ACCEPTED（仅 E1-B2 首片：前台 flow run 的 run-evidence 接线）**。C1–C6 经独立审计逐条复算为 met。
- **PF-STAGE-AUD-06（独立审计）：ACCEPTED，建议被 lead 采纳。**
- E1 仍未收口：B3（run-continue 接线）、managed 预算/证据组合、真实模型/宿主等未做；本结论不认证完整 E1。

## 对象与水位

- 冻结基线 S5 = `d4c47c09549aaedc3bf3c3c353fc703d82b90b0d`（tree 55c2adb1fb8523fc26cacd7d344593215888e334）。
- 实现提交 I = `e00901b20ffca12a405a503f8099af4d4fe53719`；最终 D = `3b92d9ad2d5077a183834806b152b2da7243950b`（tree bd6bc4877b37a17f88f95c5935cae04ae630959a）；S5..D 13 路径（6 src/tests 变更/新增 + 6 证据 + 回执）。
- 最终回执状态实读为 **status: DONE**，verified_against=I，未验证为“无”。（此前 lead 转述的 DONE_WITH_UNVERIFIED 有误，已按 D 的实际文件纠正，并已告知 Astra/审计。）
- 审计在 main `72552388ec9f6a8a5a165c15aa9475850d0d21f4` 执行；审计产物提交 `c682e7c23b29c655089b7d8e5401bcc2dcb96b00`；merge main = `5bfb276fb2fcd27427b7c1370b56cfa3f459a12f`。

## lead 复核与验证

- `check-return`（PF-RUN-EVIDENCE-02 final，`--base=S5`）：exit 0，errors 0 / warnings 0（lead 与审计重跑一致）。
- 定向测试：tests/run-evidence-runner.test.ts 32/32；四文件（runner + run-evidence + run + run-budget）145/145；typecheck、docs:check exit 0。
- 全量 `npm run check`：builder 自报 exit 0、2278/2278、duration_ms 275913.060375（/tmp/pf-b2-fullcheck2.log）；lead 在 DSH danger-full-access 下独占代跑亦 exit 0：tests 2278 / pass 2278 / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms 289089.558542，log /tmp/pf-lead-recheck-pf-run-evidence-02.log、.exit。两者 duration 不同、分别记录，不混用。
- 独立审计（auditor-stage-06）实跑 32/32、145/145、typecheck、docs:check；链/树/字节/canonical（55d91384…）与 13 路径 allowed 全部复验；无 P0/P1/P2 验收缺陷；详见 `docs/engineering/tasks/交付-PF-STAGE-AUD-06.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-06/`。
- 审计程序偏差：audit-06 两次临时重定向误落到 .worktrees/audit-c2-* 与 .worktrees/help-output.*（允许写集外的 untracked scratch，不在被审 worktree），随后移入允许证据目录并从 .worktrees/ 删除。lead 复核 .worktrees 下无残留、git status 只有允许的审计产物；无 tracked 修改。接受为已纠正的过程偏差（P2 观察），不推翻审计所据内容。
- lead 直接复核：审计回执 check-return exit 0；merge 无冲突；本记录写后在最终 HEAD 上跑 gate。

## 采纳审计建议与裁定

1. **采纳审计结论**：PF-RUN-EVIDENCE-02 单包 ACCEPTED；PF-STAGE-AUD-06 ACCEPTED。
2. **范围**：只接受 E1-B2 首片（显式 --run-evidence-root/--run-evidence-label；独立 clean clone + baseline；begin/seal 抽成可导入服务、CLI 变薄；与 B1 预算选项/--managed 互斥；缺观察→unknown 诚实；证据启用时 RunResult.ok 需 verified+success；只 attempt 1 不 fallback）。B3、managed、真实模型/宿主/计费不在本包。
3. **独立性**：审计由 lead 另派的 DSH 子会话 auditor-stage-06 执行；runs 台账 total 0，不证模型异源/盲评；接受为不同会话独立审计。
4. **全量**：审计未独立重跑全量；lead 代跑与 builder 自报均 exit 0、各自日志/时长分别记录；未验证项保留。
5. **经验**：本包本次发现“无新增”或无 GEN；按回执记录 adopted 项，不改账本/kit。
6. **不做**：无真实模型/网络/宿主流；未 push。

## 未验证（保留）

- 审计未重跑全量；builder 全量日志无显式 exit/commit/env 绑定（builder 自报）；lead 日志无嵌入 OID。
- 真实模型/网络/宿主/provider session/计费、managed、B1 组合、B3（run-continue）未验证。
- 模型/会话血缘无本地台账；非 macOS/Node 24.14.1 平台等未验证。
- gate 结果见 `docs/engineering/evidence/gate-latest.json` 与 flow 日志。

## 下一步

- 在合并后最终 HEAD 上跑 gate 并生成 review pack。
- E1-B3（run-continue 接线）、managed 组合、真实调用阶段（D2/G/C3/C5）与 E3/E4 前件、push 与 agent PF 同步仍待负责人决定。
