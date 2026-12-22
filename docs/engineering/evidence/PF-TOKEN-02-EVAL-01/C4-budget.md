# C4 预算分配、逐请求硬帽与停止

## 结论

新独立 ledger `/private/tmp/pf-token-02-eval-01/ledger.jsonl`（SHA-256 `a68d12d75eb5e244aa78d10fceae9d9fea0cdc9e3c294f4e061fcd4811d1da09`，副本见本目录 `ledger.jsonl`）在 approvalRef `LEAD-P3-BUDGET-2026-12-23` 下 init，totalCap=360,444,000u。8 臂串行执行，全部因单臂规则触发 `budget_truncated`：4 臂达到 32 次请求上限（T2-F、T2-V、T3-V、T3-F），另 4 臂在下一请求尚未转发时因 per-request cap 被本地拒绝（T1-F、T4-V、T4-F 为 body 超 250,282B 上限；T1-V 为计算 reservation 80,229,000u > 80m）。无全局停止（`globalStop=null`），无 active reservation，无重试/补跑/充值。

## 冻结 caps 与实际遵守

- 全局硬总帽 360,444,000u（已结算 + 当前未结预占由 budget-gate 强制）；per-request 80,000,000u；单臂已结算累计 40,000,000u 或上游请求 32 次；单题两臂 80,000,000u；试验最多 256 次请求；重试 0。
- 首次真实请求前 ledger 不存在（activation 记录 admittedBeforeFirstRequest=0）；首个事件为 init，随后 reserve `T1-F--1`。activation 引用 lock SHA-256 `99a1db5b49c1ea526779570b9210bdd221a1114582f2378da5a48714d39bfdb8`（本次完成后复核未变）。
- 所有请求均先 `reserve` 成功后才转发，响应后立即 settle；8 条限制外请求未转发、未 reserve、未计费（本地拒绝）。旧 `/private/tmp/pf-c6b4-*` 账本只读且未写入/未重放。

## 实际 committed（本地保守估计，非官方账单）

| 项 | 值 |
|---|---:|
| ledger totalCap | 360,444,000u |
| spent / committed | **217,976,136u** |
| remaining | 142,467,864u |
| exceeded | false |
| active | null |
| ledger events | 413 |
| 上游转发请求 | 206（另 8 次本地拒绝，总尝试 214） |
| input / output tokens | 363,798 / 55,112 |
| cache_read / cache_creation tokens | 7,117,056 / 0 |
| sum(locallyComputedChargeEstimateU) | 217,976,136u |

## 逐臂预算与触帽触发

| 臂 | 已结算 u | 已结算/40m | 转发请求/32 | 本地拒绝（未转发） | 触发 | 状态 |
|---|---:|---:|---:|---|---|---|
| T1-F | 29,639,916 | 74.1% | 23/32 | T1-F--24：body 271,619B > 250,282B，PER_REQUEST_CAP_EXCEEDED | 下一请求超 per-request cap | budget_truncated |
| T1-V | 15,744,648 | 39.4% | 13/32 | T1-V--14：body 251,046B，reservation 80,229,000u > 80m，PER_REQUEST_CAP_EXCEEDED | 下一请求预占超 per-request cap | budget_truncated |
| T2-F | 30,621,432 | 76.6% | 32/32 | T2-F--33：ARM_REQUEST_CAP（body 200,480B，reservation 65,059,200u 未超 per-request） | 达到 32 次请求上限 | budget_truncated |
| T2-V | 31,677,900 | 79.2% | 32/32 | T2-V--33：ARM_REQUEST_CAP（body 199,805B，reservation 64,856,700u） | 达到 32 次请求上限 | budget_truncated |
| T3-V | 23,359,308 | 58.4% | 32/32 | T3-V--33：ARM_REQUEST_CAP（body 197,695B，reservation 64,223,700u） | 达到 32 次请求上限 | budget_truncated |
| T3-F | 31,450,656 | 78.6% | 32/32 | T3-F--33：ARM_REQUEST_CAP（body 183,016B，reservation 59,820,000u） | 达到 32 次请求上限 | budget_truncated |
| T4-V | 28,517,388 | 71.3% | 23/32 | T4-V--24：body 281,741B > 250,282B，PER_REQUEST_CAP_EXCEEDED | 下一请求超 per-request cap | budget_truncated |
| T4-F | 26,964,888 | 67.4% | 19/32 | T4-F--20：body 323,657B > 250,282B，PER_REQUEST_CAP_EXCEEDED | 下一请求超 per-request cap | budget_truncated |

- 触发证据：`records/<arm>--<n>.json` 的 `decision=local_reject`、`error.code`、`bodyBytes`、`reservationU`；以及 `results.json` 每臂 `status=budget_truncated`、`metrics.localRejectReasons.arm_budget_truncated=1`、`proxyGlobalStop=null`。
- 所有已转发请求均为 HTTP 200 且 `settleReasons.complete-usage`（每臂 23/13/32/32/32/32/23/19），无缺 usage/超时/非 2xx 的请求；没有按最坏 reservation settle 的请求。
- 触帽后该臂未再获准转发；其余臂继续（严格按冻结 runOrder：T1-F→T1-V→T2-F→T2-V→T3-V→T3-F→T4-V→T4-F），因此证明「单臂 budget_truncated 不导致全局失败」。
- 实际总支出 217,976,136u 低于总帽；未发生全局预算不足或认证/配额错误。

## 未验证 / 限制

- 本地估计非官方账单、非实际扣费；served-model 未证。
- 不将本轮结果外推为 8 臂都能达到 40m；4 个臂更早触发 per-request 上限。
