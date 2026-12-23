# C3 · 既有 CLI 零回归与静态校验

- 任务：PF-CLI-AUTO-WIRING-01
- 静态检查：`npm run typecheck` → exit 0（real 0.81s，`logs/C3-typecheck.log`）；`npm run docs:check` → exit 0（real 0.15s，`logs/C3-docs-check.log`）。
- 定向整批：11 个测试文件 → exit 0，tests 277 / pass 277 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 37690.133375，real 37.73s（`logs/C4-targeted-batch.log`）。包含新增 `tests/cli-automation-wiring.test.ts` 与 delivery-check/task-preflight/evidence-manifest/exec-contract-cli/receipt-cli/cli/json-contract/e1-four-entry/run-evidence-runner/run-budget-evidence-runner。
- 全量 `npm run check`：exit 0，tests 2659 / pass 2659 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 346820.306292，real 347.82s（`logs/C4-full-check.log`）。全量包含 `tests/fixed-layout-custody.test.ts`、`tests/fixed-layout.test.ts` 等全部既有守卫测试，未出现失败。

## 既有命令回归用例（tests/cli-automation-wiring.test.ts，C3/OP-002）

- `flow version --json`：exit 0，schemaVersion 1、name=project-flow、version 与 package.json 一致，stderr 空。
- `flow brief --task=tests/fixtures/brief/valid.json`：exit 0；stdout sha256 = `fcfe7061cc9b76f2b1f9c0b86fc61b91106e7060e019bd3df43e5ce06295c183`，stderr sha256 = `552e493cc9cf68d66a35ffe555a012ee1c195dadf08db95e3ab5bc1cecf632fd`（与接线前基线一致）。
- `flow dispatch --task=tests/fixtures/brief/valid.json` 默认 full：exit 0；stdout sha256 = `a5bca7704ad35483731430af02e0072e892bb73d8fbf0b46afa488111c0628e3`，stderr sha256 同上；显式 `--prompt-format=full` 与默认输出/ stderr 完全一致。
- `flow task new`（临时 git 仓库真实 commit）→ JSON ok=true / id / role / path；生成的包再跑 `flow task validate` → exit 0，schemaVersion 1，ok=true，errors []。
- `flow evidence add` → exit 0 旧包 `{schemaVersion, entry}`（name/sha256 正确）；`evidence list` → total=1、entries 名称；`evidence verify` → schemaVersion 1、entries=1、issues=[]、fixed=false。
- `flow check-return --base=<S> --json`：在合法已提交回执上 exit 0、schemaVersion 1、ok=true、summary.errors=0。
- `flow help` 仍含既有 `--run-evidence-root=<dir>`、budget 组合边界文案与既有命令行用法（见 C1/C2）。

## 冻结守卫

- `tests/e1-four-entry.test.ts`、`tests/fixed-layout-custody.test.ts`、`tests/run-evidence-runner.test.ts`、`tests/run-budget-evidence-runner.test.ts`、`tests/cli.test.ts`、`tests/json-contract.test.ts` 均在上述定向整批/全量中 exit 0（FAIL 0），未改这些文件。
- 未新增依赖（package.json / package-lock.json 未改）；无新文件位于 allowed_paths 之外。
