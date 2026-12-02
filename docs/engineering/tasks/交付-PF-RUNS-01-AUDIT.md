---
title: 审核回执 · PF-RUNS-01-AUDIT
doc_type: task
status: AUDITED
owner: auditor（PF-RUNS-01-AUDIT 子会话）
last_verified: 2026-12-02
verified_against: d4db6bc（PF-RUNS-01 交付提交；setup 基线 d693091）
risk: L1
---

# 审核回执：PF-RUNS-01 只读查询命令

## 一句话结果

独立复核 PF-RUNS-01：PR1–PR5 全部有可复跑证据成立，7 条新测试先红后绿、`npm run check`（604 条）全绿；交付可接受，另有 4 条 P2 边界/文档/追溯问题不阻断本批结论。

## 审核结论

ACCEPTED —— PR1–PR5 逐条有独立复跑证据，未发现 P0/P1 缺陷；P2 项不影响本批验收，建议后续修正。

## 判据覆盖

### 被审对象 PF-RUNS-01 判据

| 判据 | 结论 | 独立证据 |
|---|---|---|
| PR1 | PASS | 在 `/tmp/pf-runs-audit.VZV3uz` 造合成台账复跑：无台账 exit 0 且 stderr 输出“未找到派单台账：<path>”；默认按 `at` 倒序、同一 `at` 后者在前（same-second → same-first）；`--task` / `--role` 精确且可组合；`--limit` 默认 20、`--limit=2` 截断；`0` / `-1` / `1.5` / `abc` / 超大整数均 exit 2 并打印 `用法：flow runs`。 |
| PR2 | PASS | 合成台账含 4 类坏行（非 JSON、缺 `schemaVersion`、`attempt` 为字符串、`failure` 不在四值内），结果 `invalid=4`、`records` 只含 4 条有效行，stderr 输出“警告：派单台账有 4 行无法解析，已跳过。”，exit 0；额外字段 `extra` 被投影丢弃。另验 `reviewer` 空串、`durationMs` 负数、`exitCode` 小数、`schemaVersion` 字符串、`signal` 为 null、缺 `at` 共 6 类均计入 `invalid`。 |
| PR3 | PASS | 人读行含 runId/taskId/role/profile/model/executor/attempt/exitCode，`failure` 非 none、`reviewer` 有值时追加；`--json` 实测恰为 `{schemaVersion:1,ok:true,path,total,invalid,records}`，`records` 字段与 `AgentRunEntry` 一致；正常/空结果 exit 0，用法与目录错误 exit 2。 |
| PR4 | PASS | 当前 HEAD 跑 `node --test tests/agent-runs.test.ts`：7/7 通过、exit 0；把同一测试文件放到 `d693091` 的 `git archive` 临时树运行：7/7 失败、exit 1，失败原因均为“未知命令：runs”，独立复现先红后绿。测试覆盖无台账、正常/排序、task/role 过滤、limit、坏行、非法 limit、JSON 契约、退出码。 |
| PR5 | PASS | `npm run check` exit 0（604 条全过）；README、`docs/DESIGN.md`、AGENTS 与 `flow help` 均已有 runs；diff 7 个文件全部落在 `allowed_paths`，未改 `docs/kit/**` 或 `dsh-plugin/**`；工作区干净、本地分支相对 `origin/main` 为 ahead 20，未见 push。注：当前 HEAD 已有本地提交，提交归属见「需要人工复核」。 |

### 本次审核任务判据

| 判据 | 结论 | 证据 |
|---|---|---|
| A1 | PASS | 被审回执 front matter 六字段齐全（`docs/engineering/tasks/交付-PF-RUNS-01.md:7` 的 `verified_against` 仍写 c3cbe25 + 未提交工作区，派单已说明回执写于提交前）；变更文件、逐条判据、验证证据、未验证、自决记录、需要人工复核、本次发现、经验系统交付检查各节齐全；除该过期版本声明外，结论与证据可复跑一致。 |
| A2 | PASS | 已在独立临时目录复跑：无台账、正常读取、task/role/limit 过滤、坏行、非法 limit、JSON 契约、退出码、未知参数、缺目录、目录非目录、CRLF 台账等；实际命令、退出码与关键输出见「验证证据」。 |
| A3 | PASS | 先红后绿的复现见 PR4；`node --test tests/agent-runs.test.ts` 7/7、`npm run check` 604/604、`npm run typecheck` 含在 check 内，全部 exit 0。 |
| A4 | PASS | README、`docs/DESIGN.md`、AGENTS 与 CLI help 均同步；`git diff --name-status d693091..d4db6bc` 仅 7 个允许路径；未改 `docs/kit`/`dsh-plugin`；无 push 证据。DESIGN 变更记录行的顺序问题见 P2-1。 |
| A5 | PASS | 只读：对临时项目做 sha256+大小+mtime 快照，运行人读与 JSON 前后逐字节无变化，无 `.lock`/新文件；台账目录与文件均设为不可写仍 exit 0；坏行只计数不进入 `records`；缺失台账 exit 0 不崩溃；不可读台账文件 exit 2 且无堆栈。 |
| A6 | PASS | 本回执按 A1–A6 逐条给出 PASS 与证据；发现项 P2-1—P2-4 均带 ID、严重度、位置、事实、影响、建议；结论为 ACCEPTED。 |

## 验证证据

### 版本与范围

命令与结果（`/Applications/My_everything/dsh/project-flow`，2026-12-02）：

```
$ git log --oneline -3
d4db6bc feat: add flow runs read-only query (PF-RUNS-01)
d693091 chore: add PF-RUNS-01 setup baseline
c3cbe25 feat: role-aware team dispatch and execution

$ git status --porcelain
(空)

$ git diff --name-status d693091..d4db6bc
M AGENTS.md
M README.md
M docs/DESIGN.md
A docs/engineering/tasks/交付-PF-RUNS-01.md
M src/cli.ts
A src/commands/agent-runs.ts
A tests/agent-runs.test.ts
(7 files changed, 694 insertions(+), 4 deletions(-))
```

### 先红后绿与测试

```
$ node --test tests/agent-runs.test.ts        # HEAD d4db6bc
ℹ tests 7  ℹ pass 7  ℹ fail 0  → exit 0

$ git archive d693091 | tar -x -C /tmp/pf-runs-base.XcXd4E
$ cp tests/agent-runs.test.ts /tmp/pf-runs-base.XcXd4E/tests/
$ cd /tmp/pf-runs-base.XcXd4E && node --test tests/agent-runs.test.ts
ℹ tests 7  ℹ pass 0  ℹ fail 7  → exit 1
（7 条均报“未知命令：runs”）

$ npm run check
EXIT=0；tsc --noEmit + node --test tests/*.test.ts
ℹ tests 604  ℹ pass 604  ℹ fail 0
```

### CLI 行为（独立临时项目）

```
$ flow runs --dir=<空项目>
exit 0；stdout “派单台账为空或没有匹配记录”；
stderr “未找到派单台账：/tmp/.../agent-runs.jsonl（先跑 flow run 生成台账，或检查 --dir）。”

$ flow runs --dir=<空项目> --json
exit 0；stdout {"schemaVersion":1,"ok":true,"path":"...","total":0,"invalid":0,"records":[]}

$ flow runs --dir=<合成台账> --json
exit 0；invalid=4；records 4 条；同一 at 顺序 same-second → same-first；
额外字段 extra 未出现在 records。

$ flow runs --dir=<合成台账> --task=TA --role=builder --json
exit 0；total=1，命中 old。

$ flow runs --dir=<25 条台账> --limit=2 --json
exit 0；total=25，records=2，首条 many-24。

$ flow runs --dir=<合成台账> --limit=0 / --limit=-1 / --limit=1.5 / --limit=abc / --limit=99999999999999999999
均 exit 2；stderr 含“--limit 必须是正整数。”与“用法：flow runs”。

$ flow runs --dir=<合成台账> --limit=0 --json
exit 2；stderr 空；stdout {"schemaVersion":1,"ok":false,"runId":"...","error":{"code":"usage",...}}

$ flow runs --dir=<不存在>  /  --dir=<文件>  /  --nope  /  runs extra
均 exit 2；人类模式给路径与修法，无堆栈；未知参数/位置参数给用法。
```

### 只读与边界

```
$ chmod 444 agent-runs.jsonl; chmod 555 evidence/; flow runs --dir=<项目> --json
exit 0；运行前后 sha256 + size + mtime 快照逐项相同；无新文件、无 .lock。
$ chmod 000 agent-runs.jsonl; flow runs --dir=<项目>
exit 2；“runs：读取派单台账失败（EACCES）。”+ 路径 + 修法；stderr 无堆栈。
$ 含 6 类坏行与 CRLF 行尾的台账
invalid=6；3 条有效记录（含 CRLF 行）正常解析；stderr 提示无法解析行数。
```

### 文档与回执自检

```
$ node src/cli.ts help | grep -A1 '  runs '
输出 flow runs [--dir=<项目目录>] [--task=<任务ID>] [--role=<角色>] [--limit=20] [--json]

$ node src/cli.ts doc check --dir=.
checked=6 errors=0 → exit 0
$ npm run docs:check
文档校验通过（启动包 v4.6，工具 0.1.0）→ exit 0

$ node src/cli.ts check-return --task docs/engineering/tasks/PF-RUNS-01.task.json \
    --receipt docs/engineering/tasks/交付-PF-RUNS-01.md --base d693091 --json
exit 0；{"ok":true,"summary":{"errors":0,"warnings":0},"findings":[]}
（setup 已提交为 d693091，builder 回执原“未验证”中的 CR-12 死锁已消失。）
```

### 回执自检

```
$ node src/cli.ts check-return --task docs/engineering/tasks/PF-RUNS-01-AUDIT.task.json \
    --receipt docs/engineering/tasks/交付-PF-RUNS-01-AUDIT.md --base d4db6bc --json
exit 0；errors=0、warnings=1
（唯一 warning 是 CR-12“变更文件声明了但实际未改动”：校验器把回执自身排除在实际改动之外，
 对“只写回执”的审核任务属预期噪声，不是越界；CR-04/CR-12 无 error。）
```

## 发现

### P2-1 文档变更记录顺序错位

- 位置：`docs/DESIGN.md:1024`、`docs/DESIGN.md:1025`
- 事实：本批新增的 v0.37 行排在 v0.36 行之前；该表此前的顺序是 v0.31→v0.35→v0.36，按版本/日期递增。
- 影响：变更记录时间线可读性下降，后续按版本查历史时容易误判先后；不影响功能与测试。
- 建议：把 v0.37 行移到 v0.36 之后（或按仓库惯例统一排序）。

### P2-2 `at` 按字符串比较，非 ISO 值会排错

- 位置：`src/commands/agent-runs.ts:184`（比较处）、`src/commands/agent-runs.ts:66`（仅校验非空字符串）
- 事实：实测 `at="2026-12-01T9:00:00Z"` 排在 `at="2026-12-01T10:00:00Z"` 之前，因为直接做字符串比较；`flow run` 写入的是 `toISOString()` 等宽格式，正常台账不受影响。
- 影响：手工编辑或外部写入的非 ISO/非等宽时间会得到错误倒序；解析层不会把它计为坏行。
- 建议：改为解析时间戳比较，或在投影时要求 ISO-8601 等宽格式（不满足计入 `invalid`），并在文档写明台账时间格式契约。

### P2-3 不可读目录被当成“台账缺失”

- 位置：`src/commands/agent-runs.ts:150`（`existsSync` 判断）
- 事实：把存在台账的 `docs/engineering/evidence` 设为 `chmod 000` 后，`flow runs --json` 仍 exit 0，输出 `total:0`，stderr 写“未找到派单台账”，而不是读取失败。
- 影响：权限问题被报成空结果，审计者可能误以为台账缺失；与“坏行不静默”同一类“不要静默”原则相悖（虽非 PR1 明文）。
- 建议：区分 `ENOENT` 与 `EACCES`（例如尝试 `readFileSync` 并把仅 `ENOENT` 映射为空结果），或在 stat 目录/文件失败且非 ENOENT 时 exit 2。

### P2-4 被审回执的版本声明已过期

- 位置：`docs/engineering/tasks/交付-PF-RUNS-01.md:7`
- 事实：`verified_against` 写“c3cbe25 + 未提交工作区”，PR5 证据也写“HEAD 仍为 c3cbe25”；当前交付提交是 d4db6bc（回执写于提交前，派单已说明该表述过时）。
- 影响：回执与当前 HEAD 不一致，后续读者无法仅凭回执复现“提交前”状态；不影响代码结论。
- 建议：由主会话/复核人在提交后更新 `verified_against`，或在批次复核记录中注明“回执写于提交前，实际交付提交 d4db6bc”。

## 未验证

- 仓库当前没有真实 `docs/engineering/evidence/agent-runs.jsonl`；全部行为验证使用合成夹具，未覆盖真实历史台账的长列表、混合坏行与人工编辑痕迹。需要后续在产生真实台账的批次抽样。
- 未在 Windows/Linux 实机验证，仅 macOS + Node v24.14.1；CRLF 行尾已单独造夹具验证通过，但路径大小写、权限语义与 Windows 未验证。
- 未运行真实 `gate`（审核任务边界不要求）；未做 `git ls-remote`，因此“未 push”仅依据本地 `origin/main` 跟踪引用（ahead 20），不代表远端一定未被推送。
- 无法从仓库证明 d4db6bc 的提交执行者；author/committer 均为 zzq，提交时间 2026-12-02 22:20:20，晚于 builder 回执。提交归属与 PF-RUNS-01 非目标“不 commit/push”的关系见「需要人工复核」。
- 未做大规模台账性能与并发追加测试（非 PR 判据）。
- 未验证 `--dir` 为符号链接、挂载点等特殊路径时的行为。

## 经验系统交付检查

- 检索记录：任务包 `experience.note` 记录项目库 `lesson suggest --tag=dispatch` 无命中、通用库无命中；未注入候选。
- 采用：无候选可采纳。
- 未采用：无。
- 新增：无新增。

## 自决记录

- 以 d4db6bc 作为当前交付版本、d693091 作为 setup 基线：派单明确回执写于提交前，且 setup 已提交后 `check-return --base d693091` 才可复跑并已通过（errors=0）。
- P2 不阻断：P2-1—P2-4 均为文档顺序、边界输入与追溯口径问题，未违反 PR1–PR5 的可观察结果；按审核者规程列入发现与建议，交主会话决定是否本轮补修。
- 先红后绿由独立复现确认（d693091 树 + HEAD 测试文件），不依赖 builder 的 `/tmp/agent-runs-red.log`。
- “未 commit/push”按事实拆分记录：存在本地交付提交 d4db6bc，未见 push；提交者身份无法从仓库证明，转人工复核，不据此判 builder 违规。

## 需要人工复核

- d4db6bc 由谁提交：提交发生在 builder 回执之后、派单之前；若由主会话提交则符合“主会话收口”，若由 builder 提交则与 PF-RUNS-01 非目标“不 commit/push”冲突，需要流程记录澄清。
- P2-1（DESIGN v0.37/v0.36 顺序）是否在本轮修正。
- P2-2（非 ISO `at` 排序）与 P2-3（EACCES 被当缺失）是否作为下一任务补强，还是明确接受现有契约（`at` 仅由 `flow run` 写入、目录权限由环境保证）。
- 是否接受以 d4db6bc 作为 builder 回执的实际 `verified_against`（回执正文仍写 c3cbe25）。

## 本次发现

无新增。

## 变更文件

- `docs/engineering/tasks/交付-PF-RUNS-01-AUDIT.md`
