---
title: 交付记录 · EXP-MCP-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子会话
last_verified: 2026-10-26
verified_against: a093479 + 未提交工作区
---

# 交付记录：EXP-MCP-01 MCP 经验两库检索与 warning 透传

## 一句话结果

`flow_lesson_suggest` 新增 `include_kit` 并透传 `--include-kit`（MCP 工具数仍 18）；`flow_check_return` 在 CLI stderr 有 warning 时追加第二个 content 块，第一块仍是可解析 JSON；默认行为、无 warning 路径与错误退出码不变，全量 395 条测试通过。

## 变更文件

- `plugin/mcp-server.mjs`（schema 与 argv 透传；新增 flowResult 返回块处理）
- `tests/mcp-server.test.ts`（新增 3 条 MCP 用例）
- `plugin/README.md`
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `CHANGELOG.md`
- `skills/project-flow/SKILL.md`
- `docs/engineering/experience/GEN-EXP-MCP-01.md`（通用经验提案，已脱敏）
- `docs/engineering/tasks/EXP-MCP-01.task.json`（主会话追加 allowed_paths）
- `docs/engineering/tasks/任务书-EXP-MCP-01.md`（主会话同步 allowed_paths）

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| EM1 | 通过 | `flow_lesson_suggest` inputSchema 有 `include_kit`（boolean）；true 时 argv 含 `--include-kit`；临时项目 + kit 的 MCP 调用返回 `includeKit:true`、`kit.state=ok`、`source=project` 与 `source=kit` 两类条目；默认调用无这些字段 |
| EM2 | 通过 | 无 experience 的任务包触发 stderr warning 时返回 2 个 content 块（第一块可 `JSON.parse`，第二块含“警告”与“经验”）；有 experience.note + `--base` 时只有 1 块；exit 2 仍单块 + isError |
| EM3 | 通过 | plugin/README、README、DESIGN、RUNBOOK、CHANGELOG、SKILL 已同步；新增 3 条测试；`npm run check` 与 `npm run docs:check` 退出码 0；未 commit/push |

## 施工自检

- 权限与范围：改动全部在 allowed_paths 内；未碰 `docs/kit/**`、`dsh-plugin/**`；未改任务包 criteria。
- 事务与副作用：MCP server 只改参数映射与返回内容；测试用临时目录，不写工作区；无新增依赖。
- 幂等与并发：MCP 调用无状态；同一输入重复调用输出一致；未改并发/锁路径。
- 拒绝路径：`include_kit` 非布尔返回 -32602；check-return exit 2 维持单块 + isError；CLI 未改。
- 红线自检：未打印堆栈、未 commit/push、未把未验证写成已排除、未改 `docs/kit`。

## 验证证据

先红：实现前运行 `node --test tests/mcp-server.test.ts`，退出码 1，新增用例 2 条失败（`includeKit` 缺失；warning 用例 1 !== 2），其余 7 条通过。

后绿：

- `node --test tests/mcp-server.test.ts` → 退出码 0：tests 9 / pass 9 / fail 0。
- `npm run check` → 退出码 0：`tests 395`、`pass 395`、`fail 0`（typecheck + 全量测试）。
- `npm run docs:check` → 退出码 0：`文档校验通过（启动包 v4.5，工具 0.1.0）`。
- 手工 MCP 协议调用（temp 项目 + kit）：`includeKit:true`、`kitState:"ok"`、`sources:["L-001:project","LESSON-GEN-006:kit"]`；默认调用顶层键只有 `entries/limit/schemaVersion`、条目无 `source`；check-return 返回 `contentBlocks:2`、`firstBlockParses:true`、第二块末行为“警告：任务包没有 experience 记录…”。
- `node src/cli.ts check-return --task=docs/engineering/tasks/EXP-MCP-01.task.json --receipt=docs/engineering/tasks/交付-EXP-MCP-01.md --base=HEAD --json` → 退出码 0：`ok:true`、`summary.errors=0`、`summary.warnings=0`。

## 未验证

- DSH 运行中的 MCP 客户端仍加载会话启动时的旧 server 进程，未重启 DSH 实测多 content 块渲染；只按协议断言（第一块完整、第二块附加）。只读第一块的客户端会忽略 warning，但不影响报告解析。
- 未在 Windows/Linux 上跑 MCP stdio 用例；本机 macOS + Node 24.14.1。
- 未跑 gate（按边界不跑正常 gate），未做证据归位/交接。

## 本次发现

1. 触发信号：MCP 包装器只取 CLI stdout，stderr 的 warning 被丢弃；两库检索只有 CLI 旗标。
   - 一句话结论：CLI stdout 是机器契约时，MCP 应把 stderr warning 放追加 content 块并固定第一块为 stdout，新布尔参数只透传且默认路径零变化。
   - 证据：`plugin/mcp-server.mjs`、`tests/mcp-server.test.ts`；先红 2 条后绿 9 条；手工协议调用两块可解析。
   - 适用范围：`plugin/mcp-server.mjs` 的只读工具；其他 stderr 有 warning 的包装器可复用 flowResult 模式。
   - 失效条件：DSH MCP 客户端只接受单块或拼接所有 content 块；或 CLI warning 改为 JSON 字段。
   - 复核日期：2026-11-26。
2. 触发信号：派单 prompt 要求通用经验另写 GEN 文件，但任务包 allowed_paths 未含 `docs/engineering/experience/**`。
   - 一句话结论：派单前先对齐 allowed_paths 与 prompt 要求的交付物路径，否则子会话只能不落盘或越界。
   - 证据：本任务主会话后续追加 allowed_paths 后 GEN 才可落盘；CR-04/CR-12 会拦未授权路径。
   - 适用范围：所有含经验提案要求的任务派单。
   - 失效条件：流程工具能从 prompt 自动补齐 allowed_paths，或复核阶段统一扩路径。
   - 复核日期：2026-11-26。

## 经验系统交付检查

- 采用：LESSON-GEN-001（临时项目 + 正反用例证明 `--include-kit` 确实到达 CLI、默认调用不变）；LESSON-GEN-006（schema、README、DESIGN、RUNBOOK、SKILL 用同一套参数与返回块约定）；LESSON-GEN-013（先红后绿：先证明新用例会红，再验证 warning 正反路径）。
- 未采用：无。
- 新增：见 `## 本次发现` 第 1 条（项目经验）；通用脱敏提案 `docs/engineering/experience/GEN-EXP-MCP-01.md`（来源 SRC-002）。第 2 条为流程知识候选，待主会话决定是否提案。
