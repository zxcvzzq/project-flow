# C1 — 冻结导出、纯核心分层与参数/帮助契约

## 结论

通过（本地机械验证）。`src/core/delivery-check.ts` 与 `src/commands/delivery-check.ts` 落在允许的新文件内，未修改 `src/cli.ts`。

## 实现落点

- `src/commands/delivery-check.ts` 严格导出 `DELIVERY_USAGE`、`runDelivery(argv: string[]): number` 与可编程入口 `runDeliveryCheck(options)`；`check` 仅在参数/文件/环境预检通过后进入四项聚合，错误统一映射为退出 2。
- `src/core/delivery-check.ts` 只做纯聚合：结果对象、`skippedSteps`、warning 去重汇总、退出码 `0/1`、`git diff --check` 输出解析与人类可读渲染；源文件无 fs/child_process/网络/时钟/环境访问，只含 type-only import。
- `DELIVERY_USAGE` 和 JSON/人类输出均明确 `boundary: mechanical-preflight-only`，并写明不替代独立审计、gate 或 ACCEPTED。
- 帮助支持 `--help`、`-h`、`help`、`check --help`、`check -h`，退出 0，stdout 为用法文本。
- 用法错误覆盖缺子命令、未知子命令、未知 flag、重复 flag、位置参数、空值、缺必需 `--task`/`--receipt`/`--base`；`--json` 错误信封为单行 `{schemaVersion:1, ok:false, command:"delivery-check", error:{code,message,...}}` 且 stderr 严格为空，无 stack trace。

## 验证证据

- `node --test tests/delivery-check.test.ts` → exit 0，28 tests / 28 pass / 0 fail / 0 cancelled / 0 skipped / 0 todo（`C4-red-before-green-green.log`）。
- 定向回归 `node --test tests/delivery-check.test.ts tests/task-tools.test.ts tests/receipt-helper.test.ts tests/check-return.test.ts tests/cli.test.ts tests/json-contract.test.ts tests/e1-four-entry.test.ts` → exit 0，167 tests / 167 pass / 0 fail（`C4-directed-regression.log`）。
- `npm run typecheck` → exit 0；`npm run docs:check` → exit 0（`C4-typecheck.log`、`C4-docs-check.log`）。
- 帮助/参数错误/JSON 单行/空 stderr/人类输出边界由 C1 的 6 个独立 test 断言，详见 `tests/delivery-check.test.ts` 的 C1 名称组。
- 首红日志：`C4-red-before-green-initial.log`（缺模块，exit 1）；最终同命令转绿日志：`C4-red-before-green-green.log`（exit 0）。

## 未验证 / 范围

- 此处只证明模块导出与可编程/独立 runner 调用；`src/cli.ts` 顶层接线由 Wave 2 `PF-CLI-AUTO-WIRING-01` 负责，本包未修改也未假装接线完成。
- 独占全量门禁在 C4 记录（须 lead 授权后执行）。
