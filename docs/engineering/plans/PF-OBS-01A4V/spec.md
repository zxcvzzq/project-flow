---
title: PF-OBS-01A4V · A4 静态界面预演说明
doc_type: plan
status: READY
owner: builder sub-session
last_verified: 2026-12-04
verified_against: 12094138c46acd3b71aec7fdf3b571eb14906e8b
risk: L2
---

# PF-OBS-01A4V · GenUI 卡片 → 独立详情 静态预演说明

本文件说明同目录 `preview.html`（离线单文件静态预演页）与 `fixtures.json`（冻结合成样例）的用途、
映射关系与重做步骤，供 PF-OBS-01A4-J 宿主联调使用。前件：A1/A2 已接收；本页只消费已冻结的
`project-status.v1`（来源提交 `eae3c412`），不接 MCP、不注册宿主、不读实际项目、不实现 A3 判定。

## 1. 交付物与角色

| 文件 | 角色 | 约束 |
|---|---|---|
| `preview.html` | 预演页本体：双击即以 `file://` 离线打开；数据以 `<script type="application/json">` 块内嵌 | 内嵌数据与 `fixtures.json` 内容逐字段同值（`validate.mjs` 校验证同）；页内无任何外部资源引用、无取数逻辑 |
| `fixtures.json` | 六个冻结场景信封 + 溯源 + 包内样例证据文本 | 信封全部由真实投影函数 `buildProjectStatus`（`src/core/project-status.ts`，只读引用）生成，非手写；唯一声明式损坏（悬空 evidenceId）注入后用导出的 `computeSnapshotId` 重算快照 |
| `spec.md` | 本说明：映射、渲染规则、状态契约、重做步骤 | — |
| `docs/engineering/evidence/PF-OBS-01A4V/` | 生成器/校验器/走查脚本、截图与网络证据 | 见 M1–M5 证据文件 |

## 2. 场景目录（snapshotId 为内容哈希，重跑生成器逐字节复现）

| 场景 id | 覆盖判据 | snapshotId | asOf（注入值） | 展示要点 |
|---|---|---|---|---|
| `normal` | M2 | `3d6dd6778a685fe8` | `2026-12-02T12:00:00.000Z` | 批次 B1/B2、进度（排/交付/裁决含 partial 原因）、4 条运行（含 quota 替补两次 attempt、legacy 行 delivered/ok 未知）、预算/已用（超软估标记）、阻塞（review+decision）、最近回执 3 条、裁决 ACCEPTED |
| `known-zero` | M3 | `85f238dac6941e3b` | `2026-11-28T12:00:00.000Z` | 枚举完整后的 0：已裁决 0（枚举完整）、阻塞 known []、运行 1 条；与“未知”并排可见区别 |
| `unknown` | M3 | `47678773f0c822d8` | `2026-11-30T00:00:00.000Z` | 缺台账/缺配置/HEAD 不可读：batches、runs、budget、latestReceipts 全部“未知(原因)”，绝不换算成 0；同时无任务枚举处的 0 仍标“枚举完整” |
| `partial-budget` | M3 | `f43d7cc4cd1f2fc8` | `2026-12-01T12:00:00.000Z` | 坏台账行 → runs partial（“1 条可见，覆盖不完整”）；未开工任务 actualMinutes 未知；tokens/cost/墙钟未知；只显示已知量、不虚报剩余 |
| `bad-doc` | M3 | `fa1689fcf2e96190` | `2026-12-03T12:00:00.000Z` | 坏任务包 JSON、缺 front matter 回执、名称不符被忽略、超大文件跳过、缺台账；并注入 1 条悬空 evidenceId 供组件局部报错试验 |
| `entry-unavailable` | M3 | —（无信封） | — | `ok:false` 错误信封：错误只落在数据区与横幅，场景/批次筛选与页头仍可用 |

## 3. GenUI 摘要卡 → 独立详情映射

预演把宿主 GenUI 卡片的每个区域映射到页内一个面板（摘要=卡片网格；详情=“打开详情”后的独立视图，
模拟宿主独立插件页；“← 返回摘要”模拟独立页回跳）。保留键为 `场景 + 批次筛选 + snapshotId`。

| GenUI 卡片区域 | project-status.v1 字段 | 摘要卡渲染 | 独立详情渲染 | 返回保持 |
|---|---|---|---|---|
| 项目头（schema/asOf/snapshotId/扫描） | 信封 `schema/asOf/snapshotId/scan/nextCursor` | 页头固定行 | 详情面包屑重显同一 `snapshotId` | snapshotId 不变 |
| 项目摘要 | `projects[].projectId,name,worktrees[]` | 场景+筛选区 | （并入各面板） | 筛选不变 |
| 阶段进度 | `stages[].plannedCount/deliveredCount/acceptedCount` | “进度”面板（每格 fact 徽章+原因） | “进度 · 独立详情”全表 | 批次筛选不变 |
| 批次与角色 | `batches[].batchId,taskIds,roleCounts`、`currentBatchIds` | “批次”面板 + 批次筛选下拉 | 批次全表（任务/角色/证据 chip） | 同上 |
| 运行 | `runs[].taskId,attempt,role,modelAlias,exitCode,delivered,ok,receiptPresence` | “运行”面板（覆盖行 + 每 run 状态徽章） | 运行全表（requested/planned/served 等逐 fact） | 同上 |
| 预算/已用 | `budget[].softMinutes,hardMinutes,actualMinutes,callsPlanned,tokensPlanned,cost,wallClockMinutes` | “预算/已用”面板；actual>soft 时“超软估”标记 | 预算全表 + 单位口径行 | 同上 |
| 阻塞 | `blockers[].source,needs,blocking,items,locator` | “阻塞与待决”面板 | 阻塞全表 + 证据 chip 钻取 | 同上 |
| 最近回执 | `latestReceipts[].status,verifiedAgainst,lastVerified,path,sha256,conflictWith` | “最近回执”面板 | 回执全表 | 同上 |
| 裁决 | `latestDecisions[].outcome,verifiedAgainst,eventTime,path` | “最近裁决”面板 | 裁决全表 | 同上 |
| 证据覆盖 | `evidence[].id,kind,docId,revision,locator,runId,attempt` | chip 列表 | 证据弹窗（包内样例文本） | 弹窗关闭回详情/摘要 |
| 数据质量 | `diagnostics[].code,count,reason,path` | “诊断”面板计数 | 诊断全表 | 同上 |
| 文档有效性（A3） | **未实现**（v1 无 `documents/freshness`） | 占位卡：固定 `unknown` fact + 说明 | 同左 | 同上 |

## 4. fact 渲染规则（与 CLI 文本面同源语义）

| state | 渲染 | 说明 |
|---|---|---|
| known | 值 + `known` 徽章；值为 0/[] 时追加“（枚举完整）” | 只有完整枚举的空集合可以这样显示 |
| partial | 值 + `partial` 徽章 + 原因 | 明示已知范围；不得由界面推断剩余量 |
| unknown | “未知” + `unknown` 徽章 + 原因（value 恒为 null） | 缺台账/坏文档/截断绝不显示为 0 |
| conflict | “冲突” + `conflict` 徽章 + 原因 | 跨树多版本等 |
| 错误信封（`ok:false`） | 页头快照显示“—（未获取快照）”；数据区组件局部错误 | 筛选控件保留但置禁用/无快照状态 |

## 5. 状态保持契约（URL hash 为唯一真源）

- 序列化键：`scenario`（场景）、`batch`（批次筛选）、`view`（`summary|detail`）、`panel`（详情面板）、`ev`（保留位）。缺省值不写入 hash。
- 摘要卡 → “打开详情”：写入 `view+panel`，**不改** `scenario/batch`；`snapshotId` 直接取自当前信封，两视图显示同一串。
- 详情 → “← 返回摘要”：仅清除 `view/panel`，批次下拉值与快照原样保留（M2 判据的机器断言见 drive 步骤 4）。
- 重开页面（双击或以带 hash 的 `file://` 链接重开）：`readHash()` 恢复全部状态——截图 shot-10 证明“场景 partial-budget + 批次 P1 + 详情 runs”整组复原。
- 快照绑定：筛选只改变**视图**不改变**内容**；换场景即换信封、换 `snapshotId`（页头与面包屑同步刷新）。联调方（A4-J）应把“点卡片→独立页→回原筛选”实现为同样的 保留键 = 场景/项目/批次/snapshotId 契约。

## 6. 证据钻取规则（详情只导航到包内样例）

- 每个 `evidenceIds` chip 的弹窗内容 100% 来自 `fixtures.json`：`evidence[]` 元数据 + `scenarios[].evidenceSamples` 内预置的合成摘录文本。
- 页面不含任何指向仓库真实文档、宿主、网络的链接；点击证据不发起任何请求（M4 网络检查：0 个非 `file://` 事件）。
- `bad-doc` 场景注入的悬空 id `ev-prj-a4v00005-ghost-999`：弹窗显示“证据缺失…仅本弹窗报错”，其余 8 个面板照常渲染——对应判据 M3 “错误局限在对应组件”。面板级 try/catch 兜底任何渲染异常。

## 7. A3 未知值显式占位

`fixtures.json → a3Placeholder` 固定声明一个 `state:"unknown"` 的事实：
“A3 未实现：project-status.v1 尚无 documents/freshness 字段（本包 non-goal）”。
预览页“文档有效性（A3 占位）”面板只渲染该占位（unknown 徽章+原因），不得显示为 0、
“已过期”或“当前有效”。A3 接收后由 A4-J 批次替换为真实投影，本占位随之删除（回滚点：撤回本目录）。

## 8. 合成场景与正式字段的关系

- 信封结构、字段全集、fact 语义、diagnostics 编码与 `snapshotId` 算法全部来自被冻结的
  `src/core/project-status.ts`（提交 `eae3c412`，sha256 见 `fixtures.json → source.contractFileSha256`），
  由 `generate-fixtures.mjs` 把**纯合成输入**（`/fixture/...` 路径、`synthetic-*` 模型别名、`r-1xx` runId）
  喂给同一投影函数生成——界面消费即真契约，不含第二份判断（L-001/L-002）。
- 合成≠真实：所有项目/任务/回执/台账行均为演示数据，不含任何真实项目名、路径或凭据；
  `bad-doc` 的悬空 evidenceId 是唯一一处“投影后手工注入”，已在 `scenarios[bad-doc].corruption` 声明并重算快照。
- 黄金对照：本包未直接嵌入 `tests/fixtures/project-status/golden.json`（其 sha256 已记入 `fixtures.source`），
  两者共享同一信封生成路径。

## 9. 重做步骤（全部本地、无网络）

```bash
# 1 重新生成 fixtures（应与仓库内容逐字节一致）
node docs/engineering/evidence/PF-OBS-01A4V/generate-fixtures.mjs \
  > docs/engineering/plans/PF-OBS-01A4V/fixtures.json

# 2 内嵌数据替换（首次构建用；重跑校验器第 6 项验证同值）
node -e '<内嵌脚本：把 fixtures.json 文本转义 < 后替换 preview.html 中 __A4V_FIXTURES_JSON__>'

# 3 结构/快照/同值/自包含校验（0=通过）
node docs/engineering/evidence/PF-OBS-01A4V/validate.mjs

# 4 断网走查 + 10 张截图 + 网络事件记录（0=22 项断言全过）
node docs/engineering/evidence/PF-OBS-01A4V/drive.mjs
```

## 10. 边界与回滚

- 未做：宿主注册、MCP 调用、DSH 重启、插件构建、A3 判定、真实项目扫描（均为 non-goal）。
- 回滚点：删除 `docs/engineering/plans/PF-OBS-01A4V/` 与本证据目录即可完全撤回；A2 MCP、DSH、A3 无状态变更。
