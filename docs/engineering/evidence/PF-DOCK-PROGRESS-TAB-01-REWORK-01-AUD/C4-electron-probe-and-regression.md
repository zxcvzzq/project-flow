# C4 — 真实 Electron 只读探针、插件 5 套回归与静态检查

均在绑定 D_REWORK 工作树（HEAD=`ca2aaa34b2ac8589c7527dc52d3a5ce825363017`，tree=`6ccf1298d62b417af0ac5b2dcf965396901fc4a0`）内只读运行；未重启 DSH、未点击 UI、未从 GUI 模式启动打包应用。工作树运行后 `git status --porcelain` 仍为 0 行。

## 真实打包 Electron 只读探针

本机存在可执行文件 `/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT`（`-rwxr-xr-x@ ... 52960 ... Dec 16 22:19`）。完整命令（`raw/C4-electron-probe-command.txt`）：

```sh
/usr/bin/time -p env ELECTRON_RUN_AS_NODE=1 GIT_OPTIONAL_LOCKS=0 GIT_TERMINAL_PROMPT=0 "/Applications/DSH NEXT.app/Contents/MacOS/DSH NEXT" src/cli.ts progress --dir=. --review-scope=all --review-limit=1 --json
```

（`env` 仅给该子进程设置变量，父进程/DSH 宿主环境未被导出；不使用 `env -i`，沿用当前 PATH/HOME 使打包 Electron 可作为 Node CLI 解析 `src/cli.ts`。）

实测结果：
- exit **0**（`raw/C4-electron-probe.exit`）；stdout 14315 字节（`raw/C4-electron-probe.stdout.json`）；stderr **0 字节**（`raw/C4-electron-probe.stderr.log`）。
- 用 `node -e JSON.parse(...)` 独立解析 stdout 成功（`JSON_PARSE_EXIT=0`）：`schemaVersion: 1`、`ok: true`、`command: "progress"`、`boundary: "read-only-progress-projection"`、`asOf: "ca2aaa34b2ac8589c7527dc52d3a5ce825363017"`、`tasks: 2`、`waves: 2`、`diagnostics: 0`。
- 探针只读取当前 D 工作树的 `progress` 投影，没有写仓库、没有启动真实 DSH 窗口；只读边界由输出 `boundary` 字段与 `progress --json` 命令语义可见。

## 插件 5 份离线测试（逐份独立运行，均 exit 0）

命令：`node --test dsh-pf-route-config/test/<name>.test.mjs`；日志与退出码在 `raw/C4-test-<name>.log|.exit`，汇总 `raw/C4-directed-summary.txt`。

| 测试文件 | tests | pass | fail/cancelled/skipped/todo | exit |
|---|---:|---:|---|---:|
| `bundle.test.mjs` | 8 | 8 | 0/0/0/0 | 0 |
| `routing.test.mjs` | 13 | 13 | 0/0/0/0 | 0 |
| `service.test.mjs` | 8 | 8 | 0/0/0/0 | 0 |
| `progress-service.test.mjs` | 27 | 27 | 0/0/0/0 | 0 |
| `host-progress-endpoint.test.mjs` | 10 | 10 | 0/0/0/0 | 0 |
| 合计 | **66** | **66** | 0/0/0/0 | 0 |

## 5 份插件 JS 的 node --check

逐个运行 `node --check <file>`；`raw/C4-node-check-exits.txt` 记录 5 个文件均为 exit 0：`dsh-pf-route-config/client.js`、`dsh-pf-route-config/index.js`、`dsh-pf-route-config/src/progress-service.js`、`dsh-pf-route-config/src/routing.js`、`dsh-pf-route-config/src/service.js`（`raw/C4-node-check.log` 汇聚为空语法错误输出，退出码逐项另存）。

## typecheck 与 docs:check

- `npm run typecheck` → exit **0**（`raw/C4-typecheck.exit`；日志为 `tsc --noEmit` 无告警）。
- `npm run docs:check` → exit **0**（`raw/C4-docs-check.exit`；输出 `文档校验通过（启动包 v4.6，工具 0.1.0）。`）。

## 结论

真实打包 Electron 在显式 `ELECTRON_RUN_AS_NODE=1` 下只读 `progress --json` 探针 exit 0、stdout 可解析且 stderr 为空；插件 5 套 66/66、5 份 JS `node --check`、typecheck、docs:check 均真实 exit 0。**C4 met。**
