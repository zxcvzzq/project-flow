---
title: Task book · PF-ROUTING-02C-JOIN-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 9954445
risk: L2
---

# Task book · PF-ROUTING-02C-JOIN-FIX PF-ROUTING-02C-JOIN-FIX · 归因尝试存在性与跨别名冲突消解

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-routing-02c-join-fix
- HEAD: 9954445
- Read-only: no
- Allowed paths: src/commands/model-feedback.ts, src/core/routing-attribution.ts, tests/routing-shadow.test.ts, tests/routing-attribution-fix.test.ts, docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/**, docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-FIX.md, docs/engineering/experience/**
- Forbidden paths: src/core/routing-policy-v1.ts, src/commands/run.ts, src/cli.ts, src/core/model-routing.ts, plugin/mcp-server.mjs, models.json, models.example.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/evidence/PF-ROUTING-02C-JOIN/**, docs/engineering/evidence/PF-ROUTING-02C-JOIN-AUD/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, tests/fixtures/scorecard/**
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-AUD.md (F-JOIN-AUD-01/02 与 CE-3/CE-8)
- docs/engineering/evidence/PF-ROUTING-02C-JOIN-AUD/M1.md (悬空 attempt)
- docs/engineering/evidence/PF-ROUTING-02C-JOIN-AUD/M6.md (跨别名同身份)
- src/commands/model-feedback.ts (recordModelAttribution)
- src/core/routing-attribution.ts (resolveSampleVerdicts 与行分组)
- src/core/routing-policy-v1.ts (样本合并键（只读，不得改）)

## Goals and non-goals

### Goal

按独立审计 F-JOIN-AUD-01/02 修复归因边界：写侧拒绝台账不存在的 attempt；映射层显式 attempt 缺失记 orphan 而不回退计分；冲突消解移到身份三元组粒度，跨别名同身份不得求和。

### Non-goals

- 不改冻结评分器、不改默认选择行为、不启用 v1、不扩展 CLI/MCP 接口、不处理真实 DSH 事件。

## Work items

### F1. 写侧尝试存在性：recordModelAttribution 对显式 attempt 必须校验 (runId, attempt) 存在于 dispatch 台账；不存在则 exit 2、具名 unknown_attempt、零写入，不得回退到最新 attempt。审计 CE-3 的 attempt=99 必须从 exit 0 计 +4 变为 exit 2 零写。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F1.md`

### F2. 映射层显式缺失：fact.attempt 有值但台账无对应 attempt 时，必须记 orphan_feedback_attempt 诊断并跳过；不得回退绑定最新 attempt、不得参与计分。未带 attempt 的 legacy 记录仍可回退最新 attempt。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F2.md`

### F3. 跨别名冲突消解：同一任务、同角色/profile、同身份三元组（agent/modelName/effort）跨多个 alias 的裁决必须在三元组粒度做最新可证胜，不得按 alias 行分别消解后求和。审计 CE-8（dup1 accepted t−2h / dup2 changesRequested t−1h）必须得 Q=−4 的最新胜结果 [1,-4,0,-3,-3]，diagnostics 不含 conflict，也不得求和为 0。同 alias 并列/不可证仍 conflict/unknown 具名。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F3.md`

### F4. P3 口径：非 lead 的 confirmed 在映射层出具名诊断且不计分；revoke 后旧 accepted 不复活、混合 supersedes 组走冻结 replay 的现状写入注释/夹具，不改变行为；weighted shadow 基分继承旧选择序属预期并在证据中披露。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F4.md`

### F5. 质量门：定向回归覆盖 F1–F3 并先红后绿；npm run typecheck exit 0；npm run check 0 failed 且 pass≥904；npm run docs:check exit 0；金本 29 查询/39 行仍 0 失配；默认 --policy=off 与无 policy 时零漂移；check-return 以本包 setup 为 base exit 0/errors=0。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F5.md`

### F6. 交付边界：D1 仅实现与测试；D2 仅证据/回执/GEN；全部在 allowed；冻结评分器与 run/cli 零改动；不 push、不跑正式 gate、不改历史证据与台账。

- Evidence: `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | 写侧尝试存在性：recordModelAttribution 对显式 attempt 必须校验 (runId, attempt) 存在于 dispatch 台账；不存在则 exit 2、具名 unknown_attempt、零写入，不得回退到最新 attempt。审计 CE-3 的 attempt=99 必须从 exit 0 计 +4 变为 exit 2 零写。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F1.md |
| F2 | 映射层显式缺失：fact.attempt 有值但台账无对应 attempt 时，必须记 orphan_feedback_attempt 诊断并跳过；不得回退绑定最新 attempt、不得参与计分。未带 attempt 的 legacy 记录仍可回退最新 attempt。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F2.md |
| F3 | 跨别名冲突消解：同一任务、同角色/profile、同身份三元组（agent/modelName/effort）跨多个 alias 的裁决必须在三元组粒度做最新可证胜，不得按 alias 行分别消解后求和。审计 CE-8（dup1 accepted t−2h / dup2 changesRequested t−1h）必须得 Q=−4 的最新胜结果 [1,-4,0,-3,-3]，diagnostics 不含 conflict，也不得求和为 0。同 alias 并列/不可证仍 conflict/unknown 具名。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F3.md |
| F4 | P3 口径：非 lead 的 confirmed 在映射层出具名诊断且不计分；revoke 后旧 accepted 不复活、混合 supersedes 组走冻结 replay 的现状写入注释/夹具，不改变行为；weighted shadow 基分继承旧选择序属预期并在证据中披露。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F4.md |
| F5 | 质量门：定向回归覆盖 F1–F3 并先红后绿；npm run typecheck exit 0；npm run check 0 failed 且 pass≥904；npm run docs:check exit 0；金本 29 查询/39 行仍 0 失配；默认 --policy=off 与无 policy 时零漂移；check-return 以本包 setup 为 base exit 0/errors=0。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F5.md |
| F6 | 交付边界：D1 仅实现与测试；D2 仅证据/回执/GEN；全部在 allowed；冻结评分器与 run/cli 零改动；不 push、不跑正式 gate、不改历史证据与台账。 | docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

承接 02C-JOIN 独立审计的两处 P2 边界缺陷；冻结评分器不改。

### GEN-PF-ROUTING-02C-JOIN-AUD (hit: 边界层冲突消解粒度必须与下游合并键一致)

- Rule: 冲突消解与去重同粒度
- Why: 否则重复粗键绕过最新胜
- Evidence: docs/engineering/experience/GEN-PF-ROUTING-02C-JOIN-AUD.md

## Document impact

not declared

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

- [ ] 必须 stage/commit D1/D2；通用 playbook 的 no-commit 句不适用。
- [ ] src/core/routing-policy-v1.ts 必须零 diff；修复只在新边界层。
- [ ] 不得用求和替代最新胜；跨别名同三元组必须共享同一消解结果。
- [ ] 默认 --policy=off 与未传 policy 的行为、台账写入、输出键必须零漂移。
- [ ] 不碰 8787/8812、云端、真实凭据、真实台账。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结论, 逐条判据, 先红后绿, 未验证, 发现分级, 建议
- Word limit: 1500

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 35
- Extension minutes: 15
- Source: package
- Confidence: high
- Basis: 写侧存在性校验 + 映射回退修正 + 三元组粒度消解 + 定向夹具与全量回归。
- Primary: cc-qwen38-flash
- Fallback identities: grok-build-fast, codex-sol
- Agent / model / effort: claude / qwen3.8-flash / high
- Calls / tokens: unknown / unknown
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
