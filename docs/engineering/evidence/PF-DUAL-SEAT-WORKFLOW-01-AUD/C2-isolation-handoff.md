# C2 独立证据 · 预检、独立工作区、交接与基线保护

## 源码审阅（D 版本）

- `src/core/dual-seat.ts:99-130`：`exactKeys` 严格字段集；`nonEmptyString`；`absolutePath` 拒绝 NUL/相对路径；`existingRegularFile` 用 lstat 且要求 `isFile()`（符号链接到文件不算普通文件）。`parseDualSeatPlan:143-166`：schemaVersion=1、kind、workflowId 非空、baseSha `/^[0-9a-f]{40}$/`、seatId 互异（含 trim 后）。
- `src/commands/dual-seat.ts:230-320` `preflightDualSeat`：state-dir lstat 必须不存在；builder.workdir lstat 普通目录（拒绝 symlink）、realpath；`git rev-parse --show-toplevel`==builder realpath；git common-dir 可解析；HEAD 必须==baseSha；`git status --porcelain=v1 --untracked-files=all` 空；reviewer.workdir lstat 必须为 null；父目录 statSync 必须存在且为目录；reviewerCanonical=realpath(parent)+basename；`isWithinOrEqual` 双向拒绝重叠；state-dir canonical 不得在两 workdir 内；两个 task 由 `parseTaskPackageJson` 解析，builder.role=builder、reviewer.role∈{auditor,reviewer}、taskId 不同。
- `src/commands/dual-seat.ts:614-655`：builder 直接调用 `runTask({taskPath,bookPath,modelsPath?,dir,cwd,dryRun:false})`；序列化 `serializeRunResult` 写 `builder-result.json`；成功条件 `builderResult.ok && builderResult.delivered && builderResult.checkReturn?.exitCode === 0`，随后再验 `gitWorktreeClean`、HEAD 非空且≠baseSha、`git merge-base --is-ancestor baseSha headD`；任一不满足立即 `fail('builder', …)` 返回（不启 reviewer）。
- `src/commands/dual-seat.ts:657-738`：reviewer clone 只在 `dirname(reviewerTarget)` `git clone --quiet --no-local --no-hardlinks <builderReal> <reviewerTarget>`，环境 `GIT_ALLOW_PROTOCOL=file`（阻断其它协议）；`git checkout --quiet --detach headD`；lstat/realpath 后 HEAD 必须==headD；`git rev-parse --git-common-dir` 必须 != builderCommon 且落在 reviewerReal 内；`snapshotWorktree` 两工作区（跳过顶层 `.git`，符号链接不跟随，按目标串哈希）写 `baseline.json`，并记 digest/文件数。
- `src/commands/dual-seat.ts:582-590` `isAllowedReviewerChange`：删除一律拒绝；只接受 `after[path].kind==='file'`（symlink/other 拒绝）；要求 `matchesAny(task.allowedPaths, path)` 且路径为 reviewer task 的 `docs/engineering/tasks/交付-<id>.md` 或 `docs/engineering/evidence/<id>/` 前缀。`764-793`：reviewer 后先比对 builder 工作区 snapshot/HEAD/common-dir（变化→`builder_workdir_mutated`）、`builder-result.json` sha（→`builder_artifact_mutated`）、reviewer HEAD（→`reviewer_head_changed`）、reviewer 工作区 diff，越界→`reviewer_boundary_violation`；最后才进入交付/结论检查。
- 只允许本地 git：`gitRun` 设置 `GIT_TERMINAL_PROMPT=0`，clone 额外 `GIT_ALLOW_PROTOCOL=file`（`src/core/dual-seat.ts:220-237`）。

## 独立实跑证据

脚本 `scripts/audit-scenarios.mjs` + `scripts/audit-lib.mjs`；结果 `raw/audit-scenarios.json`；运行：`AUDIT_D_CLI=<D>/src/cli.ts node scripts/audit-scenarios.mjs`，exit0。

- 预检拒绝（15 例，见 C1/`raw/audit-negatives.json`）：全部 exit2、稳定 code、无 state、无 executor 事件、无 stack。包括 builder 非 git/不存在/错 HEAD/dirty/symlink/非根，reviewer 已存在/父缺失/父为文件/重叠，state-dir 已存在/位于 workdir 内，角色/taskId/task 包非法。
- builder 失败不启 reviewer（`events` 只有 builder 1 行，reviewer 0 行，exit1、state.failed）：`builder_no_receipt`、`builder_write_no_commit`、`builder_commit_then_dirty` 均 `builder_not_delivered`；builder 尝试记录 `statusAtStart=builder_running`。
- 成功交接（success）：reviewer executor 的 event 记录 `statusAtStart=reviewer_running`、`cwd=<root>/reviewer`、`head=<builderCommit>`、`seen='built by fake builder'`；`reviewerSawBuilderChange:true`；`builderHeadIsCommit:true`（builder HEAD==handoff.builderCommit==reviewer HEAD==handoff.reviewHead）；`builderWorktreeClean:true`；`commonDirsDistinct:true` 且分别等于 state 记录的 common-dir、reviewer common-dir 位于 reviewer 目录内；`reviewerSawBuilderUnchanged:true`（reviewer 启动时读到的 builderHead/builderReceiptSha/builderResultSha 与最终 state 的 builder.commit/receiptSha256/resultSha256 相同）。
- reviewer 边界失败均 exit1、state.failed、稳定 code（`raw/audit-scenarios.json`）：改源码 `src/feature.ts`→`reviewer_boundary_violation`；新增 `not-allowed.txt`（allowed 外）→`reviewer_boundary_violation`；删 `README.md`→`reviewer_boundary_violation`；改 builder 工作区→`builder_workdir_mutated`；改 `builder-result.json`→`builder_artifact_mutated`；reviewer commit 改 HEAD→`reviewer_head_changed`；reviewer 进程非零退出→`reviewer_not_delivered`；reviewer 无结论→`review_conclusion_invalid`。
- reviewer 合法闭环：`ACCEPTED_WITH_LIMITATION`、`CHANGES_REQUESTED`、`BLOCKED` 均 exit0 completed（成功例与两项结论例），证据与收据仍在 reviewer clone 内。role=reviewer 的 reviewer task 也成功（`reviewer_role_reviewer` exit0）。
- dry-run 零写：`raw/audit-negatives.json` dryRun：exit0，state-dir 不存在，events 文件不存在，flowHome 为空目录（无 ledger），首行含 dry-run 说明（非 JSON 时）。

## 隔离声明

- 帮助（C1）明确写“path/process/role capability layer, not an OS sandbox: it cannot stop an executor from chmod, reading outside its clone, or other host-level actions”，且列明真实模型/网络/签名身份/并发/自动重试不在 MVP。
- D 回执 `未验证` 第 3 条同样声明 OS 沙箱/恶意用户越权未实现。未发现夸大。

## Finding F1（P1，C2 可观测未满足）：无 estimate 的 reviewer task 可让 writable executor 实际执行并 completed

- 复现：`scripts/audit-negatives.mjs` 的 `writable` 段（结果 `raw/audit-negatives.json` → `writable`）。fixture 自建临时 git repo、fake executor、临时 models；reviewer 任务 role=`auditor`、无 `estimate` 字段（由 `parseTaskPackageJson` 正常接受的合法 legacy 形态，且本审计成功例的默认 fixture 即无 estimate）；models.profiles.auditor 选 `reviewer-model` → executor `reviewer-exec` 未设 `readOnly:true`。
  - 加 `estimate.primary='reviewer-model'` 时：exit1、state.failed phase=reviewer、code=`reviewer_readonly_gate`、reviewer executor 未运行（events 仅 builder 1 行）。这与 D 测试 `tests/dual-seat.test.ts:884-903`（`buildFixture` 默认设置 estimate.primary）一致。
  - 不加 estimate 时：exit0、ok:true、status=`completed`、reviewDecision=`ACCEPTED_WITH_LIMITATION`、reviewer executor 实际执行（events 含 reviewer 1 行，临时 fixture root=/var/folders/.../pf-ds-audit-6uPkCp，state 在 `<root>/state/state.json`）。
- 源码位置：`src/commands/run.ts:134-144` `assertReadOnlyEligible` 只在 role=auditor/reviewer 时检查模型别名对应 executor 的 `readOnly===true`；调用点仅 `src/commands/run.ts:894-896`（`estimate.primary` 冻结时）与 `:897-907`（`estimate.fallback`）；无 estimate 时 profile 解析出的候选不经过该 gate。D 的 `src/commands/dual-seat.ts:740-755` 只调用 `runTask` 并在 catch 中按错误文本 `/not read-only/i` 映射 `reviewer_readonly_gate`，自身没有对 reviewer 角色、所选 models/profile/executor 的只读资格做任何预检；`run.ts` 本次未改。
- 影响：C2 要求“reviewer 继续走现有只读 executor gate（auditor/reviewer 不可选 writable executor）”以及审计判据 C2“reviewer 被现有只读 executor gate 约束（writable executor 拒绝且未执行）”。对合法、无 estimate 的 auditor/reviewer 任务，双席入口不拒绝 writable executor，反而以 completed/exit0 结束并已执行该 writable executor，只读隔离保证不成立；C5 的对应测试只覆盖 estimate.primary 场景，未覆盖该形态。
- 建议：在双席预检/调用前按 reviewer role 对将要使用的 models/profile 的所有候选 executor 复用/调用只读资格检查（无 estimate 时也检查 resolveProfile 结果），不满足则在任何 state/进程写入前 exit2（或至少 failed 且不启动 reviewer 进程）；补充 tests/dual-seat.test.ts 的无 estimate writable reviewer 负例。

## 结论

C2 not met（F1）。其余预检、独立 clone、交接、基线保护与稳定 code 均有独立实跑证据；P1 缺陷导致 C2 的只读 gate 可观测不成立。
