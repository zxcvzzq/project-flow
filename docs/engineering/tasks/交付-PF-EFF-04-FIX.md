---
title: 交付-PF-EFF-04-FIX
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: external-executor
last_verified: 2026-12-04
verified_against: 4a94c0f
---

# 交付-PF-EFF-04-FIX · PF-EFF-04 F1 fix: fail closed when the git probe fails

## 一句话结果 (One-line result)

`gitProjectRoot` 从“catch-all 返回空串”改为三态分类（成功答案 / 确证否定 / 探测失败）：
缺 git、超时、权限、损坏仓库、意外退出一律抛 `AgentRunsInputError` 由命令层 fail-closed
（exit 2、结构化错误含项目路径与底层 git 错误、无堆栈、执行器不启动、两本台账零写入），
而确非仓库的 scratch 目录与正常 git worktree 的既有路径行为原样保留；红绿对与审计 F1
同型夹具复跑均已记录，结论 C1–C4 达成，typecheck 0、`npm run check` 955/955（≥基线 944）。

## 逐条判据结论 (Criteria matrix)

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 达成：五类探测失败 + corrupt `.git` 两形态均抛 `AgentRunsInputError`；`flow run` exit 2、无堆栈、执行器未启动、仓内零台账；fake git shim 回归已加（先红 6 例后绿） | `docs/engineering/evidence/PF-EFF-04-FIX/C1.md` |
| C2 | 达成：真非 git 目录仍走 legacy 仓内路径（含端到端 run 各 1 行台账）、正常 git worktree 仍走 `$FLOW_HOME/runner-ledger` 外置路径，既有 PF-EFF-04 用例全部原样通过 | `docs/engineering/evidence/PF-EFF-04-FIX/C2.md` |
| C3 | 达成：读端 `flow runs` 与写端 `flow run` 同报路径+底层错误 exit 2；无 `catch→''` 残留；审计 F1 后果链（shim run → check-return）复跑：exit 2 零写入、check-return exit 0、台账相关 finding=0（修复前为 exit 1 点名两路径） | `docs/engineering/evidence/PF-EFF-04-FIX/C3.md` |
| C4 | 达成：typecheck exit 0；targeted 20/20 与 3/3 exit 0；全量 `npm run check` exit 0、955/955（基线 944+新增 11）；diff 全部 ⊆ allowed_paths、forbidden 零命中；未 push、未 gate | `docs/engineering/evidence/PF-EFF-04-FIX/C4.md` |

## 变更文件 (Changed files)

- `src/core/agent-runs.ts`
- `src/commands/run.ts`
- `tests/agent-runs.test.ts`
- `tests/run.test.ts`
- `docs/engineering/evidence/PF-EFF-04-FIX/C1.md`
- `docs/engineering/evidence/PF-EFF-04-FIX/C2.md`
- `docs/engineering/evidence/PF-EFF-04-FIX/C3.md`
- `docs/engineering/evidence/PF-EFF-04-FIX/C4.md`
- `docs/engineering/experience/GEN-PF-EFF-04-FIX.md`
- `docs/engineering/tasks/交付-PF-EFF-04-FIX.md`

`src/commands/run.ts` 仅头注释补充 fail-closed 契约声明，行为代码零改动；修复点单点在
`src/core/agent-runs.ts` 的探测与分类。未动任务包、审计证据、kit 快照（docs/kit）、
模型配置（models*.json）与项目配置（.flow.json）；未 push、未跑 gate。

## 验证证据 (Verification evidence)

完整命令输出见各证据文件；此处为判据要求的先红后绿对（修复实现之前先写测试）：

RED — `node --test tests/agent-runs.test.ts` → **exit 1**（20 tests / pass 14 / fail 6）：

```
✖ PF-EFF-04-FIX C1: git exiting 128 with a non-not-a-repository message fails closed …
✖ PF-EFF-04-FIX C1: an unexpected git exit code surfaces the code and stderr
✖ PF-EFF-04-FIX C1: git missing from PATH fails closed (spawn ENOENT is not "non-git")
✖ PF-EFF-04-FIX C1: a non-executable git binary (EACCES) fails closed
✖ PF-EFF-04-FIX C1: a git probe that exceeds its timeout fails closed (~5s by design)
✖ PF-EFF-04-FIX C1: a corrupt repository (bogus .git gitdir, empty .git dir) fails closed …
AssertionError: Missing expected exception.   ← 旧代码把探测失败静默当成非 git 目录（=审计 F1）
```

GREEN — 实现修复后同一命令 → **exit 0**（20/20）；`node --test --test-name-pattern="PF-EFF-04" tests/run.test.ts`
修复前 exit 1（3/1/2，C1、C3 两用例红）→ 修复后 exit 0（3/3）；全量
`npm run check` → exit 0，tests 955 / pass 955 / fail 0（基线 944/944 + 新增 11，无删改既有用例）。

真实 CLI 复现（/tmp 夹具、legacy 任务包、dubious-ownership git shim，与审计 F1 同型）：
`flow run --json` → exit 2，错误 message 含项目路径与底层 git 错误原文，stderr 无堆栈；
`ls <clone>/docs/engineering/evidence/` → 目录不存在；`flow runs` 同 shim → exit 2；
补齐夹具回执后 `flow check-return --base=HEAD --json` → exit 0、errors 0、
`agent-runs|quota` 相关 finding 0（修复前该链路为 run exit 0 + 仓内两台账 + check-return exit 1 点名两路径）。

## 未验证 (Unverified)

- 真实 `safe.directory` 属主拒绝（跨 uid）未直接复现，与 shim 走同一分类代码路径推断（继承审计 F1 的同类限制）。
- 非英文 locale 的 git：探测 env 已钉 `LC_ALL=C`，但仅在本机 git 2.34（macOS）验证措辞匹配；更老 git 版本与 Linux/CI 环境的措辞稳定性未测。
- bare 仓库 / submodule / `.git` 悬挂符号链接的克隆根边界未入测试（lab 中验证过“`.git` 文件指向有效仓库”探测成功路径）；沿用审计未验证项，需后续补边界用例。
- 慢文件系统下 5s×2 次探测的整体延迟未做性能基准（timeout 用例约 10s 为两次探测各 5s 的设计代价）。
- 全量 `npm run check` 在本 worktree 经 tsc 包装脚本等价验证（node_modules 符号链接失效、`npm ci` 被权限拒绝，同审计 C4）；单一命令在可安装环境的整体复跑需主会话补验。
- C3 的 check-return 链路与审计 F1 复现用同型 legacy 夹具 + 手工回执，未走真实子会话执行器全链。

## 自决记录 (Self-decisions)

- 抛错点放在 `gitProjectRoot` 内部而非命令层：单一改动覆盖 run/runs/model-feedback/自适应选模全部消费方，各命令层的 `AgentRunsInputError→exit 2` 映射均为既有通道；影响：错误措辞集中于此函数。
- 分类采用“canonical 措辞白名单 + 其余皆失败”：git 的 `not a git repository (or any of the parent directories)` 是唯一可信的“确非仓库”信号，其余 128（如 `not a git repository: <path>`、`invalid gitfile format`）与意外退出码一律失败；并加“报无仓库但 `.git` 条目可见”护栏覆盖空/权限剥离目录；影响：探测 env 新增 `LC_ALL=C`。
- 成功但空输出的 git 视为探测失败（原代码等同非 git）：真实 git 在仓库内必打印 common dir；影响面为异常安装形态。
- EACCES 回归用单条目 PATH：libuv 对多条目 PATH 会跳过不可执行项，单条目才能确定性触发 EACCES；影响：仅测试构造手法，产品分类两种情形都覆盖。
- 环境等价验证：本 worktree `node_modules` 符号链接失效且安装被权限拒绝，未改动失效链接，改用 /tmp 下 tsc 包装脚本（兄弟 worktree tsc 7.0.2 + @types 24.19.2，与 package-lock 一致）后原样跑 `npm run check`；未改 package.json/tsconfig。
- 交付按任务书 Delivery 本地提交（实现+回执+证据+GEN 一次提交），不 push、不 gate、不自判审计结论。

## 需要人工复核 (Human review required)

- F1 修复结论由主会话复审后裁决是否解除 CHANGES_REQUESTED；审计建议的“至少补 warning”降级选项未采用——实现选了红线完全闭合的 fail-closed（exit 2），git 降级环境下 legacy 非 git 目录仍可运行，但真实 git 仓库探测失败时命令不可用，这是有意的行为收紧。
- 审计 F2（identity-blind 去重语义，P2）按任务 non-goal 未动，仍待 lead 裁决。
- `docs/engineering/experience/GEN-PF-EFF-04-FIX.md` 为通用提案，是否 promote 由启动包维护者决定。

## 经验系统交付检查 (Experience delivery check)

- 采纳：任务包未注入候选（任务书 `## Experience`：“No candidates injected”；三源检索记录见 experience.note——operator 台账无匹配、项目台账无匹配、通用库无匹配），无注入项可采纳。
- 未采纳：无。
- 新增：一条通用候选，六字段见 `## 本次发现`，脱敏文档见
  `docs/engineering/experience/GEN-PF-EFF-04-FIX.md`（仅提案，未改 `docs/kit`）。

## 本次发现 (Findings)

- 触发信号：探测子进程用 catch-all 返回空值，下游把“空/失败”统一当成“环境中没有该特性”并走回退写入。
- 一句话结论：探测结果必须三态分类——成功答案、确证否定（匹配目标程序规范措辞并钉死 locale）、探测失败（缺失/超时/权限/损坏/意外退出）；只有确证否定可走回退，失败一律抛给命令层 fail-closed，另加“特征条目可见却报否定”护栏兜住半损坏状态。
- 证据：失败 git shim 回归（先红 exit 1 六例、后绿 exit 0）与同型夹具后果链复跑（修复前 run exit 0 静默污染 + check-return exit 1 点名两路径；修复后 run exit 2 零写入 + check-return exit 0 台账 finding 0）。
- 适用范围：以外部进程探测做分支决策的 CLI/构建器/代理运行时，尤其在容器、CI、权限受限环境。
- 失效条件：探测为纯内存判断或库 API 可区分错误类型，或两条分支后果对称走错无害时，三态分类属于过度设计。
- 复核日期：2027-06-01。

## 需要决定 (Decisions required)

无
