---
title: "任务书 · PF-CI-REPAIR-03 · 第二次最小 CI 修复（git maintenance.lock 竞态与 eval-matrix 测试夹具本机路径硬编码）"
doc_type: task_book
status: draft
plan_version: 1
task_id: PF-CI-REPAIR-03
role: builder
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CI-REPAIR-03/v1
  content_sha256: dc942e96a7ff37be6bd7e3f1f8b085a70dd3927e76af3a18aa8a6f89028583ff
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# 任务书 · `PF-CI-REPAIR-03` · 第二次最小 CI 修复（git `maintenance.lock` 竞态与 `eval-matrix` 测试夹具本机路径硬编码）

> **角色与边界声明**：本任务角色为可写 **`builder`**（`read_only: false`），由 planner（`agy neon xhigh`，遵循 2026-12-23 waiver）起草，**尚未经 lead 审签**。本任务包/书与独立只读审计 `PF-CI-REPAIR-03-AUD` 同批审签冻结入 `S_CI3`。施工前必须核对 lead 绑定的 `${PF_CI3_S_OID:?}` 与独立干净 linked worktree `${PF_CI3_WORKTREE:?}`（严禁编造 SHA）。本轮不修改任何 `src/**`、`.github/workflows/ci.yml`、`package.json` 或 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**`，交付状态仅限 `READY_FOR_REVIEW`，严禁合并 `main`、运行 `gate` 或 `push`。

## 1. 任务元信息与基线事实

- **任务 ID**：`PF-CI-REPAIR-03`（`plan_version: 1`）
- **任务角色**：`builder`（`read_only: false`）
- **起草时主仓基线**：`branch = main`，`head = 85b815bccdcee645f7d8033eb021b1839059ce2c`，`tree = b99028e2134dd0eac370488ce83d24232b60b431`
- **远端 CI 失败来源**：GitHub Actions run `51689702125`（`macos-latest`，`npm run test:coverage` 2872 tests / 2863 pass / 9 fail / 0 skipped；覆盖率 `91.33% / 76.85% / 96.05%` 已满足 `88 / 68 / 94` 阈值）
- **实际施工基线绑定（由 lead 派工时显式绑定，不得编造）**：
  - `${PF_CI3_S_OID:?}`：lead 在 `main` 之上提交本任务对与 `CI-REPAIR-03-SCOPE.md` 形成的冻结 setup 提交 `S_CI3`
  - `${PF_CI3_WORKTREE:?}`：从 `S_CI3` 检出的独立干净 linked worktree（路径须与 `/Applications/My_everything/dsh/project-flow` 不同，便于直接复现 `eval-matrix.test.ts` 的工作树可移植性首红）
- **设计参考（只读）**：`docs/engineering/plans/next-phase-20261224/CI-REPAIR-03-SCOPE.md`

## 2. 目标与用户可感知结果

1. **消除 GitHub Actions `macos-latest` 剩余全部 9 项失败**：
   - `tests/e1-four-entry.test.ts`（1 条失败）：`initGit(dir)` 与 `writeSealedFixture` 在 `git init -q` 后写入本地配置并传 `-c` 参数禁用 `maintenance.auto`、`maintenance.autoDetach` 与 `gc.auto`，彻底杜绝 `git commit` 派生后台 `git maintenance run --auto` 造成 `repo/.git/objects/maintenance.lock` 瞬态出现/消失的竞态；**严格保持 `treeSnapshot(root)` 全目录（含 `.git/**`）零豁免**。
   - `tests/eval-matrix.test.ts`（8 条失败）：`buildSharedFixture()` 在为 4 份历史评估题临时副本计算 `canonicalAuthoringTaskBookDigest` 之前，把临时副本的 `task.repo = { ...task.repo, path: REPO_ROOT }`（保留原 `branch`/`head`/`tree` 不变），使测试在 GitHub runner（`/Users/runner/work/project-flow/project-flow`）或任意 linked worktree 下都能通过 `run-evidence begin` 的 `realpathSync(task.repo.path)` 与 `WORKSPACE_NOT_INDEPENDENT` 校验，同时零改动历史冻结包 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**` 与产品源码 `src/commands/run-evidence.ts`。
2. **本地可复现先红后绿与全量门禁达标**：
   - 在独立 worktree `${PF_CI3_WORKTREE:?}` 上两项修复均能离线稳定复现“旧实现真红（exit 1）→ 修复后真绿（exit 0）”，且新增负例证明 `treeSnapshot` 对 `.git/**` 与 `run-evidence begin` 对不存在 `task.repo.path` 的防护均零弱化；
   - 按 OP-008 独占跑通 `npm run test:coverage`（总测试数 `>= 2872`、0 fail、覆盖率 `>=88 / >=68 / >=94`）与完整 `npm run check`（exit 0）。

## 3. 允许写集与禁止项（极窄 4 类）

### 3.1 `allowed_paths`（仅此 4 项）

1. `tests/e1-four-entry.test.ts`
2. `tests/eval-matrix.test.ts`
3. `docs/engineering/evidence/PF-CI-REPAIR-03/**`
4. `docs/engineering/tasks/交付-PF-CI-REPAIR-03.md`

### 3.2 `forbidden_paths` 与硬停止点

- 严禁修改：`src/**`（含 `src/commands/run-evidence.ts`、`src/tools/eval-matrix.ts`）、`.github/**`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`docs/DESIGN.md`、`docs/engineering/plans/**`（特别包含 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**` 冻结评估题与 lock/config）、`tests/fixed-layout-custody.test.ts` 及除上述 2 份外的任何既有测试、任务、审计或证据。
- **硬停止点**：
  1. 缺 lead 绑定 `${PF_CI3_S_OID:?}` / `${PF_CI3_WORKTREE:?}`、基线不匹配或工作树非 clean → 立即停报 `BLOCKED`；
  2. 如发现除这 4 类 `allowed_paths` 外还必须修改任何其它文件（任何源码、冻结包、workflow、其它测试）→ 立即停报 lead，严禁自行扩权；
  3. 若 `npm run test:coverage` 低于 `88 / 68 / 94` 或出现未预期失败 → 立即停报 lead，严禁降阈值、删测试或跳测试。

## 4. 技术实施规范（防偏离）

### 4.1 `tests/e1-four-entry.test.ts`

1. 在 `initGit(dir)`（第 82–87 行）与 `writeSealedFixture`（第 281–283 行）的临时 git 仓库初始化流程中：
   - `git init -q` 之后、`git commit` 之前执行：
     - `git config --local maintenance.auto false`
     - `git config --local maintenance.autoDetach false`
     - `git config --local gc.auto 0`
   - `git commit` 显式携带 `-c maintenance.auto=false -c maintenance.autoDetach=false -c gc.auto=0`（与现有 `-c user.name=Test -c user.email=test@example.invalid` 并列）。
   - 可在 `tests/e1-four-entry.test.ts` 内部抽取极小的局部 helper 供 `initGit` 与 `writeSealedFixture` 共用，避免重复与遗漏。
2. **严禁改动 `treeSnapshot(root)`（第 58–79 行）**：不得跳过 `.git` 目录，不得过滤 `maintenance.lock` 或任何文件名。
3. 新增定向回归用例，覆盖：
   - `initGit(repo)` 完成后本地配置 `maintenance.auto === 'false'`、`maintenance.autoDetach === 'false'`、`gc.auto === '0'`，且 `repo/.git/objects/maintenance.lock` 与 `repo/.git/gc.pid` 均不存在；
   - `treeSnapshot(dir)` 在 `repo/.git/` 下写入任意探针文件后会立即产出差异（证明全树校验未弱化）。

### 4.2 `tests/eval-matrix.test.ts`

1. 仅修改 `buildSharedFixture()`（第 167–180 行）：读取 4 份历史评估题 `PF-TOKEN-02-EVAL-01-T{1..4}.task.json` 后，在计算 `canonicalAuthoringTaskBookDigest` 之前，对内存中的临时对象执行：
   ```ts
   task.repo = { ...task.repo, path: REPO_ROOT };
   ```
   保留原 `task.repo.branch`、`task.repo.head`、`task.repo.tree` 完全不变，随后照常重算 `canonicalAuthoringTaskBookDigest` 并写入 `tempRoot('pf-matrix-shared-')/tasks/`。
2. 严禁修改 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**` 下任何文件，严禁修改 `src/commands/run-evidence.ts`。
3. 新增定向回归用例/断言，覆盖：
   - **正向可移植性**：`shared.tasks` 全部 4 份临时任务 JSON 的 `parsed.repo.path === REPO_ROOT`，且 `canonicalAuthoringTaskBookDigest` 与任务 JSON / 任务书 frontmatter 声明三方一致；
   - **负向 fail-closed**：基于 1 份临时任务构造 `repo.path` 指向不存在的外部主机目录（如 `join(root, 'nonexistent-foreign-host', 'project-flow')`），重签其 canonical 摘要并同步 `config.tasks[0].taskSha256` 使之通过 preflight 进入 `run-evidence begin`，执行 `prepareEvalMatrix` + `runEvalMatrix` 断言 `result.globalStop?.reason === 'evidence_integrity_failure'`、`result.globalStop?.detail` 匹配 `/task\.repo\.path does not resolve/`，且 `readMarkers(markerDir).length === 0`（零 executor 启动）。

## 5. 验收判据（C1–C5）与每条判据执行路线

| 判据 | 验收内容 | 证据路径 |
|---|---|---|
| C1 | `tests/e1-four-entry.test.ts` 关闭本地 git 自动维护且严禁弱化 `treeSnapshot`，先红（exit 1）→ 后绿（exit 0）+ 连续 5 轮 0 抖动 | `docs/engineering/evidence/PF-CI-REPAIR-03/C1-e1-git-maintenance-red-green.md` |
| C2 | `tests/eval-matrix.test.ts` 临时副本重写 `task.repo.path = REPO_ROOT`，新增正向可移植与不存在 `repo.path` fail-closed 负例，先红（exit 1）→ 后绿（exit 0） | `docs/engineering/evidence/PF-CI-REPAIR-03/C2-eval-matrix-portability-red-green.md` |
| C3 | 离线 workflow 等价命令（`typecheck`、OP-008 独占 `npm run test:coverage` 真实 exit 0 且 `>= 2872` / `>=88/>=68/>=94`、`docs:check`、`build` 且工作树 clean） | `docs/engineering/evidence/PF-CI-REPAIR-03/C3-workflow-equivalent-and-coverage.md` |
| C4 | 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0（含 pre/mid/post `ps` 采样日志） | `docs/engineering/evidence/PF-CI-REPAIR-03/C4-exclusive-full-check.md` |
| C5 | 极窄 4 类写集核对、`git diff --check`、4 项机械自检全 exit 0、十节回执如实列未验并仅标 `READY_FOR_REVIEW`、本地提交 `D_CI3` | `docs/engineering/evidence/PF-CI-REPAIR-03/C5-scope-and-delivery.md` |

### 逐条执行路线

- 判据：C1
- 执行角色：`builder`（可写，仅限 4 类 `allowed_paths`）
- 工具：`node --test`、`git`
- 工作目录：`${PF_CI3_WORKTREE:?}`
- 输入：`tests/e1-four-entry.test.ts`、冻结基线 `${PF_CI3_S_OID:?}`
- 精确命令或发现方法：先在未修 `initGit`/`writeSealedFixture` 前新增定向回归断言运行 `node --test tests/e1-four-entry.test.ts` 保存首红日志；完成最小修复后再运行 `node --test tests/e1-four-entry.test.ts` 及 `for i in 1 2 3 4 5; do node --test tests/e1-four-entry.test.ts || exit 1; done`
- 预期退出码：修复前 `1`（先红）；修复后单次与 5 轮连跑均为 `0`（后绿）
- 关键输出：首红报错定位未设置的 `maintenance.auto` 本地配置；转绿 0 fail，5 轮全 pass，`treeSnapshot` 代码零弱化
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-03/C1-e1-git-maintenance-red-green.md`
- 失败时如何记/停：记录完整命令、cwd、exit code 与 stdout/stderr 停报 lead，严禁通过过滤 `.git` 或 `maintenance.lock` 绕过

- 判据：C2
- 执行角色：`builder`（可写，仅限 4 类 `allowed_paths`）
- 工具：`node --test`、`git`
- 工作目录：`${PF_CI3_WORKTREE:?}`（须与 `/Applications/My_everything/dsh/project-flow` 路径不同）
- 输入：`tests/eval-matrix.test.ts`、`docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/`（只读）
- 精确命令或发现方法：先在未改 `buildSharedFixture()` 前新增 `repo.path === REPO_ROOT` 正向断言与不存在外部 `repo.path` 负例，运行 `node --test tests/eval-matrix.test.ts` 保存首红日志；随后仅补 `task.repo = { ...task.repo, path: REPO_ROOT }` 并重跑 `node --test tests/eval-matrix.test.ts`
- 预期退出码：修复前 `1`（先红）；修复后 `0`（后绿）
- 关键输出：首红实证临时任务 `repo.path` 仍指向 `/Applications/My_everything/dsh/project-flow` 不等于 `${PF_CI3_WORKTREE}`；转绿后全部既有 12 条与新增正负回归均 pass（0 fail）
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-03/C2-eval-matrix-portability-red-green.md`
- 失败时如何记/停：记录完整输出与停点报 lead，严禁修改 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/**` 或 `src/commands/run-evidence.ts`

- 判据：C3
- 执行角色：`builder`（可写，按 OP-008 独占运行全量门禁）
- 工具：`npm`、`/usr/bin/time`、`ps`、`git`
- 工作目录：`${PF_CI3_WORKTREE:?}`
- 输入：C1–C2 修复后的工作树、`package.json`（只读）、`.github/workflows/ci.yml`（只读）
- 精确命令或发现方法：按 OP-008 先 `ps -axo pid,ppid,stat,command | grep -E 'node --test|npm run (check|test)' | grep -v grep` 确认零并发，依次执行 `npm run typecheck`、`/usr/bin/time -p npm run test:coverage`（保留 pre/mid/post `ps` 采样）、`npm run docs:check`、`npm run build` 并核对 `dist/build-info.json` 与 `git status --porcelain`
- 预期退出码：4 条命令均为 `0`
- 关键输出：`test:coverage` 总测试数 `>= 2872`、0 fail、0 cancelled、0 skipped，`all files` 覆盖率 `>=88 / >=68 / >=94`；`docs:check` 与 `build` 通过且工作树无未跟踪污染
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-03/C3-workflow-equivalent-and-coverage.md`
- 失败时如何记/停：若有并发进程先停止等待独占窗口；若独占仍失败或覆盖率低于 `88/68/94`，留存原件立即停报 lead，严禁降阈值

- 判据：C4
- 执行角色：`builder`（可写，按 OP-008 独占运行全量门禁）
- 工具：`npm`、`/usr/bin/time`、`ps`
- 工作目录：`${PF_CI3_WORKTREE:?}`
- 输入：C1–C3 已通过的干净工作树
- 精确命令或发现方法：按 OP-008 执行 pre / mid（周期采样）/ post `ps` 采样确认零外部并发测试进程，独占运行 `/usr/bin/time -p npm run check`
- 预期退出码：`0`
- 关键输出：`npm run typecheck` 与 `node --test tests/*.test.ts` 全部通过（`>= 2872` pass、0 fail、0 cancelled、0 skipped），完整原始日志与 pre/mid/post 采样落仓
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-03/C4-exclusive-full-check.md`
- 失败时如何记/停：先核对 mid 采样是否存在外部并发；若独占仍非 0，保留完整日志立即停报 lead，不得以“重试碰绿”掩盖

- 判据：C5
- 执行角色：`builder`（可写，仅本地交付提交，不碰 main/gate/push）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_CI3_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_CI3_S_OID:?}` 与十节回执 `docs/engineering/tasks/交付-PF-CI-REPAIR-03.md`
- 精确命令或发现方法：`git diff --check "${PF_CI3_S_OID:?}"`、`git -c core.quotePath=false diff --name-status --no-renames "${PF_CI3_S_OID:?}"`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CI-REPAIR-03.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CI-REPAIR-03.task.json --book=docs/engineering/tasks/任务书-PF-CI-REPAIR-03.md --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CI-REPAIR-03.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-03.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CI-REPAIR-03.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-03.md --base="${PF_CI3_S_OID:?}" --json`；全部 exit 0 后在独立交付分支本地提交 `D_CI3`
- 预期退出码：全部为 `0`
- 关键输出：diff 仅含 4 类允许路径，`ok: true`、`errors: []`，回执含完整十节并如实声明未验项（真实 GitHub Actions `macos-latest` 与在线 `deps:check`），交付状态仅标 `READY_FOR_REVIEW`
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-03/C5-scope-and-delivery.md`
- 失败时如何记/停：任一越界文件或机械自检失败须先修正或停报 lead，严禁提交越权修改

## 6. Document impact

- 本任务 `doc_impact.update` 为空，仅声明 `doc_impact.note`：本次仅修复 `tests/e1-four-entry.test.ts` 与 `tests/eval-matrix.test.ts` 两份测试夹具的 CI 可移植性与确定性，不改动任何 CLI 行为、workflow 配置、覆盖率阈值或既有产品文档（仅交回执与证据）。

## 7. Experience

### Search record

- 2026-12-25 在仓库根只读执行三源 `lesson suggest --include-kit`（`--role=builder --path=tests/eval-matrix.test.ts --tag=测试`、`--path=tests/e1-four-entry.test.ts`、`--tag=CI`，均 exit 0）：
  - operator ledger：`state = ok`（`/Users/zhuzhaoqi/.project-flow/experience/ledger.md`，12 条）；
  - project ledger：命中 `L-001`；
  - starter-kit 通用经验库：`state = unavailable`（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，**未检索**，不称为无匹配）。

### Injected candidates

1. **`OP-008`**：全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码（用于 C3 `npm run test:coverage` 与 C4 `npm run check`）。

### Rejected candidates

- `L-001`：跨入口复用判定经验；本任务不涉及多入口判定分叉。
- `OP-003`：linked worktree git hooks 安装路径经验；本任务不改动 git hooks。
- `OP-004`：托管块幂等合并经验；本任务不修改 `.github/workflows/ci.yml` 或配置块。
- `OP-009`：封存临时锁删除顺序经验；本任务不改产品封存源码。
- `OP-012`：预算 reserve/begin 生命周期经验；本任务不改预算闸实现。

### 经验交付义务

- 回执 `## 经验系统交付检查` 逐条写明 `OP-008` 的采用/未采用原因及是否新增经验；
- `## 本次发现` 无新增时写“无新增”；有新增时严格使用六字段逐行 `- 字段: 值` 格式（触发信号 / 一句话结论 / 证据 / 适用范围 / 失效条件 / 复核日期）；若提炼为跨项目通用经验，另写脱敏提案至 `docs/engineering/experience/GEN-PF-CI-REPAIR-03.md`，严禁修改 `docs/kit`。

## 8. 交付回执、自决与未验证义务

- 回执路径：`docs/engineering/tasks/交付-PF-CI-REPAIR-03.md`，必须包含全部 10 节：`一句话结果`、`变更文件`、`逐条判据结论`、`验证证据`、`未验证`、`自决记录`、`需要人工复核`、`需要决定`、`经验系统交付检查`、`本次发现`。
- `## 自决记录` 一行一项（决定 / 理由 / 影响），无则写“无”；`## 需要人工复核` 写明待人工复核点，无则写“无”。
- `## 未验证` 必须诚实写明：真实 GitHub Actions `macos-latest` workflow 跑通与在线 `npm run deps:check` 未在离线 builder 侧执行，须由 lead 合入并 `flow push` 后使用 `gh run view` 验证真实 `conclusion: success`。
- 交付状态仅写 **`READY_FOR_REVIEW`**（或阻断时写 `BLOCKED`），严禁自称 `ACCEPTED`。
