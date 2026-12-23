# C4 / E2 / E3 / E4 旧档定义检索（只读）

日期：2026-12-23。基线 main=66c276ced4c873c367f13878977d7c6d395e13b9（clean）。本检索只读本地文件/旧会话；没有改 tracked、没有网络/模型调用。

## 0. 结论先行

- 先前「四项都没有定义」的结论不准确，应更正。旧夜间计划表里四项都有编号与目标句；其中 C4、E2 还找回了完整的旧任务包 JSON（含 C1–C3 判据），不只是前件或后来的同名验收。
- C4 = 旧 PF-READY-01「可解释的只读就绪查询」。找到旧任务包 PF-READY-01.task.json（6,496 B）的 objective/C1–C3；也找到「隔离技术通过」的旧表和替换实现回执。原计划中的 packages/C/C4/PF-READY-01.task.json 路径为空/不存在，但 reassign-0704/C4/input 保留同源完整副本。判：有定义；无本轮正式整项验收。
- E2 = 旧 PF-ROUTE-HEALTH-01「冻结权重与显式渠道健康读数」。找到旧任务包 JSON（6,623 B，objective/C1–C3）与替换实现回执。判：有定义；无本轮正式验收。它不是 PF-RUN-EVIDENCE-01。
- E3 = 旧 PF-CLI-LOOP-01。只有旧夜间计划一行的目标句和 BATCH-INDEX 拟路径/前件；旧任务包、任务书、完整判据原文找不到（旧 plan 目录空、限定文件名/历史搜索均无）。判：有旧规划目标句，无正式可执行定义原件。
- E4 = 旧 PF-PLANNER-INTAKE-01。只有旧夜间计划一行目标、外部条件和 BATCH-INDEX 拟路径/前件；旧任务包、任务书、完整判据原文找不到。判：有旧规划目标句，无正式可执行定义原件。
- 旧 HANDOFF.md:6-10 的「24 个 / 隔离技术通过 13 / 部分 3 / 等待 7」只是状态统计，不含定义；next-phase/HANDOFF.md:67 与 e3e4-readiness*.md 也只列名称。这些不能代替下面的原文。

## 1. 检索范围与可重复证据

- 旧 24 项计划/摘要（Astra 夜间决定）：/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/night-decision.md（15,155 B，SHA-256 adb598d4b83680c7556a928481a1742538a86e21522eb3436ec042d9773d45ce）第 43–75 行有 24 项表。前件/角色列如 C4 的 A3、B3、D2，E2 的 A2、C1，和 BATCH-INDEX.json 的 parents 相符。
- 机读批次索引：/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/astra/input/BATCH-INDEX.json（27,468 B，SHA-256 53bb1fae9e10ea4d733bfd74302e107347af0004f9115319c4e8fecf5bd69fdd）第 431 行起 C4，776 起 E2，819 起 E3，865 起 E4。它给出旧 id、建议写集、parents、status（四项均为「待依赖/外部条件后编译」、ready:false）以及本不存在的 packages/E/E3|E4/...task.json 路径。
- 旧 lead 24 包位置报告：/private/tmp/pf-lead-20261219.g0bfFM/LEAD-FINAL-REPORT.md（SHA-256 a53274dd0059cce914e98fb0f23722612e0696cd13b33c535dc2ed7f041a6716）第 31/41/42/43 行明确映射 C4=PF-READY-01、E2=PF-ROUTE-HEALTH-01、E3=PF-CLI-LOOP-01、E4=PF-PLANNER-INTAKE-01。此文件写「隔离技术通过，未重测」，不是正式验收。
- 旧 C4 正式任务 JSON 副本（实际找回）：/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/C4/input/PF-READY-01.task.json（6,496 B，SHA-256 9ca6ff2f1039ebae07b5cdeb5e4328e85ad15cfb4449632055d168e6f480307d）。同内容副本在其 alt-audit-.../stage/input/。当前仓库有 docs/engineering/evidence/PF-READY-01/contract.md、docs/engineering/tasks/交付-PF-READY-01.md（status=DONE_WITH_UNVERIFIED，owner=replacement-c4-builder），没有 docs/engineering/tasks/PF-READY-01.task.json；git 历史未保存 task JSON。
- 旧 E2 正式任务 JSON 副本（实际找回）：/Users/zhuzhaoqi/Documents/PF-Overnight-20261218/reassign-0704/E2/input/PF-ROUTE-HEALTH-01.task.json（6,623 B，SHA-256 bfda6ad6740e6e4fd08e6ae22e5f87418491f83de142a9300ffcc6001f4cefea）。当前仓库同样只有 docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01.md 与 evidence，没有 task JSON。
- 旧目录本身是空的：/private/tmp/pf-plan-20261215-0227 有 33 个目录、0 个普通文件（find -type f | wc -l = 0）；其中 output/packages/C/C4、E/E2、E/E3、E/E4 都是空目录。/private/tmp/pf-all-plan-20261217.yq879U 也为空。它们是分配位置，原文件不在那里。
- 旧会话：在 ~/.dsh/sessions 2026-12-13 至 2026-12-23 的 260 个压缩会话里按四个旧 id 和「隔离技术通过 13」等关键词有界检索。旧实证报告会话 2ea5c274-5486-4821-9d7e-4bec6558a04d（2026-12-20）已明确说 E3/E4 没有任务 JSON/任务书，只有 BATCH-INDEX/night-decision 的规划信息；bdbb108f-…（2026-12-20）也只给 E3 一行「收件→独审→退修闭环」的规划句。两个报告均未把前件当定义。检索没有发现 E3/E4 额外合同文本。
- git 历史：git log --all --name-only -- '*PF-CLI-LOOP*' 与 '*PF-PLANNER-INTAKE*' 均无记录；git log --all -S'PF-CLI-LOOP-01' / -S'PF-PLANNER-INTAKE-01' 均无。PF-READY-01 的 history 只有 docs evidence/receipt，没有 task JSON。

## 2. 逐项原文与判定

### C4 — 旧 PF-READY-01「可解释的只读就绪查询」

- 旧夜间计划第 70 行（night-decision.md:70）：
  > | 18 | C4 PF-READY-01 | A3、B3、D2 | 冻结版本裁决、资源占用和等待时间 → 就绪三态及原因可回放，旧版裁决无法放行指定新版，无关任务可立即就绪。 |
- 旧任务包 objective（.../reassign-0704/C4/input/PF-READY-01.task.json）原文：
  > 提供 flow ready --why 的任务依赖、当前版本裁决、共享资源冲突、等待起点和缺证原因；公开纯投影合同。
- 同任务包 criteria 原文：C1「A/B 独立、C 只依赖 A；B 在 A 待审时可派，A 当前版本被接受后 C 可派且不等 B。对等待记录给观测时刻与依据。」C2「旧版本接受、环、缺依赖、端口/数据库/临界区冲突分别解释；无时间写 null；查询不会加锁、开进程、发通知或改文件。」C3「实际 diff 属于本包冻结写集；提交回执列 C1/C2 的命令、退出码、原件与未验证，提供可定位的修复前后版本和影响面回归。」
- 该 task JSON 的 preparation_status 为「待依赖/外部条件后编译」、authoring.seat=Astra、planning slice=C4。它是 C4 的旧任务定义原件副本；不是后来同名 E1。PF-ENV-ISO-01 只是其 parents 之一（BATCH-INDEX.json:431 附近）。同目录还有原始 authoring 与 §4 allowed 等字段。
- 现仓库交付件 docs/engineering/tasks/交付-PF-READY-01.md:1-10 与 docs/engineering/evidence/PF-READY-01/contract.md 的 flow ready --why --snapshot 是与该定义一致的替换实现材料（owner=replacement-c4-builder，status=DONE_WITH_UNVERIFIED）。旧状态只是「隔离技术通过（HANDOFF 基线，未重测）」；不是本轮正式验收。
- 结论：有定义（旧 task JSON 与 nightly requirement 都可引）；没有本轮正式验收。原计划目录路径缺文件，不能否认找到了同源副本。

### E2 — 旧 PF-ROUTE-HEALTH-01「冻结权重与显式渠道健康读数」

- 旧夜间计划第 65 行（night-decision.md:65）：
  > | 13 | E2 PF-ROUTE-HEALTH-01 | A2、C1 | 冻结身份来源与有依据的结束事件 → 认证、限额、异常、策略分别归因，未知保留原因，策略限制得到遵守。 |
- 旧任务包 objective 原文：
  > 复用 model explain、已有权重、scorecard、已验证 feedback；在允许的候选中生成可解释选择，区分限额、认证、超时、策略阻断与未知重置时间。
- 同任务包 criteria 原文：C1「同一冻结输入重复给出相同排序与理由；优先负责人显式席位，额度读数附来源和时刻，失败影响只在已授权策略内生效。」C2「未上报不推算余额；认证或安全阻断不得换渠道；投影不能自动学权重、改 models.json、扩大候选或把同后端不同壳计独立。」C3「实际 diff 属于本包冻结写集；提交回执列 C1/C2 的命令、退出码、原件与未验证，提供可定位的修复前后版本和影响面回归。」
- 该 task JSON 的 preparation_status 为「待依赖/外部条件后编译」、authoring.seat=Astra、planning slice=E2。现仓库 docs/engineering/tasks/交付-PF-ROUTE-HEALTH-01.md / evidence/...（owner=replacement-e2-builder）为同定义的替换实现；报告写「新增纯本地、无授权的 explainRouteHealth 建议视图。不接入 runner…」，证于 docs/engineering/evidence/PF-ROUTE-HEALTH-01/manifest.json。
- 不是 PF-ATTEMPT-OBS-01（那只是 E2 的旧父项 C1）、不是 PF-RUN-EVIDENCE-01、不是后来的 B2。
- 结论：有定义；没有本轮正式验收。

### E3 — 旧 PF-CLI-LOOP-01

- 旧夜间计划第 73 行（night-decision.md:73）：
  > | 21 | E3 PF-CLI-LOOP-01 | C3、C4、E1、E2 | 冻结一份已签发包、预算、处置与事件序列 → 有界推进一次收件、独审、退修闭环，重启不重复派单；进程退出、收件、机械检查、Sol 意见、Dot 接收五项分别取证。 |
- BATCH-INDEX.json:819-843 给出的 parents 为 PF-ROLE-REVISION-01、PF-READY-01、PF-AUTHOR-01B、PF-ROUTE-HEALTH-01；候选写集分别是 src/cli.ts、src/commands/managed-job.ts、src/core/managed-job.ts、src/core/job-journal.ts、tests/managed-loop.test.ts 等；task 写 packages/E/E3/PF-CLI-LOOP-01.task.json、book 写同名任务书，status 为「待依赖/外部条件后编译」。
- 找不到 PF-CLI-LOOP-01.task.json 或任务书：/private/tmp/pf-plan-20261215-0227/output/packages/E/E3 为空；限定搜 /Users/zhuzhaoqi/Documents/PF-Overnight-20261218、/private/tmp、当前仓库和 git 历史均无该 task JSON（也没有可引的完整 C1–C6 判据原文）。旧会话报告也只引上述同一行规划摘要。
- 结论：仅旧规划目标句+机读索引，正式任务定义原件缺失。不能拿前件或其它验收冒充 E3 的定义/通过；也不能从索引的路径建议当冻结合同。

### E4 — 旧 PF-PLANNER-INTAKE-01

- 旧夜间计划第 75 行（night-decision.md:75）：
  > | 23 | E4 PF-PLANNER-INTAKE-01 | E3、B4 | 准备需求、方案确认引用、批次和 fork 对照 → 由 Dot 点名可回退真实需求及预算，从负责人确认落盘的方案贯通，fork 保持主方案完整。 |
- BATCH-INDEX.json:865-888 的 parents 为 PF-CLI-LOOP-01、PF-TOKEN-02；cond 原文是「Dot 点名真实可回退需求和预算，具备负责人确认的落盘方案」。候选写集含 src/cli.ts、src/commands/planner.ts、src/core/planner.ts、docs/engineering/templates/PLANNER-STATE.md、tests/planner-intake.test.ts 等；task/book 路径是 packages/E/E4/PF-PLANNER-INTAKE-01.task.json / 同名书，均不存在。
- 找不到 PF-PLANNER-INTAKE-01.task.json 或任务书；旧 plan 目录 E/E4 为空，限定搜索与 git 历史均无。旧会话报告只引同一行规划摘要。
- 结论：仅旧规划目标句+外部条件+机读索引，正式任务定义原件缺失。不能拿 B4/E3 或其它验收冒充 E4 的定义/通过。

## 3. 复核要点

- wc -l / shasum 见上方各文件。
- 旧 plan 目录 find -type f | wc -l = 0；对 E3/E4 在限定目录按文件名搜索均无输出。
- 本检索不修改旧件，也不把旧状态改成正式验收。此前 e3e4-readiness-2026-12-23.md 中「C4/E2 缺定义、E3/E4 待定义」的笼统表达应以本文件更正：C4/E2 有旧完整定义（旧 task JSON 副本），E3/E4 只有旧规划目标句而无正式定义原件。
