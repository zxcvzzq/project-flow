# C2 逐行 diff、静态 Hash 与独立先红后绿

结论：**通过（MET）**。

## 静态 diff

- `src/core/fixed-layout.ts:3210` 仅在该行 OR 链新增 `gitfile does not point to a valid repository`；仍返回 `LayoutLocatorError('NOT_A_REPOSITORY', ...)`，`probeText` 在 3226–3228 抛出该错误，未改为成功或忽略失败。
- `tests/agent-runs.test.ts:90` 把旧/新 Git 文案纳入同一失败断言，并新增 `:495` fake-git 用例：真实断言 `assertProbeFailure`、exit 128 下零 ledger/quota 写入；非断言放宽。
- `tests/fixed-layout.test.ts:698` 新增新版 gitfile 文案的失败分类断言。
- `tests/role-view-wiring.test.ts:37` 增加转义后的 `process.execPath` 渲染归一化，同时 `:495` 保留 `BASELINE_RUN_DRY_RUN_SHA256`（`:23`）比较；`:501` 先把 hostedtoolcache 原始输出钉死为 `5ad57265…`，再验证归一化到旧基线。既有 dry-run 相等性断言保留。
- `tests/fixed-layout-custody.test.ts` 变更仅 +7/−3：`HISTORICAL_TEST_SHA256` 保留原始 `src/core/fixed-layout.ts=53540ad7…`、`tests/fixed-layout.test.ts=8e271525…`（`:742–753`）；`MIGRATED_TEST_SHA256` 的静态字面量等于当前磁盘真值（下表）；`:1127` 增加历史 manifest 锚点断言。diff 无运行时刷新、无删除/跳过断言。`:1142–1201` 的 7 项 1 字节篡改负例与原 omission 分支仍在。

| 文件 | 历史/前版静态值 | D_CI 磁盘实算 |
|---|---|---|
| `src/core/fixed-layout.ts` | `53540ad74681f0c57a12309ef2864b8e311ed2cecc3b55f57a0ab3265cf4340a` | `d6534bf6010664475ce718399a685d12976d1e8a0792c10cb3df7b2de6aa6c2e` |
| `tests/fixed-layout.test.ts` | `8e271525de24c51847e76001c96b2c6e60a0f0c829d47152bc526cee70cd5ac1` | `55c8de458876fc2d0b8456b17bf8ca96de116382110b76c2aa9667e89b9f9612` |

## 独立复现

- **Phase 1 红**：临时 git 仓库由 `git archive S_CI | tar` 导出，拷入 D_CI 的 `fixed-layout.test.ts`/`agent-runs.test.ts`/`role-view-wiring.test.ts`，运行三份测试：**exit 1**，`57 tests / 56 pass / 1 fail`；失败为 `actual 'GIT_PROBE_FAILED'` vs `expected 'NOT_A_REPOSITORY'`（`logs/C2-phase1-red.log`）。
- **Phase 2 红**：直接 `git archive S_CI_R1 | tar`，在该副本运行 `node --test tests/fixed-layout-custody.test.ts`：**exit 1**，`27 tests / 25 pass / 2 fail`；报 `original sha256 drift: src/core/fixed-layout.ts`，`actual d6534bf6…` vs `expected 53540ad7…`（`logs/C2-phase2-red.log`）。
- **D_CI 转绿**：在干净 D_CI 树运行四份相关测试：**exit 0**，`84 tests / 84 pass / 0 fail / 0 skipped`，25.48 s（`logs/C2-phase1-2-green.log`）。
- 前置环境负例：裸 archive 缺 `.git` 时 `fixed-layout.test.ts` 导入阶段 `rev-parse` 失败；临时 `git init` 后得到有效红，原始失败保留于 `logs/C2-phase1-no-git-metadata.log`，不作为产品结论。
- builder 的仓内原始日志已提交在 `D_CI`：Phase 1 red `logs/phase1/C1-red-targeted.exitcode=1`、green `...=0`；Phase 2 red `logs/C1-custody-red.exitcode=1`、green `logs/C1-custody-green-targeted.exitcode=0`。
