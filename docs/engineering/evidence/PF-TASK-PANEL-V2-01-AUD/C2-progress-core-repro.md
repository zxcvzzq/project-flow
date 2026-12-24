# C2 · 当前阶段口径、Rules A/B/C、5 条富化列表与 displayTitle

- 独立脚本 `scripts/c2-progress-core.mjs` 仅从干净 D 导入/调用真实 CLI 与 `formatDisplayTitle`，所有夹具在系统临时目录，不写仓库；运行 `node scripts/c2-progress-core.mjs <tmp-base>` → exit 0。
- 已覆盖：① formatDisplayTitle 7 组断言（去源码路径括号、保留业务括号、去重复前缀、100 字符上限）；② 当前阶段 `reviewScope=plan` 与新阶段切清、显式 all 兼容、无计划/同日双计划 unknown 且两列表为空与 passRate=plan_unknown；③ 7 条未采纳/7 条 recent 的日期倒序、限 5、`unadoptedTotalCount`、`date/title/displayTitle/role` 等富化、provable date；④ Rule A/B/C 正反例：直接 CHANGES_REQUESTED/BLOCKED 移出、早于回执的审查不移出；正文引用/完整 token 移出、fence/DRAFT/SUPERSEDED/边界词/过期引用不移出；每目标都被 lead 接受才移出、缺目标/非标准结论/旧审查/单方 ACCEPTED 都保留；passRate 仅计合法 formal review（非标准决策单不污染）。
- 关键观察：单方 `LONE-AUD` 的 `ACCEPTED` 仍保留在 unadopted 且 `awaitingLeadAdoption=true`；B 场景 `recent` 在 plan/all 下均为 RV-05,RV-06,RV-04,RV-03,RV-02（5 条）；未知 plan 返回 `no_active_plan_discovered`，同日双计划返回 `ambiguous_plan_candidates`。
- 判定：C2 met。

## 原始独立复跑输出

```text
A formatDisplayTitle: 7 assertions PASS
B enrichment/order/limit/passRate: PASS unadopted=U-05,U-06,U-04,U-03,U-02 recentPlan=RV-05,RV-06,RV-04,RV-03,RV-02 recentAll=RV-05,RV-06,RV-04,RV-03,RV-02
C scope switch/unknown/ambiguous: PASS oldCleared=true unknown=unknown/no_active_plan_discovered ambiguous=unknown/ambiguous_plan_candidates
D Rules A/B/C: PASS retained=CP-NEG,CP-OLD,CP-PARTIAL,A-DRAFT,A-EARLY,A-SUPERSEDED,B-STALE,B-BOUNDARY,B-DRAFT,B-FENCED,B-SUPERSEDED
D lone single-side ACCEPTED: PASS retained with awaitingLeadAdoption=true
C2 AUDIT SCRIPT PASS
```
