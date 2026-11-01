---
title: project-flow 摘要层
doc_type: index
maintenance_mode: manual
status: active
owner: 维护者
audience: 读者 + agent
source_of_truth: 摘要只做导航；事实以对应源文档为准
last_verified: 2026-11-01
verified_against: not-version-bound
---

# project-flow 摘要层

> 摘要层是给人读的短页：结论先行、细节链接到权威文档。当前**没有**摘要文档；摘要生成器不在 v1 范围。

## 适用范围

- 读者：想用几分钟了解项目现状、不想先读完整设计或运行手册的人。
- 范围：每个主题一页短摘要，指向对应权威源文档；摘要不复制事实真源。

## 快速导航

- 项目文档入口：[../README.md](../README.md)
- 设计入口：[../DESIGN.md](../DESIGN.md)
- 运行手册：[../RUNBOOK.md](../RUNBOOK.md)

## 当前状态

还没有摘要。等文档数量或读者需要时再添加；不生成空摘要，也不把摘要当成第二事实源。

## 权威来源

摘要只做导航，事实以对应源文档为准。

## 文档检查

```bash
node src/cli.ts doc check --dir=.
```
