# C6 · 写集纯净、双侧机械自检与严格三选一结论

## 1. 相对 S 的写集（独立只读 git）

- 命令：`git -c core.quotePath=false diff --name-status --no-renames S D`；日志 `logs/C6-scope-and-diff-check.log`。
- 共 **28 个文件**：4 个实现/测试文件（新增 `src/core/progress.ts`、`src/commands/progress.ts`、`tests/progress.test.ts`；修改 `src/cli.ts` +13/-0）+ 23 个 builder 证据文件 + 1 个 builder 回执（清单在日志完整列出）。
- 全部落在 `PF-CLI-PROGRESS-01` allowed_paths 六类内：`outside_allowed=[]`；`scope_check=PASS`。
- `git diff --check S D` → **exit 0**（无输出）。`git diff --raw` old/new modes：新文件 100644，`src/cli.ts` 100755→100755（无模式变化）。`changed_symlinks=[]`、`binary_entries=[]`、`changed_files_with_nul=[]`。
- 保护路径 diff 均为空：`package.json`、`package-lock.json`、`plugin`、`skills`、`src/core/project-status.ts`、`tests/cli.test.ts`；无新增依赖/锁文件/二进制/符号链接/既有核心或旧测试改动。

## 2. builder 回执机械自检复跑（在最终 D 树）

日志均在 `logs/`，全部真实 exit 0：

| 命令 | exit | 关键结果 | 日志 |
|---|---|---|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --json` | 0 | `ok:true`, errors=[], warnings=[] | `C6-builder-task-validate.log` |
| `node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --json` | 0 | `ok:true`, authoring passed, findings=[], warnings=[] | `C6-builder-task-preflight.log` |
| `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md --json` | 0 | `ok:true`, findings=[] | `C6-builder-receipt-check.log` |
| `node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md --base=S --json` | 0 | `ok:true`, base=S, head=D, `worktreeDirty:false`, skipped=[], warnings=[], taskValidate/receiptPreflight/checkReturn/gitDiffCheck 均 passed | `C6-builder-delivery-check.log` |
| `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-PROGRESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01.md --base=S --json` | 0 | `ok:true`, errors 0, warnings 0 | `C6-builder-check-return.log` |

说明：builder 自存原始 delivery-check 日志为提交前（taskValidate head=bb8b…，worktreeDirty=true）；本次复跑在最终 D 上（head=D、worktreeDirty=false），结果同为 exit 0。

## 3. 审计自身的机械自检

在 main（HEAD=S，写本审计回执与 evidence 后）实跑，命令与结果：

| 命令 | exit | 关键结果 | 日志 |
|---|---|---|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-PROGRESS-01-AUD.task.json --json` | 0 | `ok:true`, errors=[], warnings=[] | `C6-aud-task-validate.log` |
| `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CLI-PROGRESS-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-AUD.md --json` | 0 | `ok:true`, findings=[] | `C6-aud-receipt-check.log` |
| `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-PROGRESS-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-AUD.md --base=S --json` | 0 | `ok:true`, errors 0, warnings 1（仅 CR-12 warning：自列回执路径不在 actual diff，属 check-return 既有自指提示） | `C6-aud-check-return.log` |

## 4. 结论

- 本审计自身机械自检：`task validate` exit0（errors[]/warnings[]）；`receipt check` exit0（findings[]）；`check-return --base=S` exit0（errors 0 / warnings 1，仅 CR-12 提示 `## 变更文件` 自列回执路径不在 actual diff——check-return actual 路径排除回执自身，属既有自指 warning，不是未声明改动）。分项原始输出见 `logs/C6-aud-*.log`。
- 最终状态复核：main HEAD=`2d3831d6…`（=S），仅本任务 allowed 的新增证据 55 文件 + 回执 1 文件（untracked），无 tracked 修改；D HEAD=`9594fc4d…`、tree=`e2ba990e…`、`git status --porcelain -uall` 为空（clean），D 未被本次审计修改。
- C6 met（程序口径）：写集纯净、builder 机械检查全 0，本审计只写 allowed 回执与 evidence；按严格三选一规则给出 **CHANGES_REQUESTED**（因 C5 的全量门禁失败，P1 F-01）。