# C3 · 负例、诚实 unknown、审核通过率、只读零副作用

- 全部独立夹具经 D 的真实 `node src/cli.ts progress` 子进程；脚本与明细 `harness/isolated-progress-audit.mjs`、`logs/C2-C3-C4-independent-harness.log`（439/439 PASS，exit 0）。

## 1. 计划 unknown 负例（均 exit 0，不静默猜）

- 0 候选：plan.state=unknown, source=auto-plan, reason=`no_active_plan_discovered`, candidates=[], taskIds=[]；plannedCount/completedCount=null；completionRate unknown/value null/reason plan_unknown；tasks/waves/current/next/upcoming=[]。
- 多个无日期候选（alpha/beta）：plan.state=unknown, reason=`undated_plan_candidates`, candidates=`[docs/engineering/plans/alpha/README.md, docs/engineering/plans/beta/README.md]`（排序）；taskIds=[]；plannedCount=null。
- 最新日期并列（next-phase-20260101 与 alt-phase-20260101）：reason=`ambiguous_plan_candidates`，候选两个、排序；taskIds=[]；plannedCount=null。
- 显式 `--plan` 0 引用（仅围栏路径+裸 ID 散文）：source=plan-file, state=unknown, reason=`no_task_package_refs_in_plan`, taskIds=[]；planned/completed=null；completionRate unknown/null/plan_unknown；全部投影数组空。

## 2. 单任务/依赖 unknown 负例

- 依赖环 CY1↔CY2：两者 status=unknown, reason=`dependency_cycle`, wave=null；waves=[]；summary planned 2, completed 0, unknown 2；completionRate partial value 0 numerator 0 denominator 2。
- 任务包：计划引用 M-MISSING（不存在）、M-BADJSON（坏 JSON）、M-BADUTF8（非 UTF-8）、M-OK（有效）→ 分别 `task_package_missing`/`task_package_invalid`/`task_package_unreadable` 的 unknown；M-OK ready；waves 仅含 M-OK；summary unknown 3 ready 1。
- 坏回执 frontmatter（无 `---`）：BADREC status=unknown, reason 以 `receipt_` 开头（实测 receipt_frontmatter_invalid），receiptPath 暴露、receiptStatus=null；completionRate partial。
- 同日冲突审查单：CF 同一天（frontmatter 2026-01-07）ACCEPTED + CHANGES_REQUESTED → status=unknown, reason=`same_day_review_conflict`；passRate 仍双计 1/2。
- 计划外未决依赖 EXT-OUT：EXTA status=unknown, reason=`external_dependency_unresolved`；unknown=1 completionRate partial。
- `upcoming` 边界：UA auditor 已 AUDITED 未采纳 → in_review；UB builder depends UA → pending，next=[]，upcoming=[UB]（status=pending, waitingOn=[UA], wave=2），nextParallel=false。

## 3. 审核单排序、scope/limit、passRate、unadopted、missing dir

- 固定夹具（5 个审查单）：R-PLAN 2026-02-01 CHANGES_REQUESTED、R-PLAN 2026-03-01 ACCEPTED、OTHER 2026-06-01 ACCEPTED、EX 2026-05-01 DRAFT、NOREVIEW 无 frontmatter。recent 顺序严格按可证明日期降序：OTHER, EX, R-PLAN-03-01, R-PLAN-02-01, 无日期 NOREVIEW 最后；verdict 严格映射 accepted/excluded/accepted/changes_requested/unknown；无 frontmatter reason=`frontmatter_missing`。
- 反转 5 个审查单 mtime（NOREVIEW 设最新 2030，OTHER 设最旧 2020）后同样命令 stdout **逐字节相等**（`afterRaw.stdout === beforeRaw.stdout`），exit0 → 排序不使用 mtime。
- passRate（all）：numerator 2 / denominator 3（2 accepted，含 1 changes_requested），unknownCount=1, excludedCount=1, totalReviewFiles=5, state=`partial`, percent=66.7, value=2/3；unknownFiles 样本=`docs/engineering/review/审查-NOREVIEW.md`；`strictAccepted=2, acceptedWithLimitation=0, changesRequested=1, blocked=0`。
- `--review-limit=2` → recent 前 2；`--review-limit=1` → 前 1；limit 不改 passRate。
- `--review-scope=plan` → recent 仅 R-PLAN 两条（03-01 ACCEPTED, 02-01 CHANGES_REQUESTED），scannedReviewFiles=5, totalReviewFiles=2；passRate numerator 1/denominator 2 = value 0.5, percent 50, state known, unknown=0, excluded=0。scope=all/plan 与 `--review-scope=plan` 且 plan unknown：state=unknown, value=null, percent=null, reason=`plan_unknown`, scoped=false, totalReviewFiles=0, recent=[]；同夹具 scope=all 仍 1/1 known。
- 缺 review 目录：passRate unknown, value=null, percent=null, reason=`review_dir_missing`；totalReviewFiles=0 scanned=0；diagnostics 含 `review_dir_missing`。
- 0 决定审核单（仅 DRAFT 被 excluded）：denominator=0 → state=unknown, value=null, percent=null, reason=`no_decided_reviews`, excludedCount=1, totalReviewFiles=1；stdout 无 NaN/Infinity。
- unadopted：计划内 UP 有 ACCEPTED 审查，`交付-U-AUD.md` status=AUDITED conclusion=AWL 无对应 lead 采纳 → unadoptedAuditReceipts=[{U-AUD, AWL, awaitingLeadAdoption:true}]，passRate 仍 1/1（不混入分母）；scope=plan 时 out-of-plan U-AUD 不列且 passRate 1/1；加 U-AUD lead ACCEPTED 审查单（2026-10-04）后 unadopted=[]，passRate 2/2 known，recent [U-AUD, UP]。

## 4. 符号链接跳过

- review 文件 symlink（`docs/engineering/review/审查-LINK-2026-04-01.md`）与 plan 目录 symlink（`docs/engineering/plans/link-plan`）均在 diagnostics 产生 `SYMLINK_SKIPPED`；review 不计入 totalReviewFiles=0 recent=[]；有效计划仍选出 `[PL1]`，PL1 ready。

## 5. exit 2 错误矩阵（20 个 --json 用例 + 1 个文本模式）

- 全部 `--json` 用例 exit=2、stderr **严格空**、stdout 恰一行 JSON envelope（`schemaVersion=1, ok:false, command=progress, boundary=read-only-progress-projection, error.code/message` 非空），无 stack（无 `\n    at `）。覆盖：unknown flag、duplicate flag、missing flag value、empty value、positional arg、plan+tasks 冲突、非法 review-scope、非法 review-limit（0/abc/-2/1.5）、非法 task id（空格/../escape）、显式 tasks 缺包、--dir 缺失/为文件、--plan 缺失、非 UTF-8 --plan、无 README/PLAN 的 plan 目录、空 tasks 值。
- 文本模式错误 `progress --bogus`：exit2、stdout 空、stderr 恰一行 `progress: ...`、无 stack。

## 6. 确定性、asOf 与零写入（含 .git）

- 非 git 夹具：正常路径两次 stdout 逐字节相等，asOf=`unknown`；exit2 两次 stdout 逐字节相等。unknown-plan 夹具重复运行 stdout 逐字节相等。
- git 夹具（`git init` + commit；D 的 CLI 实际运行）：正常路径两次 stdout 逐字节相等，asOf=HEX HEAD；运行前后全目录（含 `.git`，67 entries）SHA-256 快照逐字节相同（digest=b191c6e6…，日志 H 节）；git status 仍 clean。
- 同 git 夹具 exit2 前后全目录快照相同；另一 git 夹具无计划（unknown 路径）exit0，asOf=HEAD，前后全目录快照相同。三类路径（正常/unknown/exit2）均零写入。

## 7. 结论

- C3 met：负例/unknown 口径、passRate、scope/limit、unadopted、symlink、exit2 矩阵、确定性、三路径零写入全部独立通过。