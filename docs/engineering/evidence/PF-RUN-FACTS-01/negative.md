# PF-RUN-FACTS-01 · C2 反例证据（builder 自检）

- 角色/席位：builder / dsh-deepseek（独立 Builder 自检，不是审计结论）。
- 范围：只读冻结写集内的普通 runner 写入与 runs 读模型；未运行 gate、push、merge、正式签批。
- 原始输出：`raw/negative-raw.json`（stdout 全量 JSON）、`raw/negative-raw.stderr`（为空）。

## 命令与退出码

| 步骤 | 命令 | 退出码 |
|---|---|---|
| 反例脚本 | `TMPDIR=/tmp node docs/engineering/evidence/PF-RUN-FACTS-01/verify-negative.mjs` | 0 |

脚本内 15 项断言全部通过（`raw/negative-raw.json` 的 `checks[]`），逐个故障输入、实际判定与副作用观察如下（全部使用临时目录；未连接网络/外部系统）。

## A. 进程中断仅见开始（真实 SIGKILL）

- 故障输入：假执行器启动后写 PID 文件并睡眠；runner 在 spawn 前已把 `phase=started` 行写入普通账本。脚本确认账本已有 1 条 started 行后对 runner 发 `SIGKILL`（观察 `signal=SIGKILL`，exit code `null`），再清理执行器子进程。
- 期望：只保留 started 行，没有 end 事件；读模型给 partial 诊断，不推成完成、不按当前时间造 duration。
- 实际：
  - 账本：`phase=started`，有 `queuedAt`/`startedAt`/`project`/`cwdId`/`sessionSource`；无 `endedAt`、无 `exitCode`（原行见 raw JSON `cases.interrupted.ledgerLine`）。
  - `flow runs --json`：`total=1`、`invalid=0`、`records[0].phase=started`，无 `exitCode`/`endedAt`；人读行：`phase=started  partial=start-only ...`。
  - `project-status --json`：`runs.state=partial`；诊断 `run-partial x1`（"1 attempt(s) have only queued/started rows and no end event; incomplete (not completed, no duration inferred)"）；该 run 的 `lifecyclePhase=started`、`startSemantics=observed`、`endedAt=unknown`、`durationMs=unknown`、`delivered=unknown`（`value=null`）。
- 副作用：runner 已被杀死，无 final 行被补写；临时目录随后清理。

## B. 重复/冲突行（含角色歧义）

- 故障输入：同一普通账本放 2 条字节相同的 `r-dup` 行、2 条同键 `r-conflict` 但内容不同（`role=builder/exitCode=0` 与 `role=auditor/exitCode=1`）的行，以及 1 条非 JSON 坏行。
- 期望：相同重复折叠并给 duplicate 诊断；同键不同内容给 conflict 诊断且不静默丢角色歧义；坏行计数不阻断。
- 实际（`project-status --json`）：`run-duplicate-dropped x1`、`run-key-conflict x1`、`ledger-invalid-lines x1`；`runs.state=partial`；保留行 `role=builder` 且 `roleCandidates=[auditor, builder]`（`state=known`），角色歧义未被静默选成单一值。（该合成夹具为非 git 目录，因此还带一条与故障无关的 `git-unavailable` 诊断，不影响上述计数。）

## C. 账本不可写

- 故障输入：临时 git 仓库内先把外部普通账本 `agent-runs.jsonl` 路径建成目录（任何读写都 EISDIR），再运行一次正常 `flow run`。
- 期望：执行器照常运行、结果保留；账本写入失败给出明确写入诊断，不伪造账本行，不静默吞掉。
- 实际：`run` exit 0，`delivered=true`、`ok=true`；`ledgerDiagnostics` 三条 `code=ledger-write-failed` 且 `stage` 依次为 `queue`/`start`/`end`（message `EISDIR: illegal operation on a directory, read`）；`ledgerWarnings` 三条分别点名 queue/start/end；`agent-runs.jsonl` 仍是阻塞目录（无伪造行）；独立 quota 账本仍写 1 行。人类输出路径 `renderRunReport` 会打印同样的 `warning:` 行（由 `ledgerWarnings` 生成）。

## D. `at` 为旧行收尾时刻，且不得再次叠加 duration

- 故障输入：同键 `r-mix` 的 `phase=started` 新行（`startedAt=10:00:00`，`queuedAt=09:59:59`）+ 一条旧 v1 结束行（仅 `at=10:01:00`、`durationMs=60000`，无 phase/startedAt/endedAt）。
- 期望：`at` 按旧行收尾时刻并入同一个 attempt，`endedAt=10:01:00`；耗时取真实端点差 `60000`，不能把 `at` 当 start 再加一次 duration（否则会变成 10:02:00 / 120000ms）。
- 实际（`project-status --json`）：合并为 1 条 attempt，无 `run-key-conflict`/`run-partial`；`lifecyclePhase=ended`、`startSemantics=observed`、`startedAt=10:00:00`、`endedAt=10:01:00`、`durationMs=60000`（端点差，未叠加）、`queuedAt=09:59:59`，并读回 `project=facts-demo`、`cwdId=facts-worktree-aaaa`、`sessionSource=ordinary-runner`。（该合成夹具同样带无关的 `git-unavailable` 诊断。）

## 其它诚实语义与旧行兼容（单元测试覆盖）

- `tests/project-status-core.test.ts` 还覆盖：仅 queued 行 → `startSemantics=queued`、`startedAt=unknown`、不造 duration；ended 行缺 `startedAt` 但有 `endedAt+durationMs` → `startSemantics=inferred`、`startedAt.state=partial`（值为 `endedAt-durationMs`）；无可用起点/终点证据 → `startSemantics=unknown`；旧 v1 单行保持旧投影（golden 未漂移）。
- 未将缺项推成完成：所有 open/partial 行的 `delivered=unknown`、`endedAt=unknown`、`durationMs=unknown`、`observedMinutes=unknown`，且 `flow runs` 不输出伪造的 `exitCode`/`failure`。
