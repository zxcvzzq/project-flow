# C4 R2 新预算池、caps 与真实 budget-gate 停止

## 结论

R2 使用独立新 ledger `/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl`（approvalRef `LEAD-P3-BUDGET-R2-2026-12-23`，totalCap 720,000,000u），首调前不存在、由 `eval-matrix run` 自动 init（首个事件 seq=1 type=init）。7/8 臂启动执行：6 臂 `budget_truncated`（T1-F、T1-V、T2-F、T2-V、T3-V、T3-F），T4-V 为 `global_stopped`（第 49 次尝试被 `INSUFFICIENT_REMAINING` 本地拒绝并触发 `global_cap_exhausted`），T4-F 为 `not_run_global_stop`（未开始）。最终 ledger **spent/committed = 596,554,628u，remaining = 123,445,372u，active=null，exceeded=false**；无超总帽、无重试、无补跑、无充值、无手动 init。T2-F 出现一次上游 HTTP 502/usage 缺失，按规则固定以 perRequestCap=125,000,000u 结算，未触发全局停（不是认证/额度错误）；其余请求 200/complete-usage。

## 冻结 caps（config.proxy 与 lock 一致：capConfigMatches=true）

| 项 | 值 |
|---|---:|
| approvalRef | LEAD-P3-BUDGET-R2-2026-12-23 |
| totalCap | 720,000,000u（¥7.20 口径，仅 R2） |
| perRequestCap | 125,000,000u（body 容量 400,282B；每次 reserve 固定预占 125m） |
| armSettledCapU（按已结算） | 70,000,000u |
| armRequestCap | 64（每臂上游请求上限） |
| 全局最多请求 | 8×64=512 |
| maxTokens | 4096；reservationU = bodyBytes×300 + 4096×1200（常数 4,915,200u） |
| 完整 usage 计费 | input×300 + cache_read×6 + cache_creation×300 + output×1200 |
| incomplete/缺 usage/非 2xx/超时 | 固定 perRequestCap=125,000,000u 最坏结算（不是 reservationU） |
| 全局可用支出上界 | totalCap−perRequestCap = 595,000,000u；spent 超过后下一次 reserve 必 INSUFFICIENT_REMAINING |
| 附加约束 | 不设 harness 无法强制的单题 cap；不重试、不补跑、不自动 R3 |

- config.proxy 实值：totalCap=720000000、perRequestCap=125000000、armSettledCapU=70000000、armRequestCap=64、unit=u；upstreamUrl=http://127.0.0.1:58322/anthropic/v1/messages；ledgerPath=/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl。
- 首请求前 ledgerPath 不存在、admitted=0（activation.json 的 ledger.existsAtActivation=false、admittedBeforeFirstRequest=0；preflight ledger absent=true）。ledger 首事件：`{"v":1,"seq":1,"type":"init","authority":"local-only","approvalRef":"LEAD-P3-BUDGET-R2-2026-12-23","unit":"u","totalCap":720000000,"perRequestCap":125000000}`。未用旧池余 142,467,864u、未向 R1 ledger 写入/重放/复制旧账、未改旧 cap。
- 每臂、每次转发前都先成功后结算：ledger 仅含 init + 342 对 reserve/settle（总事件 685；local reject 6 次不写 reserve、不计费）；`active=null`，无结余 active reservation。

## 实际 committed（本地保守估计，非官方账单）

| 项 | 值 |
|---|---:|
| ledger totalCap | 720,000,000u |
| spent / committed | **596,554,628u** |
| remaining | **123,445,372u** |
| exceeded | false |
| active | null |
| ledger events | 685 |
| reserve / settle | 342 / 342 |
| 上游转发请求 | 342（另 6 次本地拒绝，总尝试 348） |
| input / output tokens（6 个 known 臂） | 730,302 / 121,189 |
| cache_read / cache_creation（同上） | 12,982,656 / 0 |
| sum(locallyComputedChargeEstimateU)（6 个 known 臂） | 442,413,336u |
| T2-F settle | 154,141,292u（31×complete-usage 29,141,292u + 1×incomplete 125,000,000u；tokens/本地估计 unknown，不算 0） |
| results.ledger.summary 与 ledger 一致 | true |

- 费用为本地 ledger/计量代理保守估计，不是官方账单、不是实际扣费，无 served-model 证明。
- `results.json` 的总账字段与手工从 ledger 重算一致：spent 596554628、remaining 123445372、events 685；globalStop = `{"reason":"global_cap_exhausted","detail":"arm T4-V triggered global stop","at":"2026-12-23T07:06:22.251Z"}`。

## 逐臂预算、触帽与停止证据

| 臂 | 状态 | 已结算 u | 已结算/70m | 转发/64 | 总尝试 | 本地拒绝（未转发；账本无 reserve） | reserve/settle | 臂后 remaining |
|---|---|---:|---:|---:|---:|---|---:|---:|
| T1-F | budget_truncated | 74580180 | 106.5% | 56/64 | 57 | T1-F--57: body 135258B, reservation 45492600u, ARM_SETTLED_CAP / arm_budget_truncated（arm settled total already reached the explicit arm settled cap） | 56/56 | 645419820 |
| T1-V | budget_truncated | 80207676 | 114.6% | 51/64 | 52 | T1-V--52: body 146475B, reservation 48857700u, ARM_SETTLED_CAP / arm_budget_truncated（arm settled total already reached the explicit arm settled cap） | 51/51 | 565212144 |
| T2-F | budget_truncated | 154141292 | 220.2% | 32/64 | 32 | 无 | 32/32 | 411070852 |
| T2-V | budget_truncated | 70706256 | 101.0% | 45/64 | 46 | T2-V--46: body 237397B, reservation 76134300u, ARM_SETTLED_CAP / arm_budget_truncated（arm settled total already reached the explicit arm settled cap） | 45/45 | 340364596 |
| T3-V | budget_truncated | 80265744 | 114.7% | 60/64 | 61 | T3-V--61: body 146857B, reservation 48972300u, ARM_SETTLED_CAP / arm_budget_truncated（arm settled total already reached the explicit arm settled cap） | 60/60 | 260098852 |
| T3-F | budget_truncated | 73213068 | 104.6% | 50/64 | 51 | T3-F--51: body 175171B, reservation 57466500u, ARM_SETTLED_CAP / arm_budget_truncated（arm settled total already reached the explicit arm settled cap） | 50/50 | 186885784 |
| T4-V | global_stopped | 63440412 | 90.6% | 48/64 | 49 | T4-V--49: body 235668B, reservation 75615600u, INSUFFICIENT_REMAINING / global_cap_exhausted（budget gate refused the reservation: global remaining budget is insufficient） | 48/48 | 123445372 |
| T4-F | not_run_global_stop | 0 | — | 0/64 | 0 | 无 | 0/0 | — |

- 所有已转发请求都是先 `reserve` 成功后转发、settle 后 active 清零；每臂 settle 后累计达到 ≥70,000,000u 时，后续请求被本地拒绝（ARM_SETTLED_CAP），该臂 status=budget_truncated，不再继续该臂；这些臂没有请求被转发越过该臂上限。**前 6 臂（T1-F..T3-F）settled 皆超过 70m 是已产生最后一条回应后的结算超冲，符合“按已结算 cap”语义，不表示多发了越限请求**；本地拒绝记录见下表。
- **T2-F**：tokens unknown、httpStatuses 200×31 + 502×1；第 32 次（T2-F--32）bodyBytes=191115、reservationU=62249700、status=502、usage=null、usageSource=none、usageComplete=false、usageErrors=["non-2xx-status:502"]、settle={"chargedU":125000000,"eventSeq":279,"reason":"incomplete","complete":false,"incomplete":true,"usageU":null}。按规则该次 settle 固定 125,000,000u（不是 reservation 62,249,700u）。结算后该臂 settled 154,141,292≥70m，harness 记 budget_truncated；无重试，后续臂按固定 runOrder 继续。
- **T4-V / 全局停**：T4-V 前 48 次转发均 complete-usage，settled 63,440,412u；第 49 次本地拒绝记录 T4-V--49：bodyBytes 235,668、reservationU 75,615,600、error.code=INSUFFICIENT_REMAINING、rejectReason=global_cap_exhausted（未转发、未 reserve）。此时 ledger remaining=123,445,372u < 125,000,000u（spent 已超过 595,000,000u 门槛），触发 globalStop（{"reason":"global_cap_exhausted","detail":"arm T4-V triggered global stop","at":"2026-12-23T07:06:22.251Z"}），T4-V status=global_stopped（errors GLOBAL_CAP_EXHAUSTED），T4-F status=not_run_global_stop（errors GLOBAL_STOP: global_cap_exhausted: arm T4-V triggered global stop），未发请求、无 pack/grader/receipt。
- 所有本地拒绝（未 reserve、未计费）：

| 臂 | 本地拒绝 id | bodyBytes | maxTokens | reservationU | rejectReason | error.code |
|---|---|---:|---:|---:|---|---|
| T1-F | T1-F--57 | 135258 | 4096 | 45492600 | arm_budget_truncated | ARM_SETTLED_CAP |
| T1-V | T1-V--52 | 146475 | 4096 | 48857700 | arm_budget_truncated | ARM_SETTLED_CAP |
| T2-V | T2-V--46 | 237397 | 4096 | 76134300 | arm_budget_truncated | ARM_SETTLED_CAP |
| T3-V | T3-V--61 | 146857 | 4096 | 48972300 | arm_budget_truncated | ARM_SETTLED_CAP |
| T3-F | T3-F--51 | 175171 | 4096 | 57466500 | arm_budget_truncated | ARM_SETTLED_CAP |
| T4-V | T4-V--49 | 235668 | 4096 | 75615600 | global_cap_exhausted | INSUFFICIENT_REMAINING |

- 已转发请求中最大 bodyBytes=373,273、最大 reservationU=122,420,700（<125,000,000）；没有 PER_REQUEST_CAP_EXCEEDED 本地拒绝。仅发生臂 settled cap（5 次本地拒绝）与全局剩余不足（1 次本地拒绝）。
- 实际执行顺序严格为冻结 runOrder：T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→(T4-F not_run)。没有任何重试、补跑、换模型或自动 R3。

## 与 R1 的关系 / 限制

- R1（旧池 360,444,000u、旧 caps）结果只读保留：R1 results.json SHA-256 `e122cdf340227ca86409181b4d058b73ae246e7b1b4ddb975b04b0234b6cc9af`、ledger `a68d12d75eb5e244aa78d10fceae9d9fea0cdc9e3c294f4e061fcd4811d1da09`；R1 的 8/8 budget_truncated、committed 217,976,136u 未被改/未被复制进 R2；R1 剩余 142,467,864u 未用于 R2。R2 的 caps 按预登记由 R1 实测重算，属冻结值而非本次重估。
- 720m 不是线性可用；本轮实际 spent 596,554,628u 已越过 595m 门槛，remaining 123,445,372u 不足一次新 reserve，因此 T4-F 未开始。未充值、未改 cap、未补跑，按规则停。
- 未验证：官方账单/实际扣费（本地估计）；served-model；T2-F 的 usage 与实际 token 成本（unknown）；被截断 7 臂在无帽条件下是否能自然完成（censored，不推断）。T2-F run-evidence 独立 verify 失败见 C5。
