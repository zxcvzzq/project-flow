---
title: 交付记录 · PF-CI-REPAIR-04 第三次最小 CI 修复（4 份未锁哈希全树 .git 快照测试禁用 Git 自动维护）
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-ci-repair-04
last_verified: 2026-12-25
verified_against: ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e
---

# 交付记录 · PF-CI-REPAIR-04

## 一句话结果

仅改 4 份未锁 custody 哈希的测试文件（`tests/progress.test.ts`、`tests/delivery-check.test.ts`、`tests/exec-contract-cli.test.ts`、`tests/task-preflight.test.ts`）：临时 git 夹具在 `git init` 后写入本地 `maintenance.auto=false`、`maintenance.autoDetach=false`、`gc.auto=0`，并在 `git commit` 上追加同值最高优先级 `-c` 覆盖；新增 4 条对应回归断言。`snapshotTree`/`snapshotDir` 与 `.lock` 断言一字未改（零弱化）。4 份测试各自真实先红（exit 1）→ 修复后后绿（exit 0），`tests/progress.test.ts` 连续 5 轮均 exit 0；OP-008 独占 `npm run test:coverage` 真实 exit 0（2879 tests / 2879 pass / 0 fail，all files 91.93 / 76.96 / 96.33，均达 88 / 68 / 94）与独占完整 `npm run check` 真实 exit 0（2879/2879 pass，0 fail）；4 项机械自检全 exit 0，在本地独立分支 `pf-ci-repair-04` 提交 D_CI4（READY_FOR_REVIEW）；真实 GitHub Actions `macos-latest` workflow 与在线 `npm run deps:check` 未离线验证。

## 变更文件

- `docs/engineering/evidence/PF-CI-REPAIR-04/C1-progress-git-maintenance-red-green.md`
- `docs/engineering/evidence/PF-CI-REPAIR-04/C2-sibling-snapshot-tests-red-green.md`
- `docs/engineering/evidence/PF-CI-REPAIR-04/C3-workflow-equivalent-and-coverage.md`
- `docs/engineering/evidence/PF-CI-REPAIR-04/C4-exclusive-full-check.md`
- `docs/engineering/evidence/PF-CI-REPAIR-04/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-C2-runs.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-green.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-green.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-red.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-red.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-1.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-1.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-2.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-2.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-3.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-3.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-4.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-4.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-5.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-repeat-5.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C2-siblings-green.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C2-siblings-green.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C2-siblings-red.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C2-siblings-red.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-build.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-build.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-coverage-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-coverage-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-coverage-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-coverage.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-coverage.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-docs-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-docs-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-typecheck.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C3-typecheck.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C4-full-check-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C4-full-check-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C4-full-check-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C4-full-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C4-full-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-baseline-and-identity.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-check-return.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-check-return.json`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-check-return.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-commit-message.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-delivery-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-delivery-check.json`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-delivery-check.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-diff-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-diff-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-diff-name-status.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-diff-numstat.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-file-sanity.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-forbidden-zero.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-git-status-after-checks.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-receipt-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-receipt-check.json`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-receipt-check.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-scope-audit.json`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-task-preflight.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-task-preflight.json`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-task-preflight.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-task-validate.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-task-validate.json`
- `docs/engineering/evidence/PF-CI-REPAIR-04/logs/C5-task-validate.stderr`
- `docs/engineering/tasks/交付-PF-CI-REPAIR-04.md`
- `tests/delivery-check.test.ts`
- `tests/exec-contract-cli.test.ts`
- `tests/progress.test.ts`
- `tests/task-preflight.test.ts`

## 逐条判据结论

- **C1 通过**：`tests/progress.test.ts` 的 `GIT_ARGS`（第 44 行）追加 3 个 `-c` 覆盖；新增 `initGitRepo(dir)`（第 181 行）在 `git init -q` 后写入 3 项本地配置，3 处初始化点（第 919 / 937 / 1359 行）统一使用；新增定向回归用例（第 1383 行）断言本地 `git config --local --get` 精确返回三项值、无 `.git/objects/maintenance.lock` 与 `.git/gc.pid`、且向 `.git/` 写入探针文件后 `snapshotTree` 摘要变化。未修复基线先红 exit 1（47 tests / 46 pass / 1 fail）→ 修复后 exit 0（47/47 pass），连续 5 轮各 47 pass / 0 fail / exit 0。`snapshotTree(root)`（第 156 行）函数体未改，未跳过 `.git` 或过滤锁文件。证据：`docs/engineering/evidence/PF-CI-REPAIR-04/C1-progress-git-maintenance-red-green.md`。
- **C2 通过**：`tests/delivery-check.test.ts`（`commitAll` + `makeFixture`）、`tests/exec-contract-cli.test.ts`（`makeGitRepo` + 2 处 commit）、`tests/task-preflight.test.ts`（`makeRepo` + commit）均同步写入 3 项本地 git 配置并在 commit 追加 `-c` 覆盖；3 份文件各新增 1 条轻量本地配置回归断言。未修复基线同命令先红 exit 1（80 tests / 77 pass / 3 fail，3 条新增回归各自失败）→ 修复后 exit 0（80/80 pass / 0 fail）。`snapshotTree(dir)`、两份 `snapshotDir(dir)` 与 `tests/delivery-check.test.ts:917` 的 `!path.endsWith('.lock')` 断言均未改。证据：`docs/engineering/evidence/PF-CI-REPAIR-04/C2-sibling-snapshot-tests-red-green.md`。
- **C3 通过**：C1–C2 修复后依序 `npm run typecheck` exit 0、OP-008 独占 `/usr/bin/time -p npm run test:coverage` exit 0（2879 tests / 2879 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo；all files line 91.93% / branch 76.96% / funcs 96.33%，阈值 88 / 68 / 94 未改）、`npm run docs:check` exit 0、`npm run build` exit 0（生成 `dist/build-info.json`，`dist/` ignored 无未跟踪污染）；pre/mid/post `ps` 采样落仓，pre/post 0 行、mid 10 次采样全属本次命令进程树。未联网、未运行 `deps:check`、未触发真实 Actions（已列未验证）。证据：`docs/engineering/evidence/PF-CI-REPAIR-04/C3-workflow-equivalent-and-coverage.md`。
- **C4 通过**：干净工作树 OP-008 独占 `/usr/bin/time -p npm run check` 真实 exit 0（2879 tests / 2879 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo，real 464.26s），完整日志与 pre/mid/post `ps` 采样落仓（pre/post 0 行、mid 10 次采样全属本次 check 进程树）。证据：`docs/engineering/evidence/PF-CI-REPAIR-04/C4-exclusive-full-check.md`。
- **C5 通过**：`git diff --name-status --no-renames S_CI4` 严格仅含 6 类 allowed_paths（4 测试文件 + `docs/engineering/evidence/PF-CI-REPAIR-04/**` + 本回执），`outside_allowed=0`；`src/**`、`.github/**`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`tests/fixed-layout-custody.test.ts`、`tests/fixed-layout-init.test.ts`、`tests/e1-four-entry.test.ts`、`tests/eval-matrix.test.ts` 等禁止路径零改动；无新依赖/二进制/符号链接/`dist/` 误提交；`git diff --check S_CI4` exit 0；`task validate`、`task preflight`、`receipt check`、`delivery check --base=S_CI4`、`check-return` 全部 exit 0；十节回执如实列未验证，状态仅 `READY_FOR_REVIEW`；本地提交 D_CI4。证据：`docs/engineering/evidence/PF-CI-REPAIR-04/C5-scope-and-delivery.md` 与 `logs/C5-*`。

## 验证证据

- 基线与边界：linked worktree `/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04`，开工时 detached HEAD = `S_CI4 = ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`（tree `46a916709352ed07ebe1b75a92e9704f91c4eab3`）、`git status --porcelain` 空；最终 diff 仅允许路径。
- C1 先红后绿：`node --test tests/progress.test.ts` 在 S_CI4 + 仅新增回归断言上 **exit 1**（47 tests / 46 pass / 1 fail，`AssertionError: git config --local --get maintenance.auto:`）；修复后 **exit 0**（47 tests / 47 pass / 0 fail / 0 cancelled / 0 skipped，real 25.21s）；随后 5 轮独立进程连跑均 **exit 0**、每轮 47/47 pass / 0 fail（实耗 25.15 / 25.20 / 25.28 / 25.27 / 25.25s）。日志：`docs/engineering/evidence/PF-CI-REPAIR-04/logs/C1-progress-red.log`、`C1-progress-green.log`、`C1-progress-repeat-1..5.log` 与对应 `.exitcode`。
- C2 先红后绿：`node --test tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts` 在 S_CI4 + 仅新增 3 条本地配置回归断言上 **exit 1**（80 tests / 77 pass / 3 fail，3 条新增回归各自失败）；修复后 **exit 0**（80 tests / 80 pass / 0 fail / 0 cancelled / 0 skipped，real 14.95s）。日志：`docs/engineering/evidence/PF-CI-REPAIR-04/logs/C2-siblings-red.log`、`C2-siblings-green.log` 与对应 `.exitcode`。
- C3：`npm run typecheck` exit 0（logs/C3-typecheck.*）；`/usr/bin/time -p npm run test:coverage` **exit 0**（logs/C3-coverage.*：tests 2879 / pass 2879 / fail 0 / cancelled 0 / skipped 0 / todo 0；`ℹ all files | 91.93 | 76.96 | 96.33`；real 489.76s）；`npm run docs:check` exit 0（logs/C3-docs-check.*）；`npm run build` exit 0（logs/C3-build.*，生成 `dist/build-info.json`，`git status --porcelain=v1` 仅 4 个 M 测试文件 + 证据目录未跟踪，无其它污染）。
- C4：`/usr/bin/time -p npm run check` **exit 0**（logs/C4-full-check.*：tests 2879 / pass 2879 / fail 0 / cancelled 0 / skipped 0 / todo 0；real 464.26s）；C3/C4 `ps` pre/post 采样 0 行，mid 各 10 次采样（每组 110 行）全属本次 npm run 进程树（根测试进程 PID 52105 / 44711 及其子进程，无外部分支）。
- C5：`git -c core.quotePath=false diff --name-status --no-renames S_CI4` 仅 allowed paths；`git diff --check S_CI4` **exit 0**；`git diff --numstat` 无非文本行；`task validate`、`task preflight --book=...`、`receipt check`、`delivery check --base=S_CI4`、`check-return --base=S_CI4` 全部 **exit 0**（详见 `docs/engineering/evidence/PF-CI-REPAIR-04/C5-scope-and-delivery.md` 与 `logs/C5-*`）。零弱化核对：`tests/progress.test.ts` `snapshotTree` 第 156 行、`tests/delivery-check.test.ts` `snapshotTree` 第 283 行与 `.lock` 断言第 917 行、`tests/exec-contract-cli.test.ts` `snapshotDir` 第 207 行、`tests/task-preflight.test.ts` `snapshotDir` 第 243 行均未改（仅因追加代码行号顺移）。

## 未验证

- 真实 GitHub Actions `macos-latest` workflow 跑通与在线 `npm run deps:check` 未在离线 builder 侧执行；须由 lead 合入并 `flow push` 后使用 `gh run view` 验证真实 `conclusion: success`。本次未联网、未触发 Actions、未运行 `deps:check`。
- 本地无法复现远端非确定性的 `.git/objects/maintenance.lock` 竞态；先红证据是未修复夹具上的确定性本地配置回归断言真实 exit 1（4 份文件均各自失败），不是远端竞态的本地复现。
- 本次仅覆盖根仓 `tests/*.test.ts`，未覆盖独立子包测试与 Windows/Linux 环境。
- 按批准范围未改 `tests/fixed-layout-init.test.ts`（custody 哈希锁定）与 `src/core/archive-restore.ts`，其同类潜在 `.git` 自动维护竞态仍是透明残余风险。

## 自决记录

- 决定：4 个测试文件按 lead 审签选项 A 同批收口 / 理由：同源竞态且任务书 3.1 允许 / 影响：仅追加 3 项本地 git config、commit `-c` 与 4 条回归断言，零改快照/锁断言。
- 决定：先红只在 S_CI4 上新增回归断言、不改夹具 / 理由：需要确定性 exit 1 证据 / 影响：4 份文件真实先红后补齐夹具修复转绿。
- 决定：C1 repeat-4 首次因工具会话 120s 等待上限被中断（非测试失败），未改任何文件重跑完整 repeat-4 / 理由：保留完整 5 轮真实日志 / 影响：5 轮均有独立进程 exit 0 完整日志。
- 决定：依 lead 派工独占窗口直接完成 C3/C4，不中途等待 / 理由：派工明确授予本地测试独占窗口 / 影响：C3/C4 串行执行并留存 pre/mid/post `ps` 采样。
- 决定：为 `git diff --check` exit 0，仅清理 5 个原始日志行尾空格（C1-progress-red.log 3 行、C2-siblings-red.log 1 行、C3-coverage-mid.ps.txt 10 行、C3-coverage.log 29 行、C4-full-check-mid.ps.txt 10 行，共 53 行），并更正 C1 证据 3 处不精确描述（repeat 日志后缀、探针措辞、首红报错文字）/ 理由：不改变结论/事实 / 影响：其余字节未改。
- 决定：在 linked worktree 内创建本地分支 `pf-ci-repair-04` 并本地提交 D_CI4 / 理由：任务书要求独立交付分支 / 影响：不 push、不跑 gate、不碰 main、不改任务包/任务书/评审/其它文档。

## 需要人工复核

- `tests/fixed-layout-init.test.ts`（custody 哈希锁定）与 `src/core/archive-restore.ts` 的同类潜在竞态本轮按边界未改，请 lead 决定是否后续单列任务处理。
- 请 lead 在合入并 `flow push` 后以 `gh run view` 核实真实 GitHub Actions `macos-latest` 全步 `conclusion: success`。

## 需要决定

无

## 经验系统交付检查

- 采纳 OP-008：C3 `npm run test:coverage` 与 C4 `npm run check` 均在 lead 授予的独占窗口串行执行并留存 pre/mid/post `ps` 采样；pre/post 过滤为空（0 行），mid 各 10 次采样（每组 110 行）全属本次 npm run 进程树（根测试进程 + 其子进程），无外部并发测试进程。
- 拒绝 L-001（不涉及跨入口判定）、OP-003（不改 git hooks）、OP-006（不改文档影响 update）、OP-009（不改封存锁源码）、OP-012（不改预算闸）。
- 三源检索记录：operator ledger 命中 OP-008；project ledger 命中 L-001（拒绝）；starter-kit 通用库 `state=unavailable`（目录不存在，未检索，不称无匹配）。
- 新增经验：无新增。

## 本次发现

无新增
