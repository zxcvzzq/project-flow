---
title: 交付-PF-ROUTING-02B2-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (external-executor, claude-ro / qwen4-max)
last_verified: 2026-12-04
verified_against: 14d84061868487b85021d704f6d3fe806ca95571
---

# 交付-PF-ROUTING-02B2-AUD · 跨树事件账与通知 ACK 独立审计

## Review conclusion（一句话结果）

ACCEPTED —— M1–M5 全部经审计自写探针独立复验通过：projectKey 分区/隔离/双进程 CAS 恰一成功、三崩溃点+截断恢复语义确定、乱序重建一致、ACK 协议版本冻结不重跑、审计自有口径回放器对冻结 12 场景逐字段 12/12 命中 expected.json（含真实 tieSwap 等 5 项扰动）、双进程竞争/重启复现、真实台账前后零写入、builder D2 干净克隆上 check-return 复现 errors=0/warnings=1、定向 28/28、全量 719/719、docs:check 通过、D1/D2 白名单零越界、冻结件零触碰；无 P0/P1/P2，仅 3 项 P3（tieSwap 测试覆盖缺口、writeJson 无 fsync、rowEventId 死字段），不阻断本批，建议 lead 接受并随 B1/B3 跟进。

## Criterion coverage（逐条判据）

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | 契约 sha256 cbeb730e…；D1 a2d9c75；真实临时 git 仓+worktree+两 OS 进程 | 归一规则全对；两树同分区、两项目隔离；同 expected=0 并发恰一成功 | 5/5 探针 PASS；竞争结果 ['cas_conflict','ok']，terminal=1/outbox=1/version=1 | `node raw/m1-probe.mjs` / 0 | docs/engineering/evidence/PF-ROUTING-02B2-AUD/M1.md |
| M2 | 真实临时文件系统；crashAfter 三注入点+手工截断+坏行 | 原子对同 txId；三崩溃点语义确定；截断可恢复；重建顺序一致 | 12/12 PASS（含孤儿清除、非尾坏行拒绝、I4 门、零部分写入负例） | `node raw/m2-probe.mjs` / 0 | docs/engineering/evidence/PF-ROUTING-02B2-AUD/M2.md |
| M3 | 通知记录+独立重启/接收子进程 | 重投同 eventId；deliveries=2、acks=2 含 1 duplicate；版本冻结；不重跑；时间/ID 保存 | 4/4 PASS；sentAt/receivedAt/ackedAt 齐；attempt 行 0 增 | `node raw/m3-probe.mjs` / 0 | docs/engineering/evidence/PF-ROUTING-02B2-AUD/M3.md |
| M4 | events.json 16a2f25c… / expected.json 685c39b2…（只读）；审计自有回放器 | 12 场景 finalRunState+counts+delivery+notification 逐字段一致；双进程竞争/重启；台账零写入 | 12/12 deepEqual；5 扰动全过（含真实 tieSwap）；B1/B2 terminal_conflict、C 重启 version=3/acks=2；三台账 sha256 前后相同 | `node raw/m4-replay.mjs` / 0；`node raw/m4-race.mjs` / 0 | docs/engineering/evidence/PF-ROUTING-02B2-AUD/M4.md |
| M5 | builder setup 2c28475…、D2 012b28f…、AUD setup 14d8406… | check-return/定向/全量复跑通过；D1/D2 ⊆ allowed；冻结 blob 一致；另造反例留原始输出 | 干净克隆 check-return 红 1→绿 0 复现；定向 28/28；全量 719/719；docs:check 通过；D1=3/D2=7 文件全 allowed；plans/** 零触碰；反例 exit 1→0 留档 | 见「验证证据」各命令（红 exit 1 → 绿 exit 0） | docs/engineering/evidence/PF-ROUTING-02B2-AUD/M5.md |

## 独立反例

1. **check-return 篡改反例（红→绿对）**：/tmp 干净克隆 @012b28f 内删除回执副本的 `src/core/job-journal.ts` 声明行 → 同命令 exit 1、errors=1、CR-12 点名该未声明实际变更（raw/cr-tampered-red.txt）；恢复原回执 → exit 0、errors=0、warnings=1（raw/cr-restored-green.txt）。证明交付链检查真实生效，非橡皮图章。
2. **builder「先红」独立复现**：克隆 checkout setup 2c28475（无实现）仅拷入 D1 测试 → exit 1、ERR_MODULE_NOT_FOUND: src/core/job-journal.ts（raw/red-repro.txt），与 builder 声明的红一致。
3. **非尾部坏行**：events.jsonl 中部注入 `{BROKEN` → `corrupt_journal` 拒绝且文件不被静默改写（m2-probe 第 10 项）。
4. **未知通知拒发拒收**：deliver/submitAck 对不存在 eventId → `unknown_notification`，events 字节不变、acks=0（m3-probe 第 3 项）。
5. **第二终态语义门**：当前版本下提交不同 eventId 的第二终态 → `terminal_conflict`（I4），非仅靠 CAS 版本门（m2-probe 第 11 项 + m4-race B1/B2）。
6. **审计自身失误留痕（非被审对象缺陷）**：m1 探针首跑因未先 mkdir 致 git ENOENT（exit 1）；m2 探针首跑因助手未传 crashAfter 致断言失败（exit 1）；m4 回放器首跑因 projectV1AgentRunRow 导入位置写错致 SyntaxError（exit 1）。三处均为审计侧工具错误，修正后全绿；原始失败输出未保留在 raw（修正后覆盖），特此如实记录，不冒充被审对象反例。

## Findings（发现分级与建议）

无 P0/P1/P2。P3×3：

- **P3-1（覆盖/表述缺口）** tests/job-journal.test.ts:947 「M4 perturbation — tie-adjacent reorder … (S4 shape)」实际未按 expected.json `replayPerturbations.tieSwap` 把 deadline_soft 的 seq 挪到 process_exit 之前，只是原序回放 S4；回执「乱序扰动全过」表述偏宽（M2 乱序重建测试真实存在，但场景级 tieSwap 未执行）。影响：声明的扰动覆盖有一项名不副实。审计已用自写探针真实交换补验，结论不变（行为无缺陷）。建议：builder 在 B1 接线前把该测试改为真实交换，或更正回执表述。
- **P3-2（断电持久性边界）** src/core/job-journal.ts:832 `writeJson`（WAL 标记/outbox/投影）temp+rename 前无 fsync，弱于事件追加路径（appendEventLines 有 fsync）；断电时已翻转的 committed 标记可能丢失而事件行仍在，recover 会按 prepared 回滚已提交事务。与 GEN 候选「提交点必须是一步可 fsync 的小写」的推荐不一致。回执已把断电级 fsync 列为未验证，属披露边界内残余风险。建议：B3 生产落位前对标记写补 fsync（或改用带事务的嵌入式存储）。
- **P3-3（死字段）** src/core/job-journal.ts:251 `CommitTransitionInput.notification.rowEventId` 声明后在 commitTransition 中从未被读取。无行为影响；B1 镜像签名对齐时应知悉该字段当前无语义。建议：B1 接线时删除或赋予语义并补测试。

**建议裁决：ACCEPTED**（P3 不阻断本批；裁决权在 lead）。

## 验证证据

命令与退出码（原始输出均在 docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/）：

- 冻结件 sha256 独立复算：contract cbeb730e… / events 16a2f25c… / expected 685c39b2…，与 builder 声明一致；`git diff --name-only 2c28475..012b28f -- docs/engineering/plans/` 为空（raw/diffs.txt）。
- 审计探针：m1-probe 5/5、m2-probe 12/12、m3-probe 4/4、m4-replay 12/12+5 扰动+v1、m4-race 3/3，全部 exit 0（raw/m1-probe.txt、m2-probe.txt、m3-probe.txt、m4-replay.txt、m4-race.txt；探针源码同目录 .mjs）。
- **先红后绿对（真实发生，同命令）**：红 = 克隆内篡改回执后 `node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02B2.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02B2.md --base 2c28475be950d81f2d0a67e952c690580c33263b` → **exit 1**、errors=1（raw/cr-tampered-red.txt）；绿 = 恢复回执后同命令 → **exit 0**、errors=0、warnings=1（raw/cr-restored-green.txt）。另有 builder 先红复现 exit 1（raw/red-repro.txt）→ 本审计树定向绿 exit 0（raw/targeted.txt）。
- builder D2 干净克隆 check-return（未篡改）：exit 0、errors=0、warnings=1，唯一 warning 为回执自指 CR-12 结构性提示（raw/cr-builder-d2.txt）——builder 声明被独立复现。
- 定向：`node --test tests/job-journal.test.ts` → exit 0，tests 28/pass 28/fail 0（raw/targeted.txt）。
- 全量：`npm run check` → exit 0，tsc --noEmit 无错，tests 719/pass 719/fail 0（raw/npm-check-full.txt、npm-check-summary.txt）。
- 文档：`npm run docs:check` → exit 0（raw/docs-check.txt）。
- 台账零写入：全量套件前后三台账 sha256 相同（raw/ledger-before.txt / ledger-after.txt，diff 空）：operator acc7e69c…、project ab7696d9…、agent-runs a155313b…。
- D1 diff=3 文件、D2 diff=7 文件，全 ⊆ builder allowed_paths，无 forbidden 命中；AUD setup diff 仅任务包+任务书（raw/diffs.txt）。

### 审计自身封包 check-return（AUD setup base=14d8406）

```bash
node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02B2-AUD.task.json \
  --receipt docs/engineering/tasks/交付-PF-ROUTING-02B2-AUD.md --base 14d84061868487b85021d704f6d3fe806ca95571
```

首跑与定稿复跑均 exit 0、errors=0、warnings=1（raw/cr-self.txt）；唯一 warning 为回执自指 CR-12 结构性提示（DOC-01 强制列出回执路径，check-return 将回执排除出实际变化集），与 builder 批次同型：

```
[warning] CR-12 declared in ## 变更文件 but not actually changed: `docs/engineering/tasks/交付-PF-ROUTING-02B2-AUD.md` (…:97)
errors=0 warnings=1
cr-self-exit=0
```

## 变更文件

- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/M5.md`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m1-probe.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m1-probe.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m2-probe.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m2-probe.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m3-probe.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m3-probe.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m4-replay.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m4-replay.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m4-race.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/m4-race.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/targeted.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/docs-check.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/cr-builder-d2.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/cr-tampered-red.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/cr-restored-green.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/red-repro.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/diffs.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/ledger-before.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/ledger-after.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/npm-check-summary.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/npm-check-full.txt`
- `docs/engineering/evidence/PF-ROUTING-02B2-AUD/raw/cr-self.txt`
- `docs/engineering/tasks/交付-PF-ROUTING-02B2-AUD.md`

## 未验证

- 真实 DSH 订阅/唤醒接收端与完成通知闭环：审计与 builder 同样只用独立接收进程做协议对端，依红线不代表 DSH；归 PF-ROUTING-02B3（lead/B3 完成）。
- ledgerRoot 实名与 PF/DSH 两端 owner（契约 §6）：仍待 lead 点名；本批只验到显式临时根协议层（lead 决定）。
- 断电级 fsync 实证与共享盘/NFS 语义：崩溃用故障注入与进程退出模拟；P3-2 的断电窗口未做硬件级验证（B3 前补）。
- 截止决策规则本体（同刻先验交、进度窗口取值）与因果违序拒绝：属 B1 状态机；存储层只做 CAS/I4 门，审计扰动仅交换无因果事件，未验证有因果对违序注入的拒绝行为（B1 完成）。
- 跨机器锁陈旧判定：沿用基线 lock.ts，未做真实双机测试（范围外）。
- 正式 gate：auditor 不跑 gate；本回执不含 gate 结论，gate 由 lead 在封包后执行。
- 审计探针三处首跑失败（见独立反例 6）的原始 stderr 未留档（修正后覆盖）；失败事实已如实记录，如需原始输出可由 lead 要求重放。

## 自决记录

- 派单硬检查 9 要求「变更文件只列回执自身」，但判据 M1–M5 强制产出证据文件且 CR-12 把未跟踪证据计入实际变更：按已验收先例（交付-PF-OBS-02S-FIX-AUD）将全部审计证据+回执列入变更文件，否则自检必 exit 1。/ 理由：判据证据要求与 CR-12 语义优先于模板措辞，先例已被 lead 接受。/ 影响：变更文件 28 行而非 1 行，全部在 allowed_paths 内；请 lead 封包时知悉该偏离。
- 计数口径独立推导（deadlineDecisions=快照+显式决策+硬到点；outerDispatches=受理 1+新 attempt 数；投递/ACK 计数读落盘记录）而非沿用 builder 驱动口径 / LESSON-GEN-003 要求独立重开输入 / 两套口径 12 场景结果一致，增强结论可信度。
- 审计自身探针三处工具错误（mkdir/crashAfter 传参/导入位置）就地修正并留痕，未改任何被审代码或测试 / 只读边界 / 修正后全绿，失败事实记入独立反例 6。
- 不 commit、不 push、不跑 gate：原始回执/证据由 PF 捕获，lead 原样封包（红线）；/tmp 克隆与临时目录仅用于取证，未触碰仓库跟踪文件。

## 需要人工复核

- B1 镜像调用签名对齐：commitTransition/JobJournal.open 约定与 B1 树是否一致；注意 P3-3 死字段 rowEventId 当前无语义。
- P3-1 处置：是否要求 builder 补真实 tieSwap 测试（或更正表述）后再放行 B1 接线。
- P3-2 处置：B3 生产落位前是否强制标记写 fsync；断电窗口风险由 lead 权衡。
- GEN-PF-ROUTING-02B2 候选晋升：启动包维护者经 lesson promote 裁决（审计核其脱敏合规：SRC-02B 来源指针、无项目/仓库/路径/主机泄漏）。
- builder 回执「需要决定」（ledgerRoot 实名与两端 owner）仍待 lead 点名，审计确认该问题真实存在且未被本批解决。
- 本回执变更文件清单对派单硬检查 9 的偏离（见自决记录 1）请 lead 确认接受。

## 需要决定

- needs: lead
- blocking: false
- question: 三项 P3（tieSwap 测试名不副实、writeJson 无 fsync、rowEventId 死字段）是否要求 builder 在 B1 接线前修复，还是接受为残余随 B1/B3 跟进？
- options: (a) 接受 ACCEPTED，P3 记入批次验收残余，B1/B3 派单时带修复要求；(b) 先退回 CHANGES_REQUESTED 要求补 tieSwap 真实测试与 fsync 再复审。
- recommendation: (a)——行为经审计独立补验无缺陷，P3 均为覆盖/边界/整洁度问题，退回成本高于收益；B3 前 fsync 必须落位。
- consequence: 选 (a) 则 tieSwap 覆盖缺口与断电窗口在 B1/B3 前保持披露状态；选 (b) 则本批延迟一个修复往返。

## 经验系统交付检查

- LESSON-GEN-003（kit/06-通用经验，任务包候选，已采用）：独立重开输入、不依赖成功摘要——审计自写回放器与探针（不复用 builder 测试代码），冻结件 sha256 独立复算，12 场景用自有计数口径重算后逐字段对照 expected.json，check-return 在干净克隆独立复跑，builder「先红」声明独立复现。
- 任务包三源检索记录：operator ledger 无额外匹配；project ledger 无额外匹配；generic library 命中 LESSON-GEN-003（已采用）。
- 新增：无新增（P3-1 属 LESSON-GEN-003 的应用实例——覆盖声明须按实际执行核验，不构成独立新规则；不另造 GEN 候选）。

## 本次发现

无新增
