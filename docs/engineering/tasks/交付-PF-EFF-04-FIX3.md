---
title: 交付-PF-EFF-04-FIX3
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 1b55efe
---

# 交付-PF-EFF-04-FIX3 · PF-EFF-04-FIX3 close the symlink-alias fail-open in the git root guard

## 一句话结果 (One-line result)

`gitProjectRoot` 的 `not-repository` 护栏改为双链遍历：先走调用方传入的逻辑祖先链，起点
可 `realpathSync` 规范化且结果不同时再走物理链，任一链上出现可见的 `.git` 即抛
`AgentRunsInputError` → CLI `flow run`/`flow runs` exit 2；PF-EFF-04-FIX2-AUD 的 F-A1
符号链接别名形态（损坏克隆根的子目录经根外符号链接传入）在真实 CLI 复现中由修复前的
“runs exit 0 / run exit 1、执行器标记存在、两本台账落回真实工作区”转为修复后的
“双双 exit 2、零启动、零写入”，错误主体与 `path` 字段保留逻辑路径、损坏祖先按物理路径
点名；健康仓库子目录经别名、真·非 git 目录经别名、以及“仅逻辑链可见损坏 `.git`”的镜像
别名三种既有行为全部保持（回归测试 + 全量 970/970）。typecheck 0；targeted 先红
（agent-runs 4 例中 1 红、run 3 例中 1 红，EXIT=1）后绿（4/4、3/3，EXIT=0）；未 push、
未 gate、未改任务包。

## 逐条判据结论 (Criteria matrix)

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 达成：真实克隆（`git init`+commit）根 `.git` 改名清空后，根外符号链接 `link → repo/sub`（F-A1 原形）在修复前复现 runs exit 0 / run exit 1、`inWorktree=true`、执行器标记 PRESENT、两本台账写入 `real/repo/sub`；修复后同夹具 `flow run`/`flow runs` 均 exit 2（`AgentRunsInputError`），执行器 ABSENT、真实工作区仅 `note.txt`、`$FLOW_HOME` 零文件、无堆栈；核心层双读取方（`runnerLedgerPaths`/`readAgentRunRecords`）同断言。requireCommit 变体经别名同样 exit 2 零写入（F-02 残留按已披露形态保持） | `docs/engineering/evidence/PF-EFF-04-FIX3/C1.md` |
| C2 | 达成：健康仓库子目录经别名核心层保持外置分区且同分区、CLI 端到端 `ok/delivered=true`、工作区无台账、外置分区 1 行；真·非 git 嵌套目录经别名保持 legacy in-worktree 路径（`root=link`），CLI exit 0 且 stderr "Agent run log not found: <link>/…"；错误信息主体与 `error.path` 保留逻辑别名，仅损坏祖先按物理路径点名；run 与 runs 结构化错误 `deepEqual` | `docs/engineering/evidence/PF-EFF-04-FIX3/C2.md` |
| C3 | 达成：先红（4/3/1 EXIT=1、3/2/1 EXIT=1，红项恰为新别名用例）后绿（4/4、3/3 EXIT=0）；家族回归 22/22 + 9/9；typecheck exit 0；全量 `node --test tests/*.test.ts` 970/970（=基线 963+新增 7，≥963）、`npm run check` exit 0；diff ⊆ allowed_paths、forbidden 零命中；未 push、未 gate | `docs/engineering/evidence/PF-EFF-04-FIX3/C3.md` |

## 变更文件 (Changed files)

- `src/core/agent-runs.ts`
- `tests/agent-runs.test.ts`
- `tests/run.test.ts`
- `docs/engineering/evidence/PF-EFF-04-FIX3/C1.md`
- `docs/engineering/evidence/PF-EFF-04-FIX3/C2.md`
- `docs/engineering/evidence/PF-EFF-04-FIX3/C3.md`
- `docs/engineering/experience/GEN-PF-EFF-04-FIX3.md`
- `docs/engineering/tasks/交付-PF-EFF-04-FIX3.md`

## 验证证据 (Verification evidence)

命令 + 退出码 + 关键输出全文见三份证据文件；此处为判据要求的红绿对（先写测试、在冻结基
`1b55efe` 上跑红，后实现转绿）：

RED — 修复实现之前：

```
$ node --test --test-name-pattern="PF-EFF-04-FIX3" tests/agent-runs.test.ts
✖ PF-EFF-04-FIX3 C1: a symlink alias into a corrupt clone root fails closed on both readers
  AssertionError [ERR_ASSERTION]: Missing expected exception.        ← F-A1 fail-open
ℹ tests 4 / pass 3 / fail 1            EXIT=1
$ node --test --test-name-pattern="PF-EFF-04-FIX3" tests/run.test.ts
✖ PF-EFF-04-FIX3 C1: flow run and flow runs via a symlink alias into a corrupt clone root …
ℹ tests 3 / pass 2 / fail 1            EXIT=1
```

GREEN — 实现 `src/core/agent-runs.ts` 修复后，同一命令：

```
$ node --test --test-name-pattern="PF-EFF-04-FIX3" tests/agent-runs.test.ts
ℹ tests 4 / pass 4 / fail 0            EXIT=0
$ node --test --test-name-pattern="PF-EFF-04-FIX3" tests/run.test.ts
ℹ tests 3 / pass 3 / fail 0            EXIT=0
```

真实 CLI 复现（/tmp 夹具、真实 git，非 shim；全文与逐字输出见 C1.md）：

```
UNFIXED(1b55efe) runs --dir=<alias> exit 0（ok=true,inWorktree 路径）; run exit 1,
  EXECUTOR_MARKER PRESENT, real/repo/sub 下 agent-runs.jsonl+quota.jsonl+回执落盘, FLOW_HOME 0
FIXED runs --dir=<alias> exit 2; run exit 2; error 对象 deepEqual; code=input;
  path=逻辑别名; message 含逻辑别名+物理损坏祖先(/private/tmp/…)+git 规范否定原文;
  执行器 ABSENT; real/repo/sub 仅剩 note.txt; FLOW_HOME 0; stderr 堆栈行数 0
control（base 树直接路径 repo/sub）exit 2（FIX2 行为未动）
requireCommit 变体经别名：exit 2、零启动、零台账（F-02 残留形态保持，通用 base 报错）
悬空符号链接 --dir：exit 2 "Project directory does not exist."（命令层先拦截）
```

其余质量门：

```
$ npm run typecheck                    EXIT=0（tsc --noEmit 无输出）
$ node --test tests/*.test.ts          ℹ tests 970 / pass 970 / fail 0   EXIT=0
$ npm run check                        EXIT=0（后台复跑，与前台拆分一致）
$ node --test --test-name-pattern="PF-EFF-04" tests/agent-runs.test.ts  22/22 EXIT=0
$ node --test --test-name-pattern="PF-EFF-04" tests/run.test.ts          9/9  EXIT=0
```

check-return（对 setup 基 `1b55efe`）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-EFF-04-FIX3.task.json \
    --receipt=docs/engineering/tasks/交付-PF-EFF-04-FIX3.md --base=1b55efe --json
{"schemaVersion":1,"ok":true,"summary":{"errors":0,"warnings":1},
 "findings":[{"rule":"CR-12","severity":"warning","message":"declared in ## 变更文件 but not
 actually changed: `docs/engineering/tasks/交付-PF-EFF-04-FIX3.md`", …}]}
EXIT=0  ok=true  errors=0   （全文见 C3.md；CR-12 对回执自身的 warning 与 stderr 上
“task package has no experience record”告警均沿用上批既有行为，属主会话处置项）
```

## 未验证 (Unverified)

- 仅本机 macOS 27.2.1/APFS + git 2.34.0 + Node v24.14.1；Linux/Windows/CI、跨卷/挂载别名/
  网络盘上的 `realpath` 与符号链接祖先行为未测（审计同项遗留，本批未新增覆盖）。
- `flow run --managed`、model-feedback、project-status 等其他 `runnerLedgerPaths` 消费方在
  别名损坏场景的端到端未单独入测；按“同一入口”推断继承本修复。
- `flow run --dry-run` 在“别名 + 损坏根”下的行为未显式回归（不写台账、不启动执行器，
  不属于本任务 fail-open 判据）。
- 真实跨 uid 的 `safe.directory` 属主拒绝、root/特权账户下的 chmod 000 形态仍未验证
  （沿用上批未验证清单，本批未新增手段）。
- 守卫内 realpath 失败退回逻辑链的分支在 CLI 路径上不可达（命令层先拒绝不存在目录），
  仅作为直接调用方的防御分支存在，未单独入测。
- “未 push、未 gate”依据本地证据（无 gate 报告、未执行 push）；绝对证明归主会话/远端。

## 自决记录 (Self-decisions)

- 采用“双链遍历（逻辑链 + realpath 物理链）”而非“仅把起点替换为 realpath”：理由是镜像夹具
  （别名位于损坏根内、指向根外干净目录）中损坏 `.git` 仅逻辑链可见，仅物理链方案会重新放开
  该形态、违反“不得削弱既有损坏根行为”；影响：C1 新增镜像回归用例钉住这一取舍。
- 遍历顺序先逻辑后物理、起点规范化失败时退回仅逻辑链：理由是先命中者进错误信息可保持
  FIX2 既有文案与测试逐字节不变，realpath 异常不外抛；影响：既有三类损坏形态的消息主体
  仍是调用方路径。
- 物理链命中时祖先按物理路径点名（`/private/tmp/…`），逻辑别名保留为 message 主体与
  `error.path`：理由是 `.git` 条目真实位于物理链，点名修复线索；影响：仅别名新形态的
  ancestor 字段为物理路径，C2“逻辑路径保留”判据不受影响（已入测试断言）。
- CLI 健康别名回归用 `flow run` 端到端（exit 0 + 外置分区 1 行 + 工作区零台账）而非仅核心层
  `runnerLedgerPaths`：理由是判据要求“keep working”是命令级事实；影响：run.test.ts 新增 3
  用例（原计划 2 个，健康端到端拆为 CLI 一条）。
- 按任务书 Delivery 本地一次提交（实现+测试+证据+GEN+回执），不 push、不 gate：影响：
  requireCommit 的 blob 匹配由主会话复验。

## 需要人工复核 (Human review required)

- 判收与审计结论归主会话；本回执不自述“已通过独立评审”。
- `docs/engineering/experience/GEN-PF-EFF-04-FIX3.md` 为通用提案，是否 promote 由启动包
  维护者决定；本任务未改 `docs/kit`。
- F-02 残留（requireCommit 契约包在损坏根/别名形态先报通用 `Cannot resolve delivery.base`）
  沿用上批 lead 决定通道，本批仅确认别名形态未新增 fail-open；是否派后续任务仍待 lead。
- 行为收紧确认：双链遍历后，`--dir` 经符号链接进入“物理链上有损坏 `.git`”的目录同样 exit 2；
  若 lead 认为挂载别名应豁免，需要显式改契约而非在实现里特判。

## 经验系统交付检查 (Experience delivery check)

- 采纳：无——任务书 `## Experience` 为 "No hits"（三源检索无匹配记录于任务包），无注入项
  可采纳。上一批审计结论（F-A1）作为 required reading 的事实来源被完整复现并闭合，但其
  GEN 提案在 `eff-04-fix2-aud` 工作区、未进入本分支台账，故不按“已注入经验”处理。
- 未采纳：无注入项，故无从拒绝。
- 新增：一条通用候选（复刻外部工具祖先搜索必须逻辑链与物理链双遍历，仅规范化起点会放开
  反向别名），六字段见 `## 本次发现`，脱敏提案见
  `docs/engineering/experience/GEN-PF-EFF-04-FIX3.md`（仅提案，未改 `docs/kit`）。与
  GEN-PF-EFF-04-FIX2（护栏范围=探测范围）及审计方 GEN（起点需 realpath）互补：本条把
  “范围一致”细化为“别名场景下必须两条链”。

## 本次发现 (Findings)

- 触发信号：守卫复刻外部工具的祖先搜索，但调用方起点可能是同一目录的符号链接别名，逻辑链与物理链可以完全不相交，单链遍历给出相反的“链上无目标”结论。
- 一句话结论：复刻外部工具祖先搜索的守卫必须同时遍历逻辑链与 realpath 物理链（任一链命中特征条目即 fail-closed，起点无法规范化时退回仅逻辑链），仅把起点规范化为物理链会反向放开“特征条目只挂在逻辑链”的别名形态，错误主体保留逻辑路径、命中祖先按真实路径点名。
- 证据：同夹具红绿对——修复前根外别名指向损坏根子目录时读命令 exit 0、写命令 exit 1 且两份受保护台账落回真实工作区、执行器标记存在，修复后双 exit 2 零写入；镜像夹具（损坏根内别名指向根外干净目录）仅逻辑链命中，双链方案下保持 fail-closed（先绿后绿钉住）；健康/真·非 git 经别名两形态行为逐字段不变（全量 970/970）。
- 适用范围：以外部子进程探测选择“隔离位置 vs 就地回退”的 CLI/构建器/代理运行时，monorepo、工作区软链、CI 挂载别名、容器卷映射等起点常为别名的场景。
- 失效条件：调用方在进入守卫前已统一规范化起点（两链必然重合）；或外部探测返回可直接区分“链上无目标/目标损坏”的结构化结果；或回退分支不写受保护状态。
- 复核日期：2027-06-01。

## 需要决定 (Decisions required)

无
