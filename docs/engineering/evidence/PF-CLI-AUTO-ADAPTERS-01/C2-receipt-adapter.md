# C2 · `flow receipt` 薄适配层

- 任务：PF-CLI-AUTO-ADAPTERS-01
- 基线：S = `41516468a44798ece62f02f488a00a416d39df2d`
- 实现：`src/commands/receipt.ts`；测试：`tests/receipt-cli.test.ts`（15 tests）

## 冻结合同对照

- 导出：`export const RECEIPT_USAGE: string`、`export function runReceipt(argv: string[]): number`（动态 import 检查类型，子进程 runner 实际执行）。
- 子命令 `skeleton` / `check`；`--help`、`-h`、`help` 及子命令后的 `--help` / `-h` / `help` 只向 stdout 打印 `RECEIPT_USAGE + "\n"` 并 exit 0。
- 复用：直接调用 `parseReceiptTaskSpec` / `buildReceiptSkeleton` / `checkReceiptText`（`src/core/receipt-helper.ts`，未改动）；严格 UTF-8 解码（`TextDecoder fatal`，同工具口径），不预填结论或证据。
- `skeleton` 输出与 `node src/tools/receipt-helper.ts skeleton` 逐字节一致，也等于 `buildReceiptSkeleton(spec)`；用 `writeFileAtomic` 写入，无临时文件残留。
- 覆盖冲突：无 `--force` 且 `--out` 已存在 → **exit 2** `OUTPUT_EXISTS`（`RECEIPT_USAGE` 与测试均明示对齐 `flow brief` / `flow role-view` / `flow contract` 的产品 CLI 口径；旧独立工具此处为 exit 1），原文件零改动；`--force` 原子替换且 `replaced=true`。
- `check` 只读：0 findings → exit 0；findings → exit 1；JSON 与人类输出始终保留 `scopeNote`（核心原文：仅机械预检，不替代 `check-return` 或验收）。
- `--stdout` 原字节比对：一致时 `stdoutCompared=true` 且 exit 0；尾换行差 → `STDOUT_MISMATCH`，含 0-based `offset` 与 1-based `line`，与工具和 `findFirstByteDifference` 逐值一致。
- 错误：用法/IO/非 UTF-8/坏任务包 → exit 2 无 stack；`--json` 输出单行 `{schemaVersion:1,ok:false,command:"receipt",error:{code,message,...}}` 且 stderr 为空。

## 实跑记录

| 命令 | exit | 关键计数 |
|---|---|---|
| `node --test tests/receipt-cli.test.ts` | 0 | tests 15 / pass 15 / fail 0 / duration_ms 12920.82 |
| `npm run typecheck` | 0 | `tsc --noEmit` 无输出 |
| `npm run docs:check` | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） |

完整输出见 `C4-receipt-cli-tests.log`、`C4-typecheck.log`、`C4-docs-check.log`。

## 边界说明

- 不修改 `src/core/**`、`src/tools/**` 或 `src/cli.ts`；Wave 2 按 CLI-CONTRACT §2 调用 `runReceipt(rest)`。
- 覆盖冲突的 exit 2 是本包相对独立工具的唯一有意退出码差异（冻结合同要求），其余 findings/输出字节与工具一致。
