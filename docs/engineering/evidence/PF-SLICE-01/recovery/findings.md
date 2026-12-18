# PF-SLICE-01 Recovery 逐 finding 对照表（Builder 自检）

> 绑定：基线 `1a682b60a2e49841a7cb8d91f397b1dea0b154f6`；本候选为唯一直接子提交（完整 OID 见最终报告，不自引用）。
> 本表只记录本轮恢复轮次的 Builder 自检；独立复验未执行，不声称整体包已接受。旧历史审计结论未复制为本轮证据。

| Finding | 本轮状态（Builder 自检） | 语义与控制 | 命令 / 退出码 / 实际输出 | 原件 |
|---|---|---|---|---|
| F01 | 恢复保留，待独立复验 | 只解析当前第 4 节连续编号硬约束；退休引文/围栏/blockquote/引号/重复编号不能作为当前规则；健康模板与退休示例正确文档通过 | `node --test tests/slice-template.test.ts` → exit 0，21/21，F01 R4b 用例通过 | `logs/targeted.log`、`negative.md` |
| F02 | 恢复保留，待独立复验 | 外部冻结依赖视为已满足且不入本地环图；依赖批内写者的查询延后且不得列并行；写者按依赖顺序串行 | 同上，F02 正反用例通过 | `logs/targeted.log` |
| F03 | 恢复保留，待独立复验 | 执行记录结构化绑定 snapshot/command/exit/output；new-format 绑定受控观测 observation_id 及 fixture_kind/command/exit/output | 同上，F03/R4a F03 用例通过；fresh 合成观测 `exit 1`→`PUBLISH_REJECT draft`、`exit 0`→`PUBLISH_OK queued` 写入 observations | `logs/targeted.log`、`observations.json`、`logs/observations-run.log` |
| F04 | 恢复保留，待独立复验 | Finding 清单与逐 finding 小节一一对应；缺失/重复/未声明拒绝；两 finding 正例通过 | 同上，F04 用例通过 | `logs/targeted.log` |
| F05 | 恢复保留，待独立复验 | 已执行影响面需精确命名结构化记录；new-format 绑定精确检查观测与 output_sha256；纯文本/其他检查输出不能冒充；未执行保持待验 | 同上，F05/R4a F05 用例通过；fresh impact_records 仅引用发布前置检查与目录本地化检查的精确观测 | `logs/targeted.log`、`observations.json` |
| F06 | 恢复保留，待独立复验 | 冻结 R2 fixture/矩阵独立原样重放（17/17），`historical-r2` 仅用于历史重放，新格式证据独立在 recovery/ | `node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs` → exit 0，cases 17 / all_accepted_as_expected true | `logs/r2-matrix.log` |

## 未验证 / 缺失项（诚实记录）

- 独立 Sol/Dot 复验、签审与状态设置未执行；本轮仅 Builder 自检，不声称整体包接受。
- 旧 R1 根证据、R3/R4a/R4b 历史日志与历史审计材料未重新生成；旧提交对象不可用，不声称其可达或等于本候选。仅恢复可恢复的冻结 R2 fixture/矩阵/文档并标为历史冻结输入。
- `recovery/manifest.json` 不含自身哈希（自引用）；回执位于 `recovery/` 外且在 manifest 生成后定稿，不列入 manifest items。
- 真实 Planner 调度、多进程并发、真实业务模块与目录本地化回归未执行，保持 `未执行：待验`。
- 首次普通 `npm test` 在会话默认 `TMPDIR`（祖先 git 工作树内）下挂起/出现 36 个基线非本切片失败，已作为 fresh 环境排障日志保留；改用普通临时目录后 gate 两文件 27/27、完整 `npm test` 1235/1235 通过，不据此声称旧历史日志或旧提交可复现。
- 条款解析覆盖约定的 Markdown 结构；非标准 Markdown 方言/异常排版绕过未验证。
- 仅普通合成工作流检查；无网络、凭据、安全复现、gate/approval/merge/push/sign/release 或权限变更。
