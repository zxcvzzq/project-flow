---
title: "PF-CI-REPAIR-02 GitHub Actions CI 失败根因核查、方案选型与验证闭环说明"
doc_type: plan
status: draft
owner: agy neon xhigh
last_verified: 2026-12-25
verified_against: 9290b9b828ee4323950e2c67f68c80fb62cfe26c
---

# GitHub Actions CI 修复设计说明（`PF-CI-REPAIR-02`）

> 本文档为 lead 审签前草稿（落盘于 `.scratch/next-phase-20261224/planner/final-ci-02/`，未改动 `main` 或 `docs/`）。

## 1. 核实后的事实基线

- **当前 `main`**：`9290b9b828ee4323950e2c67f68c80fb62cfe26c`（`tree` = `91a118afa66437ab7576a2ff82df2af55e11f37c`，clean，已合入调度器 MVP-1 及 F-01 返修 `453702a`，不含正在独立审计的 panel V2 实现提交 `23d79f4`）。
- **现有 workflow**（`.github/workflows/ci.yml`）：仅 1 个 job `check`，运行于 `ubuntu-latest`，步骤顺序为 `actions/checkout@v4`（未设 `fetch-depth`，默认浅克隆 `--depth=1`）→ `actions/setup-node@v4`（`.nvmrc` = `24`）→ `npm ci` → `npm run typecheck` → `npm run test:coverage` → `npm run docs:check` → `npm run deps:check` → `npm run build`。
- **最新失败日志证据**（`/tmp/gh-ci-51508027677.log`，run `51508027677`，commit `a5f12d4`，runner `ubuntu-latest` / Node `24.24.0` / Git `2.56.1`）：
  - `npm ci` 与 `npm run typecheck` 均通过；
  - `npm run test:coverage` 退出码 1：**2695 tests / 2657 pass / 36 fail / 2 skipped**，耗时 1380.3s（~23 分钟），并报 `45.59% line coverage does not meet threshold of 88%`、`57.24% function coverage does not meet threshold of 94%`（`branch 73.67%`）；
  - 因 `test:coverage` 失败，后续 `docs:check`、`deps:check`、`build` 在该次 run 中未执行。

## 2. 全部 36 条失败与覆盖率门禁失守的实证根因拆解

逐一核对 `/tmp/gh-ci-51508027677.log` 全部 36 条失败与对应源码/测试文件后，根因可精确归纳为 **7 组测试根因 + 1 组覆盖率根因（共 8 组）**。关键发现：**并非仅把 runner 换到 `macos-latest` 就能变绿——G3、G4、G8 三组即使在 `macos-latest` 上也必红！**

| 组别 | 失败测试与数量 | 日志真实报错 | 源码核实根因 | 切 `macos-latest` 能修？ | 加 `fetch-depth: 0` 能修？ | 是否必须改代码/测试/配置？ |
|---|---|---|---|---|---|---|
| **G1** | `tests/role-session-ledger.test.ts` (7)<br>`tests/role-session-resume-port.test.ts` (9)<br>**共 16 条** | `Error: C2 ledger refused: unsupported or noncanonical ledger directory`（`src/core/role-session-ledger.ts:47`） | 产品明确安全边界：`databasePath()` 强制 `process.platform === 'darwin'` 且 `statfsSync(dir).type === APFS_DARWIN (26)`（源码注释明确声明：*macOS APFS is the only native test environment*）。 | **是**（GitHub `macos-latest` 为 Apple Silicon + APFS） | 否 | 否 |
| **G2** | `tests/eval-matrix.test.ts` (**11 条**)<br>`tests/task-preflight.test.ts:835` (**1 条**)<br>**共 12 条** | `evalSourceBase does not resolve to a commit in sourceRepo: b2a25d56...` (11)；`0f67955c... does not resolve to an existing git commit` (1) | `actions/checkout@v4` 未设 `fetch-depth: 0`，默认 `--depth=1` 浅克隆；已核实 `b2a25d56...` 与 `0f67955c...` 均为 `main` 合法历史提交。 | 否 | **是** | 否（仅 `.github/workflows/ci.yml` 设 `fetch-depth: 0`） |
| **G3** | `tests/agent-runs.test.ts:468` (**1 条**)<br>`tests/fixed-layout.test.ts:657` (**1 条**)<br>**共 2 条** | `agent-runs.test.ts:479` 期望 `/not a git repository: \/nonexistent/`，实际 `fatal: gitfile does not point to a valid repository: /tmp/.../.git.`；`fixed-layout.test.ts:673` 期望 `NOT_A_REPOSITORY`，实际 `GIT_PROBE_FAILED` | **新版 Git 报错文案变化**（本机 macOS 为 Git `2.34.0`，GitHub Actions 无论 Ubuntu 还是 macOS 均预装新版 Git `2.45+` / `2.56.1`）：对指向不存在路径的 `.git` gitfile，新版 Git 输出 `fatal: gitfile does not point to a valid repository: <path>/.git`。<br>- `src/core/agent-runs.ts` 已正确 fail-closed，仅测试正则 `tests/agent-runs.test.ts:479` 写死旧文案；<br>- `src/core/fixed-layout.ts:3210` 仅匹配 `not a git repository` / `invalid gitfile` / `not a gitfile`，漏掉了 `gitfile does not point to a valid repository`，导致新版 Git 下误归类为 `GIT_PROBE_FAILED`。 | **否（`macos-latest` 同样装新版 Git 必红）** | 否 | **必须修**：`src/core/fixed-layout.ts:3210` + `tests/fixed-layout.test.ts` + `tests/agent-runs.test.ts` |
| **G4** | `tests/role-view-wiring.test.ts:477` (**1 条**) | `sha256(base.stdout)` 实得 `5ad57265...`，期望 `0dbb9585...`（`BASELINE_RUN_DRY_RUN_SHA256`） | **已数学精确复现**：`BASELINE_RUN_DRY_RUN_SHA256` 哈希了干跑输出 `→ /usr/local/bin/node -e 'process.exit(0)'`。将其中路径换为 CI 的 `/opt/hostedtoolcache/node/24.24.0/x64/bin/node` 后 SHA-256 精确等于 `5ad57265095f9816c0e433a693b0423b4ce8e957c3d321c7fdfdc4461c66ac72`。`macos-latest` 的 `setup-node` 路径同样不是 `/usr/local/bin/node`。 | **否（`macos-latest` 同样必红）** | 否 | **必须修**：`tests/role-view-wiring.test.ts` 干跑基线哈希对比前对 rendered `process.execPath` 做确定性归一化 |
| **G5** | `tests/c2-native-observer.test.ts:5028` (**1 条**) | `uppercase core case-variant: expected PF_C2_RUNTIME_URL_MISMATCH, got ERR_MODULE_NOT_FOUND` | Linux ext4 大小写敏感，Node 解析器在进入 loader hook 前就报 `ERR_MODULE_NOT_FOUND`；macOS APFS 默认大小写不敏感，贴合真实 DSH macOS 宿主并触发 loader 拦截。 | **是** | 否 | 否 |
| **G6** | `tests/fixed-layout-custody.test.ts:1200` (**1 条**)<br>`tests/fixed-layout-init.test.ts:2585` (**1 条**)<br>**共 2 条** | 同名目录 `rmdirSync` + `mkdirSync` 替换校验未抛错（`Missing expected exception`） | Linux ext4 在 `rmdir` 后立即 `mkdir` 高频复用同一 inode 号，导致旧 `ino` 与新 `ino` 相同；macOS APFS 64 位 inode 单调递增不即时复用。 | **是** | 否 | 否（无需改动历史已审大测试文件） |
| **G7** | `tests/project-status.test.ts:379` (**1 条**)<br>`tests/project-status.test.ts:873` (**1 条**)<br>**共 2 条** | `.env mode changed: NaN !== 0` | 测试直接调用 macOS BSD `stat -f %Lp`（及 329 行 `stat -f %T`），Linux GNU `stat` 不支持 `-f %Lp` 导致输出空串解析为 `NaN`。 | **是** | 否 | 否 |
| **G8** | `npm run test:coverage` 阈值失败 | `45.59% line < 88%`、`57.24% function < 94%`（`branch 73.67%`） | **已核实主因（~42pt 虚假稀释）**：`package.json` 的 `test:coverage` 仅设 `--test-coverage-exclude='tests/**'` 而**未设 `--test-coverage-include='src/**'`**。Node 24 V8 覆盖率因此把 `scripts/**`、`docs/**`、`plugin/**` 及 35 个 `/tmp/flow-run-*/fake-*.cjs` 全部计入，且 `tests/c2-native-observer.test.ts` 通过 `importHarnessFixture` 带不同 `?query` 串动态导入 3,393 行的 `scripts/c2-native-harness.mjs` **约 65 次**（加 `c2-native-loader.mjs?*` 20+ 次）。Node 24 的 `all files` 汇总不按物理路径去重 `?query` 实例，导致 ~20 万行未覆盖重复行涌入分母，将实际 **~90.9%–92.3% 的 `src/` 行覆盖率**硬生生稀释到 **45.59%**（函数覆盖率从 **~95%–97%** 稀释到 **57.24%**）！次因（~1.5pt）：G1/G2 失败导致 `eval-matrix.ts`/`role-session-ledger.ts`/`role-session-resume-port.ts` 提前中止。 | **否（即使在 `macos-latest` 0 失败，不限定 `src/**` 仍约 46%/58% 必红）** | 仅改善 ~1.5pt | **必须修**：`package.json` `test:coverage` 增加 `--test-coverage-include='src/**'`，**原 88/68/94 阈值一分不降** |

*(36 条核对：`16 + 12 + 2 + 1 + 1 + 2 + 2 = 36`，零遗漏。)*

## 3. 方案比较与最终选型（选 **C 组合方案**）

- **方案 A（仅改 `ci.yml`：`macos-latest` + `fetch-depth: 0`）**：**不可行**。虽能修 G1/G2/G5/G6/G7 共 33 条，但 G3（新版 Git 2 条）、G4（hostedtoolcache node 路径 1 条）与 G8（覆盖率未限定 `src/**` 导致 46%/58% 门禁失败）在 `macos-latest` 上**仍然必红**。
- **方案 B（留 `ubuntu-latest` + 跳过 macOS 用例 + 改全部 Linux 差异）**：**不采纳**。会跳过 19 条真实安全/平台测试（16 条 APFS 账本 + 1 条大小写绕过 + 2 条 `chflags`），导致 `role-session-ledger.ts` 与 `role-session-resume-port.ts` 覆盖率腰斩，且需扩权改写 7+ 个与 CI 无关的历史测试大文件（含 `PF-CI-REPAIR-01` 重点审计过的 `fixed-layout-custody.test.ts` 与 5,100 行的 `c2-native-observer.test.ts`）。
- **方案 C（推荐并锁定：最小且诚实的组合修复）**：
  1. **`.github/workflows/ci.yml`**：
     - `runs-on: macos-latest`（对齐项目唯一原生支持环境 macOS APFS，0 跳过 APFS 与大小写护栏；Apple Silicon 也将单次运行从 Ubuntu 23 分钟降至 ~3–5 分钟）；
     - `timeout-minutes: 30`（防止异常挂起耗尽 runner 配额）；
     - `actions/checkout@v4` 加 `with: { fetch-depth: 0 }`（彻底关闭 G2 全部 12 条浅克隆失败）；
     - `on:` 增加 `workflow_dispatch:`（便于 lead 在分支或合入后手动触发验证，保持 `permissions: contents: read`、无 secrets、不跑 gate）。
     - **成本与限制透明声明**：公开仓 GitHub-hosted `macos-latest` 免费；若为私有仓，macOS runner 按 Linux 分钟数的 **10× 倍率**计费（不过 Apple Silicon 耗时约 3–5 分钟 vs Ubuntu 23 分钟，折算账单分钟数接近，且换来真实 APFS 全量验证；`timeout-minutes: 30` 兜底风险）。此外本 workflow 仅验证根仓 `tests/*.test.ts`，不覆盖独立子包 `dsh-pf-route-config/test/*.test.mjs`、Windows 或 Linux 兼容性。
  2. **`package.json`**：
     - 仅改 `scripts["test:coverage"]` 为：
       `node --test --experimental-test-coverage --test-coverage-include='src/**' --test-coverage-exclude='tests/**' --test-coverage-lines=88 --test-coverage-branches=68 --test-coverage-functions=94 tests/*.test.ts`
     - **严格保持 88/68/94 阈值不动**（绝不靠降阈值掩盖问题），仅把统计口径诚实对齐 `tsconfig.build.json` 的产品源码根 `src/**`，排除测试辅助脚本（`scripts/c2-native-harness.mjs?*` 65× 重复查询导入）、历史证据脚本（`docs/**`）与 `/tmp/flow-run-*/fake-*.cjs`。
     - **硬停止点**：builder 独占实跑 `npm run test:coverage` 后，若 `src/**` 真实覆盖率仍低于 88/68/94，**必须立即停止并报 lead**，严禁自行降阈值！
  3. **最小跨 Git 版本与跨 Node 路径修复（仅 4 个文件，绝不弱化任何断言）**：
     - `src/core/fixed-layout.ts`（第 3210 行）：分类 `NOT_A_REPOSITORY` 补充 `|| combined.includes('gitfile does not point to a valid repository')`，保持 fail-closed `LayoutLocatorError`；
     - `tests/fixed-layout.test.ts`：在 C5 通过可控 `probe` double 新增 Git <=2.44 与 Git >=2.45 `fatal: gitfile does not point to a valid repository` 双向用例，本地 Git 2.34 即可稳定先红后绿；
     - `tests/agent-runs.test.ts`：第 479 行正则兼容新旧两版 Git gitfile 报错文案，并增补 fake-git shim 用例输出 `fatal: gitfile does not point to a valid repository: <dir>/.git`（exit 128）验证 `runnerLedgerPaths` 与 `readAgentRunRecords` 仍 fail-closed 且零账本写入；
     - `tests/role-view-wiring.test.ts`：第 477–492 行保留 `BASELINE_RUN_DRY_RUN_SHA256` 常量与 `explicit.stdout === base.stdout` 逐字节断言不变，在哈希前先断言 `base.stdout` 包含 rendered `process.execPath`，再仅把 rendered `process.execPath` 归一化为基线路径 `'/usr/local/bin/node'` 后比对 `BASELINE_RUN_DRY_RUN_SHA256`；另增非 `/usr/local/bin/node` 路径（如 `/opt/hostedtoolcache/node/24.24.0/x64/bin/node`）的干跑对照用例，验证复现原 CI 哈希 `5ad57265...` 且归一化后仍匹配基线。
  4. **最小文档同步（`doc_impact.update`）**：
     - 仅更新 `docs/RUNBOOK.md` 第 7 节（`test:coverage` 统计范围 `src/**`、阈值维持 `88/68/94`）与第 9 节（`ci.yml` 运行于 `macos-latest`、`fetch-depth: 0`、`workflow_dispatch`、`timeout-minutes: 30` 及私仓 10× 计费提示）。不动历史快照 `docs/DESIGN.md` 与历史审计记录 `docs/engineering/audit/evidence.json`。

## 4. 极窄写集与任务对

| 任务 ID | 角色 | `read_only` | 允许写集（`allowed_paths`） |
|---|---|---|---|
| `PF-CI-REPAIR-02` | `builder` | `false` | 严格 9 项：`.github/workflows/ci.yml`、`package.json`、`src/core/fixed-layout.ts`、`tests/fixed-layout.test.ts`、`tests/agent-runs.test.ts`、`tests/role-view-wiring.test.ts`、`docs/RUNBOOK.md`、`docs/engineering/evidence/PF-CI-REPAIR-02/**`、`docs/engineering/tasks/交付-PF-CI-REPAIR-02.md` |
| `PF-CI-REPAIR-02-AUD` | `auditor` | `true` | 严格 2 项：`docs/engineering/tasks/交付-PF-CI-REPAIR-02-AUD.md`、`docs/engineering/evidence/PF-CI-REPAIR-02-AUD/**` |

两任务 `allowed_paths` **零重叠**，绝不碰调度器（`src/core/scheduler*.ts`、`src/commands/scheduler*.ts`）、进度面板（`src/core/progress.ts`、`dsh-pf-route-config/**`）、`package-lock.json` 或任何既有测试/任务/审计证据。

## 5. 离线验收与真实 GitHub Actions 收口闭环

1. **离线可验收部分（builder 交付 `D_CI` + 独立只读审计 `PF-CI-REPAIR-02-AUD`）**：
   - 本地可稳定先红后绿复现 G3（Git >=2.45 gitfile 文案）、G4（hostedtoolcache 节点路径干跑哈希）与 G8（旧 `test:coverage` 脚本覆盖率稀释 vs 新 `--test-coverage-include='src/**'` 达标）；
   - 运行全部离线 workflow 等价命令：`npm run typecheck`、`npm run test:coverage`（须按 OP-008 独占运行，由 lead 错开 panel 审计授时；实证 `src/**` 满足 88/68/94 且 0 fail）、`npm run docs:check`、`npm run build`（auditor 必须在 tmpdir 导出树内执行以保持 `D_CI` 绝对只读洁净；builder 须确认 `dist/` 被忽略、`git status --porcelain` clean）与干净树 OP-008 独占 `npm run check` exit 0；
   - **`npm run deps:check` 离线边界**：`scripts/deps-check.mjs` 调用联网的 `npm audit --omit=dev --audit-level=high` 与 `npm outdated`；离线 builder/auditor 核对 `package.json` 无 `dependencies`（0 生产依赖）且 `package-lock.json` 零改动，不在离线阶段联网，如实把在线 `deps:check` 与真实 GitHub Actions 运行记入 `## 未验证` / limitation。
2. **真实 GitHub Actions 闭环（lead 合并/push 后强制核验，不可提前收口）**：
   - lead 采纳 `PF-CI-REPAIR-02-AUD` 并经 `flow push` 推送至远端分支或 `main` 后，必须实跑 `gh run list --workflow=ci.yml --limit=5` 与 `gh run view <run-id>` / `gh run watch <run-id>` 确认远端 `macos-latest` 上 `check` job 全部步骤（`checkout fetch-depth:0` → `setup-node` → `npm ci` → `typecheck` → `test:coverage` → `docs:check` → `deps:check` → `build`）真实 **conclusion: success (exit 0)**；
   - **未见远端真实绿灯不得提前宣称 CI 修复完结**；若真实 `macos-latest` 仍报任何红灯，lead 须保留 `gh run view --log-failed` 原始日志并另立最小返修包继续闭环。

## 6. 待 lead 派前绑定的占位符（零编造 SHA）

- builder 派工绑定：`${PF_CI_S_OID:?}`（冻结 setup 基线 `S_CI`）、`${PF_CI_WORKTREE:?}`（独立干净工作树，且须错开其它独占全量门禁授时）。
- auditor 派审绑定：`${PF_CI_D_OID:?}`（`D_CI`）、`${PF_CI_D_TREE:?}`（`D_CI^{tree}`）、`${PF_CI_S_OID:?}`（`S_CI`）、`${PF_CI_WORKTREE:?}`（干净只读 `D_CI` 工作树）、`${PF_CI_AUD_SETUP_OID:?}`（审计自身机械自检基线）。
