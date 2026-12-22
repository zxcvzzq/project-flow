---
title: "E1-B3：前台 flow run 的 run-continue 判定接线（显式 state/observation sidecar、只读摘要）"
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
verified_against: 5d17b0e1ebbf7a3fff13e939e57bfee15597b9c3
authoring:
  seat: Astra
  output_ref: astra-01/PF-RUN-CONTINUE-02/v1
  content_sha256: 18a10a105e6cda07012d49388a1deaf63a9fa4d18480f884e9601610178fd1b3
---

# PF-RUN-CONTINUE-02 · E1-B3：前台 flow run 的 run-continue 判定接线（显式 state/observation sidecar、只读摘要）

> 状态：Astra E1-B3 首片草案；**未审签、未派工、未落 tracked**，不得据此开工。lead 复核并另行 setup 后签发。本包只做 B3 的离线判定首片，不是完整 E1-B3 或 E1 收口。

## 1. 定位、基线与已核事实

- 作者观察 H：`5d17b0e1ebbf7a3fff13e939e57bfee15597b9c3`（tree `eaa683e8278d9e3c2227c9868a7d445e8f9ce7fb`，main）。Astra 写稿时 `git status --porcelain=v1 -uall` 为空。真实施工基线以 lead 冻结的 setup OID S（`PF_SETUP_OID`）为准；`delivery.base: HEAD` 由派工入口解析为 S。**H 不是 S，不能拿 H 替代 S 做 diff/check-return。**
- 前置已验收：`PF-RUN-EVIDENCE-02`（E1-B2）及独立审计 `PF-STAGE-AUD-06` 已在 `5d17b0e` 合并且 gate 通过（验收记录 `docs/engineering/review/审查-PF-RUN-EVIDENCE-02-2026-12-23.md`）；`PF-RUN-CONTINUE-01` 的 core/工具/测试已验收，`PF-RUN-BUDGET-01` 仍在。以上只读复用，不改其协议、任务、证据或测试。
- lead 已拍板 D6–D8 全为推荐 A：**显式结构化 observation sidecar**（缺失即 stop/unknown，先 fake）；首片只做 **state+observation→decide 判定与摘要**，不重 spawn、不改 argv、不接真实 provider；state 由调用方显式 JSON 提供 `sessionId/used/caps/continuationCount`，首片只读、不写 `nextState`。本包不做 B3 的真实续写/解析/持久化，也不做 B4 或更广 E1。
- 本草案采用的明确口径（lead 可签前改，不由 builder 自行放宽）：state 文件预检无效按既有输入错误 exit 2；observation 在既有 attempt/fallback 循环结束后、RunResult 返回前读取，缺失/畸形/字段缺失则调用 core decide 得 `unknown/stop` 摘要，不抛未捕获异常；`RunResult.runContinue` 只含判定摘要、不含 `nextState`，不改变原 `RunResult.ok` 或退出码（这是 advisory 报告，不是执行/验收门）。

## 2. 要实现什么

1. 在 `src/cli.ts` 的 `runRun` 只为前台 `flow run` 加 `--run-continue-state=<file>` 与 `--run-continue-observation=<file>`，经 `RunOptions` 传入 `runTask`。两者同时给出且非空才启用；缺一/空、与 `--managed`、`--dry-run`、任一 B1 预算 flag、任一 B2 evidence flag 混用时 exit 2 且无所声称的副作用（managed job、ledger、attempt、spawn 均不得开始）。未给两选项时不读两路径、不调 decide、不加 `runContinue`，旧输出/退出码/fallback/测试不变。
2. 运行前读取并校验显式 state：按现有 cwd-relative 约定解析，使用已验收 core 的 `validateState`；缺失/不可读/坏 JSON/schema 不合法 → `RunInputError` → 既有 CLI 输入错误 exit 2（无栈），且在 queue/start、ledger、spawn 前。不得从 `FLOW_SESSION_ID`、`timeoutMs`、预算 gate 或 observation 自动补 state，不得把 `observation.sessionId` 学回 null state，不得 bootstrap。state 文件只读，任何时候不写回。
3. observation 是调用方/适配器显式提供的结构化 sidecar，不是 provider 解析器：正常 attempt/fallback 循环结束后、构造 `RunResult` 前从该路径读一次。文件缺失、不可读、坏 JSON 或字段缺失/类型/枚举非法，仍调用 core `decide`（或等价无效实参）得 `classification=unknown`、`action=stop`、`sameSession=false`、`reason=UNKNOWN`，不得异常逃逸或产生 continue。不得用实际 stdout/stderr、exitCode、captureRunUsage、classifyFailure 或 FLOW_SESSION_ID 合成/改写 observation。
4. 以 core `decide` 的返回值逐字段组成 `RunResult.runContinue`（至少 `classification/action/reason/sameSession/sampleId/attemptId/sessionId/continuationCount/used/caps`）；不复制判定规则、不改 core。摘要不得含 `nextState`，不得写 nextState/状态文件。B3 模式仅在前台正常返回 RunResult 时添加 `runContinue`（原 runOk 真或假都应存在）；无选项时不得出现该字段。JSON（`serializeRunResult`）与 human 报告都可读，且必须明确是 advisory、未执行/未续写。
5. 不可改变正常 fresh-run 的候选顺序、重试/fallback、argv/stdin/env、receipt、ledger、`RunResult.ok`/退出码。即使 decision 给出 `continue_same_session`，只报告建议：不再 spawn、不增加 attempt、不注入 session、不换模型、不重试、不写状态。

## 3. 明确不做（non-goals）

- 不实现真正同 session 续写或第二次 invocation；不生成/解析 provider 的 completion/truncation/session 事件；state 不由 timeout、预算、账本或 FLOW_SESSION_ID 自动 bootstrap。只接显式 state 与显式 observation sidecar。
- 不与 B1 --budget-ledger/--budget-approval-ref 组合，不接 B2 --run-evidence-root/--run-evidence-label、--managed 或 --dry-run；不改 managed-job、budget-gate、run-evidence、run-continue core 或既有 CLI 的协议。
- 不持久化 nextState；不写回 state 或 observation；不新增 JSON 状态文件；不改 evidence/ledger/receipt 格式来藏 nextState；内部 nextState 纯结果不进入 RunResult 摘要。
- 不改既有 fresh-run 的 executor argv/stdin、候选选择、重试/fallback、账本或回执逻辑；不做真实模型、网络、凭据、宿主或费用授权，也不把它说成 provider session 观察或安全证明。
- 不写 docs/DESIGN.md、AGENTS.md、skills、docs/kit 或其它正文文档；不改 task/book、既有任务包/回执/证据/经验账本。B3 不是完整 E1-B3 或 E1 收口。
- 不 push、不 gate、不合并 main、不发布；只在 lead 冻结 base 上按 delivery 做本地提交与回执。

## 4. 红线（red lines）

- 写入只限 allowed_paths 中的普通文件；不得改 docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json、任务书、PF-RUN-CONTINUE-01 包、PF-RUN-EVIDENCE-02/PF-RUN-BUDGET-01 包、预算/evidence 实现、managed-job、run-continue core/tool、旧证据、配置、docs 或经验账本。
- 所有证据判断取自实际执行/实际读回：退出码原样取得（不得被管道吞掉），每条判据给 file:line/命令/exit/关键输出；未实际跑就写未验证，不得照抄。
- 输入与观察必须 fail closed：只有显式提供的完整 state 与 observation 才能交给 core decide 得到 continue；缺失、畸形、未知枚举、矛盾、halted、session/cap/usage 不足都必须 stop/unknown，不能自造默认值、env 或文本猜测。state 预检日志必须无副作用。
- 首片只做判定摘要：即使 action=continue_same_session 也不能重新 spawn、改 argv/stdin/env、自动重试/换模型、写入 nextState 或状态文件；RunResult.ok 和退出码不因摘要改变。
- 不 checkout/reset/stash 其它 worktree，不自动 clone、不修改预置目录之外的仓库，不改 task/book；不跑真实 provider/网络；读不到/权限拒绝停下报告，不能绕过。
- 任何前置不符、基线不一致、需要扩大 allowed_paths、需要真实模型/网络/新预算或修改直接依赖时，停报 lead；不得自行放宽本任务包。

## 5. 必须读取的来源（`required_reading`）

- `AGENTS.md` — 角色、路径、交付、经验与硬线
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `skills/project-flow-builder/SKILL.md` — builder 操作与回执
- `.scratch/next-phase-20261222/astra/e1b2-b3-options.md` — lead 采纳的 D6–D8 推荐 A 与 B3 边界（只读决策资料，不是任务包）
- `docs/engineering/review/审查-PF-RUN-EVIDENCE-02-2026-12-23.md` — E1-B2 验收记录与 merge/main 前置
- `docs/engineering/review/审查-PF-RUN-BUDGET-01-2026-12-23.md` — E1-B1 验收记录；本包与其选项互斥
- `docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json` — 已验收 run-continue core 合同（只读，不改协议）
- `docs/engineering/tasks/任务书-PF-RUN-CONTINUE-01.md` — run-continue C1–C6 与核心边界
- `docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md` — run-continue 核心交付与接口
- `docs/engineering/evidence/PF-RUN-CONTINUE-01/**` — run-continue 正反证据和状态/观察夹具
- `src/core/run-continue.ts` — RunContinueState、RunObservation、validateState、decide、nextState、haltState 的唯一语义来源
- `src/tools/run-continue.ts` — 已验收 CLI decide 的参数与 JSON 形状参考（只读）
- `tests/run-continue.test.ts` — run-continue 既有测试：continue/stop/unknown/caps 边界与夹具样式
- `docs/engineering/tasks/PF-RUN-EVIDENCE-02.task.json` — B2 已验收合同；本包与之显式互斥的边界
- `docs/engineering/tasks/任务书-PF-RUN-EVIDENCE-02.md` — B2 任务书；runner 现有证据接线和选项风格
- `docs/engineering/tasks/交付-PF-RUN-EVIDENCE-02.md` — B2 实际实现与测试位置
- `docs/engineering/evidence/PF-RUN-EVIDENCE-02/**` — B2 的证据与测试结构
- `docs/engineering/tasks/PF-RUN-BUDGET-01.task.json` — B1 已验收合同；预算选项互斥边界
- `docs/engineering/tasks/任务书-PF-RUN-BUDGET-01.md` — B1 任务书；输入错误与运行期失败语义
- `docs/engineering/tasks/交付-PF-RUN-BUDGET-01.md` — B1 实际接线与 OP-010
- `src/commands/run.ts` — runTask 预检、runId、attempt/fallback、RunResult、renderRunReport、serializeRunResult
- `src/cli.ts` — runRun 参数解析/帮助/错误映射与 RunOptions 传递
- `src/commands/run-evidence.ts` — B2 服务接口与互斥先例（只读，不改）
- `src/commands/run-budget.ts` — B1 接线 helper（只读，不改）
- `src/commands/managed-job.ts` — --managed 入口及为何不接入（只读）
- `tests/run-evidence-runner.test.ts` — B2 新套件的 fake/CLI 夹具与互斥测试样式
- `tests/run-evidence.test.ts` — run-evidence 既有契约回归
- `tests/run-budget.test.ts` — B1 回归
- `tests/run.test.ts` — 现有 runTask 生命周期/fallback/账本测试
- `src/core/run-usage.ts` — 既有 usage 捕获只用于原 legacy 路径，不作为 sidecar 观察（只读）
- `docs/DESIGN.md` — 现有数据流与边界（资料，以当前源码为准）

## 6. 写入边界、交付与回执

`allowed_paths` 仅以下五项：
- `src/cli.ts`
- `src/commands/run.ts`
- `tests/run-continue-runner.test.ts`
- `docs/engineering/evidence/PF-RUN-CONTINUE-02/**`
- `docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md`

不得修改 task/book、已验收 `run-continue` core/tool/旧测试、B1/B2 实现与文档、其它任务/回执/证据/账本、配置或帮助之外的文档。真实 diff 以 lead 冻结的 `${PF_SETUP_OID:?}` 为 base。

builder 按 `delivery`：在最终状态自行做本地实现提交 I（实现+测试）及后续证据/回执提交 D；写 `docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md`，使用 `README` 的十节 output_schema，逐条给 C1–C6 的 met/not met/unverified 或等价结论、file:line、真实命令与退出码、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。证据文件 `docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md`–`C6.md`。不 push、不 gate、不合并 main。

## 7. 判据 C1–C6（原文，与 task JSON 一致）

- **C1** 范围、显式选项与兼容边界。以起草时 main 5d17b0e1ebbf7a3fff13e939e57bfee15597b9c3（tree eaa683e8278d9e3c2227c9868a7d445e8f9ce7fb）的 src/cli.ts:917 runRun、src/commands/run.ts:134 RunOptions 与 :489 runTask 为锚点，只为前台 flow run 新增成对显式选项 --run-continue-state=<file> 与 --run-continue-observation=<file> 并传入 RunOptions。两者必须同时给出且非空（空或纯空白按空），缺一或空值须在 state 读取、queue/start、ledger 或 spawn 前 exit 2（无栈；JSON 模式沿用现有输入/usage 错误形状）。任一新选项与 --managed 混用须在 acceptManagedRun 前 exit 2；与 --dry-run、任一 --budget-ledger/--budget-approval-ref、任一 --run-evidence-root/--run-evidence-label 混用均须 exit 2，不读/创建 ledger、不接受 managed job、不 spawn。未给新选项时不读这两个路径、不调用 run-continue decide、不得出现 runContinue，旧 run 的 JSON/人类输出、退出码、attempt/fallback/ledger 语义与现有测试保持；其它既有选项按原语义。node src/cli.ts help、RUN_USAGE 与顶层 USAGE 列出两新选项及显式互斥/只报告不续跑语义。证据 docs/engineering/evidence/PF-RUN-CONTINUE-02/C1.md。
- **C2** 显式 state 与 observation 输入、缺失/未知 fail closed。state 文件按现有 cwd 相对路径约定读取（相对 options.cwd，绝对路径原样），在任何逐 attempt ledger/queue/start 或 spawn 前用 core `validateState` 校验；文件缺失/不可读/非 JSON/schema 不合法（缺字段、错误类型、未知枚举等）均须 RunInputError exit 2 且无副作用，不得用默认值、FLOW_SESSION_ID、timeoutMs、预算状态或观察数据补齐。有效 state 原样作为初始 state（含调用方给的 sessionId/used/caps/continuationCount、halted/continuationLog），runner 不 bootstrap，不把 observation.sessionId 学会回填 null state。observation 由 --run-continue-observation 指向的显式 sidecar 提供，运行前不解析/不预填；正常 attempt/fallback 循环结束后、构造 RunResult 前从该路径读一次并交 core `decide`。若此时文件缺失/不可读/JSON 错误，或 JSON 字段缺失、类型/枚举非法，仍须调用 `decide` 并得到 classification=unknown、action=stop、sameSession=false（reason=UNKNOWN），不得抛未捕获异常、不得得到 continue_same_session。不得用 FLOW_SESSION_ID、实际 stdout/stderr、exit code、captureRunUsage、timeoutMs 或 classifyFailure 生成/修正 observation。证据 docs/engineering/evidence/PF-RUN-CONTINUE-02/C2.md。
- **C3** 判定摘要与 RunResult 合同。必须调用已验收 `src/core/run-continue.ts` 的纯 `decide(state, observation)`，不得复制判定分支或修改 core。仅当两选项均启用且 `runTask` 正常返回时，`RunResult` 增加可选 `runContinue`，且无论原 runOk 为真或假都存在；其中逐字段保留 decision 的 classification、action、reason、sameSession、sampleId、attemptId、sessionId、continuationCount、used、caps（不得改写或 null 掉有效值，null 仍保 null）。摘要不得包含 nextState，不得包含任何声称已执行后续调用或已写入 state 的字段；nextState 只可留在 core 返回的内存值中，不得持久化。无新选项时 runContinue 必须不存在，旧 JSON 不添字段。`serializeRunResult` 的 --json 必须能读到 runContinue；human 报告须输出可读摘要（至少 classification/action/reason/sameSession/sessionId，并明确 advisory/not executed 语义）。RunResult.ok、delivered、attempts、usageSummary、ledgers、deliveryFailure、退出码和既有 fallback 仍只由原交付/执行结果决定，不因 runContinue 或 action 改变（本片只报告建议，不执行）。证据 docs/engineering/evidence/PF-RUN-CONTINUE-02/C3.md。
- **C4** 只判定不续跑与 fail-closed 行为。收到 action=continue_same_session 时，runner 不得据此再调用 spawn、增加 attempt、修改/追加 executor argv/stdin/env 或启动同 session 续写；不得自动 retry、换模型、reset/halt；正常 fresh-run 的候选顺序、重试/fallback（若原结果触发）、receipt、ledger 与无新选项时相同。不得写 state/observation 文件、不得写任何 nextState 到磁盘或其它文件，运行前后这两个输入字节必须不变；不能借 ledger/回执路径间接持久化 nextState。不得使用 FLOW_SESSION_ID 作 native session 或续写凭据；不得把 sidecar 声明称为真实 provider 观察或安全证明。必须保留 core 的硬停止优先级（quota/auth/timeout/budgetCutoff/hardCap/budgetGate denied、exitCode null、session null 或不一致、halted、usage/caps 未知、达到/超过硬帽、complete+truncated 矛盾等一律 stop/unknown；只有 core 返回 continue_same_session 才可写该 action）。即使 state.sessionId=null 且 observation.sessionId 非空，也不得 bootstrap 或 continue。缺少 observation 或畸形观察只能得出 unknown/stop。runContinue 是 advisory 判定摘要，不等于已续写/任务验收成功；不得把它纳入 RunResult.ok，也不得把 action=stop 当成新增执行失败。证据 docs/engineering/evidence/PF-RUN-CONTINUE-02/C4.md。
- **C5** 离线测试与全量自检。新增 `tests/run-continue-runner.test.ts`（node:test/assert；仅临时目录、临时 models.json/FLOW_HOME、本地 fake executable；不得真实模型、网络、宿主、凭据或预算调用），至少 22 个独立 test，覆盖：成对选项/空值、--dry-run、两个预算选项、两个证据选项、--managed 的互斥及无副作用；无新选项 legacy 无 runContinue、输出/退出/fallback 不变；state 文件缺失/不可读/坏 JSON/缺字段或非法 schema 在 spawn/ledger 前 exit 2；observation 由 fake 在 invocation 中写入的行为（不接受运行前旧值冒充自动观察）；observation 缺失/不可读/坏 JSON/字段缺失/未知枚举/矛盾 → unknown/stop 摘要且无未捕获异常；有效 state+observation 得 continue_same_session 时摘要与 core decide 字段一致；session null/不一致、halted、usage/caps 未知、硬停止信号、硬帽等停止边界；即使 action=continue_same_session 也不重 spawn、不改 argv、不写 nextState、state/observation 字节不变、RunResult.ok/退出码不变；JSON 和 human 输出可见摘要且无 legacy 字段；--policy/--profile 等既有路径不回归。cwd 仓库根实跑：node --test tests/run-continue-runner.test.ts、node --test tests/run-continue-runner.test.ts tests/run-continue.test.ts tests/run.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/run-evidence-runner.test.ts 均 exit 0；npm run typecheck、npm run docs:check、node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json --json、npm run check 均 exit 0（全量按 OP-008 独占；若工具/权限受限原样记未验证，不绕过）。证据 docs/engineering/evidence/PF-RUN-CONTINUE-02/C5.md。
- **C6** 范围、交付门与只读边界。以 lead 冻结的 setup OID S（PF_SETUP_OID）为基线，git diff --check S 与 git -c core.quotePath=false diff --name-status --no-renames S 只能包含 allowed_paths 中的普通文件：src/cli.ts、src/commands/run.ts、tests/run-continue-runner.test.ts、docs/engineering/evidence/PF-RUN-CONTINUE-02/**（C1.md–C6.md）、docs/engineering/tasks/交付-PF-RUN-CONTINUE-02.md；无其它 tracked 修改、新依赖、符号链接或重命名。不得改 task/book（S 字节）、已验收 PF-RUN-CONTINUE-01 core/工具/旧测试、PF-RUN-EVIDENCE-02/PF-RUN-BUDGET-01 等既有任务、回执、证据、账本、配置、docs 或脚本。node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json --json exit 0。按 delivery 形成本地受测提交 D 与十节完整回执（一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现）；真实命令/退出码/证据可复算。不 push、不 gate；缺前置、基线不一致或需扩写集须停报 lead。证据 docs/engineering/evidence/PF-RUN-CONTINUE-02/C6.md。

## 8. 起草时源码锚点（5d17b0e；builder 开工须按 S 重核）

- `src/core/run-continue.ts` — `RunContinueState`/`RunObservation`/`ContinueDecision`、`validateState`、`decide`（无 I/O，唯一规则来源）；`nextState` 仅作为纯返回值。
- `src/tools/run-continue.ts` — 已验收独立 CLI：`decide --state=<json> --observation=<json> --json`，缺失字段 exit 2 与 core unknown 错误形状的参照。
- `src/commands/run.ts:134` / `:489` — `RunOptions`、`runTask`、现有 B1/B2 预检、attempt/fallback 循环、`RunResult`、`renderRunReport`、`serializeRunResult`。
- `src/cli.ts:917` — `runRun` 的 `parseArgs`/互斥检查/`runTask` 传参/返回码，以及 `RUN_USAGE`/顶层 usage。
- `tests/run-continue.test.ts`、`tests/run-evidence-runner.test.ts`、`tests/run.test.ts`、`tests/run-evidence.test.ts`、`tests/run-budget.test.ts` — 现有正反/夹具/回归。
- 本包不修改 core、不读真实 provider、不从文本猜 observation；sidecar 仅表达调用方显式声明，不是安全证明。

## 9. 经验与自检

### 经验检索（实际记录）

2026-12-23 在本仓 cwd 实际运行只读三源检索：各 tag 单独运行 `node src/cli.ts lesson suggest --include-kit --role=builder --tag=<tag> --limit=5 --json`（exit 0）。命中：unknown→L-002；输入→OP-005/OP-010/L-001；退出码→OP-002；状态→OP-001/OP-008；测试→OP-003/OP-008/OP-009/L-001；门禁/并发/超时→OP-008；回执→OP-006/L-002；文档→OP-005/OP-006；预算→OP-010；证据→OP-006；范围→OP-007；提交→L-001；失败→OP-005/OP-008/OP-010/L-002；幂等→OP-004；run-continue/连续性/继续/未知/摘要/只读/doc 无命中。operator.state=ok（10 条），project 返回 L-001/L-002，kit.state=unavailable（目录不存在，未检索，不能写“无匹配”）。注入 OP-010、OP-008、L-002；其余 rejected；added=[]，未改账本/kit/GEN。

注入：
- OP-010（operator; tag 输入/预算/失败）：输入与账本预检失败用 RunInputError（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 RunResult.budget（ok=false、CLI exit 1、保留 budget.error.code 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。 理由：C1/C2 要区分选项/state 预检 exit 2 与 attempt 后 observation 缺失/未知的 stop/unknown 摘要，不能把后者误报为输入错误或丢掉动作。
- OP-008（operator; tag 门禁/并发/超时/状态/测试）：全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码 理由：C5 的 npm run check 必须独占单进程；若工具窗口截断先确认无残留再复跑，并如实记未验证。
- L-002（project; tag unknown/回执/失败）：把判据收敛到接受 unknown 的共享纯函数，并让非阻断格式 warning 复用 lesson add 的字段/列表/占位口径，用正反用例同时锁住“会红/不会红”。 理由：C4/C5 必须由已验收的共享 decide 统一处理 unknown/stop，不能复制判定分支；用正反 fake 测试固定“缺观察不能继续”。

未注入：OP-001（共享状态设计经验与本包只读 state/显式观察判定无关；不改共享预算/账本协议。） OP-002（本包不新增依赖 stderr 的非阻断 warning；沿用现有 CLI 输出。） OP-003（不安装 git hook，不涉及 linked worktree hook 路径。） OP-004（文档托管块幂等合并不在本包。） OP-005（文档检查器实现经验不属于 B3 接线范围。） OP-006（doc_impact 由任务包 note 与 check-return 管；本包不新增文档更新机制。） OP-007（dev-server HMR ignore 与本包无关。） OP-009（本包不改 run-evidence 锁/封存顺序，不接触 evidence 组合。） L-001（本包不新建跨入口判定；复用既有纯 decide，只做 runner/CLI 接线。）

### 自检命令（cwd 仓库根）

- `node --test tests/run-continue-runner.test.ts`
- `node --test tests/run-continue-runner.test.ts tests/run-continue.test.ts tests/run.test.ts tests/run-budget.test.ts tests/run-evidence.test.ts tests/run-evidence-runner.test.ts`
- `npm run typecheck`
- `npm run docs:check`
- `npm run check`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-02.task.json --json`
- `git diff --check "${PF_SETUP_OID:?}"`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git status --short`

全量 `npm run check` 按 OP-008 独占运行；若工具层/权限限制无法完成，如实写未验证交 lead，不绕过。

## 10. 审签前请 lead 注意

- D6–D8 已拍板；本草案为把它落成可测合同，明确采用：state 预检失败 exit 2；observation 在 attempt 循环后读取、无效即 unknown/stop 摘要；summary 是 advisory，不改变 `RunResult.ok`/退出码；`runContinue` 不包含 `nextState`。若不同意，请直接改 task JSON/任务书后再签发，不由 builder自行解释。
- `observation` 由 fake/适配器按 `RunObservation` 写入；本包没有 provider 事件解析、没有真实 session 注入、没有自动续跑。它不是完整 E1-B3 或完整 E1。
- 无其它已知环境阻塞。当前 `5d17b0e` 干净，草案只在 `.scratch`，未改 tracked。
