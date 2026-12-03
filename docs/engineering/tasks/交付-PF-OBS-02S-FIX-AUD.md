---
title: 交付-PF-OBS-02S-FIX-AUD
doc_type: delivery_receipt
status: AUDITED
owner: auditor sub-session (external-executor, claude-ro / qwen4-max)
last_verified: 2026-12-04
verified_against: 7a979b8
---

# 交付-PF-OBS-02S-FIX-AUD · scorecard.v1 修复独立审计

## Review conclusion（一句话结论）

ACCEPTED —— F1–F9 全部按判据收敛：先于 expected 落盘的独立手算（3 卡 +1 lead 批，另旁证 4 卡 2 批）与期望一致（两处差异均为审计手算错误，复核后 expected 正确），75 个冻结 value 键对基线 0 漂移，recompute 双跑/env 重定位逐字节一致，负例证明诊断派生与断言有效，质量门全绿，交付边界 17 文件合规、未 push 未跑 gate；仅余 P3 观察项与范围外未验证项，不影响本批结论。

## 独立手算

- 顺序：仅读契约 + events.json（sha256 e07ac72b…ffdfd292）→ 手算落盘 `B1-manual.md`（05:03）→ 才读 expected.json（sha256 839b295b…f8392c31）。未运行 builder recompute 前已完成手推。
- 范围：MC-B1/MC-B2/MC-A1 全指标 + ALPHA 批全指标含 pendingDecisions；旁证 MC-B3/B4/P1/R1、BETA/GAMMA。
- 差异 2 处均审计侧错误：MC-B2 first_pass 手算 8/9 → 实为 7/8（T-C08 无裁决，误入分母）；ALPHA abs 中位手算 0.175 → 实为 0.1（T-B02 绝对值误写 0.25）。原错误保留不涂改，逐项解释见 `B1-compare.md §2`。
- 口径假设 4 项全部核对落定（T-B10 归最终交付卡、卡级 adjudicated 不含重派任务、超窗仅项目级诊断、计数类 nEligible=任务数为基线既有约定）。

## Criterion coverage（逐条判据）

| 判据 | 结论 | 证据 |
|---|---|---|
| B1 | 满足 | B1-manual.md + B1-compare.md + raw/expected-*.txt |
| B2 | 满足 | B2.md；契约 plans:88；raw/invariant-scan-green.txt（75 条目 0 违反）；raw/frozen-value-drift.txt |
| B3 | 满足 | B3.md；DEC-3 12420/DEC-6 9480/DEC-7 8040 独立复算一致；raw/expected-lead-batches.txt |
| B4 | 满足 | B4.md；字段集唯一、A1/B1 true、A2 false、fitId 序 |
| B5 | 满足 | B5.md；121 条 projectId、73 条双 ID、blob-77aa 两条各留、242 引用 0 悬空 |
| B6 | 满足 | B6.md；三级 coverage 字段集唯一、卡键序 auto 先 synth-a、diagnostics 3 条带 projectId |
| B7 | 满足 | B7.md；三处声明一致；env cmp exit 0；删 DUP 诊断/排除消失（raw/negative-tests.txt） |
| B8 | 满足 | B8.md；双跑 sha 一致；check 691/691/0；docs:check 0；干净克隆 check-return base dee6a36 exit 0 errors=0（raw/check-return.txt） |
| B9 | 满足 | B9.md；17 文件、D3 仅 M9+13 行、remote-contains 空、无 FIX gate 报告 |
| B10 | 满足 | B10.md；A 口径实现/文档一致、未升版本、无必须选 B 证据 |

## 独立反例

1. /tmp 副本删 ADJ-B07-1DUP → cross_tree_duplicate 诊断 null、first_pass 排除消失、5/7 不变、snapshotId 变 7ff847e4e4566ddb（派生性成立）。
2. /tmp 篡改副本扩 UNKNOWN_CLASS_REASONS → recompute 自检 exit 1、无栈（断言真实生效）。
3. check-return 红→绿：被审工作树（含审计产物）exit 1 errors=15 → 干净克隆 @7a979b8 同命令 exit 0 errors=0（差异全由审计自身产物造成）。
4. 审计自身反例：两处手算错误、首次扫描误分类 still_pending_at_asOf（契约 §六 明定非未知类）、首次克隆复跑 --repo+cwd 错位假阳性——均原样留痕并纠正。

## Findings（发现分级）

无 P0/P1/P2。P3×5：
- P3-1 recompute.mjs:54 断言集仅 {running,no_price_credential}，窄于契约 §四 未知类枚举；回执对断言覆盖的表述偏宽。现输出经更宽独立扫描 0 违反。建议 B1 批扩齐。
- P3-2（基线既有）计数类 nKnown/nEligible=观测任务数、confirmed_findings sampleRefs=taskId 非 findingId；契约 §四 措辞歧义，非 FIX 引入（基线同值）。请 lead 在 B1 前澄清。
- P3-3（基线既有）evidence revision 仅 finding 类 18/121 携带；§八 形状按 kind 并集理解，建议契约补一句。
- P3-4 r-b14 cost.kind:"unknown" 归入 USD actual 条目 nUnknown；值正确，披露选择。
- P3-5 check-return --repo 模式回执自指过滤按 cwd 解析（src/commands/check-return.ts:272-286,342-344），cwd≠repo 时假阳性 CR-12；属本批范围外工具问题，建议另立任务。

## 验证证据

命令与退出码（原始输出均在 raw/）：
- shasum events/expected：与冻结值一致（events-sha256.txt、expected-sha256.txt）。
- recompute ×2 + env 重定位：exit 0/0/0，cmp 全 0，三者 sha256 同 839b295b…f8392c31（recompute-runs.txt）。
- 负例两则：exit 0（删 DUP）/ exit 1（篡改断言）（negative-tests.txt）。
- npm run check：exit 0，tests 691/pass 691/fail 0（后台+前台两次一致，quality-gates.txt）；docs:check exit 0。
- 不变式扫描：node raw/invariant-scan.mjs expected.json → exit 0（invariant-scan-green.txt）。
- **先红后绿对（真实发生）**：红 `node src/cli.ts check-return --task …PF-OBS-02S-FIX.task.json --receipt …交付-PF-OBS-02S-FIX.md --base dee6a36`（被审工作树）→ **exit 1，errors=15**（CR-12 逐条点名审计未跟踪证据/setup 文件）；绿：同命令在 /tmp/aud-fix-repro 干净克隆 checkout 7a979b8 内 → **exit 0，errors=0，warnings=0**。两段完整输出见 raw/check-return.txt。
- 本回执 check-return 先红后绿：红 exit 1（CR-13 缺 ## 需要决定）→ 补节后绿 exit 0、errors=0、warnings=1（唯一 warning 为回执自指 CR-12，base=审计证据提交 eb7815c）；两段输出见 raw/check-return-self.txt。

## 变更文件

- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B1-compare.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B1-manual.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B10.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B2.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B3.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B4.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B5.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B6.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B7.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B8.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/B9.md`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/check-return-self.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/check-return.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/d123-files.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/events-sha256.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/expected-lead-batches.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/expected-mc-b1.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/expected-other-cards.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/expected-sha256.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/frozen-value-drift.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/invariant-scan-green.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/invariant-scan.mjs`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/invariant-scan.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/negative-tests.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/quality-gates.txt`
- `docs/engineering/evidence/PF-OBS-02S-FIX-AUD/raw/recompute-runs.txt`
- `docs/engineering/tasks/交付-PF-OBS-02S-FIX-AUD.md`

## 需要决定

- needs: lead
- blocking: false
- question: 无（A/B 已由 lead 选 A，本审计确认一致；P3 处置见需要人工复核）
- options: 无
- recommendation: 无
- consequence: 无

## 未验证

1. 实现消费：flow scorecard/MCP（B1/B2）未实现，端到端负例（非法入参 exit 2）无入口；由主会话排实现批。
2. 原 02S 审计回执从未入库（git log --all 空）：F1–F9 判据文本是否覆盖原审计全部细节需 lead 确认（未找到≠已排除）。
3. 跨平台：仅 macOS arm64 + Node v24.14.1 实测。
4. B4 声明身份真实加载路径（builder 已披露，本批未复核实现）。
5. P3-2 披露约定是否符合契约 §四 原意，需 lead 释义；本批仅确认非 FIX 引入漂移。

## 经验系统交付检查

- 采用：L-001（先独立复算再对照期望）——手算先落盘后读 expected，且不复用 builder 脚本做手算；两处手算错误经原始事件复核纠正，验证了该经验的价值。
- 未采用：无（候选仅此一条）。
- 新增：1 条项目级提案（见本次发现；check-return --repo 复跑须 cd 进目标仓库），未写 GEN（项目专属、不脱敏通用化）；是否入库由主会话 lesson add --to=project 裁决。

## 自决记录

1. 审计证据先单独提交，再以该提交为 check-return --base：满足硬检查「变更文件仅列回执」且避免 CR-12 把证据计为未声明变更；对 ac7d5fe 的全量边界核对另见 B9.md/raw。
2. 两处手算错误与扫描误分类原样保留于 B1-manual/B1-compare/raw，不涂改；复核后判 expected 正确。
3. 干净克隆复跑首次因 --repo+cwd 错位出假阳性，cd 进克隆重跑并核实机制（src:272-286），记 P3-5 与本次发现。
4. FIX 回执自身未列其路径于变更文件：工具将回执从实际变更排除，干净克隆 errors=0，按工具口径接受，不判缺陷。

## 需要人工复核

1. P3-1/P3-2 是否另立任务（断言集扩齐、计数类披露口径释义）——涉及契约解释，归 lead。
2. 原审计回执缺失的影响面（未验证 2）。
3. P3-5 属 src 工具问题，超出本批与 FIX 允许路径，是否立项由主会话决定。
4. A/B 裁决：lead 已选 A，本审计确认一致、无异议；验收与 gate 由主会话执行。

## 本次发现

- 触发信号: 用 --repo=<干净克隆> 在原工作树 cwd 复跑 check-return，出现克隆内不存在的 CR-12 回执自指错误
- 一句话结论: check-return 的回执自指排除按进程 cwd 解析回执路径，跨仓库复跑必须 cd 进目标仓库，否则产生假阳性 CR-12
- 证据: raw/check-return.txt（--repo 方式 exit 1 errors=1 vs 克隆内 exit 0 errors=0）；src/commands/check-return.ts:272-286,342-344
- 适用范围: project-flow check-return 的 --repo 跨工作树/克隆复跑场景
- 失效条件: 回执路径解析改为相对 --repo，或复跑一律在目标仓库内执行时
- 复核日期: 2027-03-04

## 建议

- 主会话按「一批一记录」收观测台 S 验收（02S 三提交 + FIX D1/D2/D3 + 本审计），gate 由主会话决定后执行；本回执不代写 gate 结论。
- B1 实现批开工前：落定 P3-2 计数类披露口径、扩齐 P3-1 断言集，并沿用本夹具做黄金对照。
- lesson add --from=本回执 捕获本次发现（--to=project）；P3-5 如立项可引用本条作触发证据。
