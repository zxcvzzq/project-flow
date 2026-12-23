# C1 · 派审对象绑定、祖先血缘与工作树干净性

本审计为独立只读 auditor（PF-CLI-PROGRESS-01-REWORK-01-AUD）；只写本 AUD allowed 的回执与证据目录。

## 绑定核验（独立实跑，非引用 builder 叙述）

- 审计 setup/base：main HEAD = `af133819f91e3507374043e1e46fc83fd40426df`（cwd `/Applications/My_everything/dsh/project-flow`）。
- 只读 worktree：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01-rework-01`，branch `pf-cli-progress-01-rework-01`。
- `git rev-parse HEAD` = `ae3486eda3f6f6e827505018ecbe0166467414a0` = 派工 D_REWORK。
- `git rev-parse 'HEAD^{tree}'` = `b00449906bfe12b598261ffcd06a24c4c4a2df4c` = 派工 D_REWORK 的 tree。
- D_REWORK 的唯一父 = `8b4426569b1336e881be293895ef83eef510ff87` = S_REWORK。
- 旧 D `9594fc4d309aee813862b298e656c163a2f81bc0` 是 S_REWORK 的祖先：`git merge-base --is-ancestor oldD S` → **exit 0**。
- S_REWORK 是 D_REWORK 的祖先：`git merge-base --is-ancestor S D` → **exit 0**（且父直接等于 S）。
- D_REWORK 尚未合入 main：`git merge-base --is-ancestor D main` → **exit 1**；main HEAD 仍为 `af13381…`，`git branch -a --contains D` 仅见返修分支。
- 开始审计时 worktree `git status --porcelain` **0 行**（clean），HEAD/tree 与绑定一致。
- 审计写集只落在 main 检出的 `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/**` 与规定回执路径；工作树内无任何审计写入。main 的 `git status` 仅显示本审计 allowed 的未跟踪证据目录（审计自身产物）。

## 结论

C1 **met**：D_REWORK/S_REWORK/old D 血缘、tree、worktree clean 与“未合入 main”全部由本审计独立 git 命令验证（日志见下）；无 BLOCKED 条件。

## 证据

- `logs/C0-environment.log`：Node v24.14.1 / npm 11.11.0、HEAD/tree、clean、测试文件 sha256。
- `logs/C1-binding-and-ancestry.log`：上述 git 命令原始输出与退出码（含 worktree list）。
- 全程只读：测试期间/后 worktree HEAD 未变、clean 复核见 C3/C5 证据。
