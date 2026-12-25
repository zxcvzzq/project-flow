---
title: "任务书 · PF-CI-REPAIR-04 · 第三次最小 CI 修复（关闭 progress 及三处同源全树 .git 快照测试的 Git 自动维护竞态）"
doc_type: task_book
status: draft
plan_version: 1
task_id: PF-CI-REPAIR-04
role: builder
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CI-REPAIR-04/v1
  content_sha256: 0e421918f035030c5a9ef437174010d625dc41ab3b7265b23e38417001fafe11
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# 任务书 · `PF-CI-REPAIR-04` · 第三次最小 CI 修复（关闭 `progress` 及三处同源全树 `.git` 快照测试的 Git 自动维护竞态）

> **角色与边界声明**：本任务角色为可写 **`builder`**（`read_only: false`），由 planner（`agy neon xhigh`，遵循 2026-12-23 waiver）起草，**尚未经 lead 审签**。本任务包/书与独立只读审计 `PF-CI-REPAIR-04-AUD` 同批审签冻结入 `S_CI4`。施工前必须核对 lead 绑定的 `${PF_CI4_S_OID:?}` 与独立干净工作树 `${PF_CI4_WORKTREE:?}`（严禁编造 SHA）。本轮不修改任何 `src/**`、`.github/workflows/ci.yml`、`package.json`、`tests/fixed-layout-init.test.ts` 或 `tests/fixed-layout-custody.test.ts`，交付状态仅限 `READY_FOR_REVIEW`，严禁合并 `main`、运行 `gate` 或 `push`。

## 1. 任务元信息与基线事实

- **任务 ID**：`PF-CI-REPAIR-04`（`plan_version: 1`）
- **任务角色**：`builder`（`read_only: false`）
- **起草时主仓基线**：`branch = main`，`head = d6f04d7140a5e5d5f9723dd80ba3b049fc2f301c`，`tree = ee58fb21625cb4b7d2cb440a5da32b6fbf0d1cb2`
- **远端 CI 失败来源**：GitHub Actions run `51705302947`（`macos-latest`，`npm run test:coverage` 2875 tests / 2874 pass / 1 fail / 0 skipped；覆盖率 `91.54% / 76.93% / 96.12%` 已满足 `88 / 68 / 94` 阈值）
- **唯一实爆失败**：`tests/progress.test.ts:922` 在 `snapshotTree`（:933/:160）报 `ENOENT lstat .../.git/objects/maintenance.lock`
- **全仓同源扫出范围**：详见 `docs/engineering/plans/next-phase-20261224/CI-REPAIR-04-SCOPE.md`（确认另外 3 份未锁 custody 哈希且执行 `git commit` 后递归快照 `.git/**` 的测试：`tests/delivery-check.test.ts`、`tests/exec-contract-cli.test.ts`、`tests/task-preflight.test.ts`）
- **实际施工基线绑定（由 lead 派工时显式绑定，不得编造）**：
  - `${PF_CI4_S_OID:?}`：lead 在 `main` 之上提交本任务对与 `CI-REPAIR-04-SCOPE.md` 形成的冻结 setup 提交 `S_CI4`
  - `${PF_CI4_WORKTREE:?}`：从 `S_CI4` 检出的独立干净工作树绝对路径

## 2. 目标与用户可感知结果

1. **根除 `tests/progress.test.ts` 的 `maintenance.lock` 竞态**：沿用 `PF-CI-REPAIR-03` 已验收写法，在 `tests/progress.test.ts` 临时 git 仓库初始化与提交路径禁用 `maintenance.auto`、`maintenance.autoDetach` 与 `gc.auto`；**严格保持 `snapshotTree(root)` 对含 `.git/**` 整棵树的逐字节校验零弱化**。
2. **一次收口 3 份未锁 custody 哈希的同源全树 `.git/**` 快照测试**：对 `tests/delivery-check.test.ts`、`tests/exec-contract-cli.test.ts`、`tests/task-preflight.test.ts` 施加完全相同的 3 项本地 git 配置与 `-c` 覆盖参数，避免下一轮远端 macOS CI 再次随机触发 `.git/objects/maintenance.lock`（特别是 `delivery-check.test.ts:911` 的 `!path.endsWith('.lock')`）。
3. **离线先红后绿与全量门禁全绿**：4 份测试均在未修复代码上本地确定性先红（exit 1）、修复后确定性转绿（exit 0，且 `tests/progress.test.ts` 连续 5 轮 0 抖动）；OP-008 独占跑通 `npm run test:coverage`（总测试数 `>= 2875`、0 fail、覆盖率 `>=88 / >=68 / >=94`）与完整 `npm run check`（exit 0）。

## 3. 允许写集与禁止项（极窄 6 类）

### 3.1 `allowed_paths`（仅此 6 项）

1. `tests/progress.test.ts`
2. `tests/delivery-check.test.ts`
3. `tests/exec-contract-cli.test.ts`
4. `tests/task-preflight.test.ts`
5. `docs/engineering/evidence/PF-CI-REPAIR-04/**`
6. `docs/engineering/tasks/交付-PF-CI-REPAIR-04.md`

### 3.2 `forbidden_paths` 与硬停止点

- 严禁修改：`src/**`、`.github/**`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`docs/DESIGN.md`、`docs/engineering/plans/**`、`tests/e1-four-entry.test.ts`、`tests/eval-matrix.test.ts`、`tests/fixed-layout-custody.test.ts`、`tests/fixed-layout-init.test.ts`、`tests/archive-restore.test.ts` 及除上述 4 份外的任何测试/源码/文档/证据。
- **硬停止点**：
  1. 缺 lead 绑定 `${PF_CI4_S_OID:?}` / `${PF_CI4_WORKTREE:?}`、基线不匹配或工作树非 clean → 立即停报 `BLOCKED`；
  2. 如发现除这 6 类 `allowed_paths` 外还必须修改任何其它文件 → 立即停报 lead，严禁自行扩权；
  3. 若 `npm run test:coverage` 低于 `88 / 68 / 94` 或出现未预期失败 → 立即停报 lead，严禁降阈值、删测试或跳测试。

## 4. 技术实施规范（防偏离）

### 4.1 `tests/progress.test.ts`（主修复目标）

1. 更新第 43 行 `GIT_ARGS`，追加：
   - `'-c', 'maintenance.auto=false', '-c', 'maintenance.autoDetach=false', '-c', 'gc.auto=0'`
2. 在全部 3 处临时 git 仓库初始化点（第 911 行、第 929 行、第 1351 行，可在文件内抽极小 `initGitRepo(dir)` helper）于 `git(dir, ['init', '-q'])` 后立即写入本地配置：
   - `git(dir, ['config', 'maintenance.auto', 'false'])`
   - `git(dir, ['config', 'maintenance.autoDetach', 'false'])`
   - `git(dir, ['config', 'gc.auto', '0'])`
   随后第 913、931 行 `commit` 通过 `...GIT_ARGS` 自动带上最高优先级 `-c` 覆盖参数。
3. **严禁改动 `snapshotTree(root)`（第 155–172 行）**：不得跳过 `.git`，不得忽略 `maintenance.lock` 或任何文件。
4. 新增定向回归用例：验证临时仓初始化后本地 `git config --local --get` 精确返回 `maintenance.auto=false`、`maintenance.autoDetach=false`、`gc.auto=0`、不存在 `.git/objects/maintenance.lock` 或 `.git/gc.pid`，且向 `.git/` 写入探针文件后 `snapshotTree(dir)` 立即检出摘要变化。

### 4.2 三处同源全树 `.git/**` 快照测试（同模式最小收口）

1. **`tests/delivery-check.test.ts`**：
   - `makeFixture`（第 239–244 行）：增加 `gitMust(dir, ['config', 'maintenance.auto', 'false'])`、`gitMust(dir, ['config', 'maintenance.autoDetach', 'false'])`、`gitMust(dir, ['config', 'gc.auto', '0'])`；
   - `commitAll`（第 118–131 行）：追加 `-c maintenance.auto=false`、`-c maintenance.autoDetach=false`、`-c gc.auto=0`；
   - 严禁改动 `snapshotTree(dir)`（第 277–293 行）或第 911 行 `!path.endsWith('.lock')`；补轻量回归断言验证 `makeFixture(t)` 本地已关闭上述 3 项配置。
2. **`tests/exec-contract-cli.test.ts`**：
   - `makeGitRepo`（第 93–105 行）：`init` 后写入上述 3 项本地 `git config`，并在第 99、104 行两处 `commit` 传 `-c` 覆盖参数；
   - 严禁改动 `snapshotDir(dir)`（第 204–219 行）；补轻量回归断言验证 `makeGitRepo()` 本地已关闭上述 3 项配置。
3. **`tests/task-preflight.test.ts`**：
   - `makeRepo`（第 91–101 行）：`init` 后写入上述 3 项本地 `git config`，并在第 99 行 `commit` 传 `-c` 覆盖参数；
   - 严禁改动 `snapshotDir(dir)`（第 240–260 行）；补轻量回归断言验证 `makeRepo()` 本地已关闭上述 3 项配置。

## 5. 验收判据（C1–C5）与每条判据执行路线

| 判据 | 验收内容 | 证据路径 |
|---|---|---|
| C1 | `tests/progress.test.ts` 禁用本地 git 自动维护且严禁弱化 `snapshotTree`，先红（exit 1）→ 后绿（exit 0）+ 连续 5 轮 0 抖动 | `docs/engineering/evidence/PF-CI-REPAIR-04/C1-progress-git-maintenance-red-green.md` |
| C2 | 3 份同源全树 `.git/**` 快照测试（`delivery-check`、`exec-contract-cli`、`task-preflight`）同步禁用 git 自动维护且零弱化快照/锁断言，先红（exit 1）→ 后绿（exit 0） | `docs/engineering/evidence/PF-CI-REPAIR-04/C2-sibling-snapshot-tests-red-green.md` |
| C3 | 离线 workflow 等价命令（`typecheck`、OP-008 独占 `npm run test:coverage` 真实 exit 0 且 `>= 2875` / `>=88/>=68/>=94`、`docs:check`、`build` 且工作树 clean） | `docs/engineering/evidence/PF-CI-REPAIR-04/C3-workflow-equivalent-and-coverage.md` |
| C4 | 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0（含 pre/mid/post `ps` 采样日志） | `docs/engineering/evidence/PF-CI-REPAIR-04/C4-exclusive-full-check.md` |
| C5 | 极窄 6 类写集核对、`git diff --check`、4 项机械自检全 exit 0、十节回执如实列未验并仅标 `READY_FOR_REVIEW`、本地提交 `D_CI4` | `docs/engineering/evidence/PF-CI-REPAIR-04/C5-scope-and-delivery.md` |

### 逐条执行路线

- 判据：C1
- 执行角色：`builder`（可写，仅限 6 类 `allowed_paths`）
- 工具：`node --test`、`git`
- 工作目录：`${PF_CI4_WORKTREE:?}`
- 输入：`tests/progress.test.ts`、冻结基线 `${PF_CI4_S_OID:?}`
- 精确命令或发现方法：先在未修复 `GIT_ARGS`/`git init` 前新增定向回归断言运行 `node --test tests/progress.test.ts` 保存首红日志；完成修复后再运行 `node --test tests/progress.test.ts` 及 `for i in 1 2 3 4 5; do node --test tests/progress.test.ts || exit 1; done`
- 预期退出码：修复前 `1`（先红）；修复后单次与 5 轮连跑均为 `0`（后绿）
- 关键输出：首红实证未设置本地 `maintenance.auto`；转绿 0 fail、5 轮全 pass、`snapshotTree` 代码零弱化
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04/C1-progress-git-maintenance-red-green.md`
- 失败时如何记/停：记录完整命令、cwd、exit code 与 stdout/stderr 停报 lead，严禁修改 `snapshotTree` 跳过 `.git` 或过滤锁文件

- 判据：C2
- 执行角色：`builder`（可写，仅限 6 类 `allowed_paths`）
- 工具：`node --test`、`git`
- 工作目录：`${PF_CI4_WORKTREE:?}`
- 输入：`tests/delivery-check.test.ts`、`tests/exec-contract-cli.test.ts`、`tests/task-preflight.test.ts`
- 精确命令或发现方法：先在未修复 3 份夹具初始化前向 3 文件各加入本地 git 配置回归断言，运行 `node --test tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts` 保留 3 文件均真实首红日志；随后补齐 3 份文件的本地 `git config` 与 `commit -c` 覆盖并重跑同命令
- 预期退出码：修复前 `1`（先红，3 文件各触发首红）；修复后 `0`（后绿）
- 关键输出：3 份测试全 pass（0 fail），`snapshotTree`/`snapshotDir` 及 `delivery-check.test.ts:911` `.lock` 断言零弱化
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04/C2-sibling-snapshot-tests-red-green.md`
- 失败时如何记/停：记录完整输出与停点报 lead，严禁越权修改其它测试或 `src/**`

- 判据：C3
- 执行角色：`builder`（可写，按 OP-008 独占运行全量门禁）
- 工具：`npm`、`/usr/bin/time`、`ps`、`git`
- 工作目录：`${PF_CI4_WORKTREE:?}`
- 输入：C1–C2 修复后的工作树、`package.json`（只读）、`.github/workflows/ci.yml`（只读）
- 精确命令或发现方法：按 OP-008 先 `ps -axo pid,ppid,stat,command | grep -E 'node --test|npm run (check|test)' | grep -v grep` 确认零并发，依次执行 `npm run typecheck`、`/usr/bin/time -p npm run test:coverage`（留存 pre/mid/post `ps` 采样）、`npm run docs:check`、`npm run build` 并核对 `dist/build-info.json` 与 `git status --porcelain`
- 预期退出码：4 条命令均为 `0`
- 关键输出：`test:coverage` 总测试数 `>= 2875`、0 fail、0 cancelled、0 skipped，`all files` 覆盖率 `>=88 / >=68 / >=94`；`docs:check` 与 `build` 通过且工作树无未跟踪污染
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04/C3-workflow-equivalent-and-coverage.md`
- 失败时如何记/停：若有并发进程先停止等待独占窗口；若独占仍失败或覆盖率低于 `88/68/94`，留存原件立即停报 lead，严禁降阈值

- 判据：C4
- 执行角色：`builder`（可写，按 OP-008 独占运行全量门禁）
- 工具：`npm`、`/usr/bin/time`、`ps`
- 工作目录：`${PF_CI4_WORKTREE:?}`
- 输入：C1–C3 已通过的干净工作树
- 精确命令或发现方法：按 OP-008 执行 pre / mid（周期采样）/ post `ps` 采样确认零外部并发测试进程，独占运行 `/usr/bin/time -p npm run check`
- 预期退出码：`0`
- 关键输出：`npm run typecheck` 与 `node --test tests/*.test.ts` 全通（`>= 2875` pass、0 fail、0 cancelled、0 skipped），完整全量日志与采样日志落仓
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04/C4-exclusive-full-check.md`
- 失败时如何记/停：先核对 mid 采样是否存在外部并发；若独占仍非 0，保留完整日志立即停报 lead，不得以重试碰绿掩盖

- 判据：C5
- 执行角色：`builder`（可写，仅本地交付提交，不碰 main/gate/push）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_CI4_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_CI4_S_OID:?}` 与十节回执 `docs/engineering/tasks/交付-PF-CI-REPAIR-04.md`
- 精确命令或发现方法：`git diff --check "${PF_CI4_S_OID:?}"`、`git -c core.quotePath=false diff --name-status --no-renames "${PF_CI4_S_OID:?}"`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --book=docs/engineering/tasks/任务书-PF-CI-REPAIR-04.md --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-04.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CI-REPAIR-04.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-04.md --base="${PF_CI4_S_OID:?}" --json`；全 exit 0 后在独立交付分支本地提交 `D_CI4`
- 预期退出码：全部为 `0`
- 关键输出：diff 严格仅含 6 类允许路径，`ok: true`、`errors: []`，回执含完整十节并如实声明未验项（真实 GitHub Actions `macos-latest` 与在线 `deps:check`），交付状态仅标 `READY_FOR_REVIEW`
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04/C5-scope-and-delivery.md`
- 失败时如何记/停：任一越界文件或机械自检失败须先修正或停报 lead，严禁提交越权修改

## 6. Document impact

- 本任务 `doc_impact.update` 为空，仅声明 `doc_impact.note`：本次仅修复 `tests/progress.test.ts` 及 3 份未锁哈希同源全树 `.git/**` 快照测试的临时 git 自动维护竞态，不改动任何产品源码、workflow 配置、覆盖率阈值或既有产品文档（仅交回执与证据）。

## 7. Experience

### Search record

- 2026-12-25 在仓库根只读执行三源 `lesson suggest --include-kit`（`--role=builder --path=tests/progress.test.ts --tag=测试`、`--role=auditor --path=docs/engineering/tasks --tag=证据`，均 exit 0）：
  - operator ledger：`state = ok`（`/Users/zhuzhaoqi/.project-flow/experience/ledger.md`，12 条）；
  - project ledger：命中 `L-001`；
  - starter-kit 通用经验库：`state = unavailable`（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，**未检索**，不称为无匹配）。

### Injected candidates

1. **`OP-008`**：全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码（用于 C3 `npm run test:coverage` 与 C4 `npm run check`）。

### Rejected candidates

- `L-001`：跨入口复用判定经验；本任务不涉及业务入口判定分叉。
- `OP-003`：linked worktree git hooks 安装路径经验；本任务不改动 git hooks 安装逻辑。
- `OP-006`：文档影响 update 交叉核对经验；本任务不改动产品文档。
- `OP-009`：封存临时锁删除顺序经验；本任务不改产品封存源码。
- `OP-012`：预算 reserve/begin 生命周期经验；本任务不改预算闸实现。

### 经验交付义务

- 回执 `## 经验系统交付检查` 逐条写明 `OP-008` 的采用/未采用原因及是否新增经验；
- `## 本次发现` 无新增时写“无新增”；有新增时严格使用六字段逐行 `- 字段: 值` 格式（触发信号 / 一句话结论 / 证据 / 适用范围 / 失效条件 / 复核日期）；若提炼为跨项目通用经验，另写脱敏提案至 `docs/engineering/experience/GEN-PF-CI-REPAIR-04.md`，严禁修改 `docs/kit`。

## 8. 交付回执、自决与未验证义务

- 回执路径：`docs/engineering/tasks/交付-PF-CI-REPAIR-04.md`，必须包含全部 10 节：`一句话结果`、`变更文件`、`逐条判据结论`、`验证证据`、`未验证`、`自决记录`、`需要人工复核`、`需要决定`、`经验系统交付检查`、`本次发现`。
- `## 自决记录` 一行一项（决定 / 理由 / 影响），无则写“无”；`## 需要人工复核` 写明待人工复核点，无则写“无”。
- `## 未验证` 必须诚实写明：真实 GitHub Actions `macos-latest` workflow 跑通与在线 `npm run deps:check` 未在离线 builder 侧执行，须由 lead 合入并 `flow push` 后使用 `gh run view` 验证真实 `conclusion: success`。
- 交付状态仅写 **`READY_FOR_REVIEW`**（或阻断时写 `BLOCKED`），严禁自称 `ACCEPTED`。
