---
title: Task book · PF-OBS-01A3-FIX
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 637d7f18d7dc92e027f31b2a63d669ad214ec1f6
risk: L2
---

# Task book · PF-OBS-01A3-FIX PF 观测台 A3 修复 · core.quotepath 非 ASCII 脏/未跟踪漏判

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a3
- HEAD: 637d7f18d7dc92e027f31b2a63d669ad214ec1f6
- Read-only: no
- Allowed paths: src/commands/project-status.ts, tests/project-status.test.ts, tests/fixtures/project-status/**, docs/engineering/evidence/PF-OBS-01A3-FIX/**, docs/engineering/tasks/交付-PF-OBS-01A3-FIX.md, docs/engineering/experience/**
- Forbidden paths: src/core/project-status.ts, tests/project-status-core.test.ts, docs/engineering/evidence/PF-OBS-01A3/**, docs/engineering/evidence/PF-OBS-01A3-AUD/**, docs/engineering/tasks/PF-OBS-01A3.task.json, docs/engineering/tasks/PF-OBS-01A3-AUD.task.json, docs/engineering/tasks/PF-OBS-01A3-FIX.task.json, docs/DESIGN.md, plugin/**, models.json, models.example.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/tasks/PF-OBS-01A3.task.json (M1–M5 与允许路径)
- docs/engineering/tasks/交付-PF-OBS-01A3.md (全部自述与未验证项)
- docs/engineering/tasks/交付-PF-OBS-01A3-AUD.md (F1 复现、修法与 F2/F3/F5/F6/F7 边界)
- docs/engineering/review/审查-PF-OBS-01A3-2026-12-04.md (修复边界与复验要求)
- src/commands/project-status.ts (probeWorktreeDocFacts 与 status 解析)
- tests/project-status.test.ts (O5 M2 脏文件与 Git 夹具)

## Goals and non-goals

### Goal

窄修 PF-OBS-01A3 审计 P1：git status 路径解析必须正确处理 core.quotepath 八进制转义（非 ASCII 文件名），使 tracked-dirty 与 untracked 文档进入 unknown 而不是当前；补真实先红后绿回归。F2/F3/F5/F6/F7 不在本批范围。

### Non-goals

- 不修 F2 latest 口径、F3 freshness Fact 形状、F5/F6 cap 诊断、F7 evidence 递归。
- 不改 src/core/project-status.ts 的投影/判定逻辑。
- 不实现 A4/MCP/UI；不跑正式 gate；不 push；不访问网络或真实凭据。

## Work items

### F1. 非 ASCII 路径解析：用 git -c core.quotepath=off status --porcelain -z -uall（或等价 NUL 安全方式）解析 tracked-dirty 与 untracked；非 ASCII 文件名（至少 交付-*.md 形状）必须进入 unknown 并给出脏/未跟踪原因，不得判 current。

- Evidence: `F1.md + 测试输出`

### F2. rename/复杂状态不回归：porcelain -z 的 rename 双路径取目标路径；普通 ASCII 脏/未跟踪、稀疏/忽略、空状态行为保持；不得把状态码前缀当成路径。

- Evidence: `F2.md + 定向测试`

### F3. 真实先红后绿：修复前用新非 ASCII 回归用例复现 current 误判（退出非 0 或断言失败），修复后转绿；保留两段原始输出。

- Evidence: `F3.md + raw/`

### F4. 质量门：npm run typecheck exit 0；npm run check 0 failed 且 pass≥704；npm run docs:check exit 0；全量不下降。

- Evidence: `F4.md + raw/`

### F5. 交付边界：D1 仅产品/测试，D2 仅证据/回执；全部在 allowed；check-return 以本包 setup 为 base exit 0/errors=0；不 push、不跑正式 gate、不改历史 A3 证据。

- Evidence: `F5.md + check-return 输出`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| F1 | 非 ASCII 路径解析：用 git -c core.quotepath=off status --porcelain -z -uall（或等价 NUL 安全方式）解析 tracked-dirty 与 untracked；非 ASCII 文件名（至少 交付-*.md 形状）必须进入 unknown 并给出脏/未跟踪原因，不得判 current。 | F1.md + 测试输出 |
| F2 | rename/复杂状态不回归：porcelain -z 的 rename 双路径取目标路径；普通 ASCII 脏/未跟踪、稀疏/忽略、空状态行为保持；不得把状态码前缀当成路径。 | F2.md + 定向测试 |
| F3 | 真实先红后绿：修复前用新非 ASCII 回归用例复现 current 误判（退出非 0 或断言失败），修复后转绿；保留两段原始输出。 | F3.md + raw/ |
| F4 | 质量门：npm run typecheck exit 0；npm run check 0 failed 且 pass≥704；npm run docs:check exit 0；全量不下降。 | F4.md + raw/ |
| F5 | 交付边界：D1 仅产品/测试，D2 仅证据/回执；全部在 allowed；check-return 以本包 setup 为 base exit 0/errors=0；不 push、不跑正式 gate、不改历史 A3 证据。 | F5.md + check-return 输出 |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-001/L-002；本批重点是 NUL 安全解析和真实先红后绿。

### L-001 (hit: project；跨入口一致性)

- Rule: 同一输入跑多入口一致性测试
- Why: 文本/JSON 同源
- Evidence: docs/engineering/ledger/经验台账.md#L-001

### L-002 (hit: project；unknown 与共享纯函数)

- Rule: 判据收敛到接受 unknown 的共享纯函数
- Why: freshness 必须由纯函数判定
- Evidence: docs/engineering/ledger/经验台账.md#L-002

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

- [ ] 必须 stage/commit D1 与 D2；通用 playbook 的 no-commit 句不适用于本包。
- [ ] 夹具放 /tmp 的独立 git 仓库，结束清理；不碰用户工作区、8787/8812、dev 栈。
- [ ] 先红后绿必须真实发生并留原始输出；不得只写结论。
- [ ] F1 修复不得把非 ASCII 文件名截断/替换/静默丢弃；无法解析时应保守判 unknown 并留 diagnostic。
- [ ] 不改 F2/F3/F5/F6/F7；发现新问题只记录。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结论, 逐条判据, 先红后绿, 未验证, 发现分级, 建议
- Word limit: 1400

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
- Basis: 单点解析修复 + 非 ASCII 回归 + 全量测试。
- Primary: cc-qwen38-flash
- Fallback identities: codex-sol, codebuddy-hy4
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A3-FIX.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
