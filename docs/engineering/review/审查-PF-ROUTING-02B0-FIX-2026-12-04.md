# PF-ROUTING-02B0-FIX 裁决

- 裁决：ACCEPTED
- 裁决人：lead
- 日期：2026-12-04
- verified_against：20858e5
- audit_receipt_commit：20858e5
- audit_against：c8a68fe
- delivery：修复分支 c7e1504（D1 947afea、D2 c7e1504），原始 02B0 交付 2360ab3

## 结论

独立审计 A1–A9 全部通过：审计自建复算器（不采信 builder replay）独立重算 12 场景，与 expected 逐字段一致；F1–F7 全部收敛，终态/计数与基线逐项相同；D1/D2 零越界；npm run check 691/691；check-return 以 3db429a 为 base exit 0/errors=0/warnings=1。P0/P1/P2 无，仅 2 项 P3。

02B0 修复只冻结契约/夹具/证据，不含 supervisor 实现；真实 supervisor、时钟/进程组、worktree 冻结、DSH 通知/ACK、权威台账 CAS 与正式 gate 均未验证，归 JOB/ACK 实现包与主会话。

## 判据

| 判据 | 结论 | 依据 |
|---|---|---|
| A1 冻结事件 | PASS | S5 confirmed reap→冻结→停车；11 键齐备；删冻结反例 exit 1 |
| A2 六类 | PASS | failure 仅六类/null；timeout/takeover 越界值消失；S5/S7 failure=null |
| A3 时间锚定 | PASS | 软/硬截止、a2、上限、窗口手算全对；2min 差异三处明示 |
| A4 S8 六字段 | PASS | 六字段存在且值可解释；缺字段反例 exit 1 |
| A5 顺序 | PASS | 自然退出→撤权→冻结→交接→启动 2；违序反例 exit 1 |
| A6 预算 | PASS | 30+15+15=60，上限 T0+60；旧错标公式反例被拒 |
| A7 计数/CAS | PASS | S0 派单 1/启动 0；S10 ACK=2 含 no-op；CAS 边界明文；12 场景一致 |
| A8 交付链 | PASS | JSON 4/4；12/12；D1=3/D2=15 全 allowed；check-return 0/0；691/691 |
| A9 回执真实性 | PASS | F1–F8 与独立取证一致；六个 SHA 相符；封存 D2 tree 与 c7e1504 相同 |

## 发现

- P3-1：审计任务包 A6 判据沿用旧错标公式措辞（30+15(a1)+15(a2 剩余)）；修复版夹具归属正确，派单文本瑕疵，后续更正。
- P3-2：FIX 回执未记录实际执行器模型/会话，flow runs --task 无行；按 AGENTS.md 由 lead 在批次记录补齐执行归属。
- 独立审计自建复算器初版对 S4 两处误报，按 contract §2/§5 修正后固化；未把工具误报写成被审对象缺陷。

## 后续

1. 接收 02B0 修复，合并入 PF main；JOB/ACK 实现包可消费修复版三件套，回滚点 2360ab3。
2. 真实 supervisor/时钟/通知/台账 CAS 由后续实现包与正式门禁覆盖；本批不声称 02B0 已实现。
3. P3-1/P3-2 记非阻断残余。
