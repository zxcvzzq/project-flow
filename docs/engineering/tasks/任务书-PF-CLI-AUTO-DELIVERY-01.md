---
title: "Wave 1 并行 · 单任务交付前一键只读机械总检模块（delivery check 核心、命令与测试）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: agy neon xhigh
role: builder
owner: builder-cli-auto-delivery-01
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-AUTO-DELIVERY-01/v1
  content_sha256: 6b699a2570ab3cdea3c11d3200c2bd0605ba482872c07349f1113d0bd393ad48
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# Task book · PF-CLI-AUTO-DELIVERY-01 Wave 1 并行 · 单任务交付前一键只读机械总检模块（delivery check 核心、命令与测试）

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
- Read-only: no
- Allowed paths: src/core/delivery-check.ts, src/commands/delivery-check.ts, tests/delivery-check.test.ts, docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/**, docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md
- Forbidden paths: .git/**, .worktrees/**, src/cli.ts, src/tools/**, src/commands/task.ts, src/commands/check-return.ts, src/commands/evidence.ts, src/commands/brief.ts, src/commands/dispatch.ts, src/commands/run.ts, src/commands/managed-job.ts, src/commands/role-view.ts, src/commands/dual-seat.ts, src/commands/task-preflight.ts, src/commands/evidence-manifest.ts, src/commands/exec-contract.ts, src/commands/receipt.ts, src/core/task-package.ts, src/core/rules.ts, src/core/receipt.ts, src/core/receipt-helper.ts, src/core/exec-contract.ts, src/core/authoring.ts, src/core/authoring-source-evidence.ts, src/core/evidence.ts, src/core/task-preflight.ts, src/core/evidence-manifest.ts, tests/task-preflight.test.ts, tests/evidence-manifest.test.ts, tests/exec-contract-cli.test.ts, tests/receipt-cli.test.ts, tests/cli-automation-wiring.test.ts, tests/e1-four-entry.test.ts, tests/fixed-layout.test.ts, tests/fixed-layout-custody.test.ts, tests/task-tools.test.ts, tests/receipt-helper.test.ts, tests/check-return.test.ts, tests/cli.test.ts, tests/json-contract.test.ts, plugin/**, skills/**, scripts/**, docs/kit/**, docs/DESIGN.md, README.md, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, 本批次全部 task.json/任务书及其他并行包回执与证据, package.json, package-lock.json, tsconfig.json, tsconfig.build.json, .flow.json, gate.json, models.json, models.example.json
- Risk: L2

### Required reading

- AGENTS.md (角色边界、写集、经验闭环、批次基线与硬规则)
- skills/project-flow-builder/SKILL.md (builder 施工、证据、十节回执与自检流程)
- docs/engineering/plans/next-phase-20261223/PLAN.md (本期范围、Wave 1/2/3 并行拓扑与明确不做)
- docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md (§1 通用规则、§2 冻结导出符号表、§3.1 flow delivery check 契约)
- src/commands/task.ts (validateTaskFile 参数与返回结构，直接复用只读不改)
- src/core/receipt-helper.ts (parseReceiptTaskSpec 与 checkReceiptText 口径，直接复用只读不改)
- src/commands/check-return.ts (checkReturn 选项、findings/warnings 与 CheckReturnInputError 口径，直接复用只读不改)
- src/commands/role-view.ts (独立命令模块导出 *_USAGE 与 run*(argv): number 的风格与错误处理参照)

## Goals and non-goals

### Goal

按冻结接口合同 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §3.1，在独立新文件中实现 `flow delivery check` 的纯聚合核心（`src/core/delivery-check.ts`）、只读命令模块（`src/commands/delivery-check.ts`，导出 `DELIVERY_USAGE` 与 `runDelivery`）及离线测试套件（`tests/delivery-check.test.ts`）。直接复用既有 `validateTaskFile`、`parseReceiptTaskSpec`/`checkReceiptText`、`checkReturn` 与只读 `git --no-optional-locks diff --check`，将交付前 4 项机械自检收敛为一次只读调用；不改 `src/cli.ts`（留给 Wave 2 唯一写者 `PF-CLI-AUTO-WIRING-01` 统一接线），不改任何既有规则模块或旧测试，与 Wave 1 另 3 个并行包写集零重叠。

### Non-goals

- 不修改 `src/cli.ts`（统一注册与 CLI help 由 Wave 2 的 `PF-CLI-AUTO-WIRING-01` 单写者完成）。
- 不修改既有 `task.ts`、`check-return.ts`、`rules.ts`、`receipt-helper.ts`、`auto.ts` 或任何既有测试文件。
- 不执行 `npm test` / `gate`、不自动修复回执或代码、不检查未跟踪文件的空白、不替代独立审计或签发、不新增 MCP 工具。
- 不涉及上一期大头（B4/C6/C3/C5 真实评估、`managed-run` 只读缺口、自动续跑、OS 沙箱、多轮评测汇总器）。

## User-visible CLI contract (frozen)

- 命令行语法（经 Wave 2 接入 `src/cli.ts` 后对外暴露，本包通过 `runDelivery(argv)` 直接实现）：
  - `flow delivery check --task=<task.json> --receipt=<delivery.md> --base=<ref> [--dir=<dir>] [--stdout=<file>] [--json]`
  - `flow delivery --help` / `flow delivery help` / `flow delivery check --help`
- 冻结导出（供 Wave 2 静态导入）：
  - `export const DELIVERY_USAGE: string`
  - `export function runDelivery(argv: string[]): number`
  - 程序化入口：`export function runDeliveryCheck(options: DeliveryCheckOptions): DeliveryCheckResult`
- 退出码与 `--json` 契约：
  - `0`：全部已执行机械子检通过（允许非阻断 warning 与旧任务包未传 `--stdout` 时 `receiptPreflight` 显式 `skipped`）；
  - `1`：至少一项机械子检失败（含 `git diff --check` 命中空白/冲突标记、回执 frontmatter 损坏、任务/回执/CR/DOC-01 findings），4 项只读子检结果一次报全；
  - `2`：用法/flag 错、文件缺失/不可读/非 UTF-8、非法任务 JSON、非 git 目录、不可解析 `--base`、旧任务无 `output_schema` 却显式传 `--stdout`、git 执行失败（无 stack trace；`--json` 时 stderr 为空）。
  - JSON 报告必含：`schemaVersion: 1`, `ok`, `command: "delivery-check"`, `boundary: "mechanical-preflight-only"`, `dir`, `taskPath`, `receiptPath`, `base`, `resolvedBase`, `head`, `worktreeDirty`, `skippedSteps`, `warnings`, `steps: { taskValidate, receiptPreflight, checkReturn, gitDiffCheck }`。

## Work items

### C1. 冻结导出合同、纯核心分层与参数/帮助契约

实现 `src/core/delivery-check.ts`（纯函数：结果汇总、退出码计算、`git diff --check` 输出解析、人类可读渲染）与 `src/commands/delivery-check.ts`（导出 `DELIVERY_USAGE`、`runDelivery`、`runDeliveryCheck`）。严格校验参数与 `--help` 路径，无 stack 泄漏，不改 `src/cli.ts`。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C1-contract-and-cli.md`

### C2. 四步机械检查真实复用与跨入口一致性（L-001）

直接复用 `validateTaskFile`、`parseReceiptTaskSpec`/`checkReceiptText`、`checkReturn` 与只读 `git --no-optional-locks diff --check <resolvedBase>`；将 git 命中（exit 2）正确映射为 `gitDiffCheck.status="failed"` 与总检 exit 1；同一临时 git 夹具双入口对比正向及逐项/多点负例。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C2-reuse-and-parity.md`

### C3. 退出码分层、legacy 兼容、warning 透传（OP-002）与只读零副作用

严格区分 0/1/2；旧任务包无 `output_schema` 且未传 `--stdout` 记 `skipped`（绝不记 `passed`），带 `--stdout` 退 2；回执 frontmatter 损坏归 exit 1；透传全部 warnings 且 `--json` 保持空 stderr；前后目录快照证明零文件写入与零 git 状态改动。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C3-boundaries-legacy-readonly.md`

### C4. 离线测试、先红后绿、定向回归与独占全量门禁（OP-008）

新增 `tests/delivery-check.test.ts`（>=18 个独立 test），真实记录首红→后绿、定向回归、`typecheck`、`docs:check` 与 `OP-008` 独占 `npm run check`（exit 0 + 进程采样）。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-tests-and-full-check.md`

### C5. 窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅 5 类允许路径，无 `src/cli.ts` 或既有文件改动；通过 `task validate`、`receipt-helper check`、`check-return --base=${PF_SETUP_OID:?}` 与 `git diff --check`；交 `READY_FOR_REVIEW` 本地提交。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 纯核心 + 命令模块导出 `DELIVERY_USAGE`/`runDelivery`/`runDeliveryCheck`，参数/帮助/JSON 信封/exit 2 无 stack 严格合规，明示 `mechanical-preflight-only`，不改 `src/cli.ts` | docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C1-contract-and-cli.md |
| C2 | 真实复用 4 项既有检查无规则复制；git diff --check 命中正确映射为 exit 1；同夹具跨入口对比正向、逐项负例与多缺陷同报一致 | docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C2-reuse-and-parity.md |
| C3 | 0/1/2 退出码分层严格；旧包无 `output_schema` 记 `skipped`（带 `--stdout` exit 2）；frontmatter 损坏归 exit 1；warning 完整透传；全路径零写入副作用 | docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C3-boundaries-legacy-readonly.md |
| C4 | `tests/delivery-check.test.ts` >=18 test 覆盖全部场景，真实先红后绿，定向回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 全 exit 0 | docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-tests-and-full-check.md |
| C5 | 写集严格限于 allowed_paths，机械自检全绿，十节回执齐全且仅标 `READY_FOR_REVIEW`，独立分支本地提交不碰 main/gate/push | docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅写 allowed_paths 五类路径；不修改 `src/cli.ts`、既有命令/核心/测试或其它 Wave 1 并行包路径。
- Transactions and side effects: 被测命令 `runDelivery` 严格只读，对目标仓库零文件写入、零锁文件、零 git 引用修改；测试临时仓库仅建于系统 tmpdir。
- Idempotency and concurrency: Wave 1 四包并行开发与定向测试互不冲突；运行全量 `npm run check` 前按 OP-008 采样确认独占，单机同时最多一个全量检查进程。
- Rejection paths: 缺 lead 冻结 setup `PF_SETUP_OID` 或工作树非 clean 立即停报 BLOCKED；若发现必须改动既有模块或合同有冲突立即停报 lead，绝不扩写。
- Red lines: 不复制第二套规则、不把 `skipped` 伪装为 `passed`、不误把 `git diff --check` 命中当 exit 2、不吞 warnings、不调模型/网络、不自称 ACCEPTED。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 `lesson suggest --include-kit`（role=builder，分别查 path=src/commands + tag=兼容、path=src/core + tag=测试、tag=证据；均 exit 0）：operator.state=ok（entries=12，`~/.project-flow/experience/ledger.md`），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 目录不存在，未检索，不称无匹配）。选入 L-001、OP-002、OP-008；拒绝 OP-003、OP-009、OP-012。

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: `delivery check` 聚合既有 `validateTaskFile`、`receipt-helper` 与 `checkReturn`，必须用同一份临时夹具双向验证总检与单跑原命令结果一致，绝不复制漂移分支。
- Evidence: project ledger L-001；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: `check-return` 与旧包 skipped 会产生非阻断 warning；必须明确区分 `--json`（stderr 为空，warning 进 JSON）与人类模式，绝不静默丢弃或污染 JSON stdout。
- Evidence: operator ledger OP-002；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=5 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: Wave 1 有 4 个并行 builder，单测/定向可并行，但最终跑 `npm run check` 前必须先 `ps` 采样并独占运行。
- Evidence: operator ledger OP-008；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### Rejected

- OP-003: linked worktree hooks 安装路径经验；本任务不操作 git hooks。
- OP-009: 临时锁文件与封存清单顺序；本任务严格只读，不写锁或封存目录。
- OP-012: 预算 reserve/begin 生命周期；本任务无预算或运行证据封存。

## Document impact

- Note: 本包只新增 delivery check 纯核心、命令模块、离线测试与本任务证据/回执；顶层 CLI help 注册由 Wave 2 的 `PF-CLI-AUTO-WIRING-01` 同步，不修改 README、`docs/DESIGN.md`、`AGENTS.md` 或 `skills`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 allowed_paths 以外任何路径（尤其严禁修改 `src/cli.ts` 与其他 Wave 1 并行包的路径）；若发现合同缺口立即停报 lead，绝不擅自扩写。
- [ ] 严禁重写第二套 task/receipt/check-return 规则或静默把旧包缺失 `output_schema` 标为 `passed`；严禁把 `git diff --check` 命中（exit 2）吞错或错报为总检 exit 2。
- [ ] 命令必须严格只读：不得在目标仓库写入任何文件、锁或临时文件；测试临时夹具只放系统 tmpdir。
- [ ] 严禁调用真实模型、网络或宿主，严禁新增 npm 依赖，严禁伪造红绿日志或并发下冒充独占全量通过。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交；绝不改 `main`、不自审 `ACCEPTED`、不跑 `gate`、不 `merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --json`、`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md --json`、`node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md --base=${PF_SETUP_OID:?} --json`、`git diff --check ${PF_SETUP_OID:?}`。
- Unit/integration: 先红（实现前 `node --test tests/delivery-check.test.ts` exit 1）→ 后绿（exit 0，>=18 tests）；再跑定向 7 文件回归与 OP-008 独占 `npm run check`（exit 0）。
- Negative cases: 缺参数/坏 JSON/非 UTF-8/非 git/坏 `--base`/旧包无 `output_schema` + `--stdout` → exit 2 无 stack；角色越界、回执缺节/空节/`待填`/六字段错/`--stdout` 差字节、CR-12/DOC-01/CR-02 失败、frontmatter 损坏、`git diff --check` 尾随空白与冲突标记 → exit 1；多缺陷同报与只读快照不变。
- Unverified: `flow delivery check` 通过顶层 `src/cli.ts` 的子进程路由（归 Wave 2 `PF-CLI-AUTO-WIRING-01` 与整批审计验证）；真实模型/网络/跨平台/超大仓库性能/未跟踪文件空白检查均未验证。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: high
- Basis: 复用已有 `validateTaskFile`、`receipt-helper`、`checkReturn` 与只读 `git diff --check`，新增纯聚合核心、只读命令模块与 >=18 个离线测试，不碰 `src/cli.ts` 或既有代码；全离线无真实模型。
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
- question: 是否签收 `PF-CLI-AUTO-DELIVERY-01` 并与其余 3 个 Wave 1 并行包在同一 setup 提交 S 上并行派工？
- options: A（签收并冻结 setup S 后并行派发 Wave 1 四包）/ B（调整 `delivery check` 契约或范围）
- recommendation: A：写集完全独立且零碰撞，直接复用既有 4 项机械校验，不碰 `src/cli.ts`。
- consequence: 签收只授权离线并行实现，不等于已验收或放行合入 `main`；须经 Wave 2 接线与 Wave 3 整批统一审计后由 lead 裁决。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不读取外部导出原件、不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要，已通过 E1-A 准入一致性核验；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（冻结导出合同与参数/帮助契约）

- 判据：C1
- 执行角色：builder（可写，仅 `src/core/delivery-check.ts` 与 `src/commands/delivery-check.ts`）
- 工具：文件编辑、`node`、`npm run typecheck`
- 工作目录：lead 派工绑定的独立工作树 `${PF_WORKTREE:?}`（先用 `git rev-parse --show-toplevel` 核对）
- 输入：`docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §1、§2、§3.1
- 精确命令或发现方法：编写模块后运行 `node --input-type=module -e "import { DELIVERY_USAGE, runDelivery } from './src/commands/delivery-check.ts'; process.exitCode = runDelivery(['--help']);"` 与缺失 `--base` 的 `--json` 负例命令，确认 exit 0/2、stdout 单行 JSON、stderr 空且无 stack
- 预期退出码：`--help` exit 0；参数错 exit 2
- 关键输出：`DELIVERY_USAGE` 含 `mechanical-preflight-only`；错误信封 `schemaVersion:1, ok:false, command:"delivery-check"`
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C1-contract-and-cli.md`
- 失败时如何记/停：导出签名与 `CLI-CONTRACT.md` 不符或需改 `src/cli.ts` 立即停报 lead

### C2 执行路线（四步复用与跨入口一致性）

- 判据：C2
- 执行角色：builder（可写测试与证据，对既有源码只读）
- 工具：`node --test`、临时 git 仓库
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/commands/task.ts`、`src/core/receipt-helper.ts`、`src/commands/check-return.ts`
- 精确命令或发现方法：在 `tests/delivery-check.test.ts` 中构造临时 git 仓库夹具，逐项对比 `runDelivery` 与单跑 `validateTaskFile`/`checkReceiptText`/`checkReturn`/`git diff --check`；执行 `node --test tests/delivery-check.test.ts`
- 预期退出码：测试全绿 exit 0（被测正向 exit 0、各负例 exit 1）
- 关键输出：正向 4/4 `passed`；各负例 `gitDiffCheck` 命中映射为总检 exit 1；多缺陷同报无截断
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C2-reuse-and-parity.md`
- 失败时如何记/停：发现与既有规则口径分歧时不得改既有规则，须先复核调用方式，仍不兼容则停报 lead

### C3 执行路线（边界退出码、legacy、warning 透传与只读快照）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、临时目录快照校验
- 工作目录：`${PF_WORKTREE:?}`
- 输入：旧任务包夹具（无 `output_schema`）、缺 frontmatter 回执、带 warning 回执、坏文件/非 git 目录
- 精确命令或发现方法：在 `tests/delivery-check.test.ts` 独立断言 exit 0/1/2 分层、`skippedSteps`、`warnings` 透传及运行前后目录文件 SHA-256 快照一致
- 预期退出码：测试 exit 0
- 关键输出：`output_schema_absent` 记 `skipped`（带 `--stdout` exit 2）；frontmatter 损坏归 exit 1；前后快照 0 diff
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C3-boundaries-legacy-readonly.md`
- 失败时如何记/停：发现任何文件写入副作用或 stderr 污染 JSON 立即修复后重测

### C4 执行路线（先红后绿、定向回归与独占全量 check）

- 判据：C4
- 执行角色：builder
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/delivery-check.test.ts` 与既有 6 个回归测试
- 精确命令或发现方法：先写测试在实现缺失前跑 `node --test tests/delivery-check.test.ts` 存首红日志（exit 1）；实现后同命令转绿（exit 0，>=18 tests）；再跑 `node --test tests/delivery-check.test.ts tests/task-tools.test.ts tests/receipt-helper.test.ts tests/check-return.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/e1-four-entry.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 先 `ps -eo pid,ppid,etime,command | grep -E "node --test|npm run check|npm test" | grep -v grep` 确认 0 并发后独占跑 `npm run check`
- 预期退出码：首红 exit 1；后绿、定向、`typecheck`、`docs:check` 与独占 `npm run check` 均 exit 0
- 关键输出：测试总数、通过数、0 fail/0 skipped、duration 与进程采样日志
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C4-tests-and-full-check.md`
- 失败时如何记/停：全量出现并发干扰须等待后重新独占运行；若出现真实代码回归不得隐瞒或弱化断言

### C5 执行路线（写集核对、机械自检与本地提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`、`node src/tools/receipt-helper.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与本任务十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --json`、`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md --json`、`node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-DELIVERY-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md --base=${PF_SETUP_OID:?} --json`；全部通过后仅在交付分支本地 commit
- 预期退出码：全部 exit 0
- 关键输出：写集仅 allowed_paths，0 error，回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-DELIVERY-01/C5-scope-and-delivery.md`
- 失败时如何记/停：出现任何越界文件或机械自检失败须先修正，绝不越界提交

### 冻结长输入记录

无（本包依赖的共享合同 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` 为仓库规划文档，在 lead 冻结 setup S 中提交并直接阅读；无额外外部长脚本夹具）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-AUTO-DELIVERY-01.md
- Hand off: commit locally on the delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require a passing `check-return` against the lead-frozen setup baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, commands and exit codes, unverified items, deviations
