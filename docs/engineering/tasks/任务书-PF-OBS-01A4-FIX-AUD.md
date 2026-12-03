---
title: Task book · PF-OBS-01A4-FIX-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 8059376cbe57aae89c01729a0de3cf14645eb87e
risk: L2
---

# Task book · PF-OBS-01A4-FIX-AUD 独立复验详情适配器策略门修复

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a4-fix-aud
- HEAD: 8059376cbe57aae89c01729a0de3cf14645eb87e
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/**, docs/engineering/tasks/交付-PF-OBS-01A4-FIX-AUD.md, docs/engineering/experience/GEN-PF-OBS-01A4-FIX-AUD.md
- Forbidden paths: plugin/**, tests/**, skills/**, README.md, docs/DESIGN.md, AGENTS.md, docs/engineering/plans/**, docs/engineering/tasks/*.task.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/ledger/**, gate.json, models.json, .flow.json
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-OBS-01A4-FIX.md
- docs/engineering/tasks/交付-PF-OBS-01A4-AUD.md
- docs/engineering/review/审查-PF-OBS-01A4-2026-12-04.md
- docs/engineering/evidence/PF-OBS-01A4-FIX/F3.md

## Goals and non-goals

### Goal

独立复验 PF-OBS-01A4-FIX：out-of-index 历史定位分支策略门、三条探针回归、原 032f100 红→D2 绿、F-02/F-03/F-04 更正记录与交付边界。

### Non-goals

- 不改产品/测试/文档/任务包；不复用 builder 探针作为唯一证据；不执行正式 gate；不访问 8787/8812/云端/真实凭据。

## Work items

### B1. 自建探针复现 F-01 三旁路：evidence 当前正文、evidence 历史正文、敏感名历史正文均 exit 1（evidence_metadata_only×2、sensitive_path）、响应不含正文；准入 tasks 文档历史版仍 exit 0 source=git。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B1.md`

### B2. 旧 032f100 插件红（三旁路 leaked=true/exit 0），D2 8059376 绿；FX1–FX4 真实先红后绿，红/绿日志可复跑；定向 14/14。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B2.md`

### B3. F-02 151,671 bytes 与 sha 独立复算、F-03 宿主措辞更正、F-04 D1 九文件枚举澄清；核对 FIX 回执/F3 无错误数字或越界宣称。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B3.md`

### B4. D1 仅 plugin+tests，D2 仅证据/回执/GEN；npm run check ≥726、docs:check、check-return 对 setup 0 errors；无宿主/无 M4 验收宣称、无其他越界。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B4.md`

### B5. 残余风险与裁决建议：M4 维持 BLOCKED；原 A4 D2 引用未改写而以 F3 更正记录承载是否足够；P0–P3 分级。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| B1 | 自建探针复现 F-01 三旁路：evidence 当前正文、evidence 历史正文、敏感名历史正文均 exit 1（evidence_metadata_only×2、sensitive_path）、响应不含正文；准入 tasks 文档历史版仍 exit 0 source=git。 | docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B1.md |
| B2 | 旧 032f100 插件红（三旁路 leaked=true/exit 0），D2 8059376 绿；FX1–FX4 真实先红后绿，红/绿日志可复跑；定向 14/14。 | docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B2.md |
| B3 | F-02 151,671 bytes 与 sha 独立复算、F-03 宿主措辞更正、F-04 D1 九文件枚举澄清；核对 FIX 回执/F3 无错误数字或越界宣称。 | docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B3.md |
| B4 | D1 仅 plugin+tests，D2 仅证据/回执/GEN；npm run check ≥726、docs:check、check-return 对 setup 0 errors；无宿主/无 M4 验收宣称、无其他越界。 | docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B4.md |
| B5 | 残余风险与裁决建议：M4 维持 BLOCKED；原 A4 D2 引用未改写而以 F3 更正记录承载是否足够；P0–P3 分级。 | docs/engineering/evidence/PF-OBS-01A4-FIX-AUD/B5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按 auditor 三源检索；见候选及排除记录。

No candidates injected.

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01A4-FIX-AUD.md`
- Note: 审计回执。

## Role card (/Applications/My_everything/dsh/多Agent动态并行工程启动包/08-角色卡/auditor.md)

---
title: 角色卡 · 审计员
doc_type: role_card
status: ACTIVE
owner: 启动包维护者
last_verified: 2026-10-25
verified_against: 6840c51
risk: L1
---

# 审计员（auditor）

## 适用任务
- 只读评估代码/流程/证据，产出风险与缺陷清单；不改业务代码。
- 需要独立判断、不参与被审对象的实现。

## 必读片段
- `../00-核心规范/工程质量与风险分级.md`：R1—R6、风险分级。
- `../07-基准/基准-软件工程质量标准-v1.0.md`：16 维权重、0—4 锚点、等级/封顶。
- `../07-基准/基准-软件工程审计清单-v1.0.md`：187 条检查项。
- 任务包 `required_reading` 指定的项目文档。

## 允许 / 禁止
- 允许：读代码、跑只读命令、造低权限测试账号、写审计报告与证据。
- 禁止：改业务代码、改生产数据、把推断写成已确认结论。

## 判据
- 每条结论有证据；区分通过/风险/缺陷/未验证/不适用。
- 红线命中单独列，不因总分高而豁免。
- 抽样结果只代表样本，不冒充全量。

## 输出 schema
- 条目 ID | 适用性 | 结论 | 证据 | 严重度 | 限制/责任人。
- 先给结论摘要，再给逐条；建议与结论分列。

## 红线
- R1—R6 任一命中：暂停危险动作，继续安全取证，不伪装成“未发现”。

## 证据要求
- 命令、退出码、原始输出路径；截图需关联操作与预期。
- 证据标注代码版本（`verified_against` 或 HEAD）与时间。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 本包只读：证据只写 allowed；不得改插件/测试/文档/任务包。
- [ ] 必须自建探针，builder 的 probe-f01.mjs 只作对照，不得作为唯一证据。
- [ ] delivery.base 写 HEAD；审计 setup 在 base 内。
- [ ] 禁止 8787/8812、云端、生产、真实凭据；不启动/不改 DSH 宿主；不 push、不跑正式 gate。
- [ ] 审计模型与 builder 不同：cc-qwen4-max-ro，fallback grok-47-ro。
- [ ] 结论只写建议，裁决权在 lead。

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
- Basis: 三探针+红绿复跑+引用复算。
- Primary: cc-qwen4-max-ro
- Fallback identities: grok-47-ro
- Agent / model / effort: claude-ro / qwen4-max / high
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A4-FIX-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
