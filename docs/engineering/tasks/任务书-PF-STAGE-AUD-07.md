---
title: "PF-STAGE-AUD-07 · PF-RUN-CONTINUE-02 E1-B3 前台 run-continue 判定接线独立交付审计"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: auditor
owner: independent-auditor
reviewer: lead
risk: L3
review_level: L3
read_only: true
plan_version: 1
last_verified: 2026-12-23
verified_against: 0b81fe08c5f3294eb130714141d9d494e0c0b795
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-07/v1
  content_sha256: 49eb24079f002f22626eb4ad9517e9d1d799317757b3aae52010bee429c7a3f3
---

# PF-STAGE-AUD-07 · PF-RUN-CONTINUE-02（E1-B3）独立交付审计

**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本次审计执行、复核或 gate。本包只审计 E1-B3 离线判定接线单包 `PF-RUN-CONTINUE-02` 一个包，不重做或修改它，也不代表实际同 session 续写、B4、完整 E1-B 或 E1 已收口。

> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review_level=L3。
> 审计对象是本地 branch `pf-run-continue-02` 上已冻结的交付链（S6→I→D），不是作者观察、builder 自报或 lead 的口头结论。

## 1. 冻结水位与审计对象

| 项目 | 固定值 |
|---|---|
| 仓库（repo.path） | `/Applications/My_everything/dsh/project-flow` |
| 公共基线 S6（repo.head） | `0b81fe08c5f3294eb130714141d9d494e0c0b795` |
| S6 tree（repo.tree） | `f6b7723328556665aefdc43abfda38d0e9e2fa6c` |
| 基线 branch | `main`（起草时 HEAD=S6；lead 落位本审计包后 main 可前移，S6 仍是唯一固定比较锚点） |
| 被审 branch / worktree | `pf-run-continue-02` / `.worktrees/pf-run-continue-02` |
| 实现提交 I | `762f431c0d57eac77df7a06487720c392cd44c24`（tree `f67b037437e5c18d25bf8b634560ab36ff423a46`） |
| final D | `5f107de0fae926fed8c6780ad19a7197fffdfcac` |
| final tree | `3961b591e37a32416536ac36f522349ac8003e6c` |
| 被审最终回执 | `status=DONE`、owner=`builder-run-continue-02`、last_verified=2026-12-23、verified_against=I；`## 未验证` 为“无” |
| 本审计包 delivery | `requireCommit=false`、`checkReturn=true`、`base=HEAD` |
| 本审计回执 | `docs/engineering/tasks/交付-PF-STAGE-AUD-07.md` |
| 本审计写集 | `docs/engineering/tasks/交付-PF-STAGE-AUD-07.md`、`docs/engineering/evidence/PF-STAGE-AUD-07/**` |

### 1.1 唯一提交链与待核声明

- 唯一链（旧→新，须由 `git log --reverse --format='%H %P %s' S6..FINAL` 独立确认）：`0b81fe08c5f3294eb130714141d9d494e0c0b795`（S6，task/book setup）→ `762f431c0d57eac77df7a06487720c392cd44c24`（I，源码与测试）→ `5f107de0fae926fed8c6780ad19a7197fffdfcac`（D，C1–C6 evidence 与回执）。S6 是祖先，I/D 对象存在且为 commit，worktree clean。
- final 回执 frontmatter `verified_against` 的实值为 `762f431c0d57eac77df7a06487720c392cd44c24`（I），不是 final D。审核席必须核可达性及含义，不得用 final 覆盖。
- 该包 task JSON 内的 `repo.head`/`repo.tree` 是作者观察 H：`5d17b0e1ebbf7a3fff13e939e57bfee15597b9c3` / `eaa683e8278d9e3c2227c9868a7d445e8f9ce7fb`。**H 不是 S6**；不得拿 H 做 `git diff`/`check-return --base`，也不能当 setup。
- `PF-RUN-CONTINUE-02.task.json` 与 `任务书-PF-RUN-CONTINUE-02.md` 在 S6 与 D 的字节须相同；当前 `canonicalAuthoringTaskBookDigest(taskRaw,bookRaw)` 复算须等于 task `authoring.content_sha256` 与书 frontmatter（起草时读得 `18a10a105e6cda07012d49388a1deaf63a9fa4d18480f884e9601610178fd1b3`，以独立复算为准）；seat=Astra、output_ref=`astra-01/PF-RUN-CONTINUE-02/v1`、无 waiver。
- 实际 `git diff S6..D` 应 **10 路径**：M `src/cli.ts`、M `src/commands/run.ts`、A `tests/run-continue-runner.test.ts`、A `docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md`–`C6.md` 六份、A `docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md`；以审核席实际 diff 为准。
- builder 自报与 lead 另跑待独立读回（不是审计席结论）：builder `npm run check` exit0 / 2318 pass / duration_ms 287236.866542，日志 `/tmp/rc-full-check.out`；新套件 40 项，定向六套件 227/227，typecheck/docs:check exit0。lead 告知另在 D clean worktree 独占重跑 exit0 / 2318 pass / duration_ms 285792.812792，日志 `/tmp/pf-lead-recheck-pf-run-continue-02.log` 与同前缀 `.exit`。**D 的 10 路径不含日志文件**；两者都只是待核读回，不能写成审计席实跑。
- 收口边界：本包只审 E1-B3 离线判定接线；不认证实际同 session 续写、真实模型/网络/宿主/provider、预算/证据/managed 组合、B4 或完整 E1。

## 2. 必读与读取方式

1. 先读 `skills/project-flow-auditor/SKILL.md` 与 `AGENTS.md`，遵守只读角色、无栈、三选一结论与 14 节回执要求。
2. 读 task JSON 原文（唯一机器判据）、任务书与被审回执/C1–C6；`required_reading` 全表见 §5，逐项读取并注明水位。
3. 允许只读 `.worktrees/pf-run-continue-02` 的 final；不改它、不 checkout/reset/stash，不让测试改它 tracked 文件。所有命令原样取退出码。
4. 读 build logs 只作日志核对，不改 `/tmp`；不得把 lead 的复跑或 builder 自报算作审核席独立运行。

## 3. 写入边界、交付与只读约束

- 审核席只写 `docs/engineering/tasks/交付-PF-STAGE-AUD-07.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-07/**`；其它（含 task/book、被审 source/tests/receipt、main/worktree、docs/kit、配置、账本）只读。
- 审核席自己的回执按 `delivery={requireCommit:false,checkReturn:true,base:HEAD}`：写完后在当前交付状态 `HEAD` 为 base 跑 check-return 并记 exit；**不要用被审链 S6 代替本审计交付 base**。
- 回执 frontmatter 至少 `title`、`doc_type: delivery_receipt`、`status: AUDITED`、`owner`、`last_verified`、`verified_against`（实际核对 OID）。正文必须含下列 14 个二级标题，顺序不变：

## Review conclusion
## 一句话结果
## 逐条判据结论
## 变更文件
## 验证证据
## Findings
## 派单预算
## 未验证
## 自决记录
## 需要人工复核
## 经验系统交付检查
## 本次发现
## 需要决定
## 独立性记录

- `## Review conclusion` 首行只能是三选一 `ACCEPTED ——` / `CHANGES_REQUESTED ——` / `BLOCKED ——`（单包，不用多包聚合），不得 `ACCEPTED_WITH_UNVERIFIED`。
- `## 逐条判据结论`：C1–C5 每行 met/not met/unverified、事实摘要、evidence 路径；必须与 Findings/未验证一致。
- `## Findings`：P0/P1/P2 给 ID、location（file:line 或命令）、fact、impact、recommendation；无则 `无`。`## 未验证` 逐项写未独立核复的事实、原因、谁补做；自决/人工复核/需要决定无则写 `无`。
- `## 派单预算` 如实写实际用时/预算口径，不造 token/费用。`## 经验系统交付检查` 写 adopted/not adopted/new，无新增写 `无新增`。
- `## 独立性记录`：写与 builder/lead 的席位分离（能证才写证据，否则未验证）、未参与被审实现/回执声明、开始/结束 git status 与实际写入只在 allowed_paths 的输出。

## 4. 判据 C1–C5（原文，与 task JSON 一致）

- **C1** 固定水位、提交图与字节绑定。只用只读 git/Node 命令独立复核：S6=0b81fe08c5f3294eb130714141d9d494e0c0b795 对象存在且 tree=f6b7723328556665aefdc43abfda38d0e9e2fa6c；branch pf-run-continue-02 的 final D=5f107de0fae926fed8c6780ad19a7197fffdfcac，tree=3961b591e37a32416536ac36f522349ac8003e6c；`git log --reverse --format='%H %P %s' S6..FINAL` 应为唯一链 S6→I=762f431c0d57eac77df7a06487720c392cd44c24（tree=f67b037437e5c18d25bf8b634560ab36ff423a46）→D，与固定表逐项一致，S6 是祖先，I/D 对象存在且为 commit，worktree `git status --porcelain -uall` 为空。写出 final 回执 `verified_against` 实值：762f431c0d57eac77df7a06487720c392cd44c24（I），核可达且不得把 D 或 final 当该字段。明确区分作者观察 H：该包 task JSON 的 repo.head=5d17b0e1ebbf7a3fff13e939e57bfee15597b9c3、repo.tree=eaa683e8278d9e3c2227c9868a7d445e8f9ce7fb，均不是 S6，不得拿 H 代替 S6 做 diff/check-return。对 PF-RUN-CONTINUE-02.task.json 和任务书在 S6 与 final 的字节分别求 SHA-256 并确认相同；用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 18a10a105e6cda07012d49388a1deaf63a9fa4d18480f884e9601610178fd1b3，须自行复算），确认 seat=Astra、output_ref=astra-01/PF-RUN-CONTINUE-02/v1、无 waiver。对每个 final 用 `git show FINAL:<path>` 与 worktree 读回（至少 task/book、回执、C1–C6 证据、新增测试）记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-07/chain-integrity.md。
- **C2** 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 `git -c core.quotePath=false diff --name-status --no-renames S6..HEAD`、`--stat` 与 `git diff --check S6`：实际应 10 路径——修改 `src/cli.ts`、`src/commands/run.ts`，新增 `tests/run-continue-runner.test.ts`，新增 `docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md`–`C6.md` 六份与 `docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md`。该包 task JSON 的 allowed_paths（5 条，含 docs evidence glob 与回执）覆盖全部 10 路径；逐路径对照 forbidden 与 doc_impact，不得未声明/少报/多报或禁止改动；无异常模式/二进制/重命名且无新依赖。特别核未改 task/book（S6 字节）、已验收 `src/core/run-continue.ts`/run-continue 工具与旧测试、PF-RUN-EVIDENCE-02/PF-RUN-BUDGET-01 等既有代码/功能、managed-job、其它任务/证据/回执/账本、skills、docs/kit、配置或脚本。核对 doc_impact 的 note 与实际 diff/回执一致。执行 `git diff --check S6` 与 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json --json`，记录退出码、errors/warnings；读回 worktree clean。审核席自己的写集仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-07.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-07/**`；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-07/scope-and-boundaries.md。
- **C3** 被审回执形式与 check-return。在 final worktree cwd 独立执行 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md --base=0b81fe08c5f3294eb130714141d9d494e0c0b795 --json`，保留原始退出码与完整 JSON 摘要。如实记录 exit（lead 起草时复核 exit 0、errors 0、warnings 0，须实际重跑，不能照抄），任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 实值为 status=DONE、owner=builder-run-continue-02、last_verified=2026-12-23、verified_against=762f431c0d57eac77df7a06487720c392cd44c24（I），`## 未验证` 为“无”；必需十节、`## 自决记录`、`## 需要人工复核`、`## 需要决定`、`## 经验系统交付检查` 与 `## 本次发现` 齐全且无自相矛盾。核对 C1–C6 逐条结论、`## 变更文件`（按 CR-12 排除回执自身的边界应核对 9 条：3 源码/测试 + 6 证据）、doc_impact 与实际 diff；不得把 builder 的 DONE 写成审计已通过，也不得照抄任何旧包状态（本包不是 DONE_WITH_UNVERIFIED）。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链 S6 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-07/check-return.md。
- **C4** 被审包 6 条 C1–C6 逐条抽验与定向测试。对 PF-RUN-CONTINUE-02.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line 或 evidence section）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须实际在 final worktree cwd 运行 `node --test tests/run-continue-runner.test.ts`（申报 40/40 pass）与 `node --test tests/run-continue-runner.test.ts tests/run-continue.test.ts tests/run.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/run-evidence-runner.test.ts`（申报 227/227 pass），逐一记 exit、tests/pass/fail/skipped/todo；还须运行 `npm run typecheck`、`npm run docs:check`，不能只抄回执。抽验至少覆盖：成对显式 `--run-continue-state`/`--run-continue-observation` 缺一/空值/纯空白的 exit2，及与 `--dry-run`、两个 B1 预算选项、两个 B2 证据选项、`--managed` 混用的 exit2 且无 managed journal/ledger/queue/spawn 副作用；无新选项 legacy 的输出/退出/fallback 不变且无 `runContinue`；state 在任何 ledger/queue/spawn 前由 core `validateState` 校验，缺失/坏 JSON/坏 schema exit2 且无副作用，不用默认值/FLOW_SESSION_ID/timeout/预算/观察补齐，不 bootstrap；observation 在 attempt/fallback 循环结束后按显式路径读一次、运行前不解析，文件缺失/坏 JSON/字段非法仍交 core decide 得 unknown/stop、不抛未捕获异常，不能从 stdout/stderr/exit code/usage/timeout/classifyFailure 生成；摘要逐字段等于 core decide 的 classification/action/reason/sameSession/sampleId/attemptId/sessionId/continuationCount/used/caps，不含 nextState；无新选项无字段；JSON 与 human 输出可见且明确 advisory/not executed，`RunResult.ok`/delivered/attempts/exit 不因 action 改变；action=continue_same_session 不重 spawn、不增 attempt、不改 argv/stdin/env、不写 state/observation/nextState，字节前后相同，quota fallback 仍按原样；session null/不一致、halted、usage/caps 未知、硬停止信号、硬帽/continuationCount 达上限均 stop/unknown，优先级仍由 core 决定。核已验收 `src/core/run-continue.ts`/`src/tools/run-continue.ts` 和旧测试未改。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-07/criterion-evidence.md。
- **C5** 全量检查复核、未验证与单包三选一裁决。只读核对 final 回执 `交付-PF-RUN-CONTINUE-02.md` 与其 C5 证据：回执自报独占 `npm run check` exit 0、tests 2318/pass 2318/fail 0/cancelled 0/skipped 0/todo 0、duration_ms 287236.866542；C5 记先前后台调用被父工具 120s 窗口中断、确认无残留后以 background job 独占重跑。final frontmatter 实读为 `status: DONE`、owner=builder-run-continue-02、`verified_against`=I，`## 未验证` 写“无”；不得把 DONE 当审席已通过。核对 D 的 10 路径不含日志：builder 的日志是 `/tmp/rc-full-check.out`（起草时 288241 B、SHA-256 4f857a715961d9907c0724c87746af880051b7d7d7b41635c114bcdf88be6cd4；tail 含 tests 2318/pass 2318/fail 0/cancelled 0/skipped 0/todo 0/duration_ms 287236.866542 与 FULL_CHECK_EXIT=0），定向 `/tmp/rc-targeted.out`（22202 B、SHA-256 a8de8ff5face67a5bdbff4630302ef54ee408093bf08ff10d228a14180f0828c，summary tests 227/pass 227/fail 0）与 `/tmp/rc-green.out`（3933 B、SHA-256 0e3c995c6c6c5f4f2ef7ef9d28a886fce574caba33f9fbfc719506a219a3c048）须独立 ls/wc/sha256/tail 读回；检查日志是否含命令、环境、退出码、commit/时间绑定，缺绑定保留限制，不猜补。lead 告知另在 D=5f107de0fae926fed8c6780ad19a7197fffdfcac 的 clean worktree 独占重跑 exit 0、tests 2318/pass 2318/fail 0、duration_ms 285792.812792，日志 `/tmp/pf-lead-recheck-pf-run-continue-02.log` 与同前缀 `.exit`；须独立读回（起草时 log 288278 B/SHA 7c8ce60c99c395d901a2728a7824d42053977882a093a32b509a1355cb5e883d、exit 2 B/SHA 9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa、内容 0）并单列，不能与 builder 自跑混同或说成审核席重跑。核对 I→D diff 仅六份 C1–C6 证据与回执共 7 路径、无 src/tests 变更，以说明全量观察的源码范围。审计席不要求重跑 `npm run check`；若自愿只可独占（OP-008）并原样记成功/失败/中断/权限，不并发。本审计只审 PF-RUN-CONTINUE-02 单包（E1-B3 离线判定接线）：`## Review conclusion` 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致，不得 ACCEPTED_WITH_UNVERIFIED。写清它只审前台 run-continue 判定接线，不认证 run-continue 实际同 session 续写、B3 之后的真实模型/网络/宿主/provider、预算/证据/managed 组合、B4 或完整 E1。`## 独立性记录` 记实际只读写入范围、前后 git status 与可证/不能证席位独立性；output_schema 14 节齐全。证据 docs/engineering/evidence/PF-STAGE-AUD-07/full-check-and-verdict.md。

## 5. 必须读取的来源（`required_reading`）

1. `skills/project-flow-auditor/SKILL.md` — auditor 只读职责、三选一结论与回执必需节
2. `AGENTS.md` — 仓库角色、路径、交付、经验、硬规则
3. `docs/engineering/plans/PF-FIXED-LAYOUT.md` — E1 固定布局与 B3 的边界背景
4. `.scratch/next-phase-20261222/lead/dispatch-PF-RUN-CONTINUE-02.md` — lead 对被审 B3 包的派工/范围背景（只读，不凌驾 task JSON）
5. `.scratch/next-phase-20261222/astra/e1b2-b3-options.md` — E1-B2/B3 前置选择与 D6–D8 已拍板上下文（不是判据）
6. `docs/engineering/tasks/PF-STAGE-AUD-06.task.json` — 上一审计任务格式参照
7. `docs/engineering/tasks/任务书-PF-STAGE-AUD-06.md` — 上一审计任务书格式参照
8. `docs/engineering/tasks/交付-PF-STAGE-AUD-06.md` — 上一审计回执格式参照
9. `docs/engineering/evidence/PF-STAGE-AUD-06/**` — 上一审计证据结构参照
10. `docs/engineering/review/审查-PF-RUN-EVIDENCE-02-2026-12-23.md` — E1-B2 已验收边界与 B3 不在其内（只读上下文）
11. `docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md` — E1-B1 验收及互斥背景
12. `docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json` — 被审任务包（唯一机器判据，S6 原文）
13. `docs/engineering/tasks/任务书-PF-RUN-CONTINUE-02.md` — 被审任务书（S6 原文）
14. `docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md` — 被审 final 回执（status=DONE，verified_against=I；## 未验证=无）
15. `docs/engineering/evidence/PF-RUN-CONTINUE-02/**` — 被审六条 C1–C6 证据（final worktree/D）
16. `src/commands/run.ts` — 被改：run-continue state/observation 接线、判定摘要与互斥（final worktree/D）
17. `src/cli.ts` — 被改：两个显式选项、互斥与 help（final worktree/D）
18. `tests/run-continue-runner.test.ts` — 被审新增 40 项离线接线测试（final worktree/D）
19. `src/core/run-continue.ts` — 既有纯 validateState/decide/RunObservation 语义（只读前置，必须未改）
20. `src/tools/run-continue.ts` — 既有 run-continue 独立 CLI（只读，必须未改）
21. `tests/run-continue.test.ts` — 既有 42 项 run-continue 测试（只读，必须未改）
22. `src/commands/run-evidence.ts` — 既有 B2 证据服务/互斥边界（只读对照）
23. `src/commands/run-budget.ts` — 既有 B1 预算接线/互斥边界（只读对照）
24. `src/commands/managed-job.ts` — 明确未改且与 B3 互斥的 managed 入口（只读对照）
25. `tests/run.test.ts` — 既有 fresh-run/fallback/ledger 回归（定向实跑）
26. `tests/run-budget.test.ts` — B1 回归（定向实跑）
27. `tests/run-evidence.test.ts` — E2 回归（定向实跑）
28. `tests/run-evidence-runner.test.ts` — B2 回归（定向实跑）
29. `src/core/authoring-source-evidence.ts` — canonicalAuthoringTaskBookDigest 与 planning-only 区别
30. `src/core/task-package.ts` — task 解析与 allowed/forbidden/doc_impact 语义
31. `src/commands/check-return.ts` — check-return 合同（审计席和被审包使用）
32. `/tmp/rc-full-check.out` — builder 自报的最终全量 check 日志（外部 /tmp，需独立读回 SHA/数值/绑定限制）
33. `/tmp/rc-targeted.out` — builder 定向测试日志（六文件 227 项；须自行实跑对照）
34. `/tmp/rc-green.out` — builder 40 项新测试最终绿日志（须自行实跑对照）
35. `/tmp/pf-lead-recheck-pf-run-continue-02.log` — lead 另跑的独立全量日志（外部 /tmp，不混同 builder/审计）
36. `/tmp/pf-lead-recheck-pf-run-continue-02.exit` — lead 全量 exit 文件（内容 0）

## 6. 停止点与硬红线

- 不修改被审任何内容；不 commit/push/gate、不 checkout/reset/stash；只读审计发现缺陷记 Findings，不修。
- 退出码不接管道（例如用临时输出/变量后 echo exit；不能 `| head` 吞 exit）。stdout/stderr 失败分别记。
- 不虚构、不把未找到/不可读写成已排除/已通过；不编造命令结果、哈希、测试数或 OID。
- 全量不是必做；如自愿重跑只可独占（OP-008），并原样记成功/失败/中断/权限原因。不得并发。
- 若对象缺失、水位冲突或超出只读权限，停并记 BLOCKED/报告 lead；不要用未验证结果推进结论。

## 7. 经验、文档影响与交付

- 经验 note：2026-12-23 实际三源检索 `lesson suggest --include-kit --role=auditor --tag=...`；operator.state=ok（10），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。注入 OP-006、OP-008、OP-010；其余 rejected；added=[]，不改账本/kit/GEN。
- 注入 OP-006（证据/交付）：C2/C3 要把 doc_impact、10 路径实际 diff 与回执变更文件逐路径核对。
- 注入 OP-008（门禁/状态）：C5 区分 builder /tmp 自报、lead 另跑与审核席读回；如自愿重跑必须独占。
- 注入 OP-010（失败/退出码）：C4 要区分 state 预检 exit2 与 observation 缺失 unknown/stop 不改 ok/退出码的边界。
- doc_impact：只新增本审计回执与 evidence，不改产品/设计文档、既有任务包/书/回执/证据/经验。
- 回执：`docs/engineering/tasks/交付-PF-STAGE-AUD-07.md`，14 节齐全；逐条 C1–C5 给命令、退出码、关键输出与 evidence 路径。
- delivery：requireCommit=false、checkReturn=true、base=HEAD；不 push、不 gate。
- estimate：90 分钟 primary + 30 分钟 extension，confidence=medium，calls=null、tokens=null；仅为估算，不是授权。

## 8. 自检命令（只用于作者草案校验，不是审计执行）

- `node src/cli.ts task validate --task=.scratch/next-phase-20261222/astra/audit-07/PF-STAGE-AUD-07.task.json --json`
- `node src/cli.ts brief --task=.scratch/next-phase-20261222/astra/audit-07/PF-STAGE-AUD-07.task.json --out=/tmp/audit07-brief-check.md --force`
- 审核席实际验收仍按 task JSON；以上作者只读自检不是审计取证。
