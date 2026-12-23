---
title: "Wave 1 并行 · 已验收执行合同与回执助手薄 CLI 适配层（contract 与 receipt 命令模块与双入口对账测试）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: agy neon xhigh
role: builder
owner: builder-cli-auto-adapters-01
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-AUTO-ADAPTERS-01/v1
  content_sha256: 4b33440ee3bd4546339f4b9498aab6c72707dc5a0d9fdcf9a4c461399c7cdbb0
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# Task book · PF-CLI-AUTO-ADAPTERS-01 Wave 1 并行 · 已验收执行合同与回执助手薄 CLI 适配层（contract 与 receipt 命令模块与双入口对账测试）

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
- Read-only: no
- Allowed paths: src/commands/exec-contract.ts, src/commands/receipt.ts, tests/exec-contract-cli.test.ts, tests/receipt-cli.test.ts, docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/**, docs/engineering/tasks/交付-PF-CLI-AUTO-ADAPTERS-01.md
- Forbidden paths: .git/**, .worktrees/**, src/cli.ts, src/core/**, src/tools/**, src/commands/task.ts, src/commands/check-return.ts, src/commands/evidence.ts, src/commands/brief.ts, src/commands/dispatch.ts, src/commands/run.ts, src/commands/managed-job.ts, src/commands/role-view.ts, src/commands/dual-seat.ts, src/commands/delivery-check.ts, src/commands/task-preflight.ts, src/commands/evidence-manifest.ts, tests/delivery-check.test.ts, tests/task-preflight.test.ts, tests/evidence-manifest.test.ts, tests/cli-automation-wiring.test.ts, tests/e1-four-entry.test.ts, tests/fixed-layout.test.ts, tests/fixed-layout-custody.test.ts, tests/exec-contract.test.ts, tests/receipt-helper.test.ts, tests/role-view-wiring.test.ts, tests/cli.test.ts, tests/json-contract.test.ts, plugin/**, skills/**, scripts/**, docs/kit/**, docs/DESIGN.md, README.md, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, 本批次全部 task.json/任务书及其他并行包回执与证据, package.json, package-lock.json, tsconfig.json, tsconfig.build.json, .flow.json, gate.json, models.json, models.example.json
- Risk: L2

### Required reading

- AGENTS.md (角色边界、写集、经验闭环、批次基线与硬规则)
- skills/project-flow-builder/SKILL.md (builder 施工、证据、十节回执与自检流程)
- docs/engineering/plans/next-phase-20261223/PLAN.md (本期范围、Wave 1/2/3 并行拓扑与明确不做)
- docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md (§1 通用规则、§2 冻结导出符号表、§3.4 flow contract 与 §3.5 flow receipt 契约)
- src/core/exec-contract.ts (已验收 compileExecContract 与 checkExecContract 纯核心，直接复用只读不改)
- src/tools/exec-contract.ts (只读本地 git 事实采集与参数/错误口径参照，只读不改)
- src/core/receipt-helper.ts (已验收 parseReceiptTaskSpec / buildReceiptSkeleton / checkReceiptText 纯核心，直接复用只读不改)
- src/tools/receipt-helper.ts (独立工具参数/UTF-8 校验/stdout 字节对照口径参照，只读不改)
- src/commands/role-view.ts (同型薄 CLI 适配层参照)

## Goals and non-goals

### Goal

按冻结接口合同 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §3.4 与 §3.5，将第一波已独立验收的两个核心离线工具（`PF-EXEC-BRIEF-01` 的 `src/core/exec-contract.ts` 与 `PF-RECEIPT-HELPER-01` 的 `src/core/receipt-helper.ts`）封装为两个独立的薄产品 CLI 命令模块：`src/commands/exec-contract.ts`（导出 `CONTRACT_USAGE` 与 `runContract`，覆盖 `compile`/`check`）与 `src/commands/receipt.ts`（导出 `RECEIPT_USAGE` 与 `runReceipt`，覆盖 `skeleton`/`check`），并新增对应的离线双入口对账测试 `tests/exec-contract-cli.test.ts` 与 `tests/receipt-cli.test.ts`。严禁修改 `src/core/**`、`src/tools/**`、`src/cli.ts` 或 `tests/e1-four-entry.test.ts` 守卫的 4 个命令文件，与 Wave 1 另 3 包写集零重叠。

### Non-goals

- 不修改 `src/cli.ts`（统一注册由 Wave 2 的 `PF-CLI-AUTO-WIRING-01` 单写者完成）。
- 不修改 `src/core/exec-contract.ts`、`src/core/receipt-helper.ts`、`src/tools/exec-contract.ts` 或 `src/tools/receipt-helper.ts` 的语义与行为。
- 不修改 `brief.ts`、`dispatch.ts`、`run.ts`、`managed-job.ts`、`check-return.ts` 或任何既有测试。
- 不自动推断或伪造 `runtime.json` 预算字段，不预填回执结论/证据，不新增 MCP 工具或依赖。

## User-visible CLI contract (frozen)

- `flow contract`（`src/commands/exec-contract.ts`，导出 `CONTRACT_USAGE`、`runContract(argv): number`）：
  - `flow contract compile --task=<task.json> --book=<book.md> --runtime=<runtime.json> [--supplement=<file>] --out=<file> [--force] [--json]`
  - `flow contract check --task=<task.json> --book=<book.md> --runtime=<runtime.json> --contract=<file> [--supplement=<file>] [--json]`
  - 退出码：`0` 通过 / `1` 语义或漂移 findings / `2` 用法、IO 或无 `--force` 覆盖拒绝（无 stack）。
- `flow receipt`（`src/commands/receipt.ts`，导出 `RECEIPT_USAGE`、`runReceipt(argv): number`）：
  - `flow receipt skeleton --task=<task.json> --out=<file> [--force] [--json]`
  - `flow receipt check --task=<task.json> --receipt=<file> [--stdout=<file>] [--json]`
  - 退出码：`0` 通过 / `1` 机械 findings（含 `STDOUT_MISMATCH`）/ `2` 用法、IO、非 UTF-8、非法任务包或无 `--force` 覆盖拒绝（对齐 `flow brief`/`flow role-view`/`flow contract` 冲突退出码；无 stack）。

## Work items

### C1. `src/commands/exec-contract.ts`（`flow contract` 薄适配层）

导出 `CONTRACT_USAGE` 与 `runContract(argv): number`，直接调用 `compileExecContract`/`checkExecContract` 与只读本地 git 采集；原子写、无 `--force` exit 2、编译产物与 `src/tools/exec-contract.ts` 逐字节相等且可直接被 `compileRoleView` 消费。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C1-contract-adapter.md`

### C2. `src/commands/receipt.ts`（`flow receipt` 薄适配层）

导出 `RECEIPT_USAGE` 与 `runReceipt(argv): number`，直接调用 `parseReceiptTaskSpec`/`buildReceiptSkeleton`/`checkReceiptText`；`skeleton` 与 `src/tools/receipt-helper.ts` 逐字节相等，原子写且无 `--force` 退 2；`check` 只读并保留 `scopeNote` 与 `STDOUT_MISMATCH` 精确定位。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C2-receipt-adapter.md`

### C3. 双入口对账与下游互操作验证（L-001）

以同一夹具分别跑新命令层与原 `src/tools/*.ts`，验证落盘字节相等、正反例 findings 一致，且 `runContract compile` 产物通过 `compileRoleView`。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C3-dual-entry-parity.md`

### C4. 离线测试、先红后绿、定向回归与独占全量门禁（OP-008）

新增 `tests/exec-contract-cli.test.ts`（>=12 test）与 `tests/receipt-cli.test.ts`（>=12 test），真实记录首红→后绿、定向回归、`typecheck`、`docs:check` 与 `OP-008` 独占 `npm run check`。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-tests-and-full-check.md`

### C5. 窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅 6 类允许路径，机械自检全绿，十节回执齐全仅标 `READY_FOR_REVIEW`，独立分支本地提交。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `src/commands/exec-contract.ts` 导出 `CONTRACT_USAGE`/`runContract`，复用核心、只读 git、原子写无 `--force` exit 2、编译产物与原工具逐字节相等且兼容 `compileRoleView` | docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C1-contract-adapter.md |
| C2 | `src/commands/receipt.ts` 导出 `RECEIPT_USAGE`/`runReceipt`，复用核心、`skeleton` 与原工具逐字节相等、无 `--force` exit 2、`check` 只读保留 `scopeNote` 与 `STDOUT_MISMATCH` 偏移 | docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C2-receipt-adapter.md |
| C3 | 双入口对账测试锁定 `exec-contract` 与 `receipt` 与原 `src/tools` 的字节与 findings 一致性及 `compileRoleView` 串接 | docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C3-dual-entry-parity.md |
| C4 | 两新测试文件合计 >=24 test，真实先红后绿，定向 6 文件回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 全 exit 0 | docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-tests-and-full-check.md |
| C5 | 写集严格限于 allowed_paths，机械自检全绿，十节回执齐全仅标 `READY_FOR_REVIEW`，独立分支本地提交不碰 main/gate/push | docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅写 allowed_paths 六类路径；不改 `src/cli.ts`、`src/core/**`、`src/tools/**` 或 `e1-four-entry` 守卫的 4 文件。
- Transactions and side effects: `compile`/`skeleton` 仅原子写 `--out`（无 `--force` 不覆盖，失败不留残片）；`check` 严格只读。
- Idempotency and concurrency: 相同输入输出逐字节一致；`npm run check` 按 OP-008 独占运行。
- Rejection paths: 缺 lead 绑定 `PF_SETUP_OID` 或工作树非 clean 立即停报 BLOCKED；遇合同分歧停报 lead。
- Red lines: 不改核心算法、不从环境偷读预算、不预填回执结论、不打栈、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 `lesson suggest --include-kit`（role=builder，分别查 path=src/commands + tag=兼容、path=src/core + tag=测试、tag=证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（06-通用经验 目录不存在，未检索，不称无匹配）。选入 L-001、OP-002、OP-008；拒绝 OP-003、OP-009、OP-012。

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: 本任务同时为 `exec-contract` 与 `receipt-helper` 新增正式命令层，必须对同一输入对比新命令层与原 `src/tools/*.ts` 的逐字节输出和 findings 一致性。
- Evidence: project ledger L-001；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 严格保证 `--json` 模式 stderr 为空且不改动旧 `src/tools/*.ts` 或既有 `role-view`/`dispatch`/`run` 夹具的 stderr 断言。
- Evidence: operator ledger OP-002；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=5 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: Wave 1 四包并行开发，跑最终 `npm run check` 必须先采样确认本机独占。
- Evidence: operator ledger OP-008；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### Rejected

- OP-003: linked worktree hooks 安装路径经验；本任务不操作 git hooks。
- OP-009: 临时锁文件与目录 manifest 封存顺序；本任务仅为单文件原子写，不管理目录 manifest。
- OP-012: 预算 reserve/begin 生命周期；本任务不涉及预算。

## Document impact

- Note: 本包仅新增 `exec-contract` 与 `receipt` 两个命令模块、双入口测试与本任务证据/回执；顶层 CLI help 注册由 Wave 2 的 `PF-CLI-AUTO-WIRING-01` 同步，不修改 README、`docs/DESIGN.md`、`AGENTS.md` 或 `skills`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 allowed_paths 以外任何路径（尤其禁止改 `src/cli.ts`、`src/core/**`、`src/tools/**` 与 `brief`/`dispatch`/`run`/`managed-job.ts`）。
- [ ] 严禁改变已验收 `exec-contract` / `receipt-helper` 核心输出字节或弱化校验规则；严禁从环境偷读预算或预填回执结论。
- [ ] 严禁在无 `--force` 时覆盖已有 `--out`，严禁失败后残留半成品文件，严禁打印未处理异常堆栈。
- [ ] 严禁调用真实模型/网络/宿主或新增依赖；仅交付 `READY_FOR_REVIEW` 本地提交，不改 `main`、不自称 `ACCEPTED`、不跑 `gate`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`task validate`、`receipt-helper check`、`check-return --base=${PF_SETUP_OID:?}`、`git diff --check ${PF_SETUP_OID:?}`。
- Unit/integration: 先红（实现前 `node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts` exit 1）→ 后绿（exit 0，合计 >=24 tests）；再跑定向 6 文件回归与 OP-008 独占 `npm run check`（exit 0）。
- Negative cases: 参数错/文件缺失/非 UTF-8/无 `--force` 覆盖 → exit 2 无 stack；合同篡改、运行时漂移、planning-only 摘要、回执缺节/错序/空节/`待填`/六字段错/`--stdout` 字节差 → exit 1。
- Unverified: 顶层 `flow contract` / `flow receipt` 子进程路由（归 Wave 2 与整批审计验证）；真实模型/网络/跨平台未验证。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: high
- Basis: 参考已验收 `src/commands/role-view.ts`，将两个已验收纯核心封装为薄 CLI 适配层并补 >=24 个双入口对账与负例测试；不改核心或 `cli.ts`，与 Wave 1 其他三包工作量均衡；全离线无真实模型。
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
- question: 是否签收 `PF-CLI-AUTO-ADAPTERS-01` 并与其余 3 个 Wave 1 并行包在同一 setup 提交 S 上并行派工？
- options: A（签收并冻结 setup S 后并行派发 Wave 1 四包）/ B（拆分为两个独立任务或调整退出码口径）
- recommendation: A：两个薄适配层同型且单件体量小，合并为 1 包可使 Wave 1 四个并发包耗时均衡、减少合并面。
- consequence: 签收只授权离线并行实现，不等于已验收或放行合入 `main`；须经 Wave 2 接线与 Wave 3 整批统一审计后由 lead 裁决。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不读取外部导出原件、不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要，已通过 E1-A 准入一致性核验；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（`src/commands/exec-contract.ts` 实现）

- 判据：C1
- 执行角色：builder（可写，仅 `src/commands/exec-contract.ts`）
- 工具：文件编辑、`node`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §3.4、`src/core/exec-contract.ts`、`src/tools/exec-contract.ts`
- 精确命令或发现方法：编写后测试 `runContract(['--help'])`、`compile`、`check` 与覆盖拒绝 exit 2，确认产物与 `src/tools/exec-contract.ts` 逐字节相等
- 预期退出码：`--help`/成功 exit 0；findings exit 1；输入/覆盖错 exit 2
- 关键输出：`CONTRACT_USAGE`、单行 JSON 报告、0 stack
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C1-contract-adapter.md`
- 失败时如何记/停：发现需改核心或 `src/cli.ts` 立即停报 lead

### C2 执行路线（`src/commands/receipt.ts` 实现）

- 判据：C2
- 执行角色：builder（可写，仅 `src/commands/receipt.ts`）
- 工具：文件编辑、`node`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §3.5、`src/core/receipt-helper.ts`、`src/tools/receipt-helper.ts`
- 精确命令或发现方法：编写后测试 `runReceipt(['--help'])`、`skeleton`、`check`、`--stdout` 差字节与无 `--force` exit 2
- 预期退出码：`--help`/成功 exit 0；findings exit 1；输入/覆盖错 exit 2
- 关键输出：`RECEIPT_USAGE`、完整 `scopeNote`、`STDOUT_MISMATCH` offset/line
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C2-receipt-adapter.md`
- 失败时如何记/停：发现需改核心或 `check-return` 立即停报 lead

### C3 执行路线（双入口对账与 `compileRoleView` 串接）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、临时 git 仓库
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/tools/exec-contract.ts`、`src/tools/receipt-helper.ts`、`src/core/role-view.ts`
- 精确命令或发现方法：在两个测试文件中同夹具双跑新适配层与原 `src/tools/*.ts`，断言输出字节与 findings 一致且 `compileRoleView` 通过
- 预期退出码：测试 exit 0
- 关键输出：`Buffer.equals === true`，findings code 全对齐，`compileRoleView` `ok:true`
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C3-dual-entry-parity.md`
- 失败时如何记/停：发现字节或 findings 漂移立即排查修复

### C4 执行路线（先红后绿、定向回归与独占全量 check）

- 判据：C4
- 执行角色：builder
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/exec-contract-cli.test.ts`、`tests/receipt-cli.test.ts` 与既有 4 个测试
- 精确命令或发现方法：先跑首红（exit 1）→ 实现后转绿（exit 0，合计 >=24 tests）；跑 `node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts tests/exec-contract.test.ts tests/receipt-helper.test.ts tests/role-view-wiring.test.ts tests/e1-four-entry.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 先 `ps` 确认 0 并发后独占跑 `npm run check`
- 预期退出码：首红 exit 1；其余全部 exit 0
- 关键输出：测试总数、通过数、0 fail、duration 与进程采样日志
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C4-tests-and-full-check.md`
- 失败时如何记/停：遇并发等待独占重跑；遇真实回归停修

### C5 执行路线（写集核对、机械自检与本地提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`、`node src/tools/receipt-helper.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与本任务十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`task validate`、`receipt-helper check`、`check-return --base=${PF_SETUP_OID:?}`；通过后独立分支本地 commit
- 预期退出码：全部 exit 0
- 关键输出：仅 allowed_paths 六类路径，0 error，回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检失败立即修正

### 冻结长输入记录

无（共享合同为仓库规划文件 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md`，在 setup S 中冻结；无额外外部长脚本）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-AUTO-ADAPTERS-01.md
- Hand off: commit locally on the delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require a passing `check-return` against the lead-frozen setup baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, commands and exit codes, unverified items, deviations
