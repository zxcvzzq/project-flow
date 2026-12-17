# PF-SLICE-01 Next-round 反例证据（Builder 自检）

> 性质：Builder 自检，非独立复核；反例均由本地普通合成 fixture 与纯文本校验执行，校验器不执行报告中的自由命令。边界：未改冻结 `r2/` 重放输入与 `recovery/` 旧证据。

## 1. 五处 hole 的针对性反例

| 范围 | 故障/越权输入 | 期望判定 | 实际结果（测试通过即命中拒绝） |
|---|---|---|---|
| F01 | 将当前硬约束 2 改为“新声明必须使用 `historical-r2`”而保留其他措辞 | 拒绝，报当前条款格式命名缺失/反转 | 通过（新增 `historical-separation` mutation 断言报错） |
| F01 | 既有退休引文/围栏/blockquote/重复编号/语义反转反例 | 拒绝或不采信退休引文 | 通过（R4b 与既有 mutation 保持） |
| F02 | 同一状态键、不同临界区 ID、同一写者的两个写切片无先后依赖 | 拒绝，报同一状态键多个切片必须声明先后依赖 | 通过 |
| F02 | 同一状态键、不同临界区 ID 且后序切片声明依赖 | 接受且保持串行写者/独立查询 | 通过 |
| F03 | 观测列表包含重复 `observation_id`（重复/副本试图替换真实结果） | 拒绝，报重复 observation_id | 通过 |
| F03 | 调用方自述的报告副本作为合法形态的受控观测比较器 | 拒绝，报必须来自受控 runner 实际运行 | 通过 |
| F03 | snapshot/command/exit/output 与受控观测不一致、catalog 误标 publish、exit 1 记 2 | 拒绝 | 通过（R4a F03 保持） |
| F05 | 不同提交（before）的 localization 成功运行，fixture 字节与输出和 after 完全相同，冒充当前影响面证据 | 拒绝，报 snapshot 未绑定当前修复后提交 | 通过 |
| F05 | 纯文本成功、catalog 输出冒充 localization、UNRUN 影响面 | 拒绝或保持待验 | 通过（R4a F05 / F03-F05 controls 保持） |
| F06 | 非冻结调用新渲染 `historical-r2` legacy 报告并引用普通成功摘录 | 拒绝，报 historical-r2 仅用于冻结旧矩阵重放 | 通过（新增 F06 negative） |
| F06 | 冻结 R2 矩阵原样重放（17 例） | 17/17 按预期 | 通过（`logs/r2-matrix.log`） |
| F04 | 缺失/重复/未声明 finding 小节 | 拒绝 | 通过（未改逻辑；正例迁移后仍绿） |

## 2. 副作用与边界

- 测试仅写系统临时目录（`TMPDIR` 指向普通临时目录）；未写历史 `r2/`/`recovery/`，新证据仅在 `next-round/`。
- 无网络、端口、DB、凭据、外部系统、个人配置、权限变更或报告自由命令执行。
- 首次普通 `npm test` 出现 1 例基线 `managed-job-cli` M4 restart recovery 时序失败，已保留原日志并隔离重跑通过；完整 fresh rerun 1236/1236 通过，未改基线源码。
- 正式独立复验、签审、gate/approval/merge/push/release/sign 未执行；真实业务回归保持待验。
