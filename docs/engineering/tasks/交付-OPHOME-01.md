---
title: 交付记录 · OPHOME-01
doc_type: task
status: READY_FOR_REVIEW
owner: 施工子会话
last_verified: 2026-10-28
verified_against: f233298 + 未提交工作区
risk: L2
---

# 交付记录：OPHOME-01 操作者 home 与跨项目经验库

## 一句话结果

新增 `FLOW_HOME` 纯函数解析与操作者台账 `$FLOW_HOME/experience/ledger.md`（`OP-xxx`），`lesson` 的收录/检索/列表/晋级支持 operator/project/kit 三源；`lesson add` 默认写操作者库并做写前脱敏，`suggest` 默认合并操作者 + 项目，`doctor` 增加 D8 home 检查；全量 450 条测试通过。

## 变更文件

- `src/core/home.ts`（新增：FLOW_HOME 解析、操作者路径约定）
- `src/core/sanitize.ts`（新增：六字段脱敏扫描）
- `src/core/lesson.ts`（L-/OP- 前缀解析、三源合并、提案来源域、JSON 字段）
- `src/commands/lesson.ts`（add/list/suggest/promote 三源编排、脱敏、锁与原子写）
- `src/commands/doctor.ts`（D8 home 检查与 home JSON 字段）
- `src/cli.ts`（--to、--allow-unsafe、--source、帮助与退出码）
- `tests/home.test.ts`（新增）
- `tests/sanitize.test.ts`（新增）
- `tests/lesson.test.ts`
- `tests/lesson-core.test.ts`
- `tests/lesson-suggest.test.ts`
- `tests/lesson-suggest-core.test.ts`
- `tests/doctor.test.ts`
- `tests/doctor-gate.test.ts`
- `tests/json-contract.test.ts`
- `tests/mcp-server.test.ts`
- `README.md`
- `docs/DESIGN.md`
- `docs/RUNBOOK.md`
- `AGENTS.md`
- `skills/project-flow/SKILL.md`
- `CHANGELOG.md`
- `docs/engineering/experience/GEN-OPHOME-01.md`（通用经验提案，已脱敏）
- `docs/engineering/tasks/OPHOME-01.task.json`
- `docs/engineering/tasks/任务书-OPHOME-01.md`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| H1 | 通过 | `resolveFlowHome` 纯函数、env/homedir 可注入；显式优先、`~/` 展开、缺省 `~/.project-flow`；空值/相对路径 exit 2 并点名 FLOW_HOME；解析不建目录（`tests/home.test.ts` 8 条；手工命令见下）。 |
| H2 | 通过 | 操作者库固定 `$FLOW_HOME/experience/ledger.md`；首次 add 才建目录与 `# 操作者经验台账` 表头；OP-001 起递增；锁 + 原子写；`parseLedger`/`nextLessonId` 共享前缀判据，L- 旧用例全绿。 |
| H3 | 通过 | `add` 默认 operator，`--to=project` 写项目台账，非法 `--to` exit 2；显式 `--ledger` 未给 `--to` 时按 project 处理（保留旧用法），只有 `--to=operator` + `--ledger` 冲突 exit 2；重复内容哈希 exit 1（`tests/lesson.test.ts` OP1—OP3、OP11）；写入失败无半条/临时文件/残留锁。 |
| H4 | 通过 | 六字段扫描绝对路径、Windows 盘符路径、IPv4（127.0.0.1 除外）、邮箱、非本地 URL、16 位以上 hex/UUID；命中逐条列出 exit 1，`--allow-unsafe` 打印「未脱敏，待复核」；项目收录不扫描；中文/技术词不误伤（`tests/sanitize.test.ts`、OP4—OP6）。 |
| H5 | 通过 | `suggest` 默认合并 operator + project，`--include-kit` 加 kit；每条 `source`；去重、同分 operator→project→kit、limit 合并后生效；操作者库缺失为 JSON `operator{state,path,entries}`、损坏/不可读按读取/解析错误 exit 2（与项目台账一致）、hit 带来源（`tests/lesson-suggest*.test.ts` S-OP1—S-OP3、S-C13/S-C14）。 |
| H6 | 通过 | `list --source=operator|project|all`（缺省 all），人类输出 `[operator] OP-001` / `[project] L-001`，JSON 带 `sourceDomain`；`promote --id=OP-001` 读操作者库并标「操作者经验库/跨项目证据」，L- 仍读项目库，ID 不存在 exit 1（OP7/OP8）。 |
| H7 | 通过 | `doctor` D8 输出 home 路径、experience 目录存在性、已收录条数；库缺失只 warn，不创建目录；FLOW_HOME 非法 exit 2 并给修法；`--json` 顶层 `home` 且 `schemaVersion:1`（`tests/doctor.test.ts` C11）。 |
| H8 | 通过 | README/DESIGN/RUNBOOK/AGENTS/SKILL/CHANGELOG 已同步三源回路与 FLOW_HOME；未新增依赖；未改 `docs/kit`、`.flow.json`、`package.json`；`npm run check` 450 条全绿，`docs:check` 通过。 |

## 验证证据

先红：实现前运行 `node --test tests/lesson-core.test.ts tests/lesson.test.ts` → exit 1（33 条，12 条失败：默认写错目标、list 无来源、帮助文本旧路径等），证明新行为不是空转。

后绿：

- `node --test tests/home.test.ts` → exit 0（8/8）；`tests/sanitize.test.ts` → exit 0（7/7）。
- `node --test tests/lesson.test.ts` → exit 0（32/32）；`tests/lesson-suggest.test.ts` → exit 0（15/15）。
- `node --test tests/doctor.test.ts` → exit 0（22/22）；`tests/json-contract.test.ts` → exit 0（16/16）；`tests/mcp-server.test.ts` → exit 0（11/11）。
- `npm run check` → exit 0（typecheck + 450 tests / pass 450 / fail 0）。
- `npm run docs:check` → exit 0（启动包 v4.6，工具 0.1.0）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/OPHOME-01.task.json --receipt=docs/engineering/tasks/交付-OPHOME-01.md --base=HEAD` → exit 0，`errors=0 warnings=0`。
- 回执自收录验证：`FLOW_HOME=<临时> node src/cli.ts lesson add --from=交付-OPHOME-01.md` → exit 0，输出 `已收录 OP-001`（未写真实用户目录）。
- 手工 H2/H3：`FLOW_HOME=<临时> node src/cli.ts lesson add --from=tests/fixtures/lesson/receipt-normal.md` → exit 0，输出 `已收录 OP-001`；再次同内容 → exit 1，`内容哈希 … 已在台账中（OP-001）`；`lesson add --ledger=<临时台账>`（不给 `--to`）→ exit 0，写 `L-001` 项目台账；`--to=operator --ledger=…` → exit 2。
- 手工 H4：含绝对路径/邮箱/URL/IPv4 的回执 → exit 1，逐条列出 4 处；加 `--allow-unsafe` → exit 0，stderr 打印 `警告：未脱敏，待复核（4 处）`。
- 手工 H5：`lesson suggest --tag=失败 --json` → exit 0，entries 同时含 `source:operator` 与 `source:project`；`--include-kit` → exit 0，带 `includeKit:true` 与 `kit.state:ok`；操作者库为垃圾文本/路径是目录 → exit 2（与项目台账一致）。
- 手工 H6/H7：`lesson list --source=operator` → `[operator] OP-001 …`；`promote --id=OP-001` → 提案含 `操作者经验库/跨项目证据`；`doctor --dir=. --json` → `home.entries` 与 `D8=ok`。
- 手工 H1：`FLOW_HOME=relative …` → exit 2，点名 FLOW_HOME；`FLOW_HOME='~/flow-demo-nope'` 的 doctor JSON 显示解析到用户 home 下。

## 未验证

- 未在 Windows/Linux 实机验证 `~`、盘符路径与路径分隔符差异；本机 macOS + Node 24。
- 未读写开发机真实 `~/.project-flow`；测试全部用临时 FLOW_HOME，真实升级路径未演练。
- 未跑 gate、未做证据归位/交接、未 commit/push（按任务边界留给 reviewer）。
- `lesson add` 旧用法已兼容：显式 `--ledger` 未给 `--to` 时按 project 处理；未在真实旧项目历史命令上逐条回归。

## 经验系统交付检查

- 检索：项目库命中 L-002；通用库命中 LESSON-GEN-001、LESSON-GEN-010（同一轮 `lesson suggest --include-kit` 记录在任务包 `experience.note`）。
- 采用 L-002：`parseLedger` / `nextLessonId` / 三源合并收敛为 `src/core/lesson.ts` 的共享纯函数，L-/OP- 前缀判据只有一份；正反用例同时锁住 L- 旧行为与 OP- 新行为。
- 采用 LESSON-GEN-001：先写会红的测试并记录 12 条失败，再实现转绿；库缺失、库损坏、非法 FLOW_HOME、脱敏命中/放行、重复收录、空库、合并 limit、source 过滤、promote OP 均有独立断言。
- 采用 LESSON-GEN-010：`home` 解析、`suggest`/`list`/`doctor` 读路径零副作用；doctor 只读报告缺失/损坏/条数，不建目录；测试断言读路径前后目录与文件不变。
- 未采用：无（三条候选均采用）。
- 新增：本项目经验候选见下节六字段；通用经验提案 `docs/engineering/experience/GEN-OPHOME-01.md`（已重写脱敏，只提案，不改 `docs/kit`）；自动化固化为 `tests/home.test.ts`、`tests/sanitize.test.ts` 与 lesson/suggest/doctor 正反用例。

## 本次发现

- 触发信号：工具默认状态从项目内文件扩展到仓库外用户级共享库，同时新增多来源合并与对外共享写入。
- 一句话结论：外部共享状态要同时锁定路径纯函数、读路径零副作用、来源域/合并后上限、写前脱敏四件事；缺一件就会把“看不见的状态”带进契约。
- 证据：`tests/home.test.ts`、`tests/sanitize.test.ts`、`tests/lesson.test.ts` OP1—OP11、`tests/lesson-suggest.test.ts` S-OP1—S-OP3、`tests/doctor.test.ts` C11；先红 12 条后绿，全量 450 条通过。
- 适用范围：命令行工具、agent 工具或服务把状态放到用户级目录，并需要合并多个经验/配置来源的场景。
- 失效条件：状态始终留在项目内；平台已提供统一 home 解析与结构化来源字段；共享写入由上游保证已脱敏且可追溯。
- 复核日期：2026-11-28
