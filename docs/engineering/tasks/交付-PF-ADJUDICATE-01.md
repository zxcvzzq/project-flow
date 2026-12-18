---
title: 交付记录 · PF-ADJUDICATE-01 D2-F01 原报告候选版本绑定
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-d2-repair-builder
last_verified: 2026-12-18
verified_against: b66dde59f3165001036777741ce864b69ed23023
---

## 一句话结果

D2-F01：独立 Markdown 原件在顶层 `verified_against` 明确指向别的完整候选 OID 时，在写入本地账本前拒绝。唯一完整匹配才显示 `verified`；缺失、非完整和重复的元数据不继承索引结论，显示 `not-verified`。始终不签发发布授权。

## 变更文件

- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0855/manifest.json`
- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0855/notes.md`
- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0855/raw/green.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0855/raw/red-exact.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0855/raw/red.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0855/raw/typecheck.log`
- `src/core/adjudication.ts`
- `tests/adjudicate.test.ts`

## 逐条判据结论

- C1：本地 fixed、accepted、deferred、延期原件、历史与重复结果正常；JSON 区分原件候选绑定与不确定。
- C2：用新版本索引精确引用旧候选报告被拒绝；不存在的账本不创建，已有账本字节不改；重复相同声明不假装确定，冲突中的明确旧 OID 仍拒绝。候选隔离、幂等、跳序和所有 not-issued 不变。
- C3：基于精确父提交，只有核心、同包测试、回执与 repair-0855 新证据；历史证据未改。

## 验证证据

- 先红：`node --test --test-name-pattern='binds the pinned' tests/adjudicate.test.ts`：相同最终试验在父源上 0/1，退出 1，原错误实际记录返回 0。
- 后绿：`PF_D2_BOOKKEEPING_ONLY=1 node --test tests/adjudicate.test.ts`：3/3，退出 0；未创建 waiver 相关夹具。
- `npm run typecheck`：退出 0。此交付仅本地修复和证据，不是独审或者验收。

## 未验证

未进行独立复验、真实身份、签名、授权、正式 gate、发布、全仓全量测试或 waiver 相关夹具。没有匹配头部声明的旧 Markdown 仍保留，但只能算未验证元数据。

## 自决记录

固定的原件四元组保持不变；只读取仓内现有 flat front matter 约定的顶层字段，不从 Markdown 正文或缩写推测，且不由最后一项覆写冲突声明。原报告候选版本一致并不验证审阅者身份。

## 需要人工复核

从隔离只读的精确子提交复跑本地无授权夹具，检查退出码、账本未改、无发布授权及全部文件对象。

## 需要决定

无新增

## 经验系统交付检查

采纳 LESSON-GEN-003：依据父版真实失败和修复版实际正反例。L-001 沿冻结任务的说明不另采用。

## 本次发现

- 采纳 LESSON-GEN-003：原件字节与索引都精确并不代表两份文档描述同一版本，需各自验证后再比较声明。
