---
title: "CSV 单行字段解析器 · PF-TOKEN-02-EVAL-01-T1"
doc_type: task
status: PREPARED_AWAITING_LEAD
preparation_status: prepared
author: Astra
role: builder
owner: evaluation-builder
reviewer: lead
risk: L2
review_level: L2
read_only: false
plan_version: 1
last_verified: 2026-12-23
verified_against: b2a25d567ec485b719eb5f4426d7b8f4795c12d2
authoring:
  seat: Astra
  output_ref: astra-01/PF-TOKEN-02-EVAL-01-T1/v1
  content_sha256: 6f1dd4d53585350467a6ea17a34e7b75c90f9691a709973cf9f8316a7ec3e7cc
---

# PF-TOKEN-02-EVAL-01-T1 · CSV 单行字段解析器

> 评估题草案，待 lead 审签与冻结；未纳入正式任务，不得落 main。

## 详细规格

实现纯函数 `parseCsvLine(line: string): string[]`，位于 `src/core/csv-line.ts`（只使用 TypeScript/JavaScript 标准语法，不引入依赖）。规则：
1. 输入不是字符串（运行时）不是合法；输入含 `\r` 或 `\n` 时抛 `Error`。
2. 逗号分隔字段。字段可以不加引号；第一个字符就是 `"` 的字段按带引号字段处理。
3. 引号字段内 `""` 表示一个普通 `"`；一个不在转义对里的 `"` 后必须紧跟逗号或输入结束；否则抛 Error。未闭合引号抛 Error。
4. 非引号字段中的任何 `"` 都抛 Error；除上述规则外字符原样保留（包括空格、制表符、反斜杠，不做 trim 或反转义）。
5. 空字符串行返回 `[""]`；连续逗号产生空字段；末尾逗号产生末尾空字段。
示例：`a,b,c`→`["a","b","c"]`；`"a,b",c`→`["a,b","c"]`；`"a""b"`→`["a"b"]`；`a,,b,`→`["a","","b",""]`；`"a",`→`["a",""]`；`"a`、`a"b`、`a,"b"x`、`a\nb` 均抛 Error。

在 `tests/csv-line.test.ts` 写至少 8 个 node:test/严格断言测试（含合法和抛错）。不要添加第三方依赖或外网/模型调用。

## 判据

- **C1** parseCsvLine 存在且导出；逗号分字段，支持从字段首字符开始的双引号字段、"" 转义引号；单引号/非字段首引号、闭合引号后非逗号/结束、未闭合引号或输入含 CR/LF 都应抛出 Error；空行返回 [""]；空字段/尾逗号保留；不 trim、反斜杠不是转义。 证据 `node --test tests/csv-line.test.ts`。
- **C2** tests/csv-line.test.ts 使用 node:test + node:assert/strict，至少 8 个用例并覆盖合法、非法及边界；node --test tests/csv-line.test.ts exit 0，npm run typecheck 与 npm run docs:check exit 0。 证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C2.md`。
- **C3** 只改 allowed_paths；新增约定路径与十节回执；以任务基线运行 check-return exit 0，不改既有代码/测试/文档。 证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/C3.md`。

## 交付边界

- 只写 allowed_paths：src/core/csv-line.ts、tests/csv-line.test.ts、docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T1/**、docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T1.md。
- 按 output_schema 十节写回执；自报不代替隐藏 grader。
- 以 lead setup 冻结的 PF_SETUP_OID 为 base 运行 `check-return`；不为评估题伪造正式 gate。
