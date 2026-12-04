---
title: Task book · PF-ROUTING-02C-JOIN
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: a9cc775
risk: L2
---

# Task book · PF-ROUTING-02C-JOIN 反馈归因、explain 与自适应选人

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02c-join
- HEAD: a9cc775
- Read-only: no
- Allowed paths: src/cli.ts, src/commands/run.ts, src/commands/model-feedback.ts, src/core/model-routing.ts, src/core/routing-attribution.ts, tests/routing-shadow.test.ts, docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN.md, docs/engineering/evidence/PF-ROUTING-02C-JOIN/**, docs/engineering/experience/GEN-PF-ROUTING-02C-JOIN.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, tests/fixtures/scorecard/**, dsh-plugin/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md
- Risk: L2

### Required reading

- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- docs/engineering/plans/PF-ROUTING-02.md
- docs/engineering/plans/PF-ROUTING-02C0/policy.md
- docs/engineering/plans/PF-ROUTING-02C0/cases.json
- docs/engineering/plans/PF-ROUTING-02C0/expected.json
- docs/engineering/review/审查-PF-ROUTING-02C0-2026-12-04.md
- docs/engineering/plans/PF-ROUTING-02B0/contract.md
- docs/engineering/plans/PF-ROUTING-02B0/events.json
- docs/engineering/plans/PF-ROUTING-02B0/expected.json
- docs/engineering/review/审查-PF-ROUTING-02B0-FIX-2026-12-04.md
- src/core/delivery.ts
- docs/engineering/review/审查-PF-ROUTING-02C-IMPL-2026-12-04.md
- docs/engineering/review/审查-PF-ROUTING-02B3-2026-12-04.md
- docs/engineering/review/审查-PF-OBS-01B1-2026-12-04.md
- docs/engineering/review/审查-PF-OBS-01B1-FIX-2026-12-04.md

## Goals and non-goals

### Goal

把已接收的 job 事实和独立确认的反馈映射到纯评分器，接入真实 PF 选人入口的影子模式与可回退选项。

### Non-goals

- 不改冻结公式、全局 models.json 或运行中工单的冻结链；审计池默认策略不切换。

## Work items

### M1. 先红后绿覆盖原生 job/attempt/版本与反馈的映射。受评方不可自签；归因绑定独立裁决、交付/审计版本、根因、证据，追加更正可回放。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M1.md`

### M2. 旧记录缺字段维持 unknown；缺回执、超时、quota、auth 处理与 02B/02C0 对照；无权限反馈写入被拒绝，读预览不写台账。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M2.md`

### M3. 同一输入对照旧选人与影子 explain；真实 CLI dry-run 与本地假执行器核对种子、profile、概率、顺序、实际替补。显式 primary 的冻结链不被改写。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M3.md`

### M4. 在隔离配置验证 opt-in builder 生效、审计池维持旧策略、切回后旧顺序恢复，事件保留；全量金本重跑，默认路径无行为漂移。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M4.md`

### M5. 定向及 npm run check 通过；有文档变化运行 npm run docs:check。提交固定 SHA、原始命令/退出码、失败与成功日志、契约 blob、白名单差异。lead 于 D2 对启动 setup 复验 check-return 为 0 errors，warnings 单列。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M5.md`

### M6. 02C-IMPL 审计决定落地：多条已核实裁决无 supersedes 时取可证时间最新者，不求和；并列或不可证记 conflict/unknown 并出具名诊断。ACCEPTED +4 仅在 hasValidDelivery 为真时计。未知 outcome 与非法 recordedAt 走词表/日期校验或具名未知诊断，不得静默归零。asOf/knownAt 缺省口径写入 policy/注释。补定向夹具。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN/M6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | 先红后绿覆盖原生 job/attempt/版本与反馈的映射。受评方不可自签；归因绑定独立裁决、交付/审计版本、根因、证据，追加更正可回放。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN/M1.md |
| M2 | 旧记录缺字段维持 unknown；缺回执、超时、quota、auth 处理与 02B/02C0 对照；无权限反馈写入被拒绝，读预览不写台账。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN/M2.md |
| M3 | 同一输入对照旧选人与影子 explain；真实 CLI dry-run 与本地假执行器核对种子、profile、概率、顺序、实际替补。显式 primary 的冻结链不被改写。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN/M3.md |
| M4 | 在隔离配置验证 opt-in builder 生效、审计池维持旧策略、切回后旧顺序恢复，事件保留；全量金本重跑，默认路径无行为漂移。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN/M4.md |
| M5 | 定向及 npm run check 通过；有文档变化运行 npm run docs:check。提交固定 SHA、原始命令/退出码、失败与成功日志、契约 blob、白名单差异。lead 于 D2 对启动 setup 复验 check-return 为 0 errors，warnings 单列。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN/M5.md |
| M6 | 02C-IMPL 审计决定落地：多条已核实裁决无 supersedes 时取可证时间最新者，不求和；并列或不可证记 conflict/unknown 并出具名诊断。ACCEPTED +4 仅在 hasValidDelivery 为真时计。未知 outcome 与非法 recordedAt 走词表/日期校验或具名未知诊断，不得静默归零。asOf/knownAt 缺省口径写入 policy/注释。补定向夹具。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN/M6.md |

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

- Needs update: `docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN.md`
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

- [ ] 依赖：PF-ROUTING-02C-IMPL、PF-ROUTING-02B3。使用冻结输入及独立临时实例。
- [ ] lead 从含所列已接收依赖的精确提交建独立树，将本包 repo.head 更新为该基线并再生成任务书，连同本计划提交 setup。以启动时的 HEAD 解析 delivery.base，留完整 setup SHA。D1 为实现及测试，D2 只含证据、回执和可选 GEN。
- [ ] 实施和审计分别使用 builder-strong 与 auditor-strong。审计首选 cc-qwen4-max-ro，替补 grok-47-ro；实际模型和会话必须与所有施工 attempt 不同。
- [ ] 隔离本地开发、自测与独审无需新增负责人授权；正式 gate、超出已授权宿主范围的安装/改动与真实环境须另批。
- [ ] 禁止访问 8787/8812、云端、生产、供应商或真实凭据；测试使用临时授权根、临时 FLOW_HOME 与假执行器；不 push，不修改操作者配置、真实台账或冻结契约。
- [ ] 公共注册文件及同步测试/文档写入前由 lead 授予唯一写者，空闲先到先用。前一包裁决合并后才换手，下一个包在新 SHA 重跑双入口烟测；细则见 56 号计划。
- [ ] 回滚点：关闭项目/角色 opt-in；保留历史归因和策略版本，恢复旧选择器。
- [ ] 问题只记「需要决定」的 needs/blocking/question/options/recommendation/consequence，由 lead 原样上升。
- [ ] 依赖前置：B3 与 B1（含 FIX）均已接受并合入；本树从含二者的最新 main 建。src/cli.ts 自 setup 起至裁决合并为唯一写者；本包不得改 plugin/mcp-server.mjs（MCP 入口不在本包）。
- [ ] 本包只做影子/opt-in 与归因，默认选人路径行为零漂移；真实审计池权重切换需负责人另行授权，不得在本包生效。
- [ ] 公共注册文件改动后，交付前在本树重跑双入口/命令清单烟测，并在回执列出注册 diff。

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

- Effective minutes: 50
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 归因、explain 与影子选人实现，含 02C-IMPL 审计决定落地、双入口烟测与全量回归。
- Primary: cc-qwen38-flash
- Fallback identities: grok-build-fast, codex-sol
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
