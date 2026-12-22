---
title: "PF-E1-FOUR-ENTRY-01 · E1-A 四入口同一准入快照、canonical 绑定与别名覆盖"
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
last_verified: 2026-12-22
verified_against: 2f4b30a05359e3a2e5bcbe9f9e15f894bfb8315c
authoring:
  seat: Astra
  output_ref: astra-01/PF-E1-FOUR-ENTRY-01/v1
  content_sha256: 10817ed508410309d002878ae3f73bd5a59a8003d2ae03be7324013fd173d492
---

# PF-E1-FOUR-ENTRY-01 · E1-A 四入口同一准入快照、canonical 绑定与别名覆盖

> 状态：Astra 2026-12-22 按 lead 的 E1-A 冻结决定起草；**未审签、未派工、未落 tracked**，不得据此开工。lead 复核、另行 setup 并签发。作者不实施、不审计自己的包。
> 角色：builder；owner=builder；reviewer=lead；risk/review_level=L3；read_only=false。
> 这只是 **E1-A**（离线四入口统一准入），不是 E1 完整收口，也不授权任何真实模型/宿主/信任根。

## 1. 冻结基线、决定与边界

- 作者观察 H（本任务 `repo.head`）：`2f4b30a05359e3a2e5bcbe9f9e15f894bfb8315c`（main）；`repo.tree`：`400e17f984824fac729f6833cf9fca66205f75d7`。H 是起草时观察，不是 builder 施工/check-return 的 setup S；lead 冻结的 setup S 是否等于 H 由派工事实说明，`delivery.base: HEAD` 由执行入口事前解析，手工 check-return 用完整 S。
- lead 冻结决定：`.scratch/next-phase-20261222/lead/LEAD-DECISION-E1-A.md`；输入清点：`.scratch/next-phase-20261222/astra/e1-inventory.md`。决定与清点不替代本任务包/任务书；冲突时先报 lead，不能自选放宽口径。
- E1 完整项仍 **BLOCKED**：旧 E1 三项编译阻塞、真实 owner 签发/原件库/信任根/撤销保管、旧包逐项批准都未解；本包不解决、不宣称 E1 可收口。
- 本包不接 E1-B：`PF-BUDGET-GATE-01`、`PF-RUN-EVIDENCE-01`、`PF-RUN-CONTINUE-01` 不在 `run` / `run --managed` 接入；没有真实模型调用、网络、真实 DSH MCP host 或 managed 子进程。

## 2. 四条入口、别名与 2f4b30a 源码事实

**正式名单（lead 冻结，不是可由 builder 改写）**：
- `flow brief`：`src/cli.ts` 的 `runBrief`（起草时 3576-3577 路由；767 起）→ `src/commands/brief.ts` 的 `generateBrief`（239）。
- `flow dispatch`：`runDispatch`（3578-3579 路由；836 起）→ `src/commands/dispatch.ts` 的 `buildDispatchPrompt`（317）。
- `flow run` 前台：`runRun`（3580-3581 路由；908 起）→ `src/commands/run.ts` 的 `runTask`（434）。
- `flow run --managed`：同一个 `runRun` 的 managed 分支（946-970）→ `src/commands/managed-job.ts` 的 `acceptManagedRun`（534）。它是独立分支，不经 `buildDispatchPrompt` 或 `runTask`。
- `flow job ...` 只是 managed 受理后的支持/控制台，不是第五入口。`flow runs`、`model explain`、`auto` 不是独立入口；但必须分别覆盖共享函数别名：`auto next` → `src/commands/auto.ts:379 runAutoNext` 的 brief 分支（406）→ `generateBrief`；`model explain` dryRun → `src/cli.ts:1266 runTask`；MCP `flow_brief` → `plugin/mcp-server.mjs:484-489` 以 `brief --task=...`（可选 `--role-card`）调用 CLI。
**当前缺口（只读看清，不是审计结论）**：
- `generateBrief` 读 task 一次，调用 `assertAuthoringDeclaration({requireDeclaration:false})`；它不读配对 book，也不调用 `canonicalAuthoringTaskBookDigest`。
- `buildDispatchPrompt` 为旧 `dispatch_contract` 分支读一个 task snapshot（322-326）、无 seal 时经 `generateBrief` 读一次（333-341）、随后又 `readTaskText` 读一次（351）；只做 authoring shape 与旧 `verifyContractSeal`（405-423），没有 canonical 绑定。
- `runTask` 调 `buildDispatchPrompt`（461-467），随后用绝对路径再读 task（473-476）再跑一次 authoring shape 检查（483-487）；同样无 canonical。runId/账本/attempt 等都在其后；禁区是拒绝前不得达到这些点。
- `acceptManagedRun` 读 task bytes 一次（545）、跑旧 `verifyContractSeal`（562-581），但既没有 `buildDispatchPrompt` 也没有显式 `assertAuthoringDeclaration` 或 canonical；首个写入在 `mkdirSync(stateDir)`（636）/`commitState`（641）之前。
- 已验收的 `src/core/e1-*.ts` 是 fixtureOnly/纯内存件，当前四入口不 import 它们，也没有真实 E1 信任根；`src/core/exec-contract.ts` 是另一个已验收的纯工具，当前四入口不 import。不要把存在当接入，也不要声称 E1 已可放行。
- 以上行号是 main `2f4b30a` 起草时读取；builder 开工先 `git grep` 当前基线的函数/行，证据中必须写实施时的实际位置。

## 3. lead 冻结的准入政策（必须按此；冲突停报 lead）

1. **同一 task/book 原始字节快照**：每次入口执行先读 task JSON 与有 authoring 时的配对 task-book 原始 bytes，后面解析、canonical、验证、下游使用都绑定这一份快照；不得验证后再按路径读取或换成另一份 bytes。
2. **声明 authoring 必须核 canonical**：用当前 `canonicalAuthoringTaskBookDigest(taskRaw,bookRaw)` 重算；要求 `task.authoring.content_sha256` 与 task-book frontmatter 的唯一 `content_sha256` 声明都等于它。不能退而使用 `canonicalPlanningPackageDigest`；既有 seat/output_ref/waiver 的 shape 与语义校验照旧，摘要是否通过不能吞掉已有错误。
3. **无 authoring 的旧包保持现状**：不新增必填、不要求 book、不改变 parser warning/原有退出行为；不要把新模式强加给旧包。
4. **旧 dispatch_contract 与新 exec-contract 分开**：对声明旧 `dispatch_contract` 的 dispatch/run/run --managed 继续用 `verifyContractSeal` 同一快照完整核验，不得因 canonical 成功而跳过；旧 seal 成功也不能替代 canonical。`flow brief` 不为旧 seal 新增检查（保持当前行为）。新 `exec-contract` 是另一工具/交付物，不作为本 admission 的输入或证明，不要 import 它。若显式 authoring 声明与快照中的 canonical 证据矛盾，fail closed。
5. **拒绝必须发生在所有副作用之前**：不写 `--out`/taskbook/prompt 业务输出，不生成 runId，不写 ledger 行，不建 stateDir/worktree/attempt，不启动 executor 进程，不生成 managed 的 job/run id，也不调用 `--cmd`。错误只用现有输入错误族（非零，通常 2）、现有 stderr/JSON 结构、无 stack。
6. **别名不能绕过**：`auto next` 的 brief 分支、`model explain` dryRun 的 runTask、MCP `flow_brief` 的 CLI brief 必须走同一个共享判定；真实 DSH host handshake 或真实模型不在本包。
7. **纯判定与无缓存**：共享一个纯 admission 判定；不得在四入口各复制条件；不得保存/读取跨入口批准缓存（模块级可变状态、磁盘或 env）；每次调用依据本次快照。
8. **E1-A 之外全部非目标**：E1-B、真实预算/供应商、官方 usage、真实宿主窗口、真实 E1 owner/原件/撤销/可信时间/保管均另批/另案；完整 E1 不因本包变成可收口。

## 4. 实现约束（给 builder）

1. 新增 `src/core/e1-admission.ts` 纯模块（不得 import fs/child_process/网络/随机；不依赖时间/环境；不调用 exec-contract）。至少导出 `decideE1Admission`：对同一 taskRaw/bookRaw 与解析身份给统一 allow/refuse、policy、稳定 reason code 和可读 message。不要让 entry 名影响语义结论，入口名只在各命令外层文案。
2. 新增 `src/commands/e1-admission.ts`（或文档化的等价命名）做唯一 snapshot capture：一次性读 task bytes、按规则确定 book 路径、读 book bytes（仅声明 authoring 时；legacy 不读也不要求），把同一快照传给共享判定与后续解析/验证。book 路径：可选 `--book=<file>` 优先，否则 task 文件同目录 `任务书-<task.id>.md`。`flow brief`、`flow dispatch`、`flow run`（同时覆盖 `--managed`）都要在 CLI 层接受 `--book` 并传入命令函数；`--book` 是可选参数，缺省不应破坏既有调用。
3. 改 `src/cli.ts`（三个 usage 和 runBrief/runDispatch/runRun 的传参，含 managed）、`src/commands/brief.ts`、`src/commands/dispatch.ts`、`src/commands/run.ts`、`src/commands/managed-job.ts` 接入这个快照/判定。必须消除上述重复读取：run 不得再从路径读 task，dispatch 不得 `generateBrief` 后重读 task；所有入口消费同一个已捕获对象/bytes。若要给内部函数加可选 snapshot 参数，旧签名与旧调用仍可用；不要求外部模块改。
4. 拒绝在写 `--out`/taskbook/prompt、生成 runId/ledger/stateDir/attempt/worktree/进程前抛出/返回。各命令的既有错误类型（BriefInputError、DispatchInputError、RunInputError、ManagedJobInputError）仍无 stack。可以定义内部 admission error，再由入口映射；exit code 不能变成功。
5. `decideE1Admission` 必须直接复用现有 `validateAuthoring`/`assertAuthoringDeclaration` 与 `canonicalAuthoringTaskBookDigest`，不要改写/复制规则；旧 dispatch seal 继续由现有 `verifyContractSeal` 处理。`--book`、`--out` 和相对路径用现有 `resolveFrom` 或等价规则，注意 cwd。
6. 现有 `tests/brief.test.ts`、`tests/dispatch.test.ts`、`tests/run.test.ts` 中 `authoringTask`/`authoringRunTask` 的旧正例用占位 `content_sha256` 且没有配对书，按新政策会失败；必须把这些夹具改为真实可复算 canonical 的 task+book pair，并保留 legacy 用例与断言；不要删弱断言。其余回归不得被破坏。
7. 新增 `tests/e1-four-entry.test.ts`（允许再加命名清晰的测试 helper 在同一文件或只读内联，不得越 allowed_paths）；至少 20 个 node:test 覆盖四条入口、三类别名、拒绝先副作用、同一快照、canonical/legacy/旧 seal、无缓存、错误无栈。不要依赖真实 DSH host 或真实模型：用临时 git 仓库、临时 ledgerRoot、假本地 executor/marker 和 CLI argv。
8. 验收自检：见 §7；`npm run check` 必须独占运行；若 builder 沙箱受限（如 /bin/ps EPERM）如实写未验证并交 lead 全权限复跑，不绕沙箱。不要并发跑全量（OP-008）。

## 5. 写集、禁止范围与交付

- `allowed_paths`（仅这些可写）：`src/core/e1-admission.ts`、`src/commands/e1-admission.ts`、`src/commands/brief.ts`、`src/commands/dispatch.ts`、`src/commands/run.ts`、`src/commands/managed-job.ts`、`src/cli.ts`、`tests/e1-four-entry.test.ts`、`tests/brief.test.ts`、`tests/dispatch.test.ts`、`tests/run.test.ts`、`docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/**`、`docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md`。
- 其余全部只读。特别不可改：`src/core/authoring.ts` / `authoring-source-evidence.ts` / `task-package.ts` / `brief.ts` / `contract-seal.ts` / `exec-contract.ts` / `e1-*.ts`、其它已验收 core、旧任务包/任务书/回执/证据、自动/ MCP 文件、docs/kit、AGENTS.md、docs/DESIGN.md、skills、配置或依赖。列表在 task JSON `forbidden_paths`。
- `doc_impact`：本包只改四入口、共享准入模块、CLI 的 --book 选项与相关测试，并新增证据和回执；不更新 docs/DESIGN.md、AGENTS.md、skills 或 docs/kit。E1-A 的说明由冻结任务书和回执承载；完整文档同步留给后续任务。
- `delivery`：requireCommit=true，checkReturn=true，base=HEAD（入口解析为固定 S；手工使用完整 S）。只做本地提交，不 push、不 gate。
- 回执 `docs/engineering/tasks/交付-PF-E1-FOUR-ENTRY-01.md` 必须有 task JSON 的 10 个 output_schema 节（顺序相同）：一句话结果、变更文件、逐条判据结论、验证证据、未验证、自决记录、需要人工复核、需要决定、经验系统交付检查、本次发现。逐条判据写实跑命令、退出码、关键输出与证据路径；未验证单列。
- `estimate`：180 分钟 primary + 90 分钟 extension，confidence=medium；calls=null、tokens=null。只是时间估算，不是新授权。

## 6. 判据 C1–C6（与 task JSON 同文）

- **C1** 入口册与真实调用点。核对并记录 main 2f4b30a 的实际四点：`flow brief`（`src/cli.ts` 的 `runBrief` → `generateBrief`）、`flow dispatch`（`runDispatch` → `buildDispatchPrompt`）、`flow run` 前台（`runRun` → `runTask`）、`flow run --managed`（`runRun` 的 managed 分支 → `acceptManagedRun`）；每点给当前 file:line/函数名、是否经 `buildDispatchPrompt`/`runTask`、现有 authoring 与 `dispatch_contract` 检查、task/book 读取点以及首个副作用点。`flow job ...` 只是 managed 支持控制台；`flow runs`、`model explain`、`auto` 不是独立入口，但 `auto next` → `generateBrief`、`model explain` dryRun → `runTask`、MCP `flow_brief` → CLI `brief`（`plugin/mcp-server.mjs`，仅传 --task/可选 --role-card）这三个别名必须写清。改动后在 C1.md 给出从 CLI 或实际入口函数（非只测私有 helper）的验证，说明四入口都已走到共同准入，不能只列静态调用链。证据 `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C1.md`。

- **C2** 同一 task/book 快照、canonical 与 legacy 政策。新增共享 snapshot capture（在 `src/commands/e1-admission.ts`，或等价命名）：每入口在任何 admission 判定及解析之前各读取 task JSON 和（有 authoring 时）配对 task-book 的原始 bytes 一次，之后所有校验/解析/canonical/下游都用同一份快照，不得按路径重读或中途换对象。book 查找：可用可选 `--book=<file>` 显式指定（brief/dispatch/run 及 `run --managed` 共用 run 选项）；缺省为 task 文件同目录 `任务书-<task.id>.md`。对声明 authoring 的任务，须以原始 taskRaw/bookRaw 重算 `canonicalAuthoringTaskBookDigest`，并使其同时等于 `task.authoring.content_sha256` 与 book frontmatter 的唯一 `content_sha256` 声明，且继续通过现有 authoring shape/seat/output_ref/waiver 校验；任一项缺失、不可读、非严格 LF、摘要不符或矛盾必须 fail closed 并有稳定可区分的原因 code，不得退回 planning digest，也不得产出允许。无 authoring 的旧包保持当前行为（parser、warning、退出码、不要求 book、不增加必填）；提供 `--book` 也不因此改 legacy。旧 `dispatch_contract` 与 canonical 独立：对声明 `dispatch_contract` 的 dispatch/run/run --managed，现有 `verifyContractSeal` 仍须用同一快照完整核验，canonical 通过不能跳过它、旧 seal 通过也不能代替 canonical；brief 不新增旧 seal 检查。PF-EXEC-BRIEF-01 的新 `exec-contract` 不进入本 admission，不得 import/call 它，也不得把其编译结果当 authoring 证明。测试要逐项覆盖两个摘要都等才 allow、缺/错 book、错 task 摘要、书声明不符、CRLF、未声明 authoring 旧包，以及“canonical 正确但旧 seal 错”与“旧 seal 正确但 canonical 错”两向。证据 `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C2.md`。

- **C3** 拒绝先于副作用。用显式 authoring 被拒的快照（至少 canonical mismatch 与缺/坏 book；另可带 bad dispatch seal）对四入口做真实 CLI/入口级测试：`flow brief` 和 `flow dispatch` 的失败 stdout 无 taskbook/prompt 业务内容（只允许现有协议的结构化错误），不创建或覆盖 `--out`（已有哨兵文件字节保持）；`flow run` 前台在隔离 repo/ledger 下失败时没有 runId、agent-runs/quota/runs 账本行、worktree/attempt、子进程（fake executor marker 不存在）；`flow run --managed` 失败时不生成 runId、stateDir、job/runs ledger 事件、worktree 或 PID，也不调用 `--cmd`。退出码走现有输入错误族（非零，通常 2），错误走现有 stderr/JSON 结构且无 stack；调用前后文件树/账本快照一致（排除只读时间元数据）。拒绝点必须在首个输出/落盘/进程地点之前，不是捕获异常后回滚；用“先拒后任何副作用”的逐入口证据。证据 `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C3.md`。

- **C4** 四入口正例与别名覆盖。为显式 authoring 的合法 task+book 夹具（原始字节复核满足 canonical）在隔离临时 repo/ledger 验证四入口成功越过共同准入并到各自原有边界：`flow brief` exit0 并输出/按要求写 --out；`flow dispatch` exit0 并输出 prompt；`flow run` 前台用 --dry-run 或假本地 executor（无真实模型）完成原路径；`flow run --managed` 在临时 ledger 受理（无 --cmd，或假 cmd）且不发生真实调用。别名也要正反测试：MCP `flow_brief` 只使用与 `plugin/mcp-server.mjs` 相同的 brief CLI argv（--task/可选 --role-card），不要求 DSH handshake；`auto next` 的 brief 分支调用 `generateBrief`（若现有状态机只有 taskbook 不存在才会进入 brief，不得伪造正例；以同选项函数级证明合法显式 authoring 正例，或如实写明未进入该分支并补充真实 auto 拒绝路径）；`model explain` 的 dryRun 调 `runTask`（同以共享函数/CLI 等价覆盖）。每个别名列出实际命令或调用、结果及与对应主入口同源的证明；若别名绕过共享准入，判不满足。证据 `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C4.md`。

- **C5** 共享纯准入与无缓存。新增 `src/core/e1-admission.ts`，导出单一纯函数 `decideE1Admission`（及必要只读类型）；输入是同一快照的 taskRaw/bookRaw 与已解析身份，返回统一 allowed/refuse、legacy|authoring 政策、稳定 reason code 与可读 message（字段名可自定但语义必须存在）。它不读文件/环境/时钟/随机数，不启动进程或联网，不依赖 entry 身份改变结论；必须复用现有 validateAuthoring/assertAuthoringDeclaration 与 canonicalAuthoringTaskBookDigest（不得复制摘要、路径或 authoring 判定；不调用 exec-contract）。四入口只通过共享 snapshot loader 与这个纯判定，命令模块内不再各写 canonical/hash 条件分支；对同一 taskRaw/bookRaw，四入口的准入结果/原因必须完全一致（入口名只用于外层文案）。没有模块级可变缓存或跨入口持久批准缓存：测试在同一进程先 allow 后改一字节再调用立即拒，且不同 entry 顺序重复调用结果不变。给出源码检查（四个命令模块没有直接调用 canonicalAuthoringTaskBookDigest 或重复 digest 比较）和单测；共享 I/O helper 放在 `src/commands/e1-admission.ts` 属允许。证据 `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C5.md`。

- **C6** 测试、范围与交付。新增 `tests/e1-four-entry.test.ts`（node:test/assert，临时 git repo/ledger 与临时目录，无网络/真实模型/真实宿主），至少 20 个测试，覆盖 C1–C5 的四入口与三类别名、同快照/双摘要/legacy/旧 seal/拒绝先副作用/无缓存/错误无栈；并更新 `tests/brief.test.ts`、`tests/dispatch.test.ts`、`tests/run.test.ts` 里旧的 authoring 正例夹具以提供合法书或改断言到新合同（保留 legacy 与既有断言，不删弱测试）。cwd 仓库根：`node --test tests/e1-four-entry.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts` exit 0，`npm run typecheck`、`npm run docs:check`、`npm run check` exit 0（全量必须独占运行并交 lead 全权限处理；遇 /bin/ps 等照实写未验证，遵守 OP-008 不并发全量）。相对 lead 冻结 setup S，`git -c core.quotePath=false diff --name-status --no-renames S` 与 `git diff --check S` 只改 allowed_paths 内普通文件；`node src/cli.ts task validate --task=docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json --json` exit 0；不改既有核心/旧任务/回执/证据/配置/依赖、不弱化测试；按 delivery 形成本地提交 D 与十节完整回执，不 push/gate。证据 `docs/engineering/evidence/PF-E1-FOUR-ENTRY-01/C6.md`。

## 7. 自检命令（cwd=仓库根）

- `node --test tests/e1-four-entry.test.ts tests/brief.test.ts tests/dispatch.test.ts tests/run.test.ts`
- `npm run typecheck`
- `npm run docs:check`
- `npm run check`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-E1-FOUR-ENTRY-01.task.json --json`
- `git diff --check "${PF_SETUP_OID:?}"`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git status --short`

## 8. 必读（`required_reading`）

- `AGENTS.md` — 角色、路径、交付、经验与硬规则
- `skills/project-flow/SKILL.md` — PF 流程、入口和边界
- `skills/project-flow-builder/SKILL.md` — builder 操作与回执
- `docs/engineering/tasks/任务书-PF-E1-FOUR-ENTRY-01.md` — 本任务书（派工冻结版）
- `.scratch/next-phase-20261222/lead/LEAD-DECISION-E1-A.md` — lead 冻结的四入口名单、legacy 政策与 E1-A 边界
- `.scratch/next-phase-20261222/astra/e1-inventory.md` — 当前源码入口/切片/缺口清点（设计输入，不是结论）
- `docs/engineering/review/审查-PF-SECONDWAVE-01-2026-12-22.md` — P2 已验收范围与 E1 仍未收口的事实
- `src/cli.ts` — runBrief/runDispatch/runRun、run --managed 分支和三大 usage
- `src/commands/brief.ts` — generateBrief 的 task 读取、authoring 检查与写入次序
- `src/commands/dispatch.ts` — buildDispatchPrompt 的 task 快照、旧 dispatch seal、brief 复用和 --out
- `src/commands/run.ts` — runTask、buildDispatchPrompt 复用、再次读 task 与首个 runId/账本点
- `src/commands/managed-job.ts` — acceptManagedRun 的 task 读取、旧 seal 与 mkdir/commit 副作用边界
- `src/commands/auto.ts` — runAutoNext 的 brief 分支调用 generateBrief（别名）
- `plugin/mcp-server.mjs` — flow_brief → CLI brief 的参数（别名）
- `src/core/authoring.ts` — authoring 声明 shape/seat/output_ref/waiver 规则
- `src/core/authoring-source-evidence.ts` — canonicalAuthoringTaskBookDigest、frontmatter 与 planning-only 区别
- `src/core/task-package.ts` — TaskPackageAuthoring 类型、dispatch_contract 与 parseTaskPackageJson
- `src/core/brief.ts` — BriefTaskPackage 与 renderBrief（不是 canonical book）
- `src/core/contract-seal.ts` — 旧 dispatch_contract seal 语义（保持独立）
- `src/core/exec-contract.ts` — 新 exec-contract 接口；本包只读不接入、不得混同
- `src/core/e1-projection.ts` — 纯 fixture 投影（不是真实信任根）
- `src/core/e1-preflight.ts` — 纯 fixture 预检与 releaseAuthorized 边界
- `docs/engineering/evidence/PF-E1-PREFLIGHT-01/verification.md` — E1 旧片的 fixtureOnly/未接线边界
- `tests/brief.test.ts` — 现有 authoring 正反例与 CLI 行为
- `tests/dispatch.test.ts` — 现有 authoring/dispatch_contract 正反例
- `tests/run.test.ts` — runTask 正例、模型/账本/副作用相关测试
- `tests/managed-job-cli.test.ts` — managed 受理入口回归（保持现有 legacy 行为）
- `tests/auto.test.ts` — auto next 的现有 brief 别名测试
- `tests/mcp-server.test.ts` — MCP flow_brief 的 argv/结果别名测试
- `docs/engineering/plans/PF-FIXED-LAYOUT.md` — E1 历史阻塞与不得解除 BLOCKED 的背景（draft_unsigned，不是新授权）

## 9. 经验搜索与交付边界

2026-12-22 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=builder --tag=入口 --limit=5 --json` 命中 OP-006、L-001、L-002；`--tag=测试 --limit=5 --json` 命中 OP-003、OP-008、OP-009、L-001；`--tag=函数 --limit=5 --json` 命中 OP-001、L-001、L-002；`--tag=路径 --limit=5 --json` 命中 OP-001、OP-003、OP-006、L-001；`--tag=警告 --limit=5 --json` 命中 OP-002；`--tag=校验 --limit=5 --json` 命中 OP-002、OP-006、OP-009；`--tag=证据 --limit=5 --json` 命中 OP-006。operator=ok（9 条，含 OP-008/009）；project 返回 L-001/L-002；kit=unavailable（通用经验目录不存在，未检索，不能写“无匹配”）。注入 L-001、L-002、OP-008，其余 rejected 并给理由；未改账本/kit，added=[]。

- 采纳 L-001（project; tag 入口）：本包核心就是四入口共享同一准入；先对同一 task/book bytes 分别过四个入口和三个别名，断言结果一致，若各抄一份 canonical 条件会立即暴露。
- 采纳 L-002（project; tag 入口）：authoring 缺失/摘要矛盾/书不可读都拒绝或降级为 legacy；统一纯判定和正反用例锁 fail-closed，不让入口私自把未知当允许。
- 采纳 OP-008（operator; tag 测试）：C6 要跑 npm run check；已知并发全量会制造时序/性能假红，须在独占条件下由 lead 全权限复跑，builder 沙箱受限照实记录未验证。

- OP-009：临时锁文件与 manifest/最终快照顺序是 PF-RUN-EVIDENCE-01 的实现经验；本包只读集成 shared admission，不改封存流程。
- OP-006：doc_impact 声明↔实际变更的检查由既有 check-return/DOC-01 管；本包只有 note，不改文档机制。
- OP-002：本包不改非阻断 warning 基础设施；准入拒绝走现有输入错误族，不新引入依赖 stderr 的 warning。
- OP-003：不安装 git hook；本包只在四个命令函数内部接入共享准入，不涉及 worktree hook。
- OP-001：不是用户级共享状态合并/脱敏任务；本包快照只在单次入口调用内存生命周期中使用，不新增持久状态。

- `added: []`；不得写 operator/project 账本或 docs/kit/GEN 文件。
- 停止点：precondition（P2/SETUP S/名单）不满足、authoring 或 canonical 冲突、无法证明同一快照、无权限/基线不明、evidence 无法复算、或需要 E1-B/真实模型/宿主/trust root 才能继续 → 停报 lead，不扩权、不放宽判据。
- 绝不允许以“纯测试已过”或 fixtureOnly 输出写成真实 E1 放行；不得声称 E1 完整收口。
