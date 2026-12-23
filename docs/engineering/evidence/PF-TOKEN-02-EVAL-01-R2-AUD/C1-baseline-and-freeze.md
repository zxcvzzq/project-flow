# C1 基线、被审对象与冻结/首调前顺序

审计角色：independent auditor / PF-TOKEN-02-EVAL-01-R2-AUD；只读被审对象，只写本 AUD 证据与回执。结论：**met**（历史时序仅能按落盘记录核，见末尾）。

## 基线与被审对象（本席命令）

- 审阅开始时主仓 `cwd=/Applications/My_everything/dsh/project-flow`，`git rev-parse HEAD` = `49b101d9159f9b33ca492337cb0db90924070f00`，分支 `main`，`git status --short` 空。`git show -s --format='%H %T %P %s' 49b101d...` = tree `770ea7e219f8bf61d28ed7932d8aeeb8238091bc`，parent `9e676323973c41ea10025dcb8c2ed3b05cb88b03`。相对 9e676 的 diff 仅新增 AUD 的 `task.json` 与 `任务书-...md` 两文件；9e676 的 tree 实查为 `8d771675dc7e1376c32c33c9478786f8b924e12e`。
- 被审 branch `pf-token-02-eval-01-r2-setup` 的 D=`b08bd629d3d9b3a9939b290d650830c03add0678`：`git show -s --format='%H %T %P %s' D` 得 tree `c493c0962991691eb85f51716de6558d106c966e`（`git rev-parse D^{tree}` 同）、唯一 parent `1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6`（`git rev-list --parents -n 1 D` 只有 D 与 S 两段）。D worktree `.worktrees/pf-token-02-eval-01-r2-setup` 的 `git rev-parse HEAD`=D；`git status --short --untracked-files=all` 空、`git diff --quiet` exit 0（tracked clean）。
- 本席未对 D/main 做 checkout/reset/stash/commit/push/gate/merge，未重跑 eval-matrix 或调用模型/网络；只在 main 的 AUD allowed 目录/回执写入。

## 授权与首调前顺序

- `LEAD-SIGN-2026-12-23.md` 明确 v1（commit `8ebeb139155cf61fb75d917f119dbd68721d570b`）因独立复核 REJECT 已撤回，本版 v2 为 `794d05dd63560706367af1722202cfaaafdb886e`（13:59:34 +08）重签；`LEAD-DECISION-2026-12-23-B4-R2-GO.md` v2 把 setup/lock 归 lead/setup、ops 只写 activation，并授权 `LEAD-P3-BUDGET-R2-2026-12-23` 的 720,000,000u 仅用于 B4 R2；旧池 142,467,864u 不动。`LEAD-DECISION-P3-BUDGET-R2-2026-12-23.md` 与上述决策的顺序链已在文件中。
- 实际提交先后：v1 签收 8eb（13:47）→ v2 重签 794d05（13:59）→ setup/freeze `1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6`（14:12）→ preflight 记录 `2026-12-23T06:14:49.627Z`、activation `2026-12-23T06:14:59.821Z`（本地 14:14:59）→ results.startedAt `2026-12-23T06:15:33.342Z` → 首条 request 记录 `T1-F--1` forwardedAt `2026-12-23T06:15:36.552Z`。因此 v2 重签与 R2 setup 均先于首调；旧 v1 签收不作为授权依据。
- activation 记录 `lock.sha256=cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1`、`ledger.existsAtActivation=false`、`admittedBeforeFirstRequest=0`、`settledBeforeFirstRequest=0`；preflight `checkCount=83`、`failureCount=0`、`allOk=true`、`ledgerAbsent=true`、worktree clean at `1aeedd...`，relay healthz HTTP200/ok=true。独立读取 R2 ledger 第 1 行确认唯一 init：`{"v":1,"seq":1,"type":"init","approvalRef":"LEAD-P3-BUDGET-R2-2026-12-23","unit":"u","totalCap":720000000,"perRequestCap":125000000}`。

## 冻结原字节与路径（本席重新计算）

以 D worktree 盘上文件计算 SHA-256/bytes，对照 lock 的所有记录：`r2Documents` 3/3、`authoring` 4/4（task/book/MANIFEST/grader）、`config` 1/1、`preregistration` 1/1、`preparedManifest` 1/1 全部一致；`frozenFiles` 32/32 一致（含 D worktree 的 31 个逐文件，另一个 `repo-models-json` 按 lock 指向主仓 `models.json`，亦一致）。lock 自身 bytes=62077、SHA-256=`cd5a2771bc10e366dd493a30429480504a08ec446859131b8229766a1f0840b1`；activation 的 lock 引用与之相同。关键值：

| 对象 | bytes | SHA-256 |
|---|---:|---|
| R2 task.json | 42550 | `bc29e858d777f075b5a01d049dfd056449de29d760a8951de5f19a88a5acb8eb` |
| R2 任务书 | 50907 | `bbd232649babc4fe1a319b515e69f035579e66a0cbffc69b96b148dbe210fa10` |
| 预登记 | 16737 | `82db9f6f6d49dcf676210d88a812e6ac3975064dbfa1c09f53074899c72fba82` |
| frozen config.json | 13435 | `248c0b6d5eb25b93174092783535e5779313303d85aa7d5700cfde676ca5951f` |
| prepared-manifest.json | 19584 | `e5687d89e210ab04f244663ad8ea083dde7af9dae68a0d0ac79d50095c5194ec` |
| 隐藏 grader | 7210 | `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f` |

lock 的 `evalRoot=/private/tmp/pf-token-02-eval-01-r2`、`evalSourceBase=b2a25d567ec485b719eb5f4426d7b8f4795c12d2`；`config.proxy` 与 lock.budget/ proxy：approvalRef=`LEAD-P3-BUDGET-R2-2026-12-23`、totalCap=720,000,000、perRequestCap=125,000,000、armSettledCapU=70,000,000、armRequestCap=64（8×64≤512）、unit=u。R2 新路径/证据全部在 R2 root，不与 R1 的可变 root 混用。

## 8 个 clone 与 R2 私有 runtime

- lock/preflight 记录 8 个 `clonePath`/`cloneRealPath` 均为 `/private/tmp/pf-token-02-eval-01-r2/clones/<arm>`、HEAD=`b2a25d...`、detached、clean、git common-dir 各自 `<clone>/.git`；preflight 的 8 clone 行实查 8× clean/independent。
- 审计时（运行后）独立实查：8 个目录真实存在、realpath 与 lock 8/8 一致且两两不同，`<clone>/.git` 都是目录、`git rev-parse --git-common-dir` 均为各自 `.git`（8 个 common-dir 互异、非 linked worktree）；8 个 node_modules 都是实目录非 symlink。运行后 HEAD 已因模型提交/未提交修改改变（如 T1-V=`48c941...`、T3-V=`c207...`、T3-F=`d644...`、T4-V=`4a654a...`；T4-F 仍为 baseline 且 clean），故不以当前 clean 反推首调前状态，首调前 clean 以 preflight 为准。
- R2 独立 runtime：`/private/tmp/pf-token-02-eval-01-r2/dsh-0.2.2-rc.5-home/node_modules/@deepseek-ai/dsh/package.json` 实查 name=`@deepseek-ai/dsh`、version=`0.2.2-rc.5`；R2 `run-dsh.mjs` 对 R1 仅文件头说明与 `DSH_PACKAGE_DIR`（R2 root）变化，`upstream-relay.mjs` 与 `headless-profile.patch.yml` 与 R1 同字节；R2 frozen 文件内未发现 R1 `/private/tmp/pf-token-02-eval-01` 可变根依赖（仅说明文档引用 R1 为只读来源）。

## 只读历史限制

- lead 向 ops 发出的“明确执行起点”原始对话消息不在仓库中，只能读到 activation.harness／statements 的记载与上述时间线；本席不能独立认证该消息原文，但不影响对落盘授权/签收/首调顺序的核。
- 首调前 ledger 不存在这一历史状态由 activation、preflight 自报与 ledger 唯一 init 交叉支持，不能对已发生时刻做时间旅行式再证；没有发现反证。
