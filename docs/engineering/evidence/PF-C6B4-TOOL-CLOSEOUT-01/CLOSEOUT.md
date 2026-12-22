# PF-C6B4-TOOL-CLOSEOUT-01 · 有限隔离归档

本件是负责人 m31204 授权的有限隔离收口，只归档既有事实，不是完整 C6/B4 验收，不是正式 gate/review，不是官方账单、实付或 served-model 证明；校准永久 HELD。所有 u 为本地安全系数估价（1u=0.00000001 元）。

## 1. 旧工具试点（仅按隔离试点采纳）

- 试点入口 `docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md`：11,297 字节，SHA-256 `f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542`。
- 独立只读审计结论 **ACCEPTED_WITH_FINDINGS**，P0=0、P1=1、P2=6；lead 采纳为「仅隔离试点记录」，不是正式 C6/B4 验收，不授权再调用、合入、推送或发布。
- 工具轮 12+7+7=26 个上游请求，本地保守估价 119,574,400u，加旧无工具轮 11,353,600u 共 130,928,000u < 500,000,000u。C6 自动派工 runner exit 1，B4 两臂 exit 0 且交付，单题单对仅作描述。
- P1：工具轮预算基数误写为 486,464,000u；500,000,000−11,353,600 应为 **488,646,400u**，少 2,182,400u（只收紧、未超支）；按正确基数名义余 369,072,000u 对记录 366,889,600u（记录数非权威）。该预算面禁用，不可复用。
- 六项 P2 限制：
  1. B4 两臂非完全同构：full served base 15,481B（归档归一 15,367B）对 trimmed 7,119B，stdin 对 --prompt-file，注入不同绝对路径。
  2. trimmed 是任务特定手工确定性裁剪，不是通用优化器。
  3. C6 note 为 V1，B4 note 为 V2，C6 与 B4 不可互作性能对照。
  4. 隔离 dsh-home 模板拷贝旧 sessions，但实际 trace 为新会话，未读旧路径。
  5. 仅观察到工具调用范围合规，非 OS 硬隔离或抗恶意提示证明。
  6. usage、耗时与费用均为本地观察/安全估价，非官方账单、实付或速度证明。

## 2. 首份正式归档 D 被拒绝

- 被拒候选 D=`5c181fe9776c7eed4c6212477f741e448bb079ad`；独立终审 **CHANGES_REQUESTED**，P0=0、P1=2、P2=2。
- P1-01：在允许清单外写入 `/tmp` 八个文件。P1-02：把 `/tmp/verify_pf.js` 实跑脚本冒充 `node -e` 内联全文并删改函数/调用。
- lead 拒绝 D，未采纳，未 gate/merge/push；旧 D 与原件保留，不补救、不重试。两 P2 为阶段/退出码记录错误及末尾 LF 细节。

## 3. 两次失败修订

- R1：7 笔本地结算 82,379,600u，余 59,713,600u；第 8 个预留 65,123,200u，差 5,409,600u，代理本地 429 `budget_exhausted` 未转发；零交付，未重试。
- R2：12 笔结算 218,577,600u，余 699,042,800u；零交付。根因：抄写验证命令漏 3 个 `pair.` 前缀触发 ReferenceError exit 1，随后写文件前 max-tokens 结束；冻结任务书原命令在隔离副本可复现 exit 0 / ASSERT PASS。
- 699,042,800u 仅作 R3 剩余包络，不视作必须花完。

## 4. 边界

全部 usage/charge/耗时只是本地观察或保守估价，不是官方账单、实付或 served-model 证明；校准永久 HELD；主仓、生产、交易与共享配置未改；已有拒绝与失败记录保留不动。本收口记录的回执与独立审由 lead 后验。

## 5. verifier 输出

```text
PF-CLOSEOUT-CHECK status=OK
head=6fb0e212c93c3ee39465c00268705710326b7335
parent=e6313b0a53d3f733c2a9a5d104f4a76ae6cfdee8
scope=limited-isolated-tool-pilot-closeout-only
readoutSha256=f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542
pilotAudit=ACCEPTED_WITH_FINDINGS P0=0 P1=1 P2=6
firstFormalAudit=CHANGES_REQUESTED P0=0 P1=2 P2=2 rejected
r1=admitted:7 finalized:7 rejected:1 chargeU:82379600 remainingBeforeNextU:59713600 nextReservationU:65123200 shortfallU:5409600
r2=admitted:12 finalized:12 rejected:0 chargeU:218577600 remainingU:699042800
r3=budgetU:699042800 umbrellaU:1000000000 spentR1R2U:300957200 maxUpstreamRequests:32
limits=local-upper-estimate,not-bill,not-served-model,not-full-C6-or-B4
verifiedInputs=14 inputsVerified=true
scriptSha256=13270492c03f19a45d3ceec67f6596a771f20e957c87f09c88ea3b1a549aef05
```
