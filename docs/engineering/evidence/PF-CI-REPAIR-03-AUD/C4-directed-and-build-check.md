# C4 — typecheck、docs:check 与 tmpdir 隔离 build

- 干净 D 上 `npm run typecheck` **exit 0**；`npm run docs:check` **exit 0**，输出 `文档校验通过（启动包 v4.6，工具 0.1.0）。`（`logs/C4-directed.log`）。
- 用 `git archive D | tar -x -C /tmp/pf-ci3-audit-build.t5NRmx` 导出副本（6730 files），仅在 tmp 中软链原仓库只读 `node_modules` 以提供 `tsc`/`@types/node`；`npm run build` -> **exit 0**，`dist/build-info.json` 为合法 JSON：`name=project-flow`、`version=0.1.0`、`commit=null`（archive 无 `.git`，`scripts/build-info.mjs` 的既有分支返回 null）、`dirty=false`、合法 ISO `builtAt`、`node=v24.14.1`；校验 `valid:true`（`logs/C4-build.log`、`C4-build-meta.txt`）。
- 跑后 D `git status --porcelain` 0 行、D 下不存在 `dist/`（`logs/C4-build.log` 尾部 `post_status_lines=0`、`dist_in_D=no`）；tmp 副本已清理，未在 D 写构建产物。
