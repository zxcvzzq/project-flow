# PF-STAGE-AUD-07 · C1 — 固定水位、提交图与字节绑定

- 审计席：DSH 子会话 `auditor-stage-07`（只读）。被审包：`PF-RUN-CONTINUE-02`（E1-B3 前台 run-continue 判定接线）。
- 日期：2026-12-23（Asia/Shanghai）。只读 git/Node 命令在 main 仓 `/Applications/My_everything/dsh/project-flow` 与 final worktree `.worktrees/pf-run-continue-02` 执行；原始输出见本目录 `auditor07-commands.txt`、`auditor07-hashes.txt`、`auditor07-logs.txt`。
- 计数单位：S6=冻结基线 `0b81fe08c5f3294eb130714141d9d494e0c0b795`；I=`762f431c0d57eac77df7a06487720c392cd44c24`；D/FINAL=`5f107de0fae926fed8c6780ad19a7197fffdfcac`。

## 1. 对象、树与唯一提交链

| 角色 | commit（`git cat-file -t` = commit） | parent（`git rev-list --parents`） | tree（`git rev-parse <c>^{tree}`） |
|---|---|---|---|
| S6 基线 | `0b81fe08c5f3294eb130714141d9d494e0c0b795` | `5d17b0e1ebbf7a3fff13e939e57bfee15597b9c3` | `f6b7723328556665aefdc43abfda38d0e9e2fa6c` |
| I 实现 | `762f431c0d57eac77df7a06487720c392cd44c24` | `0b81fe08c5f3294eb130714141d9d494e0c0b795` | `f67b037437e5c18d25bf8b634560ab36ff423a46` |
| D 证据/回执 | `5f107de0fae926fed8c6780ad19a7197fffdfcac` | `762f431c0d57eac77df7a06487720c392cd44c24` | `3961b591e37a32416536ac36f522349ac8003e6c` |

与固定表逐项一致。`git log --reverse --format='%H %P %s' S6..FINAL` 只有两行：

```
762f431c0d57eac77df7a06487720c392cd44c24 0b81fe08c5f3294eb130714141d9d494e0c0b795 feat(pf): wire explicit run-continue decision into foreground run (PF-RUN-CONTINUE-02)
5f107de0fae926fed8c6780ad19a7197fffdfcac 762f431c0d57eac77df7a06487720c392cd44c24 docs(pf): add PF-RUN-CONTINUE-02 evidence and delivery receipt
```

- `git merge-base --is-ancestor S6 I` → exit 0；`--is-ancestor I D` → exit 0；`git merge-base S6 D` = `0b81fe08c5f3294eb130714141d9d494e0c0b795`（S6 是祖先）。
- 分支：`git rev-parse refs/heads/pf-run-continue-02` = `5f107de0fae926fed8c6780ad19a7197fffdfcac`；worktree HEAD = D（branch `pf-run-continue-02`）。
- worktree `git status --porcelain -uall` 为空（exit 0；测试/负向探针前后均空，见 `auditor07-commands.txt` 第 16–17、122–123 行）。
- 被审最终回执 frontmatter 实值 `verified_against: 762f431c0d57eac77df7a06487720c392cd44c24`，即 I；I 为 commit 对象且是 D 的父提交（可达）。没有把 D 或 final 当 `verified_against`。
- 作者观察 H（任务包 `repo.head`/`repo.tree`）= `5d17b0e1ebbf7a3fff13e939e57bfee15597b9c3` / `eaa683e8278d9e3c2227c9868a7d445e8f9ce7fb`，H ≠ S6；本次 diff / task validate / check-return 均以 S6 为 base，未用 H 代替。

## 2. task JSON 与任务书字节、canonical 摘要

- `docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json`：S6 / D / worktree 三方 SHA-256 均 `f4f13a2518e3f10cadb04c3082656d64cf76a2eec4859345983eba68da3f97bc`，blob 均 `acc63d344a9c94c6c0ea28a46d8a787852924dac`，逐字节相同。
- `docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md`：S6 / D / worktree 三方 SHA-256 均 `06f52a2f1ee92e5f7729277641bbeaf29722d8a0c1dee1ace55f8d5c88071e02`，blob 均 `fd2b1e3880aca929454c6c1ea7e21a8ebfa54b2a`，逐字节相同。
- 以 final worktree 的当前 `src/core/authoring-source-evidence.ts:201` 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 直接 import 独立复算，得 `18a10a105e6cda07012d49388a1deaf63a9fa4d18480f884e9601610178fd1b3`；等于 tasks JSON `authoring.content_sha256` = 18a10a105e6cda07012d49388a1deaf63a9fa4d18480f884e9601610178fd1b3，也等于任务书 frontmatter 第 19 行 `authoring.content_sha256` 同值。
- `task.authoring.seat` = `Astra`；任务书 frontmatter seat = `Astra`；`task.authoring.output_ref` = `astra-01/PF-RUN-CONTINUE-02/v1`；任务书 output_ref 同值。任务包顶层键无任何 waiver 字段（按名称过滤 `waiv` 为空）。

## 3. final 文件 blob 与 SHA-256 对照（`git show D:<path>` vs worktree 读回）

| 路径 | D blob | D SHA-256 | `D==WT` | S6 对照 |
|---|---|---|---|---|
| `docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json` | `acc63d344a9c94c6c0ea28a46d8a787852924dac` | `f4f13a2518e3f10cadb04c3082656d64cf76a2eec4859345983eba68da3f97bc` | match | same blob+SHA |
| `docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md` | `fd2b1e3880aca929454c6c1ea7e21a8ebfa54b2a` | `06f52a2f1ee92e5f7729277641bbeaf29722d8a0c1dee1ace55f8d5c88071e02` | match | same blob+SHA |
| `docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md` | `d7ee229c3bb20d96258f60bb29046a400ffb0ef8` | `200ca76f799915a7466b55dacfa44f0e9c88490fbf088c7518e2cf1cce560bf6` | match | absent (new) |
| `docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md` | `c4dc82898fb9a495d341f3bc9c9c622ace85a6b0` | `79c5f0a0c7442746c2e53457d8d5bb0689bdb982e028a29e044ac2900b4fc240` | match | absent (new) |
| `docs/engineering/evidence/PF-RUN-CONTINUE-02/C2.md` | `3087cfb51f71dfa51fc83559a62a91481c27b8ff` | `6476c6126aa73a07901516d5c50fabc92fa61bf0bec3dd7b78a9d495dd2bfa3b` | match | absent (new) |
| `docs/engineering/evidence/PF-RUN-CONTINUE-02/C3.md` | `4cb70428868ec0f58fff9d1ca37733181e23b0ae` | `e1831a1c66c3cf31dde4b4e77d6639b4376ab7870a1259ea0a328d131e027072` | match | absent (new) |
| `docs/engineering/evidence/PF-RUN-CONTINUE-02/C4.md` | `b6500f8b58cc8d750d6f9aa812fcf5cb1bf660e1` | `030d8c20b9feef13d7f078a5700ed65b7f3adbbcfb12e77d71c41f674e322e37` | match | absent (new) |
| `docs/engineering/evidence/PF-RUN-CONTINUE-02/C5.md` | `beaa43c0d5498c9ee664de30943f9329586eb8e5` | `03f51be932b75d6feb00c41d1ae5627ac6978bcd95a6461196daf24bb7ed8900` | match | absent (new) |
| `docs/engineering/evidence/PF-RUN-CONTINUE-02/C6.md` | `547fea62c1a7e936741d1e05e2c9790797739c1e` | `56baec54307db1c9eb188febd965649fc2d10d42265723afad5e464af0afe39e` | match | absent (new) |
| `tests/run-continue-runner.test.ts` | `0c03f7cd1528a6d525d22550c1d99fbe3fe4c27d` | `87b102314c727ee2c489a45f6b9f2ed2a31e2b396a6549df2b0c2b3b68896c80` | match | absent (new) |
| `src/commands/run.ts` | `89b75b7964d7c203fbea082ee2fbc8b061b64471` | `403a48b2837fde3683d3eb3e067681337a5c004e1d4721debe2aec654ee1730f` | match | changed (S6 blob `e526b27d…`, sha `15de563a…`) |
| `src/cli.ts` | `36b8aea6637d77f4b7628147497cdecca58bc458` | `890c0b93fffa8d5bf0140cb3ff4b2ea9e689898abd10746db76d1bb3d52ab9b5` | match | changed (S6 blob `68ba1051…`, sha `f12efc10…`) |
| `src/core/run-continue.ts` | `708c07ce423d6d67987c6915bf8c85bf64055b16` | `97ad21aceb552d67a6b68cd4e5b42d6a70e959aed0cd28b167b4a2d3b3fa6a20` | match | same blob+SHA（未改） |
| `tests/run-continue.test.ts` | `615e0da9ee304bf66e1f2b363e53c8c5f658fd1b` | `f41a0d6b3d7c0641c8ba6ac0cc4473904a92feaa7ad87c7e4360e35f44a9ed6d` | match | same blob+SHA（未改） |
| `src/tools/run-continue.ts` | `29f1fd312ec91f4d98899efe80d7a7a8a6e55174` | `721e095e3f8da2bb72f64aedd3b50d7a60d2b87d022915c47e4576e64be27953` | match | same blob+SHA（未改） |
| `src/commands/managed-job.ts` | `dd5d09956bc3b6b8f377a962d94731c817e79068` | `d6956a2897e335178441ad223c10a12b0d0e061c4908dcff994c12e0d6ca1cb3` | match | same blob+SHA（未改） |
| `src/commands/run-evidence.ts` | `58fd3736167064869ce59aeaf1844818feeaa2cb` | `a0a61e1577fa4f25c7671440d6d02077ae6e621a5e45faec59e48893c67ac08a` | match | same blob+SHA（未改） |
| `src/commands/run-budget.ts` | `dc234603370e788aa154ae554ba62b877da4c443` | `8b7a6fd97b8a5f79d35b8663d37d857b48443f74cd413b4f47110c85555d5631` | match | same blob+SHA（未改） |

完整 19 行同源输出（`git show`/工作树读回/S6 对照）在 `auditor07-hashes.txt`。新增的 8 个路径在 S6 中不存在（`git show S6:<path>` 失败），与“新增”一致；其 D blob 与 worktree 字节一致。

## 4. 结论

C1 met：S6/I/D 对象存在且为 commit、树值、唯一链与祖先、branch/worktree=clean、`verified_against`=I 可达、H 区分、task/book 字节一致、canonical 摘要一致、seat/output_ref/无 waiver、final blob 与 SHA-256 读回一致。未发现不一致或悬空对象。