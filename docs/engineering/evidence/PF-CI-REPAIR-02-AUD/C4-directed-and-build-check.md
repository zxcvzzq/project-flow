# C4 typecheck、docs:check 与 tmpdir build

结论：**通过（MET）**。

- 干净 D_CI 树 `npm run typecheck`：**exit 0**，`real 1.01`（`logs/C4-typecheck.log`）。
- 干净 D_CI 树 `npm run docs:check`：**exit 0**，输出“文档校验通过（启动包 v4.6，工具 0.1.0）”（`logs/C4-docs-check.log`）。
- 隔离 build：用 `git archive D_CI | tar -x -C <系统 tmpdir>` 导出，未在 D_CI 树内 build。首次因临时副本无 `node_modules` 报 `tsc: command not found`（exit 127，环境性尝试，保留于 `logs/C4-build-no-node-modules.log`）；将临时副本的 `node_modules` 链接到主工作树同一 lockfile 的依赖后，`npm run build` **exit 0**，`real 0.53`。
- 生成并解析 `dist/build-info.json`：`name=project-flow`、`version=0.1.0`、`commit=null`（archive 无 `.git`，构建脚本按既有逻辑输出 no git）、`dirty=false`、`builtAt` 与 `node=v24.14.1` 合法；副本 JSON 保存在 `logs/C4-build-info.json`。
- D_CI 的 `C4-pre.git-status.txt` 与 `C4-post.git-status.txt` 均 0 字节，跑完仍 clean；未将 `dist/` 写回仓库。

证据：`logs/C4-{typecheck,docs-check,build}.log`、对应 `.exitcode`、`logs/C4-commands.log`、`logs/C4-build.tmpdir.txt`。
