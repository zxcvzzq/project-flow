# C4 新预算池、caps、逐请求 ledger 与停止原因

结论：**met**。本席逐行重算 R2 ledger：685 条、1 init + 342 reserve + 342 settle，settled=596,554,628u、remaining=123,445,372u、active=null；6 臂 budget_truncated、T4-V global_stopped、T4-F not_run_global_stop。

## 池与 caps

- `results.ledger.path`、config.proxy.ledgerPath、lock.ledgerPath 均为 `/private/tmp/pf-token-02-eval-01-r2/ledger.jsonl`；approvalRef=`LEAD-P3-BUDGET-R2-2026-12-23`；新池 unit=u、totalCap=720,000,000、perRequestCap=125,000,000、armSettledCapU=70,000,000、armRequestCap=64，lock 中 maxTotalRequests=512（8×64）。`config.proxy` 与 lock.proxy 的 cap/rates/timeout 值逐字段相同（total/perRequest/armSettled/armRequest=720m/125m/70m/64，rates inputMiss300、cacheHit6、cacheWrite300、output1200，upstreamTimeout 1,740,000，maxResponseBytes 16,777,216）；results.ledger.summary 的 totalCap/perRequestCap/spent/remaining/exceeded/events/active 与账本重算一致。
- R2 首调前 ledger 不存在由 activation（existsAtActivation=false、admittedBeforeFirstRequest=0）与 preflight（ledgerAbsent=true）记录；D 盘上 ledger 第 1 行确实是唯一 init（seq=1），没有第二个 init。activation/setup 未手动 budget-gate init 的历史状态只有上述记录链可核。
- R1 池未使用：`/private/tmp/pf-token-02-eval-01/ledger.jsonl` 与 D 的 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/ledger.jsonl` 仍同字节（50512 bytes、SHA-256 `a68d12d75eb5e244aa78d10fceae9d9fea0cdc9e3c294f4e061fcd4811d1da09`），R1 results 副本也保持 `e122cdf...`；R1 ledger 另有旧 approvalRef `LEAD-P3-BUDGET-2026-12-23`、total 360,444,000、spent 217,976,136、remaining 142,467,864（本席独立求和）。R2 文件与 cap 均未改旧池，R1 只作只读对照。

## 逐行 schema / 配对 / 合计（本席 Node 直接解析）

- 账本文件：84313 bytes、685 非空行，SHA-256=`746e49c4e8a9ce0db662fb3db0c5802b2e02e27f39134a0d91c9fdc30770b46f`，与 D ledger 副本及 metrics.generatedFrom 的 ledger SHA 一致；results.ledger.summary 的累计值与重算一致。
- 逐行 `v=1`；`seq` 从 1 连续到 685（无缺号/重号）；1 个 init 且位于 seq1（唯一）；342 reserve + 342 settle；每个 reserve 的 `reserved=125000000`，每个 `requestId` 有且只有一次 reserve→一次 settle（无 dangling active、无无主 settle、无重复 requestId）；所有 settle 的 `exceeded=false`；末事件 seq685 为 `T4-V--48` 的 settle。
- 独立相加：spent=596,554,628u；remaining=720,000,000−spent=123,445,372u；active=null（0 个 open reservation）；events=1+342+342=685；exceeded=false。逐臂汇总与 ledger 相同，且逐臂 `results.budget.before/after.spent` 与账本按臂累计相同。
- 公式核对：对本席读取的 `/private/tmp/pf-token-02-eval-01-r2/records/` 348 个 raw meter record，342 个 forwarded 的 charge 与 settle 全部一一对应；341 个完整 usage 按 `input*300 + cacheRead*6 + cacheWrite*300 + output*1200` 计算与实际 charge 均相等；第 342 个 forwarded（T2-F--32，HTTP 502）按 incomplete 固定 125,000,000u 结算。attempts=348=342 forwarded+6 local_reject（没有被拒请求进入 ledger）。
- 整个 R2 attempts 中最大 bodyBytes=373,273（T3-F--16，<400,282B），最大公式 reservationU=122,420,700（T3-F--50，<125,000,000）；无 PER_REQUEST 超限拒绝（6 个 reject 为 5 个 ARM_SETTLED_CAP + 1 个 INSUFFICIENT_REMAINING）。

## 每臂 settled cap、尾请求与 local reject

| 臂 | reserve/settle | arm spent u | 最后一笔 | 最后一笔前 arm settled → 后 | 下一次尝试（不转发） |
|---|---:|---:|---|---|---|
| T1-F | 56/56 | 74,580,180 | `T1-F--56` +10,245,060 | 64,335,120→74,580,180（>70m） | `T1-F--57` local `ARM_SETTLED_CAP`/`arm_budget_truncated`，body135258、reservationU45,492,600，无 ledger 记录 |
| T1-V | 51/51 | 80,207,676 | `T1-V--51` +11,151,660 | 69,056,016→80,207,676（>70m） | `T1-V--52` local `ARM_SETTLED_CAP`，body146475、reservationU48,857,700 |
| T2-F | 32/32 | 154,141,292 | `T2-F--32` +125,000,000 incomplete | 29,141,292→154,141,292（>70m） | 无第33次记录；harness 标 `budget_truncated` |
| T2-V | 45/45 | 70,706,256 | `T2-V--45` +1,559,172 | 69,147,084→70,706,256（>70m） | `T2-V--46` local `ARM_SETTLED_CAP`，body237397、reservationU76,134,300 |
| T3-V | 60/60 | 80,265,744 | `T3-V--60` +10,283,160 | 69,982,584→80,265,744（>70m） | `T3-V--61` local `ARM_SETTLED_CAP`，body146857、reservationU48,972,300 |
| T3-F | 50/50 | 73,213,068 | `T3-F--50` +4,958,004 | 68,255,064→73,213,068（>70m） | `T3-F--51` local `ARM_SETTLED_CAP`，body175171、reservationU57,466,500 |
| T4-V | 48/48 | 63,440,412 | `T4-V--48` +1,680,156 | 61,760,256→63,440,412（<70m） | `T4-V--49` local `INSUFFICIENT_REMAINING`/`global_cap_exhausted`，body235668、reservationU75,615,600，无 ledger 记录 |
| T4-F | 0/0 | n/a | 未开始 | n/a | results errors `GLOBAL_STOP: global_cap_exhausted`；not_run_global_stop |

语义核对：这 6 个 `budget_truncated` 的最后一笔 forwarded 都是在 arm 已结算尚未到 70m 时被允许的在途请求（表中前值<70m），结算后自然越过 70m；下一请求在 reserve 前被本地拒绝，没有转发越限请求。T2-F 没有第33次请求；其第32次被允许时 arm 前值29,141,292u，HTTP 502 后按规则 125m 强制结算。T4-V 的最后一次 reserve 发生时全局 remaining=186,885,784（满足≥125m），最后 settle 后 remaining=123,445,372<125m，因此 #49 不能 reserve。没有 arm 达到 64 请求（最大60）；没有补跑/重试/二次 init/充值/改 cap 的证据。

## 595m 门槛、0/8 与账外事实

- 595,000,000=720,000,000−125,000,000 是下一次 reserve 的必要资金门槛，不是已结算金额的硬上限。本席逐步加总：T3-F 结束后 spent=533,114,216、remaining=186,885,784；T4-V 最后一条 #48 settle 之后 spent=596,554,628（比595m多1,554,628，因该已预占的请求在护栏越过前已发出）、remaining=123,445,372；#49 的 reserve 请求因 123,445,372<125,000,000 被 `INSUFFICIENT_REMAINING` 拒。720m 总 cap 从未被突破。
- 0/8 自然结束的直接原因链：T1-F/T1-V/T2-V/T3-V/T3-F 分别在第56/51/45/60/50次 settlement 越过70m（T2-F 第32次因 HTTP502 强制结算125m而越过）；T4-V 在第48次后 remaining 跌破125m，global stop 后 T4-F 未开始。因此主问题“哪些 arms 未触 cap 到 harness 自然结束”的实测答案是 0/8，不能推断无帽时的完成率。
- T2-F 的详细最坏结算：raw record `id=T2-F--32, decision=forwarded, status=502, usage=null, usageSource=none, usageComplete=false, usageErrors=["non-2xx-status:502"]`；ledger seq278 reserve(125m)、seq279 settle `usage:null, complete:false, incomplete:true, charged:125000000, reason:incomplete`。不是 reservationU=62,249,700，也不能把 unknown usage 记 0；该臂前31个完整 usage settle 合计29,141,292，加125m=154,141,292。
- 官方账单/实际扣费及供应商账户余额本席未读取，不能证；以上是本地 u 账本和本地估价，不是官方账单或 served-model 证明。
