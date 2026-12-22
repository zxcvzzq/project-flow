---
title: "统一 diff 文本统计核心 · PF-TOKEN-02-EVAL-01-T3"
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
  output_ref: astra-01/PF-TOKEN-02-EVAL-01-T3/v1
  content_sha256: e4fdf7366366ae5c9f8212e5b0e30e899817d3e494007ab9761999203ccbc708
---

# PF-TOKEN-02-EVAL-01-T3 · 统一 diff 文本统计核心

> 评估题草案，待 lead 审签与冻结；未纳入正式任务，不得落 main。

## 详细规格

在 `src/core/diff-stats.ts` 导出 `parseDiffStats(text: string): { files: number; additions: number; deletions: number }`。
- 按 `\n` 分行；每行末尾至多去掉一个 `\r`（CRLF 与 LF 均可）。
- 每遇到以 `diff --git ` 开头的行，`files` 加一。
- 以 `+` 开头且不以 `+++ ` 开头的行，`additions` 加一；以 `-` 开头且不以 `--- ` 开头的行，`deletions` 加一。其它行（含 hunk 头、上下文、空行、notes）不计数。
- 只按上述行前缀工作；不对 diff 做语义合法性校验，不抛错，不读文件。空字符串返回 `{files:0,additions:0,deletions:0}`。

在 `tests/diff-stats.test.ts` 写至少 8 个 node:test 严格断言用例，覆盖空、一/多文件、增删行、`+++`/`---` 头、CRLF 和任意非结构化文本。不得引入依赖、联网或调用模型。

## 判据

- **C1** src/core/diff-stats.ts 导出 parseDiffStats(text: string): {files:number;additions:number;deletions:number}：按 
 分行并去掉每行至多一个 \r；每遇以 "diff --git " 开头的行 files+1；以单 + 开头且不以 "+++ " 开头的行 additions+1；以单 - 开头且不以 "--- " 开头的行 deletions+1；其余忽略；空文本为 0/0/0。 证据 `node --test tests/diff-stats.test.ts`。
- **C2** tests/diff-stats.test.ts 用 node:test+strict assert、至少 8 个用例，覆盖空文本、单/多文件、多增删、+++/--- 头不计、CRLF、混合文本不抛错；node --test tests/diff-stats.test.ts、npm run typecheck、npm run docs:check exit 0。 证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/C2.md`。
- **C3** 只改 allowed_paths 的约定源/测试/证据/回执，不引入依赖或调用网络/模型；十节回执与 check-return exit 0。 证据 `docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/C3.md`。

## 交付边界

- 只写 allowed_paths：src/core/diff-stats.ts、tests/diff-stats.test.ts、docs/engineering/evidence/PF-TOKEN-02-EVAL-01-T3/**、docs/engineering/tasks/交付-PF-TOKEN-02-EVAL-01-T3.md。
- 按 output_schema 十节写回执；自报不代替隐藏 grader。
- 以 lead setup 冻结的 PF_SETUP_OID 为 base 运行 `check-return`；不为评估题伪造正式 gate。
