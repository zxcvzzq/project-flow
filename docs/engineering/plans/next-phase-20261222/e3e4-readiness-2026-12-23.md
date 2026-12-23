# E3 / E4 前件门槛核查（2026-12-23 当前事实更新）

> **2026-12-23 最终状态（lead）：** 本文件是早期快照。C4/E2 已按旧任务定义做独立收口验收（ACCEPTED_WITH_LIMITATION），E3/E4 按重新定义的最小离线片完成独立验收并合并，四项均已采纳；B4 R2 审计为 CHANGES_REQUESTED、B4 未收口；C6/C3/C5 未做、待负责人决定。见 [`LEAD-STATUS-2026-12-23-after-E4.md`](LEAD-STATUS-2026-12-23-after-E4.md)；以下“未就绪/缺定义”的历史描述不再代表当前状态。

> **2026-12-23 后续更正（lead）：** 本文“C4、E2 仍无权威定义 / C4、E2、E3、E4：仍缺定义”的表述已被旧档检索更正：C4 = 旧 `PF-READY-01`、E2 = 旧 `PF-ROUTE-HEALTH-01`，两项目标/C1–C3 的仓库外旧任务包 JSON 副本已找回；E3 = 旧 `PF-CLI-LOOP-01`、E4 = 旧 `PF-PLANNER-INTAKE-01`，只有旧夜间计划目标句与索引，无正式任务定义原件。C4/E2 的现有 replacement 回执为 `DONE_WITH_UNVERIFIED`，仍不是本轮正式验收。旧 E3 前件表里的「E1」指旧 `PF-AUTHOR-01B`，不是本轮四入口 E1 受限验收。详见 [`e3e4-old-definition-search-2026-12-23.md`](e3e4-old-definition-search-2026-12-23.md) 与 [`LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md`](LEAD-RECORD-2026-12-23-owner-choices-and-plan-correction.md)。其余截至原核对时点的事实（E1 受限验收、B4 未闭合、C3/C5/C6 未做）保留；按负责人 Q1=A，真实模型评估非功能硬门。

核对时点：2026-12-23（Asia/Shanghai）。当前 main = `2e041b769481fe55485aedfcd2055ca6885cd409`（tree `7675d8f340c0519df8385c12fcdc2e1a7220216a`，worktree clean）。`docs/engineering/evidence/gate-latest.json` 的 head 同此 main，`ok:true`、worktreeDirty=false；其中 check exit 0，2410/2410 pass，doc check exit 0。
这是更新后的只读门槛材料，不是正式任务包、通过裁决或派工授权；不修改 PLAN/HANDOFF/旧验收记录。上一份 `e3e4-readiness.md` 写于 `b2a25d5`，其中“E1 缺 E1-C/E1-D”的现状已被本稿取代。

## 1. 结论先行

**E3、E4 仍未就绪，不能当“可派正式包”。** 按 lead 2026-12-23 的裁定范围，E1 已完成**受限**整项验收；但 C3、C5、C6 未做，C4、E2 仍无权威定义，B4 也未闭合。E3、E4 本身仍没有任务目标、边界或验收定义。故“所有实际必需前件均已正式验收”的门槛不成立，仍不能创建 E3/E4 正式任务包或声称整阶段可推进。

- **E1：整项受限验收已完成。** `docs/engineering/review/审查-PF-E1-CLOSEOUT-01-2026-12-23.md` 首行结论为 `ACCEPTED_WITH_LIMITATION`（owner=lead，2026-12-23，main `2e041b7`）。范围只包括四入口的离线接线与测试（E1-A+B1+B2+B3+E1-C+E1-D，按入口适用）；不是所有跨组合、真实宿主/模型、旧 E1 owner 签发/信任根/原件库/旧包逐项审批或 PF-FIXED-LAYOUT 旧要求的通过。**该 E1 验收不改变：B4 未闭合、C3/C5/C6 未做、C4/E2/E3/E4 缺定义。**（同验收记录首节明列）
- **B4：未闭合（PARTIAL）。** `PF-TOKEN-02` 通用产品化早前已验收；`PF-TOKEN-02-EVAL-01` 的 D2 在 `审查-PF-TOKEN-02-EVAL-01-2026-12-23.md` 被接受为**按预登记停止规则完成的受限描述性证据**（`ACCEPTED_WITH_LIMITATION`），但该审查第 16 行明确“B4 收口：未完成（PARTIAL）”：8/8 臂预算截断、7/8 无回执，不能算完整多题对照、无帽完成或 served-model 证明。
- **C3、C5、C6：均未做。** 当前 `docs/engineering/tasks/` 与 `docs/engineering/review/` 无对应的正式任务/验收记录（`PF-DUAL-SEAT-01`、`PF-REFRESH-PANEL-01`、`PF-SEAT-01` 只在 PLAN/审查的待办文字出现）；不能拿旧纯内存/静态面板或旧校准冒充。
- **C4、E2、E3、E4：仍缺定义。** 当前材料只把 C4、E2 当作旧 24 项编号册的名字，未给出目标/范围/验收对象/权威任务；E3/E4 只在 PLAN 与 HANDOFF 中作为待前件满足后的阶段项，未定义任务目标和验收标准。**C4/E2 无法判定，不能记“通过”。**
- **E2 ≠ `PF-RUN-EVIDENCE-01`。** 前者是旧 24 项编号册中未定义的前件；`PF-RUN-EVIDENCE-01`（及后续 `PF-RUN-EVIDENCE-02`）是新阶段已验收的 run-evidence 工具，**不能填旧册 E2 的坑**，也不能把任何证据工具的 ACCEPTED 当作 E2 或 B4 的验收。

## 2. 前件矩阵（当前事实）

| 前件 | 当前事实 | 是否满足 E3/E4 门槛 | 还缺 / 当前依据 |
|---|---|---|---|
| **C3** | 真实新任务的双独立席位、独立只读 reviewer、完整原始证据与正式审阅**未做**；`PF-DUAL-SEAT-01` 尚无任务包/书/回执/验收。 | **未达（未做）** | `PLAN.md:32,123-127` 要求新任务、真正独立两席/新会话、独立只读复核、真实预算与窗口，不能纯内存模拟；需负责人批准两席、reviewer 与预算窗口后另立并验收。 |
| **C4** | **缺权威定义**：当前 PLAN/HANDOFF 只把它列为旧 24 项编号册中的前件；没有对象、范围、完成判据、权威任务或本轮正式验收。旧“隔离技术通过”标签不是本轮证明。 | **未达（无法判定；不是已通过）** | 需负责人/lead 先书面定义 C4 的对象、验收标准和权威任务；未定义前不能宣告满足。根 `HANDOFF.md:7`/`next-phase/HANDOFF.md:67`、`PLAN.md:35,143-144` 只保留该名称。 |
| **C5** | `PF-REFRESH-PANEL-01` **未做**；没有正式任务/验收。 | **未达（未做）** | `PLAN.md:33,129-133` 要求可识别的新真实模型调用产生新数据、真实取数链到既有面板、看到面板前后状态变化及原始证据；需要真实模型/宿主/面板窗口及预算，静态/只读面板成果或缓存旧值不能代替。 |
| **C6** | `PF-SEAT-01` **未做**；没有正式任务/验收。 | **未达（未做）** | `PLAN.md:31,117-121`：C6 依赖 B4 正式收口、完整工具、lead 预登记、真实预算/宿主窗口，2–3 个同模块低风险真实任务、固定席 vs 正常自动派工对照、真实用量/退修/质量等；旧 HELD 校准不可复用。B4 未闭合，当前不能启动完成态。 |
| **E1** | **整项受限验收已完成**：lead 审查 `审查-PF-E1-CLOSEOUT-01-2026-12-23.md` 于 main `2e041b7` 记 `ACCEPTED_WITH_LIMITATION`。分片 E1-A/B1/B2/B3/E1-C/E1-D 均有已验收记录。 | **已达到（只在 lead 已裁定的离线范围）** | 该范围=四入口接入已验收公共流程的离线接线与测试；不要求所有跨组合、不要求真实模型/宿主、旧 owner 信任根或旧 E1 要求。见 §3。 |
| **E2** | **缺权威定义**（旧 24 项编号册 E2）。没有本轮正式验收。 | **未达（无法判定；不是已通过）** | 需负责人/lead 先定义 E2 对象/验收标准/任务；**E2 ≠ `PF-RUN-EVIDENCE-01`**，不能用后者或旧隔离标签替代。见 `next-phase/HANDOFF.md:67`、`PLAN.md:35,143-144`。 |
| **B4** | **未闭合（PARTIAL）**。`PF-TOKEN-02` 产品化已验收；D2 `PF-TOKEN-02-EVAL-01` 仅以受限描述性证据 `ACCEPTED_WITH_LIMITATION`（8/8 budget_truncated、7/8 无回执、grader 4/8，非完整多题对照、非无帽完成、非官方账单）。 | **未达（未闭合）** | `审查-PF-TOKEN-02-EVAL-01-2026-12-23.md:14-19,62-66`：是否按此受限证据留档/接受或另批新一轮由负责人决定；若另做，仍需预登记、预算/宿主窗口、独立干净运行证据、独立审与 lead 最终接受。剩余旧预算 142,467,864u 不自动可用。 |
| **E3、E4** | 只有“待 C3/C4/E1/E2/B4 等前件满足后再做”的阶段项；**E3/E4 自身未定义**，没有正式任务/验收。 | **不可派 / 未就绪** | 需负责人的范围、目标、验收标准；在未定义、前件未齐前，Astra 不写 E3/E4 正式包（`PLAN.md:35,141-144`）。 |

补充：`C6` 的 PLAN 定义是“C6 完整正式验证”；不要与旧 `PF-C6B4-TOOL-CLOSEOUT-01` 等有限/旧校准记录混同。`C5` 也不是旧的只读 GenUI/MCP 静态面板任务；`PF-C5-GENUI-01` 等名字相近任务不能替代 PLAN 定义的 C5 真实刷新→取数→面板更新。

## 3. E1 这次究竟通过了什么（边界必须随读）

- 验收结论：`审查-PF-E1-CLOSEOUT-01-2026-12-23.md` 首节——**E1（按 lead 2026-12-23 裁定范围）：ACCEPTED_WITH_LIMITATION**；`PF-E1-CLOSEOUT-01` 独立只读整项审阅建议被 lead 采纳。范围是 `flow brief` / `flow dispatch` / `flow run`（前台）/ `flow run --managed` 接入已验收公共流程的**离线接线与测试**，汇总 E1-A+B1+B2+B3+E1-C+E1-D，按各入口适用。
- **已支持**：四入口 E1-A 共享准入（含三个共享别名）；brief/dispatch 只到准入（无 attempt，预算/证据/续写不适用）；前台 run 的 B1 单开、B2 单开、B3 单开、B1+B2（E1-D，attempt 1/no fallback）；managed 的 E1-C 预算单开（四个 launch 先 reserve，显式结束/取消/takeover 才 settle，无 supervisor）。
- **明确未支持（仍显式互斥/输入拒绝，不是本次缺陷也不计门槛）**：前台 B1+B3、B2+B3、B1+B2+B3；managed 的 run-evidence、run-continue；evidence+dry-run、run-continue+dry-run。B1/B2/B3 的单开已验，不能把“有这三个组件”写成任意组合已实现。
- **已记录限制（不能当已满足）**：B2/E1-D attempt 1/no fallback、普通 fake 证据 unknown→ok=false、不伪造 budget-before/after；B3 advisory/not executed、不改 ok/exit/不重 spawn；E1-C 无可信 usage→incomplete worst-case、只在显式 recover/cancel/stop --drain 结算、无 supervisor、硬杀不自动恢复；managed linked worktree 与 B2 clean-clone 预检不同。
- **本次明确不作为 E1 整项门槛（记为未验证/后续另批，不是“已通过”）**：真实模型/网络/凭据/DSH provider/session/宿主；真实预算批准/官方账单；真实同 session 续写；真实跨平台；旧 E1 owner 签发/信任根/原件库/旧包逐项审批；`PF-FIXED-LAYOUT.md:64` 的旧 E1 未关闭要求为历史未核。E1 验收第 1 节已写“不改变 B4 未闭合、C3/C6/C5 未做、E3/E4 前件未齐”。

## 4. 仍缺的负责人/lead 决定

1. **B4 的下一步处置**：是否接受 D2 的受限描述性证据并留档、宣布本轮不再追加（仍须保留“B4 未闭合”或明确转为受限验收）；还是另行批准新一轮 B4 真实多题对照（预登记、范围、模型/宿主、预算）。`审查-PF-TOKEN-02-EVAL-01` 第 16、64 行将此项留给负责人。
2. **剩余预算与真实窗口的批准**：D2 后余 `142,467,864u` 不自动可用；若要做 B4 新轮、C3、C5、C6，需负责人按任务分别批准金额/单位、真实模型/provider/宿主窗口与时间。未批的预算/窗口不能用默认值补。
3. **C3 与 C5 是否启动、启动顺序和真实窗口**：C3 需真正独立的两席/只读 reviewer/新会话，C5 需真实模型刷新→取数→面板可见变化；二者都不能用纯内存或静态面板替代。需明确是否派正式任务、谁执行及何时有窗口。
4. **C6 的启动条件**：`PF-SEAT-01` 依赖 B4 正式收口；负责人需决定在 B4 处置（接受受限/另轮）后是否启动 C6，并批准 2–3 个真实任务、固定席对自动派工、预算/宿主窗口。若坚持 B4 必须先正式闭合，那么 D2 受限证据不能自动触发 C6。
5. **C4 与 E2 的权威定义**：是正式重新定义并指定任务/验收对象，还是书面从 E3/E4 前件中剔除/沿用旧册？目前无定义，不能自行猜。**E2 不得用 `PF-RUN-EVIDENCE-01` 替代。**
6. **E3、E4 的任务目标、范围与验收标准**：需负责人/lead 正式界定这两个阶段项各交付什么、如何验收；并确认是否仍要求全部前件先通过，哪些前件是硬门槛。未定义前 Astra 不创建正式包。
7. **前件不齐时的阶段门/P4 决策**：是否允许在 C3/C4/C5/C6/E2/B4 仍有缺口时，凭书面例外进入后续/push；还是必须等待。`PLAN.md:39,169,180` 明定这是需负责人决定的事项，不能由 Astra 默认放行。
8. **后续是否追加真实宿主/旧 E1 信任根要求**：本次 E1 已按 lead 裁定范围验收，明确不把它们计入；若负责人未来把它们另设为 E3/E4 的门槛或要求新证据，需另行批准并更新需求；在此之前不得把“E1 已受限验收”改写成“真实宿主/信任根已验证”。

## 5. 本稿的判定

- E3：**未就绪 / 不可派**（E3 本身未定义；C3/C4/C5/C6/E2/B4 未达，E1 仅在受限范围验收）。
- E4：**未就绪 / 不可派**（E4 本身未定义；同上）。
- 现成可计入的唯一更新：**E1 整项受限验收已完成**；其它前件不能因 E1 通过而转为通过。
- 上述负责人决定未作出前，本稿不写“可进入下一阶段”，也不派 E3/E4 正式包。

## 6. 引用与未做

主要依据（相对仓库根）：`docs/engineering/review/审查-PF-E1-CLOSEOUT-01-2026-12-23.md`；`docs/engineering/review/审查-PF-TOKEN-02-EVAL-01-2026-12-23.md`；`docs/engineering/plans/next-phase-20261222/PLAN.md`（27–39、111–144、165–180 等）；`docs/engineering/plans/next-phase-20261222/HANDOFF.md` §5；`docs/engineering/plans/next-phase-20261222/PROPOSAL.md`；`docs/engineering/evidence/gate-latest.json`。

本次只读检查了当前 main、验收记录、PLAN/HANDOFF、任务/证据清单；没有重跑真实调用或全量测试，没有修改被审文件、没有写正式任务包或 lead 验收。所有“未做/未定义/未验证”均为当前事实，不是对旧尝试的否定重做授权。
