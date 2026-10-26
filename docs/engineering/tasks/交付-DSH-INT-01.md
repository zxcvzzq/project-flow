---
title: 交付记录 DSH-INT-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工 agent（DeepSeek）
last_verified: 2026-10-26
verified_against: 1496f35 + 工作区（DSH 集成未提交）
risk: L1
---

# 交付记录：DSH-INT-01 DSH 集成

## 一句话结果

把 DSH 里的 project-flow 从“7 个只读工具”扩成 **14 只读 + 4 安全写（预览/confirm）**，新增 `project-flow` skill 说明完整流程与安全边界；gate/auto run 仍只在终端，页面插件保持停止。全量 371/371，覆盖率行 89.18 / 分支 69.94 / 函数 96.35，DSH 技能目录已出现 `project-flow`。

## 变更文件

- `plugin/mcp-server.mjs`
- `plugin/README.md`
- `skills/project-flow/SKILL.md`
- `tests/mcp-server.test.ts`
- `README.md`
- `AGENTS.md`
- `CHANGELOG.md`
- `docs/DESIGN.md`
- `docs/engineering/audit/evidence.json`
- `docs/engineering/tasks/DSH-INT-01.task.json`
- `docs/engineering/tasks/任务书-DSH-INT-01.md`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| DSH1 | 通过 | MCP tools/list 18 个工具（14 只读 + 4 写：evidence_add / lesson_add / audit_mark / evidence_repair）；写工具 `confirm:false` 返回 `{dryRun:true,wouldRun}`，`confirm:true` 才执行；gate/auto run 不在工具里 |
| DSH2 | 通过 | `skills/project-flow/SKILL.md` 覆盖路径规则、只读/写工具映射、标准流程、gate/CLI-only 规则；当前会话技能目录已出现 `project-flow`，`skill` 加载返回 SKILL.md |
| DSH3 | 通过 | `npm run check` 371/371；`node --test tests/mcp-server.test.ts` 6/6；`npm run test:coverage` 过 88/68/94；README/AGENTS/DESIGN/plugin README/CHANGELOG 同步 |

## 验证证据

### 先红（接入前状态）

- `node src/cli.ts audit status --json` → exit 1：报告 `verified_against=1461d9a`，当前 HEAD `1496f35`，drift=true（提交后报告漂移；这是 HEAD 口径的预期提示）。
- 旧 MCP tools/list 只有 7 个只读工具：没有 `audit check/score/status`、`log`、`evidence verify`，也没有任何写工具；模型在 DSH 里无法完成证据/经验/审计写入。
- 旧 MCP 测试明确断言“不暴露写操作 evidence”，与“写操作也得让模型会用”的目标冲突。

### 后绿（实现后）

- `npm run check` → exit 0；371/371。
- `node --test tests/mcp-server.test.ts` → exit 0；6/6（tools/list、只读调用、写预览、audit mark confirm=true 真写、evidence add confirm=true 真写）。
- `npm run test:coverage` → exit 0；371/371，行 89.18 / 分支 69.94 / 函数 96.35（阈值 88/68/94）。
- `npm run docs:check` → exit 0；启动包 v4.5、工具 0.1.0。
- MCP 预览：`flow_audit_mark {confirm:false}` 与 `flow_evidence_add {confirm:false}` 都返回 `dryRun:true`，不写文件。
- MCP 真写：临时项目里 `flow_audit_mark {confirm:true}` 写入 evidence（G1.na=true）；`flow_evidence_add {confirm:true}` 登记 `mcp-evidence-2026-10-26.txt`。
- skill：当前 DSH 技能目录出现 `project-flow`；`skill` 工具加载成功，返回完整 SKILL.md。
- DSH 配置：`project-flow-skill` 已写入全局 patch（`@deepseek-ai/dsh-skill-filesystem`，`bundledSkillDir` 指向本仓库 `skills`），修改前已备份。
- 审计：M13 证据更新为 371/371、89.18/69.94/96.35；`audit check --strict` 0 缺失，`audit score` 仍 71.2/C。

## 未验证

- **当前会话的 MCP 工具列表仍是旧的 7 个**：工具清单在会话启动时加载；新工具已通过 JSON-RPC/测试验证，但要**新开一个 DSH 会话/重启**才会出现在 `mcp__project_flow__*` 里。
- **confirm 是流程约束，不是硬审批**：模型若直接传 `confirm:true` 仍会执行；靠 skill 规则与工具描述约束，没有 UI 二次确认。
- **gate / auto run 仍只在终端**：没有暴露成 MCP 工具；skill 要求先展示 `gate.json` 命令并经用户明确同意。
- **DSH 配置修改不在仓库内**：无法用 `npm run check` 覆盖；只做了备份与当前会话技能目录验证。
- **未在 Windows/Linux 验证**：MCP stdio、spawnSync 参数与 DSH 加载行为只在本机 macOS 验证。
- **页面插件仍停止**：没有恢复 `dsh-plugin`，避免再次触发 `ui-conversation` boot 失败。

## 本次发现

- 触发信号：用户反馈“用起来有问题”，核对发现 project-flow 在 DSH 里只是 7 个只读 MCP 工具，页面插件被取消选择，且没有 skill；新能力（audit/log/evidence）完全没暴露。
- 一句话结论：**MCP 是手，skill 是说明书**；只补其中一边都不完整。写操作要可用，但必须用“预览 + confirm”和 skill 规则把危险面收窄。
- 证据：`plugin/mcp-server.mjs` 的 TOOLS/callTool、`tests/mcp-server.test.ts`、`skills/project-flow/SKILL.md`。
- 适用范围：所有通过 DSH 使用 project-flow 的项目。
- 失效条件：MCP 工具 schema 或 DSH skill-filesystem 配置变化时需同步；`confirm` 约束需要 skill 配合。
- 复核日期：2027-01-31。

## 建议

新开一个 DSH 会话确认 18 个 `mcp__project_flow__*` 工具可见；后续可给 `flow_gate` 做“只读预演（列出 gate 步骤）”而不执行，或做真正的写审批 UI。

## 经验系统交付检查

- 适用经验：无命中（首次接 DSH 读写工具）。
- 采用/未采用：未采用。
- 新增经验/知识/规则候选：MCP 工具清单按会话加载，改完要新会话验证；写工具用“预览 + confirm”两步，比直接暴露更安全。
