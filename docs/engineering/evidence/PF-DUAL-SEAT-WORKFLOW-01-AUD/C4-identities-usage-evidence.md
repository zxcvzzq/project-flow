# C4 独立证据 · 两席身份、会话、用量、结果与收据分别可核

数据源：`raw/audit-scenarios.json` 的 success（独立 fixture：临时 git seed、fake executor、临时 state-dir）与 `raw/c4-success-extract.json`（从该 state/结果文件原样抽取）；并用实际文件 sha256 重新计算，不只看 state 摘要。

## 两席结果文件是真实完整 RunResult

- `src/commands/dual-seat.ts:626-628`：`builderResult = runTask(...)` → `serializeRunResult(builderResult)` → 原子写 `state-dir/builder-result.json` → `applyRunResult` 摘要；reviewer 同（`:756-758`）。`serializeRunResult` 定义于既有 `src/commands/run.ts:1906`。
- 独立读回：`builderResultEqualsState=true`、`reviewerResultEqualsState=true`（逐字段比较 runId/taskId/profile/model/receiptPath/attempts/usageSummary）；两结果文件均含 ok=true、delivered=true、checkReturn.exitCode=0、attempts（1 条，exitCode 0）。`builderHasCheckReturn0=true`、`reviewerHasCheckReturn0=true`。
- 未交叉复制：两文件 runId 分别 `aafa8876-12b2-4497-914b-6195427e2469`（builder）与 `2362b131-ba07-4864-a083-1bf2e98f7d10`（reviewer）；taskId=`AUD-DS-BUILD`/`AUD-DS-REVIEW`；role=`builder`/`auditor`；receiptPath 分别 `docs/engineering/tasks/交付-AUD-DS-BUILD.md` 与 `交付-AUD-DS-REVIEW.md`。

## 哈希与路径可核

- `resultSha256`：builder result 实测 sha256==state.builder.resultSha256（`builderResultShaMatches:true`）；reviewer 同。
- `receiptSha256`：对 `<workdir>/<receiptPath>` 实际文件重算，分别等于 state 记录（`builderReceiptShaMatches:true`、`reviewerReceiptShaMatches:true`）；state 另存 `receiptAbsolutePath`/`receiptPath`。
- `seatsBySeatId` 键为两个 seatId（`seat-builder`、`seat-reviewer`），可按 seatId 独立读回各自摘要；两席 `startedAt`/`endedAt` 独立时间戳（builder 11:33:15.882Z–11:33:16.426Z，reviewer 11:33:16.523Z–11:33:16.983Z）。
- 隔离目录：state.builder.workdir 与 state.reviewer.workdir 均为 realpath（`/private/var/folders/.../builder` 与 `.../reviewer`，reviewer 新 clone 不存在于初始）；两席 gitCommonDir 分别是各自目录下 `.git`，互不相同（`commonDirsDistinct:true`），与 state/handoff 记录一致。

## 身份、commit 与交接字段

- builder：`head=commit=handoff.builderCommit=c9a722b19eed72985d78ce44550eb7e90dbad4f5`（≠baseSha）；`baseHead=null`（builder 从 baseSha 开始，commit 由 `git rev-parse HEAD` 读取）。
- reviewer：`baseHead=c9a722b1…`、`reviewHead=c9a722b1…`、`head=null`；handoff.reviewerBaseHead==handoff.reviewHead==builderCommit。实跑 reviewer clone `git rev-parse HEAD` == 该 D 且 `builder-change.txt` 可见（C2）。
- 两席 role/taskId/receiptPath 不同（`taskIdsRolesReceiptsDistinct:true`）；runId 存在且不同（`runIdsPresentDistinct:true`）。
- 摘要字段齐全：两 SeatState 均含 seatId、role、taskId、runId、profile、model、modelKnown、attempts、usageSummary、usageKnown、usageSource、receiptPath、receiptSha256、resultFile、resultSha256、startedAt、endedAt、workdir、taskPath、bookPath、gitCommonDir、head、commit、baseHead、reviewHead、invocationId、sessionId、session。builder profile=`builder` model=`builder-model` modelKnown=true；reviewer profile=`auditor` model=`reviewer-model` modelKnown=true。

## 会话与用量

- 离线 fake executor 无 runEvidence：`session={source:'runId', runId:<runId>, logicalSessionRef:<runId>, invocationId:null, sessionId:null}`，不伪造 session；`invocationId=null、sessionId=null`。
- 用量：两席 `usageSummary` 原样取自 RunResult——`usageEvents:1`、`durationMs.sumKnown=412`（builder）/`385`（reviewer）且 known=1；`metrics.input/output/cacheRead/total.sumKnown=null`、known=0、unknown=1；`byResolvedIdentity=[{provider:null, model:null, usageEvents:1, metrics…sumKnown:null}]`；`usageKnown=false`、`usageSource='runTask.usageSummary'`。没有把缺失 token 填 0，也没有把缺失 usageSummary 伪造成 0（`raw/c4-success-extract.json`）。
- 用量Known 的语义为“存在至少一个已知数值”（此处仅 durationMs 已知，token 全 unknown），state 同时保留原始 metrics，可复核。

## reviewer 全程前后 builder 不变

- reviewer 启动时由 fake executor 记录（同一真实进程）：builderHead=`c9a722b1…`、builderReceiptSha 与 builderResultSha；实测与最终 state.builder.commit/receiptSha256/resultSha256 相同（`reviewerSawBuilderUnchanged:true`）。
- 运行后独立检查：builder `git status --porcelain=v1 --untracked-files=all` 空；builder HEAD 仍为 D；reviewer 后 dual-seat 自身也重算 builder snapshot/HEAD/common-dir 与 builder-result sha（失败码 `builder_workdir_mutated`/`builder_artifact_mutated`，已由反向用例触发）。
- `baseline.json` 与 state.protectedBaseline：builder/reviewer 快照文件数各 6，digest 相同（同一提交的工作树内容），`file='baseline.json'`。

## 限制

- runEvidence 分支（真实 sessionId/invocationId 原样保留）离线未触发：runTask 的 run-evidence 需 `--run-evidence-root`，双席未提供该选项且 fake 无返回；只读代码确认 `applyRunResult:506-527` 原样保留并标 source=runEvidence。
- 这些是本地 fake 运行结果/保守估计，不是官方账单或真实模型验收。

## 结论

C4 met（runEvidence 分支未验证，属范围内限制，已记入未验证）。两席结果/收据/用量/身份独立可核，哈希重算一致，无零填充或交叉复制。
