# PF-SLICE-01 Next-round 正例与修复证据（Builder 自检）

> 性质：Builder 自检，非独立复核，不声称整体包已接受。修复基候选 `58a0b919ed2647f3e3796314dc3a105876359c1f`；保留冻结 lineage `1a682b60a2e49841a7cb8d91f397b1dea0b154f6` 与输入。旧审计结论不适用于本候选；不声称恢复旧 SHA。

## 1. 实际变更对象（本轮 candidate 内）

| 对象 | SHA-256 | 说明 |
|---|---|---|
| `tests/slice-template.test.ts` | `9763a697ec8b344158e5be8bef70a03579b9f2ca861de04d4ecbb6d63f66c603` | 五处 hole 修复、迁移普通测试到 new-format 受控观测、F06 负例与冻结重放兼容 |
| `docs/engineering/templates/行为切片.md` | `d1ffc53d99043c5d6534541e43c9084db0e614aab378f975cb574e89645e5524` | 保持候选输入内容（未改） |
| `docs/engineering/templates/退修复验.md` | `0cef270767d430f05cb8bc249ae7f0c651d8c6a904d7cbb5d9cd164df47643ed` | 保持候选输入内容（未改；当前条款已正确命名 new-format） |
| `docs/engineering/evidence/PF-SLICE-01/r2/workflow-cases.json` | `150121eebc4702d87e442331646886f0e70940210737f972aee05cbfbf4bd158` | 冻结重放输入，未改 |
| `docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` | `73a36065f0f4eba51c938beb8fd6fe81807f8b2593a41b929360eba801c5f159` | 冻结重放入口，未改 |

## 2. 五处修复的 Builder 自检要点

- **F01**：当前硬约束 2 的原始文本必须逐字命名 `historical-r2` 仅用于冻结旧矩阵重放且新声明使用 `new-format`；若把 operative clause 改成新声明使用 `historical-r2` 即报 `historical-separation`，同时仍拒绝在同行用退休引文掩盖反转。新增 mutation 与既有 R4b 正反例均通过。
- **F02**：`buildSlicePlan` 对共享同一 `stateKey` 且临界区 ID 不同的多个写切片检查拓扑先后依赖：无依赖拒绝（`同一状态键的多个切片必须声明先后依赖`），声明依赖后通过；同临界区/同状态键单写者规则保持。
- **F03**：观测列表按 `observation_id` 去重，重复即拒绝；校验器只信任 `runControlledFixture` 实际产生并冻结的观测对象（`WeakSet` 来源标记），调用方自述/报告副本被拒绝，无法替代真实受控结果；受控 runner 仅执行固定 benign fixture check，不执行报告自由命令。
- **F05**：new-format 影响面观测还必须把 `snapshot` 绑定到当前修复后提交 `afterCommit:<safe-path>`；使用相同 fixture 字节与输出但来自不同提交的 localization 运行被拒绝。
- **F06**：`historical-r2` legacy 校验仅在冻结 R2 矩阵入口生效（`isFrozenHistoricalReplay`）；非冻结调用即便显式写 `historical-r2` 也被拒；`renderRepairDoc` 非冻结默认 `new-format`；普通正例均改用真实受控观测。冻结 R2 矩阵原样重放 17/17 通过。
- **F04**：保持已绿；两 finding 正例迁移为 new-format 受控观测后仍通过，缺失/重复/未声明小节仍拒绝。

## 3. Fresh 命令与实际结果

| 命令 | 退出码 | 实际输出摘要 | 原件 |
|---|---|---|---|
| `TMPDIR=/tmp/pf-next-slice-test node --test tests/slice-template.test.ts` | 0 | tests 22 / pass 22 / fail 0 / skipped 0 | `logs/targeted.log` |
| `TMPDIR=/tmp/pf-next-slice-test node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` | 0 | cases 17 / accepted_as_expected 17 / all_accepted_as_expected true | `logs/r2-matrix.log` |
| `TMPDIR=/tmp/pf-next-slice-test npm run typecheck` | 0 | `tsc --noEmit` 无错误 | `logs/typecheck.log` |
| `TMPDIR=/tmp/pf-next-slice-test npm run docs:check` | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） | `logs/docs-check.log` |
| `TMPDIR=/tmp/pf-next-npm-test npm test`（首次） | 1 | tests 1236 / pass 1235 / fail 1（基线 `managed-job-cli` M4 restart recovery 时序失败，非本切片变更） | `logs/npm-test-attempt1-timing-fail.log` |
| 隔离重跑基线 M4 用例 | 0 | tests 1 / pass 1 / fail 0 | `logs/m4-isolated-rerun.log` |
| `TMPDIR=/tmp/pf-next-npm-test npm test`（fresh rerun） | 0 | tests 1236 / pass 1236 / fail 0 / skipped 0 | `logs/npm-test.log` |

## 4. 未验证与限制

- 独立复验/签审/正式状态未执行；没有运行真实 gate/approval/merge/push/release/sign 或权限变更。
- 真实 Planner 调度、多进程、真实业务模块与目录本地化回归未执行，保持待验。
- 历史旧提交/旧日志/旧审计不可用且未重建；不声称旧 SHA 恢复或旧审计结论适用。
- 首次普通 `npm test` 的基线时序失败已如实保留并隔离验证；未修改任何基线源码。
- 仅本地普通合成 fixture；无网络、凭据、外部服务或报告命令任意执行。
