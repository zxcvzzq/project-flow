---
title: 交付-PF-OBS-01A3-AUD2
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (external-executor, claude-ro/qwen4-max)
last_verified: 2026-12-04
verified_against: 3d084efa51183b5f2bdaff9ce607b32775f86975
---

# 交付-PF-OBS-01A3-AUD2 · A3 系列（FOLLOWUP + F2）总验收独立审计

## Review conclusion

ACCEPTED — A1–A7 全部以自建夹具/独立快照复跑证实：latest 日期选主（模块 18/18 + CLI 10/10，交叉序先红后绿）、freshness unknown/null 形状与适配器 8 形封闭（16/16+2/2）、evidence 一层递归与 132→144 基线精确复现（23/23）、真实规模 602 探针/5005 status 行 cap 诊断（8/8，改前码静默 current 红 exit 1）、3d084ef 质量门 899/899/0 与两批 check-return errors=0、交付边界 13/13、回归对照 5/5。无 P0/P1/P2；仅 1 项 P3 精确化注记。裁决权在 lead。

## 一句话结论

回执声明与仓库事实逐项相符，四个语义面 + 双形态 + 交付链全部独立复现，建议 ACCEPTED。

## 逐条判据（Criterion coverage）

| 判据 | 结论 | 证据 |
|---|---|---|
| A1 | 达成：自建交叉夹具 sha(NEW)>sha(OLD) 而日期 NEW>OLD，新码选 NEW（known/DONE，lastVerified=2026-12-02）；tie/undated 具名诊断且 sha256=null 不绑定；文件名日期 CLI 真实生效；模块+CLI 双入口；改前码绑 OLD 红 exit 1 | evidence/PF-OBS-01A3-AUD2/A1.md、raw/A1-module-green.txt（18/18 exit 0）、raw/A1-cli-green.txt（10/10 exit 0）、raw/A1-cli-red.txt（exit 1，7 FAIL） |
| A2 | 达成：unknown→state=unknown/value=null reason 保留；current/expired→known+实际字符串零降级；适配器仅 known 透值，8 形合成扫描（含旧形 known/'unknown'、conflict、partial、known/null、缺失）全映射字符串 unknown 无 null；D6 场景与历史合成 Fact（plugin:416）独立复现一致 | A2.md、raw/A2-green.txt（16/16 exit 0）、raw/A2-historical.txt（2/2 exit 0） |
| A3 | 达成：一层 .md 入 documents[]（evidence 类）；二层/隐藏/符号链接/台账名排除（symlink-skipped count=4）；共享 200 预算真实截断可见 scan-doc-cap；c662687 基线改前 132→改后 144（+12 全为一层条目，removed=0，diagnostics 逐项一致）；当前树 413 id 全唯一、evidence 恰 200、25 组跨目录同名共存 | A3.md、raw/A3-green.txt（23/23 exit 0） |
| A4 | 达成：**生产默认 cap（非内部缝）**真实触发：602 探针项→git-probe-cap count=2 + truncated + 未探路径 unknown；5005 untracked→git-status-cap count=5005 + 前置 current 的 plan 降级 unknown/null；改前码同夹具静默 known/current（红 exit 1，6 FAIL） | A4.md、raw/A4-green.txt（8/8 exit 0）、raw/A4-red.txt（exit 1） |
| A5 | 达成：3d084ef 克隆内实跑 typecheck exit 0、node --test tests/*.test.ts 899/899/fail 0/skipped 0 exit 0、docs:check exit 0；3b75dda 克隆 check-return base 1fced07 与 3d084ef 克隆 base 6ac1ea0 均 exit 0/errors=0/warnings=1（回执自声明结构性提示）；未复用 builder 日志 | A5.md、raw/A5-typecheck.txt、raw/A5-full-check.txt、raw/A5-docs-check.txt、raw/A5-check-return-followup.txt、raw/A5-check-return-f2.txt |
| A6 | 达成：D1/D2=4fc4060/3b75dda/fdb657e/3d084ef 链序与文件数（12/21/7/19）逐一 ⊆ allowed、forbidden 零命中；FOLLOWUP 回执 DONE_WITH_UNVERIFIED+结案注记点名 F2；2b30544 悬挂（非 HEAD 祖先、parent=4fc4060、同标题）、实际 base=6ac1ea0；历史 A3/A3-FIX 证据与台账 diff 为空；无远端分支含批次提交（origin/main=bca8e90）；gate-latest.json 工作区与 D2 树均缺失 | A6.md、raw/A6-green.txt（13/13 exit 0） |
| A7 | 达成：非 ASCII 脏/全 CJK 未跟踪 unknown（quotepath 默认 true）；rename -z 原始 NUL 目标在前、RENNEW unknown/RENOLD 不投影；字面箭头完整路径 unknown 无幻影；legacy alias/坏时间具名 unknown；与 637d7f1 独立对照：干净非 ASCII/干净 ASCII/纯 ASCII 脏计划三处默认一致，分歧精确限于非 ASCII 脏路径 | A7.md、raw/A7-green.txt（11/11 exit 0）、raw/A7-compare.txt（5/5 exit 0）、raw/A7-prefix.txt（改前码负面对照 exit 1） |

## 验证证据（先红后绿）

同一审计脚本、同一夹具形状，改前码（1fced07 git archive 独立副本）→ 新码：

- 红 1（A4 status cap）：`node scripts/a4.mjs /tmp/pf-aud2/old-followup/src/cli.ts old` → **exit 1**，
  `CHECK A4.statuscap-conservative-unknown-never-current: FAIL (known/current reason=null)`、
  `git-status-cap … FAIL (missing)`、`probecap-truncated-true FAIL`（6 FAIL，raw/A4-red.txt）。
- 绿 1（同命令换新码）：`node scripts/a4.mjs <本仓>/src/cli.ts new` → **exit 0**，
  `git-status-cap count=5005`、plan `unknown/null reason=git status output exceeded the line cap…`（8/8，raw/A4-green.txt）。
- 红 2（A1 交叉序）：旧码 CLI → **exit 1**，latest 绑定最小 sha 的 OLD（lastVerified=2026-11-30），tie/undated 诊断缺失（raw/A1-cli-red.txt）。
- 绿 2：新码同夹具 → **exit 0**，latest=NEW（sha=f581d488…，2026-12-02），tie/undated 具名+空绑定（raw/A1-cli-green.txt）。
- 质量门与 check-return 实跑输出见 A5.md 表（全部 exit 0）。
- 本回执自检：`node src/cli.ts check-return --task=docs/engineering/tasks/PF-OBS-01A3-AUD2.task.json --receipt=docs/engineering/tasks/交付-PF-OBS-01A3-AUD2.md --base=HEAD --json`
  → **exit 0，errors=0，warnings=1**（唯一 warning 为 CR-12 回执自声明结构性提示，与 A3/A3-FIX/FOLLOWUP/F2 同口径；
  原文 raw/AUD2-self-check-return.txt）。自检首轮曾 exit 1（漏写 ## 变更文件、需要决定段格式），补齐后绿——审计侧自纠，非交付缺陷。
- 环境：macOS、git 2.34.0、Node v24.14.1；夹具/克隆全部在 /tmp/pf-aud2，本仓产品/测试/插件/历史证据零写入。
  探针脚本与原始输出随证据归档（raw/scripts/ 可复跑；archive/clone 重建命令记录于 A3/A5）。

## Findings

无 P0/P1/P2。

## 发现分级

- P3（精确化注记，无需改代码）：2b30544 与 3b75dda 树差 4 文件（D2 后复跑增补），系 amend/rebase 前身而非逐字节同树「旧位」；F6.md 谱系表述成立，详见 A6.md。
- 审计过程注记（审计侧，非交付缺陷，均已在证据如实记录）：A2 stub projectId 笔误、A3 非 git 夹具 reason 断言、A7「ASCII 对照」命名（交付- 前缀非 ASCII）三处审计脚本自纠；node_modules 软链污染克隆 check-return，移除后重放 0 errors（A5.md）。

## 变更文件

- `docs/engineering/tasks/交付-PF-OBS-01A3-AUD2.md`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/A1.md`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/A2.md`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/A3.md`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/A4.md`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/A5.md`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/A6.md`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/A7.md`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A1-cli-green.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A1-cli-red.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A1-module-green.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A2-green.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A2-historical.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A3-green.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A4-green.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A4-red.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A5-check-return-f2.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A5-check-return-followup.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A5-docs-check.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A5-full-check.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A5-typecheck.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A6-green.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A7-compare.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/AUD2-self-check-return.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A7-green.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/A7-prefix.txt`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a1-cli.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a1-module.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a2-extra.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a2.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a3.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a4.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a6.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a7-compare.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/a7.mjs`
- `docs/engineering/evidence/PF-OBS-01A3-AUD2/raw/scripts/lib.mjs`

## 需要决定

无

## 未验证

1. DSH 宿主 GUI 对 detail 视图 unknown 字符串与新增 evidence 条目的渲染（M4/A4 口径，本审计未重启宿主）——主会话/A4 批。
2. Windows/Linux 与其他 git 版本的 -z/quotepath/rename 字段顺序（本机 macOS + git 2.34.0）——后续批。
3. 真实超大仓（数万文件/多 worktree）端到端 cap 演练：本审计已在夹具规模真实触发生产默认（602/5005），超大仓未跑——后续观测批。
4. MCP 宿主客户端对信封新形状（latestReceipts[].sha256=null、freshness unknown/null、新诊断码）的加载——沿 DSH-INT 口径。
5. 浅克隆/ref/tag 展开等历史未验证面沿 A3 口径未扩。
6. 远端「无 push」仅能就本地 remote refs 取证，不能穷尽证明远端状态。
7. 正式 gate、审查包重生成、批次验收记录与最终合并裁决——属主会话，本审计未跑 gate、未 commit（auditor 只读边界优先于 delivery.requireCommit）。

## 经验系统交付检查

- 采用 L-002（判据收敛到接受 unknown 的共享纯函数）：审计证实 decideDocumentFreshness/factUnknown 单点判定，CLI/MCP/golden/适配器同源；适配器只按 state 映射不复制判定，8 形封闭扫描无分叉。
- 不采用：无（candidates 仅 L-002）。
- 新增：无新增（消费者盘点教训已由 GEN-PF-OBS-01A3-FOLLOWUP 提案承载，本审计为其验证闭环；未动台账与 docs/kit）。

## 本次发现

无新增经验

## 自决记录

- verified_against 取被验证快照 3d084ef 全 SHA（避免前轮 P3 元数据注记）；探针在工作区 HEAD fcf44b3 执行，已验证其产品树与 3d084ef 逐字节一致（diff 为空），质量门在 3d084ef 克隆内实跑。
- 变更文件按前轮 A3-FIX-AUD 已被接受的惯例列回执+证据+raw+脚本（全部 ⊆ allowed）：派单硬检查 9「仅列回执」与 CR-12（实际变更 ⊆ 声明）在必须落盘证据文件时互斥，从 CR-12 与前轮惯例。
- 不 commit/push/gate（auditor 只读）；requireCommit 的收口提交留主会话。
- 三处审计脚本自纠与克隆软链污染均如实记录于对应证据，不静默重跑覆盖结论。

## 需要人工复核

- lead 最终验收裁决与批次验收记录；主会话在最终 HEAD 复跑正式 gate 并重生成审查包后收口。
- 本回执与证据的收口提交（auditor 未 commit）。
- GEN-PF-OBS-01A3-FOLLOWUP 提案的 promote 裁决（kit owner，前批遗留）。
- P3 精确化注记（2b30544 谱系表述）确认无需簿记更正。

## 建议

- 建议 ACCEPTED 并按批次验收记录收口 A3 系列（FOLLOWUP 悬置 P2 已由 F2 闭合，本审计独立证实）。
- 后续观测批在真实大仓演练 cap 诊断；历史材料 expired 收敛另批处理（沿 FOLLOWUP 建议）。
