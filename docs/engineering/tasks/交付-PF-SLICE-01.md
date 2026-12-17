---
title: 交付记录 · PF-SLICE-01（B2 生效格式及状态前件复修）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: Replacement Builder B2
last_verified: 2026-12-18
verified_against: dffc8faad32900222b42a5c0a56e0bfa27e76752
---

# 交付记录：PF-SLICE-01 B2

## 一句话结果

仅修复上轮独审余下的 F01 与 F02：同行举例不参与生效格式判断；批内消费已声明状态时，必须有同状态键的可达生产者，不能靠反向无环依赖或排序蒙混。C3 沿用已复核的历史证据。独立复验尚未进行。

## 变更文件

- `docs/engineering/templates/行为切片.md`
- `docs/engineering/templates/退修复验.md`
- `tests/slice-template.test.ts`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/docs-check.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/r2-matrix.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/red.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/supplement-first-harness.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/supplement-replay.mjs`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/supplement.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/targeted.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/typecheck.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0736/manifest.json`

## 逐条判据结论

| 判据 | Builder 自检结论 | 证据 |
|---|---|---|
| C1 · F02 | 读取明确状态前置/结果字段，反向无环时拒绝归档提前消费 published；经只读中转的显式传递依赖仍通过，保留并行查询与稳定序。历史没有结构化状态的文本保持原依赖检查。 | docs/engineering/evidence/PF-SLICE-01/repair-0736/red.log、docs/engineering/evidence/PF-SLICE-01/repair-0736/targeted.log、docs/engineering/evidence/PF-SLICE-01/repair-0736/supplement.log |
| C2 · F01 | 格式仅来自当前编号条款的生效正文；注释、引用、同行「示例：」等尾段均不构成声明。保留正文有效复例。 | docs/engineering/evidence/PF-SLICE-01/repair-0736/red.log、docs/engineering/evidence/PF-SLICE-01/repair-0736/targeted.log、docs/engineering/evidence/PF-SLICE-01/repair-0736/supplement.log |
| C3 · R01 保持 | 上轮回执 4263 字节 SHA-256 0acc84d4a0f8329bf7511f0b8e1fd8eb8e3a02d3248f45352f059f5a46731ae3 与 docs/engineering/evidence/PF-SLICE-01/repair-0704/manifest.json 一致；全部旧清单和证据不变。本轮清单包括新回执、模板、测试和全部当前留档原始输出，仅排除自身。 | docs/engineering/evidence/PF-SLICE-01/repair-0736/manifest.json |

## 验证证据

- 先红：基线仅附加两个新局部合成用例，node --test --test-name-pattern='second follow-up' tests/slice-template.test.ts，0/2、exit 1，见 docs/engineering/evidence/PF-SLICE-01/repair-0736/red.log。
- 后绿：node --test tests/slice-template.test.ts，26/26、exit 0，包含先前 24 项。docs/engineering/evidence/PF-SLICE-01/repair-0736/targeted.log。
- 补充：本轮 Builder 从上轮独审的 12 份数据样本读取输入与期望，用本地 checker 回放，12/12、exit 0。没有执行历史日志中的命令。首轮回放参数索引错误日志保留，修正后结果单列；这不是独立复验。docs/engineering/evidence/PF-SLICE-01/repair-0736/supplement.log、docs/engineering/evidence/PF-SLICE-01/repair-0736/supplement-first-harness.log、docs/engineering/evidence/PF-SLICE-01/repair-0736/supplement-replay.mjs。
- 冻结 R2 矩阵 17/17、exit 0；npm run typecheck、npm run docs:check 各 exit 0。docs/engineering/evidence/PF-SLICE-01/repair-0736/r2-matrix.log、docs/engineering/evidence/PF-SLICE-01/repair-0736/typecheck.log、docs/engineering/evidence/PF-SLICE-01/repair-0736/docs-check.log。

## 未验证

未独立复验，未重跑原 30 项探针或整套测试，真实 Planner、并发、业务及本地化回归不在本轮合成自检内。历史最初失败和上轮 10/12 原始独审未改动。

## 自决记录

语义状态只读相应字段内约定的显式输入、输出，不依赖状态名在自由正文或切片 ID 中的字面排列。对旧自由正文保持原依赖图规则。修订后的确切 commit 由独立复验绑定。

## 需要人工复核

请绑定本轮提交及原回执和新清单，独立复核两个剩余 finding 并确认原判据。

## 需要决定

- needs: lead
- blocking: false
- question: 是否进入独立复验？
- options: A. 独立复验；B. 明确缺证后退修。
- recommendation: A，不提前验收。
- consequence: 独立验证结论再决定后继。

## 派单预算

历史耗时不覆写，本轮按最新用户换人指示执行局部复修。

## 经验系统交付检查

- 采纳：LESSON-GEN-001，以明确前置状态和前后对照使结论可重跑。

## 本次发现

无新增
