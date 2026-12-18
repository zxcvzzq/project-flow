---
title: 交付记录 · PF-SLICE-01（B2 生效格式语义）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: Replacement Builder B2
last_verified: 2026-12-18
verified_against: b6d8ffe4f3fcb183ab943bbd091fae033e0d63dd
---

# B2 · 生效格式声明

## 一句话结果

只复修 F01：区分普通业务义务与选择证据格式的正文，带限定的主语和替换用词不再使冲突声明被漏计。

## 变更文件

- `tests/slice-template.test.ts`
- `docs/engineering/evidence/PF-SLICE-01/repair-0840/red.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0840/green.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0840/manifest.json`

## 逐条判据结论

- C1：结构化状态、可达性及排序未改，原覆盖与冻结 R2 矩阵保留。
- C2：审批编号要求不是格式声明；带限定的草稿格式、另一用词选择历史格式都会与正式正文冲突。既有注释、退休引文、示例边界仍为非生效文本。
- C3：仅改允许的 checker 测试文件和本轮回执，并新增本轮专属证据；上一版回执 SHA-256 `b818bcedf15b646b877d0be65e3816befd4791bcf5bcdf88324c3561a35bb492` 保留在父提交，其证据未改。

## 验证证据

**先红**：仅加入三项最新判例后，`node --test --test-name-pattern='F01 semantic declaration:' tests/slice-template.test.ts` 在冻结基线为 0/3，退出 1。原始 stdout 在 Builder scratch，提交版仅规范化尾空格，见 `docs/engineering/evidence/PF-SLICE-01/repair-0840/red.log`。
**后绿**：`node --test tests/slice-template.test.ts` 37/37（原 33、最新三项、补一项对照），冻结矩阵 17/17，类型和文档检查退出 0，见 `docs/engineering/evidence/PF-SLICE-01/repair-0840/green.log`。

## 未验证

未重跑完整独立 18 项、原始独立 30 项、全部普通套件或真实 Planner/并发/业务场景。没有正式验收。

## 自决记录

继续要求唯一的独立正规声明。识别额外正文时检查生效主语、格式选择关系和直接对象，不把普通批准编号、后文随带的格式提及或惰性示例当作声明。没有扩展模板语法或重写模板。

## 需要人工复核

按精确提交复查独立 18 项，包括原 15 项和当前 3 项，并核对清单。

## 需要决定

- needs: lead
- blocking: false
- question: 独立复核是否确认 F01 三项最新失败闭合？
- options: A. 复核固定候选；B. 对仍未通过项目退修。
- recommendation: A，不提前验收。
- consequence: 只有独立结果可用于后续依赖。

## 经验系统交付检查

- 采纳 LESSON-GEN-001：新三项分别保留先红、后绿和原件。

## 本次发现

无新增
