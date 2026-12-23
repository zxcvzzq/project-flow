# C3 · 最近审核单、未采纳审计回执、审核通过率 Fact 与只读确定性

- 任务：PF-CLI-PROGRESS-01；冻结基线 S = `2d3831d6f4eeb523e41fe1be91fdfbf9d9334698`。
- 口径权威：`docs/engineering/plans/next-phase-20261224/PLAN.md` §2.4–§2.5。

## 1. 审核单扫描与解析（`src/commands/progress.ts` + `src/core/progress.ts`）

- 只扫 `<dir>/docs/engineering/review/` 根下的 `审查-*.md` 普通文件（`lstatSync`）：符号链接跳过并记 diagnostics `SYMLINK_SKIPPED`（带 path）；非 `审查-*.md` 杂项文件完全不进分母（阶段收口/评审/批次等不计）。`readdir` 按名称排序；缺 review 目录不报错：`reviews.passRate.state="unknown"`、`reason="review_dir_missing"`，并记 diagnostics `review_dir_missing`。
- `subjectId`：去前缀 `审查-`、后缀 `.md`、可选末尾 `-YYYY-MM-DD`（合法日期才剥）。
- `dateSource`：仅可证明 `YYYY-MM-DD`，优先 frontmatter `last_verified`，回退文件名中唯一合法日期（复用 `parseProvableVersionDate`）；**从不使用 mtime/atime**。`dateSource∈{frontmatter,file-name,null}`。
- `verdict` 严格来自 frontmatter status 的映射：`ACCEPTED→accepted`、`ACCEPTED_WITH_LIMITATION→accepted_with_limitation`、`CHANGES_REQUESTED→changes_requested`、`BLOCKED→blocked`；`SUPERSEDED/DRAFT/READY_FOR_REVIEW/TRIAL_NON_INDEPENDENT_REVIEW` 等可解析但非决定的 status→`excluded`；缺 frontmatter / frontmatter 损坏 / 无 status→`unknown`（reason `frontmatter_missing` / `frontmatter_invalid`），绝不从正文散文猜测。`status` 原始值同时保留。
- `reviews.recent[]`：在生效 scope 内按 `date` 降序，同日期按 POSIX 相对路径升序，无日期排最后（`sameDateOrderNote` 明示；mtime 从不参与），截断 `--review-limit`（正整数，默认 5）。最近条目仍包含 unknown/excluded 审核单及其 verdict/reason，便于 lead 发现缺 frontmatter 的记录。

## 2. passRate Fact 完整字段与公式（`buildPassRate`）

`reviews.passRate = {state,value,percent,numerator,denominator,strictAcceptedCount,acceptedWithLimitationCount,changesRequestedCount,blockedCount,excludedCount,unknownCount,totalReviewFiles,unknownFiles,reason}`

- `numerator = strictAcceptedCount + acceptedWithLimitationCount`
- `denominator = numerator + changesRequestedCount + blockedCount`（excluded/unknown 不进分母；`totalReviewFiles` 是 scope 内审核单总数=上述全部之和，`unknownFiles` 是 unknown 样本（最多 5 条路径））
- `denominator===0` → `state="unknown"`、`value=null`、`percent=null`、reason ∈ {`no_decided_reviews`, `review_dir_missing`, `plan_unknown`}（绝不 0/NaN）；
- `denominator>0 && unknownCount===0` → `state="known"`、`value=numerator/denominator`、`percent=Math.round(value*1000)/10`；
- `denominator>0 && unknownCount>0` → `state="partial"`、同样的 value/percent、`reason="unparsed_or_missing_frontmatter_reviews_excluded"`。
- `--review-scope=all`（默认）扫全部；`plan` 仅统计 subjectId ∈ 当前 plan.taskIds 的审核单；当前 plan 非 known 时 `passRate.state="unknown"`、`reason="plan_unknown"`、`recent=[]`、counts 0（不猜）。

## 3. 未采纳独立审计回执（`reviews.unadoptedAuditReceipts[]`）

- 扫描 `docs/engineering/tasks/交付-<ID>.md` 中 frontmatter `status: AUDITED` 且**尚无** subjectId=该 ID 的 accepted/AWL 审查单的任务；每项 `{taskId, receiptPath, auditConclusion, awaitingLeadAdoption:true}`（auditConclusion 从 `## Review conclusion` 解析，合法结论 ACCEPTED/ACCEPTED_WITH_LIMITATION/CHANGES_REQUESTED/BLOCKED）。
- **不进入 passRate 的 numerator/denominator**（审核通过率只按 `审查-*.md`）；scope=`plan` 且 plan unknown 时为空；scope=all 时扫全部 receipts map；获得 accepted 审查单后该条目自动消失。测试对比了加入审计回执前后 passRate 分母不变（1/1），加入 accepted 审查单后 2/2。

## 4. 只读、确定性与无墙钟

- 报告没有 `new Date()`/`Date.now()`（测试断言源码），`asOf` 只由 `git --no-optional-locks rev-parse HEAD`（`GIT_OPTIONAL_LOCKS=0`）获得；非 git 目录 `"unknown"`。同目录树重复运行 stdout **逐字节相等**（测试比较两次 stdout 字符串）。
- 命令层只读文件（readFileSync/readdir/lstat）与 git rev-parse；不写文件/锁/缓存/索引。
- 测试 `C4: normal, plan-unknown and exit-2 paths leave the full directory (including .git) byte-identical`：在含 `.git` 的临时仓中对完整目录树（文件内容+符号链接+目录结构）做 SHA-256 快照，normal/plan-unknown/exit-2（`--review-limit=0` 与缺失 `--plan`）四条路径运行前后快照完全相等。
- 排序与 mtime 无关：`C3: recent reviews sort ... independent of mtime` 用 `utimesSync` 把文件 mtime 改到 2030/2001 后，stdout 与改前逐字节相等。

测试覆盖名（`tests/progress.test.ts` 36 tests 全绿）：
`C3: recent reviews sort by provable date then POSIX path, undated last, independent of mtime`、
`C3: --review-limit defaults to 5 and slices the ordered recent list`、
`C3: --review-scope=plan restricts both recent reviews and passRate to plan task IDs`、
`C3: --review-scope=plan with an unknown plan reports passRate unknown/plan_unknown`、
`C3: a missing review frontmatter makes the passRate partial instead of guessed`、
`C3: zero decided reviews stays unknown with null rate, never 0/NaN`、
`C3: a missing review directory reports review_dir_missing without failing`、
`C3: unadopted AUDITED receipts are listed but never enter the passRate denominator`、
`C3: symlinked review files and plan candidates are skipped and reported as SYMLINK_SKIPPED`、
`C4: same tree yields byte-identical stdout and asOf is the read-only git HEAD`、
`C4: normal, plan-unknown and exit-2 paths leave the full directory ... byte-identical`。

真实仓库冒烟（all scope，S 时）：`totalReviewFiles=78`，strictAccepted=33，acceptedWithLimitation=22，changesRequested=3，blocked=0，excluded=1，unknown=19 → `numerator 55 / denominator 58 / value≈0.9483 / percent 94.8 / state partial`，reason=`unparsed_or_missing_frontmatter_reviews_excluded`；未把任何未采纳审计回执混入分母。日志与断言见 `tests/progress.test.ts` 及 `logs/C4-full-check.log`。
