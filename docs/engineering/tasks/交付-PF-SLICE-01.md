---
title: 交付记录 · PF-SLICE-01（B2 F01/F02/R01 定向修复）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: Replacement Builder B2
last_verified: 2026-12-18
verified_against: 08268a8f262fa152a58b62b82e90e12082160ffe
---

# 交付记录：PF-SLICE-01 B2

## 一句话结果

修复模板生效格式判断与同状态键依赖排序，更正上轮清单含回执哈希的说明。定向 24/24、冻结矩阵 17/17，仅为 Builder 自检，未获独立复验或验收。

## 变更文件

- `docs/engineering/templates/行为切片.md`
- `docs/engineering/templates/退修复验.md`
- `tests/slice-template.test.ts`
- `docs/engineering/evidence/PF-SLICE-01/repair-0704/docs-check.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0704/r2-matrix.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0704/red-exact.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0704/targeted.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0704/typecheck.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0704/manifest.json`

## 逐条判据结论

| 判据 | Builder 自检 | 证据 |
|---|---|---|
| C1 · F02 | 同状态键分叉必须显式排序；直接或传递前件有效，环拒绝；实际输出稳定拓扑序且独立查询保留。跨 section 穿插也不提前后续写。 | docs/engineering/evidence/PF-SLICE-01/repair-0704/red-exact.log、docs/engineering/evidence/PF-SLICE-01/repair-0704/targeted.log、docs/engineering/evidence/PF-SLICE-01/repair-0704/r2-matrix.log |
| C2 · F01 | 格式只读当前生效正文。仅注释包含正确格式、正文却为 draft-format 的用例拒绝；健康条款附退休引文仍通过。既有反例保留。 | docs/engineering/evidence/PF-SLICE-01/repair-0704/red-exact.log、docs/engineering/evidence/PF-SLICE-01/repair-0704/targeted.log |
| C3 · R01 | 上轮原清单包含旧回执哈希：docs/engineering/evidence/PF-SLICE-01/next-round/manifest.json:32，基线回执 11564 字节独立复算 SHA-256 为 4d7a6393d02e83e2c5da7cfa154dabfda74b927c964467cdabf5d2b908d95971，与原清单一致。历史文件字节维持不变。新 manifest 封存本轮回执、模板、测试及原始输出，仅排除自身。 | docs/engineering/evidence/PF-SLICE-01/repair-0704/manifest.json |

## 验证证据

- 先红：在基线 08268a8f262fa152a58b62b82e90e12082160ffe 的临时副本仅附加两项本轮回归测试，运行 node --test --test-name-pattern='F01 repair follow-up|F02 repair follow-up' tests/slice-template.test.ts，exit 1、0/2。保留错误输出在 docs/engineering/evidence/PF-SLICE-01/repair-0704/red-exact.log。
- 后绿：node --test tests/slice-template.test.ts，exit 0、24/24（原 22 项及新增 2 项）。docs/engineering/evidence/PF-SLICE-01/repair-0704/targeted.log。
- 冻结回放：node docs/engineering/evidence/PF-SLICE-01/r2/workflow-matrix.mjs，exit 0、17/17。docs/engineering/evidence/PF-SLICE-01/repair-0704/r2-matrix.log。
- npm run typecheck 和 npm run docs:check 均 exit 0。docs/engineering/evidence/PF-SLICE-01/repair-0704/typecheck.log、docs/engineering/evidence/PF-SLICE-01/repair-0704/docs-check.log。

## 未验证

未重跑完整测试套件、原独审 30 项探针或真实 Planner、业务、并发与本地化回归。旧基线 24/30、上轮 30/30（含一项适配）、上轮补充排序和首次 M4 失败证据仍原样保留。此轮均为隔离合成样本和 Builder 自检。

## 自决记录

保留原调用接口；按拓扑顺序组织连续的 writer 行，同一个 section 可以穿插出现。保留回执的独立输入及全部旧清单，本轮 SHA-256 清单排除自身，无自引用。

## 需要人工复核

请独立核对本轮精确候选、回执哈希、全部上轮判据以及新增 F01/F02。保留未验证项。

## 需要决定

- needs: lead
- blocking: false
- question: 候选能否进入独立复验？
- options: A. 独立复验；B. 明确缺证后退修。
- recommendation: A，复验地图不改。
- consequence: 不直接更新验收。

## 派单预算

原轮次保留记账。本轮仅按最新换人指示限定范围执行。

## 经验系统交付检查

- 采纳：LESSON-GEN-001，以前后对照使回归可独立复验。

## 本次发现

无新增
