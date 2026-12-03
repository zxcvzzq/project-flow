# AUD-A4 · 归因独立复核

| 项 | 独立结果 | expected | 判定 |
|---|---|---|---|
| quota/auth/平台/需求变化/外部阻断中立 | neutral 五尝试各 0，T=0 占样本 | [0,0,0,0,0] | 成立 |
| 外因冲销 | external-extension：11-21 临时 −2；11-26 extendedOk+extensionCause=external → 冲销 +2，D=0；knownAt=11-24 时 extendedOk 不可见 → D=−2 | dComponents extensionProvisional=−2, externalOffset=2 | 成立 |
| 误报 | false-root falsePositive −1（auditor-before R=4−1−6=−3） | rComponents negativeByRoot false-root:−1 | 成立 |
| 判据内漏检 | product-root miss 三旗标全真 → −6；later（laterRequirement，三旗标 false）→ 0 | 同 | 成立 |
| 后加需求 | later 不扣分；correct-miss 改判后 inPreRegisteredCriteria=false → 漏检失效 | 同 | 成立 |
| 重复 rootCause | block-1-redelivery 同根去重；正向 2+2+1=5 封顶 4 | positiveRaw=5, positiveCapped=4 | 成立 |
| pending | disputed state=pending → 0 | 不入 rComponents | 成立 |
| supersedes 撤销 | revoke-false（11-28，lead）使 false-root 失效：T_c 2→3，P_c 0.641667→0.673403 | 同 | 成立 |
| supersedes 更正 | correct-miss（11-29，lead）替换 product-root：R=4，raw 9→T=8，P_c 0.797312 | 同 | 成立 |
| 更正前后分数与概率 | builder H_a 3→−1→−1；auditor T_c 2→3→8；概率 67.34%→53.67%→53.67% / 64.17%→67.34%→79.73% | 逐项一致 | 成立 |
| 按原任务日期选窗 | old-task originalTaskAt=11-03T23:59:59.999 恒在窗外；11-29 更正不刷新样本；builder-corrected 与 builder-before 完全相同 | excluded old-task: originalTaskAt_before_window_even_if_corrected | 成立 |
| 自评不生效 | self-claim（builder defect by=subject）、self-finding、self-replace（subject 越权更正 false-root）均无效；脚本 invalidCorrections 记录 M4/attrib-main/self-replace | 分值不受影响 | 成立 |
| 双身份分挂 | product-root 缺陷记 builder Q −6，同根漏检凭独立审计证据记 auditor R −6，互不混用 | 两行 attrib-main 分属 builder/pool 与 auditor/audit-pool | 成立 |

证据：recompute-run1.json M4 节（含 notes/invalidCorrections）、compare.txt、hand-calc.md M4 节。
结论：A4 成立。
