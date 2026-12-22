---
title: "JSONL 记录汇总 core 与只读 CLI · PF-TOKEN-02-EVAL-01-T2"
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
  output_ref: astra-01/PF-TOKEN-02-EVAL-01-T2/v1
  content_sha256: f017313b177f9d3a2cb238cade6749192683859db2624896833c8bccd120e2ad
---

# PF-TOKEN-02-EVAL-01-T2 · JSONL 记录汇总 core 与只读 CLI

> 评估题草案，待 lead 审签与冻结；未纳入正式任务，不得落 main。

## 详细规格

### core：`src/core/jsonl-summary.ts`
导出 `summarizeJsonl(text: string): { nonEmptyLines: number; validObjects: number; invalidLines: number; keys: string[] }`。
- 用 `\n` 分行；每行末尾至多去掉一个 `\r`；`.trim()` 后为空的行不计数。
- 对每个非空行做 `JSON.parse`：解析成功且值是非 null、非数组的普通对象才算 validObjects，并把该对象自有顶层可枚举键加入集合；解析失败、数组、`null`、数字/字符串/布尔值都计 invalidLines。
- `nonEmptyLines === validObjects + invalidLines`；`keys` 去重后按 JavaScript 默认字符串排序（`.sort()`）。
- 空输入返回 `{ nonEmptyLines: 0, validObjects: 0, invalidLines: 0, keys: [] }`。

### CLI：`src/tools/jsonl-summary.ts`
- 只接受必填 `--file=<path>` 和可选 `--json`；重复/未知选项或空值不得静默忽略。
- 无 `--json` 可打印一行易读摘要；有 `--json` 且读取成功时 stdout 只输出一行 JSON，形状严格为 `{"schemaVersion":1,"ok":true,"nonEmptyLines":N,"validObjects":N,"invalidLines":N,"keys":["..."]}`，exit 0（含 invalidLines 的普通数据仍成功）。
- 缺参数、非法选项、文件读失败 exit 2，不能输出堆栈；`--json` 时输出 `{schemaVersion:1,ok:false,error:{code:"USAGE" 或 "IO",message:"..."}}`。

在 `tests/jsonl-summary.test.ts` 写至少 8 个 node:test 用例（空/CRLF/有效对象/数组 null 标量/坏 JSON/键排序/CLI 成功和 IO 错误退出），并实际运行。不要调用网络/模型/外部服务或引入依赖。

## 判据

- **C1** src/core/jsonl-summary.ts 导出纯函数 summarizeJsonl(text: string)，返回 {nonEmptyLines,validObjects,invalidLines,keys}：按 
 分行、删每行末尾至多一个 \r、trim 后空的行忽略；JSON.parse 后仅非 null 非数组对象计 validObjects 并把其自有顶层 key 加入 keys；解析失败/数组/null/标量计 invalidLines；keys 去重并默认字典序排序。空输入四值为 0,0,0,[]。 证据 `node --test tests/jsonl-summary.test.ts`。
- **C2** src/tools/jsonl-summary.ts 仅支持 `--file=<path>` 与可选 `--json`；成功读取一个 JSONL 文件并 exit 0（即使含无效行）；--json stdout 为一行 JSON {schemaVersion:1,ok:true,nonEmptyLines,validObjects,invalidLines,keys}。缺参数/未知或重复选项/读文件失败 exit 2，不打印堆栈；--json 时给出带 USAGE 或 IO code 的 JSON error。 证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/C2.md`。
- **C3** tests/jsonl-summary.test.ts 使用 node:test + strict assert 且至少 8 个用例，覆盖空/CRLF/合法对象/数组/null/标量/坏 JSON/键排序/CLI 成功及 IO 失败的退出行为；node --test、npm run typecheck、npm run docs:check exit 0；只改 allowed_paths 并交十节回执。 证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/C3.md`。

## 交付边界

- 只写 allowed_paths：src/core/jsonl-summary.ts、src/tools/jsonl-summary.ts、tests/jsonl-summary.test.ts、docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T2/**、docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T2.md。
- 按 output_schema 十节写回执；自报不代替隐藏 grader。
- 以 lead setup 冻结的 PF_SETUP_OID 为 base 运行 `check-return`；不为评估题伪造正式 gate。
