---
title: 验证证据 · PF-EXP-01 经验闭环可见性与收口
doc_type: evidence
status: READY
owner: builder-dsh-deepseek
last_verified: 2026-12-06
verified_against: 9c21049e636ca3cad3720de59727931941acf060
---

# 验证证据：PF-EXP-01

- 基线：`9c21049e636ca3cad3720de59727931941acf060`（续跑 setup commit）。
- 环境：macOS，Node 24.14.1，仓库 `/Applications/My_everything/dsh/project-flow`。
- 说明：首次 codebuddy 尝试留下 14 个文件的未提交改动但无回执；本次续跑保留全部改动，按冻结判据只修正两处旧测试断言，再自检并提交。

## 1. 先红（续跑起点，两个测试文件尚未修正）

命令与结果（两条旧断言分别失败，退出码均为 1）：

```text
$ node --test tests/check-return-core.test.ts
ℹ tests 43
ℹ pass 42
ℹ fail 1
✖ EXPERIENCE command layer: any of the four equivalent fields suppresses the warning; empty arrays or a blank note still warn
  Error [CheckReturnInputError]: Invalid task package: Task package field experience must be an object.
      at checkReturn (.../src/commands/check-return.ts:699:13)
      at tests/check-return-core.test.ts:415:20
```

旧断言把 `experience: ['x']` 当作“只告警”；C1 冻结判据要求非法对象退出 2。

```text
$ node --test tests/mcp-server.test.ts
ℹ tests 23
ℹ pass 22
ℹ fail 1
✖ MCP flow_check_return: without warnings only the first content block (experience.note + base)
  AssertionError [ERR_ASSERTION]: without warnings no second block may be appended
  2 !== 1
      at tests/mcp-server.test.ts:628:12
```

夹具 `## 本次发现` 写 `无。`；C3 冻结判据下裸 `无` 不构成闭环，`check-return` 追加 EXP-01 告警，于是第二个 content 块出现。

## 2. 后绿（修正两个测试后，实现判据未改）

```text
$ node --test tests/check-return-core.test.ts tests/mcp-server.test.ts
ℹ tests 67
ℹ pass 67
ℹ fail 0
```

修正内容：

- `tests/check-return-core.test.ts`：把“非法 `experience` 只告警”的用例移出告警表，新增 `PF-EXP-01 C1` 用例断言 `CheckReturnInputError` + `experience must be an object`（退出 2 语义）。
- `tests/mcp-server.test.ts`：夹具 `## 本次发现` 由 `无。` 改为 `无新增（夹具）`，保持该用例“无 warning 只有一个 content 块”的主题；EXP-01 正反覆盖在 `tests/check-return.test.ts` 完整建立。

## 3. 类型检查

```text
$ npm run typecheck
> tsc --noEmit
exit 0（无输出）
```

## 4. 定向测试

```text
$ node --test tests/task-package-core.test.ts tests/task-package.test.ts \
    tests/brief-core.test.ts tests/brief.test.ts tests/dispatch.test.ts \
    tests/check-return.test.ts tests/check-return-core.test.ts \
    tests/lesson.test.ts tests/mcp-server.test.ts
ℹ tests 234
ℹ pass 234
ℹ fail 0
exit 0
```

覆盖点：

- C1：`task-package-core`（合法四字段、0/3 条候选、14 组非法形状）、`brief`/`dispatch`/`check-return` CLI 的 exit 2 + 无堆栈；`brief-core` 锁定“省略整字段 = `## Experience\n\nNo hits` 字节不变”。
- C2：`brief.test.ts` / `dispatch.test.ts` 各自抽取真实 `## Experience` 段并断言逐字相等、重复运行一致；`brief-core` 覆盖缺 note 的三源命令（按实际角色）与“检索无命中/有命中但未注入”。
- C3：`check-return.test.ts` 覆盖完整 `无新增…`、同条动作+来源 ID、历史裸 `无`/自由文本/只有 ID/只有动作/脏词子串/跨节提及/六字段新发现、`--json` 纯 stdout、CR-09/CR-11 退出码、exit 2；`check-return-core` 覆盖命令层非对象 exit 2。
- C4：`docs/DESIGN.md` 由 `npm run docs:check` 与人工对照覆盖（见第 7 节）。
- C5：`lesson.test.ts` 三库快照证明 `lesson suggest`/`brief`/`dispatch`/`check-return`/`lesson promote` 零写入，仅人工 `lesson add` 写入（operator 默认 / `--to=project`），`promote` 只输出 `PROPOSED`。

## 5. 全量测试

```text
$ npm test
ℹ tests 1171
ℹ pass 1171
ℹ fail 0
exit 0（约 210s）
```

诚实记录：第一次全量运行出现 1 条与本改动无关的计时抖动（退出码 1）：

```text
✖ P1 perf: listing a large index finishes within 2s (rough local check, not a benchmark)
  AssertionError: list took 2011ms, over the rough 2s ceiling
```

隔离重跑与再次全量：

```text
$ node --test tests/perf.test.ts
ℹ tests 2 / pass 2 / fail 0（该用例 235.5ms）
$ npm test
ℹ tests 1171 / pass 1171 / fail 0
```

`tests/perf.test.ts` 不在本任务 allowed_paths，未修改、未降低 2s 阈值；按并发负载抖动记录，交由主会话判断。

## 6. 组合检查与空白检查

```text
$ npm run check        # typecheck && npm test
ℹ tests 1171 / pass 1171 / fail 0
exit 0

$ git diff --check
exit 0（无输出）
```

## 7. 文档检查与设计文档

```text
$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）。
exit 0
```

`docs/DESIGN.md` 新增/更新：

- §6.2：`experience` 可选契约、三字段数组、候选上限 3、非法形状 exit 2、省略字段旧字节兼容。
- §7：六字段告警的 `hasStartedDiscoveryRecord` 前置；新增 EXP-01 非阻断告警与兼容边界。
- §8.2：v0.1 状态修正（第 4 条候选 exit 2）。
- §8.2.1：三源查询、包内记录、回执处置、人工 `lesson add`/`--to=project`、`lesson promote` 只产提案的主体、命令与落点表格；`## Experience` 五种输入渲染表。

## 8. 固定基线对照与范围

```text
$ git diff --stat 9c21049
 ...（16 files changed，863 insertions(+), 194 deletions(-)）
```

另外新增（未跟踪）：本证据、`docs/engineering/tasks/交付-PF-EXP-01.md`、`docs/engineering/experience/GEN-PF-EXP-01.md`。全部路径 ⊆ 任务包 `allowed_paths`；未触碰 `forbidden_paths`。

## 9. 无自动收录/晋升

```text
$ node --test tests/lesson.test.ts   # 含三库快照用例
ℹ pass（含 PF-EXP-01 C3/C5）
```

用例流程：构造 operator / project / kit 三份独立库 → 依次运行 `lesson suggest --include-kit`、`brief`、`dispatch`、`check-return`、`lesson promote --id=L-001` → 断言三库快照与运行前逐字节相同 → 仅人工 `lesson add` 写入 `OP-002`，`lesson add --to=project` 写入 `L-002` → `promote` 输出 `- Status: PROPOSED` 且三库快照不变。

命令层静态核对：`grep` `src/core src/commands` 的 `lesson add`/`lesson promote` 命中仅为注释、`doctor` 提示文本与 `src/commands/lesson.ts` 自身命令实现，无任何自动调用点。

## 10. check-return 自检

密封规则（PF-EFF-05/FACT-02）要求回执先提交、再校验，故预提交自检为预期红：

```text
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EXP-01.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EXP-01.md \
    --base=9c21049e636ca3cad3720de59727931941acf060
[error] FACT-02 receipt is not committed at HEAD 9c21049e...; the working-tree facts are not sealed
errors=1 warnings=0
exit 1
```

提交实现/证据/回执后，同一命令对已提交回执 blob 复跑；最终结果（退出码、errors/warnings）以回执 `## 交付事实` 的 commands 与主会话复跑为准。证据文件在交付提交前定稿，避免 `FACT-05` 证据 blob 漂移。
