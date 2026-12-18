# C1 外部实测未执行；仅有离线元数据正例

- 直接父提交：845bcc57a7289c46ccde088b56bc9d866b6459ab。
- 本轮以固定假数据比较已保存的绑定、调用请求和同一绑定的可用性观测；唯一正结果为 `metadata-only / exact-snapshot-match`。
- 命令：`node --test tests/role-session.test.ts`；原件见 `raw/focused.stdout` 和 `raw/focused.exit`。
- 不构成真实角色、模型、会话、无副作用中断或恢复计数的证据。未启动或恢复执行器，从未请求提供商或读取会话历史；单一逻辑交付与恢复次数 +1 未验证。
