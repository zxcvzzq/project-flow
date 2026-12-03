# PF-ROUTING-02B0 契约 · 受管 job 的状态、交接与 ACK

2026-12-04 · 状态：待独立复算（builder 交回 lead，auditor-strong 复核后由 lead 封存） · 规范版本 `policyVersion=02B-contract-v1`

## 0. 冻结输入与范围

- 仓库：`/Applications/My_everything/dsh/project-flow-routing-02b0`（worktree，分支 `routing-02b0`）。
- 固定 setup 全 SHA：`05756c018eab7e6cc0fe6d0c52a21af6cbfd3e20`（任务包/任务书提交）；任务书 `verified_against` 为前一提交 `72bf928d7d0bafecd482a0ebe68460436fb10c22`。
- 冻结的 02A 事实（来源 `docs/engineering/plans/PF-ROUTING-02.md` §三、`src/core/delivery.ts` 与 `docs/engineering/review/审查-PF-ROUTING-02A-2026-12-03.md` ACCEPTED 结论）：`delivered`/`ok` 分离；`missing_receipt` / `invalid_receipt` / `missing_commit` / `invalid_commit` / `verification_failed` / `infrastructure_failed` 六类失败；exit 0 缺回执或非本 attempt 回执一律 `delivered=false, ok=false`；仅受理无终态。
- 范围：本契约只定义受管 job 的逻辑状态、截止/预算、交接、事件台账与 ACK 的**接口与可重放夹具**，供 PF（JOB 实现包、ACK 实现包）与 DSH 接收端分别实现。不实现 supervisor、定时器、通知端、CLI 或真实台账写入；不以夹具宣称真实 DSH ACK 成功。
- 回滚点（沿红线）：撤回本契约与夹具即回到 02A 交付判定；后续 JOB/ACK 两包不得消费撤回版本。
- 后续接口切分：§2–§4 由 JOB 包实现（状态机、截止、延期、交接）；§5 由 ACK 包实现（事件账、幂等、原子终态/待投递、ACK）；§6 由 lead 补实名后作为两包与 DSH 宿主的人工前置。

## 1. 标识与台账键

| 标识 | 规则 | 唯一性/幂等域 |
|---|---|---|
| `projectKey` | 跨 worktree 稳定的逻辑项目键。优先 `sha256( normalize(origin) + "\0" + config.project )`；`normalize(origin)` = 去凭据、去 `.git` 后缀、host 小写、路径首斜杠归一。无 origin 时用 `sha256( "local:" + git-common-dir-toplevel + "\0" + config.project )`。worktree 绝对路径**不得**进入键 | 台账目录名与所有事件的分区键 |
| `runId` | 逻辑 run 一份计划；UUIDv4（真实）/合成 `RUN-<场景>`（夹具） | 计划快照与状态机主体 |
| `attempt` | run 内从 1 单调递增整数；换人=新 attempt | (runId, attempt) |
| `writeToken` | 写入权代号 = `(runId, attempt)`；同时至多一个活跃 writeToken（按 runId 串行化） | 撤销与迟到产物归属判据 |
| `eventId` | 每事件 UUIDv4（夹具用 `EV-<场景>-<n>` 以支撑重复/重投断言） | (projectKey, eventId) |
| `txId` | 一次持久转移的原子提交号；状态迁移与其派生副作用共享 txId | 原子性单位 |
| `stateVersion` | run 投影的单调整数；条件写入见下节定义 | 并发与恢复判据 |

### run 计数与版本

- `outerDispatches` 在受理成功时计首单 1，即使 run 仍在 queued 且启动数为 0（S0）。受理后的每次新 attempt 派单（含替补和人工接续）加 1；首单启动、同进程延期、恢复及通知重投均无额外派单。
- `stateVersion` 的 CAS 适用于写入或变更 run 投影的事务，包括受理、换 attempt、延期、停车与终态。事务按 (runId, expectedStateVersion) 比较并在成功时推进一次版本。同事务创建的 outbox 待投递记录随终态一起提交。纯观察、重复事件、投递/重投与 ACK 由 §5 的通知和事件键处理，均不推进 run 版本。

台账落位（ACK 包实现时冻结，本包只定形态）：`<ledgerRoot>/projects/<projectKey>/`，含 `events.jsonl`（append-only）、`outbox/`（待投递）、`acks.jsonl`、`projections/runs.json`（可从事件重建）。`ledgerRoot` 实名待 §6 确认。

## 2. 状态机（M1）

逻辑 run 状态集：活跃 `queued, running, extended, handoff, needs_assignment`；终态（可再通知/人工接续前保持封存）`succeeded, stopped_auth, cancelled`；`needs_assignment` 为停车态（人工介入后可 → running 或人工终态）。通知记录子状态：`pending → in_flight → acked`（重投回到 in_flight，eventId 不变）。attempt 子记录字段：executor 三元组（计划/实际）、worktreePath、writeToken、launchTs、exitTs、exitCode/signal、delivered/ok/failure（按 02A）、snapshotRef、dispatchCount。

每条转移的守卫与唯一副作用如下。通用守卫 G0：任何状态变更必须是一次 (runId, stateVersion) CAS 持久事件，先持久化后动作；写失败记「待恢复」，不得报成功、不得派下一份工作。

| 转移 | 触发 | 守卫 | 唯一副作用（每 run/attempt 恰一次） |
|---|---|---|---|
| → `queued`（接单） | 受管提交成功 | 计划已冻结（首发+有序替补解析为别名/executor/三元组/只读属性）；estimate/delivery 字段合法 | 持久化 plan 快照（含 setup SHA、软硬截止基准、延期额度=1）；返回 jobId。**不启动、不写交付台账、不触发评分或完成通知**（提交 job 成功 ≠ 终态） |
| `queued → running(a)` | supervisor 拉起首发 | 先持久化 (runId, attempt, executor, worktree, writeToken, softDeadline)，**再**启动一次 | 启动次数 +1（每 attempt 恰 1 次启动；排队耗时单记） |
| `running → running(a)` 持续 | 执行器进度上报 | 上报只作证据：新测试阶段/已完成用例、范围内产物内容变化（非 mtime）、单调 progressSeq | 无状态副作用（不计数、不重置预算） |
| `running(a) → 终态`（提前退出） | 进程退出或被撤销 | 立即按 02A 验交：exit 0 且有**本 attempt 产出的有效回执**（+按需 commit/check-return）才 `delivered=true`；exit 0 缺回执=`missing_receipt`、旧文件未改=`invalid_receipt`，**均不得成功交付**；非零退出按退出时已交齐产物记实但 `ok=false` | 封存产物 + 一条终态通知事件。分类动作：成功→`succeeded`；quota 信号→`handoff`（自动换下一位，消耗派单不消耗延期）；auth 信号→`stopped_auth`（停止并通知，不换人）；其余（缺/坏回执、verification_failed）→`needs_assignment(reason=delivery_failed:<分类>)`，**不自动重派** |
| `running(a) → extended(a)`（软截止） | softDeadline 到点 | 同刻竞态：若退出事件与截止同 ts，**先验交**，该截止记一次「被验交取代」的决策；否则取**一次**进度快照（窗口 `min(5, extensionMinutes/2)` 分钟内可关联证据 + 进程存活）；存活且有有效进度且延期额度未用 | 一个 txId 内写：进度证据封存 + 唯一延期授予 + 即时降权事件 + hardDeadline=soft+extensionMinutes；额度消耗记在 run 级 |
| `extended(a) → handoff(a)`（硬截止） | hardDeadline 到点（二次到点） | 已封存的及时完成结果优先；无新宽限期 | 撤销本 attempt 写权、回收进程组、冻结工作树；处理终止/封存耗时单记；不产生新延期 |
| `running/extended(a) → handoff(a)`（到点无进展或无额度） | softDeadline 到点且快照不满足延期守卫 | 同 §4 撤销序列 | 同上（撤销→回收→冻结） |
| `handoff(a) → running(b)` | 冻结候选链还有下一位 | 总预算未耗尽（预算=Σ已授权尝试软时限+1 次延期，另受用户硬预算）；接管安全检查通过（§4）；新 attempt 从冻结 base 的新工作树开始 | 启动次数 +1 且外层派单 +1；旧工作树冻结只读；迟到旧产物封存不改归属 |
| `handoff(a) → needs_assignment` | 候选用尽 / 缺独立只读位 / 无法安全交接 / 总预算耗尽 | 无安全接手条件必须停在这里 | 一条「需介入」通知（与终态通知互斥，每 run 至多其一） |
| `needs_assignment → running(b)` | 人工 resume 或新 runId 接续同一工单 | **沿用已耗延期与尝试预算，不重置**；不得重复启动旧进程 | 按新 attempt 记启动/派单 |
| `任意活跃态 → cancelled` | 人工取消 | 与退出竞态按 supervisor 收到的退出时间与封存产物判先后；无法证明期限内完成则记「待核」 | 封存 + 终态通知 |
| `终态 → notified` | 结果持久化完成 | 终态转移与待投递通知**同一原子提交（同 txId）** | 恰一条通知事件（eventId 固定）；接收端按 eventId 去重并 ACK |

通知/ACK 状态（每终态一条记录）：`pending`（已随终态原子落账）→ `in_flight`（已投递待 ACK）→ `acked`。守卫：重投只允许同 eventId 再投递，**绝不重跑任务、绝不新增终态通知**；ACK 按 (projectKey, eventId) 幂等，重复 ACK 为 no-op。

## 3. 时限、预算与到点判断（M2）

- 时钟从执行器接单（`attempt_started` 持久化成功）起算。`softDeadline = start + estimate.minutes`；`extensionMinutes` 默认 `ceil(minutes×0.5)`；`hardDeadline = softDeadline + extensionMinutes`（仅在进入 extended 后生效）。执行器硬超时须容纳软时限+延期+收尾，装不下时预览报缺口（02A 既有规则，本包沿用）。
- 合成夹具统一用 `T0 + minutes` 表示各场景首试的软截止，`attempt_started.ts` 仅作顺序记账。S3 替补的 `a2SoftDeadline` 另取固定时间线偏移 T0+47（替补排队/回收后的 32 分钟偏移加上 15 分钟剩余软时限）。实现仍从每次实际 `attempt_started` 持久化成功起算。
- **整张工单最多延期一次**：额度记在 run 级；换人（handoff→新 attempt）与人工 resume / 新 runId 接续同一工单**均不重置**。
- 总预算上限 = 各已授权尝试的软时限之和 + 1 次延期，另受用户硬预算约束；替补估时用剩余工作量，不超总预算。
- 检查次数规则：进度快照**只在到点时取一次**（执行器主动上报不计为 supervisor 检查，也不触发决策）；每个到达的截止至多决策一次（含「被同刻退出取代」「run 已终态故丢弃」两种显式决策记录）；提前完成时到点检查次数为 0。
- 到点有效性判据（守卫）：受管进程身份及子进程存活 + 最近 `min(5, extensionMinutes/2)` 分钟内的可关联证据（新测试阶段/已完成用例、任务范围内**内容有变化**的产物、带单调 progressSeq 的里程碑；执行器可主动上报，supervisor 不周期扫 git）。PID、空心跳、日志字节数、文件 mtime 单独均不足；观测设施失效记基础设施事件，可交接但不扣模型分。

## 4. 交接与接管（M3）

主动回收的固定顺序（每步一个持久事件，缺步不得放行替补）：

1. **撤销旧写权**：writeToken(a) 置 revoked 并持久化；此后 attempt a 的一切写入只作证据。
2. **停止并回收进程组**：确认退出/回收成功；无法确认 → 停在 `needs_assignment(reason=takeover_unsafe)`，原树保留供恢复，**不得启动替补**。
3. **冻结工作树快照**：回收确认后须冻结，即使候选用尽而停车。记录 base SHA、head SHA、已提交改动、暂存与未暂存差异（哈希）、未跟踪产物清单（逐文件 sha256）、已跑测试与失败项、已验/未验判据、剩余责任清单、原回执与时间；敏感输入与超范围文件只记受限引用。夹具将冻结时刻记在事件 `ts`，没有已提交改动、未跟踪产物或已跑测试时用空数组，没有差异或原回执时用 `null`。
4. **放行替补**：从冻结 base 新建工作树，只带入经核对的部分成果并记录出处；替补重新验证后写**自己的**回执（归属 = 新 writeToken）。
5. **迟到旧结果**：隔离保留（quarantine 事件 + 哈希），不并入新交付、不改既定归属与启动计数。

自然退出路径（S8）：受管进程组已自然退出的 `process_exit` 即回收确认，可先于写权撤销。此时持久化撤权后直接冻结，不重复回收。I9 要求放行替补前同时具有撤权、回收确认和冻结记录。

失败分类到动作映射（与 §2 一致）：quota 信号 → 自动换下一位（每次换人外层派单 +1）；auth 信号 → 立即停止并通知，不换人；缺/坏回执、verification_failed → 交中层（`needs_assignment`），不自动重派。启动次数核对：`launches = 该 run 全部 attempt 之和`，每 attempt 恰 1；延期沿用同一进程不产生新启动。

交付投影的 `delivery.failure` 仅取 §0 冻结六类之一或 `null`。S5 候选用尽与 S7 接管不安全是停车原因，其交付三元组均为 `false / false / null`；具体原因记入 `needs_assignment.reason` 与通知载荷 `reason`，通知的 `kind` 为 `intervention`。

## 5. 事件台账、幂等与 ACK（M4）

事件记录（`events.jsonl`，append-only，字段为规范最小集）：`schemaVersion=2, policyVersion, eventId, ts, projectKey, runId, taskId, attempt, role, profile, actor, type, txId, stateVersionBefore/After, planSnapshotDigest, payload/digestRef`。

- **幂等追加**：(projectKey, eventId) 唯一；重复追加为 no-op 并记 `duplicate_ignored` 观察值（不改状态）。
- **原子终态/待投递**：终态状态转移与 outbox 待投递记录共享一个 txId，一次 CAS 落账；恢复时按 txId 补投，禁止出现「有终态无待投递」或反之。
- **串行化与投影**：同一 projectKey 的并发更新串行化；`projections/runs.json` 可由事件全量重建，重放输入顺序中互不因果的事件不得改变最终状态与副作用计数（见 events.json 的乱序断言）。
- **v1 兼容投影**：写旧读端（`agent-runs.jsonl` 形态）时，exit 0 缺回执仍投影为 `exitCode=0, failure=other`，旧读端因此不计成功；v2 事件记 `missing_receipt`。
- **ACK 协议**：接收端按 eventId 去重后回 ACK（同 projectKey 域）；ACK 丢失 → 重连/重启后按 outbox 重投同 eventId；重复 ACK/重复投递均幂等；**任何重投不产生新 attempt**。权威记录写失败 → 报「待恢复」，不得发通知、不得派下一份。
- 每 run 终态通知至多一条有效（`needs_assignment` 的「需介入」通知与之互斥）；通知载荷含 runId、taskId、attempt、终态、原因、回执/交接引用及下一责任人。

### 计数与夹具字段

- `terminalNotifications` 计原子建账的通知条数（含需介入）；`outboxDeliveries` 计首次投递及每次重投。重投沿用通知 eventId。
- `acks` 计收到的 ACK，含重复 ACK 的 no-op。S10 的首次响应丢失故不计入，后续首次有效 ACK 与一次重复 ACK 合计 2；只有首次有效 ACK 推进通知状态，run 的 `stateVersion` 保持原值。
- 合成轨迹用 `sharedContext` 继承公共字段（如 projectKey、taskId、role、profile），用场景级 runId 与事件 `data` 表示局部载荷，省略与该条断言无关的完整台账字段。S1 的 `5→6` 示意终态 CAS，缺省版本字段的夹具事件不用于验证 CAS 结果。投递观测可复用通知 eventId，运行时事件的幂等键仍按 §1 定义。

## 6. 两端 owner 与接收入口（事实记录，不代答）

- PF 侧：事件台账与 supervisor 的目录/维护者拟由 lead 在 02B-JOB 包派单时点名；本包未获实名，记为待确认。
- DSH 侧：接收端拟用入口为 DSH 受管通知订阅/可唤醒接口（既有页面插件公开 status/handoff，完成通知可达性「仍待实测」，见 PF-ROUTING-02.md §八与 02A 审查「下一步」2）；owner 实名未确认。
- 本包只交付契约与夹具：真实 DSH 订阅、唤醒与 ACK 可达性一律列入未验证，不以夹具宣称成功。

## 7. 夹具使用说明（events.json / expected.json）

- `events.json`：合成、可重放的事件轨迹，12 个场景（S0–S11），时间为固定合成戳（各场景 T0=2026-01-05T00:00:00Z + 分钟偏移）；同刻竞态用同 ts + `seq` 表达输入顺序，**判定规则以本契约为准，不以数组顺序为准**。
- `expected.json`：与事件分离的期望投影——每场景的最终状态、计数（启动、快照、截止决策、延期、通知、ACK、重投、隔离件）与交付三元组（delivered/ok/failure），另含全局不变量。期望值由本包按 §2–§5 **手算**得出（过程见 `docs/engineering/evidence/PF-ROUTING-02B0/M2.md`），供 auditor/实现端独立复算比对。
- 复算协议（LESSON-GEN-003）：复算者不读本包手算过程，直接对 events.json 应用本契约重算 expected；须覆盖四类扰动——重复事件、独立事件乱序、丢 ACK 后重投、迟到回执——并比较最终状态与副作用次数。任何差异点名场景与事件 seq。
- 实现端（JOB/ACK 包）验收钩子：逐场景喂入事件流，要求实现输出与 expected.json 逐字段一致；S4/S10 为竞态与幂等最小必测例。

## 需要决定

- needs: lead
- blocking: false
- question: §6 的 PF 台账目录（ledgerRoot 实名）与 DSH 接收端 owner、拟用接收入口由谁在何时点名？
- options: lead 在 02B-JOB 派单前直接冻结实名；或先在 DSH 侧做一次最小接收适配演练再定。
- recommendation: 派 02B-JOB 前冻结 ledgerRoot 与两端 owner，接收入口以真实订阅演练结果为准，不以本契约夹具代替。
- consequence: 未定则 JOB/ACK 两包只能实现到 outbox/ACK 协议层，B3 通知闭环保持待验。

- needs: user
- blocking: false
- question: 跨 worktree 的 projectKey 是否允许以 origin URL 为键（同仓多 remote 场景需 lead 复核归一规则）？
- options: 采纳 §1 的 origin+config.project 规则；或改为显式声明逻辑项目名。
- recommendation: 采纳 §1 规则并在 02B-JOB 实现测试里加双 remote 反例。
- consequence: 影响台账分区唯一性；不确认则 JOB 包按本契约默认实现，后续改键需迁移。
