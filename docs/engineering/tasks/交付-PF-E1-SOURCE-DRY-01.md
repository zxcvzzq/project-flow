---
title: "PF-E1-SOURCE-DRY-01 · 离线来源/授权拟决策交付"
doc_type: delivery-receipt
status: DONE_WITH_UNVERIFIED
owner: isolated-builder
last_verified: 2026-12-18
verified_against: 937497708e9e10753f53eed8f9e969550b926e37
---

## 一句话结果

仅完成 E1 的纯合成内存目录与拟决策。匹配可记 `eligible-in-synthetic-check`，所有结果的 `releaseAuthorized` 均为 false。独审和正式 E1 均未完成。

## 变更文件

`src/core/authoring-source-evidence.ts`

`tests/authoring-source-evidence.test.ts`

`docs/engineering/tasks/交付-PF-E1-SOURCE-DRY-01.md`

`docs/engineering/evidence/PF-E1-SOURCE-DRY-01/summary.txt`

`docs/engineering/evidence/PF-E1-SOURCE-DRY-01/manifest.json`

## 逐条判据结论

- C1 离线：对外部注入的合成原件、确切 task ID/version/output_ref、规范 SHA-256、原件 raw SHA-256 和已核合成签发的包 raw SHA-256 做一致性核对；用不同角色的注入签发人/原件作者。Astra 卷宗的真实可信方和实际签名不由此函数证明。
- C2 离线：未声明的新包不能自称 legacy；旧包只有确切版本、内容和独立合成负责人范围批准才给出仿真判断。waiver 绑定替代人、原因、批准引用与确切对象，缺项、错引用/版本、错对象或重复目录项拒绝；单字节变化即使规范摘要相同也不复用签发字节范围。
- C3 离线：仅新 core、新测试、此回执和此证据目录。四入口无需分四套规则，拟统一可读结果，但任何一处都没有实际接线。未改 README/配置、现有规则、鉴权或发布逻辑。

## 验证证据

同一批隔离测试的红底座是无逻辑参考占位（不是原产品入口），退出 1，0/9；实际纯模块 9/9、退出 0；类型 0；另从原 01A 单测选 13 个普通形状/兼容控制，13/13，退出 0。独立 Python Astra 规范摘要向量作为测试字面预期。磁盘只使用测试构建隔离副本与 scratch；运行器无网络/端口，未启动 PF 任何命令入口或执行器。摘要及原件哈希见证据清单；不把测试退出记作独审或正式验收。

## 未验证

未查或签发真实原件、公开验证身份、正式批准的名单与替代引用，未接线或运行四个真实入口，不验证 token、宿主、生产或 gate。只实现明确的 JSON/安全整数规范子集；不认证声明者、任意数字 lexeme、重复 JSON 键策略、跨语言扩展或签名格式，不对真实输入给授权。原 E1 BLOCKED 条件不变。

## 自决记录

兼容性留在现有 01A；草拟验证器用独立内存目录，拒绝歧义。规范摘要用于结构比对，原件/签发分别绑定 raw 摘要。Astra 分支不消费多余 waiver，本子片不改变现有 01A 对历史包的规则。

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
