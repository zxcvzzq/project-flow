---
title: 交付记录 CLEAN-PLUGIN-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工 agent（DeepSeek）
last_verified: 2026-10-26
verified_against: 0f6d5d1 + 工作区（清理未提交）
risk: L1
---

# 交付记录：CLEAN-PLUGIN-01 删除页面插件死代码

## 一句话结果

删掉已停止、从未安装、且会导致 `ui-conversation` web boot 失败的 `dsh-plugin/` 页面插件 5 个文件；保留当前在用的 `plugin/mcp-server.mjs`（MCP）与 `skills/project-flow/SKILL.md`（skill）；README/AGENTS/DESIGN/CHANGELOG 同步为“只走 MCP + skill”。

## 变更文件

- `dsh-plugin/README.md`（删除）
- `dsh-plugin/client.js`（删除）
- `dsh-plugin/cordis.patch.yml`（删除）
- `dsh-plugin/lib/index.js`（删除）
- `dsh-plugin/package.json`（删除）
- `README.md`
- `AGENTS.md`
- `CHANGELOG.md`
- `docs/DESIGN.md`
- `docs/engineering/tasks/CLEAN-PLUGIN-01.task.json`
- `docs/engineering/tasks/任务书-CLEAN-PLUGIN-01.md`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| CP1 | 通过 | `git rm -r dsh-plugin` 删除 5 个文件；README/AGENTS/DESIGN/CHANGELOG 改为“页面插件已删除、只走 MCP + skill”；`plugin/` 与 `skills/` 保留 |
| CP2 | 通过 | `npm run check` 371/371；`npm run docs:check` 通过；`audit check --strict` 0 缺失；`dsh-plugin` 目录不存在；剩余引用只在历史审查/历史交付记录与本次任务文件中 |

## 验证证据

### 先红（清理前状态）

- 删除前 `git ls-files dsh-plugin` 有 5 个文件：README、client.js、cordis.patch.yml、lib/index.js、package.json；它已从 profile 取消选择，没有任何运行入口。
- `node src/cli.ts audit status --json` → exit 1：报告 `verified_against=1461d9a`，当前 HEAD `0f6d5d1`，drift=true（HEAD 口径的预期提示）。
- 历史审查记录：该页面插件注册后 `@deepseek-ai/dsh-client-ui-conversation: failed`，聊天 UI 起不来；已从 profile 移除。

### 后绿（删除后）

- `npm run check` → exit 0；371/371。
- `npm run docs:check` → exit 0；启动包 v4.5、工具 0.1.0。
- `node src/cli.ts audit check --strict --json` → exit 0；`total=105, provided=105, missing=[], coverage=1`。
- `test ! -d dsh-plugin` → 目录已不存在。
- `plugin/mcp-server.mjs` 与 `skills/project-flow/SKILL.md` 仍在；MCP + skill 是当前唯一接入方式。
- 仓库内 `dsh-plugin` 的剩余引用：`docs/DESIGN.md`（历史说明 + 已删除结论）、`docs/engineering/review/审查-PLUGIN-02-2026-10-25.md`（历史审查）、`docs/engineering/tasks/DSH-INT-01.*` 与 `交付-DSH-INT-01.md`（历史任务禁改路径）、本次 CLEAN 任务文件。没有活代码引用。

## 未验证

- **profile 墓碑未删**：`~/.dsh/profiles/desktop/package.json` 的 `desktopNextDeselectedBundles` 仍有 `dsh-project-flow`；这是 DSH 的“不选”记录，不是代码，留着防止被重新选中；已确认 `~/.dsh/profiles/desktop/node_modules/dsh-project-flow` 不存在。
- **CI 未在本次清理后重跑**：清理只删死代码 + 改文档，本地 371/371；推送后需看 GitHub Actions。
- **历史记录未改写**：`审查-PLUGIN-02` 与 DSH-INT 回执保留当时的 `dsh-plugin` 引用，属于历史证据；没有删。
- **未在 Windows/Linux 验证**：与本次清理无关，但仓库仍只在本机 macOS 验证。

## 本次发现

- 触发信号：DSH 已改为 MCP + skill，但仓库里还留着页面插件源码，容易被误认为当前交付形态，也容易被重新安装。
- 一句话结论：**删代码比写“不要装”更有效**；历史原因留在 DESIGN 与审查记录里，不再留可执行入口。
- 证据：`git rm` 输出、`npm run check` 371/371、`docs:check`。
- 适用范围：所有已经切换接入形态、旧实现仍留在仓库的项目。
- 失效条件：如果未来要恢复页面插件，应从 git 历史取回并先修 `ui-conversation` 兼容问题，不要直接恢复旧包。
- 复核日期：2027-01-31。

## 建议

把 profile 里的 `desktopNextDeselectedBundles` 墓碑也清掉（可选，不影响运行）；下次 DSH 重启后确认技能与 MCP 工具仍正常。

## 经验系统交付检查

- 适用经验：无命中。
- 采用/未采用：未采用。
- 新增经验/知识/规则候选：接入形态切换后，旧实现应删除可执行代码，只在设计/审查记录里保留原因；否则“不要装”的文档挡不住误装。
