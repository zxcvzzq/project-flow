---
title: "PF-CI-REPAIR-03 GitHub Actions macOS Runner 剩余 9 项测试失败根因核查与最小修复说明"
doc_type: plan
status: draft
owner: agy neon xhigh
last_verified: 2026-12-25
verified_against: 85b815bccdcee645f7d8033eb021b1839059ce2c
---

# GitHub Actions CI 第二次最小修复说明（`PF-CI-REPAIR-03`）

> 本文档为 lead 审签前草稿，落盘于 `.scratch/next-phase-20261224/planner/final-ci-03/`（ignored），未改动 `main` 或 `docs/`。

## 1. 核实后的事实基线

- **当前 `main`**：`85b815bccdcee645f7d8033eb021b1839059ce2c`（`tree` = `b99028e2134dd0eac370488ce83d24232b60b431`，与 `origin/main` 一致，工作树 clean）。该提交已合入 `PF-CI-REPAIR-02` 的全部改动（`.github/workflows/ci.yml` 切至 `macos-latest` + `fetch-depth: 0` + `timeout-minutes: 30` + `workflow_dispatch`；`package.json` 的 `test:coverage` 限定 `src/**` 且维持 `88/68/94` 阈值；新版 Git 兼容与 `tests/fixed-layout-custody.test.ts` 静态哈希同步）。
- **远端真实 CI 运行结果**（GitHub Actions run `51689702125`，本地原始日志 `/tmp/gh-run-51689702125-failed.log`）：
  - `checkout`、`setup-node`、`npm ci`、`npm run typecheck` 均通过；
  - `npm run test:coverage` 实测 **2872 tests / 2863 pass / 9 fail / 0 skipped**（耗时 416.0s ≈ 6.9 分钟），覆盖率 `all files` 已达标：**91.33% line（>=88）/ 76.85% branch（>=68）/ 96.05% funcs（>=94）**；
  - 因这 9 条测试失败导致步骤 exit 1，后续 `docs:check`、`deps:check`、`build` 在本次 run 未继续执行（已只读核查 `scripts/check-docs.mjs`、`scripts/deps-check.mjs`、`scripts/build-info.mjs`，均无本机绝对路径硬编码）。

## 2. 全部 9 条失败的精确根因核实

逐条核对 `/tmp/gh-run-51689702125-failed.log` 的 9 处失败与对应源码/测试，**9 条全部归因于仅 2 个测试文件的夹具环境假设，零 `src/**` 产品回归**：

| 序号 | 失败测试 | 日志实测报错 | 源码核实根因 | 最小修复方式（零断言弱化） |
|---|---|---|---|---|
| **#1** | `tests/e1-four-entry.test.ts:568`（`C3 managed rejection...`） | line 591 `assert.deepEqual(treeSnapshot(f.dir), before)` 失败：`expected`（`before`）多出 `'F repo/.git/objects/maintenance.lock e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'`，`actual`（`after`）已无该文件 | `initGit(dir)`（第 82–87 行）与 `writeSealedFixture`（第 281–283 行）调用 `git commit` 时未关闭自动维护。GitHub Actions `macos-latest` 预装现代 Git，默认 `maintenance.auto=true` / `maintenance.autoDetach=true`，`git commit` 返回时会后台派生 `git maintenance run --auto` 并短暂创建/删除 `repo/.git/objects/maintenance.lock`。`treeSnapshot(f.dir)` 紧接 `initGit(repo)` 拍下整棵树（含 `.git/**`），恰好抓到瞬态锁文件；339ms 后 `runCli` 结束时锁文件已被后台进程删除。同一竞态同样潜伏于第 544 行 `C3 foreground run rejection`。 | 在 `tests/e1-four-entry.test.ts` 的 `initGit(dir)` 与 `writeSealedFixture` 中，`git init -q` 后立即写入本地仓库配置 `maintenance.auto=false`、`maintenance.autoDetach=false`、`gc.auto=0`，并在 `git commit` 传 `-c maintenance.auto=false -c maintenance.autoDetach=false -c gc.auto=0`（最高优先级覆盖 runner 全局/系统配置）。**严格保持 `treeSnapshot(root)` 全树（含 `.git/**`）原样，不忽略或过滤任何路径**。 |
| **#2–#9（共 8 条）** | `tests/eval-matrix.test.ts` 第 509 / 599 / 631 / 661 / 692 / 713 / 746 / 775 行（覆盖全部 8 条 `runEvalMatrix` / CLI `run` 用例） | 8 条均在首臂 `T1-F` 触发 `globalStop = { reason: 'evidence_integrity_failure', detail: "run-evidence begin failed for T1-F: task.repo.path does not resolve: ENOENT: no such file or directory, lstat '/Applications/My_everything'" }` | `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/PF-TOKEN-02-EVAL-01-T{1..4}.task.json` 是已冻结的历史评估题（被 `PF-TOKEN-02-EVAL-01.lock.json` 与 `MANIFEST.json` 哈希锁定，且均无其他测试直接读取 lock/frozen config），其 `repo.path` 为作者本机路径 `/Applications/My_everything/dsh/project-flow`。`tests/eval-matrix.test.ts` 的 `buildSharedFixture()`（第 167–180 行）**本来就已把 4 份任务复制到 `tempRoot/tasks/` 并重算 `canonicalAuthoringTaskBookDigest` 与 `taskSha256`**，但漏了同步重写临时副本的 `task.repo.path = REPO_ROOT`。在 `runEvalMatrix()` 调用 `src/commands/run-evidence.ts:184` 的 `realpathSync(taskObject.repo.path)` 时，本机因存在该目录而隐蔽通过，GitHub runner（`/Users/runner/work/project-flow/project-flow`）不存在 `/Applications/My_everything` 必报 `ENOENT`。 | **不修改任何已冻结的 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**` 文件，也不修改 `src/commands/run-evidence.ts`**。仅在 `tests/eval-matrix.test.ts` 的 `buildSharedFixture()` 中，于计算 `canonicalAuthoringTaskBookDigest` 之前将临时副本的 `task.repo = { ...task.repo, path: REPO_ROOT }`（保留原 `branch`/`head`/`tree` 不变），使临时副本指向当前实际 checkout 路径 `REPO_ROOT`。产品侧 `realpathSync(task.repo.path)` 与 `WORKSPACE_NOT_INDEPENDENT` 强校验 100% 保持不动。 |

*(9 条核对：`1 + 8 = 9`，零遗漏；全仓已扫描其余 `tests/` 与 `scripts/`，未发现其他会命中本机路径的断言：`tests/kit.test.ts` 仅做 `notEqual` 负向断言，`tests/c2-native-observer.test.ts` 仅校验字符串 URL 分类，`tests/lesson.test.ts` 仅测脱敏样本字符串。)*

## 3. 为什么不改 `src/**` 或 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**`

1. **不动 `src/commands/run-evidence.ts`**：`realpathSync(task.repo.path)` 与 `wsCommon !== taskCommon` 是防工作区非独立的核心安全护栏，不能因测试夹具未重写路径而放宽产品校验。
2. **不动 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**`**：该目录下 4 份评估题与 `PF-TOKEN-02-EVAL-01.lock.json`、`frozen/config.json` 构成历史冻结包；且 `tests/eval-matrix.test.ts` 已自行复制到临时目录并重签 canonical 摘要，在临时副本重写 `task.repo.path = REPO_ROOT` 既零破坏历史冻结包，又让测试在任意工作树、克隆路径与 CI runner 上完全可移植。
3. **不削弱 `tests/e1-four-entry.test.ts` 的 `treeSnapshot(root)`**：不通过过滤 `.git/` 或白名单忽略 `maintenance.lock` 来掩盖变化，而是从根因禁用夹具仓库的自动后台 maintenance/gc，保持 C3 拒绝路径“全目录含 `.git/**` 零字节变化”断言的完整力度。

## 4. 极窄写集与任务对

| 任务 ID | 角色 | `read_only` | 允许写集（`allowed_paths`） |
|---|---|---|---|
| `PF-CI-REPAIR-03` | `builder` | `false` | 严格 4 项：`tests/e1-four-entry.test.ts`、`tests/eval-matrix.test.ts`、`docs/engineering/evidence/PF-CI-REPAIR-03/**`、`docs/engineering/tasks/交付-PF-CI-REPAIR-03.md` |
| `PF-CI-REPAIR-03-AUD` | `auditor` | `true` | 严格 2 项：`docs/engineering/tasks/交付-PF-CI-REPAIR-03-AUD.md`、`docs/engineering/evidence/PF-CI-REPAIR-03-AUD/**` |

两任务 `allowed_paths` **零重叠**，绝不碰 `src/**`、`.github/workflows/ci.yml`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`docs/engineering/plans/PF-TOKEN-02-EVAL-01/**`、`tests/fixed-layout-custody.test.ts` 或任何其他测试/文档/证据。

## 5. 本地确定性先红后绿与真实 CI 闭环

1. **本地确定性先红后绿（不依赖远端 runner 即可双证）**：
   - `tests/e1-four-entry.test.ts`：新增定向回归断言 `initGit(repo)` 在本地 `.git/config` 显式写入 `maintenance.auto=false`、`maintenance.autoDetach=false`、`gc.auto=0`、无残留 `maintenance.lock`/`gc.pid`，且 `treeSnapshot` 仍能捕获 `repo/.git/**` 内的任意新增/篡改文件；旧代码上该断言必红（exit 1），修后必绿（exit 0），再连续重复运行确认无抖动。
   - `tests/eval-matrix.test.ts`：新增两项定向回归：① 断言 4 份 `shared.tasks` 临时副本的 `repo.path === REPO_ROOT`（在独立 linked worktree `${PF_CI3_WORKTREE:?}` 中，`REPO_ROOT !== '/Applications/My_everything/dsh/project-flow'`，旧代码上直接真红 exit 1，修后转绿 exit 0）；② 构造 1 份保留不存在的外部主机 `repo.path`（重签 canonical 摘要与 `taskSha256` 使之穿过预检直达 `run-evidence begin`）的负例，断言仍 fail-closed 返回 `evidence_integrity_failure` + `/task\.repo\.path does not resolve/` 且零 executor 启动，证明产品侧安全检查未弱化。
2. **本地离线全量门禁（OP-008 独占）**：
   - 在干净交付树上按 OP-008 串行独占运行 `npm run typecheck`、`/usr/bin/time -p npm run test:coverage`（0 fail，总测试数 `>= 2872`，`src/**` 覆盖率保持 `>=88 / >=68 / >=94`）、`npm run docs:check`、`npm run build`（auditor 仅在 tmpdir 导出副本内跑 build）及 `/usr/bin/time -p npm run check` 真实 exit 0。
3. **真实 GitHub Actions 收口闭环（lead 合并并 `flow push` 后强制核验）**：
   - 离线审计通过后，lead 合入并推送，必须实跑 `gh run list --workflow=ci.yml --limit=5` 与 `gh run view <run-id>` 确认 `macos-latest` 上 `check` job 全步（含 `test:coverage`、`docs:check`、`deps:check`、`build`）真实 `conclusion: success`；未见远端绿灯前不得宣称 CI 收口。

## 6. 待 Lead 派前绑定的占位符（零编造 SHA）

- Builder 派工绑定：`${PF_CI3_S_OID:?}`（冻结 setup 基线 `S_CI3`）、`${PF_CI3_WORKTREE:?}`（独立干净 linked worktree，路径须与 `/Applications/My_everything/dsh/project-flow` 不同，并按 OP-008 错开独占全量门禁授时）。
- Auditor 派审绑定：`${PF_CI3_D_OID:?}`（`D_CI3`）、`${PF_CI3_D_TREE:?}`（`D_CI3^{tree}`）、`${PF_CI3_S_OID:?}`（`S_CI3`）、`${PF_CI3_WORKTREE:?}`（干净只读 `D_CI3` 工作树）、`${PF_CI3_AUD_SETUP_OID:?}`（审计自身机械自检基线）。
