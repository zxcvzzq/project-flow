# PF-TOKEN-01 · 普通离线采集

测试入口是实际 flow run --json、flow runs --json 与 flow runs 文本模式，目标是一次性普通 Git 夹具、一个本地假 Codex 命令及自建 JSONL；没有连接实际渠道。该事件 input=11、output=7、cacheRead=3，cacheWrite/total=null。缓存读是 input 的子集，不叠到 input。运行时 session 元数据与既有运行者本地 session 分开，源定位包含 native thread、event 和确切 JSONL 行的 SHA-256。

聚合 API 区分出数事件的计数、未知桶、唯一尝试数和可知时长；按调用者提供的**已验收任务 ID 集合**汇总与分组，不以 delivered 或 process exit 替代验收。跨任务同事件全局仅算一次，但不能被各任务各记一次；任务归属不明的用量保持未知。无已知数的总和为 null；已知零仍计入分母。

未提供任何已授权脱敏真实服务原件，真实渠道 Session/模型/用量逐项对账 **未验证**。标准 Codex JSONL 缺实际 provider/model 字段时保留 null；允许有显式 adapter 报告，但不作服务端独立证明。其它渠道、非 JSON 配置、非 native argv、固定来源无法核对也保持未知。不改变执行器配置，不翻阅广泛外部日志。
