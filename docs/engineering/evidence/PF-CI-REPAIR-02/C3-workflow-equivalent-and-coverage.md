# C3 — 离线 workflow 等价命令与 OP-008 独占 `test:coverage` 实测

- 基线：`S_CI_R1=33bb404c4c55351ec875d81d45cbb6e36f82bb20`（Phase 2 工作树：仅 `tests/fixed-layout-custody.test.ts` 静态哈希同步 + 未跟踪证据目录；`src/core/fixed-layout.ts` 与 `tests/fixed-layout.test.ts` 未再改）。
- 执行窗口：lead `LANE_CLEAR / RUN_TESTING` 后独占执行；未运行 `npm run check`（待 `RUN_FULLCHECK`）；未联网。

## 覆盖率稀释根因（改前）

- 旧 `test:coverage` 只设 `--test-coverage-exclude='tests/**'` 而未设 include；Node 24 的 `all files` 因此纳入 `scripts/**`（`scripts/c2-native-harness.mjs?*` 动态 import 约 65 次带查询串实例）、`docs/**`、`plugin/**` 与 `/tmp/flow-run-*/fake-*.cjs`。
- 实证基线 run `51508027677`：`45.59% line coverage does not meet threshold of 88%`、`57.24% function coverage does not meet threshold of 94%`（branch 73.67%）。
- 新脚本仅增加 `--test-coverage-include='src/**'` 后，本次实测 `all files` 为 **91.91 / 77.04 / 96.35**，threshold 报错 0 行，报告顶层根仅 `src`、`scripts/c2-native-harness` 与 `/tmp/flow-run-` 提及次数均为 0。

## 1) `npm run typecheck` → exit 0

- 命令：`/usr/bin/time -p npm run typecheck`；exit 0；`real 0.89`；输出 `> tsc --noEmit`（`logs/C3-typecheck.exitcode`、`logs/C3-typecheck.log`）。

## 2) `/usr/bin/time -p npm run test:coverage`（OP-008 独占）→ exit 0

- 原件：`logs/run-coverage-sampling.sh` 记录 pre/mid(每 15s)/post `ps`；`logs/C3-coverage.{log,exitcode,meta.txt}`、`logs/C3-coverage-pre.ps.txt`、`logs/C3-coverage-mid.ps.txt`、`logs/C3-coverage-post.ps.txt`、`logs/C3-coverage-*-full.ps.txt`、`logs/C3-coverage-ps-summary.txt`。
- 真实结果：**exit 0**；`duration_s=513`（`real 506.69`）；`ℹ tests 2848 / ℹ pass 2848 / ℹ fail 0 / ℹ cancelled 0 / ℹ skipped 0 / ℹ todo 0`。
- 覆盖率（`ℹ all files | line% | branch% | funcs%`）：**line 91.91 / branch 77.04 / function 96.35**，全部 ≥ 88 / 68 / 94；无 threshold 报错。
- 覆盖范围：报告 `start of coverage report` 顶层根只有 `ℹ src`；`grep -cE 'scripts/c2-native-harness|/tmp/flow-run-' logs/C3-coverage.log` = 0。
- OP-008 并发核对：pre/post `ps` 过滤后无测试进程（0 行）；mid 共 34 个采样、297 行，全部为本进程树（`18250 /usr/bin/time` → `18253 npm run test:coverage` → `18280 node --test … --test-coverage-include=src/**` → 子测试 worker），external_suspects=0。

## 3) `npm run docs:check` → exit 0

- 命令：`/usr/bin/time -p npm run docs:check`；exit 0；输出 `文档校验通过（启动包 v4.6，工具 0.1.0）。`（`logs/C3-docs-check.exitcode`、`.log`）。

## 4) `npm run build` → exit 0，dist 被忽略

- 命令：`/usr/bin/time -p npm run build`；exit 0；`build-info：project-flow@0.1.0 33bb404c4c55`（`logs/C3-build.exitcode`、`.log`）。
- `dist/build-info.json` 已生成（187 B，commit 33bb404c4c55…，dirty=true 因当时工作树含未提交的 custody 同步与未跟踪证据）；`git check-ignore -v dist/build-info.json` → `.gitignore:2:dist/`，exit 0。
- build 后 `git status --porcelain=v1` 仅 `M tests/fixed-layout-custody.test.ts` 与 `?? docs/engineering/evidence/PF-CI-REPAIR-02/`，无其它未跟踪污染（`logs/C3-post-build-git-status.txt`）。

## 5) 离线边界核对

- `package.json` 无 `dependencies` 字段（hasDependencies=false，0 生产依赖，hasDevDependencies=true）。
- `package-lock.json` 对 `S_CI` 零改动（`git diff --quiet` exit 0）；见 `logs/C2-static-checks.txt`。
- **未运行**联网型 `npm run deps:check`（其内含 `npm audit --omit=dev` 与 `npm outdated`）；与真实 GitHub Actions 运行一并留在 `## 未验证`。
