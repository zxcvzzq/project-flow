# PF-STAGE-AUD-11 · C1 证据 · 固定水位、提交链与字节绑定

审计席：DSH 子会话 `auditor-stage-11`（独立只读审计）。日期：2026-12-23（Asia/Shanghai）。
环境：Darwin arm64、Node v24.14.1、npm 11.11.0（`aud11-env.txt`）。
审计 cwd：`/Applications/My_everything/dsh/project-flow`（main）；被审 cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-run-budget-evidence-01`。
原始命令输出：`aud11-chain-raw.txt`、`aud11-canonical.txt`（脚本 `aud11-canonical.mjs`，exit 0）。

## 1. 水位、提交链与 clean 状态（只读 git）

- main 在本审计首次观测时 HEAD=`927efab1d18f718b5424e64a49ff2779392f39b8`（subject=`chore(pf): freeze PF-STAGE-AUD-11 E1-D independent audit task and book`，parent=`d39676f5…`=S10，tree=`6b4f5fe402872b50083f310a826d7df9a2ead049`）。即审计 setup 提交；S10 是它的父提交，S10 是 main 的祖先（`git merge-base --is-ancestor S10 HEAD` exit 0）。
- S10=`d39676f57e349778f9532d4392ddf762dc64bbe8`，`S10^{tree}`=`b5465cce0d0537d3f2d99c3b6ba38861823b88dc`，与任务书值一致。
- `git merge-base --is-ancestor D main` exit 1：D 未并入 main。`git merge-base --is-ancestor S10 D` exit 0。
- main 工作区：本审计只读命令留下的唯一状态是本审计在 allowed 域 `docs/engineering/evidence/PF-STAGE-AUD-11/**` 内的未跟踪证据文件；`git status --porcelain -uall | grep -v '^?? docs/engineering/evidence/PF-STAGE-AUD-11/'` 无输出（grep exit 1），无 tracked 修改、无 allowed 外路径。
- 被审 worktree HEAD=`00c09437dd942e6d73636003fb38a5e8b1d881fa`（D），tree=`189fc2fe75af4453c6bd5997bb4e1b388e571bf1`，branch=`pf-run-budget-evidence-01`；`git status --porcelain -uall` 为空（审计前 `aud11-wt-status-before.txt` 空/exit 0；本席跑完新测试、六文件定向、typecheck、docs:check 后再查仍为空，exit 0）。
- `git log --reverse --format='%H %P %s' S10..D` 恰两条，父链逐项一致：
  - I=`28affa49c00d643607bfbd5dcd9151125ec6a1c0`，parent=`d39676f57e349778f9532d4392ddf762dc64bbe8`=S10，tree=`8b8dac8d5f76b498aec20aa61fdc6b56405e8453`，subject=`feat(run): combine explicit budget gate with run-evidence packs (PF-RUN-BUDGET-EVIDENCE-01)`；
  - D=`00c09437dd942e6d73636003fb38a5e8b1d881fa`，parent=`28affa49c00d643607bfbd5dcd9151125ec6a1c0`=I，tree=`189fc2fe75af4453c6bd5997bb4e1b388e571bf1`，subject=`docs(pf): add PF-RUN-BUDGET-EVIDENCE-01 evidence and delivery receipt`。
- 被审最终回执 `D:docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md` frontmatter `verified_against: 28affa49c00d643607bfbd5dcd9151125ec6a1c0`（=I，不是 final D）。
- 区分作者观察 H：被审 task JSON `repo.head=7d3adfeae7d41668f83f23c857e1dd8362f4cc7c`、`repo.tree=3fe521dc999925a50f59e74fba9b4f53983b420e`（书 frontmatter `verified_against` 也是 H）；这是作者起草/冻结前的观察，本席未用 H 作 diff 或 check-return 的 base，base 用 S10。

## 2. task/book 字节与 canonical authoring 摘要

| 文件 | S10 sha256 / bytes / blob | D sha256 / bytes / blob | S10 与 D 字节相同 |
|---|---|---|---|
| `docs/engineering/tasks/PF-RUN-BUDGET-EVIDENCE-01.task.json` | `d96efc07d93b658c57db668f2a9689c226d0761c92a57586d15ede6a4a294b42` / 28084 / `87bf44bde3348c4fe418594d63b57d83df7d44ff` | 同左 | 是（同 blob） |
| `docs/engineering/tasks/任务书-PF-RUN-BUDGET-EVIDENCE-01.md` | `8180c782f978bace1634d7fd67f763441c23af96d3eef692d39722bef5ed9621` / 34915 / `6c98f28d3c40ef3d00cd98c369bb435fd15dac09` | 同左 | 是（同 blob） |

- `git show S10:<p>`、`git show D:<p>` 与 worktree 文件读回均得上述 bytes/sha256：S10 与 D 字节相同。
- 用当前源码 `src/core/authoring-source-evidence.ts:201` 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 独立复算（`aud11-canonical.mjs`，Node 直载 TS）：`ab18b891882e4cad4fdb24fe8c705a953a74b09130fdd3ec3b4fce4e7f17a2ee`，等于 `task.authoring.content_sha256` 与书 frontmatter `authoring.content_sha256`（两者 match=true）。
- `task.authoring.seat=Astra`、`output_ref=astra-01/PF-RUN-BUDGET-EVIDENCE-01/v1`；task JSON 无 `waiver` key，无 waiver 文件/声明。书 frontmatter authoring 的 seat/output_ref/digest 同值。
- `aud11-canonical.txt` 中 `S10 docs/.../交付-…md ERROR Command failed: git show S10:…` 是预期：回执是 D 新增，S10 无此文件；脚本 exit 0。

## 3. D 的 19 路径 blob/sha256 与 worktree 对照

- `git -c core.quotePath=false diff --name-only --no-renames S10..D | wc -l` = 19；逐条 `git show D:<path>` 与 worktree 文件字节比较：`paths=19 mismatch=0`，每行 `OK <A|M> <path> blob=<blob> sha256=<sha256> bytes=<n> wtMatch=true`（全表见 `aud11-canonical.txt` L20–L38）。
- 关键样本：`src/cli.ts` blob `2b1f554c9c6f87ea4227fc9ecc554b90a8e23a19` sha256 `e5392a9f…`（181521 B）；`src/commands/run.ts` blob `11ec95309fca41035ef707bf887308a07032ec0b` sha256 `0d18b454…`（75719 B）；`src/commands/run-evidence.ts` blob `7b5d1a940d7a66d121c470af88e7f94780b2dd47` sha256 `cff4a49f…`（35614 B）；`tests/run-budget-evidence-runner.test.ts` blob `2a0b18ada0fd72ba6febbb89359200125097e6ba` sha256 `834d0c60…`（62976 B）；`tests/run-evidence-runner.test.ts` blob `b4353159ab9241cce62bc3b5594fe37d87269072` sha256 `090003b9…`（49437 B）；`docs/engineering/tasks/交付-PF-RUN-BUDGET-EVIDENCE-01.md` blob `af57555eebabcace014e7bd8e6e8836c4cd870c7` sha256 `9f0e2e1f…`（17062 B）；C1–C6.md 及 7 个日志同表逐条 wtMatch=true。
- task/book 不在 `S10..D` 的 19 条 diff 中（两提交字节相同），其字节在 §2 已单独用 `git show` 与 worktree 读回核对。

## 结论

C1 **met**：S10/tree、S10→I→D 提交链与父链、祖先关系、D 未并入 main、worktree clean、task/book 字节与 canonical digest（seat=Astra、output_ref、无 waiver）、19 路径 blob/SHA-256 与 worktree 字节对照全部独立复算一致；无悬空、不可达、缺对象或不匹配。

说明（水位口径）：被审任务书/派工正文写“main 在 S10 且 clean”；本审计派工时主仓已含审计 setup 提交 927efab（父=S10），故本席核对 S10 是祖先、S10 tree 一致且 main 无 S10 之后的产品/实现提交（唯一 S10 之后提交即本审计 setup），口径与已验收 PF-STAGE-AUD-10 相同。
