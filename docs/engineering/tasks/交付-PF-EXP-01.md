---
title: 交付记录 · PF-EXP-01
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dsh-deepseek
last_verified: 2026-12-06
verified_against: 4408cdc45bf7da7ee95f72269463b2766789ce88
---

# 交付记录：PF-EXP-01 经验闭环可见性与收口

## 一句话结果

`experience` 解析已收敛到 `src/core/task-package.ts` 的共享解析器（brief / dispatch / check-return 共用同一对象，第 4 条候选与非法形状退出 2），`brief` 与 `dispatch` 内嵌逐字相同的 `## Experience`（缺 note 显示“未记录经验检索”+ 按实际角色的三源命令，候选为空区分“检索无命中/有命中但未注入”），`check-return` 新增具名非阻断 EXP-01 闭环告警并保留 CR-09/CR-11/退出码，`docs/DESIGN.md` 写清三源查询/包内记录/回执处置/人工 add+promote 落点；本次修正续跑遗留的两个测试后全量 1171/1171 通过。

## 变更文件

- `src/core/task-package.ts`
- `src/core/experience.ts`
- `src/core/brief.ts`
- `src/commands/brief.ts`
- `src/commands/dispatch.ts`
- `src/commands/check-return.ts`
- `tests/task-package-core.test.ts`
- `tests/task-package.test.ts`
- `tests/brief-core.test.ts`
- `tests/brief.test.ts`
- `tests/dispatch.test.ts`
- `tests/check-return.test.ts`
- `tests/check-return-core.test.ts`
- `tests/lesson.test.ts`
- `tests/mcp-server.test.ts`
- `docs/DESIGN.md`
- `docs/engineering/experience/GEN-PF-EXP-01.md`
- `docs/engineering/evidence/PF-EXP-01/verification.md`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 通过 | `experience` 仅在 `src/core/task-package.ts` 解析（`TaskPackageCommon.experience`）；沿用 `note` + `candidates/rejected/added` 的既有字段类型，`MAX_EXPERIENCE_CANDIDATES=3`；`null`/数组/错类型列表/非对象元素/非字符串子字段/第 4 条候选均抛 `TaskPackageError`，命令层退出 2 且无堆栈；省略整字段时 `renderExperience` 仍输出固定的 `## Experience\n\nNo hits` 字节。 |
| C2 | 通过 | `renderExperience` 只在 `src/core/brief.ts` 一份实现，`brief`/`dispatch` 都经 `parseBriefTaskPackage` 得到同一 `experience` 对象；note 在最前；缺 note 时先输出 `未记录经验检索` 再输出 `flow lesson suggest --include-kit --role=<实际角色> --limit=3 --json`；有 note 无候选时按 rejected/added 区分 `检索无命中` 与 `有命中但未注入（未注入候选）`；重复运行逐字节一致。 |
| C3 | 通过 | `hasExperienceClosure` 只读回执 `## 本次发现`：完整 `无新增…` 或同一条含动作（采纳/未采纳）+ 完整来源 ID（OP-/L-/KIT-/GEN-/LESSON-GEN-）的记录算闭环；否则追加具名 `EXP-01` stderr 告警。`hasStartedDiscoveryRecord` 让纯处置行不再误报六字段 warning；CR-09/CR-11 仍为 error + 退出 1，输入错误仍退出 2，EXP-01 不改 findings/summary/退出码。 |
| C4 | 通过 | `docs/DESIGN.md` §6.2 新增 `experience` 契约；§7 更新六字段告警并新增 EXP-01；§8.2/§8.2.1 用表格写清 lead 查询三源、包内记录、builder 回执处置、lead 人工 `lesson add`/`--to=project`、lead+starter-kit owner 的 `lesson promote`（只产 PROPOSED 提案，不写目录/台账）。 |
| C5 | 通过 | 固定基线 `9c21049` 对照 + 正反 CLI 用例：`task-package-core`/`brief`/`dispatch` 覆盖 C1 非法形状与省略字段旧字节；`brief`/`dispatch` 覆盖 C2 逐字一致与重复运行；`check-return`/`check-return-core` 覆盖 C3 闭环/历史回执/CR-09/CR-11/exit 2；`lesson` 用例快照三方库，证明 suggest/brief/dispatch/check-return/promote 不写库，仅人工 `lesson add` 才写。实测结果见 `## 验证证据`。 |

## 验证证据

先红（本次续跑起点，两个测试文件尚未按冻结判据修正时）：

- `node --test tests/check-return-core.test.ts` → 退出码 `1`，`ℹ tests 43` / `ℹ pass 42` / `ℹ fail 1`；失败点 `tests/check-return-core.test.ts:402`：旧断言要求非法 `experience: ['x']` 只告警，实际 `CheckReturnInputError: Invalid task package: Task package field experience must be an object.`。
- `node --test tests/mcp-server.test.ts` → 退出码 `1`，`ℹ tests 23` / `ℹ pass 22` / `ℹ fail 1`；失败点 `tests/mcp-server.test.ts:590`：`without warnings no second block may be appended: 2 !== 1`（夹具 `## 本次发现` 写 `无。`，按 C3 不算收口，新增 EXP-01 告警）。

后绿（修正两个测试后，实现未改判据）：

- `node --test tests/check-return-core.test.ts tests/mcp-server.test.ts` → 退出码 `0`，`ℹ tests 67` / `ℹ pass 67` / `ℹ fail 0`。
- `npm run typecheck`（`tsc --noEmit`）→ 退出码 `0`，无输出。
- 定向：`node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/brief-core.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/check-return.test.ts tests/check-return-core.test.ts tests/lesson.test.ts tests/mcp-server.test.ts` → 退出码 `0`，`ℹ tests 234` / `ℹ pass 234` / `ℹ fail 0`。
- 全量：`npm test` → 退出码 `0`，`ℹ tests 1171` / `ℹ pass 1171` / `ℹ fail 0`（耗时约 210s）。注：第一次全量运行出现 1 条与本改动无关的计时抖动 `tests/perf.test.ts:62`（`list took 2011ms, over the rough 2s ceiling`，退出码 `1`）；单独重跑 `node --test tests/perf.test.ts` → 退出码 `0`（`235.5ms`），再次全量 → `1171/1171` 全绿，故按环境抖动记录。
- `npm run check`（typecheck + test）→ 退出码 `0`，`ℹ tests 1171` / `ℹ pass 1171` / `ℹ fail 0`。
- `npm run docs:check` → 退出码 `0`，`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- `git diff --check` → 退出码 `0`，无输出（无空白错误）。
- 固定基线对照：`git diff --stat 9c21049` → 16 files changed；另新增证据 `docs/engineering/evidence/PF-EXP-01/verification.md`、`docs/engineering/experience/GEN-PF-EXP-01.md` 与本回执，全部路径 ⊆ `allowed_paths`；`changedCount=18` 为除回执外的 18 个变更路径。
- 无自动收录/晋升：`tests/lesson.test.ts` 的三库快照用例在跑完 `lesson suggest`/`brief`/`dispatch`/`check-return`/`lesson promote` 后断言 operator/project/kit 三库字节不变，仅人工 `lesson add`（默认 operator，`--to=project` 时 project）才写入；`grep` 命令层未发现对 `lesson add`/`promote` 的自动调用（命中仅为注释/提示文本）。
- 提交回执后复跑同一命令 → 退出码 `0`，`check-return: passed (no formal issues).`，`errors=0 warnings=0`（FACT-02 已密封，FACT-03/04/05 与 CR 规则全绿）。
- 密封前 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-EXP-01.task.json --receipt=docs/engineering/tasks/交付-PF-EXP-01.md --base=9c21049e636ca3cad3720de59727931941acf060` → 退出码 `1`，唯一 error 为 `FACT-02 receipt is not committed at HEAD ...; the working-tree facts are not sealed`（PF-EFF-05 要求回执先提交再校验，属预期红）；提交回执后对同一命令复跑。

## 交付事实

- 基线：`9c21049e636ca3cad3720de59727931941acf060`（续跑 setup commit）；实现/证据/回执在同一交付提交链上，未 push。
- 续跑保留首次尝试的 14 个文件未提交改动，未丢弃；按冻结判据仅修正 `tests/check-return-core.test.ts` 与 `tests/mcp-server.test.ts` 两处旧断言。
- 未改任务包、criteria、allowed_paths、`.flow.json`、`gate.json`、`package.json`、`src/cli.ts`、`docs/kit/**`、`docs/engineering/ledger/**`。
- 机器可读事实（`--base` 与 `facts.base` 一致，证据路径为判据 evidence）：

```json
{
  "base": "9c21049e636ca3cad3720de59727931941acf060",
  "head": "4408cdc45bf7da7ee95f72269463b2766789ce88",
  "changedCount": 18,
  "commands": [
    { "command": "node --test tests/check-return-core.test.ts (resume start, pre-fix)", "exitCode": 1, "total": 43, "passed": 42, "failed": 1 },
    { "command": "node --test tests/mcp-server.test.ts (resume start, pre-fix)", "exitCode": 1, "total": 23, "passed": 22, "failed": 1 },
    { "command": "node --test tests/check-return-core.test.ts tests/mcp-server.test.ts (post-fix)", "exitCode": 0, "total": 67, "passed": 67, "failed": 0 },
    { "command": "npm run typecheck", "exitCode": 0 },
    { "command": "node --test tests/task-package-core.test.ts tests/task-package.test.ts tests/brief-core.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/check-return.test.ts tests/check-return-core.test.ts tests/lesson.test.ts tests/mcp-server.test.ts", "exitCode": 0, "total": 234, "passed": 234, "failed": 0 },
    { "command": "npm test", "exitCode": 0, "total": 1171, "passed": 1171, "failed": 0 },
    { "command": "npm run docs:check", "exitCode": 0 },
    { "command": "git diff --check", "exitCode": 0 },
    { "command": "node src/cli.ts check-return --task=docs/engineering/tasks/PF-EXP-01.task.json --receipt=docs/engineering/tasks/交付-PF-EXP-01.md --base=9c21049e636ca3cad3720de59727931941acf060 (post-seal)", "exitCode": 0 }
  ],
  "evidence": [
    { "path": "docs/engineering/evidence/PF-EXP-01/verification.md" }
  ]
}
```


## 未验证

- 未在 Windows/Linux 运行；本机 macOS + Node 24.14.1。
- 未跑 `gate`（按任务边界）、未做 handoff/audit 评分（属主会话）。
- 全量测试的 `tests/perf.test.ts` 2s 上限在并发负载下观察到一次 2011ms 抖动（隔离重跑 235ms），未改该文件、未降低阈值。
- EXP-01 对“同一行动作+来源 ID”的识别是启发式：极端排版（跨行、全角标点粘连）可能与人工阅读不一致；它只告警、不改退出码，故未穷举。
- 未验证 DSH 客户端对 `flow_check_return` 第二个 content 块（EXP-01 告警）的实际展示；MCP 代码未改，仅既有 warning 透传路径。

## 自决记录

- 决定：不新增 `experience` 的未知字段校验，只校验四个既有字段；理由：冻结判据要求“沿用现有字段类型”，新增字段拒绝会扩大兼容边界；影响：未知键与旧行为一致被忽略。
- 决定：EXP-01 的六字段格式告警加 `hasStartedDiscoveryRecord` 前置；理由：纯处置行没有可收录内容，继续报“lesson add 会失败”是误报；影响：六字段 warning 仍覆盖“已开始但缺字段”的真实失败路径，C3 用例同时锁住两者。
- 决定：把 `tests/mcp-server.test.ts` 夹具 `无。` 改为 `无新增（夹具）` 而非改成断言告警；理由：该用例主题是“无 warning 时只有第一个 content 块”，改夹具保持主题，EXP-01 告警的正反覆盖另在 `check-return.test.ts` 完整建立；影响：MCP 透传路径用例仍保持零告警语义。

## 需要人工复核

- 全量 `perf.test.ts` 的 2s 上限在 CI 并发下可能再次抖动；是否把它改为更宽松的粗检或串行执行，需 lead 决定（本任务不改该文件）。
- `experience` 的第 4 条候选从“截断+告警”改为“退出 2”属行为破坏性变更；若存在仓库外旧任务包依赖截断，需 lead 确认迁移口径。

## 经验系统交付检查

- 采用 L-001（同一输入先锁定跨入口一致性）：用同一合法包与多组坏包同时核对 `task-package-core`、`brief`、`dispatch`、`check-return`，`brief`/`dispatch` 的经验段用同一抽取函数断言逐字相等。
- 采用 L-002（共享纯函数判定并对齐 `lesson add` 六字段）：`hasExperienceClosure`/`hasStartedDiscoveryRecord` 与 `LESSON_FIELDS` 同源，闭环判据与六字段告警都从 `src/core/experience.ts` 导出。
- 未采用：无（2 条项目候选全部采用；操作者库/通用库返回列表未含可注入候选，未额外编造）。
- 新增：见 `## 本次发现`；通用脱敏提案 `docs/engineering/experience/GEN-PF-EXP-01.md`（来源为内部项目，已脱敏）。

## 本次发现

- 采纳 L-001：用同一合法包与坏包核对 brief、dispatch、check-return，四入口结论一致。
- 采纳 L-002：闭环与六字段判定收敛到 `src/core/experience.ts` 的共享纯函数。
- 触发信号：冻结判据把历史“仅告警”的输入校验升级为退出码 2，而同一校验被多个命令入口复用，套件里仍断言旧告警。
- 一句话结论：形状校验收敛到唯一共享解析器，并在同一次改动中更新所有旧告警断言与“省略字段旧字节不变”的兼容对照。
- 证据：本次续跑起点两条旧断言先红（`tests/check-return-core.test.ts:402`、`tests/mcp-server.test.ts:590`），修正后 67/67 与全量 1171/1171 后绿。
- 适用范围：多入口共用输入解析器、且新判据把软告警提升为硬拒绝的改动。
- 失效条件：产品明确要求旧告警继续存在（兼容优先），或各入口保留独立解析器无法单点收敛。
- 复核日期：2026-12-06。

## 需要决定

无
