---
title: "PF-CI-REPAIR-04 C3：离线 workflow 等价命令与 OP-008 独占 test:coverage"
doc_type: evidence
status: READY_FOR_REVIEW
owner: builder-ci-repair-04
last_verified: 2026-12-25
verified_against: ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e
---

# C3 证据 · 离线 workflow 等价命令与 OP-008 独占 `npm run test:coverage`

- 工作树：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-ci-repair-04`
- 基线：`S_CI4 = ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e`；C1–C2 修复已在工作树（`tests/progress.test.ts` + 3 份同源测试）
- 按 OP-008 在 lead 授予的独占窗口内执行：先 `ps` 采样确认零外部并发测试进程；pre/mid/post 采样原样落仓。
- `package.json`（含 `88/68/94` 阈值）未改动；未联网，未运行 `npm run deps:check`（离线不联网），已如实记入回执 `## 未验证`。

## 1. Pre `ps` 采样（开跑前）

`logs/C3-coverage-pre.ps.txt`：

```text
### PRE-SAMPLE 2026-12-25T10:19:23+0800
---END-PRE---
```

（过滤 `node --test|npm run (check|test)` 为空：无外部测试进程。）

## 2. `npm run typecheck`

- 命令：`/usr/bin/time -p npm run typecheck`（cwd=worktree），2026-12-25T10:19:23+0800 起
- exit code：**0**（`logs/C3-typecheck.exitcode`，内容 `exit=0`）
- 关键输出：`> tsc --noEmit`，`real 0.85`；日志 `logs/C3-typecheck.log`

## 3. OP-008 独占 `/usr/bin/time -p npm run test:coverage`

- 命令：`/usr/bin/time -p npm run test:coverage`（cwd=worktree，后台单个进程执行，前台仅 `ps` 周期采样）
- 起止：2026-12-25T10:19:23+0800 → 约 10:27:35+0800
- exit code：**0**（`logs/C3-coverage.exitcode` 内容 `exit=0`；日志内 `### EXIT=0`）
- 测试计数（日志尾）：`ℹ tests 2879` / `ℹ pass 2879` / `ℹ fail 0` / `ℹ cancelled 0` / `ℹ skipped 0` / `ℹ todo 0`（`duration_ms 467463.339417`）
- 覆盖率 `all files`：**line 91.93% / branch 76.96% / funcs 96.33%**，全部达到阈值 `>=88 / >=68 / >=94`
- 计时：`real 489.76`，`user 1926.43`，`sys 564.64`
- 完整日志：`logs/C3-coverage.log`

### Mid 周期 `ps` 采样（10 次，10:19:28 → 10:22:36，每 ~20s）

- 归档：`logs/C3-coverage-mid.ps.txt`，含 `### MID-SAMPLE 1..10` 与时间戳
- 每次采样均只列出：根测试进程 `node --test --experimental-test-coverage ...`（PID 52105，父进程为本次 `npm run test:coverage` 的 npm 包装 52080）及其子进程 `node ... tests/*.test.ts`（PPID 均为 52105）
- 统计：mid 采样中出现的 `node --test` 进程 PPID 只有 `52105`（70 行，属本次 coverage 根进程）与 `52080`（10 行，即根进程本身）；无任何非本次 coverage 派生树的测试进程
- 由于 `npm run test:coverage` 自身是单根进程树，采样期间未见外部 `npm run check`/`node --test` 进程

## 4. `npm run docs:check`

- 命令：`/usr/bin/time -p npm run docs:check`
- exit code：**0**（`logs/C3-docs-check.exitcode`）
- 关键输出：`文档校验通过（启动包 v4.6，工具 0.1.0）。`，`real 0.22`；日志 `logs/C3-docs-check.log`

## 5. `npm run build` 与 `dist/build-info.json`

- 命令：`/usr/bin/time -p npm run build`
- exit code：**0**（`logs/C3-build.exitcode`）
- 关键输出：`build-info：project-flow@0.1.0 ed0c6ee62ee4`，`real 0.63`；日志 `logs/C3-build.log`
- `dist/build-info.json` 已生成（187 bytes，mtime 2026-12-25 10:27）：`{"name":"project-flow","version":"0.1.0","commit":"ed0c6ee62ee48417081b49cdcad7ab9ed8795e8e","dirty":true,"builtAt":"2026-12-25T02:27:42.730Z","node":"v24.14.1"}`
  - `dirty: true` 是因 C1–C2 修复与证据尚未提交，属预期；`dist/` 为 ignored，不出现在 `git status` 中。
- `git status --porcelain=v1`（build 后）：仅如下 5 项，无未跟踪污染（证据目录外）：
  - ` M tests/delivery-check.test.ts`
  - ` M tests/exec-contract-cli.test.ts`
  - ` M tests/progress.test.ts`
  - ` M tests/task-preflight.test.ts`
  - `?? docs/engineering/evidence/PF-CI-REPAIR-04/`

## 6. Post `ps` 采样（结束后）

`logs/C3-coverage-post.ps.txt`：

```text
### POST-SAMPLE 2026-12-25T10:27:39+0800
---END-POST---
```

（过滤为空：coverage 已结束，无残留测试进程。）

## 7. 未在离线 builder 侧执行

- 未联网、未触发真实 GitHub Actions `macos-latest` workflow；未运行在线 `npm run deps:check`（按任务书离线不联网）。由 lead 合入 `flow push` 后用 `gh run view` 验证真实 `conclusion: success`。
