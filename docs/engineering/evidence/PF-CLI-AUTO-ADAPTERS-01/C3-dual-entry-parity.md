# C3 · 双入口对账与下游互操作

- 任务：PF-CLI-AUTO-ADAPTERS-01
- 基线：S = `41516468a44798ece62f02f488a00a416d39df2d`
- 对账双方：新适配层 `runContract` / `runReceipt`（子进程 runner import 导出函数）与既有独立工具 `node src/tools/exec-contract.ts` / `node src/tools/receipt-helper.ts`，同一临时 git 仓库 / 同一输入目录实跑。

## exec-contract 对账（`tests/exec-contract-cli.test.ts`）

- 落盘文件逐字节相等：`compile` 无 supplement 与带 `--supplement` 两种输入的新旧产物 `deepEqual` 均为 true；JSON `contractSha256` 与文件 sha256 一致。
- `check` 正向：exit 0、`findings=[]`、`expectedContractSha256=null`（核心成功路径原样），只读快照 0 diff。
- 合同篡改（正文内路径字符串 1 处替换）：新旧 findings 均为 `['CONTRACT_DRIFT']`，exit 1。
- 合同尾换行差：新旧均为 `['CONTRACT_DRIFT']`，exit 1。
- 运行时漂移（dispatchId 变化，核心重编后比较）：新旧 findings code 数组相等且包含 `CONTRACT_DRIFT`；`expectedContractSha256 != contractSha256`。
- 运行时 sourceHead 漂移：新旧 code 数组相等且包含 `RUNTIME_DRIFT`，exit 1。
- planning-only 摘要（`canonicalPlanningPackageDigest` 冒充联合摘要）：compile 与 check 的新旧 code 数组均相等，包含 `LEGACY_PLANNING_DIGEST` 与 `AUTHORING_DIGEST_MISMATCH`；compile 不落盘。
- supplement 缺失/多余/编辑：新旧均为 `['CONTRACT_DRIFT']`；还原后新旧均 exit 0。
- 下游互操作：`runContract compile` 的落盘合同直接传入 `compileRoleView(contract, task.role)` → `ok=true`，`view !== null`，`view.contractSha256 === sha256(contract)`，解析后的 view 中 `role` 与哈希一致（上游断链已打通）。

## receipt 对账（`tests/receipt-cli.test.ts`）

- `skeleton` 落盘文件与工具输出、`buildReceiptSkeleton(spec)` 逐字节相等；含 `待填` 占位。
- `check` 正向合规回执：新旧均 exit 0、`findings=[]`；`scopeNote` 等于 `RECEIPT_HELPER_SCOPE_NOTE`，`stdoutCompared=false`。
- 未填骨架（`待填`）：新旧 exit 1 且 code 数组相等，包含 `PLACEHOLDER_REMAINS` 等。
- 缺节 → `SECTION_MISSING`；错序 → `SECTION_ORDER`；空节 → `SECTION_EMPTY`；均与工具 code 数组逐项相等，exit 1。
- 六字段错：缺 `verified_against` → `FRONT_MATTER_FIELD_MISSING`；空 `owner` → `FRONT_MATTER_FIELD_EMPTY`；`doc_type: task` → `FRONT_MATTER_DOC_TYPE_INVALID`；均与工具 code 数组相等。
- `--stdout`：字节相同 exit 0（`stdoutCompared=true`）；尾换行差 exit 1、`['STDOUT_MISMATCH']`，`offset` 与 `line` 等于 `findFirstByteDifference` 与工具输出中的值（fixture: offset=910，line=51）。
- 缺判据（`## 逐条判据结论` 少 C3）：新旧 code 数组相等，含 `CRITERION_MISSING`，`field=C3`。
- 有意差异：`skeleton` 已存在 `--out` 且无 `--force` 时，产品 CLI 为 exit 2 `OUTPUT_EXISTS`（冻结口径），独立工具为 exit 1；两者都保持原文件不变。

## 实跑计数

- `node --test tests/exec-contract-cli.test.ts tests/receipt-cli.test.ts` → exit 0，tests 29 / pass 29 / fail 0 / duration_ms 13018.04；日志 `C4-green-after-impl.log`。
- 以上断言均位于两份新增测试文件，离线仅用 Node 内置模块与 `/tmp` 临时目录。
