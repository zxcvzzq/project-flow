# PF-SLICE-01 R2 逐 finding 修复证据表（Builder 自检）

> 绑定：冻结基线 `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`；R1 父提交 `75669e95b0cc68aa6f297395f4f1f81ec7a13444`；R2 交付为基于 `75669e95...` 的唯一直接子提交（完整 OID 由最终报告与 `git rev-parse HEAD` 给出，不在提交内自引用）。
> 独立的 R1 审计回执是外部输入证据（`lead-cli-repair-2153/input/R1-unsigned-audit.md`），未被修改；以下全部结果为 Builder 自检。

| Finding | R1 问题（审计） | R2 修复内容 | 修复前/后定位 | 验证命令、退出码、实际输出 | 原件 |
|---|---|---|---|---|---|
| F01 | 仅固定短语/测试侧硬编码，模板规则语义反转仍通过 | 两份模板新增可验证语义条款；测试读取实际 Markdown 文本，对模板字段/关键词保留的规则反转逐项断言失败；新增已填 Markdown 反例 | 前：`75669e95:docs/engineering/templates/行为切片.md`、`75669e95:docs/engineering/templates/退修复验.md`；后：R2 工作树同名文件（SHA-256 见 r2 manifest） | `node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` → exit 0，`cases:17 / accepted_as_expected:17`（含 T-mutation-* 逐项拒绝）；`node --test tests/slice-template.test.ts` → exit 0，15/15（F01 正反用例通过） | `r2/workflow-matrix.log`、`r2/red-before-green.green.log`、`r2/positive.md`、`r2/negative.md` |
| F02 | 未冻结依赖 `WF-MISSING` 与共享可变状态查询被放过；写者切片按 ID 排序未验证依赖次序 | `buildSlicePlan` 校验依赖存在/已冻结、禁止未来/未冻结引用、检测依赖环；按依赖拓扑排序并验证同临界区先后依赖；查询必须明确 `不共享写者的可变状态` 且不触碰临界区匹配写者 | 前：R1 同一测试/模板；后：R2 `tests/slice-template.test.ts`、`行为切片.md` | 矩阵 exit 0（N02/N03/N04/N05 全部拒绝，W01 queue→publish 顺序断言通过）；`node --test tests/slice-template.test.ts` exit 0（F02 正反用例通过） | `r2/workflow-matrix.log`、`r2/workflow-cases.json`、`r2/red-before-green.green.log` |
| F03 | 候选退修正例只执行 after、原件路径不存在、固定占位哈希、未解析提交引用/行号 | 测试在隔离临时 git 仓库提交真实 before/after；同一检查命令在导出快照上实跑得到 exit 1→0；原件日志实际写入并计算 SHA-256；`validateRepairDoc(doc,{repo})` 校验提交引用/行号/原件存在/本地哈希；反例校验伪造原件、错误哈希、不可解析引用被拒 | 前：R1 测试固定占位哈希与单侧运行；后：R2 `tests/slice-template.test.ts` 与 `r2/workflow-matrix.mjs` 的 P01 真实本地合成提交 d45b1955… / 646e740b…（每次运行实际生成） | 矩阵 exit 0，P01 `workflowExit:[1,0]`、`directoryExit:[1,0]`、四份日志 SHA-256 实际计算并与文档声明一致；F03 负例测试通过（exit 0） | `r2/workflow-matrix.log`、`r2/positive.md`、`r2/negative.md`、R2 `tests/slice-template.test.ts` |
| F04 | 清单与逐 finding 小节未核对；两-finding 合法文档被误拒、漏小节仍通过 | 解析器分离批次/清单/逐 finding/公共第 3 节；一对一校验清单与小节（缺项/重复/未声明小节拒绝）；两条 finding 正例通过并共享公共第 3 节待验汇总 | 前：R1 `tests/slice-template.test.ts`、`退修复验.md`；后：R2 同名文件 | 矩阵 exit 0（P01 两 findings 通过）；`node --test tests/slice-template.test.ts` exit 0（F04 两-finding 正例与缺失/重复/额外小节反例均通过） | `r2/workflow-matrix.log`、`r2/red-before-green.green.log`、R2 `tests/slice-template.test.ts` |
| F05 | 允许写集内同一文件的无关改动；无原件的“已执行：exit 0”通过 | 新增 `本 finding 允许变更行` 与实际 diff 行核对（超出即拒绝，包含同文件无关行）；全局实际 diff 文件须被 finding 声明；影响面 `已执行` 必须有真实存在且非空的证据原件；未执行影响面必须 `未执行：待验` 并登记第 3 节 | 前：R1 校验只查路径前缀；后：R2 `退修复验.md` 与 `tests/slice-template.test.ts` / `r2/workflow-matrix.mjs` | 矩阵 exit 0（N06/N07/N08 均拒绝；N08 输出含 `本 finding 的实际 diff 超出允许变更行：workflow.json:3`）；F05 负例测试通过（exit 0） | `r2/workflow-matrix.log`、`r2/negative.md`、`r2/red-before-green.green.log` |
| F06 | 回执矩阵命令为占位 `node <negative-matrix script>`，无可定位入口与输入版本 | 提交可重跑入口 `r2/workflow-matrix.mjs` 与输入 `r2/workflow-cases.json`；脚本以相对路径导入测试导出并读取 JSON 输入，无网络、无外部服务；实际运行输出与输入/脚本哈希记录 | 前：R1 回执第 63 行占位命令；后：R2 回执与本证据表给确切命令及输入/脚本 SHA-256 | `node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` → exit 0，17/17，`cases_sha256=150121ee...`；脚本 SHA-256 `73a36065...` | `r2/workflow-matrix.mjs`、`r2/workflow-cases.json`、`r2/workflow-matrix.log`、R2 `manifest.json` |

## 残差与待验

- 上述均为本地合成夹具与 Builder 自检，不是独立复核；独立结论待 Sol 复验。
- 真实 Planner/多进程并发、实际业务模块回归、目录本地化回归未执行，保持 `未执行：待验`。
- R2 提交自身完整 OID 因自引用无法写入已提交文件；由父提交完整 OID、`git rev-parse HEAD` 与最终交付报告共同绑定。
- 未改变既有 R1 证据、冻结任务包/任务书、源码、配置、门禁、模型或权限；未执行 gate/audit/push/merge。
