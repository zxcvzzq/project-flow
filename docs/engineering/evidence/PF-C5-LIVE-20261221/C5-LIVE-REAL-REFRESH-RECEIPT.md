# C5 一次真实刷新的隔离实测回执

- 结论：`TECHNICAL_PASS_ISOLATED_REAL_REFRESH_ONLY`。在合成 PF 项目、隔离 DSH 宿主和本地硬停预算代理下，deepseek-v4-flash 的真实持久会话生成了原生 `panel:true` 面板；唯一一次真实用户点击刷新后，模型用原显式根再读一次，提交新快照的整面替换面板，没有追加、没有重试。
- 范围：只证明 C5 的这次隔离真实模型/用户刷新链路。没有改产品源码、正式任务包或真实配置，没有正式合入、发布，也没有把本轮称为正式 C5 全项验收。
- 实测根：`/private/tmp/pf-c5-live.fuYXhG`（下称 R）。主仓 `/Applications/My_everything/dsh/project-flow` 的 HEAD 与 origin/main 仍为 `8f407ca126759aa7aa967fe6e1c89d163f10081e`；仅保留用户原有的未跟踪备份 `.models.json.pf-route-backup-1797871168610-6678c6c3`，未动它；HANDOFF 摘要仍为 `d07520f6f730d51cf440a5bcb8677c6bd6436d82e1922b00e5af2f3ce97f9bfd`。
- 授权：负责人「做 C5，用 deepseek-v4-flash，最多 1 次真实刷新，预算 2元，c6/b4待会儿做」。本轮实际为一次真实用户刷新（初始生成另计在总预算内）；没有运行 C6/B4，没有重试校准，没有新增其他真实调用授权。

## 1. 真实初始面板

- 唯一真实会话为 `session-83a94655-9b7b-4c0f-a5a3-696d75c81a61`。初始提示词 `work/prompt-initial.md` 仅允许一次带显式合成根的 `flow_project_status` 和一次原生 `render_ui`，并要求最终回复只含一个自包含 `dsh-ui` 围栏。
- 初始真实发送时间 `2026-12-21T16:55:53.174Z`。会话记录显示 turn 1/step 1 真实调用 `mcp__project-flow__flow_project_status`，参数只有 `{"root":["/private/tmp/pf-c5-live.fuYXhG/synthetic-root"]}`；step 2 调用 `render_ui`，工具结果为 `rendered`；step 3 输出带 `panel:true` 的最终围栏，turn 正常 `completed`。
- 当时面板确实显示 `project-status.v1`、旧快照 `063986361bdc7fb1`、工作树旧 HEAD `b1200dce…`、阶段 C5-LIVE、授权根数和未知/partial 原因及费用/外发/忙丢警告。它不是写在页面里的静态假状态。

## 2. 点击前改变的是合成夹具

- 仅在 `R/synthetic-root/synth-c5-live` 新增合成任务文件 `docs/engineering/tasks/T-C5-LIVE-B.task.json` 并提交；新 HEAD 为 `a68d20a0a576f5c67f638bcd5a4e6fbbf5a889b1`，工作树干净。
- 真实 CLI `project-status` 落盘 `raw/after-B-status.json`：ok=true，schema `project-status.v1`，asOf `2026-12-21T16:59:29.794Z`，snapshotId `d356cf6b010f0494`，nextCursor=null，scan.truncated=false。新结果含两个阶段：C5-LIVE 与 C5-LIVE-B；B 的 accepted=0 是 `partial`，保留原原因 `no verdict token found for: T-C5-LIVE-B; counted 0 there without claiming unadjudicated`，不是伪造为完整零。

## 3. 唯一一次真实刷新

- 点击前把原会话 zstd 原字节及解码 JSONL 留作快照：`raw/session-snapshots/after-refresh-83a.jsonl` 之前的 `raw/session-snapshots/before-refresh-83a.jsonl` 为 29 行，sha256 `510b154b6f1326fdc5ded8f99b991a528d7643e190e93fc2cc68221e132467e9`。刷新前预算账见 `raw/budget-before-refresh-summary.json`。
- 一次真实可见按钮点击：开始 `2026-12-21T17:02:53.252Z`，返回 `17:02:53.302Z`。原始进度 `raw/live-refresh/progress.jsonl` 记录点击前唯一可见按钮与点击恰一次。
- 宿主随后真实写入一条 `user/message` seq 32，时间 `2026-12-21T17:02:53.496Z`，以 `[genui-action] refresh-pf-status` 开头，携带按钮动作和 `{"type":"button","label":"刷新 PF 状态"}`。这不是模型自行预读，也不是 lead 直接调用工具。
- 原会话新增一个 turn 2，正常结束于 `2026-12-21T17:02:57.661Z`；刷新新增的工具调用恰一次：seq 34，`mcp__project-flow__flow_project_status`，参数仍只有原显式根数组，无 cursor、无其他根、无其他工具、无重试。刷新轮没有再调用 `render_ui`；模型在最终 assistant 文本提交原生 `dsh-ui` 围栏，宿主直接整面替换面板。
- 真实工具结果 seq 35 / `raw/live-refresh/refresh-tool-result.json`：ok=true，asOf `2026-12-21T17:02:54.781Z`，snapshotId `d356cf6b010f0494`，HEAD `a68d20a0…`。与点击前 CLI 基线递归对比，仅 `/asOf` 和 `/projects/0/worktrees/0/observedAt` 两个观测时间改变，其余项目、阶段、文档、证据、诊断相同。
- 最终模型围栏提取在 `raw/live-refresh/refresh-final-spec.json`：正文 `已刷新（整面替换）`；`panel:true`；无 `append`；标题仍为「PF C5 首次状态面板」；仍只有一个「刷新 PF 状态」按钮/动作；保留费用、外发、忙丢风险警告；表格三行含 C5-LIVE、C5-LIVE-B 和 unassigned，B 保留真实 partial 原因。
- UI 在点击后约 4 秒首次观测到新整面结果 `raw/live-refresh/final-observed.png` / `.txt`（17:02:57.997Z）；图中蓝色宿主消息为 `[genui-action] refresh-pf-status…`，显示「已完成，用时4秒」「已刷新（整面替换）」和 DeepSeek V4 Flash Off / 2轮5步。

## 4. 新上下文重开，无模型请求

- `work/reopen-after-refresh.mjs` 新开本地浏览器上下文，只打开隔离宿主已有持久会话，不点击刷新、不发模型。退出 0、外部阻断 0。新面板仍可见新 snapshotId/text、新 asOf、新 HEAD 以及 C5-LIVE-B partial 原因。旧 snapshot `063986361bdc7fb1` 和旧 asOf `2026-12-21T16:55:54.719Z` 不再出现在最终 DOM 中。
- 重开前后会话 zstd 字节摘要相同（`f84399a9…28aa`），解码都是 42 行；预算 summary/ledger 与重开后副本的摘要也相同，证重开是本地持久化读取，没有追加模型调用。最终截图 `raw/reopen-after-refresh/02-expanded-after-refresh.png`，DOM 文本在同目录，结构化观测 `raw/reopen-after-refresh/summary.json`。
- 注意：旧 HEAD 串 `b1200dce` 仍合法出现在文档 A 的 `docCommit` 元数据中，因为 A 本来就是旧提交留下的任务文件；它不再是新响应的工作树 HEAD。把该串全局不得出现当作旧面板残留是错的，实际已核工作树 HEAD 和新 snapshot 都更新。

## 5. 预算上限与用量估计

- 代理是 `127.0.0.1:61396 → https://api.deepseek.com` 的本地硬停预算代理；模型请求显式 `deepseek-v4-flash`。凭据仅由代理进程环境读取，未打印、未写进证据或报告。代理会为每个请求预留最坏信用并结算/拒绝，已关闭并不再监听。
- 预算 `200000000u`（1u=10^-8元，即 2.00 元本地信用上限）。初始生成后本地保守估算累计 `30860800u = 0.308608元`。唯一刷新新增两笔模型请求：req-0008（预留到最终结算 `10371200u = 0.103712元`）和 req-0010（`13308800u = 0.133088元`）；两笔最终均 HTTP 200、已回传 usage、已结算、`stopSeen:true`、`overrun:false`。
- 最终本地保守累计估计 **`54540800u = 0.545408元`**；刷新增量 **`23680000u = 0.2368元`**；剩余本地信用 **`145459200u = 1.454592元`**。总计5次模型请求 admitted/finalized；0 outstanding/held；1条拒绝是 lead 本地 GET /health 的 405，不是模型请求、不费预算。原始见 `raw/budget-before-refresh-summary.json`、`raw/budget-after-refresh-summary.json` 和对应 ledger。
- 这是按冻结价目乘安全系数的**本地上界估算/硬停信用账**，不是 provider 官方账单、实付金额、最终尾费、真实 served model 或对真实账户余额的独立证明。报告不将安全估算称为官方计费。

## 6. 诚实披露的 lead 探针瑕疵与停止状态

- 点击前首次探针只做预检就退出 2、`clicked:false`：选择器统计到隐藏/不可见的重复刷新按钮，期望唯一可见按钮失败。原件移存 `raw/live-refresh-precheck-noclick/` 与 `logs/refresh-live-precheck-noclick.*`，预算无新增模型请求。改为只匹配 `button:visible` 后才进行唯一一次点击。
- 真正点击成功后，lead 的监控脚本把旧 HEAD 串全局缺失作为成功条件，因文档 A 的合法 `docCommit` 保留旧串而一直只读轮询；lead 在新面板已完成并取证后停止了监控。于是 `raw/live-refresh/refresh-result.json` 的 `outcome:not_started / Target page closed` 是 lead 停止脚本产生的未收尾状态，不能当模型失败；`logs/refresh-live.exit` 的值 2 是先前预检残留，也不是刷新模型退出码，故本报告不称该探针退出 0。成功结论来自一次真实点击日志、原始终止正常的新 turn、真实工具结果、最终 UI/重开状态以及独立重算的 `raw/live-refresh/evaluation.json`（`technicalChecksPass:true`）。
- 两次隔离后台 job 已 kill，复核端口 61611（DSH 宿主）与 61396（代理）均不再监听、原宿主 PID 不存在；未残留 lead 浏览器探针。主仓 HEAD、origin/main、HANDOFF 和源码未变。

## 7. 还有什么未完成

- **C6 / B4：未开始。** 两者是独立的真实调用/遥测评测，本轮 2 元预算只用于 C5，不能拿这次 C5 流量代替其证据；等负责人另行给模型、次数、总预算和对应隔离边界。
- **真实校准：永久 HELD，不算待办。** 先前唯一一次真实校准已消耗 1/1 并因 HTTP 4xx 记 UNKNOWN_HELD；不重置、不重试、不改账、不借 C5 复原。
- **更大真实调用、自动规模化及其他受前件限制项：未授权、未继续。** 其余原计划如 E3/E4 等仍按原前件/负责人决定；本轮没有发现或承诺绕过它们。需要扩大范围的只有这些单项另行授权，不需要重做已经正式交付的软件或这次 C5 刷新。

## 8. 证据索引

- 最终真 CLI 基线：`raw/after-B-status.json`；刷新模型工具结果：`raw/live-refresh/refresh-tool-result.json`；结构化评估：`raw/live-refresh/evaluation.json`；会话只增记录分析：`raw/live-refresh/session-analysis.json`。
- 点击前/后原会话：点击前原会话 zstd 的原始副本 `raw/session-snapshots/before-refresh-session-83a94655-9b7b-4c0f-a5a3-696d75c81a61.zstd`与解码 before/after JSONL、after zstd；重开副本 `after-reopen-83a.zstd`。
- 预算：`raw/budget-before-refresh-summary.json`、`raw/budget-after-refresh-summary.json`、对应 ledger；最终账本与代理落盘副本逐字节相同。
- 界面：live `raw/live-refresh/final-observed.png/.txt`；fresh reopen `raw/reopen-after-refresh/02-expanded-after-refresh.png/.txt` 及 `summary.json`；按钮/状态和点击进度 `raw/live-refresh/progress.jsonl`。
- 清单：`C5-LIVE-EVIDENCE-MANIFEST.json`（逐件大小与 SHA-256；不把自指哈希放进被哈希原件）和 `C5-LIVE-RECEIPT.sha256`。原始与报告分离；本回执为 lead 在取证完成后编写，不是模型生成或正式 gate 记录。
