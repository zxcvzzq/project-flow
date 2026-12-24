---
title: Task Brief - PF-CI-REPAIR-02
doc_type: task_brief
status: prepared
owner: builder-ci-repair-02
last_verified: 2026-12-25
verified_against: a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83
plan_version: 2
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CI-REPAIR-02/v2
  content_sha256: 1a359af4000f937a8f4ded1f80345aaaac25c4465985b99965dc654e56ecb1d4
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-CI-REPAIR-02 · 修复 GitHub Actions CI 配置、覆盖率范围、跨版本兼容及配套 custody 哈希同步（v2）

## Task facts

- Task ID: `PF-CI-REPAIR-02`（`plan_version: 2`，含范围修订 `CI-REPAIR-02-SCOPE-AMENDMENT.md`）
- Role: `builder`（可写，严格限于 10 类 `allowed_paths`；与修订版独立只读审计 `PF-CI-REPAIR-02-AUD` v2 同批审签）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Original v1 setup `S_CI`: `a561b5fcf509dc3b0b2b52840907a01df9f4ccf3`（`tree` = `41811c57e9c95d931a5c8c01c523090ec70f999c`）
- Phase 1 candidate on `pf-ci-repair-02`: `a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83`（`tree` = `7f7da639a575281268cdbbacd63113c1f6696253`，已在 v1 写集内落盘 7 文件修复）
- **实际 Phase 2 施工基线 `${PF_CI_S_R1_OID:?}`（lead 在 `a21708f7` 之上提交本 v2 修订文件形成 `S_CI_R1`）与独立干净工作树 `${PF_CI_WORKTREE:?}` 由 lead 派工时绑定并按 OP-008 授时；本任务书不编造 SHA**。

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格在 10 类 `allowed_paths` 内完成最小 custody 静态哈希同步与先红后绿验证、落仓原始日志与十节 `READY_FOR_REVIEW` 回执；严禁降覆盖率阈值、严禁弱化/跳过任何断言、不联网、不碰 `main`/gate/push）。

## Objective

在已完成 Phase 1（候选 `a21708f7`：`.github/workflows/ci.yml` 切 `macos-latest` + `timeout-minutes: 30` + `fetch-depth: 0` + `workflow_dispatch:`、`package.json` 仅给 `test:coverage` 加 `--test-coverage-include='src/**'` 且维持 `88/68/94`、`src/core/fixed-layout.ts:3210` 兼容 Git >=2.45+、3 份跨版本/跨节点路径测试修复、`docs/RUNBOOK.md` 第 7/9 节同步）的基础上，执行经 lead 批准的 **v2 最小配套迁移**：
- 仅在 `tests/fixed-layout-custody.test.ts` 中通过既有的 `HISTORICAL_TEST_SHA256` / `MIGRATED_TEST_SHA256` 静态审核映射同步 `src/core/fixed-layout.ts`（历史值 `53540ad7...` 保持不可变，新静态值 `d6534bf6010664475ce718399a685d12976d1e8a0792c10cb3df7b2de6aa6c2e`）与 `tests/fixed-layout.test.ts`（历史值 `8e271525...` 保持不可变，新静态值 `55c8de458876fc2d0b8456b17bf8ca96de116382110b76c2aa9667e89b9f9612`），绝不删弱或跳过任何校验、绝不动态刷新哈希；
- 随后跑通全部离线 workflow 等价命令（含 OP-008 独占 `npm run test:coverage` 达标 `>=88 / >=68 / >=94`）与干净树 OP-008 独占全量 `npm run check` 真实 exit 0，交付 `READY_FOR_REVIEW` 本地提交 `D_CI`。

## Allowed paths

- `.github/workflows/ci.yml`（Phase 1 已落盘于 `a21708f7`）
- `package.json`（Phase 1 已落盘于 `a21708f7`；`88/68/94` 阈值不变）
- `src/core/fixed-layout.ts`（Phase 1 已落盘于 `a21708f7`，SHA-256 = `d6534bf6010664475ce718399a685d12976d1e8a0792c10cb3df7b2de6aa6c2e`）
- `tests/fixed-layout.test.ts`（Phase 1 已落盘于 `a21708f7`，SHA-256 = `55c8de458876fc2d0b8456b17bf8ca96de116382110b76c2aa9667e89b9f9612`）
- `tests/fixed-layout-custody.test.ts`（**v2 新增唯一允许修改文件**：仅做上述两处静态哈希同步，不删弱断言）
- `tests/agent-runs.test.ts`（Phase 1 已落盘于 `a21708f7`）
- `tests/role-view-wiring.test.ts`（Phase 1 已落盘于 `a21708f7`）
- `docs/RUNBOOK.md`（Phase 1 已落盘于 `a21708f7`，对应 `doc_impact.update`）
- `docs/engineering/evidence/PF-CI-REPAIR-02/**`（本任务两阶段完整证据与原始日志）
- `docs/engineering/tasks/交付-PF-CI-REPAIR-02.md`（本任务十节回执）

## Forbidden paths

- 不可变历史规划锚点：`docs/engineering/tasks/PF-LAYOUT-03.task.json`、`docs/engineering/tasks/任务书-PF-LAYOUT-03.md`、`docs/engineering/evidence/PF-LAYOUT-01/**`、`docs/engineering/evidence/PF-LAYOUT-02/**`。
- 其它配置、源码、插件与历史测试：`package-lock.json`、`tsconfig*.json`、`.nvmrc`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`、`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`src/cli.ts`、`src/commands/**`、`src/tools/**`、`src/core/scheduler*.ts`、`src/core/progress.ts`、`src/core/agent-runs.ts`、`src/core/role-session-*.ts`、`src/core/completion-evidence-sink.ts`、`tests/c2-native-observer.test.ts`、`tests/fixed-layout-init.test.ts`、`tests/project-status.test.ts`、`tests/eval-matrix.test.ts`、`tests/task-preflight.test.ts`、`tests/role-session-*.test.ts`、`tests/scheduler-*.test.ts`、`tests/progress.test.ts`。
- 历史与本批冻结任务产物：`docs/engineering/{plans,review,ledger,experience,audit}/**`、`FIX-CI-01`、`PF-CI-REPAIR-01`、本对 v2 任务包/书、审计产物、`.git/**`、`.worktrees/**`。

## Non-goals

- 严禁降低 `88 / 68 / 94` 覆盖率阈值，严禁删除、跳过或弱化 `tests/fixed-layout-custody.test.ts` 中任何一条校验（含 2 条规划输入检查与 7 项 1 字节篡改/省略负例）。
- 严禁将 `MIGRATED_TEST_SHA256` 改为运行时动态计算，严禁修改不可变历史任务包与 manifest。
- 严禁修改 `tests/fixed-layout-custody.test.ts` 之外的任何无关历史测试或源码，不新增依赖、不联网、不合入 `main`/gate/push。

## Technical details & stopping points

1. **`tests/fixed-layout-custody.test.ts` 精确最小同步点（第 740–751 行与第 1122–1125 行）**：
   - 第 741–744 行 `HISTORICAL_TEST_SHA256`（锁死不可变历史输入值，**不修改原两条**，仅新增 `src/core/fixed-layout.ts` 历史值）：
     - `'src/core/fixed-layout.ts': '53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a'`
     - `'tests/fixed-layout.test.ts': '8e271525de24c51847e76001c96b2c6e60a0f0c829d47152bc526cee70cd5ac1'`（原样保留）
     - `'tests/fixed-layout-init.test.ts': 'b047936964ce30d14dcbeae297c0ca34daa08b47f9e34dec3a561f619d9bc6ea'`（原样保留）
   - 第 747–750 行 `MIGRATED_TEST_SHA256`（静态已审新值，**绝不运行时动态刷新**）：
     - `'src/core/fixed-layout.ts': 'd6534bf6010664475ce718399a685d12976d1e8a0792c10cb3df7b2de6aa6c2e'`（新增，对应 `a21708f7` 实际 SHA）
     - `'tests/fixed-layout.test.ts': '55c8de458876fc2d0b8456b17bf8ca96de116382110b76c2aa9667e89b9f9612'`（更新，对应 `a21708f7` 实际 SHA）
     - `'tests/fixed-layout-init.test.ts': 'd6c8aab7520778dcafb80ed81d69d9a1d82823ba1a07bbe3b87090affcbc3365'`（原样保留）
   - 第 1123 行可同步补充 `assert.equal(m01.finalSourceDigests['src/core/fixed-layout.ts'], HISTORICAL_TEST_SHA256['src/core/fixed-layout.ts']);` 保持历史清单锚定；第 911–921 行与第 1128–1136 行循环逻辑自动复用上述两张表，其余 4 份历史输入仍走 `else` 严格原始校验，7 项 1 字节篡改与省略负例全部原样生效！
2. **双段血缘与 `delivery check` 口径**：
   - Phase 1 改动（7 文件，含 `docs/RUNBOOK.md`）已提交在 `a21708f7`，lead 已将 v2 修订提交在其上形成 `S_CI_R1`；
   - builder 在 `D_CI` 的回执 `## 变更文件` 中列出整任务全部实际改动文件（Phase 1 的 7 文件 + Phase 2 的 `tests/fixed-layout-custody.test.ts` + 证据目录 + 本回执）；
   - 对 `--base=${PF_CI_S_R1_OID:?}` 运行 `delivery check`：Phase 2 改动全声明（0 error），`docs/RUNBOOK.md` 满足 `DOC-01`（0 error），Phase 1 7 文件仅产生预期的非阻断 `CR-12` warning，总体 exit 0。
3. **硬停止点**：
   - 若独占运行 `npm run test:coverage`（含 `--test-coverage-include='src/**'`）实测仍低于 `88 / 68 / 94`，立即停报 lead，严禁降低阈值；
   - 如再发现需要改动除这 10 类 `allowed_paths` 之外的任何文件（或需再次改动 `src/core/fixed-layout.ts`/`tests/fixed-layout.test.ts` 导致 SHA 变化），立即停报 lead，严禁自行扩权。

## Work items

### C1. 先红后绿复现与配套 `tests/fixed-layout-custody.test.ts` 最小静态哈希同步

留存 Phase 1 跨版本/跨节点路径先红后绿原件，并在 `S_CI_R1` 上先跑 `node --test tests/fixed-layout-custody.test.ts` 落仓首红日志（exit 1，2 fail）；随后仅同步 `HISTORICAL_TEST_SHA256` 与 `MIGRATED_TEST_SHA256` 两处静态值，重跑 4 份相关测试转绿（exit 0，日志落仓）。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C1-red-green-and-portability.md`

### C2. 确认 CI workflow、覆盖率统计范围与 RUNBOOK 零漂移

核对 `.github/workflows/ci.yml`、`package.json`（88/68/94 阈值零下降）与 `docs/RUNBOOK.md` 与 `a21708f7` 一致且合规。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C2-ci-workflow-and-coverage-config.md`

### C3. 离线 workflow 等价命令与 OP-008 独占 `npm run test:coverage` 实测达标

在独占窗口运行 `npm run typecheck`、OP-008 独占 `/usr/bin/time -p npm run test:coverage`（pre/mid/post `ps` 采样，实证 `src/**` 满足 `>=88 / >=68 / >=94` 且 0 fail）、`npm run docs:check`、`npm run build`（clean）；联网 `deps:check` 与远端 CI 记为未验证。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C3-workflow-equivalent-and-coverage.md`

### C4. 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

在 lead 独占授时窗口内按 OP-008 做 pre / mid / post `ps` 采样并独占运行 `/usr/bin/time -p npm run check`，取得真实 exit 0（全部测试通过，零失败、零取消、零跳过，含全量 custody 测试），日志与采样落仓。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C4-exclusive-full-check.md`

### C5. 10 类极窄写集、机械自检、十节回执与本地交付提交

核对双段 diff 并集严格仅含 10 类允许路径，`git diff --check ${PF_CI_S_R1_OID:?}` 与 4 项机械自检（含 DOC-01）全 exit 0；十节回执如实写明真实 GitHub Actions 与在线 `deps:check` 留待 lead 推送后核验，仅标 `READY_FOR_REVIEW`，本地提交 `D_CI`。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | Phase 1 与 Phase 2（custody 2 fail）均留存先红（exit 1）→ 静态同步 `HISTORICAL_TEST_SHA256`/`MIGRATED_TEST_SHA256`（`d6534bf6...`/`55c8de45...`）后 4 份测试全绿（exit 0），零断言弱化与零历史文件改动 | docs/engineering/evidence/PF-CI-REPAIR-02/C1-red-green-and-portability.md |
| C2 | `.github/workflows/ci.yml`、`package.json`（`--test-coverage-include='src/**'` 且 `88/68/94` 不变）与 `docs/RUNBOOK.md` 第 7、9 节准确合规且无额外漂移 | docs/engineering/evidence/PF-CI-REPAIR-02/C2-ci-workflow-and-coverage-config.md |
| C3 | `npm run typecheck`、OP-008 独占 `npm run test:coverage`（实证 `src/**` 达到 `>=88 / >=68 / >=94` 且 0 fail、不含 `scripts/` 与 `/tmp/`）、`npm run docs:check`、`npm run build`（clean）全 exit 0；联网 `deps:check` 如实记未验 | docs/engineering/evidence/PF-CI-REPAIR-02/C3-workflow-equivalent-and-coverage.md |
| C4 | 干净树 OP-008 独占完整 `npm run check`（pre/mid/post `ps` 采样）真实 exit 0（零失败/零取消/零跳过，含全量 custody 测试），日志落仓 | docs/engineering/evidence/PF-CI-REPAIR-02/C4-exclusive-full-check.md |
| C5 | 双段写集严格落于 10 类允许路径，`git diff --check` 与 4 项机械自检（`--base=${PF_CI_S_R1_OID:?}`，含 DOC-01）全 exit 0，十节回执如实列未验并仅标 `READY_FOR_REVIEW`，本地提交 `D_CI` 不碰 main/gate/push | docs/engineering/evidence/PF-CI-REPAIR-02/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: Phase 2 仅改 `tests/fixed-layout-custody.test.ts`、本任务证据目录与回执；整任务并集严格限于 10 类 `allowed_paths`，绝不碰不可变 `PF-LAYOUT-03.task.json`/`PF-LAYOUT-01/manifest.json` 或其它测试/源码。
- Transactions and side effects: `npm run build` 仅写 gitignored `dist/`，跑后复核 `git status --porcelain` clean；全程离线零外网请求。
- Idempotency and concurrency: `npm run test:coverage` 与 `npm run check` 严格串行独占，均按 OP-008 保留 pre/mid/post `ps` 采样。
- Rejection paths: 缺 lead 绑定 `${PF_CI_S_R1_OID:?}` / `${PF_CI_WORKTREE:?}`、`src/**` 覆盖率低于 `88/68/94`、或再发现需改越界文件，立即停报 lead。
- Red lines: 不降覆盖率阈值、不删弱/跳过 custody 断言、不动态刷新哈希、不联网、不自称 `ACCEPTED`。

## Experience

### Search record

2026-12-25 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + `src/core/fixed-layout.ts` + 测试；auditor + `docs/engineering/tasks` + 证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-006；拒绝 L-001、OP-003、OP-009、OP-012。

### OP-008 (hit: operator; path ts; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C3 的 `npm run test:coverage` 与 C4 的 `npm run check` 均需独占串行执行并留存 pre/mid/post `ps` 采样日志。
- Evidence: operator ledger OP-008；2026-12-25 `lesson suggest --include-kit --role=builder --path=src/core/fixed-layout.ts --tag=测试 --limit=6 --json`

### OP-006 (hit: operator; tag 证据)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: `docs/RUNBOOK.md` 已在候选 `a21708f7` 落盘，回执 `## 变更文件` 须继续包含该路径以通过 DOC-01。
- Evidence: operator ledger OP-006；2026-12-25 `lesson suggest --include-kit --role=auditor --path=docs/engineering/tasks --tag=证据 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本任务不新增跨入口分叉逻辑。
- OP-003: linked worktree git hooks 安装路径经验；本任务不改动 git hooks。
- OP-009: 封存临时锁删除顺序经验；本任务不改动封存逻辑。
- OP-012: 预算 reserve/begin 生命周期经验；本任务不改动预算闸。

## Document impact

- Update:
  - `docs/RUNBOOK.md`
- Note: `docs/RUNBOOK.md` 第 7、9 节已在阶段候选 `a21708f7` 完成同步；本 v2 范围修订仅新增 `tests/fixed-layout-custody.test.ts` 静态哈希同步，不新增其它文档修改（回执 `## 变更文件` 仍须保留 `docs/RUNBOOK.md` 以满足 DOC-01）。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁降低 `package.json` 的 `88 / 68 / 94` 覆盖率阈值，严禁删除、跳过或弱化 `tests/fixed-layout-custody.test.ts` 或任何其它测试断言。
- [ ] 严禁把 `MIGRATED_TEST_SHA256` 改为运行时动态读取，严禁修改 `PF-LAYOUT-03.task.json`、`任务书-PF-LAYOUT-03.md`、`PF-LAYOUT-01/manifest.json`、`PF-LAYOUT-02/manifest.json`。
- [ ] 严禁修改 `tests/fixed-layout-custody.test.ts` 之外的任何无关历史测试、源码、`package-lock.json` 或 `docs/DESIGN.md`。
- [ ] 严禁将 `dist/` 纳入 git 提交，严禁离线联网或伪称远端 GitHub Actions 已变绿。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交 `D_CI`；不自称 `ACCEPTED`、不碰 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3400

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`npm run build`（验证 `dist/build-info.json` 与工作树 clean）、`git diff --check ${PF_CI_S_R1_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_CI_S_R1_OID:?}`（核 DOC-01）。
- Unit/integration: Phase 1 3 份跨版本/路径先红后绿原件 + Phase 2 `tests/fixed-layout-custody.test.ts` 先红（exit 1，2 fail）→ 静态同步后 4 份测试全绿（exit 0）；OP-008 独占 `npm run test:coverage`（实证 `src/**` 满足 `>=88 / >=68 / >=94` 且 0 fail）；OP-008 独占完整 `npm run check`（真实 exit 0）。
- Negative cases: custody 7 项输入逐字节篡改（`input-sha-mismatch`）与省略（`input-missing`）负例全部保留通过；不可变历史锚点 `PF-LAYOUT-03.task.json` 与 `PF-LAYOUT-01/manifest.json` 零改动。
- Unverified: 真实 GitHub Actions `macos-latest` workflow 跑通及联网 `npm run deps:check`（须由 lead 合入推送后用 `gh run view` 验证真绿，若仍红继续返修）。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: v2 仅在已落盘的 `a21708f7` 基础上做 `tests/fixed-layout-custody.test.ts` 最小静态哈希同步 + 独占 `test:coverage`/`build`/`check`。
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
- question: 是否批准 `PF-CI-REPAIR-02` 范围修订（v1 → v2，连同 `CI-REPAIR-02-SCOPE-AMENDMENT.md` 与配套 `PF-CI-REPAIR-02-AUD` v2），在候选 `a21708f7` 之上提交形成 `S_CI_R1` 后授权 builder 做最小 custody 静态哈希同步？
- options: A（批准 v2 修订并冻结 `S_CI_R1`，授权 builder 仅做两处静态哈希同步并完成独占覆盖率与全量 check，随后派 `PF-CI-REPAIR-02-AUD` v2 独立只读审计）/ B（退回重新审视 `src/core/fixed-layout.ts` 修复方式后再签收）
- recommendation: A：`a21708f7` 中 `src/core/fixed-layout.ts` 仅增 1 行兼容 Git >=2.45+，通过既有 `HISTORICAL_TEST_SHA256`/`MIGRATED_TEST_SHA256` 静态同步两处 SHA-256 既不弱化历史锚点也不扩权污染其它文件。
- consequence: 批准仅扩权 `tests/fixed-layout-custody.test.ts` 做静态哈希同步；不降低 `88/68/94` 阈值，不替代独立审计或推送后 `gh run view` 远端真绿确认。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（custody 先红后绿与静态哈希同步）

- 判据：C1
- 执行角色：builder（先在 `S_CI_R1` 未改 `tests/fixed-layout-custody.test.ts` 前跑首红，再同步两处静态 SHA-256 跑转绿）
- 工具：文件编辑、`node --test`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：`tests/fixed-layout-custody.test.ts`、`src/core/fixed-layout.ts`（SHA `d6534bf6...`）、`tests/fixed-layout.test.ts`（SHA `55c8de45...`）
- 精确命令或发现方法：未改 custody 前跑 `node --test tests/fixed-layout-custody.test.ts` 落仓首红日志（exit 1，2 fail）→ 仅更新 `HISTORICAL_TEST_SHA256` 与 `MIGRATED_TEST_SHA256` 后跑 `node --test tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts tests/agent-runs.test.ts tests/role-view-wiring.test.ts` 落仓转绿日志（exit 0）；同时汇入 Phase 1 先红后绿原件
- 预期退出码：首红 exit 1；修复后 exit 0
- 关键输出：首红命中 2 条 SHA 失配，转绿后 4 份测试全绿零失败
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C1-red-green-and-portability.md`
- 失败时如何记/停：如发现需改任何其它文件或 SHA 再次变化立即停报 lead

### C2 执行路线（`ci.yml`、`package.json` 与 `RUNBOOK.md` 核对）

- 判据：C2
- 执行角色：builder
- 工具：`git diff`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：`a561b5fc` 与当前工作树
- 精确命令或发现方法：`git diff a561b5fcf509dc3b0b2b52840907a01df9f4ccf3 -- .github/workflows/ci.yml package.json docs/RUNBOOK.md`
- 预期退出码：exit 0
- 关键输出：`macos-latest`、`timeout-minutes: 30`、`fetch-depth: 0`、`workflow_dispatch:`、`--test-coverage-include='src/**'`、`88/68/94` 阈值零下降、`RUNBOOK.md` 第 7/9 节同步准确
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C2-ci-workflow-and-coverage-config.md`
- 失败时如何记/停：配置偏离合同立即修正

### C3 执行路线（离线 workflow 等价命令与 OP-008 独占 `npm run test:coverage`）

- 判据：C3
- 执行角色：builder（获 lead 独占授时后）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：完成 C1 的工作树
- 精确命令或发现方法：`npm run typecheck` → OP-008 pre `ps` 采样 + 独占 `/usr/bin/time -p npm run test:coverage`（周期 mid 采样）+ post `ps` 采样 → `npm run docs:check` → `npm run build` → `ls -la dist/build-info.json` 与 `git status --porcelain`（须为空）
- 预期退出码：全部 exit 0
- 关键输出：`all files` 实测 `line >= 88%`、`branch >= 68%`、`functions >= 94%` 且 0 fail、报表不含 `scripts/` 与 `/tmp/`；`docs:check` 与 `build` exit 0 且工作树 clean
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C3-workflow-equivalent-and-coverage.md`
- 失败时如何记/停：若 `src/**` 覆盖率仍低于 `88/68/94` 立即停报 lead，严禁降低阈值

### C4 执行路线（干净树 OP-008 独占完整 `npm run check`）

- 判据：C4
- 执行角色：builder（获 lead 独占授时后）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：通过 C3 的工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（零外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（周期 mid 采样）→ post `ps` 采样；全量日志与采样落仓
- 预期退出码：真实 exit 0（零失败、零取消、零跳过）
- 关键输出：总测试数、通过数、零失败、耗时与采样汇总
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C4-exclusive-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（10 类写集、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_CI_S_R1_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check "${PF_CI_S_R1_OID:?}"`、`git -c core.quotePath=false diff --name-status --no-renames "${PF_CI_S_R1_OID:?}"`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-02.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-02.md --base="${PF_CI_S_R1_OID:?}" --json`；全通后于 `pf-ci-repair-02` 本地提交 `D_CI`
- 预期退出码：全部 exit 0
- 关键输出：双段写集严格落于 10 类允许路径、0 error（含 DOC-01）、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CI-REPAIR-02.md
- Hand off: commit locally on branch `pf-ci-repair-02` (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against the lead-frozen v2 baseline `${PF_CI_S_R1_OID:?}` (receipt `## 变更文件` lists all actual files changed across Phase 1 `a561b5fc..a21708f7` + Phase 2 `S_CI_R1..D_CI`, including `docs/RUNBOOK.md` and `tests/fixed-layout-custody.test.ts`)
- Post-merge real CI closure (lead responsibility): after independent audit acceptance and `flow push`, lead MUST verify the real GitHub Actions `ci.yml` run via `gh run view <run-id>` until `conclusion: success`; if remote CI still fails, open a minimal rework package instead of closing early
- Report back: delivery commit `D_CI` OID, changed files, exact commands and exit codes, actual `src/**` coverage numbers, unverified items (real GitHub Actions run + online `deps:check`), deviations
