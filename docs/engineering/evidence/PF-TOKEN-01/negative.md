# PF-TOKEN-01 · 普通离线反例

- 相同 alias 的两个独立合成流可报告不同的 resolved model；requested 来源为当前调用参数，不拿 alias 填实到服务身份。
- 嵌套 item 消息里的模型/消费文字不计，普通 stdout 或未显式启用 JSON 的执行器不计。乱序事件、错 thread、多个完成、缺 resume 事件 ID 均不产生可计费事实。
- 缺失 cache/total、负数、小数、超出 input 的 cached_input_tokens 均留 null，不生成估算值，也不混淆零；来源元数据缺失不留实际 resolved 值。
- 稳定 session/event ID 相同且内容同一只计一次，内容冲突不过账，跨任务复用不重复记费、不假定归属。缺来源或身份不足不得生成独立审阅成就；A2 不改 A3 的角色、事实核验层，也不改变路由评分。
- 真实供应商没有验证。输出 digest 用于原件勾稽，不是身份、独立性、费率或发票证明；账本不保存 prompt、原始全输出或凭据。
