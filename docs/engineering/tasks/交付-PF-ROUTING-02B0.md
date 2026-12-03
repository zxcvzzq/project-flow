---
title: 交付-PF-ROUTING-02B0
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 05756c018eab7e6cc0fe6d0c52a21af6cbfd3e20
---

# PF-ROUTING-02B0 交付回执

一句话结果：以 `policyVersion=02B-contract-v1` 交付受管 job 的状态机（12 行转移表：触发/守卫/唯一副作用，含 exit 0 缺回执与仅受理均不可成功交付）、固定时间线的截止/延期/预算与交接冻结规则、跨 worktree 台账键与事件幂等/原子终态-待投递/ACK 协议，附 12 场景可重放合成事件夹具 events.json 与分离手算投影 expected.json（S0–S11，含竞态、二次到点、崩溃恢复、quota/auth、迟到回执、ACK 丢失/重投/重复）；JSON 全部解析通过、双脚本一致性断言 exit 0，check-return 在固定 setup（05756c018eab…）隔离克隆复算 0 errors，未改任何代码、未 push、未跑 gate、未触碰台账。

## 判据对照

| 判据 | 结论 | 证据 |
|---|---|---|
| M1 | PASS。contract.md §1–§2 定义 queued/running/extended/handoff/needs_assignment/终态与通知子状态 pending→in_flight→acked，12 行转移表逐条列触发｜守卫｜唯一副作用；「exit 0 缺回执」=missing_receipt 不可交付（S11）、「仅受理」无终态无通知（S0） | docs/engineering/evidence/PF-ROUTING-02B0/M1.md |
| M2 | PASS。contract.md §3 + 固定时间线 T0+30/T0+45/窗口 5min：提前结束（S1，到点检查 0）、软截止有/无进度（S2/S3）、退出与截止同刻先验交（S4）、二次到点（S5）、崩溃跨截止恢复单次决策（S6）；逐场景手算检查次数/截止/预算，延期 ≤1/工单且换人/resume 不重置 | docs/engineering/evidence/PF-ROUTING-02B0/M2.md |
| M3 | PASS。contract.md §4 固定顺序（撤权→回收→冻结→放行→迟到件隔离），冻结记录含 base/head/差异哈希/未跟踪哈希/已验未验/剩余责任；S5 迟到旧回执、S7 接管不安全停车、S8 quota 换人（派单+1、额度不变）、S9 auth 停止；启动次数与归属逐场景核对（I7/I9） | docs/engineering/evidence/PF-ROUTING-02B0/M3.md |
| M4 | PASS。contract.md §1/§5 冻结 projectKey 派生、schemaVersion/policyVersion、(projectKey,eventId) 幂等、(runId,stateVersion) CAS、终态+outbox 同 txId 原子对、v1 兼容投影；S10 按步核对同 eventId 重投、接收去重、不重跑、重复 ACK no-op；两端 owner/接收入口未确认已按六字段上升 | docs/engineering/evidence/PF-ROUTING-02B0/M4.md |
| M5 | PASS。本回执交回 contract.md、events.json、expected.json 与 M1–M5 证据；JSON 全部解析（exit 0）、输入/输出 SHA 与重做步骤见 M5 证据、setup→D1→D2 白名单核对通过、check-return 对固定 setup 隔离复算 0 errors、warnings 逐项记录 | docs/engineering/evidence/PF-ROUTING-02B0/M5.md |

## 验证证据

- 本次派单事实：estimate 35+15（package 冻结，primary cc-qwen38-flash，fallback codex-sol）；attempt1（grok / grok-build-fast，runId `4b287d71-8cd4-4ab4-8e5c-7ef768879db8`）exit 1 / failure=other / 17926ms，未在允许路径留下任何产物（开工前 plans/evidence 目录不存在，git status 核实）；本次为其后继 attempt，从零交付，不继承其产物。
- JSON 解析：`node -e "JSON.parse(...)"` 对 contract.md 不适用；events.json 与 expected.json 各 → **exit 0**。
- 一致性复算（独立脚本，存于 /tmp 不入仓）：`node /tmp/pf02b0/xcheck.mjs` → **exit 0**（12 场景计数/txId 配对）；`node /tmp/pf02b0/order.mjs` → **exit 0**（交接顺序与隔离晚于终态断言）。
- 先红：live worktree 直接 `check-return --base=05756c0` → **exit 1，errors=2**：CR-12 点名派单时已脏的 `docs/engineering/evidence/agent-runs.jsonl`、`docs/engineering/evidence/quota.jsonl`——两条为 `flow run` 对 attempt1 失败的台账写入（派发基础设施产物，在本包 forbidden_paths，builder 无权也确未改动）。
- 后绿：固定 setup 隔离克隆复算（`git clone` → `checkout 05756c018eab7e6cc0fe6d0c52a21af6cbfd3e20` → 仅拷入本包允许路径文件）→ 同命令 **exit 0，errors=0**；warnings 逐项记录见 docs/engineering/evidence/PF-ROUTING-02B0/M5.md。
- 手算红绿对（LESSON-GEN-003）：S2 首轮手算发现夹具 postNotes 文字描述与 deadlineDecisions 计数冲突 → 改为显式 `EV-S2-15 deadline_hard_due(discarded)` 事件并同步 expected=2，重跑脚本转绿。
- 越界核对：本会话 `git status --porcelain -uall` 仅新增 9 个允许路径文件（见变更文件）；forbidden_paths 零改动；未 `git add`/commit/push，未跑 gate。

## 变更文件

- `docs/engineering/plans/PF-ROUTING-02B0/contract.md`
- `docs/engineering/plans/PF-ROUTING-02B0/events.json`
- `docs/engineering/plans/PF-ROUTING-02B0/expected.json`
- `docs/engineering/evidence/PF-ROUTING-02B0/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02B0/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02B0/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02B0/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02B0/M5.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02B0.md`

## 未验证

- 契约/夹具未经真实 supervisor、定时器或进程组验证（本包按 non-goals 不实现）；JOB/ACK 两包实现后须按 contract §7 复算协议逐场景回放。
- 真实 DSH 订阅/唤醒与 ACK 往返未做；两端 owner 与 ledgerRoot 实名未确认（已上升，见需要决定）。
- 旧写权回收违序注入、敏感输入受限引用、cancelled 分支、双 remote 的 projectKey 归一反例在夹具中未覆盖（契约已定义规则，留实现矩阵）。
- 验证脚本在 /tmp（非持久）；复做命令已写入 M5 证据，最终提交哈希校验按红线由 lead 在封包后执行。
- 非 macOS 平台与真实供应商未覆盖（与 02A 审查同口径）。

## 自决记录

- 需要决定采用列 0 六行 `- field:` 格式而非计划文件的缩进 yaml：解析器 `validateEscalationTemplate`（src/core/delivery.ts:187）只认列 0 字段行；影响：lead/后续包引用格式统一按此。
- S2 硬截止丢弃改为显式事件 EV-S2-15 并计入决策 2：避免「丢弃是否算一次决策」两种读法；影响：expected.S2 计数与 I3 口径对齐。
- 一致性/order 脚本放 /tmp 不入仓（allowed_paths 外），复做命令+输出逐条写入 M5；影响：脚本本身非交付物，复算以 M5 命令为准。
- attempt1（grok exit 1）已封存产物为零，本 attempt 不复用其任何内容：符合「失败 attempt 封存但按事实记」契约。

## 需要人工复核

- lead：封包提交顺序 D1（仅 contract.md/events.json/expected.json）→ D2（仅 M1–M5 证据+本回执）；并决定如何处置 worktree 中 pending 的 agent-runs.jsonl/quota.jsonl 台账行（本包 CR-12 live 红的根因，非 builder 改动）。
- lead：指派 auditor-strong（cc-qwen4-max-ro → grok-47-ro）按 contract §7 复算协议独立重算 events→expected，并封存终态校验输出（禁止用本回执证明最终提交哈希）。
- lead：核实两条需要决定（ledgerRoot/两端 owner 实名；projectKey 归一规则授权）并原样转交。

## 需要决定

- needs: lead
- blocking: false
- question: PF 事件账 ledgerRoot 实名与 DSH 接收端 owner、拟用接收入口由谁在何时点名？
- options: lead 在 02B-JOB 派单前直接冻结实名；或先在 DSH 侧做最小接收适配演练再定。
- recommendation: 派 02B-JOB 前冻结 ledgerRoot 与两端 owner；接收入口以真实订阅演练结果为准，不以本契约夹具代替。
- consequence: 未定则 JOB/ACK 两包只能实现到 outbox/ACK 协议层，B3 通知闭环保持待验。

- needs: user
- blocking: false
- question: 跨 worktree 的 projectKey 是否允许以 origin URL+config.project 为键（同仓多 remote 需复核归一规则）？
- options: 采纳 contract §1 规则；或改为显式声明逻辑项目名。
- recommendation: 采纳 §1 规则并在 02B-JOB 测试矩阵加双 remote 反例。
- consequence: 影响台账分区唯一性；不确认则按本契约默认实现，后续改键需迁移。

## 经验系统交付检查

- LESSON-GEN-003（独立复核实际结果）：adopted。expected.json 与 events.json 分离、全部 12 场景逐步手算（M2/M3/M4 表格）；扰动面显式覆盖乱序竞态（S4 tieSwap 规则+replayPerturbations）、两次截止（S5）、丢 ACK 后重投（S10）、迟到回执（S5）；比较最终状态与副作用次数；手算发现的 S2 计数冲突未掩饰、按红绿对记录。
- 拒绝：无（本包注入候选仅此一条）。
- 三源检索结论沿用派单方任务包记录（candidates=1、rejected/added 空）；本会话未重复检索。
- 新增：1 条（见本次发现，六字段）；属 check-return/派单基础设施经验，建议 project 级（`--to=project`），未写 GEN 文件、未新建 `docs/engineering/experience/*`、未改 `docs/kit`。

## 本次发现

- 触发信号: 派单时 worktree 已带 forbidden 路径的 `flow run` 台账脏行（agent-runs.jsonl/quota.jsonl），`check-return --base=<setup>` 把它们计入实际改动，CR-12 点名并 exit 1，而回执既不能声明（越界）也不能删除（无权）
- 一句话结论: 以固定 setup SHA 的隔离克隆复跑 check-return 取 0-errors 结论，live 与克隆两次结果分列证据并归因，不删声明不造假
- 证据: 本包 live 复跑 exit 1/errors=2 vs 克隆 exit 0/errors=0（M5 证据含命令与输出）
- 适用范围: 需要 check-return --base 且派单时存在允许路径外脏文件（典型为编排台账行）的子包
- 失效条件: `flow run` 在启动 builder 前先把台账行落提交，或 check-return 支持把 forbidden 路径排除出实际集
- 复核日期: 2027-01-04
