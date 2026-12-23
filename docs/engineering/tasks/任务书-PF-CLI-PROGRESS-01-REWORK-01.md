---
title: Task Brief - PF-CLI-PROGRESS-01-REWORK-01
doc_type: task_brief
status: prepared
owner: builder-cli-progress-rework-01
last_verified: 2026-12-24
verified_against: ed7662ab320976e1f5d630e193e8aac796f2aa69
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-PROGRESS-01-REWORK-01/v1
  content_sha256: 5918a6b142697755386aa6f09481234570aa9d30351530b5f238b43ed687c5fb
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-CLI-PROGRESS-01-REWORK-01 · 最小稳定既有用例 `tests/eval-matrix.test.ts:698` 超时夹具

## Task facts

- Task ID: `PF-CLI-PROGRESS-01-REWORK-01`（暂定，待 lead 审签冻结；成对独立审计任务见同批审计包）
- Role: `builder`（可写，严格限于 3 类允许路径）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline H: `main` = `ed7662ab320976e1f5d630e193e8aac796f2aa69`（`tree` = `e81d9d38df473cfcb8c6fa47569c470cd30a544d`）
- Upstream progress candidate D: `9594fc4d309aee813862b298e656c163a2f81bc0`（原父 `S` = `2d3831d6f4eeb523e41fe1be91fdfbf9d9334698`）
- **实际施工基线 `${PF_REWORK_S_OID:?}`（lead 从原 D 建返修分支提交本对任务形成 `S_REWORK`）与独立干净工作树 `${PF_REWORK_WORKTREE:?}` 由 lead 派工时绑定；本任务书不编造 SHA**。

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：仅在 allowed_paths 内实施最小确定性修复、留存原始日志与十节回执；仅交付 `READY_FOR_REVIEW` 本地分支提交，不合入 `main`、不跑 `gate`、不 `push`）。

## Objective

关闭首轮独立审计（`审查-PF-CLI-PROGRESS-01-AUD-2026-12-24.md`）的唯一阻断 **F-01**（上一批 CLI 自动化审计 F-02 亦记同一夹具）：在干净 D 树 OP-008 独占全量 `npm run check` 中，既有测试 `tests/eval-matrix.test.ts:698`（`executor timeout and nonzero exit are arm-level failures: every arm is attempted and the matrix does not stop`）的 `timeoutMs: 120` 计时夹具在满载下出现竞态，子进程在写入 `marker-<id>.json` 前即被 120ms 超时杀死，使第 704 行 `readMarkers(timeoutRun.markerDir).length` 出现 `7 !== 8`（2695 tests / 2694 pass / 1 fail）。本任务**仅最小、确定性地稳定 `tests/eval-matrix.test.ts` 中这一处超时夹具**，保证 8 个 arm 都实际进入执行并完成 marker 写入后再由真实超时中止；绝不弱化任何断言、不改产品代码 `src/**`、不改 `flow progress` 功能、不做全仓计时重构、不靠盲重跑碰绿。

## Allowed paths

- `tests/eval-matrix.test.ts`（唯一允许修改的测试文件，仅稳定 `:698` 超时夹具及其关联的 `FAKE_EXECUTOR_SOURCE` marker 写入同步）
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/**`（本返修任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01.md`（本返修任务十节回执）

## Forbidden paths

- 全部源码、插件、技能、配置与其它测试：`src/**`、`plugin/**`、`skills/**`、`scripts/**`、`dsh-pf-route-config/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`tests/progress.test.ts`、`tests/eval-harness.test.ts`、`tests/cli.test.ts`、`tests/json-contract.test.ts`、`tests/cli-automation-wiring.test.ts`、`tests/e1-four-entry.test.ts`、`tests/fixed-layout.test.ts`、`tests/fixed-layout-custody.test.ts`、`tests/run-evidence-runner.test.ts`、`tests/run-budget-evidence-runner.test.ts`。
- 全部历史与审计产物：`docs/engineering/{plans,review,ledger,experience,audit}/**`、前序任务/审计任务包·书·回执·证据、本任务包·书、成对审计任务包·书·回执·证据、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改 `src/**` 任何产品代码，不修改 `flow progress` 功能实现或 `tests/progress.test.ts`。
- 不做全仓计时测试重构，不触碰 `tests/eval-matrix.test.ts` 以外的任何测试文件。
- 不删除、注释、放宽或跳过任何现有断言，不以“隔离重跑通过”冒充修复。
- 不调用真实模型/网络/宿主，不新增依赖，不合入 `main`、不跑 `gate` 或 `push`。

## Root cause analysis & optional fix paths (for builder to choose minimal deterministic fix)

经核读 `tests/eval-matrix.test.ts` 第 70–104 行（`FAKE_EXECUTOR_SOURCE`）与第 698–726 行：
- 当前 `:702` 配置 `timeoutMs: 120` 与 `FAKE_SLEEP_MS: '5000'`；
- 而 `FAKE_EXECUTOR_SOURCE` 须在子进程冷启动 Node v24、加载 ESM 模块、读完整个 `process.stdin`、同步写 `stdin-<id>.bin` 并计算 SHA-256 之后，才在 `stdin.on('end')` 回调中非原子调用 `writeFileSync(markerPath, ...)`；
- 在全量 `npm run check` 多文件并发 CPU/IO 压力下，偶发某 1 个 arm 启动+写盘超过 120ms，导致 `runEvalMatrix` 在 marker 落盘前即超时终止子进程，触发 `readMarkers().length` 为 `7 !== 8`（或可能出现半截 JSON）。

**允许的最小确定性修法（仅限 `tests/eval-matrix.test.ts` 内，builder 读代码后二选一或组合）**：
1. **早期原子写 marker + 充裕超时余量（推荐）**：在 `FAKE_EXECUTOR_SOURCE` 中支持显式环境变量（如 `FAKE_EARLY_MARKER: '1'`）或尽早在收到执行启动时通过原子写（写同目录临时文件 + `renameSync`）落盘初始合法 JSON marker（且在 `stdin end` 后仍原子更新完整 `stdinBytes`/`stdinSha256`/`statuses` 字段，确保不破坏文件内其它用例对 marker 字段的断言），同时将 `:702` 的 `timeoutMs` 从极端紧绷的 `120` 放宽至覆盖满载 Node v24 冷启动抖动的合理余量（如 `600`–`1000` ms，配远大于其值的 `FAKE_SLEEP_MS`，如 `10000`），既保证 8 个 arm 稳定落盘 marker 后再真实超时，又控制总耗时在数秒级。
2. **等价的确定性同步点**：例如保持全部原有超时语义，通过仅作用于 `:702` 夹具的轻量同步与充裕余量，使“子进程已启动并落盘 marker → 进入 sleep → 被真实 `timeoutMs` 中止”具备可证明的确定性顺序。

**硬停止点**：
- 若读代码后判断必须改动 `src/**`（如 `src/tools/eval-matrix.ts`）或任何其他文件才能解决，**立即停止并上报 lead**，严禁越权修改 `allowed_paths` 以外的文件。
- 严禁删除或弱化 `:703–:723` 任何一条断言（尤其是 `readMarkers(timeoutRun.markerDir).length === 8`、`globalStop === null`、`arm.status === 'executor_timeout'`、`arm.executor?.timedOut === true`、`EXECUTOR_TIMEOUT`、`armSettledU === 0` 及 `exitRun` 全套断言）。

## Work items

### C1. 基线核对、旧夹具实跑记录与竞态根因确认

核对 `${PF_REWORK_S_OID:?}` 与干净工作树；修改前先实跑旧夹具保留真实输出（复现 `7 !== 8` 留红日志，隔离未复现则如实说明并结合 `C5-full-check.log` 与源码分析写清竞态根因，不造假）。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C1-baseline-and-root-cause.md`

### C2. 最小确定性稳定 `tests/eval-matrix.test.ts:698` 超时夹具（零语义弱化）

仅修改 `tests/eval-matrix.test.ts` 内该计时夹具，保证 8 个 arm 全部先真实启动并原子写盘 marker 后再被真实超时中止；保留全部语义断言、不破坏其它用例、不改 `src/**` 或其它测试。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C2-minimal-fixture-fix.md`

### C3. 重复稳定性证明、定向回归与静态检查（日志全部落仓）

连续跑 `:698` 子用例 >=10 次、完整 `tests/eval-matrix.test.ts` >=3 次全部 exit 0；跑定向 6 文件回归、`npm run typecheck`、`npm run docs:check` 全 exit 0；所有原始日志持久保存到本任务证据目录。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C3-stability-and-regression.md`

### C4. 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

按 OP-008 记录 pre / mid / post `ps` 进程采样确认零外部并发测试后，独占运行完整 `npm run check` 取得真实 exit 0（0 fail/cancelled/skipped/todo），全部日志与采样持久落仓。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C4-exclusive-full-check.md`

### C5. 极窄写集、机械自检、十节回执与 `READY_FOR_REVIEW` 本地交付

核对相对 `${PF_REWORK_S_OID:?}` 仅含 3 类允许路径，`src/**` 与 `tests/progress.test.ts` 零变动；`git diff --check` 与 4 项机械自检全 exit 0；十节回执齐全仅标 `READY_FOR_REVIEW`，在返修分支本地 commit `D_REWORK`，不碰 `main`/gate/push。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 基线 `${PF_REWORK_S_OID:?}` 与干净树核验成立；改前旧夹具实跑记录诚实落仓（复现或如实注明未复现）并写清 120ms 竞态根因 | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C1-baseline-and-root-cause.md |
| C2 | 仅最小确定性修改 `tests/eval-matrix.test.ts` 该超时夹具，零断言弱化、零产品源码修改、不破坏同文件其它用例 | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C2-minimal-fixture-fix.md |
| C3 | 目标用例连续 >=10 次、完整 `eval-matrix.test.ts` >=3 次全 exit 0；定向 6 文件回归 + `typecheck` + `docs:check` 全 exit 0 且原始日志落仓 | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C3-stability-and-regression.md |
| C4 | 干净树 OP-008 独占 `npm run check`（含 pre/mid/post `ps` 采样）真实 exit 0（0 fail），日志落仓 | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C4-exclusive-full-check.md |
| C5 | 写集严格仅 3 类允许路径，`git diff --check` 与 4 项机械自检全 exit 0，十节回执 `READY_FOR_REVIEW`，本地分支提交不碰 main/gate/push | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅改 `tests/eval-matrix.test.ts`、本返修证据目录与本返修回执；绝不碰 `src/**` 或其它测试。
- Transactions and side effects: 夹具文件全在系统临时目录清理；所有证据日志落入本任务证据目录，不遗留临时脏文件在仓库根。
- Idempotency and concurrency: 连续 >=10 次复跑全部稳定；全量 `npm run check` 严格遵循 OP-008 做 pre/mid/post 进程采样确认独占。
- Rejection paths: 缺 lead 绑定 `${PF_REWORK_S_OID:?}` / `${PF_REWORK_WORKTREE:?}` 或发现需改 `src/**` 立即停报 lead。
- Red lines: 不弱化断言、不盲重跑碰绿、不造假红日志、不改产品源码、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/core + 测试；builder + src/commands + 兼容；auditor + 证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-002；拒绝 L-001、OP-003、OP-009、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: 本任务目标即关闭独占全量 `npm run check` 暴露的 F-01，修后仍须严格保留 pre/mid/post 进程采样。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 调整 `FAKE_EXECUTOR_SOURCE` 时不得额外向 stdout/stderr 打印调试内容，避免干扰既有输出捕获断言。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本任务仅稳定单个测试夹具，不涉及新旧入口。
- OP-003: linked worktree git hooks 路径经验；本任务不操作 hooks。
- OP-009: 封存临时锁与清单顺序经验；本任务不涉及封存锁。
- OP-012: 预算 reserve/begin 生命周期经验；本任务不改预算实现。

## Document impact

- Note: 仅最小稳定既有测试文件 `tests/eval-matrix.test.ts` 中的 120ms 超时夹具，不涉及用户可见功能、CLI 契约或文档变更；不修改 README、`docs/DESIGN.md`、`AGENTS.md`、`skills` 或 `plans`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改 allowed_paths 以外任何路径（尤其禁止触碰 `src/**` 与 `tests/progress.test.ts`）。
- [ ] 严禁删除、弱化或跳过 `tests/eval-matrix.test.ts` 中任何现有断言（包括 `readMarkers().length === 8` 与全部 timeout/exit 断言）。
- [ ] 严禁仅靠盲重跑碰绿而不做确定性夹具稳定，严禁伪造未复现的红日志。
- [ ] 严禁在存在并发测试进程时采信全量 `npm run check`，严禁将原始日志仅留在 `/tmp`。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交；不自称 `ACCEPTED`、不改 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3000

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`git diff --check ${PF_REWORK_S_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_REWORK_S_OID:?}`。
- Unit/integration: 改前旧夹具基线实跑 → 改后目标用例连续 >=10 次 + 完整 `tests/eval-matrix.test.ts` >=3 次全 exit 0 → 定向 6 文件回归 → 干净树 OP-008 独占完整 `npm run check`（pre/mid/post 采样）真实 exit 0。
- Negative cases: 确认 `exitRun`（exit 3 失败路径）与其它 `eval-matrix.test.ts` 全部负例（auth 401/quota 429/global cap/seal/verify 失败）持续通过，未受 marker 写入改动副作用影响。
- Unverified: 其它 OS/Node 版本与真实模型/网络/DSH 宿主集成未验证。

## 派单预算

- Effective minutes: 45
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 极窄单文件测试夹具稳定 + >=10 次稳定复跑 + 独占全量 `npm run check` + 机械自检与证据落仓。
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
- question: 是否审签 `PF-CLI-PROGRESS-01-REWORK-01` 与成对独立审计任务，基于原 D（`9594fc4d309aee813862b298e656c163a2f81bc0`）创建返修分支提交形成 `S_REWORK` 并派工？
- options: A（审签并在原 D 之上提交形成 `S_REWORK` 后派 builder 修复夹具，交付 `D_REWORK` 后派独立审计）/ B（调整夹具稳定约束或验收重复次数后再签收）
- recommendation: A：仅触碰 1 个测试文件（allowed_paths 极窄），彻底根治连续两批出现的 120ms 计时夹具 flake 且不改任何产品源码。
- consequence: 签收仅授权返修施工与交付 `READY_FOR_REVIEW`，不代表接受；须经独立审计验收并全量 exit 0 后由 lead 裁决合入 `main`。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（基线核对、旧夹具实跑与根因确认）

- 判据：C1
- 执行角色：builder
- 工具：`git`、`node --test`、文件读取
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_REWORK_S_OID:?}`、`tests/eval-matrix.test.ts`、审计 `C5-tests-and-exclusive-full-check.md`
- 精确命令或发现方法：`git rev-parse HEAD 'HEAD^{tree}'`、`git merge-base --is-ancestor 9594fc4d309aee813862b298e656c163a2f81bc0 HEAD`、`git status --porcelain`；改前运行 `node --test --test-name-pattern='executor timeout and nonzero exit' tests/eval-matrix.test.ts` 保存至证据日志
- 预期退出码：git 校验 exit 0；旧夹具实跑按真实结果记录（exit 1 或如实记录隔离下 exit 0 未复现，不造假）
- 关键输出：基线 OID、祖先链成立、旧夹具实跑日志与 120ms 竞态根因分析
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C1-baseline-and-root-cause.md`
- 失败时如何记/停：缺绑定、祖先链断或工作树脏立即停报 BLOCKED

### C2 执行路线（最小确定性稳定 `:698` 超时夹具）

- 判据：C2
- 执行角色：builder（可写，仅 `tests/eval-matrix.test.ts`）
- 工具：文件编辑、`git diff`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：`tests/eval-matrix.test.ts`
- 精确命令或发现方法：按最小确定性方案修复后执行 `git diff -- tests/eval-matrix.test.ts` 逐行核对未弱化任何断言、未破坏其他用例、未触碰 `src/**`
- 预期退出码：`git diff` exit 0
- 关键输出：极窄 diff 摘要、全部原断言保留清单与方案选择理由
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C2-minimal-fixture-fix.md`
- 失败时如何记/停：若发现必须改 `src/**` 或其他文件立即停报 lead，不越权修改

### C3 执行路线（重复稳定证明与定向回归）

- 判据：C3
- 执行角色：builder
- 工具：`node --test`、`npm`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：修改后的 `tests/eval-matrix.test.ts`
- 精确命令或发现方法：循环 10 次跑 `node --test --test-name-pattern='executor timeout and nonzero exit' tests/eval-matrix.test.ts`、循环 3 次跑 `node --test tests/eval-matrix.test.ts`；再跑 `node --test tests/eval-matrix.test.ts tests/eval-harness.test.ts tests/progress.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts`、`npm run typecheck`、`npm run docs:check`；全部原始日志落仓
- 预期退出码：全部 exit 0
- 关键输出：10/10 与 3/3 全部通过、耗时与 0 fail 汇总
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C3-stability-and-regression.md`
- 失败时如何记/停：任一次复跑失败立即分析并根治，不忽略

### C4 执行路线（OP-008 独占完整 `npm run check`）

- 判据：C4
- 执行角色：builder
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：已通过 C3 的干净工作树
- 精确命令或发现方法：按 OP-008 执行 pre `ps` 采样（确认 0 外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（期间周期 mid 采样）→ post `ps` 采样；将完整日志与采样保存至 `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/`
- 预期退出码：真实 exit 0（0 fail/cancelled/skipped/todo）
- 关键输出：测试总数、通过数、0 fail、duration 与 pre/mid/post 采样摘要
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C4-exclusive-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（极窄写集、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_REWORK_S_OID:?}` 与本返修十节回执
- 精确命令或发现方法：`git diff --check ${PF_REWORK_S_OID:?}`、`git -c core.quotePath=false diff --name-status --no-renames ${PF_REWORK_S_OID:?}`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CLI-PROGRESS-01-REWORK-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01.md --base=${PF_REWORK_S_OID:?} --json`；通过后于返修分支本地提交 `D_REWORK`
- 预期退出码：全部 exit 0
- 关键输出：仅 3 类允许路径，0 error，回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01/C5-scope-and-delivery.md`
- 失败时如何记/停：任一越界路径或机械自检报错立即修正

### 冻结长输入记录

无（被修复文件为仓库既有 `tests/eval-matrix.test.ts`，无额外外部长脚本）。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01.md
- Hand off: commit locally on the rework delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against the lead-frozen rework baseline `${PF_REWORK_S_OID:?}`
- Report back: delivery commit `D_REWORK` OID, changed files, exact commands and exit codes, unverified items, deviations
