---
title: 交付记录 · POLISH-EXP-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子会话
last_verified: 2026-10-26
verified_against: 35d67d2 + 未提交工作区
---

# 交付记录：POLISH-EXP-01 经验判据共享 + 本次发现六字段 warning

## 一句话结果

`brief` 与 `check-return` 的经验记录判据已收敛到 `src/core/experience.ts` 的共享纯函数；`check-return` 对 `## 本次发现` 非“无/无新增”且非六字段 `- 字段：值` 的内容追加 stderr warning（提示 `lesson add` 会失败），退出码/findings/summary 不变；新增 8 条共享判据单测与 2 条 CLI 集成用例，全量 410 条测试通过。

## 变更文件

- `src/core/experience.ts`（新建：共享判据与六字段判定纯函数）
- `src/commands/brief.ts`（删除本地判据，改调共享函数）
- `src/commands/check-return.ts`（删除本地判据；新增六字段 warning）
- `tests/experience.test.ts`（新建：共享判据正反/类型边界 8 条）
- `tests/check-return.test.ts`（新增 E4/E5：编号列表/缺字段/英文冒号/无新增，findings 不变）
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `CHANGELOG.md`
- `skills/project-flow/SKILL.md`
- `AGENTS.md`
- `docs/engineering/experience/GEN-POLISH-EXP-01.md`（通用经验提案，已脱敏，来源 SRC-004）
- `docs/engineering/tasks/POLISH-EXP-01.task.json`（主会话新建；allowed_paths 已追加 experience 提案目录）
- `docs/engineering/tasks/任务书-POLISH-EXP-01.md`（主会话新建；同步允许路径）

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| PE1 | 通过 | 判据只在 `src/core/experience.ts`：`candidates`/`rejected`/`added` 任一非空数组或 `note` 非空白即算有记录；`brief` 传解析后对象、`check-return` 传原始 JSON；`tests/experience.test.ts` 8 条与既有 B4d/B4e/B4f、E3 全绿 |
| PE2 | 通过 | E4/E5 先红后绿；编号列表/缺字段/空值 → stderr warning（含 `lesson add 会失败`、`- 字段：值`）；六字段齐全/英文冒号/无/无新增 → 不 warning；退出码 0、JSON `summary` 与 `findings` 不变 |
| PE3 | 通过 | README/DESIGN/RUNBOOK/CHANGELOG/SKILL/AGENTS 已同步共享判据、六字段 warning 与 `lesson add` 格式；`npm run check` 410/410、`docs:check`、`check-return --base=HEAD` 均 exit 0；未 commit/push |

## 施工自检

- 权限与范围：改动全部在 allowed_paths 内；未碰 `docs/kit/**`、`dsh-plugin/**`；未改任务包 criteria。
- 事务与副作用：只新增一个纯函数模块并替换两处本地实现；测试全部用临时目录/子进程，不写工作区其它文件；无新增依赖、未新增/删 MCP 工具。
- 幂等与并发：共享函数无状态、同输入同输出；warning 只追加 stderr，重复运行不写文件；未改锁/并发路径。
- 拒绝路径：任务包/回执输入错误仍 exit 2；`--json` 下 warning 不混入 stdout；`## 本次发现` 缺节仍由 CR-11 报 error，六字段 warning 不改 findings。
- 红线自检：未打印堆栈、未 commit/push、未改 `docs/kit`、未把未验证写成已排除。

## 验证证据

先红：

- PE1：实现前运行 `node --test tests/experience.test.ts`，退出码 `1`：`ERR_MODULE_NOT_FOUND: src/core/experience.ts`，8 条用例未启动。
- PE2：实现前运行 `node --test --test-name-pattern="E4|E5" tests/check-return.test.ts`，退出码 `1`：E4、E5 各失败 1 条，stderr 只有旧的“范围受限”warning，未出现六字段 warning。

后绿：

- `node --test tests/experience.test.ts tests/brief.test.ts tests/check-return.test.ts tests/check-return-core.test.ts tests/task-package.test.ts` → 退出码 `0`：tests 85 / pass 85 / fail 0。
- `npm run check` → 退出码 `0`：typecheck + `ℹ tests 410`、`ℹ pass 410`、`ℹ fail 0`。
- `npm run docs:check` → 退出码 `0`：`文档校验通过（启动包 v4.5，工具 0.1.0）`。
- `node src/cli.ts check-return --task=docs/engineering/tasks/POLISH-EXP-01.task.json --receipt=docs/engineering/tasks/交付-POLISH-EXP-01.md --base=HEAD --json` → 退出码 `0`：`ok:true`、`summary.errors=0`、`summary.warnings=0`，stderr 无 warning。
- `lesson add` 收录：`node src/cli.ts lesson add --from=docs/engineering/tasks/交付-POLISH-EXP-01.md --ledger=<临时目录>/经验台账.md` → 退出码 `0`，输出“已收录 L-001：…”，证明 `## 本次发现` 的六字段 `- 字段：值` 可被收录；同一命令对编号列表回执 → 退出码 `1`（缺字段），与 warning 提示一致。

## 未验证

- 未在 Windows/Linux 运行；本机 macOS + Node 24.14.1。
- 未跑正常 gate（按任务边界），未做证据归位/handoff。
- 未验证 DSH 运行中的 MCP 客户端对新增 warning 的展示；MCP 代码未改，warning 仍走第二个 content 块。
- `## 本次发现` 缺节时只由 CR-11 报 error，未额外加六字段 warning（warning 只覆盖“节存在但内容不合格式”）。

## 本次发现

- 触发信号：同一经验记录判据在 `brief` 与 `check-return` 各写一份；回执 `## 本次发现` 格式不合 `lesson add` 要求时，要到收录步骤才报错。
- 一句话结论：把判据收敛到接受 unknown 的共享纯函数，并让非阻断格式 warning 复用 `lesson add` 的字段/列表/占位口径，用正反用例同时锁住“会红/不会红”。
- 证据：`tests/experience.test.ts:1`、`tests/check-return.test.ts:535`；先红 exit 1、后绿 exit 0 见 `## 验证证据`。
- 适用范围：同一判据被多个命令入口复用，或需要在收录/导入前提醒下游会失败的场景。
- 失效条件：`lesson add` 的字段名/列表符号/占位词变化，或两个入口输入形态合并为同一模型。
- 复核日期：2026-11-26。

## 经验系统交付检查

- 采用：L-001（先加同一输入的一致性测试再抽共享纯函数；落点 `src/core/experience.ts`、`tests/experience.test.ts`，既有 B4d/B4e/B4f、E3 未弱化）；LESSON-GEN-006（判据单一来源：`brief`/`check-return` 共用 `hasExperienceRecord`，六字段清单复用 `LESSON_FIELDS`）；LESSON-GEN-013（先写会红的 E4/E5 与单测，再实现 warning；同时验证“无/无新增/六字段齐全”不红）。
- 未采用：无（三条候选全部采用，无拒绝）。
- 新增：见 `## 本次发现` 1 条（项目经验）；通用脱敏提案 `docs/engineering/experience/GEN-POLISH-EXP-01.md`（来源 SRC-004，内部项目已脱敏）；无其他新增。
