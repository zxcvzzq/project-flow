# PF-STAGE-AUD-10 · C1 证据 · 固定水位、提交链与字节绑定

审计席：DSH 子会话 `auditor-stage-10`（独立只读审计）。日期：2026-12-23（Asia/Shanghai）。
环境：Darwin 27.2.0 arm64、Node v24.14.1、npm 11.11.0（`aud10-env-own.txt`）。原始命令输出与退出码：`aud10-canonical.txt`、`aud10-canonical.exit`（0）、`aud10-canonical.stderr`（仅 S9 无回执的预期提示）。

## 1. 水位、提交链与 clean 状态（只读 git）

- cwd=/Applications/My_everything/dsh/project-flow：审计时 main HEAD=`422bd1e4595fcf27ba3014b28d1b0cd851f26ba0`（`chore(pf): freeze PF-STAGE-AUD-10 managed-budget audit task and book`，父=`7351617870…`=S9），即本审计 setup 提交；`git status --porcelain -uall | wc -l` 在写回执/证据前为 0。
- S9=`735161787ad170bc553649532a9416cc30f68cb3`，`git rev-parse S9^{tree}`=`017e52fbfc8b3c0eda568f11c1cfdc665d7b7582`；`git merge-base --is-ancestor S9 main` exit 0；S9 是祖先。`git merge-base --is-ancestor D main` exit 1（D 未并入 main）。
- worktree `.worktrees/pf-run-budget-02`：branch=`pf-run-budget-02`；HEAD=D=`695edb7ad6a2c87bb5071fa62169a48adf57a406`；`HEAD^{tree}`=`bc5f48abc62ed3fd6e3f1ca721aaf4089c8a5a32`；`git status --porcelain -uall` 为空（审计前 0；本席跑完定向测试/typecheck/docs:check 后复核仍 0）。
- `git log --reverse --format='%H %P %s' S9..D` 恰两条，父链逐项一致：
  - I=`33c03b34e08f0e08132104f1371d6a1d1b21b284`，parent=`735161787ad170bc553649532a9416cc30f68cb3`，tree=`0dab88bb11e68cb6a7e6c8f90641777bb22293f5`，subject=`feat(pf): wire explicit budget gate through managed run lifecycle (PF-RUN-BUDGET-02)`；
  - D=`695edb7ad6a2c87bb5071fa62169a48adf57a406`，parent=`33c03b34e08f0e08132104f1371d6a1d1b21b284`，tree=`bc5f48abc62ed3fd6e3f1ca721aaf4089c8a5a32`，subject=`docs(pf): add PF-RUN-BUDGET-02 evidence and delivery receipt`。
- `git merge-base --is-ancestor S9 D` exit 0。
- 被审回执 `D:docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md`：15813 B、blob=`1d03392f527224fa1719bdf8bc266f72d05bebd5`、sha256=`a6a5faffcc3ffc3f65a0fd13db66fa270869e66af4a263cc9582343266ce8969`；frontmatter 实值：`status: DONE_WITH_UNVERIFIED`、`owner: builder`、`last_verified: 2026-12-23`、`verified_against: 33c03b34e08f0e08132104f1371d6a1d1b21b284`（=I，不是 final D）。
- 区分作者观察 H：被审 task JSON `repo.head=911c0561d273f643ebf07b39abd2698b76a18ed1`、`repo.tree=eaa87b01d7ef6d2c0789842539f405cdf3d4ec53`；这是起草时观察，本席未用 H 充当 S9 或 `--base`。

## 2. task/book 字节与 canonical authoring 摘要

| 文件 | S9 sha256 / bytes / blob | D sha256 / bytes / blob | 相同 |
|---|---|---|---|
| `docs/engineering/tasks/PF-RUN-BUDGET-02.task.json` | `84038239480a76d78a55128d0cce2b579bb5f6abbc642393d3e24dbc015728fa` / 24675 / `3f5ca6734a87845549ef1a671387912d3b92bc6a` | 同左 | 是 |
| `docs/engineering/tasks/任务书-PF-RUN-BUDGET-02.md` | `f6b6813f44ba1ce3108f776db90e5be916b16013f818f8d06a58a443dd073cf7` / 27865 / `08325e6fd19ee260e591cdb5ac056f145de5319b` | 同左 | 是 |

- 用 `git show S9:<p>`、`git show D:<p>` 与 worktree 文件三方字节对照（`aud10-canonical.mjs` 调 `canonicalAuthoringTaskBookDigest`，从 `src/core/authoring-source-evidence.ts` 导入）：`canonical(S9)` = `canonical(D)` = `8b5d4c3433a2d23e54e056766f1b6b21d322ee68acdf0bd07860a91a43882513`。
- 该值等于 `task.authoring.content_sha256`，也等于书 frontmatter `authoring.content_sha256`。`task.authoring.seat=Astra`、`output_ref=astra-01/PF-RUN-BUDGET-02/v1`；`task.authoring.waiver` 不存在（无 waiver）；书 frontmatter authoring 同 seat/output_ref/digest。
- `aud10-canonical.stderr` 唯一一行是 `fatal: path 'docs/engineering/tasks/交付-PF-RUN-BUDGET-02.md' does not exist in '73516178…'`（S9 尚无回执，属预期，回执为 D 新增）；脚本退出码 0。

## 3. D 的 21 路径 blob/sha256 与 worktree 对照

- `git -c core.quotePath=false diff --name-only --no-renames S9..D` 得 21 条；逐条 `git show D:<path>` 与 worktree 文件字节 `Buffer.equals` 比较：`mismatch=0`（全表见 `aud10-canonical.txt`，每行 `OK <path> blob=… sha256=… bytes=… wtMatch=true`）。
- 关键抽样：C1.md blob `5f154452214164a8ce63faaccb7687b8dbcb40eb` sha256 `27f90f78…`；src/cli.ts blob `378a1cb9d8b14e3c96e9f6c1278ed00012bf5be8` sha256 `20de694b…`；src/commands/managed-job.ts blob `12005b856a5686ed50e70e833ef34f64effba895` sha256 `e771258e…`；src/commands/run-budget.ts blob `6b85e5d2c22634084f9da7dc44296b5c5eb2e531` sha256 `e88b21f8…`；src/core/run-budget.ts blob `7b519cf0cb24d053a05d637f6bb59e143cae0384` sha256 `ef236e67…`；tests/managed-job-budget.test.ts blob `3de01c3344d9d779961c2c8f40132160f3fd67f7` sha256 `cab27076…`；tests/run-budget.test.ts blob `cdf9fd91068e6faf6ad7f86723a2af85d9933934` sha256 `e1be07fe…`。

## 结论

C1 **met**：固定水位/tree、S9→I→D 提交链与祖先、worktree clean、D 未并入 main、task/book 字节与 canonical digest（含 seat/output_ref/无 waiver）、21 路径 blob/SHA-256 与 worktree 字节对照全部独立复算一致；无悬空/不可达/缺对象/不匹配。
