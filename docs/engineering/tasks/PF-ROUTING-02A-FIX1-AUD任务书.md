---
title: Task book · PF-ROUTING-02A-FIX1-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: b7e78bd
risk: L1
---

# Task book · PF-ROUTING-02A-FIX1-AUD Independently audit PF-ROUTING-02A FIX1 delivery

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L1
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: b7e78bd
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1-AUD.md
- Forbidden paths: src/**, tests/**, docs/kit/**, dsh-plugin/**, models.json, .flow.json, docs/engineering/tasks/PF-ROUTING-02A-FIX1.task.json, docs/engineering/tasks/PF-ROUTING-02A-FIX1任务书.md, docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md
- Risk: L1

### Required reading

- docs/engineering/plans/PF-ROUTING-02.md (三、02A 的交付契约)
- docs/engineering/tasks/PF-ROUTING-02A-FIX1.task.json
- docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1.md
- src/core/delivery.ts
- src/commands/run.ts
- tests/delivery.test.ts
- tests/run.test.ts

## Goals and non-goals

### Goal

Read-only independent audit of PF-ROUTING-02A FIX1 at b7e78bd: verify the delivery chain, the delivered/ok semantics, the requireCommit validator including the non-ASCII -z fix, the A6 negative cases and the check-return result. Rerun the decisive commands yourself; do not trust builder logs. Return ACCEPTED / CHANGES_REQUESTED / BLOCKED with evidence.

### Non-goals

- Do not implement or repair 02A/FIX1.
- Do not modify source, tests, task packages, builder receipts, models.json or .flow.json.
- Do not push or run the formal gate.
- Do not accept the builder receipt or builder logs as independent evidence.

## Work items

### A1. 核对交付链：b7e78bd 是 ec2b21a 的后代；ec2b21a..b7e78bd 的变更路径全部在 FIX1 allowed_paths 内（含中文回执）；回执 blob 与提交一致；未 push；5cf7d7d 是代码交付提交、b7e78bd 只加回执。

- Evidence: TODO

### A2. 独立复跑 npm run typecheck、npm run check、npm run docs:check，记录命令、退出码与关键输出；必须达到 642/642；不得只引用 builder 日志。

- Evidence: TODO

### A3. 独立验证 delivered/ok 分离与失败语义：exit 0+有效回执为 delivered；空/旧/错任务/错路径/符号链接回执拒绝；非零进程保留真实 exitCode；requireCommit 缺提交/额外路径/blob 不一致失败；check-return warning-only 通过、内容错误失败、基础设施失败 exitCode 2；quota 后备 attempt 不泄漏 delivered。

- Evidence: TODO

### A4. 独立验证 requireCommit 的 git 路径校验：非 ASCII 回执名不再被八进制转义误判；额外路径、禁止路径、非后代提交分别失败；用当前代码直接调用 verifyDeliveryCommit 验证 b7e78bd 返回 ok=true。

- Evidence: TODO

### A5. 独立复跑 check-return --task PF-ROUTING-02A-FIX1.task.json --receipt 交付-PF-ROUTING-02A-FIX1.md --base ec2b21a，记录 exitCode/errors/warnings 并解释 CR-12 warning；确认 dry-run 不启动进程、不写 ledger，brief 与 preview 的 estimate/delivery 一致。

- Evidence: TODO

### A6. 检查是否有绕过：renderDelivery 不再硬编码禁提交；没有把 exit 0 直接当 ok；逐 attempt 重置；文档 README/docs/DESIGN/两个 skill 同步；发现项给 ID、P0–P2、file:line、事实、影响、建议；结论只能是 ACCEPTED / CHANGES_REQUESTED / BLOCKED。

- Evidence: TODO

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| A1 | 核对交付链：b7e78bd 是 ec2b21a 的后代；ec2b21a..b7e78bd 的变更路径全部在 FIX1 allowed_paths 内（含中文回执）；回执 blob 与提交一致；未 push；5cf7d7d 是代码交付提交、b7e78bd 只加回执。 | TODO |
| A2 | 独立复跑 npm run typecheck、npm run check、npm run docs:check，记录命令、退出码与关键输出；必须达到 642/642；不得只引用 builder 日志。 | TODO |
| A3 | 独立验证 delivered/ok 分离与失败语义：exit 0+有效回执为 delivered；空/旧/错任务/错路径/符号链接回执拒绝；非零进程保留真实 exitCode；requireCommit 缺提交/额外路径/blob 不一致失败；check-return warning-only 通过、内容错误失败、基础设施失败 exitCode 2；quota 后备 attempt 不泄漏 delivered。 | TODO |
| A4 | 独立验证 requireCommit 的 git 路径校验：非 ASCII 回执名不再被八进制转义误判；额外路径、禁止路径、非后代提交分别失败；用当前代码直接调用 verifyDeliveryCommit 验证 b7e78bd 返回 ok=true。 | TODO |
| A5 | 独立复跑 check-return --task PF-ROUTING-02A-FIX1.task.json --receipt 交付-PF-ROUTING-02A-FIX1.md --base ec2b21a，记录 exitCode/errors/warnings 并解释 CR-12 warning；确认 dry-run 不启动进程、不写 ledger，brief 与 preview 的 estimate/delivery 一致。 | TODO |
| A6 | 检查是否有绕过：renderDelivery 不再硬编码禁提交；没有把 exit 0 直接当 ok；逐 attempt 重置；文档 README/docs/DESIGN/两个 skill 同步；发现项给 ID、P0–P2、file:line、事实、影响、建议；结论只能是 ACCEPTED / CHANGES_REQUESTED / BLOCKED。 | TODO |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

Apply auditor playbook: rerun decisive commands, treat builder logs as untrusted, preserve failures and negative results.

No candidates injected.

## Document impact

- Note: Audit does not change product docs; report doc drift as a finding.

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

- [ ] Read-only: write only the audit receipt; do not edit source, tests, task packages, builder receipts, models.json or .flow.json.
- [ ] Do not accept builder logs as independent evidence; rerun the decisive commands yourself.
- [ ] Do not commit or push; the lead commits the audit receipt after review.
- [ ] The audit base is the setup commit that contains this task package; delivery.base=HEAD resolves to it.

## Output schema

- Table columns: criterion | result | evidence
- Fixed sections: 判据复核, 验证证据, 变更文件, 未验证, 需要决定, 经验系统交付检查, 自决记录
- Word limit: 1800

## Verification plan

- Static checks: run the existing repository commands (TODO)
- Unit/integration: give a command and exit code per criterion (TODO)
- Negative cases: invalid input must exit 2 without a stack trace (TODO)
- Unverified: list uncovered environments and scenarios (TODO)

## 派单预算

- Effective minutes: 10
- Extension minutes: 5
- Source: package
- Confidence: medium
- Basis: Six criteria: delivery chain, full check, delivery/commit negative cases, non-ASCII -z validation, check-return, bypass review.
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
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

- Receipt: docs/engineering/tasks/交付-PF-ROUTING-02A-FIX1-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
