# PF-SLICE-01 Next-round 逐 finding 对照表（Builder 自检）

> 绑定：修复基候选 `58a0b919ed2647f3e3796314dc3a105876359c1f`（其父为冻结基线 `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`）。本轮是新的 child commit 修复轮，不声称恢复任何旧 SHA，也不把旧独立审计结论套用到本候选；正式独立复验与签审未执行。
> 范围：只修复独立摘要列出的五处 verified holes（F01/F02/F03/F05/F06）与为 F06 分离而迁移的普通测试；F04 保持已绿；未改写入集外文件，未改 `r2/` 冻结重放输入与 `recovery/` 旧证据。

| Finding | 本轮修复（Builder 自检） | 对应实现 | 测试/证据 |
|---|---|---|---|
| F01 | 当前硬约束 2 必须明确命名新声明使用 `new-format`，拒绝把 `historical-r2` 写成新声明格式的 operative clause；退休引文/围栏/重复编号隔离保持 | `checkRepairTemplateText` 增加当前编号规则 2 原始文本格式命名检查，并加入 keyword-preserving mutation | `tests/slice-template.test.ts`（F01 mutation `historical-separation`）；`logs/targeted.log` |
| F02 | 共享同一状态键的耦合写切片即使临界区 ID 不同也必须声明先后依赖；仍验证同临界区/同状态键单写者 | `buildSlicePlan` 增加按 `stateKey` 分组的拓扑先后依赖检查 | `tests/slice-template.test.ts`（`C2 negative slice: dependency cycle and un-ordered coupled slices are rejected` 增加同 stateKey 不同 CS 正反例）；`logs/targeted.log` |
| F03 | 受控 observation 必须唯一且真实来自受控 runner：重复 `observation_id` 被拒绝且不会覆盖真实值；调用方自述或报告副本不能作为比较器 | `validateRepairDoc`  uniqueness 检查 + 模块内 `WeakSet` 只信任 `runControlledFixture` 产出且冻结的观测；runner 保持固定 benign fixture | `tests/slice-template.test.ts`（R4a F03 duplicate/copy 反例）；`logs/targeted.log` |
| F04 | 保持已绿：Finding 清单与小节一一对应、缺失/重复/未声明拒绝、两 finding 正例有效（已迁移至 new-format 正例） | 原 F04 校验逻辑保留 | `tests/slice-template.test.ts`（F04 用例）；`logs/targeted.log` |
| F05 | new-format 影响面观测必须绑定当前修复后提交快照（commit 与安全路径匹配），不同提交即使 fixture 字节/输出相同也拒绝 | `validateRepairDoc` 影响面观测检查新增 `afterCommit:<path>` 快照绑定 | `tests/slice-template.test.ts`（R4a F05 `locBefore` 同字节同输出反例）；`logs/targeted.log` |
| F06 | `historical-r2` legacy 校验仅允许冻结 R2 矩阵重放入口；新渲染报告即使显式选 `historical-r2` 也被拒；普通测试正例改为 `new-format` 受控观测；冻结矩阵输入未改 | `isFrozenHistoricalReplay` 限定调用来源；`renderRepairDoc` 非冻结调用默认 `new-format`；`validateRepairDoc` 限制 legacy 校验 | `tests/slice-template.test.ts`（F06 negative + R4a F06 重放）；`logs/targeted.log`、`logs/r2-matrix.log` |

## 命令与退出码（fresh）

- `TMPDIR=/tmp/pf-next-slice-test node --test tests/slice-template.test.ts` → exit 0，tests 22 / pass 22 / fail 0
- `TMPDIR=/tmp/pf-next-slice-test node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` → exit 0，cases 17 / accepted_as_expected 17 / all_accepted_as_expected true
- `TMPDIR=/tmp/pf-next-slice-test npm run typecheck` → exit 0
- `TMPDIR=/tmp/pf-next-slice-test npm run docs:check` → exit 0
- `TMPDIR=/tmp/pf-next-npm-test npm test`（首次）→ exit 1，基线 `tests/managed-job-cli.test.ts` M4 restart recovery 时序失败 1 例（`logs/npm-test-attempt1-timing-fail.log`）；隔离重跑该用例 1/1 通过（`logs/m4-isolated-rerun.log`）
- `TMPDIR=/tmp/pf-next-npm-test npm test`（fresh rerun）→ exit 0，tests 1236 / pass 1236 / fail 0（`logs/npm-test.log`）

## 未验证 / 缺失项

- 独立 Sol/Dot 复验、正式签审、gate/status 设置未执行；本文件仅为 Builder 自检。
- 旧历史 R1/R2/R3/R4a/R4b 证据/旧提交对象不可用，未重新生成；不声称历史 SHA 恢复或旧审计适用。
- 真实 Planner 调度、多进程并发、真实业务模块与目录本地化回归未执行，保持 `未执行：待验`。
- 条款解析覆盖约定 Markdown 结构；非标准方言/异常排版绕过未验证。
- 注释声明：`r2/` 冻结重放输入、`recovery/` 旧证据未改动（见 manifest preserved inputs 与 git diff）。
