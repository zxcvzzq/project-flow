---
title: 交付 · PF-ROUTING-02C-JOIN-FIX-AUD 归因边界修复独立复核
doc_type: delivery_receipt
status: AUDITED
owner: auditor（外部执行器子会话，claude-ro / qwen4-max）
last_verified: 2026-12-04
verified_against: 411b321e8ef98cbb171fce8c476c42fe76d44572
risk: L2
---

# 交付 · PF-ROUTING-02C-JOIN-FIX-AUD 独立复核

## Review conclusion

ACCEPTED — 以自建临时根/假执行器/模块夹具（不复用 builder 证据作为唯一证据）独立复现 CE-3/CE-8 及全部边界：A1–A6 六条判据全部达成，定向红 7 fail→绿 13/13、全量 917/917/0、金本 29/39 零失配、零漂移、净快照 check-return errors=0、冻结件与交付边界零违规；未发现 P0/P1/P2 缺陷。两处审计 P2（F-JOIN-AUD-01/02）确认闭合。

## 一句话结论

02C-JOIN-FIX 在归因边界层（冻结评分器零改动）正确闭合了悬空 attempt 静默计分与跨别名同三元组求和两处 P2：写侧具名拒绝、映射层 orphan 跳过、消解粒度镜像冻结合并键，P3 四项落具名/注释/披露；独立复核全绿，建议 ACCEPTED，P3 语义裁决仍归 lead。

## 变更文件

- `docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-FIX-AUD.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A1.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A2.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A3.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A4.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A5.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/A6.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/cli-transcript.txt`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/module-transcript.txt`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/drift-transcript.txt`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/red-targeted.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/green-targeted.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/typecheck.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/npm-check.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/docscheck.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/shadow-green.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/checkreturn-fix-snapshot.json`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/checkreturn-fix.json`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/checkreturn-fix.stderr`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/checkreturn-aud-red.json`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/checkreturn-aud-red.stderr`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/checkreturn-aud-green.json`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/checkreturn-aud-green.stderr`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/fixtures/aud-cli.mjs`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/fixtures/aud-module.mjs`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX-AUD/fixtures/aud-drift.mjs`

## Criterion coverage

| 判据 | 结论 | 证据 |
|---|---|---|
| A1 | 达成：attempt=99 exit 2 `unknown_attempt:99` 零写无栈；--preview 同规则；合法 attempt=1 写入；省略 attempt 锚定最高 | `A1.md`、`cli-transcript.txt`（aud-cli exit 0） |
| A2 | 达成：脏行 `orphan_feedback_attempt:EV-LATE:99` 不计分不占最新胜；模块显式缺失 orphan；legacy 无 attempt 回退最新计 +4；未知 runId 仍 orphan_feedback | `A2.md`、`cli-transcript.txt`、`module-transcript.txt` |
| A3 | 达成：CE-8 `[1,-4,0,-3,-3]` score −3、diagnostics 无 conflict、三元组去重；跨别名并列/不可证单条具名；同 alias 键格式不变；不同三元组不合并 | `A3.md`、`cli-transcript.txt`、`module-transcript.txt` |
| A4 | 达成：非 lead confirmed `non_lead_confirmed_excluded` 不计分；revoke 不复活、混合 supersedes 让渡冻结 replay 与注释/夹具一致；weighted shadow 基分继承旧序已披露、run.ts 零 diff | `A4.md`、`module-transcript.txt`、F4.md（只读引用） |
| A5 | 达成：定向红 7 fail→绿 13/13；typecheck 0；npm check 917/917/0；docs:check 0；金本 29/39 零失配；零漂移独立探针绿；净快照 check-return base 08fbaaa errors=0 | `A5.md`、各 .log、`drift-transcript.txt`、`checkreturn-fix-snapshot.json` |
| A6 | 达成：D1 仅两实现+一测试；D2 仅证据/回执/GEN；冻结评分器/run.ts/cli.ts/model-routing.ts diff-lines=0；历史台账不改；无 upstream（未 push）、无 gate 产物 | `A6.md`（只读 git 核验） |

## 逐条判据

见上 Criterion coverage 表（A1–A6 全达成）。独立反例与负结果均保留：当前工作树直跑 FIX 回执 check-return 因本审计未跟踪证据 + AUD setup 提交被 CR-12 计入而报 16 errors（`checkreturn-fix.json`，负结果），按前审计同法在仓库外净快照复跑得 errors=0（`checkreturn-fix-snapshot.json`）。

## Findings

P0×0，P1×0，P2×0。红线 R1–R6 自查未命中（只读：仅写 evidence/回执；自建临时根与夹具；未碰 8787/8812/云端/生产/真实凭据/真实台账；未 push、未跑正式 gate）。

信息性观察（非缺陷，不阻断）：
- 跨别名并列诊断键为新格式 `taskId/别名升序,连接`，单别名格式保持与审计 fixture 兼容（builder 已披露）。
- 冻结评分器对同一样本内跨 attempt 的 verdict 求和属冻结设计（每 attempt 独立交付，与裁决 "task × identity × attempt" 粒度一致）；本修复的 attempt 子分组保留该语义，非 F-JOIN-AUD-01/02 范围，不构成回归。
- `groupKeyOf` 省略 project 维（单次 build 内 project 恒为 scope.project），与冻结合并键等效；依赖单项目不变量，当前实现成立。

## 先红后绿

定向回归（同一命令，红在仓库外 `git archive 08fbaaa` 临时树独立重开）：

```
# 红（实现前 08fbaaa）：node --test tests/routing-attribution-fix.test.ts
ℹ tests 13  ℹ pass 6  ℹ fail 7   exit=1（red-targeted.log）
# 7 项失败恰为 F1 unknown_attempt 缺失、F2 回退绑定计分×2、F3 跨别名求和×3、F4 non_lead 诊断缺失
# 绿（D1 598d559 后，本工作树）：
ℹ tests 13  ℹ pass 13  ℹ fail 0  exit=0（green-targeted.log）
```

本审计自身封包 check-return（同一命令，base=35031ab）：

```
# 红（回执未写）：exit=2 receipt not found（checkreturn-aud-red.json）
# 绿（本回执完整后）：exit=0 ok=true errors=0 warnings=1（checkreturn-aud-green.json）
# 唯一 warning 为 CR-12 工具把回执自身从"实际变更"排除所致（与 JOIN-AUD/FIX 封包同 quirk），非阻断。
```

## 验证证据

独立探针（自建临时根 + 假执行器 + 临时 FLOW_HOME，非复跑 builder 测试）：

```
$ node fixtures/aud-cli.mjs      exit=0  ALL PASS（A1 写侧 / A2 orphan / A3 CE-8 / A4 non-lead，真实 CLI）
$ node fixtures/aud-module.mjs   exit=0  ALL PASS（A2 legacy 回退 / A3 并列·不可证·不同三元组 / A4 revoke·混合 supersedes）
$ node fixtures/aud-drift.mjs    exit=0  ALL PASS（--policy=off 与未传 policy selection/attempts 逐字节同、无 shadow 键、台账不变）
```

门禁（独立重跑）：

```
$ npm run typecheck                 exit=0
$ npm run check                     exit=0  tests 917 / pass 917 / fail 0
$ npm run docs:check                exit=0  文档校验通过（启动包 v4.6，工具 0.1.0）
$ node --test tests/routing-shadow.test.ts  exit=0  17/17（M4 golden queries=29/rows=39 零失配）
$ (仓库外克隆 detach 411b321) node src/cli.ts check-return --task=...FIX.task.json --receipt=...FIX.md --base=08fbaaa --json
  exit=0  ok=true  errors=0  warnings=1（回执自排除 quirk）
```

交付边界（只读 git）：D1 598d559 恰 3 文件（model-feedback.ts / routing-attribution.ts / routing-attribution-fix.test.ts）；D2 411b321 仅证据/GEN/回执；`git diff 08fbaaa..411b321` 对 routing-policy-v1.ts / run.ts / cli.ts / model-routing.ts 均 diff-lines=0；历史台账（ledger/、agent-runs.jsonl、quota.jsonl）零改动；分支无 upstream、变更面无 gate 产物。

审计期间本工作树除本回执/evidence/fixtures 外零改动（src/tests/docs 未触碰）；未 push、未 gate、未访问真实环境。

## 未验证

- 真实 supervisor/02B 受管事件端到端接入归因、真实供应商调用、审计池权重切换、正式 gate：沿任务 non-goals/红线未触碰（属 lead/后续批）。
- 真实历史台账与存量 model-feedback 存储上的脏行率与性能：验证材料均为合成临时根。
- 跨平台：仅 macOS arm64 + Node v24.14.1。
- 多进程并发/争锁未实测。
- F-JOIN-AUD-03/04/05/06 四项 P3 的语义裁决（revoke 是否复活次新、混合 supersedes 求和是否预期、weighted 基分序继承是否预期）：本审计仅核验"现状与注释/夹具/披露一致"，语义决定权归 lead，不在本复核范围。
- `routing-02c-join-aud` 分支（前审计交付 + GEN-AUD）与本分支合并顺序/冲突面：本包未触碰其路径，由 lead 裁决。

## 发现分级

P0×0 / P1×0 / P2×0 / P3×0（新增）。两处审计 P2（F-JOIN-AUD-01/02）确认闭合；四项 P3 现状锁定/披露合规，语义裁决留 lead。信息性观察 3 条见 Findings（非缺陷）。

## 建议

- lead 可 ACCEPTED 本 FIX 批；两处 P2 已用独立 CE-3/CE-8 夹具回归闭合。
- 四项 P3 语义（F-JOIN-AUD-03/04/05/06）由 lead 逐项裁决；若需改变 revoke/混合 supersedes/weighted 基分序行为，另立包（run.ts/冻结区禁改）。
- GEN-PF-ROUTING-02C-JOIN-FIX.md 与 GEN-PF-ROUTING-02C-JOIN-AUD.md 一并交启动包维护者裁决晋级。
- 封包/合并时注意 CR-12 死锁：本审计证据与 AUD setup 提交须在 check-return base 之外或净快照复跑（见 A5.md）。

## 自决记录

- 红副本用仓库外 `git archive 08fbaaa` 临时树 + 拷入定向测试独立重开 / 红线只读、不采信 builder 红日志数字 / 仅临时树，本工作树 src/tests 零改动。
- FIX 回执 check-return 在仓库外克隆 detach 411b321 净树复跑 / 当前工作树含本审计未跟踪证据 + AUD setup 提交，直跑触发 CR-12 死锁（16 errors）/ 净快照得 errors=0，负结果一并保留。
- 变更文件列出全部自建 evidence/fixtures/回执（均 ⊆ allowed_paths）/ 判据要求 A1–A6 证据文件且 CR-12 要求实际变更 ⊆ 声明，前审计 JOIN-AUD 同法 / hard check 9 "仅回执" 措辞按 "不列 src/tests、回执须列自身" 理解，见需要人工复核。
- CLI/模块/漂移三探针全部自建（别名 aa1/aa2/solo、pa/pb/solo、m1/m2，runId/taskId 与 builder 不同）/ 红线要求自建临时根与夹具、builder 测试只作复跑项 / 定向 13/13 与 shadow 17/17 仅作复跑项。

## 需要人工复核

- hard check 9（"变更文件 仅列回执自身"）与判据要求的 A1–A6 证据文件 + CR-12（实际变更 ⊆ 声明）存在措辞张力：本回执按前审计 JOIN-AUD  proven 实践列出全部自建 evidence/fixtures/回执（均在 allowed_paths 内），请 lead 确认该封包口径。
- 四项 P3 语义裁决（F-JOIN-AUD-03/04/05/06）归 lead。
- 模型/会话独立性：本审计为 claude-ro / qwen4-max，与施工 attempt（builder claude / qwen3.8-flash）不同；子代理不写 agent-runs.jsonl，请 lead 以派单记录核对。
- `routing-02c-join-aud` 分支与本分支合并顺序/冲突面。

## 需要决定

无

## 经验系统交付检查

- 采纳：任务包 candidate L-002（判据收敛到接受 unknown 的共享纯函数）。结果：核验消解键 `tripleOf` 直接镜像冻结评分器 `identityKey(identityOf(...))` 的合并粒度，跨别名同三元组共享同一最新胜结果（CE-8 从求和变 −4），unknown/并列收敛到 resolveSampleVerdicts 单点具名——与 L-002 "边界层单点消解" 一致。
- 未采纳：无（candidates 仅 L-002，已采纳）。操作者台账/通用库：本包按任务书承接 candidates 执行，三源检索记录见任务包 experience.note。
- 新增：无新增（写侧/读侧成对落地与消解粒度同合并键两条通用经验已分别由 GEN-PF-ROUTING-02C-JOIN-FIX.md 与 GEN-PF-ROUTING-02C-JOIN-AUD.md 覆盖，本复核不重复提案）。

## 本次发现

无新增
