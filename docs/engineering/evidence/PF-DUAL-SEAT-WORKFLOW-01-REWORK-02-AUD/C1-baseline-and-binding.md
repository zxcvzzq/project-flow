# C1 · D3/S3 绑定、祖先链与只读边界

- 审计任务：PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD；审计者 auditor-dual-seat-rework-02（独立只读复审）。
- 绑定来源：lead 派工消息（明确优先于任务书起草基准 main=35910fbc…）。
- lead 绑定 setup/base：`2a3ec178ee172929299c895489414dafab82deed`（审计开始时 main HEAD，clean）。
- 绑定：D3=`9d6c7d3ead0242ed964a00d71bee16a720a009a3`（tree `2373e9e11c2cc502f2733a100f15b35ac250eb17`），唯一父 S3=`ecd7fc991489bb5c038239d8ee83f00eb83bc52d`；D2=`85be21205762f76eb71fdd2bffac849f0b568ff2`；D0=`7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`。
- D3 worktree 绝对路径：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01-rework-02`；外置 post-commit 目录：`/Applications/My_everything/dsh/project-flow/.scratch/next-phase-20261222/rework-02-postcommit/`。

## 只读 git 核验（亲自执行，2026-12-23 UTC）

| 检查 | 命令 | 结果 |
|---|---|---|
| D3 身份 | `git show -s --format='%H %P %s' 9d6c7d3…` | `9d6c7d3ead0242ed964a00d71bee16a720a009a3 ecd7fc991489bb5c038239d8ee83f00eb83bc52d PF-DUAL-SEAT-WORKFLOW-01-REWORK-02: fix C7 archive buffer and sync custody digest`（唯一父=S3） |
| D3 tree | `git rev-parse 9d6c7d3…^{tree}` | `2373e9e11c2cc502f2733a100f15b35ac250eb17` |
| D2/D0 祖先 | `git merge-base --is-ancestor D2 D3; echo $?` / 同 D0 | 均 exit 0 |
| 原分支 | `git rev-parse refs/heads/pf-dual-seat-workflow-01` | `7ecb548ac10778d6201ccdfc41cf11b5e23d5afc` = D0 |
| D3 未合入 main | `git merge-base --is-ancestor D3 main; echo $?` | exit 1 |
| D3 worktree | `git -C <D3W> rev-parse HEAD; git -C <D3W> status --porcelain=v1` | HEAD=D3；status 输出为空（0 行），exit 0 |
| D2 worktree | 同上 | HEAD=D2；status 输出为空（0 行） |
| main | `git rev-parse HEAD main; git status --porcelain=v1` | `2a3ec178…`（tree `99b3b24a…`）；审计写任何文件前 status 为空 |
| main/D3 时间 | `git show -s --format='%cI'` | main 21:21:12+0800；S3 21:21:14+0800；D3 21:30:42+0800（13:30:42Z） |
| 祖先链 | `git log --oneline --graph -8 D3` | D3→S3(ecd7fc9)→5667bda→D2(85be212)→…→D0(7ecb548) |

## 只读边界与写集

- 审计全程只写 allowed_paths：`docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.md` 与 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/**`。
- 审计开始（首个命令）main status 为空；审计运行结束后 main status 仅出现 `?? docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/`。D3/D2 worktree 在全部审计运行后仍 clean（status 0 行，HEAD 分别=D3/D2）。
- 未改 D3/D2/D0/main/旧证据/外置 post-commit，未运行 gate/merge/push/commit，未调用真实模型/网络/宿/凭据。
- 原始证据：`raw/c1-binding.log`、`raw/c1-binding.out.log`、`raw/c1-binding.exit`（exit=0）。

