---
title: 交付记录 · PF-RUN-FACTS-01 隔离返工
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: a1-replacement-builder
last_verified: 2026-12-18
verified_against: 3af0455a5f2c8bcb3dd325da5cf0bc2d8cae5fb3
---

# 交付记录：PF-RUN-FACTS-01

## 一句话结果

本修订只为普通 JSON 读取的冲突记录增加物理来源行，不改账本和 project-status 投影。原始终态时长保留；冲突记录与按 attempt 投影的结果不能混为一谈。此回执未签批。

## 变更文件

- `src/core/agent-runs.ts`
- `tests/agent-runs.test.ts`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/manifest.json`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/negative.md`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/positive.md`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/raw/cli-compat-0805.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/raw/git-healthy-0805.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/raw/green-0805.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/raw/project-status-0805.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/raw/red-0805.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/raw/targeted-0805.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/raw/typecheck-0805.log`
- `docs/engineering/evidence/PF-RUN-FACTS-01/repair-0805/regression.log`

## 逐条判据结论

| 判据 | Builder 自检 | 证据 |
|---|---|---|
| C1 | 普通 Git 账本读取和 PF-RUN-FACTS 定向结果无新增失败；不改 runner | 本轮目录 regression.log |
| C2 | 两种次序均可从 runs JSON 读到冲突字段、各记录自己的来源以及两冲突来源行；原始行不变 | 本轮目录 positive.md、negative.md 和回归输出 |
| C3 | 本轮增量指向审核父对象，写集限公共读投影、对应测试、回执和新专用证据；保留历史证据，不重新宣称合规 | 本轮目录 manifest.json |

## 验证证据

- 先红：精确父版本 3af0455 上，新定位测试 source 为 undefined，0/1 退出 1。后绿：候选 1/1 退出 0，定向 12/12、状态投影 39/39、普通 CLI 7/7、正常 Git 账本 4/4，类型检查退出 0。
- 父版本 3af0455 的独审：原冻结回放 31/32、退出 1；Astra 修订版仍是 31/32、退出 1，原始证据对照 1/1，新增复验 68/68。2ee6074 的旧结果也原样保留。这些不是对本次最终候选的独审；完整独立复验仍待新提交。
- 父版本新增 repair-01/f2-disclosure-manifest.json 的文件名属于原任务目录通配，但不在当时更窄的枚举文件名清单内。该发现不追认旧版、原文件不删除不改写；本轮新证据仅在已授权的独占 repair-0805 目录，使用约定的 manifest.json。

## 未验证

- 历史对象 `021c609` 未取得。独审在其固定输入中查找退出 128；未恢复该对象，不把其旧结果归给任何新提交。
- 真实外部 Provider 行为未验证；实际服务模型也独立列为未验证。配置名或合成执行器结果不能证明真实 Provider 或实际服务模型。
- 原冻结回放尚未通过、全量测试尚未通过复验，未正式验收。旧 26/32 和本次父对象的 31/32 均保留。

## 自决记录

不变更稳定的 CLI 序列化或旧形状；只在确认两个显式事实不一致的原始记录上附加来源。按物理行编号，聚合冲突来源按路径与行号稳定排序。投影、过滤、限额和去重口径维持不变。

## 需要人工复核

用直接父对象绑定新提交、回执 blob 和清单，逐条复验不再依赖本地自证。

## 需要决定

无新增

## 经验系统交付检查

采用 LESSON-GEN-003：保留明确的先红后绿、真实退出码及比较基线；过去的结果不冒充新成果。

## 本次发现

无新增经验
