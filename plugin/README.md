# project-flow MCP 插件（17 只读 + 4 安全写）

把 project-flow 的日常命令暴露成 DSH MCP 工具。零依赖，Node ≥24。

## 只读工具（可直接调用）

| 工具 | 对应命令 | 说明 |
|---|---|---|
| `flow_version` | `flow version --json` | 版本 + build commit |
| `flow_doctor` | `flow doctor --json` | 配置/启动包/目录/D7 |
| `flow_auto_status` | `flow auto status --json` | 任务流程走到哪一步 |
| `flow_brief` | `flow brief` | 任务书；不写文件 |
| `flow_check_return` | `flow check-return --json [--base]` | 回执 CR-01—CR-12；stderr 的 warning 作为追加 content 块 |
| `flow_score` | `flow score --json` | 16 维加权/封顶/覆盖率 |
| `flow_audit_check` | `flow audit check --json [--strict]` | 审计证据格式/缺失 |
| `flow_audit_score` | `flow audit score --json` | 审计总分/维度分 |
| `flow_audit_status` | `flow audit status --json` | 报告 HEAD 漂移/复核日 |
| `flow_audit_brief` | `flow audit brief --json [--missing]` | 维度任务书/补证清单 |
| `flow_log` | `flow log --json [--stats]` | 运行台账/统计 |
| `flow_evidence_verify` | `flow evidence verify --json` | 索引↔文件一致性 |
| `flow_handoff` | `flow handoff --json` | 交接事实 |
| `flow_lesson_suggest` | `flow lesson suggest --json [--include-kit]` | 经验候选；默认查 operator + project 两源，`include_kit:true` 加启动包第三源 |
| `flow_project_status` | `flow project-status --json --root=<dir>[ --root=<dir>]...` | PF 观测 `project-status.v1` 信封；与 CLI 同一投影核 |
| `flow_document_body` | 内部调用 `plugin/observatory-detail.mjs get --json` | 观测台卡片懒加载详情：只按已索引三元组取安全正文；evidence 仅元数据，敏感名拒绝 |
| `flow_scorecard` | `flow scorecard --json [--root=<id>]...` | 评分卡 `scorecard.v1` 只读信封；与 CLI 同一入口，roots 只接不透明授权根标识 |

- `flow_check_return`：第一个 `content` 块始终是 CLI stdout 的 JSON 报告（可直接 `JSON.parse`）；CLI stderr 有 warning（迁移、范围受限、任务包缺经验检索记录等）时追加第二个 `{type:'text'}` 块，内容为 stderr 原文。无 warning 时只有一块；exit 2 输入错误仍是单块 + `isError`，退出码语义不变。只读第一个 `content` 块的客户端仍能拿到完整报告，warning 透传是附加信息；不要原地拼接两块再 `JSON.parse`。
- `flow_lesson_suggest`：默认检索 operator + project 两源；`include_kit: true` 时 argv 追加 `--include-kit`，CLI 再检索 `.flow.json` 的 `kit.path/06-通用经验`，合计三源。JSON 追加 `includeKit`、`kit` 状态，`entries` 可带 `source=operator|project|kit`。默认（不传或 false）与旧行为一致。
- `flow_document_body`（PF-OBS-01A4）：懒加载详情入口，只在调用时 spawn `plugin/observatory-detail.mjs`（`PROJECT_FLOW_OBS_DETAIL` 可覆盖）；启动、`tools/list` 与其余工具不读取该适配器。参数面为 `doc_id`（必填）/`revision`/`locator`/`snapshot_id`/`project_id`/`batch`/`root`，未知键在 MCP 层返回 `-32602`；适配器信封原样透传，崩溃/缺模块/非信封输出替换为脱敏 `{ok:false,error}`（无栈），其余工具继续服务。判定不复制：正文由适配器经 `flow project-status --json` 解析。
- `flow_project_status`：输入只接受 `root`（非空字符串数组，显式授权根；绝不默认 server cwd）/`limit`（正整数）/`cursor`（不透明游标），其余键在 MCP 层直接返回 JSON-RPC `-32602`。它转调 `flow project-status --json`，**不在本文件复制任何判断**：同一输入快照下与 CLI 深相等（仅墙钟 `asOf`/`worktrees[].observedAt` 允许差），`snapshotId` 与 `nextCursor` 逐字节一致，分页行为相同。第一个 `content` 块即可解析 JSON（成功是 `schema=project-status.v1` 信封，失败是 `{ok:false,error}` 信封 + `isError`，无栈）。扫描只读：白名单读取（`.flow.json`、任务包、回执、`agent-runs.jsonl`），不跟随 symlink，不写文件/Git 索引（测试以调用前后文件摘要、`git status` 与 index 哈希不变证明）；越界根与非法参数拒绝。
- `flow_scorecard`（PF-OBS-01B1）：输入只接受契约 §二 的 `roots`/`role`/`window{from,to}`/`asOf`/`cursor`，其余键（含 `dir`）在 MCP 层返回 JSON-RPC `-32602`；`roots` 必须是宿主经 `FLOW_SCORECARD_ROOTS=id=path,…` 注入集里的**不透明 id**，路径/URL 形态直接拒绝，省略时用全部授权根，绝不默认 cwd。它转调 `flow scorecard --json`，**不在本文件复制任何判断**：同一授权集与同一 `asOf` 下两入口深相等（对冻结 events 材料时完整信封等于 FIX 金本，`snapshotId` 逐字节一致），`cursor` 绑定快照、过期整体失败（无栈）。模型卡来自 `src/core/scorecard-model.ts`、lead 批行来自 `src/core/scorecard-lead.ts`，公共信封/覆盖/分页归 `src/core/scorecard.ts`+`src/commands/scorecard.ts`；扫描只读、不跟随 symlink、无总分/排名/路由权重，未知不当 0。回滚开关 `FLOW_SCORECARD_DISABLE=1` 只禁用本工具与 `flow scorecard`（`flow_project_status` 等既有入口不受影响）；代码层回滚是撤回本条与命令注册。

## 写工具（预览 → 确认）

写工具都要求 `confirm`：

- `confirm:false`（或省略）：只返回 `{dryRun:true, wouldRun:[...]}`，**不执行**；
- 用户明确同意后，再传 `confirm:true` 执行。

| 工具 | 作用 | 关键参数 |
|---|---|---|
| `flow_evidence_add` | 复制文件进证据目录并登记 sha256 | `from`、`topic`、`dir`、`force`、`confirm` |
| `flow_lesson_add` | 把交付记录「本次发现」收进经验台账 | `from`、`ledger`、`dir`、`confirm` |
| `flow_audit_mark` | 写单条审计证据（na/unverified/score 三选一） | `id`、`na`/`unverified`/`score`、`evidence`、`review_by`、`confirm` |
| `flow_evidence_repair` | `evidence verify --fix`：丢缺失索引项、补登孤儿，不删文件 | `dir`、`confirm` |

**不暴露**：`gate`（执行 gate.json 任意命令）、`auto run`、`scaffold`、`audit init`、`index --write`、`brief --out`、`lesson promote --out`。这些用终端 CLI，且需用户明确同意。

## Skill

`skills/project-flow/SKILL.md` 告诉模型什么时候用这些工具、完整流程、角色边界（主会话只做 reviewer/orchestrator、不实现，实现交给子会话 builder/auditor/ops）与安全规则。把 skill 目录接到 DSH 的 `dsh-skill-filesystem`：

```yaml
# ~/.dsh/cordis.patch.yml
- insert:
    - id: project-flow-skill
      name: '@deepseek-ai/dsh-skill-filesystem'
      config:
        providerName: project-flow
        includeDefaultRoots: false
        bundledSkillDir: /Applications/My_everything/dsh/project-flow/skills
```

新开一个会话（或重启 DSH）后在技能列表里选 `project-flow`。临时也可以直接读 `skills/project-flow/SKILL.md`。

## DSH 配置（MCP）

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

编辑前先备份 `cordis.patch.yml`。加载成功后工具名是 `mcp__project_flow__flow_*`。

## 直接跑（不经 DSH）

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | node plugin/mcp-server.mjs
```

## 安全边界

- MCP 默认 cwd 是 project-flow；处理其他项目时每个工具都要传 `dir` 或绝对路径。
- 写工具默认只预览；`confirm:true` 才执行。skill 要求先向用户说明目标与影响。
- `flow_evidence_add` 的 `force` 会覆盖同名证据（CLI 会先备份旧文件，索引失败可回滚）。
- `flow_evidence_repair` 会改索引，不删任何证据文件；哈希/大小不一致不会被“洗白”。
- gate/auto run 仍只在终端，先看 `gate.json`、经用户明确同意再跑。
- 单次 CLI 超时 120s；大仓库的 score/check-return 可能更久，后续可配置。
