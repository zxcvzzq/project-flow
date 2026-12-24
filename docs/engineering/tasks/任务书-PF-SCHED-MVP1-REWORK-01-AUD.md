---
title: Task Brief - PF-SCHED-MVP1-REWORK-01-AUD
doc_type: task_brief
status: prepared
owner: auditor-sched-mvp1-rework-01
last_verified: 2026-12-24
verified_against: c344f111d55f54c3d3c664df89985491c04d46dc
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-SCHED-MVP1-REWORK-01-AUD/v1
  content_sha256: e106c516cadbd634f33091ec2e2fd0ac781c7a27f6909562c24939a237d45732
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-SCHED-MVP1-REWORK-01-AUD · 离线调度器 reworkRound 递增返修独立只读审计

## Task facts

- Task ID: `PF-SCHED-MVP1-REWORK-01-AUD`（待 lead 审签迁入；与返修实现同批起草审签）
- Role: `auditor`（独立只读，独立于原调度器 4 个 builder、返修 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Drafting observation baseline on `main`: `c344f111d55f54c3d3c664df89985491c04d46dc`（`tree` = `1fc65b5fa9fe476c3daafbc04312dc0d6321843f`，已记录 `审查-PF-SCHED-MVP1-AUD-2026-12-24.md`）
- Upstream candidate reference `D_SCHED`: `9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df`（`tree` = `cb450992542801842c0bc2ec3d496ed5169d5a55`，`S_REWORK` 从此派生）
- **派审前必须由 lead 显式绑定（起草时留占位，严禁编造 SHA）**：
  - 返修交付提交 OID：`${PF_REWORK_D_OID:?}`（`D_REWORK` 完整 40 位 SHA）
  - 返修交付树 OID：`${PF_REWORK_D_TREE:?}`（`D_REWORK^{tree}` 完整 40 位 SHA）
  - 返修冻结基线 OID：`${PF_REWORK_S_OID:?}`（`S_REWORK` 完整 40 位 SHA）
  - 干净只读被审工作树绝对路径：`${PF_REWORK_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_REWORK_AUD_SETUP_OID:?}`

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净 `D_REWORK` 树上复跑真实命令与独立探针取一手证据，不抄 builder 自述、不改源码/测试/合同/旧证据、不跑 `gate`/`commit`/`merge`/`push`，严格出具三选一结论交 lead 裁决）。

## Objective

对 `PF-SCHED-MVP1-REWORK-01`（关闭首轮调度器审计唯一阻断 F-01：`reworkRound` 真实事件流从未递增导致 `maxReworkRounds = 2` 硬闸与 `rework_cap_reached` 不可达）的返修交付提交 `D_REWORK` 执行独立只读审计：验证 `D_SCHED → S_REWORK → D_REWORK` 完整血缘与受保护文件零改动；逐行审查 `src/core/scheduler.ts` 仅在 `case 'escalation_resolved'` 且 `resolution.code === 'supply_rework_package'` 且 `reworkBatchId` trim 后非空时递增一次且保持纯函数零 IO；在系统临时目录以 `S_REWORK` 源码 + `D_REWORK` 新测试独立复现先红（exit 1）→ `D_REWORK` 后绿（exit 0）；独立编写只读 F-01 探针在 reducer 与真实 CLI 双轨实跑全边界；复跑全套 15 份调度器/守卫测试、`typecheck`、`docs:check` 与干净 `D_REWORK` 树 OP-008 独占完整 `npm run check` 真实 **exit 0**；核对写集与双侧机械自检并出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01-AUD.md`
- `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/**`

## Forbidden paths

- 全部源码、测试、插件、技能与配置：`src/**`、`tests/**`、`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`。
- 全部历史与被审文档：`docs/engineering/{plans,review,ledger,experience,audit}/**`、既有 `PF-SCHED-*` 任务包·书·回执·证据、本返修 builder 任务包·书·回执·证据、本审计任务包·书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何源码、测试、合同文档或 builder 证据/回执。
- 不执行真实外部模型 API、真实网络配额、真实 DSH 桌面宿主 `subagent` 联调或 OS 级沙箱验证（必须明示于 limitation）。
- 不执行 `git commit`、`merge`、`gate` 或 `push`，不代替 lead 做最终采纳裁决。

## Work items

### C1. 五项派审绑定、血缘链与受保护文件零改动核验

独立核验 lead 绑定的 `D_REWORK` / `D_REWORK^{tree}` / `S_REWORK` / worktree 成立、clean、`D_SCHED (9b7e38b) → S_REWORK → D_REWORK` 祖先链完整且未提前合入 `main`；核查 `scheduler-router.ts`、`scheduler-store.ts`、`scheduler-bridge.ts`、`scheduler-exec.ts`、`commands/scheduler.ts`、`src/cli.ts`、`tests/scheduler-store.test.ts`、`tests/scheduler-bridge.test.ts`、`SCHED-CONTRACT.md`、`package.json` 全部零 diff；缺绑定立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C1-binding-and-boundary.md`

### C2. 源码逐行 diff 审查、纯函数守卫与独立先红后绿复现

逐行审读 `git diff S_REWORK D_REWORK -- src/core/scheduler.ts tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts`，确认精准递增、纯函数零 IO、无断言弱化且不再人工改写 `state.tasks[id].reworkRound`；在系统临时目录用 `git archive S_REWORK` + 拷入 `D_REWORK` 两份测试文件独立跑出真实 **exit 1**（先红），再于干净 `D_REWORK` 树跑出真实 **exit 0**（后绿）；核查 `D_REWORK` 树内 builder 先红后绿原始日志持久落仓。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C2-diff-and-red-green-audit.md`

### C3. 独立只读 F-01 探针双轨全边界复跑（reducer + 真实 CLI）

在系统临时目录独立编写只读探针针对干净 `D_REWORK` 树实测：reducer 事件流与真实 CLI 多轮链路均完整验证 0→1→2→第 3 次 `CHANGES_REQUESTED` 触发 `rework_cap_reached` + `escalated_lead`、6 种非 supply 码及缺/空白 `reworkBatchId` 不增、同事件重放与 CLI 同参重提交幂等不二次递增、`maxReworkRounds = 0`（`--max-rework=0`）首拒。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C3-event-flow-and-cap-probe.md`

### C4. 调度器全套、15 份守卫回归、`typecheck` 与 `docs:check`

在干净 `D_REWORK` 树上独立复跑全部 15 份调度器与既有核心守卫测试、`npm run typecheck`、`npm run docs:check` 全 exit 0，确认首轮审计已通过的 C1/C2/C4/C5/C6/C7 零回退。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C4-directed-and-guard-regression.md`

### C5. 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check` 真实 exit 0

在干净 `D_REWORK` 工作树上按 OP-008 执行 pre / mid / post `ps` 采样确认零外部并发后，独占运行完整 `/usr/bin/time -p npm run check`，必须取得真实 **exit 0**（零失败、零取消、零跳过），跑后复核仍 clean。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C5-exclusive-full-check.md`

### C6. 极窄写集、双侧机械自检与严格三选一结论

独立核对 `git diff --name-status --no-renames S_REWORK D_REWORK` 与 `git diff --check S_REWORK D_REWORK` 仅含 builder 5 类允许路径且无新依赖/二进制/符号链接；复跑 builder 四项机械自检与本审计自身对 `${PF_REWORK_AUD_SETUP_OID:?}` 的机械自检；出具严格三选一结论并完整列明 limitation。

- Evidence: `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C6-scope-receipts-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 5 项绑定与 `D_SCHED → S_REWORK → D_REWORK` 血缘成立且 clean；受保护源码/测试/合同/package.json 零 diff | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C1-binding-and-boundary.md |
| C2 | `src/core/scheduler.ts` 仅精准修 `escalation_resolved` 递增且纯函数零 IO、无人工篡改状态/断言弱化；独立复现 `S_REWORK + 新测试` exit 1（先红）与 `D_REWORK` exit 0（后绿），builder 原件落仓 | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C2-diff-and-red-green-audit.md |
| C3 | 独立只读探针在 reducer 与真实 CLI 双轨实跑 0→1→2→第 3 次 `rework_cap_reached`、非 supply/缺/空白 `reworkBatchId` 不增、重放幂等、`maxReworkRounds=0` 首拒全成立 | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C3-event-flow-and-cap-probe.md |
| C4 | 全部 15 份调度器与既有守卫回归 + `npm run typecheck` + `npm run docs:check` 全 exit 0 | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C4-directed-and-guard-regression.md |
| C5 | 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check`（pre/mid/post 采样）真实 exit 0 且跑后 clean | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C5-exclusive-full-check.md |
| C6 | 写集严格仅 5 类允许路径，双侧机械自检全 exit 0，严格三选一结论与离线/mock/非 OS 沙箱限制明确 | docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C6-scope-receipts-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C6 全 `met`、无 P0/P1、独立复现先红后绿、独立 reducer + CLI 探针全边界成立、15 份守卫回归通过、干净 `D_REWORK` 树独立独占全量 `npm run check` 真实 exit 0 且写集纯净。**必须明示的限制**：全部验证在离线本地仓库 + mock bridge 环境下完成，未覆盖真实外部模型 API、真实网络配额/认证故障、真实 DSH 桌面宿主 `subagent` 联调与 OS 级进程沙箱；多审计目标 `targetCommit` 沿用首轮 lead 已采纳的 MVP-1 limitation；本审计不替代 lead 采纳合并、`gate` 或 `push`。
- **`CHANGES_REQUESTED`**（必须退修条件）：`reworkRound` 仍在错误解决码/缺或空白 `reworkBatchId` 下递增、或重放重复递增、或真实事件流/CLI 仍无法触达 `rework_cap_reached`、`maxReworkRounds=0` 边界失效、仍靠人工改 state 伪造测试、弱化既有断言、改动受保护文件、新回归在 `S_REWORK` 上不红、先红后绿原件未落仓、写集越界或全量 check 非 0。
- **`BLOCKED`**（必须阻塞条件）：缺 lead 绑定 5 项变量、血缘断裂、工作树非 clean、`D_REWORK` 已被提前合入 `main` 或环境不可测。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 独立只读审计角色；仅写本审计回执与 `docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/**`，绝不碰源码/测试/合同/旧证据。
- Transactions and side effects: 独立复现先红导出目录与探针脚本仅建于系统 tmpdir，绝不污染 `D_REWORK` 或主仓。
- Idempotency and concurrency: C5 严格按 OP-008 做 pre/mid/post `ps` 采样确认零外部并发后再独占跑全量 check。
- Rejection paths: 缺 lead 绑定或对象/工作树异常立即报 `BLOCKED`，不私自替代提交。
- Red lines: 不抄 builder 自述代替实跑、不帮修代码、不放水退修条件、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + docs/engineering/tasks + 证据；builder + src/core/scheduler.ts + 测试；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、L-001；拒绝 OP-003、OP-006、OP-009、OP-012。

### OP-008 (hit: operator; path ts; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 独立独占全量 `npm run check` 必须完整留存 pre/mid/post `ps` 采样与真实 exit 0 原件。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core/scheduler.ts --tag=测试 --limit=6 --json`

### L-001 (hit: project; tag 测试)

- Rule: 跨入口复用判定时，先加“同一份无记录输入分别跑两个入口”的一致性测试，再考虑抽共享纯函数；只复制条件分支必须可见、可测、可回收。
- Why: C3 独立探针须同时跑纯 reducer 事件流与真实 CLI 多轮入口，交叉证实两入口对 `reworkRound` 递增、幂等与上限阻断完全一致。
- Evidence: project ledger L-001；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core/scheduler.ts --tag=测试 --limit=6 --json`

### Rejected

- OP-003: linked worktree git hooks 路径经验；本审计只读不操作 hooks。
- OP-006: `doc_impact` 字段设计经验；本审计仅复核不新增字段。
- OP-009: 封存临时锁删除顺序经验；本审计严格只读不执行封存写入。
- OP-012: 预算 reserve/begin 生命周期经验；本返修未改预算闸与 bridge 层。

## Document impact

- Note: 独立只读返修审计任务，仅输出本审计回执与审计证据目录，不修改源码、测试、合同或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何源码、测试、合同文档、旧任务或 builder 证据/回执。
- [ ] 严禁在缺 lead 绑定 5 项变量时猜测或借用 `main` 替代。
- [ ] 严禁跳过独立 `S_REWORK + D_REWORK 新测试` 先红复现，严禁抄 builder 断言而不独立运行 F-01 双轨探针。
- [ ] 严禁在存在并发测试进程时采信全量 `npm run check`。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁自代 lead 裁决。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: 绑定与血缘 git 校验、受保护文件零 diff、逐行审读 `src/core/scheduler.ts` / `tests/scheduler-core.test.ts` / `tests/scheduler-e2e.test.ts`、`npm run typecheck`、`npm run docs:check`、双侧机械自检。
- Unit/integration: tmpdir `git archive S_REWORK` + `D_REWORK` 新测试独立先红（exit 1）→ `D_REWORK` 后绿（exit 0）；独立只读探针跑 reducer + 真实 CLI 多轮边界；15 份调度器与核心守卫测试；干净 `D_REWORK` 树 OP-008 独占全量 `npm run check` 真实 exit 0。
- Negative cases: 6 种非 supply 解决码及省略/空白 `reworkBatchId` 绝不递增；同 `eventId` 重放与 CLI 同参重提交严格幂等；`maxReworkRounds=0` 首拒。
- Unverified: 真实外部模型 API、真实网络配额、真实 DSH 宿主 `subagent` 联调、OS 级沙箱、未执行 gate/merge/push（全部如实列入 limitation）。

## 派单预算

- Effective minutes: 50
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: F-01 单点 diff 审查、独立先红后绿复现、reducer + CLI 双轨探针、15 份守卫回归、干净树独占全量 `npm run check` 与双侧机械自检。
- Primary: role/profile default
- Fallback identities: none
- Agent / model / effort: unknown / unknown / null
- Calls / tokens: unknown / unknown
- requireCommit: false
- checkReturn: true
- delivery.base: HEAD

## 需要决定

- needs: lead
- blocking: true
- question: 是否将 `PF-SCHED-MVP1-REWORK-01-AUD` 与返修实现同批审签入 `S_REWORK`，待 builder 交付 `D_REWORK` 后绑定全部 5 项对象派发独立只读审计？
- options: A（同批审签入 `S_REWORK`；待 builder 交付 `D_REWORK` 后绑定全部 5 项变量派发独立只读审计）/ B（调整 C1–C6 审计判据后再签收）
- recommendation: A：同批签收可前置锁定独立先红后绿复现、reducer + CLI 双轨 F-01 探针、零越权改动与干净树 OP-008 独占全量 exit 0 门槛。
- consequence: 审签仅确立返修审计标准，不代表已派审或通过；最终结论须待独立审计席实跑 `D_REWORK` 后出具。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（五项绑定、血缘与受保护文件零改动）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_REWORK_D_OID:?}`、`${PF_REWORK_D_TREE:?}`、`${PF_REWORK_S_OID:?}`、`${PF_REWORK_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_REWORK_WORKTREE:?}" merge-base --is-ancestor 9b7e38ba45578124ebeb9ab78c8fc3c6b24c77df "${PF_REWORK_S_OID:?}"`、`git -C "${PF_REWORK_WORKTREE:?}" merge-base --is-ancestor "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`、`git -C "${PF_REWORK_WORKTREE:?}" status --porcelain`、`git merge-base --is-ancestor "${PF_REWORK_D_OID:?}" main`（须返回 1）；`git -C "${PF_REWORK_WORKTREE:?}" diff "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}" -- src/core/scheduler-router.ts src/core/scheduler-store.ts src/core/scheduler-bridge.ts src/commands/scheduler-exec.ts src/commands/scheduler.ts src/cli.ts tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts docs/engineering/plans/next-phase-20261224/SCHED-CONTRACT.md package.json`（须为空）
- 预期退出码：绑定与祖先链 exit 0；未合入 `main` exit 1；受保护文件 diff 为空
- 关键输出：全部 OID、血缘、clean 与零改动证明
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C1-binding-and-boundary.md`
- 失败时如何记/停：缺绑定或异常立即停报 `BLOCKED`；受保护文件有改动记 P1 退修

### C2 执行路线（逐行 diff 审查与独立先红后绿复现）

- 判据：C2
- 执行角色：auditor（只读；先红导出仅放系统 tmpdir）
- 工具：`git`、`git archive`、`node --test`
- 工作目录：tmpdir（先红）与 `${PF_REWORK_WORKTREE:?}`（diff 与后绿）
- 输入：`${PF_REWORK_S_OID:?}`、`${PF_REWORK_D_OID:?}`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" diff "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}" -- src/core/scheduler.ts tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts`；在 tmpdir 用 `git archive "${PF_REWORK_S_OID:?}"` 导出旧基线后仅拷入 `D_REWORK` 的 `tests/scheduler-core.test.ts` 与 `tests/scheduler-e2e.test.ts` 运行 `node --test tests/scheduler-core.test.ts tests/scheduler-e2e.test.ts`（须真实 exit 1）；随后在 `${PF_REWORK_WORKTREE:?}` 运行同命令（须真实 exit 0）；核查 `git ls-tree -r --name-only "${PF_REWORK_D_OID:?}" -- docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01`
- 预期退出码：先红 exit 1；后绿 exit 0
- 关键输出：diff 审查结论、独立先红失败详情、后绿通过数与 builder 原件落仓清单
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C2-diff-and-red-green-audit.md`
- 失败时如何记/停：先红不成立、残留人工篡改 state、引入 IO 或原件未落仓即记 P1 退修

### C3 执行路线（独立只读 F-01 探针双轨全边界复跑）

- 判据：C3
- 执行角色：auditor（只读；临时探针与临时状态目录仅建系统 tmpdir）
- 工具：`node`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 树中的 `src/core/scheduler.ts`、`src/core/scheduler-router.ts`、`src/cli.ts`
- 精确命令或发现方法：在 tmpdir 编写并运行独立只读探针脚本（保存探针脚本与完整输出至审计证据目录），同时驱动纯 reducer 事件流与真实 CLI（`flow sched init`/`enqueue`/`tick`/`escalate`/`status`）实测 0→1→2→第 3 次 `CHANGES_REQUESTED` 命中 `rework_cap_reached` + `escalated_lead`、6 种非 supply 码及省略/空白 `reworkBatchId` 不增、重放与重提交幂等、`maxReworkRounds=0` 首拒
- 预期退出码：探针脚本 exit 0
- 关键输出：逐项边界断言实测结果（零人工篡改 `reworkRound`）
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C3-event-flow-and-cap-probe.md`
- 失败时如何记/停：任一边界不符即记 P1 退修

### C4 执行路线（15 份调度器与守卫回归、`typecheck` 与 `docs:check`）

- 判据：C4
- 执行角色：auditor（只读）
- 工具：`node --test`、`npm`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 树
- 精确命令或发现方法：`node --test tests/scheduler-core.test.ts tests/scheduler-store.test.ts tests/scheduler-bridge.test.ts tests/scheduler-e2e.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/dual-seat.test.ts tests/cli-loop.test.ts tests/planner-intake.test.ts tests/managed-job-cli.test.ts tests/managed-job-budget.test.ts tests/e1-four-entry.test.ts tests/fixed-layout-custody.test.ts tests/progress.test.ts`、`npm run typecheck`、`npm run docs:check`
- 预期退出码：全部 exit 0
- 关键输出：全部 15 份测试通过数、0 fail、`typecheck` 与 `docs:check` exit 0
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C4-directed-and-guard-regression.md`
- 失败时如何记/停：任一失败即记 P1 退修

### C5 执行路线（干净 `D_REWORK` 树 OP-008 独占完整 `npm run check`）

- 判据：C5
- 执行角色：auditor（只读）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（零外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（周期 mid 采样）→ post `ps` 采样 → `git status --porcelain` 复核 clean
- 预期退出码：真实 **exit 0**
- 关键输出：测试总数、通过数、零失败/零取消/零跳过、耗时、采样日志与跑后 clean
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C5-exclusive-full-check.md`
- 失败时如何记/停：非 0 即退修

### C6 执行路线（极窄写集、双侧机械自检与三选一结论）

- 判据：C6
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 `D_REWORK` 用 `${PF_REWORK_WORKTREE:?}`）
- 输入：`${PF_REWORK_S_OID:?}`、`${PF_REWORK_D_OID:?}`、`${PF_REWORK_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`、`git -C "${PF_REWORK_WORKTREE:?}" diff --check "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`；复跑 builder 四项机械自检；在主仓对本审计回执运行 `task validate`、`receipt check`、`check-return --base="${PF_REWORK_AUD_SETUP_OID:?}"`
- 预期退出码：全部 exit 0
- 关键输出：仅 5 类允许路径、双侧机械自检 0 error、三选一结论与离线/mock/非 OS 沙箱限制明确
- 证据路径：`docs/engineering/evidence/PF-SCHED-MVP1-REWORK-01-AUD/C6-scope-receipts-verdict.md`
- 失败时如何记/停：写集越界或机械自检报错即退修

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-SCHED-MVP1-REWORK-01-AUD.md
- Hand off: read-only audit (`requireCommit=false`); do not modify source/tests/contract/old evidence, do not run gate, commit, merge or push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_REWORK_AUD_SETUP_OID:?}`
- Report back: verdict, per-criterion table (C1–C6), Findings (P0/P1/P2), exact commands and exit codes, limitations (explicitly including offline/mock/real-model/network/DSH-host/OS-sandbox limits) and unverified items
