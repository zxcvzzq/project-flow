---
title: "C5 PF-REFRESH-PANEL-01 旧隔离真实刷新证据 closeout 审计：是否满足原目标、可否形成正式验收"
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
verified_against: 0c5b18c9607dc44e8eb486bfebaf0427755aa620
authoring:
  seat: Astra
  output_ref: astra-01/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/v1
  content_sha256: 014e90320ba5b068dc0fb09b1e751f426366011343bbb0c1498cd9faa851b8c0
---

# Task book · PF-REFRESH-PANEL-01-CLOSEOUT-AUD C5 PF-REFRESH-PANEL-01 旧隔离真实刷新证据 closeout 审计：是否满足原目标、可否形成正式验收

> 独立只读 closeout 审计，不重跑模型：审 /private/tmp/pf-c5-live.fuYXhG 的 2026-12-21 旧 C5 隔离刷新证据是否满足原 C5 目标。旧回执与 manifest 是 claim，不是正式采纳；审计只给 lead 建议，不自动 gate。
## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 0c5b18c9607dc44e8eb486bfebaf0427755aa620
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-REFRESH-PANEL-01-CLOSEOUT-AUD.md, docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/**
- Forbidden paths: .git/**, .worktrees/**, .scratch/**, src/**, tests/**, skills/**, scripts/**, plugin/**, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, docs/engineering/evidence/runs.jsonl, docs/engineering/evidence/index.json, docs/engineering/evidence/gate-latest.json, docs/engineering/evidence/PF-C5-GENUI-01/**, docs/engineering/evidence/PF-TOKEN-02-EVAL-01-R2-AUD/**, docs/engineering/evidence/PF-PLANNER-INTAKE-01-AUD/**, docs/engineering/evidence/PF-ROLEVIEW-WIRING-01/**, docs/engineering/evidence/PF-ROLEVIEW-WIRING-01-AUD/**, docs/engineering/tasks/PF-REFRESH-PANEL-01.task.json, docs/engineering/tasks/任务书-PF-REFRESH-PANEL-01.md, docs/engineering/tasks/交付-PF-REFRESH-PANEL-01.md, docs/engineering/tasks/PF-REFRESH-PANEL-01-CLOSEOUT-AUD.task.json, docs/engineering/tasks/任务书-PF-REFRESH-PANEL-01-CLOSEOUT-AUD.md, .flow.json, gate.json, package.json, package-lock.json, tsconfig.json, models.json, models.example.json
- Risk: L3

### Required reading

- AGENTS.md (角色、写入边界与硬规则)
- skills/project-flow-auditor/SKILL.md (审计结论/证据/回执格式与只读职责)
- docs/engineering/plans/next-phase-20261222/PLAN.md (§3.3 H.2 的 C5 依赖、验收、停止点（133–137 行）和顶部 2026-12-23 更正)
- docs/engineering/plans/next-phase-20261222/PROPOSAL.md (C5/刷新面板相关背景；原文不重新增门槛)
- docs/engineering/plans/next-phase-20261222/LEAD-DECISION-2026-12-23-functions-first.md (负责人“计划是为了功能”决定与真实评估不作为功能硬门)
- docs/engineering/plans/next-phase-20261222/e3e4-readiness-2026-12-23.md (C5 定义不是旧静态面板/GenUI任务)
- docs/engineering/review/审查-PF-ROLEVIEW-WIRING-01-2026-12-23.md (当前已验收功能与 C5 真实刷新下一步)
- /private/tmp/pf-c5-live.fuYXhG/C5-LIVE-REAL-REFRESH-RECEIPT.md (旧回执全文；是 claim，不是独立采纳)
- /private/tmp/pf-c5-live.fuYXhG/C5-LIVE-EVIDENCE-MANIFEST.json (manifest schema/conclusion/scopeNote/fileCount/files；待独立核)
- /private/tmp/pf-c5-live.fuYXhG/raw/live-refresh/evaluation.json (旧派生评估；不得代替独立重算)
- /private/tmp/pf-c5-live.fuYXhG/raw/live-refresh/session-analysis.json (旧派生会话分析；不得代替 raw JSONL)
- /private/tmp/pf-c5-live.fuYXhG/raw/session-snapshots/before-refresh-83a.jsonl (点击前原会话)
- /private/tmp/pf-c5-live.fuYXhG/raw/session-snapshots/after-refresh-83a.jsonl (点击后原会话)
- /private/tmp/pf-c5-live.fuYXhG/raw/live-refresh/refresh-final-spec.json (最终 panel:true spec)
- /private/tmp/pf-c5-live.fuYXhG/raw/budget-after-refresh-ledger.jsonl (真实刷新后的本地预算/usage账本)
- /private/tmp/pf-c5-live.fuYXhG/raw/reopen-after-refresh/summary.json (重开只读取证摘要)

## Goals and non-goals

### Goal

对 2026-12-21 的旧 C5 隔离真实刷新证据做独立只读 closeout 审计：它是否能证明 PLAN.md H.2（PF-REFRESH-PANEL-01）的原目标——真实模型经真实用户刷新动作重新取数并让已存在面板发生可见更新——以及能否作为正式的 C5 验收证据。只读 /private/tmp/pf-c5-live.fuYXhG 的 manifest、回执、raw session/ledger/screenshots、repo 原计划与当前 main；不重跑模型、不改旧证据、不签新功能任务。若证据足够，给 lead 一个带明确范围/限制的 ACCEPTED_WITH_LIMITATION 建议；若不足，指出最少缺口及是否需以 PF-REFRESH-PANEL-01 重跑。

### Non-goals

- 不重跑真实模型或重做刷新、不创建新的面板/新任务、不重签 PF-REFRESH-PANEL-01 或设置真实预算/窗口。
- 不修改旧证据/manifest/源码或把历史隔离证据复制成新事实；不以审计名义修复任何发现。
- 不审 B4/C6/C3/E4；不把 C5 接受写成这些通过或阶段总收口。

## Work items

### C1. 基线与 formal 资格的事实。读回当前 PLAN.md §3.3 H.2（133–137 行）的 C5 定义、依赖/验收/停止点及近期功能优先更正；确认这次要审的是旧隔离实测。核对旧 receipt 的结论/授权声明/“无正式任务包、非正式全项验收”限制、manifest 的 schema/root/conclusion/scopeNote/generatedAt/fileCount；对照 docs 中是否存在 prior 的 PF-REFRESH-PANEL-01 pre-registration/acceptance（线索列出实际搜索命令与结果，没找到只能称未找到，不能称从未存在）并记录。比较旧回执所述 main=8f407ca126759aa7aa967fe6e1c89d163f10081e 至当前 main 0c5b18c9607dc44e8eb486bfebaf0427755aa620 对 C5 相关实现的 diff（至少 src/core/project-status.ts、src/commands/project-status.ts、plugin/mcp-server.mjs、skills/project-flow/observatory/**）：若这些路径未改，说明旧真实证据仍适用于当前实现；若改了，记录变更文件/影响，不能默认仍适用。明确本审计是追溯 closeout：不得把无预登记改写成有预登记，不得把旧结论词直接当成已采纳。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C1-baseline-and-formal-status.md。

- Evidence: docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C1-baseline-and-formal-status.md

### C2. manifest 与哈希链独立重算。只读 /private/tmp/pf-c5-live.fuYXhG，逐项读 C5-LIVE-EVIDENCE-MANIFEST.json 的 files（收到 fileCount/列表数），对每项检查 safe 相对 path、可读、bytes 与 sha256 完全匹配；独立核 C5-LIVE-EVIDENCE-SHA256SUMS 的条目与 manifest 一致以及 C5-LIVE-RECEIPT.sha256 与 receipt 实际摘要有助确认，不把原始自报值当结论。保存一份可复算的验证摘要/差异表（总数/缺失/不匹配/未覆盖范围）。确认 manifest 排除自己、没有外部签名/可信时间戳；区分“清单内 95 件全匹配”和“根目录全部文件都被封存”（manifest 不含 logs、synthetic-root、dsh-home 等，不得声称全目录）；不得读/输出 dsh-home 的 credential 内容。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C2-manifest-chain.md。

- Evidence: docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C2-manifest-chain.md

### C3. 从 raw 会话/账本独立重建一次刷新链。自己 parse before/after 原 JSONL 并算主哈希/行数/前缀；验证 before/after 29→42 且前缀逐条一致、新增恰 1 个 turn 2、1 条 user/message（seq32，host [genui-action] refresh-pf-status），1 次新 tool/call（seq34，callId、mcp__project-flow__flow_project_status，args 只含原显式 root 数组、无 cursor/别的根），无新 render_ui/其它工具/重试，turn2 正常 completed；request/header model=deepseek-v4-flash/provider=deepseek-official（仅作为本地记录，不主张 served-model 证明）。独立核 tool result seq35 与 raw/live-refresh/refresh-tool-result.json / raw/after-B-status.json 的 asOf/snapshotId/项目内容，查明真正的数据 delta 与仅时间改动；记录新结果/旧结果的 snapshotId。读 budget-before/after 账本及 status 200/usage/charge 证据，说明一次用户刷新轮次实际有 req-0008、req-0010 两笔上游模型请求（工具步+最终答复）而非一次 HTTP；确认刷新增量、无其他计费/拒绝混入；本地保守估算不是官方账单。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C3-session-ledger-chain.md。

- Evidence: docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C3-session-ledger-chain.md

### C4. 面板前后可见状态、真实取数与重开持久化。独立读原图（before 的 03-refresh-visible-before-click.png 等与 after final-observed.png、reopen 02-expanded-after-refresh.png；检查尺寸/哈希并用图像与对应 .txt/JSON 交叉核对，不生成合成图），确认旧 panel:true 存在且刷新后是同一会话的整面替换无 append/重复。核 refresh-final-spec.json：panel:true、无 append、title/按钮/warning 仍在，新 snapshotId d356cf6b010f0494/asOf/新 HEAD/阶段 C5-LIVE-B 及 partial 原因可见，旧 snapshot/asOf 在最终渲染文本中不出现；注意旧 HEAD b1200dce 仍合法出现在文档 A.docCommit，不能以“全 DOM 无旧 HEAD 串”当条件。独立走 raw/reopen-after-refresh/summary.json、after-reopen 会话与预算前后摘要，验证重开无新增模型/预算且新状态仍在。对照 raw/after-B-status.json、refresh-tool-result.json、refresh-final-spec 的数值/HTML 是否一致，并核 `technicalChecksPass:true` 只是旧派生评估 claim，不能单凭它下结论。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C4-panel-and-delta.md。

- Evidence: docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C4-panel-and-delta.md

### C5. 按原 C5 目标的充分性判断与缺口。逐条回答 PLAN 133–137：可识别新调用/message+时间+原件+usage；真实取数链；同面板前后状态可见变化/新 snapshot；非静态缓存/重开；预算/宿主/隔离停止边界；对每一事实给 met/not met/unverified + 证据定位。明确评估无前签预登记/无运行时独立审阅/无仓库内固化/无外部签名的证据链限制是否为致命缺口，以及旧回执/Manifest 的 not formal 声明是否妨碍“通过独立 closeout 形成正式 C5 接受”。若实质证据充分且仅此程序/范围限制，可建议 ACCEPTED_WITH_LIMITATION，并把限制写清：历史追溯、单次隔离/合成根、单模型 deepseek-v4-flash、该 DSH 宿主构建、只证 C5、不含 B4/C6/C3/E4、不是官方账单/served-model；不能追溯称旧运行曾预登记。若关键事实缺失或矛盾，给 CHANGES_REQUESTED 并写最少返修/是否需另用 PF-REFRESH-PANEL-01 去真跑；不得为凑通过。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C5-target-sufficiency.md。

- Evidence: docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C5-target-sufficiency.md

### C6. 范围、检查、独立性、回执与三选一。只写 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/** 与 docs/engineering/tasks/交付-PF-REFRESH-PANEL-01-CLOSEOUT-AUD.md；不动旧 /private/tmp root（含 synthetic-root/session/预算/图）、不改 main 源码/任务/计划/别的 AUD，不提交、不 push、不 gate、不调用模型/网络。记录审阅前后 main HEAD/status、/private/tmp root 的只读/未写证明、你读的关键文件 hash。按 output_schema 的 14 节回执，## Review conclusion 首行严格三选一：ACCEPTED_WITH_LIMITATION —— <理由> / CHANGES_REQUESTED —— <理由> / BLOCKED —— <理由>，不得写无条件 ACCEPTED；逐条 C1–C6 给结论与可定位证据；## Findings 有 P0/P1/P2 或写无；## 未验证 要列本地记录不能证明的部分；## 独立性记录说明只能读历史材料、无法独立证明当时进程/签名/调用未重写。结论只交 lead，非本人 gate；不得把 C5 写成 B4/C6/C3/E4 或总体功能全验收。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C6-scope-and-verdict.md。

- Evidence: docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C6-scope-and-verdict.md

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线与 formal 资格的事实。读回当前 PLAN.md §3.3 H.2（133–137 行）的 C5 定义、依赖/验收/停止点及近期功能优先更正；确认这次要审的是旧隔离实测。核对旧 receipt 的结论/授权声明/“无正式任务包、非正式全项验收”限制、manifest 的 schema/root/conclusion/scopeNote/generatedAt/fileCount；对照 docs 中是否存在 prior 的 PF-REFRESH-PANEL-01 pre-registration/acceptance（线索列出实际搜索命令与结果，没找到只能称未找到，不能称从未存在）并记录。明确本审计是追溯 closeout：不得把无预登记改写成有预登记，不得把旧结论词直接当成已采纳。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C1-baseline-and-formal-status.md。 | | docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C1-baseline-and-formal-status.md |
| C2 | manifest 与哈希链独立重算。只读 /private/tmp/pf-c5-live.fuYXhG，逐项读 C5-LIVE-EVIDENCE-MANIFEST.json 的 files（收到 fileCount/列表数），对每项检查 safe 相对 path、可读、bytes 与 sha256 完全匹配；独立核 C5-LIVE-EVIDENCE-SHA256SUMS 的条目与 manifest 一致以及 C5-LIVE-RECEIPT.sha256 与 receipt 实际摘要有助确认，不把原始自报值当结论。保存一份可复算的验证摘要/差异表（总数/缺失/不匹配/未覆盖范围）。确认 manifest 排除自己、没有外部签名/可信时间戳；区分“清单内 95 件全匹配”和“根目录全部文件都被封存”（manifest 不含 logs、synthetic-root、dsh-home 等，不得声称全目录）；不得读/输出 dsh-home 的 credential 内容。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C2-manifest-chain.md。 | | docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C2-manifest-chain.md |
| C3 | 从 raw 会话/账本独立重建一次刷新链。自己 parse before/after 原 JSONL 并算主哈希/行数/前缀；验证 before/after 29→42 且前缀逐条一致、新增恰 1 个 turn 2、1 条 user/message（seq32，host [genui-action] refresh-pf-status），1 次新 tool/call（seq34，callId、mcp__project-flow__flow_project_status，args 只含原显式 root 数组、无 cursor/别的根），无新 render_ui/其它工具/重试，turn2 正常 completed；request/header model=deepseek-v4-flash/provider=deepseek-official（仅作为本地记录，不主张 served-model 证明）。独立核 tool result seq35 与 raw/live-refresh/refresh-tool-result.json / raw/after-B-status.json 的 asOf/snapshotId/项目内容，查明真正的数据 delta 与仅时间改动；记录新结果/旧结果的 snapshotId。读 budget-before/after 账本及 status 200/usage/charge 证据，说明一次用户刷新轮次实际有 req-0008、req-0010 两笔上游模型请求（工具步+最终答复）而非一次 HTTP；确认刷新增量、无其他计费/拒绝混入；本地保守估算不是官方账单。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C3-session-ledger-chain.md。 | | docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C3-session-ledger-chain.md |
| C4 | 面板前后可见状态、真实取数与重开持久化。独立读原图（before 的 03-refresh-visible-before-click.png 等与 after final-observed.png、reopen 02-expanded-after-refresh.png；检查尺寸/哈希并用图像与对应 .txt/JSON 交叉核对，不生成合成图），确认旧 panel:true 存在且刷新后是同一会话的整面替换无 append/重复。核 refresh-final-spec.json：panel:true、无 append、title/按钮/warning 仍在，新 snapshotId d356cf6b010f0494/asOf/新 HEAD/阶段 C5-LIVE-B 及 partial 原因可见，旧 snapshot/asOf 在最终渲染文本中不出现；注意旧 HEAD b1200dce 仍合法出现在文档 A.docCommit，不能以“全 DOM 无旧 HEAD 串”当条件。独立走 raw/reopen-after-refresh/summary.json、after-reopen 会话与预算前后摘要，验证重开无新增模型/预算且新状态仍在。对照 raw/after-B-status.json、refresh-tool-result.json、refresh-final-spec 的数值/HTML 是否一致，并核 `technicalChecksPass:true` 只是旧派生评估 claim，不能单凭它下结论。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C4-panel-and-delta.md。 | | docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C4-panel-and-delta.md |
| C5 | 按原 C5 目标的充分性判断与缺口。逐条回答 PLAN 133–137：可识别新调用/message+时间+原件+usage；真实取数链；同面板前后状态可见变化/新 snapshot；非静态缓存/重开；预算/宿主/隔离停止边界；对每一事实给 met/not met/unverified + 证据定位。明确评估无前签预登记/无运行时独立审阅/无仓库内固化/无外部签名的证据链限制是否为致命缺口，以及旧回执/Manifest 的 not formal 声明是否妨碍“通过独立 closeout 形成正式 C5 接受”。若实质证据充分且仅此程序/范围限制，可建议 ACCEPTED_WITH_LIMITATION，并把限制写清：历史追溯、单次隔离/合成根、单模型 deepseek-v4-flash、该 DSH 宿主构建、只证 C5、不含 B4/C6/C3/E4、不是官方账单/served-model；不能追溯称旧运行曾预登记。若关键事实缺失或矛盾，给 CHANGES_REQUESTED 并写最少返修/是否需另用 PF-REFRESH-PANEL-01 去真跑；不得为凑通过。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C5-target-sufficiency.md。 | | docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C5-target-sufficiency.md |
| C6 | 范围、检查、独立性、回执与三选一。只写 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/** 与 docs/engineering/tasks/交付-PF-REFRESH-PANEL-01-CLOSEOUT-AUD.md；不动旧 /private/tmp root（含 synthetic-root/session/预算/图）、不改 main 源码/任务/计划/别的 AUD，不提交、不 push、不 gate、不调用模型/网络。记录审阅前后 main HEAD/status、/private/tmp root 的只读/未写证明、你读的关键文件 hash。按 output_schema 的 14 节回执，## Review conclusion 首行严格三选一：ACCEPTED_WITH_LIMITATION —— <理由> / CHANGES_REQUESTED —— <理由> / BLOCKED —— <理由>，不得写无条件 ACCEPTED；逐条 C1–C6 给结论与可定位证据；## Findings 有 P0/P1/P2 或写无；## 未验证 要列本地记录不能证明的部分；## 独立性记录说明只能读历史材料、无法独立证明当时进程/签名/调用未重写。结论只交 lead，非本人 gate；不得把 C5 写成 B4/C6/C3/E4 或总体功能全验收。证据 docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C6-scope-and-verdict.md。 | | docs/engineering/evidence/PF-REFRESH-PANEL-01-CLOSEOUT-AUD/C6-scope-and-verdict.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读历史证据与 main；仅可写本 AUD 的 evidence/receipt（allowed_paths）；不调用模型/网络，不改旧 root/源码，不读凭据内容。
- Transactions and side effects: 无可变事务；仅哈希/SHA、解析 JSONL、读图/文本；开头和结束记录 main status 与旧 root 未改，evidence 只新建自己的文件。
- Idempotency and concurrency: 所有验证确定性可复算；同一输入重复读取结果相同；不与别的审计/真实调用并发，不发模型请求。
- Rejection paths: 旧 root/文件不可读→BLOCKED；hash/字节不符、会话链矛盾、证据缺失→保留原件和差异、CHANGES_REQUESTED；不得用旧自报 technicalChecksPass 掩盖。
- Red lines: 不追认不存在的预登记；不把旧证据复制成新调用；不读/打印凭据；不修改旧 manifest/图/session/ledger；只读 root 并避免泄露个人信息。

## Experience

### Search record

2026-12-23 本仓只读 lesson suggest --include-kit --role=auditor：tag=证据 命中 OP-006/OP-012，tag=门禁 命中 OP-008，tag=manifest 命中 OP-009；project ledger 无其它直接命中，kit.state=unavailable（目录不存在，未检索，不能称无匹配）。这些是相关背景，不把其适用范围强加为原 C5 新验收标准。

### OP-009 (hit: operator; tag manifest)

- Rule: 临时锁文件必须在写 manifest 之后、读取最终快照/自验之前删除（finally 保留兜底），并用真实封存到 verify 的回归测试固定该顺序。
- Why: 只借用“sealed manifest 要跟最终快照/自验一致、不能残留临时锁”的检查思路；本审计独立重算旧 manifest 95项、检查 manifest 自排除/覆盖边界，不假造旧回归。
- Evidence: operator ledger OP-009；2026-12-23 lesson suggest --include-kit --role=auditor --tag=manifest --limit=5 --json

### Rejected

- OP-006: doc_impact 声明字段是产品规则；本审计只读，不改算法，不增加新门槛。
- OP-012: 预算 reserve/begin 实现经验与本历史刷新 closeout 无直接关系。
- OP-008: 本轮不要求重复全量代码门禁；若审计另行运行检查，按独占记录，但不能代替原始证据核验。

## Document impact

- Note: 只新增本独立 closeout 审计的证据和回执；不改实现、旧 C5 证据、原计划或其它任务文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只读旧根，禁止读/打印 dsh-home 下 credentials/secret 内容，禁止修改/清空/重打包旧证据。
- [ ] 只能写本 AUD 的 evidence 与 receipt；D/旧证据/main 源码和其他 AUD 只读，不改 tracked/不 commit/push/gate。
- [ ] 不能把旧自报 technicalChecksPass:true、manifest hash 或旧结论词当独立证据；必须自己读原 session/ledger/图/文本和重算。
- [ ] 不得把“只有 95件清单全匹配”宣称成整个临时根全部文件已封存；不得把本地估算写成官方账单或证明 served model。
- [ ] 无 prereg 不能追认：结论必须明确这是追溯 closeout 及其限制；无新模型 call。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 不改代码，无需实现门禁；可运行 task validate/check-return；如跑其它检查按只读记录 exit，不能代替原证据审计。
- Unit/integration: 不适用实现单测；每个 criterion 用独立只读 Node/sha256 复算会话/账本/manifest，记录 cwd、完整命令、exit、关键输出/哈希。
- Negative cases: 遇 hash 不符/文件缺失/旧根不可读/会话链不能闭合即如实降级为 not met/unverified 或 BLOCKED；不把缺失当0；不得修改证据重试。
- Unverified: 不能证明外部 served model/官方账单/未记录缓存/时间锚；仅这一个隔离合成根/DSH 版本/deepseek-v4-flash，不能外推真实生产/其他版本，也不涉及 B4/C6/C3/E4。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: medium
- Basis: 只读 95 个 manifest 条目并重算、核 raw before/after session 与 ledger/截图/重开证据、对照 PLAN C5 判据与决定；无源码修改/无真实模型调用。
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
- question: 若独立审计认为旧隔离真实刷新证据达到原 C5 目标，是否接受追溯 closeout 作为 C5 验收并无需再跑 PF-REFRESH-PANEL-01？
- options: （A）接受审计建议的受限 closeout；（B）不接受追溯，要求按正式预登记重跑一次；（C）补指定证据后再定。
- recommendation: A（条件式）：若审计确認“仅程序/范围限制”则记为 ACCEPTED_WITH_LIMITATION 并按限制采纳；不再花钱重跑。若审计指出实质缺口，改按 finding 处理，不硬接受。
- consequence: 这是历史一次的真实端到端功能验收，不应重复烧调用；接受只能称 C5 受限 closeout，不能追溯成有预登记或扩大为 B4/C6/C3/E4。

待你决定（0 项）

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-REFRESH-PANEL-01-CLOSEOUT-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
