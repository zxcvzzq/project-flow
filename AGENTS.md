# AGENTS.md — project-flow 协作规则

本仓库是 project-flow 命令行工具本身。进入本仓库工作时，按下面规则执行。

## 先看状态

```bash
node src/cli.ts auto status --json
```

它按启动包顺序列出：config → task → brief → receipt → check-return → gate → evidence → handoff，并给出下一步。

- 有任务包时默认取 `docs/engineering/tasks/` 下最新的 `*.task.json`；也可 `--task=<文件>` 指定。
- 需要对照实际 diff 时加 `--base=HEAD`（或目标分支）。

## 自动推进的边界

```bash
node src/cli.ts auto next --json
node src/cli.ts auto run --json
```

- **自动**：生成任务书、跑 check-return、生成交接事实。
- **需要确认**：`gate` 会执行 `gate.json` 里的命令，必须加 `--yes`。
- **不自动**：改代码、写交付记录、归证据、commit、push、动生产、改任务包。
- `auto` 不编造回执/证据；缺回执或证据时它会停下并说明。

## 审计

```bash
node src/cli.ts audit init --dir=<项目> --scope=<范围>
node src/cli.ts audit brief --dimension=G --out=docs/engineering/audit/审计任务书-G.md
node src/cli.ts audit check --strict
node src/cli.ts audit score
```

审计判断与取证由模型/人完成；`audit` 只固定 187 条分母、证据格式与评分，不编造分数。

## 交付流程

1. 任务包用顶层扁平模型；`criteria` 非空，每条有 `id`。
2. `auto next` 生成任务书（含角色卡与经验 top-3）。
3. 施工：只改 `allowed_paths`，不碰 `forbidden_paths`。
4. 写 `交付-<任务ID>.md`，至少包含：
   - 一句话结果
   - 变更文件
   - 逐条判据结论
   - 验证证据（命令 + 退出码 + 关键输出）
   - 未验证
   - 本次发现（没有写“无”）
5. `auto next` 跑 `check-return`；CR-12 有实际 diff 时加 `--base`。
6. 回执通过后跑 `gate`（人工确认）；失败先修，不跳过。
7. 证据用 `evidence add` 归位；不猜主题。
8. 交接用 `handoff`；判断与下一步留给人。

## 角色

- **主会话 = reviewer / orchestrator**：拆任务、写任务包、派给子会话、复核回执与证据、跑 gate、做审计、向用户汇报；**不直接改实现代码**。角色在会话内固定，不因单次请求切换成 builder。
- **实现必须由子会话完成**（builder/auditor/ops）；主会话不替子会话写回执结论、不补造证据。
- 主会话即使被要求“你改一下”，也应改为派单；没有子会话能力时停下说明，请用户决定。
- 任务拆分、派发对象、验收/审计结论要汇报给用户，不能只留在子会话里。

## 硬规则

- 不打印堆栈；CLI 错误走 `{schemaVersion:1,ok:false,error}` 或人类可读提示。
- 写文件先检查冲突；`--force` 只在明确覆盖时用。
- 不把“没发现”写成“已排除”；未验证项如实列。
- 不自动 commit/push；提交前跑 `npm run check`。
- DSH 集成只走 MCP + skill：`plugin/mcp-server.mjs` 提供 14 只读 + 4 安全写（写操作先预览、`confirm` 后执行）工具；`skills/project-flow/SKILL.md` 提供流程说明。**不要恢复 DSH 页面插件**：`dsh-plugin/` 已于 2026-10-26 删除，旧 `dsh-project-flow` 曾导致 `ui-conversation` web boot 失败。

## 常用命令

```bash
npm run check
node src/cli.ts auto status --json
node src/cli.ts auto next --json
node src/cli.ts auto next --json --yes   # 仅当已确认要跑 gate
node src/cli.ts auto run --json --yes --max-steps=10
```

配置与约定见 `.flow.json`、`gate.json`、`docs/DESIGN.md`。
