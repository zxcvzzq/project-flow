---
title: "PF-CI-REPAIR-04 GitHub Actions macOS Runner 剩余 1 项失败根因核查与同类 .git 快照竞态彻底收口说明"
doc_type: plan
status: draft
owner: agy neon xhigh
last_verified: 2026-12-25
verified_against: d6f04d7140a5e5d5f9723dd80ba3b049fc2f301c
---

# GitHub Actions CI 第三次最小修复说明（`PF-CI-REPAIR-04`）

> 本文档为 lead 审签前草稿，落盘于 `.scratch/next-phase-20261224/planner/final-ci-04/`（ignored），未改动 `main` 或 `docs/`。

## 1. 核实后的事实基线

- **当前 `main`**：`d6f04d7140a5e5d5f9723dd80ba3b049fc2f301c`（`tree` = `ee58fb21625cb4b7d2cb440a5da32b6fbf0d1cb2`，与 `origin/main` 一致，clean）。已合入 `PF-CI-REPAIR-03`（`tests/eval-matrix.test.ts` 8 条全部转绿、`tests/e1-four-entry.test.ts` 1 条转绿）。
- **远端真实 CI 运行结果**（GitHub Actions run `51705302947`，本地日志 `/tmp/gh-run-51705302947-failed.log`）：
  - `checkout`、`setup-node`、`npm ci`、`npm run typecheck` 全绿；
  - `npm run test:coverage` 实测 **2875 tests / 2874 pass / 1 fail / 0 cancelled / 0 skipped**（耗时 474.1s），覆盖率 `all files` 已高于阈值：**91.54% line（>=88）/ 76.93% branch（>=68）/ 96.12% funcs（>=94）**；
  - 唯一失败为 `tests/progress.test.ts:922`（`C4: normal, plan-unknown and exit-2 paths leave the full directory (including .git) byte-identical`），崩溃在 `snapshotTree`（第 933 → 160 行 `lstatSync`）：
    ```text
    Error: ENOENT: no such file or directory, lstat '/var/folders/td/.../T/pf-progress-8Ue8vd/.git/objects/maintenance.lock'
    ```

## 2. 根因核实与全仓同类竞态扫描（为什么建议一次收口 4 份未锁哈希测试文件）

### 2.1 本次实爆点：`tests/progress.test.ts`

- `tests/progress.test.ts` 第 43 行 `GIT_ARGS` 仅设 `user.email` / `user.name`，第 174–178 行 `git(dir, args)` 直接调用 `spawnSync('git', args)`；
- 第 911–913 行与第 929–931 行执行 `git init -q` → `git add -A` → `git commit -q -m fixture`（另第 1351 行有 `git init -q`），均未关闭现代 Git 的 `maintenance.auto` / `maintenance.autoDetach` / `gc.auto`；
- 在 GitHub Actions `macos-latest` 上，`git commit` 返回时后台派生 `git maintenance run --auto` 并短暂创建/删除 `.git/objects/maintenance.lock`；第 933 行紧随其后执行 `snapshotTree(dir)`（递归遍历整棵树含 `.git/**`），`readdirSync` 扫到 `maintenance.lock` 后在 `lstatSync` 瞬间该临时锁已被后台维护进程删除，直接抛出 `ENOENT`。

### 2.2 全仓主动扫描结论（避免“修一个爆下一个”的 `PF-CI-REPAIR-05`）

连续两轮远端 macOS CI 均倒在同一根因上（run `51689702125` 命中 `tests/e1-four-entry.test.ts`；run `51705302947` 命中 `tests/progress.test.ts`）。为避免推完 `progress.test.ts` 后下一轮再随机命中其它未防护的同模式测试，已全仓逐行扫描全部 `tests/*.test.ts` 中“执行 `git commit` 且递归快照含 `.git/**`”的文件，结果如下：

| 文件 | 是否执行 `git commit` + 全树（含 `.git/**`）快照 | 是否被 `fixed-layout-custody` 锁 SHA | 是否在 `src/**` | 本轮处理建议 |
|---|---|---|---|---|
| `tests/e1-four-entry.test.ts` | 是（`initGit` / `writeSealedFixture` + `treeSnapshot`） | 否 | 否 | **已在 `PF-CI-REPAIR-03` 修复**（`572c46d`） |
| `tests/progress.test.ts` | **是（run `51705302947` 实爆点）**：第 43 行 `GIT_ARGS`、第 911–913 / 929–931 / 1351 行 + 第 155 行 `snapshotTree` | 否 | 否 | **必改（主目标）** |
| `tests/delivery-check.test.ts` | **是（高危同源未爆点）**：`makeFixture`（第 239–266 行）调用两次 `commitAll`（第 118–131 行，无 `maintenance.auto=false`），第 915 行立刻 `f.snapshot()` 遍历 `.git/**` 且第 911 行显式断言 `!path.endsWith('.lock')` | 否 | 否 | **强烈建议本轮一并最小修复**（仅加 3 行 `git config` + `-c` 标志，0 风险、不触及 `snapshotTree`） |
| `tests/exec-contract-cli.test.ts` | **是（同源未爆点）**：`makeGitRepo`（第 93–105 行）调用两次 `git commit`（无 `maintenance.auto=false`），第 349 / 375 行调用 `snapshotDir(fix.dir)` 遍历 `.git/**` | 否 | 否 | **强烈建议本轮一并最小修复**（仅加 3 行 `git config` + `-c` 标志，0 风险、不触及 `snapshotDir`） |
| `tests/task-preflight.test.ts` | **是（同源未爆点）**：`makeRepo`（第 91–101 行）调用 `git commit`（无 `maintenance.auto=false`），第 764 / 772 行调用 `snapshotDir(fix.dir)` 遍历 `.git/**` | 否 | 否 | **强烈建议本轮一并最小修复**（仅加 3 行 `git config` + `-c` 标志，0 风险、不触及 `snapshotDir`） |
| `tests/fixed-layout-init.test.ts` | 潜在：第 333 行 `git commit`（`GIT_CONFIG_NOSYSTEM=1`、`GIT_CONFIG_GLOBAL=/dev/null`）后经多步再调 `snapshotTree` | **是（custody 锁 SHA）** | 否 | **本轮不改**（改它将连带触发 custody 哈希同步；两轮远端运行均未复现，列作透明残余风险） |
| `src/core/archive-restore.ts:161`（配合 `tests/archive-restore.test.ts:862`） | 潜在：夹具 `commit` 后经打包/校验多步再调 `treeDigest` | 否 | **是（`src/**` 禁改）** | **本轮不改**（严守不动 `src/**` 边界；两轮远端运行均未复现，列作透明残余风险） |

> 注：其余包含 `snapshotWorktree` 的测试（如 `tests/active-runs.test.ts`、`tests/c5-mcp-read.test.ts`、`tests/gate-formal.test.ts`、`tests/mcp-server.test.ts`、`tests/project-status.test.ts`、`tests/scheduler-e2e.test.ts`）均在遍历时跳过 `.git` 或未对临时仓做 `git commit` 后全树快照，不受该竞态影响。

## 3. 统一且零断言弱化的修复手法（对齐 `PF-CI-REPAIR-03` 已验收模式）

对上述 4 份未锁哈希测试文件的临时 git 夹具初始化与提交入口，统一施加完全相同的根因修复（零改动任何 `snapshotTree` / `snapshotDir` / `.lock` 断言）：

1. 在临时仓库 `git init` 之后、`git commit` 之前写入本地配置：
   - `git config maintenance.auto false`
   - `git config maintenance.autoDetach false`
   - `git config gc.auto 0`
2. 在对应 `git commit` 调用上显式追加最高优先级 `-c` 覆盖参数：
   - `-c maintenance.auto=false`
   - `-c maintenance.autoDetach=false`
   - `-c gc.auto=0`
3. **严格禁止任何快照弱化**：
   - `tests/progress.test.ts` 的 `snapshotTree(root)`（第 155–172 行）必须一字不改；
   - `tests/delivery-check.test.ts` 的 `snapshotTree(dir)`（第 277–293 行）与第 911 行 `!path.endsWith('.lock')` 必须一字不改；
   - `tests/exec-contract-cli.test.ts` 的 `snapshotDir(dir)`（第 204–219 行）与 `tests/task-preflight.test.ts` 的 `snapshotDir(dir)`（第 240–260 行）必须一字不改。
4. **本地确定性先红后绿回归**：
   - 在 `tests/progress.test.ts` 新增定向回归用例：验证临时仓初始化后本地 `git config --local --get` 精确返回 `maintenance.auto=false`、`maintenance.autoDetach=false`、`gc.auto=0`，且无残留 `.git/objects/maintenance.lock` 或 `.git/gc.pid`，同时验证 `snapshotTree(dir)` 在 `.git/` 内写入探针文件时立即产出不同哈希（证明零弱化）。
   - 在 3 份同源测试文件各补 1 处轻量本地配置断言（验证各自 `makeFixture` / `makeGitRepo` / `makeRepo` 已关闭上述 3 项自动维护配置），确保 4 份文件全部在未修复基线 `S_CI4` 上本地**确定性先红（exit 1）**、修复后**确定性转绿（exit 0）**，并对 `tests/progress.test.ts` 连续跑 5 轮验证 0 抖动。

## 4. 极窄写集与任务对

| 任务 ID | 角色 | `read_only` | 允许写集（`allowed_paths`） |
|---|---|---|---|
| `PF-CI-REPAIR-04` | `builder` | `false` | 严格 6 项：`tests/progress.test.ts`、`tests/delivery-check.test.ts`、`tests/exec-contract-cli.test.ts`、`tests/task-preflight.test.ts`、`docs/engineering/evidence/PF-CI-REPAIR-04/**`、`docs/engineering/tasks/交付-PF-CI-REPAIR-04.md` |
| `PF-CI-REPAIR-04-AUD` | `auditor` | `true` | 严格 2 项：`docs/engineering/tasks/交付-PF-CI-REPAIR-04-AUD.md`、`docs/engineering/evidence/PF-CI-REPAIR-04-AUD/**` |

两任务 `allowed_paths` **零重叠**，绝不碰 `src/**`、`.github/workflows/ci.yml`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`tests/fixed-layout-custody.test.ts`、`tests/fixed-layout-init.test.ts`、`tests/e1-four-entry.test.ts`、`tests/eval-matrix.test.ts` 或任何其他测试/文档/证据。

> **Lead 审签备选说明**：本任务默认采用 4 文件一并收口方案（避免下一轮 CI 随机命中 `delivery-check.test.ts` 等 3 处同源未爆点）；若 lead 明确希望本轮严格只改 `tests/progress.test.ts` 1 个测试文件，可先退回 planner 缩窄至单文件并重签 canonical 摘要后再冻结 `S_CI4`。

## 5. 待 Lead 派前绑定的占位符（零编造 SHA）

- Builder 派工绑定：`${PF_CI4_S_OID:?}`（冻结 setup 基线 `S_CI4`）、`${PF_CI4_WORKTREE:?}`（独立干净 linked worktree，且按 OP-008 错开独占全量门禁授时）。
- Auditor 派审绑定：`${PF_CI4_D_OID:?}`（`D_CI4`）、`${PF_CI4_D_TREE:?}`（`D_CI4^{tree}`）、`${PF_CI4_S_OID:?}`（`S_CI4`）、`${PF_CI4_WORKTREE:?}`（干净只读 `D_CI4` 工作树）、`${PF_CI4_AUD_SETUP_OID:?}`（审计自身机械自检基线）。
- **远端真绿闭环**：离线审计通过并由 lead 合入 `flow push` 后，必须用 `gh run list --workflow=ci.yml --limit=5` 与 `gh run view <run-id>` 确认真实 `macos-latest` workflow 全步（`checkout` → `setup-node` → `npm ci` → `typecheck` → `test:coverage` → `docs:check` → `deps:check` → `build`）取得 `conclusion: success` 后方可收口。
