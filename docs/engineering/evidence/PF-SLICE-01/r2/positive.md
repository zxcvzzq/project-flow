# PF-SLICE-01 R2 正例证据（Builder 自检）

> 性质：**Builder 自检**，不是独立复核；独立复验仍由 Sol 从 R1 父提交与 R2 提交重跑。
> 范围：仅使用冻结写集内的 benign 合成工作流夹具（队列→发布、独立只读目录查询）；无网络、凭据、生产数据、攻击或利用代码。
> 绑定：冻结基线 `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`；R1 父提交 `75669e95b0cc68aa6f297395f4f1f81ec7a13444`；R2 为基于 `75669e95...` 的唯一直接子提交（自身完整 OID 不能在提交内自引用，由最终报告与 `git rev-parse HEAD` 定位）。

## 1. 对象与版本

| 对象 | SHA-256 |
|---|---|
| `docs/engineering/templates/行为切片.md` | `099ea2d1ec4180bd3154a796199590e9aec7648045f76156b20ccf16cf706d33` |
| `docs/engineering/templates/退修复验.md` | `b98aeb4035afb809bac7b070584cc44def8b04fd0205de9d390cead09e81cfe0` |
| `tests/slice-template.test.ts` | `583d553c2fbd80d859ecaa53089b658f4051693a4198b590c6a1443bb76f972c` |
| `docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` | `73a36065f0f4eba51c938beb8fd6fe81807f8b2593a41b929360eba801c5f159` |
| `docs/engineering/evidence/PF-SLICE-01/r2/workflow-cases.json` | `150121eebc4702d87e442331646886f0e70940210737f972aee05cbfbf4bd158` |

## 2. C1 正例（R2）

- **三例夹具**：同模块 `src/order/state.ts` 的两个耦合状态转移（`PF-SLICE-01-S1` `pending→paid`、`PF-SLICE-01-S2` `paid→shipped`，共享临界区 `CS-order-state`、状态键 `order.state`、唯一写者 `W1-order-state`）加独立只读查询 `PF-SLICE-01-Q1`；`buildSlicePlan` 断言唯一串行写者覆盖 S1/S2、依赖顺序为 `[S1,S2]`、可并行查询为 `[Q1]`，只读查询无写者/无写入路径。
- **F02 依赖与次序**：合成工作流夹具 `WF-Z-queue → WF-A-publish`（同一模块同一状态键、同一写者 `W-notify`）经 `buildSlicePlan([WF-A-publish, WF-Z-queue, WF-QUERY-audit])` 产出写者切片顺序 `["WF-Z-queue","WF-A-publish"]`（按依赖排序而非字典序），独立只读查询 `WF-QUERY-audit` 可并行；依赖 `WF-MISSING` 与未来依赖被拒绝。
- **F03 真实前后复跑**：测试 `C1 positive: repair/recheck ...` 创建隔离临时本地 git 仓库，提交真实 before/after 合成提交，把两个提交导出到隔离目录后执行同一检查 `node check.mjs workflow.json`，实际得到 `exit 1 → exit 0`；`directory.json` 同样 `exit 1 → exit 0`。本地实际输出写入 `before-*.log`/`after-*.log`，真实计算 SHA-256；渲染的两-finding 退修复验文档经 `validateRepairDoc(doc, { repo })` 校验通过：提交引用存在且行号有效、原件存在且哈希匹配、实际 diff 行落在允许变更行内、影响面原件存在、未执行影响面标 `未执行：待验`。该真实执行与哈希也固定在可重跑矩阵 `P01-real-before-after-two-findings` 中。
- **F04 两-finding 正例**：合法的两条 finding 文档（`F-01`、`F-02`）通过校验，清单与逐 finding 小节一一对应。

## 3. 命令、退出码与实际输出

| 命令 | 退出码 | 实际输出摘要 | 原件 |
|---|---|---|---|
| `node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` | `0` | `cases 17 / accepted_as_expected 17 / all_accepted_as_expected true`；`cases_sha256 150121ee...` | `r2/workflow-matrix.log` |
| `node --test tests/slice-template.test.ts`（R1 父模板 + R2 测试，先红） | `1` | 模板条款/字段缺失导致 R2 测试失败（红） | `r2/red-before-green.red.log` |
| `node --test tests/slice-template.test.ts`（R2 模板 + R2 测试，后绿） | `0` | `tests 15 / pass 15 / fail 0 / skipped 0` | `r2/red-before-green.green.log` |
| `npm run typecheck` | `0` | `tsc --noEmit` 无错误 | `r2/typecheck.log` |
| `npm run docs:check` | `0` | `文档校验通过（启动包 v4.6，工具 0.1.0）。` | `r2/docs-check.log` |
| `npm run check` | `0` | 全量测试（见日志尾部 `tests / pass / fail`） | `r2/npm-check.log` |

## 4. 逐 finding 修复证据

见 `docs/engineering/evidence/PF-SLICE-01/r2/findings.md`（F01–F06 的修复前后对照、命令、退出码、实际输出与原件）。

## 5. 局限

- 所有测试与矩阵均是 Builder 自检，不构成独立复核。
- 真实 Planner 调度、多进程并行、实际业务模块回归未执行；目录本地化等未执行影响面仍标 `未执行：待验`。
- 模板正例（R2）中的本地临时 git 仓库只验证前后提交重跑机制与原件/哈希/diff 校验，不代表真实业务模块。
- R2 提交自身完整 OID 不能嵌入被提交文件（自引用）；由父提交 `75669e95...`、`git rev-parse HEAD` 和最终报告共同绑定。
