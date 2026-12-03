# PF-ROUTING-02C-IMPL 裁决

- 裁决：ACCEPTED
- 裁决人：lead
- 日期：2026-12-04
- verified_against：332b2d26a79a6ec87f3def91616ef9a307afaf3d
- audit_receipt_commit：d9e74813934e1c4ada823c6571d880e505f25020
- audit_against：95605795c7c0e3539f95f1ab467758b57f758b98
- delivery：D1 aded4d27da3448a4af2bfdbce28e17a4ad680883，D2 332b2d2
- 依据：docs/engineering/tasks/交付-PF-ROUTING-02C-IMPL-AUD.md（status AUDITED，结论 ACCEPTED）

## 结论

02C0 冻结策略 v1 的纯评分器成立。审计先独立手推并以独立评分器重算金本（29 查询/39 行/593 项比对 0 失配），再逐位核对实现（564 项 0 失配）；+7/+2/分差 4→64.17%（43/120+77/120）手算成立；M3/M4 场景逐项复现；先红后绿在 setup 3041457 与 D1 独立复现，负零与 1-ulp 结合序确为真实缺陷；D2 快照 check-return 0 errors、定向 4/4、全量 695/695、契约 blob 与白名单合规。无 P0/P1，P2×1、P3×3。裁决 ACCEPTED，合并 delivery 与 audit。

## 判据与处置

| 判据 | 结论 | 处置 |
|---|---|---|
| C1 金本复算 | 通过：独立评分器 593 项 0 失配，先于实现输出 | 接受 |
| C2 公式锚点 | 通过：+7/+2、64.17%、0.85/0.15、固定保序 | 接受 |
| C3 窗口/身份/归因 | 通过：30 天闭区间、最近五任务、四重隔离、quota/auth 中立 | 接受 |
| C4 先红后绿与缺陷 | 通过：setup 红、D1 绿；负零与 1-ulp 修复真实 | 接受 |
| C5 交付链 | 通过：D1 2 路径、D2 7 路径、9 路径 ⊆ allowed、695/695、check-return 0/1 | 接受 |

## 决定

- F-AUD-01（P2，src/core/routing-policy-v1.ts:411-429；多条 lead 已核实裁决无 supersedes 时求和）：C-JOIN 前必须落定语义。本裁决采用「以可证时间最新者为准，不求和」；同一 attempt 多条裁决且无 supersedes 链接时，取最新 adjudicatedAt/knownAt，若时间并列或不可证则记 conflict/unknown，不得静默相加。C-JOIN 必须补夹具并写明政策。
- F-AUD-02（P3，ACCEPTED +4 也受 hasValidDelivery 闸门）：确认意图为「ACCEPTED 仅在有效交付时计 +4」，在 policy 明文注释并补夹具。
- F-AUD-03（P3，未知 outcome 静默 0、非法 recordedAt NaN→0）：C-JOIN 边界做词表与日期校验，或输出具名未知诊断，不得静默归零。
- F-AUD-04（P3，query.asOf 覆盖而 knownAt 缺省时仍取 clock.asOf；注记比对为声明键口径）：在 policy/实现注释中写明默认规则与比对口径。

## 未验证

真实事件映射、C-JOIN 自适应与归因、跨平台；正式 gate 未执行。F-AUD-01 未落定前 C-JOIN 不得接真实事件。
