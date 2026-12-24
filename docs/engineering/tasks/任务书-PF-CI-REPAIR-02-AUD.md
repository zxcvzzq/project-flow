---
title: Task Brief - PF-CI-REPAIR-02-AUD
doc_type: task_brief
status: prepared
owner: auditor-ci-repair-02
last_verified: 2026-12-25
verified_against: a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83
plan_version: 2
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CI-REPAIR-02-AUD/v2
  content_sha256: 0fa04f97794895d31987e6a9a7748f1a0c90bcc0193066cd69bff8e0ff2edcc4
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-CI-REPAIR-02-AUD · GitHub Actions CI 修复及配套 custody 哈希同步独立只读审计（v2）

## Task facts

- Task ID: `PF-CI-REPAIR-02-AUD`（`plan_version: 2`，随 `CI-REPAIR-02-SCOPE-AMENDMENT.md` 与 `PF-CI-REPAIR-02` v2 同步修订审签）
- Role: `auditor`（独立只读，独立于 builder、planner `agy neon xhigh` 与 lead）
- Risk / Review level: `L3` / `L3`
- Reviewer: `lead`
- Read only: `true`
- Original v1 setup `S_CI` reference: `a561b5fcf509dc3b0b2b52840907a01df9f4ccf3`
- Phase 1 candidate reference on `pf-ci-repair-02`: `a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83`（`tree` = `7f7da639a575281268cdbbacd63113c1f6696253`）
- **派审前必须由 lead 显式绑定（起草时留占位，严禁编造 SHA）**：
  - 最终交付提交 OID：`${PF_CI_D_OID:?}`（`D_CI` 完整 40 位 SHA）
  - 最终交付树 OID：`${PF_CI_D_TREE:?}`（`D_CI^{tree}` 完整 40 位 SHA）
  - 原 v1 setup OID：`${PF_CI_S_OID:?}`（`a561b5fcf509dc3b0b2b52840907a01df9f4ccf3`）
  - 修订冻结基线 OID：`${PF_CI_S_R1_OID:?}`（`S_CI_R1` 完整 40 位 SHA）
  - 干净只读被审工作树绝对路径：`${PF_CI_WORKTREE:?}`
  - 审计自身机械自检基线 OID：`${PF_CI_AUD_SETUP_OID:?}`

## Role card

- Source: `skills/project-flow-auditor/SKILL.md`（独立只读审计席：亲自在干净 `D_CI` 树与隔离 tmpdir 上复跑真实命令取一手证据，不抄 builder 自述、不改源码/测试/配置/旧证据、不在 `D_CI` 树写入 `dist/`、不联网、不跑 `gate`/`commit`/`merge`/`push`，严格出具三选一结论交 lead 裁决）。

## Objective

对 `PF-CI-REPAIR-02` v2（修复 GitHub Actions CI 配置、覆盖率范围、新版 Git / 节点路径兼容及经 lead 批准的 `tests/fixed-layout-custody.test.ts` 静态哈希同步）的最终交付提交 `D_CI` 执行独立只读审计：验证 `S_CI → a21708f7 → S_CI_R1 → D_CI` 完整血缘、三段 diff 纯净与不可变历史文件（`PF-LAYOUT-03.task.json`、`PF-LAYOUT-01/manifest.json` 等）零改动；逐行审查 `.github/workflows/ci.yml`、`package.json`（确认 88/68/94 阈值零下降）、`src/core/fixed-layout.ts:3210`、4 份测试（重点核实 `tests/fixed-layout-custody.test.ts` 仅静态同步两处 SHA-256、零动态刷新、零删弱断言）与 `docs/RUNBOOK.md`；在系统 tmpdir 独立复现双阶段先红（exit 1）→ 干净 `D_CI` 树转绿（exit 0）；独立 OP-008 独占复跑 `npm run test:coverage` 验证 `src/**` 达到 `>=88 / >=68 / >=94` 且 0 fail；tmpdir 隔离复跑 `npm run build` + `typecheck`/`docs:check`；在干净 `D_CI` 树 OP-008 独占复跑完整 `npm run check` 真实 **exit 0**；核对 10 类写集与双侧机械自检并出具严格三选一结论（`ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`）。

## Allowed paths

- `docs/engineering/tasks/交付-PF-CI-REPAIR-02-AUD.md`
- `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/**`

## Forbidden paths

- 全部工作流、配置、源码、测试、插件、脚本与文档：`.github/**`、`package.json`、`package-lock.json`、`tsconfig*.json`、`.nvmrc`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`src/**`、`tests/**`、`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`docs/DESIGN.md`、`docs/RUNBOOK.md`、`docs/kit/**`。
- 全部历史与被审文档：`docs/engineering/{plans,review,ledger,experience,audit}/**`、`PF-CI-REPAIR-02` 任务包·书·回执·证据、本审计任务包·书、`.git/**`、`.worktrees/**`。

## Non-goals

- 不修改任何源码、测试、workflow、`package.json`、`RUNBOOK.md` 或 builder 证据/回执。
- 不联网执行 `npm run deps:check` 或触发真实 GitHub Actions workflow（必须明示于 limitation，由 lead 合并推送后用 `gh run view` 验证真实绿灯）。
- 不在 `D_CI` 工作树内直接执行会生成 `dist/` 的 `npm run build`（仅在系统 tmpdir 导出副本验证）。
- 不执行 `git commit`、`merge`、`gate` 或 `push`，不代替 lead 做最终采纳裁决。

## Work items

### C1. 六项派审绑定、四节点血缘链与不可变历史/受保护文件零改动核验

独立核验 lead 绑定的 `D_CI` / `D_CI^{tree}` / `S_CI` / `S_CI_R1` / worktree 成立、clean、`S_CI → a21708f7 → S_CI_R1 → D_CI` 祖先链完整且未提前合入 `main`；核查不可变历史锚点（`PF-LAYOUT-03.task.json`、`任务书-PF-LAYOUT-03.md`、`PF-LAYOUT-01/`、`PF-LAYOUT-02/`）与其它受保护路径全部零 diff；缺绑定立即 `BLOCKED`。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C1-binding-and-boundary.md`

### C2. 源码、测试与 `tests/fixed-layout-custody.test.ts` 逐行审查与双阶段先红后绿独立复现

逐行审读 `src/core/fixed-layout.ts` 与 4 份测试 diff，重点核实 `tests/fixed-layout-custody.test.ts` 仅静态同步两处 SHA-256（`d6534bf6...`/`55c8de45...`）、保留不可变 `HISTORICAL_TEST_SHA256`、零动态刷新、零删弱断言；独立在 tmpdir 复现 Phase 1 与 Phase 2 先红（exit 1）→ 干净 `D_CI` 树 4 份测试转绿（exit 0）；核查 `D_CI` 树内 builder 原件落仓。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C2-diff-and-red-green-audit.md`

### C3. workflow、覆盖率阈值零下降、`RUNBOOK.md` 同步与独立独占 `npm run test:coverage`

逐行审读 `.github/workflows/ci.yml`、`package.json`、`docs/RUNBOOK.md`；按 OP-008 pre/mid/post `ps` 采样确认零外部并发后，在干净 `D_CI` 树独立独占运行 `/usr/bin/time -p npm run test:coverage`，验证真实 **exit 0**、0 fail、报表仅含 `src/**`（零 `scripts/` 与 `/tmp/` 噪音）且 `all files` 达到 `>=88 / >=68 / >=94`。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C3-coverage-and-workflow-audit.md`

### C4. 独立复跑 `typecheck`、`docs:check` 与隔离 tmpdir `npm run build`

在干净 `D_CI` 树独立运行 `npm run typecheck` 与 `npm run docs:check`（exit 0）；在系统 tmpdir 导出 `D_CI` 副本运行 `npm run build`（exit 0 且验证 `dist/build-info.json`，绝不污染 `D_CI` 工作树），复核 `D_CI` 仍 clean。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C4-directed-and-build-check.md`

### C5. 干净 `D_CI` 树 OP-008 独占完整 `npm run check` 真实 exit 0

在干净 `D_CI` 工作树上按 OP-008 执行 pre / mid / post `ps` 采样确认零外部并发后，独占运行完整 `/usr/bin/time -p npm run check`，必须取得真实 **exit 0**（零失败、零取消、零跳过，含全量 custody 测试），跑后复核仍 clean。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C5-exclusive-full-check.md`

### C6. 三段写集核对、双侧机械自检与严格三选一结论

独立核对 `S_CI..a21708f7`（7 项）、`a21708f7..S_CI_R1`（lead 修订文书）与 `S_CI_R1..D_CI`（custody + 证据 + 回执）三段 diff 与 `git diff --check S_CI_R1 D_CI`，确认 builder 改动并集严格落于 10 类允许路径且无 `dist/` 误提交；复跑 builder 四项机械自检（`--base=S_CI_R1`，含 DOC-01）与本审计自身对 `${PF_CI_AUD_SETUP_OID:?}` 的机械自检；出具严格三选一结论并明确列出 limitation。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C6-scope-receipts-verdict.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 6 项绑定与 `S_CI → a21708f7 → S_CI_R1 → D_CI` 血缘成立且 clean；不可变历史文件与受保护路径零 diff | docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C1-binding-and-boundary.md |
| C2 | `fixed-layout.ts` 与 4 份测试 diff 精准、custody 仅静态同步两处 SHA 且零删弱/零动态刷新；独立复现双阶段先红（exit 1）与 `D_CI` 后绿（exit 0），builder 原件落仓 | docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C2-diff-and-red-green-audit.md |
| C3 | `ci.yml`/`package.json`/`RUNBOOK.md` 合规且 `88/68/94` 阈值零下降；独立 OP-008 独占 `npm run test:coverage` exit 0、`src/**` 达到 `>=88 / >=68 / >=94` 且零噪音 | docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C3-coverage-and-workflow-audit.md |
| C4 | 独立 `npm run typecheck`、`npm run docs:check` 与 tmpdir 隔离 `npm run build` 全 exit 0，`D_CI` 工作树零污染 clean | docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C4-directed-and-build-check.md |
| C5 | 干净 `D_CI` 树 OP-008 独占完整 `npm run check`（pre/mid/post 采样）真实 exit 0 且跑后 clean | docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C5-exclusive-full-check.md |
| C6 | 三段 diff 核证 builder 写集严格仅 10 类允许路径，双侧机械自检（含 DOC-01）全 exit 0，严格三选一结论与远端 CI/在线 `deps:check` 未验限制明确 | docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C6-scope-receipts-verdict.md |

## Strict three-way verdict rules

- **`ACCEPTED_WITH_LIMITATION`**（允许条件）：C1–C6 全 `met`、无 P0/P1、覆盖率阈值 88/68/94 零下降、custody 仅静态同步两处 SHA 且零删弱/零动态刷新、双阶段独立复现先红后绿、独立 OP-008 独占 `npm run test:coverage` 达标且 0 fail、tmpdir `build` 与干净 `D_CI` 树 OP-008 独占 `npm run check` 真实 exit 0 且写集纯净。**必须明示的限制**：真实 GitHub Actions `macos-latest` workflow 跑通与在线 `npm run deps:check` 尚未在离线审计中执行，须由 lead 在合并/推送后使用 `gh run view <run-id>` 确认远端真实 `conclusion: success`（若仍红不得收口而应继续返修）；本 CI 不覆盖 Linux/Windows 平台与 `dsh-pf-route-config` 子包独立测试，私仓使用 `macos-latest` 按 10× 分钟倍率计费（已配 `timeout-minutes: 30`）。
- **`CHANGES_REQUESTED`**（必须退修条件）：降低 88/68/94 阈值、删除/跳过/弱化 custody 或任何断言、把 `MIGRATED_TEST_SHA256` 改为运行时动态计算、改动不可变 `PF-LAYOUT-03.task.json` 或 `PF-LAYOUT-01/manifest.json`、覆盖率报表未达标或混入噪音、`ci.yml` 缺 `fetch-depth: 0` 或引入 `gate`/secrets/写权限、先红不成立或原件未落仓、改动受保护文件、写集越界、`dist/` 误提交、或 `test:coverage`/`build`/`check` 非 0。
- **`BLOCKED`**（必须阻塞条件）：缺 lead 绑定 6 项变量、血缘断裂、工作树非 clean、`D_CI` 已被提前合入 `main` 或环境不可测。

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 独立只读审计角色；仅写本审计回执与 `docs/engineering/evidence/PF-CI-REPAIR-02-AUD/**`，绝不碰源码/测试/配置/文档/旧证据。
- Transactions and side effects: 双阶段独立先红与 `npm run build` 仅在系统 tmpdir 导出目录执行，绝不向 `D_CI` 工作树写入 `dist/` 或任何临时文件。
- Idempotency and concurrency: C3 的 `npm run test:coverage` 与 C5 的 `npm run check` 严格串行独占，均按 OP-008 留存 pre/mid/post `ps` 采样日志。
- Rejection paths: 缺 lead 绑定或对象/工作树异常立即报 `BLOCKED`，不私自替代提交。
- Red lines: 不抄 builder 自述代替实跑、不联网执行 `npm audit`/`gh`、不放水降阈值或弱化 custody、不跑 `gate`/`commit`/`merge`/`push`。

## Experience

### Search record

2026-12-25 在仓库根只读执行三源 `lesson suggest --include-kit`（auditor + `docs/engineering/tasks` + 证据；builder + `src/core/fixed-layout.ts` + 测试；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-006；拒绝 L-001、OP-003、OP-009、OP-012。

### OP-008 (hit: operator; path ts; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C3 的独立 `npm run test:coverage` 与 C5 的独立 `npm run check` 均须按 OP-008 串行独占并完整留存 pre/mid/post `ps` 采样。
- Evidence: operator ledger OP-008；2026-12-25 `lesson suggest --include-kit --role=builder --path=src/core/fixed-layout.ts --tag=测试 --limit=6 --json`

### OP-006 (hit: operator; tag 证据)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: C6 核验 `docs/RUNBOOK.md` 的 DOC-01 交叉核对在 `S_CI_R1` 基线下真实通过且未越界改动其它文档。
- Evidence: operator ledger OP-006；2026-12-25 `lesson suggest --include-kit --role=auditor --path=docs/engineering/tasks --tag=证据 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本审计不涉及双入口判定分叉。
- OP-003: linked worktree git hooks 路径经验；本审计只读不操作 hooks。
- OP-009: 封存临时锁删除顺序经验；本审计严格只读不执行封存写入。
- OP-012: 预算 reserve/begin 生命周期经验；本任务未改预算闸。

## Document impact

- Note: 独立只读 CI 修复审计任务（v2），仅输出本审计回执与审计证据目录，不修改源码、测试、workflow、`package.json` 或既有文档。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁修改任何源码、测试、workflow、`package.json`、`RUNBOOK.md` 或 builder 证据/回执。
- [ ] 严禁在缺 lead 绑定 6 项变量时猜测或借用 `main` 替代。
- [ ] 严禁放行任何降低 `88/68/94` 覆盖率阈值、弱化/跳过 custody 断言或动态刷新哈希的交付。
- [ ] 严禁在 `D_CI` 工作树内直接执行写 `dist/` 的 build，严禁在存在并发测试进程时采信 `test:coverage` 或 `npm run check`。
- [ ] 严禁执行 `git commit`、`merge`、`gate` 或 `push`，严禁宣称远端 GitHub Actions 已变绿。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: Review conclusion, 一句话结果, 逐条判据结论, 变更文件, 验证证据, Findings, 派单预算, 未验证, 自决记录, 需要人工复核, 经验系统交付检查, 本次发现, 需要决定, 独立性记录
- Status values: AUDITED, BLOCKED
- Word limit: 3600

## Verification plan

- Static checks: 6 项绑定与四节点血缘 git 校验、不可变历史/受保护文件零 diff、逐行审读 `ci.yml`/`package.json`/`fixed-layout.ts`/4 份测试/`RUNBOOK.md`、`npm run typecheck`、`npm run docs:check`、双侧机械自检。
- Unit/integration: tmpdir 双阶段独立先红（exit 1）→ `D_CI` 后绿（exit 0）；独立 OP-008 独占 `npm run test:coverage`（`src/**` 满足 `>=88 / >=68 / >=94` 且 0 fail）；tmpdir 隔离 `npm run build`；干净 `D_CI` 树 OP-008 独占完整 `npm run check`（真实 exit 0）。
- Negative cases: 核实 custody 7 项 1 字节篡改/省略负例未被删弱、`MIGRATED_TEST_SHA256` 为静态字面量且精确等于磁盘文件 SHA-256、`package.json` 零生产依赖。
- Unverified: 真实 GitHub Actions `macos-latest` workflow 跑通与在线 `npm run deps:check`（必须由 lead 推送后用 `gh run view` 复核真绿）、Linux/Windows 兼容、`dsh-pf-route-config` 独立测试、未执行 gate/merge/push。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 三段血缘与 10 类写集审查、custody 静态哈希同步审查、双阶段独立先红后绿、独立 OP-008 独占 `test:coverage` 与全量 `npm run check`、tmpdir 隔离 `build` 与双侧机械自检。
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
- question: 是否将 `PF-CI-REPAIR-02-AUD` v2 与 `PF-CI-REPAIR-02` v2 及 `CI-REPAIR-02-SCOPE-AMENDMENT.md` 同批审签提交至 `a21708f7` 之上形成 `S_CI_R1`，待 builder 交付 `D_CI` 后绑定 6 项变量派发独立只读审计？
- options: A（同批审签入 `S_CI_R1`；待 builder 交付 `D_CI` 后绑定全部 6 项变量派发独立只读审计，审计通过推送后再由 lead 用 `gh run view` 验证远端真绿）/ B（调整 C1–C6 审计判据后再签收）
- recommendation: A：同步升级审计包至 v2 避免按旧 v1 合同误判退修，同时前置锁死 custody 静态同步零弱化、`88/68/94` 零下降与远端 CI 真绿收口门槛。
- consequence: 审签仅确立 v2 审计标准，不代表已派审或通过；且离线审计 `ACCEPTED_WITH_LIMITATION` 不替代 lead 推送后的真实 GitHub Actions 绿灯确认。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C6）与冻结长输入记录

### C1 执行路线（六项绑定、四节点血缘与不可变历史/受保护文件零改动）

- 判据：C1
- 执行角色：auditor（只读）
- 工具：`git`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_CI_D_OID:?}`、`${PF_CI_D_TREE:?}`、`${PF_CI_S_OID:?}`、`${PF_CI_S_R1_OID:?}`、`${PF_CI_WORKTREE:?}`
- 精确命令或发现方法：`git -C "${PF_CI_WORKTREE:?}" rev-parse HEAD 'HEAD^{tree}'`、`git -C "${PF_CI_WORKTREE:?}" merge-base --is-ancestor "${PF_CI_S_OID:?}" a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83`、`git -C "${PF_CI_WORKTREE:?}" merge-base --is-ancestor a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83 "${PF_CI_S_R1_OID:?}"`、`git -C "${PF_CI_WORKTREE:?}" merge-base --is-ancestor "${PF_CI_S_R1_OID:?}" "${PF_CI_D_OID:?}"`、`git -C "${PF_CI_WORKTREE:?}" status --porcelain`、`git merge-base --is-ancestor "${PF_CI_D_OID:?}" main`（须返回 1）；`git -C "${PF_CI_WORKTREE:?}" diff "${PF_CI_S_OID:?}" "${PF_CI_D_OID:?}" -- package-lock.json docs/DESIGN.md docs/engineering/audit/ docs/engineering/tasks/PF-LAYOUT-03.task.json docs/engineering/tasks/任务书-PF-LAYOUT-03.md docs/engineering/evidence/PF-LAYOUT-01/ docs/engineering/evidence/PF-LAYOUT-02/ src/cli.ts src/commands/ src/tools/ src/core/scheduler.ts src/core/progress.ts src/core/role-session-ledger.ts dsh-pf-route-config/ tests/c2-native-observer.test.ts tests/fixed-layout-init.test.ts tests/project-status.test.ts tests/eval-matrix.test.ts tests/task-preflight.test.ts`（须为空）
- 预期退出码：绑定与祖先链 exit 0；未合入 `main` exit 1；受保护文件 diff 为空
- 关键输出：全部 OID、血缘、clean 与零改动证明
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C1-binding-and-boundary.md`
- 失败时如何记/停：缺绑定或异常立即停报 `BLOCKED`；受保护或不可变文件有改动记 P1 退修

### C2 执行路线（逐行 diff 审查、custody 静态哈希核验与双阶段先红后绿复现）

- 判据：C2
- 执行角色：auditor（只读；先红导出仅放系统 tmpdir）
- 工具：`git`、`git archive`、`node --test`、`shasum`
- 工作目录：tmpdir（先红）与 `${PF_CI_WORKTREE:?}`（diff、哈希核验与后绿）
- 输入：`${PF_CI_S_OID:?}`、`${PF_CI_S_R1_OID:?}`、`${PF_CI_D_OID:?}`
- 精确命令或发现方法：`git -C "${PF_CI_WORKTREE:?}" diff "${PF_CI_S_OID:?}" "${PF_CI_D_OID:?}" -- src/core/fixed-layout.ts tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts tests/agent-runs.test.ts tests/role-view-wiring.test.ts`；核对 `shasum -a 256 src/core/fixed-layout.ts tests/fixed-layout.test.ts` 与 `MIGRATED_TEST_SHA256` 静态字面量逐字符一致；在 tmpdir 分别对 `git archive "${PF_CI_S_OID:?}"` + `D_CI` 3 份跨版本测试与 `git archive "${PF_CI_S_R1_OID:?}"` 跑 `node --test tests/fixed-layout-custody.test.ts` 验证真实 exit 1；随后在 `${PF_CI_WORKTREE:?}` 跑 4 份测试验证 exit 0；核查 builder 原件落仓
- 预期退出码：双阶段先红均 exit 1；后绿 exit 0
- 关键输出：diff 审查结论、静态 SHA 核验、双阶段先红详情、后绿通过数与 builder 原件落仓清单
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C2-diff-and-red-green-audit.md`
- 失败时如何记/停：先红不成立、弱化 custody 断言、动态刷新哈希或原件未落仓即记 P1 退修

### C3 执行路线（workflow/阈值审查与独立 OP-008 独占 `npm run test:coverage`）

- 判据：C3
- 执行角色：auditor（只读；获 lead 独占授时后）
- 工具：`git`、`npm`、`ps`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：`${PF_CI_S_OID:?}`、`${PF_CI_D_OID:?}`
- 精确命令或发现方法：`git -C "${PF_CI_WORKTREE:?}" diff "${PF_CI_S_OID:?}" "${PF_CI_D_OID:?}" -- .github/workflows/ci.yml package.json docs/RUNBOOK.md`；按 OP-008 做 pre `ps` 采样（零外部测试进程）→ 独占运行 `/usr/bin/time -p npm run test:coverage`（周期 mid 采样）→ post `ps` 采样
- 预期退出码：全部 exit 0
- 关键输出：`ci.yml` 合规、`88/68/94` 阈值零下降、实测 `src/**` `line >= 88%`、`branch >= 68%`、`functions >= 94%` 且 0 fail、报表不含 `scripts/` 或 `/tmp/`
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C3-coverage-and-workflow-audit.md`
- 失败时如何记/停：阈值被降低或实测覆盖率不达标即记 P1 退修

### C4 执行路线（独立 `typecheck`、`docs:check` 与 tmpdir 隔离 `npm run build`）

- 判据：C4
- 执行角色：auditor（只读；`build` 仅在系统 tmpdir 导出目录执行）
- 工具：`npm`、`git archive`
- 工作目录：`${PF_CI_WORKTREE:?}`（只读检查）与 tmpdir（隔离 build）
- 输入：`${PF_CI_D_OID:?}` 与干净 `D_CI` 树
- 精确命令或发现方法：在 `${PF_CI_WORKTREE:?}` 运行 `npm run typecheck` 与 `npm run docs:check`；在系统 tmpdir 用 `git archive "${PF_CI_D_OID:?}"` 导出副本并软链只读 `node_modules`，运行 `npm run build` 验证 exit 0 及 `dist/build-info.json` 合法生成；复核 `git -C "${PF_CI_WORKTREE:?}" status --porcelain` 为空
- 预期退出码：全部 exit 0
- 关键输出：`typecheck`/`docs:check`/`build` 真实 exit 0、`dist/build-info.json` 摘要与 `D_CI` 零污染证明
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C4-directed-and-build-check.md`
- 失败时如何记/停：任一失败即记 P1 退修

### C5 执行路线（干净 `D_CI` 树 OP-008 独占完整 `npm run check`）

- 判据：C5
- 执行角色：auditor（只读；获 lead 独占授时后）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：干净 `D_CI` 工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（零外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（周期 mid 采样）→ post `ps` 采样 → `git status --porcelain` 复核 clean
- 预期退出码：真实 **exit 0**
- 关键输出：测试总数、通过数、零失败/零取消/零跳过、耗时、采样日志与跑后 clean
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C5-exclusive-full-check.md`
- 失败时如何记/停：非 0 即退修

### C6 执行路线（三段写集核对、双侧机械自检与三选一结论）

- 判据：C6
- 执行角色：auditor（只读，仅写本审计回执与证据）
- 工具：`git`、`node src/cli.ts`
- 工作目录：主仓库根（核 `D_CI` 用 `${PF_CI_WORKTREE:?}`）
- 输入：`${PF_CI_S_OID:?}`、`${PF_CI_S_R1_OID:?}`、`${PF_CI_D_OID:?}`、`${PF_CI_AUD_SETUP_OID:?}`
- 精确命令或发现方法：`git -C "${PF_CI_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_CI_S_OID:?}" a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83`、`git -C "${PF_CI_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83 "${PF_CI_S_R1_OID:?}"`、`git -C "${PF_CI_WORKTREE:?}" -c core.quotePath=false diff --name-status --no-renames "${PF_CI_S_R1_OID:?}" "${PF_CI_D_OID:?}"`、`git -C "${PF_CI_WORKTREE:?}" diff --check "${PF_CI_S_R1_OID:?}" "${PF_CI_D_OID:?}"`；复跑 builder 四项机械自检（`--base="${PF_CI_S_R1_OID:?}"`，含 DOC-01）；在主仓对本审计回执运行 `task validate`、`receipt check`、`check-return --base="${PF_CI_AUD_SETUP_OID:?}"`
- 预期退出码：全部 exit 0
- 关键输出：三段纯净且 builder 写集严格落于 10 类允许路径、双侧机械自检 0 error、三选一结论与远端 CI/在线 `deps:check` 未验限制明确
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02-AUD/C6-scope-receipts-verdict.md`
- 失败时如何记/停：写集越界或机械自检报错即退修

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CI-REPAIR-02-AUD.md
- Hand off: read-only audit (`requireCommit=false`); do not modify source/tests/workflow/package.json/RUNBOOK/old evidence, do not run build inside `D_CI` worktree, do not run gate/commit/merge/push; conclusion must be strictly one of `ACCEPTED_WITH_LIMITATION` / `CHANGES_REQUESTED` / `BLOCKED`
- Check return: run and require passing `task validate`, `receipt check`, and `check-return` against lead-bound `${PF_CI_AUD_SETUP_OID:?}`
- Post-audit real CI closure reminder: explicitly require lead to verify real GitHub Actions `ci.yml` via `gh run view <run-id>` after merge/push (and continue rework if remote CI still fails)
- Report back: verdict, per-criterion table (C1–C6), Findings (P0/P1/P2), actual `src/**` coverage numbers, exact commands and exit codes, limitations and unverified items
