---
title: 交付-PF-EFF-04-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-04
verified_against: 5067342
---

# 交付-PF-EFF-04-FIX-AUD · PF-EFF-04-FIX independent audit

## Review conclusion

CHANGES_REQUESTED — C1–C4 main paths are independently reproduced green (red on `4a94c0f`,
green on `5067342`, 955/955, no forbidden change), but F-01 (P1) is a reproducible fail-open:
from a subdirectory of a corrupt/unreadable clone root, the canonical “not a repository” git
answer is accepted as non-git and the runner ledgers are written back into the worktree
(exit 0), so C1’s corrupt-`.git` requirement is not fully met; F-02 (P2) is a message-contract
gap for delivery-bearing packages.

## 一句话结果 (One-line result)

独立复现确认修复的主路径成立：缺失 git、超时、EACCES、dubious ownership、意外退出和
项目根损坏 `.git` 都 exit 2、错误含路径与底层 git 错误、无堆栈、执行器不启动、两本台账
零写入；真非 git 目录与正常 git worktree 行为不变；F1 后果链由 exit 1 点名两路径变为
exit 2 + check-return exit 0。仍存在一个同类 fail-open：从损坏/不可读克隆根的子目录运行时
仍被当作非 git 目录并写仓内台账（F-01，P1，已独立复现），另有交付契约包的报错措辞缺口
（F-02，P2），故结论为 CHANGES_REQUESTED。

## 逐条判据结论 (Criteria matrix / Criterion coverage)

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 部分达成（F-01、F-02）；五类探测失败与项目根损坏 `.git` 均 exit 2 零写入，但损坏/不可读**祖先** `.git` 的子目录仍 fail-open | `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C1.md` |
| C2 | 达成：真非 git scratch 仍写仓内两本 legacy 台账；正常 git worktree 仍写 `$FLOW_HOME/runner-ledger`；既有 PF-EFF-04 用例与原 944 基线保持 | `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C2.md` |
| C3 | 达成（主链路）：无 `catch { return '' }` 残留；`flow run` 与 `flow runs` 同错 exit 2；F1 链修复前 exit 1 点名两路径、修复后 exit 2 零写入 + check-return exit 0 零台账 finding。F-01 的守卫缺口见 C1 | `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C3.md` |
| C4 | 达成：typecheck exit 0；targeted 20/20 + 3/3；`npm run check` exit 0、955/955；fix diff 无 forbidden；未 push、未正式 gate；交付回执 blob 与提交一致 | `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C4.md` |

## 变更文件 (Changed files)

- `docs/engineering/tasks/交付-PF-EFF-04-FIX-AUD.md`
- `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C1.md`
- `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C2.md`
- `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C3.md`
- `docs/engineering/evidence/PF-EFF-04-FIX-AUD/C4.md`
- `docs/engineering/tasks/PF-EFF-04-FIX-AUD.task.json`
- `docs/engineering/tasks/任务书-PF-EFF-04-FIX-AUD.md`

## 验证证据 (Verification evidence)

先红（RED，`4a94c0f`，fake git shim = dubious ownership，legacy 夹具）：

```
$ env PATH=/tmp/pf-eff04fix-aud/bin-dubious:$PATH FLOW_HOME=/tmp/pf-eff04fix-aud/home \
    node /tmp/pf-eff04fix-aud/red/src/cli.ts run \
    --task=/tmp/pf-eff04fix-aud/work/task.json --profile=probe \
    --models=/tmp/pf-eff04fix-aud/work/models.json \
    --dir=/tmp/pf-eff04fix-aud/work --json
exit=0   ok=true delivered=true   inWorktree=true
EXECUTOR_STARTED=present
in-repo agent-runs.jsonl=present, quota.jsonl=present
$ node .../green/src/cli.ts check-return --task=.../task.json \
    --receipt=.../交付-AUD-F1.md --repo=.../work --base=HEAD --json
exit=1   ok=false errors=2
CR-12 actual change not declared in ## 变更文件: `docs/engineering/evidence/agent-runs.jsonl`
CR-12 actual change not declared in ## 变更文件: `docs/engineering/evidence/quota.jsonl`
```

后绿（GREEN，`5067342`，同一 shim、同一夹具、同一回执）：

```
$ env PATH=.../bin-dubious:$PATH FLOW_HOME=.../home \
    node /tmp/pf-eff04fix-aud/green/src/cli.ts run ... --json
exit=2   ok=false
{"error":{"code":"input","message":"The git probe failed for /tmp/pf-eff04fix-aud/work:
 git exited 128: fatal: detected dubious ownership ...","path":"/tmp/pf-eff04fix-aud/work"}}
EXECUTOR_STARTED=absent
in-repo docs/engineering/evidence=absent
$FLOW_HOME files=0
stderr=empty
$ check-return ... --base=HEAD --json
exit=0   ok=true errors=0   ledger-related findings=0
```

Full per-class outputs, the corrupt-`.git` root cases, the F-01 counterexample and the F-02
contract-package output are in C1.md. Typecheck, targeted/full tests and scope checks are in
C4.md; the non-git/git behavior and baseline are in C2.md; the consequence chain and code grep
are in C3.md.

Scope note: this audit changed only the receipt and the four evidence files above. No product
code, tests, task package, models, `.flow.json`, `docs/kit`, or ledger file was modified; the
red/green fixtures live in `/tmp/pf-eff04fix-aud`. The audit checkout `7fb7c23` has the same
product tree as the frozen delivery `5067342` (`git diff 5067342 HEAD -- src tests` is empty);
the fix diff `4a94c0f..5067342` contains only the 10 allowed paths listed in C4.md.

## 审计缺陷清单 (Defects)

- **F-01 · P1 · `src/core/agent-runs.ts:285-299`（`hasVisibleGitEntry` 只 stat `projectDir/.git`）与 `:325-335`（`not-repository` 分支返回 `''`）**
  - 事实：`repo/.git` 为空目录（损坏）或 `chmod 000`（不可读），命令从 `repo/sub` 运行时，
    `git rev-parse` 返回 canonical `fatal: not a git repository (or any of the parent directories): .git`
    （exit 128）；分类器判 `not-repository`，守卫在 `repo/sub` 看不到 `.git`，于是
    `runnerLedgerPaths` 返回 `inWorktree=true`，`flow run` **exit 0** 并启动执行器，写出
    `repo/sub/docs/engineering/evidence/agent-runs.jsonl` 与 `quota.jsonl`；`flow runs` 同目录
    exit 0。同一损坏 `.git` 以 `--dir=repo` 运行时正确 exit 2（`corrupt or unreadable`）。
  - 影响：这是修复目标要消灭的 R4/R5A 类：损坏/不可读克隆根下的普通子目录（monorepo/包目录
    是常见 `--dir`）仍会被写回工作区台账，且无 warning；与模块注释“corrupt repository …
    is an error, never a non-git fallback”和任务红线“Do not accept an in-worktree ledger for
    a git project”冲突。触发面比 F1 原案窄（需祖先 `.git` 损坏/不可读 + 子目录运行），但后果
    同类，故评 P1。
  - 建议：`not-repository` 分支向上遍历祖先查找 `.git` 条目（文件/目录，含不可读即视为存在），
    或当 `rev-parse --show-toplevel` 失败而祖先有 `.git` 时按 corrupt 处理；补一条“corrupt
    parent `.git` + 子目录”回归。若 lead 决定把 C1 明确限定为“项目根 `.git`”，则需在任务书/
    模块契约里写明该边界并至少给 warning，而不是静默写仓内台账。
  - 证据：C1.md 的 “Counterexample F-01” 段（含 `git rev-parse` 原文、CLI exit 0、
    `inWorktree=true`、仓内两本台账；空 `.git` 与 `chmod 000` 两形态）。
- **F-02 · P2 · `src/commands/run.ts:540-549` + `src/core/delivery.ts:20-30`**
  - 事实：带 `delivery: {requireCommit:true, checkReturn:true, base:"HEAD"}` 的真实契约包在同一
    shim 下先走 `resolveGitSha`，git 失败被 catch 成 `undefined`，命令 exit 2 但结构化错误为
    `Cannot resolve delivery.base "HEAD" to a commit.`：message 不含项目路径，也不含底层 git
    错误（只有 stderr 有 `fatal: detected dubious ownership …`）；执行器与两本台账仍零写入。
  - 影响：C1 要求 `flow run` 的结构化错误“naming project path and underlying git error”；
    legacy/无契约包满足，真实交付契约包不满足。fail-closed 仍成立，故 P2（报错契约/可诊断性，
    不是污染回归）。
  - 建议：让 `resolveGitSha` 的失败也经过同一三态分类并携带 `dir` 与 stderr 首行，或在
    `RunInputError` 中附上 git 错误与 `path`；补一条契约包 shim 用例。
  - 证据：C1.md 的 “Counterexample F-02” 段（JSON error、stderr、零写入）。

## 未验证 (Unverified)

- 真实跨 uid 的 `safe.directory` 属主拒绝未直接复现（无第二个 uid）；dubious-ownership 用
  fake git shim 走同一分类分支。需在真实属主不一致环境补验。
- 仅 macOS 27.2.1/APFS + git 2.34.0 + Node 24.14.1；Linux/CI/Windows、旧版 git、非英文
  locale 的 fatal 措辞未测（探测已钉 `LC_ALL=C`，但只在上述版本验证）。
- 5s×2 探测的整体延迟未做性能基准（timeout 用例本身约 10s）。
- 未运行正式 `gate`、`auto next --yes` 或 push（任务禁止）；因此没有 gate 结论，也没有
  “remote 未更新”的强证明，只有 `eff-04-fix` 无 upstream 且本审计未执行 push 的事实。
- `flow model-feedback` CLI 未单独起进程验证；它经 `readAgentRunRecords` 的同一
  `AgentRunsInputError` 分支，自适应选模路径已实测 exit 2（C3.md）。需 builder/lead 决定是否
  补一条命令级用例。
- 任务包 `delivery.base` 写的是 `3403171`，但实际审计前 HEAD 是 `7fb7c23`；`3403171` 早于
  审计 setup 提交 `7fb7c23`。用 `--base=3403171` 会把 `7fb7c23` 的任务包/任务书算成
  “未声明实际改动”（CR-12），而这两个路径不在 allowed_paths、任务包路径还在 forbidden，
  无法合法声明。本审计改用 `--base=7fb7c23` 自检；需 lead 在完整仓库复核时使用
  `7fb7c23` 或重绑 base（详见 `## 需要人工复核`）。
- 审计产物的本地提交未完成：`git add/commit` 在写 `.git/worktrees/.../index.lock` 时被 DSH
  workspace-write 沙箱拒绝（`Operation not permitted`；该 worktree 的 git 元数据在 workspace
  之外）。回执与 4 个证据文件当前是未跟踪文件；需主会话在可写 git 元数据的环境执行
  `git add ... && git commit`（不要 push）。这不影响只读结论：check-return 已在未提交状态用
  `--base=7fb7c23` 通过（0 errors / 1 warning）。
- 仍属本批外的既有事项：审计 F2（identity-blind 去重语义，P2）按 non-goal 未动；本次未重验。

## 自决记录 (Self-decisions)

- 结论定为 CHANGES_REQUESTED：F-01 有可复现的 exit 0 + 仓内台账反例，C1 的 corrupt-.git
  要求不能算完全达成；不因主路径绿而豁免。
- 用 `git archive` 解出 `4a94c0f`/`5067342` 到 `/tmp` 做红绿，不建 worktree、不改本仓
  `.git`；红绿夹具、shim、执行器都在 `/tmp/pf-eff04fix-aud`。
- `## 变更文件` 列出回执 + 4 个证据文件而非仅回执：任务判据明确给每个 criterion 指定证据
  文件，且 CR-12 要求实际改动全部声明；这些路径都在 allowed_paths 内。派单硬检查第 9 条
  “仅列回执自身”与本任务证据要求/CR-12 冲突，按可执行的 CR-12 + 判据取证，未删证据。
- 自检 base 用 `7fb7c23` 而非任务包的 `3403171`：后者早于 setup 提交，会把编排产物算进
  审计改动；已把这一 baseline 偏差写进未验证与需要人工复核，不修改任务包。
- 交付契约包（F-02）与祖先 `.git`（F-01）分开记：一个是报错措辞，一个是 fail-open 后果，
  严重度不同，不合并。
- 未把审计缺陷写成经验提案：`本次发现` 为“无新增”，缺陷在 Defects 里，避免 `lesson add`
  把缺陷误当经验六字段。
- 尝试提交审计产物时被沙箱拒绝（git worktree 元数据在 workspace 外，`index.lock` EPERM），
  未绕过、未建新仓库；回执与证据保留为未跟踪文件，交由主会话提交。

## 需要人工复核 (Human review required)

- F-01 的裁决：派单补“祖先 `.git`”守卫（推荐）后复审；或明确把 C1 限定为项目根 `.git` 并把
  子目录损坏根列为接受的已知限制（需在任务书/模块契约写明并至少 warning）；或维持现状接受
  该 fail-open（不推荐，触碰红线措辞）。审计员无权自行豁免红线。
- F-02 的裁决：是否要求交付契约包也带项目路径 + 底层 git 错误；fail-closed 已成立，可降为
  后续 UX 改进，但当前不满足 C1 的字面措辞。
- baseline 偏差：请 lead 用 `7fb7c23`（实际审计前 HEAD）或重绑 `delivery.base`；用
  `3403171` 会因 setup 提交产生 2 条 CR-12 假阳性。任务包/任务书不在本审计 allowed_paths，
  审计员不能改。
- 派单要求 `requireCommit:true` 与审计 playbook“不 commit”存在张力；本审计尝试按任务书
  Delivery 只提交审计产物（回执 + 证据），但沙箱拒绝写 worktree 的 git 元数据
  （`index.lock` EPERM），所以提交未发生。请主会话提交这两个审计产物；不 push、不 gate。
  如 lead 认为审计位不应提交，请明示规则。
- 请主会话在提交审计产物后，用 `--base=7fb7c23`（而非 `3403171`，后者含 setup 提交）复跑
  `check-return`；当前未提交状态已通过（0 errors / 1 warning）。
- 无利益冲突：本审计未参与 PF-EFF-04-FIX 的实现；builder 证据仅作对照，所有结论来自本审计
  自己运行的命令与 `/tmp` 夹具。

## 经验系统交付检查 (Experience delivery check)

- 采纳：任务包未注入候选（任务书 `## Experience` 为 “No hits”/无 candidates），无注入项可采纳。
- 未采纳：无。
- 新增：无新增。F-01/F-02 是本次审计缺陷，不写成经验提案；未创建
  `docs/engineering/experience/GEN-PF-EFF-04-FIX-AUD.md`，未改 `docs/kit`。

## 本次发现 (Findings)

无新增

## 需要决定 (Decisions required)

- needs: lead
- blocking: true
- question: F-01（损坏/不可读祖先 `.git` + 子目录运行时仍写仓内台账，P1，已复现 exit 0）如何处置？
- options: A 派单补祖先 `.git` 守卫并加回归后复审；B 把 C1 限定为项目根 `.git` 并把该场景写成显式例外 + warning；C 维持现状接受 fail-open（与红线冲突）。
- recommendation: A（守卫向上遍历 `.git`；改动局部，直接闭合 R4/R5A 类）。
- consequence: 不处理则 monorepo/子目录在损坏克隆根下仍可能静默污染工作区台账，且与本次修复的契约措辞不一致。

- needs: lead
- blocking: false
- question: F-02（交付契约包的 fail-closed 报错不含项目路径/底层 git 错误，P2）是否本批修？
- options: A 让 `resolveGitSha` 失败走同一分类并带 dir + stderr；B 接受现有 fail-closed，仅记为后续 UX 项。
- recommendation: A（与 C1 字面措辞一致，改动小）。
- consequence: 不阻塞本批的 fail-closed；B 则 C1 的 “structured error naming project path and underlying git error” 对契约包长期不成立。
