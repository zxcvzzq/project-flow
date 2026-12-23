# C1 · 功能入口与范围

- 基线：`17cee0b17958ed4e477fb8ae44dafb932cbd3807`（branch `pf-roleview-wiring-01`）。
- 新增普通产品入口：`flow role-view compile|check`（`src/commands/role-view.ts` + `src/cli.ts` 路由/USAGE）。
- 新增 opt-in 提示选择：`flow dispatch` / `flow run` 的 `--prompt-format=full|role-view` 与 `--exec-contract=<file>`；默认 full 未变。
- 未改 `src/core/role-view.ts`、`src/tools/role-view.ts`、eval-harness、配置/文档/任务包；仅离线功能与测试。
- `git -c core.quotePath=false diff --name-status --no-renames 17cee0b -- src/core src/tools eval` 为空（见 C6 最终写集证据）。
- 帮助可发现性由 `flow help` 与 `flow role-view --help` 的测试断言覆盖（tests/role-view-wiring.test.ts C1/C2 用例）。
