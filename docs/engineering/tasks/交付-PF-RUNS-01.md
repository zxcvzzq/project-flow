---
title: 交付记录 · PF-RUNS-01
doc_type: task
status: READY_FOR_REVIEW
owner: builder（PF-RUNS-01 子会话）
last_verified: 2026-12-02
verified_against: c3cbe25 + 未提交工作区
risk: L1
---

# 交付记录：PF-RUNS-01 只读查询 agent-runs 派单台账

## 一句话结果

新增只读命令 `flow runs`：读取 `docs/engineering/evidence/agent-runs.jsonl`，默认按 `at` 倒序（同一时间反转文件顺序）、`--limit` 默认 20，支持 `--task` / `--role` 精确过滤；台账缺失按空结果退出 0 并在 stderr 说明，坏行计入 `invalid` 并提示、不阻断，有效行按 `AgentRunEntry` 投影；人读输出与 `--json` 契约均已落地，7 条新测试先红后绿，`npm run check` 通过，未 commit/push。

## 变更文件

- `src/cli.ts`（新增 runs 分发、RUNS_USAGE、CLI help 命令清单与说明、runRuns / reportRunsInputError、parseArgs 错误 usage 映射）
- `src/commands/agent-runs.ts`（新建：台账路径、AgentRunEntry 投影校验、坏行计数、读取、--task/--role 过滤、倒序、limit、人读渲染）
- `tests/agent-runs.test.ts`（新建：7 条 CLI 级测试，覆盖无台账、正常读取/排序、过滤、limit、坏行、非法参数、JSON 契约、退出码）
- `README.md`（新增 runs 用法；状态行改为二十个命令并补 runs 说明）
- `docs/DESIGN.md`（§2.1 代码表、§5 命令契约表、新增 §5.18、§16 变更记录、§17.3 JSON 契约）
- `AGENTS.md`（派单台账段补 flow runs 只读查询；常用命令加一条）

未改任务包/任务书；未改 docs/kit 与 dsh-plugin；未 commit/push/跑 gate。回执自身不计入实际改动。

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| PR1 | 通过 | 读取路径复用 `src/commands/run.ts` 的 `AGENT_RUN_LOG_RELATIVE`；默认 `--limit=20`，`--limit` 走 `parseCount`，0 / -1 / 1.5 / abc 均 exit 2 并打印 `用法：flow runs`；默认按 `at` 降序，同一 `at` 按文件索引倒序；`--task` / `--role` 精确匹配且可组合；台账缺失时人类与 JSON 都 exit 0，stderr 打印“未找到派单台账：<绝对路径>”。测试②③④⑥覆盖，仓库本机无台账时实测 exit 0。 |
| PR2 | 通过 | 空行跳过且不计 invalid；非 JSON、缺 `schemaVersion`、`attempt` 为字符串三类坏行都只增加 `invalid` 并打印“警告：派单台账有 N 行无法解析，已跳过。”，不崩溃；有效行按 `AgentRunEntry` 重新构造，额外字段丢弃，`reviewer` 仅有值时带出，坏行不会进入 `records`。测试⑤验证 3 个坏行 + 1 个有效行时 `invalid=3`、`records` 仅 1 条且 `extra` 字段被丢弃。 |
| PR3 | 通过 | 人读每行含 `runId`、`taskId`、`role`、`profile`、`model`、`executor`、`attempt`、`exitCode`，`failure` 非 `none` 时追加、`reviewer` 有值时追加，另带 `at`；`--json` 恰好 `{schemaVersion:1,ok:true,path,total,invalid,records}`，`records` 为 `AgentRunEntry` 投影，`total` 是过滤后（截断前）命中数；退出码 0/2。测试②④⑤⑥与实测 `runs --json` 覆盖。 |
| PR4 | 通过 | 新增 7 条测试覆盖无台账、正常读取与默认倒序、按 task/role 过滤、limit、坏行、非法 limit、`--json` 契约与 CLI 退出码；实现前 7 条全红（exit 1，`未知命令：runs`），实现后 7 条全绿（exit 0）。证据见“验证证据”的先红/后绿。 |
| PR5 | 通过 | README、`docs/DESIGN.md`、`AGENTS.md` 与 CLI help 均已同步 `runs`（命令表、契约、台账段、常用命令）；`npm run check` exit 0；`node src/cli.ts doc check --dir=.` 与 `npm run docs:check` 均 exit 0；`git status` 显示未提交，HEAD 仍为 `c3cbe25`。 |

## 验证证据

### 先红（实现前）

- `node --test tests/agent-runs.test.ts` → **exit 1**，`tests 7 / pass 0 / fail 7`；7 条均因 `未知命令：runs` 失败，CLI 输出全量 usage。日志保留在 `/tmp/agent-runs-red.log`，复核时可重跑 `grep -E '^(✖|ℹ (pass|fail))' /tmp/agent-runs-red.log`。

### 后绿（实现后）

- `node --test tests/agent-runs.test.ts` → **exit 0**，`tests 7 / pass 7 / fail 0`。
- `npm run check` → **exit 0**（`tsc --noEmit` + `node --test tests/*.test.ts` 全部通过）。
- `node src/cli.ts help | grep -A1 'flow runs'` → **exit 0**，输出 `flow runs [--dir=<项目目录>] [--task=<任务ID>] [--role=<角色>] [--limit=20] [--json]`。
- `node src/cli.ts runs --limit=2`（本仓库，无台账）→ **exit 0**，stdout `派单台账为空或没有匹配记录`，stderr `未找到派单台账：/Applications/My_everything/dsh/project-flow/docs/engineering/evidence/agent-runs.jsonl（先跑 flow run 生成台账，或检查 --dir）。`
- `node src/cli.ts runs --task=PF-RUNS-01 --json`（本仓库，无台账）→ **exit 0**，stdout `{"schemaVersion":1,"ok":true,"path":"/Applications/My_everything/dsh/project-flow/docs/engineering/evidence/agent-runs.jsonl","total":0,"invalid":0,"records":[]}`。
- `node src/cli.ts doc check --dir=.` → **exit 0**，`checked=6 errors=0`。
- `npm run docs:check` → **exit 0**，`文档校验通过（启动包 v4.6，工具 0.1.0）。`
- `git log -1 --format=%H` → `c3cbe25…`；`git status --porcelain` 显示上述 6 个文件为修改/新增，未 commit、未 push。

### 回执自检

- `node src/cli.ts check-return --task docs/engineering/tasks/PF-RUNS-01.task.json --receipt docs/engineering/tasks/交付-PF-RUNS-01.md`（不带 `--base`）→ **exit 0**，`errors=0 warnings=0`；stderr 提示“警告：未提供 --base，越界检查仅基于回执声明；实际改动可能漏报（范围受限）。”
- 同命令加 `--base c3cbe25` → **exit 1**，`errors=4`，CR-12 点名 4 个未在 `## 变更文件` 声明的未跟踪文件：`docs/engineering/tasks/PF-RUNS-01-AUDIT.task.json`、`docs/engineering/tasks/PF-RUNS-01.task.json`、`docs/engineering/tasks/任务书-PF-RUNS-01-AUDIT.md`、`docs/engineering/tasks/任务书-PF-RUNS-01.md`。其中 `PF-RUNS-01.task.json` 与 `任务书-PF-RUNS-01.md` 在 `allowed_paths`，另外两个不在；四者均非本任务改动，见“未验证”。

## 未验证

- **`check-return --base c3cbe25` 受工作区无关未跟踪文件影响**：本任务开工时任务包/任务书尚未提交，执行期间又出现另一任务的 `docs/engineering/tasks/PF-RUNS-01-AUDIT.task.json` 与 `任务书-PF-RUNS-01-AUDIT.md`（不在本任务允许路径）。`--base` 会把 `git status --porcelain -uall` 的全部未跟踪文件算作实际改动，因此 CR-12 点名 4 个文件、exit 1：`PF-RUNS-01.task.json` 与 `任务书-PF-RUNS-01.md` 在 `allowed_paths`（setup，非本任务改动），`PF-RUNS-01-AUDIT.task.json` 与 `任务书-PF-RUNS-01-AUDIT.md` 不在；本任务无权删除、移动或声明它们。需要 reviewer 先提交 setup baseline，或清理并发任务文件后，在干净基线上重跑 `check-return --base`。
- 未用真实历史 `agent-runs.jsonl` 做人工长列表/混合坏行抽查：仓库本机当前没有该台账，测试使用合成夹具；坏行三类（非 JSON、缺 `schemaVersion`、字段类型不符）已覆盖，但更多字段级变体（如 `reviewer` 为空串、`durationMs` 为负数）只由投影校验保证，未有独立用例。
- 未在 Windows/Linux 实机验证：仅 macOS 临时目录；路径使用 `node:path`，换行按 `\r?\n` 切分，CRLF 台账未单独造夹具。
- 未跑真实 `gate`（任务边界不要求）；未做跨项目聚合、Web/UI、常驻查询服务（非目标）。

## 自决记录

- 复用 `src/commands/run.ts` 的 `AGENT_RUN_LOG_RELATIVE` 与 `AgentRunEntry` 类型，不复制路径/字段：台账只有一个写者，查询层跟随写入侧，避免两处漂移。
- 校验采用严格投影而非宽松透传：缺字段、类型不符、`failure` 不在四值内都记为坏行；额外字段丢弃，防止把非契约字段透给 JSON 使用者。
- 同一 `at` 的“文件顺序反转”用读入索引实现，不依赖稳定排序的隐式行为；默认 limit=20 与 `flow log` 一致。
- `--json` 的 `total` 取过滤后、截断前的数量，`records` 取截断后；这样调用方既能知道命中总数，也能判断是否被 limit 截断。
- 未把 setup 的任务包/任务书列进 `## 变更文件`：它们不是本任务改动；若 reviewer 认为应按 DOCSYS-02 先例声明 setup 文件，可在提交基线时统一处理。

## 需要人工复核

- 批次基线：`c3cbe25` 未包含 `PF-RUNS-01.task.json` / `任务书-PF-RUNS-01.md`，且工作区出现并发的 `PF-RUNS-01-AUDIT` 未跟踪文件；请决定先提交 setup 还是清理并发文件后重跑 `check-return --base`。
- 人读输出除 PR3 要求字段外还带 `at`，`reviewer` 仅在存在时显示；如要求固定列顺序/固定显示 `reviewer=-`，需要再调。
- `--task` / `--role` 为空串按用法错误 exit 2；如希望空串等同未提供，需要明确口径。

## 经验系统交付检查

- 检索记录：项目库 `lesson suggest --tag=dispatch` 无命中；通用库无命中（见任务包 `experience.note`）。
- 采用：无候选可采纳；按现有 `run-log` / `run` 的只读查询与命令层风格实现，保持零依赖、不写台账。
- 未采用：无。
- 新增：无新增。

## 本次发现

无。
