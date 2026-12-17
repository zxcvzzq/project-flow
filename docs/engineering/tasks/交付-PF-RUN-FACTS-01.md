---
title: 交付记录 · PF-RUN-FACTS-01 可重放的 attempt 与真实起止
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: dsh-deepseek
last_verified: 2026-12-18
verified_against: 0690b7100f0a089d7ba06b939ee1b6e4e8412145
---

# 交付记录：PF-RUN-FACTS-01

## 一句话结果

在冻结写集内扩展普通 `flow run` 写入与 `runs`/`project-status` 读模型：新行保留 `schemaVersion:1` 并显式记录 `project/projectKey/taskId/runId/attempt/role/queuedAt/startedAt/endedAt/cwd/cwdId/sessionSource/sessionRef`（`at` 为收尾时刻、`durationMs=endedAt-startedAt`），spawn 前把 queued/started 开放行写入普通 clone 分区账本并在结束时原位替换，崩溃只留开放行；读模型对 open 行给 `run-partial` partial 诊断、对同键冲突给 `run-key-conflict` 且保留 `roleCandidates` 角色歧义，支持 queued/observed/inferred/unknown 起点语义且不把缺项推成完成或再次叠加 `durationMs`；旧 v1 行保持原投影（documented legacy compatibility）。候选交付提交 D1=`0690b7100f0a089d7ba06b939ee1b6e4e8412145`（本回执与 manifest 在随后同工具提交中落盘；不声称恢复历史 `021c609`，不声称旧审计适用）。

## 变更文件

- `src/core/agent-runs.ts`
- `src/commands/run.ts`
- `src/commands/agent-runs.ts`
- `src/core/project-status.ts`
- `tests/agent-runs.test.ts`
- `tests/project-status-core.test.ts`
- `docs/engineering/evidence/PF-RUN-FACTS-01/verify-positive.mjs`
- `docs/engineering/evidence/PF-RUN-FACTS-01/verify-negative.mjs`
- `docs/engineering/evidence/PF-RUN-FACTS-01/positive.md`
- `docs/engineering/evidence/PF-RUN-FACTS-01/negative.md`
- `docs/engineering/evidence/PF-RUN-FACTS-01/regression.md`
- `docs/engineering/evidence/PF-RUN-FACTS-01/raw/positive-raw.json`
- `docs/engineering/evidence/PF-RUN-FACTS-01/raw/positive-raw.stderr`
- `docs/engineering/evidence/PF-RUN-FACTS-01/raw/negative-raw.json`
- `docs/engineering/evidence/PF-RUN-FACTS-01/raw/negative-raw.stderr`
- `docs/engineering/evidence/PF-RUN-FACTS-01/raw/red-before.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/raw/green-targeted.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/raw/typecheck.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/raw/npm-check.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/manifest.json`
- `docs/engineering/tasks/交付-PF-RUN-FACTS-01.md`

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| C1 | 达成（builder 自检）：临时 clone 两个 worktree 跑两次 `flow run`（一次两候选：quota 失败后成功），`flow runs --json` 逐键读回 3 条新行 + 1 条旧 v1 行（`invalid=0,total=4`）；旧 v1 行无新字段保持原投影；同 run 两候选共享 `runId/cwdId`，两 worktree `cwdId/cwd` 不同而 `projectKey` 相同；每条新行 `at=endedAt` 且 `durationMs===endedAt-startedAt`（真实端点差）；`project-status` 读到同账本 4 行 | `docs/engineering/evidence/PF-RUN-FACTS-01/positive.md`、`raw/positive-raw.json`（脚本 exit 0，30 项断言） |
| C2 | 达成（builder 自检）：真实 SIGKILL 中断仅留 started 行，`flow runs` 标 `phase=started partial=start-only` 且无 `exitCode/endedAt`，`project-status` 给 `run-partial`、`endedAt/durationMs/delivered` 均 unknown 且未推成完成；重复行折叠+同键冲突给 `run-duplicate-dropped`/`run-key-conflict` 且 `roleCandidates=[auditor,builder]`；账本不可写给 queue/start/end 三条 `ledger-write-failed` 写入诊断且不伪造行；旧结束行 `at=10:01` 与 started 行合并为单 attempt，`durationMs=60000` 为端点差（非 at+duration 的 120000）；另由单元测试覆盖 queued/inferred/unknown 起点语义 | `docs/engineering/evidence/PF-RUN-FACTS-01/negative.md`、`raw/negative-raw.json`（脚本 exit 0，15 项断言）及 `tests/project-status-core.test.ts` |
| C3 | 达成（builder 自检）：实际 diff 只含冻结写集内路径；回执列 C1/C2 命令、退出码、原件与未验证；`regression.md` 给出 base/candidate 可定位 blob 与先红后绿（基线 8/8 fail exit1 → 候选 8/8 pass exit0）；fresh manifest 记录相对路径、字节数、SHA-256、来源 actor、时间与目标提交；未做独立审计/签批 | `docs/engineering/evidence/PF-RUN-FACTS-01/regression.md`、`manifest.json`、`raw/red-before.log`、`raw/green-targeted.log`、`raw/npm-check.log` |

## 验证证据

1. C1 正例：`TMPDIR=/tmp node docs/engineering/evidence/PF-RUN-FACTS-01/verify-positive.mjs` → exit 0，`raw/positive-raw.json`（30 checks 全 true；run1/run2/runs/project-status 退出码均 0）。
2. C2 反例：`TMPDIR=/tmp node docs/engineering/evidence/PF-RUN-FACTS-01/verify-negative.mjs` → exit 0，`raw/negative-raw.json`（15 checks 全 true；包含真实 SIGKILL 中断、重复/冲突、账本不可写、旧行收尾时刻合并）。
3. 定向新增用例：`TMPDIR=/tmp node --test --test-name-pattern='PF-RUN-FACTS-01' tests/agent-runs.test.ts tests/project-status-core.test.ts` → `tests 8 / pass 8 / fail 0`，exit 0（`raw/green-targeted.log`）；同一组测试对基线 `1a682b6` 临时导出树先红 `0 pass / 8 fail`，exit 1（`raw/red-before.log`）。
4. 类型检查：`npm run typecheck` → exit 0（`raw/typecheck.log`）。
5. 全量回归：`TMPDIR=/tmp npm run check` → typecheck exit 0 + `tests 1222 / pass 1222 / fail 0`，exit 0（`raw/npm-check.log`；因 harness 默认 TMPDIR 位于含 `$HOME/.git` 的目录、既有非 git 用例前提不成立，基线同样会失败，故命令显式设置 `TMPDIR=/tmp`，未改产品判定逻辑）。
6. 未运行项：未运行正式 gate、push、merge、auto --yes、release、独立审计或签批；未运行 check-return 于回执写入前（最终提交后由 builder 另行自检，不在回执中预写结果）。

## 未验证

- 未做独立审计/正式签批/正式状态设置；本回执仅为独立 Builder 的本地候选自检。
- 真实外部执行器/供应商网络中断未复现；C2 中断以本地假执行器 + 真实 SIGKILL 进程验证。
- 旧 v1 单行仍保留既有投影（兼容 golden/旧测试），其纠正后的 inferred 起点语义只在 lifecycle 行及 legacy-end+start 合并中体现；未改动旧单行既有输出字段。
- 未覆盖并发多写者下 open 行替换的实际竞争压力测试（复用同一 `<file>.lock`，但本轮只验证了顺序双 worktree 与既有并发 append 回归）。
- 环境说明：默认 harness TMPDIR 造成既有非 git 用例环境性失败（基线同样），本轮通过显式 `TMPDIR=/tmp` 完成全量回归；该环境因素未写成产品修复。

## 自决记录

- 选择把 queued/started 开放行写在普通 `agent-runs.jsonl` 并用同一锁原位替换而非新增 sidecar：复用 clone 分区与既有读模型/命令层白名单，且崩溃时天然留下 start 行；未越出冻结写集。
- 为保持既有 golden/旧测试逐字节兼容，旧 v1 单行投影不改字段/值，只对带 lifecycle 字段的新行及 legacy-end+open-start 合并输出新可选字段；新字段均为可选附加，不破坏 v1 契约。
- 新增 `run-partial` 诊断与 `ledgerDiagnostics` 结构化写入诊断；同键冲突保留最早 `at` 记录并追加 `roleCandidates` 显示角色歧义，不静默选边。
- 测试命令显式使用 `TMPDIR=/tmp` 以绕开 harness 环境（home 为 git 仓库）导致的既有基线伪失败；未修改环境判定代码。

## 需要人工复核

- 独立复核/审计与正式签批由后续角色执行；请复核 `run-partial`/`ledger-write-failed` 诊断命名与旧 v1 单行兼容边界是否满足冻结合同预期。
- 请确认在目标环境中 `TMPDIR=/tmp` 的测试入口约定（或由 CI 提供不在仓库祖先链内的临时目录）。

## 需要决定

无新增

## 经验系统交付检查

- 采用：`LESSON-GEN-003`（独立复核实际结果）——C1/C2 均以临时 clone、真实 SIGKILL 与用户 CLI 实际输出取证，未以口头推断代替结果。
- 未采用：`OP-006`（按任务包 rejected：本片优先采用冻结快照中与独验反例直接对应的条目，不另注入泛标签命中）。
- 新增：无新增。

## 本次发现

无新增
