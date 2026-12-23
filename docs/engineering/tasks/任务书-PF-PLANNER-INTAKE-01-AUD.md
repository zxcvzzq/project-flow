---
title: "E4 PF-PLANNER-INTAKE-01 独立只读验收：只读快照投影、五类输入语义边界与交付可信度"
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
verified_against: 7e1b7fdf1541f7924f6694a4afa923a18a83d1e7
authoring:
  seat: Astra
  output_ref: astra-01/PF-PLANNER-INTAKE-01-AUD/v1
  content_sha256: df44f63f96495f02b7707d60a329b3224aa8c5a948495364d92feaf5e1e2a44c
---

# Task book · PF-PLANNER-INTAKE-01-AUD E4 PF-PLANNER-INTAKE-01 独立只读验收：只读快照投影、五类输入语义边界与交付可信度

> 本文件是独立只读验收任务，不是返修任务。被审对象是 branch `pf-planner-intake-01` @ D=`87c66f971f34d49e9d0c07626e63648beab9f90a`（父 S=`9e676323973c41ea10025dcb8c2ed3b05cb88b03`），不是 main 的源码；builder 的 READY_FOR_REVIEW 回执只作被审 claim，不是审席通过。重复 id 按 lead 明示裁定是语义 blocked、exit0，不能改判 exit2。结论仅供 lead，不自动触发其它任务。

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 7e1b7fdf1541f7924f6694a4afa923a18a83d1e7
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01-AUD.md, docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/**
- Forbidden paths: .git/**, .worktrees/**, .scratch/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-PLANNER-INTAKE-01/**, docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json, docs/engineering/tasks/任务书-PF-PLANNER-INTAKE-01.md, docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01.md, docs/engineering/tasks/PF-PLANNER-INTAKE-01-AUD.task.json, docs/engineering/tasks/任务书-PF-PLANNER-INTAKE-01-AUD.md, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/**, docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-R2-AUD.md, docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2-AUD.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01-R2-AUD.md, docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/**, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json
- Risk: L3

### Required reading

- AGENTS.md (角色、写入边界、交付/审计硬规则)
- skills/project-flow-auditor/SKILL.md (独立只读审计的证据、回执、结论格式与边界)
- docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json (原 E4 合同 C1–C6、allowed/forbidden、red_lines 与 output_schema)
- docs/engineering/tasks/任务书-PF-PLANNER-INTAKE-01.md (原 E4 正式任务书)
- docs/engineering/review/审查-PF-CLI-LOOP-01-2026-12-23.md (E3 已采纳及串行前件)
- docs/engineering/plans/next-phase-20261222/e3e4-old-definition-search-2026-12-23.md (E4 重新定义、无旧正式原件的来源边界)
- docs/engineering/tasks/PF-CLI-LOOP-01-AUD.task.json (近期独立审计任务包格式参照，不是 E4 判据)
- docs/engineering/evidence/PF-CLI-LOOP-01-AUD/scope-delivery-and-verdict.md (近期独立审计结论/独立性写法参照)
- src/commands/check-return.ts (回执检查的现行只读定义)
- src/tools/receipt-helper.ts (receipt-helper 只读检查的现行命令)
- src/cli.ts (main 基线入口/help；被审行为以 D 版本为准)

## Goals and non-goals

### Goal

对 E4 PF-PLANNER-INTAKE-01 已交付的 branch pf-planner-intake-01 @ D=87c66f971f34d49e9d0c07626e63648beab9f90a（唯一父 S=9e676323973c41ea10025dcb8c2ed3b05cb88b03）做独立只读验收：以 D 与 S 的 diff 为对象，逐条核原 E4 合同 C1–C6，亲自读 D 的 CLI/core/tests/证据并实跑独立临时快照，验证只读 snapshot、五类输入 schema 与语义边界、READY/blocked 原因与逐项 checks 的确定性、authority 诚实字段、无文件副作用、红绿证据与独占全量 check、写集与 check-return；不把 builder 自报、回执 STATUS 或任何旧审计当成通过。只写本 AUD 证据与回执，不改 D/main 实现；结论三选一交 lead。不得写成 B4/C3/C5/C6、真实 owner 签名/预算/模型/宿主或真实 planner 执行通过。

### Non-goals

- 不改实现、测试、原任务、旧证据或 D；不返修代码，不以审计代替 lead 采纳或 gate。
- 不重审 E3，不审 E4 之外的 B4/R2、C3/C5/C6、真实模型/宿主/网络/凭据或真实 owner 签名。
- 不 commit/push/gate，不 checkout/reset/stash/新建 worktree，不写 main 源码；不调用真实模型/网络/宿主或其他 ops/audit 进程。

## Work items

### C1. 基线、被审对象与只读边界。以 lead 签收本审计包/书时 main 的 setup baseline 为准；作者起草时 main=7e1b7fdf1541f7924f6694a4afa923a18a83d1e7，tree=d1e9abad3fbccb4a0fad123c9963a5a782c3487f。审阅起点读回本 AUD task/book、E4 原 task/book、D 的交付回执与 E3 已采纳记录（docs/engineering/review/审查-PF-CLI-LOOP-01-2026-12-23.md）。被审对象固定是 branch pf-planner-intake-01 @ D=87c66f971f34d49e9d0c07626e63648beab9f90a，唯一父 S=9e676323973c41ea10025dcb8c2ed3b05cb88b03（D tree=103c541f3f59fa81c5607d5a0b0407db48dc9f0e）；在 D 读回 git show -s --format="%H %P %s" 与 rev-parse D^{tree}，核 .worktrees/pf-planner-intake-01 的 HEAD 恰 D 且 tracked 工作树 clean。不得改 D、checkout/reset/stash/新建 worktree 或改 main 实现；无法定位 D、父关系、干净只读工作树或允许写路径时记 BLOCKED。只写本 AUD 的 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/** 与 docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01-AUD.md；审阅前后记录 main 与 D worktree 的 HEAD/status。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C1-scope-and-baseline.md。

- Evidence: 待独立审计席按本项要求新建 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C1-scope-and-baseline.md；当前未生成，不算已验。

### C2. E4 CLI、显式 snapshot 合同与来源诚实。逐条读 D 的 src/cli.ts、src/commands/planner-intake.ts、src/core/planner-intake.ts、tests/planner-intake.test.ts，并在 D worktree 实跑。核 node src/cli.ts planner intake --snapshot=<file> [--json] 及 help/usage 只读该显式 JSON，仅输出 stdout/stderr；不读其它外部状态，不调模型/网络/宿主。缺 snapshot、未知 flag、非普通文件/不可读、坏 JSON、错误顶层或字段类型、非法 hex 等输入错 exit2 无 stack；合法 snapshot 即使 blocked 也 exit0 且给出 state/reasons。对 requirements、approval、plan、batch、forks 五类输入逐类核 schemaVersion=1 合同：requirements 每项 id/text/sourceRef 非空且 id 不重复；approval.reference 非空字符串、approvedPlanSha256 为 64 位小写 hex；plan.id 非空、sha256 为 64 位小写 hex；batch 每项 id 不重复、requirementId、planSha256；forks 每项 id 不重复、parentPlanSha256、sha256 且可空数组。明确区分缺字段/类型错/非法 hex 等输入错 exit2 与字段存在但语义空洞→blocked（如 requirements 空、reference 空、batch 空）；重复 id 按 lead 派此审计时明示的裁定视为语义 blocked、exit0，不按 C4 的泛称重复 id 再要求 exit2。输出必须恒有 authority=advisory-reference-only、ownerConfirmationVerified=false、budgetAuthorized=false（及 mainPlanPreserved）等诚实语义；caller 的 reference 仅引用，不得声称真实 owner 签名/审批或预算可用，不改 models.json/不读预算。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C2-cli-and-contract.md。

- Evidence: 待独立审计席按本项要求新建 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C2-cli-and-contract.md；当前未生成，不算已验。

### C3. 确定性投影规则、READY 条件与可定位原因。以原 E4 C3 为唯一判据，亲自使用自建临时 snapshot（不照抄 builder 日志）独立重导：一致正例 READY；空 requirements；approval.reference 字段缺失 vs 存在空白；approval.approvedPlanSha256 与 plan.sha256 不等；batch 空、未知 requirement、batch plan 不等（与 approval 不等分别隔离）；fork parent 不等；requirements/batch/forks 各自重复 id；非法 hex/schema 错；空 forks 可 READY。所有必要条件缺一即 state=blocked 且有稳定 reason，逐项 batchChecks/forkChecks 给出对应项；只改一个摘要只翻转相应决定；同输入重复调用（含跨独立 Node）同字节、排序确定。重复 id 按 lead 裁定为 blocked exit0。mainPlanPreserved（或等价）=true 只据只读不写文件，不能把 READY 说成真实 owner 批准或预算可用。报告实际 reason codes/状态/输入边界；不以 builder 测试名或回执替代。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C3-projection-rules.md。

- Evidence: 待独立审计席按本项要求新建 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C3-projection-rules.md；当前未生成，不算已验。

### C4. 只读快照、无副作用与错误边界。读 D 的 source/command/imports 证明无写、锁、临时残留、进程、网络、预算/models.json 或 ~/ 及他项目读取；用 /private/tmp 自建唯一目录的临时 snapshot 覆盖 READY/blocked 的 --json 与 human 调用、缺文件、坏 JSON、类型错和重复 id（blocked exit0），比较调用前后 snapshot bytes/sha256、mtime、目录条目以及 worktree status/diff 不变。确认无隐藏写（cache/log/锁）；错误 exit2 无 stack；blocked 仍 exit0 且 stdout JSON/human 显式 state=blocked 与 reasons，不隐藏；authority/ownerConfirmationVerified/budgetAuthorized/mainPlanPreserved 不能被 caller 额外字段翻转。无真实 owner 确认/签名、真实预算/模型/plan 执行/fork 写回。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C4-readonly-and-errors.md。

- Evidence: 待独立审计席按本项要求新建 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C4-readonly-and-errors.md；当前未生成，不算已验。

### C5. 离线测试红绿与独立实跑。读 tests/planner-intake.test.ts 全部用例/断言，确认至少 16 个（builder 报 28，须独立数）并覆盖原 C5：READY 正例、空 requirements、缺/空 approval.reference、approval-plan mismatch、batch 空/未知 requirement/摘要错/重复、forks 空/合法/父错/重复/非法 sha、单摘要改变互不串扰、重复调用同字节、snapshot 字节不变、exit2 缺/坏 JSON/类型错无 stack、help/usage/--json/human。亲自在 D worktree 运行 node --test tests/planner-intake.test.ts、npm run typecheck、npm run docs:check，记 cwd/完整 argv/真实 exit/counts/duration。读 red-before-green.log 与 targeted-tests.log 的旧先红→后绿记录，评估其能证明什么；不能独立复演历史时机/来源则如实写限制，不伪造复现。npm run check 必须按 OP-008 先查无其它全量 check/相关测试进程并协调独占；若不能证明独占或只得到重叠结果，不得称通过，只列未验证及影响；若实跑则独立记录 exit/tests/pass/fail/cancelled/skipped/todo/duration/wall 与前后进程证据，不照抄 builder 的 2459/2459。不得调真实模型/网络。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C5-tests-and-full-check.md。

- Evidence: 待独立审计席按本项要求新建 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C5-tests-and-full-check.md；当前未生成，不算已验。

### C6. 写集、交付回执、检查与三选一结论。在 D worktree 实跑 git -c core.quotePath=false diff --name-status --no-renames 9e676323973c41ea10025dcb8c2ed3b05cb88b03 87c66f971f34d49e9d0c07626e63648beab9f90a 和 git diff --check 同两点，核仅 26 个新增/修改路径且全属原 allowed_paths：src/core/planner-intake.ts、src/commands/planner-intake.ts、tests/planner-intake.test.ts、src/cli.ts、E4 evidence/**、交付-PF-PLANNER-INTAKE-01.md；src/cli.ts 仅本命令小改，核无 E3/cli-loop、旧任务/评审/账本/配置/其它任务改动，无新依赖/符号链接/二进制，D 单父 S。于 D worktree 实跑 task validate、node src/cli.ts check-return --task=docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json --receipt=docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01.md --base=9e676323973c41ea10025dcb8c2ed3b05cb88b03 --json、node src/tools/receipt-helper.ts check 同 task/receipt --json，记真实 exit/errors/warnings；读交付 frontmatter（status/owner/verified_against）与十节，逐路径对照变更文件，检查命令/exit/原件/未验证与自报是否夸大。最终仅能 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED 三选一，## Review conclusion 首行严格“结论 —— 一句理由”；全部原 C1–C6 有独立证据且只余原范围外限制才可建议 ACCEPTED_WITH_LIMITATION，具体缺口给带文件行/命令的 Findings 并 CHANGES_REQUESTED，无法读/复核给 BLOCKED，不得写无条件 ACCEPTED 或 ACCEPTED_WITH_UNVERIFIED。不得写 B4/C3/C5/C6 通过，不得说真实签名/预算/授权通过，不自行采纳/gate/触发其它任务。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C6-delivery-and-verdict.md。

- Evidence: 待独立审计席按本项要求新建 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C6-delivery-and-verdict.md；当前未生成，不算已验。

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线、被审对象与只读边界。以 lead 签收本审计包/书时 main 的 setup baseline 为准；作者起草时 main=7e1b7fdf1541f7924f6694a4afa923a18a83d1e7，tree=d1e9abad3fbccb4a0fad123c9963a5a782c3487f。审阅起点读回本 AUD task/book、E4 原 task/book、D 的交付回执与 E3 已采纳记录（docs/engineering/review/审查-PF-CLI-LOOP-01-2026-12-23.md）。被审对象固定是 branch pf-planner-intake-01 @ D=87c66f971f34d49e9d0c07626e63648beab9f90a，唯一父 S=9e676323973c41ea10025dcb8c2ed3b05cb88b03（D tree=103c541f3f59fa81c5607d5a0b0407db48dc9f0e）；在 D 读回 git show -s --format="%H %P %s" 与 rev-parse D^{tree}，核 .worktrees/pf-planner-intake-01 的 HEAD 恰 D 且 tracked 工作树 clean。不得改 D、checkout/reset/stash/新建 worktree 或改 main 实现；无法定位 D、父关系、干净只读工作树或允许写路径时记 BLOCKED。只写本 AUD 的 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/** 与 docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01-AUD.md；审阅前后记录 main 与 D worktree 的 HEAD/status。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C1-scope-and-baseline.md。 | 待审计席按本项 evidence 路径产出 |
| C2 | E4 CLI、显式 snapshot 合同与来源诚实。逐条读 D 的 src/cli.ts、src/commands/planner-intake.ts、src/core/planner-intake.ts、tests/planner-intake.test.ts，并在 D worktree 实跑。核 node src/cli.ts planner intake --snapshot=<file> [--json] 及 help/usage 只读该显式 JSON，仅输出 stdout/stderr；不读其它外部状态，不调模型/网络/宿主。缺 snapshot、未知 flag、非普通文件/不可读、坏 JSON、错误顶层或字段类型、非法 hex 等输入错 exit2 无 stack；合法 snapshot 即使 blocked 也 exit0 且给出 state/reasons。对 requirements、approval、plan、batch、forks 五类输入逐类核 schemaVersion=1 合同：requirements 每项 id/text/sourceRef 非空且 id 不重复；approval.reference 非空字符串、approvedPlanSha256 为 64 位小写 hex；plan.id 非空、sha256 为 64 位小写 hex；batch 每项 id 不重复、requirementId、planSha256；forks 每项 id 不重复、parentPlanSha256、sha256 且可空数组。明确区分缺字段/类型错/非法 hex 等输入错 exit2 与字段存在但语义空洞→blocked（如 requirements 空、reference 空、batch 空）；重复 id 按 lead 派此审计时明示的裁定视为语义 blocked、exit0，不按 C4 的泛称重复 id 再要求 exit2。输出必须恒有 authority=advisory-reference-only、ownerConfirmationVerified=false、budgetAuthorized=false（及 mainPlanPreserved）等诚实语义；caller 的 reference 仅引用，不得声称真实 owner 签名/审批或预算可用，不改 models.json/不读预算。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C2-cli-and-contract.md。 | 待审计席按本项 evidence 路径产出 |
| C3 | 确定性投影规则、READY 条件与可定位原因。以原 E4 C3 为唯一判据，亲自使用自建临时 snapshot（不照抄 builder 日志）独立重导：一致正例 READY；空 requirements；approval.reference 字段缺失 vs 存在空白；approval.approvedPlanSha256 与 plan.sha256 不等；batch 空、未知 requirement、batch plan 不等（与 approval 不等分别隔离）；fork parent 不等；requirements/batch/forks 各自重复 id；非法 hex/schema 错；空 forks 可 READY。所有必要条件缺一即 state=blocked 且有稳定 reason，逐项 batchChecks/forkChecks 给出对应项；只改一个摘要只翻转相应决定；同输入重复调用（含跨独立 Node）同字节、排序确定。重复 id 按 lead 裁定为 blocked exit0。mainPlanPreserved（或等价）=true 只据只读不写文件，不能把 READY 说成真实 owner 批准或预算可用。报告实际 reason codes/状态/输入边界；不以 builder 测试名或回执替代。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C3-projection-rules.md。 | 待审计席按本项 evidence 路径产出 |
| C4 | 只读快照、无副作用与错误边界。读 D 的 source/command/imports 证明无写、锁、临时残留、进程、网络、预算/models.json 或 ~/ 及他项目读取；用 /private/tmp 自建唯一目录的临时 snapshot 覆盖 READY/blocked 的 --json 与 human 调用、缺文件、坏 JSON、类型错和重复 id（blocked exit0），比较调用前后 snapshot bytes/sha256、mtime、目录条目以及 worktree status/diff 不变。确认无隐藏写（cache/log/锁）；错误 exit2 无 stack；blocked 仍 exit0 且 stdout JSON/human 显式 state=blocked 与 reasons，不隐藏；authority/ownerConfirmationVerified/budgetAuthorized/mainPlanPreserved 不能被 caller 额外字段翻转。无真实 owner 确认/签名、真实预算/模型/plan 执行/fork 写回。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C4-readonly-and-errors.md。 | 待审计席按本项 evidence 路径产出 |
| C5 | 离线测试红绿与独立实跑。读 tests/planner-intake.test.ts 全部用例/断言，确认至少 16 个（builder 报 28，须独立数）并覆盖原 C5：READY 正例、空 requirements、缺/空 approval.reference、approval-plan mismatch、batch 空/未知 requirement/摘要错/重复、forks 空/合法/父错/重复/非法 sha、单摘要改变互不串扰、重复调用同字节、snapshot 字节不变、exit2 缺/坏 JSON/类型错无 stack、help/usage/--json/human。亲自在 D worktree 运行 node --test tests/planner-intake.test.ts、npm run typecheck、npm run docs:check，记 cwd/完整 argv/真实 exit/counts/duration。读 red-before-green.log 与 targeted-tests.log 的旧先红→后绿记录，评估其能证明什么；不能独立复演历史时机/来源则如实写限制，不伪造复现。npm run check 必须按 OP-008 先查无其它全量 check/相关测试进程并协调独占；若不能证明独占或只得到重叠结果，不得称通过，只列未验证及影响；若实跑则独立记录 exit/tests/pass/fail/cancelled/skipped/todo/duration/wall 与前后进程证据，不照抄 builder 的 2459/2459。不得调真实模型/网络。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C5-tests-and-full-check.md。 | 待审计席按本项 evidence 路径产出 |
| C6 | 写集、交付回执、检查与三选一结论。在 D worktree 实跑 git -c core.quotePath=false diff --name-status --no-renames 9e676323973c41ea10025dcb8c2ed3b05cb88b03 87c66f971f34d49e9d0c07626e63648beab9f90a 和 git diff --check 同两点，核仅 26 个新增/修改路径且全属原 allowed_paths：src/core/planner-intake.ts、src/commands/planner-intake.ts、tests/planner-intake.test.ts、src/cli.ts、E4 evidence/**、交付-PF-PLANNER-INTAKE-01.md；src/cli.ts 仅本命令小改，核无 E3/cli-loop、旧任务/评审/账本/配置/其它任务改动，无新依赖/符号链接/二进制，D 单父 S。于 D worktree 实跑 task validate、node src/cli.ts check-return --task=docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json --receipt=docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01.md --base=9e676323973c41ea10025dcb8c2ed3b05cb88b03 --json、node src/tools/receipt-helper.ts check 同 task/receipt --json，记真实 exit/errors/warnings；读交付 frontmatter（status/owner/verified_against）与十节，逐路径对照变更文件，检查命令/exit/原件/未验证与自报是否夸大。最终仅能 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED 三选一，## Review conclusion 首行严格“结论 —— 一句理由”；全部原 C1–C6 有独立证据且只余原范围外限制才可建议 ACCEPTED_WITH_LIMITATION，具体缺口给带文件行/命令的 Findings 并 CHANGES_REQUESTED，无法读/复核给 BLOCKED，不得写无条件 ACCEPTED 或 ACCEPTED_WITH_UNVERIFIED。不得写 B4/C3/C5/C6 通过，不得说真实签名/预算/授权通过，不自行采纳/gate/触发其它任务。证据 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/C6-delivery-and-verdict.md。 | 待审计席按本项 evidence 路径产出 |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: auditor 只读 D worktree 与 main；只允许写 main 的 docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01-AUD.md 与 docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/**；不得改 D/main 源码、旧 E4 回执/证据、别的 R2 审计文件。
- Transactions and side effects: 不运行真实请求，不写 D/快照/配置/账本；自建临时 snapshot 仅在 /private/tmp 唯一目录，并记录/清理；只读 CLI 运行前后字节和目录不变。
- Idempotency and concurrency: 同输入重复调用同字节（跨独立 Node），核对重复 id 是 blocked exit0；不得并发跑全量 check，按 OP-008 独占并记录进程证据。
- Rejection paths: 输入/schema 错 exit2 无 stack；语义空洞与 lead 裁定的重复 id 为 blocked exit0；D/父/工作树不可读或越界则写 BLOCKED/CHANGES_REQUESTED，不伪造通过。
- Red lines: 逐项遵循下方 Red lines；不得无条件 ACCEPTED；结论不得扩为 B4/C3/C5/C6 或真实 owner 签名/预算通过。

## Experience

### Search record

2026-12-23 本仓 cwd 只读执行 node src/cli.ts lesson suggest --include-kit --role=auditor --tag=边界/门禁/证据/只读/幂等 --limit=5 --json，均 exit0；operator.state=ok entries=12，项目台账无直接命中，kit.state=unavailable（通用经验目录不存在，未检索，不能称无匹配）。选用 OP-005/OP-008；其余不采用。

### OP-005 (hit: operator; tag 边界)

- Rule: 文档检查器先做“配置单一来源 + 初始化自洽 + 输入错误与内容错误分离 + 链接检查先剥代码块与行内代码”的最小闭环，章节/生成物/例外检查按真实痛点后补，并明确写出当前子集边界。
- Why: E4 正有 schema 输入错 exit2 与语义空洞/重复 id blocked exit0 的边界；审计须亲测五类输入和语义边界、逐项 checks，不能把 blocked 错判通过。
- Evidence: operator ledger OP-005；2026-12-23 lesson suggest --role=auditor --tag=边界 --limit=5 --json

### OP-008 (hit: operator; tag 门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 要独立跑 npm run check；须确认独占/无重叠并记录真实 exit/counts，不能照抄 builder 的 2459/2459。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --role=auditor --tag=门禁 --limit=5 --json

### Rejected

- OP-012: 预算 reserve/begin 的通用实现经验；本审计只读离线，不改代码。
- OP-004: 托管块幂等合并是写入实现经验；本审计不修改产物。
- OP-006: doc_impact 是产品/文档实现；审计不新增 E4 门槛。

## Document impact

- Note: 仅新增本独立只读审计证据与审计回执；不改实现、测试、原 E4 任务/书/回执/旧证据、产品文档、配置或其它审计。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只有本 AUD allowed_paths 可写；D worktree、main 源码/测试/旧证据/任务/账本及别的审计席文件只读。
- [ ] 必须自己运行命令、读回源码并保存真实 exit；builder 的 START/PASS 或回执不是独立证据，退出码不得被管道吞。
- [ ] 重复 id 按 lead 明示裁定是语义 blocked exit0；不能把它改判成需 exit2 的契约冲突，也不能允许 READY。
- [ ] 不修改任何快照、不修改被审 D/main；临时测试只用 /private/tmp 自建唯一目录并按需清理隔离资源，不触碰真实生产/共享配置。
- [ ] 结论三选一；不得无条件 ACCEPTED；不得写 B4/C3/C5/C6 或真实签名/预算通过。
- [ ] 全量 check 必须独占；没有独占证据不写绿色通过。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 在 D worktree 实跑 task validate、check-return --base=S、receipt-helper check、typecheck、docs:check、git diff --check；记真实 cwd/argv/exit/errors/warnings。
- Unit/integration: 在 D worktree 实跑 node --test tests/planner-intake.test.ts 并记录 exit/tests/pass/fail/skipped/duration；逐项独立临时 CLI 正反例；full check 必须独占（否则未验证）。
- Negative cases: 亲自验缺 snapshot/未知 flag/坏 JSON/错类型/非法 hex 等 exit2 无 stack；重复 id blocked exit0；空 requirements/reference/batch 等 blocked 且有稳定 reasons，不伪 READY。
- Unverified: 真实 owner 签名/approval、真实预算/模型/宿主、安全证明和历史红测环境不可复现等必须如实写；未独占 full check 不能写通过。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: medium
- Basis: 只读审 D 对 S 的26文件交付；亲自读源码、构造并复验五类输入/错误/字节不变/重复 id blocked、跑定向/typecheck/docs:check/独占 full check，核写集、check-return、回执与受限结论；不调模型。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否签收并在 docs/engineering/tasks 提交本独立只读审计任务包/任务书，派独立 auditor 审计 E4 D=87c66f971f34d49e9d0c07626e63648beab9f90a？
- options: （A）签收并派独立 auditor；（B）先修订本审计包/书再签。
- recommendation: A：E4 已交付待独立验，范围固定为 D 对父 S，结论仅三选一交 lead；不预设通过。
- consequence: 只可派只读审计；不得据本草案先判 E4 通过，不自动触发 merge/gate/B4/C3/C5/C6 或真实签名/预算。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-PLANNER-INTAKE-01-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
