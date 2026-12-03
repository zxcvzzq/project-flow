---
title: scorecard.v1 冻结契约（PF-OBS-02S）
doc_type: plan
status: FROZEN
owner: builder sub-session (external-executor, cc-qwen38-flash)
reviewer: lead
last_verified: 2026-12-04
verified_against: dee6a36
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
{ projectId, name, worktrees[]?, window{from,to}, metricPolicyVersion,
  modelCards[], leadBatches[], coverage }
```

- 稳定键排序（projectId → 卡键字典序 → batchId×leadId），游标绑定快照；分页只增行不重排。**`modelCards[]` 的排序键是卡键本身 `role|agent|requestedModel|effort` 的字典序，不是 cardId**（同角色/代理下 `auto` 排在 `synth-a` 之前）；cardId 仅作同键时的并列裁决（§十二-6）。
- `worktrees[]`（`{worktreeId, ref, head}`）为新增可选字段：为跨树去重证据提供树清单（§十二-4）。
- 单项目无权限/截断/坏行/版本不可读 → `diagnostics[]` 记 `{projectId, reason, count, refs[]}`，**每条必带 `projectId`**（多项目场景可定位，§十二-7）；`refs[]` 定位到样本 ID；其他项目继续出数。

## 四、事实值（所有派生值统一）

`{ "value": …, "state": "known|unknown|partial|conflict", "reason": …, "evidenceIds": […], "sampleRefs": […] }`

- `unknown` / `conflict` 的 `value` 必须为 `null`；`reason` 必填。
- `partial`：明示已知范围与未覆盖数（如“2 个 USD 样本，仅 1 个有计价凭据”）。
- **未知不当 0**：缺分母、缺价格、缺 run/回执、覆盖不足 → `value:null`。只有**完整枚举**后的空集合才可写 0（`nEligible:0, nKnown:0` + 枚举依据进 evidenceIds）。比率类指标分母为 0 时 `value:null`；计数类指标在完整枚举（含声明身份零运行）后 `value:0`。
- 每个指标条目固定字段：`metricId, unit, value, state, reason, numerator, denominator, nKnown, nEligible, nUnknown, excludedByReason[], unknownSampleRefs[], evidenceIds[], sampleRefs[], rankingEligible`。
  - `nEligible`：按口径可入分母/可计数的样本数；`nKnown`：其中事实可判定的样本数；`nUnknown`：被排除且事实不可判定的样本数（running、待裁决、缺实测、缺材料时间）。
  - `unknownSampleRefs[]`（§十二-1 新增固定字段）：`nUnknown` 类样本的可钻取清单，**长度必须等于 `nUnknown`**（生成器内置断言）；`nUnknown=0` 时为空数组。
  - `excludedByReason[]`：`{reason, count, sampleRefs[]}`，**只覆盖非未知类排除**（重派、超窗、跨树重复、自评、计划值≤0、lead 未归属等）；每项可展开到样本。未知类样本（running、无裁决、终态失败但无交付标注、缺实测、缺计价凭据）一律走 `nUnknown + unknownSampleRefs`，**不得写入 `excludedByReason`**（§十二-1 不变式；原夹具把 `running`、`no_price_credential` 列进 excludedByReason，属违反本冻结定义的缺陷，已修正）。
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
| `delivery_rate` | ratio | 有有效交付的逻辑任务数（回执 + 约定提交可核实） | 交付事实可判的逻辑任务数（见下终态规则） | running/待终态 → nUnknown；quota 重派到其它身份 → excluded `reassigned_quota`（本卡不计失败）；exit 0 无有效回执 → 入分母不入分子 |
| `first_pass_rate` | ratio | 首次独立裁决 ACCEPTED 的工单数 | 有首次独立裁决的工单数（跨树同一裁决去重后） | 无裁决（含 running、终态失败无裁决）→ nUnknown + unknownSampleRefs；撤回/待裁决另列 |

**交付终态规则（§十二-1 显式定义）**：任务「交付事实可判」= 其任一 attempt `delivered` 可核实为 true，或存在终态 `deliveryFailure` 标注（如 `missing_receipt`）。若任务全部 attempt 均已终态（`exitCode` 非 null）、但无 `delivered:true`、无 `deliveryFailure` 标注且无独立裁决（夹具样本 T-B11），其交付事实**尚未可判**：计入 `nUnknown` 并列入 `unknownSampleRefs[]`，**不入分母、不进 `excludedByReason`**；后续补记 `deliveryFailure` 或出现裁决时再归类。该规则消除了「分母按字面 11 个终态任务」与「冻结值 9/10（分母 10）」之间的歧义：冻结数值不变，T-B11 属未知侧。
| `rework_rounds` | count | 有证退回（audit_sendback）轮次 | null | quota 替补、人工 resume → excluded 另列，不计返工 |
| `confirmed_findings_p0/p1/p2` | count | 该卡归属角色被确认的缺陷数，按 `(固定交付版, rootCauseId, criterionId)` 去重 | null | retracted / dismissed(误报) / duplicate_root_cause → excluded 另列；builder 的被确认缺陷与 auditor 的有效发现**分卡列示**；planner 只计可归责于计划的缺陷 |
| `missed_findings`（仅 auditor/reviewer 卡） | count | 有原审计判据、当时可发现、后续独立确认的漏检 | null | 未裁决指控、自评不算 |
| `timeout_rate` | ratio | 有可核实超时（受管观测）的 attempt 数 | 该卡观测 attempt 数 | 仅时长过估时不算超时；制度性延期另列 `systemic_deferral` |
| `quota_rate` | ratio | failure=quota 的 attempt 数 | 该卡观测 attempt 数 | quota 台账与 agent-runs 同尝试合并，同一 attempt 只计一次 |

## 六、lead 卡 `leadBatches[]`

- **键 = `batchId × leadId`**。接管时间或身份不可核实 → `leadId:null` 出“未归属”行，指标全部 `unknown`，绝不归给当前 lead；该批数据入 excludedByReason `lead_unattributed`。lead 行与模型卡一样带 `coverage`（§八同字段集，§十二-5）；每行含 `pendingDecisions[]` 与 `modelFitReviews[]` 两个披露列表。
- **`pendingDecisions[]` 纳入规则（§十二-2）**：当且仅当 `decidedAt:null` 且 `materialReadyAt` 有值时进入（夹具样本 DEC-3/DEC-6/DEC-7 必须全部可见，含 lead 未归属行），每条带 `waiting_at_asOf_minutes = asOf − materialReadyAt`。`receiptRecord:"missing"` **只限定升级接收事实**（escalation 的 nUnknown 依据：缺接收记录不得记“已升级”），**不得据此把未决项藏出 `pendingDecisions`**。未决项不入中位数，在 decision_latency 的 `excludedByReason` 记 `still_pending_at_asOf`（非未知类排除）。

| metricId | unit | 算法 | 排除/未知 |
|---|---|---|---|
| `estimate_signed_deviation_median` | ratio | 同任务、同 `measurementScope` 的 `(actualMinutes − plannedMinutes)/plannedMinutes` 取中位数（偶数 N 取中间两值算术平均） | `plannedMinutes ≤ 0` → excluded；缺可核实 actual → nUnknown；跨 scope 不混排 |
| `estimate_abs_deviation_median` | ratio | 同上绝对值中位数 | 同上 |
| `batch_rework_rate` | ratio | 至少一次有证退回的工单数 / 已有独立裁决的工单数（去重后） | 无裁决工单不入分母 |
| `decision_latency_median` | minutes | 可证“材料齐备”时刻 → 有权人裁决时刻的中位分钟 | 缺材料齐备时刻 → nUnknown；未决项不入中位数，另列 `waiting_at_asOf_minutes = asOf − materialReadyAt` |
| `escalation_latency_median` | minutes | lead 转交接收 → 裁决的中位分钟（用户等待与转交延迟分列） | 缺接收记录 → nUnknown，不得记“已升级” |
| `model_fit[]`（条目，非比率） | — | 每条派发决定**完整投影固定字段** `{taskId, fit:"fit|not_fit|unknown", requiresPreDispatchConstraints, independentlyReviewed}`（另附 `fitId, excludedByReason, evidenceIds`）；`requiresPreDispatchConstraints = preDispatchConstraints 非空`（§十二-3，禁止漏投影字段） | 只有 lead 自述 → fit=unknown + excluded `self_report_only`；实际慢或返工本身不证明错派 |

## 七、成本与币种

- `cost[]` 条目：`{currency, value, state, reason, kind, nKnown, nEligible, evidenceIds}`；`kind = actual|estimated` 分列，实付与估算不同条目。
- **不同币种永不合并**为单一总额：每币种独立条目；存在 ≥2 币种时 `diagnostics` 记 `multi_currency_not_aggregated`。缺计价凭据的用量样本入该币种 `nUnknown` 并列入 `unknownSampleRefs[]`（未知类，不进 `excludedByReason`，§十二-1），禁止记 0。
- 用量另列 `tokensIn/tokensOut/tokensTotal`；禁止从总量反推输入/输出占比。

## 八、coverage 与证据

- `coverage`：`{tasksObserved, attemptsObserved, adjudicated, priced, pricedCurrencyCounts, ledgerInvalid, windowsChecked}` — **项目/每卡/每批三级统一使用这套字段名**（§十二-5：禁止 `adjudicatedTasksObserved/windowChecked/usageSamples` 等变体；lead 行必须带 coverage）；表达可判率与未覆盖数。
- `evidence[]` 条目 `{id, projectId, worktreeId, kind, docId, revision, locator, runId, attempt}`；**每条必带 `projectId`；adjudication/agent_run/run_observation 类必带 `worktreeId`**（取自输入记录；该 kind 无树归属时置 null，§十二-4）；每个指标的分子/分母/排除/未知样本必须可展开到证据 ID；长列表分页。
- 跨树去重：同一 `sourceBlob` 的同一裁决/同一 run 只计一次，第二处出现进 `excludedByReason cross_tree_duplicate`，两条 `worktreeId` 都保留在证据里（夹具样本 ADJ-B07-1@wt-w1 / ADJ-B07-1DUP@wt-w2 各自成条，去重规则可仅凭 `evidence[]` 独立复核）。冲突且无取代记录 → `conflict`。

## 九、红线（v1 固定）

1. 只出描述统计：**无总分、无综合排名、无路由调权**；不读写 `models.json`、不改 `rankModelCandidates` 行为。
2. 未知不得当 0；空集合仅限完整枚举后。
3. 每个指标必须列全 `numerator/denominator/nKnown/nEligible/nUnknown/excludedByReason/unknownSampleRefs/evidenceIds`。
4. 排名阈值 N ≥ 10；不同角色、币种、任务复杂度、证据覆盖不可混排。
5. 夹具与输出全合成脱敏；不读取或改写真实 `agent-runs.jsonl`/`quota.jsonl`；无网络。

## 十、夹具映射（M2）

夹具位于 `tests/fixtures/scorecard/`：输入 `events.json`、期望输出 `expected.json`、字段说明 `README.md`（逐场景覆盖矩阵见 README §3）。合成身份：模型 `synth-a/b/c/d/e`、人员 `L-1/L-2`、项目 `demo-alpha`、树 `w1/w2`；无真实模型名、凭据或人员。`asOf = 2026-12-04T00:00:00Z`，窗口 `[2026-11-04T00:00:00Z, 2026-12-04T00:00:00Z)`。手算过程与逐项分子/分母见 `docs/engineering/evidence/PF-OBS-02S/M3.md`；复算脚本 `recompute.mjs`（同目录）只读 `events.json` 一个输入文件，确定性输出 `expected.json`：无墙钟、无网络；唯一环境输入是可选的 `SC_FIXTURE_DIR`（仅选择输入目录、不改变内容，缺省固定解析到本仓库夹具路径；真实用法与负例记录见 `M8.md §2`）。§十二 的勘误已同步进该脚本与期望输出。

## 十二、修订记录（勘误，可追溯）

2026-12-04 · 任务 PF-OBS-02S-FIX · 对应 PF-OBS-02S 独立审计发现 F1–F8（P1×4 / P2×4）。本次修订**不改变任何已冻结的数值口径**（MC-B1 `delivery_rate` 仍为 9/10=0.9、一次通过仍 5/7、批次返工仍 3/14 与 2/9 等），`schema` 仍为 `scorecard.v1`、`metricPolicyVersion` 仍为 `scorecard-metrics.v1`，按 §一“新增可选字段/补齐未定义情形”路径处理，不发新版本；其中 ④⑤⑥⑦ 属夹具违反既有冻结条文的对齐缺陷。逐条落点：

| # | 审计项 | 修订内容 | 落点 |
|---|---|---|---|
| 1 | F1 | 新增固定字段 `unknownSampleRefs[]`（长度==nUnknown，脚本内置断言）；未知类样本不得进 `excludedByReason`；显式定义「全部 attempt 终态、无 deliveryFailure、无裁决」→ 交付事实未可判，计 nUnknown、不入分母；消除 den=10 与字面 11 的歧义（数值不变，T-B11 属未知侧） | §四、§五 |
| 2 | F2 | `pendingDecisions` 只按 `decidedAt:null ∧ materialReadyAt 有值` 纳入（DEC-6/DEC-7 均可见并带 `waiting_at_asOf_minutes`）；`receiptRecord:"missing"` 语义限定为升级接收的 nUnknown 依据，不得隐藏未决；lead 未归属行同样列 pending | §六 |
| 3 | F3 | `model_fit[]` 每条完整投影固定字段，补 `requiresPreDispatchConstraints`；expected 与 §六字段集一致 | §六 |
| 4 | F4 | `evidence[]` 每条带 `projectId`；adjudication/agent_run/run_observation 类带 `worktreeId`；跨树两条各自保留 worktreeId，去重仅凭证据即可复核；B3 钻取链（指标→证据→样本）不断 | §八、§三 |
| 5 | F5 | coverage 三级统一字段名（`adjudicated`/`windowsChecked`），补 `priced`/`pricedCurrencyCounts`；lead 行带 coverage；模型卡带 `window`（§五既有要求，补齐夹具侧） | §八 |
| 6 | F6 | 明确 `modelCards[]` 按卡键字典序（非 cardId），auto 先于 synth-a；recompute 与 README §4 同口径 | §三 |
| 7 | F7 | diagnostics 每条带 `projectId`，多项目可定位；`reason/count/refs` 保留 | §三 |
| 8 | F8 | 复算脚本确定性声明与代码一致（无墙钟/无网络；`SC_FIXTURE_DIR` 为文档化的目录选择项并被真实使用记录）；`cross_tree_duplicate` 诊断由输入全局去重派生，不再硬编码 | §十 |

夹具与手算证据的同步修订见 `tests/fixtures/scorecard/README.md` 与 `docs/engineering/evidence/PF-OBS-02S/M1–M9.md`；结论仅适用于本包冻结范围（合成夹具 + 契约文本），实现批（B1/B2）仍须按本节复核。
