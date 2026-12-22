---
title: 审查-PF-SECONDWAVE-01 · 下一阶段第二波四包（TOKEN-02 / BUDGET-GATE-01 / RUN-EVIDENCE-01 / RUN-CONTINUE-01）
doc_type: review
status: ACCEPTED_WITH_LIMITATION
owner: lead
last_verified: 2026-12-22
verified_against: c27a62df481effa17549bf81d347949de4d64d16
---

# 审查 · 下一阶段第二波四包（2026-12-22）

## 结论

- **PF-TOKEN-02（无损角色视图）：ACCEPTED。** C1–C6 经独立审计逐条复算为 met，新增测试 30/30。
- **PF-BUDGET-GATE-01（本地预算闸）：ACCEPTED。** C1–C6 met，新增测试 37/37。
- **PF-RUN-EVIDENCE-01（运行证据包）：ACCEPTED。** C1–C6 met，新增测试 33/33。
- **PF-RUN-CONTINUE-01（同会话续写状态识别）：ACCEPTED。** C1–C6 met，新增测试 42/42。
- **PF-STAGE-AUD-03（独立审计）：ACCEPTED，建议被 lead 采纳。**
- 本记录收口下一阶段离线 P2：四支工具交付已验收（离线范围）。上一阶段的 B4、C6、C3、C5、E1 与 E3/E4 前件仍未收口；下一步真实调用阶段需要负责人单独批准预算/宿主窗口。未 push。

## 对象与水位

- 冻结基线 S2 = `1e8f2db8b210d851b3f1fec68984d0da6196a7fe`（tree 508b8160544aac151275327bc4dffee1d756671b）。四包 task JSON 的 repo.head=128c63b / tree 96cdc05 是作者观察 H，不用于 diff/check-return。
- PF-TOKEN-02 final `cd794ce31f694797e17503005efc161a2f0d41d7`；链 52d2363（实现）→ 9402dd4（回执）→ cd794ce；diff 10 路径。
- PF-BUDGET-GATE-01 final `14ca0accd93a21eca9cefc546242c05f848b6c47`；链 63f4c0e → 9c75026 → 14ca0ac；diff 17 路径。
- PF-RUN-EVIDENCE-01 final `dd43935a557af1cf999707c924c5b84a5210b810`；链 52f8796 → 97e6677 → db4453f → dd43935；diff 10 路径。
- PF-RUN-CONTINUE-01 final `1920a1e0e8fd801fe8cf6348e3addae1828014f3`；链 cf89ba8 → f4790ba → 1920a1e；diff 10 路径。
- 审计在 main `c27a62df481effa17549bf81d347949de4d64d16` 执行；审计产物提交 `41db7d767cb9fc608b80c052a751043db2c1edc3`；merged main = `ef674fa880aeed5b2406fbe4b0d28d8dfc3371fd`。

## lead 复核与验证

- 四支在各自 final、`--base=S2` 下 `check-return` 均 exit 0、errors 0 / warnings 0（lead 复核；审计重跑同样）。
- 独占全量测试（C5）：lead 的 shell 在 danger-full-access 下逐支（同一时刻只有一个全量进程）代跑 `npm run check` 均 exit 0：
  - TOKEN @9402dd4：2084/2084，293693.984 ms；
  - BUDGET @9c75026：2091/2091，270091.398583 ms；
  - EVIDENCE @db4453f：2087/2087，264181.963292 ms；
  - CONTINUE @f4790ba：2096/2096，263501.110583 ms。
- 早期四支在共享主机并发跑全量（load>200）时曾出现 managed-job-cli M2/M4、perf.test P1、run.test 超时等失败；lead 终止并发进程组，逐支独占复跑后全部未重现、exit 0；这属于并发负载环境问题，不是代码缺陷（已记为 OP-008）。
- 每支 pre-final→final 只改 C5.md 与回执（2 路径），无源码/测试改动；审计逐支实跑新增测试 30/30、37/37、33/33、42/42，被审 24/24 条判据 met（见审计回执）。
- 审计回执 check-return（`--base=c27a62d`）exit 0、0 errors / 0 warnings；证据见 `docs/engineering/evidence/PF-STAGE-AUD-03/`。

## 采纳审计建议与裁定

1. **采纳审计结论**：四包逐包 ACCEPTED、整体 ACCEPTED。
2. **独立性**：审计由 lead 另派的 DSH 子会话 `auditor-stage-03` 执行，与四个 builder 子会话、lead 均不同；DSH 子代理不写 agent-runs，本地 runs 对各包 total 0，不能证明模型异源或盲评。**接受为不同会话的独立审计**，不写成外席/不同模型证明。
3. **C5 全量检查限制**：只在 pre-final 上由 lead 代跑并通过；审计只读核对了日志与数值，未独立重跑全量；final 未改代码/测试。lead 接受该限制，未验证项保留。
4. **verified_against 口径**：接受指向实现/证据提交 I（52d2363 / 63f4c0e / 52f8796 / cf89ba8），最终 HEAD 是后置的仅文档提交。
5. **O-1（P2，RUN-CONTINUE C2/C3/C4 证据第4节仍写 40 tests）**：最终 C5/回执及审计实跑为 42/42；实际套件覆盖完整，仅文字未刷。接受为 P2 文档观察，不要求返工，后续可统一刷新。
6. **经验**：OP-008（全量测试门禁须独占、无重复全量进程；来自 PF-TOKEN-02）与 OP-009（临时锁文件须在写 manifest 后、最终快照前移除；来自 PF-RUN-EVIDENCE-01）已由 lead 用 lesson add 抓入 operator 账本。未升级为通用库（kit 不可用），不在本记录自动 promote；其他两支无新增。
7. **不做**：本轮无真实模型/网络调用、无新的预算授权；不 push；D5 不做、旧校准永久 HELD。

## 未验证（保留）

- 审计未独立重跑四支全量 `npm run check`；全量日志不含 HEAD OID，pre-final 绑定依据 lead 陈述、路径、提交/mtime 与仅文档改动。
- 早期并发失败/终止与历史首红（红→绿）为读回，未重演；未复跑 typecheck/docs:check/既有套件（审计未要求）。
- 模型/会话血缘无本地台账；非 macOS/Node 24.14.1 平台、并发/断电故障注入、远端保护等未验证。
- gate 结果见 `docs/engineering/evidence/gate-latest.json` 与 flow 日志。

## 下一步

- 在合并后的最终 HEAD 上跑 gate 并生成 review pack。
- 下一步 P3 真实收口波（D2 真实工具对照、G/C6、C3 双席、C5 面板刷新、E1 四入口）需要负责人单独批准预算与宿主窗口，且先由 Astra 按当前源码写正式任务包。
