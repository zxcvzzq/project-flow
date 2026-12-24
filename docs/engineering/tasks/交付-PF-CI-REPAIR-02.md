---
title: 交付记录 · PF-CI-REPAIR-02（v2）GitHub Actions CI 修复与 custody 哈希同步
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: builder-ci-repair-02
last_verified: 2026-12-25
verified_against: 33bb404c4c55351ec875d81d45cbb6e36f82bb20
---

# 交付记录 · PF-CI-REPAIR-02（v2）

## 一句话结果

按组合方案 C 与范围修订 v2 完成最小修复：CI 切 `macos-latest`（`timeout-minutes: 30`、`fetch-depth: 0`、`workflow_dispatch`），`test:coverage` 增加 `--test-coverage-include='src/**'`（88/68/94 阈值不变），`src/core/fixed-layout.ts:3210` 兼容 Git ≥2.45 的 gitfile 文案，`tests/role-view-wiring.test.ts` 对节点路径做确定性归一化，`tests/fixed-layout-custody.test.ts` 仅同步两处静态 SHA-256；离线等价命令全 exit 0，`test:coverage` 实测 2848/2848 pass、line 91.91 / branch 77.04 / function 96.35；OP-008 独占完整 `npm run check` 在干净候选上真实 exit 0（2848/2848 pass、0 fail / 0 skip）。真实 GitHub Actions / 在线 `deps:check` 仍属未验证，状态仅 `READY_FOR_REVIEW`。

## 变更文件

- `.github/workflows/ci.yml`
- `package.json`
- `src/core/fixed-layout.ts`
- `tests/fixed-layout.test.ts`
- `tests/fixed-layout-custody.test.ts`
- `tests/agent-runs.test.ts`
- `tests/role-view-wiring.test.ts`
- `docs/RUNBOOK.md`
- `docs/engineering/evidence/PF-CI-REPAIR-02/C1-red-green-and-portability.md`
- `docs/engineering/evidence/PF-CI-REPAIR-02/C2-ci-workflow-and-coverage-config.md`
- `docs/engineering/evidence/PF-CI-REPAIR-02/C3-workflow-equivalent-and-coverage.md`
- `docs/engineering/evidence/PF-CI-REPAIR-02/C4-exclusive-full-check.md`
- `docs/engineering/evidence/PF-CI-REPAIR-02/C5-scope-and-delivery.md`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-green-targeted.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-green-targeted.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-green-targeted.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-green-targeted.started.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-red.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-red.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-red.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-red.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C1-custody-red.started.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C2-phase1-config.diff.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C2-static-checks.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-build.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-build.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage-post.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage-pre.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage-ps-summary.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-coverage.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-docs-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-docs-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-post-build-git-status.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-typecheck.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-typecheck.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C3-typecheck.started.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check-post.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check-pre.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check-ps-summary.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check.commit.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-full-check.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C4-sampling.sh`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-delivery-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-delivery-check.json`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-delivery-check.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-diff-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-diff-check.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-diff-check.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-git-status-before-commit.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-receipt-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-receipt-check.json`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-receipt-check.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-task-preflight.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-task-preflight.json`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-task-preflight.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-task-validate.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-task-validate.json`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/C5-task-validate.stderr`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-green-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-green-targeted.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-green-targeted.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-green-targeted.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-red-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-red-targeted.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-red-targeted.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-red-targeted.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C1-red-temporary-revert.diff`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-build.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-build.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-coverage-mid.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-coverage-post.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-coverage-post.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-coverage-pre.full.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-coverage-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-coverage.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-coverage.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-coverage.meta.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-docs-check.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-docs-check.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-post-build-git-status.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-typecheck-pre.ps.txt`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-typecheck.exitcode`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/C3-typecheck.log`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/phase1/run-coverage-sampling.sh`
- `docs/engineering/evidence/PF-CI-REPAIR-02/logs/run-coverage-sampling.sh`
- `docs/engineering/tasks/交付-PF-CI-REPAIR-02.md`

## 逐条判据结论

| Criterion | Verdict | Evidence |
|---|---|---|
| C1 | 通过 | Phase 1 先红 exit 1（57 tests / 2 fail：`GIT_PROBE_FAILED` vs `NOT_A_REPOSITORY`；hash `5ad57265…` vs `0dbb9585…`）→ 后绿 exit 0（57 pass）；Phase 2 custody 先红 exit 1（27 tests / 2 fail）→ 静态同步后 4 文件 exit 0（84 pass）。见 `C1-red-green-and-portability.md` 与 `logs/`。 |
| C2 | 通过 | `ci.yml`（`macos-latest`/30 分钟/`fetch-depth: 0`/`workflow_dispatch`）；`package.json` 仅 `test:coverage` 加 `--test-coverage-include='src/**'`、阈值 88/68/94 不变；`docs/RUNBOOK.md` 第 7、9 节同步；见 `C2-ci-workflow-and-coverage-config.md`、`logs/C2-phase1-config.diff.txt`。 |
| C3 | 通过 | `npm run typecheck` exit 0；OP-008 独占 `/usr/bin/time -p npm run test:coverage` exit 0（2848 tests / 2848 pass / 0 fail，all files 91.91 / 77.04 / 96.35，报告仅 `src/**`，pre/post ps 空、mid 34 采样 0 external）；`npm run docs:check` exit 0；`npm run build` exit 0 且 `dist/build-info.json` 被 `.gitignore` 忽略；见 `C3-workflow-equivalent-and-coverage.md`。 |
| C4 | 通过 | lead 授时后在干净候选 `9cce6d47…` 独占 `/usr/bin/time -p npm run check` → **exit 0**（`tests 2848 / pass 2848 / fail 0 / cancelled 0 / skipped 0`，duration_s=452）；OP-008 pre/post ps 空、mid 30 采样 328 行 `unowned_pids=0`；见 `C4-exclusive-full-check.md`。 |
| C5 | 通过 | 相对 `S_CI_R1` 仅 `tests/fixed-layout-custody.test.ts` + 本证据目录 + 本回执；相对 `S_CI` 仅 Phase 1 七文件；`git diff --check` exit 0；`task validate` / `task preflight` / `receipt check` / `delivery check --base=33bb404c… --json` 全 exit 0（0 error，8 条预期 Phase-1 CR-12 warning）；本地提交 `D_CI`，见 `C5-scope-and-delivery.md`。 |

## 验证证据

- **先红 Phase 1**（未改 `src/core/fixed-layout.ts:3210` 新分支、未归一化）：`node --test tests/fixed-layout.test.ts tests/agent-runs.test.ts tests/role-view-wiring.test.ts` → **exit 1**，57 tests / 55 pass / 2 fail（`actual: 'GIT_PROBE_FAILED'` vs `expected: 'NOT_A_REPOSITORY'`；hostedtoolcache 原输出 SHA-256 actual `5ad57265095f9816c0e433a693b0423b4ce8e957c3d321c7fdfdc4461c66ac72` vs expected `0dbb9585854a16dcc621736b1463f61897d53879f095cdabcc3f9dd5a9cc76c4`）。
- **后绿 Phase 1**（`a21708f7`）：同命令 → **exit 0**，57 tests / 57 pass / 0 fail（`logs/phase1/C1-{red,green}-targeted.log`）。
- **先红 Phase 2**（`S_CI_R1=33bb404c…`，custody 未同步）：`node --test tests/fixed-layout-custody.test.ts` → **exit 1**，27 tests / 25 pass / 2 fail（`original sha256 drift: src/core/fixed-layout.ts`）。
- **后绿 Phase 2**（custody 同步后）：`node --test tests/fixed-layout.test.ts tests/fixed-layout-custody.test.ts tests/agent-runs.test.ts tests/role-view-wiring.test.ts` → **exit 0**，84 tests / 84 pass / 0 fail，27.07s（`logs/C1-custody-{red,green-targeted}.log`）。
- `npm run typecheck` → **exit 0**（real 0.89）；`/usr/bin/time -p npm run test:coverage`（OP-008 独占）→ **exit 0**，`ℹ tests 2848 / pass 2848 / fail 0 / cancelled 0 / skipped 0`，`ℹ all files | 91.91 | 77.04 | 96.35 |`，duration_s=513（`real 506.69`），无 threshold 报错；`npm run docs:check` → **exit 0**；`npm run build` → **exit 0**（`logs/C3-*.log`、`logs/C3-coverage*.txt`）。
- 范围：`logs/C3-coverage-ps-summary.txt` 显示覆盖率报告顶层根仅 `src`、`scripts/c2-native-harness` 与 `/tmp/flow-run-` 提及 0；pre/post `ps` 无测试进程，mid 34 个采样 297 行 external_suspects=0。
- 写集：相对 `S_CI_R1` 仅 `tests/fixed-layout-custody.test.ts` 修改 + 本证据目录/回执新增；相对 `S_CI` 另含 Phase 1 七文件；`git diff --check 33bb404c…` exit 0。
- **完整 `npm run check`**（lead `RUN_FULLCHECK` 授时，干净候选 `9cce6d47…`）：`/usr/bin/time -p npm run check` → **exit 0**，2848 tests / 2848 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo（duration_s=452，real 440.57）；OP-008 pre/post ps 空，mid 30 采样 328 行、ppid 链归属根进程 33636、unowned_pids=0（`logs/C4-full-check*`、`logs/C4-sampling.sh`）。
- **机械自检**：`task validate` exit 0、`task preflight` exit 0、`receipt check` exit 0、`delivery check --base=33bb404c… --json` exit 0（ok=true、checkReturn ok、gitDiffCheck passed、0 error、8 条 Phase-1 声明导致的非阻断 CR-12 warning）、`git diff --check 33bb404c…` exit 0（`logs/C5-*.json`、`logs/C5-*.exitcode`）。

## 未验证

- 真实 GitHub Actions macos-latest workflow 运行与联网 npm run deps:check 尚未执行（须由 lead 合并/推送后以 gh run view 验证真绿，若仍红继续返修）。
- 本 CI 仅覆盖根仓 `tests/*.test.ts`，不覆盖独立子包 `dsh-pf-route-config/test/*.test.mjs`、Windows 或 Linux 兼容性。

## 自决记录

- 先红取证采用临时回退（只撤新分支/归一化）并在恢复候选后重跑；回退 diff 留作 `logs/phase1/C1-red-temporary-revert.diff`，不回退进最终提交。
- Phase 1 原件保留在 `logs/phase1/`，Phase 2 新日志写入 `logs/`；两者均作为不可变证据，未覆盖。
- custody 仅按修订单做静态映射与锚点断言（`HISTORICAL_TEST_SHA256` / `MIGRATED_TEST_SHA256`），不运行时动态刷新哈希。
- `npm run build` 在未提交工作树运行导致 `dist/build-info.json` 的 `dirty=true`；`dist/` 已被 `.gitignore` 忽略，不纳入提交。
- 依 lead 指示离线阶段不调用 `npm run deps:check`（含在线 `npm audit`/`npm outdated`），仅静态核对零生产依赖与 `package-lock.json` 零改动。
- 完整 `npm run check` 仅在 lead 发出 `RUN_FULLCHECK` 的独占窗口运行一次（真实 exit 0），未重复运行；该步只新增 C4/C5 证据与回执定稿，未再改任何代码。

## 需要人工复核

无。

## 需要决定

无

## 经验系统交付检查

- 采纳 OP-008：C3 的 `npm run test:coverage` 与 C4 完整 `npm run check` 均以独占窗口 + pre/mid/post `ps` 采样执行，确认零外部并发（两次真实 exit 0）。
- 采纳 OP-006：`doc_impact.update` 声明的 `docs/RUNBOOK.md` 同时列入本回执 `## 变更文件`，由 DOC-01 核验。
- 拒绝 L-001（跨入口判定分叉，本任务不涉及）、OP-003（git hooks，不涉及）、OP-009（封存锁，不涉及）、OP-012（预算闸，不涉及）。
- 三源检索记录：operator 命中 OP-008/OP-006；project 命中 L-001（拒绝）；通用库 `kit.state=unavailable`（目录不存在，未检索，不称无匹配）。
- 无新增经验：`无新增`。

## 本次发现

无新增