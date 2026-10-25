# project-flow MCP 插件（只读）

把 project-flow 的六个只读命令暴露成 DSH MCP 工具。零依赖，Node ≥24。

## 工具

| 工具 | 对应命令 | 说明 |
|---|---|---|
| `flow_version` | `flow version --json` | 版本 + JSON schemaVersion |
| `flow_doctor` | `flow doctor --json` | 配置/启动包/目录自检 |
| `flow_brief` | `flow brief` | 生成任务书；不写文件 |
| `flow_check_return` | `flow check-return --json [--base]` | 回执形式检查；可对照实际 diff |
| `flow_score` | `flow score --json` | 16 维加权/封顶/覆盖率 |
| `flow_handoff` | `flow handoff --json` | 交接事实 + gate 适用性 |
| `flow_lesson_suggest` | `flow lesson suggest --json` | 经验候选检索 |

**不暴露写操作**：`gate`（执行命令）、`evidence add`、`lesson add`、`scaffold`、`index` 仍需在终端显式运行。

## DSH 配置

在 `~/.dsh/cordis.patch.yml` 追加（路径改成你的仓库绝对路径）：

```yaml
# --- project-flow mcp managed (auto-generated; do not edit) ---
- insert:
    - id: mcp-project-flow
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: project_flow
        transport: stdio
        command: /usr/local/bin/node
        args:
          - /ABS/PATH/project-flow/plugin/mcp-server.mjs
        cwd: /ABS/PATH/project-flow
# --- end project-flow mcp managed ---
```

编辑前先备份 `cordis.patch.yml`。DSH profile 是 `patchReload: live` 时会热加载；否则重启 DSH。
加载成功后工具名是 `mcp__project_flow__flow_version` 等。

## 直接跑（不经 DSH）

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | node plugin/mcp-server.mjs
```

用官方 SDK 客户端连接也可（见 `tests/mcp-server.test.ts` 的原始 JSON-RPC 方式）。

## 安全边界

- 只读：`brief` 不带 `--out`；不调用 `gate/evidence/lesson add`。
- 工作目录：MCP server 的 `cwd` 是项目根；工具参数可给绝对路径。
- 输出：成功 JSON 带 `schemaVersion=1`；失败文本为 CLI 的错误信封。
- 超时：单次 CLI 120s；大仓库的 `score`/`check-return` 可能更久，后续可配置。
