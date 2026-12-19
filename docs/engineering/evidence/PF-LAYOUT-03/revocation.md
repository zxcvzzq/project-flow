# PF-LAYOUT-03 C6 撤销优先、冲突与历史证据

本文件记录合成 custody 的审批/签发撤销、封存、重复/冲突幂等语义与恢复后仍封存的实测。

## 入口与封存语义

- revokeCustody 位于 src/core/fixed-layout-custody.ts:1753–1870；wouldAllow 在 1871–1999；inspectHistoricalCustody 在 2000–2046。角色 P 仅能 revoke-approval，角色 L 仅能 revoke-issuance；用该 expected 上一次性能力、独立主体和有效当前 checkpoint 约束。
- 撤销证据只允许立即生效：effectiveAt 必须等于 now，否则 revocation/REVOCATION_NOT_IMMEDIATE。targetId、reason（非空至多 512）、revocationSourceRef 与原始 revocation 字节必须有据；revocationOriginal 超限/不可用不产生撤销。目标必须是链中已存在的对应 decide-approval/issue-version 节点，否则 REVOCATION_TARGET_NOT_FOUND。
- 新撤销节点记录 targetKind/targetId/targetDigest、原因、原文来源/摘要/长度、effectiveAt、objectDigest；仅追加且 prevDigest 为当前尾，主体/角色/动作匹配。撤销后 authority 模拟置 sealed、revokedApprovalIds 或 revokedIssuanceIds，pendingRevocation 清空，seenAt=事件时间；核心返回 appended=true/alreadyRevoked=false 的节点，不自行持久化。
- 任意待决撤销优先阻止使用与新备份/恢复/审批/签发（如 revocation/REVOCATION_PENDING、REVOCATION_PENDING_OTHER）；已封存/已撤销后 issueVersion、approveDecision、wouldAllow 都先返回 revocation/VERSION_SEALED。撤销不可被更高 generation、旧 checkpoint 重放、旧快照、重新审批、再次签发、B2/R2 恢复消除。

## 签发前撤销审批

- tests/fixed-layout-custody.test.ts:1998–2076：prepareB0R0 的当前状态为 approved、chain 2。伪造能力→role/CAPABILITY_INVALID；理由为空→format/REVOCATION_REASON；旧 checkpoint→stale/CHECKPOINT_HEAD_MISMATCH；全部不改快照。
- 合法 P revoke-approval 追加 seq3、role=P、principal=P、prevDigest=审批节点（chain[1]）digest；payload 指向 targetKind=approval、approvalId 与其节点 digest。结果 state=revoked、sealed=true、revokedApprovalIds=[approvalId]、seenAt=T_REVOKE。之后 issue/approve/use 相应报 VERSION_SEALED。
- 同审批的完全相同撤销请求（同 eventId、所有 payload 相同）与换 eventId 但同目标请求幂等返回 alreadyRevoked=true、appended=false、node=null、同 revocationDigest；同 eventId 改正文→revocation/REVOCATION_CONFLICT。待决另一目标的写→REVOCATION_PENDING_OTHER；待决期间 wouldAllow→REVOCATION_PENDING；时钟倒退、generation 落后分别 CLOCK_ROLLBACK、STALE_GENERATION，旧 checkpoint/旧链配当前 checkpoint 报 CHECKPOINT_HEAD_MISMATCH。
- inspectHistoricalCustody 当前视图：historicalIntact=true、classification=currently-invalid、currentStatus=invalid、revoked=true、usable=false、grantsAuthority=false、reasons=[VERSION_REVOKED]。撤销不污染同夹具里的 sibling 对象，sibling 仍 wouldAllow=true 且快照未被改动。

## 签发后撤销与断开 B2 恢复

- tests/fixed-layout-custody.test.ts:2078–2172：prepareB1R1 的三节点 issued 对象在 wouldAllow 成功为基线；合法 L revoke-issuance 追加 seq4、role=L、prevDigest=chain[2] digest，targetKind=issuance、targetId=issuanceId、targetDigest=签发节点 digest。封存后 wouldAllow→VERSION_SEALED；旧 checkpoint、旧快照配当前 checkpoint 被 CHECKPOINT_HEAD_MISMATCH，旧 issued 快照若不带 checkpoint 在 issueVersion 被 ISSUANCE_ALREADY_EXISTS，不可重复签发绕过。
- 封存后允许 K 做 B2 保全（chainHead.seq=4、head=撤销节点 digest），且 V 可在隔离根做 B2 的 R2；这是保全，不是解除封存。c6-b2-disconnected 在 B03 X 构造 B2 vault，main 隔离后只需 B2 vault 恢复：独立重算四节点链/摘要、verifyChainSnapshot count=4/headDigest=撤销节点、逐项 manifest 字节与读取审计、回读 SHA 与对象声明一致。R2 成功绑定 seq4 的撤销头与 B2。authority.state 仍 revoked、sealed=true；R2 之后 wouldAllow 仍 VERSION_SEALED；inspect 仍 currently-invalid。[VERSION_REVOKED]。旧链对当前 checkpoint 为 currently-unknown、CHECKPOINT_DISAGREES、grantsAuthority=false、usable=false。

## 签发后撤销审批

- tests/fixed-layout-custody.test.ts:2174–2251：主体/能力/写席/目标不存在/非立即生效分别被 PRINCIPAL_MISMATCH、CAPABILITY_SCOPE_MISMATCH、WRITER_SEAT_MISMATCH、REVOCATION_TARGET_NOT_FOUND、REVOCATION_NOT_IMMEDIATE 拒绝。合法 P revoke-approval 在已四节点链追加 seq4，targetId=approvalId、targetDigest=审批节点 digest，prevDigest=chain[2] digest（签发节点），撤销 effectiveAt 是当前；随后 state revoked、sealed=true，issue→VERSION_SEALED。
- 同 approval 或 covered issuance 的重复撤销请求（含 L 用同撤销原有 issuance payload 重试）幂等返回同 digest、node=null、appended=false；同 eventId 改正文→REVOCATION_CONFLICT。待决/异目标/回滚/generation/旧 checkpoint 分别按相同拒绝码；B2 缺项时 custody/MANIFEST_ITEM_MISSING 且 authority 不变。healthy sibling 仍可用且快照未变。

## 限制

C6 三例覆盖合成撤销、冲突、待决、幂等、封存优先及 B2 恢复后仍封存。撤销是静态合成记录，无真实可靠时钟、透明日志、CRL、可信执行环境或抗回滚保证。
