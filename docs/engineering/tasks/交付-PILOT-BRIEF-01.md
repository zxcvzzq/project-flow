---
title: 交付记录 · PILOT-BRIEF-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子会话
last_verified: 2026-10-26
verified_against: HEAD 1e968ed + 未提交工作区
---

# 交付记录：PILOT-BRIEF-01 派单前经验提醒

## 一句话结果

CLI `brief` 在任务包 `experience` 的 `candidates`/`rejected`/`added` 全空且 `note` 空白时，于 stderr 追加一条 warning（exit 0、任务书照常输出、warning 不进 Markdown）；MCP `flow_brief` 把 stderr warning 作为第二个 content 块透传，第一块仍是任务书 Markdown；工具数仍 18，全量 400 条测试通过。

## 变更文件

- `src/commands/brief.ts`（缺 experience 记录判定与 warning）
- `plugin/mcp-server.mjs`（flowResult 对 flow_brief 追加第二个 content 块）
- `tests/brief.test.ts`（新增 3 条：缺失/全空/空白 note、任一记录非空、跨入口一致性）
- `tests/mcp-server.test.ts`（新增 2 条：flow_brief 双块、有 note 单块）
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `CHANGELOG.md`
- `skills/project-flow/SKILL.md`
- `AGENTS.md`
- `docs/engineering/experience/GEN-PILOT-BRIEF-01.md`（通用经验提案，已脱敏，来源 SRC-003）
- `docs/engineering/tasks/PILOT-BRIEF-01.task.json`（主会话提供；未改内容）
- `docs/engineering/tasks/任务书-PILOT-BRIEF-01.md`（主会话生成；未改内容）

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| PB1 | 通过 | 无 `experience`、三个空数组、空白 `note` 三种输入均 exit 0、stderr 恰一条 warning、任务书仍含标题/经验节/验收判据/交付方式；`candidates`/`note`/`rejected`/`added` 任一非空时 stderr 为空；warning 不出现在 stdout；跨入口一致性用例证明 `brief` 与 `check-return` 对同一无记录任务包都 warning 且点名同一字段集与 `06-通用经验` |
| PB2 | 通过 | MCP `flow_brief` 对无记录任务包返回 2 个 content 块（第一块含任务书标题与 `## 经验`，第二块含“没有 experience 记录/经验/检索/06-通用经验”）；有 `experience.note` 时只返回 1 块；exit 2 输入错误仍单块 + `isError`；工具清单仍 18 个，其他工具返回未改 |
| PB3 | 通过 | README/DESIGN/RUNBOOK/CHANGELOG/SKILL/AGENTS 已同步；`npm run check` exit 0（400/400）、`npm run docs:check` exit 0、目标测试 exit 0；未 commit/push；未新增依赖 |

## 施工自检

- 权限与范围：改动全部在 `allowed_paths` 内；未碰 `docs/kit/**`、`dsh-plugin/**`；未改任务包 criteria；未改任务包/任务书内容。
- 事务与副作用：`brief` 只追加非致命 warning，不写文件、不改退出码；MCP 只改返回块组装，不新增工具/命令；测试用临时目录。
- 幂等与并发：同一输入重复运行 stdout/stderr 一致；未改锁、写文件与并发路径。
- 拒绝路径：任务包非法仍 exit 2、单块错误信封；`brief` 无 `--out` 时不写文件；`flowResult` 的 exit 2 单块 + `isError` 语义保留。
- 红线自检：未打印堆栈、未 commit/push、未把未验证写成已排除、未改 `docs/kit`、未跑正常 gate。

## 验证证据

先红：实现前运行 `node --test tests/brief.test.ts tests/mcp-server.test.ts`，exit 1；2 条新用例失败（B4d：stderr 缺少 warning；MCP `flow_brief`：content 块 1 个，期望 2 个），其余 30 条通过。跨入口用例（B4f）在实现后才补入，未单独记录其实现前红；其 brief 侧断言与 B4d 同因（缺少 warning）。

后绿：

- `node --test tests/brief.test.ts tests/brief-core.test.ts tests/mcp-server.test.ts` → exit 0：tests 49 / pass 49 / fail 0。
- `npm run check` → exit 0：typecheck 通过；`tests 400`、`pass 400`、`fail 0`。
- `npm run docs:check` → exit 0：`文档校验通过（启动包 v4.5，工具 0.1.0）`。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PILOT-BRIEF-01.task.json --receipt=docs/engineering/tasks/交付-PILOT-BRIEF-01.md --base=HEAD --json` → exit 0：ok:true、summary.errors=0、summary.warnings=0。
- `node src/cli.ts lesson add --from=docs/engineering/tasks/交付-PILOT-BRIEF-01.md --ledger=.scratch/pilot-ledger.md` → exit 0：`已收录 L-001：跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。`（`.scratch/pilot-ledger.md` 为复核用临时台账，已在 `.gitignore` 中，不纳入交付变更；验证后已清理，便于复核用同一命令重跑。）
- 测试断言：无记录任务包 exit 0，stderr 一行 warning，stdout 含任务书标题与 `## 经验`；有 `note` 时 stderr 为空；warning 不出现在 stdout/第一块。

## 未验证

- 未重启 DSH 运行中的 MCP 客户端实测真实客户端对第二个 content 块的渲染；只按 MCP 协议断言（第一块任务书、第二块 warning）。
- 未在 Windows/Linux 跑 MCP stdio 与 brief 用例；本机 macOS + Node 24.14.1。
- 按边界未跑正常 gate、未做证据归位/交接。
- 重复判定仍在：`brief` 与 `check-return` 各有一份 experience 记录判据（本次未改 `check-return` 路径），靠跨入口一致性用例防漂移，尚未抽共享纯函数。
- 未验证真实项目全套 `auto next/run` 行为；仅跑目标测试、check、docs:check 与 check-return。

## 本次发现

- 触发信号：同一“experience 是否已检索”判定需前移到 `brief`，但 `check-return` 已有等价判定且不在本次允许路径内。
- 一句话结论：跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- 证据：`tests/brief.test.ts` 的跨入口用例（同一任务包在 `brief` 与 `check-return` 都产出 warning，且都点名 `candidates/rejected/added/note` 与 `06-通用经验`）；先红后绿记录见上。
- 适用范围：同一规则在派单/提交、CLI/包装器等多个入口生效，且各入口独立实现判定时。
- 失效条件：入口已共享同一纯函数或协议字段；或只剩一个入口。
- 复核日期：2026-11-26。

## 经验系统交付检查

- 采用：LESSON-GEN-001（先证明新用例会红，再验证无记录/有记录正反路径与跨入口一致）；LESSON-GEN-006（`experience` 字段是唯一权威输入：任务书经验节、CLI warning、MCP 第二块都从同一字段派生，文档只写一套行为）；LESSON-GEN-013（先证明 missing 输入会让 guard 变红，再验证有记录时不误报、任务书仍生成）。
- 未采用：无。
- 新增：采用 `## 本次发现` 的项目经验（跨入口判定重复与一致性测试）；通用脱敏提案 `docs/engineering/experience/GEN-PILOT-BRIEF-01.md`（来源 SRC-003）。
- 说明：warning 不写进 Markdown 任务书/第一块 content 的实践已落在 `tests/brief.test.ts` 与 `tests/mcp-server.test.ts` 断言中，不作为独立经验收录。
