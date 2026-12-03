---
title: scorecard.v1 冻结契约（PF-OBS-02S）
doc_type: plan
status: FROZEN
owner: builder sub-session (external-executor, cc-qwen38-flash)
reviewer: lead
last_verified: 2026-12-04
verified_against: 560416d
risk: L2
---

# scorecard.v1 冻结契约

2026-12-04 · 任务 PF-OBS-02S · 上位计划 [PF-OBS-01 §二](PF-OBS-01.md)（scorecard.v1）与 [PF-ROUTING-02 §六](PF-ROUTING-02.md)（02C 评分；仅用于边界区分，本契约不实现评分）。
本文件冻结 `flow scorecard --json` / MCP `flow_scorecard`（后续 B1/B2/A4 批实现）的只读契约、指标语义与夹具映射。本批交付 = 契约 + 合成夹具 + 手算证据；不含任何实现代码、CLI/MCP 注册、宿主接入或路由改动。

## 一、版本与兼容

- `schema` 固定 `"scorecard.v1"`；指标口径版本 `metricPolicyVersion: "scorecard-metrics.v1"`（本文件第二节即该版本的定义）。
- v1 允许新增可选字段；改指标含义、状态枚举语义或主键必须升版本。消费方遇到未知 `schema`/`metricPolicyVersion` 提示不支持，不得猜测。
- 与 PF-ROUTING-02 02C 的关系：02C 是**选人评分**（D/Q/R → 概率），scorecard.v1 是**只读描述统计**。两者共享事实定义（attempt、裁决、finding、归因），但本契约不输出分数、权重或选择概率，也不读取/写入 `models.json` 评分状态。

## 二、请求（只接受以下参数）

```json
{
  "roots": ["<授权根 ID>"],
  "role": "builder | auditor | planner | reviewer | 省略",
  "window": { "from": "<ISO-UTC>", "to": "<ISO-UTC>" },
  "asOf": "<ISO-UTC>",
  "cursor": "<不透明游标> | 省略"
}
```

- `roots`：只能从宿主已授权根集合中选择不透明 ID；不接受文件路径、命令、URL 或任意项目名。缺失时使用宿主注入的授权集，绝不回退到进程 cwd（沿用 A2 已验收行为）。
- `role`：可选过滤；值限四枚举。
- `window`：默认 30 天，**左闭右开** `[from, to)`；`to` 缺省 = `asOf`，`from` 缺省 = `to − 30d`。窗口判定按事件可证时间 `at`；`at == from` 计入，`at == to` 不计入（计入 `diagnostics.out_of_window`）。
- `asOf`：评估冻结时刻（UTC）。窗口内“已等待”类时长一律以 `asOf` 计算，绝不读宿主实时时钟；同一输入 + 同一 `asOf` 必须逐字节同结果。
- `cursor`：绑定 `snapshotId`；快照变化时旧游标返回带原因的错误信封（无栈），提示刷新。
- 其余键一律拒绝（`additionalProperties: false`，非法查询整体失败，exit 2 / JSON-RPC -32602）。

## 三、响应信封与每项目结构

```
{ schema, asOf, snapshotId, projects[], evidence[], diagnostics[], nextCursor }
```

`projects[i]`：

```
{ projectId, name, window{from,to}, metricPolicyVersion,
  modelCards[], leadBatches[], coverage }
```

- 稳定键排序（projectId → 卡键字典序 → batchId×leadId），游标绑定快照；分页只增行不重排。
- 单项目无权限/截断/坏行/版本不可读 → `diagnostics[]` 记 `{projectId, reason, count}`，其他项目继续出数。

## 四、事实值（所有派生值统一）

`{ "value": …, "state": "known|unknown|partial|conflict", "reason": …, "evidenceIds": […], "sampleRefs": […] }`

- `unknown` / `conflict` 的 `value` 必须为 `null`；`reason` 必填。
- `partial`：明示已知范围与未覆盖数（如“2 个 USD 样本，仅 1 个有计价凭据”）。
- **未知不当 0**：缺分母、缺价格、缺 run/回执、覆盖不足 → `value:null`。只有**完整枚举**后的空集合才可写 0（`nEligible:0, nKnown:0` + 枚举依据进 evidenceIds）。比率类指标分母为 0 时 `value:null`；计数类指标在完整枚举（含声明身份零运行）后 `value:0`。
- 每个指标条目固定字段：`metricId, unit, value, state, reason, numerator, denominator, nKnown, nEligible, nUnknown, excludedByReason[], evidenceIds[], sampleRefs[], rankingEligible`。
  - `nEligible`：按口径可入分母/可计数的样本数；`nKnown`：其中事实可判定的样本数；`nUnknown`：被排除且事实不可判定的样本数（running、待裁决、缺实测、缺材料时间）。
  - `excludedByReason[]`：`{reason, count, sampleRefs[]}`，覆盖非未知类排除（重派、超窗、跨树重复、自评、计划值≤0 等）；每项可展开到样本。
  - `numerator/denominator`：比率类的分子分母原样披露；计数类 `denominator:null` 且展示观测条数。
  - `sampleRefs[]`：分子样本（比率类）或事件样本（计数类）；分母全量样本可由聚合→分子/分母→run/回执/裁决逐层钻取（PF-OBS-01 §四 B3 链）。

## 五、模型卡 `modelCards[]`

- **键 = `role × agent × requestedModel × effort`**（与 `src/core/agent-runs.ts` 的 `modelName/agent/effort` 字段及 `model-routing.ts` 的 identityKey 事实对齐，但不共用其评分逻辑）。`requestedModel` 取台账 `modelName`（请求模型）；`model` 别名仅入证据，不作键。
- `requestedModel = "auto"` 时**保留 auto 作键**；真实 served 模型记入 `observedServedModels[]`（由运行观测事件核实），不并卡、不换键。
- 四角色独立出卡：builder、auditor、planner、reviewer；配置中声明但窗口内无运行的身份也要出卡（完整枚举 → 比率 null、计数 0）。
- 卡级字段：`identity{role,agent,requestedModel,effort}`、`observedServedModels[]`、`nObservedTasks`、`nObservedAttempts`、`window`、`metrics[]`、`cost[]`、`sampleInsufficient`。
- **`rankingEligible`：卡的有效 N（`delivery_rate.denominator`）≥ 10 才为 true**；不足时 `sampleInsufficient:true`，只显示原始计数，不参与任何排名；达标也不做综合榜（v1 无排名聚合面）。

### 卡指标口径

| metricId | unit | 分子 | 分母 | 排除/未知 |
|---|---|---|---|---|
| `delivery_rate` | ratio | 有有效交付的逻辑任务数（回执 + 约定提交可核实） | 终态可判的逻辑任务数 | running/待终态 → nUnknown；quota 重派到其它身份 → excluded `reassigned_quota`（本卡不计失败）；exit 0 无有效回执 → 入分母不入分子 |
| `first_pass_rate` | ratio | 首次独立裁决 ACCEPTED 的工单数 | 有首次独立裁决的工单数（跨树同一裁决去重后） | 无裁决 → nUnknown；撤回/待裁决另列 |
| `rework_rounds` | count | 有证退回（audit_sendback）轮次 | null | quota 替补、人工 resume → excluded 另列，不计返工 |
| `confirmed_findings_p0/p1/p2` | count | 该卡归属角色被确认的缺陷数，按 `(固定交付版, rootCauseId, criterionId)` 去重 | null | retracted / dismissed(误报) / duplicate_root_cause → excluded 另列；builder 的被确认缺陷与 auditor 的有效发现**分卡列示**；planner 只计可归责于计划的缺陷 |
| `missed_findings`（仅 auditor/reviewer 卡） | count | 有原审计判据、当时可发现、后续独立确认的漏检 | null | 未裁决指控、自评不算 |
| `timeout_rate` | ratio | 有可核实超时（受管观测）的 attempt 数 | 该卡观测 attempt 数 | 仅时长过估时不算超时；制度性延期另列 `systemic_deferral` |
| `quota_rate` | ratio | failure=quota 的 attempt 数 | 该卡观测 attempt 数 | quota 台账与 agent-runs 同尝试合并，同一 attempt 只计一次 |

## 六、lead 卡 `leadBatches[]`

- **键 = `batchId × leadId`**。接管时间或身份不可核实 → `leadId:null` 出“未归属”行，指标全部 `unknown`，绝不归给当前 lead；该批数据入 excludedByReason `lead_unattributed`。

| metricId | unit | 算法 | 排除/未知 |
|---|---|---|---|
| `estimate_signed_deviation_median` | ratio | 同任务、同 `measurementScope` 的 `(actualMinutes − plannedMinutes)/plannedMinutes` 取中位数（偶数 N 取中间两值算术平均） | `plannedMinutes ≤ 0` → excluded；缺可核实 actual → nUnknown；跨 scope 不混排 |
| `estimate_abs_deviation_median` | ratio | 同上绝对值中位数 | 同上 |
| `batch_rework_rate` | ratio | 至少一次有证退回的工单数 / 已有独立裁决的工单数（去重后） | 无裁决工单不入分母 |
| `decision_latency_median` | minutes | 可证“材料齐备”时刻 → 有权人裁决时刻的中位分钟 | 缺材料齐备时刻 → nUnknown；未决项不入中位数，另列 `waiting_at_asOf_minutes = asOf − materialReadyAt` |
| `escalation_latency_median` | minutes | lead 转交接收 → 裁决的中位分钟（用户等待与转交延迟分列） | 缺接收记录 → nUnknown，不得记“已升级” |
| `model_fit[]`（条目，非比率） | — | 每条派发决定 `{taskId, fit:"fit|not_fit|unknown", requiresPreDispatchConstraints, independentlyReviewed}` | 只有 lead 自述 → fit=unknown + excluded `self_report_only`；实际慢或返工本身不证明错派 |

## 七、成本与币种

- `cost[]` 条目：`{currency, value, state, reason, kind, nKnown, nEligible, evidenceIds}`；`kind = actual|estimated` 分列，实付与估算不同条目。
- **不同币种永不合并**为单一总额：每币种独立条目；存在 ≥2 币种时 `diagnostics` 记 `multi_currency_not_aggregated`。缺计价凭据的用量样本入该币种 `nUnknown`，禁止记 0。
- 用量另列 `tokensIn/tokensOut/tokensTotal`；禁止从总量反推输入/输出占比。

## 八、coverage 与证据

- `coverage`：`{tasksObserved, attemptsObserved, adjudicated, priced, pricedCurrencyCounts, ledgerInvalid, windowsChecked}` — 每卡/每批的可判率与未覆盖数。
- `evidence[]` 条目 `{id, projectId, worktreeId, kind, docId, revision, locator, runId, attempt}`；每个指标的分子/分母/排除样本必须可展开到证据 ID；长列表分页。
- 跨树去重：同一 `sourceBlob` 的同一裁决/同一 run 只计一次，第二处出现进 `excludedByReason cross_tree_duplicate`，两条 `worktreeId` 都保留在证据里。冲突且无取代记录 → `conflict`。

## 九、红线（v1 固定）

1. 只出描述统计：**无总分、无综合排名、无路由调权**；不读写 `models.json`、不改 `rankModelCandidates` 行为。
2. 未知不得当 0；空集合仅限完整枚举后。
3. 每个指标必须列全 `numerator/denominator/nKnown/nEligible/nUnknown/excludedByReason/evidenceIds`。
4. 排名阈值 N ≥ 10；不同角色、币种、任务复杂度、证据覆盖不可混排。
5. 夹具与输出全合成脱敏；不读取或改写真实 `agent-runs.jsonl`/`quota.jsonl`；无网络。

## 十、夹具映射（M2）

夹具位于 `tests/fixtures/scorecard/`：输入 `events.json`、期望输出 `expected.json`、字段说明 `README.md`（逐场景覆盖矩阵见 README §3）。合成身份：模型 `synth-a/b/c/d/e`、人员 `L-1/L-2`、项目 `demo-alpha`、树 `w1/w2`；无真实模型名、凭据或人员。`asOf = 2026-12-04T00:00:00Z`，窗口 `[2026-11-04T00:00:00Z, 2026-12-04T00:00:00Z)`。手算过程与逐项分子/分母见 `docs/engineering/evidence/PF-OBS-02S/M3.md`；复算脚本 `recompute.mjs`（同目录，仅读 `events.json`，确定性输出 `expected.json`）。
