---
title: 交付-PF-ROUTING-02B3-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (external-executor, claude-ro / qwen4-max)
last_verified: 2026-12-04
verified_against: 37290c05eba776b1aa6f9827566febfdc65c879a
---

# 交付-PF-ROUTING-02B3-AUD · 受管 CLI 与 DSH 完成通知独立审计

## Review conclusion（一句话结果）

ACCEPTED —— A1–A7 全部经审计自写探针独立复验：受理先持久后返回/前台兼容/恢复不依赖原 CLI/dry-run 零写入（p1 53/53）、假执行器三结局+requireCommit+takeover 撤权→回收→冻结→替补与迟到产物隔离、12 冻结场景在比 builder 测试更严的口径（存储侧计数+notification 块+不变量 I1/I2/I4/I6/I8+真实 tieSwap 双入口+ackLoss）下 287/287 逐字段命中金本、M3 BLOCKED 属实（未点名接收端零投递零伪造、outbox pending、activePolls=0、wire peer 明示非真实 DSH）、同刻竞态先验交/SIGKILL 恢复不重拉/stop-drain 拒新受理/exactly-once（p1 A4 10/10）、B1/B2 五项残余接线层闭合属实且断电实证 BLOCKED 如实保留（p3 18/18）、定向 22/22、全量 843/843、docs:check 0、D1/D2 白名单零越界、冻结件与契约 blob 零触碰、builder D2 干净克隆 check-return 复现 errors=0/warnings=1、篡改红 exit 1→恢复绿 exit 0、四份真实台账前后 sha256 相同；无 P0/P1/P2，仅 2 项 P3（金本断言口径偏弱、builder 执行模型无台账记录），不阻断本批，建议 lead 接受；真实 DSH 通知闭环保持 BLOCKED 待 lead 点名接收端。

## Criterion coverage（逐条判据）

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| A1 | 审计树 37290c0（代码=D2 0773a38）；临时仓/FLOW_HOME/ledger，真实 detached 子进程 | 受理先持久后返回；前台兼容；恢复不依赖原 CLI；status=事件重放；dry-run 零写入 | 11/11 PASS：返回时四类事件已落账且无 process_exit、子进程存活；status 两进程逐字节同、versionSource=events；新进程 recover 独立终态；dry-run sha256 前后同；--managed+--dry-run exit 2 无堆栈 | `node raw/p1-cli.mjs <repo>` / 0（53/53） | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A1.md |
| A2 | 同上；金本 blob f8fa79d7…/3dcff396…（与 setup 树逐字同） | 三结局各归其位；12 场景逐字段匹配金本；旧 attempt 无写权、迟到产物隔离 | 三结局+requireCommit 两例+takeover 18/18 PASS（revoked→reaped→frozen→start2 行序、quarantined=1、movedAttribution=false、extensionQuotaLeft=1）；金本 287/287（含存储侧+notification 块+I6+tieSwap 双入口+ackLoss） | p1 / 0；`node raw/p2-golden.mjs <repo>` / 0（287/287）；`node --test tests/managed-job-cli.test.ts` / 0（22/22） | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A2.md |
| A3 | 派单未点名接收端；契约 §6 + 56 号计划红线 | 零投递零伪造、outbox pending、activePolls=0；wire peer 明示非真实 DSH；不得冒充 | 8/8 PASS：notify exit 1 blocked、传输日志全 blocked 无 acked 行、acks.jsonl 不存在、outboxPending=1；down→in_flight、up→acked 同 eventId、deliveries=2/terminal=1、接收端恰处理一次；静态无 setInterval/无网络、8787/8812 仅禁止常量；BLOCKED 属实保留 | p1 A3 段 / 0；grep（raw/static-boundary.txt） | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A3.md |
| A4 | 同 A1；--now 合成时钟 + 真实 SIGKILL | 同刻先验交；恢复不重拉；stop 先停受理后排空/冻结；副作用恰一次 | 10/10 PASS：superseded_by_exit+succeeded、deadlineDecisions=1；中途 recover decided=[]；SIGKILL 后 recovered:true、launches=1、attempt_started 恰 1 行；stop --drain accepting=false 组回收；停后受理 exit 1 intake_closed；resume 后受理 exit 0；重复 pass decided=[]/quarantined=[] | p1 A4 段 / 0；代码核对 managed-job.ts:1445-1470 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A4.md |
| A5 | setup fef423aa…、D1 71feb979…、D2 0773a38f…、AUD setup 37290c0 | 定向 22/22；全量 ≥843 且 0 失败；docs:check 0；D1/D2 ⊆ allowed；契约 blob 同；check-return 对 setup 0 errors | 22/22 / 0；843/843 / 0；docs:check / 0；D1=4 文件 D2=8 文件全 allowed、forbidden 0；三 blob 逐字同；干净克隆 check-return errors=0/warnings=1 复现；篡改红 exit 1→恢复绿 exit 0；setup 无实现红复现 exit 1 | 见 A5.md 各命令（raw/targeted.txt、npm-check-*、docs-check.txt、cr-*、red-repro.txt、diffs.txt） | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A5.md |
| A6 | D1 接线层；冻结文件零改动（diffs.txt） | 五项残余逐项属实；BLOCKED 项如实保留 | p3 18/18：P2-2 观察行 null/null 版本不动、唯一对外版本；P3-2 fsync 清扫递增+崩溃补建 outbox 恰 1+二次不重复（断电实证 BLOCKED 保留）；P3-3 txId 绑定+负向零写入；P2-1 真实 check-return 红绿（审计自身不合规回执被真实判 1/1 拒绝，恰证非桩）；P3-1 真实交换双入口复核 | `node raw/p3-residual.mjs <repo>` / 0（18/18）；p1 P2-1 段 / 0 | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A6.md |
| A7 | 审计会话全程；四份真实台账 | 产品/测试/冻结零改动；未访问 8787/8812/云端/真实供应商；无 push/正式 gate；未验证如实 | git status 仅审计证据+回执；台账 sha256 前后相同（diff 空）；全部命令本地、静态无 socket；未 push 未 gate；未验证 9 项如实列出 | git status / shasum -a 256（raw/ledger-before.txt、ledger-after.txt）；grep | docs/engineering/evidence/PF-ROUTING-02B3-AUD/A7.md |

## Findings（发现分级与建议）

无 P0/P1/P2。P3×2：

- **P3-1（断言口径/覆盖）** tests/managed-job-cli.test.ts:503-535：金本测试的 outboxDeliveries/acks/duplicateEventsIgnored 取自夹具输入计数（replayScenarioMerged 的 observed），且未比较 expected.json 的 notification 块（eventId/txId/atomicWithTerminal）。审计以存储侧读数（Σdeliveries、readAckLines）+notification 块+不变量独立补验，12/12 全命中——**行为无缺陷**，但测试断言弱于可得口径。建议：lead 在后续测试窗口把该三键改为存储侧读数并补 notification 块断言。
- **P3-2（证据链/流程）** docs/engineering/evidence/agent-runs.jsonl 无 PF-ROUTING-02B3 运行行（subagent 路径，符合 AGENTS.md 形态），但 builder 回执 owner 仅写「external-executor (builder)」未记执行模型/会话；「审计模型≠builder 模型」只能在派单指派层面成立（builder 包 primary=cc-qwen38-flash，审计槽=claude-ro/qwen4-max）。按 AGENTS.md，subagent 模型与会话信息应写入回执或批次评审记录——请主会话补记。非代码缺陷。

审计自身失误留痕（非被审对象缺陷，首跑输出已保留）：
1. p1 首跑绿回执缺「## 需要决定」→ 被真实 check-return 判 1/1 拒绝（raw/p1-cli-first-run.txt，2 FAIL）；补齐后 53/53。该失误反向证明 P2-1 真实路径生效。
2. p2 首跑 12 场景共用同一分区目录，存储侧断言跨 run 累计 20 FAIL（raw/p2-golden-first-run.txt）；改每场景独立目录后 287/287。已提炼为「本次发现」与 GEN 候选。

**建议裁决：ACCEPTED**（P3 不阻断本批；最终裁决属 lead）。

## 验证证据

命令与退出码（原始输出均在 docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/）：

- 审计探针：p1-cli 53/53 exit 0（p1-cli.txt）；p2-golden 287/287 exit 0（p2-golden.txt）；p3-residual 18/18 exit 0（p3-residual.txt）。探针源码同目录 .mjs，独立于 builder 测试编写。
- **先红后绿对（真实发生，同命令，/tmp 干净克隆 @0773a38）**：红=删除回执副本 `src/core/job-dsh-transport.ts` 声明行后 `node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02B3.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02B3.md --base fef423aa3aef5d19e21f6c4aabe8b841759cf24c --json` → **exit 1**、errors=1、CR-12 点名该未声明实际变更（cr-tampered-red.txt）；绿=恢复回执后同命令 → **exit 0**、errors=0/warnings=1（cr-restored-green.txt）。
- builder D2 干净克隆 check-return（未篡改）：exit 0、errors=0/warnings=1，唯一 warning 为回执自指 CR-12 结构性提示（cr-builder-d2.txt）——builder 声明被独立复现。
- builder「先红」更强复现：克隆 checkout setup fef423a（无实现）仅拷入 D1 测试 → exit 1、ERR_MODULE_NOT_FOUND: src/commands/managed-job.ts（red-repro.txt）。builder 首轮 19/22 中间态不可事后复现，如实记录。
- 定向：`node --test tests/managed-job-cli.test.ts` → exit 0，tests 22/pass 22/fail 0（targeted.txt）。
- 全量：`npm run check` → exit 0，typecheck 无错，tests 843/pass 843/fail 0（npm-check-full.txt、npm-check-summary.txt）。
- 文档：`npm run docs:check` → exit 0（docs-check.txt）。
- 边界：D1=4/D2=8 文件全 ⊆ allowed，forbidden 0；冻结模块/plans/review/ledger/models/.flow.json/gate.json/真实台账 diff 空；契约三 blob ls-tree 与 hash-object 逐字同（diffs.txt）。
- 静态：变更 src 无 setInterval/无网络导入，8787/8812 仅禁止常量（static-boundary.txt）。
- 台账零写入：四份台账 sha256 前后相同（ledger-before.txt/ledger-after.txt，diff 空）：agent-runs a155313b…、quota f0cb90c2…、项目 ab7696d9…、操作者 acc7e69c…。
- 经验检索：`lesson suggest --role=auditor --include-kit` / `--path=src/commands/managed-job.ts` / `--tag=幂等`（lesson-suggest.txt）。

### 审计自身封包 check-return（AUD setup base=37290c0）

```bash
node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02B3-AUD.task.json \
  --receipt docs/engineering/tasks/交付-PF-ROUTING-02B3-AUD.md --base 37290c05eba776b1aa6f9827566febfdc65c879a
```

首跑 exit 1（CR-12 点名未声明的 raw/cr-self.txt 自身——审计证据文件计入实际变更），补声明后定稿复跑 **exit 0、errors=0、warnings=1**（raw/cr-self.txt）；唯一 warning 为回执自指 CR-12 结构性提示（DOC-01 强制列出回执路径，check-return 将回执排除出实际变化集），与 builder 批次及 B2 审计先例同型：

```
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-ROUTING-02B3-AUD.md` (…:68)
errors=0 warnings=1
CR_SELF_EXIT=0
```

首跑红输出（exit 1，CR-12 点名 cr-self.txt 未声明）被定稿绿跑覆盖未单独留档，失败事实如实记录于此；如需原始输出可由 lead 要求重放（删除该声明行即可复现）。

## 变更文件

- `docs/engineering/tasks/交付-PF-ROUTING-02B3-AUD.md`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A1.md`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A2.md`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A3.md`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A4.md`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A5.md`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A6.md`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/A7.md`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/p1-cli.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/p1-cli.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/p1-cli-first-run.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/p2-golden.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/p2-golden.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/p2-golden-first-run.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/p3-residual.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/p3-residual.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/targeted.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/npm-check-full.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/npm-check-summary.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/docs-check.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/cr-builder-d2.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/cr-tampered-red.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/cr-restored-green.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/red-repro.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/diffs.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/static-boundary.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/ledger-before.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/ledger-after.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/lesson-suggest.txt`
- `docs/engineering/evidence/PF-ROUTING-02B3-AUD/raw/cr-self.txt`
- `docs/engineering/experience/GEN-PF-ROUTING-02B3-AUD.md`

## 未验证

- 真实 DSH 接收端订阅/唤醒/ACK 可达性（M3 BLOCKED 保留：派单未点名接收端；审计与 builder 同样只用明示的本地 wire peer 验协议，不代表 DSH；解除需 lead 点名后重放三单+断连重连）。
- 断电级 fsync 实证、共享盘/NFS 语义、真实多机并发（崩溃用故障注入+SIGKILL 模拟；P3-2 断电窗口未做硬件级验证）。
- quota/auth 信号经 CLI 真实执行器输出分类的端到端（逻辑沿金本 S6/S9 重放覆盖；CLI 层未单测，builder 披露属实，审计未补造该工单）。
- 两个受管驱动进程真实争用文件锁（B2 已证 CAS 恰一胜，本包接线复用同锁；审计未做双驱动争用实测）。
- 长时受管工单（>软时限+延期）真实挂钟演练（以 --now 合成时钟覆盖判定路径）。
- 正式宿主（DSH NEXT）内的受管入口开关：未接线（M3 BLOCKED 同源）。
- 正式 gate 未执行（auditor 不跑 gate；属主会话）。
- builder 首轮定向 19/22 的中间态无法事后复现（已复现更强的「setup 无实现→exit 1」红）。
- builder 实际执行模型无台账行可证（见 P3-2；指派层面 cc-qwen38-flash ≠ 审计 qwen4-max）。

## 自决记录

- 派单硬检查 9 要求「变更文件只列回执自身」，但判据 A1–A7 强制产出证据文件且 CR-12 把未跟踪证据计入实际变更：按已验收先例（交付-PF-ROUTING-02B2-AUD）将全部审计证据+GEN+回执列入变更文件，否则自检必 exit 1。/ 理由：判据证据要求与 CR-12 语义优先于模板措辞，先例已被 lead 接受。/ 影响：变更文件 31 行而非 1 行，全部在 allowed_paths 内；请 lead 封包时知悉该偏离。
- 审计探针两处自身错误就地修正并保留首跑输出（p1 绿回执缺「需要决定」被真实 check-return 拒绝；p2 存储计数跨场景累计），未改任何被审代码/测试。/ 只读边界。/ 修正后全绿，失误留痕于 Findings 与 raw/*-first-run.txt。
- 不 commit、不 push、不跑 gate：回执与证据由主会话捕获封包（红线）；check-return 红绿对在 /tmp 干净克隆内完成，审计树跟踪文件零触碰。
- 金本复核采用「审计自有断言+存储侧/notification 块加强口径」而非仅复跑 builder 测试。/ LESSON-GEN-003 独立复算与 L-001 两入口对判。/ 287/287 全命中，增强结论可信度。

## 需要人工复核

- M3 解除 BLOCKED：lead 点名 DSH 接收端 owner 与隔离接收入口，用 --receiver-cmd/FLOW_DSH_RECEIVER_CMD 重放成功/缺回执/需介入三单+断连重连取证（builder「需要决定」同源，审计确认该缺口真实存在且未被本批解决）。
- P2-2 选型「纯观察不推进 store CAS 版本」与 P3-3 rowEventId 语义需 lead 誊入契约正文（plans/** 禁区）；B1 桩路径/B2 冻结文件内死字段本体与旧 tieSwap 用例（tests/job-journal.test.ts:947）的清理需 lead 安排对应文件窗口。
- P3-1 处置：是否要求后续测试窗口把金本三键改为存储侧读数并补 notification 块断言。
- P3-2 处置：主会话把 builder subagent 的模型/会话信息补记入回执或批次评审记录（AGENTS.md 要求）。
- 受管 git worktree 残留策略（ledger stateDir 内 worktree 登记）请 lead 确认（builder 已披露；审计探针均在临时目录内自清理）。
- GEN-PF-ROUTING-02B3 与 GEN-PF-ROUTING-02B3-AUD 候选晋升：启动包维护者经 lesson promote 裁决（审计核两者脱敏合规：SRC 来源指针、无项目/仓库/路径/主机/真实数据泄漏）。
- 正式 gate 与最终裁决属 lead；本回执不含 gate 结论。

## 需要决定

- needs: lead
- blocking: false
- question: 两项 P3（金本断言口径偏弱、builder 执行模型无台账记录）接受为批次残余还是退回补齐？M3 接收端何时点名？
- options: (a) ACCEPTED，P3 记入批次验收残余，C-JOIN/后续派单前补记模型记录并安排断言加强；(b) CHANGES_REQUESTED，退回补强金本断言与模型记录后再审。
- recommendation: (a)——行为经审计在更严口径下独立补验无缺陷，P3 均为覆盖/证据链问题，退回成本高于收益；M3 解除取决于 lead 点名接收端，与本批质量无关。
- consequence: 选 (a) 则断言口径缺口与模型记录缺口保持披露状态至补齐；选 (b) 则本批延迟一个修复往返，C-JOIN 放行相应顺延。

## 经验系统交付检查

- 采纳 L-001（两入口同输入对判，方法沿用）：审计以「事件重放 vs 存储扫描」双入口+「审计探针 vs builder 测试」双实现对 12 场景对判，287/287 全等；并独立补验 notification 块与不变量。
- 排除 OP-004（--tag=幂等 命中：托管块按条目幂等合并）：属脚手架/安装器场景，与本次事件账/ACK 断言审计无关，不采纳。
- 新增 1 条（六字段见「本次发现」，通用摘要见 docs/engineering/experience/GEN-PF-ROUTING-02B3-AUD.md，已脱敏）；未改 docs/kit。
- 检索记录（raw/lesson-suggest.txt）：`lesson suggest --role=auditor --include-kit` → 无匹配（operator 台账 ok/7 条，kit 已配置/17 条）；`--path=src/commands/managed-job.ts` → 无匹配；`--tag=幂等` → OP-004（已排除）。项目台账：无匹配。三源检索完成，无候选注入（任务包 experience.candidates 为空，按 auditor 独立检索补记）。

## 本次发现

- 触发信号：多场景重放测试中，事件投影侧断言全绿而存储侧计数断言从第二个场景起单调递增地失败（第 n 个场景读数≈前 n 个场景之和）。
- 一句话结论：投影按实体（run）收窄、存储读取按分区返回是常见组合；存储侧断言必须显式收窄到被断言实体或每实体独立分区，否则计数跨实体串味造成假失败。
- 证据：12 场景冻结金本经真实汇合栈重放，投影逐字段全过；存储侧断言首跑 20 项失败且读数恰为跨场景累计（S2=2…S11=12，raw/p2-golden-first-run.txt）；改每场景独立目录后 287/287 全绿（raw/p2-golden.txt），两口径结果一致。
- 适用范围：事件溯源+衍生态存储（outbox/ack 台账/投影）的本地实现及其重放测试、审计探针；任何「写入按分区、读取 API 不按实体过滤」的存储层。
- 失效条件：存储读取 API 本身按实体收窄；或测试框架默认每场景独立分区；或断言对象本来就是分区级总量。
- 复核日期：2027-06-30。
