# C3 workflow、覆盖率范围与独立 OP-008 复跑

结论：**通过（MET）**。

## 静态配置

- `.github/workflows/ci.yml` 全文 33 行：`push`/`pull_request`/`workflow_dispatch:`；`permissions: contents: read`；job `check` 位于 `runs-on: macos-latest`、`timeout-minutes: 30`、checkout `fetch-depth: 0`；步骤仅为 npm ci/typecheck/test:coverage/docs:check/deps:check/build，无 secrets、无 gate。
- `package.json` 仅 `test:coverage` 脚本增加 `--test-coverage-include='src/**'`；`--test-coverage-lines=88 --test-coverage-branches=68 --test-coverage-functions=94` 未变；无 `dependencies` 生产依赖，`package-lock.json` 相对 `S_CI` 零 diff。
- `docs/RUNBOOK.md` 仅第 7、9 节最小同步：说明 `src/**` 统计范围、阈值不变，及 macOS/30 分钟/fetch-depth 0/workflow_dispatch/计费。

## 独立独占执行

命令：`/usr/bin/time -p npm run test:coverage`（干净 D_CI 树，OP-008 采样）。**exit 0**，`real 483.08`，`duration_s=498`，`tests 2848 / pass 2848 / fail 0 / cancelled 0 / skipped 0 / todo 0`。

`ℹ all files | 91.58 | 77.03 | 96.14`：line ≥88、branch ≥68、function ≥94，均达标且无 threshold 报错。覆盖率报告顶层仅 `src`（`src/commands/...` 为嵌套行）；整个日志中 `c2-native-harness.mjs`、`/tmp/flow-run-` 出现 0 次。

OP-008：pre/post `ps` 仅标题行，无外部测试进程；mid 33 次采样，测试进程均属于本次启动的 PID 树（time 62749 → npm 62752 → node --test 62779 → workers）；跑前跑后 `git status --porcelain` 均为 0 字节。

观察：builder 记录为 91.91/77.04/96.35，本席独立复跑为 91.58/77.03/96.14；数值小差、均达标，builder 结论方向属实，不构成阻断缺陷。

证据：`logs/c3-coverage.log`、`logs/c3-coverage.exitcode`、`logs/c3-coverage.{meta,pre.ps,mid.ps,post.ps}.txt`、`logs/c3-coverage-{pre,post}.git-status.txt`。
