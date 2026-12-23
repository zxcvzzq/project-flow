---
title: "双席返修二轮：修复 fixed-layout C7 归档缓冲上限（F3）并补正最终提交树外置全量证明（F4）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: agy neon xhigh
role: builder
owner: builder-dual-seat-workflow-02
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 35910fbc1b6d11b41e76af33cf09abd0440259e6
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/v1
  content_sha256: 18303b36851f379da13d191cc889b24bbbe4a4da194cfab1ef66c4640db116cb
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# Task book · PF-DUAL-SEAT-WORKFLOW-01-REWORK-02 双席返修二轮：修复 fixed-layout C7 归档缓冲上限（F3）并补正最终提交树外置全量证明（F4）

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L3
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 35910fbc1b6d11b41e76af33cf09abd0440259e6
- Read-only: no
- Allowed paths: tests/fixed-layout.test.ts, tests/fixed-layout-custody.test.ts, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md
- Forbidden paths: .git/**, .worktrees/**, src/**, plugin/**, skills/**, scripts/**, tests/dual-seat.test.ts, tests/run.test.ts, tests/dispatch.test.ts, tests/role-view-wiring.test.ts, tests/model-routing.test.ts, tests/routing-shadow.test.ts, docs/kit/**, docs/DESIGN.md, README.md, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-AUD.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-AUD.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-AUD.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md, docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.task.json, docs/engineering/tasks/任务书-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.md, docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD.md, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-AUD/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/**, docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD/**, docs/engineering/evidence/agent-runs.jsonl, docs/engineering/evidence/quota.jsonl, package.json, package-lock.json, .flow.json, gate.json, models.json, models.example.json
- Risk: L3

### Required reading

- AGENTS.md (角色边界、写集、经验闭环、批次基线与硬规则)
- skills/project-flow-builder/SKILL.md (builder 施工、证据、十节回执与自检流程)
- docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md (一轮复审 CHANGES_REQUESTED 原文、Findings F3（P1）与 F4（P2）)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C5-regression-fullcheck-f2.md (F3 根因定量证据（D2 archive 68,331,520 B > 64MiB）与 F4 提交前快照时间线)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C6-scope-receipt-verdict.md (一轮复审写集核验、机械校验与退回返修接受条件)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/raw/fixedlayout-d2.log (D2 上 tests/fixed-layout.test.ts 独立复现 C7 ENOBUFS 原始日志（只读）)
- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C3-shared-fix-callers.md (一轮已关闭 F1 共享修复与三入口回归背景（只读，本轮不改 src/）)
- tests/fixed-layout.test.ts (第 824–982 行 C7 independent temp restore、git archive（935–937 行）与全部断言（本轮 F3 归档缓冲修复目标）)
- tests/fixed-layout-custody.test.ts (第 741–751 行 HISTORICAL_TEST_SHA256 / MIGRATED_TEST_SHA256 及第 911–919、1130–1136 行迁移摘要断言（本轮仅允许更新第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']；该文件作为只读历史摘要有测试引用，旧 evidence 不改）)
- docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.task.json (上一轮返修合同与 6 个定向测试范围参照（只读不改）)

## Goals and non-goals

### Goal

承接已记入 main=35910fbc1b6d11b41e76af33cf09abd0440259e6 的 PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD 独立复审结论（CHANGES_REQUESTED），在延续原 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 与一轮返修 D2=85be21205762f76eb71fdd2bffac849f0b568ff2（父 S2=10991526f9bf0a04fc0051edaabe3e00877e31fb，F1 共享 runTask 只读门已关闭、F2 元数据已补清）的基础上，只解决残留两项发现 F3（P1）与 F4（P2）：对 tests/fixed-layout.test.ts 中 C7 的 git archive 64MiB maxBuffer 触顶（实测 D2 archive=68,331,520 B 触发 ENOBUFS）做最小安全修复而不删弱任何断言或测试目标，并同步仅把 tests/fixed-layout-custody.test.ts:748 的 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 更新为 D3 中 tests/fixed-layout.test.ts 的实际 sha256（不删弱断言、不改其他常量/测试、不改旧历史 evidence）；固化唯一本地交付提交 D3（parent=lead 冻结的 setup 提交 S3）；在提交 D3 后于干净最终树上独占实跑 npm run check（exit 0）并将 post-commit 日志与 manifest 写至仓库外忽略路径 .scratch/next-phase-20261222/rework-02-postcommit/ 以打破自指循环；同时在新证据与回执中诚实更正 F4（旧 full-check-exclusive-final 为提交前快照而非最终树绿证）并完整保留 D2 旧失败日志。最小改动，不改 src/ 产品代码，不触旧证据，不调用真实模型、网络或宿主。

### Non-goals

- 不修改 src/ 任何产品代码，不重开 F1/F2 设计，不修改上轮已通过的共享 runTask 只读门或 dual-seat 逻辑。
- 不删减或重写 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**、REWORK-01-AUD 证据、旧 PF-LAYOUT 历史证据、旧回执或 D0/D2 历史提交。
- 不删弱 tests/fixed-layout.test.ts 或 tests/fixed-layout-custody.test.ts 的任何断言、slice 清单、历史摘要校验、负例变异检查或测试目标，不修改 tests/fixed-layout-custody.test.ts 除第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 以外的任何常量或测试。
- 不调用真实模型、网络、宿主或凭据，不做 OS 沙箱、签名身份、managed 路径扩展、C3/C5/C6/B4 验收，不自动 gate/merge/push。

## Work items

### C1. 基线绑定、分支拓扑与唯一交付提交 D3 固化。开工前必须先核对 lead 派工提供的 setup 提交 S3 完整 OID 与返修工作树绝对路径（未提供或工作树非 clean 立即停报 BLOCKED，不得自行假定或用 main 替代）。只读核验 S3 继承自 D2=85be21205762f76eb71fdd2bffac849f0b568ff2（且 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 为祖先），原分支 pf-dual-seat-workflow-01 仍指 D0、D2 与旧证据及 main 均未改动。施工结束后在返修工作树固化唯一本地提交 D3（唯一父=S3，工作树 tracked/untracked 全 clean），D3 内且仅内含 tests/fixed-layout.test.ts 修复、tests/fixed-layout-custody.test.ts 第 748 行迁移摘要常量最小更新、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/** 与 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md；提交 D3 之后不再修改任何受跟踪文件，仅执行与 git tree 无关的 post-commit 最终树独占验证（C5）。不得改 main、不得 push/gate/merge。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C1-baseline-commit-scope.md`

### C2. F3 最小安全修复（tests/fixed-layout.test.ts C7 缓冲上限 + tests/fixed-layout-custody.test.ts:748 迁移摘要同步）。① 只调整 tests/fixed-layout.test.ts 第 824–982 行 C7（independent temp restore）中触发 spawnSync git ENOBUFS 的归档缓冲上限：将第 935–937 行 git archive --format=tar 的 maxBuffer 从 64*1024*1024（64MiB）合理提高至 >=256*1024*1024（例如 256MiB；若同 C7 第 876–877 行 cat-file --batch 存在随仓库增长触顶风险可同步保持 >=256MiB），或采用等价最小安全修复（例如使用 git archive --format=tar --output=tarPath 直接写 tar 文件而不将全量归档缓存在 stdout 内存）。② 因 tests/fixed-layout-custody.test.ts 第 917、1132 行以常量校对迁移后的 tests/fixed-layout.test.ts 摘要（旧值 5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898），同步且仅允许把 tests/fixed-layout-custody.test.ts:748 的 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 更新为 D3 中 tests/fixed-layout.test.ts 的实际 sha256（当前实测为 d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153，以最终 D3 文件实际字节为准）；不可删弱第 917、1132 行等任何断言、不可改其他常量（如 HISTORICAL_TEST_SHA256、MIGRATED_TEST_SHA256['tests/fixed-layout-init.test.ts']）或其他测试，该文件作为只读历史摘要有测试引用，旧 evidence（含 PF-LAYOUT-01/02 等）一律不改。③ 严格禁止删除、注释、跳过或弱化 tests/fixed-layout.test.ts C1–C7 任何断言、slicePaths 五项清单、isInSlice 边界自检、cat-file --batch 期望基线派生、compareMaps 字节级比对及 4 个负例变异检查（byte-edit、extra-file、missing-file、over-deleted-neighbor）；严禁改动 src/ 产品代码、严禁删减旧证据以回避上限。若发现需要修改 allowed_paths 以外任何路径，必须立即停止并上报 lead，不得扩写。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C2-f3-buffer-fix.md`

### C3. 先红后绿自证、custody 摘要复验、定向回归与静态检查。先在未修的 S3（或 D2 只读基线树，确认 tests/fixed-layout.test.ts 仍为旧 64MiB 上限且 git archive 字节数 > 67,108,864 B）亲自实跑 node --test tests/fixed-layout.test.ts 真实复现红态（exit 1，9 tests / 8 pass / 1 fail，C7 报 spawnSync git ENOBUFS），不得伪造红态或照抄上轮审计日志；修复 tests/fixed-layout.test.ts 并同步更新 tests/fixed-layout-custody.test.ts:748 的 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 后，在同一工作树实跑 node --test tests/fixed-layout.test.ts 真实转绿（exit 0，9 tests / 9 pass / 0 fail）与 node --test tests/fixed-layout-custody.test.ts 真实通过（exit 0，确认 :917/:1132 摘要校验与全部断言通过且常量等于最终 tests/fixed-layout.test.ts 的实际 sha256；此前因旧哈希 5c3d5e37... 触发的 custody 失败日志原样保留不删）。再独立实跑上轮 6 个核心测试文件 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts（真实 exit 0，记录 tests/pass/fail/duration 确认 F1 修复与路由回归不退化），以及 npm run typecheck（exit 0）与 npm run docs:check（exit 0）。所有试次原始日志按语义命名保留不删，每条命令记录真实 argv、cwd、exit_code、计数、duration、原始日志路径与 sha256。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C3-red-green-and-targeted.md`

### C4. F4 历史更正与旧证据保全。绝不删改 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/**、tests/fixed-layout-custody.test.ts 引用的旧 PF-LAYOUT 历史证据（含 PF-LAYOUT-01/02/03 历史清单与任务文件）或重写 D2 历史提交/旧 manifest。在本轮新证据 C4-f4-correction-and-history.md 与回执中明确更正 F4：① 说明 REWORK-01 的 manifests/full-check-exclusive-final.json（2026-12-23T12:21:12Z–12:26:38Z，exit 0，2503/2503）早于 D2 提交时间（2026-12-23T20:28:56+08:00 = 12:28:56Z），仅属提交前快照，不能作为 D2 最终提交树绿证；② 诚实保留 D2 最终提交树实测失败事实（REWORK-01-AUD 记录 exit 1，2503/2502/1，C7 ENOBUFS，archive 68,331,520 B）；③ 明确本轮采取“提交前快照入 D3 + 提交后最终树验证外置”的可分离口径，D3 回执在最终提交完成并实跑前不得预称 post-commit 全量已通过。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C4-f4-correction-and-history.md`

### C5. 可分离的最终 D3 干净树独占全量 npm run check（post-commit 外置证明）。D3 提交内的 C5 证据与回执只诚实记载提交前验证快照，并固定声明提交后最终树验证的外置输出目录为仓库忽略路径 .scratch/next-phase-20261222/rework-02-postcommit/（含 manifest.json、full-check.stdout.log、full-check.stderr.log、full-check.exit、pre-procs.log、process-samples.log、fixed-layout.stdout.log、fixed-layout.exit、d3-tree-meta.txt），绝不在未跑前于 D3 回执内预称 post-commit 已通过。完成唯一提交 D3 且确认工作树 git status --porcelain=v1 为空后，在不改动任何受跟踪文件的前提下，于 D3 干净工作树按 OP-008 先采样确认无其他 node --test、npm run check 或 npm test 并发进程，独占完整运行 npm run check（必须真实 exit 0、2503/2503 或届时真实全量总数、含 tests/fixed-layout-custody.test.ts 通过、0 fail/0 cancelled/0 skipped/0 todo）以及 node --test tests/fixed-layout.test.ts（exit 0，9/9）、node --test tests/fixed-layout-custody.test.ts（exit 0）与 git archive --format=tar HEAD 字节数及 shasum -a 256 tests/fixed-layout.test.ts 测量（写入 d3-tree-meta.txt）；将真实 argv、cwd、commit SHA（等于 D3）、D3 tree OID、起止 UTC 时间、duration_ms、计数、exit_code 及所有外置日志的 bytes 与 sha256 写入 manifest.json，并在完成提交后的最终消息中如实回报给 lead（含 D3 OID、外置路径与 sha256）供独立审计读取核对与独立复跑。任何失败或中断必须原样保留，不得删除或冒充通过。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C5-postcommit-exclusive-full-check.md`

### C6. 最小写集、机械自检、十节回执与交付边界。相对 lead 绑定的 S3，git -c core.quotePath=false diff --name-status --no-renames S3 D3 仅可出现 tests/fixed-layout.test.ts、tests/fixed-layout-custody.test.ts、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md（且 tests/fixed-layout-custody.test.ts 仅允许更新第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']）；git diff --check S3 D3 必须 exit 0，无新依赖、无符号链接、无二进制、无 src/ 或旧任务/旧证据/旧审计/配置改动。实跑 task validate（exit 0，errors=[]）、receipt-helper check（exit 0，findings=[]）、check-return --base=${PF_S3_OID:?}（使用 lead 绑定的 S3 完整 OID；exit 0，errors=0，CR-12 自列回执 warning 如实记录）。回执按十节 output_schema 写齐，逐条回应 C1–C6 与 F3/F4（含 custody :748 常量同步与新实际 sha256 对账），诚实区分提交前快照与提交后外置最终树证明，列出未验证项（真实模型、网络、宿主、OS 沙箱、身份签名、多用户并发与 flow run --managed 独立路径仍未验证），写清自决、需要人工复核、经验系统交付检查与本次发现（无新增或六字段）。完成仅交 READY_FOR_REVIEW，不称 ACCEPTED、不自行跑 gate/merge/push；由 lead 绑定 D3/S3 后派独立复审 PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD。

- Evidence: `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C6-scope-receipt-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线绑定、分支拓扑与唯一交付提交 D3 固化。开工前必须先核对 lead 派工提供的 setup 提交 S3 完整 OID 与返修工作树绝对路径（未提供或工作树非 clean 立即停报 BLOCKED，不得自行假定或用 main 替代）。只读核验 S3 继承自 D2=85be21205762f76eb71fdd2bffac849f0b568ff2（且 D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc 为祖先），原分支 pf-dual-seat-workflow-01 仍指 D0、D2 与旧证据及 main 均未改动。施工结束后在返修工作树固化唯一本地提交 D3（唯一父=S3，工作树 tracked/untracked 全 clean），D3 内且仅内含 tests/fixed-layout.test.ts 修复、tests/fixed-layout-custody.test.ts 第 748 行迁移摘要常量最小更新、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/** 与 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md；提交 D3 之后不再修改任何受跟踪文件，仅执行与 git tree 无关的 post-commit 最终树独占验证（C5）。不得改 main、不得 push/gate/merge。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C1-baseline-commit-scope.md |
| C2 | F3 最小安全修复（tests/fixed-layout.test.ts C7 缓冲上限 + tests/fixed-layout-custody.test.ts:748 迁移摘要同步）。① 只调整 tests/fixed-layout.test.ts 第 824–982 行 C7（independent temp restore）中触发 spawnSync git ENOBUFS 的归档缓冲上限：将第 935–937 行 git archive --format=tar 的 maxBuffer 从 64*1024*1024（64MiB）合理提高至 >=256*1024*1024（例如 256MiB；若同 C7 第 876–877 行 cat-file --batch 存在随仓库增长触顶风险可同步保持 >=256MiB），或采用等价最小安全修复（例如使用 git archive --format=tar --output=tarPath 直接写 tar 文件而不将全量归档缓存在 stdout 内存）。② 因 tests/fixed-layout-custody.test.ts 第 917、1132 行以常量校对迁移后的 tests/fixed-layout.test.ts 摘要（旧值 5c3d5e3752fad419953d4516c7b60c9c10313b3a740b8feb63309eacdda32898），同步且仅允许把 tests/fixed-layout-custody.test.ts:748 的 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 更新为 D3 中 tests/fixed-layout.test.ts 的实际 sha256（当前实测为 d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153，以最终 D3 文件实际字节为准）；不可删弱第 917、1132 行等任何断言、不可改其他常量（如 HISTORICAL_TEST_SHA256、MIGRATED_TEST_SHA256['tests/fixed-layout-init.test.ts']）或其他测试，该文件作为只读历史摘要有测试引用，旧 evidence（含 PF-LAYOUT-01/02 等）一律不改。③ 严格禁止删除、注释、跳过或弱化 tests/fixed-layout.test.ts C1–C7 任何断言、slicePaths 五项清单、isInSlice 边界自检、cat-file --batch 期望基线派生、compareMaps 字节级比对及 4 个负例变异检查（byte-edit、extra-file、missing-file、over-deleted-neighbor）；严禁改动 src/ 产品代码、严禁删减旧证据以回避上限。若发现需要修改 allowed_paths 以外任何路径，必须立即停止并上报 lead，不得扩写。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C2-f3-buffer-fix.md |
| C3 | 先红后绿自证、custody 摘要复验、定向回归与静态检查。先在未修的 S3（或 D2 只读基线树，确认 tests/fixed-layout.test.ts 仍为旧 64MiB 上限且 git archive 字节数 > 67,108,864 B）亲自实跑 node --test tests/fixed-layout.test.ts 真实复现红态（exit 1，9 tests / 8 pass / 1 fail，C7 报 spawnSync git ENOBUFS），不得伪造红态或照抄上轮审计日志；修复 tests/fixed-layout.test.ts 并同步更新 tests/fixed-layout-custody.test.ts:748 的 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 后，在同一工作树实跑 node --test tests/fixed-layout.test.ts 真实转绿（exit 0，9 tests / 9 pass / 0 fail）与 node --test tests/fixed-layout-custody.test.ts 真实通过（exit 0，确认 :917/:1132 摘要校验与全部断言通过且常量等于最终 tests/fixed-layout.test.ts 的实际 sha256；此前因旧哈希 5c3d5e37... 触发的 custody 失败日志原样保留不删）。再独立实跑上轮 6 个核心测试文件 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts（真实 exit 0，记录 tests/pass/fail/duration 确认 F1 修复与路由回归不退化），以及 npm run typecheck（exit 0）与 npm run docs:check（exit 0）。所有试次原始日志按语义命名保留不删，每条命令记录真实 argv、cwd、exit_code、计数、duration、原始日志路径与 sha256。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C3-red-green-and-targeted.md |
| C4 | F4 历史更正与旧证据保全。绝不删改 docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/**、tests/fixed-layout-custody.test.ts 引用的旧 PF-LAYOUT 历史证据（含 PF-LAYOUT-01/02/03 历史清单与任务文件）或重写 D2 历史提交/旧 manifest。在本轮新证据 C4-f4-correction-and-history.md 与回执中明确更正 F4：① 说明 REWORK-01 的 manifests/full-check-exclusive-final.json（2026-12-23T12:21:12Z–12:26:38Z，exit 0，2503/2503）早于 D2 提交时间（2026-12-23T20:28:56+08:00 = 12:28:56Z），仅属提交前快照，不能作为 D2 最终提交树绿证；② 诚实保留 D2 最终提交树实测失败事实（REWORK-01-AUD 记录 exit 1，2503/2502/1，C7 ENOBUFS，archive 68,331,520 B）；③ 明确本轮采取“提交前快照入 D3 + 提交后最终树验证外置”的可分离口径，D3 回执在最终提交完成并实跑前不得预称 post-commit 全量已通过。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C4-f4-correction-and-history.md |
| C5 | 可分离的最终 D3 干净树独占全量 npm run check（post-commit 外置证明）。D3 提交内的 C5 证据与回执只诚实记载提交前验证快照，并固定声明提交后最终树验证的外置输出目录为仓库忽略路径 .scratch/next-phase-20261222/rework-02-postcommit/（含 manifest.json、full-check.stdout.log、full-check.stderr.log、full-check.exit、pre-procs.log、process-samples.log、fixed-layout.stdout.log、fixed-layout.exit、d3-tree-meta.txt），绝不在未跑前于 D3 回执内预称 post-commit 已通过。完成唯一提交 D3 且确认工作树 git status --porcelain=v1 为空后，在不改动任何受跟踪文件的前提下，于 D3 干净工作树按 OP-008 先采样确认无其他 node --test、npm run check 或 npm test 并发进程，独占完整运行 npm run check（必须真实 exit 0、2503/2503 或届时真实全量总数、含 tests/fixed-layout-custody.test.ts 通过、0 fail/0 cancelled/0 skipped/0 todo）以及 node --test tests/fixed-layout.test.ts（exit 0，9/9）、node --test tests/fixed-layout-custody.test.ts（exit 0）与 git archive --format=tar HEAD 字节数及 shasum -a 256 tests/fixed-layout.test.ts 测量（写入 d3-tree-meta.txt）；将真实 argv、cwd、commit SHA（等于 D3）、D3 tree OID、起止 UTC 时间、duration_ms、计数、exit_code 及所有外置日志的 bytes 与 sha256 写入 manifest.json，并在完成提交后的最终消息中如实回报给 lead（含 D3 OID、外置路径与 sha256）供独立审计读取核对与独立复跑。任何失败或中断必须原样保留，不得删除或冒充通过。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C5-postcommit-exclusive-full-check.md |
| C6 | 最小写集、机械自检、十节回执与交付边界。相对 lead 绑定的 S3，git -c core.quotePath=false diff --name-status --no-renames S3 D3 仅可出现 tests/fixed-layout.test.ts、tests/fixed-layout-custody.test.ts、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/**、docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md（且 tests/fixed-layout-custody.test.ts 仅允许更新第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']）；git diff --check S3 D3 必须 exit 0，无新依赖、无符号链接、无二进制、无 src/ 或旧任务/旧证据/旧审计/配置改动。实跑 task validate（exit 0，errors=[]）、receipt-helper check（exit 0，findings=[]）、check-return --base=${PF_S3_OID:?}（使用 lead 绑定的 S3 完整 OID；exit 0，errors=0，CR-12 自列回执 warning 如实记录）。回执按十节 output_schema 写齐，逐条回应 C1–C6 与 F3/F4（含 custody :748 常量同步与新实际 sha256 对账），诚实区分提交前快照与提交后外置最终树证明，列出未验证项（真实模型、网络、宿主、OS 沙箱、身份签名、多用户并发与 flow run --managed 独立路径仍未验证），写清自决、需要人工复核、经验系统交付检查与本次发现（无新增或六字段）。完成仅交 READY_FOR_REVIEW，不称 ACCEPTED、不自行跑 gate/merge/push；由 lead 绑定 D3/S3 后派独立复审 PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD。 | docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C6-scope-receipt-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: tracked 写集仅限 allowed_paths 四项（tests/fixed-layout.test.ts、tests/fixed-layout-custody.test.ts（仅允许更新第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']）、docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/** 与 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md）；提交后最终树全量验证产物仅写被忽略目录 .scratch/next-phase-20261222/rework-02-postcommit/；绝不改动 src/、其他测试、旧任务/旧证据/旧审计或配置。
- Transactions and side effects: 所有改动落入基于 lead 冻结 S3 的唯一本地提交 D3；提交 D3 后不再修改任何受跟踪文件，仅执行只读/外置的 post-commit 独占 npm run check，彻底避免把最终树日志提交回仓库引发的 HEAD 漂移自指循环。
- Idempotency and concurrency: tests/fixed-layout.test.ts、tests/fixed-layout-custody.test.ts 与 6 个定向测试可重复只读运行且保持工作树 clean；提交后 npm run check 按 OP-008 先采证无并发门禁进程再独占运行并全程采样；中断或失败试次原样保留。
- Rejection paths: 若 lead 未绑定 S3 完整 OID 或工作树不干净立即停报 BLOCKED；若发现需修改 allowed_paths 之外的文件立即停报 lead 不得扩写；若 post-commit 全量非 exit 0 不得交付 READY_FOR_REVIEW。
- Red lines: 不删弱 tests/fixed-layout.test.ts C1–C7 与 4 个负例变异检查、不删弱 tests/fixed-layout-custody.test.ts（含 :917/:1132）任何断言、不改 custody 其他常量/测试、不改 src/、不删改旧 REWORK-01/AUD 与 PF-LAYOUT 历史证据及 D2 失败记录、不在 D3 回执中预称 post-commit 通过、不调用真实模型/网络/宿主、不跑 gate/merge/push。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 lesson suggest --include-kit --role=builder --tag=测试 / --tag=门禁 / --tag=证据（各 exit 0）：operator.state=ok（entries=12，~/.project-flow/experience/ledger.md）、kit.state=unavailable（通用经验目录 /Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验 不存在，未检索，不称无匹配）。测试 tag 命中 OP-003/OP-008/OP-009/OP-012 与 L-001；门禁 tag 命中 OP-008；证据 tag 命中 OP-006/OP-012。采纳 OP-008（独占全量门禁与进程采样，结合本轮 F4 教训明确区分提交前快照与提交后 D3 干净树外置证明）与 L-001（单测与全量多入口同契约一致性回归，确保修 C7 缓冲后单跑 fixed-layout、6 个定向测试与最终全量 check 一致通过且不破坏 F1 多入口回归）；OP-003/OP-006/OP-009/OP-012 不适用，拒绝。

### OP-008 (hit: operator; tag 测试 / 门禁)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 本轮核心任务是关闭 F3 与 F4：必须在提交 D3 后的干净树上独占实跑 npm run check 并采样无并发，把结果写至外置忽略路径 .scratch/next-phase-20261222/rework-02-postcommit/，杜绝用提交前快照或并发结果当最终树绿证。
- Evidence: operator ledger OP-008；2026-12-23 lesson suggest --include-kit --role=builder --tag=门禁 --limit=5 --json

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 本轮返修须保证测试契约在独立单跑（tests/fixed-layout.test.ts）、上轮 6 个 F1/路由定向测试文件以及全量 npm run check 之间结果一致，不因局部调整或旧回归退化引入入口分歧。
- Evidence: project ledger L-001；2026-12-23 lesson suggest --include-kit --role=builder --tag=测试 --limit=5 --json

### Rejected

- OP-003: linked worktree hooks 安装路径规则；本返修不改动 git hooks。
- OP-006: doc_impact 声明与 DOC-01 交叉校验规则；本返修无文档更新，已按规范在 doc_impact.note 说明。
- OP-009: 临时锁文件与封存 manifest 顺序；本返修不涉及锁或封存实现。
- OP-012: 预算 reserve/begin 生命周期与只读 evidence root 负例；本返修不涉及预算。

## Document impact

- Note: 仅为二轮返修最小修复 tests/fixed-layout.test.ts 并同步更新 tests/fixed-layout-custody.test.ts:748 的 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 常量，同时新增 REWORK-02 证据与交付回执，提交后最终树全量验证产物写入仓库忽略路径 .scratch/next-phase-20261222/rework-02-postcommit/；不更新 CLI help、README、docs/DESIGN.md、skills 或任何旧文档/旧历史证据。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] tracked 写集严格限于 allowed_paths 四项（tests/fixed-layout.test.ts、tests/fixed-layout-custody.test.ts、REWORK-02 evidence/**、REWORK-02 回执）；若需触碰其他受跟踪路径立即停报 lead，绝不悄然扩写。
- [ ] 严禁删弱、跳过或放宽 tests/fixed-layout.test.ts C1–C7 或 tests/fixed-layout-custody.test.ts（含 :917/:1132）任何断言或测试语义；tests/fixed-layout-custody.test.ts 仅允许把第 748 行 MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts'] 更新为最终 D3 中 tests/fixed-layout.test.ts 的实际 sha256，严禁改其他常量/测试或 src/ 产品代码。
- [ ] 严禁删改旧 REWORK-01/AUD 或 PF-LAYOUT 历史证据或重写历史；必须如实更正 F4 并将旧 D2 失败保留在历史记录中。
- [ ] 严禁把提交前快照或非独占/中断运行冒充最终树全量绿证，亦严禁在 D3 提交内回执预称 post-commit 已通过；提交后独占 npm run check 产物只写忽略目录 .scratch/next-phase-20261222/rework-02-postcommit/。
- [ ] 不调用真实模型/网络/宿主，不读凭据；仅交付 READY_FOR_REVIEW，绝不自称 ACCEPTED，不执行 gate/merge/push。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: 在返修工作树实跑 npm run typecheck、npm run docs:check、node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --json、node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md --json、node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md --base=${PF_S3_OID:?} --json、git diff --check ${PF_S3_OID:?} HEAD；全部记录真实 argv/cwd/exit/计数/sha256。
- Unit/integration: 先红（未修 S3/D2 上 node --test tests/fixed-layout.test.ts exit 1，8/9，C7 ENOBUFS）→ 后绿（修后同命令 exit 0，9/9）；同步更新 tests/fixed-layout-custody.test.ts:748 为最终 tests/fixed-layout.test.ts 的实际 sha256 后实跑 node --test tests/fixed-layout-custody.test.ts（exit 0）；实跑 6 个核心定向测试 node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts（exit 0）；固化 D3 提交并确认 clean 后，在干净最终树上按 OP-008 独占实跑 npm run check（必须 exit 0，含 custody 全部通过）并将日志与 manifest.json 写至 .scratch/next-phase-20261222/rework-02-postcommit/。
- Negative cases: 未修代码上 tests/fixed-layout.test.ts C7 真实触发 spawnSync git ENOBUFS（git archive > 64MiB）；未更新 custody :748 时旧哈希 5c3d5e37... 真实触发 custody :917/:1132 2 项失败（失败日志保留不删）；修后 C7 的 4 个负例变异检查（byte-edit、extra-file、missing-file、over-deleted-neighbor）与 custody 摘要断言保持原强度全部通过；无 S3 绑定即停报 BLOCKED。
- Unverified: 真实模型、网络、宿主、凭据、OS 沙箱、真实身份签名、并发多用户、供应商账单以及 flow run --managed 独立路径均未验证；非 macOS/其他 Node 版本下更高归档体量上限亦未覆盖；D3 提交内回执在 post-commit 实跑前不预称已通过。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 改动高度聚焦：仅调整 tests/fixed-layout.test.ts C7 归档缓冲上限并同步更新 tests/fixed-layout-custody.test.ts:748 迁移摘要常量、复现红转绿、跑 custody 与 6 个定向测试及静态检查、固化单提交 D3、再在 D3 干净树独占实跑一次 npm run check（约 5.5 分钟）并归档外置 manifest；全离线无真实模型。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: true
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否签收仅修 F3（tests/fixed-layout.test.ts C7 归档缓冲上限 + tests/fixed-layout-custody.test.ts:748 迁移摘要同步）与 F4（旧快照更正 + D3 提交后外置独占全量证明）的二轮返修任务，并在冻结 S3 绑定后派工？
- options: A（签收并冻结 S3 后派工，完成后交独立审计 PF-DUAL-SEAT-WORKFLOW-01-REWORK-02-AUD 复审）/ B（要求调整范围或路径）
- recommendation: A：仅改 tests/fixed-layout.test.ts C7 归档缓冲上限与 tests/fixed-layout-custody.test.ts:748 迁移摘要常量两处最小变更且不改 src/、不触旧证据，用外置忽略目录打破最终树全量验证自指循环，随后由独立只读复审闭环。
- consequence: 签收只授权离线返修施工，不等于接受 D0/D2 或放行真实模型/合并/push；必须待 D3 交付、外置全量 exit 0 及独立复审后由 lead 裁决。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不读取外部导出原件、不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要（绝非 `canonicalPlanningPackageDigest` 单文件自摘要），并已通过 E1-A 准入一致性核验；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。作者席不替 lead 审签、不派工、不改实现、不替代独立审计或 gate。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（基线绑定、分支拓扑与唯一提交 D3）

- 判据：C1
- 执行角色：builder（可写，仅限 allowed_paths；本步骤含只读基线检查与最终单提交 D3）
- 工具：git、文件读取
- 工作目录：lead 派工绑定的返修工作树绝对路径 `${PF_D3_WORKTREE:?}`（先用 `git rev-parse --show-toplevel` 核对）
- 输入：lead 派工绑定的 `PF_S3_OID`、`PF_D3_WORKTREE`、历史基线 `D2=85be21205762f76eb71fdd2bffac849f0b568ff2` 与 `D0=7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`
- 精确命令或发现方法：`git rev-parse --show-toplevel && git status --porcelain=v1 && git rev-parse HEAD HEAD^{tree} && git merge-base --is-ancestor 85be21205762f76eb71fdd2bffac849f0b568ff2 HEAD && git merge-base --is-ancestor 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc HEAD && git rev-parse pf-dual-seat-workflow-01`；完成 C2–C6 后在 `${PF_D3_WORKTREE:?}` 执行 `git add -- tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md && git commit -m "PF-DUAL-SEAT-WORKFLOW-01-REWORK-02: fix C7 archive buffer, sync custody digest and record F3/F4 evidence" && git show -s --format="%H %P %s" HEAD && git status --porcelain=v1`
- 预期退出码：各命令均 exit 0；提交前 `HEAD === ${PF_S3_OID:?}`，提交后唯一父 `=== ${PF_S3_OID:?}` 且 `status` 为空
- 关键输出：`D3` 完整 40 位 SHA、唯一父 `S3`、`D3^{tree}`、`pf-dual-seat-workflow-01 === 7ecb548ac10778d6201ccdfc41cf11b5e23d5afc`、clean 工作树
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C1-baseline-commit-scope.md`
- 失败时如何记/停：缺 `PF_S3_OID`/`PF_D3_WORKTREE`、工作树非 clean 或祖先链不符立即停报 lead `BLOCKED`，不得猜定或改 `main`

### C2 执行路线（F3 最小安全修复与 custody :748 迁移摘要同步）

- 判据：C2
- 执行角色：builder（可写，仅修改 `tests/fixed-layout.test.ts` 与 `tests/fixed-layout-custody.test.ts:748`）
- 工具：文件编辑、shasum、git diff
- 工作目录：`${PF_D3_WORKTREE:?}`
- 输入：`tests/fixed-layout.test.ts` 第 824–982 行（重点第 935–937 行 `git archive` 与第 876–877 行 `cat-file --batch`）；`tests/fixed-layout-custody.test.ts` 第 741–751 行与第 911–919、1130–1136 行
- 精确命令或发现方法：编辑 `tests/fixed-layout.test.ts` 将 C7 `git archive` 缓冲上限由 64MiB 合理提至 `>= 256 * 1024 * 1024`（或等价 `--output=tarPath` 最小安全修复），运行 `shasum -a 256 tests/fixed-layout.test.ts` 取得最终新摘要（当前实测 `d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153`），仅把 `tests/fixed-layout-custody.test.ts` 第 748 行 `MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']` 更新为该实际 sha256；随后核验 `git -c core.quotePath=false diff -- tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts && git diff --stat -- src/`
- 预期退出码：exit 0；`git diff --stat -- src/` 输出为空
- 关键输出：`tests/fixed-layout.test.ts` 仅 C7 缓冲上限/归档落盘最小 hunk（C1–C7 所有断言、`slicePaths`、`compareMaps` 与 4 个负例变异检查原封不动）；`tests/fixed-layout-custody.test.ts` 仅第 748 行 1 行摘要值更新且等于 `shasum -a 256 tests/fixed-layout.test.ts`，其余常量/断言/测试与旧 evidence 零改动
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C2-f3-buffer-fix.md`
- 失败时如何记/停：若发现需改 `allowed_paths` 以外任何文件或无法在不弱化断言下修复，立即停报 lead，绝不扩写

### C3 执行路线（先红后绿、custody 复验、6 个定向测试与静态检查）

- 判据：C3
- 执行角色：builder（可写证据日志、只读执行测试命令）
- 工具：node、npm、git、shasum
- 工作目录：`${PF_D3_WORKTREE:?}`
- 输入：未修 `S3`（红态）与修后工作树（绿态）
- 精确命令或发现方法：修前先跑 `git archive --format=tar HEAD | wc -c` 与 `node --test tests/fixed-layout.test.ts`（保存红态日志）；修好 `tests/fixed-layout.test.ts` 并同步更新 `tests/fixed-layout-custody.test.ts:748` 后，跑 `shasum -a 256 tests/fixed-layout.test.ts`、`node --test tests/fixed-layout.test.ts`、`node --test tests/fixed-layout-custody.test.ts`、`node --test tests/dual-seat.test.ts tests/run.test.ts tests/dispatch.test.ts tests/role-view-wiring.test.ts tests/model-routing.test.ts tests/routing-shadow.test.ts`、`npm run typecheck`、`npm run docs:check`，并对每份原始日志计算 `shasum -a 256`（此前因旧哈希触发的 custody 失败日志原样保留）
- 预期退出码：修前 fixed-layout 必须 **exit 1**（ENOBUFS）；修后 fixed-layout、fixed-layout-custody、6 文件定向、typecheck、docs:check 全部 **exit 0**
- 关键输出：红态 `9 tests / 8 pass / 1 fail` + `spawnSync git ENOBUFS` + archive bytes > 67,108,864；绿态 `9 tests / 9 pass / 0 fail`；`fixed-layout-custody` 0 fail（`:917/:1132` 与新常量一致通过）；定向 6 文件 0 fail（记录真实总数与 duration）；typecheck 与 docs:check 无报错
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C3-red-green-and-targeted.md`
- 失败时如何记/停：任一预期绿态非 0 或未真实复现红态，原样保留失败日志并停报 lead，不得删除或伪造

### C4 执行路线（F4 历史更正与旧证据保全）

- 判据：C4
- 执行角色：builder（对旧证据只读，写本轮新证据与回执）
- 工具：git、文件读取
- 工作目录：`${PF_D3_WORKTREE:?}`
- 输入：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01/manifests/full-check-exclusive-final.json`、`docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD.md`、`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01-AUD/C5-regression-fullcheck-f2.md`
- 精确命令或发现方法：只读核对 `git show -s --format="%H %cI" 85be21205762f76eb71fdd2bffac849f0b568ff2` 与 `git -c core.quotePath=false diff --name-status ${PF_S3_OID:?} -- docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-01 docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-01.md docs/engineering/evidence/PF-LAYOUT-01 docs/engineering/evidence/PF-LAYOUT-02`
- 预期退出码：exit 0，旧路径 diff 输出为空
- 关键输出：时间线逐项对照（12:21:12Z–12:26:38Z 早于 D2 提交 12:28:56Z）、明确将旧 final 更正为提交前快照、保留 D2 失败事实与旧 PF-LAYOUT 历史证据、区分提交前快照与提交后外置证明
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C4-f4-correction-and-history.md`
- 失败时如何记/停：发现任何旧证据被改动立即撤销并停报 lead

### C5 执行路线（D3 提交后干净最终树独占全量 npm run check）

- 判据：C5
- 执行角色：builder（提交 D3 后对受跟踪树只读，仅写仓库外忽略目录 `.scratch/next-phase-20261222/rework-02-postcommit/`）
- 工具：git、ps、npm、node、shasum
- 工作目录：`${PF_D3_WORKTREE:?}`（必须在唯一提交 `D3` 完成且 `git status --porcelain=v1` 为空后执行）
- 输入：已固化的干净 `D3` 提交树
- 精确命令或发现方法：建目录 `mkdir -p /Applications/My_everything/dsh/project-flow/.scratch/next-phase-20261222/rework-02-postcommit`；记录 `git rev-parse HEAD HEAD^{tree} && git status --porcelain=v1 && git archive --format=tar HEAD | wc -c && shasum -a 256 tests/fixed-layout.test.ts` 到 `d3-tree-meta.txt`；先采证 `ps -eo pid,ppid,etime,command | grep -E "node --test|npm run check|npm test" | grep -v grep`（须 0 行并发）存 `pre-procs.log`；运行期间每 3 秒采样存 `process-samples.log`；独占执行 `npm run check`（stdout/stderr/exit 分别落盘）及 `node --test tests/fixed-layout.test.ts`（stdout/exit 落盘）与 `node --test tests/fixed-layout-custody.test.ts`；对全部外置日志跑 `shasum -a 256` 并写入 `manifest.json`；结束后复核 `git status --porcelain=v1` 为空并在最终交付消息回报 lead
- 预期退出码：`npm run check` 必须真实 **exit 0**，`node --test tests/fixed-layout.test.ts` 与 `node --test tests/fixed-layout-custody.test.ts` 均 **exit 0**，结束 `git status --porcelain=v1` 空
- 关键输出：`2503/2503`（或届时真实全量总数，含 custody 全部通过，0 fail/0 cancelled/0 skipped/0 todo）、`duration_ms`、commit SHA=`D3`、`D3^{tree}`、D3 中 `tests/fixed-layout.test.ts` 实际 sha256、0 并发采样、各外置文件 bytes 与 sha256
- 证据路径：仓库内约定说明 `docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C5-postcommit-exclusive-full-check.md`；提交后外置实证 `/Applications/My_everything/dsh/project-flow/.scratch/next-phase-20261222/rework-02-postcommit/manifest.json` 及全部原始日志
- 失败时如何记/停：若有并发进程先等待；若 `npm run check` 非 0 或中断，原样保留失败/中断日志，绝不得声称通过或以 `READY_FOR_REVIEW` 交付，停报 lead

### C6 执行路线（最小写集、机械自检与十节回执）

- 判据：C6
- 执行角色：builder（可写回执与证据；运行只读 CLI 校验）
- 工具：git、node CLI（`task validate`、`receipt-helper`、`check-return`）
- 工作目录：`${PF_D3_WORKTREE:?}`
- 输入：任务包 JSON、十节回执 `交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md`、lead 绑定的 `${PF_S3_OID:?}`
- 精确命令或发现方法：`git -c core.quotePath=false diff --name-status --no-renames ${PF_S3_OID:?}`、`git diff --check ${PF_S3_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --json`、`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md --json`、`node src/cli.ts check-return --task=docs/engineering/tasks/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.task.json --receipt=docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md --base=${PF_S3_OID:?} --json`（具体 flag 如需复核可跑 `node src/cli.ts help`）
- 预期退出码：全部 **exit 0**；`task validate` errors=[]；`receipt-helper` findings=[]；`check-return` errors=0（CR-12 自列回执 warning 如实记录）
- 关键输出：写集仅 4 类 allowed 路径（含 `tests/fixed-layout-custody.test.ts` 仅第 748 行摘要同步）、0 whitespace error、机械校验全过、回执为 `READY_FOR_REVIEW` 且不预称 post-commit 通过
- 证据路径：`docs/engineering/evidence/PF-DUAL-SEAT-WORKFLOW-01-REWORK-02/C6-scope-receipt-delivery.md`
- 失败时如何记/停：任一校验报错或越界路径即停修正并留存失败记录；绝不跳过校验或擅自跑 gate/merge/push

### 冻结长输入记录

无（本任务不依赖超过 20 行的外部验证脚本或长夹具，全部验证均为仓库既有 CLI、git 与 `node --test` 标准命令）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-DUAL-SEAT-WORKFLOW-01-REWORK-02.md
- Hand off: stage and commit the implementation and delivery receipt; never push
- Check return: run and require a passing check-return for the fixed base
- Report back: changed files, commands and exit codes, unverified items, deviations
