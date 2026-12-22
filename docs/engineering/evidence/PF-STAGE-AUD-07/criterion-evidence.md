# PF-STAGE-AUD-07 · C4 — 被审包 6 条 C1–C6 逐条抽验与定向测试

被审包：`PF-RUN-CONTINUE-02`（任务包 `docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json`，task/book 字节与 S6 相同）。逐条读回：criteria 原文（task JSON）、回执 `逐条判据结论` L32–37、criterion.evidence 指向的 `docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md`–`C6.md`、实际 diff（S6..D）与源码。全部命令 cwd = final worktree（HEAD=D）。

## 1. 1×6 核对表

| 被审判据 | 声明 / 定位 | 本席只读命令或读回 | 退出码 / 关键输出 | 判定 |
|---|---|---|---|---|
| C1 范围、显式选项与兼容边界 | 回执 L32；C1.md L3–9；`src/cli.ts:934-935,964-973,1019-1020`、`307-309`；`src/commands/run.ts:167-170,265-266,590-639` | 读 `src/cli.ts:925-984`、`run.ts:167-170,590-638`；实跑 `node --test tests/run-continue-runner.test.ts`（C1 10 个测试）；实跑 CLI 负向探针：缺一/空值/纯空白/`--dry-run`/`--budget-ledger`/`--run-evidence-*`/`--managed` 混用；读 `help`（测试断言） | 40/40 pass，exit 0；10 个探针全 exit 2（usage/input，stderr 0 字节）；探针后 `/tmp/aud07-ledger.jsonl`、`/tmp/aud07-ev-root` 不存在、worktree clean；legacy 无 `runContinue` 测试 pass | met |
| C2 显式 state 与 observation 输入、缺失/未知 fail closed | 回执 L33；C2.md L3–9；`src/commands/run.ts:306-351,630-636,1669-1676` | 读 `run.ts:306-368,590-638,1669-1677`；确认 `validateRunContinueState` 仅 1 处调用（:328）、`readRunContinueObservationRaw` 仅在 :1675 调用一次（定义 :340）；实跑 C2 15 个测试（缺 state/不可读/坏 JSON/缺字段/错类型/非法枚举等）；实跑 CLI 探针：缺 state 文件、坏 JSON、`{}` schema 非法 | 3 个 state 类探针 exit 2、`error.code=input`、无栈（stderr 0 B）；40/40 pass；observation 缺失/坏 JSON/目录/缺字段/未知枚举/矛盾均在 C2 测试中得 unknown/stop 且 ok/exit 不变 | met |
| C3 判定摘要与 RunResult 合同 | 回执 L34；C3.md L3–8；`src/commands/run.ts:355-369,1676,1723,1815-1824,1831-1833` | 读 `run.ts:274-285`（摘要类型无 nextState）、`:354-368`（逐字段复制）、`:1673-1677`、`:1723`、`:1815-1825`、`:1831-1833`；grep 确认 `decideRunContinue(` 仅 :1676 一处；C3 4 个测试 | 40/40 pass、exit 0；JSON 序列化直接展开 RunResult 保留 `runContinue`；human 报告含 `advisory, not executed`；C3 测试断言 runContinue 与 core decide 去 nextState 后逐字段 deepEqual、JSON 无 nextState、ok=false 时也存在 | met |
| C4 只判定不续跑与 fail-closed 行为 | 回执 L35；C4.md L3–16；`src/commands/run.ts:1669-1676` | 读 `run.ts:1664-1724`（判定在正常 attempt/fallback 循环后、仅作摘要，不参与 ok/attempts）、`:1679-1681`（ok 公式未变）；grep `nextState` 仅注释（:271,:354）无写入；grep `FLOW_SESSION_ID` 仅既有 `runnerSessionSource`（:431-436，S6 未变）；C4 10 个测试 | 40/40 pass；测试覆盖 continue 不重 spawn（marker 1 次/attempts=1）、argv 与 legacy deepEqual、state/observation 字节不变、目录无 nextState、session null/不一致、halted、caps/usage 未知、硬停止、硬帽/达上限、quota fallback 仍 2 attempts | met |
| C5 离线测试与全量自检 | 回执 L36、L41–47；C5.md L3–15 | 本席实跑 `node --test tests/run-continue-runner.test.ts`；六文件定向；`npm run typecheck`；`npm run docs:check`；只读核对 /tmp builder 全量与 lead 另跑日志（见 `full-check-and-verdict.md`） | 40/40 pass exit 0（duration_ms 14847.685209）；227/227 pass exit 0（duration_ms 33806.104125）；typecheck exit 0；docs:check exit 0（“文档校验通过（启动包 v4.6，工具 0.1.0）。”）；日志读回见 C5 证据 | met |
| C6 范围、交付门与只读边界 | 回执 L37；C6.md L3–12 | 本席实跑 diff/`diff --check S6`/`task validate`/`check-return --base=S6 --json`；核对回执十节与 frontmatter；核对 I→D 仅 7 文档；worktree clean | diff 10 路径全 allowed（5 条 glob 匹配）；diff --check exit 0；task validate exit 0 errors[] warnings[]；check-return exit 0 errors 0 warnings 0；`## 未验证`=无；frontmatter 实值见 check-return.md | met |

## 2. 本席实跑的定向命令与结果（cwd=final worktree）

| 命令 | exit | 关键输出（原始日志） |
|---|---|---|
| `node --test tests/run-continue-runner.test.ts` | 0 | `tests 40 / pass 40 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 14847.685209`（`auditor07-tests-40.log`） |
| `node --test tests/run-continue-runner.test.ts tests/run-continue.test.ts tests/run.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/run-evidence-runner.test.ts` | 0 | `tests 227 / pass 227 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 33806.104125`（`auditor07-tests-227.log`） |
| `npm run typecheck` | 0 | `tsc --noEmit`，无错误（`auditor07-typecheck.log`，stdout 仅 npm 头 48 B，stderr 0 B） |
| `npm run docs:check` | 0 | `文档校验通过（启动包 v4.6，工具 0.1.0）。`（`auditor07-docs-check.log`） |

测试分布（static grep，`tests/run-continue-runner.test.ts`）：C1=10、C2=15、C3=4、C4=10、C5=1，共 40 个 `test(`；全部经本席实跑 40/40。

## 3. 抽验要点（读回 + 实跑）与反例

- 成对显式选项：CLI 在 `src/cli.ts:966-973` 对缺一、`trim()===''`、`--managed`、`--dry-run`、预算两选项、证据两选项逐项 fail（usage）；runTask 在 `src/commands/run.ts:595-638` 再做一遍（保护直接导入调用），随后 `resolveFrom(options.cwd, ...)` 读 state 并调 core `validateState`（别名 `validateRunContinueState`）。state 读取失败抛 `RunInputError`（exit 2 / input / 无栈）。
- 本席独立 CLI 探针（`auditor07-commands.txt` 第 87–123 行）：missing-observation、empty-state、whitespace-observation、dry-run-mix、budget-mix、evidence-mix、managed-mix、missing-state-file、bad-json-state、schema-bad-state 全部 exit 2；usage 探针 `error.code=usage`，state 探针 `error.code=input`；stderr 0 字节、无栈；探针后未生成 `/tmp/aud07-ledger.jsonl` 与 `/tmp/aud07-ev-root`，worktree clean。
- observation 仅在循环结束后读一次：唯一调用点 `src/commands/run.ts:1675`，仅当 `runContinueOption !== undefined`（:1674）；`readRunContinueObservationRaw`（:340-352）失败返回 `undefined` 交 `decide`，不抛错；判定结果只进 `summarizeRunContinueDecision`，不进入 `RunResult.ok`（:1679-1681 公式未变）、delivered、attempts、exit。
- 没有默认值/环境补齐：state 必须来自显式文件并由 core `validateState` 校验（无默认/无 bootstrap）；不改用 `FLOW_SESSION_ID`（该符号为既有 attempt session 事实记录，`:431-436`，S6..D diff 中不出现）。
- 反例保留：C2 的 15 个测试覆盖缺失/不可读/坏 JSON/缺字段/错类型/未知枚举/complete+truncated 矛盾，均 unknown/stop 且不抛未捕获异常、ok/退出码不变；C4 的 10 个测试覆盖 session null/不一致、halted、usage/caps 未知、硬停止（quota/auth/timeout）、budgetCutoff/hardCap/budgetGate denied、达硬帽/达 maxContinuations，均 stop/unknown 且与 core decide 一致；continue_same_session 时不重 spawn、attempts=1、argv 与 legacy 相等、state/observation 字节不变、无 nextState 落盘、quota fallback 仍 2 attempts。
- 未改只读前置：`src/core/run-continue.ts`、`src/tools/run-continue.ts`、`tests/run-continue.test.ts` 在 S6 与 D 字节相同（见 chain-integrity.md 第 3 节），`decide` 是唯一判定实现。

## 4. 结论

被审包 C1–C6 均 met；本席未修改任何被审内容或测试。未发现该包在判据范围内的可复现缺陷。