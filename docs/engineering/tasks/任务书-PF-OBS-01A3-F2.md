---
title: Task book · PF-OBS-01A3-F2
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 2b30544
risk: L2
---

# Task book · PF-OBS-01A3-F2 PF 观测台 A3-F2 · freshness unknown 形状与冻结消费者对齐

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a3-followup
- HEAD: 2b30544
- Read-only: no
- Allowed paths: src/core/project-status.ts, src/commands/project-status.ts, tests/project-status-core.test.ts, tests/project-status.test.ts, tests/fixtures/project-status/**, tests/observatory-detail.test.ts, tests/mcp-server.test.ts, plugin/observatory-detail.mjs, docs/DESIGN.md, docs/engineering/evidence/PF-OBS-01A3-F2/**, docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md, docs/engineering/tasks/交付-PF-OBS-01A3-F2.md, docs/engineering/experience/**
- Forbidden paths: plugin/mcp-server.mjs, skills/**, src/cli.ts, src/core/doc-system.ts, src/core/task-package.ts, src/core/models.ts, src/core/run.ts, src/core/dispatch.ts, src/core/gate.ts, models.json, models.example.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/evidence/PF-OBS-01A3/**, docs/engineering/evidence/PF-OBS-01A3-FIX/**, docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, tests/fixtures/scorecard/**
- Risk: L2

### Required reading

- docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md (F2 与需要 lead 决定)
- docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/F2.md (全部)
- docs/engineering/evidence/PF-OBS-01A3-FOLLOWUP/raw/f2-freshness-shape.patch (全部)
- src/core/project-status.ts (freshness Fact 构造)
- plugin/observatory-detail.mjs (index-hit document view freshness 映射)
- tests/observatory-detail.test.ts (D6)
- docs/DESIGN.md (§5.20.1)

## Goals and non-goals

### Goal

闭合 PF-OBS-01A3-FOLLOWUP 未交付的 F2：无法判定的 freshness Fact 使用 state=unknown/value=null；同步更新 observatory detail 适配器与 D6 测试，使冻结消费者与新形状一致；不改变可判定 freshness 的行为。

### Non-goals

- 不扩展 evidence 递归、不改 latest 算法、不改容量诊断、不新增命令或 MCP 工具、不改 scorecard、不跑正式 gate。

## Work items

### F1. 核心形状：freshness 无法判定时 Fact 必须 state=unknown 且 value=null，reason 保留；current/expired 必须保持 state=known 与实际三态字符串，不得降级；其他 Fact 形状不变。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-F2/F1.md`

### F2. 适配器对齐：plugin/observatory-detail.mjs 的 index-hit document 视图只在 state=known 时返回 value，否则返回字符串 unknown；tests/observatory-detail.test.ts D6 同时断言 core 的 state=unknown/value=null 与 detail 视图的 unknown，不得出现 null 或空值。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-F2/F2.md`

### F3. 既有行为不回退：F1 latest 只按可证日期、F3 evidence 递归一层（当前树 406 条 id 全唯一）、F4 两个容量诊断与保守 unknown、A3-FIX quotepath 解析均保持；golden 重新生成且只反映 F2 形状。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-F2/F3.md`

### F4. 质量门：npm run typecheck exit 0；npm run check 0 failed 且 pass>=899；npm run docs:check exit 0；定向测试覆盖 F1/F2 并先红后绿；check-return 以本包 setup 为 base exit 0/errors=0。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-F2/F4.md`

### F5. 交付边界：D1 仅产品/测试/设计；D2 仅证据/回执/GEN 与 A3-FOLLOWUP 回执状态更正；全部在 allowed；不 push、不跑正式 gate、不改历史证据与台账。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-F2/F5.md`

### F6. 簿记：把 docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md 的 status 改为 DONE_WITH_UNVERIFIED、verified_against 改为 4fc4060，并在 F2 决定段注明由 PF-OBS-01A3-F2 闭合；新回执 status=DONE_WITH_UNVERIFIED、verified_against 指向 D1。

- Evidence: `docs/engineering/evidence/PF-OBS-01A3-F2/F6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | 核心形状：freshness 无法判定时 Fact 必须 state=unknown 且 value=null，reason 保留；current/expired 必须保持 state=known 与实际三态字符串，不得降级；其他 Fact 形状不变。 | docs/engineering/evidence/PF-OBS-01A3-F2/F1.md |
| F2 | 适配器对齐：plugin/observatory-detail.mjs 的 index-hit document 视图只在 state=known 时返回 value，否则返回字符串 unknown；tests/observatory-detail.test.ts D6 同时断言 core 的 state=unknown/value=null 与 detail 视图的 unknown，不得出现 null 或空值。 | docs/engineering/evidence/PF-OBS-01A3-F2/F2.md |
| F3 | 既有行为不回退：F1 latest 只按可证日期、F3 evidence 递归一层（当前树 406 条 id 全唯一）、F4 两个容量诊断与保守 unknown、A3-FIX quotepath 解析均保持；golden 重新生成且只反映 F2 形状。 | docs/engineering/evidence/PF-OBS-01A3-F2/F3.md |
| F4 | 质量门：npm run typecheck exit 0；npm run check 0 failed 且 pass>=899；npm run docs:check exit 0；定向测试覆盖 F1/F2 并先红后绿；check-return 以本包 setup 为 base exit 0/errors=0。 | docs/engineering/evidence/PF-OBS-01A3-F2/F4.md |
| F5 | 交付边界：D1 仅产品/测试/设计；D2 仅证据/回执/GEN 与 A3-FOLLOWUP 回执状态更正；全部在 allowed；不 push、不跑正式 gate、不改历史证据与台账。 | docs/engineering/evidence/PF-OBS-01A3-F2/F5.md |
| F6 | 簿记：把 docs/engineering/tasks/交付-PF-OBS-01A3-FOLLOWUP.md 的 status 改为 DONE_WITH_UNVERIFIED、verified_against 改为 4fc4060，并在 F2 决定段注明由 PF-OBS-01A3-F2 闭合；新回执 status=DONE_WITH_UNVERIFIED、verified_against 指向 D1。 | docs/engineering/evidence/PF-OBS-01A3-F2/F6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

承接 PF-OBS-01A3-FOLLOWUP 的 F2 边界阻塞；本包只补形状与消费者。

### L-002 (hit: project；unknown 与共享纯函数)

- Rule: 判据收敛到接受 unknown 的共享纯函数
- Why: freshness 由纯函数判定
- Evidence: docs/engineering/ledger/经验台账.md#L-002

## Document impact

- Needs update: `docs/DESIGN.md`
- Note: 把 §5.20.1 的 freshness 形状写成已交付口径：无法判定 => state=unknown/value=null；可判定 => state=known + 三态字符串。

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
- [ ] known 的 current/expired 不得变成 unknown；unknown 不得继续携带字符串值。
- [ ] observatory detail 只允许把已知值透出，unknown 统一字符串 unknown；不得返回 null。
- [ ] 不改 plugin/mcp-server.mjs、skills、任务包或历史 A3 证据。
- [ ] 测试仍只读、用隔离夹具；不碰 8787/8812、dev 栈、真实凭据。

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

- Effective minutes: 25
- Extension minutes: 10
- Source: package
- Confidence: high
- Basis: 一个形状改动 + 一个适配器映射 + D6/golden 对齐 + 全量回归。
- Primary: cc-qwen38-flash
- Fallback identities: grok-build-fast, codebuddy-hy4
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A3-F2.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
