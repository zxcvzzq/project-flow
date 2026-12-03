---
title: Task book · PF-ROUTING-02B2
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: db53386c0c8ce5d719f06e7b9c03ab286730c96b
risk: L2
---

# Task book · PF-ROUTING-02B2 跨树事件账与通知 ACK

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02b2
- HEAD: db53386c0c8ce5d719f06e7b9c03ab286730c96b
- Read-only: no
- Allowed paths: src/core/job-journal.ts, src/core/job-notifications.ts, tests/job-journal.test.ts, docs/engineering/tasks/交付-PF-ROUTING-02B2.md, docs/engineering/evidence/PF-ROUTING-02B2/**, docs/engineering/experience/GEN-PF-ROUTING-02B2.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, tests/fixtures/scorecard/**, dsh-plugin/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md
- Risk: L2

### Required reading

- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- docs/engineering/plans/PF-ROUTING-02.md
- docs/engineering/plans/PF-ROUTING-02B0/contract.md
- docs/engineering/plans/PF-ROUTING-02B0/events.json
- docs/engineering/plans/PF-ROUTING-02B0/expected.json
- docs/engineering/review/审查-PF-ROUTING-02B0-FIX-2026-12-04.md
- src/core/delivery.ts

## Goals and non-goals

### Goal

实现可独验的本地持久化和通知发送端，用隔离目录、独立接收进程验 ACK。

### Non-goals

- 不调度生产 job、不改 DSH 宿主，不以测试接收进程代表 DSH。

## Work items

### M1. 落实 FIX 后 projectKey、eventId/txId/stateVersion；同仓两树归同分区，两项目隔离，同一预期版本并发写只成功一次。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B2/M1.md`

### M2. 真实临时文件系统验证终态与待投递同事务、写失败/截断/崩溃可恢复；由事件重建结果与顺序一致。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B2/M2.md`

### M3. 断线、重连、同 ID 重投与重复 ACK 只产生一次有效终态；ACK 不推进 run 版本，不重跑 job。保存发送/收到/ACK 时间和 ID。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B2/M3.md`

### M4. 逐字段对照冻结 12 场景涉及的通知与计数，并由两个独立进程复现竞争/重启；实际用户台账前后零写入。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B2/M4.md`

### M5. 定向及 npm run check 通过；有文档变化运行 npm run docs:check。提交固定 SHA、原始命令/退出码、失败与成功日志、契约 blob、白名单差异。lead 于 D2 对启动 setup 复验 check-return 为 0 errors，warnings 单列。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02B2/M5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | 落实 FIX 后 projectKey、eventId/txId/stateVersion；同仓两树归同分区，两项目隔离，同一预期版本并发写只成功一次。 | docs/engineering/evidence/PF-ROUTING-02B2/M1.md |
| M2 | 真实临时文件系统验证终态与待投递同事务、写失败/截断/崩溃可恢复；由事件重建结果与顺序一致。 | docs/engineering/evidence/PF-ROUTING-02B2/M2.md |
| M3 | 断线、重连、同 ID 重投与重复 ACK 只产生一次有效终态；ACK 不推进 run 版本，不重跑 job。保存发送/收到/ACK 时间和 ID。 | docs/engineering/evidence/PF-ROUTING-02B2/M3.md |
| M4 | 逐字段对照冻结 12 场景涉及的通知与计数，并由两个独立进程复现竞争/重启；实际用户台账前后零写入。 | docs/engineering/evidence/PF-ROUTING-02B2/M4.md |
| M5 | 定向及 npm run check 通过；有文档变化运行 npm run docs:check。提交固定 SHA、原始命令/退出码、失败与成功日志、契约 blob、白名单差异。lead 于 D2 对启动 setup 复验 check-return 为 0 errors，warnings 单列。 | docs/engineering/evidence/PF-ROUTING-02B2/M5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按 builder/测试 三源检索；见候选及排除记录。

### L-001 (hit: project；测试)

- Rule: 对两条入口使用同一输入检验判定一致。
- Why: 对照契约、调用入口与独立证据。
- Evidence: docs/engineering/ledger/经验台账.md#L-001

### Rejected

- OP-003: 本单无 Git hook 安装。

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-ROUTING-02B2.md`
- Note: 回执列出入口、验证边界和回滚；仅公共入口 owner 同步白名单内的说明。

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

- [ ] 依赖：PF-ROUTING-02B0-FIX。使用冻结输入及独立临时实例。
- [ ] lead 从含所列已接收依赖的精确提交建独立树，将本包 repo.head 更新为该基线并再生成任务书，连同本计划提交 setup。以启动时的 HEAD 解析 delivery.base，留完整 setup SHA。D1 为实现及测试，D2 只含证据、回执和可选 GEN。
- [ ] 实施和审计分别使用 builder-strong 与 auditor-strong。审计首选 cc-qwen4-max-ro，替补 grok-47-ro；实际模型和会话必须与所有施工 attempt 不同。
- [ ] 隔离本地开发、自测与独审无需新增负责人授权；正式 gate、超出已授权宿主范围的安装/改动与真实环境须另批。
- [ ] 禁止访问 8787/8812、云端、生产、供应商或真实凭据；测试使用临时授权根、临时 FLOW_HOME 与假执行器；不 push，不修改操作者配置、真实台账或冻结契约。
- [ ] 回滚点：冻结新写入并保留未 ACK 队列与原账；不清除证据。
- [ ] 问题只记「需要决定」的 needs/blocking/question/options/recommendation/consequence，由 lead 原样上升。

## Output schema

- Table columns: 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 45
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 跨树事件账与通知 ACK，含定向、回归与交付。
- Primary: cc-qwen38-flash
- Fallback identities: codebuddy-hy4, grok-build-fast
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02B2.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
