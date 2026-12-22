---
title: 交付记录 · PF-RUN-CONTINUE-02 前台 flow run 的 run-continue 判定接线
doc_type: delivery_receipt
status: DONE
owner: builder-run-continue-02
last_verified: 2026-12-23
verified_against: 762f431c0d57eac77df7a06487720c392cd44c24
---

# 交付记录 · PF-RUN-CONTINUE-02 E1-B3 前台 flow run 的 run-continue 判定接线

## 一句话结果

在冻结基线 S=`0b81fe08c5f3294eb130714141d9d494e0c0b795` 上为前台 flow run 接通成对显式 `--run-continue-state`/`--run-continue-observation`：state 在任何 ledger/queue/start/spawn 前只读校验、observation 在正常 attempt/fallback 循环结束后只读一次并交已验收 core `decide`，以只含判定字段的 advisory `RunResult.runContinue` 报告（绝不执行续跑、不写 nextState/state/observation、不改 ok/退出码）；与 --managed/--dry-run/B1 预算/B2 证据显式互斥，无选项 legacy 行为不变。实现提交 I=`762f431c0d57eac77df7a06487720c392cd44c24`；新增 40 个离线测试；定向 227/227、typecheck、docs:check、task validate、全量 `npm run check` 2318/2318 均实际 exit 0；无阻塞未验证项。

## 变更文件

- `src/cli.ts`
- `src/commands/run.ts`
- `tests/run-continue-runner.test.ts`
- `docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-02/C2.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-02/C3.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-02/C4.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-02/C5.md`
- `docs/engineering/evidence/PF-RUN-CONTINUE-02/C6.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 满足 | `src/cli.ts:234,307-309,934-935,964-973,1019-1020`；`src/commands/run.ts:167-170,265-266,590-639`；C1 10 个测试覆盖成对/空值/--dry-run/两预算选项/两证据选项/--managed 互斥无副作用与 legacy/fallback 不变；`docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md`。 |
| C2 | 满足 | `src/commands/run.ts:306-351,630-636,1669-1676`；state 缺失/不可读/坏 JSON/缺字段/非法类型与枚举 exit 2 且无 spawn/ledger；observation 运行前不解析、运行后读一次；缺失/畸形/矛盾均调用 core decide 得 unknown/stop；C2 15 个测试；`docs/engineering/evidence/PF-RUN-CONTINUE-02/C2.md`。 |
| C3 | 满足 | `src/commands/run.ts:355-369,1676,1723,1815-1824,1831-1833`；只调用 core `decide`，摘要逐字段一致且无 nextState，ok 真/假都存在，JSON 与 human 可见（advisory, not executed），ok/delivered/attempts/exit 不因 action 改变；C3 4 个测试；`docs/engineering/evidence/PF-RUN-CONTINUE-02/C3.md`。 |
| C4 | 满足 | `src/commands/run.ts:1669-1676` 只读判定；continue_same_session 不重 spawn、attempts=1、argv 与 legacy 相等、state/observation 字节不变、目录内无 nextState；session null/不一致、halted、usage/caps 未知、硬停止信号、硬帽等均 stop；quota fallback 仍 2 attempts；C4 10 个测试；`docs/engineering/evidence/PF-RUN-CONTINUE-02/C4.md`。 |
| C5 | 满足 | 新增 `tests/run-continue-runner.test.ts` 40 个离线 fake 测试（≥22）；同一命令基线红 exit 1（40 tests / 2 pass / 38 fail）→ 当前绿 exit 0（40/40）；定向 227/227 exit 0；typecheck、docs:check、task validate、全量 npm run check（2318/2318）exit 0；`docs/engineering/evidence/PF-RUN-CONTINUE-02/C5.md`。 |
| C6 | 满足 | 基线 S 与实现提交 I 如上；`git diff --check S` exit 0；`git -c core.quotePath=false diff --name-status --no-renames S` 仅 allowed_paths 内普通文件；task/book/core/旧测试/证据/账本/配置/脚本未改；回执十节+frontmatter 六字段；提交 D 上 check-return exit 0；`docs/engineering/evidence/PF-RUN-CONTINUE-02/C6.md`。 |

## 验证证据

- 先红→后绿（真实执行）：把新测试复制到由 `git archive 0b81fe08c5f3294eb130714141d9d494e0c0b795` 解出的基线临时快照，运行 `node --test tests/run-continue-runner.test.ts` → exit 1；`ℹ tests 40` / `ℹ pass 2` / `ℹ fail 38`；失败含 help 无 `--run-continue-state=<file>`、`Unknown option '--run-continue-state'`。当前树同一命令 → exit 0；`ℹ tests 40` / `ℹ pass 40` / `ℹ fail 0`（`/tmp/rc-green.out`）。
- `node --test tests/run-continue-runner.test.ts` → exit 0；tests 40 / pass 40 / fail 0 / cancelled 0 / skipped 0 / todo 0。
- `node --test tests/run-continue-runner.test.ts tests/run-continue.test.ts tests/run.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/run-evidence-runner.test.ts` → exit 0；tests 227 / pass 227 / fail 0 / duration_ms 34089.59625（`/tmp/rc-targeted.out`）。
- `npm run typecheck` → exit 0（无输出）。首次曾 exit 1：`tests/run-continue-runner.test.ts(539/579/591/603)` 的 TS2345（`withoutNextState` 形参过窄）；改泛型签名后 exit 0。
- `npm run docs:check` → exit 0：`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json --json` → exit 0：`ok:true`、`errors:[]`、`warnings:[]`。
- `npm run check`（OP-008 独占非并发）：exit 0；`ℹ tests 2318` / `ℹ pass 2318` / `ℹ fail 0` / `ℹ duration_ms 287236.866542`（`/tmp/rc-full-check.out` 末行 `FULL_CHECK_EXIT=0`）。说明：首次前台调用被父工具 120s 窗口中断，不是完整结果；用 `pgrep -fl 'node --test'`、`pgrep -fl 'npm run check'` 确认无残留进程后，以 background job 独占完整重跑取得 exit 0；未改基线测试/源码/脚本，未绕过。
- `git diff --check 0b81fe08c5f3294eb130714141d9d494e0c0b795` → exit 0；`git -c core.quotePath=false diff --name-status --no-renames 0b81fe08c5f3294eb130714141d9d494e0c0b795` 仅 M `src/cli.ts`、M `src/commands/run.ts`、A `tests/run-continue-runner.test.ts`、A `docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md`..`C6.md`、A `docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md`。
- 提交 D 上 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md --repo . --base=0b81fe08c5f3294eb130714141d9d494e0c0b795` → exit 0；`check-return: passed (no formal issues).`、`errors=0 warnings=0`。

## 未验证

无

## 自决记录

- 决策：在 CLI（`src/cli.ts:964-973`）与 runTask 顶部（`src/commands/run.ts:590-639`）双重做配对/空值/互斥与 state 预检；理由：CLI 层保证 `--managed` 在 acceptManagedRun 前 exit 2，runTask 层保护直接导入调用且保证 state 校验先于 budget/admission/ledger/queue/spawn；影响：两条入口语义一致，失败无副作用。
- 决策：observation 读取封装返回原始值，读/解析失败返回 `undefined` 且仍调用 core `decide`（由 core 产生 unknown/stop），不抛 RunInputError；理由：任务明确 observation 缺失/畸形只产 unknown/stop 摘要、不改 RunResult.ok 或退出码；影响：所有 observation 畸形路径保留既有 run 结果并附 advisory stop 摘要。
- 决策：摘要严格复制 core decision 字段（invalidDecision 时 used/caps 为 null 亦照抄），不含 nextState；`nextState` 丢弃在内存中；理由：任务明确不得改写/补齐/null 掉/持久化；影响：摘要与 core decide 逐字段 deepEqual。
- 决策：不修改 run-continue core，不复制判定分支，导入 `decide`/`validateState` 复用；理由：任务要求唯一语义来源；影响：所有硬停止/硬帽/fail-closed 优先级由已验收 core 决定。
- 决策：测试 fake 写 receipt 时附加每次调用随机 nonce 行，使同一临时目录可重复运行（runner 会拒绝未变化的 receipt）；理由：需要同 rig 对比 legacy 与带选项运行的 argv/结果；影响：仅测试夹具，不影响生产逻辑或回执验证。
- 决策：无新增经验、未写 GEN 文件；理由：allowed_paths 不含 docs/engineering/experience/GEN，且未发现值得入库的新经验；影响：经验仅按要求回填回执。

## 需要人工复核

无。

## 需要决定

- needs: lead
- blocking: false
- question: 是否接受本交付（frontmatter `verified_against` 指向实现提交 I=`762f431c0d57eac77df7a06487720c392cd44c24`，证据/回执提交 D 为 I 之后本地提交）并进入独立复核/gate/合并流程？
- options: （A）接受并继续流程；（B）要求补充验证或修改。
- recommendation: A：C1–C6 已留证；40 个新增测试、定向 227/227、typecheck、docs:check、task validate、全量 npm run check 2318/2318 均实际 exit 0；范围仅 allowed_paths。
- consequence: 接受后 builder 无需改代码；若独立复核发现问题仍可退回修复。

## 派单预算

| 项目 | 值 |
|---|---|
| Effective minutes | 90 |
| Extension minutes | 60 |
| Source | package |
| Confidence | medium |
| Basis | 新增两个显式选项、state/observation 文件合同与 core decide 摘要，接入 runTask 返回路径，写 22+ 离线 fake 测试，并跑既有 run/evidence/budget 回归、typecheck、docs:check 与独占全量；只报告判定、不接真实 provider，时间只是估算。 |
| Primary | role/profile default |
| Fallback identities | none |
| Agent / model / effort | unknown / unknown / null |
| Calls / tokens | unknown / unknown |
| requireCommit | true（已满足：实现提交 I=`762f431c0d57eac77df7a06487720c392cd44c24`；证据/回执为后续本地提交 D） |
| checkReturn | true（提交 D 上实测 exit 0：check-return passed, errors=0 warnings=0） |
| delivery.base | HEAD（S=`0b81fe08c5f3294eb130714141d9d494e0c0b795`） |

## 经验系统交付检查

- 三源检索记录（任务书）：operator 命中 OP-001/OP-002/OP-003/OP-004/OP-005/OP-006/OP-007/OP-008/OP-009/OP-010；project 命中 L-001/L-002；kit.state=unavailable（通用经验目录不存在，未检索，不写成“无匹配”）。
- adopted OP-010（operator，输入/预算/失败）：CLI/state 预检用 `RunInputError`（exit 2、input 结构、无栈）；attempt 后的 observation 缺失/畸形不误报为输入错误，交 core decide 折叠为 unknown/stop 摘要并保留原 RunResult.ok/退出码。
- adopted OP-008（operator，门禁/并发/超时/状态/测试）：全量 `npm run check` 独占运行；首次前台调用被 120s 窗口中断后，确认无残留进程再以 background 完整重跑得 exit 0，未并发/未绕过。
- adopted L-002（project，unknown/回执/失败）：判定统一走已验收共享纯函数 `decide`，不复制分支；用正反 fake 测试锁住“有效观察可 continue / 缺失畸形不能继续且不改结果”。
- not adopted OP-001：本包不改共享预算/账本协议，只读 state 与显式观察。
- not adopted OP-002：本包不新增依赖 stderr 的非阻断 warning；CLI 输出沿用现有形状。
- not adopted OP-003：不安装 git hook，不涉及 linked worktree hook 路径。
- not adopted OP-004：文档托管块幂等合并不在本包。
- not adopted OP-005：文档检查器实现经验不属于 B3 接线范围。
- not adopted OP-006：doc_impact 由任务包 note 与 check-return 管理；不新增文档更新机制。
- not adopted OP-007：dev-server HMR ignore 与本包无关。
- not adopted OP-009：不改 run-evidence 锁/封存顺序，不触碰 evidence 组合。
- not adopted L-001：不新建跨入口判定；复用既有纯 decide，只做 runner/CLI 接线。
- new：无新增（本包没有值得入库的新经验；allowed_paths 不含 GEN 路径，未写 GEN 文件）。

## 本次发现

无新增
