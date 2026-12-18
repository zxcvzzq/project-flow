---
title: 交付记录 · PF-TOKEN-01 A2 混合归属
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-a2-builder
last_verified: 2026-12-18
verified_against: e54442fdf8a109f093b97e58c622bae774693c4a
---

## 一句话结果

先从全部可观察记录确定事件归属是否跨任务，再按已验收集合汇总。待验记录能证明归属不明，不能替已验收任务累计用量。

## 变更文件

- `src/core/run-usage.ts`
- `tests/run-usage.test.ts`
- `docs/engineering/evidence/PF-TOKEN-01/repair-0853/red.log`
- `docs/engineering/evidence/PF-TOKEN-01/repair-0853/green.log`
- `docs/engineering/evidence/PF-TOKEN-01/repair-0853/manifest.json`

## 逐条判据结论

- C1：本地合成数据中，已验收整体按同一来源事件去重，待验独有事件不进入已验收汇总；真实渠道逐项对账仍未验证。
- C2：跨已验收和待验任务的共同观察不归到任意单任务；该单任务用量及身份为未知。相同来源在全局有证据的部分只计一次，纯待验冲突不增加已验收事件数量；输入倒序、重复导出、排队/开始和未知值对照通过。不生成信用或实际计费。
- C3：直接父对象为本次冻结基线；仅核心汇总、定向测试和交付物改变，CLI 外层和旧原件不改。

## 验证证据

**先红**：`node --test --test-name-pattern='A2 mixed acceptance' tests/run-usage.test.ts` 在固定基线上对合成归属用例退出 1；0/1，见 `docs/engineering/evidence/PF-TOKEN-01/repair-0853/red.log`（原始 stdout 同轮 scratch 保留，入库版仅规范尾空格）。

**后绿**：`node --test tests/run-usage.test.ts` 9/9，`npm run typecheck` 两者退出 0；见 `docs/engineering/evidence/PF-TOKEN-01/repair-0853/green.log`。

## 未验证

无真实渠道试验或实际费用，未重跑完整套件或独立审计，不作正式验收。

## 自决记录

将归属与集合分母拆开，保持原全局去重和字段缺失语义，无 CLI 更改。

## 需要人工复核

按固定新提交独立复验当前混合归属用例；真实渠道对账仍需相应材料。

## 需要决定

- needs: lead
- blocking: false
- question: 本地独立复验是否关闭 A2 的混合归属发现？
- options: （A）复验固定候选；（B）对剩余问题退修。
- recommendation: A，区分本地用量聚合和实际渠道待验。
- consequence: 未验证项目不能按通过处理。

## 经验系统交付检查

- 采纳 LESSON-GEN-003：保留先红后绿原始退出及无真实用量的限制。

## 本次发现

无新增
