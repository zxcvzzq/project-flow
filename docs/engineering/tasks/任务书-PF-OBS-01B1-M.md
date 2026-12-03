---
title: Task book · PF-OBS-01B1-M
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: db53386c0c8ce5d719f06e7b9c03ab286730c96b
risk: L2
---

# Task book · PF-OBS-01B1-M 模型分角色投影

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-b1-model
- HEAD: db53386c0c8ce5d719f06e7b9c03ab286730c96b
- Read-only: no
- Allowed paths: src/core/scorecard-model.ts, tests/scorecard-model.test.ts, docs/engineering/tasks/交付-PF-OBS-01B1-M.md, docs/engineering/evidence/PF-OBS-01B1-M/**, docs/engineering/experience/GEN-PF-OBS-01B1-M.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, tests/fixtures/scorecard/**, dsh-plugin/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md
- Risk: L2

### Required reading

- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- docs/engineering/plans/PF-OBS-02S-scorecard-v1.md
- tests/fixtures/scorecard/events.json
- tests/fixtures/scorecard/expected.json
- docs/engineering/review/审查-PF-OBS-02S-FIX-2026-12-04.md

## Goals and non-goals

### Goal

从冻结事实集生成 modelCards，公开纯模块供 CLI/MCP 汇合包复用。

### Non-goals

- 不写 leadBatches、聚合外壳、路由分数或真实台账。

## Work items

### M1. 先用冻结输入对照 FIX 后 expected 的 modelCards 全部字段，覆盖四角色；MC-B1 的交付率 9/10 可逐项追到分母。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M/M1.md`

### M2. 按 agent/requestedModel/effort/role 分卡；跨树同一 attempt 去重，身份相同别名不增样本。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M/M2.md`

### M3. 覆盖交付、一次通过、返工、发现级别、超时/配额、成本/token、越界；逐指标输出 N、unknownSampleRefs 与排除原因。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M/M3.md`

### M4. 固定 asOf 窗口、卡键排序、部分计价和小样本不排名；独立删除证据后需显示未知及原因。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M/M4.md`

### M5. 定向及 npm run check 通过；有文档变化运行 npm run docs:check。提交固定 SHA、原始命令/退出码、失败与成功日志、契约 blob、白名单差异。lead 于 D2 对启动 setup 复验 check-return 为 0 errors，warnings 单列。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-M/M5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | 先用冻结输入对照 FIX 后 expected 的 modelCards 全部字段，覆盖四角色；MC-B1 的交付率 9/10 可逐项追到分母。 | docs/engineering/evidence/PF-OBS-01B1-M/M1.md |
| M2 | 按 agent/requestedModel/effort/role 分卡；跨树同一 attempt 去重，身份相同别名不增样本。 | docs/engineering/evidence/PF-OBS-01B1-M/M2.md |
| M3 | 覆盖交付、一次通过、返工、发现级别、超时/配额、成本/token、越界；逐指标输出 N、unknownSampleRefs 与排除原因。 | docs/engineering/evidence/PF-OBS-01B1-M/M3.md |
| M4 | 固定 asOf 窗口、卡键排序、部分计价和小样本不排名；独立删除证据后需显示未知及原因。 | docs/engineering/evidence/PF-OBS-01B1-M/M4.md |
| M5 | 定向及 npm run check 通过；有文档变化运行 npm run docs:check。提交固定 SHA、原始命令/退出码、失败与成功日志、契约 blob、白名单差异。lead 于 D2 对启动 setup 复验 check-return 为 0 errors，warnings 单列。 | docs/engineering/evidence/PF-OBS-01B1-M/M5.md |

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

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01B1-M.md`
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

- [ ] 依赖：PF-OBS-02S-FIX。使用冻结输入及独立临时实例。
- [ ] lead 从含所列已接收依赖的精确提交建独立树，将本包 repo.head 更新为该基线并再生成任务书，连同本计划提交 setup。以启动时的 HEAD 解析 delivery.base，留完整 setup SHA。D1 为实现及测试，D2 只含证据、回执和可选 GEN。
- [ ] 实施和审计分别使用 builder-claude 与 auditor-strong。审计首选 cc-qwen4-max-ro，替补 grok-47-ro；实际模型和会话必须与所有施工 attempt 不同。
- [ ] 隔离本地开发、自测与独审无需新增负责人授权；正式 gate、超出已授权宿主范围的安装/改动与真实环境须另批。
- [ ] 禁止访问 8787/8812、云端、生产、供应商或真实凭据；测试使用临时授权根、临时 FLOW_HOME 与假执行器；不 push，不修改操作者配置、真实台账或冻结契约。
- [ ] 回滚点：撤回模型卡模块，既有 A 系列投影继续可用。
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

- Effective minutes: 30
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 模型分角色投影，含定向、回归与交付。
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01B1-M.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
