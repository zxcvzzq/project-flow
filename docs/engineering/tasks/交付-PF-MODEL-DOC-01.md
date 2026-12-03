---
title: 交付记录 · PF-MODEL-DOC-01
doc_type: task
status: READY_FOR_REVIEW
owner: codex-model-routing-builder
last_verified: 2026-12-03
verified_against: 4d446378643811fb86b27a57a0ed74086a2f6abf + isolated working tree
risk: L1
---

# 交付记录 · PF-MODEL-DOC-01

## 一句话结果

D6 冒烟测试按项目文档清单校验实际检查数量，并要求六份基础文档均在清单内。在七份受管文档的基线上，全部文档测试通过。

## 变更文件

- `tests/doc-system.test.ts`

## 逐条判据结论

- MD1 自查通过。CLI 检查须退出 0 且无错误，`checked` 须等于同一项目配置的 `managed_docs.length`。独立的清单检查要求保留六份基础文档，验证清单中每个条目的文档头和元数据。
- MD2 自查通过。以 `4d446378643811fb86b27a57a0ed74086a2f6abf` 为基线，变更限于测试与本回执。聚焦测试和实际七份文档的检查通过。

## 验证证据

- 先红：在基线上运行 `node --test --test-name-pattern='^D6:' tests/doc-system.test.ts`，exit 1，2 条 D6 测试均失败。第一条显示实际检查 7 份，预期 6 份；第二条显示多出本机 Agent 与模型清单。基线全量日志同样记录 607 条用例中 605 条通过，2 条 D6 断言失败。
- 后绿：`node --test tests/doc-system.test.ts` exit 0，38 条测试通过。
- `npm run typecheck` exit 0。
- `node src/cli.ts doc check --json` exit 0，`checked=7`、`errors=[]`。
- `git diff --check` exit 0。
- `node src/cli.ts check-return --task=docs/engineering/tasks/PF-MODEL-DOC-01.task.json --receipt=docs/engineering/tasks/交付-PF-MODEL-DOC-01.md --base=4d446378643811fb86b27a57a0ed74086a2f6abf --json` exit 0，0 个错误，0 个警告。

## 未验证

- 全量集成门禁由主会话在原工作区执行。子会话验证了隔离副本的类型、聚焦测试和文档检查。

## 自决记录

- 将六份基础文档作为必须存在的子集，数量预期从项目清单读取，使以后登记额外文档时可以沿用同一冒烟断言。
- 单项检查复用已有文档头解析和元数据校验。这样清单里新增的每份文档都会经过同样的断言，并在断言失败时显示文件路径。

## 需要人工复核

无。

## 本次发现

无新增。

## 建议

无。

## 经验系统交付检查

- 采用 OP-005。D6 两条测试共用同一项目文档清单，CLI 冒烟校验使用公开的 `checked` 和 `errors` 字段。
- 未采用 OP-001 和 OP-004。本次测试直接读取项目内清单，无外部状态或脚手架管理块。
- 未采用 LESSON-GEN-001 和 LESSON-GEN-011 作为新增做法。现有 D6 入口和基线复现已锁定 CLI 目标及七份文档的配置。
- 新增：无新增。
