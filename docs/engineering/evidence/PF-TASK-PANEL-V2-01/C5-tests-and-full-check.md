# C5 · 先红后绿、离线全覆盖测试、插件 5 套回归与干净树 OP-008 独占全量门禁

## 先红 → 后绿（原件日志）

- 红：把本次新增/更新的测试文件（`tests/progress.test.ts`、`tests/active-runs.test.ts`、`dsh-pf-route-config/test/{bundle,progress-service,host-progress-endpoint}.test.mjs`）覆盖到基线 080af00 的 `git archive` 快照 `/tmp/pf-panel-v2-baseline` 后运行：
  - `node --test tests/progress.test.ts tests/active-runs.test.ts` → **exit 1**（新模块 `src/core/active-runs.ts` 不存在 / 缺 `formatDisplayTitle` 导出，`logs/red-root.log`、`logs/red-root.exit`）。
  - `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs` → **exit 1**（静态断言失败：默认 Tab 非 progress、缺 `--pf-*` tokens、默认 scope 仍为 all、argv 缺 `--now`、无 `formatDisplayTitle` 导出；`logs/red-plugin.log`、`logs/red-plugin.exit`）。
- 绿（实现完成后同一命令）：
  - `node --test tests/progress.test.ts tests/active-runs.test.ts` → **exit 0**，`tests 60 / pass 60 / fail 0 / skipped 0 / todo 0`（`logs/green-root.log`、`logs/green-root.exit`）。
  - `node --test dsh-pf-route-config/test/bundle.test.mjs dsh-pf-route-config/test/progress-service.test.mjs dsh-pf-route-config/test/host-progress-endpoint.test.mjs` → **exit 0**，`tests 55 / pass 55 / fail 0`（`logs/green-plugin.log`、`logs/green-plugin.exit`）。

## 定向根仓回归（A 轮，lane 空闲后执行）

`node --test tests/progress.test.ts tests/active-runs.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/cli-automation-wiring.test.ts tests/agent-runs.test.ts`

→ **exit 0**，`tests 159 / pass 159 / fail 0 / skipped 0 / todo 0`（`logs/targeted-root.log`、`logs/targeted-root.exit`）。

## 插件 5 套 + 5 份 JS 语法 + typecheck + docs:check

- `node --test dsh-pf-route-config/test/{bundle,progress-service,host-progress-endpoint,routing,service}.test.mjs` → **exit 0**，`tests 76 / pass 76 / fail 0`（`logs/plugin-five.log`、`logs/plugin-five.exit`）。
- 5 份 JS `node --check`：`index.js`、`client.js`、`src/progress-service.js`、`src/routing.js`、`src/service.js` 全部 exit 0（`logs/node-check.log`）。
- `npm run typecheck`（`tsc --noEmit`）→ **exit 0**（`logs/typecheck.log`、`logs/typecheck.exit`；首轮发现 `enrichReview` 参数类型需为 `ParsedReview`，修正后复跑 exit 0）。
- `npm run docs:check` → **exit 0**（“文档校验通过（启动包 v4.6，工具 0.1.0）”）（`logs/docs-check.log`、`logs/docs-check.exit`）。

## OP-008 独占 `/usr/bin/time -p npm run check`

- 执行对象：clean candidate D `1ca2f170141d5fbfba0aa46e17c2ca12bb621d97`（tree `da15946b84b0331e2734c8352f4a897cdd634b6b`），lead 书面 `RUN_FULLCHECK` 授权后，在 cwd=worktree 执行一次 `/usr/bin/time -p npm run check`。
- 结果：**exit 0**（`logs/full-check.exit` = `0`）；`tests 2863 / pass 2863 / fail 0 / cancelled 0 / skipped 0 / todo 0`；`duration_ms 441361.072375`；`real 442.45 / user 1766.43 / sys 542.27`（`logs/full-check.log`）。
- pre 采样（`logs/ps-pre.txt`）：matches=0（全量快照 `logs/ps-pre-full.txt`）→ 无其它 check/test/tsc 进程。
- mid 采样（`logs/ps-mid.txt` / `logs/ps-mid-full.txt`）：每 ~20s 一次（2026-12-25T00:28:06+0800 起），命中 12 → 10 → 7 → … → 0，全部为本轮 check 进程树（`/usr/bin/time -p npm run check`(92097) → `npm run check`(92098) → `sh -c npm run typecheck && npm test`(92124) → `npm test`(92159) → `node --test tests/active-runs.test.ts …`(92189) 及其 `--test-isolation=process` 子进程），无外部并发。
- post 采样（`logs/ps-post.txt`）：matches=0（全量快照 `logs/ps-post-full.txt`）→ 无残留 check/test 进程。
- 说明：日志原件仅裁剪行尾空白/文件末尾空行以通过 `git diff --check`，测试计数、断言文本与退出码保持原样；本次全量后未再改动任何源码/测试文件。
