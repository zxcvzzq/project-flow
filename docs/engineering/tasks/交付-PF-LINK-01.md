---
title: 交付记录 · PF-LINK-01 任务索引与交付链接约定
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-dsh-deepseek
last_verified: 2026-12-06
verified_against: ef0e9449eb5f1509b3b22ed3196e8a77ae1b8b7a
---

# 交付记录 · PF-LINK-01

## 一句话结果

`scaffold` 现在首次生成一份人工维护的 `docs/engineering/tasks/README.md`（七列空正式表、链接四态与独立生命周期、表外虚构示例），默认重跑保留手改字节、`--force` 恢复模板；仓内样本与模板逐字一致，目标测试、typecheck、docs:check 与 `npm run check` 均通过。

## 变更文件

- `docs/engineering/tasks/README.md`
- `src/commands/scaffold.ts`
- `tests/scaffold.test.ts`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足（自测） | 仓内样本与 scaffold 输出逐字一致；正式表只有七列表头与分隔行，数据行 0；`present/missing/failed/cancelled` 与 `pending/delivered-pending-review/accepted/cancelled` 分节定义；明确“缺回执即未交付，独立验收通过才可标 accepted”。 |
| C2 | 满足（自测） | 首次 CLI 实测 `created docs/engineering/tasks/README.md`；重跑 `skipped`；`--force` 再 `created`。tasks 目录仅 `README.md`，evidence 目录为空；`auto status` 的 receipt 步骤前/后均为 `blocked`，`evidenceCount` 不变，交付文件数无增量。 |
| C3 | 满足（自测） | README 分述任务书、回执/状态、产物/裁决的落点，并要求加链接前核对项目、文件、版本和锚点；说明通用 `flow index` 与手工任务索引的区别；正式表外以缩进代码块写 `EXAMPLE-PROJECT / EXAMPLE-A / 尝试 1`、`尝试 2 / 示例版本 v2`、`EXAMPLE-B / 尝试 1` 三行，逐行绑定项目、任务、尝试与交付版本。 |
| C4 | 满足（自测） | 临时目录测试覆盖首次创建、模板/仓内样本逐字一致、默认重跑保留字节、`--force` 恢复、零任务书/回执占位、零证据记录、零计数增量；固定预期验证通用索引输出前后逐字不变。目标测试 24 项、typecheck、docs:check、`npm run check`（1178 项）均 exit 0。 |
| C5 | 满足（自测） | 工作区实际差异仅 `docs/engineering/tasks/README.md`、`src/commands/scaffold.ts`、`tests/scaffold.test.ts`（另有本回执）；`src/commands/auto.ts`、`src/commands/index.ts`、`tests/index.test.ts`、`tests/auto.test.ts` 均未改。auto 仍按固定路径文件存在性判定，通用 index 的扫描/渲染未被改动。 |

## 验证证据

### 先红：同一批新测试对 HEAD 版 scaffold 失败

在临时副本中保留本包新增测试、把 `src/commands/scaffold.ts` 换回 `HEAD` 版本后运行：

```text
node --test tests/scaffold.test.ts
exit 1
ℹ tests 16
ℹ pass 11
ℹ fail 5
✖ scaffold creates the task index (created) and it is byte-identical to the in-repo sample
✖ task index has an empty formal table: only the seven-column header and the separator row
✖ task index: default re-run preserves hand-edited bytes (skipped); --force restores the template
✖ scaffold creates only the index: no task-book/receipt placeholders and no evidence records
✖ task index documents link landings, four link states, the lifecycle and out-of-table fictional examples
```

### 后绿：当前实现

```text
node --test tests/scaffold.test.ts
exit 0
ℹ tests 16
ℹ pass 16
ℹ fail 0
```

### C2：真实 CLI 三连（临时空目录，使用仓内 kit）

```text
node src/cli.ts scaffold <tmp>/p1 --kit=<repo-kit>
exit 0
  created  docs/engineering/tasks/README.md

node src/cli.ts scaffold <tmp>/p1 --kit=<repo-kit>
exit 0
  skipped  docs/engineering/tasks/README.md (already exists; --force overwrites)

node src/cli.ts scaffold <tmp>/p1 --kit=<repo-kit> --force
exit 0
  created  docs/engineering/tasks/README.md

ls <tmp>/p1/docs/engineering/tasks   -> README.md
ls -A <tmp>/p1/docs/engineering/evidence -> (empty)
cmp <tmp>/p1/docs/engineering/tasks/README.md docs/engineering/tasks/README.md -> BYTE_IDENTICAL
```

### C4：目标测试、类型检查、文档检查与全量检查

```text
node --test tests/scaffold.test.ts tests/index.test.ts tests/auto.test.ts
exit 0
ℹ tests 24
ℹ pass 24
ℹ fail 0
```

```text
npm run typecheck
exit 0
> tsc --noEmit
```

```text
npm run docs:check
exit 0
文档校验通过（启动包 v4.6，工具 0.1.0）。
```

```text
npm run check
exit 0
ℹ tests 1178
ℹ pass 1178
ℹ fail 0
ℹ duration_ms 225524.92325
```

### C5：差异与空白检查

```text
git diff --check
exit 0

git status --short
 M src/commands/scaffold.ts
 M tests/scaffold.test.ts
?? docs/engineering/tasks/README.md

git diff --name-only
src/commands/scaffold.ts
tests/scaffold.test.ts
```

`docs/engineering/tasks/README.md` 为新增文件；未出现 `src/commands/auto.ts`、`src/commands/index.ts`、`tests/index.test.ts`、`tests/auto.test.ts` 的改动。

### 回执自检

```text
node src/cli.ts check-return --task=docs/engineering/tasks/PF-LINK-01.task.json --receipt=docs/engineering/tasks/交付-PF-LINK-01.md --base=ab09c04
exit 0
check-return: passed (no formal issues).
errors=0 warnings=0
```

## 未验证

- **提交由 lead 机械完成。** 本工作区是父仓 `project-flow` 的 git worktree，`.git` 位于工作区之外；builder 沙箱写 `index.lock` 被拒（`Operation not permitted`）。lead 已在可写 `.git` 的环境按工作区原内容提交为 D=`ef0e9449eb5f1509b3b22ed3196e8a77ae1b8b7a`（作者仍记 dsh-deepseek，内容未改），并把本回执绑定到 D。
- 独立审计与正式 gate 由 lead/独立 auditor 执行，本席位未运行；本回执的全部“满足”均为执行器自测，不是独立验收结论。
- 未在真实下游项目验证人工登记后的长期维护；本次只验证初始化输出与临时目录分支。

## 自决记录

- 保留首个执行者的三处工作区改动并在其上核对、补测，未 reset 或重写。理由：任务包恢复说明要求保留现场；核对后确认 C1–C3 已覆盖，C4 的计数与通用索引回归需要补强。
- 采用“单一模板函数 `tasksReadme()` + 仓内 README 逐字样本”的实现。理由：满足 LESSON-GEN-006 的单一来源要求，避免模板与样本漂移；测试直接比较两者。
- 虚构示例放在缩进代码块而不是正式表行。理由：C1 要求正式表只有表头与分隔行；C3 要求示例在正式表外。
- 未新增 `GEN-PF-LINK-01.md`。理由：本次是既有模板/文档经验的采用与恢复执行，没有产生新的可复用通用经验；在回执中写“无新增”。
- 未把本包登记进 README 正式表。理由：任务书明确本版 scaffold 写空表、历史任务不回填，登记由人工后续完成。

## 需要人工复核

- lead 已按推荐 A 机械提交 D=`ef0e9449eb5f1509b3b22ed3196e8a77ae1b8b7a`；请独立 auditor 以 D 为交付对象复核，并以签发 setup `ab09c04` 复跑 `check-return`。
- 请独立 auditor 复核 README 的链接落点、四态/生命周期措辞及三条虚构示例是否完全符合负责人裁决 §3 与任务书 §1–2。
- 是否将本包加入 README 正式表、以及“回执列和状态文字都链接到回执”的长期维护方式，由 lead 决定。

## 经验系统交付检查

- OP-006 采用：在回执 `## 变更文件` 逐项声明并核对实际差异；`doc_impact.update` 的 `docs/engineering/tasks/README.md` 已列入，check-return 的 DOC-01/CR-12 通过。
- LESSON-GEN-006 采用：`scaffold.ts` 的 `tasksReadme()` 是唯一模板来源，仓内 README 是逐字输出，测试固定比较二者。
- OP-005 未采用：本包不实现 Markdown 检查器，不扩展检查范围。
- 新增：无新增（未创建 `docs/engineering/experience/GEN-PF-LINK-01.md`）。

## 本次发现

无新增

## 需要决定

无（提交动作已由 lead 按推荐 A 完成；独立审计仍是放行前提）。
