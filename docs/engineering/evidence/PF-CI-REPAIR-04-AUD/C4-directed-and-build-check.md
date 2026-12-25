---
title: "C4 定向检查与系统 tmpdir 隔离 build 审计"
doc_type: evidence
status: READY_FOR_REVIEW
owner: auditor-ci-repair-04
last_verified: 2026-12-25
verified_against: ec9d60d0ac3272de11c0246961aced25e6124bb0
---

# C4 — typecheck、docs:check、隔离 build

判据结论：**met**。

## 审计工作树内（无 build）

- 运行前 `scripts/sample-test-procs.sh` 输出为空（`logs/C4-directed-pre.ps.txt`）。
- `/usr/bin/time -p npm run typecheck`：exit **0**，`tsc --noEmit` 无错误，real 0.84s（`logs/C4-typecheck.log/.exitcode`）。
- `/usr/bin/time -p npm run docs:check`：exit **0**，输出 `文档校验通过（启动包 v4.6，工具 0.1.0）`，real 0.17s（`logs/C4-docs-check.log/.exitcode`）。

## 系统 tmpdir 隔离 build

- 从未改动的绑定提交 `git archive D_CI4 | tar -x -C $T` 导出到系统 `/tmp/pf-ci4-aud-build.*`；该副本无 `.git` 元数据，仅临时符号链接既有 `/Applications/My_everything/dsh/project-flow/node_modules` 作只读构建依赖。
- 在隔离副本中 `/usr/bin/time -p npm run build`：exit **0**，`tsc -p tsconfig.build.json && node scripts/build-info.mjs` 成功，real 0.53s。日志 `logs/C4-build.log`、元数据 `logs/C4-build-meta.txt`、退出标量 `logs/C4-build.exitcode`。
- `dist/build-info.json` 真实生成且 `JSON.parse` 通过；SHA-256 `20781f1c7fe1d41b043e02df9bf0d1b7fd4240c43d1201c2b3a0a9d3c48b58eb`，内容存档 `logs/C4-build-info.json`：name=`project-flow`、version=`0.1.0`、commit=`null`、dirty=`false`、builtAt=`2026-12-25T02:51:18.109Z`、node=`v24.14.1`。副本无 `.git`，因此 build-info 打印 `(no git)` 并将 commit 记 null 属脚本正常路径，不改变 exit 0。
- 隔离副本 `dist/` 已列出并随临时目录清理；审计工作树 build 前后均无 `dist/`，`git diff --name-status D --` 为空。仅允许的审计证据以未跟踪文件存在，未改 D 的任何跟踪内容。

## 环境重试披露

第一次隔离 build 误将临时 `node_modules` 指向缺少依赖的审计工作树目录，导致 `tsc: command not found`、无 dist 生成；该失败环境尝试原样保留为 `logs/C4-build-attempt1.log` / `C4-build-attempt1-meta.txt` / `C4-build-attempt1-wrapper.exitcode`（日志内部 `build_exit=127`），不冒充通过。第二次改为指向主仓已安装的只读依赖目录，得到上述 exit 0。此为审计环境修正，非被审代码缺陷。
