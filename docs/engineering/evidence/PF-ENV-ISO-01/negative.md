# PF-ENV-ISO-01 C2 negative evidence

## 输入与安全边界

所有故障输入均为本仓库 `tests/environment-isolation.test.ts` 内的本地合成声明和临时目录；用户 CLI 级夹具见 `docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.mjs`。未连接真实业务数据库或外部主机；未输出运行时变量值；未终止任何其他进程；未写入历史命令或仓外配置。

## 逐项故障输入、期望判定、实际输出/退出码与副作用

| # | 故障输入 | 期望判定（启动前） | 实际输出摘要 / 退出码 | 副作用观察 |
|---|---|---|---|---|
| 1 | 两角色声明同一端口（静态复用，`duplicate-port`） | 拒绝，`ok=false`，无 lease，不创建租约目录/工作区 | `environment isolation preflight failed: duplicate-port: roles task-a/builder and task-b/auditor declare the same port 41999.`；`doctor` exit 1，测试 CLI exit 0（测试断言通过） | `leases-not-created/` 不存在；`workspaces/a` 不存在；未启动任务 |
| 2 | 另一所有者进程绑定端口，声明复用该端口（`port-in-use`） | 预检拒绝且不杀占用者 | `preflight` 返回 `issues` 含 `port-in-use`；持有端口的本测试服务器仍 `listening=true` | 占用者保持运行；本测试 finally 自行关闭服务器 |
| 3 | 任务 A 已 lease 的动态端口被任务 B 显式复用（`lease-conflict`） | 第二任务启动前拒绝 | 第二任务 `ok=false`，`issues` 含 `lease-conflict`；无返回 lease | 第一任务 lease 保持，测试 finally 释放自己的 lease |
| 4 | 两角色相同 `databaseKey`（`duplicate-database-key`） | 拒绝，不创建 lease/工作区 | `environment isolation preflight failed: duplicate-database-key: roles task-a/builder and task-b/auditor declare the same databaseKey "same-db".`；`doctor` exit 1 | 无数据库文件/连接；无 lease 目录 |
| 5 | 两角色可写依赖目录经符号链接指向同一共享目录 / 依赖目录在工作区外 | 拒绝（`duplicate-dependency-dir` / `dependency-outside-workspace`） | `doctor` D9 fail，消息含 `dependency-outside-workspace` 与 `duplicate-dependency-dir`；check 失败 | 未启动任务，未写入共享目录 |
| 6 | 必需环境变量缺失（`env-missing`） | 拒绝；只报告变量名与来源/存在性 | `environment isolation preflight failed: env-missing: role task-a/builder is missing required runtime environment variable PF_ISO_MISSING_FIXTURE (source runtime; value not read into output).`；`doctor` exit 1 | 报告仅含 `{name, source:"runtime", required, present}`；合成密钥值未出现在报告 stdout/stderr |
| 7 | 目标根漂移 / 目标 HEAD 漂移 / HEAD 无法核实 | 分别拒绝（`target-drift` / `target-head-drift` / `target-head-unverified`） | `doctor` D9 fail：`target-drift: observed target root does not match the declared target.root.`；库函数测试分别断言 head drift 与 null head 拒绝 | 未创建 lease/工作区 |
| 8 | `test.offline=false`、缺 clock、合法注入 clock 缺 `at`、未知字段、非法端口/环境变量名/目标 OID | 解析阶段失败并给出 hint，不进入预检 | `doctor` D9 fail：`environment isolation declaration is invalid: ... offline must be true`，exit 1；测试逐一断言 `EnvironmentIsolationError` 且 hint 非空 | 未写文件、未绑定端口 |
| 9 | 坏 JSON 声明 | 用户 CLI 报 D9 fail，无堆栈 | `doctor --json` exit 1，D9 fail 消息含 `JSON`/读取错误，stderr 为空、无堆栈行 | 不修改声明与项目文件 |

## 原始输出（用户 CLI 夹具，完整）

```text
$ node docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.mjs
{"label":"positive-two-independent-roles","exitCode":0,"expectedExitCode":0,"d9Status":"ok","expectedD9":"ok","d9Message":"environment isolation preflight passed (2 role(s); offline and clock strategies declared)","secretLeaked":false,"workspaceCreated":false,"stderr":""}
{"label":"reused-port","exitCode":1,"expectedExitCode":1,"d9Status":"fail","expectedD9":"fail","d9Message":"environment isolation preflight failed: duplicate-port: roles task-a/builder and task-b/auditor declare the same port 41999.","secretLeaked":false,"workspaceCreated":false,"stderr":""}
{"label":"same-database-key","exitCode":1,"expectedExitCode":1,"d9Status":"fail","expectedD9":"fail","d9Message":"environment isolation preflight failed: duplicate-database-key: roles task-a/builder and task-b/auditor declare the same databaseKey \"same-db\".","secretLeaked":false,"workspaceCreated":false,"stderr":""}
{"label":"same-writable-dependency-dir","exitCode":1,"expectedExitCode":1,"d9Status":"fail","expectedD9":"fail","d9Message":"environment isolation preflight failed: dependency-outside-workspace: role task-a/builder writableDependencyDir must stay inside its own workspace.; dependency-outside-workspace: role task-b/auditor writableDependencyDir must stay inside its own workspace.; duplicate-dependency-dir: roles task-a/builder and task-b/auditor share the same writable dependency directory.","secretLeaked":false,"workspaceCreated":false,"stderr":""}
{"label":"missing-required-variable","exitCode":1,"expectedExitCode":1,"d9Status":"fail","expectedD9":"fail","d9Message":"environment isolation preflight failed: env-missing: role task-a/builder is missing required runtime environment variable PF_ISO_MISSING_FIXTURE (source runtime; value not read into output).","secretLeaked":false,"workspaceCreated":false,"stderr":""}
{"label":"target-drift","exitCode":1,"expectedExitCode":1,"d9Status":"fail","expectedD9":"fail","d9Message":"environment isolation preflight failed: target-drift: observed target root does not match the declared target.root.","secretLeaked":false,"workspaceCreated":false,"stderr":""}
{"label":"offline-disabled","exitCode":1,"expectedExitCode":1,"d9Status":"fail","expectedD9":"fail","d9Message":"environment isolation declaration is invalid: environment isolation roles[0].test.offline must be true. Hint: This package runs benign offline fixtures only; external network and business DB targets are not allowed.","secretLeaked":false,"workspaceCreated":false,"stderr":""}
[exit code: 0]
```

原件：`docs/engineering/evidence/PF-ENV-ISO-01/raw/doctor-fixtures.log`。

## 普通无效输入保持

既有 doctor 配置/目录/索引/FLOW_HOME 错误路径和 gate environment 严格配置错误路径未被改动；回归测试结果见 `docs/engineering/evidence/PF-ENV-ISO-01/raw/full-check.log`。
