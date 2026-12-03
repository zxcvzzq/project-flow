---
title: Task book · PF-OBS-01A4
doc_type: task
status: READY
owner: unassigned
reviewer: lead
verified_against: e73eec5
risk: L2
---

# Task book · PF-OBS-01A4 真实 GenUI 卡片及独立详情

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow-obs-a4
- HEAD: e73eec5
- Read-only: no
- Allowed paths: skills/project-flow/SKILL.md, skills/project-flow/observatory/**, plugin/mcp-server.mjs, plugin/observatory-detail.mjs, tests/observatory-detail.test.ts, tests/mcp-server.test.ts, docs/DESIGN.md, README.md, docs/engineering/tasks/交付-PF-OBS-01A4.md, docs/engineering/evidence/PF-OBS-01A4/**, docs/engineering/experience/GEN-PF-OBS-01A4.md
- Forbidden paths: models.json, models.example.json, .flow.json, .env*, .local/**, gate.json, docs/engineering/ledger/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/review/**, docs/engineering/plans/**, tests/fixtures/scorecard/**, dsh-plugin/**, docs/engineering/tasks/*.task.json, docs/engineering/tasks/任务书-*.md
- Risk: L2

### Required reading

- docs/engineering/plans/56-PF下一阶段并行施工计划.md
- docs/engineering/plans/PF-OBS-01.md
- docs/engineering/plans/PF-OBS-01A4V/spec.md
- docs/engineering/review/审查-PF-OBS-01A4V-2026-12-04.md
- docs/engineering/review/审查-PF-OBS-01A3-2026-12-04.md
- AGENTS.md

## Goals and non-goals

### Goal

用获准的隔离 DSH 宿主、现有 GenUI/详情扩展入口和真实 PF MCP 展示授权项目状态，验证宿主冷启动。

### Non-goals

- 不恢复旧 dsh-plugin、不改宿主核心或活动用户配置、不以静态 HTML/模拟宿主作最终 UI 验收。

## Work items

### M1. 从宿主实际调用 flow_project_status；留宿主版本、工具请求响应、授权项目与截图。对比 A4V 摘要字段与 A3 已接收的文档状态，非 ASCII 脏文件复验。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4/M1.md`

### M2. GenUI 卡片打开懒加载的独立详情并保留项目/批次/筛选与 snapshotId；只按已索引 docId/revision/locator 取安全正文，旧 revision 可定位或明确报错。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4/M2.md`

### M3. MCP 不可用、坏文档、超范围 ID、主动内容/外部资源均局部处理；正文只允许准入类型，敏感日志仅元数据，目录逃逸不可读。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4/M3.md`

### M4. 在独立宿主启用、断开、禁用，分别测聊天冷启动与返回筛选；保存独立截图/录屏和响应对照。若缺宿主或真正详情入口，记录 BLOCKED。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4/M4.md`

### M5. 定向及 npm run check 通过；有文档变化运行 npm run docs:check。提交固定 SHA、原始命令/退出码、失败与成功日志、契约 blob、白名单差异。lead 于 D2 对启动 setup 复验 check-return 为 0 errors，warnings 单列。

- Evidence: `docs/engineering/evidence/PF-OBS-01A4/M5.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| M1 | 从宿主实际调用 flow_project_status；留宿主版本、工具请求响应、授权项目与截图。对比 A4V 摘要字段与 A3 已接收的文档状态，非 ASCII 脏文件复验。 | docs/engineering/evidence/PF-OBS-01A4/M1.md |
| M2 | GenUI 卡片打开懒加载的独立详情并保留项目/批次/筛选与 snapshotId；只按已索引 docId/revision/locator 取安全正文，旧 revision 可定位或明确报错。 | docs/engineering/evidence/PF-OBS-01A4/M2.md |
| M3 | MCP 不可用、坏文档、超范围 ID、主动内容/外部资源均局部处理；正文只允许准入类型，敏感日志仅元数据，目录逃逸不可读。 | docs/engineering/evidence/PF-OBS-01A4/M3.md |
| M4 | 在独立宿主启用、断开、禁用，分别测聊天冷启动与返回筛选；保存独立截图/录屏和响应对照。若缺宿主或真正详情入口，记录 BLOCKED。 | docs/engineering/evidence/PF-OBS-01A4/M4.md |
| M5 | 定向及 npm run check 通过；有文档变化运行 npm run docs:check。提交固定 SHA、原始命令/退出码、失败与成功日志、契约 blob、白名单差异。lead 于 D2 对启动 setup 复验 check-return 为 0 errors，warnings 单列。 | docs/engineering/evidence/PF-OBS-01A4/M5.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: TODO
- Transactions and side effects: TODO
- Idempotency and concurrency: TODO
- Rejection paths: TODO
- Red lines: TODO

## Experience

### Search record

按 builder/测试 三源检索；见候选及排除记录。

### L-001 (hit: project；测试)

- Rule: 对两条入口使用同一输入检验判定一致。
- Why: 对照契约、调用入口与独立证据。
- Evidence: docs/engineering/ledger/经验台账.md#L-001

### Rejected

- OP-003: 本单无 Git hook 安装。

## Document impact

- Needs update: `docs/engineering/tasks/交付-PF-OBS-01A4.md`
- Note: 回执列出入口、验证边界和回滚；仅公共入口 owner 同步白名单内的说明。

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

- [ ] 依赖：PF-OBS-01A4V、PF-OBS-01A3-FIX。A3-FIX 须独审 ACCEPTED 并合入。lead 冻结隔离 DSH 版本、GenUI/详情扩展点与 owner。缺扩展点不得写宿主核心，转阻塞。
- [ ] lead 从含所列已接收依赖的精确提交建独立树，将本包 repo.head 更新为该基线并再生成任务书，连同本计划提交 setup。以启动时的 HEAD 解析 delivery.base，留完整 setup SHA。D1 为实现及测试，D2 只含证据、回执和可选 GEN。
- [ ] 实施和审计分别使用 builder-claude 与 auditor-strong。审计首选 cc-qwen4-max-ro，替补 grok-47-ro；实际模型和会话必须与所有施工 attempt 不同。
- [ ] 隔离本地开发、自测与独审无需新增负责人授权；正式 gate、超出已授权宿主范围的安装/改动与真实环境须另批。
- [ ] 禁止访问 8787/8812、云端、生产、供应商或真实凭据；测试使用临时授权根、临时 FLOW_HOME 与假执行器；不 push，不修改操作者配置、真实台账或冻结契约。
- [ ] 公共注册文件及同步测试/文档写入前由 lead 授予唯一写者，空闲先到先用。前一包裁决合并后才换手，下一个包在新 SHA 重跑双入口烟测；细则见 56 号计划。
- [ ] 回滚点：关闭视图/详情注册、恢复原 skill 指引，保留只读项目状态。
- [ ] 问题只记「需要决定」的 needs/blocking/question/options/recommendation/consequence，由 lead 原样上升。
- [ ] lead 冻结（2026-12-04）：宿主使用当前已安装的 DSH NEXT，不升级、不改宿主核心；GenUI 扩展点限现有 dsh-ui 渲染与 PF MCP 只读接口；owner=lead。若宿主没有独立详情扩展点，按 M4 记 BLOCKED，不得写宿主核心或伪造静态 HTML 验收。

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

- Effective minutes: 45
- Extension minutes: 15
- Source: package
- Confidence: medium
- Basis: 真实 GenUI 卡片及独立详情，含定向、回归与交付。
- Primary: cc-qwen38-flash
- Fallback identities: codebuddy-hy4, grok-build-fast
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

- Receipt: docs/engineering/tasks/交付-PF-OBS-01A4.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
