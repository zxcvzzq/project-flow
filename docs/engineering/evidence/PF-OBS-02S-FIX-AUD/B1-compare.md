# B1 手算 ↔ expected 对照（手算落盘后才读取 expected）

顺序证明：B1-manual.md 落盘（05:03）→ 才首次读取 expected.json（raw/expected-sha256.txt 起）。expected sha256 `839b295b…f8392c31` 与任务包冻结值一致；events sha256 `e07ac72b…ffdfd292` 一致。

## 1. 一致项（手算 == expected）

| 项 | 手算 | expected | 证据 |
|---|---|---|---|
| MC-B1 delivery | 9/10=0.9，nU 2 [T-B09,T-B11]，excl 仅 reassigned_quota(T-B10) | 同 | raw/expected-mc-b1.txt |
| MC-B1 first_pass | 5/7=0.7143，nU 5 [B04,B05,B06,B09,B11]，excl reassigned+cross_tree | 同 | 同上 |
| MC-B1 rework/findings/timeout/quota/cost/tokens | 3；p0 1/p1 2/p2 1；1/15；1/15；USD 1.2 partial(nU 1 r-b14)/CNY 8.5；59000/18000/77000 | 同（tokens 见 evidence 用量） | 同上 |
| MC-B1 coverage | 13/15/7/2/{CNY:1,USD:1} | 同 | 同上 |
| MC-A1 | 4/4、3/4、rework 1、p0 1/p1 3/p2 1、missed 1 | 同 | raw/expected-other-cards.txt |
| MC-B3/B4/P1/R1 | 1/1+1/1+served[synth-b]；N=0 比率 null 计数 0；5/5+3/4(nU T-P05)+p1 1；2/2+2/2+p2 1 | 同 | 同上 |
| ALPHA | rework 3/14=0.2143；signed 0；decision 60(nU DEC-4)；escalation 30；pending DEC-3 12420；FIT-A1 true/true、FIT-A2 false/false(self_report_only)；coverage 20/23/14/2 | 同 | raw/expected-lead-batches.txt |
| BETA | rework 2/9=0.2222(nU T-C08)；signed 0.1/abs 0.3；decision 45；escalation null unknown(nU DEC-6)；pending DEC-6 9480；FIT-B1 true/true | 同 | 同上 |
| GAMMA | 全 unknown lead_unattributed(3)；pending DEC-7 8040；coverage tasks 3 | 同 | 同上 |
| 项目级 | tasks 33/attempts 37/adjudicated 26/priced 2 | 同 | raw/invariant-scan.txt 前段 |
| 卡序 | 卡键字典序 MC-A1,MC-B3,MC-B1,MC-B2,MC-B4,MC-P1,MC-R1 | 同 | 同上 |

## 2. 差异逐项解释（两处均为审计手算错误，expected 正确）

1. **MC-B2 first_pass：手算 8/9，expected 7/8=0.875（nU [T-C08]）**。复核 events.json adjudications：C 系列仅 ADJ-C01-1…ADJ-C07-1，**T-C08 无裁决**；手算误把 C08 计入分母。正确：分子 B10+C01…C06=7，分母 B10+C01…C07=8。expected 正确，手算表已保留原错误不涂改。
2. **ALPHA estimate_abs_deviation_median：手算 0.175，expected 0.1**。复算绝对值集：T-B01 0.1、T-B02 0.1、T-B03 0、T-B04 0.4、T-B05 0.25、T-B14 0 → 排序 [0,0,0.1,0.1,0.25,0.4]，中位 (0.1+0.1)/2=0.1。手算把 T-B02 的绝对值误写 0.25。expected 正确。

## 3. 口径假设核对结果（B1-manual §6）

1. T-B10 first_pass 归属：MC-B1 excluded reassigned_quota、MC-B2 计入（7/8 分子含 B10）——「重派任务归最终交付卡」口径成立。
2. 卡级 coverage.adjudicated 不含被重派任务（MC-B1=7、MC-B2=8 含 B10）。
3. 超窗样本不在逐指标 excludedByReason 单列，仅项目 diagnostics.out_of_window（refs r-b00,r-b16，count 2）。
4. nEligible/nKnown 比率类=可入分母/可判数，与手算一致；**计数类 nKnown/nEligible=观测任务数**（如 MC-B1 findings nE 13），与手算假设不同——属基线既有披露约定（/tmp/aud-expected-base.json 同值），见 Findings P3-2。
