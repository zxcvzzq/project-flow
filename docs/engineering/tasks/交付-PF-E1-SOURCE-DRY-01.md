---
title: "PF-E1-SOURCE-DRY-01 · 离线来源/授权拟决策交付"
doc_type: delivery-receipt
status: DONE_WITH_UNVERIFIED
owner: isolated-builder
last_verified: 2026-12-18
verified_against: 5ff703d2bc34fc35901286149f0d0d8d368365cf
---

## 一句话结果

仅完成 E1 的纯合成内存目录与拟决策，修复前版误用规划 JSON-only 摘要作为正式对象依据的差异。匹配可记 `eligible-in-synthetic-check`，所有结果的 `releaseAuthorized` 均为 false。独审和正式 E1 均未完成。

## 变更文件

`src/core/authoring-source-evidence.ts`

`tests/authoring-source-evidence.test.ts`

`docs/engineering/tasks/交付-PF-E1-SOURCE-DRY-01.md`

`docs/engineering/evidence/PF-E1-SOURCE-DRY-01/authority-repair/summary.txt`

`docs/engineering/evidence/PF-E1-SOURCE-DRY-01/authority-repair/manifest.json`

## 逐条判据结论

- C1 离线：对外部注入的合成原件、确切 task ID/version/output_ref、01A §38 规范包/任务书对 SHA-256、原件与已核合成签发的包/书 raw SHA-256 做一致性核对；用不同角色的注入签发人/原件作者。Astra 卷宗的真实可信方和实际签名不由此函数证明。
- C2 离线：未声明的新包不能自称 legacy；旧包只有确切版本、内容和独立合成负责人范围批准才给出仿真判断。waiver 绑定替代人、原因、批准引用与确切对象，缺项、错引用/版本、错对象或重复目录项拒绝；单字节变化即使规范摘要相同也不复用签发字节范围。
- C3 离线：仅新 core、新测试、此回执和此证据目录。四入口无需分四套规则，拟统一可读结果，但任何一处都没有实际接线。未改 README/配置、历史任务书、现有规则、鉴权或发布逻辑。

## 验证证据

历史 01A Builder/AUD 两对原文只读重算 2/2，与当时封存声明相等；不代表原件授权或签发验证。合成对先红：唯一受控差异是在 checker 将正式摘要换回规划 JSON-only，测试 7/15、退出 1；后绿正式包/书 binder 15/15、退出 0，类型 0。测试明示两种摘要互不替代，首 front matter 只删对应行、正文同名/第二块/尾换行保留，原件与签发分别绑定同版原始包/书并拒绝缺项。回归证据仅合成与只读历史文件，无真实入口或模型操作。

本次原件在 evidence 的 authority-repair 区；上一版 evidence/summary.txt 和 evidence/manifest.json 无改动，仍固定到父提交 `231bd9b` 的源码与原用例，不拿来作为本次绿证。

此后续 commit 仅更正回执元数据，验证对象仍为 `5ff703d`。

## 未验证

未查或签发真实原件、公开验证身份、正式批准的名单与替代引用，未接线或运行四个真实入口，不验证 token、宿主、生产或 gate。仅实现有明确证据的 JSON 安全整数和 LF front matter 窄格式；不擅自处理 CRLF/混合行尾、BOM、额外数字字面形式/整数索引键、重复解码键、歧义或不明 digest 行。完整跨语言扩展、签名/原件访问与真实格式处理需 Astra 明确，不对真实输入给授权。原 E1 BLOCKED 条件不变。

## 自决记录

兼容性留在现有 01A；草拟验证器用独立内存目录，拒绝歧义。以 `JSON.stringify([P,B])` 区分权威对象：P 递归排序、移除声明摘要和可选的 dispatch seal；B 从首 front matter 移除单一 digest 行后逐字保留。原件与签发分别绑定包/书 raw 摘要，规划 JSON-only 只留供旧规划材料的来源登记。Astra 分支不消费多余 waiver，本子片不改变现有 01A 对历史包的规则。

## 需要人工复核

独立补测 exact digest、实际与原件对象、签发角色、旧包/waiver 范围及缺项，再评价合成逻辑；不能把未接线的结果替换成正式放行条件。

## 需要决定

- needs: lead
  blocking: false
  question: 独审是否接收此合成测试的确切提交，仅作 E1 准备？
  options: 接收离线准备；限定范围退修
  recommendation: 仅验数据模型和 fail-closed 语义，保留真实授权前件。
  consequence: 合成结果不解锁真实派发、合法签发或 E3。

## 经验系统交付检查

采纳 LESSON-GEN-013：先绑定独立、可重算证据与确切对象，把原件、签发和实际放行分列。保留红参考占位和新模块绿结果；原 E1 真实条件不制造替代证据。

## 本次发现

无新增通用经验。需 Astra/Lead 冻结真实 canonicalization 和签发识别合同后才能讨论生产入口接线。
