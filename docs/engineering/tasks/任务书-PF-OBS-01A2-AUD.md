---
title: Task book · PF-OBS-01A2-AUD
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: ceb0973
risk: L2
---

# Task book · PF-OBS-01A2-AUD PF 观测台 A2 · MCP 只读入口独立审计

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a2
- HEAD: ceb0973
- Read-only: yes
- Allowed paths: docs/engineering/evidence/PF-OBS-01A2-AUD/**, docs/engineering/tasks/交付-PF-OBS-01A2-AUD.md, docs/engineering/experience/GEN-PF-OBS-01A2-AUD.md
- Forbidden paths: plugin/**, src/**, tests/**, docs/DESIGN.md, README.md, plugin/README.md, skills/**, models.json, models.example.json, .flow.json, docs/kit/**, docs/engineering/tasks/PF-OBS-01A2.task.json, docs/engineering/tasks/PF-OBS-01A2-AUD.task.json
- Risk: L2

### Required reading

- docs/engineering/tasks/PF-OBS-01A2.task.json (M1–M4)
- docs/engineering/tasks/交付-PF-OBS-01A2.md
- plugin/mcp-server.mjs (flow_project_status 注册与 callTool 分支)
- tests/mcp-server.test.ts (新增 6 条测试)
- src/core/project-status.ts (投影核)
- src/commands/project-status.ts (CLI 信封与有界 IO)
- docs/DESIGN.md (MCP 只读约定)

## Goals and non-goals

### Goal

独立复核 PF-OBS-01A2：MCP flow_project_status 的只读性、与 CLI 同一投影的双入口一致性、越界与错误路径。自行构造夹具与负向反例，不采信 builder 测试结论。

### Non-goals

- 不修改 plugin/src/tests/docs 产品；不重启 DSH 宿主；不跑正式 gate；不执行项目脚本；不 push。

## Work items

### B1. MCP 注册与信封：flow_project_status 在 tools/list 中，readOnlyHint=true，inputSchema 只允许 root/limit/cursor 且 additionalProperties=false；实机 stdio JSON-RPC 调用首个 content 块可解析，schema=project-status.v1，含 asOf/snapshotId/projects/evidence/diagnostics/nextCursor。

- Evidence: `B1.md`

### B2. 双入口一致：自建夹具（两个 .flow.json 项目，含分页）上，同 root/limit/cursor 的 MCP 结果与 flow project-status --json 在归一墙钟后深相等，snapshotId/nextCursor 逐字节相等；翻页第二页一致。

- Evidence: `B2.md`

### B3. 只读与边界：MCP 调用前后夹具全树摘要、git status、.git/index 哈希不变；越界 symlink 被跳过且外部路径零出现；非法参数返回 -32602 且不启动 CLI；不存在根/坏 cursor 返回错误信封无栈；无 root 且无授权根时拒绝而非扫描 cwd。

- Evidence: `B3.md`

### B4. 质量门与交付链：npm run check 0 failed 且 pass≥685；typecheck/docs:check 0；变更全在 allowed；check-return 以 2554e42 为 base exit 0/errors=0；无 push、未跑 gate。

- Evidence: `B4.md`

### B5. 回执真实性：核对 691/691、19 工具、snapshotId 7ed3f29e1d021eca 等自述数字；区分已实测与未验证（DSH 宿主重启、系统调用级只读取证、跨平台、并发扫描）。

- Evidence: `B5.md`

### B6. 按 P0–P3 列发现与未验证项，给出 ACCEPTED / CHANGES_REQUESTED / BLOCKED 建议；不替 lead 裁决。

- Evidence: `B6.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| B1 | MCP 注册与信封：flow_project_status 在 tools/list 中，readOnlyHint=true，inputSchema 只允许 root/limit/cursor 且 additionalProperties=false；实机 stdio JSON-RPC 调用首个 content 块可解析，schema=project-status.v1，含 asOf/snapshotId/projects/evidence/diagnostics/nextCursor。 | B1.md |
| B2 | 双入口一致：自建夹具（两个 .flow.json 项目，含分页）上，同 root/limit/cursor 的 MCP 结果与 flow project-status --json 在归一墙钟后深相等，snapshotId/nextCursor 逐字节相等；翻页第二页一致。 | B2.md |
| B3 | 只读与边界：MCP 调用前后夹具全树摘要、git status、.git/index 哈希不变；越界 symlink 被跳过且外部路径零出现；非法参数返回 -32602 且不启动 CLI；不存在根/坏 cursor 返回错误信封无栈；无 root 且无授权根时拒绝而非扫描 cwd。 | B3.md |
| B4 | 质量门与交付链：npm run check 0 failed 且 pass≥685；typecheck/docs:check 0；变更全在 allowed；check-return 以 2554e42 为 base exit 0/errors=0；无 push、未跑 gate。 | B4.md |
| B5 | 回执真实性：核对 691/691、19 工具、snapshotId 7ed3f29e1d021eca 等自述数字；区分已实测与未验证（DSH 宿主重启、系统调用级只读取证、跨平台、并发扫描）。 | B5.md |
| B6 | 按 P0–P3 列发现与未验证项，给出 ACCEPTED / CHANGES_REQUESTED / BLOCKED 建议；不替 lead 裁决。 | B6.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-002/L-001；重点验证跨入口同投影与只读负例。

### L-002 (hit: project；跨入口一致性)

- Rule: 跨入口共享判据收敛为同一纯函数
- Why: MCP 必须转调同一 CLI 投影
- Evidence: docs/engineering/ledger/经验台账.md#L-002

### L-001 (hit: project；跨入口一致性)

- Rule: 先加同一输入跑多入口一致性测试
- Why: 双入口深比较是核心判据
- Evidence: docs/engineering/ledger/经验台账.md#L-001

## Document impact

not declared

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

- [ ] 只读：写入仅限审计证据目录、回执、GEN；不得改产品/测试/任务包。
- [ ] 夹具与临时文件放 /tmp，结束清理；不碰用户工作区与 dev 栈。
- [ ] 每条结论必须有命令、退出码、原始输出；不得只引 builder 回执。
- [ ] 发现产品缺陷只记录，不修复。
- [ ] commit 只含审计证据/回执/GEN，不 push。

## Output schema

- Table columns: 判据 | 结论 | 证据
- Fixed sections: 一句话结论, 逐条判据, 独立反例, 未验证, 发现分级, 建议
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
- Basis: Independent MCP stdio probes, two-project fixture, dual-entry parity, read-only and symlink negatives, full check; reuses A1 projection.
- Primary: cc-qwen4-max-ro
- Fallback identities: grok-47-ro
- Agent / model / effort: claude-ro / qwen4-max / high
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A2-AUD.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
