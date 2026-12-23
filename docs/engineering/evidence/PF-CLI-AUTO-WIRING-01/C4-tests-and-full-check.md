# C4 · 先红后绿、整批定向回归与独占全量 npm run check

- 任务：PF-CLI-AUTO-WIRING-01
- 基线：S_W2 = `376e85834cf0da4eb1a829e046251ff7a00a5b35`
- 工作树 cwd（全部命令）：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wiring-01`

## 先红（未改 src/cli.ts）

命令：`node --test tests/cli-automation-wiring.test.ts`
结果：exit 1；tests 31 / pass 5 / fail 26 / cancelled 0 / skipped 0 / todo 0 / duration_ms 8606.461125；real 8.65s。
日志：`logs/C4-red-before-wiring.log`。失败为主路由未接入导致的 unknown command/subcommand（新命令测试 26 个红），既有命令 5 个旧基线用例绿，符合“先红”预期。

## 接线后失败尝试（保留真实失败日志）

- attempt1：`logs/C4-wiring-attempt1-failed.log` — exit 1；tests 31 / pass 26 / fail 5 / duration_ms 18220.795375；夹具细节：dispatch 无 role card 的合法 warning、夹具回执缺 CR-06 红绿记录、回执自声明触发 CR-12 warning、receipt-helper 工具多行 JSON 解析。
- attempt2：`logs/C4-wiring-attempt2-failed.log` — exit 1；tests 31 / pass 29 / fail 2 / duration_ms 18486.285459；剩两个 L-001 对账用例仍以 parseSingleLine 解析 receipt-helper 的多行 JSON。

## 后绿（同一命令）

命令：`node --test tests/cli-automation-wiring.test.ts`
结果：exit 0；tests 31 / pass 31 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 18902.86875；real 18.94s。
日志：`logs/C4-wiring-attempt3.log`。

## 整批定向回归（C4 指定 11 文件）

命令：
`node --test tests/cli-automation-wiring.test.ts tests/delivery-check.test.ts tests/task-preflight.test.ts tests/evidence-manifest.test.ts tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/e1-four-entry.test.ts tests/run-evidence-runner.test.ts tests/run-budget-evidence-runner.test.ts`
结果：exit 0；tests 277 / pass 277 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 37690.133375；real 37.73s。
日志：`logs/C4-targeted-batch.log`。

## 全量 npm run check（OP-008 独占）

- 运行前 ps 采样：`logs/C4-full-check-pre-ps.log`（2026-12-23T17:07:56Z；匹配 `node --test|npm (run check|test)|npm test` 的进程为空，只有无关常驻开发服务器 node 进程）；运行后采样：`logs/C4-full-check-post-ps.log`（2026-12-23T17:13:46Z，匹配为空）。
- cwd：`/Applications/My_everything/dsh/project-flow/.worktrees/pf-cli-auto-wiring-01`
- argv：外层 `/usr/bin/time -p npm run check`；npm script 展开为 `npm run typecheck && npm test`；测试 runner 为 `node --test tests/*.test.ts`。
- 结果：exit 0；tests 2659 / pass 2659 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 346820.306292；real 347.82s。
- 日志：`logs/C4-full-check.log`（含 tsc --noEmit 与全量测试输出）。
- 本次全量运行于提交前的最终内容快照（S_W2 + 本任务改动）；未在提交后再跑 post-commit 全量，无 post-commit 绿证声明。
