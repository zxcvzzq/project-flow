---
title: 交付记录 · PF-SLICE-01（B2 格式槽与字段类型）
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: Replacement Builder B2
last_verified: 2026-12-18
verified_against: 013c2ef6890a7af1d55071db03f967279e8e3200
---

## 一句话结果

只复修 F01。格式属性、格式选择对象和业务字段按语义槽区分，同一字面名可有不同角色。

## 变更文件

- `tests/slice-template.test.ts`
- `docs/engineering/evidence/PF-SLICE-01/repair-0843/red.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0843/green.log`
- `docs/engineering/evidence/PF-SLICE-01/repair-0843/manifest.json`

## 逐条判据结论

- C1：不改状态、可达性和排序；原状态覆盖及冻结矩阵保留。
- C2：明确写成字段的标识不构成格式声明。格式属性和按某格式填写都识别为选择格式，与有效主条款冲突即报告。未限定词只认明确的固定格式字面值，不靠词尾猜。原注释、退休引文、示例边界保持惰性。
- C3：冻结写集内仅改 checker 和回执，并新增专属证据。前一版回执 SHA-256 `d965392af3dfd3d3473b349b55f6d781b23696d9940032fa8c060d2edbabaefd` 可在父提交复算；以前证据保持原样。

## 验证证据

**先红**：在固定父提交仅加入测试，`node --test --test-name-pattern='F01 operand role:' tests/slice-template.test.ts` 1/6、退出 1，最新三个原样对照均失败。原始输出在同轮 scratch，提交版只规范化尾空格；见 `docs/engineering/evidence/PF-SLICE-01/repair-0843/red.log`。

**后绿**：`node --test tests/slice-template.test.ts` 43/43、退出 0（保留原 37；新 6 含最新三例和三项对照），冻结矩阵 17/17、类型和文档检查退出 0；见 `docs/engineering/evidence/PF-SLICE-01/repair-0843/green.log`。

## 未验证

未重跑独立矩阵、整库回归和真实 Planner/并发/业务，未正式验收。

## 自决记录

以属性、选择谓词和操作数为单位解析；明确字段类型优先于字面拼写，未限定时使用固定格式名而非后缀推断。模板和状态图未改。

## 需要人工复核

固定候选独立重验最新三例、操作数对照及原基线规则。

## 需要决定

- needs: lead
- blocking: false
- question: 固定候选的最新 F01 对照是否满足独立复验？
- options: A. 复验；B. 对未闭问题退修。
- recommendation: A，不提前验收。
- consequence: 仅独审结论可供后续采用。

## 经验系统交付检查

- 采纳 LESSON-GEN-001：同字面值按字段和格式分别留正反证。

## 本次发现

无新增
