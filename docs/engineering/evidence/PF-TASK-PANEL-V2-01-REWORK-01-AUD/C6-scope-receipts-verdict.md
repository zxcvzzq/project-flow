# C6 · 极窄写集、双侧机械自检与严格三选一结论

## 1. 返修写集（S_REWORK → D_REWORK）独立范围审计

命令：`node docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/scripts/c6-scope.mjs` → **exit 0**（`SCOPE_AUDIT_OK`）；原始输出 `logs/C6-scope.log`。

- `git -c core.quotePath=false diff --name-status --no-renames S D`：**changed_count=43**。
- builder 4 类 `allowed_paths`（取自 S 的 `PF-TASK-PANEL-V2-01-REWORK-01.task.json`）：`dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/test/progress-service.test.mjs`、`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/**`、`docs/engineering/tasks/交付-PF-TASK-PANEL-V2-01-REWORK-01.md`。
- 审计结果：`outside_allowed=[]`；`forbidden_hits=[]`；`code_and_receipt` 仅两个实现/测试文件（其余 40 个 builder 证据 + 1 回执）。
- 文件模式：42 × `100644` + 1 × `100755`（`docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01/C4-OP008-sampler.sh`，常规可执行脚本）；`symlink_or_submodule_entries=0`。
- `binary_entries=[]`；dependency/config（package.json/package-lock.json/tsconfig*.json）变更 0；`src_numstat=1 1`；`test_numstat=92 0`。
- `git diff --check S D` → **exit 0**，输出空。

## 2. builder 机械自检（独立复跑，cwd=D_REWORK worktree）

脚本 `scripts/c6-builder-mechanical.sh`；日志 `logs/C6-builder-mechanical.log`；结果：

| 命令 | exit | 结果 |
|---|---|---|
| `task validate --task=…REWORK-01.task.json --dir=D --role=builder --json` | 0 | `ok=true`，errors 0，warnings 0 |
| `task preflight … --role=builder --json` | 0 | `ok=true`，warnings 0 |
| `receipt check --task=… --receipt=交付-PF-TASK-PANEL-V2-01-REWORK-01.md --json` | 0 | `ok=true`，findings 0 |
| `delivery check --task=… --receipt=… --base=S_REWORK --dir=D --json` | 0 | `ok=true`，steps `taskValidate/receiptPreflight/checkReturn/gitDiffCheck`；仅 1 条预期 CR-12 warning（回执自身被 check-return actualChangedPaths 排除）；`post_status_entries=0` |

## 3. 本审计自身机械自检（main@3f2f8522b8ae550f96ee8d48b94f60bf9229a25f，tree 87fc0b71499e003bc97657b054b733480f1d60af）

脚本 `scripts/c6-audit-self.sh`；日志 `logs/C6-audit-self-*.log`：

| 命令 | exit | 结果 |
|---|---|---|
| `task validate --task=…REWORK-01-AUD.task.json --dir=/Applications/My_everything/dsh/project-flow --role=auditor --json` | 0 | `ok=true`，errors 0，warnings 0 |
| `task preflight … --role=auditor --json` | 0 | `ok=true`，warnings 0 |
| `receipt check --task=… --receipt=交付-PF-TASK-PANEL-V2-01-REWORK-01-AUD.md --json` | 0 | `ok=true`，findings 0 |
| `check-return --task=… --receipt=… --base=3f2f8522… --repo=/Applications/My_everything/dsh/project-flow --json` | 0 | `ok=true`，summary errors 0 / warnings 1（唯一 warning：CR-12 回执自身「declared but not actually changed」，属 check-return 按约定排除 receipt 的预期自引用警告） |

- `## 变更文件` 的列表项只有回执自身；同节括号说明中以 glob `docs/engineering/evidence/PF-TASK-PANEL-V2-01-REWORK-01-AUD/**` 声明全部 untracked 证据（在 allowed_paths 内），因此 check-return 不报「actual change not declared」。
- 初次自检曾报 receipt check 的 `SECTION_UNEXPECTED`（`## Criterion coverage` 不是该仓白名单标题）与 `DECISION_FIELD_MISSING`（需要决定缺六字段），以及 check-return 的 CR-05（`progress-service.js:191` 需仓库相对路径）与 CR-13；均为回执格式修正（未改判据/任务包），修正后全部 exit 0。

## 4. 严格三选一结论

- **结论：`ACCEPTED`**（任务书 C6 的 `ACCEPTED_WITH_LIMITATION` 按 lead 派单「严格三选一（ACCEPTED/CHANGES_REQUESTED/BLOCKED）」写作 `ACCEPTED` + 显式 limitation）。
- 依据：C1–C6 全部 met；唯一残余 `AUD-F-01`（P2，非阻断枚举判据）已列 Findings 与人工复核。
- **limitation（任务书 C6 原文要求）**：「真实 DSH 宿主重启后的视觉排版/深浅色对比度与浏览器点击联调尚未执行，留待 lead 合入后实测」。
- 其他 limitation：仅在 macOS（Bookie.local）/ Node v24.14.1 / npm 11.11.0 下离线复跑；未验证其它 OS/Node 版本；未 merge/gate/push（按只读角色禁止）。
