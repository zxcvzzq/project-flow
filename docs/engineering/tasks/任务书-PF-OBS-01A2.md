---
title: Task book · PF-OBS-01A2
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 7c7054699cd0c010c38fd3e3f76d26350af63ac9
risk: L2
---

# Task book · PF-OBS-01A2 PF 观测台 A2 · MCP 只读入口与双入口一致性

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a2
- HEAD: 7c7054699cd0c010c38fd3e3f76d26350af63ac9
- Read-only: no
- Allowed paths: plugin/mcp-server.mjs, plugin/README.md, tests/mcp-server.test.ts, tests/project-status.test.ts, docs/DESIGN.md, README.md, skills/project-flow/SKILL.md, docs/engineering/tasks/交付-PF-OBS-01A2.md, docs/engineering/experience/**
- Forbidden paths: src/commands/run.ts, src/commands/dispatch.ts, src/commands/check-return.ts, src/commands/gate.ts, src/core/models.ts, src/core/run-log.ts, src/core/delivery.ts, models.json, models.example.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/tasks/PF-OBS-01A2.task.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/plans/PF-OBS-01.md (二、公共字段与 project-status.v1；三、同一入口；四、A2)
- src/core/project-status.ts (纯投影核、fact 与 snapshotId)
- src/commands/project-status.ts (有界 IO 与信封装配)
- plugin/mcp-server.mjs (TOOLS、JSON-RPC 分发与只读工具)
- tests/mcp-server.test.ts (MCP 工具测试方式)
- docs/DESIGN.md (MCP 只读约定)

## Goals and non-goals

### Goal

按 PF-OBS-01 计划 A2，在既有 project-status.v1 核心上增加只读 MCP 工具 flow_project_status：与 CLI 共用同一投影核，同输入输出同一信封与 snapshotId；补双入口一致性测试、只读边界和错误路径。不新增第二套判断、不做文档有效性、GenUI 或详情页。

### Non-goals

- 不做 A3 文档有效性投影。
- 不做 A4 GenUI 卡片或独立详情页。
- 不改 project-status 的已知字段语义、模型路由、派单/运行/交付判定、门禁或现有写路径。
- 不读取 .env*、.local、密钥/凭据，不执行项目脚本，不写项目仓库。
- 不跑正式 gate，不 push，不改 models.json/.flow.json。

## Work items

### M1. MCP 工具 flow_project_status 已注册为只读，输入只接受 root/limit/cursor（或与 CLI 等价的可选参数）；调用结果首个 content block 为可解析 JSON，schema=project-status.v1，含 asOf/snapshotId/projects/evidence/diagnostics/nextCursor。

- Evidence: `M1.md + tests`

### M2. 双入口一致性：同一固定夹具、同一 asOf 内容快照下，MCP 结果与 flow project-status --json 的 projects/evidence/diagnostics/nextCursor 与 snapshotId 深相等；分页 cursor 行为一致。

- Evidence: `M2.md + tests`

### M3. 只读与错误路径：非法 root/参数经 MCP 返回 JSON-RPC error 或非 0 CLI 退出，不产生栈或文件写入；MCP 调用前后被扫描项目文件摘要与 git status 不变；未授权根/越界 symlink 被拒绝。

- Evidence: `M3.md + tests`

### M4. npm run check exit 0（0 failed，pass 数不低于基线 685）；typecheck 0；D1/D2 路径全在 allowed；check-return 以本批 setup 为 base exit 0 errors=0；无 forbidden、无 push、未跑 gate。

- Evidence: `M4.md + logs`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | MCP 工具 flow_project_status 已注册为只读，输入只接受 root/limit/cursor（或与 CLI 等价的可选参数）；调用结果首个 content block 为可解析 JSON，schema=project-status.v1，含 asOf/snapshotId/projects/evidence/diagnostics/nextCursor。 | M1.md + tests |
| M2 | 双入口一致性：同一固定夹具、同一 asOf 内容快照下，MCP 结果与 flow project-status --json 的 projects/evidence/diagnostics/nextCursor 与 snapshotId 深相等；分页 cursor 行为一致。 | M2.md + tests |
| M3 | 只读与错误路径：非法 root/参数经 MCP 返回 JSON-RPC error 或非 0 CLI 退出，不产生栈或文件写入；MCP 调用前后被扫描项目文件摘要与 git status 不变；未授权根/越界 symlink 被拒绝。 | M3.md + tests |
| M4 | npm run check exit 0（0 failed，pass 数不低于基线 685）；typecheck 0；D1/D2 路径全在 allowed；check-return 以本批 setup 为 base exit 0 errors=0；无 forbidden、无 push、未跑 gate。 | M4.md + logs |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-001/L-002（跨入口一致性）；通用库命中 LESSON-GEN-003。

### L-002 (hit: project；跨入口一致性)

- Rule: 跨入口共享判据收敛为同一纯函数，并用正反用例锁住会红/不会红
- Why: MCP 与 CLI 必须消费同一投影
- Evidence: docs/engineering/ledger/经验台账.md#L-002

### L-001 (hit: project；跨入口一致性)

- Rule: 跨入口复用判定时先加同一输入跑多个入口的一致性测试
- Why: 本批核心判据就是双入口深比较
- Evidence: docs/engineering/ledger/经验台账.md#L-001

### LESSON-GEN-003 (hit: kit/06-通用经验；复核)

- Rule: 验证结果要独立复核，不能只信成功输出
- Why: 只读边界与错误路径必须由负向用例证明
- Evidence: docs/kit/06-通用经验/LESSON-GEN-003-独立复核实际结果.md

## Document impact

- Needs update: `plugin/README.md`
- Needs update: `README.md`
- Needs update: `skills/project-flow/SKILL.md`
- Needs update: `docs/DESIGN.md`
- Note: 记录 flow_project_status 的只读输入、与 CLI 的同一投影关系、错误与分页行为。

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

- [ ] 只读：MCP 工具不得写项目文件、Git 索引、数据库或缓存；测试运行前后工作区摘要与 git status 一致。
- [ ] 根目录只能来自显式 root 或已配置授权根；不得跟随 .flow.json 内任意路径，不得越过根读 symlink 目标。
- [ ] 同输入必须复用 src/core/project-status.ts；不得在 mcp-server.mjs 里复制判断或重新解释字段。
- [ ] 非法参数/越界根 exit 2 且无栈；单项目坏数据只记 diagnostics，其他项目继续。
- [ ] D1 只含实现/测试/文档；D2 只含回执/证据/GEN；stage and commit，不 push，不跑正式 gate。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结果, 变更文件, 逐条判据, 验证证据, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现
- Word limit: 1500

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
- Basis: One read-only MCP tool, dual-entry parity and isolation tests, docs and full check; reuses the accepted project-status projection.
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A2.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
