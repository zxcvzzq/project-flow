# PF-LAYOUT-03 C4 五角色签发与使用时点证据

本文件记录 A→P→K(B0)→V(R0)→L 的合成交付流程及各自失败边界。

## 五角色与阶段绑定

- 显式角色：A 作者 author-declare；P 决定 decide-approval 与 revoke-approval；K 备份 backup-snapshot；V 隔离恢复 verify-restore；L 签发 issue-version 与 revoke-issuance。核心验证 actor.role、principal、writerRole、动作与在该 expected 上签发的一次性能力记录。
- 成功顺序由定向 C4 实测：A 追加 seq=1；未审批时 K 的 B0 被 policy/BACKUP_STAGE_PRECONDITION 拒绝；P 审批追加 seq=2；K 产出 B0（manifest.chainHead.seq=2、digest=审批节点 digest）；V 产出 R0（proof.snapshotHead.seq=2、manifestDigest=B0）；此时 wouldAllow 仍 policy/USE_NOT_ISSUED；L 签发 seq=3（prevDigest=审批节点 digest）；K/V 再做 B1/R1 后 wouldAllow 成功（tests/fixed-layout-custody.test.ts:1246–1292；核心入口 1073、1168、1236、1511、1645、1871）。
- 成功 wouldAllow 是点时刻只读判断：checkedAt、chainHead、checked 八项（authority、chain、approval-window、issuance-window、B0、R0、B1、R1、fixtureOnly）与成功对象键精确断言；再次调用 checkedAt 变也保持 authority 快照不变。跨对象传 expected 被 CHAIN_OBJECT_MISMATCH 拒绝。
- 仅 B0/R0 可用但不具备 B1/R1 时，仍是未签发的 USE_NOT_ISSUED（签发前）或 custody/USE_B1_MISSING、recovery/USE_R1_MISSING（签发后）；不能以单备份/单演练冒充完整可用。

## 角色、阶段与前置拒绝

- 未经作者审批：policy/APPROVAL_STATE。P 被冒用 A 主体或 P 主体换写席/换能力/换角色：role/PRINCIPAL_MISMATCH、WRITER_SEAT_MISMATCH、CAPABILITY_SCOPE_MISMATCH、ROLE_NOT_ALLOWED；把 P 期望主体等同 A：role/PRINCIPALS_NOT_DISTINCT。
- 拒绝结论 claim 与实际 conclusion=reject 文档相符时仍 policy/DECISION_REJECTED，不产生同意。
- K 错主体/错写席：role/PRINCIPAL_MISMATCH、WRITER_SEAT_MISMATCH。V 错主体：role/PRINCIPAL_MISMATCH；复用同一 restoreInstanceId：recovery/RESTORE_INSTANCE_REUSED；同阶段回执已登记而换实例再来：policy/REHEARSAL_ALREADY_REGISTERED。
- L 签发缺 B0：custody/ISSUE_CUSTODY_MISSING；缺 R0：recovery/ISSUE_REHEARSAL_MISSING；错 B0/R0 摘要绑定：binding/ISSUANCE_BINDING_MISMATCH；authority 未登记 B0/R0：stale/CUSTODY_NOT_REGISTERED、REHEARSAL_NOT_REGISTERED；假 result=failure 的 proof：recovery/PROOF_RESULT；重复签发：policy/ISSUANCE_ALREADY_EXISTS。定向实例确认拒绝后 authority/chain 不变（tests/fixed-layout-custody.test.ts:1294–1344）。

## 有效窗边界

- 审批 approve：半开窗 [APPROVAL_FROM, APPROVAL_UNTIL)；from-1 报 time/APPROVAL_NOT_YET_VALID，until 或事件时间早于窗报 APPROVAL_EXPIRED；from 与 until-1 接受。
- 签发 L：半开窗 [ISSUE_FROM, ISSUE_UNTIL) 分别约束 now 与事件时间。now 的签发窗仍由 checkWindow 检查：from-1 报 ISSUANCE_NOT_YET_VALID、until 报 ISSUANCE_EXPIRED。AUD-02 修复后 event.at 自身必须满足 [issuance.from, issuance.until)（src/core/fixed-layout-custody.ts:1266）：now=from、at=from-1 报 time/ISSUANCE_TIME_WINDOW（旧实现误接收）；now=from、at=from 接受；now=until-1、at=until-1 接受。at=until 在合法 now=until-1 下先被 prepareCall 的事件时序检查报 time/TIME_IN_FUTURE，不能签发；now 自身出窗仍分别报 ISSUANCE_NOT_YET_VALID/ISSUANCE_EXPIRED。新增独立回归见 tests/fixed-layout-custody.test.ts:1377–1400；审批 approve 的事件/时钟窗约束保持 tests/fixed-layout-custody.test.ts:1346–1375 实测。
- 使用 wouldAllow：审批 until / 签发 until 分别拒绝 APPROVAL_EXPIRED、ISSUANCE_EXPIRED；rehearsalDeadline 边界报 REHEARSAL_DEADLINE_EXCEEDED、deadline-1 仍可；语义定义在 core 760–774、1236–1400 与 1871–1978（tests/fixed-layout-custody.test.ts:1346–1375、1377–1400）。

## 结论与限制

C4 五例实际验证五角色流程（含 AUD-02 独立边界回归）、缺一不可的 B0/R0/B1/R1 证据、拒绝/时间边界及 A/P/K/V/L 角色字段。这是合成 custodian 协议测试；没有现实保管人身份、真实签名、真实审批系统、自动执行或生产授权承诺。
