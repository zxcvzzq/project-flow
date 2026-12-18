---
title: D1 修订交付 · JSON 报告版本
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder-d1
last_verified: 2026-12-18
verified_against: e2eebd29dd5c94b4c8506383ba37b95f840e9d3b
---

## 一句话结果

D1-F01：未签本地草稿创建、当前和过时报表 JSON 统一使用现有 CLI 顶层 `schemaVersion: 1`。文件内容、状态与退出语义保持原样。

## 变更文件

- `src/cli.ts`
- `tests/approval-draft.test.ts`
- `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/repair-0835/red.log`
- `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/repair-0835/green.log`
- `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/repair-0835/manifest.json`

## 逐条判据结论

- C1 / D1-F01：三种未签草稿报表保留原字段，顶层版本为 1。
- C2：拒绝与错误分支不改；本次未重跑其余原始拒绝探针，见父提交原有材料。
- C3：变更限 JSON 报表两处、定向断言和独占修订证据；原回执、原证据与冻结合同不改。

## 验证证据

**先红**：固定父提交代码在新增版本断言下，`node --test --test-name-pattern=C1: tests/approval-draft.test.ts` 退出 1（0/2）。
**后绿**：同一测试退出 0（2/2，涵盖创建和两种状态）；普通 CLI 15/15，类型检查退出 0。
原始输出见 `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/repair-0835/red.log` 与 `docs/engineering/evidence/PF-APPROVAL-DRAFT-01/repair-0835/green.log`。

## 未验证

不运行或验证正式 gate、不签发或使用真实授权。全量回归、独立复验待完成。

## 自决记录

沿用 CLI 通用包装函数，未向草稿文件自身加字段，也未改写错误报表。

## 需要人工复核

复核三个 JSON 输出路径的版本字段和原状态；本交付不是独立验收。

## 需要决定

- needs: lead
- blocking: false
- question: 独立复验是否确认 D1-F01 闭合？
- options: （A）核对固定候选；（B）对剩余问题退修。
- recommendation: A，继续维持正式操作未验证。
- consequence: 只结算离线未签报表行为。

## 经验系统交付检查

- 采纳 LESSON-GEN-009：本轮只实测普通本地合成草稿，不进入正式路径。

## 本次发现

无新增
