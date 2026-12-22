# C5 全量检查复核、未验证与单包三选一裁决

## 外部全量/检查日志只读读回（`auditor09-logs.txt`）

本席未重跑 `npm run check`（任务非目标；lead 未另跑全量）；以下均为外部 /private/tmp 文件只读 ls/stat/wc/sha256/tail 的结果，不写成审核席/lead 复跑。

| 文件 | bytes | SHA-256 | 读回 |
|---|---:|---|---|
| /private/tmp/ops-d2-check2.txt | 292,385 | `dea37f7583f6d6339079cba009f4dc6b6443dfc71cc30d7eee13b67e473f144f` | 2355 tests / pass 2355 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 289982.693542 |
| /private/tmp/ops-d2-check3.txt | 292,450 | `03e66fe601d8735f7fa69c60fb1fc746dd4b1402442e209b41aaa1e1d5b30618` | 2355 / pass 2355 / fail 0 / cancelled 0 / skipped 0 / todo 0 / duration_ms 285665.312084 |
| /private/tmp/ops-d2-check.txt | 164,518 | `a5eb8efb713bdce7dbb6298e1b680821cf18a1de471218a1706683b6d04c965b` | 未完成：summary tests 1221 / pass 1152 / fail 0 / cancelled 69 / duration 119084.781084，随后列 pending failed 文件；**不能当全量通过** |
| ops-d2-check2.exit / check3.exit | 2 each | 均 `9a271f2a916b0b6ee6cecb2426f0b3206ef074578be55d9bc94f6f3fe3ab86aa` | 内容均为 `0\n` |
| ops-d2-typecheck2.txt | 48 | `a49c5e2592f30dbe130a4a477f1c1ebc4be43978f9c02d548bf255b715a5c024` | `tsc --noEmit` 头部，无错误输出 |
| ops-d2-docscheck2.txt | 121 | `bde2c7b4683dcac51a49250bbb221463c343833faa8a44b2e68a24fd88516880` | `文档校验通过（启动包 v4.6，工具 0.1.0）。` |
| ops-d2-validate.txt | 262 | `f4f3a166fa00a6f78c22cce3d46b579596de038ba9b96590a7f77eb7f31fda7a` | 与 `auditor09-d2-task-validate.json` 同构：ok:true、errors:[]、warnings:[]（该日志 base=S8） |

- 所有失败/中断/通过均原样保留：check.txt 是未完成（1221/1152/69 cancelled），不是通过；check2/check3 是完整通过输出。
- 绑定检查：这些日志正文没有 commit OID、cwd 或完整命令头；grep `EXIT|FULL_EXIT` 命中 0 行，显式 exit 只在同目录另存的 2 B `.exit`（内容 `0\n`），该 exit 文件本身也不含命令/commit 绑定。日志头部只有 npm 脚本 banner（`> project-flow@0.1.0 check`、`> npm run typecheck && npm test`）。
- 时间旁证（不当作绑定）：S8 commit `2026-12-23T04:55:18+08:00`；D commit `2026-12-23T05:12:06+08:00`。日志 mtime：validate 05:04:17；check 05:06:20；check2/check2.exit 05:11:14；typecheck2/docscheck2 05:12:04；check3/check3.exit 05:16:59。即 check2 早于 D commit 52 s；typecheck2/docscheck2 早于 D commit 2 s；check3 晚于 D commit 约 5 分钟。
- D2 回执第 112 行自报 `npm run check` exit 0 与 duration_ms 289982.693542，对应 check2（05:11:14）；check3 是另一份通过输出但 duration 不一致（285665.312084），未被回执引用。check2 与 D 提交时点先后是时间旁证，不足以声明与最终提交字节一一绑定。
- 本席实跑了：D2 check-return、D2 task validate、8×run-evidence verify、diff/scope/链/哈希/grader 复算（各自 exit 见对应证据）；未重跑 typecheck/docs:check/全量。

## 未验证（本审计自身）

1. 全量 `npm run check` 与本审计实际复算之间没有直接绑定；只读读回 ops 外部日志（check2/check3 均 2355/2355、exit 文件 `0\n`），无法证明日志与 D 的 commit/cwd 的字节绑定。需要 lead 判断该证据强度是否可接受或由 ops 重跑并记录 commit/cwd/exit（重跑须独占，OP-008）。
2. `ops-d2-check.txt` 是未完成输出（cancelled 69），不作为通过；其最终 exit 未取得。
3. D2 的首调用前 clean clone、实际 stdin 字节与冻结 prompt 的一致性等，本席仅读回 lock/manifest/证据声明；prompt/runtime 文件哈希与 lock 复算一致，未重新重放调用或重编译 role-view。
4. repeatReads/总 read/distinct paths、人工时间、served-model 均为 unknown（原始数据无来源）；本地费用是估计，不是官方账单，无 provider 回执/外部宿主证明。
5. 未重跑真实模型/网络；未运行 flow gate/auto/run/relay；本席不认证真实账单、served model、provider 或外部宿主行为。

## 单包三选一裁决

**ACCEPTED —— PF-TOKEN-02-EVAL-01（B4 D2 真实工具多题对照）单包交付审计通过。**

理由：被审 S8→D 单提交链、tree、task/book 字节与 canonical、setup lock/frozen/activation 绑定均可独立复算且一致；68 路径全在 allowed、无 forbidden、无未声明越界；被审 D2 check-return 实跑 exit 0/errors 0/warnings 0；被审 C1–C6 逐条核对均为 met（C6 全量日志强度限制记入未验证）；ledger 413 事件/217,976,136u、214 attempts=206+8、8/8 budget_truncated、grader 4/8、8/8 run-evidence verified、无越界均已复算。Findings 无 P0/P1/P2 验收缺陷。

必须同时成立的事实边界（不得在报告中省略）：
- 8/8 臂均 `budget_truncated`（单臂预算帽截断），是受限的 8 臂描述性结果，**不是**无帽完成的完整多题对照；结果不得外推或宣称统计显著/普遍省钱。
- 仅 T3-F 产出回执且 check-return `exit 0 / errors 0 / warnings 1`（CR-12 warning）；7/8 臂缺回执。
- 无全局停止、无重试/补跑是预登记停止规则的结果，不等于任务成功；grader 4/8 也不等于 B4 通过。
- 重复读/人工时间/served-model 为 unknown；本地估计非官方账单。

## 给 lead 的审计建议（不代行裁定）

- 建议接受本单包交付作为「有帽截断的 8 臂描述性对照」的审计证据，不据此把 B4 记为无帽完成或真实多题对照完成。
- B4 是否收口、是否采纳本轮受限结果，由 lead/负责人依据预登记与上述限制裁定；本审计未认证任何真实账单/provider/外部宿主或 B4 收口。