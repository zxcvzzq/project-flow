---
title: 子串式身份断言必须给可变值加边界
doc_type: experience
status: PROPOSED
owner: external-executor
last_verified: 2026-12-06
verified_against: internal project (sanitized)
risk: L2
---

# 子串式身份断言必须给可变值加边界

## 触发信号

用“stdout 包含某段文本”（`includes` / `expectContains`）断言来自只读探针的身份值，例如
Compose project、发布端口、卷名、数据库名/用户/端口，而批准值可能恰好是错误观测值的前缀。

## 一句话结论

给每个参与比较的身份值加引号、分隔符或整行边界，或改用整行精确相等；只比较裸值会让
“批准值是错误值前缀”的观测假绿。

## 证据

批准卷名为 `kie_pgdata`，夹具先打印裸值 `volume=kie_pgdata`；把观测换成错误卷
`kie_pgdata_other` 时，子串匹配仍然命中，预检通过、退出码 0。夹具改为输出
`volume="kie_pgdata"` 并让期望值包含引号后，同一反例在预检失败、退出码 1、步骤全部跳过；
其余 project/端口/数据库反例保持失败。

## 适用范围

配置化门禁、烟测、环境身份断言、任何把只读探针 stdout 当作“批准值 vs 实测值”比较输入的
流程；也适用于把多个字段拼成 `a|b|c` 一行后做子串匹配的场景。

## 失效条件

匹配器已改为整行或精确相等；或取值空间由格式保证互不为前缀（例如定长、带类型前缀或
结构化 JSON 逐字段比较）时，不需要额外加边界。

## 复核日期

2027-03-06
