# C3 — 离线 workflow 等价命令与 OP-008 独占 `npm run test:coverage`

- 任务：`PF-CI-REPAIR-03`（builder）
- 工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-03`；执行前 clean（`git status --porcelain` 0 行），HEAD=`f994c744cb93338689c89eaf1716c13b93769c71`（tree `b3e8bd40bfbe39d8e1259d785cdd03d6a79c7d0b`，C1/C2 修复与其先红后绿日志已提交）。
- 证据原件在 `docs/engineering/evidence/PF-CI-REPAIR-03/logs/`。

## 1) typecheck

- 命令：`npm run typecheck` → **exit 0**（real 0.87）；`logs/C3-typecheck.log`、`logs/C3-typecheck.exitcode`；执行前 `logs/C3-typecheck-pre.ps.txt` 无测试进程。

## 2) OP-008 独占 `npm run test:coverage`

- lead 已在派工中一次性授权本 lane 直接完成全量与覆盖率独占运行，无需中途等待 `RUN_FULLCHECK`；运行前 `ps` 无其它测试进程。
- 命令：`/usr/bin/time -p npm run test:coverage`（由 `logs/op008-sampling.sh` 包装，启动前 pre、运行中每 15s mid、结束后 post 采样 `ps -axo pid,ppid,etime,command`，按 ppid 链归属到根进程 `root_pid=26040`）。
- 真实结果：**exit 0**（`logs/C3-coverage.exitcode`）；`ℹ tests 2875 / pass 2875 / fail 0 / cancelled 0 / skipped 0 / todo 0`，`duration_ms 487957.202166`，`real 512.47`；总测试数 2875 ≥ 2872。
- 覆盖率（真实 `all files`）：**lines 91.58 / branches 76.94 / functions 96.12**，全部 ≥ 88 / 68 / 94；未改 `package.json` 阈值。
- OP-008 采样：pre 0 行、post 0 行匹配；mid 34 个样本共 304 条匹配进程行，全部 OWNED，**EXTERNAL=0**（`logs/C3-coverage-ps-summary.txt`、`logs/C3-coverage-mid.ps.txt`、`logs/C3-coverage-{pre,post}{,.full}.ps.txt`）。
- 采样包装脚本在写完 `C3-coverage.exitcode` 后，末行拼接元数据时引用了子 shell 内未导出的计数变量，`set -u` 使其退出 1；`C3-coverage.exitcode`、完整输出日志与 pre/mid/post ps 样本均完整，退出码 0 由 `wait` 直接写入，结束时刻取自 post 快照头部，`real 512.47` 取自日志。后续 C4 已修正该元数据行（`logs/op008-sampling.sh`；C3 实际运行版本另存为 `logs/op008-sampling-c3-as-run.sh`）。

## 3) docs:check

- 命令：`npm run docs:check` → **exit 0**，输出 `文档校验通过（启动包 v4.6，工具 0.1.0）。`（real 0.23）；`logs/C3-docs-check.log`、`logs/C3-docs-check.exitcode`。

## 4) build 与干净树

- 命令：`npm run build` → **exit 0**（real 0.64），输出 `build-info：project-flow@0.1.0 f994c744cb93`。
- `dist/build-info.json` 生成且内容为 `commit=f994c744cb93338689c89eaf1716c13b93769c71`、`dirty=false`、`builtAt=2026-12-25T00:36:57.039Z`（`logs/C3-post-build-git-status.txt`）；`git status --porcelain` 0 行，`dist/` 被 `.gitignore` 忽略（`git status --short --ignored dist` 仅见 `!! dist/`），无未跟踪污染。

## 5) 未运行项（见回执 `## 未验证`）

- 未运行联网型 `npm run deps:check`（含在线 `npm audit`/`npm outdated`）；未触发真实 GitHub Actions；离线无法验证 `macos-latest` 实机结果。
