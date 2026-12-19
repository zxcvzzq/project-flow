# PF-LAYOUT-03 C3 完整性与防篡改证据

本文件记录合成链的严格解析、仅追加、外部当前锚点与历史检查自检。

## 严格解析

- decodeStrictJson 位于 src/core/fixed-layout-custody.ts:239–265：先限字节再 UTF-8 与 JSON 词法/结构检查，拒绝重复键、尾随数据、非法 UTF-8、孤立代理、非安全整数/小数、超字节或深度。decodeCanonicalJson 进一步要求原始字节正是 encodeCanonical 的唯一形式。
- 实测触发：DUPLICATE_KEY（顶层与嵌套）、TRAILING_DATA、INVALID_JSON、INVALID_UTF8、LONE_SURROGATE、UNSAFE_NUMBER（9007199254740992 与 1.5）、BYTE_LIMIT、NON_CANONICAL（键顺序错与尾随空白）（tests/fixed-layout-custody.test.ts:1056–1072）。

## 仅追加与新记录

- authorDeclare/approveDecision 收到前链后返回新节点；测试先保存权威链与原 authoring，确认追加不修改旧节点/输入，第二节点 seq=2、prevDigest=第一节点 digest、角色/动作匹配，verifyChainSnapshot 独立复算 count/headDigest（tests/fixed-layout-custody.test.ts:1074–1105）。
- 返回节点及 proof 由核心复制；调用返回后清空输入的 package/book/source/manifestBytes，已返回记录与摘要仍保持（tests/fixed-layout-custody.test.ts:1185–1217）。

## 逐项篡改检测

- 对合法三节点链逐类修改后，用测试私有 ownDigest 重算必要摘要以隔离下一项检查，实际拒绝：节点版本/kind→integrity/CHAIN_NODE_VERSION；增/缺字段→CHAIN_NODE_FIELDS；时间非安全整数→CHAIN_TIME；重复 seq、删中层、换序→CHAIN_SEQ；断 prevDigest→CHAIN_PREVIOUS_DIGEST；错角色→CHAIN_ROLE；主体不拥有角色→CHAIN_PRINCIPAL；不允许动作→CHAIN_ACTION；动作与序号阶段不符→CHAIN_SEQUENCE；重复 eventId→CHAIN_EVENT_ID_DUPLICATE；时间倒序→CHAIN_TIME_ORDER；跨对象拼接下一对象节点→CHAIN_OBJECT_MISMATCH；改写 payload 不重算 digest→CHAIN_DIGEST_MISMATCH（tests/fixed-layout-custody.test.ts:1107–1145）。
- 测试核心链验证常量：verifyChainSnapshot 先验证独立期望/链结构，只报告结构自洽；它不把自洽链当作当前可用。（tests/fixed-layout-custody.test.ts:1147–1183）。

## 独立当前事实与旧视图

- 攻击者改写 issueUntil 并重算末节点 digest 后，内部链自洽；独立 authority/checkpoint 仍钉住真实头：wouldAllow 报 stale/CHECKPOINT_HEAD_MISMATCH。即使同时伪造匹配 authority 与 checkpoint 头，独立 issuance 期望仍在 binding/CHAIN_ISSUANCE_PAYLOAD_MISMATCH 拒绝。
- 截尾前缀结构有效但当前 checkpoint 计数不符：stale/CHECKPOINT_COUNT_MISMATCH；真实追加撤销节点后重放旧头/旧三节点也被计数锚点拒绝。
- inspectHistoricalCustody 对旧链相对当前 checkpoint 报 historicalIntact=true、usable=false、grantsAuthority=false、classification=currently-unknown、currentStatus=unknown、reasons 含 CHECKPOINT_DISAGREES；这只是历史完整性观察，绝不放行授权（tests/fixed-layout-custody.test.ts:1147–1183）。

## 结论与限制

C3 五例覆盖上述严格解码、追加、篡改、锚点与复制边界。检测针对显式传入的静态合成链与独立输入，不声称读取真实持久日志、防回滚存储或抵抗拥有同进程内 authority 写权的敌手。
