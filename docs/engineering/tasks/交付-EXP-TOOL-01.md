---
title: 交付记录 · EXP-TOOL-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子会话（builder）
last_verified: 2026-10-26
verified_against: 4e72342（HEAD）+ 工作区（未提交）
---

# 交付记录 · EXP-TOOL-01 经验回路工具化

## 一句话结果

`lesson suggest --include-kit` 已能同时检索项目台账与启动包 `06-通用经验` 并合并限流、`experience.note` 已进入任务书 `## 经验`、`check-return` 已对缺失检索记录给 stderr warning；`npm run check` 392/392 全绿。

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| ET1 | 通过：`--include-kit` 读 `.flow.json` 的 `kit.path/06-通用经验/README.md` 条目表，条目带 `source=project|kit`；两库各取候选后按分数合并（同分项目优先）、按 `source:id` 去重、`--limit` 合并后生效；kit 未配置/目录/README 缺失/空表时 stderr 警告 + JSON `kit.state/reason`，project 结果仍返回；默认模式与旧 JSON 字段逐字不变 | 新增 `tests/lesson-suggest-core.test.ts` S-C7—S-C10、`tests/lesson-suggest.test.ts` E1 四例；真实命令见下 |
| ET2 | 通过：任务包 `experience.note` 解析为检索记录；`brief` 先渲染 `### 检索记录` 再列 candidates/rejected；无 candidates 但有 note 时写“未注入候选。”而非“无命中”；note 缺失/空白保持旧“无命中” | 新增 `tests/brief-core.test.ts` 4 例、`tests/brief.test.ts` B4b/B4c；真实任务书输出见下 |
| ET3 | 通过（复核加严）：任务包 `experience` 记录为空——`candidates`/`rejected`/`added` 都缺失或空数组、`note` 缺失或空白——时，check-return 在 stderr 末尾追加 warning；任一字段非空即算查过库（候选全被 rejected 也算），findings/summary/退出码不变。先红后绿见下 | `tests/check-return.test.ts` E3 两例（含 only rejected/only added 正反用例）、`tests/check-return-core.test.ts` 命令层两例；`tests/task-package.test.ts` F3 期望适配 |
| ET4 | 通过：README/DESIGN/RUNBOOK/CHANGELOG/SKILL/AGENTS 已同步；`npm run check` exit 0（392 条）；`npm run docs:check` exit 0；未 commit/push | 见验证证据 |

## 变更文件

- `src/cli.ts`
- `src/commands/lesson.ts`
- `src/commands/check-return.ts`
- `src/core/lesson.ts`
- `src/core/brief.ts`
- `tests/lesson-suggest-core.test.ts`
- `tests/lesson-suggest.test.ts`
- `tests/brief-core.test.ts`
- `tests/brief.test.ts`
- `tests/check-return.test.ts`
- `tests/check-return-core.test.ts`
- `tests/task-package.test.ts`
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `CHANGELOG.md`
- `skills/project-flow/SKILL.md`
- `AGENTS.md`
- `docs/engineering/experience/GEN-EXP-TOOL-01.md`
- `docs/engineering/tasks/EXP-TOOL-01.task.json`
- `docs/engineering/tasks/任务书-EXP-TOOL-01.md`

## 验证证据

**先红（实现前，均为真实子进程/测试失败）：**

- ET1：`node --test tests/lesson-suggest.test.ts` → exit 1；E1 用例 `2 !== 0`（`--include-kit` 未实现，CLI 退出 2），帮助文本缺该旗标。
- ET2：`node --test --test-name-pattern="note 解析为检索记录" tests/brief-core.test.ts` → exit 1；`actual: undefined` vs 期望 note 文本（note 未解析）。
- ET3：`node --test --test-name-pattern="任务包没有 experience" tests/check-return.test.ts` → exit 1；stderr 只有“未提供 --base…范围受限”，无检索记录 warning。
- ET3 复核加严：先补“只有 rejected / 只有 added”用例，`node --test --test-name-pattern="E3 有任意记录" tests/check-return.test.ts` → exit 1；只有 rejected 时 stderr 误报“没有 experience.candidates/note”（判据过窄）。
- 连带影响：`node --test tests/task-package.test.ts` → exit 1；F3 的 warning 行数 `7 !== 6`（新 warning 已触发，旧断言未适配）。

**后绿（实现后）：**

- `node --test tests/lesson-suggest.test.ts tests/brief-core.test.ts tests/brief.test.ts tests/check-return.test.ts` → exit 0，74/74。
- `npm run check` → exit 0；`tests 392 / pass 392 / fail 0`。
- `npm run docs:check` → exit 0，输出“文档校验通过（启动包 v4.5，工具 0.1.0）”。
- `node src/cli.ts lesson suggest --tag=门禁 --include-kit --json` → exit 0；`entries[0].id=LESSON-GEN-013`、`source=kit`、`kit.state=ok`、`entries=14`；stderr 警告“项目台账不存在…只检索启动包通用经验”。
- `node src/cli.ts brief --task=docs/engineering/tasks/EXP-TOOL-01.task.json` → exit 0；`## 经验` 内 `### 检索记录` 先出现，随后才是 LESSON-GEN-001/006/013。
- F3 适配：`tests/task-package.test.ts` 只改期望 6→7，保留“5 条顶层优先 + 1 条范围受限”断言，并新增第 7 行含「没有 experience 记录」「candidates/rejected/added/note」「经验检索记录」的显式断言；`npm test` 全绿。
- `node src/cli.ts check-return --task=docs/engineering/tasks/EXP-TOOL-01.task.json --receipt=docs/engineering/tasks/交付-EXP-TOOL-01.md --base=HEAD --json` → exit 0；`{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}`（任务包有 note/candidates，未触发检索记录 warning）。

## 复核修正

1. **ET3 判据加严**：`experience.rejected` / `experience.added` 非空也证明主会话查过库，原实现只认 candidates/note，候选全被否时会误报。先补“只有 rejected / 只有 added 不警告”用例并确认红（`E3 有任意记录` exit 1，stderr 误报），再改 `hasExperienceRecord` 为四个等价字段任一非空即算记录；warning 文案同步为“任务包没有 experience 记录（candidates/rejected/added/note 都为空或缺失）”。`tests/check-return.test.ts`、`tests/check-return-core.test.ts`、`tests/task-package.test.ts` F3 与 README/DESIGN/RUNBOOK/SKILL/AGENTS/CHANGELOG 已同步。
2. **通用提案去标识**：`docs/engineering/experience/GEN-EXP-TOOL-01.md` 标题改为通用名“LESSON-GEN 候选：新增全局警告前先盘点精确输出断言”，正文去掉任务 ID/项目名/仓库路径，来源指针改为匿名 `SRC-001（内部项目，已脱敏）`；文件路径保留（项目内提案文件名），内容按可随启动包走的通用摘要重写，未改 `docs/kit`。

## 未验证

- 未在第二个真实项目验证 `06-通用经验` README 的其他表格形态（当前只解析 4 列 `ID/主题/使用时机/成熟度` 顺序固定的表格行；列序或列数变化会解析不到条目，但会给可见警告，不会静默）。
- 未在 Windows/Linux 验证路径分隔与临时目录行为。
- MCP `flow_lesson_suggest` 未暴露 `--include-kit`（`plugin/**` 为非目标/禁改区），本次只做 CLI；通用库检索的 MCP 形态未验证。
- 未跑 `gate`（按任务边界不执行 `gate.json`）；未 commit/push。

## 本次发现

- 触发信号：给 `check-return` 新增“缺经验检索记录”warning 时，既有集成测试对 stderr 精确行数（恰好 6 行）与冻结的 check-return JSON summary 契约同时构成约束；复核又发现判据只认 candidates/note，候选全被 rejected 时会误报。
- 一句话结论：新增非阻断 warning 前先定输出通道并盘点精确断言；判据要覆盖所有等价证据字段（candidates/rejected/added/note 任一非空即算查过库），先红后绿，能补测试数据就不改旧断言，必须改时只 +1 总数并显式断言新增行。
- 证据：`src/commands/check-return.ts`（`hasExperienceRecord` 四字段判据；warning 走 `result.warnings`，不进 `checkAll`）、`tests/check-return.test.ts` E3（only rejected/only added 正反用例）、`tests/check-return-core.test.ts`、`tests/task-package.test.ts` F3（7 行断言）、`tests/json-contract.test.ts`（summary 契约仍为 warnings=0）。
- 适用范围：所有带“精确输出断言/冻结 JSON 契约”、且用多个等价字段表示“已做过某事”的 CLI、库、服务；尤其 warning/诊断类新增输出。
- 失效条件：JSON 契约升版允许新增计数字段，或测试断言改为语义匹配/不精确行数；记录 schema 合并或删除等价字段时重估。
- 复核日期：2026-11-26。

## 经验系统交付检查

- **采用**：LESSON-GEN-001（复核发现的 rejected/added 判据缺口先补用例确认红，再改实现；四字段正反用例独立覆盖，避免测试空转）；LESSON-GEN-006（warning 文案与文档单一来源：`hasExperienceRecord` 判据、回执、README/DESIGN/RUNBOOK/SKILL/AGENTS 同步同一措辞，`brief` 只派生渲染 note）；LESSON-GEN-013（ET3 warning 先红后绿；F3 不弱化旧断言，只 +1 并追加“新行是什么”的显式断言）。
- **未采用**：无（三条均采用）。
- **新增**：见 `## 本次发现` 第 1 条（项目经验六字段）；通用提案另写 `docs/engineering/experience/GEN-EXP-TOOL-01.md`（标题/来源已去标识为 `SRC-001（内部项目，已脱敏）`，只提案，不改 `docs/kit`）。
