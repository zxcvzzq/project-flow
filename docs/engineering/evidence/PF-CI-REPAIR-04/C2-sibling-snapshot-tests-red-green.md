---
title: "PF-CI-REPAIR-04 C2：三处同源全树 .git/** 快照测试同步禁用 git 自动维护（先红后绿）"
doc_type: evidence
status: READY_FOR_REVIEW
owner: builder-ci-repair-04
last_verified: 2026-12-25
verified_against: ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e
---

# C2 证据 · 3 份同源全树 `.git/**` 快照测试同步禁用 git 自动维护（零弱化）

- 工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04`
- 基线：`S_CI4 = ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`
- 改动文件：`tests/delivery-check.test.ts`、`tests/exec-contract-cli.test.ts`、`tests/task-preflight.test.ts`（各只加本地 git config、commit `-c` 覆盖与 1 条轻量回归断言）

## 代码改动（三文件同模式最小收口）

### tests/delivery-check.test.ts
- `makeFixture`（第 239 行）在 `git init` 后追加 `gitMust(dir, ['config', 'maintenance.auto', 'false'])`、`gitMust(dir, ['config', 'maintenance.autoDetach', 'false'])`、`gitMust(dir, ['config', 'gc.auto', '0'])`（第 247–249 行）。
- `commitAll`（第 118 行）的 git 参数追加 `-c maintenance.auto=false`、`-c maintenance.autoDetach=false`、`-c gc.auto=0`（第 125–127 行）。
- 新增回归 `PF-CI-REPAIR-04 C2: makeFixture disables local git auto maintenance`（第 954 行），断与 `git config --local --get` 精确返回三项值。
- **零弱化**：`snapshotTree(dir)`（第 283 行，原 277 行，仅因前置追加顺移）函数体一字未改；`!path.endsWith('.lock')` 断言仍在（第 917 行，原 911 行，内容一字未改）。

### tests/exec-contract-cli.test.ts
- `makeGitRepo`（第 91 行）在 `git init` 后写入 `runGit(dir, ['config', 'maintenance.auto', 'false'])`、`maintenance.autoDetach=false`、`gc.auto=0`（第 97–99 行）。
- 两处 `commit`（原第 99 / 104 行，现第 102 / 107 行）均带入 `-c maintenance.auto=false -c maintenance.autoDetach=false -c gc.auto=0`。
- 新增回归 `PF-CI-REPAIR-04 C2: makeGitRepo disables local git auto maintenance`（第 551 行）。
- **零弱化**：`snapshotDir(dir)`（第 207 行）函数体一字未改。

### tests/task-preflight.test.ts
- `makeRepo`（第 91 行）在 `git init` 后写入 `runGit(dir, ['config', 'maintenance.auto', 'false'])`、`maintenance.autoDetach=false`、`gc.auto=0`（第 97–99 行）。
- `commit`（第 102 行）带入 `-c maintenance.auto=false -c maintenance.autoDetach=false -c gc.auto=0`。
- 新增回归 `PF-CI-REPAIR-04 C2: makeRepo disables local git auto maintenance`（第 849 行）。
- **零弱化**：`snapshotDir(dir)`（第 243 行）函数体一字未改。

## 先红（未修复 `S_CI4` 上只追加 3 条回归断言）

命令（cwd=worktree）：`/usr/bin/time -p node --test tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts`

- 时间：2026-12-25T10:17:59+0800
- exit code：**1**（`logs/C2-siblings-red.exitcode`）
- 关键输出：`tests 80 / pass 77 / fail 3 / cancelled 0 / skipped 0`，`real 14.70`
- 3 条新增回归各自真实失败：
  - `PF-CI-REPAIR-04 C2: makeFixture disables local git auto maintenance` → `Error: git config --local --get maintenance.auto failed`
  - `PF-CI-REPAIR-04 C2: makeGitRepo disables local git auto maintenance`
  - `PF-CI-REPAIR-04 C2: makeRepo disables local git auto maintenance`
- 归档：`logs/C2-siblings-red.log`、`logs/C2-siblings-red.exitcode`

## 后绿（补齐三文件本地配置 + commit `-c` 覆盖）

命令（cwd=worktree）：`/usr/bin/time -p node --test tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts`

- 时间：2026-12-25T10:18:22+0800
- exit code：**0**（`logs/C2-siblings-green.exitcode`）
- 关键输出：`tests 80 / pass 80 / fail 0 / cancelled 0 / skipped 0`，`real 14.95`
- 归档：`logs/C2-siblings-green.log`、`logs/C2-siblings-green.exitcode`

## 备注

- 与 C1 相同，上游 macOS CI 的临时锁竞态本身非确定性；本地先红证据为未修复夹具的配置回归断言确定性失败（3 文件各 1 条，exit 1），修复后同断言与全文件确定性转绿（exit 0）。
- 未改动 `tests/fixed-layout-init.test.ts`、`tests/fixed-layout-custody.test.ts`、`tests/e1-four-entry.test.ts`、`tests/eval-matrix.test.ts` 或任何 `src/**`。
