# C1 基线绑定、分支拓扑与唯一交付提交 D3

- 任务：PF-DUAL-SEAT-WORKFLOW-01-REWORK-02（只修 F3/P1 与 F4/P2，不重开 F1/F2）。
- 施工 worktree：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01-rework-02`，分支 `pf-dual-seat-workflow-01-rework-02`。
- 初始冻结基线为旧 S3=`5667bda1395623d82b84e71ebe199f9e46d55d79`（父 D2=`85be21205762f76eb71fdd2bffac849f0b568ff2`）。施工中因 F3 修复必然改变 `tests/fixed-layout.test.ts` 字节、触发不在原 allowed_paths 的 `tests/fixed-layout-custody.test.ts:748` 冻结摘要，按红线停报 BLOCKED（历史记录保留于 `BLOCKED-scope-custody-digest.md`），未改 custody、未提交。
- Lead 裁决最小扩权后，新冻结合同提交 **S3b=`ecd7fc991489bb5c038239d8ee83f00eb83bc52d`** 落在当前分支，父=旧 S3=`5667bda1395623d82b84e71ebe199f9e46d55d79`；新 allowed_paths 含 `tests/fixed-layout.test.ts`、`tests/fixed-layout-custody.test.ts`、REWORK-02 evidence/** 与本回执。本任务从 S3b 继续，保留已完成的 buffer 修改、全部旧日志/manifests 与 BLOCKED 事实不删。
- 只读核验：`git rev-parse HEAD`=`ecd7fc991489bb5c038239d8ee83f00eb83bc52d`；S3b 继承 D2=`85be21205762f76eb71fdd2bffac849f0b568ff2` 且 D0=`7ecb548ac10778d6201ccdfc41cf11b5e23d5afc` 为祖先（`git merge-base --is-ancestor` 皆 yes）；原分支 `pf-dual-seat-workflow-01` 仍指 D0=`7ecb548...`；D2/D0/旧分支/旧证据未改；未 push/gate/merge/改 main。
- 唯一交付提交 D3：分支 HEAD，唯一父=S3b（由 `git rev-parse HEAD^` 核对），无第二提交；D3 之后不再修改任何受跟踪文件，最终树 post-commit 证明外置。D3 内且仅内含：`tests/fixed-layout.test.ts` 的 C7 buffer 最小修改、`tests/fixed-layout-custody.test.ts` 第 748 行迁移摘要常量同步、`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**` 与 `docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md`。
- 提交后工作树 `git status --porcelain -uall` 为空（tracked/untracked 全 clean）；范围/`git diff --check`/符号链接/二进制检查见 C6。
