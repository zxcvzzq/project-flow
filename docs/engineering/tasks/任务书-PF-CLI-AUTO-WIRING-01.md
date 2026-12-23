---
title: "Wave 2 单写者集成 · 统一注册 5 项 CLI 自动化入口到 src/cli.ts 与端到端回归测试"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: agy neon xhigh
role: builder
owner: builder-cli-auto-wiring-01
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-AUTO-WIRING-01/v1
  content_sha256: 2607e0b87e89220515ef069b64ea3ade124e937828941250ea415bf1f3e584a2
  waiver:
    approval_ref: "owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)"
    reason: "负责人 2026-12-23 在会话中明确指示：『之后planner 没有astra了，用agy的neon xhigh做planner吧』。本任务包与任务书由 agy neon xhigh 实际起草，不冒充 Astra，亦不替代 lead 审签、独立审计或 gate。"
    substitute: agy neon xhigh
---

# Task book · PF-CLI-AUTO-WIRING-01 Wave 2 单写者集成 · 统一注册 5 项 CLI 自动化入口到 src/cli.ts 与端到端回归测试

## Basic info

- Role: builder
- Reviewer: lead
- Review level: L2
- Repository: /Applications/My_everything/dsh/project-flow
- HEAD: 0f67955c48917bf89e4b323fcb3cb0d5cb1a165a
- Read-only: no
- Allowed paths: src/cli.ts, tests/cli-automation-wiring.test.ts, docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/**, docs/engineering/tasks/交付-PF-CLI-AUTO-WIRING-01.md
- Forbidden paths: .git/**, .worktrees/**, src/core/**, src/commands/**, src/tools/**, tests/delivery-check.test.ts, tests/task-preflight.test.ts, tests/evidence-manifest.test.ts, tests/exec-contract-cli.test.ts, tests/receipt-cli.test.ts, tests/e1-four-entry.test.ts, tests/fixed-layout.test.ts, tests/fixed-layout-custody.test.ts, tests/task-tools.test.ts, tests/evidence.test.ts, tests/receipt-helper.test.ts, tests/exec-contract.test.ts, tests/role-view-wiring.test.ts, tests/check-return.test.ts, tests/cli.test.ts, tests/json-contract.test.ts, tests/run-evidence-runner.test.ts, tests/run-budget-evidence-runner.test.ts, plugin/**, skills/**, scripts/**, docs/kit/**, docs/DESIGN.md, README.md, docs/engineering/plans/**, docs/engineering/review/**, docs/engineering/ledger/**, docs/engineering/experience/**, docs/engineering/audit/**, 本批次全部 task.json/任务书及 Wave 1/Wave 3 回执与证据, package.json, package-lock.json, tsconfig.json, tsconfig.build.json, .flow.json, gate.json, models.json, models.example.json
- Risk: L2

### Required reading

- AGENTS.md (角色边界、写集、经验闭环、批次基线与硬规则)
- skills/project-flow-builder/SKILL.md (builder 施工、证据、十节回执与自检流程)
- docs/engineering/plans/next-phase-20261223/PLAN.md (Wave 2 角色边界与依赖顺序)
- docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md (§1 通用规则、§2 冻结导出符号表与 §3.1–§3.5 全部 5 项 CLI 契约)
- src/cli.ts (顶层 main() 路由、help 快捷路由、runTaskCommand、runEvidence、USAGE 与 parseArgs 错误回退)
- tests/cli.test.ts (既有 CLI 行为回归基线，只读不改)
- tests/json-contract.test.ts (既有 JSON 契约回归基线，只读不改)
- tests/run-evidence-runner.test.ts (第 405–412 行对 src/cli.ts USAGE 文案的正则断言，接线不可破坏)
- tests/e1-four-entry.test.ts (第 354–368 行源码守卫参照，只读不改)

## Goals and non-goals

### Goal

作为本期 CLI 自动化批次唯一允许修改 `src/cli.ts` 的单写者，在 lead 将 Wave 1 四个并行包（`PF-CLI-AUTO-DELIVERY-01`、`PF-CLI-AUTO-PREFLIGHT-01`、`PF-CLI-AUTO-MANIFEST-01`、`PF-CLI-AUTO-ADAPTERS-01`）合入集成基线 `S_W2` 后，按冻结接口合同 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md` §2 将 5 项已实现命令入口统一接入 `src/cli.ts`（`flow delivery check`、`flow task preflight`、`flow evidence manifest`、`flow contract compile/check`、`flow receipt skeleton/check` 及对应 help/usage），并新增真实子进程端到端集成测试 `tests/cli-automation-wiring.test.ts` 覆盖全部 5 项入口、跨命令串接链与既有命令零回归。严禁修改 Wave 1 的任何 `src/core/**` 或 `src/commands/**` 文件；若发现 Wave 1 模块不满足冻结合同立即停报 lead，绝不扩写。

### Non-goals

- 不修改 Wave 1 产出的任何 `src/core/**` 或 `src/commands/**` 文件；不修补或改写既有命令逻辑。
- 不新增 MCP 工具，不修改 `plugin/`、`skills/`、`docs/DESIGN.md`、`README.md` 或任何旧测试文件。
- 不涉及上一期大头（B4/C6/C3/C5 真实评估、`managed-run` 只读缺口、自动续跑、OS 沙箱、多轮评测汇总器）。
- 不合入 `main`、不跑 `gate`、不 `push`、不替代 Wave 3 整批统一独立审计。

## User-visible CLI contract (frozen wiring surface)

本包将下列 5 个正式 CLI 表面接入 `src/cli.ts`（与 `CLI-CONTRACT.md` §2–§3 逐字一致）：

1. `flow delivery check --task=<task.json> --receipt=<delivery.md> --base=<ref> [--dir=<dir>] [--stdout=<file>] [--json]`（+ `flow help delivery`）
2. `flow task preflight --task=<task.json> [--book=<book.md>] [--dir=<dir>] [--role=<role>] [--frozen-inputs=<file.json>] [--json]`（挂载在 `runTaskCommand`）
3. `flow evidence manifest <create|verify> ... [--json]`（挂载在 `runEvidence`）
4. `flow contract <compile|check> ... [--json]`（+ `flow help contract`）
5. `flow receipt <skeleton|check> ... [--json]`（+ `flow help receipt`）

## Work items

### C1. 五项新入口统一注册到 `src/cli.ts` 且不触碰既有命令实现

按 `CLI-CONTRACT.md` §2 静态导入 5 个冻结导出符号并接入 `main()`、`runTaskCommand`、`runEvidence`、`USAGE` 及 `isParseArgsError` 回退；严禁删改既有 `USAGE` 断言依赖文案，严禁修改 Wave 1 模块。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C1-cli-registration.md`

### C2. 真实 `node src/cli.ts` 子进程端到端集成测试覆盖全部 5 项与跨命令闭环链

新增 `tests/cli-automation-wiring.test.ts`（>=20 test），实跑真实子进程验证 help 发现、闭环链 A（`contract compile → check → role-view compile → dispatch --prompt-format=role-view`）、闭环链 B（`task preflight` 含冻结脚本 → `receipt skeleton` → 填充提交 → `receipt check` → `delivery check --base`）、`evidence manifest create → verify → 篡改拒绝`、负例 exit 1/2 无 stack 及跨入口一致性（L-001）。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C2-e2e-cli-chains.md`

### C3. 既有 CLI 零回归与静态校验

对既有命令（`task new/validate`、`evidence add/list/verify`、`check-return`、`brief`、`dispatch` 默认 full、`version --json`）做同输入回归对比，通过 `npm run typecheck`、`npm run docs:check` 及既有守卫测试。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C3-compat-and-static.md`

### C4. 先红后绿、整批定向回归与集成树独占全量 `npm run check`（OP-008）

先写集成测试在改 `src/cli.ts` 前记录首红（exit 1）→ 接线后转绿（exit 0）；跑整批 11 文件定向回归与 OP-008 独占全量 `npm run check`（exit 0 + 进程采样）；如提交后做外置最终树验证，写至 `.scratch/next-phase-20261223/batch-postcommit/` 且不在提交内回执预称通过。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C4-tests-and-full-check.md`

### C5. 窄写集、狗食自检、十节回执与集成候选提交

相对 `${PF_W2_SETUP_OID:?}` 仅允许 4 类路径；用刚接线的 `node src/cli.ts delivery check` 与原 `task validate`/`check-return` 双向自检本包交付；交 `READY_FOR_REVIEW` 本地提交 `D_BATCH`，供 Wave 3 整批统一审计。

- Evidence: `docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `src/cli.ts` 正确注册全部 5 项新命令与 help/usage，不破坏既有 USAGE 断言，不改 `src/core/**` 或 `src/commands/**` | docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C1-cli-registration.md |
| C2 | `tests/cli-automation-wiring.test.ts` >=20 真实子进程测试覆盖 5 项、两条跨命令闭环链、负例 exit 1/2 无 stack 与 `L-001` 一致性 | docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C2-e2e-cli-chains.md |
| C3 | 既有命令输出/stderr/退出码零退化（`OP-002`），`typecheck`/`docs:check` 与既有守卫测试全绿 | docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C3-compat-and-static.md |
| C4 | 真实先红后绿，11 文件定向回归与 OP-008 独占 `npm run check` 真实 exit 0（含进程采样） | docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C4-tests-and-full-check.md |
| C5 | 写集严格限于 4 类路径，狗食 `flow delivery check` 与原机械自检全绿，十节回执仅标 `READY_FOR_REVIEW`，本地提交不碰 main/gate/push | docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅写 `src/cli.ts`、`tests/cli-automation-wiring.test.ts`、本包证据与回执；绝不修改 Wave 1 的任何 `src/core/**` 或 `src/commands/**`。
- Transactions and side effects: 仅在集成特性分支工作树施工，临时集成测试仓库均建于系统 tmpdir。
- Idempotency and concurrency: 独占运行全量 `npm run check`（OP-008），提交后若外置跑最终树全量则写至被忽略路径 `.scratch/next-phase-20261223/batch-postcommit/`，避免自指循环。
- Rejection paths: 缺 lead 绑定 `PF_W2_SETUP_OID` 或任一 Wave 1 模块缺失/签名不符，立即停报 BLOCKED/lead，绝不私自修改 Wave 1 代码。
- Red lines: 不改 Wave 1 文件、不破坏旧命令/旧测试守卫、不调真实模型/网络、不自称 `ACCEPTED`、不跑 `gate`/`push`。

## Experience

### Search record

2026-12-23 在项目 cwd 只读执行 `lesson suggest --include-kit`（role=builder，分别查 path=src/commands + tag=兼容、path=src/core + tag=测试、tag=证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（06-通用经验 目录不存在，未检索，不称无匹配）。选入 L-001、OP-002、OP-008；拒绝 OP-003、OP-009、OP-012。

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: Wave 2 接入顶层 `src/cli.ts` 后，必须通过真实子进程验证 `flow delivery`/`contract`/`receipt` 与原单入口及 `src/tools/*.ts` 的输出与退出码完全一致。
- Evidence: project ledger L-001；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: `src/cli.ts` 是全站唯一 CLI 入口，且 `run-evidence-runner.test.ts`、`cli.test.ts`、`json-contract.test.ts` 均对 USAGE 与 stderr 有严格断言，必须逐项回归零退化。
- Evidence: operator ledger OP-002；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=5 --json`

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: Wave 2 是合并完 Wave 1 四包后的集成收口点，必须独占运行全量 `npm run check` 并留存进程采样证据。
- Evidence: operator ledger OP-008；2026-12-23 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=5 --json`

### Rejected

- OP-003: linked worktree hooks 安装路径经验；本任务不操作 git hooks。
- OP-009: 临时锁文件与封存清单顺序；本任务只改 `src/cli.ts` 路由与集成测试。
- OP-012: 预算 reserve/begin 生命周期；本任务不涉及预算。

## Document impact

- Note: 用户入口说明随 5 项新命令同步写入 `src/cli.ts` 的 `USAGE` 与子命令 help 文案；不修改 `README.md`、`docs/DESIGN.md`、`AGENTS.md` 或 `skills`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 allowed_paths 以外任何路径（尤其严禁触碰 `src/core/**`、`src/commands/**`、`src/tools/**` 与既有测试）；发现 Wave 1 接口不匹配立即停报 lead。
- [ ] 严禁删改 `src/cli.ts` 既有 USAGE 断言依赖文案或旧命令分支行为；严禁破坏 `e1-four-entry` / `fixed-layout-custody` / `cli` / `json-contract` 守卫。
- [ ] 严禁调用真实模型、网络或宿主，严禁新增 npm 依赖，严禁把提交前快照冒充 post-commit 最终树绿证。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交；绝不改 `main`、不自称 `ACCEPTED`、不跑 `gate`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Word limit: 3000

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`node src/cli.ts delivery check --task=... --receipt=... --base=${PF_W2_SETUP_OID:?} --json`、`task validate`、`check-return --base=${PF_W2_SETUP_OID:?}`、`git diff --check ${PF_W2_SETUP_OID:?}`。
- Unit/integration: 先红（改 `src/cli.ts` 前跑 `tests/cli-automation-wiring.test.ts` exit 1）→ 后绿（exit 0，>=20 tests）；再跑整批 11 文件定向回归与 OP-008 独占 `npm run check`（exit 0）。
- Negative cases: 5 项新入口的非法参数/坏输入 exit 2 无 stack 且 `--json` 空 stderr；机械/语义失败 exit 1；既有命令与守卫测试零退化。
- Unverified: `npm pack` 打包安装模式下的 `dist/cli.js` 实测（未列为本包强制，若未跑须诚实记入 `## 未验证`）；真实模型/网络/跨平台未验证；整批最终验收待 Wave 3 独立审计 `PF-CLI-AUTO-BATCH-AUD`。

## 派单预算

- Effective minutes: 90
- Extension minutes: 45
- Source: package
- Confidence: high
- Basis: 唯一写者接入 `src/cli.ts` 的 5 处注册/help、编写 >=20 个真实子进程 E2E 集成测试与回归、用新命令狗食自检并独占运行一次全量 `npm run check`；全离线无真实模型。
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
- question: 是否签收 Wave 2 单写者接线包 `PF-CLI-AUTO-WIRING-01`，并在 Wave 1 四包合入集成基线 `S_W2` 后再派工？
- options: A（同批签收，待 Wave 1 四包合并成 `S_W2` 后派工）/ B（调整接线范围或拆法）
- recommendation: A：将 `src/cli.ts` 集中到单写者收口包，彻底消除 Wave 1 四个并行包的合并冲突并验证完整端到端闭环。
- consequence: 本包不得提前于 Wave 1 开工，交付后仍须经 Wave 3 整批统一审计 `PF-CLI-AUTO-BATCH-AUD` 与 lead 裁决后才可合入 `main`。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不读取外部导出原件、不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要，已通过 E1-A 准入一致性核验；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（`src/cli.ts` 统一注册与 help）

- 判据：C1
- 执行角色：builder（唯一 `src/cli.ts` 写者）
- 工具：文件编辑、`npm run typecheck`、`node src/cli.ts help`
- 工作目录：lead 绑定的集成工作树 `${PF_W2_WORKTREE:?}`
- 输入：`CLI-CONTRACT.md` §2 与已合入 `S_W2` 的 5 个 Wave 1 命令模块
- 精确命令或发现方法：核对 `git rev-parse HEAD` 等于 `${PF_W2_SETUP_OID:?}` 且 5 个模块存在后编辑 `src/cli.ts`，运行 `npm run typecheck && node src/cli.ts help` 与各子 help 命令
- 预期退出码：全部 exit 0
- 关键输出：`typecheck` 无错；5 个新入口均出现在 help 中且既有 USAGE 断言未被破坏
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C1-cli-registration.md`
- 失败时如何记/停：发现 Wave 1 导出缺失或类型不匹配立即停报 lead，绝不改 Wave 1 文件

### C2 执行路线（真实子进程 E2E 与两条跨命令闭环链）

- 判据：C2
- 执行角色：builder
- 工具：`node --test`、`spawnSync` 子进程、临时 git 仓库
- 工作目录：`${PF_W2_WORKTREE:?}`
- 输入：`src/cli.ts` 与全部 5 个新命令
- 精确命令或发现方法：编写 `tests/cli-automation-wiring.test.ts` 覆盖两条完整跨命令闭环链、manifest 闭环、全部负例与 `L-001` 一致性，运行 `node --test tests/cli-automation-wiring.test.ts`
- 预期退出码：测试 exit 0（>=20 tests）
- 关键输出：全绿、0 fail、各子进程 exit 0/1/2 与 JSON 契约断言全部通过
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C2-e2e-cli-chains.md`
- 失败时如何记/停：若跨命令联调暴露 Wave 1 语义缺陷，保存复现证据停报 lead 安排返修，不越权改 Wave 1

### C3 执行路线（既有 CLI 零回归与静态校验）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、`npm`
- 工作目录：`${PF_W2_WORKTREE:?}`
- 输入：既有 CLI 与守卫测试套件
- 精确命令或发现方法：运行 `node --test tests/cli.test.ts tests/json-contract.test.ts tests/e1-four-entry.test.ts tests/run-evidence-runner.test.ts tests/run-budget-evidence-runner.test.ts && npm run typecheck && npm run docs:check`
- 预期退出码：全部 exit 0
- 关键输出：全部旧测试与守卫测试 0 fail
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C3-compat-and-static.md`
- 失败时如何记/停：任何旧测试失败立即定位并修复 `src/cli.ts` 改动

### C4 执行路线（先红后绿、整批定向回归与独占全量 check）

- 判据：C4
- 执行角色：builder
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_W2_WORKTREE:?}`
- 输入：全部 6 个新测试文件与 5 个既有回归测试
- 精确命令或发现方法：修改 `src/cli.ts` 前先跑 `node --test tests/cli-automation-wiring.test.ts` 留首红日志（exit 1）；改后同命令转绿（exit 0）；跑 11 文件定向回归；按 OP-008 先 `ps` 确认 0 并发后独占跑完整 `npm run check`（若提交 D_BATCH 后补跑最终树验证，写至 `.scratch/next-phase-20261223/batch-postcommit/`）
- 预期退出码：首红 exit 1；其余全部 exit 0
- 关键输出：全量测试总数/通过数/0 fail/duration 与进程采样日志
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C4-tests-and-full-check.md`
- 失败时如何记/停：并发干扰须重跑独占；任何真实失败原样保留不得隐瞒

### C5 执行路线（写集核对、狗食自检与候选交付提交 D_BATCH）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_W2_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_W2_SETUP_OID:?}` 与本任务十节回执
- 精确命令或发现方法：`git diff --check ${PF_W2_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_W2_SETUP_OID:?}`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CLI-AUTO-WIRING-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-WIRING-01.md --base=${PF_W2_SETUP_OID:?} --json`、`task validate`、`check-return --base=${PF_W2_SETUP_OID:?}`；通过后在集成特性分支本地 commit 生成 `D_BATCH`
- 预期退出码：全部 exit 0
- 关键输出：仅 4 类 allowed_paths，`delivery check` 4/4 passed，回执 `READY_FOR_REVIEW` 与 `D_BATCH` OID
- 证据路径：`docs/engineering/evidence/PF-CLI-AUTO-WIRING-01/C5-scope-and-delivery.md`
- 失败时如何记/停：出现越界路径或机械自检报错立即修正

### 冻结长输入记录

无（共享合同为仓库规划文件 `docs/engineering/plans/next-phase-20261223/CLI-CONTRACT.md`，在 setup S 中冻结；无额外外部长脚本）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-AUTO-WIRING-01.md
- Hand off: commit locally on the integration feature branch (`requireCommit=true`), producing candidate `D_BATCH`; do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require a passing `check-return` (and dogfood `flow delivery check`) against the lead-frozen Wave 2 baseline `${PF_W2_SETUP_OID:?}`
- Report back: `D_BATCH` OID, changed files, commands and exit codes, optional post-commit `.scratch` manifest/sha256, unverified items, deviations
