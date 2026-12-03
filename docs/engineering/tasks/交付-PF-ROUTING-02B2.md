---
title: 交付-PF-ROUTING-02B2
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: external-executor (builder)
last_verified: 2026-12-04
verified_against: a2d9c75463b19317ff2e71a4c150b84c5734fb4a
---

# PF-ROUTING-02B2 交付回执 · 跨树事件账与通知 ACK

## 一句话结果

按冻结契约 §1/§5 落地跨树事件账（projectKey 分区、幂等追加、WAL 标记的 CAS 原子终态+待投递、崩溃/截断恢复、事件重建投影）与通知 ACK 发送端（pending→in_flight→acked、同 ID 重投、重复 ACK 幂等、ACK 不推进 stateVersion、不重跑 job），12 个冻结场景经真实存储层逐字段命中 expected.json，定向 28/28、全量 `npm run check` 719/719、实际台账零写入。

## 变更文件

- `src/core/job-journal.ts`
- `src/core/job-notifications.ts`
- `tests/job-journal.test.ts`
- `docs/engineering/evidence/PF-ROUTING-02B2/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02B2/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02B2/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02B2/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02B2/M5.md`
- `docs/engineering/experience/GEN-PF-ROUTING-02B2.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02B2.md`

## 逐条判据

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 projectKey/eventId/txId/stateVersion；同仓两树同分区、两项目隔离、同预期版本并发只成功一次 | 契约 `cbeb730e…`，D1 `a2d9c75`，真实临时 git 仓+worktree | 归一规则全对；两进程同 expected=0 竞争 → 一 ok 一 cas_conflict，落盘仅 1 终态 1 outbox | 全部命中 | `node --test tests/job-journal.test.ts` / 0 | `docs/engineering/evidence/PF-ROUTING-02B2/M1.md` |
| M2 终态与待投递同事务；写失败/截断/崩溃可恢复；事件重建与顺序一致 | 真实临时文件系统；`crashAfter` 三注入点 + 手工截断尾行 | 三崩溃点恢复语义确定；截断后重建投影 deepEqual；乱序重建不变 | 全部命中（committed 后崩溃 → recover 补 outbox；prepared/rows → 整批回滚；孤儿清除） | 同上 / 0 | `docs/engineering/evidence/PF-ROUTING-02B2/M2.md` |
| M3 断线/重连/同 ID 重投/重复 ACK 仅一次有效终态；ACK 不推进版本、不重跑；保存发送/收到/ACK 时间和 ID | 通知记录 + 独立重启子进程 | 重投沿用 eventId；deliveries=2、acks=2（含 1 条 duplicate）；stateVersion 不变；attempt 行 0 增 | 全部命中 | 同上 / 0 | `docs/engineering/evidence/PF-ROUTING-02B2/M3.md` |
| M4 冻结 12 场景逐字段对照；两独立进程复现竞争/重启；实际用户台账零写入 | `events.json 16a2f25c…` / `expected.json 685c39b2…` 只读 | 12/12 finalRunState+11 计数键+delivery+notification 键集 deepEqual；重复/乱序/丢 ACK/迟到扰动不变；三台账前后 sha256 相同 | 全部命中；扰动（I6/I7/ackLoss/reorder）与 S10 三进程竞争/重启/接收端去重全过 | 同上 / 0 | `docs/engineering/evidence/PF-ROUTING-02B2/M4.md` |
| M5 定向及 npm run check 通过；docs:check；固定 SHA、原始命令/退出码、红绿日志、契约 blob、白名单差异 | setup `2c28475…`、D1 `a2d9c75` | 红（exit 1）→绿（exit 0，28/28）；`npm run check` 719/719；`npm run docs:check` 0；diff ⊆ allowed_paths | 全部命中 | 见 M5 各命令 / 1→0 | `docs/engineering/evidence/PF-ROUTING-02B2/M5.md` |

## 验证证据

先红后绿（同一条命令，先测后码）：

```bash
$ node --test tests/job-journal.test.ts        # 实现文件不存在时
✖ tests/job-journal.test.ts
Error [ERR_MODULE_NOT_FOUND]: Cannot find module '.../src/core/job-journal.ts'
exit=1

$ node --test tests/job-journal.test.ts        # D1 实现后
ℹ tests 28 / ℹ pass 28 / ℹ fail 0
green-exit=0

$ npm run check
ℹ tests 719 / ℹ pass 719 / ℹ fail 0            （既有 691 + 本包 28；tsc --noEmit 无错）
check-exit=0

$ npm run docs:check ; echo $?                 # D2 含文档变化
0
```

- 双进程 CAS 竞争：两个真实 `node` 子进程同 `expectedStateVersion=0` 提交 → `['cas_conflict','ok']`，事件账仅 1 条 terminal、outbox 仅 1 条。
- S10 三进程：A 提交+首投后退出（ACK 丢失）→ B1/B2 竞争第二终态均被 `terminal_conflict` 拒（I4 语义门）→ C 重启 `recover()` 后 outbox 扫描重投同 eventId、`stateVersion` 停在 3、acks 2 行、outbox 清空；独立接收进程 `['processed','deduped']`。
- 台账零写入（套件前后同值）：operator `acc7e69c…`、project `ab7696d9…`、agent-runs `a155313b…`。
- 契约冻结输入未被触碰：`git diff --name-only 2c28475..HEAD` 不含 `docs/engineering/plans/**`。
- check-return 自检（提交前，D2 全部文件就位后）：

```bash
$ node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02B2.task.json \
    --receipt docs/engineering/tasks/交付-PF-ROUTING-02B2.md --base 2c28475be950d81f2d0a67e952c690580c33263b
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-ROUTING-02B2.md` (…:27)
errors=0 warnings=1
cr-exit=0
```

  warnings 单列：唯一 warning 是 CR-12 对回执自身路径的“声明但未实际变化”提示——该路径由 DOC-01 强制要求列出（doc_impact.update），且 check-return 有意把回执自身排除出实际变化集，属结构性提示，与 02B0-FIX（warnings=1）同型。

## 未验证

- 真实 DSH 订阅/唤醒接收端与完成通知闭环：本包用独立接收进程做协议对端，依红线不代表 DSH；真实接收端验证归 PF-ROUTING-02B3。
- ledgerRoot 实名与两端 owner（契约 §6 待 lead 点名）：本包只实现到显式传入临时根 + outbox/ACK 协议层。
- 断电级 fsync 实证与共享盘/NFS 语义：崩溃用故障注入与进程退出模拟，未做硬件断电或网络文件系统测试。
- 截止决策规则本体（同刻先验交、进度窗口取值）属 B1 状态机：本包仅按事件流计数对照 expected，未实现决策分支。
- 跨机器（非本机 hostname）锁陈旧判定：沿用 `src/core/lock.ts` 既有行为，未加真实双机测试。

## 自决记录

- 事务采用 WAL 标记三阶段（prepared→翻转 committed→outbox 落盘）而非“追加后补写” / 契约要求恢复按 txId 补投且双向禁缺，单提交点让三类崩溃点语义可分 / 恢复测试变为确定性断言，代价是多一个每事务临时文件（提交后即删）。
- 计数口径（launches/deadlineDecisions/snapshots 等）放在测试回放驱动而非 journal 核心 / 决策规则归 B1、存储层不应硬编码事件类型语义 / B1 接线时可自带口径；lead 镜像签名时需确认两侧计数一致。
- 已 ACK 的通知从 outbox 删除、终态快照存于 acks.jsonl 行内 / 契约只冻结目录形态未定存储细节 / 重启与接收端测试仍能读到最终记录（sentAt/receivedAt/ackedAt 齐）。

## 需要人工复核

- B1（同波并行包）调用 `commitTransition` 的签名对齐：runId/expectedStateVersion/txId/events/notification 字段与 `JobJournal.open(ledgerRoot, projectKey)` 约定是否与 B1 树镜像一致；不一致时按 plan-56 先解接口。
- 第二终态用 `terminal_conflict` 语义门拒绝（而非仅 CAS 版本门）是否符合 B1/B3 预期；两门均有独立测试。
- GEN 候选（下节）是否晋升：需启动包维护者经 `lesson promote` 裁决，本包仅提案。

## 需要决定

- needs: lead
- blocking: false
- question: 02B3 生产落位时 ledgerRoot 实名与 PF/DSH 两端 owner 是否已点名（契约 §6 待确认；派单文本未随本包下达实名，本包按“仅放行临时目录协议层”执行）。
- options: lead 在 B3 派单前冻结实名与接收入口；或维持临时根直至 B3 真实接收演练。
- recommendation: 维持现状（临时根显式传参），B3 前冻结实名并以真实订阅演练定接收入口，不以本包假接收进程代替。
- consequence: 未点名则通知闭环保持待验，B3 无法放行真实 DSH 判据。

## 经验系统交付检查

- L-001（项目台账，任务包候选，已采用）：对两条入口使用同一输入检验判定一致 —— 本包将同一 12 场景输入同时喂给“离线计数（测试驱动）”与“真实持久化（journal+sender 落盘后重读投影）”，逐字段对照 expected.json，12/12 一致、两入口零分歧；另以独立接收进程复现接收端判定。
- OP-003（任务包已排除，理由=本单无 Git hook 安装）：确认未采用，未读未动操作者 hook。
- 操作者台账 / 通用库（LESSON-GEN）：本次无匹配命中需要额外采用（任务包三源检索仅 L-001 入选）。
- 新增：1 条通用候选，见 `## 本次发现` 与 `docs/engineering/experience/GEN-PF-ROUTING-02B2.md`（已按脱敏要求重写为通用总结，非项目原文复制；未改 `docs/kit`）。

## 本次发现

- 触发信号：测试“写失败/进程被杀/尾行截断后可恢复”时，直接 append 单文件再补写第二个文件（outbox/索引）无法区分“这批提交过没有”，故障注入怎么写都像自证。
- 一句话结论：多文件持久不变式用带状态字的 WAL 标记做唯一提交点，恢复做双向对账——committed 前滚补全缺失派生记录、prepared 整批回滚删除已落盘行、再清孤儿派生记录——任意崩溃点与截断可确定性测试。
- 证据：tests/job-journal.test.ts M2 组对 prepared/rows/committed 三注入点+手工截断尾行分别断言恢复结果；两 OS 进程同预期版本竞争恰一成功；实现后定向 28/28、全量 719/719（先红 exit 1 后绿 exit 0 全程留档）。
- 适用范围：单机事件账/outbox/投影缓存等“日志唯一权威、其余可重建”的持久层；不带跨文件事务的本地文件系统。
- 失效条件：底层存储自带跨文件事务；派生状态可完全内联进行日志单行（单写即原子）；或业务允许“宁可重复投递不回滚”从而改变不变式方向。
- 复核日期：2027-06-30。

## 派单预算

- Effective minutes: 45；Extension minutes: 15；source: package；confidence: medium。
- 实际执行：单一子会话 attempt，未用延期（实际用时在软时限内）。
- 实际执行器/模型/会话：Claude Code 子会话（external-executor，builder 角色；派单冻结 primary=cc-qwen38-flash，agent=claude，model=qwen3.8-flash，effort=high；会话在本 worktree `project-flow-routing-02b2`，D1 `a2d9c75`+D2）。calls=1；token 用量未知。
- requireCommit: true（D1/D2 已提交，未 push）；checkReturn: true（见验证证据）；delivery.base=HEAD→启动 setup `2c28475be950d81f2d0a67e952c690580c33263b`。

## 建议

- lead 复验：对 setup `2c28475` 跑 check-return（0 errors，warnings 单列）后走 gate；与 B1 树镜像调用签名核对一次再放行 B3。
- 后续包消费本模块时按 `job-journal.ts` 头注释的边界使用（存储层不含决策规则）。
