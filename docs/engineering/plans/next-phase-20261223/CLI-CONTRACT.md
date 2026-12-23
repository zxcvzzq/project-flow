# 本期 CLI 自动化冻结接口合同（CLI-CONTRACT v1）

> 本文件为 `next-phase-20261223` 批次 Wave 1（4 个并行 builder）与 Wave 2（唯一 `src/cli.ts` 接线 builder）之间的**唯一共享接口契约**，由 lead 在 setup 提交 S 中冻结。Wave 1 各包必须严格导出下述符号与行为，Wave 2 仅按本合同接入 `src/cli.ts`，不得口头变更签名或退出码。

---

## 1. 通用规则（5 个入口共享）

1. **零新增依赖**：仅使用 Node.js 内置模块与仓库既有 `src/core/*` / `src/commands/*` 模块。
2. **无堆栈泄漏**：任何用法错误、文件缺失、非法 JSON、非 UTF-8、非 git 仓库、不可解析 commit 等，均返回结构化错误并退出 `2`；绝不打印未捕获异常堆栈。
3. **`--json` 通道纯净**：带 `--json` 时，stdout 必须是且仅是单行可 `JSON.parse` 的 JSON 对象（含 `schemaVersion: 1`、`ok: boolean`）；发生错误退出 `2` 时 stdout 输出 `{ "schemaVersion": 1, "ok": false, "command": "<name>", "error": { "code": "<STABLE_CODE>", "message": "<text>", ... } }`，且 **stderr 必须为空**。
4. **帮助自洽**：每个导出入口 `run*(argv)` 必须自行响应 `--help`、`-h`、`help`（含子命令后的 `--help`/`-h`），向 stdout 输出对应的 `*_USAGE` 并返回 `0`，不写任何文件。
5. **不碰既有守卫文件**：不得修改 `src/commands/{brief,dispatch,run,managed-job,task,check-return,evidence,role-view,dual-seat}.ts`、`src/core/{exec-contract,receipt-helper,task-package,rules,receipt,authoring,authoring-source-evidence,evidence}.ts`、`src/tools/**` 或任何既有测试文件（`tests/e1-four-entry.test.ts:354` 禁止 `brief.ts`/`dispatch.ts`/`run.ts`/`managed-job.ts` 出现 `exec-contract` 或 `canonicalAuthoringTaskBookDigest`）。
6. **只读命令零副作用**：`delivery check`、`task preflight`、`evidence manifest verify`、`contract check`、`receipt check` 严禁创建、修改或删除任何文件、锁或 git 引用。

---

## 2. 冻结导出符号表（Wave 1 产出 → Wave 2 消费）

| 模块路径（新增） | 归属任务 | 必须导出的 CLI 接线符号（精确名与类型） | `src/cli.ts` 接入位置 |
|---|---|---|---|
| `src/commands/delivery-check.ts` | `PF-CLI-AUTO-DELIVERY-01` | `export const DELIVERY_USAGE: string;`<br>`export function runDelivery(argv: string[]): number;` | 顶层 `case 'delivery'` + `help delivery` |
| `src/commands/task-preflight.ts` | `PF-CLI-AUTO-PREFLIGHT-01` | `export const TASK_PREFLIGHT_USAGE: string;`<br>`export function runTaskPreflight(argv: string[]): number;` | `runTaskCommand` 内 `case 'preflight'` + `TASK_USAGE` |
| `src/commands/evidence-manifest.ts` | `PF-CLI-AUTO-MANIFEST-01` | `export const EVIDENCE_MANIFEST_USAGE: string;`<br>`export function runEvidenceManifest(argv: string[]): number;` | `runEvidence` 内 `case 'manifest'` + `EVIDENCE_USAGE` |
| `src/commands/exec-contract.ts` | `PF-CLI-AUTO-ADAPTERS-01` | `export const CONTRACT_USAGE: string;`<br>`export function runContract(argv: string[]): number;` | 顶层 `case 'contract'` + `help contract` |
| `src/commands/receipt.ts` | `PF-CLI-AUTO-ADAPTERS-01` | `export const RECEIPT_USAGE: string;`<br>`export function runReceipt(argv: string[]): number;` | 顶层 `case 'receipt'` + `help receipt` |

---

## 3. 各命令冻结 CLI 契约

### 3.1 ① `flow delivery check`（`PF-CLI-AUTO-DELIVERY-01`）

- **命令行**：
  `flow delivery check --task=<task.json> --receipt=<delivery.md> --base=<ref> [--dir=<dir>] [--stdout=<file>] [--json]`
- **复用来源**：
  1. `taskValidate`：直接调用 `src/commands/task.ts` 的 `validateTaskFile({ taskPath, dir, cwd })`；
  2. `receiptPreflight`：直接调用 `src/core/receipt-helper.ts` 的 `parseReceiptTaskSpec` + `checkReceiptText`（支持可选 `--stdout=<file>` 原字节比对）；
     - 若任务包 JSON 顶层**不含 `output_schema`**（旧任务包）：未传 `--stdout` 时本步记 `status: "skipped", ok: null, reason: "output_schema_absent", findings: [], stdoutCompared: false`（绝不记 `passed`，并在 `skippedSteps` 与 `warnings` 显式列出）；若显式传了 `--stdout` 则 **exit 2**（拒绝静默跳过）；
     - 若 `output_schema` 存在但格式非法，本步记 `status: "failed"`（exit 1）；
  3. `checkReturn`：直接调用 `src/commands/check-return.ts` 的 `checkReturn({ taskPath, receiptPath, repo: dir, base: resolvedBase })`，完整保留 `summary`、`findings` 与 `warnings`（`OP-002` 不吞 warning）；文件可读但回执 frontmatter 损坏引发的 `CheckReturnInputError` 折叠为本步 `status: "failed"`（exit 1），不吞 `receiptPreflight` 与其余子项；
  4. `gitDiffCheck`：在 `--dir`（默认 cwd）只读运行 `git --no-optional-locks diff --check <resolvedBase>`；命中尾随空白或冲突标记（git 自身返回 2）必须映射为本步 `status: "failed"`、总命令 **exit 1**（不可误报 exit 2），并显式标注 `scopeNote` 仅覆盖相对 `<resolvedBase>` 的已跟踪变更、不扫描未跟踪文件空白。
- **执行策略**：输入/文件/任务 JSON/git 仓库/`--base` 预检失败立即 exit 2；预检通过后一次跑完 4 项只读子检并汇聚全部 findings。
- **退出码**：`0` 全部已执行子项通过（允许非阻断 warning 与未传 `--stdout` 时的旧包 `receiptPreflight` skipped）；`1` 至少一项机械子检失败；`2` 用法/参数错、缺失或不可读/非 UTF-8 文件、非法任务包 JSON、非 git 目录、无效 `--base`、旧包无 `output_schema` 却传 `--stdout`、git 执行失败。
- **`--json` 报告字段**：`schemaVersion: 1`, `ok: boolean`, `command: "delivery-check"`, `boundary: "mechanical-preflight-only"`, `dir`, `taskPath`, `receiptPath`, `base`, `resolvedBase`, `head`, `worktreeDirty`, `skippedSteps: string[]`, `warnings: string[]`, `steps: { taskValidate, receiptPreflight, checkReturn, gitDiffCheck }`。

### 3.2 ② `flow task preflight`（`PF-CLI-AUTO-PREFLIGHT-01`）

- **命令行**：
  `flow task preflight --task=<task.json> [--book=<book.md>] [--dir=<dir>] [--role=<role>] [--frozen-inputs=<file.json>] [--json]`
- **无 `runtime.json` 依赖**：用于作者/建包起草后、派单前只读自检。
- **检查项（全部只读）**：
  1. `taskValidate`：直接复用 `src/commands/task.ts` 的 `validateTaskFile({ taskPath, dir, expectedRole, cwd })`；
  2. **占位符扫描**：扫描任务 JSON 与任务书原始文本中未展开的双花括号模板占位（正则与 `src/core/exec-contract.ts` 一致，`UNRESOLVED_PLACEHOLDER`），以及任务 JSON 叶子字符串值或任务书 frontmatter 字段值等于 `待填` / `<待填>` 的未替换占位（不误杀正文 prose 中用反引号提及回执规则的说明文字）；
  3. **Authoring 声明与 canonical 联合摘要**（当任务声明 `authoring` 时）：
     - 复用 `src/core/authoring.ts` 的 `validateAuthoring`（`requireDeclaration: true`）检查 `seat` / `waiver.substitute` / `output_ref` 三段 `<session>/<id>/v<plan_version>` / `content_sha256`；
     - 读取配对任务书（`--book` 或同目录 `任务书-<id>.md`），要求严格 UTF-8 与纯 LF 换行（拒绝 CRLF/NUL/BOM）及 frontmatter 唯一合法 `content_sha256` 行；
     - 复用 `src/core/authoring-source-evidence.ts` 的 `canonicalAuthoringTaskBookDigest(taskRaw, bookRaw)` 重算联合摘要，校验任务 JSON 与任务书声明双双相等；若仅匹配 `canonicalPlanningPackageDigest(taskRaw)`，明确报 `LEGACY_PLANNING_DIGEST_NOT_AUTHORITATIVE` 错误（绝不放行）；
     - 无 `authoring` 的旧任务包记 `authoring.status = "skipped"`（`reason: "authoring_not_declared"`，绝不报 `passed`）；
  4. **书↔包身份与旧任务 ID 残留**（任务书已读时）：
     - 校验书 frontmatter `title` / H1 / `plan_version` / `authoring.output_ref` 绑定当前 `task.id` 与 `plan_version`；
     - 校验 `allowed_paths`、`criteria[].evidence`、`output_schema.receipt` 以及任务书 frontmatter/H1/`output_ref` 不得残留其他任务 ID（例如借用 `docs/engineering/evidence/<OTHER_ID>` 或 `交付-<OTHER_ID>.md`），报 `STALE_TASK_ID` / `BOOK_ID_MISMATCH`；不误杀 `required_reading`/`forbidden_paths`/`dependencies` 中的合法只读历史引用；
  5. **可选冻结只读脚本/夹具核对（不单独立 CLI）**：
     - 来源：任务包可选 `frozen_inputs: [{ path, sha256, note? }]` 和/或显式 `--frozen-inputs=<file.json>`（`{ schemaVersion: 1, inputs: [{ path, sha256, note? }] }`，不可用数组之外的坏格式）；两者都给时合并去重（同 path 声明不同 sha256 报冲突 error）；两者均未给时记 `frozenInputs: { status: "skipped", reason: "not_declared", checked: 0, items: [] }`；
     - 逐项核对：必须是安全的仓库相对路径（拒绝绝对路径、`..`、NUL）、`lstatSync` 为普通文件且**非符号链接**、realpath 位于 `--dir` 内、原始字节 SHA-256 严格等于声明的 64 位小写十六进制、且**不与任务包 `allowed_paths` 重叠**（冻结只读输入禁止落在可写集内）。
- **退出码**：`0` 无 error findings；`1` 存在至少一条 error finding；`2` 用法/flag 错、缺失或不可读/非 UTF-8 文件、非法 JSON、非法 `--role`、非法 `--frozen-inputs` 文件格式或 `--dir` 不存在（无 stack）。
- **`--json` 报告字段**：`schemaVersion: 1`, `ok: boolean`, `command: "task-preflight"`, `boundary: "author-preflight-only"`, `taskPath`, `bookPath`, `taskId`, `role`, `planVersion`, `authoring`, `frozenInputs`, `findings: [{ severity, code, field, message, fix? }]`, `warnings: string[]`。

### 3.3 ③ `flow evidence manifest`（`PF-CLI-AUTO-MANIFEST-01`）

- **命令行**：
  - `flow evidence manifest create --root=<dir> --out=<manifest.json> [--exclude=<pattern>]... [--force] [--json]`
  - `flow evidence manifest verify --root=<dir> --manifest=<manifest.json> [--json]`
- **确定性与排除/缺失规则**：
  - 递归扫描 `--root`（不跟随符号链接，全部用 `lstatSync`），相对路径标准化为 POSIX 路径并按 codepoint 升序排列；**不写壁钟时间、不写宿主机绝对路径**，同目录字节两次生成逐字节相等。
  - **显式排除规则**：仅排除①通过 `--exclude=<pattern>` 显式声明的路径/模式（复用 `src/core/glob.ts`，仅支持精确路径、`<dir>/**`、`<dir>/*`、尾 `*`；中间通配符、绝对路径或 `..` 立即 exit 2），以及②当 `--out`/`--manifest` 落在 `--root` 内部时对该清单文件自身的单路径自排除（写入 `selfExcluded` 字段）；**绝不静默忽略任何隐藏文件或未声明文件**。
  - **符号链接与非普通文件**：在未排除范围内遇到符号链接或非普通文件（FIFO/socket/device 等），`create` 拒绝并 exit 2（不写 `--out`），`verify` 报 error finding（`SYMLINK_NOT_ALLOWED` / `NON_REGULAR_FILE`）并 exit 1。
  - **清单 JSON 格式**：`{ schemaVersion: 1, kind: "project-flow-evidence-manifest", excludes: string[], selfExcluded: string | null, fileCount: number, totalBytes: number, entries: [{ path, bytes, sha256 }], entriesSha256: string }`（`entriesSha256` 为规范化 `entries` JSON 的 SHA-256）。
  - **`create` 写安全**：使用 `writeFileAtomic`，无 `--force` 时若 `--out` 已存在则 exit 2 且原文件零改动；失败不留半成品。
  - **`verify` 只读校验**：校验清单 schema 与 `entriesSha256` 自摘要，按清单内 `excludes` + 自排除重扫 `--root`，逐项检出 `MANIFEST_DIGEST_MISMATCH`、`MISSING_FILE`、`EXTRA_FILE`、`SIZE_MISMATCH`、`SHA256_MISMATCH`、`SYMLINK_NOT_ALLOWED`、`NON_REGULAR_FILE`；0 findings exit 0，>=1 findings exit 1，用法/读取/JSON/schema 错 exit 2。

### 3.4 ④ `flow contract`（`PF-CLI-AUTO-ADAPTERS-01`）

- **命令行**：
  - `flow contract compile --task=<task.json> --book=<book.md> --runtime=<runtime.json> [--supplement=<file>] --out=<file> [--force] [--json]`
  - `flow contract check --task=<task.json> --book=<book.md> --runtime=<runtime.json> --contract=<file> [--supplement=<file>] [--json]`
- **复用来源**：直接调用 `src/core/exec-contract.ts` 的 `compileExecContract` / `checkExecContract` + 只读本地 `git --no-optional-locks` 探测（与 `src/tools/exec-contract.ts` 同口径）。
- **契约要点**：编译产物与 `node src/tools/exec-contract.ts compile` **逐字节一致**；原子写，`--out` 已存在且无 `--force` 时 exit 2 且原文件不变，失败不留半成品；`check` 只读从原始来源重编逐字节比对；退出码 `0` 通过 / `1` findings / `2` 用法、IO 或覆盖拒绝（无 stack）；支持默认人类可读输出与 `--json`。

### 3.5 ⑤ `flow receipt`（`PF-CLI-AUTO-ADAPTERS-01`）

- **命令行**：
  - `flow receipt skeleton --task=<task.json> --out=<file> [--force] [--json]`
  - `flow receipt check --task=<task.json> --receipt=<file> [--stdout=<file>] [--json]`
- **复用来源**：直接调用 `src/core/receipt-helper.ts` 的 `parseReceiptTaskSpec` / `buildReceiptSkeleton` / `checkReceiptText`。
- **契约要点**：`skeleton` 生成物与 `node src/tools/receipt-helper.ts skeleton` **逐字节一致**（所有待执行者填写项均为 `待填`，绝不预填结论或证据）；原子写，`--out` 已存在且无 `--force` 时 **exit 2**（对齐 `flow brief` / `flow role-view` / `flow contract` 产品 CLI 覆盖冲突口径，原文件零改动）；`check` 只读，findings（含 `STDOUT_MISMATCH` 的 0-based `offset` 与 1-based `line`）与 `scopeNote` 与核心完全一致；退出码 `0` 通过 / `1` 机械 findings / `2` 用法、IO、非 UTF-8、非法任务包或覆盖拒绝（无 stack）；支持默认人类可读输出与 `--json`。
