---
title: "双席返修二轮独立只读复审：F3 缓冲最小修复、F4 更正与最终 D3 干净树独占全量复验"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: agy neon xhigh
role: auditor
owner: auditor-dual-seat-workflow-02
reviewer: lead
risk: L3
review_level: L3
read_only: true
plan_version: 1
last_verified: 2026-12-23
verified_against: 35910fbc1b6d11b41e76af33cf09abd0440259e6
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/v1
  content_sha256: 2f95a3cbc7b79fa478c7c5fb7d97dbc9bae7ff04f7c67d4fa0061c7b8c4f574a
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# Task book · PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD 双席返修二轮独立只读复审：F3 缓冲最小修复、F4 更正与最终 D3 干净树独占全量复验

## Basic info

- Role: auditor
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 35910fbc1b6d11b41e76af33cf09abd0440259e6
- Read-only: yes
- Allowed paths: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.md, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/**
- Forbidden paths: .git/**, .worktrees/**, src/**, tests/**, skills/**, scripts/**, plugin/**, package.json, package-lock.json, .flow.json, gate.json, models.json, models.example.json, README.md, docs/DESIGN.md, docs/kit/**, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-AUD.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-AUD.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.md, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl
- Risk: L3

### Required reading

- AGENTS.md (角色权限、独立只读审计边界、经验闭环与硬规则)
- skills/project-flow-auditor/SKILL.md (独立只读审计取证、结论口径与回执格式)
- docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md (一轮复审 CHANGES_REQUESTED 结论与 F3/F4 原文)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C5-regression-fullcheck-f2.md (F3 定量根因（D2 archive 68,331,520 B）与 F4 时间线核查对照)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C6-scope-receipt-verdict.md (上轮复审接受前置与三选一口径参照)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/raw/fixedlayout-d2.log (D2 上 C7 ENOBUFS 失败原始日志（只读基线，不可改）)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C3-shared-fix-callers.md (一轮已确认关闭的 F1 共享修复与调用者矩阵（只读参照）)
- docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json (同批二轮返修合同（以 lead 冻结签发版为准，只读）)
- docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md (同批二轮返修任务书（以 lead 冻结签发版为准，只读）)
- tests/fixed-layout.test.ts (第 824–982 行 C7 原始实现参照（实际被审版本以 D3 为准）)
- tests/fixed-layout-custody.test.ts (第 741–751 行 HISTORICAL_TEST_SHA256 / MIGRATED_TEST_SHA256 与第 911–919、1130–1136 行迁移摘要断言参照（实际被审版本以 D3 为准，只读）)

## Goals and non-goals

### Goal

对 PF-DUAL-SEAT-WORKFLOW-01-REWORK-02 交付提交 D3 执行独立只读复审：核验 lead 绑定的 D3/S3 祖先链（含 D2=85be21205762f76eb71fdd2bffac849f0b568ff2 与 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc）及只读边界；核验 F3 修复仅限 tests/fixed-layout.test.ts C7 必要归档缓冲调整与 tests/fixed-layout-custody.test.ts:748 的 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 最小同步（新常量恰等于最终 D3 中 tests/fixed-layout.test.ts 实际 sha256、其余常量与测试零改动、零断言弱化、旧历史 evidence 不改）；独立复跑 fixed-layout 先红后绿、fixed-layout-custody 与上轮 6 个定向测试；在最终干净 D3 提交树上按 OP-008 独立独占实跑 npm run check（必须真实 exit 0）；核对 builder 外置 post-commit 目录 .scratch/next-phase-20261222/rework-02-postcommit/ 的 manifest 与日志 sha256、F4 更正、旧失败保留及无自证循环；核对写集、机械自检与回执后向 lead 给出严格三选一结论（ACCEPTED_WITH_LIMITATION、CHANGES_REQUESTED 或 BLOCKED）。本审计起草时 D3/S3 尚未存在，须由 lead 在派审前绑定；全程离线只读，不调用真实模型、网络或宿主，不采信 builder 自报替代独立复跑。

### Non-goals

- 不修改源码、测试、任务包、任务书、旧回执、旧证据或外置 post-commit 文件；绝不获取或使用 REWORK-02 的写集。
- 不重新开题或扩大评审范围，不要求重做真实模型/网络/宿主或 C3/C5/C6/B4 验收，也不以本返修替代原 D0 或线上验收。
- 不替 lead 采纳结论，不运行 gate，不 commit/merge/push；临时只读副本仅建于 /private/tmp 自建目录，不读凭据。

## Work items

### C1. D3/S3 绑定、祖先链与只读边界。本审计起草时 main=35910fbc1b6d11b41e76af33cf09abd0440259e6（tree 211c7e9049a12b5e608e1d5bd61608005f3307a7）仅代表起草基线；被审对象 D3、setup 父 S3、D3 工作树绝对路径及外置 post-commit 路径必须由 lead 在派审前显式绑定（缺任一绑定、对象不可读或工作树不干净即报 BLOCKED，绝不得用 main 或旧 D2 替代 D3）。独立运行只读 git 命令核验：git show -s --format='%H %P %s' D3（唯一父=S3）、git rev-parse D3^{tree}、D2=85be21205762f76eb71fdd2bffac849f0b568ff2 与 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 均为 D3 祖先、原 pf-dual-seat-workflow-01 分支仍指 D0、D3 尚未合入 main（merge-base --is-ancestor D3 main exit 1）、D3 工作树 HEAD=D3 且 git status --porcelain=v1 为空。全程仅写本 AUD 的回执与 evidence/**，对 D3、D2、D0、main、旧证据及外置 post-commit 文件一律只读。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C1-baseline-and-binding.md`

### C2. F3 修复与 custody 迁移摘要同步代码审查（仅必要缓冲调整 + custody :748 最小更新、零断言弱化）。独立读回 git diff S3 D3 -- tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts、D3 的 tests/fixed-layout.test.ts C7 段全文（约 824–982 行）与 D3 的 tests/fixed-layout-custody.test.ts 第 741–751、911–919、1130–1136 行，逐行核验：① tests/fixed-layout.test.ts 改动仅针对解决 C7 git archive 64MiB maxBuffer 触顶（如将 maxBuffer 合理提高至 >=256MiB、必要时同步确认同 C7 cat-file --batch 缓冲上限，或改用 --output 直写 tar 避免 stdout 缓冲触顶等等价最小安全修复）；② 未删除、注释、跳过或弱化 tests/fixed-layout.test.ts C1–C7 任何断言、slicePaths 五项清单、isInSlice 边界自检、cat-file --batch 期望基线派生、compareMaps 字节级比对及 4 个负例变异检查（byte-edit、extra-file、missing-file、over-deleted-neighbor）；③ tests/fixed-layout-custody.test.ts 改动仅限第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 一行，独立对 D3 的 tests/fixed-layout.test.ts 计算 sha256（git show D3:tests/fixed-layout.test.ts | shasum -a 256）核对与新常量逐字一致（不可仍为旧值 5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898 或任何不符值），且 HISTORICAL_TEST_SHA256、MIGRATED_TEST_SHA256['tests/fixed-layout-init.test.ts']、第 917/1132 行断言强度、其余常量/测试及旧历史 evidence（含 PF-LAYOUT-01/02 等只读历史引用源）零改动；④ 独立实测 git archive --format=tar D3 字节数（确认超过旧 64MiB 上限且处于新方案安全余量内）；⑤ 核验 S3..D3 对 src/ 与其他测试文件零改动，D2 已关闭的 F1 共享 runTask 只读门未被退化改动。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C2-f3-diff-review.md`

### C3. 独立复跑 fixed-layout 先红后绿、fixed-layout-custody 与定向回归。审计者亲自在未修的 D2（或 S3 只读导出副本，确认 tests/fixed-layout.test.ts 仍为旧 64MiB 上限）独立运行 node --test tests/fixed-layout.test.ts 复现真实失败（exit 1，9 tests / 8 pass / 1 fail，C7 报 spawnSync git ENOBUFS）；再在干净 D3 工作树独立运行 node --test tests/fixed-layout.test.ts 确认真实通过（exit 0，9 tests / 9 pass / 0 fail）并独立运行 node --test tests/fixed-layout-custody.test.ts 确认真实通过（exit 0，确认 :917/:1132 摘要校验与全部断言通过且未弱化）。继续在 D3 工作树独立实跑上轮 6 个核心测试文件 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts（真实 exit 0，记录完整 tests/pass/fail/duration，确认 F1 与路由测试零退化）、npm run typecheck（exit 0）与 npm run docs:check（exit 0）。所有命令由审计者亲自执行并留存原始日志、退出码与耗时，不得照抄 builder 汇报。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C3-independent-red-green-targeted.md`

### C4. 最终 D3 干净树独立独占 npm run check。在 D3 干净工作树执行前，按 OP-008 先采样记录 ps 输出确认无其他 node --test、npm run check 或 npm test 并发进程；运行期间持续采样并在结束后确认无并发干扰且 D3 工作树仍 clean；独占完整运行 npm run check。必须取得真实 exit 0（含 tests/fixed-layout.test.ts 与 tests/fixed-layout-custody.test.ts 全部通过），如实记录实际总数/pass/fail/cancelled/skipped/todo（例如 2503/2503 或届时真实全量总数，0 fail/0 cancelled/0 skipped/0 todo）、duration_ms、cwd、起止 UTC 时间及原始 stdout/stderr/exit 日志。任何非 0 退出、失败用例、并发污染或中断都必须原样保留，绝不得省略或据此给出 ACCEPTED_WITH_LIMITATION。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C4-independent-exclusive-full-check.md`

### C5. 核对 post-commit 外置 manifest/日志 sha256、F4 更正、旧失败保留与无自证循环。只读检查 builder 的外置 post-commit 目录 .scratch/next-phase-20261222/rework-02-postcommit/（或 lead 派审绑定的实际外置路径）：核验 manifest.json 记录的 commit 恰等于 D3、tree 恰等于 D3^{tree}、运行时间晚于 D3 提交时间、exit_code=0、测试计数与进程采样完整，并独立对所有外置日志重算 bytes 与 shasum -a 256 确认 0 mismatch；确认该外置目录未被提交进 D3 且 D3 回执不存在未跑先称通过的自证循环（提交前快照与提交后最终树证明界线清晰）。同时核对 F4 更正与历史保全：确认 D3 新证据/回执已把 REWORK-01 的 full-check-exclusive-final 明确更正为“提交前快照”而非最终树绿证，且 REWORK-01、REWORK-01-AUD 及 tests/fixed-layout-custody.test.ts 引用的旧 PF-LAYOUT 历史证据、旧回执与 D2 失败日志原样保留未被修改或抹除。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C5-postcommit-manifest-and-f4.md`

### C6. 写集、回执、机械校验、接受标准与三选一结论。在 D3 工作树独立实跑 git -c core.quotePath=false diff --name-status --no-renames S3 D3（仅允许 REWORK-02 allowed 四类路径：tests/fixed-layout.test.ts、tests/fixed-layout-custody.test.ts、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md，且 tests/fixed-layout-custody.test.ts 仅限第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 最小同步）与 git diff --check S3 D3（exit 0，无符号链接/二进制/新依赖/越界路径），并对照 D2..D3 核验仅增 S3 setup 与上述 allowed 文件。独立实跑 task validate、receipt-helper check 与 check-return --base=S3（记真实 exit/errors/warnings，CR-12 自列 warning 如实），自读 D3 十节回执；同时对本 AUD 回执实跑 check-return --base=${PF_AUD02_SETUP_OID:?}（使用 lead 绑定的 AUD setup base 完整 OID）。向 lead 给出唯一三选一结论：仅当 C1–C5 全 met、最终 D3 干净树独立独占 npm run check 真实 exit 0、F3 仅最小安全缓冲调整且 tests/fixed-layout-custody.test.ts:748 新常量恰等于最终 D3 中 tests/fixed-layout.test.ts 实际 sha256 且断言强度不变、F4 诚实更正且外置 manifest/sha 核验一致、旧失败与旧历史证据保留、写集最小且无回归时，方可给 ACCEPTED_WITH_LIMITATION，且必须明示仅限离线返修边界，不是真实模型/网络/宿主验收、不是原 D0 已接受、不是 C3/C5/C6/B4 验收；任何全量失败、测试弱化、custody 常量与 D3 固定版测试实际 sha 不一致或改动其他常量/测试、越界修改、外置日志不符或未独立复跑必须给 CHANGES_REQUESTED；D3/S3 未绑定、不可读或工作树不可信给 BLOCKED。写齐独立性记录与开始/结束 git status 只读证明。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C6-scope-receipt-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | D3/S3 绑定、祖先链与只读边界。本审计起草时 main=35910fbc1b6d11b41e76af33cf09abd0440259e6（tree 211c7e9049a12b5e608e1d5bd61608005f3307a7）仅代表起草基线；被审对象 D3、setup 父 S3、D3 工作树绝对路径及外置 post-commit 路径必须由 lead 在派审前显式绑定（缺任一绑定、对象不可读或工作树不干净即报 BLOCKED，绝不得用 main 或旧 D2 替代 D3）。独立运行只读 git 命令核验：git show -s --format='%H %P %s' D3（唯一父=S3）、git rev-parse D3^{tree}、D2=85be21205762f76eb71fdd2bffac849f0b568ff2 与 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 均为 D3 祖先、原 pf-dual-seat-workflow-01 分支仍指 D0、D3 尚未合入 main（merge-base --is-ancestor D3 main exit 1）、D3 工作树 HEAD=D3 且 git status --porcelain=v1 为空。全程仅写本 AUD 的回执与 evidence/**，对 D3、D2、D0、main、旧证据及外置 post-commit 文件一律只读。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C1-baseline-and-binding.md |
| C2 | F3 修复与 custody 迁移摘要同步代码审查（仅必要缓冲调整 + custody :748 最小更新、零断言弱化）。独立读回 git diff S3 D3 -- tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts、D3 的 tests/fixed-layout.test.ts C7 段全文（约 824–982 行）与 D3 的 tests/fixed-layout-custody.test.ts 第 741–751、911–919、1130–1136 行，逐行核验：① tests/fixed-layout.test.ts 改动仅针对解决 C7 git archive 64MiB maxBuffer 触顶（如将 maxBuffer 合理提高至 >=256MiB、必要时同步确认同 C7 cat-file --batch 缓冲上限，或改用 --output 直写 tar 避免 stdout 缓冲触顶等等价最小安全修复）；② 未删除、注释、跳过或弱化 tests/fixed-layout.test.ts C1–C7 任何断言、slicePaths 五项清单、isInSlice 边界自检、cat-file --batch 期望基线派生、compareMaps 字节级比对及 4 个负例变异检查（byte-edit、extra-file、missing-file、over-deleted-neighbor）；③ tests/fixed-layout-custody.test.ts 改动仅限第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 一行，独立对 D3 的 tests/fixed-layout.test.ts 计算 sha256（git show D3:tests/fixed-layout.test.ts \| shasum -a 256）核对与新常量逐字一致（不可仍为旧值 5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898 或任何不符值），且 HISTORICAL_TEST_SHA256、MIGRATED_TEST_SHA256['tests/fixed-layout-init.test.ts']、第 917/1132 行断言强度、其余常量/测试及旧历史 evidence（含 PF-LAYOUT-01/02 等只读历史引用源）零改动；④ 独立实测 git archive --format=tar D3 字节数（确认超过旧 64MiB 上限且处于新方案安全余量内）；⑤ 核验 S3..D3 对 src/ 与其他测试文件零改动，D2 已关闭的 F1 共享 runTask 只读门未被退化改动。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C2-f3-diff-review.md |
| C3 | 独立复跑 fixed-layout 先红后绿、fixed-layout-custody 与定向回归。审计者亲自在未修的 D2（或 S3 只读导出副本，确认 tests/fixed-layout.test.ts 仍为旧 64MiB 上限）独立运行 node --test tests/fixed-layout.test.ts 复现真实失败（exit 1，9 tests / 8 pass / 1 fail，C7 报 spawnSync git ENOBUFS）；再在干净 D3 工作树独立运行 node --test tests/fixed-layout.test.ts 确认真实通过（exit 0，9 tests / 9 pass / 0 fail）并独立运行 node --test tests/fixed-layout-custody.test.ts 确认真实通过（exit 0，确认 :917/:1132 摘要校验与全部断言通过且未弱化）。继续在 D3 工作树独立实跑上轮 6 个核心测试文件 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts（真实 exit 0，记录完整 tests/pass/fail/duration，确认 F1 与路由测试零退化）、npm run typecheck（exit 0）与 npm run docs:check（exit 0）。所有命令由审计者亲自执行并留存原始日志、退出码与耗时，不得照抄 builder 汇报。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C3-independent-red-green-targeted.md |
| C4 | 最终 D3 干净树独立独占 npm run check。在 D3 干净工作树执行前，按 OP-008 先采样记录 ps 输出确认无其他 node --test、npm run check 或 npm test 并发进程；运行期间持续采样并在结束后确认无并发干扰且 D3 工作树仍 clean；独占完整运行 npm run check。必须取得真实 exit 0（含 tests/fixed-layout.test.ts 与 tests/fixed-layout-custody.test.ts 全部通过），如实记录实际总数/pass/fail/cancelled/skipped/todo（例如 2503/2503 或届时真实全量总数，0 fail/0 cancelled/0 skipped/0 todo）、duration_ms、cwd、起止 UTC 时间及原始 stdout/stderr/exit 日志。任何非 0 退出、失败用例、并发污染或中断都必须原样保留，绝不得省略或据此给出 ACCEPTED_WITH_LIMITATION。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C4-independent-exclusive-full-check.md |
| C5 | 核对 post-commit 外置 manifest/日志 sha256、F4 更正、旧失败保留与无自证循环。只读检查 builder 的外置 post-commit 目录 .scratch/next-phase-20261222/rework-02-postcommit/（或 lead 派审绑定的实际外置路径）：核验 manifest.json 记录的 commit 恰等于 D3、tree 恰等于 D3^{tree}、运行时间晚于 D3 提交时间、exit_code=0、测试计数与进程采样完整，并独立对所有外置日志重算 bytes 与 shasum -a 256 确认 0 mismatch；确认该外置目录未被提交进 D3 且 D3 回执不存在未跑先称通过的自证循环（提交前快照与提交后最终树证明界线清晰）。同时核对 F4 更正与历史保全：确认 D3 新证据/回执已把 REWORK-01 的 full-check-exclusive-final 明确更正为“提交前快照”而非最终树绿证，且 REWORK-01、REWORK-01-AUD 及 tests/fixed-layout-custody.test.ts 引用的旧 PF-LAYOUT 历史证据、旧回执与 D2 失败日志原样保留未被修改或抹除。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C5-postcommit-manifest-and-f4.md |
| C6 | 写集、回执、机械校验、接受标准与三选一结论。在 D3 工作树独立实跑 git -c core.quotePath=false diff --name-status --no-renames S3 D3（仅允许 REWORK-02 allowed 四类路径：tests/fixed-layout.test.ts、tests/fixed-layout-custody.test.ts、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md，且 tests/fixed-layout-custody.test.ts 仅限第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 最小同步）与 git diff --check S3 D3（exit 0，无符号链接/二进制/新依赖/越界路径），并对照 D2..D3 核验仅增 S3 setup 与上述 allowed 文件。独立实跑 task validate、receipt-helper check 与 check-return --base=S3（记真实 exit/errors/warnings，CR-12 自列 warning 如实），自读 D3 十节回执；同时对本 AUD 回执实跑 check-return --base=${PF_AUD02_SETUP_OID:?}（使用 lead 绑定的 AUD setup base 完整 OID）。向 lead 给出唯一三选一结论：仅当 C1–C5 全 met、最终 D3 干净树独立独占 npm run check 真实 exit 0、F3 仅最小安全缓冲调整且 tests/fixed-layout-custody.test.ts:748 新常量恰等于最终 D3 中 tests/fixed-layout.test.ts 实际 sha256 且断言强度不变、F4 诚实更正且外置 manifest/sha 核验一致、旧失败与旧历史证据保留、写集最小且无回归时，方可给 ACCEPTED_WITH_LIMITATION，且必须明示仅限离线返修边界，不是真实模型/网络/宿主验收、不是原 D0 已接受、不是 C3/C5/C6/B4 验收；任何全量失败、测试弱化、custody 常量与 D3 固定版测试实际 sha 不一致或改动其他常量/测试、越界修改、外置日志不符或未独立复跑必须给 CHANGES_REQUESTED；D3/S3 未绑定、不可读或工作树不可信给 BLOCKED。写齐独立性记录与开始/结束 git status 只读证明。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C6-scope-receipt-verdict.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅写本 AUD 的两项 allowed_paths（docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.md 与 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/**）；对 D3/S3/D2/D0/main、源码、测试、REWORK-02 写集、旧证据及 .scratch/next-phase-20261222/rework-02-postcommit/ 一律只读；不获取 builder 写集。
- Transactions and side effects: 仅在主工作树写本 AUD 证据与回执（不 commit/gate/merge/push）；任何临时只读复现副本只建于 /private/tmp 自建唯一目录；审计前后 D3 工作树 HEAD 与 git status --porcelain=v1 均须保持 clean 且无改动。
- Idempotency and concurrency: 所有只读查验可重复运行且不修改被审状态；最终 D3 干净树独占 npm run check 按 OP-008 先采样无并发进程再运行并全程采样，失败或中断记录原样保留，绝不用重跑覆盖失败。
- Rejection paths: D3/S3/工作树/外置 post-commit 路径未由 lead 绑定、不可读或非 clean 即报 BLOCKED；任何全量失败、F3 断言弱化、custody :748 常量与最终 D3 中 tests/fixed-layout.test.ts 实际 sha 不符或改其他常量/测试、越界改动、外置日志 sha 不符、F4 未更正或自证循环即报 CHANGES_REQUESTED；仅 C1–C5 全 met 且全量真实 exit 0 方可给 ACCEPTED_WITH_LIMITATION。
- Red lines: 不采信 builder 自报替代独立复跑、不用 main/D2 冒充 D3、不修改任何被审对象或旧证据、不写无条件 ACCEPTED、不把受限接受外扩至真实模型/网络/宿主/原 D0 或 C3/C5/C6/B4。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 lesson suggest --include-kit --role=auditor --tag=测试 / --tag=门禁 / --tag=证据（各 exit 0）：operator.state=ok（entries=12，~/.project-flow/experience/ledger.md）、kit.state=unavailable（通用经验目录 /Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验 不存在，未检索，不称无匹配）。测试 tag 命中 OP-003/OP-008/OP-009/OP-012 与 L-001；门禁 tag 命中 OP-008；证据 tag 命中 OP-006/OP-012。采纳 OP-008（独立审计必须在 D3 干净树上先采样再独占实跑全量 npm run check，并核查 builder 外置 post-commit 采样与真实退出）与 L-001（跨入口一致性复验：fixed-layout 单跑、6 个定向测试与全量 check 同口径验证）；OP-003/OP-006/OP-009/OP-012 不适用，拒绝。

### OP-008 (hit: operator; tag 测试 / 门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 一轮复审正是靠最终树独占实跑发现 D2 的 C7 ENOBUFS；二轮复审必须在最终 D3 干净树上亲自采样并独占实跑 npm run check，同时核对 builder 外置 post-commit 采样与 sha256。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=auditor --tag=门禁 --limit=5 --json

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 复审需核验 fixed-layout 单跑、上轮 6 个定向测试文件与全量 npm run check 在 D3 上一致通过，且 C7 缓冲修复未削弱断言或影响一轮 F1 多入口回归。
- Evidence: project ledger L-001；2026-12-23 lesson suggest --include-kit --role=auditor --tag=测试 --limit=5 --json

### Rejected

- OP-003: linked worktree hooks 安装路径规则；本复审不涉及 git hooks。
- OP-006: doc_impact 声明与 DOC-01 规则；本只读复审无文档变更，不扩增额外门禁。
- OP-009: 临时锁与封存清单顺序；本复审无此类锁实现。
- OP-012: 预算 reserve/begin 生命周期；本复审无预算变更。

## Document impact

- Note: 仅新增本只读复审的证据目录与审计回执，不修改源码、测试、任务包、任务书、旧回执、旧证据、评审、计划或账本。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 只写本 AUD 的 allowed_paths 两项（AUD 回执与 AUD evidence/**）；对 D3、D2、D0、main、旧证据及外置 post-commit 目录一律只读。
- [ ] 必须亲自在最终干净 D3 树上按 OP-008 独占实跑 npm run check 并独立复跑 fixed-layout 红转绿、fixed-layout-custody 与 6 个定向测试，绝不得采信 builder 自报或仅读外置 manifest 当通过。
- [ ] 不得用 main 或旧 D2 替代 D3；D3/S3 未绑定或工作树非 clean 立即报 BLOCKED。
- [ ] 任何全量失败、测试弱化、custody 常量与最终 D3 中 tests/fixed-layout.test.ts 实际 sha 不符或改动其他常量/测试、外置日志 sha 不匹配或未独立复跑都不得给 ACCEPTED_WITH_LIMITATION；失败或中断记录必须原样保留。
- [ ] 结论严格三选一，绝不得写无条件 ACCEPTED；任何 ACCEPTED_WITH_LIMITATION 必须显式写明仅限离线返修边界，非真实模型/网络/宿主验收、非原 D0 接受、非 C3/C5/C6/B4。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Word limit: 3000

## Verification plan

- Static checks: 在 D3 工作树只读实跑 git show、merge-base、diff --name-status、diff --check、git show ${PF_D3_OID:?}:tests/fixed-layout.test.ts | shasum -a 256（核对 tests/fixed-layout-custody.test.ts:748 常量）、npm run typecheck、npm run docs:check、task validate、receipt-helper check、check-return --base=${PF_S3_OID:?}；在主工作树对本 AUD 回执实跑 check-return --base=${PF_AUD02_SETUP_OID:?}；对外置 .scratch/next-phase-20261222/rework-02-postcommit/ 逐文件重算 shasum -a 256。
- Unit/integration: 在未修 D2（或 S3 只读导出副本）独立复跑 node --test tests/fixed-layout.test.ts 证红（exit 1，8/9，C7 ENOBUFS）；在干净 D3 工作树独立复跑 node --test tests/fixed-layout.test.ts 证绿（exit 0，9/9）与 node --test tests/fixed-layout-custody.test.ts（exit 0）；在 D3 独立复跑 6 个核心定向测试（exit 0）；在干净 D3 树按 OP-008 采样并独立独占运行完整 npm run check（必须真实 exit 0，含 custody 全部通过，记录实际测试总数/通过数/耗时）。
- Negative cases: 核验未修 D2 上 C7 真实 ENOBUFS（archive 68,331,520 B > 64MiB）；核验 D3 中 C7 的 4 个负例变异检查（byte-edit、extra-file、missing-file、over-deleted-neighbor）及 tests/fixed-layout-custody.test.ts 第 917/1132 行摘要断言零弱化、其余常量与旧 PF-LAYOUT 历史证据零改动；核验 D3 未合入 main、未包含外置 post-commit 目录、无自证循环。
- Unverified: 真实模型、网络、宿主、凭据、OS 沙箱、真实身份签名、多用户并发、供应商账单与 flow run --managed 独立路径均未验证；一轮已闭环的 F1 共享调用者仅以 6 个定向测试与 S3..D3 零 src/ diff 核对无退化，不重开新功能范围。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 独立只读复审：核验 D3/S3 绑定与 diff（含 custody :748 摘要核对）、独立复跑 fixed-layout 红转绿、fixed-layout-custody 与 6 个定向测试、独占实跑一次最终 D3 树 npm run check（约 5.5 分钟）、核对外置 post-commit manifest/sha 与 F4 更正、出具三选一结论；全离线无真实模型。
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
- question: 是否签收二轮返修独立只读复审任务，并在 D3 交付后由 lead 绑定 D3/S3/工作树/外置 post-commit 路径再派审？
- options: A（同批签收，待 D3 交付并绑定 OID 后派独立只读审计）/ B（要求调整复审范围或判据）
- recommendation: A：严格保持只读边界与三选一结论，核验 custody :748 迁移摘要最小同步与断言强度不变，强制独立独占复跑最终 D3 树全量 check 并核验外置 post-commit manifest/sha，彻底闭环 F3/F4。
- consequence: 本任务结论仅供 lead 裁决，不自动 gate/merge/push；即使给出 ACCEPTED_WITH_LIMITATION 也仅限离线返修边界，不代表真实模型/网络/宿主、原 D0 或 C3/C5/C6/B4 已验收。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不读取外部导出原件、不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要（绝非 `canonicalPlanningPackageDigest` 单文件自摘要），并已通过 E1-A 准入一致性核验；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。作者席不替 lead 审签、不派工、不实施、不审计、不跑 gate。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（D3/S3 绑定、祖先链与只读边界）

- 判据：C1
- 执行角色：auditor（只读，仅写本 AUD 回执与 evidence/**）
- 工具：git、文件读取
- 工作目录：主仓库 `/Applications/My_everything/dsh/project-flow` 与只读访问 lead 绑定的 `${PF_D3_WORKTREE:?}`
- 输入：lead 派审绑定的 `PF_D3_OID`、`PF_S3_OID`、`PF_D3_WORKTREE`、`PF_AUD02_SETUP_OID` 与外置路径（默认 `.scratch/next-phase-20261222/rework-02-postcommit/`）
- 精确命令或发现方法：`git status --porcelain=v1 && git rev-parse HEAD HEAD^{tree}`；`git show -s --format="%H %P %s" ${PF_D3_OID:?} && git rev-parse ${PF_D3_OID:?}^{tree} && git merge-base --is-ancestor 85be21205762f76eb71fdd2bffac849f0b568ff2 ${PF_D3_OID:?} && git merge-base --is-ancestor 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc ${PF_D3_OID:?} && git rev-parse pf-dual-seat-workflow-01`；`git merge-base --is-ancestor ${PF_D3_OID:?} main`（预期 exit 1，证明未合入 main）；`git -C ${PF_D3_WORKTREE:?} rev-parse HEAD && git -C ${PF_D3_WORKTREE:?} status --porcelain=v1`
- 预期退出码：祖先与只读检查均 exit 0；`merge-base --is-ancestor D3 main` 预期 exit 1；D3 工作树 `status` 为空
- 关键输出：`D3` 唯一父=`S3`、`D2` 与 `D0` 均为祖先、`pf-dual-seat-workflow-01 === D0`、D3 工作树 clean 且 `HEAD === D3`
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C1-baseline-and-binding.md`
- 失败时如何记/停：缺任一绑定、对象不可读或 D3 工作树非 clean 立即记 `BLOCKED` 并列缺项上报 lead，绝不用 `main`/`D2` 替代 `D3`

### C2 执行路线（F3 修复与 custody :748 迁移摘要同步代码审查）

- 判据：C2
- 执行角色：auditor（只读）
- 工具：git、shasum、文件读取
- 工作目录：`/Applications/My_everything/dsh/project-flow`（或 `${PF_D3_WORKTREE:?}` 只读）
- 输入：`S3..D3` 的 `tests/fixed-layout.test.ts` 与 `tests/fixed-layout-custody.test.ts` diff、`D3:tests/fixed-layout.test.ts` 全文 C7 段（约 824–982 行）与 `D3:tests/fixed-layout-custody.test.ts` 第 741–751、911–919、1130–1136 行
- 精确命令或发现方法：`git -c core.quotePath=false diff ${PF_S3_OID:?} ${PF_D3_OID:?} -- tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts`、`git -c core.quotePath=false diff --name-status ${PF_S3_OID:?} ${PF_D3_OID:?} -- src/ tests/`、`git show ${PF_D3_OID:?}:tests/fixed-layout.test.ts | shasum -a 256`、`git show ${PF_D3_OID:?}:tests/fixed-layout-custody.test.ts | sed -n '741,751p;911,919p;1130,1136p'`、`git -C ${PF_D3_WORKTREE:?} archive --format=tar ${PF_D3_OID:?} | wc -c`、`git show ${PF_D3_OID:?}:tests/fixed-layout.test.ts`（复核 824–982 行全部断言）
- 预期退出码：各命令均 exit 0
- 关键输出：仅 `tests/fixed-layout.test.ts`（C7 缓冲/落盘最小调整）与 `tests/fixed-layout-custody.test.ts`（仅第 748 行 `MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']` 恰等于 `git show ${PF_D3_OID:?}:tests/fixed-layout.test.ts | shasum -a 256`）有改动、`src/` 与其他测试 0 改动、`tests/fixed-layout.test.ts` C1–C7 断言及 4 个负例变异检查零弱化、`tests/fixed-layout-custody.test.ts` 其他常量与第 917/1132 行断言强度零改动、D3 实际 tar 字节数与新上限对比
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C2-f3-diff-review.md`
- 失败时如何记/停：发现任何断言弱化、跳过、custody 常量与 D3 固定版测试实际 sha 不一致、改动 custody 其他常量/测试、扩大写集或改 `src/` 立即记入 Findings 并导向 `CHANGES_REQUESTED`

### C3 执行路线（独立复跑 fixed-layout 红转绿、fixed-layout-custody 与定向回归）

- 判据：C3
- 执行角色：auditor（只读运行测试，原始日志仅写入本 AUD `raw/`）
- 工具：node、npm、git
- 工作目录：红态在只读 D2 工作树 `/Applications/My_everything/dsh/project-flow/.worktrees/pf-dual-seat-workflow-01-rework-01`（或 `/private/tmp` 只读导出副本）；绿态与定向在 `${PF_D3_WORKTREE:?}`
- 输入：未修 `D2` 与已修 `D3`
- 精确命令或发现方法：红态在 D2 运行 `node --test tests/fixed-layout.test.ts`；绿态在 `${PF_D3_WORKTREE:?}` 运行 `node --test tests/fixed-layout.test.ts`、`node --test tests/fixed-layout-custody.test.ts`、`node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts`、`npm run typecheck`、`npm run docs:check`；结束后复核 D2/D3 工作树 `git status --porcelain=v1` 为空
- 预期退出码：D2 fixed-layout 必须 **exit 1**（ENOBUFS）；D3 fixed-layout、fixed-layout-custody、6 文件定向、typecheck、docs:check 全部 **exit 0**
- 关键输出：红态 `9/8/1` + `spawnSync git ENOBUFS`；绿态 `9/9/0`；`fixed-layout-custody` 0 fail（`:917/:1132` 与全部断言通过）；定向 6 文件 0 fail（记录真实计数与 duration）；typecheck 与 docs:check 通过
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C3-independent-red-green-targeted.md`
- 失败时如何记/停：任一预期绿态失败原样保留日志，记入 Findings 并给 `CHANGES_REQUESTED`

### C4 执行路线（最终 D3 干净树独立独占 npm run check）

- 判据：C4
- 执行角色：auditor（只读执行，日志仅存本 AUD evidence `raw/`）
- 工具：ps、npm、git
- 工作目录：`${PF_D3_WORKTREE:?}`
- 输入：干净的最终 `D3` 工作树
- 精确命令或发现方法：运行前先采证 `ps -eo pid,ppid,etime,command | grep -E "node --test|npm run check|npm test" | grep -v grep`（须 0 并发）与 `git status --porcelain=v1`（须空）；运行中每 ~3s 持续采样进程；独占执行 `npm run check` 并分别保存 stdout/stderr/exit/起止 UTC 时间；结束后复核 `git status --porcelain=v1` 仍空
- 预期退出码：必须真实 **exit 0**
- 关键输出：实际全量 `tests/pass/fail/cancelled/skipped/todo`（例如 `2503/2503/0/0/0` 或届时真实总数，含 `tests/fixed-layout.test.ts` 与 `tests/fixed-layout-custody.test.ts` 全部通过）、`duration_ms`、0 并发进程采样
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C4-independent-exclusive-full-check.md`
- 失败时如何记/停：非 0、任何 fail/cancelled 或并发干扰均原样保留，绝不得给 `ACCEPTED_WITH_LIMITATION`（有失败给 `CHANGES_REQUESTED`；环境阻塞无法独占运行给 `BLOCKED`）

### C5 执行路线（核对 post-commit 外置 manifest/sha、F4 更正与历史保全）

- 判据：C5
- 执行角色：auditor（只读核验）
- 工具：文件读取、shasum、node、git
- 工作目录：`/Applications/My_everything/dsh/project-flow`
- 输入：外置 `.scratch/next-phase-20261222/rework-02-postcommit/manifest.json` 与日志、`D3` 内 `C4-f4-correction-and-history.md` / `C5-postcommit-exclusive-full-check.md` / `交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md`、旧 REWORK-01/AUD 与旧 PF-LAYOUT 历史证据
- 精确命令或发现方法：读取 `manifest.json` 核对 `commit === ${PF_D3_OID:?}`、`tree === D3^{tree}`、时间戳晚于 `git show -s --format=%cI ${PF_D3_OID:?}`、`exit_code === 0`；对外置日志逐一跑 `shasum -a 256` 与 `wc -c` 对账；运行 `git ls-tree -r --name-only ${PF_D3_OID:?} | grep -E "rework-02-postcommit"`（预期 exit 1，证明未提交进 D3）；运行 `git diff --name-status 85be21205762f76eb71fdd2bffac849f0b568ff2 ${PF_D3_OID:?} -- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md docs/engineering/evidence/PF-LAYOUT-01 docs/engineering/evidence/PF-LAYOUT-02`（预期空输出）
- 预期退出码：核验命令 exit 0（`grep rework-02-postcommit` 预期 exit 1 无匹配）
- 关键输出：外置文件 sha256 0 mismatch、commit/tree/时间线闭环、无自证循环、F4 明确更正旧快照、旧失败日志与旧 PF-LAYOUT 历史证据原样保留
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C5-postcommit-manifest-and-f4.md`
- 失败时如何记/停：外置文件缺失不可读报 `BLOCKED`；sha 不符、时间早于 D3、预称通过或旧证据被改记入 Findings 并报 `CHANGES_REQUESTED`

### C6 执行路线（写集、回执、机械校验与三选一结论）

- 判据：C6
- 执行角色：auditor（只读核验 D3，写本 AUD 14 节回执与证据）
- 工具：git、node CLI（`task validate`、`receipt-helper`、`check-return`）
- 工作目录：核验 D3 在 `${PF_D3_WORKTREE:?}`；本 AUD 自检在 `/Applications/My_everything/dsh/project-flow`
- 输入：D3 交付与本 AUD 14 节回执
- 精确命令或发现方法：在 `${PF_D3_WORKTREE:?}` 跑 `git -c core.quotePath=false diff --name-status --no-renames ${PF_S3_OID:?} ${PF_D3_OID:?}`、`git diff --check ${PF_S3_OID:?} ${PF_D3_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --json`、`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md --json`、`node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md --base=${PF_S3_OID:?} --json`；在主工作树跑 `node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.md --base=${PF_AUD02_SETUP_OID:?} --json` 与 `git status --porcelain=v1`
- 预期退出码：机械校验与 diff --check 均 exit 0；本 AUD 只出现 2 类 allowed 路径
- 关键输出：D3 写集仅 4 类 REWORK-02 allowed 路径（含 `tests/fixed-layout-custody.test.ts` 仅第 748 行同步）、本 AUD 写集仅 2 类 AUD allowed 路径、0 越界、14 节审计回执首行明确三选一结论与限制范围声明、独立性与只读前后证明
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/C6-scope-receipt-verdict.md`
- 失败时如何记/停：任一前置不满足按三选一硬规则给 `CHANGES_REQUESTED` 或 `BLOCKED`，绝不软化结论或擅自 gate/merge/push

### 冻结长输入记录

无（本审计不依赖超过 20 行的外部验证脚本或长夹具，全部复核均为仓库既有 CLI、git、ps、shasum 与 `node --test` 标准命令）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.md
- Hand off: leave implementation and delivery receipt changes uncommitted
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
