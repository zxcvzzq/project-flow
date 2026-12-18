# C2 离线预检

同一套固定合成数据逐字段改变 taskId、role、executor、model、cwd、sessionRef、packageBlob、inputSha256，逐项断言结构化 `binding-changed` 和唯一变化字段。缺失观测、不可用或在用各有自己的原因；错绑观测不允许代替原会话；不完整记录、未经标记的检查点、错误格式、相对或非规范 cwd 都不能通过。不存在会话猜测或自动重开路径。

命令：`node --test tests/role-session.test.ts`。先红原件 `raw/base-red.stdout`/ `raw/base-red.exit`，后绿原件 `raw/focused.stdout`/ `raw/focused.exit`。模块只有值比较与 POSIX 路径字符串规范检查，无磁盘/网络/子进程调用；随后对比 CLI、执行器以及模型配置路径均未改动。实际会话状态、检查点可靠性与竞态未测试。
