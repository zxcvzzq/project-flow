---
title: Task Brief - PF-CLI-PROGRESS-01-REWORK-01-AUD
doc_type: task_brief
status: prepared
owner: auditor-cli-progress-rework-01
last_verified: 2026-12-24
verified_against: ed7662ab320976e1f5d630e193e8aac796f2aa69
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CLI-PROGRESS-01-REWORK-01-AUD/v1
  content_sha256: ea4f8d01e412e46f26f02f6190f1024c39b571d0e5185ec72390e9cada7cc78f
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-CLI-PROGRESS-01-REWORK-01-AUD · 计时夹具返修与全量门禁独立只读审计

## Task facts

- Task ID: `PF-CLI-PROGRESS-01-REWORK-01-AUD`（暂定，待 lead 审签冻结；与返修 builder 任务同批交付审签）
- Role: `auditor`（独立只读，独立于原 builder、返修 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Drafting observation baseline H: `main` = `ed7662ab320976e1f5d630e193e8aac796f2aa69`（`tree` = `e81d9d38df473cfcb8c6fa47569c470cd30a544d`）
- Fixed upstream progress candidate `D_ORIG`: `9594fc4d309aee813862b298e656c163a2f81bc0`（原审计已通过 C1–C4/C6，仅因 F-01 退修）
- **派审前必须由 lead 显式绑定（本任务书起草时留空占位，严禁编造 SHA）**：
  - 返修候选提交 OID：`${PF_REWORK_D_OID:?}`（`D_REWORK` 完整 40 位 SHA）
  - 返修候选树 OID：`${PF_REWORK_D_TREE:?}`（`D_REWORK^{tree}` 完整 40 位 SHA）
  - 返修冻结基线 OID：`${PF_REWORK_S_OID:?}`（`S_REWORK` 完整 40 位 SHA，须以 `D_ORIG` 为祖先）
  - 干净只读被审工作树绝对路径：`${PF_REWORK_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_REWORK_AUD_SETUP_OID:?}`

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净 `D_REWORK` 树上实跑命令取一手证据，不抄 builder 自述、不改实现与旧证据、不跑 `gate`/`commit`/`merge`/`push`，严格出具三选一结论交 lead 裁决）。

## Objective

对 `tests/eval-matrix.test.ts:698` 计时夹具返修交付提交 `D_REWORK` 执行独立只读审计：验证前后 `D_ORIG`/`S_REWORK`/`D_REWORK` 血缘与绑定成立；逐行确认仅最小确定性稳定该计时夹具且未弱化任何断言、未改 `src/**` 或 `tests/progress.test.ts`；独立连续复跑该测试 >=10 次与完整 `eval-matrix.test.ts` >=3 次全绿并抽核 `flow progress` 零回退；在干净 `D_REWORK` 工作树上按 OP-008 独立独占跑出真实完整 `npm run check` **exit 0**（关闭前序唯一阻断 F-01）；核对极窄写集与双侧机械自检并出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01-AUD.md`
- `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/**`

## Forbidden paths

- 仓库全部源码、测试、插件、技能与配置：`src/**`、`tests/**`、`plugin/**`、`skills/**`、`scripts/**`、`dsh-pf-route-config/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`。
- 全部历史、前序与被审文档：`docs/engineering/{plans,review,ledger,experience,audit}/**`、原进度与首轮审计产物、本次返修 builder 任务包·书·回执·证据、本审计任务包·书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何实现源码、测试、配置、计划文档或 builder 旧证据/回执。
- 不重做前序已通过且零改动的 439 项外部 harness（但须在 C2 证实 `D_ORIG→D_REWORK` 对 `src/` 与 `tests/progress.test.ts` 零 diff，并在 C3 独立运行 `tests/progress.test.ts` 与 `flow progress` CLI 冒烟）。
- 不调用真实模型/网络/DSH 宿主，不执行 `git commit`、`merge`、`gate` 或 `push`。

## Work items

### C1. 派审对象绑定、祖先血缘链与工作树干净性核验

独立实跑只读 git 命令核验 `D_REWORK`、`D_REWORK^{tree}`、`S_REWORK`、`D_ORIG`（`9594fc4d…`）祖先链、`D_REWORK` 干净工作树且尚未合入 `main`；缺任一绑定或异常立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C1-binding-and-ancestry.md`

### C2. 夹具修复最小性与零语义断言弱化逐行审查

逐行审 `git diff S_REWORK D_REWORK -- tests/eval-matrix.test.ts`：确认仅最小确定性稳定 `:698` 超时夹具，保留全部语义断言（`readMarkers().length === 8`、`globalStop === null`、`executor_timeout`/`timedOut`/`EXECUTOR_TIMEOUT`/`armSettledU === 0` 及 `exitRun` 全断言），不破坏其它用例，且 `D_ORIG→D_REWORK` 对 `src/` 与 `tests/progress.test.ts` 零 diff。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C2-diff-and-assertion-audit.md`

### C3. 独立重复稳定性复跑与 `flow progress` 无回退抽核

在干净 `D_REWORK` 树上独立连续运行 `:698` 用例 >=10 次（10/10 exit 0）、完整 `tests/eval-matrix.test.ts` >=3 次（3/3 exit 0）；独立运行 `node --test tests/progress.test.ts`（36/36 exit 0）与 `node src/cli.ts progress --plan=docs/engineering/plans/next-phase-20261223 --json`（exit 0、6/6 完成、stderr 为空）。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C3-repeat-stability-and-progress-check.md`

### C4. builder 证据持久落仓复核与静态门禁独立复跑

核查 `D_REWORK` 提交树内返修 builder 证据日志真实持久落仓（非 `/tmp` 引用、未造假红日志）；独立运行 `npm run typecheck`、`npm run docs:check` 及核心回归测试全部 exit 0。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C4-evidence-and-static-checks.md`

### C5. 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check` 真实 exit 0

在干净 `D_REWORK` 工作树上严格执行 OP-008 pre / mid / post `ps` 进程采样确认零外部并发后，独占运行一次完整 `/usr/bin/time -p npm run check`，取得真实 **exit 0**（0 fail/cancelled/skipped/todo），跑后复核仍 clean。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C5-exclusive-full-check.md`

### C6. 写集纯净、双侧机械自检与严格三选一结论

独立核对 `git diff --name-status --no-renames S_REWORK D_REWORK` 与 `git diff --check S_REWORK D_REWORK` 严格仅含 builder 3 类允许路径；复跑 builder 4 项机械自检与本审计自身对 `${PF_REWORK_AUD_SETUP_OID:?}` 的机械自检；出具严格三选一结论与完整限制条款。

- Evidence: `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C6-scope-receipts-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | `D_REWORK`/`D_REWORK^{tree}`/`S_REWORK`/`D_ORIG` 血缘与绑定全部成立、clean 且 `main` 未提前合并 | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C1-binding-and-ancestry.md |
| C2 | 仅最小确定性稳定 `tests/eval-matrix.test.ts:698` 夹具，零断言弱化，`src/` 与 `tests/progress.test.ts` 零 diff | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C2-diff-and-assertion-audit.md |
| C3 | 目标用例独立 10/10、完整 `eval-matrix.test.ts` 3/3、`progress.test.ts` 36/36 与 `flow progress` CLI 冒烟全 exit 0 | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C3-repeat-stability-and-progress-check.md |
| C4 | builder 日志持久落仓核验无造假；`typecheck`、`docs:check` 与回归测试全 exit 0 | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C4-evidence-and-static-checks.md |
| C5 | 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check`（含 pre/mid/post 采样）真实 exit 0 且跑后 clean | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C5-exclusive-full-check.md |
| C6 | 写集仅 3 类允许路径且无二进制/符号链接/新依赖，双侧机械自检通过，严格三选一结论与限制完整 | docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C6-scope-receipts-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C6 全 `met`、无 P0/P1、干净 `D_REWORK` 树独立独占 `npm run check` 真实 exit 0、无断言弱化且写集纯净。**必须明示的限制**：仅验证当前 macOS + Node 环境下的离线 CLI 与测试门禁；未调用真实模型/网络/DSH 宿主 GenUI 渲染，未覆盖其它 OS/Node 版本；沿用并注明首轮审计留存的 P2 过程限制（原进度实现 F-02 红态经 `git archive S` 复现）；本审计不替代 `gate`、`merge` 或 `push`。
- **`CHANGES_REQUESTED`**（必须退修条件）：任一断言被删除/弱化；改动波及 `src/**` 或 allowed_paths 外路径；仅为无实质修复的盲重跑；独立 10 次/3 次复跑或干净 `D_REWORK` 树独占 `npm run check` 任一次非 0；`flow progress` 出现回退；builder 原始日志未持久落仓。
- **`BLOCKED`**（必须阻塞条件）：缺 lead 绑定 `D_REWORK`/`D_REWORK^{tree}`/`S_REWORK`/worktree/`AUDIT_SETUP_BASE`、血缘断裂（未包含 `D_ORIG`）、工作树非 clean、`main` 已被提前合并或环境无法完成独占门禁。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 只读审计角色；仅写本审计回执与 `docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/**`，绝不碰源码/测试/旧证据。
- Transactions and side effects: 所有实跑不污染被审工作树 `D_REWORK`，跑后复核 `git status --porcelain` 为空。
- Idempotency and concurrency: C5 严格按 OP-008 记录 pre/mid/post `ps` 进程采样，确认零外部并发后再运行。
- Rejection paths: 缺 lead 绑定或血缘/干净树异常立即报 `BLOCKED`，不私自替代提交。
- Red lines: 不抄 builder 自述代替实跑、不帮修代码、不放水退修条件、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-24 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + 证据；builder + src/core + 测试；builder + src/commands + 兼容；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-002；拒绝 L-001、OP-003、OP-006、OP-009、OP-012。

### OP-008 (hit: operator; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C5 独立独占全量 `npm run check` 必须完整保留 pre/mid/post `ps` 采样与真实 exit 0 原件。
- Evidence: operator ledger OP-008；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/core --tag=测试 --limit=6 --json`

### OP-002 (hit: operator; tag 兼容)

- Rule: 新增非阻断 warning 前先枚举 stderr 消费者（透传层、“无警告”夹具、空 stderr 断言），给夹具补“显式无”内容再落实现；不要把“不改退出码”当成“无兼容成本”。
- Why: 核查夹具改动未向 stdout/stderr 注入杂讯，且 `flow progress --json` 仍保持 stderr 严格为空。
- Evidence: operator ledger OP-002；2026-12-24 `lesson suggest --include-kit --role=builder --path=src/commands --tag=兼容 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本返修仅稳定单测试夹具，不涉及新入口。
- OP-003: git hooks 路径经验；本审计只读不操作 hooks。
- OP-006: `doc_impact` 字段设计经验；本审计仅复核不新增该字段。
- OP-009: 封存临时锁与清单顺序经验；本审计不执行封存写入。
- OP-012: 预算 reserve/begin 生命周期经验；本审计不涉及运行预算。

## Document impact

- Note: 独立只读审计任务，仅输出本审计回执与审计证据，不修改代码、测试、计划或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何实现源码、测试、计划文档、旧任务或 builder 证据/回执。
- [ ] 严禁在缺 lead 绑定 `D_REWORK`/`S_REWORK`/worktree/`AUDIT_SETUP_BASE` 时猜测或借用 `main` 替代。
- [ ] 严禁漏检 `tests/eval-matrix.test.ts` 断言弱化或漏检 `D_ORIG→D_REWORK` 对 `src/` 的零改动证明。
- [ ] 严禁在存在并发测试进程时采信全量 `npm run check`，严禁以隔离重跑替代全量门禁 exit 0。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁自代 lead 裁决。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 3500

## Verification plan

- Static checks: 绑定与血缘 git 校验、逐行 `git diff S_REWORK D_REWORK -- tests/eval-matrix.test.ts`、`git diff 9594fc4d… D_REWORK -- src/ tests/progress.test.ts`、`git diff --check S_REWORK D_REWORK`、`npm run typecheck`、`npm run docs:check`、双侧机械自检。
- Unit/integration: 独立 10/10 跑目标用例 + 3/3 跑完整 `tests/eval-matrix.test.ts` + `tests/progress.test.ts`（36/36）+ `flow progress` CLI 冒烟 + 干净 `D_REWORK` 树 OP-008 独占完整 `npm run check`（真实 exit 0）。
- Negative cases: 核验 `eval-matrix.test.ts` 内全部失败用例（`exitRun` exit 3、401/429、global cap、seal/verify 失败）仍保持严格断言并通过。
- Unverified: 真实模型/网络/DSH 宿主渲染、其它 OS/Node 版本、未执行 gate/merge/push。

## 派单预算

- Effective minutes: 45
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 聚焦单文件夹具 diff 审读、独立多次稳定复跑、progress 零回退核验、干净树独占全量 `npm run check` 与双侧机械自检。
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
- question: 是否将 `PF-CLI-PROGRESS-01-REWORK-01-AUD` 与返修实现同批审签入 `S_REWORK`，待 builder 交付 `D_REWORK` 后由 lead 绑定对象派独立审计？
- options: A（同批审签入 `S_REWORK`；待 builder 交付 `D_REWORK` 后绑定对象派独立只读审计）/ B（调整 C1–C6 审计判据后再签收）
- recommendation: A：同批签收可锁定夹具零弱化与独占全量 exit 0 的硬验收门槛，不留事后口舌。
- consequence: 审签仅确立审计标准，不代表已派审或通过；实际结论须待独立审计席实跑 `D_REWORK` 后出具。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（派审绑定与血缘核验）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_REWORK_D_OID:?}`、`${PF_REWORK_D_TREE:?}`、`${PF_REWORK_S_OID:?}`、`${PF_REWORK_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_REWORK_WORKTREE:?}" merge-base --is-ancestor 9594fc4d309aee813862b298e656c163a2f81bc0 "${PF_REWORK_S_OID:?}"`、`git -C "${PF_REWORK_WORKTREE:?}" merge-base --is-ancestor "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`、`git -C "${PF_REWORK_WORKTREE:?}" status --porcelain`、`git merge-base --is-ancestor "${PF_REWORK_D_OID:?}" main`（须返回 1，确认未提前合入 main）
- 预期退出码：绑定与祖先链全 exit 0；未合入 main 检查 exit 1
- 关键输出：全部 OID、血缘与 clean 证明
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C1-binding-and-ancestry.md`
- 失败时如何记/停：缺绑定或任一核验失败立即停报 `BLOCKED`

### C2 执行路线（夹具 diff 与零断言弱化审查）

- 判据：C2
- 执行角色：auditor（只读）
- 工具：`git`、文件读取
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：`${PF_REWORK_S_OID:?}`、`${PF_REWORK_D_OID:?}`、`9594fc4d309aee813862b298e656c163a2f81bc0`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" diff "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}" -- tests/eval-matrix.test.ts` 与 `git -C "${PF_REWORK_WORKTREE:?}" diff 9594fc4d309aee813862b298e656c163a2f81bc0 "${PF_REWORK_D_OID:?}" -- src/ tests/progress.test.ts`
- 预期退出码：均 exit 0（后一条输出必须为空）
- 关键输出：逐条断言保留对照表、`src/` 与 `tests/progress.test.ts` 零 diff 证明
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C2-diff-and-assertion-audit.md`
- 失败时如何记/停：发现弱化断言、空改碰绿或触碰 `src/` 即记 P1 退修

### C3 执行路线（独立重复稳定性与 `flow progress` 无回退）

- 判据：C3
- 执行角色：auditor（只读）
- 工具：`node --test`、`node src/cli.ts`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 树
- 精确命令或发现方法：独立运行 10 次 `node --test --test-name-pattern='executor timeout and nonzero exit' tests/eval-matrix.test.ts`、3 次 `node --test tests/eval-matrix.test.ts`、1 次 `node --test tests/progress.test.ts`、1 次 `node src/cli.ts progress --plan=docs/engineering/plans/next-phase-20261223 --json`
- 预期退出码：全部 exit 0
- 关键输出：10/10、3/3、36/36 全部通过；`flow progress` 输出 6/6 完成且 stderr 为空
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C3-repeat-stability-and-progress-check.md`
- 失败时如何记/停：任一次失败即记 P1 退修

### C4 执行路线（builder 证据落仓与静态门禁复跑）

- 判据：C4
- 执行角色：auditor（只读）
- 工具：`git`、`npm`、`node --test`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：`D_REWORK` 内证据目录
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" ls-tree -r --name-only "${PF_REWORK_D_OID:?}" -- docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01`、`npm run typecheck`、`npm run docs:check`、`node --test tests/eval-harness.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts`
- 预期退出码：全部 exit 0
- 关键输出：全部日志提交在 `D_REWORK` 树内、无造假红日志、静态与回归全绿
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C4-evidence-and-static-checks.md`
- 失败时如何记/停：日志缺失未落仓或静态失败即退修

### C5 执行路线（干净 `D_REWORK` 树 OP-008 独占全量 `npm run check`）

- 判据：C5
- 执行角色：auditor（只读）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_REWORK_WORKTREE:?}`
- 输入：干净 `D_REWORK` 工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（0 外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（运行期间周期 mid 采样）→ post `ps` 采样 → `git status --porcelain` 复核 clean
- 预期退出码：真实 **exit 0**
- 关键输出：测试总数、通过数、0 fail/cancelled/skipped/todo、耗时、全部采样日志与跑后 clean
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C5-exclusive-full-check.md`
- 失败时如何记/停：非 0 即退修，绝不以隔离绿替代

### C6 执行路线（写集纯净、双侧机械自检与三选一结论）

- 判据：C6
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 `D_REWORK` 用 `${PF_REWORK_WORKTREE:?}`）
- 输入：`${PF_REWORK_S_OID:?}`、`${PF_REWORK_D_OID:?}`、`${PF_REWORK_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_REWORK_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`、`git -C "${PF_REWORK_WORKTREE:?}" diff --check "${PF_REWORK_S_OID:?}" "${PF_REWORK_D_OID:?}"`；复跑 builder 四项机械自检；在主仓对本审计回执运行 `task validate`、`receipt check` 与 `check-return --base=${PF_REWORK_AUD_SETUP_OID:?}`
- 预期退出码：全部 exit 0
- 关键输出：仅 builder 3 类允许路径、双侧机械自检 0 error、三选一结论与限制条款完整
- 证据路径：`docs/engineering/evidence/PF-CLI-PROGRESS-01-REWORK-01-AUD/C6-scope-receipts-verdict.md`
- 失败时如何记/停：写集越界或机械自检报错即退修

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CLI-PROGRESS-01-REWORK-01-AUD.md
- Hand off: read-only audit (`requireCommit=false`); do not modify implementation/tests/old evidence, do not run gate, commit, merge or push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_REWORK_AUD_SETUP_OID:?}`
- Report back: verdict, per-criterion table (C1–C6), Findings (P0/P1/P2), exact commands and exit codes, limitations and unverified items
