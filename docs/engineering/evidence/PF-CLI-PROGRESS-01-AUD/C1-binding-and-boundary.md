# C1 · 派审对象绑定、祖先链、工作树与 CLI 入口边界

- 审计：PF-CLI-PROGRESS-01-AUD（独立只读 auditor-cli-progress-01）。
- Lead 绑定：D=`9594fc4d309aee813862b298e656c163a2f81bc0`；D^{tree}=`e2ba990ed14797d189740baf554208381080471a`；S=`2d3831d6f4eeb523e41fe1be91fdfbf9d9334698`；worktree=`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-progress-01`；AUD setup/base=S。
- 原始命令/输出：`logs/C1-binding-and-help.log`（本目录相对路径，下同）。

## 1. 独立 git 核验（只读）

| 检查 | 实跑结果 |
|---|---|
| main HEAD | `2d3831d6f4eeb523e41fe1be91fdfbf9d9334698`（= S） |
| D worktree HEAD | `9594fc4d309aee813862b298e656c163a2f81bc0`（= D） |
| D `HEAD^{tree}` | `e2ba990ed14797d189740baf554208381080471a`（= Lead 绑定 D tree） |
| D 唯一父 | `git rev-list --parents -n 1 HEAD` → `D S`（parent=S） |
| S 为 D 祖先 | `git merge-base --is-ancestor S D` exit=0 |
| D 尚未进 main | `git merge-base --is-ancestor D main` exit=1 |
| D 工作树 | `git status --porcelain=v1` 为空；branch=`pf-cli-progress-01` |
| main 起始工作树 | 审计开始前 clean；审计写自身 allowed 文件后仅新增 `docs/engineering/evidence/PF-CLI-PROGRESS-01-AUD/` |

## 2. CLI 入口与边界实跑（D worktree）

| 命令 | exit | stdout/stderr | 边界证据 |
|---|---|---|---|
| `node src/cli.ts help` | 0 | 305 行 / 0 字节 | 全局 USAGE 含 `flow progress ...`；Notes 列 read-only projection、never writes a progress file/never hardcodes task IDs |
| `node src/cli.ts help progress` | 0 | 30 行 / 0 字节 | 首部 `boundary: "read-only-progress-projection"`；`Read-only, offline... derived only from existing engineering artifacts`；`It never writes a progress file, never invents a status and never hardcodes a task ID; anything that cannot be proven is reported as unknown with an explicit reason.` |
| `node src/cli.ts progress --help` | 0 | 30 行 / 0 字节 | 同上 |
| `node src/cli.ts progress -h` | 0 | 30 行 / 0 字节 | 同上 |

- 四项均 exit 0、stderr 为空、输出相同 `PROGRESS_USAGE`。usage 还明示 exit 0/2 口径与 `--json` stdout 单行、stderr 空。
- 无 DSH UI/插件/MCP/人工假进度文件边界确认：C6 的 `git diff --name-status S D` 仅 28 个 allowed 文件（源码/测试/证据/回执），`plugin/**`、`skills/**` 与其它 DSH 集成路径零改动；I 节源码扫描确认两个 progress 源文件无 `progress.json/status.yaml` 等假进度文件名、无 `node:http/https/net`、无 fs 写入 API；核心模块无 fs/child_process 导入；命令层仅只读 fs 与 `git --no-optional-locks rev-parse HEAD`。见 `logs/C6-scope-and-diff-check.log` 与 `logs/C2-C3-C4-independent-harness.log`（I 节）。

## 3. 结论

- C1 met：绑定、D tree、父子血缘、main 未提前合入、D clean 与四个 help 入口实跑均符合；边界 marker 与只读/离线/不造假/不硬编码/不写假进度文件口径在 help 与源码中明示。