# PF-SLICE-01 Recovery 反例证据（Builder 自检）

> 性质：新 Builder 恢复轮次的 Builder 自检，非独立复核；不声称整体包已接受。反例由 `tests/slice-template.test.ts` 中的普通合成 fixture 与纯文本校验执行，校验器不执行报告中的自由命令。

## 1. 命令与退出码

```text
$ node --test tests/slice-template.test.ts
exit=0；tests 21 / pass 21 / fail 0 / skipped 0（`logs/targeted.log`）

$ node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs
exit=0；cases 17 / accepted_as_expected 17 / all_accepted_as_expected true（`logs/r2-matrix.log`）
```

## 2. F01–F06 反例对照

| 范围 | 对照输入/故障 | 期望判定 | 实际结果（测试通过即命中拒绝） |
|---|---|---|---|
| F01 | 当前规则 1 改为“可以相同”，同行保留“已废止/历史引文”旧措辞 | 拒绝，真实原因 `identical-originals` | 通过（当前规则缺失被拒，退休引文不计） |
| F01 | 当前规则 2 改为“可以只对修复后提交实际运行”，保留旧引文 | 拒绝，真实原因 `before-required` | 通过 |
| F01 | 删除当前条款，仅在 blockquote/fence 中保留旧措辞 | 拒绝（引用不能替代当前规则） | 通过（`identical-originals` 缺失） |
| F01 | 反转当前规则后追加重复编号 `1.` 并写回旧句 | 拒绝重复编号且不采信 | 通过（`当前硬约束编号重复：1` 与缺失错误） |
| F01 | 健康模板后追加 blockquote/fenced 退休示例 | 接受 | 通过（`checkRepairTemplateText` 返回 `[]`） |
| F01 | 既有直接反转 mutation（单写者/只读共享/未来依赖/待验/顺手重构等） | 拒绝 | 通过（既有 F01 mutation 用例保持） |
| F02 | 未来依赖、缺失冻结依赖、查询共享写者状态、错误未触碰临界区 | 拒绝 | 通过；外部冻结依赖不进入本地环图、依赖批内写者的查询被延后并拒绝列为并行 |
| F03 | 缺失修复前执行记录、前后原件相同、发明原件/错哈希/不可解析引用、错 output/错日志类型/缺失原件 | 拒绝 | 通过（F01/F03 control、F03 negative） |
| F03 | `new-format` 受控观测：catalog 误标 publish、exit 1 记为 2、命令/观测不匹配 | 拒绝 | 通过（R4a F03 new-format 用例） |
| F04 | 缺少、重复、未声明 finding 小节 | 拒绝 | 通过；两个 finding 正例通过 |
| F05 | 已执行影响面无证据原件、UNRUN 影响面、纯文本成功、catalog 观测冒充 localization、错声明 outcome | 拒绝/保持待验 | 通过（F05 negative、R4a F05 用例） |
| F05 | 影响面证据与精确命名检查无关或使用其他普通检查输出 | 拒绝 | 通过（测试断言相关错误） |
| F06 | 冻结 R2 矩阵经 `historical-r2` 原样重放，不与新格式混用 | 17/17 accepted as expected | 通过（`logs/r2-matrix.log`，独立于 `recovery/` 新格式观测） |

## 3. 副作用与边界

- 测试与观测仅写系统临时目录或 `docs/engineering/evidence/PF-SLICE-01/recovery/` 内文件；无网络、端口、DB、凭据、个人配置、权限变更或写集外变更。
- 旧 R2 历史日志未重新生成；旧历史证据不作为本轮当前通过证据。
- 普通测试入口在会话默认 `TMPDIR` 下的挂起/基线非切片失败已记为环境排障证据；普通临时目录下完整 `npm test` 为 1235/1235 通过（见 `positive.md` 与 `logs/`），不作为独立复核或旧历史证据。
- 独立复验、真实 Planner/多进程/业务模块/目录本地化回归仍未执行；该项保持 `未执行：待验`。
