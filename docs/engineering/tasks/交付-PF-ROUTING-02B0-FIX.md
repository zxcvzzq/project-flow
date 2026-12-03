---
title: 交付-PF-ROUTING-02B0-FIX
doc_type: delivery_receipt
status: READY_FOR_REVIEW
owner: external-executor (builder)
last_verified: 2026-12-04
verified_against: 947afead346b95b64a6a70d12a9d2ce3b850525c
---

# PF-ROUTING-02B0-FIX 交付回执

## 一句话结果

修复 02B0 契约、夹具和期望投影中的 F1–F7 不一致，12 场景终态与计数保持原基线，合成复算和全量测试通过；链接工作树索引写入受限，D1/D2 使用临时 Git 元数据封存。

## 变更文件

- `docs/engineering/plans/PF-ROUTING-02B0/contract.md`
- `docs/engineering/plans/PF-ROUTING-02B0/events.json`
- `docs/engineering/plans/PF-ROUTING-02B0/expected.json`
- `docs/engineering/evidence/PF-ROUTING-02B0/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02B0/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02B0/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02B0/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02B0/M5.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F1.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F2.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F3.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F4.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F5.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F6.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F7.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/F8.md`
- `docs/engineering/evidence/PF-ROUTING-02B0-FIX/replay.mjs`
- `docs/engineering/tasks/交付-PF-ROUTING-02B0-FIX.md`

## 逐条判据

| 判据 | 输入与版本 | 期望 | 实际 | 证据 |
|---|---|---|---|---|
| F1 | D1 S5、§4 | 回收确认后停车前冻结，字段完整 | seq12→13→14；needs_assignment 与计数基线一致 | [F1](../evidence/PF-ROUTING-02B0-FIX/F1.md) |
| F2 | D1 S5/S7、§0/§4 | failure 仅为六类或 null | 两场景归 null；停车原因和 intervention 通知保留 | [F2](../evidence/PF-ROUTING-02B0-FIX/F2.md) |
| F3 | D1 §3、事件 notes | 首试夹具 T0 锚定，真实实现以实际启动为准 | 复算软 00:30、硬 00:45；S3 替补为固定 00:47 | [F3](../evidence/PF-ROUTING-02B0-FIX/F3.md) |
| F4 | D1 S8 seq6 | 六字段完整 | 六字段都有显式值，保留原合成产物及回执引用 | [F4](../evidence/PF-ROUTING-02B0-FIX/F4.md) |
| F5 | D1 S8、§4、M3 | 自然退出确认早于撤权，I9 成立 | 校验退出→撤权→冻结→替补；违序反例拒绝 | [F5](../evidence/PF-ROUTING-02B0-FIX/F5.md) |
| F6 | D1 S3 seq11 | 预算 30/15/15 归属正确 | 对应 a1、a2、run 级延期；上限 60，a2 成功 | [F6](../evidence/PF-ROUTING-02B0-FIX/F6.md) |
| F7 | D1 §1/§5、M4 | 明确派单、ACK、CAS | S0 首单 1 启动 0；S10 ACK 2 含 1 次 no-op；CAS 范围明确 | [F7](../evidence/PF-ROUTING-02B0-FIX/F7.md) |
| F8 | 固定 setup `3db429a175cc91c8e57fc816b304431049d66e03` 到 D1 | JSON 可解析、12 场景一致、691/691、check-return 0 errors | JSON 解析通过；12 场景重算和基线比对一致；691/691；回执检查见下节 | [F8](../evidence/PF-ROUTING-02B0-FIX/F8.md) |

## 验证证据

- 修复前对固定 setup 导出运行 `node <setup 导出>/docs/engineering/evidence/PF-ROUTING-02B0-FIX/replay.mjs`，exit 1，报 `F1 S5: expected confirmed reap < worktree_frozen < needs_assignment`、`F4 S8: missing committedChanges, stagedDiffHash, unstagedDiffHash, testsRun, verifiedCriteria, unverifiedCriteria, remaining` 以及 `F2 S5: out-of-contract failure timeout_handoff_candidates_exhausted`、`F2 S7: out-of-contract failure takeover_unsafe`。
- 修复后运行 `node docs/engineering/evidence/PF-ROUTING-02B0-FIX/replay.mjs`，exit 0，`PASS: 12 projections, classification, freeze guards, ordering and replay perturbations`。同命令传入畸形 JSON，exit 2，`Invalid fixture file or arguments`，无堆栈。
- 固定 setup 临时导出 `npm run check` exit 1，690/691，缺 Git 元数据时 audit status 的 drift 为 null。临时本地克隆中用三件套修复版重跑 `npm run check`，exit 0，691/691。
- `node src/cli.ts check-return --task docs/engineering/tasks/PF-ROUTING-02B0-FIX.task.json --receipt docs/engineering/tasks/交付-PF-ROUTING-02B0-FIX.md --base 3db429a175cc91c8e57fc816b304431049d66e03 --json` 首次 exit 1，CR-13 报零待决项的说明未采用约定值，共 6 errors。将该节改为约定的 `无新增` 后同命令 exit 0，0 errors、1 warning。CR-12 的 warning 来自实际 diff 排除回执自身，按派单要求在变更文件中保留回执。
- 链接工作树暂存 D1 的 `git add` exit 128，外部 Git 目录下 `index.lock: Operation not permitted`。在同一工作树文件上使用 `/tmp/pf-routing-02b0-check.64iJl7/.git` 的索引和分支保存 D1/D2，D1 SHA 即 front matter，D2 对应该临时仓库的 `routing-02b0-fix` 分支头。两次提交仅包含本节上方声明的三件套、证据和回执，原分支 HEAD 仍是 setup。

## 未验证

- 真实 supervisor、时钟/进程组回收和 worktree 冻结、真实 DSH 通知/唤醒/ACK、权威台账 CAS 的行为，以及正式 gate，属于后续实现或主会话验证。
- 合成夹具未覆盖人工 resume、取消、敏感文件受限引用和双 remote 键归一。PF/DSH 两端 owner 和 ledgerRoot 实名仍待确认。
- 当前沙箱无法推进原链接工作树分支，D1/D2 的提交验证限定在临时 Git 元数据，原分支上的最终提交形态待主会话同步。

## 自决记录

- 新冻结事件使用 EV-S5-19 / 保留原有事件 ID 和因果顺序 / 只顺延后续 seq。
- S5/S8 以空数组或 null 明示无产物状态，时间取事件 ts / 合成快照可完整复算 / 保持原终态和副作用计数。
- 临时 Git 元数据封存 D1/D2 / 原链接工作树的 index.lock 被沙箱拒绝 / 原分支保持 setup，文件在原工作树可供交付审查。

## 需要人工复核

- lead 核对 F1–F8 和临时 D1/D2 提交后同步原分支；补齐 02B0 契约 §6 标记的两端信息，供 JOB/ACK 后续验收。

## 需要决定

无新增

## 经验系统交付检查

- 采用 LESSON-GEN-003。由契约和原始事件先推导全部 12 个投影，再读期望，并与 setup 比对计数。项目经验库未注入条目，通用库命中此条。
- 未采用：无。
- 新增：无新增。本次缺字段、分类闭合的检查与既有独立审计发现相同。

## 本次发现

无新增。
