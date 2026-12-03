---
title: Task book · PF-OBS-01A3
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: 72bf928
risk: L2
---

# Task book · PF-OBS-01A3 PF 观测台 A3 · 文档有效性与版本定位

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a3
- HEAD: 72bf928
- Read-only: no
- Allowed paths: src/core/project-status.ts, src/commands/project-status.ts, tests/project-status-core.test.ts, tests/project-status.test.ts, tests/fixtures/project-status/**, docs/DESIGN.md, docs/engineering/tasks/交付-PF-OBS-01A3.md, docs/engineering/evidence/PF-OBS-01A3/**, docs/engineering/experience/**
- Forbidden paths: plugin/mcp-server.mjs, plugin/README.md, tests/mcp-server.test.ts, src/cli.ts, src/core/doc-system.ts, src/core/task-package.ts, src/core/models.ts, src/core/run-log.ts, src/commands/run.ts, src/commands/dispatch.ts, src/commands/gate.ts, models.json, models.example.json, .flow.json, docs/kit/**, dsh-plugin/**, docs/engineering/tasks/PF-OBS-01A3.task.json, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L2

### Required reading

- docs/engineering/plans/PF-OBS-01.md (二、project-status.v1 documents[] 与文档有效性；三、读取范围；四、A3 判据)
- src/core/project-status.ts (Fact/EvidenceItem/ProjectStatus、computeSnapshotId、buildProjectStatus)
- src/commands/project-status.ts (有界扫描、allowlist 读取、envelope 装配)
- tests/project-status-core.test.ts (既有黄金/事实断言方式)
- tests/project-status.test.ts (临时仓库/Git 夹具与 CLI 集成方式)
- src/core/frontmatter.ts (front matter 解析与字段缺失语义)
- docs/DESIGN.md (project-status 的只读约定与修订表)

## Goals and non-goals

### Goal

按 PF-OBS-01 计划 A3，在 project-status.v1 中增加 documents[] 文档有效性投影：覆盖 plans、tasks（任务包与回执）、review、evidence、architecture 五类；每份文档给出 docId、类别、标题、逻辑路径、taskId/batchId、原始 status、lastVerified、verifiedAgainst、文档所属 commit/blob、评估目标 HEAD、freshness（current/expired/unknown）、reason 与 evidenceIds；为 '当前有效/已过期/未知' 建立可复核判定，并让最新回执与裁决定位到正确版本与段落。只改 CLI 投影，不做 A4 界面、不注册 MCP、不改 A2 工具。

### Non-goals

- 不做 A4 GenUI 卡片、详情页或宿主集成。
- 不注册或修改 flow_project_status MCP 工具（A2 已完成，A3 不得碰 plugin/mcp-server.mjs）。
- 不做 scorecard.v1、B1/B2 评分卡。
- 不改任务包、回执、裁决、门禁、路由或写路径。
- 不读取 .env*、.local、密钥/凭据；不执行项目脚本；不访问网络；不写被扫描项目。

## Work items

### M1. project-status.v1 的每个项目新增 documents[]；覆盖 plans、tasks（任务包与回执）、review、evidence、architecture；每项含 docId/category/title/relPath/taskId/batchId/originalStatus/lastVerified/verifiedAgainst/docCommit/docBlob/targetHead/freshness/reason/evidenceIds，派生值使用 Fact；文档只从 allowlist 目录有界读取，超限/坏 front matter 记 diagnostics 而非中断其他项目。

- Evidence: `M1.md + tests`

### M2. freshness 三态可复核：验证 SHA 等于目标 HEAD 或其已声明范围的祖先 blob → current；显式 superseded/revoked、或声明适用文件已变更且无替代绑定 → expired；无 front matter、无验证范围、对象不存在、浅克隆缺对象、脏文件影响判断 → unknown 并给 reason。仅 HEAD 前进或仅新增裁决提交不得判 expired；三种状态在固定 Git 夹具上都有正反例。

- Evidence: `M2.md + tests`

### M3. 版本定位：latestReceipts/latestDecisions 绑定各自 verifiedAgainst 的 commit/blob；同一逻辑路径的不同版本不会被最新文件覆盖；回执与裁决的 locator 能指到正确段落/判据；文档索引之外的文件/路径无法经投影打开或读取。

- Evidence: `M3.md + tests`

### M4. 只读与隔离：调用前后被扫描项目 git status、索引、文件摘要不变；越界 symlink、.env*、.local、凭据路径零打开；非法根/参数 exit 2 无栈；单项目坏数据只记 diagnostics。

- Evidence: `M4.md + logs`

### M5. 质量门：npm run typecheck exit 0；npm run check exit 0 且 passed ≥ 691；npm run docs:check exit 0；D1/D2 路径全在 allowed；check-return 以本批 setup 为 base exit 0 errors=0；plugin/mcp-server.mjs 与 tests/mcp-server.test.ts 零改动；无 forbidden、无 push、未跑正式 gate。

- Evidence: `M5.md + logs`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | project-status.v1 的每个项目新增 documents[]；覆盖 plans、tasks（任务包与回执）、review、evidence、architecture；每项含 docId/category/title/relPath/taskId/batchId/originalStatus/lastVerified/verifiedAgainst/docCommit/docBlob/targetHead/freshness/reason/evidenceIds，派生值使用 Fact；文档只从 allowlist 目录有界读取，超限/坏 front matter 记 diagnostics 而非中断其他项目。 | M1.md + tests |
| M2 | freshness 三态可复核：验证 SHA 等于目标 HEAD 或其已声明范围的祖先 blob → current；显式 superseded/revoked、或声明适用文件已变更且无替代绑定 → expired；无 front matter、无验证范围、对象不存在、浅克隆缺对象、脏文件影响判断 → unknown 并给 reason。仅 HEAD 前进或仅新增裁决提交不得判 expired；三种状态在固定 Git 夹具上都有正反例。 | M2.md + tests |
| M3 | 版本定位：latestReceipts/latestDecisions 绑定各自 verifiedAgainst 的 commit/blob；同一逻辑路径的不同版本不会被最新文件覆盖；回执与裁决的 locator 能指到正确段落/判据；文档索引之外的文件/路径无法经投影打开或读取。 | M3.md + tests |
| M4 | 只读与隔离：调用前后被扫描项目 git status、索引、文件摘要不变；越界 symlink、.env*、.local、凭据路径零打开；非法根/参数 exit 2 无栈；单项目坏数据只记 diagnostics。 | M4.md + logs |
| M5 | 质量门：npm run typecheck exit 0；npm run check exit 0 且 passed ≥ 691；npm run docs:check exit 0；D1/D2 路径全在 allowed；check-return 以本批 setup 为 base exit 0 errors=0；plugin/mcp-server.mjs 与 tests/mcp-server.test.ts 零改动；无 forbidden、无 push、未跑正式 gate。 | M5.md + logs |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

项目库命中 L-001/L-002（跨入口/未知值共享纯函数）；A2 经验：证据写入 allowed_paths，避免 M1–M4 未归档。

### L-001 (hit: project；跨入口一致性)

- Rule: 跨入口复用判定时先加同一输入跑多个入口的一致性测试
- Why: documents[] 会同时进入 CLI 文本与 JSON 投影
- Evidence: docs/engineering/ledger/经验台账.md#L-001

### L-002 (hit: project；unknown 与共享纯函数)

- Rule: 把判据收敛到接受 unknown 的共享纯函数，并用正反用例锁住会红/不会红
- Why: freshness 三态必须由纯函数判定，不得在命令层重解释
- Evidence: docs/engineering/ledger/经验台账.md#L-002

## Document impact

- Needs update: `docs/DESIGN.md`
- Note: 记录 documents[] 字段、freshness 三态与版本定位语义；不修改已冻结的计划文件。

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

- [ ] 只读扫描：不得写被扫描项目、Git 索引或缓存；调用前后被扫描项目的文件摘要与 git status 不变。
- [ ] 只读取显式 allowlist：计划/任务/回执/裁决/证据/架构文档；拒绝 .env*、.local、凭据路径、symlink 越界和任意路径读取。
- [ ] freshness 只能取 current/expired/unknown；不得把 'HEAD 前进' 单独判为过期，不得把 '后来多了回执提交' 判为过期，不得静默把未知变 0。
- [ ] 历史裁决可对原交付版有效、对当前 HEAD 适用性未知；两个版本都要保留，禁止用最新文件覆盖旧版本。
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

- Effective minutes: 50
- Extension minutes: 25
- Source: package
- Confidence: medium
- Basis: Five-category bounded doc scan, Git ancestry/blob resolution, freshness state machine, version locators, unit/integration fixtures and full check.
- Primary: cc-qwen38-flash
- Fallback identities: codebuddy-hy4, mimo-flash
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A3.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
