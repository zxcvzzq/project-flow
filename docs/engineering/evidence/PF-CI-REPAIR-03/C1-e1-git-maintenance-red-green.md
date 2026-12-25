# C1 — e1-four-entry 测试 git 自动维护竞态：先红后绿与 treeSnapshot 覆盖保持

- 任务：`PF-CI-REPAIR-03`（builder）
- 基线：`S_CI3=63187481de964a61ed92bea3117d4bff00827780`（tree `d6a35abdb3b85b707b4c8662f20661680f950bfa`）
- 工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-03`
- 日志：`docs/engineering/evidence/PF-CI-REPAIR-03/logs/`

## 先红（exit 1）

- 先在基线夹具上新增回归用例 `CI3 git fixtures disable background maintenance and treeSnapshot still covers .git internals`（修复后位于 `tests/e1-four-entry.test.ts:314`）：断言 `initGit()` 后本地 `.git/config` 中 `maintenance.auto=false`、`maintenance.autoDetach=false`、`gc.auto=0`，且不存在 `.git/objects/maintenance.lock` 与 `.git/gc.pid`；同时断言 `treeSnapshot()` 仍包含 `.git/config`、向 `.git/objects/` 新增文件或改写 `.git/config` 都会改变快照。
- 命令：`node --test tests/e1-four-entry.test.ts`（未修改夹具）
- 真实结果：**exit 1**；`ℹ tests 27 / pass 26 / fail 1 / cancelled 0 / skipped 0`；失败信息为 `Command failed: git config --local --get maintenance.auto`（status 1，配置键不存在）。原件：`logs/C1-e1-red.log`、`logs/C1-e1-red.exitcode`。

## 修复（仅 `tests/e1-four-entry.test.ts`）

- `initGit(dir)`（`:82`）在 `git init -q` 后立即执行 `git config maintenance.auto false`、`git config maintenance.autoDetach false`、`git config gc.auto 0`；`git commit` 追加 `-c maintenance.auto=false -c maintenance.autoDetach=false -c gc.auto=0`。
- `writeSealedFixture`（`:217`）同样在 `git init -q` 后写入三项本地配置，并在 `git commit` 追加相同 `-c` 覆盖。
- 未改 `treeSnapshot(root)`（`:58`）：仍对全目录（含 `.git/**`）逐文件校验，未跳过 `.git/`、未过滤 `maintenance.lock` 或 `gc.pid`。

## 后绿（exit 0）与重复运行

- 同一命令 `node --test tests/e1-four-entry.test.ts` → **exit 0**；`ℹ tests 27 / pass 27 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 11648.869`（real 11.70）。原件：`logs/C1-e1-green.log`、`logs/C1-e1-green.exitcode`。
- 连续重跑 5 轮：全部 **exit 0**、27 tests / 27 pass / 0 fail / 0 cancelled / 0 skipped，0 抖动；原件：`logs/C1-e1-repeat-{1,2,3,4,5}.log` 与对应 `.exitcode`。
