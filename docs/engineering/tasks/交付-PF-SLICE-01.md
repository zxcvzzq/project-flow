---
title: 交付记录 · PF-SLICE-01（B2 显式格式属性与独立选择情态）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-b2-builder
last_verified: 2026-12-18
verified_against: 0d0e42b7b4d4b43ace39c76861d1760d572a7a6d
---

## 一句话结果

只补修 F01 的一个边界：显式格式属性的独立选择情态可直接引入格式值，不强制重复写“使用”。普通业务字段、例句、退休引用和状态排序逻辑均未扩修。

## 变更文件

- `tests/slice-template.test.ts`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/manifest.json`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/negative.md`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/positive.md`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/raw/green.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/raw/matrix.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/raw/red.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/raw/targeted.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/raw/typecheck.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0848/regression.log`

## 逐条判据结论

- C1：不改状态发生条件、依赖或拓扑排序；旧 43 项定向覆盖全部保留，冻结流程矩阵 17/17。
- C2：仅当已有显式格式属性且下一操作数可按现有标识规则解析时识别独立选择情态。原样的“复验证据格式仅允许 draft-format。”在有效主条款之后属于冲突；另测普通 approval-format 字段以及示例中的同一句仍然惰性，原有字段/格式角色对照保持。
- C3：精确父版本 `0d0e42b7b4d4b43ace39c76861d1760d572a7a6d`。只改 checker 与本包回执，新增 repair-0848 专属证据，其它原始证据、样例与模板对象不变。此为 Builder 自检，而非独立签审。

## 验证证据

- 先红：在冻结父版本先加入两项验收，使用 node --test --test-name-pattern='F01 modal format property:' tests/slice-template.test.ts，1/2、退出 1；只剩独立选择情态的新反例未拒绝。
- 后绿：同两项 2/2、退出 0；完整切片定向 45/45、退出 0（原 43 + 新 2）；冻结离线工作流矩阵 17/17、退出 0；类型检查退出 0。见 repair-0848/raw 下各原始证据。
- 上轮独审原 16/17 边界对照、43/43、17/17 和未计入缺陷的超范围探索结果按原版保留；不得作为本次新版本独立证据。

## 未验证

最新独立复验、整库回归、真实 Planner 派发、并发和业务本地化运行未验证。未正式验收。

## 自决记录

先保留原有带动词解析，当有显式格式属性且不存在成功的动词匹配时才尝试明确列出的限定选择情态。后续标识与字段类型检查不变；不通过词尾猜格式，不重写模板 parser。

## 需要人工复核

在只读精确版本上复验原爭议表达及同类操作数对照，核对标注的冻结基线、回执和清单。

## 需要决定

无新增

## 经验系统交付检查

采纳 LESSON-GEN-001：用同样输入区分格式值与字段，并保留真实先红后绿。

## 本次发现

无新增经验
