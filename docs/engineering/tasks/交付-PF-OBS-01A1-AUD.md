---
title: 交付-PF-OBS-01A1-AUD
doc_type: delivery_receipt
status: AUDITED
owner: external-executor
last_verified: 2026-12-04
verified_against: 4cf5977
---

# 交付-PF-OBS-01A1-AUD · project-status.v1 独立审计

## Review conclusion

ACCEPTED — O1–O6 六条判据全部在固定版本（HEAD 4cf5977，src/tests 与 builder 交付版 dd03709 逐字节一致）上独立复跑并通过；发现 2 条 P2（均为流程留痕/既有工具约束，非本批功能缺陷）与 6 条 P3，无 P0/P1，无伪绿、无越界。

## 一句话结论

`flow project-status` 的契约面、隔离与只读不变量、投影事实语义、稳定性与黄金一致性、全量门禁与提交链均经独立复跑核实为真；唯一实质缺口是判据证据未归档（O*.md 悬空）与 `lesson add --from` 只捕获两条发现中的第一条，留待主会话补录。

## 判据复核

| 判据 | 结论 | 独立证据 | 命令与退出码 | 备注 |
|---|---|---|---|---|
| O1 CLI 契约 | 达成 | docs/engineering/evidence/PF-OBS-01A1-AUD/O1.md | dogfood `--root=. --json` exit 0；10 组非法参数全部 exit 2；栈 grep=0 | 信封含 schemaVersion/schema/asOf/snapshotId/projects/evidence/diagnostics/nextCursor/scan/ok；证据项九元组齐；人类摘要正常 |
| O2 隔离与只读 | 达成 | O2.md | 探针 /tmp/pfobs-aud-probe/probe.mjs exit 0；probe2/3/5 exit 0 | 同名隔离/realpath 并树/坏配置/坏 JSONL/超限/越界 symlink/000 目录全降级；树摘要+git status+.git/index 前后一致；哨兵零打开零提及；源码面打开点=白名单三类，零写调用 |
| O3 投影事实 | 达成 | O3.md | probe exit 0；本仓库 dogfood exit 0 | batch known/unknown 不猜；exit 0≠交付；旧行缺字段 unknown；attempt 分列；cost/tokens 恒 unknown 不为 0；run/attempt 去重+dup 诊断；回执/裁决各绑 verified_against（df834e2/de2edb8/d4db6bc 复现） |
| O4 稳定与未知 | 达成 | O4.md | npm run check exit 0（黄金字节用例）；双连跑 snapshotId 一致 | CLI↔golden 七组事实零漂移；unknown 均 value=null+reason；空枚举 known[]；截断/坏行 partial |
| O5 全量复跑与提交链 | 达成（带基线注记） | O5.md | check exit 0（685/685）；typecheck/docs:check exit 0；check-return@dd03709-clone exit 0 errors=0 warnings=1 | 同命令在当前 HEAD 4cf5977 exit 1——两条 CR-12 均点名本审计 setup 文件，非 builder 越界；D1/D2 全在 allowed、无 forbidden；无 origin/obs-a1 → 未 push；gate-latest.json 缺失 → 未跑 gate |
| O6 发现与保真 | 达成 | O6.md（发现表 AUD-F-01…08） | 沙箱 lesson add exit 0（仅捕获 1/2 条） | P2×2、P3×6 逐条给定位；已验证/未验证/不可验证分列；台账/golden/GEN 保真各自独立核对 |

## 独立复跑

- `npm run check` → exit 0：`tests 685 / pass 685 / fail 0`（typecheck 内含，另 docs:check exit 0）。
- `node src/cli.ts project-status --root=. --json` → exit 0；两次连跑 snapshotId `46dda12e4362cba3` 稳定、asOf 前移；32→33 任务包差一为本 AUD 任务包，属预期。
- check-return 红绿对：见 O5.md——红（当前 HEAD，exit 1，错误点名 AUD setup）→ 绿（clone@dd03709，exit 0 errors=0 warnings=1，与 builder 申报逐字吻合）。
- 隔离/投影/稳定探针：/tmp 自建夹具 ~40 项断言全 PASS（首组 4 项 FAIL 经定位均为审计方探针窗口错误，修正后复跑通过；源码零改动）。
- 提交链：`git show --stat eae3c41 / dd03709 / 4cf5977` 逐文件对照 builder 任务包 allowed/forbidden。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01A1-AUD.md`
- `docs/engineering/evidence/PF-OBS-01A1-AUD/O1.md`
- `docs/engineering/evidence/PF-OBS-01A1-AUD/O2.md`
- `docs/engineering/evidence/PF-OBS-01A1-AUD/O3.md`
- `docs/engineering/evidence/PF-OBS-01A1-AUD/O4.md`
- `docs/engineering/evidence/PF-OBS-01A1-AUD/O5.md`
- `docs/engineering/evidence/PF-OBS-01A1-AUD/O6.md`
- `docs/engineering/experience/GEN-PF-OBS-01A1-AUD.md`

## 验证证据

红→绿对（先红后绿，真实复现，两条；下列 exit 1 输出均先于 exit 0 记录）：

1. **check-return 版本钉扎**：
   - 红：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01A1.task.json --receipt=docs/engineering/tasks/交付-PF-OBS-01A1.md --base=587f891` 在 HEAD 4cf5977 → **exit 1**，`errors=2 warnings=1`，两条错误为 CR-12 点名 `PF-OBS-01A1-AUD.task.json`、`任务书-PF-OBS-01A1-AUD.md`（本审计 setup 提交 4cf5977 引入）。
   - 绿：`git clone --no-hardlinks … && git checkout dd03709` 后在克隆内执行同命令 → **exit 0**，`errors=0 warnings=1`（CR-12 回执自指告警，与 builder #6 一致）。结论：builder 申报在其交付版为真；当前 HEAD 失败为批次基线规则预期噪声。
2. **只读不变量窗口**：
   - 红：probe.mjs → exit 1（`O2 workspace byte-identical`、`O4 snapshotId stable`、`O2 run-duplicate-dropped` 等 4 FAIL；定位为审计方把 chmod 恢复/双跑夹进变更窗口、wt2 未快进台账提交）。
   - 绿：probe2.mjs / probe3.mjs 修正窗口与分支后 → exit 0（树摘要/git status/.git/index 前后一致；snapshotId 连跑一致；共享 blob 跨树计一次 + dup 诊断；分叉后各树 HEAD/ref 保留）。被审计代码全程未改。

## 发现

- P0/P1：**无**。
- P2 AUD-F-01：builder criteria 证据指针 `O1.md…O5.md` 未归档（evidence 目录零 PF-OBS-01A1 条目），交付流程第 7 步未完成——但回执内嵌命令输出已逐项独立复跑为真，非伪绿；由主会话补 `evidence add` 或修正指针。
- P2 AUD-F-02：`lesson add --from` 单块设计（src/core/lesson.ts:145-151），两条六字段发现只捕获第一条（沙箱实测仅 OP-001）；GEN-2（realpath 分组键）需主会话显式补录。属既有工具约束，非本批缺陷。
- P3 AUD-F-03…08：台账时长委托不可验证；"9 份"计数误差（实测 10）；statSync 跟随 symlink（commands:410，元数据级）；诊断码复用/未用枚举（core:562）；重叠根重复身份（两形态实测）；分页不覆盖 evidence/diagnostics。明细与定位见 O6.md 发现表。

## 未验证

- **系统调用级打开取证**（macOS 无 strace/dtrace 权限）：沿用白名单构造 + 000 哨兵 + 源码打开点枚举三重间接证明；真实只读挂载演练未做——由主会话/后续批次（PF-OBS-01 §四 A1 矩阵项）补。
- **builder 首跑红原始输出**（交付 #1/#2）：历史时点不可复现；其不变量已由本审计独立再推导（非采信自述）。
- **派单预算实际时长**：本 worktree 与主仓库均无 agent-runs.jsonl，`flow runs` 为空；需 lead 以宿主会话记录核对。
- **跨平台 / 真实多项目工作区 / 并发半行**：仅 macOS arm64 + Node 24.14.1 合成夹具与单项目 dogfood；Linux/Windows、真实多项目、扫描中追加台账未覆盖——留给后续批次。
- `lesson add` 对 GEN-PF-OBS-01A1-AUD.md 的捕获未演练（其章节结构非 `## 本次发现`，预期不匹配；正式捕获与 promote 属主会话步骤）。

## 自决记录

- AUD 自身 check-return 的 base 取 **4cf5977**（本任务包所在 setup 提交），按红线而非 builder 的 587f891；builder 申报的复核则钉扎在其交付版 dd03709 的克隆上进行，避免向本仓库 .git 写入 worktree 元数据。
- 探针全部落 /tmp（含 FLOW_HOME=/tmp 沙箱跑 lesson add），仓库内仅写允许路径 8 个文件；全部产物按派单要求保持未提交。
- 首组探针 4 项 FAIL 先做归因（审计方窗口纪律），未据此误判被审计件，也未改被审计代码使其通过。
- 结论定为 ACCEPTED 而非带修复的 CHANGES_REQUESTED：两条 P2 均是验收阶段流程动作（补归档/补录），不构成对本批代码事实性的否定。

## 需要决定

- needs: lead
- blocking: false
- question: AUD-F-01/F-02 两条 P2（判据证据未归档、lesson add 单块捕获致 GEN-2 丢失）要求 builder 返工，还是主会话验收阶段直接补 evidence add 与台账补录？
- options: 主会话补录归档后按 ACCEPTED 验收；或退回 builder 补交证据并重出回执。
- recommendation: 主会话补录即可——两缺口均为流程留痕，被审事实已独立复跑为真，不构成返工。
- consequence: 维持 ACCEPTED 结论；补录动作写入本批验收记录与经验台账。

## 需要人工复核

- 主会话是否按 AUD-F-01 在验收记录前补跑 `evidence add`，或将 PF-OBS-01A1 判据指针改为回执内锚点。
- 主会话按 AUD-F-02 对 builder 第二条 GEN 提案显式补录台账（`lesson add` 无法从现回执捕获第二块）；连同本回执第一条发现一并走 `lesson add`/promote 决定。
- builder 自决第 1 条（裁决 token 启发式作为 v1 口径）是否核准——本审计复跑显示 dogfood 提取与回执一致，但口径冻结属 lead 决定。
- gate 由主会话另行 `--yes` 执行；本审计未跑 gate，未对其结果做任何推断。

## 经验系统交付检查

- **采纳 LESSON-GEN-003（独立复核实际结果，hit: kit/06-通用经验）**：效果实证——未采信自述逐条复跑，捕获了计数误差（9→10）、台账不可验证、lesson add 半捕获与 evidence 未归档四处仅看"685 全绿"会漏掉的问题；结论全部落在独立输出上。
- 未采纳：无（任务包 candidates 仅此一条，已用）。
- 新增：一条见 `## 本次发现` 与 `docs/engineering/experience/GEN-PF-OBS-01A1-AUD.md`（已脱敏，PROPOSED，待主会话 lesson add/promote）。

## 本次发现

- 触发信号：审计用自造夹具做运行前后逐字节对比，夹具构造含特权操作（chmod 恢复、worktree/commit 变更）
- 一句话结论：前后对比只能夹住被测只读执行本身，审计方自身状态恢复放进比对窗口会伪造"被测件写库"假阴性；先归因探针再归因被测件
- 证据：本审计首组探针 4 FAIL（窗口内 chmod/未快进分支），probe2/3 修正窗口顺序后同一未改动被测件全 PASS
- 适用范围：任何以自造夹具做前后快照对比的只读/幂等/缓存稳定性验证
- 失效条件：测量改在文件系统原子快照（overlay/CoW 副本）上进行时不再依赖窗口纪律
- 复核日期：2027-03-04
