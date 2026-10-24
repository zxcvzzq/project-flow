---
title: 交付记录 · 星号列表
doc_type: record
status: READY_FOR_REVIEW
owner: 测试
last_verified: 2026-10-21
verified_against: abc1234
---

# 交付记录：星号列表

## 本次发现

* 触发信号：表格列宽计算
  * 一句话结论：中文宽度必须按显示宽度算，不按字符数
* 证据：src/core/glob.ts；手工核对
* 适用范围：所有含中文的 Markdown 表格
* 失效条件：终端统一按字符数渲染
* 复核日期：2026-10-21
