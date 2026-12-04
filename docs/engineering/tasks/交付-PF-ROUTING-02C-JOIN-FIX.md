---
title: 交付 · PF-ROUTING-02C-JOIN-FIX 归因尝试存在性与跨别名冲突消解
doc_type: delivery_receipt
status: DONE_WITH_UNVERIFIED
owner: builder（外部执行器子会话，claude / qwen3.8-flash）
last_verified: 2026-12-04
verified_against: 598d5593c33bc3e89bea7a217c165014d0c2676e
risk: L2
---

# 交付 · PF-ROUTING-02C-JOIN-FIX 归因边界修复

## 一句话结论

按独立审计 F-JOIN-AUD-01/02 修复归因边界：写侧拒绝台账不存在的显式 attempt（`unknown_attempt`，exit 2 零写）；映射层对显式缺失 attempt 记 `orphan_feedback_attempt` 并跳过、不再回退计分（legacy 无 attempt 仍可回退）；F-AUD-01 冲突消解改为身份三元组粒度、跨别名同三元组共享同一最新胜结果（审计 CE-8 从求和 `[1,0,0,1,1]` 变为 `[1,-4,0,-3,-3]`）；三项 P3 落具名诊断或注释+夹具锁现状；冻结评分器与 run/cli 零 diff，全量 917/917 绿。

## 变更文件

- `src/commands/model-feedback.ts`
- `src/core/routing-attribution.ts`
- `tests/routing-attribution-fix.test.ts`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F1.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F2.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F3.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F4.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F5.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F6.md`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/fixtures/probe-fix.mjs`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/red-targeted.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/green-targeted.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/shadow-green.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/golden.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/npm-check.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/typecheck.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/docscheck.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/probe-fix.log`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/checkreturn-red.json`
- `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/checkreturn-green.json`
- `docs/engineering/experience/GEN-PF-ROUTING-02C-JOIN-FIX.md`
- `docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-FIX.md`

## 逐条判据

| 判据 | 结论 | 证据 |
|---|---|---|
| F1 | 达成：`recordModelAttribution` 校验 (runId, attempt) ∈ 台账；CE-3 attempt=99 由 exit 0 计 +4 变为 exit 2 `unknown_attempt:99` 零写、无栈；`--preview` 同规则；未带 attempt 仍锚定最高 attempt | `docs/engineering/evidence/PF-ROUTING-02C-JOIN-FIX/F1.md` |
| F2 | 达成：显式缺失 attempt → `orphan_feedback_attempt:<eventId>:<attempt>` 跳过、不计分、不占最新胜；无 attempt legacy 仍回退最新；未知 runId 仍具名 `orphan_feedback`（CE-2 口径不变）；修复前入库脏行经 explain 复验 | `F2.md` |
| F3 | 达成：消解键 = role×profile×三元组×taskId（镜像冻结合并键）；CE-8 真实 CLI 复现 `[1,-4,0,-3,-3]`、diagnostics 无 conflict；跨别名并列/不可证单条具名；同 alias 键格式不变，routing-shadow 未改一字全绿 | `F3.md` |
| F4 | 达成：非 lead confirmed 新增 `non_lead_confirmed_excluded` 具名且不计分；revoke 不复活、混合 supersedes 让渡冻结 replay 的现状写入注释并由夹具锁定（不改行为）；weighted shadow 基分继承旧选择序属预期（run.ts 冻结区不改），已在证据披露 | `F4.md` |
| F5 | 达成：见「验证证据」先红后绿 + 全量/typecheck/docs:check/金本/零漂移/check-return 全绿 | `F5.md` |
| F6 | 达成：D1 仅实现+测试（commit `598d559`），D2 仅证据/回执/GEN；全部 ⊆ allowed；冻结件 blob 逐字节同；未 push、未 gate、未改历史证据/台账 | `F6.md` |

## 验证证据

先红后绿（定向回归，同一命令）：

```
# 红（实现前）：node --test tests/routing-attribution-fix.test.ts
ℹ tests 13 ℹ pass 6 ℹ fail 7   exit=1
# 7 项失败恰为 F1 unknown_attempt 缺失、F2 回退绑定计分、F3 跨别名求和
# [1,0,0,1,1]、F4 non_lead 诊断缺失（red-targeted.log）
# 绿（D1 修复后）：
ℹ tests 13 ℹ pass 13 ℹ fail 0  exit=0（green-targeted.log）
```

真实 CLI 探针（临时根 + 假执行器 + 临时 FLOW_HOME，probe-fix.log）：

```
model-feedback attempt=99      exit=2  "unknown_attempt:99"  零写  无栈
CE-8 explain（dup1 accepted/dup2 changesRequested）
  candidates=[{"alias":"dup1","samples":{"OLD-SH":[1,-4,0,-3,-3]},"score":-3}]  diagnostics(conflict)=[]
手工预置历史脏行 attempt=99 → explain
  diagnostics=["orphan_feedback_attempt:EV-LATE:99"]  samples 不变（脏行被点名且不占最新胜）
```

门禁：`npm run typecheck` exit=0；`npm run check` exit=0（917/917 pass、0 failed = 基线 904 + 13）；
`npm run docs:check` exit=0；金本 `M4: the full 02C0 golden replays…` 29 查询/39 行 0 失配（golden.log）；
零漂移由既有 M3/M4 默认路径断言 + 本包 F5 夹具（explain 幂等、台账零写入）绿保障。

check-return 先红后绿（同一命令）：

```
$ node src/cli.ts check-return --task=docs/engineering/tasks/PF-ROUTING-02C-JOIN-FIX.task.json \
    --receipt=docs/engineering/tasks/交付-PF-ROUTING-02C-JOIN-FIX.md --base=08fbaaa --json
# 红（回执未写）：exit=2 receipt not found（checkreturn-red.json）
# 绿（本回执完整后）：见 checkreturn-green.json（errors=0；仅 CR-12 把回执自身从"实际变更"
# 排除导致的 declared-未变更 warning，与 JOIN-AUD 封包同口径）
```

## 未验证

- 修复后的 F1–F3 未经独立审计复审（本包不自证"已通过独立评审"；建议 lead 按 JOIN-AUD 的 CE-3/CE-8 原夹具复跑确认）。
- 真实 supervisor/02B 受管事件端到端接入归因、真实供应商调用、审计池权重切换、正式 gate：均沿任务 non-goals/红线未触碰。
- 真实历史台账与存量 model-feedback 存储上的脏行率与性能（验证材料均为合成临时根）。
- 跨平台：仅 macOS arm64 + Node v24.14.1。

## 发现分级

P0/P1 无。本包为审计 P2×2（F-JOIN-AUD-01/02）的修复批：两处在边界层的静默错误计分已闭环；
P3×4 按 F4 判据落透明度/现状锁定，其中 F-JOIN-AUD-06 属预期设计仅披露。遗留透明度项 1：
跨别名并列诊断键为 `taskId/别名1,别名2`（新格式），单别名格式保持与审计 fixture 兼容未变。

## 建议

- lead 用 JOIN-AUD 的 `routing-02c-join-aud` 分支上的 fixtures（module-tests/cli-tests/probe-ce8）对本 D1 复跑
  CE-3/CE-8 做复审（该分支尚未合入本工作树，本包仅只读引用其 commit `ea1a566` 对象）。
- GEN-PF-ROUTING-02C-JOIN-FIX.md 与 AUD 分支的 GEN-PF-ROUTING-02C-JOIN-AUD.md 一并交启动包维护者裁决晋级。

## 自决记录

- 跨别名消解诊断键采用 `taskId/别名升序,连接`（单别名时与既有 `taskId/alias` 逐字相同）/ 既锁 F-JOIN-AUD-02 修复又不破坏 M6/审计 fixture 的既有断言格式 /（影响：routing-attribution.ts 注释与 F3 夹具）。
- F4 仅新增非计分路径的具名诊断，revoke/混合 supersedes 语义不动、以注释+夹具锁现状 / 任务包判据明言"不改变行为"、语义裁决权在 lead /（影响：mapFeedbackFact 输出键新增一类诊断值）。
- unknown_attempt 检查放在规范化成功后、词表校验前 / attempt 存在性是比词表更基础的拒绝，且保持多记录聚合报错的既有顺序 /（影响：model-feedback.ts）。
- 审计 required_reading 位于未合入分支：经 `git show ea1a566:<path>` 只读获取而非 merge/cherry-pick / AUD 证据目录在 forbidden_paths，不动本分支历史 /（影响：无代码影响，F6.md 已披露）。

## 需要人工复核

- 两处 P2 修复的独立复审（建议原审计槽位复跑 CE-3/CE-8）。
- `routing-02c-join-aud` 分支（审计交付 + GEN-AUD 文件）与本分支的合并顺序与冲突面（本包未触碰其路径）。
- GEN-PF-ROUTING-02C-JOIN-FIX.md 提案是否晋级为 LESSON-GEN。

## 需要决定

无

## 经验系统交付检查

- 采纳：任务包 `experience.candidates` 命中 GEN-PF-ROUTING-02C-JOIN-AUD（边界层冲突消解粒度必须与下游合并键一致）。结果：F3 消解键直接镜像冻结评分器 `identityKey(identityOf(subjects, alias))` 的合并粒度，CE-8 从求和变为最新胜，跨别名并列合并为单条具名诊断；该文件本体在 `routing-02c-join-aud` 分支（本工作树 `docs/engineering/experience/` 尚无此文件，经 git 对象只读引用），合并时由 lead 落位。
- 未采纳：无（candidates 仅 1 条，无 rejected 项）。操作者台账：未检索到与"归因 attempt 存在性"直接相关条目（三源检索记录见任务包 experience.note；本包按任务书承接的 candidates 执行）。
- 新增：一条通用候选，见 `## 本次发现` 六字段与 `docs/engineering/experience/GEN-PF-ROUTING-02C-JOIN-FIX.md`（仅提案，未改 docs/kit）。

## 本次发现

- 触发信号：修复"非法引用被静默回退绑定"类缺陷时，写侧已收紧拒绝，但追加式存量存储中已有修复前写入的坏记录。
- 一句话结论：写侧存在性校验与读/映射侧具名跳过必须成对落地，历史脏行不会自愈；只修一侧即为半修。
- 证据：本包 attempt=99 在写侧 exit 2 零写、在手工预置的存量脏行上由映射层 `orphan_feedback_attempt` 点名且不占最新胜（F1/F2 证据与双夹具）。
- 适用范围：任何带追加式历史存储 + 引用键回退兜底的校验收紧修复；允许一次性迁移清脏的存储不适用。
- 失效条件：存储可由外键/迁移保证引用完整性，或读侧兜底有独立的具名诊断与跳过路径时，本经验退化为常规回归项。
- 复核日期：2027-03-04
