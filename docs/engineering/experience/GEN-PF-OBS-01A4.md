# LESSON-GEN 候选：stdio 子协议进程"先写 stdout 再 process.exit()"在管道下丢包，必须同步写或设 exitCode 自然退出

- 成熟度：E1_EVIDENCED
- 作用域：GLOBAL
- 状态：PROPOSED
- 主题标签：子进程 stdout 管道、process.exit 竞态、writeSync、JSON-RPC stdio、静默丢输出
- 责任人：启动包维护者
- 创建时间 / 最后复核时间 / 下次复核条件：2026-12-04 / 2026-12-04 / 运行时明确保证退出前 flush 管道，或统一改用显式 flush 封装时
- 来源问题 / 任务 / 提交 / 版本：`SRC-001`（内部项目，已脱敏）

## 结论（一句话）

短生命周期 CLI 把机器可读信封写到 stdout 后立即 `process.exit()`：stdout 是文件时写入同步、看不出问题；
被父进程以管道捕获（JSON-RPC stdio 服务器 spawn 子适配器最典型）时，未 flush 的数据被丢弃且退出码
仍为 0，父侧只看到"成功但空输出"，症状酷似上游数据缺失、极易误诊。协议面退出必须二选一：用
`writeSync(1, payload)` 同步落盘后再 exit，或设 `process.exitCode` 让事件循环自然结束。

## 六字段

- 触发信号：子进程直跑/重定向文件全绿，但经管道捕获时输出整段为空（或非 JSON），退出码却正常；
  同一命令小 payload 偶发通过、大 payload 稳定失败（缓冲区竞态窗口随体积变化）。
- 一句话结论：凡"输出一份完整机器信封然后退出"的 CLI，禁止 `process.stdout.write(...)` +
  `process.exit(...)` 组合；同步 `writeSync(1, ...)` 或 `process.exitCode = n` 不显式 exit，
  并把"管道捕获"作为该面的必测形态。
- 证据：内部工具链中 MCP stdio 服务器捕获子适配器输出报"非信封输出（exit 0）"，同参数直接运行
  正常；改为 writeSync 后，管道面回归用例与端到端实录同时转绿（用例先红后绿记录随交付回执留存）。
- 适用范围：Node（及其他把管道写设为异步的运行时）的 spawn/exec 协议链路：JSON-RPC stdio、
  git hooks 输出、构建工具子命令；纯交互 TTY 或只写文件的场景不受影响。
- 失效条件：运行时明确同步化管道写或 exit 前强制 flush（行为契约变化）；或统一封装了
  "写完等 drain"的工具函数后，本经验并入封装层文档。
- 复核日期：2027-03-04
