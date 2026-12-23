# C5 · 离线测试红绿与独立实跑

判据 ID：C5　独立结论：**met**

## 测试文件读回与计数

- `tests/planner-intake.test.ts` 词法 `grep -c '^test('` = **28**（≥16）；独立列名见 `source-scan.log`。本席逐段读完全部 496 行。
- 覆盖映射（行号为 D 文件）：READY 正例 `:77`；空 requirements `:98`；空 approval.reference `:107`；缺 approval.reference（exit2）`:365`；approval-plan mismatch `:119`；batch 空 `:130`、未知 requirement `:139`、摘要错 `:150`、重复 `:161`；forks 空/合法 `:173`（及 `:77`）、父错 `:189`、重复 `:201`、非法 sha `:215`；单摘要独立 `:258`；重复调用同字节 `:294`；snapshot 字节不变 `:311`；exit2 缺文件/坏 JSON/类型错无 stack `:334/:339/:347/:365/:385/:462`；help/usage/--json/human `:399/:427`；补充 semantic empties `:234`、plan.id `:250`、输入顺序 `:467`、额外字段不可翻转 `:486`。

## 本席在 D worktree 的独立实跑（cwd=`/Applications/My_everything/dsh/project-flow/.worktrees/pf-planner-intake-01`）

| argv | exit | 计数/结果 | 时间 |
|---|---|---|---|
| `node --test tests/planner-intake.test.ts` | 0 | tests 28 / pass 28 / fail 0 / cancelled 0 / skipped 0 / todo 0 | duration_ms 5830.734583；wall_ms 5930（`targeted-tests.log`） |
| `npm run typecheck` | 0 | 无诊断 | wall_ms 802（`typecheck.log`） |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。` | wall_ms 223（`docs-check.log`） |

另：`task validate`/`receipt-helper`/`check-return` exit0，见 C6 与 `task-validate.log`、`receipt-helper.log`、`original-check-return.log`。本席独立场景脚本 30 场景/279 断言全过（C2–C4，`independent-cli-scenarios.json`）。

## 历史先红→后绿（只读核 D 原件，不能另造红）

- `red-before-green.log` 第 1–39 行（声明 cwd=D）：RED exit=1，tests 1 / pass 0 / fail 1，错误为 `ERR_MODULE_NOT_FOUND`（缺少 `src/core/planner-intake.ts`，test 文件先写）；第 40–77 行 GREEN exit=0，tests 28 / pass 28，duration_ms 15566.463625。
- `targeted-tests.log`：`node --test tests/planner-intake.test.ts` exit0，28/28，duration_ms 13962.543958，wall_ms 14102。
- 评估：两份原件支持「实现前测试因缺模块红，实现后 28/28 绿」这一保存事实；但本席无法从冻结 commit 独立还原历史时机/环境（red 是模块加载失败而非逐项断言失败，两份 green 时长不同是另一次运行）。因此红→绿只作为 builder 自报的历史证据，不伪称本席复演；本席的独立证据是上表现行绿跑。

## 全量 `npm run check`（OP-008 独占采样）

- 采样在 D worktree 只读执行，`npm run check` = `npm run typecheck && npm test`（`node --test tests/*.test.ts`）。
- **pre** 16:06:28（`full-check-processes-pre.log`）：匹配 `node --test|npm run check|npm test|vitest|tsx test|tests/*.test.ts` → NO_MATCH；仅长驻 project-flow mcp-server 与 R2 upstream-relay，未运行测试。
- **started_at** 16:06:32，**finished_at** 16:12:10；exit **0**，tests **2459** / pass **2459** / fail 0 / cancelled 0 / skipped 0 / todo 0，duration_ms **337256.287875**，wall_ms **338653**（`full-check.log`；无 `✖` 行）。与 builder 报 2459/2459 一致，但数值来自本席本进程日志。
- **mid** 16:07:33（`full-check-processes-mid.log`）：当时唯一 runner 树为 87943 bash → 87949 `npm run check` → 87972 sh → 88008 `npm test` → 88038 `node --test tests/adjudicate.test.ts …`（子 worker 皆 ppid 88038），是本席 job。
- **series** 16:10:13–16:12:04 每 10s 采样 12 次（`full-check-processes-series.log`）：npm run check 唯一 pid/ppid=87949/87943，node --test 唯一 pid/ppid=88038/88008，无第二条 runner。
- **post** 16:12:22（`full-check-processes-post.log`）：匹配测试 runner → NO_MATCH；长驻 mcp-server/relay 不变。
- 限制：进程采样不是内核级连续审计；但 pre/mid/post + 12 次采样均只见本席一条链，未发现并发全量 check/测试。

## 证据

`targeted-tests.log`、`typecheck.log`、`docs-check.log`、`source-scan.log`、`independent-cli-scenarios.json`、`full-check.log`、`full-check-processes-{pre,mid,series,post}.log`；以及更早同席实跑留存 `logs/01-targeted.log`–`logs/07-static-boundary.log`（16:01–16:02，结果一致）。

结论：C5 met；无 P0/P1/P2。