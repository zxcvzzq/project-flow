---
title: "PF-STAGE-AUD-08 · PF-TOKEN-02-EVAL-HARNESS-01 B4 D2 离线评估 harness 独立交付审计"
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
verified_against: 79bcb30133536a299a9332dde4ab7dfa184533b2
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-08/v1
  content_sha256: 7f987b9e25f5fea58f25da9ff489379c5c0083c39ef0394acb6fe265e09eefc7
---

# PF-STAGE-AUD-08 · PF-TOKEN-02-EVAL-HARNESS-01（B4 D2 离线评估 harness）独立交付审计

**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本次审计执行、复核或 gate。本包只审计 B4 D2 离线 harness 单包 `PF-TOKEN-02-EVAL-HARNESS-01` 一个包，不重做或修改它，也不代表 D2 已执行、真实模型/外网/宿主已验证、B4 已验收或完整 E1/E3/E4 已收口。

> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review_level=L3。
> 审计对象是本地 branch `pf-token-02-eval-harness-01` 上已冻结的交付链（S7→I→D），不是作者观察、builder 自报或 lead 的口头结论。

## 1. 冻结水位与审计对象

| 项目 | 固定值 |
|---|---|
| 仓库（repo.path） | `/Applications/My_everything/dsh/project-flow` |
| 公共基线 S7（repo.head） | `79bcb30133536a299a9332dde4ab7dfa184533b2` |
| S7 tree（repo.tree） | `24b2bcf50e9c98a3f2b0dce342c9752bf910f718` |
| 基线 branch | `main`（起草时 HEAD=S7；lead 落位本审计包后 main 可前移，S7 仍是唯一固定比较锚点） |
| 被审 branch / worktree | `pf-token-02-eval-harness-01` / `.worktrees/pf-token-02-eval-harness-01` |
| 实现提交 I | `80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`（tree `a54c3f17b9cf7c37779d77d40aea6e3a91f5be16`） |
| final D | `4c6d504866764b36537acf0c4f97fc634383cec5` |
| final tree | `5b4edc8cc879a7b4f9debbcb2a86c8008581545f` |
| 被审最终回执 | `status=DONE`、owner=`builder-eval-harness-01`、last_verified=2026-12-23、verified_against=I；`## 未验证` 为“无” |
| 本审计包 delivery | `requireCommit=false`、`checkReturn=true`、`base=HEAD` |
| 本审计回执 | `docs/engineering/tasks/交付-PF-STAGE-AUD-08.md` |
| 本审计写集 | `docs/engineering/tasks/交付-PF-STAGE-AUD-08.md`、`docs/engineering/evidence/PF-STAGE-AUD-08/**` |

### 1.1 唯一提交链与待核声明

- 唯一链（旧→新，须由 `git log --reverse --format='%H %P %s' S7..D` 独立确认）：`79bcb30133536a299a9332dde4ab7dfa184533b2`（S7，审计前 setup）→ `80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`（I，3 源+3 测试）→ `4c6d504866764b36537acf0c4f97fc634383cec5`（D，C1–C6 evidence 与回执）。S7 是祖先，I/D 对象存在且为 commit，worktree clean。
- final 回执 frontmatter `verified_against` 的实值为 `80ab33f2c4f7c142d31e639448b520e5bc2b2d9e`（I），不是 final D。审核席必须核可达性及含义，不得用 final 覆盖。
- 该包 task JSON 内的 `repo.head`/`repo.tree` 是作者观察 H：`b2a25d567ec485b719eb5f4426d7b8f4795c12d2` / `a83656aba98232b438eb17b6d41430a1e27f6c7d`。**H 不是 S7**；不得拿 H 做 `git diff`/`check-return --base`，也不能当 setup。
- `PF-TOKEN-02-EVAL-HARNESS-01.task.json` 与 `任务书-PF-TOKEN-02-EVAL-HARNESS-01.md` 在 S7 与 D 的字节须相同（起草时 task SHA-256 `6e8bfc72240ac56874252e677d96b1c719c490a06765b7bbfffa19f6f1c3b646` / 24028 B；book SHA-256 `07f82124728056e4c38e94d3632b5afad57e494a224b16b4fae64b06d94b2539` / 13966 B）；当前 `canonicalAuthoringTaskBookDigest(taskRaw,bookRaw)` 复算须等于 task `authoring.content_sha256` 与书 frontmatter（起草时 `e1bad45bc2d4c64cba547c96097c5484d0d3174e5fae2ae3825ff7149de4bd7c`，以独立复算为准）；seat=Astra、output_ref=`astra-01/PF-TOKEN-02-EVAL-HARNESS-01/v1`、无 waiver。
- 实际 `git diff S7..D` 应 **13 路径，均为 A**：`src/core/eval-harness.ts`、`src/tools/eval-matrix.ts`、`src/tools/eval-meter-proxy.ts`、`tests/eval-harness.test.ts`、`tests/eval-matrix.test.ts`、`tests/eval-meter-proxy.test.ts`、`docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C1.md`–`C6.md` 六份、`docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md`；以审核席实际 diff 为准。
- builder 自报与 /tmp 日志待独立读回（不是审计席结论）：三文件测试 37/37（11+14+12），typecheck/docs:check exit0；独占 `npm run check` exit0 / 2355 pass / duration_ms 284536.782417（`/tmp/pf-full-check2.out`）；此前的全量失败 `ENOSPC` exit1（`/tmp/pf-full-check.out`）。**lead 明确告知没有另跑全量**；不得将 builder 日志写成 lead 复核或审核席重跑。
- 收口边界：本包只审离线 harness 的已冻结实现与离线自测；不认证真实 D2 多题执行、真实模型/网络/DSH 用户会话/宿主/provider/凭据、官方账单、B4 的多题结果或完整 E1/E3/E4。

## 2. 必读与读取方式

1. 先读 `skills/project-flow-auditor/SKILL.md` 与 `AGENTS.md`，遵守只读角色、无栈、三选一结论与 14 节回执要求。
2. 读 task JSON 原文（唯一机器判据）、任务书与被审回执/C1–C6；`required_reading` 全表见 §5，逐项读取并注明水位。
3. 允许只读 `.worktrees/pf-token-02-eval-harness-01` 的 final；不改它、不 checkout/reset/stash，不让测试改它 tracked 文件。所有命令原样取退出码。
4. 读 build logs 只作日志核对，不改 `/tmp`；不得把 builder 的 /tmp 自跑或 lead 未另跑的说明算作审核席独立运行。

## 3. 写入边界、交付与只读约束

- 审核席只写 `docs/engineering/tasks/交付-PF-STAGE-AUD-08.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-08/**`；其它（含 task/book、被审 source/tests/receipt、main/worktree、docs/kit、配置、账本）只读。
- 审核席自己的回执按 `delivery={requireCommit:false,checkReturn:true,base:HEAD}`：写完后在当前交付状态 `HEAD` 为 base 跑 check-return 并记 exit；**不要用被审链 S7 代替本审计交付 base**。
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

- **C1** 固定水位、提交图与字节绑定。只用只读 git/Node 命令独立复核：S7=79bcb30133536a299a9332dde4ab7dfa184533b2 对象存在且 tree=24b2bcf50e9c98a3f2b0dce342c9752bf910f718；git log --reverse --format='%H %P %s' S7..D 应为唯一链 S7→I=80ab33f2c4f7c142d31e639448b520e5bc2b2d9e（tree=a54c3f17b9cf7c37779d77d40aea6e3a91f5be16）→D=4c6d504866764b36537acf0c4f97fc634383cec5（tree=5b4edc8cc879a7b4f9debbcb2a86c8008581545f），父链逐项一致，S7 是祖先，I/D 对象存在且为 commit；核对 final worktree（起草时 /Applications/My_everything/dsh/project-flow/.worktrees/pf-token-02-eval-harness-01，branch pf-token-02-eval-harness-01）HEAD=D、git status --porcelain -uall 为空，main 在 S7 且 clean，D 尚未并入 main；不得把“branch contains D”说成已 merge。写出 final 回执 verified_against 实值：80ab33f2c4f7c142d31e639448b520e5bc2b2d9e（I），核可达且不得把 D 或 final 当该字段。明确区分 H：被审 task JSON 的 repo.head=b2a25d567ec485b719eb5f4426d7b8f4795c12d2、repo.tree=a83656aba98232b438eb17b6d41430a1e27f6c7d，均不是 S7，不得拿 H 代替 S7 做 diff/check-return。对 PF-TOKEN-02-EVAL-HARNESS-01.task.json 和任务书在 S7 与 final/D 字节分别求 SHA-256 并确认相同；task=6e8bfc72240ac56874252e677d96b1c719c490a06765b7bbfffa19f6f1c3b646（24028 B），book=07f82124728056e4c38e94d3632b5afad57e494a224b16b4fae64b06d94b2539（13966 B）；须自行读回重算。用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 e1bad45bc2d4c64cba547c96097c5484d0d3174e5fae2ae3825ff7149de4bd7c，须自算），确认 seat=Astra、output_ref=astra-01/PF-TOKEN-02-EVAL-HARNESS-01/v1、无 waiver。对 final 的 13 路径（至少 task/book、回执、C1–C6 证据、6 个新增源码/测试）用 git show D:<path> 与 worktree 读回记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-08/chain-integrity.md。
- **C2** 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 git -c core.quotePath=false diff --name-status --no-renames 79bcb30133536a299a9332dde4ab7dfa184533b2..HEAD、--stat 与 git diff --check 79bcb30133536a299a9332dde4ab7dfa184533b2：实际应 13 路径且均为 A——src/core/eval-harness.ts、src/tools/eval-matrix.ts、src/tools/eval-meter-proxy.ts、tests/eval-harness.test.ts、tests/eval-matrix.test.ts、tests/eval-meter-proxy.test.ts、docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/C1.md–C6.md 六份、docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md；起草时 --stat 为 13 files changed, 5368 insertions(+)，须自行读回。该包 task JSON 的 allowed_paths（8 条，含 docs evidence glob 与回执）覆盖全部 13 路径；逐路径对照 forbidden 与 doc_impact，不得未声明/少报/多报或禁止改动；无异常模式/二进制/符号链接/重命名且无新依赖，未改 package*.json、配置或脚本。特别核未改 task/book（与 S7 字节相同）、已验收 budget-gate/run-evidence/run-continue/exec-contract/role-view/dispatch 等既有代码/测试与 src/cli.ts、src/commands/run.ts、预登记、四道 eval task/判分器、其它任务/证据/回执/账本、skills、docs/kit；也未生成 D2 lock/frozen/8 clone/真实账本。核对 doc_impact 的 note 与实际 diff/回执一致。执行 git diff --check 79bcb30133536a299a9332dde4ab7dfa184533b2 与 node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --json，记录退出码、errors/warnings；读回 worktree clean。审核席自己的写集仅 docs/engineering/tasks/交付-PF-STAGE-AUD-08.md 与 docs/engineering/evidence/PF-STAGE-AUD-08/**；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-08/scope-and-boundaries.md。
- **C3** 被审回执形式与 check-return。在 final worktree cwd 独立执行 node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md --base=79bcb30133536a299a9332dde4ab7dfa184533b2 --json，保留原始退出码与完整 JSON 摘要。如实记录 exit（lead 告知 exit 0、errors 0、warnings 0，须实际重跑，不能照抄），任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 实值应为 status=DONE、owner=builder-eval-harness-01、last_verified=2026-12-23、verified_against=80ab33f2c4f7c142d31e639448b520e5bc2b2d9e（I）；## 未验证 为“无”；十节 output_schema（一句话结果/变更文件/逐条判据结论/验证证据/未验证/自决记录/需要人工复核/需要决定/经验系统交付检查/本次发现）加 ## 派单预算 齐全且无自相矛盾。核对 C1–C6 逐条结论、## 变更文件（按 CR-12 排除回执自身的边界应核对 12 条：6 源码/测试 + 6 证据）、doc_impact 与实际 diff；不得把 builder 的 DONE 写成审计已通过，也不得照抄任何旧包状态。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链 S7 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-08/check-return.md。
- **C4** 被审包 6 条 C1–C6 逐条抽验与定向测试。对 PF-TOKEN-02-EVAL-HARNESS-01.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line 或 evidence section）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须在 final worktree cwd 实际运行 node --test tests/eval-harness.test.ts tests/eval-meter-proxy.test.ts tests/eval-matrix.test.ts（申报 tests 11+14+12=37、pass 37、fail 0、cancelled 0、skipped 0、todo 0；builder duration 115790.972333 仅记录，实际重跑时长另记）、npm run typecheck、npm run docs:check；不能只抄回执。抽验至少覆盖：C1 仅新增 allowed 内普通文件、两个独立 CLI 的 help/usage 与 JSON 无堆栈 exit2、显式 config 无默认 caps/rate/provider、只 loopback 上游、缺项/冲突副作用前拒绝、无新依赖；C2 用已验收 PF-BUDGET-GATE-01 对新 ledger 在转发前成功 reserve（拒绝/不足不得转发）、响应后同 request id 立即 settle 一次、完整 SSE usage 四读数与完成标记才按显式冻结率计算、缺 usage/非2xx/超时/截断/断连按最坏 perRequestCap 不当 0、不重试/不双扣/不泄凭证、raw 写入一次不可覆盖；C3 prepare 的 8 固定 clean clone/8 runtime/8 实际 prompt（flow dispatch、exec-contract、role-view 原字节）及 bytes/SHA、run 前全量重验任一漂移拒绝且无 begin/ledger/spawn、逐臂隔离 HOME/DSH_HOME/TMPDIR/session、prompt stdin 原字节不增删、答案/grader/预期 diff 不入 clone/prompt/env、可假 executor 离线、不跑真实 DSH；C4 每臂 run-evidence begin→executor→seal→独立 verify、七 raw 角色/capture、usage unknown 与 0 区分及聚合字段/本地估计非官方账单、单臂已结算 40,000,000u 或 32 请求只该臂 budget_truncated、单请求预占 >80,000,000u 同样只该臂、全局总帽/认证/供应商额度/证据不完整才全局停、全失败也落结果且不 retry/不换模型/不改 caps；C5 37 项覆盖假上游成功/缺 usage/非2xx/超时/截断、总帽/per-request/单臂额/请求数拒绝不转发、重复 id 不双扣、不自动 retry；假 executor 覆盖 8 项 prepare/prompt hash/漂移无 begin or spawn/stdin 原字节/HOME 隔离/begin-seal-verify 顺序/seal 或 verify failure/单臂 vs 全局停/metrics unknown 与输出；不得真实网络/模型/凭据/旧账参与；C6 范围、task validate、十节回执+证据、check-return exit0、本地提交 I/D、不 push/不 gate/不 merge，且不把离线 harness 说成 D2 已执行/真实模型已验证。核已验收 budget-gate/run-evidence/exec-contract/role-view/dispatch 等与旧测试未改。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-08/criterion-evidence.md。
- **C5** 全量检查复核、未验证与单包三选一裁决。只读核对 final 回执 交付-PF-TOKEN-02-EVAL-HARNESS-01.md 与其 C5 证据：回执自报独占 npm run check exit 0、tests 2355/pass 2355/fail 0/cancelled 0/skipped 0/todo 0、duration_ms 284536.782417；定向三文件 37/37（duration_ms 115790.972333），typecheck/docs:check exit 0。final frontmatter 实读为 status: DONE、owner: builder-eval-harness-01、verified_against=80ab33f2c4f7c142d31e639448b520e5bc2b2d9e（I），## 未验证 写“无”；不得把 DONE 当审席已通过。核对 D 的 13 路径不含日志：builder 的定向日志是 /tmp/pf-targeted-tests.out（起草时 4318 B、SHA-256 7b16a82b2655aadcacc9559349341f5a1ee932cacd7c4eca68a859e687d14d7d，含 tests 37/pass 37/fail 0/EXIT=0）；全量失败日志是 /tmp/pf-full-check.out（324293 B、SHA 53b76d1a7fcd249e19ca5841645c8b3bc8941664e369fccb8bb31adcb692c5f7，含 tests 2355/pass 2328/fail 27、52 处 ENOSPC、duration 275116.634083、FULL_EXIT=1）；全量成功日志是 /tmp/pf-full-check2.out（292886 B、SHA 7b628145255223858c95babf33a25f909218758d6509f22d0f0e44c8fb08bb2f，含 tests 2355/pass 2355/fail 0/duration 284536.782417、FULL_EXIT=0）。须独立 ls/stat/wc/sha256/grep/tail 读回并记录绑定与限制：这些 /tmp 文件是外部日志，不在 D 的 diff；检查日志是否含 cwd/commit/完整命令/显式 exit；若缺绑定就保留未绑定限制，不猜补。builder 的 C5/回执自报前一次全量被父工具 120s 窗口中断，随后 ENOSPC 那次为本次会话自建 /var/folders/.../T/pf-matrix-probe-* 等探针测试目录占满临时卷（约 5.2G）；只清本次自建目录、源码/测试零改动且无残留进程后独占重跑取得 exit0；须核对日志证据能支持到何程度、是否有残留 tmp/进程、是否改过基线/弱化断言，不能仅凭自报接受因果。lead 明确告知没有另跑全量；不得写成 lead 已复核或虚构 lead 日志。审核席不要求重跑 npm run check；若自愿只可独占（OP-008）并原样记成功/失败/中断/权限，不并发。本审计只审 PF-TOKEN-02-EVAL-HARNESS-01 单包（离线实现+假上游/假 executor 自测）：## Review conclusion 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致，不得 ACCEPTED_WITH_UNVERIFIED。写清它不认证真实 D2 多题执行、真实模型/网络/DSH 宿主/provider/session/凭据、官方账单或完整 E1/B4/E3/E4。核对 C5 证据先红→后绿与其边界，未验证按实际缺项写；evidence 路径与 findings 逐条可定位。写清 output_schema 14 节齐全。证据 docs/engineering/evidence/PF-STAGE-AUD-08/full-check-and-verdict.md。

## 5. 必须读取的来源（`required_reading`）

1. `skills/project-flow-auditor/SKILL.md` — auditor 只读职责、三选一结论与回执必需节
2. `AGENTS.md` — 仓库角色、路径、交付、经验、硬规则
3. `docs/engineering/plans/PF-FIXED-LAYOUT.md` — E1 固定布局与评估 harness 的边界背景
4. `docs/engineering/plans/next-phase-20261222/PLAN.md` — 当前阶段计划与评估 harness 的位置
5. `docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-2026-12-23.md` — D2 预算/批准范围背景（本包不执行 D2）
6. `docs/engineering/tasks/PF-STAGE-AUD-07.task.json` — 上一独立审计任务包格式参照
7. `docs/engineering/tasks/任务书-PF-STAGE-AUD-07.md` — 上一独立审计任务书格式参照
8. `docs/engineering/tasks/交付-PF-STAGE-AUD-07.md` — 上一审计回执格式参照
9. `docs/engineering/evidence/PF-STAGE-AUD-07/**` — 上一审计证据结构参照
10. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md` — D2 预登记；本包只读背景，不审 D2 执行
11. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/MANIFEST.json` — D2 四题/固定输入的只读上下文（不被本 harness builder 改写）
12. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs` — D2 隐藏 grader 的只读上下文（不进 harness clone/prompt）
13. `docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json` — D2 任务包的只读上下文（不是本审计对象）
14. `docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md` — D2 任务书只读上下文（不是本审计对象）
15. `docs/engineering/tasks/PF-TOKEN-02-EVAL-HARNESS-01.task.json` — 被审任务包（唯一机器判据，S7 原文）
16. `docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-HARNESS-01.md` — 被审任务书（S7 原文）
17. `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-HARNESS-01.md` — 被审 final 回执（status=DONE，verified_against=I；## 未验证=无）
18. `docs/engineering/evidence/PF-TOKEN-02-EVAL-HARNESS-01/**` — 被审六条 C1–C6 证据（final D）
19. `src/core/eval-harness.ts` — 被审：离线 eval harness 核心（配置/算术/usage/原始记录）
20. `src/tools/eval-meter-proxy.ts` — 被审：loopback 上游计量代理 CLI
21. `src/tools/eval-matrix.ts` — 被审：隔离矩阵 prepare/run CLI
22. `tests/eval-harness.test.ts` — 被审：core 离线测试（申报 11 个）
23. `tests/eval-meter-proxy.test.ts` — 被审：假上游计量代理测试（申报 14 个）
24. `tests/eval-matrix.test.ts` — 被审：假 executor 矩阵测试（申报 12 个）
25. `src/core/budget-gate.ts` — 已验收依赖：reserve/settle/replay 语义（只读）
26. `src/tools/budget-gate.ts` — 已验收依赖 CLI（只读）
27. `src/core/run-evidence.ts` — 已验收依赖：begin/seal/verify 与分类（只读）
28. `src/tools/run-evidence.ts` — 已验收依赖 CLI（只读）
29. `src/commands/run-evidence.ts` — 已验收依赖命令入口（只读）
30. `src/core/exec-contract.ts` — 已验收依赖：prompt/runtime 合同（只读）
31. `src/tools/exec-contract.ts` — 已验收依赖 CLI（只读）
32. `src/core/role-view.ts` — 已验收依赖：ROLE_VIEW 生成（只读）
33. `src/tools/role-view.ts` — 已验收依赖 CLI（只读）
34. `src/commands/dispatch.ts` — 已验收依赖：FULL_DISPATCH 生成（只读）
35. `src/core/run-continue.ts` — 已验收依赖/相邻模块：run-continue 判定（只读）
36. `src/core/authoring-source-evidence.ts` — canonicalAuthoringTaskBookDigest 的现行定义
37. `src/core/task-package.ts` — 任务包/authoring 解析校验只读依据
38. `src/commands/check-return.ts` — check-return 只读依据
39. `/tmp/pf-targeted-tests.out` — builder 定向测试日志（37/37，外部 /tmp；须独立读回）
40. `/tmp/pf-full-check.out` — builder 前一次全量 ENOSPC exit 1 日志（外部 /tmp；须独立读回）
41. `/tmp/pf-full-check2.out` — builder 成功全量 2355/2355 日志（外部 /tmp；须独立读回）

## 6. 停止点与硬红线

- 不修改被审任何内容；不 commit/push/gate、不 checkout/reset/stash；只读审计发现缺陷记 Findings，不修。
- 退出码不接管道（例如用临时输出/变量后 echo exit；不能 `| head` 吞 exit）。stdout/stderr 失败分别记。
- 不虚构、不把未找到/不可读写成已排除/已通过；不编造命令结果、哈希、测试数或 OID。
- 全量不是必做；如自愿重跑只可独占（OP-008），并原样记成功/失败/中断/权限原因。不得并发。
- 前一次 ENOSPC 失败和清理自建临时目录的因果须谨慎核实；不得抹去失败记录或把自报当独立证明。
- 若对象缺失、水位冲突或超出只读权限，停并记 BLOCKED/报告 lead；不要用未验证结果推进结论。

## 7. 经验、文档影响与交付

- 经验 note：2026-12-23 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=auditor --tag=<审计|独立|证据|哈希|交付|复核|门禁|测试|回执|校验|状态|观察|续写|快照|基线|提交|失败|退出码|范围|字节|离线|代理|harness>`，各 tag 单独 --limit=5 --json，exit 0。operator.state=ok（10 条），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。命中：独立→L-001；证据/交付/回执/校验→OP-006；门禁/状态/失败→OP-008；测试→OP-003,OP-008,OP-009,L-001；续写/范围→OP-007；快照→OP-009；退出码→OP-002,OP-010；离线→OP-010；代理→OP-004；审计/哈希/复核/观察/基线/字节/harness 无命中。注入 OP-006、OP-008、OP-010；其余 rejected；added=[]，未改账本/kit/GEN。
-
 
注
入
 
O
P
-
0
0
6
（
o
p
e
r
a
t
o
r
;
 
t
a
g
 
证
据
/
交
付
/
回
执
/
校
验
）
：
C
2
/
C
3
 
要
把
被
审
 
t
a
s
k
 
的
 
d
o
c
_
i
m
p
a
c
t
、
1
3
 
路
径
实
际
 
d
i
f
f
 
与
回
执
“
变
更
文
件
”
逐
路
径
核
对
，
不
能
只
看
声
明
存
在
。


-
 
注
入
 
O
P
-
0
0
8
（
o
p
e
r
a
t
o
r
;
 
t
a
g
 
门
禁
/
状
态
/
失
败
）
：
C
5
 
要
区
分
 
b
u
i
l
d
e
r
 
全
量
成
功
、
前
一
次
 
E
N
O
S
P
C
 
失
败
与
 
l
e
a
d
 
未
另
跑
；
如
自
愿
重
跑
全
量
必
须
独
占
并
如
实
记
录
超
时
/
中
断
。


-
 
注
入
 
O
P
-
0
1
0
（
o
p
e
r
a
t
o
r
;
 
t
a
g
 
失
败
/
退
出
码
/
离
线
）
：
C
4
 
要
核
对
 
c
o
n
f
i
g
/
I
O
/
漂
移
等
输
入
错
误
 
e
x
i
t
2
 
与
运
行
期
 
r
e
s
e
r
v
e
/
s
e
t
t
l
e
/
证
据
失
败
的
边
界
，
避
免
把
不
同
错
误
混
同
。
- doc_impact：只新增本审计回执与 evidence，不改产品/设计文档、既有任务包/书/回执/证据/经验。
- 回执：`docs/engineering/tasks/交付-PF-STAGE-AUD-08.md`，14 节齐全；逐条 C1–C5 给命令、退出码、关键输出与 evidence 路径。
- delivery：requireCommit=false、checkReturn=true、base=HEAD；不 push、不 gate。
- estimate：150 分钟 primary + 60 分钟 extension，confidence=medium，calls=null、tokens=null；仅为估算，不是授权。

## 8. 自检命令（只用于作者草案校验，不是审计执行）

- `node src/cli.ts task validate --task=.scratch/next-phase-20261222/astra/audit-08/PF-STAGE-AUD-08.task.json --json`
- `node src/cli.ts brief --task=.scratch/next-phase-20261222/astra/audit-08/PF-STAGE-AUD-08.task.json --out=/tmp/audit08-brief-check.md --force`
- 审核席实际验收仍按 task JSON；以上作者只读自检不是审计取证。
