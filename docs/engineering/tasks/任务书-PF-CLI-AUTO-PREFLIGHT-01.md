---
title: "Wave 1 并行 · 作者与建包前只读预检模块（task preflight 含冻结只读输入哈希核对）"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: agy neon xhigh
role: builder
owner: builder-cli-auto-preflight-01
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-AUTO-PREFLIGHT-01/v1
  content_sha256: 48e310c2b82b5b9d02fd502c397ea328e2d977f39bd1348a96f55fe67376fb60
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# Task book · PF-CLI-AUTO-PREFLIGHT-01 Wave 1 并行 · 作者与建包前只读预检模块（task preflight 含冻结只读输入哈希核对）

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
- Read-only: no
- Allowed paths: src/core/task-preflight.ts, src/commands/task-preflight.ts, tests/task-preflight.test.ts, docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/**, docs/engineering/tasks/交付-PF-CLI-AUTO-PREFLIGHT-01.md
- Forbidden paths: .git/**, .worktrees/**, src/cli.ts, src/tools/**, src/commands/task.ts, src/commands/check-return.ts, src/commands/evidence.ts, src/commands/brief.ts, src/commands/dispatch.ts, src/commands/run.ts, src/commands/managed-job.ts, src/commands/role-view.ts, src/commands/dual-seat.ts, src/commands/delivery-check.ts, src/commands/evidence-manifest.ts, src/commands/exec-contract.ts, src/commands/receipt.ts, src/core/task-package.ts, src/core/rules.ts, src/core/receipt.ts, src/core/receipt-helper.ts, src/core/exec-contract.ts, src/core/authoring.ts, src/core/authoring-source-evidence.ts, src/core/evidence.ts, src/core/delivery-check.ts, src/core/evidence-manifest.ts, tests/delivery-check.test.ts, tests/evidence-manifest.test.ts, tests/exec-contract-cli.test.ts, tests/receipt-cli.test.ts, tests/cli-automation-wiring.test.ts, tests/e1-four-entry.test.ts, tests/fixed-layout.test.ts, tests/fixed-layout-custody.test.ts, tests/task-tools.test.ts, tests/authoring-source-evidence.test.ts, tests/exec-contract.test.ts, tests/cli.test.ts, tests/json-contract.test.ts, plugin/**, skills/**, scripts/**, docs/kit/**, docs/DESIGN.md, README.md, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, 本批次全部 task.json/任务书及其他并行包回执与证据, package.json, package-lock.json, tsconfig.json, tsconfig.build.json, .flow.json, gate.json, models.json, models.example.json
- Risk: L2

### Required reading

- AGENTS.md (角色边界、写集、经验闭环、批次基线与硬规则)
- skills/project-flow-builder/SKILL.md (builder 施工、证据、十节回执与自检流程)
- skills/project-flow-author/SKILL.md (§2.1–§2.2 authoring/canonical 摘要、§6 冻结长夹具规则与 §7 七类真实失误)
- docs/engineering/plans/next-phase-20261223/PLAN.md (本期范围、Wave 1/2/3 并行拓扑与明确不做)
- docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md (§1 通用规则、§2 冻结导出符号表、§3.2 flow task preflight 契约)
- src/commands/task.ts (validateTaskFile 参数与返回结构，直接复用只读不改)
- src/core/authoring.ts (validateAuthoring / AuthoringError 口径，直接复用只读不改)
- src/core/authoring-source-evidence.ts (canonicalAuthoringTaskBookDigest 与 canonicalPlanningPackageDigest，直接复用只读不改)
- src/core/glob.ts (matchesAny 与 normalizePath 用于校验冻结只读输入不得与 allowed_paths 重叠)

## Goals and non-goals

### Goal

按冻结接口合同 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §3.2，在独立新文件中实现 `flow task preflight` 的纯函数核心（`src/core/task-preflight.ts`）、只读命令模块（`src/commands/task-preflight.ts`，导出 `TASK_PREFLIGHT_USAGE` 与 `runTaskPreflight`）及离线测试套件（`tests/task-preflight.test.ts`）。该命令**不依赖 `runtime.json`**，供作者/lead 在起草完任务包与任务书后、派单前一键只读核验：`task validate`、`canonicalAuthoringTaskBookDigest` 联合摘要与 planning-only 冒充拒绝、`output_ref`/`plan_version` 绑定、未展开占位符、角色/路径契约、书↔包身份与旧任务 ID 残留，以及可选冻结只读脚本/夹具（任务包 `frozen_inputs` 或 `--frozen-inputs`）的存在、非符号链接、SHA-256 一致性与只读边界（冻结脚本哈希不单独立 CLI）。不改 `src/cli.ts` 或 `src/commands/task.ts`，与 Wave 1 另 3 包写集零重叠。

### Non-goals

- 不修改 `src/cli.ts` 与 `src/commands/task.ts`（CLI 接线由 Wave 2 的 `PF-CLI-AUTO-WIRING-01` 单写者完成）。
- 不实现 PF-AUTHOR-01B 外部导出原件/签名验证，不改写 `src/core/authoring.ts` 或 `src/core/authoring-source-evidence.ts`。
- 不为冻结只读脚本单独创建一级 CLI 命令，仅作为 `task preflight` 的内置可选校验。
- 不执行任务书内任意 shell 命令，不要求 `runtime.json`，不自动修改任务包或重算覆盖摘要。

## User-visible CLI contract (frozen)

- 命令行语法（经 Wave 2 接入 `src/cli.ts` 后对外暴露，本包通过 `runTaskPreflight(argv)` 实现）：
  - `flow task preflight --task=<task.json> [--book=<book.md>] [--dir=<dir>] [--role=<role>] [--frozen-inputs=<file.json>] [--json]`
  - `flow task preflight --help`
- 冻结导出（供 Wave 2 静态导入）：
  - `export const TASK_PREFLIGHT_USAGE: string`
  - `export function runTaskPreflight(argv: string[]): number`
  - 程序化入口：`export function preflightTaskPackage(options: TaskPreflightOptions): TaskPreflightResult`
- 退出码与 `--json` 契约：
  - `0`：全部适用预检通过（0 error findings）；
  - `1`：存在至少一条 error finding（摘要不符、planning-only 冒充、角色/路径越界、占位残留、旧任务 ID 残留、冻结输入缺失/哈希不符/符号链接/落在可写集等）；
  - `2`：用法/flag 错、文件缺失/不可读/非 UTF-8、非法 JSON、非法 `--role`、不存在 `--dir` 或坏 `--frozen-inputs` 格式（无 stack trace；`--json` 时 stderr 为空）。
  - JSON 报告必含：`schemaVersion: 1`, `ok`, `command: "task-preflight"`, `boundary: "author-preflight-only"`, `taskPath`, `bookPath`, `taskId`, `role`, `planVersion`, `authoring`, `frozenInputs`, `findings`, `warnings`。

## Work items

### C1. 冻结导出合同、无 runtime.json 依赖与参数/帮助契约

新增 `src/core/task-preflight.ts`（纯函数无 IO）与 `src/commands/task-preflight.ts`，导出 `TASK_PREFLIGHT_USAGE`、`runTaskPreflight`、`preflightTaskPackage`；完整处理参数、帮助、exit 2 无 stack 与 `--json` 纯净输出；绝不要求 `runtime.json`，不改 `src/cli.ts` 与 `src/commands/task.ts`。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C1-contract-and-cli.md`

### C2. task validate、authoring 声明、canonical 联合摘要与旧任务 ID/占位符机检

复用 `validateTaskFile`、`validateAuthoring`、`canonicalAuthoringTaskBookDigest`、`canonicalPlanningPackageDigest`；拒绝 planning-only 冒充、CRLF、重复摘要行、版本不符、双花括号模板占位、字段级 `待填` 未替换占位（不误杀正文 prose），以及写入目标/标题中的旧任务 ID 残留；无 `authoring` 记 `skipped`；不误杀合法历史引用。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C2-authoring-identity-placeholders.md`

### C3. 可选冻结只读脚本/夹具核对与只读零副作用

在 `task preflight` 内支持 `task.frozen_inputs` 与 `--frozen-inputs=<file.json>`；核对安全相对路径、非符号链接普通文件、realpath 边界、SHA-256 精确匹配以及不与 `allowed_paths` 重叠；未声明记 `skipped`；前后目录快照证明零写入副作用。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C3-frozen-inputs-and-readonly.md`

### C4. 离线测试、先红后绿、定向回归与独占全量门禁（OP-008）

新增 `tests/task-preflight.test.ts`（>=20 个独立 test），真实记录首红→后绿、定向回归、`typecheck`、`docs:check` 与 `OP-008` 独占 `npm run check`（exit 0 + 进程采样）。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-tests-and-full-check.md`

### C5. 窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}` 仅 5 类允许路径，机械自检全绿，十节回执齐全仅标 `READY_FOR_REVIEW`，独立分支本地提交。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 纯核心 + 命令模块导出 `TASK_PREFLIGHT_USAGE`/`runTaskPreflight`/`preflightTaskPackage`，无 `runtime.json` 依赖，参数/帮助/exit 2 无 stack 合规，不改 `src/cli.ts`/`task.ts` | docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C1-contract-and-cli.md |
| C2 | 复用 `validateTaskFile`/`validateAuthoring`/`canonicalAuthoringTaskBookDigest`，拒绝 planning-only 冒充/CRLF/篡改/版本错/占位/旧任务 ID 残留，无 `authoring` 记 `skipped`，不误杀合法历史引用 | docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C2-authoring-identity-placeholders.md |
| C3 | 内置可选 `frozen_inputs` / `--frozen-inputs` 核对存在/非符号链接/SHA-256/非可写边界，双源冲突拒绝，未声明记 `skipped`，全程零写入副作用 | docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C3-frozen-inputs-and-readonly.md |
| C4 | `tests/task-preflight.test.ts` >=20 test 覆盖全部正反例与 `L-001` 一致性，真实先红后绿，定向回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 全 exit 0 | docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-tests-and-full-check.md |
| C5 | 写集严格限于 allowed_paths，机械自检全绿，十节回执齐全仅标 `READY_FOR_REVIEW`，独立分支本地提交不碰 main/gate/push | docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅写 allowed_paths 五类路径；不改 `src/cli.ts`、`src/commands/task.ts`、既有核心或其它 Wave 1 并行包文件。
- Transactions and side effects: 严格只读，绝不回写任务包/任务书，绝不执行冻结脚本；临时夹具仅放系统 tmpdir。
- Idempotency and concurrency: 多次只读运行输出确定；最终 `npm run check` 按 OP-008 独占运行。
- Rejection paths: 缺 lead 绑定 `PF_SETUP_OID` 或工作树非 clean 立即停报 BLOCKED；遇合同歧义停报 lead，不扩写。
- Red lines: 不放行 planning-only 摘要冒充、不跟随冻结脚本符号链接、不放行落入 `allowed_paths` 的冻结脚本、不把未声明标为 `passed`、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 `lesson suggest --include-kit`（role=builder，分别查 path=src/commands + tag=兼容、path=src/core + tag=测试、tag=证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（06-通用经验 目录不存在，未检索，不称无匹配）。选入 L-001、OP-002、OP-008；拒绝 OP-003、OP-009、OP-012。

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: `task preflight` 复用 `validateTaskFile`、`validateAuthoring` 与 `canonicalAuthoringTaskBookDigest`，须保证同份坏任务包在 `task validate` 与 `task preflight` 间结论一致不漂移。
- Evidence: project ledger L-001；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 旧任务包无 `authoring` 或无 `frozen_inputs` 时会记录显式状态/提示，须确保 `--json` 模式 stderr 为空且不干扰既有 `task validate` 夹具。
- Evidence: operator ledger OP-002；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=5 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: Wave 1 四包并行开发，跑最终 `npm run check` 必须先采样确认本机独占。
- Evidence: operator ledger OP-008；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### Rejected

- OP-003: linked worktree hooks 安装路径经验；本任务不操作 git hooks。
- OP-009: 临时锁文件与封存清单顺序；本任务严格只读无锁文件。
- OP-012: 预算 reserve/begin 生命周期；本任务不涉及预算。

## Document impact

- Note: 本包仅新增 task preflight 纯核心、命令模块、离线测试与本任务证据/回执；顶层 CLI help 注册由 Wave 2 的 `PF-CLI-AUTO-WIRING-01` 同步，不修改 README、`docs/DESIGN.md`、`AGENTS.md` 或 `skills`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 allowed_paths 以外任何路径（尤其禁止改 `src/cli.ts`、`src/commands/task.ts` 与其他 Wave 1 并行包文件）。
- [ ] 严禁把 `canonicalPlanningPackageDigest` 当作联合权威放行，严禁静默把未声明 `authoring` 或未声明 `frozen_inputs` 标为 `passed`。
- [ ] 严禁跟随符号链接核对冻结脚本、严禁放行落在 `allowed_paths` 内的所谓只读冻结脚本、严禁执行冻结脚本本身。
- [ ] 严禁修改或回写任务包/任务书/目标仓库文件，严禁调用真实模型/网络/宿主或新增依赖。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交；不自称 `ACCEPTED`、不改 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`task validate`、`receipt-helper check`、`check-return --base=${PF_SETUP_OID:?}`、`git diff --check ${PF_SETUP_OID:?}`。
- Unit/integration: 先红（实现前 `node --test tests/task-preflight.test.ts` exit 1）→ 后绿（exit 0，>=20 tests）；再跑定向 5 文件回归与 OP-008 独占 `npm run check`（exit 0）。
- Negative cases: 缺书/CRLF/重复摘要行/单字节篡改/planning-only 冒充/`output_ref` v1 对 v3/角色越界/双花括号占位/旧任务 ID 借用/冻结脚本缺失·篡改·符号链接·路径穿越·落入 `allowed_paths`·双源冲突 → 准确拒绝；坏参数/坏 JSON → exit 2 无 stack。
- Unverified: 顶层 `flow task preflight` 子进程路由（归 Wave 2 与整批审计验证）；外部原件签名（PF-AUTHOR-01B 未实现）；书中命令实际可执行性与跨平台路径行为未验证。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: high
- Basis: 复用已有 `validateTaskFile`、`validateAuthoring` 与 `canonicalAuthoringTaskBookDigest`，新增纯预检核心、只读命令模块与 >=20 个离线测试（含冻结只读输入与旧任务 ID 扫描），不碰 `src/cli.ts` 与 `task.ts`；全离线无真实模型。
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
- question: 是否签收 `PF-CLI-AUTO-PREFLIGHT-01` 并与其余 3 个 Wave 1 并行包在同一 setup 提交 S 上并行派工？
- options: A（签收并冻结 setup S 后并行派发 Wave 1 四包）/ B（调整 `task preflight` 或冻结输入校验口径）
- recommendation: A：无需 `runtime.json` 即可在起草/审签前一次性机检摘要、身份、占位与冻结脚本哈希，写集与其余并行包零冲突。
- consequence: 签收只授权离线并行实现，不等于已验收或放行合入 `main`；须经 Wave 2 接线与 Wave 3 整批统一审计后由 lead 裁决。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不读取外部导出原件、不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要，已通过 E1-A 准入一致性核验；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（冻结导出合同与参数/帮助契约）

- 判据：C1
- 执行角色：builder（可写，仅 `src/core/task-preflight.ts` 与 `src/commands/task-preflight.ts`）
- 工具：文件编辑、`node`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §1、§2、§3.2
- 精确命令或发现方法：编写模块后运行 `node --input-type=module -e "import { runTaskPreflight } from './src/commands/task-preflight.ts'; process.exitCode = runTaskPreflight(['--help']);"` 与缺失 `--task` 的 `--json` 负例
- 预期退出码：`--help` exit 0；参数错 exit 2
- 关键输出：`TASK_PREFLIGHT_USAGE` 含 `author-preflight-only`；错误信封无 stack 且 stderr 为空
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C1-contract-and-cli.md`
- 失败时如何记/停：导出签名不符或需改 `src/cli.ts`/`task.ts` 立即停报 lead

### C2 执行路线（task validate、canonical 联合摘要、占位与旧任务 ID 扫描）

- 判据：C2
- 执行角色：builder
- 工具：`node --test`、临时 git 仓库
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`src/commands/task.ts`、`src/core/authoring.ts`、`src/core/authoring-source-evidence.ts`
- 精确命令或发现方法：在 `tests/task-preflight.test.ts` 中构造带真实 git commit、waiver、合法/篡改联合摘要、planning-only 摘要、CRLF、双花括号、旧任务 ID 借用及合法历史引用夹具；跑 `node --test tests/task-preflight.test.ts`
- 预期退出码：测试 exit 0（正向 0、各负例 1）
- 关键输出：planning-only 报 `LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE`；借用旧证据目录报 `STALE_TASK_ID`；历史引用不误杀
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C2-authoring-identity-placeholders.md`
- 失败时如何记/停：与 `validateTaskFile` 判定分歧时立即查明原因，不改既有 `task.ts`

### C3 执行路线（可选冻结只读脚本核对与只读零副作用）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、临时目录与符号链接夹具
- 工作目录：`${PF_WORKTREE:?}`
- 输入：带 `frozen_inputs` 字段的任务包与独立 `--frozen-inputs` JSON 文件
- 精确命令或发现方法：在 `tests/task-preflight.test.ts` 覆盖通过/缺失/篡改一字节/符号链接/路径穿越/落入 `allowed_paths`/双源冲突/未声明 `skipped` 与前后目录快照比对
- 预期退出码：测试 exit 0
- 关键输出：每类负例返回对应稳定 code，前后目录 SHA-256 快照完全一致
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C3-frozen-inputs-and-readonly.md`
- 失败时如何记/停：若发现误跟随符号链接或写文件副作用立即修复

### C4 执行路线（先红后绿、定向回归与独占全量 check）

- 判据：C4
- 执行角色：builder
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/task-preflight.test.ts` 与既有 4 个相关测试
- 精确命令或发现方法：先跑首红（exit 1）→ 实现后转绿（exit 0，>=20 tests）；跑 `node --test tests/task-preflight.test.ts tests/task-tools.test.ts tests/authoring-source-evidence.test.ts tests/exec-contract.test.ts tests/e1-four-entry.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 先 `ps` 确认 0 并发后独占跑 `npm run check`
- 预期退出码：首红 exit 1；其余全部 exit 0
- 关键输出：测试总数、通过数、0 fail、duration 与进程采样日志
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C4-tests-and-full-check.md`
- 失败时如何记/停：遇并发先等独占重跑；遇真实回归停修不弱化断言

### C5 执行路线（写集核对、机械自检与本地提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`、`node src/tools/receipt-helper.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}` 与本任务十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json --json`、`node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-PREFLIGHT-01.md --json`、`node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-PREFLIGHT-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-PREFLIGHT-01.md --base=${PF_SETUP_OID:?} --json`；通过后独立分支本地 commit
- 预期退出码：全部 exit 0
- 关键输出：仅 allowed_paths，0 error，回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-PREFLIGHT-01/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检报错立即修正

### 冻结长输入记录

无（共享合同为仓库规划文件 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md`，在 setup S 中冻结；无额外外部长脚本）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-AUTO-PREFLIGHT-01.md
- Hand off: commit locally on the delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require a passing `check-return` against the lead-frozen setup baseline `${PF_SETUP_OID:?}`
- Report back: delivery commit OID, changed files, commands and exit codes, unverified items, deviations
