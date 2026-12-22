---
title: "E1-B2：前台 flow run 的 run-evidence 接线（独立 clone、显式证据包、诚实 unknown）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L3
review_level: L3
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 875de72d2497ae75a272ab32fc353bab921a4dad
authoring:
  seat: Astra
  output_ref: astra-01/PF-RUN-EVIDENCE-02/v1
  content_sha256: 55d9138446a421a6ef789a701d3518738cf407e88ca3b1585cf7d3a97d1e1518
---

# PF-RUN-EVIDENCE-02 · E1-B2：前台 flow run 的 run-evidence 接线（独立 clone、显式证据包、诚实 unknown）

> 状态：Astra E1-B2 首片草案；**未审签、未派工、未落 tracked**，不得据此开工。lead 复核并另行 setup 后签发。本包只做 B2，不是完整 E1-B 或 E1 收口。

## 1. 定位、基线与已核事实

- 作者观察 H：`875de72d2497ae75a272ab32fc353bab921a4dad`（tree `8c65db3e343aad4bfbc175200abd50e61bd805cd`，main）。Astra 写稿时 `git status --porcelain=v1 -uall` 为空。真实施工基线以 lead 冻结 setup S（`PF_SETUP_OID`）为准；`delivery.base: HEAD` 由执行入口派工时解析为 S。**H 不是 S，不能用 H 替代 S 做 diff/check-return。**
- 前置已验收：PF-RUN-EVIDENCE-01（独立 run-evidence 协议）仍按其证据 C1–C4 执行；PF-RUN-BUDGET-01（E1-B1）与其审计 PF-STAGE-AUD-05 已接受并合并到 875de72（验收记录 `docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md`）。B1 只做了前台 `flow run` 的显式本地预算接线，没有接 evidence。
- lead 已拍板 D1–D5 全为推荐 A：**B2-only**；调用方/lead/ops 预置独立 clean clone 经现有 `--dir`；baseline 复用 runner 的 `delivery.base` 解析值且等于 clone 运行前 HEAD；begin/seal 抽可导入 I/O 服务、CLI 变薄、verify 独立；首片证据选项与 B1 预算选项及 `--managed` 显式互斥。B3 的 D6–D8 另案，不在本包。
- lead 未单独规定的两个可执行细节在本草案中取最小 fail-closed：① 证据模式只观测一次 invocation（只跑 attempt 1、不 fallback；单 claim/manifest 只有一个 exitCode/completion；换 label 重试由调用方控制）；② 证据启用时 `RunResult.ok` 还须以 seal 完整性与 classification=success 为必要条件，unknown/failure/seal 失败为 false、非 0 退出（只有参数/目录/基线等预检拒绝才 exit 2）。若 lead 想保留 retry 或让 unknown 不影响 run 退出，请在签前改 C2/C4，不由 builder 自行解释。
- run-evidence claim 的 sessionId 使用本次 runId，作为**本地 invocation 关联**，不声称原生 provider session；不得用 `FLOW_SESSION_ID` 或文本推断冒充结构化 session。`session-trace`、`final` 等仍按真实观察缺失（见 C4）。

## 2. 要实现什么

1. 在 `src/cli.ts` 的 `runRun` 加 `--run-evidence-root=<dir>` 与 `--run-evidence-label=<id>`，并要求同时给出且非空；透传 `RunOptions`。没有证据选项时 legacy 行为/结构不变。`--managed`、`--dry-run`、任一 B1 预算选项与证据选项混用均 exit 2；不静默忽略，不能先启动后补证据。
2. 复用 `delivery.base` 的既有解析得到完整 `baseSha`。证据模式要求实际 `--dir` 是干净的独立 clone（checkout 根、realpath 与 task.repo.path 不同、common-dir 不同、HEAD==baseSha、status 为空），不新增隐藏 workspace、不自动 clone。已知预检拒绝必须早于 root/label/claim/capture、queue/start 与 spawn，且不改 clone。
3. 把 `src/tools/run-evidence.ts` 的 begin/seal I/O 主体最少抽取到 `src/commands/run-evidence.ts`，runner import 同一个实现；原 tools CLI 仅留参数/输出/退出码适配，verify 保持独立且不在 runner 热路径。core 保持纯；不改已验收协议/锁顺序/JSON 字段/退出码。
4. 在全部纯预检且生成 runId 之后、首个 attempt 的 queue/start 与 spawn 前调用 begin；记录同一 workspace、baseSha、label、task 原文、sessionId=runId。证据模式下只执行一次 attempt。结束后（包括非零、timeout、spawn error、本地异常）用实际观察构造 capture 并 seal 恰一次。
5. capture 必须诚实：request 是实际未截断 argv/stdin；stdout/stderr 是原始字节（含 CRLF/无效 UTF-8，不能 decode 后重编码）；exitCode 用真实 status；不能从 exit 0 推断 completion/outputComplete；不得伪造 final、session-trace、budget-before/after、tempWrites/tempAllowlist/toolPermissions/usage。缺者显式 missing/null 并进 reasons；仅有进程事实时必须 classification=unknown。已有完整 fixture 的服务/CLI 正例仍可 success。
6. 仅证据模式在 `RunResult` 增加可选 `runEvidence`（至少 ok、label、pack、baseline、invocationId、sessionId、classification、verification.status、manifestSha256、reasons），`--json` 与 human 报告可读；evidence 失败不重试、不覆盖、不吞错。无证据选项时不出现 `runEvidence`。
7. 新增离线 `tests/run-evidence-runner.test.ts` 至少 22 个测试；保持 `tests/run-evidence.test.ts`/`tests/run.test.ts`/`tests/run-budget.test.ts` 回归通过；跑 typecheck、docs:check、全量 check 并形成提交 D 与十节回执。

### 生命周期顺序（只读合同摘要）

```text
runTask 既有预检/配置/baseSha/runId
  → evidence 纯预检（不创建任何证据文件/claim）
  → begin（同一 --dir、baseSha、label、task 原文、sessionId=runId）
  → queue → start → spawn 一次 attempt
  → 收集原始字节/真实 exitCode/缺观察
  → seal（恰一次）→ set runEvidence → return
```

预算选项在本包与证据选项互斥，所以本顺序没有 reserve/settle；以后合包必须另立合同，不能在本包偷偷加入。

## 3. 明确不做（non-goals）

- 不做 B3/run-continue、不定义或自动产生 provider 的 completion/truncation/session 观察，不自动发起第二次同 session 调用；不碰真实模型、网络、凭据或真实宿主。
- 不与 B1 --budget-ledger/--budget-approval-ref 组合，不接 --managed，不接 --dry-run；不改 budget-gate、managed-job、run-continue、现有证据索引/账本/任务/回执/文档。
- 不自动创建、clone、移动或清理独立工作区，不引入隐藏 --workspace/第二 --dir；不改 --dir 是执行 cwd/回执/账本根的原语义。
- 不改变已验收 run-evidence 的纯 core 语义或 CLI 的 verify 规则，不用 verify 替代 runner 的 seal，也不把 observation-only 说成 OS 强制安全证明。
- 不写 docs/DESIGN.md、AGENTS.md、skills、docs/kit 或其它正文文档；不改 task/book（setup 冻结字节）、既有任务/回执/证据/经验账本。
- 不将 classification=unknown 伪称 success，不以 exit 0、无 spawn error、空数组或猜测补齐缺失 role/metadata；不把 E1-B2 或 E1-B 说成已全部收口。
- 不 push、不 gate、不合并 main、不发布；只在 lead 给的 base 上按 delivery 做本地提交与回执。

## 4. 红线（red lines）

- 写入只限 allowed_paths 中的普通文件；特别是不得改 docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json、任务书、PF-RUN-EVIDENCE-01 包、PF-RUN-BUDGET-01 包、预算 gate/ledger、managed-job、旧证据、配置、docs 或经验账本。
- 所有证据判断取自实际执行/实际读回：退出码原样取得（不得被管道吞掉），每条判据给 file:line/命令/exit/关键输出；未实际跑就写未验证，不得照抄。
- begin 只能在全部已知纯预检通过后调用，且必须先于本次 attempt 的 queue/start 行与 spawn；候选拒绝/异常不得留下 claim 改写、attempt ledger 或子进程。
- fail closed：缺观察必须显式 missing/unknown；不能伪造 completion/outputComplete/final/session-trace/temp* /toolPermissions/usage。seal 失败不得重试、覆盖、修复或吞错；不把 verify 输出当 runner 自动验证。
- 不 checkout/reset/stash 其它 worktree，不自动 clone、不修改预置 clone 之外的仓库，不改 task/book；不跑真实 provider/网络；读不到/权限拒绝停下报告，不能绕过。
- 任何前置不符、基线不一致、需要扩大 allowed_paths、需要真实模型/网络/新预算或修改直接依赖时，停报 lead；不得自行放宽本任务包。

## 5. 必须读取的来源（required_reading）

- `AGENTS.md` — 角色、路径、交付、经验与硬线
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `skills/project-flow-builder/SKILL.md` — builder 操作与回执
- `.scratch/next-phase-20261222/astra/e1b2-b3-options.md` — lead 采纳的 D1–D5 推荐与 B2/B3 边界（只读决策材料，不是任务包）
- `docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md` — E1-B1 验收记录与本包的前置
- `docs/engineering/tasks/PF-RUN-EVIDENCE-01.task.json` — 已验收 run-evidence 合同（只读，不改协议）
- `docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-01.md` — run-evidence C1–C6 与已知接入口
- `docs/engineering/tasks/交付-PF-RUN-EVIDENCE-01.md` — run-evidence 回执、工具接口与未验证
- `docs/engineering/evidence/PF-RUN-EVIDENCE-01/**` — run-evidence 的正反证据与封存/verify 测试
- `docs/engineering/tasks/PF-RUN-BUDGET-01.task.json` — B1 已验收合同；互斥边界和错误口径
- `docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md` — B1 任务书；drain/ledger 互斥背景
- `docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md` — B1 实际接线与 OP-010 经验
- `docs/engineering/evidence/PF-RUN-BUDGET-01/**` — B1 证据与全量日志
- `src/core/run-evidence.ts` — 纯核心：RAW_ROLES、capture metadata、classification、verifyPackIntegrity、assembleSummary
- `src/tools/run-evidence.ts` — 现有 begin/seal/verify I/O、参数、锁顺序与入口（待抽服务）
- `src/commands/run.ts` — runTask 预检、baseSha、runId、attempt/queue/start/spawn、预算接入口、结果
- `src/commands/run-budget.ts` — B1 接线 helper 与错误分类先例（只读）
- `src/core/run-budget.ts` — B1 本地预算摘要类型（只读）
- `src/core/run-usage.ts` — RunUsage 捕获的字段与既有未知语义（只读）
- `src/core/models.ts` — renderCommand 的 argv/stdin、timeout/模型身份
- `src/core/e1-admission.ts` — admission 快照与 task 原文字节语义（只读）
- `src/cli.ts` — runRun 参数解析/帮助、RunOptions 传递与输入错误映射
- `src/commands/managed-job.ts` — --managed 前置及为何不接入（只读）
- `tests/run-evidence.test.ts` — 已验收 run-evidence 正反测试（回归必须保留）
- `tests/run.test.ts` — 现有 runTask 生命周期/fallback/账本测试
- `tests/run-budget.test.ts` — B1 预算互斥与退出语义回归
- `docs/DESIGN.md` — 现有数据流与边界（资料，以当前源码为准）

## 6. 写入边界、交付与回执

仅允许写这些普通文件（不得新增或修改其它 tracked 文件）：

- `src/core/run-evidence.ts`
- `src/commands/run-evidence.ts`
- `src/commands/run.ts`
- `src/cli.ts`
- `src/tools/run-evidence.ts`
- `tests/run-evidence.test.ts`
- `tests/run-evidence-runner.test.ts`
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/**`
- `docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md`

- 任务包 `docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json` 与任务书 `docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md` 由 lead setup 冻结、只能读；其字节以 S 为准。
- 只写上述 allowed 的源码/测试/证据/回执；其它源码、核心与工具、旧任务/回执/证据、经验账本、docs、skills、配置和 gate 材料均只读。详见 task JSON forbidden_paths。
- 回执 `docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md` 按 `output_schema.sections` 十节同序：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。每条给实际命令、exit、关键输出与证据路径；无内容写无/无新增。
- 证据路径为 `docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md` … `C6.md`，可附日志。所有结论来自实际执行/读回，不能用回执自报替代。
- delivery：`requireCommit=true`，`checkReturn=true`，`base: HEAD`。在 lead 提供的工作区以冻结 S 为 base 做本地受测提交 D 即可；不 push、不 gate、不合并 main。
- estimate：180 分钟 primary + 120 分钟 extension，confidence=medium；calls=null、tokens=null。只是估算，不是网络/模型/花费授权。

## 7. 判据 C1–C6（原文，与 task JSON 一致）

- **C1** 范围、显式选项与兼容边界。在 main 875de72d2497ae75a272ab32fc353bab921a4dad 的 src/cli.ts:916 runRun 与 src/commands/run.ts:457 runTask 上，只为前台 flow run 新增成对显式选项 --run-evidence-root=<dir> 与 --run-evidence-label=<id> 并透传 RunOptions；两者必须同时给出且非空，label 用既有 isValidLabel 语义。缺一、空值、非法 label 须在任何证据 claim、capture、attempt ledger、executor spawn 前按 RunInputError 的既有输入错误结构 exit 2（无栈）。--managed 与任一证据选项混用、证据选项与任一 --budget-ledger/--budget-approval-ref 混用、证据选项与 --dry-run 混用，均须 exit 2 且不得开始 managed job、reserve、begin 或 spawn。没给证据选项时不调用 run-evidence I/O、不创建 evidence 目录、不增加 runEvidence，旧 run 的 JSON 结构/退出码/重试 fallback/原测试保持。node src/cli.ts help 与 RUN_USAGE 列出两个新选项与互斥语义。证据 docs/engineering/evidence/PF-RUN-EVIDENCE-02/C1.md。

- **C2** 独立 clean clone、baseline 与 begin 绑定，拒绝先于副作用。证据模式必须复用 delivery.base 的既有解析得到完整 baseSha（证据模式无论 delivery 标志如何都必须解析并有完整 OID）；在任何 claim、queue/start 行和 executor spawn 前，要求实际 --dir 解析路径满足：自身为 git checkout 根、realpath(--dir) != realpath(task.repo.path)、git common-dir 与 task repo 不同（linked worktree 拒）、HEAD == baseSha、git status --porcelain=v1 --untracked-files=all 为空。通过后严格把同一 realpath(--dir) 作为 begin --workspace、--baseline=baseSha；claim 的 taskSha256 与本次 admission 的 task 原文字节一致，sessionId 用本次 runId（仅本地 invocation 关联，不声称 provider 原生 session；不用 FLOW_SESSION_ID），label 即显式 label。不得自动 clone，不得新增隐藏 --workspace 或代跑目录；不得用 task JSON repo.head/tree 作 baseline。任何上述已知预检拒绝必须发生在创建 root/label 目录、claim、capture、queue/start/quota/agent-runs 行或 spawn 之前，且不改 clone；begin 自身拒绝（如 label 已占用）也不得改写原 claim、写 attempt ledger 或 spawn。证据模式首片只观测一次 invocation：只执行 attempt 1，不 fallback、不创建第二个包；调用方重试须换新 label。证据 docs/engineering/evidence/PF-RUN-EVIDENCE-02/C2.md。

- **C3** 可导入 I/O 服务与原有 CLI。新增 src/commands/run-evidence.ts，把 src/tools/run-evidence.ts 的 begin/seal I/O 主体移入该服务并导出可调用 API；src/tools/run-evidence.ts 只保留 argv 解析、emit、退出码适配并调用同一实现，不得复制逻辑。服务被 import 时不得读写 stdout/process.exitCode 或执行 argv；runner 通过 import 调用，不用子进程或解析 CLI JSON。保留既有 begin/seal/verify CLI 的参数、JSON 字段、exit code 与失败不改原字节语义；verify 继续由独立 CLI 对磁盘原件和 manifest 做复验，不在 runner 热路径自动调用。src/core/run-evidence.ts 保持纯函数（若增 helper 不得 I/O）；原测试覆盖的 seal 锁→manifest→最终快照顺序与清理不得改变。tests/run-evidence.test.ts 全量通过，不删除或弱化旧断言。证据 docs/engineering/evidence/PF-RUN-EVIDENCE-02/C3.md。

- **C4** Runner 生命周期、原始字节与诚实 unknown。证据模式下，runTask 在通过全部纯预检并生成 runId 后、首个 attempt 的 queue/start 与 spawn 前调用同一服务的 begin；begin 失败立即停止且无 attempt ledger/spawn。成功则只在受观测 attempt（首片限一次）上执行，结束后（exit 0/non-0、quota/auth、timeout、spawn error 或本地异常）同一路径必须尝试 seal 恰一次。capture 由该 attempt 真实观察构造，且与 pack/workspace 分离：request 用实际未截断 argv/stdin；stdout/stderr 保存 spawn 返回的原始字节（不得 UTF-8 解码后重编码；CRLF/无效 UTF-8 字节保留）；exitCode 用真实 result.status（未知则空，不用 status ?? 1）；不得从 exit 0/无 spawn error 推断 completion 或 outputComplete，不得伪造 final、session-trace、budget-before、budget-after、tempWrites、tempAllowlist、toolPermissions 或 usage，缺角色/未知观察必须显式 missing/null 并进入 reasons。只有进程事实的 fake 必须得到 classification=unknown，不能 success；已有完整 capture fixture 通过抽取服务或独立 CLI 仍应可 success。仅证据模式时 RunResult 增加可选 runEvidence 摘要（至少 ok、label、pack、baseline、invocationId、sessionId、classification、verification.status、manifestSha256、reasons），--json 和 human 报告可读；证据启用时 RunResult.ok 还须满足 seal 完整性 verified 且 classification=success（同时仍须原交付契约成立）；unknown/failure/seal 失败为 false 且命令非 0 退出（预检输入错误才 exit 2）；seal 失败不得重试、覆盖或吞错。无证据选项时不得出现 runEvidence。证据 docs/engineering/evidence/PF-RUN-EVIDENCE-02/C4.md。

- **C5** 离线测试、独立 verify 与全量自检。新增 tests/run-evidence-runner.test.ts（node:test/assert；仅临时目录/本地 git 仓库与独立 clone、临时 models.json/FLOW_HOME、本地 fake executable；无网络、真实模型、DSH host 或真实预算授权），至少 22 个测试，覆盖：成对选项/空值/非法 label、--dry-run、两个预算选项、--managed 的互斥与无副作用；无证据 legacy 的 JSON 不含 runEvidence 且不创建目录；--dir 为 task repo、非 checkout 根、linked worktree/共享 common-dir、脏、HEAD!=baseline、无法解析 base 时均在 claim/ledger/spawn 前拒绝且无新副作用；label 占用不改旧 claim；begin 先于 queue/start/spawn 且 claim 的 workspace/baseline/sessionId/taskSha 正确；普通 fake 的 begin→attempt→seal，manifest 七角色逐项 present/missing 且 missing 有原因；raw stdout/stderr（含 CRLF 或无效 UTF-8 字节）按字节保留；缺 completion/outputComplete 等只能 unknown 且不得 success；timeout、spawn error、本地异常仍 seal；完整 fixture（服务或 CLI）仍可 success；外部独立 verify 对 runner 封存包成功，封存后改一字节/删件等失败（重读磁盘，不仅信 manifest）。禁改被审文件修复。cwd 仓库根实跑：node --test tests/run-evidence-runner.test.ts tests/run-evidence.test.ts tests/run.test.ts tests/run-budget.test.ts 全部 exit 0；npm run typecheck、npm run docs:check、npm run check exit 0（全量按 OP-008 独占；若工具/权限受限原样记未验证，不绕过）。证据 docs/engineering/evidence/PF-RUN-EVIDENCE-02/C5.md。

- **C6** 范围、交付门与只读边界。以 lead 冻结的 setup OID S（PF_SETUP_OID）为基线，git diff --check S 与 git -c core.quotePath=false diff --name-status --no-renames S 只能包含 allowed_paths 中的普通文件：src/core/run-evidence.ts、src/commands/run-evidence.ts、src/commands/run.ts、src/cli.ts、src/tools/run-evidence.ts、tests/run-evidence.test.ts、tests/run-evidence-runner.test.ts、docs/engineering/evidence/PF-RUN-EVIDENCE-02/**、docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md；无其它 tracked 修改、新依赖、符号链接或重命名。不得改 task/book（S 字节）、既有任务/回执/证据/账本/docs/验证脚本/旧 core。node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --json exit 0。按 delivery 合同形成本地受测提交 D 与十节完整回执（真实命令/退出码/证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现）；不 push、不 gate；缺前置、基线不一致或需扩写集须停报 lead。证据 docs/engineering/evidence/PF-RUN-EVIDENCE-02/C6.md。

## 8. baseline 源码锚点（875de72；builder 开工须按 S 重核）

- `src/cli.ts:916` `runRun`；预算 flag 在 928–929，`--managed` 分支 958 起，runTask 调用 986 起，`cwd` 仍取 process.cwd() 在 999。新增证据 flag 与互斥判断应在这些副作用分叉前。
- `src/commands/run.ts:123` `RunOptions`；457 `runTask`；644–652 `resolveGitSha(dir, delivery.base)`；720 起 `runId`；752 起 attempt 循环；800 起 attemptNumber；827–839 现有 B1 reserve 槽；842–871 queue/start 行；873–887 spawnSync/exitCode；1093–1101 usage/attempt；1103–1130 B1 settle；1210 起返回 RunResult。
- `src/core/run-evidence.ts:37` RAW_ROLES；625 `classifyRunEvidence`；827 `verifyPackIntegrity`；1031 `RunEvidenceSummary`；1072 `assembleSummary`。
- `src/tools/run-evidence.ts:339` `runBegin`；531 `runSeal`；771 `runVerify`；841 `main`；858 顶层 `process.exitCode = main(...)`。`runBegin` 当前先建 root 再验 dir；抽服务时须让 runner 的纯预检先于所有文件副作用。
- `tests/run-evidence.test.ts` 已覆盖 begin/seal/verify 正反；`tests/run.test.ts`、`tests/run-budget.test.ts` 是只读回归基础；以文件当前内容为准，不得删改或弱化旧断言。

## 9. 经验与自检

### 经验检索（实际记录）

2026-12-23 在本仓 cwd 实际运行只读三源检索：node src/cli.ts lesson suggest --include-kit --role=builder --tag=<证据|封存|原始证据|校验|验证|锁|摘要|哈希|接入|入口|退出码|错误|预算|全量|并发|测试|回执|文档|范围|独立|幂等|恢复|清单> --limit=5 --json。operator.state=ok（10 条），project 命中 L-001/L-002，kit.state=unavailable（通用经验目录不存在，未检索，不能写“无匹配”）。命中：证据/文档→OP-006；封存/清单→OP-009；校验→OP-002/OP-006/OP-009；验证→OP-007；锁→OP-001/OP-009/OP-010/L-002；接入→OP-005；入口→OP-006/L-001/L-002；退出码→OP-002；错误→OP-005/OP-010；预算→OP-010；全量→OP-005/OP-007/OP-008；并发→OP-008；测试→OP-003/OP-008/OP-009/L-001；回执→OP-006/L-002；独立→L-001；幂等→OP-004；原始证据/摘要/哈希/恢复无命中。注入 OP-009、OP-010、OP-008；其余 rejected，added=[]，未改账本/kit/GEN。

注入：OP-009（operator; tag 封存/校验）：临时锁文件必须在写 manifest 之后、读取最终快照/自验之前删除（finally 保留兜底），并用真实封存到 verify 的回归测试固定该顺序。 OP-010（operator; tag 退出码/错误）：输入与账本预检失败用 RunInputError（exit 2、input 错误结构）；运行期拒绝与结算失败折叠进 RunResult 并停止后续候选，保留稳定 code，避免把运行期错误误报成参数错误或丢失稳定 code。 OP-008（operator; tag 并发/全量）：全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码。

未注入：OP-001（通用共享状态设计经验；本包不改预算账本或新建共享协议，相关只读输入由现有 gate/evidence 管理。） OP-002（本包不新增依赖 stderr 的非阻断 warning；输入错误走既有 RunInputError。） OP-003（不安装 git hook，不涉及 linked worktree hook 路径。） OP-004（文档托管块幂等合并不在本包。） OP-005（文档检查器/config 经验不在本包；本包只改运行接线与证据服务。） OP-006（doc_impact 已由任务包 note 与 check-return 管；本包不新增 docs 更新机制。） OP-007（dev-server HMR ignore 与运行证据接线无关。） L-001（project 共享纯入口复用经验适用于已有决定；本包不新建跨入口判定，且 run-evidence 已验收不改语义。） L-002（unknown/拒绝集中纯判定已在已验收 run-evidence core；本包只接线并保留原语义，不复制新分类器。）

### 自检命令（cwd 仓库根）

- `node --test tests/run-evidence-runner.test.ts tests/run-evidence.test.ts tests/run.test.ts tests/run-budget.test.ts`
- `npm run typecheck`
- `npm run docs:check`
- `npm run check`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json --json`
- `git diff --check "${PF_SETUP_OID:?}"`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git status --short`

全量 `npm run check` 按 OP-008 独占运行；若工具层/权限限制无法完成，如实写未验证交 lead，不绕过。

## 10. 审签前需 lead 确认

- D1–D5 已拍板；本草案新增的具体语义已在 §1 列明：证据模式单 attempt、RunResult.ok 以 evidence success 为必要条件（unknown/failure 不能算通过）、sessionId=runId（非 provider session）。若不同意任一项，请直接修改 task JSON/任务书后再签发；不要由 builder 自行放宽。
- 无其它已知环境阻塞。当前 875de72 仍干净，草案只在 `.scratch`，未改 tracked。
