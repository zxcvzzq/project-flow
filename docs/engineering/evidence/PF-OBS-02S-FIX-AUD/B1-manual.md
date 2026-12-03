# B1 独立手算（先于读取 expected.json 落盘）

- 审计人：auditor 子会话（external-executor, claude-ro / qwen4-max）
- 时间：2026-12-04；仓库 HEAD：ac7d5fee236b9155ee18fe818ecf63773ac09ccd（任务书 verified_against 7a979b8，setup 提交 ac7d5fe 仅含本审计任务包/任务书）
- 输入：仅 `tests/fixtures/scorecard/events.json`（sha256 `e07ac72b6dfc16cd13b0b0200c1652dd54aa99229c7266e166989698ffdfd292`，见 raw/events-sha256.txt）+ 契约 §三–§八/§十二。
- 方法：人工逐条枚举 events.json（Read 全文 177 行），按契约口径手推分子/分母/排除/未知；**未运行 builder recompute、未读 expected.json、未读 M3.md**。落盘本文件后才做对照（对照见 B1-compare.md）。
- 窗口 [2026-11-04T00:00Z, 2026-12-04T00:00Z)，asOf=2026-12-04T00:00Z；左闭右开：r-b14(at==from) 计入，r-b16(at==to)、r-b00(11-03T23:59:59) 超窗。

## 1. MC-B1（builder|claude|synth-a|high）

窗内 attempt 枚举（15）：r-b01,r-b02,r-b03a1,r-b03a2,r-b04,r-b05,r-b06,r-b07,r-b08,r-b09,r-b10a1,r-b11a1,r-b11a2,r-b12,r-b14。
窗内逻辑任务（13）：T-B01…T-B12（除 B10 的 a2 属 MC-B2）+ T-B14；T-B00/T-B16 超窗。

### delivery_rate
- 分子（delivered:true 可核实）：T-B01,B02,B03(a2),B05,B06,B07,B08,B12,B14 = **9**
- 分母（交付事实可判）：9 + T-B04（exit0 但 deliveryFailure:missing_receipt，终态失败标注入分母不入分子）= **10** → **0.9**
- T-B10：a1 failure=quota reassignedTo MC-B2 → excluded `reassigned_quota`（本卡不计失败；a2 归 MC-B2）
- T-B09：running（exitCode null）→ nUnknown
- T-B11：a1/a2 均 exit1 终态、无 delivered:true、无 deliveryFailure、无裁决 → 按 §五终态规则/§十二-1 交付事实未可判 → nUnknown（不入分母、不进 excludedByReason）
- nUnknown=2，unknownSampleRefs=["T-B09","T-B11"]；nEligible=10，nKnown=10
- rankingEligible：den 10 ≥ 10 → true

### first_pass_rate
- 有首次独立裁决的工单（跨树去重后）：T-B01(ACC),T-B02(CR),T-B03(ACC),T-B07(ACC，ADJ-B07-1DUP@wt-w2 同 blob-77aa 去重),T-B08(ACC),T-B12(CR),T-B14(ACC) = 分母 **7**
- 首次 ACCEPTED：B01,B03,B07,B08,B14 = **5** → **5/7 ≈ 0.7143**
- T-B10 的裁决 ADJ-B10-1 属 BETA 批且任务已重派 → 本卡 excluded reassigned_quota（与 delivery 同口径；此归属是我按冻结值 5/7 反推的口径假设，对照时重点核对）
- 无裁决 → nUnknown=5：T-B04,B05,B06,B09,B11（unknownSampleRefs 同）
- excludedByReason：reassigned_quota(T-B10)、cross_tree_duplicate(ADJ-B07-1DUP)；超窗样本是否另列 out_of_window 待对照

### 其余指标
- rework_rounds = 3（RW-B02-1,RW-B12-1,RW-B12-2 均 audit_sendback）；excluded：manual_resume(RW-B08-RES) 1、quota_substitute(RW-B10-Q) 1；denominator null
- confirmed_findings：p0=1(F-P0A)；p1=2(F-P1A,F-P1B)；p2=1(F-P2A；F-P2B 同 dedupKey d120000|RC-P2A|M3 → duplicate_root_cause)；excluded：retracted(F-P2C) 1、dismissed(F-P2D) 1、duplicate_root_cause(F-P2B) 1
- timeout_rate = 1/15 ≈ 0.0667（OBS-TO1 受管核实，挂 r-b11a1）
- quota_rate = 1/15 ≈ 0.0667（r-b10a1 failure=quota）
- cost：USD actual 1.2（r-b05 有凭据）state=partial（r-b14 amount null/cred false → nUnknown 1，unknownSampleRefs=["r-b14"]，nEligible 2/nKnown 1）；CNY actual 8.5（r-b07）known 1/1；两币种分列 → diagnostics multi_currency_not_aggregated
- tokens：in 59000 / out 18000 / total 77000（30000+20000+9000 / 10000+5000+3000 / 40000+25000+12000）
- coverage（手推）：tasksObserved 13、attemptsObserved 15、adjudicated 7（B01,B02,B03,B07,B08,B12,B14；T-B10 裁决归属存疑，若按任务计则 8）、priced 2、pricedCurrencyCounts {USD:1,CNY:1}、ledgerInvalid 0、windowsChecked true

## 2. MC-B2（builder|claude|synth-a|medium）

attempt 9：r-b10a2 + r-c01…r-c08；任务 9：T-B10,T-C01…T-C08（全 BETA）。
- delivery_rate：9/9 = 1.0（全 delivered:true）；nUnknown 0；den 9 < 10 → rankingEligible false、sampleInsufficient true
- first_pass_rate：首次裁决 B10(ACC),C01…C06(ACC),C07(CR) → 8/9 ≈ 0.8889；nUnknown 0
- rework_rounds = 1（RW-C07-1）
- confirmed_findings：p1=1(F-C07)，p0=0，p2=0
- timeout 0/9、quota 0/9；cost 无用量样本
- coverage：tasks 9 / attempts 9 / adjudicated 9 / priced 0

## 3. MC-A1（auditor|claude|synth-a|high）

attempt 5：r-a-ta1,r-a-ta2a1,r-a-ta2a2,r-a-ta3,r-a-ta4；任务 4：TA-1…TA-4。
- delivery_rate：TA-1,TA-2(a2),TA-3,TA-4 全 delivered → 4/4 = 1.0；nUnknown 0；den 4 → 不排名
- first_pass_rate：ADJ-TA1-1(ACC),TA2-1(ACC),TA3-1(ACC),TA4-1(CR) → 3/4 = 0.75
- rework_rounds = 1（RW-TA4-1）
- confirmed_findings（validFinding 分卡列示）：p0=1(F-RA1)；p1=3(F-RA2,RA3,RA5)；p2=1(F-RA4；F-RA6 同键去重)；excluded：retracted(F-RA7)、dismissed(F-RA8)、duplicate_root_cause(F-RA6)
- missed_findings = 1（MF-1 confirmed，confirmedByRunId r-r02）
- timeout 0/5、quota 0/5

## 4. lead 批 OB-2S-ALPHA（L-1，可核实）

窗内任务 20：T-B01…B09,B11,B12,B14（12）+ TA-1…TA-3（3）+ T-P01…P05（5）；attempt 23（B 侧 14 + TA 4 + P 5）。
- batch_rework_rate：分子 = 有 audit_sendback 的工单 T-B02,T-B12,T-P03 = 3；分母 = 有独立裁决工单（去重后）B01,B02,B03,B07,B08,B12,B14,TA-1,TA-2,TA-3,P01,P02,P03,P04 = 14 → **3/14 ≈ 0.2143**
- estimate_signed_deviation_median（scope=task_dispatch_to_verdict_pair）：
  T-B01 (36−40)/40=−0.1；T-B02 +0.1；T-B03 0；T-B04 +0.4；T-B05 −0.25；T-B14 0；
  T-B12 planned 0 → excluded planned≤0；T-B06 actual null → nUnknown 1。
  排序 [−0.25,−0.1,0,0,0.1,0.4]，N=6 → 中位 (0+0)/2 = **0**
- estimate_abs_deviation_median：[0,0,0.1,0.25,0.25,0.4] → (0.1+0.25)/2 = **0.175**
- decision_latency_median：DEC-1 30min、DEC-2 90min → 中位 **60**；DEC-4 materialReadyAt null → nUnknown 1；DEC-3 未决 → excluded still_pending_at_asOf
- escalation_latency_median：仅 DEC-2 有 escalatedAt（15:00→15:30）→ **30**
- pendingDecisions：DEC-3（decidedAt:null ∧ materialReadyAt 11-25T09:00）waiting = 12-04T00:00 − 11-25T09:00 = 8d15h = **12420 min**，needs user，blocking true
- modelFitReviews：FIT-A1{T-B05, fit, requiresPreDispatchConstraints=true（2 条约束）, independentlyReviewed=true}；FIT-A2{T-B10, unknown, requiresPreDispatchConstraints=false（[]）, independentlyReviewed=false, excluded self_report_only}

## 5. 旁证卡（顺带手推，供对照）

- MC-B3（auto|high）：1/1 delivery、1/1 first_pass（ADJ-D01-1 ACC）；observedServedModels=["synth-b"]（OBS-SRV-D01）；den 1 → 不排名
- MC-B4（codex|synth-c|high）：声明无运行 → 比率 null、计数 0（完整枚举）
- MC-P1：delivery 5/5；first_pass 3/4=0.75（P01,P02,P04 ACC；P03 CR；P05 无裁决 → nUnknown 1）；rework 1（RW-P03-1）；p1=1（F-PL1 planAttributable）
- MC-R1：delivery 2/2；first_pass 2/2；p2=1（F-R02）；missed_findings 0（MF-1 归 MC-A1）
- OB-2S-BETA（L-2）：rework 2/9 ≈ 0.2222（C07,TA-4 退回 / B10,C01…C07,TA-4 裁决）；signed median (−0.2+0.4)/2=0.1、abs 0.3（C07 +0.4、C08 −0.2）；decision_latency 45（DEC-5）；DEC-6 pending waiting 6d14h=**9480**；DEC-6 receiptRecord:missing → escalation nUnknown（unknownSampleRefs 含 DEC-6），不得隐藏 pending；FIT-B1{T-C07, not_fit, requiresPreDispatchConstraints=true, independentlyReviewed=true}
- OB-2S-GAMMA（leadId:null）：指标全 unknown、lead_unattributed；pendingDecisions 仍列 DEC-7 waiting 5d14h=**8040**；coverage tasksObserved 3
- 项目级：adjudicated=26（去重后有裁决任务：B01,B02,B03,B07,B08,B10,B12,B14=8；C01…C07=7；D01=1；TA-1…4=4；P01…P04=4；R01,R02=2）；priced=2；diagnostics 应含 cross_tree_duplicate(count 1, refs ADJ-B07-1DUP)、multi_currency_not_aggregated、out_of_window（T-B00/T-B16/r-b00/r-b16）

## 6. 口径假设（对照时逐项核对）

1. first_pass 的 T-B10 归属：我按「重派任务不计原卡」推 5/7；若 expected 用别的排除理由需解释。
2. 卡级 coverage.adjudicated 是否含被重派任务 T-B10（7 vs 8）。
3. 超窗样本在 delivery/first_pass 的 excludedByReason 是否单列 out_of_window。
4. nEligible/nKnown 的精确语义（我按 nEligible=可入分母数、nKnown=其中可判数）。
