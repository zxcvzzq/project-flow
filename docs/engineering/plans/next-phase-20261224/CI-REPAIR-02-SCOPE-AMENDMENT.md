---
title: "PF-CI-REPAIR-02 范围修订说明（v1 → v2）：授权 tests/fixed-layout-custody.test.ts 最小哈希同步"
doc_type: plan
status: draft
owner: agy neon xhigh
last_verified: 2026-12-25
verified_against: a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83
---

# `PF-CI-REPAIR-02` 范围修订说明（v1 → v2 Scope Amendment）

> 本修订单供 lead 审签，连同修订后的 `PF-CI-REPAIR-02` v2 与配套 `PF-CI-REPAIR-02-AUD` v2 一并提交至候选 `a21708f7` 之上形成新基线 `S_CI_R1`。本草稿落盘于 `.scratch/next-phase-20261224/planner/final-ci-amend/`，未改动 `main` 或 `docs/`。

## 1. 触发原因（Builder 合规 Hard Stop）

- 原冻结基线 `S_CI` = `a561b5fcf509dc3b0b2b52840907a01df9f4ccf3`（`tree` = `41811c57e9c95d931a5c8c01c523090ec70f999c`）。
- Builder 在分支 `pf-ci-repair-02` 产出的阶段候选提交 `a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83`（`tree` = `7f7da639a575281268cdbbacd63113c1f6696253`，父为 `a561b5fc`）严格在 v1 `allowed_paths` 内改动了 7 个文件：
  - `.github/workflows/ci.yml`
  - `docs/RUNBOOK.md`
  - `package.json`
  - `src/core/fixed-layout.ts`（仅第 3210 行单行新增 `|| combined.includes('gitfile does not point to a valid repository')`，关闭 Git >=2.45+ 误归类 `GIT_PROBE_FAILED`）
  - `tests/fixed-layout.test.ts`（新增新版 Git gitfile 回归）
  - `tests/agent-runs.test.ts`
  - `tests/role-view-wiring.test.ts`
- 上述两份必需改动命中了 `tests/fixed-layout-custody.test.ts`（第 741–750、909–922、1122–1136 行）对历史任务包 `docs/engineering/tasks/PF-LAYOUT-03.task.json` 7 个仓内规划输入的静态 SHA-256 校验（导致该文件 2 条校验失败）：
  - `tests/fixed-layout-custody.test.ts` 原在 v1 `forbidden_paths` 中；builder 遵守硬停止点未越权修改并停报 lead。
- 经全仓核查，`tests/fixed-layout-custody.test.ts` 是**全仓库唯一**静态钉住 `src/core/fixed-layout.ts` 与 `tests/fixed-layout.test.ts` SHA-256 的测试文件，不涉及任何其它历史测试或源码。

## 2. 精确 SHA-256 迁移事实（已在 `a561b5fc` 与 `a21708f7` 逐字节核验）

| 文件 | 不可变历史基准（`PF-LAYOUT-03.task.json` / `PF-LAYOUT-01/manifest.json`） | `S_CI`（`a561b5fc`）现值 | 候选 `a21708f7` 实测 SHA-256 | 修订动作（仅限 `tests/fixed-layout-custody.test.ts`） |
|---|---|---|---|---|
| `src/core/fixed-layout.ts` | `53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a` | `53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a` | `d6534bf6010664475ce718399a685d12976d1e8a0792c10cb3df7b2de6aa6c2e` | 加入 `HISTORICAL_TEST_SHA256`（锁死不可变历史值 `53540ad7...`，并可在 :1123 同步断言 `m01.finalSourceDigests['src/core/fixed-layout.ts']` 不变）与 `MIGRATED_TEST_SHA256`（静态写入已审新值 `d6534bf6...`） |
| `tests/fixed-layout.test.ts` | `8e271525de24c51847e76001c96b2c6e60a0f0c829d47152bc526cee70cd5ac1` | `d6b24a1a9c54da02bd2596b1e1305efb9a30a200f4af902ab6c185a32060e153` | `55c8de458876fc2d0b8456b17bf8ca96de116382110b76c2aa9667e89b9f9612` | `HISTORICAL_TEST_SHA256` 维持 `8e271525...` 不变；仅更新 `MIGRATED_TEST_SHA256['tests/fixed-layout.test.ts']` 为 `55c8de45...` |
| `tests/fixed-layout-init.test.ts` 及另外 4 份历史输入 | 原值不变 | 原值不变 | 原值不变 | **严禁改动** |

> 注：若 builder 后续不得已改动 `src/core/fixed-layout.ts` 或 `tests/fixed-layout.test.ts`，必须先停报确认新 SHA；严禁在运行时动态计算覆盖 `MIGRATED_TEST_SHA256`。

## 3. 范围变更与安全边界

1. **唯一扩权项**：
   - 将 `tests/fixed-layout-custody.test.ts` 加入 `PF-CI-REPAIR-02` v2 的 `allowed_paths`（由 9 项变为 10 项），并从 `forbidden_paths` 移除；
   - 配套同步修订 `PF-CI-REPAIR-02-AUD` 至 v2（`plan_version: 2`），从审计 C1 零 diff 清单移除 `tests/fixed-layout-custody.test.ts`，并在审计 C2/C6 中增加对这两处静态哈希迁移、历史锚点不变、零删弱断言与双段血缘（`S_CI → a21708f7 → S_CI_R1 → D_CI`）的强制审查，避免审计员按旧 v1 合同误判退修。
2. **严格禁止项（零妥协）**：
   - 严禁修改不可变历史文件 `docs/engineering/tasks/PF-LAYOUT-03.task.json`、`docs/engineering/tasks/任务书-PF-LAYOUT-03.md`、`docs/engineering/evidence/PF-LAYOUT-01/manifest.json`、`docs/engineering/evidence/PF-LAYOUT-02/manifest.json`；
   - 严禁删除、跳过或弱化 `tests/fixed-layout-custody.test.ts` 中任何一条校验（包括 7 项输入逐字节篡改 `input-sha-mismatch` 与省略 `input-missing` 负例）；
   - 严禁把 `MIGRATED_TEST_SHA256` 改成运行时动态读取文件哈希；
   - 严禁降低 `package.json` 的 `88 / 68 / 94` 覆盖率阈值；
   - 严禁修改 `tests/fixed-layout-custody.test.ts` 之外的任何其他历史测试或源码（保留硬停止点：如再发现需改其它文件立即停报 lead）。

## 4. 分支拓扑与 `delivery check` 规则（零 CR-12/DOC-01 死锁）

```text
S_CI = a561b5fcf509dc3b0b2b52840907a01df9f4ccf3 (v1 setup)
   │
   ▼  Phase 1（builder 候选，严格在 v1 allowed 内改动 7 文件）
a21708f7016e2d4a8c4efa23a0ffeb14c2fe6e83 (pf-ci-repair-02)
   │
   ▼  lead 审签并提交本修订单 + v2 任务包/书/审计包/书
S_CI_R1 = ${PF_CI_S_R1_OID} (由 lead 冻结并绑定)
   │
   ▼  Phase 2（builder 仅在 S_CI_R1 上做最小 custody 哈希同步 + 证据 + 回执）
D_CI = ${PF_CI_D_OID} (tree = ${PF_CI_D_TREE}；仅 READY_FOR_REVIEW)
   │
   ▼  独立只读审计 PF-CI-REPAIR-02-AUD v2 复核双段 diff、先红后绿、覆盖率、build 与独占 check
审计回执 交付-PF-CI-REPAIR-02-AUD.md
```

- **机械自检口径**：
  - builder 在 `D_CI` 的回执 `## 变更文件` 中列出整任务全部实际改动文件（即 Phase 1 的 7 文件含 `docs/RUNBOOK.md` + Phase 2 的 `tests/fixed-layout-custody.test.ts` + 证据目录文件 + 本回执）；
  - 运行 `delivery check --base=${PF_CI_S_R1_OID:?}` 时：Phase 2 全部实际变更均已声明（0 error），`docs/RUNBOOK.md` 已在 `## 变更文件` 中满足 `DOC-01`（0 error）；Phase 1 已落盘于 `a21708f7` 的 7 项仅触发非阻断 `CR-12` warning，整体 **exit 0**；
  - 独立审计员同步核验三段：`git diff a561b5fc a21708f7`（仅 Phase 1 的 7 文件）、`git diff a21708f7 S_CI_R1`（仅 lead 冻结的 v2 任务/审计/修订文档）、`git diff S_CI_R1 D_CI`（仅 `tests/fixed-layout-custody.test.ts` + builder 证据 + builder 回执），确认 builder 实际改动并集严格落于 10 项 `allowed_paths`。

## 5. Lead 审签确认项

- [ ] 核对 `a21708f7` 上 `src/core/fixed-layout.ts` 的单行 diff 及两份 SHA-256（`d6534bf6...` / `55c8de45...`）与本修订单一致；
- [ ] 批准将 `PF-CI-REPAIR-02` 与 `PF-CI-REPAIR-02-AUD` 同步升级至 `plan_version: 2` 并提交至 `a21708f7` 之上形成 `S_CI_R1`；
- [ ] 向 builder 派发 Phase 2 绑定 `${PF_CI_S_R1_OID:?}` 与 `${PF_CI_WORKTREE:?}`（并按 OP-008 授时独占 `test:coverage` 与 `npm run check`）。
