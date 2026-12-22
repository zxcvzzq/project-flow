# PF-STAGE-AUD-08 · C1 链、树与字节绑定（被审 PF-TOKEN-02-EVAL-HARNESS-01）

本席在 `/Applications/My_everything/dsh/project-flow` 与只读被审 worktree `.worktrees/pf-token-02-eval-harness-01` 独立执行。原始输出：`auditor08-chain.txt`、`auditor08-hashes.txt`。

## 1. 对象存在且为 commit，树逐项一致

| ref | OID | 类型 | tree | 来源 |
|---|---|---|---|---|
| S7 | `79bcb30133536a299a9332dde4ab7dfa184533b2` | commit | `24b2bcf50e9c98a3f2b0dce342c9752bf910f718` | `git cat-file -t` / `git rev-parse S7^{tree}` exit 0 |
| I | `80ab33f2c4f7c142d31e639448b520e5bc2b2d9e` | commit | `a54c3f17b9cf7c37779d77d40aea6e3a91f5be16` | 同上 exit 0 |
| D | `4c6d504866764b36537acf0c4f97fc634383cec5` | commit | `5b4edc8cc879a7b4f9debbcb2a86c8008581545f` | 同上 exit 0 |

`git log --reverse --format='%H %P %s' S7..D`（exit 0）恰为 2 条，父链逐项一致：

- `80ab33f2c4f7c142d31e639448b520e5bc2b2d9e 79bcb30133536a299a9332dde4ab7dfa184533b2 feat(pf): add offline eval harness metering proxy and isolated matrix executor`
- `4c6d504866764b36537acf0c4f97fc634383cec5 80ab33f2c4f7c142d31e639448b520e5bc2b2d9e docs(pf): add PF-TOKEN-02-EVAL-HARNESS-01 evidence and delivery receipt`

祖先性：`git merge-base --is-ancestor S7 D` exit 0；`I D` exit 0；`D main` exit **1**（D 未并入 main，不能把 branch 可达说成已 merge）。

## 2. worktree 与 main 状态

- final worktree：`.worktrees/pf-token-02-eval-harness-01`，branch `pf-token-02-eval-harness-01`，`git rev-parse HEAD` = `4c6d504866764b36537acf0c4f97fc634383cec5`（D）；`git status --porcelain -uall` 为空（exit 0），取证前后均 clean。
- main：HEAD = `e3a6bb5f05e8bbfb30346bd318bb84e66458cd3d`（`chore(pf): freeze PF-STAGE-AUD-08 independent audit task and book`，**审计 setup 提交**，其父为 S7），`git status --porcelain -uall` 为空。`git diff --name-status S7..e3a6bb5` 仅 A 两份审计任务包/任务书（`PF-STAGE-AUD-08.task.json`、`任务书-PF-STAGE-AUD-08.md`）。即派工时 main = S7 + lead 的审计 setup 提交（lead note 明确 HEAD 在 setup 提交上）；被审 D 仍是 main 的非祖先（exit 1）。
- `git branch --show-current` = `main`；未 checkout/reset/stash/commit/push/gate。

## 3. 区分 H 与 S7，及收据 verified_against

- 被审 task JSON `repo.head` = `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`（对象存在、commit），`repo.tree` = `a83656aba98232b438eb17b6d41430a1e27f6c7d`（与 `rev-parse H^{tree}` 一致），且 `H ancestor of S7` exit 0。H 不是 S7，本审计未用 H 做 diff/check-return 基线。
- final 回执 frontmatter `verified_against: 80ab33f2c4f7c142d31e639448b520e5bc2b2d9e` = I（可实现提交、I 是 D 祖先 exit 0），不是 D/final。

## 4. task/book 字节与 canonical 摘要

`git show S7:<path>` 与 `git show D:<path>` 分别 `wc -c` + `shasum -a 256` + `cmp -s`（exit 0 表示字节相同）：

| 文件 | 字节 | SHA-256（S7 = D） |
|---|---|---|
| `docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json` | 24028 | `6e8bfc72240ac56874252e677d96b1c719c490a06765b7bbfffa19f6f1c3b646` |
| `docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-HARNESS-01.md` | 13966 | `07f82124728056e4c38e94d3632b5afad57e494a224b16b4fae64b06d94b2539` |

以**当前 main** `src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(taskRaw,bookRaw)` 对 S7/D 相同字节独立复算：`e1bad45bc2d4c64cba547c96097c5484d0d3174e5fae2ae3825ff7149de4bd7c`；等于 task `authoring.content_sha256`，也等于书 frontmatter `content_sha256`。`seat=Astra`、`output_ref=astra-01/PF-TOKEN-02-EVAL-HARNESS-01/v1`、task/authoring 无 `waiver` 字段。

## 5. final 13 路径 blob/SHA-256 对照

对 S7..D 的 13 路径逐条 `git rev-parse D:<path>`、`git hash-object -- <worktree>`、`git show D:<path> | shasum -a 256`、`shasum -a 256 -- <worktree>`：13/13 blob 相同、SHA-256 相同（完整表见 `auditor08-hashes.txt`，含每路径字节数）。其中：

- 证据 C1–C6 blob：`510a9d7e…` / `e06caf60…` / `46a3dca4…` / `771b1b3f…` / `19edcd3c…` / `5252bfa2…`（sha256 分别 `b6c21421…`、`50706ae5…`、`4a6d28c0…`、`a694a4c2…`、`65b92aaf…`、`b436c765…`）
- 回执 blob `b1668721…`、SHA-256 `198318e9…`、16105 B
- 源码/测试 blob：core `863d53b4…`、matrix `07401c2b…`、proxy `c2dec02b…`、harness test `b9b2b827…`、matrix test `95f31d0c…`、proxy test `83bfe8c4…`

结论：C1 met（无对象缺失、无悬空、无字节不匹配）。