---
title: 交付记录 · PF-EXP-REUSE-01 · 跨任务复用与人工晋升草样
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-builder-e5
last_verified: 2026-12-18
verified_against: a92421ca2769b83a0389e4c3b7d540fd0bc7dd46
---

## 一句话结果

交付跨任务经验复用与人工晋升模板。通过同一合成来源、两个有独立交付的接收判断，演示可核验地采用或拒绝；仅产出脱敏人工提案草样，不触发实际晋升或全局写入。

## 变更文件

- `docs/engineering/templates/经验复用与晋升.md`
- `tests/experience-reuse.test.ts`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/adopt-artifact.json`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/adopt-receipt.json`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/adopt-taskbook.md`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/index.md`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/proposal.json`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/reject-artifact.json`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/reject-receipt.json`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/reject-taskbook.md`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/source-artifact.json`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/source-receipt.json`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/source-taskbook.md`
- `docs/engineering/evidence/PF-EXP-REUSE-01/fixtures/source-verification.json`
- `docs/engineering/evidence/PF-EXP-REUSE-01/negative.md`
- `docs/engineering/evidence/PF-EXP-REUSE-01/positive.md`
- `docs/engineering/evidence/PF-EXP-REUSE-01/raw/red-sanitized.log`
- `docs/engineering/evidence/PF-EXP-REUSE-01/raw/targeted.log`
- `docs/engineering/evidence/PF-EXP-REUSE-01/raw/typecheck.log`
- `docs/engineering/evidence/PF-EXP-REUSE-01/regression.md`
- `docs/engineering/evidence/PF-EXP-REUSE-01/manifest.json`

## 逐条判据结论

- C1 本地通过：接收任务 A 采用、B 拒绝同一条合成经验，各有独立任务书、回执和实际合成产物；独立重算串并输出与摘要，适用／失效条件、理由和来源链可打开核对。
- C2 本地通过：未验证或错摘要不可晋升，无交付不建空回执，拒绝不改全局库。哨兵只在一次性夹具目录，防泄漏对照只使用虚构传入标识与允许字段投影。
- C3 自测：冻结直接基线 `a92421ca2769b83a0389e4c3b7d540fd0bc7dd46`，前件 B2 回执 blob `fd0e23347e83c9d0867f41c793c25725c3c4a580`，隔离可消费裁决而非正式签署；其独立证据清单 SHA-256 `100dd4f91e1f254cbf48c6a211d9fa7e5421ec88ac17c27bfc07a955df9f9999`。仅冻结写集。此回执随准确交付提交封存；提交自引用版本另由 Lead 绑定。实际底层服务模型未核实。

## 验证证据

- 先红：冻结父版本无新模板，`node --test --test-name-pattern='experience reuse template defines' tests/experience-reuse.test.ts` 退出 1，缺件 ENOENT。`docs/engineering/evidence/PF-EXP-REUSE-01/raw/red-sanitized.log` 为只遮盖绝对工作目录的对照副本，完整原件保存在本任务隔离 scratch。
- 后绿：`node --test tests/experience-reuse.test.ts tests/slice-template.test.ts` 退出 0，49/49（本包 4、前件 45），见 `docs/engineering/evidence/PF-EXP-REUSE-01/raw/targeted.log`。
- `npm run typecheck` 退出 0，见 `docs/engineering/evidence/PF-EXP-REUSE-01/raw/typecheck.log`。机械收件从冻结头比较准确版本，使用 `flow check-return` 的本地 Node CLI。

## 未验证

未执行全套回归、真实任务检索/注入、实际人工晋升、发布或索引全局写入。样例验证仅对合成产物有意义，不得将它当成外部审核人签名。仍待独立复验与正式处置。

## 自决记录

三种文件各自单独链接；两个接收任务不共享回执或产物。现有人工检索、注入、复用记录不变；将提案与真实晋升分开，用显式字段白名单代替复制来源自由文本。

## 需要人工复核

请按准确候选和清单从实际文件重算摘要，独立检查来源与两份接收证据、未验证/未交付拒绝条件、全局库无写入与脱敏字段完整性。

## 需要决定

- needs: lead
- blocking: false
- question: 是否对冻结交付发起独立只读复验？
- options: (A) 依靠确切版本独立查验；(B) 保留待补证。
- recommendation: A，按本包冻结 C1–C3 复验，不调用真实晋升。
- consequence: 独审未完成前，不作正式通过或任何实际全局写入。

## 经验系统交付检查

- 采纳 LESSON-GEN-006：结果以已绑定产物为单一输入，并用可独立重算的状态规则检查；不同入口用明确链接避免伪造统一摘要。
- 未采纳 OP-005：冻结计划不另注入泛标签命中。
- 未采纳 OP-006：冻结计划不另注入泛标签命中。

## 本次发现

无新增
