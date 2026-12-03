# scorecard.v1 合成夹具（PF-OBS-02S）

冻结契约见 `docs/engineering/plans/PF-OBS-02S-scorecard-v1.md`（`metricPolicyVersion: scorecard-metrics.v1`）。本目录是**契约的黄金样例**，不是运行时测试数据：B1/B2 实施时应用同一 `events.json` 做对照。

**隔离声明**：全部事件为合成数据。模型名 `synth-a…e`、别名 `alias-*`、人员 `L-1/L-2`、项目 `demo-alpha`、提交 `d000000…/blob-*` 均虚构；不含真实模型名、凭据、主机、路径或人员。无网络、无时钟依赖（“已等待”时长以输入内固定的 `asOf` 计算）；复算脚本唯一环境输入是可选的 `SC_FIXTURE_DIR` 目录选择项（只改输入位置、不改内容，用法与负例见 `docs/engineering/evidence/PF-OBS-02S/M8.md §2`），其余输入只有 `events.json` 一个文件。不读取也不写入任何真实 `agent-runs.jsonl`/`quota.jsonl`。

> 2026-12-04 起本夹具已按契约 §十二 勘误（PF-OBS-02S-FIX）同步：`unknownSampleRefs[]`、pendingDecisions 纳入规则、model_fit 完整投影、evidence `projectId/worktreeId`、coverage 字段名、卡键排序、diagnostics `projectId`。期望数值口径不变（如 MC-B1 交付率仍 9/10）。

## 1. 文件

| 文件 | 内容 |
|---|---|
| `events.json` | 输入：声明身份、批次、运行台账（每条 attempt 带 `worktreeId`）、运行观测、返工事件、裁决（带 `worktreeId`）、finding、漏检、预算、决策、模型适配复核 |
| `expected.json` | 期望输出：按契约冻结规则从 `events.json` 确定性投影出的完整 scorecard.v1 响应 |

重新生成（必须逐字节一致）：

```bash
node docs/engineering/evidence/PF-OBS-02S/recompute.mjs > tests/fixtures/scorecard/expected.json
# 可选：SC_FIXTURE_DIR=<dir> 从别处读同一份 events.json 复算（输出必须逐字节一致）
```

## 2. `events.json` 字段含义

- `config`：`asOf`（评估冻结时刻）、`windowFrom/windowTo`（左闭右开 30 天窗）、`rankingMinN=10`、`metricPolicyVersion`。所有 ISO 时间为 UTC `…Z` 字符串，可直接字典序比较。
- `project`：`projectId/worktrees[]`。两个工作树 `wt-w1/wt-w2` 用于跨树去重场景。
- `declaredIdentities[]`：卡键 `role×agent×requestedModel×effort` 的声明集；`MC-B4` 只有声明、窗口内无运行（N=0 出卡依据）。`MC-B3` 的 `requestedModel:"auto"` 保留为键。
- `batches[]`：`leadAttributionVerifiable:false` 表示接管时间/身份不可核实 → lead 行 `leadId:null`。
- `agentRuns[]`：对齐 `src/core/agent-runs.ts` 的 `AgentRunEntry`（`at,runId,taskId,role,profile,model,modelName,agent,effort,attempt,exitCode,failure,durationMs,delivered,ok,deliveryFailure`），夹具扩展只读观测字段：`worktreeId`（本夹具全部 run 均在 `wt-w1`；跨树场景由裁决侧 `wt-w2` 呈现）、`status:"running"`+`managedJob`（受管运行证据）、`reassignedTo`（quota 换人去向）、`usage{tokensIn,tokensOut,tokensTotal,cost{amount,currency,kind},priceCredential}`。`delivered:null` 表示未定。
- `runObservations[]`：`type:"timeout"`（受管核实的超时，唯一超时依据）与 `type:"served_model"`（auto 解析出的真实模型，只另列不换键）。
- `reworkEvents[]`：`kind ∈ audit_sendback | manual_resume | quota_substitute`；只有 `audit_sendback` 计返工。
- `adjudications[]`：`verdict ∈ ACCEPTED|CHANGES_REQUESTED|BLOCKED`、`firstVerdictOfTask`、`sourceBlob`+`worktreeId`（`(taskId,sourceBlob)` 相同即跨树同一裁决，只计一次）。
- `findings[]`：`severity ∈ p0|p1|p2`、`dedupKey = againstCommit|rootCauseId|criterionId`（同键去重）、`status ∈ confirmed|retracted|dismissed`、`attributedCardId`（被归责卡；auditor 卡的条目带 `validFinding:true`，与 builder 缺陷分列）。
- `missedFindings[]`：有原判据、当时可发现、后续独立确认的漏检（auditor 卡 `missed_findings`）。
- `budgets[]`：`plannedMinutes/actualMinutes/measurementScope`；`plannedMinutes≤0` 排除；缺 `actualMinutes` 记未知。本夹具统一使用 `task_dispatch_to_verdict_pair` 口径（实际分钟来自可核实的派发→裁决时间对，可含排队与重试，**不等于**单 attempt 的 `durationMs/60000`；后者是 `executor_attempt_wall` 口径下的另一算法）。同一中位数禁止混用两个口径。
- `decisions[]`：`materialReadyAt/escalatedAt/decidedAt/decider`；未决项（`decidedAt:null` 且 `materialReadyAt` 有值）一律进入所属 lead 行的 `pendingDecisions[]` 并带 `waiting_at_asOf_minutes`、不入中位数（DEC-3/DEC-6/DEC-7 均可见，含 lead 未归属行）。`receiptRecord:"missing"` **只**表示缺升级接收记录 → `escalation_latency_median` 的 nUnknown 依据（不得记“已升级”），不影响未决可见性（契约 §六/§十二-2）。
- `modelFitReviews[]`：`independentlyReviewed:false` 的自述 → `fit:"unknown"` + excluded `self_report_only`；每条期望输出完整投影契约固定字段 `{taskId, fit, requiresPreDispatchConstraints, independentlyReviewed}`（`requiresPreDispatchConstraints = preDispatchConstraints 非空`：FIT-A1/FIT-B1 true、FIT-A2 false）。

## 3. 场景覆盖矩阵（M2）

| 场景 | 样本 |
|---|---|
| 四角色 | MC-B*（builder）、MC-A1（auditor）、MC-P1（planner）、MC-R1（reviewer） |
| 同模型跨 effort | MC-B1 与 MC-B2 同为 `claude×synth-a`，effort high/medium |
| 同模型跨角色 | MC-B1/MC-B2（builder）与 MC-A1（auditor）同为 `synth-a` |
| auto 保留、真实模型另列 | MC-B3：键含 `auto`，`observedServedModels:["synth-b"]`（OBS-SRV-D01） |
| 同一任务两次 attempt | T-B03（a1 exit1→a2 交付）、T-B11、TA-2 |
| 全终态失败、无交付标注、无裁决 | T-B11（a1/a2 exit 1、无 `deliveryFailure`、无裁决）→ 交付事实未可判 → MC-B1 delivery `nUnknown:2`（`unknownSampleRefs:["T-B09","T-B11"]`），分母仍 10、值仍 9/10（契约 §五/§十二-1） |
| quota 换人 | T-B10：MC-B1 a1 `failure:"quota"` → `reassignedTo:"MC-B2"`，a2 交付 |
| 缺回执 | T-B04：exit 0、`deliveryFailure:"missing_receipt"` → 入交付分母不入分子 |
| 缺价格 | T-B14：USD 有用量无凭据 → MC-B1 `cost USD state:"partial"`，未知不当 0；`r-b14` 走 `unknownSampleRefs`（未知类，不列 excludedByReason） |
| 已撤销 finding | F-P2C / F-RA7 `status:"retracted"` → excluded，不计入 confirmed |
| 跨树同一裁决 | ADJ-B07-1 与 ADJ-B07-1DUP 同 `blob-77aa`（wt-w1/wt-w2）→ 只计一次，excluded `cross_tree_duplicate`；两条证据各带自己的 `worktreeId`，去重仅凭 `evidence[]` 可独立复核；诊断项由输入全局去重派生（非硬编码，见 M8.md） |
| 未知类披露 | running（T-B09）、无裁决（T-B04/B05/B06/B11 等）、缺实测（T-B06）、缺计价凭据（r-b14）只进 `nUnknown + unknownSampleRefs`，不进 `excludedByReason`（契约 §四不变式，recompute 末尾断言） |
| 币种不同 | MC-B1：USD 1.20 与 CNY 8.50 分条目，`diagnostics.multi_currency_not_aggregated` |
| N=0 | MC-B4（声明身份，完整枚举零运行 → 比率 null、计数 0） |
| N=1 | MC-B3 |
| N=9 | MC-B2（`sampleInsufficient:true`，不排名） |
| N=10 | MC-B1（`delivery_rate.denominator=10` → `rankingEligible:true`） |
| 窗口端点 | T-B14 `at==windowFrom` 计入；T-B16 `at==windowTo`、T-B00 窗前沿外 → excluded `out_of_window` |
| lead 不可核实 | OB-2S-GAMMA `leadId:null`，全部指标 unknown，不归给当前 lead；`pendingDecisions` 仍列出 DEC-7（未决不得因未归属而隐藏） |
| 超时核实 | OBS-TO1（受管事件）→ MC-B1 `timeout_rate 1/15` |
| 人工 resume / quota 替补 | RW-B08-RES / RW-B10-Q → rework excluded，不计返工 |

## 4. `expected.json` 阅读顺序

信封（`schema/asOf/snapshotId/evidence/diagnostics/nextCursor`）→ `projects[0].modelCards[]`（每卡 `identity/observedServedModels/nObserved*/window/metrics[]/cost[]/coverage`）→ `leadBatches[]`（含 `pendingDecisions/modelFitReviews/coverage`）。**`modelCards[]` 按卡键 `role|agent|requestedModel|effort` 字典序**（本夹具顺序：MC-A1、MC-B3(auto)、MC-B1、MC-B2、MC-B4、MC-P1、MC-R1；auto 先于 synth-a，契约 §三/§十二-6），其余数组按 ID 字典序排序。每个指标条目固定 `metricId,unit,value,state,reason,numerator,denominator,nKnown,nEligible,nUnknown,excludedByReason,unknownSampleRefs,evidenceIds,sampleRefs,rankingEligible`；`unknownSampleRefs.length==nUnknown` 且未知类样本不出现在 `excludedByReason`（recompute 末尾断言）。coverage 在项目/卡/批三级统一为 `tasksObserved/attemptsObserved/adjudicated/priced/pricedCurrencyCounts/ledgerInvalid/windowsChecked`。比率四舍五入到 4 位小数；中位数偶数 N 取中间两值算术平均。逐项手算见 `docs/engineering/evidence/PF-OBS-02S/M3.md`。
