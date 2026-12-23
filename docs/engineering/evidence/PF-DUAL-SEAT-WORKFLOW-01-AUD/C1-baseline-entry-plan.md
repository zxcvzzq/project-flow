# C1 独立证据 · 基线、入口、plan 合同与旧行为不变

## 审阅基线（只读）

- main 工作树 HEAD=`cb6acd4a5d7f578b1b66e41b006539bb1487eb47`（AUD setup/base，未改）。
- 被审 D=`.worktrees/pf-dual-seat-workflow-01` HEAD=`7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`，唯一父 S=`ab1b87087837b06501fe323f6a2ffdcd9870467a`（`git rev-parse D^`），提交数 1，tree=`f35d86cad16dd64ee7ecd7a7d16488dd4a574fcc`；审阅开始 `git status --porcelain` 0 行。
- `git -c core.quotePath=false diff --name-status --no-renames S D`：23 路径（A×22 + M `src/cli.ts`），见 C6。
- 读 D 回执 `交付-PF-DUAL-SEAT-WORKFLOW-01.md`（status=READY_FOR_REVIEW）、原任务包 C1–C6、任务书、`src/cli.ts` diff（仅 import / usage 3 行 / help dual-seat / case 注册 / usage 映射，共 +12 行）。

## help / 入口可发现性（实跑，cwd=D，argv=`node src/cli.ts ...`）

- `help` → exit0；`raw/c1-help.txt`。相对 main 输出的唯一差异是新增 3 行 dual-seat usage/说明（`raw/c1-old-behavior-summary.json`，`onlyA:[]`）。
- `help dual-seat` → exit0，`raw/c1-help-dual-seat.txt`；`dual-seat --help`（`raw/c1-dual-seat-help.txt`）同文；`dual-seat run --help`（`raw/c1-run-help.txt`）、`dual-seat status --help`（`raw/c1-status-help.txt`）。帮助明确写出：隔离是路径/进程/角色能力层、非 OS 沙箱，不能阻止 chmod/读取 clone 外/宿主操作；真实模型、网络、签名、并发用户、自动重试不在 MVP。
- 帮助写明 run exit 0/1/2 语义、status 读到持久化状态即 exit0（含 failed），缺/坏 state exit2。

## plan 负例与预检输入负例（独立脚本，不依赖 builder 测试）

脚本：`scripts/audit-lib.mjs`（自建临时 git seed → clone builder，临时 task/book/models，fake node executor）、`scripts/audit-negatives.mjs`。运行：`AUDIT_D_CLI=<D>/src/cli.ts node scripts/audit-negatives.mjs`，结果 `raw/audit-negatives.json`。

- plan 级 15 例（`results.plan`）：bad-json→`invalid_plan_json`；missing-field/unknown-field/schema-version-2/wrong-kind/bad-sha-upper/bad-sha-short/relative-workdir/relative-task/missing-task-file/task-path-is-dir/empty-seat-id/same-seat-id/missing-workflow-id/builder-not-object→`invalid_plan`。全部 exit=2，`ok:false`，无 stack，state-dir 不存在，executor 事件 0。
- 预检级 15 例（`results.preflight`，均 exit=2、稳定 code、无 stack、state-dir 不存在、events=0）：builder_workdir_missing、builder_workdir_not_git、builder_head_mismatch、builder_workdir_dirty、builder_workdir_not_directory（symlink builder.workdir）、builder_workdir_root_mismatch（子目录）、reviewer_workdir_exists、reviewer_workdir_parent_missing（父不存在/父为文件两例）、workdir_overlap（reviewer 在 builder 内）、state_dir_inside_workdir、state_dir_exists（既有目录为空、未写 state.json、无进程）、builder_role_invalid、reviewer_role_invalid、task_id_not_distinct、builder_task_invalid。`raw/audit-negatives.json` preflight 全部 `codeMatches:true`。
- 未知子命令/flag：`raw/c1-unknown-subcommand.txt`（`unknown_subcommand` exit2）、`raw/c1-unknown-flag.txt`（`usage` exit2），JSON 均 `ok:false` + `error.code/message` 无 stack。

## JSON 合同

- run 成功 stdout（`raw/audit-scenarios.json` success）：含 schemaVersion:1、ok:true、command:"run"、workflowId、status:"completed"、phase:"done"、statePath、baseSha、reviewDecision、builder、reviewer、seatsBySeatId、handoff、protectedBaseline。
- dry-run（`raw/audit-negatives.json` dryRun）：exit0、ok:true、status:"dry_run"、dryRun:true，state-dir 未创建、events 文件未创建、flowHome 目录为空（无 ledger），预览含两席摘要。
- 错误 JSON（`error.code/message/ok:false/command/workflowId/status/statePath/builder:null/reviewer:null/seatsBySeatId:{}`）见 plan/preflight 原始输出；`noStack:true`。

## --models 透传与默认

- 透传：把 cwd 下默认 `models.json` 故意写坏，另写合法 `models-alt.json` 并 `--models=<alt>` → D 仍 exit0 completed，两席 state.model=`builder-model`/`reviewer-model`（`raw/audit-negatives.json` models）。证明 `--models` 而非默认文件被 runTask 使用。
- 省略：fixture 仅 root/models.json，不带 `--models`：`success_no_models_flag` exit0 completed（`raw/audit-scenarios.json`），沿用 flow run 默认解析。
- 源码：`src/commands/dual-seat.ts:617`、`:745` 将 modelsPath 原样放入 runTask 选项；`:1031` 传 `process.cwd()`。

## status 只读与退出码

- completed：status exit0 ok:true command:status，state 字节 sha 前后相同（`status_completed.stateBytesUnchanged:true`）。
- failed：status exit0 ok:true status:"failed"，带 error{code,message}，state 字节前后相同（`status_failed`）。帮助与回执已写明该自决；原 C3 仅约束 run 退出码，未发现反合同要求。
- 缺 state → exit2 `state_not_found`；坏 JSON / 错 shape → exit2 `state_invalid`；均无 stack（`status_missing_corrupt`）。
- 同 state-dir 重跑：exit2 `state_dir_exists`，旧 state 字节不变、无新事件（`rerun_same_state_dir`、`rerun_failed_state`）。

## 旧行为不变（main vs D 同输入只读对比）

脚本 `scripts/c1-old-behavior.mjs`，结果 `raw/c1-old-behavior.json` + 摘要 `raw/c1-old-behavior-summary.json`：

- `task validate --task=…PF-DUAL-SEAT-WORKFLOW-01.task.json --json`：main/D 均 exit0，stdout 逐字节相同（sha 69b6eca2…），stderr 同。
- `dispatch --task=…PF-DUAL-SEAT-WORKFLOW-01.task.json`：main/D 均 exit0，stdout 逐字节相同。
- role-view 错误路径（`dispatch --prompt-format=role-view --json`，缺合同）：均 exit2，唯一差异是随机 runId。
- `run --task=… --dry-run --json`：因 D 有交付回执而 main 无、且 D 无 models.json，直接用两树比较环境不同；改为同一临时 git fixture（复制同一 task/book/models，main/D 各自 CLI 以 `--dir=<temp> --models=<temp>` 运行）：均 exit0，除随机 runId 外 JSON 深相等（ok/delivered/profile/model/selection/attempts/checkReturn 计划等）。
- `help`：仅新增 dual-seat 三行；`src/cli.ts` diff 无其它行为改动；`run.ts/dispatch.ts/check-return.ts` 等均未改（C6）。

## 结论

C1 met。入口、plan 严格校验、退出码/无 stack/零写负例、dry-run/status 只读、--models 透传与旧命令对比均有独立实跑证据。限制：旧行为对比只覆盖列出的入口与 fixture，未做真实模型/网络。
