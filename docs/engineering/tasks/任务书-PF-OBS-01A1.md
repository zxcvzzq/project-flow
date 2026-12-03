---
title: Task book · PF-OBS-01A1
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 5cb766c
risk: L2
---

# Task book · PF-OBS-01A1 PF 观测台 A1 · project-status.v1 只读核心

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a1
- HEAD: 5cb766c
- Read-only: no
- Allowed paths: src/core/project-status.ts, src/commands/project-status.ts, src/cli.ts, src/core/config.ts, src/core/agent-runs.ts, tests/project-status.test.ts, tests/project-status-core.test.ts, tests/fixtures/project-status/**, README.md, docs/DESIGN.md, skills/project-flow/SKILL.md, docs/engineering/tasks/交付-PF-OBS-01A1.md, docs/engineering/experience/**
- Forbidden paths: src/commands/run.ts, src/commands/dispatch.ts, src/commands/check-return.ts, src/core/models.ts, src/core/run-log.ts, src/core/delivery.ts, models.json, models.example.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/tasks/PF-OBS-01A1.task.json, docs/engineering/tasks/PF-OBS-01A1任务书.md, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/plans/PF-OBS-01.md (二、公共字段与 project-status.v1；四、A1/A2)
- src/core/config.ts (loadFlowConfig 与 ConfigError)
- src/core/agent-runs.ts (readAgentRunRecords 的坏行隔离与可选字段)
- src/cli.ts (JSON 模式、withSchema、错误码与命令分发)
- docs/DESIGN.md (只读命令与 JSON 契约的既有约定)

## Goals and non-goals

### Goal

按 PF-OBS-01 计划的 A 批，先交付 project-status.v1 的只读核心：新增 `flow project-status --json`，从授权根发现 .flow.json 项目，投影阶段/批次/运行/预算/阻塞/最近回执与裁决，输出统一信封、事实值和证据引用；未知不得当 0。本批不做文档有效性、MCP、GenUI 与独立详情页。

### Non-goals

- 不做 document freshness、MCP 工具、GenUI 卡片、独立插件详情页；这些留给后续 A2/A3/A4。
- 不修改 PF 路由、模型评分、派单/运行/交付判定、门禁或任何现有写入路径。
- 不读取 .env*、.local、密钥/凭据、项目根之外的 symlink 目标，不执行项目脚本，不写项目仓库。
- 不改 models.json、.flow.json、docs/kit/**、dsh-plugin/**；不 push、不跑正式 gate。

## Work items

### O1. `flow project-status --root <dir> --json` 输出 schemaVersion=1、schema=project-status.v1，含 asOf/snapshotId/projects/evidence/diagnostics/nextCursor；非 JSON 模式有人类可读摘要；非法参数 exit 2 且无栈。

- Evidence: `O1.md + tests`

### O2. 发现与隔离：两同名项目、多 worktree、坏 .flow.json、坏 JSONL、超限目录、越界 symlink 均按预期隔离；只读目标打开次数为 0；执行前后项目文件摘要与 git status 不变。

- Evidence: `O2.md + tests`

### O3. 运行与预算投影：并行批次、计划未开工、有效/过期运行、缺回执的 exit 0、两次 attempt、缺成本/时长/结束时间均按事实值投影；同一 run/attempt 不重复；最近回执与裁决分别绑定版本。

- Evidence: `O3.md + tests`

### O4. 黄金 JSON 与未知/0 区分：固定夹具输出稳定排序；未知值 value=null 且 reason 可见；完整枚举的空集合/0 为 known；截断为 partial；旧台账缺字段不报错。

- Evidence: `O4.md + golden fixture`

### O5. npm run check exit 0（0 failed，pass 数不低于基线 649）；typecheck 0；D1/D2 路径全在 allowed；check-return 以本批 setup 为 base exit 0 errors=0；无 forbidden、无 push、未跑 gate。

- Evidence: `O5.md + logs`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| O1 | `flow project-status --root <dir> --json` 输出 schemaVersion=1、schema=project-status.v1，含 asOf/snapshotId/projects/evidence/diagnostics/nextCursor；非 JSON 模式有人类可读摘要；非法参数 exit 2 且无栈。 | O1.md + tests |
| O2 | 发现与隔离：两同名项目、多 worktree、坏 .flow.json、坏 JSONL、超限目录、越界 symlink 均按预期隔离；只读目标打开次数为 0；执行前后项目文件摘要与 git status 不变。 | O2.md + tests |
| O3 | 运行与预算投影：并行批次、计划未开工、有效/过期运行、缺回执的 exit 0、两次 attempt、缺成本/时长/结束时间均按事实值投影；同一 run/attempt 不重复；最近回执与裁决分别绑定版本。 | O3.md + tests |
| O4 | 黄金 JSON 与未知/0 区分：固定夹具输出稳定排序；未知值 value=null 且 reason 可见；完整枚举的空集合/0 为 known；截断为 partial；旧台账缺字段不报错。 | O4.md + golden fixture |
| O5 | npm run check exit 0（0 failed，pass 数不低于基线 649）；typecheck 0；D1/D2 路径全在 allowed；check-return 以本批 setup 为 base exit 0 errors=0；无 forbidden、无 push、未跑 gate。 | O5.md + logs |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-001、L-002；通用库命中 LESSON-GEN-003；操作者库无命中。

### L-002 (hit: project；跨入口一致性)

- Rule: 跨入口共享判据收敛为同一纯函数，并用正反用例锁住会红/不会红
- Why: CLI 与后续 MCP/UI 必须消费同一投影，不能各写一份
- Evidence: docs/engineering/ledger/经验台账.md#L-002

### L-001 (hit: project；跨入口一致性)

- Rule: 跨入口复用判定时先加同一输入跑多个入口的一致性测试
- Why: project-status 的 CLI 输出是后续 MCP/UI 的唯一来源
- Evidence: docs/engineering/ledger/经验台账.md#L-001

### LESSON-GEN-003 (hit: kit/06-通用经验；复核)

- Rule: 验证结果要独立复核，不能只信成功输出
- Why: 未知/0 与只读边界必须由负向用例证明
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `docs/DESIGN.md`
- Needs update: `README.md`
- Needs update: `skills/project-flow/SKILL.md`
- Note: 记录 project-status.v1 只读契约、--root 授权边界与 unknown/0 规则。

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

- [ ] 只读：不得写项目文件、Git 索引、数据库或任何缓存文件；运行前后项目文件摘要与 git status 必须一致。
- [ ] 根目录只能来自显式 --root 或已配置的授权根；不得跟随 .flow.json 内的任意路径，不得越过根读取 symlink 目标。
- [ ] 遇到无权限、坏 .flow.json、坏 JSONL、超限目录时只记 diagnostics 并继续其他项目；非法查询整体失败，不半途写文件。
- [ ] 未知、缺台账、未抽查一律 state=unknown、value=null；完整枚举后的空集合才可 known 0。
- [ ] 不得改现有命令行为、模型路由、交付判定或测试断言；新测试不得只测 happy path。
- [ ] D1 只含实现/测试/文档；D2 只含回执/证据/GEN；stage and commit，不 push，不跑正式 gate。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现
- Word limit: 1800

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
- Basis: New read-only CLI contract, bounded discovery/isolation, run/budget projection, fixtures and full check; no UI or MCP.
- Primary: cc-qwen38-flash
- Fallback identities: mimo-flash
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A1.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
