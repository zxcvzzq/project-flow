---
title: "PF-STAGE-AUD-05 · PF-RUN-BUDGET-01 E1-B 第一片独立交付审计"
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
verified_against: 773b8f618f1f3efdde016c98a2396b8ce0a3d0e1
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-05/v1
  content_sha256: 264c529ea3995e091ffe7b9694e39d139e5bd8534288c54765da095234f48539
---

# PF-STAGE-AUD-05 · PF-RUN-BUDGET-01（E1-B 第一片）独立交付审计

**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本次审计执行、复核或 gate。本包只审计 E1-B 第一片的 `PF-RUN-BUDGET-01` 一个包，不重做或修改它，也不代表完整 E1-B 或 E1 已收口。

> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review_level=L3。
> 审计对象是本地 branch `pf-run-budget-01` 上已冻结的交付链（S4→I→D），不是作者观察、builder 自报或 lead 的口头结论。

## 1. 冻结水位与审计对象

| 项目 | 固定值 |
|---|---|
| 仓库（repo.path） | `/Applications/My_everything/dsh/project-flow` |
| 公共基线 S4（repo.head） | `773b8f618f1f3efdde016c98a2396b8ce0a3d0e1` |
| S4 tree（repo.tree） | `e85769d72a40323ca92bce13e22a65028f1d31d0` |
| 基线 branch | `main`（起草时 HEAD=S4；lead 落位本审计包后 main 可前移，S4 仍是唯一固定比较锚点） |
| 被审 branch / worktree | `pf-run-budget-01` / `.worktrees/pf-run-budget-01` |
| 实现提交 I | `1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc` |
| final D | `d5895a4607facd818103dab4c772ad8ebe0a226b` |
| final tree | `80be1a127d5316a08a380b28eedf18dc2ca4a78c` |
| 被审最终回执状态 | `DONE_WITH_UNVERIFIED`、owner=`builder-run-budget-01`、(verified_against=I) |
| 本审计包 delivery | `requireCommit=false`、`checkReturn=true`、`base=HEAD` |
| 本审计回执 | `docs/engineering/tasks/交付-PF-STAGE-AUD-05.md` |
| 本审计写集 | `docs/engineering/tasks/交付-PF-STAGE-AUD-05.md`、`docs/engineering/evidence/PF-STAGE-AUD-05/**` |

### 1.1 唯一提交链与待核声明

- 唯一链（旧→新，必须由 `git log --reverse --format='%H %P %s' S4..FINAL` 独立确认）：`773b8f618f1f3efdde016c98a2396b8ce0a3d0e1`（S4，task/book setup）→ `1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc`（I，实现与新增测试）→ `d5895a4607facd818103dab4c772ad8ebe0a226b`（D，C1–C6 evidence、九份日志与回执）。S4 是祖先，I/D 对象存在且为 commit，worktree clean。
- final 回执 frontmatter `verified_against` 的实值为 `1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc`（I），不是 final D。审核席必须核可达性及含义，不得用 final 覆盖该字段。
- 该包 task JSON 内的 `repo.head`/`repo.tree` 是作者观察 H：`377e1c74ca7f99a0f44a535042c89bd9d2daee20` / `42d0536f3dfbe9b09e480be2e5c6d93230d53f38`。**H 不是 S4**；作者的 H 不能用于 `git diff`/`check-return --base`，也不能把 H 当 setup。
- `PF-RUN-BUDGET-01.task.json` 与 `任务书-PF-RUN-BUDGET-01.md` 在 S4 与 D 的字节必须相同；当前 `canonicalAuthoringTaskBookDigest(taskRaw,bookRaw)` 复算必须与 task `authoring.content_sha256` 及任务书 frontmatter 唯一声明相等（起草时读得 `4a32e1672cce45fe2b3afdd19711825d38a418ed437af707af97e16dcb059644`，以独立复算为准）；seat=Astra、output_ref=`astra-01/PF-RUN-BUDGET-01/v1`、无 waiver。
- final D 以 `status=DONE_WITH_UNVERIFIED` 自报，只代表 builder 交付时未把审席应证的验证冒称完成，不是已通过。实际 `git diff S4..D` 应 21 路径：5 个源码/测试（2 修改 + 3 新增）、16 个文档新增（6 份逐条证据、9 份日志与 1 份回执），以审核席实际 diff 为准。
- builder 在 C5 自报独占 `npm run check` exit 0、2246/2246 pass，且 final D 已提交 `docs/engineering/evidence/PF-RUN-BUDGET-01/full-check.log`；该日志仍须按 C5 独立读回并区分日志自报与审核席实跑。
- 以上都是**待核输入**，不是审计结论。当前任何观察不符写 Findings；不得静默改定值。

## 2. 必读与读取方式

`PF-STAGE-AUD-05.task.json` 的 `required_reading` 列全；至少读：
- `skills/project-flow-auditor/SKILL.md`、`AGENTS.md`、`docs/engineering/plans/PF-FIXED-LAYOUT.md` 与 lead 的 `dispatch-PF-RUN-BUDGET-01.md`（派工背景，不凌驾 task JSON）。
- 此前 `PF-STAGE-AUD-04`（以及 AUD-03）的任务包/任务书/回执/证据的只读结构参照。
- S4 中被审 task JSON/任务书（唯一机器判据）、final D 的交付回执与 C1–C6 evidence 目录和九份日志；final 的源码/测试（`git show D:<path>` 或 worktree 只读）。
- `src/core/run-budget.ts`、`src/commands/run-budget.ts`、修改的 `src/commands/run.ts` 与 `src/cli.ts`、新增 `tests/run-budget.test.ts`、未改而允许的 `tests/run.test.ts`；既有 `src/core/budget-gate.ts`、`src/core/run-usage.ts`、`src/commands/managed-job.ts` 的只读对照。
- `src/core/authoring-source-evidence.ts`、`src/core/task-package.ts`、`src/commands/check-return.ts` 的当前合同，用于摘要、路径/写集和回执核验。
- `docs/engineering/evidence/PF-RUN-BUDGET-01/full-check.log` 与 `targeted-tests.log`（D 中）；作者判据里给出的数字/hash 都是待核，不直接照抄。
- 可只读读 `.worktrees/pf-run-budget-01` 的 final；不要修改它、不要 checkout/reset/stash，不要让测试改动它的 tracked 文件。命令退出码须原样取得。

## 3. 写入边界、交付与只读约束

**唯一允许的写入**：`docs/engineering/tasks/交付-PF-STAGE-AUD-05.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-05/**`。至少写 C1–C5 的五份证据：`chain-integrity.md`、`scope-and-boundaries.md`、`check-return.md`、`criterion-evidence.md`、`full-check-and-verdict.md`（同目录可附机器可读附录）。
当前 `validateTaskPackageRoleContract` 对 auditor 只允许自己 receipt 与 evidence 目录；**本审计 task JSON/任务书不在 allowed_paths**，放入 allowed 会得到 `CROSS_ROLE_WRITE_PATH`/`ROLE_READ_ONLY_PATH`。task/book 是只读输入。
**不得**改 main、任何 worktree、被审 PF-RUN-BUDGET-01 的 task/book/源码/测试/回执/证据、旧任务/账本/配置；不得 `git checkout/reset/stash/commit/push`、`flow gate`、`flow run`、`flow auto run`；不调用真实模型/网络、不新增依赖。
`doc_impact` 仅 note：本审计只新增回执和证据，不改产品/设计文档；不得写 `docs/engineering/experience/GEN-*.md` 或账本。
审核席自己的回执按 `delivery={requireCommit:false,checkReturn:true,base:HEAD}`：写完后在当前交付状态的 `HEAD` 为 base 运行 check-return，并保留 exit；**不要用被审链 S4 代替本审计的交付 base**。若失败如实报告，不移除被审材料、不放宽判据。

### 3.1 审核回执必需结构

frontmatter 至少含 `title`、`doc_type: delivery_receipt`、`status: AUDITED`、`owner`（实际审核席标识）、`last_verified`、`verified_against`（实际核对完整对象 OID）。正文必须含下列 14 个二级标题（task JSON `output_schema.sections` 同序，一个不少；无内容写 `无`/`无新增`）：

```text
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
```

- 本审计只审一个包 `PF-RUN-BUDGET-01`（E1-B 第一片）：`## Review conclusion` 首行只能是 `ACCEPTED ——`、`CHANGES_REQUESTED ——`、`BLOCKED ——` 之一，并说明该单包理由；不写 `ACCEPTED_WITH_UNVERIFIED` 等合同外词。单包结论不外推为完整 E1-B 或 E1 收口；不得声称已认证 `--managed`、run-evidence、run-continue、真实模型/计费对账/宿主或完整 E1。
- `## 逐条判据结论`：C1–C5 每行给 met/not met/unverified、事实摘要和 evidence 路径，必须与 Findings/未验证一致。
- `## Findings`：P0/P1/P2 逐条给 ID、location（file:line 或命令）、fact、impact、recommendation；无则 `无`。`## 未验证`：逐项写未独立核复的事实、原因、谁补做；`## 自决记录`/`## 需要人工复核`/`## 需要决定` 无则写 `无`。
- `## 派单预算` 如实写实际用时/预算口径，不造 token/费用。`## 经验系统交付检查` 报表内 OP-006、OP-008、OP-010 的 adopted/not adopted 及 new，无新增写 `无新增`。
- `## 独立性记录`：写审核席与 builder/lead 的会话/角色分离（可证者写证据、不能证者列未验证交人工复核）、未参与被审实现/回执的声明、开始/结束 `git status --porcelain -uall` 和实际写入只在 allowed_paths 的输出。

## 4. 判据 C1–C5（原文，与 task JSON 一致）

- **C1** 固定水位、提交图与字节绑定。只用只读 git/Node 命令独立复核：S4=773b8f618f1f3efdde016c98a2396b8ce0a3d0e1 对象存在且 tree=e85769d72a40323ca92bce13e22a65028f1d31d0；branch pf-run-budget-01 的 final D=d5895a4607facd818103dab4c772ad8ebe0a226b，tree=80be1a127d5316a08a380b28eedf18dc2ca4a78c；`git log --reverse --format='%H %P %s' S4..FINAL` 应为唯一链 S4→I=1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc→D=d5895a46…，与固定表逐项一致，S4 是祖先，I/D 对象存在且为 commit，worktree `git status --porcelain -uall` 为空。写出 final 回执 `verified_against` 的实值：1cafb42e79af8210cf0664ee8bfcf8fdfb084bfc（I），核可达且不得把 D 或 final 当该字段。明确区分作者观察 H：该包 task JSON 的 repo.head=377e1c74ca7f99a0f44a535042c89bd9d2daee20、repo.tree=42d0536f3dfbe9b09e480be2e5c6d93230d53f38，均不是 S4，不得拿 H 代替 S4 做 diff/check-return。对 PF-RUN-BUDGET-01.task.json 和任务书在 S4 与 final 的字节分别求 SHA-256 并确认相同；用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 4a32e1672cce45fe2b3afdd19711825d38a418ed437af707af97e16dcb059644，须自行复算），确认 seat=Astra、output_ref=astra-01/PF-RUN-BUDGET-01/v1、无 waiver。对每个 final 用 `git show FINAL:<path>` 与 worktree 读回（至少 task/book、回执、C1–C6 证据、新增测试）记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-05/chain-integrity.md。

- **C2** 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 `git -c core.quotePath=false diff --name-status --no-renames S4..HEAD`、`--stat` 与 `git diff --check S4`：实际应 21 路径，恰为修改 `src/cli.ts`、`src/commands/run.ts`，新增 `src/core/run-budget.ts`、`src/commands/run-budget.ts`、`tests/run-budget.test.ts`，以及 16 个文档新增（`docs/engineering/evidence/PF-RUN-BUDGET-01/` 下 C1–C6.md、check-return.log、docs-check.log、full-check.log、help.log、red-before-green.log、scope-check.log、targeted-tests.log、task-validate.log、typecheck.log 与 `docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md`）；`tests/run.test.ts` 虽在 allowed_paths 但未改。逐路径对照该包 task JSON 的 allowed_paths/forbidden_paths 与 doc_impact，不得有未声明/禁止改动，无异常模式/二进制/重命名且无新依赖。特别核 21 路径都在该包 allowed_paths 内、没有改 task/book（S4 字节）、旧 `src/core/budget-gate.ts`、`src/commands/managed-job.ts`、其它入口/核心/任务/证据/配置；核对 doc_impact 的 note 与实际 diff/回执一致。执行 `git diff --check S4` 与 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --json`，记录退出码、errors/warnings；读回 worktree clean。审核席自己的写集仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-05.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-05/**`；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-05/scope-and-boundaries.md。

- **C3** 被审回执形式与 check-return。在 final worktree cwd 独立执行 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-BUDGET-01.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md --base=773b8f618f1f3efdde016c98a2396b8ce0a3d0e1 --json`，保留原始退出码与完整 JSON 摘要。如实记录 exit（lead 起草时复核为 exit 0、errors 0、warnings 0，须实际重跑，不能照抄），任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 六项（title、doc_type=delivery_receipt、status=DONE_WITH_UNVERIFIED、owner=builder-run-budget-01、last_verified=2026-12-23、verified_against=1cafb42e…），`## 变更文件`（按 CR-12 排除回执自身的边界核对 20 条与走查）、doc_impact、逐条 C1–C6 结论、`## 未验证`、`## 自决记录`、`## 需要人工复核`、`## 需要决定`、`## 本次发现`、`## 经验系统交付检查` 是否齐全且无自相矛盾；核对 verified_against 与 C1 一致；不得把 builder 的 DONE_WITH_UNVERIFIED 写成已被审计通过。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链的 S4 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-05/check-return.md。

- **C4** 被审包 6 条 C1–C6 逐条抽验与两档定向测试。对 PF-RUN-BUDGET-01.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须实际在 final worktree cwd 运行 `node --test tests/run-budget.test.ts`（申报 24/24）与 `node --test tests/run-budget.test.ts tests/run.test.ts`（申报 80/80），以及 `npm run typecheck`、`npm run docs:check`；逐一记 exit、tests/pass/fail/skipped/todo，不能只跑一个或只抄回执。抽验至少覆盖：只在真实前台 `flow run` 接线（`--managed` 混用 exit 2；无预算选项 legacy JSON 无 `budget`；显式成对 flag、无默认 cap、不自动 init/recharge/reset）；每次非 dry-run attempt 在 queue/start 与 spawn 之前 reserve，requestId 按 runId+attempt 唯一，拒绝不写 attempt 账本、不 spawn、不 fallback；每个成功预留必须且只 settle 一次（同 ledger/requestId）；仅 unit=tokens 且 `RunUsage.tokens.total` 为已知非负安全整数才按实际，否则按 per-request 最坏，timeout/spawn error 为 incomplete；预留后本地异常仍结清，账本损坏/锁/写失败 fail closed，不二次扣；输入/账本预检失败为 RunInputError exit 2，运行期预算拒绝/结算失败/超支为 RunResult.budget（ok=false、CLI exit 1、稳定 `budget.error.code` 与每 attempt 摘要）且停止后续候选；测试以临时目录/账本与假本地 executor 运行、无真实模型/网络。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-05/criterion-evidence.md。

- **C5** 全量日志复核、未验证与单包三选一裁决。只读核对 builder 回执 `交付-PF-RUN-BUDGET-01.md` 与其 C5 证据：回执自报 `npm run check` 独占 exit 0、tests 2246/pass 2246/fail 0/cancelled 0/skipped 0/todo 0、duration_ms 276660.735666；最终回执 frontmatter 为 status=DONE_WITH_UNVERIFIED、verified_against=I，并披露首次工具层 120s 中断后确认无残留再独占重跑。`docs/engineering/evidence/PF-RUN-BUDGET-01/full-check.log` 已随 D 提交（不是外部 /tmp）：须独立 ls/wc/sha256 与 tail 读回，起草时 280960 B、SHA-256=682d9538cdb6857bca3583de93c0659194cc135266afc6c5d5918649db09caa8、summary 与自报一致；检查其是否含命令、环境、退出码、commit/时间绑定及 I→D 仅 16 个文档（C1–C6、九份 log、回执）的 diff；日志无绑定/无显式 exit 则保留该限制，不得靠猜测补全。lead 未另跑全量，审核席也不要求重跑 `npm run check`（如自愿只能独占，OP-008，并如实记成功/失败/权限原因）。无论读回日志多完整，都只能写 builder 已提交日志/自报，不得写成审核席独立重跑或已独立验证 exit（除非实跑）。本审计只审 PF-RUN-BUDGET-01 单包（E1-B 第一片）：`## Review conclusion` 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 met/not met/unverified 必须与 Findings/未验证一致，不得 ACCEPTED_WITH_UNVERIFIED。写清 E1-B 仅审前台 run 显式本地预算接线这一片；不认证完整 E1-B、--managed、run-evidence、run-continue、真实模型/计费对账/宿主或完整 E1，不把单包结论外推。`## 独立性记录` 记实际只读写入范围、前后 git status、可证/不能证的席位独立性；output_schema 14 节齐全。证据 docs/engineering/evidence/PF-STAGE-AUD-05/full-check-and-verdict.md。

## 5. 必须读取的来源（`required_reading`）

- `skills/project-flow-auditor/SKILL.md` — auditor 只读职责、三选一结论与回执必需节
- `AGENTS.md` — 仓库角色、路径、交付、经验、硬规则
- `docs/engineering/plans/PF-FIXED-LAYOUT.md` — E1 固定布局与 E1-B 第一片的边界背景
- `.scratch/next-phase-20261222/lead/dispatch-PF-RUN-BUDGET-01.md` — lead 对被审包的派工/范围背景（只读，不凌驾 task JSON）
- `docs/engineering/tasks/PF-STAGE-AUD-04.task.json` — 此前独立审计任务格式
- `docs/engineering/tasks/任务书-PF-STAGE-AUD-04.md` — 此前独立审计任务书格式
- `docs/engineering/tasks/交付-PF-STAGE-AUD-04.md` — 此前独立审计回执格式
- `docs/engineering/evidence/PF-STAGE-AUD-04/**` — 此前独立审计证据结构
- `docs/engineering/tasks/PF-STAGE-AUD-03.task.json` — 前一轮独立审计任务格式参照
- `docs/engineering/tasks/任务书-PF-STAGE-AUD-03.md` — 前一轮独立审计任务书格式参照
- `docs/engineering/tasks/交付-PF-STAGE-AUD-03.md` — 前一轮独立审计回执格式参照
- `docs/engineering/evidence/PF-STAGE-AUD-03/**` — 前一轮独立审计证据参照
- `docs/engineering/tasks/PF-RUN-BUDGET-01.task.json` — 被审任务包（唯一机器判据，S4 原文）
- `docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md` — 被审任务书（S4 原文）
- `docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md` — 被审 final 回执（status=DONE_WITH_UNVERIFIED，verified_against=I）
- `docs/engineering/evidence/PF-RUN-BUDGET-01/**` — 被审六条 C1–C6 证据、退出/测试/full-check 等附件（final worktree）
- `src/core/run-budget.ts` — 新增纯 helper：requestId 与 usage 映射（final worktree/D）
- `src/commands/run-budget.ts` — 新增预算接线 helper：resolve/reserve/settle（final worktree/D）
- `src/commands/run.ts` — 被改：前台 run attempt 循环 reserve/settle 与异常收尾（final worktree/D）
- `src/cli.ts` — 被改：两个显式预算选项、--managed 混用拒绝与 help（final worktree/D）
- `tests/run-budget.test.ts` — 被审新增 24 项离线测试（final worktree/D）
- `tests/run.test.ts` — 已允许但未改的既有前台 run 回归测试（仅作对照）
- `src/core/budget-gate.ts` — 既有已验收预算闸的 reserve/settle/replay 合同（只读前置）
- `src/core/run-usage.ts` — captureRunUsage 的 RunUsage/tokens.total 形状（只读对照）
- `src/core/authoring-source-evidence.ts` — canonicalAuthoringTaskBookDigest 与 planning-only 区别
- `src/core/task-package.ts` — task 解析与 allowed/forbidden/doc_impact 语义
- `src/commands/check-return.ts` — check-return 合同（审计席和被审包使用）
- `src/commands/managed-job.ts` — 明确未改的 managed 入口边界（只读对照）
- `docs/engineering/evidence/PF-RUN-BUDGET-01/full-check.log` — builder 随 D 提交的全量自检原始日志（需核 SHA/数值/绑定限制）
- `docs/engineering/evidence/PF-RUN-BUDGET-01/targeted-tests.log` — 定向测试原始输出（需自行实跑对照）

## 6. 停止点与硬红线

- 发现基线/S4/对象/任务书/哈希不符、缺包、权限不足或无法复算 → 停下记 BLOCKED、Findings 或未验证并报 lead，不自行补证据、不改判据。
- 不得修改被审 task/book/源码/测试/证据、main 或 worktree；不得 checkout/reset/stash/commit/push/gate；只能写本审计回执和 evidence。
- 不得把 builder 已提交的 `full-check.log` 读回写成审核席独立重跑 `npm run check`，也不得把日志 summary 写成独立取得的退出码（除非自己实跑并留存）；lead 未另跑全量。若自行尝试全量只可独占运行并原样记录结果/权限错误（OP-008）。
- 不把本审计的 E1-B 第一片单包结论扩大成完整 E1-B 或 E1 收口；`--managed`、run-evidence、run-continue、真实模型、网络、计费对账、宿主与 E1 信任根全不在本包，不得声称已验。
- 不得伪造、涂改、漏掉失败；不把未找到/不可读/无绑定写成已排除；不在代码里修缺陷。

## 7. 经验、文档影响与交付

2026-12-23 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=auditor --tag=<审计|独立|证据|哈希|交付|复核|门禁|测试|回执|校验|预算|账本|储备|结算|范围|基线|提交|风险|失败|并发|超时|退出码> --limit=5 --json`（各 tag 单独运行，exit 0）。命中：独立→L-001；证据/交付→OP-006；门禁→OP-008；测试→OP-003、OP-008、OP-009、L-001；回执→OP-006、L-002；校验→OP-002、OP-006、OP-009；预算/账本/结算→OP-010；范围→OP-007；提交→L-001；失败→OP-005、OP-008、OP-010、L-002；并发/超时→OP-008；退出码→OP-002；审计/哈希/复核/储备/基线/风险无命中。operator.state=ok（10 条），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。注入 OP-006、OP-008、OP-010；其余 rejected；added=[]，未改账本/kit/GEN。

- 注入 OP-006（operator; tag 证据/交付）：C2/C3 要把被审 task 的 doc_impact、21 路径实际 diff 与回执 `## 变更文件` 逐路径核对，不能只看声明存在。
- 注入 OP-008（operator; tag 门禁/并发/超时）：C5 要区分 builder 已提交 full-check.log 的自报/读回与审核席独立复跑；如自愿重跑全量必须独占，并如实记录超时/中断。
- 注入 OP-010（operator; tag 预算/账本/结算）：C4 需核对 CLI 输入/账本预检 exit 2 与运行期预算拒绝/结算失败/超支 exit 1、稳定 gate code 的边界，避免把预算拒绝误当参数错误。

- OP-002：新增非阻断 warning 的 stderr 消费者属于实现侧；本审计只读。
- OP-003：不安装 git hook；linked worktree hook 路径不属本审计动作。
- OP-005：文档检查器实现经验不属于本次只读交付审计的写作/核验动作。
- OP-007：dev-server 监听/profiles 目录的 HMR 配置不在本审计范围。
- OP-009：临时锁/封存顺序属既有实现；本审计只读核验预算闸语义，不改封存流程。
- L-001：共享纯函数做法属于实现侧；本审计只读复核，不写实现。
- L-002：接受 unknown 的共享纯函数属实现侧；本审计只读复核，不写实现。

- `added: []`；不改 operator/project 账本、docs/kit 或历史证据。
- doc_impact：只新增本审计任务的回执与证据文件，不改产品/设计文档、既有任务包、任务书、回执、证据或经验账本。
- 回执：`docs/engineering/tasks/交付-PF-STAGE-AUD-05.md`，十四个必需二级标题全，顺序见 §3.1；逐条 C1–C5 给命令、退出码、关键输出、证据路径；未验证写清。
- delivery：requireCommit=false，checkReturn=true，base=HEAD（审核席回执 check-return 用当前交付 base，不是 S4）；不 push、不 gate。
- estimate：60 分钟 primary + 20 分钟 extension，confidence=medium；calls=null、tokens=null。只是起草估算，不是新增调用/预算/花费授权。

## 8. 自检命令（只用于作者草案校验，不是审计执行）

- `node src/cli.ts task validate --task=.scratch/next-phase-20261222/astra/audit-05/PF-STAGE-AUD-05.task.json --json`
- `node src/cli.ts brief --task=.scratch/next-phase-20261222/astra/audit-05/PF-STAGE-AUD-05.task.json --out=/tmp/audit05-brief-check.md --force`
- 审核席实际验收仍按 task JSON；以上作者只读自检不是审计取证。
