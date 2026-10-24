---
title: 交付记录 · 测试夹具
doc_type: record
status: READY_FOR_REVIEW
owner: 测试
last_verified: 2026-10-24
verified_against: f807d5d
---

# 交付记录：测试夹具

## 变更文件

- `src/cli.ts`（修改：只加接线）

## 本次发现

- 触发信号：改 CLI 参数解析
- 一句话结论：非法参数必须显式失败，不能回落默认值
- 证据：DESIGN §10.1；tests/cli.test.ts
- 适用范围：所有 CLI 命令
- 失效条件：参数解析换成库且库自身抛错
- 复核日期：2026-10-24
