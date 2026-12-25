---
title: "任务书 · PF-CI-REPAIR-04-AUD · 独立只读审计（第三次最小 CI 修复交付验收）"
doc_type: task_book
status: draft
plan_version: 1
task_id: PF-CI-REPAIR-04-AUD
role: auditor
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CI-REPAIR-04-AUD/v1
  content_sha256: 039a1e9ecc592d7199089d229fff6c402b90bfec7d1662c0c2a339f4cb4da771
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# 任务书 · `PF-CI-REPAIR-04-AUD` · 独立只读审计（第三次最小 CI 修复交付验收）

> **角色与独立性声明**：本任务角色为独立只读 **`auditor`**（`read_only: true`），须由独立于 `builder`、planner（`agy neon xhigh`）与 `lead` 的只读审查槽位执行。本任务包/书与实现任务 `PF-CI-REPAIR-04` 同批交付、同批审签冻结入 `S_CI4`。**所有被审对象 OID 与工作树路径均由 lead 派审前显式绑定，严禁起草或审计阶段编造 SHA**。审计员只能写本审计回执与本审计证据目录，严禁改写任何源码、测试、配置、文档、builder 证据或执行 `commit`/`merge`/`gate`/`push`。

## 1. 被审对象与 Lead 派审绑定占位（缺一即 `BLOCKED`）

- **被审任务**：`PF-CI-REPAIR-04`（`plan_version: 1`，修复 run `51705302947` 唯一失败 `tests/progress.test.ts:922` 并同步收口 3 份未锁 custody 哈希同源 `.git/**` 快照测试）
- **起草时主仓基线**：`branch = main`，`head = d6f04d7140a5e5d5f9723dd80ba3b049fc2f301c`，`tree = ee58fb21625cb4b7d2cb440a5da32b6fbf0d1cb2`
- **派审前必须由 lead 显式绑定的 5 项变量**：
  1. `${PF_CI4_D_OID:?}`：builder 交付提交 `D_CI4` 完整 40 位 OID
  2. `${PF_CI4_D_TREE:?}`：`D_CI4^{tree}` 完整 40 位 tree OID
  3. `${PF_CI4_S_OID:?}`：冻结 setup 基线 `S_CI4` 完整 40 位 OID
  4. `${PF_CI4_WORKTREE:?}`：干净只读 `D_CI4` 工作树绝对路径
  5. `${PF_CI4_AUD_SETUP_OID:?}`：主仓用于本审计自身 `check-return` 的基线 OID

## 2. 允许写集与严格只读边界

### 2.1 `allowed_paths`（仅此 2 项）

1. `docs/engineering/tasks/交付-PF-CI-REPAIR-04-AUD.md`
2. `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/**`

### 2.2 严格禁止项

- 严禁修改 `src/**`、`tests/**`、`.github/**`、`package.json`、`package-lock.json`、`docs/RUNBOOK.md`、`docs/engineering/plans/**`、builder 回执与 builder 证据；
- 严禁在 `${PF_CI4_WORKTREE:?}` 内直接运行会写入 `dist/` 的 `npm run build`（必须在系统 tmpdir 经 `git archive` 导出的隔离副本内执行 build，保证 `D_CI4` 工作树自始至终 100% clean）；
- 严禁联网跑 `npm run deps:check` 或触发真实 GitHub Actions；严禁执行 `git commit`、`merge`、`gate` 或 `push`；不得抄袭 builder 自报数字，所有结论必须基于审计员独立复跑的原始输出。

## 3. 审计判据（C1–C6）与逐条执行路线

| 判据 | 审计核验目标 | 证据路径 |
|---|---|---|
| C1 | 五项派审绑定、`S_CI4 → D_CI4` 血缘、`D_CI4` clean 与受保护文件零改动 | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C1-binding-and-boundary.md` |
| C2 | 逐行审查 4 份测试 diff、确认全部 `snapshotTree`/`snapshotDir`/`.lock` 断言零弱化，独立在 tmpdir 复现 4 测试先红（exit 1）→ 干净 `D_CI4` 转绿（exit 0，`progress.test.ts` 连续 5 轮） | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C2-diff-and-red-green-audit.md` |
| C3 | 核查 `package.json`（`88/68/94` 零下降）与 `ci.yml` 未改，独立 OP-008 独占复跑 `npm run test:coverage` 真实 exit 0（`>= 2875`、0 fail、达标 `>=88/>=68/>=94`） | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C3-coverage-audit.md` |
| C4 | 独立复跑 `npm run typecheck`、`npm run docs:check` 与 tmpdir 隔离 `npm run build`，跑后确认 `D_CI4` 仍 clean | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C4-directed-and-build-check.md` |
| C5 | 干净 `D_CI4` 树 OP-008 独占复跑完整 `npm run check` 真实 exit 0（含 pre/mid/post `ps` 采样日志） | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C5-exclusive-full-check.md` |
| C6 | 极窄 6 类写集核对、双侧机械自检全 exit 0 与严格三选一结论（明示远端真实 CI 与未改残余边界 limitation） | `docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C6-scope-receipts-verdict.md` |

### 逐条执行路线

- 判据：C1
- 执行角色：`auditor`（严格只读）
- 工具：`git`
- 工作目录：`${PF_CI4_WORKTREE:?}`（只读核验）与主仓根（写审计证据）
- 输入：lead 绑定的 5 项变量
- 精确命令或发现方法：`git -C "${PF_CI4_WORKTREE:?}" rev-parse HEAD HEAD^{tree}`、`git -C "${PF_CI4_WORKTREE:?}" merge-base --is-ancestor "${PF_CI4_S_OID:?}" "${PF_CI4_D_OID:?}"`、`git -C "${PF_CI4_WORKTREE:?}" status --porcelain=v1 --untracked-files=all`、`git -C "${PF_CI4_WORKTREE:?}" diff --name-only "${PF_CI4_S_OID:?}" "${PF_CI4_D_OID:?}" -- src/ .github/ package.json package-lock.json docs/RUNBOOK.md docs/DESIGN.md docs/engineering/plans/ tests/e1-four-entry.test.ts tests/eval-matrix.test.ts tests/fixed-layout-custody.test.ts tests/fixed-layout-init.test.ts tests/archive-restore.test.ts dsh-pf-route-config/`
- 预期退出码：均 `0`，`status` 与受保护路径 `diff` 输出均为空
- 关键输出：HEAD === `PF_CI4_D_OID`、tree === `PF_CI4_D_TREE`、祖先链成立、受保护路径零变更、`D_CI4` 未合入 `main`
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C1-binding-and-boundary.md`
- 失败时如何记/停：缺绑定、OID/tree 不符、血缘断裂或工作树脏 → 立即判 `BLOCKED`；受保护路径非空 → 判 `CHANGES_REQUESTED`

- 判据：C2
- 执行角色：`auditor`（严格只读；先红复现仅在系统 tmpdir 进行）
- 工具：`git`、`node --test`、`mktemp`
- 工作目录：系统 tmpdir 导出树（复现首红）与 `${PF_CI4_WORKTREE:?}`（复跑转绿）
- 输入：`PF_CI4_S_OID`、`PF_CI4_D_OID`、builder 证据目录
- 精确命令或发现方法：`git -C "${PF_CI4_WORKTREE:?}" diff "${PF_CI4_S_OID:?}" "${PF_CI4_D_OID:?}" -- tests/progress.test.ts tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts` 逐行审读；在 `mktemp -d` 中 `git archive "${PF_CI4_S_OID:?}"` 导出基线并注入 `D_CI4` 新增的 4 份回归断言（保留旧 git 初始化/提交代码），链接 `node_modules` 后逐一实跑 4 份测试确认均 exit 1（首红）；随后在 `${PF_CI4_WORKTREE:?}` 实跑 `for i in 1 2 3 4 5; do node --test tests/progress.test.ts || exit 1; done` 与 `node --test tests/delivery-check.test.ts tests/exec-contract-cli.test.ts tests/task-preflight.test.ts` 确认全 exit 0（转绿）
- 预期退出码：tmpdir 首红复现 4 份均为 `1`；`D_CI4` 转绿（含 `progress.test.ts` 5 轮连跑）均为 `0`
- 关键输出：全部 4 份测试 `snapshotTree`/`snapshotDir` 及 `delivery-check.test.ts:911` `.lock` 断言零弱化；4 份测试先红后绿真实可复现且 builder 原件已落仓
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C2-diff-and-red-green-audit.md`
- 失败时如何记/停：若发现任何快照过滤、断言弱化或无法复现先红/转绿 → 记录实测输出判 `CHANGES_REQUESTED`

- 判据：C3
- 执行角色：`auditor`（严格只读，按 OP-008 独占运行全量门禁）
- 工具：`npm`、`/usr/bin/time`、`ps`、`git`
- 工作目录：`${PF_CI4_WORKTREE:?}`
- 输入：干净 `D_CI4` 工作树
- 精确命令或发现方法：按 OP-008 执行 pre / mid / post `ps` 采样确认零外部并发，在 `${PF_CI4_WORKTREE:?}` 独占运行 `/usr/bin/time -p npm run test:coverage`
- 预期退出码：`0`
- 关键输出：`tests >= 2875`、`fail 0`、`cancelled 0`、`skipped 0`；`all files` 覆盖率真实满足 `line >= 88`、`branch >= 68`、`funcs >= 94`，且 `package.json` 与 `.github/workflows/ci.yml` 原样未改
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C3-coverage-audit.md`
- 失败时如何记/停：若独占运行出现非 0、任何 fail 或覆盖率不达标 → 保留完整日志判 `CHANGES_REQUESTED`

- 判据：C4
- 执行角色：`auditor`（严格只读；build 仅在 tmpdir 隔离副本执行）
- 工具：`npm`、`git`、`mktemp`
- 工作目录：`${PF_CI4_WORKTREE:?}`（typecheck/docs:check）与系统 tmpdir 导出树（build）
- 输入：干净 `D_CI4` 工作树
- 精确命令或发现方法：`npm --prefix "${PF_CI4_WORKTREE:?}" run typecheck`、`npm --prefix "${PF_CI4_WORKTREE:?}" run docs:check`；在 `mktemp -d` 中 `git -C "${PF_CI4_WORKTREE:?}" archive "${PF_CI4_D_OID:?}" | tar -x -C "$TMPB"` 并符号链接 `node_modules` 后在 `$TMPB` 运行 `npm run build` 并检查 `dist/build-info.json`；跑后核对 `git -C "${PF_CI4_WORKTREE:?}" status --porcelain=v1 --untracked-files=all` 为空
- 预期退出码：均 `0`
- 关键输出：`typecheck`、`docs:check` 与隔离 `build` 全 exit 0，`dist/build-info.json` 合法生成，`D_CI4` 工作树 100% clean
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C4-directed-and-build-check.md`
- 失败时如何记/停：任一步非 0 留证判 `CHANGES_REQUESTED`

- 判据：C5
- 执行角色：`auditor`（严格只读，按 OP-008 独占运行全量门禁）
- 工具：`npm`、`/usr/bin/time`、`ps`、`git`
- 工作目录：`${PF_CI4_WORKTREE:?}`
- 输入：干净 `D_CI4` 工作树
- 精确命令或发现方法：按 OP-008 执行 pre / mid（周期采样）/ post `ps` 采样确认零外部并发，于 `${PF_CI4_WORKTREE:?}` 独占运行 `/usr/bin/time -p npm run check`，跑后复查 `git status --porcelain=v1 --untracked-files=all` 为空
- 预期退出码：`0`
- 关键输出：`npm run check` 真实 exit 0，`tests >= 2875`、`fail 0`、`cancelled 0`、`skipped 0`，完整全量日志与采样日志落仓
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C5-exclusive-full-check.md`
- 失败时如何记/停：先核实是否存在外部并发；若独占仍非 0，留存完整输出判 `CHANGES_REQUESTED`

- 判据：C6
- 执行角色：`auditor`（严格只读 + 仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_CI4_WORKTREE:?}`（复核 builder）与主仓根（自检本审计回执）
- 输入：`${PF_CI4_S_OID:?}`、`${PF_CI4_D_OID:?}`、`${PF_CI4_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_CI4_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_CI4_S_OID:?}" "${PF_CI4_D_OID:?}"`、`git -C "${PF_CI4_WORKTREE:?}" diff --check "${PF_CI4_S_OID:?}" "${PF_CI4_D_OID:?}"`；在 `${PF_CI4_WORKTREE:?}` 复跑 builder 的 `task validate`、`task preflight`、`receipt check`、`delivery check --base="${PF_CI4_S_OID:?}"`；在主仓对本审计回执运行 `task validate`、`receipt check`、`check-return --base="${PF_CI4_AUD_SETUP_OID:?}"`
- 预期退出码：全部为 `0`
- 关键输出：写集严格仅含 6 类允许路径，双侧机械自检全 exit 0（0 error），给出明确三选一结论与真实 CI limitation
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-04-AUD/C6-scope-receipts-verdict.md`
- 失败时如何记/停：越界写入、伪造证据或机械自检失败 → 判 `CHANGES_REQUESTED`

## 4. 三选一审计结论规则

- **`ACCEPTED_WITH_LIMITATION`**：C1–C6 全部 met（无 P0/P1 阻断），且在回执 limitation 中明确写出：① 真实 GitHub Actions `macos-latest` workflow 全步绿灯（含在线 `npm run deps:check`）未在离线审计阶段执行，须由 lead 合入并 `flow push` 后使用 `gh run view` 实证 `conclusion: success`（未绿前不得收口）；② `tests/fixed-layout-init.test.ts` 与 `src/core/archive-restore.ts` 因 custody 锁哈希与 `src/**` 禁改边界本轮未触及。
- **`CHANGES_REQUESTED`**：出现任一阻断缺陷（测试或全量 check 失败、覆盖率不达标、任一 `snapshotTree`/`snapshotDir`/`.lock` 被过滤或弱化、`src/**` 或 custody 测试被改动、越界写集、缺少先红后绿证据、机械自检失败）。
- **`BLOCKED`**：缺 lead 绑定变量、OID/tree 不符、血缘断裂、工作树非 clean 或独占窗口不可用导致无法独立完成核验。

## 5. Document impact

- 本任务 `doc_impact.update` 为空，仅声明 `doc_impact.note`：独立只读 CI 修复审计任务，仅输出本审计回执与审计证据目录，不修改任何源码、测试、配置或既有文档。

## 6. Experience

### Search record

- 2026-12-25 在仓库根只读执行三源 `lesson suggest --include-kit`（`--role=auditor --path=docs/engineering/tasks --tag=证据`、`--role=builder --path=tests/progress.test.ts --tag=测试`，均 exit 0）：
  - operator ledger：`state = ok`（`/Users/zhuzhaoqi/.project-flow/experience/ledger.md`，12 条）；
  - project ledger：命中 `L-001`；
  - starter-kit 通用经验库：`state = unavailable`（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，**未检索**，不称为无匹配）。

### Injected candidates

1. **`OP-008`**：全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码（用于 C3 `npm run test:coverage` 与 C5 `npm run check`）。

### Rejected candidates

- `L-001`：跨入口复用判定经验；本审计聚焦 4 份测试夹具的 git 自动维护禁用，不涉及业务入口判定分叉。
- `OP-003`：linked worktree git hooks 安装路径经验；本审计严格只读且不涉及 hooks。
- `OP-006`：文档影响 update 交叉核对经验；本任务对均仅声明 `doc_impact.note` 且不改动产品文档。
- `OP-009`：封存临时锁删除顺序经验；本审计严格只读且被审交付不改封存源码。
- `OP-012`：预算 reserve/begin 生命周期经验；本审计不涉及预算闸改动。

### 经验交付义务

- 审计回执 `## 经验系统交付检查` 逐条写明 `OP-008` 的采用/未采用原因及是否新增经验；`## 本次发现` 无新增写“无新增”，有新增须用六字段 `- 字段: 值` 格式；严禁修改 `docs/kit`。

## 7. 审计回执格式要求

- 回执路径：`docs/engineering/tasks/交付-PF-CI-REPAIR-04-AUD.md`，必须包含 `output_schema.sections` 全部 14 节：`Review conclusion`、`一句话结果`、`逐条判据结论`、`变更文件`、`验证证据`、`Findings`、`派单预算`、`未验证`、`自决记录`、`需要人工复核`、`经验系统交付检查`、`本次发现`、`需要决定`、`独立性记录`。
- 只读执行器（如带 `-o` 输出）须将完整审计回执作为最终输出落盘；回执须如实记录模型、角色独立性、未验证项与 limitation，不得代 lead 裁决或执行 merge/gate/push。
