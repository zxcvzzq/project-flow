---
title: 交付-PF-ROUTING-02B3
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: external-executor (builder)
last_verified: 2026-12-04
verified_against: 71feb979a7272b19d3415e926231dd9527725405
---

# PF-ROUTING-02B3 交付回执 · 受管 CLI 与 DSH 真实完成通知

## 一句话结果

`flow run --managed` 与 `flow job …` 已接通冻结 02B 契约：受理先持久化后立即返回、恢复只依赖事件账（status 为持久记录的纯函数、原 CLI 无需存活），真实本地假执行器三类结局判定与 02B 契约/02A 交付规则一致，JOB+ACK 汇合栈对 12 个金本场景逐字段全命中且旧 attempt 无写权，DSH 通知接线 fail-closed——未点名接收端故 M3 记 BLOCKED（不得用假接收端冒充），B1/B2 五项残余按白名单内方式逐项闭合（P3-2 断电实证、B2 冻结文件内桩/死字段本体清理除外），`npm run check` 843/843、定向 22/22、docs:check 与 check-return 通过。

## 变更文件

- `src/cli.ts`
- `src/commands/managed-job.ts`
- `src/core/job-dsh-transport.ts`
- `tests/managed-job-cli.test.ts`
- `docs/engineering/evidence/PF-ROUTING-02B3/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02B3/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02B3/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02B3/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02B3/M5.md`
- `docs/engineering/evidence/PF-ROUTING-02B3/M6.md`
- `docs/engineering/experience/GEN-PF-ROUTING-02B3.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02B3.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 正常入口受理返回、前台兼容、恢复不依赖原 CLI、status 与持久记录一致 | D1 `71feb97`，临时仓/FLOW_HOME/ledger，真实 detached 子进程 | accept 即持久并返回；dry-run 零写入；status 两进程逐字节同、= 事件重放 | 全部命中（含受理后子进程仍活、终态由新进程 finalize） | `node src/cli.ts run --managed/job status/recover` / 0；`node --test tests/managed-job-cli.test.ts`（M1×3）/ 0 | `docs/engineering/evidence/PF-ROUTING-02B3/M1.md` |
| M2 假执行器三结局 + 12 场景金本逐字段 + 旧 attempt 无写权 | 同上；金本 blob `f8fa79d7…/3dcff396…` | succeeded / missing_receipt / invalid_receipt 各归其位；S0–S11 全等；撤销→回收→冻结→替补，迟到产物隔离不改归属 | 三类结局 + requireCommit 两例命中；12/12 逐字段全等；takeover：a1 revoked+reaped+frozen，a2 交付，quarantined=1、quota 不耗 | 同上（M2×5）/ 0 | `docs/engineering/evidence/PF-ROUTING-02B3/M2.md` |
| M3 DSH 实际收到/断连重连/同 eventId ACK，两端日志与游标 | 派单未点名接收端；8787/8812 禁触 | 以已点名接收端闭环；否则 BLOCKED | **BLOCKED**（接收端未实名，契约 §6 同源）；接线 fail-closed：blocked 时零投递零伪造、outbox 保持 pending；协议层 wire peer 演示 receive/ACK/断连/in_flight/重连同 id/幂等全通过（明示非真实 DSH）；activePolls=0 | `job notify`（无点名）/ 1 `status:"blocked"`；协议对端 / 0 `acked`（deliveries=2、notifications=1） | `docs/engineering/evidence/PF-ROUTING-02B3/M3.md` |
| M4 竞态/重启恢复/关闭入口排空或移交/exactly-once | 同 M1 | 同刻先验交；恢复不重启；stop 先停受理后排空/冻结；副作用恰一次 | superseded_by_exit+1 决策；SIGKILL 后 recovered:true→succeeded launches=1；stop→refused(exit 1 intake_closed)→resume→accept；重复 pass decided=[] | `job recover --now=<soft>` / 0；`job stop --drain` / 0；`run --managed`（停后）/ 1 | `docs/engineering/evidence/PF-ROUTING-02B3/M4.md` |
| M5 定向+全量+docs:check+SHA/命令/退出码/红绿/契约 blob/白名单 | setup `fef423aa…`，D1 `71feb979…` | 全绿且证据齐全 | 定向 22/22、`npm run check` 843/843、docs:check 0；契约三 blob 与 setup 树逐字同；diff ⊆ allowed | 见 M5 各命令 / 0（首轮定向 19/22 exit 1 → 修复后 0） | `docs/engineering/evidence/PF-ROUTING-02B3/M5.md` |
| M6 B1/B2 残余闭合 P2-1/P2-2/P3-1/P3-2/P3-3 | D1；残余定义=两份裁决 | 逐项实现+测试证据；不能闭合者标 BLOCKED | P2-1 闭合（真实 check-return 红绿）；P2-2 闭合（纯观察不推进版本，单一 runVersion，选型已记录）；P3-1 闭合（真实交换于本包测试+B2 表述更正）；P3-2 接线层闭合（fsync 清扫+计数；**断电实证 BLOCKED**）；P3-3 接线赋语义+测试（冻结文件内本体删除留 lead） | `node --test tests/managed-job-cli.test.ts`（M6×5）/ 0 | `docs/engineering/evidence/PF-ROUTING-02B3/M6.md` |

## 验证证据

- 红→绿 1：`node --test tests/managed-job-cli.test.ts` 首轮 exit 1（19/22，失败三例=run 计数未收窄/测试包缺 reviewer 触发 CR-08/崩溃样本缺 enqueued 行）→ 修复后同命令 exit 0（22/22）。
- 红→绿 2（真实 check-return）：缺「逐条判据」的回执 → recover `park:delivery_failed:verification_failed`（exit 0，delivered=true/ok=false）→ 合规回执同入口 → `succeeded`，事件带 `"checkReturn":"0/<n>"`。
- 全量：`npm run check` exit 0，tests 843 / pass 843 / fail 0；`npm run docs:check` exit 0。
- 自查：`node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02B3.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02B3.md --base fef423aa3aef5d19e21f6c4aabe8b841759cf24c --json` → exit 0，summary `{"errors":0,"warnings":1}`。
- warnings 单列（本次自查实录）：`CR-12 warning: declared in ## 变更文件 but not actually changed: docs/engineering/tasks/交付-PF-ROUTING-02B3.md` —— 校验器按设计把回执路径本身从“实际变更”中排除，声明自指必然出告警；属已知形态（与 B1/B2 同因），不影响 0 errors 结论。
- SHA：setup `fef423aa3aef5d19e21f6c4aabe8b841759cf24c`；D1 `71feb979a7272b19d3415e926231dd9527725405`；契约 `42d7c77c…`、events `f8fa79d7…`、expected `3dcff396…` 与 setup 树 blob 逐字相同（未改冻结件）。

## 未验证

- DSH 真实接收端订阅/唤醒/ACK 可达性（M3 BLOCKED：派单未点名接收端；未访问 8787/8812 与宿主）。
- 断电级 fsync 实证（仅崩溃点注入 + 清扫计数证明）；共享盘/NFS 语义；真实多机并发。
- quota/auth 信号经 CLI 真实执行器输出分类的端到端（逻辑沿 B1 演示与金本 S6/S9 重放；CLI 层未单测）。
- 正式 gate 未执行（属主会话）；两个受管驱动进程真实争用文件锁（B2 已证 CAS 恰一胜，本包接线复用同锁）。
- 长时受管工单（>软时限+延期）真实挂钟演练（以 `--now` 合成时钟覆盖判定路径）。

## 自决记录

- 接线不修改 B1/B2 冻结文件（越白名单），改由命令层实现真实 check-return 路径、版本规则、fsync 清扫与 rowEventId 语义——残余按「不得以桩进入 CLI/DSH 接线」闭合，桩/死字段本体留待各自文件窗口。
- 无常驻 supervisor：截止/退出竞态、恢复、投递全部由「按需 recover pass」实现，满足「恢复不依赖原 CLI 活着」与「不新增常驻全局服务」两条红线；主动轮询恒 0。
- M3 采用 fail-closed + 明示协议对端演示，不以任何假 sink 冒充真实 DSH 通知（红线）；BLOCKED 判定与解除步骤写入 M3 证据。
- 投递/ACK 观测行不进幂等事件表（id 复用会静默去重、投影少计），改由 outbox/acks 存储承载并在 status 读取端汇合；见本次发现与 GEN 候选。
- 受管短工单使用独立 `git worktree`（stateDir 内）执行，attempt 间互不污染且交接链可从 base 复现；`--cmd` 模板绑定记录在 attempt_started 事件，恢复可复放。

## 需要人工复核

- gate 与裁决（本会话未执行，按流程属主会话）。
- P2-2 选型「纯观察不推进 store CAS 版本」与 P3-3「rowEventId 赋语义」需 lead 誊入契约正文（plans/** 为禁区）；B2 文件内桩行/死字段本体与旧 tieSwap 用例的清理需 lead 安排对应文件窗口。
- M3 解除 BLOCKED 的接收端点名与真实三单+断连重连取证。
- `git worktree` 残留：受管运行会在 ledger stateDir 留下 worktree 登记（测试清理临时目录时一并 `git worktree remove/prune`），生产使用策略请 lead 确认。

## 需要决定

- needs: lead
- blocking: false
- question: PF/DSH 两端 owner 与隔离 DSH 通知接收入口（M3 唯一缺口）由谁在何时点名？
- options: lead 直接点名既有订阅/可唤醒入口与隔离 ledgerRoot；或先做一次最小接收适配演练再定。
- recommendation: 尽快点名并用 `flow job notify --receiver-cmd=<点名入口>` 重放成功/缺回执/需介入三单取证，M3 即可从 BLOCKED 转闭合。
- consequence: 未点名则 02B 通知闭环保持待验，02C-JOIN 的真实事件消费链按 56 号计划继续受阻。

## 经验系统交付检查

- 采纳 L-001（两入口同输入对判）：12 场景同时经「事件重放」与「汇合栈（journal+reducer+sender）」两条独立入口投影并逐字段对判，全等命中；结果=发现并修正了 status 观测未按 run 收窄的一处偏差。
- 排除 OP-003（Git hook）：本单无 hook 安装，维持派单时排除理由。
- 新增 1 条（六字段见「本次发现」，通用摘要见 `docs/engineering/experience/GEN-PF-ROUTING-02B3.md`）；未改 `docs/kit`。
- 操作者台账/项目台账检索结论沿用任务书记录（operator：无匹配；project：L-001；kit：候选 LESSON-GEN 已核对）。

## 本次发现

- 触发信号：把同一通知实体的第 2 条投递观测（沿用其实体 id）追加进按 (分区, id) 去重的事件表时返回 duplicate_ignored，投影计数 1≠真实投递 2；为绕过而伪造新 id 后，接收端幂等与「重投不新增终态」断言随即失败。
- 一句话结论：幂等事件表只存放「发生过一次的事实」；重投/ACK 这类「实体的多次观测」必须只落状态存储（outbox 数组/ack 台账），读取端从状态存储取观测计数并与事件投影汇合，禁止两视图各说各话。
- 证据：同一冻结场景集经两条独立入口（事件重放 vs 汇合栈+存储扫描）逐字段对判 12/12 全等；反例（观测写事件表）实测少计，改正后 CLI 会话与测试同时给出 deliveries=2、terminalNotifications=1、acks 幂等。
- 适用范围：本地文件/嵌入式实现的事件账、通知投递、幂等 API 观测等「一实体多观测」系统；每次观测天然有独立 id 的系统不受影响。
- 失效条件：事件层支持同 id 多行且读取端自行归并；或协议改允许重投换新 id；或观测本身成为需全序重放的权威事件。
- 复核日期：2027-06-30。
