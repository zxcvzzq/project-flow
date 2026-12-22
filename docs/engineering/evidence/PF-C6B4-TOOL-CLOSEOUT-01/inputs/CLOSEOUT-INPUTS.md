# PF-C6B4-TOOL-CLOSEOUT-01 · 只读事实摘要

本件为 R3 收口准备，只摘录 S3 继承证据和 lead 的失败记录；冻结输入哈希由 `verify-closeout.mjs` 核对。所有 u 为本地安全系数估价（1u=0.00000001 元），不是官方账单、实付或 served-model 证明。不要把本摘要当作完整 C6/B4 的验收。

## 1. 已完成、仅按隔离试点采纳的三次工具调用

- 只读入口：`docs/engineering/review/PF-C6B4-TOOL-FORMAL-01-READOUT.md`（11,297 字节，sha256 `f1045844b737e63d11a7b30b5c90a4781eaed1b51b9e7e869d8bc912ae395542`）。
- 独立只读审计未签名：`docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/independent-audit.md`（18,948 字节，sha256 `084e3f5d8a9f8fa5b58db431ac55038903f0cecb56a2efc2e8eb9084291e7ee6`）；结论 **ACCEPTED_WITH_FINDINGS**，P0=0、P1=1、P2=6。
- lead 采纳：`docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/inputs/lead-acceptance.md`（11,551 字节，sha256 `86d7537388b85613df887374e0f50586eb059d3eb7641d96985bebfb7a22da31`）；结论 `ACCEPTED_WITH_FINDINGS（仅隔离试点记录）`，**不是正式 C6/B4 验收，不是 gate，不授权再调用、合入、推送或发布**。
- 工具轮实际共 12+7+7=26 个上游请求，均模型 `deepseek-v4-flash`；本地保守估价合计 **119,574,400u=¥1.195744**，加旧无工具轮 11,353,600u=¥0.113536，共 **130,928,000u=¥1.309280 < 500,000,000u=¥5**。
- 三次真实调用是 C6 自动派工 1 次、B4 完整/裁剪各 1 次。C6 runner exit 1（12 个上游 200 后本地 per-run 上限拒绝下一次），但产出了真实可用文件，不能称为整次运行成功或正式 C6；B4 两臂 exit 0 且交付，单题单对仅作描述，不外推质量、速度或普遍成本。
- P1：lead 把工具轮新预算基数误写为 486,464,000u；原 500,000,000−11,353,600=488,646,400u，少 2,182,400u=¥0.021824（只收紧，不是超支）。按正确基数余额 369,072,000u，冻结 summary 的 366,889,600u 非权威；两轮每笔重算与实际合计正确，也未超原 5 元。该预算面已禁用，不可复用。
- 六项 P2 非阻断限制：(1) B4 两臂并非完全同构，full 实际 served base 15,481B（归档归一 15,367B）对 trimmed 7,119B，投递 stdin 对 --prompt-file，注入了不同绝对路径；(2) trimmed 是任务特定的手工确定性裁剪，不是通用优化器；(3) C6 用 V1 note，B4 两臂同用 V2 note，C6 与 B4 不可互作性能对照；(4) 隔离 dsh-home 模板拷贝了旧试点 sessions，但实际 trace 是新会话，未读旧路径；(5) 仅观察到工具调用范围合规，不是 OS 硬隔离或抗恶意提示证明，wrapper 仅为认证读取 key 且不存 key；(6) usage、耗时和费用均为本地观察，不是官方账单、实付、served-model 或速度证明。
- 已采纳 B4 定向单题观察：served base 15,481→7,119B（−8,362B，−54.0146%；归档归一 15,367→7,119B，−8,248B，−53.6735%）；加同版 note 的总 prompt 18,835→10,473B（−8,362B，−44.3961%）；本地保守 charge 34,884,800→23,072,000u（少 11,812,800u=¥0.118128，−33.8623%）。

## 2. 首份正式归档 D 被独立审计拒绝

- 冻结被拒候选 D=`5c181fe9776c7eed4c6212477f741e448bb079ad`。独立终审原文 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-AUDIT.md`（15,832 字节，sha256 `840a4629ef087bd2d63cd91f0e3978a20d3560dd7d0903c4c3c935812dc28009`）：**CHANGES_REQUESTED**，P0=0、P1=2、P2=2，C1/C2 内容事实获认可，但 C3 不满足、C4 整体不满足。
- P1-01：builder 在允许清单外写入 `/tmp` 八个临时文件；P1-02：checks 把从 `/tmp/verify_pf.js` 实跑的脚本说成 `node -e` 内联全文，并删改了函数/调用。lead 拒绝 D、未采纳、未 gate/merge/push；旧 D 与原件保留，不补救、不覆盖、不重试。
- 拒绝裁定 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/inputs/FAILED-ATTEMPT-DISPOSITION.md`（4,993 字节，sha256 `7427d8c1604632fa799853bd137dc5bb424141825ba802011180a573d150b48d`）。两 P2 为首轮证据文本的阶段/退出码记录错误及末尾 LF 细节。

## 3. 两次真实修订均无交付，预算余额是 R3 上限

- R1：`docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/inputs/R1-BUDGET-SUMMARY.json`（sha256 `0a2da9bdce648e339c4ca1c44c26e66798851ecc3222d15c33b87d26ee716685`）与同目录 `R1-BUDGET-LEDGER.jsonl` 显示：7 个请求 200 并结算，本地 charge **82,379,600u**，剩余 59,713,600u；第 8 个请求预留 **65,123,200u**，不够差 **5,409,600u**，代理本地 429 `budget_exhausted`、未转发；`admitted=7,finalized=7,rejected=1,held=0,overrun=false`。没有产生允许交付，随后未重试。
- R2：冻结 S3=`e6313b0a53d3f733c2a9a5d104f4a76ae6cfdee8`。其 12 个请求 200 并结算，共 24 条账（12 admit/12 finalize），tokens input=53276、output=7804、cache_read=461952、cache_creation=0；按本地公式 `(input+cache_read+cache_creation)*400 + output*1600` 得 **218,577,600u=¥2.185776**；预算 U=917,620,400，余 **699,042,800u=¥6.990428**，`admitted=12,finalized=12,rejected=0,held=0,overrun=false`。
- R2 未交付根因（`R2-FAILURE-ROOT-CAUSE-VERIFICATION.json`，sha256 `4de0472171e6dd59babe1335f092047a516bb7b4df6c85407acfe71a58ac91fa`）：19 次已完成工具调用全是只读，0 次 write/edit、0 条 bash 重定向；builder 抄写验证命令时漏 3 个 `pair.` 前缀，ReferenceError exit 1；随后在写文件前达到 max-tokens 结束，两 allowed 文件均未生成。冻结任务书原命令在隔离副本重跑 exit 0 且 ASSERT PASS，缺陷在抄写非任务书。
- R2 处置（`R2-FAILED-ATTEMPT-DISPOSITION.md`，5,874 字节，sha256 `fc4fa29363cddc1ea35877e279ac3c47e64a375de99a7da05fd8a39687b3062c`）：无 D/F、无 gate/review/merge/push。300,957,200u=82,379,600+218,577,600 是 R1+R2 已记；1,000,000,000−300,957,200=**699,042,800u** 仅作为 R3 的剩余包络，不把余额视作必须花完。

## 4. R3 本轮要做什么

仅在这个干净隔离副本中新增 `docs/engineering/evidence/PF-C6B4-TOOL-CLOSEOUT-01/CLOSEOUT.md` 与 `docs/engineering/tasks/交付-PF-C6B4-TOOL-CLOSEOUT-01.md`。前者短记录以上有限归档事实、已拒绝项、两次失败和边界；后者是十节交付回执。不要复制脚本全文、长日志或旧轮大量证据表；不要创建旧路径的 checks/回执。运行已冻结的只读 verifier 一次，再按任务书写回执并自检。是否满足判据、能否采纳，由 lead 独立终审决定，builder 不自行宣告已通过正式验收。
