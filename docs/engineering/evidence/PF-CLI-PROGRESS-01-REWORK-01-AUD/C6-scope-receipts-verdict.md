# C6 · 写集纯净、双侧机械自检与严格三选一结论

## 1. Builder 写集与 diff 纯净（独立实跑）

日志：`logs/C6-scope-and-diff.log`。

- `git -c core.quotePath=false diff --name-status --no-renames S_REWORK D_REWORK`：**59** 文件（1 个 test + 57 builder 证据 + 1 回执）；`outside_allowed=[]`；`tests_changed=['tests/eval-matrix.test.ts']`；`src/**`、`tests/progress.test.ts` diff **0** 行；其它测试文件 **0**；`package.json`/`package-lock.json` 无 diff。
- `git diff --check S_REWORK D_REWORK` → **exit 0**；`git diff --summary` 无模式变更（仅 create mode 100644 / 修改 100644）；`git diff --numstat` 无 binary（`- -` 0）；changed paths 在 D 树无 120000 symlink；无 rename。
- builder 回执 `## 变更文件` 共 58 项，与 `git diff --name-only S D`（排除回执自身）**完全一致**，无缺/无多/无重复，且全部在 REWORK 三类 allowed（`tests/eval-matrix.test.ts`、`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/**`、回执）；见 `logs/C6-builder-receipt-filelist.log`。

## 2. Builder 机械自检复跑（D worktree）

日志：`logs/C6-builder-mechanical-checks.log`。全部 exit 0：

| 命令 | exit | 关键结果 |
|---|---|---|
| `node src/cli.ts task validate --task=…REWORK-01.task.json --json` | 0 | `ok:true`, errors[] warnings[] |
| `node src/cli.ts task preflight --task=…REWORK-01.task.json --json` | 0 | `ok:true`, task-preflight authoring passed / findings[] |
| `node src/cli.ts receipt check --task=… --receipt=…REWORK-01.md --json` | 0 | `ok:true`, findings[] |
| `node src/cli.ts delivery check --task=… --receipt=… --base=8b44… --json` | 0 | `ok:true`, head=D `ae3486…`, worktreeDirty false, steps 全 passed, checkReturn errors0 warnings0 |
| `node src/cli.ts check-return --task=… --receipt=… --base=8b44… --json` | 0 | `ok:true`, errors0 warnings0 |

- 复跑后 worktree `git status --porcelain` 为空（仍 clean）。

## 3. AUD 自身机械自检（base = af133819f91e3507374043e1e46fc83fd40426df）

日志：`logs/C6-aud-task-validate.log`、`logs/C6-aud-receipt-check.log`、`logs/C6-aud-check-return.log`。全部 **exit 0**：

- `task validate`：`ok:true`, errors[] warnings[]，id=`PF-CLI-PROGRESS-01-REWORK-01-AUD`，role=auditor，base=af13381…。
- `receipt check`：`ok:true`, findings[]（仅机械预检，不替代语义审计）。
- `check-return`：`ok:true`, **errors 0**；warnings 1 = `CR-12` “declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01-AUD.md`”。原因：check-return 比较时排除回执自身（`readActualChangedPaths` 过滤 receiptPath），而 read-only audit 要求回执在 `## 变更文件` 自列（与前序 AUD 回执同样只有该 self-listed warning）；其余 64 个 evidence 文件均已实际改动/未跟踪并由声明覆盖。无未声明的 actual path，无其它 CR error。
- 审计写集：main 检出只新增 `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01-AUD.md` 与此证据目录；无其它 tracked 文件改动，main HEAD 仍 `af13381…`。worktree 未写、保持 clean。

## 4. 严格三选一与限制

**结论：`ACCEPTED_WITH_LIMITATION`**。C1–C6 全部 met；F-01 已由独立干净 D_REWORK 树 OP-008 全量 `npm run check` exit 0（2695/2695）关闭。

限制（全部披露）：
1. 仅离线 CLI 返修边界：未调用真实模型/网络/DSH 宿主/GenUI/凭据/新依赖；相关集成路径未验证。
2. 仅 macOS + Node v24.14.1/npm 11.11.0 实测；未覆盖 Linux/Windows/其它 Node 版本/异常慢主机。test fixture 仍依赖 5000ms wall-clock 余量；eager marker 初始值为占位 stdin 字段（REWORK C2 允许，only timeout 测试启用）。
3. builder C4 全量是提交前 final-content 快照（REWORK C4 允许，pre-ps 日志证明 test sha 与 D 相同）；builder 未提交后重跑。本审计在干净 D_REWORK 树独立跑了一次完整 exit 0（C5），但未做多次提交后全量，也未执行 gate/merge/push；后续由 lead 决定。
4. F-AUD-01（P2）builder C4 文档一处“全部为 staged/无未跟踪杂物”措辞与自引日志（29 staged + 1 untracked C4-pre-ps 日志）不精确；不阻断、不影响实测。

## 证据

- `logs/C6-scope-and-diff.log`、`logs/C6-builder-receipt-filelist.log`、`logs/C6-builder-mechanical-checks.log`、`logs/C6-aud-task-validate.log`、`logs/C6-aud-receipt-check.log`、`logs/C6-aud-check-return.log`
- `logs/C4-builder-evidence-integrity.log`、`logs/C5-*`、`logs/C2-*`、`logs/C3-*`
- 回执 `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01-AUD.md`
