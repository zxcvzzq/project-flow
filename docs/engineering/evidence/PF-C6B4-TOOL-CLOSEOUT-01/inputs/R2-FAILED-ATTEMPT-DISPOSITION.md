# PF-C6B4-TOOL-FORMAL-01-R2 · lead 失败处置（唯一一次授权运行已结束）

2026-12-22。结论：**本次 R2 唯一一次真实 builder 运行失败，无交付物；不进入正式 gate/review/merge/push。** R2 签注规定一次运行、失败即停、不得重试或 fallback。已按该边界停止，没有新模型调用，也没有改动冻结包/书、旧证据、账本或主仓。

## 冻结、授权与派工

- R2 根目录 `/private/tmp/pf-c6b4-formal.HFv6sf/rework-r2`。S3=`e6313b0a53d3f733c2a9a5d104f4a76ae6cfdee8`，tree=`fcaf49dd681f0b94b62b6241b54c40df2a5ed3ff`，唯一父=S2 `43c43a70141ad78592c466448338d82ccdfc34cd`。独立合同审 delta `ACCEPTED_FOR_S_FREEZE`，lead 签注 `e47b219532ca2befd9e319441d3571bbdc9821d4521d1581c5a1e299c89aa2db`。
- `PRE-DISPATCH-STATE.json` 与独立 `PRE_DISPATCH_OK` 复核确认：S3 含任务包/书及 14 件冻结输入；执行克隆 `exec/repo` clean；旧 D、R1 与 R2 三个目标输出均不存在；省略 `--profile` 的 dry-run 由 role=builder 自动选中唯一 DSFlash alias `dsh-deepseek-v4-flash-formal-r2-tools` → `deepseek-v4-flash`；transport note 按 S3 渲染无占位符。
- 真实运行只发起一次，label `formal-r2-01`，runId=`248b830d-09ca-460d-8c70-094c83310df2`；全新 native session=`8564a4b1-deca-4f12-81c0-eb77d331c146`。wrapper 起止应为 03:50:41.777Z—03:51:08.091Z（约 26.31 秒）；PF `run` 记录 exit=1、`ok:false`、`delivered:false`、`exhausted:true`，唯一 attempt exitCode=1、failure=`other`。没有重试或候选切换。
- 代理硬闸 `budgetU=917620400u`、最大 32 请求，由 R1 已耗 82379600u 与 R2 独立闸 917620400u 合计仍受负责人批准的 R1/R2 1,000,000,000u=¥10 包络约束。本轮实际 12 个上游请求均 HTTP 200 并结算，admitted=12、finalized=12、rejected=0、held=0、overrun=false；input=53276、output=7804、cache_read=461952、cache_creation=0；按代理本地安全系数公式得 **218577600u=¥2.185776**（本地保守估算，不是官方账单、不是实付、不证明 served-model）。R2 闸余 699042800u=¥6.990428；R1+R2 本地估算共 300957200u=¥3.009572（不含更早试点/首轮归档，也不把余额视为已授权再花）。
- 运行后已终止预算代理，确认原 127.0.0.1:58635 无监听、无残留运行进程；原始 ledger/summary 保留原字节，不改账。

## 实际停止点与根因

- 原生 trace 共 19 次已完成的工具调用（8 次只读 bash、11 次 read），**没有已完成或已执行的 write/edit 工具调用**，8 条 bash 命令无重定向或文件写入；`exec/repo` 运行后仍在 S3 且 `git status --porcelain=v1 -uall` 为空。两个唯一允许的新文件均不存在：`docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R2/checks.txt`、`docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R2.md`。没有 builder 交付回执，也没有 D/F 可冻结。
- builder 实际提交的第 18 次调用（05a）长 4257 字符；从冻结任务书原样抽取的 05a 长 4272 字符。逐字符 diff 的唯一行不同是 builder 把末尾断言中 `pair.sameTask,pair.sameImmediateBaseSha,pair.sameTaskPackageSha,pair.sameTargetDocumentDiffBytes` 写成了 `pair.sameTask,sameImmediateBaseSha,sameTaskPackageSha,sameTargetDocumentDiffBytes`，漏了三个 `pair.`（15 字符）。这导致 `ReferenceError: sameImmediateBaseSha is not defined` 和 exit 1，发生在已输出部分 token/费用/百分比之后。
- **任务书本身没有这个错误。** lead 在冻结执行副本内以原字节 05a 命令重跑：exit=0、stderr 为空（0B）、stdout 1243B 且末尾 `ASSERT PASS`。独立合同审阅在派工前也原样跑过 04/05a/05b，三块均 exit=0；因此 builder 声称 “error in the task book itself” 不成立。已保存原命令、builder 实抄命令、diff、两次输出与退出码。
- 05a 失败后，builder 的 seq=101 文本称将记录失败并写 checks.txt，但只出现文本；随后没有形成已完成的 write 工具调用或 tool/result，原生 **seq=103 `turn/end` 的 reason 为 `{"kind":"max-tokens"}`**（config maxTokens=4096），DSH 以 exit 1 结束；wrapper stdout 238B 是进度文本（sha `6cdfbad4…`），stderr 0B，不是回执。也就是说，转录错误触发 05a 失败，随后模型在尝试继续并被 per-turn 输出 token 上限截断，未写出任何允许文件。

## 处置

1. 按 R2 的一次性授权记录本次失败并停止：**不重试、不重置/修改账本、不修改模型/上限/任务包，不再派工**。剩余 699042800u 不自动花，不将现有一次性签注解释为允许第二次 builder。
2. 不产生 builder 交付回执，不伪造 C1–C4 结论，不运行 check-return/gate/review，不 merge、不 push。这里是对“未交付的运行失败”的处置，不是对交付物质量的审计裁决。
3. 原始 run 结果、预算、原始/解压 trace、gate 请求、prompt/note、stdout/stderr、S3 与冻结包全部原地保留，并登记 `R2-FAILURE-EVIDENCE-MANIFEST.json`。
4. 未验证：模型能否最终写出合规回执/checks、C1–C4 能否满足、独立终审与正式验收均未发生；本次未交付不能冒充拒收某份正式回执。

## 需要负责人决定

如果继续，需要负责人明确授权：是否允许在本 R1/R2 包络尚余的 699042800u=¥6.990428 内另开 **R3 全新干净修订**（由 Astra 重新起草任务包/书，经独立合同审阅、lead 另签和全新隔离执行副本后，最多一次新 builder；失败/越界仍立即停，不自动重试）。若不授权，则本轮在此停止，不追加调用、不申请新预算。主仓 `/Applications/My_everything/dsh/project-flow` 未改，仍 main `8f407ca126759aa7aa967fe6e1c89d163f10081e`，仅有既有未跟踪备份文件；旧校准保持永久 HELD。
