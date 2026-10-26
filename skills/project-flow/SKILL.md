---
name: project-flow
description: "Use when a repository has .flow.json or docs/engineering/ and the user asks about task packages, task books, delivery receipts, check-return, gate, evidence, lesson ledger, audit scoring/status, or handoff. Enforces the project-flow read/write workflow: inspect first, preview writes, ask the user before any write or gate, never invent evidence or scores."
license: MIT
metadata:
  version: "0.1.0"
---

# project-flow

project-flow 管的是**流程证据**，不是业务代码。它把启动包的规则落到项目里：任务包 → 任务书 → 实现 → 交付记录 → check-return → gate → 证据 → 交接；审计走 187 条清单与 0—4 分证据。

## 先判断适用

- 项目根有 `.flow.json`，或 `docs/engineering/{tasks,evidence,audit}/`：适用。
- 没有这些目录、用户只是普通写代码：不要主动引入 project-flow。
- 不确定先跑 `flow_doctor`（只读）。

## 路径规则

MCP server 的默认 cwd 是 project-flow 仓库本身。**处理其他项目时，每个工具都要显式传 `dir`，或传绝对路径的 `task`/`receipt`/`evidence`。** 不要假设 cwd 就是用户当前项目。

## 只读工具（可直接用）

| MCP 工具 | 对应 CLI | 用途 |
|---|---|---|
| `flow_version` | `version --json` | 版本 + build commit |
| `flow_doctor` | `doctor --json` | 配置/启动包/目录/D7 |
| `flow_auto_status` | `auto status --json` | 任务走到哪一步 |
| `flow_brief` | `brief` | 任务包 → 任务书（不写文件） |
| `flow_check_return` | `check-return --json [--base]` | 回执 CR-01—CR-12 |
| `flow_score` | `score --json` | 16 维加权/封顶/覆盖率 |
| `flow_audit_check` | `audit check --json [--strict]` | 证据格式/缺失 |
| `flow_audit_score` | `audit score --json` | 审计总分 |
| `flow_audit_status` | `audit status --json` | 报告 HEAD 漂移/复核日 |
| `flow_audit_brief` | `audit brief --json [--missing]` | 维度任务书/补证清单 |
| `flow_log` | `log --json [--stats]` | 运行台账 |
| `flow_evidence_verify` | `evidence verify --json` | 索引↔文件一致性 |
| `flow_handoff` | `handoff --json` | 交接事实 |
| `flow_lesson_suggest` | `lesson suggest --json` | 经验候选 |

## 写工具（两步：先预览，再确认）

规则：**先调 `confirm:false`（或省略）拿预览，把目标/命令/影响告诉用户；用户明确同意后，才用 `confirm:true` 执行。** 不要把 `confirm:true` 当成默认值。

| MCP 工具 | 作用 | 关键参数 |
|---|---|---|
| `flow_evidence_add` | 复制文件进 `docs/engineering/evidence` 并登记 sha256 | `from`、`topic`、`dir`、`confirm`；`force` 会覆盖（先备份） |
| `flow_lesson_add` | 把交付记录「本次发现」收进经验台账 | `from`、`dir`、`confirm` |
| `flow_audit_mark` | 写单条审计证据：`na` / `unverified` / `score` 三选一 | `id`、`reason`（na/unverified 用对应字段）、`score`+`evidence`、`review_by`、`confirm` |
| `flow_evidence_repair` | `evidence verify --fix`：丢缺失索引项、补登可解析孤儿，不删文件 | `dir`、`confirm` |

预览返回 `{dryRun:true, wouldRun:[...]}`；确认后返回 CLI 的 JSON 或错误文本。写失败时不要重试到“看起来成功”，先读错误。

## 只能在终端跑的写操作

这些没有暴露成 MCP 写工具，因为会执行/覆盖更危险；需要用户明确要求，并先展示将执行的命令：

- `node src/cli.ts gate --json`：执行 `gate.json` 里的命令；失败即停，后续 skipped。
- `node src/cli.ts auto next|run`：会推进流程；`run` 可能触发 gate，需 `--yes`。
- `node src/cli.ts scaffold`、`index --write`、`audit init`：创建/覆盖项目文件。
- `node src/cli.ts brief --out`、`lesson promote --out`：写文件。
- `node src/cli.ts audit mark` 也可在终端跑；MCP 工具只是包了一层预览/确认。

**gate 永不自动跑**：先读 `gate.json`，把步骤/命令/超时告诉用户；用户说“跑门禁”后才执行。失败先看 `stderrTail`，不要归因“偶发”。

## 标准流程

1. **看状态**：`flow_doctor` → `flow_auto_status`（有审计再 `flow_audit_status`）。
2. **任务**：任务包 JSON → `flow_brief`；施工只改 `allowed_paths`，不碰 `forbidden_paths`；写 `交付-<任务ID>.md`。
3. **回执**：`flow_check_return`（有真实 diff 时加 `base`）；CR 有 error 先修，不要跳过。
4. **门禁**：用户明确同意后，终端跑 `gate`；失败停止并修。
5. **证据**：先 `flow_evidence_verify` 看现状；`flow_evidence_add` 预览 → 用户同意 → confirm；再 verify。
6. **经验**：`flow_lesson_add`（预览/确认）；没有新发现就不要硬写。
7. **审计**：`flow_audit_check` → `flow_audit_brief --missing` → `flow_audit_mark` 逐条；N/A 必须有理由和 `review_by`；`flow_audit_score` 重算；最后 `flow_audit_status` 看漂移。
8. **交接**：`flow_handoff`；判断与下一步留给人。

## 硬规则

- 不编造证据、分数、通过结论；拿不到证据就写“未验证 + 补证条件”。
- 不把“没发现”写成“已排除”。
- N/A 只用于“能力确实不存在”，要写理由；不要拿 N/A 跳过没做的活。
- 不改 `docs/kit/**`（启动包只读快照）。
- 不自动 commit / push；用户明确要求才提交，消息用 `-F` 文件。
- 写完/失败都留可复核的命令、退出码与关键输出。

## 快速例子

- “看下这个项目状态” → `flow_doctor {dir}`，再 `flow_auto_status {dir}`。
- “给 AUDIT-01 出任务书” → `flow_brief {task: ".../AUDIT-01.task.json"}`。
- “把这份日志登记成证据” → `flow_evidence_add {from, topic, dir, confirm:false}` → 用户同意 → `confirm:true`。
- “这条确实不适用” → `flow_audit_mark {id, na, review_by, confirm:false}` → 同意 → confirm。
- “跑门禁” → 先读 `gate.json` 给用户看，再用 bash 跑 `node src/cli.ts gate --json`。
