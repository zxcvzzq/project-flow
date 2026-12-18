---
title: 交付记录 · PF-C3-HANDOFF-DRY-01 合成接续契约
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: c3-isolated-builder
last_verified: 2026-12-18
verified_against: ce4d113d1693465e5507855589f34b5f14d87370
---

# PF-C3-HANDOFF-DRY-01（离线，未签）

## 一句话结果
离线验证器可核对初交、独立退回、原角色退修和独立复验的合成证据链；不证明真实角色会话、独立性、Git 原件或正式 Gate。

## 变更文件
<!-- scope -->
- `src/core/role-revision-evidence.ts`
- `tests/role-revision-evidence.test.ts`
- `docs/engineering/evidence/PF-C3-HANDOFF-DRY-01/SHA256SUMS`
- `docs/engineering/evidence/PF-C3-HANDOFF-DRY-01/boundary.md`
- `docs/engineering/evidence/PF-C3-HANDOFF-DRY-01/red.log`
- `docs/engineering/evidence/PF-C3-HANDOFF-DRY-01/red.exit`
- `docs/engineering/evidence/PF-C3-HANDOFF-DRY-01/green.log`
- `docs/engineering/evidence/PF-C3-HANDOFF-DRY-01/green.exit`
- `docs/engineering/evidence/PF-C3-HANDOFF-DRY-01/typecheck.log`
- `docs/engineering/evidence/PF-C3-HANDOFF-DRY-01/typecheck.exit`

## 逐条判据结论
- 冻结原包及输入要与四步各自的证据一致；builder、auditor 必须两名不同参与者、不同会话又在各自角色内沿用同一标识及路线摘要。混用、缺字段或拟切换会话都拒绝。
- D1 与 D2 各绑定确切 Git OID 和 receipt blob；退回指向 D1，D2 引用 D1 与第一次独立审查，重新检查指向 D2 及第一次审查，不把旧意见当新版通过。检查需覆盖退回的 findings 和影响面；明确要求所给后继证据指向 D1→D2，但纯函数不核查 Git。
- 缺项、错误目标/版本、重复证据、重复 finding、重复审查引用、供应的已见候选键中的重放拒绝。重新标注独立审查的原件不重置候选键；历史集合由调用者提供，本模块不持久化也不认定授权。

## 验证证据
父版仅加新测试文件时，新模块不存在，`node --test tests/role-revision-evidence.test.ts` 退出 1。当前 `node --test tests/role-revision-evidence.test.ts tests/role-session-resume-port.test.ts tests/role-session-ledger.test.ts tests/run-resume.test.ts tests/role-session.test.ts` 36/36（新 7、既有 29），类型检查退出 0。原件为同 ID 下 hash 清单；Lead 指定新离线写集，未提供正式可执行 C3 任务包，不伪造签发或将历史 C3 回执用于 check-return。

## 未验证
未验证真实会话、模型、路线、角色身份或独立审查；未查证 Git、源证据、归档时序、权限与真实门禁。未接 C2 或日常 dispatch/run/CLI。父项测试的 C2 本地夹具不是 C3 联测，不能抵扣任何真实 C3 判据。

## 自决记录
使用合成任务号和显式合成输入；验证器本身无 I/O（仅计算摘要），无执行、签发或派发能力。不接真实入口。

## 需要人工复核
核对确切提交、冻结新增路径、两角色会话链、逐版审查引用和原件边界。

## 需要决定
- needs: astra
- blocking: true
- question: 真实恢复前件、可逆任务和独立见证窗口何时具备？
- options: 保留离线合成；或具备 C2 真实前件及获准双角色测试后另开一次具名联测。
- recommendation: 先封存真实 C2 前件，不在普通执行路径打开任何降级。
- consequence: 没有获准窗口和独立角色证据时不发起联测、不正式签发。

## 经验系统交付检查
采用 LESSON-GEN-003 的同角色会话与独立复验分层。建议把每次退修的「目标提交、回执字节对象、上轮审查引用」作为一组冻结值；新提交及时复跑失败项和影响面，不转移旧裁决。适用于确有独立执行人与真实回执可核的流程；变更证据信任/部署后重验。未晋升经验。

## 本次发现
候选层去重不能依赖审查文档标签；换标签不应把完全相同的 D1/D2 再记一次。
