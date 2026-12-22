# PF-C6B4-TOOL-FORMAL-01-R1 · lead 失败处置（一次授权运行已耗尽）

2026-12-22。结论：**本次 R1 修订运行失败并耗尽本次授权；无交付物，不进入正式 gate/review/merge/push。** 依据负责人 m30081 选 A 的边界（独立剩余额度 142093200u、全新干净修订、最多一次新 native builder、越界或失败即停），没有重试、没有追加调用。

## 冻结与派工事实

- S2=`43c43a70141ad78592c466448338d82ccdfc34cd`，tree=`0f7df78cffe7c00c77de2a83118741fb34d945fa`，唯一父=main `8f407ca126759aa7aa967fe6e1c89d163f10081e`。执行副本 `exec/repo` 开始时为 clean，HEAD=S2；node_modules 仅为外部只读依赖软链且由 `.git/info/exclude` 排除。
- 独立合同审阅 delta `ACCEPTED_FOR_S_FREEZE`，lead 签注 `52a296cac85b9a18e713f9af9e19245be501365a93c6f8fa1f882d30509f1e73`。冻结前状态 `PRE-DISPATCH-STATE.json` 5000B `38d29e4d18dc2e708022192a8665ba1258f3ea500d1ca73d1035e42a992a2b49`；其 dry-run（不调用模型）已证实省略 profile 后 role=builder 自动解析唯一 alias `dsh-deepseek-v4-flash-formal-r1-tools` → `deepseek-v4-flash`，exit0、delivered:false。
- 唯一真实运行由隔离 PF `run` 发起，未传 `--profile`，runId=`7bc097d1-0442-4985-aa02-55f2e4721551`；worker 启动 2026-12-22T01:59:32.041Z，结束 01:59:45.102Z（约 13.06 秒）。全新 native session=`ef1c1167-7f0a-4b66-900d-22a543e85ed2`，实际 cwd 为 `exec/repo`，git HEAD=S2；未改任务包/书/READOUT/旧证据/主仓或真实配置。
- 任务为有限归档 readout 的干净证据修订；允许的新产物只有 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01-R1/checks.txt` 与 `docs/engineering/tasks/交付-PF-C6B4-TOOL-FORMAL-01-R1.md`，并须保持旧 `docs/engineering/evidence/PF-C6B4-TOOL-FORMAL-01/checks.txt` 不存在。

## 停止点和原始结果

- PF 结果：exit=1，`ok:false`、`delivered:false`、`exhausted:true`，attempt 1 exitCode=1、failure=`other`、durationMs=13142。PF 的 usage 为未知（adapter-event-stream-not-supported）；由隔离预算代理独立记录上游 usage。
- wrapper meta：exitStatus=1，未超时、stdout/stderr 均未截断；wrapper stdout 49B `我先读取任务包和必需的输入文件。`（进度句，不是回执）；stderr 87B 原文 `dsh: RATE_LIMIT: The local budget guard refuses this request before any upstream call.`。
- 原生会话语义：turn 1 共 8 个 step，11 次工具调用。逐条核对调用参数，只包含 `git rev-parse/status`、目录/README/源码 `ls/head/grep`、只读 `check-return --help` 和 `read`；没有 Edit/Write、重定向、落盘脚本、临时文件、提交、gate、推送或网络工具调用。builder 在读完任务包、任务书、两份旧失败材料和源码上下文后，准备继续时因本地预算门拒绝而停止，未开始写任何允许文件。
- 运行结束后 `exec/repo` 在 S2 clean；两条允许新文件和新 R1 checks 均不存在，旧 checks 仍不存在；无 D/F 可冻结。`logs/formal-r1-01.session.jsonl` 由原始 `session.v4.jsonl.zstd` 解压，二者均保留，17 个 event type 已由 lead 只读检查。

## 预算为何触发本地硬停

- R1 独立额度 `budgetU=142093200u`。代理在每次转发前按“请求体字节数 × 200u × 2 + max_tokens × 800u × 2”做最坏预留，并在 forward 前检查 `committedU + outstandingReservedU + reservationU <= budgetU`。实际请求体逐轮增长到 146424B、max_tokens=4096，下一请求需预留 `146424×400 + 4096×1600 = 58569600 + 6553600 = 65123200u`。
- 截止停止时：admitted=7、finalized=7、rejected=1、heldWorstCase=0、outstanding=0、overrun=false、committedU=`82379600u`，remainingU=`59713600u`。第 8 次仅到达本地 gate，预算代理以 `budget_exhausted` 返回本地 429（worker/gate 日志记 seq 8 status 429）；**前 7 个发往上游的请求均 HTTP 200 并完成 usage 结算**，这次拒绝不是供应商配额或计费信号。可再预留的头寸 59,713,600u 小于第 8 次的最坏预留 65,123,200u（差 5,409,600u），所以预算硬闸按设计停止。
- 本次消耗 82,379,600u = 本地保守估算 **¥0.823796**；R1 授权余额剩 59,713,600u = **¥0.597136**。这些是代理依据 upstream usage 与安全系数的本地估算，不是官方账单、不是实付、不证明 served-model；未打印/写入凭据。

## 处置与未验证

1. 依据一次性授权，接受“该次已触发本地硬停且失败即停”，**不重试、不改预算/上限/模型、不重置/修改账本、不再派工**。剩余 59,713,600u 不自动花，不能拆成隐含第二次调用。
2. 不产生 builder 交付回执，不将进度句或任何草稿当交付；不编造 C1–C4 结论，不跑 check-return/gate/review，不 merge、不 push。原 R1 范围仍未有合格新证据。
3. 终止预算代理 job `bash-a79f0ceefabd4dc7` 为 killed/SIGTERM，确认 127.0.0.1:52501 无监听、进程 13255 已不存在。原始 SUMMARY/LEDGER、meta、gate-requests、stdout/stderr、prompt/note、session trace 和 repo 快照原地保留，只读不再改账。
4. 未验证：模型能否完成产物、C1–C4、工具边界成功执行、独立终审与正式验收均未发生，不能称通过或拒绝模型交付；仅有零产物和原始失败事实。负责人若希望再尝试，需另行明确新授权、预算与一次性上限；本处置不申请、不预支。
5. 本轮无正式变更；主仓 `/Applications/My_everything/dsh/project-flow` 仍为 main `8f407ca126759aa7aa967fe6e1c89d163f10081e`，仅有既有未跟踪路由备份文件；未做任何主仓写入。校准保持永久 HELD，未重试/改账。
