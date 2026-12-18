---
title: 交付记录 · PF-ROUTE-HEALTH-01
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-e2-builder
last_verified: 2026-12-18
verified_against: 877536cc124c82e67146d77625d5ba8382e1bc05
---

## 一句话结果

新增纯本地、无授权的 `explainRouteHealth` 建议视图。不接入 runner、门禁、外部渠道、实际选择或模型配置。

## 变更文件

- `src/core/model-routing.ts`
- `tests/route-health.test.ts`
- `docs/engineering/evidence/PF-ROUTE-HEALTH-01/red.log`
- `docs/engineering/evidence/PF-ROUTE-HEALTH-01/green.log`
- `docs/engineering/evidence/PF-ROUTE-HEALTH-01/positive.md`
- `docs/engineering/evidence/PF-ROUTE-HEALTH-01/negative.md`
- `docs/engineering/evidence/PF-ROUTE-HEALTH-01/positive.json`
- `docs/engineering/evidence/PF-ROUTE-HEALTH-01/negative.json`
- `docs/engineering/evidence/PF-ROUTE-HEALTH-01/manifest.json`

## 逐条判据结论

- C1：合成固定输入重复结果一致。批准候选仅来自传入清单，负责人席位优先。既有 explain 里冻结的顺序/分数/权重及原贡献条目只读承接，供复核的 scorecard 引用不用于学权重。额度读数带来源和时间；只有显式允许时，已报告额度问题才可调整离线建议顺序。
- C2：未报或互斥额度和重置留空；超时、额度和未知分别标注。认证、授权、安全、策略暂停阻断建议且无切换动作；同后端两个壳只计一个已证实后端，未知不计独立。没有模型配置或运行入口修改。
- C3：冻结集成点中 A2 为离线会计证据、C1 为本地观察证据，仅使用这两个范围。只改模型路由的无副作用视图、合成夹具和交付证据，精确绑定见清单。

## 验证证据

**先红**：冻结基线没有新视图；`node --test tests/route-health.test.ts` 退出 1。原件保留在 Builder scratch，展示版见 `docs/engineering/evidence/PF-ROUTE-HEALTH-01/red.log`。
**后绿**：`node --test tests/route-health.test.ts tests/routing-policy-v1.test.ts` 9/9；类型与文档检查退出 0，见 `docs/engineering/evidence/PF-ROUTE-HEALTH-01/green.log`。正反输出、读数和暂停见本轮 `positive.md` / `negative.md`。

## 未验证

没有接入 CLI 或执行路径。没有真实供应商调用、额度、认证/重置行为、调度、真实渠道替换或完整套件；不得当作实际许可、权重学习或正式验收。

## 自决记录

既有行权重与评估算法不变；若负责人席位非已批准项或有效范围有阻断，只报告诊断，建议和顺序为空。已证实后端需要有来源的同一标识，壳或别名不推断身份。

## 需要人工复核

审阅同一冻结数据的排序与实测停止对照，并保持真实路径未验证。

## 需要决定

- needs: lead
- blocking: false
- question: 是否按冻结候选独立复验只读建议？
- options: （A）独立复验；（B）证据未闭合退修。
- recommendation: A，不接入任何实际调用或自动动作。
- consequence: 只结算无副作用的离线诊断。

## 经验系统交付检查

- 采纳 LESSON-GEN-010：仅用纯合成输入复核外部依赖零副作用。

## 本次发现

无新增
