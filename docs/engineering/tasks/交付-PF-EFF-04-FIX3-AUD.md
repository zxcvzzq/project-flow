---
title: 交付-PF-EFF-04-FIX3-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-04
verified_against: 826ff18
---

# 交付-PF-EFF-04-FIX3-AUD · PF-EFF-04-FIX3 independent audit: symlink alias into corrupt clone root

## Review conclusion

ACCEPTED — C1/C2/C3 are independently reproduced on real git/symlink/CLI fixtures: the
F-A1 alias into a corrupt clone root was fail-open on the unfixed base (runs exit 0; run
exit 0, executor started, both ledgers and the receipt in the real worktree) and is
fail-closed on the delivered tree (both commands exit 2 with `AgentRunsInputError`, no
executor, no worktree ledger, no FLOW_HOME partition); healthy and genuine non-git aliases
keep their prior behavior, typecheck is 0, the full suite is 970/970, and the fix diff is
contained in the allowed paths.

## 一句话结果 (One-line result)

`src/core/agent-runs.ts` 的 `not-repository` 守卫现在先走调用方逻辑祖先链、再在起点
`realpath` 与逻辑路径不同时走物理链，任一链出现可见 `.git` 即抛 `AgentRunsInputError`；
本审计用自建真实克隆（root `.git` 清空）+ 根外符号链接指向 `repo/sub` 的 F-A1 原形独立
复现：修复前 `flow runs` exit 0、`flow run` 启动假执行器并把 `agent-runs.jsonl`/
`quota.jsonl`/回执写进真实工作区；修复后 `flow run` 与 `flow runs` 均 exit 2、错误为
`code=input` 且 writer/reader 同一对象、执行器标记 ABSENT、工作区仅 `note.txt`、
`$FLOW_HOME` 零文件。健康仓库子目录经别名仍走外置分区（`inWorktree=false`，外置 1 行，
工作区零台账）；真·非 git 目录经别名仍保持 legacy `root=link`；镜像别名（损坏 `.git`
只在逻辑链可见）仍 fail-closed。错误主体与 `error.path` 保留逻辑别名，损坏祖先按物理
路径点名。typecheck 0；全量 970/970；产品 diff 8 个路径全部在 FIX3 `allowed_paths` 内、
测试仅新增；未 gate、未 push（本地证据）、未改 builder 回执/证据。结论 ACCEPTED。

## 逐条判据结论 (Criteria matrix / Criterion coverage)

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 达成：自建真实克隆（`git init`+commit，`sub/` 已提交）后真实清空 root `.git`，根外符号链接 `link → repo/sub`；未修复基 `1b55efe` 上 `runs` exit 0 / `run` exit 0、`delivered=true`、`inWorktree=true`、`EXECUTOR_MARKER` PRESENT、`sub/` 下两本台账与回执落盘、`$FLOW_HOME` 0 文件；修复后同夹具 `run`/`runs` 均 exit 2、`error.code=input`、两命令错误对象 deepEqual、marker ABSENT、`sub/` 仅 `note.txt`、`$FLOW_HOME` 前后均空、stderr 0 堆栈。核心层 `runnerLedgerPaths` + `readAgentRunRecords` 由“Missing expected exception”红转为同断言绿；直接物理子目录 `repo/sub` 在基线与修复树均 exit 2（FIX2 行为未动） | `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C1.md` |
| C2 | 达成：健康仓库 `sub/` 经别名 `flow run` exit 0、`delivered=true`、`inWorktree=false`、外置分区 `agent-runs.jsonl` 1 行、工作区无 `agent-runs.jsonl`/`quota.jsonl`，`runs` 经别名读同一外置分区；真·非 git `packages/app` 经别名 `runs` exit 0、`path=<link>/docs/engineering/evidence/agent-runs.jsonl`、stderr 为 `Agent run log not found: <link>/…`；镜像别名（损坏 `.git` 仅逻辑链可见）修复后仍 exit 2；错误消息主体/`error.path` 为逻辑别名，损坏祖先为物理 `/private/tmp/…/real/repo` | `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C2.md` |
| C3 | 达成：独立红绿对（未修复 `src` + 同一新测试/同一真实 CLI：先红 `EXIT=1`——agent-runs 4/3/1 `Missing expected exception`、run 3/2/1 `0 !== 2`；后绿同一命令 `EXIT=0`——4/4、3/3）；typecheck exit 0；全量 `node --test tests/*.test.ts` 970/970 exit 0（≥963）；fix diff 8 路径 ⊆ allowed_paths、forbidden 0 命中、测试仅新增（2 处删除均为 import 行）；无 gate 报告、无 gate 日志、fix commit 不在任何已 fetch 远端分支、builder 回执/证据未被本审计修改 | `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C3.md` |

## 变更文件 (Changed files)

- `docs/engineering/tasks/交付-PF-EFF-04-FIX3-AUD.md`
- `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C1.md`
- `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C2.md`
- `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/C3.md`

## 验证证据 (Verification evidence)

先红（unfixed base `1b55efe` 的 `src` + HEAD 的新测试；同一真实 CLI 夹具在 C1.md）：

```
$ node --test --test-name-pattern="PF-EFF-04-FIX3" tests/agent-runs.test.ts   # base src
EXIT=1  ℹ tests 4 / pass 3 / fail 1
✖ PF-EFF-04-FIX3 C1: a symlink alias into a corrupt clone root fails closed on both readers
  AssertionError [ERR_ASSERTION]: Missing expected exception.
$ node --test --test-name-pattern="PF-EFF-04-FIX3" tests/run.test.ts           # base src
EXIT=1  ℹ tests 3 / pass 2 / fail 1
✖ PF-EFF-04-FIX3 C1: flow run and flow runs via a symlink alias into a corrupt clone root …
  0 !== 2
$ node /tmp/pf-aud-fix3/base/src/cli.ts runs --dir=…/outside/link --json       # real CLI
EXIT=0  ok=true  path=…/link/docs/engineering/evidence/agent-runs.jsonl
$ node /tmp/pf-aud-fix3/base/src/cli.ts run … --dir=…/outside/link --json
EXIT=0  ok=true delivered=true inWorktree=true  marker=PRESENT
  worktree: EXECUTOR_MARKER, agent-runs.jsonl, quota.jsonl, 交付-T-AUD-FIX3-RED.md, note.txt
  FLOW_HOME files: []
```

后绿（fixed tree，同一测试命令与同一真实 CLI 夹具）：

```
$ node --test --test-name-pattern="PF-EFF-04-FIX3" tests/agent-runs.test.ts   # exit 0, 4/4
$ node --test --test-name-pattern="PF-EFF-04-FIX3" tests/run.test.ts           # exit 0, 3/3
$ node src/cli.ts runs --dir=…/outside/link --json
EXIT=2  error.code=input  error.path=…/outside/link
  message: git reports "…/link" as not a repository, but a .git entry is visible at
  ancestor "/private/tmp/…/real/repo": the repository is corrupt or unreadable, …
$ node src/cli.ts run … --dir=…/outside/link --json
EXIT=2  error deepEqual to runs  marker=ABSENT  worktree=["note.txt"]  FLOW_HOME []
```

其余质量门（全文见 C3.md）：

```
$ npm run typecheck                    EXIT=0（无输出）
$ node --test tests/*.test.ts          EXIT=0；ℹ tests 970 / pass 970 / fail 0
$ git -c core.quotepath=false diff --name-only 1b55efe 826ff18
  … 8 paths, all inside the FIX3 allowed_paths; forbiddenHits=[]
$ ls docs/engineering/evidence/gate-latest.json   → No such file
$ node src/cli.ts log --command=gate --limit=8 --json → entries:[]
$ git branch -r --contains 826ff18                → empty；fix commit not an ancestor of origin/main
$ git diff --stat 826ff18 HEAD -- docs/engineering/tasks/交付-PF-EFF-04-FIX3.md \
    docs/engineering/evidence/PF-EFF-04-FIX3 docs/engineering/experience/GEN-PF-EFF-04-FIX3.md
  → empty（builder 回执/证据未被改）
```

限制说明（不改变结论）：builder 回执声称的 `check-return --base=1b55efe` 输出
`ok=true errors=0 warnings=1` 无法在今天的树上逐字复跑——builder 工作树多出两条**提交后**
（13:43:34Z，commit 13:43:22Z）追加的未提交仓内台账行，本审计 checkout 又多出 `7ba1c19`
的两个审计 setup 文件；两处都只会产生 CR-12，与 `826ff18` 的交付内容无关。详见 C3.md
“Reproducibility caveat” 与 `## 未验证`。

## 未验证 (Unverified)

- 仅本机 macOS 27.2.1/APFS + git 2.34.0 + Node v24.14.1；Linux/Windows/CI、跨卷/挂载
  别名/网络盘、旧版 git 与其他 Node 24.x 未测。属环境边界，由主会话/后续批在目标环境补。
- “未 push”只有本地证据：`eff-04-fix3`/`eff-04-fix3-aud` 无 upstream、`git branch -r
  --contains 826ff18` 为空、fix commit 不是 `origin/main` 祖先；但未 fetch、未访问远端，
  推到“新远端分支”不会被本地 refs 看见，绝对远端状态由主会话/远端复核。
- builder 的 `check-return` 精确输出未逐字复跑（原因见上）；需主会话在干净基线上复跑
  `check-return --base=1b55efe`（或等价干净树）确认。
- builder 工作树 `/Applications/My_everything/dsh/project-flow-eff-04-fix3` 现有 2 条
  未提交的仓内台账行（PF-EFF-04-FIX3 派发行，`runId dbb083c4-…`）；其写入机制/时机未
  进一步取证（超出本审计判据），主会话收口时不得把它们混入提交。
- `flow run --dry-run`、`--managed`、model-feedback 在“别名 + 损坏根”下的端到端未单独
  入测；它们经同一 `runnerLedgerPaths`/`readAgentRunRecords` 入口，按同一入口推断继承
  本修复（与 builder 未验证清单一致，本批未新增覆盖）。
- 审计产物未提交：只读审计位按 auditor playbook 不 commit/push/gate；回执与 3 个证据文件
  当前为未跟踪文件，需主会话提交（不要 push、不要 gate）。

## 自决记录 (Self-decisions)

- 结论定 ACCEPTED：C1/C2/C3 均有本审计自己运行的命令与可复现输出支撑；上述未验证项是
  环境/远端/收口事项，不改变本批“F-A1 别名 fail-closed 且既有行为不变”的结论。
- 红绿对不复用 builder 转录：用 `git archive 1b55efe` 导出只读基线树，再把 HEAD 的两个
  测试文件覆盖上去，使“同一测试”先跑未修复 `src`、再跑已修复 `src`；真实 CLI 亦在新
  `/tmp/pf-aud-fix3` 夹具上重跑，builder 证据仅作对照。
- `## 变更文件` 列回执 + 3 个证据文件而非仅回执：任务判据为 C1/C2/C3 明确指定了三个证据
  路径，CR-12 也要求声明实际改动；这些路径都在 allowed_paths 内。派单硬检查第 9 条“仅列
  回执自身”与判据取证要求冲突，按可执行的 CR-12 + 判据执行（沿用 PF-EFF-04-FIX-AUD 的
  处理），未省略证据。
- 不创建 `GEN-PF-EFF-04-FIX3-AUD.md`、不写经验提案：本审计没有超出 builder
  `GEN-PF-EFF-04-FIX3.md` 的新通用经验；按“无新增”处理，避免重复提案。
- 不提交审计产物：只读审计位按 playbook 不 commit/push/gate；交由主会话在可写 git 元数据的
  环境提交（不 push、不 gate）。
- 不修改任务包/判据/builder 回执/证据；未运行 gate/push；未删除或弱化任何测试。

## 需要人工复核 (Human review required)

- 提交范围：请主会话只提交本回执 + `docs/engineering/evidence/PF-EFF-04-FIX3-AUD/` 3 个
  证据文件；**不要**把 builder 工作树那 2 条未提交仓内台账行（或本审计工作树可能的派发
  行）一起提交。提交后可用 `--base=7ba1c19` 复跑本回执的 `check-return`。
- 远端 push 状态：本地证据显示 fix commit 不在已 fetch 的远端分支上，但无网络 fetch；
  请按实际远端状态确认“未 push”。
- builder 回执的 `check-return` 精确复跑：建议主会话在干净树（或临时克隆）上复跑
  `--base=1b55efe`，确认其 `errors=0` 声明；当前两处 CR-12 都是环境产物（审计 setup
  提交 / 提交后派发台账行），不是 `826ff18` 的交付缺陷。
- 任务包 `delivery.requireCommit=true` / 派单“stage and commit”与 auditor playbook 的
  “不 commit”存在张力；本审计按只读位处理、未提交。若 lead 要求审计位也提交，请明示规则。
- 任务包经验检索记录缺失：`check-return` 对 `PF-EFF-04-FIX3-AUD.task.json` 给出
  “task package has no experience record” 的 stderr 告警（任务书 `## Experience` 为
  “No hits”，但任务包 `experience` 没有 note/candidates）。这是主会话派单前的检索记录
  遗漏；审计位按边界不改任务包，故只告警不改判据/结论。
- 无利益冲突：本审计未参与 PF-EFF-04/FIX/FIX2/FIX3 的实现，builder 证据仅作对照；所有
  结论来自本审计自己的 `/tmp` 夹具与命令。

## 经验系统交付检查 (Experience delivery check)

- 采纳：任务书 `## Experience` 为 “No hits”（任务包无 candidates/rejected/note），无注入
  项可采纳。上一批审计的 F-A1 事实作为 required reading 被本审计独立复现并闭合，但其
  GEN 提案不在本分支台账，不按“已注入经验”处理。
- 未采纳：无注入项，故无从拒绝。
- 新增：无新增。builder 已在 `docs/engineering/experience/GEN-PF-EFF-04-FIX3.md` 提出
  “逻辑链 + 物理链双遍历”的通用提案；本审计没有超出它的新通用经验，未创建 GEN 文件、
  未改 `docs/kit`。

## 本次发现

无新增

## Findings

无 P0/P1/P2 缺陷。唯一需要主会话处置的是收口卫生项（builder 工作树中提交后追加的 2 条
未提交仓内台账行，以及审计产物尚未提交），已写入 `## 未验证` 与 `## 需要人工复核`，不构成
对 `826ff18` 交付内容的缺陷。

## 需要决定 (Decisions required)

无
