# E3 / E4 前件门槛核查（只读，修订稿）

> **2026-12-23 最终状态（lead）：** C4/E2/E3/E4 均已独立验收并采纳，B4 R2 为 CHANGES_REQUESTED、B4 未收口，C6/C3/C5 未做。见 [`LEAD-STATUS-2026-12-23-after-E4.md`](LEAD-STATUS-2026-12-23-after-E4.md)。

> **后续版本说明（lead）：** 本文件是较早的 readiness 快照，其中 E1 缺 E1-C/E1-D、C4/E2 缺定义等现状已被后续核对和本次旧档检索取代。请以 [`e3e4-readiness-2026-12-23.md`](e3e4-readiness-2026-12-23.md) 及其顶部更正、[`e3e4-old-definition-search-2026-12-23.md`](e3e4-old-definition-search-2026-12-23.md) 为准。

核对时点：2026-12-23（Asia/Shanghai）。核对时 main = `b2a25d567ec485b719eb5f4426d7b8f4795c12d2`（tree `a83656aba98232b438eb17b6d41430a1e27f6c7d`），工作树干净。

> 这是 readiness 材料，不是正式任务包、通过裁决或派工授权。E3/E4 的门槛按 `HANDOFF §5` 与 `PROPOSAL §H` 判定；只有任务包、独立审、lead 采纳及正式 gate 留下的记录才算正式验收。

## 1. 结论先行

**E3、E4 目前都未就绪，不能当“可派正式包”。** 在指定前件 C3、C4、E1、E2、B4 中：E1 与 B4 只有部分切片，整项未验收；C3 无正式任务/验收；**C4、E2 都是旧 24 项编号册里的项，原件/定义缺失，根 HANDOFF 只有“隔离技术通过”的旧标签，没有本轮正式验收，需 lead/负责人重新定义**。故无法完成“所有前件均已正式验收”的门槛检查。**不能把已验收的新阶段工具 `PF-RUN-EVIDENCE-01` 当旧册 E2。**

另外，**E3 与 E4 本身也没有定义**：HANDOFF §5、PROPOSAL H 和 `astra/PLAN.md` 只把它们列为“依赖 C3/C4/E1/E2/B4 等的未闭环项”，`PLAN.md` 明确写“现阶段只做前件门槛检查，暂不编任务编号、不创建‘可派’包”；仓库 `docs/engineering/tasks/` 中没有 E3/E4 正式任务或验收记录。不能替它们猜目标、判据或预算。

## 2. 前件矩阵

| 前件 | 它被材料怎样定义 | 是否正式验收 | 证据 / 评审链接（本次实际读回） | 还缺什么 |
|---|---|---|---|---|
| **C3** | “真实新任务双席流程和独立复核”；计划中的收口任务名是 `PF-DUAL-SEAT-01`：两个真正独立的新会话/角色产物、只读 independent reviewer 意见、身份/边界/输入输出/预算/异常/原始证据，不能是一方/纯内存模拟（`PLAN.md:32,123-127`）。 | **否**。没有正式任务包、独立审计或验收记录；旧纯内存政策/记录片不算。 | `docs/engineering/plans/next-phase-20261222/PLAN.md:32,123-127`；`docs/engineering/plans/next-phase-20261222/HANDOFF.md:64`；`docs/engineering/plans/next-phase-20261222/PROPOSAL.md:94`。 | 需先有 `PF-DUAL-SEAT-01`（或 lead 重新批准的名称）的正式任务包/书、真实新任务的双独立席位与只读复核窗口、原始证据和 lead 正式接受；目前 `docs/engineering/tasks/` 无该任务。 |
| **C4** | **旧 24 项编号册的 C4；材料未定义**。本轮 HANDOFF/PROPOSAL/PLAN 仅把它列为 E3/E4 前件，没有给出目标、范围、完成判据或权威任务 ID。旧 `/tmp/pf-plan-20261215-0227/output/packages/C/C4` 为空；根 `HANDOFF.md:7` 只把它列为“隔离技术通过 13”之一，无对象定义；该文件也已注明过时。仓内另有其它编号的 C4 判据（如 GATE-01B-C4），不能当作此 C4。 | **无本轮正式验收**。不能因旧“技术通过”标签或名称相近而视为通过。 | `docs/engineering/plans/next-phase-20261222/HANDOFF.md:67`；`docs/engineering/plans/next-phase-20261222/PROPOSAL.md:97`；`docs/engineering/plans/next-phase-20261222/PLAN.md:35,143-144`；根 `HANDOFF.md:7`；旧 `/tmp/pf-plan-20261215-0227/output/packages/C/C4` 目录为空。 | 负责人/lead 先书面重新定义 C4（对象、判据、权威任务、证据/验收方式），再按该定义核查；未定义前不能宣告满足。 |
| **E1** | 四入口接线与整项正式验收：四个入口逐一有可复核的接线/测试/宿主验证并整项通过，不以一入口或纯内存片冒充（`PLAN.md:34,135-138`）。已接受的 E1-A / E1-B1 / E1-B2 / E1-B3 是分片名称。 | **整项否；部分切片已验收**。当前有 E1-A（`PF-E1-FOUR-ENTRY-01`）、B1（`PF-RUN-BUDGET-01`）、B2（`PF-RUN-EVIDENCE-02`）、B3（`PF-RUN-CONTINUE-02`）的 ACCEPTED 记录（B3 于 main `b2a25d5` 验收；`审查-PF-RUN-CONTINUE-02-2026-12-23.md:14-16`），并明确“E1-B 离线三片均验完，完整 E1 仍未收口”。 | `docs/engineering/review/审查-PF-E1-A-2026-12-23.md:14-16`；`审查-PF-RUN-BUDGET-01-2026-12-23.md:14-16`；`审查-PF-RUN-EVIDENCE-02-2026-12-23.md:14-16`；`审查-PF-RUN-CONTINUE-02-2026-12-23.md:14-16`；`docs/engineering/plans/next-phase-20261222/PLAN.md:34`；`docs/engineering/plans/next-phase-20261222/HANDOFF.md:66`。 | 缺：**managed 预算片**（`--managed` 的预算接线）仍未实现；**B1 预算 + B2 证据在同一个 runner 中的组合**尚未做（当前互斥）；真实模型/宿主及 E1-A 验收记录列的 owner 签发/信任根/原件库/旧包政策等未做项（是否属于 E3/E4 必需范围需 lead 再确认）。不能把 B1/B2/B3 的单包 ACCEPTED 当整项 E1。 |
| **E2** | **旧 24 项编号册的 E2；材料未定义**。本轮 HANDOFF/PROPOSAL/PLAN 只把它列为 E3/E4 前件；旧 `/tmp/pf-plan-20261215-0227/output/packages/E/E2` 目录为空，没有目标、判据或任务原文；根 `HANDOFF.md:7` 只在“隔离技术通过 13”的旧统计中列了 E2。`PF-RUN-EVIDENCE-01` 是后来重立并已验收的新阶段工具，**不是旧册 E2**，不能把它填成这个前件。 | **无本轮正式验收**；不能把 `PF-RUN-EVIDENCE-01` 的 ACCEPTED 或旧隔离技术标签当作旧 E2 通过。 | `docs/engineering/plans/next-phase-20261222/HANDOFF.md:67`；`docs/engineering/plans/next-phase-20261222/PROPOSAL.md:97`；`docs/engineering/plans/next-phase-20261222/PLAN.md:35,143-144`；根 `HANDOFF.md:7`；旧 `/tmp/pf-plan-20261215-0227/output/packages/E/E2` 目录为空。另：`PF-RUN-EVIDENCE-01` 在 `审查-PF-SECONDWAVE-01-2026-12-22.md:16` 的 ACCEPTED 是新阶段工具验收，名字/编号不同。 | 与 C4 一样，需 lead/负责人给出旧册 E2 的权威定义、原件/范围及要用的正式任务；未定义前不能宣告满足，也不能拿同名相邻功能 `PF-RUN-EVIDENCE-01` 代替。 |
| **B4** | PLAN §3.2/3.3：B4 拆成 `PF-TOKEN-02`（通用、可验证、无损角色化裁剪/视图实现）与 `PF-TOKEN-02-EVAL-01`（真实工具多题对照）。真实对照须先预登记、同任务/基线/模型/工具/预算、仅提示/格式版本不同，任务不止一行替换，保存实际提示字节/哈希、token/cache、重复读、请求数、退回率、diff 正确性、回执有效性和人工时间，缺读数未知；本地估算不是账单（`PLAN.md:30,79-84,111-115`；`PROPOSAL.md:65-71`；`HANDOFF.md:62`）。 | **否（仅产品化前半有正式验收）**。`PF-TOKEN-02` 已 ACCEPTED（C1–C6 met、30/30 测试），但真实多题对照 `PF-TOKEN-02-EVAL-01` 尚未验收；这只能称实现通过，不能称 B4 完成。旧手工单题样本也不代替。 | `docs/engineering/review/审查-PF-SECONDWAVE-01-2026-12-22.md:14,16,19`（`PF-TOKEN-02` 接受且明确 B4 未收口）；`docs/engineering/plans/next-phase-20261222/HANDOFF.md:62`；`docs/engineering/plans/next-phase-20261222/PROPOSAL.md:65-71`；`docs/engineering/plans/next-phase-20261222/PLAN.md:111-115`；旧有限对照 `HANDOFF.md:26-40` 明确不是正式 B4 验收。 | 预登记、真实预算批准与宿主窗口、独立干净运行证据、多题真实对照、完整报告和独立审/lead 接受。Astra 在 `docs/engineering/plans/PF-TOKEN-02-EVAL-01/` 的预登记与 D2 草案、`docs/engineering/plans/PF-TOKEN-02-EVAL-01/eval-tasks` 的 harness/题集草案都只是待签草案，不是验收；证明成功前 B4 不能勾“已收口”。 |

来源路径均相对仓库根，使用正式 tracked 位置（快照/计划在 `docs/engineering/plans/...`，验收在 `docs/engineering/review/...`）。历史原稿/来源以这些冻结副本为准；本 readiness 本身亦作为 `docs/engineering/plans/next-phase-20261222/e3e4-readiness.md` 冻结。

## 3. 逐项“还缺什么”的最低清单

1. **C3**：先立并验收真实双席任务；至少两个独立新会话/角色产物、独立只读 reviewer、不可共享可写上下文、完整原始证据和 lead 接受。不能满足于旧策略文档或纯内存测试。
2. **C4、E2**：旧 24 项编号册项，均缺原文/定义与正式验收；需负责人/lead 先重新定义（对象、范围、任务、证据标准），不能猜或把后续 `PF-RUN-EVIDENCE-01` 当旧 E2。
3. **E1**：B3 已验收/合并且在 main；整项仍未收口。补 managed 预算片、B1 预算+B2 证据组合，并按 E1-A 验收记录检查真实宿主/信任根等未验项。单包 ACCEPTED 不能替代整项。
4. **B4**：完成 `PF-TOKEN-02-EVAL-01` 的真实多题对照（先预登记/审批，随后独立审和 lead 认定）；当前尚无这样的正式验收。D2 的前置 harness 与题集正在起草，均未验收。

## 4. 门槛决定

- **E3**：**未就绪 / 不可派**（材料本身未定义）。
- **E4**：**未就绪 / 不可派**（材料本身未定义）。
- 即使负责人决定把 C4/E2 中的某项从门槛中剔除，也仍有 C3、E1 整项、B4 缺口；本表的默认结论不改。

需 lead/负责人决定：① 是否仍把 C3/C4/E1/E2/B4 全列为 E3/E4 前件；② C4、E2 的权威定义与承担任务（旧册原件缺失）；③ E3/E4 的任务目标、范围与验收标准（目前材料未定义）以及是否允许在前件未齐时 push / 进入下一阶段。未得到决定前不写通过、不派 E3/E4 正式包。

## 5. 本次未做什么

- 没有发起真实模型调用；没有写仓库 tracked 文件、任务包或正式验收记录；没有改 `/private/tmp` 任何原件。
- 没有给 C4、E2、E3、E4 猜定义，也没有把旧根 HANDOFF 的“隔离技术通过”当作当前正式验收。
- 本核查只读取并引用截至核对时 main 的状态；后续验收或 lead 新决定会改变本表，届时需更新。
