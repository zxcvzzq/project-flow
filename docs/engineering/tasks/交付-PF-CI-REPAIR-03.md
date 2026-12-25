---
title: 交付记录 · PF-CI-REPAIR-03 GitHub Actions macOS runner 剩余 9 项测试失败的测试夹具最小修复
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-ci-repair-03
last_verified: 2026-12-25
verified_against: 63187481de964a61ed92bea3117d4bff00827780
---

# 交付记录 · PF-CI-REPAIR-03

## 一句话结果

仅改 `tests/e1-four-entry.test.ts` 与 `tests/eval-matrix.test.ts` 两份测试夹具：测试 git 仓库在本地关闭 `maintenance.auto=false` / `maintenance.autoDetach=false` / `gc.auto=0` 并在 commit 追加同值 `-c` 覆盖（`treeSnapshot` 全目录含 `.git/**` 逐文件校验保持原样）；`buildSharedFixture()` 在重签 canonical 摘要前把 4 份临时任务 `task.repo.path` 重写为 `REPO_ROOT`（branch/head/tree 不变），并新增可移植性正向断言与不存在外部 `repo.path` 的 fail-closed 负例。先红后绿落仓、OP-008 独占 `npm run test:coverage`（2875/2875 pass，all files lines 91.58 / branches 76.94 / functions 96.12）与独占完整 `npm run check`（2875/2875 pass）均真实 exit 0；未改 `src/**`、workflow、覆盖率阈值或历史冻结包。真实 GitHub Actions `macos-latest` workflow 与在线 `npm run deps:check` 仍待 lead 合入推送后验证。

## 变更文件

- `docs/engineering/evidence/PF-CI-REPAIR-03/C1-e1-git-maintenance-red-green.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03/C2-eval-matrix-portability-red-green.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03/C3-workflow-equivalent-and-coverage.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03/C4-exclusive-full-check.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-green.ended.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-green.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-green.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-green.started.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-red.ended.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-red.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-red.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-red.started.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-1.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-1.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-2.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-2.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-3.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-3.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-4.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-4.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-5.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C1-e1-repeat-5.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C2-eval-matrix-green.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C2-eval-matrix-green.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C2-eval-matrix-red.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C2-eval-matrix-red.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C2-green.ended.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C2-green.started.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C2-red.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-build.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-build.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage-post.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage-pre.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage-ps-summary.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-coverage.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-docs-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-docs-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-post-build-git-status.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-typecheck-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-typecheck.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C3-typecheck.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check-post.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check-pre.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check-ps-summary.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C4-full-check.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-check-return.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-check-return.json`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-check-return.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-commit.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-delivery-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-delivery-check.json`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-delivery-check.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-diff-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-diff-check.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-diff-check.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-file-sanity.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-forbidden-zero.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-git-status-before-commit.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-receipt-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-receipt-check.json`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-receipt-check.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-scope-name-status.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-task-preflight.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-task-preflight.json`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-task-preflight.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-task-validate.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-task-validate.json`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/C5-task-validate.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/op008-sampling-c3-as-run.sh`
- `docs/engineering/evidence/PF-CI-REPAIR-03/logs/op008-sampling.sh`
- `docs/engineering/tasks/交付-PF-CI-REPAIR-03.md`
- `tests/e1-four-entry.test.ts`
- `tests/eval-matrix.test.ts`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过 | 基线新增 `CI3 git fixtures disable background maintenance and treeSnapshot still covers .git internals` 用例先红 exit 1（27 tests / 26 pass / 1 fail：`git config --local --get maintenance.auto` status 1）；在 `initGit`（:82）与 `writeSealedFixture`（:217）写本地配置与 commit `-c` 后同命令 exit 0（27/27 pass），连续 5 轮全 exit 0 / 27 pass；`treeSnapshot`（:58）未弱化且断言 `.git/**` 新增/改写可被捕获。见 `C1-e1-git-maintenance-red-green.md`。 |
| C2 | 通过 | 先加两条用例：4 份临时任务 `repo.path===REPO_ROOT` 且 canonical 摘要/摘要哈希一致；负例将 `repo.path` 设为不存在外部目录重签后 `prepareEvalMatrix` 成功、`runEvalMatrix` 返回 `globalStop.reason==='evidence_integrity_failure'`、`detail` 匹配 `/task\.repo\.path does not resolve/`、`readMarkers===0`。未改夹具先红 exit 1（14 tests / 13 pass / 1 fail：actual `/Applications/My_everything/dsh/project-flow` vs expected 工作树路径）；`buildSharedFixture()` 在摘要前 `task.repo={...task.repo,path:REPO_ROOT}` 后 exit 0（14/14 pass）。见 `C2-eval-matrix-portability-red-green.md`。 |
| C3 | 通过 | 干净树 `f994c744…`：`npm run typecheck` exit 0；OP-008 独占 `/usr/bin/time -p npm run test:coverage` exit 0（2875 tests / 2875 pass / 0 fail / 0 cancelled / 0 skipped；all files 91.58 / 76.94 / 96.12 达 88/68/94；pre/post 0、mid 34 样本 304 OWNED 行、EXTERNAL=0，root_pid 26040）；`npm run docs:check` exit 0；`npm run build` exit 0，`dist/build-info.json` 生成（commit f994c744…、dirty=false），`git status --porcelain` 0 行且 `dist/` 被忽略。见 `C3-workflow-equivalent-and-coverage.md`。 |
| C4 | 通过 | 干净树 `a19f8a36…` 上 OP-008 独占 `/usr/bin/time -p npm run check` → exit 0（2875 tests / 2875 pass / 0 fail / 0 cancelled / 0 skipped，duration_ms 494073.410167，real 495.22）；pre/post 0、mid 33 样本 362 OWNED 行、EXTERNAL=0，root_pid 15534；见 `C4-exclusive-full-check.md`。 |
| C5 | 通过 | 相对 `S_CI3` diff 严格仅 `tests/e1-four-entry.test.ts`、`tests/eval-matrix.test.ts`、`docs/engineering/evidence/PF-CI-REPAIR-03/**`、本回执；`src/**`、`.github/**`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`docs/engineering/plans/PF-TOKEN-02-EVAL-01/**`、`tests/fixed-layout-custody.test.ts` 零字节改动，无新依赖/二进制/符号链接；`git diff --check` exit 0；task validate / task preflight / receipt check / delivery check 全 exit 0（0 error）；状态 READY_FOR_REVIEW，在分支 `pf-ci-repair-03` 本地提交，未 push/gate/merge。见 `C5-scope-and-delivery.md`。 |

## 验证证据

- **C1 先红→后绿**：`node --test tests/e1-four-entry.test.ts` 先红 **exit 1**，27 tests / 26 pass / 1 fail（`git config --local --get maintenance.auto` status 1）；修复后同命令 **exit 0**，27 tests / 27 pass / 0 fail / 0 cancelled / 0 skipped（duration_ms 11648.869、real 11.70）；连续 5 轮重复均 exit 0 / 27 pass（`logs/C1-e1-{red,green,repeat-1..5}.*`）。
- **C2 先红→后绿**：`node --test tests/eval-matrix.test.ts` 先红 **exit 1**，14 tests / 13 pass / 1 fail（actual `/Applications/My_everything/dsh/project-flow` vs expected `.../.worktrees/pf-ci-repair-03`）；修复后 **exit 0**，14 tests / 14 pass / 0 fail / 0 cancelled / 0 skipped（duration_ms 216517.861875、real 216.57）；负例在红/绿态均断言 `evidence_integrity_failure` + `/task\.repo\.path does not resolve/` + 零 marker（`logs/C2-eval-matrix-{red,green}.*`）。
- **C3**：干净树 `f994c744…` 上 `npm run typecheck` exit 0；独占 `test:coverage` exit 0（2875 pass / 0 fail、覆盖率 91.58 / 76.94 / 96.12）；`docs:check` exit 0；`build` exit 0（dist/build-info.json 生成、`git status --porcelain` 空）；OP-008 pre/post 0、mid 34 样本 EXTERNAL=0（`logs/C3-*`、`logs/op008-sampling*`）。
- **C4**：干净树 `a19f8a36…` 上独占 `npm run check` exit 0（2875 tests / 2875 pass / 0 fail / 0 cancelled / 0 skipped，0 todo）；pre/post 0、mid 33 样本 362 行全 OWNED、EXTERNAL=0（`logs/C4-full-check*`）。
- **C5 机械**：`task validate`、`task preflight`、`receipt check`、`delivery check --base=63187481de964a61ed92bea3117d4bff00827780 --json` 全 exit 0（0 error），`git diff --check` exit 0，`check-return` exit 0；写集/禁止路径/文件类型核对见 `C5-scope-and-delivery.md` 与 `logs/C5-*`。

## 未验证

- 真实 GitHub Actions `macos-latest` workflow 跑通与在线 `npm run deps:check` 须由 lead 合入推送后以 `gh run view` 核实真绿；本次离线未联网、未触发 Actions，也未运行含 `npm audit --omit=dev` / `npm outdated` 的 `deps:check`。
- 本 CI 仅覆盖根仓 `tests/*.test.ts`，不覆盖独立子包 `dsh-pf-route-config/test/*.test.mjs` 与 Windows/Linux 运行环境。

## 自决记录

- 采用“先只加回归用例、暂不改夹具”的先红做法并保留红态原日志；先提交 `f994c74`（两测试文件 + C1/C2 原件），再提交 `a19f8a3`（C1–C3 证据与 C3 原件），C4 在干净树 `a19f8a3` 上执行，最终提交补入 C4/C5 证据与本回执；未改任务包、判据或 `allowed_paths`。
- C2 负例使用独立临时根并重写 arms 的 clone/runtime/prompt 路径，避免与共享 fixture 已写 prompt 冲突；仅在临时任务副本上重签 canonical 摘要与 `taskSha256`/`bookSha256`，不改共享原任务文件与任何 `src/**`。
- C3 的 OP-008 采样包装脚本在写完 `C3-coverage.exitcode` 后，末行元数据拼接引用了子 shell 未导出计数变量，`set -u` 使包装脚本退出 1；`C3-coverage.exitcode`（0）、完整输出与 pre/mid/post ps 样本完整，结束时刻取自 post 快照头、real 取自日志；C4 使用修正后的脚本，未重复覆盖率运行。
- 覆盖率与全量日志先写仓库外 staging 再复制进证据目录，运行期工作树 clean；`npm run build` 的 `dist/build-info.json` 因此为 `dirty=false`，`dist/` 被 `.gitignore` 忽略未提交。
- 依 lead 一次性独占授权直接完成 C3/C4，不需中途等待 `RUN_FULLCHECK`；未运行 `npm run deps:check`、未联网、未 push、未 gate、未 merge main。
- 为使 `git diff --check` exit 0，4 个原始日志（`logs/C2-eval-matrix-red.log`、`logs/C3-coverage.log`、`logs/C3-coverage-mid.ps.txt`、`logs/C4-full-check-mid.ps.txt`）仅做行尾空格清理，其余内容未改。

## 需要人工复核

无。

## 需要决定

无

## 经验系统交付检查

- 采纳 OP-008：C3 `npm run test:coverage` 与 C4 完整 `npm run check` 均以独占窗口 + pre/mid/post `ps` 采样执行（root_pid 26040 / 15534；mid 34 / 33 样本；OWNED 304 / 362 行；EXTERNAL 0 / 0）。
- 拒绝 L-001（跨入口判定分叉，本任务不涉及）、OP-003（git hooks，不涉及）、OP-004（托管块幂等合并，不涉及）、OP-009（封存锁删除顺序，不涉及）、OP-012（预算 reserve/begin 生命周期，不涉及）。
- 三源检索记录：operator 命中 OP-008；project 命中 L-001（拒绝）；通用库 `kit.state=unavailable`（目录不存在，未检索，不称无匹配）。
- 无新增经验：`无新增`。

## 本次发现

无新增
