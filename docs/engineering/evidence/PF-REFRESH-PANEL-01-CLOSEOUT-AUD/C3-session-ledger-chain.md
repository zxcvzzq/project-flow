# C3 — 从原始 session JSONL 与本地账本重建刷新链

结论：**met（本地封存记录范围）**。一次 host 动作消息触发恰好一个新 turn、一次新状态工具调用；两笔上游模型请求对应工具步与最终答复，预算增量可复算且未触帽。

## 1. 原会话字节与只追加

自行用 Node `fs.readFileSync`、逐行 `JSON.parse`（`raw/recompute.mjs`；结果 `raw/recompute-output.json` 的 `sessions`），未采用 `session-analysis.json` 的结论。

| 快照（manifest 内） | 行数 | bytes | SHA-256 |
|---|---:|---:|---|
| `raw/session-snapshots/before-refresh-83a.jsonl` | 29 | 151000 | `510b154b6f1326fdc5ded8f99b991a528d7643e190e93fc2cc68221e132467e9` |
| `raw/session-snapshots/after-refresh-83a.jsonl` | 42 | 184199 | `af47f7f22108322a552ea865cd7ee14d0c6a883b21770fe8c12bb456cc13a2ba` |
| `raw/session-snapshots/after-reopen-83a.jsonl` | 42 | 184199 | 同 after，原始 bytes 相等 |

- after 前 29 行与 before 逐对象深相等（`afterPrefix29DeepEqualBefore=true`），新增 13 行，无删改/重排。before/after 是解码 JSONL；其 zstd 副本 after 与 reopen 同 SHA-256 `f84399a9a406dbf8bdc910260dcb242be5e1be2b7684e2a99455192a86f028aa`（61802 bytes），原始压缩字节相等；before zstd 为 `25d81829…0fc19b`。
- 新增 13 行的事件类型：user/message 1、assistant/message 2、tool/call 1、tool/result 1、turn/start 1、turn/end 1、step/start 2、step/end 2、agent/inbox/spliced 2。两类 inbox 行是宿主排队/取走动作，不是额外用户消息或模型工具。

## 2. 可识别的真实用户刷新动作与新 turn

- 宿主记录：seq28（`17:02:53.311Z`）`agent/inbox/spliced` 的 `inserted[0]` 是 role=user、kind=user、rpcId=`fba848d9-cb25-4d5a-94d1-3b38c270e11d` 的消息；seq30（`17:02:53.316Z`）同 target=`next-turn`，`removedCount=1, inserted=[]`。
- 唯一新增 user/message：**seq32 @ `2026-12-21T17:02:53.496Z`**，id `4b0708f4-d1cc-42e1-a53f-7e524ed667c9`，source.kind=user、同 rpcId；正文以 `[genui-action] refresh-pf-status` 开头，带动作说明及按钮数据 `{"type":"button","label":"刷新 PF 状态"}`。这证明有 host 注入的用户动作消息，源码/网络不能由 JSONL 单独认证。
- 唯一新 turn：turn/start seq29（turn=2）@`17:02:53.315Z`；turn/end **seq40** @`17:02:57.661Z`，`reason.kind=completed`。没有失败 turn/续写/额外 turn。
- 点击探针记录（`raw/live-refresh/progress.jsonl`）：`17:02:53.252Z` preconditions verified（refreshCount=1，before old snap、无 new snap、completedCount=3），`17:02:53.302Z` `click_dispatched_exactly_once`，clicked true；`17:02:57.997Z` state_change newSnap/newHead/newStage=true、oldSnap=false、completedCount=5、done=true。探针末尾 ERROR 的真实原因另见 C5/C6，不是模型/工具失败。

### 新增调用与返回

| 事件 | seq / 本地时间 | 关键事实 |
|---|---|---|
| assistant/message | seq33 @`17:02:54.364Z` | 仅 tool-call，无普通文本；usage input=204/output=63/cacheRead=25472/cacheWrite=0/total=25739 |
| tool/call | **seq34 @`17:02:54.366Z`** | callId `call_00_ceGqqWBWAzVGO0kkBCoK8046`；name `mcp__project-flow__flow_project_status`；arguments 原串 `{"root": ["/private/tmp/pf-c5-live.fuYXhG/synthetic-root"]}`，解析后仅一个 root、该原显式合成根；无 cursor、其它根/参数 |
| tool/result | **seq35 @`17:02:54.865Z`** | message.toolCallId 同 callId；isError=false；content[0].text 解析为工具返回 JSON；无重试/重复调用 |
| assistant/message | seq38 @`17:02:57.656Z` | 唯一普通答复 `已刷新（整面替换）` + 一个 dsh-ui 围栏；usage input=3396/output=1037/cacheRead=25728/cacheWrite=0/total=30161 |

新增 tool/call=1、tool/result=1；新增的模型调用全部为上述 status；新增 `render_ui`、其它工具、提问、补丁等均为 0（`appendedControlCalls=0` 且 2 条 assistant 内容类型已逐条核）。最终面板不再调用 render_ui，由原生 dsh-ui 围栏交付。

协议本地记录：after 全文件仅有一条 `request/header` seq12（在 before 前缀内）@`16:55:53.354Z`：`config.provider=deepseek-official`, `config.model=deepseek-v4-flash`, maxTokens=4096, reasoningEffort=off；`request/context` seq13 同 provider/model、contextWindow=131072。turn2 新增 request/header=0，故这是原会话记录的模型/provider 配置，不是刷新时新发送的逐请求头；只作本地记录，**不证明真实 served-model**。

## 3. 工具返回、真实数据 delta 与时间字段

从原始 before seq17 的 turn1 tool/result JSON 独立重建旧响应；从 after seq35 独立重建刷新响应；再与 `raw/after-B-status.json`、`raw/live-refresh/refresh-tool-result.json` 递归比较（`payloads`）。

| 状态 | asOf / worktree observedAt | snapshotId | worktree HEAD | 阶段 | evidence 数 |
|---|---|---|---|---|---|
| 初始可见面板的原响应（before seq17） | `2026-12-21T16:55:54.719Z` | `063986361bdc7fb1` | `b1200dce8b2ee06e085ccccff5967faff5635a84` | C5-LIVE、unassigned | 4 |
| 点击前 CLI `raw/after-B-status.json` | `2026-12-21T16:59:29.794Z` | `d356cf6b010f0494` | `a68d20a0a576f5c67f638bcd5a4e6fbbf5a889b1` | C5-LIVE、**C5-LIVE-B**、unassigned | 6 |
| 刷新原始工具结果 seq35 / `refresh-tool-result.json` | `2026-12-21T17:02:54.781Z` | `d356cf6b010f0494` | 同 a68d20a0… | 同左 | 6 |

- seq35 解析对象与 `refresh-tool-result.json` **完全深相等**；与 `after-B-status.json` 只差 **2 个叶子**：`/asOf` 和 `/projects/0/worktrees/0/observedAt`，均由 `16:59:29.794Z` 变 `17:02:54.781Z`。其余项目、snapshot、阶段、证据、诊断、扫描、nextCursor 完全相同。这是同一 snapshot 的重新观测，不是新内容再次被计算出不同 snapshot。
- 相对**初始可见旧状态**，新响应有 40 个叶子变化，包括 snapshotId、asOf、worktree HEAD、stage 数组、batch/currentBatchIds、documents/evidence、预算/阻塞相关投影等；具体分类见 `payloads.initialVsToolChangedPointersByFamily`。独立读取确认新增合成任务 B 的 task/flow-config/git-head/task-package 等证据从4增至6；新阶段 `C5-LIVE-B` plannedCount={value:1,state:known}、deliveredCount={value:0,state:known}、acceptedCount={value:0,state:partial,reason=`no verdict token found for: T-C5-LIVE-B; counted 0 there without claiming unadjudicated`}，不是把未知/未裁决伪造为完整零。C5-LIVE 与 unassigned 亦存在；诊断仍为 ledger-missing×1，nextCursor=null、scan.truncated=false，未知保持未知。
- **因果/范围解读**：合成夹具在点击前已提交出新的 HEAD 与 B 文件，lead 的点击前真实 CLI `after-B-status.json` 已显示 d356。用户点击后模型实际再次调用真实 status 工具，取到 d356 并产生相对初始可见状态的新数据；不是刷新工具独立发现一个只有它才看得到的数据变化，也没有证据可把刷新返回与点击前 CLI 基线宣称为不同内容 snapshot。该措辞限制必须随验收保留。

## 4. 本地预算、两笔上游请求与用量算术

自行解析 before/after budget ledger JSONL 与 summaries（`raw/recompute-output.json` 的 `budget`），不是读取旧派生评估代替。

| ledger seq | 时间（本地记录） | 事件 | id / 结果 | reservationU | chargeU / usage |
|---:|---|---|---|---:|---|
| 8 | `17:02:53.540Z` | admit | req-0008，model deepseek-v4-flash，bodyBytes121183，maxTokens4096 | 55026800 | — |
| 9 | `17:02:54.361Z` | finalize | req-0008，status **200**，usage_settled_local_upper_estimate，stopSeen=true，overrun=false | released 44655600 | **10371200**；input_tokens204、output_tokens63、cache_read25472、cache_creation0 |
| 10 | `17:02:54.915Z` | admit | req-0010，model deepseek-v4-flash，bodyBytes132624，maxTokens4096 | 59603200 | — |
| 11 | `17:02:57.654Z` | finalize | req-0010，status **200**，同 outcome，stopSeen=true，overrun=false | released 46294400 | **13308800**；input_tokens3396、output_tokens1037、cache_read25728、cache_creation0 |

- 时间链：user msg17:02:53.496 → admit req8 17:02:53.540 → finalize req8 17:02:54.361 → assistant seq33（工具步 usage）→ tool seq34/35 → admit req10 17:02:54.915 → assistant seq38 final usage → finalize req10 17:02:57.654 → turn end17:02:57.661。**一次用户刷新轮次实际是工具调用/第一答复与最终面板答复两笔上游模型请求（req-0008、req-0010），不是一个 HTTP**。
- 原始 assistant seq33 usage 与 req-0008 ledger、seq38 usage 与 req-0010 ledger 四项字段逐项相等（rawSessionUsageMatchesLedger 均 equal=true）。
- 本地代理的估算公式从补充文件 `proxy/budget-proxy.cjs:13-15,223-224` 读出：totalInput=(input_tokens+cache_read+cache_creation)，按高 miss 价200u/token×safety 2，再 output_tokens×800×2；缓存读没有单独打折，是保守上界。独立 BigInt 重算：req8 totalInput25676 →25676×400 +63×1600=**10,371,200**；req10 totalInput29124 →29124×400 +1037×1600=**13,308,800**；全部5笔 finalized 的 recorded charge 均等于公式值。
- before（6行）3 admit/3 finalize，合计 **30,860,800u**；after（11行）5 admit/5 finalize/1 reject，合计 **54,540,800u**；after 前6行与 before 深相等。**刷新增量=10,371,200+13,308,800=23,680,000u=0.2368 元（本地单位）**；剩余 200,000,000−54,540,800=**145,459,200u=1.454592**；outstanding reserved=0、heldWorstCase=0、overrun均false。按1u=1e-8元，记录总本地信用估算0.545408元，未超2.00元上限。每次预留+前账均低于硬帽（req8前30,860,800+55,026,800=85,887,600；req10前41,232,000+59,603,200=100,835,200，均<200,000,000）。
- before/after summary 的 committed/remaining/admitted/finalized/rejected 与独立重算均相符。补充未封存 `proxy/budget-ledger.jsonl`、`proxy/budget-summary.json` 与封存 after 逐字节同 SHA（`fbbbdeaf…85c9`、`eb183128…9af6`），且重开后未出现后续 ledger 行（C4）。
- 唯一 rejected：ledger **seq7 @ `17:01:10.558Z`**，HTTP405 `method_not_allowed`，model=null/bodyBytes0/reservationU=null，无 charge；在点击前约103秒，**不在** click→turn end 内。after summary rejected=1 是这份整账的累计，不代表刷新模型被拒；刷新窗口没有其它 reject，也无任何额外 admitted/finalized/重试。补充 `raw/budget-immediately-before-click-observation.jsonl`（7行）与 after 前7行深相等，含这条 reject。原始 precheck incident 将该405解释为 lead 对本地代理 `/health` 的 GET；本审计能确认其账本形态/时间/不计费，不能从账本字段独立看 HTTP路径，故该路径解释只是封存附带说明。
- **本地保守估算/授权账不是官方账单、实付、最终尾费、账户余额证明或 served-model 证明**；原始 summary 自己亦 `billingAuthoritative:false` 并如此 note。收到 usage 也只证明该本地记录包含用量字段。
