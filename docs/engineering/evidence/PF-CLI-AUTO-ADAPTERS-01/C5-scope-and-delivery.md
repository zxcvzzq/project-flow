# C5 · 窄写集、机械自检与本地交付提交

- 任务：PF-CLI-AUTO-ADAPTERS-01
- 基线：S = `41516468a44798ece62f02f488a00a416d39df2d`
- 分支：`pf-cli-auto-adapters-01`；唯一本地交付提交 D（parent=S，回执定稿后创建；自引用不可写入回执，SHA 见回报消息）。

## 窄写集

- 相对 S 仅以下六类 allowed_paths：`src/commands/exec-contract.ts`、`src/commands/receipt.ts`、`tests/exec-contract-cli.test.ts`、`tests/receipt-cli.test.ts`、`docs/engineering/evidence/PF-CLI-AUTO-ADAPTERS-01/**`、`docs/engineering/tasks/交付-PF-CLI-AUTO-ADAPTERS-01.md`。
- 未改 `src/cli.ts`、`src/core/**`、`src/tools/**`、既有命令或既有测试；无新依赖、无符号链接、无二进制。
- `git diff --check 41516468a44798ece62f02f488a00a416d39df2d` → **exit 0**（`C4-diff-check.log`）。

## 机械自检（回执定稿后、提交前在 staged 工作树上重跑）

- `node src/cli.ts task validate --task=docs/engineering/tasks/PF-CLI-AUTO-ADAPTERS-01.task.json` → **exit 0**，`ok:true`、`errors:[]`、`warnings:[]`（`C4-task-validate.log`）。
- `node src/tools/receipt-helper.ts check --task=docs/engineering/tasks/PF-CLI-AUTO-ADAPTERS-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-ADAPTERS-01.md` → **exit 0**，`ok:true`、`findings:[]`（`C4-receipt-helper-check.log`）。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-CLI-AUTO-ADAPTERS-01.task.json --receipt=docs/engineering/tasks/交付-PF-CLI-AUTO-ADAPTERS-01.md --base=41516468a44798ece62f02f488a00a416d39df2d` → **exit 0**，`ok:true`、errors 0 / warnings 0（`C4-check-return.log`）。
- 全量 `npm run check` → attempt3 **exit 0**（详见 `C4-tests-and-full-check.md`）。

## 收尾

提交 D 后 `git status --porcelain` 为空（clean），未 push、未跑 gate/merge、未触摸 main；只交付 `READY_FOR_REVIEW`。
