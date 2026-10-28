---
title: 交付记录 · P0B-FIXTURE-01
doc_type: record
status: READY_FOR_REVIEW
owner: 施工子 Agent C
last_verified: 2026-10-24
verified_against: d1a0b98
---

# 交付记录：P0B-FIXTURE-01

## 一句话结果

好夹具：check-return 的 8 条形式检查全部通过。

## 变更文件

- `src/core/receipt.ts`（新建：回执解析）
- `src/commands/check-return.ts`（新建：命令编排）
- `tests/check-return.test.ts`（新建：夹具测试）
- `tests/fixtures/check-return/**`（新建：黄金与反例夹具）

## 逐条判据结论

| 判据 | 结论 | 证据 |
|---|---|---|
| A1 | 通过 | 好夹具退出 0 |
| A2 | 通过 | 8 个坏夹具各命中一条规则 |
| A3 | 通过 | 退出码 0/1/2 均已覆盖 |

## 验证证据

先红：改实现前运行 `node --test tests/*.test.ts`，退出码为 `exit 1`，新增用例全红。
后绿：改实现后运行同一命令，退出码为 `exit 0`，全部用例通过。

引用证据：`src/cli.ts:1`、`tests/check-return.test.ts:1`。

## 未验证

无。

## 自决记录

无。

## 需要人工复核

无。

## 本次发现

- 触发信号：检查器只校验已有节，漏写“本次发现”不会被发现。
- 一句话结论：把“本次发现”列为必填节，缺节/空节报 CR-11。
- 证据：`tests/check-return.test.ts:1`。
- 适用范围：所有交付记录。
- 失效条件：回执模板默认带本节之后，漏写概率降到可忽略。
- 复核日期：2026-10-25。

## 经验系统交付检查

- 检索的相关经验：L-001、L-002、L-003。
- 采用：先红后绿；每个负向夹具只破坏一条规则。
- 新增经验/知识/规则候选 ID：无新增。
