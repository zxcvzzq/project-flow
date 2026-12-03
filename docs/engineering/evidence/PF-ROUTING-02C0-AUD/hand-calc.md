# 手算独立推导（先于 expected.json 阅读落盘）

- 输入：docs/engineering/plans/PF-ROUTING-02C0/cases.json（sha256 见 shas.txt）+ policy.md 规则。
- 本文件是人工逐项推导，未参考 expected.json、builder 回执或 M1–M5/replay 证据。
- 窗口：asOf=2026-12-04T00:00:00.000Z，闭区间 [2026-11-04T00:00:00.000Z, 2026-12-04T00:00:00.000Z]；currentTaskId="current" 排除；knownAt 默认=asOf，只控制事件可见性（recordedAt<=knownAt，缺省 recordedAt=originalTaskAt）。
- 样本键 project×taskId×role×profile×(agent,modelName,effort)；别名 a 与 a-shadow 同三元组 (fixture-a,model-a,high) 合并；a-default effort=null 独立。
- 每任务 T=clamp(D+Q+R,−8,+8)；D 各独立尝试终值求和后 clamp[−6,+1]；R 正向根因和先封顶 +4 再加负向；H=窗内最近 5 个不同任务 ΣT clamp[−40,+40]；同毫秒按 taskId ASCII 升序。
- 概率：去重候选 bᵢ=−2i，sᵢ=bᵢ+Hᵢ，wᵢ=2^((sᵢ−max s)/4)，Pᵢ=0.85·wᵢ/Σw+0.15/N；fixed 模式 P=[1,0,…] 仍记分。

## M1（16 查询；前 15 个单候选 a，H=T，P=1）

| 任务/查询 | D | Q | R | raw | T=H | 依据 |
|---|---|---|---|---|---|---|
| on-time-bonus | +1 | +6 | 0 | 7 | **7** | 按时 ok +1；ACCEPTED +4；bonus：preRegistered、comparableScope、(100−80)/100=0.20≥0.20、判据/覆盖全达、0 未关缺陷 → +2 |
| extended-accepted | −2 | +4 | 0 | 2 | **2** | 核准延期 −2，延期后成功仍 −2（终态替代临时态，不叠加）；ACCEPTED +4 |
| missing-receipt | −5 | 0 | 0 | −5 | **−5** | exit 0 但 receiptValid=false → 已核实未交付 −5；无裁决 |
| missing-commit | −5 | 0 | 0 | −5 | **−5** | commitRequired=true 且 commitValid=false → −5 |
| unknown-legacy | 0 | 0 | 0 | 0 | **0** | legacyExitOnly → legacy_unverified，不推断 +1 也不扣 −5；有运行事实占样本 |
| bonus-no-measurement | +1 | +4 | 0 | 5 | **5** | measured=null → 缺用量 bonus=0；Q 不得记 +5 |
| bonus-no-registration | +1 | +4 | 0 | 5 | **5** | preRegistered=false → bonus=0 |
| defects-independent | +1 | −8 | 0 | −7 | **−7** | ACCEPTED +4；rx 与 rx-repeat 同根只计一次 −6；ry −6 → Q=4−12=−8 |
| d-q-same-root | 0 | −4 | 0 | −4 | **−4** | verificationFailed −1 与 changesRequested −4 同根 shared，取较重 −4，消除较轻 D −1 → D=0 |
| d-lower | −6 | 0 | 0 | −12 | **−6** | 尝试1：延期 −2 与超时换人 −6 取较低 −6；尝试2 missingReceipt −5；尝试3 executionFailed −1；Σ=−12 → clamp −6 |
| d-upper | +1 | 0 | 0 | 2 | **1** | 两次独立 onTimeOk +1+1=2 → clamp +1 |
| extension-other-fail | −2 | 0 | 0 | −2 | **−2** | 延期 −2 与执行失败 −1 取较低 −2 |
| changed-verdict-same-root | +1 | −6 | 0 | −5 | **−5** | returned supersedes accept（11-22 记录，knownAt=asOf 可见）→ 原 ACCEPTED 失效不再 +4；defect r1 −6 与同根改判 −4 取较重 −6 |
| blocked-attributable | +1 | −6 | 0 | −5 | **−5** | attributable=true BLOCKED −6 |
| blocked-external | +1 | 0 | 0 | 1 | **1** | 外因 BLOCKED 0 |

### caps（auditor，候选 c,d；rootCauseId 作用域=样本键，跨任务不去重）

- c：positive-20…24 共 5 任务（11-20…11-24 各一天）。每任务 D+1、Q+4、R=+2+2=4（恰封顶）→ raw 9 → T=8。H_c=5×8=40（恰上限）。
- d：negative-20…24 共 5 任务。每任务 D+1、Q=−4（changesRequested）、R=−6（miss 三旗标全真）→ raw −9 → T=−8。H_d=−40（恰下限）。
- s=[0+40, −2−40]=[40,−42]；w=[1, 2^(−82/4)=2^−20.5≈6.734e−7]；P_c≈0.925−ε，P_d≈0.075+ε。

## M2（2 查询，候选 a,a-shadow,b → 三元组去重保留首个别名 → [a,b]）

- a：m2-first 仅 onTimeOk → T=1，H_a=1。
- b：m2-second onTimeOk+ACCEPTED+合格 bonus → T=7，H_b=7。
- adaptive：s=[1, 5]，差 4 → w=[2^−1, 1]=[0.5,1]（2:1）；Σw=1.5；P_a=0.85×(0.5/1.5)+0.075=43/120≈0.358333；P_b=0.85×(1/1.5)+0.075=77/120≈0.641667→**64.17%**；43/120+77/120=1。
- fixed：分数同上记录，P=[1,0]，顺序 [a,b]。

## M3（5 查询）

### main（builder/pool/project-fixture，候选去重 [a,b]）

a 身份（a+a-shadow 合并）任务逐项：
- w-upper-after 12-04T00:00:00.001 > asOf → **排除**（上端点毫秒后反例）。
- w-upper 12-04T00:00:00.000 == asOf → 含（上端点包含），T=1。
- w-recent 12-03T23:59:59.999 → 含；两行别名合并：尝试1 executionFailed −1 + 尝试2 onTimeOk +1 → D=0，T=0（有运行事实占样本）。
- w-mid 11-18（a-shadow）：同 eventId 重复投递且内容一致 → 只计一次，T=1。
- w-lower-plus 11-04T00:00:00.001 → 含，T=1。
- w-lower-z / w-lower-a 11-04T00:00:00.000 == 下端点 → 含（下端点包含），各 T=1。
- w-lower-before 11-03T23:59:59.999 < 下端点 → **排除**（下端点毫秒前反例）。
- current → 排除本单（其 T=5 不得计入）。
- isolated-effort（a-default，effort null）/ isolated-role（auditor）/ isolated-profile（another-pool）/ isolated-project（another-project）→ 身份隔离，不入本查询。

降序选最近 5 个不同任务：w-upper(12-04) → w-recent(12-03) → w-mid(11-18) → w-lower-plus(11-04…001) → 同毫秒 11-04…000 按 ASCII 升序 w-lower-a 先于 w-lower-z → 第 5 位 w-lower-a。
**第 6 项 w-lower-z 淘汰理由**：与 w-lower-a 同毫秒，ASCII "w-lower-a"<"w-lower-z"，五名额已满。
H_a=1+0+1+1+1=**4**；b 无任务 H_b=0。
s=[4,−2]，w=[1,2^−1.5≈0.353553]，Σw≈1.353553；P_a≈0.85/1.353553+0.075≈0.702972；P_b≈0.297028。

### effort / role / profile / project（各单候选）

- effort：候选 a-default（effort=null 三元组）→ 仅 isolated-effort，T=1，H=1，P=1。
- role：auditor/pool 候选 a → 仅 isolated-role，H=1，P=1。
- profile：another-pool 候选 a → 仅 isolated-profile，H=1，P=1。
- project：another-project 候选 a → 仅 isolated-project，H=1，P=1。

## M4（6 查询；builder 候选 [a,b]，auditor 候选 [c,d]；b/d 无任务 H=0）

builder/pool 窗内任务（old-task originalTaskAt=11-03T23:59:59.999 恒在窗外——更正 recordedAt 11-29 在窗内也不得刷新样本）：
- attrib-main：onTimeOk +1、ACCEPTED +4；product-root defect recordedAt 11-26；self-claim by=subject 永不生效。
- neutral：quota/auth/platformFailure/requirementChange/externalBlock 五尝试全 0 → T=0 占样本。
- external-extension：extensionApproved recordedAt 11-21（−2 临时）；extendedOk recordedAt 11-26 且 extensionCause=external → 冲销临时 −2 → D=0。

| 查询 | knownAt | attrib-main | neutral | external-extension | H_a |
|---|---|---|---|---|---|
| builder-pending-extension | 11-24T12:00 | defect(11-26)不可见 → T=5 | 0 | extendedOk(11-26)不可见 → D=−2，T=−2 | **3** |
| builder-before | 11-27T12:00 | defect 可见 −6 → Q=−2，T=−1 | 0 | 外因冲销 → T=0 | **−1** |
| builder-corrected | asOf | 同上 T=−1（old-task 更正不入窗） | 0 | 0 | **−1** |

- pending-extension：s=[3,−2]，w=[1,2^−1.25≈0.420448]，P_a≈0.673403，P_b≈0.326597。
- before/corrected：s=[−1,−2]，w=[1,2^−0.25≈0.840896]，P_a≈0.536731，P_b≈0.463269。
- 入选任务排序（三任务同毫秒 11-20T12:00，ASCII 升序）：attrib-main, external-extension, neutral。

auditor/audit-pool 候选 c（attrib-main 审计行）：
- 基础：D+1、Q+4。R 事实：block-1 +2（redelivery 同根去重）、block-2 +2、minor +1 → 正向 5 封顶 4；false-root 误报 −1；product-root miss −6（三旗标全真）；later=laterRequirement 0；disputed pending 0；self-finding by=subject 0；self-replace by=subject 的越权更正不得生效（目标 false-root 存在但签发人非 lead）。
- revoke-false（11-28，lead，supersedes false-root）→ 撤销误报事实；correct-miss（11-29，lead，supersedes product-root，改判 laterRequirement 且 inPreRegisteredCriteria=false）→ 漏检 −6 失效。

| 查询 | knownAt | 有效 R | T_c=H_c | s=[H_c, −2] | P_c |
|---|---|---|---|---|---|
| auditor-before | 11-27T12:00 | 4−1−6=−3 | 1+4−3=**2** | [2,−2] 差 4 → 2:1 | 77/120≈0.641667（64.17%） |
| auditor-revoked | 11-28T12:00 | 撤销误报 → 4−6=−2 | **3** | [3,−2] | ≈0.673403 |
| auditor-corrected | 11-29T12:00 | 漏检改判 laterRequirement → 4 | raw 9 → clamp **8** | [8,−2] | ≈0.797313 |

- auditor-before 的 P_d=43/120≈0.358333；43/120+77/120=1。
- revoked：w=[1,2^−1.25]，P_c≈0.673403，P_d≈0.326597。
- corrected：w=[1,2^−2.5≈0.176777]，P_c≈0.797313，P_d≈0.202687。
- 更正前后对比：T_c 2→3→8，P_c 0.641667→0.673403→0.797313；窗口始终按原任务日期 11-20 选择，不因更正记录时间刷新。

## 汇总

- 查询数：M1 16 + M2 2 + M3 5 + M4 6 = **29**。
- 去重后候选行：M1 15×1+2=17；M2 2×2=4；M3 2+4×1=6；M4 6×2=12 → **39**。

## 精度补记（脚本复算后）

手算中两处概率为心算近似，精确值以 recompute-run1.json 为准：
- M3/main P_a≈0.702977（手算稿写 0.702972，差 ~5e-6，近似误差）；P_b≈0.297023。
- M4/auditor-corrected P_c≈0.797313（脚本 0.7973127…，展示位差 1e-6）。
其余逐项与脚本一致。
