---
title: 交付-PF-ROUTING-02B1-AUD 受管进程、截止与安全交接 · 独立审计
doc_type: delivery_receipt
status: AUDITED
owner: auditor-subsession (Claude Code, auditor-strong / cc-qwen4-max-ro 槽位, model qwen4-max)
last_verified: 2026-12-04
verified_against: eac76a8ba6ee1b8bf41ccd011c79920d5225ad21
---

# 交付-PF-ROUTING-02B1-AUD

## Review conclusion

ACCEPTED —— M1–M5 全部经审计自建工具独立取证通过（12/12 场景逐字段复算、13 项真实进程演示连续 3 次稳定、D2 快照 check-return 0 errors、735/735 全量）；发现 2 项 P2 残留（fail-safe 方向、不推翻本批判据）与 3 项 P3，已按红线原样上升 lead 裁决。

## 一句话结果

独立复算与真实进程复验证实 builder 回执声称与仓库事实一致：冻结 12 场景全等、截止/交接/幂等行为成立、交付链白名单与基线干净；另发现 checkReturn 桩未披露与观察事务版本语义两处 P2 残留，建议接受本批并在 ACK/CLI 接线前处置。

## 变更文件

- `docs/engineering/tasks/交付-PF-ROUTING-02B1-AUD.md`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/M1.md`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/M2.md`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/M3.md`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/M4.md`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/M5.md`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/replay-check.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/sup-demo.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/probe.mjs`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/replay-green.log`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/replay-red-corrupted.log`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/sup-demo-green.log`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/sup-demo-red-harness-drain.log`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/probe-checkreturn-version.log`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/check-return-d2-correct-base.json`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/check-return-d2-wrong-base.json`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/check-return-builder-from-aud-head.json`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/npm-check-summary.txt`
- `docs/engineering/evidence/PF-ROUTING-02B1-AUD/raw/check-return-aud-self.json`
- `docs/engineering/experience/GEN-PF-ROUTING-02B1-AUD.md`

（全部 ⊆ allowed_paths；未触碰任何 src/tests/plans/台账/契约/任务包。硬检查 9「回执为唯一变更文件」按既有已验收审计先例〔交付-PF-ROUTING-02B0-FIX-AUD〕解释为「不得列实现文件」：判据要求的证据文件必须落盘并被 CR-12 声明，见自决记录。）

## 逐条判据

版本链：builder base `7805e375…` → D1 `35af1928…` → D2 `eac76a8b…`（被审快照）→ AUD setup `0d479a85…`（本审计 base）。D2 与 AUD HEAD 的 src/tests blob 完全一致（diff 为空），契约三件套 blob 两处一致。

| 判据 | 输入和版本 | 预期 | 实际 | 命令/退出码 | 证据 |
|---|---|---|---|---|---|
| M1 | 冻结 events/expected blob f8fa79d7…/3dcff396…；managed-job.ts@35af1928 | 12 场景状态/计数/三元组逐字段一致；接单/交付/核验分离；exit 0 缺回执不可交付 | 12/12 全等（审计自建复算器）；accept-only 零交付；真实 exit 0 无回执→missing_receipt 停车不重派；v1 投影 failure=other | `node replay-check.mjs` / 0；`node sup-demo.mjs` / 0 | [M1](../evidence/PF-ROUTING-02B1-AUD/M1.md) |
| M2 | createFakeClock(T0) + 真实子进程；同上 | 提前结束 0 检查、无进展撤权、有进展一次延期、同刻先验交、resume/替班不重置额度、重启决策一次 | 九项行为全部独立演示成立；二次延期/重拉旧进程负例被拒 | 同上 / 0 | [M2](../evidence/PF-ROUTING-02B1-AUD/M2.md) |
| M3 | mkdtemp 临时 git 树 + detached 真实进程组（sleep 孙进程） | 撤权→确认回收(ESRCH)→冻结 11 键→替班新树→迟到隔离；隔离失败停车 | 全序列成立（真实 staged/unstaged/untracked 哈希）；reapOverride 失败替身→takeover_unsafe、替补零启动、三元组 false/false/null | 同上 / 0 | [M3](../evidence/PF-ROUTING-02B1-AUD/M3.md) |
| M4 | 共享 store 双实例 + failCommitAt 注入 + RecordingSink（测试替身，明示） | CAS 败者/写失败者零启动；S4/S10、quota、auth、硬预算、副作用有账 | cas_conflict/io_failed 零 spawn；终态写失败零通知；文件台账 15 行同 txId 原子对；quota 保额度、auth 停车、预算耗尽停车 | 同上 / 0 | [M4](../evidence/PF-ROUTING-02B1-AUD/M4.md) |
| M5 | D2 快照独立克隆（/tmp，checkout eac76a8） | check-return 0 errors、定向+全量过、blob/白名单核对、反例留痕 | D2 check-return exit 0/0 errors/1 warning（回执自身，与 builder 声称一致）；定向 44/44（D2 克隆内）；npm run check 735/735；docs:check 过；白名单 D1=3/D2=7 全 allowed；错误 base 负例 exit 1 | `node src/cli.ts check-return … --base 7805e375…` / 0；`npm run check` / 0 | [M5](../evidence/PF-ROUTING-02B1-AUD/M5.md) |

## 验证证据

先红后绿（审计自身，原始输出留存）：

```text
$ node replay-check.mjs /tmp/pf02b1-aud/expected-corrupted.json ; echo EXIT=$?
MISMATCH count=2
  - S0.counts.launches expected 1 got 0
  - S11.delivery.delivered expected true got false
EXIT=1
$ node replay-check.mjs ; echo EXIT=$?   # 同一命令，冻结 expected.json
OK: 12/12 scenarios field-by-field; perturbations duplicates/reorder/tieSwap/ackLoss/lateReceipt pass; 8 causal/guard negative cases rejected; invariants I1-I4,I7,I8,I10 hold.
EXIT=0
```

第二组红绿（check-return 基线口径，D2 克隆内）：

```text
$ node src/cli.ts check-return … --base db53386c…（错误 base）→ exit 1, errors=3
$ node src/cli.ts check-return … --base 7805e375…（正确 setup）→ exit 0, errors=0, warnings=1
```

- 全量：`npm run check` → 735/735 exit 0（AUD HEAD，src/tests 与 D2 blob 相同）；`npm run docs:check` → exit 0。
- 真实进程演示：`node sup-demo.mjs` 连续 3 次 13/13 exit 0（raw/sup-demo-green.log）。
- 原始 JSON/日志：raw/ 目录 10 件；审计脚本 3 件随证据封存，可复跑。
- 审计自身封包：check-return 以 AUD setup `0d479a85…` 为 base → exit 0，errors=0，warnings=1（CR-12 回执自身语义；raw/check-return-aud-self.json）。
- 工具误报留痕：sup-demo 裸脚本 exit 13（事件循环 drained，keep-alive 修正后稳定）与复算器初版观测值误报均保留原始输出并在 M1/M5 说明——未写成被审对象缺陷。

## 未验证

- 真实 DSH 接收端订阅/唤醒/ACK、CLI 注册、真实供应商执行器、多进程文件锁争用、cancel「待核」数据路径：与 builder 未验证项一致，本审计未验证（非目标或需写权限），由后续实现包与正式 gate 覆盖。
- plan.checkReturn=true 的成功交付路径：实现为 fail-closed 桩（P2-1），不存在可验证的成功路径。
- npm run check 未在 D2 克隆内复跑（克隆无 node_modules；以 src/tests blob 相同证等价，定向套件已在克隆内复跑）。
- 施工/审计模型分离未能从台账证明：`flow runs --task=PF-ROUTING-02B1 --json` total=0（builder 为 subagent 交付，不走 flow run）；本审计为独立 Claude Code 会话（qwen4-max），与 builder 会话不同，但 builder 各 attempt 实际模型需 lead 从批次记录核对。
- 存在未验证项，故 front matter status=AUDITED（非 DONE/ACCEPTED）。

## 自决记录

- 硬检查 9「变更文件只列回执」与判据证据落盘冲突 / 依据：allowed_paths 明确含 evidence/**，判据 M1–M5 各指向证据文件，且 CR-12 要求声明全部实际变更；既有已验收审计（02B0-FIX-AUD、OBS-02S-FIX-AUD）均列回执+证据 / 影响：按先例列回执+证据+GEN，全部在 allowed 内，未列任何实现文件。
- D2 复跑用 /tmp 独立克隆而非本工作树 / 依据：AUD setup 在 D2 之上，直接复跑产生编排伪差（实测 exit 1 errors=2，已留痕）；克隆不改动本仓库 / 影响：M5 的 check-return 与定向结果以 D2 快照为准。
- 复算器排除契约要求记录的诊断观测、派单计数断言移至 attempt_started a2 之后、演示脚本加 keep-alive / 依据：契约 §5/§1 明文与 node 裸脚本事件循环语义；三处均为审计工具修正，原始红输出留存 / 影响：未把工具误报写成被审对象缺陷。
- P2 两项不推翻本批结论 / 依据：M1–M5 判据面全部独立验证通过；两处残留均 fail-safe（绝不假成功/不破坏本批 CAS），且不在冻结夹具断言面内 / 影响：结论 ACCEPTED，P2 按红线上升 lead，接线前必须处置。

## 需要人工复核

- lead 裁决 P2-1/P2-2（见「需要决定」与 M5 发现分级）：接受本批残留还是派修复包；ACK/CLI 接线前必须处置。
- builder 回执「未验证」未列 checkReturn 桩（P2-1 的披露缺口）：是否要求 builder 补披露，由 lead 定。
- builder 各 attempt 实际模型/会话与本审计的分离：台账无行（total=0），请 lead 从批次记录核对红线「实际模型和会话必须与所有施工 attempt 不同」。
- CR-12 回执自身 warning 的工具语义口径（builder 已单列，本审计复现一致）。
- GEN-PF-ROUTING-02B1-AUD.md 为 sanitized 提案，入册/进通用库由 lead 走 lesson add/promote 裁决。

## 需要决定

- needs: lead
- blocking: false
- question: P2-1（job-supervisor.ts:518-520 checkReturn 恒 infrastructure_failed 桩，未在回执未验证披露）与 P2-2（job-supervisor.ts:348 纯观察 attempt_process_observed 以 stateChange=true 推进 store CAS 版本，致投影版本 3 ≠ store 版本 4，违契约 §1「纯观察不推进 run 版本」字面）如何处置？
- options: a) 接受本批、两项记残留并派后续包修复+补披露；b) 退回 builder 补披露/修正后再封包；c) 冻结豁免（lead 明文豁免版本语义并记录）。
- recommendation: a——本批判据面全部独立验证通过、两处均 fail-safe；但 checkReturn=true 接线即全量停车、重建投影与权威 CAS 计数不一致，接线前必须修复，不得带残留投产。
- consequence: 选 a 不处置则 02B3/CLI 接线时所有真实任务包（delivery.checkReturn=true 常态）无法成功交付，ACK 包跨进程 CAS 依据错版本；选 b 延迟封包但披露完整。本项对本批验收不阻断，但对 ACK/CLI 接线是阻断前置。

## 经验系统交付检查

- 采用 LESSON-GEN-003（kit/06-通用经验；独立重开输入，不依赖成功摘要）：自建 replay-check.mjs 直接对冻结 events.json 复算并与 expected.json 逐字段比对，未复用 builder 测试断言；自建 sup-demo.mjs 独立驱动真实进程；命中并收敛。
- 三源检索：任务包 experience.note 已记 lead 派单前检索（operator/project/kit）；本审计会话只读边界内未重复检索操作者台账，如实注明。
- 新增经验 1 条：见「本次发现」六字段与 GEN-PF-ROUTING-02B1-AUD.md（sanitized 提案，未改 docs/kit，未写任何台账）。

## 本次发现

- 触发信号: 独立复算冻结夹具时重复事件扰动对全部 12 场景报「判定改变」，而实现方测试全绿。
- 一句话结论: 投影比较必须区分「状态/副作用计数」与「契约要求记录的诊断观测」；把后者计入状态相等断言会全量误报，且误报方向与真实缺陷相反。
- 证据: S0 字段级 diff 仅 counts.duplicateEventsIgnored 0→1 与 observations []→[duplicate_ignored]（契约 §5 明文要求记录）；排除后 12/12 通过（raw/replay-green.log；误报修正过程见 M1）。
- 适用范围: 任何独立复算/事件溯源投影比较/审计自建比较器。
- 失效条件: 契约明文把观测记录纳入状态相等断言时。
- 复核日期: 2027-03-04。

## 独立反例

- 篡改 expected 副本（S0.launches=1、S11.delivered=true）→ 复算器 exit 1 点名两处（raw/replay-red-corrupted.log）；冻结 expected → exit 0。
- check-return 错误 base（db53386）→ exit 1 errors=3；正确 setup base → exit 0 errors=0（raw/ 两份 JSON）。
- reducer 负例 8 项（reap 先于 revoke、freeze 先于 reap、第二终态、failure 越六类、restart 重拉、freeze 缺键、二次延期、未知类型）全部 ManagedJobError 拒绝。
- 探针：plan.checkReturn=true + 真实 exit 0 + 有效回执 → 仍 needs_assignment/infrastructure_failed（P2-1 实证，raw/probe-checkreturn-version.log）。
- 审计工具自身红：sup-demo 裸脚本 exit 13（raw/sup-demo-red-harness-drain.log），keep-alive 修正后 3 次 exit 0——工具问题，非实现缺陷。

## 发现分级与建议

- P0/P1：无。
- P2-1：checkReturn fail-closed 桩未披露（job-supervisor.ts:518-520；探针实证）。
- P2-2：纯观察事务推进 store CAS 版本、投影/store 版本分叉（job-supervisor.ts:348；探针 3≠4）。
- P3-1：CR-12 回执自身 warning（工具既有语义）。
- P3-2：AUD HEAD 直跑 builder base 的编排伪差（流程提示，非缺陷）。
- P3-3：managed-job.ts:750-751 死代码。
- 建议裁决：ACCEPTED 本批；P2 两项按「需要决定」上升，ACK/CLI 接线前必须处置。红线 R1–R6 自查未命中；最终裁决权在 lead。
