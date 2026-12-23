# C5 — 按原 C5 目标的充分性、限制与探针残留的真实解释

结论：**ACCEPTED_WITH_LIMITATION**。从可得的本地封存原件独立重算，有足够证据证明 PLAN H.2 要求的这次“可识别新调用→真实取数→同一已存在面板可见更新、非静态缓存、重开仍新状态、预算与隔离边界内”技术链；但真实性依赖自产的本地记录、没有预登记/运行时独立观察/外部签名，且只有一次合成根隔离与本地用量估算，不能升级为无条件/通用/生产/正式官方验收。

## 1. 原 C5 逐项回答（met / not met / unverified）

| PLAN 133-137 的要求 | 本席判定 | 可定位证据 |
|---|---|---|
| 依赖前件、真实模型/窗口另批、冻结刷新前基线 | **met（有界）**：有 lead 的隔离真实刷新授权 claim、旧根/归档 before 29行、旧图/spec/账本、显式 synthetic-root；没有证据表明另做 C6/B4，不主张。授权是旧回执所记负责人话语，本席无法独立向负责人核验。 | `C1-baseline-and-formal-status.md` §2-3；C3 §1-2；旧 receipt:5-6；session before hash |
| 可识别的新调用，记录 invocation id、时间、原始返回、usage | **met（本地记录）**：新 host 用户动作 seq32；新 call seq34 callId `call_00_ceGqqWBWAzVGO0kkBCoK8046`、工具 name/args；result seq35 原 JSON；assistant seq33/38 usage；本地代理 IDs req-0008/req-0010、admit/finalize时间与status/usage。 | C3 §2-4；`raw/recompute-output.json.sessions/payloads/budget` |
| 新调用产生新数据，经真实取数链到已存在面板 | **met（相对初始面板真有新数据）**：状态工具从旧初始 snapshot063…/HEAD b120…/2阶段变为返回 snapshot d356…/HEAD a68d…/3阶段和6证据；B stage accepted partial原原因保留。刷新返回与点击前 CLI 基线仅两时间字段不同（不是新内容 snapshot）；数据变化来自点击前合成夹具提交，关键区别见 C3 §3。 | C3 §3；C4 §2；PNG before/final/reopen |
| 前后可见状态变化，新旧状态/截图或可复算读回 | **met**：图见 evidence4→6/新动作/已刷新；DOM完整读回新/旧 snapshot、asOf、HEAD、表三行、partial理由/诊断/警告，旧snapshot/asOf在final/reopen消失；旧HEAD仅docCommit合法保留。 | C4 §1-3 原PNG+txt+buttons.json+spec |
| 不能以静态面板或缓存旧值充当刷新成功，需重开持久状态 | **met**：同一持久会话重开新浏览器上下文仍有新 d356/asOf/HEAD/B和partial；after/reopen会话原始字节一致、无新模型/账本行；不是页面写死旧值，也未发现静态假状态。 | C4 §4；after-reopen JSONL/zstd；proxy最终账本 |
| 预算另批、真实 usage、硬停/不越权/隔离停止边界 | **met（本地硬停账证明）/部分 unverified（真实外部费用/供应商可用性）**：200,000,000u上限，before30,860,800→after54,540,800，refresh delta23,680,000；两笔200 usage结算、无overrun/未清预留；拒绝seq7在前且0费。仅显式合成根，未读/写生产配置，未重试；原根只读。官方账单/served-model未验证。 | C3 §4；C2 coverage；C6 scope；raw budget ledger/summaries |

不支持扩大的事实：真实 served-model、provider 实际扣费/尾费/余额、官方账单、外部时间/签名、历史运行曾预登记或运行时独立审阅，均 **unverified**；没有把 OAuth/API 凭据、请求包、网络抓包或 provider 发票作为独立证明。探针 exit/not_started 为监控脚本收尾瑕疵，逐项解释如下。

## 2. not_started / exit2 / 405 的真实解释（原回执的归属有一处须更正）

1. **precheck 的未点击失败**：`raw/live-refresh-precheck-noclick/refresh-result.json`：startedAt17:01:54.311Z、**clicked=false**、outcome=not_started、ended17:02:02.423Z、error=`expected exactly one visible refresh button, got 2`；`progress.jsonl` 同 ERROR clicked=false；补充 `logs/refresh-live-precheck-noclick.stdout/.exit` 同错误且 exit=2。它因把不可见/重复DOM按钮计入唯一性而失败，未到 refresh.click；INCIDENT.md 记载修正为 `button:visible`。这阶段没有新模型账，before账6行止于16:55:59；405另是17:01:10的本地GET说明（C3 §4）。这个 early not_started不是后来唯一真实点击。
2. **真正点击脚本的 not_started**：`raw/live-refresh/refresh-result.json`（manifest内）是同一脚本的最终落盘：started17:02:44.144Z、**clicked=true**、clickStarted17:02:53.252Z/clickReturned17:02:53.302Z，但 object 初值 `outcome:'not_started'` 保留到失败；ended17:03:47.124Z，error=`page.waitForTimeout: Target page, context or browser has been closed`。补充 `logs/refresh-live.stdout` 最后一条17:03:47.182Z ERROR clicked=true同错误，`logs/refresh-live.stderr` 0字节。进度更早17:02:57.997Z已记录 new snapshot/head/stage=true、oldSnap=false、completedCount=5、done=true。脚本 `work/refresh-live.mjs:56,58,70-72` 要求 `!oldHead` 才算 refreshed，而旧HEAD合法留在docCommit，所以 done=true 却 refreshed=false；它在17:03:47被外部关闭页面后掉 catch，初值 outcome 未更新为实际已完成状态。**因此 not_started 是探针未收尾的字段，不是取数/点击/模型未启动或失败**；真实链条由 raw session/账本工具结果和原图独立支撑。
3. **exit2 的真实归属（旧 receipt:45 的表述不准确）**：`logs/refresh-live.exit` 与 `logs/refresh-live-precheck-noclick.exit` 都存在且各含“2”。实际 live stdout截止到上述 ERROR，`work/refresh-live.mjs:79-84` catch 会写 error并设 `process.exitCode=2`，所以当前 live `logs/refresh-live.exit=2` 与17:03:47被关闭页面的探针退出相符，**不是“先前预检残留”**；预检另有自己的 exit 文件为2。旧回执把两者混为一句，属可定位的 P2 文档归属错误；它不把真实用户动作/模型工具/面板成功改写为失败，也不删除 raw 成功证据。本席不改旧回执，以此审计记录更正并保留两难看的退出码，**不称探针退出0**。
4. **405**：仅本地代理账 seq7前于点击，model=null/body0/无charge/无reservation；after summary rejected=1是累计，不是刷新请求被拒。其 HTTP /health 路径来自原始 incident说明而非 ledger自身字段。

## 3. 程序/证据链限制是否致命

- **无预登记/原始正式任务包**：当时只有负责人批准后隔离实测与 lead 事后编写的回执/manifest；本审计未找到原任务包/交付。不能追认预登记，也不能把 `TECHNICAL_PASS…` 自报词直接当已采纳。它是 formal 资格限制：所以本席只能给 `ACCEPTED_WITH_LIMITATION` 建议，最终是否以 lead 的明确追溯 closeout 接受属 lead 权限，不是本席 gate。
- **无运行时独立审阅、无仓库内当时固化、无外部签名/可信时间戳**：原根在 /private/tmp，事后才归档入 setup；哈希链能证明现有95件内容一致、各 artifacts 相互印证且独立算术复现，但不能抵抗有权限的同时改写、不能证明当时进程身份/网络/provider。是重大真实性限制，不是“本地可观察技术事实完全不足”：关键 raw会话/账本/返回/截图现在均在95件封存内且互相一致，支持有限技术证明。因此不判 CHANGES_REQUESTED/BLOCKED，也不判无条件 ACCEPTED。
- **若组织要求外部可验证的 served-model/官方计费或预登记审计轨迹**：现有证据不够，需新的有正式预登记/独立观察/预算窗口的 PF-REFRESH-PANEL-01；但这不是本次 C5 技术 closeout 的最低缺口，也不授权重跑。现有证据已足以给技术结果受限留档。

## 4. 必须随接受携带的范围限制

只适用于：**2026-12-21 一次历史隔离、合成 PF 根、单模型/记录的 deepseek-v4-flash、该 DSH 宿主构建、相关实现 blobs 未改的这一条 C5 链路**。不证明所有模型/宿主/生产/共享配置/多用户并发、不证明稳定或普遍能力；不含 B4/C6/C3/E4 任何通过，不构成阶段总收口/gate/merge/push；本地代理 estimate 非官方账单、非实际支付/余量、非 served-model attestation；trace 是追溯 closeout，不是旧运行前签。

## 5. Finding

- **F1 / P2（旧回执说明错误，非技术链失败）**：位置 `C5-LIVE-REAL-REFRESH-RECEIPT.md:45`（原根/归档同 blob）。事实：它称 `logs/refresh-live.exit=2` 是先前预检残留；实际 live探测 clicked=true 后在17:03:47被关闭且 stdout ERROR，脚本 catch显式设2，预检另有独立 `logs/refresh-live-precheck-noclick.exit=2`。影响：若照抄会把真实 live probe 的非零收尾误归为早期残留；不改变原始成功链。建议：lead引用时更正归属，保留旧 raw 文件不修；不得据 exit2 声称探针成功或据脚本成功条件误判产品失败。

除此之外 no P0/P1/P2 implementation defect. See C6 / receipt Findings. 
