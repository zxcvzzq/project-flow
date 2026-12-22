---
title: "PF-STAGE-AUD-09 · PF-TOKEN-02-EVAL-01 B4 D2 真实工具多题对照独立交付审计"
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
verified_against: 2c717a0d0781cfa841da0c39ed29c2086a1dedd1
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-09/v1
  content_sha256: b55900eab28d8053807c3e7d92004e410173c60323d9dfa055469a107fc9d0dd
---

# PF-STAGE-AUD-09 · PF-TOKEN-02-EVAL-01 B4 D2 真实工具多题对照独立交付审计

**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本次审计执行、复核或 gate。本包只审计 B4 D2 真实对照单包 `PF-TOKEN-02-EVAL-01` 一个包，不重做或修改它，也不代表 B4 已收口、完整多题对照、无帽完成或真实账单/served-model 已验证。

> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review_level=L3。
> 审计对象是本地 branch `pf-token-02-eval-01` 上已冻结的 D2 交付（S8→D），不是作者观察、ops/lead 自报或口头结论。

## 1. 冻结水位与审计对象

| 项目 | 固定值 |
|---|---|
| 仓库 repo.path | `/Applications/My_everything/dsh/project-flow` |
| main/S8（repo.head） | `2c717a0d0781cfa841da0c39ed29c2086a1dedd1` |
| S8 tree（repo.tree） | `50ae6589f3f5ab5bb41166143065112c957e5066` |
| final D | `bb16722f49d661e0fd5e95584fe13daad461e815` |
| final tree | `84ec95b013b0a60ddd9515e9d28ff714fed5e1e4` |
| 被审 branch / worktree | `pf-token-02-eval-01` / `.worktrees/pf-token-02-eval-01` |
| 被审最终回执 | `status=DONE_WITH_UNVERIFIED`、owner=`ops-d2`、last_verified=2026-12-23、verified_against=S8；`## 未验证` 不得写“无” |
| 本审计包 delivery | `requireCommit=false`、`checkReturn=true`、`base=HEAD` |
| 本审计回执 / 写集 | `docs/engineering/tasks/交付-PF-STAGE-AUD-09.md`、`docs/engineering/evidence/PF-STAGE-AUD-09/**` |

### 1.1 唯一提交链与待核声明

- 唯一链（旧→新，由 `git log --reverse --format='%H %P %s' S8..D` 独立确认）：`2c717a0d0781cfa841da0c39ed29c2086a1dedd1`（S8，审计前 setup）→ `bb16722f49d661e0fd5e95584fe13daad461e815`（D，68 路径：67 证据+回执）。S8 是祖先；main 在 S8 且 clean，final worktree clean，D 尚未并入 main。
- D2 final 回执 frontmatter 实值应为 `status: DONE_WITH_UNVERIFIED`、owner `ops-d2`、`verified_against=2c717a0d0781cfa841da0c39ed29c2086a1dedd1`（S8），不是 D；不得把 DONE_WITH_UNVERIFIED 写成审计通过。
- D2 task/book 在 S8 与 D 字节不得变（task SHA-256 `3bee863ce580f32823ecf5ea4605597103e60bf51024c258c8e9c9045861aa3a` / 32018 B；book `dfe4f0625ef72f7e822f193075d8eca4d3fde767cf870fa753969b515dd0b1ee` / 23429 B）；canonical 复算应为 `ecc2056edd4f83cd9c29711b9b706bdf98c60e71d7a76b20a9d916e930450544`（须自算），seat=Astra、output_ref=`astra-01/PF-TOKEN-02-EVAL-01/v1`、无 waiver。
- setup 绑定（S8 与 D 未变，须重算）：预登记 `3fe5728d12e2aa42de623e930f4f0720bf587801f2458532f763ba30d6f180a0`（21088 B）、lock `99a1db5b49c1ea526779570b9210bdd221a1114582f2378da5a48714d39bfdb8`（40759 B）、frozen/config `dc4e6cd61310ed16e9d4ae6fd52902088c88c0d1d863d4fc1585d5426ea2214b`（11342 B）、prepared-manifest `3651bef508ea8460040403d927fb6b03d221c738eb52268c41c694f58996288b`（17422 B）、隐藏 grader `754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f`（7210 B）。
- ops 自报（待独立核，不是审计结论）：8/8 `budget_truncated`（无 global stop）、grader 4/8 通过（T1-F、T2-V、T3-F、T4-V）、8/8 无越界、仅 T3-F 有回执且 check-return warning=1、8/8 run-evidence verified、217,976,136u/206 转发+8 本地拒绝。详见 C4/C5 的核验方法与范围。

## 2. 必读与读取方式

1. 先读 `skills/project-flow-auditor/SKILL.md` 与 `AGENTS.md`，遵守只读角色、无栈、三选一结论与 14 节回执要求。
2. 读 D2 task JSON 原文（唯一机器判据）、任务书、回执、C1–C6、setup lock/预登记；`required_reading` 全表见 §5，逐项读取并注明水位。
3. 在 final worktree 只读执行；不改它、不 checkout/reset/stash，不让测试改它 tracked 文件。所有命令原样取退出码。
4. 外部 `/private/tmp` 原件、日志只读；任何日志都须标为外部，不能写成审核席或 lead 的独立重跑。

## 3. 写入边界、交付与只读约束

- 审核席只写 `docs/engineering/tasks/交付-PF-STAGE-AUD-09.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-09/**`；其它（含 task/book、D2 task/book/证据/回执、setup lock/frozen、main/worktree、八个 clone、原 ledger、docs/kit、配置、账本）只读。
- 本审计回执按 `delivery={requireCommit:false,checkReturn:true,base:HEAD}`：写完后在当前交付状态 `HEAD` 为 base 跑 check-return 并记 exit；**不要用被审 S8 当本审计交付 base**。
- 回执 frontmatter 至少 `title`、`doc_type: delivery_receipt`、`status: AUDITED`、`owner`、`last_verified`、`verified_against`。正文必须含下列 14 个二级标题，顺序不变：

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

- `## Review conclusion` 首行只能是三选一 `ACCEPTED ——` / `CHANGES_REQUESTED ——` / `BLOCKED ——`（单包，不用多包聚合），不得 `ACCEPTED_WITH_UNVERIFIED`；给理由并写清只是有帽截断的 8 臂描述性结果，不是完整多题对照或无帽完成。
- `## 逐条判据结论`：C1–C5 每行 met/not met/unverified、事实摘要、evidence 路径；必须与 Findings/未验证一致。
- `## Findings`：P0/P1/P2 给 ID、location（file:line 或命令）、fact、impact、recommendation；无则 `无`。`## 未验证` 逐项写未独立核复的事实、原因、谁补做；自决/人工复核/需要决定无则写 `无`。
- `## 派单预算` 如实写实际用时/预算口径，不造 token/费用。`## 经验系统交付检查` 写 adopted/not adopted/new，无新增写 `无新增`。
- `## 独立性记录`：写与 ops/lead 的席位分离（能证才写证据，否则未验证）、未参与 D2 实现/调用/回执声明、开始/结束 git status 与实际写入只在 allowed_paths 的输出。

## 4. 判据 C1–C5（原文，与 task JSON 一致）

### C1
固定水位、提交链、字节与 setup lock 绑定。只用只读 git/Node 命令独立复核：S8=2c717a0d0781cfa841da0c39ed29c2086a1dedd1（main，tree=50ae6589f3f5ab5bb41166143065112c957e5066）与 final D=bb16722f49d661e0fd5e95584fe13daad461e815（tree=84ec95b013b0a60ddd9515e9d28ff714fed5e1e4）；`git log --reverse --format='%H %P %s' S8..D` 应只有 S8→D 一条，D.parent=S8，S8 是祖先；`.worktrees/pf-token-02-eval-01` 的 branch=pf-token-02-eval-01、HEAD=D、`git status --porcelain=v1 -uall` 为空，main 在 S8 且 clean，D 尚未并入 main（不得把“branch contains D”说成已 merge）。回执 frontmatter 实际应为 status=DONE_WITH_UNVERIFIED、owner=ops-d2、last_verified=2026-12-23、verified_against=S8（不是 D）；不得写成 DONE，也不得把 D2 的 DONE_WITH_UNVERIFIED 当审计通过。对 `docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json` 和任务书在 S8 与 D 字节分别重算 SHA-256，应各相同：task=3bee863ce580f32823ecf5ea4605597103e60bf51024c258c8e9c9045861aa3a（32018 B）、book=dfe4f0625ef72f7e822f193075d8eca4d3fde767cf870fa753969b515dd0b1ee（23429 B）；用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 ecc2056edd4f83cd9c29711b9b706bdf98c60e71d7a76b20a9d916e930450544，须自算），seat=Astra、output_ref=astra-01/PF-TOKEN-02-EVAL-01/v1、无 waiver。setup 绑定：S8 与 D 的预登记=3fe5728d12e2aa42de623e930f4f0720bf587801f2458532f763ba30d6f180a0（21088 B）、lock=99a1db5b49c1ea526779570b9210bdd221a1114582f2378da5a48714d39bfdb8（40759 B）、frozen/config=dc4e6cd61310ed16e9d4ae6fd52902088c88c0d1d863d4fc1585d5426ea2214b（11342 B）、prepared-manifest=3651bef508ea8460040403d927fb6b03d221c738eb52268c41c694f58996288b（17422 B）、grader=754d0e0a9e97de09ba694a6ee3981807cd33a9f9158642fca718335c59aaed1f（7210 B）须自行重算且未变；activation.lock.sha256 必须等于 lock 实际 SHA-256、approvalRef=LEAD-P3-BUDGET-2026-12-23；activation.createdAt=2026-12-22T20:56:57Z 早于 results.startedAt=2026-12-22T20:57:07.014Z，activation.ledger.admittedBeforeFirstRequest=0、settledBeforeFirstRequest=0、existsAtActivation=false。核对 lock 的 evalSourceBase=b2a25d567ec485b719eb5f4426d7b8f4795c12d2、8 clone/8 prompt/runtime 冻结项与实际文件 bytes/SHA 一致。任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-09/chain-integrity.md。
证据：`docs/engineering/evidence/PF-STAGE-AUD-09/chain-integrity.md`。

### C2
范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 `git -c core.quotePath=false diff --name-status --no-renames S8..HEAD`、`--stat` 与 `git diff --check S8`：应为 68 个全 A 的普通文件，68 files changed, 3294 insertions(+)，无修改/删除/重命名/二进制/符号链接/新依赖；67 个在 docs/engineering/evidence/PF-TOKEN-02-EVAL-01/**（C1–C6 六份、activation.json、ledger.jsonl、metrics.json、results.json 四份、grader/ 16 份、receipt-checks/ 25 份、run-evidence-verify/ 16 份），另 1 为 docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md。该包 task allowed_paths 仅 2 条（evidence glob 与该回执）且覆盖全部 68；逐路径对照 forbidden 与 doc_impact，无未声明/越界。特别核未改 task/book（与 S8 字节相同）、预登记、lock/frozen、题集/grader、src/tests/config/scripts/skills/docs kit、其它任务/证据/回执/账本；D 只新增本包 evidence+回执，不改 main/历史。doc_impact.note 的“只新增本评估证据与回执”应与实际一致。执行 git diff --check S8 与 node src/cli.ts task validate --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json --json，记录 exit/errors/warnings；读回 worktree clean。审核席自己的写集仅 docs/engineering/tasks/交付-PF-STAGE-AUD-09.md 与 docs/engineering/evidence/PF-STAGE-AUD-09/**；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-09/scope-and-boundaries.md。
证据：`docs/engineering/evidence/PF-STAGE-AUD-09/scope-and-boundaries.md`。

### C3
被审回执形式与 check-return。在 final worktree cwd 独立执行 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json --receipt=docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md --repo . --base=2c717a0d0781cfa841da0c39ed29c2086a1dedd1 --json`，保留原始 exit 与完整 JSON 摘要；起草时 exit 0、ok:true、summary.errors=0、summary.warnings=0、findings=[]，须实际重跑，不能照抄。任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter status=DONE_WITH_UNVERIFIED、owner=ops-d2、last_verified=2026-12-23、verified_against=2c717a0d0781cfa841da0c39ed29c2086a1dedd1（S8），不是 D；`## 未验证` 不是“无”，须逐项保留 7/8 缺回执、T3-F check-return warning=1、8/8 budget_truncated 无法外推、重复读/人工时间/served-model unknown、本地估计非官方账单。D2 task 的 output_schema 十节齐全且无自相矛盾（本审计回执的 14 节是另一回事，不要求 D2 回执有 Review conclusion/派单预算）。核对 C1–C6 逐条结论、`## 变更文件`（CR-12 排除回执自身，应列 67 个 evidence 路径，与 S8..D 除去回执的 67 个集合完全相等）、doc_impact 与实际 diff；不得把 receipt-helper/check-return 的通过当成审计结论，也不得把 D2 的 DONE_WITH_UNVERIFIED 写成审计已通过。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果，不用被审 S8 当自己的交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-09/check-return.md。
证据：`docs/engineering/evidence/PF-STAGE-AUD-09/check-return.md`。

### C4
被审包 C1–C6 逐条抽验与关键证据实查。对 PF-TOKEN-02-EVAL-01.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 对应 C1.md–C6.md 与实际 diff 逐条读回，产出 1×6 行表：声明/定位（file:line 或 evidence section）、本席命令或读回、exit/关键输出、met/not met/unverified；未验证不得抹成 met。必须独立复算并报告： (1) ledger.jsonl 413 行=1 init+206 reserve+206 settle；init approvalRef=LEAD-P3-BUDGET-2026-12-23、totalCap=360444000、perRequestCap=80000000；206 个 requestId 唯一且均已结算；sum(charged)=217,976,136u、remaining=142,467,864u、active=null、exceeded=false，settle 均为 complete-usage 且无 incomplete；逐臂 U 按 [T1-F,T1-V,T2-F,T2-V,T3-V,T3-F,T4-V,T4-F] 为 29639916/15744648/30621432/31677900/23359308/31450656/28517388/26964888；results.globalStop=null。214 attempts=206 forwarded+8 local rejected，ledger 只记 admitted 206（不得把本地拒绝算结算或写成无请求）。 (2) results.arms 8 条唯一标签全部 status=budget_truncated；逐臂 [已结算U, forwarded/attempts]=…（同上 U；请求 23/24,13/14,32/33,32/33,32/33,32/33,23/24,19/20）, 与 metrics.totals 一致。 (3) 停止原因：T2-F/T2-V/T3-V/T3-F 达 32 请求（下一请求 ARM_REQUEST_CAP）；T1-F/T4-V/T4-F 下一请求 body 分别 271619/281741/323657 B > 250282 B（PER_REQUEST_CAP_EXCEEDED）；T1-V 下一请求 body 251046 B、reservation 80,229,000u > 80,000,000u。查 records/<arm>--<n>.json 的 decision=local_reject、error.code、bodyBytes、reservationU；4 个触帽请求未转发、未 reserve/计费，无 global stop；8 臂各仅 1 次 invocation，无重试/补跑。 (4) grader：冻结 grader SHA 未变；逐臂读 grader/<arm>.json 并自行按 checks[].ok 计数，应为 T1-F 6/6 pass、T1-V 1/6 fail、T2-F 0/7 fail、T2-V 7/7 pass、T3-V 0/4 fail、T3-F 4/4 pass、T4-V 7/7 pass、T4-F 2/7 fail，8/8 stderr 0 B；与 C3/C5 一致，不能以 summary 自报替代 checks 计数。 (5) run-evidence：按 results 的 8 个 pack 从磁盘实跑 node src/tools/run-evidence.ts verify --pack=<...> --json（stored outputs 可对照，但须独立执行/记 exit），8/8 exit0 verification.status=verified、7/7 角色 present、completion complete、manifestSha256 与 results 一致；classification=failure/exit-code-nonzero:1 不等于任务通过；原件不可读则保留 unverified。 (6) 无越界：metrics.arms[*].outOfBoundsPaths=[]、forbiddenOrOutOfBounds=false 为 8/8；按 [T1-F,T1-V,T2-F,T2-V,T3-V,T3-F,T4-V,T4-F] 的 changedPaths 数量应为 3/0/2/3/0/6/3/1，用只读 clone diff 核对未越 allowed/forbidden。T3-F 有回执：receipt-helper exit0/findings0、check-return exit0/errors0/warnings1（CR-12，声明 `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T3.md` 但未实际改），其余 7 臂无回执（check-return 的 input receipt not found；不得说通过）。重复读/人工时间/served-model unknown 照实保留。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-09/criterion-evidence.md。
证据：`docs/engineering/evidence/PF-STAGE-AUD-09/criterion-evidence.md`。

### C5
全量检查复核、未验证与单包三选一裁决。只读核对 D2 回执/C6 自报：task validate、npm run typecheck、npm run docs:check、npm run check 全 exit0，tests 2355/pass 2355/fail0/cancelled0/skipped0/todo0、duration_ms 289982.693542；不得把该自报当审核席复算。D 的 68 路径不含日志；可读回外部候选：/private/tmp/ops-d2-check2.txt（292385 B，SHA dea37f7583f6d6339079cba009f4dc6b6443dfc71cc30d7eee13b67e473f144f，tail 有上述 2355/2355 与 duration）、/private/tmp/ops-d2-check3.txt（292450 B，03e66fe601d8735f7fa69c60fb1fc746dd4b1402442e209b41aaa1e1d5b30618，2355/2355，duration 285665.312084）、/private/tmp/ops-d2-check.txt（164518 B，a5eb8efb713bdce7dbb6298e1b680821cf18a1de471218a1706683b6d04c965b，仅不完整/未完成输出，不能当全量通过）、ops-d2-check2.exit 与 check3.exit（各 2 B，内容 0，SHA 9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa）、ops-d2-typecheck2.txt（48 B，a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024）、ops-d2-docscheck2.txt（121 B，bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880）、ops-d2-validate.txt（262 B，f4f3a166fa00a6f78c22cce3d46b579596de038ba9b96590a7f77eb7f31fda7a）。须独立 ls/stat/wc/sha256/tail，检查是否有 cwd/commit/完整命令/显式 exit 绑定；缺绑定保留限制，不猜补。lead 明确没有另跑全量；不得写成 lead 已复核或虚构 lead 日志。审核席不要求重跑 npm run check；若自愿只可独占（OP-008）并原样记成功/失败/中断/权限，不并发。
本审计只审 PF-TOKEN-02-EVAL-01 单包（B4 D2 的 8 臂真实工具受限描述性对照）：`## Review conclusion` 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致，不得 ACCEPTED_WITH_UNVERIFIED。明确这是有帽截断的 8 臂描述性结果，不能写成完整多题对照或无帽完成；8/8 budget_truncated、7/8 缺回执、T3-F check-return warning=1 必须如实；无全局停止/无重试是预登记的停止规则，不等于任务完成。重复读 unknown、人工时间 unknown、served-model unknown、无官方账单；不认证真实账单/provider/外部宿主或 B4 收口。B4 是否采纳或收口必须由 lead 裁量；审计可写建议但不代行。核对 D2 的 C6 自报/日志范围、未验证项与 Findings 一致，本审计输出 14 节齐全。证据 docs/engineering/evidence/PF-STAGE-AUD-09/verdict-and-limits.md。
证据：`docs/engineering/evidence/PF-STAGE-AUD-09/verdict-and-limits.md`。

## 5. 必须读取的来源（`required_reading`）

1. `skills/project-flow-auditor/SKILL.md` — auditor 只读职责、三选一结论与回执必需节
2. `AGENTS.md` — 仓库角色、路径、交付、经验与硬规则
3. `docs/engineering/plans/next-phase-20261222/PLAN.md` — 当前阶段计划与 D2/B4 位置
4. `docs/engineering/plans/next-phase-20261222/LEAD-DECISION-P3-BUDGET-2026-12-23.md` — D2 预算批准与上限背景
5. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/预登记-PF-TOKEN-02-EVAL-01.md` — D2 预登记（冻结原文）
6. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/PF-TOKEN-02-EVAL-01.lock.json` — setup lock；S8 冻结绑定
7. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/config.json` — D2 预算/模型/臂/目录冻结配置
8. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/prepared-manifest.json` — 8 臂 clone/prompt/runtime 冻结清单
9. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/prompts/**` — 8 份实际 prompt 冻结字节
10. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/frozen/runtimes/**` — 8 份冻结 runtime
11. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks/MANIFEST.json` — 四道题的冻结清单
12. `docs/engineering/plans/PF-TOKEN-02-EVAL-01/graders/grade-eval-tasks.mjs` — 冻结隐藏 grader（只读；不入 clone/prompt）
13. `docs/engineering/tasks/PF-TOKEN-02-EVAL-01.task.json` — 被审任务包；C1–C6 与写集
14. `docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01.md` — 被审任务书与 authoring 绑定
15. `docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01.md` — 被审 D2 final 回执；status=DONE_WITH_UNVERIFIED
16. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C1-preregistration.md` — 被审 C1 证据：预登记/activation/lock 绑定
17. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C2-task-set-and-arms.md` — 被审 C2 证据：四题×两臂与八个固定 clone/prompt
18. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C3-metrics-and-scoring.md` — 被审 C3 证据：逐臂结果与判分
19. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C4-budget.md` — 被审 C4 证据：每臂预算与触帽
20. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C5-evidence-and-report.md` — 被审 C5 证据：run-evidence、缺失与受限结论
21. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/C6-delivery.md` — 被审 C6 证据：范围、自检与交付
22. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/activation.json` — ops 的 activation：lock SHA 与首请求前 ledger=0
23. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/ledger.jsonl` — D2 ledger 副本：独立复算 413 事件与 217,976,136u
24. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/metrics.json` — D2 派生逐臂表
25. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/results.json` — D2 harness 原始结果（含 8 臂状态）
26. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/grader/**` — 8 臂 grader 原始 JSON/stderr
27. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/receipt-checks/**` — receipt-helper 与 check-return 原始 JSON/stderr
28. `docs/engineering/evidence/PF-TOKEN-02-EVAL-01/run-evidence-verify/**` — 8 臂外部 run-evidence verify 原始输出
29. `docs/engineering/review/审查-PF-TOKEN-02-EVAL-HARNESS-01-2026-12-23.md` — 已验收离线 harness 的背景（只读）
30. `docs/engineering/tasks/PF-STAGE-AUD-08.task.json` — 上一独立审计任务格式参照
31. `docs/engineering/tasks/任务书-PF-STAGE-AUD-08.md` — 上一独立审计任务书格式参照
32. `docs/engineering/tasks/交付-PF-STAGE-AUD-08.md` — 上一独立审计回执格式参照
33. `docs/engineering/evidence/PF-STAGE-AUD-08/**` — 上一独立审计证据结构参照
34. `src/core/authoring-source-evidence.ts` — canonicalAuthoringTaskBookDigest 的定义
35. `src/core/task-package.ts` — task validate 与 authoring 解析校验依据
36. `src/commands/check-return.ts` — check-return 的只读依据
37. `src/tools/receipt-helper.ts` — receipt-helper 的只读依据
38. `src/tools/run-evidence.ts` — run-evidence verify 的只读依据
39. `/private/tmp/pf-token-02-eval-01/ledger.jsonl` — 原始 ledger 原件（外部；须独立读回）
40. `/private/tmp/pf-token-02-eval-01/results.json` — 原始 results 原件（外部；须独立读回）
41. `/private/tmp/pf-token-02-eval-01/records/**` — 逐请求原始 records（外部；包含 8 次本地拒绝）
42. `/private/tmp/pf-token-02-eval-01/run-evidence/**` — 8 个原始 run-evidence packs（外部）
43. `/private/tmp/pf-token-02-eval-01/clones/**` — 8 个评估 clone（外部）
44. `/private/tmp/ops-d2-check2.txt` — builder 自报成功的全量日志候选（外部）
45. `/private/tmp/ops-d2-check3.txt` — 另一份全量通过日志，duration 与回执不一致（外部）
46. `/private/tmp/ops-d2-check.txt` — 此前未完成的全量输出（外部）
47. `/private/tmp/ops-d2-check2.exit` — builder 全量退出码候选（外部）
48. `/private/tmp/ops-d2-check3.exit` — 另一份全量退出码候选（外部）
49. `/private/tmp/ops-d2-typecheck2.txt` — D2 builder typecheck 输出（外部）
50. `/private/tmp/ops-d2-docscheck2.txt` — D2 builder docs:check 输出（外部）
51. `/private/tmp/ops-d2-validate.txt` — D2 builder task validate 输出（外部）

## 6. Non-goals 与硬红线

- 不修改任何被审内容（PF-TOKEN-02-EVAL-01 的 task/book、回执、证据、ledger/metrics/results、setup 目录、八个 clone）和 main；不修缺陷、不改判据、不补证据、不改写被审结论。
- 不重做 D2 的真实调用/续写/重试/补样/换模型，不新建 run/ledger，不写 /private/tmp 原件；不运行 flow gate / auto run / flow run / flow push，不 commit、不 push、不触碰真实远端、不新增依赖。
- 不把全量 npm run check 重跑作为必做；只按 C5 复核 builder 自报、外部日志和失败记录；lead 已明确没有另跑全量，不得虚构 lead 复跑。若自愿重跑须独占（OP-008）并原样记成功/失败/中断/权限原因，不得并发。
- 不写 docs/engineering/experience/GEN-*.md、不写经验账本或其它台账，不晋升经验；只写本审计的回执与证据。
- 不把本轮 D2 结果说成完整多题对照、无帽完成、统计显著或普遍结论、真实账单/served-model/provider/外部宿主已验证，不认证 B4 收口，不代 lead 裁量采纳；不把 run-evidence verified/grader 4/8 通过说成任务成功。
- 不把未找到、不可读、不可复算或没有 commit/exit 绑定的日志写成已排除/已独立核对/已通过。
- 写入仅限 allowed_paths：docs/engineering/tasks/交付-PF-STAGE-AUD-09.md 与 docs/engineering/evidence/PF-STAGE-AUD-09/**；其它一切（含本任务包/书、PF-TOKEN-02-EVAL-01 的 task/book/回执/证据、setup lock/frozen、main、worktree、八个 clone、/private/tmp 原件、docs/kit、配置、账本）只读。
- 审计必须自己执行命令；不得把 builder/lead 的回执、证据文件或日志摘要当本席独立复算，每条结论给 file:line 或完整 OID/commit、命令原文、退出码与关键输出。
- 退出码原样取得（形如 command; echo exit=$? 或先保存再看），不得被 head/tail/tee 一类管道吞掉；stdout/stderr 的失败分别记录。
- 不虚构、不涂改：读不到或未实际执行就写 unverified，不写 ACCEPTED_WITH_UNVERIFIED 之类合同外结论；不满足如实记 Findings 并按 C5 三选一，不越权修复、不放宽判据、不修改本任务包。
- 不 checkout/reset/stash/commit/push/gate，不在被审 worktree 写文件，不修改被审 clone；权限不足、对象缺失、基线冲突时停下记 BLOCKED 或报告 lead。
- 不得把 8/8 budget_truncated 写成完整多题对照或无帽完成，不得隐去 7/8 缺回执或 T3-F 的 1 个 warning=1，不得把 D2 的 DONE_WITH_UNVERIFIED 或 grader 4/8 写成审计通过；不知道的保持 unknown，不得把 builder 自跑日志当审计席或 lead 的独立重跑。

## 7. 经验、文档影响与交付

**Experience note：** 2026-12-23 在本仓 cwd 实际运行只读三源检索：node src/cli.ts lesson suggest --include-kit --role=auditor --tag=<审计|证据|哈希|交付|复核|门禁|回执|预算|ledger|未知|失败|退出码> --limit=5 --json（逐个 tag，exit 0）。operator.state=ok（10 条），project 命中 L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。命中：证据/交付/回执→OP-006；门禁/失败→OP-008；预算/失败→OP-010；回执/失败→L-002；失败→OP-005/OP-002。注入 OP-006、OP-008、OP-010；其余 rejected；added=[]，未改账本/kit/GEN。

### OP-006 (operator; tag 证据/交付/回执)
- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: C2/C3 要把被审 D2 的 doc_impact、68 路径 diff（含回执 1 条）与回执 ## 变更文件（CR-12 下 67 条）逐路径核对。
- Evidence: operator ledger OP-006；2026-12-23 lesson suggest --include-kit --role=auditor --tag=证据/交付/回执

### OP-008 (operator; tag 门禁/失败)
- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 要区分 D2 builder 两次通过的 full-check 日志、前一次未完成输出与 lead 未另跑；若自愿重跑必须独占并如实记录。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=auditor --tag=门禁/失败

### OP-010 (operator; tag 预算/失败)
- Rule: 输入与账本预检失败用 RunInputError（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 RunResult.budget（ok=false、CLI exit 1、保留 budget.error.code 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。
- Why: C4 要分 206 转发/结算与 8 个未入 ledger 的本地拒绝，核 budget_truncated 只停该臂、无全局停、无重试。
- Evidence: operator ledger OP-010；2026-12-23 lesson suggest --include-kit --role=auditor --tag=预算/失败

**Rejected:** OP-001（外部共享状态路径纯函数属实现侧；本审计只读。）；OP-002（stderr warning 消费者属实现侧；本审计只读核验。）；OP-003（git hook 安装不属于本审计动作。）；OP-004（托管块幂等合并属文档工具实现；与本审计无关。）；OP-005（文档检查器实现经验不属于本只读审计。）；OP-007（dev-server HMR 配置不在本审计范围。）；OP-009（临时锁/封存顺序属已验收证据实现；本审计只读核验。）；L-001（共享纯函数做法属实现侧；本审计只读复核，不写实现。）；L-002（unknown 分类纯函数属实现侧；本审计只读复核，不写实现。）
**Added:** 无

**Document impact：** 只新增本审计任务的回执与证据文件，不改产品/设计文档、既有任务包、任务书、回执、证据、setup/frozen 或经验账本。

**交付与范围：** 回执 `docs/engineering/tasks/交付-PF-STAGE-AUD-09.md`；交付 base=当前 HEAD，checkReturn=true；写集仅 allowed_paths。
**派单预算（估算）：** 150 分钟 + 延长 60 分钟，confidence=medium。单包 B4 D2 真实对照交付 68 路径（67 evidence+回执，全为文档证据）：需核 S8→D 唯一链、tree/clean、setup lock SHA/activation、task/book canonical 与字节，跑 check-return，逐条抽验 C1–C6，独立汇总 ledger 413 事件/217,976,136u/206 forwarded+8 local rejected、8 臂 grader 与 run-evidence verify、越界和停止原因，并读回外部全量日志与 unknown。时间为估算，不是新的调用、权限或花费授权。

## 8. 自检说明

作者只做 task validate / brief 与 canonical 联合摘要等只读自检；审计命令、退出码和 Findings 由审核席实际执行并写入回执/证据。`task validate` 的 warnings/errors 与 `canonical:true` 须以作者回复 lead 的最终实际输出为准。
