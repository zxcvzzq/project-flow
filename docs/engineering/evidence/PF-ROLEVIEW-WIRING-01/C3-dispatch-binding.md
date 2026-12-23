# C3 · dispatch 的 role-view 选择与绑定

- `flow dispatch` 新增 `--prompt-format=full|role-view`（缺省 full）与 `--exec-contract=<file>`。空值/其它模式 exit2；full 下给 exec contract exit2；role-view 缺合同 exit2。
- role-view：读取合同后调用 `compileRoleView(contractRaw, task.role)`，把其 `view` 原字节直接作为完整 prompt（无标题/白边/playbook 添加）；`--out` 写入同一 bytes；role-view 下 stdout 也输出同一 view bytes，因此 stdout 与 `--out` 字节相同。
- 绑定先于 out 写入：比较 `contract.sources.task.sha256/byteLength` 与 E1 snapshot 任务原始 bytes、`contract.sources.book.sha256/byteLength` 与捕获的当前任务书原始 bytes，且 `contract.task.id/plan_version/role` 等于当前任务；无 book/旧任务拒绝。任何输入/合同/绑定错误 exit2、无栈、不写/不覆盖 `--out`。
- 默认 full 逐字节不变：改动前在 `17cee0b` 上对同一输入
  `node src/cli.ts dispatch --task=tests/fixtures/brief/valid.json`（cwd=repo root）记录 prompt sha256 = `a5bca7704ad35483731430af02e0072e892bb73d8fbf0b46afa488111c0628e3`（10122 bytes）；改动后同一命令与显式 `--prompt-format=full` 在测试中均复验为该 hash，full 不读取/不要求 exec contract。
- 测试覆盖：role-view stdout/out === compileRoleView view；task sha/length、book sha/length、role、id、plan_version 七类不匹配均 exit2 且 sentinel out 不变；坏 JSON/缺合同/缺 out 参数均拒绝；full+contract exit2；help 可发现。
