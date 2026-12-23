# C1 · `flow contract` 薄适配层

- 任务：PF-CLI-AUTO-ADAPTERS-01
- 基线：S = `41516468a44798ece62f02f488a00a416d39df2d`
- 实现：`src/commands/exec-contract.ts`；测试：`tests/exec-contract-cli.test.ts`（14 tests，含 C3 互操作 1 条）

## 冻结合同对照

- 导出：`export const CONTRACT_USAGE: string`、`export function runContract(argv: string[]): number`（动态 import 检查类型，子进程 runner 实际执行）。
- 子命令 `compile` / `check`；`--help`、`-h`、`help` 以及子命令后的 `--help` / `-h` / `help` 只向 stdout 打印 `CONTRACT_USAGE + "\n"` 并 exit 0，不写文件。
- 复用：`compile` 直接调用 `compileExecContract`，`check` 直接调用 `checkExecContract`（`src/core/exec-contract.ts`，未改动）；没有另写合同编译/校验规则。
- Git 事实：按 `src/tools/exec-contract.ts` 相同口径只读运行 `git --no-optional-locks -C <workdir> ...`（`GIT_OPTIONAL_LOCKS=0`、`GIT_TERMINAL_PROMPT=0`），未写 git 状态。
- 预算：不读环境默认预算；在 `PF_BUDGET_MINUTES` / `FLOW_BUDGET_MINUTES` / `BUDGET_MINUTES` / `FLOW_DEFAULT_BUDGET` 设为 999 时，产物与工具产物仍逐字节相等（测试覆盖）。
- 输出：`compile` 产物与 `node src/tools/exec-contract.ts compile` 逐字节一致（含 `--supplement`）；写入使用 `writeFileAtomic`（`src/core/atomic.ts`），无临时文件残留。
- 覆盖：无 `--force` 时 `--out` 已存在 → exit 2 `OUTPUT_EXISTS` 且原文件不变；`--force` 原子替换；语义失败（findings）→ exit 1 且不写（`--force` 时也不覆盖原文件）。
- `check` 只读（目录快照 0 diff）：合同篡改/尾换行、运行时 dispatch 漂移、sourceHead 漂移、补充文件缺失/多余/编辑、planning-only 摘要均 exit 1，且 findings code 与工具逐项一致。
- 错误：用法/缺失文件/非 UTF-8/非法 JSON 语法 → exit 2；`--json` 输出单行 `{schemaVersion:1,ok:false,command:"contract",error:{code,message,...}}` 且 stderr 为空；人类模式无 stack。
- 产物被 `compileRoleView`（`src/core/role-view.ts`）直接接受：`ok=true`，`view.contractSha256 === sha256(contract)`。

## 实跑记录

| 命令 | exit | 关键计数 |
|---|---|---|
| `node --test tests/exec-contract-cli.test.ts` | 0 | tests 14 / pass 14 / fail 0 / duration_ms 13885.83 |
| `npm run typecheck` | 0 | `tsc --noEmit` 无输出 |
| `npm run docs:check` | 0 | 文档校验通过（启动包 v4.6，工具 0.1.0） |

完整输出见 `C4-contract-cli-tests.log`、`C4-typecheck.log`、`C4-docs-check.log`。

## 边界说明

- task/runtime 的 JSON 语法预检属输入格式校验（exit 2）；JSON 合法但 schema/摘要/运行时事实不满足时仍由核心给出 findings（exit 1），与工具 findings code 一致。
- 未改 `src/cli.ts`、`src/core/**`、`src/tools/**` 或任何既有测试；Wave 2 统一接线按 CLI-CONTRACT §2 调用 `runContract(rest)`。
