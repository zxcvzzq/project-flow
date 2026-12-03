---
title: Task book · PF-ROUTING-02B0
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 72bf928d7d0bafecd482a0ebe68460436fb10c22
risk: L2
---

# Task book · PF-ROUTING-02B0 受管 job 的状态、交接与 ACK 契约

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02b0
- HEAD: 72bf928d7d0bafecd482a0ebe68460436fb10c22
- Read-only: no
- Allowed paths: docs/engineering/plans/PF-ROUTING-02B0/contract.md, docs/engineering/plans/PF-ROUTING-02B0/events.json, docs/engineering/plans/PF-ROUTING-02B0/expected.json, docs/engineering/evidence/PF-ROUTING-02B0/**, docs/engineering/tasks/交付-PF-ROUTING-02B0.md
- Forbidden paths: src/**, tests/**, sql/**, apps/**, packages/**, services/**, scripts/**, plugin/**, dsh-plugin/**, skills/**, config/**, models*.json, .flow.json, gate.json, **/.env*, **/.local/**, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md
- Risk: L2

### Required reading

- docs/engineering/plans/PF-ROUTING-02.md
- docs/engineering/review/审查-PF-ROUTING-02A-2026-12-03.md
- src/core/delivery.ts

## Goals and non-goals

### Goal

交付规范、可重放的合成事件轨迹及分离的期望投影，供 PF 生命周期和 DSH 接收端分别实现。 前件：02A 交付判定已接收。使用冻结的 02A 事实，与 02C0 并行；本包为后续 JOB/ACK 两包提供接口。

### Non-goals

- 不实现 supervisor、定时器、通知端、CLI 或真实台账写入；不以夹具宣称真实 DSH ACK 成功。

## Work items

### M1. 定义逻辑 run/attempt、接单、running、extended、handoff、needs_assignment、交付/失败及通知/ACK 状态，逐条列触发、守卫与唯一副作用；exit 0 缺回执和仅受理均不能成功交付。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0/M1.md`

### M2. 用固定时间线列提前结束、软截止有/无进度、退出与截止同时、二次到点及恢复。逐步手算检查次数、截止与预算；整张工单最多延期一次，换人或 resume 不重置。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0/M2.md`

### M3. 冻结旧写权先撤销再交接、base/head/差异与哈希、未跟踪产物、已验/未验及剩余责任。覆盖迟到旧回执、接管不安全、quota 换人、auth 停止，核对启动次数与归属。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0/M3.md`

### M4. 冻结跨 worktree 的逻辑项目台账键、版本、事件幂等与原子终态/待投递关系。用重复/丢失/重连 ACK 夹具逐步核对 eventId、重投与不重跑；记录 PF/DSH 两端 owner、拟用接收入口，实际未确认事项上升。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0/M4.md`

### M5. 向 lead 交回 contract.md、events.json、expected.json 与 M1–M5 证据；解析所有 JSON，列输入/输出 SHA、重做步骤、实际值和未验项；核对 setup→D1→D2 只含白名单产物，check-return 对固定 setup 为 0 errors，warnings 逐项记录。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B0/M5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | 定义逻辑 run/attempt、接单、running、extended、handoff、needs_assignment、交付/失败及通知/ACK 状态，逐条列触发、守卫与唯一副作用；exit 0 缺回执和仅受理均不能成功交付。 | docs/engineering/evidence/PF-ROUTING-02B0/M1.md |
| M2 | 用固定时间线列提前结束、软截止有/无进度、退出与截止同时、二次到点及恢复。逐步手算检查次数、截止与预算；整张工单最多延期一次，换人或 resume 不重置。 | docs/engineering/evidence/PF-ROUTING-02B0/M2.md |
| M3 | 冻结旧写权先撤销再交接、base/head/差异与哈希、未跟踪产物、已验/未验及剩余责任。覆盖迟到旧回执、接管不安全、quota 换人、auth 停止，核对启动次数与归属。 | docs/engineering/evidence/PF-ROUTING-02B0/M3.md |
| M4 | 冻结跨 worktree 的逻辑项目台账键、版本、事件幂等与原子终态/待投递关系。用重复/丢失/重连 ACK 夹具逐步核对 eventId、重投与不重跑；记录 PF/DSH 两端 owner、拟用接收入口，实际未确认事项上升。 | docs/engineering/evidence/PF-ROUTING-02B0/M4.md |
| M5 | 向 lead 交回 contract.md、events.json、expected.json 与 M1–M5 证据；解析所有 JSON，列输入/输出 SHA、重做步骤、实际值和未验项；核对 setup→D1→D2 只含白名单产物，check-return 对固定 setup 为 0 errors，warnings 逐项记录。 | docs/engineering/evidence/PF-ROUTING-02B0/M5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按固定对象重开证据；记录采纳或拒绝的理由及新增发现。

### LESSON-GEN-003 (hit: 独立复核实际结果)

- Rule: 从原始输入独立复算并保留实际结果。
- Why: 改变事件次序，分别复算竞态、两次截止、丢 ACK 后重投、迟到回执；比较最终状态和副作用次数。
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/engineering/plans/PF-ROUTING-02B0/contract.md`
- Needs update: `docs/engineering/plans/PF-ROUTING-02B0/events.json`
- Needs update: `docs/engineering/plans/PF-ROUTING-02B0/expected.json`
- Note: 新建专属交付文件；结论只适用于本包冻结范围。

## Role card (/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/builder.md)

---
title: 角色卡 · 施工员
doc_type: role_card
status: ACTIVE
owner: 启动包维护者
last_verified: 2026-10-25
verified_against: 6840c51
risk: L2
---

# 施工员（builder）

## 适用任务
- 按任务包实现改动，交付可复核的回执与证据。
- 需要在一个明确的允许路径范围内工作。

## 必读片段
- 任务包 `required_reading`；至少包含项目架构/契约与相关红线页。
- `../00-核心规范/任务状态与完成定义.md`：什么时候算完成。
- `../01-模板/交付记录.md`：回执格式。
- `../00-核心规范/回执与证据规范.md`：CR-01—CR-12 与证据 JSON。

## 允许 / 禁止
- 允许：任务包 `allowed_paths` 内的改动、运行项目测试/构建命令。
- 禁止：越过 `forbidden_paths`、改生产环境、改任务包/回执骗过检查。

## 判据
- 每条判据有可观察结果与证据；先红后绿。
- 未验证项如实写；状态不得把未验证写成 DONE。
- 改动路径 ⊆ 允许路径；有实际 diff 时用 `--base` 对照声明。

## 输出 schema
- 交付记录：一句话结果 / 变更文件 / 逐条判据结论 / 验证证据 / 未验证 / 本次发现 / 建议 / 经验系统交付检查。

## 红线
- R1—R6 任一命中：停工并上报；不把“没发现”写成“已排除”。

## 证据要求
- 命令 + 退出码 + 关键输出；失败尝试也留记录。
- 回执 `verified_against` 指向实际代码版本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 前件：02A 交付判定已接收。使用冻结的 02A 事实，与 02C0 并行；本包为后续 JOB/ACK 两包提供接口。
- [ ] 文件按白名单单写者。禁止 8787/8812、云端/生产、凭据、真实供应商和正式 gate；禁止 push、修改配置/台账及其他工作树。只用合成样例或包内指定的脱敏历史资料。
- [ ] 在独立 setup 的 HEAD 启动；PF 在启动时解析 delivery.base。留存固定 setup 全 SHA，D1 仅 docs/engineering/plans/PF-ROUTING-02B0/contract.md、docs/engineering/plans/PF-ROUTING-02B0/events.json、docs/engineering/plans/PF-ROUTING-02B0/expected.json；D2 仅本包证据与回执。交付后由 auditor-strong（cc-qwen4-max-ro → grok-47-ro）独立复算，lead 封存终态校验输出。
- [ ] 证据逐项列输入、所用 SHA、复核步骤/命令、预期、实际、退出码、产物引用。禁止用本包回执证明自身最终提交哈希；最终校验由 lead 在封包后按固定 SHA 记录。
- [ ] 回滚点：撤回新契约与夹具，沿用 02A 交付判定，JOB/ACK 不消费撤回版本。
- [ ] 超时按整单最多一次延期；阻塞记入「需要决定」六字段，由 lead 原样转交 user/astra。

## Output schema

- Table columns: 判据 | 输入与版本 | 期望 | 实际 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 35
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 交付规范、可重放的合成事件轨迹及分离的期望投影，供 PF 生命周期和 DSH 接收端分别实现。
- Primary: cc-qwen38-flash
- Fallback identities: codex-sol
- Agent / model / effort: claude / qwen3.8-flash / high
- Calls / tokens: 1 / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 
- options: 
- recommendation: 
- consequence: 

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02B0.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
