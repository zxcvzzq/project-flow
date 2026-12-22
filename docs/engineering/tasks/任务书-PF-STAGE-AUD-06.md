---
title: "PF-STAGE-AUD-06 · PF-RUN-EVIDENCE-02 E1-B2 前台 run-evidence 接线独立交付审计"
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
verified_against: d4c47c09549aaedc3bf3c3c353fc703d82b90b0d
authoring:
  seat: Astra
  output_ref: astra-01/PF-STAGE-AUD-06/v1
  content_sha256: f968edf00729e0d56e4df6c50c74c975f3435f819f8ba8b73186a03d5bd34c39
---

# PF-STAGE-AUD-06 · PF-RUN-EVIDENCE-02（E1-B2）独立交付审计

**待 lead 审签；未签发、未派工。** 本任务是 Astra 的作者草案，不是批准记录、签发、执行结论、预算或调用授权。lead 审阅范围、写集、判据、依赖和固定水位后另行 setup、签发并派工；作者不参加本次审计执行、复核或 gate。本包只审计 E1-B2 首个前台 run-evidence 接线单包 `PF-RUN-EVIDENCE-02` 一个包，不重做或修改它，也不代表完整 E1-B 或 E1 已收口。

> 角色：auditor，read_only=true；owner=independent-auditor；reviewer=lead；risk/review_level=L3。
> 审计对象是本地 branch `pf-run-evidence-02` 上已冻结的交付链（S5→I→D），不是作者观察、builder 自报或 lead 的口头结论。

## 1. 冻结水位与审计对象

| 项目 | 固定值 |
|---|---|
| 仓库（repo.path） | `/Applications/My_everything/dsh/project-flow` |
| 公共基线 S5（repo.head） | `d4c47c09549aaedc3bf3c3c353fc703d82b90b0d` |
| S5 tree（repo.tree） | `55c2adb1fb8523fc26cacd7d344593215888e334` |
| 基线 branch | `main`（起草时 HEAD=S5；lead 落位本审计包后 main 可前移，S5 仍是唯一固定比较锚点） |
| 被审 branch / worktree | `pf-run-evidence-02` / `.worktrees/pf-run-evidence-02` |
| 实现提交 I | `e00901b20ffca12a405a503f8099af4d4fe53719`（tree `498bddf18a1bf7e0d41a26f33710d82bc4822a3e`） |
| final D | `3b92d9ad2d5077a183834806b152b2da7243950b` |
| final tree | `bd6bc4877b37a17f88f95c5935cae04ae630959a` |
| 被审最终回执 | `status=DONE`、owner=`builder-run-evidence-02`、last_verified=2026-12-23、verified_against=I；`## 未验证` 为“无” |
| 本审计包 delivery | `requireCommit=false`、`checkReturn=true`、`base=HEAD` |
| 本审计回执 | `docs/engineering/tasks/交付-PF-STAGE-AUD-06.md` |
| 本审计写集 | `docs/engineering/tasks/交付-PF-STAGE-AUD-06.md`、`docs/engineering/evidence/PF-STAGE-AUD-06/**` |

### 1.1 唯一提交链与待核声明

- 唯一链（旧→新，必须由 `git log --reverse --format='%H %P %s' S5..FINAL` 独立确认）：`d4c47c09549aaedc3bf3c3c353fc703d82b90b0d`（S5，task/book setup）→ `e00901b20ffca12a405a503f8099af4d4fe53719`（I，源码与测试）→ `3b92d9ad2d5077a183834806b152b2da7243950b`（D，C1–C6 evidence 与回执）。S5 是祖先，I/D 对象存在且为 commit，worktree clean。
- final 回执 frontmatter `verified_against` 的实值为 `e00901b20ffca12a405a503f8099af4d4fe53719`（I），不是 final D。审核席必须核可达性及含义，不得用 final 覆盖该字段。
- 该包 task JSON 内的 `repo.head`/`repo.tree` 是作者观察 H：`875de72d2497ae75a272ab32fc353bab921a4dad` / `8c65db3e343aad4bfbc175200abd50e61bd805cd`。**H 不是 S5**；H 不能用于 `git diff`/`check-return --base`，也不能把 H 当 setup。
- `PF-RUN-EVIDENCE-02.task.json` 与 `任务书-PF-RUN-EVIDENCE-02.md` 在 S5 与 D 的字节必须相同；当前 `canonicalAuthoringTaskBookDigest(taskRaw,bookRaw)` 复算必须与 task `authoring.content_sha256` 及任务书 frontmatter 唯一声明相等（起草时读得 `55d9138446a421a6ef789a701d3518738cf407e88ca3b1585cf7d3a97d1e1518`，以独立复算为准）；seat=Astra、output_ref=`astra-01/PF-RUN-EVIDENCE-02/v1`、无 waiver。
- final 回执实读是 `status: DONE`（不是 `DONE_WITH_UNVERIFIED`；该误述已由 lead 更正）、owner=`builder-run-evidence-02`、`## 未验证` 为“无”。DONE 只代表 builder 交付声明，不是独立审计通过。实际 `git diff S5..D` 应 13 路径：6 个源码/测试 + 6 份 C1–C6 证据 + 1 份回执，以审核席实际 diff 为准。
- builder 在 C5 自报独占 `npm run check` exit 0、2278/2278 pass、duration_ms 275913.060375；这是位于 `/tmp/pf-b2-fullcheck2.log` 的外部日志，不在 D 的 13 路径，须按 C5 独立读回其摘要并区分 builder 自报与审核席实跑。lead 告知另有一次全量正在/另行执行，截至本包起草时结果/路径未提供；不得预填结论。
- 以上都是**待核输入**，不是审计结论。当前任何观察不符写 Findings；不得静默改定值。

## 2. 必读与读取方式

`PF-STAGE-AUD-06.task.json` 的 `required_reading` 列全；至少读：
- `skills/project-flow-auditor/SKILL.md`、`AGENTS.md`、`docs/engineering/plans/PF-FIXED-LAYOUT.md` 与 lead 的 `dispatch-PF-RUN-EVIDENCE-02.md`（派工背景，不凌驾 task JSON）；前置选择材料 `astra/e1b2-b3-options.md` 只作背景。
- 上一轮 `PF-STAGE-AUD-05` 的任务包/任务书/回执/证据只读结构参照。
- S5 中被审 task JSON/任务书（唯一机器判据）、final D 的交付回执与 C1–C6 evidence；final 的源码/测试（`git show D:<path>` 或 worktree 只读）。
- `src/commands/run-evidence.ts`、`src/commands/run.ts`、`src/cli.ts`、`src/tools/run-evidence.ts`、新增 `tests/run-evidence-runner.test.ts`、修改的 `tests/run-evidence.test.ts`；既有 `src/core/run-evidence.ts`、预算相关 `src/commands/run-budget.ts`/`src/core/run-budget.ts`、`src/commands/managed-job.ts` 的只读对照。
- `src/core/authoring-source-evidence.ts`、`src/core/task-package.ts`、`src/commands/check-return.ts` 的当前合同，用于摘要、路径/写集和回执核验。
- builder 外部日志 `/tmp/pf-b2-fullcheck2.log`（正式全量自检）、`/tmp/pf-b2-fullcheck.log`（首次截断的失败经过）、`/tmp/pf-b2-targeted-final.log` 与 `/tmp/pf-b2-typecheck-final.log`；它们不是 D 的提交证据，作者判据里给出的数字/hash 都是待核，不直接照抄。
- 可只读读 `.worktrees/pf-run-evidence-02` 的 final；不要修改它、不要 checkout/reset/stash，不要让测试改动它的 tracked 文件。命令退出码须原样取得。

## 3. 写入边界、交付与只读约束

**唯一允许的写入**：`docs/engineering/tasks/交付-PF-STAGE-AUD-06.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-06/**`。至少写 C1–C5 的五份证据：`chain-integrity.md`、`scope-and-boundaries.md`、`check-return.md`、`criterion-evidence.md`、`full-check-and-verdict.md`（同目录可附机器可读附录）。
当前 `validateTaskPackageRoleContract` 对 auditor 只允许自己 receipt 与 evidence 目录；**本审计 task JSON/任务书不在 allowed_paths**，放入 allowed 会得到 `CROSS_ROLE_WRITE_PATH`/`ROLE_READ_ONLY_PATH`。task/book 是只读输入。
**不得**改 main、任何 worktree、被审 PF-RUN-EVIDENCE-02 的 task/book/源码/测试/回执/证据、旧任务/账本/配置；不得 `git checkout/reset/stash/commit/push`、`flow gate`、`flow run`、`flow auto run`；不调用真实模型/网络、不新增依赖。
`doc_impact` 仅 note：本审计只新增回执和证据，不改产品/设计文档；不得写 `docs/engineering/experience/GEN-*.md` 或账本。
审核席自己的回执按 `delivery={requireCommit:false,checkReturn:true,base:HEAD}`：写完后在当前交付状态的 `HEAD` 为 base 运行 check-return，并保留 exit；**不要用被审链 S5 代替本审计的交付 base**。若失败如实报告，不移除被审材料、不放宽判据。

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

- 本审计只审一个包 `PF-RUN-EVIDENCE-02`（E1-B2 首片）：`## Review conclusion` 首行只能是 `ACCEPTED ——`、`CHANGES_REQUESTED ——`、`BLOCKED ——` 之一，并说明该单包理由；不写 `ACCEPTED_WITH_UNVERIFIED` 等合同外词。单包结论不外推为完整 E1-B 或 E1 收口；不得声称已认证 B3/run-continue、managed、真实模型/网络/宿主、真实 provider/session、计费对账或完整 E1。
- `## 逐条判据结论`：C1–C5 每行给 met/not met/unverified、事实摘要和 evidence 路径，必须与 Findings/未验证一致。
- `## Findings`：P0/P1/P2 逐条给 ID、location（file:line 或命令）、fact、impact、recommendation；无则 `无`。`## 未验证`：逐项写未独立核复的事实、原因、谁补做；`## 自决记录`/`## 需要人工复核`/`## 需要决定` 无则写 `无`。
- `## 派单预算` 如实写实际用时/预算口径，不造 token/费用。`## 经验系统交付检查` 报表内 OP-006、OP-008、OP-009 的 adopted/not adopted 及 new，无新增写 `无新增`。
- `## 独立性记录`：写审核席与 builder/lead 的会话/角色分离（可证者写证据、不能证者列未验证交人工复核）、未参与被审实现/回执的声明、开始/结束 `git status --porcelain -uall` 和实际写入只在 allowed_paths 的输出。

## 4. 判据 C1–C5（原文，与 task JSON 一致）

- **C1** 固定水位、提交图与字节绑定。只用只读 git/Node 命令独立复核：S5=d4c47c09549aaedc3bf3c3c353fc703d82b90b0d 对象存在且 tree=55c2adb1fb8523fc26cacd7d344593215888e334；branch pf-run-evidence-02 的 final D=3b92d9ad2d5077a183834806b152b2da7243950b，tree=bd6bc4877b37a17f88f95c5935cae04ae630959a；`git log --reverse --format='%H %P %s' S5..FINAL` 应为唯一链 S5→I=e00901b20ffca12a405a503f8099af4d4fe53719（tree 498bddf18a1bf7e0d41a26f33710d82bc4822a3e）→D，与固定表逐项一致，S5 是祖先，I/D 对象存在且为 commit，worktree `git status --porcelain -uall` 为空。写出 final 回执 `verified_against` 的实值：e00901b20ffca12a405a503f8099af4d4fe53719（I），核可达且不得把 D 或 final 当该字段。明确区分作者观察 H：该包 task JSON 的 repo.head=875de72d2497ae75a272ab32fc353bab921a4dad、repo.tree=8c65db3e343aad4bfbc175200abd50e61bd805cd，均不是 S5，不得拿 H 代替 S5 做 diff/check-return。对 PF-RUN-EVIDENCE-02.task.json 和任务书在 S5 与 final 的字节分别求 SHA-256 并确认相同；用当前 canonicalAuthoringTaskBookDigest(taskRaw,bookRaw) 独立复算，须等于 task.authoring.content_sha256 与书 frontmatter 同值（起草时 55d9138446a421a6ef789a701d3518738cf407e88ca3b1585cf7d3a97d1e1518，须自行复算），确认 seat=Astra、output_ref=astra-01/PF-RUN-EVIDENCE-02/v1、无 waiver。对每个 final 用 `git show FINAL:<path>` 与 worktree 读回（至少 task/book、回执、C1–C6 证据、新增/修改测试）记录 blob/SHA-256 对照。退出码不接管道；任何不匹配、悬空、不可达、缺对象写 Findings，不得以回执自报替代。证据 docs/engineering/evidence/PF-STAGE-AUD-06/chain-integrity.md。

- **C2** 范围、allowed_paths/forbidden、doc_impact 与只读边界。在 final worktree cwd 记录完整 `git -c core.quotePath=false diff --name-status --no-renames S5..HEAD`、`--stat` 与 `git diff --check S5`：实际应 13 路径——修改 `src/cli.ts`、`src/commands/run.ts`、`src/tools/run-evidence.ts`、`tests/run-evidence.test.ts`；新增 `src/commands/run-evidence.ts`、`tests/run-evidence-runner.test.ts`；新增 `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md`–`C6.md` 六份与 `docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md`。该包 task JSON 的 9 条 allowed_paths 含 `src/core/run-evidence.ts`，但它未被修改，不得把它写进实际 diff。逐路径对照 allowed_paths/forbidden_paths 与 doc_impact，不得有未声明/少报/多报或禁止改动；无异常模式/二进制/重命名且无新依赖。特别核 13 路径都在 allowed_paths 内、没有改 task/book（S5 字节）、旧 E1-B1/预算/证据合同、其它任务/证据/回执/账本、skills、docs/kit、配置；核对 doc_impact 的 note（无必须更新的既有文档）与实际 diff/回执一致。执行 `git diff --check S5` 与 `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --json`，记录退出码、errors/warnings；读回 worktree clean。审核席自己的写集仅 `docs/engineering/tasks/交付-PF-STAGE-AUD-06.md` 与 `docs/engineering/evidence/PF-STAGE-AUD-06/**`；不修改被审 worktree/main，不 checkout/reset/stash/commit/push/gate，并记录前后允许域内实际写入。证据 docs/engineering/evidence/PF-STAGE-AUD-06/scope-and-boundaries.md。

- **C3** 被审回执形式与 check-return。在 final worktree cwd 独立执行 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --receipt=docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md --base=d4c47c09549aaedc3bf3c3c353fc703d82b90b0d --json`，保留原始退出码与完整 JSON 摘要。如实记录 exit（lead 起草时复核 exit 0、errors 0、warnings 0，须实际重跑，不能照抄），任何 warning/error 逐条评估。读回 final 实际文件：回执 frontmatter 实值为 `status=DONE`（不是 DONE_WITH_UNVERIFIED）、owner=builder-run-evidence-02、last_verified=2026-12-23、verified_against=e00901b20ffca12a405a503f8099af4d4fe53719（I），`## 未验证` 为“无”；必需十节、`## 自决记录`、`## 需要人工复核`、`## 需要决定`、`## 经验系统交付检查` 与 `## 本次发现` 齐全且无自相矛盾。核对 C1–C6 逐条结论、`## 变更文件`（按 CR-12 排除回执自身的边界应核对 12 条：6 源码/测试 + 6 证据）、doc_impact 与实际 diff；不得把 builder 的 DONE 写成审计已通过，也不得照抄 lead 曾误述的 DONE_WITH_UNVERIFIED。审核席自己的回执另按本包 delivery 对当前交付 base 运行 check-return 并记结果；不要把被审链 S5 当成本审计交付 base。证据 docs/engineering/evidence/PF-STAGE-AUD-06/check-return.md。

- **C4** 被审包 6 条 C1–C6 逐条抽验与定向测试。对 PF-RUN-EVIDENCE-02.task.json 的 C1–C6 原文、回执逐条结论、criterion.evidence 指向的 C1.md–C6.md 及实际 diff 逐条读回，产出 1×6 行核对表：声明/定位（file:line 或 evidence section）、本席执行的只读命令或读回、退出码/关键输出、met/not met/unverified。必须实际在 final worktree cwd 运行 `node --test tests/run-evidence-runner.test.ts`（申报 32/32 pass）与 `node --test tests/run-evidence-runner.test.ts tests/run-evidence.test.ts tests/run.test.ts tests/run-budget.test.ts`（申报 145/145 pass），逐一记 exit、tests/pass/fail/skipped/todo；还须运行 `npm run typecheck`、`npm run docs:check`，不能只抄回执。抽验至少覆盖：成对显式 `--run-evidence-root`/`--run-evidence-label` 的缺一/空/非法 label、`--dry-run`、B1 两个预算选项及 `--managed` 混用的 exit 2、拒绝先于 job/reserve/begin/spawn、无证据 legacy 保留 fallback 且无 `runEvidence`、help；实际 `--dir` 的 toplevel、realpath!=task.repo.path、common-dir 不同、HEAD==baseSha、clean（child dir、linked worktree、脏、base 无法解析/无 delivery、label 占用等拒绝均无 claim/ledger/spawn），baseSha 来自 `delivery.base`、taskSha 来自 admission 原字节、workspace=realpath(--dir)、sessionId=runId；begin/seal 可导入服务与 tools 薄适配同源、import 无顶层副作用、core 纯、verify 独立、既有 33 个 run-evidence 测试仅扩导入白名单未弱化旧断言；begin 在 runId 后首 attempt 的 queue/start/spawn 前，证据模式只 attempt 1 无 fallback；raw argv/stdin、stdout/stderr 原始 Buffer 字节（CRLF/无效 UTF-8）保留，exitCode 用真实 status 或 null，不推断 completion/outputComplete，metadata null 与 missingRoles 原因显式、普通 fake classification=unknown→RunResult.ok=false/exit1，完整 fixture 的服务/CLI 仍可 success；timeout、spawn error、本地异常、auth、seal 失败与预存 manifest 的恰一次 seal/ALREADY_SEALED、不覆盖；`RunResult.runEvidence` 仅在证据模式出现且 ok/人类报告字段按 C4。不得改文件修复；发现缺陷照 Findings 记。证据 docs/engineering/evidence/PF-STAGE-AUD-06/criterion-evidence.md。

- **C5** 全量检查复核、未验证与单包三选一裁决。只读核对 final 回执 `交付-PF-RUN-EVIDENCE-02.md` 与其 C5 证据：回执自报独占 `npm run check` exit 0、tests 2278/pass 2278/fail 0/cancelled 0/skipped 0/todo 0、duration_ms 275913.060375；首次调用被父工具 120s 窗口截断，截断日志 `/tmp/pf-b2-fullcheck.log` 的 pending-promise 假失败不是完整结果，确认无残留进程后以足够窗口独占重跑得完整结果。final frontmatter 实读为 `status: DONE`、owner=builder-run-evidence-02、`verified_against`=I，`## 未验证` 写“无”；不得照抄 `DONE_WITH_UNVERIFIED` 或把 DONE 当审席已通过。builder 全量日志 `/tmp/pf-b2-fullcheck2.log` 在仓库外、不在 D 的 13 路径；须独立 ls/wc/sha256/tail（起草时 284371 B、SHA-256 24384ac8aa9dd5033b3c3602e51ec75010c415bb9946e4361081257136092c15，summary 与自报一致），并检查日志是否含命令、环境、显式退出码、commit/时间绑定。定向 `/tmp/pf-b2-targeted-final.log`（起草时 14718 B、SHA-256 34ac870962a4c44fe5c5f359062e69358c47d4b1aa2401c9356d0f7c2f3cde31）与 typecheck 日志同法读回；日志无 commit/显式 exit 绑定时保留限制，不猜测补全。核对 I→D diff 仅 6 份 C1–C6 证据与回执共 7 路径、无 src/tests 变更，以说明全量观察的源码范围。lead 告知正另跑一次全量，起草时结果/路径未提供；若审时得到 lead 消息，只可单列其独立运行，不能混同 builder 自跑或审核席实跑。审计席不要求重跑 `npm run check`；若自愿只可独占（OP-008）并原样记成功/失败/中断/权限，不并发。本审计只审 PF-RUN-EVIDENCE-02 单包（E1-B2 首片）：`## Review conclusion` 首行只能三选一 ACCEPTED —— / CHANGES_REQUESTED —— / BLOCKED ——，给出该包理由；逐条 C1–C5 的 met/not met/unverified 必须与 Findings/未验证一致，不得 ACCEPTED_WITH_UNVERIFIED。写清它只审前台 run-evidence 接线，不认证 B3/run-continue、managed、真实模型/网络/宿主、真实 provider/session、计费或完整 E1。`## 独立性记录` 记实际只读写入范围、前后 git status 与可证/不能证席位独立性；output_schema 14 节齐全。证据 docs/engineering/evidence/PF-STAGE-AUD-06/full-check-and-verdict.md。

## 5. 必须读取的来源（`required_reading`）

- `skills/project-flow-auditor/SKILL.md` — auditor 只读职责、三选一结论与回执必需节
- `AGENTS.md` — 仓库角色、路径、交付、经验、硬规则
- `docs/engineering/plans/PF-FIXED-LAYOUT.md` — E1 固定布局与 E1-B2 本片边界背景
- `.scratch/next-phase-20261222/lead/dispatch-PF-RUN-EVIDENCE-02.md` — lead 对被审包的派工/范围背景（只读，不凌驾 task JSON）
- `.scratch/next-phase-20261222/astra/e1b2-b3-options.md` — E1-B2/B3 前置选择材料与已拍板 D1–D5 的上下文（不是判据）
- `docs/engineering/tasks/PF-STAGE-AUD-05.task.json` — 上一审计任务格式参照
- `docs/engineering/tasks/任务书-PF-STAGE-AUD-05.md` — 上一审计任务书格式参照
- `docs/engineering/tasks/交付-PF-STAGE-AUD-05.md` — 上一审计回执格式参照
- `docs/engineering/evidence/PF-STAGE-AUD-05/**` — 上一审计证据结构参照
- `docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md` — E1-B1 验收背景（只读上下文）
- `docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json` — 被审任务包（唯一机器判据，S5 原文）
- `docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md` — 被审任务书（S5 原文）
- `docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md` — 被审 final 回执（status=DONE，verified_against=I；## 未验证=无）
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/**` — 被审六条 C1–C6 证据（final worktree/D）
- `src/commands/run-evidence.ts` — 新增可导入 begin/seal I/O 服务（final worktree/D）
- `src/commands/run.ts` — 被改：前台 run 证据生命周期与原始观察（final worktree/D）
- `src/cli.ts` — 被改：两个显式证据选项、互斥与 help（final worktree/D）
- `src/tools/run-evidence.ts` — 被改：薄 CLI adapter，保留独立 verify（final worktree/D）
- `tests/run-evidence-runner.test.ts` — 被审新增 32 项离线接线测试（final worktree/D）
- `tests/run-evidence.test.ts` — 被改：旧 33 项测试仅扩导入白名单（final worktree/D）
- `src/core/run-evidence.ts` — 既有纯 run-evidence 判定/校验合同（只读前置）
- `src/commands/run-budget.ts` — 既有 E1-B1 预算接线（只读对照互斥边界）
- `src/core/run-budget.ts` — 既有 budget helper/usage 映射（只读对照）
- `src/commands/managed-job.ts` — 明确未改且与本片互斥的 managed 入口（只读对照）
- `src/core/authoring-source-evidence.ts` — canonicalAuthoringTaskBookDigest 与 planning-only 区别
- `src/core/task-package.ts` — task 解析与 allowed/forbidden/doc_impact 语义
- `src/commands/check-return.ts` — check-return 合同（审计席和被审包使用）
- `/tmp/pf-b2-fullcheck2.log` — builder 自报的完整全量 check 日志（外部 /tmp，需独立读回 SHA/数值/绑定限制）
- `/tmp/pf-b2-fullcheck.log` — 首次父工具窗口截断的 builder 全量日志（非完整结果，只作失败经过对照）
- `/tmp/pf-b2-targeted-final.log` — builder 定向测试原始输出（需自行实跑对照）
- `/tmp/pf-b2-typecheck-final.log` — builder typecheck 日志（需自行实跑对照）

## 6. 停止点与硬红线

- 发现基线/S5/对象/任务书/哈希不符、缺包、权限不足或无法复算 → 停下记 BLOCKED、Findings 或未验证并报 lead，不自行补证据、不改判据。
- 不得修改被审 task/book/源码/测试/证据、main 或 worktree；不得 checkout/reset/stash/commit/push/gate；只能写本审计回执和 evidence。
- 不得把 builder `/tmp/pf-b2-fullcheck2.log` 的读回写成审核席独立重跑 `npm run check`；也不得把日志 summary 写成独立取得的退出码（除非自己实跑并留存）。lead 可能另跑的全量单独标明来源；该日志不在 D 的 13 路径。若自行尝试全量只可独占运行并原样记录结果/权限错误（OP-008）。
- 不把本审计的 E1-B2 单包结论扩大成完整 E1-B 或 E1 收口；`--managed`、run-continue/B3、真实模型、网络、真实 provider/session、计费对账、宿主与 E1 信任根全不在本包，不得声称已验。
- 不得伪造、涂改、漏掉失败；不把未找到/不可读/无绑定写成已排除；不在代码里修缺陷。

## 7. 经验、文档影响与交付

2026-12-23 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=auditor --tag=<审计|独立|证据|哈希|交付|复核|门禁|测试|回执|校验|预算|账本|范围|基线|提交|风险|失败|并发|超时|退出码|封存|验真|未知|unknown|verify|run-evidence|初始化|标签|锁|manifest|清单|幂等> --limit=5 --json`（各 tag 单独运行，exit 0）。命中：独立→L-001；证据/交付→OP-006；门禁→OP-008；测试→OP-003、OP-008、OP-009、L-001；回执→OP-006、L-002；校验→OP-002、OP-006、OP-009；预算/账本→OP-010；范围→OP-007；提交→L-001；失败→OP-005、OP-008、OP-010、L-002；并发/超时→OP-008；退出码→OP-002；封存/verify/manifest→OP-009；unknown→L-002；初始化→OP-005；锁→OP-001、OP-009、OP-010、L-002；清单→OP-004、OP-009；幂等→OP-004；审计/哈希/复核/基线/风险/验真/未知/run-evidence/标签无命中。operator.state=ok（10 条），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。注入 OP-006、OP-008、OP-009；其余 rejected；added=[]，未改账本/kit/GEN。

- 注入 OP-006（operator; tag 证据/交付）：C2/C3 要把被审 task 的 doc_impact、13 路径实际 diff 与回执 `## 变更文件` 逐路径核对，不能只看声明存在。
- 注入 OP-008（operator; tag 门禁/并发/超时）：C5 要区分 builder 在 /tmp 的自报日志、lead 可能的独立复跑与审核席读回；如自愿重跑全量必须独占，并如实记录超时/中断。
- 注入 OP-009（operator; tag 封存/verify/manifest）：C3/C4 要核对抽取 begin/seal I/O 后既有锁→manifest→删锁→最终快照/自验顺序与独立 verify 不回归，不能只信“原样抽取”自报。
- OP-001：共享锁/状态路径纯函数属实现侧设计；本审计只读，不改锁实现。
- OP-002：新增非阻断 warning 的 stderr 消费者属于实现侧；本审计只读。
- OP-003：不安装 git hook；linked worktree hook 路径不属本审计动作。
- OP-004：文档托管块幂等合并不在本审计范围。
- OP-005：文档检查器实现经验不属于本次只读交付审计的写作/核验动作。
- OP-007：dev-server 监听/profiles 目录的 HMR 配置不在本审计范围。
- OP-010：C1/C4 已直接规定输入预检 exit 2 与证据 unknown/seal 运行期 exit 1 的边界，按被审原文核对；候选名额仅三项，不重复注入。
- L-001：共享纯函数做法属于实现侧；本审计只读复核，不写实现。
- L-002：unknown 的共享纯分类属于既有 core 实现；本审计只读核对，不写实现。

- `added: []`；不改 operator/project 账本、docs/kit 或历史证据。
- doc_impact：只新增本审计任务的回执与证据文件，不改产品/设计文档、既有任务包、任务书、回执、证据或经验账本。
- 回执：`docs/engineering/tasks/交付-PF-STAGE-AUD-06.md`，十四个必需二级标题全，顺序见 §3.1；逐条 C1–C5 给命令、退出码、关键输出、证据路径；未验证写清。
- delivery：requireCommit=false，checkReturn=true，base=HEAD（审核席回执 check-return 用当前交付 base，不是 S5）；不 push、不 gate。
- estimate：90 分钟 primary + 30 分钟 extension，confidence=medium；calls=null、tokens=null。只是起草估算，不是新增调用/预算/花费授权。

## 8. 自检命令（只用于作者草案校验，不是审计执行）

- `node src/cli.ts task validate --task=.scratch/next-phase-20261222/astra/audit-06/PF-STAGE-AUD-06.task.json --json`
- `node src/cli.ts brief --task=.scratch/next-phase-20261222/astra/audit-06/PF-STAGE-AUD-06.task.json --out=/tmp/audit06-brief-check.md --force`
- 审核席实际验收仍按 task JSON；以上作者只读自检不是审计取证。
