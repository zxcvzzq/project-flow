# C4 · run 真正使用所选的提示与失败边界

- `flow run` 新增同一对选项；无新选项时 promptFormat 保持 full，走原来 dispatch/playbook 路径。
- role-view 经同一 `buildDispatchPrompt` 校验与编译链路；返回的 `view` 即 `prompt`，经既有 `renderCommand` -> `spawnSync(input: rendered.stdin)` 作为执行器 stdin 原字节发送。
- 测试 fake executor（node 单行脚本）捕获 stdin：断言捕获文件字节 === `compileRoleView(contract).view`；fake 通过 stdout 回 legacy receipt，run exit0。
- `--dry-run`：在 role-view 下仍执行合同/绑定/编译校验；报告增加 `Prompt format: role-view (...)` 与 `Role view preview (dry-run, first 180 chars): ...`，与 full 报告区分；不 spawn、不写 agent-runs/quota ledger（测试断言 sentinel 不存在且 ledger 文件不存在）。
- 失败边界：早期 `runTask` 校验（坏模式/缺合同/full+合同）在任何账本/证据/执行器前抛 `RunInputError` exit2；绑定/编译错误在 dispatch 内抛 `DispatchInputError`，run 转为 `RunInputError` exit2；测试逐一断言无 attempt sentinel、无 agent-runs/quota 文件、无栈。
- `--managed`：在 `acceptManagedRun` 之前对任何 `--prompt-format`/`--exec-contract` 传入均 exit2，并明确提示 no managed job was accepted；测试断言 ledger-root 未创建。
- 默认 run 不变：改动前在 `17cee0b` 记录 dry-run 输出 sha256 = `0dbb9585854a16dcc621736b1463f61897d53879f095cdabcc3f9dd5a9cc76c4`；改动后默认与显式 `--prompt-format=full` 测试复验相同 bytes/hash。
