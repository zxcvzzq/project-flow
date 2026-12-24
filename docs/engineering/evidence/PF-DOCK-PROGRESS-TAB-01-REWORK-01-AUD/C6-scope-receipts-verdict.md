# C6 — 极窄写集、双侧机械自检与严格三选一结论

## 1. 写集与 git 检查（独立实跑，D 工作树只读）

命令：`git -c core.quotePath=false diff --name-status --no-renames S_REWORK D_REWORK`、`git diff --check S_REWORK D_REWORK`、`git diff --raw --no-renames S_REWORK D_REWORK`、`git diff --numstat S_REWORK D_REWORK`、`git status --porcelain=v1`。原始输出 `raw/C6-scope-raw.log`，匹配明细 `raw/C6-scope-verify.log`。

- 变更总数 **47**：`dsh-pf-route-config/src/progress-service.js` 1（source）、`dsh-pf-route-config/test/progress-service.test.mjs` 1（test）、`docs/engineering/plans/next-phase-20261224/DOCK-PROGRESS-TAB.md` 1（design-doc，满足 builder `doc_impact.update` 的 DOC-01）、`docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01/**` 43（builder evidence）、`docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01.md` 1（builder receipt）。全部匹配 builder task 的 5 类 `allowed_paths`。
- 机器校验：`OUTSIDE=[]`；`SYMLINKS=[]`；`NON_REGULAR_NEW_MODE=[]`（变更均 new mode `100644`）；`BINARY=[]`（numstat 无 `-\t-` 行）；`git diff --check` exit `0`；D 工作树 status 0 行；`SCOPE_VERIFY_EXIT=0`。没有新依赖文件（根/插件 `package.json`、`package-lock.json` 均未在变更名单）。

## 2. builder 侧机械自检独立复跑（cwd=D 工作树）

命令与原始输出（`raw/C6-builder-*.log` + `.exit`）：

| 命令 | exit | 关键字段 |
|---|---:|---|
| `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01.task.json --json` | 0 | `ok:true`, `errors:[]`, `warnings:[]` |
| `node src/cli.ts task preflight --task=...REWORK-01.task.json --json` | 0 | `ok:true` |
| `node src/cli.ts receipt check --task=...REWORK-01.task.json --receipt=...REWORK-01.md --json` | 0 | `ok:true`, `findings:[]` |
| `node src/cli.ts delivery check --task=...REWORK-01.task.json --receipt=...REWORK-01.md --base=b82064285cbe692f8e46b635f4a7bf4a5e12240c --json` | 0 | `ok:true`；DOC-01 通过 |
| `node src/cli.ts check-return --task=...REWORK-01.task.json --receipt=...REWORK-01.md --base=b82064285cbe692f8e46b635f4a7bf4a5e12240c --json` | 0 | `ok:true`, errors 0, warnings 1（CR-12，默认 `core.quotePath` 转义中文回执名误报未改） |

说明：`check-return` 的 CR-12 warning 是 git 默认 `core.quotePath` 对中文回执名的误报；本审计用 `git -c core.quotePath=false diff --name-status --no-renames S D` 独立确认该中文回执确为新增变更（名单独核）。不改变 exit 0。

## 3. 本审计自身机械自检（main 工作树，base=AUD setup）

base = `9e3c6346245bec38f0c134473cbb74cd91a10a4a`（main HEAD，AUD setup）。命令：

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.task.json --json` → exit **0**，`ok:true`, `role:auditor`, errors/warnings 空（`raw/C6-audit-task-validate.log`）。
- `node src/cli.ts receipt check --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.md --json` → exit **0**，`ok:true`, `findings:[]`（`raw/C6-audit-receipt-check.log`）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD.md --base=9e3c6346245bec38f0c134473cbb74cd91a10a4a --json` → exit **0**，`ok:true`, summary `errors:0, warnings:1`；唯一 warning 为 CR-12「declared in ## 变更文件 but not actually changed: 交付-PF-...AUD.md」（check-return 读取 actual 时排除回执自身；模板要求只读审计回执列自身，故保留并如实记录；审计后在 main 工作树共 67 个 untracked 审计输出（本回执 + 6 份证据说明 + 60 份 raw；`git status -uall`），evidence 目录 glob 匹配通过；`raw/C6-audit-check-return.log`、`.exit`、`.stderr` 为空）。
- 首次自检曾因说明句中用反引号书写 allowed_paths 被 `extractChangedPaths` 当作声明路径，报 CR-04 exit 1；已将说明改为不含反引号的中文表述并重跑以上三项，全部 exit 0；未改任何判据、任务包或判据覆盖。

说明：本审计 `## 变更文件` 列 `docs/engineering/evidence/PF-DOCK-PROGRESS-TAB-01-REWORK-01-AUD/**` 与回执自身两项，均在 AUD task allowed_paths 内。check-return 排除回执自身后，证据目录 glob 与实际 untracked 审计证据匹配；仅回执一项产生上述 warning。

## 4. 结论（严格三选一）

**ACCEPTED_WITH_LIMITATION**

C1–C6 每一判据均有本会话独立实跑的命令、退出码与落盘原件，未发现 P0/P1/P2。限制：真实 DSH 宿主重启与浏览器点击「进度」Tab 由 lead 在合并后另验，本审计未重启 DSH 亦未点 UI。本审计不执行 commit/push/gate/merge main，不评审计分；是否接受与后续处置由 lead 决定。
