---
title: 审查 · PF-OBS-01A3 FOLLOWUP/F2 与独立审计 AUD2
doc_type: review
status: ACCEPTED
owner: lead
last_verified: 2026-12-04
verified_against: 3d084efa51183b5f2bdaff9ce607b32775f86975
risk: L2
audit_receipt_commit: 2be124bd36ccf7839fadd19142520631912bff9d
audit_against: fcf44b3ce3749bb6fb176dc6b354a35fb4ec4abe
---

# 审查 · PF-OBS-01A3 FOLLOWUP/F2 与独立审计 AUD2

## 结论

ACCEPTED。A3 系列（FOLLOWUP + F2）与独立审计 AUD2 一并接受；A3 审计遗留的 latest 口径、freshness unknown 形状、evidence 递归、两个容量诊断全部闭合。无 P0/P1/P2；仅 1 项 P3 精确化注记，不阻断。

## 交付与审计绑定

- FOLLOWUP：D1 `4fc4060`，D2 `3b75dda`，setup `1fced07`。
- F2：D1 `fdb657e`，D2 `3d084ef`，setup `6ac1ea0`。
- 审计：setup `fcf44b3`，审计提交 `2be124b`；回执 docs/engineering/tasks/交付-PF-OBS-01A3-AUD2.md；结论 ACCEPTED。
- 任务包 PF-OBS-01A3-AUD2 的 repo.head 为 `3d084ef`；审计对 D2 快照与两批 check-return 独立复跑。

## 判据

| 判据 | 结论 |
|---|---|
| A1 latest 只按可证日期 | 达成：交叉序夹具中 sha 序与日期序相反时选日期更新者；tie/undated 具名且不绑定；模块 18/18、CLI 10/10；旧码红 7 FAIL。 |
| A2 freshness unknown 形状 | 达成：unknown → state=unknown/value=null 且 reason 保留；current/expired 保持 known+字符串；适配器 8 形扫描全映射字符串 unknown、无 null；D6 与历史合成 Fact 一致。 |
| A3 evidence 递归一层 | 达成：132→144（+12）精确复现；二层/隐藏/符号链接/台账名排除；当前树 413 个 id 全唯一、evidence 恰 200、25 组跨目录同名共存。 |
| A4 容量诊断 | 达成：生产默认 cap 真实触发 602 探针与 5005 行 status；scan.truncated/statusTruncated 与聚合诊断可见，相关 freshness 保守 unknown；旧码静默 current 红 6 FAIL。 |
| A5 质量门 | 达成：3d084ef 克隆 typecheck 0、899/899/0、docs:check 0；FOLLOWUP 与 F2 的 check-return 均 exit 0/errors=0/warnings=1。 |
| A6 边界与簿记 | 达成：四提交文件数 12/21/7/19 全在 allowed；历史证据/台账零改动；2b30544 为 amend 前身、实际 base=6ac1ea0；无 push、无正式 gate。 |
| A7 回归 | 达成：非 ASCII 脏/未跟踪 unknown、rename 取目标、字面箭头不误判、未知 alias/坏时间具名；与旧码对照分歧仅限预期面。 |

## 决定

1. A3 系列接受并合并；A3 审计原 F1–F7 遗留项全部视为关闭，不再单列后续包。
2. P3 注记：`2b30544` 与 `3b75dda` 相差 4 文件（D2 后复跑增补），是 amend 前身而非逐字节同树；F6.md 谱系表述成立，不要求改写历史。
3. 不改变 A3-FIX 的既有 P3 残余（push/doctor/gate/review/handoff 仍用行式 porcelain）与 A4-F06 越界 offset 游标；如需处理另开批次。
4. 本裁决不执行正式 gate；A3 的验收证据到此封存。

## 未验证

- DSH 宿主 detail 渲染、MCP 信封宿主缓存。
- Windows/Linux 与不同 git 版本；真实旧快照重放。
- cap 真实规模触发之外的极端组合；正式 gate。
