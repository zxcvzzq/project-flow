# C2 — 四步机械检查复用与跨入口一致性（L-001）

## 结论

通过。命令层没有重写 task/receipt/CR 规则：每步都调用既有模块/既有 git 语义，并在同一临时 git 夹具上与四个独立入口逐一比对。

## 复用映射

| 步骤 | 复用来源 | 说明 |
|---|---|---|
| `taskValidate` | `validateTaskFile({ taskPath, dir, cwd })` | 原样保留 `errors`、`warnings`、`id`、`role`、`head`、`base` 等字段，仅加 `status`。 |
| `receiptPreflight` | `parseReceiptTaskSpec` + `checkReceiptText` | 传入回执原文、原始字节与可选 `stdoutBytes`；旧包无 `output_schema` 且无 `--stdout` 时显式 skipped。 |
| `checkReturn` | `checkReturn({ taskPath, receiptPath, repo: dir, base: resolvedBase })` | 保留 `summary`、`findings`、`warnings`（含 warning severity findings 与 stderr-only warnings）。frontmatter 损坏的 `CheckReturnInputError` 折叠为失败步骤而不是吞掉其它步骤。 |
| `gitDiffCheck` | `git --no-optional-locks diff --check <resolvedBase>`（cwd=`--dir`） | 只读运行；exit 2 的命中行解析为 `status:"failed"`，整命令 exit 1；`scopeNote` 写明仅覆盖相对 resolved base 的 tracked 变更、不扫描 untracked 空白。 |

## L-001 一致性夹具

- 同一 golden fixture 调用 `runDeliveryCheck` 与单独调用 `validateTaskFile`、`parseReceiptTaskSpec`+`checkReceiptText`、`checkReturn`、git diff --check；对 `taskValidate`、`receiptPreflight`、`checkReturn`（含 warnings）与 git hits 做深度相等断言（`tests/delivery-check.test.ts` 的 C2/L-001 test）。
- 正向：四步全 passed，exit 0；`stdoutCompared:false`（未传 `--stdout`）。
- 单点/多点负例均对称验证：角色越界写集（`WRITE_SET_EXPANSION`）、缺必需 H2、section 错序、空节、`待填`、frontmatter 字段缺失、`--stdout` 差一字节（带 offset/line）、CR-12 未声明 tracked 改动、DOC-01 缺文档、CR-02 缺判据、tracked 尾随空白、冲突标记，以及多缺陷同时出现。每个负例总检 exit 1 且后续只读子检仍出现。
- tracked 尾随空白测试确认真实 git 返回 2；解析器只取诊断定位行（忽略 git 追加的 `+...` 内容样本），把该步记为 failed 且总命令 exit 1，不退化为 exit 2。
- 正例 `--stdout` 原字节相等通过并报告 `stdoutCompared:true`。

## 验证证据

- `node --test tests/delivery-check.test.ts` → exit 0，28 pass（`C4-red-before-green-green.log`）。
- 定向回归 → exit 0，167 pass（`C4-directed-regression.log`）。
- 上面列出的所有负例名称均为 `tests/delivery-check.test.ts` 内的独立 test；首红/转绿同命令日志见 `C4-red-before-green-initial.log` / `C4-red-before-green-green.log`。
