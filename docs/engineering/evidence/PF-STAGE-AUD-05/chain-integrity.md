# C1 证据 · 固定水位、提交图与字节绑定（PF-STAGE-AUD-05）

审计席：lead 派工的 DSH 审计子会话 `auditor-stage-05`（auditor，只读）。审计时主仓 HEAD=`74c5fea7a7e463a6709641a071da65b4b5b0f2bd`（冻结本审计任务包与任务书的 setup 提交，父 `773b8f6`）；被审 worktree `.worktrees/pf-run-budget-01`，分支 `pf-run-budget-01`。本轮命令全部只读；原始输出见同目录 `chain-integrity.raw.txt`、`chain-git.txt`、`chain-digest.txt`、`digest-check.out.json`、`scope-blobs.json`。

## 1. 固定锚点对象与树（独立复跑）

| 锚点 | commit OID | 对象类型 | tree | 依据 |
|---|---|---|---|---|
| S4 | `773b8f618f1f3efdde016c98a2396b8ce0a3d0e1` | commit | `e85769d72a40323ca92bce13e22a65028f1d31d0` | `git cat-file -t` / `git rev-parse <oid>^{tree}` exit 0 |
| I | `1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc` | commit | `1034cc364e06493ab7b492d9c7d861bc37cdc881` | 同上 |
| D（最终） | `d5895a4607facd818103dab4c772ad8ebe0a226b` | commit | `80be1a127d5316a08a380b28eedf18dc2ca4a78c` | 同上；`git rev-parse pf-run-budget-01` 与 `git rev-parse HEAD` 均为该值 |
| H（作者观察） | `377e1c74ca7f99a0f44a535042c89bd9d2daee20` | commit | `42d0536f3dfbe9b09e480be2e5c6d93230d53f38` | 任务包 `repo.head/repo.tree`；H 存在且树一致，但 H ≠ S4 |

- 唯一链：`git log --reverse --format='%H %P %s' S4..FINAL` exit 0，输出恰两行：
  - `1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1 feat(run): wire explicit local budget gate into foreground flow run`
  - `d5895a4607facd818103dab4c772ad8ebe0a226b 1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc docs(pf): add PF-RUN-BUDGET-01 evidence and delivery receipt`
- 祖先关系：`git merge-base --is-ancestor S4 D` exit 0，`git merge-base --is-ancestor I D` exit 0（`chain-git.txt:17-19`）。
- worktree clean：`git -C .worktrees/pf-run-budget-01 status --porcelain -uall` 在审计开工、命令执行后均为空（`commands-exit.txt`、`extra-checks.txt`）。
- **回执 `verified_against` 实值 = `1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc`（I）**，该对象可达；不是 D，也不是 final。
- H 仅作区分记录，未用 H 做 diff/check-return；check-return 以 `--base=773b8f6…`（S4）执行。

## 2. task/book 字节与 canonical 联合摘要

`git show <S4>|<D>:<path>` 与 worktree `readFileSync` 求 SHA-256：

| 文件 | S4 | D（final） | worktree | 结论 |
|---|---|---|---|---|
| `docs/engineering/tasks/PF-RUN-BUDGET-01.task.json` | `f95483e80a9c47bda46d15ab8ffa9df23610471b8e9eb49559e708cad06e679e` | 同左 | 同左 | 三处字节相同 |
| `docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md` | `31ffbe31e59304be4443cebd00fb1b799bcbaf8074ab8b170798a5b78c7a932b` | 同左 | 同左 | 三处字节相同，无 CR |

- 用当前源码 `src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 独立复算（`digest-check.mjs` 只是调用该函数，未重写算法）：digest = `4a32e1672cce45fe2b3afdd19711825d38a418ed437af707af97e16dcb059644`。
- 该值等于 `task.authoring.content_sha256` 与任务书 frontmatter `authoring.content_sha256`（`digest-check.out.json`: `equals_task:true`, `book_has_digest_line:true`）。
- `authoring.seat=Astra`，`authoring.output_ref=astra-01/PF-RUN-BUDGET-01/v1`；`waiver=null`，且 task/book 中 `grep -i waiv` 无命中（exit 1）。
- 任务书 `authoring.seat=Astra`；任务书 `verified_against: 377e1c7…`（作者观察 H），与 S4 无关。

## 3. final blob 与 worktree 字节对照（全部 21 条 diff 路径）

`verify-blobs.mjs`（只读）对 `S4..D` 的 21 条路径逐条读回：`git show D:<path>` 字节与 worktree 文件字节相同、`git rev-parse D:<path>` blob OID 与 `git hash-object` 一致、均在 allowed_paths、无 forbidden、无软链、无二进制。结果：`scope-blobs.json` 的 `allByteEqual:true`、`allowedMatched:true`、`forbiddenHits:[]`、`fails:[]`、`count:21`。

抽录关键项（blob / `git show` SHA-256，完整表见 `chain-integrity.raw.txt` 与 `scope-blobs.json`）：

| 路径 | blob OID | SHA-256 |
|---|---|---|
| `docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md` | `60264adae90de3843d93162909e9c2d6db5dcb8c` | `99b6c49a8a3300fd2a627a2672fa1b89a264ed11cd042a2dfa4975ffe537fdc8` |
| `docs/engineering/evidence/PF-RUN-BUDGET-01/C1.md` | `0e99f98b68370b908d679529d0989d52c6c24363` | `a11f8501986913e55508ac146fe99ede5b05983139a5066c25b676618f058e77` |
| `docs/engineering/evidence/PF-RUN-BUDGET-01/C2.md` | `647bef6dddf200194eb5e168d99e18b39ef5d2d5` | `99a2ca723fd93a72d765f5e022a7317f968d444f6a768c5e0b09557654e82956` |
| `docs/engineering/evidence/PF-RUN-BUDGET-01/C3.md` | `c00d3b2348b4aff67f29a19b90091a8bd68f5369` | `7465cde06a9e28ba8f229daeee520dbd99a1d7e762a1b1c8dfebc8c2260fa7e2` |
| `docs/engineering/evidence/PF-RUN-BUDGET-01/C4.md` | `1fee73c789a1ade4edd9354dad921f7154d514a6` | `60dfba8648d3c562d04812a3ef426313f2f1fbe662404881163688c06c9843a9` |
| `docs/engineering/evidence/PF-RUN-BUDGET-01/C5.md` | `e7d4be01883fd1c839222553578eea167fa74cb1` | `1e7a17d82d9380132bd678e4e9df81181b03ed0cf12a5d1e397e48e06e76a915` |
| `docs/engineering/evidence/PF-RUN-BUDGET-01/C6.md` | `a6b62b3f2542dabc84019ad1f285381270918cad` | `e7abe4ff3acf0eb487b9050e03d2d315d349fb5cac06b58173f467b34128e85d` |
| `docs/engineering/evidence/PF-RUN-BUDGET-01/full-check.log` | `8819dd28af8200183921a0a89f0c02fee57632f0` | `682d9538cdb6857bca3583de93c0659194cc135266afc6c5d5918649db09caa8` |
| `tests/run-budget.test.ts` | `977d358165da18a29f20acd260655dbf19759e1a` | 见 `scope-blobs.json`（`gitShowSha256`=`worktreeSha256`，字节相等） |
| `src/cli.ts` | `22d563f7a79e9ba94b9679d4eb538deec7f3b508` | 同上 |

## 4. 未验证 / 限制

- 对象/树/父链由 git 对象数据库读回；未验证远端是否存在同一对象（无网络、未 push）。
- H 的 `repo.head/repo.tree` 是任务包内的作者观察值；本席仅核对对象存在与树值，不据此做 diff。
- 作者席位/模型血缘不由这些字节证明（authoring 声明为任务包自述，见 `## 独立性记录`）。