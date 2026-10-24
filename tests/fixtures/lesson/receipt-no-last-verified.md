---
title: 交付记录 · 缺 last_verified
doc_type: record
status: READY_FOR_REVIEW
owner: 测试
verified_against: f807d5d
---

# 交付记录：缺 last_verified

## 本次发现

- 触发信号：改 CLI 参数解析
- 一句话结论：非法参数必须显式失败
- 证据：tests/cli.test.ts
- 适用范围：所有 CLI 命令
- 失效条件：参数解析换成库
- 复核日期：2026-10-24
