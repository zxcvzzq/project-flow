---
title: "PF-RUN-CONTINUE-01 · 截断识别与同原生会话续写的纯决策状态机"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-22
verified_against: 128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4
authoring:
  seat: Astra
  output_ref: astra-01/PF-RUN-CONTINUE-01/v1
  content_sha256: 45ec8fb01e44a17a0b0a53674951a1e8bad855aaf6bc0dc32ce02fdd6fec2418
---

# PF-RUN-CONTINUE-01 · 截断识别与同原生会话续写的纯决策状态机

> 状态：Astra 第二批预备草案；**未审签、未派工、未落 tracked**，不得据此开工。lead 复核后另行 setup 并签发。作者不实施、不审计自己的包。

## 1. 定位、基线与现状核对

- 作者观察 H：`128c63bcb475ac3f60a39f9a5426a53a6c8bfaa4`（tree `96cdc056b565c9fa64d6a49949adb0f1d5eb4432`，main）；真实施工基线以 lead 派工冻结的完整 S（PF_SETUP_OID）为准，`delivery.base: HEAD` 由执行入口派工时解析。
- 起草时只读事实：`src/commands/run.ts` 的 `runnerSessionSource` 一带写明普通 runner 总是 fresh invocation，`FLOW_SESSION_ID` 仅记录；`src/core/models.ts` 的 `FailureKind` 只有 quota/auth/other；run.ts 的超时设 `failure=other` 并由 signal 文本区分。`src/core/role-session.ts`、`role-session-ledger.ts`、`role-session-resume-port.ts` 存在但不在 run.ts 的调用链；`交付-PF-RESUME-01.md` 仍为 `DONE_WITH_UNVERIFIED`，不能把原型/旧证当已接入或已验收。
- 本包只做离线分类与状态转移决策，**不是实际断线续跑**。没有真实模型/网络/预算调用；不得宣称已经具备真实同 session 续写，后续接线另派。

## 2. 必须实现的行为（给 builder）

1. 新增 `src/core/run-continue.ts` 纯决策核心与 `src/tools/run-continue.ts` 独立只读 CLI。不得改 `src/commands/run.ts`、`src/cli.ts` 或 role-session 模块。
2. 输入要显式（不可用默认常量补）：state 至少有 `sampleId`、`attemptId`、`sessionId`、`continuationCount`/`maxContinuations`、`used`/`caps`（`elapsedMs`、`tokens`、`turns`）；observation 至少有 `sessionId`、`exitCode`、`completion`（complete/incomplete/missing）、`output`（complete/truncated/invalid-format/progress-only/unknown）、`signals`（quota/auth/timeout/budgetCutoff/hardCap）与本次 `added` usage（elapsedMs/tokens/turns）。缺字段/类型错/未知枚举/矛盾 -> unknown 或非零输入错误，不得当成功。
3. 分类和优先顺序按 C2：quota/auth/timeout/硬帽（含达到上限）先于截断；`output_truncated` 要有明确截断证据，不能从 exit0/缺字段/进度推断。成功要 exit0+completion complete+输出完整有效。
4. 只有 C3 的全部续写前提成立才输出 `continue_same_session`：保持原 `sampleId`/`attemptId`/`sessionId`，`continuationCount+1`，累计 used=旧 used+本次 added 且不超过硬帽（未触顶），caps 不变；result 记录 reason 与 caps，`nextState` 可继续输入。
5. 所有 quota/auth/timeout/硬帽 stop，不换模型、不重试、不新开样本；停止粘滞，无 reset/recharge。无 usage/完成/上限证明时不得猜未触帽，至少 unknown/stop。
6. CLI `decide --state=<file> --observation=<file> --json` 按 C5；只读输入 print JSON，不写任何文件、不启动任何进程、不联网。输出含 `classification`、`action`、`reason`、`sameSession`、`sampleId`、`attemptId`、`sessionId`、`continuationCount`、used/caps 与仅 continue 的 nextState。
7. 证据记实际先红/后绿、命令、退出码、测试数；fake local stream 即可，绝不真实调用。

## 3. 写集与禁止范围

- allowed_paths（只有这些可写）：`src/core/run-continue.ts`、`src/tools/run-continue.ts`、`tests/run-continue.test.ts`、`docs/engineering/evidence/PF-RUN-CONTINUE-01/**`、`docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md`。
- 其余全部只读；特别禁止改 `src/cli.ts`、`src/commands/**`（含 run.ts）、run-usage、role-session*.ts、现有测试/规则/任务包/书/证据/文档/配置。

## 4. 判据（C1–C6，与 task JSON 同文）

- **C1** 现状核对与诚实边界。C1.md 必须记录在此派工基线实际读到的能力：至少 `src/commands/run.ts` 的 runnerSessionSource（约 270–281 行）/调用点证明普通 runner 永远 fresh invocation、`FLOW_SESSION_ID` 仅被记录不是续接；`src/core/models.ts` 的 FailureKind 仅 quota|auth|other，timeout 目前归 other（run.ts 839–848 附近）；并核对 `role-session*.ts` 是否被 `src/commands/run.ts` 引用（实查、如实写，不能把存在等同接入）。结论须写：本包只新增离线分类/状态转移核心与独立工具，不修改 `src/commands/run.ts` 或 `src/cli.ts`，不运行真实模型，不能宣称已有真实同会话续写；`git diff S -- src/commands/run.ts src/cli.ts` 必须为空。证据 `docs/engineering/evidence/PF-RUN-CONTINUE-01/C1.md`。

- **C2** 完整分类状态识别。新增 `src/core/run-continue.ts`，必须能据显式观察字段分别判出至少：`success`（exitCode 0、completion 等于 complete、输出完整格式有效）、`output_truncated`（只有明确截断证据：观测输出状态为 truncated，不得只从 exit0/缺字段/进度推断）、`format_invalid`、`progress_only`、`budget_cutoff`、`quota_error`、`auth_error`、`timeout`、`failed`（非零退出但无已列信号）和 `unknown`（缺字段/类型错/矛盾/无法判断）。输入 schema 必须显式给 exitCode、completion(complete/incomplete/missing)、output(complete/truncated/invalid-format/progress-only/unknown)、信号（quota/auth/timeout/budgetCutoff/hardCap）、sessionId、累计/本次 usage 与硬帽；缺任何必要项不能按默认值或成功。优先级：quota/auth/timeout/硬帽优先于 output_truncated；未知枚举和矛盾 fail closed。至少逐一构造这 10 类输出及证据。证据 `docs/engineering/evidence/PF-RUN-CONTINUE-01/C2.md`。

- **C3** 只有同一 session 的截断可续写且不得重置尝试。仅当 classification=output_truncated、所有必要 caps/累计用量已知且未触顶（时间、tokens、turns 的 used+本次delta 必须严格小于各自 cap，continuationCount 严格小于 maxContinuations）、没有 quota/auth/timeout/budget 信号、原生 sessionId 非空且等于状态中的 sessionId 时，才可输出 action=`continue_same_session`；否则 action=`stop` 并给明确 reason（如 SESSION_UNVERIFIED、CAP_UNKNOWN、LIMIT_REACHED）。此时输出必须保持 sampleId/attemptId/sessionId 原值（不新开样本、不重置尝试），continuationCount+1，累计 elapsed/tokens/turns 为加总且 caps 不变，并记录本次续写原因及累计上限；返回的 nextState 可再次判定。测试对允许例断言这些字段，且对 progress_only/format_invalid/unknown/缺 session/上限边界/未知 usage 均 action stop。证据 `docs/engineering/evidence/PF-RUN-CONTINUE-01/C3.md`。

- **C4** 硬帽、额度、认证、超时立即停且停止粘滞。auth_error、quota_error、timeout、budget_cutoff（含任一硬帽达到/超过、请求前预算闸拒绝）一律 action=stop，reason 指明类别；即使同时有截断也不得续写、换模型、自动重试、重放或开新样本。缺 usage/完成/上限证明时不得猜测未触帽，至少 unknown/stop；没有自动循环、自动回退或重置入口。停止或已达上限的同一 state 再次 classify 也不能重新开启续写（必须仍 stop）；无 reset/recharge 路径。测试覆盖每个错误、与截断共存的优先级、等于 cap 的边界、连续续写直到上限、停止后重复调用、缺失 caps。证据 `docs/engineering/evidence/PF-RUN-CONTINUE-01/C4.md`。

- **C5** 独立离线 CLI 与全量自检。`node src/tools/run-continue.ts decide --state=<state.json> --observation=<observation.json> --json`：输入合法 exit 0，输出含 `classification`、`action`、`reason`、`sameSession`、`sampleId`、`attemptId`、`sessionId`、`continuationCount`、used/caps 和 `nextState`（仅 continue）；schema 缺失/类型错/未知枚举 exit 2 且不产生任何文件。工具只读 state/observation、只 print JSON，不 spawn 真/假 executor、不写账本、不发网络。`tests/run-continue.test.ts`（node:test/assert、离线 fake local stream）至少 20 用例覆盖 C2–C4 全部分类和边界、累计/重复/优先级、CLI 退出与只读；cwd 仓库根 `node --test tests/run-continue.test.ts` exit 0，`npm run typecheck`、`npm run docs:check`、`npm run check` exit 0；若沙箱不能全量，照实写未验证，不绕。证据 `docs/engineering/evidence/PF-RUN-CONTINUE-01/C5.md`。

- **C6** 范围、交付门与只读输入。相对 lead 派工中冻结的 setup S，`git -c core.quotePath=false diff --name-status --no-renames S` 与 `git diff --check S` 只显示 allowed_paths 内的普通文件：新增 `src/core/run-continue.ts`、`src/tools/run-continue.ts`、`tests/run-continue.test.ts`、本任务证据与回执；不得修改 `src/cli.ts`、`src/commands/**`、`src/core/run-usage.ts`、`src/core/role-session*.ts`、既有测试/规则/任务包/任务书/证据/文档/配置，无新依赖、无符号链接。`node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json --json` exit 0。按 delivery 合同形成本地受测提交 D 和十节完整回执；不 push、不 gate；若派工未给本地提交授权、前置依赖未验收或基线不一致就停报 lead。证据 `docs/engineering/evidence/PF-RUN-CONTINUE-01/C6.md`。

## 5. 必须读取的来源（`required_reading`）

- `AGENTS.md` — 角色、路径、交付与硬线
- `skills/project-flow/SKILL.md` — PF 流程与交接
- `skills/project-flow-builder/SKILL.md` — builder 操作与回执
- `docs/engineering/tasks/任务书-PF-RUN-CONTINUE-01.md` — 本任务书（派工冻结版）
- `src/commands/run.ts` — 现有 runner 的 fresh invocation、timeout/quota/失败分类与 ledger（只读，不改）
- `src/core/run-usage.ts` — Usage 的 nullable/未知语义（只读）
- `src/core/models.ts` — FailureKind 与 timeout/retry 默认真相（只读）
- `src/core/role-session.ts` — 既有 exact-resume 预检语义（未整体验收、只读）
- `src/core/role-session-ledger.ts` — 既有本地 session ledger（未接入，只读）
- `src/core/role-session-resume-port.ts` — 既有 offline resume port（未接入，只读）
- `docs/engineering/tasks/交付-PF-RESUME-01.md` — 既有离线预检 DONE_WITH_UNVERIFIED 的限制先例
- `tests/run-resume.test.ts` — 既有 resume 状态机测试边界
- `docs/DESIGN.md` — 现有命令、输出契约和边界（以现行源码为准）

## 6. 停止点与红线

- 无法证明同一 session、无法区分截断和硬帽、usage/完成/上限未知、需要新 session/新样本、要盲重试/自动切换 → 停（unknown/stop）。
- 缺前置/基线/权限、写集冲突、没有本地提交授权 → 停报 lead。
- 若有人要求真实供应商调用/网络/密钥、改 runner、声称已真实续跑或重置尝试/额度 → 停报 lead。
- 不把旧 PF-RESUME-01 的离线预检当已接入/整体验收，不把 progress/exit0/缺字段当成功。

## 7. 经验、文档影响与交付

2026-12-22 在本仓 cwd 实际运行只读三源检索：`node src/cli.ts lesson suggest --include-kit --role=builder --tag=纯函数 --limit=8 --json` 命中 OP-001、L-001、L-002；`--tag=测试 --limit=8 --json` 命中 OP-003、L-001；`--tag=校验 --limit=8 --json` 命中 OP-002、OP-006；`--tag=续写 --limit=8 --json` 命中 OP-007（不相关）；`--tag=超时/重试/会话` 各无命中。operator=ok（7 条），project 返回 L-001/L-002，kit=unavailable（通用经验目录不存在，未检索，不能写“无匹配”）。注入 L-001、L-002，其余 rejected。未改账本/kit，added=[]。

- 采纳 L-001（project; tag 纯函数）：核心分类/状态转移与独立 CLI 必须共用同一判定；同一观察序列经两入口应得到同样 action 与 reason，用测试锁住。
- 采纳 L-002（project; tag 纯函数）：缺 usage/完成/上限证明不能被判 success 或 allow continue；未知用显式 unknown/stop 表示，正反用例同时锁。

- OP-001：不管理用户级共享状态或合并/脱敏；本包只做内存中的纯决策。
- OP-002：本包不新增依赖 stderr 的 warning。
- OP-003：不安装 git hook、不涉及 linked worktree 路径。
- OP-006：doc_impact 核对由现有 check-return 管，本包只有 note，不改该机制。
- OP-007：dev-server HMR 忽略策略与续写决策无关。

- `added: []`；不改 operator/project 账本、docs/kit 或历史证据。
- doc_impact：本包只新增内部纯状态识别/续写决策核心、独立 CLI、测试、证据与回执；不改 docs/DESIGN.md、AGENTS.md、skills 或既有文档，帮助/四入口接线留给后续任务，所以无必须更新的既有文档。
- 回执：`docs/engineering/tasks/交付-PF-RUN-CONTINUE-01.md`，十节（顺序同 task JSON output_schema.sections），逐条给命令/退出码/关键输出/证据路径；未验证逐项写明。
- delivery：requireCommit=true，checkReturn=true，base=HEAD（入口解析为固定 S；手工 check-return 用完整 S）；只做本地提交、不 push、不 gate。
- estimate：120 分钟 primary + 60 分钟 extension，confidence=medium；calls=null、tokens=null。只是起草估算，不是调用/花费授权。

## 8. 自检命令（cwd=仓库根）

- `node --test tests/run-continue.test.ts`
- `npm run typecheck`
- `npm run docs:check`
- `npm run check`
- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-RUN-CONTINUE-01.task.json --json`
- `git diff --check "${PF_SETUP_OID:?}"`
- `git -c core.quotePath=false diff --name-status --no-renames "${PF_SETUP_OID:?}"`
- `git status --short`
