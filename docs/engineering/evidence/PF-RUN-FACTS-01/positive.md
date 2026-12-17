# PF-RUN-FACTS-01 · C1 正例证据（builder 自检）

- 角色/席位：builder / dsh-deepseek（独立 Builder 自检，不是审计结论）。
- 范围：只读冻结写集内的普通 runner 写入与 runs 读模型；未运行 gate、push、merge、正式签批。
- 原始输出：`raw/positive-raw.json`（stdout 全量 JSON）、`raw/positive-raw.stderr`（为空）。

## 输入与对象

- 场景：临时 clone `repo`（独立 git 仓库，`.flow.json` 的 `project=facts-demo`、`kit=/kit@v4.6`）加一个 `git worktree add --detach` 工作树 `wt`；两处共跑两次 `flow run`：
  - run1 在 `repo`，候选 `bead0`（exit 1，输出 `usage limit reached`）→ `bead1`（stdout 回执，`receiptVia=stdout`），共 2 个 attempt；
  - run2 在 `wt`，单候选 `bead0` 成功，共 1 个 attempt。
- 公共配置：`FLOW_HOME` 指向临时目录；`FLOW_SESSION_ID=facts-session-1`；先向普通外部账本 `docs/engineering/evidence/agent-runs.jsonl` 追加一条旧 v1 行 `r-legacy`（无任何 lifecycle 字段）。
- 未读取或写入真实凭据、个人配置或其他项目；假执行器仅执行本地 `node -e` 回执/失败脚本，无网络、无外部系统启动。

## 命令与退出码

| 步骤 | 命令（脚本内实际 argv） | 退出码 |
|---|---|---|
| 正例脚本 | `TMPDIR=/tmp node docs/engineering/evidence/PF-RUN-FACTS-01/verify-positive.mjs` | 0 |
| run1 | `node src/cli.ts run --task=<repo>/docs/engineering/tasks/T-FACTS-POS.task.json --models=<repo>/models.json --dir=<repo> --profile=probe --json` | 0 |
| run2 | `node src/cli.ts run --task=<repo>/docs/engineering/tasks/T-FACTS-POS.task.json --models=<single-models.json> --dir=<wt> --profile=probe --json` | 0 |
| 读回 | `node src/cli.ts runs --dir=<repo> --json` | 0 |
| 读模型 | `node src/cli.ts project-status --root=<temp-root> --json` | 0 |

脚本内共 30 项断言全部通过（`raw/positive-raw.json` 的 `checks[]`），实际对象与读数：

## 逐键读回结果

`flow runs --json`：`invalid=0`，`total=4`（1 条旧 v1 + run1 的 2 个候选 + run2 的 1 个 attempt）。

| 键（taskId/runId/attempt） | model | phase | project | projectKey | cwdId | sessionSource/Ref | queuedAt → startedAt → endedAt | durationMs（端点差） |
|---|---|---|---|---|---|---|---|---|
| T-FACTS-POS/run1/1 | bead0 | ended | facts-demo | 同 clone 键 | repo-… | env:FLOW_SESSION_ID / facts-session-1 | 17:23:57.371Z → .379Z → .501Z | 122 = 122 |
| T-FACTS-POS/run1/2 | bead1 | ended | facts-demo | 同 clone 键 | repo-… | 同上 | 17:23:57.506Z → .507Z → .668Z | 161 = 161 |
| T-FACTS-POS/run2/1 | bead0 | ended | facts-demo | 同 clone 键 | wt-…（与 repo-… 不同） | 同上 | 17:23:58.831Z → .839Z → 59.006Z | 167 = 167 |
| T-OLD/r-legacy/1 | bead0 | 无（旧 v1） | 无该扩展字段 | 无 | 无 | 无 | 仅旧 `at` + durationMs=1000 | 旧投影不变 |

- 同一 run 的两个候选共享 `runId`、`cwdId`，`attempt` 为 1/2，第一次 `failure=quota`、第二次 `failure=none`；不同 worktree 的 `cwdId`/`cwd` 不同，但 `projectKey` 相同，且使用同一 clone 分区的普通账本文件（`$FLOW_HOME/runner-ledger/projects/<clone>/docs/engineering/evidence/agent-runs.jsonl`）。
- 每条新行 `at === endedAt`（收尾时刻），且 `durationMs === Date.parse(endedAt) - Date.parse(startedAt)`（真实端点差，逐毫秒相等）；`queuedAt <= startedAt <= endedAt`。
- 旧 v1 行读回保持原投影：没有 `phase`/`project`/`cwdId`/`startedAt` 等新字段，`durationMs=1000`，证明旧行兼容。
- `project-status` 读到同一账本的 4 条记录；新行的 `durationMs` fact 也等于 `endedAt - startedAt`。

## 覆盖边界

- 本证据只覆盖 C1 列出的正例行为与 builder 自检；不是独立审计，不代表旧审计适用，也不声称恢复历史 021c609 的 SHA。
- 实际临时路径、随机 runId 与时间戳见 `raw/positive-raw.json`；临时目录与 FLOW_HOME 已在脚本退出时清理。
