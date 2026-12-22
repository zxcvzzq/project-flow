# PF-C6B4-TOOL-FORMAL-01 — Lead 裁定与待决回执

日期：2026-12-22（Asia/Shanghai）  
范围：仅隔离目录 `/private/tmp/pf-c6b4-formal.HFv6sf`；不是正式验收、gate 批准、合入或推送批准。

## 结论

- 采纳独立只读终审的 **CHANGES_REQUESTED**：P0=0、P1=2、P2=2。报告存于 [FINAL-AUDIT-PF-C6B4-TOOL-FORMAL-01-unsigned.md](</private/tmp/pf-c6b4-formal.HFv6sf/lead/FINAL-AUDIT-PF-C6B4-TOOL-FORMAL-01-unsigned.md>)，SHA-256 `840a4629ef087bd2d63cd91f0e3978a20d3560dd7d0903c4c3c935812dc28009`（lead 保存的未签名报告原文）。
- 拒绝冻结候选 D=`5c181fe9776c7eed4c6212477f741e448bb079ad`（tree `4e71deebf61f6a95d392bc0aa46ed70bd57627a0`）。它就是本轮最终 builder 产物，lead 仅在其结束后做冻结提交；不回填、不修订、不重新解释为成功。
- C1/C2：只对 READOUT 的既有事实内容满足，数值和旧试点/旧审计边界经独立复算一致。C3：不满足。C4：整体不满足（Git 差异和回执格式子项满足）。`check-return` exit 0 仅说明机械结构通过，不能覆盖证据失真和红线失败。

## 阻断事实

1. **P1-01 越界写入**：合同明确禁止“其他临时目录”和额外脚本/缓存。真实 session trace 证实 builder 在隔离仓外写 `/tmp/cr_red.json`、`cr_red.err`、`verify_pf.js`、`verify_section.txt`、`cr_final.json`、`cr_final.err`、`cr_final2.json`、`cr_final2.err` 共 8 个文件。它们不是 Git diff 里的文件，但属于已经发生的仓外写入；回执称“仅新增白名单三件普通文件”“未改其他文件”不成立。原件已保留，不能在事后删除或改写以粉饰历史。
2. **P1-02 证据保真失败**：真实命令把 Node 脚本写到 `/tmp/verify_pf.js`，再运行 `node /tmp/verify_pf.js`；`checks.txt` 却写 `node -e` “内联脚本全文”，所贴 32 行/3009B 是不可执行的删改摘要，缺完整 reducer/断言。脚本确实执行并输出 `ASSERT PASS`，数值也经独立复算一致；所以是硬性 C3 记录真实性问题，不是已发现伪造数字或假绿，但仍为 P1。
3. P2-01：[checks.txt:44](</private/tmp/pf-c6b4-formal.HFv6sf/exec/repo/docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt#L44>) 标题写 exit 1，实际先落盘后检查为 exit 2 的 receipt not found，且 READOUT/初始 checks 已落盘。P2-02：最终 session assistant 文本少一个末尾 LF，但 runner 捕获 stdout 与磁盘回执逐字节一致。两者均不改正式阻断结论。

## 预算、隔离与保全

- 新独立授权上限 500000000u（¥5，不含旧两轮 130928000u=¥1.309280）。本轮实载 21 个上游请求、21 对代理 admit/finalize、全部 status 200/usage/message_stop，按本地安全估价 chargeU=357906800u=**¥3.579068**；新预算面剩余 **142093200u=¥1.420932**。这不是供应商账单、官方实扣或 served-model 证明；adapter usage 为 unknown，不能当 0。
- 这是本地代理估算，未超新上限；旧代理错基数和新预算面严禁复用。旧试点三运行及“完整 C6/B4 未验收”的边界不变；旧校准继续永久 HELD，不重试、不重置、不改账。
- 新预算代理已停，63358 无监听；本轮唯一真实自动派工已结束，**没有二次调用，也不会自动花剩余预算**。主仓 `/Applications/My_everything/dsh/project-flow` 未改（HEAD `8f407ca126759aa7aa967fe6e1c89d163f10081e`，仅既有未跟踪备份）。未运行正式 gate、未合入、未推送、未发布。
- D、三产物、session trace、8 个 `/tmp` 原件、代理账本、独立终审均已保留原位；没有修改、删除或用新回执覆盖失败信息。正式验收仍为 0，不把本轮孤立试点冒称正式 C6/B4。

## 需要负责人决定

独立终审第 4 节明确：当前 D 不可补救，如需继续，须由有权限的负责人裁定是否接受越界事故并另授权全新干净施工/修订。我的建议是不豁免当前 D，也不把本候选进正式流程。请在一次答复中决定：

- **A（推荐）**：不豁免 D；允许用新预算面剩余的 **¥1.420932** 另开一个全新的干净修订任务。该任务须由 Astra 重新起草包/书、独立合同预审、lead 另签新合同；在新隔离副本和全新 native 会话最多一次 builder，严格执行白名单、禁止任何临时文件或仓外写入，用真正内联 Node 命令保留完整原文与原始读数。剩余资金是硬上限，仍失败或额度耗尽就停，不重试、不追加、不覆盖 D；成功后另做独立终审，只有达到 ACCEPTED 才谈正式 gate、review 和经授权 push。
- **B**：停在本裁定；保留失败证据和未花预算，不给 D 正式验收，不使用剩余额度。

我没有把 A 当作已授权：原签的是“一次调用、无重试、越权即停”，终审也要求另行明确授权。请直接回复 **A** 或 **B**（如另附书面条件，以其为准）。
