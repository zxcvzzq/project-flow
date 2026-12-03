---
title: Task book · PF-OBS-01B1-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 0a4a6e79297d6d334a5ffb69abc7ec65817a9487
risk: L2
---

# Task book · PF-OBS-01B1-FIX scorecard.v1 三项 P2 缺陷窄修

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-b1
- HEAD: 0a4a6e79297d6d334a5ffb69abc7ec65817a9487
- Read-only: no
- Allowed paths: src/core/scorecard.ts, src/commands/scorecard.ts, tests/scorecard-entries.test.ts, docs/engineering/tasks/交付-PF-OBS-01B1-FIX.md, docs/engineering/evidence/PF-OBS-01B1-FIX/**, docs/engineering/experience/GEN-PF-OBS-01B1-FIX.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, tests/fixtures/scorecard/**, dsh-plugin/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-OBS-01B1-AUD.md
- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- docs/engineering/plans/PF-OBS-02S-scorecard-v1.md
- tests/fixtures/scorecard/events.json
- tests/fixtures/scorecard/expected.json

## Goals and non-goals

### Goal

修复独立审计确认的 F1 多项目快照序、F2 偏移 config 时间归一、F3 非规范 cost kind 三项 P2，并补回归测试。

### Non-goals

- 不改 scorecard 语义与冻结金本数值；不拓展 F4/F5/F6 的契约释义；不改 MCP 注册。

## Work items

### F1. 多项目分页快照序一致：cursor 绑定快照与信封 snapshotId 都按 projectId 序；审计反例（根 id 序 a,b 与 projectId 序 proj-aaa(b),proj-zzz(a)，PAGE=1）第 2 页不再误判过期，单根行为不变。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX/F1.md`

### F2. 偏移 config 时间先 normalizeIsoTime 再进入 asOf/window；+08:00 材料下 envelope.asOf/window 为规范 Z，coverage 与卡/诊断一致，不再出现 tasksObserved=2 而 denominator=1。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX/F2.md`

### F3. cost.kind 先 trim；任何非 actual（含大小写/空白/越枚举）一律降级 unknown、amount=null、priceCredential=false 并出诊断；规范 estimated 仍出 estimated_cost_not_aggregated；实付永不混入估算。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX/F3.md`

### F4. 三条审计反例先红后绿：在父提交 0a4a6e7 上同一测试失败，D1 绿；定向 scorecard 测试与全量 npm run check 不低于 838 且 0 失败；docs:check 0。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX/F4.md`

### F5. D1 仅实现与测试，D2 仅证据/回执/GEN；diff ⊆ allowed；check-return 对启动 setup 0 errors；不 push、不跑正式 gate。

- Evidence: `docs/engineering/evidence/PF-OBS-01B1-FIX/F5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | 多项目分页快照序一致：cursor 绑定快照与信封 snapshotId 都按 projectId 序；审计反例（根 id 序 a,b 与 projectId 序 proj-aaa(b),proj-zzz(a)，PAGE=1）第 2 页不再误判过期，单根行为不变。 | docs/engineering/evidence/PF-OBS-01B1-FIX/F1.md |
| F2 | 偏移 config 时间先 normalizeIsoTime 再进入 asOf/window；+08:00 材料下 envelope.asOf/window 为规范 Z，coverage 与卡/诊断一致，不再出现 tasksObserved=2 而 denominator=1。 | docs/engineering/evidence/PF-OBS-01B1-FIX/F2.md |
| F3 | cost.kind 先 trim；任何非 actual（含大小写/空白/越枚举）一律降级 unknown、amount=null、priceCredential=false 并出诊断；规范 estimated 仍出 estimated_cost_not_aggregated；实付永不混入估算。 | docs/engineering/evidence/PF-OBS-01B1-FIX/F3.md |
| F4 | 三条审计反例先红后绿：在父提交 0a4a6e7 上同一测试失败，D1 绿；定向 scorecard 测试与全量 npm run check 不低于 838 且 0 失败；docs:check 0。 | docs/engineering/evidence/PF-OBS-01B1-FIX/F4.md |
| F5 | D1 仅实现与测试，D2 仅证据/回执/GEN；diff ⊆ allowed；check-return 对启动 setup 0 errors；不 push、不跑正式 gate。 | docs/engineering/evidence/PF-OBS-01B1-FIX/F5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按 builder/测试 三源检索。

No candidates injected.

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01B1-FIX.md`
- Note: 回执列出三项缺陷、红绿证据、边界与残余。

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

- [ ] 依赖 PF-OBS-01B1（D2 0a4a6e7）。D1 实现+回归测试，D2 证据/回执；必须真实先红后绿并 stage/commit 两提交。
- [ ] 审计已认定 F1/F2/F3 为 P2；不得以改冻结金本或放宽断言代替修复。
- [ ] 禁止访问 8787/8812、云端、生产、真实供应商；不 push，不改真实台账。
- [ ] 问题只记「需要决定」的 needs/blocking/question/options/recommendation/consequence。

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

- Effective minutes: 35
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 三项 P2 修复 + 审计反例回归 + 质量门。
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01B1-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
