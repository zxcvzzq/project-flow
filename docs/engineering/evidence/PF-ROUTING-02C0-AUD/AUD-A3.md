# AUD-A3 · 窗口与身份独立复核

- UTC asOf=2026-12-04T00:00:00.000Z；下界=asOf−30×86400000ms=2026-11-04T00:00:00.000Z，与 clock.lowerInclusive 一致；脚本用整数毫秒闭区间比较。
- 端点包含：w-upper（==asOf）与 w-lower-a/w-lower-z（==下界）均入合格集。
- 毫秒反例：w-upper-after（asOf+1ms）排除；w-lower-before（下界−1ms）排除。expected.excluded 理由 after_asOf / before_inclusive_lower_bound 与独立推导一致。
- 最近 5 个不同任务：合格序 [w-upper, w-recent, w-mid, w-lower-plus, w-lower-a, w-lower-z]（eligibleTaskOrder 逐项一致）；w-recent 跨别名两尝试合并 D=−1+1=0 仍占样本；w-mid 重复 eventId 只计一次。
- 排除本单：current（T 可为 +5）不入历史。
- 第 6 项淘汰理由：w-lower-z 与 w-lower-a 同毫秒（11-04T00:00:00.000Z），ASCII "w-lower-a"<"w-lower-z"，名额已满 → sixth_same_time_taskId_after_w-lower-a。
- 别名合并：a 与 a-shadow 同三元组 (fixture-a,model-a,high)，M2/M3 候选去重保留首个别名 a；a-default effort=null 独立。
- 四重隔离：isolated-effort（effort null）/ isolated-role（auditor）/ isolated-profile（another-pool）/ isolated-project（another-project）各只在对应查询入样，主查均不纳入；四个隔离查询各得唯一 [1,0,0,1,1] 样本。
- H_a(main)=1+0+1+1+1=4，s=[4,−2]，P_a=0.7029767062808198 与 expected 逐位一致。

证据：recompute-run1.json M3 节、compare.txt、hand-calc.md M3 节、expected.excluded/eligibleTaskOrder。
结论：A3 成立。
