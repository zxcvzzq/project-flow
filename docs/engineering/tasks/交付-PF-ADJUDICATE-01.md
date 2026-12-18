---
title: 交付记录 · PF-ADJUDICATE-01 对齐元数据
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: replacement-d2-builder
last_verified: 2026-12-18
verified_against: a1aa3c96146fade638d9287b2f8c00f722f93465
---

## 一句话结果

D2 审计原文以一致左边距识别平面声明，保留相对缩进使嵌套、多行文段不能当作提交绑定。全程只是本地元数据记账，不签发授权。

## 变更文件

- `src/core/adjudication.ts`
- `tests/adjudicate.test.ts`
- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0900/red.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0900/green.log`
- `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0900/manifest.json`

## 逐条判据结论

- C1：以 exact Git 原件核对同边距且完整的当前 OID；合法的普通本地流水继续按版本留痕，释放授权字段保持未签发。
- C2：一致缩进的旧 OID 先中止，不写流水，嵌套、多行片段、重复、短或缺声明仍留未核实。无缩进的先前对照通过。
- C3：固定父对象为当前审过版本；只改核心绑定判断、定向夹具和本包证据，旧清单保持可回读。

## 验证证据

**先红**：加入对齐夹具后在固定基线用 `PF_D2_BOOKKEEPING_ONLY=1 node --test --test-name-pattern='D2 margin:' tests/adjudicate.test.ts` 得 1/3、退出 1（匹配和旧版本两项失败）；见 `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0900/red.log`。原始输出在本轮 scratch，入库版仅规范化尾空格。

**后绿**：同一只记账开关下，`node --test tests/adjudicate.test.ts` 和 `npm run typecheck` 退出 0；见 `docs/engineering/evidence/PF-ADJUDICATE-01/repair-0900/green.log`。

## 未验证

没有执行豁免夹具、真实流程、门禁、授权、签署、发布或完整测试套件；仍待独立复验。

## 自决记录

以现有解析器判定块界，再从有意义行取共同的左边距，不修剪相对缩进。空白和注释不决定字段列。仍扫描每项声明，不能让末项覆盖重复或矛盾项。

## 需要人工复核

独立验证统一缩进、嵌套和旧版引用；核对流水是否保持。

## 需要决定

- needs: lead
- blocking: false
- question: 本地独立复验是否确认对齐元数据缺陷关闭？
- options: （A）绑定新候选复验；（B）对未闭项退修。
- recommendation: A，不预先验收。
- consequence: 仅限非授权的本地元数据证据。

## 经验系统交付检查

- 采纳 LESSON-GEN-001：保留先红后绿及 C2 局部证据。

## 本次发现

无新增
