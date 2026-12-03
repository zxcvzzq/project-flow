---
title: Task book · PF-OBS-01A4-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 032f100
risk: L2
---

# Task book · PF-OBS-01A4-FIX 关闭详情适配器策略旁路 · 窄修

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a4
- HEAD: 032f100
- Read-only: no
- Allowed paths: plugin/observatory-detail.mjs, tests/observatory-detail.test.ts, docs/engineering/tasks/交付-PF-OBS-01A4-FIX.md, docs/engineering/evidence/PF-OBS-01A4-FIX/**, docs/engineering/experience/GEN-PF-OBS-01A4-FIX.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, src/**, tests/mcp-server.test.ts, skills/**, AGENTS.md, plugin/README.md
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-OBS-01A4-AUD.md
- docs/engineering/review/审查-PF-OBS-01A4-2026-12-04.md
- plugin/observatory-detail.mjs
- tests/observatory-detail.test.ts

## Goals and non-goals

### Goal

修复 PF-OBS-01A4 审计 F-01 P1：out-of-index 回退/历史定位分支未过 policyGate，导致 evidence/敏感名正文可被返回；补三条探针回归并更正 F-02/F-03/F-04 引用瑕疵。

### Non-goals

- 不改宿主、不改 M4 BLOCKED 结论、不扩功能、不动其他文档/工具计数。

## Work items

### F1. out-of-index 回退/历史定位分支在返回正文前复跑主路径 policyGate；证据正文（当前/历史）与敏感名历史正文均被拒，普通文档仍可正常读取。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX/F1.md`

### F2. 三条审计探针收编为回归测试：evidence 当前正文、evidence 历史正文、敏感名历史正文各 exit 1/拒绝码正确；先红后绿，红跑日志与绿跑日志均留。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX/F2.md`

### F3. 更正 F-02（155,036→151,671 bytes 引用）、F-03（DETAIL.md 措辞）、F-04（D1 枚举列全四个白名单文件）；不得改写冻结判据或审计结论。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX/F3.md`

### F4. 定向测试、npm run check（≥722，目标 726）与 docs:check 通过；D1 仅插件+测试，D2 仅证据/回执/GEN；check-return 对 setup 为 0 errors，warnings 单列。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX/F4.md`

### F5. 边界与回滚：无宿主改动、无 M4 验收宣称、无其他文件变更；列出修复前/后行为对照与残余未验证。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX/F5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | out-of-index 回退/历史定位分支在返回正文前复跑主路径 policyGate；证据正文（当前/历史）与敏感名历史正文均被拒，普通文档仍可正常读取。 | docs/engineering/evidence/PF-OBS-01A4-FIX/F1.md |
| F2 | 三条审计探针收编为回归测试：evidence 当前正文、evidence 历史正文、敏感名历史正文各 exit 1/拒绝码正确；先红后绿，红跑日志与绿跑日志均留。 | docs/engineering/evidence/PF-OBS-01A4-FIX/F2.md |
| F3 | 更正 F-02（155,036→151,671 bytes 引用）、F-03（DETAIL.md 措辞）、F-04（D1 枚举列全四个白名单文件）；不得改写冻结判据或审计结论。 | docs/engineering/evidence/PF-OBS-01A4-FIX/F3.md |
| F4 | 定向测试、npm run check（≥722，目标 726）与 docs:check 通过；D1 仅插件+测试，D2 仅证据/回执/GEN；check-return 对 setup 为 0 errors，warnings 单列。 | docs/engineering/evidence/PF-OBS-01A4-FIX/F4.md |
| F5 | 边界与回滚：无宿主改动、无 M4 验收宣称、无其他文件变更；列出修复前/后行为对照与残余未验证。 | docs/engineering/evidence/PF-OBS-01A4-FIX/F5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按 builder/修复三源检索；见候选及排除记录。

No candidates injected.

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01A4-FIX.md`
- Note: 窄修回执。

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

- [ ] 依赖 PF-OBS-01A4；只窄修 F-01 与引用瑕疵，不扩功能。
- [ ] lead 从 D2 032f100 建 obs-a4-fix，重新生成 brief 后提交 setup；D1 为实现+测试，D2 只含证据/回执/GEN。
- [ ] builder 使用 claude/cc-qwen38-flash；审计沿用 auditor-strong，实际模型不得与 builder 相同。
- [ ] 禁止访问 8787/8812、云端、生产、真实凭据；不启动/不改 DSH 宿主；不 push。
- [ ] 回滚点：撤回插件改动，保留原 D2。
- [ ] 问题只记「需要决定」的 needs/blocking/question/options/recommendation/consequence，由 lead 原样上升。

## Output schema

- Table columns: 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现, 独立反例, 发现分级与建议
- Word limit: TODO

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 25
- Extension minutes: 10
- Source: package
- Confidence: medium
- Basis: 单点策略门+三条回归+引用更正。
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A4-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
