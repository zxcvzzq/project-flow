---
title: Task Brief - PF-CI-REPAIR-02
doc_type: task_brief
status: prepared
owner: builder-ci-repair-02
last_verified: 2026-12-25
verified_against: 9290b9b828ee4323950e2c67f68c80fb62cfe26c
plan_version: 1
authoring:
  seat: agy neon xhigh
  output_ref: agy-neon-xhigh/PF-CI-REPAIR-02/v1
  content_sha256: e1605d3dd82af8c329a500a4bfeec14245de51c26c9577d4482764cb7be03cb5
  waiver_approval_ref: owner-session-2026-12-23-planner-agy-neon-xhigh (负责人2026-12-23会话指示改用 agy neon xhigh 做 planner)
  waiver_substitute: agy neon xhigh
---

# Task Brief: PF-CI-REPAIR-02 · 修复 GitHub Actions CI 配置、覆盖率范围与跨版本兼容

## Task facts

- Task ID: `PF-CI-REPAIR-02`（待 lead 审签迁入并冻结基线 `S_CI`）
- Role: `builder`（可写，严格限于 9 类 `allowed_paths`；与独立只读审计 `PF-CI-REPAIR-02-AUD` 同批起草审签）
- Risk / Review level: `L2` / `L2`
- Reviewer: `lead`
- Read only: `false`
- Drafting observation baseline on `main`: `9290b9b828ee4323950e2c67f68c80fb62cfe26c`（`tree` = `91a118afa66437ab7576a2ff82df2af55e11f37c`，clean）
- **实际施工基线 `${PF_CI_S_OID:?}`（`S_CI`）与独立干净工作树 `${PF_CI_WORKTREE:?}` 由 lead 派工时绑定并错开其它独占门禁授时；本任务书不编造 SHA**。

## Role card

- Source: `skills/project-flow-builder/SKILL.md`（builder 角色：严格在 9 类 `allowed_paths` 内按先红后绿实施最小修复、落仓原始日志与十节 `READY_FOR_REVIEW` 回执；严禁降覆盖率阈值、严禁弱化断言、不联网、不碰 `main`/gate/push）。

## Objective

关闭 GitHub Actions CI 连续红灯（实证基线 run `51508027677`：2695 tests / 36 fail + `test:coverage` 报 45.59% 行 / 57.24% 函数低于 88/68/94 阈值），按经实证核实的**组合方案 C** 实施最小且诚实的修复：
1. **对齐原生支持宿主并拉全历史（`.github/workflows/ci.yml`）**：切至 `macos-latest`（匹配 `src/core/role-session-ledger.ts:44` 声明的唯一原生环境 macOS APFS，零跳过 16 条 APFS 账本 + 1 条大小写绕过 + 2 条 inode/stat 组测试，单次执行从 23 分钟降至 ~3–5 分钟），设置 `timeout-minutes: 30` 防异常挂起，`actions/checkout@v4` 显式加 `fetch-depth: 0`（关闭 11 条 `eval-matrix` + 1 条 `task-preflight` 浅克隆失败），增加 `workflow_dispatch:` 方便 lead 分支/手动触发。
2. **修复覆盖率统计范围而不降阈值（`package.json`）**：在 `scripts["test:coverage"]` 补充 `--test-coverage-include='src/**'`，保留 `--test-coverage-exclude='tests/**'` 与原 `88 / 68 / 94` 阈值不变，消除 `scripts/c2-native-harness.mjs?*` 约 65 次查询串动态 import、`docs/**` 与 `/tmp/flow-run-*/fake-*.cjs` 对 `all files` 的虚假稀释。
3. **关闭即使在 `macos-latest` 仍会必红的 3 条跨环境缺陷（`src/core/fixed-layout.ts` + 3 份测试）**：
   - 新版 Git（>= 2.45 / 2.56.1）对无效 `.git` gitfile 报错改为 `fatal: gitfile does not point to a valid repository: <path>/.git`：`src/core/fixed-layout.ts:3210` 补充该子串归入 `NOT_A_REPOSITORY`，`tests/fixed-layout.test.ts` 与 `tests/agent-runs.test.ts` 补齐先红后绿用例；
   - `tests/role-view-wiring.test.ts:488` 的 `BASELINE_RUN_DRY_RUN_SHA256` 绑定了 `/usr/local/bin/node`，在 GitHub `hostedtoolcache` 路径下必红：保留常量与 `explicit.stdout === base.stdout` 不变，仅在哈希前先断言 `base.stdout` 包含 rendered `process.execPath` 再把该路径归一化为 `'/usr/local/bin/node'`，并补对照用例复现原 CI 哈希 `5ad57265...`。
4. **最小文档同步（`docs/RUNBOOK.md`）**：仅更新第 7、9 节的覆盖率统计范围与 CI runner/超时期/计费说明。

## Allowed paths

- `.github/workflows/ci.yml`（runner `macos-latest`、`timeout-minutes: 30`、`fetch-depth: 0`、`workflow_dispatch:`）
- `package.json`（仅 `scripts["test:coverage"]` 增加 `--test-coverage-include='src/**'`，阈值保持 `88/68/94`）
- `src/core/fixed-layout.ts`（唯一允许修改的源码文件：第 3210 行补充 `gitfile does not point to a valid repository` 分类）
- `tests/fixed-layout.test.ts`（增补 Git <=2.44 与 Git >=2.45 gitfile probe double 回归）
- `tests/agent-runs.test.ts`（第 479 行正则兼容新旧 Git gitfile 报错文案 + 增补新版 Git fake-git shim fail-closed 回归）
- `tests/role-view-wiring.test.ts`（第 477–492 行归一化 rendered `process.execPath` 后比对 `BASELINE_RUN_DRY_RUN_SHA256` + 增补 hostedtoolcache 路径对照回归）
- `docs/RUNBOOK.md`（仅最小同步第 7、9 节，对应 `doc_impact.update`）
- `docs/engineering/evidence/PF-CI-REPAIR-02/**`（本任务证据与全部原始日志）
- `docs/engineering/tasks/交付-PF-CI-REPAIR-02.md`（本任务十节回执）

## Forbidden paths

- 其它配置与锁文件：`package-lock.json`、`tsconfig*.json`、`.nvmrc`、`.flow.json`、`gate.json`、`models*.json`、`README.md`、`docs/DESIGN.md`、`docs/kit/**`。
- 其它源码、插件与测试：`src/cli.ts`、`src/commands/**`、`src/tools/**`、`src/core/scheduler*.ts`、`src/core/progress.ts`、`src/core/agent-runs.ts`、`src/core/role-session-ledger.ts`、`src/core/role-session-resume-port.ts`、`src/core/completion-evidence-sink.ts`、`dsh-pf-route-config/**`、`plugin/**`、`skills/**`、`scripts/**`、`tests/c2-native-observer.test.ts`、`tests/fixed-layout-custody.test.ts`、`tests/fixed-layout-init.test.ts`、`tests/project-status.test.ts`、`tests/eval-matrix.test.ts`、`tests/task-preflight.test.ts`、`tests/role-session-*.test.ts`、`tests/scheduler-*.test.ts`、`tests/progress.test.ts`。
- 历史与其它任务产物：`docs/engineering/{plans,review,ledger,experience,audit}/**`、`FIX-CI-01`、`PF-CI-REPAIR-01`、本对任务包/书、审计产物、`.git/**`、`.worktrees/**`。

## Non-goals

- 严禁降低 `88 / 68 / 94` 覆盖率阈值，严禁删除、跳过或弱化任何既有测试断言。
- 不修改 `src/core/role-session-ledger.ts`、调度器、进度面板、`dsh-pf-route-config/**` 或与 CI 无关的模块，不做跨 Linux/Windows 全局重构。
- 不修改历史快照 `docs/DESIGN.md` 或 `docs/engineering/audit/evidence.json`，不新增任何依赖，不在 CI 引入 `gate` 或 secrets。
- 不在离线阶段联网执行 `npm audit` 或 `gh` 推送，不合入 `main`、不跑 `gate` 或 `push`。

## Technical details & stopping points

1. **`.github/workflows/ci.yml` 目标形态**：
   - `on:` 保留 `push: { branches: [main] }`、`pull_request:`，新增 `workflow_dispatch:`；
   - `permissions: { contents: read }` 与 `concurrency` 保持不变；
   - `jobs.check`: `runs-on: macos-latest`、`timeout-minutes: 30`；
   - `actions/checkout@v4` 增加 `with: { fetch-depth: 0 }`；
   - 保持 `actions/setup-node@v4`（`node-version-file: .nvmrc`、`cache: npm`）与 6 个 `run` 步骤（`npm ci` → `npm run typecheck` → `npm run test:coverage` → `npm run docs:check` → `npm run deps:check` → `npm run build`）不变。
2. **`package.json` `scripts["test:coverage"]` 精确改动**：
   - 改为：`node --test --experimental-test-coverage --test-coverage-include='src/**' --test-coverage-exclude='tests/**' --test-coverage-lines=88 --test-coverage-branches=68 --test-coverage-functions=94 tests/*.test.ts`
   - 禁止修改 `package.json` 的任何其它键或修改 `package-lock.json`。
3. **3 项跨环境源码/测试精确改动**：
   - `src/core/fixed-layout.ts:3210`：将 `if (combined.includes('not a git repository') || combined.includes('invalid gitfile') || combined.includes('not a gitfile'))` 扩展为同时包含 `|| combined.includes('gitfile does not point to a valid repository')`。
   - `tests/fixed-layout.test.ts`：在 C5 测试中保留既有真实 `corrupt-pointer` 断言，并借助同测试内既有的 `fault(...)` / `probe` double 明确测试 Git <=2.44（`fatal: not a git repository: /nonexistent/...`）与 Git >=2.45（`fatal: gitfile does not point to a valid repository: /tmp/.../.git`）均分类为 `NOT_A_REPOSITORY`。
   - `tests/agent-runs.test.ts`：第 479 行改为 `/not a git repository: \/nonexistent|gitfile does not point to a valid repository/`；同时增补独立 fake-git shim 用例输出 `fatal: gitfile does not point to a valid repository: ${dir}/.git`（exit 128），断言 `runnerLedgerPaths` 与 `readAgentRunRecords` 均走 `assertProbeFailure` fail-closed 且零账本文件落地。
   - `tests/role-view-wiring.test.ts`：第 477–492 行保留 `BASELINE_RUN_DRY_RUN_SHA256 = '0dbb9585854a16dcc621736b1463f61897d53879f095cdabcc3f9dd5a9cc76c4'` 与 `assert.equal(explicit.stdout, base.stdout)` 不变；定义最小渲染归一化函数（按 `src/commands/run.ts` 的 `shellQuote` 规则把 rendered `execPath`——无空格按原串、含特殊字符按单引号包裹——先断言存在于 `base.stdout` 中，再精确替换为 `'/usr/local/bin/node'` 后比对 `BASELINE_RUN_DRY_RUN_SHA256`）；并新增对照子断言：用 `/opt/hostedtoolcache/node/24.24.0/x64/bin/node` 作为 `models.json` 命令运行 `--dry-run`，验证原始输出 SHA-256 精确等于 CI 实测值 `5ad57265095f9816c0e433a693b0423b4ce8e957c3d321c7fdfdc4461c66ac72`，且经同一归一化后仍精确匹配 `BASELINE_RUN_DRY_RUN_SHA256`。
4. **`npm run build` 与 `npm run deps:check` 离线操作边界**：
   - `npm run build` 会生成 gitignored 的 `dist/`（含 `dist/build-info.json`）；运行后须验证 `git status --porcelain` 仍为空（clean），不得把 `dist/` 加入 git；
   - `npm run deps:check` 内含联网 `npm audit --omit=dev` 与 `npm outdated`；离线施工时不连外网，核对 `package.json` 无 `dependencies` 且 `package-lock.json` 零改动，并将在线 `deps:check` 与真实 GitHub Actions `macos-latest` 运行明确记入 `## 未验证`。
5. **硬停止点**：
   - 若独占运行 `npm run test:coverage`（含 `--test-coverage-include='src/**'`）后 `all files` 仍低于 `88 / 68 / 94`，**立即停止并向 lead 汇报真实覆盖率表与缺口文件**，绝不自行下调阈值；
   - 若发现仍需改动 `allowed_paths` 以外文件，立即停报 lead，绝不扩权。

## Work items

### C1. 先红后绿复现与新版 Git / 节点路径最小修复

先仅向 `tests/fixed-layout.test.ts`、`tests/agent-runs.test.ts`、`tests/role-view-wiring.test.ts` 写入覆盖新版 Git `gitfile does not point to a valid repository` 与 hostedtoolcache 节点路径的新回归并运行落仓首红（exit 1）；随后仅改 `src/core/fixed-layout.ts:3210` 及测试归一化逻辑，重跑同 3 份测试落仓转绿（exit 0）。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C1-red-green-and-portability.md`

### C2. CI workflow、覆盖率统计范围与 RUNBOOK 最小同步

按要求更新 `.github/workflows/ci.yml`（`macos-latest`、`timeout-minutes: 30`、`fetch-depth: 0`、`workflow_dispatch:`）、`package.json`（仅 `test:coverage` 加 `--test-coverage-include='src/**'`，保持 `88/68/94`）与 `docs/RUNBOOK.md` 第 7、9 节。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C2-ci-workflow-and-coverage-config.md`

### C3. 离线 workflow 等价命令与 OP-008 独占 `npm run test:coverage` 实测达标

在独占窗口运行 `npm run typecheck`、`/usr/bin/time -p npm run test:coverage`（pre/mid/post `ps` 采样，实证 `src/**` 满足 `>=88 / >=68 / >=94` 且 0 fail）、`npm run docs:check`、`npm run build`（验证 `dist/build-info.json` 与工作树 clean）；核对 0 生产依赖并记录联网 `deps:check` / 真实 CI 为未验证。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C3-workflow-equivalent-and-coverage.md`

### C4. 干净工作树 OP-008 独占完整 `npm run check` 真实 exit 0

在 lead 授时确认无外部并发门禁后，按 OP-008 做 pre / mid / post `ps` 采样并独占运行 `/usr/bin/time -p npm run check`，取得真实 exit 0（零失败、零取消、零跳过），日志与采样落仓。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C4-exclusive-full-check.md`

### C5. 极窄写集、机械自检、十节回执与本地交付提交

核对相对 `${PF_CI_S_OID:?}` 仅含 9 类允许路径，`git diff --check` 与 4 项机械自检（含 DOC-01）全 exit 0；十节回执如实写明真实 GitHub Actions 与在线 `deps:check` 留待 lead 推送后核验，仅标 `READY_FOR_REVIEW`，本地提交 `D_CI`，不碰 `main`/gate/push。

- Evidence: `docs/engineering/evidence/PF-CI-REPAIR-02/C5-scope-and-delivery.md`

## Acceptance criteria

| ID | Observable outcome | Evidence |
|---|---|---|
| C1 | 新版 Git gitfile 报错与 hostedtoolcache 节点路径回归先红（exit 1）→ 仅改 `src/core/fixed-layout.ts:3210` 及 3 份测试后转绿（exit 0），零弱化断言，日志落仓 | docs/engineering/evidence/PF-CI-REPAIR-02/C1-red-green-and-portability.md |
| C2 | `.github/workflows/ci.yml` 切 `macos-latest` + `timeout-minutes: 30` + `fetch-depth: 0` + `workflow_dispatch:`；`package.json` 仅给 `test:coverage` 加 `--test-coverage-include='src/**'` 且维持 `88/68/94`；`docs/RUNBOOK.md` 第 7、9 节最小同步 | docs/engineering/evidence/PF-CI-REPAIR-02/C2-ci-workflow-and-coverage-config.md |
| C3 | `npm run typecheck`、OP-008 独占 `npm run test:coverage`（实证 `src/**` 达到 `>=88 / >=68 / >=94` 且 0 fail、不含 `scripts/` 与 `/tmp/`）、`npm run docs:check`、`npm run build`（clean）全 exit 0；联网 `deps:check` 如实记未验 | docs/engineering/evidence/PF-CI-REPAIR-02/C3-workflow-equivalent-and-coverage.md |
| C4 | 干净树 OP-008 独占完整 `npm run check`（pre/mid/post `ps` 采样）真实 exit 0（零失败/零取消/零跳过），日志落仓 | docs/engineering/evidence/PF-CI-REPAIR-02/C4-exclusive-full-check.md |
| C5 | 写集严格仅 9 类允许路径（含 `docs/RUNBOOK.md` 满足 DOC-01），`git diff --check` 与 4 项机械自检全 exit 0，十节回执如实列未验并仅标 `READY_FOR_REVIEW`，本地提交 `D_CI` 不碰 main/gate/push | docs/engineering/evidence/PF-CI-REPAIR-02/C5-scope-and-delivery.md |

## Pre-work self-check

Answer every item before starting; do not leave blanks:

- Scope and permissions: 仅改 `.github/workflows/ci.yml`、`package.json`、`src/core/fixed-layout.ts`、`tests/fixed-layout.test.ts`、`tests/agent-runs.test.ts`、`tests/role-view-wiring.test.ts`、`docs/RUNBOOK.md`、本任务证据目录与回执；绝不碰 scheduler/progress/panel/`package-lock.json` 或其它测试。
- Transactions and side effects: `npm run build` 产物仅写 gitignored `dist/`，跑后复核 `git status --porcelain` clean；全程离线零外网请求。
- Idempotency and concurrency: `npm run test:coverage` 与 `npm run check` 严格串行独占，均按 OP-008 保留 pre/mid/post `ps` 采样。
- Rejection paths: 缺 lead 绑定 `${PF_CI_S_OID:?}` / `${PF_CI_WORKTREE:?}`、`src/**` 覆盖率实测仍低于 `88/68/94`、或发现需改越界文件，立即停报 lead。
- Red lines: 不降覆盖率阈值、不删弱断言、不把 `gate`/secrets 放入 CI、不联网、不自称 `ACCEPTED` 或宣称远端 CI 已绿。

## Experience

### Search record

2026-12-25 在仓库根只读执行三源 `lesson suggest --include-kit`（builder + src/core/fixed-layout.ts + 测试；auditor + docs/engineering/tasks + 证据；均 exit 0）：operator.state=ok（entries=12），project 命中 L-001，kit.state=unavailable（`/Applications/My_everything/dsh/多Agent动态并行工程启动包/06-通用经验` 不存在，未检索，不称无匹配）。选入 OP-008、OP-006；拒绝 L-001、OP-003、OP-009、OP-012。

### OP-008 (hit: operator; path ts; tag 测试)

- Rule: 全量测试门禁必须在独占且无重复进程的负载环境下运行；每次只保留一个全量 check 进程，其余会话先等待或分时复跑，失败时先核对并发进程再归因代码
- Why: C3 的 `npm run test:coverage` 与 C4 的 `npm run check` 均需独占串行执行并留存 pre/mid/post `ps` 采样日志。
- Evidence: operator ledger OP-008；2026-12-25 `lesson suggest --include-kit --role=builder --path=src/core/fixed-layout.ts --tag=测试 --limit=6 --json`

### OP-006 (hit: operator; tag 证据)

- Rule: 把文档影响做成任务包里的可选可校验声明（路径列表或一句不更新理由），任务书固定展示、回执做“声明 ↔ 实际变更文件”的交叉核对；缺失声明只提醒，声明了却没改才报错。
- Why: 本任务声明更新 `docs/RUNBOOK.md`，须确保实际 diff 与回执 `## 变更文件` 一致以通过 DOC-01。
- Evidence: operator ledger OP-006；2026-12-25 `lesson suggest --include-kit --role=auditor --path=docs/engineering/tasks --tag=证据 --limit=6 --json`

### Rejected

- L-001: 跨入口复用判定经验；本任务不新增跨入口分叉逻辑。
- OP-003: linked worktree git hooks 安装路径经验；本任务不改动 git hooks。
- OP-009: 封存临时锁删除顺序经验；本任务不改动封存逻辑。
- OP-012: 预算 reserve/begin 生命周期经验；本任务不改动预算闸。

## Document impact

- Update:
  - `docs/RUNBOOK.md`
- Note: 仅同步 `docs/RUNBOOK.md` 第 7 节（`test:coverage` 统计范围限定 `src/**`，88/68/94 阈值不变）与第 9 节（CI workflow 运行于 `macos-latest`、`fetch-depth: 0`、`workflow_dispatch`、`timeout-minutes: 30` 及私仓 10× 计费说明）；不改历史快照 `docs/DESIGN.md` 与历史审计基线 `docs/engineering/audit/evidence.json`。

## Red lines

Confirm each line is untouched; stop and report on any hit:

- [ ] 严禁降低 `package.json` 的 `88 / 68 / 94` 覆盖率阈值，严禁删除、跳过或弱化任何既有测试断言。
- [ ] 严禁修改 `package-lock.json`、`docs/DESIGN.md`、`docs/engineering/audit/evidence.json`、scheduler/progress/panel 源码或 `allowed_paths` 之外的任何测试文件。
- [ ] 严禁在 `.github/workflows/ci.yml` 引入 `gate`、写权限或 secrets，严禁将 `dist/` 纳入 git 提交。
- [ ] 严禁在离线阶段联网或伪称远端 GitHub Actions 已变绿，严禁漏留先红后绿与 OP-008 采样原件。
- [ ] 仅交付 `READY_FOR_REVIEW` 本地提交 `D_CI`；不自称 `ACCEPTED`、不碰 `main`、不跑 `gate`/`merge`/`push`。

## Output schema

- Table columns: Criterion | Verdict | Evidence
- Fixed sections: 一句话结果, 变更文件, 逐条判据结论, 验证证据, 未验证, 自决记录, 需要人工复核, 需要决定, 经验系统交付检查, 本次发现
- Status values: READY_FOR_REVIEW, DONE_WITH_UNVERIFIED, BLOCKED
- Word limit: 3200

## Verification plan

- Static checks: `npm run typecheck`、`npm run docs:check`、`npm run build`（验证 `dist/build-info.json` 与工作树 clean）、`git diff --check ${PF_CI_S_OID:?}`、`task validate`、`task preflight`、`receipt check`、`delivery check --base=${PF_CI_S_OID:?}`（核 DOC-01）。
- Unit/integration: 先红（旧实现跑 3 份新增跨版本/跨路径回归 exit 1）→ 后绿（修后同命令 exit 0）；OP-008 独占 `npm run test:coverage`（实证 `src/**` 满足 `>=88 / >=68 / >=94` 且 0 fail）；OP-008 独占完整 `npm run check`（真实 exit 0）。
- Negative cases: Git >=2.45 无效 gitfile 在 `fixed-layout.ts` 归入 fail-closed `NOT_A_REPOSITORY`、在 `agent-runs.ts` 保持 `AgentRunsInputError` 零账本落地；非 `/usr/local/bin/node` 干跑路径复现原 CI 哈希 `5ad57265...` 且归一化后锁定基线字节；`test:coverage` 报表不再含 `scripts/` 与 `/tmp/` 噪音。
- Unverified: 真实 GitHub Actions `macos-latest` workflow 跑通（含真实 Git 2.56+、`fetch-depth: 0`、`setup-node` 与 `npm ci`）及联网 `npm run deps:check`（须由 lead 合并/推送后用 `gh run view` 验证真实绿灯，若仍红继续返修）。

## 派单预算

- Effective minutes: 60
- Extension minutes: 30
- Source: package
- Confidence: high
- Basis: 精确修复 `ci.yml`、`package.json` `test:coverage` include、`fixed-layout.ts` 单行与 3 份测试先红后绿 + `RUNBOOK.md` 同步 + 独占运行 `test:coverage`/`build`/`check`。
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
- question: 是否审签 `PF-CI-REPAIR-02` 与成对独立审计 `PF-CI-REPAIR-02-AUD`（组合方案 C：`macos-latest` + `fetch-depth: 0` + `src/**` 覆盖率统计 + Git >=2.45/节点路径最小修复），迁入正式目录冻结基线 `S_CI` 后派工？
- options: A（审签迁入并冻结 `S_CI` 后派 builder 离线实施，经独立只读审计通过后由 lead 合并推送并用 `gh run view` 验证远端 CI 真绿）/ B（调整 runner 选择或额外纳入其它测试移植后再签收）
- recommendation: A：零降覆盖率阈值、零跳过 19 条安全/APFS 用例、同时修复了在 `macos-latest` 上也会必红的新版 Git/节点路径/覆盖率稀释 3 项硬根因。
- consequence: 签收与离线验收不等于远端 CI 已绿；必须由 lead 在合并推送后通过 `gh run view` 确认 GitHub Actions 真实 `conclusion=success` 方可收口，若仍红继续返修。

待你决定（0 项）

## 起草来源与 Waiver 边界声明

- 本任务包与本任务书由 `agy neon xhigh` 实际起草，**不是 Astra 起草**。依据负责人 2026-12-23 会话明确指示（『之后planner 没有astra了，用agy的neon xhigh做planner吧』），`authoring.waiver` 记录 `approval_ref`、`reason` 与 `substitute: "agy neon xhigh"`（与 `authoring.seat` 逐字一致）。
- **当前能力边界（PF-AUTHOR-01A）**：现行 `validateAuthoring` 仅校验声明形状与包内绑定，不证明外部身份；本对任务包与任务书的 `content_sha256` 为 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 联合摘要；`PF-AUTHOR-01B` 生产来源自动强制仍未实现。

## 逐条判据执行路线（C1–C5）与冻结长输入记录

### C1 执行路线（先红后绿与新版 Git / 节点路径最小修复）

- 判据：C1
- 执行角色：builder（先仅改 3 份测试跑首红，再改 `src/core/fixed-layout.ts:3210` 与测试归一化逻辑跑转绿）
- 工具：文件编辑、`node --test`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：`src/core/fixed-layout.ts`、`tests/fixed-layout.test.ts`、`tests/agent-runs.test.ts`、`tests/role-view-wiring.test.ts`
- 精确命令或发现方法：先仅写入 3 项新回归用例跑 `node --test tests/fixed-layout.test.ts tests/agent-runs.test.ts tests/role-view-wiring.test.ts` 落仓首红日志（exit 1）→ 实施最小修复后重跑同命令落仓转绿日志（exit 0）
- 预期退出码：首红 exit 1；修复后 exit 0
- 关键输出：首红明确命中 `GIT_PROBE_FAILED !== NOT_A_REPOSITORY` 与 `5ad57265... !== 0dbb9585...`，修复后 3 份测试全绿零失败
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C1-red-green-and-portability.md`
- 失败时如何记/停：若发现需改 `allowed_paths` 之外文件立即停报 lead

### C2 执行路线（`ci.yml`、`package.json` 覆盖率范围与 `RUNBOOK.md` 同步）

- 判据：C2
- 执行角色：builder
- 工具：文件编辑、`git diff`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：`.github/workflows/ci.yml`、`package.json`、`docs/RUNBOOK.md`
- 精确命令或发现方法：编辑后运行 `git diff "${PF_CI_S_OID:?}" -- .github/workflows/ci.yml package.json docs/RUNBOOK.md`
- 预期退出码：exit 0
- 关键输出：`macos-latest`、`timeout-minutes: 30`、`fetch-depth: 0`、`workflow_dispatch:`、`--test-coverage-include='src/**'`、`88/68/94` 阈值未变、`RUNBOOK.md` 第 7/9 节同步准确
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C2-ci-workflow-and-coverage-config.md`
- 失败时如何记/停：配置语法或范围有误立即修正

### C3 执行路线（离线 workflow 等价命令与独占 `npm run test:coverage`）

- 判据：C3
- 执行角色：builder（经 lead 授时独占）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：修改后的工作树
- 精确命令或发现方法：`npm run typecheck` → OP-008 pre `ps` 采样 + 独占 `/usr/bin/time -p npm run test:coverage`（周期 mid 采样）+ post `ps` 采样 → `npm run docs:check` → `npm run build` → `ls -la dist/build-info.json` 与 `git status --porcelain`（须为空）
- 预期退出码：全部 exit 0
- 关键输出：`all files` 实测 `line >= 88%`、`branch >= 68%`、`functions >= 94%` 且 0 fail、报表不含 `scripts/` 与 `/tmp/`；`docs:check` 与 `build` exit 0 且工作树 clean
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C3-workflow-equivalent-and-coverage.md`
- 失败时如何记/停：若 `src/**` 覆盖率仍低于 `88/68/94` 立即停报 lead，严禁降低阈值

### C4 执行路线（干净树 OP-008 独占完整 `npm run check`）

- 判据：C4
- 执行角色：builder（经 lead 授时独占）
- 工具：`npm`、`ps`、`git`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：通过 C3 的工作树
- 精确命令或发现方法：按 OP-008 做 pre `ps` 采样（零外部测试进程）→ 独占运行 `/usr/bin/time -p npm run check`（周期 mid 采样）→ post `ps` 采样；全量日志与采样落仓
- 预期退出码：真实 exit 0（零失败、零取消、零跳过）
- 关键输出：总测试数、通过数、零失败、耗时与采样汇总
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C4-exclusive-full-check.md`
- 失败时如何记/停：遇并发等独占重跑；遇真实失败停修并原样留证

### C5 执行路线（极窄写集、机械自检与本地交付提交）

- 判据：C5
- 执行角色：builder
- 工具：`git`、`node src/cli.ts`
- 工作目录：`${PF_CI_WORKTREE:?}`
- 输入：lead 绑定的 `${PF_CI_S_OID:?}` 与十节回执
- 精确命令或发现方法：`git diff --check "${PF_CI_S_OID:?}"`、`git -c core.quotePath=false diff --name-status --no-renames "${PF_CI_S_OID:?}"`、`node src/cli.ts task validate --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --json`、`node src/cli.ts task preflight --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --json`、`node src/cli.ts receipt check --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-02.md --json`、`node src/cli.ts delivery check --task=docs/engineering/tasks/PF-CI-REPAIR-02.task.json --receipt=docs/engineering/tasks/交付-PF-CI-REPAIR-02.md --base="${PF_CI_S_OID:?}" --json`；全通后于交付分支本地提交 `D_CI`
- 预期退出码：全部 exit 0
- 关键输出：仅 9 类允许路径、0 error（含 DOC-01）、回执 `READY_FOR_REVIEW` 与提交 OID
- 证据路径：`docs/engineering/evidence/PF-CI-REPAIR-02/C5-scope-and-delivery.md`
- 失败时如何记/停：有越界路径或机械自检报错立即修正

### 冻结长输入记录

无。

## Delivery

- Receipt: docs/engineering/tasks/交付-PF-CI-REPAIR-02.md
- Hand off: commit locally on the CI repair delivery branch (`requireCommit=true`), do not merge to main, do not run gate or push; status must be `READY_FOR_REVIEW`
- Check return: run and require passing `delivery check` / `check-return` against the lead-frozen baseline `${PF_CI_S_OID:?}`
- Post-merge real CI closure (lead responsibility): after independent audit acceptance and `flow push`, lead MUST verify the real GitHub Actions `ci.yml` run via `gh run view <run-id>` until `conclusion: success`; if remote CI still fails, open a minimal rework package instead of closing early
- Report back: delivery commit `D_CI` OID, changed files, exact commands and exit codes, actual `src/**` coverage numbers, unverified items (real GitHub Actions run + online `deps:check`), deviations
