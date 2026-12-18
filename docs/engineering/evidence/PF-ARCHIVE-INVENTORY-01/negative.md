# C2 反例：故障输入不进入待归档，查询前后 refs/索引/工作树逐一相同

## 输入与隔离

- 使用 `probe.mjs negative` 在全新临时夹具中构造以下反例（显式根 `/private/tmp/flow-archive-probe-t9tLNo/repo`，只含本地 Git/temp fixture，不访问外部系统/凭据/个人配置）：
  1. **无法确认使用者**：clean merged worktree `wt-nouser`（branch `archive/nouser`），无 session/ledger owner 证据。
  2. **缺外部证据**：clean merged worktree `wt-noevidence`（branch `archive/noevidence`），ledger 有 `ownerConfirmed=true` 但 artifact `artifacts/does-not-exist.md` 缺失。
  3. **脏树**：worktree `wt-dirty`（branch `wip/dirty`）含 tracked 修改 `README.md` 与未跟踪原件 `evidence.txt`。
  4. **路径逃逸**：
     - `wt-dirty/escape-link` 是指向显式根外 `outside.txt` 的 symlink；
     - ledger `L-artifact-escape` 的 artifact 为 `../../outside.txt`；
     - session `sess-escape` 的 worktree 为 `../../outside.txt`；
     - 既有测试 `tests/archive-inventory.test.ts` 另覆盖直接作为 `--ledger=<root 外文件>` 传入的路径逃逸（`input-ledger` 被拒绝且不解析，`raw/targeted-tests.log` 4/4 pass）。

## 命令与退出码

```bash
TMPDIR=/tmp node docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs negative
# exit 0；stdout 保存为 raw/negative.json，raw/negative.stderr 为空
```

内层实际执行命令（来自 `raw/negative.json`）：

```bash
node scripts/archive-inventory.mjs \
  --root=/private/tmp/flow-archive-probe-t9tLNo/repo \
  --sessions=/private/tmp/flow-archive-probe-t9tLNo/repo/.inventory/sessions.json \
  --ledger=/private/tmp/flow-archive-probe-t9tLNo/repo/.inventory/ledger.json \
  --as-of=2026-12-18T00:00:00.000Z --json
# exit 0；stderr 空
```

## 逐个故障输入的实际判定与输出

| 故障输入 | 期望 | 实际分类 | 理由码 | 关键对象/输出 |
|---|---|---|---|---|
| 无法确认使用者 `archive/nouser` / `wt-nouser` | 不可待归档/不可建议删除 | `manual-review`（worktree 与 branch 均如此） | `owner-unconfirmed` | `ownerConfirmed=false`；`externalEvidencePresent=false` |
| 缺外部证据 `archive/noevidence` / `wt-noevidence` + `L-noevidence` | 不可待归档/不可建议删除 | worktree `manual-review`；branch `manual-review`；ledger `manual-review` | `external-evidence-missing` | worktree `ownerConfirmed=true` 但 `externalEvidencePresent=false`；ledger `usableExternalEvidence=false`、`artifactSha256=null` |
| 脏树 `wt-dirty` + branch `wip/dirty` | 不可待归档/不可建议删除 | worktree `manual-review`；branch `manual-review` | `dirty-worktree`；`associated-worktree-dirty` | `dirty=true`；`untrackedCount=1`；未跟踪原件 `evidence.txt` 仍 `keep`（`untracked-original-preserve`，size 15，sha256 `04e10733...`，blob OID `15a3e79e...`） |
| 路径逃逸 symlink `escape-link` | 不跟随、不读取、不可建议删除 | untracked evidence `manual-review` | `path-escape` | `size=null`、`sha256=null`、`gitBlobOid=null`；诊断 `untracked-path-rejected: symlink resolves outside every explicit root` |
| 路径逃逸 ledger artifact `../../outside.txt` | 不读取、不可作为证据 | ledger reference `manual-review` | `path-escape` | `artifactSha256=null`、`usableExternalEvidence=false`；`rejectedInputs` 含 `{kind:"artifact", code:"path-escape"}`；诊断 `ledger-artifact-rejected` |
| 路径逃逸 session worktree `../../outside.txt` | 不在根外匹配/不可用 | in-use resource `manual-review` | `path-escape` | `targetInsideExplicitRoot=false` |
| 合法对照组 `wt-merged` / `archive/merged` + `L-wt-merged` | 允许分类为待归档（但无删除建议） | `pending-archive` | `merged-clean-confirmed-external-evidence` | 证明分类不是“一律拒绝”；仍无删除建议 |

- 统计：`total=19`，`keep=6`，`pending-archive=2`，`manual-review=11`；所有 item 的 `classification` 均在 `keep | pending-archive | manual-review` 内。
- 报告固定守卫：`readOnly=true`、`noDeletionRecommendation=true`、`destructiveActions=[]`、`guards.fileWrites=false`、`guards.gitMutations=false`、`guards.followsSymlinks=false`、`guards.deletionRecommended=false`；任何故障项均无删除建议。

## 副作用观察

- 显式根外夹具文件 `outside.txt` 前后 SHA-256 均为 `80ab65d04ee6eb6f8d064f584c6ac1298e3afb27428fc4071e3f5531bfdb821e`，`outsideUnchanged=true`（未被读取哈希/修改）。
- 查询前 refs/索引/工作树快照 combined SHA-256：`f0c685a274c20937083067dbe30e31f2d177f5e588ba413e6de23f4c9b41adb7`
- 查询后 combined SHA-256：`f0c685a274c20937083067dbe30e31f2d177f5e588ba413e6de23f4c9b41adb7`
- `stateIdentical=true`；报告 `readOnlyCheck.unchanged=true`，12 个 check（refs / worktree-list / 5 个 index / 5 个 worktree）逐一 `equal=true`，`diffs=[]`。
- `stderr` 为空；无任何物理资源删除/prune、无 Git 写入、无文件写入。

## 显式只读输出守卫（另见 raw/guards.json 与 tests/archive-inventory.test.ts）

```bash
TMPDIR=/tmp node docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs guards
# exit 0；raw/guards.json
```

- 对 `--out=<root>/should-not-exist.json`、`--write`、`--fix`、`--prune`、`--delete` 五个写/清理类参数逐个运行：均 `exitCode=2`，错误信封 `{schemaVersion:1, ok:false, error:{code:"usage", message:"unknown option: ..."}}`，`stderr=""`；`should-not-exist.json` 不存在。
- 查询前后快照 `stateIdentical=true`；测试中另行断言 `git status --porcelain` 不变、无堆栈输出、无效根（missing / not-git）exit 2。
- 另用测试验证 `--ledger=<root 外文件>` 被拒绝为 `rejectedInputs kind=ledger code=path-escape`，且不会读取/解析其内容；该根外文件 SHA-256 前后不变。

## 原件

- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/negative.json`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/negative.stderr`（空文件）
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/guards.json`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/guards.stderr`（空文件）
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/raw/targeted-tests.log`
- `docs/engineering/evidence/PF-ARCHIVE-INVENTORY-01/probe.mjs`
