# C1 · 纯核心、只读命令模块、src/cli.ts 最小接线与错误契约

- 任务：PF-CLI-PROGRESS-01（builder）；冻结基线 S = `2d3831d6f4eeb523e41fe1be91fdfbf9d9334698`；工作树 `.worktrees/pf-cli-progress-01`。
- 交接口径：`docs/engineering/plans/next-phase-20261224/PLAN.md` §2.1（CLI 接口、旗标、退出码与 JSON 信封）。

## 新增模块与导出

| 路径 | 角色 | 关键导出 |
|---|---|---|
| `src/core/progress.ts` | 纯投影核心；不 import `node:fs` / `node:child_process` / 网络，也不读墙钟 | `extractTaskRefsFromPlanText`、`planDirDate`、`selectAutoPlanCandidate`、`buildPassRate`、`projectProgress`、`renderProgressText` 及完整报告类型 |
| `src/commands/progress.ts` | 只读命令层：实读文件、strict UTF-8 校验、只读 git HEAD、调用核心 | `PROGRESS_USAGE` (L35)、`ProgressInputError` (L68)、`buildProgressReport(options)` (L573)、`runProgress(argv)` (L616) |

- 核心只复用既有纯解析口径：`parseFrontMatter`、`parseReceipt`、`parseAgentRunLedgerText`、`parseProvableVersionDate`（全部只读，未修改这些文件）。
- 未新增人工维护的 progress 文件、未新增依赖、未新增 MCP 工具/定时器/宿主调用。

## src/cli.ts 最小接线（13 行新增、0 行删除）

`git diff --numstat 2d3831d6f4eeb523e41fe1be91fdfbf9d9334698 -- src/cli.ts` → `13  0  src/cli.ts`。

- `src/cli.ts:164`：`import { PROGRESS_USAGE, runProgress } from './commands/progress.ts';`
- `src/cli.ts:364`：USAGE 新增一行 `flow progress ...`（既有 usage 行未改）。
- `src/cli.ts:590-593`：Notes 新增 `progress` 说明（既有 Notes 未改）。
- `src/cli.ts:3745-3748`：`help progress` / `--help progress` / `-h progress` 快捷分支，输出 `PROGRESS_USAGE`、exit 0。
- `src/cli.ts:3764-3765`：`case 'progress': return runProgress(rest);`
- `src/cli.ts:3864`：`if (command === 'progress') fail(error.message, PROGRESS_USAGE);`（parseArgs 回退）。

未触碰 `brief/dispatch/run/managed-job` 等被禁命令；未改任何既有 USAGE 文案、退出码或逻辑。

## 参数与退出码

`flow progress [--dir=<dir>] [--plan=<file-or-dir> | --tasks=<ID[,ID]>] [--review-scope=all|plan] [--review-limit=<n>] [--json]`
以及 `flow progress --help|-h`、`flow help progress`。

- exit 0：合法只读投影（`plan.state`/`passRate.state` 可为 unknown/partial；changes_requested/blocked 是观测值）与 help。
- exit 2：未知旗标、重复旗标、空值、位置参数、`--plan`+`--tasks` 同传、非法 `--review-limit`/`--review-scope`/`--tasks` ID、`--dir` 缺失/不可读/非目录、显式 `--plan` 缺失/不可读/非 UTF-8/非普通文件、显式 `--tasks` 缺 `.task.json`。
- `--json` 成功或错误均为 stdout 单行 JSON：`{schemaVersion:1, ok, command:"progress", boundary:"read-only-progress-projection", ...}`；错误为 `{..., ok:false, error:{code,message}}`；**stderr 严格为空**（OP-002）；非阻断诊断一律进 `diagnostics[]`（plan unknown 等也是报告字段）。
- 人类模式错误只写 stderr，不写 stdout，不打印 stack trace。

## 机械验证（均在 `tests/progress.test.ts`，36 tests 全绿）

- `C1: --help, -h and flow help progress print the frozen usage and exit 0`：三条 help 路径 + `flow --help progress` 均 exit 0、stderr 空、等于 `PROGRESS_USAGE`；`flow help` 的新行与 Notes 可发现。
- `C4: real CLI subprocess lifecycle ...`：真实 `node src/cli.ts progress --json` 子进程贯穿 0/6 → 6/6，并断言每步 stderr 为空。
- `C1/L-001: programmatic buildProgressReport equals the CLI JSON for the same tree`：同一目录树 CLI 与程序化入口 JSON 深相等。
- `C1: text mode prints a human summary while --json stdout parses as one envelope`。
- `C1 negative: all usage faults exit 2 with a clean one-line JSON error envelope`：17 个 usage 用例（未知/重复 flag、缺值/空值、位置参数、plan+tasks 互斥、非法 limit/scope/task id）全部 exit 2、stdout 单行 JSON、stderr 空、无 stack。
- `C1 negative: missing/unreadable/non-directory --dir, bad --plan and missing explicit task package exit 2`：缺失/非目录/不可读 `--dir`、缺失/非 UTF-8/无 README+PLAN 的显式 `--plan`、显式 `--tasks` 缺包，全部 exit 2；另验证人类模式错误无 stack。

## 原始证据 / 日志

- 测试日志：`logs/C4-green-after-impl.log`（exit 0；tests 36 / pass 36 / fail 0 / duration_ms 18522.85725）、`logs/C4-targeted-regression.log`（221/221）、`logs/C4-full-check.log`（2695/2695）、`logs/C4-typecheck.log`、`logs/C4-docs-check.log`。
- 真实冒烟：`C4: real repository smoke ...` 用例；见 `C4-tests-and-full-check.md` 与 `C2-plan-and-task-projection.md`。
