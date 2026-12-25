# C2 — eval-matrix 临时任务副本 repo.path 可移植性与 fail-closed 负例：先红后绿

- 任务：`PF-CI-REPAIR-03`（builder）
- 基线：`S_CI3=63187481de964a61ed92bea3117d4bff00827780`（tree `d6a35abdb3b85b707b4c8662f20661680f950bfa`）
- 工作树：`PF_CI3_WORKTREE=/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-03`（与冻结任务书里硬编码的 `/Applications/My_everything/dsh/project-flow` 不同）；`REPO_ROOT` 由 `tests/eval-matrix.test.ts` 以 `new URL('..', import.meta.url)` 解析。
- 日志：`docs/engineering/evidence/PF-CI-REPAIR-03/logs/`

## 先红（exit 1）

- 在基线 `tests/eval-matrix.test.ts` 上先新增两条回归用例（修复后位于 `:632` 与 `:651`）：
  1. 正向：`getShared()` 的 4 份临时任务 JSON 均满足 `task.repo.path === REPO_ROOT`，`repo.branch/head/tree` 保持 `main` / `EVAL_BASE` / `a83656aba98232b438eb17b6d41430a1e27f6c7d`，`canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 同时等于任务与任务书 `authoring.content_sha256`，且 `taskSha256` / `bookSha256` 与临时文件字节一致。
  2. 负向：以临时根目录下 `nonexistent-foreign-host/project-flow` 作为 T1 临时任务 `repo.path`，重算 canonical 摘要与 `taskSha256`/`bookSha256`，使用独立 prepare 根/arms 运行 `prepareEvalMatrix` + `runEvalMatrix`；断言 `result.globalStop?.reason === 'evidence_integrity_failure'`、`detail` 匹配 `/task\.repo\.path does not resolve/`、`readMarkers(fixture.markerDir).length === 0`。
- 未改 `buildSharedFixture()` 前运行 `node --test tests/eval-matrix.test.ts` → **exit 1**；`ℹ tests 14 / pass 13 / fail 1 / cancelled 0 / skipped 0`；正向用例失败：`actual '+ /Applications/My_everything/dsh/project-flow'` vs `expected '- /Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-03'`。负向用例在未修复夹具时已通过（说明 fail-closed 行为由产品侧独立保证）。原件：`logs/C2-eval-matrix-red.log`、`logs/C2-eval-matrix-red.exitcode`、`logs/C2-red.meta.txt`。

## 修复（仅 `tests/eval-matrix.test.ts`）

- `buildSharedFixture()`（`:168`）读到冻结任务 JSON 后、在计算 `canonicalAuthoringTaskBookDigest` 之前加一行：`task.repo = { ...task.repo, path: REPO_ROOT };`，保留原 `branch`/`head`/`tree`；随后照常重签 canonical 摘要并在临时目录写副本。
- 未改 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**` 或 `src/commands/run-evidence.ts`。

## 后绿（exit 0）

- 同一命令 `node --test tests/eval-matrix.test.ts` → **exit 0**；`ℹ tests 14 / pass 14 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 216517.861875`（real 216.57）。既有 12 条用例与新增 2 条用例全部通过，负例对 `evidence_integrity_failure`、detail 与零 marker 的断言在绿态同样通过。原件：`logs/C2-eval-matrix-green.log`、`logs/C2-eval-matrix-green.exitcode`。
