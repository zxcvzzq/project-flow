# scorecard.v1 合成夹具（PF-OBS-02S）

冻结契约见 `docs/engineering/plans/PF-OBS-02S-scorecard-v1.md`（`metricPolicyVersion: scorecard-metrics.v1`）。本目录是**契约的黄金样例**，不是运行时测试数据：B1/B2 实施时应用同一 `events.json` 做对照。

**隔离声明**：全部事件为合成数据。模型名 `synth-a…e`、别名 `alias-*`、人员 `L-1/L-2`、项目 `demo-alpha`、提交 `d000000…/blob-*` 均虚构；不含真实模型名、凭据、主机、路径或人员。无网络、无时钟依赖（“已等待”时长以输入内固定的 `asOf` 计算）。不读取也不写入任何真实 `agent-runs.jsonl`/`quota.jsonl`。

## 1. 文件

| 文件 | 内容 |
|---|---|
| `events.json` | 输入：声明身份、批次、运行台账、运行观测、返工事件、裁决、finding、漏检、预算、决策、模型适配复核 |
| `expected.json` | 期望输出：按契约冻结规则从 `events.json` 确定性投影出的完整 scorecard.v1 响应 |

重新生成（必须逐字节一致）：

```bash
node docs/engineering/evidence/PF-OBS-02S/recompute.mjs > tests/fixtures/scorecard/expected.json
```

## 2. `events.json` 字段含义

- `config`：`asOf`（评估冻结时刻）、`windowFrom/windowTo`（左闭右开 30 天窗）、`rankingMinN=10`、`metricPolicyVersion`。所有 ISO 时间为 UTC `…Z` 字符串，可直接字典序比较。
- `project`：`projectId/worktrees[]`。两个工作树 `wt-w1/wt-w2` 用于跨树去重场景。
- `declaredIdentities[]`：卡键 `role×agent×requestedModel×effort` 的声明集；`MC-B4` 只有声明、窗口内无运行（N=0 出卡依据）。`MC-B3` 的 `requestedModel:"auto"` 保留为键。
- `batches[]`：`leadAttributionVerifiable:false` 表示接管时间/身份不可核实 → lead 行 `leadId:null`。
- `agentRuns[]`：对齐 `src/core/agent-runs.ts` 的 `AgentRunEntry`（`at,runId,taskId,role,profile,model,modelName,agent,effort,attempt,exitCode,failure,durationMs,delivered,ok,deliveryFailure`），夹具扩展只读观测字段：`status:"running"`+`managedJob`（受管运行证据）、`reassignedTo`（quota 换人去向）、`usage{tokensIn,tokensOut,tokensTotal,cost{amount,currency,kind},priceCredential}`。`delivered:null` 表示未定。
- `runObservations[]`：`type:"timeout"`（受管核实的超时，唯一超时依据）与 `type:"served_model"`（auto 解析出的真实模型，只另列不换键）。
- `reworkEvents[]`：`kind ∈ audit_sendback | manual_resume | quota_substitute`；只有 `audit_sendback` 计返工。
- `adjudications[]`：`verdict ∈ ACCEPTED|CHANGES_REQUESTED|BLOCKED`、`firstVerdictOfTask`、`sourceBlob`+`worktreeId`（`(taskId,sourceBlob)` 相同即跨树同一裁决，只计一次）。
- `findings[]`：`severity ∈ p0|p1|p2`、`dedupKey = againstCommit|rootCauseId|criterionId`（同键去重）、`status ∈ confirmed|retracted|dismissed`、`attributedCardId`（被归责卡；auditor 卡的条目带 `validFinding:true`，与 builder 缺陷分列）。
- `missedFindings[]`：有原判据、当时可发现、后续独立确认的漏检（auditor 卡 `missed_findings`）。
- `budgets[]`：`plannedMinutes/actualMinutes/measurementScope`；`plannedMinutes≤0` 排除；缺 `actualMinutes` 记未知。本夹具统一使用 `task_dispatch_to_verdict_pair` 口径（实际分钟来自可核实的派发→裁决时间对，可含排队与重试，**不等于**单 attempt 的 `durationMs/60000`；后者是 `executor_attempt_wall` 口径下的另一算法）。同一中位数禁止混用两个口径。
- `decisions[]`：`materialReadyAt/escalatedAt/decidedAt/decider`；`receiptRecord:"missing"` = 缺接收记录 → 未知；未决项另列 `waiting_at_asOf`，不入中位数。
- `modelFitReviews[]`：`independentlyReviewed:false` 的自述 → `fit:"unknown"` + excluded `self_report_only`。

## 3. 场景覆盖矩阵（M2）

| 场景 | 样本 |
|---|---|
| 四角色 | MC-B*（builder）、MC-A1（auditor）、MC-P1（planner）、MC-R1（reviewer） |
| 同模型跨 effort | MC-B1 与 MC-B2 同为 `claude×synth-a`，effort high/medium |
| 同模型跨角色 | MC-B1/MC-B2（builder）与 MC-A1（auditor）同为 `synth-a` |
| auto 保留、真实模型另列 | MC-B3：键含 `auto`，`observedServedModels:["synth-b"]`（OBS-SRV-D01） |
| 同一任务两次 attempt | T-B03（a1 exit1→a2 交付）、T-B11、TA-2 |
| quota 换人 | T-B10：MC-B1 a1 `failure:"quota"` → `reassignedTo:"MC-B2"`，a2 交付 |
| 缺回执 | T-B04：exit 0、`deliveryFailure:"missing_receipt"` → 入交付分母不入分子 |
| 缺价格 | T-B14：USD 有用量无凭据 → MC-B1 `cost USD state:"partial"`，未知不当 0 |
| 已撤销 finding | F-P2C / F-RA7 `status:"retracted"` → excluded，不计入 confirmed |
| 跨树同一裁决 | ADJ-B07-1 与 ADJ-B07-1DUP 同 `blob-77aa`（wt-w1/wt-w2）→ 只计一次，excluded `cross_tree_duplicate` |
| 币种不同 | MC-B1：USD 1.20 与 CNY 8.50 分条目，`diagnostics.multi_currency_not_aggregated` |
| N=0 | MC-B4（声明身份，完整枚举零运行 → 比率 null、计数 0） |
| N=1 | MC-B3 |
| N=9 | MC-B2（`sampleInsufficient:true`，不排名） |
| N=10 | MC-B1（`delivery_rate.denominator=10` → `rankingEligible:true`） |
| 窗口端点 | T-B14 `at==windowFrom` 计入；T-B16 `at==windowTo`、T-B00 窗前沿外 → excluded `out_of_window` |
| lead 不可核实 | OB-2S-GAMMA `leadId:null`，全部指标 unknown，不归给当前 lead |
| 超时核实 | OBS-TO1（受管事件）→ MC-B1 `timeout_rate 1/15` |
| 人工 resume / quota 替补 | RW-B08-RES / RW-B10-Q → rework excluded，不计返工 |

## 4. `expected.json` 阅读顺序

信封（`schema/asOf/snapshotId/evidence/diagnostics/nextCursor`）→ `projects[0].modelCards[]`（每卡 `identity/observedServedModels/nObserved*/rankingEligible/metrics[]/cost[]/coverage`）→ `leadBatches[]`（含 `pendingDecisions/modelFitReviews`）。每个指标条目固定 `metricId,unit,value,state,reason,numerator,denominator,nKnown,nEligible,nUnknown,excludedByReason,evidenceIds,sampleRefs,rankingEligible`。比率四舍五入到 4 位小数；中位数偶数 N 取中间两值算术平均；数组按 ID 字典序排序。逐项手算见 `docs/engineering/evidence/PF-OBS-02S/M3.md`。
