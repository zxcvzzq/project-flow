---
title: "E3 PF-CLI-LOOP-01-AUD 独立只读验收：有界离线 loop、五类证据、幂等重启与边界"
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
verified_against: 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6
authoring:
  seat: Astra
  output_ref: astra-01/PF-CLI-LOOP-01-AUD/v1
  content_sha256: 66194b5d15c373c0538395bef3e1ed5a083ec989eab7bab4536f5e1ee46dc46c
---

# Task book · PF-CLI-LOOP-01-AUD E3 PF-CLI-LOOP-01 独立只读验收：有界离线 loop、五类证据、幂等重启与边界

> 本文件是独立只读验收任务，不是返修任务。被审对象是 branch `pf-cli-loop-01` @ D=`96125d7d2cd35189a711130bd535787eee13fd5d`（父 S=`b6da5ccca559b980dc4d7f89508accc60420c029`），不是 main 的源码；builder 的 DONE 回执只作被审 claim，不是审席通过。结论仅供 lead，不自动触发 E4。


## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-CLI-LOOP-01-AUD.md, docs/engineering/evidence/PF-CLI-LOOP-01-AUD/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-CLI-LOOP-01/**, docs/engineering/tasks/PF-CLI-LOOP-01.task.json, docs/engineering/tasks/任务书-PF-CLI-LOOP-01.md, docs/engineering/tasks/交付-PF-CLI-LOOP-01.md, docs/engineering/tasks/PF-CLI-LOOP-01-AUD.task.json, docs/engineering/tasks/任务书-PF-CLI-LOOP-01-AUD.md, docs/engineering/tasks/PF-PLANNER-INTAKE-01.task.json, docs/engineering/tasks/任务书-PF-PLANNER-INTAKE-01.md, docs/engineering/evidence/PF-PLANNER-INTAKE-01/**, docs/engineering/tasks/PF-TOKEN-02-EVAL-01-R2.task.json, docs/engineering/tasks/任务书-PF-TOKEN-02-EVAL-01-R2.md, docs/engineering/plans/PF-TOKEN-02-EVAL-01-R2/**, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json
- Risk: L3

### Required reading

- AGENTS.md (角色、写入边界与硬规则)
- skills/project-flow-auditor/SKILL.md (审计结论/证据/回执格式和只读职责)
- docs/engineering/tasks/PF-CLI-LOOP-01.task.json (原 E3 合同 C1–C6、allowed/forbidden 与 delivery)
- docs/engineering/tasks/任务书-PF-CLI-LOOP-01.md (原 E3 正式任务书)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness-2026-12-23.md (E3/E4 前件、历史缺口与诚实边界)
- docs/engineering/plans/next-phase-20261222/e3e4-old-definition-search-2026-12-23.md (E3/E4 只有旧目标句、无旧正式原件的来源边界)
- docs/engineering/plans/next-phase-20261222/LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md (负责人功能优先与本轮范围)
- docs/engineering/tasks/PF-READY-01-CLOSEOUT-01.task.json (近期已采纳只读审计包的格式参照，不是 E3 判据)
- docs/engineering/tasks/任务书-PF-READY-01-CLOSEOUT-01.md (近期独立验收任务书样张)
- docs/engineering/evidence/PF-READY-01-CLOSEOUT-01/verdict-and-independence.md (只读审计的结论与独立性写法参照)
- src/commands/check-return.ts (回执检查的现行只读定义)
- src/cli.ts (main 基线入口 help/parse；被审行为以 D 版本为准，不改文件)

## Goals and non-goals

### Goal

对 E3 PF-CLI-LOOP-01 的已交付分支 D=96125d7d2cd35189a711130bd535787eee13fd5d（父 S=b6da5ccca559b980dc4d7f89508accc60420c029）做独立只读验收：在 D 与 S 的 diff 上逐条核原任务 C1–C6 设计判据，亲自读源码、重跑定向测试/检查、以临时 journal 复验真实 CLI、五类证据、append-only/幂等/重启无重复派单和禁止路径；不能把 builder 自报或 DONE 回执当通过。只写本 AUD 的证据与回执，不改 D/main 实现；三选一独立结论交 lead。E4 尚未派工，B4 R2 正在执行且不属本审计范围，不调用真实模型/宿主或 R2。

### Non-goals

- 不改实现/测试/原任务/旧证据或任何被审文件；不以本审计返修代码或修改 D。
- 不审 E4、B4/R2、C3/C5/C6、真实模型/宿主/网络/凭据/真实审计身份，不为这些范围新增门槛；不宣称 E3 正式采纳或 gate。
- 不 commit/push/gate，不创建 worktree/checkout/reset/stash，不写 main 源码；不调用 ops-r2-run 或任何真实请求。

## Work items

### C1. 基线、被审对象与只读边界。审阅起点以 lead 在 main 上提交本任务包/任务书的 setup baseline 为准（作者起草时 main=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6，tree=f34d01e66d19ea3d84b694b3b6343845ac90c47c）；读回 task/book、原 PF-CLI-LOOP-01 合同（docs/engineering/tasks/PF-CLI-LOOP-01.task.json 与任务书）及仓库规则。固定被审对象是 branch pf-cli-loop-01 的 D=96125d7d2cd35189a711130bd535787eee13fd5d（commit 父 S=b6da5ccca559b980dc4d7f89508accc60420c029，单父），不是 main 的源码；从 D 读回提交说明与 git show -s --format='%H %P %s'，核 D 的树。检查 .worktrees/pf-cli-loop-01 的 HEAD 恰为 D 且 tracked 工作树 clean；若使用临时 detached worktree，必须由 lead 在审阅前准备为 D、记录 realpath，审计席不得 checkout/reset/stash/新建 worktree 或改 D。读 D 的交付回执 docs/engineering/tasks/交付-PF-CLI-LOOP-01.md（frontmatter status、owner、verified_against=S）与 builder 的 C1–C6.md/日志；这些只是被审 claim，不是独立采纳。无法定位 D、父关系或干净只读工作树时，记 BLOCKED 并写缺项；不得用 main 当前实现替代 D。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/baseline-and-scope.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01-AUD/baseline-and-scope.md`

### C2. 原 C1 的真实行为、CLI 契约与无副作用边界。以 D 源码和实际命令独立复验，不以 builder 回执代替：在 D 的只读工作树查 node src/cli.ts help 及各 usage，确认 flow loop init --journal=<file> --loop-id=<id> --task-id=<id> --builder=<id> --reviewer=<id> [--json]、record --journal=<file> --event=<file> [--json]、status --journal=<file> [--json] 确已注册且有可发现的用法。在 /private/tmp 自建临时目录（不写仓库）实跑 init 创建新 journal、record 只按一个显式事件文件追加、status 纯读回；builder/reviewer 为不同非空标签而不宣称身份认证。逐项试缺失参数、未知 flag、空 id、非法数字/坏 JSON、缺失 event 文件等至少各类，记录实际 exit code、stderr/stdout、是否结构化错误且无 stack、以及失败前后文件不存在/字节相同。检查 D 的 import/调用图和运行行为：loop 不接 run.ts/managed-job/job-supervisor/预算/run-evidence/run-continue/E1 admission，不 spawn 子进程或 worker、不联网、不调用模型/宿主、不改其他既有 CLI 退出码；新 CLI 之外的副作用只可有显式 journal 文件。若有无法实际触发的边界，记 UNVERIFIED 而非凭源码猜过。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c1-cli-and-boundaries.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c1-cli-and-boundaries.md`

### C3. 原 C2 的显式事件合同与五类证据独立。读 D 的 src/core/cli-loop.ts、src/commands/cli-loop.ts、tests/cli-loop.test.ts 及 CLI 输出，逐类核 schemaVersion、eventId、kind、sourceRef 与必需字段：process_exit（exitCode 允许 null，不得从任何其他事件推断）、delivery_received（有 receiptRef）、mechanical_check（pass|fail 与理由/来源）、review_opinion（reviewer 必须等于 init 的 reviewer，opinion=accepted|changes_requested）和 requester_receipt（显式 Dot/requester 确认引用，不得从 accepted/其他事件推断）。检查 observedAt 为合同定义的合法 ISO-8601 或 null（D 自决采用带时区严格格式，需与公开合同/测试一致）、不得由时钟生成/猜出，sourceRef 不可省略。用实跑或测试确认 status 的 evidence 区五类各自独立：见到时给出该类的 eventId/sourceRef 及必要事实；未见时 present:false 且有缺失原因/值 null；任一 true/false 不跨类代填（尤其 accepted 不推出 requester_receipt，process_exit 不与 receipt 合并）。检查错误 reviewer、错误 opinion、缺必需引用、未知 kind、非法 observedAt 等拒收且不改 journal；字段名如与原文微调须兼容语义并有文档/测试证明。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c2-five-evidence.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c2-five-evidence.md`

### C4. 原 C3 的有界状态机与一次收件→独审→退修闭环。逐转移读 D 源码并用临时 journal 实跑（从 init 开始，不用预置成品状态代替）：init→awaiting_delivery；delivery_received→awaiting_mechanical；mechanical_check pass→awaiting_review 且恰发一次 review dispatch，fail→blocked 且不发 review；review_opinion accepted→awaiting_requester_receipt，changes_requested→returned_for_revision 且恰发一次 rework dispatch；有界一轮后不得再 review/再次 rework，对终态候选的新非重复事件应 exit2 且 journal 字节不变。专门验证 requester_receipt 只在 accepted 路径且 process_exit 已存在时→closed；无 process_exit 时不能伪造 closed：按 D 公开合同实测其拒绝/错误行为并确认不写 journal、状态仍如实显示 missingFields/reason，不能只看成功退出；随后按合同顺序补 process_exit 和 requester_receipt 后应 closed（若实现只保持未收口须与合同一致）。process_exit 可在任何未终态阶段记录为事实而不改阶段，不能从 accepted/exitCode/时间推断。检查乱序 kind、重复 kind、非法 review、终态候选新事件均 exit2 且不写、稳定原因 code 与 missingFields 存在，不能以退出0冒充语义通过；核 dispatch 的确定性 id、恰一次、status 只展示已发过。记录每场景原命令/exit/状态与字节比较。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c3-state-machine.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c3-state-machine.md`

### C5. 原 C4–C5 的持久化、幂等、重启不重复派单与实际测试。源码+行为核 journal 是文件上的 append-only JSONL：init 用 exclusive create 不覆盖已有；record 拒绝坏行/坏状态且不截断、修复或重置。用独立 Node CLI 进程和临时 journal 做字节级前后对比：有效 record 只追加自己的记录；同 eventId 同内容跨两个独立 Node 调用/重启幂等（退出语义、无追加、无新 dispatch、字节相同）；同 eventId 不同内容 exit2 无写；重启后 status/record 不产生重复 review/rework；重放/非触发事件不重复 dispatch。检查 review/rework 确定性 id（D 实际采用者，记录在案）只在触发转移时各出现一次；status 后不改文件、不造 dispatch。坏 journal、冲突、IO 失败 fail-closed exit2 无 stack 且不创建替身/继续。读并独立执行 D 的 node --test tests/cli-loop.test.ts（要求实际 ≥18 tests；记录 exit/tests/pass/fail/cancelled/skipped/todo/duration/cwd/关键输出），再实跑 npm run typecheck、npm run docs:check、npm run check（全量 check 须确认独占、无重复 check 进程，遵循 OP-008；记录实际 exit、测试计数、耗时或中断；若环境不足记 UNVERIFIED 而非照抄 builder）。读红→绿证据并与测试文件/运行结果交叉核对，不能只信数字；核 receipt 的自报与实测差异。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c4-persistence-and-tests.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c4-persistence-and-tests.md`

### C6. 原 C6 的范围、禁止边界、交付文档与独立裁决。只读运行 git -c core.quotePath=false diff --name-status --no-renames b6da5ccca559b980dc4d7f89508accc60420c029 96125d7d2cd35189a711130bd535787eee13fd5d，逐路径对照原 E3 allowed_paths：只可有 src/core/cli-loop.ts、src/commands/cli-loop.ts、src/cli.ts、tests/cli-loop.test.ts、docs/engineering/evidence/PF-CLI-LOOP-01/**、docs/engineering/tasks/交付-PF-CLI-LOOP-01.md；核 git diff --check b6da5ccca559b980dc4d7f89508accc60420c029 96125d7d2cd35189a711130bd535787eee13fd5d exit0、无新依赖/符号链接/二进制、无 run.ts/managed-job/job-supervisor/预算/run-evidence/run-continue core 等价模块改动、无旧任务/评审/账本/配置或 E4 文件改动；核提交单父 S 且没有越界 worktree 变更。按 D 的脚本/帮助实跑 node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-LOOP-01.task.json --json、原任务的 check-return（--base=b6da5ccca559b980dc4d7f89508accc60420c029）与 receipt-helper check 及实际 argv，记录真实 exit 与关键输出；逐节核十节回执、变更文件、命令/exit/原件/未验证、自决/需人复核/经验与需求状态，不把 DONE 当 ACCEPTED。只写 allowed_paths 的本 AUD 证据和回执，审阅前后记录 main 的 HEAD/status 与隔离 worktree HEAD/status；不改 D、源码、测试、原任务/旧证据；不 checkout/reset/stash/commit/push/gate，不调用 E4、B4/R2、真实模型/宿主/网络。回执用 output_schema 的 14 节，## Review conclusion 首行必须严格三选一：ACCEPTED_WITH_LIMITATION —— <理由> / CHANGES_REQUESTED —— <理由> / BLOCKED —— <理由>（不得写无条件 ACCEPTED）；逐条 C1–C6 给 met/not met/unverified 与可定位 Findings、未验证，具体原判据缺口用 CHANGES_REQUESTED，缺对象不可复核用 BLOCKED，全部原 C1–C6 有独立证据且仅余范围外限制才可 ACCEPTED_WITH_LIMITATION。写独立性记录与只读证明，结论仅供 lead 审阅，不自行改变任务状态或触发 E4。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/scope-delivery-and-verdict.md。

- Evidence: `docs/engineering/evidence/PF-CLI-LOOP-01-AUD/scope-delivery-and-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线、被审对象与只读边界。审阅起点以 lead 在 main 上提交本任务包/任务书的 setup baseline 为准（作者起草时 main=1aeedd0349a19402cb3e3c2d45ce3dc045fd9ff6，tree=f34d01e66d19ea3d84b694b3b6343845ac90c47c）；读回 task/book、原 PF-CLI-LOOP-01 合同（docs/engineering/tasks/PF-CLI-LOOP-01.task.json 与任务书）及仓库规则。固定被审对象是 branch pf-cli-loop-01 的 D=96125d7d2cd35189a711130bd535787eee13fd5d（commit 父 S=b6da5ccca559b980dc4d7f89508accc60420c029，单父），不是 main 的源码；从 D 读回提交说明与 git show -s --format='%H %P %s'，核 D 的树。检查 .worktrees/pf-cli-loop-01 的 HEAD 恰为 D 且 tracked 工作树 clean；若使用临时 detached worktree，必须由 lead 在审阅前准备为 D、记录 realpath，审计席不得 checkout/reset/stash/新建 worktree 或改 D。读 D 的交付回执 docs/engineering/tasks/交付-PF-CLI-LOOP-01.md（frontmatter status、owner、verified_against=S）与 builder 的 C1–C6.md/日志；这些只是被审 claim，不是独立采纳。无法定位 D、父关系或干净只读工作树时，记 BLOCKED 并写缺项；不得用 main 当前实现替代 D。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/baseline-and-scope.md。 | docs/engineering/evidence/PF-CLI-LOOP-01-AUD/baseline-and-scope.md |
| C2 | 原 C1 的真实行为、CLI 契约与无副作用边界。以 D 源码和实际命令独立复验，不以 builder 回执代替：在 D 的只读工作树查 node src/cli.ts help 及各 usage，确认 flow loop init --journal=<file> --loop-id=<id> --task-id=<id> --builder=<id> --reviewer=<id> [--json]、record --journal=<file> --event=<file> [--json]、status --journal=<file> [--json] 确已注册且有可发现的用法。在 /private/tmp 自建临时目录（不写仓库）实跑 init 创建新 journal、record 只按一个显式事件文件追加、status 纯读回；builder/reviewer 为不同非空标签而不宣称身份认证。逐项试缺失参数、未知 flag、空 id、非法数字/坏 JSON、缺失 event 文件等至少各类，记录实际 exit code、stderr/stdout、是否结构化错误且无 stack、以及失败前后文件不存在/字节相同。检查 D 的 import/调用图和运行行为：loop 不接 run.ts/managed-job/job-supervisor/预算/run-evidence/run-continue/E1 admission，不 spawn 子进程或 worker、不联网、不调用模型/宿主、不改其他既有 CLI 退出码；新 CLI 之外的副作用只可有显式 journal 文件。若有无法实际触发的边界，记 UNVERIFIED 而非凭源码猜过。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c1-cli-and-boundaries.md。 | docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c1-cli-and-boundaries.md |
| C3 | 原 C2 的显式事件合同与五类证据独立。读 D 的 src/core/cli-loop.ts、src/commands/cli-loop.ts、tests/cli-loop.test.ts 及 CLI 输出，逐类核 schemaVersion、eventId、kind、sourceRef 与必需字段：process_exit（exitCode 允许 null，不得从任何其他事件推断）、delivery_received（有 receiptRef）、mechanical_check（pass\|fail 与理由/来源）、review_opinion（reviewer 必须等于 init 的 reviewer，opinion=accepted\|changes_requested）和 requester_receipt（显式 Dot/requester 确认引用，不得从 accepted/其他事件推断）。检查 observedAt 只可为合法带时区 ISO-8601 或 null、不得由时钟生成/猜出，sourceRef 不可省略。用实跑或测试确认 status 的 evidence 区五类各自独立：见到时给出该类的 eventId/sourceRef 及必要事实；未见时 present:false 且有缺失原因/值 null；任一 true/false 不跨类代填（尤其 accepted 不推出 requester_receipt，process_exit 不与 receipt 合并）。检查错误 reviewer、错误 opinion、缺必需引用、未知 kind、非法 observedAt 等拒收且不改 journal；字段名如与原文微调须兼容语义并有文档/测试证明。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c2-five-evidence.md。 | docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c2-five-evidence.md |
| C4 | 原 C3 的有界状态机与一次收件→独审→退修闭环。逐转移读 D 源码并用临时 journal 实跑（从 init 开始，不用预置成品状态代替）：init→awaiting_delivery；delivery_received→awaiting_mechanical；mechanical_check pass→awaiting_review 且恰发一次 review dispatch，fail→blocked 且不发 review；review_opinion accepted→awaiting_requester_receipt，changes_requested→returned_for_revision 且恰发一次 rework dispatch；有界一轮后不得再 review/再次 rework，对终态候选的新非重复事件应 exit2 且 journal 字节不变。专门验证 requester_receipt 只在 accepted 路径且 process_exit 已存在时→closed；无 process_exit 时不能伪造 closed（必须 exit2、无写入、缺失字段如实显示，再按顺序补 process_exit 和 requester_receipt 后应 closed 或按合同说明）；process_exit 可在任何未终态阶段记录为事实而不改阶段，不能从 accepted/exitCode/时间推断。检查乱序 kind、重复 kind、非法 review、终态候选新事件均 exit2 且不写、稳定原因 code 与 missingFields 存在，不能以退出0冒充语义通过；核 dispatch 的确定性 id、恰一次、status 只展示已发过。记录每场景原命令/exit/状态与字节比较。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c3-state-machine.md。 | docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c3-state-machine.md |
| C5 | 原 C4–C5 的持久化、幂等、重启不重复派单与实际测试。源码+行为核 journal 是文件上的 append-only JSONL：init 用 exclusive create 不覆盖已有；record 拒绝坏行/坏状态且不截断、修复或重置。用独立 Node CLI 进程和临时 journal 做字节级前后对比：有效 record 只追加自己的记录；同 eventId 同内容跨两个独立 Node 调用/重启幂等（退出语义、无追加、无新 dispatch、字节相同）；同 eventId 不同内容 exit2 无写；重启后 status/record 不产生重复 review/rework；重放/非触发事件不重复 dispatch。检查 review/rework 确定性 id（D 实际采用者，记录在案）只在触发转移时各出现一次；status 后不改文件、不造 dispatch。坏 journal、冲突、IO 失败 fail-closed exit2 无 stack 且不创建替身/继续。读并独立执行 D 的 node --test tests/cli-loop.test.ts（要求实际 ≥18 tests；记录 exit/tests/pass/fail/cancelled/skipped/todo/duration/cwd/关键输出），再实跑 npm run typecheck、npm run docs:check、npm run check（全量 check 须确认独占、无重复 check 进程，遵循 OP-008；记录实际 exit、测试计数、耗时或中断；若环境不足记 UNVERIFIED 而非照抄 builder）。读红→绿证据并与测试文件/运行结果交叉核对，不能只信数字；核 receipt 的自报与实测差异。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c4-persistence-and-tests.md。 | docs/engineering/evidence/PF-CLI-LOOP-01-AUD/c4-persistence-and-tests.md |
| C6 | 原 C6 的范围、禁止边界、交付文档与独立裁决。只读运行 git -c core.quotePath=false diff --name-status --no-renames b6da5ccca559b980dc4d7f89508accc60420c029 96125d7d2cd35189a711130bd535787eee13fd5d，逐路径对照原 E3 allowed_paths：只可有 src/core/cli-loop.ts、src/commands/cli-loop.ts、src/cli.ts、tests/cli-loop.test.ts、docs/engineering/evidence/PF-CLI-LOOP-01/**、docs/engineering/tasks/交付-PF-CLI-LOOP-01.md；核 git diff --check b6da5ccca559b980dc4d7f89508accc60420c029 96125d7d2cd35189a711130bd535787eee13fd5d exit0、无新依赖/符号链接/二进制、无 run.ts/managed-job/job-supervisor/预算/run-evidence/run-continue core 等价模块改动、无旧任务/评审/账本/配置或 E4 文件改动；核提交单父 S 且没有越界 worktree 变更。按 D 的脚本/帮助实跑 node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-LOOP-01.task.json --json、原任务的 check-return（--base=b6da5ccca559b980dc4d7f89508accc60420c029）与 receipt-helper check 及实际 argv，记录真实 exit 与关键输出；逐节核十节回执、变更文件、命令/exit/原件/未验证、自决/需人复核/经验与需求状态，不把 DONE 当 ACCEPTED。只写 allowed_paths 的本 AUD 证据和回执，审阅前后记录 main 的 HEAD/status 与隔离 worktree HEAD/status；不改 D、源码、测试、原任务/旧证据；不 checkout/reset/stash/commit/push/gate，不调用 E4、B4/R2、真实模型/宿主/网络。回执用 output_schema 的 14 节，## Review conclusion 首行必须严格三选一：ACCEPTED_WITH_LIMITATION —— <理由> / CHANGES_REQUESTED —— <理由> / BLOCKED —— <理由>（不得写无条件 ACCEPTED）；逐条 C1–C6 给 met/not met/unverified 与可定位 Findings、未验证，具体原判据缺口用 CHANGES_REQUESTED，缺对象不可复核用 BLOCKED，全部原 C1–C6 有独立证据且仅余范围外限制才可 ACCEPTED_WITH_LIMITATION。写独立性记录与只读证明，结论仅供 lead 审阅，不自行改变任务状态或触发 E4。证据 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/scope-delivery-and-verdict.md。 | docs/engineering/evidence/PF-CLI-LOOP-01-AUD/scope-delivery-and-verdict.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只写本审计的 docs/engineering/tasks/交付-PF-CLI-LOOP-01-AUD.md 与 docs/engineering/evidence/PF-CLI-LOOP-01-AUD/**；D worktree 和主仓源码/测试/旧证据/任务/账本只读。
- Transactions and side effects: 不修改被审 D/主仓实现、配置或旧证据；CLI 实验的 journal/event 只在 /private/tmp 自建唯一临时目录，失败不替身修复；汇总只写 AUD 证据。
- Idempotency and concurrency: 审计证据按固定路径写一次；不并发派工；重放/重启验证用独立 Node 进程但命令串行；全量 check 独占，按 OP-008 查重复进程。
- Rejection paths: D 不在、父/clean 不符或无法只读定位→BLOCKED 并写缺项；可复现原判据缺口→CHANGES_REQUESTED+定位 Finding；命令失败/中断原样记录，不把未跑叫通过。
- Red lines: 不改 D/不 checkout/reset/stash/commit/push/gate/建 worktree；不调用 E4、B4/R2、真实模型/宿主/网络；结论只可 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED。

## Experience

### Search record

2026-12-23 本仓 cwd 只读 lesson suggest --include-kit --role=auditor --tag=幂等 --limit=5 --json 与 --tag=门禁；exit0，operator.state=ok、entries=12，命中 OP-004、OP-008；project 无直接命中，kit.state=unavailable（目录不存在，未检索，不能称无匹配）。复合 tag 查询为空亦记录；仅借用其检查思路，不改 E3 判据。

### OP-004 (hit: operator; tag 幂等)

- Rule: 托管块要按条目做幂等合并（缺则补、全则一字不改），append-only 且覆盖开关不作用于它，并把新建/追加/未改动拆成不同结果返回，避免“文件在”被当成“内容全”。
- Why: 要求审计分别证明事件追加、同内容幂等、不同内容冲突、无写入和重启无重复派单，不能用文件存在或单次测试名代替。
- Evidence: operator ledger OP-004；2026-12-23 lesson suggest --include-kit --role=auditor --tag=幂等 --limit=5 --json

### OP-008 (hit: operator; tag 门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 审计要独立实跑 npm run check；须记录独占/重复进程与真实 exit，避免并发噪声误认回归或全绿。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=auditor --tag=门禁 --limit=5 --json

## Document impact

- Note: 仅新增本独立只读审计的证据和回执；不改实现、测试、原 E3 任务/书/回执/证据、旧评审/账本或产品文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写 allowed_paths；D 的 .worktrees/pf-cli-loop-01 与主仓源码/测试/旧证据/任务/账本仅只读。
- [ ] 必须自己运行命令与读回 D；不能以 DONE 回执、builder 日志、行号声明代替独立证据。退出码不得被管道吞。
- [ ] 不修改被审 D 或 main 基线；不得为通过改写 fixture、旧证据或 run/check 配置；临时测试只写 /private/tmp 自建唯一目录并及时清理隔离资源。
- [ ] 结论只能 ACCEPTED_WITH_LIMITATION / CHANGES_REQUESTED / BLOCKED 三选一；不得无条件 ACCEPTED；未验证必须如实。
- [ ] 当前 B4 R2 正在由 ops-r2-run 执行；不得读/写其运行证据、调用模型或干预其进程。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 在 main 审计任务提交后运行 node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-LOOP-01-AUD.task.json --json；在 D 的审阅根独立运行 npm run typecheck、npm run docs:check，逐项记 exit/count/duration/cwd。
- Unit/integration: 在 D 的审阅根独立实跑 node --test tests/cli-loop.test.ts（要求实际 ≥18 tests，记 exit/tests/pass/fail/cancelled/skipped/todo/duration）；按 C2–C5 用 /private/tmp 新临时 journal 实跑 init/record/status、五类证据、状态机、跨独立 Node 的幂等/重启与字节比较，再按独占条件实跑 npm run check。
- Negative cases: 逐项试缺失参数/未知 flag/空 id/坏 JSON/未知 kind/错误 reviewer/错误 opinion/坏 observedAt/乱序/终态新事件/无 process_exit 的 requester_receipt/同 eventId 不同内容/坏 journal/init 覆盖，记实际 exit2、结构化无 stack、字节未变；不得改 D。
- Unverified: 逐项列本席没跑/不能复核的对象；真实模型/网络/spawn/宿主、E4、B4/R2、C3/C5/C6 不在本审计范围，不是本 E3 判据缺口；builder 的过去退出码只能记其自报直到自己复跑。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: medium
- Basis: 只读审计 D=96125d7 对父 b6da5cc 的 25 文件交付；亲自读源码与证据、临时目录复现 CLI/状态机/幂等/重启、核字节与多例拒绝，独立跑定向测试/typecheck/docs:check/full check 与落回执。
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
- question: 是否签收并提交 PF-CLI-LOOP-01-AUD 到 main，然后派独立 auditor 只读审计 E3 的 D=96125d7d2cd35189a711130bd535787eee13fd5d？
- options: （A）签收并派独立 auditor；（B）要求先修订本审计包再签。
- recommendation: A：E3 已交付待独立验收，范围固定为只读 D 对父 S，结论仅三选一交 lead；不预设通过。
- consequence: 签收后才可派独立 auditor；E4 等 lead 看审计结论后另定，不自动派；不改动实现或旧证据。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-LOOP-01-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
