# PF-STAGE-AUD-04 / C1 — 单链固定锚点、提交图与字节绑定

- 本席只读复核日期：2026-12-23；命令 cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-e1-four-entry-01`；Node v24.14.1。
- 原始日志：`docs/engineering/evidence/PF-STAGE-AUD-04/c1-raw.log`（本席执行命令的全部 stdout）。

## 一、固定锚点与提交图

| 对象 | 类型 | commit | tree | 依据 |
|---|---|---|---|---|
| S3（审计冻结 setup） | commit | 90bc811cef164a1ec2b49f194d9e4b87fae34c64 | 57be611f5a123b63412788102b21eb8c640be92e | `git cat-file -t` = commit；`git log -1 --format='%H %T %s'` |
| I（实现提交） | commit | 91073294f0454e08817bce2e90bae15cc0fe4755 | 68ca02e66b387a10133272926e44e291f5e342ac | 父提交 = S3 |
| D（final，证据+回执） | commit | 5fe580ea3c87d4b4cd52a19873b0c0747d91fa04 | b60f2dfa0399516fa71125cc627ac5db5b981689 | 父提交 = I；分支 `pf-e1-four-entry-01` 指向 D |

- `git log --reverse --format='%H %P %s' S3..FINAL` 与固定表逐项一致：

```
91073294f0454e08817bce2e90bae15cc0fe4755 90bc811cef164a1ec2b49f194d9e4b87fae34c64 feat(pf): wire shared E1-A admission into four entry points
5fe580ea3c87d4b4cd52a19873b0c0747d91fa04 91073294f0454e08817bce2e90bae15cc0fe4755 docs(pf): deliver PF-E1-FOUR-ENTRY-01 evidence and receipt
```

- 祖先/对象检查：`git merge-base --is-ancestor` S3/FINAL exit 0，I/FINAL exit 0，D/FINAL exit 0；`git merge-base --is-ancestor I FINAL` exit 0（I 可达）；`git cat-file -t I`=commit、`git cat-file -t D`=commit。
- worktree `git status --porcelain -uall`：0 行（clean）；branch `pf-e1-four-entry-01` HEAD = 5fe580ea3c87d4b4cd52a19873b0c0747d91fa04。
- final 回执 `verified_against` 实值 = `91073294f0454e08817bce2e90bae15cc0fe4755`（I，可达且非 final D）。

## 二、作者观察 H 与 S3 区分

- 被审 `PF-E1-FOUR-ENTRY-01.task.json` 的 `repo.head` = 2f4b30a05359e3a2e5bcbe9f9e15f894bfb8315c，`repo.tree` = 400e17f984824fac729f6833cf9fca66205f75d7，`repo.branch` = main。它们不是 S3，也不相等；本席所有 diff / check-return 均以 S3=90bc811c… 为 base，未使用 H。

## 三、task / book 字节与 canonical 绑定

| 文件 | S3 SHA-256 | D SHA-256 | worktree SHA-256 | 一致 |
|---|---|---|---|---|
| docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json | afb933e8ee1419594ac6b6a3ca16ccbb1f4d08da363b97f92de68c825c32eae5 | 同左 | 同左 | 是 |
| docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md | 611eb0950660497cdf090ac684b6df2e72e0bc3b252a13bf58d58103780f2e43 | 同左 | 同左 | 是 |

- 用当前 final worktree 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 独立复算：digest = `10817ed508410309d002878ae3f73bd5a59a8003d2ae03be7324013fd173d492`（64 位小写 hex）。
- 该 digest 同时等于 `task.authoring.content_sha256` 与任务书 frontmatter 唯一 `content_sha256`（两者均为 `10817ed508410309d002878ae3f73bd5a59a8003d2ae03be7324013fd173d492`）。
- `task.authoring.seat` = `Astra`；`task.authoring.output_ref` = `astra-01/PF-E1-FOUR-ENTRY-01/v1`；`task.authoring.waiver` 不存在（waiver=null，hasWaiver=false）；书 frontmatter authoring 的 seat/output_ref 与 task 一致。

## 四、final → worktree blob / SHA-256 对照（10 个必核文件）

| final 路径 | blob | git show SHA-256 | worktree SHA-256 | 同 |
|---|---|---|---|---|
| docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json | 5aae0ea1ad8d6abe1ef619b0642ff2da63c10559 | afb933e8ee1419594ac6b6a3ca16ccbb1f4d08da363b97f92de68c825c32eae5 | 同 | 是 |
| docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md | 4d7d7458fb78f15988b76da4111d035bd9816e51 | 611eb0950660497cdf090ac684b6df2e72e0bc3b252a13bf58d58103780f2e43 | 同 | 是 |
| docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md | 3967543551687f4c18221c191c9aa3af9a4a6836 | 0bc221276407443084c4500ce0991f89ed3835ddea73dabf529f75bf6e95dd84 | 同 | 是 |
| docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C1.md | c415ecb8c2dddd1a968ee3150caa31e1df09d3ca | dd31fcd84ac580d20206e3c1452ad95addb7dada363cbee387b821451b941c8e | 同 | 是 |
| docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C2.md | b3220609a1c5f65a84265582b30dfaf3d558dd1f | 22aecf0ebd08b8020d908e9f680858a256c9de820088745bdb0d5ff877b957c9 | 同 | 是 |
| docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C3.md | c9a9085558f6b99db8ad62b1bd846a5cdeed361e | d5d87ef9bd755b13ae110f1e901a6992ae1a6f000b00357d695b800d5fb54f4d | 同 | 是 |
| docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C4.md | aa7d437ee7e443038ea3e7f06cda54278b17ad6b | c18710747a9de28ef60187132ab54a631188419cbefd9652c9cc6793f372bb3c | 同 | 是 |
| docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C5.md | a79c7fdf8789fdb344288a2cee5569eec5b72f2a | e02e949de8f9e399a4c31794470ebf990e2349cd37be634e20d9dad3446643cf | 同 | 是 |
| docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C6.md | 4995f1f3ea1b4aeeaa97632ccd88cec6c1e65fb2 | d310af14ce02ccded56998ea64744371114888e9db736edd938851df9b0eefa6 | 同 | 是 |
| tests/e1-four-entry.test.ts | b6617e3a888159f680a654a87597da007135e86c | 3008a903d69e77cacb15b84f75857b2f5e41f725c51348706a84f837e66a245e | 同 | 是 |

- 另核 I→D 的 `git diff --name-status` 仅 7 个新增 docs 文件（C1–C6.md + 交付-PF-E1-FOUR-ENTRY-01.md），无 src/tests 变更。

## 结论

**C1 met**：S3/D 与 tree、I→D 链、祖先可达性、worktree clean、verified_against=I、task/book 字节与 canonical 双声明、blob/SHA-256 全部一致；未发现悬空、不可达、缺对象或不匹配。
