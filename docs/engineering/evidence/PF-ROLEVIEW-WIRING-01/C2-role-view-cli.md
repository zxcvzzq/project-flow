# C2 · flow role-view 正式 CLI

- 实现：`src/commands/role-view.ts` 直接调用已验收 `compileRoleView` / `checkRoleView`（core 原字节输出）。
- 命令：`flow role-view compile --contract=<file> --role=<builder|auditor|reviewer|ops> --out=<file> [--force] [--json]`；`flow role-view check --contract=<file> --role=<role> --view=<file> [--json]`；`--help` / `flow help role-view`。
- 退出码：成功 0；语义拒绝（坏合同、非法角色、view 漂移）1；参数/IO/覆盖拒绝 2。错误无栈。
- 原子写：同目录临时文件 + fsync + rename；无 `--force` 拒绝已存在 `--out`；成功前/失败后均不留下部分 out；编译失败不建 out。
- check 只读：以合同+角色重新编译并比较完整 bytes（core `checkRoleView`），不信任 view 自报 hash；篡改 view 在测试中返回 exit 1 且 finding `ROLE_VIEW_DRIFT`，原文件未被改写。
- `--json` 成功含 `schemaVersion:1, ok:true, command, role, contractSha256`（compile 含 `viewSha256`；check 含 `viewSha256`/`expectedViewSha256`）；失败含稳定 `findings`（数组）。
- 帮助与实现均声明离线：不运行模型、不访问网络、不调用宿主/运行时服务。
- 测试断言见 `tests/role-view-wiring.test.ts`：compile 文件字节 === `compileRoleView(...).view` 且 hash 匹配；JSON 字段、exit codes、覆盖拒绝与 `--force`、语义失败无 out、缺参数/缺文件 exit2、坏角色 exit1。
