---
title: Task Brief - PF-SCHED-CLI-01
doc_type: task_brief
status: prepared
owner: builder-sched-cli-01
last_verified: 2026-12-24
verified_against: a5f12d422b028b76a0eae96b81f78a85c0332093
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-SCHED-CLI-01/v1
  content_sha256: 1aaf626ba42161fbc2d74e346369e886508abb597b4d5027c18ae95fb6be123a
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-SCHED-CLI-01 · 离线调度器 CLI 装配与离线端到端闭环

## Task facts

- Task ID: `PF-SCHED-CLI-01`（Wave 2，本批唯一 `src/cli.ts` 写者；依赖 Wave 1 三包合并至集成基线 `S_W2`）
- Role: `builder`（可写，严格限于 allowed_paths 5 类路径）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Depends on steps: `PF-SCHED-CORE-01`、`PF-SCHED-STORE-01`、`PF-SCHED-BRIDGE-01`
- Drafting observation baseline H: `main` = `a5f12d422b028b76a0eae96b81f78a85c0332093`（`tree` = `fcb4a511a273a3b8cccd6a75fb3adfcb55b3b273`）
- **实际施工基线 `${PF_SETUP_OID:?}`（Wave 1 合入后的集成基线 `S_W2` 完整 40 位 OID）与独立干净工作树 `${PF_WORKTREE:?}` 由 lead 派工时绑定；本任务书不编造 SHA**。
- Contract authority: `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`（§1、§3–§7）

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格按冻结合同在 allowed_paths 内先红后绿实现、落仓全部原始日志与十节 `READY_FOR_REVIEW` 回执；不自称 `ACCEPTED`、不碰 `main`/gate/push）。

## Objective

在 Wave 1 三包（`PF-SCHED-CORE-01`、`PF-SCHED-STORE-01`、`PF-SCHED-BRIDGE-01`）合入 `S_W2` 后，按 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md`（§6、§7）编写 `src/commands/scheduler.ts`（装配 `init`/`enqueue`/`tick`/`feedback`/`status`/`escalate`/`recover`/`cancel` 八个子命令）并最小接线 `src/cli.ts`（唯一写者）；编写 >=18 个真实 `node src/cli.ts sched ...` 子进程离线端到端闭环测试（`tests/scheduler-e2e.test.ts`），验证并行派单、全部 12 类反馈路由、崩溃恢复、OP-008 锁争用、三层桥接模式与只读零漂移，确保全套既有 CLI 守卫回归与 OP-008 独占 `npm run check` exit 0。

## Allowed paths

- `src/commands/scheduler.ts`（新增：`SCHED_USAGE`、`runSched` 及 8 个子命令编排）
- `src/cli.ts`（唯一允许修改的既有源码文件：仅最小注册 `sched` 命令、`help sched`、`USAGE` 与错参回退）
- `tests/scheduler-e2e.test.ts`（新增：>=18 个真实子进程离线端到端闭环测试）
- `docs/engineering/evidence/PF-SCHED-CLI-01/**`（本任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-SCHED-CLI-01.md`（本任务十节回执）

## Forbidden paths

- 全部核心层与 Wave 1 源码/测试：`src/core/**`、`src/tools/**`、`src/commands/scheduler-exec.ts`、`tests/scheduler-core.test.ts`、`tests/scheduler-store.test.ts`、`tests/scheduler-bridge.test.ts`。
- 既有命令与既有测试：`src/commands/{run,dispatch,task,task-preflight,delivery-check,dual-seat,run-budget,managed-job,progress,cli-loop,planner-intake,brief,check-return}.ts`、`tests/{cli,json-contract,cli-automation-wiring,dual-seat,cli-loop,planner-intake,managed-job-cli,managed-job-budget,e1-four-entry,fixed-layout-custody,progress}.test.ts`。
- 其他受保护目录与文件：`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`docs/engineering/{plans,review,ledger,experience,audit}/**`、全部 5 对任务包/书与兄弟回执/证据、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改 Wave 1 新增的 5 个模块源码或其 3 份单测（遇 Wave 1 缺陷立即停报 lead，绝不越界改 `src/core/**` 或 `scheduler-exec.ts`）。
- 不改动既有非 `sched` 命令帮助文本、参数或输出格式，不新增 MCP 工具或 DSH Web 面板（留作 MVP-2）。
- 不加定时器、不调用真实模型/网络、不新增依赖、不自动合入 `main`/跑 `gate`/`push`。

## Frozen technical interfaces & stopping points

1. **`src/commands/scheduler.ts` 必导符号（`SCHED-CONTRACT.md` §6.1）**：
   - `export const SCHED_USAGE: string`
   - `export function runSched(argv: string[]): number`（或 `Promise<number>`）
2. **8 个子命令语法、退出码与 JSON 契约（`SCHED-CONTRACT.md` §6.2–§6.3）**：
   - `init`、`enqueue`、`tick`、`feedback`、`status`、`escalate`、`recover`、`cancel`；
   - 参数/文件/坏日志/CAS 冲突/事件冲突 → **exit 2** 无堆栈；运行期门禁拒绝/写集冲突/非只读审计/预算拒绝/OP-008 锁争用/bridge 阻塞/升级开启 → **exit 1** 且透传稳定 `error.code`；
   - `--json` 模式下 stdout 严格单行 JSON + 单个 `\n`，stderr 严格为空，每条响应包含 `activePolls: 0`；
   - `status` 与 `enqueue`/`tick`/`recover --dry-run` 严格只读（前后 `<state-dir>` 与目标仓文件树 SHA-256 零变化）。
3. **`src/cli.ts` 最小改动点**：
   - 仅增加 `import { SCHED_USAGE, runSched } from './commands/scheduler.ts'`、`USAGE` 与 `Notes:` 中的 `sched` 条目、`help sched` 分支、`case 'sched'` 与 `catch` 中 `command === 'sched'` 的 usage 回退；严禁改动既有其他命令文本。
4. **硬停止点**：若发现 Wave 1 模块签名或语义存在缺陷无法直接接线，立即停报 lead 走返修，严禁越界改动 `src/core/**` 或 `src/commands/scheduler-exec.ts`。

## Work items

### C1. 八个 CLI 子命令装配与 `src/cli.ts` 最小接线

实现 `src/commands/scheduler.ts` 全部 8 个子命令并最小接入 `src/cli.ts`，满足全部退出码、稳定错误码、`--json` 单行纯净输出与 `activePolls: 0`。

- Evidence: `docs/engineering/evidence/PF-SCHED-CLI-01/C1-cli-subcommands-and-wiring.md`

### C2. 端到端离线并行闭环与 12 类反馈路由实测

在 `tests/scheduler-e2e.test.ts` 用真实 `node src/cli.ts sched ...` 子进程跑通 2 路并行 + 共享文件排队 + 独立只读审计 + `awaiting_lead_adoption` 停点，以及全部 12 类反馈路由正反例。

- Evidence: `docs/engineering/evidence/PF-SCHED-CLI-01/C2-e2e-parallel-and-routing.md`

### C3. 崩溃恢复、OP-008 锁争用、三层桥接模式与只读零漂移实测

端到端验证死 PID `recover` + 迟到产出隔离、OP-008 锁争用拒绝、`bridge-command` sync/async/blocked/8787 拦截、`manual-bridge` outbox + `feedback` 幂等（零伪造 `agent-runs.jsonl`）以及 `status` / `--dry-run` 零写入快照。

- Evidence: `docs/engineering/evidence/PF-SCHED-CLI-01/C3-recovery-bridge-and-readonly.md`

### C4. 先红后绿落仓、既有 CLI 守卫回归与 OP-008 独占全量门禁

`tests/scheduler-e2e.test.ts` >=18 test 先红（exit 1）后绿（exit 0）原件落仓；跑通全部既有 CLI/双席/预算/进度守卫回归、`typecheck`、`docs:check` 与 OP-008 独占 `npm run check`（pre/mid/post `ps` 采样）真实 exit 0。

- Evidence: `docs/engineering/evidence/PF-SCHED-CLI-01/C4-regressions-and-full-check.md`

### C5. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_SETUP_OID:?}`（`S_W2`）仅含 5 类允许路径（Wave 1 文件零改动），跑通 `git diff --check` 与 4 项机械自检；交付十节 `READY_FOR_REVIEW` 回执并本地提交 `D_SCHED`。

- Evidence: `docs/engineering/evidence/PF-SCHED-CLI-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 8 个 `flow sched` 子命令与 `src/cli.ts` 最小接线完整落地，退出码 0/1/2、`--json` 单行零 stderr 与 `activePolls: 0` 全部达标 | docs/engineering/evidence/PF-SCHED-CLI-01/C1-cli-subcommands-and-wiring.md |
| C2 | 真实子进程 E2E 跑通并行调度、只读审计 `awaiting_lead_adoption` 硬停与全部 12 类反馈路由正反例 | docs/engineering/evidence/PF-SCHED-CLI-01/C2-e2e-parallel-and-routing.md |
| C3 | 真实子进程 E2E 跑通 `recover`、OP-008 锁争用、三层桥接（零伪造 `agent-runs.jsonl`）与 `status`/`--dry-run` 零写入快照 | docs/engineering/evidence/PF-SCHED-CLI-01/C3-recovery-bridge-and-readonly.md |
| C4 | `tests/scheduler-e2e.test.ts` >=18 test 先红后绿落仓，全套既有 CLI 守卫回归 + `typecheck` + `docs:check` + OP-008 独占 `npm run check` 真实 exit 0 | docs/engineering/evidence/PF-SCHED-CLI-01/C4-regressions-and-full-check.md |
| C5 | 写集严格仅 5 类路径，机械自检与 `delivery check --base=${PF_SETUP_OID:?}` 全 exit 0，十节 `READY_FOR_REVIEW` 回执本地提交不碰 main/gate/push | docs/engineering/evidence/PF-SCHED-CLI-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅新建 `src/commands/scheduler.ts`、`tests/scheduler-e2e.test.ts`、本包证据与回执，并最小修改 `src/cli.ts`；绝不修改 Wave 1 任何文件。
- Transactions and side effects: 所有 E2E 测试仓与 `stateDir` 建于系统临时目录并清理；`status` 与 `--dry-run` 严格只读；绝不触碰主仓 `main`。
- Idempotency and concurrency: `feedback` 同 `eventId` 幂等、异 payload `EVENT_CONFLICT`；全量 `npm run check` 严格 OP-008 独占留采样。
- Rejection paths: 缺 lead 绑定 `${PF_SETUP_OID:?}`（`S_W2`） / `${PF_WORKTREE:?}`、缺任一 Wave 1 文件或遇 Wave 1 合同缺陷立即停报 lead。
- Red lines: 不改 `src/core/**`、不伪造 `agent-runs.jsonl`、不加定时器、不自动 merge/gate/push、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/cli.ts + 兼容；exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-002、OP-010、OP-008；拒绝 L-001、OP-011、OP-012。

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 锁定 8 个子命令在 `--json` 模式下 stdout 单行 JSON 且 stderr 严格为空。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/cli.ts --tag=兼容 --limit=6 --json`

### OP-010 (hit: operator; path cli)

- Rule: 输入与账本预检失败用 `RunInputError`（exit 2、input 错误结构）；reserve 拒绝与 settle 失败/超支折叠进 `RunResult.budget`（ok=false、CLI exit 1、保留 `budget.error.code` 与每 attempt 记录）并停止后续候选，避免把运行期拒绝误报成参数错误或丢失稳定 code。
- Why: 清晰区分 CLI 输入错误（exit 2）与运行期门禁/升级暂停（exit 1）并稳定传递错误码。
- Evidence: operator ledger OP-010；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/cli.ts --tag=兼容 --limit=6 --json`

### OP-008 (hit: operator; path ts)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 最终全量 `npm run check` 必须完整保留 pre/mid/post `ps` 采样日志。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/cli.ts --tag=兼容 --limit=6 --json`

### Rejected

- L-001: 双入口纯函数一致性经验；CLI 层仅做装配，不重写判定规则。
- OP-011: 预算 reserve/settle 顺序经验；已由 Wave 1C 落实。
- OP-012: 预算 begin-after-reserve 经验；已由 Wave 1C 落实。

## Document impact

- Note: 设计合同 `docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` 已随 setup 提交 S 冻结；本任务仅交付 CLI 接线、端到端测试、证据与交付回执，不修改 `README.md` 或 `docs/DESIGN.md`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 Wave 1 新增的 `src/core/scheduler*.ts`、`src/commands/scheduler-exec.ts` 或其 3 份单测。
- [ ] 严禁改动既有非 `sched` 命令帮助、输出或既有测试文件。
- [ ] 严禁引入定时器/后台轮询、严禁在 `--json` 模式下向 stderr 泄漏噪声或打印堆栈。
- [ ] 严禁在测试中调用真实模型/网络或伪造 `agent-runs.jsonl`，严禁自称 `ACCEPTED` 或操作 `main`/gate/push。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_SETUP_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_SETUP_OID:?}`。
- Unit/integration: 先红（exit 1）→ 后绿（`node --test tests/scheduler-e2e.test.ts` >=18 E2E test exit 0）；Wave 1 + 全部既有 CLI 守卫回归全绿；OP-008 独占 `/usr/bin/time -p npm run check` exit 0。
- Negative cases: 错参/缺参/未知子命令 exit 2、未命名 bridge `bridge_blocked`、8787 禁连端口、坏日志 `CORRUPT_JOURNAL`、CAS/事件冲突、预算拒绝停批、`auth_failed` 禁切模型、无 `estimate` 可写 auditor 硬拒。
- Unverified: 真实外部模型 API、真实网络配额、真实 DSH 宿主 `subagent` 联调与 Wave 3 独立只读审计（留待 `PF-SCHED-MVP1-AUD` 与后续 MVP-2）。

## 派单预算

- Effective minutes: 90
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 装配 8 个子命令 + 最小接入 `src/cli.ts` + >=18 个真实子进程离线 E2E 闭环测试 + 守卫回归与独占全量门禁。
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
- question: 是否将 `PF-SCHED-CLI-01` 同批审签入 `S`，待 Wave 1 三包合入 `S_W2` 后绑定 `PF_SETUP_OID=S_W2` 派发本 Wave 2 单写者集成？
- options: A（同批审签入 S；Wave 1 合入 S_W2 后派发 Wave 2）/ B（调整 CLI 子命令或端到端场景范围后再签收）
- recommendation: A：单写者集中改 `src/cli.ts`，零写集冲突，交付后直接进入 Wave 3 统一审计。
- consequence: 未合并 Wave 1 形成 `S_W2` 前不得派发；签收仅授权离线集成与交付 `READY_FOR_REVIEW`。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（8 子命令装配与 `src/cli.ts` 最小接线）

- 判据：C1
- 执行角色：builder（可写）
- 工具：文件编辑、`node src/cli.ts`、`npm run typecheck`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md` §6、`src/cli.ts`
- 精确命令或发现方法：`node src/cli.ts help sched`、`node src/cli.ts help`、`node --test --test-name-pattern="C1|help|usage|args|json" tests/scheduler-e2e.test.ts`、`npm run typecheck`
- 预期退出码：合法命令与测试 exit 0；错参负例 exit 2
- 关键输出：`SCHED_USAGE` 准确、8 子命令注册就位、`--json` 单行零 stderr、`activePolls: 0`
- 证据路径：`docs/engineering/evidence/PF-SCHED-CLI-01/C1-cli-subcommands-and-wiring.md`
- 失败时如何记/停：若发现 Wave 1 符号不匹配立即停报 lead

### C2 执行路线（端到端并行闭环与 12 类反馈路由）

- 判据：C2
- 执行角色：builder（可写）
- 工具：`node --test`（内部调用真实 `node src/cli.ts sched ...` 子进程）
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/scheduler-e2e.test.ts`
- 精确命令或发现方法：`node --test --test-name-pattern="C2|parallel|routing|feedback|adoption|rework|budget|auth|quota" tests/scheduler-e2e.test.ts`
- 预期退出码：exit 0
- 关键输出：并行闭环、`awaiting_lead_adoption` 停点与全部 12 类路由正反例全绿
- 证据路径：`docs/engineering/evidence/PF-SCHED-CLI-01/C2-e2e-parallel-and-routing.md`
- 失败时如何记/停：若发现核心/路由缺陷须改 `src/core/**`，立即停报 lead 不越界改

### C3 执行路线（崩溃恢复、OP-008 锁争用、三层桥接与只读零漂移）

- 判据：C3
- 执行角色：builder（可写）
- 工具：`node --test`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/scheduler-e2e.test.ts`
- 精确命令或发现方法：`node --test --test-name-pattern="C3|recover|lock|bridge|manual|readonly|dry-run" tests/scheduler-e2e.test.ts`
- 预期退出码：exit 0
- 关键输出：`recover` 隔离、OP-008 争用拒绝、三层桥接零伪造 `agent-runs.jsonl`、`status`/`dry-run` 零写入快照全绿
- 证据路径：`docs/engineering/evidence/PF-SCHED-CLI-01/C3-recovery-bridge-and-readonly.md`
- 失败时如何记/停：失败原样留证并修正

### C4 执行路线（先红后绿、守卫全回归与 OP-008 独占全量 check）

- 判据：C4
- 执行角色：builder（可写）
- 工具：`node --test`、`npm`、`ps`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：`tests/scheduler-e2e.test.ts` 与干净工作树
- 精确命令或发现方法：先仅写测试跑 `node --test tests/scheduler-e2e.test.ts` 存首红（exit 1）→ 完成后转绿（exit 0，>=18 test）；跑 `node --test tests/scheduler-e2e.test.ts tests/scheduler-core.test.ts tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/dual-seat.test.ts tests/cli-loop.test.ts tests/planner-intake.test.ts tests/managed-job-cli.test.ts tests/managed-job-budget.test.ts tests/e1-four-entry.test.ts tests/fixed-layout-custody.test.ts tests/progress.test.ts`、`npm run typecheck`、`npm run docs:check`；按 OP-008 做 pre/mid/post `ps` 采样确认零并发后独占运行 `/usr/bin/time -p npm run check`
- 预期退出码：首红 exit 1；转绿、守卫回归、静态检查与独占全量 check 全 exit 0
- 关键输出：首红日志、转绿 >=18 pass、15 份守卫/核心回归全绿、全量 0 fail 与采样汇总
- 证据路径：`docs/engineering/evidence/PF-SCHED-CLI-01/C4-regressions-and-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（极窄写集、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder（可写）
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_SETUP_OID:?}`（`S_W2`）与十节回执
- 精确命令或发现方法：`git diff --check ${PF_SETUP_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_SETUP_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-SCHED-CLI-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-SCHED-CLI-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-SCHED-CLI-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-CLI-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-SCHED-CLI-01.task.json --receipt=docs/engineering/tasks/交付-PF-SCHED-CLI-01.md --base=${PF_SETUP_OID:?} --json`；通过后本地提交 `D_SCHED`
- 预期退出码：全部 exit 0
- 关键输出：仅 5 类允许路径、0 error、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-SCHED-CLI-01/C5-scope-and-delivery.md`
- 失败时如何记/停：越界或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-SCHED-CLI-01.md
- Hand off: commit locally on the Wave 2 delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against lead-frozen Wave 2 integration baseline `${PF_SETUP_OID:?}` (`S_W2`)
- Report back: delivery commit `D_SCHED` OID, changed files, exact commands and exit codes, unverified items (Wave 3 independent audit, real model/network/DSH live host), deviations
