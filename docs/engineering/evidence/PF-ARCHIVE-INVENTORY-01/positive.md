# C1 正例：临时多 worktree 仓只读清单

## 输入与隔离

- 输入由 `probe.mjs`（见同目录）使用系统临时目录下的全新 `mkdtemp` 夹具构造，不访问业务网/端口/DB、不读个人配置/凭据、不写既有仓外资源；夹具只含本地 `git init`、分支/合并/linked worktree、未跟踪原件以及放在显式根内的显式 session/ledger JSON 文件与 artifact。
- 显式根：`/private/tmp/flow-archive-probe-4BFrqi/repo`（main 仓，linked worktrees 位于其 `.worktrees/` 内）。
- 分支与对象：
  - `main` tip `988e5add32d047896b4c54642df200e079646892`
  - `feature/merged` tip `a723bd40dc6d4cf2706809885ff28c97343348c0`，已合入 `main`
  - `feature/unique` tip `17dacc7a7e60cb8609af818a548db0af185448e3`，未合入，独有提交 `17dacc7a7e60cb8609af818a548db0af185448e3`（subject `unique commit`）
  - `archive/merged` 与 `wip/active` tip 均为 `988e5ad...`；`wip/dirty` 基于 `feature/unique` 并检出脏工作树
- 未跟踪原件：`.worktrees/wt-dirty/evidence.txt`，大小 19 字节，内容 `untracked evidence\n`，SHA-256 `2f9e9a3c201b033da439056f642117700f907aae34f4330aec8af9beb48fc2ec`，Git blob OID `e73dda1befff7ecaac5e86f8c07c541ee5e16549`。
- 显式外部输入（均位于显式根内，只读）：
  - `.inventory/sessions.json`：`sess-active`（owner `alice`，worktree `.worktrees/wt-active`，state `active`）
  - `.inventory/ledger.json`：`L-wt-merged`、`L-branch-merged`、`L-branch-unique`，artifact 在 `.inventory/artifacts/` 内且 sha256 匹配
  - 三个 artifact 的 SHA-256 分别为 `2887510f...`、`92559777...`、`5f6e710f...`（完整值见 `raw/positive.json`）

## 命令与退出码

```bash
TMPDIR=/tmp node docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs positive
# exit 0；stdout 保存为 raw/positive.json（完整 JSON 报告与 human 输出），raw/positive.stderr 为空
```

内层实际执行命令（来自 `raw/positive.json`）：

```bash
node scripts/archive-inventory.mjs \
  --root=/private/tmp/flow-archive-probe-4BFrqi/repo \
  --sessions=/private/tmp/flow-archive-probe-4BFrqi/repo/.inventory/sessions.json \
  --ledger=/private/tmp/flow-archive-probe-4BFrqi/repo/.inventory/ledger.json \
  --as-of=2026-12-18T00:00:00.000Z --json
# exit 0；stderr 空；human 模式同参数去掉 --json 也 exit 0、stderr 空
```

## 实际输出（对象 OID、分类与理由）

- 报告身份：`schema=archive-inventory.v1`、`schemaVersion=1`、`readOnly=true`、`noDeletionRecommendation=true`、`destructiveActions=[]`、`guards.deletionRecommended=false`。
- 摘要：`total=16`，`keep=11`，`pending-archive=3`，`manual-review=2`。
- 分支：
  - `[pending-archive] archive/merged` tip `988e5ad...`，`merged=true into=main@988e5ad...`，理由 `merged-confirmed-external-evidence`、`merged`，外部证据 `ledger:eaf30c8a8d1d:L-wt-merged`
  - `[pending-archive] feature/merged` tip `a723bd4...`，`merged=true into=main@988e5ad...`，理由同上，外部证据 `L-branch-merged`
  - `[keep] feature/unique` tip `17dacc7...`，`merged=false`，`uniqueCommitOids=[17dacc7...]`，理由 `unique-commits`
  - `[keep] main` 理由 `primary-branch` + `merged`
  - `[keep] wip/active` 理由 `in-use-session`（`sess-active`）+ `merged`
  - `[manual-review] wip/dirty` 理由 `associated-worktree-dirty`
- 已合入关系：`mergedBranches` 含 `archive/merged`、`feature/merged`、`main`、`wip/active`，均给出 tip OID 与 `mergedInto=main` / `main@988e5ad...`。
- 独有提交：`[keep] 17dacc7a7e60cb8609af818a548db0af185448e3`，subject `unique commit`，branches `feature/unique,wip/dirty`，理由 `unique-commit-preserve`（关联分支/对象 OID）。
- 工作树：
  - `[keep] <root>` branch `main` head `988e5ad...`，理由 `primary-worktree`
  - `[keep] <root>/.worktrees/wt-active` branch `wip/active`，`inUse=true`，`activeSessionIds=[sess-active]`，理由 `in-use-session`
  - `[manual-review] <root>/.worktrees/wt-dirty` branch `wip/dirty` head `17dacc7...`，`dirty=true`，`untrackedCount=1`，理由 `dirty-worktree`
  - `[pending-archive] <root>/.worktrees/wt-merged` branch `archive/merged` head `988e5ad...`，`ownerConfirmed=true`，`externalEvidenceIds=[...L-wt-merged]`，理由 `merged-clean-confirmed-external-evidence`
- 未跟踪原件：`[keep] .worktrees/wt-dirty/evidence.txt`，`size=19`，`sha256=2f9e9a3c...`，`gitBlobOid=e73dda1b...`，理由 `untracked-original-preserve`（保留、不建议删除）。
- 在用资源：`[keep] session=sess-active` owner `alice` state `active` worktree `.worktrees/wt-active`，理由 `in-use-session`（明细含来源 `sessions.json` 与其 SHA-256）。
- 外部账本引用：`L-wt-merged`（`targetWorktree=.worktrees/wt-merged`，`targetBranch=archive/merged`，artifact `.inventory/artifacts/wt-merged.md`，`artifactSha256=2887510f...`，`usableExternalEvidence=true`，理由 `external-ledger-reference`）；`L-branch-merged`、`L-branch-unique` 同样 `keep` 且 artifact 哈希匹配。

## 只读副作用观察

- 查询前 refs/索引/工作树快照 combined SHA-256：`9b1ea09357f054e975be6c0222044baa24b1ad0161360254ea5f4aa59c5428b6`
- 查询后 combined SHA-256：`9b1ea09357f054e975be6c0222044baa24b1ad0161360254ea5f4aa59c5428b6`
- `stateIdentical=true`；报告内 `readOnlyCheck.unchanged=true`、10 个 check（refs / worktree-list / 4 个 index / 4 个 worktree）逐一 `equal=true`，`diffs=[]`。
- `stderr` 为空；无诊断、无 rejectedInputs；无任何文件/对象写入。

## 原件

- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/positive.json`（完整实际输出与 human 输出、before/after 快照）
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/positive.stderr`（空文件）
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs`（可重复夹具脚本）
